// TheCity — "Life": life goals, immigration & emigration, apprenticeship & new trades, festivals & joy, money flows & envy.
//
// Everything lives in this module; sim.ts only calls a handful of clearly marked hooks:
//   preDecide(a)  – scheduled feasts/festivals, night watch shifts (before "sleep" in decide())
//   freeTime(a)   – free time: a step towards a life goal (the AI decides goal step vs. ordinary leisure)
//   workplaceFor / workTask – the new jobs (healer, hunter, weaver, night watchman)
//   moodBonus(a)  – bounded positive "joy/contentment" (minus bitterness/envy) added to the mood target
//   hazardMult(a) – healers lower the death hazard
//   daily()       – goals, apprenticeships, arrivals/departures, festivals, money flows, envy
//   onMarry / onBirth / onDeath – weddings with feast + dowry, birth celebrations, goals of the bereaved
//   detail(a)     – goals + life notes for the agent panel; save()/load() for persistence
// Other modules may read: nightWatch(), hunters(), standing(a), goalsOf(a), masters, arrive().
import { C } from "./text/chronist.ts";
import { DAYS_PER_YEAR, MINUTES_PER_DAY, type Activity, type Building, type GoalView, type Job, type Temperament } from "../shared/protocol.ts";
import { TUNING } from "./wissensbaum.ts"; // [Development]
import type { Agent, Sim } from "./sim.ts";
import { clamp } from "./rng.ts";
import { astar } from "./astar.ts";
import { HYP, convinced } from "./knowledge.ts";
import { JOB_LABEL, STRANGER_SURNAMES } from "./speech.ts";
import { T as TX, type ArrivalWhere } from "./text/life.ts";
import { T as SIM } from "./text/sim.ts";
import { houseFamily, houseName, newHouseName } from "./world.ts";

type Task = Parameters<Sim["assign"]>[1];
interface Pt { x: number; y: number }

// ---------------------------------------------------------------- data

export type GoalKind = "familie" | "kind" | "haus" | "meister" | "reich" | "entdecken" | "ansehen" | "rache" | "fromm" | "welt";
export type GoalState = "aktiv" | "erreicht" | "gescheitert" | "aufgegeben";

export interface Goal {
  kind: GoalKind;
  state: GoalState;
  /** dayAbs when taken up / deadline */
  since: number; until: number;
  progress: number;          // 0..1
  /** partner / rival / job / house id, depending on kind */
  target?: string;
  /** baseline (standing, convinced ideas, coins …) when the goal was taken up */
  base?: number;
  /** goal value (coins for "reich", standing for "ansehen") */
  aim?: number;
  steps: number;
  ended?: number;
  note?: string;
}

export interface LifeAgent {
  goals: Goal[];
  /** decaying positive feelings from events (festivals, wedding, birth, achieved goals …) */
  joy: number;
  /** decaying bitterness (failed goals, envy, losses) */
  bitter: number;
  /** contentment from the life situation (partner, children, friends, home …), recomputed daily */
  content: number;
  /** envy level 0..1 and the person envied most */
  envy: number; envyOf?: string;
  /** craft skill in the current job 0..1 */
  skill: number;
  apprentice?: { job: Job; masterId?: string; until: number };
  /** consecutive unhappy days (→ maybe leaving the village) */
  unhappy: number;
  arrived?: number;
  /** no new goal before this dayAbs */
  goalCool?: number;
  /** pending AI decision (apprenticeship / leaving) */
  asking?: boolean;
  /** has had an apprenticeship (or decided against one) */
  trained?: boolean;
  /** dayAbs when a goal kind was last achieved (no immediate repeat) */
  doneKinds?: Partial<Record<GoalKind, number>>;
}

interface Project { ownerId: string; x: number; y: number; w: number; h: number; progress: number; started: number; name: string }
interface Pending { at: number; kind: "fest" | "hochzeit" | "geburt"; ids: string[]; name?: string; until?: number }

export interface LifeSave {
  nextArrival: number;
  festDone: Record<string, number>;
  masters: Record<string, string>;
  projects: Project[];
  pending: Pending[];
  lastDeparture: number;
  lastPurchase?: number;
  lastPilgrim?: number;
  counters: Record<string, number>;
}

// ---------------------------------------------------------------- constants

/** jobs that have a master title */
const CRAFTS: Job[] = ["farmer", "woodcutter", "miller", "baker", "smith", "weaver", "hunter", "healer"];
export const MASTER_DE: Partial<Record<Job, [string, string]>> = TX.masters; // [Monthly report] exported (master titles in the world language, masculine/feminine)
/** fallback master title when a job has none */
export const MASTER_FALLBACK = TX.masterFallback;
const masterTitle = (job: Job, female: boolean) => MASTER_DE[job]?.[female ? 1 : 0] ?? MASTER_FALLBACK;
const NEW_JOBS: Job[] = ["healer", "hunter", "weaver", "watchman"];

/** festivals on the village calendar (day of year, 0-based); names and texts are in the text table, keyed by id */
const FESTE: { id: string; day: number }[] = [
  { id: "fruehling", day: 30 },
  { id: "sommer", day: 150 },
  { id: "ernte", day: 200 },
  { id: "kirchweih", day: 250 },
  { id: "licht", day: 320 },
];

const joyCap = 0.45, bitterCap = 0.4;

// ---------------------------------------------------------------- module

export class Life {
  nextArrival = -1;
  festDone: Record<string, number> = {};
  masters: Record<string, string> = {};
  projects: Project[] = [];
  pending: Pending[] = [];
  lastDeparture = -999;
  lastPurchase = -999;
  lastPilgrim = -999;
  counters: Record<string, number> = {};
  private nextPendingAt = Infinity;
  /** village-wide cooldowns for frequent story kinds (dayAbs; not persisted) */
  private storyCool: Record<string, number> = {};
  private patrolTiles?: Pt[];
  private medianCache = { day: -1, v: 0 };

  constructor(private sim: Sim) {}

  // ------------------------------------------------------------ helpers
  private get r() { return this.sim.rng; }
  private cnt(k: string, n = 1) { this.counters[k] = (this.counters[k] ?? 0) + n; }
  private female(a: Agent) { return a.info.sex === "f"; }
  private day() { return this.sim.dayAbs(); }
  private adults() { return this.sim.living().filter((a) => this.sim.age(a) >= 16); }
  private jobName(job: Job, a?: Agent) { return TX.jobName(JOB_LABEL[job] ?? job, a?.info.sex === "f"); }

  ensure(a: Agent): LifeAgent {
    if (a.life) return a.life;
    const age = this.sim.age(a);
    const yrs = Math.max(0, age - 16);
    a.life = {
      goals: [], joy: 0, bitter: 0, content: 0, envy: 0, unhappy: 0,
      skill: clamp(0.12 + yrs * 0.022 + this.r.gauss() * 0.06, 0.02, 0.9),
    };
    return a.life;
  }

  addJoy(a: Agent, v: number) { const l = this.ensure(a); l.joy = clamp(l.joy + v, -0.2, joyCap); }
  addBitter(a: Agent, v: number) { const l = this.ensure(a); l.bitter = clamp(l.bitter + v, 0, bitterCap); }

  medianCoins(): number {
    const d = this.day();
    if (this.medianCache.day === d) return this.medianCache.v;
    const c = this.adults().map((a) => a.coins).sort((p, q) => p - q);
    const v = c.length ? c[Math.floor(c.length / 2)]! : 0;
    this.medianCache = { day: d, v };
    return v;
  }

  /** village treasury of the Drama module, if it exists */
  private treasury(n: number): boolean {
    const s = this.sim as unknown as Record<string, unknown>;
    for (const k of ["kasse", "treasury", "gemeinschaftskasse"]) {
      if (typeof s[k] === "number") { (s as Record<string, number>)[k] = (s[k] as number) + n; return true; }
      const o = s[k] as Record<string, unknown> | undefined;
      if (o && typeof o === "object" && typeof o.coins === "number") { o.coins = (o.coins as number) + n; return true; }
    }
    const d = s.drama as Record<string, unknown> | undefined;
    if (d && typeof d === "object") {
      for (const k of ["kasse", "treasury"]) if (typeof d[k] === "number") { (d as Record<string, number>)[k] = (d[k] as number) + n; return true; }
    }
    return false;
  }
  /** village rule "strangers allowed" (village council in the Drama module); default allowed */
  private strangersAllowed(): boolean {
    const d = (this.sim as unknown as Record<string, any>).drama;
    if (d && typeof d.strangersAllowed === "function") return !!d.strangersAllowed();
    return true;
  }
  /** grudge 0..1: feud strength from the Drama module if present, else from relationship values */
  private grudge(a: Agent, b: Agent): number {
    const d = (this.sim as unknown as Record<string, any>).drama;
    const f = d?.feuds?.[this.sim.pair(a, b)];
    const fromRel = clamp(-(a.rel[b.info.id] ?? 0) - 0.3, 0, 1) / 0.7;
    return typeof f?.g === "number" ? Math.max(f.g, fromRel) : fromRel;
  }

  // ------------------------------------------------------------ public read API (for other modules)
  goalsOf(a: Agent) { return a.life?.goals.filter((g) => g.state === "aktiv") ?? []; }
  /** how well the village thinks of a (mean affinity of other adults, −1..1) */
  standing(a: Agent): number {
    let s = 0, n = 0;
    for (const o of this.sim.living()) { if (o === a || this.sim.age(o) < 16) continue; s += o.rel[a.info.id] ?? 0; n++; }
    return n ? s / n : 0;
  }
  hunters() { return this.sim.living().filter((a) => a.info.job === "hunter"); }
  /** 0..0.7: protection against theft/fire at night through a watchman on duty */
  nightWatch(): number {
    const h = this.sim.hour();
    if (h < 21 && h >= 5) return 0;
    const on = this.sim.living().filter((a) => a.info.job === "watchman" && (a.task?.kind === "patrol" || a.task?.kind === "wachstube")).length;
    return Math.min(0.7, (on ? Math.min(0.7, 0.5 + 0.2 * (on - 1)) : 0) + (this.sim.entw?.nightBonus() ?? 0)); // [Development] lanterns, wall
  }

  // ------------------------------------------------------------ persistence
  save(): LifeSave {
    return { nextArrival: this.nextArrival, festDone: this.festDone, masters: this.masters, projects: this.projects, pending: this.pending, lastDeparture: this.lastDeparture, lastPurchase: this.lastPurchase, lastPilgrim: this.lastPilgrim, counters: this.counters };
  }
  load(s?: Partial<LifeSave>) {
    this.nextArrival = s?.nextArrival ?? -1;
    this.festDone = s?.festDone ?? {};
    this.masters = s?.masters ?? {};
    this.projects = s?.projects ?? [];
    this.pending = s?.pending ?? [];
    this.lastDeparture = s?.lastDeparture ?? -999;
    this.lastPurchase = s?.lastPurchase ?? -999;
    this.lastPilgrim = s?.lastPilgrim ?? -999;
    this.counters = s?.counters ?? {};
    this.nextPendingAt = Math.min(Infinity, ...this.pending.map((p) => p.at));
  }

  // ------------------------------------------------------------ mood
  /** bounded positive component of the mood target (called every step → cheap) */
  moodBonus(a: Agent): number {
    const l = a.life;
    if (!l) return 0;
    let v = l.content + l.joy - l.bitter;
    // warm summer evenings outdoors
    if (!a.inside) {
      const h = (this.sim.T % MINUTES_PER_DAY) / 60;
      if (h >= 18 && h < 21.5 && this.sim.season() === "summer") v += 0.08;
    }
    return clamp(v, -0.35, 0.6);
  }

  /** contentment from the life situation; recomputed daily */
  /** [Performance] living children per person, counted once a moment for everybody */
  private broodCache?: { T: number; heads: number; n: Map<string, number> };
  private brood() { const s = this.sim, heads = s.heads(), c = this.broodCache; if (c && c.T === s.T && c.heads === heads) return c.n; const n = new Map<string, number>(); for (const k of s.living()) for (const p of new Set(k.info.parents)) n.set(p, (n.get(p) ?? 0) + 1); this.broodCache = { T: s.T, heads, n }; return n; }
  private contentment(a: Agent): number {
    const s = this.sim, l = this.ensure(a);
    const age = s.age(a);
    const friends = Object.entries(a.rel).filter(([id, v]) => v > 0.4 && s.agents.get(id)?.alive).length;
    const home = s.bById.get(a.info.homeId);
    const residents = (home?.residents ?? []).filter((id) => s.agents.get(id)?.alive).length;
    if (age < 14) {
      const parents = a.info.parents.filter((p) => { const x = s.agents.get(p); return x?.alive && x.info.homeId === a.info.homeId; }).length;
      const sibs = (home?.residents ?? []).filter((id) => { const x = s.agents.get(id); return x && x !== a && x.alive && s.age(x) < 16; }).length;
      return 0.1 + parents * 0.08 + Math.min(0.09, sibs * 0.03) + Math.min(0.08, friends * 0.03);
    }
    let c = 0;
    const sp = a.spouse ? s.agents.get(a.spouse) : undefined;
    if (sp?.alive) c += clamp(0.06 + s.mutual(a, sp) * 0.1, -0.05, 0.15);
    c += Math.min(0.12, (this.brood().get(a.info.id) ?? 0) * 0.045);
    c += Math.min(0.12, friends * 0.03);
    if (!home || home.kind !== "house") c -= 0.05;           // lodging in the tavern
    else if (residents > 6) c -= 0.03;                     // crowded
    else c += 0.02;
    const active = l.goals.filter((g) => g.state === "aktiv");
    if (active.length) c += 0.06 * Math.max(...active.map((g) => g.progress));
    const med = this.medianCoins();
    if (a.coins < 5 && age >= 18) c -= 0.06;
    else if (med > 0 && a.coins > med) c += 0.03;
    c -= 0.12 * l.envy;
    if (a.info.job === "elder" && friends === 0 && !sp?.alive) c -= 0.05;
    return c;
  }

