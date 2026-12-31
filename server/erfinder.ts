// [Inventors] A workshop full of things that do not work yet (server/erfinder.ts, class Erfinder, sim.erfinder).
//  • With the law of the spring and the council's workshop somebody curious becomes the inventor and builds one prototype after another:
//    a kite, a music box, spectacles, a fire engine, a town clock, and again and again a flying machine.
//  • Most attempts fail, and every failure teaches something: the next try has a better chance. What works stays and changes daily life.
//  • Hardship, gate "invent" (reife.ts): the workshop blows up, inventors ruin themselves, people fear the machines. The council may forbid it for a year.
import type { InventionId, InventorView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/erfinder.ts";

/** work in minutes, coins for one attempt, base chance, what it changes */
export const INVENT: Record<InventionId, { work: number; cost: number; luck: number; mods: Partial<Record<Lever, number>>; pop?: number }> = {
  kite: { work: 1400, cost: 6, luck: 0.4, mods: { laune: 0.004 } }, musicbox: { work: 2600, cost: 18, luck: 0.25, mods: { laune: 0.006 } }, spectacles: { work: 3200, cost: 22, luck: 0.22, mods: { lehre: 1.04, weben: 1.05 } },
  pump: { work: 4200, cost: 30, luck: 0.2, mods: {} }, clock: { work: 6000, cost: 45, luck: 0.15, mods: { fleiss: 1.03 }, pop: 100 }, wings: { work: 3600, cost: 25, luck: 0, mods: {} },
};
const ORDER: InventionId[] = ["kite", "musicbox", "spectacles", "pump", "clock"];
export const ERFINDER = { learn: 0.14, wings: 0.18, rest: [12, 30] as const, boom: 0.004, broke: 0.25, fear: 0.004, pause: 90, ban: 360, repair: 25, coins: 60 };
interface Work { id: InventionId; done: number; since: number }
export interface ErfinderSave { v: 1; who?: string; cur?: Work; tries: Partial<Record<InventionId, number>>; made: { id: InventionId; by: string; day: number }[]; next: number; last: number; ban: number; shut: number; fails: number; booms: number }

export class Erfinder {
  who?: string; cur?: Work; tries: ErfinderSave["tries"] = {}; made: ErfinderSave["made"] = []; fails = 0; booms = 0; /** forbidden, closed for repairs until this day */ ban = 0; shut = 0; private next = 0; private last = -999; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 379 + 23 + Math.floor(this.s.T)); }
  save(): ErfinderSave { return { v: 1, who: this.who, cur: this.cur, tries: this.tries, made: this.made, next: this.next, last: this.last, ban: this.ban, shut: this.shut, fails: this.fails, booms: this.booms }; }
  load(d?: ErfinderSave) { this.who = d?.who; this.cur = d?.cur; this.tries = d?.tries ?? {}; this.made = d?.made ?? []; this.next = d?.next ?? 0; this.last = d?.last ?? -999; this.ban = d?.ban ?? 0; this.shut = d?.shut ?? 0; this.fails = d?.fails ?? 0; this.booms = d?.booms ?? 0; this.reseed(); }
  private ag(id?: string): Agent | undefined { const a = id ? this.s.agents.get(id) : undefined; return a?.alive ? a : undefined; }
  house() { return this.s.buildings.find((b) => b.kind === "erfinderhaus" && b.construction === undefined); }
  has(id: InventionId) { return this.made.some((m) => m.id === id); }
  private free() { const d = this.s.dayAbs(); return !!this.house() && d >= this.ban && d >= this.shut; }
  mods(): Partial<Record<Lever, number>>[] { return this.made.map((m) => INVENT[m.id].mods); }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(), lv = s.reife.level("invent"); if (!this.house()) return;
    let a = this.ag(this.who); if (a && (s.age(a) > 72 || a.inside?.startsWith("@") && s.age(a) > 60)) a = undefined;
    if (!a) { const was = this.who, L = s.living().filter((x) => s.age(x) >= 18 && s.age(x) < 60 && !s.entw.isVisitor(x) && !["priest", "monk", "healer", "innkeeper"].includes(x.info.job)).sort((p, q) => this.bent(q) - this.bent(p)); a = L[0]; if (!a) return; this.who = a.info.id; s.drama.addRep(a, 0.05); s.life.addJoy(a, 0.1); s.addChron("event", was ? T.heir(a.info.name) : T.first(a.info.name), [a.info.id], 0); }
    if (this.ban && d >= this.ban) { this.ban = 0; s.addChron("event", T.banOver(a.info.name), [a.info.id], 0); } if (this.shut && d >= this.shut) this.shut = 0; if (!this.free()) return;
    if (!this.cur) { if (d >= this.next) this.start(a, d); return; }
    if (this.cur.done >= INVENT[this.cur.id].work) { this.trial(a, this.cur); return; }
    if (lv > 0 && d - this.last > ERFINDER.pause) { if (r.chance(ERFINDER.boom * lv)) this.boom(a); else if (this.made.length && r.chance(ERFINDER.fear * lv)) this.fear(a); }
  }
  private bent(a: Agent) { return a.info.temperament.curiosity + (["smith", "carpenter", "glassmaker", "scholar", "teacher"].includes(a.info.job) ? 0.35 : 0) + (a.life?.skill ?? 0.3) * 0.3 + a.info.temperament.stubbornness * 0.2 - a.info.temperament.anxiety * 0.2; }
  private start(a: Agent, d: number) {
    const s = this.s, open = ORDER.filter((id) => !this.has(id) && s.reife.people() >= (INVENT[id].pop ?? 0)), id: InventionId = this.r.chance(ERFINDER.wings) || !open.length ? "wings" : open[0]!; if (id === "wings" && !open.length && this.r.chance(0.7)) { this.next = d + this.r.int(40, 90); return; }
    const c = INVENT[id].cost, own = Math.min(a.coins * 0.4, c * 0.5); if (own + Math.max(0, s.treasury - ERFINDER.coins) < c) { this.next = d + 15; return; } a.coins -= own; s.treasury -= c - own; this.cur = { id, done: 0, since: d }; const t = this.tries[id] ?? 0; s.story(`erfinder_neu:${id}`, t ? 30 : 1, "misc", (t ? T.again : T.begin)[id](a.info.name, t + 1), [a.info.id], 0);
  }
  private trial(a: Agent, w: Work) {
    const s = this.s, r = this.r, d = s.dayAbs(), t = this.tries[w.id] = (this.tries[w.id] ?? 0) + 1, ok = r.chance(INVENT[w.id].luck && clamp(INVENT[w.id].luck + (t - 1) * ERFINDER.learn + ((a.life?.skill ?? 0.3) - 0.3) * 0.15, 0, 0.9)); this.cur = undefined; this.next = d + r.int(...ERFINDER.rest); const l = s.life.ensure(a); l.skill = clamp((l.skill ?? 0.3) + 0.01);
    if (ok) { this.succeed(a, w.id); return; } this.fails++; s.know.observe(a, 2); s.setEmotion(a, r.chance(0.5) ? "shame" : "curious", 0.6);
    s.addChron("event", w.id === "wings" ? r.pick(T.wings)(a.info.name, t) : r.pick(T.fail[w.id])(a.info.name), [a.info.id], 0); if (w.id === "wings" && r.chance(0.5)) s.heiler.hurt(a, "sprain"); for (const x of s.living()) if (r.chance(0.2)) s.life.addJoy(x, 0.01); /* one laughs, too */
    if (s.reife.level("invent") > 0 && a.coins < 8 && r.chance(ERFINDER.broke * s.reife.level("invent"))) { s.life.addJoy(a, -0.08); s.setEmotion(a, "sadness", 0.8); this.next = d + 90; s.addChron("event", T.broke(a.info.name), [a.info.id], 0); }
  }
  private succeed(a: Agent, id: InventionId) {
    const s = this.s; this.made.push({ id, by: a.info.name, day: s.dayAbs() }); a.coins += 25; s.drama.addRep(a, 0.25); s.life.addJoy(a, 0.3); s.setEmotion(a, "joy", 1); s.remember(a, T.madeMem(T.the[id])); s.rivale.ours += 3; for (const x of s.living()) if (s.age(x) > 4) s.life.addJoy(x, id === "kite" && s.age(x) < 15 ? 0.1 : 0.03); s.addChron("discovery", T.works[id](a.info.name), [a.info.id], 0);
  }
  // ------------------------------------------------------------ hardship
  private boom(a: Agent) {
    const s = this.s; this.last = s.dayAbs(); this.booms++; this.shut = this.last + ERFINDER.repair; if (this.cur) this.cur.done *= 0.4; s.treasury = Math.max(0, s.treasury - 30); s.heiler.hurt(a, this.r.chance(0.3 * s.reife.level("invent")) ? "break" : "cut"); for (const x of s.living()) if (this.r.chance(0.4)) s.setEmotion(x, "fear", 0.6); s.addChron("event", T.boom(a.info.name), [a.info.id], 0); if (this.r.chance(0.6)) this.ask();
  }
  private fear(a: Agent) { const s = this.s; this.last = s.dayAbs(); const L = s.living().filter((x) => x !== a && s.age(x) > 30 && x.info.temperament.anxiety > 0.4), p = L.length ? this.r.pick(L) : undefined, m = this.r.pick(this.made).id; if (p) s.setRel(p, a, (p.rel[a.info.id] ?? 0) - 0.2); s.addChron("conflict", T.fear(p?.info.name ?? T.somebody, T.the[m]), [a.info.id, ...(p ? [p.info.id] : [])], 0); this.ask(); }
  private ask() { const s = this.s; if (!this.ban && !s.drama.hasMotion("erfinder_verbot")) s.drama.motion({ kind: "ext", ext: "erfinder_verbot", prio: 4 }); }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.erfinder_verbot = { text: () => T.motion(this.ag(this.who)?.info.name ?? T.somebody), lean: (a) => (a.info.id === this.who ? -1 : 0) + a.info.temperament.anxiety * 0.7 - a.info.temperament.curiosity * 0.7 + (s.know.haltung(a) === "hueter" ? 0.3 : 0) - 0.05,
      apply: (_q, pass) => { if (!pass) return T.motionNo; this.ban = s.dayAbs() + ERFINDER.ban; this.cur = undefined; const a = this.ag(this.who); if (a) { s.life.addJoy(a, -0.15); s.setEmotion(a, "sadness", 0.9); } return T.motionYes; } };
  }
  /** sim.decide, free time and slack hours: at the workbench, or with a kite on the meadow */
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, h = s.hour(), b = this.house();
    if (b && this.cur && this.free() && h >= 8 && h < 21 && !s.isSunday()) {
      const me = a.info.id === this.who, help = !me && s.age(a) >= 10 && s.age(a) < 20 && a.info.temperament.curiosity > 0.6; if ((me && r.chance(0.75)) || (help && r.chance(0.08))) { const dur = r.range(70, 140), w = this.cur; s.assign(a, s.taskHelpers(a).inside(b, "working", dur, T.walk, me ? T.do[w.id] : T.helpDo, { kind: "erfinden", onDone: (x) => { if (this.cur === w) w.done += dur * (me ? 1 : 0.4) * (0.8 + (x.life?.skill ?? 0.3) * 0.5); x.needs.curiosity = Math.max(0, x.needs.curiosity - 0.4); } })); return true; }
    }
    if (this.has("kite") && s.age(a) >= 6 && s.age(a) < 15 && s.season() !== "winter" && h >= 12 && h < 19 && r.chance(0.06)) { const c = s.taskHelpers(a).home.door, L = s.tiles.meadow.filter((p) => Math.abs(p.x - c.x) < 16 && Math.abs(p.y - c.y) < 16); if (L.length) { s.assign(a, s.taskHelpers(a).outside(L, "idle", r.range(30, 70), T.kiteWalk, T.kiteDo, { kind: "drachen", onDone: (x) => s.life.addJoy(x, 0.015) })); return true; } }
    return false;
  }
  /** the inventor uses slack hours at work, too */
  preWork(a: Agent): boolean { const h = this.s.hour(); return a.info.id === this.who && h >= 13 && h < 17 && this.r.chance(0.3) && this.freeTime(a); }
  god(ev: "explosion" | "breakthrough") {
    const s = this.s, a = this.ag(this.who); if (ev === "explosion") { if (a && this.house()) this.boom(a); else { const x = s.living().find((q) => ["smith", "charcoaler", "baker"].includes(q.info.job)); s.addChron("event", T.pot(x?.info.name ?? T.somebody), x ? [x.info.id] : [], 0); } return; }
    this.ban = 0; this.shut = 0; const id = ORDER.find((x) => !this.has(x)), b = a ?? s.living().filter((x) => s.age(x) >= 16).sort((p, q) => this.bent(q) - this.bent(p))[0]; if (!b) return; if (id && (this.house() || id === "kite")) { this.cur = undefined; this.succeed(b, id); return; } s.entw.inspire(); s.life.addJoy(b, 0.1); for (const x of s.living()) if (this.r.chance(0.4)) s.life.addJoy(x, 0.03); s.addChron("festival", T.idea(b.info.name), [b.info.id], 0);
  }
  notes(a: Agent): string[] { return [...(a.info.id === this.who && this.house() ? [T.note(this.fails)] : []), ...this.made.filter((m) => m.by === a.info.name).map((m) => T.noteMade(T.the[m.id]))]; }
  view(): InventorView | undefined {
    if (!this.house() && !this.made.length) return undefined; const d = this.s.dayAbs(), a = this.ag(this.who), w = this.cur, K = this.s.living().filter((x) => x.task?.kind === "drachen" && x.phase === "do").slice(0, 5).map((x) => x.info.id); return { ...(K.length ? { kites: K } : {}), fails: this.fails, booms: this.booms, made: this.made.map((m) => ({ id: m.id, name: T.name[m.id], by: m.by })), ...(a ? { who: a.info.name } : {}), ...(w ? { now: T.name[w.id], nowId: w.id, pct: Math.min(100, Math.floor(w.done / INVENT[w.id].work * 100)), tries: (this.tries[w.id] ?? 0) + 1 } : {}), ...(d < this.ban ? { ban: this.ban - d } : {}), ...(d < this.shut ? { shut: this.shut - d } : {}) };
  }
}
