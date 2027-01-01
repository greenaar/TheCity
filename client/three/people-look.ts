// [Visuals] Individual villager looks: face (eyes, brows, nose, mouth, cheeks, beards), hairstyles, hair greying,
// skin variation, body proportions by age/sex, clothing by job, wealth (house tier) and season.
// Everything is derived deterministically from the agent id (+ age bucket, season, tier), so a person always
// looks the same. people.ts turns the parts into ONE skinned mesh per person (one draw call).
//
// Coordinate frames (unit figure, before the per-person warp):
//   torso parts: "feet space" (y = 0 at the soles; hip at 0.155, shoulders ≈ 0.28, neck top 0.33)
//   head parts:  head pivot (y = 0 at the neck top), head sphere radius HR centred at y = HR, face towards +z
//   arm parts:   shoulder pivot, hanging down -y;  leg parts: hip pivot, hanging down -y
//   face bones:  eyes / mouth / browL / browR are children of the head (blink, smile, frown)
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { AgentInfo, Job, Season } from "../../shared/protocol.ts";
import { rng, strSeed } from "./models/kit.ts";

// ---------------------------------------------------------------- geometry helpers (also used by people.ts)
/** [Residents] part: geometry, colour, placement, material class (0 skin, 1 cloth, 2 hair, 3 glossy: eyes/metal) */
export type Part = [THREE.BufferGeometry, THREE.ColorRepresentation, THREE.Matrix4?, number?];
export const SKIN = 0, CLOTH = 1, HAIR = 2, GLOSS = 3;
const tc = new THREE.Color();
/** colour objects that stand for skin / hair (so parts pick the right shading class without tagging each one) */
const CLS = new WeakMap<object, number>();
const tag = <T extends THREE.Color>(c: T, cls: number): T => { CLS.set(c, cls); return c; };
export function M(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  return new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
}
/** material class of a part */
export const classOf = ([, col, , cls]: Part) => cls ?? (typeof col === "object" ? CLS.get(col) : undefined);
/** Bake parts (with per-part colour and material class) into one non-indexed geometry with position/normal/color/aMat. */
export function merge(parts: Part[]): THREE.BufferGeometry {
  const geos = parts.map(([g0, col, m, cls]) => {
    const g = g0.index ? g0.toNonIndexed() : g0.clone();
    g0.dispose();
    if (m) g.applyMatrix4(m);
    for (const n of Object.keys(g.attributes)) if (n !== "position" && n !== "normal") g.deleteAttribute(n);
    tc.set(col);
    const cnt = g.getAttribute("position").count;
    const arr = new Float32Array(cnt * 3);
    for (let i = 0; i < cnt; i++) { arr[i * 3] = tc.r; arr[i * 3 + 1] = tc.g; arr[i * 3 + 2] = tc.b; }
    g.setAttribute("color", new THREE.BufferAttribute(arr, 3));
    g.setAttribute("aMat", new THREE.BufferAttribute(new Float32Array(cnt).fill(cls ?? (typeof col === "object" && CLS.has(col) ? CLS.get(col)! : CLOTH)), 1));
    return g;
  });
  const out = mergeGeometries(geos, false)!;
  for (const g of geos) g.dispose();
  out.computeBoundingSphere();
  return out;
}
/** [Residents] level of detail while building a figure: the far version uses fewer segments and drops tiny details */
let LITE = false;
const seg = (n: number, min: number) => (LITE ? Math.max(min, Math.round(n * 0.5)) : n);
export const sph = (r: number, w = 12, h = 9) => new THREE.SphereGeometry(r, seg(Math.min(w, 10), 5), seg(Math.min(h, 7), 4)); // [Residents] small parts: ≤10×7
export const cap = (r: number, l: number, s = 10) => new THREE.CapsuleGeometry(r, l, LITE ? 2 : 3, seg(Math.min(s, 8), 5));
export const cyl = (a: number, b: number, h: number, s = 10) => new THREE.CylinderGeometry(a, b, h, seg(s, 5));
export const lathe = (pts: [number, number][], s = 12, phi0 = 0, phiLen = Math.PI * 2) =>
  new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg(s, 7), phi0, phiLen);
/** push only in the detailed version */
const fine = (arr: Part[], ...parts: Part[]) => { if (LITE) { for (const [g] of parts) g.dispose(); return; } arr.push(...parts); };
const darken = (c: THREE.ColorRepresentation, f: number) => new THREE.Color(c).multiplyScalar(f);
const mix = (a: THREE.ColorRepresentation, b: THREE.ColorRepresentation, t: number) => new THREE.Color(a).lerp(new THREE.Color(b), t);
function vary(c: THREE.ColorRepresentation, r: () => number, dh: number, ds: number, dl: number): THREE.Color {
  const col = new THREE.Color(c), hsl = { h: 0, s: 0, l: 0 };
  col.getHSL(hsl);
  return col.setHSL((hsl.h + (r() - 0.5) * 2 * dh + 1) % 1, THREE.MathUtils.clamp(hsl.s * (1 + (r() - 0.5) * 2 * ds), 0, 1), THREE.MathUtils.clamp(hsl.l * (1 + (r() - 0.5) * 2 * dl), 0.02, 0.97));
}
function saturate(c: THREE.Color, k: number, lk = 1): THREE.Color {
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  return c.setHSL(hsl.h, Math.min(1, hsl.s * k), Math.min(0.97, hsl.l * lk));
}
const pick = <T>(r: () => number, a: readonly T[]): T => a[Math.floor(r() * a.length) % a.length]!;

// ---------------------------------------------------------------- environment (set by main3d / scene)
export const PEOPLE_ENV = {
  /** current village year (0 = unknown → ages from job) */
  year: 0,
  /** wealth class 0..3 of a home (house look tier), undefined = unknown */
  tierOf: (_homeId: string): number | undefined => undefined,
};

/** special figures keep their hand-made costume (no seasonal/wealth changes) */
const SPECIAL = new Set<Job>(["juggler", "philosopher", "mathematician", "mystic", "pilgrim", "peddler", "priest"]);
const WORKERS = new Set<Job>(["farmer", "woodcutter", "smith", "miner", "charcoaler", "baker", "miller", "hunter", "carpenter", "brickmaker", "limeburner", "glassmaker"]); // [Economy] + new trades

// [Residents] elbows (foreL/foreR) and knees (shinL/shinR) for richer gestures
export type BoneName = "body" | "upper" | "head" | "armL" | "foreL" | "armR" | "foreR" | "legL" | "shinL" | "legR" | "shinR" | "eyes" | "mouth" | "browL" | "browR";
export const BONES: BoneName[] = ["body", "upper", "head", "armL", "foreL", "armR", "foreR", "legL", "shinL", "legR", "shinR", "eyes", "mouth", "browL", "browR"];

export interface FigureSpec {
  parts: Record<BoneName, Part[]>;
  robe: boolean;
  /** overall body scale (height) and head scale */
  scale: number; headK: number;
  /** body space: hip height (upper pivot); upper space: shoulder pivot, head pivot; body space: leg pivots */
  hip: number; shoulderY: number; shoulderX: number; neckY: number; legX: number;
  armLen: number;
  /** [Residents] elbow / knee pivots below the shoulder / hip, forearm length (to the hand) */
  elbowY: number; kneeY: number; foreLen: number;
  /** feet-space height of the top of the head incl. hat (before scale) */
  top: number;
  /** head space positions of the face bones */
  eyeY: number; eyeZ: number; mouthY: number; mouthZ: number; browY: number; browZ: number; browX: number;
  kid: boolean; elder: boolean; stoop: number;
  /** key of the inputs that change the look over time (age bucket, season, tier) */
  key: string;
}

export const HR = 0.072;
/** z of the head-sphere surface at (x, y) in head space */
const zs = (x: number, y: number) => Math.sqrt(Math.max(0, HR * HR - x * x - (y - HR) * (y - HR)));

function ageOf(info: AgentInfo): number {
  if (PEOPLE_ENV.year > 0) return Math.max(0, PEOPLE_ENV.year - info.birthYear);
  return info.job === "child" ? 8 : info.job === "elder" ? 66 : 35;
}
function ageBucket(age: number, job: Job): number {
  if (job === "child" || age < 18) return Math.min(18, Math.floor(age)); // children change every year
  return 18 + Math.floor((age - 18) / 6);
}
export function lookKey(info: AgentInfo, season: Season): string {
  return `${ageBucket(ageOf(info), info.job)}|${season}|${PEOPLE_ENV.tierOf(info.homeId) ?? -1}|${info.job}|${info.look.hat ?? ""}|${info.look.shirt}|${info.look.hair}|${info.look.cut ?? 0}|${info.look.ache ? 1 : 0}|${info.look.mask ?? 0}|${info.look.green ? 1 : 0}`;
}

