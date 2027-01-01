// [Smaller download] Part of what only a grown town needs (stadt.ts): buildings from about 100 people on.
import { box, cyl, lathe, type Kit } from "./kit.ts";
import { boxFaces, chimney, doorway, gableRoof, lantern, windowAt } from "./parts.ts";
import type { BCtx } from "./kinds.ts";
import { POST, walls } from "./kaffee.ts";

/** small round table with a board or cups, and stools */
function table(kit: Kit, x: number, z: number, kind: number) {
  kit.add("wood", cyl(0.13, 0.13, 0.018, 16), { pos: [x, 0.25, z], color: 0x8a5a36 }); kit.add("metal", cyl(0.012, 0.012, 0.24, 6), { pos: [x, 0.12, z], color: 0x3a3a3e }); kit.add("metal", cyl(0.07, 0.08, 0.012, 10), { pos: [x, 0.01, z], color: 0x3a3a3e });
  for (const s of [-1, 1]) { kit.add("wood", cyl(0.055, 0.055, 0.016, 10), { pos: [x + s * 0.21, 0.15, z + 0.02], color: 0xa8744a }); for (const q of [0, 2.1, 4.2]) kit.add("wood", cyl(0.008, 0.008, 0.15, 5), { pos: [x + s * 0.21 + Math.cos(q) * 0.035, 0.075, z + 0.02 + Math.sin(q) * 0.035], color: POST }); }
  kit.details(() => {
    if (kind) { kit.add("wood", box(0.13, 0.008, 0.13), { pos: [x, 0.263, z], color: 0xe8d8b0 }); for (let i = 0; i < 8; i++) kit.add("paint", box(0.03, 0.002, 0.03), { pos: [x - 0.048 + (i % 4) * 0.032, 0.268, z - 0.032 + Math.floor(i / 4) * 0.064 + (i % 2) * 0.032], color: 0x5a3a24 }); for (const [a, b, q] of [[-0.03, -0.045, 0], [0.035, 0.03, 0], [0.002, 0.048, 1], [0.045, -0.02, 0], [-0.045, 0.02, 1]] as const) kit.add("paint", cyl(0.006, 0.011, 0.028, 8), { pos: [x + a, 0.281, z + b], color: q ? 0xb8402c : 0x2c2a28 }); }
    else for (const s of [-1, 1]) { kit.add("paint", cyl(0.02, 0.014, 0.024, 10), { pos: [x + s * 0.06, 0.271, z + 0.02], color: 0xf6f2ea }); kit.add("paint", cyl(0.017, 0.017, 0.003, 10), { pos: [x + s * 0.06, 0.283, z + 0.02], color: 0x3a2014 }); }
  });
}
export function kaffeehaus(c: BCtx, W: number, D: number) {
  const { kit, snow } = c, w = W * 0.8, d = D * 0.52, h = 0.82, cz = -D / 2 + d / 2 + 0.1, F = boxFaces(w, d, 0.1, 0, cz), Z = cz + d / 2; kit.add("ashlar", box(w + 0.08, 0.12, d + 0.08), { pos: [0, 0.06, cz], color: 0xcfc6b4 }); kit.add("plaster", box(w, h, d), { pos: [0, h / 2 + 0.1, cz], color: 0xeadcc0 }); kit.add("ashlar", box(w + 0.08, 0.05, d + 0.08), { pos: [0, h + 0.1, cz], color: 0xf4ecd8 });
  gableRoof(kit, snow, { key: "slate", color: 0x5a6470, length: w, span: d, eaveY: h + 0.12, pitch: 0.85, cx: 0, cz, gableKey: "plaster", gableColor: 0xeadcc0 }); c.chimneys.push(chimney(kit, snow, w * 0.32, cz - 0.08, h, h + d * 0.5 + 0.36));
  doorway(kit, F.front, 0, { w: 0.26, h: 0.5, col: 0x5a3420, frame: 0xf4ecd8, steps: 1 }); for (const x of [-0.46, 0.46]) { kit.add("wood", box(0.4, 0.5, 0.02), { pos: [x, 0.36, 0.004], color: 0x5a3420, matrix: F.front }); for (const s of [-1, 1]) kit.add("glassLit", box(0.165, 0.43, 0.02), { pos: [x + s * 0.092, 0.36, 0.012], color: 0xffd890, matrix: F.front }); } windowAt(kit, F.left, 0, 0.42, walls(c, 0x7a3a2a)); windowAt(kit, F.right, 0, 0.42, walls(c, 0x7a3a2a));
  for (let i = 0; i < 11; i++) kit.add("cloth", box(w / 11, 0.014, 0.4), { pos: [-w / 2 + (i + 0.5) * w / 11, 0.76, Z + 0.17], rot: [0.32, 0, 0], color: i % 2 ? 0xf6f0e2 : 0x9a3a2c }); for (const s of [-1, 1]) kit.add("metal", cyl(0.008, 0.008, 0.68, 5), { pos: [s * w * 0.48, 0.34, Z + 0.34], color: 0x3a3a3e });
  // the sign: a big cup
  kit.add("metal", box(0.2, 0.012, 0.012), { pos: [w / 2 + 0.08, 0.86, Z + 0.02], color: 0x3a3a3e }); kit.add("paint", lathe([[0.001, 0], [0.045, 0.006], [0.075, 0.05], [0.082, 0.1], [0.07, 0.1]], 16), { pos: [w / 2 + 0.12, 0.72, Z + 0.02], color: 0xf6f2ea }); kit.add("paint", cyl(0.07, 0.07, 0.006, 14), { pos: [w / 2 + 0.12, 0.812, Z + 0.02], color: 0x3a2014 });
  table(kit, -0.56, D / 2 - 0.32, 1); table(kit, 0.02, D / 2 - 0.2, 0); table(kit, 0.58, D / 2 - 0.32, 1); lantern(kit, F.front, -0.2, 0.56);
}
