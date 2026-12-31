// [Wash day] [Kite day] [Chimney sweep] [Signal tower] What these expansions show outside their houses (werk3d.ts, `eleventh`).
import * as THREE from "three";
import type { Building, WorldMap } from "../../shared/protocol.ts";
import { Mx, box, cyl, type Part } from "./bits.ts";

/** the lamp in the local frame of the signal tower */
export const LAMP = { x: -0.28, y: 2.62, z: -0.22 };
const WOOD = 0x9a7a54, DARK = 0x5e4028, WHITE = [0xfaf8f0, 0xf0ece0, 0xe8eef4], PINK = [0xf4a8b8, 0xf0909c, 0xf8c0c8], CLOTH = [0x4a6a9a, 0xb8483a, 0x6a8a4a, 0xd8a840, 0x7a5a8a];

/** four long lines with sheets, shirts and socks; the origin is the middle. A red sock hangs there, too */
export function washing(pink: boolean): Part[] {
  const P: Part[] = [], L = 3.1; for (let r = 0; r < 4; r++) {
    const z = (r - 1.5) * 0.62; for (const s of [-1, 1]) P.push([cyl(0.028, 0.034, 0.98, 7), DARK, Mx(s * L / 2, 0.49, z)], [box(0.03, 0.03, 0.2), WOOD, Mx(s * L / 2, 0.93, z)]); for (let i = 0; i < 6; i++) P.push([cyl(0.006, 0.006, L / 6 + 0.01, 4), 0xe8dcc0, Mx(-L / 2 + (i + 0.5) * L / 6, 0.92 - Math.sin((i + 0.5) / 6 * Math.PI) * 0.06, z, 0, 0, Math.PI / 2 + (i - 2.5) * -0.02)]);
    let x = -L / 2 + 0.16, k = r * 3; while (x < L / 2 - 0.3) {
      const kind = (k * 7 + r) % 4, w = kind === 0 ? 0.52 : kind === 1 ? 0.24 : kind === 2 ? 0.3 : 0.09, y = 0.91 - Math.sin((x + w / 2 + L / 2) / L * Math.PI) * 0.06, pale = (pink ? PINK : WHITE)[k % 3]!, col = kind === 0 || kind === 1 && k % 2 ? pale : pink && k % 3 ? PINK[k % 3]! : CLOTH[k % 5]!, h = kind === 0 ? 0.6 : kind === 3 ? 0.17 : 0.3, sway = Math.sin(k * 1.7) * 0.1;
      if (kind === 0) for (let q = 0; q < 4; q++) P.push([box(w / 4 + 0.004, h, 0.012), col, Mx(x + (q + 0.5) * w / 4, y - h / 2, z + Math.sin(q * 1.6 + k) * 0.022 + 0.02, sway, Math.cos(q * 1.6 + k) * 0.25, 0)]);
      else if (kind === 3) { const c = k % 7 === 3 ? 0xd02028 : col; P.push([box(0.045, h, 0.016), c, Mx(x + 0.04, y - h / 2, z)], [box(0.085, 0.045, 0.018), c, Mx(x + 0.06, y - h, z)]); }
      else { P.push([box(w, h, 0.03), col, Mx(x + w / 2, y - h / 2, z, sway)]); if (kind === 1) for (const s of [-1, 1]) P.push([box(0.075, 0.2, 0.028), col, Mx(x + w / 2 + s * (w / 2 + 0.03), y - 0.11, z, sway, 0, s * 0.35)]); else P.push([box(0.03, h * 0.55, 0.034), 0x5a4a3a, Mx(x + w / 2, y - h * 0.74, z + 0.002, sway)]); }
      for (const s of kind === 3 ? [0.04] : [0.03, w - 0.03]) P.push([box(0.014, 0.05, 0.026), 0xd8b078, Mx(x + s, y + 0.004, z)]); x += w + 0.1 + (k % 3) * 0.04; k++;
    }
  }
  for (const [x, z] of [[-1.85, 0.3], [1.8, -0.5]] as const) { P.push([cyl(0.17, 0.13, 0.15, 12), 0xb08850, Mx(x, 0.075, z)]); for (let i = 0; i < 4; i++) P.push([new THREE.SphereGeometry(0.075, 8, 6), pink ? PINK[i % 3]! : WHITE[i % 3]!, Mx(x + Math.cos(i * 1.6) * 0.06, 0.16, z + Math.sin(i * 1.6) * 0.06)]); } return P;
}
/** a ladder that leans towards -z, a brush, a bucket of soot and the black hat */
export function sweepThings(h: number): Part[] {
  const P: Part[] = [], T = 0.24, L = h / Math.cos(T); for (const s of [-1, 1]) P.push([box(0.028, L, 0.028), WOOD, Mx(s * 0.1, h / 2, -Math.tan(T) * h / 2, -T)]); for (let i = 1; i < L / 0.15; i++) { const y = i * 0.15 * Math.cos(T); if (y < h) P.push([box(0.2, 0.022, 0.022), 0x86694a, Mx(0, y, -Math.tan(T) * y, -T)]); }
  P.push([cyl(0.009, 0.009, 0.8, 5), DARK, Mx(0.24, 0.42, -0.02, -0.14)], [new THREE.SphereGeometry(0.085, 10, 6), 0x1c1a1a, Mx(0.24, 0.83, -0.08)], [cyl(0.075, 0.058, 0.13, 12), 0x55585e, Mx(-0.26, 0.065, 0.06)], [cyl(0.066, 0.066, 0.01, 12), 0x141212, Mx(-0.26, 0.132, 0.06)]); return P;
}
/** a kite that has caught on something: tilted, its tail wound round the spire */
export function caught(): Part[] { const P: Part[] = [], g = new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(new Float32Array([0, 0.3, 0, -0.2, 0.06, 0.02, 0, 0, 0.04, 0, 0.3, 0, 0, 0, 0.04, 0.2, 0.06, 0.02, -0.2, 0.06, 0.02, 0, -0.32, 0, 0, 0, 0.04, 0, 0, 0.04, 0, -0.32, 0, 0.2, 0.06, 0.02]), 3)); P.push([g, 0xe04a3a, Mx(0, 0, 0, 0, 0, 0.5)]); for (let i = 0; i < 7; i++) P.push([box(0.075, 0.035, 0.01), i % 2 ? 0xf0c848 : 0x3a7ac8, Mx(0.17 + Math.sin(i * 1.1) * 0.08, -0.32 - i * 0.075, 0.02 + Math.cos(i * 1.1) * 0.05, 0, i * 0.5, i * 0.7)]); return P; }
/** the beam of the signal tower: two long cones that turn */
export function beam(): THREE.Mesh {
  const g = new THREE.BufferGeometry(), V: number[] = [], A: number[] = [], N = 12, L = 9, r0 = 0.07, r1 = 0.75; for (const s of [-1, 1]) for (let i = 0; i < N; i++) { const a = i / N * Math.PI * 2, b = (i + 1) / N * Math.PI * 2, p = (r: number, t: number, x: number) => [s * x, Math.sin(t) * r, Math.cos(t) * r]; const q = [p(r0, a, 0.16), p(r0, b, 0.16), p(r1, b, L), p(r0, a, 0.16), p(r1, b, L), p(r1, a, L)]; q.forEach((v, k) => { V.push(...v); const e = k === 0 || k === 1 || k === 3 ? 0.085 : 0; A.push(1, 0.82, 0.5, e); }); }
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(V), 3)); g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(A), 4)); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })); m.frustumCulled = false; m.renderOrder = 4; return m;
}
/** free tiles as near as possible for the lines: four by three, or three by two for short ones (`k` = size), not on `rails` (x, y, x, y …) and not across a fence */
export function dryGround(m: WorldMap, B: Building[], x: number, y: number, rails: number[] = []): { x: number; z: number; k: number } | undefined {
  const W = m.width, no = new Map<number, boolean>(); for (let i = 0; i + 1 < rails.length; i += 2) no.set(rails[i + 1]! * W + rails[i]!, true); const fence = new Set((m.fences?.edges ?? []).map((e) => e >> 2));
  const taken = (i: number) => { const a = i % W, b = (i / W) | 0, t = m.terrain[i]; return t !== "grass" && t !== "meadow" && t !== "sand" || B.some((q) => a >= q.x && b >= q.y && a < q.x + q.w && b < q.y + q.h); }, full = (i: number) => { let v = no.get(i); if (v === undefined) no.set(i, v = taken(i)); return v; };
  for (const [w, h, R, k] of [[4, 3, 9, 1], [3, 2, 20, 0.72], [4, 3, 26, 1]] as const) { let best: { x: number; z: number; k: number } | undefined, d = 1e9; for (let b = -R; b <= R; b++) for (let a = -R; a <= R; a++) { const X = x + a, Y = y + b, q = a * a + b * b; if (q >= d || X < 1 || Y < 1 || X + w >= W || Y + h >= m.height) continue; let ok = true; for (let v = 0; v < h && ok; v++) for (let u = 0; u < w; u++) if (full((Y + v) * W + X + u) || v > 0 && fence.has(((Y + v) * W + X + u) * 2) || u > 0 && fence.has(((Y + v) * W + X + u) * 2 + 1)) { ok = false; break; } if (ok) { d = q; best = { x: X + w / 2, z: Y + h / 2, k }; } } if (best) return best; }
  return undefined;
}
