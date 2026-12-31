// [Great works] [School of thought] [Medicine] 3D models of the cathedral, the university and the herb garden.
//   dom             nave with buttresses and tall windows, two towers with spires, a rose window, transept and a round apse
//   hochschule      long hall with tall windows and a round observatory with a dome and a telescope
//   kraeutergarten  low wall, raised beds round a sundial, a pergola and a drying shed with bunches of herbs
// Local frame as in kinds.ts: origin = footprint centre on the ground, front (+Z) faces the door, footprint W × D.
import * as THREE from "three";
import { box, cyl, sphere } from "./kit.ts";
import { barrel, bench, boxFaces, chimney, doorway, gableRoof, windowAt, type WallStyle } from "./parts.ts";
import type { BCtx } from "./kinds.ts";

const LIGHT = 0xd9d0bc, STONE = 0xb8ae9c, SLATE = 0x4f5b66, GOLD = 0xe0b040, POST = 0x5e3f26;
const style = (c: BCtx, shutter: number | null): WallStyle => ({ timber: false, timberCol: POST, frameCol: 0xe8dcc0, shutterCol: shutter, flowerBoxes: false, litChance: 0.6, rnd: c.rnd });

/** a tall pointed window: glass, tracery and a pointed head */
function lancet(c: BCtx, F: THREE.Matrix4, x: number, y: number, w: number, h: number, z = 0) {
  const { kit } = c; kit.add("stone", box(w + 0.07, h + 0.05, 0.03), { pos: [x, y, z + 0.004], color: 0xeae2d0, matrix: F }); kit.add("stone", box((w + 0.07) * 0.72, (w + 0.07) * 0.72, 0.03), { pos: [x, y + h / 2, z + 0.004], rot: [0, 0, Math.PI / 4], color: 0xeae2d0, matrix: F });
  kit.add("glassLit", box(w, h, 0.02), { pos: [x, y, z + 0.016], color: 0x7fb0d8, matrix: F }); kit.add("glassLit", box(w * 0.71, w * 0.71, 0.02), { pos: [x, y + h / 2, z + 0.016], rot: [0, 0, Math.PI / 4], color: 0xd88a6a, matrix: F }); kit.add("stone", box(0.018, h, 0.012), { pos: [x, y, z + 0.032], color: 0xeae2d0, matrix: F });
}

