// [Ferris wheel] The whole town for one coin (server/riesenrad.ts, class Riesenrad, sim.riesenrad).
//  • Project `riesenrad` (240 people, after the dynamo): eight cabins, hundreds of bulbs. It turns in the evening and on Sundays from noon on, not in winter and not in
//    a storm. Whoever rides sits in it, and is seen sitting in it: the view names the people in the cabins.
//  • Hardship, gate "wheel" (reife.ts): it stops with people at the top. Hours later they are fetched down, richer by a sunset. The council may pay for a hand crank.
//    God mode: `wheel_stops` and `night_of_lights`.
import type { WheelView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { alive, choose } from "./amt.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/riesenrad.ts";

export const RIESE = { from: 30, to: 268, week: [17, 22] as const, sunday: [12.5, 22] as const, cabins: 8, price: 1, watch: 14, bad: 0.03, pause: 40, stuck: [120, 230] as const, cost: 160, safe: 0.12 };
export interface RieseSave { v: 1; who?: string; rides: number; stops: number; stuck?: number; crank?: boolean; last: number; plan?: number }

export class Riesenrad {
  who?: string; rides = 0; stops = 0; /** stands still until this minute */ stuck?: number; crank = false; private last = -999; /** it will stop as soon as somebody is up there after this minute */ private plan?: number; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 797 + 283 + Math.floor(this.s.T)); }
  save(): RieseSave { return { v: 1, who: this.who, rides: this.rides, stops: this.stops, stuck: this.stuck, crank: this.crank, last: this.last, plan: this.plan }; }
  load(d?: RieseSave) { this.who = d?.who; this.rides = d?.rides ?? 0; this.stops = d?.stops ?? 0; this.stuck = d?.stuck; this.crank = d?.crank ?? false; this.last = d?.last ?? -999; this.plan = d?.plan; this.reseed(); }
  house() { return this.s.buildings.find((b) => b.kind === "riesenrad" && b.construction === undefined); }
  mods(): Partial<Record<Lever, number>>[] { return this.house() && alive(this.s, this.who) ? [{ laune: 0.005, zuzug: 1.03 }] : []; }
  on() { const s = this.s, d = s.dayAbs() % 360, h = s.hour(), H = s.isSunday() ? RIESE.sunday : RIESE.week; return !!this.house() && d >= RIESE.from && d < RIESE.to && h >= H[0] && h < H[1] && s.stormUntil <= s.T && !s.krank.quarantine && !!alive(s, this.who); }
  private riders(all = false): Agent[] { const b = this.house(); return b ? this.s.living().filter((x) => x.task?.kind === "riesenrad" && (all || x.inside === b.id)) : []; }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(); if (!this.house()) return; let a = alive(s, this.who); if (a && s.age(a) > 72) a = undefined; if (!a) { a = choose(s, r, (x) => x.info.conscience * 0.3 + x.info.temperament.curiosity * 0.3, ["smith", "carpenter"], [20, 60]); if (!a) return; const was = this.who; this.who = a.info.id; s.life.addJoy(a, 0.1); s.addChron("event", (was ? T.heir : T.first)(a.info.name), [a.info.id], 0); }
    this.plan = undefined; const lv = s.reife.level("wheel") * (this.crank ? RIESE.safe : 1); if (lv > 0 && this.rides > 10 && d - this.last > RIESE.pause && r.chance(RIESE.bad * lv)) this.plan = d * 1440 + r.range(18.5, 20.5) * 60;
  }
  tick() {
    const s = this.s; if (this.stuck !== undefined) { if (s.T >= this.stuck) this.free(); return; } if (this.plan === undefined || s.T < this.plan) return; if (s.T > this.plan + 100 || !this.on()) { this.plan = undefined; return; } if (this.riders().length > 1) this.halt();
  }
  // ------------------------------------------------------------ hardship
  private halt() { const s = this.s, r = this.r, L = this.riders(); if (!this.house() || !L.length) return false; this.plan = undefined; this.last = s.dayAbs(); this.stops++; this.stuck = s.T + r.range(...RIESE.stuck); for (const a of L) { a.task!.until = this.stuck; s.setEmotion(a, "fear", a.info.temperament.anxiety); s.life.addJoy(a, -0.02); } const a = L[0]!; s.addChron("event", s.chronist.say("wheel_stops", T.stops.map((f) => f(a.info.name, L.length))), L.slice(0, 3).map((x) => x.info.id), 0); if (!this.crank && !s.drama.hasMotion("rad_kurbel")) s.drama.motion({ kind: "ext", ext: "rad_kurbel", prio: 4 }); return true; }
  private free() { const s = this.s, r = this.r, L = this.riders(); this.stuck = undefined; if (!L.length) return; for (const a of L) { a.task!.until = Math.min(a.task!.until ?? s.T, s.T); s.life.addJoy(a, 0.04); for (const b of L) if (a !== b) s.setRel(a, b, (a.rel[b.info.id] ?? 0) + 0.12); } const a = r.pick(L); s.addChron("misc", s.chronist.say("wheel_free", T.free.map((f) => f(a.info.name))), [a.info.id], 0); }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.rad_kurbel = { text: () => T.motion(RIESE.cost), lean: (a) => a.info.temperament.anxiety * 0.4 + a.info.conscience * 0.4 + (s.treasury > 400 ? 0.1 : -0.4) - 0.1, apply: (_q, pass) => { if (!pass || s.treasury < RIESE.cost) return T.motionNo; s.treasury -= RIESE.cost; this.crank = true; return T.motionYes; } };
  }
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, b = this.house(); if (!b || !this.on() || s.age(a) < 5 || s.krank.of(a) || s.entw.isVisitor(a)) return false; const { inside, outside } = s.taskHelpers(a), h = s.hour();
    if (a.info.id === this.who) { s.assign(a, outside(s.neighbourTiles(b.door, 1), "working", r.range(50, 110), T.workWalk, r.pick(T.work), { kind: "radwart" })); return true; }
    if (h > (s.isSunday() ? RIESE.sunday : RIESE.week)[1] - 0.7 || !r.chance(0.07 + a.info.temperament.curiosity * 0.08)) return false; if (this.stuck === undefined && a.coins > 5 && a.info.temperament.anxiety < 0.85 && this.riders(true).length < RIESE.cabins && r.chance(0.75)) { s.assign(a, inside(b, "idle", r.range(18, 34), T.walk, r.pick(T.ride), { kind: "riesenrad", onDone: (x) => { this.rides++; x.coins -= RIESE.price; s.treasury += RIESE.price; s.life.addJoy(x, 0.035); x.needs.curiosity = clamp(x.needs.curiosity - 0.4); } })); return true; }
    if (s.living().filter((x) => x.task?.kind === "rad_schau").length >= RIESE.watch) return false; s.assign(a, outside(s.neighbourTiles(b.door, 3), "talking", r.range(15, 35), T.walk, r.pick(this.stuck !== undefined ? T.advice : T.watch), { kind: "rad_schau", onDone: (x) => { x.needs.social = clamp(x.needs.social - 0.25); s.life.addJoy(x, 0.008); } })); return true;
  }
  god(ev: "wheel_stops" | "night_of_lights") { const s = this.s; if (ev === "wheel_stops") { if (this.stuck !== undefined || !this.halt()) s.addChron("event", this.house() ? T.empty : T.cart, [], 0); return; } this.stuck = undefined; for (const a of s.living()) s.life.addJoy(a, 0.03); if (this.house()) this.rides += 40; s.addChron("festival", this.house() ? T.lights : T.swing, [], 0); }
  notes(a: Agent): string[] { return a.info.id === this.who ? [T.note] : []; }
  view(): WheelView | undefined { if (!this.house()) return undefined; const s = this.s, L = this.riders(); return { who: alive(s, this.who)?.info.name, rides: this.rides, ...(this.on() || L.length ? { on: true as const } : {}), ...(L.length ? { in: L.slice(0, RIESE.cabins).map((a) => a.info.id) } : {}), ...(this.stuck !== undefined ? { stuck: Math.max(1, Math.round(this.stuck - s.T)) } : {}), ...(this.crank ? { crank: true as const } : {}), ...(this.stops ? { stops: this.stops } : {}) }; }
}
