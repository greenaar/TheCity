// [Salvage yard] [Surveyor] [Hillside stage] [Steam shovel] 3D models. What moves outside is drawn by ../umbau3d.ts.
//   altbauhof     a yard behind a fence made of old doors, with a lean-to, stacked beams, windows and a bath
//   vermessung    a neat plaster house with a tall drawing-room window, a compass rose on the gable and a globe on the roof
//   hangbuehne    a stage of boards under a round shell, with a curtain, lanterns and a prompter's box
//   baggerhalle   a long brick shed with a saw-tooth roof, a very wide gate, rails and a heap of coal
// Local frame as in kinds.ts: origin = footprint centre on the ground, front (+Z) faces the door, footprint W × D.
import * as THREE from "three";
import { box, cyl, sphere } from "./kit.ts";
import { barrel, crate } from "./parts.ts";
import type { BCtx } from "./kinds.ts";

export const POST = 0x5e3f26, STONE = 0xa8a090, CREAM = 0xf6ecd8, GOLD = 0xd8a840, IRON = 0x3a3a3e, RED = 0xb8382e, LIE: [number, number, number] = [Math.PI / 2, 0, 0];
export function altbauhof(c: BCtx, W: number, D: number) {
  const { kit, snow } = c, DOORS = [0x3f7a5c, 0xb8382e, 0x3a6a9a, 0xd8a840, 0x7a4a86, 0x8a6440, 0x4a8a8a, 0xc87a4a], bx = -W / 2 + 0.14, bz = -D / 2 + 0.12, w = W - 0.28;
  // the fence: one old door beside the other, none as tall as its neighbour
  const old = (x: number, z: number, yaw: number, i: number) => { const h = 0.52 + (i * 37 % 5) * 0.035, col = DOORS[i % DOORS.length]!, s = Math.sin(yaw), k = Math.cos(yaw), at = (dx: number, y: number, dz: number): [number, number, number] => [x + dx * k + dz * s, y, z - dx * s + dz * k]; kit.add("paint", box(0.27, h, 0.03), { pos: at(0, h / 2, 0), rot: [0, yaw, 0], color: col }); for (const q of [0.28, 0.7]) kit.add("wood", box(0.17, h * 0.3, 0.036), { pos: at(0, h * q, 0), rot: [0, yaw, 0], color: new THREE.Color(col).multiplyScalar(0.78).getHex() }); kit.add("gold", sphere(0.014, 8, 6), { pos: at(0.1, h * 0.48, 0.025), color: GOLD }); };
  let n = 0; for (let i = 0; i < Math.floor(w / 0.3); i++) old(bx + 0.15 + i * 0.3, bz, 0, n++); for (const s of [-1, 1]) for (let i = 0; i < 5; i++) old(s * (W / 2 - 0.14), bz + 0.2 + i * 0.3, s * Math.PI / 2, n++);
  // the lean-to: posts from four different houses
  const lx = -W * 0.2, lz = -D / 2 + 0.52, lw = W * 0.5, ld = 0.72; for (const [i, x] of [-lw / 2 + 0.05, lw / 2 - 0.05].entries()) { kit.add("wood", cyl(0.04, 0.045, 0.78, 8), { pos: [lx + x, 0.39, lz + ld / 2 - 0.06], color: i ? 0x8a6440 : POST }); kit.add("wood", cyl(0.04, 0.045, 1.02, 8), { pos: [lx + x, 0.51, lz - ld / 2 + 0.06], color: POST }); }
  kit.add("shingle", box(lw + 0.18, 0.05, ld + 0.24), { pos: [lx, 0.93, lz], rot: [0.32, 0, 0], color: 0x7a5a44 }); snow.add("snow", box(lw + 0.14, 0.05, ld + 0.2), { pos: [lx, 0.97, lz], rot: [0.32, 0, 0] });
  // under it: a counter, windows in a rack, a stack of plates
  kit.add("planks", box(0.62, 0.3, 0.22), { pos: [lx - 0.3, 0.15, lz + 0.2], color: 0xa07a50 }); kit.add("wood", box(0.68, 0.03, 0.27), { pos: [lx - 0.3, 0.315, lz + 0.2], color: 0x7a5434 }); kit.add("gold", cyl(0.02, 0.05, 0.05, 12), { pos: [lx - 0.12, 0.355, lz + 0.2], color: GOLD });
  for (let i = 0; i < 4; i++) { const X = lx + 0.2 + i * 0.1; kit.add("wood", box(0.03, 0.44, 0.34), { pos: [X, 0.24, lz - 0.02], rot: [0, 0, 0.12], color: i % 2 ? CREAM : 0x8a6440 }); kit.add("glassDark", box(0.034, 0.36, 0.12), { pos: [X, 0.24, lz - 0.1], rot: [0, 0, 0.12] }); kit.add("glassDark", box(0.034, 0.36, 0.12), { pos: [X, 0.24, lz + 0.06], rot: [0, 0, 0.12] }); }
  // beams, a spiral stair to nowhere, a bath with plants in it
  for (let i = 0; i < 9; i++) { const row = i < 4 ? 0 : i < 7 ? 1 : 2, k = i - [0, 4, 7][row]!; kit.add("timber", box(0.9, 0.085, 0.085), { pos: [W * 0.24, 0.045 + row * 0.088, -D / 2 + 0.34 + k * 0.1 + row * 0.05], rot: [0, (i % 3 - 1) * 0.03, 0], color: [0x7a5434, 0x8a6440, 0x6a4a30][i % 3]! }); }
  { const X = W / 2 - 0.5, Z = 0.18; kit.add("metal", cyl(0.025, 0.025, 1.05, 8), { pos: [X, 0.52, Z], color: IRON }); for (let i = 0; i < 9; i++) { const a = i * 0.62; kit.add("metal", box(0.26, 0.016, 0.1), { pos: [X + Math.cos(a) * 0.13, 0.1 + i * 0.105, Z - Math.sin(a) * 0.13], rot: [0, a, 0], color: 0x5a5e64 }); } }
  { const X = -W / 2 + 0.62, Z = D / 2 - 0.36; kit.add("paint", sphere(0.2, 16, 8).scale(1.45, 0.7, 0.85), { pos: [X, 0.17, Z], color: 0xf2efe6 }); for (const s of [-1, 1]) for (const q of [-1, 1]) kit.add("gold", sphere(0.03, 8, 6), { pos: [X + s * 0.18, 0.03, Z + q * 0.09], color: GOLD }); for (let i = 0; i < 6; i++) kit.add("foliage", new THREE.IcosahedronGeometry(0.075, 1), { pos: [X - 0.18 + i * 0.07, 0.33 + (i % 2) * 0.03, Z + (i % 3 - 1) * 0.05], color: i % 2 ? 0x5a9a4a : 0x7aae52 }); kit.add("cloth", sphere(0.03, 8, 6), { pos: [X, 0.41, Z], color: 0xe05a7a }); }
  // the way in: an arch with a sign of letters from five shops
  for (const s of [-1, 1]) kit.add("wood", box(0.06, 0.98, 0.06), { pos: [0.18 + s * 0.4, 0.49, D / 2 - 0.12], color: POST }); kit.add("planks", box(1, 0.2, 0.04), { pos: [0.18, 1, D / 2 - 0.12], color: 0xf0e2c0 }); for (let i = 0; i < 7; i++) kit.add("paint", box(0.075, 0.1 + (i % 3) * 0.018, 0.02), { pos: [0.18 - 0.36 + i * 0.12, 1, D / 2 - 0.095], rot: [0, 0, (i % 3 - 1) * 0.12], color: DOORS[(i * 3) % DOORS.length]! });
  barrel(kit, W / 2 - 0.36, D / 2 - 0.34); crate(kit, 0.86, 0, D / 2 - 0.42, 0.16, 0.3);
}
/** middle of the gate, where the steam shovel is parked, seen from the middle of the shed */
export const PARK = { x: -0.5, z: 0.86 };
