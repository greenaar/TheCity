// [Crossings] Stepping stones, footbridges, wooden steps, terrace walls and tunnel portals (WorldMap.cross, steps, terraces, tunnels; server/stege.ts).
// Everything is one merged mesh. `Decks` knows how high somebody stands on it: on the planks, on a stone, or down in the tunnel, where the hill itself hides them.
import * as THREE from "three";
import type { WorldMap } from "../../shared/protocol.ts";
import { Mx, box, cyl, type Part } from "./bits.ts";

type H = (x: number, z: number) => number;
interface Span { x: number; z: number; d: 0 | 1; n: number; kind: number; ya: number; yb: number }
const WOOD = 0x9a7a54, DARK = 0x5e4630, STONE = [0x9a9488, 0x867f74, 0xaaa397], ASH = 0xb4ac9c, BLACK = 0x0c0a09;
const lump = (r: number) => new THREE.DodecahedronGeometry(r, 0), hash = (a: number, b: number) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5; return v - Math.floor(v); };

export class Decks {
  spans: Span[] = []; private at = new Map<number, Span>(); private W = 0; private key = "";
  constructor(private h: H, private water: H) {}
  /** one string that changes whenever something was built */
  static key(m: WorldMap | null | undefined) { return m && (m.cross?.length || m.steps?.length || m.terraces?.length || m.tunnels?.length) ? `${m.width},${m.cross?.length ?? 0},${(m.cross ?? []).reduce((a, c) => a + c, 0)},${m.steps?.length ?? 0},${m.terraces?.length ?? 0},${(m.tunnels ?? []).map((t) => `${t.tiles[0]}${t.open ? "o" : ""}`)}` : undefined; }
  set(m: WorldMap | null | undefined) {
    const k = Decks.key(m) ?? ""; if (k === this.key) return; this.key = k; this.spans = []; this.at.clear(); if (!m || !k) return; const W = this.W = m.width, kind = new Map((m.cross ?? []).map((c) => [c >> 2, c & 3])), seen = new Set<number>(), dry = (i: number) => m.terrain[i] !== "water";
    const add = (T: number[], kd: number, d: 0 | 1) => { const a = T[0]!, x = a % W, z = (a / W) | 0, n = T.length, s: Span = { x, z, d, n, kind: kd, ya: d ? this.h(x + 0.5, z - 0.3) : this.h(x - 0.3, z + 0.5), yb: d ? this.h(x + 0.5, z + n + 0.3) : this.h(x + n + 0.3, z + 0.5) }; this.spans.push(s); for (const i of T) this.at.set(i, s); };
    for (const [i, kd] of kind) { if (seen.has(i)) continue; let best: { T: number[]; d: 0 | 1 } | undefined; for (const d of [0, 1] as const) { const st = d ? W : 1; let a = i; while (kind.get(a - st) === kd) a -= st; const T: number[] = []; for (let j = a; kind.get(j) === kd; j += st) T.push(j); if (dry(a - st) && dry(T.at(-1)! + st) && (!best || T.length < best.T.length)) best = { T, d }; } if (!best) continue; for (const j of best.T) seen.add(j); add(best.T, kd, best.d); }
    for (const t of m.tunnels ?? []) if (t.open && straight(t.tiles, W)) { const T = [...t.tiles].sort((a, b) => a - b); add(T, 3, T.length > 1 && T[1]! - T[0]! === W ? 1 : 0); }
  }
  deckAt = (x: number, z: number): number | undefined => {
    if (!this.at.size) return undefined; const s = this.at.get(Math.floor(z) * this.W + Math.floor(x)); if (!s) return undefined; const u = Math.max(0, Math.min(1, ((s.d ? z - s.z : x - s.x) + 0.3) / (s.n + 0.6)));
    return s.kind === 1 ? this.water(x, z) + 0.075 : s.ya + (s.yb - s.ya) * u + (s.kind === 2 ? rise(s) * Math.sin(Math.PI * u) + 0.05 : 0);
  };
}
const straight = (T: number[], W: number) => T.length < 2 || T.every((t, k) => !k || Math.abs(t - T[k - 1]!) === Math.abs(T[1]! - T[0]!)) && [1, W].includes(Math.abs(T[1]! - T[0]!));
const rise = (s: Span) => 0.1 + s.n * 0.03;

