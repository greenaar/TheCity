// [Village oven] [Tug ferry] [Fishing contest] [Clockmaker] [Palm house] [Newspaper office] [Paddle steamer] What these expansions show outside their
// houses (werk3d.ts, `fourteenth`).
import * as THREE from "three";
import type { AnglingView } from "../../shared/protocol.ts";
import { here, riverAt } from "../../shared/river.ts";
import { Mx, box, cyl, type Part } from "./bits.ts";
import { CLOCK } from "./models/dampfer.ts";

export type H = (x: number, z: number) => number;
export const WOOD = 0x9a7a54, DARK = 0x5e4028, PLANK = 0xa98058, IRON = 0x3a3a3e, WHITE = 0xf6f4ee, RED = 0xc83a34, GOLD = 0xd8a840, SKIN = 0xe8b890, LIE = Math.PI / 2, ball = (r: number, a = 10, b = 7) => new THREE.SphereGeometry(r, a, b);
/** the middle of the river in world coordinates */ export const CX = (z: number) => riverAt(here, z - 0.5) + 0.5;
// ---------------------------------------------------------------- [Village oven]
export const embers = (): Part[] => { const P: Part[] = [[box(0.24, 0.02, 0.06), 0xffa030, Mx(0, 0.01, 0)]]; for (let i = 0; i < 6; i++) P.push([new THREE.ConeGeometry(0.03, 0.09 + (i % 3) * 0.035, 6), i % 2 ? 0xffd860 : 0xff8a28, Mx(-0.095 + i * 0.038, 0.06 + (i % 3) * 0.015, (i % 2) * 0.014)]); return P; };
/** loaves on the table, one of them always a little burnt */
export function loaves(n: number): Part[] { const P: Part[] = []; for (let i = 0; i < Math.min(12, n); i++) { const x = -0.35 + (i % 6) * 0.14, z = i < 6 ? -0.06 : 0.07, long = i % 3 === 1, c = i === 4 ? 0x6e4426 : [0xc88a48, 0xb87838, 0xd09a58][i % 3]!; P.push([ball(0.055, 12, 8).scale(long ? 1.15 : 1, 0.7, long ? 0.75 : 1), c, Mx(x, 0.035, z)]); for (const s of long ? [-1, 0, 1] : [0]) P.push([box(0.008, 0.006, 0.06), 0xf0dcb0, Mx(x + s * 0.026, 0.073 - Math.abs(s) * 0.006, z, 0, 0.5)]); } return P; }
// ---------------------------------------------------------------- [Tug ferry] [Fishing contest]
export function rope(v: AnglingView, h: H, water: H): Part[] {
  const z = v.y + 0.5, a = v.x0 - 0.3, b = v.x1 + 1.3, ya = h(a, z), yb = h(b, z), wl = water((a + b) / 2, z), P: Part[] = []; for (const [x, y, s] of [[a, ya, 1], [b, yb, -1]] as const) { P.push([cyl(0.035, 0.045, 0.72, 8), DARK, Mx(x, y + 0.3, z - 0.3)], [cyl(0.05, 0.05, 0.05, 10), RED, Mx(x, y + 0.6, z - 0.3)]); for (let i = 0; i < 4; i++) P.push([box(0.13, 0.03, 0.56), i % 2 ? PLANK : 0x96704c, Mx(x + s * (0.08 + i * 0.14), Math.max(y, wl) + 0.05, z)]); }
  const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(a, ya + 0.58, z - 0.3), new THREE.Vector3((a + b) / 2, Math.max(wl + 0.3, Math.min(ya, yb) + 0.36), z - 0.3), new THREE.Vector3(b, yb + 0.58, z - 0.3)]); P.push([new THREE.TubeGeometry(curve, 18, 0.011, 5), 0xd8c8a0]); return P;
}
/** a small raft with barrels, and as many people as there is room for; the first one pulls */
export function tug(n: number): Part[] {
  const P: Part[] = []; for (let i = 0; i < 7; i++) P.push([box(0.125, 0.035, 0.66), i % 3 ? PLANK : 0x96704c, Mx((i - 3) * 0.13, 0.1, 0)]); for (const s of [-1, 1]) for (const x of [-0.24, 0.24]) P.push([cyl(0.075, 0.075, 0.3, 12), [0x3a6a8a, 0x8a5a38][s > 0 ? 1 : 0]!, Mx(x, 0.05, s * 0.2, 0, 0, LIE)]); P.push([box(0.92, 0.02, 0.02), WOOD, Mx(0, 0.34, 0.31)]); for (const x of [-0.44, 0, 0.44]) P.push([cyl(0.013, 0.013, 0.24, 6), WOOD, Mx(x, 0.22, 0.31)]);
  for (const [i, [x, z, c, hair]] of ([[0.02, -0.12, 0xd8503c, 0x6a4428], [-0.28, 0.1, 0x3a7a9a, 0xd8b060], [0.28, 0.12, 0xe0b040, 0x2c2420]] as const).entries()) { if (i >= n) break; const s = i ? 0.85 : 1; P.push([cyl(0.045 * s, 0.065 * s, 0.17 * s, 9), c, Mx(x, 0.22 + 0.08 * s, z)], [cyl(0.05 * s, 0.045 * s, 0.1, 8), 0x4a3a2e, Mx(x, 0.165, z)], [ball(0.045), SKIN, Mx(x, 0.26 + 0.17 * s, z)], [ball(0.048, 10, 6), hair, Mx(x, 0.277 + 0.17 * s, z + 0.008)]); if (!i) for (const q of [-1, 1]) P.push([cyl(0.014, 0.014, 0.17, 6), c, Mx(x + q * 0.055, 0.42, z - 0.08, -1.1, 0, q * 0.25)]); } return P;
}
/** what an angler needs: a stool, a bucket, and a rod that points across the water (front = +z) */
export function rod(i: number): Part[] {
  const L = 1.1, P: Part[] = [[box(0.16, 0.02, 0.14), WOOD, Mx(-0.2, 0.13, -0.12)], [cyl(0.05, 0.04, 0.09, 12), [0x5a6a78, 0x3a6a8a, 0x8a5a38][i % 3]!, Mx(0.22, 0.045, -0.02)], [cyl(0.043, 0.043, 0.004, 12), 0x5a9ab0, Mx(0.22, 0.086, -0.02)], [cyl(0.005, 0.012, L, 6), 0xb89868, Mx(0.06, 0.4, 0.42, 1.05)], [cyl(0.0025, 0.0025, 0.62, 4), WHITE, Mx(0.06, 0.36, 0.42 + L / 2 * Math.sin(1.05))], [ball(0.022, 9, 7), RED, Mx(0.06, 0.05, 0.42 + L / 2 * Math.sin(1.05))]]; for (const a of [-1, 1]) for (const b of [-1, 1]) P.push([box(0.016, 0.13, 0.016), DARK, Mx(-0.2 + a * 0.06, 0.065, -0.12 + b * 0.05)]); if (i % 2) P.push([ball(0.05, 10, 6).scale(1.5, 0.6, 0.5), 0x8aa0a8, Mx(0.22, 0.1, -0.02, 0, 0.6, 0.6)]); return P;
}
/** the table with the scale; `best` = the fish of the year hangs beside it */
export function scales(best: boolean): Part[] {
  const P: Part[] = [[box(0.9, 0.035, 0.4), PLANK, Mx(0, 0.34, 0)], [box(0.05, 0.03, 0.05), IRON, Mx(-0.1, 0.37, 0)], [cyl(0.014, 0.018, 0.4, 8), IRON, Mx(-0.1, 0.56, 0)], [box(0.5, 0.018, 0.02), GOLD, Mx(-0.1, 0.75, 0, 0, 0, best ? 0.22 : 0)], [cyl(0.09, 0.07, 0.02, 16), GOLD, Mx(-0.33, best ? 0.5 : 0.56, 0)], [cyl(0.09, 0.07, 0.02, 16), GOLD, Mx(0.13, best ? 0.62 : 0.56, 0)]]; for (const x of [-0.4, 0.4]) for (const z of [-0.15, 0.15]) P.push([box(0.035, 0.34, 0.035), DARK, Mx(x, 0.17, z)]); for (const [x, y] of [[-0.33, best ? 0.5 : 0.56], [0.13, best ? 0.62 : 0.56]] as const) for (const s of [-1, 1]) P.push([cyl(0.003, 0.003, 0.2, 4), 0x8a8a8c, Mx(x + s * 0.035, y + 0.1, 0, 0, 0, s * 0.36)]);
  if (best) P.push([ball(0.1, 14, 9).scale(1.7, 0.75, 0.5), 0x7a98a4, Mx(-0.33, 0.57, 0)], [new THREE.ConeGeometry(0.07, 0.1, 4).scale(1, 1, 0.25), 0x6a8894, Mx(-0.53, 0.57, 0, 0, 0, -LIE)], [ball(0.012, 6, 5), 0x1a1a1a, Mx(-0.21, 0.59, 0.045)]); for (let i = 0; i < 3; i++) P.push([ball(0.05, 10, 7).scale(1.7, 0.6, 0.55), [0x8aa0a8, 0xa8a078, 0x7a98a4][i]!, Mx(0.33, 0.385, -0.1 + i * 0.09, 0, 0.2 * i)]);
  for (const s of [-1, 1]) P.push([cyl(0.014, 0.016, 1.1, 7), WOOD, Mx(s * 0.62, 0.55, -0.1)]); P.push([box(1.24, 0.22, 0.012), WHITE, Mx(0, 0.98, -0.1)], [box(1.24, 0.03, 0.016), 0x3a7ab0, Mx(0, 1.08, -0.1)], [box(1.24, 0.03, 0.016), 0x3a7ab0, Mx(0, 0.88, -0.1)], [ball(0.07, 12, 8).scale(1.8, 0.8, 0.12), 0x3a7ab0, Mx(-0.05, 0.98, -0.09)], [new THREE.ConeGeometry(0.06, 0.09, 3).scale(1, 1, 0.12), 0x3a7ab0, Mx(-0.2, 0.98, -0.09, 0, 0, -LIE)]); return P;
}
// ---------------------------------------------------------------- [Clockmaker]
/** hands on all four faces, and the figures that come out at noon */
export class Hands {
  /** eight hands, one draw call */ private m = new THREE.InstancedMesh(box(1, 1, 0.008), new THREE.MeshBasicMaterial({ color: 0x26221e }), 8); private last?: number;
  constructor(scene: THREE.Scene) { this.m.frustumCulled = false; scene.add(this.m); }
  /** `minute` = what the clock says; it never jumps back by a little */
  update(at: { x: number; y: number; z: number; r: number } | undefined, minute: number, t: number, wrong: boolean) { this.m.visible = !!at; if (!at) return; this.m.position.set(at.x, at.y, at.z); this.m.rotation.y = at.r; const n = minute + (wrong ? Math.sin(t * 3) * 1.2 : 0); if (this.last === n) return; this.last = n; for (let i = 0; i < 4; i++) for (const [j, [w, l, round]] of ([[0.034, 0.15, 720], [0.02, 0.225, 60]] as const).entries()) this.m.setMatrixAt(i * 2 + j, Mx(0, 0, 0, 0, i * LIE).multiply(Mx(0, 0, CLOCK.half + 0.004 + j * 0.01, 0, 0, -(n / round) * Math.PI * 2)).multiply(new THREE.Matrix4().makeTranslation(0, l / 2 - 0.02, 0)).multiply(new THREE.Matrix4().makeScale(w, l, 1))); this.m.instanceMatrix.needsUpdate = true; }
}
/** a baker, a trumpeter, a lady and a goose on a turning disc; origin = the balcony, they circle round the clock room */
export function figures(): Part[] {
  const P: Part[] = [], R = 0.53, C = [0xc83a34, 0x3a6a9a, 0x7a4a8a, 0xf6f4ee, 0x3f7a4a, 0xe0a830]; for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3, x = Math.cos(a) * R, z = Math.sin(a) * R; if (i === 3) { P.push([ball(0.05, 10, 7).scale(1.3, 0.8, 0.8), WHITE, Mx(x, 0.09, z, 0, -a)], [cyl(0.012, 0.016, 0.1, 7), WHITE, Mx(x, 0.15, z)], [ball(0.022), WHITE, Mx(x, 0.205, z)], [new THREE.ConeGeometry(0.01, 0.035, 6), 0xe08a3a, Mx(x + 0.02, 0.2, z, 0, 0, -LIE)]); continue; } P.push([cyl(0.028, 0.055, 0.15, 10), C[i]!, Mx(x, 0.11, z)], [ball(0.032), SKIN, Mx(x, 0.21, z)], [cyl(0.02, 0.045, 0.035, 10), i % 2 ? GOLD : DARK, Mx(x, 0.243, z)]); if (i === 1) P.push([new THREE.ConeGeometry(0.03, 0.12, 9), GOLD, Mx(x + Math.cos(a) * 0.09, 0.21, z + Math.sin(a) * 0.09, 0, -a, LIE)]); } return P;
}
export function sundial(): Part[] { const P: Part[] = [[cyl(0.17, 0.2, 0.05, 20), 0xa8a090, Mx(0, 0.025, 0)], [cyl(0.055, 0.08, 0.32, 12), 0xc8bea8, Mx(0, 0.2, 0)], [cyl(0.17, 0.15, 0.03, 24), 0xd8d0bc, Mx(0, 0.375, 0)], [new THREE.CylinderGeometry(0.1, 0.1, 0.01, 3).scale(0.6, 1, 1), GOLD, Mx(0, 0.43, 0, 0, 0, LIE)]]; for (let i = 0; i < 9; i++) { const a = Math.PI * (i / 8); P.push([box(0.03, 0.004, 0.008), DARK, Mx(Math.cos(a) * 0.14, 0.392, Math.sin(a) * 0.14, 0, -a)]); } return P; }
