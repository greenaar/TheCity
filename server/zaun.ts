// [Fences] Where the fences stand (server/zaun.ts, class Zaun, sim.zaun). They used to exist only in the browser, and everybody walked through them.
//  • Fenced back gardens, a pasture for every farm, rails or dry stone walls at the edge of the fields. A fence stands on the line between two tiles.
//  • Nobody walks through a fence: astar.ts gets the closed edges (`wall`) and leads people and carts through the gates.
//  • Every place stays within reach: where a fence would shut somebody in, a gate is opened. Doors and trodden paths stay free as well.
//  • WorldMap.fences carries all of it to the client, which draws exactly these fences. A garden stays where it is until somebody builds on it.
import type { Building, FenceMap } from "../shared/protocol.ts";
import type { Sim } from "./sim.ts";

/** rail fence, dry stone wall, pickets, wattle */
const RAIL = 0, STONE = 1, PICKET = 2, WATTLE = 3;
/** share of houses with a garden; share of field edges without a fence; size of a pasture and its distance from the farm */
export const ZAUN = { garden: 0.65, gap: 0.22, pasture: [5, 4] as const, near: 3, far: 11 };
const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13; return (h >>> 0) / 4294967296; };
type Rect = [id: string, x: number, y: number, w: number, h: number];

export class Zaun {
  /** per tile: 1 = its northern edge is closed, 2 = its western edge */ wall = new Uint8Array(0); private inner = new Uint8Array(0);
  /** the clients have not seen the latest fences yet */ dirty = false;
  constructor(private s: Sim) {}
  /** fenced ground: new roads rather go around it */
  yard(i: number) { return this.inner[i] === 1; }

