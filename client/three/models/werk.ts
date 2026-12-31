// [Inventors] [Water works] 3D models of the inventors' workshop, the fish pond and the mill pond.
//   erfinderhaus  timbered workshop with a big north window, a crooked chimney, a wind wheel on the roof and a flying machine that never flew
//   fischteich    pond with a stone rim, reeds, a jetty and a net on poles
//   wachstube     [Watch room] squat stone house: lantern on a bracket, barred cell window, alarm bell, halberds in a rack, notice board, brazier
//   muehlteich    dammed pond with a plank weir and a sluice wheel
// Local frame as in kinds.ts: origin = footprint centre on the ground, front (+Z) faces the door, footprint W × D.
import * as THREE from "three";
import { box, cyl, sphere } from "./kit.ts";
import { barrel, bench, boxFaces, chimney, doorway, gableRoof, windowAt, type WallStyle } from "./parts.ts";
import type { BCtx } from "./kinds.ts";

const POST = 0x5e3f26, PLANK = 0x9a7a54, BRASS = 0xc99a3e, STONE = 0xb0a896;

export function erfinderhaus(c: BCtx, W: number, D: number) {
  const { kit, snow } = c, w = W * 0.72, d = D * 0.6, h = 0.86, cx = -W * 0.07, cz = -D * 0.12, F = boxFaces(w, d, 0.08, cx, cz);
  kit.add("stone", box(w + 0.1, 0.1, d + 0.1), { pos: [cx, 0.05, cz], color: STONE }); kit.add("loam", box(w, h, d), { pos: [cx, h / 2 + 0.08, cz], color: 0xe4d3ac });
  for (const s of [-1, 1]) for (const z of [-1, 1]) kit.add("timber", box(0.07, h, 0.07), { pos: [cx + s * w / 2, h / 2 + 0.08, cz + z * d / 2], color: POST }); for (const z of [-1, 1]) kit.add("timber", box(w, 0.06, 0.05), { pos: [cx, h + 0.04, cz + z * d / 2], color: POST });
  gableRoof(kit, snow, { key: "shingle", color: 0x6f5a7a, length: w, span: d, eaveY: h + 0.08, pitch: 1.05, cx, cz, gableKey: "planks", gableColor: PLANK });
  // the tall window: many small panes, lit until late
  kit.add("glassLit", box(0.62, 0.56, 0.02), { pos: [0.24, 0.42, 0.012], color: 0xffd890, matrix: F.front }); for (let i = 0; i <= 4; i++) kit.add("timber", box(0.018, 0.58, 0.03), { pos: [0.24 - 0.31 + i * 0.155, 0.42, 0.018], color: POST, matrix: F.front }); for (let i = 0; i <= 3; i++) kit.add("timber", box(0.64, 0.018, 0.03), { pos: [0.24, 0.14 + i * 0.187, 0.018], color: POST, matrix: F.front });
  doorway(kit, F.front, -0.4, { w: 0.25, h: 0.5, col: 0x3f6a7a, frame: POST, steps: 1 }); const st: WallStyle = { timber: false, timberCol: POST, frameCol: 0xe8dcc0, shutterCol: 0x3f6a7a, flowerBoxes: false, litChance: 0.7, rnd: c.rnd }; for (const f of [F.left, F.right]) windowAt(kit, f, 0, 0.46, st); chimney(kit, snow, cx - w * 0.3, cz - d * 0.2, h, h + d * 0.62 + 0.28);
  // wind wheel on the ridge
  const ry = h + d * 0.52 + 0.1, rx = cx + w * 0.34; kit.add("metal", cyl(0.012, 0.016, 0.42, 6), { pos: [rx, ry + 0.18, cz], color: 0x4a4a4a }); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; kit.add("metal", box(0.06, 0.15, 0.008), { pos: [rx + Math.sin(a) * 0.1, ry + 0.4 + Math.cos(a) * 0.1, cz + 0.03], rot: [0, 0.5, -a], color: i % 2 ? BRASS : 0xb8c4c8 }); } kit.add("gold", sphere(0.025, 8, 6), { pos: [rx, ry + 0.4, cz + 0.04], color: BRASS });
  // the flying machine: two linen wings on a frame beside the house
  const x = W / 2 - 0.3, z = D / 2 - 0.36; kit.add("wood", box(0.05, 0.05, 0.56), { pos: [x, 0.24, z], color: POST }); for (const s of [-1, 1]) { kit.add("cloth", box(0.44, 0.012, 0.2), { pos: [x + s * 0.2, 0.33, z - 0.02], rot: [0, 0, s * 0.32], color: 0xf0e6cc }); for (let i = 0; i < 3; i++) kit.add("wood", box(0.44, 0.018, 0.012), { pos: [x + s * 0.2, 0.34, z - 0.1 + i * 0.09], rot: [0, 0, s * 0.32], color: PLANK }); } kit.add("cloth", box(0.18, 0.012, 0.1), { pos: [x, 0.28, z - 0.28], color: 0xc8503a }); for (const s of [-1, 1]) kit.add("wood", box(0.02, 0.24, 0.02), { pos: [x + s * 0.07, 0.12, z + 0.1], color: POST });
  // workbench with cog wheels
  const bx = -W / 2 + 0.5, bz = D / 2 - 0.24; kit.add("planks", box(0.5, 0.04, 0.22), { pos: [bx, 0.26, bz], color: PLANK }); for (const s of [-1, 1]) kit.add("wood", box(0.04, 0.24, 0.18), { pos: [bx + s * 0.2, 0.12, bz], color: POST }); for (const [i, r] of [[-0.13, 0.07], [0.03, 0.05], [0.15, 0.035]] as const) kit.add("metal", cyl(r, r, 0.02, 12), { pos: [bx + i, 0.29 + r * 0.6, bz], rot: [1.1, 0, 0], color: BRASS }); barrel(kit, -W / 2 + 0.16, 0.1, 0, 0.8);
}

