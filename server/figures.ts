// TheCity — special figures: four villagers who arrive one after another as newcomers and stir the
// village up – each with a distinct trade, an extreme but fitting temperament and their own "ideas"
// (actions decided by Jeff, rules as fallback):
//   chaot        Veit Haberkorn, juggler & tinker – rumours, drinking bouts, races, pranks, children,
//                nonsense (sometimes a real discovery), provocative motions, matchmaking, sudden generosity.
//                The village splits into fans and foes; a banishment vote is possible.
//   philosoph    Severin Hagedorn – uncomfortable questions; listeners' beliefs become more mobile
//                (lower effective stubbornness for a few days), consciences get shaken, clashes with the
//                priest, speaks in council, writes letters to the editor of the village gazette.
//   mathematiker Konrad Eichler, master of reckoning – counts and measures; makes "experiment before witnesses"
//                more reliable, debunks superstition with numbers, forecasts from the real sim state (food,
//                treasury, tax) and files motions that really help when the council follows him; aloof.
//   esoteriker   Selma Wendrich, stargazer & herbwife – pendulum, stars, moon rituals; invents NEW
//                superstitions at runtime (registered into knowledge.ts, saved with the world), sells
//                amulets, competes with church and master of reckoning; allies: keepers, the anxious, the unhappy.
//
// Hooks (all marked "[Figures]"): sim.ts decide()/hear()/step()/daily()/god()/detail()/save()/load(),
// drama.ts (ext council motions + councilSpeech), knowledge.ts (experimentOdds), newspaper.ts (leserbrief),
// ai/persona.ts (personaLine). More figures can be added via FIG_DATA + an action table entry.
// All wording lives in text/figures.ts.
import { MINUTES_PER_DAY, type Activity, type AgentDetail, type Building, type GodEvent, type Job, type Temperament, type ZeitungIssue } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import { clamp, r2 } from "./rng.ts";
import { HYP, HYPS, convinced, prereqsMet, type Hyp, type Idea } from "./knowledge.ts"; // [Development] prereqsMet
import type { Question } from "./drama.ts";
import { persona } from "./ai/persona.ts";
import { LOCALE, LANG } from "../shared/i18n.ts";
import { jobLabel } from "./speech.ts";
import { T } from "./text/figures.ts";
import { T as ST } from "./text/sim.ts";

type Task = Parameters<Sim["assign"]>[1];
interface Pt { x: number; y: number }
const DAY = MINUTES_PER_DAY;
const BELIEFS = ["Glaube", "Teilen", "Fremde", "Neues", "Obrigkeit"] as const;
const TOPIC_BELIEF: Record<string, string> = { faith: "Glaube", food: "Teilen", stranger: "Fremde", discovery: "Neues", work: "Obrigkeit" };

export type FigKind = "chaot" | "philosoph" | "mathematiker" | "esoteriker"
  | "engel" | "daemon"; // [Angel/Demon] Raffael & Bartimäus: behaviour lives in server/seelen.ts
export const FIG_GODS: GodEvent[] = ["fig_chaot", "fig_philosoph", "fig_mathematiker", "fig_esoteriker", "fig_engel", "fig_daemon" /* [Angel/Demon] */];
/** [Angel/Demon] figures whose ideas / everyday role / leaving and returning are handled by server/seelen.ts */
const SEELEN_KINDS: FigKind[] = ["engel", "daemon"];

interface FigDef {
  kind: FigKind; job: Job; first: string; surname: string; sex: "f" | "m"; age: number;
  temperament: Temperament; conscience: number; beliefs: Record<string, number>;
  /** badge text in the agent panel */
  title: string;
  /** short character line in the agent panel */
  wesen: string;
  /** persona text for Jeff / Nemotron */
  persona: string;
  look: { shirt: string; pants: string; hat: string };
  coins: number;
  /** chronicle text on arrival (name → text) */
  arrival: (n: string) => string;
  /** days between two ideas */
  every: [number, number];
  /** hours of the day an idea may come up */
  hours: [number, number];
}

type FigData = Omit<FigDef, "title" | "wesen" | "persona" | "arrival">;
const FIG_DATA: Record<FigKind, FigData> = {
  chaot: {
    kind: "chaot", job: "juggler", first: "Veit", surname: "Haberkorn", sex: "m", age: 31,
    temperament: { curiosity: 0.95, anxiety: 0.05, sociability: 0.96, stubbornness: 0.3 }, conscience: 0.5,
    beliefs: { Glaube: -0.3, Teilen: 0.55, Fremde: 0.9, Neues: 0.95, Obrigkeit: -0.9 },
    look: { shirt: "#c8402a", pants: "#2f7a3a", hat: "#e0b020" }, coins: 10,
    every: [2, 4], hours: [10, 20],
  },
  philosoph: {
    kind: "philosoph", job: "philosopher", first: "Severin", surname: "Hagedorn", sex: "m", age: 52,
    temperament: { curiosity: 0.95, anxiety: 0.3, sociability: 0.62, stubbornness: 0.72 }, conscience: 0.85,
    beliefs: { Glaube: -0.15, Teilen: 0.45, Fremde: 0.5, Neues: 0.65, Obrigkeit: -0.65 },
    look: { shirt: "#5a5a66", pants: "#3a3026", hat: "#3a3a40" }, coins: 18,
    every: [3, 5], hours: [11, 20],
  },
  mathematiker: {
    kind: "mathematiker", job: "mathematician", first: "Konrad", surname: "Eichler", sex: "m", age: 44,
    temperament: { curiosity: 0.85, anxiety: 0.12, sociability: 0.15, stubbornness: 0.82 }, conscience: 0.62,
    beliefs: { Glaube: -0.45, Teilen: 0.1, Fremde: 0.2, Neues: 0.9, Obrigkeit: 0.25 },
    look: { shirt: "#2e3e5e", pants: "#2f3540", hat: "#1a1a22" }, coins: 45,
    every: [4, 6], hours: [9, 17],
  },
  esoteriker: {
    kind: "esoteriker", job: "mystic", first: "Selma", surname: "Wendrich", sex: "f", age: 38,
    temperament: { curiosity: 0.7, anxiety: 0.55, sociability: 0.88, stubbornness: 0.6 }, conscience: 0.45,
    beliefs: { Glaube: 0.35, Teilen: 0.2, Fremde: 0.6, Neues: -0.25, Obrigkeit: -0.35 },
    look: { shirt: "#5a2a6a", pants: "#3b2a4a", hat: "#2a1a4a" }, coins: 22,
    every: [3, 5], hours: [10, 21],
  },
  // [Angel/Demon] original figures; the villagers only see a quiet pilgrim and a charming peddler
  engel: {
    kind: "engel", job: "pilgrim", first: "Raffael", surname: "", sex: "m", age: 56,
    temperament: { curiosity: 0.55, anxiety: 0.1, sociability: 0.6, stubbornness: 0.35 }, conscience: 0.98,
    beliefs: { Glaube: 0.5, Teilen: 0.6, Fremde: 0.5, Neues: 0.1, Obrigkeit: 0 },
    look: { shirt: "#e6e0d2", pants: "#d8d0be", hat: "" }, coins: 2,
    every: [1, 3], hours: [8, 19],
  },
  daemon: {
    kind: "daemon", job: "peddler", first: "Bartimäus", surname: "", sex: "m", age: 55,
    temperament: { curiosity: 0.8, anxiety: 0.05, sociability: 0.95, stubbornness: 0.55 }, conscience: 0.05,
    beliefs: { Glaube: -0.3, Teilen: -0.4, Fremde: 0.4, Neues: 0.35, Obrigkeit: -0.2 },
    look: { shirt: "#5a1a1e", pants: "#16121a", hat: "#1a1418" }, coins: 60,
    every: [1, 3], hours: [10, 20],
  },
};
export const FIG_DEFS = Object.fromEntries((Object.keys(FIG_DATA) as FigKind[]).map((k) => [k, { ...FIG_DATA[k], ...T.defs[k] }])) as Record<FigKind, FigDef>;
const KINDS = Object.keys(FIG_DEFS) as FigKind[];

// ---------------------------------------------------------------- invented superstitions (stargazer)
type EsoHyp = Omit<Hyp, "id"> & { key: string };
const ESO_DATA: { key: string; truth: boolean; effect?: Hyp["effect"]; where: Hyp["where"]; coins?: number }[] = [
  { key: "mondkraut", truth: false, where: ["home"], coins: 0.5 },
  { key: "pendelwasser", truth: false, where: ["well"] },
  { key: "widdersaat", truth: false, where: ["field"] },
  { key: "bernstein", truth: false, where: ["home"], coins: 1 },
  { key: "mondbad", truth: false, where: ["river"] },
  { key: "rabenfeder", truth: false, where: ["home"] },
  { key: "morgentau", truth: false, where: ["meadow"] },
  { key: "kupferring", truth: false, where: ["home"], coins: 1 },
  { key: "eschenzweig", truth: false, where: ["forest", "meadow"] },
  { key: "sternschnuppe", truth: false, where: ["hills"] },
  // true-ish herbal lore (rare): real effects once people are convinced
  { key: "johanniskraut", truth: true, effect: "health", where: ["meadow"] },
  { key: "weidenrinde", truth: true, effect: "health", where: ["river"] },
  { key: "kamille", truth: true, effect: "health", where: ["meadow"] },
];
const ESO_HYPS: EsoHyp[] = ESO_DATA.map((d) => {
  const t = T.eso[d.key]!;
  return {
    key: d.key, truth: d.truth, ...(d.effect ? { effect: d.effect } : {}), where: d.where,
    text: t.text, short: t.short, clause: t.clause, anlass: t.anlass, test: t.test,
    ...(t.intent ? { practice: { intent: t.intent, ...(d.coins ? { coins: d.coins } : {}) } } : {}),
  };
});

// ---------------------------------------------------------------- persistence
interface FigState {
  id?: string;
  /** dayAbs of the planned arrival */
  due: number;
  arrived?: number;
  gone?: number; goneWhy?: string;
  /** a council question about letting the figure in is pending (strangers banned) */
  waiting?: boolean;
  nextIdea: number;
  /** absolute minute of today's idea (0 = none planned) */
  ideaAt: number;
  stats: Record<string, number>;
}
interface Letter { by: FigKind; head: string; text: string; day: number }
interface Forecast { day: number; kind: string; daysLeft: number; followed?: boolean; checked?: boolean }
export interface FiguresSave {
  figs: Record<string, FigState>;
  hyps: Hyp[];
  expo: Record<string, number>;
  drift: Record<string, number>;
  loose: Record<string, number>;
  amulet: Record<string, number>;
  food: number[];
  forecasts: Forecast[];
  letters: Letter[];
  lastLetterBy?: FigKind;
  narrenfest?: number;
  gewissensfreiheit?: boolean;
  lastBanishVote: number;
  counters: Record<string, number>;
  invented: number;
}

export class Figures {
  figs: Record<string, FigState> = {};
  hyps: Hyp[] = [];
  /** time spent with the juggler (decays daily) → small temperament/belief drift */
  expo: Record<string, number> = {};
  drift: Record<string, number> = {};
  /** beliefs loosened by the philosopher until (abs minute) */
  loose: Record<string, number> = {};
  amulet: Record<string, number> = {};
  foodHist: number[] = [];
  forecasts: Forecast[] = [];
  letters: Letter[] = [];
  lastLetterBy?: FigKind;
  narrenfest?: number;
  gewissensfreiheit = false;
  lastBanishVote = -999;
  counters: Record<string, number> = {};
  invented = 0;
  /** notable actions for tests / the report (not persisted) */
  log: string[] = [];
  private byId = new Map<string, FigKind>();
  private nextCheck = 0;
  private busy = new Set<FigKind>();
  private lecturedAt = -999;
  private letterAI?: { by: FigKind; head: string; text: string; day: number };

  constructor(private s: Sim) { this.registerMotions(); }

  // ================================================================== helpers
  private get r() { return this.s.rng; }
  private day() { return this.s.dayAbs(); }
  private cnt(k: string, n = 1) { this.counters[k] = (this.counters[k] ?? 0) + n; }
  private fstat(k: FigKind, what: string) { const f = this.figs[k]; if (f) f.stats[what] = (f.stats[what] ?? 0) + 1; }
  private note(k: FigKind, text: string) { const t = this.s.time(); this.log.push(`J${t.year}T${t.day} [${k}] ${text}`); if (this.log.length > 400) this.log.shift(); }
  private ag(id?: string) { const a = id ? this.s.agents.get(id) : undefined; return a?.alive ? a : undefined; }
  fig(k: FigKind) { return this.ag(this.figs[k]?.id); }
  kindOf(a: Agent): FigKind | undefined { return this.byId.get(a.info.id); }
  private name(a: Agent) { return a.info.name; }
  private first(a: Agent) { return this.s.first(a); }
  private adults(min = 16) { return this.s.living().filter((a) => this.s.age(a) >= min && a.info.job !== "child"); }
  private awake(a: Agent) { return a.task?.kind !== "sleep"; }
  private addRel(a: Agent, b: Agent, d: number) { if (a !== b) this.s.setRel(a, b, (a.rel[b.info.id] ?? 0) + d); }
  private rep(a: Agent, d: number) { this.s.drama.addRep(a, d); }
  private free(a: Agent) { return a.alive && this.awake(a) && a.convId === undefined && !this.byId.has(a.info.id) && !["funeral", "council", "drama", "versuch", "watch", "arrive", "think", "patrol", "lost", "pranger"].includes(a.task?.kind ?? ""); }
  private story(key: string, cool: number, kind: "event" | "conflict" | "misc" | "discovery" | "festival" | "arrival", text: string, ids: string[], witness = 4) {
    return this.s.story(key, cool, kind, text, ids, witness);
  }
  private pickN<T>(arr: T[], n: number) { return this.r.shuffle(arr.slice()).slice(0, n); }
  private names(xs: Agent[], n = 2) { const l = xs.slice(0, n).map((x) => x.info.name); return xs.length > n ? T.namesMore(l, xs.length - n) : T.joinNames(l); }
  private atHour(h: number) { return this.day() * DAY + h * 60; }
  private house(a: Agent) { return this.s.bById.get(a.info.homeId); }
  /** send people somewhere outdoors for a while */
  private gather(list: Agent[], tiles: Pt[], activity: Activity, minutes: number, intentWalk: string, intentDo: string, kind = "figur", onDone?: (x: Agent) => void) {
    for (const a of list) {
      if (!a.alive) continue;
      const { outside } = this.s.taskHelpers(a);
      this.s.assign(a, outside(tiles.length ? tiles : this.s.tiles.plaza, activity, minutes * this.r.range(0.85, 1.15), intentWalk, intentDo, { kind, onDone }));
    }
  }
  private inside(list: Agent[], kind: "tavern" | "church" | "market" | "school", activity: Activity, minutes: number, intentWalk: string, intentDo: string, onDone?: (x: Agent) => void) {
    const b = this.s.buildings.find((x) => x.kind === kind);
    if (!b) return false;
    for (const a of list) {
      if (!a.alive) continue;
      const { inside } = this.s.taskHelpers(a);
      this.s.assign(a, inside(b, activity, minutes * this.r.range(0.85, 1.15), intentWalk, intentDo, { kind: "figur", onDone }));
    }
    return true;
  }
  private near(c: Pt, rad = 2) { return this.s.neighbourTiles(c, rad); }
  private tavernDoor() { const t = this.s.buildings.find((b) => b.kind === "tavern"); return t ? this.near(t.door, 2) : this.s.tiles.plaza; }
  private setIdea(a: Agent, id: string, i: Idea) {
    a.ideas[id] = i;
    const keys = Object.keys(a.ideas);
    if (keys.length > 10) {
      const drop = keys.filter((k) => k !== id && !convinced(a.ideas[k])).sort((x, y) => Math.abs(a.ideas[x]!.conf) - Math.abs(a.ideas[y]!.conf))[0];
      if (drop) delete a.ideas[drop];
    }
  }
  private stance(a: Agent) { return this.s.know.haltung(a); }
  private unhappy(a: Agent) { return a.mood < 0 || (a.life?.bitter ?? 0) > 0.15 || a.mournUntil > this.s.T; }
  private treasury() { return this.s.treasury; }
  private foodNow() { return typeof this.s.food === "number" ? this.s.food : 0; }

