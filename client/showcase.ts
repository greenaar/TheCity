// Model showcase: every building kind, a crowd in different states and rows of props.
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { AgentInfo, AgentState, Building, BuildingKind, Job, Prop, Season } from "../shared/protocol.ts";
import type { ModelCtx, TexName } from "./three/api.ts";
import { createBuilding, giveModels, giveTown } from "./three/buildings.ts"; import * as later from "./three/models/entw.ts";
import { buildTown } from "./three/models/stadt.ts"; giveModels(later); giveTown(buildTown); // everything at once here
import { KIT } from "./three/animals.ts";
import { createPerson } from "./three/people.ts";
import { createProps } from "./three/props.ts";

const q = new URLSearchParams(location.search);
const season = (q.get("season") ?? "summer") as Season;
const night = Number(q.get("night") ?? 0);
const view = q.get("view") ?? "all";

async function loadTextures(): Promise<Map<string, THREE.Texture>> {
  const out = new Map<string, THREE.Texture>();
  if (q.get("notex")) return out;
  let names: string[] = [];
  try { names = Object.keys(await (await fetch("/assets/tex/manifest.json")).json()); } catch { /* none */ }
  const loader = new THREE.TextureLoader();
  await Promise.all(names.map((n) => new Promise<void>((res) => {
    loader.load(`/assets/tex/${n}.webp`, (t) => {
      t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
      out.set(n, t); res();
    }, undefined, () => res());
  })));
  return out;
}

const texs = await loadTextures();
const ctx: ModelCtx = { tex: (n: TexName) => texs.get(n) ?? null, heightAt: () => 0, season };

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(2, devicePixelRatio));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05 - night * 0.5;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const sky = new THREE.Color(0xcfe3f0).lerp(new THREE.Color(0x1c2440), night);
scene.background = sky;
scene.fog = new THREE.Fog(sky, 30, 70);
const hemi = new THREE.HemisphereLight(0xdcecff, 0x6a5a40, 1.1 * (1 - night * 0.75));
scene.add(hemi);
const sun = new THREE.DirectionalLight(night > 0.5 ? 0x9fb4ff : 0xfff0d6, 2.6 * (1 - night * 0.8));
sun.position.set(-8, 14, 10);
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
sun.shadow.camera.left = -22; sun.shadow.camera.right = 22; sun.shadow.camera.top = 16; sun.shadow.camera.bottom = -16;
sun.shadow.camera.far = 60;
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
sun.shadow.radius = 4;
scene.add(sun);

const grass = ctx.tex("grass");
const groundMat = new THREE.MeshStandardMaterial({ color: grass ? 0xffffff : (season === "winter" ? 0xe8eef2 : 0x7fa85a), map: grass, roughness: 1 });
if (grass) { grass.repeat.set(20, 20); }
const ground = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), groundMat);
ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true;
scene.add(ground);

