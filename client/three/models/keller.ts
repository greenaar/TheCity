// [Cellars] [Post] [Museum] [Hot springs] 3D models of the press house, the vineyard, the post house, the museum and the bath house.
//   kelterei  half-timbered house over a stone cellar, sloping cellar doors, a screw press under a lean-to, barrels
//   weinberg  rows of vines on stakes, a small stone hut, baskets
//   posthaus  yellow house with a horn sign, a stable with a horse, a milestone, a letter box
//   museum    pale stone, columns and a pediment, a dinosaur-sized old pot in front, banners
//   therme    low white bath house with round windows and a dome, steaming basin, towels on a line
// Local frame as in kinds.ts: origin = footprint centre on the ground, front (+Z) faces the door, footprint W × D.
import * as THREE from "three";
import { box, cyl, lathe, sphere, type Kit } from "./kit.ts";
import { barrel, bench, boxFaces, chimney, crate, doorway, fence, gableRoof, lantern, windowAt, type WallStyle } from "./parts.ts";
import type { BCtx } from "./kinds.ts";

const dome = (r: number) => new THREE.SphereGeometry(r, 20, 9, 0, Math.PI * 2, 0, Math.PI / 2);
const POST = 0x5e3f26, PLANK = 0x9a7a54, STONE = 0xb0a896, GOLD = 0xd8a840;
const walls = (c: BCtx, shutter: number, frame = 0xf0e6d0): WallStyle => ({ timber: false, timberCol: POST, frameCol: frame, shutterCol: shutter, flowerBoxes: true, litChance: 0.6, rnd: c.rnd });