  // ================================================================== persistence
  save(): FiguresSave {
    return {
      figs: this.figs, hyps: this.hyps, expo: this.expo, drift: this.drift, loose: this.loose, amulet: this.amulet,
      food: this.foodHist, forecasts: this.forecasts, letters: this.letters, lastLetterBy: this.lastLetterBy,
      narrenfest: this.narrenfest, gewissensfreiheit: this.gewissensfreiheit, lastBanishVote: this.lastBanishVote,
      counters: this.counters, invented: this.invented,
    };
  }
  load(d?: Partial<FiguresSave>) {
    const day = this.s.dayAbs();
    this.hyps = d?.hyps ?? [];
    for (const h of this.hyps) this.registerHyp(h);
    this.figs = d?.figs ?? {};
    this.expo = d?.expo ?? {}; this.drift = d?.drift ?? {}; this.loose = d?.loose ?? {}; this.amulet = d?.amulet ?? {};
    this.foodHist = d?.food ?? []; this.forecasts = d?.forecasts ?? []; this.letters = d?.letters ?? [];
    this.lastLetterBy = d?.lastLetterBy; this.narrenfest = d?.narrenfest; this.gewissensfreiheit = d?.gewissensfreiheit ?? false;
    this.lastBanishVote = d?.lastBanishVote ?? -999; this.counters = d?.counters ?? {}; this.invented = d?.invented ?? 0;
    // first deploy (old save): the juggler comes within a few days, the others every 2–4 weeks after
    if (!d?.figs) this.schedule(day);
    for (const k of KINDS) if (!this.figs[k]) this.figs[k] = { due: day + (k === "engel" ? this.r.int(2, 5) : k === "daemon" ? this.r.int(6, 10) : this.r.int(14, 28)) /* [Angel/Demon] Raffael 2–5 days after deploy, Bartimäus a few days later */, nextIdea: 0, ideaAt: 0, stats: {} };
    this.reindex();
    this.registerMotions();
  }
  private schedule(day: number) {
    const order: FigKind[] = ["chaot", ...this.r.shuffle(KINDS.filter((k) => k !== "chaot"))];
    let due = day + this.r.int(2, 4);
    for (const k of order) {
      this.figs[k] = { due, nextIdea: 0, ideaAt: 0, stats: {} };
      due += this.r.int(14, 28);
    }
  }
  private reindex() {
    this.byId.clear();
    for (const k of KINDS) { const id = this.figs[k]?.id; if (id && this.s.agents.get(id)?.alive) this.byId.set(id, k); }
  }
  private registerHyp(h: Hyp) {
    if (HYP.has(h.id)) return;
    HYPS.push(h);
    HYP.set(h.id, h);
  }

  // ================================================================== arrival
  /** create the figure as a newcomer (housing like life.ts newcomers) */
  arrive(k: FigKind, how: "normal" | "rat" | "gott" = "normal"): Agent | undefined {
    const s = this.s, r = this.r, def = FIG_DEFS[k], st = this.figs[k]!;
    if (this.fig(k)) return undefined;
    const tavern = s.buildings.find((b) => b.kind === "tavern");
    if (!tavern) return undefined;
    // housing: the juggler and the philosopher lodge in the tavern or with open-hearted hosts, the others prefer an empty house
    const empty = k === "chaot" || SEELEN_KINDS.includes(k) /* [Angel/Demon] pilgrim & peddler lodge with hosts / in the inn */ ? undefined : s.life.emptyHouses()[0];
    let homeId = empty?.id;
    let host: Building | undefined;
    if (!homeId && k !== "daemon" && (k !== "chaot" || r.chance(0.4))) {
      host = s.buildings.filter((b) => b.kind === "house" && (b.residents ?? []).filter((id) => s.agents.get(id)?.alive).length + 1 <= 6)
        .map((b) => ({ b, w: Math.max(0, ...(b.residents ?? []).map((id) => s.agents.get(id)).filter((x): x is Agent => !!x?.alive && s.age(x) >= 18).map((x) => (x.beliefs.Fremde ?? 0) + (x.beliefs.Teilen ?? 0) * 0.5)) }))
        .filter((o) => o.w > 0.35).sort((p, q) => q.w - p.w)[0]?.b;
      homeId = host?.id;
    }
    homeId ??= tavern.id;
    const taken = (n: string) => s.living().some((x) => x.info.name === n);
    const a = s.createAgent({ name: def.first, surname: def.surname, sex: def.sex, age: def.age, job: def.job, homeId, temperament: { ...def.temperament }, conscience: def.conscience });
    if (!def.surname) a.info.name = def.first; // [Angel/Demon] known by one name only
    if (taken(a.info.name) && s.living().filter((x) => x.info.name === a.info.name).length > 1) a.info.name = T.younger(def.first, def.surname);
    a.info.look = { ...a.info.look, shirt: def.look.shirt, pants: def.look.pants, hat: def.look.hat };
    for (const b of BELIEFS) a.beliefs[b] = clamp(def.beliefs[b]! + r.gauss() * 0.04, -1, 1);
    a.core = { ...a.beliefs };
    a.coins = def.coins;
    a.inside = undefined;
    const edge = r.chance(0.5) ? s.tiles.eastEdge : s.tiles.westEdge;
    a.x = edge.x + 0.5; a.y = edge.y + 0.5;
    const l = s.life.ensure(a);
    l.arrived = this.day(); l.skill = 0.8; l.trained = true;
    s.setEmotion(a, "curious", 0.7);
    s.outbox.push({ type: "agentAdded", agent: a.info });
    s.assign(a, { kind: "arrive", activity: "talking", duration: r.range(60, 120), intentWalk: T.arrive.walk, intentDo: T.arrive.do, dest: tavern.door, enter: tavern.id });
    if (host) for (const h of (host.residents ?? []).map((id) => s.agents.get(id)).filter((x): x is Agent => !!x?.alive && s.age(x) >= 16)) { this.addRel(a, h, 0.3); this.addRel(h, a, 0.15); }
    st.id = a.info.id; st.arrived = this.day(); st.gone = undefined; st.goneWhy = undefined; st.waiting = false;
    st.nextIdea = this.day() + r.int(1, 2); st.ideaAt = 0;
    this.byId.set(a.info.id, k);
    const where = empty ? T.arrive.empty(a.info.sex, empty.name) : host ? T.arrive.host(a.info.sex, host.name) : T.arrive.inn(a.info.sex);
    const pre = how === "rat" ? T.arrive.council : "";
    s.addChron("arrival", pre + def.arrival(a.info.name) + where, [a.info.id], 0);
    s.gespraech.stranger(a);
    if (s.drama.strangersAllowed()) s.drama.onArrival(a);
    this.cnt("arrivals"); this.fstat(k, "ankunft");
    this.note(k, `arrives (${how})`);
    // first impressions: the curious are thrilled, the anxious and the stubborn wary
    for (const x of s.living()) {
      if (x === a || s.age(x) < 8) continue;
      const t = x.info.temperament;
      let v = 0;
      if (k === "chaot") v = 0.15 * t.curiosity + (s.age(x) < 16 ? 0.25 : 0) - 0.15 * (x.beliefs.Obrigkeit ?? 0) - 0.1 * t.anxiety;
      if (k === "esoteriker") v = 0.15 * t.anxiety + (this.stance(x) === "hueter" ? 0.15 : 0) - (this.stance(x) === "skeptiker" ? 0.15 : 0) - (x.info.job === "priest" ? 0.3 : 0);
      if (k === "philosoph") v = 0.1 * t.curiosity - (x.info.job === "priest" ? 0.15 : 0);
      if (k === "mathematiker") v = (this.stance(x) === "skeptiker" ? 0.15 : 0) - (this.stance(x) === "hueter" ? 0.1 : 0);
      if (SEELEN_KINDS.includes(k)) v = s.seelen.firstImpression(k, x); // [Angel/Demon]
      if (v) this.addRel(x, a, v * r.range(0.5, 1));
    }
    if (SEELEN_KINDS.includes(k)) s.seelen.onArrive(k, a); // [Angel/Demon]
    return a;
  }

  private dailyArrivals(d: number) {
    for (const k of KINDS) {
      const st = this.figs[k]!;
      if (SEELEN_KINDS.includes(k) && st.id) continue; // [Angel/Demon] after the first arrival seelen.ts handles leaving and returning
      // a figure that left (banished, moved away, died) does not come back on its own
      if (st.id && !this.fig(k) && st.gone === undefined) {
        const a = this.s.agents.get(st.id);
        st.gone = d; st.goneWhy = a?.cause ?? T.gone;
        this.byId.delete(st.id);
        this.note(k, `has left (${st.goneWhy})`);
      }
      if (st.id || st.gone !== undefined) continue;
      if (st.waiting) {
        if (!this.s.drama.hasMotion("einlass", k)) { st.waiting = false; st.due = d + this.r.int(20, 35); }
        continue;
      }
      if (d < st.due) continue;
      if (this.s.living().length >= 95) { st.due = d + 10; continue; }
      if (!this.s.drama.strangersAllowed()) {
        // strangers are banned: the figure waits at the village edge and the village council must decide
        st.waiting = true;
        this.s.drama.motion({ kind: "ext", ext: "einlass", arg: k, prio: 4 });
        const def = FIG_DEFS[k];
        this.story(`einlass:${k}`, 30, "arrival", T.arrive.waiting(def.sex, `${def.first} ${def.surname}`, jobLabel(def.job, def.sex)), [], 0);
        this.note(k, "waits at the village edge (strangers banned) → council question");
        continue;
      }
      this.arrive(k);
    }
  }

  // ================================================================== hooks from sim.ts
  /** free time of a figure: its everyday role (true = task assigned) */
  decide(a: Agent): boolean {
    const k = this.byId.get(a.info.id);
    if (!k) return false;
    if (SEELEN_KINDS.includes(k)) return this.s.seelen.decide(a, k); // [Angel/Demon] everyday role
    const s = this.s, r = this.r, h = s.hour();
    // the master of reckoning never misses a public experiment: he counts along
    const ex = s.know.exp;
    if (k === "mathematiker" && ex && ex.org !== a.info.id && s.T - ex.start < 200 && Math.hypot(ex.spot.x - a.x, ex.spot.y - a.y) > 4) {
      this.gather([a], this.near(ex.spot, 2), "idle", 180, T.intent.expWatch.walk, T.intent.expWatch.do, "watch");
      return true;
    }
    if (!r.chance(0.55)) return false;
    const { inside, outside, home } = s.taskHelpers(a);
    const tav = s.buildings.find((b) => b.kind === "tavern");
    switch (k) {
      case "chaot": {
        if (h >= 18 && tav && r.chance(0.5)) { s.assign(a, outside(this.tavernDoor(), "talking", r.range(60, 120), T.intent.chaotTavern.walk, T.intent.chaotTavern.do, { kind: "gaukeln" })); return true; }
        if (r.chance(0.5)) {
          s.assign(a, outside(s.tiles.plaza, "working", r.range(40, 80), T.intent.chaotPlaza.walk, T.intent.chaotPlaza.do, { kind: "gaukeln", onDone: (x) => this.juggleDone(x) }));
          return true;
        }
        const houses = s.buildings.filter((b) => b.kind === "house" && b.id !== a.info.homeId);
        if (!houses.length) return false;
        const b = r.pick(houses);
        s.assign(a, outside(this.near(b.door, 1), "working", r.range(40, 70), T.intent.chaotTinker.walk(b.name), T.intent.chaotTinker.do, { kind: "flicken", onDone: (x) => this.tinkerDone(x, b.id) }));
        return true;
      }
      case "philosoph": {
        if (h >= 17 && r.chance(0.6)) { s.assign(a, outside(this.tavernDoor(), "talking", r.range(70, 130), T.intent.philTavern.walk, T.intent.philTavern.do, { kind: "philosophieren" })); return true; }
        if (r.chance(0.45)) { s.assign(a, outside(s.tiles.plaza, "talking", r.range(40, 80), T.intent.philPlaza.walk, T.intent.philPlaza.do, { kind: "philosophieren" })); return true; }
        const walk = [...s.tiles.meadow, ...s.tiles.river].slice();
        if (walk.length && r.chance(0.5)) { s.assign(a, outside(walk, "exploring", r.range(50, 100), T.intent.philWalk.walk, T.intent.philWalk.do, { kind: "grübeln" })); return true; }
        s.assign(a, inside(home, "learning", r.range(60, 120), T.intent.philHome.walk, T.intent.philHome.do)); return true;
      }
      case "mathematiker": {
        const roll = r.next();
        if (roll < 0.35 && s.tiles.fields.length) { s.assign(a, outside(s.tiles.fields.slice(), "working", r.range(50, 90), T.intent.mathField.walk, T.intent.mathField.do, { kind: "zaehlen", onDone: (x) => this.measureDone(x, "feld") })); return true; }
        if (roll < 0.55) { const m = s.buildings.find((b) => b.kind === "market" || b.kind === "mill"); if (m) { s.assign(a, outside(this.near(m.door, 2), "working", r.range(40, 70), T.intent.mathScale.walk(m.name), T.intent.mathScale.do, { kind: "zaehlen", onDone: (x) => this.measureDone(x, m.kind === "market" ? "markt" : "muehle") })); return true; } }
        if (roll < 0.7) { s.assign(a, outside(s.tiles.plaza, "idle", r.range(30, 60), T.intent.mathCount.walk, T.intent.mathCount.do, { kind: "zaehlen" })); return true; }
        s.assign(a, inside(home, "learning", r.range(80, 150), T.intent.mathHome.walk, T.intent.mathHome.do)); return true;
      }
      case "esoteriker": {
        if ((h >= 19 || h < 6) && s.tiles.forest.length && r.chance(0.35)) { s.assign(a, outside(s.tiles.forest.slice(), "exploring", r.range(40, 80), T.intent.esoForest.walk, T.intent.esoForest.do, { kind: "kraeuter", carryDo: "herbs" })); return true; }
        if (r.chance(0.45)) { s.assign(a, outside(s.tiles.plaza, "trading", r.range(40, 80), T.intent.esoPlaza.walk, T.intent.esoPlaza.do, { kind: "amulette", onDone: (x) => this.amuletSale(x, 1) })); return true; }
        s.assign(a, inside(home, "working", r.range(50, 100), T.intent.esoHome.walk, T.intent.esoHome.do, { kind: "pendeln", onDone: (x) => this.pendulumClient(x) })); return true;
      }
    }
    return false;
  }