  // ------------------------------------------------------------ decision hooks
  /** called from decide() before the sleep check: scheduled events, night shift */
  preDecide(a: Agent): boolean {
    const s = this.sim;
    if (s.T >= this.nextPendingAt) this.runPending();
    if (a.info.job === "watchman") return this.watchShift(a);
    return false;
  }

  /** free time: maybe a step towards a life goal. true = a task was assigned (or the AI is deciding) */
  freeTime(a: Agent): boolean {
    const s = this.sim, r = this.r;
    if (s.age(a) < 14 || a.info.job === "child") return false;
    const l = a.life;
    if (!l) return false;
    const goals = l.goals.filter((g) => g.state === "aktiv" && this.stepDesc(a, g));
    if (!goals.length) return false;
    const g = r.pick(goals);
    const t = a.info.temperament;
    const drive = 0.07 + 0.09 * t.stubbornness + 0.04 * t.curiosity + (s.isSunday() ? 0.08 : 0) - (a.needs.social > 0.7 ? 0.05 : 0);
    if (!r.chance(drive)) return false;
    const desc = this.stepDesc(a, g)!;
    if (s.ai) {
      const asked = s.ai.choose(a, TX.freeIntent(this.female(a)),
        TX.freePrompt(a.info.name, this.female(a), this.goalText(a, g), Math.round(g.progress * 100)),
        { ziel: desc, frei: TX.freeOptionIdle },
        (k) => { if (k === "frei" || (k === undefined && !r.chance(0.6))) s.leisure(a); else if (!this.goalStep(a, g)) s.leisure(a); });
      if (asked) return true;
    }
    return this.goalStep(a, g);
  }

  // ------------------------------------------------------------ new jobs
  workplaceFor(job: Job, a?: Agent): string | undefined {
    if (!NEW_JOBS.includes(job)) return undefined;
    if (job === "hunter") return this.sim.buildings.find((b) => b.kind === "woodcutter")?.id ?? a?.info.homeId;
    return a?.info.homeId;
  }

  workTask(a: Agent, wp: Building, workEnd: number): Task | undefined {
    const s = this.sim, r = this.r;
    const job = a.info.job;
    if (!NEW_JOBS.includes(job)) {
      // apprentices sometimes learn right next to their master
      return undefined;
    }
    const left = Math.max(15, (workEnd - s.hour()) * 60);
    const dur = Math.min(left, r.range(60, 140));
    const { inside, outside } = s.taskHelpers(a);
    const near = (c: Pt, rad: number, list: Pt[]) => list.filter((p) => Math.abs(p.x - c.x) <= rad && Math.abs(p.y - c.y) <= rad);
    switch (job) {
      case "healer": {
        const kt = s.krank.nurse(a); if (kt) return kt; // [Illness] the sick come first
        const ht = s.heiler.tend(a); if (ht) return ht; // [Medicine] the injured, the herb garden
        const patients = s.living().filter((x) => x !== a && s.age(x) >= 3 && (s.age(x) > 60 || x.needs.faith > 0.6 || x.mournUntil > s.T || x.mood < -0.3 || (s.plagueUntil > s.T && r.chance(0.4))));
        if (patients.length && r.chance(0.45)) {
          const p = r.pick(patients);
          const hb = s.bById.get(p.info.homeId);
          if (hb) return { kind: "work", activity: "talking", duration: r.range(25, 50), intentWalk: TX.healerWalk(s.first(p)), intentDo: TX.healerDo(s.first(p)), dest: hb.door, carryWalk: "herbs", wander: { tiles: s.neighbourTiles(hb.door, 1), next: 0 },
            onDone: (x) => {
              if (!p.alive) return;
              p.needs.faith = clamp(p.needs.faith - 0.12);
              this.addJoy(p, 0.04);
              s.setRel(p, x, (p.rel[x.info.id] ?? 0) + 0.05);
              const fee = Math.min(p.coins, r.int(1, 3)); p.coins -= fee; x.coins += fee;
              this.ensure(x).skill = clamp(this.ensure(x).skill + 0.003);
              s.story(`heilt:${x.info.id}`, 12, "misc", s.chronist.say("heal", C.heal(x.info.name, p.info.name)), [x.info.id, p.info.id]);
            } };
        }
        const pool = r.chance(0.6) ? s.tiles.forest : s.tiles.river;
        const dest = pool.length ? r.pick(pool) : wp.door;
        return { kind: "work", activity: "working", duration: dur, intentWalk: TX.herbsWalk, intentDo: TX.herbsDo, dest, wander: { tiles: near(dest, 2, pool), next: 0 }, carryDo: "herbs",
          onDone: (x) => s.know.observe(x, 1.5) };
      }
      case "hunter": {
        const deep = s.tiles.forest.filter((p) => Math.hypot(p.x - 26, p.y - 22) > 14);
        const lp = s.land.huntPool(a); // [Land] known hunting grounds (bonus) or the unexplored forest
        const pool = lp?.tiles ?? (deep.length ? deep : s.tiles.forest);
        const dest = pool.length ? r.pick(pool) : wp.door;
        return { kind: "work", activity: "exploring", duration: dur, intentWalk: TX.hunterWalk, intentDo: TX.hunterDo, dest, wander: { tiles: near(dest, 3, pool), next: 0 }, carryWalk: "tools",
          onDone: (x) => {
            const sk = this.ensure(x).skill;
            if (r.chance(0.18 - sk * 0.1)) { s.remember(x, TX.huntEmptyMem); return; }
            const food = r.range(5, 12) * (0.7 + sk * 0.6) * (s.season() === "winter" ? 1.3 : 1) * (lp?.bonus ?? 1) * (s.entw?.mult("jagd") ?? 1), got = food * s.wild.hunt(food); // [Wild] what the woods still hold // [Development] Wildwechsel // [Land] hunting grounds
            if (s.economy) s.economy.add("fleisch", got * 0.6 / 1.2, "jagd"); else s.food += got; // [Economy] game is meat (1.2 rations per unit)
            x.coins += r.range(0.5, 2); // hides and furs
            this.ensure(x).skill = clamp(sk + 0.002);
            x.carrying = "wood";
          } };
      }
      case "weaver": {
        const market = s.buildings.find((b) => b.kind === "market");
        if (market && r.chance(0.25)) {
          return { kind: "work", activity: "trading", duration: r.range(30, 60), intentWalk: TX.marketWalk, intentDo: TX.marketDo, dest: market.door, carryWalk: "tools", wander: { tiles: s.neighbourTiles(market.door, 1), next: 0 },
            onDone: (x) => {
              const buyers = s.living().filter((b) => b !== x && s.age(b) >= 16 && b.coins > 20);
              for (let k = 0; k < 2 && buyers.length; k++) {
                const b = r.pick(buyers);
                const price = Math.min(b.coins * 0.05, r.range(3, 7) * (0.8 + this.ensure(x).skill * 0.5));
                b.coins -= price; x.coins += price;
              }
            } };
        }
        return inside(wp, "working", dur, TX.loomWalk, TX.loomDo, { kind: "work", onDone: (x) => { this.ensure(x).skill = clamp(this.ensure(x).skill + 0.002); } });
      }
      case "watchman": {
        const tiles = this.patrol();
        return outside(tiles, "working", Math.min(dur, 60), TX.lanternsWalk, TX.lanternsDo, { kind: "work" });
      }
    }
    return undefined;
  }

  private patrol(): Pt[] {
    if (this.patrolTiles) return this.patrolTiles;
    const s = this.sim, W = s.map.width;
    const out: Pt[] = [...s.tiles.plaza];
    for (let y = 0; y < s.map.height; y++) for (let x = 0; x < W; x++) {
      if (s.map.terrain[y * W + x] === "road" && Math.hypot(x - 26, y - 22) < 15) out.push({ x, y });
    }
    this.patrolTiles = out;
    return out;
  }

  private watchShift(a: Agent): boolean {
    const s = this.sim, r = this.r;
    const h = s.hour();
    const { inside, outside, home } = s.taskHelpers(a);
    const night = h >= 21 || h < 5;
    if (night) {
      if (a.needs.hunger > 0.6) return s.assign(a, inside(home, "eating", r.range(15, 25), TX.snackWalk, TX.snackDo, { kind: "eat", onDone: (x) => s.eat(x) })), true;
      if (s.wache.warm(a)) return true; // [Watch room]
      s.assign(a, outside(this.patrol(), "working", r.range(60, 100), TX.roundsWalk(this.female(a)), TX.roundsDo, { kind: "patrol",
        onDone: (x) => { x.coins += 0.6; } }));
      return true;
    }
    if (h >= 5 && h < 12.5) {
      s.assign(a, inside(home, "sleeping", Math.max(30, (12.5 - h) * 60), TX.afterWatchWalk, TX.afterWatchDo, { kind: "sleep", noTalk: true }));
      return true;
    }
    return false;
  }

  /** healers (and true healing knowledge) lower the death hazard */
  private healCache?: { T: number; L: { h: Agent; lore: number; skill: number }[] };
  hazardMult(a: Agent): number {
    const s = this.sim;
    // [Performance] asked for everybody at midnight: who heals, and what they know, is looked up once a moment
    if (this.healCache?.T !== s.T) this.healCache = { T: s.T, L: s.living().filter((x) => x.info.job === "healer").map((h) => { let lore = 0; for (const id in h.ideas) { const H = HYP.get(id); if (H?.truth && H.effect === "health" && convinced(h.ideas[id])) lore++; } return { h, lore, skill: this.ensure(h).skill }; }) };
    let lore = 0, skill = -Infinity; for (const q of this.healCache.L) if (q.h !== a && q.h.alive) { lore += q.lore; skill = Math.max(skill, q.skill); }
    if (skill === -Infinity) return 1;
    let m = 0.85 - 0.1 * skill - 0.06 * Math.min(3, lore);
    if (s.plagueUntil > s.T) m *= 0.85;
    return clamp(m, 0.5, 1);
  }

  // ------------------------------------------------------------ goals
  /** [Talk] a goal somebody would tell others about */
  wish(a: Agent): string | undefined { const g = this.ensure(a).goals.find((x) => x.kind !== "rache" && x.state === "aktiv"); return g && this.goalText(a, g); }
  private goalText(a: Agent, g: Goal): string {
    const s = this.sim;
    const tn = g.target ? s.agents.get(g.target)?.info.name : undefined;
    switch (g.kind) {
      case "familie": return tn ? TX.goalCourting(tn) : TX.goals.familie!;
      case "rache": return tn ? TX.goalRevenge(tn) : TX.goals.rache!;
      case "meister": return TX.goalMaster(masterTitle(a.info.job, this.female(a)));
      case "reich": return TX.goalRich(Math.round(g.aim ?? 0));
      case "haus": return this.projects.some((p) => p.ownerId === a.info.id) ? TX.goalBuilding : TX.goals.haus!;
      default: return TX.goals[g.kind]!;
    }
  }

  /** description of the next step (undefined = nothing to do right now) */
  private stepDesc(a: Agent, g: Goal): string | undefined {
    const s = this.sim;
    const tgt = g.target ? s.agents.get(g.target) : undefined;
    switch (g.kind) {
      case "familie": return tgt?.alive ? TX.stepCourt(tgt.info.name, this.female(tgt)) : undefined;
      case "kind": return TX.stepFamily;
      case "haus": return this.projects.some((p) => p.ownerId === a.info.id) ? TX.stepBuild : TX.stepSave;
      case "meister": return a.workId ? TX.stepPractice : undefined;
      case "reich": return TX.stepRich;
      case "entdecken": return TX.stepExplore;
      case "ansehen": return TX.stepStanding;
      case "rache": return tgt?.alive ? TX.stepSlander(tgt.info.name) : undefined;
      case "fromm": return g.progress >= 0.8 ? TX.stepPilgrimage : TX.stepPray;
      case "welt": return TX.stepDream;
    }
  }