export function kelterei(c: BCtx, W: number, D: number) {
  const { kit, snow, rnd } = c, w = W * 0.62, d = D * 0.6, h = 0.7, cx = -W / 2 + w / 2 + 0.1, cz = -D / 2 + d / 2 + 0.12, F = boxFaces(w, d, 0.18, cx, cz);
  kit.add("stone", box(w + 0.08, 0.2, d + 0.08), { pos: [cx, 0.1, cz], color: STONE }); kit.add("loam", box(w, h, d), { pos: [cx, h / 2 + 0.18, cz], color: 0xead9b4 });
  for (const s of [-1, 1]) for (const z of [-1, 1]) kit.add("timber", box(0.07, h, 0.07), { pos: [cx + s * w / 2, h / 2 + 0.18, cz + z * d / 2], color: POST }); for (const y of [0.2, h * 0.52, h + 0.14]) kit.add("timber", box(w + 0.02, 0.05, 0.03), { pos: [cx, y, cz + d / 2 + 0.005], color: POST }); for (const s of [-1, 1]) kit.add("timber", box(0.045, h * 0.62, 0.025), { pos: [cx + s * w * 0.36, h * 0.72, cz + d / 2 + 0.008], rot: [0, 0, s * 0.55], color: POST });
  gableRoof(kit, snow, { key: "roof", color: 0xa6523a, length: w, span: d, eaveY: h + 0.18, pitch: 1.05, cx, cz, gableKey: "planks", gableColor: PLANK }); c.chimneys.push(chimney(kit, snow, cx - w * 0.28, cz - d * 0.18, h, h + d * 0.62 + 0.36));
  const st = walls(c, 0x6a3a5a); windowAt(kit, F.front, 0.3, 0.42, st); windowAt(kit, F.left, 0, 0.42, st); doorway(kit, F.front, -0.18, { w: 0.24, h: 0.46, col: 0x6a3a5a, frame: POST, steps: 2 }); lantern(kit, F.front, 0.04, 0.5);
  // the slanting doors down to the cellar
  const kx = cx + w * 0.28, kz = cz + d / 2 + 0.2; kit.add("stone", box(0.4, 0.16, 0.34), { pos: [kx, 0.05, kz], color: STONE }); for (const s of [-1, 1]) { kit.add("planks", box(0.17, 0.025, 0.36), { pos: [kx + s * 0.09, 0.17, kz + 0.02], rot: [0.32, 0, 0], color: 0x7a5a3a }); kit.add("metal", cyl(0.02, 0.02, 0.012, 10), { pos: [kx + s * 0.03, 0.19, kz + 0.05], rot: [0.32, 0, 0], color: 0x3a3a3a }); }
  // screw press under a lean-to
  const px = W / 2 - 0.36, pz = -D / 2 + 0.5; for (const [x, z] of [[-0.3, -0.3], [0.26, -0.3], [-0.3, 0.34], [0.26, 0.34]] as const) kit.add("wood", cyl(0.025, 0.03, 0.72, 7), { pos: [px + x, 0.36, pz + z], color: POST }); kit.add("shingle", box(0.74, 0.04, 0.88), { pos: [px, 0.76, pz], rot: [0, 0, -0.16], color: 0x8a6a4a }); snow.add("snow", box(0.74, 0.03, 0.88), { pos: [px, 0.795, pz], rot: [0, 0, -0.16], color: 0xffffff });
  kit.add("wood", box(0.42, 0.06, 0.42), { pos: [px, 0.1, pz], color: PLANK }); for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; kit.add("wood", box(0.03, 0.2, 0.016), { pos: [px + Math.sin(a) * 0.14, 0.23, pz + Math.cos(a) * 0.14], rot: [0, a, 0], color: 0xa8845a }); } kit.add("wood", cyl(0.12, 0.12, 0.03, 14), { pos: [px, 0.32, pz], color: POST }); kit.add("metal", cyl(0.022, 0.022, 0.36, 8), { pos: [px, 0.47, pz], color: 0x6a6a6a }); kit.add("wood", box(0.46, 0.035, 0.035), { pos: [px, 0.58, pz], rot: [0, 0.5, 0], color: PLANK }); for (const s of [-1, 1]) kit.add("wood", box(0.05, 0.54, 0.05), { pos: [px + s * 0.19, 0.33, pz], color: POST });
  // barrels, a crate of fruit
  for (const [x, z, s] of [[W / 2 - 0.2, D / 2 - 0.2, 1], [W / 2 - 0.44, D / 2 - 0.16, 1], [W / 2 - 0.3, D / 2 - 0.42, 1.15]] as const) barrel(kit, x, z, 0, s); crate(kit, -W / 2 + 0.24, 0, D / 2 - 0.22, 0.16, 0.3); for (let i = 0; i < 7; i++) kit.add("paint", sphere(0.026, 6, 5), { pos: [-W / 2 + 0.19 + rnd() * 0.1, 0.17, D / 2 - 0.27 + rnd() * 0.1], color: i % 3 ? 0xc8382c : 0x8a9a3a });
}