  /** a listener hears a speaker (sim.hear): the philosopher loosens beliefs, the juggler rubs off, charm and aloofness */
  onHear(li: Agent, sp: Agent, topic: string) {
    const s = this.s, r = this.r;
    const ks = this.byId.get(sp.info.id);
    if (ks === "philosoph" && s.age(li) >= 12) {
      this.loose[li.info.id] = s.T + 4 * DAY;
      if (r.chance(0.012)) this.shakeConscience(li, sp, "talk");
    } else if (ks === "chaot") this.expo[li.info.id] = (this.expo[li.info.id] ?? 0) + 0.35;
    else if (ks === "esoteriker" && (li.info.temperament.anxiety > 0.55 || this.stance(li) === "hueter" || this.unhappy(li))) this.addRel(li, sp, 0.015);
    else if (ks === "mathematiker") this.addRel(li, sp, this.stance(li) === "skeptiker" ? 0.012 : -0.008);
    // loosened beliefs (philosopher): the listener's effective stubbornness is reduced by 60 % for a few days
    const until = this.loose[li.info.id];
    if (until && until > s.T) {
      const bk = TOPIC_BELIEF[topic];
      const aff = li.rel[sp.info.id] ?? 0;
      if (bk && aff > -0.2) {
        const g = s.age(li), ageF = g < 20 ? 1.5 : g < 40 ? 1 : g < 60 ? 0.6 : 0.35;
        const extra = (sp.beliefs[bk]! - li.beliefs[bk]!) * 0.012 * li.info.temperament.stubbornness * 0.6 * ageF * (0.5 + Math.max(0, aff)) * 1.5;
        li.beliefs[bk] = clamp(li.beliefs[bk]! + extra, -1, 1);
        this.cnt("looseDrift");
      }
    }
  }

  step() {
    const s = this.s;
    if (s.T < this.nextCheck) return;
    this.nextCheck = s.T + 20;
    for (const k of KINDS) {
      const st = this.figs[k];
      if (!st?.ideaAt || s.T < st.ideaAt || this.busy.has(k)) continue;
      const a = this.fig(k);
      if (!a) { st.ideaAt = 0; continue; }
      if (!this.awake(a) || a.convId !== undefined || ["arrive", "council", "funeral", "think"].includes(a.task?.kind ?? "")) { st.ideaAt = s.T + 90; continue; }
      st.ideaAt = 0;
      st.nextIdea = this.day() + this.r.int(...FIG_DEFS[k].every);
      this.einfall(k, a);
    }
    // the fool's monthly feast (passed motion)
    if (this.narrenfest !== undefined && this.day() >= this.narrenfest && s.hour() >= 15 && s.hour() < 18) {
      this.narrenfest = this.day() + 30;
      if (this.treasury() >= 25 && s.festivalUntil < s.T) {
        s.treasury -= 25;
        s.festivalUntil = s.T + this.r.range(200, 300);
        for (const x of s.living()) s.life.addJoy(x, 0.04);
        this.story("narrenfest", 25, "festival", T.narrenfest.story(this.fig("chaot")?.info.name), this.fig("chaot") ? [this.fig("chaot")!.info.id] : [], 0);
        this.cnt("narrenfeste");
      } else if (this.treasury() < 25) { this.narrenfest = undefined; this.story("narrenfest_ende", 60, "event", T.narrenfest.end, [], 0); }
    }
  }

  daily() {
    const s = this.s, r = this.r, d = this.day();
    if (!Object.keys(this.figs).length) this.load(); // fresh world (initFresh): plan the arrivals now
    this.registerMotions();
    this.foodHist.push(r2(this.foodNow()));
    if (this.foodHist.length > 30) this.foodHist.shift();
    this.dailyArrivals(d);
    for (const k of KINDS) {
      const st = this.figs[k]!;
      const fa = this.fig(k);
      if (!fa) continue;
      // a figure has found its place: no quiet "moving away" through life.ts (banishment stays possible)
      if (fa.life) { fa.life.unhappy = 0; fa.life.goals = fa.life.goals.filter((g) => g.kind !== "welt"); }
      if (!st.ideaAt && d >= st.nextIdea) {
        const [h0, h1] = FIG_DEFS[k].hours;
        st.ideaAt = this.atHour(r.range(h0, h1));
      }
    }
    this.nextCheck = 0;
    this.dailyChaos(d);
    this.dailyLoose();
    this.dailyMath(d);
    this.dailyEso(d);
    this.dailyPriestRivalry(d);
    this.dailyLetterAI(d);
    // amulets wear off
    for (const [id, until] of Object.entries(this.amulet)) if (until < s.T || !this.ag(id)) delete this.amulet[id];
  }

  // ================================================================== ideas (Jeff decides, rules as fallback)
  private options(k: FigKind, a: Agent): Record<string, { desc: string; w: number }> {
    if (SEELEN_KINDS.includes(k)) return this.s.seelen.options(k, a); // [Angel/Demon]
    const s = this.s, h = s.hour();
    const o: Record<string, { desc: string; w: number }> = {};
    const pr = s.drama.priest();
    const kids = s.living().filter((x) => x.info.job === "child" && s.age(x) >= 7 && s.age(x) <= 14);
    switch (k) {
      case "chaot":
        o.geruecht = { desc: T.opt.geruecht, w: 1.2 };
        if (h >= 16) o.gelage = { desc: T.opt.gelage, w: 1 };
        o.wettrennen = { desc: T.opt.wettrennen, w: 0.8 };
        if (pr) o.streich = { desc: T.opt.streich(this.first(pr)), w: 0.6 };
        if (kids.length >= 2 && h < 17) o.kinder = { desc: T.opt.kinder, w: 0.8 };
        o.unsinn = { desc: T.opt.unsinn, w: 1 };
        if (!s.drama.hasMotion("narr")) o.antrag = { desc: T.opt.antragChaot, w: 0.45 };
        o.kuppeln = { desc: T.opt.kuppeln, w: 0.6 };
        if (a.coins >= 8) o.geben = { desc: T.opt.geben, w: 0.25 + Math.min(0.6, a.coins / 200) };
        break;
      case "philosoph":
        o.disput = { desc: T.opt.disput, w: 1.4 };
        o.einzel = { desc: T.opt.einzel, w: 1 };
        if (pr) o.pfarrer = { desc: T.opt.pfarrer(this.first(pr)), w: 0.6 };
        if (!this.letters.some((l) => l.by === "philosoph")) o.brief = { desc: T.opt.briefPhil, w: 0.6 };
        o.rat = { desc: T.opt.rat, w: 0.45 };
        break;
      case "mathematiker":
        o.nachzaehlen = { desc: T.opt.nachzaehlen, w: 1.2 };
        o.prognose = { desc: T.opt.prognose, w: this.forecast().short ? 1.6 : 0.6 };
        o.abgabe = { desc: T.opt.abgabe, w: 0.5 };
        o.messen = { desc: T.opt.messen, w: 0.9 };
        if (!this.letters.some((l) => l.by === "mathematiker")) o.brief = { desc: T.opt.briefMath, w: 0.35 };
        break;
      case "esoteriker":
        if (this.invented < ESO_HYPS.length && d0(s) - (this.counters["lastInvent"] ?? -99) >= 10) o.erfinden = { desc: T.opt.erfinden, w: 1.3 };
        if (h >= 17) o.ritual = { desc: T.opt.ritual, w: 1 };
        o.amulette = { desc: T.opt.amulette, w: 1 };
        o.wahrsagen = { desc: T.opt.wahrsagen, w: 0.8 };
        if (!s.drama.hasMotion("segen") && this.treasury() >= 40) o.antrag = { desc: T.opt.antragEso, w: 0.35 };
        o.spott = { desc: T.opt.spott, w: this.fig("mathematiker") || pr ? 0.5 : 0 };
        break;
    }
    // at most one motion per figure every 30 days (the village council meets only a few times per season)
    if (this.day() - (this.counters["motion_" + k] ?? -99) < 30) for (const key of ["antrag", "rat", "abgabe"]) delete o[key];
    for (const key of Object.keys(o)) if (o[key]!.w <= 0) delete o[key];
    return o;
  }

  private einfall(k: FigKind, a: Agent) {
    const s = this.s, r = this.r;
    const opts = this.options(k, a);
    const keys = Object.keys(opts);
    if (!keys.length) return;
    const rule = () => r.weighted(keys, (x) => opts[x]!.w);
    const run = (key: string, via: string) => {
      this.busy.delete(k);
      if (!a.alive || !this.awake(a)) return;
      try { this.act(k, a, key in opts ? key : rule()); } catch (e) { console.error("[figures]", k, key, e); }
      this.cnt("einfall_" + via);
    };
    // the juggler is a whirlwind: often he just follows his whim (deliberate randomness)
    if (k === "chaot" && r.chance(0.35)) return run(r.pick(keys), "laune");
    const ai = s.ai;
    const crit: Record<string, string> = {};
    for (const key of keys) crit[key] = opts[key]!.desc;
    const lage = T.situation(FIG_DEFS[k].persona, s.living().length, Math.round(this.foodNow()), Math.round(this.treasury()));
    const pr = ai?.askChoice(persona(s, a) + T.sitLabel + lage, T.ask(a.info.name, a.info.sex), crit);
    if (pr) {
      this.busy.add(k);
      void pr.then((c) => run(c ?? rule(), c ? "jeff" : "regel"), () => run(rule(), "regel"));
      return;
    }
    run(rule(), "regel");
  }

  private act(k: FigKind, a: Agent, key: string) {
    this.fstat(k, key);
    if (key === "antrag" || key === "rat" || key === "abgabe") this.counters["motion_" + k] = this.day();
    switch (k) {
      case "chaot": return this.chaotAct(a, key);
      case "philosoph": return this.philAct(a, key);
      case "mathematiker": return this.mathAct(a, key);
      case "esoteriker": return this.esoAct(a, key);
      case "engel": case "daemon": return this.s.seelen.act(k, a, key); // [Angel/Demon]
    }
  }

  // ================================================================== the juggler
  private juggleDone(a: Agent) {
    const s = this.s, r = this.r;
    const watchers = s.living().filter((x) => x !== a && !x.inside && Math.hypot(x.x - a.x, x.y - a.y) < 6);
    let earned = 0;
    for (const w of watchers) {
      if (s.age(w) < 14) { s.setEmotion(w, "joy", 0.6); this.addRel(w, a, 0.03); this.expo[w.info.id] = (this.expo[w.info.id] ?? 0) + 0.5; }
      else if (w.coins > 5 && earned < 3 && r.chance(0.12)) { w.coins -= 1; earned++; this.addRel(w, a, 0.01); }
    }
    a.coins += earned;
  }
  private tinkerDone(a: Agent, houseId: string) {
    const s = this.s;
    const owner = s.living().filter((x) => x.info.homeId === houseId && s.age(x) >= 18).sort((p, q) => q.coins - p.coins)[0];
    if (!owner || owner.coins < 3) return;
    owner.coins -= 2; a.coins += 2;
    this.addRel(owner, a, 0.03);
  }

