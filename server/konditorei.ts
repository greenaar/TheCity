// [Pastry shop] A window full of reasons (server/konditorei.ts, class Konditorei, sim.konditorei).
//  • Project `konditorei` (85 people): every day another cake in the window. People buy a slice, or stand in front of the glass and think. Whoever has a birthday gets
//    a cake; for weddings there is one with storeys, on the square, where everybody can see it.
//  • Once a year, in spring, the great baking contest, with judges who take it more seriously than their work.
//  • Hardship, gate "cake" (reife.ts): the wedding cake collapses. The council may have every cake above three storeys checked by a mason. God mode:
//    `cake_collapses` and `cake_for_all`.
import type { PastryView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { alive, choose } from "./amt.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/konditorei.ts";

export const TORTE = { open: [8.5, 18] as const, price: 2, most: 7, contest: 62, end: 80, bad: 0.4, alone: 0.012, pause: 45, safe: 0.12, birthday: 0.6 };
export interface TorteSave { v: 1; who?: string; kind: number; sold: number; year: number; best?: string; tall: number; fell: number; check?: boolean; last: number; show?: { d: number; what: "contest" | "wedding" } }

export class Konditorei {
  who?: string; /** today's cake */ private kind = 0; sold = 0; private year = -1; best?: string; /** wedding cakes */ tall = 0; fell = 0; check = false; private last = -999; /** a cake on the square today */ show?: TorteSave["show"]; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 773 + 277 + Math.floor(this.s.T)); }
  save(): TorteSave { return { v: 1, who: this.who, kind: this.kind, sold: this.sold, year: this.year, best: this.best, tall: this.tall, fell: this.fell, check: this.check, last: this.last, show: this.show }; }
  load(d?: TorteSave) { this.who = d?.who; this.kind = d?.kind ?? 0; this.sold = d?.sold ?? 0; this.year = d?.year ?? -1; this.best = d?.best; this.tall = d?.tall ?? 0; this.fell = d?.fell ?? 0; this.check = d?.check ?? false; this.last = d?.last ?? -999; this.show = d?.show; this.reseed(); }
  house() { return this.s.buildings.find((b) => b.kind === "konditorei" && b.construction === undefined); }
  mods(): Partial<Record<Lever, number>>[] { return this.house() && alive(this.s, this.who) ? [{ laune: 0.004 }] : []; }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(), y = d % 360; if (!this.house()) return; if (this.show && this.show.d !== d) this.show = undefined; this.kind = (this.kind + r.int(1, T.cake.length - 1)) % T.cake.length;
    let a = alive(s, this.who); if (a && s.age(a) > 74) a = undefined; if (!a) { a = choose(s, r, (x) => x.info.temperament.sociability * 0.4 + x.info.temperament.curiosity * 0.3, ["baker", "miller"], [18, 60]); if (!a) return; const was = this.who; this.who = a.info.id; s.life.addJoy(a, 0.1); s.addChron("event", (was ? T.heir : T.first)(a.info.name), [a.info.id], 0); }
    const B = s.living().filter((x) => x !== a && s.age(x) >= 1 && (s.T - x.birthAbs) % (360 * 1440) < 1440 && !s.entw.isVisitor(x)); for (const x of B) { if (!r.chance(TORTE.birthday)) continue; const g = Math.floor(s.age(x)); s.life.addJoy(x, 0.06); this.sold++; s.story("torte_geburt", 12, "misc", s.chronist.say("cake_birthday", T.birthday.map((f) => f(x.info.name, g))), [x.info.id], 0); }
    if (y >= TORTE.contest && y < TORTE.end && s.isSunday() && this.year !== s.year() && !s.krank.quarantine) this.contest(a);
    const lv = this.level(); if (lv > 0 && !this.show && d - this.last > TORTE.pause && r.chance(TORTE.alone * lv)) this.collapse();
  }
  private level() { return this.s.reife.level("cake") * (this.check ? TORTE.safe : 1); }
  private contest(cook: Agent) { const s = this.s, r = this.r, L = s.living().filter((x) => x !== cook && s.age(x) >= 14 && !s.krank.of(x) && !s.entw.isVisitor(x) && !x.inside?.startsWith("@")).sort((p, q) => q.info.temperament.stubbornness + r.next() - p.info.temperament.stubbornness - r.next()).slice(0, 5); if (L.length < 4) return; this.year = s.year(); const [a, b] = L as [Agent, Agent]; this.best = a.info.name; this.show = { d: s.dayAbs(), what: "contest" }; s.life.addJoy(a, 0.12); s.drama.addRep(a, 0.05); s.life.addJoy(b, -0.02); s.setRel(b, a, (b.rel[a.info.id] ?? 0) - 0.05); for (const x of s.living()) s.life.addJoy(x, 0.015); s.addChron("festival", s.chronist.say("cake_contest", T.contest.map((f) => f(a.info.name, b.info.name))), [a.info.id, b.info.id], 0); }
  /** sim.ts, marry */
  wedding(m: Agent, f: Agent) { const s = this.s, r = this.r; if (!this.house() || !alive(s, this.who)) return; this.tall++; this.show = { d: s.dayAbs(), what: "wedding" }; if (s.dayAbs() - this.last > TORTE.pause && r.chance(TORTE.bad * this.level())) { this.collapse(m, f); return; } s.life.addJoy(m, 0.04); s.life.addJoy(f, 0.04); s.story("torte_hoch", 25, "festival", s.chronist.say("cake_tall", T.tall.map((g) => g(m.info.name, f.info.name))), [m.info.id, f.info.id], 0); }
  // ------------------------------------------------------------ hardship
  private collapse(m?: Agent, f?: Agent) { const s = this.s, c = alive(s, this.who); if (!c) return; this.last = s.dayAbs(); this.fell++; this.show = undefined; s.setEmotion(c, "grief", 0.6); s.life.addJoy(c, -0.08); for (const x of [m, f]) if (x) s.life.addJoy(x, -0.03); s.addChron("event", m && f ? s.chronist.say("cake_wedding_falls", T.fallsWedding.map((g) => g(c.info.name, m.info.name, f.info.name))) : s.chronist.say("cake_falls", T.falls.map((g) => g(c.info.name))), [c.info.id, ...(m && f ? [m.info.id, f.info.id] : [])], 0); if (!this.check && !s.drama.hasMotion("torte_statik")) s.drama.motion({ kind: "ext", ext: "torte_statik", prio: 3 }); }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.torte_statik = { text: () => T.motion, lean: (a) => a.info.conscience * 0.4 + a.info.temperament.anxiety * 0.3 + (["mason", "carpenter"].includes(a.info.job) ? 0.6 : 0) - (a.info.id === this.who ? 0.8 : 0) - 0.2, apply: (_q, pass) => { if (!pass) return T.motionNo; this.check = true; return T.motionYes; } };
  }
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, b = this.house(), h = s.hour(); if (!b || h < TORTE.open[0] - 1 || h > TORTE.open[1] - 0.5 || s.krank.of(a) || s.entw.isVisitor(a)) return false; const { inside, outside } = s.taskHelpers(a);
    if (a.info.id === this.who) { if (!r.chance(0.5)) return false; s.assign(a, inside(b, "working", r.range(60, 130), T.workWalk, r.pick(T.work), { kind: "backstube" })); return true; }
    if (h < TORTE.open[0] || s.age(a) < 4 || !alive(s, this.who)) return false; const kid = s.age(a) < 14; if (this.show && h >= 11 && r.chance(kid ? 0.3 : 0.12) && s.living().filter((x) => x.task?.kind === "torte_schau").length < 16) { s.assign(a, outside(s.tiles.plaza, "eating", r.range(20, 40), T.showWalk, r.pick(T.show), { kind: "torte_schau", onDone: (x) => { s.life.addJoy(x, 0.015); } })); return true; }
    if (!r.chance(kid ? 0.07 : 0.02 + a.info.temperament.sociability * 0.03) || s.living().filter((x) => x.task?.kind === "torte").length >= TORTE.most) return false; const pay = a.coins >= TORTE.price * 3; if (!pay && !kid) return false;
    if (!pay || r.chance(0.2)) { s.assign(a, outside(s.neighbourTiles(b.door, 1), "idle", r.range(8, 18), T.walk, r.pick(T.window), { kind: "torte" })); return true; }
    s.assign(a, inside(b, "eating", r.range(15, 35), T.walk, r.pick(T.eat)(T.cake[this.kind]!), { kind: "torte", onDone: (x) => { const w = alive(s, this.who); x.coins -= TORTE.price; if (w) w.coins += TORTE.price * 0.6; s.treasury += TORTE.price * 0.4; this.sold++; s.life.addJoy(x, 0.018); x.needs.hunger = clamp(x.needs.hunger - 0.2); x.needs.social = clamp(x.needs.social - 0.15); } })); return true;
  }
  god(ev: "cake_collapses" | "cake_for_all") { const s = this.s; if (ev === "cake_collapses") { if (this.house() && alive(s, this.who)) this.collapse(); else s.addChron("event", T.pie, [], 0); return; } for (const a of s.living()) s.life.addJoy(a, 0.03); if (this.house()) { this.show = { d: s.dayAbs(), what: "contest" }; this.sold += s.living().length; } s.addChron("festival", this.house() ? T.all : T.bun, [], 0); }
  notes(a: Agent): string[] { return a.info.id === this.who ? [T.note] : []; }
  view(): PastryView | undefined { if (!this.house()) return undefined; const s = this.s, h = s.hour(); return { who: alive(s, this.who)?.info.name, today: T.cake[this.kind]!, sold: this.sold, ...(this.show?.d === s.dayAbs() && h >= 9 && h < 19 ? { show: this.show.what } : {}), ...(this.best ? { best: this.best } : {}), ...(this.tall ? { tall: this.tall } : {}), ...(this.check ? { check: true as const } : {}), ...(this.fell ? { fell: this.fell } : {}) }; }
}
