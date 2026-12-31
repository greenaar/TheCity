// [Medicine] Injuries, a doctor, a midwife, herbs and the first operations (server/heiler.ts, class Heiler, sim.heiler).
//  • Work leaves marks: sprains and cuts, from the first day on, harmless. The healer looks after them (`tend`), and they heal faster.
//  • An experienced healer who knows how to splint becomes the doctor, somebody calm becomes the midwife. The herb garden fills the shelf
//    in summer; with herbs everything goes better.
//  • Hardship, gate "quacks" (reife.ts): broken bones, wounds that turn bad, cures that fail, and quacks with a wonder tonic.
//    With a clean knife (law) operations usually succeed.
import type { InjuryKind, MedicineView } from "../shared/protocol.ts";
import { MINUTES_PER_DAY as DAY } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/heiler.ts";
type Task = NonNullable<Agent["task"]>;

export const HEILER = { risk: 0.0007, days: { sprain: [3, 6], cut: [4, 8], break: [22, 34] } as Record<InjuryKind, [number, number]>, splint: 0.65, bad: 0.2, hazard: 0.012, clean: 0.93, dirty: 0.62, quack: 0.004, stay: 4, pause: 110, price: 5, herbs: 40, doctor: 0.45 };
const ROUGH = ["woodcutter", "miner", "smith", "carpenter", "hunter", "brickmaker", "limeburner", "farmer", "charcoaler", "forester"];
interface Hurt { k: InjuryKind; since: number; until: number; care?: number; /** the wound has turned bad */ bad?: true }
interface Quack { name: string; from: number; until: number; x: number; y: number; bought: string[]; sum: number }
export interface HeilerSave { v: 1; hurt: Record<string, Hurt>; doctor?: string; midwife?: string; herbs: number; ops: number; saved: number; failed: number; births: number; quack?: Quack; last: number; quacks: number }