  /** do one step towards the goal (assigns a task); false = nothing possible */
  private goalStep(a: Agent, g: Goal): boolean {
    const s = this.sim, r = this.r;
    const { inside, outside, home, byKind } = s.taskHelpers(a);
    const tgt = g.target ? s.agents.get(g.target) : undefined;
    const step = (x: Agent) => { g.steps++; void x; };
    switch (g.kind) {
      case "familie": {
        if (!tgt?.alive) return false;
        const th = s.bById.get(tgt.info.homeId);
        const spot: Pt = !tgt.inside ? { x: Math.floor(tgt.x), y: Math.floor(tgt.y) } : th?.door ?? home.door;
        s.assign(a, outside(s.neighbourTiles(spot, 1), "talking", r.range(25, 50), TX.courtWalk(s.first(tgt)), TX.courtDo(s.first(tgt)), { kind: "court",
          onDone: (x) => {
            step(x);
            if (!tgt.alive) return;
            const rival = this.rivalFor(tgt, x);
            const like = (tgt.rel[x.info.id] ?? 0);
            const d = r.range(-0.02, 0.075) * (rival ? 0.6 : 1) * (like < -0.2 ? 0.3 : 1) + 0.015 * x.info.temperament.sociability;
            s.setRel(tgt, x, like + d);
            s.setRel(x, tgt, (x.rel[tgt.info.id] ?? 0) + 0.04);
            if (d > 0.04) this.addJoy(x, 0.03);
            g.progress = clamp(s.mutual(x, tgt) / 0.5);
            if (!s.naehe.datingPartnerOf(x) && s.naehe.courtFromGoal(x, tgt)) this.cnt("courtships");
          } }));
        return true;
      }
      case "kind": {
        s.assign(a, inside(home, "idle", r.range(40, 80), TX.familyWalk, TX.familyDo, { kind: "family",
          onDone: (x) => { step(x); const sp = x.spouse ? s.agents.get(x.spouse) : undefined; if (sp?.alive) { s.setRel(x, sp, (x.rel[sp.info.id] ?? 0) + 0.02); s.setRel(sp, x, (sp.rel[x.info.id] ?? 0) + 0.02); } this.addJoy(x, 0.015); x.needs.social = clamp(x.needs.social - 0.2); } }));
        return true;
      }
      case "haus": {
        { const ws = s.wohnen.siteFor(a); if (ws) { if (ws.wait) return false; s.wohnen.buildTask(a, ws, TX.ownSiteWalk); step(a); return true; } } // [Housing] build at the real construction site
        const pr = this.projects.find((p) => p.ownerId === a.info.id);
        if (pr) {
          const site = { x: pr.x + 1, y: pr.y + pr.h };
          s.assign(a, outside(s.neighbourTiles(site, 1), "working", r.range(60, 110), TX.siteWalk, TX.siteDo, { kind: "build", carryWalk: "wood",
            onDone: (x) => {
              step(x);
              const helpers = s.living().filter((h) => h !== x && h.task?.kind === "build_help").length;
              pr.progress += r.range(0.06, 0.1) + helpers * 0.04;
              g.progress = clamp(0.5 + pr.progress * 0.5);
              if (pr.progress >= 1) this.finishHouse(x, g, pr);
            } }));
          // a friend may lend a hand
          const fr = s.friendsOf(a, 3).find((f) => s.age(f) >= 16 && !f.inside && f.task?.kind !== "sleep" && f.task?.kind !== "work" && f.convId === undefined);
          if (fr && r.chance(0.25)) {
            s.assign(fr, outside(s.neighbourTiles(site, 1), "working", r.range(50, 90), TX.helpBuild(s.first(a)), TX.helpBuild(s.first(a)), { kind: "build_help",
              onDone: (y) => { s.setRel(a, y, (a.rel[y.info.id] ?? 0) + 0.04); s.setRel(y, a, (y.rel[a.info.id] ?? 0) + 0.02); } }));
            s.story(`baut:${a.info.id}`, 20, "misc", TX.helpBuildStory(fr.info.name, a.info.name, this.female(a)), [fr.info.id, a.info.id]);
          }
          return true;
        }
        const wp = a.workId ? s.bById.get(a.workId) : undefined;
        if (!wp) return false;
        s.assign(a, inside(wp, "working", r.range(60, 100), TX.overtimeHouseWalk, TX.overtimeHouseDo, { kind: "overtime",
          onDone: (x) => { step(x); x.coins += r.range(2, 4); g.progress = clamp(x.coins / this.houseCost() * 0.5, 0, 0.5); } }));
        return true;
      }
      case "meister": {
        const wp = a.workId ? s.bById.get(a.workId) : undefined;
        if (!wp) return false;
        s.assign(a, inside(wp, "working", r.range(50, 90), TX.practiceWalk, TX.practiceDo, { kind: "practice",
          onDone: (x) => {
            step(x);
            const l = this.ensure(x), t = x.info.temperament;
            l.skill = clamp(l.skill + 0.008 + 0.012 * (0.4 * t.stubbornness + 0.3 * t.curiosity + 0.3 * x.info.conscience));
            g.progress = Math.min(0.9, clamp(l.skill / 0.8));
          } }));
        return true;
      }
      case "reich": {
        const merchant = a.info.job === "merchant";
        if (merchant && r.chance(0.4)) {
          const edge = r.chance(0.5) ? s.tiles.eastEdge : s.tiles.westEdge;
          s.assign(a, { kind: "deal", activity: "trading", duration: r.range(30, 60), intentWalk: TX.dealWalk, intentDo: TX.dealDo, dest: edge, carryWalk: "coins",
            onDone: (x) => { step(x); if (r.chance(0.2)) { x.coins = Math.max(0, x.coins - r.range(3, 10)); s.remember(x, TX.dealFailedMem); this.addBitter(x, 0.03); } else x.coins += r.range(4, 12); g.progress = clamp(x.coins / (g.aim ?? 1)); } });
          return true;
        }
        const wp = a.workId ? s.bById.get(a.workId) : undefined;
        if (!wp) return false;
        s.assign(a, inside(wp, merchant ? "trading" : "working", r.range(60, 100), TX.overtimeWalk, TX.overtimeDo, { kind: "overtime",
          onDone: (x) => { step(x); x.coins += r.range(2, 5); g.progress = clamp(x.coins / (g.aim ?? 1)); } }));
        return true;
      }
      case "entdecken": {
        const pool = r.weighted([s.tiles.forest, s.tiles.river, s.tiles.hills, s.tiles.meadow], (l) => (l.length ? 1 : 0));
        s.assign(a, outside(pool, "exploring", r.range(60, 120), TX.exploreWalk, TX.exploreDo, { kind: "explore",
          onDone: (x) => { step(x); s.know.observe(x, 2.5); this.checkDiscover(x, g); } }));
        return true;
      }
      case "ansehen": {
        const needy = s.living().filter((x) => x !== a && s.age(x) >= 16 && (x.mood < 0 || x.coins < 10 || x.mournUntil > s.T || s.age(x) > 65));
        const p = needy.length ? r.pick(needy) : undefined;
        if (p && r.chance(0.7)) {
          const hb = s.bById.get(p.info.homeId);
          if (!hb) return false;
          s.assign(a, outside(s.neighbourTiles(hb.door, 2), "talking", r.range(30, 60), TX.helpWalk(s.first(p)), TX.helpDo(s.first(p)), { kind: "help",
            onDone: (x) => {
              step(x);
              if (!p.alive) return;
              s.setRel(p, x, (p.rel[x.info.id] ?? 0) + 0.1);
              const gift = Math.min(x.coins * 0.05, r.range(1, 4)); x.coins -= gift; p.coins += gift;
              this.addJoy(p, 0.03);
              // word gets around a little
              for (const f of s.friendsOf(p, 3)) s.setRel(f, x, (f.rel[x.info.id] ?? 0) + 0.02);
              this.updateStanding(x, g);
            } }));
          return true;
        }
        const church = byKind("church");
        if (!church) return false;
        s.assign(a, inside(church, "praying", r.range(20, 40), TX.donateWalk, TX.donateDo, { kind: "donate",
          onDone: (x) => {
            step(x);
            const d = Math.min(x.coins * 0.08, 25);
            x.coins -= d;
            if (!this.treasury(d)) { const pr = s.priests[0]; if (pr && r.chance(0.3)) pr.coins += d * 0.3; }
            this.cnt("spenden", d);
            for (const o of r.shuffle(s.living().filter((o) => o !== x && s.age(o) >= 16)).slice(0, 6)) s.setRel(o, x, (o.rel[x.info.id] ?? 0) + 0.02);
            if (d >= 10 && (this.storyCool.spende ?? -99) <= this.day() && s.story(`spende:${x.info.id}`, 60, "event", s.chronist.say("donate", C.donate(x.info.name, C.coins(Math.round(d)))), [x.info.id])) this.storyCool.spende = this.day() + 14;
            this.updateStanding(x, g);
          } }));
        return true;
      }
      case "rache": {
        if (!tgt?.alive) return false;
        const ally = s.friendsOf(a, 4).filter((f) => f !== tgt && s.age(f) >= 14)[0];
        if (ally && r.chance(0.65)) {
          const ah = s.bById.get(ally.info.homeId);
          if (!ah) return false;
          s.assign(a, outside(s.neighbourTiles(ah.door, 2), "talking", r.range(20, 40), TX.slanderWalk(s.first(ally)), TX.slanderDo(s.first(ally), s.first(tgt)), { kind: "slander",
            onDone: (x) => {
              step(x);
              if (!tgt.alive) return;
              s.setRel(ally, tgt, (ally.rel[tgt.info.id] ?? 0) - r.range(0.04, 0.09));
              g.progress = clamp(g.progress + 0.13);
              if (x.info.conscience > 0.55) x.needs.faith = clamp(x.needs.faith + 0.06);
              s.story(`hetze:${x.info.id}`, 25, "conflict", s.chronist.say("slander", C.slander(x.info.name, ally.info.name, tgt.info.name)), [x.info.id, ally.info.id, tgt.info.id], 0);
              if (r.chance(0.15)) { s.setRel(tgt, x, (tgt.rel[x.info.id] ?? 0) - 0.15); s.remember(tgt, TX.slanderMem(x.info.name)); }
              if (g.progress >= 1) this.endGoal(x, g, "erreicht");
            } }));
          return true;
        }
        const th = s.bById.get(tgt.info.homeId);
        if (!th) return false;
        s.assign(a, outside(s.neighbourTiles(th.door, 1), "talking", r.range(15, 30), TX.confrontWalk(s.first(tgt), this.female(tgt)), TX.confrontDo(s.first(tgt)), { kind: "confront",
          onDone: (x) => {
            step(x);
            if (!tgt.alive) return;
            const soft = (tgt.rel[x.info.id] ?? 0) > -0.2 && r.chance(0.25 + 0.35 * x.info.temperament.sociability * (1 - x.info.temperament.stubbornness) + 0.2 * x.info.conscience);
            if (soft) {
              s.setRel(x, tgt, Math.max(x.rel[tgt.info.id] ?? 0, -0.05)); s.setRel(tgt, x, (tgt.rel[x.info.id] ?? 0) + 0.15);
              s.story(`versoehnt:${s.pair(x, tgt)}`, 30, "misc", s.chronist.say("madeUp", C.madeUp(x.info.name, tgt.info.name)), [x.info.id, tgt.info.id], 0);
              this.endGoal(x, g, "aufgegeben", TX.noteReconciled);
              this.addJoy(x, 0.15); this.addJoy(tgt, 0.1);
            } else {
              s.setEmotion(x, "anger", 0.6); s.setEmotion(tgt, "anger", 0.5);
              s.setRel(tgt, x, (tgt.rel[x.info.id] ?? 0) - 0.08);
              g.progress = clamp(g.progress + 0.2);
              s.story(`rede:${s.pair(x, tgt)}`, 20, "conflict", s.chronist.say("confront", C.confront(x.info.name, tgt.info.name)), [x.info.id, tgt.info.id], 0);
              if (g.progress >= 1) this.endGoal(x, g, "erreicht");
            }
          } }));
        return true;
      }
      case "fromm": {
        if (g.progress >= 0.8 && this.day() - this.lastPilgrim >= 40) {
          this.lastPilgrim = this.day();
          const hills = s.tiles.hills.length ? s.tiles.hills : s.tiles.forest;
          const far = [...hills].sort((p, q) => Math.hypot(q.x - 26, q.y - 22) - Math.hypot(p.x - 26, p.y - 22)).slice(0, 12);
          s.assign(a, outside(far, "praying", r.range(240, 360), TX.pilgrimWalk, TX.pilgrimDo, { kind: "pilgrim", noTalk: true,
            onDone: (x) => {
              step(x);
              x.needs.faith = 0;
              x.beliefs.Glaube = clamp((x.beliefs.Glaube ?? 0) + 0.08, -1, 1);
              this.endGoal(x, g, "erreicht");
            } }));
          return true;
        }
        const church = byKind("church");
        const poor = s.living().filter((x) => x !== a && s.age(x) >= 16 && x.coins < Math.max(8, this.medianCoins() * 0.15));
        if (poor.length && a.coins > 15 && r.chance(0.4)) {
          const p = r.pick(poor), hb = s.bById.get(p.info.homeId);
          if (!hb) return false;
          s.assign(a, outside(s.neighbourTiles(hb.door, 1), "talking", r.range(15, 30), TX.almsWalk(s.first(p)), TX.almsDo(s.first(p)), { kind: "alms", carryWalk: "bread",
            onDone: (x) => { step(x); const gift = Math.min(x.coins * 0.08, 20); x.coins -= gift; p.coins += gift; p.needs.hunger = clamp(p.needs.hunger - 0.2); s.setRel(p, x, (p.rel[x.info.id] ?? 0) + 0.08); g.progress = clamp(g.progress + 0.09); this.cnt("almosen", gift); } }));
          return true;
        }
        if (!church) return false;
        s.assign(a, inside(church, "praying", r.range(60, 100), TX.prayWalk, TX.prayDo, { kind: "pray",
          onDone: (x) => { step(x); g.progress = clamp(g.progress + 0.07); x.needs.faith = clamp(x.needs.faith - 0.2); } }));
        return true;
      }
      case "welt": {
        const edge = r.chance(0.5) ? s.tiles.eastEdge : s.tiles.westEdge;
        s.assign(a, outside(s.neighbourTiles(edge, 2), "idle", r.range(40, 80), TX.dreamWalk, TX.dreamDo, { kind: "dream",
          onDone: (x) => { step(x); x.needs.curiosity = clamp(x.needs.curiosity - 0.2); g.progress = clamp(g.progress + 0.05 + 0.03 * x.info.temperament.curiosity); } }));
        return true;
      }
    }
    return false;
  }

  private rivalFor(target: Agent, not: Agent): Agent | undefined {
    for (const o of this.sim.living()) {
      if (o === not || !o.life) continue;
      if (o.life.goals.some((g) => g.state === "aktiv" && g.kind === "familie" && g.target === target.info.id)) return o;
    }
    return undefined;
  }

  private updateStanding(a: Agent, g: Goal) {
    const st = this.standing(a);
    const base = g.base ?? 0, aim = g.aim ?? 0.3;
    g.progress = clamp((st - base) / Math.max(0.05, aim - base));
    if (st >= aim) this.endGoal(a, g, "erreicht");
  }