const EYES = [0x4a2e1e, 0x3a2416, 0x5a7aa0, 0x4f6f8f, 0x6a7a4a, 0x7a5a30, 0x3a4a5a];
const SCARF = [0xb8342c, 0x2f5a8a, 0xe0c060, 0x4a7a4a, 0xf2ece0, 0x8a4a7a, 0xc8783a];
const WOOL = [0x6a4a32, 0x5a5a60, 0x3f4f3a, 0x6a2e2a, 0x2f3a52, 0x7a6a50, 0x4a3a4a];
const BODICE = [0x2a2a30, 0x7a1e22, 0x2a5a42, 0x2a3a62, 0x6a2a52, 0x5a3a24, 0x8a2a2a, 0x3a5a6a];
const APRON = [0xf1ebdc, 0xe8e4d8, 0x9ab4d0, 0x6a84a8, 0xd8c8a8, 0xc89aa0, 0x8aa080, 0x5a6e8a];
const SHOES = [0x3a2a20, 0x2a201a, 0x4a3426, 0x1e1a18];

export function buildFigure(info: AgentInfo, season: Season, lite = false): FigureSpec {
  LITE = lite;
  try { return buildFigure0(info, season); } finally { LITE = false; }
}
function buildFigure0(info: AgentInfo, season: Season): FigureSpec {
  const L = info.look;
  const job = info.job;
  const r = rng(strSeed(info.id + ":look") ^ 0x5bd1e995);       // stable per person
  const rs = rng(strSeed(info.id + ":" + season) ^ 0x2c1b3c6d);   // stable per person and season
  r(); rs(); r();
  const f = info.sex === "f";
  const age = ageOf(info);
  const special = SPECIAL.has(job);
  const tier = PEOPLE_ENV.tierOf(info.homeId) ?? 1;
  const kid = job === "child" || age < 14;
  const toddler = kid && age < 3;
  const old = job === "elder" || age >= 60;
  const winter = season === "winter" && !special;
  const cold = (winter || (season === "autumn" && rs() < 0.35)) && !special;
  const warm = season === "summer" || (season === "spring" && rs() < 0.4);
  const robe = job === "priest" || job === "philosopher" || job === "pilgrim"; // [Figures] Philosoph cloak; [Angel/Demon] pilgrim robe

  // ---- proportions
  let scale: number, headK: number, legK: number, torsoK: number, girth: number;
  if (kid) {
    const a = Math.min(13, age);
    scale = toddler ? 0.56 + a * 0.03 : 0.62 + a * 0.026;
    headK = toddler ? 1.5 : 1.45 - a * 0.016;
    legK = toddler ? 0.7 : 0.76 + a * 0.01;
    torsoK = toddler ? 0.86 : 0.9 + a * 0.006;
    girth = toddler ? 1.06 : 0.92 + r() * 0.1;
  } else {
    const teen = age < 18;
    scale = (f ? 0.96 : 1.02) + (r() - 0.5) * 0.09 - (teen ? 0.04 : 0) - (old ? 0.03 : 0);
    headK = teen ? 1.3 : 1.24; // [Residents] stylised miniature: big heads read well from the tilted top-down camera
    legK = 0.86 + (r() - 0.5) * 0.08;
    torsoK = 1 + (r() - 0.5) * 0.06;
    girth = 1 + (r() - 0.5) * 0.16 + (tier - 1) * 0.025 + (age > 40 ? 0.04 : 0) - (teen ? 0.06 : 0) + (f ? -0.02 : 0);
  }
  const stoop = old && job !== "elder" ? 0.1 : 0;

  // ---- colours
  const skin = tag(vary(L.green ? "#62b046" /* [Soap maker] strong, since the light on skin is warm */ : L.skin, r, 0.012, 0.1, 0.035), SKIN);
  const skinD = tag(darken(skin, 0.9), SKIN);
  let hair = new THREE.Color(L.hair);
  if (kid) hair = mix(hair, 0xe0c080, 0.12 + (toddler ? 0.15 : 0));
  const grey = special ? 0 : old ? 1 : age >= 38 ? Math.min(0.85, (age - 38) / 25 + r() * 0.15) : 0;
  if (grey > 0 && job !== "elder") hair = mix(hair, r() < 0.5 ? 0xd8d6d0 : 0xb0aca6, grey);
  hair = tag(vary(hair, r, 0.01, 0.1, 0.06), HAIR);
  const hairD = tag(darken(hair, 0.8), HAIR);
  const tierCol = (c: THREE.ColorRepresentation, rr: () => number) => {
    const col = vary(c, rr, 0.015, 0.12, 0.08);
    if (special) return new THREE.Color(c);
    return tier <= 0 ? saturate(col, 0.72, 0.9) : tier >= 3 ? saturate(col, 1.12, 1.03) : col;
  };
  const shirt = job === "priest" ? new THREE.Color(0x2a2b33) : tierCol(L.shirt, r);
  const pants = job === "priest" ? new THREE.Color(0x2a2b33) : robe ? shirt : tierCol(L.pants, r);
  const gold = tier >= 2 ? 0xd2aa48 : 0x8a6a48;
  const shoes = pick(r, SHOES);
  const eyeCol = pick(r, EYES);

  const P: Record<BoneName, Part[]> = { body: [], upper: [], head: [], armL: [], foreL: [], armR: [], foreR: [], legL: [], shinL: [], legR: [], shinR: [], eyes: [], mouth: [], browL: [], browR: [] };
  const torso = P.upper; // feet space for now, warped + shifted below
  const head = P.head;

  // ================================================================ torso
  const apron = (col: THREE.ColorRepresentation, y0: number, y1: number, r0: number, r1: number, w = 0.36) =>
    torso.push([new THREE.CylinderGeometry(r1, r0, y1 - y0, 12, 1, true, -Math.PI * w, Math.PI * w * 2), col, M(0, (y0 + y1) / 2, 0)]);
  let sleeve: THREE.ColorRepresentation = shirt;
  let puff: THREE.ColorRepresentation | null = null;
  let rolled = false;
  let dress = false;
  if (robe) {
    torso.push([lathe([[0.0, 0.0], [0.095, 0.0], [0.085, 0.08], [0.066, 0.17], [0.062, 0.24], [0.05, 0.29], [0.022, 0.312], [0, 0.315]]), shirt]);
    if (job === "priest") torso.push([cyl(0.03, 0.03, 0.012, 10), 0xf3f0e6, M(0, 0.305, 0.004)]);
    else torso.push([cyl(0.061, 0.07, 0.02, 12), 0x4a3020, M(0, 0.15, 0)]); // [Figures] rope belt on the Philosoph's cloak
  } else if (f || toddler) {
    dress = true;
    const skirt = f && !kid && !special && r() < 0.55 ? tierCol(pick(r, [L.pants, "#4a3a5a", "#5a3a2a", "#2f3a4a", "#5a2a2a", "#3a4a3a"]), r) : shirt;
    const flare = toddler ? 0.078 : kid ? 0.082 : 0.086 + r() * 0.01;
    torso.push([lathe([[0.0, 0.05], [flare, 0.05], [flare * 0.89, 0.11], [0.06, 0.17], [0.0, 0.17]]), skirt]);
    torso.push([lathe([[0.0, 0.05], [flare + 0.0025, 0.05], [flare * 0.925 + 0.0015, 0.095], [0.0, 0.095]]), darken(skirt, 0.82)]);
    torso.push([lathe([[0.0, 0.165], [0.06, 0.165], [0.058, 0.23], [0.05, 0.285], [0.022, 0.31], [0, 0.312]]), shirt]);
    if (tier >= 2 && !kid && r() < 0.6) torso.push([lathe([[flare + 0.003, 0.052], [flare * 0.97 + 0.002, 0.07]], 16), darken(skirt, 0.55)]); // hem band
    // bodice over a white blouse: the most typical village dress
    if (f && !special && job !== "healer" && r() < (kid ? 0.35 : 0.7)) {
      const bod = tierCol(pick(r, BODICE), r);
      torso.push([lathe([[0.0628, 0.16], [0.0618, 0.2], [0.0602, 0.24], [0.0545, 0.272], [0.0, 0.272]], 14), bod]);
      torso.push([lathe([[0.0, 0.27], [0.0512, 0.27], [0.0505, 0.285], [0.023, 0.311], [0, 0.313]], 14), 0xf4f0e6]);
      for (const y of [0.2, 0.225, 0.25]) torso.push([new THREE.BoxGeometry(0.016, 0.003, 0.004), tier >= 2 ? 0xe0c060 : 0xe8e0d0, M(0, y, 0.0615 - (y - 0.2) * 0.06)]);
      sleeve = 0xf4f0e6; if (r() < 0.5) puff = 0xf4f0e6;
    }
    // apron
    if (!special && job !== "baker" && job !== "innkeeper" && job !== "miller" && job !== "healer" && job !== "weaver") {
      const pA = kid ? 0.5 : job === "farmer" || job === "elder" ? 0.85 : 0.6;
      if (r() < pA) {
        const ac = tierCol(pick(r, APRON), r);
        if (kid) apron(ac, 0.09, 0.27, flare * 0.95 + 0.009, 0.063, 0.4); // pinafore
        else apron(ac, 0.085, 0.17, flare * 0.95 + 0.01, 0.0655, 0.34);
        torso.push([cyl(0.0612, 0.0612, 0.008, 14), ac, M(0, 0.17, 0)]); // apron string
      }
    }
  } else {
    torso.push([lathe([[0.0, 0.145], [0.058, 0.145], [0.062, 0.18], [0.06, 0.24], [0.052, 0.285], [0.024, 0.31], [0, 0.312]]), shirt]);
    const belt = tier >= 2 ? 0x2a1c14 : pick(r, [0x4a3020, 0x5a3a24, 0x3a2a20]);
    torso.push([cyl(0.061, 0.061, 0.02, 12), belt, M(0, 0.165, 0)]); // belt
    torso.push([new THREE.BoxGeometry(0.014, 0.014, 0.006), gold, M(0, 0.165, 0.062)]);
    if (!special) {
      // potbelly for some older / well-off men
      if (!kid && age > 38 && r() < 0.28 + tier * 0.08) torso.push([sph(0.05, 10, 8), shirt, M(0, 0.2, 0.022, 0, 0, 0, 1.15, 1, 0.9)]);
      // vest (Weste), coat (Rock) or suspenders
      const pv = kid ? 0.12 : [0.15, 0.35, 0.55, 0.8][Math.max(0, Math.min(3, tier))]!;
      const coat = !kid && (job === "merchant" || job === "teacher" || job === "scholar" || (tier >= 3 && r() < 0.5));
      if (coat) {
        const cc = tierCol(job === "merchant" ? darken(L.shirt, 0.75) : pick(r, [0x2f3a52, 0x3a2a24, 0x2a3a30, 0x4a3a50, 0x202024]), r);
        torso.push([lathe([[0.074, 0.07], [0.07, 0.12], [0.066, 0.17], [0.065, 0.2], [0.0635, 0.24], [0.0555, 0.285], [0.03, 0.308]], 14, 0.32, Math.PI * 2 - 0.64), cc]);
        for (const y of [0.19, 0.22, 0.25]) torso.push([sph(0.0055, 6, 4), gold, M(0.022, y, 0.0605)]);
        torso.push([cyl(0.03, 0.026, 0.014, 10), 0xf3f0e6, M(0, 0.306, 0.004)]); // collar
        sleeve = cc;
      } else if (r() < pv) {
        const vc = tierCol(pick(r, [0x7a1e22, 0x2a4a3a, 0x24304a, 0x5a3a24, 0x3a3a40, 0x6a5a2a, 0x8a6a3a]), r);
        torso.push([lathe([[0.0645, 0.165], [0.0632, 0.2], [0.0615, 0.24], [0.0545, 0.283], [0.035, 0.302]], 14, 0.3, Math.PI * 2 - 0.6), vc]);
        for (const y of [0.19, 0.215, 0.24, 0.265]) torso.push([sph(0.0045, 6, 4), gold, M(0.019, y, 0.0605 - (y - 0.19) * 0.06)]);
      } else if (WORKERS.has(job) || kid) {
        const sc = kid ? 0x6a4a2a : 0x4a3020;
        for (const s of [-1, 1]) for (const z of [-1, 1]) torso.push([new THREE.BoxGeometry(0.011, 0.085, 0.005), sc, M(s * 0.028, 0.215, z * 0.06, z * 0.08, 0, s * 0.06)]); // [Residents] straps front + back
      }
      // neckerchief
      if (!coat && !kid && r() < 0.35) torso.push([new THREE.TorusGeometry(0.027, 0.008, 5, 12), tierCol(pick(r, SCARF), r), M(0, 0.304, 0.004, Math.PI / 2 + 0.15)]);
      rolled = warm && WORKERS.has(job) && !coat && r() < 0.7;
    }
  }
  // job aprons (the classic trades stay recognizable)
  if (job === "smith") apron(0x5a3a24, 0.1, 0.27, 0.068, 0.064);
  if (job === "baker" || job === "innkeeper" || job === "miller") apron(0xf6f2ea, 0.1, 0.25, 0.068, 0.065);
  if (job === "healer" || job === "weaver") apron(job === "healer" ? 0xdfe8d0 : 0xb89ac8, 0.1, 0.25, 0.068, 0.065); // [Life]
  if (job === "hunter") torso.push([lathe([[0.0645, 0.165], [0.0632, 0.2], [0.0615, 0.24], [0.0545, 0.283], [0.035, 0.302]], 14, 0.3, Math.PI * 2 - 0.6), 0x3a4a24]); // [Life] loden vest
  if (job === "watchman") torso.push([lathe([[0.08, 0.06], [0.072, 0.15], [0.066, 0.2], [0.064, 0.24], [0.056, 0.285], [0.03, 0.31]], 14, 0.28, Math.PI * 2 - 0.56), 0x1e2430]); // [Life] night watch coat
  // [Figures] juggler: half-and-half tunic + bells on the belt; mathematician: white collar; mystic (star-reader): starry shawl
  if (job === "juggler") { apron(0xf0c020, 0.17, 0.3, 0.064, 0.056); for (const s of [-1, 0, 1]) torso.push([sph(0.011, 6, 5), 0xe8c040, M(s * 0.04, 0.15, 0.058)]); }
  if (job === "mathematician") torso.push([cyl(0.034, 0.03, 0.014, 10), 0xf3f0e6, M(0, 0.305, 0.004)]);
  // [Angel/Demon] pilgrim: scallop shell on the chest; peddler: long dark-red coat tails, gold buttons, crimson cravat
  if (job === "pilgrim") { torso.push([sph(0.016, 8, 6), 0xf4ecd8, M(0, 0.25, 0.058, 0, 0, 0, 1, 1, 0.35)]); torso.push([cyl(0.072, 0.09, 0.05, 12), 0xd2c8b2, M(0, 0.03, 0)]); }
  if (job === "peddler") {
    torso.push([new THREE.CylinderGeometry(0.068, 0.088, 0.13, 14, 1, true), darken(shirt, 0.85), M(0, 0.1, 0)]);
    for (const y of [0.2, 0.235, 0.27]) torso.push([sph(0.007, 6, 4), 0xd8b048, M(0, y, 0.06)]);
    torso.push([sph(0.017, 8, 6), 0x9a1c28, M(0, 0.3, 0.02, 0, 0, 0, 1, 0.8, 0.6)]);
  }
  if (job === "mystic") { torso.push([new THREE.CylinderGeometry(0.066, 0.082, 0.1, 12, 1, true), 0x2a1a4a, M(0, 0.25, 0)]); for (let i = 0; i < 5; i++) torso.push([sph(0.006, 4, 3), 0xf0e070, M(Math.cos(i * 1.3) * 0.075, 0.23 + (i % 2) * 0.03, Math.sin(i * 1.3) * 0.075)]); }
  // patches on poor clothes
  if (!special && tier <= 0 && !robe && r() < 0.7) {
    const pc = mix(shirt, pick(r, [0x8a7a5a, 0x6a5a4a, 0x9a8a6a]), 0.6);
    torso.push([new THREE.BoxGeometry(0.022, 0.02, 0.004), pc, M(-0.028, 0.215, 0.056, 0, -0.45, 0.2)]);
  }
  // shoulder shawl – older women, cold days
  const shawl = f && !kid && !special && (old ? r() < 0.8 : r() < 0.25) || (cold && f && !kid && rs() < 0.6);
  if (shawl) {
    const sc = tierCol(cold ? pick(rs, WOOL) : pick(r, [0xe8dcc0, 0x7a2e2a, 0x2e4a5a, 0x5a6a3a, 0x6a5a7a, 0x2a2a2a]), r);
    torso.push([new THREE.CylinderGeometry(0.03, 0.074, 0.06, 14, 1, true), sc, M(0, 0.282, 0)]);
    torso.push([new THREE.ConeGeometry(0.05, 0.075, 3), sc, M(0, 0.235, -0.052, Math.PI, 0, 0, 1, 1, 0.3)]);
    torso.push([new THREE.CylinderGeometry(0.0295, 0.0295, 0.006, 14), sc, M(0, 0.312, 0)]);
  }
  // necklace (well-off women)
  if (f && !kid && !special && tier >= 2 && r() < 0.5) torso.push([new THREE.TorusGeometry(0.03, 0.003, 4, 14), r() < 0.5 ? 0xb8282a : 0xd8b048, M(0, 0.298, 0.012, Math.PI / 2 + 0.5)]);
  // winter: cloak open at the front + scarf
  if (winter && !kid && job !== "watchman" && rs() < 0.8) {
    const cc = tierCol(pick(rs, WOOL), rs);
    torso.push([lathe([[0.102, 0.075], [0.094, 0.13], [0.084, 0.2], [0.074, 0.26], [0.058, 0.295], [0.032, 0.315]], 16, 0.42, Math.PI * 2 - 0.84), cc]);
    torso.push([sph(0.045, 10, 6), darken(cc, 0.9), M(0, 0.3, -0.055, 0, 0, 0, 1.1, 0.6, 0.7)]); // folded hood
    sleeve = cc; puff = null; rolled = false;
  }
  if ((winter || cold) && (kid || rs() < 0.75) && !special) {
    const sc = tierCol(pick(rs, SCARF), rs);
    torso.push([new THREE.TorusGeometry(0.03, 0.011, 6, 14), sc, M(0, 0.31, 0.002, Math.PI / 2)]);
    torso.push([new THREE.BoxGeometry(0.018, 0.06, 0.008), sc, M(0.02, 0.27, 0.056, -0.15, 0, 0.12)]);
  }
  if (kid && winter) sleeve = tierCol(pick(rs, WOOL), rs);
  // neck
  torso.push([cyl(0.022, 0.024, 0.03, 8), skin, M(0, 0.318, 0), SKIN]);

  // ================================================================ head  [Residents] rounder, softer, big friendly eyes
  const hr = HR;
  head.push([new THREE.SphereGeometry(hr, LITE ? 10 : 16, LITE ? 7 : 12), skin, M(0, hr, 0, 0, 0, 0, 1.02, 0.98, 1), SKIN]);
  head.push([sph(hr * 0.62, 10, 8), skin, M(0, hr * 0.62, hr * 0.22, 0, 0, 0, 1.05, 0.9, 1), SKIN]); // soft jaw / chubby cheeks
  // ears
  const earK = 0.9 + r() * 0.25;
  for (const s of [-1, 1]) fine(head, [sph(0.014 * earK, 6, 5), skin, M(s * hr * 0.99, hr - 0.004, 0, 0, 0, 0, 0.5, 1, 0.8), SKIN]);
  // nose (small, low: a miniature face)
  const noseT = kid ? 0 : Math.floor(r() * 4);
  const noseCol = mix(skin, 0xd07a6a, 0.16 + (old ? 0.1 : 0));
  const ny = hr - 0.014;
  if (noseT === 1) fine(head, [cap(0.0065, 0.01, 6), noseCol, M(0, ny + 0.002, zs(0, ny) + 0.0005, 1.25), SKIN]); // long
  else if (noseT === 2) fine(head, [sph(0.011, 7, 5), noseCol, M(0, ny, zs(0, ny) - 0.002, 0, 0, 0, 1.3, 0.9, 0.95), SKIN]); // broad
  else if (noseT === 3) fine(head, [sph(0.0085, 7, 5), noseCol, M(0, ny - 0.002, zs(0, ny) - 0.0015, 0, 0, 0, 0.85, 1.05, 1.25), SKIN]); // pointed
  else fine(head, [sph(kid ? 0.0075 : 0.0095, 7, 5), noseCol, M(0, ny, zs(0, ny) - 0.0025), SKIN]); // button
  // rosy cheeks
  const blush = kid ? 0.8 : f ? 0.5 + r() * 0.3 : 0.2 + r() * 0.35;
  for (const s of [-1, 1]) fine(head, [sph(0.0125, 7, 5), mix(skin, 0xf07a6e, blush), M(s * 0.043, hr - 0.019, zs(0.043, hr - 0.019) - 0.0045, 0, s * 0.55, 0, 1.15, 0.62, 0.4), SKIN]);
  // face bones: eyes, brows, mouth (positions in head space). Big dark eyes with a catch-light read at any distance.
  const eyeY = hr - 0.002, eyeX = 0.0275 + (r() - 0.5) * 0.003, eyeZ = zs(eyeX, eyeY) - 0.0042;
  const eyeK = kid ? 1.18 : old ? 0.86 : 1;
  const pupil = mix(eyeCol, 0x16100e, 0.55);
  for (const s of [-1, 1]) {
    P.eyes.push([sph(0.0102 * eyeK, 8, 6), pupil, M(s * eyeX, 0, 0, 0, s * 0.38, 0, 1, 1.3, 0.42), job === "peddler" ? 5 : GLOSS]);
    fine(P.eyes, [sph(0.0034 * eyeK, 5, 3), 0xffffff, M(s * eyeX + 0.0032 * eyeK, 0.0045 * eyeK, 0.0042, 0, 0, 0, 1, 1, 0.5), GLOSS]);
    fine(P.eyes, [sph(0.0017 * eyeK, 4, 3), 0xf4f0ff, M(s * eyeX - 0.003 * eyeK, -0.005 * eyeK, 0.0042, 0, 0, 0, 1, 1, 0.5), GLOSS]);
    if (f && !toddler) fine(P.eyes, [cap(0.0016, 0.006, 4), 0x2a1a16, M(s * (eyeX + 0.0095), 0.0085, -0.002, 0, s * 0.6, s * -0.9), HAIR]); // lash flick
  }
  const browY = hr + 0.021, browX = 0.0275, browZ = zs(browX, browY) - 0.002;
  const browCol = grey > 0.6 ? mix(hairD, 0xe0ddd8, 0.5) : darken(hairD, 0.85);
  const browW = old ? 0.0062 : f || kid ? 0.0036 : 0.0052;
  for (const s of [-1, 1]) P[s < 0 ? "browL" : "browR"].push([cap(browW, 0.014, 5), browCol, M(0, 0, 0, 0, s * 0.38, Math.PI / 2 + s * (r() - 0.5) * 0.2), HAIR]);
  const mouthY = hr - 0.031, mouthZ = zs(0, mouthY) - 0.0035;
  const lips = mix(skin, f ? 0xb04a4a : 0x8a4a40, f ? 0.6 : 0.45);
  P.mouth.push([new THREE.TorusGeometry(f ? 0.0105 : 0.011, f ? 0.0034 : 0.003, 4, LITE ? 6 : 10, Math.PI), lips, M(0, 0.006, 0, 0, 0, Math.PI), SKIN]); // ∪ = smile at full y-scale
  // wrinkles for the old: soft darker lines under the eyes
  if (old) for (const s of [-1, 1]) fine(head, [cap(0.0018, 0.012, 4), skinD, M(s * eyeX, eyeY - 0.016, zs(eyeX, eyeY - 0.016) - 0.0005, 0, 0, Math.PI / 2 + s * 0.15), SKIN]);

  // ---- facial hair (men)
  const beardCol = tag(grey > 0.5 ? mix(hair, 0xd8d6d0, 0.3) : darken(hair, 0.92), HAIR);
  if (!f && !kid && age >= 18 && job !== "priest") {
    const pB = old ? 0.7 : age > 35 ? 0.5 : 0.3;
    const beard = job === "philosopher" || job === "pilgrim" ? "full" : job === "mathematician" ? "none" : job === "peddler" ? "moustache" : r() < pB ? pick(r, ["moustache", "moustache", "full", "short", "goatee", "chops"] as const) : "none";
    const stache = () => { for (const s of [-1, 1]) head.push([cap(0.0062, 0.017, 6), beardCol, M(s * 0.0115, mouthY + 0.011, zs(0.012, mouthY + 0.011) - 0.001, 0, s * 0.35, Math.PI / 2 + s * 0.32)]); };
    const jaw = (k: number) => head.push([new THREE.SphereGeometry(hr * 1.035, 14, 6, Math.PI / 2 - 1.25, 2.5, Math.PI * 0.55, Math.PI * 0.4), beardCol, M(0, hr, 0.002, 0, 0, 0, 1, 1, k)]);
    if (beard === "moustache") stache();
    else if (beard === "full") { jaw(1.02); head.push([sph(0.03, 10, 8), beardCol, M(0, hr - 0.072, hr * 0.5, -0.2, 0, 0, 1.15, 1.0, 0.75)]); stache(); }
    else if (beard === "short") { jaw(1.0); stache(); }
    else if (beard === "goatee") { head.push([sph(0.016, 8, 6), beardCol, M(0, mouthY - 0.024, zs(0, mouthY - 0.02) - 0.004, 0, 0, 0, 1, 1.3, 0.8)]); stache(); }
    else if (beard === "chops") for (const s of [-1, 1]) head.push([sph(0.02, 8, 6), beardCol, M(s * 0.058, hr - 0.02, 0.032, 0, 0, 0, 0.6, 1.4, 0.9)]);
  }

  // ---- glasses
  if (!kid && (job === "mathematician" || (job === "scholar" && r() < 0.5) || (job === "teacher" && r() < 0.3) || (old && r() < 0.2))) {
    for (const s of [-1, 1]) head.push([new THREE.TorusGeometry(0.0125, 0.0018, 4, 12), 0x3a3028, M(s * 0.025, eyeY, eyeZ + 0.007)]);
    head.push([cyl(0.0015, 0.0015, 0.024, 4), 0x3a3028, M(0, eyeY + 0.004, eyeZ + 0.008, 0, 0, Math.PI / 2)]);
  }

  // ---- hair
  const capHair = (k = 1.08, tilt = -0.25, theta = 0.55, col: THREE.ColorRepresentation = hair) => {
    head.push([new THREE.SphereGeometry(hr * k, LITE ? 10 : 16, LITE ? 6 : 9, 0, Math.PI * 2, 0, Math.PI * theta), col, M(0, hr + 0.004, -0.008, tilt)]);
    // [Residents] fuller back of the head + a soft parting line on top (the top of the head is what the camera sees most)
    if (theta > 0.4) head.push([new THREE.SphereGeometry(hr * k * 0.98, LITE ? 8 : 14, LITE ? 5 : 8, Math.PI * 0.95, Math.PI * 1.1, Math.PI * 0.3, Math.PI * 0.45), col, M(0, hr + 0.002, -0.004)]);
  };
  const partLine = (x: number) => fine(head, [cap(0.0022, hr * 0.7, 4), hairD, M(x, hr * 2.07, -0.01, Math.PI / 2 + 0.25, 0, 0)]);
  const sideVol = (back = 0.35) => head.push([new THREE.SphereGeometry(hr * 1.1, LITE ? 8 : 14, LITE ? 6 : 10, Math.PI * (0.92 - back), Math.PI * (1.16 + back * 2), Math.PI * 0.25, Math.PI * 0.55), hair, M(0, hr + 0.002, -0.006)]);
  const hatJob = !!L.hat && !L.mask;
  type Style = "short" | "fringe" | "tousled" | "curly" | "long" | "ponytail" | "bowl" | "receding" | "bald"
    | "bun" | "braid" | "twoBraids" | "crown" | "loose" | "bonnet" | "kerchief" | "tuft"
    | "sidePart" | "spiky" | "bob" | "puffs" | "wavy" | "topknot" /* [Residents] */ | "awful"; // [Barber]
  let style: Style;
  const bald0 = job === "elder" && !f && r() < 0.4;
  if (toddler) style = r() < 0.5 && f ? "bonnet" : "tuft";
  else if (f) {
    if (kid) style = pick(r, ["twoBraids", "twoBraids", "braid", "loose", "bun", "bob", "puffs", "puffs"] as const);
    else if (old) style = pick(r, ["bonnet", "bonnet", "bun", "kerchief", "topknot"] as const);
    else if (age < 22) style = pick(r, ["twoBraids", "crown", "loose", "braid", "bun", "wavy", "bob"] as const);
    else style = pick(r, ["bun", "bun", "crown", "braid", "twoBraids", "bonnet", "kerchief", "wavy", "topknot"] as const);
  } else {
    if (bald0) style = "bald";
    else if (kid) style = pick(r, ["bowl", "bowl", "tousled", "short", "fringe", "spiky", "sidePart"] as const);
    else if (age > 48 && r() < (age - 40) / 45) style = r() < 0.5 ? "receding" : "bald";
    else style = pick(r, ["short", "short", "fringe", "tousled", "curly", "long", "ponytail", "sidePart", "sidePart"] as const);
  }
  if (L.cut && !toddler && !(style === "bald" && L.cut < 9)) style = L.cut >= 9 ? "awful" : f ? (["bob", "wavy", "crown", "braid", "topknot", "loose"] as const)[(L.cut - 1) % 6]! : (["short", "sidePart", "spiky", "bowl", "curly", "tousled"] as const)[(L.cut - 1) % 6]!; // [Barber] what the barber made of it
  if ((special || hatJob) && (style === "kerchief" || style === "bonnet") && !toddler) style = f ? "bun" : "short"; // no bonnet under a hat
  const ribbon = tierCol(pick(r, [0xc8342c, 0x2f6aa8, 0xe0b030, 0x5a9a4a, 0xd87aa0]), r);
  const braidChain = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, n: number, rad: number) => {
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      head.push([sph(rad * (1 - t * 0.3), 7, 5), i % 2 ? tag(mix(hair, hairD, 0.5), HAIR) : hair, M(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, z0 + (z1 - z0) * t, 0, 0, 0, 1, 1.25, 1)]);
    }
    head.push([sph(rad * 0.7, 6, 4), ribbon, M(x1, y1 - rad * 0.9, z1, 0, 0, 0, 1.6, 0.7, 0.8)]);
  };
  const lumps: Part[] = []; // curls / tufts on top: dropped under a hat
  switch (style) {
    case "short": capHair(); partLine(0.018); break;
    case "sidePart": { capHair(1.09); const sd = r() < 0.5 ? -1 : 1; partLine(sd * 0.025); head.push([sph(0.042, 10, 7), hair, M(-sd * 0.018, hr * 1.62, hr * 0.55, -0.55, 0, -sd * 0.45, 1.45, 0.5, 0.9)]); break; }
    case "spiky": capHair(1.07); for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.28 + r() * 0.4; lumps.push([new THREE.ConeGeometry(0.014, 0.04, 5), i % 2 ? hair : hairD, M(Math.cos(a) * 0.03, hr * 1.95, Math.sin(a) * 0.03 + 0.005, Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5)]); } break;
    case "bob": capHair(1.09); sideVol(0.3); head.push([sph(0.036, 10, 6), hair, M(0, hr * 1.6, hr * 0.5, -0.5, 0, 0, 1.6, 0.4, 0.8)]); break;
    case "puffs": capHair(); partLine(0); for (const s2 of [-1, 1]) { head.push([sph(0.03, 9, 7), hair, M(s2 * hr * 1.0, hr * 1.25, -0.012)]); fine(head, [sph(0.011, 6, 4), ribbon, M(s2 * hr * 0.86, hr * 1.36, 0.0, 0, 0, 0, 1.6, 0.7, 0.8)]); } break;
    case "wavy": capHair(1.09); sideVol(0.45); for (let i = 0; i < (LITE ? 3 : 7); i++) { const a = Math.PI * (1.15 + i * 0.1); head.push([sph(0.028, 7, 5), i % 2 ? hairD : hair, M(Math.cos(a) * hr * 0.9, hr * 0.35 - (i % 3) * 0.008, Math.sin(a) * hr * 0.6 - 0.02)]); } break;
    case "topknot": capHair(1.07); head.push([sph(0.03, 9, 7), hair, M(0, hr * 2.08, -0.01)]); fine(head, [new THREE.TorusGeometry(0.022, 0.005, 5, 10), hairD, M(0, hr * 2.0, -0.01, Math.PI / 2)]); break;
    case "fringe": capHair(); head.push([sph(0.04, 10, 6), hair, M((r() - 0.5) * 0.03, hr * 1.66, hr * 0.5, -0.45, 0, 0.2, 1.35, 0.42, 0.85)]); break;
    case "tousled": capHair(1.08); for (let i = 0; i < 6; i++) { const a = r() * 6.28; lumps.push([sph(0.022, 7, 5), i % 2 ? hair : hairD, M(Math.cos(a) * 0.035, hr * 1.78 + r() * 0.01, Math.sin(a) * 0.03 - 0.005)]); } break;
    case "curly": capHair(1.08); for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.28 + r() * 0.3, el = 0.25 + (i % 3) * 0.33; lumps.push([sph(0.0155, 7, 5), i % 3 ? hair : hairD, M(Math.cos(a) * Math.cos(el) * hr * 1.0, hr * 1.04 + Math.sin(el) * hr * 0.95, Math.sin(a) * Math.cos(el) * hr * 1.0 - 0.012)]); } break;
    case "long": capHair(1.08); head.push([sph(hr * 1.02, 12, 9), hair, M(0, hr * 0.82, -0.03, 0, 0, 0, 1.03, 1.15, 0.72)]); break;
    case "ponytail": capHair(); head.push([cap(0.013, 0.05, 6), hair, M(0, hr * 0.45, -hr * 1.02, 0.25)]); head.push([sph(0.011, 6, 4), 0x2a2020, M(0, hr * 0.78, -hr * 1.0)]); break;
    case "bowl": capHair(1.09, 0, 0.6); break;
    case "receding": capHair(1.06, -0.75, 0.5); break;
    case "bald": head.push([new THREE.SphereGeometry(hr * 1.05, 14, 6, Math.PI * 0.6, Math.PI * 0.8, Math.PI * 0.45, Math.PI * 0.25), hair, M(0, hr, 0, 0, Math.PI, 0)]); break;
    case "awful": head.push([new THREE.SphereGeometry(hr * 1.07, 16, 6, 0, Math.PI * 2, 0, Math.PI * 0.34), hair, M(0, hr + 0.004, -0.006, -0.3, 0, 0.2)], [new THREE.SphereGeometry(hr * 1.1, 10, 7, Math.PI * 0.95, Math.PI * 0.7, Math.PI * 0.22, Math.PI * 0.46), hair, M(0, hr + 0.004, -0.006)]); for (let i = 0; i < 6; i++) lumps.push([new THREE.ConeGeometry(0.012, 0.03 + (i % 3) * 0.022, 5), i % 2 ? hair : hairD, M(-0.045 + i * 0.013, hr * 1.95 - Math.abs(i - 3) * 0.006, -0.03 + (i % 2) * 0.05, (i % 3 - 1) * 0.5, 0, 0.5 - i * 0.22)]); break; // [Barber] one side done, the other side also done
    case "tuft": capHair(1.04, -0.3, 0.32); head.push([cap(0.008, 0.02, 5), hair, M(0, hr * 2.05, 0.01, 0.4)]); break;
    case "bun": capHair(); head.push([sph(0.036, 10, 8), hair, M(0, hr + 0.02 + r() * 0.02, -hr * 0.95)]); head.push([new THREE.TorusGeometry(0.03, 0.006, 5, 12), hairD, M(0, hr + 0.025, -hr * 0.9, 0.4)]); break;
    case "braid": capHair(); braidChain(0, hr * 0.95, -hr * 0.98, 0, -0.03, -hr * 0.95, 8, 0.017); break;
    case "twoBraids": capHair(); for (const s of [-1, 1]) braidChain(s * hr * 0.9, hr * 0.8, -0.012, s * hr * 0.95, kid ? -0.03 : -0.05, 0.008, 7, 0.0145); break;
    case "crown": capHair(); head.push([new THREE.TorusGeometry(hr * 0.86, 0.017, 6, 20), hairD, M(0, hr * 1.45, -0.012, Math.PI / 2 + 0.3)]); break;
    case "loose": capHair(1.08); head.push([sph(hr * 1.02, 12, 9), hair, M(0, hr * 0.75, -0.032, 0, 0, 0, 1.06, 1.3, 0.72)]); head.push([new THREE.TorusGeometry(hr * 1.02, 0.006, 4, 18, Math.PI), ribbon, M(0, hr * 1.2, 0.0, -0.4, 0, 0)]); break;
    case "bonnet": {
      capHair(1.06, -0.25, 0.5);
      const bc = old || r() < 0.5 ? 0xf6f2ea : tierCol(pick(r, [0x2a2a30, 0x4a2a3a, 0x2a3a4a]), r);
      head.push([new THREE.SphereGeometry(hr * 1.15, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), bc, M(0, hr + 0.004, -0.008, -0.55)]);
      head.push([sph(0.011, 6, 4), mix(bc, 0xffffff, 0.2), M(0, 0.004, hr * 0.62, 0, 0, 0, 1.6, 0.8, 0.8)]); // bow under the chin
      break;
    }
    case "kerchief": {
      capHair(1.05);
      const kc = tierCol(pick(r, [0xb8342c, 0x2f5a8a, 0x8a6a3a, 0x4a6a4a, 0xe8dcc0, 0x6a3a5a]), r);
      head.push([new THREE.SphereGeometry(hr * 1.12, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), kc, M(0, hr + 0.005, -0.01, -0.2)]);
      head.push([cap(0.018, 0.04, 6), kc, M(0, hr - 0.03, -hr * 0.97, 0.4)]);
      break;
    }
  }
  if (L.ache) { const w = 0xf4efe2, s = 1; head.push([new THREE.TorusGeometry(hr * 1.09, 0.0115, 7, 26), w, M(0, hr + 0.002, 0.008, 0, 0, 0, 1, 1.04, 1.9)], [sph(0.03, 9, 7), skin, M(s * hr * 0.66, hr * 0.62, hr * 0.62), SKIN]); for (const k of [-1, 1]) head.push([new THREE.ConeGeometry(0.014, 0.046, 6), w, M(k * 0.022, hr * 2.2, 0.008, 0, 0, k * 0.9)]); } // [Dentist] a scarf round the head, one cheek is bigger

  // [Pumpkin night] 1 a ghost under a bed sheet, 2 a witch, 3 a cat, 4 a pumpkin
  if (L.mask === 1) { // one sheet from the crown to below the shoulders, with two holes for the eyes
    const w = 0xf6f4ee; head.push([new THREE.SphereGeometry(hr * 1.24, 18, 9, 0, Math.PI * 2, 0, Math.PI * 0.5), w, M(0, hr * 0.98, 0)], [new THREE.CylinderGeometry(hr * 1.24, hr * 1.95, 0.26, 18, 1, true), w, M(0, hr * 0.98 - 0.13, 0)]); for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; head.push([sph(0.034, 8, 6), w, M(Math.sin(a) * hr * 1.86, hr * 0.98 - 0.262, Math.cos(a) * hr * 1.86)]); }
    for (const s of [-1, 1]) head.push([sph(0.019, 10, 8), 0x1c1a20, M(s * 0.031, hr * 0.94, hr * 1.19, 0, s * 0.3, 0, 0.85, 1.35, 0.4)]); head.push([sph(0.011, 8, 6), 0x1c1a20, M(0, hr * 0.45, hr * 1.36, 0, 0, 0, 0.9, 1.2, 0.4)]);
  }
  if (L.mask === 2) { const k = 0x2a2432; head.push([new THREE.CylinderGeometry(hr * 1.75, hr * 1.75, 0.01, 18), k, M(0, hr * 1.62, 0, -0.08)], [new THREE.ConeGeometry(hr * 0.98, 0.17, 14), k, M(0, hr * 1.62 + 0.08, -0.008, -0.16)], [new THREE.CylinderGeometry(hr * 0.99, hr * 1.0, 0.022, 14), 0xe87a20, M(0, hr * 1.62 + 0.012, 0, -0.08)], [sph(0.0085, 7, 5), 0x7a9a4a, M(0.014, hr * 0.62, hr * 1.02)]); }
  if (L.mask === 3) { const k = 0x26242a; for (const s of [-1, 1]) { head.push([new THREE.ConeGeometry(0.03, 0.06, 4), k, M(s * hr * 0.6, hr * 1.98, 0.004, 0, 0, -s * 0.28)], [new THREE.ConeGeometry(0.016, 0.036, 4), 0xe8a0a8, M(s * hr * 0.6, hr * 1.95, 0.016, 0, 0, -s * 0.28)]); for (const y of [-0.012, 0, 0.012]) head.push([new THREE.CylinderGeometry(0.0013, 0.0013, 0.055, 4), k, M(s * 0.045, hr * 0.68 + y, hr * 0.96, 0, 0, Math.PI / 2 + s * y * 14)]); } head.push([new THREE.TorusGeometry(hr * 1.05, 0.006, 5, 22, Math.PI), k, M(0, hr * 1.02, 0)], [sph(0.0085, 7, 5), k, M(0, hr * 0.78, hr * 1.02)]); }
  if (L.mask === 4) { for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; head.push([new THREE.SphereGeometry(hr * 0.62, 9, 6, 0, Math.PI * 2, 0, Math.PI * 0.5), i % 2 ? 0xe07a20 : 0xf0963a, M(Math.sin(a) * hr * 0.52, hr * 1.28, Math.cos(a) * hr * 0.52, 0, 0, 0, 1, 1.35, 1)]); } head.push([new THREE.CylinderGeometry(0.01, 0.017, 0.05, 6), 0x5a7a3a, M(0.004, hr * 2.2, 0, 0, 0, -0.3)]); }

  // ---- hats: job hats first (keep every trade recognizable), then seasonal ones
  let top = 0.33 + hr * 2 + (style === "tousled" || style === "curly" ? 0.012 : 0);
  const nHead = head.length;
  const H = hr * 1.6;
  if (hatJob) {
    top = 0.33 + H + 0.06;
    if (job === "farmer") {
      head.push([cyl(0.13, 0.13, 0.01, 18), L.hat!, M(0, H, 0)]);
      head.push([cyl(0.055, 0.07, 0.06, 14), L.hat!, M(0, H + 0.03, 0)]);
      head.push([cyl(0.071, 0.071, 0.012, 14), f ? ribbon : 0x9a3a2a, M(0, H + 0.012, 0)]);
    } else if (job === "baker" || job === "miller") {
      head.push([cyl(0.075, 0.075, 0.03, 14), L.hat!, M(0, hr * 1.62, 0)]);
      head.push([sph(0.085, 12, 8), L.hat!, M(0, hr * 1.62 + 0.04, 0, 0, 0, 0, 1, 0.55, 1)]);
    } else if (job === "hunter") { // [Life] green hat with a feather
      head.push([cyl(0.085, 0.085, 0.01, 14), L.hat!, M(0, H, 0)]);
      head.push([cyl(0.045, 0.06, 0.06, 10), L.hat!, M(0, H + 0.03, 0)]);
      head.push([cap(0.006, 0.07), 0xc84a2a, M(0.05, H + 0.06, -0.01, 0, 0, -0.7)]);
    } else if (job === "healer") { // [Life] headscarf
      head.push([new THREE.SphereGeometry(hr * 1.12, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), L.hat!, M(0, hr + 0.005, -0.01, -0.2)]);
      head.push([cap(0.02, 0.05), L.hat!, M(0, hr - 0.03, -hr * 0.95, 0.4)]);
      top = 0.33 + hr * 2.1;
    } else if (job === "watchman") { // [Life] wide dark hat
      head.push([cyl(0.14, 0.14, 0.01, 18), L.hat!, M(0, hr * 1.55, 0)]);
      head.push([cyl(0.06, 0.07, 0.07, 14), L.hat!, M(0, hr * 1.55 + 0.035, 0)]);
    } else if (job === "weaver") { // [Life] soft cap
      head.push([sph(0.08, 12, 8), L.hat!, M(0, hr * 1.45, -0.01, 0, 0, 0, 1, 0.5, 1)]);
    } else if (job === "juggler") { // [Figures] two-pointed motley cap with bells
      head.push([sph(0.078, 12, 8), L.hat!, M(0, hr * 1.4, 0, 0, 0, 0, 1, 0.55, 1)]);
      for (const s of [-1, 1]) {
        head.push([new THREE.ConeGeometry(0.03, 0.12, 8), s < 0 ? L.hat! : 0xc8402a, M(s * 0.06, hr * 1.75, 0, 0, 0, -s * 0.9)]);
        head.push([sph(0.012, 6, 5), 0xf0d040, M(s * 0.115, hr * 1.95, 0)]);
      }
    } else if (job === "philosopher") { // [Figures] wide grey traveller's hat, low crown
      head.push([cyl(0.15, 0.15, 0.008, 18), L.hat!, M(0, hr * 1.5, 0, 0.12)]);
      head.push([sph(0.068, 12, 8), L.hat!, M(0, hr * 1.55, 0, 0, 0, 0, 1, 0.6, 1)]);
    } else if (job === "mathematician") { // [Figures] flat black scholar's beret
      head.push([cyl(0.092, 0.09, 0.025, 16), L.hat!, M(0.012, hr * 1.6, 0, 0, 0, 0.12)]);
      head.push([sph(0.01, 6, 5), 0x8a1a1a, M(0.012, hr * 1.6 + 0.017, 0)]);
    } else if (job === "mystic") { // [Figures] tall pointed star-gazer's hat with a golden moon
      head.push([cyl(0.12, 0.12, 0.008, 18), L.hat!, M(0, hr * 1.5, 0)]);
      head.push([new THREE.ConeGeometry(0.065, 0.2, 14), L.hat!, M(0, hr * 1.5 + 0.1, 0, -0.12)]);
      head.push([new THREE.TorusGeometry(0.016, 0.005, 5, 10, Math.PI * 1.3), 0xf0d050, M(0, hr * 1.5 + 0.06, 0.05)]);
      top += 0.12;
    } else if (job === "miner") { // [Smithy] miner's hood: hood with a long tip falling back
      head.push([new THREE.SphereGeometry(hr * 1.14, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.58), L.hat!, M(0, hr, -0.005, -0.15)]);
      head.push([new THREE.ConeGeometry(0.04, 0.16, 8), L.hat!, M(0, hr * 1.7, -0.07, -1.1)]);
    } else if (job === "carpenter") { // [Economy] carpenter: wide black hat
      head.push([cyl(0.135, 0.135, 0.008, 18), 0x1e1c1a, M(0, hr * 1.55, 0)]);
      head.push([cyl(0.062, 0.068, 0.085, 14), 0x1e1c1a, M(0, hr * 1.55 + 0.045, 0)]);
    } else if (job === "brickmaker" || job === "limeburner") { // [Economy] dusty linen cap (red clay / white lime)
      head.push([sph(0.082, 12, 8), L.hat ?? (job === "brickmaker" ? "#7a3a2a" : "#e8e4d8"), M(0, hr * 1.45, -0.01, -0.1, 0, 0, 1, 0.5, 1.05)]);
    } else if (job === "glassmaker") { // [Economy] leather apron cap with a brim against the heat
      head.push([sph(0.08, 12, 8), 0x5a3a24, M(0, hr * 1.45, 0, 0, 0, 0, 1, 0.55, 1)]);
      head.push([cyl(0.1, 0.1, 0.008, 14), 0x5a3a24, M(0, hr * 1.4, 0.02, 0.15)]);
    } else if (job === "charcoaler") { // [Smithy] sooty round felt cap
      head.push([sph(0.085, 12, 8), L.hat!, M(0, hr * 1.45, 0, 0, 0, 0, 1, 0.55, 1)]);
      head.push([cyl(0.09, 0.09, 0.012, 14), L.hat!, M(0, hr * 1.38, 0)]);
    } else if (job === "peddler") { // [Angel/Demon] elegant dark hat with a crimson band
      head.push([cyl(0.1, 0.1, 0.008, 18), L.hat!, M(0, hr * 1.58, 0, 0.05)]);
      head.push([cyl(0.058, 0.064, 0.095, 16), L.hat!, M(0, hr * 1.58 + 0.05, 0)]);
      head.push([cyl(0.0655, 0.0655, 0.016, 16), 0x8a1a22, M(0, hr * 1.58 + 0.012, 0)]);
      top += 0.04;
    } else if (job === "woodcutter") {
      head.push([new THREE.SphereGeometry(hr * 1.12, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), L.hat!, M(0, hr + 0.01, 0)]);
      head.push([sph(0.022, 8, 6), 0xd9cfc0, M(0, hr * 2.1, 0)]);
    } else if (/^#d8c07a$/i.test(L.hat!)) { // straw hat kept from an earlier farming life: a proper straw hat
      head.push([cyl(0.12, 0.12, 0.01, 18), L.hat!, M(0, H, 0, 0.06)]);
      head.push([sph(0.064, 12, 8), L.hat!, M(0, H + 0.008, 0, 0, 0, 0, 1, 0.62, 1)]);
      head.push([cyl(0.066, 0.066, 0.012, 14), f ? ribbon : 0x6a4a2a, M(0, H + 0.01, 0)]);
    } else {
      // felt hat (merchant & co.): brim + slightly tapered crown + band
      head.push([cyl(0.1, 0.1, 0.012, 16), L.hat!, M(0, hr * 1.62, 0)]);
      head.push([cyl(0.056, 0.066, 0.07, 14), L.hat!, M(0, hr * 1.62 + 0.036, 0)]);
      head.push([cyl(0.0665, 0.0665, 0.012, 14), darken(L.hat!, 0.6), M(0, hr * 1.62 + 0.01, 0)]);
    }
  } else if (!special && style !== "bonnet" && style !== "kerchief") {
    if (winter && (kid || rs() < 0.8)) {
      const wc = tierCol(pick(rs, kid ? SCARF : WOOL), rs);
      if (f && !kid) { // wool headscarf knotted under the chin
        head.push([new THREE.SphereGeometry(hr * 1.13, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.62), wc, M(0, hr + 0.004, -0.012, -0.28)]);
        head.push([sph(0.014, 6, 5), wc, M(0, 0.01, hr * 0.7)]);
      } else if (!kid && rs() < 0.5) { // fur cap
        head.push([cyl(0.082, 0.08, 0.06, 14), pick(rs, [0x5a4030, 0x3a2e26, 0x6a5a48]), M(0, hr * 1.62, 0)]);
        head.push([sph(0.079, 12, 6), darken(wc, 0.9), M(0, hr * 1.62 + 0.03, 0, 0, 0, 0, 1, 0.4, 1)]);
        top = 0.33 + hr * 1.9;
      } else { // knitted pointed cap with pompom
        head.push([new THREE.SphereGeometry(hr * 1.12, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), wc, M(0, hr + 0.008, 0)]);
        head.push([new THREE.ConeGeometry(0.05, 0.08, 10), wc, M(0, hr * 2.05, -0.02, -0.5)]);
        head.push([sph(0.02, 7, 5), 0xf4f0e6, M(0, hr * 2.25, -0.06)]);
        top = 0.33 + hr * 2.4;
      }
    } else if (warm && (kid ? rs() < 0.2 : WORKERS.has(job) && rs() < 0.35)) { // summer straw hat
      head.push([cyl(0.12, 0.12, 0.01, 18), 0xe0c886, M(0, H, 0, 0.05)]);
      head.push([sph(0.064, 12, 8), 0xe0c886, M(0, H + 0.008, 0, 0, 0, 0, 1, 0.6, 1)]);
      head.push([cyl(0.066, 0.066, 0.012, 14), f || kid ? ribbon : 0x6a4a2a, M(0, H + 0.01, 0)]);
      top = 0.33 + H + 0.05;
    } else if (!f && !kid && !old && (tier >= 2 ? r() < 0.25 : r() < 0.12)) { // a cap for some men
      const cc = tierCol(pick(r, [0x3a3a40, 0x4a3a2a, 0x2f3a52, 0x5a2a24]), r);
      head.push([sph(0.08, 12, 6), cc, M(0, hr * 1.5, -0.005, 0, 0, 0, 1, 0.45, 1.05)]);
      head.push([cyl(0.05, 0.05, 0.006, 10, ), cc, M(0, hr * 1.42, 0.06, 0.1, 0, 0, 1, 1, 0.8)]);
    }
  }

  if (L.mask) for (const [g] of [...head.splice(nHead), ...lumps]) g.dispose(); else if (head.length === nHead) head.push(...lumps); else for (const [g] of lumps) g.dispose();

  // ================================================================ arms (shoulder pivot → elbow pivot at -ELB)  [Residents] split at the elbow
  const handCol = winter && (kid || rs() < 0.5) ? pick(rs, WOOL) : skin;
  const ELB = 0.058, KNEE = 0.075;
  const arm = (): [Part[], Part[]] => {
    const up: Part[] = [], fo: Part[] = [];
    up.push([cap(0.0215, 0.04, 8), sleeve, M(0, -0.028, 0)]);
    if (puff) up.push([sph(0.0245, 8, 6), puff, M(0, -0.012, 0, 0, 0, 0, 1, 1.15, 1)]);
    if (rolled) {
      fo.push([cyl(0.0225, 0.0225, 0.012, 8), sleeve, M(0, -0.004, 0)]);
      fo.push([cap(0.0175, 0.03, 8), skin, M(0, -0.025, 0), SKIN]);
    } else {
      fo.push([cap(0.0195, 0.03, 8), sleeve, M(0, -0.022, 0)]);
      fine(fo, [cyl(0.0215, 0.0205, 0.008, 8), darken(sleeve, 0.85), M(0, -0.046, 0)]); // cuff
    }
    // mitten-like hand with a thumb: reads as a hand from far away
    fo.push([sph(0.0225, 8, 6), handCol, M(0, -0.06, 0.002, 0, 0, 0, 0.9, 1.05, 0.85), handCol === skin ? SKIN : CLOTH]);
    fine(fo, [sph(0.009, 6, 4), handCol, M(0, -0.054, 0.017, 0, 0, 0, 1, 1.3, 1), handCol === skin ? SKIN : CLOTH]);
    return [up, fo];
  };
  [P.armL, P.foreL] = arm(); [P.armR, P.foreR] = arm();

  // ================================================================ legs (hip pivot → knee pivot at -KNEE)
  const barefoot = kid && warm && tier <= 1 && r() < 0.5;
  const clogs = !kid && !special && tier <= 0 && r() < 0.5 && (job === "farmer" || job === "elder" || job === "charcoaler");
  const boots = !kid && (winter || job === "hunter" || job === "watchman" || job === "woodcutter" || job === "miner" || (tier >= 3 && !f && r() < 0.5));
  const shoeCol = barefoot ? skinD : clogs ? 0xc8a070 : shoes;
  const breeches = !f && !robe && !special && (kid ? !winter : tier >= 2 ? r() < 0.6 : r() < 0.25);
  const stock = kid ? (winter ? pick(rs, WOOL) : skin) : f ? pick(r, [0xe8e4dc, 0x3a3a40, 0x6a2a2a, 0xd8d0c0]) : pick(r, [0xe8e4dc, 0x9a9a98, 0xd8d0b8]);
  const leg = (): [Part[], Part[]] => {
    const th: Part[] = [], sh: Part[] = [];
    const foot = (): void => { sh.push([sph(barefoot ? 0.022 : 0.028, 9, 6), shoeCol, M(0, -0.07, 0.016, 0, 0, 0, 1, 0.62, 1.55), barefoot ? SKIN : GLOSS]); };
    if (robe) { sh.push([sph(0.02, 6, 4), 0x1c1c22, M(0, -0.075, 0.02, 0, 0, 0, 1, 0.6, 1.6)]); return [th, sh]; }
    if (dress) { th.push([cap(0.022, 0.05, 8), f ? stock : pants, M(0, -0.04, 0)]); sh.push([cap(0.021, 0.04, 8), f ? stock : pants, M(0, -0.03, 0)]); }
    else if (breeches) {
      const lp = kid ? 0x6a4a2a : pants; // kids: leather breeches
      th.push([cap(0.0275, 0.04, 8), lp, M(0, -0.032, 0)]);
      sh.push([cap(0.0215, 0.042, 8), barefoot ? skin : stock, M(0, -0.03, 0), barefoot || stock === skin ? SKIN : CLOTH]);
    } else {
      th.push([cap(0.026, 0.05, 8), pants, M(0, -0.038, 0)]);
      sh.push([cap(0.0245, 0.04, 8), pants, M(0, -0.03, 0)]);
    }
    if (boots && !barefoot) sh.push([cyl(0.0255, 0.0245, 0.05, 8), shoeCol, M(0, -0.048, 0), GLOSS]);
    foot();
    return [th, sh];
  };
  [P.legL, P.shinL] = leg(); [P.legR, P.shinR] = leg();

  // ================================================================ warp to the person's proportions
  const hip0 = 0.155;
  const hip = hip0 * legK;
  const wy = (y: number) => (y < hip0 ? y * legK : hip + (y - hip0) * torsoK);
  const warpTorso = (g: THREE.BufferGeometry) => {
    const p = g.getAttribute("position");
    for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * girth, wy(p.getY(i)) - hip, p.getZ(i) * girth);
  };
  // torso parts → upper space (y relative to the hip), warped
  const torsoParts: Part[] = P.upper.map(([g, c, m, cls]) => {
    const gg = g.index ? g.toNonIndexed() : g;
    if (gg !== g) g.dispose();
    if (m) gg.applyMatrix4(m);
    warpTorso(gg);
    return [gg, c, undefined, cls] as Part;
  });
  P.upper = torsoParts;
  const gl = Math.sqrt(girth);
  const armK = (legK + torsoK) / 2;
  const limb = (parts: Part[], ky: number): Part[] => parts.map(([g, c, m, cls]) => [g, c, new THREE.Matrix4().makeScale(gl, ky, gl).multiply(m ?? new THREE.Matrix4()), cls]);
  P.armL = limb(P.armL, armK); P.armR = limb(P.armR, armK); P.foreL = limb(P.foreL, armK); P.foreR = limb(P.foreR, armK);
  P.legL = limb(P.legL, legK); P.legR = limb(P.legR, legK); P.shinL = limb(P.shinL, legK); P.shinR = limb(P.shinR, legK);

  // [Residents] the two disguised figures: Raffael carries a faint warm inner light, Bartimäus a red glint in the eyes
  if (job === "pilgrim") for (const b of ["upper", "head", "armL", "armR", "foreL", "foreR"] as BoneName[]) P[b] = P[b].map(([g, c, m, cls]) => [g, c, m, cls === HAIR || cls === GLOSS ? cls : 4] as Part);
  return {
    parts: P, robe, scale, headK,
    hip, shoulderY: (0.28 - hip0) * torsoK, shoulderX: 0.07 * girth, neckY: (0.325 - hip0) * torsoK, legX: 0.03 * girth,
    armLen: 0.12 * armK,
    elbowY: -ELB * armK, kneeY: -KNEE * legK, foreLen: 0.062 * armK,
    top: hip + (0.325 - hip0) * torsoK + (top - 0.33) * headK,
    eyeY, eyeZ, mouthY, mouthZ, browY, browZ, browX,
    kid, elder: job === "elder", stoop,
    key: lookKey(info, season),
  };
}
