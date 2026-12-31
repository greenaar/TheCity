// [Department store] Three floors and a lift (server/kaufhaus.ts, class Kaufhaus, sim.kaufhaus).
//  • Project `kaufhaus` (180 people, after electric light): open on weekdays, windows that change with the seasons, and the first lift of the country round.
//    People come for a button and leave with a lamp. A small part of what they spend goes to the treasury.
//  • Hardship, gate "lift" (reife.ts): the lift stops between two floors. Whoever is in it gets to know each other. The council may pay for a second cable.
//    God mode: `lift_stops` and `sale_day`.
import type { StoreView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { alive, choose } from "./amt.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/kaufhaus.ts";

export const KAUF = { from: 9, to: 19, inside: 14, bad: 0.035, safe: 0.12, pause: 40, stuck: [70, 180] as const, cost: 180, price: [2, 6] as const, tax: 0.25, sale: 0.05 };
export interface KaufSave { v: 1; who?: string; sold: number; stops: number; stuck?: number; cable?: boolean; last: number; plan?: number; sale?: number }

export class Kaufhaus {
  who?: string; sold = 0; stops = 0; /** the lift stands still until this minute */ stuck?: number; cable = false; private last = -999; private plan?: number; /** the day of the big sale */ sale?: number; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 859 + 61 + Math.floor(this.s.T)); }
  save(): KaufSave { return { v: 1, who: this.who, sold: this.sold, stops: this.stops, stuck: this.stuck, cable: this.cable, last: this.last, plan: this.plan, sale: this.sale }; }
  load(d?: KaufSave) { this.who = d?.who; this.sold = d?.sold ?? 0; this.stops = d?.stops ?? 0; this.stuck = d?.stuck; this.cable = d?.cable ?? false; this.last = d?.last ?? -999; this.plan = d?.plan; this.sale = d?.sale; this.reseed(); }
  house() { return this.s.buildings.find((b) => b.kind === "kaufhaus" && b.construction === undefined); }
  mods(): Partial<Record<Lever, number>>[] { return this.house() && alive(this.s, this.who) ? [{ handel: 1.05, zuzug: 1.03, laune: 0.004 }] : []; }
  on() { const s = this.s, h = s.hour(); return !!this.house() && !!alive(s, this.who) && !s.isSunday() && h >= KAUF.from && h < KAUF.to && !s.krank.quarantine; }
  private shoppers(all = false) { const b = this.house(); return b ? this.s.living().filter((x) => x.task?.kind === "kaufhaus" && (all || x.inside === b.id)) : []; }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(); if (!this.house()) return; let a = alive(s, this.who); if (a && s.age(a) > 72) a = undefined; if (!a) { a = choose(s, r, (x) => x.info.temperament.sociability * 0.4 + x.info.conscience * 0.2, ["merchant", "weaver"], [24, 62]); if (!a) return; const was = this.who; this.who = a.info.id; s.life.addJoy(a, 0.1); s.addChron("event", (was ? T.heir : T.first)(a.info.name), [a.info.id], 0); }
    if (this.sale !== undefined && this.sale < d) this.sale = undefined; if (this.sale === undefined && !s.isSunday() && r.chance(KAUF.sale)) { this.sale = d; s.story("ausverkauf", 40, "misc", s.chronist.say("ausverkauf", T.sale.map((f) => f(a.info.name))), [a.info.id], 0); }
    this.plan = undefined; const lv = s.reife.level("lift") * (this.cable ? KAUF.safe : 1); if (lv > 0 && this.sold > 20 && d - this.last > KAUF.pause && r.chance(KAUF.bad * lv)) this.plan = d * 1440 + r.range(11, 17) * 60;
  }
  tick() { const s = this.s; if (this.stuck !== undefined) { if (s.T >= this.stuck) this.free(); return; } if (this.plan === undefined || s.T < this.plan) return; if (s.T > this.plan + 120 || !this.on()) { this.plan = undefined; return; } if (this.shoppers().length > 1) this.halt(); }
  // ------------------------------------------------------------ hardship
  private halt(): boolean { const s = this.s, r = this.r, L = r.shuffle(this.shoppers()).slice(0, 4); if (!L.length) return false; this.plan = undefined; this.last = s.dayAbs(); this.stops++; this.stuck = s.T + r.range(...KAUF.stuck); for (const a of L) { a.task!.until = this.stuck; s.setEmotion(a, "fear", a.info.temperament.anxiety); s.life.addJoy(a, -0.02); } const a = L[0]!; s.addChron("event", s.chronist.say("lift_steht", T.stops.map((f) => f(a.info.name, L.length))), L.slice(0, 3).map((x) => x.info.id), 0); if (!this.cable && !s.drama.hasMotion("lift_seil")) s.drama.motion({ kind: "ext", ext: "lift_seil", prio: 4 }); return true; }
  private free() { const s = this.s, r = this.r, L = this.shoppers(); this.stuck = undefined; if (!L.length) return; for (const a of L) for (const b of L) if (a !== b) s.setRel(a, b, (a.rel[b.info.id] ?? 0) + 0.1); const a = r.pick(L); s.life.addJoy(a, 0.04); s.addChron("misc", s.chronist.say("lift_frei", T.free.map((f) => f(a.info.name))), [a.info.id], 0); }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.lift_seil = { text: () => T.motion(KAUF.cost), lean: (a) => a.info.temperament.anxiety * 0.5 + a.info.conscience * 0.3 + (s.treasury > 450 ? 0.1 : -0.4) - 0.1, apply: (_q, pass) => { if (!pass || s.treasury < KAUF.cost) return T.motionNo; s.treasury -= KAUF.cost; this.cable = true; return T.motionYes; } };
  }
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, b = this.house(); if (!b || !this.on() || s.age(a) < 6 || s.krank.of(a)) return false; const { inside, outside } = s.taskHelpers(a), sale = this.sale === s.dayAbs();
    if (a.info.id === this.who) { s.assign(a, inside(b, "working", r.range(60, 120), T.workWalk, r.pick(T.work), { kind: "kaufwart" })); return true; }
    if (s.hour() > KAUF.to - 0.7 || !r.chance((0.05 + a.info.temperament.curiosity * 0.05) * (sale ? 2.5 : 1))) return false; const cost = r.range(...KAUF.price) * (sale ? 0.5 : 1);
    if (a.coins > cost + 8 && this.shoppers(true).length < KAUF.inside) { s.assign(a, inside(b, "trading", r.range(25, 55), T.walk, r.pick(T.shop), { kind: "kaufhaus", onDone: (x) => { if (x.coins < cost) return; this.sold++; x.coins -= cost; const k = alive(s, this.who); if (k) k.coins += cost * 0.2; s.treasury += cost * KAUF.tax; s.life.addJoy(x, 0.03); x.needs.curiosity = clamp(x.needs.curiosity - 0.3); } })); return true; }
    s.assign(a, outside(s.neighbourTiles(b.door, 2), "idle", r.range(10, 22), T.lookWalk, r.pick(T.look), { kind: "schaufenster", onDone: (x) => { s.life.addJoy(x, 0.008); x.needs.curiosity = clamp(x.needs.curiosity - 0.15); } })); return true;
  }
  god(ev: "lift_stops" | "sale_day") { const s = this.s; if (ev === "lift_stops") { if (this.stuck !== undefined || !this.halt()) s.addChron("event", this.house() ? T.empty : T.bucket, [], 0); return; } this.stuck = undefined; if (this.house()) this.sale = s.dayAbs(); for (const x of s.living()) s.life.addJoy(x, 0.025); s.addChron("festival", this.house() ? T.big : T.pedlar, [], 0); }
  notes(a: Agent): string[] { return a.info.id === this.who ? [T.note] : []; }
  view(): StoreView | undefined { if (!this.house()) return undefined; const s = this.s, n = this.shoppers().length; return { who: alive(s, this.who)?.info.name, sold: this.sold, ...(this.on() ? { on: true as const } : {}), ...(n ? { inside: n } : {}), ...(this.sale === s.dayAbs() ? { sale: true as const } : {}), ...(this.stuck !== undefined ? { stuck: Math.max(1, Math.round(this.stuck - s.T)) } : {}), ...(this.cable ? { cable: true as const } : {}), ...(this.stops ? { stops: this.stops } : {}) }; }
}
