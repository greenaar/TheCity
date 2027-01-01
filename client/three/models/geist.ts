// [Great works] [School of thought] [Medicine] 3D models of the cathedral, the university and the herb garden.
//   dom             nave with buttresses and tall windows, two towers with spires, a rose window, transept and a round apse
//   hochschule      long hall with tall windows and a round observatory with a dome and a telescope
//   kraeutergarten  low wall, raised beds round a sundial, a pergola and a drying shed with bunches of herbs
// Local frame as in kinds.ts: origin = footprint centre on the ground, front (+Z) faces the door, footprint W × D.
import * as THREE from "three";
import { box, cyl, sphere } from "./kit.ts";
import { barrel, boxFaces, doorway, gableRoof } from "./parts.ts";
import type { BCtx } from "./kinds.ts";

export const LIGHT = 0xd9d0bc, STONE = 0xb8ae9c, SLATE = 0x4f5b66, GOLD = 0xe0b040, POST = 0x5e3f26;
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