function pond(c: BCtx, W: number, D: number, col: number) {
  const { kit, rnd } = c, rx = W / 2 - 0.22, rz = D / 2 - 0.22; kit.add("water", cyl(1, 1, 0.03, 28).scale(rx, 1, rz), { pos: [0, 0.045, 0], color: col }); kit.add("loam", cyl(1, 1.04, 0.05, 28).scale(rx + 0.12, 1, rz + 0.12), { pos: [0, 0.012, 0], color: 0x7a6a4c });
  for (let i = 0; i < 26; i++) { const a = (i / 26) * Math.PI * 2, s = 0.075 + rnd() * 0.05; kit.add("stone", sphere(s, 6, 5), { pos: [Math.cos(a) * (rx + 0.07), 0.035, Math.sin(a) * (rz + 0.07)], color: i % 3 ? STONE : 0x9a927f }); }
  for (let i = 0; i < 9; i++) { const a = 2.5 + rnd() * 1.6, k = 0.82 + rnd() * 0.12; kit.add("foliage", box(0.014, 0.26 + rnd() * 0.12, 0.014), { pos: [Math.cos(a) * rx * k, 0.17, -Math.abs(Math.sin(a)) * rz * k], rot: [rnd() * 0.2 - 0.1, 0, rnd() * 0.2 - 0.1], color: 0x6f8a42 }); }
}
export function fischteich(c: BCtx, W: number, D: number) {
  const { kit, rnd } = c; pond(c, W, D, 0x4f8fa8); kit.add("planks", box(0.26, 0.035, D * 0.5), { pos: [W * 0.18, 0.13, D * 0.24], color: PLANK }); for (const [x, z] of [[-1, 0.02], [1, 0.02], [-1, 0.4], [1, 0.4]] as const) kit.add("wood", cyl(0.018, 0.022, 0.2, 6), { pos: [W * 0.18 + x * 0.11, 0.09, z * D], color: POST });
  for (let i = 0; i < 6; i++) { const a = rnd() * 6.28, k = 0.2 + rnd() * 0.5; kit.add("paint", sphere(0.05, 8, 6).scale(1.7, 0.35, 0.6), { pos: [Math.cos(a) * W * 0.36 * k, 0.062, Math.sin(a) * D * 0.34 * k], rot: [0, rnd() * 6.28, 0], color: i % 2 ? 0xe08a3a : 0xd8c8a0 }); } for (let i = 0; i < 5; i++) kit.add("foliage", cyl(0.07, 0.07, 0.008, 10), { pos: [-W * 0.26 + rnd() * 0.4, 0.068, -D * 0.12 + rnd() * 0.3], color: 0x5f8a4a });
  for (const x of [-0.3, 0.3]) kit.add("wood", cyl(0.014, 0.018, 0.62, 6), { pos: [-W * 0.3 + x, 0.31, D / 2 - 0.1], color: POST }); kit.add("wood", box(0.64, 0.014, 0.014), { pos: [-W * 0.3, 0.58, D / 2 - 0.1], color: POST }); for (let i = 0; i < 7; i++) kit.add("cloth", box(0.006, 0.34, 0.006), { pos: [-W * 0.3 - 0.27 + i * 0.09, 0.41, D / 2 - 0.1], color: 0xd8ceb0 }); for (let i = 0; i < 4; i++) kit.add("cloth", box(0.56, 0.006, 0.006), { pos: [-W * 0.3, 0.28 + i * 0.09, D / 2 - 0.1], color: 0xd8ceb0 });
}
export function muehlteich(c: BCtx, W: number, D: number) {
  const { kit } = c; pond(c, W, D, 0x46808f); for (let i = 0; i < 6; i++) kit.add("planks", box(0.13, 0.3, 0.05), { pos: [-0.36 + i * 0.145, 0.15, D / 2 - 0.16], color: i % 2 ? PLANK : 0x8a6a48 }); for (const s of [-1, 1]) kit.add("timber", box(0.08, 0.56, 0.08), { pos: [s * 0.48, 0.28, D / 2 - 0.16], color: POST }); kit.add("timber", box(1.1, 0.07, 0.09), { pos: [0, 0.56, D / 2 - 0.16], color: POST });
  kit.add("wood", new THREE.TorusGeometry(0.11, 0.014, 6, 18), { pos: [0, 0.7, D / 2 - 0.1], color: 0x7a5a3a }); for (let i = 0; i < 3; i++) kit.add("wood", box(0.21, 0.014, 0.014), { pos: [0, 0.7, D / 2 - 0.1], rot: [0, 0, i * Math.PI / 3], color: 0x7a5a3a }); kit.add("water", box(0.5, 0.02, 0.18), { pos: [0, 0.03, D / 2 - 0.05], color: 0x8fc4d0 }); bench(kit, -W / 2 + 0.34, D / 2 - 0.12, 0, 0.42);
}