  private chaotAct(a: Agent, key: string): void {
    const s = this.s, r = this.r;
    const ad = this.adults(16).filter((x) => x !== a);
    const tag = (xs: Agent[], v = 1) => { for (const x of xs) this.expo[x.info.id] = (this.expo[x.info.id] ?? 0) + v; };
    switch (key) {
      case "geruecht": {
        this.gather([a], s.tiles.plaza, "talking", 60, T.chaot.rumourWalk, T.chaot.rumourDo, "einfall");
        const feuds = Object.entries(s.drama.feuds).filter(([, f]) => f.g > 0.25).map(([kk]) => kk.split("+").map((id) => this.ag(id))).filter((p): p is [Agent, Agent] => !!p[0] && !!p[1]);
        const roll = r.next();
        if (feuds.length && roll < 0.4) {
          // invented praise: two who are at odds hear that the other speaks well of them → reconciliation
          const [x, y] = r.pick(feuds);
          const f = s.drama.feuds[s.pair(x, y)];
          if (f) f.g = Math.max(0, f.g - 0.3);
          this.addRel(x, y, 0.15); this.addRel(y, x, 0.15);
          s.remember(x, T.chaot.praiseMemory(this.name(a), this.name(y)));
          this.story(`geruecht:${s.pair(x, y)}`, 30, "misc", T.chaot.praiseStory(this.name(a), this.name(x), this.name(y)), [a.info.id, x.info.id, y.info.id]);
          tag([x, y], 1); this.cnt("geruecht_versoehnt"); this.note("chaot", `rumour reconciles ${this.name(x)} & ${this.name(y)}`);
        } else if (roll < 0.75) {
          // invented slander between friends → a wedge
          const pairs: [Agent, Agent][] = [];
          for (const x of ad) for (const [id, v] of Object.entries(x.rel)) { const y = this.ag(id); if (y && y !== a && v > 0.35 && x.info.id < id && s.age(y) >= 16 && !s.related(x, y)) pairs.push([x, y]); }
          if (!pairs.length) return;
          const [x, y] = r.pick(pairs);
          this.addRel(x, y, -0.2); this.addRel(y, x, -0.15);
          s.drama.onDispute(x, y, 0.9, T.chaot.whyRumour);
          s.remember(x, T.chaot.slanderMemory(this.name(a), this.name(y)));
          this.story(`geruecht:${s.pair(x, y)}`, 30, "conflict", T.chaot.slanderStory(this.name(a), this.name(x), this.name(y)), [a.info.id, x.info.id, y.info.id]);
          tag([x, y], 1); this.cnt("geruecht_keil"); this.note("chaot", `rumour divides ${this.name(x)} & ${this.name(y)}`);
          if (r.chance(0.3)) { this.addRel(x, a, -0.1); s.remember(x, T.chaot.liar(this.name(a))); }
        } else {
          // a true rumour: something that happened spreads through the whole village
          const recent = s.chronicle.filter((e) => (e.kind === "conflict" || e.kind === "misc") && !e.agentIds.includes(a.info.id)).slice(-12);
          const e = recent.length ? r.pick(recent) : undefined;
          if (!e) return;
          const hearers = this.pickN(ad, r.int(8, 14));
          for (const x of hearers) s.learn(x, e.id);
          tag(hearers, 0.5);
          this.story(`geruechtwahr:${e.id}`, 20, "misc", T.chaot.trueRumour(this.name(a), `${e.text.slice(0, 90)}${e.text.length > 90 ? " …" : ""}`), [a.info.id, ...e.agentIds.slice(0, 2)]);
          this.cnt("geruecht_wahr"); this.note("chaot", "spreads a true rumour");
        }
        return;
      }
      case "gelage": {
        const guests = ad.filter((x) => this.free(x) && s.age(x) >= 18 && x.info.job !== "priest" && x.coins >= 2 && ((x.rel[a.info.id] ?? 0) > 0.1 || x.info.temperament.sociability > 0.55 || (this.expo[x.info.id] ?? 0) > 1) && (x.beliefs.Glaube ?? 0) < 0.7);
        const list = this.pickN(guests, r.int(5, 10));
        if (list.length < 3) return;
        this.inside([a, ...list], "tavern", "drinking", 170, T.chaot.gelageWalk, T.chaot.gelageDo, (x) => {
          x.coins = Math.max(0, x.coins - 2); x.needs.energy = clamp(x.needs.energy - 0.25); x.needs.social = 0;
          x.beliefs.Obrigkeit = clamp((x.beliefs.Obrigkeit ?? 0) - 0.02, -1, 1);
          s.life.addJoy(x, 0.06);
        });
        tag(list, 2);
        for (const x of list) { this.addRel(x, a, 0.06); s.setEmotion(x, "joy", 0.6); }
        // the pious disapprove
        for (const x of ad) if ((x.beliefs.Glaube ?? 0) > 0.6 && !list.includes(x) && r.chance(0.3)) this.addRel(x, a, -0.05);
        let brawl = "";
        const hot = list.flatMap((x) => list.filter((y) => y !== x && (x.rel[y.info.id] ?? 0) < -0.15).map((y) => [x, y] as const));
        if (hot.length && r.chance(0.5)) { const [x, y] = r.pick(hot); s.drama.onDispute(x, y, 1.2, T.chaot.whyGelage); brawl = T.chaot.brawl(this.name(x), this.name(y)); this.cnt("gelage_streit"); }
        this.story("gelage", 12, "festival", T.chaot.gelageStory(this.name(a), this.names(list, 3), brawl), [a.info.id, ...list.slice(0, 3).map((x) => x.info.id)]);
        this.note("chaot", `drinking bout with ${list.length}${brawl ? " (brawl)" : ""}`);
        return;
      }
      case "wettrennen": {
        const runners = this.pickN(s.living().filter((x) => x !== a && this.free(x) && s.age(x) >= 9 && s.age(x) <= 35), r.int(4, 8));
        if (runners.length < 3) return;
        const fans = this.pickN(ad.filter((x) => this.free(x) && !runners.includes(x)), r.int(2, 6));
        this.gather([a, ...runners], s.tiles.plaza, "working", 50, T.chaot.raceWalk, T.chaot.raceDo, "einfall");
        this.gather(fans, s.tiles.plaza, "idle", 50, T.chaot.raceFansWalk, T.chaot.raceFansDo, "einfall");
        const win = r.weighted(runners, (x) => { const g = s.age(x); return g < 14 ? 0.6 : g < 26 ? 1.4 : 0.9; });
        s.setEmotion(win, "joy", 0.9); this.rep(win, 0.03);
        for (const x of [...runners, ...fans]) { s.life.addJoy(x, 0.03); this.addRel(x, a, 0.04); }
        tag(runners, 1);
        for (const x of ad) if ((x.beliefs.Obrigkeit ?? 0) > 0.5 && x.info.temperament.stubbornness > 0.6 && r.chance(0.25)) { this.addRel(x, a, -0.04); s.remember(x, T.chaot.raceGrumble(this.first(a))); }
        this.story("wettrennen", 14, "festival", T.chaot.raceStory(this.name(a), runners.length, fans.length, this.name(win)), [a.info.id, win.info.id]);
        this.note("chaot", `race, winner ${this.name(win)}`);
        return;
      }
      case "streich": {
        const pr = s.drama.priest();
        if (!pr) return;
        const what = r.pick(T.chaot.pranks);
        this.gather([a], this.near(this.s.buildings.find((b) => b.kind === "church")?.door ?? s.tiles.plaza[0]!, 2), "working", 30, T.chaot.prankWalk, T.chaot.prankDo, "einfall");
        s.setEmotion(pr, "anger", 0.8); this.addRel(pr, a, -0.3);
        s.drama.onDispute(pr, a, 1.5, T.chaot.whyPrank);
        this.rep(a, -0.05);
        let laughed = 0, angry = 0;
        for (const x of ad) {
          if (x === pr) continue;
          if ((x.beliefs.Glaube ?? 0) > 0.5) { if (r.chance(0.5)) { this.addRel(x, a, -0.1); angry++; } }
          else if ((x.beliefs.Glaube ?? 0) < 0 || s.age(x) < 25) { if (r.chance(0.5)) { this.addRel(x, a, 0.05); s.setEmotion(x, "joy", 0.5); laughed++; } }
        }
        this.story("streich", 25, "conflict", T.chaot.prankStory(this.name(a), what, this.name(pr), laughed, angry), [a.info.id, pr.info.id]);
        this.note("chaot", `prank on the priest (${laughed} laugh, ${angry} outraged)`);
        return;
      }
      case "kinder": {
        const kids = this.pickN(s.living().filter((x) => x.info.job === "child" && s.age(x) >= 7 && s.age(x) <= 14 && this.awake(x) && x.task?.kind !== "school"), r.int(3, 6));
        if (kids.length < 2) return;
        const pool = r.weighted([s.tiles.forest, s.tiles.river, s.tiles.hills], (l) => (l.length ? 1 : 0));
        const ok: string[] = [];
        this.gather([a, ...kids], pool.slice(), "exploring", 110, T.chaot.kidsWalk, T.chaot.kidsDo, "einfall", (x) => {
          if (x === a) return;
          x.needs.curiosity = 0; s.setEmotion(x, "joy", 0.8); this.addRel(x, a, 0.15);
          const before = Object.keys(x.ideas).length;
          s.know.observe(x, 4);
          if (Object.keys(x.ideas).length > before) ok.push(x.info.id);
        });
        tag(kids, 2);
        let worry = "";
        for (const k of kids) for (const pid of k.info.parents) {
          const p = this.ag(pid);
          if (!p) continue;
          if (p.info.temperament.anxiety > 0.5) { this.addRel(p, a, -0.1); s.setEmotion(p, "fear", 0.5); if (!worry) worry = T.chaot.worryLost(this.name(p), p.info.sex, k.info.sex, this.first(k)); }
          else if (r.chance(0.3)) this.addRel(p, a, 0.03);
        }
        if (r.chance(0.12)) {
          const k = r.pick(kids); const p = this.ag(k.info.parents[0]);
          if (p) { s.drama.onDispute(p, a, 0.9, T.chaot.whyKids); worry += T.chaot.worryScrape(this.first(k), this.first(p), p.info.sex); this.cnt("kinder_schramme"); }
        }
        this.story("kinderabenteuer", 12, "misc", T.chaot.kidsStory(this.name(a), this.names(kids, 3), T.chaot.kidsQuest[pool === s.tiles.forest ? "forest" : pool === s.tiles.river ? "river" : "hills"]!, worry), [a.info.id, ...kids.slice(0, 2).map((x) => x.info.id)]);
        this.note("chaot", `children's adventure with ${kids.length}${worry ? " (parents worried)" : ""}`);
        return;
      }
      case "unsinn": {
        const nonsenseTiles: Pt[][] = [s.tiles.fields, s.tiles.meadow, s.tiles.plaza, s.tiles.meadow, s.tiles.hills, s.tiles.river, s.tiles.forest, s.tiles.fields];
        const ideas: [string, Pt[]][] = T.chaot.nonsense.map((txt, i) => [txt, nonsenseTiles[i]!]);
        const [what, tiles] = r.pick(ideas.filter(([, t]) => t.length));
        this.gather([a], tiles.slice(), "working", 90, T.chaot.nonsenseWalk, what, "einfall", (x) => this.nonsenseDone(x, what));
        return;
      }
      case "antrag": {
        const args = ["ehrenesel", "pfarrergasthaus", ...(s.drama.rules.tax > 0 ? ["abgabefrei"] : []), ...(this.narrenfest === undefined && this.treasury() >= 100 ? ["monatsfest", "monatsfest"] : [])];
        const arg = r.pick(args);
        s.drama.motion({ kind: "ext", ext: "narr", arg, by: a.info.id, prio: 3 });
        const what = T.council.narr[arg]!.what;
        this.story(`antrag:narr`, 20, "event", T.chaot.motionStory(this.name(a), what), [a.info.id]);
        this.cnt("antraege"); this.note("chaot", `motion: ${arg}`);
        return;
      }
      case "kuppeln": {
        const single = (x: Agent) => !x.spouse || !this.ag(x.spouse);
        const cands = ad.filter((x) => single(x) && s.age(x) >= 18 && s.age(x) < 45 && x.info.job !== "priest" && x.info.job !== "monk" && !this.byId.has(x.info.id));
        const men = cands.filter((x) => x.info.sex === "m"), women = cands.filter((x) => x.info.sex === "f");
        if (men.length && women.length && r.chance(0.65)) {
          const m = r.pick(men);
          const w = women.filter((x) => !s.related(m, x)).sort((p, q) => (m.rel[q.info.id] ?? 0) - (m.rel[p.info.id] ?? 0))[0];
          if (!w) return;
          this.addRel(m, w, 0.22); this.addRel(w, m, 0.22);
          s.remember(m, T.chaot.matchMemoryM(this.name(a), this.name(w)));
          s.remember(w, T.chaot.matchMemoryW(this.name(a), this.name(m)));
          tag([m, w], 1);
          this.story(`kuppler:${s.pair(m, w)}`, 60, "misc", T.chaot.matchStory(this.name(a), this.name(m), this.name(w)), [a.info.id, m.info.id, w.info.id]);
          this.cnt("kuppelei"); this.note("chaot", `matches ${this.name(m)} & ${this.name(w)}`);
        } else return this.chaotAct(a, "geruecht");
        return;
      }
      case "geben": {
        const poor = ad.concat(s.living().filter((x) => x.info.job === "child" && s.age(x) >= 5)).filter((x) => x.coins < 8 && x !== a).sort((p, q) => p.coins - q.coins).slice(0, r.int(2, 4));
        if (!poor.length) return;
        const total = Math.floor(a.coins * 0.6), each = Math.max(1, Math.floor(total / poor.length));
        for (const x of poor) { x.coins += each; this.addRel(x, a, 0.2); s.setEmotion(x, "joy", 0.7); s.remember(x, T.chaot.giveMemory(this.name(a), each)); }
        a.coins -= each * poor.length;
        this.rep(a, 0.08);
        this.story("freigebig", 30, "misc", T.chaot.giveStory(this.name(a), each * poor.length, this.names(poor, 3)), [a.info.id, ...poor.slice(0, 2).map((x) => x.info.id)]);
        this.cnt("geschenke"); this.note("chaot", `gives away ${each * poor.length} coins`);
        return;
      }
    }
  }

  private nonsenseDone(a: Agent, what: string) {
    const s = this.s, r = this.r;
    const known = s.know.knownLaws();
    const open = HYPS.filter((h) => h.truth && !known.has(h.id) && !a.ideas[h.id] && (s.entw?.canThink(h) ?? prereqsMet(h, s.discovered)) && (s.entw?.isRipe(h.id) ?? true)); // [Development] only what the village is ready for
    const ad = this.adults(16).filter((x) => x !== a);
    if (open.length && r.chance(0.22)) {
      // nonsense, but by accident he stumbles onto something real
      const h = r.pick(open);
      this.setIdea(a, h.id, { conf: 0.7, tests: 1, successes: 1, heard: 0, since: s.T });
      for (const x of ad.filter((x) => this.stance(x) === "skeptiker" || x.info.temperament.curiosity > 0.7)) this.addRel(x, a, 0.05);
      this.story(`unsinnfund:${h.id}`, 40, "discovery", T.chaot.nonsenseFind(this.name(a), what, h.anlass, h.clause), [a.info.id]);
      this.cnt("unsinn_fund"); this.note("chaot", `nonsense → real find: ${h.short}`);
    } else {
      for (const x of ad) if (x.info.temperament.stubbornness > 0.65 && r.chance(0.15)) this.addRel(x, a, -0.02);
      this.story("unsinn", 10, "misc", T.chaot.nonsenseStory(this.name(a), what, r.pick(T.chaot.nonsenseEnds)), [a.info.id]);
      this.cnt("unsinn"); this.note("chaot", "nonsense without result");
    }
  }

  /** fans, foes, drift, banishment vote */
  private dailyChaos(d: number) {
    const s = this.s, r = this.r;
    // time with the juggler rubs off: a bit more curious, less stubborn, more open (bounded)
    for (const [id, v] of Object.entries(this.expo)) {
      const x = this.ag(id);
      if (!x) { delete this.expo[id]; continue; }
      if (v >= 2.5 && (this.drift[id] ?? 0) < 0.15) {
        const t = x.info.temperament;
        t.curiosity = clamp(t.curiosity + 0.006, 0.02, 0.98); t.stubbornness = clamp(t.stubbornness - 0.006, 0.02, 0.98);
        x.beliefs.Neues = clamp((x.beliefs.Neues ?? 0) + 0.012, -1, 1); x.beliefs.Obrigkeit = clamp((x.beliefs.Obrigkeit ?? 0) - 0.01, -1, 1);
        x.beliefs.Fremde = clamp((x.beliefs.Fremde ?? 0) + 0.006, -1, 1);
        if (s.age(x) < 22) { x.core.Neues = clamp((x.core.Neues ?? 0) + 0.004, -1, 1); }
        this.drift[id] = (this.drift[id] ?? 0) + 0.006;
        this.cnt("chaosDrift");
      }
      this.expo[id] = v * 0.88;
      if (this.expo[id]! < 0.1) delete this.expo[id];
    }
    const c = this.fig("chaot");
    if (!c) return;
    const ad = this.adults(18).filter((x) => x !== c);
    const fans = ad.filter((x) => (x.rel[c.info.id] ?? 0) > 0.3), foes = ad.filter((x) => (x.rel[c.info.id] ?? 0) < -0.2);
    // the stiff and the pious grow tired of him over time, the young and curious like him more
    for (const x of ad) {
      const t = x.info.temperament;
      const w = 0.004 * ((x.beliefs.Obrigkeit ?? 0) + Math.max(0, x.beliefs.Glaube ?? 0) + t.stubbornness - t.curiosity - 0.4);
      if (Math.abs(w) > 0.001 && (x.rel[c.info.id] !== undefined || r.chance(0.2))) this.addRel(x, c, -w);
    }
    const st = this.figs.chaot!;
    if (foes.length >= 6 && (foes.length >= fans.length * 0.25 || s.drama.repOf(c) < -0.25) && d - (st.arrived ?? d) >= 20 && d - this.lastBanishVote >= 45 && !s.drama.hasMotion("verbannung")) {
      this.lastBanishVote = d;
      s.drama.motion({ kind: "ext", ext: "verbannung", subject: c.info.id, prio: 4 });
      const lf = foes.sort((p, q) => (p.rel[c.info.id] ?? 0) - (q.rel[c.info.id] ?? 0))[0]!;
      this.story("verbannungsantrag", 30, "conflict", T.chaot.banStory(this.name(c), fans.length, foes.length, this.name(lf)), [c.info.id, lf.info.id], 0);
      this.cnt("verbannungsantraege"); this.note("chaot", `banishment motion (fans ${fans.length}, foes ${foes.length})`);
    }
  }

  // ================================================================== the philosopher
  private static QUESTIONS: Record<string, { b: string; q: string[] }> = {
    teilen: { b: "Teilen", q: T.phil.questions.teilen! },
    obrigkeit: { b: "Obrigkeit", q: T.phil.questions.obrigkeit! },
    gewissen: { b: "Glaube", q: T.phil.questions.gewissen! },
    fremde: { b: "Fremde", q: T.phil.questions.fremde! },
    neues: { b: "Neues", q: T.phil.questions.neues! },
  };
  private pickQuestion(): string {
    const s = this.s;
    // ask where the village is most of one mind (complacency) – or what is burning right now
    const ad = this.adults(16);
    const std = (b: string) => { const v = ad.map((x) => x.beliefs[b] ?? 0); const m = v.reduce((p, q) => p + q, 0) / Math.max(1, v.length); return Math.sqrt(v.reduce((p, q) => p + (q - m) ** 2, 0) / Math.max(1, v.length)); };
    const w: [string, number][] = Object.entries(Figures.QUESTIONS).map(([k, v]) => [k, 0.2 + Math.max(0, 0.6 - std(v.b))]);
    if (this.foodNow() < s.living().length * 3) w.find((x) => x[0] === "teilen")![1] += 0.8;
    if (s.drama.history.slice(-2).some((h) => h.ev === "tax_collector")) w.find((x) => x[0] === "obrigkeit")![1] += 0.8;
    if (!s.drama.rules.strangers) w.find((x) => x[0] === "fremde")![1] += 0.8;
    return this.r.weighted(w, (x) => x[1])[0];
  }
  private shakeConscience(x: Agent, phil: Agent, how: "talk" | "public" | "private") {
    const s = this.s;
    x.needs.faith = clamp(x.needs.faith + 0.3);
    x.numbness = Math.max(0, x.numbness - 0.1);
    s.remember(x, T.phil.conscienceMemory(this.name(phil), T.phil.how[how]!));
    this.cnt("gewissen");
    this.story(`gewissen:${x.info.id}`, 40, "misc", T.phil.conscienceStory(this.name(x), x.info.sex, this.name(phil)), [x.info.id, phil.info.id]);
  }