  /** sim.indexWorld */
  index() {
    const s = this.s, m = s.map, W = m.width, H = m.height, M = m.terrain, N = W * H, old = m.fences, was = old ? JSON.stringify(old) : "", occ = new Uint8Array(N), inn = new Uint8Array(N), E = new Map<number, number>(); if (!s.land || !s.pfade) return;
    // 1 a building, 2 a tree or a stone, 3 something that needs the place, 4 a fenced yard
    for (const b of s.buildings) { const q = b.kind === "graveyard" || b.kind === "well" || b.kind === "market" ? 0 : 1; for (let y = Math.max(0, b.y - q); y < Math.min(H, b.y + b.h + q); y++) for (let x = Math.max(0, b.x - q); x < Math.min(W, b.x + b.w + q); x++) occ[y * W + x] = 1; occ[b.door.y * W + b.door.x] = 1; }
    for (const p of m.props) if (p.kind !== "flowers" && p.kind !== "wheat") { const i = Math.floor(p.y) * W + Math.floor(p.x); if (!occ[i]) occ[i] = 2; }
    const solid = new Uint8Array(N), door = new Uint8Array(N); for (const b of s.buildings) { for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) if (x >= 0 && y >= 0 && x < W && y < H) solid[y * W + x] = 1; door[b.door.y * W + b.door.x] = 1; }
    const busy = (x: number, y: number) => !!s.freizeit?.onPlay(x, y), used = new Uint8Array(N), all = (r: Rect, ok: (x: number, y: number, i: number) => boolean) => { const [, x0, y0, w, h] = r; if (x0 < 0 || y0 < 0 || x0 + w > W || y0 + h > H) return false; for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) if (!ok(x, y, y * W + x)) return false; return true; }, take = ([, x0, y0, w, h]: Rect) => { for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) used[y * W + x] = inn[y * W + x] = 1; };
    const soil = (i: number) => { const t = M[i]; return t === "grass" || t === "meadow" || t === "forest" || t === "sand"; }, yard = (x: number, y: number, i: number) => soil(i) && !solid[i] && !door[i] && !used[i] && !busy(x, y) && s.land.isKnown(i), green = (x: number, y: number, i: number) => (M[i] === "grass" || M[i] === "meadow") && !occ[i] && !used[i] && !busy(x, y) && s.land.isKnown(i), fresh = (i: number) => s.pfade.level(i) < 2;
    const keep = new Map((old ? [...old.gardens, ...old.pastures] : []).map((r) => [r[0], [r[0], r[1], r[2], r[3], r[4]] as Rect] as const)), gardens: FenceMap["gardens"] = [], pastures: FenceMap["pastures"] = [];
    /** edge between two tiles: `north` = the northern edge of tile x,y, otherwise its western one */
    const edge = (x: number, y: number, north: boolean, style: number) => { if (x < 0 || y < 0 || x >= W || y >= H || (north ? y < 1 : x < 1)) return; const i = y * W + x, j = north ? i - W : i - 1; if (door[i] || door[j] || solid[i] && solid[j] || M[i] === "water" && M[j] === "water") return; E.set(i * 2 + (north ? 0 : 1), style); };
    for (const f of s.buildings) if (f.kind === "farm") {
      const [w, h] = ZAUN.pasture; let r = keep.get(f.id); if (!r || !all(r, (x, y, i) => green(x, y, i) || occ[i] === 2 && yard(x, y, i))) { r = undefined; let bd = 1e9; const cx = f.x + f.w / 2, cy = f.y + f.h / 2; for (let y = Math.floor(cy - ZAUN.far); y <= cy + ZAUN.far; y++) for (let x = Math.floor(cx - ZAUN.far); x <= cx + ZAUN.far; x++) { const d = Math.hypot(x + w / 2 - cx, y + h / 2 - cy), q: Rect = [f.id, x, y, w, h]; if (d >= ZAUN.near && d <= ZAUN.far && d < bd && all(q, (a, b, i) => green(a, b, i) && fresh(i))) { bd = d; r = q; } } }
      if (r) { take(r); pastures.push(r); }
    }
    for (const b of s.buildings) if (b.kind === "house" && b.construction === undefined && hash(b.id + ":garden") < ZAUN.garden) {
      const back = this.back(b), r: Rect = back[1] ? [b.id, b.x - 1, back[1] < 0 ? b.y - 2 : b.y + b.h, b.w + 2, 2] : [b.id, back[0] < 0 ? b.x - 2 : b.x + b.w, b.y - 1, 2, b.h + 2], k = keep.get(b.id), stays = !!k && k.join() === r.join(); if (all(r, (x, y, i) => yard(x, y, i) && (stays || fresh(i)))) { take(r); gardens.push([...r, hash(b.id + ":fence") < 0.6 ? PICKET : WATTLE]); }
    }
    const ring = ([id, x, y, w, h]: Rect, style: number, gate: number) => { let n = 0; const L: [number, number, boolean][] = []; for (let k = 0; k < w; k++) L.push([x + k, y, true], [x + k, y + h, true]); for (let k = 0; k < h; k++) L.push([x, y + k, false], [x + w, y + k, false]); for (const [a, b, north] of L) if (n++ !== gate) edge(a, b, north, style); void id; };
    for (const r of pastures) ring(r, RAIL, Math.floor(hash(r[0] + ":gate") * 18));
    for (const r of gardens) { // three sides, the house closes the fourth; the gate is opposite the house
      const b = s.bById.get(r[0])!, [bx, by] = this.back(b), [, x, y, w, h, st] = r, g = 1 + Math.floor(hash(b.id + ":gate") * Math.max(1, (by ? w : h) - 2)); if (by) { for (let k = 0; k < w; k++) if (k !== g) edge(x + k, by < 0 ? y : y + h, true, st); for (let k = 0; k < h; k++) { edge(x, y + k, false, st); edge(x + w, y + k, false, st); } for (const q of [x, x + w - 1]) edge(q, by < 0 ? y + h : y, true, st); } else { for (let k = 0; k < h; k++) if (k !== g) edge(bx < 0 ? x : x + w, y + k, false, st); for (let k = 0; k < w; k++) { edge(x + k, y, true, st); edge(x + k, y + h, true, st); } for (const q of [y, y + h - 1]) edge(bx < 0 ? x + w : x, q, false, st); }
    }
    for (let i = 0; i < N; i++) if (M[i] === "field" && s.land.isKnown(i)) {
      const x = i % W, y = (i / W) | 0; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) { const X = x + a, Y = y + b, j = Y * W + X; if (X < 0 || Y < 0 || X >= W || Y >= H || !soil(j) && M[j] !== "rock" || solid[j] || s.pfade.level(j) > 1 || busy(X, Y) || busy(x, y) || hash(`f${x},${y},${a},${b}`) < ZAUN.gap) continue; const k = a > 0 ? [X, y, false] as const : a < 0 ? [x, y, false] as const : b > 0 ? [x, Y, true] as const : [x, y, true] as const; if (!E.has((k[1] * W + k[0]) * 2 + (k[2] ? 0 : 1))) edge(k[0], k[1], k[2], hash(`w${Math.floor(x / 7)},${Math.floor(y / 7)}`) < 0.33 ? STONE : RAIL); }
    }
    this.wall = this.open(E, W, H); this.inner = inn; m.fences = { gardens, pastures, edges: [...E].map(([k, st]) => k * 4 + st).sort((a, b) => a - b) }; if (JSON.stringify(m.fences) !== was) this.dirty = true;
  }
  /** the side of a house that is turned away from its door */
  private back(b: Building): [number, number] { return b.door.y >= b.y + b.h ? [0, -1] : b.door.y < b.y ? [0, 1] : b.door.x >= b.x + b.w ? [-1, 0] : [1, 0]; }
  /** opens a gate wherever a fence cuts off ground that could be reached without fences */
  private open(E: Map<number, number>, W: number, H: number): Uint8Array<ArrayBuffer> {
    const s = this.s, N = W * H, wall = new Uint8Array(N), go = (i: number) => s.walkable(i); for (const k of E.keys()) wall[k >> 1]! |= k & 1 ? 2 : 1;
    const seen = new Uint8Array(N), Q: number[] = [], shut: number[] = [], flood = () => { while (Q.length) { const i = Q.pop()!, x = i % W, y = (i / W) | 0; for (const [ok, j, k] of [[x < W - 1, i + 1, (i + 1) * 2 + 1], [x > 0, i - 1, i * 2 + 1], [y < H - 1, i + W, (i + W) * 2], [y > 0, i - W, i * 2]] as const) if (ok && !seen[j] && go(j)) { if (wall[k >> 1]! & (k & 1 ? 2 : 1)) shut.push(k); else { seen[j] = 1; Q.push(j); } } } };
    const start = (i: number) => { if (!seen[i] && go(i)) { seen[i] = 1; Q.push(i); flood(); while (shut.length) { const k = shut.pop()!, a = k >> 1, b = k & 1 ? a - 1 : a - W; if (seen[a] && seen[b]) continue; E.delete(k); wall[a]! &= k & 1 ? ~2 : ~1; const j = seen[a] ? b : a; seen[j] = 1; Q.push(j); flood(); } } };
    const p = s.tiles.plaza[0]; if (p) start(p.y * W + p.x); for (let i = 0; i < N; i++) start(i); return wall;
  }
}
