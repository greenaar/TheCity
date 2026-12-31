// TheCity — [Knowledge & Chronicle] knowledge as a process.
// Villagers observe things, form hypotheses (true natural laws of this world AND plausible
// superstitions), tell others, test them, get convinced or reject them, teach their children.
// Only TRUE ideas that living villagers are convinced of have an effect on the world.
import type { Agent, Sim } from "./sim.ts";
import { clamp } from "./rng.ts";
import { TREE, TUNING } from "./wissensbaum.ts"; // [Development] tech tree: new laws in tiers with prerequisites
import { T } from "./text/knowledge.ts";
import type { ExpPlace } from "./text/knowledge.ts";

export type Where = "forest" | "river" | "field" | "meadow" | "hills" | "smithy" | "home" | "well";
export type Effect = "health" | "food" | "wealth";

export interface Hyp {
  id: string;
  truth: boolean;
  /** statement, e.g. "Feverwort from the forest edge lowers the fever – but only after rain." */
  text: string;
  /** short label */
  short: string;
  /** declarative clause for "whether …" / "that …" */
  clause: string;
  /** what made someone think of it */
  anlass: string;
  where: Where[];
  effect?: Effect;
  /** what a test looks like */
  test: string;
  /** a convinced villager sometimes practises it (time; coins for some) */
  practice?: { intent: string; coins?: number };
  /** [Development] tier in the knowledge tree (undefined = 1) and laws that must be discovered first */
  tier?: number;
  requires?: string[];
  /** [Knowledge] one of the newer entries (gesetze.ts) */
  extra?: true;
}

const H = T.hyps;
export const HYPS: Hyp[] = [
  // ---------------------------------------------------------------- true laws of this world
  { id: "fieberkraut", truth: true, effect: "health", where: ["forest"], text: H.fieberkraut.text, short: H.fieberkraut.short, clause: H.fieberkraut.clause, anlass: H.fieberkraut.anlass,
    test: H.fieberkraut.test, practice: { intent: H.fieberkraut.intent } },
  { id: "brache", truth: true, effect: "food", where: ["field"], text: H.brache.text, short: H.brache.short, clause: H.brache.clause, anlass: H.brache.anlass,
    test: H.brache.test },
  { id: "blaupilz", truth: true, effect: "health", where: ["river"], text: H.blaupilz.text, short: H.blaupilz.short, clause: H.blaupilz.clause, anlass: H.blaupilz.anlass,
    test: H.blaupilz.test, practice: { intent: H.blaupilz.intent } },
  { id: "eichenrinde", truth: true, effect: "wealth", where: ["smithy", "forest"], text: H.eichenrinde.text, short: H.eichenrinde.short, clause: H.eichenrinde.clause, anlass: H.eichenrinde.anlass,
    test: H.eichenrinde.test },
  { id: "mondsaat", truth: true, effect: "food", where: ["field"], text: H.mondsaat.text, short: H.mondsaat.short, clause: H.mondsaat.clause, anlass: H.mondsaat.anlass,
    test: H.mondsaat.test },
  { id: "quellwasser", truth: true, effect: "health", where: ["hills"], text: H.quellwasser.text, short: H.quellwasser.short, clause: H.quellwasser.clause, anlass: H.quellwasser.anlass,
    test: H.quellwasser.test, practice: { intent: H.quellwasser.intent } },
  // ---------------------------------------------------------------- plausible, but false
  { id: "hufeisen", truth: false, where: ["home"], text: H.hufeisen.text, short: H.hufeisen.short, clause: H.hufeisen.clause, anlass: H.hufeisen.anlass,
    test: H.hufeisen.test, practice: { intent: H.hufeisen.intent, coins: 0.5 } },
  { id: "rotbeeren", truth: false, where: ["forest"], text: H.rotbeeren.text, short: H.rotbeeren.short, clause: H.rotbeeren.clause, anlass: H.rotbeeren.anlass,
    test: H.rotbeeren.test, practice: { intent: H.rotbeeren.intent } },
  { id: "brunnen", truth: false, where: ["well"], text: H.brunnen.text, short: H.brunnen.short, clause: H.brunnen.clause, anlass: H.brunnen.anlass,
    test: H.brunnen.test, practice: { intent: H.brunnen.intent } },
  { id: "kraehen", truth: false, where: ["field", "meadow"], text: H.kraehen.text, short: H.kraehen.short, clause: H.kraehen.clause, anlass: H.kraehen.anlass,
    test: H.kraehen.test, practice: { intent: H.kraehen.intent } },
  { id: "salz", truth: false, where: ["home"], text: H.salz.text, short: H.salz.short, clause: H.salz.clause, anlass: H.salz.anlass,
    test: H.salz.test, practice: { intent: H.salz.intent, coins: 1 } },
  { id: "eichenlaub", truth: false, where: ["field", "meadow"], text: H.eichenlaub.text, short: H.eichenlaub.short, clause: H.eichenlaub.clause, anlass: H.eichenlaub.anlass,
    test: H.eichenlaub.test, practice: { intent: H.eichenlaub.intent } },
  { id: "freitag", truth: false, where: ["smithy"], text: H.freitag.text, short: H.freitag.short, clause: H.freitag.clause, anlass: H.freitag.anlass,
    test: H.freitag.test },
  { id: "vollmondernte", truth: false, where: ["field"], text: H.vollmondernte.text, short: H.vollmondernte.short, clause: H.vollmondernte.clause, anlass: H.vollmondernte.anlass,
    test: H.vollmondernte.test },
];
HYPS.push(...TREE); // [Development] knowledge tree (server/wissensbaum.ts)
export const HYP = new Map(HYPS.map((h) => [h.id, h]));
/** [Development] can anybody think of this yet? (all prerequisites discovered by the village) */
export function prereqsMet(h: Hyp | undefined, discovered: readonly string[]): boolean {
  return !!h && (!h.requires?.length || h.requires.every((r) => discovered.includes(r)));
}
export const LAW_IDS = HYPS.filter((h) => h.truth).map((h) => h.id);

