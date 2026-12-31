// [School of thought] Whoever thinks aloud finds listeners (server/denker.ts, class Denker, sim.denker).
//  • Every few weeks two people who like to think hold a debate on the square. Listeners come, change their minds a little and
//    go home with a question: people look more closely at a law nobody knows yet.
//  • Whoever wins again and again founds a school with a tenet and followers. Once there is a small university, young people study
//    there for a year and come out with skill, some of them as scholars.
//  • Hardship, gate "heresy" (reife.ts): somebody accuses a thinker. The council decides: acquit, or make them recant. Nobody dies of it.
import type { ThoughtView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/denker.ts";
import { T as SIM } from "./text/sim.ts";

export const DENKER = { people: 65, day: 150, gap: [28, 50] as const, from: 17, to: 19.5, shift: 0.05, wins: 3, seats: 8, study: 300, age: [16, 24] as const, heresy: 0.003, pause: 150, exile: 0.35 };
/** the questions, and which belief the affirmative side strengthens (or weakens) */
export const TOPICS = [
  { id: "stars", b: "Neues", d: 1 }, { id: "poor", b: "Teilen", d: 1 }, { id: "beasts", b: "Glaube", d: -1 },
  { id: "elders", b: "Obrigkeit", d: 1 }, { id: "strangers", b: "Fremde", d: 1 }, { id: "luck", b: "Glaube", d: 1 },
] as const; export type Topic = (typeof TOPICS)[number]["id"];
interface Debate { topic: Topic; day: number; a: string; b: string; heard: string[] }
interface School { founder: string; name: string; topic: Topic; since: number; followers: string[] }
export interface DenkerSave { v: 1; debate?: Debate; next: number; wins: Record<string, number>; school?: School; students: Record<string, number>; graduates: number; debates: number; trials: number; accused?: string; last: number; uni?: true; past?: string[] }

export class Denker {
  debate?: Debate; wins: Record<string, number> = {}; school?: School; /** who studies, and until which day */ students: Record<string, number> = {}; graduates = 0; debates = 0; trials = 0; accused?: string;
  private next = 0; private last = -999; private uni = false; private past: string[] = []; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 347 + 19 + Math.floor(this.s.T)); }
  save(): DenkerSave { return { v: 1, debate: this.debate, next: this.next, wins: this.wins, school: this.school, students: this.students, graduates: this.graduates, debates: this.debates, trials: this.trials, accused: this.accused, last: this.last, ...(this.uni ? { uni: true as const } : {}), past: this.past }; }
  load(d?: DenkerSave) { this.debate = d?.debate; this.next = d?.next ?? 0; this.wins = d?.wins ?? {}; this.school = d?.school; this.students = d?.students ?? {}; this.graduates = d?.graduates ?? 0; this.debates = d?.debates ?? 0; this.trials = d?.trials ?? 0; this.accused = d?.accused; this.last = d?.last ?? -999; this.uni = !!d?.uni; this.past = d?.past ?? []; this.reseed(); }
  private ag(id?: string): Agent | undefined { const a = id ? this.s.agents.get(id) : undefined; return a?.alive ? a : undefined; }
  house() { return this.s.buildings.find((b) => b.kind === "hochschule" && b.construction === undefined); }
  private free(a: Agent) { const s = this.s; return !s.entw.isVisitor(a) && !a.inside?.startsWith("@") && !s.krank.of(a) && !s.recht.cells[a.info.id] && a.mournUntil < s.T; }
  private mind(a: Agent) { return a.info.temperament.curiosity * 0.7 + (["teacher", "scholar", "philosopher", "mathematician", "mystic"].includes(a.info.job) ? 0.45 : ["priest", "healer", "monk"].includes(a.info.job) ? 0.25 : 0) + (a.life?.skill ?? 0.3) * 0.15 - a.info.temperament.anxiety * 0.2 + (this.school?.founder === a.info.id ? 0.2 : 0); }
  private thinkers() { const s = this.s; return s.living().filter((a) => s.age(a) >= 18 && this.free(a) && this.mind(a) > 0.45).sort((p, q) => this.mind(q) - this.mind(p)); }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs();
    if (this.debate && d > this.debate.day) this.settle(this.debate);
    if (!this.debate && d >= this.next && d >= DENKER.day && s.reife.people() >= DENKER.people && s.season() !== "winter" && !s.krank.quarantine && !s.krieg.on()) this.call(d);
    const S = this.school; if (S) { S.followers = S.followers.filter((id) => this.ag(id)); if (!this.ag(S.founder)) { const h = S.followers.map((id) => this.ag(id)!).sort((p, q) => this.mind(q) - this.mind(p))[0]; if (h) { s.addChron("event", T.heir(h.info.name, S.name), [h.info.id], 0); S.founder = h.info.id; S.followers = S.followers.filter((id) => id !== h.info.id); } else { s.story("denker_ende", 1, "misc", T.ends(S.name), [], 0); this.school = undefined; } } }
    this.university(d);
    const lv = s.reife.level("heresy"); if (lv > 0 && !this.accused && d - this.last > DENKER.pause && this.debates > 1 && r.chance(DENKER.heresy * lv)) this.accuse();
    if (this.accused && !this.ag(this.accused)) this.accused = undefined;
  }
  private call(d: number) {
    const s = this.s, r = this.r, L = this.thinkers().slice(0, 8); this.next = d + r.int(...DENKER.gap); if (L.length < 2) return;
    const [a, b] = r.shuffle(L) as [Agent, Agent], t = r.pick([...TOPICS]).id; this.debate = { topic: t, day: d + 1, a: a.info.id, b: b.info.id, heard: [] }; s.story("denker_ruf", 60, "event", T.call(a.info.name, b.info.name, T.topic[t]), [a.info.id, b.info.id], 0);
  }
  private on() { const s = this.s, h = s.hour(); return !!this.debate && s.dayAbs() === this.debate.day && h >= DENKER.from && h < DENKER.to && s.stormUntil <= s.T; }
  /** sim.decide, in the evening: off to the square */
  evening(a: Agent): boolean {
    const s = this.s, o = this.debate, h = s.hour(); if (!o || !this.on() || h > DENKER.to - 0.4 || s.age(a) < 10 || a.info.job === "innkeeper" || !this.free(a)) return false; const speaks = a.info.id === o.a || a.info.id === o.b;
    if (!speaks && !this.r.chance(0.08 + a.info.temperament.curiosity * 0.3)) return false; const c = this.spot(), near = s.tiles.plaza.filter((p) => Math.abs(p.x - c.x) <= (speaks ? 1 : 4) && Math.abs(p.y - c.y) <= (speaks ? 1 : 3));
    s.assign(a, { kind: "debatte", activity: speaks ? "talking" : "idle", duration: (DENKER.to - h) * 60, intentWalk: speaks ? T.speakWalk : T.listenWalk, intentDo: speaks ? T.speakDo(T.topic[o.topic]) : T.listenDo(T.topic[o.topic]), dest: this.r.pick(near.length ? near : s.tiles.plaza), noTalk: true, onDone: (x) => { if (this.debate && !speaks && !this.debate.heard.includes(x.info.id)) this.debate.heard.push(x.info.id); x.needs.curiosity = clamp(x.needs.curiosity - 0.4); x.needs.social = clamp(x.needs.social - 0.2); } });
    return true;
  }
  private spot() { const P = this.s.tiles.plaza, n = Math.max(1, P.length); const cx = Math.round(P.reduce((q, p) => q + p.x, 0) / n) - 2, cy = Math.round(P.reduce((q, p) => q + p.y, 0) / n) + 2, far = (p: { x: number; y: number }) => Math.hypot(p.x - cx, p.y - cy); const b = P.reduce<{ x: number; y: number } | undefined>((q, p) => (!q || far(p) < far(q) ? p : q), undefined); return { x: b?.x ?? 0, y: b?.y ?? 0 }; /* beside the well in the middle */ }
  /** the morning after */
  private settle(o: Debate) {
    const s = this.s, r = this.r, a = this.ag(o.a), b = this.ag(o.b); this.debate = undefined; if (!a || !b || o.heard.length < 3) return; this.debates++; const win = r.chance(clamp(0.5 + (this.mind(a) - this.mind(b)) * 0.6, 0.15, 0.85)) ? a : b, lose = win === a ? b : a, t = TOPICS.find((x) => x.id === o.topic)!, dir = (win === a ? 1 : -1) * t.d;
    for (const id of o.heard) { const x = this.ag(id); if (!x) continue; x.beliefs[t.b] = clamp((x.beliefs[t.b] ?? 0) + dir * DENKER.shift * (1.2 - x.info.temperament.stubbornness), -1, 1); s.life.addJoy(x, 0.015); }
    s.drama.addRep(win, 0.06); s.setEmotion(win, "joy", 0.6); s.life.addJoy(win, 0.05); s.setRel(win, lose, (win.rel[lose.info.id] ?? 0) + (r.chance(0.7) ? 0.08 : -0.08)); this.wins[win.info.id] = (this.wins[win.info.id] ?? 0) + 1; s.entw.inspire(); s.rivale.ours += 0.5;
    s.story("denker_streit", 25, "event", r.pick(win === a ? T.pro[o.topic] : T.contra[o.topic])(win.info.name, lose.info.name), [win.info.id, lose.info.id], 0);
    const S = this.school; if (!S && this.wins[win.info.id]! >= DENKER.wins) this.found(win, o); else if (S && S.founder === win.info.id) for (const id of o.heard) if (S.followers.length < 14 && !S.followers.includes(id) && r.chance(0.2)) S.followers.push(id);
  }
  private found(a: Agent, o: Debate) { const s = this.s, F = o.heard.filter((id) => id !== a.info.id && this.r.chance(0.35)).slice(0, 8); this.school = { founder: a.info.id, name: T.school[o.topic], topic: o.topic, since: s.dayAbs(), followers: F }; s.drama.addRep(a, 0.15); s.life.addJoy(a, 0.15); s.remember(a, T.foundMem); s.addChron("event", T.founded(a.info.name, T.school[o.topic], T.tenet[o.topic], F.length), [a.info.id, ...F.slice(0, 2)], 0); }

  // ------------------------------------------------------------ the small university
  private university(d: number) {
    const s = this.s, r = this.r; if (!this.house()) return; if (!this.uni) { this.uni = true; s.rivale.ours += 4; }
    for (const [id, until] of Object.entries(this.students)) { const a = this.ag(id); if (!a) { delete this.students[id]; continue; } if (d < until) continue; delete this.students[id]; this.graduates++; this.past.push(id); const l = s.life.ensure(a); l.skill = clamp((l.skill ?? 0.3) + 0.15); s.life.addJoy(a, 0.12); s.setEmotion(a, "joy", 0.8); s.drama.addRep(a, 0.05); s.remember(a, T.gradMem); const sch = a.info.temperament.curiosity > 0.7 && ["farmer", "woodcutter"].includes(a.info.job) && s.living().filter((x) => x.info.job === "scholar").length < 2 + s.reife.people() / 100; if (sch) s.economy.becomes(a, "scholar"); s.story("denker_abschluss", 40, "event", T.graduates(a.info.name, sch), [a.info.id], 0); }
    if (Object.keys(this.students).length >= DENKER.seats || !r.chance(0.08) || s.krank.quarantine) return; const L = s.living().filter((a) => s.age(a) >= DENKER.age[0] && s.age(a) < DENKER.age[1] && a.info.temperament.curiosity > 0.45 && this.free(a) && !this.students[a.info.id] && !this.past.includes(a.info.id) && a.info.job !== "priest"); if (!L.length) return;
    const a = r.pick(L); this.students[a.info.id] = d + DENKER.study; s.remember(a, T.enrolMem); s.life.addJoy(a, 0.06); s.story("denker_neu", 60, "misc", T.enrol(a.info.name), [a.info.id], 0);
  }
  /** sim.decide, mornings: students sit in the lecture, a thinker stands in front */
  preDecide(a: Agent): boolean {
    const s = this.s, h = s.hour(); if (h < 8 || h > 11 || s.isSunday()) return false; const st = this.students[a.info.id] !== undefined; if (!st && this.school?.founder !== a.info.id) return false; const b = this.house(); if (!b || !this.free(a) || a.needs.hunger > 0.6 || !this.r.chance(st ? 0.7 : 0.4)) return false;
    s.assign(a, s.taskHelpers(a).inside(b, st ? "learning" : "talking", (12 - h) * 60, T.uniWalk, st ? T.uniDo : T.lectureDo, { kind: "studium", noTalk: true })); return true;
  }

  // ------------------------------------------------------------ heresy
  private accuse(): boolean {
    const s = this.s, r = this.r, L = this.thinkers().filter((a) => !["priest", "monk"].includes(a.info.job)); if (!L.length || this.accused) return false; const f = this.ag(this.school?.founder), a = f && L.includes(f) && r.chance(0.5) ? f : r.pick(L.slice(0, 6)), by = s.living().filter((x) => x !== a && s.age(x) > 25 && (x.info.job === "priest" || s.know.haltung(x) === "hueter" || (x.beliefs.Glaube ?? 0) > 0.5)).sort((p, q) => (p.rel[a.info.id] ?? 0) - (q.rel[a.info.id] ?? 0))[0];
    this.accused = a.info.id; this.last = s.dayAbs(); this.trials++; s.setEmotion(a, "fear", 0.8); s.remember(a, T.accusedMem); s.addChron("conflict", T.accuse(a.info.name, by?.info.name), [a.info.id, ...(by ? [by.info.id] : [])], 0); s.drama.motion({ kind: "ext", ext: "denker_ketzer", prio: 6, by: by?.info.id }); return true;
  }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.denker_ketzer = {
      text: () => T.motion(this.ag(this.accused)?.info.name ?? ""), lean: (a) => (a.info.id === this.accused ? -2 : 0) + (a.beliefs.Glaube ?? 0) * 0.5 + (a.beliefs.Obrigkeit ?? 0) * 0.25 - (a.beliefs.Neues ?? 0) * 0.5 - (a.rel[this.accused ?? ""] ?? 0) * 0.7 - (a.info.conscience - 0.5) * 0.5 - (this.school?.followers.includes(a.info.id) ? 0.8 : 0) - 0.1,
      apply: (_q, pass) => {
        const a = this.ag(this.accused); this.accused = undefined; if (!a) return ""; if (!pass) { s.drama.addRep(a, 0.15); s.life.addJoy(a, 0.12); s.setEmotion(a, "joy", 0.8); const S = this.school; if (S) for (const x of s.living()) if (s.age(x) >= 14 && x !== a && S.followers.length < 14 && !S.followers.includes(x.info.id) && x.info.temperament.curiosity > 0.6 && this.r.chance(0.15)) S.followers.push(x.info.id); return T.acquitted(a.info.name); }
        for (const x of s.living()) if (s.age(x) >= 14 && x.info.temperament.curiosity > 0.55) { x.beliefs.Obrigkeit = clamp((x.beliefs.Obrigkeit ?? 0) - 0.05, -1, 1); s.life.addJoy(x, -0.02); } s.drama.addRep(a, -0.15); s.life.addJoy(a, -0.15); s.setEmotion(a, "grief", 0.7);
        if (a.info.temperament.stubbornness > 0.55 && s.jugend.mayGo(a) && !["teacher", "healer"].includes(a.info.job) && this.r.chance(DENKER.exile)) { s.drama.depart(a, SIM.cause.movedAway, T.exile(a.info.name), "event"); return ""; } return T.recants(a.info.name);
      },
    };
  }
  god(ev: "heresy" | "great_debate") {
    const s = this.s; if (ev === "heresy") { if (!this.accuse()) { for (const a of s.living()) if (s.know.haltung(a) === "hueter") s.setEmotion(a, "anger", 0.5); s.addChron("conflict", T.mutter, [], 0); } return; }
    for (const a of s.living()) if (s.age(a) >= 10) { s.life.addJoy(a, 0.03); a.needs.curiosity = clamp(a.needs.curiosity - 0.4); if (this.r.chance(0.3)) s.setEmotion(a, "joy", 0.6); } s.entw.inspire(); s.entw.inspire(); const w = this.thinkers()[0]; if (w) { this.wins[w.info.id] = (this.wins[w.info.id] ?? 0) + 1; s.drama.addRep(w, 0.1); } s.addChron("festival", T.great(w?.info.name), w ? [w.info.id] : [], 0);
  }
  notes(a: Agent): string[] { const S = this.school, id = a.info.id; return [...(S?.founder === id ? [T.noteFounder(S.name)] : S?.followers.includes(id) ? [T.noteFollower(S.name)] : []), ...(this.students[id] !== undefined ? [T.noteStudent] : []), ...(this.accused === id ? [T.noteAccused] : [])]; }
  view(): ThoughtView | undefined {
    const o = this.debate, S = this.school, u = this.house(); if (!this.debates && !o && !u) return undefined; const c = this.spot();
    return { debates: this.debates, trials: this.trials, ...(o ? { topic: T.topic[o.topic], a: this.ag(o.a)?.info.name ?? "", b: this.ag(o.b)?.info.name ?? "", on: this.on(), x: c.x, y: c.y } : {}), ...(S ? { school: S.name, founder: this.ag(S.founder)?.info.name ?? "", followers: S.followers.length } : {}), ...(u ? { students: Object.keys(this.students).length, graduates: this.graduates } : {}), ...(this.accused ? { accused: this.ag(this.accused)?.info.name ?? "" } : {}) };
  }
}
