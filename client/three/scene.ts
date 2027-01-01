// TheCity 3D scene core: renderer, camera, terrain, water, sky, post-processing,
// buildings/props/people from the model factories, overlays, picking.
import { here } from "../../shared/river.ts"; // [Growth]
import { landOfTile, type Landscape } from "../../shared/landscape.ts"; // [Landscapes]
import * as THREE from "three";
import { DAYS_PER_YEAR, type AgentInfo, type Building, type Season, type WorldMap } from "../../shared/protocol.ts";
import type { AgentView } from "../state.ts";
import type { BuildingModel, ModelCtx, PersonModel, PropsModel, TexName } from "./api.ts";
import { INSIDE_SCALE, Interior, type HouseInside } from "./innen.ts"; // [Inside]
import { createBuilding, giveModels, giveTown } from "./buildings.ts";
import { isEntwKind, isTownKind } from "./models/arten.ts";
import { CamCtl } from "./camera.ts";
import { Overlay, type BuildingBadgeInput, type OverlayInput } from "./overlay.ts";
import { createPerson } from "./people.ts";
import { Post } from "./post.ts";
import { createProps } from "./props.ts";
import { SEASON_TINT, Sky } from "./sky.ts";
import { buildTerrain, type TerrainData } from "./terrain3d.ts";
import { getTexture } from "./texlib.ts";
import { quality, shadows } from "./quality.ts";
import { idleWhenHidden, still } from "./still.ts"; // [Performance]
import { Grass } from "./grass.ts";
import { rayOnGround } from "./tiles.ts"; // [Performance]
import { Tempo } from "./tempo.ts"; // [Performance]
import { buildWater, type WaterUniforms } from "./water.ts";
import { SEELEN_ENV } from "./seelen3d.ts"; // [Angel/Demon]
import type { Weather } from "../wetter.ts";
import { createVillageDetail, type VillageDetail } from "./village-detail.ts"; // [Visuals]
import type { Body } from "./nav.ts";
import { T } from "../text/three.ts";

interface PersonEntry {
  model: PersonModel;
  born: number;          // ms, for pop-in
  dying: number;         // ms, 0 = alive
  highlighted: boolean;
}

/** People read better slightly larger than true scale next to the buildings. */
export const PEOPLE_SCALE = 1.3;

/** [World] with a still camera the shadow map is redrawn only every N-th frame */
const SHADOW_EVERY = quality === "niedrig" ? 3 : 2;
/** [Performance] from this distance on the ground is drawn with fewer triangles */
const FINE = quality === "hoch" ? 46 : quality === "mittel" ? 34 : 24;
const SEASONS: Season[] = ["spring", "summer", "autumn", "winter"];
const sstep = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export interface FrameInput {
  agents: Map<string, AgentView>;
  minute: number;          // fractional minute of day
  day: number;
  season: Season;
  storm: boolean;
  /** [Weather] what falls and blows (client/wetter.ts); all zero while the setting is off */
  weather?: Readonly<Weather>;
  selected: string | null;
  hover: string | null;
  follow: boolean;
  /** [A day in a life] look through this person's eyes */
  eyes?: string | null;
  selectedBuilding: string | null;
  hoverBuilding: string | null;
  /** bodies of animals.ts critters for cross-system avoidance in village-detail */
  animalBodies?: readonly Body[];
}

const TMP = new THREE.Color(), AIR: Record<Landscape, [number, number]> = { valley: [0xffffff, 1], coast: [0xf4fbff, 1.08], mountains: [0xe6f0ff, 1.12], forest: [0xe4f4dc, 0.92], plains: [0xfff6dc, 1.05], desert: [0xffe6c0, 0.9] };
export class World3D {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camCtl: CamCtl;
  readonly overlay: Overlay;
  sky: Sky | null = null;
  post: Post;
  terrain: TerrainData | null = null;
  private water: { mesh: THREE.Mesh; uniforms: WaterUniforms; dispose(): void } | null = null;
  private props: PropsModel | null = null;
  detail: VillageDetail | null = null; // [Visuals] fences, animals, lanterns, laundry, flowers …
  grass: Grass | null = null; // [World] GPU grass tufts near the camera
  private buildings = new Map<string, BuildingModel>();
  private bInfo = new Map<string, { b: Building; top: THREE.Vector3; frame?: THREE.BufferGeometry }>();
  private bFrameSel: THREE.Mesh;
  private bFrameHover: THREE.Mesh;
  private bBadgeList: BuildingBadgeInput[] = [];
  private bPool: BuildingBadgeInput[] = [];
  private hoverName = { id: "", pos: new THREE.Vector3(), name: "" };
  private occ = new Map<string, { n: number; e: { e: string; k: number }[] }>();
  private rc = new THREE.Raycaster();
  private ndc = new THREE.Vector2();
  private people = new Map<string, PersonEntry>();
  private worldGroup = new THREE.Group();
  private season: Season | null = null;
  private ctx: ModelCtx;
  private ring: THREE.Mesh;
  private hoverRing: THREE.Mesh;
  private w = 1; private h = 1;
  private timeSec = 0;
  /** [River] height of the ferry under somebody's feet (three/fluss3d.ts) */
  deckAt?: (x: number, z: number) => number | undefined;
  /** the clock the figures move on (s) */
  get clock() { return this.timeSec; }
  private tmpV = new THREE.Vector3();
  private ovList: OverlayInput[] = [];
  private ovPool: OverlayInput[] = [];
  private maxAniso: number;
  private shadowCam = new THREE.Vector3(); // [World]
  private shadowFrame = 0; private fine = false; private fineN = -1; private fineDirty = true;
  private ratio = 1; /** [Performance] */ readonly tempo: Tempo;
  /** draw calls / triangles of the previous frame (all passes incl. shadows) */
  readonly stats = { calls: 0, tris: 0 };

