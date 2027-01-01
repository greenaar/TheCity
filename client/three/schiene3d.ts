// [Smaller download] Part of what only a grown town needs (stadt.ts): [Telephone] wires, [Moving pictures] bulbs, [Tram].
import * as THREE from "three";
import type { Building, RailLeg, TramView, WorldMap } from "../../shared/protocol.ts";
import { Mx, box, cyl, type Part } from "./bits.ts";
import { steps, type Step } from "./bahn3d.ts";
import { CREAM, DARK, type H, IRON, LIE, ball } from "./strasse3d.ts";

/** a sagging wire as short straight pieces */
function wire(P: Part[], a: THREE.Vector3, b: THREE.Vector3, sag: number, r = 0.005, col = 0x2a2826) { const L = a.distanceTo(b), n = Math.max(2, Math.min(9, Math.round(L * 0.8))), at = (t: number) => a.clone().lerp(b, t).setY(a.y + (b.y - a.y) * t - sag * 4 * t * (1 - t)); for (let i = 0; i < n; i++) { const p = at(i / n), q = at((i + 1) / n), d = q.clone().sub(p); P.push([cyl(r, r, d.length(), 3), col, new THREE.Matrix4().compose(p.clone().add(q).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, 1, 1))]); } }
const roof = (b: Building, h: H) => h(b.x + b.w / 2, b.y + b.h / 2) + (b.kind === "house" ? 0.95 + ((b.stufe ?? 1) - 1) * 0.4 : 1.25);
/** from the frame on the exchange to a bracket on every house with a telephone; a pole wherever the span is long */
export function phoneLines(x: Building, L: Building[], h: H, B: Building[], dead: boolean, wet?: (x: number, z: number) => boolean): Part[] {
  const P: Part[] = [], from = new THREE.Vector3(x.x + x.w / 2, h(x.x + x.w / 2, x.y + x.h / 2) + 2, x.y + x.h / 2), free = (px: number, pz: number) => !wet?.(px, pz) && !B.some((b) => px > b.x - 0.15 && px < b.x + b.w + 0.15 && pz > b.y - 0.15 && pz < b.y + b.h + 0.15);
  for (const b of L) {
    const to = new THREE.Vector3(b.x + b.w / 2, roof(b, h) + 0.3, b.y + b.h / 2), d = Math.hypot(to.x - from.x, to.z - from.z), n = Math.floor(d / 6); P.push([cyl(0.013, 0.013, 0.42, 6), IRON, Mx(to.x, to.y - 0.16, to.z)], [cyl(0.014, 0.022, 0.05, 7), 0xf4f6f4, Mx(to.x, to.y + 0.05, to.z)]); let last = from;
    for (let i = 1; i <= n; i++) { const t = i / (n + 1); let q: [number, number] | undefined; for (const o of [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2]) { const px = from.x + (to.x - from.x) * t - (to.z - from.z) / d * o, pz = from.z + (to.z - from.z) * t + (to.x - from.x) / d * o; if (free(px, pz)) { q = [px, pz]; break; } } if (!q) continue; const y = h(q[0], q[1]); P.push([cyl(0.022, 0.034, 1.9, 7), DARK, Mx(q[0], y + 0.95, q[1])], [box(0.26, 0.026, 0.026), DARK, Mx(q[0], y + 1.76, q[1], 0, Math.atan2(-(to.z - from.z), to.x - from.x) + LIE)], [cyl(0.012, 0.02, 0.05, 6), 0xf4f6f4, Mx(q[0], y + 1.93, q[1])]); const v = new THREE.Vector3(q[0], y + 1.95, q[1]); wire(P, last, v, dead ? 0.5 : 0.14); last = v; }
    wire(P, last, to, dead ? 0.4 : 0.12);
  } return P;
}
const asLeg = (v: TramView): RailLeg => ({ path: v.path } as unknown as RailLeg);
/** the line as a chain of points; index k on the server's path → place on the chain */
export function tramChain(v: TramView, h: H, map: WorldMap | null | undefined): { S: Step[]; at: number[] } { const S = steps(asLeg(v), v.path.length / 2, h, map), at: number[] = []; let j = 0; for (let i = 0; i < v.path.length / 2; i++) { const x = v.path[i * 2]! + 0.5, z = v.path[i * 2 + 1]! + 0.5; let best = j, m = Infinity; for (let k = j; k < Math.min(S.length, j + 9); k++) { const d = Math.hypot(S[k]!.x - x, S[k]!.z - z); if (d < m) { m = d; best = k; } } at.push(j = best); } return { S, at }; }
/** grooved rails flush with the road, the wire above them on poles, a sign at each stop */
export function tramTrack(v: TramView, h: H, map: WorldMap | null | undefined, B: Building[]): Part[] {
  const P: Part[] = [], { S, at } = tramChain(v, h, map), end = at[Math.max(0, Math.min(at.length, v.laid) - 1)] ?? 0;
  for (let i = 1; i <= end; i++) { const a = S[i - 1]!, b = S[i]!, L = Math.hypot(b.x - a.x, b.z - a.z); if (L < 0.01) continue; const yaw = Math.atan2(-(b.z - a.z), b.x - a.x), tilt = Math.atan2(b.y - a.y, L), nx = -(b.z - a.z) / L, nz = (b.x - a.x) / L, x = (a.x + b.x) / 2, z = (a.z + b.z) / 2, y = (a.y + b.y) / 2; for (const s of [-1, 1]) { const o = new THREE.Matrix4().compose(new THREE.Vector3(x + nx * s * 0.15, y + 0.032, z + nz * s * 0.15), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, tilt, "YZX")), new THREE.Vector3(1, 1, 1)); P.push([box(L + 0.03, 0.03, 0.062), 0x4a4640, o], [box(L + 0.03, 0.036, 0.024), 0xb4b8c0, o]); } }
  const free = (px: number, pz: number) => !B.some((b) => px > b.x - 0.05 && px < b.x + b.w + 0.05 && pz > b.y - 0.05 && pz < b.y + b.h + 0.05), T: THREE.Vector3[] = [], M = v.path.length / 2;
  if (v.laid >= M) { for (let i = 0; i < M; i += i + 4 < M || i === M - 1 ? 4 : M - 1 - i) { const s = S[at[i]!]!; let side = 0; for (const q of [0.62, -0.62, 0.8, -0.8]) if (free(s.x - s.dz * q, s.z + s.dx * q)) { side = q; break; } const top = new THREE.Vector3(s.x, s.y + 1.12, s.z); T.push(top); if (!side) continue; const x = s.x - s.dz * side, z = s.z + s.dx * side, y = h(x, z); P.push([cyl(0.02, 0.032, 1.36, 8), 0x2f4a42, Mx(x, y + 0.68, z)], [box(Math.abs(side) + 0.04, 0.018, 0.018), 0x2f4a42, Mx((x + s.x) / 2, s.y + 1.2, (z + s.z) / 2, 0, Math.atan2(-(s.z - z), s.x - x))], [ball(0.03, 8, 6), 0xd8a840, Mx(x, y + 1.38, z)]); if (i === M - 1) break; }
    // the wire follows the chain, so that it stays above the rails in the bends
    for (let i = 1; i < S.length; i++) { const a = S[i - 1]!, b = S[i]!; if (Math.hypot(a.x - b.x, a.z - b.z) < 0.02) continue; wire(P, new THREE.Vector3(a.x, a.y + 1.13, a.z), new THREE.Vector3(b.x, b.y + 1.13, b.z), 0, 0.006, 0x4a3020); } }
  for (const k of v.stops) { if (k >= v.laid) continue; const s = S[at[k]!]!; let side = 0; for (const q of [-0.5, 0.5, -0.7, 0.7]) if (free(s.x - s.dz * q, s.z + s.dx * q)) { side = q; break; } if (!side) continue; const x = s.x - s.dz * side + s.dx * 0.3, z = s.z + s.dx * side + s.dz * 0.3, y = h(x, z), r = Math.atan2(-s.dz, s.dx); P.push([cyl(0.014, 0.018, 0.86, 7), 0x2f4a42, Mx(x, y + 0.43, z)], [cyl(0.1, 0.1, 0.02, 18), 0xf0c83c, new THREE.Matrix4().makeTranslation(x, y + 0.9, z).multiply(Mx(0, 0, 0, 0, r)).multiply(Mx(0, 0, 0, LIE))], [box(0.1, 0.08, 0.026), 0x2f6a4a, Mx(x, y + 0.9, z, 0, r)]); }
  return P;
}
/** the car, towards +x and the same at both ends: green and cream, open platforms, a trolley pole */
export function car(): Part[] {
  const G = 0x2f6a4a, P: Part[] = [[box(0.98, 0.05, 0.3), DARK, Mx(0, 0.14, 0)], [box(0.7, 0.17, 0.32), G, Mx(0, 0.25, 0)], [box(0.71, 0.025, 0.33), 0xd8a840, Mx(0, 0.345, 0)], [box(0.68, 0.2, 0.3), 0xffe8b8, Mx(0, 0.45, 0)], [box(1.02, 0.03, 0.38), 0xe8dcc0, Mx(0, 0.575, 0)], [box(0.62, 0.05, 0.22), 0xd0c4a8, Mx(0, 0.61, 0)], [cyl(0.05, 0.05, 0.04, 12), IRON, Mx(0, 0.65, 0)], [cyl(0.009, 0.009, 0.56, 5), IRON, Mx(-0.2, 0.86, 0, 0, 0, 0.82)], [cyl(0.02, 0.02, 0.03, 9), 0xc87a3c, Mx(-0.4, 1.05, 0, LIE)], [cyl(0.055, 0.055, 0.02, 16), 0xf0c83c, Mx(0, 0.25, 0.166, LIE)], [cyl(0.055, 0.055, 0.02, 16), 0xf0c83c, Mx(0, 0.25, -0.166, LIE)]];
  for (const s of [-1, 1]) { for (let i = 0; i < 6; i++) P.push([box(0.024, 0.21, 0.02), CREAM, Mx(-0.34 + i * 0.136, 0.455, s * 0.156)]); for (const e of [-1, 1]) P.push([box(0.02, 0.38, 0.02), 0xd8a840, Mx(e * 0.48, 0.38, s * 0.14)]); }
  for (const e of [-1, 1]) { P.push([box(0.02, 0.18, 0.3), G, Mx(e * 0.48, 0.25, 0)], [cyl(0.032, 0.032, 0.03, 12), 0xfff4c0, Mx(e * 0.5, 0.27, 0, 0, 0, LIE)], [box(0.025, 0.045, 0.34), 0x9a2f34, Mx(e * 0.52, 0.12, 0)], [cyl(0.012, 0.012, 0.14, 6), 0xd8a840, Mx(e * 0.42, 0.33, 0)], [cyl(0.03, 0.03, 0.012, 12), 0xd8a840, Mx(e * 0.42, 0.4, 0)]); for (const s of [-1, 1]) P.push([cyl(0.07, 0.07, 0.02, 14), IRON, Mx(e * 0.2, 0.07, s * 0.15, LIE)]); }
  return P;
}
/** the lights on the canopy of the picture house, in its local frame (front = +z); every other one glows, so two of these take turns */
export function bulbs(odd: 0 | 1): Part[] { const P: Part[] = []; for (let i = odd; i < 15; i += 2) P.push([ball(0.026, 7, 5), 0xffe890, Mx(-0.77 + i * 0.11, 0.78, 0)]); return P; }
