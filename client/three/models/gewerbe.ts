// [River] [Craft] [Monastery] 3D models of the landing stage's boathouse, the orchard, the pottery and the monastery.
//   anleger     boathouse with a slipway, nets on a rack, oars and barrels (the pier itself is drawn by three/fluss3d.ts: it follows the bank)
//   obstgarten  rows of fruit trees behind a fence, growing with `Building.ausbau` (1 saplings on stakes · 2 young trees · 3 grown up, ladder and baskets)
//   toepferei   workshop with an open front, a round kiln with a chimney, shelves and boards full of pots, a heap of clay
//   kloster     church wing with a small bell tower, cloister with arches around a garden, dormitory
//   waschhaus   open hall on posts over a stone basin with a runnel, washboards, sheets on a line
//   brauhaus    plastered house with a wide copper kettle under a lean-to, a tall chimney, barrels and a hanging jug
// Local frame as in kinds.ts: origin = footprint centre on the ground, front (+Z) faces the door, footprint W × D.
import * as THREE from "three";
import { box, cyl, lathe, sphere, type Kit } from "./kit.ts";
import { barrel, bench, boxFaces, chimney, crate, doorway, fence, gableRoof, windowAt, type WallStyle } from "./parts.ts";
import { bell } from "./civic.ts";
import type { BCtx } from "./kinds.ts";

const POST = 0x5e3f26, BOARD = 0xa98058, STONE = 0xb8ae9c, PLASTER = 0xefe6d2, CLAY = 0xb5653e;
const dome = (r: number) => new THREE.SphereGeometry(r, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2);
const style = (c: BCtx, shutter: number): WallStyle => ({ timber: false, timberCol: 0, frameCol: 0xe8dcc0, shutterCol: shutter, flowerBoxes: false, litChance: 0.6, rnd: c.rnd });

export function anleger(c: BCtx, W: number, D: number) {
  const { kit, snow } = c, w = W * 0.62, d = D * 0.62, cx = -W / 2 + w / 2 + 0.12, cz = -D / 2 + d / 2 + 0.14, h = 0.62;
  kit.add("planks", box(w, h, d), { pos: [cx, h / 2, cz], color: 0x8f6a48 });
  const F = boxFaces(w, d, 0, cx, cz);
  kit.add("paint", box(w * 0.52, h * 0.78, 0.02), { pos: [0, h * 0.39, 0.006], color: 0x2a1d14, matrix: F.front }); // the open gate
  for (const s of [-1, 1]) kit.add("planks", box(0.03, h * 0.78, w * 0.26), { pos: [s * w * 0.27, h * 0.39, w * 0.12], color: 0x4a7a8a, matrix: F.front });
  windowAt(kit, F.left, 0, 0.36, style(c, 0x4a7a8a)); windowAt(kit, F.right, 0, 0.36, style(c, 0x4a7a8a));
  gableRoof(kit, snow, { key: "wood", color: 0x6f5a44, length: d, span: w, eaveY: h, pitch: 0.95, alongZ: true, cx, cz, gableKey: "planks", gableColor: 0x8f6a48, gableTimber: null, overhang: 0.12, thick: 0.045 });
  // slipway with rollers, a boat keel up
  for (let i = 0; i < 4; i++) kit.add("wood", cyl(0.025, 0.025, w * 0.5, 8), { pos: [cx, 0.025, cz + d / 2 + 0.1 + i * 0.13], rot: [0, 0, Math.PI / 2], color: POST });
  const bx = W / 2 - 0.3, bz = -0.1;
  const hull = dome(0.2); hull.scale(0.8, 0.75, 2.2); kit.add("planks", hull, { pos: [bx, 0.06, bz], color: 0x7a5232 });
  for (const s of [-1, 1]) kit.add("wood", box(0.34, 0.06, 0.05), { pos: [bx, 0.03, bz + s * 0.24], color: POST });
  // net on a rack, oars, barrels
  for (const s of [-1, 1]) kit.add("wood", cyl(0.014, 0.014, 0.42, 6), { pos: [W / 2 - 0.12, 0.21, D / 2 - 0.35 + s * 0.24], color: POST });
  kit.add("wood", cyl(0.01, 0.01, 0.52, 6), { pos: [W / 2 - 0.12, 0.41, D / 2 - 0.35], rot: [Math.PI / 2, 0, 0], color: POST });
  for (let i = 0; i < 7; i++) kit.add("paint", box(0.006, 0.26 - (i % 3) * 0.03, 0.05), { pos: [W / 2 - 0.12, 0.28, D / 2 - 0.55 + i * 0.066], color: i % 2 ? 0xc8bfa0 : 0xb8ae8c });
  for (let i = 0; i < 2; i++) { kit.add("wood", cyl(0.01, 0.01, 0.6, 6), { pos: [-w * 0.42 + i * 0.05, 0.3, 0.05], rot: [0.12, 0, 0], color: BOARD, matrix: F.front }); }
  barrel(kit, -W / 2 + 0.2, D / 2 - 0.25, 0, 0.9); barrel(kit, -W / 2 + 0.38, D / 2 - 0.18, 0, 0.75);
}

