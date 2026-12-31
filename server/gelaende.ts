// [Ground] The village shapes the ground it lives on (server/gelaende.ts, class Gelaende, sim.gelaende).
//  • New roads look for a way around rock and big stones as long as the detour is reasonable. Where it is not, the rock is only marked: a crew breaks it up
//    tile by tile, the stone goes into the store, and the cut becomes a road with levelled edges. Until then people climb over it.
//  • People on foot walk around big stones, and so do the paths they wear into the grass.
//  • Over the years, with 35 people and more, the village clears the rock beside its houses, roads and fields, rolls big stones out of the way and
//    evens out the steepest pieces of road. Quarry, ore vein, mine and ruins keep their rock.
import type { GroundView, WorldMap } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import { Rng } from "./rng.ts";
import { T } from "./text/gelaende.ts";
import type { StegWork } from "./stege.ts"; // [Crossings] stepping stones, footbridges, steps, terraces, tunnels: planned there, built here

/** `big` = size from which a stone is in the way; `rock`/`stone` = what a tile costs a road builder (grass 2.5); minutes of work per tile; `steep` = difference in height between two road tiles */
export const BODEN = { people: 35, big: 0.45, rock: 11, stone: 5, climb: 60, around: 12, work: { cut: 420, rock: 360, stone: 170, slope: 130, ford: 150, plank: 260, steps: 110, terrace: 160, tunnel: 620 }, most: { cut: 8, rock: 10, stone: 5, slope: 9 }, crew: 6, chance: 0.14, far: 45, steep: 0.075, yield: 3, pause: 6 };
export type Works = keyof typeof BODEN.work;
const CROSS = new Set<Works>(["ford", "plank", "steps", "terrace", "tunnel"]);
interface Job { kind: Works; tiles: number[]; work: number; since: number }
export interface GelaendeSave { v: 1; cuts: number[]; job?: Job; rock: number; stones: number; slopes: number; last: number }
type Task = ReturnType<Sim["workTask"]>;
const CREW = new Set(["miner", "smith", "woodcutter", "carpenter", "brickmaker", "limeburner", "charcoaler", "farmer"]);
const around = (i: number, W: number, H: number, all = true) => { const x = i % W, y = (i / W) | 0, L: number[] = []; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if ((a || b) && (all || !a || !b) && x + a >= 0 && y + b >= 0 && x + a < W && y + b < H) L.push(i + b * W + a); return L; };

/** the ground along a road is evened out: a few passes along the road, then the edges halfway towards it */
export function level(map: WorldMap, tiles: Iterable<number>) {
  const W = map.width, H = map.height, M = map.terrain, E = map.elevation, S = [...tiles].filter((i) => M[i] !== "water"), on = (i: number) => M[i] === "road" || M[i] === "plaza", set = new Set(S);
  for (let k = 0; k < 4; k++) { const n = S.map((i) => { const L = around(i, W, H).filter((j) => set.has(j) || on(j)); return L.length ? (E[i]! + L.reduce((q, j) => q + E[j]!, 0)) / (L.length + 1) : E[i]!; }); S.forEach((i, q) => { E[i] = n[q]!; }); }
  const edge = new Map<number, number[]>(); for (const i of S) for (const j of around(i, W, H, false)) if (!set.has(j) && !on(j) && M[j] !== "water") edge.set(j, [...(edge.get(j) ?? []), E[i]!]);
  for (const [j, L] of edge) E[j] = (E[j]! + L.reduce((a, b) => a + b, 0) / L.length) / 2; for (const i of [...S, ...edge.keys()]) E[i] = Math.round(E[i]! * 1000) / 1000;
}
/** map generation: roads that already exist have no rock at their edges */
export function bench(map: WorldMap, may: (i: number) => boolean) {
  const W = map.width, H = map.height, M = map.terrain, off = new Set<number>(), road: number[] = []; for (let i = 0; i < M.length; i++) if (M[i] === "road" && may(i)) { const L = around(i, W, H).filter((j) => M[j] === "rock" && may(j)); if (L.length) road.push(i); for (const j of L) off.add(j); }
  for (const j of off) M[j] = "grass"; if (off.size) map.props = map.props.filter((p) => p.kind !== "stone" || !off.has(Math.floor(p.y) * W + Math.floor(p.x))); level(map, road);
}