  private convincedCount(a: Agent) { return Object.values(a.ideas).filter((i) => convinced(i)).length; }
  private checkDiscover(a: Agent, g: Goal) {
    const n = this.convincedCount(a);
    if (n > (g.base ?? 0)) { this.endGoal(a, g, "erreicht"); return; }
    const best = Math.max(0, ...Object.values(a.ideas).map((i) => i.conf));
    g.progress = clamp(Math.max(g.progress, best * 0.9, Math.min(0.6, g.steps * 0.05)));
  }

  /** end a goal: joy & chronicle on success, bitterness on failure */
  endGoal(a: Agent, g: Goal, state: GoalState, note?: string) {
    if (g.state !== "aktiv") return;
    const s = this.sim, l = this.ensure(a), r = this.r;
    g.state = state; g.ended = this.day(); if (note) g.note = note;
    l.goalCool = this.day() + r.int(10, 40);
    const name = a.info.name, tn = g.target ? s.agents.get(g.target) : undefined;
    if (state === "erreicht") {
      g.progress = 1;
      (l.doneKinds ??= {})[g.kind] = this.day();
      this.cnt("goalsDone");
      this.addJoy(a, 0.4);
      l.bitter = Math.max(0, l.bitter - 0.1);
      s.setEmotion(a, "joy", 0.85);
      a.mood = Math.min(1, a.mood + 0.25);
      const txt: Partial<Record<GoalKind, string>> = {
        meister: TX.doneMaster(name, masterTitle(a.info.job, this.female(a))),
        reich: TX.doneRich(name, Math.round(a.coins)),
        entdecken: (() => { const id = Object.entries(a.ideas).filter(([, i]) => convinced(i)).sort((p, q) => q[1].since - p[1].since)[0]?.[0]; const h = id ? HYP.get(id) : undefined; return TX.doneDiscover(name, h?.short); })(),
        ansehen: TX.doneStanding(name, this.female(a)),
        rache: tn ? TX.doneRevenge(name, tn.info.name) : undefined,
        fromm: TX.donePilgrim(name),
        kind: undefined, familie: undefined, haus: undefined, welt: undefined,
      };
      const t = txt[g.kind];
      if (t) {
        const ids = [a.info.id, ...(tn ? [tn.info.id] : [])];
        if (g.kind === "meister") s.addChron("event", t, ids, 0); // rare and important
        else s.story(`ziel_${g.kind}:${a.info.id}`, 30, g.kind === "rache" ? "conflict" : "event", t, ids, 0);
      }
      s.remember(a, TX.memDone(this.goalText(a, g)));
      if (g.kind === "rache" && a.info.conscience > 0.5) a.needs.faith = clamp(a.needs.faith + 0.2);
    } else {
      this.cnt(state === "gescheitert" ? "goalsFailed" : "goalsGivenUp");
      const hurt = state === "gescheitert" ? 0.22 : note === TX.noteReconciled ? 0 : 0.1;
      this.addBitter(a, hurt * (0.6 + a.info.temperament.stubbornness * 0.6));
      if (hurt) s.setEmotion(a, "sadness", 0.4 + hurt);
      s.remember(a, state === "gescheitert" ? TX.memFailed(this.goalText(a, g)) : TX.memGaveUp(this.goalText(a, g)));
      if (state === "gescheitert" && hurt && (g.kind === "meister" || g.kind === "reich" || g.kind === "haus" || g.kind === "welt"))
        s.story(`gescheitert:${a.info.id}`, 60, "misc", TX.broods(name, this.female(a), this.goalText(a, g)), [a.info.id], 0);
    }
    // keep only the last few finished goals
    const done = l.goals.filter((x) => x.state !== "aktiv");
    if (done.length > 3) l.goals.splice(l.goals.indexOf(done[0]!), 1);
  }

  /** pick a new life goal fitting temperament, beliefs, job, age and situation */
  private newGoal(a: Agent): Goal | undefined {
    const s = this.sim, r = this.r, l = this.ensure(a);
    const age = s.age(a), t = a.info.temperament, b = a.beliefs;
    const recent = (k: GoalKind) => this.day() - (l.doneKinds?.[k] ?? -9999) < (k === "fromm" || k === "ansehen" ? 300 : 120);
    const has = (k: GoalKind) => recent(k) || l.goals.some((g) => g.state === "aktiv" && g.kind === k);
    const single = !a.spouse || !s.agents.get(a.spouse)?.alive;
    const d = this.day();
    const cands: { kind: GoalKind; w: number; target?: string; base?: number; aim?: number; horizon: number }[] = [];
    // familie: single → partner
    if (single && age >= 17 && age < 42 && a.info.job !== "priest" && a.info.job !== "monk" && !s.figures.kindOf(a) && !has("familie")) {
      const opts = s.living().filter((o) => o.info.sex !== a.info.sex && (!o.spouse || !s.agents.get(o.spouse)?.alive) && s.age(o) >= 17 && Math.abs(s.age(o) - age) < 13 && !s.related(a, o) && o.info.job !== "priest" && o.info.job !== "monk" && !s.figures.kindOf(o) && (o.rel[a.info.id] ?? 0) > -0.3);
      const best = opts.map((o) => ({ o, v: (a.rel[o.info.id] ?? 0) + r.range(0, 0.35) })).sort((p, q) => q.v - p.v)[0];
      if (best) cands.push({ kind: "familie", w: 1.2 + t.sociability + (b.Teilen ?? 0) * 0.3 + (age < 30 ? 0.6 : 0), target: best.o.info.id, horizon: 220 });
    }
    // romance: a sweetheart is a goal to keep (courtship, then the wedding)
    const sweet = s.naehe.datingPartnerOf(a);
    if (sweet && !has("familie")) cands.push({ kind: "familie", w: 2.5, target: sweet.info.id, horizon: 220 });
    // kind: married, few children
    if (!single && !has("kind")) {
      const wife = a.info.sex === "f" ? a : s.agents.get(a.spouse!)!;
      const kids = s.living().filter((k) => k.info.parents.includes(a.info.id) && s.age(k) < 15).length;
      if (s.age(wife) < 40 && kids < 2) cands.push({ kind: "kind", w: 1.0 + (kids === 0 ? 0.8 : 0) + (b.Glaube ?? 0) * 0.2, horizon: 300 });
    }
    // haus: crowded home, lodger, or grown child in the parents' house
    const home = s.bById.get(a.info.homeId);
    const res = (home?.residents ?? []).map((id) => s.agents.get(id)).filter((x): x is Agent => !!x?.alive);
    const parentsHere = res.some((x) => a.info.parents.includes(x.info.id));
    const crowded = res.length >= 7 || home?.kind !== "house" || (parentsHere && age >= 24 && !single) || (parentsHere && age >= 27) || (!single && res.some((x) => s.age(x) >= 18 && x !== a && x.info.id !== a.spouse && !x.info.parents.includes(a.info.id) && !x.info.parents.includes(a.spouse ?? "")));
    if (age >= 18 && age < 55 && crowded && !l.doneKinds?.haus && !has("haus") && !this.projects.some((p) => p.ownerId === a.info.id) && !(a.spouse && s.agents.get(a.spouse)?.life?.goals.some((g) => g.kind === "haus" && g.state === "aktiv")))
      cands.push({ kind: "haus", w: 0.8 + t.stubbornness * 0.5 + (single ? 0 : 0.6) + (home?.kind !== "house" ? 1 : 0), horizon: 300 });
    // meister
    if (CRAFTS.includes(a.info.job) && age >= 17 && age < 55 && this.masters[a.info.job] !== a.info.id && !has("meister"))
      cands.push({ kind: "meister", w: 0.5 + t.stubbornness + a.info.conscience * 0.4 + (l.skill > 0.5 ? 0.4 : 0), horizon: 200 });
    // reich
    const med = this.medianCoins();
    if (age >= 18 && age < 60 && !has("reich") && a.coins < med * 2.2 + 50)
      cands.push({ kind: "reich", w: 0.1 + Math.max(0, -(b.Teilen ?? 0)) * 1.3 + (1 - a.info.conscience) * 0.5 + (a.info.job === "merchant" ? 0.8 : 0), aim: Math.round(Math.max(a.coins * 1.35 + 60, med * 1.4 + 40)), horizon: 150 });
    // entdecken
    if (age >= 14 && !has("entdecken") && (t.curiosity > 0.55 || a.info.job === "scholar" || a.info.job === "healer"))
      cands.push({ kind: "entdecken", w: t.curiosity * 1.6 + Math.max(0, b.Neues ?? 0) * 0.6 + (a.info.job === "scholar" ? 0.8 : 0), base: this.convincedCount(a), horizon: 130 });
    // ansehen
    if (age >= 24 && !has("ansehen")) {
      const st = this.standing(a);
      if (st < 0.35) cands.push({ kind: "ansehen", w: 0.1 + t.sociability * 0.5 + Math.max(0, b.Obrigkeit ?? 0) * 0.4 + (age > 40 ? 0.2 : 0), base: st, aim: Math.min(0.6, Math.max(st + 0.25, 0.32)), horizon: 180 });
    }
    // rache: a strong grudge
    if (age >= 16 && !has("rache")) {
      const foe = s.living().filter((o) => o !== a && this.grudge(a, o) > 0.35).sort((p, q) => this.grudge(a, q) - this.grudge(a, p))[0];
      if (foe) cands.push({ kind: "rache", w: 0.4 + t.stubbornness * 0.9 + (1 - a.info.conscience) * 0.6 + this.grudge(a, foe), target: foe.info.id, horizon: 110 });
    }
    // fromm
    if (age >= 16 && !has("fromm") && (b.Glaube ?? 0) > 0.5 && (t.anxiety > 0.5 || age > 45 || a.info.conscience > 0.7))
      cands.push({ kind: "fromm", w: (b.Glaube ?? 0) * 0.8 + t.anxiety * 0.4 + (age > 50 ? 0.4 : 0), horizon: 220 });
    // welt
    if (age >= 16 && age < 36 && !has("welt") && t.curiosity > 0.55 && (b.Fremde ?? 0) > 0) {
      const kids = s.living().filter((k) => k.info.parents.includes(a.info.id) && s.age(k) < 15).length;
      if (!kids) cands.push({ kind: "welt", w: (t.curiosity - 0.4) * 1.5 + (b.Fremde ?? 0) * 0.8 + (single ? 0.3 : -0.3) + (a.mood < 0 ? 0.3 : 0), horizon: 260 });
    }
    const pool = cands.filter((c) => c.w > 0);
    if (!pool.length) return undefined;
    const c = r.weighted(pool, (x) => x.w * x.w);
    // the very first goal of someone who already lived here (old save) may be an old dream: deadlines spread out
    const first = !l.goals.length && !l.doneKinds && l.arrived === undefined && age > 20;
    const g: Goal = { kind: c.kind, state: "aktiv", since: d, until: d + Math.round(c.horizon * (first ? r.range(0.25, 1.2) : r.range(0.7, 1.3))), progress: 0, steps: 0, target: c.target, base: c.base, aim: c.aim };
    if (g.kind === "meister") { g.target = a.info.job; g.progress = Math.min(0.9, clamp(l.skill / 0.8)); }
    if (g.kind === "reich") g.progress = clamp(a.coins / (g.aim ?? 1));
    if (g.kind === "familie" && g.target) { const o = s.agents.get(g.target)!; g.progress = clamp(s.mutual(a, o) / 0.5); }
    return g;
  }

  /** daily goal bookkeeping: new goals, deadlines, external success/failure */
  private dailyGoals() {
    const s = this.sim, r = this.r, d = this.day();
    const living = s.living();
    for (const a of living) {
      const age = s.age(a);
      if (age < 14 || a.info.job === "child") continue;
      const l = this.ensure(a);
      const active = l.goals.filter((g) => g.state === "aktiv");
      // new goals
      const want = a.info.job === "elder" ? 1 : 2;
      if (active.length < want && (l.goalCool ?? 0) <= d && r.chance(active.length ? 0.03 : 0.12)) {
        const g = this.newGoal(a);
        if (g) { l.goals.push(g); this.cnt("goalsNew"); s.remember(a, TX.memNewGoal(this.goalText(a, g))); }
      }
      for (const g of l.goals) {
        if (g.state !== "aktiv") continue;
        const tgt = g.target ? s.agents.get(g.target) : undefined;
        switch (g.kind) {
          case "familie": {
            if (a.spouse && s.agents.get(a.spouse)?.alive) {
              this.endGoal(a, g, a.spouse === g.target ? "erreicht" : "aufgegeben", a.spouse === g.target ? undefined : TX.noteMarriedElsewhere);
              break;
            }
            if (!tgt?.alive) { this.endGoal(a, g, "aufgegeben"); break; }
            if (tgt.spouse && tgt.spouse !== a.info.id && s.agents.get(tgt.spouse)?.alive) {
              const winner = s.agents.get(tgt.spouse)!;
              this.endGoal(a, g, "gescheitert", TX.noteMarried(tgt.info.name, winner.info.name));
              s.setRel(a, winner, (a.rel[winner.info.id] ?? 0) - 0.15);
              s.story(`korb:${a.info.id}`, 60, "conflict", TX.jiltedStory(a.info.name, tgt.info.name, winner.info.name), [a.info.id, tgt.info.id, winner.info.id], 0);
              break;
            }
            g.progress = clamp(s.mutual(a, tgt) / 0.5);
            // proposal
            if (s.mutual(a, tgt) > 0.45 && (tgt.rel[a.info.id] ?? 0) > 0.35 && r.chance(0.12)) { this.propose(a, tgt); break; }
            // rejected
            if (g.steps >= 8 && (tgt.rel[a.info.id] ?? 0) < -0.05) {
              this.endGoal(a, g, "gescheitert", TX.noteRejected);
              s.story(`korb:${a.info.id}`, 60, "misc", TX.rejectedStory(tgt.info.name, a.info.name), [tgt.info.id, a.info.id], 0);
            }
            break;
          }
          case "kind": if (!a.spouse || !s.agents.get(a.spouse)?.alive) this.endGoal(a, g, "aufgegeben"); break;
          case "meister": {
            if (a.info.job !== g.target) { this.endGoal(a, g, "aufgegeben"); break; }
            g.progress = Math.min(0.9, clamp(this.ensure(a).skill / 0.8));
            if (this.ensure(a).skill >= 0.8) this.tryMaster(a, g);
            break;
          }
          case "reich": g.progress = clamp(a.coins / (g.aim ?? 1)); if (a.coins >= (g.aim ?? Infinity)) this.endGoal(a, g, "erreicht"); break;
          case "ansehen": this.updateStanding(a, g); break;
          case "entdecken": this.checkDiscover(a, g); break;
          case "rache": if (!tgt?.alive) this.endGoal(a, g, "aufgegeben", TX.noteTargetGone); else if ((a.rel[tgt.info.id] ?? 0) > -0.15) this.endGoal(a, g, "aufgegeben", TX.noteGrudgeGone); break;
          case "haus": this.houseDaily(a, g); break;
          case "welt": if (g.progress >= 1) this.worldDecision(a, g); break;
          default: break;
        }
        if (g.state === "aktiv" && d > g.until) {
          // deadline: a stubborn person keeps going a while longer if close
          if (g.progress > 0.75 && !g.note && r.chance(a.info.temperament.stubbornness)) { g.until = d + 45; g.note = TX.notePersistent; }
          else this.endGoal(a, g, ["entdecken", "rache", "fromm"].includes(g.kind) ? "aufgegeben" : "gescheitert");
        }
      }
    }
    this.rivalries();
  }