export interface Idea {
  conf: number;        // -1 (sure it's wrong) … 1 (sure it's right)
  tests: number;
  successes: number;
  heard: number;       // how often confirmed by others / taught
  from?: string;       // agent id it was learned from (undefined = own observation)
  since: number;       // absolute village minute
  lastTest?: number;   // absolute village minute of the last own test
  /** public experiments (before witnesses) this person has witnessed on this idea */
  seen?: number;
}

/** stance in the "what is true?" split of the village (wire values stay German) */
export type Haltung = "skeptiker" | "hueter";

export type IdeaStatus = "vermutet" | "überzeugt" | "zweifelt" | "verworfen";

export function convinced(i: Idea | undefined): boolean {
  return !!i && i.conf >= 0.85 && (i.successes >= 2 || i.heard >= 4 || (i.seen ?? 0) >= 1);
}
export function ideaStatus(i: Idea): IdeaStatus {
  if (convinced(i)) return "überzeugt";
  if (i.conf <= -0.2 || (i.tests > 0 && i.conf < 0.1)) return "verworfen";
  if (i.conf < 0.2) return "zweifelt";
  return "vermutet";
}
const MAX_IDEAS = 10;

export class Knowledge {
  /** convinced-count already announced per hypothesis (superstition / spread stories) */
  announced: Record<string, number> = {};
  private cache?: { T: number; laws: Set<string>; /** laws per effect */ n: Partial<Record<Effect, number>> };

  /** running public experiment (before witnesses), at most one at a time (not persisted) */
  exp?: { id: string; org: string; spot: { x: number; y: number }; start: number; invited: string[] };
  private expPlace: ExpPlace = "plaza";

  constructor(private sim: Sim) {}

  // ---------------------------------------------------------------- stance: sceptic vs. keeper of the old lore
  /**
   * Personality outcome, recomputed from temperament + beliefs (so experiences that move "Glaube"/"Neues"
   * can turn someone into a sceptic or a defender of the old lore).
   * Sceptic ("skeptiker"): curious, calm, not very pious → want proof, argue against superstition.
   * Keeper ("hueter"): anxious and/or pious, attached to the old ways → cling to omens, explain experiments away.
   */
  haltung(a: Agent): Haltung | undefined {
    if (this.sim.age(a) < 16) return undefined;
    const t = a.info.temperament, gl = a.beliefs.Glaube ?? 0, neu = a.beliefs.Neues ?? 0, job = a.info.job;
    const sk = 0.9 * t.curiosity + 0.7 * (1 - t.anxiety) - 0.45 * gl + 0.25 * neu + (job === "scholar" || job === "teacher" ? 0.15 : 0);
    const hu = 0.9 * t.anxiety + 0.5 * Math.max(0, gl) + 0.45 * Math.max(0, -neu) + 0.2 * t.stubbornness - 0.4 * t.curiosity + (job === "priest" ? 0.3 : 0);
    if (sk >= 1.25 && sk > hu + 0.3) return "skeptiker";
    if (hu >= 0.92 && hu > sk) return "hueter";
    return undefined;
  }
  /** has the speaker real evidence (own successful tests or a witnessed experiment)? */
  private evidence(i: Idea) { return (i.seen ?? 0) > 0 || (i.tests > 0 && i.successes / i.tests >= 0.5); }

  /** true laws some living villager is convinced of (looked up again every half hour: in a large town this is a long list) */
  knownLaws(): Set<string> {
    const s = this.sim;
    if (this.cache && s.T >= this.cache.T && s.T - this.cache.T < 30) return this.cache.laws;
    const laws = new Set<string>();
    for (const a of s.living()) for (const id in a.ideas) if (!laws.has(id) && convinced(a.ideas[id]) && HYP.get(id)?.truth) laws.add(id);
    this.cache = { T: s.T, laws, n: {} };
    return laws;
  }
  countEffect(effect: Effect) { const laws = this.knownLaws(), c = this.cache!.n; let n = c[effect]; if (n === undefined) { n = 0; for (const id of laws) if (HYP.get(id)!.effect === effect) n++; c[effect] = n; } return n; }

  convincedCount(id: string) { return this.sim.living().filter((a) => convinced(a.ideas[id])).length; }

  // ---------------------------------------------------------------- observation
  /** where is the agent, in terms of hypothesis places? */
  whereOf(a: Agent): Where | undefined {
    const s = this.sim;
    if (a.inside) {
      const b = s.bById.get(a.inside);
      if (!b) return undefined;
      if (b.kind === "smithy") return "smithy";
      if (b.kind === "house" || b.kind === "farm") return "home";
      return undefined;
    }
    const m = s.map, x = Math.floor(a.x), y = Math.floor(a.y);
    const ter = (xx: number, yy: number) => m.terrain[clamp(yy, 0, m.height - 1) * m.width + clamp(xx, 0, m.width - 1)];
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (ter(x + dx, y + dy) === "water") return "river";
    const t = ter(x, y);
    if (t === "forest") return "forest";
    if (t === "field") return "field";
    if (t === "rock" || (m.elevation[y * m.width + x] ?? 0) > 0.62) return "hills";
    if (t === "plaza") return "well";
    if (t === "meadow" || t === "grass") return "meadow";
    const wp = a.workId ? s.bById.get(a.workId) : undefined;
    if (wp?.kind === "smithy" && Math.hypot(wp.door.x - a.x, wp.door.y - a.y) < 3) return "smithy";
    return undefined;
  }

