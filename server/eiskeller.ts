// [Ice house] Winter for later (server/eiskeller.ts, class Eiskeller, sim.eiskeller).
//  • Project `eiskeller` (55 people, one winter behind them): in winter people saw blocks out of the frozen river and pack them in straw. While there is ice, meat and
//    milk keep longer.
//  • On hot days somebody mixes ice, cream and whatever is ripe: a stall on the square, and a queue.
//  • Hardship, gate "icehouse" (reife.ts): the door was left open, or winter was too warm, and most of the ice is a puddle. The council may pay for a second door and more
//    straw. God mode: `ice_melts` and `ice_cream_day`.
import type { IceView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { Rng } from "./rng.ts";
import { T } from "./text/eiskeller.ts";

export const EIS = { from: 285, to: 352, full: 100, block: 3, crew: 5, melt: { spring: 0.25, summer: 0.5, autumn: 0.2, winter: 0 }, day: [100, 185] as const, every: [5, 9] as const, use: 5, hours: [13, 18.5] as const, price: 1, bad: 0.02, pause: 60, lost: 0.6, cost: 60, safe: 0.15, winter: 360 };
export interface EisSave { v: 1; stock: number; scoops: number; next: number; day?: { d: number; k: number }; melted: number; straw?: boolean; last: number; told?: number }

export class Eiskeller {
  /** percent of the cellar */ stock = 0; /** portions ever */ scoops = 0; private next = 0; /** the day of the stall and its flavour */ private day?: EisSave["day"]; melted = 0; straw = false; private last = -999; /** year in which "full" was told */ private told = -1; private r = new Rng(1); private registered = false; private ate = new Set<string>();
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 727 + 233 + Math.floor(this.s.T)); }
  save(): EisSave { return { v: 1, stock: this.stock, scoops: this.scoops, next: this.next, day: this.day, melted: this.melted, straw: this.straw, last: this.last, told: this.told }; }
  load(d?: EisSave) { this.stock = d?.stock ?? 0; this.scoops = d?.scoops ?? 0; this.next = d?.next ?? 0; this.day = d?.day; this.melted = d?.melted ?? 0; this.straw = d?.straw ?? false; this.last = d?.last ?? -999; this.told = d?.told ?? -1; this.ate.clear(); this.reseed(); }
  house() { return this.s.buildings.find((b) => b.kind === "eiskeller" && b.construction === undefined); }
  /** entwicklung.ts: nobody builds one before they have lived through a winter */
  possible() { return this.s.dayAbs() >= EIS.winter; }
  mods(): Partial<Record<Lever, number>>[] { return this.house() && this.stock > 3 ? [{ verderb: 0.82 }] : []; }
  private cutting() { const d = this.s.dayAbs() % 360; return d >= EIS.from && d < EIS.to && this.stock < EIS.full; }
  /** the stall is open right now */
  on() { const h = this.s.hour(); return !!this.house() && this.day?.d === this.s.dayAbs() && h >= EIS.hours[0] && h < EIS.hours[1]; }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(), y = d % 360; if (!this.house()) return; this.stock = Math.max(0, this.stock - EIS.melt[s.season()] * (this.straw ? 0.7 : 1)); this.ate.clear(); this.day = undefined;
    if (this.stock >= EIS.full * 0.9 && y >= EIS.from && this.told !== s.year()) { this.told = s.year(); s.addChron("event", s.chronist.say("ice_full", T.full), [], 0); }
    if (y >= EIS.day[0] && y < EIS.day[1] && d >= this.next && this.stock > EIS.use && s.stormUntil <= s.T && !s.krank.quarantine) { this.next = d + r.int(...EIS.every); this.stock -= EIS.use; this.day = { d, k: r.int(0, T.flavours.length - 1) }; s.story("eis_tag", 14, "festival", s.chronist.say("ice_cream", T.cream.map((f) => f(T.flavours[this.day!.k]!))), [], 0); }
    const lv = s.reife.level("icehouse") * (this.straw ? EIS.safe : 1); if (lv > 0 && this.stock > 25 && y < 270 && d - this.last > EIS.pause && r.chance(EIS.bad * lv)) this.thaw();
  }
  // ------------------------------------------------------------ hardship
  private thaw() { const s = this.s; this.last = s.dayAbs(); this.melted++; this.stock *= 1 - EIS.lost; for (const a of s.living()) s.life.addJoy(a, -0.01); s.addChron("event", s.chronist.say("ice_gone", T.gone), [], 0); if (!this.straw && !s.drama.hasMotion("eis_stroh")) s.drama.motion({ kind: "ext", ext: "eis_stroh", prio: 3 }); }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.eis_stroh = { text: () => T.motion(EIS.cost), lean: (a) => a.info.conscience * 0.3 + a.info.temperament.sociability * 0.3 + (s.treasury > 200 ? 0.05 : -0.4) - 0.1, apply: (_q, pass) => { if (!pass || s.treasury < EIS.cost) return T.motionNo; s.treasury -= EIS.cost; this.straw = true; return T.motionYes; } };
  }
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, b = this.house(), h = s.hour(); if (!b || s.krank.of(a) || s.entw.isVisitor(a)) return false; const { outside } = s.taskHelpers(a);
    if (this.on()) { if (s.age(a) < 4 || this.ate.has(a.info.id) || !r.chance(s.age(a) < 14 ? 0.75 : 0.4) || s.living().filter((x) => x.task?.kind === "eisessen").length >= 24) return false; this.ate.add(a.info.id); s.assign(a, outside(s.tiles.plaza, "eating", r.range(20, 40), T.creamWalk, r.pick(T.eat), { kind: "eisessen", onDone: (x) => { this.scoops++; s.life.addJoy(x, 0.03); if (x.coins > 3) { x.coins -= EIS.price; s.treasury += EIS.price; } } })); return true; }
    if (!this.cutting() || h < 8.5 || h > 15.5 || s.age(a) < 16 || s.age(a) > 64 || s.stormUntil > s.T || !r.chance(0.35) || s.living().filter((x) => x.task?.kind === "eisschneiden").length >= EIS.crew) return false;
    const L = s.tiles.river.filter((p) => Math.hypot(p.x - b.door.x, p.y - b.door.y) < 32); s.assign(a, outside(L.length ? L.sort((p, q) => Math.hypot(p.x - b.door.x, p.y - b.door.y) - Math.hypot(q.x - b.door.x, q.y - b.door.y)).slice(0, 12) : s.neighbourTiles(b.door, 2), "working", r.range(70, 130), T.cutWalk, r.pick(T.cut), { kind: "eisschneiden", carryWalk: "tools", carryDo: "tools", onDone: (x) => { this.stock = Math.min(EIS.full, this.stock + EIS.block); x.coins += 1.5; s.treasury = Math.max(0, s.treasury - 1.5); } })); return true;
  }
  god(ev: "ice_melts" | "ice_cream_day") { const s = this.s; if (ev === "ice_melts") { if (this.house() && this.stock > 1) this.thaw(); else s.addChron("event", T.puddle, [], 0); return; } for (const a of s.living()) s.life.addJoy(a, 0.03); if (this.house()) { this.stock = Math.max(this.stock, 60) - EIS.use; this.day = { d: s.dayAbs(), k: this.r.int(0, T.flavours.length - 1) }; this.ate.clear(); } s.addChron("festival", this.house() ? T.party(T.flavours[this.day!.k]!) : T.snowball, [], 0); }
  notes(): string[] { return []; }
  view(): IceView | undefined { if (!this.house()) return undefined; return { stock: Math.round(this.stock), scoops: this.scoops, ...(this.cutting() ? { cut: true as const } : {}), ...(this.on() ? { on: T.flavours[this.day!.k]! } : {}), ...(this.straw ? { straw: true as const } : {}), ...(this.melted ? { melted: this.melted } : {}) }; }
}
