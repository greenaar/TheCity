// [Election] Who speaks for the village (server/wahl.ts, class Wahl, sim.wahl).
//  • Elder: from the start the most respected old person is listened to a little more than others.
//  • Head of the village: from 80 people on somebody is elected for a year. Two to four candidates, one from each camp (farmers, craft,
//    church, the learned), speak on the square for a week and make one promise each; everybody grown up votes there on the last day.
//  • Promise: the head works for it. At the end of the term it is kept or broken, and the village remembers (`record`).
//  • Once the village is a town, the mayor (entwicklung.ts) takes over the same role, with a promise and a record.
//  • Hardship, gate "intrigue" (reife.ts): bought votes that may come out, and a council vote to remove an unpopular head.
import type { ElectionView, Job } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/wahl.ts";

export const WAHL = { elder: 55, people: 80, day: 120, campaign: 7, term: 360, listen: 20, sway: 0.22, recall: -0.12, coins: 2, buy: 12, caught: 0.35, out: 0.004, stores: 60, feast: 60 };
const PROMISES = ["tax", "poor", "build", "stores", "feast", "peace"] as const; export type Promise_ = (typeof PROMISES)[number];
export type Camp = "farmers" | "craft" | "church" | "learned";
const LEARNED: Job[] = ["scholar", "teacher", "healer", "explorer"], LAND: Job[] = ["farmer", "shepherd", "woodcutter", "forester", "hunter"], NOT: Job[] = ["priest", "monk", "child", "juggler", "philosopher", "mathematician", "mystic", "pilgrim", "peddler"];
interface Cand { id: string; camp: Camp; promise: Promise_; bought?: boolean }
interface Head { id: string; kind: "elder" | "head" | "mayor"; since: number; until?: number; promise?: Promise_; base?: number; bought?: boolean; done?: boolean; asked?: boolean }
export interface WahlSave { v: 1; head?: Head; run?: { day: number; cands: Cand[]; votes: Record<string, string> }; record: Record<string, [number, number]>; next: number; held: number }

