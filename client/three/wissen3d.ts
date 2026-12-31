// [Visuals2] Knowledge made visible: laws of the knowledge tree (server/wissensbaum.ts) that the village has discovered show up
// in the world. Driven by EntwView.tree (state "bekannt" or "vergessen" = discovered; tools and works stay once made).
//   fruchtfolge     turnips before grain  → every third field strip carries rows of turnips (rotation colours)
//   dreifelder      three-field system    → another strip lies fallow under flowering clover
//   schwerer_pflug  heavy mouldboard plough → furrow ridges on the fields, heavy wheeled ploughs at the field edges
//   rieselwiesen    irrigation ditches    → water ditches along the field edges
//   sense           the long scythe       → tool racks with long scythes next to the farms
//   fischreuse      fish traps            → wicker fish traps and a stake weir in the river
//   raeuchern       cold smoke            → drying / smoking racks with fish by the river
//   wildwechsel     to the wallows        → hunting high seats at the forest edge
//   plenterschlag   only the old trees fall → neat log stacks at the forest edge
//   kleeweide       clover                → clover blossoms on the meadows
//   bienenkorb      bees on the clover    → straw bee skeps on benches at the meadows
//   pottasche       clear glass           → all window panes glint in the sun (glass shader)
//   nordstein       north stone           → signposts where the roads leave the village
//   saegemuehle     water wheel drives saw → stacks of sawn planks and logs at the mill
//   tonroehren      clay pipes            → stacks of clay pipes at the brickworks
//   windrad         wind grinds           → a windmill with turning sails on a hill
//   hemmrad         escapement wheel      → a clock post on the plaza
// Every effect is a few instanced / merged meshes, rebuilt only when its key changes (no per-frame allocations).
import * as THREE from "three";
import { tiled } from "./tiles.ts"; // [Performance]
import type { Building, EntwView, WorldMap } from "../../shared/protocol.ts";
import { setGlassGlint } from "./models/surface.ts";
import { R_CLOCK, signMaterial } from "./models/civic.ts";

const hash = (x: number, y: number) => { const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return h - Math.floor(h); };
const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;

/** merged geometry with vertex colours */
class Mk {
  private pos: number[] = []; private nor: number[] = []; private col: number[] = [];
  private c = new THREE.Color(); private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private e = new THREE.Euler();
  add(geo: THREE.BufferGeometry, color: number, p: [number, number, number], r: [number, number, number] = [0, 0, 0], s: [number, number, number] = [1, 1, 1]) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    this.m.compose(new THREE.Vector3(...p), this.q.setFromEuler(this.e.set(...r)), new THREE.Vector3(...s));
    g.applyMatrix4(this.m);
    const P = g.getAttribute("position"), N = g.getAttribute("normal");
    this.c.set(color);
    for (let i = 0; i < P.count; i++) {
      this.pos.push(P.getX(i), P.getY(i), P.getZ(i)); this.nor.push(N.getX(i), N.getY(i), N.getZ(i));
      this.col.push(this.c.r, this.c.g, this.c.b);
    }
    geo.dispose(); if (g !== geo) g.dispose();
    return this;
  }
  geo() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    g.computeBoundingSphere();
    return g;
  }
}
const B = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
const C = (rt: number, rb: number, h: number, s = 8) => new THREE.CylinderGeometry(rt, rb, h, s);

export const WISSEN_FX = ["fruchtfolge", "dreifelder", "schwerer_pflug", "rieselwiesen", "sense", "fischreuse", "raeuchern", "wildwechsel", "plenterschlag",
  "kleeweide", "bienenkorb", "pottasche", "nordstein", "saegemuehle", "tonroehren", "windrad", "hemmrad"] as const;

export class WissenFx {
  private g = new THREE.Group();
  private parts: Record<string, { key: string; obj?: THREE.Object3D }> = {};
  private mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
  private waterMat = new THREE.MeshStandardMaterial({ color: 0x5f8fb0, roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.85 });
  private sails?: THREE.Object3D;
  private known = new Set<string>();
  private treeKey = ""; private lastMap?: WorldMap; private lastAt = -9;

  constructor(scene: THREE.Scene, private heightAt: (x: number, z: number) => number, private waterAt: (x: number, z: number) => number = heightAt) {
    this.g.name = "wissenFx";
    scene.add(this.g);
  }

