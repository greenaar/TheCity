// [Plans] Small decision trees: when something is the case, do this, then that, and depending on how it went, something else (class Plaene, sim.plaene).
//  • A tree has conditions (`when`, all must hold), a reason, and steps from a fixed list (IS, DO, WHO). A step { if, yes, no } branches.
//  • A set of trees written by hand is always there. With a language model, `ask` has it write new ones in the background, for one person or for all, a few times per
//    village day. The model only ever puts together what is on the lists: `check` refuses everything else, so no text of a model is ever run or decides anything itself.
//  • In their free time people weigh the trees that fit them (`pick`): character, purse, season, what they heard, what they did lately. The steps use what the village can do anyway.
//  • Trees that never fit, are never finished or make people unhappy are dropped (`tidy`).
import type { Agent, Sim } from "./sim.ts";
import type { PlansView } from "../shared/protocol.ts";
import type { AimKind } from "./gespraech.ts";
import { looseJson } from "./ai/llm.ts";
import { persona } from "./ai/persona.ts";
import { M } from "./text/entscheidung.ts";
import { T } from "./text/plaene.ts";
import { LANG } from "../shared/i18n.ts";
import { Rng } from "./rng.ts";

export const PLANS = { chance: 0.1, /** after news that touches somebody */ moved: 0.4, rest: 2, atOnce: 14, keep: 24, hours: [9, 13, 18], /** real ms between two questions */ pause: 90_000, unused: 25, tries: 6, finish: 0.3, harm: -0.08, last: 1440, steps: 4, nodes: 12 };
type Ask = (s: Sim, a: Agent) => boolean;
const t = (k: "sociability" | "curiosity" | "stubbornness" | "anxiety", v: number): Ask => (_s, a) => a.info.temperament[k] > v;
/** what a tree may ask about, and how it is described to the model */
export const IS: Record<string, [string, Ask]> = {
  sad: ["the person is sad or low", (_s, a) => a.mood < -0.25], happy: ["the person is in a good mood", (_s, a) => a.mood > 0.3], angry: ["the person is angry", (_s, a) => a.emotion === "anger" && a.intensity > 0.3], lonely: ["the person misses company", (_s, a) => a.needs.social > 0.6], mourning: ["the person mourns somebody", (s, a) => a.mournUntil > s.T],
  curious: ["the person is curious by nature", t("curiosity", 0.6)], sociable: ["the person likes company", t("sociability", 0.6)], anxious: ["the person worries easily", t("anxiety", 0.6)], kind: ["the person has a strong conscience", (_s, a) => a.info.conscience > 0.6], pious: ["the person is religious", (_s, a) => (a.beliefs.Glaube ?? 0) > 0.3],
  rich: ["the person has plenty of money", (_s, a) => a.coins > 40], poor: ["the person has almost no money", (_s, a) => a.coins < 5], old: ["the person is over 60", (s, a) => s.age(a) > 60], young: ["the person is under 25", (s, a) => s.age(a) < 25],
  morning: ["it is before noon", (s) => s.hour() < 12], afternoon: ["it is between noon and five", (s) => s.hour() >= 12 && s.hour() < 17], evening: ["it is after five", (s) => s.hour() >= 17], sunday: ["it is Sunday", (s) => s.isSunday()],
  spring: ["it is spring", (s) => s.season() === "spring"], summer: ["it is summer", (s) => s.season() === "summer"], autumn: ["it is autumn", (s) => s.season() === "autumn"], winter: ["it is winter", (s) => s.season() === "winter"], bad_harvest: ["food is rationed", (s) => s.land.ration > 0],
  knows_sick: ["somebody the person knows is ill", (s, a) => !!WHO.sick![1](s, a)], knows_sad: ["somebody the person knows is sad", (s, a) => !!WHO.sad![1](s, a)], knows_poor: ["somebody the person knows has nothing left", (s, a) => !!WHO.poor![1](s, a)], has_rival: ["the person is at odds with somebody", (s, a) => !!WHO.rival![1](s, a)], has_newcomer: ["somebody new has moved to the village", (s, a) => !!WHO.newcomer![1](s, a)], has_family: ["the person has family in the village", (s, a) => !!WHO.family![1](s, a)],
  heard_quarrel: ["the person heard of a quarrel in the last days", (s, a) => !!heard(s, a, "conflict")], heard_birth: ["the person heard of a birth in the last days", (s, a) => !!heard(s, a, "birth")], heard_death: ["the person heard of a death in the last days", (s, a) => !!heard(s, a, "death")], heard_discovery: ["the person heard of a discovery in the last days", (s, a) => !!heard(s, a, "discovery")],
  went_well: ["(only inside a plan) the last visit went well", (s, a) => s.plaene.active.get(a.info.id)?.yes === true],
};
/** news of the last four days that somebody has heard and is not part of */
function heard(s: Sim, a: Agent, kind: string) { const now = s.dayAbs(); for (let i = a.knows.length - 1, n = 0; i >= 0 && n < 14; i--, n++) { const e = s.entry(a.knows[i]!); if (e && e.kind === kind && now - ((e.year - 1) * 360 + e.day - 1) <= 4 && e.agentIds.length && !e.agentIds.includes(a.info.id)) return e; } return undefined; }
const free = (s: Sim, a: Agent, b?: Agent): b is Agent => !!b?.alive && b !== a && !b.inside?.startsWith("@") && b.task?.activity !== "sleeping" && !s.entw.isVisitor(b);
/** the person somebody knows for whom `f` is largest (above 0) */
const known = (f: (b: Agent, rel: number, s: Sim) => number) => (s: Sim, a: Agent): Agent | undefined => { let best: Agent | undefined, v = 0; for (const [id, rel] of Object.entries(a.rel)) { const b = s.agents.get(id); if (!free(s, a, b)) continue; const x = f(b, rel, s); if (x > v) { v = x; best = b; } } return best; };
const inNews = (s: Sim, a: Agent) => { for (const k of ["conflict", "birth", "death", "discovery"]) { const b = heard(s, a, k)?.agentIds.map((id) => s.agents.get(id)).find((x) => free(s, a, x) && s.age(x) >= 14); if (b) return b; } return undefined; };
export const WHO: Record<string, [string, (s: Sim, a: Agent) => Agent | undefined]> = {
  friend: ["a good friend", known((b, r, s) => (s.age(b) >= 14 ? r - 0.1 : 0))], family: ["a member of the family", (s, a) => [a.spouse, ...a.info.parents, ...s.living().filter((b) => b.info.parents.includes(a.info.id)).map((b) => b.info.id)].map((id) => s.agents.get(id ?? "")).filter((b) => free(s, a, b)).sort((p, q) => q!.needs.social - p!.needs.social)[0]],
  sick: ["somebody who is ill", known((b, r, s) => (s.krank.of(b) && r > -0.1 ? 1 + r : 0))], sad: ["somebody who is sad", known((b, r, s) => (s.age(b) >= 14 && r > -0.1 && b.mood < -0.25 ? r + 0.2 - b.mood : 0))], poor: ["somebody who has nothing left", known((b, r, s) => (s.age(b) >= 14 && r > -0.1 && b.coins < 4 ? 1 + r : 0))],
  rival: ["the person one is at odds with", known((b, r, s) => (s.age(b) >= 14 && r < -0.25 ? -r : 0))], newcomer: ["somebody who moved here lately", (s, a) => s.living().find((b) => free(s, a, b) && s.age(b) >= 14 && s.dayAbs() - (b.life?.arrived ?? -999) < 45 && Math.abs(a.rel[b.info.id] ?? 0) < 0.3)],
  master: ["somebody better at the same trade", (s, a) => s.living().find((b) => free(s, a, b) && b.info.job === a.info.job && (b.life?.skill ?? 0) > (a.life?.skill ?? 0) + 0.2)], in_news: ["the person the news was about", inNews],
};
/** what a step can be: described for the model; `aim` needs a person */
export const DO: Record<string, { text: string; aim?: AimKind; at?: string; pick?: "berry" | "herb" | "rod" }> = {
  visit: { text: "look in on a person and keep them company", aim: "visit" }, help: { text: "take food or money to a person", aim: "help" }, peace: { text: "make peace with a person", aim: "peace" }, meet: { text: "introduce oneself to a person", aim: "meet" }, learn: { text: "learn something from a person", aim: "learn" }, family_time: { text: "spend time with a person of the family", aim: "family" },
  berries: { text: "pick berries (spring and summer)", pick: "berry" }, herbs: { text: "gather healing herbs (spring and summer)", pick: "herb" }, rods: { text: "cut willow rods (spring and summer)", pick: "rod" },
  chapel: { text: "go to the chapel", at: "church" }, tavern: { text: "go to the tavern (costs money)", at: "tavern" }, square: { text: "stand on the village square and listen", at: "plaza" }, walk: { text: "go for a long walk outside the village", at: "explore" }, doorstep: { text: "sit in front of the house", at: "home_out" }, home: { text: "stay at home and rest", at: "home" },
};
export type Step = { do: string; who?: string } | { if: string; yes: Step[]; no: Step[] };
export interface Tree { id: string; when: string[]; why: string; plan: Step[]; /** only for this person */ for?: string; /** written by the model on this day */ day?: number; n: number; done: number; mood: number; last: number }
interface Run { id: string; rest: Step[]; until: number; mood: number; did: number; yes?: boolean; why: string }
export interface PlansSave { v: 1; own: Tree[]; stats: [string, number, number, number, number][]; run: [string, Run][]; rest: [string, number][]; all: { written: number; refused: number; dropped: number; done: number }; no: number }

