// [Talk] Conversations and decisions without a language model (class Gespraech, sim.gespraech).
//  • `script(a, b)`: a whole conversation in which one line answers the other: greeting by how well the two know each other, a subject that fits what
//    is going on (news, a hunch, grief, opinions, work, family, plans, the council, a building site, the sky, an empty store, somebody ill), and an ending that
//    the values of the two decide (`planOutcome`, the same rule the language model gets). Lines come back only when the others are used up.
//  • `freeTime(a)`: somebody sets out to see a certain person for a reason: to make peace, to look in on somebody lonely, to help, to learn a trick of
//    the trade, to get to know a newcomer, to spend time with the family. The other one may refuse. `choose(a)` weighs what is left of the evening.
//  • `faith`, `sharing`, `stranger`: what the decision model is asked otherwise, decided by character, belief and purse.
//  • It also stands in when a model is configured but busy, too slow or down. `talk()` tells the season report what people talked about.
import type { Topic } from "./speech.ts";
import type { Script } from "./ai/brain.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Job } from "../shared/protocol.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/gespraech.ts";
import { M } from "./text/entscheidung.ts";

export const TALK = { pace: 2.4, reach: 2.6, aimEvery: 5, aimChance: 0.22, atOnce: 25, keep: 140, share: 2, /** quarrels that end in a shrug instead */ tiff: 0.7 };
export type AimKind = "peace" | "visit" | "help" | "learn" | "meet" | "family";
export interface Aim { kind: AimKind; to: string; until: number; asked?: boolean }
export interface TalkSave { v: 1; said: Record<string, number>; rows: Record<string, number>; ex: Record<string, string>; aims: Record<string, number>; n: number }
export type Outcome = "einigung" | "streit" | "trost" | "neutral";
const TOPIC: Record<string, Topic> = { Glaube: "faith", Teilen: "food", Fremde: "stranger", Neues: "discovery", Obrigkeit: "work" };
const CRAFT: Partial<Record<Job, keyof typeof T.job>> = { farmer: "land", shepherd: "land", woodcutter: "wood", forester: "wood", hunter: "wood", carpenter: "craft", smith: "craft", potter: "craft", weaver: "craft", glassmaker: "craft", brickmaker: "craft", tanner: "craft",
  miner: "craft", charcoaler: "wood", limeburner: "craft", baker: "food", miller: "food", brewer: "food", innkeeper: "food", merchant: "trade", peddler: "trade", teacher: "mind", scholar: "mind", philosopher: "mind", mathematician: "mind", mystic: "mind", elder: "old", healer: "care", bather: "care", priest: "care" };

/** how a conversation ends: belief gap, affinity, temper, mood and grief */
export function planOutcome(s: Sim, r: Rng, A: Agent, B: Agent, bk: string | undefined, topic: Topic): Outcome {
  if (topic === "grief" || A.mournUntil > s.T || B.mournUntil > s.T) return r.chance(0.8) ? "trost" : "neutral";
  const aff = s.mutual(A, B), gap = bk ? Math.abs((A.beliefs[bk] ?? 0) - (B.beliefs[bk] ?? 0)) : 0.3; // 0..2
  const stub = (A.info.temperament.stubbornness + B.info.temperament.stubbornness) / 2, angry = (A.emotion === "anger" ? 0.5 : 0) + (B.emotion === "anger" ? 0.5 : 0), sour = Math.max(0, -A.mood) + Math.max(0, -B.mood);
  const heat = 1.4 * gap + 0.9 * stub + angry + 0.5 * sour - 1.2 * aff - 1.1, pStreit = 1 / (1 + Math.exp(-3 * heat)), pEinig = (1 - pStreit) * (gap < 0.6 || aff > 0.3 ? 0.75 : 0.45), x = r.next();
  return x < pStreit ? "streit" : x < pStreit + pEinig ? "einigung" : "neutral";
}

type Who = "a" | "b";
interface Built { key: string; topic: Topic; outcome: Outcome; body: [Who, string][]; news?: number }