  private part(name: string, on: boolean, key: string, make: () => THREE.Object3D | undefined) {
    const p = (this.parts[name] ??= { key: "" });
    const k = on ? key : "";
    if (p.key === k) return;
    if (p.obj) { this.g.remove(p.obj); p.obj.traverse((o) => { const m = o as THREE.Mesh; if (m.geometry) m.geometry.dispose(); }); }
    p.key = k;
    p.obj = on ? make() : undefined;
    if (p.obj) { p.obj.traverse((o) => { o.userData.dramaFx = true; if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } }); this.g.add(p.obj); }
    // a sample position per effect (debug / screenshots: window.__city.wissenFx.spots)
    delete this.spots[name];
    p.obj?.traverse((o) => {
      if (this.spots[name]) return;
      const im = o as THREE.InstancedMesh;
      if (im.isInstancedMesh && im.count) { const m = new THREE.Matrix4(); im.getMatrixAt(Math.floor(im.count / 2), m); const v = new THREE.Vector3().setFromMatrixPosition(m); this.spots[name] = [v.x, v.z]; }
      else if (o.position.lengthSq() > 0) this.spots[name] = [o.position.x, o.position.z];
    });
  }
  spots: Record<string, [number, number]> = {};
  /** an instanced copy of a merged template at the given spots ([x, z, yaw, scale]) */
  private inst(geo: THREE.BufferGeometry, spots: [number, number, number, number?][], mat: THREE.Material = this.mat, lift = 0, water = false) {
    if (!spots.length) { geo.dispose(); return undefined; }
    const im = new THREE.InstancedMesh(geo, mat, spots.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), s = new THREE.Vector3();
    spots.forEach(([x, z, yaw, sc], i) => { m.compose(v.set(x, (water ? Math.max(this.heightAt(x, z), this.waterAt(x, z)) : this.heightAt(x, z)) + lift, z), q.setFromAxisAngle(up, yaw), s.setScalar(sc ?? 1)); im.setMatrixAt(i, m); });
    im.instanceMatrix.needsUpdate = true;
    im.computeBoundingSphere();
    return tiled(im);
  }

  update(map: WorldMap | undefined, buildings: Building[], v: EntwView | undefined, t: number, fields?: string) {
    if (!map || !v) { this.g.visible = false; return; }
    this.g.visible = true; if (this.sails && this.parts["windrad"]?.obj) this.sails.rotation.z = -t * 0.6;
    if (map === this.lastMap && t - this.lastAt < 1) return; this.lastMap = map; this.lastAt = t; // [Performance] looks once a second whether anything changed
    const tk = v.tree.map((h) => (h.state === "bekannt" || h.state === "vergessen" ? "1" : "0")).join("");
    if (tk !== this.treeKey) {
      this.treeKey = tk;
      this.known = new Set(v.tree.filter((h) => h.state === "bekannt" || h.state === "vergessen").map((h) => h.id));
    }
    const K = this.known;
    const W = map.width, H = map.height, T = map.terrain;
    let fieldN = 0; for (let i = 0; i < T.length; i++) if (T[i] === "field") fieldN++;
    const cx = v.fx.cx, cy = v.fx.cy;
    const base = `${W}x${H}|${fieldN}|${cx},${cy}|${buildings.length}`;
    const occ = this.occupied(map, buildings);
    this.part("fruchtfolge", K.has("fruchtfolge"), base, () => this.turnips(map, 1));
    this.part("dreifelder", K.has("dreifelder"), base, () => this.clover(map, (x, y) => T[y * W + x] === "field" && this.band(x, y) === 2, 10, [0xd890b8, 0xf4f0f0, 0x8ab060], 0.022));
    // furrows only show on bare soil (fallow, ploughed, sown, stubble): rebuilt when that pattern changes
    let bare = "";
    if (fields) { let h = 0; for (let i = 0; i < fields.length; i++) h = (h * 31 + ("bpsx".includes(fields[i]!) ? 1 : 0) + i % 7) | 0; bare = String(h); }
    this.part("schwerer_pflug", K.has("schwerer_pflug"), base + bare, () => this.furrows(map, occ, fields));
    this.part("rieselwiesen", K.has("rieselwiesen"), base, () => this.ditches(map));
    this.part("sense", K.has("sense") || K.has("lederriemen"), base + (K.has("sense") ? "s" : ""), () => this.toolRacks(buildings, K.has("sense")));
    this.part("fischreuse", K.has("fischreuse"), base, () => this.fishTraps(map, cx, cy));
    this.part("raeuchern", K.has("raeuchern"), base, () => this.fishRacks(map, occ, cx, cy));
    this.part("wildwechsel", K.has("wildwechsel"), base, () => this.highSeats(map, occ, cx, cy));
    this.part("plenterschlag", K.has("plenterschlag"), base, () => this.logStacks(map, occ, cx, cy));
    this.part("kleeweide", K.has("kleeweide"), base, () => this.clover(map, (x, y) => T[y * W + x] === "meadow" && Math.hypot(x - cx, y - cy) < 30 && !occ.has(y * W + x), 7, [0xe0a0c8, 0xf8f4f0, 0xc878a8], 0.018));
    this.part("bienenkorb", K.has("bienenkorb"), base, () => this.skeps(map, occ, cx, cy));
    this.part("nordstein", K.has("nordstein"), base, () => this.signposts(map, occ, cx, cy, v.fx.R));
    this.part("saegemuehle", K.has("saegemuehle"), base, () => this.plankStacks(buildings));
    this.part("tonroehren", K.has("tonroehren"), base, () => this.pipeStacks(buildings));
    this.part("windrad", K.has("windrad"), base, () => this.windmill(map, occ, cx, cy));
    this.part("hemmrad", K.has("hemmrad"), base, () => this.clockPost(map, occ, cx, cy));
    setGlassGlint(K.has("pottasche") ? 1 : 0);
  }

  // ------------------------------------------------------------ helpers
  private band(x: number, y: number) { return (Math.floor(x / 3) + Math.floor(y / 2)) % 3; }
  private occupied(map: WorldMap, buildings: Building[]) {
    const s = new Set<number>(), W = map.width;
    for (const b of buildings) for (let y = b.y - 1; y <= b.y + b.h; y++) for (let x = b.x - 1; x <= b.x + b.w; x++) s.add(y * W + x);
    return s;
  }
  /** up to n spots from tiles that pass `ok`, nearest to (cx, cy) first, at least `gap` tiles apart */
  private pick(map: WorldMap, ok: (x: number, y: number) => boolean, cx: number, cy: number, n: number, gap: number, maxR = 40): [number, number][] {
    const W = map.width, H = map.height, c: [number, number, number][] = [];
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
      if (d > maxR || !ok(x, y)) continue;
      c.push([x, y, d + hash(x, y) * 4]);
    }
    c.sort((a, b) => a[2] - b[2]);
    const out: [number, number][] = [];
    for (const [x, y] of c) {
      if (out.some(([px, py]) => Math.abs(px - x) + Math.abs(py - y) < gap)) continue;
      out.push([x, y]);
      if (out.length >= n) break;
    }
    return out;
  }
  private tAt(map: WorldMap, x: number, y: number) { return x < 0 || y < 0 || x >= map.width || y >= map.height ? undefined : map.terrain[y * map.width + x]; }
  /** direction (unit tile offset) from (x, y) to a neighbouring tile of type `t` */
  private towards(map: WorldMap, x: number, y: number, t: string) { return N4.find(([dx, dy]) => this.tAt(map, x + dx, y + dy) === t); }

  // ------------------------------------------------------------ fields
  private turnips(map: WorldMap, band: number) {
    const W = map.width, spots: [number, number, number][] = [];
    for (let y = 0; y < map.height; y++) for (let x = 0; x < W; x++) {
      if (map.terrain[y * W + x] !== "field" || this.band(x, y) !== band) continue;
      for (let r = 0; r < 3; r++) for (let k = 0; k < 4; k++) spots.push([x + 0.14 + k * 0.24 + (hash(x + k, y + r) - 0.5) * 0.05, y + 0.18 + r * 0.32, hash(x * 3 + k, y * 7 + r) * 6]);
      if (spots.length > 4000) break;
    }
    // low-poly turnip: a flat leafy rosette and a red-violet beet top
    const mk = new Mk();
    mk.add(new THREE.IcosahedronGeometry(0.07, 0), 0x3e7030, [0, 0.03, 0], [0, 0, 0], [1, 0.45, 1]);
    mk.add(new THREE.OctahedronGeometry(0.03, 0), 0xa04a6a, [0, 0.012, 0]);
    return this.inst(mk.geo(), spots);
  }
  private clover(map: WorldMap, ok: (x: number, y: number) => boolean, per: number, cols: number[], size: number) {
    const W = map.width, grp = new THREE.Group();
    const byCol: [number, number, number][][] = cols.map(() => []);
    for (let y = 0; y < map.height; y++) for (let x = 0; x < W; x++) {
      if (!ok(x, y)) continue;
      for (let k = 0; k < per; k++) byCol[k % cols.length]!.push([x + hash(x + k * 0.37, y) , y + hash(y + k * 0.71, x), 0]);
    }
    cols.forEach((c, i) => {
      const spots = byCol[i]!.slice(0, 2500);
      const im = this.inst(new THREE.IcosahedronGeometry(size, 0), spots, new THREE.MeshStandardMaterial({ color: c, roughness: 0.9 }), 0.04);
      if (im) { im.castShadow = false; grp.add(im); }
    });
    return grp;
  }
  private furrows(map: WorldMap, occ: Set<number>, fields?: string) {
    const W = map.width, spots: [number, number, number][] = [], ploughs: [number, number, number][] = [];
    let fi = -1;
    for (let y = 0; y < map.height; y++) for (let x = 0; x < W; x++) {
      if (map.terrain[y * W + x] !== "field") continue;
      fi++;
      const st = fields?.[fi];
      if (st && !"bpsx".includes(st)) continue;
      const along = (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0;
      for (let k = 0; k < 6; k++) {
        const o = 0.083 + k * 0.167;
        spots.push(along ? [x + 0.5, y + o, 0] : [x + o, y + 0.5, Math.PI / 2]);
      }
      // a plough left at the end of some strips (next to the field, not on a road)
      if (ploughs.length < 6 && hash(x * 1.3, y * 2.1) > 0.93) {
        const d = N4.find(([dx, dy]) => { const t = this.tAt(map, x + dx, y + dy); return (t === "grass" || t === "meadow") && !occ.has((y + dy) * W + x + dx); });
        if (d && !ploughs.some(([px, pz]) => Math.hypot(px - x, pz - y) < 8)) ploughs.push([x + 0.5 + d[0] * 0.7, y + 0.5 + d[1] * 0.7, Math.atan2(d[0], d[1])]);
      }
    }
    const grp = new THREE.Group();
    const fm = new Mk().add(new THREE.CylinderGeometry(0.016, 0.016, 0.94, 4, 1).rotateZ(Math.PI / 2), 0x8a6a4c, [0, 0.0, 0], [0, 0, 0], [1, 0.6, 1]);
    const im = this.inst(fm.geo(), spots.slice(0, 8000), this.mat, 0.01);
    if (im) { im.castShadow = false; grp.add(im); }
    // heavy wheeled plough (wheeled plough): beam, two wheels in front, iron share, handles
    const p = new Mk();
    p.add(B(0.05, 0.05, 0.7), 0x6b4a2e, [0, 0.2, 0], [0.18, 0, 0]);
    for (const s of [-1, 1]) p.add(new THREE.TorusGeometry(0.09, 0.018, 5, 12), 0x5a3c26, [s * 0.13, 0.09, 0.3], [0, Math.PI / 2, 0]);
    p.add(C(0.012, 0.012, 0.28, 5), 0x3a3a3a, [0, 0.09, 0.3], [0, 0, Math.PI / 2]);
    p.add(B(0.04, 0.12, 0.18), 0x8a8a90, [0, 0.07, -0.18], [0.5, 0, 0]);
    p.add(B(0.02, 0.06, 0.2), 0x9a9aa2, [0.03, 0.03, -0.28], [0, 0.3, 0]);
    for (const s of [-1, 1]) p.add(B(0.025, 0.025, 0.32), 0x6b4a2e, [s * 0.07, 0.3, -0.42], [-0.5, s * 0.15, 0]);
    const pm = this.inst(p.geo(), ploughs);
    if (pm) grp.add(pm);
    return grp;
  }
  private ditches(map: WorldMap) {
    const W = map.width, spots: [number, number, number][] = [];
    for (let y = 0; y < map.height; y++) for (let x = 0; x < W; x++) {
      if (map.terrain[y * W + x] !== "field") continue;
      // along the north and west edge of a field block
      if (this.tAt(map, x, y - 1) !== "field") spots.push([x + 0.5, y + 0.05, 0]);
      if (this.tAt(map, x - 1, y) !== "field") spots.push([x + 0.05, y + 0.5, Math.PI / 2]);
      // a cross ditch every few rows
      else if (y % 4 === 0) spots.push([x + 0.5, y + 0.05, 0]);
    }
    const grp = new THREE.Group();
    const bank = this.inst(new Mk().add(B(1.0, 0.03, 0.13), 0x4a3a28, [0, 0, 0]).geo(), spots, this.mat, 0.005);
    if (bank) { bank.castShadow = false; grp.add(bank); }
    const water = this.inst(new THREE.BoxGeometry(1.0, 0.02, 0.07), spots, this.waterMat, 0.02);
    if (water) { water.castShadow = false; grp.add(water); }
    return grp;
  }
  private toolRacks(buildings: Building[], scythes: boolean) {
    const spots: [number, number, number, number][] = [];
    for (const b of buildings) {
      if (b.kind !== "farm" && b.kind !== "smithy") continue;
      const fx = b.door.x + 0.5, fz = b.door.y + 0.5, bx = b.x + b.w / 2, bz = b.y + b.h / 2;
      const yaw = Math.atan2(fx - bx, fz - bz);
      // beside the door, against the wall
      spots.push([fx + Math.cos(yaw) * 0.8, fz - Math.sin(yaw) * 0.8, yaw, 1.35]);
    }
    const m = new Mk();
    m.add(B(0.6, 0.035, 0.05), 0x6b4a2e, [0, 0.42, -0.05]);
    for (const s of [-1, 1]) m.add(B(0.035, 0.45, 0.035), 0x5a3c26, [s * 0.28, 0.225, -0.05]);
    // leather-gripped tools: rake, fork, flail, spade
    const tools: [number, number][] = [[-0.2, 0], [-0.08, 1], [0.04, 2], [0.16, 3]];
    for (const [x, k] of tools) {
      m.add(C(0.009, 0.009, 0.52, 5), 0x8a6a48, [x, 0.27, -0.02], [0.12, 0, 0]);
      m.add(C(0.013, 0.013, 0.06, 6), 0x5a3420, [x, 0.12, 0.0], [0.12, 0, 0]); // leather grip
      if (k === 0) m.add(B(0.12, 0.015, 0.015), 0x7a7a80, [x, 0.53, -0.05]);
      if (k === 1) m.add(B(0.07, 0.07, 0.01), 0x7a7a80, [x, 0.55, -0.05]);
      if (k === 3) m.add(B(0.07, 0.1, 0.012), 0x8a8a90, [x, 0.03, 0.03]);
    }
    if (scythes) for (const x of [0.26, 0.33]) { // long scythes: snath + curved blade
      m.add(C(0.008, 0.008, 0.62, 5), 0x8a6a48, [x, 0.31, -0.01], [0.1, 0, 0.05]);
      m.add(new THREE.TorusGeometry(0.16, 0.008, 3, 10, 1.3), 0xb8b8c0, [x - 0.12, 0.6, -0.04], [0, 0, 0.2], [1, 0.6, 2]);
    }
    return this.inst(m.geo(), spots);
  }

  // ------------------------------------------------------------ river
  private fishTraps(map: WorldMap, cx: number, cy: number) {
    const shore = this.pick(map, (x, y) => this.tAt(map, x, y) === "water" && N4.some(([dx, dy]) => { const t = this.tAt(map, x + dx, y + dy); return t !== "water" && t !== undefined; }), cx, cy, 9, 3, 34);
    const traps: [number, number, number][] = [], stakes: [number, number, number][] = [];
    for (const [x, y] of shore) {
      const d = N4.find(([dx, dy]) => this.tAt(map, x + dx, y + dy) === "water") ?? [1, 0];
      traps.push([x + 0.5, y + 0.5, Math.atan2(d[0], d[1])]);
    }
    // stake weirs across two narrow river places
    for (const [x, y] of shore.slice(0, 3)) {
      const d = N4.find(([dx, dy]) => this.tAt(map, x + dx, y + dy) !== "water") ?? [1, 0];
      for (let k = -3; k <= 3; k++) stakes.push([x + 0.5 - d[0] * 0.1 + d[1] * k * 0.12, y + 0.5 - d[1] * 0.1 + d[0] * k * 0.12, 0]);
    }
    const grp = new THREE.Group();
    const t = new Mk();
    t.add(new THREE.ConeGeometry(0.09, 0.34, 8, 1, true), 0x9a7a48, [0, 0.0, 0], [Math.PI / 2, 0, 0]);
    for (let i = 0; i < 3; i++) t.add(new THREE.TorusGeometry(0.075 - i * 0.02, 0.008, 3, 10), 0x6a5030, [0, 0, -0.1 + i * 0.09]);
    t.add(C(0.01, 0.012, 0.4, 5), 0x5a3c26, [0, 0.1, 0.18]);
    const ti = this.inst(t.geo(), traps, this.mat, 0.0, true);
    if (ti) grp.add(ti);
    const si = this.inst(new Mk().add(C(0.014, 0.018, 0.3, 5), 0x5a3c26, [0, 0.0, 0]).geo(), stakes, this.mat, 0.0, true);
    if (si) grp.add(si);
    return grp;
  }
  private fishRacks(map: WorldMap, occ: Set<number>, cx: number, cy: number) {
    const W = map.width;
    const spots = this.pick(map, (x, y) => { const t = this.tAt(map, x, y); return (t === "grass" || t === "sand" || t === "meadow") && !occ.has(y * W + x) && !!this.towards(map, x, y, "water"); }, cx, cy, 4, 6, 30)
      .map(([x, y]) => { const d = this.towards(map, x, y, "water")!; return [x + 0.5 - d[0] * 0.1, y + 0.5 - d[1] * 0.1, Math.atan2(d[1], -d[0])] as [number, number, number]; });
    const m = new Mk();
    for (const s of [-1, 1]) { m.add(B(0.03, 0.55, 0.03), 0x5a3c26, [s * 0.3, 0.26, 0.08], [-0.25, 0, 0]); m.add(B(0.03, 0.55, 0.03), 0x5a3c26, [s * 0.3, 0.26, -0.08], [0.25, 0, 0]); }
    m.add(C(0.012, 0.012, 0.66, 5), 0x6b4a2e, [0, 0.52, 0], [0, 0, Math.PI / 2]);
    for (let i = 0; i < 7; i++) { // hanging fish
      m.add(new THREE.SphereGeometry(0.03, 6, 4), i % 2 ? 0xb09a70 : 0x9a8a68, [-0.24 + i * 0.08, 0.42, 0], [0, 0, 0], [0.6, 1.9, 0.5]);
      m.add(B(0.004, 0.06, 0.004), 0xd8d0b8, [-0.24 + i * 0.08, 0.49, 0]);
    }
    // smouldering fire pit below
    m.add(C(0.12, 0.13, 0.04, 10), 0x6a6a68, [0, 0.02, 0.35]);
    m.add(new THREE.SphereGeometry(0.07, 6, 4), 0x3a2a1e, [0, 0.04, 0.35], [0, 0, 0], [1, 0.4, 1]);
    return this.inst(m.geo(), spots);
  }

  // ------------------------------------------------------------ forest
  private forestEdge(map: WorldMap, occ: Set<number>) {
    const W = map.width;
    return (x: number, y: number) => { const t = this.tAt(map, x, y); return (t === "grass" || t === "meadow") && !occ.has(y * W + x) && !!this.towards(map, x, y, "forest"); };
  }
  private highSeats(map: WorldMap, occ: Set<number>, cx: number, cy: number) {
    const spots = this.pick(map, this.forestEdge(map, occ), cx, cy, 4, 10, 45).map(([x, y]) => { const d = this.towards(map, x, y, "forest")!; return [x + 0.5 + d[0] * 0.3, y + 0.5 + d[1] * 0.3, Math.atan2(-d[0], -d[1])] as [number, number, number]; });
    const m = new Mk();
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.add(C(0.02, 0.025, 1.05, 5), 0x6b4a2e, [sx * 0.15, 0.5, sz * 0.15], [sz * 0.06, 0, -sx * 0.06]);
    m.add(B(0.36, 0.03, 0.36), 0x8a6a48, [0, 0.95, 0]);
    for (const s of [-1, 1]) m.add(B(0.36, 0.14, 0.02), 0x7a5a38, [0, 1.04, s * 0.17]);
    m.add(B(0.02, 0.14, 0.36), 0x7a5a38, [-0.17, 1.04, 0]);
    m.add(B(0.44, 0.025, 0.44), 0x5a4a38, [0, 1.3, 0], [0.12, 0, 0]);
    for (const sx of [-1, 1]) m.add(B(0.02, 0.32, 0.02), 0x6b4a2e, [sx * 0.17, 1.15, 0.17]);
    // ladder
    for (const s of [-1, 1]) m.add(B(0.02, 1.0, 0.02), 0x8a6a48, [s * 0.08, 0.48, 0.32], [-0.3, 0, 0]);
    for (let i = 0; i < 6; i++) m.add(B(0.16, 0.015, 0.015), 0x8a6a48, [0, 0.12 + i * 0.15, 0.42 - i * 0.046]);
    return this.inst(m.geo(), spots);
  }
  private logStacks(map: WorldMap, occ: Set<number>, cx: number, cy: number) {
    const spots = this.pick(map, this.forestEdge(map, occ), cx + 3, cy + 3, 7, 6, 45).map(([x, y]) => { const d = this.towards(map, x, y, "forest")!; return [x + 0.5, y + 0.5, Math.atan2(d[1], -d[0]) + Math.PI / 2] as [number, number, number]; });
    const m = new Mk();
    for (let r = 0; r < 3; r++) for (let k = 0; k < 4 - r; k++) {
      m.add(C(0.055, 0.055, 0.6, 8), 0x7a5a3a, [-0.17 + k * 0.115 + r * 0.057, 0.055 + r * 0.1, 0], [Math.PI / 2, 0, 0]);
      for (const s of [-1, 1]) m.add(C(0.045, 0.045, 0.005, 8), 0xd8b880, [-0.17 + k * 0.115 + r * 0.057, 0.055 + r * 0.1, s * 0.302], [Math.PI / 2, 0, 0]);
    }
    for (const s of [-1, 1]) m.add(B(0.03, 0.34, 0.03), 0x5a3c26, [s * 0.28, 0.17, 0]);
    m.add(C(0.09, 0.1, 0.12, 8), 0x7a5a3a, [0.5, 0.06, 0.1]); // stump
    m.add(C(0.075, 0.075, 0.005, 8), 0xd8b880, [0.5, 0.122, 0.1]);
    return this.inst(m.geo(), spots);
  }

  // ------------------------------------------------------------ meadows
  private skeps(map: WorldMap, occ: Set<number>, cx: number, cy: number) {
    const W = map.width;
    const spots = this.pick(map, (x, y) => this.tAt(map, x, y) === "meadow" && !occ.has(y * W + x), cx, cy, 5, 6, 30).map(([x, y]) => [x + 0.5, y + 0.5, hash(x, y) * 6] as [number, number, number]);
    const m = new Mk();
    m.add(B(0.6, 0.03, 0.16), 0x8a6a48, [0, 0.16, 0]);
    for (const s of [-1, 1]) m.add(B(0.03, 0.16, 0.14), 0x6b4a2e, [s * 0.26, 0.08, 0]);
    for (const x of [-0.18, 0, 0.18]) {
      m.add(new THREE.SphereGeometry(0.075, 10, 7, 0, Math.PI * 2, 0, Math.PI / 2), 0xc8a050, [x, 0.175, 0], [0, 0, 0], [1, 1.35, 1]);
      for (let r = 0; r < 3; r++) m.add(new THREE.TorusGeometry(0.075 - r * 0.018, 0.008, 3, 12), 0xa88038, [x, 0.19 + r * 0.03, 0], [Math.PI / 2, 0, 0]);
      m.add(B(0.03, 0.02, 0.01), 0x2a2010, [x, 0.19, 0.074]);
    }
    return this.inst(m.geo(), spots);
  }

  // ------------------------------------------------------------ village
  private signposts(map: WorldMap, occ: Set<number>, cx: number, cy: number, R: number) {
    const W = map.width;
    // road tiles about R+4 from the centre with a non-road neighbour
    const roads = this.pick(map, (x, y) => this.tAt(map, x, y) === "road" && Math.abs(Math.hypot(x + 0.5 - cx, y + 0.5 - cy) - Math.min(R + 3, 26)) < 1.5, cx, cy, 6, 9, 40);
    const spots: [number, number, number][] = [];
    for (const [x, y] of roads) {
      const d = N4.find(([dx, dy]) => { const t = this.tAt(map, x + dx, y + dy); return t !== "road" && t !== "water" && t !== "plaza" && !occ.has((y + dy) * W + x + dx); });
      if (!d) continue;
      spots.push([x + 0.5 + d[0] * 0.55, y + 0.5 + d[1] * 0.55, Math.atan2(cx - x, cy - y)]);
      if (spots.length >= 4) break;
    }
    const m = new Mk();
    m.add(C(0.025, 0.03, 0.9, 6), 0x6b4a2e, [0, 0.45, 0]);
    const arms: [number, number, number][] = [[0.75, 0.0, 0x8a6a48], [0.62, 1.7, 0x9a7a50], [0.5, -1.4, 0x8a6a48]];
    arms.forEach(([y, yaw, c]) => {
      const dx = Math.sin(yaw), dz = Math.cos(yaw);
      m.add(B(0.3, 0.07, 0.02), c, [dx * 0.15 + dz * 0.0, y, dz * 0.15], [0, yaw - Math.PI / 2, 0]);
      m.add(new THREE.ConeGeometry(0.05, 0.06, 3), c, [dx * 0.32, y, dz * 0.32], [0, yaw, -Math.PI / 2], [1, 1, 0.3]);
    });
    // a compass rose cap (the Nordstein): iron needle pointing north
    m.add(C(0.05, 0.05, 0.02, 10), 0x3a3a3a, [0, 0.92, 0]);
    m.add(new THREE.ConeGeometry(0.02, 0.1, 4), 0xc0302a, [0, 0.95, -0.03], [-Math.PI / 2, 0, 0]);
    const grp = new THREE.Group();
    // posts are placed with yaw 0 so the needle points to north (−Z); arms differ by hash
    const im = this.inst(m.geo(), spots.map(([x, z]) => [x, z, 0] as [number, number, number]));
    if (im) grp.add(im);
    return grp;
  }
  private near(buildings: Building[], kinds: string[]) {
    return buildings.filter((b) => kinds.includes(b.kind)).map((b) => {
      const bx = b.x + b.w / 2, bz = b.y + b.h / 2, fx = b.door.x + 0.5, fz = b.door.y + 0.5;
      const yaw = Math.atan2(fx - bx, fz - bz);
      // beside the building, on the side opposite to the door's right
      const sx = Math.cos(yaw), sz = -Math.sin(yaw);
      return [bx - sx * (b.w / 2 + 0.75) + (fx - bx) * 0.55, bz - sz * (b.h / 2 + 0.75) + (fz - bz) * 0.55, yaw, 1.3] as [number, number, number, number];
    });
  }
  private plankStacks(buildings: Building[]) {
    const m = new Mk();
    for (const s of [-0.2, 0.2]) m.add(B(0.06, 0.05, 0.4), 0x5a3c26, [s, 0.025, 0]);
    for (let i = 0; i < 6; i++) m.add(B(0.6, 0.025, 0.07), i % 2 ? 0xd0a46a : 0xc89a5a, [0, 0.065 + Math.floor(i / 3) * 0.028, -0.1 + (i % 3) * 0.1]);
    for (let k = 0; k < 2; k++) m.add(C(0.06, 0.06, 0.7, 8), 0x7a5a3a, [0, 0.06, 0.32 + k * 0.13], [0, 0, Math.PI / 2]);
    return this.inst(m.geo(), this.near(buildings, ["wassermuehle", "mill"]));
  }
  private pipeStacks(buildings: Building[]) {
    const m = new Mk();
    for (let r = 0; r < 3; r++) for (let k = 0; k < 3 - r; k++) m.add(new THREE.CylinderGeometry(0.05, 0.05, 0.36, 10, 1, true), 0xb0603e, [-0.1 + k * 0.1 + r * 0.05, 0.05 + r * 0.085, 0], [Math.PI / 2, 0, 0]);
    for (let k = 0; k < 2; k++) m.add(C(0.055, 0.055, 0.03, 10), 0x2a1a12, [-0.05 + k * 0.1, 0.05, 0.17], [Math.PI / 2, 0, 0]);
    return this.inst(m.geo(), this.near(buildings, ["brickworks"]));
  }
  private windmill(map: WorldMap, occ: Set<number>, cx: number, cy: number) {
    const W = map.width, E = map.elevation;
    let best: [number, number] | undefined, bv = -1;
    for (let y = 2; y < map.height - 2; y++) for (let x = 2; x < W - 2; x++) {
      const d = Math.hypot(x - cx, y - cy);
      if (d < 13 || d > 34) continue;
      let ok = true;
      for (let yy = -1; yy <= 1 && ok; yy++) for (let xx = -1; xx <= 1; xx++) { const t = this.tAt(map, x + xx, y + yy); if (t !== "grass" && t !== "meadow" && t !== "rock" || occ.has((y + yy) * W + x + xx)) { ok = false; break; } }
      if (!ok) continue;
      const v = E[y * W + x]! - Math.abs(d - 18) * 0.003;
      if (v > bv) { bv = v; best = [x, y]; }
    }
    if (!best) return undefined;
    const [x, y] = best;
    const px = x + 0.5, pz = y + 0.5, gy = this.heightAt(px, pz);
    const grp = new THREE.Group();
    grp.position.set(px, gy, pz);
    grp.rotation.y = Math.atan2(cx - px, cy - pz); // sails face the village
    const m = new Mk();
    m.add(C(0.36, 0.48, 1.3, 12), 0xe8e0cc, [0, 0.65, 0]);            // stone tower (tower windmill)
    m.add(C(0.5, 0.5, 0.08, 12), 0xa89c88, [0, 0.04, 0]);
    m.add(new THREE.ConeGeometry(0.44, 0.5, 12), 0x3e4a5c, [0, 1.55, 0]); // slate cap
    m.add(new THREE.SphereGeometry(0.04, 8, 6), 0xdcb44a, [0, 1.83, 0]);
    m.add(B(0.18, 0.32, 0.03), 0x7a2a20, [0, 0.16, 0.47]);                // door
    for (const yy of [0.55, 0.95]) m.add(B(0.1, 0.14, 0.03), 0x2a2a2a, [0, yy, 0.44]);
    m.add(C(0.04, 0.04, 0.3, 6), 0x5a3c26, [0, 1.35, 0.42], [Math.PI / 2, 0, 0]); // axle
    const tower = new THREE.Mesh(m.geo(), this.mat);
    grp.add(tower);
    const s = new Mk();
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      s.add(B(0.045, 0.95, 0.03), 0x6b4a2e, [Math.sin(a) * 0.475, Math.cos(a) * 0.475, 0], [0, 0, -a]);
      s.add(B(0.2, 0.7, 0.01), 0xeee6d4, [Math.sin(a) * 0.55 + Math.cos(a) * 0.11, Math.cos(a) * 0.55 - Math.sin(a) * 0.11, -0.01], [0, 0, -a]);
    }
    s.add(new THREE.SphereGeometry(0.06, 8, 6), 0x5a3c26, [0, 0, 0]);
    const sails = new THREE.Mesh(s.geo(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }));
    sails.position.set(0, 1.35, 0.6);
    grp.add(sails);
    this.sails = sails;
    return grp;
  }
  private clockPost(map: WorldMap, occ: Set<number>, cx: number, cy: number) {
    const W = map.width;
    const [p] = this.pick(map, (x, y) => this.tAt(map, x, y) === "plaza" && !occ.has(y * W + x) && N4.some(([dx, dy]) => this.tAt(map, x + dx, y + dy) !== "plaza"), cx, cy, 1, 1, 12);
    if (!p) return undefined;
    const [x, y] = p;
    const grp = new THREE.Group();
    grp.position.set(x + 0.5, this.heightAt(x + 0.5, y + 0.5), y + 0.5);
    const m = new Mk();
    m.add(B(0.22, 0.12, 0.22), 0xa89c88, [0, 0.06, 0]);
    m.add(C(0.035, 0.045, 1.3, 8), 0x2a2826, [0, 0.75, 0]);
    m.add(B(0.26, 0.26, 0.26), 0x2a2826, [0, 1.5, 0]);
    m.add(new THREE.ConeGeometry(0.2, 0.16, 4), 0x2a2826, [0, 1.71, 0], [0, Math.PI / 4, 0]);
    m.add(new THREE.SphereGeometry(0.03, 8, 6), 0xdcb44a, [0, 1.81, 0]);
    grp.add(new THREE.Mesh(m.geo(), this.mat));
    // four clock faces from the civic atlas
    const faces: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 4; i++) {
      const g = new THREE.PlaneGeometry(0.22, 0.22);
      const uv = g.getAttribute("uv") as THREE.BufferAttribute;
      for (let k = 0; k < uv.count; k++) uv.setXY(k, R_CLOCK[0] + uv.getX(k) * (R_CLOCK[2] - R_CLOCK[0]), R_CLOCK[1] + uv.getY(k) * (R_CLOCK[3] - R_CLOCK[1]));
      g.translate(0, 0, 0.132); g.rotateY((i / 4) * Math.PI * 2); g.translate(0, 1.5, 0);
      faces.push(g);
    }
    const fg = new THREE.BufferGeometry();
    const all = faces.map((f) => f.toNonIndexed());
    const pos: number[] = [], nor: number[] = [], uvs: number[] = [];
    for (const f of all) { pos.push(...(f.getAttribute("position").array as Float32Array)); nor.push(...(f.getAttribute("normal").array as Float32Array)); uvs.push(...(f.getAttribute("uv").array as Float32Array)); f.dispose(); }
    for (const f of faces) f.dispose();
    fg.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    fg.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
    fg.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    grp.add(new THREE.Mesh(fg, signMaterial()));
    return grp;
  }
}