const S = (d: string, who?: string): Step => (who ? { do: d, who } : { do: d }), ok = (yes: Step[], no: Step[]): Step => ({ if: "went_well", yes, no });
const HAND: [string, string[], Step[]][] = [
  ["berries_sick", ["knows_sick", "kind"], [S("berries"), S("visit", "sick"), S("square")]], ["herbs_healer", ["knows_sick", "curious"], [S("herbs"), S("visit", "sick")]], ["quarrel_heard", ["heard_quarrel", "sociable"], [S("visit", "in_news"), { if: "evening", yes: [S("tavern")], no: [S("square")] }]],
  ["amends", ["has_rival", "kind"], [S("chapel"), S("peace", "rival"), ok([S("tavern")], [S("walk")])]], ["newcomer", ["has_newcomer", "sociable"], [S("meet", "newcomer"), ok([S("square"), S("visit", "newcomer")], [S("doorstep")])]], ["birth_heard", ["heard_birth", "sociable"], [{ if: "rich", yes: [S("help", "in_news")], no: [S("visit", "in_news")] }, S("square")]],
  ["loss_heard", ["heard_death", "kind"], [S("chapel"), S("visit", "sad")]], ["gloom", ["sad"], [S("walk"), S("visit", "friend"), ok([S("doorstep")], [S("home")])]], ["payday", ["rich", "knows_poor", "kind"], [S("help", "poor"), ok([S("tavern")], [S("chapel")])]], ["hungry_year", ["bad_harvest", "kind"], [S("berries"), S("help", "poor")]],
  ["old_friends", ["old", "afternoon"], [S("visit", "friend"), S("doorstep")]], ["spring_walk", ["spring", "curious"], [S("walk"), S("berries"), S("visit", "friend")]], ["sunday_family", ["sunday", "has_family"], [S("chapel"), S("family_time", "family"), S("walk")]], ["master", ["curious", "young"], [S("learn", "master"), ok([S("doorstep")], [S("tavern")])]],
  ["pious_rest", ["pious", "anxious"], [S("chapel"), S("walk"), S("home")]], ["idea_round", ["heard_discovery", "curious"], [S("visit", "in_news"), S("square")]],
];
const CLASH = [["morning", "afternoon", "evening"], ["spring", "summer", "autumn", "winter"], ["rich", "poor"], ["sad", "happy"], ["old", "young"]], own = (o: object, k: unknown): k is string => typeof k === "string" && Object.hasOwn(o, k);