export class Gespraech {
  /** conversations per subject since the last season report, rows per subject, an example each */
  said: Record<string, number> = {}; rows: Record<string, number> = {}; ex: Record<string, string> = {}; /** last day somebody set out to see a person */ private last: Record<string, number> = {}; n = 0;
  /** who is on the way to whom, and why */ aims = new Map<string, Aim>(); private r = new Rng(1); private used = new Map<string, number>(); private tickN = 0;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 389 + 11 + Math.floor(this.s.T)); this.used.clear(); this.aims.clear(); }
  save(): TalkSave { return { v: 1, said: this.said, rows: this.rows, ex: this.ex, aims: this.last, n: this.n }; }
  load(d?: TalkSave) { this.said = d?.said ?? {}; this.rows = d?.rows ?? {}; this.ex = d?.ex ?? {}; this.last = d?.aims ?? {}; this.n = d?.n ?? 0; }

  // ------------------------------------------------------------ lines
  /** a line that was not used lately; when all were, the one that was used longest ago */
  private line(L: string[]): string {
    const free = L.filter((x) => { const u = this.used.get(x); return u === undefined || this.tickN - u > TALK.keep; }), x = free.length ? this.r.pick(free) : L.reduce((p, q) => ((this.used.get(q) ?? 0) < (this.used.get(p) ?? 0) ? q : p));
    this.used.set(x, ++this.tickN); if (this.used.size > 900) for (const [k, u] of this.used) if (this.tickN - u > TALK.keep) this.used.delete(k); return x;
  }
  private pair(L: [string, string][]): [string, string] { const x = this.line(L.map((p) => p[0])); return L.find((p) => p[0] === x)!; }
  private low(a: Agent) { return a.mood < -0.3 || (a.intensity > 0.4 && (a.emotion === "sadness" || a.emotion === "grief" || a.emotion === "shame")); }

  private hello(a: Agent, b: Agent): string {
    const s = this.s, H = T.hello, ga = s.age(a), gb = s.age(b), aff = a.rel[b.info.id], h = s.hour();
    if (ga < 13) return this.line(H.child); if (gb < 13) return this.line(H.toChild); if ((aff ?? 0) < -0.2) return this.line(H.cool); if (this.low(a)) return this.line(H.low);
    if (Math.abs(aff ?? 0) < 0.04 && [a, b].some((x) => s.dayAbs() - (x.life?.arrived ?? -999) < 60)) return this.line(H.fresh); if ((aff ?? 0) > 0.35) return this.line(H.friend);
    if (h < 7.5 && this.r.chance(0.5)) return this.line(H.early); if (h > 19.5 && this.r.chance(0.5)) return this.line(H.late); return this.line(H.plain);
  }
  private back(b: Agent, a: Agent): string { const B = T.back, aff = b.rel[a.info.id] ?? 0; return this.line(this.s.age(b) < 13 ? B.child : aff < -0.2 ? B.cool : this.low(b) ? B.low : aff > 0.35 ? B.warm : B.plain); }

  /** a whole conversation, or nothing (a festival, a found purse and the like keep their single lines) */
  script(a: Agent, b: Agent, plan: { topic: Topic; news?: number; idea?: string; romance?: boolean }, aim?: Aim): Script | undefined {
    const B = aim ? this.aimed(a, b, aim) : this.subject(a, b, plan); if (!B) return undefined;
    const L: Script["lines"] = [], fill = (t: string, to: Agent) => t.replaceAll("{L}", this.s.first(to));
    if (!aim) { L.push({ who: "a", text: this.hello(a, b) }); if (this.s.age(a) >= 13 && this.r.chance(0.7)) L.push({ who: "b", text: this.back(b, a) }); }
    for (const [who, text] of B.body) L.push({ who, text });
    for (const x of L) x.text = fill(x.text, x.who === "a" ? b : a);
    this.said[B.key] = (this.said[B.key] ?? 0) + 1; this.n++; if (B.outcome === "streit") this.rows[B.key] = (this.rows[B.key] ?? 0) + 1;
    if (!this.ex[B.key] || this.r.chance(0.1)) this.ex[B.key] = L.find((x) => x.text === fill(B.body[0]![1], b))?.text ?? "";
    return { lines: L, topic: B.topic, news: B.news, outcome: B.outcome, pace: TALK.pace };
  }

  private subject(a: Agent, b: Agent, plan: { topic: Topic; news?: number; idea?: string; romance?: boolean }): Built | undefined {
    const s = this.s, r = this.r, l = (L: string[]) => this.line(L), ga = s.age(a), gb = s.age(b);
    if (plan.topic === "festival" || plan.topic === "purse" || plan.topic === "fear" || plan.topic === "habit") return undefined;
    if (ga < 13 || gb < 13) {
      const kid: Who = ga < 13 ? "a" : "b", other: Who = kid === "a" ? "b" : "a", both = ga < 13 && gb < 13, C = T.child;
      return { key: "child", topic: "feelings", outcome: "neutral", body: [[kid, l(C.say)], [other, l(both ? C.kid : C.adult)], [kid, l(C.end)]] };
    }
    const mourn = a.mournUntil > s.T ? a : b.mournUntil > s.T ? b : undefined, sad = mourn ?? (this.low(a) && r.chance(0.6) ? a : undefined);
    if (sad && s.mutual(a, b) > -0.15) {
      const w: Who = sad === a ? "a" : "b", o: Who = w === "a" ? "b" : "a", C = T.comfort;
      return { key: mourn ? "loss" : "heavy", topic: mourn ? "grief" : "feelings", outcome: "trost", body: [[w, mourn ? l(C.loss).replaceAll("{T}", s.firstById(sad.mournFor)) : l(C.heavy)], [o, l(C.there)], [w, l(C.better)], [o, l(C.last)]] };
    }
    if (plan.idea) {
      const D = T.idea, open = s.know.openness(b, a), x = r.next(), out: Outcome = x < open * 0.8 ? "einigung" : x > 0.85 + open * 0.15 ? "streit" : "neutral";
      return { key: "idea", topic: "discovery", outcome: out, body: [["a", l(D.tell).replace("{N}", s.know.sayIdea(a, plan.idea))], ["b", l(out === "streit" ? D.firm : b.info.temperament.curiosity > 0.5 ? D.open : D.doubt)], ["a", l(D.proof)], ["b", l(out === "einigung" ? D.yes : out === "streit" ? D.no : D.maybe)]] };
    }
    const e = plan.news !== undefined ? s.entry(plan.news) : undefined, t = b.info.temperament;
    const mine = e?.agentIds.includes(a.info.id), N = T.news; // what somebody was part of is told differently, and nobody tells others their own story
    if (e && !e.agentIds.includes(b.info.id) && r.chance(0.75)) return { key: "news", topic: e.kind === "discovery" ? "discovery" : "gossip", outcome: "neutral", news: e.id, body: [["a", l(mine ? N.self : N.tell).replace("{N}", e.text)], ["b", l(e.kind === "death" ? N.sad : ["birth", "love", "festival"].includes(e.kind) ? N.glad : e.kind === "conflict" && r.chance(0.7) ? N.fight : t.anxiety > 0.6 && r.chance(0.7) ? T.news.anxious : t.stubbornness > 0.6 && r.chance(0.7) ? T.news.doubt : t.curiosity > 0.45 ? T.news.curious : T.news.calm)], ["a", l(T.news.more)], ["b", l(T.news.end)]] };
    return this.smallTalk(a, b);
  }

  private smallTalk(a: Agent, b: Agent): Built | undefined {
    const s = this.s, r = this.r, l = (L: string[]) => this.line(L), P = s.living(), name = (x: Agent) => s.first(x), say = (L: string[], n: string) => l(L).replaceAll("{T}", n).replaceAll("{N}", n), t = b.info.temperament;
    const kids = P.filter((k) => k.info.parents.includes(a.info.id) && k !== b), mate = s.naehe.partnerOf(a), near = mate && mate !== b ? mate : undefined, goal = s.life.wish(a), motion = s.drama.pendingTitle(), site = s.entw.siteName(), ill = s.krank.patients().filter((x) => x !== a && x !== b), craft = T.job[CRAFT[a.info.job] ?? "craft"] as string[];
    const gap = (k: string) => Math.abs((a.beliefs[k] ?? 0) - (b.beliefs[k] ?? 0)), W: [string, number][] = [["debate", 2 + Math.abs(a.beliefs.Glaube ?? 0) * 0.3], ["job", a.info.job === "child" ? 0 : 1.2], ["family", kids.length || near ? 1.1 : 0], ["goal", goal && s.mutual(a, b) > 0.05 ? 0.8 : 0], ["council", motion ? 1 : 0], ["site", site ? 0.6 : 0], ["sky", s.stormUntil > s.T || s.jahr.frost || s.jahr.drought ? 1.6 : 0.6], ["want", s.food < P.length * 3 || a.needs.hunger > 0.5 ? 2.5 : 0], ["ill", ill.length ? 0.8 : 0]];
    const key = r.weighted(W, (x) => x[1])[0], calm = (k: string, topic: Topic, body: Built["body"]): Built => ({ key: k, topic, outcome: "neutral", body });
    switch (key) {
      case "debate": {
        // mostly about what the two see differently: that is where life is
        const K = Object.keys(T.debates), bk = r.chance(0.45) ? K.reduce((p, q) => (gap(q) > gap(p) ? q : p)) : r.pick(K), plan = planOutcome(s, r, a, b, bk, TOPIC[bk]!), out: Outcome = plan === "streit" && r.chance(TALK.tiff) ? "neutral" : plan, D = T.debates[bk]!, first = l(D.map((d) => ((a.beliefs[bk] ?? 0) >= 0 ? d[0] : d[2]))), d = D.find((x) => x.includes(first))!, pro = (a.beliefs[bk] ?? 0) >= 0;
        const same = Math.sign(a.beliefs[bk] ?? 0) === Math.sign(b.beliefs[bk] ?? 0) && out !== "streit", end = this.pair(out === "einigung" ? T.agree : out === "streit" ? T.row : T.open), body: Built["body"] = [["a", first], ["b", same ? (pro ? d[1] : d[3]) : pro ? d[2] : d[0]]];
        if (!same) body.push(["a", l(out === "streit" ? T.still.hot : T.still.calm)]); body.push([same ? "a" : "b", end[0]], [same ? "b" : "a", end[1]]);
        return { key: bk, topic: TOPIC[bk]!, outcome: out, body };
      }
      case "job": { if (craft === T.job.old) return calm("job", "weather", [["a", l(craft)], ["b", l(T.job.oldBack)]]); const envy = r.chance(0.35); return calm("job", "weather", [["a", l(craft)], ["b", l(envy ? T.job.envy : T.job.ask)], ["a", l(envy ? T.job.proud : T.job.reply)]]); }
      case "family": { const k = kids.length && (!near || r.chance(0.65)) ? r.pick(kids) : near!, g = s.age(k), F = T.family; return calm("family", "feelings", [["a", say(k === near ? F.partner : g < 4 ? F.baby : g < 16 ? F.kid : F.grown, name(k))], ["b", l(F.ask)], ["a", l(F.end)]]); }
      case "goal": { const G = T.goal; return calm("goal", "feelings", [["a", say(G.tell, goal!)], ["b", l(s.mutual(a, b) > 0.3 || t.sociability > 0.5 ? G.cheer : G.tease)], ["a", l(G.back)], ["b", l(G.end)]]); }
      case "council": { const C = T.council, v = (x: Agent) => { const k = s.drama.leanOf(x); return l(k > 0.15 ? C.pro : k < -0.15 ? C.con : C.unsure); }, u = s.drama.leanOf(a) * s.drama.leanOf(b), end = this.pair(u > 0 ? T.agree : T.open); return { key: "council", topic: "work", outcome: u > 0 ? "einigung" : "neutral", body: [["a", say(C.tell, motion!)], ["b", v(b)], ["a", v(a)], ["b", end[0]], ["a", end[1]]] }; }
      case "site": return calm("site", "weather", [["a", say(T.site.tell, site!)], ["b", l(T.site.back)], ["a", l(T.site.end)]]);
      case "want": return calm("want", "food", [["a", l(T.want.tell)], ["b", l(T.want.back)], ["a", l(T.want.end)]]);
      case "ill": { const n = name(r.pick(ill)); return calm("ill", "feelings", [["a", say(T.ill.tell, n)], ["b", l(T.ill.back)], ["a", say(T.ill.end, n)]]); }
      default: { const S = T.sky, q = s.season(); return calm("sky", "weather", [["a", l(s.stormUntil > s.T ? S.storm : s.jahr.frost ? S.frost : s.jahr.drought ? S.drought : S[q])], ["b", l(S.back)], ["a", l(S.end)]]); }
    }
  }

  // ------------------------------------------------------------ setting out to see somebody
  /** does the other one go along with it? */
  private willing(a: Agent, b: Agent, k: AimKind): boolean {
    const t = b.info.temperament, aff = b.rel[a.info.id] ?? 0;
    const p = k === "visit" || k === "family" ? 1 : k === "peace" ? 0.62 + b.info.conscience * 0.3 - t.stubbornness * 0.45 + aff * 0.2 : k === "help" ? 0.95 - t.stubbornness * 0.3 : k === "learn" ? 0.6 + t.sociability * 0.3 + aff * 0.4 : 0.55 + t.sociability * 0.45 + (b.beliefs.Fremde ?? 0) * 0.15;
    return this.r.chance(clamp(p, 0.1, 1));
  }
  private aimed(a: Agent, b: Agent, aim: Aim): Built {
    const A = T.aim[aim.kind]!, yes = this.willing(a, b, aim.kind), l = (L: string[]) => this.line(L); aim.asked = yes;
    return { key: `aim_${aim.kind}`, topic: "feelings", outcome: "neutral", body: [["a", l(A.ask)], ["b", l(yes ? A.yes : A.no ?? A.yes)], ["a", l(yes ? A.good : A.bad ?? A.good)]] };
  }

  /** who is worth the way today, and why; the strongest reason wins more often */
  private reason(a: Agent): Aim | undefined {
    const s = this.s, t = a.info.temperament, C: [AimKind, Agent, number][] = [], day = s.dayAbs(), me = a.info.id;
    for (const b of s.living()) {
      if (b === a || b.inside?.startsWith("@") || s.entw.isVisitor(b)) continue; const id = b.info.id, aff = a.rel[id] ?? 0, g = s.age(b), kid = b.info.parents.includes(me); if (g < 5 && !kid) continue;
      if (aff < -0.25 && g >= 14) C.push(["peace", b, a.info.conscience * 1.1 - t.stubbornness * 0.6 - (a.emotion === "anger" ? 0.4 : 0)]);
      if (kid && g < 14 || a.spouse === id) C.push(["family", b, 0.35 + b.needs.social * 0.4]);
      if (g < 14 || aff < -0.1) continue;
      if (b.mournUntil > s.T || b.needs.social > 0.75 && aff > 0.1 || g > 66 && aff > 0.05) C.push(["visit", b, 0.2 + t.sociability * 0.3 + a.info.conscience * 0.2 + aff * 0.4 + (b.mournUntil > s.T ? 0.3 : 0)]);
      if (a.coins > 30 && b.coins < 4 && b.info.homeId !== a.info.homeId && b.needs.hunger > 0.35) C.push(["help", b, a.info.conscience * 0.5 + (a.beliefs.Teilen ?? 0) * 0.5 + aff * 0.2]);
      if (b.info.job === a.info.job && (b.life?.skill ?? 0) > (a.life?.skill ?? 0) + 0.25) C.push(["learn", b, 0.15 + t.curiosity * 0.6 + aff * 0.2]);
      if (day - (b.life?.arrived ?? -999) < 45 && Math.abs(aff) < 0.1) C.push(["meet", b, 0.1 + t.sociability * 0.4 + t.curiosity * 0.2 + (a.beliefs.Fremde ?? 0) * 0.3]);
    }
    const L = C.filter((c) => c[2] > 0.15); if (!L.length) return undefined; const [kind, b] = this.r.weighted(L, (c) => c[2] * c[2]); return { kind, to: b.info.id, until: s.T + 240 };
  }
  private awake(b?: Agent): b is Agent { return !!b?.alive && !b.inside?.startsWith("@") && b.task?.activity !== "sleeping"; }

  /** hook in the free-time chain (after the decision model): set out to see somebody, or spend the time as mood and season suggest */
  freeTime(a: Agent): boolean {
    const s = this.s, day = s.dayAbs(), h = s.hour(), age = s.age(a); if (age < 14 || a.info.job === "child") return false;
    if (h > 8 && h < 20.5 && !(s.stormUntil > s.T) && !s.krank.quarantine && day - (this.last[a.info.id] ?? -99) >= TALK.aimEvery && this.aims.size < Math.max(2, s.living().length / TALK.atOnce) && this.r.chance(TALK.aimChance)) {
      this.last[a.info.id] = day; const aim = this.reason(a), b = aim && s.agents.get(aim.to);
      if (aim && this.awake(b) && this.walk(a, b, aim)) { this.aims.set(a.info.id, aim); return true; }
    }
    return this.choose(a);
  }
  private walk(a: Agent, b: Agent, aim: Aim): boolean {
    const s = this.s, home = b.inside ? s.bById.get(b.inside) : undefined, at = home ? home.door : { x: Math.floor(b.x), y: Math.floor(b.y) }, L = s.neighbourTiles(at, 1); if (!L.length) return false;
    const n = s.first(b), I = M.aim[aim.kind]; s.assign(a, { kind: "aim", activity: "idle", duration: 25, intentWalk: I.walk(n), intentDo: I.wait(n), dest: this.r.pick(L), onDone: (x) => { this.aims.delete(x.info.id); } }); return true;
  }
  /** [Plans] set out to see a certain person */
  send(a: Agent, b: Agent, kind: AimKind): boolean { const aim: Aim = { kind, to: b.info.id, until: this.s.T + 240 }; if (!this.awake(b) || !this.walk(a, b, aim)) return false; this.last[a.info.id] = this.s.dayAbs(); this.aims.set(a.info.id, aim); return true; }
  /** has somebody arrived where they wanted to go? */
  tick() {
    const s = this.s; for (const [id, aim] of this.aims) {
      const a = s.agents.get(id), b = s.agents.get(aim.to); if (!a?.alive || !this.awake(b) || aim.until < s.T || (a.task?.kind !== "aim" && a.convId === undefined)) { this.aims.delete(id); if (a?.alive && a.task?.kind === "aim" && a.convId === undefined) a.task.until = s.T; continue; }
      if (a.convId !== undefined || a.phase !== "do" || b.convId !== undefined) continue;
      if (b.inside) { /* only from their own home: nobody is called out of a gondola or a theatre */ if (b.inside === b.info.homeId && !b.task?.noTalk && !["working", "learning", "eating"].includes(b.task?.activity ?? "") && b.task?.kind !== "aim" && s.bById.get(b.inside)) { const d = s.bById.get(b.inside)!.door; s.assign(b, { kind: "door", activity: "idle", duration: 20, intentWalk: M.door(s.first(a)), intentDo: M.door(s.first(a)), dest: d }); } continue; }
      if (Math.hypot(a.x - b.x, a.y - b.y) <= TALK.reach) { if (!b.task || b.task.noTalk) continue; this.aims.delete(id); s.startConv(a, b, aim); }
      else if (b.phase === "do" && !this.walk(a, b, aim)) this.aims.delete(id);
    }
  }
  /** what came of it, once the two have said what there was to say */
  settle(a: Agent, b: Agent, aim: Aim) {
    const s = this.s, yes = !!aim.asked, up = (x: Agent, y: Agent, v: number) => s.setRel(x, y, (x.rel[y.info.id] ?? 0) + v), A = a.info.name, B = b.info.name, who = [a.info.id, b.info.id]; s.plaene.result(a, yes); s.remember(a, M.aim[aim.kind].mem(B, yes));
    switch (aim.kind) {
      case "peace": if (yes) { up(a, b, 0.25); up(b, a, 0.25); for (let i = 0; i < 4; i++) s.drama.onAmity(a, b); s.setEmotion(a, "joy", 0.5); s.life.addJoy(a, 0.02); s.life.addJoy(b, 0.02); s.story(`frieden:${s.pair(a, b)}`, 20, "misc", s.chronist.say("peace", M.peace(A, B)), who); } else { up(b, a, 0.04); s.setEmotion(a, "sadness", 0.4); } break;
      case "visit": up(a, b, 0.05); up(b, a, 0.12); b.needs.social = clamp(b.needs.social - 0.4); b.mood = Math.min(1, b.mood + 0.1); if (this.r.chance(0.25)) s.story(`besuch:${b.info.id}`, 40, "misc", s.chronist.say("lookedIn", M.lookedIn(A, B)), who); break;
      case "help": if (yes) s.share(a, b); else up(b, a, 0.03); break;
      case "learn": if (yes) { const l = s.life.ensure(a); l.skill = clamp(l.skill + 0.012); up(a, b, 0.08); up(b, a, 0.05); if (this.r.chance(0.2)) s.story(`gelernt:${a.info.id}`, 60, "misc", s.chronist.say("shown", M.shown(A, B)), who); } else up(a, b, -0.03); break;
      case "meet": if (yes) { up(a, b, 0.18); up(b, a, 0.22); s.life.addJoy(b, 0.02); } break;
      case "family": up(a, b, 0.05); up(b, a, 0.08); s.life.addJoy(a, 0.015); s.life.addJoy(b, 0.02); b.needs.social = clamp(b.needs.social - 0.3); break;
    }
  }

  // ------------------------------------------------------------ the rest of the day, and what the decision model is asked otherwise
  /** what is left of the evening: weighed by character, mood, season and what is on somebody's mind. Curiosity and the inn come first, as in sim.leisure. */
  choose(a: Agent): boolean {
    const s = this.s, n = a.needs, t = a.info.temperament, h = s.hour(); if (n.curiosity > 0.6 && n.hunger < 0.5 && this.r.chance(0.4 + t.curiosity * 0.5)) { s.leisure(a, "explore"); return true; }
    if (s.krank.quarantine) { s.leisure(a, this.r.chance(0.3) ? "home_out" : "home"); return true; } // no inn, no square, no visits while a fever is about
    if (h >= 17 && n.social > 0.3 && s.mayDrink(a) && this.r.chance(t.sociability * 0.8)) { s.leisure(a, "tavern"); return true; }
    const F = s.friendsOf(a, 4), sore = F.find((f) => f.mournUntil > s.T || f.mood < -0.35), low = this.low(a), cold = s.season() === "winter" || s.stormUntil > s.T, fresh = a.knows.length > 0 && s.dayAbs() - this.dayOf(a.knows[a.knows.length - 1]!) < 2, faith = a.beliefs.Glaube ?? 0;
    const O: [string, number, (string | undefined)?, Agent?][] = [["plaza", 0.25 + t.sociability * 0.3, undefined], ["home_out", cold ? 0.08 : 0.22, undefined], ["home", 0.15 + t.anxiety * 0.15 + (cold ? 0.15 : 0), cold ? M.why.cold : n.energy < 0.35 ? M.why.tired : undefined]];
    if (fresh) O.push(["plaza", 0.1 + t.sociability * 0.25, M.why.news]); if (F.length) O.push(["visit", 0.12 + t.sociability * 0.1, undefined, F[0]]); if (sore) O.push(["visit", 0.2 + a.info.conscience * 0.35, M.why.sore, sore]); if (low && F.length) O.push(["visit", 0.3, M.why.low, F[0]]);
    if (a.info.job === "elder" || faith > 0.2) O.push(["church", (a.info.job === "elder" ? 0.15 : 0) + Math.max(0, faith) * 0.12, low ? M.why.quiet : undefined]);
    const [k, , why, f] = this.r.weighted(O, (o) => o[1]); s.leisure(a, k, f?.info.id); if (why && a.task && a.task.kind !== "talk") { a.task.intentWalk = M.because(a.task.intentWalk, why); } return true;
  }
  private dayOf(id: number) { const e = this.s.entry(id); return e ? (e.year - 1) * 360 + e.day - 1 : -999; }

  /** a restless conscience: church, a friend, the inn or a quiet evening at home */
  faith(a: Agent) {
    const s = this.s, t = a.info.temperament, g = a.beliefs.Glaube ?? 0, f = s.friendsOf(a, 1)[0], O: [string, number][] = [["church", 0.5 + g * 0.45], ["home", 0.08 + (1 - t.sociability) * 0.15]];
    if (s.krank.quarantine) { s.faithChoice(a, this.r.weighted(O, (o) => Math.max(0.02, o[1]))[0]); return; }
    if (s.mayDrink(a) && s.age(a) >= 18) O.push(["tavern", Math.max(0.04, 0.12 - g * 0.5)]); if (f) O.push(["friend", 0.1 + (a.rel[f.info.id] ?? 0) * 0.35 + t.sociability * 0.1]);
    s.faithChoice(a, this.r.weighted(O, (o) => Math.max(0.02, o[1]))[0], f?.info.id);
  }
  /** when food is short: who has a full purse may help a hungry neighbour */
  sharing() {
    const s = this.s, L = s.living(); if (s.food >= L.length * 3) return; const hungry = L.filter((x) => x.needs.hunger > 0.5 && s.age(x) >= 3), rich = L.filter((x) => x.coins > 15 && s.age(x) >= 16 && x.needs.hunger < 0.6); this.r.shuffle(rich);
    for (const a of rich.slice(0, TALK.share)) { const o = hungry.filter((h) => h.info.homeId !== a.info.homeId).sort((p, q) => (a.rel[q.info.id] ?? 0) - (a.rel[p.info.id] ?? 0))[0]; if (o && this.r.chance(clamp(a.info.conscience * 0.7 + (a.beliefs.Teilen ?? 0) * 0.3 - a.numbness * 0.4 - clamp(1 - a.coins / 40) * 0.3))) s.share(a, o); }
  }
  /** a stranger arrives: the innkeeper and two others make up their minds */
  stranger(n: Agent) {
    const s = this.s; if (s.ai?.thinks) { s.ai.stranger(n); return; } const C = s.living().filter((x) => x !== n && s.age(x) >= 18), inn = C.filter((x) => x.info.job === "innkeeper"); this.r.shuffle(C);
    for (const a of [...new Set([...inn, ...C.slice(0, 2)])].slice(0, 3)) s.reactToStranger(a, n, this.r.chance(clamp(0.45 + (a.beliefs.Fremde ?? 0) * 0.35 + a.info.temperament.sociability * 0.2 - a.info.temperament.anxiety * 0.25 + (a.info.job === "innkeeper" ? 0.2 : 0), 0.05, 0.95)));
  }
  daily() { const s = this.s; if (!s.ai?.thinks) this.sharing(); for (const id of Object.keys(this.last)) if (!s.agents.get(id)?.alive) delete this.last[id]; }

  /** for the season report: what people talked about most since the last one; starts counting anew */
  talk(): { term: string; was: string; n: number; example?: string }[] {
    const out = Object.entries(this.said).sort((p, q) => q[1] - p[1]).slice(0, 6).map(([k, n]) => ({ term: M.subject[k] ?? k, was: M.said(n, this.rows[k] ?? 0), n, example: this.ex[k] || undefined }));
    this.said = {}; this.rows = {}; this.ex = {}; return out;
  }
}