export class Heiler {
  hurts: Record<string, Hurt> = {}; doctor?: string; midwife?: string; /** jars on the shelf */ herbs = 0; ops = 0; saved = 0; failed = 0; births = 0; quack?: Quack; quacks = 0; private last = -999; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 349 + 31 + Math.floor(this.s.T)); }
  save(): HeilerSave { return { v: 1, hurt: this.hurts, doctor: this.doctor, midwife: this.midwife, herbs: this.herbs, ops: this.ops, saved: this.saved, failed: this.failed, births: this.births, quack: this.quack, last: this.last, quacks: this.quacks }; }
  load(d?: HeilerSave) { this.hurts = d?.hurt ?? {}; this.doctor = d?.doctor; this.midwife = d?.midwife; this.herbs = d?.herbs ?? 0; this.ops = d?.ops ?? 0; this.saved = d?.saved ?? 0; this.failed = d?.failed ?? 0; this.births = d?.births ?? 0; this.quack = d?.quack; this.last = d?.last ?? -999; this.quacks = d?.quacks ?? 0; this.reseed(); }
  private ag(id?: string): Agent | undefined { const a = id ? this.s.agents.get(id) : undefined; return a?.alive ? a : undefined; }
  private knows(id: string) { return this.s.entw.activeLaws().includes(id); }
  garden() { return this.s.buildings.find((b) => b.kind === "kraeutergarten" && b.construction === undefined); }
  /** entwicklung.ts */
  mods(): Partial<Record<Lever, number>>[] { return [{ ...(this.ag(this.midwife) ? { kinder: 0.93, geburt: 1.03 } : {}), ...(this.ag(this.doctor) ? { gesund: 0.97 } : {}) }]; }

  /** somebody is hurt (work, a fallen scaffold, a god's finger) */
  hurt(a: Agent, k: InjuryKind): boolean {
    const s = this.s; if (!a.alive || this.hurts[a.info.id] || s.seelen.hazardMult(a) === 0) return false; const n = this.r.range(...HEILER.days[k]) * (k === "break" && this.knows("schienen") ? HEILER.splint : 1) * (s.age(a) > 60 ? 1.3 : 1);
    this.hurts[a.info.id] = { k, since: s.T, until: s.T + n * DAY }; s.drama.injured[a.info.id] = s.T + Math.min(n, 8) * DAY; s.setEmotion(a, "fear", 0.5); s.remember(a, T.mem[k]); return true;
  }
  private heal(a: Agent) { const s = this.s, c = this.hurts[a.info.id]; if (!c) return; delete this.hurts[a.info.id]; delete s.drama.injured[a.info.id]; if (c.k !== "sprain") { s.setEmotion(a, "joy", 0.5); s.life.addJoy(a, 0.03); } if (c.k === "break" || c.bad) s.story("heiler_gesund", 25, "misc", T.healed[c.k](a.info.name), [a.info.id], 0); }
  /** sim.daily: a wound that has turned bad is dangerous */
  hazard(a: Agent) { const c = this.hurts[a.info.id]; return c?.bad ? HEILER.hazard * (c.care !== undefined ? 0.5 : 1) * (this.s.age(a) > 60 ? 1.6 : 1) : 0; }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(), lv = s.reife.level("quacks");
    for (const [id, c] of Object.entries(this.hurts)) { const a = this.ag(id); if (!a) { delete this.hurts[id]; continue; } if (c.bad) { this.operate(a, c); continue; } if (c.until <= s.T) { this.heal(a); continue; } if (lv > 0 && c.k !== "sprain" && c.care === undefined && s.T - c.since > 2 * DAY && r.chance(HEILER.bad * lv * 0.4)) { c.bad = true; c.until = Math.max(c.until, s.T + 6 * DAY); s.setEmotion(a, "fear", 0.8); s.story("heiler_wunde", 15, "event", T.turnsBad(a.info.name), [a.info.id], 0); } }
    for (const a of s.living()) if (ROUGH.includes(a.info.job) && !this.hurts[a.info.id] && !s.entw.isVisitor(a) && !a.inside?.startsWith("@") && r.chance(HEILER.risk * (s.age(a) < 22 ? 1.4 : 1))) { const k: InjuryKind = lv > 0 && r.chance(0.12 * lv) ? "break" : r.chance(0.6) ? "sprain" : "cut"; if (this.hurt(a, k)) s.story(`heiler_unfall:${k}`, k === "break" ? 12 : 45, "misc", r.pick(T.accident[k])(a.info.name), [a.info.id], 0); }
    this.offices(); const g = this.garden(); if (g) { const q = s.season(); if (q !== "winter" && s.living().some((a) => a.info.job === "healer")) this.herbs = Math.min(HEILER.herbs, this.herbs + (q === "summer" ? 0.35 : 0.18)); } if (this.herbs > 0 && s.krank.patients().length) this.herbs = Math.max(0, this.herbs - 0.08 * Math.min(4, s.krank.patients().length));
    const q = this.quack; if (q) { if (d >= q.until || s.krank.quarantine) this.leave(q); else this.sell(q); } else if (lv > 0 && d - this.last > HEILER.pause && s.season() !== "winter" && s.drama.strangersAllowed() && !s.krank.quarantine && r.chance(HEILER.quack * lv)) this.comeQuack();
  }
  /** who is the doctor, who the midwife */
  private offices() {
    const s = this.s, H = s.living().filter((a) => a.info.job === "healer" && !s.entw.isVisitor(a)); const doc = this.ag(this.doctor); if (doc && doc.info.job !== "healer") this.doctor = undefined;
    if (!this.ag(this.doctor) && this.knows("schienen")) { const a = H.filter((x) => (x.life?.skill ?? 0) >= HEILER.doctor).sort((p, q) => (q.life?.skill ?? 0) - (p.life?.skill ?? 0))[0]; if (a) { this.doctor = a.info.id; s.drama.addRep(a, 0.1); s.life.addJoy(a, 0.08); s.addChron("event", T.doctor(a.info.name), [a.info.id], 0); } }
    if (!this.ag(this.midwife) && s.reife.people() >= 45 && s.dayAbs() >= 30) { const a = s.living().filter((x) => s.age(x) >= 32 && s.age(x) < 72 && x.info.id !== this.doctor && !s.entw.isVisitor(x) && ["elder", "farmer", "weaver", "healer"].includes(x.info.job)).sort((p, q) => this.calm(q) - this.calm(p))[0]; if (a) { this.midwife = a.info.id; s.drama.addRep(a, 0.05); s.addChron("misc", T.midwife(a.info.name), [a.info.id], 0); } }
  }
  private calm(a: Agent) { const kids = this.s.living().filter((k) => k.info.parents.includes(a.info.id)).length; return a.info.conscience * 0.6 - a.info.temperament.anxiety * 0.6 + a.info.temperament.sociability * 0.2 + Math.min(4, kids) * 0.12 + (a.info.job === "healer" ? 0.2 : 0); }
  /** sim.birth */
  onBirth(baby: Agent, f: Agent) { const s = this.s, m = this.ag(this.midwife); if (!m || m === f) return; this.births++; s.setRel(f, m, (f.rel[m.info.id] ?? 0) + 0.08); s.life.addJoy(m, 0.02); m.coins += 0.5; if (this.births % 10 === 0) s.story("heiler_geburten", 60, "misc", T.births(m.info.name, this.births, baby.info.name), [m.info.id, baby.info.id], 0); }
  /** life.ts, healers at work: the injured first, then the herb garden */
  tend(a: Agent): Task | undefined {
    const s = this.s, r = this.r, d = s.dayAbs(), p = Object.keys(this.hurts).map((id) => this.ag(id)).filter((x): x is Agent => !!x && x !== a && this.hurts[x.info.id]!.care !== d).sort((x, y) => this.worth(y) - this.worth(x))[0], hb = p && s.bById.get(p.info.homeId);
    if (p && hb && r.chance(0.8)) return { kind: "heiler_verband", activity: "working", duration: r.range(20, 40), intentWalk: T.tendWalk(p.info.name), intentDo: T.tendDo[this.hurts[p.info.id]!.k](p.info.name), dest: hb.door, enter: hb.id, carryWalk: "herbs", noTalk: true, onDone: (x) => {
      const c = this.hurts[p.info.id]; if (!c || !p.alive) return; c.care = d; const herb = this.herbs >= 0.3; if (herb) this.herbs -= 0.3; if (!c.bad) c.until -= (c.k === "break" ? 0.8 : 0.5) * DAY * (herb ? 1.4 : 1); const l = s.life.ensure(x); l.skill = clamp((l.skill ?? 0.3) + 0.003); s.setRel(p, x, (p.rel[x.info.id] ?? 0) + 0.05); const fee = Math.min(p.coins, r.int(0, 2)); p.coins -= fee; x.coins += fee; } };
    const g = this.garden(); if (!g || s.season() === "winter" || !r.chance(0.5)) return undefined;
    return { kind: "heiler_garten", activity: "working", duration: r.range(50, 100), intentWalk: T.gardenWalk, intentDo: r.pick(T.gardenDo), dest: g.door, wander: { tiles: s.neighbourTiles(g.door, 1), next: 0 }, carryDo: "herbs", onDone: () => { this.herbs = Math.min(HEILER.herbs, this.herbs + 0.6); } };
  }
  private worth(a: Agent) { const c = this.hurts[a.info.id]!; return (c.bad ? 5 : 0) + (c.k === "break" ? 2 : c.k === "cut" ? 1 : 0); }
  /** with a broken leg one stays at home for most of the day */
  preDecide(a: Agent): boolean {
    const s = this.s, c = this.hurts[a.info.id], h = s.hour(); if (!c || (c.k !== "break" && !c.bad) || h >= 21 || h < 7) return false; const { inside, home } = s.taskHelpers(a);
    if (a.needs.hunger > 0.5) { s.assign(a, inside(home, "eating", 25, T.limpHome, T.eatDo, { kind: "eat", onDone: (x) => s.eat(x) })); return true; } if (!this.r.chance(0.75)) return false; s.assign(a, inside(home, "idle", this.r.range(80, 160), T.limpHome, c.bad ? T.feverDo : T.restDo, { kind: "krank" })); return true;
  }
  /** the knife is the last resort; without a clean one it is a gamble */
  private operate(a: Agent, c: Hurt) {
    const s = this.s, r = this.r, doc = this.ag(this.doctor) ?? s.living().find((x) => x.info.job === "healer" && x !== a); if (c.until <= s.T && r.chance(0.35)) { this.heal(a); return; } if (!doc || doc === a || doc.inside?.startsWith("@") || !r.chance(0.4)) { if (c.until <= s.T) c.until = s.T + 3 * DAY; return; }
    this.ops++; const clean = this.knows("sauberes_messer"), ok = r.chance(clamp((clean ? HEILER.clean : HEILER.dirty) + ((doc.life?.skill ?? 0.3) - 0.5) * 0.12 + (this.herbs > 1 ? 0.04 : 0), 0.3, 0.97)), l = s.life.ensure(doc); l.skill = clamp((l.skill ?? 0.3) + 0.02); this.herbs = Math.max(0, this.herbs - 1);
    if (ok) { this.saved++; delete c.bad; c.k = "cut"; c.care = s.dayAbs(); c.until = s.T + 5 * DAY; s.drama.addRep(doc, 0.1); s.setRel(a, doc, (a.rel[doc.info.id] ?? 0) + 0.3); s.setEmotion(a, "joy", 0.7); s.addChron("event", T.opGood(doc.info.name, a.info.name, clean), [doc.info.id, a.info.id], 0); return; }
    this.failed++; c.until = s.T + 7 * DAY; s.setEmotion(doc, "shame", 0.7); s.drama.addRep(doc, -0.06); s.addChron("event", T.opBad(doc.info.name, a.info.name), [doc.info.id, a.info.id], 0); const kin = s.living().filter((x) => x !== doc && s.age(x) >= 18 && (x.info.homeId === a.info.homeId || x.info.parents.includes(a.info.id)))[0]; if (kin && r.chance(0.35)) s.drama.onDispute(kin, doc, 1, T.why);
  }

  // ------------------------------------------------------------ the quack
  private comeQuack() { const s = this.s, d = s.dayAbs(), P = s.tiles.plaza, p = [...P].sort((a, b) => b.y - a.y || b.x - a.x)[0] ?? { x: 0, y: 0 }; this.last = d; this.quacks++; this.quack = { name: this.r.pick(T.quacks), from: d, until: d + HEILER.stay, x: p.x, y: p.y, bought: [], sum: 0 }; s.addChron("event", T.quackComes(this.quack.name), [], 0); if (!s.drama.hasMotion("heiler_quack")) s.drama.motion({ kind: "ext", ext: "heiler_quack", prio: 5 }); }
  private sell(q: Quack) { const s = this.s, r = this.r; for (const a of s.living()) { if (s.age(a) < 16 || a.coins < 8 || q.bought.includes(a.info.id) || s.entw.isVisitor(a) || a.info.job === "healer") continue; const need = (this.hurts[a.info.id] || s.krank.of(a) ? 0.2 : 0) + (s.age(a) > 60 ? 0.05 : 0) + a.info.temperament.anxiety * 0.07 - a.info.temperament.curiosity * 0.03; if (!r.chance(need)) continue; q.bought.push(a.info.id); a.coins -= HEILER.price; q.sum += HEILER.price; if (r.chance(0.25)) s.krank.infect(a, "stomach"); else s.life.addJoy(a, 0.02); } }
  private leave(q: Quack) {
    const s = this.s, doc = this.ag(this.doctor) ?? s.living().find((a) => a.info.job === "healer"); this.quack = undefined; if (!q.bought.length) { s.addChron("misc", T.quackNothing(q.name), [], 0); return; }
    for (const id of q.bought) { const a = this.ag(id); if (a) { s.setEmotion(a, "anger", 0.5); s.remember(a, T.fooledMem); } } if (doc) s.drama.addRep(doc, 0.06); s.addChron("event", T.quackGone(q.name, q.bought.length, q.sum, doc?.info.name), doc ? [doc.info.id] : [], 0);
  }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.heiler_quack = { text: () => T.motion(this.quack?.name ?? ""), lean: (a) => (a.info.job === "healer" ? 0.9 : 0) + a.info.temperament.curiosity * 0.5 + a.info.conscience * 0.2 - a.info.temperament.anxiety * 0.5 - (this.quack?.bought.includes(a.info.id) ? 0.5 : 0) - 0.05,
      apply: (_q, pass) => { const q = this.quack; if (!q) return ""; if (!pass) return T.motionNo(q.name); this.quack = undefined; for (const id of q.bought) { const a = this.ag(id); if (a) a.coins += HEILER.price; } return T.motionYes(q.name, q.bought.length); } };
  }
  god(ev: "quack" | "wonder_doctor") {
    const s = this.s; if (ev === "quack") { if (!this.quack) this.comeQuack(); this.sell(this.quack!); return; }
    if (this.quack) this.quack = undefined; const n = Object.keys(this.hurts).length; for (const id of Object.keys(this.hurts)) { const a = this.ag(id); if (a) this.heal(a); } s.krank.ease(); this.herbs = Math.min(HEILER.herbs, this.herbs + 12); const h = s.living().filter((a) => a.info.job === "healer"); for (const a of h) { const l = s.life.ensure(a); l.skill = clamp((l.skill ?? 0.3) + 0.1); } for (const a of s.living()) if (this.r.chance(0.4)) { s.life.addJoy(a, 0.03); s.setEmotion(a, "joy", 0.5); } s.addChron("festival", T.wonder(n, h[0]?.info.name), h[0] ? [h[0].info.id] : [], 0);
  }
  notes(a: Agent): string[] { const c = this.hurts[a.info.id], id = a.info.id; return [...(this.doctor === id ? [T.noteDoctor] : []), ...(this.midwife === id ? [T.noteMidwife(this.births)] : []), ...(c ? [c.bad ? T.noteBad : T.noteHurt[c.k]] : [])]; }
  view(): MedicineView {
    const by: Partial<Record<InjuryKind, number>> = {}; let bad = 0; for (const c of Object.values(this.hurts)) { by[c.k] = (by[c.k] ?? 0) + 1; if (c.bad) bad++; } const q = this.quack, d = this.ag(this.doctor), m = this.ag(this.midwife);
    return { by, bad, ops: this.ops, saved: this.saved, births: this.births, ...(d ? { doctor: d.info.name } : {}), ...(m ? { midwife: m.info.name } : {}), ...(this.garden() ? { herbs: Math.round(this.herbs) } : {}), ...(q ? { quack: { name: q.name, x: q.x, y: q.y, days: Math.max(0, q.until - this.s.dayAbs()) } } : {}) };
  }
}
