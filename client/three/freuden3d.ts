// [Winter] [Hot springs] [Sky] Shapes for client/three/werk3d.ts: ice rink, snowmen, sledge, candle tree, warm pool with steam, prophet, falling stars.
import * as THREE from "three";
import type { SpringView, WinterView } from "../../shared/protocol.ts";
import { Mx, box, cyl, type Part } from "./bits.ts";

type H = (x: number, z: number) => number;
const ball = (r: number, a = 10, b = 8) => new THREE.SphereGeometry(r, a, b), cone = (r: number, h: number, n = 10) => new THREE.ConeGeometry(r, h, n);
const WOOD = 0x8a6040, DARK = 0x5e4028, SNOW = 0xf6f9ff;

/** ice with a rim of shovelled snow, benches and lantern posts; every tile follows the ground */
export function rink(o: NonNullable<WinterView["rink"]>, h: H): { ice: Part[]; rim: Part[] } {
  const ice: Part[] = [], rim: Part[] = []; let top = -Infinity; for (let y = 0; y <= o.h; y++) for (let x = 0; x <= o.w; x++) top = Math.max(top, h(o.x + x, o.y + y)); const Y = top + 0.02;
  ice.push([box(o.w - 0.3, 0.03, o.h - 0.3), 0xffffff, Mx(o.x + o.w / 2, Y, o.y + o.h / 2)]); rim.push([box(o.w - 0.1, 0.3, o.h - 0.1), 0xe4ecf6, Mx(o.x + o.w / 2, Y - 0.165, o.y + o.h / 2)]);
  const P = (x: number, z: number, i: number) => rim.push([ball(0.12 + (i * 7 % 5) * 0.014, 8, 6), SNOW, Mx(o.x + x, Y + 0.01, o.y + z, 0, i)]); for (let i = 0; i <= o.w * 4; i++) { const x = i / 4; if (Math.abs(x - o.w / 2) > 0.5) P(x, 0.08, i); P(x, o.h - 0.08, i + 3); } for (let i = 1; i < o.h * 4; i++) { P(0.08, i / 4, i); P(o.w - 0.08, i / 4, i + 2); }
  for (const [x, z] of [[0.1, 0.1], [o.w - 0.1, 0.1], [0.1, o.h - 0.1], [o.w - 0.1, o.h - 0.1]] as const) rim.push([cyl(0.02, 0.028, 0.9, 6), DARK, Mx(o.x + x, Y + 0.45, o.y + z)], [box(0.12, 0.14, 0.12), 0xffcf70, Mx(o.x + x, Y + 0.95, o.y + z)], [cone(0.11, 0.09, 4), 0x3a3a40, Mx(o.x + x, Y + 1.06, o.y + z, 0, Math.PI / 4)]);
  for (const x of [1.4, o.w - 1.4]) { const z = -0.12; rim.push([box(0.7, 0.04, 0.18), WOOD, Mx(o.x + x, Y + 0.2, o.y + z)]); for (const s of [-1, 1]) rim.push([box(0.05, 0.2, 0.15), DARK, Mx(o.x + x + s * 0.28, Y + 0.1, o.y + z)]); }
  // curved traces of the blades
  for (let i = 0; i < 9; i++) { const g = new THREE.TorusGeometry(0.5 + (i % 3) * 0.32, 0.007, 4, 24, 1.6 + (i % 4) * 0.5); ice.push([g, 0xb8d4e8, Mx(o.x + 1.4 + ((i * 1.7) % (o.w - 2.8)), Y + 0.014, o.y + 1.3 + ((i * 0.9) % (o.h - 2.6)), Math.PI / 2, 0, i * 1.3)]); }
  return { ice, rim };
}
export function snowman(hat: number): Part[] {
  const P: Part[] = [[ball(0.19, 14, 10), SNOW, Mx(0, 0.15, 0)], [ball(0.14, 14, 10), SNOW, Mx(0, 0.38, 0)], [ball(0.1, 14, 10), SNOW, Mx(0, 0.56, 0)], [cone(0.018, 0.11, 7), 0xe8782a, Mx(0, 0.56, 0.14, Math.PI / 2)]]; for (const s of [-1, 1]) P.push([ball(0.013, 6, 5), 0x1c1a18, Mx(s * 0.035, 0.59, 0.09)], [cyl(0.008, 0.012, 0.26, 5), DARK, Mx(s * 0.22, 0.44, 0, 0, 0, -s * 1.0)]); for (let i = 0; i < 3; i++) P.push([ball(0.014, 6, 5), 0x1c1a18, Mx(0, 0.44 - i * 0.055, 0.132 + (i === 1 ? 0.005 : 0))]);
  const C = [0xb8362c, 0x3a6ac8, 0x4a9a5a, 0xe0b040][hat % 4]!; P.push([new THREE.TorusGeometry(0.088, 0.024, 7, 16), C, Mx(0, 0.485, 0, Math.PI / 2)], [box(0.045, 0.14, 0.02), C, Mx(0.07, 0.42, 0.11, -0.2)]);
  if (hat % 2) P.push([cyl(0.13, 0.13, 0.014, 14), 0x2a2a30, Mx(0, 0.635, 0)], [cyl(0.075, 0.08, 0.13, 14), 0x2a2a30, Mx(0, 0.7, 0)], [cyl(0.082, 0.082, 0.025, 14), C, Mx(0, 0.655, 0)]); else P.push([cyl(0.07, 0.095, 0.12, 12), 0x8a8f98, Mx(0, 0.68, 0)], [cyl(0.098, 0.098, 0.015, 12), 0x6a6f78, Mx(0, 0.63, 0)]); // a top hat or a bucket
  return P;
}
export const sledge = (): Part[] => { const P: Part[] = []; for (const s of [-1, 1]) P.push([box(0.02, 0.025, 0.42), DARK, Mx(s * 0.09, 0.02, 0)], [box(0.02, 0.025, 0.12), DARK, Mx(s * 0.09, 0.05, 0.25, -0.7)], [box(0.018, 0.06, 0.018), WOOD, Mx(s * 0.09, 0.05, 0.1)], [box(0.018, 0.06, 0.018), WOOD, Mx(s * 0.09, 0.05, -0.12)]); for (let i = 0; i < 3; i++) P.push([box(0.05, 0.016, 0.38), 0xb8854a, Mx((i - 1) * 0.062, 0.085, 0)]); return P; };
/** a fir with candles in the middle of the winter market */
export const candleTree = (): Part[] => { const P: Part[] = [[cyl(0.06, 0.08, 0.35, 8), DARK, Mx(0, 0.17, 0)]]; for (let i = 0; i < 4; i++) P.push([cone(0.62 - i * 0.13, 0.62, 12), [0x2f6a3a, 0x357242, 0x3b7a48, 0x41824e][i]!, Mx(0, 0.55 + i * 0.36, 0)]); for (let i = 0; i < 26; i++) { const k = i / 26, a = i * 2.4, r = 0.56 * (1 - k * 0.86), y = 0.36 + k * 1.55; P.push([i % 3 ? ball(0.03, 6, 5) : box(0.022, 0.06, 0.022), i % 3 ? [0xd84a3a, 0xf0c040][i % 2]! : 0xffe8a0, Mx(Math.cos(a) * r, y, Math.sin(a) * r)]); } P.push([new THREE.OctahedronGeometry(0.1), 0xffd860, Mx(0, 2.05, 0)]); return P; };
/** round pool with a rim of stones */
export function pool(o: SpringView, h: H): { rim: Part[]; water: Part[] } {
  const x = o.x + 1.5, z = o.y + 1.5, y = h(x, z), rim: Part[] = [], water: Part[] = []; rim.push([cyl(1.12, 1.22, 0.05, 26), o.dry ? 0x7a6248 : 0xb8a888, Mx(x, y + 0.025, z)]); for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2, r = 0.98 + (i * 5 % 3) * 0.05; rim.push([ball(0.12 + (i * 7 % 4) * 0.022, 7, 5), [0xa8a094, 0x958c80, 0xc4baa6][i % 3]!, Mx(x + Math.cos(a) * r, y + 0.07, z + Math.sin(a) * r, 0, i)]); } for (const [a, r, s] of [[0.6, 1.25, 0.26], [2.9, 1.28, 0.2], [4.4, 1.22, 0.3]] as const) rim.push([ball(s, 8, 6), 0x9a9286, Mx(x + Math.cos(a) * r, y + s * 0.4, z + Math.sin(a) * r)]);
  if (o.dry) for (let i = 0; i < 8; i++) rim.push([box(0.5, 0.006, 0.016), 0x5a4632, Mx(x + Math.cos(i * 2.1) * 0.4, y + 0.053, z + Math.sin(i * 2.1) * 0.4, 0, i * 0.9)]); else water.push([cyl(0.98, 0.98, 0.02, 28), 0xffffff, Mx(x, y + 0.075, z)]);
  return { rim, water };
}
/** someone in a grey cloak on an upturned crate */
export const prophet = (): Part[] => [[box(0.3, 0.16, 0.26), WOOD, Mx(0, 0.08, 0)], [cone(0.13, 0.4, 12), 0x6a6c74, Mx(0, 0.36, 0)], [ball(0.062, 10, 8), 0xd8a888, Mx(0, 0.575, 0.012)], [cone(0.085, 0.14, 10), 0x5a5c64, Mx(0, 0.625, -0.02, -0.25)], [cyl(0.018, 0.028, 0.2, 7), 0x6a6c74, Mx(0.13, 0.52, 0.03, 0.3, 0, -0.9)], [ball(0.022, 6, 5), 0xd8a888, Mx(0.215, 0.585, 0.055)], [cyl(0.01, 0.01, 0.7, 5), DARK, Mx(-0.15, 0.48, 0.05)], [ball(0.04, 8, 6), 0xe8c860, Mx(-0.15, 0.85, 0.05)]];

