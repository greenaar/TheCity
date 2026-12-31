// [Mill race] A water wheel needs water (server/muehlgraben.ts, class Muehlgraben, sim.muehlgraben).
//  • Every mill with a wheel – the village mill, the watermill, the sawmill from its second stage – gets a narrow ditch: out of the river, under the wheel, back into the river.
//  • It belongs to the mill: it is there as soon as the mill stands, also in older worlds. A second mill may use the ditch of the first.
//  • Nobody builds or ploughs on it. Where a road or a doorstep crosses it lies a small bridge; everywhere else people wade or go around.
//  • Kept in `map.races`, so the client gets it with the map (client/three/werk3d.ts).
import type { Building } from "../shared/protocol.ts";
import type { Sim } from "./sim.ts";
import { wheelOf } from "../shared/muehlgraben.ts";

export const GRABEN = { most: 16, wade: 6, again: 12 };
const COST: Record<string, number> = { grass: 1, meadow: 1, sand: 1, forest: 2, field: 4, road: 3 };

export class Muehlgraben {
  private set = new Map<number, boolean>(); private tried = new Map<string, number>();
  constructor(private s: Sim) {}
  /** a tile of a mill race */
  at(x: number, y: number) { return this.set.has(y * this.s.map.width + x); }
  /** sim.walkCost: through the water where no bridge lies */
  wade(i: number) { return this.set.get(i) === false ? GRABEN.wade : 0; }
  moveTiles(move: (i: number) => number) { for (const r of this.s.map.races ?? []) { r.in = r.in.map(move); r.out = r.out.map(move); } this.index(); }
  /** sim.indexWorld */
  index() { const { map, buildings } = this.s, W = map.width, door = new Set(buildings.map((b) => b.door.y * W + b.door.x)); this.set = new Map((map.races ?? []).flatMap((r) => [...r.in, ...r.out]).map((i) => [i, door.has(i) || map.terrain[i] === "road" || map.terrain[i] === "plaza"])); }
  keep(): [number, number, number, number][] { const W = this.s.map.width; return [...this.set.keys()].map((i) => [i % W, Math.floor(i / W), 1, 1]); }

  /** the shortest way for the water from the wheel to the river, or into a ditch that is there already */
  private lead(from: [number, number], taken: Set<number>): number[] | undefined {
    const s = this.s, m = s.map, W = m.width, H = m.height, start = from[1] * W + from[0], wet = (i: number) => m.terrain[i] === "water" || this.set.has(i);
    const cost = (i: number) => { const x = i % W, y = Math.floor(i / W); return x < 1 || y < 1 || x >= W - 1 || y >= H - 1 || s.blocked[i] || taken.has(i) || s.wasserbau.at(x, y) || s.eisenbahn.at(x, y) ? Infinity : COST[m.terrain[i]!] ?? Infinity; };
    if (this.set.has(start)) return [start]; if (cost(start) === Infinity) return undefined;
    const best = new Map([[start, 0]]), back = new Map<number, number>(), open = [start], done = new Set<number>();
    while (open.length) {
      const k = open.reduce((a, _, j) => (best.get(open[j]!)! < best.get(open[a]!)! ? j : a), 0), i = open.splice(k, 1)[0]!; if (done.has(i)) continue; done.add(i);
      const N = [i - 1, i + 1, i - W, i + W], end = N.find((n) => m.terrain[n] === "water") ?? N.find((n) => this.set.has(n) && !taken.has(n));
      if (end !== undefined) { const L: number[] = [end]; for (let j: number | undefined = i; j !== undefined; j = back.get(j)) L.push(j); return L.reverse(); } // the last tile is the water it reaches
      for (const n of N) { const c = best.get(i)! + cost(n); if (c < GRABEN.most && c < (best.get(n) ?? Infinity) && !wet(n)) { best.set(n, c); back.set(n, i); open.push(n); } }
    }
    return undefined;
  }
  private dig(b: Building): boolean {
    const w = wheelOf(b); if (!w) return false; const a = this.lead(w.a, new Set()), z = a && this.lead(w.b, new Set(a)); if (!a || !z) return false;
    const s = this.s, m = s.map, W = m.width; (m.races ??= []).push({ b: b.id, in: a, out: z }); const on = new Set([...a, ...z].filter((i) => m.terrain[i] !== "water"));
    for (const i of on) if (m.terrain[i] === "forest" || m.terrain[i] === "field") m.terrain[i] = "grass";
    m.props = m.props.filter((p) => !on.has(Math.floor(p.y) * W + Math.floor(p.x))); return true;
  }
  /** once a day, and when a world begins or is loaded */
  daily(quiet = false) {
    const s = this.s, m = s.map, d = s.dayAbs(), had = m.races?.length ?? 0; let news = false;
    if (had) { m.races = m.races!.filter((r) => s.bById.get(r.b)); news = m.races.length !== had; if (!m.races.length) delete m.races; }
    for (const b of s.buildings) if (wheelOf(b) && !m.races?.some((r) => r.b === b.id) && d >= (this.tried.get(b.id) ?? -1)) { this.index(); if (this.dig(b)) news = true; else this.tried.set(b.id, d + GRABEN.again); }
    if (!news) { this.index(); return; } s.indexWorld(); this.index(); if (!quiet) s.outbox.push(s.initMsg());
  }
}