export function weinberg(c: BCtx, W: number, D: number) {
  const { kit, snow, rnd } = c; kit.add("loam", box(W - 0.2, 0.014, D - 0.2), { pos: [0, 0.007, 0], color: 0x9a8258 });
  for (let r = 0; r < 6; r++) {
    const z = -D / 2 + 0.34 + r * ((D - 0.8) / 5), x0 = r < 2 ? -W / 2 + 1.05 : -W / 2 + 0.25, x1 = W / 2 - 0.25, n = Math.round((x1 - x0) / 0.3);
    for (const y of [0.18, 0.3]) kit.add("metal", box(x1 - x0, 0.006, 0.006), { pos: [(x0 + x1) / 2, y, z], color: 0x8a8a80 });
    for (let i = 0; i <= n; i++) { const x = x0 + (i / n) * (x1 - x0); if (i % 3 === 0) kit.add("wood", cyl(0.012, 0.014, 0.42, 5), { pos: [x, 0.21, z], color: 0xa88a60 }); kit.add("wood", cyl(0.012, 0.018, 0.16, 5), { pos: [x + 0.05, 0.08, z], rot: [0, 0, (rnd() - 0.5) * 0.5], color: 0x5a4028 }); kit.add("foliage", sphere(0.085 + rnd() * 0.03, 6, 5).scale(1.25, 1, 0.6), { pos: [x + 0.05, 0.24 + rnd() * 0.05, z], rot: [0, rnd() * 3, 0], color: [0x6f9a3e, 0x7fa648, 0x5f8a38][i % 3]! }); if (rnd() < 0.55) kit.add("paint", sphere(0.026, 6, 5).scale(1, 1.5, 1), { pos: [x + 0.03 + rnd() * 0.06, 0.17, z + 0.05], color: rnd() < 0.7 ? 0x5a2a6a : 0xb8c060 }); }
  }
  const hx = -W / 2 + 0.52, hz = -D / 2 + 0.5; kit.add("stone", box(0.52, 0.42, 0.5), { pos: [hx, 0.21, hz], color: 0xc0b69e }); gableRoof(kit, snow, { key: "roof", color: 0xa6523a, length: 0.52, span: 0.5, eaveY: 0.42, pitch: 0.9, cx: hx, cz: hz, gableKey: "stone", gableColor: 0xc0b69e, overhang: 0.07, gableOverhang: 0.05, thick: 0.04 }); doorway(kit, boxFaces(0.52, 0.5, 0, hx, hz).front, 0, { w: 0.18, h: 0.32, col: 0x5a7a4a, frame: POST });
  for (const [x, z] of [[-W / 2 + 0.95, -D / 2 + 0.95], [0.1, D / 2 - 0.2]] as const) { kit.add("wood", cyl(0.09, 0.065, 0.12, 10), { pos: [x, 0.06, z], color: 0xb08850 }); for (let i = 0; i < 8; i++) kit.add("paint", sphere(0.026, 6, 5), { pos: [x + Math.cos(i * 0.8) * 0.045, 0.125 + (i % 2) * 0.015, z + Math.sin(i * 0.8) * 0.045], color: 0x5a2a6a }); }
}