// ---------------------------------------------------------------- buildings
const kinds: [BuildingKind, number, number][] = [
  ["house", 2, 2], ["house", 2, 2], ["house", 2, 2], ["house", 2, 2], ["tavern", 4, 3], ["bakery", 3, 2], ["smithy", 3, 2],
  ["church", 4, 5], ["graveyard", 4, 3], ["school", 4, 3], ["mill", 3, 3], ["woodcutter", 3, 2], ["farm", 3, 3], ["well", 1, 1], ["market", 3, 1],
  ["saegewerk", 2, 2], ["saegewerk", 2, 2], ["saegewerk", 2, 2], ["forsthaus", 2, 2], ["forsthaus", 2, 2], ["kapelle", 2, 2],
  ["anleger", 2, 2], ["kleingarten", 3, 3], ["barbierstube", 2, 2], ["sendehaus", 2, 2], ["garage", 3, 2], ["tischlerei", 2, 2], ["badestelle", 2, 2], ["eiskeller", 2, 2], ["zahnstube", 2, 2], ["flugfeld", 3, 2], ["konditorei", 2, 2], ["stadtpark", 4, 4], ["riesenrad", 3, 2], ["seilbahn", 2, 2], ["backofen", 2, 2], ["uhrturm", 2, 2], ["palmenhaus", 3, 3], ["redaktion", 2, 2], ["dampfersteg", 2, 2], ["tierarztpraxis", 2, 2], ["detektei", 2, 2], ["skihuette", 2, 2], ["teehaus", 2, 2], ["botanik", 3, 2], ["karawanserei", 3, 2], ["windmuehle", 2, 2], ["korbmacherei", 2, 2], ["altbauhof", 3, 2], ["vermessung", 2, 2], ["hangbuehne", 3, 2], ["baggerhalle", 3, 2], ["rohrpost", 2, 2], ["schokofabrik", 3, 3], ["fundbuero", 2, 2], ["wasserturm", 2, 2], ["springbrunnen", 2, 2], ["irrgarten", 3, 3], ["kinderstube", 2, 2], ["signalturm", 2, 2], ["kaufhaus", 3, 2], ["sternwarte", 2, 2], ["kaeserei", 2, 2], ["seifensiederei", 2, 2], ["saline", 3, 2], ["papiermuehle", 3, 2], ["glockengiesserei", 3, 2], ["spielzeug", 2, 2], ["fernsprechamt", 2, 2], ["kino", 3, 2], ["remise", 3, 2], ["imkerei", 2, 2], ["zoo", 4, 4], ["obstgarten", 4, 3], ["obstgarten", 4, 3], ["obstgarten", 4, 3], ["toepferei", 2, 2], ["kloster", 4, 4], ["waschhaus", 2, 2], ["brauhaus", 2, 2], ["hafen", 3, 2], ["leuchtturm", 2, 2], ["bankhaus", 2, 2], ["druckerei", 2, 2], ["dom", 4, 4], ["hochschule", 3, 2], ["kraeutergarten", 2, 2], ["wachstube", 2, 2], ["farm", 3, 3], ["farm", 3, 3], ["erfinderhaus", 2, 2], ["fischteich", 3, 2], ["muehlteich", 3, 2], ["kelterei", 2, 2], ["weinberg", 4, 3], ["posthaus", 2, 2], ["museum", 2, 2], ["therme", 3, 2], ["musikpavillon", 2, 2], ["faerberei", 2, 2], ["glashaus", 2, 2], ["klause", 1, 1], ["berghuette", 2, 2], ["kaffeehaus", 2, 2], ["akademie", 3, 2], ["wetterwarte", 1, 1], ["kutschstation", 3, 2], ["alchemie", 2, 2], ["malstube", 2, 2], ["maschinenhaus", 3, 2], ["spritzenhaus", 2, 2], ["taubenhaus", 1, 1], ["bahnhof", 3, 2], ["gaswerk", 2, 2], ["theater", 4, 3], ["kassenhaus", 2, 2], ["telegrafenamt", 2, 2], ["fotoatelier", 2, 2], ["sportplatz", 5, 3], ["hotel", 3, 3],
];
const site = q.get("site") as BuildingKind | null; // ?site=wachstube: one building kind at eight stages of its construction
if (site) kinds.splice(0, kinds.length, ...Array.from({ length: 8 }, () => [site, 2, 2] as [BuildingKind, number, number]));
const only = q.get("only")?.split(","); if (only) kinds.splice(0, kinds.length, ...only.map((k) => kinds.find((o) => o[0] === k)!)); // ?only=akademie,malstube&view=only
const models: ReturnType<typeof createBuilding>[] = [];
let x = -24, row = 0, z = -9;
kinds.forEach(([kind, w, h], i) => {
  if (x + w > 24) { x = -24; z += 6; row++; }
  const b: Building = { id: `b${i}`, kind, name: `${kind} ${i}`, x, y: z, w, h, door: { x: x + Math.floor(w / 2), y: z + h } };
  const st = kinds.slice(0, i + 1).filter((o) => o[0] === kind).length; // [Forest] one model per stage
  if ((kind === "saegewerk" || kind === "forsthaus" || kind === "obstgarten") && st > 1) b.ausbau = st as 2 | 3;
  if (q.has("ausbau")) b.ausbau = Number(q.get("ausbau")) as 2 | 3; // ?only=maschinenhaus&ausbau=2: with the dynamo
  if (site) { b.construction = [0.2, 0.34, 0.4, 0.43, 0.46, 0.49, 0.7, 1][i]!; if (i === 7) b.construction = undefined; }
  if (q.has("built")) b.construction = Number(q.get("built")); // ?only=akademie&built=0.6: half finished
  const m = createBuilding(b, ctx);
  m.setNight(night); m.setSeason(season);
  scene.add(m.root);
  models.push(m);
  x += w + 1.2;
});