  private philAct(a: Agent, key: string): void {
    const s = this.s, r = this.r;
    const ad = this.adults(16).filter((x) => x !== a);
    switch (key) {
      case "disput": {
        const qk = this.pickQuestion(), Q = Figures.QUESTIONS[qk]!, bk = Q.b, frage = r.pick(Q.q);
        const evening = s.hour() >= 17;
        const tiles = evening ? this.tavernDoor() : s.tiles.plaza;
        const list = this.pickN(ad.filter((x) => this.free(x)).sort((p, q) => (q.info.temperament.curiosity + (q.rel[a.info.id] ?? 0)) - (p.info.temperament.curiosity + (p.rel[a.info.id] ?? 0))).slice(0, 14), r.int(4, 8));
        if (list.length < 3) return;
        this.gather([a], tiles, "talking", 90, evening ? T.phil.toTavern : T.phil.toPlaza, T.phil.askAround(frage), "einfall");
        this.gather(list, tiles, "talking", 80, T.phil.listenWalk(this.first(a)), T.phil.quarrelDo(this.first(a), T.phil.topic[bk] ?? T.phil.topicElse), "einfall");
        let moved: Agent | undefined, mv = 0;
        for (const x of list) {
          this.loose[x.info.id] = s.T + 5 * DAY;
          const t = x.info.temperament, v = x.beliefs[bk] ?? 0;
          // certainty cracks: strong positions soften, open minds wander
          const k = 0.12 * (1 - 0.5 * t.stubbornness) * (s.age(x) > 60 ? 0.5 : 1);
          let d = -v * k + r.gauss() * 0.05 * (1 - 0.5 * t.stubbornness);
          if (Math.abs(v) < 0.3) d += Math.sign(r.next() - 0.5) * 0.06 * t.curiosity;
          x.beliefs[bk] = clamp(v + d, -1, 1);
          x.core[bk] = clamp((x.core[bk] ?? 0) + d * 0.3, -1, 1);
          if (Math.abs(d) > mv) { mv = Math.abs(d); moved = x; }
          this.addRel(x, a, (t.curiosity > 0.5 ? 0.04 : -0.03) + (t.stubbornness > 0.7 && Math.abs(v) > 0.6 ? -0.05 : 0));
          if (qk === "gewissen" && r.chance(0.18)) this.shakeConscience(x, a, "public");
        }
        // the defenders of a strong position push back
        const hot = list.filter((x) => Math.abs(x.beliefs[bk] ?? 0) > 0.6 && x.info.temperament.stubbornness > 0.6);
        let clash = "";
        if (hot.length && r.chance(0.5)) { const x = r.pick(hot); s.drama.onDispute(x, a, 0.7, T.phil.whyQuestion); clash = T.phil.clashAngry(this.name(x)); }
        const pr = s.drama.priest();
        if (pr && (qk === "gewissen" || qk === "obrigkeit") && r.chance(0.45)) {
          this.addRel(pr, a, -0.08); s.remember(pr, T.phil.memoryDoubt(this.name(a)));
          if (r.chance(0.5)) { s.drama.onDispute(pr, a, 0.8, T.phil.whyGod); clash += T.phil.clashBlasphemy(this.name(pr)); this.cnt("pfarrerstreit"); }
        }
        this.story(`frage:${qk}`, 14, "misc", T.phil.disputeStory(evening, this.name(a), frage, list.length, moved && mv > 0.05 ? this.name(moved) : undefined, clash), [a.info.id, ...(moved ? [moved.info.id] : [])]);
        this.cnt("disputationen"); this.note("philosoph", `disputation "${qk}" with ${list.length}${clash ? " (quarrel)" : ""}`);
        return;
      }
      case "einzel": {
        const x = ad.filter((y) => this.free(y) && (this.unhappy(y) || Math.abs(y.beliefs.Glaube ?? 0) < 0.3 || y.needs.faith > 0.4)).sort(() => r.next() - 0.5)[0];
        if (!x) return this.philAct(a, "disput");
        const fh = this.house(x);
        const tiles = fh ? this.near(fh.door, 2) : s.tiles.plaza;
        this.gather([a, x], tiles, "talking", 90, T.phil.visitWalk(this.first(x)), T.phil.visitDo(this.first(x)), "einfall");
        this.loose[x.info.id] = s.T + 7 * DAY;
        this.addRel(x, a, 0.12); this.addRel(a, x, 0.08);
        const bk = r.pick([...BELIEFS]);
        const v = x.beliefs[bk] ?? 0;
        x.beliefs[bk] = clamp(v * 0.8 + r.gauss() * 0.08, -1, 1);
        x.core[bk] = clamp((x.core[bk] ?? 0) * 0.92, -1, 1);
        if (r.chance(0.4)) this.shakeConscience(x, a, "private");
        else this.story(`grübler:${x.info.id}`, 30, "misc", T.phil.doubterStory(this.name(a), this.name(x), this.first(x)), [a.info.id, x.info.id]);
        this.note("philosoph", `long conversation with ${this.name(x)} (${bk})`);
        return;
      }
      case "pfarrer": {
        const pr = s.drama.priest();
        if (!pr) return;
        const ch = s.buildings.find((b) => b.kind === "church");
        this.gather([a], ch ? this.near(ch.door, 2) : s.tiles.plaza, "talking", 60, T.phil.toChurch, T.phil.arguePriest(this.first(pr)), "einfall");
        const pt = pr.info.temperament;
        if (r.chance(0.35 + 0.4 * pt.stubbornness + 0.2 * Math.max(0, pr.beliefs.Glaube ?? 0) - 0.3 * Math.max(0, pr.rel[a.info.id] ?? 0))) {
          s.drama.onDispute(pr, a, 1.4, T.phil.whyConscience);
          s.setEmotion(pr, "anger", 0.6);
          this.story(`pfarrerdisput:${pr.info.id}`, 20, "conflict", T.phil.priestRowStory(this.name(a), this.name(pr)), [a.info.id, pr.info.id]);
          this.cnt("pfarrerstreit"); this.note("philosoph", "row with the priest");
        } else {
          this.addRel(pr, a, 0.1); this.addRel(a, pr, 0.1);
          this.story(`pfarrerdisput:${pr.info.id}`, 20, "misc", T.phil.priestRespectStory(this.name(a), this.name(pr)), [a.info.id, pr.info.id]);
          this.note("philosoph", "respectful conversation with the priest");
        }
        return;
      }
      case "brief": this.queueLetter("philosoph"); this.gather([a], this.house(a) ? [this.house(a)!.door] : s.tiles.plaza, "learning", 60, T.phil.letterWalk, T.phil.letterDo, "einfall"); return;
      case "rat": {
        const dr = s.drama, poor = this.adults(16).filter((x) => x.coins < 6).length;
        const opts: [Question, string][] = [];
        if (!dr.rules.poorRelief && poor >= 2) opts.push([{ kind: "poor_relief", prio: 3 }, T.phil.ratWhy.poor_relief!]);
        if (!dr.rules.strangers) opts.push([{ kind: "strangers", prio: 3 }, T.phil.ratWhy.strangers!]);
        if (!dr.rules.refuseTax) opts.push([{ kind: "refuse_tax", prio: 3 }, T.phil.ratWhy.refuse_tax!]);
        if (!this.gewissensfreiheit && !dr.hasMotion("gewissen")) opts.push([{ kind: "ext", ext: "gewissen", by: a.info.id, prio: 3 }, T.phil.ratWhy.gewissen!]);
        if (!opts.length) return this.philAct(a, "disput");
        const [q, why] = r.pick(opts);
        dr.motion(q);
        this.story("philantrag", 25, "event", T.phil.ratStory(this.name(a), why), [a.info.id]);
        this.cnt("antraege"); this.note("philosoph", `council motion ${q.kind}${q.ext ? "/" + q.ext : ""}`);
        return;
      }
    }
  }

  private dailyLoose() {
    const now = this.s.T;
    for (const [id, until] of Object.entries(this.loose)) if (until < now || !this.ag(id)) delete this.loose[id];
  }

  // ================================================================== the master of reckoning
  /** forecast from the real sim state */
  forecast(): { daysLeft: number; untilHarvest: number; short: boolean; need: number; perDay: number; text: string } {
    const s = this.s, pop = s.living().length;
    const food = this.foodNow();
    const hist = this.foodHist;
    const doy = s.dayAbs() % 360;
    // demand ≈ 2.3 meals per head and day; the observed weekly net change says whether stores grow or shrink
    const demand = pop * 2.3;
    const net = hist.length >= 8 ? (hist[hist.length - 1]! - hist[hist.length - 8]!) / 7 : undefined;
    // lean season (winter, spring): the fields give little, the stores must carry the village to summer
    const lean = doy >= 270 || doy < 90;
    const untilHarvest = doy < 90 ? 90 - doy : doy >= 270 ? 360 - doy + 90 : 0;
    let perDay = net !== undefined && net < 0 ? Math.min(-net, demand * 1.5) : 0;
    if (lean) perDay = Math.max(perDay, demand * 0.8);
    const empty = food < pop * 2 && (net ?? -1) <= 0;
    const daysLeft = perDay > 0 ? food / perDay : 9999;
    const horizon = untilHarvest || 60;
    const short = empty || daysLeft < Math.min(horizon, 90);
    const need = short ? Math.min(Math.round(demand * 30), Math.max(Math.round(demand * 10), Math.round(Math.min(horizon, 45) * Math.max(perDay, demand * 0.5) - food))) : 0;
    const until = lean ? T.math.untilSummer : T.math.untilHarvest;
    const text = empty
      ? T.math.fcEmpty(until, pop, Math.round(Math.max(perDay, demand * 0.5)))
      : short ? T.math.fcShort(Math.round(food), Math.round(daysLeft), until, need)
      : perDay > 0 ? T.math.fcLasts(Math.round(daysLeft), until) : T.math.fcGrows(Math.round(net ?? 0));
    return { daysLeft, untilHarvest, short, need, perDay, text };
  }

  private measureDone(a: Agent, where: "feld" | "markt" | "muehle") {
    const s = this.s, r = this.r;
    if (where === "feld") {
      // careful counting reveals a real law of the fields now and then
      const cand = ["brache", "mondsaat"].filter((id) => HYP.has(id) && !convinced(a.ideas[id]));
      if (cand.length && r.chance(0.04) && !cand.every((id) => (a.ideas[id]?.conf ?? 0) > 0.6)) {
        const id = r.pick(cand), h = HYP.get(id)!;
        const i = a.ideas[id];
        if (i) { i.conf = clamp(i.conf + 0.4, -1, 1); i.tests++; i.successes++; } else this.setIdea(a, id, { conf: 0.7, tests: 1, successes: 1, heard: 0, since: s.T });
        this.story(`gemessen:${id}`, 40, "discovery", T.math.fieldStory(this.name(a), h.anlass), [a.info.id]);
        this.note("mathematiker", `measures: ${h.short}`);
      }
    } else if (r.chance(0.06)) {
      const owner = s.living().find((x) => x.info.job === (where === "markt" ? "merchant" : "miller"));
      if (!owner) return;
      s.drama.addRep(owner, -0.06); this.addRel(owner, a, -0.25);
      s.drama.onDispute(owner, a, 0.9, T.math.whyWeights);
      this.story(`gewichte:${owner.info.id}`, 60, "conflict", T.math.weightsStory(this.name(a), this.name(owner), owner.info.sex), [a.info.id, owner.info.id]);
      this.cnt("falschgewicht"); this.note("mathematiker", `false weights at ${this.name(owner)}`);
    }
  }