export function dom(c: BCtx, W: number, D: number) {
  const { kit, snow } = c, nw = 1.35, nd = D * 0.74, cz = -0.12, h = 1.9, front = cz + nd / 2;
  kit.add("stone", box(W * 0.9, 0.1, D * 0.94), { pos: [0, 0.05, 0], color: STONE });
  // nave with lower aisles, buttresses between the windows
  kit.add("ashlar", box(nw, h, nd), { pos: [0, h / 2 + 0.08, cz], color: LIGHT }); const N = boxFaces(nw, nd, 0.08, 0, cz);
  gableRoof(kit, snow, { key: "slate", color: SLATE, length: nd, span: nw, eaveY: h + 0.08, pitch: 1.35, alongZ: true, cz, gableKey: "ashlar", gableColor: LIGHT, gableTimber: null, overhang: 0.06, gableOverhang: 0.04, thick: 0.05 });
  for (const s of [-1, 1]) {
    const ax = s * (nw / 2 + 0.24); kit.add("ashlar", box(0.48, 0.95, nd - 0.1), { pos: [ax, 0.55, cz], color: LIGHT }); kit.add("slate", box(0.6, 0.05, nd), { pos: [ax, 1.13, cz], rot: [0, 0, -s * 0.5], color: SLATE });
    const A = boxFaces(nw + 0.96, nd - 0.1, 0.08, 0, cz), side = s > 0 ? A.right : A.left, up = s > 0 ? N.right : N.left;
    for (let i = 0; i < 5; i++) { const x = (i - 2) * nd * 0.18; lancet(c, side, x, 0.48, 0.13, 0.4); lancet(c, up, x, 1.48, 0.13, 0.4); if (i < 4) { const z = cz + (i - 1.5) * nd * 0.18; kit.add("stone", box(0.16, 1.05, 0.09), { pos: [s * (nw / 2 + 0.55), 0.55, z], color: 0xcfc5b0 }); kit.add("stone", box(0.62, 0.07, 0.07), { pos: [s * (nw / 2 + 0.28), 1.42, z], rot: [0, 0, -s * 0.75], color: 0xcfc5b0 }); kit.add("stone", new THREE.ConeGeometry(0.07, 0.24, 4), { pos: [s * (nw / 2 + 0.55), 1.2, z], color: 0xeae2d0 }); } }
  }
  // transept and a round apse with its own roof
  kit.add("ashlar", box(nw + 1.5, h - 0.1, 0.8), { pos: [0, h / 2 + 0.04, cz - nd * 0.2], color: LIGHT }); gableRoof(kit, snow, { key: "slate", color: SLATE, length: nw + 1.5, span: 0.8, eaveY: h, pitch: 1.5, cz: cz - nd * 0.2, gableKey: "ashlar", gableColor: LIGHT, gableTimber: null, overhang: 0.05, gableOverhang: 0.04, thick: 0.05 });
  const Q = boxFaces(nw + 1.5, 0.8, 0.08, 0, cz - nd * 0.2); for (const f of [Q.left, Q.right]) lancet(c, f, 0, 1.05, 0.24, 0.8);
  kit.add("ashlar", cyl(0.6, 0.6, 1.45, 20), { pos: [0, 0.8, cz - nd / 2], color: LIGHT }); kit.add("slate", new THREE.ConeGeometry(0.68, 0.6, 20), { pos: [0, 1.82, cz - nd / 2], color: SLATE });
  // slender spire over the crossing
  kit.add("slate", new THREE.ConeGeometry(0.13, 1.1, 8), { pos: [0, h + 1.35, cz - nd * 0.2], color: SLATE }); kit.add("gold", sphere(0.035, 8, 6), { pos: [0, h + 1.92, cz - nd * 0.2], color: GOLD });
  // two towers with spires; the front between them with portal, rose window and gable
  for (const s of [-1, 1]) {
    const x = s * 0.86, z = front + 0.02, th = 3.0; kit.add("ashlar", box(0.66, th, 0.66), { pos: [x, th / 2 + 0.08, z], color: LIGHT }); const F = boxFaces(0.66, 0.66, 0.08, x, z);
    for (const y of [1.0, 1.95]) kit.add("stone", box(0.72, 0.05, 0.72), { pos: [x, y + 0.08, z], color: 0xeae2d0 }); kit.add("stone", box(0.76, 0.08, 0.76), { pos: [x, th + 0.1, z], color: 0xeae2d0 });
    for (const f of [F.front, F.left, F.right, F.back]) { lancet(c, f, 0, 1.42, 0.16, 0.5); for (const q of [-0.13, 0.13]) { kit.add("paint", box(0.12, 0.55, 0.02), { pos: [q, 2.42, 0.006], color: 0x2a2420, matrix: f }); for (let i = 0; i < 4; i++) kit.add("planks", box(0.12, 0.02, 0.03), { pos: [q, 2.22 + i * 0.13, 0.016], rot: [0.5, 0, 0], color: 0x6a5a48, matrix: f }); } }
    kit.add("slate", new THREE.ConeGeometry(0.46, 1.5, 8), { pos: [x, th + 0.88, z], rot: [0, Math.PI / 8, 0], color: SLATE }); for (const [px, pz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) kit.add("stone", new THREE.ConeGeometry(0.06, 0.3, 4), { pos: [x + px * 0.31, th + 0.28, z + pz * 0.31], color: 0xeae2d0 });
    kit.add("gold", box(0.02, 0.24, 0.02), { pos: [x, th + 1.73, z], color: GOLD }); kit.add("gold", box(0.13, 0.02, 0.02), { pos: [x, th + 1.76, z], color: GOLD });
  }
  const P = boxFaces(1.1, 0.2, 0.08, 0, front + 0.12); kit.add("ashlar", box(1.1, h + 0.25, 0.2), { pos: [0, h / 2 + 0.2, front + 0.12], color: LIGHT });
  doorway(kit, P.front, 0, { w: 0.42, h: 0.72, col: 0x5a3a26, frame: 0xeae2d0, frameKey: "stone", double: true, arch: true, steps: 2 } as Parameters<typeof doorway>[3]); for (let i = 0; i < 3; i++) kit.add("stone", new THREE.TorusGeometry(0.27 + i * 0.05, 0.02, 6, 18, Math.PI), { pos: [0, 0.62, 0.02 - i * 0.006], color: 0xeae2d0, matrix: P.front });
  kit.add("glassLit", cyl(0.27, 0.27, 0.02, 28), { pos: [0, 1.5, 0.012], rot: [Math.PI / 2, 0, 0], color: 0x8a6ac0, matrix: P.front }); for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; kit.add("glassLit", cyl(0.055, 0.055, 0.024, 12), { pos: [Math.cos(a) * 0.17, 1.5 + Math.sin(a) * 0.17, 0.016], rot: [Math.PI / 2, 0, 0], color: i % 2 ? 0xd86a5a : 0x5a9ad8, matrix: P.front }); kit.add("stone", box(0.014, 0.27, 0.014), { pos: [Math.cos(a + 0.39) * 0.135, 1.5 + Math.sin(a + 0.39) * 0.135, 0.026], rot: [0, 0, a + 0.39 - Math.PI / 2], color: 0xeae2d0, matrix: P.front }); } kit.add("stone", new THREE.TorusGeometry(0.285, 0.03, 8, 30), { pos: [0, 1.5, 0.02], color: 0xeae2d0, matrix: P.front });
}