  /** called when an agent finishes exploring / working: maybe notice something */
  observe(a: Agent, boost = 1) {
    const s = this.sim, r = s.rng, t = a.info.temperament;
    if (s.age(a) < 8) return;
    const where = this.whereOf(a);
    if (!where) return;
    const cands = HYPS.filter((h) => h.where.includes(where) && !a.ideas[h.id] && (s.entw?.canThink(h) ?? prereqsMet(h, s.discovered)) && (s.entw?.isRipe(h.id) ?? true)); // [Development] only what the village is ready for
    if (!cands.length) return;
    const laws = cands.filter((h) => h.truth), more = laws.filter((h) => h.extra).length, p = 0.018 * boost * (more ? Math.min(3, laws.length / Math.max(1, laws.length - more)) : 1) /* [Knowledge] more to find, more often found: the older laws do not come later */ * (0.35 + t.curiosity) * (a.info.job === "scholar" ? 3 : 1) * (1 + Math.max(0, a.beliefs.Neues ?? 0)) * (0.6 + a.needs.curiosity);
    if (!r.chance(p)) return;
    // careful, curious people notice real patterns; anxious, pious, incurious ones see omens
    const wT = 0.6 + 0.8 * t.curiosity + 0.4 * (1 - t.anxiety) + (a.info.job === "scholar" ? 1 : 0);
    const wF = 0.5 + 0.8 * t.anxiety + 0.4 * Math.max(0, a.beliefs.Glaube ?? 0) + 0.3 * (1 - t.curiosity);
    const trues = cands.filter((h) => h.truth), falses = cands.filter((h) => !h.truth);
    const pool = !trues.length ? falses : !falses.length ? trues : r.chance(wT / (wT + wF)) ? trues : falses;
    const h = r.pick(pool);
    // [Development] higher tiers are harder to notice; research (library, ink …) and hints from travellers help
    const tier = h.tier ?? 1;
    if (tier > 1 && !r.chance(clamp((TUNING.notice[tier] ?? 0.05) * (s.entw?.mult("forschung") ?? 1) * (s.entw?.hint(h.id) ?? 1)))) return;
    // omens feel certain to the anxious and the pious; real patterns start as cautious hunches
    const conf = h.truth ? 0.25 + 0.2 * t.curiosity : 0.3 + 0.3 * t.anxiety + 0.2 * Math.max(0, a.beliefs.Glaube ?? 0);
    this.setIdea(a, h.id, { conf, tests: 0, successes: 0, heard: 0, since: s.T });
    a.needs.curiosity = clamp(a.needs.curiosity - 0.3);
    s.setEmotion(a, "curious", 0.6);
    s.remember(a, T.observedMem(h.anlass, h.clause));
    s.story(`vermutet:${a.info.id}:${h.id}`, 30, "discovery", T.suspectsStory(a.info.name, h.clause, h.anlass), [a.info.id]);
  }

  /** [Printing] has read about it: a new idea, or a stronger one */
  reads(a: Agent, id: string, w: number) {
    const i = a.ideas[id]; if (!HYP.has(id)) return;
    if (!i) this.setIdea(a, id, { conf: clamp(w * (0.7 + a.info.temperament.curiosity * 0.6), 0.15, 0.6), tests: 0, successes: 0, heard: 1, since: this.sim.T });
    else if (!convinced(i) && i.conf > -0.5) { i.conf = clamp(i.conf + w * 0.7 * (1 - i.conf), -1, 0.9); i.heard++; }
  }
  private setIdea(a: Agent, id: string, i: Idea) {
    a.ideas[id] = i;
    const x = HYP.get(id)?.extra, keys = Object.keys(a.ideas).filter((k) => HYP.get(k)?.extra === x); // [Knowledge] room for the newer entries of its own: they push no older idea out
    if (keys.length > MAX_IDEAS) {
      // forget the weakest unconvinced idea
      const drop = keys.filter((k) => !convinced(a.ideas[k])).sort((x, y) => Math.abs(a.ideas[x]!.conf) - Math.abs(a.ideas[y]!.conf))[0];
      if (drop && drop !== id) delete a.ideas[drop];
    }
  }

  // ---------------------------------------------------------------- spreading
  /** the idea a speaker would bring up with this listener, if any */
  shareable(sp: Agent, li: Agent): string | undefined {
    let best: string | undefined, bc = 0.35;
    const I = sp.ideas, O = li.ideas;
    for (const id in I) {
      const i = I[id]!; if (i.conf <= bc) continue;
      const l = O[id];
      if (l && (convinced(l) || l.conf >= i.conf - 0.15)) continue;
      best = id; bc = i.conf;
    }
    // sceptics (and anyone who has seen an idea fail) argue against what the listener believes
    const sk = this.haltung(sp) === "skeptiker";
    for (const id in I) {
      const i = I[id]!; if (i.conf > -0.25) continue;
      const l = O[id];
      if (!l || l.conf < 0.3) continue;
      const w = -i.conf + (sk ? 0.35 : 0) + ((i.seen ?? 0) > 0 ? 0.2 : 0);
      if (w > bc) { best = id; bc = w; }
    }
    return best;
  }

  /** template speech: what the speaker says about the idea */
  sayIdea(sp: Agent, id: string): string {
    const h = HYP.get(id), i = sp.ideas[id];
    if (!h) return "";
    if (!i) return h.text;
    if (i.conf < -0.2) return (i.seen ?? 0) > 0 ? T.sayDebunkSeen(h.clause)
      : i.tests > 0 ? T.sayDebunkTried(h.clause) : T.sayDebunk(h.clause);
    return convinced(i) ? h.text : i.tests > 0 ? T.sayTried(h.clause) : T.sayHunch(h.clause, h.anlass);
  }

  /** prompt text for the dialogue model */
  describeForDialogue(sp: Agent, id: string): string {
    const h = HYP.get(id), i = sp.ideas[id];
    if (!h || !i) return h?.text ?? "";
    if (i.conf < -0.2) return T.dlgDebunk(h.text, sp.info.name, (i.seen ?? 0) > 0 ? "seen" : i.tests > 0 ? "tried" : "hearsay", i.tests, this.haltung(sp) === "skeptiker");
    return T.dlgIdea(h.text, h.anlass, sp.info.name, convinced(i) ? "sure" : i.tests > 0 ? "tried" : "hunch", i.tests, i.successes);
  }

  /** rule-based openness of a listener to an idea from a speaker (0..1) */
  openness(li: Agent, sp: Agent): number {
    const t = li.info.temperament, age = this.sim.age(li);
    const trust = clamp(0.5 + 0.5 * (li.rel[sp.info.id] ?? 0));
    const open = clamp(0.45 + 0.35 * (li.beliefs.Neues ?? 0) + 0.3 * t.curiosity - 0.35 * t.stubbornness + (age < 20 ? 0.15 : age > 60 ? -0.15 : 0), 0.05, 1);
    return trust * open;
  }