  private mathAct(a: Agent, key: string): void {
    const s = this.s, r = this.r;
    const ad = this.adults(14).filter((x) => x !== a);
    switch (key) {
      case "nachzaehlen": {
        // the most widespread false belief – Selma's inventions count double
        const L = ad;
        const cands = HYPS.filter((h) => !h.truth).map((h) => ({ h, n: L.filter((x) => (x.ideas[h.id]?.conf ?? 0) > 0.4).length * (h.id.startsWith("eso_") ? 2 : 1) })).filter((c) => c.n >= 2);
        if (!cands.length) return this.mathAct(a, "messen");
        const { h } = r.weighted(cands, (c) => c.n);
        const believers = L.filter((x) => (x.ideas[h.id]?.conf ?? 0) > 0.4);
        const others = L.length - believers.length;
        const listeners = this.pickN(L.filter((x) => this.free(x)), r.int(4, 8));
        this.gather([a], s.tiles.plaza, "talking", 70, T.math.lectureWalk, T.math.lectureDo(h.clause), "einfall");
        this.gather(listeners, s.tiles.plaza, "idle", 60, T.math.listenWalk(this.first(a)), T.math.listenDo(this.first(a)), "einfall");
        const conv: Agent[] = [], deny: Agent[] = [];
        for (const x of [...new Set([...listeners, ...believers.filter(() => r.chance(0.25))])]) {
          const i = x.ideas[h.id];
          const st = this.stance(x);
          if (!i) { if (st !== "hueter") this.setIdea(x, h.id, { conf: -0.35, tests: 0, successes: 0, heard: 1, from: a.info.id, since: s.T, seen: 1 }); continue; }
          if (i.conf <= 0.2) { i.conf = clamp(i.conf - 0.15, -1, 1); continue; }
          let k = 0.45 * (1 - 0.45 * x.info.temperament.stubbornness);
          if (st === "hueter") k *= 0.25;
          if (i.successes > 0) k *= 0.5;
          const before = convinced(i);
          i.conf = clamp(i.conf + (-0.6 - i.conf) * k, -1, 1);
          if (st !== "hueter") i.seen = (i.seen ?? 0) + 1;
          if (before && !convinced(i) && i.conf < 0.3) conv.push(x);
          if (st === "hueter" || (before && convinced(i))) { deny.push(x); this.addRel(x, a, -0.08); s.setEmotion(x, "anger", 0.4); }
          else this.addRel(x, a, st === "skeptiker" ? 0.05 : -0.02);
        }
        this.lecturedAt = this.day();
        const sick = Math.max(1, Math.round(believers.length * r.range(0.2, 0.4)));
        this.story(`nachgezaehlt:${h.id}`, 30, "discovery", T.math.refuteStory(this.name(a), believers.length, h.clause, sick, others, conv.length ? T.math.convinced(this.names(conv), conv.length) : "", deny.length ? T.math.denied(this.names(deny), deny.length) : ""), [a.info.id, ...conv.slice(0, 1).map((x) => x.info.id), ...deny.slice(0, 1).map((x) => x.info.id)]);
        const eso = this.fig("esoteriker");
        if (eso && (h.id.startsWith("eso_") || convinced(eso.ideas[h.id]))) {
          s.drama.onDispute(eso, a, 1.3, T.math.whyStars); this.addRel(eso, a, -0.12); this.addRel(a, eso, -0.08);
          this.story(`sternzahl`, 20, "conflict", T.math.starStory(this.name(eso), this.first(a)), [eso.info.id, a.info.id]);
          this.cnt("sternstreit");
        }
        this.cnt("widerlegt"); this.note("mathematiker", `refutes "${h.short}" (${conv.length} talked out of it, ${deny.length} deny)`);
        return;
      }
      case "prognose": {
        const f = this.forecast();
        const listeners = this.pickN(ad.filter((x) => this.free(x)), r.int(3, 7));
        this.gather([a], s.tiles.plaza, "talking", 60, T.math.forecastWalk, T.math.forecastDo, "einfall");
        this.gather(listeners, s.tiles.plaza, "idle", 50, T.math.listenWalk(this.first(a)), T.math.forecastListen, "einfall");
        for (const x of listeners) { s.remember(x, T.math.forecastMemory(this.name(a), f.text)); if (f.short) { s.setEmotion(x, "fear", 0.3 + 0.4 * x.info.temperament.anxiety); x.beliefs.Teilen = clamp((x.beliefs.Teilen ?? 0) + 0.02, -1, 1); } }
        this.lecturedAt = this.day();
        this.story("prognose", 10, "event", T.math.forecastStory(this.name(a), f.text), [a.info.id]);
        if (f.short) this.proposeGrain(a, f);
        this.cnt("prognosen"); this.note("mathematiker", `forecast: ${f.text}`);
        return;
      }
      case "abgabe": {
        const dr = s.drama, tax = dr.rules.tax, tr = this.treasury(), f = this.forecast();
        const cost = Math.round(Math.max(0, f.need) * GRAIN_PRICE);
        let dir: 1 | -1 | 0 = 0, why = "";
        if (tr > 1500 && tax > 0 && !f.short) { dir = -1; why = T.math.whyHigh(Math.round(tr)); }
        else if (tr < 150 || (f.short && tr < cost)) { dir = 1; why = T.math.whyLow(Math.round(tr)); }
        if (!dir || dr.hasMotion("abgabe")) {
          this.story("abgaberechnung", 20, "misc", T.math.levyStory(this.name(a), this.topShare()), [a.info.id]);
          return;
        }
        dr.motion({ kind: "ext", ext: "abgabe", arg: String(dir), by: a.info.id, prio: 3 });
        this.story("abgaberechnung", 20, "event", T.math.levyMotionStory(this.name(a), why), [a.info.id]);
        this.cnt("antraege"); this.note("mathematiker", `levy motion ${dir > 0 ? "up" : "down"}`);
        return;
      }
      case "messen": {
        if (s.tiles.fields.length) this.gather([a], s.tiles.fields.slice(), "working", 90, T.math.measureWalk, T.math.measureDo, "einfall", (x) => this.measureDone(x, "feld"));
        return;
      }
      case "brief": this.queueLetter("mathematiker"); return;
    }
  }
  private topShare() {
    const xs = this.adults(16).map((x) => Math.max(0, x.coins - 30)).sort((p, q) => q - p);
    const sum = xs.reduce((p, q) => p + q, 0);
    return sum > 0 ? Math.round(100 * xs.slice(0, 10).reduce((p, q) => p + q, 0) / sum) : 0;
  }
  private proposeGrain(a: Agent, f: ReturnType<Figures["forecast"]>) {
    const s = this.s;
    if (s.drama.hasMotion("kornkauf") || s.drama.hasMotion("land_korn") || this.day() - (this.counters["lastGrain"] ?? -99) < 25) return;
    const units = Math.round(Math.min(f.need, s.living().length * 2.3 * 30, this.treasury() / GRAIN_PRICE * 0.5));
    if (units < 50) return;
    this.counters["lastGrain"] = this.day();
    s.drama.motion({ kind: "ext", ext: "kornkauf", arg: String(units), by: a.info.id, prio: 4 });
    this.forecasts.push({ day: this.day(), kind: "korn", daysLeft: Math.round(f.daysLeft) });
    if (this.forecasts.length > 20) this.forecasts.shift();
    this.note("mathematiker", `grain purchase motion ${units} rations`);
  }
  private dailyMath(d: number) {
    const s = this.s;
    const m = this.fig("mathematiker");
    // forecasts come true (or not): the village remembers who was right
    for (const fc of this.forecasts) {
      if (fc.checked || d - fc.day < Math.max(10, fc.daysLeft)) continue;
      fc.checked = true;
      const hungry = this.foodNow() < s.living().length;
      if (!m) continue;
      if (fc.followed === false && hungry) {
        this.rep(m, 0.12);
        for (const x of this.adults(16)) if (x !== m && (x.rel[m.info.id] ?? 0) < 0.3) this.addRel(x, m, 0.04);
        this.story("rechthaben", 30, "event", T.math.rightStory(this.name(m)), [m.info.id], 0);
        this.cnt("prognose_bestaetigt");
      } else if (fc.followed === true) {
        this.rep(m, 0.06);
        this.story("rechthaben", 30, "event", T.math.thanksStory(this.name(m), hungry), [m.info.id], 0);
        this.cnt("prognose_genutzt");
      }
    }
    if (!m) return;
    // aloof: lecturing people costs goodwill
    if (d - this.lecturedAt <= 2) this.rep(m, -0.006);
    // once a week he checks the stores by himself; a real shortage goes to the council
    if (d % 7 === 3) { const f = this.forecast(); if (f.short) this.proposeGrain(m, f); }
  }
  /** experiment before witnesses: the master of reckoning counting along makes the result far more reliable */
  experimentOdds(org: Agent, witnesses: Agent[]): [number, number] | undefined {
    const m = this.fig("mathematiker");
    if (!m || (org !== m && !witnesses.includes(m))) return undefined;
    this.cnt("versuche_mitgezaehlt");
    this.story("mitgezaehlt", 20, "misc", T.math.countAlongStory(this.name(m)), [m.info.id]);
    return [0.97, 0.03];
  }

  // ================================================================== the stargazer
  private buyers(a: Agent) {
    const s = this.s;
    return this.adults(16).filter((x) => x !== a && x.coins >= 3 && !this.amulet[x.info.id] && x.info.job !== "priest" && !this.byId.has(x.info.id)
      && (x.info.temperament.anxiety > 0.55 || this.stance(x) === "hueter" || this.unhappy(x) || (x.rel[a.info.id] ?? 0) > 0.3) && this.stance(x) !== "skeptiker"
      && (s.age(x) >= 16));
  }
  private amuletSale(a: Agent, scale: number) {
    const s = this.s, r = this.r;
    const near = this.buyers(a).filter((x) => Math.hypot(x.x - a.x, x.y - a.y) < 12 || r.chance(0.08));
    const sold: Agent[] = [];
    for (const x of near.slice(0, Math.ceil(3 * scale))) {
      if (!r.chance(0.5)) continue;
      const price = Math.min(Math.floor(x.coins), r.int(2, 4)); if (price < 1) continue;
      x.coins -= price; a.coins += price;
      this.amulet[x.info.id] = s.T + 30 * DAY;
      x.needs.faith = clamp(x.needs.faith - 0.15);
      if (x.emotion === "fear") s.setEmotion(x, "calm", 0.4);
      x.mood = Math.min(1, x.mood + 0.05);
      this.addRel(x, a, 0.06);
      sold.push(x);
    }
    if (sold.length) { this.cnt("amulette", sold.length); this.cnt("amulettTaler", 0); }
    return sold;
  }
  private pendulumClient(a: Agent) {
    const s = this.s, r = this.r;
    const c = this.buyers(a).sort(() => r.next() - 0.5)[0];
    if (!c || !r.chance(0.4)) return;
    c.coins -= 2; a.coins += 2; this.addRel(c, a, 0.05);
    c.needs.faith = clamp(c.needs.faith - 0.1);
    s.remember(c, T.eso2.pendulumMemory(this.name(a)));
  }
  private inventHyp(): Hyp | undefined {
    const r = this.r;
    const left = ESO_HYPS.filter((e) => !HYP.has("eso_" + e.key));
    if (!left.length) return undefined;
    const trues = left.filter((e) => e.truth), falses = left.filter((e) => !e.truth);
    const pool = trues.length && (r.chance(0.12) || !falses.length) ? trues : falses;
    const e = r.pick(pool);
    const { key, ...rest } = e;
    const h: Hyp = { id: "eso_" + key, ...rest };
    this.registerHyp(h);
    this.hyps.push(h);
    this.invented++;
    this.cnt(h.truth ? "erfunden_wahr" : "erfunden_falsch");
    return h;
  }
  private esoAct(a: Agent, key: string): void {
    const s = this.s, r = this.r;
    const ad = this.adults(14).filter((x) => x !== a);
    const allies = () => ad.filter((x) => this.free(x) && x.info.job !== "priest" && this.stance(x) !== "skeptiker" && !this.byId.has(x.info.id)
      && (x.info.temperament.anxiety > 0.55 || this.stance(x) === "hueter" || this.unhappy(x) || (x.rel[a.info.id] ?? 0) > 0.25));
    const myHyps = () => this.hyps.filter((h) => convinced(a.ideas[h.id]) || (a.ideas[h.id]?.conf ?? 0) > 0.6);
    const spread = (list: Agent[], h: Hyp, k: number) => {
      const adopted: Agent[] = [];
      for (const x of list) {
        const i = x.ideas[h.id], st = this.stance(x);
        const p = clamp((0.35 + 0.4 * x.info.temperament.anxiety + (st === "hueter" ? 0.25 : 0) + 0.3 * Math.max(0, x.rel[a.info.id] ?? 0) + 0.2 * Math.max(0, x.beliefs.Glaube ?? 0) - 0.3 * x.info.temperament.curiosity * (1 - x.info.temperament.anxiety)) * k);
        if (!r.chance(p)) continue;
        const before = convinced(i);
        if (!i) this.setIdea(x, h.id, { conf: r.range(0.5, 0.8), tests: 0, successes: 0, heard: 2, from: a.info.id, since: s.T });
        else if (i.conf > -0.3 && !(i.seen ?? 0)) { i.conf = clamp(i.conf + (0.95 - i.conf) * 0.35, -1, 1); i.heard += 2; }
        else continue;
        if (!before && convinced(x.ideas[h.id])) this.cnt("eso_ueberzeugt");
        adopted.push(x);
      }
      return adopted;
    };
    switch (key) {
      case "erfinden": {
        const h = this.inventHyp();
        if (!h) return this.esoAct(a, "amulette");
        this.counters["lastInvent"] = this.day();
        this.setIdea(a, h.id, { conf: 0.97, tests: 2, successes: 2, heard: 4, since: s.T });
        const list = this.pickN(allies(), r.int(3, 6));
        this.gather([a], s.tiles.plaza, "talking", 60, T.eso2.inventWalk, T.eso2.inventDo, "einfall");
        const adopted = spread(list, h, 1);
        this.story(`zeichen:${h.id}`, 60, "discovery", T.eso2.inventStory(this.name(a), h.text, adopted.length ? T.eso2.believes(this.names(adopted), adopted.length) : ""), [a.info.id, ...adopted.slice(0, 2).map((x) => x.info.id)]);
        this.note("esoteriker", `invents ${h.truth ? "TRUE" : "false"} "${h.short}" (${adopted.length} adopt it)`);
        return;
      }
      case "ritual": {
        const list = this.pickN(allies(), r.int(3, 7));
        if (list.length < 2) return this.esoAct(a, "amulette");
        const tiles = s.tiles.meadow.length ? s.tiles.meadow : s.tiles.plaza;
        this.gather([a, ...list], tiles.slice(), "praying", 90, T.eso2.ritualWalk, T.eso2.ritualDo, "einfall", (x) => { x.needs.faith = clamp(x.needs.faith - 0.2); s.life.addJoy(x, 0.04); });
        for (const x of list) { this.addRel(x, a, 0.07); s.setEmotion(x, "calm", 0.5); x.beliefs.Neues = clamp((x.beliefs.Neues ?? 0) - 0.01, -1, 1); }
        const hs = myHyps();
        const adopted = hs.length ? spread(list, r.pick(hs), 0.8) : [];
        const pr = s.drama.priest();
        let clash = "";
        if (pr && r.chance(0.5)) { this.addRel(pr, a, -0.12); s.drama.onDispute(pr, a, 0.8, T.eso2.whyPagan); clash = T.eso2.ritualClash(this.name(pr)); this.cnt("pfarrerstreit"); }
        for (const x of ad) if ((x.beliefs.Glaube ?? 0) > 0.6 && !list.includes(x) && r.chance(0.2)) this.addRel(x, a, -0.05);
        this.story("mondritual", 12, "misc", T.eso2.ritualStory(this.name(a), this.names(list, 3), adopted.length ? T.eso2.ritualAdopted(adopted.length) : "", clash), [a.info.id, ...list.slice(0, 2).map((x) => x.info.id)]);
        this.cnt("rituale"); this.note("esoteriker", `moon ritual with ${list.length}${clash ? " (priest outraged)" : ""}`);
        return;
      }
      case "amulette": {
        this.gather([a], s.tiles.plaza, "trading", 90, T.eso2.sellWalk, T.eso2.sellDo, "einfall");
        const b = this.buyers(a);
        const sold: Agent[] = [];
        for (const x of this.pickN(b, r.int(2, 6))) {
          if (!r.chance(0.65)) continue;
          const price = Math.min(Math.floor(x.coins), r.int(2, 5)); if (price < 1) continue;
          x.coins -= price; a.coins += price;
          this.amulet[x.info.id] = s.T + 30 * DAY;
          x.needs.faith = clamp(x.needs.faith - 0.15); x.mood = Math.min(1, x.mood + 0.05);
          this.addRel(x, a, 0.06); sold.push(x);
          s.remember(x, T.eso2.amuletMemory(this.name(a)));
        }
        if (sold.length) {
          this.cnt("amulette", sold.length);
          this.story("amulette", 10, "misc", T.eso2.amuletStory(this.name(a), this.names(sold, 3), sold.length), [a.info.id, sold[0]!.info.id]);
          const m = this.fig("mathematiker");
          if (m && r.chance(0.3)) { this.addRel(m, a, -0.05); s.remember(m, T.eso2.mathMemory(this.name(a))); }
        }
        this.note("esoteriker", `amulets to ${sold.length}`);
        return;
      }
      case "wahrsagen": {
        const x = ad.filter((y) => this.free(y) && this.unhappy(y) && this.stance(y) !== "skeptiker" && y.info.job !== "priest").sort(() => r.next() - 0.5)[0];
        if (!x) return this.esoAct(a, "amulette");
        const fh = this.house(x);
        this.gather([a, x], fh ? this.near(fh.door, 2) : s.tiles.plaza, "talking", 70, T.eso2.palmWalk(this.first(x)), T.eso2.palmDo(this.first(x)), "einfall");
        x.mood = Math.min(1, x.mood + 0.1); s.life.addJoy(x, 0.05); x.needs.faith = clamp(x.needs.faith - 0.15);
        if (x.coins >= 2) { x.coins -= 2; a.coins += 2; }
        this.addRel(x, a, 0.12);
        const omen = r.pick(T.eso2.omens);
        s.remember(x, T.eso2.palmMemory(this.name(a), omen));
        this.story(`wahrsagen:${x.info.id}`, 30, "misc", T.eso2.palmStory(this.name(a), this.name(x), x.info.sex, omen, this.first(x)), [a.info.id, x.info.id]);
        this.note("esoteriker", `tells the fortune of ${this.name(x)}`);
        return;
      }
      case "antrag": {
        s.drama.motion({ kind: "ext", ext: "segen", by: a.info.id, prio: 3 });
        this.story("segenantrag", 30, "event", T.eso2.blessStory(this.name(a)), [a.info.id]);
        this.cnt("antraege"); this.note("esoteriker", "motion: blessing of the well");
        return;
      }
      case "spott": {
        const m = this.fig("mathematiker"), pr = s.drama.priest();
        const tgt = m && (r.chance(0.6) || !pr) ? m : pr;
        if (!tgt) return;
        const fans = ad.filter((x) => (x.rel[a.info.id] ?? 0) > 0.25);
        for (const x of fans) this.addRel(x, tgt, -0.03);
        this.addRel(tgt, a, -0.06);
        s.drama.onDispute(tgt, a, 0.8, tgt === m ? T.eso2.whyNumbers : T.eso2.whyFaith);
        this.story(`spott:${tgt.info.id}`, 20, "conflict", tgt === m
          ? T.eso2.mockMath(this.name(a), this.first(m!))
          : T.eso2.mockPriest(this.name(a)), [a.info.id, tgt.info.id]);
        this.cnt("spott"); this.note("esoteriker", `mocks ${this.name(tgt)}`);
        return;
      }
    }
  }
  private dailyEso(_d: number) {
    const s = this.s, r = this.r;
    const e = this.fig("esoteriker");
    if (!e) return;
    // keepers find an ally in her; sceptics and the priest's faithful grow tired of her
    const pr = s.drama.priest();
    for (const x of this.adults(16)) {
      if (x === e) continue;
      const st = this.stance(x);
      if (st === "hueter" && r.chance(0.03)) this.addRel(x, e, 0.03);
      else if (st === "skeptiker" && r.chance(0.2)) this.addRel(x, e, -0.02);
      else if (pr && (x.beliefs.Glaube ?? 0) > 0.55 && (pr.rel[e.info.id] ?? 0) < -0.2 && r.chance(0.1)) this.addRel(x, e, -0.02);
    }
    // a true herbal remedy among her inventions actually helps: the pious & sceptics come round slowly
    for (const h of this.hyps) if (h.truth && s.know.knownLaws().has(h.id) && r.chance(0.02)) {
      this.story(`heilkraut:${h.id}`, 90, "discovery", T.eso2.healStory(h.text, this.name(e)), [e.info.id]);
      for (const x of this.adults(16)) if (r.chance(0.1)) this.addRel(x, e, 0.05);
    }
  }