  /** competing goals: two suitors for the same partner, the last empty house, the master title */
  private rivalries() {
    const s = this.sim;
    const by = new Map<string, Agent[]>();
    for (const a of s.living()) for (const g of a.life?.goals ?? []) if (g.state === "aktiv" && g.kind === "familie" && g.target) by.set(g.target, [...(by.get(g.target) ?? []), a]);
    for (const [tid, suitors] of by) {
      if (suitors.length < 2) continue;
      const t = s.agents.get(tid);
      const [x, y] = suitors as [Agent, Agent];
      if (!t) continue;
      if (s.story(`rivalen:${tid}`, 60, "conflict", TX.rivalsStory(x.info.name, y.info.name, t.info.name), [x.info.id, y.info.id, tid], 0)) {
        s.setRel(x, y, (x.rel[y.info.id] ?? 0) - 0.15); s.setRel(y, x, (y.rel[x.info.id] ?? 0) - 0.15);
        this.cnt("rivalry");
      }
    }
    // the last empty house
    const empty = this.emptyHouses();
    if (empty.length === 1) {
      const cost = this.houseCost() * 0.7;
      const want = s.living().filter((a) => a.life?.goals.some((g) => g.state === "aktiv" && g.kind === "haus") && a.coins > cost * 0.6 && !this.projects.some((p) => p.ownerId === a.info.id));
      if (want.length >= 2) {
        const [x, y] = want as [Agent, Agent];
        if (s.story(`hausstreit:${empty[0]!.id}`, 60, "conflict", TX.houseDispute(x.info.name, y.info.name, empty[0]!.name), [x.info.id, y.info.id], 0)) {
          s.setRel(x, y, (x.rel[y.info.id] ?? 0) - 0.1); s.setRel(y, x, (y.rel[x.info.id] ?? 0) - 0.1);
          this.cnt("rivalry");
        }
      }
    }
  }

  private propose(a: Agent, b: Agent) {
    const s = this.sim;
    const m = a.info.sex === "m" ? a : b, f = m === a ? b : a;
    s.marry(m, f);
    const empty = this.emptyHouses()[0];
    // a newly married couple moves into an empty house or to the husband's family
    for (const p of [m, f]) s.moveHome(p, empty ? empty.id : m.info.homeId);
  }

  private tryMaster(a: Agent, g: Goal) {
    const s = this.sim, r = this.r, job = a.info.job;
    const curId = this.masters[job];
    const cur = curId ? s.agents.get(curId) : undefined;
    const title = (x: Agent) => masterTitle(job, this.female(x));
    if (!cur?.alive || cur.info.job !== job || cur === a) {
      this.masters[job] = a.info.id;
      this.endGoal(a, g, "erreicht");
      return;
    }
    const cs = this.ensure(cur).skill;
    if (this.ensure(a).skill > cs + 0.05 && r.chance(0.25)) {
      // master examination: the title changes hands
      this.masters[job] = a.info.id;
      s.addChron("conflict", TX.masterExam(a.info.name, cur.info.name, title(a)), [a.info.id, cur.info.id], 0);
      s.setRel(cur, a, (cur.rel[a.info.id] ?? 0) - 0.2);
      this.addBitter(cur, 0.15);
      this.endGoal(a, g, "erreicht");
      this.cnt("masterChallenge");
    } else if (r.chance(0.1)) {
      s.story(`meisterzwist:${job}`, 45, "conflict", s.chronist.say("master", C.master(a.info.name, title(a), cur.info.name)), [a.info.id, cur.info.id], 0);
      s.setRel(a, cur, (a.rel[cur.info.id] ?? 0) - 0.06);
    }
  }

  // ------------------------------------------------------------ houses
  emptyHouses(): Building[] {
    const s = this.sim;
    const burned = (s as unknown as Record<string, any>).drama?.burned ?? {};
    return s.buildings.filter((b) => b.kind === "house" && !burned[b.id] && !(b.residents ?? []).some((id) => s.agents.get(id)?.alive));
  }
  houseCost(): number { return Math.round(clamp(this.medianCoins() * 0.3 + 90, 120, 450)); }

  private houseDaily(a: Agent, g: Goal) {
    const s = this.sim;
    if (this.projects.some((p) => p.ownerId === a.info.id)) return;
    const cost = this.houseCost();
    g.progress = Math.max(g.progress, clamp(a.coins / cost * 0.5, 0, 0.5));
    const empty = this.emptyHouses();
    if (empty.length && a.coins >= cost * 0.7 && this.day() - this.lastPurchase >= 12) {
      this.lastPurchase = this.day();
      const h = empty[0]!;
      const price = Math.round(cost * 0.7);
      a.coins -= price;
      this.treasury(price);
      this.cnt("sink.haus", price);
      this.moveHousehold(a, h.id);
      s.story(`hauskauf:${a.info.id}`, 30, "event", TX.houseBought(a.info.name, h.name, this.female(a)), [a.info.id], 0);
      this.endGoal(a, g, "erreicht");
      this.cnt("houseBought");
      return;
    }
    if (a.coins >= cost * 0.8) { if (s.wohnen.adoptHouseGoal(a)) g.progress = Math.max(g.progress, 0.5); return; } // [Housing] houses are built as visible construction sites (server/wohnen.ts) – only with a real need
    if (a.coins >= cost && this.projects.length < 2) {
      const site = this.findSite();
      if (!site) return;
      a.coins -= cost;
      this.cnt("sink.haus", cost);
      // materials: part goes to woodcutters and the smith, the rest is bought outside
      const local = s.living().filter((x) => x.info.job === "woodcutter" || x.info.job === "smith");
      for (const x of local) x.coins += cost * 0.3 / local.length;
      const sur = a.info.name.split(" ").slice(1).join(" ");
      this.projects.push({ ownerId: a.info.id, ...site, progress: 0, started: this.day(), name: houseName(sur) });
      g.progress = 0.5;
      s.story(`hausbau:${a.info.id}`, 30, "event", TX.houseStart(a.info.name), [a.info.id], 0);
    }
  }

  private moveHousehold(a: Agent, homeId: string) {
    const s = this.sim;
    const oldHome = a.info.homeId;
    const who = [a];
    const sp = a.spouse ? s.agents.get(a.spouse) : undefined;
    if (sp?.alive && sp.info.homeId === oldHome) who.push(sp);
    for (const k of s.living()) if (k.info.homeId === oldHome && s.age(k) < 16 && (k.info.parents.includes(a.info.id) || (sp && k.info.parents.includes(sp.info.id)))) who.push(k);
    for (const p of who) s.moveHome(p, homeId);
  }

  /** a free 2×2 spot near the village with a short way to a road */
  private findSite(): { x: number; y: number; w: number; h: number } | undefined {
    const s = this.sim, W = s.map.width, H = s.map.height, T = s.map.terrain;
    const busy = (x: number, y: number) => {
      if (s.blocked[y * W + x]) return true;
      for (const b of s.buildings) if (x >= b.x - 1 && x <= b.x + b.w && y >= b.y - 1 && y <= b.y + b.h) return true;
      for (const p of this.projects) if (x >= p.x - 1 && x <= p.x + p.w && y >= p.y - 1 && y <= p.y + p.h) return true;
      return false;
    };
    const cands: { x: number; y: number; d: number }[] = [];
    for (let y = 3; y < H - 5; y++) for (let x = 3; x < W - 4; x++) {
      const d = Math.hypot(x + 1 - 26, (y + 1 - 22) * 1.2);
      if (d < 8 || (d > 20 && !s.land.canBuild(x, y))) continue; // [Growth] nearest first, but no fixed limit
      let ok = true;
      for (let yy = y - 1; yy <= y + 2 && ok; yy++) for (let xx = x - 1; xx <= x + 2 && ok; xx++) {
        if (busy(xx, yy)) ok = false;
        const t = T[yy * W + xx];
        const inside = xx >= x && xx < x + 2 && yy >= y && yy < y + 2;
        if (t === "water" || t === "plaza" || (inside && (t === "road" || t === "rock" || t === "field"))) ok = false;
      }
      const door = T[(y + 2) * W + x + 1];
      if (!ok || door === "water" || door === "rock") continue;
      cands.push({ x, y, d: d + this.r.range(0, 4) });
    }
    cands.sort((p, q) => p.d - q.d);
    for (const c of cands.slice(0, 30)) {
      // short road to the existing network
      const door = (c.y + 2) * W + c.x + 1;
      let best = -1, bd = 1e9;
      for (let y = Math.max(0, c.y - 8); y < Math.min(H, c.y + 10); y++) for (let x = Math.max(0, c.x - 8); x < Math.min(W, c.x + 10); x++) {
        const t = T[y * W + x];
        if ((t === "road" || t === "plaza") && Math.hypot(x - c.x - 1, y - c.y - 2) < bd) { bd = Math.hypot(x - c.x - 1, y - c.y - 2); best = y * W + x; }
      }
      if (best < 0 || bd > 7) continue;
      return { x: c.x, y: c.y, w: 2, h: 2 };
    }
    return undefined;
  }