/** turns whatever a model wrote into a tree, or says why not */
export function check(x: any): Pick<Tree, "when" | "why" | "plan"> | string {
  if (!x || typeof x !== "object") return "no object"; let nodes = 0, bad = "";
  const why = typeof x.why === "string" ? x.why.replace(/\s+/g, " ").trim().replace(/[.!]+$/, "") : ""; if (why.length < 8 || why.length > 90 || /[<>{}[\]|\\`]|https?:/.test(why)) return "why";
  if (!Array.isArray(x.when)) return "when"; const when = [...new Set(x.when)] as string[]; if (!when.length || when.length > 4 || when.some((w) => !own(IS, w) || w === "went_well")) return "when"; if (CLASH.some((c) => when.filter((w) => c.includes(w)).length > 1)) return "contradiction";
  const walk = (L: any, depth: number, seen = false): Step[] => { if (!Array.isArray(L) || depth > 3) { bad ||= "plan"; return []; } return L.map((q): Step => {
    if (++nodes > PLANS.nodes) bad ||= "too long"; if (q && own(IS, q.if)) { if (when.includes(q.if)) bad ||= "a branch that is decided already"; if (q.if === "went_well" && !seen) bad ||= "no visit before went_well"; return { if: q.if, yes: walk(q.yes ?? [], depth + 1, seen), no: walk(q.no ?? [], depth + 1, seen) }; }
    if (!q || !own(DO, q.do)) { bad ||= "step"; return { do: "home" }; } if (!DO[q.do]!.aim) return { do: q.do }; if (!own(WHO, q.who)) bad ||= "who"; seen = true; return { do: q.do, who: q.who }; }); };
  const plan = walk(x.plan, 0); if (bad) return bad; const paths = ways(plan); if (paths.some((p) => p.length > PLANS.steps)) return "too long"; if (!paths.every((p) => p.length) || Math.max(...paths.map((p) => p.length)) < 2) return "too short";
  if (paths.some((p) => p.some((d, i) => i && d === p[i - 1]))) return "twice the same"; return { when, why, plan };
}
/** every way through a plan, as the steps one after the other */
function ways(L: Step[]): string[][] { let P: string[][] = [[]]; for (const q of L) { const N = "if" in q ? [...ways(q.yes), ...ways(q.no)] : [[`${q.do}:${q.who ?? ""}`]]; P = P.flatMap((p) => N.map((n) => [...p, ...n])).slice(0, 64); } return P; }
const shape = (q: Pick<Tree, "when" | "plan">) => JSON.stringify([[...q.when].sort(), q.plan]);

export class Plaene {
  trees: Tree[] = HAND.map(([id, when, plan]) => ({ id, when, plan, why: T.why[id]!, n: 0, done: 0, mood: 0, last: -1 })); active = new Map<string, Run>(); all = { written: 0, refused: 0, dropped: 0, done: 0 };
  private rest = new Map<string, number>(); private r = new Rng(1); private no = 0; private slot = -1; private busy = false; private next = 0; private wait = PLANS.pause;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 577 + 23 + Math.floor(this.s.T)); }
  save(): PlansSave { return { v: 1, own: this.trees.filter((q) => q.day !== undefined), stats: this.trees.filter((q) => q.day === undefined && q.n).map((q) => [q.id, q.n, q.done, Math.round(q.mood * 100) / 100, q.last]), run: [...this.active], rest: [...this.rest], all: this.all, no: this.no }; }
  load(d?: PlansSave) {
    this.trees = this.trees.filter((q) => q.day === undefined); for (const q of this.trees) { const e = d?.stats.find((x) => x[0] === q.id); [q.n, q.done, q.mood, q.last] = e ? [e[1], e[2], e[3], e[4]] : [0, 0, 0, -1]; }
    for (const q of d?.own ?? []) { const c = check(q); if (typeof c !== "string") this.trees.push({ ...q, ...c }); } // a save is checked as well
    this.active = new Map(d?.run ?? []); this.rest = new Map(d?.rest ?? []); this.all = d?.all ?? { written: 0, refused: 0, dropped: 0, done: 0 }; this.no = d?.no ?? 0; this.reseed();
  }

  // ------------------------------------------------------------ choosing
  private fits(q: Tree, a: Agent) { return (!q.for || q.for === a.info.id) && q.when.every((w) => IS[w]![1](this.s, a)); }
  /** can this be done at all right now? */
  private open(p: Step, a: Agent): boolean {
    const s = this.s; if ("if" in p) return true; const d = DO[p.do]!; if (d.aim) return !!WHO[p.who!]?.[1](s, a) && !s.krank.quarantine; if (d.pick) return s.strauch.ready(d.pick); if (d.at === "tavern") return s.mayDrink(a) && s.hour() >= 11; return d.at !== "explore" || s.hour() < 19;
  }
  /** how much a plan suits somebody: the more it asks for, the more it is meant for this moment; then character, and what is new to them */
  weight(q: Tree, a: Agent): number {
    const m = a.info.temperament; let w = 0.6 + q.when.length * 0.4 + (q.for ? 0.8 : 0);
    for (const p of q.plan) if (!("if" in p)) { const d = DO[p.do]!; w *= d.aim === "help" ? 0.6 + a.info.conscience * 0.8 : d.aim ? 0.6 + m.sociability * 0.8 : d.at === "church" ? 0.7 + Math.max(0, a.beliefs.Glaube ?? 0) * 0.8 : d.at === "explore" || d.pick ? 0.7 + m.curiosity * 0.6 : d.at === "home" ? 0.7 + m.anxiety * 0.6 : 1; }
    if (q.n >= 3) w *= 0.5 + q.done / q.n + Math.max(-0.3, Math.min(0.3, (q.mood / q.n) * 2)); return w / (1 + Math.max(0, 6 - (this.s.dayAbs() - q.last)) * 0.15);
  }
  private pick(a: Agent): Tree | undefined { const L = this.trees.filter((q) => this.fits(q, a) && this.open(q.plan[0]!, a)); return L.length ? this.r.weighted(L, (q) => this.weight(q, a)) : undefined; }

  /** first in the free-time chain: go on with a plan, or begin one */
  freeTime(a: Agent): boolean {
    const s = this.s, id = a.info.id, h = s.hour(); if (a.workId && s.workHours(a).inWork) return false; /* an hour off is not half a day off: plans wait for the evening */ if (this.active.has(id)) return this.go(a);
    if (s.age(a) < 14 || a.info.job === "child" || h < 7 || h > 19.5 || s.stormUntil > s.T || s.krank.of(a) || s.entw.isVisitor(a) || s.dayAbs() - (this.rest.get(id) ?? -99) < PLANS.rest || this.active.size >= Math.max(2, s.living().length / PLANS.atOnce)) return false;
    const x = this.r.next(); if (x > PLANS.moved || x > PLANS.chance && !inNews(s, a)) return false; const q = this.pick(a); return !!q && this.begin(a, q);
  }
  begin(a: Agent, q: Tree): boolean { const s = this.s; q.n++; q.last = s.dayAbs(); this.rest.set(a.info.id, s.dayAbs()); this.active.set(a.info.id, { id: q.id, rest: structuredClone(q.plan), until: s.T + PLANS.last, mood: a.mood, did: 0, why: q.why }); return this.go(a); }

  // ------------------------------------------------------------ doing
  private go(a: Agent): boolean {
    const s = this.s, id = a.info.id, R = this.active.get(id)!; if (s.T > R.until) { this.end(a, R.did > 1); return false; }
    for (let p = R.rest.shift(), n = 0; p && n < 20; p = R.rest.shift(), n++) {
      if ("if" in p) { R.rest.unshift(...(IS[p.if]![1](s, a) ? p.yes : p.no)); continue; } if (!this.open(p, a)) continue;
      if (this.act(a, p)) { R.did++; if (a.task) { a.task.intentWalk = M.because(a.task.intentWalk, R.why); if (!DO[p.do]!.aim) a.task.intentDo = M.because(a.task.intentDo, R.why); } return true; }
    }
    this.end(a, R.did > 1); return false;
  }
  private act(a: Agent, p: { do: string; who?: string }): boolean {
    const s = this.s, d = DO[p.do]!; if (d.pick) return s.strauch.freeTime(a, d.pick); if (d.aim) { const b = WHO[p.who!]![1](s, a), R = this.active.get(a.info.id)!; R.yes = undefined; return !!b && s.gespraech.send(a, b, d.aim); }
    const before = a.task; s.leisure(a, d.at); return !!a.task && a.task !== before;
  }
  /** how a visit went (gespraech.ts) */
  result(a: Agent, yes: boolean) { const R = this.active.get(a.info.id); if (R) R.yes = yes; }
  private end(a: Agent, done: boolean) {
    const s = this.s, R = this.active.get(a.info.id)!, q = this.trees.find((x) => x.id === R.id); this.active.delete(a.info.id); if (!done) { if (R.did) s.remember(a, T.gaveUp(R.why)); if (q) q.mood += a.mood - R.mood; return; }
    this.all.done++; s.remember(a, this.r.pick(T.mem(R.why))); s.life.addJoy(a, 0.01); if (!q) return; q.done++; q.mood += a.mood - R.mood;
    if (q.day !== undefined && q.done === 2) s.story(`gewohnheit:${q.id}`, 9999, "misc", s.chronist.say("habit", T.habit(a.info.name, R.why)), [a.info.id]);
  }

  // ------------------------------------------------------------ writing and dropping
  tick() { const s = this.s, h = Math.floor(s.hour()); if (h === this.slot) return; this.slot = h; if (PLANS.hours.includes(h)) this.ask(); }
  daily() { for (const id of this.active.keys()) if (!this.s.agents.get(id)?.alive) this.active.delete(id); for (const [id, d] of this.rest) if (this.s.dayAbs() - d > 10) this.rest.delete(id); this.tidy(); }
  tidy() {
    const s = this.s, day = s.dayAbs(), O = this.trees.filter((q) => q.day !== undefined), out = new Set(O.filter((q) => (q.for && !s.agents.get(q.for)?.alive) || day - Math.max(q.day!, q.last) > PLANS.unused || (q.n >= PLANS.tries && (q.done / q.n < PLANS.finish || q.mood / q.n < PLANS.harm))));
    const L = O.filter((q) => !out.has(q)); if (L.length > PLANS.keep) for (const q of L.sort((p, o) => p.done - o.done || p.day! - o.day!).slice(0, L.length - PLANS.keep)) out.add(q);
    if (out.size) { this.trees = this.trees.filter((q) => !out.has(q)); this.all.dropped += out.size; }
  }
  /** takes what a model wrote: a tree, or the reason why not */
  take(txt: string, who?: Agent): Tree | string {
    const c = check(looseJson(txt)); if (typeof c === "string") { this.all.refused++; return c; } if (this.trees.some((q) => (shape(q) === shape(c) || q.why.toLowerCase() === c.why.toLowerCase()) && (!q.for || q.for === who?.info.id))) { this.all.refused++; return "known already"; }
    const q: Tree = { id: `t${++this.no}`, ...c, for: who?.info.id, day: this.s.dayAbs(), n: 0, done: 0, mood: 0, last: -1 }; this.trees.push(q); this.all.written++; this.tidy(); return q;
  }
  /** what the model is told */
  prompt(a?: Agent): [string, string] {
    const s = this.s, some = (o: object, n: number, not: string[] = []) => this.r.shuffle(Object.keys(o).filter((k) => !not.includes(k))).slice(0, n).join(", "), list = (o: Record<string, [string, unknown]>) => Object.entries(o).map(([k, v]) => `${k}: ${v[0]}`).join("\n"), lang = { en: "English", de: "German", pl: "Polish" }[LANG];
    return [`You design small decision trees for the people of a simulated village. Use only the words from the lists. Answer with one JSON object and nothing else:
{"when":["condition","condition"],"why":"reason in ${lang}","plan":[{"do":"action","who":"person"},{"if":"condition","yes":[{"do":"action"}],"no":[{"do":"action"}]}]}
"when": 1 to 4 conditions that must all hold. "plan": 2 to 4 actions one after the other, with at most two branches. The condition of a branch must not be one of "when"; went_well only after an action with a person. "who" only for visit, help, peace, meet, learn, family_time.
"why": 4 to 12 words in ${lang}, a reason the person would give, without a name and without a full stop.
CONDITIONS
${list(IS)}
ACTIONS
${Object.entries(DO).map(([k, v]) => `${k}: ${v.text}`).join("\n")}
PERSONS
${list(WHO)}`, `${a ? `Write a plan that only this person would come up with:\n${persona(s, a, [], true)}` : `Write a plan that would do the people of this village good. It is ${s.season()}.\nLately:\n${s.chronicle.slice(-6).map((e) => `- ${e.text}`).join("\n")}`}\nStart from one of these conditions: ${some(IS, 3, ["went_well", "spring", "summer", "autumn", "winter"])}. Use at least one of these actions: ${some(DO, 3)}.\nThese reasons exist already, find another idea:\n${this.r.shuffle(this.trees.slice()).slice(0, 8).map((q) => `- ${q.why}`).join("\n")}`];
  }
  /** asks the writing model for one more tree; never waits for it */
  ask() {
    const s = this.s, llm = s.ai?.llm, now = Date.now(); if (!llm || this.busy || now < this.next) return; const L = s.living().filter((a) => s.age(a) >= 16 && !s.entw.isVisitor(a)), a = L.length && this.r.chance(0.5) ? this.r.pick(L) : undefined, [sys, user] = this.prompt(a);
    this.busy = true; this.next = now + this.wait; void llm.chat(sys, user, 320, 30000, 0.9).then((txt) => { this.wait = PLANS.pause; if (!a || a.alive) this.take(txt, a && s.agents.get(a.info.id)); }, () => { this.wait = Math.min(this.wait * 2, 1_800_000); this.next = Date.now() + this.wait; }).finally(() => { this.busy = false; });
  }

  view(): PlansView | undefined { const O = this.trees.filter((q) => q.day !== undefined); if (!this.all.done && !this.active.size && !O.length) return undefined; const b = this.trees.filter((q) => q.done).sort((p, q) => q.done - p.done)[0]; return { n: this.trees.length, own: O.length, done: this.all.done, now: [...this.active].slice(0, 3).map(([id, R]) => [this.s.firstById(id), R.why]), on: this.active.size, best: b && [b.why, b.done], fresh: O.at(-1)?.why }; }
}