  /** the church competes with the newcomers: sermons against them now and then */
  private dailyPriestRivalry(_d: number) {
    const s = this.s, r = this.r;
    const pr = s.drama.priest();
    if (!pr || !s.isSunday()) return;
    const rivals = (["philosoph", "esoteriker", "chaot"] as FigKind[]).map((k) => this.fig(k)).filter((x): x is Agent => !!x && (pr.rel[x.info.id] ?? 0) < -0.2);
    if (!rivals.length || !r.chance(0.5)) return;
    const x = r.pick(rivals), k = this.kindOf(x)!;
    const what = T.rivalry.what[k]!;
    let n = 0;
    for (const y of this.adults(14)) if ((y.beliefs.Glaube ?? 0) > 0.45 && y !== x && r.chance(0.5)) { this.addRel(y, x, -0.05); y.beliefs.Glaube = clamp((y.beliefs.Glaube ?? 0) + 0.01, -1, 1); n++; }
    this.story(`predigtgegen:${k}`, 21, "conflict", T.rivalry.story(this.name(pr), what, n, this.name(x), k === "chaot" ? T.rivalry.bell : T.rivalry.listens), [pr.info.id, x.info.id]);
    this.cnt("predigten_gegen");
  }

  // ================================================================== council
  private registerMotions() {
    const dr = this.s.drama;
    if (!dr || dr.extMotions.verbannung) return;
    const s = this.s;
    const sub = (q: Question) => q.subject ? this.ag(q.subject) : undefined;
    const rich = (a: Agent) => (a.coins > 300 ? 1 : a.coins > 60 ? 0.4 : 0);
    dr.extMotions.einlass = {
      text: (q) => { const d = FIG_DEFS[q.arg as FigKind]; const n = d ? `${d.first} ${d.surname}` : T.council.einlass.fallbackName; return { title: T.council.einlass.title(n, d ? jobLabel(d.job, d.sex) : T.council.einlass.fallbackJob), yes: T.council.einlass.yes(n), no: T.council.einlass.no(n), lage: d ? T.council.einlass.lage(n, d.wesen) : "" }; },
      lean: (a, q) => (a.beliefs.Fremde ?? 0) * 0.8 + (a.beliefs.Neues ?? 0) * (q.arg === "esoteriker" ? -0.1 : 0.3) + (q.arg === "esoteriker" ? 0.3 * a.info.temperament.anxiety : 0) - 0.05,
      apply: (q, pass) => {
        const k = q.arg as FigKind, st = this.figs[k];
        if (!st) return "";
        st.waiting = false;
        if (pass) { this.arrive(k, "rat"); this.cnt("einlass_ja"); return ""; }
        st.due = this.day() + this.r.int(25, 40);
        this.cnt("einlass_nein");
        return T.council.einlass.refused;
      },
    };
    dr.extMotions.verbannung = {
      text: (q) => { const c = sub(q); const n = c ? this.name(c) : T.council.verbannung.fallbackName; return { title: T.council.verbannung.title(n), yes: T.council.verbannung.yes(n), no: T.council.verbannung.no(n), lage: T.council.verbannung.lage(n) }; },
      lean: (a, q) => {
        const c = sub(q); if (!c) return 0;
        const rel = a.rel[c.info.id] ?? 0;
        return -rel * 1.1 + (a.beliefs.Obrigkeit ?? 0) * 0.3 + Math.max(0, a.beliefs.Glaube ?? 0) * 0.2 - (a.beliefs.Neues ?? 0) * 0.2 - this.s.drama.repOf(c) * 0.4 - (s.related(a, c) || a.spouse === c.info.id ? 1.5 : 0) - 0.1;
      },
      apply: (q, pass) => {
        const c = sub(q); if (!c) return "";
        const fans = this.adults(16).filter((x) => x !== c && (x.rel[c.info.id] ?? 0) > 0.3);
        if (pass) {
          this.cnt("verbannt");
          this.note("chaot", "BANISHED");
          for (const x of fans) { s.setEmotion(x, "anger", 0.5); s.remember(x, T.council.verbannung.memory(this.name(c))); }
          s.drama.depart(c, ST.cause.banished, T.council.verbannung.leave(this.name(c), fans.length), "conflict");
          return "";
        }
        this.cnt("verbannung_abgelehnt"); this.note("chaot", "banishment rejected");
        s.setEmotion(c, "joy", 0.8); this.rep(c, 0.05);
        for (const x of fans) s.life.addJoy(x, 0.03);
        return T.council.verbannung.thanks(this.first(c));
      },
    };
    dr.extMotions.narr = {
      text: (q) => { const n = T.council.narr[q.arg ?? "ehrenesel"]!; const c = this.ag(q.by); return { title: n.title, yes: n.yes, no: n.no, lage: T.council.narrLage(c ? this.name(c) : T.council.narrFallbackName, n.what) }; },
      lean: (a, q) => {
        const c = this.ag(q.by), rel = c ? (a.rel[c.info.id] ?? 0) : 0;
        const b = a.beliefs;
        const base = q.arg === "abgabefrei" ? -(b.Teilen ?? 0) * 0.5 + rich(a) * 0.4 - (b.Obrigkeit ?? 0) * 0.2
          : q.arg === "monatsfest" ? 0.1 + a.info.temperament.sociability * 0.4 - (b.Teilen ?? 0) * 0.1 - rich(a) * 0.2
          : q.arg === "pfarrergasthaus" ? -(b.Glaube ?? 0) * 0.6 - 0.1
          : -0.35 - (b.Obrigkeit ?? 0) * 0.3;
        return base + rel * 0.6 + (b.Neues ?? 0) * 0.15 - (a.info.job === "priest" ? 1 : 0);
      },
      apply: (q, pass) => {
        const c = this.ag(q.by);
        this.cnt(pass ? "narr_angenommen" : "narr_abgelehnt");
        this.note("chaot", `fool's motion ${q.arg}: ${pass ? "PASSED" : "rejected"}`);
        if (!pass) { if (c) s.setEmotion(c, "joy", 0.4); return c ? T.council.narrLaugh(this.first(c)) : ""; }
        const pr = s.drama.priest();
        switch (q.arg) {
          case "abgabefrei": s.drama.rules.tax = 0; return T.council.narrTaxFree;
          case "monatsfest": this.narrenfest = this.day() + 3; return T.council.narrFeast;
          case "pfarrergasthaus": if (pr) { s.setEmotion(pr, "anger", 0.8); this.addRel(pr, c ?? pr, -0.2); s.remember(pr, T.council.narrPriestMemory); } return pr ? T.council.narrPriest(this.name(pr)) : "";
          default: for (const x of this.adults(18)) if ((x.beliefs.Obrigkeit ?? 0) > 0.5) s.setEmotion(x, "anger", 0.4); return T.council.narrDonkey;
        }
      },
    };
    dr.extMotions.gewissen = {
      text: () => ({ title: T.council.gewissen.title, yes: T.council.gewissen.yes, no: T.council.gewissen.no, lage: T.council.gewissen.lage }),
      lean: (a) => -(a.beliefs.Glaube ?? 0) * 0.7 - (a.beliefs.Obrigkeit ?? 0) * 0.3 + (a.beliefs.Neues ?? 0) * 0.2 - 0.1 - (a.info.job === "priest" ? 1.5 : 0) + (this.fig("philosoph") ? (a.rel[this.fig("philosoph")!.info.id] ?? 0) * 0.4 : 0),
      apply: (_q, pass) => {
        this.cnt(pass ? "gewissen_ja" : "gewissen_nein");
        this.note("philosoph", `freedom of conscience ${pass ? "PASSED" : "rejected"}`);
        const pr = s.drama.priest();
        if (!pass) return "";
        this.gewissensfreiheit = true;
        if (pr) { s.setEmotion(pr, "anger", 0.9); const ph = this.fig("philosoph"); if (ph) s.drama.onDispute(pr, ph, 1.2, T.council.gewissen.why); }
        for (const x of this.adults(16)) if ((x.beliefs.Glaube ?? 0) < -0.2) s.life.addJoy(x, 0.03);
        return T.council.gewissen.result;
      },
    };
    dr.extMotions.kornkauf = {
      text: (q) => { const u = Number(q.arg ?? 0), cost = Math.round(u * GRAIN_PRICE); const m = this.ag(q.by); return { title: T.council.kornkauf.title(cost, u), yes: T.council.kornkauf.yes(cost), no: T.council.kornkauf.no, lage: T.council.kornkauf.lage(m ? this.name(m) : T.council.kornkauf.fallbackName, this.forecast().text, Math.round(this.treasury())) }; },
      lean: (a, q) => { const m = this.ag(q.by); return 0.3 + (a.needs.hunger - 0.4) * 0.8 + (a.beliefs.Teilen ?? 0) * 0.3 + (a.beliefs.Neues ?? 0) * 0.15 + a.info.temperament.anxiety * 0.3 - rich(a) * 0.2 + (m ? (a.rel[m.info.id] ?? 0) * 0.4 : 0) - (this.stance(a) === "hueter" ? 0.15 : 0); },
      apply: (q, pass) => {
        const fc = this.forecasts.filter((f) => f.kind === "korn" && f.followed === undefined).pop();
        if (fc) fc.followed = pass;
        this.cnt(pass ? "kornkauf_ja" : "kornkauf_nein");
        if (!pass) { this.note("mathematiker", "grain purchase rejected"); const m = this.ag(q.by); if (m) s.remember(m, T.council.kornkauf.memory); return ""; }
        const u = Number(q.arg ?? 0);
        const m = this.ag(q.by); if (m) this.rep(m, 0.05);
        // the food economy (server/land.ts) has its own grain wagon: order through it, so there is never a double purchase
        const land = s.drama.extMotions["land_korn"];
        if (land) {
          const t0 = this.treasury();
          const res = land.apply({ ...q, ext: "land_korn" }, true);
          this.cnt("kornTaler", Math.round(t0 - this.treasury()));
          this.note("mathematiker", `grain purchase via the grain wagon: ${Math.round(t0 - this.treasury())} coins`);
          return res || T.council.kornkauf.already;
        }
        const cost = Math.min(this.treasury(), Math.round(u * GRAIN_PRICE));
        const units = Math.round(cost / GRAIN_PRICE);
        s.treasury -= cost;
        if (typeof s.food === "number") s.food += units;
        this.cnt("kornRationen", units); this.cnt("kornTaler", cost);
        this.note("mathematiker", `grain purchase: ${units} rations for ${cost} coins`);
        return T.council.kornkauf.arrives(units);
      },
    };
    dr.extMotions.abgabe = {
      text: (q) => { const dir = Number(q.arg) > 0 ? 1 : -1; const nv = taxStep(s.drama.rules.tax, dir); return { title: T.council.abgabe.title((nv * 100).toLocaleString(LOCALE[LANG]), dir > 0), yes: T.council.abgabe.yes(dir > 0), no: T.council.abgabe.no, lage: T.council.abgabe.lage(Math.round(this.treasury())) }; },
      lean: (a, q) => { const dir = Number(q.arg) > 0 ? 1 : -1; const m = this.ag(q.by); return dir * ((a.beliefs.Teilen ?? 0) * 0.5 - rich(a) * 0.35) + (dir < 0 ? 0.25 : 0.05) + (m ? (a.rel[m.info.id] ?? 0) * 0.4 : 0); },
      apply: (q, pass) => { this.cnt(pass ? "abgabe_ja" : "abgabe_nein"); if (pass) s.drama.rules.tax = taxStep(s.drama.rules.tax, Number(q.arg) > 0 ? 1 : -1); this.note("mathematiker", `levy ${pass ? "changed" : "stays"}`); return ""; },
    };
    dr.extMotions.segen = {
      text: (q) => { const e = this.ag(q.by); return { title: T.council.segen.title(e ? this.name(e) : T.council.segen.fallbackName), yes: T.council.segen.yes, no: T.council.segen.no, lage: T.council.segen.lage }; },
      lean: (a, q) => { const e = this.ag(q.by); return a.info.temperament.anxiety * 0.6 + (this.stance(a) === "hueter" ? 0.35 : 0) - (this.stance(a) === "skeptiker" ? 0.6 : 0) - (a.info.job === "priest" ? 1.2 : 0) - (a.beliefs.Neues ?? 0) * 0.1 + (e ? (a.rel[e.info.id] ?? 0) * 0.7 : 0) - 0.35; },
      apply: (q, pass) => {
        this.cnt(pass ? "segen_ja" : "segen_nein");
        this.note("esoteriker", `blessing of the well ${pass ? "PASSED" : "rejected"}`);
        if (!pass) return "";
        const e = this.ag(q.by);
        const c = Math.min(30, this.treasury());
        s.treasury -= c; if (e) e.coins += c;
        for (const x of this.adults(14)) if (x.info.temperament.anxiety > 0.5) { x.needs.faith = clamp(x.needs.faith - 0.1); s.setEmotion(x, "calm", 0.4); }
        const m = this.fig("mathematiker"); if (m && e) { s.drama.onDispute(m, e, 0.8, T.council.segen.why); }
        return T.council.segen.result;
      },
    };
  }

