// [Gardens] [Band] [Hermit] Shapes for client/three/werk3d.ts: all front gardens in one mesh, instruments, snow over the hut, posts up the mountain.
import * as THREE from "three";
import type { GardensView, HermitView, Instrument } from "../../shared/protocol.ts";
import { Mx, box, cyl, type Part } from "./bits.ts";

type H = (x: number, z: number) => number;
const ball = (r: number, a = 6, b = 4) => new THREE.SphereGeometry(r, a, b);
const WOOD = 0x8a6040, DARK = 0x5e4028, SOIL = 0x5e4632, GREEN = [0x5a8a3a, 0x6f9c46, 0x4a7a3c], BLOOM = [[0xe0483a, 0xf0c038, 0xe880a8], [0x5a70d0, 0xf0c038, 0xf4f0ea, 0xd85a4a], [0x7aa04a, 0x9ab85a], [0xc02a3a, 0xe87a90, 0xf4e8e0], [0x9a78c8, 0xc8b0e0, 0xe8e0a0], [0xe89a30, 0xf0b040]];

/** every garden of the village: fence, soil and plants; [x, y, style, blossom 0..4, prize] */
export function gardens(v: GardensView, h: H): Part[] {
  const P: Part[] = []; for (const [gx, gy, style, bl, prize] of v.list as [number, number, number, number, number?][]) {
    const x = gx + 0.5, z = gy + 0.5, y = h(x, z), at = (a: number, b: number, q: number) => Mx(x + a, h(x + a, z + b) + q, z + b), C = BLOOM[style]!; P.push([box(0.8, 0.035, 0.8), SOIL, Mx(x, y + 0.012, z)]);
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2, sx = Math.sin(a) * 0.43, sz = Math.cos(a) * 0.43, side = i % 2; if (i) P.push([box(side ? 0.012 : 0.86, 0.016, side ? 0.86 : 0.012), 0xe8dcc4, Mx(x + sx, y + 0.12, z + sz)]); for (let k = 0; k < 5; k++) { if (!i && k > 0 && k < 4) continue; const t = (k - 2) * 0.2; P.push([box(0.026, 0.17, 0.026), 0xe8dcc4, Mx(x + sx + (side ? 0 : t), y + 0.08, z + sz + (side ? t : 0))]); } }
    const n = style === 5 ? 4 : 12; if (bl > 0) for (let i = 0; i < n; i++) { const wild = style === 1 || style === 4, a = wild ? Math.sin(i * 7.7 + gx) * 0.32 : -0.3 + (i % 4) * 0.2, b = wild ? Math.cos(i * 5.3 + gy) * 0.32 : -0.26 + Math.floor(i / 4) * 0.26, q = 0.045 + bl * 0.009; P.push([ball(q), GREEN[i % 3]!, at(a, b, 0.05 + bl * 0.008)]); if (bl > 1 && (i * 5 + gx) % 4 < bl) { const top = style === 0 ? 0.13 : 0.11 + (i % 3) * 0.012; P.push([ball(style === 2 ? 0.045 : 0.026 + bl * 0.003), C[i % C.length]!, at(a, b, top + bl * 0.01)]); } }
    if (style === 5 && bl > 1) P.push([new THREE.SphereGeometry(0.06 + bl * 0.03, 12, 8).scale(1.25, 0.8, 1), 0xe08a28, Mx(x, y + 0.06 + bl * 0.02, z, 0, 0.5)]); if (style === 3) P.push([box(0.3, 0.012, 0.012), WOOD, at(0, -0.3, 0.3)], [box(0.012, 0.3, 0.012), WOOD, at(-0.15, -0.3, 0.15)], [box(0.012, 0.3, 0.012), WOOD, at(0.15, -0.3, 0.15)]);
    if (prize) P.push([cyl(0.008, 0.008, 0.34, 5), DARK, at(0.36, 0.36, 0.17)], [cyl(0.055, 0.055, 0.012, 12), 0xe8b83a, Mx(x + 0.36, y + 0.34, z + 0.365, Math.PI / 2)], [box(0.03, 0.09, 0.006), 0xc03a34, at(0.36, 0.365, 0.26)]);
  } return P;
}
/** carried in front of the body; the figure looks along +z */
export function instrument(k: Instrument): Part[] {
  if (k === "fiddle") return [[ball(0.032, 8, 6), 0xa8562a, Mx(0.05, 0.4, 0.085, 0, 0, 0, 1)], [ball(0.026, 8, 6), 0xa8562a, Mx(0.075, 0.4, 0.115)], [box(0.014, 0.012, 0.11), 0x3a241a, Mx(0.11, 0.405, 0.16, 0, 0.75)], [box(0.2, 0.006, 0.006), 0xe8dcc4, Mx(0.06, 0.428, 0.11, 0, -0.5, 0.2)]];
  if (k === "flute") return [[cyl(0.008, 0.008, 0.2, 6), 0xd8c090, Mx(0.06, 0.44, 0.09, 0, 0, Math.PI / 2 - 0.12)]];
  if (k === "drum") return [[cyl(0.075, 0.075, 0.1, 14), 0xb83a30, Mx(0, 0.28, 0.13, 0.25)], [cyl(0.071, 0.071, 0.106, 14), 0xf4ecd8, Mx(0, 0.28, 0.13, 0.25)], [cyl(0.005, 0.005, 0.12, 5), WOOD, Mx(0.05, 0.37, 0.12, 0.9, 0, 0.3)], [cyl(0.005, 0.005, 0.12, 5), WOOD, Mx(-0.05, 0.37, 0.12, 0.9, 0, -0.3)]];
  return [[box(0.13, 0.085, 0.008), 0xf8f4e6, Mx(0, 0.36, 0.12, -0.5)]];
}
/** notes that rise above the players */
export const note = (): Part[] => [[ball(0.03, 8, 6), 0x2a2620, Mx(-0.02, 0, 0)], [box(0.008, 0.13, 0.008), 0x2a2620, Mx(0.008, 0.065, 0)], [box(0.05, 0.02, 0.008), 0x2a2620, Mx(0.032, 0.12, 0, 0, 0, -0.3)]];
/** snow over the hermitage, less of it the more has been dug away */
export function drift(v: HermitView, h: H): Part[] { const x = v.x + 0.5, z = v.y + 0.5, k = 1 - (v.buried ?? 0) / 130, P: Part[] = []; for (let i = 0; i < 9; i++) { const a = i * 2.4, r = i ? 0.35 + (i % 3) * 0.3 : 0, X = x + Math.cos(a) * r, Z = z + Math.sin(a) * r; P.push([new THREE.SphereGeometry((0.75 - r * 0.35) * k, 12, 8).scale(1, 0.85, 1), 0xf2f6fc, Mx(X, h(X, Z) + 0.05, Z)]); } for (const [a, b] of [[0.9, 0.5], [-0.7, 0.9]] as const) P.push([cyl(0.012, 0.012, 0.9, 5), DARK, Mx(x + a, h(x + a, z + b) + 0.6, z + b, 0.2, 0, 0.15)]); return P; }
/** red-topped posts from the hut towards the village, a bell beside the hut */
export function posts(v: HermitView, to: { x: number; z: number }, h: H): Part[] {
  const P: Part[] = [], x = v.x + 0.5, z = v.y + 0.5, L = Math.hypot(to.x - x, to.z - z), n = Math.min(12, Math.floor(L / 2.2)); for (let i = 1; i <= n; i++) { const t = i * 2.2 / L, X = x + (to.x - x) * t + 0.45, Z = z + (to.z - z) * t, y = h(X, Z); P.push([box(0.05, 0.62, 0.05), WOOD, Mx(X, y + 0.31, Z)], [box(0.056, 0.13, 0.056), 0xc83a30, Mx(X, y + 0.56, Z)]); }
  const X = x - 0.75, Z = z + 0.2, y = h(X, Z); for (const s of [-1, 1]) P.push([box(0.05, 0.85, 0.05), DARK, Mx(X + s * 0.17, y + 0.42, Z)]); P.push([box(0.46, 0.05, 0.06), DARK, Mx(X, y + 0.86, Z)], [cyl(0.03, 0.09, 0.14, 12), 0xc89a3a, Mx(X, y + 0.74, Z)], [ball(0.02), 0x4a3a20, Mx(X, y + 0.66, Z)]); return P;
}