export function hochschule(c: BCtx, W: number, D: number) {
  const { kit, snow } = c, w = W * 0.62, d = D * 0.62, cx = -W / 2 + w / 2 + 0.14, cz = -D / 2 + d / 2 + 0.16, h = 1.35, WALL = 0xe9dcc0, SH = 0x3f5a7e;
  kit.add("stone", box(w + 0.1, 0.16, d + 0.1), { pos: [cx, 0.06, cz], color: STONE }); kit.add("plaster", box(w, h, d), { pos: [cx, h / 2 + 0.08, cz], color: WALL }); const F = boxFaces(w, d, 0.08, cx, cz);
  for (const s of [-1, 1]) for (const f of [F.front, F.back]) kit.add("stone", box(0.09, h, 0.03), { pos: [s * (w / 2 - 0.045), h / 2, 0.006], color: 0xd2c8b2, matrix: f }); kit.add("stone", box(w + 0.05, 0.05, d + 0.05), { pos: [cx, 0.8, cz], color: 0xd2c8b2 });
  for (const x of [-0.36, -0.18, 0.18, 0.36]) { lancet(c, F.front, x * w, 0.42, 0.13, 0.36); windowAt(kit, F.front, x * w, 1.02, style(c, SH)); windowAt(kit, F.back, x * w, 1.02, style(c, SH)); lancet(c, F.back, x * w, 0.42, 0.13, 0.36); } windowAt(kit, F.left, 0, 0.95, style(c, SH)); windowAt(kit, F.left, 0, 0.42, style(c, SH));
  // porch with two columns and a gable
  const pz = d / 2 + cz + 0.16; kit.add("stone", box(0.62, 0.08, 0.4), { pos: [cx, 0.06, pz], color: STONE }); for (const s of [-1, 1]) kit.add("stone", cyl(0.035, 0.042, 0.68, 12), { pos: [cx + s * 0.23, 0.44, pz + 0.1], color: 0xeae2d0 }); gableRoof(kit, snow, { key: "slate", color: SLATE, length: 0.36, span: 0.56, eaveY: 0.78, pitch: 0.8, alongZ: true, cx, cz: pz, gableKey: "stone", gableColor: 0xeae2d0, gableTimber: null, overhang: 0.05, gableOverhang: 0.03, thick: 0.04 }); doorway(kit, F.front, 0, { w: 0.28, h: 0.56, col: 0x3f5a7e, frame: 0xd2c8b2, steps: 1 });
  gableRoof(kit, snow, { key: "slate", color: SLATE, length: w, span: d, eaveY: h + 0.08, pitch: 0.95, cx, cz, gableKey: "plaster", gableColor: WALL, gableTimber: null, overhang: 0.1, thick: 0.05 }); c.chimneys.push(chimney(kit, snow, cx - w * 0.34, cz - d * 0.18, h, 0.8, "brick", 0x9a5240));
  // observatory: round tower, copper dome with an open slit and a telescope
  const ox = W / 2 - 0.5, oz = -D / 2 + 0.62, H = 1.75; kit.add("ashlar", cyl(0.42, 0.46, H, 24), { pos: [ox, H / 2, oz], color: LIGHT }); kit.add("stone", cyl(0.48, 0.48, 0.06, 24), { pos: [ox, H, oz], color: 0xeae2d0 }); kit.add("metal", new THREE.SphereGeometry(0.43, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), { pos: [ox, H + 0.02, oz], color: 0x5f9a86 });
  kit.add("paint", box(0.12, 0.34, 0.12), { pos: [ox, H + 0.24, oz + 0.32], rot: [-0.75, 0, 0], color: 0x1c1a18 }); kit.add("metal", cyl(0.035, 0.05, 0.62, 12), { pos: [ox, H + 0.42, oz + 0.42], rot: [0.75, 0, 0], color: 0xc08a3a }); kit.add("metal", cyl(0.056, 0.056, 0.04, 12), { pos: [ox, H + 0.645, oz + 0.63], rot: [0.75, 0, 0], color: 0xe0b040 });
  for (const [a, y] of [[0.2, 0.5], [0.9, 1.0], [0.1, 1.35]] as const) kit.add("glassLit", box(0.11, 0.2, 0.03), { pos: [ox + Math.sin(a) * 0.44, y, oz + Math.cos(a) * 0.44], rot: [0, a, 0], color: 0xffe0a0 });
  bench(kit, cx - w * 0.3, D / 2 - 0.2, 0, 0.42); bench(kit, cx + w * 0.34, D / 2 - 0.2, 0, 0.42); kit.add("foliage", sphere(0.24, 10, 8), { pos: [W / 2 - 0.4, 0.62, D / 2 - 0.4], color: 0x5a8a48 }); kit.add("wood", cyl(0.03, 0.045, 0.46, 7), { pos: [W / 2 - 0.4, 0.23, D / 2 - 0.4], color: POST });
}

