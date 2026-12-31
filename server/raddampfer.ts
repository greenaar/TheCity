// [Paddle steamer] Down the river and up again, with a band (server/raddampfer.ts, class Raddampfer, sim.raddampfer).
//  • Project `dampfersteg` (180 people, after the steam engine): a landing with a ticket hut and a small paddle steamer. From spring to autumn it sails three
//    times a day, down the river, up the river and home; under a bridge it folds its funnel. Guests come from outside, on Sundays there is music.
//  • Hardship, gate "aground" (reife.ts): it runs onto a sandbank. Everybody on board has time, everybody on the bank pulls. The council may put somebody with
//    a sounding pole on the bow. God mode: `steamer_aground` and `moonlight_trip`.
import { riverAt } from "../shared/river.ts";
import { steamerAt } from "../shared/dampfer.ts";
import type { SteamerView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { alive, choose } from "./amt.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/raddampfer.ts";

export const DAMPF = { from: 20, to: 266, at: [10, 13.5, 16.5] as const, board: 0.8, trip: 100, reach: 24, seats: 20, price: 3, guest: 1, bad: 0.012, pause: 45, stuck: [80, 200] as const, safe: 0.15, cost: 120, pull: 300 };
interface Trip { from: number; until: number; /** the last one of the evening, with lanterns */ moon?: boolean }
export interface DampfSave { v: 1; who?: string; trip?: Trip; aboard?: string[]; done: number; runs: number; rides: number; guests: number; stuck?: number; at?: number; pulled: number; plan?: number; grounds: number; pole?: boolean; last: number; moon?: number }

export class Raddampfer {
  who?: string; trip?: Trip; /** who was there when it cast off */ private aboard: string[] = []; /** the last departure that was dealt with (minute) */ private done = -1; runs = 0; rides = 0; guests = 0; /** aground until this minute; where, as a share of the trip */ stuck?: number; private at = 0; private pulled = 0; private plan?: number; grounds = 0; pole = false; private last = -999; /** the day of the trip by moonlight */ private moon?: number; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 991 + 107 + Math.floor(this.s.T)); }
  save(): DampfSave { return { v: 1, who: this.who, trip: this.trip, aboard: this.aboard, done: this.done, runs: this.runs, rides: this.rides, guests: this.guests, stuck: this.stuck, at: this.at, pulled: this.pulled, plan: this.plan, grounds: this.grounds, pole: this.pole, last: this.last, moon: this.moon }; }
  load(d?: DampfSave) { this.who = d?.who; this.trip = d?.trip; this.aboard = d?.aboard ?? []; this.done = d?.done ?? -1; this.runs = d?.runs ?? 0; this.rides = d?.rides ?? 0; this.guests = d?.guests ?? 0; this.stuck = d?.stuck; this.at = d?.at ?? 0; this.pulled = d?.pulled ?? 0; this.plan = d?.plan; this.grounds = d?.grounds ?? 0; this.pole = d?.pole ?? false; this.last = d?.last ?? -999; this.moon = d?.moon; this.reach = undefined; this.reseed(); }
  house() { return this.s.buildings.find((b) => b.kind === "dampfersteg" && b.construction === undefined); }
  mods(): Partial<Record<Lever, number>>[] { return this.house() && alive(this.s, this.who) ? [{ laune: 0.005, zuzug: 1.03, handel: 1.02 }] : []; }
  private season() { const d = this.s.dayAbs() % 360; return d >= DAMPF.from && d < DAMPF.to; }
  private runsToday() { const s = this.s; return !!this.house() && !!alive(s, this.who) && this.season() && s.stormUntil <= s.T && !s.krank.quarantine; }
  private reach?: { day: number; y: number; y0: number; y1: number };
  /** how far it can go: bridges are no obstacle, stepping stones and the rope ferry are */
  range(): { y: number; y0: number; y1: number } | undefined {
    const s = this.s, b = this.house(), d = s.dayAbs(); if (!b) return undefined; if (this.reach?.day === d) return this.reach; const m = s.map, y = b.y + (b.h >> 1), no = new Set([...s.stege.rows(), ...(m.ferry ? [m.ferry.y] : [])]), wet = (q: number) => { const c = Math.floor(riverAt(this.s.map, q)), t = m.terrain[q * m.width + c]; return t === "water" || t === "road"; };
    let a = y, z = y; while (a > 3 && y - a < DAMPF.reach && !no.has(a - 2) && wet(a - 1)) a--; while (z < m.height - 4 && z - y < DAMPF.reach && !no.has(z + 2) && wet(z + 1)) z++; this.reach = { day: d, y, y0: a, y1: z }; return this.reach;
  }
  /** everybody who has come for a trip and is at the landing or on board */
  private waiting() { const b = this.house(); return b ? this.s.living().filter((x) => x.task?.kind === "dampfer" && x.inside === b.id) : []; }
  private riders() { return this.trip ? this.waiting().filter((x) => this.aboard.includes(x.info.id)) : []; }
  private k() { const t = this.trip; return !t ? 0 : this.stuck !== undefined ? this.at : clamp((this.s.T - t.from) / (t.until - t.from)); }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(); if (!this.house()) return; let a = alive(s, this.who); if (a && s.age(a) > 72) a = undefined; if (this.moon !== undefined && this.moon < d) this.moon = undefined;
    if (!a) { a = choose(s, r, (x) => x.info.temperament.stubbornness * 0.3 + x.info.temperament.sociability * 0.3 - x.info.temperament.anxiety * 0.4, ["smith", "merchant", "hunter"], [26, 62]); if (!a) return; const was = this.who; this.who = a.info.id; s.life.addJoy(a, 0.12); s.addChron("event", (was ? T.heir : T.first)(a.info.name), [a.info.id], 0); }
    this.plan = undefined; const lv = s.reife.level("aground") * (this.pole ? DAMPF.safe : 1); if (lv > 0 && this.season() && this.runs > 5 && d - this.last > DAMPF.pause && r.chance(DAMPF.bad * lv)) this.plan = d;
  }
  /** the departures of today, in minutes */
  private times() { const d = this.s.dayAbs() * 1440; return [...DAMPF.at.map((h) => d + h * 60), ...(this.moon === this.s.dayAbs() ? [d + 20.5 * 60] : [])]; }
  tick() {
    const s = this.s, r = this.r; if (this.stuck !== undefined) { if (s.T >= this.stuck || this.pulled >= DAMPF.pull) this.free(); return; }
    if (this.trip) { const t = this.trip; if (this.plan === s.dayAbs() && this.k() > 0.25 && this.k() < 0.8 && r.chance(0.08)) { this.ground(); return; } if (s.T >= t.until) { for (const a of this.riders()) a.task!.until = s.T; this.trip = undefined; return; } for (const a of this.waiting()) if (!this.aboard.includes(a.info.id)) a.task!.until = s.T; /* missed it */ return; }
    const at = this.times().find((t) => t > this.done && s.T >= t); if (at === undefined) return; this.done = at; if (s.T > at + 30 || !this.runsToday()) { for (const a of this.waiting()) a.task!.until = s.T; return; } const R = this.range(); if (!R || R.y1 - R.y0 < 5) return;
    const moon = at % 1440 > 1200; this.trip = { from: s.T, until: s.T + DAMPF.trip, ...(moon ? { moon: true } : {}) }; this.runs++; const n = r.int(0, moon ? 12 : 7); this.guests += n; s.treasury += n * DAMPF.guest; this.aboard = this.waiting().map((x) => x.info.id); for (const a of this.riders()) a.task!.until = this.trip.until;
  }
  // ------------------------------------------------------------ hardship
  private ground(): boolean {
    const s = this.s, r = this.r, t = this.trip; if (!t || this.stuck !== undefined) return false; this.at = this.k(); const n = r.range(...DAMPF.stuck); this.stuck = s.T + n; this.pulled = 0; this.plan = undefined; this.last = s.dayAbs(); this.grounds++; const L = this.riders(), a = alive(s, this.who); for (const x of L) { x.task!.until = this.stuck + 60; s.setEmotion(x, x.info.temperament.anxiety > 0.5 ? "fear" : "curious", 0.5); }
    s.addChron("event", s.chronist.say("dampf_sand", T.sand.map((f) => f(a?.info.name ?? T.somebody, L.length + 3))), [...(a ? [a.info.id] : []), ...L.slice(0, 2).map((x) => x.info.id)], 0); if (!this.pole && !s.drama.hasMotion("dampf_lot")) s.drama.motion({ kind: "ext", ext: "dampf_lot", prio: 4 }); return true;
  }
  private free() {
    const s = this.s, t = this.trip, a = alive(s, this.who), L = this.riders(), H = s.living().filter((x) => x.task?.kind === "dampfzug"), len = t ? t.until - t.from : DAMPF.trip; this.stuck = undefined; if (t) { t.from = s.T - this.at * len; t.until = t.from + len; }
    for (const x of L) { x.task!.until = t?.until ?? s.T; s.life.addJoy(x, 0.03); for (const y of L) if (x !== y) s.setRel(x, y, (x.rel[y.info.id] ?? 0) + 0.08); } for (const x of H) { x.task!.until = s.T; s.life.addJoy(x, 0.03); s.drama.addRep(x, 0.02); } s.addChron("misc", s.chronist.say("dampf_frei", T.free.map((f) => f(a?.info.name ?? T.somebody))), a ? [a.info.id] : [], 0);
  }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.dampf_lot = { text: () => T.motion(DAMPF.cost), lean: (a) => a.info.conscience * 0.4 + a.info.temperament.anxiety * 0.3 + (s.treasury > 350 ? 0.1 : -0.4) - 0.05, apply: (_q, pass) => { if (!pass || s.treasury < DAMPF.cost) return T.motionNo; s.treasury -= DAMPF.cost; this.pole = true; return T.motionYes; } };
  }
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, b = this.house(), h = s.hour(), age = s.age(a); if (!b || age < 4 || s.krank.of(a) || s.entw.isVisitor(a) || !alive(s, this.who)) return false; const { inside, outside } = s.taskHelpers(a);
    if (a.info.id === this.who) { if (!this.season() ? !r.chance(0.3) || h > 15 || h < 8 : h < 8 || h > 18) return false; s.assign(a, inside(b, "working", r.range(50, 110), T.workWalk, r.pick(this.season() ? T.work : T.paint), { kind: "dampfkapitaen" })); return true; }
    if (this.stuck !== undefined) {
      const R = this.range(); if (!R || age < 12 || !r.chance(0.12) || s.living().filter((x) => x.task?.kind === "dampfzug").length >= 14) return false; const y = steamerAt(R.y, R.y0, R.y1, this.at).y, L = s.fluss.bank().filter((p) => Math.abs(p.y - y) < 3); if (!L.length || Math.hypot(L[0]!.x - a.x, L[0]!.y - a.y) > 45) return false; const dur = r.range(20, 45);
      s.assign(a, outside(L, "working", dur, T.pullWalk, r.pick(T.pull), { kind: "dampfzug", onDone: (x) => { this.pulled += dur; x.needs.social = clamp(x.needs.social - 0.2); } })); return true;
    }
    if (this.trip || !this.runsToday() || a.coins < DAMPF.price * 3) return false; const next = this.times().find((t) => t > this.done && t > s.T); if (next === undefined || next - s.T > DAMPF.board * 60 || next - s.T < 8 || Math.hypot(b.door.x - a.x, b.door.y - a.y) > 60 || !r.chance((s.isSunday() ? 0.25 : 0.12) + a.info.temperament.curiosity * 0.05) || s.living().filter((x) => x.task?.kind === "dampfer").length >= DAMPF.seats) return false;
    s.assign(a, inside(b, "idle", next - s.T + DAMPF.trip, T.walk, r.pick(next % 1440 > 1200 ? T.moon : T.ride), { kind: "dampfer", onDone: (x) => { if (this.aboard.includes(x.info.id)) { this.aboard = this.aboard.filter((id) => id !== x.info.id); this.rides++; const p = Math.min(Math.max(0, x.coins), DAMPF.price); x.coins -= p; s.treasury += p; s.life.addJoy(x, 0.035); x.needs.curiosity = clamp(x.needs.curiosity - 0.45); x.needs.social = clamp(x.needs.social - 0.35); } } })); return true;
  }
  god(ev: "steamer_aground" | "moonlight_trip") { const s = this.s; if (ev === "steamer_aground") { if (!this.ground()) s.addChron("event", this.house() ? T.moored : T.tub, [], 0); return; } if (this.stuck !== undefined) this.free(); for (const a of s.living()) s.life.addJoy(a, 0.025); if (this.house() && s.hour() < 20 && this.season()) this.moon = s.dayAbs(); s.addChron("festival", this.house() ? T.moonlight : T.paper, [], 0); }
  notes(a: Agent): string[] { return a.info.id === this.who && this.house() ? [T.note] : []; }
  view(): SteamerView | undefined {
    const b = this.house(), R = this.range(); if (!b || !R) return undefined; const s = this.s, t = this.trip, n = (t ? this.riders() : this.waiting()).length, next = this.runsToday() && !t ? this.times().find((q) => q > this.done && q > s.T) : undefined;
    return { who: alive(s, this.who)?.info.name, y: R.y, y0: R.y0, y1: R.y1, runs: this.runs, rides: this.rides, guests: this.guests, ...(t ? { p: Math.round(this.k() * 1e4) / 1e4, len: Math.round(t.until - t.from), ...(t.moon ? { moon: true as const } : {}) } : {}), ...(n ? { in: n } : {}), ...(this.stuck !== undefined ? { stuck: Math.max(1, Math.round(this.stuck - s.T)) } : {}), ...(next !== undefined ? { next: next % 1440 } : {}), ...(!this.season() ? { winter: true as const } : {}), ...(this.pole ? { pole: true as const } : {}), ...(this.grounds ? { grounds: this.grounds } : {}) };
  }
}