  /** listener hears an idea. `p`: belief probability from JEV (undefined → rules). outcome of an LLM dialogue tilts it. */
  consider(li: Agent, sp: Agent, id: string, outcome?: string, p?: number) {
    const s = this.sim, r = s.rng;
    const si = sp.ideas[id];
    const h = HYP.get(id);
    if (!si || !h || li === sp) return;
    const m = outcome === "einigung" ? 1.3 : outcome === "streit" ? 0.4 : 1;
    let base = clamp((p ?? this.openness(li, sp)) * m);
    const l = li.ideas[id];
    const hl = this.haltung(li), debunk = si.conf < 0;
    // sceptics want evidence; defenders of the old lore like hearsay and resist being talked out of it
    if (hl === "skeptiker") base *= this.evidence(si) || debunk ? 1.15 : 0.45;
    else if (hl === "hueter") base *= debunk ? 0.3 : this.evidence(si) ? 0.8 : 1.2;
    if ((si.seen ?? 0) > 0) base *= 1.25; // "I saw it with my own eyes"
    if (l && (l.seen ?? 0) > 0 && Math.sign(l.conf) !== Math.sign(si.conf)) base *= 0.35; // … and so did I
    base = clamp(base);
    if (!l) {
      if (debunk) { // warned against an idea one never heard of: a little immunity
        if (r.chance(clamp(base * 0.6))) this.setIdea(li, id, { conf: clamp(si.conf * (0.3 + 0.4 * base), -0.6, -0.12), tests: 0, successes: 0, heard: 1, from: sp.info.id, since: s.T });
        return;
      }
      if (r.chance(clamp(base * 0.7))) {
        this.setIdea(li, id, { conf: clamp(si.conf * (0.3 + 0.5 * base), 0.15, 0.7), tests: 0, successes: 0, heard: 1, from: sp.info.id, since: s.T });
        s.remember(li, T.heardMem(sp.info.name, h.clause));
      } else {
        s.remember(li, T.heardNonsenseMem(sp.info.name, h.clause));
        // a sceptic files it under "unproven" and will argue against it later
        if (hl === "skeptiker" && !this.evidence(si)) this.setIdea(li, id, { conf: -0.15, tests: 0, successes: 0, heard: 1, from: sp.info.id, since: s.T });
      }
      return;
    }
    const before = convinced(l);
    // a conviction is only shaken by someone with own evidence against it (tried it repeatedly / saw the
    // experiment) – and only if it rests on hearsay, not on one's own successes or eyes
    const negEv = (si.seen ?? 0) > 0 || (si.tests >= 2 && si.successes / si.tests < 0.4);
    if (before && (!debunk || !negEv || l.successes > 0 || (l.seen ?? 0) > 0)) return;
    // convictions can be shaken only by someone who argues against them – and only slowly
    const k = before ? 0.14 : 0.3;
    const old = l.conf;
    l.conf = clamp(l.conf + (si.conf - l.conf) * k * base, -1, 1);
    if (!debunk) l.heard++;
    if (!before && convinced(l)) this.onConvinced(li, id);
    if (debunk && old > 0.3) {
      if (before && !convinced(l)) s.remember(li, T.pondererMem(sp.info.name, h.clause));
      // a defender who is told their lore is nonsense takes offence: the village splits over "what is true"
      if (hl === "hueter" && (outcome === "streit" || r.chance(0.35))) {
        s.setRel(li, sp, (li.rel[sp.info.id] ?? 0) - 0.05);
        s.remember(li, T.offendedMem(sp.info.name, h.clause, sp.info.sex));
        s.story(`aberstreit:${s.pair(sp, li)}`, 25, "conflict", T.offendedStory(sp.info.name, li.info.name, h.clause), [sp.info.id, li.info.id]);
      }
    }
  }

  // ---------------------------------------------------------------- testing & practice
  /** maybe start a test (or practise a conviction) instead of ordinary free time. returns true if a task was assigned */
  maybeTest(a: Agent): boolean {
    const s = this.sim, r = s.rng, t = a.info.temperament;
    if (s.age(a) < 12) return false;
    // scholars and sceptics sometimes organise a public, fair comparison instead (see below)
    if (this.maybeExperiment(a)) return true;
    // only ideas not tried in the last few days; fewer repeats per person; the more people
    // in the village have already tried an idea, the less tempting it is to try it again
    const DAY = 1440;
    const open = Object.entries(a.ideas).filter(([, i]) => i.conf > 0.2 && !convinced(i) && i.tests < 4
      && (i.lastTest === undefined || s.T - i.lastTest >= (3 + 2 * i.tests) * DAY));
    const newer = open.filter(([id]) => HYP.get(id)?.extra).length, more = newer ? Math.min(2.5, 1.15 * open.length / Math.max(1, open.length - newer)) : 1; // [Knowledge] who has more to try tries more often (and what is new tempts more, hence 1.15): no older idea waits longer
    if (open.length && r.chance(0.03 * more * (0.3 + t.curiosity) * (0.6 + a.needs.curiosity) * (a.info.job === "scholar" ? 1.5 : 1))) {
      const tried = (id: string) => s.living().reduce((n, x) => n + (x.ideas[id]?.tests ?? 0), 0);
      const w = open.map(([id, i]) => i.conf / (1 + i.tests) / (1 + 0.15 * tried(id)));
      let pickR = r.next() * w.reduce((x, y) => x + y, 0), k = 0;
      while (k < w.length - 1 && (pickR -= w[k]!) > 0) k++;
      const [id] = open[k]!;
      return this.assignAt(a, HYP.get(id)!, T.testIntent(HYP.get(id)!.clause), HYP.get(id)!.test, (x) => this.test(x, id));
    }
    const prac = Object.entries(a.ideas).filter(([id, i]) => convinced(i) && HYP.get(id)?.practice);
    if (prac.length && r.chance(0.08)) {
      const [id] = r.pick(prac);
      const h = HYP.get(id)!;
      return this.assignAt(a, h, h.practice!.intent, h.practice!.intent, (x) => {
        x.coins = Math.max(0, x.coins - (h.practice!.coins ?? 0));
        // practising lore that does nothing: now and then someone who is not a defender notices
        const xi = x.ideas[id];
        if (!h.truth && xi && this.haltung(x) !== "hueter" && r.chance(0.12)) {
          xi.conf = clamp(xi.conf - 0.12, -1, 1);
          s.remember(x, T.noticeNothingMem(h.clause));
        }
      });
    }
    return false;
  }