export class Gelaende {
  /** rock that a road is waiting for */ cuts = new Set<number>(); job?: Job; rock = 0; stones = 0; slopes = 0; private last = -999;
  /** 1 = a big stone lies on this tile */ big = new Uint8Array(0); private r = new Rng(1);
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 811 + 97 + Math.floor(this.s.T)); }
  save(): GelaendeSave { return { v: 1, cuts: [...this.cuts], job: this.job, rock: this.rock, stones: this.stones, slopes: this.slopes, last: this.last }; }
  load(d?: GelaendeSave) { this.cuts = new Set(d?.cuts ?? []); this.job = d?.job; this.rock = d?.rock ?? 0; this.stones = d?.stones ?? 0; this.slopes = d?.slopes ?? 0; this.last = d?.last ?? -999; this.index(); this.reseed(); }
  moveTiles(move: (i: number) => number) { this.cuts = new Set([...this.cuts].map(move)); if (this.job) this.job.tiles = this.job.tiles.map(move); }
  /** sim.indexWorld */
  index() { const m = this.s.map, W = m.width; this.big = new Uint8Array(W * m.height); for (const p of m.props) if (p.kind === "stone" && p.v >= BODEN.big) this.big[Math.floor(p.y) * W + Math.floor(p.x)] = 1; }

  /** quarry, vein and the place where the crew works: here people do walk on rock */
  site(i: number) { return this.job ? this.job.tiles.includes(i) || this.quarry(i) : this.quarry(i); }
  private quarry(i: number) { const W = this.s.map.width, x = i % W, y = (i / W) | 0; for (const q of this.s.land.places) if ((q.kind === "stone" || q.kind === "ore") && Math.abs(q.x - x) <= q.r && Math.abs(q.y - y) <= q.r) return true; const p = this.s.smithy?.pit; return !!p && Math.abs(p.x - x) < 3 && Math.abs(p.y - y) < 3; }
  /** somebody wants to go to a place on a rock face: they stop at its foot */
  foot(x: number, y: number) {
    const s = this.s, m = s.map, W = m.width; if (this.site(y * W + x)) return { x, y }; let b = { x, y }, d = 1e9; for (let R = 1; R <= 6 && d > 1e8; R++) for (let v = -R; v <= R; v++) for (let u = -R; u <= R; u++) { const X = x + u, Y = y + v, i = Y * W + X, q = u * u + v * v; if (X >= 0 && Y >= 0 && X < W && Y < m.height && q < d && m.terrain[i] !== "rock" && s.walkable(i)) { b = { x: X, y: Y }; d = q; } } return b;
  }
  /** what a tile costs whoever plans a road */
  price(i: number): number {
    const s = this.s, t = s.map.terrain[i]; if (s.blocked[i] || t === "water" || s.freizeit?.playTile(i)) return Infinity; if (t === "road" || t === "plaza") return 1;
    return (t === "rock" ? (this.kept(i) ? BODEN.rock * 3 : BODEN.rock) : t === "field" ? 6 : t === "forest" ? 3.5 : 2.5) + (this.big[i] ? BODEN.stone : 0) + (s.zaun.yard(i) ? 10 : 0) /* [Fences] around gardens and pastures */;
  }
  /** build a road along these tiles: grass becomes road at once, rock is marked for the crew, stones and trees are taken away, the ground is evened out */
  lay(path: Iterable<number>, fields = false) {
    const s = this.s, M = s.map.terrain, W = s.map.width, now: number[] = [], bore = new Set<number>(); let run: number[] = []; path = [...path]; for (const i of [...path, -1]) { if (i >= 0 && M[i] === "rock") { run.push(i); continue; } if (run.length && s.stege.ask(run)) for (const j of run) bore.add(j); run = []; } // [Crossings] too thick: a tunnel
    for (const i of path) { if (bore.has(i)) continue; const t = M[i]; if (t === "plaza" || t === "water" || t === "field" && !fields) continue; if (t === "rock") { if (!this.kept(i)) this.cuts.add(i); continue; } if (t !== "road") now.push(i); M[i] = "road"; }
    s.map.props = s.map.props.filter((p) => M[Math.floor(p.y) * W + Math.floor(p.x)] !== "road"); if (now.length) level(s.map, now); return now.length;
  }
  /** quarry, vein, mine and ruins keep their rock */
  kept(i: number) {
    const s = this.s, W = s.map.width, x = i % W, y = (i / W) | 0, p = s.smithy?.pit; if (p && Math.hypot(p.x - x, p.y - y) < 5) return true;
    return s.land.places.some((q) => (q.kind === "stone" || q.kind === "ore" || q.kind === "ruins") && Math.hypot(q.x - x, q.y - y) < q.r + 2) || s.buildings.some((b) => b.kind === "mine" && x >= b.x - 3 && y >= b.y - 3 && x < b.x + b.w + 3 && y < b.y + b.h + 3);
  }

  daily() {
    const s = this.s; s.zaun.index(); if (s.zaun.dirty) s.outbox.push(s.initMsg()); /* [Fences] a fence has moved */ if (this.job) { if (this.job.work >= this.need()) this.finish(); return; } const M = s.map.terrain; for (const i of this.cuts) if (M[i] !== "rock" || s.blocked[i]) this.cuts.delete(i);
    if (this.cuts.size) { const f = this.cuts.values().next().value!; this.begin("cut", this.patch(f, (i) => this.cuts.has(i), BODEN.most.cut)); return; }
    if (s.dayAbs() - this.last < BODEN.pause || s.living().length < BODEN.people || s.land.ration > 0 || s.season() === "winter" || !this.r.chance(BODEN.chance)) return; this.plan();
  }
  /** neighbouring tiles, the nearest first */
  private patch(from: number, ok: (i: number) => boolean, most: number) { const m = this.s.map, L = [from], seen = new Set(L); for (let q = 0; q < L.length && L.length < most; q++) for (const j of around(L[q]!, m.width, m.height)) if (!seen.has(j) && ok(j) && L.length < most) { seen.add(j); L.push(j); } return L; }
  private begin(kind: Works, tiles: number[]) { this.job = { kind, tiles, work: 0, since: this.s.dayAbs() }; }
  need() { return this.job ? this.job.tiles.length * BODEN.work[this.job.kind] : 1; }
  /** what is in the way? rock beside houses first, then rock beside roads and fields, then big stones, then steep roads */
  private plan() {
    const w = this.s.stege.plan(); if (w && (w.kind !== "steps" && w.kind !== "terrace" || this.r.chance(0.5))) return this.begin(w.kind, w.tiles); // [Crossings]
    this.clear(); if (!this.job && w) this.begin(w.kind, w.tiles);
  }
  private clear() {
    const s = this.s, m = s.map, W = m.width, H = m.height, M = m.terrain, C = s.tiles.plaza[0] ?? s.buildings[0]!.door, far = (i: number) => Math.hypot(i % W - C.x, ((i / W) | 0) - C.y), home = new Set<number>(), way = new Set<number>();
    const good = (i: number) => s.land.isKnown(i) && !s.blocked[i] && far(i) < BODEN.far && !s.freizeit.onPlay(i % W, (i / W) | 0) && !this.kept(i);
    for (const b of s.buildings) if (b.kind !== "mine" && b.kind !== "graveyard") for (let y = Math.max(0, b.y - 3); y < Math.min(H, b.y + b.h + 3); y++) for (let x = Math.max(0, b.x - 2); x < Math.min(W, b.x + b.w + 2); x++) home.add(y * W + x);
    for (let i = 0; i < M.length; i++) if (M[i] === "road" || M[i] === "field" || s.pfade.level(i) > 1) { way.add(i); for (const j of around(i, W, H)) way.add(j); }
    const first = (S: Set<number>, ok: (i: number) => boolean) => { let b = -1, d = 1e9; for (const i of S) if (ok(i) && far(i) < d && good(i)) { d = far(i); b = i; } return b; };
    for (const S of [home, way]) { const f = first(S, (i) => M[i] === "rock"); if (f >= 0) return this.begin("rock", this.patch(f, (i) => S.has(i) && M[i] === "rock" && good(i), BODEN.most.rock)); }
    const st = (i: number) => this.big[i] === 1 && M[i] !== "rock" && (home.has(i) || way.has(i)), all = [...new Set([...home, ...way])].filter((i) => st(i) && good(i)).sort((a, b) => far(a) - far(b)); if (all.length) { const f = all[0]!; return this.begin("stone", all.filter((i) => Math.abs(i % W - f % W) + Math.abs(((i / W) | 0) - ((f / W) | 0)) < 9).slice(0, BODEN.most.stone)); }
    let at = -1, worst = BODEN.steep; for (const i of way) if (M[i] === "road" && good(i)) for (const j of around(i, W, H, false)) if (M[j] === "road") { const d = Math.abs(m.elevation[i]! - m.elevation[j]!); if (d > worst) { worst = d; at = i; } } if (at >= 0) this.begin("slope", this.patch(at, (i) => M[i] === "road", BODEN.most.slope));
  }
  private finish(who?: Agent) {
    const s = this.s, m = s.map, W = m.width, H = m.height, M = m.terrain, J = this.job!, k = J.kind; this.job = undefined; this.last = s.dayAbs(); if (CROSS.has(k)) { const a = who ?? s.living().find((x) => CREW.has(x.info.job)); s.stege.done(k as StegWork, J.tiles, a, Math.max(1, s.dayAbs() - J.since)); s.indexWorld(); s.outbox.push(s.initMsg()); return; } const set = new Set(J.tiles); let n = J.tiles.length;
    if (k === "cut" || k === "rock") {
      const to = k === "cut" ? "road" as const : "grass" as const, edge = new Set<number>(); n = 0; for (const i of J.tiles) { this.cuts.delete(i); if (M[i] === "rock") { M[i] = to; n++; } }
      // the edges of a cut, and single crumbs of rock that are left over
      for (const i of J.tiles) for (const j of around(i, W, H)) if (M[j] === "rock" && !this.kept(j) && !this.cuts.has(j) && (k === "cut" || around(j, W, H).filter((q) => M[q] === "rock").length <= 1)) edge.add(j); for (const j of edge) { M[j] = "grass"; set.add(j); n++; }
      this.rock += n; s.economy.add("stein", n * BODEN.yield, "steinbruch");
    } else if (k === "stone") { this.stones += n; s.economy.add("stein", n, "steinbruch"); } else this.slopes++;
    m.props = m.props.filter((p) => { const i = Math.floor(p.y) * W + Math.floor(p.x); return !(set.has(i) && (p.kind === "stone" || M[i] === "road")); }); if (k !== "stone") level(m, k === "rock" ? set : J.tiles);
    s.indexWorld(); s.outbox.push(s.initMsg()); // clients rebuild the world
    const a = who ?? s.living().find((x) => CREW.has(x.info.job)) ?? s.living()[0]; if (!a) return; const txt = s.chronist.say(`ground_${k}`, T[k as Exclude<Works, StegWork>].map((f) => f(a.info.name, n, Math.max(1, s.dayAbs() - J.since)))); if (k === "cut") s.addChron("event", txt, [a.info.id], 0); else s.story(`boden_${k}`, k === "slope" ? 60 : 12, "misc", txt, [a.info.id], 0);
  }
  /** sim.workTask: a few hours with pickaxe, crowbar or shovel */
  workTask(a: Agent, dur: number): Task | undefined {
    const s = this.s, r = this.r, J = this.job, job = a.info.job; if (!J || !CREW.has(job) || s.stormUntil > s.T) return undefined; const cold = s.season() === "winter";
    if (!r.chance((J.kind === "cut" || J.kind === "tunnel" ? 0.3 : 0.16) * (job === "farmer" ? (cold ? 0.6 : 0.3) : cold ? 0.5 : 1)) || s.living().filter((x) => x.task?.kind === "boden").length >= BODEN.crew) return undefined;
    const W = s.map.width, far = J.kind === "tunnel" || J.kind === "plank" || J.kind === "ford", at = far ? r.pick([J.tiles[0]!, J.tiles.at(-1)!]) /* from both ends */ : J.tiles[Math.min(J.tiles.length - 1, Math.floor(J.work / BODEN.work[J.kind]))]!, L = s.neighbourTiles({ x: at % W, y: (at / W) | 0 }, 1).filter((p) => !far || s.map.terrain[p.y * W + p.x] !== "rock"); if (!L.length) return undefined;
    return s.taskHelpers(a).outside(L, "working", dur, T.walk[J.kind], r.pick(T.work[J.kind]), { kind: "boden", carryDo: "tools", onDone: (x) => { if (this.job !== J) return; J.work += dur; if (s.treasury > 80) { s.treasury -= 1; x.coins += 1; } s.drama.addRep(x, 0.004); if (J.work >= this.need()) this.finish(x); } });
  }
  view(): GroundView | undefined {
    const J = this.job; if (!J && !this.rock && !this.stones && !this.slopes) return undefined; const W = this.s.map.width;
    return { rock: this.rock, stones: this.stones, slopes: this.slopes, ...(J ? { job: { kind: J.kind, pct: Math.min(99, Math.floor(J.work / this.need() * 100)), tiles: J.tiles.map((i) => [i % W, (i / W) | 0] as [number, number]), n: this.s.living().filter((x) => x.task?.kind === "boden" && x.phase === "do").length } } : {}), ...(this.cuts.size ? { cuts: this.cuts.size } : {}) };
  }
}