export class Wahl {
  head?: Head; /** the campaign: day of the vote, who stands, who voted for whom */ run?: { day: number; cands: Cand[]; votes: Record<string, string> };
  /** promises kept and broken */ record: Record<string, [number, number]> = {}; held = 0;
  private next = 0; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 239 + 17 + Math.floor(this.s.T)); }
  save(): WahlSave { return { v: 1, head: this.head, run: this.run, record: this.record, next: this.next, held: this.held }; }
  load(d?: WahlSave) { this.head = d?.head; this.run = d?.run; this.record = d?.record ?? {}; this.next = d?.next ?? 0; this.held = d?.held ?? 0; this.reseed(); }
  private ag(id?: string): Agent | undefined { const a = id ? this.s.agents.get(id) : undefined; return a?.alive ? a : undefined; }
  who(): Agent | undefined { return this.ag(this.head?.id); }
  private adults(min = 18) { const s = this.s; return s.living().filter((a) => s.age(a) >= min && a.info.job !== "child" && !s.entw.isVisitor(a)); }
  camp(a: Agent): Camp { return LEARNED.includes(a.info.job) ? "learned" : (a.beliefs.Glaube ?? 0) > 0.55 ? "church" : LAND.includes(a.info.job) ? "farmers" : "craft"; }
  /** what somebody has kept and broken so far, −1..1 */
  private past(a: Agent) { const r = this.record[a.info.id]; return r ? clamp((r[0] - r[1]) * 0.5, -1, 1) : 0; }
  /** the town's election looks at it too (entwicklung.ts) */
  weight(a: Agent) { return this.past(a) * 0.6 + (this.head?.id === a.info.id ? 0.2 : 0); }
  /** −1..1: what the village thinks of its head */
  popularity(): number { const h = this.who(); if (!h) return 0; const L = this.adults().filter((a) => a !== h); return clamp(L.reduce((n, a) => n + (a.rel[h.info.id] ?? 0), 0) / Math.max(1, L.length) * 0.8 + this.s.drama.repOf(h) * 0.3 + this.past(h) * 0.15, -1, 1); }

  daily() {
    const s = this.s, d = s.dayAbs(), town = s.entw.stadt; this.register();
    if (this.head && !this.who()) { const a = s.agents.get(this.head.id); if (this.head.kind === "head" && a) s.addChron("event", T.gone(a.info.name), [], 0); this.head = undefined; this.next = Math.min(this.next, d); }
    if (town) { this.run = undefined; const m = this.ag(town.mayor); if (m && (this.head?.id !== m.info.id || this.head.kind !== "mayor" || d >= (this.head.until ?? 0))) { this.settle(); this.take(m, "mayor", town.nextElection, this.wish(m)); } }
    else {
      if (!this.head) { const a = this.eldest(); if (a) { this.head = { id: a.info.id, kind: "elder", since: d }; if (s.reife.people() < WAHL.people) s.addChron("misc", T.elder(a.info.name), [a.info.id], 0); } }
      if (this.run) { if (d > this.run.day) this.count(); }
      else if (s.reife.people() >= WAHL.people && d >= WAHL.day && d >= this.next && !s.krank.quarantine && !s.land.ration && (this.head?.kind !== "head" || d >= this.head.until! - WAHL.campaign)) this.open();
    }
    const h = this.head, a = this.who(); if (!h || !a || h.kind === "elder") return;
    this.work(h, a, d);
    if (h.bought && this.r.chance(WAHL.out)) this.scandal();
    if (s.reife.open("intrigue") && d - h.since > 60 && this.popularity() < WAHL.recall && this.r.chance(0.06 * s.reife.level("intrigue"))) this.askRecall();
  }
  private eldest() { const s = this.s, L = this.adults(40).filter((a) => !NOT.includes(a.info.job)); return L.sort((p, q) => this.standing(q) - this.standing(p))[0]; }
  private standing(a: Agent) { const age = this.s.age(a); return this.s.drama.repOf(a) * 1.5 + (age >= WAHL.elder ? 1 : (age - 40) / 20) + a.info.conscience * 0.4; }

  // ------------------------------------------------------------ campaign
  private open() {
    const s = this.s, d = s.dayAbs(), cands: Cand[] = [];
    const score = (a: Agent) => s.drama.repOf(a) * 2 + a.info.temperament.sociability + (this.head?.id === a.info.id && this.head.kind === "head" ? 0.5 : 0) + this.past(a) * 0.5 + this.r.range(0, 0.6);
    for (const camp of ["farmers", "craft", "church", "learned"] as Camp[]) { const a = this.adults(26).filter((x) => s.age(x) < 72 && !NOT.includes(x.info.job) && !s.krank.of(x) && this.camp(x) === camp && s.drama.repOf(x) > -0.2).map((x) => ({ x, w: score(x) })).sort((p, q) => q.w - p.w)[0]?.x; if (a) cands.push({ id: a.info.id, camp, promise: this.wish(a, cands.map((c) => c.promise)) }); }
    if (cands.length < 2) { this.next = d + 30; return; }
    const lv = s.reife.level("intrigue");
    for (const c of cands) { const a = this.ag(c.id)!; if (lv > 0 && a.info.conscience < 0.4 && a.coins > WAHL.buy * WAHL.coins * 1.5 && this.r.chance(0.6 * lv)) c.bought = true; }
    this.run = { day: d + WAHL.campaign, cands, votes: {} };
    s.addChron("event", T.open(cands.map((c) => ({ name: this.ag(c.id)!.info.name, promise: T.promise[c.promise] })), WAHL.campaign), cands.map((c) => c.id), 0);
  }
  /** what suits this person and the times */
  private wish(a: Agent, taken: Promise_[] = []): Promise_ {
    const s = this.s, b = a.beliefs, w: Record<Promise_, number> = { tax: s.drama.rules.tax > 0.01 ? 0.5 - (b.Teilen ?? 0) * 0.5 : 0, poor: s.drama.rules.poorRelief ? 0 : 0.3 + (b.Teilen ?? 0) * 0.7, build: 0.35 + (b.Neues ?? 0) * 0.5, stores: LAND.includes(a.info.job) ? 0.7 : 0.25, feast: a.info.temperament.sociability * 0.6, peace: Object.keys(s.drama.feuds).length > 1 ? 0.3 + (b.Glaube ?? 0) * 0.5 : 0 };
    return [...PROMISES].filter((p) => !taken.includes(p)).sort((p, q) => w[q] - w[p])[0]!;
  }
  private choice(v: Agent): Cand | undefined {
    const s = this.s, camp = this.camp(v), poor = v.coins < 15, b = v.beliefs, like: Record<Promise_, number> = { tax: poor ? 0.05 : 0.25, poor: poor ? 0.4 : (b.Teilen ?? 0) * 0.3, build: (b.Neues ?? 0) * 0.35 + 0.1, stores: 0.2 + v.info.temperament.anxiety * 0.15, feast: v.info.temperament.sociability * 0.25, peace: 0.15 + (b.Glaube ?? 0) * 0.15 };
    return this.run!.cands.filter((c) => this.ag(c.id)).map((c) => { const a = this.ag(c.id)!; return { c, w: (v.rel[c.id] ?? 0) + s.drama.repOf(a) * 0.7 + (c.camp === camp ? 0.35 : 0) + like[c.promise] + this.past(a) * 0.5 + (a === v ? 3 : v.spouse === c.id || v.info.parents.includes(c.id) ? 0.6 : 0) + (c.bought && v.info.conscience < 0.5 ? 0.6 : 0) + this.r.range(0, 0.35) }; }).sort((p, q) => q.w - p.w)[0]?.c;
  }
  private vote(v: Agent) { const c = this.run && !this.run.votes[v.info.id] ? this.choice(v) : undefined; if (c) this.run!.votes[v.info.id] = c.id; }
  /** campaign evenings on the square; on the last day people come to vote (sim.decide) */
  square(a: Agent): boolean {
    const o = this.run; if (!o) return false; const s = this.s, h = s.hour(), d = s.dayAbs(), t = s.tiles.plaza; if (!t.length || s.age(a) < 18 || a.info.job === "child" || s.entw.isVisitor(a) || s.krank.of(a)) return false;
    if (d === o.day && h >= 9 && h < 18 && !o.votes[a.info.id] && this.r.chance(0.5)) { s.assign(a, { kind: "wahl", activity: "talking", duration: this.r.range(12, 25), intentWalk: T.voteWalk, intentDo: T.voteDo, dest: this.r.pick(t), onDone: (x) => this.vote(x) }); return true; }
    if (d >= o.day || h < 17 || h > 19.5 || s.isSunday()) return false;
    const mine = o.cands.find((c) => c.id === a.info.id);
    if (mine) { s.assign(a, { kind: "wahl", activity: "talking", duration: 60, intentWalk: T.speakWalk, intentDo: T.speakDo(T.promise[mine.promise]), dest: this.r.pick(t) }); return true; }
    if (!this.r.chance(0.12)) return false;
    s.assign(a, { kind: "wahl", activity: "talking", duration: this.r.range(25, 50), intentWalk: T.hearWalk, intentDo: T.hearDo, dest: this.r.pick(t) }); return true;
  }
  /** the day after: whoever could not come has sent word */
  private count() {
    const s = this.s, o = this.run!; o.cands = o.cands.filter((c) => this.ag(c.id));
    for (const c of o.cands.filter((x) => x.bought)) { // coins from hand to hand, and somebody may talk
      const a = this.ag(c.id)!, L = this.r.shuffle(this.adults().filter((v) => v !== a && v.info.conscience < 0.5)).slice(0, WAHL.buy); for (const v of L) { const n = Math.min(WAHL.coins, a.coins); a.coins -= n; v.coins += n; }
      if (o.cands.length > 1 && this.r.chance(WAHL.caught)) { o.cands.splice(o.cands.indexOf(c), 1); s.drama.addRep(a, -0.25); s.setEmotion(a, "anger", 0.6); s.addChron("conflict", T.caught(a.info.name), [a.info.id], 0); }
    }
    if (!o.cands.length) { this.run = undefined; this.next = s.dayAbs() + 20; return; }
    const ok = new Set(o.cands.map((c) => c.id)); for (const [v, c] of Object.entries(o.votes)) if (!ok.has(c)) delete o.votes[v];
    for (const v of this.adults()) this.vote(v);
    const n = o.cands.map((c) => ({ c, a: this.ag(c.id)!, n: Object.entries(o.votes).filter(([v, x]) => x === c.id && this.ag(v)).length })).sort((p, q) => q.n - p.n), win = n[0]!, second = n[1];
    const before = this.head, again = before?.kind === "head" && before.id === win.c.id; this.settle(); this.held++;
    s.addChron("event", T.result(win.a.info.name, again, n.map((x) => `${x.a.info.name} ${x.n}`).join(", "), T.promise[win.c.promise]), [win.a.info.id, ...(second ? [second.a.info.id] : [])], 0);
    this.take(win.a, "head", s.dayAbs() + WAHL.term, win.c.promise, win.c.bought); s.drama.addRep(win.a, 0.08); s.life.addJoy(win.a, 0.1); s.setEmotion(win.a, "joy", 0.8); s.remember(win.a, T.wonMem);
    if (second) { s.remember(second.a, T.lostMem(win.a.info.name)); if (second.a.info.temperament.stubbornness > 0.65) s.drama.onDispute(second.a, win.a, 0.4, T.dispute); }
    for (const v of this.adults()) if (o.votes[v.info.id] === win.c.id) s.life.addJoy(v, 0.01);
    this.run = undefined;
  }
  private take(a: Agent, kind: "head" | "mayor", until: number, promise: Promise_, bought?: boolean) { this.head = { id: a.info.id, kind, since: this.s.dayAbs(), until, promise, base: this.measure(promise), ...(bought ? { bought } : {}) }; this.next = until - WAHL.campaign; }

  // ------------------------------------------------------------ in office
  private measure(p: Promise_): number { const s = this.s; return p === "tax" ? s.drama.rules.tax : p === "poor" ? (s.drama.rules.poorRelief ? 1 : 0) : p === "build" ? Object.values(s.entw.built).reduce((n, x) => n + x, 0) : p === "stores" ? s.land.storeDays() : p === "peace" ? Object.keys(s.drama.feuds).length : 0; }
  private kept(h: Head): boolean { const now = this.measure(h.promise!), base = h.base ?? 0; return h.promise === "tax" ? now < base : h.promise === "poor" ? now > 0 : h.promise === "build" ? now > base : h.promise === "stores" ? now >= WAHL.stores : h.promise === "peace" ? now === 0 || now < base : !!h.done; }
  /** once a season the head does something for the promise */
  private work(h: Head, a: Agent, d: number) {
    const s = this.s; if (h.kind === "head" && d - h.since === 0) return;
    if (!h.asked && d - h.since > 25 && !s.drama.hasMotion("wahl_abwahl")) { h.asked = true; if (h.promise === "tax" && s.drama.rules.tax > 0) s.drama.motion({ kind: "tax", dir: -1, prio: 3, by: a.info.id }); if (h.promise === "poor" && !s.drama.rules.poorRelief) s.drama.motion({ kind: "poor_relief", prio: 3, by: a.info.id }); }
    if (h.promise === "feast" && !h.done && d - h.since > 40 && s.isSunday() && s.treasury > WAHL.feast * 2 && !s.krank.quarantine && !s.land.ration) { h.done = true; s.treasury -= WAHL.feast; s.festivalUntil = Math.max(s.festivalUntil, s.T + 18 * 60); for (const x of s.living()) s.life.addJoy(x, 0.03); s.addChron("festival", T.feast(a.info.name), [a.info.id], 0); }
    if (h.promise === "peace" && d % 15 === 3) { const K = Object.keys(s.drama.feuds), [i, j] = K.length ? this.r.pick(K).split("+") : [], x = this.ag(i), y = this.ag(j); if (x && y && x !== a && y !== a) { s.setRel(x, y, (x.rel[y.info.id] ?? 0) + 0.12); s.setRel(y, x, (y.rel[x.info.id] ?? 0) + 0.12); s.story("schulze_friede", 40, "misc", T.peace(a.info.name, x.info.name, y.info.name), [a.info.id, x.info.id, y.info.id], 0); } }
  }
  /** the end of a term: was the promise kept? */
  private settle() {
    const h = this.head, a = this.who(), s = this.s; if (!h || !a || !h.promise || h.kind === "elder") return;
    const yes = this.kept(h), r = (this.record[h.id] ??= [0, 0]); r[yes ? 0 : 1]++; s.drama.addRep(a, yes ? 0.1 : -0.12); s.life.addJoy(a, yes ? 0.05 : -0.03);
    s.addChron(yes ? "event" : "conflict", yes ? T.kept(a.info.name, T.promise[h.promise]) : T.broken(a.info.name, T.promise[h.promise]), [a.info.id], 0); h.promise = undefined;
  }
  /** the council listens to the head (drama.ts) */
  sway(leans: Map<Agent, number>) {
    const h = this.head, a = this.who(), v = a && leans.get(a); if (!h || !a || v === undefined) return;
    const k = clamp(v, -1, 1) * WAHL.sway * (h.kind === "elder" ? 0.4 : clamp(0.6 + this.popularity(), 0.1, 1.2)); for (const [x, l] of leans) if (x !== a) leans.set(x, clamp(l + k, -1.5, 1.5));
  }
  private askRecall() { const a = this.who(), s = this.s; if (a && !s.drama.hasMotion("wahl_abwahl")) s.drama.motion({ kind: "ext", ext: "wahl_abwahl", arg: a.info.id, prio: 4 }); }
  private scandal() { const h = this.head, a = this.who(), s = this.s; if (!h || !a) return; delete h.bought; s.drama.addRep(a, -0.3); for (const x of this.adults()) if (x !== a) s.setRel(x, a, (x.rel[a.info.id] ?? 0) - 0.12 * x.info.conscience); s.setEmotion(a, "fear", 0.6); s.addChron("conflict", T.scandal(a.info.name), [a.info.id], 0); if (h.kind !== "elder") this.askRecall(); }
  private register() {
    if (this.registered) return; this.registered = true; const s = this.s;
    s.drama.extMotions.wahl_abwahl = {
      text: (q) => T.recall(this.ag(q.arg)?.info.name ?? ""), lean: (a, q) => { const h = this.ag(q.arg); return h ? 0.05 - (a.rel[h.info.id] ?? 0) * 0.9 - s.drama.repOf(h) * 0.6 - (a === h ? 2 : a.spouse === h.info.id ? 1 : 0) + (this.camp(a) === this.camp(h) ? -0.15 : 0.1) : -0.3; },
      apply: (q, pass) => {
        const a = this.ag(q.arg); if (!a || this.head?.id !== q.arg) return ""; if (!pass) { s.drama.addRep(a, 0.05); return T.stays(a.info.name); }
        const r = (this.record[q.arg!] ??= [0, 0]); r[1]++; s.setEmotion(a, "anger", 0.7); s.remember(a, T.recallMem); s.life.addJoy(a, -0.08); this.head = undefined; this.next = s.dayAbs() + 5; if (s.entw.stadt) { s.entw.stadt.mayor = undefined; } return T.recalled(a.info.name);
      },
    };
  }
  god(ev: "scandal" | "trusted") {
    const s = this.s; if (!this.head) this.daily(); const a = this.who(); if (!a) return; if (ev === "scandal") { this.scandal(); return; }
    s.drama.addRep(a, 0.25); for (const x of this.adults()) if (x !== a) s.setRel(x, a, (x.rel[a.info.id] ?? 0) + 0.12); s.life.addJoy(a, 0.08); s.addChron("event", T.trusted(a.info.name), [a.info.id], 0);
  }
  notes(a: Agent): string[] { const h = this.head, c = this.run?.cands.find((x) => x.id === a.info.id), r = this.record[a.info.id]; return [...(h?.id === a.info.id ? [T.noteHead[h.kind] + (h.promise ? ` ${T.notePromise(T.promise[h.promise])}` : "")] : []), ...(c ? [T.noteCand(T.promise[c.promise])] : []), ...(r ? [T.noteRecord(r[0], r[1])] : [])]; }
  view(): ElectionView | undefined {
    const h = this.head, a = this.who(), o = this.run; if (!a && !o) return undefined;
    return { ...(h && a ? { head: { id: a.info.id, name: a.info.name, kind: h.kind, popularity: Math.round(this.popularity() * 100) / 100, ...(h.promise ? { promise: T.promise[h.promise] } : {}), ...(h.until ? { days: Math.max(0, h.until - this.s.dayAbs()) } : {}) } } : {}), ...(o ? { run: { days: Math.max(0, o.day - this.s.dayAbs()), cands: o.cands.filter((c) => this.ag(c.id)).map((c) => ({ id: c.id, name: this.ag(c.id)!.info.name, camp: T.camp[c.camp], promise: T.promise[c.promise] })) } } : {}), held: this.held };
  }
}