export function kraeutergarten(c: BCtx, W: number, D: number) {
  const { kit, snow, rnd } = c, x1 = W / 2 - 0.08, z1 = D / 2 - 0.08; const wall = (x: number, z: number, w: number, d: number) => { kit.add("stone", box(w, 0.26, d), { pos: [x, 0.13, z], color: STONE }); kit.add("stone", box(w + 0.04, 0.04, d + 0.04), { pos: [x, 0.28, z], color: 0xcfc5b0 }); };
  wall(0, -z1, W - 0.16, 0.08); wall(-x1, 0, 0.08, D - 0.16); wall(x1, 0, 0.08, D - 0.16); for (const s of [-1, 1]) wall(s * (W / 4 + 0.08), z1, W / 2 - 0.32, 0.08);
  kit.add("loam", box(W - 0.24, 0.02, D - 0.24), { pos: [0, 0.012, 0], color: 0xcbb68c });
  // four raised beds round a sundial, each with herbs of its own colour
  const HERB = [[0x7a9a6a, 0x9a86c8], [0x5f8a48, 0xf4ecd0], [0x86a05a, 0xf0a030], [0x4f7f56, 0xd87a9a]] as const; let i = 0;
  for (const [sx, sz] of [[-1, 0.5], [0.42, 0.5], [-1, -0.42], [0.42, -0.42]] as const) { const bx = sx < 0 ? -0.52 : 0.3, bz = sz * 0.86, [leaf, bloom] = HERB[i++]!; if (sx > 0 && sz < 0) continue; for (const [px, pz, bw, bd] of [[0, 0.24, 0.52, 0.03], [0, -0.24, 0.52, 0.03], [0.25, 0, 0.03, 0.5], [-0.25, 0, 0.03, 0.5]] as const) kit.add("planks", box(bw, 0.12, bd), { pos: [bx + px, 0.07, bz + pz], color: 0x8a6a48 }); kit.add("loam", box(0.48, 0.1, 0.46), { pos: [bx, 0.06, bz], color: 0x5a4030 }); for (let q = 0; q < 12; q++) { const hx = bx - 0.17 + (q % 4) * 0.115 + (rnd() - 0.5) * 0.04, hz = bz - 0.15 + Math.floor(q / 4) * 0.15 + (rnd() - 0.5) * 0.04, r = 0.045 + rnd() * 0.025; kit.add("foliage", sphere(r, 7, 5), { pos: [hx, 0.13 + r * 0.6, hz], color: leaf }); if (rnd() < 0.7) kit.add("paint", sphere(0.017, 5, 4), { pos: [hx + 0.01, 0.15 + r * 1.5, hz], color: bloom }); } }
  kit.add("stone", cyl(0.045, 0.065, 0.3, 10), { pos: [-0.1, 0.15, 0.03], color: 0xd8cfbc }); kit.add("stone", cyl(0.1, 0.1, 0.03, 16), { pos: [-0.1, 0.31, 0.03], color: 0xeae2d0 }); kit.add("metal", box(0.01, 0.08, 0.08), { pos: [-0.1, 0.35, 0.03], rot: [0.6, 0, 0], color: 0xb08a3a });
  // drying shed with bunches under the eaves
  const sx = W / 2 - 0.5, sz = -D / 2 + 0.44, F = boxFaces(0.66, 0.52, 0.02, sx, sz); kit.add("planks", box(0.66, 0.6, 0.52), { pos: [sx, 0.32, sz], color: 0x9a7a54 }); doorway(kit, F.front, 0.12, { w: 0.2, h: 0.42, col: 0x4f7a52, frame: POST, steps: 0 }); gableRoof(kit, snow, { key: "shingle", color: 0x7a6a56, length: 0.66, span: 0.52, eaveY: 0.62, pitch: 1.0, cx: sx, cz: sz, gableKey: "planks", gableColor: 0x9a7a54, gableTimber: null, overhang: 0.14, thick: 0.04 });
  for (let q = 0; q < 5; q++) kit.add("foliage", new THREE.ConeGeometry(0.035, 0.13, 6), { pos: [-0.27 + q * 0.13, 0.52, 0.07], color: q % 2 ? 0x8a9a5a : 0xa08ab8, matrix: F.front }); barrel(kit, -W / 2 + 0.26, -D / 2 + 0.26, 0, 0.7);
}