/** [Watch room] the night watch's house by the well */
export function wachstube(c: BCtx, W: number, D: number) {
  const { kit, snow } = c, w = W * 0.66, d = D * 0.56, h = 0.72, cx = -W * 0.06, cz = -D * 0.13, F = boxFaces(w, d, 0.06, cx, cz), BLUE = 0x2f4a6a, IRON = 0x33363b;
  kit.add("stone", box(w + 0.1, 0.1, d + 0.1), { pos: [cx, 0.04, cz], color: 0x9a927f }); kit.add("stone", box(w, h, d), { pos: [cx, h / 2 + 0.06, cz], color: 0xc4bba8 });
  for (const s of [-1, 1]) for (const z of [-1, 1]) for (let i = 0; i < 4; i++) kit.add("ashlar", box(i % 2 ? 0.15 : 0.1, 0.13, i % 2 ? 0.1 : 0.15), { pos: [cx + s * (w / 2 - 0.035), 0.16 + i * 0.17, cz + z * (d / 2 - 0.035)], color: 0xa89f8c });
  gableRoof(kit, snow, { key: "roof", color: 0x4f5a68, length: w, span: d, eaveY: h + 0.06, pitch: 1.05, cx, cz, gableKey: "stone", gableColor: 0xc4bba8, gableTimber: null, overhang: 0.12, thick: 0.05 });
  c.chimneys.push(chimney(kit, snow, cx - w * 0.3, cz - d * 0.12, h + 0.1, h + 0.72, "stone", 0x8f8676));
  doorway(kit, F.front, 0.22, { w: 0.26, h: 0.48, col: BLUE, frame: POST, steps: 1 }); const st: WallStyle = { timber: false, timberCol: POST, frameCol: 0xe8dcc0, shutterCol: BLUE, flowerBoxes: false, litChance: 1, rnd: c.rnd }; windowAt(kit, F.front, -0.27, 0.4, st);
  // the cells: two small barred windows on the side
  for (const x of [-0.24, 0.2]) { kit.add("glassDark", box(0.17, 0.14, 0.012), { pos: [x, 0.5, 0.004], matrix: F.right }); kit.add("ashlar", box(0.23, 0.035, 0.05), { pos: [x, 0.41, 0.015], color: 0xd2c9b5, matrix: F.right }); for (let i = -1; i <= 1; i++) kit.add("metal", box(0.014, 0.17, 0.02), { pos: [x + i * 0.05, 0.5, 0.02], color: IRON, matrix: F.right }); }
  windowAt(kit, F.left, 0, 0.42, st);
  // a big lantern on a bracket and the alarm bell under its own little roof
  kit.add("metal", box(0.02, 0.02, 0.26), { pos: [-0.02, 0.69, 0.13], color: IRON, matrix: F.front }); kit.add("glassLit", box(0.09, 0.13, 0.09), { pos: [-0.02, 0.58, 0.24], color: 0xffd070, matrix: F.front }); for (const y of [0.5, 0.66]) kit.add("metal", box(0.12, 0.016, 0.12), { pos: [-0.02, y, 0.24], color: IRON, matrix: F.front });
  const ry = h + 0.06 + d * 0.525, bx = cx + w * 0.3; for (const s of [-1, 1]) kit.add("wood", box(0.03, 0.34, 0.03), { pos: [bx + s * 0.1, ry + 0.1, cz], color: POST }); kit.add("planks", box(0.32, 0.025, 0.22), { pos: [bx, ry + 0.28, cz], color: 0x4f5a68 }); kit.add("metal", cyl(0.03, 0.07, 0.11, 10), { pos: [bx, ry + 0.17, cz], color: BRASS }); kit.add("metal", sphere(0.018, 6, 5), { pos: [bx, ry + 0.105, cz], color: IRON });
  // halberds in a rack, a round shield, the notice board, a brazier, a bench
  const x = W / 2 - 0.24, z = -D * 0.06; for (const s of [-1, 1]) kit.add("wood", box(0.035, 0.36, 0.035), { pos: [x, 0.18, z + s * 0.22], color: POST }); kit.add("wood", box(0.035, 0.03, 0.5), { pos: [x, 0.33, z], color: POST });
  for (let i = 0; i < 3; i++) { const q = z - 0.14 + i * 0.14; kit.add("wood", cyl(0.011, 0.011, 0.82, 6), { pos: [x + 0.05, 0.41, q], rot: [0, 0, 0.09], color: PLANK }); kit.add("metal", box(0.012, 0.12, 0.075), { pos: [x + 0.012, 0.76, q + 0.02], color: 0x9aa2aa }); kit.add("metal", cyl(0.001, 0.016, 0.1, 5), { pos: [x + 0.008, 0.87, q], color: 0x9aa2aa }); }
  const px = -W / 2 + 0.3, pz = D / 2 - 0.34; for (const s of [-1, 1]) kit.add("wood", box(0.035, 0.5, 0.035), { pos: [px + s * 0.19, 0.25, pz], color: POST }); kit.add("planks", box(0.42, 0.24, 0.025), { pos: [px, 0.37, pz], color: PLANK }); kit.add("planks", box(0.48, 0.025, 0.1), { pos: [px, 0.51, pz], color: 0x4f5a68 }); for (const [dx, dy, col] of [[-0.11, 0.38, 0xf0e6cc], [0.02, 0.35, 0xe8d8b0], [0.12, 0.4, 0xf4ecd8]] as const) kit.add("paint", box(0.08, 0.11, 0.006), { pos: [px + dx, dy, pz + 0.017], color: col });
  const fx = W * 0.27, fz = D / 2 - 0.24; for (let i = 0; i < 3; i++) kit.add("metal", cyl(0.01, 0.01, 0.24, 5), { pos: [fx + Math.cos(i * 2.09) * 0.07, 0.12, fz + Math.sin(i * 2.09) * 0.07], color: IRON }); kit.add("metal", cyl(0.11, 0.07, 0.09, 10), { pos: [fx, 0.26, fz], color: IRON }); for (let i = 0; i < 6; i++) kit.add("paint", sphere(0.034, 6, 4).scale(1, 0.7, 1), { pos: [fx + Math.cos(i * 1.05) * 0.055 * (i % 2 ? 1 : 0.5), 0.315, fz + Math.sin(i * 1.05) * 0.055 * (i % 2 ? 1 : 0.5)], color: i % 3 ? 0xe8702a : 0x3a302c });
  bench(kit, cx - 0.24, cz + d / 2 + 0.1, 0, 0.36); barrel(kit, cx - w / 2 - 0.1, cz + 0.1, 0, 0.95);
}
