// [Tug ferry] [Fishing contest] A raft on a rope, and the biggest fish of the year (server/angeln.ts, class Angeln, sim.angeln).
//  • From 50 people on a small raft hangs on a rope across the river. Whoever wants to pulls it over by hand and back again, children above all.
//  • Late every summer the fishing contest is held beside it: five to eight people sit on the bank all morning and say nothing, at noon the fish are weighed.
//  • Hardship, gate "bought" (reife.ts): the biggest fish was bought, and the price is still on it. The council may buy a proper scale and have every fish
//    looked into the mouth. God mode: `bought_fish` and `fishing_contest`.
import { riverAt } from "../shared/river.ts";
import type { AnglingView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import { alive } from "./amt.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/angeln.ts";

export const ANGEL = { people: 50, from: 176, to: 232, start: 8, weigh: 12.5, end: 14, ride: [10, 22] as const, /** minutes the raft waits for more */ board: 3, seats: 3, prize: 18, bad: 0.4, safe: 0.1, cost: 35, watch: 0.35 };
/** `inside` of somebody on the raft */ export const ON_TUG = "@tug";
interface Entry { id: string; /** kilograms */ kg: number }
export interface AngelSave { v: 1; row?: number; rides: number; day?: number; year: number; n: number; list: Entry[]; weighed?: boolean; best?: string; kg?: number; record: number; fakes: number; scale?: boolean }

export class Angeln {
  /** the raft is under way: when it casts off, when it is back at its own bank */ trip?: { from: number; until: number };
  /** the row of the rope */ row?: number; rides = 0; /** the day of the contest */ day?: number; private year = -1; n = 0; list: Entry[] = []; weighed = false; best?: string; kg = 0; record = 0; fakes = 0; scale = false; private force = false; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 967 + 89 + Math.floor(this.s.T)); }
  save(): AngelSave { return { v: 1, row: this.row, rides: this.rides, day: this.day, year: this.year, n: this.n, list: this.list, weighed: this.weighed, best: this.best, kg: this.kg, record: this.record, fakes: this.fakes, scale: this.scale }; }
  load(d?: AngelSave) { this.row = d?.row; this.rides = d?.rides ?? 0; this.day = d?.day; this.year = d?.year ?? -1; this.n = d?.n ?? 0; this.list = d?.list ?? []; this.weighed = d?.weighed ?? false; this.best = d?.best; this.kg = d?.kg ?? 0; this.record = d?.record ?? 0; this.fakes = d?.fakes ?? 0; this.scale = d?.scale ?? false; this.force = false; this.trip = undefined; for (const a of this.s.agents.values()) if (a.inside === ON_TUG) a.inside = undefined; this.reseed(); }
  private today() { return this.day === this.s.dayAbs(); }
  /** the water in a row: first and last tile; undefined = something crosses the river here, or the banks are no good */
  private span(y: number): [number, number] | undefined {
    const s = this.s, m = s.map, W = m.width, t = (x: number) => m.terrain[y * W + x], c = Math.floor(riverAt(this.s.map, y)); if (y < 2 || y > m.height - 3 || t(c) !== "water") return undefined; let a = c, b = c; while (t(a - 1) === "water" && c - a < 7) a--; while (t(b + 1) === "water" && b - c < 7) b++;
    return b - a > 7 || !s.walkable(y * W + a - 1) || !s.walkable(y * W + b + 1) ? undefined : [a, b];
  }
  private crossed(y: number) { const s = this.s, m = s.map, no = [...s.stege.rows(), ...(m.ferry ? [m.ferry.y] : [])]; return [-1, 0, 1].some((q) => m.terrain[(y + q) * m.width + Math.floor(riverAt(this.s.map, y + q))] !== "water" || no.includes(y + q)); }
  /** as near to the square as possible, away from landing stages and houses */
  private find(): number | undefined {
    const s = this.s, m = s.map, c = s.tiles.plaza[0]?.y ?? 36, piers = s.buildings.filter((b) => b.kind === "anleger" || b.kind === "dampfersteg" || b.kind === "badestelle"); let best: number | undefined, v = 1e9;
    for (let y = 3; y < m.height - 3; y++) { const R = this.span(y); if (!R || this.crossed(y) || piers.some((b) => y > b.y - 4 && y < b.y + b.h + 3) || s.buildings.some((b) => y >= b.y && y < b.y + b.h && b.x + b.w > R[0] - 2 && b.x < R[1] + 3) || !s.land.isKnown(y * m.width + R[0] - 1)) continue; const w = Math.abs(y - c) + (R[1] - R[0]) * 0.5; if (w < v) { v = w; best = y; } } return best;
  }
  /** the bank on the side of the square, close to the rope */
  private bank(near: number) { const y = this.row; if (y === undefined) return []; const px = this.s.tiles.plaza[0]?.x ?? 30, west = px < riverAt(this.s.map, y); return this.s.fluss.bank().filter((p) => Math.abs(p.y - y) <= near && p.x < riverAt(this.s.map, p.y) === west); }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(), doy = d % 360, y = Math.floor(d / 360); if (this.day !== undefined && this.day < d) this.clear(); if (s.reife.people() < ANGEL.people && this.row === undefined) return;
    if (this.row === undefined || !this.span(this.row) || this.crossed(this.row)) { const was = this.row; this.row = this.find(); if (this.row !== undefined && was === undefined && !this.rides) s.addChron("event", T.rope, [], 0); }
    if (this.row === undefined || this.day !== undefined || this.year === y || doy < ANGEL.from || doy > ANGEL.to || s.krank.quarantine || s.stormUntil > s.T || doy < ANGEL.to && !r.chance(0.1)) return; this.call();
  }
  private clear() { this.day = undefined; this.list = []; this.weighed = false; this.force = false; }
  private call(): boolean {
    const s = this.s, r = this.r; if (this.row === undefined || !this.bank(5).length) return false; const L = r.shuffle(s.living().filter((x) => s.age(x) >= 10 && s.age(x) < 80 && !s.entw.isVisitor(x) && !s.krank.of(x) && !x.inside?.startsWith("@") && !["priest", "monk"].includes(x.info.job))).sort((p, q) => q.info.temperament.stubbornness - q.info.temperament.sociability * 0.4 + (q.info.job === "hunter" ? 0.4 : 0) - (p.info.temperament.stubbornness - p.info.temperament.sociability * 0.4 + (p.info.job === "hunter" ? 0.4 : 0)));
    if (L.length < 5) return false; const pool = L.slice(0, 14), k = Math.min(pool.length, s.reife.people() >= 90 ? 8 : 5); this.list = r.shuffle(pool).slice(0, k).map((x) => ({ id: x.info.id, kg: 0 })); this.year = Math.floor(s.dayAbs() / 360); this.day = s.dayAbs(); this.weighed = false; const N = this.list.map((e) => s.agents.get(e.id)!.info.name); s.addChron("festival", s.chronist.say("angel_heute", T.today.map((f) => f(N[0]!, N[1]!, k))), this.list.slice(0, 2).map((e) => e.id), 0); return true;
  }
  tick() { const s = this.s; if (this.trip && s.T >= this.trip.until) { const L = s.living().filter((x) => x.task?.kind === "seilfaehre" && x.phase === "do" && !x.inside); this.trip = undefined; if (L.length) this.cast(L.slice(0, ANGEL.seats)); } if (!this.today() || this.weighed || s.hour() < ANGEL.weigh) return; this.weighed = true; this.weigh(); }
  /** noon: everything is laid on the scale */
  private weigh() {
    const s = this.s, r = this.r, L = this.list.map((e) => ({ e, a: alive(s, e.id) })).filter((x): x is { e: Entry; a: Agent } => !!x.a); if (!L.length) return; for (const { e, a } of L) e.kg = Math.round((0.2 + r.next() ** 2 * 5 * (0.7 + (1 - a.info.temperament.anxiety) * 0.3) + (a.info.job === "hunter" ? 0.4 : 0)) * 10) / 10; this.n++;
    const lv = this.force ? 1 : s.reife.level("bought") * (this.scale ? ANGEL.safe : 1); if (L.length > 1 && lv > 0 && (this.force || r.chance(ANGEL.bad * lv))) this.cheat(L.map((x) => x.a)); this.force = false;
    const W = [...L].filter((x) => x.e.kg > 0).sort((p, q) => q.e.kg - p.e.kg)[0]; if (!W) return; this.best = W.a.info.name; this.kg = W.e.kg; const rec = W.e.kg > this.record && this.record > 0; this.record = Math.max(this.record, W.e.kg); const p = Math.min(s.treasury, ANGEL.prize); s.treasury -= p; W.a.coins += p; s.life.addJoy(W.a, 0.12); s.drama.addRep(W.a, 0.05); s.economy.add("fisch", L.reduce((n, x) => n + x.e.kg, 0) * 0.6, "angeln");
    s.addChron("festival", rec ? s.chronist.say("angel_rekord", T.record.map((f) => f(W.a.info.name, W.e.kg))) : s.chronist.say("angel_sieg", T.won.map((f) => f(W.a.info.name, W.e.kg))), [W.a.info.id], 0); for (const a of s.living()) if (a.task?.kind === "angelschau") s.life.addJoy(a, 0.015);
  }
  // ------------------------------------------------------------ hardship
  /** the fish still has its price on */
  private cheat(L: Agent[]) { const s = this.s, a = this.r.weighted(L, (x) => 0.1 + (1 - x.info.conscience)), e = this.list.find((x) => x.id === a.info.id)!; this.fakes++; const kg = Math.round((this.r.range(5.5, 9)) * 10) / 10; e.kg = 0; a.coins = Math.max(0, a.coins - 4); s.drama.addRep(a, -0.1); s.setEmotion(a, "shame", 0.8); s.life.addJoy(a, -0.05); for (const x of L) if (x !== a) s.setRel(x, a, (x.rel[a.info.id] ?? 0) - 0.08); s.addChron("event", s.chronist.say("angel_kauf", T.bought.map((f) => f(a.info.name, kg))), [a.info.id], 0); if (!this.scale && !s.drama.hasMotion("angel_waage")) s.drama.motion({ kind: "ext", ext: "angel_waage", prio: 3 }); }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.angel_waage = { text: () => T.motion(ANGEL.cost), lean: (a) => a.info.conscience * 0.6 - a.info.temperament.sociability * 0.1 + (s.treasury > 100 ? 0.1 : -0.3), apply: (_q, pass) => { if (!pass || s.treasury < ANGEL.cost) return T.motionNo; s.treasury -= ANGEL.cost; this.scale = true; return T.motionYes; } };
  }
  /** sim.decide, before work: the contest */
  contest(a: Agent): boolean {
    const s = this.s, r = this.r, h = s.hour(); if (!this.today() || h < ANGEL.start - 0.5 || h > ANGEL.end || s.stormUntil > s.T || s.krank.of(a)) return false; const L = this.bank(5); if (!L.length) return false; const { outside } = s.taskHelpers(a), e = this.list.find((x) => x.id === a.info.id);
    if (e) { if (h >= ANGEL.weigh + 0.7) return false; const at = L[(this.list.indexOf(e) * 7 + 3) % L.length]!; s.assign(a, { kind: "angeln", activity: "idle", duration: Math.max(15, (ANGEL.weigh + 0.3 - h) * 60), intentWalk: T.fishWalk, intentDo: r.pick(h < ANGEL.weigh ? T.fish : T.scales), dest: at, noTalk: h < ANGEL.weigh }); return true; }
    if (h < ANGEL.weigh - 1.4 || s.age(a) < 4 || !r.chance(ANGEL.watch) || Math.hypot(L[0]!.x - a.x, L[0]!.y - a.y) > 36 || s.living().filter((x) => x.task?.kind === "angelschau").length >= 30) return false; s.assign(a, outside(L, "idle", r.range(30, 60), T.watchWalk, r.pick(T.watch), { kind: "angelschau", onDone: (x) => { s.life.addJoy(x, 0.015); x.needs.social = clamp(x.needs.social - 0.3); } })); return true;
  }
  /** sim.arrive: steps on while the raft lies at the bank; whoever comes too late waits for the next trip */
  board(a: Agent) {
    const s = this.s, t = a.task!; if (this.trip && s.T < this.trip.from) { a.inside = ON_TUG; t.until = this.trip.until; return; }
    if (this.trip && s.T < this.trip.until) { t.until = this.trip.until + 60; return; }
    this.cast([a]);
  }
  /** casts off with everybody who stands at the bank */
  private cast(L: Agent[]) { const s = this.s, from = s.T + ANGEL.board; this.trip = { from, until: from + this.r.range(...ANGEL.ride) }; for (const a of L) { a.inside = ON_TUG; a.task!.until = this.trip.until; } }
  /** after work: over on the rope and back */
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, h = s.hour(), age = s.age(a); if (this.row === undefined || this.today() && h < ANGEL.end || h < 8 || h > 20.5 || age < 6 || age > 72 || s.season() === "winter" || s.stormUntil > s.T || s.krank.of(a) || s.entw.isVisitor(a) || a.info.temperament.anxiety > 0.9 || !r.chance(age < 15 ? 0.09 : 0.025) || s.living().filter((x) => x.task?.kind === "seilfaehre").length >= ANGEL.seats) return false;
    const L = this.bank(1); if (!L.length || Math.hypot(L[0]!.x - a.x, L[0]!.y - a.y) > 30) return false; s.assign(a, { kind: "seilfaehre", activity: "exploring", duration: r.range(...ANGEL.ride), intentWalk: T.rideWalk, intentDo: r.pick(T.ride), dest: r.pick(L), enter: ON_TUG, noTalk: true, onDone: (x) => { if (x.inside === ON_TUG) x.inside = undefined; this.rides++; s.life.addJoy(x, 0.02); x.needs.curiosity = clamp(x.needs.curiosity - 0.25); if (r.chance(0.02)) { s.story("seil_nass", 25, "misc", s.chronist.say("seil_nass", T.wet.map((f) => f(x.info.name))), [x.info.id], 0); if (r.chance(0.3)) s.krank.infect(x, "cold"); } } }); return true;
  }
  god(ev: "bought_fish" | "fishing_contest") {
    const s = this.s; if (ev === "bought_fish") { if (this.today() && !this.weighed) { this.force = true; s.addChron("event", T.smell, [], 0); } else s.addChron("event", T.tin, [], 0); return; }
    if (this.today() || s.hour() > 9.5 || !this.call()) { for (const x of s.living()) s.life.addJoy(x, 0.02); s.addChron("festival", T.boot, [], 0); }
  }
  view(): AnglingView | undefined {
    if (this.row === undefined) return undefined; const s = this.s, R = this.span(this.row), h = s.hour(), doy = s.dayAbs() % 360, on = this.today() && h < ANGEL.end; if (!R) return undefined; const L = on ? this.bank(5) : []; let n = 0; for (const a of s.living()) if (a.inside === ON_TUG) n++;
    return { y: this.row, x0: R[0], x1: R[1], west: (s.tiles.plaza[0]?.x ?? 30) < riverAt(this.s.map, this.row), rides: this.rides, n: this.n, ...(n ? { in: n } : {}), ...(this.trip ? { trip: [this.trip.from % 1440, this.trip.until % 1440] as [number, number] } : {}), ...(on ? { on: (this.weighed ? 2 : 1) as 1 | 2, at: this.list.map((_, i) => { const p = L[(i * 7 + 3) % Math.max(1, L.length)]; return p ? [p.x, p.y] as [number, number] : [0, 0] as [number, number]; }) } : {}), ...(!on && this.year !== Math.floor(s.dayAbs() / 360) && doy < ANGEL.from ? { next: ANGEL.from - doy } : {}), ...(this.best ? { best: this.best, kg: this.kg } : {}), ...(this.fakes ? { fakes: this.fakes } : {}), ...(this.scale ? { scale: true as const } : {}) };
  }
}
