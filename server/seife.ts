// [Soap maker] Soap from ash and tallow (server/seife.ts, class Seifensieder, sim.seife).
//  • Project `seifensiederei` (65 people, the law on soap): every few days a kettle full of bars, with a scent for each season. They go to the households,
//    wash day takes two thirds of the time, people fall ill less often, and a scented bar is a present people like to make.
//  • Hardship, gate "greensoap" (reife.ts): a batch turns everybody green for some days. The council may order that every batch is tried on its maker first.
//    God mode: `green_batch` and `rose_soap`.
import type { SoapView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { alive, choose } from "./amt.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/seife.ts";

export const SEIFE = { every: 6, batch: [9, 15] as const, most: 80, home: 0.35, price: 1.2, order: [20, 36] as const, size: 12, quick: 0.65, green: 0.07, days: [3, 5] as const, share: 0.45, pause: 75, cost: 25, safe: 0.1 };
export interface SeifeSave { v: 1; who?: string; skill: number; bars: number; made: number; sold: number; gifts: number; orders: number; next: number; boil: number; green?: number; greens: string[]; batches: number; test: boolean; last: number }

export class Seifensieder {
  who?: string; skill = 0.3; bars = 0; made = 0; sold = 0; gifts = 0; private orders = 0; private next = 0; private boil = 0; /** some people are green until this day */ green?: number; private greens: string[] = []; /** batches that went wrong */ batches = 0; test = false; private last = -999; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 563 + 41 + Math.floor(this.s.T)); }
  save(): SeifeSave { return { v: 1, who: this.who, skill: this.skill, bars: this.bars, made: this.made, sold: this.sold, gifts: this.gifts, orders: this.orders, next: this.next, boil: this.boil, green: this.green, greens: this.greens, batches: this.batches, test: this.test, last: this.last }; }
  load(d?: SeifeSave) { this.who = d?.who; this.skill = d?.skill ?? 0.3; this.bars = d?.bars ?? 0; this.made = d?.made ?? 0; this.sold = d?.sold ?? 0; this.gifts = d?.gifts ?? 0; this.orders = d?.orders ?? 0; this.next = d?.next ?? 0; this.boil = d?.boil ?? 0; this.green = d?.green; this.greens = d?.greens ?? []; this.batches = d?.batches ?? 0; this.test = d?.test ?? false; this.last = d?.last ?? -999; this.reseed(); }
  house() { return this.s.buildings.find((b) => b.kind === "seifensiederei" && b.construction === undefined); }
  private scent() { return T.scents[this.s.season()]; }
  mods(): Partial<Record<Lever, number>>[] { return this.house() && this.bars > 0 ? [{ gesund: 0.97, laune: 0.002 }] : []; }
  /** waschtag.ts: with good soap the linen is clean much sooner */
  quick() { if (this.bars < 1) return 1; this.bars -= 0.2; return SEIFE.quick; }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(); if (this.green !== undefined && d >= this.green) this.pale(); if (!this.house()) return; let a = alive(s, this.who); if (a && s.age(a) > 72) a = undefined;
    if (!a) { a = choose(s, r, (x) => x.info.conscience * 0.4 + x.info.temperament.curiosity * 0.2, ["tanner", "weaver", "farmer"], [16, 62]); if (!a) return; const was = this.who; this.who = a.info.id; this.next ||= d + r.int(...SEIFE.order); this.boil ||= d; s.life.addJoy(a, 0.1); s.addChron("event", was ? T.heir(a.info.name) : T.first(a.info.name), [a.info.id], 0); }
    const n = Math.min(this.bars, s.living().length * 0.008 * (1 + SEIFE.home)); this.bars -= n; s.geld.supply("seife", n); a.coins += 0.4 + n * 0.3;
    if (d >= this.boil && this.bars < SEIFE.most) { this.boil = d + SEIFE.every; const k = Math.round(r.int(...SEIFE.batch) * (0.7 + this.skill * 0.6)); this.bars = Math.min(SEIFE.most, this.bars + k); this.made += k; this.skill = clamp(this.skill + 0.015 * (1 - this.skill)); const lv = s.reife.level("greensoap") * (this.test ? SEIFE.safe : 1); if (lv > 0 && d - this.last > SEIFE.pause && r.chance(SEIFE.green * lv * (1.2 - this.skill))) this.goGreen(a); }
    const t = s.nachbarn.towns; if (t.length && d >= this.next) { this.next = d + r.int(...SEIFE.order); if (this.bars >= SEIFE.size * 1.5) { const sum = Math.round(SEIFE.size * SEIFE.price * (1 + this.skill)); this.bars -= SEIFE.size; this.sold += SEIFE.size; this.orders++; s.treasury += Math.round(sum * 0.6); a.coins += sum * 0.4; s.story("seife_bestellung", 30, "event", s.chronist.say("seife_bestellung", T.ordered.map((f) => f(r.pick(t).name, this.scent(), sum))), [a.info.id], 0); } }
  }
  // ------------------------------------------------------------ hardship
  private look(id: string, on: boolean) { const a = this.s.agents.get(id); if (!a?.alive || !!a.info.look.green === on) return; const { green: _, ...look } = a.info.look; a.info.look = on ? { ...look, green: true } : look; this.s.outbox.push({ type: "agentAdded", agent: a.info }); }
  private pale() { for (const id of this.greens) this.look(id, false); this.greens = []; this.green = undefined; this.s.story("seife_blass", 20, "misc", this.r.pick(T.pale), [], 0); }
  private goGreen(a?: Agent) { const s = this.s, r = this.r; if (this.green !== undefined) return; this.last = s.dayAbs(); this.batches++; this.green = s.dayAbs() + r.int(...SEIFE.days); this.greens = s.living().filter((x) => x === a || r.chance(SEIFE.share)).map((x) => x.info.id); for (const id of this.greens) { this.look(id, true); const x = s.agents.get(id)!; s.life.addJoy(x, s.age(x) < 14 ? 0.03 : -0.02); } if (a) { s.drama.addRep(a, -0.04); s.setEmotion(a, "shame", 0.6); } s.addChron("event", s.chronist.say("seife_gruen", T.green.map((f) => f(this.greens.length, a?.info.name ?? T.somebody))), a ? [a.info.id] : [], 0); if (!this.test && this.house() && !s.drama.hasMotion("seife_probe")) s.drama.motion({ kind: "ext", ext: "seife_probe", prio: 3 }); }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.seife_probe = { text: () => T.motion(SEIFE.cost), lean: (a) => a.info.conscience * 0.4 + a.info.temperament.anxiety * 0.3 - (a.info.id === this.who ? 0.8 : 0) + (this.greens.includes(a.info.id) ? 0.3 : 0) + (s.treasury > 80 ? 0.1 : -0.3), apply: (_q, pass) => { if (!pass || s.treasury < SEIFE.cost) return T.motionNo; s.treasury -= SEIFE.cost; this.test = true; return T.motionYes; } };
  }
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, b = this.house(), h = s.hour(); if (!b || h < 7 || h >= 19 || s.entw.isVisitor(a) || s.krank.of(a)) return false; const { inside } = s.taskHelpers(a), me = a.info.id === this.who;
    if (me) { if (h >= 17 || s.isSunday() || !r.chance(0.7)) return false; s.assign(a, inside(b, "working", r.range(80, 160), T.workWalk, r.pick(T.work), { kind: "seifensieden" })); return true; }
    if (this.bars < 2 || s.age(a) < 14 || a.coins < 6 || this.green !== undefined || !r.chance(0.014)) return false; const f = s.friendsOf(a, 3); if (!f.length) return false; const to = r.pick(f);
    s.assign(a, inside(b, "trading", r.range(10, 20), T.walk, r.pick(T.smell)(this.scent()), { kind: "seifengeschenk", onDone: (x) => { if (this.bars < 1 || x.coins < 2 || !to.alive) return; x.coins -= SEIFE.price; this.bars--; this.gifts++; const m = alive(s, this.who); if (m) m.coins += SEIFE.price; s.setRel(x, to, (x.rel[to.info.id] ?? 0) + 0.04); s.setRel(to, x, (to.rel[x.info.id] ?? 0) + 0.06); s.life.addJoy(to, 0.02); s.remember(to, T.gotMem(x.info.name, this.scent())); s.story("seife_geschenk", 30, "misc", s.chronist.say("seife_geschenk", T.gift.map((g) => g(x.info.name, to.info.name, this.scent()))), [x.info.id, to.info.id], 0); } })); return true;
  }
  god(ev: "green_batch" | "rose_soap") { const s = this.s, a = alive(s, this.who); if (ev === "green_batch") { if (this.green === undefined) this.goGreen(a); return; } if (this.green !== undefined) this.pale(); for (const x of s.living()) s.life.addJoy(x, 0.025); s.geld.supply("seife", s.living().length * 0.3); if (a) s.drama.addRep(a, 0.06); s.addChron("festival", T.roses, a ? [a.info.id] : [], 0); }
  notes(a: Agent): string[] { return [...(a.info.id === this.who && this.house() ? [T.note] : []), ...(a.info.look.green ? [T.noteGreen] : [])]; }
  view(): SoapView | undefined { if (!this.house()) { return this.green !== undefined ? { bars: 0, made: 0, sold: 0, gifts: 0, scent: "", green: Math.max(1, this.green - this.s.dayAbs()) } : undefined; } const a = alive(this.s, this.who); return { ...(a ? { who: a.info.name } : {}), bars: Math.floor(this.bars), made: this.made, sold: this.sold, gifts: this.gifts, scent: this.scent(), ...(this.green !== undefined ? { green: Math.max(1, this.green - this.s.dayAbs()) } : {}), ...(this.test ? { test: true as const } : {}) }; }
}