  private assignAt(a: Agent, h: Hyp, intentWalk: string, intentDo: string, onDone: (x: Agent) => void): boolean {
    const s = this.sim, r = s.rng;
    const { inside, outside, byKind, home } = s.taskHelpers(a);
    const where = r.pick(h.where);
    const dur = r.range(30, 70);
    const extra = { kind: "test", onDone, carryDo: (where === "forest" || where === "river" ? "herbs" : undefined) as Agent["carrying"] };
    const tiles = { forest: s.tiles.forest, river: s.tiles.river, field: s.tiles.fields, meadow: s.tiles.meadow, hills: s.tiles.hills, well: s.tiles.plaza } as const;
    if (where === "smithy") { const b = byKind("smithy"); if (!b) return false; s.assign(a, inside(b, "learning", dur, intentWalk, intentDo, extra)); return true; }
    if (where === "home") { s.assign(a, inside(home, "learning", dur, intentWalk, intentDo, extra)); return true; }
    const pool = tiles[where];
    if (!pool.length) return false;
    s.assign(a, outside(pool.slice(), "learning", dur, intentWalk, intentDo, extra));
    return true;
  }

  test(a: Agent, id: string, odds?: [number, number]): boolean { // [Guilds] odds: systematic experiments of the Collegium in the Mist; returns the result
    const s = this.sim, r = s.rng, h = HYP.get(id)!, i = a.ideas[id];
    if (!i) return false;
    const before = convinced(i);
    const ok = r.chance(h.truth ? (odds?.[0] ?? 0.7) : (odds?.[1] ?? 0.25)); // [Guilds]
    i.tests++;
    i.lastTest = s.T;
    if (ok) { i.successes++; i.conf = clamp(i.conf + (1 - i.conf) * 0.35, -1, 1); s.setEmotion(a, "joy", 0.5); }
    else {
      // anxious / pious people explain failures away ("it did not work properly because ...")
      const bias = 0.5 * a.info.temperament.stubbornness + 0.3 * a.info.temperament.anxiety + 0.2 * Math.max(0, a.beliefs.Glaube ?? 0);
      i.conf = clamp(i.conf - 0.35 * (1 - Math.min(0.75, bias)), -1, 1);
      // after several mostly failed attempts even stubborn people give up
      if (i.tests >= 3 && i.successes / i.tests < 0.4) i.conf = Math.min(i.conf, 0.05);
      if (this.haltung(a) === "skeptiker" && i.tests >= 3 && i.successes / i.tests < 0.4) i.conf = Math.min(i.conf, -0.3);
    }
    s.remember(a, T.testedMem(h.clause, ok));
    // chronicle: at most one test story per idea every 4 days (village-wide)
    s.story(`probe:${id}`, 4, "misc", T.testedStory(a.info.name, h.clause, ok), [a.info.id]);
    if (!before && convinced(i)) this.onConvinced(a, id);
    else if (!ok && i.conf < 0.1) s.story(`verwirft:${a.info.id}:${id}`, 30, "misc", T.rejectsStory(a.info.name, h.clause), [a.info.id]);
    return ok; // [Guilds]
  }

  private onConvinced(a: Agent, id: string) {
    const s = this.sim, h = HYP.get(id)!;
    const others = s.living().filter((x) => x !== a && convinced(x.ideas[id])).length;
    a.beliefs.Neues = clamp((a.beliefs.Neues ?? 0) + 0.1, -1, 1);
    s.remember(a, T.convincedMem(h.text));
    if (others > 0) return;
    if (h.truth) {
      const re = s.discovered.includes(id);
      if (!re) s.discovered.push(id);
      a.core.Neues = clamp((a.core.Neues ?? 0) + 0.15, -1, 1); // a formative experience
      s.setEmotion(a, "joy", 0.9);
      s.addChron("discovery", T.discoveredChron(a.info.name, re, h.text), [a.info.id]);
    } else {
      s.story(`ueberzeugt:${id}`, 30, "discovery", T.convincedStory(a.info.name, h.text), [a.info.id]);
    }
  }

  // ---------------------------------------------------------------- public experiments (before witnesses)
  // A scholar, teacher or sceptic invites people to a fair comparison on the plaza or at the field.
  // What one has seen with one's own eyes counts far more than hearsay – except for defenders of the
  // old lore, who explain an unwelcome result away. Village-wide cooldown, per-idea cooldown and at
  // most 4 experiments per idea (stored in `announced` under expT:/expN:/expLast so saves stay compatible).
  private static FREE = new Set(["plaza", "home_out", "home", "visit", "idle", "drink", "explore", "play"]);

