// [Smaller download] Part of what only a grown town needs (stadt.ts): buildings from about 100 people on.
import * as THREE from "three";
import { box, cyl, sphere } from "./kit.ts";
import { barrel, boxFaces, chimney, crate, doorway, gableRoof, lantern } from "./parts.ts";
import type { BCtx } from "./kinds.ts";
import { GOLD, STONE, arch } from "./akademie.ts";

export function maschinenhaus(c: BCtx, W: number, D: number) {
  const { kit, snow } = c, w = W * 0.66, d = D * 0.6, h = 1.12, cx = -W / 2 + w / 2 + 0.14, cz = -D / 2 + d / 2 + 0.12, Z = cz + d / 2, F = boxFaces(w, d, 0.1, cx, cz); kit.add("stone", box(w + 0.1, 0.2, d + 0.1), { pos: [cx, 0.1, cz], color: 0x9a9284 }); kit.add("brick", box(w, h, d), { pos: [cx, h / 2 + 0.1, cz], color: 0xa8543c }); for (const y of [0.24, h + 0.06]) kit.add("ashlar", box(w + 0.05, 0.05, d + 0.05), { pos: [cx, y, cz], color: 0xe0d4bc }); gableRoof(kit, snow, { key: "slate", color: 0x4a5058, length: w, span: d, eaveY: h + 0.12, pitch: 0.7, cx, cz, gableKey: "brick", gableColor: 0xa8543c });
  for (const x of [-0.36, 0.36]) arch(kit, cx + x * w, 0.34, Z, 0.24, 0.46, 0xe0d4bc); doorway(kit, F.front, 0, { w: 0.34, h: 0.56, col: 0x2f4a3a, frame: 0xe0d4bc, steps: 1 }); kit.add("ashlar", cyl(0.12, 0.12, 0.02, 20), { pos: [0, 0.86, 0.008], rot: [Math.PI / 2, 0, 0], color: 0xe0d4bc, matrix: F.front }); kit.add("gold", cyl(0.09, 0.09, 0.026, 10), { pos: [0, 0.86, 0.01], rot: [Math.PI / 2, 0, 0], color: GOLD, matrix: F.front }); kit.add("paint", cyl(0.04, 0.04, 0.03, 12), { pos: [0, 0.86, 0.01], rot: [Math.PI / 2, 0, 0], color: 0x6a2f22, matrix: F.front });
  // the high chimney
  const hx = W / 2 - 0.34, hz = -D / 2 + 0.36; kit.add("ashlar", box(0.42, 0.34, 0.42), { pos: [hx, 0.17, hz], color: 0xb0a490 }); kit.add("brick", cyl(0.105, 0.165, 2.1, 18), { pos: [hx, 1.38, hz], color: 0x9a4c38 }); for (const y of [2.2, 2.42]) kit.add("brick", cyl(0.13, 0.12, 0.06, 18), { pos: [hx, y, hz], color: 0x7a3a2c }); c.chimneys.push(new THREE.Vector3(hx, 2.52, hz));
  // boiler and flywheel beside the hall
  const bx = W / 2 - 0.42, bz = 0.16; kit.add("metal", cyl(0.17, 0.17, 0.6, 20), { pos: [bx, 0.3, bz], rot: [Math.PI / 2, 0, 0], color: 0x4a5a52 }); for (const z of [-0.2, 0, 0.2]) kit.add("metal", cyl(0.176, 0.176, 0.025, 20), { pos: [bx, 0.3, bz + z], rot: [Math.PI / 2, 0, 0], color: 0xb8863c }); for (const z of [-0.2, 0.2]) kit.add("stone", box(0.3, 0.16, 0.08), { pos: [bx, 0.08, bz + z], color: STONE }); kit.add("metal", cyl(0.03, 0.03, 0.18, 10), { pos: [bx, 0.54, bz + 0.1], color: 0xb8863c }); kit.add("glow", cyl(0.06, 0.06, 0.012, 14), { pos: [bx, 0.26, bz + 0.302], rot: [Math.PI / 2, 0, 0], color: 0xff8a30 });
  barrel(kit, -W / 2 + 0.24, D / 2 - 0.2, 0, 1); kit.add("paint", cyl(0.02, 0.24, 0.17, 10), { pos: [W * 0.06, 0.085, D / 2 - 0.26], color: 0x26241f }); kit.add("paint", sphere(0.05, 6, 5), { pos: [W * 0.06 + 0.2, 0.03, D / 2 - 0.18], color: 0x2e2b26 }); crate(kit, -W * 0.18, 0, D / 2 - 0.22, 0.18, 0.2); lantern(kit, F.front, -0.27, 0.6);
}
