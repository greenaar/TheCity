// [Dairy] Butter and cheese (server/kaeserei.ts, class Kaeserei, sim.kaeserei).
//  • Project `kaeserei` (45 people, two cows): milk becomes wheels of cheese that ripen in a cellar for two months. The cheese gets a name of its own,
//    the hand that makes it gets better, and what is ripe goes to the stores, to the market and to the towns that order it.
//  • Every autumn the best wheel is cut open on the square.
//  • Hardship, gate "dairy" (reife.ts): the cellar gets too warm and half of it spoils, or the best wheel is gone one morning. The council may pay for a
//    deep cellar with a lock. God mode: `spoiled_cellar` and `golden_wheel`.
import type { DairyView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { alive, choose } from "./amt.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/kaeserei.ts";

export const KAESE = { cows: 2, milk: 0.045, most: 0.9, ripe: 60, keep: 40, give: 4, price: 5, order: [12, 24] as const, size: 3, feast: 215, spoil: 0.014, pause: 60, bad: 6, cost: 90, safe: 0.2 };
interface Wheel { day: number; q: number }
export interface KaeseSave { v: 1; who?: string; name?: string; skill: number; milk: number; wheels: Wheel[]; made: number; sold: number; orders: number; next: number; best?: { year: number; q: number }; bad: number; lost: number; vault?: boolean; last: number }

export class Kaeserei {
  who?: string; /** what the cheese is called */ name?: string; skill = 0.2; private milk = 0; wheels: Wheel[] = []; made = 0; sold = 0; orders = 0; private next = 0; best?: KaeseSave["best"]; /** the cellar is being cleaned until this day */ bad = 0; lost = 0; vault = false; private last = -999; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 641 + 163 + Math.floor(this.s.T)); }
  save(): KaeseSave { return { v: 1, who: this.who, name: this.name, skill: this.skill, milk: this.milk, wheels: this.wheels, made: this.made, sold: this.sold, orders: this.orders, next: this.next, best: this.best, bad: this.bad, lost: this.lost, vault: this.vault, last: this.last }; }
  load(d?: KaeseSave) { this.who = d?.who; this.name = d?.name; this.skill = d?.skill ?? 0.2; this.milk = d?.milk ?? 0; this.wheels = d?.wheels ?? []; this.made = d?.made ?? 0; this.sold = d?.sold ?? 0; this.orders = d?.orders ?? 0; this.next = d?.next ?? 0; this.best = d?.best; this.bad = d?.bad ?? 0; this.lost = d?.lost ?? 0; this.vault = d?.vault ?? false; this.last = d?.last ?? -999; this.reseed(); }
  house() { return this.s.buildings.find((b) => b.kind === "kaeserei" && b.construction === undefined); }
  private cows() { return this.s.herde.view()?.cows ?? 0; }
  /** entwicklung.ts: is there anybody to milk? */
  possible() { return this.cows() >= KAESE.cows; }
  mods(): Partial<Record<Lever, number>>[] { return this.house() && alive(this.s, this.who) ? [{ handel: 1.01, laune: 0.002 }] : []; }
  private ripe(w: Wheel) { return this.s.dayAbs() - w.day >= KAESE.ripe; }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(); if (!this.house()) return; let a = alive(s, this.who); if (a && s.age(a) > 72) a = undefined;
    if (!a) { a = choose(s, r, (x) => x.info.conscience * 0.4, ["farmer", "shepherd", "miller"], [16, 62]); if (!a) return; const was = this.who; this.who = a.info.id; this.name ??= r.pick(T.names); this.next ||= d + r.int(...KAESE.order); s.life.addJoy(a, 0.1); s.addChron("event", was ? T.heir(a.info.name, this.name) : T.first(a.info.name, this.name), [a.info.id], 0); }
    if (this.bad > d) return; this.milk += Math.min(KAESE.most, this.cows() * KAESE.milk); a.coins += 0.4; while (this.milk >= 1) { this.milk--; this.made++; this.skill = clamp(this.skill + 0.006 * (1 - this.skill)); this.wheels.push({ day: d, q: clamp(0.2 + this.skill * 0.6 + r.range(-0.15, 0.2)) }); } while (this.wheels.length > KAESE.keep) this.eat(a);
    const R = this.wheels.filter((w) => this.ripe(w)); if (R.length > 4 && d % 3 === 0) this.eat(a);
    const t = s.nachbarn.towns; if (t.length && d >= this.next) { this.next = d + r.int(...KAESE.order); if (R.length >= KAESE.size) { const L = [...R].sort((x, y) => y.q - x.q).slice(0, KAESE.size), sum = Math.round(L.reduce((n, w) => n + KAESE.price * (1 + w.q * 1.5), 0)); this.wheels = this.wheels.filter((w) => !L.includes(w)); this.sold += L.length; this.orders++; s.treasury += Math.round(sum * 0.6); a.coins += sum * 0.4; s.story("kaese_bestellung", 18, "event", s.chronist.say("kaese_ordered", T.ordered.map((f) => f(r.pick(t).name, this.name!, sum))), [a.info.id], 0); } }
    const y = Math.floor(d / 360); if (d % 360 >= KAESE.feast && d % 360 < 260 && this.best?.year !== y && R.length) this.feast(a, y);
    const lv = s.reife.level("dairy") * (this.vault ? KAESE.safe : 1); if (lv > 0 && this.wheels.length > 5 && d - this.last > KAESE.pause && r.chance(KAESE.spoil * lv * (s.season() === "summer" ? 2 : 1))) { if (r.chance(0.6)) this.spoil(); else this.theft(); }
  }
  /** the oldest wheel goes to the stores */
  private eat(a: Agent) { const w = this.wheels.shift(); if (!w) return; this.s.economy.add("kaese", KAESE.give * (0.8 + w.q * 0.4)); this.sold++; a.coins += 0.5; }
  private feast(a: Agent, y: number) { const s = this.s, w = this.wheels.filter((x) => this.ripe(x)).sort((p, q) => q.q - p.q)[0]!; this.wheels.splice(this.wheels.indexOf(w), 1); this.best = { year: y, q: w.q }; s.economy.add("kaese", KAESE.give); s.drama.addRep(a, 0.04); for (const x of s.living()) if (s.age(x) > 2) s.life.addJoy(x, 0.01 + w.q * 0.015); s.addChron("festival", s.chronist.say("kaese_fest", T.feast.map((f) => f(this.name!, a.info.name, Math.round((s.dayAbs() - w.day) / 30)))), [a.info.id], 0); }
  // ------------------------------------------------------------ hardship
  private ask() { const s = this.s; if (!this.vault && !s.drama.hasMotion("kaese_keller")) s.drama.motion({ kind: "ext", ext: "kaese_keller", prio: 4 }); }
  private spoil() { const s = this.s, n = Math.ceil(this.wheels.length * this.r.range(0.35, 0.6)), a = alive(s, this.who); this.last = s.dayAbs(); this.bad = this.last + KAESE.bad; this.wheels.splice(0, n); this.lost += n; if (a) { s.life.addJoy(a, -0.08); s.setEmotion(a, "sadness", 0.7); } s.addChron("event", s.chronist.say("kaese_warm", T.spoiled.map((f) => f(n, this.name ?? "?"))), a ? [a.info.id] : [], 0); this.ask(); }
  private theft() { const s = this.s, r = this.r, a = alive(s, this.who), w = [...this.wheels].sort((x, y) => y.q - x.q)[0]!; this.last = s.dayAbs(); this.wheels.splice(this.wheels.indexOf(w), 1); this.lost++; const L = s.living().filter((x) => s.age(x) >= 12 && x !== a && !s.entw.isVisitor(x) && x.info.conscience < 0.5), by = L.length ? r.pick(L) : undefined; if (a) s.setEmotion(a, "anger", 0.7); if (by) { s.setEmotion(by, "shame", 0.5); s.drama.addRep(by, -0.05); if (a) s.setRel(a, by, (a.rel[by.info.id] ?? 0) - 0.25); } s.addChron("conflict", s.chronist.say("kaese_weg", T.stolen.map((f) => f(this.name ?? "?", by?.info.name ?? T.mouse))), [...(a ? [a.info.id] : []), ...(by ? [by.info.id] : [])], 0); this.ask(); }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.kaese_keller = { text: () => T.motion(KAESE.cost), lean: (a) => a.info.conscience * 0.4 + a.info.temperament.anxiety * 0.2 + (a.info.id === this.who ? 0.6 : 0) + (s.treasury > 260 ? 0.05 : -0.4) - 0.2, apply: (_q, pass) => { if (!pass || s.treasury < KAESE.cost) return T.motionNo; s.treasury -= KAESE.cost; this.vault = true; return T.motionYes; } };
  }
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, b = this.house(), h = s.hour(); if (!b || h < 7 || h >= 18 || s.entw.isVisitor(a) || s.krank.of(a)) return false; const me = a.info.id === this.who, { inside } = s.taskHelpers(a); if (me ? !r.chance(0.7) : s.age(a) < 5 || this.bad > s.dayAbs() || !this.wheels.some((w) => this.ripe(w)) || !r.chance(0.02)) return false;
    s.assign(a, inside(b, me ? "working" : "eating", me ? r.range(80, 160) : r.range(12, 25), me ? T.workWalk : T.walk, r.pick(me ? T.work : T.taste), { kind: me ? "kaesen" : "kaeseprobe", onDone: (x) => { if (me) return; x.needs.hunger = Math.max(0, x.needs.hunger - 0.25); s.life.addJoy(x, 0.01); if (x.coins > 4 && s.age(x) >= 14) { x.coins -= 1; const m = alive(s, this.who); if (m) m.coins += 1; } } })); return true;
  }
  god(ev: "spoiled_cellar" | "golden_wheel") { const s = this.s, a = alive(s, this.who); if (ev === "spoiled_cellar") { if (this.house() && this.wheels.length) this.spoil(); else s.addChron("event", T.sour, [], 0); return; } s.treasury += 60; s.economy.add("kaese", 12); for (const x of s.living()) s.life.addJoy(x, 0.02); if (a) { this.skill = clamp(this.skill + 0.15); s.drama.addRep(a, 0.08); } s.addChron("festival", this.house() && this.name ? T.golden(this.name) : T.goldenFarm, a ? [a.info.id] : [], 0); }
  notes(a: Agent): string[] { return a.info.id === this.who && this.name ? [T.note(this.name)] : []; }
  view(): DairyView | undefined { if (!this.house()) return undefined; const d = this.s.dayAbs(), a = alive(this.s, this.who), O = this.wheels[0]; return { ...(a ? { who: a.info.name } : {}), name: this.name ?? "", wheels: this.wheels.length, ripe: this.wheels.filter((w) => this.ripe(w)).length, sold: this.sold, skill: Math.round(this.skill * 100), ...(O ? { oldest: d - O.day } : {}), ...(this.orders ? { orders: this.orders } : {}), ...(this.bad > d ? { bad: this.bad - d } : {}), ...(this.vault ? { vault: true as const } : {}), ...(this.lost ? { lost: this.lost } : {}) }; }
}
