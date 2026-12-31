// [Railway] Track and train (werk3d.ts draws them): rails with sleepers that bend round corners, a trestle over water, pegs where no rail lies yet, signals at
// level crossings, and a small train that runs to and fro. The whole track is one mesh, each vehicle another one.
import * as THREE from "three";
import type { RailLeg, RailView, WorldMap } from "../../shared/protocol.ts";
import { Mx, box, cyl, type Part } from "./bits.ts";

type H = (x: number, z: number) => number;
const DARK = 0x3a2a20, GOLD = 0xd8a840, IRON = 0x54565c, BED = 0x9a9080, TIE = 0x6a4a32;
export interface Step { x: number; y: number; z: number; /** direction of travel */ dx: number; dz: number; wet: boolean; road: boolean }
/** the line as a chain of points a few steps per tile, round in the corners; n = how many tiles of it */
export function steps(l: RailLeg, n: number, h: H, map: WorldMap | null | undefined): Step[] {
  const N = l.path.length / 2, P = (i: number) => ({ x: l.path[i * 2]! + 0.5, z: l.path[i * 2 + 1]! + 0.5 }), ter = (i: number) => map?.terrain[l.path[i * 2 + 1]! * map.width + l.path[i * 2]!], wet = Array.from({ length: N }, (_, i) => ter(i) === "water"), out: Step[] = [];
  /** [Crossings] through the hill the line runs from mouth to mouth, and the hill hides it */ const bore = new Set((map?.tunnels ?? []).flatMap((t) => t.tiles)), dark = Array.from({ length: N }, (_, i) => bore.has(l.path[i * 2 + 1]! * (map?.width ?? 0) + l.path[i * 2]!));
  // over water the height runs level from bank to bank
  const Y = Array.from({ length: N }, (_, i) => h(P(i).x, P(i).z)); for (let i = 0; i < N; i++) if (wet[i]) { let a = i - 1, b = i; while (b < N && wet[b]) b++; const p = Y[a] ?? Y[b] ?? Y[i]!, q = Y[b] ?? p; for (let k = i; k < b; k++) Y[k] = Math.max(Y[k]!, p + (q - p) * (k - a) / (b - a)) + 0.03; i = b; }
  for (let i = 0; i < N; i++) if (dark[i]) { let b = i; while (b < N && dark[b]) b++; const p = Y[i - 1] ?? Y[i]!, q = Y[b] ?? p; for (let k = i; k < b; k++) Y[k] = p + (q - p) * (k - i + 1) / (b - i + 1); i = b; }
  for (let i = 0; i < Math.min(n, N); i++) {
    const c = P(i), p = i ? P(i - 1) : c, q = i < N - 1 ? P(i + 1) : c, a = { x: (p.x + c.x) / 2, z: (p.z + c.z) / 2 }, b = { x: (q.x + c.x) / 2, z: (q.z + c.z) / 2 }, ya = (Y[i]! + (Y[i - 1] ?? Y[i]!)) / 2, yb = (Y[i]! + (Y[i + 1] ?? Y[i]!)) / 2, bend = i > 0 && i < N - 1 && p.x !== q.x && p.z !== q.z, m = bend ? 5 : 2;
    for (let k = out.length ? 1 : 0; k <= m; k++) { const t = k / m, u = 1 - t, dx = 2 * u * (c.x - a.x) + 2 * t * (b.x - c.x), dz = 2 * u * (c.z - a.z) + 2 * t * (b.z - c.z), L = Math.hypot(dx, dz) || 1; out.push({ x: u * u * a.x + 2 * u * t * c.x + t * t * b.x, z: u * u * a.z + 2 * u * t * c.z + t * t * b.z, y: u * u * ya + 2 * u * t * Y[i]! + t * t * yb, dx: dx / L, dz: dz / L, wet: wet[i]!, road: ter(i) === "road" }); }
  }
  return out;
}
/** rails, sleepers and gravel for one line */
export function track(l: RailLeg, v: RailView, h: H, map: WorldMap | null | undefined): Part[] {
  const P: Part[] = [], S = steps(l, l.laid, h, map); let next = 0.1, run = 0;
  for (let i = 1; i < S.length; i++) {
    const a = S[i - 1]!, b = S[i]!, dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz); if (L < 0.01) continue; const yaw = Math.atan2(-dz, dx), tilt = Math.atan2(b.y - a.y, L), x = (a.x + b.x) / 2, z = (a.z + b.z) / 2, y = (a.y + b.y) / 2, on = (u: number, w: number, up: number) => new THREE.Matrix4().compose(new THREE.Vector3(x + dx / L * u - dz / L * w, y + up + Math.tan(tilt) * u, z + dz / L * u + dx / L * w), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, tilt, "YZX")), new THREE.Vector3(1, 1, 1));
    if (!b.wet) P.push([box(L + 0.03, 0.05, 0.6), b.road ? 0xb0a48e : BED, on(0, 0, 0.022)]); for (const s of [-1, 1]) P.push([box(L + 0.02, 0.032, 0.026), 0x8e9098, on(0, s * 0.15, 0.094)]);
    for (; next < run + L; next += 0.21) P.push([box(0.075, 0.026, 0.46), b.road ? 0x8a6a4a : TIE, on(next - run - L / 2, 0, 0.062)]); run += L;
    if (b.wet && i % 2) for (const s of [-1, 1]) { P.push([cyl(0.028, 0.034, 0.6, 6), DARK, on(0, s * 0.2, -0.24)], [box(0.03, 0.03, 0.5), DARK, on(0, 0, -0.02)]); } if (b.wet) for (const s of [-1, 1]) P.push([box(L + 0.02, 0.04, 0.05), TIE, on(0, s * 0.2, 0.03)]);
    if (v.signals && b.road && !a.road) for (const s of [-1, 1]) { P.push([cyl(0.014, 0.016, 0.5, 6), 0xf4f0e4, on(-0.3, s * 0.42, 0.25)], [box(0.02, 0.05, 0.22), 0xc8392c, on(-0.3, s * 0.42, 0.47)], [box(0.022, 0.05, 0.07), 0xf4f0e4, on(-0.3, s * 0.42, 0.47)]); }
  }
  // the end of the line: a buffer stop, or pegs with ribbons on the tiles that still wait
  const e = S.at(-1); if (e && l.laid * 2 >= l.path.length) P.push([box(0.08, 0.2, 0.5), DARK, Mx(e.x, e.y + 0.16, e.z, 0, Math.atan2(-e.dz, e.dx))], [box(0.085, 0.06, 0.5), 0xc8392c, Mx(e.x, e.y + 0.2, e.z, 0, Math.atan2(-e.dz, e.dx))]);
  for (let i = l.laid; i * 2 < l.path.length; i++) { const x = l.path[i * 2]! + 0.5, z = l.path[i * 2 + 1]! + 0.5, y = h(x, z); P.push([box(0.02, 0.3, 0.02), 0x9a7a54, Mx(x, y + 0.15, z)], [box(0.1, 0.05, 0.008), 0xd8402c, Mx(x + 0.05, y + 0.26, z, 0, i)]); }
  if (v.signals && S.length > 6) { const s = S[4]!; P.push([cyl(0.016, 0.022, 0.95, 8), IRON, Mx(s.x - s.dz * 0.44, s.y + 0.47, s.z + s.dx * 0.44)], [box(0.26, 0.05, 0.016), 0xc8392c, Mx(s.x - s.dz * 0.44 + 0.13, s.y + 0.88, s.z + s.dx * 0.44, 0, 0, 0.5)], [new THREE.SphereGeometry(0.03, 8, 6), GOLD, Mx(s.x - s.dz * 0.44, s.y + 0.97, s.z + s.dx * 0.44)]); }
  return P;
}
const wheel = (P: Part[], x: number, r: number, col = 0x8a2f2a) => { for (const s of [-1, 1]) { P.push([new THREE.TorusGeometry(r, 0.014, 6, 16), IRON, Mx(x, r, s * 0.15)], [cyl(r * 0.92, r * 0.92, 0.014, 14), col, Mx(x, r, s * 0.15, Math.PI / 2)], [cyl(0.02, 0.02, 0.03, 8), GOLD, Mx(x, r, s * 0.165, Math.PI / 2)]); } };
/** the locomotive, towards +x */
export function loco(red = false): Part[] {
  const G = red ? 0xb02a2a : 0x2f6a4a, P: Part[] = [[box(0.62, 0.05, 0.26), 0x8a2f2a, Mx(0, 0.15, 0)], [cyl(0.105, 0.105, 0.36, 18), G, Mx(0.08, 0.3, 0, 0, 0, Math.PI / 2)], [cyl(0.112, 0.112, 0.05, 18), DARK, Mx(0.27, 0.3, 0, 0, 0, Math.PI / 2)], [cyl(0.03, 0.036, 0.16, 12), DARK, Mx(0.22, 0.46, 0)], [cyl(0.056, 0.034, 0.06, 12), DARK, Mx(0.22, 0.56, 0)], [new THREE.SphereGeometry(0.046, 12, 8), GOLD, Mx(0.06, 0.41, 0)], [cyl(0.01, 0.014, 0.08, 6), GOLD, Mx(-0.03, 0.43, 0)], [box(0.2, 0.26, 0.27), G, Mx(-0.2, 0.31, 0)], [box(0.26, 0.025, 0.33), DARK, Mx(-0.2, 0.5, 0)], [cyl(0.03, 0.03, 0.04, 10), 0xffe8a0, Mx(0.3, 0.36, 0, 0, 0, Math.PI / 2)], [box(0.03, 0.05, 0.3), 0xc8392c, Mx(0.33, 0.14, 0)]];
  for (const x of [-0.02, 0.13]) P.push([cyl(0.109, 0.109, 0.014, 18), GOLD, Mx(x, 0.3, 0, 0, 0, Math.PI / 2)]); for (const s of [-1, 1]) P.push([box(0.09, 0.1, 0.012), 0xffe0a0, Mx(-0.2, 0.38, s * 0.134)], [cyl(0.014, 0.014, 0.05, 6), GOLD, Mx(0.35, 0.14, s * 0.09, 0, 0, Math.PI / 2)], [box(0.3, 0.016, 0.014), 0xc0c4cc, Mx(0.02, 0.09, s * 0.182)]); wheel(P, -0.18, 0.09); wheel(P, 0.03, 0.09); wheel(P, 0.23, 0.06); return P;
}
/** a wagon: charcoal and ore, or passengers */
export function wagon(kind: "ore" | "coach" | "express"): Part[] {
  const P: Part[] = [[box(0.56, 0.04, 0.24), DARK, Mx(0, 0.14, 0)]]; wheel(P, -0.17, 0.065, 0x4a4038); wheel(P, 0.17, 0.065, 0x4a4038); for (const s of [-1, 1]) P.push([box(0.06, 0.03, 0.03), IRON, Mx(s * 0.31, 0.14, 0)]);
  if (kind === "ore") { for (const s of [-1, 1]) P.push([box(0.54, 0.15, 0.02), 0x8a5a3a, Mx(0, 0.23, s * 0.13)], [box(0.02, 0.15, 0.26), 0x8a5a3a, Mx(s * 0.26, 0.23, 0)]); for (let i = 0; i < 9; i++) P.push([new THREE.IcosahedronGeometry(0.06, 0), i % 3 ? 0x6a5a50 : 0xb0663a, Mx(-0.19 + (i % 5) * 0.095, 0.29 + (i % 2) * 0.025, (i % 3 - 1) * 0.065, i, i, 0)]); return P; }
  const fast = kind === "express"; P.push([box(fast ? 0.6 : 0.56, 0.24, 0.27), fast ? 0xb02a2a : 0xb8433a, Mx(0, 0.28, 0)], [box(fast ? 0.61 : 0.57, fast ? 0.13 : 0.06, 0.275), 0xf0e0b8, Mx(0, fast ? 0.32 : 0.2, 0)], [box(0.62, 0.026, 0.33), 0x4a4440, Mx(0, 0.415, 0)]); for (const s of [-1, 1]) for (const x of [-0.19, 0, 0.19]) P.push([box(0.1, 0.1, 0.012), 0xffe8b0, Mx(x, 0.32, s * 0.135)]); return P;
}
/** a spot k steps along the chain */
export function along(S: Step[], k: number): { x: number; y: number; z: number; yaw: number; tilt: number } { const n = S.length - 1, q = Math.max(0, Math.min(n - 1e-4, k)), i = Math.floor(q), u = q - i, a = S[i]!, b = S[i + 1] ?? a, dx = a.dx + (b.dx - a.dx) * u, dz = a.dz + (b.dz - a.dz) * u; return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, z: a.z + (b.z - a.z) * u, yaw: Math.atan2(-dz, dx), tilt: Math.atan2(b.y - a.y, Math.hypot(b.x - a.x, b.z - a.z) || 1) }; }
/** length along the chain up to every point, for an even speed */
export function lengths(S: Step[]): number[] { const L = [0]; for (let i = 1; i < S.length; i++) L.push(L[i - 1]! + Math.hypot(S[i]!.x - S[i - 1]!.x, S[i]!.z - S[i - 1]!.z)); return L; }
export function indexAt(L: number[], d: number): number { let a = 0, b = L.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (L[m]! <= d) a = m; else b = m; } return a + (d - L[a]!) / ((L[b]! - L[a]!) || 1); }