function tree(kit: Kit, x: number, z: number, s: number, col: number, fruit: number, rnd: () => number) {
  kit.add("wood", cyl(0.018 * s + 0.004, 0.03 * s + 0.005, 0.3 * s + 0.08, 7), { pos: [x, (0.3 * s + 0.08) / 2, z], color: 0x6b4a32 });
  if (s < 0.4) { kit.add("wood", cyl(0.006, 0.006, 0.34, 5), { pos: [x + 0.035, 0.17, z], color: 0xb89868 }); kit.add("paint", sphere(0.05, 7, 5), { pos: [x, 0.24, z], color: col }); return; }
  const y = 0.3 * s + 0.14;
  for (const [dx, dy, dz, r] of [[0, 0.06, 0, 0.2], [0.11, 0, 0.05, 0.14], [-0.1, 0.01, 0.07, 0.14], [0.02, 0, -0.12, 0.14]] as const) kit.add("paint", sphere(r * s, 9, 7), { pos: [x + dx * s, y + dy * s, z + dz * s], color: new THREE.Color(col).multiplyScalar(0.92 + rnd() * 0.16).getHex() });
  if (s > 0.9) for (let i = 0; i < 9; i++) { const a = i * 2.4 + rnd(), e = rnd() * 0.9 - 0.2; kit.add("paint", sphere(0.018, 6, 4), { pos: [x + Math.cos(a) * 0.19 * s, y + 0.03 + e * 0.14 * s, z + Math.sin(a) * 0.19 * s], color: fruit }); }
}
/** letter in Building.obst → size, leaves, fruit */
const FRUIT: Record<string, [number, number, number]> = { a: [1, 0x558a38, 0xc8382c], b: [1.05, 0x6e9a3e, 0xd8c040], k: [0.95, 0x4a7f38, 0x9a1830], p: [0.85, 0x5f8a4a, 0x5a3a7a], q: [0.75, 0x86a05a, 0xf0c830], w: [1.3, 0x7a9a44, 0x8a9a3a] };
export function obstgarten(c: BCtx, W: number, D: number, stage: number, trees = "abpabpabpabpab") {
  const { kit, rnd } = c, x0 = -W / 2 + 0.1, x1 = W / 2 - 0.1, z0 = -D / 2 + 0.1, z1 = D / 2 - 0.1, s = stage >= 3 ? 1.25 : stage === 2 ? 0.75 : 0.25;
  kit.add("paint", box(W - 0.24, 0.012, D - 0.24), { pos: [0, 0.006, 0], color: 0x7fa04c });
  fence(kit, x0, z0, x1, z0); fence(kit, x0, z0, x0, z1); fence(kit, x1, z0, x1, z1); fence(kit, x0, z1, -0.28, z1); fence(kit, 0.28, z1, x1, z1);
  const cols = 5, rows = 3; let k = 0;
  for (let r = 0; r < rows; r++) for (let i = 0; i < cols; i++) { if (r === rows - 1 && i === 2) continue; const x = x0 + 0.4 + i * ((x1 - x0 - 0.8) / (cols - 1)), z = z0 + 0.4 + r * ((z1 - z0 - 0.8) / (rows - 1)); const o = FRUIT[trees[k++] ?? ""]; if (!o) { if (stage < 3) kit.add("wood", cyl(0.012, 0.012, 0.22, 5), { pos: [x, 0.11, z], color: 0xb89868 }); continue; } /* a stake keeps the place */ tree(kit, x, z, s * (s < 0.4 ? 1 : o[0]) * (0.92 + rnd() * 0.16), o[1], o[2], rnd); }
  if (stage < 3) return;
  for (const q of [-1, 1]) kit.add("wood", box(0.016, 0.6, 0.016), { pos: [0.55 + q * 0.06, 0.29, 0.1], rot: [0.25, 0, -q * 0.05], color: BOARD });
  for (let i = 0; i < 5; i++) kit.add("wood", box(0.13, 0.012, 0.012), { pos: [0.55, 0.08 + i * 0.11, 0.17 - i * 0.028], color: BOARD });
  for (const [x, z] of [[-0.12, z1 - 0.3], [0.1, z1 - 0.42]] as const) { kit.add("wood", cyl(0.075, 0.055, 0.09, 10), { pos: [x, 0.045, z], color: 0xb08850 }); for (let i = 0; i < 6; i++) kit.add("paint", sphere(0.02, 6, 4), { pos: [x + Math.cos(i) * 0.04, 0.095, z + Math.sin(i) * 0.04], color: 0xc8382c }); }
}