  constructor(private host: HTMLElement, overlayHost: HTMLElement, opts: { fx?: boolean; dpr?: number } = {}) {
    const r = new THREE.WebGLRenderer({ antialias: opts.fx === false, powerPreference: "high-performance" });
    this.ratio = Math.min(quality === "hoch" ? 2 : quality === "mittel" ? 1.5 : 1, opts.dpr ?? devicePixelRatio); r.setPixelRatio(this.ratio);
    r.debug.checkShaderErrors = new URLSearchParams(location.search).has("debug"); // [Performance] asking for errors makes the browser wait for every shader
    this.tempo = new Tempo(r, (k) => { r.setPixelRatio(this.ratio * k); this.post.composer.setPixelRatio(this.ratio * k); this.resize(); });
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.0;
    r.shadowMap.enabled = shadows !== "off";
    r.shadowMap.type = THREE.PCFShadowMap; // [World] VSM also draws every shadow *receiver* into the shadow map (≈2× cost)
    r.info.autoReset = false;
    host.appendChild(r.domElement);
    r.domElement.id = "gl";
    this.renderer = r;
    this.maxAniso = Math.min(8, r.capabilities.getMaxAnisotropy());
    this.camCtl = new CamCtl(1, (x, z) => this.terrain?.heightAt(x, z) ?? 0);
    this.overlay = new Overlay(overlayHost);
    this.post = new Post(r, this.scene, this.camCtl.cam, 1, 1);
    this.post.enabled = opts.fx !== false;
    this.scene.add(this.worldGroup);

    const ringMat = new THREE.MeshBasicMaterial({ color: 0xffe9a0, transparent: true, opacity: 0.85, depthWrite: false });
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.27, 40).rotateX(-Math.PI / 2), ringMat);
    this.ring.renderOrder = 3; this.ring.visible = false;
    this.hoverRing = new THREE.Mesh(new THREE.RingGeometry(0.18, 0.23, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, depthWrite: false }));
    this.hoverRing.renderOrder = 3; this.hoverRing.visible = false;
    this.scene.add(this.ring, this.hoverRing);
    const frameMat = (c: number, o: number) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    this.bFrameSel = new THREE.Mesh(new THREE.BufferGeometry(), frameMat(0xffd77a, 0.75));
    this.bFrameHover = new THREE.Mesh(new THREE.BufferGeometry(), frameMat(0xffffff, 0.55));
    this.bFrameSel.visible = this.bFrameHover.visible = false;
    this.bFrameSel.renderOrder = this.bFrameHover.renderOrder = 3;
    this.scene.add(this.bFrameSel, this.bFrameHover);

    const self = this;
    this.ctx = {
      tex: (name: TexName) => getTexture(name, this.maxAniso),
      heightAt: (x, z) => self.terrain?.heightAt(x, z) ?? 0,
      get season() { return self.season ?? "spring"; },
    };
    this.resize();
    addEventListener("resize", () => this.resize());
  }

  resize() {
    this.w = this.host.clientWidth || innerWidth;
    this.h = this.host.clientHeight || innerHeight;
    this.renderer.setSize(this.w, this.h);
    this.camCtl.cam.aspect = this.w / this.h;
    this.camCtl.cam.updateProjectionMatrix();
    this.post.setSize(this.w, this.h);
  }

  // ------------------------------------------------------------------ world
  initWorld(map: WorldMap, buildings: Building[], season: Season) {
    this.clearWorld(); here.ox = map.ox; here.oy = map.oy; this.lands = map; // [Growth] where the river runs
    this.season = season;
    const t = buildTerrain(map, buildings, this.maxAniso);
    this.terrain = t;
    this.worldGroup.add(t.mesh, t.skirt, t.bridgeGroup);
    this.water = buildWater(t);
    this.worldGroup.add(this.water.mesh);
    this.sky = new Sky(this.scene, map.width, map.height);
    this.camCtl.setBounds(map.width, map.height);
    for (const b of buildings) {
      try {
        const m = createBuilding(b, this.ctx);
        m.setSeason(season);
        this.buildings.set(b.id, m);
        this.worldGroup.add(m.root);
        m.root.userData.buildingId = b.id;
        m.root.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(m.root);
        const cx = b.x + b.w / 2, cz = b.y + b.h / 2;
        const top = new THREE.Vector3(cx, isFinite(box.max.y) ? box.max.y + 0.15 : t.heightAt(cx, cz) + 2, cz);
        this.bInfo.set(b.id, { b, top });
      } catch (e) { console.error("createBuilding failed", b.kind, e); }
    }
    try {
      this.props = createProps(map.props, this.ctx, { map, buildings }); // [Nature] env for willows, orchards, undergrowth
      this.fieldCode = ""; // [Economy] re-apply field states to the new props
      this.props.setSeason(season);
      if (map.known) this.props.setKnown?.((x, y) => t.isKnown(x, y)); // [Land] fog of war
      this.worldGroup.add(this.props.root); still(this.props.root);
    } catch (e) { console.error("createProps failed", e); }
    try { this.detail = createVillageDetail(map, buildings, t); this.worldGroup.add(this.detail.root); } catch (e) { console.error("createVillageDetail failed", e); } // [Visuals]
    if (quality !== "niedrig") try {
      this.grass = this.makeGrass(map, buildings, t);
      this.worldGroup.add(this.grass.mesh);
    } catch (e) { console.error("grass failed", e); }
    this.applySeason(season, 1);
  }

  // [Small updates] one step per picture, so that nothing stutters; what is not finished yet still shows the old state
  private todo: (() => void)[] = []; private addBuilding(b: Building) {
    const m = createBuilding(b, this.ctx); m.setSeason(this.season ?? "spring"); this.buildings.set(b.id, m); this.worldGroup.add(m.root); m.root.userData.buildingId = b.id; m.root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(m.root), cx = b.x + b.w / 2, cz = b.y + b.h / 2; this.bInfo.get(b.id)?.frame?.dispose(); this.bInfo.set(b.id, { b, top: new THREE.Vector3(cx, isFinite(box.max.y) ? box.max.y + 0.15 : (this.terrain?.heightAt(cx, cz) ?? 0) + 2, cz) });
  }
  private dropBuilding(id: string) { const m = this.buildings.get(id); if (m) { if (this.house?.b.id === id) this.openHouse(null); this.worldGroup.remove(m.root); m.dispose(); this.buildings.delete(id); } this.bInfo.get(id)?.frame?.dispose(); this.bInfo.delete(id); }
  /** [Smaller download] the models of later buildings are here: whatever stood without a body gets one */
  modelsHere(m: Parameters<typeof giveModels>[0]) { giveModels(m); for (const { b } of [...this.bInfo.values()]) if (isEntwKind(b.kind)) try { this.dropBuilding(b.id); this.addBuilding(b); } catch (e) { console.error("createBuilding failed", b.kind, e); } this.fineDirty = true; }
  /** the same for the buildings of a grown town */
  townHere(m: Parameters<typeof giveTown>[0]) { giveTown(m); for (const { b } of [...this.bInfo.values()]) if (isTownKind(b.kind)) try { this.dropBuilding(b.id); this.addBuilding(b); } catch (e) { console.error("createBuilding failed", b.kind, e); } this.fineDirty = true; }
  /** the map or the buildings have changed in places */
  change(map: WorldMap, buildings: Building[], d: { redo: Building[]; gone: string[]; ground: boolean; props: boolean; rest: string[] }) {
    const rest = d.rest.filter((k) => k !== "known" && k !== "trodden"), ground = d.ground || rest.length > 0, old = this.terrain; if (!old) return; this.fineDirty = true; this.lands = map;
    if (!ground && !d.props) { if (d.rest.includes("known")) this.setKnown(map.known); if (d.rest.includes("trodden")) old.setTrodden(map); for (const b of d.redo) this.rebuildBuilding(b); return; }
    // changes that come in quick succession are drawn once: what was still waiting is part of this one
    const redo = new Set([...this.waiting, ...d.redo.map((b) => b.id)]), wasGround = this.groundDue || ground; this.todo = []; this.waiting = redo; this.groundDue = wasGround; for (const id of d.gone) { redo.delete(id); this.dropBuilding(id); }
    const props = () => { const p = createProps(map.props, this.ctx, { map, buildings }); if (this.props) { this.worldGroup.remove(this.props.root); this.retired.push(this.props); } this.props = p; this.fieldCode = ""; p.setSeason(this.season ?? "spring"); const t = this.terrain!; if (map.known) p.setKnown?.((x, y) => t.isKnown(x, y)); this.worldGroup.add(p.root); still(p.root); };
    const Q: (() => void)[] = []; let t = old;
    if (wasGround) {
      Q.push(() => { t = buildTerrain(map, buildings, this.maxAniso); });
      Q.push(() => {
        const w = buildWater(t), was = this.terrain!, u = was.uniforms; t.uniforms.uSnow.value = u.uSnow.value; t.uniforms.uWheat.value = u.uWheat.value; t.uniforms.uVegTint.value.copy(u.uVegTint.value); t.uniforms.uRoad.value.copy(u.uRoad.value); if (this.water) { w.uniforms.uIce.value = this.water.uniforms.uIce.value; this.worldGroup.remove(this.water.mesh); this.retired.push(this.water); }
        this.worldGroup.remove(was.mesh, was.skirt, was.bridgeGroup); this.terrain = t; this.water = w; this.worldGroup.add(t.mesh, t.skirt, t.bridgeGroup, w.mesh); this.fieldCode = "";
        // buildings under which the ground has moved stand anew as well
        for (const b of buildings) { const x = b.x + b.w / 2, z = b.y + b.h / 2; if (!this.buildings.has(b.id) || Math.abs(t.heightAt(x, z) - was.heightAt(x, z)) > 0.015) redo.add(b.id); } this.retired.push(was);
        for (const id of redo) { const b = buildings.find((q) => q.id === id); if (b) try { this.dropBuilding(id); this.addBuilding(b); } catch (e) { console.error("createBuilding failed", b.kind, e); } } this.waiting = new Set(); this.groundDue = false;
      });
    } else Q.push(() => { for (const id of redo) { const b = buildings.find((q) => q.id === id); if (b) this.rebuildBuilding(b); } this.waiting = new Set(); });
    Q.push(props, () => { const v = createVillageDetail(map, buildings, this.terrain!); if (this.detail) { this.worldGroup.remove(this.detail.root); this.retired.push(this.detail); } this.detail = v; this.worldGroup.add(v.root); this.fineDirty = true; });
    if (wasGround && quality !== "niedrig") Q.push(() => { const g = this.makeGrass(map, buildings, this.terrain!); if (this.grass) { this.worldGroup.remove(this.grass.mesh); this.retired.push(this.grass); } this.grass = g; this.worldGroup.add(g.mesh); this.fineDirty = true; });
    Q.push(() => {}, () => this.retire()); this.todo = Q;
  }
  private waiting = new Set<string>(); private groundDue = false;
  /** what has been replaced: thrown away only after the new parts have been drawn once, so that the graphics programs are kept */
  private retired: { dispose(): void }[] = [];
  private retire() { for (const x of this.retired.splice(0)) x.dispose(); }
  /** [Moving day] a house on rollers is drawn where it is just now, not on the plot it belongs to */
  private onLogs?: string;
  carry(c?: { id: string; x: number; z: number; lift: number }) {
    const set = (id: string, x: number, z: number, y: number) => { const m = this.buildings.get(id); if (!m) return; m.root.position.set(x, y, z); m.root.updateMatrix(); m.root.updateMatrixWorld(true); const i = this.bInfo.get(id); if (i) { i.top.x = x; i.top.z = z; } };
    if (this.onLogs && this.onLogs !== c?.id) { const b = this.bInfo.get(this.onLogs)?.b; if (b && this.terrain) this.rebuildBuilding(b); this.onLogs = undefined; if (b) { const i = this.bInfo.get(b.id)!; i.top.x = b.x + b.w / 2; i.top.z = b.y + b.h / 2; } }
    if (!c || !this.terrain) return; this.onLogs = c.id; set(c.id, c.x, c.z, this.terrain.heightAt(c.x, c.z) + c.lift);
  }
  private makeGrass(map: WorldMap, buildings: Building[], t: TerrainData) {
    const g = new Grass(t.grassInputs, [...buildings, ...(map.keep ?? []).map(([x, y, w, h]) => ({ x, y, w, h }))]), pond = this.detail?.stats().info.pond as { x: number; z: number; r: number } | null | undefined;
    if (pond) g.exclude(pond.x, pond.z, pond.r + 0.45); for (const b of (this.detail?.stats().info.beds ?? []) as { x: number; z: number; w: number; d: number; rot: number }[]) g.excludeRect(b.x, b.z, b.w, b.d, b.rot); return g;
  }

  /** [Landscapes] the air of the landscape one looks at: dust over the desert, haze over the plains, green shade in the woods, clear and blue in the mountains */
  private lands?: WorldMap; private air = new THREE.Color(1, 1, 1); private airNear = 1;
  private airOf(dt: number) {
    const m = this.lands, sky = this.sky; if (!m || !sky) return; const t = this.camCtl.target, i = Math.max(0, Math.min(m.height - 1, Math.floor(t.z))) * m.width + Math.max(0, Math.min(m.width - 1, Math.floor(t.x))), [c, near] = AIR[landOfTile(m, i)], k = Math.min(1, dt * 0.8);
    this.air.lerp(TMP.setHex(c), k); this.airNear += (near - this.airNear) * k; sky.fog.color.multiply(this.air); sky.fog.near *= this.airNear; sky.fog.far *= this.airNear;
  }

  // [Inside] the lifted roof
  private house: Interior | null = null;
  private houseArgs: [Building, AgentInfo[], HouseInside] | null = null;
  opened() { return this.house?.b.id ?? null; }
  openHouse(b: Building | null, residents: AgentInfo[] = [], inside: HouseInside = { heirlooms: [] }) {
    if (this.house) { const m = this.buildings.get(this.house.b.id); if (m) m.root.visible = true; this.worldGroup.remove(this.house.root); this.house.dispose(); this.house = null; }
    this.houseArgs = null; const m = b && this.buildings.get(b.id); if (!b || !m) return;
    const side = b.door.x >= b.x + b.w || b.door.x < b.x, h = new Interior(b, residents, inside, side ? b.h : b.w, side ? b.w : b.h);
    h.root.position.copy(m.root.position); h.root.rotation.copy(m.root.rotation); h.root.updateMatrixWorld(true); m.root.visible = false; this.worldGroup.add(h.root); this.house = h; this.houseArgs = [b, residents, inside];
  }

  /** [Houses] a house changed its look: rebuild only this building model */
  rebuildBuilding(b: Building) { this.fineDirty = true;
    const old = this.buildings.get(b.id);
    if (!old || !this.terrain) return;
    try {
      const m = createBuilding(b, this.ctx);
      this.worldGroup.remove(old.root); old.dispose();
      m.setSeason(this.season ?? "spring");
      m.root.userData.buildingId = b.id;
      this.buildings.set(b.id, m);
      this.worldGroup.add(m.root);
      const info = this.bInfo.get(b.id);
      if (info) info.b = b;
      if (this.house?.b.id === b.id && this.houseArgs) { if (b.construction !== undefined) this.openHouse(null); else this.openHouse(b, this.houseArgs[1], this.houseArgs[2]); } // [Inside]
    } catch (e) { console.error("rebuildBuilding failed", b.id, e); }
  }

  /** [Economy] field states (EconomyView.fields: one char per field tile, row-major) → crop height/colour per tile */
  private fieldCode = "";
  private fieldsLive = false;
  setFields(code: string | undefined, map: WorldMap) {
    if (!this.props) { this.fieldCode = ""; return; }
    if (!code || code === this.fieldCode) return;
    const idx = new Map<number, number>();
    let n = 0;
    for (let i = 0; i < map.terrain.length; i++) if (map.terrain[i] === "field") idx.set(i, n++);
    if (n !== code.length) return; // map and states out of step (a new init follows)
    this.fieldCode = code;
    this.fieldsLive = true;
    const W = map.width;
    const fn = (x: number, y: number) => { const k = idx.get(y * W + x); return k === undefined ? undefined : code[k]; };
    this.props.setFields?.(fn);
    this.terrain?.setFields(fn); // [World] ground under the crops follows the field state
  }

  /** [Land] the explored-tiles mask changed */
  setKnown(known?: string) {
    if (!this.terrain) return;
    this.terrain.setKnown(known);
    const t = this.terrain;
    this.props?.setKnown?.(known ? (x, y) => t.isKnown(x, y) : null);
  }

  private clearWorld() {
    this.todo = []; this.waiting = new Set(); this.groundDue = false; this.retire();
    this.openHouse(null); // [Inside]
    for (const m of this.buildings.values()) { this.worldGroup.remove(m.root); m.dispose(); }
    this.buildings.clear();
    for (const i of this.bInfo.values()) i.frame?.dispose();
    this.bInfo.clear();
    for (const [id, p] of this.people) { this.scene.remove(p.model.root); p.model.dispose(); this.overlay.remove(id); }
    this.people.clear();
    if (this.props) { this.worldGroup.remove(this.props.root); this.props.dispose(); this.props = null; }
    if (this.detail) { this.worldGroup.remove(this.detail.root); this.detail.dispose(); this.detail = null; } // [Visuals]
    if (this.grass) { this.worldGroup.remove(this.grass.mesh); this.grass.dispose(); this.grass = null; }
    if (this.water) { this.worldGroup.remove(this.water.mesh); this.water.dispose(); this.water = null; }
    if (this.terrain) { this.worldGroup.remove(this.terrain.mesh, this.terrain.skirt, this.terrain.bridgeGroup); this.terrain.dispose(); this.terrain = null; }
    if (this.sky) {
      this.sky.dispose();
      this.sky = null;
    }
  }

  addPerson(info: AgentInfo, fresh: boolean) {
    const ex = this.people.get(info.id);
    if (ex) { ex.model.setInfo(info); return; }
    try {
      const model = createPerson(info, this.ctx);
      model.root.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = true; });
      model.root.visible = false; idleWhenHidden(model.root);
      this.scene.add(model.root);
      this.people.set(info.id, { model, born: fresh ? performance.now() : -1e9, dying: 0, highlighted: false });
    } catch (e) { console.error("createPerson failed", e); }
  }

  killPerson(id: string, cause: string) {
    const p = this.people.get(id);
    if (!p) return;
    p.dying = performance.now();
    if (p.model.root.visible) {
      this.tmpV.copy(p.model.root.position); this.tmpV.y += p.model.headHeight * PEOPLE_SCALE + 0.1;
      this.overlay.marker(this.tmpV, T.leftCause.test(cause) /* [Angel/Demon] */ ? T.movedAway : T.diedMark(cause), performance.now()); // [Life] departures
    }
    this.overlay.remove(id);
  }

  // ------------------------------------------------------------------ seasons
  private applySeason(season: Season, dayInSeason: number) {
    const t = this.terrain;
    if (!t) return;
    const prev = SEASONS[(SEASONS.indexOf(season) + 3) % 4]!;
    const blend = sstep(0, 12, dayInSeason);
    t.uniforms.uVegTint.value.copy(SEASON_TINT[prev]).lerp(SEASON_TINT[season], blend);
    let snow = 0;
    if (season === "winter") snow = sstep(0, 6, dayInSeason) * 0.92;
    else if (season === "spring") snow = (1 - sstep(0, 10, dayInSeason)) * 0.92;
    t.uniforms.uSnow.value = snow;
    let wheat = 0;
    if (season === "summer") wheat = sstep(20, 60, dayInSeason);
    else if (season === "autumn") wheat = 1 - sstep(25, 40, dayInSeason);
    t.uniforms.uWheat.value = this.fieldsLive ? 0 : wheat; // [Economy] crops per tile come from the field states
    if (this.water) this.water.uniforms.uIce.value = season === "winter" ? sstep(15, 35, dayInSeason) * (1 - sstep(75, 89, dayInSeason)) * 0.75 : 0;
  }

  // [A day in a life] the camera sits where the head is and turns with the way they walk
  private eyeAt = { x: 0, z: 0, yaw: 0 };
  private lookOut(f: FrameInput, dt: number) {
    const v = f.eyes ? f.agents.get(f.eyes) : undefined, p = f.eyes ? this.people.get(f.eyes) : undefined; if (!v?.st || !p || !this.terrain) { this.camCtl.look(null, dt); return; }
    const e = this.eyeAt, dx = v.x - e.x, dz = v.y - e.z; if (dx * dx + dz * dz > 1e-6 && Math.hypot(dx, dz) < 1.5) e.yaw = Math.atan2(dx, dz); else if (!v.st.moving) e.yaw = { s: 0, e: Math.PI / 2, n: Math.PI, w: -Math.PI / 2 }[v.st.facing]; e.x = v.x; e.z = v.y;
    this.camCtl.look({ x: v.x, y: (this.deckAt?.(v.x, v.y) ?? this.terrain.heightAt(v.x, v.y)) + p.model.headHeight * PEOPLE_SCALE * 0.94, z: v.y, yaw: e.yaw }, dt);
  }

  // ------------------------------------------------------------------ picking
  pick(clientX: number, clientY: number, agents: Map<string, AgentView>): string | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const mx = clientX - rect.left, my = clientY - rect.top;
    let best: string | null = null, bd = Math.max(16, 520 / this.camCtl.cdist);
    for (const [id, p] of this.people) {
      if (!p.model.root.visible || p.dying) continue;
      const v = agents.get(id);
      if (!v || (v.st?.inside && v.st.inside !== this.house?.b.id)) continue;
      this.tmpV.copy(p.model.root.position); this.tmpV.y += p.model.headHeight * PEOPLE_SCALE * 0.55;
      this.tmpV.project(this.camCtl.cam);
      if (this.tmpV.z > 1) continue;
      const x = (this.tmpV.x * 0.5 + 0.5) * this.w, y = (-this.tmpV.y * 0.5 + 0.5) * this.h;
      const d = Math.hypot(x - mx, y - my);
      if (d < bd) { bd = d; best = id; }
    }
    return best;
  }

  /** [Animals] a point on the ground on the screen (px in the window), null = behind the camera */
  toScreen(x: number, z: number, up = 0.12): [number, number] | null { const r = this.renderer.domElement.getBoundingClientRect(); this.tmpV.set(x, (this.terrain?.heightAt(x, z) ?? 0) + up, z).project(this.camCtl.cam); return this.tmpV.z > 1 ? null : [r.left + (this.tmpV.x * 0.5 + 0.5) * this.w, r.top + (-this.tmpV.y * 0.5 + 0.5) * this.h]; }
  /** building under the screen point (raycast against building meshes) */
  pickBuilding(clientX: number, clientY: number): string | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.ndc.set(((clientX - rect.left) / this.w) * 2 - 1, -((clientY - rect.top) / this.h) * 2 + 1);
    this.rc.setFromCamera(this.ndc, this.camCtl.cam);
    const roots: THREE.Object3D[] = [];
    for (const m of this.buildings.values()) roots.push(m.root);
    const hit = this.rc.intersectObjects(roots, true)[0];
    let o: THREE.Object3D | null = hit ? hit.object : null;
    while (o && o.userData.buildingId === undefined) o = o.parent;
    if (o) return o.userData.buildingId as string;
    // fall back: footprint on the ground (graveyard, market, well…)
    const g = this.groundAt(clientX, clientY);
    if (!g) return null;
    for (const { b } of this.bInfo.values()) if (g.x >= b.x - 0.1 && g.x <= b.x + b.w + 0.1 && g.z >= b.y - 0.1 && g.z <= b.y + b.h + 0.1) return b.id;
    return null;
  }

  private frameGeo(id: string): THREE.BufferGeometry | null {
    const info = this.bInfo.get(id);
    if (!info || !this.terrain) return null;
    if (info.frame) return info.frame;
    const { b } = info;
    const rr = (x0: number, z0: number, x1: number, z1: number, r: number, path: THREE.Path) => {
      path.moveTo(x0 + r, z0); path.lineTo(x1 - r, z0); path.quadraticCurveTo(x1, z0, x1, z0 + r);
      path.lineTo(x1, z1 - r); path.quadraticCurveTo(x1, z1, x1 - r, z1); path.lineTo(x0 + r, z1);
      path.quadraticCurveTo(x0, z1, x0, z1 - r); path.lineTo(x0, z0 + r); path.quadraticCurveTo(x0, z0, x0 + r, z0);
    };
    const o = 0.36, i = 0.27;
    const shape = new THREE.Shape();
    rr(-b.w / 2 - o, -b.h / 2 - o, b.w / 2 + o, b.h / 2 + o, 0.35, shape);
    const hole = new THREE.Path();
    rr(-b.w / 2 - i, -b.h / 2 - i, b.w / 2 + i, b.h / 2 + i, 0.22, hole);
    shape.holes.push(hole);
    const g = new THREE.ShapeGeometry(shape, 6).rotateX(Math.PI / 2);
    const cx = b.x + b.w / 2, cz = b.y + b.h / 2;
    // drape on the terrain
    const pos = g.getAttribute("position") as THREE.BufferAttribute;
    for (let k = 0; k < pos.count; k++) {
      const x = pos.getX(k) + cx, z = pos.getZ(k) + cz;
      pos.setXYZ(k, x, this.terrain.heightAt(x, z) + 0.05, z);
    }
    g.computeBoundingSphere();
    info.frame = g;
    return g;
  }

  /** world point on the terrain under the screen point (for minimap/jumps), or null */
  groundAt(clientX: number, clientY: number): THREE.Vector3 | null {
    if (!this.terrain) return null;
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.ndc.set(((clientX - rect.left) / this.w) * 2 - 1, -((clientY - rect.top) / this.h) * 2 + 1); this.rc.setFromCamera(this.ndc, this.camCtl.cam);
    return rayOnGround(this.rc.ray.origin, this.rc.ray.direction, this.terrain.W, this.terrain.H, this.terrain.heightAt); // [Performance]
  }

  /** ground-plane footprint of the view (4 corners) for the minimap */
  viewQuad(out: [number, number][]) {
    if (!this.terrain) return;
    const cam = this.camCtl.cam;
    const y = this.camCtl.cy;
    const corners: [number, number][] = [[-1, 1], [1, 1], [1, -1], [-1, -1]];
    const o = cam.position, d = this.tmpV;
    out.length = 0;
    for (const [nx, ny] of corners) {
      d.set(nx, ny, 0.5).unproject(cam).sub(o).normalize();
      let t = d.y < -0.01 ? (y - o.y) / d.y : 400;
      t = Math.min(t, 400);
      out.push([o.x + d.x * t, o.z + d.z * t]);
    }
  }

  // ------------------------------------------------------------------ frame
  frame(dt: number, now: number, f: FrameInput) { const t0 = performance.now(); this.tempo.begin(); this.draw(dt, now, f); this.tempo.end(performance.now() - t0, now, this.stats); }
  private draw(dt: number, now: number, f: FrameInput) {
    this.timeSec += dt;
    const ts = this.timeSec;
    const inf = this.renderer.info.render;
    this.stats.calls = inf.calls; this.stats.tris = inf.triangles;
    this.renderer.info.reset();
    if (!this.terrain || !this.sky) { this.renderer.render(this.scene, this.camCtl.cam); return; }

    { const f = this.todo.shift(); if (f) try { f(); } catch (e) { console.error("world change failed", e); } } // [Small updates]
    // season
    const dayInSeason = (f.day - 1) % (DAYS_PER_YEAR / 4);
    if (f.season !== this.season) {
      this.season = f.season;
      for (const b of this.buildings.values()) b.setSeason(f.season);
      this.props?.setSeason(f.season);
    }
    this.applySeason(f.season, dayInSeason);

    // camera follow
    if (f.follow && f.selected) {
      const a = f.agents.get(f.selected);
      if (a) { this.camCtl.tx = a.x; this.camCtl.tz = a.y; }
    }
    this.camCtl.update(dt); this.lookOut(f, dt);

    // sky + lights
    this.sky.update(f.minute, f.season, f.storm ? 1 : 0, this.camCtl.target, this.camCtl.cdist, ts, this.camCtl.cam, f.day, f.weather);
    this.airOf(dt); // [Landscapes]
    const ls = this.sky.state;
    if (this.water) {
      const u = this.water.uniforms;
      u.uTime.value = ts;
      u.uSunDir.value.copy(ls.sunDir);
      u.uSunCol.value.copy(ls.sunColor);
      u.uSky.value.copy(ls.sky);
      u.uAmbient.value.copy(ls.ambient);
      u.uZenith.value.copy(ls.zenith);
      u.uNight.value = ls.night;
    }
    this.terrain.uniforms.uTime.value = ts; this.terrain.mesh.view(this.camCtl.cam.position, FINE);
    this.grass?.update(ts, this.camCtl.target, this.camCtl.cam, this.camCtl.cdist, this.terrain.uniforms.uVegTint.value, this.terrain.uniforms.uSnow.value);
    for (const b of this.buildings.values()) { b.setNight(ls.night); b.update(dt, ts); }
    this.props?.update(dt, ts);
    this.props?.view?.(this.camCtl.cam.position); // [Land] near/far detail
    this.detail?.update(dt, ts, ls.night, f.season, this.camCtl.cam.position, { agents: f.agents, bodies: f.animalBodies }); // [Visuals]
    this.renderer.toneMappingExposure = 1.0 + ls.night * 0.45 + ls.golden * 0.12 + (1 - ls.dayness) * (1 - ls.night) * 0.15;

    // people
    const list = this.ovList; list.length = 0;
    let pi = 0;
    const far = this.camCtl.cdist;
    SEELEN_ENV.night = ls.night; SEELEN_ENV.dist = far; // [Angel/Demon] halo / embers only up close or at night
    const showBadges = far < 55;
    const house = this.house, home = house ? [...f.agents].filter(([id, v]) => v.st?.inside === house.b.id && this.people.has(id)).map(([id, v]) => ({ id, info: v.info, st: v.st! })) : [], slots = house?.place(home); // [Inside]
    if (house) { const m = this.buildings.get(house.b.id); if (m) m.root.visible = false; house.update(ts, ls.night, home.length > 0 && home.every((p) => p.st.activity === "sleeping")); }
    for (const [id, p] of this.people) {
      const v = f.agents.get(id);
      const root = p.model.root;
      if (p.dying) {
        const k = (now - p.dying) / 900;
        if (k >= 1) { this.scene.remove(root); p.model.dispose(); this.people.delete(id); continue; }
        root.scale.setScalar(Math.max(0.001, 1 - k) * PEOPLE_SCALE);
        continue;
      }
      if (!v || !v.seen || !v.st) { root.visible = false; continue; }
      const spot = slots?.get(id); // [Inside] at the table, by the hearth …
      if (spot && house) {
        root.visible = true; house.world(spot, root.position); root.rotation.y = house.root.rotation.y; root.scale.setScalar(INSIDE_SCALE); p.model.update({ ...v.st, inside: undefined, moving: false, facing: spot.f }, dt, ts);
        const hl = id === f.hover || id === f.selected; if (hl !== p.highlighted) { p.highlighted = hl; p.model.setHighlight(hl); }
        const inp = this.ovPool[pi] ?? (this.ovPool[pi] = { id: "", pos: new THREE.Vector3(), name: "", showName: false, emotion: null, say: null, sayTo: null, priority: 0 }); pi++;
        inp.id = id; inp.pos.set(root.position.x, root.position.y + p.model.headHeight * INSIDE_SCALE + 0.05, root.position.z); inp.name = v.info.name; inp.showName = hl; inp.emotion = v.st.shown !== "calm" && v.st.intensity > 0.35 ? v.st.shown : null; inp.say = v.st.say?.text ?? null; inp.sayTo = v.st.say?.to ?? null; inp.priority = 1; inp.dim = false; list.push(inp); continue;
      }
      root.rotation.y = 0;
      const inside = !!v.st.inside;
      root.visible = (!inside || id === f.selected) && id !== f.eyes;
      root.position.set(v.x, this.deckAt?.(v.x, v.y) ?? this.terrain.heightAt(v.x, v.y), v.y);
      const pop = Math.min(1, (now - p.born) / 600);
      root.scale.setScalar((pop < 1 ? 0.2 + 0.8 * (1 - Math.pow(1 - pop, 3)) : 1) * PEOPLE_SCALE);
      p.model.update(v.st, dt, ts);
      const hl = id === f.hover || id === f.selected;
      if (hl !== p.highlighted) { p.highlighted = hl; p.model.setHighlight(hl); }
      if (inside && id !== f.selected) continue;
      // overlay candidate
      const inp = this.ovPool[pi] ?? (this.ovPool[pi] = { id: "", pos: new THREE.Vector3(), name: "", showName: false, emotion: null, say: null, sayTo: null, priority: 0 });
      pi++;
      inp.id = id;
      inp.pos.set(root.position.x, root.position.y + p.model.headHeight * PEOPLE_SCALE + 0.06, root.position.z);
      inp.name = v.info.name;
      inp.showName = id === f.hover || id === f.selected;
      const sel = id === f.selected;
      inp.emotion = (sel || (showBadges && v.st.shown !== "calm" && v.st.intensity > 0.35)) && !inside ? v.st.shown : null;
      inp.say = v.st.say && !inside ? v.st.say.text : null;
      inp.sayTo = v.st.say?.to ?? null;
      inp.priority = sel ? 2 : id === f.hover ? 1 : 0;
      inp.dim = inside;
      list.push(inp);
    }

    // selection rings
    const ring = (m: THREE.Mesh, id: string | null) => {
      const pe = id ? this.people.get(id) : undefined;
      m.visible = !!pe && pe.model.root.visible && !pe.dying;
      if (m.visible) { m.position.copy(pe!.model.root.position); m.position.y += 0.03; m.scale.setScalar(PEOPLE_SCALE); }
    };
    ring(this.ring, f.selected);
    ring(this.hoverRing, f.hover !== f.selected ? f.hover : null);
    if (this.ring.visible) this.ring.scale.setScalar(PEOPLE_SCALE * (1 + Math.sin(ts * 4) * 0.08));

    // building frames (hover / selected)
    const setFrame = (m: THREE.Mesh, id: string | null) => {
      const g = id ? this.frameGeo(id) : null;
      m.visible = !!g;
      if (g && m.geometry !== g) m.geometry = g;
    };
    setFrame(this.bFrameSel, f.selectedBuilding);
    setFrame(this.bFrameHover, f.hoverBuilding !== f.selectedBuilding ? f.hoverBuilding : null);
    if (this.bFrameSel.visible) (this.bFrameSel.material as THREE.MeshBasicMaterial).opacity = 0.55 + Math.sin(ts * 3) * 0.2;

    // occupancy badges
    this.occ.clear();
    for (const v of f.agents.values()) {
      const inside = v.st?.inside;
      if (!inside) continue;
      let o = this.occ.get(inside);
      if (!o) this.occ.set(inside, (o = { n: 0, e: [] }));
      o.n++;
      o.e.push({ e: v.st.shown, k: v.st.shown === "calm" ? v.st.intensity * 0.3 : v.st.intensity });
    }
    const bl = this.bBadgeList; bl.length = 0;
    let bi = 0;
    for (const [id, o] of this.occ) {
      const info = this.bInfo.get(id);
      if (!info) continue;
      o.e.sort((a, b) => b.k - a.k);
      const inp = this.bPool[bi] ?? (this.bPool[bi] = { id: "", pos: new THREE.Vector3(), count: 0, emos: [], selected: false });
      bi++;
      inp.id = id; inp.pos.copy(info.top); inp.count = o.n;
      inp.emos.length = 0;
      for (const x of o.e) { if (inp.emos.length >= 4) break; inp.emos.push(x.e as BuildingBadgeInput["emos"][number]); }
      inp.selected = id === f.selectedBuilding;
      bl.push(inp);
    }
    const hb = f.hoverBuilding ? this.bInfo.get(f.hoverBuilding) : undefined;
    this.hoverName.pos.copy(hb ? hb.top : this.hoverName.pos);
    this.hoverName.name = hb ? hb.b.name : "";
    this.hoverName.id = hb ? hb.b.id : "";

    { // [Performance] beams and window frames only throw shadows as long as somebody can see them
      const fine = far < (this.fine ? 17 : 15); if (fine !== this.fine || this.buildings.size !== this.fineN || this.fineDirty) { this.fine = fine; this.fineN = this.buildings.size; this.fineDirty = false; for (const b of this.buildings.values()) b.root.traverse((o) => { if (o.userData.fineShadow) o.castShadow = fine; }); }
    }
    // [World] shadow map: redraw every frame while the camera moves, otherwise every N-th frame (moving people / sun)
    {
      const sm = this.renderer.shadowMap;
      sm.autoUpdate = false;
      const cp = this.camCtl.cam.position;
      const moved = Math.abs(cp.x - this.shadowCam.x) + Math.abs(cp.y - this.shadowCam.y) + Math.abs(cp.z - this.shadowCam.z) > 0.01;
      this.shadowCam.copy(cp);
      if ((moved && shadows === "full") || ++this.shadowFrame >= (moved ? 2 : SHADOW_EVERY)) { sm.needsUpdate = true; this.shadowFrame = 0; }
    }
    const z01 = (far - this.camCtl.minDist) / (this.camCtl.maxDist - this.camCtl.minDist);
    this.post.tune(z01, ls.night, ls.golden);
    this.post.render(this.scene, this.camCtl.cam);
    const maxB = far < 18 ? 10 : far < 35 ? 6 : far < 55 ? 3 : 1;
    const maxE = far < 18 ? 40 : far < 35 ? 24 : 10;
    this.overlay.update(list, this.camCtl.cam, this.w, this.h, maxB, maxE, now);
    this.overlay.updateBuildings(bl, hb ? this.hoverName : null, this.camCtl.cam, this.w, this.h, far);
  }
}