// ---------------------------------------------------------------- people
const looks = [
  { skin: "#f1c7a5", hair: "#5a3a22", shirt: "#3f6ea8", pants: "#4a4038" },
  { skin: "#e0b088", hair: "#d8b060", shirt: "#c8463c", pants: "#3c3a48" },
  { skin: "#c48d68", hair: "#2a2020", shirt: "#4c8a4a", pants: "#5a4a3a" },
  { skin: "#f3d0b5", hair: "#8a4a2a", shirt: "#e0b040", pants: "#3a4a5a" },
];
const crowd: { job: Job; sex: "f" | "m"; st: Partial<AgentState>; hat?: string }[] = [
  { job: "farmer", sex: "m", st: { moving: true, activity: "walking" }, hat: "#d8c07a" },
  { job: "farmer", sex: "f", st: { moving: false, activity: "working" }, hat: "#d8c07a" },
  { job: "smith", sex: "m", st: { activity: "working" } },
  { job: "woodcutter", sex: "m", st: { activity: "walking", moving: true, carrying: "wood" }, hat: "#5a3d2b" },
  { job: "priest", sex: "m", st: { activity: "praying" } },
  { job: "baker", sex: "f", st: { activity: "working" }, hat: "#ffffff" },
  { job: "innkeeper", sex: "m", st: { activity: "drinking" } },
  { job: "merchant", sex: "f", st: { activity: "trading" }, hat: "#2e2a40" },
  { job: "teacher", sex: "f", st: { activity: "talking" } },
  { job: "scholar", sex: "m", st: { activity: "learning" } },
  { job: "child", sex: "f", st: { moving: true, activity: "walking" } },
  { job: "child", sex: "m", st: { activity: "exploring" } },
  { job: "elder", sex: "m", st: { moving: true, activity: "walking" } },
  { job: "elder", sex: "f", st: { activity: "mourning" } },
  { job: "miller", sex: "m", st: { moving: true, activity: "walking", carrying: "flour" }, hat: "#ffffff" },
  { job: "farmer", sex: "m", st: { moving: true, activity: "walking", carrying: "wheat" } },
  { job: "baker", sex: "m", st: { moving: false, activity: "idle", carrying: "bread" } },
  { job: "merchant", sex: "m", st: { activity: "idle", carrying: "tools" } },
  { job: "scholar", sex: "f", st: { activity: "idle", carrying: "herbs" } },
  { job: "merchant", sex: "m", st: { activity: "eating" } },
  { job: "farmer", sex: "f", st: { activity: "idle", carrying: "coins" } },
  { job: "innkeeper", sex: "f", st: { activity: "talking" } },
];
const people = crowd.map((c, i) => {
  const info: AgentInfo = {
    id: `a${i}`, name: `P${i}`, sex: c.sex, birthYear: 1, job: c.job, homeId: "b0", parents: [],
    temperament: { curiosity: 0.5, anxiety: 0.5, sociability: 0.5, stubbornness: 0.5 }, conscience: 0.5,
    look: { ...looks[i % looks.length]!, ...(q.has("green") ? { green: true as const } : {}), hair: c.job === "elder" ? "#d0d0d0" : looks[i % looks.length]!.hair, hat: c.hat, ...(q.has("cuts") ? { cut: Number(q.get("cuts")) || [0, 1, 2, 3, 4, 5, 6, 9][i % 8]! } : {}), ...(q.has("ache") && i % 2 === 0 ? { ache: true as const } : {}), ...(q.has("mask") ? { mask: 1 + i % 4 } : {}) }, // ?view=people&cuts: haircuts [Barber]
  };
  const p = createPerson(info, ctx);
  const col = i % 11, rw = Math.floor(i / 11);
  p.root.position.set(-6 + col * 0.9, 0, 9 + rw * 1.1);
  if (i === 4) p.setHighlight(true);
  scene.add(p.root);
  const st: AgentState = {
    id: info.id, x: 0, y: 0, facing: "s", moving: false, activity: "idle", emotion: "calm", shown: "calm", intensity: 0.5,
    needs: { hunger: 0, energy: 1, social: 0, curiosity: 0, faith: 0 }, mood: 0, intent: "", ...c.st,
  };
  return { p, st };
});