  maybeExperiment(a: Agent): boolean {
    const s = this.sim, r = s.rng, t = a.info.temperament, DAY = 1440;
    if (this.exp && s.T - this.exp.start > 360) this.exp = undefined; // organiser got distracted: experiment off
    if (this.exp || s.age(a) < 18) return false;
    const h = s.hour();
    if (h < 9 || h > 16 || s.T - (this.announced["expLast"] ?? -1e9) < 5 * DAY) return false;
    const job = a.info.job, st = this.haltung(a);
    if (!(job === "scholar" || job === "teacher" || st === "skeptiker" || (t.curiosity > 0.6 && t.anxiety < 0.45))) return false;
    if (!r.chance(0.05 * (0.5 + t.curiosity) * (job === "scholar" ? 2 : 1))) return false;
    // what is contested? many believe it, many don't – and the organiser has a stake in it
    const L = s.living().filter((x) => s.age(x) >= 14);
    let best: Hyp | undefined, bw = 0.05;
    for (const hy of HYPS) {
      const n = this.announced["expN:" + hy.id] ?? 0, last = this.announced["expT:" + hy.id] ?? -1e9;
      if (n >= 4 || s.T - last < 25 * DAY) continue;
      const bel = L.filter((x) => (x.ideas[hy.id]?.conf ?? 0) > 0.5).length / Math.max(1, L.length);
      // one's own idea – or the talk of the village
      const mine = a.ideas[hy.id] ?? (bel > 0.3 ? { conf: 0, tests: 0, successes: 0, heard: 0, since: s.T } as Idea : undefined);
      if (!mine) continue;
      const contested = 4 * bel * (1 - bel);
      // sceptics want to debunk lore they doubt; the curious want to prove what they suspect
      const stake = mine.conf < 0.3 ? (st === "skeptiker" ? 1.3 : 0.5) * (0.3 + bel) : (convinced(mine) ? 0.5 : 0.9) * (1.2 - bel);
      const w = (0.25 + contested) * stake / (1 + n);
      if (w > bw) { bw = w; best = hy; }
    }
    if (!best) return false;
    const hy = best;
    const pool = hy.where.some((w) => w === "field" || w === "meadow") && s.tiles.fields.length ? s.tiles.fields : s.tiles.plaza;
    const spot = r.pick(pool);
    const { outside } = s.taskHelpers(a);
    this.exp = { id: hy.id, org: a.info.id, spot, start: s.T, invited: [] };
    this.announced["expLast"] = s.T;
    this.expPlace = pool === s.tiles.plaza ? "plaza" : "field";
    s.assign(a, outside([spot], "learning", 110, T.expInvite(this.expPlace), T.expDo(hy.clause),
      { kind: "versuch", noTalk: true, onDone: (x) => this.finishExperiment(x) }));
    // invite witnesses: friends, neighbours, the curious – and those who hold strong opinions on it
    const cands = s.living().filter((x) => x !== a && s.age(x) >= 12 && (!x.task || Knowledge.FREE.has(x.task.kind)) && x.convId === undefined);
    const score = (x: Agent) => {
      const d = Math.hypot(x.x - spot.x, x.y - spot.y);
      const i = x.ideas[hy.id];
      return (a.rel[x.info.id] ?? 0) + 0.6 * x.info.temperament.curiosity + (i ? 0.4 * Math.abs(i.conf) : 0) + (this.haltung(x) ? 0.3 : 0) - d / 40 + 0.3 * r.next();
    };
    cands.sort((p, q) => score(q) - score(p));
    for (const x of cands.slice(0, r.int(5, 9))) {
      const ho = s.taskHelpers(x).outside;
      // (long enough to outlast the organiser's walk; finishExperiment() releases them)
      s.assign(x, ho(s.neighbourTiles(spot, 2), "idle", 240, T.expGoes(s.first(a)), T.expWatches(s.first(a)), { kind: "watch", noTalk: true }));
      this.exp.invited.push(x.info.id);
    }
    s.remember(a, T.expWishMem(hy.clause));
    return true;
  }

  finishExperiment(org: Agent) {
    const s = this.sim, r = s.rng, ex = this.exp;
    this.exp = undefined;
    if (!ex || ex.org !== org.info.id) return;
    // release the invited witnesses
    for (const id of ex.invited) { const x = s.agents.get(id); if (x?.task?.kind === "watch" && x.task.until !== undefined) x.task.until = s.T + 5; }
    const h = HYP.get(ex.id)!, place = this.expPlace;
    const witnesses = s.living().filter((x) => x !== org && s.age(x) >= 8 && !x.inside && Math.hypot(x.x - ex.spot.x, x.y - ex.spot.y) < (ex.invited.includes(x.info.id) ? 10 : 7));
    if (witnesses.length < 3) {
      this.announced["expLast"] = s.T - 2 * 1440; // try again sooner
      s.remember(org, T.expNobodyMem(h.clause));
      s.story(`versuchleer:${org.info.id}`, 30, "misc", T.expNobodyStory(org.info.name, place, h.clause), [org.info.id]);
      return;
    }
    this.announced["expT:" + h.id] = s.T;
    this.announced["expN:" + h.id] = (this.announced["expN:" + h.id] ?? 0) + 1;
    // a fair comparison is far more reliable than a private try (true: 88 %, false: 7 % "works" by chance)
    const odds = s.figures?.experimentOdds(org, witnesses) ?? [0.88, 0.07]; // [Figures] a master of reckoning counting along makes it more reliable
    const ok = r.chance(h.truth ? odds[0] : odds[1]);
    const converted: Agent[] = [], deniers: Agent[] = [], shaken: Agent[] = [];
    const apply = (w: Agent, ev: number) => {
      let i = w.ideas[h.id];
      if (!i) { this.setIdea(w, h.id, { conf: 0, tests: 0, successes: 0, heard: 0, from: org.info.id, since: s.T }); i = w.ideas[h.id]; }
      if (!i) return;
      const before = i.conf, wasConv = convinced(i), st = this.haltung(w);
      let k = ev * (st === "skeptiker" ? 1.2 : 1);
      const contradicts = ok ? before < -0.1 : before > 0.4;
      if (contradicts && st === "hueter") k *= 0.25;
      else if (contradicts) k *= 1 - 0.45 * w.info.temperament.stubbornness;
      if (contradicts && i.successes > 0) k *= 0.5; // own experience weighs against one afternoon
      i.conf = clamp(i.conf + ((ok ? 1 : -0.85) - i.conf) * clamp(k), -1, 1);
      i.seen = (i.seen ?? 0) + 1;
      if (!wasConv && convinced(i)) { this.onConvinced(w, h.id); converted.push(w); }
      else if (!ok && before > 0.4 && i.conf < 0.2) shaken.push(w);
      else if (contradicts && st === "hueter") deniers.push(w);
      s.remember(w, ok ? T.expSawMem(org.info.name, h.text)
        : contradicts && st === "hueter" ? T.expHokusMem(org.info.name, h.clause)
        : T.expNotTrueMem(org.info.name, h.clause));
      s.setEmotion(w, contradicts && st === "hueter" ? "anger" : "curious", 0.5);
    };
    for (const w of witnesses) apply(w, s.age(w) < 14 ? 0.55 : 0.7);
    apply(org, 0.85);
    org.beliefs.Neues = clamp((org.beliefs.Neues ?? 0) + 0.05, -1, 1);
    for (const w of witnesses) if (this.haltung(w) !== "hueter") w.beliefs.Neues = clamp((w.beliefs.Neues ?? 0) + 0.02, -1, 1);
    if (!ok && !h.truth) { this.announced["debunkH"] = HYPS.indexOf(h); this.announced["debunkT"] = s.T; }
    const names = (xs: Agent[], n = 2) => T.nameList(xs.slice(0, n).map((x) => x.info.name), xs.length);
    const n = witnesses.length;
    let txt = r.pick(T.expTitles.map((f) => f(org.info.name, place, h.clause, n))) + " ";
    txt += ok ? r.pick(T.expOk) : r.pick(T.expNo);
    if (converted.length) txt += T.expConverted(names(converted), converted.length);
    if (shaken.length) txt += T.expShaken(names(shaken), shaken.length);
    if (deniers.length) txt += T.expDeniers(names(deniers), deniers.length);
    s.addChron("discovery", txt, [org.info.id, ...converted.slice(0, 2).map((x) => x.info.id), ...deniers.slice(0, 1).map((x) => x.info.id)], 8);
    // the result splits the village: a defender and a sceptic clash on the spot
    const den = deniers[0], sk = witnesses.find((x) => this.haltung(x) === "skeptiker") ?? (this.haltung(org) === "skeptiker" ? org : undefined);
    if (den && sk) {
      s.setRel(den, sk, (den.rel[sk.info.id] ?? 0) - 0.08); s.setRel(sk, den, (sk.rel[den.info.id] ?? 0) - 0.05);
      s.story(`versuchstreit:${h.id}`, 20, "conflict", T.expClashStory(sk.info.name, den.info.name, s.first(den), s.first(sk)), [sk.info.id, den.info.id]);
    }
    const pr = s.priests[0];
    if (pr && pr.alive && !ok && !h.truth && this.haltung(pr) === "hueter") s.remember(pr, T.expPriestMem(org.info.name));
  }

