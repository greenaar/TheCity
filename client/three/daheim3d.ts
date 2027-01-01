// [Homes] [Allotments] [Flea market] [Radio] [Motor car] What these expansions show outside their houses (werk3d.ts, `eighth`).
import * as THREE from "three";
import { Mx, box, cyl, type Part } from "./bits.ts";

export const WOOD = 0x9a7a54, DARK = 0x5e4028, IRON = 0x3a3a40, GOLD = 0xd8a840, SKIN = 0xf0c8a0, LIE = Math.PI / 2, ball = (r: number, a = 10, b = 7) => new THREE.SphereGeometry(r, a, b);
/** a ladder against the eaves (+z = away from the wall), a bucket, a pile of tiles */
export function ladder(): Part[] { const P: Part[] = [], t = -0.26; for (const s of [-0.09, 0.09]) P.push([box(0.022, 1.05, 0.022), WOOD, Mx(s, 0.51, 0, t)]); for (let i = 0; i < 8; i++) { const y = 0.08 + i * 0.125; P.push([box(0.18, 0.016, 0.016), 0xb89468, Mx(0, y, -(y - 0.51) * Math.tan(-t) , t)]); } P.push([cyl(0.055, 0.042, 0.09, 12), 0x8a8f96, Mx(0.26, 0.045, 0.06)]); for (let i = 0; i < 4; i++) P.push([box(0.13, 0.018, 0.09), i % 2 ? 0xb8583c : 0xc86a48, Mx(-0.27, 0.012 + i * 0.02, 0.05, 0, i * 0.12)]); return P; }
/** one pumpkin with ribs, a stalk and two leaves; radius 1 */
export function pumpkin(): Part[] { const P: Part[] = []; for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; P.push([ball(0.62, 9, 7).scale(1, 1.12, 1), i % 2 ? 0xe88428 : 0xf0963a, Mx(Math.cos(a) * 0.42, 0.62, Math.sin(a) * 0.42)]); } P.push([cyl(0.08, 0.14, 0.36, 7), 0x6a7a3a, Mx(0.04, 1.4, 0, 0, 0, -0.3)]); for (const [x, z] of [[1.15, 0.2], [-0.9, -0.75]] as const) P.push([ball(0.45, 8, 5).scale(1, 0.2, 0.8), 0x4a8a42, Mx(x, 0.16, z)]); return P; }
/** a blanket or a table full of other people's treasures; k = which */
export function treasures(k: number): Part[] {
  const C = [0x8a4aa8, 0x3a7a8a, 0xc85a2a, 0x4a7a4a, 0xb03a48, 0x4a5ab8][k % 6]!, tab = k % 2 === 1, y = tab ? 0.3 : 0.012, P: Part[] = [[box(0.92, 0.014, 0.52), C, Mx(0, y, 0)], [box(0.92, 0.015, 0.05), 0xf0e0b8, Mx(0, y, 0.18)], [box(0.92, 0.015, 0.05), 0xf0e0b8, Mx(0, y, -0.18)]]; if (tab) { P.push([box(0.88, 0.02, 0.48), WOOD, Mx(0, y - 0.018, 0)]); for (const a of [-1, 1]) for (const b of [-1, 1]) P.push([box(0.03, 0.28, 0.03), DARK, Mx(a * 0.4, 0.14, b * 0.2)]); }
  const at = (x: number, z: number, h: number, q: number, ry = 0) => Mx(x, y + h, z, 0, ry), T: (() => void)[] = [
    () => { P.push([cyl(0.05, 0.035, 0.1, 12), 0xd8e0e8, at(-0.34, 0.06, 0.06, 0)], [new THREE.TorusGeometry(0.026, 0.007, 5, 10), 0xd8e0e8, at(-0.29, 0.06, 0.06, 0)]); },
    () => { P.push([box(0.13, 0.16, 0.02), GOLD, Mx(-0.16, y + 0.085, -0.12, -0.25)], [box(0.095, 0.12, 0.022), 0x6a9ab8, Mx(-0.16, y + 0.087, -0.118, -0.25)]); },
    () => { for (let i = 0; i < 4; i++) P.push([box(0.12, 0.022, 0.085), [0x9a2f34, 0x2f5a7a, 0x4a7a4a, 0xc89a3c][i]!, at(0.03, 0.08, 0.018 + i * 0.023, 0, i * 0.2)]); },
    () => { P.push([cyl(0.09, 0.09, 0.008, 16), 0x3a2c24, at(0.2, -0.06, 0.012, 0)], [cyl(0.048, 0.054, 0.07, 14), 0x3a2c24, at(0.2, -0.06, 0.05, 0)], [cyl(0.055, 0.055, 0.014, 14), 0xc8392c, at(0.2, -0.06, 0.026, 0)]); },
    () => { P.push([cyl(0.07, 0.07, 0.012, 14), 0xc87a3c, at(0.36, 0.1, 0.012, 0)], [cyl(0.03, 0.05, 0.02, 12), 0xc87a3c, at(0.36, 0.1, 0.03, 0)], [cyl(0.008, 0.008, 0.15, 6), 0xc87a3c, at(0.36, 0.1, 0.11, 0)], [ball(0.02, 7, 5), 0xffe8a0, at(0.36, 0.1, 0.19, 0)]); },
    () => { P.push([box(0.09, 0.1, 0.06), 0x8a5a34, at(0.36, -0.14, 0.055, 0, 0.4)], [cyl(0.03, 0.03, 0.062, 12), 0xf4ecd0, Mx(0.36, y + 0.065, -0.14, LIE, 0, 0)]); },
    () => { for (const s of [-1, 1]) P.push([box(0.05, 0.035, 0.1), 0x5a3a22, at(-0.02 + s * 0.035, -0.12, 0.022, 0)], [box(0.045, 0.07, 0.04), 0x5a3a22, at(-0.02 + s * 0.035, -0.15, 0.06, 0)]); }];
  for (let i = 0; i < 5; i++) T[(i * 2 + k) % T.length]!(); P.push([box(0.3, 0.2, 0.22), 0xb08a5a, Mx(0.66, 0.1, -0.1, 0, 0.3)], [box(0.31, 0.02, 0.04), DARK, Mx(0.66, 0.15, 0, 0, 0.3)]); return P;
}
