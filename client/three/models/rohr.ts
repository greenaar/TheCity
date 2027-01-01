// [Vet] [Detective] [Ski hill] [Tube mail] 3D models. What moves outside is drawn by ../rohr3d.ts.
//   tierarztpraxis  a white house with a green roof, two doors, a tall one and one for patients, a big paw over it, a trough and a hitching rail
//   detektei        a narrow brick house with a round bay, a giant eye on a sign, a lamp and blinds that are never quite shut
//   skihuette       a dark log hut on stones with a deep roof, skis against the wall, a terrace with a soup kettle
//   rohrpost        a brick hall with a brass manifold on the roof, gauges, a round window and capsules in a rack
// Local frame as in kinds.ts: origin = footprint centre on the ground, front (+Z) faces the door, footprint W × D.
import * as THREE from "three";
import { box, cyl, sphere } from "./kit.ts";
import { bench, boxFaces, chimney, doorway, gableRoof, lantern, windowAt, type WallStyle } from "./parts.ts";
import type { BCtx } from "./kinds.ts";

export const POST = 0x5e3f26, STONE = 0xa8a090, CREAM = 0xf6ecd8, GOLD = 0xd8a840, BRASS = 0xc8963c, IRON = 0x3a3a3e, GREEN = 0x4f8a62, RED = 0xc83a34, WHITE = 0xf6f2e6, LIE: [number, number, number] = [Math.PI / 2, 0, 0];
export const walls = (c: BCtx, shutter: number, flowers = false): WallStyle => ({ timber: false, timberCol: POST, frameCol: CREAM, shutterCol: shutter, flowerBoxes: flowers, litChance: 0.7, rnd: c.rnd });
export function tierarztpraxis(c: BCtx, W: number, D: number) {
  const { kit, snow } = c, w = W * 0.78, d = D * 0.52, h = 0.8, y = 0.08, cz = -D / 2 + d / 2 + 0.14, z = cz + d / 2, F = boxFaces(w, d, y, 0, cz); kit.add("stone", box(w + 0.1, 0.14, d + 0.1), { pos: [0, 0.07, cz], color: STONE }); kit.add("plaster", box(w, h, d), { pos: [0, y + h / 2, cz], color: 0xf2efe4 });
  for (const s of [-1, 1]) kit.add("paint", box(0.07, h, 0.03), { pos: [s * (w / 2 - 0.035), y + h / 2, z + 0.006], color: GREEN }); kit.add("paint", box(w + 0.02, 0.05, d + 0.02), { pos: [0, y + h - 0.02, cz], color: GREEN });
  gableRoof(kit, snow, { key: "roof", color: 0x4a7a5c, length: w, span: d, eaveY: y + h, pitch: 0.72, cx: 0, cz, gableKey: "plaster", gableColor: 0xf2efe4, gableTimber: null, overhang: 0.12, thick: 0.05 }); c.chimneys.push(chimney(kit, snow, -w * 0.34, cz - 0.14, y + h + 0.1, y + h + 0.58));
  // the door for people, and next to it the one for patients, with a bell down below
  doorway(kit, F.front, 0.18, { w: 0.25, h: 0.5, col: GREEN, frame: CREAM }); doorway(kit, F.front, 0.46, { w: 0.18, h: 0.27, col: 0xc87a4a, frame: CREAM }); kit.add("gold", cyl(0.012, 0.032, 0.045, 10), { pos: [0.61, y + 0.17, z + 0.035], color: GOLD }); kit.add("metal", box(0.06, 0.01, 0.01), { pos: [0.6, y + 0.2, z + 0.02], color: IRON }); lantern(kit, F.front, 0.33, 0.5);
  windowAt(kit, F.front, -0.24, 0.42, walls(c, GREEN, true)); windowAt(kit, F.front, -0.56, 0.42, walls(c, GREEN, true)); for (const f of [F.left, F.right]) windowAt(kit, f, 0, 0.42, walls(c, GREEN));
  // the paw on its round board in the gable front
  { const Y = y + h + 0.3, Z = z + 0.1; kit.add("paint", cyl(0.27, 0.27, 0.035, 30), { pos: [0, Y, Z], rot: LIE, color: WHITE }); kit.add("paint", new THREE.TorusGeometry(0.27, 0.022, 7, 32), { pos: [0, Y, Z + 0.01], color: GREEN }); kit.add("paint", sphere(0.1, 14, 10).scale(1.15, 0.9, 0.22), { pos: [0, Y - 0.06, Z + 0.02], color: 0x3a4a44 }); for (const [x, q] of [[-0.135, 0.03], [-0.05, 0.12], [0.05, 0.12], [0.135, 0.03]] as const) kit.add("paint", sphere(0.043, 10, 8).scale(0.85, 1.15, 0.4), { pos: [x, Y + q, Z + 0.02], color: 0x3a4a44 }); for (const s of [-1, 1]) kit.add("wood", box(0.03, 0.3, 0.03), { pos: [s * 0.2, Y - 0.28, Z - 0.03], color: POST }); }
  // hitching rail with a trough, a bench, a basket
  { const x = -0.62, Z = D / 2 - 0.22; for (const s of [-1, 1]) kit.add("wood", box(0.045, 0.34, 0.045), { pos: [x + s * 0.24, 0.17, Z], color: POST }); kit.add("wood", box(0.6, 0.035, 0.035), { pos: [x, 0.32, Z], color: 0x7a5434 }); kit.add("wood", box(0.42, 0.11, 0.16), { pos: [x, 0.075, Z - 0.2], color: 0x8a6440 }); kit.add("glassLit", box(0.37, 0.01, 0.11), { pos: [x, 0.128, Z - 0.2], win: [0.2, 0.2] }); }
  bench(kit, 0.1, z + 0.12, 0, 0.36); kit.add("wood", cyl(0.09, 0.075, 0.1, 14), { pos: [0.8, 0.05, z + 0.16], color: 0xb88a54 }); kit.add("cloth", sphere(0.075, 10, 6).scale(1, 0.5, 1), { pos: [0.8, 0.1, z + 0.16], color: 0xd8503c });
}
/** the kettle on the terrace, seen from the middle of the hut (steam comes from outside) */
export const SOUP = { x: 0.56, y: 0.34, z: 0.52 };
/** where the tubes leave the roof, seen from the middle of the house */
export const PIPES = { x: 0, y: 1.92, z: -0.3 };
