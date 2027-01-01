// [Smaller download] Part of what only a grown town needs (stadt.ts): buildings from about 100 people on.
import * as THREE from "three";
import { box, cyl, sphere } from "./kit.ts";
import type { BCtx } from "./kinds.ts";
import { GOLD, IRON, POST, STONE } from "./tiergarten.ts";

export function dynamo(c: BCtx, W: number, D: number) {
  const { kit } = c, x = W * 0.3, z = D / 2 - 0.3, CU = 0xc87a3c; kit.add("stone", box(0.6, 0.08, 0.36), { pos: [x, 0.04, z], color: STONE }); kit.add("metal", cyl(0.15, 0.15, 0.32, 20), { pos: [x, 0.24, z], rot: [0, 0, Math.PI / 2], color: 0x2f5a4a }); for (const s of [-0.12, -0.04, 0.04, 0.12]) kit.add("metal", new THREE.TorusGeometry(0.152, 0.018, 6, 20), { pos: [x + s, 0.24, z], rot: [0, Math.PI / 2, 0], color: CU });
  kit.add("metal", cyl(0.022, 0.022, 0.52, 8), { pos: [x, 0.24, z], rot: [0, 0, Math.PI / 2], color: 0xb0b0b4 }); kit.add("metal", cyl(0.1, 0.1, 0.03, 18), { pos: [x - 0.24, 0.24, z], rot: [0, 0, Math.PI / 2], color: IRON }); kit.add("gold", box(0.12, 0.07, 0.012), { pos: [x, 0.25, z + 0.156], color: GOLD });
  // a mast with four insulators, a lamp that shows that it works
  const m = W / 2 - 0.14, q = D / 2 - 0.16; kit.add("wood", cyl(0.026, 0.036, 1.7, 8), { pos: [m, 0.85, q], color: POST }); for (const y of [1.36, 1.56]) { kit.add("wood", box(0.4, 0.03, 0.03), { pos: [m - 0.08, y, q], color: POST }); for (const s of [-0.24, -0.08, 0.08]) kit.add("paint", cyl(0.012, 0.02, 0.05, 7), { pos: [m + s, y + 0.04, q], color: 0xf4f6f4 }); } kit.add("glassLit", sphere(0.06, 12, 8), { pos: [m - 0.1, 1.18, q], color: 0xfff4d0 }); kit.add("metal", cyl(0.02, 0.05, 0.05, 10), { pos: [m - 0.1, 1.255, q], color: IRON }); kit.add("metal", box(0.12, 0.014, 0.014), { pos: [m - 0.05, 1.28, q], color: IRON });
}
