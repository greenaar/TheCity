// [Smaller download] Part of what only a grown town needs (stadt.ts): buildings from about 100 people on.
import { box, cyl } from "./kit.ts";
import { barrel, boxFaces, chimney, doorway, gableRoof, windowAt } from "./parts.ts";
import type { BCtx } from "./kinds.ts";
import { POST, STONE, style } from "./kueste.ts";

export function druckerei(c: BCtx, W: number, D: number) {
  const { kit, snow, rnd } = c, w = W * 0.66, d = D * 0.62, cx = -W / 2 + w / 2 + 0.12, cz = -D / 2 + d / 2 + 0.14, h = 0.94, WALL = 0xe6dcc2, INK = 0x2a2622;
  kit.add("stone", box(w + 0.06, 0.14, d + 0.06), { pos: [cx, 0.05, cz], color: STONE }); kit.add("plaster", box(w, h, d), { pos: [cx, h / 2 + 0.05, cz], color: WALL }); const F = boxFaces(w, d, 0.05, cx, cz);
  for (const f of [F.front, F.back]) { for (const s of [-1, 0.12, 1]) kit.add("timber", box(0.05, h, 0.02), { pos: [s * (w / 2 - 0.025), h / 2, 0.008], color: POST, matrix: f }); for (const y of [0.03, h - 0.03]) kit.add("timber", box(w, 0.05, 0.02), { pos: [0, y, 0.008], color: POST, matrix: f }); }
  doorway(kit, F.front, w * 0.31, { w: 0.25, h: 0.5, col: 0x4a5a3a, frame: POST, steps: 1 });
  // the big window with the press behind it
  kit.add("glassDark", box(w * 0.42, 0.42, 0.02), { pos: [-w * 0.2, 0.48, 0.01], color: 0x35404a, matrix: F.front }); for (let i = 0; i < 4; i++) kit.add("wood", box(0.014, 0.42, 0.02), { pos: [-w * 0.2 + (i - 1.5) * w * 0.14, 0.48, 0.02], color: 0xe8dcc0, matrix: F.front }); kit.add("wood", box(w * 0.42, 0.014, 0.02), { pos: [-w * 0.2, 0.48, 0.02], color: 0xe8dcc0, matrix: F.front }); kit.add("timber", box(w * 0.48, 0.04, 0.07), { pos: [-w * 0.2, 0.25, 0.03], color: POST, matrix: F.front });
  windowAt(kit, F.left, -0.24, 0.48, style(c, 0x4a5a3a)); windowAt(kit, F.left, 0.24, 0.48, style(c, 0x4a5a3a)); windowAt(kit, F.right, 0, 0.48, style(c, 0x4a5a3a));
  gableRoof(kit, snow, { key: "roof", color: 0x7a4a3a, length: w, span: d, eaveY: h + 0.05, pitch: 1.1, cx, cz, gableKey: "plaster", gableColor: WALL, gableTimber: { col: POST, frame: 0xe8dcc0, rnd: c.rnd, litChance: 0.6 }, overhang: 0.12, thick: 0.05 }); c.chimneys.push(chimney(kit, snow, cx - w * 0.3, cz - d * 0.16, h, 0.75, "brick", 0x9a5240));
  // sign: a block of type with the letter A
  kit.add("metal", box(0.012, 0.012, 0.26), { pos: [w * 0.1, 0.86, 0.13], color: 0x3a3430, matrix: F.front }); kit.add("paint", box(0.2, 0.22, 0.03), { pos: [w * 0.1, 0.72, 0.2], color: 0xf4ecd8, matrix: F.front }); for (const s of [-1, 1]) kit.add("paint", box(0.022, 0.16, 0.034), { pos: [w * 0.1 + s * 0.034, 0.72, 0.2], rot: [0, 0, s * 0.42], color: INK, matrix: F.front }); kit.add("paint", box(0.07, 0.02, 0.034), { pos: [w * 0.1, 0.7, 0.2], color: INK, matrix: F.front });
  // sheets drying on two lines
  const x0 = W / 2 - 0.3, z0 = -D / 2 + 0.22, z1 = D / 2 - 0.3; for (const q of [0, 0.2]) { for (const z of [z0, z1]) kit.add("wood", cyl(0.016, 0.02, 0.6, 6), { pos: [x0 + q, 0.3, z], color: POST }); kit.add("wood", cyl(0.005, 0.005, z1 - z0, 4), { pos: [x0 + q, 0.56, (z0 + z1) / 2], rot: [Math.PI / 2, 0, 0], color: 0xd8c8a0 }); for (let i = 0; i < 7; i++) { const z = z0 + 0.14 + i * ((z1 - z0 - 0.28) / 6), a = (rnd() - 0.5) * 0.3; kit.add("paint", box(0.008, 0.2, 0.14), { pos: [x0 + q, 0.455, z], rot: [0, 0, a], color: 0xf6f0de }); for (let k = 0; k < 3; k++) kit.add("paint", box(0.012, 0.012, 0.1), { pos: [x0 + q + Math.sin(a) * (0.04 - k * 0.05), 0.5 - k * 0.045, z], rot: [0, 0, a], color: INK }); } }
  for (let i = 0; i < 3; i++) kit.add("paint", box(0.26, 0.09, 0.2), { pos: [-W / 2 + 0.3 + (i === 2 ? 0.14 : i * 0.3), i === 2 ? 0.135 : 0.045, D / 2 - 0.22], rot: [0, i * 0.12, 0], color: 0xeee4c8 }); barrel(kit, 0.26, D / 2 - 0.24, 0, 0.65);
}
