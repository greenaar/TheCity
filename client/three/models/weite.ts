// [Plains] [Deep forest] 3D models. The sails of the windmill turn, so ../weite3d.ts draws them (hub at HUB).
//   windmuehle     a round, white, tapering tower with a shingled cap, a gallery of boards and a stack of sacks
//   korbmacherei   a low cottage under a deep roof, willow rods in a trough, baskets on every hook
// Local frame as in kinds.ts: origin = footprint centre on the ground, front (+Z) faces the door, footprint W × D.
import * as THREE from "three";
import { box, cyl, sphere } from "./kit.ts";
import { bench, boxFaces, chimney, doorway, gableRoof, lantern, windowAt, type WallStyle } from "./parts.ts";
import type { BCtx } from "./kinds.ts";

const POST = 0x5e3f26, STONE = 0xa8a090, CREAM = 0xf6ecd8, RUSH = 0xc89a58, LIE: [number, number, number] = [Math.PI / 2, 0, 0];
/** where the axle of the sails comes out */ export const HUB = { y: 2.02, z: 0.5 };

export function windmuehle(c: BCtx, W: number, D: number) {
  const { kit, snow } = c, cz = -0.12, H = 1.72, r0 = 0.66, r1 = 0.42, at = (y: number) => r0 + (r1 - r0) * (y / H); kit.add("stone", cyl(r0 + 0.05, r0 + 0.1, 0.24, 18), { pos: [0, 0.12, cz], color: STONE }); kit.add("plaster", cyl(r1, r0, H, 18), { pos: [0, H / 2 + 0.1, cz], color: 0xf4eee0 });
  for (const [y, col] of [[0.95, POST], [1.8, POST]] as const) kit.add("wood", cyl(at(y - 0.1) + 0.02, at(y - 0.1) + 0.02, 0.05, 18), { pos: [0, y, cz], color: col });
  // the gallery all the way round
  kit.add("planks", cyl(0.88, 0.88, 0.04, 20), { pos: [0, 0.78, cz], color: 0xa07a50 }); for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2, x = Math.cos(a), z = Math.sin(a); kit.add("wood", box(0.03, 0.22, 0.03), { pos: [x * 0.84, 0.9, cz + z * 0.84], color: POST }); if (i % 2) kit.add("wood", cyl(0.02, 0.02, 0.42, 6), { pos: [x * 0.74, 0.62, cz + z * 0.74], rot: [z * 0.5, 0, -x * 0.5], color: POST }); } kit.add("wood", new THREE.TorusGeometry(0.84, 0.016, 6, 28), { pos: [0, 1.01, cz], rot: LIE, color: POST });
  // the cap turns with the wind; the tail pole keeps it there
  kit.add("shingle", new THREE.ConeGeometry(0.53, 0.56, 18), { pos: [0, 2.14, cz], color: 0x7a4a34 }); kit.add("wood", cyl(0.5, 0.5, 0.06, 18), { pos: [0, 1.86, cz], color: POST }); kit.add("gold", sphere(0.04, 10, 8), { pos: [0, 2.44, cz], color: 0xd8a840 }); snow.add("snow", new THREE.ConeGeometry(0.5, 0.5, 18), { pos: [0, 2.2, cz] }); kit.add("wood", cyl(0.045, 0.045, 0.66, 8), { pos: [0, HUB.y, 0.16], rot: LIE, color: POST });
  // door, windows one above the other, sacks
  { const z = cz + at(0.3) - 0.01; kit.add("wood", box(0.34, 0.52, 0.08), { pos: [0, 0.32, z + 0.01], color: CREAM }); kit.add("paint", box(0.27, 0.46, 0.09), { pos: [0, 0.31, z + 0.015], color: 0x3a6a8a }); kit.add("gold", sphere(0.016, 6, 5), { pos: [0.09, 0.3, z + 0.066], color: 0xd8a840 }); }
  for (const [y, a] of [[1.32, 0], [1.32, 2.1], [1.32, -2.1], [0.45, 1.6], [0.45, -1.6]] as const) { const q = at(y) + 0.005; kit.add("wood", box(0.2, 0.25, 0.05), { pos: [Math.sin(a) * q, y, cz + Math.cos(a) * q], rot: [0, a, 0], color: CREAM }); kit.add("glassLit", box(0.14, 0.19, 0.056), { pos: [Math.sin(a) * q, y, cz + Math.cos(a) * q], rot: [0, a, 0], win: [0.6, 0.5] }); }
  for (let i = 0; i < 6; i++) { const X = W / 2 - 0.34 + (i % 3) * 0.13 - (i > 2 ? 0.06 : 0), y = i > 2 ? 0.2 : 0.07; kit.add("paint", sphere(0.085, 10, 7).scale(0.85, 1, 0.75), { pos: [X, y + 0.03, D / 2 - 0.2 - (i > 4 ? 0.1 : 0)], color: i % 2 ? 0xe4d4b0 : 0xd8c498 }); } kit.add("stone", cyl(0.2, 0.2, 0.07, 18), { pos: [-W / 2 + 0.26, 0.2, D / 2 - 0.2], rot: [1.25, 0, 0.2], color: 0x9a948a });
}
/** a basket, with or without a handle */
const basket = (kit: BCtx["kit"], x: number, y: number, z: number, r: number, handle: boolean, col = RUSH) => { kit.add("wood", cyl(r, r * 0.78, r * 1.1, 12), { pos: [x, y + r * 0.55, z], color: col }); for (const q of [0.25, 0.75]) kit.add("wood", new THREE.TorusGeometry(r * (0.84 + q * 0.18), r * 0.07, 5, 14), { pos: [x, y + r * 1.1 * q, z], rot: LIE, color: 0xa87a3c }); kit.add("wood", cyl(r * 0.86, r * 0.86, 0.01, 12), { pos: [x, y + r * 1.1, z], color: 0x6a4a28 }); if (handle) kit.add("wood", new THREE.TorusGeometry(r * 0.85, r * 0.07, 5, 14, Math.PI), { pos: [x, y + r * 1.05, z], color: 0xa87a3c }); };
export function korbmacherei(c: BCtx, W: number, D: number) {
  const { kit, snow } = c, w = W * 0.74, d = D * 0.5, h = 0.86, y = 0.06, cz = -D / 2 + d / 2 + 0.16, z = cz + d / 2, F = boxFaces(w, d, y, 0, cz), S: WallStyle = { timber: true, timberCol: POST, frameCol: CREAM, shutterCol: 0x5a8a4a, flowerBoxes: true, litChance: 0.7, rnd: c.rnd };
  kit.add("stone", box(w + 0.08, 0.12, d + 0.08), { pos: [0, 0.06, cz], color: STONE }); kit.add("plaster", box(w, h, d), { pos: [0, y + h / 2, cz], color: 0xe8d8b0 }); gableRoof(kit, snow, { key: "shingle", color: 0x8a6a44, length: w, span: d, eaveY: y + h, pitch: 0.95, cx: 0, cz, gableKey: "plaster", gableColor: 0xe8d8b0, gableTimber: { col: POST, frame: CREAM, rnd: c.rnd, litChance: 0.7 }, overhang: 0.22, thick: 0.08 }); c.chimneys.push(chimney(kit, snow, w * 0.32, cz - 0.1, y + h + 0.05, y + h + 0.76));
  doorway(kit, F.front, -0.24, { w: 0.27, h: 0.54, col: 0x5a8a4a, frame: CREAM }); lantern(kit, F.front, -0.02, 0.5); windowAt(kit, F.front, 0.36, 0.46, S); for (const f of [F.left, F.right]) windowAt(kit, f, 0, 0.46, S);
  // baskets under the eaves, on the ground, one inside the other
  for (let i = 0; i < 5; i++) basket(kit, -w / 2 + 0.1 + i * (w - 0.2) / 4, 0.68, z + 0.12, 0.055 + (i % 3) * 0.012, true, i % 2 ? RUSH : 0xb88448); for (let i = 0; i < 4; i++) basket(kit, W / 2 - 0.22, i * 0.075, 0.2, 0.15 - i * 0.008, false, i % 2 ? 0xb88448 : RUSH); basket(kit, W / 2 - 0.52, 0, 0.42, 0.13, true); basket(kit, W / 2 - 0.2, 0, 0.56, 0.1, true, 0xd8b070);
  // the trough with rods, sheaves against the wall
  kit.add("planks", box(0.62, 0.15, 0.24), { pos: [-W / 2 + 0.42, 0.075, 0.42], color: 0x7a5a3a }); kit.add("glassDark", box(0.56, 0.01, 0.18), { pos: [-W / 2 + 0.42, 0.145, 0.42] }); for (let i = 0; i < 12; i++) kit.add("wood", cyl(0.008, 0.01, 0.86, 5), { pos: [-W / 2 + 0.5, 0.2 + (i % 3) * 0.018, 0.34 + (i % 6) * 0.03], rot: [0, 0, Math.PI / 2 - 0.12 - (i % 4) * 0.02], color: [0x9aa04a, 0x7a8a3c, 0xb08a4a][i % 3]! });
  for (const [x, q] of [[-W / 2 + 0.16, -0.06], [-W / 2 + 0.24, 0.1]] as const) { for (let i = 0; i < 14; i++) { const a = i * 2.4, k = 0.05 * Math.sqrt(i / 14); kit.add("wood", cyl(0.007, 0.009, 0.95, 5), { pos: [x + Math.cos(a) * k, 0.47, q + Math.sin(a) * k], rot: [Math.sin(a) * 0.09, 0, -Math.cos(a) * 0.09], color: [0x9aa04a, 0xa8883c, 0x7a8a3c][i % 3]! }); } kit.add("wood", cyl(0.06, 0.06, 0.03, 10), { pos: [x, 0.4, q], color: 0xd8c090 }); } bench(kit, 0.18, z + 0.16, 0, 0.3);
}
