// [Smaller download] Part of what only a grown town needs (stadt.ts): buildings from about 100 people on.
import * as THREE from "three";
import { box, cyl, sphere } from "./kit.ts";
import { bench, boxFaces, doorway, gableRoof, windowAt } from "./parts.ts";
import type { BCtx } from "./kinds.ts";
import { BRICK, CREAM, GOLD, IRON, LIE, PLANK, RED, STONE, walls } from "./zuhause.ts";

export function sendehaus(c: BCtx, W: number, D: number) {
  const { kit, snow } = c, w = W * 0.62, d = D * 0.56, h = 0.86, cx = -W * 0.13, cz = -D / 2 + d / 2 + 0.16, z = cz + d / 2, F = boxFaces(w, d, 0.1, cx, cz); kit.add("stone", box(w + 0.08, 0.16, d + 0.08), { pos: [cx, 0.08, cz], color: STONE }); kit.add("brick", box(w, h, d), { pos: [cx, h / 2 + 0.1, cz], color: BRICK }); kit.add("ashlar", box(w + 0.05, 0.05, d + 0.05), { pos: [cx, h + 0.1, cz], color: CREAM });
  gableRoof(kit, snow, { key: "slate", color: 0x4f5a66, length: w, span: d, eaveY: h + 0.12, pitch: 0.7, cx, cz, gableKey: "brick", gableColor: BRICK, gableTimber: null, overhang: 0.1, thick: 0.045 }); doorway(kit, F.front, 0, { w: 0.25, h: 0.46, col: 0x3a6a5a, frame: CREAM }); for (const s of [-1, 1]) { windowAt(kit, F.front, s * w * 0.32, 0.36, walls(c, 0x3a6a5a)); windowAt(kit, s > 0 ? F.right : F.left, 0, 0.36, walls(c, 0x3a6a5a)); }
  // the horn over the door
  kit.add("gold", new THREE.CylinderGeometry(0.13, 0.03, 0.2, 18, 1, true), { pos: [cx, 0.72, z + 0.13], rot: LIE, color: GOLD }); kit.add("paint", cyl(0.028, 0.028, 0.04, 10), { pos: [cx, 0.72, z + 0.05], rot: LIE, color: 0x2a2624 });
  // the mast: three legs that lean together, rungs, a red lamp, stays
  const mx = W / 2 - 0.36, mz = -0.1, H = 3.1; kit.add("stone", cyl(0.3, 0.32, 0.08, 14), { pos: [mx, 0.04, mz], color: 0x908a7c }); for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5, X = Math.cos(a) * 0.2, Z = Math.sin(a) * 0.2, v = new THREE.Vector3(-X * 0.88, H, -Z * 0.88), L = v.length(), e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize())); kit.add("metal", cyl(0.014, 0.02, L, 6), { pos: [mx + X * 0.56, H / 2 + 0.06, mz + Z * 0.56], rot: [e.x, e.y, e.z], color: i ? 0xb03a30 : 0xc84a3c }); }
  for (let k = 0; k < 9; k++) { const y = 0.3 + k * 0.32, q = 0.2 * (1 - 0.88 * y / H); for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5 + 1.047, m = q * 0.5; kit.add("metal", box(0.012, 0.012, q * 1.73), { pos: [mx + Math.cos(a) * m, y + 0.06, mz + Math.sin(a) * m], rot: [0, -a, 0], color: k % 2 ? 0xf0ece4 : 0xb03a30 }); } }
  kit.add("glassLit", sphere(0.045, 9, 7), { pos: [mx, H + 0.1, mz], color: 0xff5a40 }); for (const y of [H - 0.25, H - 0.55]) kit.add("metal", box(0.5, 0.012, 0.012), { pos: [mx, y, mz], rot: [0, 0.4, 0], color: IRON });
  bench(kit, cx, D / 2 - 0.22, 0, 0.44); for (const s of [0, 1]) { kit.add("wood", box(0.16, 0.12, 0.12), { pos: [W / 2 - 0.28, 0.06 + s * 0.12, D / 2 - 0.3], rot: [0, s * 0.3, 0], color: s ? 0xb08a5a : PLANK }); }
}
export function garage(c: BCtx, W: number, D: number) {
  const { kit, snow } = c, w = W * 0.72, d = D * 0.66, h = 0.8, cx = -W * 0.08, cz = -D / 2 + d / 2 + 0.14, z = cz + d / 2, F = boxFaces(w, d, 0.08, cx, cz), GREEN = 0x3a6a5a, gx = cx - w * 0.14; kit.add("stone", box(w + 0.08, 0.1, d + 0.08), { pos: [cx, 0.05, cz], color: STONE }); kit.add("brick", box(w, h, d), { pos: [cx, h / 2 + 0.06, cz], color: 0xb07050 });
  gableRoof(kit, snow, { key: "slate", color: 0x5a5f68, length: w, span: d, eaveY: h + 0.06, pitch: 0.55, cx, cz, gableKey: "brick", gableColor: 0xb07050, gableTimber: null, overhang: 0.1, thick: 0.045 }); windowAt(kit, F.front, w * 0.36, 0.36, walls(c, GREEN)); windowAt(kit, F.right, 0, 0.36, walls(c, GREEN));
  // the gate stands open: a dark inside and two wings
  kit.add("wood", box(0.98, 0.62, 0.03), { pos: [gx, 0.37, z + 0.01], color: CREAM }); kit.add("paint", box(0.88, 0.56, 0.03), { pos: [gx, 0.34, z + 0.018], color: 0x1c1814 }); for (const s of [-1, 1]) { kit.add("planks", box(0.42, 0.55, 0.03), { pos: [gx + s * 0.58, 0.335, z + 0.17], rot: [0, s * -1.15, 0], color: GREEN }); } kit.add("paint", box(0.7, 0.13, 0.02), { pos: [gx, 0.77, z + 0.02], color: CREAM }); for (let i = 0; i < 9; i++) kit.add("paint", box(0.026 + (i * 5 % 3) * 0.01, 0.05, 0.01), { pos: [gx - 0.26 + i * 0.065, 0.77, z + 0.033], color: 0x2a2624 });
  // tyres, cans, a wheel on the wall, a barrel with a pump
  const tyre = (x: number, y: number, q: number, rot: [number, number, number]) => { kit.add("paint", new THREE.TorusGeometry(0.095, 0.03, 8, 20), { pos: [x, y, q], rot, color: 0x26262a }); }; for (let i = 0; i < 3; i++) tyre(W / 2 - 0.3, 0.035 + i * 0.062, D / 2 - 0.34, LIE); tyre(cx + w * 0.36, 0.68, z + 0.04, [0, 0, 0]);
  for (const [x, q, col] of [[0.36, -0.3, RED], [0.5, -0.2, 0x3a6ab0], [0.24, -0.18, RED]] as const) { kit.add("paint", box(0.1, 0.14, 0.06), { pos: [x, 0.07, D / 2 + q], rot: [0, x, 0], color: col }); kit.add("metal", cyl(0.014, 0.014, 0.03, 8), { pos: [x + 0.03, 0.15, D / 2 + q], color: IRON }); }
  kit.add("metal", cyl(0.12, 0.12, 0.34, 16), { pos: [W / 2 - 0.2, 0.17, 0], color: 0x4a6a8a }); for (const y of [0.06, 0.17, 0.28]) kit.add("metal", new THREE.TorusGeometry(0.12, 0.008, 5, 18), { pos: [W / 2 - 0.2, y, 0], rot: LIE, color: 0x3a5470 }); kit.add("metal", cyl(0.014, 0.014, 0.2, 7), { pos: [W / 2 - 0.2, 0.43, 0], color: IRON }); kit.add("metal", box(0.14, 0.02, 0.02), { pos: [W / 2 - 0.16, 0.53, 0], color: IRON });
}