function pot(kit: Kit, x: number, y: number, z: number, s: number, col: number) { kit.add("paint", lathe([[0.001, 0], [0.028, 0.002], [0.042, 0.035], [0.034, 0.07], [0.02, 0.085], [0.026, 0.098], [0.018, 0.096]], 10), { pos: [x, y, z], color: col, scale: [s, s, s] }); }
export function toepferei(c: BCtx, W: number, D: number) {
  const { kit, snow, rnd } = c, w = W * 0.6, d = D * 0.52, cx = -W / 2 + w / 2 + 0.12, cz = -D / 2 + d / 2 + 0.14, h = 0.66, GLAZE = [CLAY, 0xc98a5a, 0x4f7a86, 0xd8c8a0, 0x8a4a34];
  kit.add("stone", box(w + 0.06, 0.1, d + 0.06), { pos: [cx, 0.03, cz], color: STONE });
  kit.add("plaster", box(w, h, d), { pos: [cx, h / 2 + 0.05, cz], color: 0xe8d4b0 });
  const F = boxFaces(w, d, 0.05, cx, cz);
  doorway(kit, F.front, 0.26, { w: 0.24, h: 0.46, col: 0x7a4a30, frame: POST, steps: 1 }); windowAt(kit, F.front, -0.24, 0.38, style(c, CLAY)); windowAt(kit, F.left, 0, 0.38, style(c, CLAY));
  gableRoof(kit, snow, { key: "roof", color: 0xb0583c, length: w, span: d, eaveY: h + 0.05, pitch: 1, cx, cz, gableKey: "plaster", gableColor: 0xe8d4b0, gableTimber: null, overhang: 0.12, thick: 0.05 });
  // the kiln: a brick dome with a glowing mouth
  const kx = W / 2 - 0.38, kz = -D / 2 + 0.44;
  kit.add("brick", cyl(0.27, 0.3, 0.26, 16), { pos: [kx, 0.13, kz], color: 0xa65a44 }); kit.add("brick", dome(0.27), { pos: [kx, 0.26, kz], color: 0xa65a44 });
  kit.add("paint", box(0.14, 0.13, 0.03), { pos: [kx, 0.08, kz + 0.285], color: 0x2a1410 }); kit.add("paint", box(0.1, 0.05, 0.034), { pos: [kx, 0.045, kz + 0.287], color: 0xff8a30 });
  c.chimneys.push(chimney(kit, snow, kx, kz, 0.4, 0.86, "brick", 0x9a5240));
  // drying boards with pots, clay under a wet cloth, a bench
  for (let r = 0; r < 2; r++) { const z = D / 2 - 0.22 - r * 0.24, y = 0.14 + r * 0.12; kit.add("planks", box(0.84, 0.02, 0.13), { pos: [-W / 2 + 0.6, y, z], color: BOARD }); for (const s of [-1, 1]) kit.add("wood", box(0.03, y, 0.1), { pos: [-W / 2 + 0.6 + s * 0.36, y / 2, z], color: POST }); for (let i = 0; i < 7; i++) pot(kit, -W / 2 + 0.26 + i * 0.113, y + 0.01, z, 0.8 + rnd() * 0.45, GLAZE[(i + r * 2) % 5]!); }
  const heap = dome(0.19); heap.scale(1.2, 0.7, 1); kit.add("paint", heap, { pos: [W / 2 - 0.35, 0, D / 2 - 0.32], color: 0x9a7058 });
  bench(kit, W / 2 - 0.42, 0.06, 0, 0.36); crate(kit, W / 2 - 0.12, 0.06, 0.3);
}