  /** current sermon hint from the knowledge debate (for the chronicle / newspaper); undefined = none */
  sermonHint(): { key: string; text: string } | undefined {
    const s = this.sim, pr = s.priests[0];
    if (!pr) return undefined;
    const deb = HYPS[this.announced["debunkH"] ?? -1];
    if (deb && s.T - (this.announced["debunkT"] ?? -1e9) < 14 * 1440 && this.haltung(pr) === "hueter")
      return { key: "versuch-warn", text: T.sermonWarn(deb.clause) };
    if (s.T - (this.announced["expLast"] ?? -1e9) < 10 * 1440 && (pr.beliefs.Neues ?? 0) > 0.3)
      return { key: "verstand", text: T.sermonPraise };
    return undefined;
  }

  // ---------------------------------------------------------------- daily: teaching, forgetting, church, stories
  daily() {
    const s = this.sim, r = s.rng;
    const living = s.living();
    const kids = living.filter((k) => (k.info.job === "child" && s.age(k) >= 6) || (s.age(k) < 15 && !!k.life?.apprentice)); // [Development] young apprentices still go to school in the morning
    const lehre = s.entw?.mult("lehre") ?? 1; // [Development] school house, paper, library, type
    const teachers = living.filter((t) => t.info.job === "teacher" || t.info.job === "scholar");
    const teach = (from: Agent, to: Agent, chance: number, lo: number) => {
      const conv = Object.keys(from.ideas).filter((k) => convinced(from.ideas[k]));
      // a sceptic also warns against lore ("That is superstition, children")
      const warn = this.haltung(from) === "skeptiker" ? Object.keys(from.ideas).filter((k) => { const i = from.ideas[k]!; return i.conf <= -0.3 && ((i.seen ?? 0) > 0 || (i.tests >= 2 && i.successes / i.tests < 0.4)); }) : [];
      if (!(conv.length + warn.length) || !r.chance(chance)) return;
      const id = r.pick([...conv, ...warn]);
      if (r.chance(0.25)) return; // something gets lost in teaching
      const l = to.ideas[id];
      if (warn.includes(id)) {
        if (!l) this.setIdea(to, id, { conf: -0.3 - 0.3 * r.next(), tests: 0, successes: 0, heard: 1, from: from.info.id, since: s.T });
        else l.conf = clamp(l.conf + (-0.6 - l.conf) * 0.25, -1, 1);
        return;
      }
      if (!l) this.setIdea(to, id, { conf: lo + 0.3 * r.next(), tests: 0, successes: 0, heard: 2, from: from.info.id, since: s.T });
      else if (!convinced(l)) {
        l.conf = clamp(l.conf + (0.95 - l.conf) * 0.3, -1, 1); l.heard++;
        if (convinced(l)) this.onConvinced(to, id);
      }
    };
    for (const k of kids) {
      for (const t of teachers) teach(t, k, Math.min(0.9, 0.35 * lehre) / Math.max(1, teachers.length), 0.55);
      for (const pid of k.info.parents) { const p = s.agents.get(pid); if (p?.alive) teach(p, k, Math.min(0.5, 0.12 * Math.sqrt(lehre)), 0.5); }
      const m = k.life?.apprentice?.masterId ? s.agents.get(k.life.apprentice.masterId) : undefined; // [Development] the master teaches the apprentice
      if (m?.alive) teach(m, k, Math.min(0.6, 0.2 * lehre), 0.55);
    }
    // the priest's attitude to novelty colours how the faithful treat unproven ideas
    const priestNeues = s.priests[0]?.beliefs.Neues ?? 0;
    for (const a of living) {
      for (const [id, i] of Object.entries(a.ideas)) {
        if (convinced(i)) continue;
        if (priestNeues < 0 && (a.beliefs.Glaube ?? 0) > 0.4) i.conf -= 0.02 * -priestNeues;
        // untested hunches fade — except for the anxious and the pious, who cling to omens
        if (i.tests === 0 && !i.seen) {
          if (i.conf > 0) i.conf += (a.info.temperament.anxiety > 0.6 || (a.beliefs.Glaube ?? 0) > 0.6) && i.conf > 0.3 ? 0.012 : -0.008;
          else i.conf = Math.min(0, i.conf + 0.003); // doubts fade too, slowly
        }
        if (Math.abs(i.conf) < 0.04 && i.tests === 0) delete a.ideas[id];
      }
    }
    // Sunday: a priest who defends the old ways preaches against "tempting God with experiments"
    const pr = s.priests[0];
    const deb = HYPS[this.announced["debunkH"] ?? -1];
    if (s.isSunday() && pr && deb && s.T - (this.announced["debunkT"] ?? -1e9) < 14 * 1440 && this.haltung(pr) === "hueter") {
      for (const a of living) {
        const i = a.ideas[deb.id];
        if (!i || a === pr || (a.beliefs.Glaube ?? 0) < 0.45 || this.haltung(a) === "skeptiker" || i.conf < -0.4) continue;
        i.conf = clamp(i.conf + 0.12, -1, 1);
        if (r.chance(0.3)) s.remember(a, T.sundayMem(pr.info.name, deb.clause));
      }
    }
    // stories: how far an idea has spread
    const spread = new Map<string, number>(); for (const a of living) for (const id in a.ideas) if (convinced(a.ideas[id])) spread.set(id, (spread.get(id) ?? 0) + 1); // [Performance] one census for all ideas
    for (const h of HYPS) {
      const n = spread.get(h.id) ?? 0;
      const last = this.announced[h.id] ?? 0;
      if (n >= 3 && n >= last + 3) {
        this.announced[h.id] = n;
        if (h.truth) s.story(`verbreitet:${h.id}`, 10, "discovery", T.spreadStory(n, h.clause), []);
        else s.story(`aberglaube:${h.id}`, 10, "misc", T.superstitionStory(n, h.clause), []);
      } else if (n < last - 3) this.announced[h.id] = n;
    }
  }