function horse(kit: Kit, x: number, z: number, col: number) { // standing, facing +X
  kit.add("paint", sphere(0.12, 10, 8).scale(1.7, 0.95, 0.8), { pos: [x, 0.33, z], color: col }); for (const [a, b] of [[-0.13, -0.05], [-0.13, 0.05], [0.13, -0.05], [0.13, 0.05]] as const) kit.add("paint", cyl(0.022, 0.018, 0.26, 6), { pos: [x + a, 0.13, z + b], color: col }); kit.add("paint", cyl(0.045, 0.07, 0.22, 8), { pos: [x + 0.2, 0.46, z], rot: [0, 0, -0.6], color: col }); kit.add("paint", box(0.17, 0.075, 0.07), { pos: [x + 0.31, 0.545, z], rot: [0, 0, -0.35], color: col }); kit.add("paint", box(0.14, 0.05, 0.02), { pos: [x + 0.17, 0.52, z], rot: [0, 0, 0.95], color: 0x2a1c14 }); kit.add("paint", box(0.03, 0.2, 0.035), { pos: [x - 0.21, 0.3, z], rot: [0, 0, -0.2], color: 0x2a1c14 }); kit.add("cloth", box(0.14, 0.03, 0.2), { pos: [x - 0.01, 0.445, z], color: 0xe0b030 });
}
export function posthaus(c: BCtx, W: number, D: number) {
  const { kit, snow } = c, w = W * 0.56, d = D * 0.62, h = 0.92, cx = -W / 2 + w / 2 + 0.1, cz = -D / 2 + d / 2 + 0.12, F = boxFaces(w, d, 0.08, cx, cz), Y = 0xe8c46a;
  kit.add("stone", box(w + 0.06, 0.12, d + 0.06), { pos: [cx, 0.05, cz], color: STONE }); kit.add("plaster", box(w, h, d), { pos: [cx, h / 2 + 0.08, cz], color: Y }); kit.add("paint", box(w + 0.03, 0.04, d + 0.03), { pos: [cx, h * 0.55, cz], color: 0xf6ecd0 });
  gableRoof(kit, snow, { key: "slate", color: 0x4f5a68, length: w, span: d, eaveY: h + 0.08, pitch: 0.95, cx, cz, gableKey: "plaster", gableColor: Y }); c.chimneys.push(chimney(kit, snow, cx + w * 0.3, cz - d * 0.2, h, h + d * 0.56 + 0.34));
  const st = walls(c, 0x2f4a6a); doorway(kit, F.front, -0.2, { w: 0.24, h: 0.44, col: 0x2f4a6a, frame: 0xf6ecd0, steps: 1 }); windowAt(kit, F.front, 0.26, 0.3, st); for (const x of [-0.24, 0.24]) windowAt(kit, F.front, x, 0.72, st); windowAt(kit, F.left, 0, 0.3, st); windowAt(kit, F.left, 0, 0.72, st);
  // the sign: a golden post horn
  const sx = cx + 0.02, sz = cz + d / 2 + 0.16, sy = 0.62; kit.add("metal", box(0.012, 0.012, 0.3), { pos: [sx, sy + 0.1, sz - 0.02], color: 0x2a2a2a }); kit.add("gold", new THREE.TorusGeometry(0.058, 0.014, 8, 18), { pos: [sx, sy, sz + 0.04], rot: [0, Math.PI / 2, 0], color: GOLD }); kit.add("gold", cyl(0.036, 0.01, 0.09, 10), { pos: [sx, sy - 0.04, sz - 0.05], rot: [1.9, 0, 0], color: GOLD });
  // letter box, bench, milestone
  kit.add("paint", box(0.12, 0.15, 0.09), { pos: [cx + w / 2 - 0.1, 0.3, cz + d / 2 + 0.06], color: 0x2f4a6a }); kit.add("gold", box(0.08, 0.012, 0.01), { pos: [cx + w / 2 - 0.1, 0.34, cz + d / 2 + 0.108], color: GOLD }); bench(kit, cx - w * 0.1, D / 2 - 0.16, 0, 0.42); kit.add("stone", lathe([[0.001, 0.26], [0.05, 0.23], [0.065, 0.15], [0.07, 0], [0.001, 0]], 10), { pos: [-W / 2 + 0.14, 0, D / 2 - 0.16], color: 0xd0c8b8 });
  // stable with a saddled horse
  const x = W / 2 - 0.38, z = -D / 2 + 0.52; kit.add("planks", box(0.66, 0.6, 0.05), { pos: [x, 0.3, z - 0.36], color: PLANK }); for (const s of [-1, 1]) for (const q of [-1, 1]) kit.add("wood", box(0.05, 0.62, 0.05), { pos: [x + s * 0.31, 0.31, z + q * 0.36], color: POST }); kit.add("shingle", box(0.8, 0.04, 0.92), { pos: [x, 0.68, z + 0.02], rot: [0.16, 0, 0], color: 0x7a5a42 }); snow.add("snow", box(0.8, 0.03, 0.92), { pos: [x, 0.715, z + 0.02], rot: [0.16, 0, 0], color: 0xffffff }); horse(kit, x - 0.05, z + 0.04, 0x8a5a34); kit.add("wood", box(0.5, 0.09, 0.12), { pos: [x, 0.2, z - 0.24], color: PLANK }); kit.add("cloth", box(0.46, 0.05, 0.09), { pos: [x, 0.26, z - 0.24], color: 0xd8b860 });
  fence(kit, W / 2 - 0.7, D / 2 - 0.12, W / 2 - 0.08, D / 2 - 0.12);
}

