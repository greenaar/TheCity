// [Evening classes] A second trade by lamplight (server/abend.ts, class Abendschule, sim.abend).
//  • From 60 people on, with a school and a teacher, the council may pay for lamps (vote `abend_licht`). On three evenings a week grown-ups learn a second
//    trade, first of all one that is short of hands.
//  • Who has finished can step in: when a trade is short of people and the own one can spare somebody, they change over. The old trade is not forgotten, so
//    they can also go back.
//  • Hardship, gate "twoteachers" (reife.ts): two teachers teach the opposite, and everybody has to forget something first. The council may buy one book
//    for both. God mode: `teachers_quarrel` and `bright_evening`.
import type { EveningView, Job } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import { alive } from "./amt.ts";
import { Rng, clamp } from "./rng.ts";
import { jobLabel } from "./speech.ts";
import { T } from "./text/abend.ts";

export const ABEND = { people: 60, price: 25, days: [1, 3, 5], from: 18.3, to: 21, seats: 10, gain: [0.03, 0.055] as const, skill: 0.4, ask: 60, step: 3, quarrel: 0.03, pause: 70, back: 0.15, book: 30, safe: 0.12 };
/** trades nobody learns beside the day's work */
const NOT = new Set<Job>(["priest", "monk", "innkeeper", "teacher", "child", "elder"]), LIKED: Job[] = ["carpenter", "smith", "healer", "baker", "weaver"];
interface Pupil { job: Job; skill: number }
export interface AbendSave { v: 1; lamps: boolean; asked: number; next: number; n: number; pupils: Record<string, Pupil>; helped: number; quarrels: number; last: number; book: boolean }

