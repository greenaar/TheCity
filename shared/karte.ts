// [Small updates] What changed on the map since the last message (server/main.ts → client/main3d.ts). Everybody who is connected gets only that: a moved road is a few
// hundred bytes instead of the whole village. Values are absolute, so a patch may arrive on top of a map that already has some of it.
import type { AgentInfo, Building, Prop, ServerMsg, Terrain, WorldMap } from "./protocol.ts";

/** number on the wire → kind of ground */
const TERRAINS: Terrain[] = ["grass", "meadow", "forest", "water", "sand", "rock", "field", "road", "plaza"];
const NUMBER = new Map(TERRAINS.map((t, i) => [t, i]));
/** positions to a thousandth of a tile, always rounded down so that nothing changes its tile */
const down = (x: number) => Math.floor(x * 1000) / 1000;

export interface MapPatch {
  type: "map";
  /** terrain: tile, number of the kind (TERRAINS), in turns; heights: tile, height in thousandths */ t?: number[]; h?: number[];
  /** everything that lies on these tiles now */ p?: [tile: number, props: Prop[]][];
  /** other fields of the map; null = gone */ rest?: Record<string, unknown>;
  b?: Building[]; gone?: string[]; a?: AgentInfo[];
}
type Init = Extract<ServerMsg, { type: "init" }>;
const BIG = new Set(["terrain", "elevation", "props", "width", "height"]);
const byTile = (map: WorldMap) => { const M = new Map<number, Prop[]>(); for (const p of map.props) { const i = Math.floor(p.y) * map.width + Math.floor(p.x), L = M.get(i); if (L) L.push(p); else M.set(i, [p]); } return M; };

/** server: remembers what the clients have */
export class Patcher {
  private W = 0; private H = 0; private t: Uint8Array = new Uint8Array(0); private h: Int32Array = new Int32Array(0); private p = new Map<number, string>(); private rest = new Map<string, string>(); private b = new Map<string, string>(); private a = new Map<string, string>();
  /** the change since the last call; undefined when the map is another one (first call, or it has grown) and has to be sent whole */
  step(m: Init): MapPatch | undefined {
    const { map } = m, n = map.width * map.height, fresh = map.width !== this.W || map.height !== this.H; if (fresh) { this.W = map.width; this.H = map.height; this.t = new Uint8Array(n); this.h = new Int32Array(n); this.p.clear(); this.rest.clear(); this.b.clear(); this.a.clear(); }
    const o: MapPatch = { type: "map" }, t: number[] = [], h: number[] = [], P: MapPatch["p"] = [], rest: Record<string, unknown> = {}, B: Building[] = [], A: AgentInfo[] = [], gone: string[] = [];
    for (let i = 0; i < n; i++) { const k = NUMBER.get(map.terrain[i]!)!, e = Math.round((map.elevation[i] ?? 0) * 1000); if (this.t[i] !== k) { this.t[i] = k; t.push(i, k); } if (this.h[i] !== e) { this.h[i] = e; h.push(i, e); } }
    const now = byTile(map); for (const [i, L] of now) { const j = JSON.stringify(L); if (this.p.get(i) !== j) { this.p.set(i, j); P.push([i, L.map((q) => ({ ...q, x: down(q.x), y: down(q.y), ...(q.v === undefined ? {} : { v: down(q.v) }) }))]); } } for (const i of this.p.keys()) if (!now.has(i)) { this.p.delete(i); P.push([i, []]); }
    const F = map as unknown as Record<string, unknown>; for (const k in F) { if (BIG.has(k)) continue; const j = JSON.stringify(F[k]); if (j !== undefined && this.rest.get(k) !== j) { this.rest.set(k, j); rest[k] = F[k]; } } for (const k of this.rest.keys()) if (F[k] === undefined) { this.rest.delete(k); rest[k] = null; }
    const ids = new Set<string>(); for (const b of m.buildings) { ids.add(b.id); const j = JSON.stringify(b); if (this.b.get(b.id) !== j) { this.b.set(b.id, j); B.push(b); } } for (const id of this.b.keys()) if (!ids.has(id)) { this.b.delete(id); gone.push(id); }
    const who = new Set<string>(); for (const a of m.agents) { who.add(a.id); const j = JSON.stringify(a); if (this.a.get(a.id) !== j) { this.a.set(a.id, j); A.push(a); } } for (const id of this.a.keys()) if (!who.has(id)) this.a.delete(id);
    if (fresh) return undefined;
    if (t.length) o.t = t; if (h.length) o.h = h; if (P.length) o.p = P; if (Object.keys(rest).length) o.rest = rest; if (B.length) o.b = B; if (gone.length) o.gone = gone; if (A.length) o.a = A; return o;
  }
}

/** client: puts the change into the map. The map stays another object, because whatever is built on it compares */
export function patched(map: WorldMap, m: MapPatch): WorldMap {
  const out = { ...map } as WorldMap; if (m.t) { out.terrain = map.terrain.slice(); for (let i = 0; i < m.t.length; i += 2) out.terrain[m.t[i]!] = TERRAINS[m.t[i + 1]!]!; }
  if (m.h) { out.elevation = map.elevation.slice(); for (let i = 0; i < m.h.length; i += 2) out.elevation[m.h[i]!] = m.h[i + 1]! / 1000; }
  if (m.p) { const S = new Map(m.p), W = map.width; out.props = map.props.filter((p) => !S.has(Math.floor(p.y) * W + Math.floor(p.x))); for (const L of S.values()) out.props.push(...L); }
  for (const [k, v] of Object.entries(m.rest ?? {})) { if (v === null) delete (out as unknown as Record<string, unknown>)[k]; else (out as unknown as Record<string, unknown>)[k] = v; }
  return out;
}
/** does the picture of the ground change? (names, residents and the like do not) */
export const visible = (m: MapPatch) => !!(m.t || m.h || m.p || m.rest || m.gone);
