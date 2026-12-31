// [Riddles] One unsolved riddle at a time (server/raetsel.ts, class Raetsel, sim.raetsel).
//  • From 80 people and day 240 on something odd happens now and then: cakes vanish, sheep turn blue, the bell rings at night. Five people come into
//    question. Somebody curious goes from door to door and asks.
//  • Every witness gives one clue: older or younger than forty, lives east or west, north or south of the square, or was somewhere else that night.
//    All clues are true. Whoever collects them (town panel) can name the right person before the village does. The reason is always harmless.
//  • Hardship, gate "riddle" (reife.ts): people do not wait for the last clue and settle on the wrong person. It sticks to that person until the riddle is
//    solved. The council may decide to ask everybody once more. God mode: `false_suspicion` and `riddle_solved`.
import type { RiddleKind, RiddleView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import { Rng } from "./rng.ts";
import { T } from "./text/raetsel.ts";

export const RAETSEL = { people: 80, day: 240, pause: [55, 120] as const, ask: 0.12, slow: 4, wrong: 0.12, archive: 12 };
export const RIDDLES: RiddleKind[] = ["cakes", "sheep", "bell", "boots", "poems", "scarecrow", "well", "chalk"];
type Trait = "old" | "east" | "north";
interface Suspect { id: string; old: boolean; east: boolean; north: boolean }
interface Clue { k: Trait | "alibi"; /** suspect with an alibi */ who?: string; by: string; text: string }
interface Case { k: RiddleKind; who: string; S: Suspect[]; order: (Trait | "alibi")[]; clues: Clue[]; from: number; last: number; wrong?: string }
export interface RaetselSave { v: 1; cur?: Case; next: number; solved: { k: RiddleKind; who: string; day: number; by: string }[]; sleuth?: string; blamed: number }

export class Raetsel {
  cur?: Case; solved: RaetselSave["solved"] = []; sleuth?: string; /** how often the wrong person was blamed */ blamed = 0; private next = 0; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 461 + 31 + Math.floor(this.s.T)); }
  save(): RaetselSave { return { v: 1, cur: this.cur, next: this.next, solved: this.solved, sleuth: this.sleuth, blamed: this.blamed }; }
  load(d?: RaetselSave) { this.cur = d?.cur; this.next = d?.next ?? 0; this.solved = d?.solved ?? []; this.sleuth = d?.sleuth; this.blamed = d?.blamed ?? 0; this.reseed(); }
  private ag(id?: string): Agent | undefined { const a = id ? this.s.agents.get(id) : undefined; return a?.alive ? a : undefined; }
  private name(id: string) { return this.s.agents.get(id)?.info.name ?? T.somebody; }
  /** who still comes into question after the clues so far */
  open(c: Case): Suspect[] { const w = c.S.find((x) => x.id === c.who)!; return c.S.filter((q) => c.clues.every((k) => (k.k === "alibi" ? q.id !== k.who : q[k.k] === w[k.k]))); }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(), c = this.cur; if (!this.ag(this.sleuth)) this.sleuth = undefined;
    if (!c) { if (d >= Math.max(RAETSEL.day, this.next) && s.reife.people() >= RAETSEL.people && !s.krank.quarantine && !s.krieg.on()) this.begin(); return; }
    if (!this.ag(c.who)) { this.cur = undefined; this.next = d + r.int(...RAETSEL.pause); s.addChron("event", T.never(T.title[c.k]), [], 0); return; }
    if (d - c.last >= RAETSEL.slow) this.clue(); if (this.cur && this.open(c).length === 1) { this.solve(); return; }
    const lv = s.reife.level("riddle"); if (lv > 0 && !c.wrong && c.clues.length >= 1 && r.chance(RAETSEL.wrong * lv)) this.blame();
  }
  private begin(): boolean {
    const s = this.s, r = this.r, c = s.entw.center(), P = r.shuffle(s.living().filter((a) => s.age(a) >= 16 && s.age(a) < 78 && !s.entw.isVisitor(a) && !a.inside?.startsWith("@") && s.bById.has(a.info.homeId))).slice(0, 60).map((a): Suspect => { const b = s.bById.get(a.info.homeId)!; return { id: a.info.id, old: s.age(a) >= 40, east: b.door.x >= c.x, north: b.door.y < c.y }; }); const key = (q: Suspect) => `${q.old}${q.east}${q.north}`;
    const w = P[0]; if (!w) return false; const S = [w], seen = new Set([key(w)]); for (const q of P) if (S.length < 4 && !seen.has(key(q))) { S.push(q); seen.add(key(q)); } /* and one who only an alibi can clear */ const twin = P.find((q) => q !== w && key(q) === key(w)); if (S.length < 4 || !twin) return false; S.push(twin);
    const done = this.solved.map((x) => x.k), k = r.pick(RIDDLES.filter((x) => !done.slice(-5).includes(x))); this.cur = { k, who: w.id, S: r.shuffle(S), order: r.shuffle(["old", "east", "north", "alibi"] as const as unknown as (Trait | "alibi")[]), clues: [], from: s.dayAbs(), last: s.dayAbs() };
    const L = s.living().filter((a) => s.age(a) >= 12 && s.age(a) < 75 && !S.some((q) => q.id === a.info.id) && !s.entw.isVisitor(a)); if (!this.ag(this.sleuth) || S.some((q) => q.id === this.sleuth)) this.sleuth = L.length ? r.weighted(L, (a) => 0.05 + a.info.temperament.curiosity ** 2 + (a.info.job === "watchman" ? 0.8 : 0)).info.id : undefined; const a = this.ag(this.sleuth); s.addChron("event", T.start[k](a?.info.name ?? T.somebody), a ? [a.info.id] : [], 0); return true;
  }
  /** the next witness speaks */
  private clue(at?: Agent) {
    const s = this.s, r = this.r, c = this.cur; if (!c) return; const k = c.order[c.clues.length]; if (!k) return; const w = c.S.find((q) => q.id === c.who)!, L = s.living().filter((a) => s.age(a) >= 6 && !c.S.some((q) => q.id === a.info.id) && a.info.id !== this.sleuth && !s.entw.isVisitor(a)), by = at ?? (L.length ? r.pick(L) : undefined), n = by?.info.name ?? T.somebody, same = c.S.find((q) => q.id !== c.who && q.old === w.old && q.east === w.east && q.north === w.north);
    const text = k === "alibi" ? T.alibi(n, this.name(same?.id ?? "")) : r.pick(T.clue[k][w[k] ? 1 : 0]!)(n); c.clues.push({ k, by: n, text, ...(k === "alibi" && same ? { who: same.id } : {}) }); c.last = s.dayAbs(); s.addChron("event", T.clueLine(T.title[c.k], c.clues.length, text), by ? [by.info.id] : [], 0);
  }
  private solve(gently = false) {
    const s = this.s, r = this.r, c = this.cur!; this.cur = undefined; const d = s.dayAbs(), a = this.ag(c.who), b = this.ag(this.sleuth), v = this.ag(c.wrong); this.next = d + r.int(...RAETSEL.pause); this.solved.push({ k: c.k, who: this.name(c.who), day: d, by: b?.info.name ?? T.somebody }); if (this.solved.length > RAETSEL.archive) this.solved.shift();
    if (b) { s.drama.addRep(b, 0.12); s.life.addJoy(b, 0.12); s.setEmotion(b, "joy", 0.9); s.remember(b, T.solveMem(T.title[c.k])); b.coins += 6; } if (a) { s.setEmotion(a, "shame", 0.4); s.life.addJoy(a, 0.04); } for (const x of s.living()) { s.life.addJoy(x, 0.012); x.needs.curiosity = Math.max(0, x.needs.curiosity - 0.2); if (!gently && r.chance(0.05)) s.know.observe(x, 1); }
    if (v) { s.drama.addRep(v, 0.2); s.life.addJoy(v, 0.1); for (const x of s.living()) if (x !== v) s.setRel(v, x, (v.rel[x.info.id] ?? 0) + 0.01); } s.addChron("discovery", T.solved[c.k](this.name(c.who), b?.info.name ?? T.somebody) + (v ? ` ${T.sorry(v.info.name)}` : ""), [c.who, ...(b ? [b.info.id] : []), ...(v ? [v.info.id] : [])], 0);
  }
  // ------------------------------------------------------------ hardship
  private blame() { const s = this.s, r = this.r, c = this.cur!, L = c.S.filter((q) => q.id !== c.who && this.ag(q.id)); if (!L.length) return; const v = this.ag(r.pick(L).id)!; c.wrong = v.info.id; this.blamed++; s.drama.addRep(v, -0.2); s.life.addJoy(v, -0.1); s.setEmotion(v, "sadness", 0.9); s.remember(v, T.blameMem); for (const x of s.living()) if (x !== v && r.chance(0.25)) { s.setRel(x, v, (x.rel[v.info.id] ?? 0) - 0.12); s.setRel(v, x, (v.rel[x.info.id] ?? 0) - 0.1); } s.addChron("conflict", r.pick(T.blame)(v.info.name, T.title[c.k]), [v.info.id], 0); if (!s.drama.hasMotion("raetsel_neu")) s.drama.motion({ kind: "ext", ext: "raetsel_neu", prio: 4 }); }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.raetsel_neu = { text: () => T.motion(this.cur?.wrong ? this.name(this.cur.wrong) : T.somebody), lean: (a) => (a.info.id === this.cur?.wrong ? 1 : 0) + a.info.conscience * 0.5 + Math.max(0, a.rel[this.cur?.wrong ?? ""] ?? 0) * 0.6 - a.info.temperament.stubbornness * 0.35, apply: (_q, pass) => { const c = this.cur, v = this.ag(c?.wrong); if (!c || !v) return T.motionLate; if (!pass) return T.motionNo; c.wrong = undefined; s.drama.addRep(v, 0.15); s.life.addJoy(v, 0.06); this.clue(); return T.motionYes(v.info.name); } };
  }
  /** sim.decide: the person who investigates knocks on doors */
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, c = this.cur, h = s.hour(); if (!c || a.info.id !== this.sleuth || h < 8 || h >= 20 || c.last === s.dayAbs() || c.clues.length >= c.order.length || !r.chance(RAETSEL.ask * 2)) return false; const L = s.living().filter((x) => x !== a && s.age(x) >= 6 && !c.S.some((q) => q.id === x.info.id) && !x.inside?.startsWith("@") && !s.entw.isVisitor(x)); if (!L.length) return false; const w = r.pick(L), b = s.bById.get(w.info.homeId); if (!b) return false;
    s.assign(a, s.taskHelpers(a).outside(s.neighbourTiles(b.door, 1), "talking", r.range(30, 55), T.askWalk(w.info.name), r.pick(T.askDo), { kind: "ermitteln", noTalk: true, onDone: (x) => { if (this.cur !== c) return; x.needs.curiosity = Math.max(0, x.needs.curiosity - 0.3); if (r.chance(0.6)) this.clue(w); else s.story("raetsel_nichts", 6, "misc", r.pick(T.nothing)(w.info.name), [x.info.id, w.info.id], 0); } })); return true;
  }
  god(ev: "false_suspicion" | "riddle_solved") {
    const s = this.s; if (ev === "false_suspicion") { if (!this.cur && !this.begin()) { s.addChron("event", T.sock, [], 0); return; } if (this.cur!.wrong) s.addChron("event", T.still(this.name(this.cur!.wrong)), [this.cur!.wrong], 0); else this.blame(); return; }
    if (!this.cur && !this.begin()) { for (const a of s.living()) s.life.addJoy(a, 0.02); s.addChron("festival", T.key, [], 0); return; } this.solve(true); for (const a of s.living()) s.life.addJoy(a, 0.015);
  }
  notes(a: Agent): string[] { const c = this.cur, id = a.info.id; return [...(id === this.sleuth && c ? [T.noteSleuth(T.title[c.k])] : []), ...(c?.S.some((q) => q.id === id) ? [c.wrong === id ? T.noteBlamed : this.open(c).some((q) => q.id === id) ? T.noteSuspect : T.noteClear] : [])]; }
  view(): RiddleView | undefined {
    const c = this.cur, l = this.solved.at(-1); if (!c && !l) return undefined; const O = c ? new Set(this.open(c).map((q) => q.id)) : undefined;
    return { solved: this.solved.length, ...(c ? { k: c.k, title: T.title[c.k], clues: c.clues.map((x) => x.text), who: c.S.map((q) => ({ id: q.id, name: this.name(q.id), ...(O!.has(q.id) ? {} : { out: true as const }) })), ...(c.wrong ? { wrong: this.name(c.wrong) } : {}) } : {}), ...(this.ag(this.sleuth) ? { by: this.ag(this.sleuth)!.info.name } : {}), ...(l ? { last: `${T.title[l.k]}: ${l.who}` } : {}) };
  }
}