export function museum(c: BCtx, W: number, D: number) {
  const { kit, snow } = c, w = W * 0.8, d = D * 0.6, h = 0.86, cz = -D / 2 + d / 2 + 0.12, M = 0xe8e0cc, F = boxFaces(w, d, 0.14, 0, cz);
  kit.add("ashlar", box(w + 0.24, 0.07, d + 0.52), { pos: [0, 0.035, cz + 0.14], color: 0xcfc6b2 }); kit.add("ashlar", box(w + 0.12, 0.07, d + 0.36), { pos: [0, 0.105, cz + 0.12], color: 0xd8cfbc }); kit.add("ashlar", box(w, h, d), { pos: [0, h / 2 + 0.14, cz], color: M });
  gableRoof(kit, snow, { key: "slate", color: 0x5a7a78, length: d + 0.24, span: w, eaveY: h + 0.2, pitch: 0.42, cx: 0, cz: cz + 0.12, alongZ: true, gableKey: "ashlar", gableColor: M, overhang: 0.06, gableOverhang: 0.05 }); kit.add("ashlar", box(w + 0.04, 0.07, d + 0.28), { pos: [0, h + 0.17, cz + 0.12], color: 0xf4ecda });
  const fz = cz + d / 2 + 0.2; for (const x of [-0.42, -0.17, 0.17, 0.42]) { kit.add("ashlar", cyl(0.042, 0.05, h - 0.06, 12), { pos: [x * w * 1.08, h / 2 + 0.15, fz], color: 0xf4ecda }); for (const y of [0.17, h + 0.11]) kit.add("ashlar", box(0.13, 0.05, 0.13), { pos: [x * w * 1.08, y, fz], color: 0xf4ecda }); }
  doorway(kit, F.front, 0, { w: 0.3, h: 0.56, col: 0x5a3a2a, frame: 0xc8b890 }); const st = walls(c, 0x5a7a78, 0xc8b890); st.flowerBoxes = false; for (const f of [F.left, F.right]) windowAt(kit, f, 0, 0.44, st);
  kit.add("gold", cyl(0.075, 0.075, 0.02, 18), { pos: [0, h + 0.35, fz + 0.075], rot: [Math.PI / 2, 0, 0], color: GOLD }); // a coin in the pediment
  for (const s of [-1, 1]) { kit.add("cloth", box(0.13, 0.5, 0.012), { pos: [s * w * 0.31, 0.62, cz + d / 2 + 0.03], color: s < 0 ? 0x9a2f3a : 0x2f5a7a }); kit.add("gold", box(0.07, 0.07, 0.006), { pos: [s * w * 0.31, 0.68, cz + d / 2 + 0.04], rot: [0, 0, 0.785], color: GOLD }); }
  // in front: a very large old pot, a piece of a mosaic, a broken column
  kit.add("paint", lathe([[0.001, 0], [0.07, 0.005], [0.15, 0.12], [0.16, 0.2], [0.09, 0.31], [0.07, 0.35], [0.1, 0.38], [0.08, 0.375]], 16), { pos: [-W / 2 + 0.3, 0, D / 2 - 0.26], color: 0xb0633c }); kit.add("paint", lathe([[0.152, 0], [0.161, 0.03], [0.158, 0.05]], 16), { pos: [-W / 2 + 0.3, 0.16, D / 2 - 0.26], color: 0x2a1c18 });
  kit.add("ashlar", cyl(0.07, 0.08, 0.3, 12), { pos: [W / 2 - 0.26, 0.15, D / 2 - 0.24], color: 0xd8cfbc }); kit.add("ashlar", cyl(0.07, 0.07, 0.2, 12), { pos: [W / 2 - 0.5, 0.07, D / 2 - 0.16], rot: [Math.PI / 2, 0, 0.7], color: 0xd8cfbc });
}