  /** chronicle when knowledge dies with someone */
  onDeath(a: Agent) {
    const s = this.sim;
    for (const [id, i] of Object.entries(a.ideas)) {
      const h = HYP.get(id);
      if (!h?.truth || !convinced(i)) continue;
      if (s.living().some((x) => convinced(x.ideas[id]))) continue;
      if (s.gilden?.inBook(id)) { s.story(`buch_erhalten:${id}`, 60, "discovery", T.keptInBookStory(a.info.name, h.short), [a.info.id], 0); continue; } // [Guilds]
      s.addChron("event", T.lostChron(a.info.name, h.short), [a.info.id], 0);
    }
  }

  // ---------------------------------------------------------------- views
  private seen?: { T: number; v: ReturnType<Knowledge["count"]> };
  /** [Performance] five ticks a second need no new census each */
  stats() { const T = this.sim.T; if (!this.seen || T < this.seen.T || T - this.seen.T >= 10) this.seen = { T, v: this.count() }; return this.seen.v; }
  private count() {
    const living = this.sim.living();
    // [Performance] everybody's ideas are looked through once, not once per idea
    const L = living.filter((a) => this.sim.age(a) >= 12), n = Math.max(1, L.length), sure = new Map<string, number>(), grown = new Map<string, number>(), some = new Set<string>(), old = new Set(L); let hyp = 0, sup = 0;
    for (const a of living) for (const id in a.ideas) { const i = a.ideas[id]!; if (i.conf > 0.2) some.add(id); if (convinced(i)) { sure.set(id, (sure.get(id) ?? 0) + 1); if (old.has(a)) grown.set(id, (grown.get(id) ?? 0) + 1); } }
    for (const h of HYPS) { const conv = sure.get(h.id) ?? 0; if (!h.truth && conv >= 2) sup++; if (!conv && some.has(h.id)) hyp++; }
    // spread: average share of villagers (12+) convinced of a true law vs. of a false idea; the two camps
    const share = (truth: boolean) => { const hs = HYPS.filter((h) => h.truth === truth); return hs.reduce((x, h) => x + (grown.get(h.id) ?? 0) / n, 0) / hs.length; };
    let skeptiker = 0, hueter = 0;
    for (const a of living) { const h = this.haltung(a); if (h === "skeptiker") skeptiker++; else if (h === "hueter") hueter++; }
    return { knowledge: this.knownLaws().size, hypotheses: hyp, superstitions: sup,
      truthSpread: Math.round(share(true) * 100) / 100, superstitionSpread: Math.round(share(false) * 100) / 100, skeptiker, hueter };
  }

  detail(a: Agent) {
    return Object.entries(a.ideas)
      .map(([id, i]) => ({ id, text: HYP.get(id)?.text ?? id, conf: Math.round(i.conf * 100) / 100, status: ideaStatus(i), tests: i.tests, successes: i.successes, truth: HYP.get(id)?.truth }))
      .sort((x, y) => y.conf - x.conf);
  }

  /** extra fields for the agent panel (AgentDetail) */
  detailExtra(a: Agent): { haltung?: Haltung } {
    const h = this.haltung(a);
    return h ? { haltung: h } : {};
  }

  /** one line for the persona text */
  personaLine(a: Agent): string | undefined {
    const conv = Object.keys(a.ideas).filter((k) => convinced(a.ideas[k])).map((k) => HYP.get(k)!.short);
    const hunch = Object.entries(a.ideas).filter(([, i]) => !convinced(i) && i.conf > 0.2).map(([k]) => HYP.get(k)!.short);
    const parts: string[] = [];
    if (conv.length) parts.push(T.personaConvinced(conv.slice(0, 3).join("; ")));
    if (hunch.length) parts.push(T.personaHunch(hunch.slice(0, 3).join("; ")));
    const rej = Object.entries(a.ideas).filter(([, i]) => i.conf <= -0.25).map(([k]) => HYP.get(k)!.short);
    if (rej.length) parts.push(T.personaRejected(rej.slice(0, 3).join("; ")));
    const st = this.haltung(a);
    if (st === "skeptiker") parts.push(T.personaSkeptic);
    else if (st === "hueter") parts.push(T.personaHueter);
    return parts.length ? parts.join(". ") + "." : undefined;
  }

  /** migrate old saves: laws → ideas */
  migrate(a: Agent & { laws?: string[] }) {
    if (!a.ideas) a.ideas = {};
    for (const l of a.laws ?? []) if (HYP.has(l)) a.ideas[l] = { conf: 1, tests: 2, successes: 2, heard: 0, since: this.sim.T };
    delete a.laws;
  }
}
