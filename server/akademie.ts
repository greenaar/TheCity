// [Academy] The academy (server/akademie.ts, class Akademie, sim.akademie).
//  • Project `akademie` (90 people, a schoolhouse): the council chooses between two questions, and that is what the village researches next. Scholars,
//    teachers and curious people work on it in the lecture hall.
//  • When enough work is done there is an experiment. It can fail; then part of the work is lost. If it succeeds, somebody understands the law
//    and has to convince the others, as with every discovery.
//  • Hardship, gate "academy" (reife.ts): two scholars fall out and the hall stays empty, or somebody makes up results and the village believes in
//    a superstition. The council may have every experiment repeated by a second person. God mode: `faked_results` and `proof_found`.
import type { AcademyView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import { TREE, type Lever, type TreeHyp } from "./wissensbaum.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/akademie.ts";

export const AKADEMIE = { need: 1900, tier: 420, luck: 0.55, method: 0.15, second: 0.1, fail: 0.45, keep: 0.75, seats: 8, visit: 0.05, scholar: 0.3, rest: 12, fake: 0.006, feud: 0.008, pause: 60, quarrel: 25, check: 45 };
export interface AkademieSave { v: 1; topic?: string; done: number; since: number; next: number; won: string[]; tries: number; fails: number; fakes: number; feuds: number; shut: number; check?: boolean; last: number; choice?: [string, string]; opened?: boolean; by?: string }
const HYP = new Map(TREE.map((h) => [h.id, h]));

export class Akademie {
  topic?: string; done = 0; since = 0; /** laws found here */ won: string[] = []; tries = 0; fails = 0; fakes = 0; feuds = 0; /** nobody comes until this day */ shut = 0; check = false; choice?: [string, string]; /** who worked on it last */ private by?: string; private next = 0; private last = -999; private opened = false; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 467 + 41 + Math.floor(this.s.T)); }
  save(): AkademieSave { return { v: 1, topic: this.topic, done: this.done, since: this.since, next: this.next, won: this.won, tries: this.tries, fails: this.fails, fakes: this.fakes, feuds: this.feuds, shut: this.shut, check: this.check, last: this.last, choice: this.choice, opened: this.opened, by: this.by }; }
  load(d?: AkademieSave) { this.topic = d?.topic; this.done = d?.done ?? 0; this.since = d?.since ?? 0; this.next = d?.next ?? 0; this.won = d?.won ?? []; this.tries = d?.tries ?? 0; this.fails = d?.fails ?? 0; this.fakes = d?.fakes ?? 0; this.feuds = d?.feuds ?? 0; this.shut = d?.shut ?? 0; this.check = d?.check ?? false; this.last = d?.last ?? -999; this.choice = d?.choice; this.opened = d?.opened ?? false; this.by = d?.by; this.reseed(); }
  house() { return this.s.buildings.find((b) => b.kind === "akademie" && b.construction === undefined); }
  private ag(id?: string): Agent | undefined { const a = id ? this.s.agents.get(id) : undefined; return a?.alive ? a : undefined; }
  private learned(a: Agent) { return ["scholar", "teacher", "mathematician", "healer"].includes(a.info.job) || this.s.erfinder.who === a.info.id; }
  runs() { return !!this.house() && this.shut <= this.s.dayAbs(); }
  /** work the present question needs */
  need() { return AKADEMIE.need + AKADEMIE.tier * ((HYP.get(this.topic ?? "")?.tier ?? 2) - 2); }
  mods(): Partial<Record<Lever, number>>[] { return this.runs() ? [{ forschung: 1.08, lehre: 1.04, zuzug: 1.02 }] : []; }
  /** questions the village could ask next: the easiest first */
  private open(): TreeHyp[] { const s = this.s; return TREE.filter((h) => h.truth && !s.discovered.includes(h.id) && s.entw.canThink(h)).sort((a, b) => a.tier - b.tier); }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(); if (!this.house()) return; if (!this.opened) { this.opened = true; this.next = d + 1; s.addChron("event", T.first, [], 0); }
    if (this.shut && d >= this.shut) { this.shut = 0; s.addChron("event", T.peace, [], 0); }
    if (this.topic && s.discovered.includes(this.topic)) { this.topic = undefined; this.done = 0; this.next = d + 3; } if (!this.runs()) return;
    if (!this.topic && !this.choice && d >= this.next) { const L = this.open().slice(0, 10); if (L.length === 1) this.take(L[0]!.id); else if (L.length) { const a = r.pick(L), b = r.pick(L.filter((x) => x !== a)); this.choice = [a.id, b.id]; if (!s.drama.hasMotion("akademie_thema")) s.drama.motion({ kind: "ext", ext: "akademie_thema", prio: 4 }); this.next = d + 20; } else this.next = d + 15; }
    else if (this.choice && d >= this.next && !s.drama.hasMotion("akademie_thema")) this.take(this.choice[0]); // the council was busy with other things
    if (this.topic && this.done >= this.need()) this.experiment();
    const lv = s.reife.level("academy"); if (lv > 0 && this.topic && d - this.last > AKADEMIE.pause) { if (r.chance(AKADEMIE.fake * lv * (this.check ? 0.25 : 1))) this.fake(); else if (r.chance(AKADEMIE.feud * lv)) this.feud(); }
  }
  private take(id: string) { const s = this.s, h = HYP.get(id); this.choice = undefined; if (!h || s.discovered.includes(id)) return; this.topic = id; this.done = 0; this.since = s.dayAbs(); s.addChron("event", this.r.pick(T.topic)(h.short), [], 0); }
  private experiment() {
    const s = this.s, r = this.r, h = HYP.get(this.topic!)!, L = s.living().filter((a) => s.age(a) >= 16 && this.learned(a) && !a.inside?.startsWith("@")), a = this.ag(this.by) ?? (L.length ? r.pick(L) : undefined); if (!a) return; this.tries++;
    if (!r.chance(AKADEMIE.luck + (s.entw.law("versuchsreihe") ? AKADEMIE.method : 0) + (this.check ? AKADEMIE.second : 0))) { this.fails++; this.done = Math.round(this.need() * (s.entw.law("versuchsreihe") ? AKADEMIE.keep : AKADEMIE.fail)); s.setEmotion(a, "sadness", 0.5); s.addChron("event", r.pick(T.failed)(a.info.name, h.short), [a.info.id], 0); return; } this.succeed(a, h);
  }
  /** somebody understands it; the village still has to be convinced (knowledge.ts) */
  private succeed(a: Agent, h: TreeHyp) {
    const s = this.s; s.entw.ripe[h.id] ??= s.dayAbs(); s.entw.nudge(h.id, 120); a.ideas[h.id] = { conf: 0.95, tests: 3, successes: 3, heard: 4, since: s.T, seen: 1 }; if (!s.discovered.includes(h.id)) s.discovered.push(h.id); this.won.push(h.id); this.topic = undefined; this.done = 0; this.next = s.dayAbs() + AKADEMIE.rest;
    a.coins += 10; s.drama.addRep(a, 0.15); s.life.addJoy(a, 0.15); s.setEmotion(a, "joy", 1); s.remember(a, T.mem(h.short)); s.addChron("discovery", this.r.pick(T.found)(a.info.name, h.text), [a.info.id], 0); s.entw.checkDiscoveries();
  }
  // ------------------------------------------------------------ hardship
  private fake(): boolean {
    const s = this.s, r = this.r, L = s.living().filter((a) => s.age(a) >= 18 && !a.inside?.startsWith("@")), a = L.length ? r.weighted(L, (x) => (this.learned(x) ? 4 : 0.2) * (1.05 - x.info.conscience)) : undefined; if (!a) return false; this.last = s.dayAbs(); this.fakes++; this.done = Math.round(this.done * 0.3);
    const F = TREE.filter((h) => !h.truth && !a.ideas[h.id] && s.entw.canThink(h)), h = F.length ? r.pick(F) : undefined; if (h) for (const x of [a, ...r.shuffle([...L]).slice(0, 4)]) x.ideas[h.id] ??= { conf: 0.55, tests: 1, successes: 1, heard: 2, since: s.T, seen: 1 };
    s.drama.addRep(a, -0.2); s.setEmotion(a, "shame", 0.9); for (const x of L) if (this.learned(x) && x !== a) { s.setEmotion(x, "anger", 0.7); s.setRel(x, a, (x.rel[a.info.id] ?? 0) - 0.2); } s.addChron("conflict", h ? T.fakeLaw(a.info.name, h.short) : T.fake(a.info.name), [a.info.id], 0); this.ask(); return true;
  }
  private feud() { const s = this.s, r = this.r, L = s.living().filter((a) => s.age(a) >= 18 && this.learned(a) && !a.inside?.startsWith("@")); if (L.length < 2) return; const [a, b] = r.shuffle(L) as [Agent, Agent]; this.last = s.dayAbs(); this.feuds++; this.shut = this.last + AKADEMIE.quarrel; for (const [x, y] of [[a, b], [b, a]] as const) { s.setRel(x, y, (x.rel[y.info.id] ?? 0) - 0.35); s.setEmotion(x, "anger", 0.9); } s.addChron("conflict", r.pick(T.feud)(a.info.name, b.info.name), [a.info.id, b.info.id], 0); this.ask(); }
  private ask() { const s = this.s; if (!this.check && !s.drama.hasMotion("akademie_pruefung")) s.drama.motion({ kind: "ext", ext: "akademie_pruefung", prio: 4 }); }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.akademie_thema = { text: () => T.motion(HYP.get(this.choice?.[0] ?? "")?.short ?? "?", HYP.get(this.choice?.[1] ?? "")?.short ?? "?"), lean: (a) => { const [x, y] = (this.choice ?? []).map((id) => (a.ideas[id]?.conf ?? 0) + (HYP.get(id)?.where.includes("home") ? a.info.temperament.curiosity * 0.3 : ["farmer", "shepherd", "miner"].includes(a.info.job) ? 0.4 : 0.1)); return (x ?? 0) - (y ?? 0); }, apply: (_q, pass) => { const c = this.choice; if (c) this.take(c[pass ? 0 : 1]); return T.motionDone(HYP.get(this.topic ?? "")?.short ?? "?"); } };
    s.drama.extMotions.akademie_pruefung = { text: () => T.checkMotion(AKADEMIE.check), lean: (a) => a.info.conscience * 0.5 + (this.learned(a) ? 0.3 : 0) + (s.treasury > 250 ? 0.1 : -0.3) - 0.1, apply: (_q, pass) => { if (!pass || s.treasury < AKADEMIE.check) return T.checkNo; s.treasury -= AKADEMIE.check; this.check = true; this.shut = 0; return T.checkYes; } };
  }
  /** sim.decide, free time: an hour in the hall */
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, b = this.house(), h = s.hour(); if (!b || !this.runs() || !this.topic || h < 8 || h >= 21 || s.age(a) < 14 || s.age(a) > 78 || s.entw.isVisitor(a) || s.krank.of(a)) return false; const pro = this.learned(a); if (!r.chance(pro ? AKADEMIE.scholar : AKADEMIE.visit * a.info.temperament.curiosity) || s.living().filter((x) => x.task?.kind === "akademie").length >= AKADEMIE.seats) return false; const dur = r.range(60, 120), t = this.topic;
    s.assign(a, s.taskHelpers(a).inside(b, "working", dur, T.walk, r.pick(T.do), { kind: "akademie", onDone: (x) => { if (this.topic === t) { this.done += dur * (pro ? 1.3 : 0.7) * (0.8 + x.info.temperament.curiosity * 0.4); this.by = pro ? x.info.id : (this.by ?? x.info.id); } x.needs.curiosity = Math.max(0, x.needs.curiosity - 0.35); s.life.addJoy(x, 0.006); } })); return true;
  }
  god(ev: "faked_results" | "proof_found") {
    const s = this.s, r = this.r; if (ev === "faked_results") { if (!this.fake()) s.addChron("event", T.nobody, [], 0); return; } this.shut = 0; const h = HYP.get(this.topic ?? "") ?? this.open()[0], L = s.living().filter((a) => s.age(a) >= 14 && !s.entw.isVisitor(a) && !a.inside?.startsWith("@")), P = L.filter((a) => this.learned(a)), a = P.length ? r.pick(P) : L.length ? r.weighted(L, (x) => x.info.temperament.curiosity) : undefined; if (h && a) this.succeed(a, h); else s.addChron("festival", T.allKnown, [], 0);
  }
  notes(a: Agent): string[] { return this.topic && this.by === a.info.id ? [T.note(HYP.get(this.topic)?.short ?? "")] : []; }
  view(): AcademyView | undefined { if (!this.house()) return undefined; const d = this.s.dayAbs(), on = this.s.living().filter((a) => a.task?.kind === "akademie" && a.phase === "do").length; return { won: this.won.length, tries: this.tries, fails: this.fails, ...(this.topic ? { topic: HYP.get(this.topic)?.short ?? "", pct: Math.round(clamp(this.done / this.need()) * 100) } : {}), ...(on ? { on } : {}), ...(this.shut > d ? { shut: this.shut - d } : {}), ...(this.check ? { check: true as const } : {}), ...(this.fakes ? { fakes: this.fakes } : {}) }; }
}