export function therme(c: BCtx, W: number, D: number) {
  const { kit, snow } = c, w = W * 0.52, d = D * 0.62, h = 0.6, cx = -W / 2 + w / 2 + 0.12, cz = -D / 2 + d / 2 + 0.12, M = 0xf2ece0, F = boxFaces(w, d, 0.06, cx, cz);
  kit.add("stone", box(w + 0.08, 0.1, d + 0.08), { pos: [cx, 0.04, cz], color: STONE }); kit.add("plaster", box(w, h, d), { pos: [cx, h / 2 + 0.06, cz], color: M }); kit.add("ashlar", box(w + 0.07, 0.06, d + 0.07), { pos: [cx, h + 0.09, cz], color: 0xd8c8a8 }); snow.add("snow", box(w, 0.03, d), { pos: [cx, h + 0.13, cz], color: 0xffffff });
  kit.add("plaster", cyl(0.36, 0.38, 0.12, 24), { pos: [cx - 0.1, h + 0.17, cz], color: M }); kit.add("slate", dome(0.36), { pos: [cx - 0.1, h + 0.23, cz], color: 0x3f8a8a }); kit.add("gold", sphere(0.04, 10, 8), { pos: [cx - 0.1, h + 0.61, cz], color: GOLD }); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; kit.add("glassLit", cyl(0.032, 0.032, 0.014, 10), { pos: [cx - 0.1 + Math.sin(a) * 0.372, h + 0.17, cz + Math.cos(a) * 0.372], rot: [Math.PI / 2, 0, -a], color: 0xffe0a0 }); }
  doorway(kit, F.front, -0.32, { w: 0.26, h: 0.42, col: 0x3f8a8a, frame: 0xd8c8a8, steps: 1 }); for (const x of [0.12, 0.44]) { kit.add("ashlar", cyl(0.12, 0.12, 0.03, 18), { pos: [x, 0.34, 0.004], rot: [Math.PI / 2, 0, 0], color: 0xd8c8a8, matrix: F.front }); kit.add("glassLit", cyl(0.088, 0.088, 0.03, 18), { pos: [x, 0.34, 0.014], rot: [Math.PI / 2, 0, 0], color: 0xffe0a0, matrix: F.front }); }
  kit.add("paint", box(w + 0.012, 0.05, 0.012), { pos: [cx, 0.13, cz + d / 2 + 0.004], color: 0x3f8a8a });
  // the stone basin
  const bx = W / 2 - 0.62, bz = -0.02; kit.add("ashlar", cyl(0.5, 0.54, 0.12, 28), { pos: [bx, 0.06, bz], color: 0xd8cfbc }); kit.add("water", cyl(0.43, 0.43, 0.02, 28), { pos: [bx, 0.118, bz], color: 0x63b8b8 }); kit.add("ashlar", cyl(0.05, 0.07, 0.3, 10), { pos: [bx, 0.2, bz], color: 0xe8e0cc }); kit.add("ashlar", cyl(0.14, 0.05, 0.05, 16), { pos: [bx, 0.36, bz], color: 0xe8e0cc }); kit.add("water", cyl(0.12, 0.12, 0.01, 16), { pos: [bx, 0.385, bz], color: 0x9adada });
  // towels on a line
  const z = D / 2 - 0.14; for (const s of [0.05, 0.95]) kit.add("wood", cyl(0.014, 0.018, 0.48, 6), { pos: [W / 2 - 0.1 - s, 0.24, z], color: POST }); kit.add("metal", box(0.9, 0.006, 0.006), { pos: [W / 2 - 0.6, 0.46, z], color: 0x8a8a80 }); for (let i = 0; i < 4; i++) kit.add("cloth", box(0.15, 0.2, 0.012), { pos: [W / 2 - 0.92 + i * 0.21, 0.355, z], color: [0xf4f0e8, 0xd86a5a, 0xf4f0e8, 0x4f9aa8][i]! }); bench(kit, cx + 0.3, D / 2 - 0.18, 0, 0.44);
}
