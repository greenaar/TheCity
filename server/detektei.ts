// [Detective] Somebody with a magnifying glass (server/detektei.ts, class Detektei, sim.detektei).
//  • Project `detektei` (115 people): takes the small riddles of the town, a missing pie, strange footprints, a secret admirer. Each takes a few days, leaves
//    a trail of chalk marks in the street, and mostly it was the dog, the wind or the person who asked.
//  • Hardship, gate "wrongman" (reife.ts): the wrong person is accused, with great confidence and before an audience. The council may ask for two clues
//    before every speech. God mode: `wrong_culprit` and `case_closed`.
import type { SleuthView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { alive, choose } from "./amt.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/detektei.ts";

export const DETEKTIV = { every: [5, 14] as const, takes: [2, 6] as const, fee: 4, marks: 12, bad: 0.28, sorry: [3, 7] as const, safe: 0.12, cost: 30 };
/** number of the riddle about a secret admirer: there is a real person behind it */ export const ADMIRER = 2;
interface Case { k: number; for: string; until: number; marks: [number, number][]; by?: string }
export interface DetektivSave { v: 1; who?: string; case?: Case; next: number; n: number; seen?: number; wrong?: { id: string; k: number; until: number }; wrongs: number; clues?: boolean }

export class Detektei {
  who?: string; /** the riddle of these days */ case?: Case; private next = 0; /** solved so far */ n = 0; private seen = -1; /** somebody who is innocent */ wrong?: DetektivSave["wrong"]; wrongs = 0; clues = false; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 1021 + 137 + Math.floor(this.s.T)); }
  save(): DetektivSave { return { v: 1, who: this.who, case: this.case, next: this.next, n: this.n, seen: this.seen, wrong: this.wrong, wrongs: this.wrongs, clues: this.clues }; }
  load(d?: DetektivSave) { this.who = d?.who; this.case = d?.case; this.next = d?.next ?? 0; this.n = d?.n ?? 0; this.seen = d?.seen ?? -1; this.wrong = d?.wrong; this.wrongs = d?.wrongs ?? 0; this.clues = d?.clues ?? false; this.reseed(); }
  house() { return this.s.buildings.find((b) => b.kind === "detektei" && b.construction === undefined); }
  mods(): Partial<Record<Lever, number>>[] { return this.house() && alive(this.s, this.who) ? [{ laune: 0.003, nacht: 1.01 }] : []; }
  private people(min = 16) { const s = this.s; return s.living().filter((x) => s.age(x) >= min && x.info.id !== this.who && !s.entw.isVisitor(x) && !x.inside?.startsWith("@")); }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(); if (!this.house()) return; let a = alive(s, this.who); if (a && s.age(a) > 76) a = undefined;
    if (!a) { a = choose(s, r, (x) => x.info.temperament.curiosity * 0.7 + x.info.temperament.stubbornness * 0.2, ["scholar", "teacher", "hunter"], [22, 66]); if (!a) return; const was = this.who; this.who = a.info.id; this.next = d + 2; s.life.addJoy(a, 0.1); s.addChron("event", (was ? T.heir : T.first)(a.info.name), [a.info.id], 0); }
    if (this.wrong && d >= this.wrong.until) this.sorry(a); if (this.case) { if (d >= this.case.until) this.solve(a); } else if (d >= this.next && !s.krank.quarantine) this.open(a);
  }
  /** somebody comes with a riddle; the marks lead from their door to another one */
  private open(a: Agent): boolean {
    const s = this.s, r = this.r, L = this.people(8); if (L.length < 6) return false; let k = this.seen; while (k === this.seen) k = r.int(0, T.cases.length - 1); const love = k === ADMIRER, C = love ? L.filter((x) => s.age(x) >= 17) : L, c = r.pick(C.length ? C : L), f = love ? this.people(17).filter((x) => x !== c && !s.related(x, c)).sort((p, q) => (q.rel[c.info.id] ?? 0) - (p.rel[c.info.id] ?? 0))[0] : undefined, from = s.bById.get(c.info.homeId)?.door, H = s.buildings.filter((b) => b.kind === "house" && b.construction === undefined && b.id !== c.info.homeId), to = (f && s.bById.get(f.info.homeId)?.door) ?? (H.length ? r.pick(H).door : undefined), marks: [number, number][] = [];
    if (from && to) { const n = Math.min(DETEKTIV.marks, Math.max(2, Math.floor(Math.hypot(to.x - from.x, to.y - from.y) / 1.6))); for (let i = 1; i <= n; i++) { const x = Math.round(from.x + (to.x - from.x) * i / (n + 1) + r.range(-0.8, 0.8)), y = Math.round(from.y + (to.y - from.y) * i / (n + 1) + r.range(-0.8, 0.8)); const q = s.nearestWalkable(x, y); if (Math.hypot(q.x - x, q.y - y) < 3 && s.walkable(q.y * s.map.width + q.x) && !marks.some(([u, v]) => u === q.x && v === q.y)) marks.push([q.x, q.y]); } }
    this.seen = k; this.case = { k, for: c.info.id, until: s.dayAbs() + r.int(...DETEKTIV.takes), marks, ...(f ? { by: f.info.id } : {}) }; s.setRel(c, a, (c.rel[a.info.id] ?? 0) + 0.05); s.story("detektiv_fall", 9, "event", s.chronist.say(`detektiv_neu${k}`, T.open.map((q) => q(c.info.name, a.info.name, T.cases[k]!.name))), [c.info.id, a.info.id], 0); return true;
  }
  private solve(a: Agent) {
    const s = this.s, r = this.r, q = this.case!, c = alive(s, q.for), lv = s.reife.level("wrongman") * (this.clues ? DETEKTIV.safe : 1); if (!c) { this.case = undefined; this.next = s.dayAbs() + 3; return; } if (lv > 0 && !this.wrong && r.chance(DETEKTIV.bad * lv) && this.accuse(a)) return;
    this.close(); const p = Math.min(Math.max(0, c.coins), DETEKTIV.fee); c.coins -= p; a.coins += p; s.life.addJoy(c, 0.05); s.drama.addRep(a, 0.02); s.setRel(c, a, (c.rel[a.info.id] ?? 0) + 0.08); const f = alive(s, q.by);
    if (f) { s.setRel(c, f, (c.rel[f.info.id] ?? 0) + 0.15); s.setRel(f, c, (f.rel[c.info.id] ?? 0) + 0.1); s.setEmotion(f, "shame", 0.4); s.setEmotion(c, "joy", 0.6); s.addChron("misc", s.chronist.say("detektiv_liebe", T.love.map((g) => g(c.info.name, f.info.name, a.info.name))), [c.info.id, f.info.id], 0); return; }
    const E = T.cases[q.k]!.ends; s.story("detektiv_ende", 7, "misc", s.chronist.say(`detektiv_ende${q.k}`, E.map((g) => g(c.info.name, a.info.name))), [c.info.id, a.info.id], 0);
  }
  private close() { this.case = undefined; this.n++; this.next = this.s.dayAbs() + this.r.int(...DETEKTIV.every); }
  // ------------------------------------------------------------ hardship
  private accuse(a: Agent): boolean {
    const s = this.s, r = this.r, L = this.people(18).filter((x) => x.info.id !== this.case?.for && x.info.id !== this.case?.by); if (!L.length || this.wrong) return false; const x = r.weighted(L, (y) => 0.3 + Math.max(0, -(a.rel[y.info.id] ?? 0)) + y.info.temperament.curiosity * 0.2), k = this.case?.k ?? 0; this.wrongs++; this.wrong = { id: x.info.id, k, until: s.dayAbs() + r.int(...DETEKTIV.sorry) }; this.close();
    s.setEmotion(x, "anger", 0.8); s.life.addJoy(x, -0.07); s.setRel(x, a, (x.rel[a.info.id] ?? 0) - 0.3); s.addChron("conflict", s.chronist.say("detektiv_falsch", T.wrong.map((f) => f(a.info.name, x.info.name, T.cases[k]!.name))), [x.info.id, a.info.id], 0); if (!this.clues && !s.drama.hasMotion("detektiv_beweis")) s.drama.motion({ kind: "ext", ext: "detektiv_beweis", prio: 4 }); return true;
  }
  private sorry(a: Agent) { const s = this.s, x = alive(s, this.wrong!.id); this.wrong = undefined; if (!x) return; s.setRel(x, a, (x.rel[a.info.id] ?? 0) + 0.25); s.life.addJoy(x, 0.06); s.drama.addRep(x, 0.05); s.drama.addRep(a, -0.03); s.addChron("misc", s.chronist.say("detektiv_sorry", T.sorry.map((f) => f(a.info.name, x.info.name))), [x.info.id, a.info.id], 0); }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.detektiv_beweis = { text: () => T.motion(DETEKTIV.cost), lean: (a) => a.info.conscience * 0.5 + (this.wrong?.id === a.info.id ? 0.6 : 0) - (this.who === a.info.id ? 0.5 : 0) + (s.treasury > 100 ? 0.05 : -0.3) - 0.05, apply: (_q, pass) => { if (!pass || s.treasury < DETEKTIV.cost) return T.motionNo; s.treasury -= DETEKTIV.cost; this.clues = true; return T.motionYes; } };
  }
  /** sim.decide, before work: along the trail with a magnifying glass; whoever has a question comes to the office */
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, b = this.house(), h = s.hour(), me = a.info.id; if (!b || h < 8.5 || h > 19 || s.krank.of(a) || s.entw.isVisitor(a) || !alive(s, this.who)) return false; const { inside, outside } = s.taskHelpers(a), q = this.case;
    if (me === this.who) { if (s.isSunday() && !r.chance(0.3)) return false; const M = q?.marks.filter(([x, y]) => s.walkable(y * s.map.width + x)) ?? []; if (M.length && s.stormUntil <= s.T && r.chance(0.65)) s.assign(a, outside(M.map(([x, y]) => ({ x, y })), "exploring", r.range(35, 75), T.trailWalk, r.pick(T.trail), { kind: "spurensuche" })); else s.assign(a, inside(b, "working", r.range(40, 90), T.workWalk, r.pick(q ? T.think : T.idle), { kind: "detektiv" })); return true; }
    if (q?.for === me && r.chance(0.04)) { s.assign(a, inside(b, "talking", r.range(20, 40), T.askWalk, r.pick(T.ask), { kind: "detektivfrage", onDone: (x) => { x.needs.social = clamp(x.needs.social - 0.25); } })); return true; }
    if (s.age(a) >= 5 && s.age(a) < 13 && q?.marks.length && r.chance(0.04) && s.living().filter((x) => x.task?.kind === "detektivkind").length < 4) { const p = r.pick(q.marks); if (Math.hypot(p[0] - a.x, p[1] - a.y) > 25 || !s.walkable(p[1] * s.map.width + p[0])) return false; s.assign(a, outside(q.marks.filter(([x, y]) => s.walkable(y * s.map.width + x)).map(([x, y]) => ({ x, y })), "idle", r.range(20, 45), T.kidWalk, r.pick(T.kid), { kind: "detektivkind", onDone: (x) => { s.life.addJoy(x, 0.02); } })); return true; } return false;
  }
  god(ev: "wrong_culprit" | "case_closed") {
    const s = this.s, a = this.house() ? alive(s, this.who) : undefined; if (ev === "wrong_culprit") { if (!a || !this.accuse(a)) s.addChron("event", a ? T.mirror : T.parrot, [], 0); return; }
    if (a && this.wrong) this.sorry(a); if (a && this.case) this.close(); if (a) { this.n += 3; s.drama.addRep(a, 0.05); } for (const x of s.living()) s.life.addJoy(x, 0.025); s.addChron("festival", a ? T.closed(a.info.name) : T.glove, a ? [a.info.id] : [], 0);
  }
  notes(a: Agent): string[] { return a.info.id === this.who && this.house() ? [T.note(this.case ? T.cases[this.case.k]!.name : undefined)] : []; }
  view(): SleuthView | undefined { if (!this.house()) return undefined; const s = this.s, q = this.case, a = alive(s, this.who), c = q && alive(s, q.for), w = this.wrong && alive(s, this.wrong.id); return { who: a?.info.name, n: this.n, ...(a?.task?.kind === "spurensuche" ? { lens: a.info.id } : {}), ...(q ? { case: T.cases[q.k]!.name, for: c?.info.name, marks: q.marks, days: Math.max(0, q.until - s.dayAbs()) } : {}), ...(w ? { wrong: w.info.name } : {}), ...(this.clues ? { clues: true as const } : {}), ...(this.wrongs ? { wrongs: this.wrongs } : {}) }; }
}