export function kloster(c: BCtx, W: number, D: number) {
  const { kit, snow } = c, hall = (x: number, z: number, w: number, d: number, h: number, alongZ: boolean, col: number) => {
    kit.add("stone", box(w + 0.06, 0.12, d + 0.06), { pos: [x, 0.04, z], color: STONE }); kit.add("plaster", box(w, h, d), { pos: [x, h / 2 + 0.05, z], color: PLASTER });
    gableRoof(kit, snow, { key: "slate", color: col, length: alongZ ? d : w, span: alongZ ? w : d, eaveY: h + 0.05, pitch: 1.15, alongZ, cx: x, cz: z, gableKey: "plaster", gableColor: PLASTER, gableTimber: null, overhang: 0.09, thick: 0.05 }); return boxFaces(w, d, 0.05, x, z);
  };
  const st = style(c, 0x6b4a32), L = -W / 2 + 0.6, B = -D / 2 + 0.55, wC = 0.94, dC = D - 0.5;
  // church along the left side, dormitory at the back, workshops on the right
  const FC = hall(L, 0, wC, dC, 1.05, true, 0x6a6660), FB = hall(0.45, B, W - 1.5, 0.8, 0.72, false, 0x7a5a48), FR = hall(W / 2 - 0.5, 0.2, 0.72, D - 1.7, 0.66, true, 0x7a5a48);
  doorway(kit, FC.front, 0, { w: 0.3, h: 0.58, col: 0x5a3a26, frame: 0x8a8070, steps: 2 });
  kit.add("paint", cyl(0.12, 0.12, 0.02, 20), { pos: [0, 0.92, 0.01], rot: [Math.PI / 2, 0, 0], color: 0x3a5a7a, matrix: FC.front }); kit.add("paint", new THREE.TorusGeometry(0.12, 0.018, 6, 20), { pos: [0, 0.92, 0.02], color: 0xd8ccb0, matrix: FC.front });
  for (const F of [FC.left, FC.right]) for (let i = 0; i < 5; i++) { const x = -dC / 2 + 0.4 + i * ((dC - 0.8) / 4); kit.add("paint", box(0.12, 0.44, 0.012), { pos: [x, 0.56, 0.006], color: 0x3a4a5a, matrix: F }); kit.add("paint", cyl(0.06, 0.06, 0.012, 14), { pos: [x, 0.78, 0.006], rot: [Math.PI / 2, 0, 0], color: 0x3a4a5a, matrix: F }); }
  for (let i = -2; i <= 2; i++) windowAt(kit, FB.front, i * 0.42, 0.4, st);
  windowAt(kit, FR.right, -0.4, 0.38, st); windowAt(kit, FR.right, 0.4, 0.38, st); doorway(kit, FR.front, 0, { w: 0.24, h: 0.46, col: 0x5a3a26, frame: POST, steps: 1 });
  // the little tower over the front of the church
  const tz = dC / 2 - 0.32, ty = 1.5;
  kit.add("plaster", box(0.42, 0.75, 0.42), { pos: [L, ty, tz], color: PLASTER }); kit.add("paint", box(0.16, 0.24, 0.43), { pos: [L, ty + 0.16, tz], color: 0x2a241e }); kit.add("paint", box(0.43, 0.24, 0.16), { pos: [L, ty + 0.16, tz], color: 0x2a241e });
  bell(kit, L, ty + 0.18, tz + 0.2, 0.7); kit.add("slate", new THREE.ConeGeometry(0.36, 0.55, 4), { pos: [L, ty + 0.65, tz], rot: [0, Math.PI / 4, 0], color: 0x6a6660 });
  kit.add("metal", box(0.014, 0.16, 0.014), { pos: [L, ty + 0.98, tz], color: 0xd8b050 }); kit.add("metal", box(0.09, 0.014, 0.014), { pos: [L, ty + 1.0, tz], color: 0xd8b050 });
  // cloister walk with arches around the herb garden
  const x0 = L + wC / 2 + 0.05, x1 = W / 2 - 0.9, z0 = B + 0.45, z1 = D / 2 - 0.45;
  const pillar = (x: number, z: number) => { kit.add("stone", cyl(0.028, 0.034, 0.36, 8), { pos: [x, 0.18, z], color: 0xcfc6b4 }); kit.add("stone", box(0.08, 0.035, 0.08), { pos: [x, 0.37, z], color: 0xcfc6b4 }); };
  for (let i = 0; i <= 5; i++) { const x = x0 + (i / 5) * (x1 - x0); pillar(x, z0 + 0.22); if (i !== 2 && i !== 3) pillar(x, z1); }
  kit.add("roof", box(x1 - x0 + 0.1, 0.03, 0.34), { pos: [(x0 + x1) / 2, 0.44, z0 + 0.08], rot: [0.28, 0, 0], color: 0x7a5a48 });
  for (const s of [0, 1]) kit.add("roof", box((x1 - x0) * 0.44, 0.03, 0.16), { pos: [s ? x1 - (x1 - x0) * 0.2 : x0 + (x1 - x0) * 0.2, 0.41, z1], color: 0x7a5a48 });
  const gx = (x0 + x1) / 2, gz = (z0 + z1) / 2 + 0.15;
  kit.add("paint", box(x1 - x0 - 0.1, 0.012, z1 - z0 - 0.4), { pos: [gx, 0.006, gz], color: 0x86a858 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const bx = gx + sx * (x1 - x0) * 0.24, bz = gz + sz * (z1 - z0) * 0.2; kit.add("paint", box(0.5, 0.04, 0.4), { pos: [bx, 0.02, bz], color: 0x5a4028 }); for (let i = 0; i < 12; i++) kit.add("paint", sphere(0.03, 6, 4), { pos: [bx - 0.2 + (i % 4) * 0.13, 0.055, bz - 0.12 + Math.floor(i / 4) * 0.12], color: [0x4f8a3e, 0x8a6ab0, 0x7aa04a, 0xd8c050][(i + sx + sz + 4) % 4]! }); }
  kit.add("stone", cyl(0.13, 0.15, 0.16, 14), { pos: [gx, 0.08, gz], color: STONE }); kit.add("paint", cyl(0.1, 0.1, 0.01, 14), { pos: [gx, 0.162, gz], color: 0x4a86a8 });
}

export function waschhaus(c: BCtx, W: number, D: number) {
  const { kit, snow, rnd } = c, w = W * 0.62, d = D * 0.6, cx = -W / 2 + w / 2 + 0.14, cz = -D / 2 + d / 2 + 0.18, h = 0.68;
  kit.add("stone", box(w + 0.1, 0.06, d + 0.1), { pos: [cx, 0.03, cz], color: STONE });
  for (const sx of [-1, 0, 1]) for (const sz of [-1, 1]) kit.add("wood", cyl(0.028, 0.034, h, 8), { pos: [cx + sx * (w / 2 - 0.06), h / 2 + 0.05, cz + sz * (d / 2 - 0.06)], color: POST });
  gableRoof(kit, snow, { key: "roof", color: 0x9a6248, length: w, span: d, eaveY: h + 0.05, pitch: 0.8, cx, cz, gableKey: "planks", gableColor: BOARD, gableTimber: null, overhang: 0.12, thick: 0.045 });
  // the basin in two halves, washboards leaning in, a runnel out to the stream
  kit.add("stone", box(w * 0.74, 0.2, d * 0.46), { pos: [cx, 0.14, cz], color: 0xc4bba8 });
  for (const s of [-1, 1]) kit.add("paint", box(w * 0.32, 0.012, d * 0.34), { pos: [cx + s * w * 0.175, 0.243, cz], color: s < 0 ? 0x5f9ab4 : 0x9ac0cc });
  for (let i = 0; i < 4; i++) kit.add("planks", box(0.11, 0.2, 0.018), { pos: [cx - w * 0.3 + i * w * 0.2, 0.26, cz + d * 0.24], rot: [-0.5, 0, 0], color: BOARD });
  kit.add("stone", box(0.14, 0.04, D / 2 - cz - 0.1), { pos: [cx + w * 0.44, 0.02, (cz + D / 2) / 2], color: 0xa89f8c }); kit.add("paint", box(0.07, 0.01, D / 2 - cz - 0.12), { pos: [cx + w * 0.44, 0.045, (cz + D / 2) / 2], color: 0x6aa4ba });
  // sheets drying in the wind, baskets
  const x0 = W / 2 - 0.22, z0 = -D / 2 + 0.24, z1 = D / 2 - 0.24; for (const z of [z0, z1]) kit.add("wood", cyl(0.018, 0.022, 0.62, 7), { pos: [x0, 0.31, z], color: POST });
  kit.add("wood", cyl(0.005, 0.005, z1 - z0, 4), { pos: [x0, 0.57, (z0 + z1) / 2], rot: [Math.PI / 2, 0, 0], color: 0xd8c8a0 });
  for (let i = 0; i < 4; i++) { const hh = 0.24 + rnd() * 0.1; kit.add("paint", box(0.012, hh, 0.24), { pos: [x0 + 0.01, 0.57 - hh / 2, z0 + 0.24 + i * ((z1 - z0 - 0.48) / 3)], rot: [0, 0, 0.06 + rnd() * 0.12], color: [0xf4f0e6, 0xd8e2ea, 0xe8d0b8, 0xf4f0e6][i]! }); }
  for (const [x, z] of [[-0.1, D / 2 - 0.26], [0.18, D / 2 - 0.34]] as const) { kit.add("wood", cyl(0.09, 0.07, 0.1, 11), { pos: [x, 0.05, z], color: 0xb08850 }); kit.add("paint", sphere(0.07, 8, 5), { pos: [x, 0.1, z], color: 0xf0ece0 }); }
}

export function brauhaus(c: BCtx, W: number, D: number) {
  const { kit, snow } = c, w = W * 0.6, d = D * 0.66, cx = -W / 2 + w / 2 + 0.12, cz = -D / 2 + d / 2 + 0.14, h = 0.78, COPPER = 0xc87840;
  kit.add("stone", box(w + 0.06, 0.16, d + 0.06), { pos: [cx, 0.06, cz], color: STONE });
  kit.add("plaster", box(w, h, d), { pos: [cx, h / 2 + 0.05, cz], color: 0xecd8a8 });
  const F = boxFaces(w, d, 0.05, cx, cz);
  doorway(kit, F.front, -0.2, { w: 0.28, h: 0.5, col: 0x5a3a26, frame: POST, steps: 1 }); windowAt(kit, F.front, 0.28, 0.42, style(c, 0x4a6a3a)); windowAt(kit, F.left, -0.25, 0.42, style(c, 0x4a6a3a)); windowAt(kit, F.left, 0.25, 0.42, style(c, 0x4a6a3a));
  gableRoof(kit, snow, { key: "roof", color: 0x8a4a34, length: d, span: w, eaveY: h + 0.05, pitch: 1.05, alongZ: true, cx, cz, gableKey: "planks", gableColor: 0x9a7048, gableTimber: null, overhang: 0.12, thick: 0.05 });
  c.chimneys.push(chimney(kit, snow, cx + w * 0.22, cz - d * 0.2, h, 0.95, "brick", 0x9a5240));
  // sign: a jug on an iron arm
  kit.add("metal", box(0.012, 0.012, 0.2), { pos: [0.06, 0.68, 0.1], color: 0x3a3430, matrix: F.front }); kit.add("paint", cyl(0.045, 0.05, 0.1, 10), { pos: [0.06, 0.61, 0.17], color: 0xe0b040, matrix: F.front }); kit.add("paint", cyl(0.047, 0.047, 0.02, 10), { pos: [0.06, 0.67, 0.17], color: 0xfaf4e4, matrix: F.front });
  // lean-to with the kettle on a brick hearth
  const kx = W / 2 - 0.36, kz = -D / 2 + 0.5;
  for (const [sx, sz] of [[1, -1], [1, 1]] as const) kit.add("wood", cyl(0.022, 0.026, 0.62, 7), { pos: [kx + sx * 0.25, 0.31, kz + sz * 0.32], color: POST });
  kit.add("roof", box(0.68, 0.035, 0.84), { pos: [kx - 0.02, 0.68, kz], rot: [0, 0, -0.22], color: 0x8a4a34 });
  kit.add("brick", cyl(0.23, 0.25, 0.18, 16), { pos: [kx, 0.09, kz], color: 0xa65a44 }); kit.add("paint", box(0.12, 0.09, 0.03), { pos: [kx, 0.06, kz + 0.235], color: 0xff8a30 });
  kit.add("metal", lathe([[0.001, 0], [0.19, 0.02], [0.23, 0.12], [0.2, 0.2], [0.09, 0.27], [0.05, 0.34], [0.045, 0.4]], 18), { pos: [kx, 0.17, kz], color: COPPER });
  // barrels, sacks of grain, a bench for tasting
  for (const [x, z, s] of [[W / 2 - 0.2, 0.34, 0.95], [W / 2 - 0.42, 0.4, 1], [W / 2 - 0.25, 0.58, 0.85]] as const) barrel(kit, x, z, 0, s);
  for (let i = 0; i < 3; i++) { const g = sphere(0.09, 9, 7); g.scale(1, 1.25, 0.8); kit.add("paint", g, { pos: [-W / 2 + 0.22 + i * 0.17, 0.1, D / 2 - 0.2], rot: [0, i, 0.1], color: 0xc8ae7a }); }
  bench(kit, 0.12, D / 2 - 0.24, 0, 0.42);
}