export function crossings(m: WorldMap, D: Decks, h: H, water: H): Part[] {
  const P: Part[] = [], W = m.width;
  for (const s of D.spans) {
    if (s.kind === 3) continue; const on = (u: number, w: number, y: number, ry = 0) => (s.d ? Mx(s.x + 0.5 + w, y, s.z + u, 0, ry + Math.PI / 2, 0) : Mx(s.x + u, y, s.z + 0.5 + w, 0, ry, 0)), at = (u: number, w: number): [number, number] => (s.d ? [s.x + 0.5 + w, s.z + u] : [s.x + u, s.z + 0.5 + w]);
    if (s.kind === 1) { const n = Math.round(s.n * 2.6); for (let i = 0; i < n; i++) { const u = (i + 0.5) * s.n / n, w = (i % 2 ? 0.05 : -0.05) + (hash(s.x + i, s.z) - 0.5) * 0.05, [x, z] = at(u, w), r = 0.13 + hash(i, s.x) * 0.035; P.push([cyl(r, r * 1.12, 0.13, 7), STONE[i % 3]!, Mx(x, water(x, z) + 0.01, z, 0, i * 1.3, 0)]); if (i % 3 === 0) P.push([lump(0.05), STONE[(i + 1) % 3]!, Mx(...at3(at(u, w + 0.2), (a, b) => water(a, b) - 0.01), i, i, 0)]); } continue; }
    // a footbridge: planks over two beams, posts, a rail on both sides, and an arch high enough for boats
    const L = s.n + 0.6, y = (u: number) => s.ya + (s.yb - s.ya) * u + rise(s) * Math.sin(Math.PI * u) + 0.03, N = Math.ceil(L / 0.13); for (let i = 0; i < N; i++) { const u = (i + 0.5) / N; P.push([box(0.115, 0.028, 0.46 + (i % 3) * 0.015), i % 4 ? WOOD : 0x8a6c48, on(u * L - 0.3, 0, y(u))]); }
    const M = Math.max(2, Math.round(L / 0.45)); for (let i = 0; i <= M; i++) { const u = i / M, U = u * L - 0.3; for (const e of [-1, 1]) { P.push([box(0.035, 0.36, 0.035), DARK, on(U, e * 0.24, y(u) + 0.15)]); if (i < M) { const v = (i + 1) / M, a = y(u), b = y(v), len = Math.hypot(L / M, b - a), t = Math.atan2(b - a, L / M), q = (a + b) / 2, Q = (u + v) / 2 * L - 0.3; for (const k of [0.31, 0.17]) P.push([box(len, 0.022, 0.026).applyMatrix4(new THREE.Matrix4().makeRotationZ(t)), k > 0.2 ? WOOD : 0x86694a, on(Q, e * 0.24, q + k)]); P.push([box(len, 0.05, 0.05).applyMatrix4(new THREE.Matrix4().makeRotationZ(t)), DARK, on(Q, e * 0.16, q - 0.04)]); } } if (i && i < M && s.n > 1) { const [x, z] = at(U, 0), low = h(x, z), top = y(u) - 0.05; for (const e of [-1, 1]) P.push([cyl(0.03, 0.035, Math.max(0.1, top - low), 7), DARK, on(U, e * 0.17, (top + low) / 2)]); } }
  }
  // steps: logs across the slope, held by two pegs
  for (const c of m.steps ?? []) { const i = c >> 1, d = c & 1, x = i % W, z = (i / W) | 0; for (let k = 0; k < 4; k++) { const u = 0.125 + k * 0.25, X = d ? x + 0.5 : x + u, Z = d ? z + u : z + 0.5, y = h(X, Z), ry = d ? 0 : Math.PI / 2; P.push([box(0.62, 0.07, 0.075), k % 2 ? WOOD : 0x86694a, Mx(X, y + 0.025, Z, 0, ry, 0)]); for (const e of [-0.24, 0.24]) P.push([cyl(0.013, 0.013, 0.12, 5), DARK, Mx(d ? X + e : X + 0.05, y + 0.03, d ? Z + 0.05 : Z + e)]); } }
  // terraces: a dry stone wall wherever the ground drops
  for (const i of m.terraces ?? []) { const x = i % W, z = (i / W) | 0, a = h(x + 0.5, z + 0.5); for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) { const b = h(x + 0.5 + dx, z + 0.5 + dz), f = a - b; if (f < 0.05) continue; const X = x + 0.5 + dx * 0.5, Z = z + 0.5 + dz * 0.5, H = f + 0.05; for (let k = 0; k < 4; k++) for (let r = 0; r < Math.max(1, Math.round(H / 0.075)); r++) { const u = (k + (r % 2 ? 0.25 : 0) - 1.5) * 0.25, sh = hash(i + k, r); P.push([box(0.24, 0.07, 0.11 + sh * 0.03), STONE[Math.floor(sh * 3)]!, Mx(X + (dx ? 0 : u), b + 0.03 + r * 0.075, Z + (dx ? u : 0), 0, dx ? Math.PI / 2 : 0, 0)]); } } }
  for (const t of m.tunnels ?? []) if (t.open) { const T = t.tiles, n = T.length, dir = (a: number, b: number) => [a % W - b % W, ((a / W) | 0) - ((b / W) | 0)], out = (e: number, f: number | undefined): [number, number] => { if (f !== undefined) { const [a, b] = dir(e, f) as [number, number]; return Math.abs(a) >= Math.abs(b) ? [Math.sign(a), 0] : [0, Math.sign(b)]; } for (const [a, b] of [[1, 0], [0, 1]] as const) if (m.terrain[e + a + b * W] !== "rock") return [a, b]; return [1, 0]; }; const a = out(T[0]!, T[1]); portal(P, T[0]!, a, W, h, !!t.rail); portal(P, T[n - 1]!, n > 1 ? out(T[n - 1]!, T[n - 2]) : [-a[0], -a[1]], W, h, !!t.rail); }
  return P;
}
const at3 = ([x, z]: [number, number], y: H): [number, number, number] => [x, y(x, z), z];
/** the mouth of a tunnel: an arch of cut stone, the dark behind it, wing walls; a lantern for people, a number for trains */
function portal(P: Part[], i: number, [dx, dz]: [number, number], W: number, h: H, rail: boolean) {
  const cx = i % W + 0.5 + dx * 0.56, cz = ((i / W) | 0) + 0.5 + dz * 0.56, y = h(cx + dx * 0.25, cz + dz * 0.25), ry = Math.atan2(dx, dz), R = 0.3, B = 0.3, base = Mx(cx, y, cz, 0, ry, 0), put = (g: THREE.BufferGeometry, col: number, x: number, Y: number, z: number, rz = 0, rx = 0) => P.push([g, col, base.clone().multiply(Mx(x, Y, z, rx, 0, rz))]);
  // the body reaches back into the hill
  for (const s of [-1, 1]) { put(box(0.17, B + 0.02, 0.6), ASH, s * (R + 0.085), B / 2, -0.25); put(box(0.2, 0.07, 0.64), 0x9c9484, s * (R + 0.085), 0.03, -0.24); put(box(0.42, 0.42, 0.14), STONE[1]!, s * (R + 0.36), 0.2, -0.12); put(box(0.46, 0.05, 0.18), ASH, s * (R + 0.36), 0.43, -0.12); }
  for (let k = 0; k < 9; k++) { const a = (k + 0.5) * Math.PI / 9; put(box(0.125, k === 4 ? 0.24 : 0.17, 0.6), k % 2 ? ASH : 0xa39b8b, Math.cos(a) * (R + 0.085), B + Math.sin(a) * (R + 0.085), k === 4 ? -0.23 : -0.25, a - Math.PI / 2); }
  put(box(R * 2, B, 0.02), BLACK, 0, B / 2, -0.2); put(new THREE.CircleGeometry(R, 18, 0, Math.PI), BLACK, 0, B, -0.189); for (let k = 0; k < 7; k++) put(lump(0.1 + hash(i, k) * 0.07), STONE[k % 3]!, (k - 3) * 0.17, 0.78 + hash(k, i) * 0.09 - Math.abs(k - 3) * 0.05, -0.28, k, k);
  if (rail) { put(box(0.2, 0.1, 0.02), 0xf4f0e4, 0.38, 0.62, 0.0); return; } put(cyl(0.012, 0.012, 0.16, 5), 0x3a3a3e, 0.42, 0.62, 0.0, 0, Math.PI / 2); put(box(0.06, 0.09, 0.06), 0xffd890, 0.42, 0.55, 0.07); put(new THREE.ConeGeometry(0.05, 0.04, 4), 0x3a3a3e, 0.42, 0.615, 0.07);
}
/** where the crew's things lie while it works: in front of both ends of a tunnel, on the bank of a stream */
export function siteOf(kind: string, T: [number, number][]): [number, number][][] { if (kind !== "tunnel") return [T]; const a = T[0]!, b = T.at(-1)!, d = [Math.sign(b[0] - a[0]), Math.sign(b[1] - a[1])] as const, w = Math.abs(b[0] - a[0]) >= Math.abs(b[1] - a[1]) ? [d[0], 0] : [0, d[1]]; return [[[a[0] - w[0]!, a[1] - w[1]!]], [[b[0] + w[0]!, b[1] + w[1]!]]]; }