  private finishHouse(a: Agent, g: Goal, pr: Project) {
    const s = this.sim, W = s.map.width, T = s.map.terrain;
    this.projects.splice(this.projects.indexOf(pr), 1);
    // still free? (another building could have appeared)
    for (const b of s.buildings) if (pr.x < b.x + b.w + 1 && pr.x + pr.w + 1 > b.x && pr.y < b.y + b.h + 1 && pr.y + pr.h + 1 > b.y) { this.endGoal(a, g, "gescheitert", TX.noteSiteLost); return; }
    let n = 0;
    while (s.bById.has(`bL${n}`)) n++;
    const family = houseFamily(pr.name);
    const name = s.buildings.some((b) => b.name === pr.name) ? newHouseName(family) : pr.name;
    const b: Building = { id: `bL${n}`, kind: "house", name, x: pr.x, y: pr.y, w: pr.w, h: pr.h, door: { x: pr.x + 1, y: pr.y + pr.h }, residents: [] };
    for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) T[y * W + x] = "grass";
    // carve a road from the door to the nearest road
    const door = b.door.y * W + b.door.x;
    let best = -1, bd = 1e9;
    for (let i = 0; i < T.length; i++) if ((T[i] === "road" || T[i] === "plaza") && i !== door) { const x = i % W, y = (i / W) | 0; const dd = Math.hypot(x - b.door.x, y - b.door.y); if (dd < bd) { bd = dd; best = i; } }
    s.buildings.push(b);
    s.families.set(b.id, family);
    s.indexWorld();
    if (best >= 0) {
      const p = astar(W, s.map.height, (i) => s.gelaende.price(i), door, best, 1);
      s.gelaende.lay(p ?? [], true); // [Ground]
    }
    const inBox = (px: number, py: number) => px >= b.x - 0.3 && px < b.x + b.w + 0.3 && py >= b.y - 0.3 && py < b.y + b.h + 0.3;
    s.map.props = s.map.props.filter((p) => !inBox(p.x, p.y) && T[Math.floor(p.y) * W + Math.floor(p.x)] !== "road");
    s.indexWorld();
    this.patrolTiles = undefined;
    this.moveHousehold(a, b.id);
    s.addChron("festival", TX.houseBuilt(a.info.name, this.female(a), b.name), [a.info.id], 0);
    for (const f of s.friendsOf(a, 6)) this.addJoy(f, 0.05);
    this.endGoal(a, g, "erreicht");
    this.cnt("houseBuilt");
    // clients rebuild the world (new building + road)
    s.renew();
  }

  // ------------------------------------------------------------ leaving the village
  private worldDecision(a: Agent, g: Goal) {
    const s = this.sim, r = this.r, l = this.ensure(a);
    if (l.asking) return;
    const ties = (a.spouse && s.agents.get(a.spouse)?.alive ? 0.35 : 0) + Math.min(0.3, s.friendsOf(a, 6).filter((f) => (a.rel[f.info.id] ?? 0) > 0.5).length * 0.06);
    const pRule = clamp(0.65 - ties + (a.mood < 0 ? 0.15 : 0));
    const apply = (go: boolean) => {
      l.asking = false;
      if (g.state !== "aktiv" || !a.alive) return;
      if (go && this.canDepart()) { this.endGoal(a, g, "erreicht"); this.depart([a], "welt"); }
      else {
        this.endGoal(a, g, "aufgegeben", TX.noteStays);
        s.story(`bleibt:${a.info.id}`, 90, "misc", TX.staysStory(a.info.name), [a.info.id], 0);
      }
    };
    if (s.ai) {
      l.asking = true;
      s.ai.chooseLater(a, TX.worldPrompt(a.info.name, this.female(a)),
        { fort: TX.worldLeaveOpt, bleiben: TX.stayOpt }, (k) => apply(k === undefined ? r.chance(pRule) : k === "fort"));
      return;
    }
    apply(r.chance(pRule));
  }

  private canDepart() {
    const s = this.sim;
    return s.living().length > 48 && this.day() - this.lastDeparture > 30;
  }

  private dailyDepartures() {
    const s = this.sim, r = this.r;
    for (const a of s.living()) {
      if (s.age(a) < 17 || a.info.job === "priest" || a.info.job === "monk" || a.info.job === "child") continue;
      const l = this.ensure(a);
      if (a.mood < -0.2) l.unhappy++; else l.unhappy = Math.max(0, l.unhappy - 2);
    }
    if (!this.canDepart()) return;
    const cands = s.living().filter((a) => (a.life?.unhappy ?? 0) >= 25 && !a.life?.asking);
    for (const a of cands) {
      const l = this.ensure(a);
      const sp = a.spouse ? s.agents.get(a.spouse) : undefined;
      if (sp?.alive && (sp.life?.unhappy ?? 0) < 12) continue; // the spouse wants to stay
      const t = a.info.temperament;
      const p = 0.02 + 0.03 * t.curiosity + 0.02 * Math.max(0, a.beliefs.Fremde ?? 0) - 0.02 * t.anxiety;
      if (!r.chance(p)) continue;
      const household = [a, ...(sp?.alive ? [sp] : []), ...s.living().filter((k) => s.age(k) < 16 && k.info.homeId === a.info.homeId && (k.info.parents.includes(a.info.id) || (sp && k.info.parents.includes(sp.info.id))))];
      const go = () => { if (a.alive && this.canDepart()) this.depart(household, "unglücklich"); };
      if (s.ai) {
        l.asking = true;
        s.ai.chooseLater(a, TX.unhappyPrompt(a.info.name, this.female(a), household.length > 1),
          { fort: TX.unhappyLeaveOpt, bleiben: TX.unhappyStayOpt }, (k) => { l.asking = false; if (k === "fort" || (k === undefined && r.chance(0.5))) go(); else l.unhappy = 0; });
      } else go();
      break; // at most one household per day
    }
  }

  /** a household leaves the village: walks to the edge, then is gone */
  depart(who: Agent[], why: "welt" | "unglücklich") {
    const s = this.sim, r = this.r;
    const a = who[0]!;
    this.lastDeparture = this.day();
    this.cnt("departures"); this.cnt("departedPeople", who.length);
    s.addChron("arrival", why === "welt"
      ? TX.leaveWorld(a.info.name)
      : TX.leaveUnhappy(a.info.name, who.length, who.length === 2 ? s.agents.get(who[1]!.info.id)!.info.name : undefined, this.female(a)), who.map((x) => x.info.id), 0);
    const edge = r.chance(0.5) ? s.tiles.eastEdge : s.tiles.westEdge;
    for (const x of who) {
      // grief for close ones
      for (const o of s.living()) {
        if (who.includes(o)) continue;
        const v = o.rel[x.info.id] ?? 0;
        const family = o.info.parents.includes(x.info.id) || x.info.parents.includes(o.info.id);
        if (v > 0.4 || family) { s.setEmotion(o, "sadness", clamp(0.3 + v * 0.5)); this.addBitter(o, 0.04); s.remember(o, TX.missMem(x.info.name, this.female(x))); }
      }
      if (x.convId !== undefined) s.endConv(x.convId);
      s.remember(x, why === "welt" ? TX.memWorld : TX.memLeave);
      s.assign(x, { kind: "leave", activity: "walking", duration: 1, intentWalk: why === "welt" ? TX.leaveWorldWalk : TX.leaveWalk, intentDo: TX.leaveDo, dest: edge, carryWalk: "tools", noTalk: true,
        onDone: (y) => this.vanish(y) });
    }
  }

  private vanish(a: Agent) {
    const s = this.sim;
    if (!a.alive) return;
    a.alive = false;
    a.deathAbs = s.T;
    a.cause = SIM.cause.movedAway;
    a.say = undefined;
    if (a.convId !== undefined) s.endConv(a.convId);
    a.task = { kind: "gone", activity: "idle", duration: 1e9, intentWalk: "", intentDo: TX.goneDo, noTalk: true };
    const home = s.bById.get(a.info.homeId);
    if (home) home.residents = (home.residents ?? []).filter((id) => id !== a.info.id);
    s.outbox.push({ type: "agentDied", id: a.info.id, cause: SIM.cause.movedAway });
    s.know.onDeath(a);
    for (const [j, id] of Object.entries(this.masters)) if (id === a.info.id) delete this.masters[j];
    if (["priest", "innkeeper", "teacher", "smith", "miller"].includes(a.info.job)) s.fillVacancy(a.info.job);
  }

  // ------------------------------------------------------------ newcomers
  private dailyArrivals() {
    const s = this.sim, r = this.r, d = this.day();
    const pop = s.living().length;
    if (this.nextArrival < 0) this.nextArrival = d + r.int(12, 35);
    if (d < this.nextArrival) return;
    this.nextArrival = d + (pop < 45 ? r.int(15, 30) : s.land.thrives() ? r.int(25, 50) : pop > 70 ? r.int(60, 100) : r.int(28, 52));
    if ((pop >= 80 && !s.land.thrives()) /* [Growth] a town with land and bread to spare keeps drawing people */ || s.wohnen.crowded() /* [Housing] no room → no newcomers */ || !this.strangersAllowed()) {
      if (!this.strangersAllowed()) s.story("abgewiesen", 60, "arrival", TX.turnedAwayStory, [], 0);
      return;
    }
    this.arrive();
  }

  /** a newcomer (or a family) arrives */
  arrive(): Agent[] {
    const s = this.sim, r = this.r;
    const roll = r.next();
    const size = roll < 0.45 ? 1 : roll < 0.7 ? 2 : r.int(3, 4);
    const sur = r.pick(STRANGER_SURNAMES.filter((x) => !s.living().some((a) => a.info.name.endsWith(" " + x))).concat(STRANGER_SURNAMES).slice(0, 40));
    const extreme = (): Temperament => {
      const t = s.randTemperament();
      for (const k of Object.keys(t) as (keyof Temperament)[]) if (r.chance(0.25)) t[k] = r.chance(0.5) ? r.range(0.03, 0.15) : r.range(0.85, 0.97);
      return t;
    };
    // housing: an empty house, a host family with room and an open heart, or the tavern
    const empty = this.emptyHouses()[0];
    const tavern = s.buildings.find((b) => b.kind === "tavern")!;
    let homeId = empty?.id;
    let host: Building | undefined;
    if (!homeId) {
      host = s.buildings.filter((b) => b.kind === "house" && (b.residents ?? []).filter((id) => s.agents.get(id)?.alive).length + size <= 6)
        .map((b) => ({ b, w: Math.max(0, ...(b.residents ?? []).map((id) => s.agents.get(id)).filter((x): x is Agent => !!x?.alive && s.age(x) >= 18).map((x) => (x.beliefs.Fremde ?? 0) + (x.beliefs.Teilen ?? 0) * 0.5)) }))
        .filter((o) => o.w > 0.2).sort((p, q) => q.w - p.w)[0]?.b;
      homeId = host?.id ?? tavern.id;
    }
    // job: what the village lacks, a new trade, or something common
    const vac = s.vacancies();
    const missingNew = NEW_JOBS.filter((j) => !s.living().some((a) => a.info.job === j));
    let job: Job = vac.length && r.chance(0.6) ? vac[0]! : missingNew.length && r.chance(0.55) ? r.pick(missingNew) : r.pick<Job>(["farmer", "farmer", "merchant", "smith", "woodcutter", "weaver", "hunter", "scholar"]);
    if (!vac.includes(job) && s.economy) job = s.economy.pickJob(undefined, job); // [Economy] newcomers fill shortages, not oversupplied trades
    const sex: "f" | "m" = r.chance(0.5) ? "f" : "m";
    const t1 = extreme();
    const main = s.createAgent({ surname: sur, sex, age: r.int(19, 44), job, homeId, temperament: t1 });
    const fam: Agent[] = [main];
    if (size >= 2) {
      const sp = s.createAgent({ surname: sur, sex: sex === "f" ? "m" : "f", age: clamp(Math.round(s.age(main) + r.int(-5, 5)), 18, 50), job: r.chance(0.6) ? "farmer" : r.pick<Job>(["weaver", "healer", "merchant", "hunter"]), homeId, temperament: extreme() });
      const m = main.info.sex === "m" ? main : sp, f = m === main ? sp : main;
      s.marry(m, f, false);
      fam.push(sp);
      for (let k = 2; k < size; k++) {
        const kage = r.int(0, Math.max(0, Math.min(13, Math.floor(s.age(f)) - 19)));
        const c = s.createAgent({ surname: sur, sex: r.chance(0.5) ? "f" : "m", age: kage, job: "child", homeId, parents: [m, f] });
        s.setRel(c, m, r.range(0.5, 0.9)); s.setRel(c, f, r.range(0.5, 0.9)); s.setRel(m, c, 0.85); s.setRel(f, c, 0.9);
        fam.push(c);
      }
    }
    const edge = r.chance(0.5) ? s.tiles.eastEdge : s.tiles.westEdge;
    for (const a of fam) {
      // fresh, sometimes extreme convictions
      for (const b of ["Glaube", "Teilen", "Fremde", "Neues", "Obrigkeit"]) if (r.chance(0.3)) a.beliefs[b] = r.chance(0.5) ? r.range(-0.95, -0.6) : r.range(0.6, 0.95);
      a.beliefs.Fremde = Math.max(a.beliefs.Fremde ?? 0, 0.2);
      a.core = { ...a.beliefs };
      a.coins = s.age(a) >= 18 ? r.int(15, 90) : r.int(0, 3);
      a.inside = undefined;
      a.x = edge.x + 0.5 + r.range(-0.4, 0.4); a.y = edge.y + 0.5 + r.range(-0.4, 0.4);
      const l = this.ensure(a);
      l.arrived = this.day();
      l.skill = clamp(0.25 + Math.max(0, s.age(a) - 18) * 0.02 + r.range(-0.1, 0.15), 0.05, 0.85);
      for (const o of fam) if (o !== a && a.rel[o.info.id] === undefined) s.setRel(a, o, r.range(0.5, 0.9));
      s.setEmotion(a, "curious", 0.6);
      s.outbox.push({ type: "agentAdded", agent: a.info });
      s.assign(a, { kind: "arrive", activity: s.age(a) >= 16 ? "drinking" : "idle", duration: r.range(60, 120), intentWalk: TX.arriveWalk, intentDo: TX.arriveDo, dest: tavern.door, enter: tavern.id });
    }
    // lodging without own house → wants a house of their own
    if (!empty) for (const a of fam.filter((x) => s.age(x) >= 18).slice(0, 1)) {
      const d = this.day();
      this.ensure(a).goals.push({ kind: "haus", state: "aktiv", since: d, until: d + 360, progress: 0, steps: 0 });
    }
    if (host) for (const h of (host.residents ?? []).map((id) => s.agents.get(id)).filter((x): x is Agent => !!x?.alive && s.age(x) >= 16))
      for (const a of fam) { s.setRel(a, h, (a.rel[h.info.id] ?? 0) + 0.3); s.setRel(h, a, (h.rel[a.info.id] ?? 0) + 0.15); }
    const job0 = this.jobName(main.info.job, main);
    const where: ArrivalWhere = empty ? { kind: "empty", name: empty.name } : host ? { kind: "host", name: host.name } : { kind: "tavern" };
    const odd = NEW_JOBS.includes(main.info.job) && !s.living().some((x) => x !== main && x.info.job === main.info.job);
    s.addChron("arrival", TX.arrival({ n: fam.length, names: fam.map((x) => x.info.name), kids: fam.length - 2, female: this.female(main), job: job0, where, odd }), fam.map((x) => x.info.id), 0);
    s.gespraech.stranger(main);
    (s as unknown as Record<string, any>).drama?.onArrival?.(main);
    this.cnt("arrivals"); this.cnt("arrivedPeople", fam.length);
    for (const a of s.living()) if (!fam.includes(a) && a.info.temperament.curiosity > 0.6) s.setEmotion(a, "curious", 0.4);
    return fam;
  }

  // ------------------------------------------------------------ apprenticeship
  private jobDemand(job: Job): number {
    const ed = this.sim.economy?.jobDemand(job); if (ed !== undefined) return ed + (this.sim.vacancies().includes(job) ? 0.6 : 0); // [Economy] demand-based labour market
    const s = this.sim, living = s.living();
    const pop = living.length;
    const want: Partial<Record<Job, number>> = {
      farmer: Math.round(pop * 0.22), woodcutter: 2, miller: 1, baker: 2, smith: 2, innkeeper: 1, merchant: 2, teacher: 1, scholar: 2,
      healer: 1, hunter: 2, weaver: 2, watchman: 1,
    };
    const have = living.filter((a) => a.info.job === job).length;
    const w = want[job] ?? 0;
    if (!w) return 0;
    return clamp((w - have) / w, -0.5, 1) + (s.vacancies().includes(job) ? 0.6 : 0);
  }

  private talent(a: Agent, job: Job): number {
    const t = a.info.temperament, b = a.beliefs, c = a.info.conscience;
    const healLore = Object.entries(a.ideas).filter(([id, i]) => HYP.get(id)?.effect === "health" && i.conf > 0.3).length;
    const T: Partial<Record<Job, number>> = {
      farmer: 0.5 + (1 - t.curiosity) * 0.3,
      woodcutter: (1 - t.sociability) * 0.7 + (a.info.sex === "m" ? 0.2 : 0),
      miller: t.stubbornness * 0.6 + 0.2,
      baker: t.sociability * 0.5 + c * 0.3,
      smith: t.stubbornness * 0.7 + (a.info.sex === "m" ? 0.2 : 0),
      innkeeper: t.sociability * 0.9 - t.anxiety * 0.3,
      merchant: t.sociability * 0.5 + t.curiosity * 0.4 - c * 0.2,
      teacher: c * 0.5 + t.sociability * 0.3 + t.curiosity * 0.3,
      scholar: t.curiosity * 1.0 + Math.max(0, b.Neues ?? 0) * 0.3 - 0.1,
      healer: c * 0.5 + t.curiosity * 0.4 + t.anxiety * 0.2 + Math.min(0.4, healLore * 0.15),
      hunter: (1 - t.anxiety) * 0.6 + (1 - t.sociability) * 0.3,
      weaver: t.stubbornness * 0.4 + (1 - t.curiosity) * 0.3 + 0.1,
      watchman: (1 - t.anxiety) * 0.5 + Math.max(0, b.Obrigkeit ?? 0) * 0.4 + t.stubbornness * 0.2,
      forester: (1 - t.sociability) * 0.4 + c * 0.4 + t.curiosity * 0.2, // [Forest]
      shepherd: (1 - t.sociability) * 0.5 + (1 - t.curiosity) * 0.2 + c * 0.2, // [Herds]
      explorer: t.curiosity * 0.8 + (1 - t.anxiety) * 0.3 + Math.max(0, b.Neues ?? 0) * 0.3 - 0.2, // [Explorer]
      tanner: t.stubbornness * 0.5 + (1 - t.anxiety) * 0.2 + 0.1, // [Development]
      potter: t.stubbornness * 0.3 + t.curiosity * 0.4 + 0.1, // [Craft]
      brewer: t.sociability * 0.5 + t.curiosity * 0.2, // [Table]
    };
    return T[job] ?? 0;
  }

  private dailyApprentices() {
    const s = this.sim, r = this.r, d = this.day();
    for (const a of s.living()) {
      const l = a.life;
      // apprentices grow; at the end they become journeymen
      if (l?.apprentice) {
        l.skill = clamp(l.skill + 0.0025 * Math.sqrt(s.entw?.mult("lehre") ?? 1)); // [Development] better school, better masters
        const m = l.apprentice.masterId ? s.agents.get(l.apprentice.masterId) : undefined;
        if (m?.alive) s.setRel(a, m, (a.rel[m.info.id] ?? 0) + 0.003);
        if (d >= l.apprentice.until || a.info.job !== l.apprentice.job) {
          if (a.info.job === l.apprentice.job) {
            s.story(`geselle:${a.info.id}`, 1, "misc", TX.apprenticeDone(a.info.name, this.jobName(a.info.job, a)), [a.info.id], 0);
            s.remember(a, TX.apprenticeDoneMem);
            this.addJoy(a, 0.15);
          }
          l.apprentice = undefined;
        }
      }
      if (l?.asking || l?.trained || l?.apprentice) continue;
      if (a.info.job === "child" && s.age(a) >= (s.entw?.enabled ? TUNING.lehrAb : 14)) this.chooseApprenticeship(a); // [Development] apprentices from 12
      // young adults who simply became farmers (old rule) may still pick up a trade
      else if (a.info.job === "farmer" && s.age(a) >= 15 && s.age(a) < 20 && r.chance(0.03)) this.chooseApprenticeship(a, true);
    }
  }

  private chooseApprenticeship(a: Agent, late = false) {
    const s = this.sim, r = this.r, l = this.ensure(a);
    const parents = a.info.parents.map((id) => s.agents.get(id)).filter((p): p is Agent => !!p?.alive);
    const jobs: Job[] = ["farmer", "woodcutter", "miller", "baker", "smith", "innkeeper", "merchant", "scholar", "healer", "hunter", "weaver", "watchman", "teacher", ...(s.buildings.some((b) => b.kind === "gerberei") ? ["tanner"] : []), ...(s.meister.pottery() ? ["potter"] : []), ...(s.kueche.brewery() ? ["brewer"] : []), ...(s.forst.lodge() ? ["forester"] : []), ...(s.herde.shepherdsWanted() ? ["shepherd" as Job] : []), ...(s.land.explorersWanted() ? ["explorer"] : [])].filter((j) => !late || j !== "farmer") as Job[]; // [Development] Gerber
    const scored = jobs.map((j) => ({ j, v: this.jobDemand(j) * 1.1 + this.talent(a, j) + (parents.some((p) => p.info.job === j) ? 0.35 : 0) + s.jugend.weigh(a, j) /* [Youth] dreams */ + r.range(0, 0.25) }))
      .filter((o) => o.v > 0.2).sort((p, q) => q.v - p.v).slice(0, 4);
    if (!scored.length) scored.push({ j: "farmer", v: 1 });
    const master = (j: Job) => {
      const ms = this.masters[j] ? s.agents.get(this.masters[j]!) : undefined;
      if (ms?.alive && ms.info.job === j) return ms;
      return s.living().filter((x) => x.info.job === j && x !== a && !x.life?.apprentice).sort((p, q) => (q.life?.skill ?? 0) - (p.life?.skill ?? 0))[0];
    };
    const apply = (job: Job) => {
      l.asking = false;
      l.trained = true;
      if (!a.alive || a.info.job !== (late ? "farmer" : "child")) return;
      if (late && this.jobDemand(job) <= 0) { l.trained = true; return; }
      const m = master(job);
      a.info.look.hat = s.makeLook(job, a.info.sex).hat;
      s.setJob(a, job);
      const yrs = Math.max(1, 17 - s.age(a));
      l.apprentice = { job, masterId: m?.info.id, until: this.day() + Math.round(yrs * DAYS_PER_YEAR * 0.5) };
      l.skill = clamp(0.05 + this.talent(a, job) * 0.1);
      if (m) { s.setRel(a, m, (a.rel[m.info.id] ?? 0) + 0.1); s.setRel(m, a, (m.rel[a.info.id] ?? 0) + 0.1); }
      // trousseau: the parents give the young one a start
      for (const p of parents) { const gift = Math.min(p.coins * 0.08, 60); p.coins -= gift; a.coins += gift; }
      this.cnt("apprenticeships");
      const jn = this.jobName(job, a);
      s.story(`lehre:${a.info.id}`, 1, "misc", m ? TX.apprenticeStart(a.info.name, jn, m.info.name) : TX.apprenticeSelf(a.info.name, jn, this.female(a)), [a.info.id, ...(m ? [m.info.id] : [])], 0);
      s.remember(a, m ? TX.apprenticeStartMem(jn, m.info.name) : TX.apprenticeSelfMem(jn));
      this.addJoy(a, 0.1);
      s.jugend.onTrade(a, job); // [Youth]
    };
    const rule = () => r.weighted(scored, (o) => o.v * o.v).j;
    if (s.ai && scored.length > 1) {
      l.asking = true;
      const crit = Object.fromEntries(scored.map((o) => { const m = master(o.j); return [o.j, TX.apprenticeOpt(this.jobName(o.j, a), m?.info.name, this.jobDemand(o.j) > 0.4)]; }));
      s.ai.chooseLater(a, TX.apprenticePrompt(a.info.name, Math.floor(s.age(a)), this.female(a)), crit,
        (k) => apply((k && scored.some((o) => o.j === k) ? k : rule()) as Job), parents.slice(0, 1));
      return;
    }
    apply(rule());
  }

  // ------------------------------------------------------------ festivals, weddings, births
  private schedule(p: Pending) { this.pending.push(p); this.nextPendingAt = Math.min(this.nextPendingAt, p.at); }

  private runPending() {
    const s = this.sim;
    const due = this.pending.filter((p) => p.at <= s.T);
    this.pending = this.pending.filter((p) => p.at > s.T);
    this.nextPendingAt = Math.min(Infinity, ...this.pending.map((p) => p.at));
    for (const p of due) {
      if (p.kind === "fest") this.startFestival(p.name ?? "");
      else if (p.kind === "hochzeit") this.weddingFeast(p.ids);
      else if (p.kind === "geburt") this.birthFeast(p.ids);
    }
  }

  private dailyFestivals() {
    const s = this.sim, r = this.r;
    const doy = this.day() % DAYS_PER_YEAR, y = s.year();
    for (const f of FESTE) {
      const key = `${y}:${f.id}`;
      if (doy === f.day && !this.festDone[key]) {
        this.festDone[key] = 1;
        const at = this.day() * MINUTES_PER_DAY + r.range(14.5, 16) * 60;
        this.schedule({ at, kind: "fest", ids: [], name: f.id });
      }
    }
    for (const k of Object.keys(this.festDone)) if (Number(k.split(":")[0]) < y - 1) delete this.festDone[k];
  }

  private startFestival(id: string) {
    const s = this.sim, r = this.r;
    const f = TX.festivals[id];
    s.festivalUntil = s.T + r.range(300, 400);
    for (const a of s.living()) {
      if (a.task?.kind === "sleep" || a.task?.kind === "leave" || a.task?.kind === "funeral" || a.task?.kind === "pilgrim") continue;
      if (a.convId !== undefined) s.endConv(a.convId);
      a.task = undefined;
    }
    s.addChron("festival", f ? r.pick(f.text) : TX.festivalFallback, [], 0);
    const e = s.chronicle[s.chronicle.length - 1]!; s.musik.play("feast", s.tiles.plaza[0]); // [Band]
    for (const a of s.living()) {
      s.learn(a, e.id);
      const t = a.info.temperament;
      this.addJoy(a, 0.1 + 0.12 * t.sociability - (a.mournUntil > s.T ? 0.08 : 0));
      // money flows: food, drink and fairground goods (partly bought outside the village)
      if (s.age(a) >= 16 && a.coins > 5) {
        const spend = Math.min(a.coins * 0.04, 4 + t.sociability * 8);
        a.coins -= spend;
        const inn = s.living().find((x) => x.info.job === "innkeeper");
        if (inn) inn.coins += spend * 0.3;
        this.cnt("sink.fest", spend * 0.7);
      }
    }
    s.food = Math.max(0, s.food - s.living().length * 0.8);
    this.cnt("festivals");
  }

  /** hook from Sim.marry (announced weddings only) */
  onMarry(m: Agent, f: Agent) {
    const s = this.sim, r = this.r;
    this.addJoy(m, 0.4); this.addJoy(f, 0.4);
    // dowry: the bride's parents give part of their savings to the young couple
    const brideParents = f.info.parents.map((id) => s.agents.get(id)).filter((p): p is Agent => !!p?.alive);
    let dowry = 0;
    for (const p of brideParents) { const g = Math.min(p.coins * 0.1, 80); p.coins -= g; dowry += g; }
    f.coins += dowry;
    if (dowry >= 10) s.remember(f, TX.dowryMem(Math.round(dowry)));
    for (const p of [...brideParents, ...m.info.parents.map((id) => s.agents.get(id)).filter((p): p is Agent => !!p?.alive)]) this.addJoy(p, 0.15);
    // feast the next afternoon
    const at = (this.day() + 1) * MINUTES_PER_DAY + r.range(15, 16.5) * 60;
    this.schedule({ at, kind: "hochzeit", ids: [m.info.id, f.info.id] });
  }

  private weddingFeast(ids: string[]) {
    const s = this.sim, r = this.r;
    const [m, f] = ids.map((id) => s.agents.get(id)) as [Agent | undefined, Agent | undefined];
    if (!m?.alive || !f?.alive) return;
    const tavern = s.buildings.find((b) => b.kind === "tavern");
    const guests = new Set<Agent>([m, f]);
    for (const x of [m, f]) {
      for (const o of s.living()) if (o.info.parents.includes(x.info.id) || x.info.parents.includes(o.info.id) || x.info.parents.some((p) => o.info.parents.includes(p))) guests.add(o);
      for (const o of s.friendsOf(x, 6)) guests.add(o);
    }
    const list = [...guests].filter((g) => s.age(g) >= 3 && g.task?.kind !== "sleep" && g.task?.kind !== "leave" && g.task?.kind !== "funeral").slice(0, 18);
    const { outside } = s.taskHelpers(m);
    const inn = s.living().find((x) => x.info.job === "innkeeper");
    for (const g of list) {
      const t = tavern && list.length <= 10
        ? { kind: "wedding", activity: "drinking" as Activity, duration: r.range(100, 170), intentWalk: TX.weddingWalk(s.first(m), s.first(f)), intentDo: TX.weddingDoInn(s.first(m), s.first(f)), dest: tavern.door, enter: tavern.id }
        : outside(s.tiles.plaza, "talking", r.range(100, 170), TX.weddingWalk(s.first(m), s.first(f)), TX.weddingDoDance(s.first(m), s.first(f)), { kind: "wedding" });
      if (g.convId !== undefined) s.endConv(g.convId);
      s.assign(g, t);
      if (g !== m && g !== f) { this.addJoy(g, 0.08); s.setRel(g, m, (g.rel[m.info.id] ?? 0) + 0.02); s.setRel(g, f, (g.rel[f.info.id] ?? 0) + 0.02); }
    }
    // the families pay for the feast
    let cost = 0;
    for (const x of [m, f, ...m.info.parents.map((id) => s.agents.get(id)), ...f.info.parents.map((id) => s.agents.get(id))]) {
      if (!x?.alive) continue;
      const c = Math.min(x.coins * 0.06, 40); x.coins -= c; cost += c;
    }
    if (inn) inn.coins += cost * 0.35;
    this.cnt("sink.hochzeit", cost * 0.65);
    this.cnt("weddingFeasts");
    s.food = Math.max(0, s.food - list.length * 1.5);
    s.addChron("festival", TX.weddingFeast(list.length, list.length <= 10 && tavern ? tavern.name : undefined, m.info.name, f.info.name), [m.info.id, f.info.id], 0); s.musik.play("wedding", s.tiles.plaza[0], ids);
  }

  /** hook from Sim.birth */
  onBirth(baby: Agent, m: Agent, f: Agent) {
    const s = this.sim, r = this.r;
    for (const p of [m, f]) {
      this.addJoy(p, 0.35);
      const g = p.life?.goals.find((x) => x.state === "aktiv" && x.kind === "kind");
      if (g) this.endGoal(p, g, "erreicht");
    }
    for (const id of [...m.info.parents, ...f.info.parents]) { const gp = s.agents.get(id); if (gp?.alive) this.addJoy(gp, 0.15); }
    this.ensure(baby);
    const at = (this.day() + r.int(2, 6)) * MINUTES_PER_DAY + r.range(15, 16.5) * 60;
    this.schedule({ at, kind: "geburt", ids: [baby.info.id, m.info.id, f.info.id] });
  }

  private birthFeast(ids: string[]) {
    const s = this.sim, r = this.r;
    const [baby, m, f] = ids.map((id) => s.agents.get(id));
    if (!baby?.alive || !f?.alive) return;
    const home = s.bById.get(f.info.homeId);
    if (!home) return;
    const guests = new Set<Agent>();
    for (const p of [m, f]) if (p?.alive) { guests.add(p); for (const o of s.friendsOf(p, 4)) guests.add(o); }
    const list = [...guests].filter((g) => s.age(g) >= 6 && g.task?.kind !== "sleep" && g.task?.kind !== "leave" && g.task?.kind !== "funeral").slice(0, 10);
    const { outside } = s.taskHelpers(f);
    for (const g of list) {
      if (g.convId !== undefined) s.endConv(g.convId);
      s.assign(g, outside(s.neighbourTiles(home.door, 2), "talking", r.range(60, 110), TX.christeningWalk(s.first(baby)), TX.christeningDo(s.first(baby), this.female(baby)), { kind: "christening" }));
      this.addJoy(g, 0.06);
    }
    s.story(`taufe:${baby.info.id}`, 1, "festival", TX.christeningStory(home.name, list.length, baby.info.name), [baby.info.id, f.info.id, ...(m ? [m.info.id] : [])], 0);
  }

  /** extra births for couples who wish for a child (the base rate lives in sim.daily) */
  private dailyFamily() {
    const s = this.sim, r = this.r;
    if (s.food < s.living().length * 4) return;
    for (const f of s.living()) {
      if (f.info.sex !== "f" || !f.spouse) continue;
      const m = s.agents.get(f.spouse);
      if (!m?.alive) continue;
      const age = s.age(f);
      if (age < 18 || age > 40) continue;
      const wish = [f, m].some((x) => x.life?.goals.some((g) => g.state === "aktiv" && g.kind === "kind"));
      if (wish && r.chance(1 / 300)) s.birth(m, f);
    }
  }

  // ------------------------------------------------------------ money & envy
  private dailyMoney() {
    const s = this.sim, r = this.r, d = this.day();
    const adults = this.adults();
    const med = this.medianCoins();
    const sellers = s.living().filter((x) => ["merchant", "weaver", "baker", "smith"].includes(x.info.job));
    for (const a of adults) {
      if (a.coins < 8) continue;
      // everyday purchases (cloth, tools, salt, spices …); the wealthy spend more on luxury
      let spend = a.coins * 0.0022 + (med > 0 && a.coins > med * 2 ? a.coins * 0.003 : 0);
      spend = Math.min(spend, 25);
      a.coins -= spend;
      const local = spend * 0.4;
      if (sellers.length) { const x = r.pick(sellers); if (x !== a) x.coins += local; else this.cnt("sink.waren", local); } else this.cnt("sink.waren", local);
      this.cnt("sink.waren", spend - local);
    }
    // alms: the generous give to the poor (once a week)
    if (d % 7 === 3) {
      const poor = adults.filter((x) => x.coins < Math.max(10, med * 0.25));
      const givers = adults.filter((x) => x.coins > med * 1.2 && ((x.beliefs.Teilen ?? 0) > 0.25 || x.info.conscience > 0.7));
      r.shuffle(givers);
      for (const g of givers.slice(0, 6)) {
        if (!poor.length) break;
        const p = poor.sort((a, b) => (g.rel[b.info.id] ?? 0) - (g.rel[a.info.id] ?? 0) || a.coins - b.coins)[0]!;
        const gift = Math.min(g.coins * 0.03, 30);
        if (gift < 1) continue;
        g.coins -= gift; p.coins += gift;
        s.setRel(p, g, (p.rel[g.info.id] ?? 0) + 0.06);
        g.needs.faith = clamp(g.needs.faith - 0.1);
        this.addJoy(g, 0.03);
        this.cnt("almosen", gift);
        s.story(`almosen:${g.info.id}`, 30, "event", s.chronist.say("alms", C.alms(g.info.name, p.info.name, C.coins(Math.round(gift)))), [g.info.id, p.info.id], 0);
      }
    }
    // envy: large wealth gaps between acquaintances
    for (const a of adults) {
      const l = this.ensure(a);
      const t = a.info.temperament;
      const temper = 0.3 + 0.4 * t.stubbornness + 0.4 * (1 - a.info.conscience) + 0.3 * Math.max(0, a.beliefs.Teilen ?? 0);
      let worst: Agent | undefined, wv = 0;
      for (const [id, v] of Object.entries(a.rel)) {
        if (Math.abs(v) < 0.05) continue;
        const b = s.agents.get(id);
        if (!b?.alive || s.age(b) < 16 || b.info.homeId === a.info.homeId) continue;
        const gap = b.coins - a.coins;
        if (gap < Math.max(150, med * 0.8) || b.coins < a.coins * 2.5) continue;
        const e = clamp(gap / Math.max(200, med * 3)) * temper * (v > 0.6 ? 0.5 : 1);
        if (e > wv) { wv = e; worst = b; }
      }
      l.envy = clamp(l.envy * 0.9 + wv * 0.1 * 3, 0, 1);
      l.envyOf = l.envy > 0.15 ? worst?.info.id ?? l.envyOf : undefined;
      if (worst && l.envy > 0.25) {
        s.setRel(a, worst, Math.max(-0.6, (a.rel[worst.info.id] ?? 0) - 0.006 * l.envy));
        if (r.chance(0.06) && (this.storyCool.neid ?? -99) <= this.day()) {
          // gossip about the rich one
          const f = s.friendsOf(a, 3)[0];
          if (f && f !== worst) s.setRel(f, worst, (f.rel[worst.info.id] ?? 0) - 0.02);
          if (s.story(`neid:${a.info.id}`, 45, "conflict", s.chronist.say("envy", C.envy(a.info.name, worst.info.name)), [a.info.id, worst.info.id], 0)) { s.remember(a, TX.envyMem(worst.info.name)); this.cnt("envyStories"); this.storyCool.neid = this.day() + 12; }
        }
      }
    }
  }

  /** hook from Sim.die (inheritance itself is split by the Drama module, incl. Erbstreit) */
  onDeath(a: Agent) {
    const s = this.sim;
    for (const [j, id] of Object.entries(this.masters)) if (id === a.info.id) delete this.masters[j];
    // others' goals involving the dead
    for (const o of s.living()) for (const g of o.life?.goals ?? []) if (g.state === "aktiv" && g.target === a.info.id) this.endGoal(o, g, g.kind === "rache" ? "aufgegeben" : "gescheitert", TX.noteDeceased);
    // a widowed parent with small children: the house goal of others is not affected; the dead's goals end silently
    for (const g of a.life?.goals ?? []) if (g.state === "aktiv") { g.state = "aufgegeben"; g.ended = this.day(); g.note = TX.noteDeceased; }
  }

  // ------------------------------------------------------------ daily
  daily() {
    const s = this.sim, r = this.r;
    const d = this.day();
    for (const a of s.living()) this.ensure(a);
    // initial master titles (old saves / fresh worlds)
    for (const j of CRAFTS) {
      if (this.masters[j] && s.agents.get(this.masters[j]!)?.alive && s.agents.get(this.masters[j]!)!.info.job === j) continue;
      delete this.masters[j];
      const best = s.living().filter((a) => a.info.job === j && !a.life?.apprentice).sort((p, q) => (q.life?.skill ?? 0) - (p.life?.skill ?? 0))[0];
      if (best && (best.life?.skill ?? 0) >= 0.6) this.masters[j] = best.info.id;
    }
    this.dailyApprentices();
    this.dailyGoals();
    this.dailyFamily();
    this.dailyFestivals();
    this.dailyMoney();
    this.dailyArrivals();
    this.dailyDepartures();
    // craft skill grows slowly with everyday work
    for (const a of s.living()) {
      const l = this.ensure(a);
      if (CRAFTS.includes(a.info.job) && !s.isSunday()) l.skill = clamp(l.skill + 0.0006 * (1 - l.skill));
    }
    // good harvest at the end of autumn
    if (d % DAYS_PER_YEAR === 268) {
      const per = s.food / Math.max(1, s.living().length);
      if (per > 140) {
        s.story(`ernte:${s.year()}`, 1, "event", TX.harvestGood, [], 0);
        for (const a of s.living()) this.addJoy(a, 0.08 + (a.info.job === "farmer" ? 0.06 : 0));
      } else if (per < 50) {
        s.story(`ernte:${s.year()}`, 1, "event", TX.harvestPoor, [], 0);
        for (const a of s.living()) this.addBitter(a, 0.04);
      }
    }
    // decay and contentment
    for (const a of s.living()) {
      const l = this.ensure(a);
      l.joy *= 0.92;
      l.bitter *= 0.97;
      l.content = this.contentment(a);
      // a good friend or partner nearby lifts the spirit a little
      if (r.chance(0.2) && s.friendsOf(a, 1).length) this.addJoy(a, 0.01);
    }
  }

  // ------------------------------------------------------------ views
  detail(a: Agent): { goals: GoalView[]; notes: string[] } {
    const s = this.sim, l = a.life;
    if (!l) return { goals: [], notes: [] };
    const goals: GoalView[] = [...l.goals].sort((p, q) => (p.state === "aktiv" ? 0 : 1) - (q.state === "aktiv" ? 0 : 1) || (q.ended ?? q.since) - (p.ended ?? p.since)).map((g) => ({
      kind: g.kind, text: this.goalText(a, g), progress: Math.round(g.progress * 100) / 100, state: g.state, note: g.note,
    }));
    const notes: string[] = [];
    if (l.apprentice) { const m = l.apprentice.masterId ? s.agents.get(l.apprentice.masterId) : undefined; notes.push(TX.noteApprentice(this.jobName(l.apprentice.job, a), m?.info.name)); }
    for (const [j, id] of Object.entries(this.masters)) if (id === a.info.id) notes.push(masterTitle(j as Job, this.female(a)));
    if (CRAFTS.includes(a.info.job) || NEW_JOBS.includes(a.info.job)) notes.push(TX.noteSkill(Math.round(l.skill * 100)));
    if (l.arrived !== undefined) notes.push(TX.noteArrived(Math.floor(l.arrived / DAYS_PER_YEAR) + 1));
    if (l.envyOf && l.envy > 0.15) notes.push(TX.noteEnvies(s.agents.get(l.envyOf)?.info.name));
    if (l.joy > 0.15) notes.push(TX.noteJoy);
    if (l.bitter > 0.15) notes.push(TX.noteBitter);
    if (!a.alive && a.cause === SIM.cause.movedAway) notes.push(TX.noteMovedAway);
    return { goals, notes };
  }

  /** one line for the persona text (AI) */
  personaLine(a: Agent): string | undefined {
    const g = this.goalsOf(a);
    if (!g.length) return undefined;
    return TX.personaGoals(g.map((x) => TX.personaGoal(this.goalText(a, x), Math.round(x.progress * 100))));
  }

  /** compact numbers for tuning */
  debugStats(): string {
    const c = this.counters, f = (k: string) => Math.round(c[k] ?? 0);
    const active = this.sim.living().reduce((n, a) => n + this.goalsOf(a).length, 0);
    return `goals act ${active} new ${f("goalsNew")} done ${f("goalsDone")} fail ${f("goalsFailed")} gaveup ${f("goalsGivenUp")} | arr ${f("arrivals")}(${f("arrivedPeople")}) dep ${f("departures")}(${f("departedPeople")}) appr ${f("apprenticeships")} fest ${f("festivals")} wed ${f("weddingFeasts")} house b${f("houseBought")}/n${f("houseBuilt")} rival ${f("rivalry")} envy ${f("envyStories")} | sinks goods ${f("sink.waren")} fest ${f("sink.fest")} wedding ${f("sink.hochzeit")} house ${f("sink.haus")} alms ${f("almosen")}`;
  }
}

