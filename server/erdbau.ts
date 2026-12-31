// [Earthworks] The village shapes water and hills (server/erdbau.ts, class Erdbau, sim.erdbau). Rock, stones and road cuts are the work of gelaende.ts.
//  • Small jobs, one to three people, no vote: a little pond in the garden (law `lehmdicht`), a mound to sit on (law `spaten`), a level plot around a house
//    on a slope (law `pflockschnur`), a bank held by wickerwork (law `flechtufer`).
//  • Large jobs, by vote of the council: a real pond, a wider or a narrower river (law `fangdamm`), a hill made flat or a new one raised (law `stuetzmauer`).
//  • Earth is counted in cartloads: what is dug out lies in a heap, and a hill needs a heap to come from. When the heap is as big as it may get, nobody digs
//    until some of it has been used.
//  • The middle of the river always stays water, so boats, rafts and the steamer get through. A wider river floods less often.
//  • Law `dampfbaggern` and the steam shovel (bagger.ts) make large jobs much faster.
//  • Hardship, gate "leak" (reife.ts): a pond leaks until somebody brings clay, or a dug bank slips. God mode: `pond_leaks` and `good_earth`.
import { riverAt } from "../shared/river.ts";
import type { EarthKind, EarthView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/erdbau.ts";

export const ERDE = {
  people: 30, day: 45, chance: 0.045, crew: 3, pause: 5, big: { people: 60, chance: 0.022, crew: 12, pause: 45 },
  /** minutes of work per tile */ work: { garden: 480, mound: 150, plot: 120, bank: 110, pond: 420, widen: 520, narrow: 420, flatten: 190, raise: 190 } as Record<EarthKind, number>,
  /** cartloads per tile; + = comes out */ earth: { garden: 2, mound: -1, plot: 0, bank: 0, pond: 3, widen: 3, narrow: -3, flatten: 2, raise: -2 } as Record<EarthKind, number>,
  heap: 140, garden: 8, ponds: 3, hills: 4, flood: 0.9, floodMin: 0.6, leak: 0.012, slip: 0.35, mend: 420, cost: { pond: 90, widen: 150, narrow: 140, flatten: 110, raise: 100 } as Partial<Record<EarthKind, number>>, tile: 4,
};
const LAW: Record<EarthKind, string[]> = { garden: ["lehmdicht"], mound: ["spaten"], plot: ["pflockschnur"], bank: ["flechtufer"], pond: ["lehmdicht", "spaten"], widen: ["fangdamm"], narrow: ["fangdamm"], flatten: ["stuetzmauer"], raise: ["stuetzmauer"] };
const CREW = new Set(["farmer", "miner", "woodcutter", "carpenter", "brickmaker", "limeburner", "charcoaler", "forester", "shepherd"]);
interface Job { kind: EarthKind; tiles: number[]; /** height each tile ends up with (hills, plots) */ to?: number[]; done: number; need: number; part: number; since: number; who?: string; home?: string }
interface Order { kind: EarthKind; tiles: number[]; to?: number[]; cost: number }
export interface ErdbauSave { v: 1; big?: Job; small?: Job; order?: Order; earth: number; ponds: number[][]; gardens: { t: number[]; b: string }[]; mounds: number[]; hills: number[]; wide: number[]; safe: number[]; leak?: { t: number[]; done: number; name?: string; slip?: true }; n: Partial<Record<EarthKind, number>>; last: number; lastBig: number; leaks: number; clay?: boolean; no: Record<string, number> }
type Task = ReturnType<Sim["workTask"]>;

export class Erdbau {
  big?: Job; small?: Job; private order?: Order; /** cartloads on the heap */ earth = 0; /** dug ponds, tile by tile */ ponds: number[][] = []; /** little ponds in gardens */ gardens: ErdbauSave["gardens"] = []; mounds: number[] = []; hills: number[] = []; /** river tiles that were land before */ wide: number[] = []; /** banks held by wickerwork */ safe: number[] = []; leak?: ErdbauSave["leak"];
  n: ErdbauSave["n"] = {}; private last = -999; private lastBig = -999; leaks = 0; clay = false; private no: Record<string, number> = {}; private tiny = new Set<number>(); private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 1069 + 223 + Math.floor(this.s.T)); }
  save(): ErdbauSave { return { v: 1, big: this.big, small: this.small, order: this.order, earth: this.earth, ponds: this.ponds, gardens: this.gardens, mounds: this.mounds, hills: this.hills, wide: this.wide, safe: this.safe, leak: this.leak, n: this.n, last: this.last, lastBig: this.lastBig, leaks: this.leaks, clay: this.clay, no: this.no }; }
  load(d?: ErdbauSave) { this.big = d?.big; this.small = d?.small; this.order = d?.order; this.earth = d?.earth ?? 0; this.ponds = d?.ponds ?? []; this.gardens = d?.gardens ?? []; this.mounds = d?.mounds ?? []; this.hills = d?.hills ?? []; this.wide = d?.wide ?? []; this.safe = d?.safe ?? []; this.leak = d?.leak; this.n = d?.n ?? {}; this.last = d?.last ?? -999; this.lastBig = d?.lastBig ?? -999; this.leaks = d?.leaks ?? 0; this.clay = d?.clay ?? false; this.no = d?.no ?? {}; this.index(); this.reseed(); }
  moveTiles(f: (i: number) => number) { for (const j of [this.big, this.small, this.order]) if (j) j.tiles = j.tiles.map(f); this.ponds = this.ponds.map((p) => p.map(f)); for (const g of this.gardens) g.t = g.t.map(f); this.mounds = this.mounds.map(f); this.hills = this.hills.map(f); this.wide = this.wide.map(f); this.safe = this.safe.map(f); if (this.leak) this.leak.t = this.leak.t.map(f); this.index(); }
  private index() { this.tiny = new Set(this.gardens.flatMap((g) => g.t)); }
  /** sim.indexWorld: nobody fishes, washes or launches a raft in a garden pond */
  little(i: number) { return this.tiny.has(i); }
  private get W() { return this.s.map.width; }
  /** nobody builds on a hill that has just been raised, beside a pond, or where people are digging */
  kept(x: number, y: number) { const i = y * this.W + x; return !!this.big?.tiles.includes(i) || !!this.small?.tiles.includes(i) || this.hills.includes(i) || this.mounds.includes(i) || !!this.leak?.t.includes(i); }
  /** fewer floods, the wider the river */
  flood() { return Math.max(ERDE.floodMin, Math.pow(ERDE.flood, this.wide.length / 6)) * (this.safe.length > 12 ? 0.95 : 1); }
  mods(): Partial<Record<Lever, number>>[] { const n = this.ponds.length + this.hills.length / 40; return n ? [{ laune: Math.min(0.01, n * 0.003), fisch: 1 + this.ponds.length * 0.02 }] : []; }
  private fast() { return this.s.bagger.speed(); }

  // ------------------------------------------------------------ is the place free?
  private open(i: number, gap = 1): boolean {
    const s = this.s, m = s.map, x = i % this.W, y = Math.floor(i / this.W), t = m.terrain[i]; if (x < 3 || y < 3 || x >= this.W - 3 || y >= m.height - 3 || !s.land.isKnown(i) || s.blocked[i] || (t !== "grass" && t !== "meadow" && t !== "forest" && t !== "sand") || s.freizeit.onPlay(x, y) || s.gelaende.big[i]) return false;
    return !s.buildings.some((b) => x >= b.x - gap && x < b.x + b.w + gap && y >= b.y - gap && y < b.y + b.h + gap || Math.abs(b.door.x - x) + Math.abs(b.door.y - y) <= gap);
  }
  private wet(i: number) { return this.s.map.terrain[i] === "water"; }
  private round(c: number, R: number): number[] { const W = this.W, L: number[] = [], k = Math.ceil(R); for (let b = -k; b <= k; b++) for (let a = -k; a <= k; a++) if (Math.hypot(a, b) <= R) L.push(c + b * W + a); return L; }
  private spots(from: number, to: number, n = 60): number[] { const s = this.s, r = this.r, c = s.entw.center(), L: number[] = []; for (let k = 0; k < n; k++) { const a = r.range(0, Math.PI * 2), d = r.range(from, to), x = Math.round(c.x + Math.cos(a) * d), y = Math.round(c.y + Math.sin(a) * d); if (x > 6 && y > 6 && x < this.W - 6 && y < s.map.height - 6) L.push(y * this.W + x); } return L; }
  private high(L: number[]) { const E = this.s.map.elevation; let a = 0, lo = 9, hi = -9; for (const i of L) { const e = E[i] ?? 0; a += e; lo = Math.min(lo, e); hi = Math.max(hi, e); } return { mean: a / Math.max(1, L.length), lo, hi }; }
  private dry(L: number[], R: number) { return !L.some((i) => this.round(i, R).some((j) => this.wet(j))); }

  // ------------------------------------------------------------ ideas
  /** where could this be done? */
  private find(kind: EarthKind): { tiles: number[]; to?: number[]; home?: string; who?: Agent } | undefined {
    const s = this.s, r = this.r, W = this.W, E = s.map.elevation;
    if (kind === "garden") {
      if (this.gardens.length >= Math.min(ERDE.garden, Math.floor(s.wohnen.houses().length / 6))) return undefined;
      for (const b of r.shuffle(s.buildings.filter((q) => q.kind === "house" && q.construction === undefined && q.abandoned === undefined && !q.roll && !this.gardens.some((g) => g.b === q.id)))) { const a = (b.residents ?? []).map((id) => s.agents.get(id)).find((x): x is Agent => !!x?.alive && s.age(x) >= 18 && s.age(x) < 65); if (!a) continue; const S: number[] = []; for (let y = b.y - 2; y < b.y + b.h + 2; y++) for (let x = b.x - 2; x < b.x + b.w + 2; x++) { const i = y * W + x; if (this.pit(i)) S.push(i); } const i = S.find((q) => S.includes(q + 1)) ?? S.find((q) => S.includes(q + W)); if (i === undefined) continue; return { tiles: S.includes(i + 1) ? [i, i + 1] : [i, i + W], home: b.id, who: a }; }
      return undefined;
    }
    if (kind === "plot") { for (const b of r.shuffle(s.buildings.filter((q) => q.kind === "house" && q.construction === undefined)).slice(0, 30)) { const L: number[] = []; for (let y = b.y - 1; y <= b.y + b.h; y++) for (let x = b.x - 1; x <= b.x + b.w; x++) { const i = y * W + x; if (!this.wet(i) && s.map.terrain[i] !== "rock" && s.map.terrain[i] !== undefined) L.push(i); } const h = this.high(L); if (h.hi - h.lo > 0.09 && L.length > 10) return { tiles: L, to: L.map((i) => Math.round((h.mean + (E[i]! - h.mean) * 0.2) * 1000) / 1000) }; } return undefined; }
    if (kind === "mound") { if (this.mounds.length > 60) return undefined; for (const c of this.spots(7, 32, 400)) { const L = this.round(c, 1.6); if (L.every((i) => this.open(i)) && this.dry([c], 3.5)) return { tiles: L, to: L.map((i) => this.lift(i, c, 1.6, 0.075)) }; } return undefined; }
    if (kind === "bank") { const c = s.entw.center(), S = s.tiles.river.filter((p) => { const i = p.y * W + p.x; return Math.hypot(p.x - c.x, p.y - c.y) < 40 && !this.safe.includes(i) && this.open(i, 0) && !this.beside(i); }); if (!S.length) return undefined; const p = r.pick(S), L = S.filter((q) => Math.hypot(q.x - p.x, q.y - p.y) < 3.2).map((q) => q.y * W + q.x).slice(0, 6); return { tiles: L }; }
    if (kind === "pond") { if (this.ponds.length >= ERDE.ponds) return undefined; for (const c of this.spots(9, 46, 1500)) { const R = r.range(1.9, 2.7), L = this.round(c, R).filter((i) => (Math.abs(i % W - c % W) + Math.abs(Math.floor(i / W) - Math.floor(c / W)) < R * 1.35)); if (!L.every((i) => this.open(i)) || !this.dry(L, 3)) continue; const h = this.high(this.round(c, R + 1)); if (h.hi - h.lo > 0.09) continue; return { tiles: L }; } return undefined; }
    if (kind === "widen" || kind === "narrow") return this.reachOf(kind);
    if (kind === "raise") { if ((this.n.raise ?? 0) >= ERDE.hills || this.earth < 40) return undefined; for (const c of this.spots(14, 46, 400)) { const R = Math.min(4.2, Math.sqrt(this.earth / 2 / Math.PI)), L = this.round(c, R); if (!L.every((i) => this.open(i, 2)) || !this.dry(L, 3)) continue; return { tiles: L, to: L.map((i) => this.lift(i, c, R, 0.2)) }; } return undefined; }
    // a hill in the way: the highest place near the houses that stands well above its surroundings
    for (const c of this.spots(7, 46, 900)) { const R = 3.2, L = this.round(c, R), o = this.high(this.round(c, 6).filter((i) => Math.hypot(i % W - c % W, Math.floor(i / W) - Math.floor(c / W)) > 5 && E[i] !== undefined)); if (E[c]! - o.mean < 0.08 || !L.every((i) => this.open(i)) || !this.dry(L, 2.5) || L.some((i) => this.hills.includes(i))) continue; return { tiles: L, to: L.map((i) => { const u = Math.hypot(i % W - c % W, Math.floor(i / W) - Math.floor(c / W)) / R; return Math.round((E[i]! + (o.mean - E[i]!) * 0.75 * (1 - u * u * 0.6)) * 1000) / 1000; }) }; }
    return undefined;
  }
  /** beside the house, on grass, not at the door */
  private pit(i: number) { const s = this.s, x = i % this.W, y = Math.floor(i / this.W), t = s.map.terrain[i]; return x > 2 && y > 2 && (t === "grass" || t === "meadow") && !s.blocked[i] && !s.freizeit.onPlay(x, y) && !s.buildings.some((b) => Math.abs(b.door.x - x) + Math.abs(b.door.y - y) <= 1 || x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h) && ![i - 1, i + 1, i - this.W, i + this.W].some((j) => s.map.terrain[j] === "road" || this.wet(j)) && s.pfade.level(i) < 2; }
  private lift(i: number, c: number, R: number, by: number) { const W = this.W, u = Math.hypot(i % W - c % W, Math.floor(i / W) - Math.floor(c / W)) / (R + 0.6); return Math.round(Math.min(1, this.s.map.elevation[i]! + by * (0.5 + 0.5 * Math.cos(Math.PI * clamp(u)))) * 1000) / 1000; }
  /** something at the river that must stay as it is: crossings, ferry, mill races, buildings, rails */
  private beside(i: number) { const s = this.s, m = s.map, W = this.W, x = i % W, y = Math.floor(i / W); if (m.ferry && Math.abs(m.ferry.y - y) < 3) return true; for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { const j = i + b * W + a, t = m.terrain[j]; if (t === "road" || t === "plaza" || t === "field" || t === "rock" || s.stege.over(j) || s.muehlgraben.at(x + a, y + b) || s.eisenbahn.at(x + a, y + b) || s.wasserbau.at(x + a, y + b)) return true; } return s.buildings.some((q) => x >= q.x - 3 && x < q.x + q.w + 3 && y >= q.y - 3 && y < q.y + q.h + 3); }
  /** a stretch of river of six to nine rows: one tile more on one side, or one tile less */
  private reachOf(kind: "widen" | "narrow"): { tiles: number[] } | undefined {
    const s = this.s, r = this.r, W = this.W, H = s.map.height, c = s.entw.center(), rows = new Map<number, [number, number]>();
    for (let y = 4; y < H - 4; y++) { const m = Math.round(riverAt(this.s.map, y)); if (Math.hypot(m - c.x, y - c.y) > 48 || !this.wet(y * W + m)) continue; let a = m, b = m; while (this.wet(y * W + a - 1) && m - a < 8) a--; while (this.wet(y * W + b + 1) && b - m < 8) b++; rows.set(y, [a, b]); }
    for (const y0 of r.shuffle([...rows.keys()])) for (const side of r.shuffle([-1, 1])) {
      const n = r.int(6, 9), L: number[] = []; let ok = true; for (let y = y0; y < y0 + n && ok; y++) { const q = rows.get(y); if (!q) { ok = false; break; } const wide = q[1] - q[0] + 1, edge = side < 0 ? q[0] : q[1], x = kind === "widen" ? edge + side : edge, i = y * W + x; if (kind === "widen" ? wide > 4 || !this.open(i, 2) : Math.abs(x + 0.5 - riverAt(this.s.map, y)) < 1 && wide > 2) { ok = false; break; } if (kind === "narrow" && wide < 3) continue; if (this.beside(i)) ok = false; else L.push(i); }
      if (ok && L.length >= (kind === "narrow" ? 4 : 6)) return { tiles: L };
    }
    return undefined;
  }
  /** is there room on the heap, or enough in it? */
  private fits(k: EarthKind, n: number) { const e = ERDE.earth[k] * n; return e >= 0 ? this.earth + e <= ERDE.heap : this.earth + e >= 0; }
  private knows(k: EarthKind) { return LAW[k].every((l) => this.s.entw.law(l)); }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(); this.fate(d);
    if (this.gardens.length) { const n = this.gardens.length, drop = this.gardens.filter((g) => { const b = s.bById.get(g.b); return !b || b.abandoned !== undefined || !g.t.some((i) => Math.abs(i % this.W - b.x) < 6 && Math.abs(Math.floor(i / this.W) - b.y) < 6); }); for (const g of drop) this.fill(g.t); this.gardens = this.gardens.filter((g) => !drop.includes(g)); if (this.gardens.length !== n) { this.index(); this.changed(); } }
    if (this.order && !s.drama.hasMotion("erdbau")) this.order = undefined; // the council never got round to it
    if (s.season() === "winter" || s.krank.quarantine || s.land.ration > 0) return; const P = s.reife.people();
    if (!this.small && d >= ERDE.day && P >= ERDE.people && d - this.last > ERDE.pause && r.chance(ERDE.chance)) this.idea();
    if (this.big || this.order || P < ERDE.big.people || d - this.lastBig < ERDE.big.pause || !r.chance(ERDE.big.chance * (this.fast() > 1 ? 1.8 : 1)) || s.drama.hasMotion("erdbau")) return; this.propose();
  }
  private idea(): boolean { const s = this.s, r = this.r; for (const k of r.shuffle<EarthKind>(["garden", "mound", "plot", "bank"])) { if (!this.knows(k)) continue; const q = this.find(k); if (!q || !this.fits(k, q.tiles.length)) continue; const a = q.who ?? r.pick(s.living().filter((x) => CREW.has(x.info.job) && s.age(x) >= 17)); if (!a) continue; this.small = { kind: k, tiles: q.tiles, ...(q.to ? { to: q.to } : {}), done: 0, need: q.tiles.length * ERDE.work[k], part: 0, since: s.dayAbs(), who: a.info.id, ...(q.home ? { home: q.home } : {}) }; s.outbox.push(s.initMsg()); s.addChron("misc", s.chronist.say(`erde_${k}`, T.start[k].map((f) => f(a.info.name))), [a.info.id], 0); return true; } return false; }
  private propose(now = false): boolean {
    const s = this.s, d = s.dayAbs(), K = this.r.shuffle<EarthKind>(["pond", "widen", "narrow", "flatten", "raise"]).sort((p, q) => (this.n[p] ?? 0) - (this.n[q] ?? 0)); for (const k of K) { if (!now && (!this.knows(k) || d - (this.no[k] ?? -999) < 360)) continue; const q = this.find(k); if (!q || !this.fits(k, q.tiles.length)) continue; const cost = Math.round((ERDE.cost[k]! + q.tiles.length * ERDE.tile) * (s.vermesser.on() ? 0.85 : 1)); if (!now && s.treasury < cost + 150) continue;
      this.order = { kind: k, tiles: q.tiles, ...(q.to ? { to: q.to } : {}), cost }; if (now) { this.begin(this.order); this.order = undefined; } else { this.lastBig = d; s.drama.motion({ kind: "ext", ext: "erdbau", prio: 3 }); } return true; } return false;
  }
  private begin(o: Order) { this.big = { kind: o.kind, tiles: o.tiles, ...(o.to ? { to: o.to } : {}), done: 0, need: o.tiles.length * ERDE.work[o.kind], part: 0, since: this.s.dayAbs() }; this.s.outbox.push(this.s.initMsg()); }

  // ------------------------------------------------------------ the work
  /** sim.workTask: spades, baskets and carts */
  workTask(a: Agent, dur: number): Task | undefined {
    const s = this.s, r = this.r; if (!CREW.has(a.info.job) || s.stormUntil > s.T || s.season() === "winter") return undefined; const lk = this.leak && r.chance(0.5) ? this.leak : undefined, k = this.small && (!this.big || r.chance(0.3)) ? "small" as const : "big" as const, J = this[k]; if (!lk && !J) return undefined;
    if (!r.chance((lk ? 0.2 : k === "big" ? 0.2 : J!.who === a.info.id ? 0.6 : 0.07) * (a.info.job === "farmer" ? 0.45 : 1)) || s.living().filter((x) => x.task?.kind === (lk ? "erde_leck" : `erde_${k}`)).length >= (lk ? 3 : k === "big" ? Math.ceil(ERDE.big.crew / Math.max(1, this.fast() * 0.7)) : ERDE.crew)) return undefined;
    const tiles = lk?.t ?? J!.tiles, at = r.pick(tiles), W = this.W, dry = (p: { x: number; y: number }) => s.map.terrain[p.y * W + p.x] !== "water"; let L = s.neighbourTiles({ x: at % W, y: Math.floor(at / W) }, 1).filter(dry); if (!L.length) L = s.neighbourTiles({ x: at % W, y: Math.floor(at / W) }, 3).filter(dry); if (!L.length) return undefined;
    if (lk) return s.taskHelpers(a).outside(L, "working", dur, T.leakWalk, r.pick(T.leakDo), { kind: "erde_leck", carryDo: "tools", onDone: (x) => { if (this.leak !== lk) return; lk.done += dur; s.drama.addRep(x, 0.005); if (lk.done >= ERDE.mend) this.mend(x); } });
    return s.taskHelpers(a).outside(L, "working", dur, T.walk[J!.kind], r.pick(T.work[J!.kind]), { kind: `erde_${k}`, carryDo: "tools", onDone: (x) => { if (this[k] !== J) return; J!.done += dur * (0.7 + 0.3 * (s.smithy?.toolMult?.(x) ?? 1)) * (k === "big" ? this.fast() : 1); if (k === "big") { const w = Math.min(Math.max(0, s.treasury), dur * 0.02); s.treasury -= w; x.coins += w; } s.drama.addRep(x, 0.003); this.advance(k, x); } });
  }
  /** hills grow and shrink in four steps, water comes last */
  private advance(k: "big" | "small", who?: Agent) {
    const s = this.s, J = this[k]!, f = clamp(J.done / J.need), part = Math.floor(f * 4); if (J.to && part > J.part && f < 1) { const E = s.map.elevation, u = (part - J.part) / (4 - J.part); J.tiles.forEach((i, q) => { E[i] = Math.round((E[i]! + (J.to![q]! - E[i]!) * u) * 1000) / 1000; }); J.part = part; this.changed(); } if (f >= 1) this.finish(k, who);
  }
  /** bagger.ts: the large job has moved on without anybody with a spade */
  push() { if (this.big) this.advance("big"); }
  private changed() { const s = this.s; s.indexWorld(); s.outbox.push(s.initMsg()); }
  private bare(L: number[]) { const S = new Set(L), m = this.s.map; m.props = m.props.filter((p) => !S.has(Math.floor(p.y) * this.W + Math.floor(p.x))); }
  /** water becomes a meadow again, as high as the land around it */
  private fill(L: number[]) { const m = this.s.map, S = new Set(L); for (const i of L) { if (m.terrain[i] !== "water" && m.terrain[i] !== "sand") continue; const N = this.round(i, 2.9).filter((j) => !S.has(j) && !this.wet(j) && m.elevation[j] !== undefined); m.terrain[i] = "meadow"; if (N.length) m.elevation[i] = Math.round(N.reduce((a, j) => a + m.elevation[j]!, 0) / N.length * 1000) / 1000; } }
  private finish(k: "big" | "small", who?: Agent) {
    const s = this.s, J = this[k]!, m = s.map, K = J.kind, n = J.tiles.length; this[k] = undefined; this.n[K] = (this.n[K] ?? 0) + 1; if (k === "big") this.lastBig = s.dayAbs(); else this.last = s.dayAbs(); this.earth = clamp(this.earth + ERDE.earth[K] * n, 0, ERDE.heap); this.bare(J.tiles);
    if (J.to) J.tiles.forEach((i, q) => { m.elevation[i] = J.to![q]!; if (m.terrain[i] === "forest") m.terrain[i] = "grass"; });
    if (K === "garden" || K === "pond" || K === "widen") { const h = this.high(J.tiles).lo; for (const i of J.tiles) { m.terrain[i] = "water"; m.elevation[i] = Math.round(Math.max(0, h - 0.02) * 1000) / 1000; } }
    if (K === "garden") { this.gardens.push({ t: J.tiles, b: J.home ?? "" }); this.index(); } else if (K === "pond") this.ponds.push(J.tiles); else if (K === "widen") this.wide.push(...J.tiles); else if (K === "narrow") { this.fill(J.tiles); const S = new Set(J.tiles); this.wide = this.wide.filter((i) => !S.has(i)); } else if (K === "raise") this.hills.push(...J.tiles); else if (K === "mound") this.mounds.push(...J.tiles); else if (K === "bank") this.safe.push(...J.tiles);
    // nobody stands in the new water
    for (const a of s.living()) if (!a.inside && this.wet(Math.floor(a.y) * this.W + Math.floor(a.x)) && J.tiles.includes(Math.floor(a.y) * this.W + Math.floor(a.x))) { const p = s.nearestWalkable(Math.floor(a.x), Math.floor(a.y)); a.x = p.x + 0.5; a.y = p.y + 0.5; a.task = undefined; }
    this.changed(); s.entw.forget(); const a = who ?? s.agents.get(J.who ?? ""), nm = a?.alive ? a.info.name : T.somebody; if (k === "big") for (const x of s.living()) s.life.addJoy(x, 0.01); else if (a?.alive) s.life.addJoy(a, 0.06); s.addChron(k === "big" ? "festival" : "misc", s.chronist.say(`erde_fertig_${K}`, T.done[K].map((f) => f(nm, Math.max(1, s.dayAbs() - J.since)))), a?.alive ? [a.info.id] : [], 0);
  }

  // ------------------------------------------------------------ hardship
  private fate(d: number) { const s = this.s, lv = s.reife.level("leak"); if (lv <= 0 || this.leak || d - this.last < 6 || s.season() === "winter" || !(this.ponds.length + this.gardens.length + this.wide.length) || !this.r.chance(ERDE.leak * lv * (this.clay ? 0.3 : 1))) return; this.spring(); }
  /** a pond runs dry, or a piece of the dug bank slides into the river */
  private spring(): boolean {
    const s = this.s, r = this.r, B = this.wide.filter((i) => !this.safe.some((j) => Math.abs(j % this.W - i % this.W) < 3 && Math.abs(Math.floor(j / this.W) - Math.floor(i / this.W)) < 3)); if (this.leak) return false;
    if (B.length && r.chance(ERDE.slip) || B.length && !this.ponds.length && !this.gardens.length) { const c = r.pick(B), L = this.round(c, 2.3).filter((i) => !this.wet(i) && s.map.terrain[i] !== undefined && !s.blocked[i]); if (!L.length) return false; this.leaks++; this.leak = { t: L.slice(0, 5), done: 0, slip: true }; for (const i of this.leak.t) if (s.map.terrain[i] !== "road") s.map.terrain[i] = "sand"; this.bare(this.leak.t); this.changed(); s.addChron("event", s.chronist.say("erde_rutsch", T.slip), [], 0); this.ask(); return true; }
    const P = [...this.ponds.map((t) => ({ t, b: "" })), ...this.gardens]; if (!P.length) return false; const q = r.pick(P), home = s.bById.get(q.b)?.name; this.leaks++; this.leak = { t: q.t, done: 0, ...(home ? { name: home } : {}) }; for (const i of q.t) s.map.terrain[i] = "sand"; this.changed(); s.addChron("event", s.chronist.say(home ? "erde_leck_garten" : "erde_leck", home ? T.dryGarden.map((f) => f(home)) : T.dry), [], 0); this.ask(); return true;
  }
  private ask() { const s = this.s; if (!this.clay && !s.drama.hasMotion("erde_lehm")) s.drama.motion({ kind: "ext", ext: "erde_lehm", prio: 4 }); }
  private mend(a?: Agent) { const s = this.s, k = this.leak; if (!k) return; this.leak = undefined; if (k.slip) { for (const i of k.t) if (s.map.terrain[i] === "sand") s.map.terrain[i] = "grass"; this.safe.push(...k.t); } else for (const i of k.t) s.map.terrain[i] = "water"; this.changed(); s.addChron("event", s.chronist.say("erde_dicht", T.mended.map((f) => f(a?.info.name ?? T.somebody))), a ? [a.info.id] : [], 0); }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.erdbau = { text: () => { const o = this.order; return o ? T.motion[o.kind as "pond"](o.cost) : T.motionGone; }, lean: (a) => { const o = this.order; if (!o) return -1; return (a.beliefs.Neues ?? 0) * 0.4 + a.info.temperament.curiosity * 0.25 + 0.1 + (s.treasury > o.cost * 2 ? 0.15 : -0.2) + (a.info.job === "miller" ? (o.kind === "narrow" ? -0.3 : 0.2) : a.info.job === "farmer" ? (o.kind === "narrow" ? 0.3 : 0) : 0); }, apply: (_q, pass) => { const o = this.order; this.order = undefined; if (!o) return ""; if (!pass) { this.no[o.kind] = s.dayAbs(); return T.motionNo; } if (s.treasury < o.cost || this.big || o.tiles.some((i) => s.blocked[i] || s.map.terrain[i] === "road")) return T.motionLate; s.treasury -= o.cost; this.begin(o); return T.motionYes; } };
    s.drama.extMotions.erde_lehm = { text: () => T.clayMotion(50), lean: (a) => a.info.conscience * 0.4 + a.info.temperament.anxiety * 0.3 + (s.treasury > 200 ? 0.15 : -0.3) - 0.1, apply: (_q, pass) => { if (!pass || s.treasury < 50) return T.clayNo; s.treasury -= 50; this.clay = true; return T.clayYes; } };
  }
  god(ev: "pond_leaks" | "good_earth") {
    const s = this.s; if (ev === "pond_leaks") { if (!this.spring()) s.addChron("event", T.bucket, [], 0); return; } if (this.leak) this.mend(); let any = false; for (const k of ["big", "small"] as const) { const J = this[k]; if (J) { J.done = J.need; this.finish(k); any = true; } }
    if (!any && !this.propose(true)) { for (const a of s.living()) s.life.addJoy(a, 0.02); s.addChron("festival", T.sandbox, [], 0); }
  }
  /** the duck race needs a real pond with water in it */
  pond(): { x: number; y: number; r: number } | undefined { const p = this.ponds.find((q) => this.wet(q[0]!)); if (!p) return undefined; const W = this.W, x = p.reduce((a, i) => a + i % W, 0) / p.length + 0.5, y = p.reduce((a, i) => a + Math.floor(i / W), 0) / p.length + 0.5; return { x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100, r: Math.round(Math.sqrt(p.length / Math.PI) * 100) / 100 }; }
  notes(a: Agent): string[] { return this.small?.who === a.info.id ? [T.note[this.small.kind]] : this.gardens.some((g) => g.b === a.info.homeId) ? [T.notePond] : []; }
  view(): EarthView | undefined {
    const n = Object.values(this.n).reduce((p, q) => p + q, 0), W = this.W, xy = (L: number[]) => L.map((i) => [i % W, Math.floor(i / W)] as [number, number]), one = (k: "big" | "small") => { const J = this[k]; return J && { kind: J.kind, pct: Math.min(99, Math.floor(clamp(J.done / J.need) * 100)), tiles: xy(J.tiles), n: this.s.living().filter((x) => x.task?.kind === `erde_${k}` && x.phase === "do").length }; }; const big = one("big"), small = one("small"); if (!n && !big && !small) return undefined;
    return { n: this.n, earth: Math.round(this.earth), ponds: this.ponds.length, gardens: this.gardens.length, wide: this.wide.length, ...(big ? { big } : {}), ...(small ? { small } : {}), ...(this.leak ? { leak: { tiles: xy(this.leak.t), pct: Math.min(99, Math.round(this.leak.done / ERDE.mend * 100)), ...(this.leak.name ? { name: this.leak.name } : {}), ...(this.leak.slip ? { slip: true as const } : {}) } } : {}), ...(this.leaks ? { leaks: this.leaks } : {}), ...(this.clay ? { clay: true as const } : {}) };
  }
}