// ---------------------------------------------------------------- props
const props: Prop[] = [];
const kindsP: Prop["kind"][] = ["tree_oak", "tree_pine", "bush", "stone", "flowers", "wheat", "stump"];
kindsP.forEach((k, ki) => {
  for (let i = 0; i < 9; i++) props.push({ kind: k, x: 6 + i * (k.startsWith("tree") ? 1.0 : 0.95), y: 7.5 + ki * 0.9 + (k.startsWith("tree") ? 0 : 0.3), v: (i * 0.137 + ki * 0.31) % 1 });
});
// a small forest + field patch
for (let i = 0; i < 40; i++) props.push({ kind: i % 3 ? "tree_pine" : "tree_oak", x: 17 + (i % 8) * 0.7 + ((i * 7) % 5) * 0.08, y: 7 + Math.floor(i / 8) * 0.8, v: (i * 0.618) % 1 });
for (let i = 0; i < 16; i++) props.push({ kind: "wheat", x: -14.5 + (i % 4), y: 9.5 + Math.floor(i / 4), v: (i * 0.37) % 1 });
const pm = createProps(props, ctx);
scene.add(pm.root);

if (q.has("animals")) [KIT.ox(), KIT.horse()].forEach((g, i) => { const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, color: i ? 0xa8784c : 0xc89868, roughness: 0.9 })); m.position.set(-2 + i * 1.5, 0, 10.6); m.rotation.y = 0.9; m.castShadow = true; scene.add(m); }); // ?view=people&only=garage&animals

// ---------------------------------------------------------------- camera
const cam = new THREE.PerspectiveCamera(35, innerWidth / innerHeight, 0.1, 200);
const views: Record<string, [number[], number[]]> = {
  all: [[0, 26, 30], [0, 0, 1]],
  site: [[-11.5, 11, 5], [-11.5, 0.4, -8]],
  only: [[-19, 4.6, -0.6], [-19, 0.6, -8]],
  houses: [[-17, 6.5, 2.5], [-17, 0.5, -7.5]],
  buildings2: [[0, 7, 4], [0, 0.6, -6]],
  church: [[3, 8, 4], [2, 1.5, -6]],
  people: [[-1.2, 1.6, 12.8], [-1.2, 0.25, 9.6]],
  props: [[10, 4.5, 15], [10, 0.5, 9]],
  row2: [[-8, 8, 8], [-8, 0.6, -2]],
  mill: [[19.5, 4.5, 0], [19.5, 0.6, -7.5]],
  farm: [[-20, 5, 5.5], [-20, 0.4, -1.5]],
  smithy: [[-2.5, 3.5, -1.5], [-0.5, 0.4, -8]],
};
const [cp, ct] = views[view] ?? views.all!;
cam.position.set(cp![0]!, cp![1]!, cp![2]!);
const controls = new OrbitControls(cam, renderer.domElement);
controls.target.set(ct![0]!, ct![1]!, ct![2]!);
controls.update();
addEventListener("resize", () => { renderer.setSize(innerWidth, innerHeight); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); });

const clock = new THREE.Clock();
let frames = 0;
renderer.setAnimationLoop(() => {
  const dt = clock.getDelta(), t = clock.elapsedTime;
  for (const m of models) m.update(dt, t);
  for (const { p, st } of people) p.update(st, dt, t);
  pm.update(dt, t);
  renderer.render(scene, cam);
  if (++frames === 30) {
    const i = renderer.info;
    console.log(`[showcase] calls=${i.render.calls} tris=${i.render.triangles} geos=${i.memory.geometries} tex=${i.memory.textures} textures=${texs.size}`);
  }
});