  /** special figures speak in the council and pull their friends with them (enemies push the other way) */
  councilSpeech(q: Question, title: string, leans: Map<Agent, number>) {
    const s = this.s, r = this.r;
    for (const k of KINDS) {
      const f = this.fig(k);
      if (!f || !this.awake(f) || q.subject === f.info.id) continue;
      const dir = this.recommend(k, f, q);
      if (!dir || !r.chance(0.75)) continue;
      for (const [v, l] of leans) {
        if (v === f) { leans.set(v, dir * 1.5); continue; }
        const rel = v.rel[f.info.id] ?? 0;
        const w = k === "mathematiker" ? 0.18 + 0.2 * Math.max(0, v.info.temperament.curiosity - 0.4) : 0.22;
        leans.set(v, clamp(l + dir * w * (0.3 + rel * 1.2), -1.5, 1.5));
      }
      this.fstat(k, "ratsrede");
      this.cnt("ratsreden");
      const said = this.speech(k, dir, q);
      this.story(`ratsrede:${k}`, 8, "event", T.council.speechStory(title.length > 70 ? title.slice(0, 68) + " …" : title, this.name(f), said), [f.info.id], 0);
    }
  }
  private recommend(k: FigKind, f: Agent, q: Question): -1 | 0 | 1 {
    const s = this.s, dr = s.drama, r = this.r;
    const own = q.by === f.info.id ? 1 : 0;
    if (own) return 1;
    switch (k) {
      case "mathematiker": {
        const fc = this.forecast();
        if (q.kind === "ext" && q.ext === "kornkauf") return 1;
        if (q.kind === "ext" && q.ext === "land_korn") return fc.short ? 1 : -1;
        if (q.kind === "ext" && q.ext === "land_rodung") return 1;
        if (q.kind === "ext" && q.ext === "segen") return -1;
        if (q.kind === "tax") return (q.dir ?? 1) > 0 ? (this.treasury() < 200 || (fc.short && this.treasury() < fc.need * GRAIN_PRICE) ? 1 : -1) : (this.treasury() > 1500 && !fc.short ? 1 : -1);
        if (q.kind === "project") return this.treasury() > 400 ? 1 : -1;
        if (q.kind === "ext" && q.ext === "narr") return q.arg === "monatsfest" || q.arg === "abgabefrei" ? -1 : 0;
        if (q.kind === "poor_relief" && !dr.rules.poorRelief) return this.treasury() > 300 ? 1 : 0;
        return 0;
      }
      case "philosoph":
        if (q.kind === "poor_relief") return dr.rules.poorRelief ? -1 : 1;
        if (q.kind === "strangers" || q.kind === "stranger_stay") return q.kind === "strangers" ? (dr.rules.strangers ? -1 : 1) : 1;
        if (q.kind === "ext" && (q.ext === "verbannung" || q.ext === "einlass")) return q.ext === "verbannung" ? -1 : 1;
        if (q.kind === "banish") return -1;
        if (q.kind === "refuse_tax") return dr.rules.refuseTax ? -1 : 1;
        if (q.kind === "ext" && q.ext === "gewissen") return 1;
        if (q.kind === "ext" && q.ext === "segen") return -1;
        return 0;
      case "chaot":
        if (q.kind === "ext" && q.ext === "narr") return 1;
        if (q.kind === "refuse_tax") return dr.rules.refuseTax ? -1 : 1;
        if (q.kind === "strangers") return dr.rules.strangers ? -1 : 1;
        if (q.kind === "ext" && q.ext === "einlass") return 1;
        if (q.kind === "tax") return (q.dir ?? 1) > 0 ? -1 : 1;
        return r.chance(0.3) ? (r.chance(0.5) ? 1 : -1) : 0;
      case "esoteriker":
        if (q.kind === "ext" && q.ext === "segen") return 1;
        if (q.kind === "ext" && q.ext === "kornkauf") return r.chance(0.5) ? 1 : -1; // the stars decide
        if (q.kind === "wolf_hunt" || q.kind === "project") return r.chance(0.5) ? 1 : -1;
        if (q.kind === "ext" && q.ext === "gewissen") return -1;
        if (q.kind === "depose_priest") return 1;
        return 0;
      case "engel": case "daemon": return 0; // [Angel/Demon] they keep out of the village council
    }
  }
  private speech(k: FigKind, dir: number, q: Question): string {
    const r = this.r, f = this.forecast();
    switch (k) {
      case "mathematiker":
        if (q.kind === "ext" && (q.ext === "kornkauf" || q.ext === "land_korn")) return T.council.mathGrain(dir > 0, f.text);
        if (q.kind === "ext" && q.ext === "segen") return T.council.mathSegen;
        return dir > 0 ? T.council.mathYes(Math.round(this.treasury())) : T.council.mathNo(f.short, f.text, Math.round(this.treasury()));
      case "philosoph":
        return dir > 0 ? r.pick(T.council.philYes) : r.pick(T.council.philNo);
      case "chaot":
        return dir > 0 ? r.pick(T.council.chaotYes) : r.pick(T.council.chaotNo);
      case "esoteriker":
        return dir > 0 ? r.pick(T.council.esoYes) : r.pick(T.council.esoNo);
      case "engel": case "daemon": return ""; // [Angel/Demon] (never recommends)
    }
  }

  // ================================================================== newspaper: letters to the editor
  private queueLetter(k: FigKind) {
    const t = this.letterText(k);
    if (!t) return;
    this.letters = this.letters.filter((l) => l.by !== k);
    this.letters.push({ by: k, head: t.head, text: t.text, day: this.day() });
  }
  private letterText(k: FigKind): { head: string; text: string } | undefined {
    const s = this.s, r = this.r, a = this.fig(k);
    if (!a) return undefined;
    const prev = this.lastLetterBy && this.lastLetterBy !== k ? this.fig(this.lastLetterBy) : undefined;
    const reply = prev && r.chance(0.5) ? T.letter.replyTo(this.name(prev)) : "";
    const f = this.forecast();
    const pr = s.drama.priest();
    let head = "", body = "";
    switch (k) {
      case "philosoph": {
        const L = T.letter.phil;
        const qk = this.pickQuestion(), frage = r.pick(Figures.QUESTIONS[qk]!.q);
        head = r.pick(L.heads);
        const mid = r.pick(L.mids);
        const end = r.pick([pr ? L.endPriest(this.first(pr)) : L.endAsk, L.endAsk, s.drama.councils.length ? L.endCouncil : L.endVillage, this.fig("chaot") ? L.endChaot : L.endSleep]);
        body = `${reply}${frage} ${mid} ${f.short ? L.hint : ""}${end}`;
        break;
      }
      case "mathematiker": {
        const L = T.letter.math;
        head = r.pick(L.heads);
        const sup = HYPS.filter((h) => !h.truth).map((h) => ({ h, n: s.living().filter((x) => convinced(x.ideas[h.id])).length })).sort((p, q) => q.n - p.n)[0];
        body = L.body(reply, f.text, sup && sup.n >= 2 ? L.also(sup.n, sup.h.clause) : "");
        break;
      }
      case "chaot": {
        const L = T.letter.chaot;
        head = r.pick(L.heads);
        const lastC = s.drama.councils[s.drama.councils.length - 1];
        const ideas = [L.council, L.order,
          this.treasury() > 500 ? L.rich(Math.round(this.treasury())) : L.poor,
          L.rooster,
          pr ? L.priest(this.first(pr)) : L.noPriest,
          lastC ? L.voted : L.noVote,
          this.narrenfest ? L.feast : L.noFeast];
        const used = new Set(this.letters.map((l) => l.text));
        const pickNew = ideas.filter((t) => ![...used].some((u) => u.includes(t)) && !(this.counters["lastChaotLetter_" + ideas.indexOf(t)] && this.day() - this.counters["lastChaotLetter_" + ideas.indexOf(t)]! < 60));
        const idea = r.pick(pickNew.length ? pickNew : ideas);
        this.counters["lastChaotLetter_" + ideas.indexOf(idea)] = this.day();
        body = `${reply}${idea} ${r.pick(L.signoffs)}`;
        break;
      }
      case "esoteriker": {
        const L = T.letter.eso;
        const h = this.hyps.filter((x) => convinced(a.ideas[x.id])).pop();
        head = r.pick(L.heads);
        const sign = r.pick(L.signs), theme = r.pick(L.themes);
        body = L.body(reply, sign, theme, h?.text);
        break;
      }
    }
    return { head: head.startsWith(T.letter.word) ? head : T.letter.prefix(head), text: T.letter.byline(body, this.name(a)) };
  }
  /** newspaper.ts hook: add a letter to the editor to a fresh issue */
  leserbrief(issue: ZeitungIssue) {
    const r = this.r;
    let l = this.letters.shift();
    if (!l && this.letterAI && this.day() - this.letterAI.day <= 8 && this.fig(this.letterAI.by)) { l = this.letterAI; }
    this.letterAI = undefined;
    if (!l) {
      // no queued letter: now and then one of the figures writes anyway (the philosopher most often)
      const present = KINDS.filter((k) => this.fig(k) && !SEELEN_KINDS.includes(k)); // [Angel/Demon] write no letters
      if (!present.length) return;
      const k = r.weighted(present, (x) => (x === "philosoph" ? 3 : 1));
      if (!r.chance(k === "philosoph" ? 0.6 : 0.3)) return;
      const t = this.letterText(k);
      if (!t) return;
      l = { by: k, ...t, day: this.day() };
    }
    if (!this.fig(l.by)) return;
    issue.articles.push({ head: l.head, text: l.text, kind: "meinung" });
    this.lastLetterBy = l.by;
    this.fstat(l.by, "leserbrief");
    this.cnt("leserbriefe");
    this.note(l.by, `letter to the editor: ${l.head}`);
    // readers who like / dislike the writer react
    const a = this.fig(l.by)!;
    for (const x of this.adults(16)) {
      const rel = x.rel[a.info.id] ?? 0;
      if (Math.abs(rel) > 0.3 && r.chance(0.3)) this.s.remember(x, rel > 0 ? T.letter.readerLike(this.name(a)) : T.letter.readerDislike(this.name(a)));
    }
  }
  /** once a week (Sunday) the LLM may write the next letter in the figure's voice (one call per week at most) */
  private dailyLetterAI(d: number) {
    const s = this.s, ai = s.ai;
    if (!ai?.llm || d % 7 !== 6 || !ai.llm.available) return;
    const present = KINDS.filter((k) => this.fig(k) && !SEELEN_KINDS.includes(k)); // [Angel/Demon] write no letters
    if (!present.length) return;
    const q = this.letters[0];
    const k = q?.by ?? this.r.weighted(present, (x) => (x === "philosoph" ? 3 : 1));
    const a = this.fig(k);
    if (!a) return;
    const base = q ?? { ...this.letterText(k)!, by: k, day: d };
    const recent = s.chronicle.slice(-6).map((e) => `- ${e.text}`).join("\n");
    const sys = T.letter.sys;
    const user = T.letter.user(persona(s, a), FIG_DEFS[k].persona, base.text, recent);
    void ai.llm.chat(sys, user, 320, 30000, 0.8).then((txt) => {
      const t = txt.replace(/\s+/g, " ").trim();
      if (t.length < 60) return;
      this.letterAI = { by: k, head: base.head, text: T.letter.byline(t.slice(0, 700), this.name(a)), day: this.day() };
      if (q) this.letters.shift();
      this.cnt("leserbrief_ki");
    }).catch(() => { /* template letter stays */ });
  }

  // ================================================================== views
  personaLine(a: Agent): string | undefined {
    const k = this.kindOf(a);
    if (k) return FIG_DEFS[k].persona;
    const parts: string[] = [];
    for (const kk of KINDS) {
      const f = this.fig(kk);
      if (!f) continue;
      const v = a.rel[f.info.id] ?? 0;
      const role = jobLabel(FIG_DEFS[kk].job, f.info.sex);
      if (v > 0.35) parts.push(T.personaLiked(f.info.sex, role, f.info.name));
      else if (v < -0.3) parts.push(T.personaDisliked(f.info.sex, role, f.info.name));
    }
    if (this.amulet[a.info.id]) parts.push(T.personaAmulet);
    parts.push(...this.s.seelen.personaParts(a)); // [Angel/Demon] rumours about the pilgrim / the peddler
    return parts.length ? T.personaLine(a.info.name, parts.slice(0, 3).join(", ")) : undefined;
  }

  detail(a: Agent): Pick<AgentDetail, "figur" | "figurLager"> {
    const k = this.kindOf(a);
    if (k) {
      const ad = this.adults(16).filter((x) => x !== a);
      const fans = ad.filter((x) => (x.rel[a.info.id] ?? 0) > 0.3).length, foes = ad.filter((x) => (x.rel[a.info.id] ?? 0) < -0.2).length;
      return { figur: { kind: k, title: FIG_DEFS[k].title, wesen: FIG_DEFS[k].wesen, fans, foes } };
    }
    const lager: string[] = [];
    for (const kk of KINDS) {
      const f = this.fig(kk);
      if (!f) continue;
      const v = a.rel[f.info.id] ?? 0;
      if (v > 0.3) lager.push(T.followerOf(f.info.name));
      else if (v < -0.2) lager.push(T.foeOf(f.info.name));
    }
    if (this.amulet[a.info.id]) lager.push(T.wearsAmulet);
    return lager.length ? { figurLager: lager } : {};
  }

  /** god mode: send a figure now (no duplicates) */
  god(ev: GodEvent): boolean {
    if (!FIG_GODS.includes(ev)) return false;
    const k = ev.slice(4) as FigKind;
    const st = this.figs[k];
    if (!st) return true;
    if (SEELEN_KINDS.includes(k) && this.s.seelen.godSend(k)) return true; // [Angel/Demon] away → comes back now
    const a = this.fig(k);
    if (a) { this.s.addChron("misc", T.alreadyHere(a.info.name), [a.info.id], 0); return true; }
    this.arrive(k, "gott");
    return true;
  }

  /** for tests: belief diversity (mean sd over the five beliefs, adults) */
  diversity(): number {
    const ad = this.adults(16);
    let sum = 0;
    for (const b of BELIEFS) {
      const v = ad.map((x) => x.beliefs[b] ?? 0); const m = v.reduce((p, q) => p + q, 0) / Math.max(1, v.length);
      sum += Math.sqrt(v.reduce((p, q) => p + (q - m) ** 2, 0) / Math.max(1, v.length));
    }
    return r2(sum / BELIEFS.length * 100) / 100;
  }
}

const GRAIN_PRICE = 0.4; // same price as the grain wagon of server/land.ts
const TAX_STEPS = [0, 0.005, 0.01, 0.02, 0.03];
function taxStep(cur: number, dir: number) { const i = TAX_STEPS.indexOf(cur); return TAX_STEPS[Math.max(0, Math.min(TAX_STEPS.length - 1, (i < 0 ? 2 : i) + dir))]!; }
function d0(s: Sim) { return s.dayAbs(); }

