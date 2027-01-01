// [Soap maker] 3D model: a limewashed house with a big walled-in kettle under a lean-to, racks with coloured bars, an ash barrel, herbs hung up to dry.
import * as THREE from "three";
import { box, cyl, sphere } from "./kit.ts";
import { boxFaces, chimney, doorway, gableRoof, windowAt } from "./parts.ts";
import type { BCtx } from "./kinds.ts";
import { BRICK, CREAM, IRON, LIE, PLANK, POST, STONE, walls } from "./neuzeit.ts";

const BARS = [0xe8a8c0, 0xb8a0d8, 0xf0dca0, 0xa8d0b0, 0xf4f0e4];
export function seifensiederei(c: BCtx, W: number, D: number) {
  const { kit, snow } = c, w = W * 0.56, d = D * 0.52, h = 0.62, cx = -W / 2 + w / 2 + 0.12, cz = -D / 2 + d / 2 + 0.14, F = boxFaces(w, d, 0.1, cx, cz); kit.add("stone", box(w + 0.08, 0.16, d + 0.08), { pos: [cx, 0.08, cz], color: STONE }); kit.add("plaster", box(w, h, d), { pos: [cx, h / 2 + 0.1, cz], color: 0xe4ecf0 });
  gableRoof(kit, snow, { key: "roof", color: 0x6a7f94, length: w, span: d, eaveY: h + 0.1, pitch: 0.85, cx, cz, gableKey: "planks", gableColor: 0xc8b090, gableTimber: null, overhang: 0.14, thick: 0.05 }); doorway(kit, F.front, -0.22, { w: 0.24, h: 0.46, col: 0x8a5aa0, frame: CREAM }); windowAt(kit, F.front, 0.25, 0.28, walls(c, 0x8a5aa0, true)); windowAt(kit, F.left, 0, 0.28, walls(c, 0x8a5aa0));
  // the kettle under its lean-to, walled in, with a chimney behind
  const x = W / 2 - 0.46, z = -D / 2 + 0.56; kit.add("stone", cyl(0.3, 0.33, 0.34, 16), { pos: [x, 0.17, z], color: BRICK }); kit.add("metal", cyl(0.25, 0.2, 0.12, 18), { pos: [x, 0.38, z], color: 0xb06a3a }); kit.add("metal", new THREE.TorusGeometry(0.25, 0.016, 6, 22), { pos: [x, 0.44, z], rot: LIE, color: 0x8e5028 }); kit.add("paint", cyl(0.23, 0.23, 0.012, 18), { pos: [x, 0.43, z], color: 0xf2ead0 }); kit.add("paint", box(0.14, 0.12, 0.05), { pos: [x, 0.1, z + 0.31], color: 0x1c1410 }); kit.add("glow", sphere(0.045, 8, 6), { pos: [x, 0.08, z + 0.33], color: 0xff8a30 }); kit.add("wood", cyl(0.014, 0.014, 0.5, 6), { pos: [x + 0.08, 0.6, z], rot: [0, 0, -0.35], color: PLANK });
  for (const [a, b] of [[-0.38, 0.36], [0.38, 0.36], [0.38, -0.34]] as const) kit.add("wood", box(0.045, 0.84, 0.045), { pos: [x + a, 0.42, z + b], color: POST }); kit.add("planks", box(0.9, 0.035, 0.94), { pos: [x, 0.9, z + 0.02], rot: [0.16, 0, 0], color: 0x8a7458 }); chimney(kit, snow, x + 0.1, z - 0.36, 0, 1.3);
  for (let i = 0; i < 6; i++) { const u = [0.03, 0.045, 0.025, 0.035, 0.022, 0.028][i]!; kit.add("paint", sphere(u, 9, 7), { pos: [x - 0.14 + i * 0.055, 0.47 + (i * 5 % 4) * 0.05, z + ((i * 3) % 5 - 2) * 0.045], color: i % 2 ? 0xd8ecf8 : 0xf8f0fc }); }
  // racks with bars, an ash barrel, a tub, herbs under the eaves
  const rx = cx + 0.12, rz = cz + d / 2 + 0.44; for (const s of [-0.36, 0.36]) kit.add("wood", box(0.03, 0.46, 0.2), { pos: [rx + s, 0.23, rz], color: POST }); for (let k = 0; k < 3; k++) { const y = 0.08 + k * 0.165; kit.add("wood", box(0.76, 0.02, 0.2), { pos: [rx, y, rz], color: PLANK }); for (let i = 0; i < 6; i++) kit.add("paint", box(0.085, 0.05, 0.13), { pos: [rx - 0.28 + i * 0.112, y + 0.037, rz], rot: [0, (i * 7 % 5 - 2) * 0.05, 0], color: BARS[(i >> 1) + k & 3]! }); }
  const q = D / 2 - 0.34; kit.add("wood", cyl(0.14, 0.12, 0.28, 14), { pos: [W / 2 - 0.3, 0.14, q], color: 0x7a5a3c }); kit.add("paint", cyl(0.125, 0.125, 0.012, 14), { pos: [W / 2 - 0.3, 0.27, q], color: 0xa8a49c }); for (const y of [0.07, 0.21]) kit.add("metal", cyl(0.142, 0.138, 0.018, 14), { pos: [W / 2 - 0.3, y, q], color: IRON }); kit.add("wood", cyl(0.17, 0.14, 0.14, 16), { pos: [W / 2 - 0.68, 0.07, q + 0.04], color: 0x9a7a54 }); kit.add("paint", cyl(0.155, 0.155, 0.01, 16), { pos: [W / 2 - 0.68, 0.135, q + 0.04], color: 0xe8f2f6 });
  for (let i = 0; i < 5; i++) kit.add("paint", new THREE.ConeGeometry(0.032, 0.13, 7), { pos: [cx - w * 0.36 + i * w * 0.18, h - 0.02, cz + d / 2 + 0.07], color: [0x9a78c0, 0x7a9a5a, 0xc88aa8][i % 3]! });
}