/** puffs of steam over the pool */
export class Steam {
  readonly mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.2, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.16, depthWrite: false }), 12); private o = new THREE.Object3D();
  constructor() { this.mesh.frustumCulled = false; this.mesh.visible = false; }
  update(at: { x: number; y: number; z: number } | undefined, t: number) {
    this.mesh.visible = !!at; if (!at) return; for (let i = 0; i < 12; i++) { const k = (t * 0.12 + i / 12) % 1, a = i * 2.4; this.o.position.set(at.x + Math.cos(a) * 0.55 + Math.sin(t * 0.5 + i) * 0.12 + k * 0.3, at.y + 0.1 + k * 1.5, at.z + Math.sin(a) * 0.55); this.o.scale.setScalar(Math.sin(k * Math.PI) * (0.6 + k * 1.1) + 0.001); this.o.updateMatrix(); this.mesh.setMatrixAt(i, this.o.matrix); } this.mesh.instanceMatrix.needsUpdate = true;
  }
}
/** short bright streaks high above the village while stars are falling */
export class Meteors {
  readonly lines: THREE.LineSegments; private p = new Float32Array(8 * 6); private c = new Float32Array(8 * 6);
  constructor() { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(this.p, 3)); g.setAttribute("color", new THREE.BufferAttribute(this.c, 3)); this.lines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); this.lines.frustumCulled = false; this.lines.visible = false; }
  update(on: boolean, at: { x: number; z: number }, night: number, t: number) {
    this.lines.visible = on && night > 0.5; if (!this.lines.visible) return; for (let i = 0; i < 8; i++) { const T = t / 2.6 + i * 0.37, n = Math.floor(T), k = (T - n) * 3, r = (q: number) => { const s = Math.sin((n * 17 + i * 5.3 + q) * 127.1) * 43758.5; return s - Math.floor(s); }, x = at.x - 14 + r(1) * 26, y = 9 + r(2) * 6, z = at.z - 16 + r(3) * 22, l = k < 1 ? Math.sin(k * Math.PI) : 0; this.p.set([x + k * 7, y - k * 2.6, z + k * 1.5, x + k * 7 - 1.7, y - k * 2.6 + 0.63, z + k * 1.5 - 0.36], i * 6); this.c.set([l, l, l, 0, 0, 0], i * 6); } this.lines.geometry.attributes.position!.needsUpdate = true; this.lines.geometry.attributes.color!.needsUpdate = true;
  }
}
