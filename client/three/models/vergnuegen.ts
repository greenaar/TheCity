// [Pastry shop] [Town park] [Ferris wheel] 3D models.
//   konditorei   a pink house with a striped awning, a window full of cakes and a cake on the roof edge that nobody can overlook
//   stadtpark    a pond with a jetty, a pavilion, flower beds, benches, a gate (the boats that move: vergnuegen3d.ts)
//   riesenrad    a platform, two A-frames, a ticket booth, a fence (the wheel itself turns: vergnuegen3d.ts)
// Local frame as in kinds.ts: origin = footprint centre on the ground, front (+Z) faces the door, footprint W × D.
import * as THREE from "three";
import { box, cyl, sphere } from "./kit.ts";
import { boxFaces, chimney, doorway, gableRoof, windowAt, type WallStyle } from "./parts.ts";
import type { BCtx } from "./kinds.ts";

export const POST = 0x5e3f26, PLANK = 0x9a7a54, STONE = 0xa8a090, GOLD = 0xd8a840, IRON = 0x3a3a3e, CREAM = 0xf6ecd8, PINK = 0xf0b8c0, ROSE = 0xd84a6a, LIE: [number, number, number] = [Math.PI / 2, 0, 0];
const walls = (c: BCtx, shutter: number, flowers = false): WallStyle => ({ timber: false, timberCol: POST, frameCol: CREAM, shutterCol: shutter, flowerBoxes: flowers, litChance: 0.7, rnd: c.rnd });
const ICING = [0xf8f0e4, 0xf0a8b8, 0x8a5434, 0xf0d070, 0xb8d8a0, 0xd8384a, 0xc8a0d8];
export function konditorei(c: BCtx, W: number, D: number) {
  const { kit, snow } = c, w = W * 0.78, d = D * 0.58, h = 0.84, cz = -D / 2 + d / 2 + 0.12, z = cz + d / 2, F = boxFaces(w, d, 0.08, 0, cz); kit.add("stone", box(w + 0.08, 0.12, d + 0.08), { pos: [0, 0.06, cz], color: STONE }); kit.add("plaster", box(w, h, d), { pos: [0, h / 2 + 0.08, cz], color: PINK }); kit.add("ashlar", box(w + 0.05, 0.05, d + 0.05), { pos: [0, h + 0.07, cz], color: CREAM });
  gableRoof(kit, snow, { key: "slate", color: 0x7a4a52, length: w, span: d, eaveY: h + 0.1, pitch: 0.85, cx: 0, cz, gableKey: "plaster", gableColor: PINK, gableTimber: null, overhang: 0.1, thick: 0.045 }); chimney(kit, snow, w * 0.34, cz - 0.14, h + 0.2, h + 0.9); doorway(kit, F.front, -w * 0.32, { w: 0.25, h: 0.5, col: 0x6a3a44, frame: CREAM }); for (const f of [F.left, F.right]) windowAt(kit, f, 0, 0.36, walls(c, ROSE, true));
  // the shop window: a warm room behind, two shelves, on every one of them a reason
  const x = w * 0.15, q = z + 0.012; kit.add("wood", box(0.94, 0.5, 0.04), { pos: [x, 0.42, q], color: CREAM }); kit.add("glassLit", box(0.86, 0.42, 0.03), { pos: [x, 0.42, q + 0.008], color: 0xffe2b0 }); kit.add("wood", box(0.96, 0.04, 0.2), { pos: [x, 0.16, q + 0.1], color: CREAM }); kit.add("wood", box(0.86, 0.018, 0.09), { pos: [x, 0.42, q + 0.06], color: CREAM });
  for (let i = 0; i < 5; i++) { const X = x - 0.34 + i * 0.17, a = ICING[i]!, b = ICING[(i + 2) % 7]!; kit.add("paint", cyl(0.058, 0.058, 0.07, 14), { pos: [X, 0.215, q + 0.11], color: a }); kit.add("paint", cyl(0.06, 0.06, 0.018, 14), { pos: [X, 0.255, q + 0.11], color: b }); kit.add("paint", sphere(0.016, 7, 5), { pos: [X, 0.275, q + 0.11], color: 0xd8242c }); if (i < 4) { kit.add("paint", sphere(0.036, 9, 6), { pos: [X + 0.085, 0.455, q + 0.06], color: b }); kit.add("paint", cyl(0.03, 0.024, 0.03, 9), { pos: [X + 0.085, 0.438, q + 0.06], color: 0xc89058 }); } }
  // striped awning with a scalloped edge
  for (let i = 0; i < 10; i++) { const X = x - 0.45 + i * 0.1, col = i % 2 ? CREAM : ROSE; kit.add("cloth", box(0.1, 0.014, 0.34), { pos: [X, 0.76, z + 0.15], rot: [0.42, 0, 0], color: col }); kit.add("cloth", cyl(0.05, 0.05, 0.012, 12), { pos: [X, 0.685, z + 0.305], rot: LIE, color: col }); }
  // the sign: three storeys of cake over the door, held by an iron arm
  const sx = -w * 0.32, sz = z + 0.34; kit.add("metal", box(0.02, 0.02, 0.44), { pos: [sx, 0.74, z + 0.2], color: IRON }); let y = 0.77; for (const [r, H, col] of [[0.15, 0.09, 0xf0a8b8], [0.11, 0.08, 0xfdf6ea], [0.07, 0.07, 0xf0a8b8]] as const) { kit.add("paint", cyl(r, r, H, 18), { pos: [sx, y + H / 2, sz], color: col }); for (let i = 0; i < 9; i++) { const a = i * Math.PI * 2 / 9; kit.add("paint", sphere(0.017, 6, 5), { pos: [sx + Math.cos(a) * r, y + H, sz + Math.sin(a) * r], color: 0xffffff }); } y += H; } kit.add("paint", sphere(0.036, 10, 7), { pos: [sx, y + 0.02, sz], color: 0xd8242c });
  // two round tables outside, one with a slice somebody has left standing
  for (const [tx, tz, k] of [[-W / 2 + 0.36, D / 2 - 0.32, 0], [W / 2 - 0.44, D / 2 - 0.34, 1]] as const) { kit.add("metal", cyl(0.012, 0.012, 0.24, 6), { pos: [tx, 0.12, tz], color: IRON }); kit.add("paint", cyl(0.15, 0.15, 0.018, 18), { pos: [tx, 0.25, tz], color: CREAM }); kit.add("paint", cyl(0.05, 0.05, 0.008, 12), { pos: [tx + 0.03, 0.263, tz], color: 0xffffff }); kit.add("paint", new THREE.CylinderGeometry(0.045, 0.045, 0.04, 8, 1, false, 0, 0.9), { pos: [tx + 0.01, 0.287, tz - 0.01], color: k ? 0x8a5434 : 0xf0d070 }); for (const s of [-1, 1]) { kit.add("wood", cyl(0.055, 0.055, 0.016, 10), { pos: [tx + s * 0.21, 0.15, tz], color: 0xb88a5c }); for (const a of [0.5, 2.6, 4.7]) kit.add("metal", cyl(0.006, 0.006, 0.15, 4), { pos: [tx + s * 0.21 + Math.cos(a) * 0.04, 0.075, tz + Math.sin(a) * 0.04], color: IRON }); } }
}