export class Abendschule {
  lamps = false; private asked = -999; private next = 0; /** evenings so far */ n = 0; pupils: Record<string, Pupil> = {}; /** how often somebody stepped in */ helped = 0; quarrels = 0; private last = -999; book = false; private r = new Rng(1); private registered = false; private came = 0;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 743 + 61 + Math.floor(this.s.T)); }
  save(): AbendSave { return { v: 1, lamps: this.lamps, asked: this.asked, next: this.next, n: this.n, pupils: this.pupils, helped: this.helped, quarrels: this.quarrels, last: this.last, book: this.book }; }
  load(d?: AbendSave) { this.lamps = d?.lamps ?? false; this.asked = d?.asked ?? -999; this.next = d?.next ?? 0; this.n = d?.n ?? 0; this.pupils = d?.pupils ?? {}; this.helped = d?.helped ?? 0; this.quarrels = d?.quarrels ?? 0; this.last = d?.last ?? -999; this.book = d?.book ?? false; this.came = 0; this.reseed(); }
  house() { const B = this.s.buildings.filter((b) => b.construction === undefined); return B.find((b) => b.kind === "schulhaus") ?? B.find((b) => b.kind === "school"); }
  private teacher() { return this.s.living().find((a) => a.info.job === "teacher"); }
  private evening() { return this.lamps && ABEND.days.includes(this.s.dayAbs() % 7) && !this.s.krank.quarantine; }
  on() { const h = this.s.hour(); return this.evening() && h >= ABEND.from && h < ABEND.to && this.s.stormUntil <= this.s.T && !!this.teacher() && !!this.house(); }
  private learning() { return Object.entries(this.pupils).filter(([, p]) => p.skill < 1); }
  ready() { return Object.values(this.pupils).filter((p) => p.skill >= 1).length; }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(); for (const id of Object.keys(this.pupils)) { const a = alive(s, id); if (!a || s.age(a) > 64) delete this.pupils[id]; }
    if (!this.lamps) { if (s.reife.people() >= ABEND.people && this.teacher() && this.house() && d - this.asked > ABEND.ask && s.treasury > ABEND.price && !s.drama.hasMotion("abend_licht")) { this.asked = d; s.drama.motion({ kind: "ext", ext: "abend_licht", prio: 4 }); } return; }
    if (this.came) { this.came = 0; this.n++; const lv = s.reife.level("twoteachers") * (this.book ? ABEND.safe : 1); if (lv > 0 && d - this.last > ABEND.pause && this.learning().length > 2 && r.chance(ABEND.quarrel * lv)) this.quarrel(); }
    if (this.learning().length < ABEND.seats && r.chance(0.5)) this.enrol(); if (d >= this.next) this.stepIn();
  }
  /** trades that are short of hands, the worst first */
  private short() { const { want, have } = this.s.economy.demandTable(); return (Object.keys(want) as Job[]).filter((j) => !NOT.has(j) && (want[j] ?? 0) - (have[j] ?? 0) >= 1).sort((p, q) => (have[p] ?? 0) / want[p]! - (have[q] ?? 0) / want[q]!); }
  private enrol() {
    const s = this.s, r = this.r, S = this.short(), L = s.living().filter((a) => s.age(a) >= 17 && s.age(a) < 56 && !NOT.has(a.info.job) && !this.pupils[a.info.id] && !s.entw.isVisitor(a) && !a.inside?.startsWith("@")); if (!L.length) return; const a = r.weighted(L, (x) => 0.1 + x.info.temperament.curiosity + (x.info.job === "farmer" ? 0.3 : 0));
    const taken = (j: Job) => Object.values(this.pupils).filter((p) => p.job === j).length, O = [...S.filter((j) => taken(j) < 3), ...LIKED.filter((j) => taken(j) < 2)].filter((j) => j !== a.info.job); if (!O.length) return; const job = O[0]!; this.pupils[a.info.id] = { job, skill: 0 }; s.story("abend_neu", 14, "misc", s.chronist.say("abend_neu", T.enrolled.map((f) => f(a.info.name, jobLabel(job, a.info.sex)))), [a.info.id], 0);
  }
  /** a trade is short of people, and somebody has learnt it */
  private stepIn() {
    const s = this.s, { want, have } = s.economy.demandTable(); for (const j of this.short()) {
      const a = Object.entries(this.pupils).filter(([, p]) => p.job === j && p.skill >= 1).map(([id]) => s.agents.get(id)!).find((x) => !s.krank.of(x) && !x.life?.apprentice && (have[x.info.job] ?? 0) - 1 >= (want[x.info.job] ?? 0)); if (!a) continue;
      const from = a.info.job; this.next = s.dayAbs() + ABEND.step; s.economy.becomes(a, j); if (a.life) a.life.skill = Math.max(a.life.skill ?? 0, ABEND.skill); this.pupils[a.info.id] = { job: from, skill: 1 }; this.helped++; s.life.addJoy(a, 0.05); s.addChron("event", s.chronist.say("abend_hilft", T.steps.map((f) => f(a.info.name, jobLabel(from, a.info.sex), jobLabel(j, a.info.sex)))), [a.info.id], 0); return;
    }
  }
  // ------------------------------------------------------------ hardship
  private quarrel() {
    const s = this.s, r = this.r, a = this.teacher(), b = s.living().find((x) => x.info.job === "scholar" && x !== a) ?? s.living().find((x) => x !== a && s.age(x) > 30 && !s.entw.isVisitor(x)); if (!a || !b) return false; this.last = s.dayAbs(); this.quarrels++; for (const [id, p] of this.learning()) { p.skill = Math.max(0, p.skill - ABEND.back); const x = s.agents.get(id); if (x) s.life.addJoy(x, -0.015); }
    for (const [x, y] of [[a, b], [b, a]] as const) { s.setRel(x, y, (x.rel[y.info.id] ?? 0) - 0.12); s.setEmotion(x, "anger", 0.5); } const q = r.pick(T.claims); s.addChron("conflict", s.chronist.say("abend_streit", T.quarrel.map((f) => f(a.info.name, b.info.name, q[0]!, q[1]!))), [a.info.id, b.info.id], 0); if (!this.book && !s.drama.hasMotion("abend_buch")) s.drama.motion({ kind: "ext", ext: "abend_buch", prio: 3 }); return true;
  }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s, pay = (c: number, done: () => void, yes: string, no: string) => (_q: unknown, pass: boolean) => { if (!pass || s.treasury < c) return no; s.treasury -= c; done(); return yes; };
    s.drama.extMotions.abend_licht = { text: () => T.motion(ABEND.price), lean: (a) => a.info.temperament.curiosity * 0.6 + (["teacher", "scholar"].includes(a.info.job) ? 0.4 : 0) - a.info.temperament.stubbornness * 0.3 + (s.treasury > 80 ? 0.15 : -0.3), apply: pay(ABEND.price, () => { this.lamps = true; }, T.motionYes, T.motionNo) };
    s.drama.extMotions.abend_buch = { text: () => T.bookMotion(ABEND.book), lean: (a) => a.info.conscience * 0.4 + (this.pupils[a.info.id] ? 0.5 : 0) - a.info.temperament.stubbornness * 0.2 + (s.treasury > 90 ? 0.1 : -0.3), apply: pay(ABEND.book, () => { this.book = true; }, T.bookYes, T.bookNo) };
  }
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, h = s.hour(), me = a.info.job === "teacher", p = this.pupils[a.info.id]; if (!me && (!p || p.skill >= 1) || !this.on() || h > ABEND.to - 0.6 || s.krank.of(a) || !r.chance(0.85)) return false; const b = this.house()!;
    s.assign(a, s.taskHelpers(a).inside(b, me ? "talking" : "learning", Math.max(20, (ABEND.to - h) * 60 - 10), T.walk, me ? r.pick(T.teach) : r.pick(T.learn)(jobLabel(p!.job, a.info.sex)), { kind: "abendschule", onDone: (x) => {
      if (me) { x.coins += 0.5; return; } const q = this.pupils[x.info.id]; if (!q || q.skill >= 1) return; this.came++; q.skill = clamp(q.skill + r.range(...ABEND.gain) * (0.7 + x.info.temperament.curiosity * 0.6)); x.needs.social = clamp(x.needs.social - 0.2); if (q.skill >= 1) { s.life.addJoy(x, 0.08); s.remember(x, T.doneMem(jobLabel(q.job, x.info.sex))); s.story("abend_fertig", 5, "event", s.chronist.say("abend_fertig", T.done.map((f) => f(x.info.name, jobLabel(q.job, x.info.sex)))), [x.info.id], 0); }
    } })); return true;
  }
  god(ev: "teachers_quarrel" | "bright_evening") { const s = this.s; if (ev === "teachers_quarrel") { if (!this.quarrel()) s.addChron("event", T.quiet, [], 0); return; } for (const [, p] of this.learning()) p.skill = clamp(p.skill + 0.3); for (const a of s.living()) s.life.addJoy(a, this.pupils[a.info.id] ? 0.05 : 0.01); s.addChron("festival", this.lamps ? T.bright : T.brightOld, [], 0); }
  notes(a: Agent): string[] { const p = this.pupils[a.info.id]; return p ? [(p.skill >= 1 ? T.noteDone : T.note)(jobLabel(p.job, a.info.sex))] : []; }
  view(): EveningView | undefined {
    if (!this.lamps) return undefined; const L = this.learning(), count = new Map<string, number>(); for (const [, p] of L) { const j = jobLabel(p.job, "m"); count.set(j, (count.get(j) ?? 0) + 1); } const b = this.house();
    return { n: this.n, learn: L.length, subjects: [...count].sort((p, q) => q[1] - p[1]).slice(0, 4).map(([j]) => j), ready: this.ready(), helped: this.helped, ...(this.on() && b ? { on: b.id } : {}), ...(this.book ? { book: true as const } : {}), ...(this.quarrels ? { quarrels: this.quarrels } : {}) };
  }
}
