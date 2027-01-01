// Drama: "Fate" (automatic event director), feuds & reputation, theft & village court,
// the village council (votes that change real village rules), the village treasury and the automatic new priest.
//
// Everything lives in this module; sim.ts only calls a few hooks (marked "drama:" there):
//   daily(), step(), god(ev), onDispute(a,b,w), onAmity(a,b), onArrival(s), onDeath(a),
//   priestVacancy(), view() (Stats.village), detail(a) (AgentDetail.ruf/feuds/standing), personaLine(a).
// Decisions: the AI (via AIBrain.askNoul/askChoice, small own budget) with rule fallbacks; offline / without
// AI everything is decided synchronously by the rules.
import { C } from "./text/chronist.ts";
import { DAYS_PER_YEAR, MINUTES_PER_DAY, type Building, type ChronicleEntry, type Emotion, type GodEvent, type Season, type VillageView } from "../shared/protocol.ts";
import { clamp, r2 } from "./rng.ts";
import type { Agent, Sim } from "./sim.ts";
import { T as HERD } from "./text/herde.ts"; // [Herds]
import { conscienceCurve } from "./ai/brain.ts";
import { persona } from "./ai/persona.ts";
import { FEMALE, JOB_LABEL, MALE, STRANGER_SURNAMES } from "./speech.ts";
import { T as SIM } from "./text/sim.ts";
import { T as TX, type PriestReason, type Recon } from "./text/drama.ts";

interface Pt { x: number; y: number }
type Belief = "Glaube" | "Teilen" | "Fremde" | "Neues" | "Obrigkeit";
const BELIEFS: Belief[] = ["Glaube", "Teilen", "Fremde", "Neues", "Obrigkeit"];

/** god-mode events handled by this module (new ones) */
import type { Gate } from "./reife.ts"; // [Maturity]
export const DRAMA_GODS: GodEvent[] = [/* [Country] */ "poachers", "rare_bloom", "express_stuck", "relay_day", /* [Desert] [Far trade] */ "sandstorm", "lost_city", "camels_loose", "great_caravan", /* [Coast] [Mountains] */ "spring_tide", "whales_come", "rocks_fall", "eagle_year", /* [Plains] [Deep forest] */ "horse_bolts", "wild_herd", "grass_fire", "green_flush", "pig_eats", "black_gold", /* [Bushes] */ "caterpillar_year", "berry_year", /* [Rebuilding] [Earthworks] */ "wall_falls", "many_hands", "house_stuck", "moving_day", "pond_leaks", "good_earth", "own_door", "good_find", "ducks_away", "duck_race", "two_maps", "new_map", "echo_answers", "open_air", "wrong_garden", "big_dig", "frost", "thaw", "drought", "rain", "robbers", "robbers_gone", /* [Seasons] [Order] */ "boat_accident", "big_catch", "blight", "fruit_year", /* [River] [Craft] */ "scandal", "trusted", "foul_water", "clean_spring", "sour_beer", "good_brew", "boars", "game_returns", /* [Election] [Water] [Table] [Wild] */ "runaway", "homecoming", "grave_matter", "comfort", "unrest", "great_market", "war", "peace", "shipwreck", "rich_voyage", "cave_in", "rich_vein", "bank_run", "debt_relief", "banned_book", "good_read", "hungry_daughter", "daughter_feast", "prejudice", "welcome_feast", "sabotage", "fair_play", "scaffold_falls", "masterstroke", "heresy", "great_debate", "quack", "wonder_doctor", "burglary", "quiet_night", "mad_dog", "litter", "old_curse", "golden_find", "cutpurses", "fair_days", "explosion", "breakthrough", "false_relic", "saints_day", "dam_break", "full_ponds", "vinegar", "grand_vintage", "lost_mail", "good_news", "thin_ice", "first_snow", "false_prophet", "star_shower", "museum_theft", "great_exhibition", "spring_dries", "spring_gushes", "band_splits", "grand_concert", "moths", "new_fashion", "slugs", "blossom_year", "mountain_fog", "mountain_rescue", "false_suspicion", "riddle_solved", "coffee_ban", "grandmaster", "faked_results", "proof_found", "wrong_forecast", "perfect_forecast", "highwaymen", "noble_guest", "gold_swindler", "grand_fireworks", "scandal_portrait", "masterpiece", "boiler_bursts", "steam_holiday", "frame_falls", "helping_hands", "crew_asleep", "crew_heroes", "falcon_lost", "falcon_queen", "derailment", "royal_train", "gas_leak", "balloon_day", "stage_flop", "standing_ovation", "cashbox_empty", "golden_year", "garbled_telegram", "good_wire", "ghost_picture", "picture_day", "match_brawl", "cup_win", "bed_bugs", "famous_guest", "lion_loose", "grand_gala", "lost_on_trip", "great_find", "angry_swarm", "honey_year", "lantern_fire", "night_of_wishes", "bike_crash", "record_ride", "zoo_escape", "zoo_birth", "blackout", "festival_of_lights", "wrong_mushroom", "mushroom_year", "spoiled_cellar", "golden_wheel", "teachers_quarrel", "bright_evening", "beaver_flood", "beaver_family", "green_batch", "rose_soap", "weak_brine", "white_gold", "rag_thieves", "fine_paper", "cracked_bell", "bell_rings", "insulted_guest", "toy_day", "overheard_call", "far_call", "film_fire", "box_office_hit", "tram_crash", "free_rides", "roof_leak", "mended_roofs", "night_raid", "giant_pumpkin", "lost_heirloom", "attic_treasure", "bad_haircut", "new_hairdo", "false_report", "golden_hour", "car_in_pond", "grand_tour", "broken_chair", "new_furniture", "river_rescue", "perfect_dive", "ice_melts", "ice_cream_day", "camp_storm", "campfire_night", "wrong_tooth", "golden_smile", "crash_landing", "loop_flight", "branch_breaks", "secret_club", "prank_too_far", "lantern_parade", "scandal_novel", "reading_fever", "cake_collapses", "cake_for_all", "boat_tips", "park_concert", "wheel_stops", "night_of_lights", "gondola_stops", "summit_day", "loaves_mixed", "cake_day", "bought_fish", "fishing_contest", "clock_wrong", "gift_hour", "vine_takes_over", "night_bloom", "false_headline", "exclusive", "steamer_aground", "moonlight_trip", "wrong_elder", "scarecrow_day", "cart_rolls", "free_ice", "wrong_patient", "all_healthy", "wrong_culprit", "case_closed", "snow_slide", "ski_cup", "capsule_stuck", "express_day", "vat_overflows", "chocolate_day", "capsule_lost", "capsule_open", "one_umbrella", "lost_found", "runaway_cart", "cart_race", "nest_on_chimney", "stork_luck", "pipe_bursts", "free_water", "wrong_face", "fountain_day", "lost_in_maze", "maze_prize", "one_too_few", "nursery_song", "raft_breaks", "raft_race", "wrong_letter", "pen_friend", "lamp_out", "bright_lamp", "lift_stops", "sale_day", "fly_on_lens", "new_star", "brush_stuck", "lucky_button", "kite_in_tower", "good_wind", "red_sock", "soap_day", "tunnel_caves_in", "bridge_day", /* [Harbour] [Deep mine] [Lending] [Printing] [Daughter village] [Youth] [Petitions] [Town] [War] */ "fire", "house_rebuilt", "wolves", "good_hunt", "flood", "flood_silt", "traders", "tax_collector", "tax_relief", "preacher", "unity_sermon", "inheritance", "inheritance_settled", "missing_child", "child_found", "theft", "thief_repents", "council", "gilde_frieden"];

interface Feud { g: number; st: number; day: number; fights: number; why?: string; court?: boolean; fightAt?: number; again?: boolean }

type QKind = "tax" | "poor_relief" | "strangers" | "stranger_stay" | "banish" | "wolf_hunt" | "project" | "refuse_tax" | "depose_priest"
  | "ext"; // [Figures] motion of another module (handler in Drama.extMotions, e.g. server/figures.ts)
export interface Question { kind: QKind; subject?: string; dir?: 1 | -1; project?: string; prio: number; /** [Figures] */ ext?: string; arg?: string; by?: string }
/** [Figures] handler for council motions filed by other modules (registered at runtime; questions persist as plain data) */
export interface ExtMotion {
  text(q: Question): { title: string; yes: string; no: string; lage: string };
  lean(a: Agent, q: Question): number;
  apply(q: Question, pass: boolean): string;
}

interface Timer { at: number; kind: string; a?: string; b?: string; n?: number; s?: string }

interface Project { id: string; progress: number }
const PROJECTS: Record<string, { cost: number; days: number }> = {
  brunnen: { cost: 250, days: 15 },
  kornspeicher: { cost: 400, days: 25 },
  bruecke: { cost: 300, days: 20 },
  palisade: { cost: 300, days: 20 },
};
const projectText = (id: string) => TX.projects[id]!;
const TAX_STEPS = [0, 0.005, 0.01, 0.02, 0.03];

interface Burned { since: number; rebuildDay: number; family: string[]; host?: string }
interface Secret { thief: string; victim: string; amount: number; food: boolean; day: number }

export interface DramaSave {
  tension: number; nextEventDay: number; lastCrisisDay: number;
  history: { ev: string; day: number }[];
  feuds: Record<string, Feud>;
  rep: Record<string, number>;
  record: Record<string, number>;
  rules: { tax: number; strangers: boolean; poorRelief: boolean; refuseTax: boolean; projects: Project[]; built: string[] };
  agenda: Question[]; lastCouncilDay: number; councils: { day: number; kind: string; /** [Pacing] urgent questions do not use up the season */ urgent?: boolean; /** something to be built */ work?: boolean }[];
  timers: Timer[];
  burned: Record<string, Burned>;
  wolvesUntil: number; lordAngry: boolean; millBrokenUntil: number;
  preacher?: { id: string; until: number };
  missing?: { child: string; since: number; nights: number };
  injured: Record<string, number>;
  secrets: Secret[];
  fireVictims?: string[];
  priestSince: number; noPriestDays: number; priestComing: boolean; lastDoctrine?: string;
  stats: Record<string, number>;
}

const sig = (x: number) => 1 / (1 + Math.exp(-x));

const OUTSIDE_NEWS = TX.outsideNews;
const GOODS = TX.goods;

const DOCTRINES: { id: string; b: Partial<Record<Belief, number>> }[] = [
  { id: "streng", b: { Glaube: 0.95, Neues: -0.75, Fremde: -0.5, Obrigkeit: 0.7 } },
  { id: "milde", b: { Glaube: 0.6, Teilen: 0.85, Fremde: 0.7, Neues: 0.3 } },
  { id: "aufgeklärt", b: { Glaube: 0.45, Neues: 0.8, Fremde: 0.3, Obrigkeit: -0.2 } },
  { id: "fleiß", b: { Glaube: 0.75, Teilen: -0.55, Obrigkeit: 0.6, Neues: -0.2 } },
  { id: "armut", b: { Glaube: 0.85, Teilen: 0.9, Obrigkeit: -0.6, Fremde: 0.2 } },
];

/** Schicksal event catalogue: tier 1 light, 2 medium, 3 crisis; seasonal weights; minimum gap in days */
/** [Maturity] natural events only strike when the village is ready for them (server/reife.ts); god mode does not ask */
export const EVENT_GATE: Partial<Record<GodEvent, Gate>> = { storm: "storm", wolves: "wild", missing_child: "wild", fire: "fire", flood: "disaster", harvest_fail: "disaster", plague: "illness" };
const EVENTS: { ev: GodEvent; tier: 1 | 2 | 3; gap: number; s: Record<Season, number> }[] = [
  { ev: "storm", tier: 1, gap: 14, s: { spring: 1, summer: 1.4, autumn: 1, winter: 0.3 } },
  { ev: "festival", tier: 1, gap: 25, s: { spring: 0.7, summer: 1.2, autumn: 1.4, winter: 0.5 } },
  { ev: "stranger", tier: 1, gap: 20, s: { spring: 1.2, summer: 1.2, autumn: 0.8, winter: 0.3 } },
  { ev: "found_purse", tier: 1, gap: 25, s: { spring: 1, summer: 1, autumn: 1, winter: 1 } },
  { ev: "traders", tier: 1, gap: 25, s: { spring: 1, summer: 1.3, autumn: 1.1, winter: 0 } },
  { ev: "preacher", tier: 1, gap: 50, s: { spring: 1, summer: 1, autumn: 0.8, winter: 0.2 } },
  { ev: "missing_child", tier: 2, gap: 50, s: { spring: 0.8, summer: 1.2, autumn: 1, winter: 0.3 } },
  { ev: "wolves", tier: 2, gap: 80, s: { spring: 0.4, summer: 0.1, autumn: 1, winter: 2 } },
  { ev: "fire", tier: 2, gap: 90, s: { spring: 0.6, summer: 0.8, autumn: 1, winter: 1.5 } },
  { ev: "tax_collector", tier: 2, gap: 150, s: { spring: 0.2, summer: 0.4, autumn: 2.5, winter: 0.5 } },
  { ev: "harvest_fail", tier: 3, gap: 150, s: { spring: 0, summer: 0.8, autumn: 2, winter: 0 } },
  { ev: "flood", tier: 3, gap: 120, s: { spring: 2.5, summer: 0.3, autumn: 0.8, winter: 0 } },
  { ev: "plague", tier: 3, gap: 240, s: { spring: 0.4, summer: 0.5, autumn: 0.4, winter: 0.3 } },
];

/** [Rebuilding] what is to be built, moved or dug: it has a turn of its own and does not use up the questions of the season */
const WORKS = ["entw_projekt", "umbau", "erdbau"];

export class Drama {
  tension = 0.35;
  nextEventDay = -1;
  lastCrisisDay = -1;
  history: { ev: string; day: number }[] = [];
  feuds: Record<string, Feud> = {};
  rep: Record<string, number> = {};
  record: Record<string, number> = {};
  rules = { tax: 0.01, strangers: true, poorRelief: false, refuseTax: false, projects: [] as Project[], built: [] as string[] };
  agenda: Question[] = [];
  lastCouncilDay = -99;
  councils: { day: number; kind: string; urgent?: boolean; /** something to be built */ work?: boolean }[] = [];
  timers: Timer[] = [];
  burned: Record<string, Burned> = {};
  wolvesUntil = 0; lordAngry = false; millBrokenUntil = 0;
  preacher?: { id: string; until: number };
  missing?: { child: string; since: number; nights: number };
  injured: Record<string, number> = {};
  secrets: Secret[] = [];
  fireVictims: string[] = [];
  priestSince = 0; noPriestDays = 0; priestComing = false; lastDoctrine?: string;
  /** counters for tuning / tests */
  stats: Record<string, number> = {};
  private viewCache?: VillageView;
  /** [Figures] handlers for "ext" motions (not persisted; registered by their modules) */
  extMotions: Record<string, ExtMotion> = {};
  /** [Figures] put a question on the village council agenda (e.g. a motion by a special figure) */
  motion(q: Question) { this.ask(q); }
  /** [Talk] what the council is talking about just now, and how somebody leans */
  pendingTitle(): string | undefined { const q = this.pending ?? this.agenda[0]; return q && !(q.kind === "ext" && !this.extMotions[q.ext ?? ""]) ? this.qText(q).title : undefined; }
  leanOf(a: Agent): number { const q = this.pending ?? this.agenda[0]; return q ? this.lean(a, q) : 0; }
  /** [Figures] is a question of this ext kind (and subject) already pending? */
  hasMotion(ext: string, key?: string) { const m = (q?: Question) => !!q && q.kind === "ext" && q.ext === ext && (key === undefined || q.subject === key || q.arg === key); return this.agenda.some(m) || m(this.pending); }
  private councilBusy = false;
  private autoFlag = false;
  /** the running event was chosen by Fate, not by god mode */
  get byFate() { return this.autoFlag; }
  private viewAt = -1;

  constructor(private s: Sim) {}

  // ================================================================== persistence
  save(): DramaSave {
    return {
      tension: this.tension, nextEventDay: this.nextEventDay, lastCrisisDay: this.lastCrisisDay, history: this.history,
      feuds: this.feuds, rep: this.rep, record: this.record, rules: this.rules, agenda: this.agenda,
      lastCouncilDay: this.lastCouncilDay, councils: this.councils, timers: this.timers, burned: this.burned,
      wolvesUntil: this.wolvesUntil, lordAngry: this.lordAngry, millBrokenUntil: this.millBrokenUntil,
      preacher: this.preacher, missing: this.missing, injured: this.injured, secrets: this.secrets, fireVictims: this.fireVictims,
      priestSince: this.priestSince, noPriestDays: this.noPriestDays, priestComing: this.priestComing, lastDoctrine: this.lastDoctrine,
      stats: this.stats,
    };
  }
  load(d?: Partial<DramaSave>) {
    const day = this.s.dayAbs();
    if (!d) { // old save: start calm-ish, first event in a few days, no crisis for a month
      this.nextEventDay = day + 3; this.lastCrisisDay = day - 30; this.priestSince = day - 2000;
      return;
    }
    Object.assign(this, {
      tension: d.tension ?? 0.35, nextEventDay: d.nextEventDay ?? day + 3, lastCrisisDay: d.lastCrisisDay ?? day - 30,
      history: d.history ?? [], feuds: d.feuds ?? {}, rep: d.rep ?? {}, record: d.record ?? {},
      agenda: d.agenda ?? [], lastCouncilDay: d.lastCouncilDay ?? -99, councils: d.councils ?? [], timers: d.timers ?? [],
      burned: d.burned ?? {}, wolvesUntil: d.wolvesUntil ?? 0, lordAngry: d.lordAngry ?? false, millBrokenUntil: d.millBrokenUntil ?? 0,
      preacher: d.preacher, missing: d.missing, injured: d.injured ?? {}, secrets: d.secrets ?? [], fireVictims: d.fireVictims ?? [],
      priestSince: d.priestSince ?? day - 2000, noPriestDays: d.noPriestDays ?? 0, priestComing: d.priestComing ?? false,
      lastDoctrine: d.lastDoctrine, stats: d.stats ?? {},
    });
    this.rules = { tax: 0.01, strangers: true, poorRelief: false, refuseTax: false, projects: [], built: [], ...(d.rules ?? {}) };
    this.viewCache = undefined;
  }

  // ================================================================== small helpers
  private get r() { return this.s.rng; }
  private T() { return this.s.T; }
  private day() { return this.s.dayAbs(); }
  private count(k: string, n = 1) { this.stats[k] = (this.stats[k] ?? 0) + n; }
  private ag(id?: string) { const a = id ? this.s.agents.get(id) : undefined; return a?.alive ? a : undefined; }
  private name(a: Agent) { return a.info.name; }
  private first(a: Agent) { return this.s.first(a); }
  private female(a: Agent) { return a.info.sex === "f"; }
  private adults(min = 18) { return this.s.living().filter((a) => this.s.age(a) >= min && a.info.job !== "child"); }
  private addRel(a: Agent, b: Agent, d: number) { this.s.setRel(a, b, (a.rel[b.info.id] ?? 0) + d); }
  private emo(a: Agent, e: Emotion, i: number) { this.s.setEmotion(a, e, i); }
  private everyoneLearns() { const e = this.s.chronicle[this.s.chronicle.length - 1]; if (e) for (const a of this.s.living()) this.s.learn(a, e.id); }
  private chron(kind: ChronicleEntry["kind"], text: string, ids: string[], all = false, witness = 6) {
    this.s.addChron(kind, text, ids, witness);
    if (all) this.everyoneLearns();
    this.dirty();
  }
  /** recurring / smaller drama news: through sim.story() (rate limit + novelty filter); returns false if not told */
  private tell(key: string, coolDays: number, kind: ChronicleEntry["kind"], text: string, ids: string[], all = false, witness = 6): boolean {
    const ok = this.s.story(key, coolDays, kind, text, ids, witness);
    if (ok && all) this.everyoneLearns();
    if (ok) this.dirty();
    return ok;
  }
  /** [Life] night watch protection 0..0.7 (0 if the module is missing) */
  private watch(): number { try { return clamp(this.s.life?.nightWatch?.() ?? 0, 0, 0.7); } catch { return 0; } }
  private dirty() { this.viewCache = undefined; }
  private awake(a: Agent) { return a.task?.kind !== "sleep" && this.s.age(a) >= 3; }
  private byKind(k: Building["kind"]) { return this.s.buildings.find((b) => b.kind === k); }
  private atHour(h: number, dayOffset = 0) { return (this.day() + dayOffset) * MINUTES_PER_DAY + h * 60; }
  private nextHour(h: number) { const t = this.atHour(h); return t > this.T() ? t : t + MINUTES_PER_DAY; }
  private timer(t: Timer) {
    this.timers.push(t);
    this.timers.sort((x, y) => x.at - y.at);
  }
  private household(a: Agent) { return this.s.living().filter((x) => x.info.homeId === a.info.homeId); }
  private isFamily(a: Agent, b: Agent) {
    return a.spouse === b.info.id || a.info.parents.includes(b.info.id) || b.info.parents.includes(a.info.id) || a.info.parents.some((p) => b.info.parents.includes(p));
  }
  priest() { return this.s.living().find((p) => p.info.job === "priest"); }
  repOf(a: Agent) { return this.rep[a.info.id] ?? 0; }
  addRep(a: Agent, d: number) { this.rep[a.info.id] = clamp(this.repOf(a) + d, -1, 1); }

  /** send agents somewhere visible (outdoor tiles) for a while */
  private gather(list: Agent[], tiles: Pt[], activity: "working" | "talking" | "idle" | "praying" | "mourning" | "exploring" | "trading", minutes: number, intentWalk: string, intentDo: string | ((a: Agent) => string), kind = "drama") {
    for (const a of list) {
      if (!a.alive || this.s.age(a) < 3) continue;
      const { outside } = this.s.taskHelpers(a);
      this.s.assign(a, outside(tiles, activity, minutes * this.r.range(0.8, 1.2), intentWalk, typeof intentDo === "string" ? intentDo : intentDo(a), { kind, noTalk: kind === "pranger" || kind === "lost" }));
    }
  }

  /**
   * yes/no decision of agent `a`: the AI (persona + situation) if available, otherwise the rule
   * probability. `need` given → the AI's answer is shaped by the conscience curve (moral decisions).
   * Without AI the callback runs synchronously.
   */
  private yesNo(a: Agent, present: Agent[], lage: string, instr: string, yes: string, no: string, ruleP: number, cb: (yes: boolean, p: number) => void, need?: number) {
    const ai = this.s.ai;
    const pr = ai?.askNoul(persona(this.s, a, present) + TX.situation + lage, instr, yes, no);
    if (pr) {
      void pr.then((p) => {
        const q = p === null ? ruleP : need !== undefined ? conscienceCurve(p, a, need) : 0.7 * p + 0.3 * ruleP;
        if (p !== null) this.count("jeff");
        cb(this.r.chance(q), q);
      });
      return;
    }
    cb(this.r.chance(ruleP), ruleP);
  }

  // ================================================================== hooks from sim.ts
  /** heated dispute between a and b (w: 0.3 small … 1 real quarrel) */
  onDispute(a: Agent, b: Agent, w: number, why?: string) {
    if (!a.alive || !b.alive || a === b) return;
    if (this.s.age(a) < 12 || this.s.age(b) < 12) return;
    const k = this.s.pair(a, b);
    const f = this.feuds[k] ??= { g: 0, st: 0, day: this.day(), fights: 0 };
    const stub = (a.info.temperament.stubbornness + b.info.temperament.stubbornness) / 2;
    const angry = (a.emotion === "anger" ? 0.04 : 0) + (b.emotion === "anger" ? 0.04 : 0);
    const fam = this.isFamily(a, b) ? 0.6 : 1;
    f.g = clamp(f.g + w * (0.1 + 0.12 * stub + angry) * (f.st >= 1 ? 1.4 : 1) * (1 - 0.6 * Math.max(0, this.s.mutual(a, b))) * fam);
    f.day = this.day();
    if (why) f.why = this.s.chronist.because(why); else f.why ??= this.s.chronist.cause(a, b); // [Wording] a quarrel is always about something
    this.count("disputes");
    this.escalate(a, b, f);
  }
  /** friendly conversation / consolation: grudges melt a little */
  onAmity(a: Agent, b: Agent) {
    const f = this.feuds[this.s.pair(a, b)];
    if (f) f.g = Math.max(0, f.g - 0.06);
  }
  /** a newcomer arrived (stranger event or migration): the village council may decide whether they may stay */
  onArrival(s: Agent) {
    if (!this.rules.strangers) {
      this.timer({ at: this.T() + this.r.range(1, 2) * MINUTES_PER_DAY, kind: "stranger_leave", a: s.info.id });
      return;
    }
    if (this.r.chance(0.5)) this.ask({ kind: "stranger_stay", subject: s.info.id, prio: 2 });
  }
  /** may newcomers settle at all? (rule decided by the village council; for migration code) */
  strangersAllowed() { return this.rules.strangers; }
  /** [Money] a council work that is built and not decayed */
  works(id: string) { return this.rules.built.includes(id) && (this.s.geld?.eff(id) ?? 1) > 0.5; }
  /** priest gone: drama sends a new priest instead of making a farmer the priest (returns true = handled) */
  priestVacancy(): boolean {
    if (!this.priestComing) {
      this.priestComing = true;
      this.timer({ at: this.T() + this.r.range(2, 5) * MINUTES_PER_DAY, kind: "priest_arrive", s: "vakant" });
    }
    return true;
  }
  onDeath(a: Agent) {
    for (const k of Object.keys(this.feuds)) if (k.split("+").includes(a.info.id)) delete this.feuds[k];
    delete this.injured[a.info.id];
    this.inheritance(a);
    if (this.missing?.child === a.info.id) this.missing = undefined;
    this.dirty();
  }

  // ================================================================== time
  step() {
    while (this.timers.length && this.timers[0]!.at <= this.T()) {
      const t = this.timers.shift()!;
      try { this.runTimer(t); } catch (e) { console.error("[drama] timer", t.kind, e); }
    }
  }

  daily() {
    const d = this.day();
    const living = this.s.living();
    // reputation drifts back to 0, rep effects on how others treat someone
    for (const [id, v] of Object.entries(this.rep)) {
      const a = this.ag(id);
      if (!a) { delete this.rep[id]; continue; }
      this.rep[id] = v * 0.996;
      if (v < -0.3) { // shunned
        for (const o of this.r.shuffle(living.filter((x) => x !== a && this.s.age(x) >= 14)).slice(0, 3)) this.addRel(o, a, -0.015 * -v);
        a.needs.social = clamp(a.needs.social + 0.05);
      } else if (v > 0.3) for (const o of this.r.shuffle(living.filter((x) => x !== a)).slice(0, 3)) this.addRel(o, a, 0.01 * v);
    }
    // injuries
    for (const [id, until] of Object.entries(this.injured)) {
      const a = this.ag(id);
      if (!a || until < this.T()) { delete this.injured[id]; continue; }
      a.needs.energy = Math.min(a.needs.energy, 0.35);
    }
    this.dailyFeuds();
    this.dailyEconomy(d);
    this.dailyPriest(d);
    this.dailyWolves();
    this.dailyBurned(d);
    this.dailySecrets();
    this.dailyThieves();
    this.schicksal(d);
    this.dailyCouncil(d);
    this.dirty();
  }

  private runTimer(t: Timer) {
    const a = this.ag(t.a), b = this.ag(t.b);
    switch (t.kind) {
      case "event": this.fire(t.s as GodEvent, true); break;
      case "theft": if (a) this.theft(a, t.n === 1); break;
      case "fight": if (a && b) this.fight(a, b); break;
      case "court": if (a) this.court(a, b, t.s ?? "theft", t.n ?? 0); break;
      case "pranger": if (a) this.pranger(a); break;
      case "council": this.councilOpen(); break;
      case "council_tally": this.councilTally(); break;
      case "hunt": this.huntStart(); break;
      case "hunt_end": this.huntEnd(t.s ?? ""); break;
      case "search_end": this.searchEnd(); break;
      case "preach": this.preach(); break;
      case "preacher_leave": this.preacherLeave(); break;
      case "stranger_leave": if (a) this.depart(a, SIM.cause.movedOn, TX.strangerNotAllowed(this.name(a)), "arrival"); break;
      case "priest_arrive": this.newPriest((t.s ?? "vakant") as PriestReason); break;
      case "traders_day2": this.tradersDay2(); break;
      case "fire_out": this.fireOut(t.s ?? ""); break;
      case "plague_over": break; // [Illness] old saves: krankheit.ts tells when it is over
    }
  }

  // ================================================================== Fate (event director)
  private schicksal(d: number) {
    const feudHeat = Object.values(this.feuds).filter((f) => f.st >= 2).length;
    this.tension = clamp(this.tension + 0.014 + 0.003 * feudHeat - (this.s.festivalUntil > this.T() ? 0.02 : 0));
    if (this.nextEventDay < 0) this.nextEventDay = d + 3;
    if (this.lastCrisisDay < -1) this.lastCrisisDay = d - 30;
    if (d < this.nextEventDay) return;
    const ev = this.pickEvent(d);
    if (!ev) { this.nextEventDay = d + 2; return; }
    // the event happens during the day
    const h = ev === "fire" ? this.r.range(17, 22) : ev === "missing_child" ? this.r.range(14, 16) : this.r.range(8, 15);
    this.timer({ at: this.atHour(h), kind: "event", s: ev });
    this.nextEventDay = d + 99; // set properly when it fires
  }

  private pickEvent(d: number): GodEvent | undefined {
    const season = this.s.season();
    const st = this.s.stats();
    const pop = st.population;
    const last = this.history.slice(-3).map((h) => h.ev);
    const lastDay = (ev: string) => { for (let i = this.history.length - 1; i >= 0; i--) if (this.history[i]!.ev === ev) return this.history[i]!.day; return -9999; };
    const kids = this.s.living().some((a) => a.info.job === "child" && this.s.age(a) >= 4 && this.s.age(a) <= 12);
    const sinceCrisis = d - this.lastCrisisDay;
    const cands = EVENTS.filter((e) => d - lastDay(e.ev) >= e.gap && e.s[season] > 0).filter((e) => {
      const gate = EVENT_GATE[e.ev]; if (gate && !this.s.reife.open(gate)) return false; // [Maturity]
      if (e.ev === "missing_child" && !kids) return false;
      if (e.ev === "fire" || e.ev === "flood") { const k = this.s.signalturm.warn() * (e.ev === "fire" ? this.s.feger.fire() : this.s.erdbau.flood()); if (k < 1 && !this.r.chance(k)) return false; } // [Chimney sweep] [Signal tower]
      if (e.ev === "plague" && (!this.s.krank.seriousPossible() || this.s.plagueUntil > this.T() || sinceCrisis < 70)) return false;
      if (e.ev === "harvest_fail" && this.s.food < pop * 40) return false;
      if (e.ev === "preacher" && this.preacher) return false;
      if (e.ev === "wolves" && this.wolvesUntil > this.T()) return false;
      if (e.ev === "tax_collector" && this.s.geld?.enabled) return false; // [Money] the liege lord demands his interest on a fixed day (server/geld.ts)
      if (e.tier === 3 && (sinceCrisis < 45 || this.tension < 0.4 || st.avgMood < -0.25)) return false;
      return true;
    });
    if (!cands.length) return undefined;
    const w = (e: typeof EVENTS[number]) => {
      let x = e.s[season];
      if (e.tier === 1) x *= 1.2;
      if (e.tier === 2) x *= 0.4 + this.tension * 1.4;
      if (e.tier === 3) x *= 3 * (this.tension - 0.3) + Math.max(0, sinceCrisis - 55) * 0.05;
      const gate = EVENT_GATE[e.ev]; if (gate) x *= 0.3 + 0.7 * this.s.reife.level(gate); // [Maturity] rare at first
      if (last.includes(e.ev)) x *= 0.1;
      if (st.avgMood < 0.1 && (e.ev === "festival" || e.ev === "traders")) x *= 2.5;
      if (e.ev === "traders" && this.works("bruecke")) x *= 1.8 * (this.s.geld?.lvlFactor("bruecke") ?? 1);
      if (e.ev === "wolves" && this.works("palisade")) x *= 0.5 / (this.s.geld?.lvlFactor("palisade") ?? 1);
      if (e.ev === "wolves") x *= this.s.wild.wolves(); // [Wild] hungry when there is no game
      if (e.ev === "plague" && this.works("brunnen")) x *= 0.5 / (this.s.geld?.lvlFactor("brunnen") ?? 1);
      return x;
    };
    return this.r.weighted(cands, w).ev;
  }

  private note(ev: string, auto: boolean) {
    const d = this.day();
    this.history.push({ ev, day: d });
    if (this.history.length > 40) this.history.shift();
    const def = EVENTS.find((e) => e.ev === ev);
    const tier = def?.tier ?? 1;
    if (tier === 3) { this.tension = 0.05; this.lastCrisisDay = d; }
    else if (tier === 2) this.tension = Math.max(0, this.tension - 0.18);
    else this.tension = Math.max(0, this.tension - 0.05);
    // cool-down after crises, otherwise one notable event every ~1–2 weeks
    if (auto || d + 3 > this.nextEventDay) this.nextEventDay = d + (tier === 3 ? this.r.int(14, 20) : tier === 2 ? this.r.int(8, 13) : this.r.int(6, 11));
    this.count("ev:" + ev);
  }

  /** run an event now (auto = chosen by Fate) */
  private fire(ev: GodEvent, auto: boolean) {
    const s = this.s;
    if (auto && ["harvest_fail", "stranger", "storm", "festival", "plague", "found_purse"].includes(ev)) {
      // classic events live in sim.god(); it calls back into god() → note()
      const food0 = s.food;
      this.autoFlag = true;
      try { s.god(ev); } finally { this.autoFlag = false; }
      if (ev === "harvest_fail") {
        if (this.rules.built.includes("kornspeicher")) {
          s.food += food0 * 0.3;
          this.chron("event", TX.granarySaves, [], true);
        }
        this.hardship();
      }
      if (ev === "plague") {
        this.hardship();
      }
      return;
    }
    this.god(ev, auto);
  }

  /** god-mode / Fate entry point; returns true if handled here (otherwise sim.god continues) */
  god(ev: GodEvent, auto = false): boolean {
    const s = this.s;
    if (ev !== "council" && ev !== "theft") this.note(ev, auto || this.autoFlag);
    switch (ev) {
      case "new_priest": this.newPriest("gott"); return true;
      case "fire": this.fireEvent(); this.s.signalturm.seen("fire"); return true;
      case "frost": case "thaw": case "drought": case "rain": this.s.jahr.god(ev); return true; // [Seasons]
      case "robbers": case "robbers_gone": this.s.ordnung.god(ev); return true; // [Order]
      case "boat_accident": case "big_catch": this.s.fluss.god(ev); return true; // [River]
      case "blight": case "fruit_year": this.s.obst.god(ev); return true; // [Craft]
      case "scandal": case "trusted": this.s.wahl.god(ev); return true; // [Election]
      case "foul_water": case "clean_spring": this.s.wasser.god(ev); return true; // [Water]
      case "sour_beer": case "good_brew": this.s.kueche.god(ev); return true; // [Table]
      case "boars": case "game_returns": this.s.wild.god(ev); return true; // [Wild]
      case "runaway": case "homecoming": this.s.jugend.god(ev); return true; // [Youth]
      case "grave_matter": case "comfort": this.s.bitten.god(ev); return true; // [Petitions]
      case "unrest": case "great_market": this.s.stadtleben.god(ev); return true; // [Town]
      case "war": case "peace": this.s.krieg.god(ev); return true; // [War]
      case "shipwreck": case "rich_voyage": this.s.hafen.god(ev); return true; // [Harbour]
      case "cave_in": case "rich_vein": this.s.schacht.god(ev); return true; // [Deep mine]
      case "bank_run": case "debt_relief": this.s.kredit.god(ev); return true; // [Lending]
      case "banned_book": case "good_read": this.s.druck.god(ev); return true; // [Printing]
      case "hungry_daughter": case "daughter_feast": this.s.tochter.god(ev); return true; // [Daughter village]
      case "prejudice": case "welcome_feast": this.s.fremde.god(ev); return true; // [Newcomers]
      case "sabotage": case "fair_play": this.s.rivale.god(ev); return true; // [Rival town]
      case "scaffold_falls": case "masterstroke": this.s.grosswerk.god(ev); return true; // [Great works]
      case "heresy": case "great_debate": this.s.denker.god(ev); return true; // [School of thought]
      case "quack": case "wonder_doctor": this.s.heiler.god(ev); return true; // [Medicine]
      case "burglary": case "quiet_night": this.s.nacht.god(ev); return true; // [After dark]
      case "mad_dog": case "litter": this.s.gefaehrten.god(ev); return true; // [Companions]
      case "old_curse": case "golden_find": this.s.grabung.god(ev); return true; // [Beneath]
      case "cutpurses": case "fair_days": this.s.messe.god(ev); return true; // [Great fair]
      case "explosion": case "breakthrough": this.s.erfinder.god(ev); return true; // [Inventors]
      case "false_relic": case "saints_day": this.s.heilige.god(ev); return true; // [Saints]
      case "dam_break": case "full_ponds": this.s.wasserbau.god(ev); return true; // [Water works]
      case "vinegar": case "grand_vintage": this.s.keller.god(ev); return true;
      case "lost_mail": case "good_news": this.s.post.god(ev); return true;
      case "thin_ice": case "first_snow": this.s.winter.god(ev); return true;
      case "false_prophet": case "star_shower": this.s.himmel.god(ev); return true;
      case "museum_theft": case "great_exhibition": this.s.museum.god(ev); return true;
      case "spring_dries": case "spring_gushes": this.s.therme.god(ev); return true;
      case "band_splits": case "grand_concert": this.s.musik.god(ev); return true;
      case "moths": case "new_fashion": this.s.mode.god(ev); return true;
      case "slugs": case "blossom_year": this.s.garten.god(ev); return true;
      case "mountain_fog": case "mountain_rescue": this.s.eremit.god(ev); return true;
      case "false_suspicion": case "riddle_solved": this.s.raetsel.god(ev); return true;
      case "coffee_ban": case "grandmaster": this.s.kaffee.god(ev); return true;
      case "faked_results": case "proof_found": this.s.akademie.god(ev); return true;
      case "wrong_forecast": case "perfect_forecast": this.s.wetterwarte.god(ev); return true;
      case "highwaymen": case "noble_guest": this.s.kutsche.god(ev); return true;
      case "gold_swindler": case "grand_fireworks": this.s.alchemie.god(ev); return true;
      case "scandal_portrait": case "masterpiece": this.s.maler.god(ev); return true;
      case "boiler_bursts": case "steam_holiday": this.s.maschine.god(ev); return true;
      case "frame_falls": case "helping_hands": this.s.richtfest.god(ev); return true;
      case "crew_asleep": case "crew_heroes": this.s.feuerwehr.god(ev); return true;
      case "falcon_lost": case "falcon_queen": this.s.falken.god(ev); return true;
      case "derailment": case "royal_train": this.s.eisenbahn.god(ev); return true;
      case "gas_leak": case "balloon_day": this.s.gaslicht.god(ev); return true;
      case "stage_flop": case "standing_ovation": this.s.theater.god(ev); return true;
      case "cashbox_empty": case "golden_year": this.s.kasse.god(ev); return true;
      case "garbled_telegram": case "good_wire": this.s.telegraf.god(ev); return true;
      case "ghost_picture": case "picture_day": this.s.photo.god(ev); return true;
      case "match_brawl": case "cup_win": this.s.ballspiel.god(ev); return true;
      case "bed_bugs": case "famous_guest": this.s.hotel.god(ev); return true;
      case "lion_loose": case "grand_gala": this.s.zirkus.god(ev); return true;
      case "lost_on_trip": case "great_find": this.s.ausflug.god(ev); return true;
      case "angry_swarm": case "honey_year": this.s.imker.god(ev); return true;
      case "lantern_fire": case "night_of_wishes": this.s.nachtmarkt.god(ev); return true;
      case "bike_crash": case "record_ride": this.s.rad.god(ev); return true;
      case "zoo_escape": case "zoo_birth": this.s.zoo.god(ev); return true;
      case "blackout": case "festival_of_lights": this.s.strom.god(ev); return true;
      case "wrong_mushroom": case "mushroom_year": this.s.pilze.god(ev); return true;
      case "spoiled_cellar": case "golden_wheel": this.s.kaeserei.god(ev); return true;
      case "teachers_quarrel": case "bright_evening": this.s.abend.god(ev); return true;
      case "beaver_flood": case "beaver_family": this.s.biber.god(ev); return true;
      case "green_batch": case "rose_soap": this.s.seife.god(ev); return true;
      case "weak_brine": case "white_gold": this.s.saline.god(ev); return true;
      case "rag_thieves": case "fine_paper": this.s.papiermuehle.god(ev); return true;
      case "cracked_bell": case "bell_rings": this.s.glocke.god(ev); return true;
      case "insulted_guest": case "toy_day": this.s.spielzeug.god(ev); return true;
      case "overheard_call": case "far_call": this.s.telefon.god(ev); return true;
      case "film_fire": case "box_office_hit": this.s.kino.god(ev); return true;
      case "tram_crash": case "free_rides": this.s.tram.god(ev); return true;
      case "roof_leak": case "mended_roofs": this.s.handwerk.god(ev); return true;
      case "night_raid": case "giant_pumpkin": this.s.lauben.god(ev); return true;
      case "lost_heirloom": case "attic_treasure": this.s.flohmarkt.god(ev); return true;
      case "bad_haircut": case "new_hairdo": this.s.barbier.god(ev); return true;
      case "false_report": case "golden_hour": this.s.radio.god(ev); return true;
      case "car_in_pond": case "grand_tour": this.s.auto.god(ev); return true;
      case "broken_chair": case "new_furniture": this.s.tischler.god(ev); return true;
      case "river_rescue": case "perfect_dive": this.s.badestelle.god(ev); return true;
      case "ice_melts": case "ice_cream_day": this.s.eiskeller.god(ev); return true;
      case "camp_storm": case "campfire_night": this.s.zeltlager.god(ev); return true;
      case "wrong_tooth": case "golden_smile": this.s.zahn.god(ev); return true;
      case "crash_landing": case "loop_flight": this.s.flieger.god(ev); return true;
      case "branch_breaks": case "secret_club": this.s.baumhaus.god(ev); return true;
      case "prank_too_far": case "lantern_parade": this.s.kuerbisnacht.god(ev); return true;
      case "scandal_novel": case "reading_fever": this.s.leihbuch.god(ev); return true;
      case "cake_collapses": case "cake_for_all": this.s.konditorei.god(ev); return true;
      case "boat_tips": case "park_concert": this.s.stadtpark.god(ev); return true;
      case "wheel_stops": case "night_of_lights": this.s.riesenrad.god(ev); return true;
      case "gondola_stops": case "summit_day": this.s.seilbahn.god(ev); return true;
      case "loaves_mixed": case "cake_day": this.s.backofen.god(ev); return true;
      case "bought_fish": case "fishing_contest": this.s.angeln.god(ev); return true;
      case "clock_wrong": case "gift_hour": this.s.uhrmacher.god(ev); return true;
      case "vine_takes_over": case "night_bloom": this.s.palmenhaus.god(ev); return true;
      case "false_headline": case "exclusive": this.s.redaktion.god(ev); return true;
      case "steamer_aground": case "moonlight_trip": this.s.raddampfer.god(ev); return true;
      case "wrong_elder": case "scarecrow_day": this.s.scheuchen.god(ev); return true;
      case "cart_rolls": case "free_ice": this.s.eiswagen.god(ev); return true;
      case "wrong_patient": case "all_healthy": this.s.tierarzt.god(ev); return true;
      case "wrong_culprit": case "case_closed": this.s.detektei.god(ev); return true;
      case "wall_falls": case "many_hands": case "house_stuck": case "moving_day": this.s.umbau.god(ev); return true;
      case "pond_leaks": case "good_earth": this.s.erdbau.god(ev); return true;
      case "own_door": case "good_find": this.s.altbauhof.god(ev); return true;
      case "poachers": case "rare_bloom": this.s.natur.god(ev); return true;
      case "express_stuck": case "relay_day": this.s.verbund.god(ev); return true;
      case "sandstorm": case "lost_city": this.s.wueste.god(ev); return true;
      case "camels_loose": case "great_caravan": this.s.rast.god(ev); return true;
      case "spring_tide": case "whales_come": this.s.kueste.god(ev); return true;
      case "rocks_fall": case "eagle_year": this.s.gebirge.god(ev); return true;
      case "horse_bolts": case "wild_herd": case "grass_fire": case "green_flush": this.s.weite.god(ev); return true;
      case "pig_eats": case "black_gold": this.s.tiefwald.god(ev); return true;
      case "caterpillar_year": case "berry_year": this.s.strauch.god(ev); return true;
      case "ducks_away": case "duck_race": this.s.entenrennen.god(ev); return true;
      case "two_maps": case "new_map": this.s.vermesser.god(ev); return true;
      case "echo_answers": case "open_air": this.s.hangbuehne.god(ev); return true;
      case "wrong_garden": case "big_dig": this.s.bagger.god(ev); return true;
      case "snow_slide": case "ski_cup": this.s.skihuette.god(ev); return true;
      case "capsule_stuck": case "express_day": this.s.rohrpost.god(ev); return true;
      case "vat_overflows": case "chocolate_day": this.s.schokofabrik.god(ev); return true;
      case "capsule_lost": case "capsule_open": this.s.zeitkapsel.god(ev); return true;
      case "one_umbrella": case "lost_found": this.s.fundbuero.god(ev); return true;
      case "runaway_cart": case "cart_race": this.s.seifenkiste.god(ev); return true;
      case "nest_on_chimney": case "stork_luck": this.s.storchennest.god(ev); return true;
      case "pipe_bursts": case "free_water": this.s.wasserturm.god(ev); return true;
      case "wrong_face": case "fountain_day": this.s.bildhauer.god(ev); return true;
      case "lost_in_maze": case "maze_prize": this.s.irrgarten.god(ev); return true;
      case "one_too_few": case "nursery_song": this.s.kinderstube.god(ev); return true;
      case "raft_breaks": case "raft_race": this.s.flossrennen.god(ev); return true;
      case "wrong_letter": case "pen_friend": this.s.flaschenpost.god(ev); return true;
      case "lamp_out": case "bright_lamp": this.s.signalturm.god(ev); return true;
      case "lift_stops": case "sale_day": this.s.kaufhaus.god(ev); return true;
      case "fly_on_lens": case "new_star": this.s.sternwarte.god(ev); return true;
      case "brush_stuck": case "lucky_button": this.s.feger.god(ev); return true;
      case "kite_in_tower": case "good_wind": this.s.drachentag.god(ev); return true;
      case "red_sock": case "soap_day": this.s.waschtag.god(ev); return true;
      case "tunnel_caves_in": case "bridge_day": this.s.stege.god(ev); return true;
      case "wolves": this.wolves(); return true;
      case "flood": this.flood(); this.s.signalturm.seen("flood"); return true;
      case "traders": this.traders(); return true;
      case "tax_collector": this.taxCollector(); return true;
      case "preacher": this.preacherArrives(); return true;
      case "inheritance": this.godInheritance(); return true;
      case "missing_child": this.missingChild(); return true;
      case "theft": {
        const cands = this.adults(12).filter((a) => a.info.job !== "priest").sort((a, b) => a.coins - b.coins);
        const t = cands[this.r.int(0, Math.min(3, cands.length - 1))];
        if (t) this.theft(t, true);
        return true;
      }
      case "council": {
        if (!this.agenda.length) { const q = this.seasonalQuestion(); if (q) this.agenda.push(q); }
        this.councilOpen(true);
        return true;
      }
      case "stranger": if (!this.rules.strangers) this.count("stranger_blocked"); return false;
      case "house_rebuilt": {
        const ids = Object.keys(this.burned);
        if (ids.length) {
          const names = ids.map((hid) => this.s.bById.get(hid)?.name ?? "").filter(Boolean);
          for (const hid of ids) this.rebuildHouse(hid, this.burned[hid]!);
          for (const a of s.living()) { a.needs.faith = clamp(a.needs.faith + 0.05); a.mood = Math.min(1, a.mood + 0.08); }
          this.chron("festival", TX.houseRebuilt(names.join(", ")), ids, true);
        } else {
          for (const a of s.living()) a.mood = Math.min(1, a.mood + 0.05);
          this.chron("event", TX.hearthBless, [], true);
        }
        return true;
      }
      case "flood_silt": {
        this.millBrokenUntil = 0;
        if (!s.economy.bless()) s.food *= 1.05;
        // the silt heals what the flood wore down: fields & bridges are put in order
        s.geld?.restoreWork("felder"); s.geld?.restoreWork("bruecke"); s.geld?.restoreWork("steinbruecke");
        for (const a of s.living()) { this.emo(a, "joy", 0.4 + a.info.temperament.sociability * 0.3); a.mood = Math.min(1, a.mood + 0.12); }
        this.count("silt");
        this.chron("event", TX.floodSilt, [], true);
        return true;
      }
      case "good_hunt": {
        let pros: Agent[] = [];
        try { pros = this.s.life?.hunters?.() ?? []; } catch { /* [Life] missing */ }
        const skill = (a: Agent) => (pros.includes(a) ? 2 : 0) + (a.info.job === "woodcutter" ? 1 : 0);
        const hunters = this.adults(16).filter((a) => !this.injured[a.info.id] && a.info.job !== "priest")
          .sort((a, b) => skill(b) - skill(a) || a.info.temperament.anxiety - b.info.temperament.anxiety).slice(0, this.r.int(4, 7));
        if (!hunters.length) return false;
        this.wolvesUntil = 0;
        const hero = [...hunters].sort((a, b) => a.info.temperament.anxiety - b.info.temperament.anxiety)[0]!;
        for (const h of hunters) { this.emo(h, "joy", 0.8); this.addRep(h, 0.05); }
        this.addRep(hero, 0.2);
        s.food += Math.max(20, s.living().length * 2);
        this.gather(hunters, s.tiles.forest, "exploring", 420, TX.huntWalk, TX.huntDo, "hunt");
        this.count("hunts"); this.count("hunt_blessed");
        this.chron("festival", TX.huntWon(this.name(hero)), [hero.info.id, ...hunters.map((a) => a.info.id)], true);
        return true;
      }
      case "child_found": {
        const m = this.missing;
        if (!m) {
          for (const a of s.living()) a.mood = Math.min(1, a.mood + 0.05);
          this.chron("event", TX.peaceRest, [], true);
          return true;
        }
        this.foundMissing(m);
        return true;
      }
      case "thief_repents": {
        const sc = this.secrets[this.secrets.length - 1];
        const t = sc ? this.ag(sc.thief) : undefined, v = sc ? this.ag(sc.victim) : undefined;
        if (sc && t && v) {
          this.secrets = this.secrets.filter((x) => x !== sc);
          if (!sc.food) { const back = Math.min(t.coins, sc.amount); t.coins -= back; v.coins += back; }
          this.emo(t, "shame", 0.7);
          t.needs.faith = clamp(t.needs.faith + 0.25);
          this.addRep(t, 0.06);
          this.addRel(v, t, 0.15); this.addRel(t, v, 0.2);
          this.count("repent");
          this.chron("event", TX.repent(this.name(t), this.name(v), sc.amount), [t.info.id, v.info.id], true);
          return true;
        }
        const giver = this.adults(18).filter((a) => a.coins > 30).sort((a, b) => b.coins - a.coins)[0];
        const poor = this.adults(18).filter((a) => a.coins < 6).sort((a, b) => a.coins - b.coins)[0];
        if (giver && poor) {
          const amt = Math.min(10, Math.floor(giver.coins * 0.9));
          if (amt > 0) {
            giver.coins -= amt; poor.coins += amt;
            this.emo(giver, "calm", 0.4); this.emo(poor, "joy", 0.7); this.addRep(giver, 0.05);
            this.chron("event", TX.almStory(this.name(giver), this.name(poor), amt), [giver.info.id, poor.info.id], true);
            return true;
          }
        }
        this.chron("event", TX.peaceRest, [], true);
        return true;
      }
      case "tax_relief": {
        this.lordAngry = false;
        const poor = this.adults(16).filter((a) => a.coins < 12).sort((a, b) => a.coins - b.coins).slice(0, 24);
        const each = 5;
        for (const a of poor) { a.coins += each; this.emo(a, "joy", 0.6); a.needs.faith = clamp(a.needs.faith + 0.05); }
        this.count("tax_relief", poor.length);
        if (poor.length) this.chron("event", TX.taxRelief(poor.length, each), poor.map((a) => a.info.id), true);
        else this.chron("event", TX.peaceRest, [], true);
        return true;
      }
      case "inheritance_settled": {
        if (!this.settleFeud(TX.inheritanceWhy)) this.chron("event", TX.peaceRest, [], true);
        return true;
      }
      case "gilde_frieden": {
        if (!this.settleFeud()) this.chron("event", TX.peaceRest, [], true);
        return true;
      }
      case "unity_sermon": {
        const pr = this.priest();
        const p = this.ag(this.preacher?.id);
        if (pr && p) this.reconcile(pr, p, "god", undefined);
        if (this.preacher) {
          if (p) this.depart(p, SIM.cause.movedOn, TX.preacherLeaves(this.name(p)), "misc");
          this.preacher = undefined;
        }
        for (const a of s.living()) { a.needs.faith = clamp(a.needs.faith + 0.06); a.mood = Math.min(1, a.mood + 0.05); }
        const ids = [...(pr ? [pr.info.id] : []), ...(p ? [p.info.id] : [])];
        this.chron("event", TX.unitySermon(pr ? this.name(pr) : undefined, p ? this.name(p) : undefined), ids, true);
        return true;
      }
      default: return false;
    }
  }

  // ================================================================== feuds
  private escalate(a: Agent, b: Agent, f: Feud) {
    if (this.s.recht.celled(a, b)) return; // [Law] nothing gets worse behind the same wall
    const why = f.why ?? "";
    const want = f.g >= 0.85 || f.fights >= 2 ? 4 : f.g >= 0.68 ? 3 : f.g >= 0.42 ? 2 : f.g >= 0.18 ? 1 : 0;
    while (f.st < want) {
      f.st++;
      this.count("feud_st" + f.st);
      const [x, y] = this.r.chance(0.5) ? [a, b] : [b, a];
      if (f.st === 1) {
        this.s.story(`kraenkung:${this.s.pair(a, b)}`, 20, "conflict", this.s.chronist.say("slight", C.slight(this.name(x), this.name(y), why)), [x.info.id, y.info.id]);
        this.s.remember(x, TX.slightMem(this.name(y), why));
      } else if (f.st === 2) {
        this.tell(`fehde:${this.s.pair(a, b)}`, 10, "conflict", f.again ? this.s.chronist.say("feudAgain", C.feudAgain(this.name(a), this.name(b), why)) : this.s.chronist.say("feud", C.feud(this.name(a), this.name(b), why)), [a.info.id, b.info.id]);
        for (const p of [a, b]) this.s.remember(p, TX.feudMem(this.name(p === a ? b : a)));
        this.s.setRel(a, b, Math.min(a.rel[b.info.id] ?? 0, -0.35)); this.s.setRel(b, a, Math.min(b.rel[a.info.id] ?? 0, -0.35));
      } else if (f.st === 3) {
        if (!f.fightAt || f.fightAt < this.T()) {
          f.fightAt = this.nextHour(this.r.range(18, 21));
          this.timer({ at: f.fightAt, kind: "fight", a: a.info.id, b: b.info.id });
        }
      } else if (f.st === 4 && !f.court) {
        f.court = true;
        this.timer({ at: this.nextHour(10), kind: "court", a: a.info.id, b: b.info.id, s: "feud" });
      }
    }
  }

  private fight(a: Agent, b: Agent) {
    const k = this.s.pair(a, b), f = this.feuds[k];
    if (!f || f.st < 3) return;
    const tavern = this.byKind("tavern");
    const spot = tavern ? this.s.neighbourTiles(tavern.door, 2) : this.s.tiles.plaza;
    // who loses: the weaker / older one
    const strength = (x: Agent) => (x.info.sex === "m" ? 0.3 : 0) - Math.abs(this.s.age(x) - 30) * 0.01 + x.info.temperament.stubbornness * 0.3 + this.r.range(0, 0.5);
    const [win, lose] = strength(a) >= strength(b) ? [a, b] : [b, a];
    f.fights++;
    this.count("fights");
    this.gather([a, b], spot, "talking", 20, TX.brawlWalk, (x) => TX.brawlDo(this.first(x === a ? b : a)), "fight");
    this.injured[lose.info.id] = this.T() + this.r.int(3, 7) * MINUTES_PER_DAY;
    lose.needs.energy = Math.min(lose.needs.energy, 0.2);
    for (const p of [a, b]) { p.mood = Math.max(-1, p.mood - 0.3); this.addRep(p, -0.08); }
    this.emo(win, "anger", 0.8); this.emo(lose, this.r.chance(0.5) ? "shame" : "anger", 0.8);
    const hurt = this.r.pick(TX.hurt);
    const told = this.tell(`handgemenge:${k}`, 5, "conflict", this.s.chronist.say("brawl", C.brawl(this.name(a), this.name(b), this.name(lose), hurt, tavern ? C.at(tavern.name) : "", f.why ?? "")), [a.info.id, b.info.id], false, 10);
    // witnesses gossip
    const e = this.s.chronicle[this.s.chronicle.length - 1]!;
    if (told) for (const w of this.r.shuffle(this.s.living().filter((x) => x !== a && x !== b && this.s.age(x) >= 10)).slice(0, 6)) { this.s.learn(w, e.id); this.emo(w, "fear", 0.3); }
    this.s.remember(lose, TX.brawlMemLose(this.name(win), hurt));
    this.s.remember(win, TX.brawlMemWin(this.name(lose)));
    this.s.setRel(a, b, Math.min(a.rel[b.info.id] ?? 0, -0.6)); this.s.setRel(b, a, Math.min(b.rel[a.info.id] ?? 0, -0.6));
    f.g = clamp(f.g + 0.1);
    this.escalate(a, b, f);
  }

  private dailyFeuds() {
    const pr = this.priest();
    // [Pacing] nobody can keep up that many enmities: the more feuds per head, the faster they all cool down
    const tired = clamp(Object.keys(this.feuds).length / Math.max(1, this.s.living().length) - 0.5, 0, 3) * 0.01;
    for (const [k, f] of Object.entries(this.feuds)) {
      const [ia, ib] = k.split("+");
      const a = this.ag(ia), b = this.ag(ib);
      if (!a || !b) { delete this.feuds[k]; continue; }
      f.why = f.why ? this.s.chronist.because(f.why) : this.s.chronist.cause(a, b); // [Wording] feuds from older saves
      // time heals (faster for people who still like each other)
      f.g = Math.max(0, f.g - 0.005 - tired - (this.s.mutual(a, b) > 0 ? 0.006 : 0));
      if (f.st >= 2 && f.g >= 0.3 && this.r.chance(0.06 * (a.info.temperament.stubbornness + b.info.temperament.stubbornness))) {
        // a fresh incident keeps the feud burning
        f.g = clamp(f.g + 0.07);
        const [x, y] = this.r.chance(0.5) ? [a, b] : [b, a];
        this.s.story(`fehde:${k}`, 8, "conflict", this.s.chronist.say("incident", C.incident(this.name(x), this.name(y), f.why ?? "")), [x.info.id, y.info.id]);
        this.emo(y, "anger", 0.5);
        this.escalate(a, b, f);
        continue;
      }
      if (f.st >= 2 && f.g < 0.12) { this.reconcile(a, b, "time", undefined); continue; }
      if (f.st === 1 && f.g < 0.08) { f.st = 0; continue; }
      if (f.st === 0 && f.g < 0.03) { delete this.feuds[k]; continue; }
      // reconciliation attempt: priest, a common friend, or on their own
      if (f.st >= 2 && f.st < 4 && this.r.chance(0.05)) {
        const friend = this.s.living().find((x) => x !== a && x !== b && (x.rel[a.info.id] ?? 0) > 0.4 && (x.rel[b.info.id] ?? 0) > 0.4);
        const viaPriest = pr && pr !== a && pr !== b && a.beliefs.Glaube! > -0.1 && b.beliefs.Glaube! > -0.1;
        const mediator = viaPriest ? pr : friend;
        const bonus = viaPriest ? 0.8 : friend ? 0.5 : 0;
        const [hard, soft] = a.info.temperament.stubbornness >= b.info.temperament.stubbornness ? [a, b] : [b, a];
        const t = hard.info.temperament;
        const ruleP = sig(2.2 * (hard.info.conscience + 0.4 * t.sociability - t.stubbornness - f.g + bonus * 0.6 + 0.1));
        this.yesNo(hard, [soft, ...(mediator ? [mediator] : [])], TX.reconLage(this.name(hard), this.name(soft), f.why ?? "", mediator ? this.name(mediator) : undefined),
          TX.reconInstr(this.name(hard), this.name(soft)), TX.reconYes, TX.reconNo, ruleP, (yes) => {
            if (!a.alive || !b.alive || !this.feuds[k]) return;
            if (yes) this.reconcile(a, b, mediator ? (viaPriest ? "priest" : "friend") : "grudge", mediator);
            else {
              this.count("reconcile_refused");
              if (mediator) this.s.story(`unversoehnlich:${k}`, 30, "conflict", this.s.chronist.say("noPeace", C.noPeace(this.name(mediator), this.name(hard), this.name(soft), f.why ?? "")), [mediator.info.id, hard.info.id, soft.info.id]);
            }
          });
      }
    }
  }

  /** settle the strongest feud (optionally one with this 'why', e.g. TX.inheritanceWhy) – the god-mode pardons */
  private settleFeud(why?: string): boolean {
    const all = Object.entries(this.feuds);
    if (!all.length) return false;
    const pool = why ? all.filter(([, f]) => f.why === why) : all;
    const [k] = (pool.length ? pool : all).sort((a, b) => b[1].g - a[1].g)[0]!;
    const [ia, ib] = k.split("+");
    const a = this.ag(ia), b = this.ag(ib);
    if (!a || !b) return false;
    this.reconcile(a, b, "god", undefined);
    return true;
  }

  reconcile(a: Agent, b: Agent, how: Recon, mediator?: Agent) {
    const k = this.s.pair(a, b), f = this.feuds[k];
    if (!f) return;
    const wasFeud = f.st >= 2;
    delete this.feuds[k];
    this.count("reconciliations");
    for (const [x, y] of [[a, b], [b, a]] as [Agent, Agent][]) {
      this.s.setRel(x, y, Math.max(x.rel[y.info.id] ?? 0, 0) + 0.15);
      this.emo(x, "joy", 0.5);
      x.needs.faith = clamp(x.needs.faith - 0.2);
      this.s.remember(x, TX.reconMem(this.name(y)));
    }
    if (mediator) { this.addRep(mediator, 0.08); this.addRel(a, mediator, 0.1); this.addRel(b, mediator, 0.1); }
    if (wasFeud) this.tell(`versoehnung:${k}`, 10, "misc", TX.reconciled(this.name(a), this.name(b), how, mediator ? this.name(mediator) : undefined, this.s.chronist.say("end", C.end(f.why ?? ""))), [a.info.id, b.info.id, ...(mediator ? [mediator.info.id] : [])]);
  }

  /** shared hardship: some feuds are forgotten */
  private hardship() {
    let told = false;
    for (const [k, f] of Object.entries(this.feuds)) {
      if (!this.r.chance(0.4)) continue;
      f.g = Math.max(0, f.g - 0.3);
      if (f.st >= 2 && f.g < 0.2) {
        const [ia, ib] = k.split("+"); const a = this.ag(ia), b = this.ag(ib);
        if (a && b) {
          if (!told) { told = true; this.reconcile(a, b, "hardship", undefined); }
          else this.reconcile(a, b, "also", undefined);
        }
      }
    }
  }

  // ================================================================== theft, village court
  private dailyThieves() {
    const cands = this.s.living().filter((a) => this.s.age(a) >= 12 && a.coins < 4 && a.info.job !== "priest" && !this.injured[a.info.id] && (a.needs.hunger > 0.45 || this.s.food < this.s.living().length * 4 || this.r.chance(0.35)));
    for (const a of cands) {
      // temptation grows with poverty, envy (rich neighbours) and earlier wrongs
      const p = 0.016 * (1 - this.watch() * 0.5) * (1 + a.numbness) * (a.needs.hunger > 0.6 ? 2 : 1) * (1.2 - a.info.conscience) * (this.s.gilden?.theftMult(a) ?? 1); // [Guilds] thieves' guild / paid night watch
      if (this.r.chance(p)) this.timer({ at: this.atHour(this.r.range(20, 23)), kind: "theft", a: a.info.id });
    }
  }

  private theft(a: Agent, forced = false) {
    const s = this.s;
    const victims = this.adults(18).filter((v) => v !== a && v.info.homeId !== a.info.homeId && v.coins >= 20);
    if (!victims.length) return;
    const victim = this.r.weighted(victims, (v) => Math.sqrt(v.coins) * (1 - (a.rel[v.info.id] ?? 0)));
    const hungry = a.needs.hunger > 0.5 && this.r.chance(0.6);
    const amount = hungry ? 0 : Math.min(Math.round(victim.coins * 0.1), this.r.int(4, 15));
    const what = TX.theftWhat(hungry, victim.info.job === "baker", amount);
    const need = clamp(1 - a.coins / 40) * 0.8 + a.needs.hunger * 0.6;
    const x = a.info.conscience * 4 - 2 - need * 1.8 - a.numbness * 2 + a.beliefs.Teilen! * 0.3 + this.repOf(a) * 0.5 + 0.9 - (forced ? 0.8 : 0);
    const ruleP = sig(1.6 * x); // p(resist)
    this.count("temptations");
    this.yesNo(a, [victim], TX.theftLage(this.name(a), Math.round(a.coins), a.needs.hunger > 0.5, this.name(victim), Math.round(victim.coins), what),
      TX.theftInstr(this.name(a), this.name(victim)), TX.theftResist, TX.theftSteal, ruleP, (resist) => {
        if (!a.alive || !victim.alive) return;
        if (resist) {
          a.needs.faith = clamp(a.needs.faith + 0.1 * a.info.conscience);
          this.s.remember(a, TX.theftResistMem(this.name(victim)));
          return;
        }
        this.count("thefts");
        if (hungry) { a.needs.hunger = 0.1; victim.coins = Math.max(0, victim.coins - 3); }
        else { a.coins += amount; victim.coins -= amount; }
        a.numbness = clamp(a.numbness + 0.12);
        a.needs.faith = clamp(a.needs.faith + 0.4 * a.info.conscience * (1 - a.numbness));
        this.emo(a, a.info.conscience > 0.4 ? "shame" : "fear", 0.4 + a.info.conscience * 0.4);
        const home = s.bById.get(victim.info.homeId);
        if (home) { const { inside } = s.taskHelpers(a); s.assign(a, inside(s.bById.get(a.info.homeId) ?? home, "idle", 30, TX.sneakWalk, TX.sneakDo, { kind: "hide", noTalk: true, carryWalk: hungry ? "bread" : "coins" })); }
        // discovered?
        const household = this.household(victim).filter((h) => h !== victim && this.s.age(h) >= 8);
        const pDisc = 0.25 + 0.07 * household.length + (this.repOf(a) < -0.2 ? 0.1 : 0) + this.watch() * 0.5 + (this.s.gilden?.discAdd(a) ?? 0); // [Life] night watch; [Guilds] lookouts / paid watch
        if (this.r.chance(Math.min(0.8, pDisc))) {
          const w = this.r.chance(0.5) && household.length ? this.r.pick(household) : victim;
          this.count("thefts_caught");
          this.s.gilden?.onCaught(a, victim); // [Guilds] a caught guild thief may talk
          if (!hungry) { a.coins -= amount; victim.coins += amount; }
          this.addRep(a, -0.3);
          this.s.recht.offence(a); // [Law]
          this.emo(victim, "anger", 0.8); this.emo(a, "shame", 0.9);
          const told = this.tell(`diebstahl:${a.info.id}`, 3, "conflict", TX.caughtStory(this.name(w), this.name(a), this.name(victim), what, w === victim, this.female(a)), [a.info.id, victim.info.id, w.info.id], false, 8);
          if (told) for (const h of [...this.household(victim), ...this.household(a)]) this.s.learn(h, s.chronicle[s.chronicle.length - 1]!.id);
          this.s.remember(victim, TX.caughtMemVictim(this.name(a)));
          this.s.remember(a, TX.caughtMemThief);
          this.onDispute(a, victim, 3, TX.theftWhy);
          this.timer({ at: this.nextHour(10), kind: "court", a: a.info.id, b: victim.info.id, s: "theft", n: hungry ? 5 : amount });
        } else {
          this.secrets.push({ thief: a.info.id, victim: victim.info.id, amount, food: hungry, day: this.day() });
          this.s.ordnung?.open("theft", a, victim); // [Order] a case for the watch
          this.s.gilden?.onLoot(a, amount); // [Guilds] share of the loot for the thieves' guild
          this.emo(victim, this.r.chance(0.5) ? "anger" : "fear", 0.6);
          this.tell(`diebstahl:${victim.info.id}`, 5, "conflict", TX.secretStory(this.name(victim), hungry, amount), [victim.info.id], false, 0);
          // suspicion falls on someone poor – maybe the wrong one
          const poor = this.adults(12).filter((p) => p !== victim && p.coins < 10 && p.info.homeId !== victim.info.homeId);
          const suspect = this.r.chance(0.4) ? a : poor.length ? this.r.pick(poor) : a;
          this.addRel(victim, suspect, -0.15);
          this.s.remember(victim, TX.suspectMem(this.name(suspect)));
          if (suspect !== a) this.count("wrong_suspicion");
        }
      }, need);
  }

  /** undiscovered thieves with a strong conscience may confess */
  private dailySecrets() {
    for (const sc of [...this.secrets]) {
      const a = this.ag(sc.thief), v = this.ag(sc.victim);
      if (!a || !v || this.day() - sc.day > 120) { this.secrets.splice(this.secrets.indexOf(sc), 1); continue; }
      if (a.info.conscience > 0.5 && a.needs.faith > 0.5 && this.r.chance(0.04 * a.info.conscience)) {
        this.secrets.splice(this.secrets.indexOf(sc), 1);
        const pr = this.priest();
        if (!sc.food) { const back = Math.min(a.coins, sc.amount); a.coins -= back; v.coins += back; }
        this.addRep(a, -0.08);
        a.needs.faith = 0.05; a.numbness = Math.max(0, a.numbness - 0.1);
        this.addRel(v, a, 0.05);
        this.emo(a, "shame", 0.5);
        this.count("confessions");
        this.tell(`gestaendnis:${a.info.id}`, 10, "misc", TX.confession(this.name(a), this.name(v), pr ? this.name(pr) : undefined), [a.info.id, v.info.id]);
      }
    }
  }

  /** the court: priest, elders and respected villagers judge */
  private court(a: Agent, b: Agent | undefined, kind: string, amount: number) {
    const s = this.s;
    if (kind === "feud" && b && s.recht.celled(a, b)) { const f = this.feuds[s.pair(a, b)]; if (f) f.court = false; return; } // [Law] already sentenced
    const panel = [this.priest(), ...this.adults(18).filter((x) => x.info.job === "elder" || this.s.age(x) >= 60), ...this.adults(25).sort((x, y) => this.repOf(y) - this.repOf(x))]
      .filter((x, i, arr): x is Agent => !!x && x !== a && x !== b && arr.indexOf(x) === i).slice(0, 4);
    const head = panel[0];
    if (!head) return;
    this.count("courts");
    const pf = this.byKind("church")?.door ?? s.tiles.plaza[0]!;
    this.gather([a, ...(b ? [b] : []), ...panel], s.neighbourTiles(pf, 2).length ? s.neighbourTiles(pf, 2) : s.tiles.plaza, "talking", 45, TX.courtWalk, TX.courtDo, "court");
    const chair = TX.chair(this.name(head), head.info.job === "priest");
    if (kind === "feud" && b) {
      // [Law] dearer every time; the verdict settles the feud or makes it worse
      this.chron("conflict", `${chair}: ${s.recht.feudVerdict(a, b, head)}`, [a.info.id, b.info.id, head.info.id], true);
      return;
    }
    // theft
    const rec = this.record[a.info.id] ?? 0;
    const fine = Math.max(5, amount * 2);
    if (rec >= 2) { // [Law] whoever comes back is punished harder every time, up to banishment
      const txt = s.recht.sentence(a, fine, rec, b);
      this.count("verdict:wieder"); this.emo(a, "shame", 0.8);
      this.chron("conflict", `${chair}: ${txt}`, [a.info.id, head.info.id, ...(b ? [b.info.id] : [])], true);
      s.recht.aftermath(a, b, rec);
      return;
    }
    const opts = TX.courtOpts(fine, b ? this.name(b) : undefined);
    const rule = (): string => {
      const score: Record<string, number> = { strafe: 0, pranger: 0, dienst: 0 };
      for (const p of panel) {
        score.strafe! += 1 + p.beliefs.Teilen! * -0.2 + (a.coins >= fine ? 0.5 : -1);
        score.pranger! += 0.4 + p.beliefs.Obrigkeit! * 0.5 + p.beliefs.Glaube! * 0.2 - p.info.conscience * 0.3 - (p.rel[a.info.id] ?? 0);
        score.dienst! += 0.6 + p.beliefs.Teilen! * 0.4 + p.info.conscience * 0.3;
      }
      return Object.entries(score).sort((x, y) => y[1] - x[1])[0]![0];
    };
    const apply = (choice: string) => {
      if (!a.alive) return;
      let txt = "";
      if (choice === "strafe") { const paid = Math.min(a.coins, fine); a.coins -= paid; s.treasury += paid; txt = TX.verdictFine(this.name(a), Math.round(paid)); this.addRep(a, -0.05); }
      else if (choice === "pranger") { txt = TX.verdictPillory(this.name(a)); this.timer({ at: this.nextHour(9) + MINUTES_PER_DAY * (this.s.hour() < 9 ? 1 : 0), kind: "pranger", a: a.info.id }); }
      else { txt = TX.verdictService(this.name(a), b ? this.name(b) : undefined); if (b) { this.addRel(b, a, 0.1); this.addRel(a, b, 0.05); } this.addRep(a, -0.03); }
      this.count("verdict:" + choice);
      this.emo(a, "shame", 0.8);
      this.s.remember(a, TX.verdictMem(opts[choice]!));
      this.chron("conflict", `${chair}: ${txt}`, [a.info.id, head.info.id, ...(b ? [b.info.id] : [])], true);
      s.recht.aftermath(a, b, 1); // [Law] settles the quarrel or makes it worse
    };
    const ai = s.ai;
    const pr = ai?.askChoice(persona(s, head, [a, ...(b ? [b] : [])]) + TX.situation + TX.courtLage(this.name(head), this.name(a), b ? this.name(b) : undefined, false, Math.round(a.coins)),
      TX.courtInstr(this.name(head)), opts);
    if (pr) void pr.then((c) => apply(c && opts[c] ? c : rule()));
    else apply(rule());
  }

  /** [Law] n mornings in the pillory */
  pillory(a: Agent, n: number) { const first = this.nextHour(9) + MINUTES_PER_DAY * (this.s.hour() < 9 ? 1 : 0); for (let i = 0; i < n; i++) this.timer({ at: first + i * MINUTES_PER_DAY, kind: "pranger", a: a.info.id }); }
  private pranger(a: Agent) {
    this.gather([a], this.s.tiles.plaza, "idle", 180, TX.pilloryWalk, TX.pilloryDo, "pranger");
    this.emo(a, "shame", 1);
    a.mood = Math.max(-1, a.mood - 0.4);
    this.addRep(a, -0.1);
    this.s.story(`pranger:${a.info.id}`, 30, "conflict", TX.pilloryStory(this.name(a)), [a.info.id], 10);
  }

  // ================================================================== reputation (exposed)
  detail(a: Agent): { ruf: number; feuds: { id: string; name: string; stage: string }[]; standing: string[] } {
    const feuds: { id: string; name: string; stage: string }[] = [];
    for (const [k, f] of Object.entries(this.feuds)) {
      if (f.st < 1) continue;
      const ids = k.split("+");
      if (!ids.includes(a.info.id)) continue;
      const o = this.s.agents.get(ids[0] === a.info.id ? ids[1]! : ids[0]!);
      if (o) feuds.push({ id: o.info.id, name: o.info.name, stage: TX.stages[f.st]! });
    }
    const standing: string[] = [];
    if (this.injured[a.info.id]) standing.push(TX.standInjured);
    const rec = this.record[a.info.id] ?? 0;
    if (rec) standing.push(TX.standCaught(rec));
    if (this.preacher?.id === a.info.id) standing.push(TX.standPreacher);
    return { ruf: r2(this.repOf(a)), feuds, standing };
  }
  personaLine(a: Agent): string | undefined {
    const v = this.repOf(a);
    const d = this.detail(a);
    const parts: string[] = [];
    if (Math.abs(v) > 0.15) parts.push(TX.repLine(v > 0.5 ? TX.repWord.high : v > 0.15 ? TX.repWord.good : v < -0.5 ? TX.repWord.bad : TX.repWord.doubtful, v.toFixed(2)));
    if (d.standing.length) parts.push(d.standing.join(", "));
    if (d.feuds.length) parts.push(TX.feudsLine(d.feuds.map((f) => `${f.name} (${f.stage})`).join(", ")));
    return parts.length ? parts.join("; ") + "." : undefined;
  }

  // ================================================================== economy: levy, poor relief, projects, inheritance
  private dailyEconomy(d: number) {
    const s = this.s;
    // weekly levy into the village treasury (only on coins above 30)
    if (d % 7 === 0 && this.rules.tax > 0 && this.chestFull()) s.story("abgabe_ruht", 90, "festival", TX.levyRests(Math.round(s.treasury)), [], 0); // [Pacing]
    else if (d % 7 === 0 && this.rules.tax > 0) {
      let sum = 0;
      for (const a of this.adults(16)) {
        if (a.coins <= 30) continue;
        const pay = Math.floor((a.coins - 30) * this.rules.tax);
        if (pay <= 0) continue;
        a.coins -= pay; sum += pay;
      }
      s.treasury += sum;
      this.count("tax_in", sum);
      if (sum > 0) s.story("abgabe", 28, "misc", TX.levyStory(sum, Math.round(s.treasury)), [], 0);
    }
    // weekly poor relief
    if (d % 7 === 3 && this.rules.poorRelief && s.treasury > 10) {
      const poor = this.adults(14).filter((a) => a.coins < 6);
      const each = Math.min(6, Math.floor(s.treasury / Math.max(1, poor.length)));
      if (poor.length && each > 0) {
        for (const a of poor) { a.coins += each; a.needs.hunger = clamp(a.needs.hunger - 0.3); a.needs.faith = clamp(a.needs.faith - 0.05); }
        s.treasury -= each * poor.length;
        this.count("relief_out", each * poor.length);
        s.story("armen", 21, "event", TX.reliefStory(poor.length, each), poor.slice(0, 3).map((a) => a.info.id), 0);
      }
    }
    // public works
    for (const p of [...this.rules.projects]) {
      const def = PROJECTS[p.id]!, txt = projectText(p.id);
      p.progress = Math.min(1, p.progress + 1 / def.days);
      if (p.progress >= 1) {
        this.rules.projects.splice(this.rules.projects.indexOf(p), 1);
        this.rules.built.push(p.id);
        for (const a of this.r.shuffle(s.living()).slice(0, 15)) this.emo(a, "joy", 0.5);
        this.chron("festival", TX.projectDone(txt.the, txt.benefit), [], true);
      } else if (this.r.chance(0.15)) {
        const w = this.r.shuffle(this.adults(16)).slice(0, 2);
        if (w.length === 2) s.story("bau", 6, "misc", TX.projectLabour(this.name(w[0]!), this.name(w[1]!), txt.labour), w.map((x) => x.info.id));
      }
    }
    // benefits
    if (this.rules.built.includes("kornspeicher") && !(s as unknown as { economy?: unknown }).economy) s.food += s.food * 0.0015; // [Economy] with the goods store the granary halves grain spoilage instead
    if (this.works("bruecke")) for (const m of s.living().filter((a) => a.info.job === "merchant")) m.coins += 1.5 * (this.s.geld?.lvlFactor("bruecke") ?? 1);
    if (this.millBrokenUntil > this.T()) { const m = s.living().find((a) => a.info.job === "miller"); if (m) m.coins = Math.max(0, m.coins - 1); }
  }

  private inheritance(dead: Agent) {
    const s = this.s;
    const coins = Math.floor(dead.coins);
    const spouse = this.ag(dead.spouse);
    const kids = s.living().filter((k) => k.info.parents.includes(dead.info.id) && this.s.age(k) >= 16);
    if (coins < 20) return;
    dead.coins = 0;
    const church = Math.floor(coins * 0.1);
    s.treasury += church;
    let rest = coins - church;
    if (!spouse && !kids.length) {
      s.treasury += rest;
      s.story(`erbe:${dead.info.id}`, 1, "event", TX.noHeirs(this.name(dead), coins), [dead.info.id], 0);
      return;
    }
    if (spouse) { const h = kids.length ? Math.floor(rest / 2) : rest; spouse.coins += h; rest -= h; }
    for (const k of kids) k.coins += rest / kids.length;
    if (kids.length >= 2 && coins >= 40) {
      const [x, y] = this.r.shuffle([...kids]).slice(0, 2) as [Agent, Agent];
      const p = 0.25 + 0.35 * (x.info.temperament.stubbornness + y.info.temperament.stubbornness) / 2 - this.s.mutual(x, y) * 0.4 + (coins > 300 ? 0.15 : 0);
      if (this.r.chance(p)) { this.erbstreit(x, y, dead, coins); return; }
    }
    if (coins >= 150) s.story(`erbe:${dead.info.id}`, 1, "misc", TX.estateSplit(this.name(dead), coins, [spouse, ...kids].filter(Boolean).map((x) => this.first(x!))), [dead.info.id], 0);
  }

  private erbstreit(x: Agent, y: Agent, dead: Agent | undefined, coins: number) {
    this.count("erbstreit");
    this.chron("conflict", TX.inheritanceQuarrel(this.name(x), this.name(y), dead ? this.name(dead) : undefined, coins), [x.info.id, y.info.id, ...(dead ? [dead.info.id] : [])], false, 4);
    this.onDispute(x, y, 4, TX.inheritanceWhy);
    this.emo(x, "anger", 0.7); this.emo(y, "anger", 0.7);
  }

  private godInheritance() {
    const s = this.s;
    const dead = s.chronicle.length ? [...s.agents.values()].filter((a) => !a.alive && a.deathAbs && this.T() - a.deathAbs < DAYS_PER_YEAR * MINUTES_PER_DAY).sort((a, b) => b.deathAbs! - a.deathAbs!) : [];
    for (const d of [...dead, ...this.s.living().filter((a) => this.s.age(a) > 45)]) {
      const kids = s.living().filter((k) => k.info.parents.includes(d.info.id) && this.s.age(k) >= 16);
      if (kids.length >= 2) { const [x, y] = this.r.shuffle(kids) as [Agent, Agent]; this.erbstreit(x, y, d.alive ? undefined : d, 0); return; }
    }
    // no siblings: two neighbours quarrel over a field boundary
    const ad = this.r.shuffle(this.adults(18));
    if (ad.length >= 2) {
      this.tell("grenzstreit", 20, "conflict", TX.boundaryStory(this.name(ad[0]!), this.name(ad[1]!)), [ad[0]!.info.id, ad[1]!.info.id]);
      this.onDispute(ad[0]!, ad[1]!, 4, TX.boundaryWhy);
    }
  }

  // ================================================================== events
  fireEvent(targetHouse?: string) { // [Being] public + optional target house (a curse from server/wesen.ts)
    const s = this.s;
    const houses = s.buildings.filter((b) => b.kind === "house" && !this.burned[b.id] && (b.residents ?? []).some((id) => this.ag(id)) && !(b.residents ?? []).some((id) => this.fireVictims.includes(id)));
    if (!houses.length) return;
    const h = houses.find((b) => b.id === targetHouse) ?? this.r.pick(houses); // [Being]
    const fam = (h.residents ?? []).map((id) => this.ag(id)).filter((a): a is Agent => !!a);
    const watch = Math.min(0.85, this.watch() + (this.s.gilden?.fireWatch() ?? 0)); // [Guilds] paid night watch
    const night = this.s.hour() >= 20 || this.s.hour() < 6;
    if (night && this.r.chance(watch * 0.5)) { // [Life] the night watch raises the alarm in time
      for (const a of fam) this.emo(a, "fear", 0.6);
      this.count("fires_prevented");
      this.tell(`brand_verhindert:${h.id}`, 30, "event", TX.firePrevented(h.name), fam.map((a) => a.info.id), true);
      return;
    }
    if (this.s.erfinder?.has("pump") && this.r.chance(0.5)) { // [Inventors] the fire engine
      for (const a of fam) this.emo(a, "fear", 0.6);
      this.count("fires_prevented"); this.tell(`brand_spritze:${h.id}`, 30, "event", TX.fireEngine(h.name), fam.map((a) => a.info.id), true); return;
    }
    if (this.s.feuerwehr.fights(h)) { for (const a of fam) this.emo(a, "fear", 0.6); this.count("fires_prevented"); return; } // [Fire crew] the bucket chain
    this.count("fires");
    this.fireVictims = [...this.fireVictims, ...fam.map((a) => a.info.id)].slice(-20);
    this.burned[h.id] = { since: this.T(), rebuildDay: this.day() + this.r.int(25, 40), family: fam.map((a) => a.info.id) };
    let lost = 0;
    for (const a of fam) {
      const l = Math.floor(a.coins * 0.3 * (1 - (night ? watch * 0.5 : 0))); a.coins -= l; lost += l;
      this.emo(a, this.r.chance(0.5) ? "fear" : "grief", 0.9); a.mood = Math.max(-1, a.mood - 0.4);
      a.needs.faith = clamp(a.needs.faith + 0.2);
      this.s.remember(a, TX.fireMem(l));
    }
    // neighbours rush to help
    const near = s.living().filter((a) => !fam.includes(a) && this.s.age(a) >= 14 && Math.hypot(a.x - h.door.x, a.y - h.door.y) < 25).slice(0, 12);
    this.gather(near, s.neighbourTiles(h.door, 3), "working", 70, TX.fireHelpWalk(h.name), TX.fireHelpDo, "fire");
    this.gather(fam.filter((a) => this.s.age(a) >= 3), s.neighbourTiles(h.door, 4), "mourning", 70, TX.fireFleeWalk, TX.fireFleeDo, "fire");
    for (const a of near) { this.addRel(a, fam[0]!, 0.05); this.emo(a, "fear", 0.4); }
    this.chron("event", TX.fireStory(h.name, near.length), fam.map((a) => a.info.id), true);
    this.timer({ at: this.T() + 120, kind: "fire_out", s: h.id });
    this.hardship();
  }

  private fireOut(houseId: string) {
    const s = this.s;
    const bd = this.burned[houseId], h = s.bById.get(houseId);
    if (!bd || !h) return;
    const fam = bd.family.map((id) => this.ag(id)).filter((a): a is Agent => !!a);
    if (!fam.length) return;
    const head = fam.filter((a) => this.s.age(a) >= 16).sort((a, b) => this.s.age(b) - this.s.age(a))[0] ?? fam[0]!;
    // who takes the family in? relatives first, then friends (the AI decides, rules fall back)
    const otherHomes = new Map<string, Agent[]>();
    for (const a of s.living()) {
      if (fam.includes(a) || this.s.age(a) < 18) continue;
      const hb = s.bById.get(a.info.homeId);
      if (!hb || hb.kind !== "house" || this.burned[hb.id]) continue;
      const link = fam.reduce((m, f) => Math.max(m, (a.rel[f.info.id] ?? 0) + (this.isFamily(a, f) ? 0.6 : 0)), -1);
      if (link > 0.15) otherHomes.set(a.info.homeId, [...(otherHomes.get(a.info.homeId) ?? []), a]);
    }
    const hosts = [...otherHomes.values()].map((l) => l.sort((x, y) => this.s.age(y) - this.s.age(x))[0]!)
      .sort((x, y) => fam.reduce((m, f) => Math.max(m, (y.rel[f.info.id] ?? 0) + (this.isFamily(y, f) ? 0.6 : 0)), -1) - fam.reduce((m, f) => Math.max(m, (x.rel[f.info.id] ?? 0) + (this.isFamily(x, f) ? 0.6 : 0)), -1))
      .slice(0, 3);
    const tryHost = (i: number) => {
      const host = hosts[i];
      if (!host) { // nobody: the tavern takes them in
        const tav = this.byKind("tavern");
        if (tav) for (const a of fam) this.moveTo(a, tav.id, h.id);
        this.tell(`aufnahme:${h.id}`, 5, "misc", TX.fireNoHost(h.name), fam.map((a) => a.info.id));
        for (const a of fam) { this.emo(a, "sadness", 0.7); for (const hh of hosts) this.addRel(a, hh, -0.15); }
        return;
      }
      const crowd = this.household(host).length;
      const link = fam.reduce((m, f) => Math.max(m, (host.rel[f.info.id] ?? 0) + (this.isFamily(host, f) ? 0.6 : 0)), -1);
      const ruleP = sig(2.5 * (link + host.beliefs.Teilen! * 0.4 + host.info.conscience * 0.5 - 0.35 - crowd * 0.08));
      this.yesNo(host, [head], TX.fireHostLage(this.name(head), fam.length, this.name(host), crowd),
        TX.fireHostInstr(this.name(host), this.name(head)), TX.fireHostYes, TX.fireHostNo, ruleP, (yes) => {
          if (!yes) { for (const a of fam) this.addRel(a, host, -0.1); this.s.remember(head, TX.fireDeclinedMem(this.name(host))); tryHost(i + 1); return; }
          bd.host = host.info.id;
          for (const a of fam) { if (!a.alive) continue; this.moveTo(a, host.info.homeId, h.id); this.addRel(a, host, 0.35); this.addRel(host, a, 0.15); this.s.remember(a, TX.fireTakenMem(this.name(host))); }
          this.addRep(host, 0.12);
          this.emo(host, "love", 0.5);
          this.count("fire_hosted");
          this.tell(`aufnahme:${h.id}`, 5, "misc", TX.fireHosted(this.name(host), this.name(head)), [host.info.id, head.info.id]);
        });
    };
    tryHost(0);
  }
  /** move into a temporary home but stay listed as owner of the burned house (so nobody else moves in) */
  private moveTo(a: Agent, homeId: string, ownHouse: string) {
    this.s.moveHome(a, homeId);
    const own = this.s.bById.get(ownHouse);
    if (own) own.residents = [...(own.residents ?? []).filter((id) => id !== a.info.id), a.info.id];
  }

  private dailyBurned(d: number) {
    for (const [hid, bd] of Object.entries(this.burned)) if (d >= bd.rebuildDay) this.rebuildHouse(hid, bd);
  }

  /** rebuild one burnt house now (dailyBurned on its day, or the god event house_rebuilt) */
  private rebuildHouse(hid: string, bd: Burned) {
    const s = this.s, h = s.bById.get(hid);
    delete this.burned[hid];
    if (!h) return;
    const fam = bd.family.map((id) => this.ag(id)).filter((a): a is Agent => !!a);
    const pay = Math.min(80, Math.floor(s.treasury));
    s.treasury -= pay;
    for (const a of fam) {
      const tmp = s.bById.get(a.info.homeId);
      if (tmp && tmp.id !== hid) tmp.residents = (tmp.residents ?? []).filter((id) => id !== a.info.id);
      s.moveHome(a, hid);
      this.emo(a, "joy", 0.8);
    }
    h.residents = (h.residents ?? []).filter((id) => this.ag(id));
    if (fam.length) this.tell(`wiederaufbau:${hid}`, 5, "festival", TX.rebuilt(h.name, pay), fam.map((a) => a.info.id), true);
  }

  private wolves() {
    const s = this.s;
    this.wolvesUntil = this.T() + this.r.int(12, 22) * MINUTES_PER_DAY;
    this.count("wolves");
    for (const a of s.living()) if (a.info.temperament.anxiety > 0.5 || a.info.job === "woodcutter") this.emo(a, "fear", 0.3 + a.info.temperament.anxiety * 0.4);
    const w = s.living().find((a) => a.info.job === "woodcutter");
    this.chron("event", TX.wolvesStory(w ? this.name(w) : undefined), w ? [w.info.id] : [], true);
    this.ask({ kind: "wolf_hunt", prio: 4 });
  }
  private dailyWolves() {
    if (this.wolvesUntil <= this.T()) return;
    const s = this.s;
    if (this.wolvesUntil - this.T() < MINUTES_PER_DAY) {
      this.wolvesUntil = 0;
      this.tell("woelfe_weg", 5, "event", TX.wolvesGone, [], true);
      return;
    }
    if (!this.r.chance(0.16 * (this.rules.built.includes("palisade") ? 0.4 : 1))) return;
    const exposed = s.living().filter((a) => ["woodcutter", "scholar"].includes(a.info.job) || (a.info.temperament.curiosity > 0.7 && this.s.age(a) >= 12));
    if (exposed.length && this.r.chance(0.5)) {
      const v = this.r.pick(exposed);
      this.injured[v.info.id] = this.T() + this.r.int(4, 9) * MINUTES_PER_DAY;
      this.emo(v, "fear", 0.95); v.mood = Math.max(-1, v.mood - 0.4);
      this.s.remember(v, TX.wolfAttackMem);
      this.count("wolf_attacks");
      this.tell(`wolfsangriff:${v.info.id}`, 5, "event", TX.wolfAttackStory(this.name(v), this.female(v)), [v.info.id], true);
    } else {
      const n = s.herde.wolves(); // [Herds]
      if (n) this.tell("schafe", 6, "event", HERD.taken(n), [], false, 0);
    }
    if (!this.agenda.some((q) => q.kind === "wolf_hunt") && this.r.chance(0.3)) this.ask({ kind: "wolf_hunt", prio: 4 });
  }
  private huntStart() {
    const s = this.s;
    let pros: Agent[] = [];
    try { pros = this.s.life?.hunters?.() ?? []; } catch { /* [Life] missing */ }
    const skill = (a: Agent) => (pros.includes(a) ? 2 : 0) + (a.info.job === "woodcutter" ? 1 : 0);
    if (this.wolvesUntil <= this.T()) return;
    const hunters = this.adults(16).filter((a) => !this.injured[a.info.id] && a.info.job !== "priest")
      .sort((a, b) => skill(b) - skill(a) || a.info.temperament.anxiety - b.info.temperament.anxiety).slice(0, this.r.int(4, 7));
    if (!hunters.length) return;
    this.gather(hunters, s.tiles.forest, "exploring", 420, TX.huntWalk, TX.huntDo, "hunt");
    this.tell("wolfsjagd", 3, "event", TX.huntStory(hunters.map((a) => this.first(a))), hunters.map((a) => a.info.id), true);
    this.timer({ at: this.T() + 480, kind: "hunt_end", s: hunters.map((a) => a.info.id).join(",") });
  }
  private huntEnd(ids: string) {
    const hunters = ids.split(",").map((id) => this.ag(id)).filter((a): a is Agent => !!a);
    if (!hunters.length) return;
    this.count("hunts");
    let pros = 0;
    try { pros = hunters.filter((h) => this.s.life?.hunters?.().includes(h)).length; } catch { /* [Life] missing */ }
    let spears = 0; try { spears = (this.s as unknown as { smithy?: { huntBonus?: (n: number) => number } }).smithy?.huntBonus?.(hunters.length) ?? 0; } catch { /* [Smithy] missing */ }
    if (this.r.chance(Math.min(0.95, 0.5 + 0.06 * hunters.length + 0.1 * pros + spears))) { // [Smithy] spears from the village smithy
      this.wolvesUntil = 0;
      const hero = [...hunters].sort((a, b) => a.info.temperament.anxiety - b.info.temperament.anxiety)[0]!;
      this.addRep(hero, 0.2);
      for (const h of hunters) { this.emo(h, "joy", 0.8); this.addRep(h, 0.05); for (const o of hunters) if (o !== h) this.addRel(h, o, 0.1); }
      this.chron("festival", TX.huntWon(this.name(hero)), [hero.info.id, ...hunters.map((a) => a.info.id)], true);
    } else {
      const v = this.r.pick(hunters);
      this.injured[v.info.id] = this.T() + this.r.int(5, 10) * MINUTES_PER_DAY;
      this.emo(v, "fear", 0.8);
      for (const h of hunters) this.emo(h, "sadness", 0.5);
      this.chron("event", TX.huntLost(this.name(v)), hunters.map((a) => a.info.id), true);
    }
  }

  private flood() {
    const s = this.s, g = this.s.geld;
    const lvlF = (id: string) => g?.lvlFactor(id) ?? 1;
    const stone = (s.entw?.built?.["steinbruecke"] ?? 0) > 0 && (g?.eff("steinbruecke") ?? 1) > 0.5;
    let bridge = 1;
    if (this.works("bruecke")) bridge = 0.5 / lvlF("bruecke");
    if (stone) bridge = Math.min(bridge, 0.25 / lvlF("steinbruecke"));
    const loss = Math.round(s.food * 0.2 * bridge);
    s.food -= loss;
    this.millBrokenUntil = this.T() + this.r.int(15, 30) * MINUTES_PER_DAY * bridge;
    this.count("floods");
    // [Money] nature hits the structures: fields are inundated, bridges take a beating
    g?.natureHit("felder", "flut", 0.25, 0.5);
    if (this.rules.built.includes("bruecke")) g?.natureHit("bruecke", "flut", 0.2, 0.4);
    if (s.entw?.built?.["steinbruecke"]) g?.natureHit("steinbruecke", "flut", 0.15, 0.3);
    for (const a of s.living()) {
      if (a.info.job === "farmer") { a.coins = Math.max(0, a.coins - Math.floor(a.coins * 0.05)); this.emo(a, "sadness", 0.7); }
      else if (a.info.job === "miller") { this.emo(a, "grief", 0.7); this.s.remember(a, TX.millWheelMem); }
      else this.emo(a, "fear", 0.3 + a.info.temperament.anxiety * 0.4);
    }
    const helpers = this.r.shuffle(this.adults(14)).slice(0, 14);
    this.gather(helpers, s.tiles.river, "working", 180, TX.floodWalk, TX.floodDo, "flood");
    let repair = "";
    if (s.treasury >= 60) { s.treasury -= 60; this.millBrokenUntil = this.T() + 6 * MINUTES_PER_DAY; repair = TX.floodRepair; }
    this.chron("event", TX.floodStory(loss, repair), [], true);
    this.hardship();
  }

  private traders() {
    const s = this.s;
    const buyers = this.adults(16).filter((a) => a.coins > 25 && this.r.chance(0.55));
    let total = 0;
    for (const a of buyers) {
      const spend = Math.min(Math.round(a.coins * 0.12), this.r.int(5, 40));
      a.coins -= spend; total += spend;
      const g = this.r.pick(GOODS);
      this.emo(a, "joy", 0.5);
      this.s.remember(a, TX.tradersMem(g, spend));
      if (a.info.temperament.curiosity > 0.5) { a.beliefs.Neues = clamp(a.beliefs.Neues! + 0.03, -1, 1); a.beliefs.Fremde = clamp(a.beliefs.Fremde! + 0.03, -1, 1); }
    }
    for (const m of s.living().filter((a) => a.info.job === "merchant")) { m.coins += total * 0.1; this.emo(m, "joy", 0.6); }
    this.count("traders_spent", total);
    const market = this.byKind("market");
    this.gather(buyers, market ? s.neighbourTiles(market.door, 3) : s.tiles.plaza, "trading", 90, TX.tradersWalk, TX.tradersDo, "traders");
    const news = this.r.pick(OUTSIDE_NEWS);
    this.chron("arrival", TX.tradersStory(buyers.length, total, news), buyers.slice(0, 4).map((a) => a.info.id), false, 12);
    for (const a of buyers) this.s.learn(a, s.chronicle[s.chronicle.length - 1]!.id);
    this.timer({ at: this.atHour(10, 1), kind: "traders_day2" });
  }
  private tradersDay2() {
    const rich = this.adults(16).sort((a, b) => b.coins - a.coins)[0];
    const poor = this.adults(16).filter((a) => a.coins < 10);
    if (rich && poor.length && this.r.chance(0.6)) {
      const p = this.r.pick(poor);
      this.addRel(p, rich, -0.08);
      this.s.story(`neid:${p.info.id}`, 30, "misc", TX.tradersEnvy(this.name(p), this.name(rich)), [p.info.id, rich.info.id]);
    }
    this.s.story("haendler", 1, "arrival", TX.tradersLeave, []);
  }

  private taxCollector() {
    const s = this.s;
    if (s.geld?.godTax()) return; // [Money] the tax collector is the envoy of the liege lord now
    this.count("tax_collectors");
    const payers = this.adults(16).filter((a) => a.coins > 5);
    if (this.rules.refuseTax && !this.lordAngry) {
      const brave = payers.sort((a, b) => a.beliefs.Obrigkeit! - b.beliefs.Obrigkeit!)[0];
      if (this.r.chance(0.5)) {
        this.lordAngry = true;
        for (const a of payers) { this.emo(a, a.beliefs.Obrigkeit! < 0 ? "joy" : "fear", 0.6); a.beliefs.Obrigkeit = clamp(a.beliefs.Obrigkeit! - 0.04, -1, 1); }
        if (brave) this.addRep(brave, 0.15);
        this.chron("event", TX.taxRefused(brave ? this.name(brave) : undefined), brave ? [brave.info.id] : [], true);
        return;
      }
    }
    const rate = this.lordAngry ? 0.15 : 0.06;
    let total = 0;
    for (const a of payers) {
      const pay = Math.min(Math.round(a.coins * rate), this.lordAngry ? 120 : 60);
      a.coins -= pay; total += pay;
      a.beliefs.Obrigkeit = clamp(a.beliefs.Obrigkeit! - 0.02 - (pay > 20 ? 0.03 : 0), -1, 1);
      if (a.coins < 15) { this.emo(a, "anger", 0.6); a.needs.faith = clamp(a.needs.faith + 0.05); }
    }
    const fromKasse = Math.floor(s.treasury * (this.lordAngry ? 0.3 : 0.1));
    s.treasury -= fromKasse; total += fromKasse;
    this.count("tax_out", total);
    const angry = payers.sort((a, b) => (a.beliefs.Obrigkeit! - a.info.temperament.stubbornness) - (b.beliefs.Obrigkeit! - b.info.temperament.stubbornness))[0];
    if (angry) this.emo(angry, "anger", 0.8);
    this.chron("event", TX.taxCollected(this.lordAngry, total, angry ? this.name(angry) : undefined), angry ? [angry.info.id] : [], true);
    this.lordAngry = false;
    if (this.r.chance(0.5)) this.ask({ kind: "refuse_tax", prio: 1 });
  }

  private preacherArrives() {
    const s = this.s;
    if (this.preacher) return;
    const tav = this.byKind("tavern");
    if (!tav) return;
    const pr = this.priest();
    const t = s.randTemperament(); t.stubbornness = clamp(t.stubbornness + 0.3, 0, 0.98); t.sociability = clamp(t.sociability + 0.3, 0, 0.98);
    const p = s.createAgent({ surname: this.r.pick(STRANGER_SURNAMES), sex: "m", age: this.r.int(28, 55), job: "scholar", homeId: tav.id, temperament: t });
    p.info.look.shirt = "#4a3b2a";
    this.uniqueName(p);
    // doctrine: against the priest on two points
    const opts: [Belief, number, string][] = [
      ["Glaube", pr && pr.beliefs.Glaube! > 0.6 ? -0.2 : 0.9, pr && pr.beliefs.Glaube! > 0.6 ? TX.claims.faithLow : TX.claims.faithHigh],
      ["Teilen", 0.95, TX.claims.sharing],
      ["Obrigkeit", -0.85, TX.claims.authority],
      ["Neues", pr && pr.beliefs.Neues! > 0.2 ? -0.8 : 0.8, pr && pr.beliefs.Neues! > 0.2 ? TX.claims.newBad : TX.claims.newGood],
      ["Fremde", 0.85, TX.claims.strangers],
    ];
    const doct = this.r.shuffle(opts).slice(0, 2);
    for (const [b, v] of doct) p.beliefs[b] = v;
    p.core = { ...p.beliefs };
    p.inside = undefined;
    const edge = this.r.chance(0.5) ? s.tiles.eastEdge : s.tiles.westEdge;
    p.x = edge.x + 0.5; p.y = edge.y + 0.5;
    s.outbox.push({ type: "agentAdded", agent: p.info });
    this.preacher = { id: p.info.id, until: this.T() + this.r.int(3, 5) * MINUTES_PER_DAY };
    this.gather([p], s.tiles.plaza, "talking", 240, TX.preacherWalk, TX.preacherDo, "preach");
    this.count("preachers");
    this.chron("arrival", TX.preacherArrives(this.name(p), doct.map((d) => d[2]), pr ? this.name(pr) : undefined), [p.info.id, ...(pr ? [pr.info.id] : [])], true);
    if (pr) { this.emo(pr, "anger", 0.7); this.onDispute(pr, p, 1.5, TX.preacherWhy); }
    this.timer({ at: this.atHour(11, 1), kind: "preach" });
    this.timer({ at: this.preacher.until, kind: "preacher_leave" });
  }
  private preach() {
    const s = this.s;
    const p = this.ag(this.preacher?.id);
    if (!p || !this.preacher) return;
    const listeners = this.r.shuffle(this.adults(14).filter((a) => a !== p && a.info.job !== "priest"))
      .sort((a, b) => (b.info.temperament.curiosity - b.beliefs.Glaube! * 0.3 - b.mood * 0.3) - (a.info.temperament.curiosity - a.beliefs.Glaube! * 0.3 - a.mood * 0.3)).slice(0, this.r.int(4, 8));
    this.gather([p], s.tiles.plaza, "talking", 240, TX.preachWalk, TX.preacherDo, "preach");
    this.gather(listeners, s.tiles.plaza, "idle", 90, TX.listenWalk, TX.listenDo, "preach");
    let moved: Agent | undefined, best = 0;
    for (const a of listeners) {
      const k = 0.08 * (1 - a.info.temperament.stubbornness * 0.7) * (a.beliefs.Glaube! > 0.6 ? 0.5 : 1);
      let sum = 0;
      for (const b of BELIEFS) {
        if (Math.abs(p.core[b]!) < 0.7) continue; // only the preached points (strong values)
        const d = (p.beliefs[b]! - a.beliefs[b]!) * k;
        a.beliefs[b] = clamp(a.beliefs[b]! + d, -1, 1);
        a.core[b] = clamp(a.core[b]! + d * 0.3, -1, 1);
        sum += Math.abs(d);
      }
      if (sum > best) { best = sum; moved = a; }
    }
    if (moved && best > 0.05) s.story(`prediger:${moved.info.id}`, 30, "misc", TX.preacherMoved(this.name(moved), this.name(p)), [moved.info.id, p.info.id]);
    const faithful = listeners.filter((a) => a.beliefs.Glaube! > 0.5 && a.info.temperament.stubbornness > 0.5);
    if (faithful.length) { const f = this.r.pick(faithful); this.onDispute(f, p, 1, TX.sermonWhy); s.story(`predigtstreit:${f.info.id}`, 20, "conflict", TX.preacherContradicted(this.name(f)), [f.info.id, p.info.id]); }
    if (this.preacher.until - this.T() > MINUTES_PER_DAY) this.timer({ at: this.atHour(11, 1), kind: "preach" });
  }
  private preacherLeave() {
    const p = this.ag(this.preacher?.id);
    this.preacher = undefined;
    if (p) this.depart(p, SIM.cause.movedOn, TX.preacherLeaves(this.name(p)), "misc");
  }

  /** avoid two living people with the same full name (newcomers draw from a small surname list) */
  private uniqueName(p: Agent) {
    const taken = (n: string) => this.s.living().some((x) => x !== p && x.info.name === n);
    const sur = p.info.name.split(" ").slice(1).join(" ");
    for (let i = 0; i < 12 && taken(p.info.name); i++) p.info.name = `${this.r.pick(p.info.sex === "f" ? FEMALE : MALE)} ${i < 6 ? sur : this.r.pick(STRANGER_SURNAMES)}`;
  }

  /** an agent leaves the village for good (banished, passing through). Not a death. */
  depart(a: Agent, cause: string, text: string, kind: ChronicleEntry["kind"] = "misc") {
    const s = this.s;
    if (!a.alive) return;
    if (a.convId !== undefined) s.endConv(a.convId);
    if (text) this.chron(kind, text, [a.info.id], true);
    a.alive = false; a.deathAbs = this.T(); a.cause = cause; a.task = undefined; a.say = undefined;
    const home = s.bById.get(a.info.homeId);
    if (home) home.residents = (home.residents ?? []).filter((id) => id !== a.info.id);
    for (const k of Object.keys(this.feuds)) if (k.split("+").includes(a.info.id)) delete this.feuds[k];
    if (a.spouse) { const sp = s.agents.get(a.spouse); if (sp?.alive) { this.emo(sp, "grief", 0.8); s.remember(sp, TX.departedMem(this.name(a))); } }
    s.outbox.push({ type: "agentDied", id: a.info.id, cause });
    this.count("departs");
  }

  private missingChild() {
    const s = this.s;
    const kids = s.living().filter((a) => a.info.job === "child" && this.s.age(a) >= 4 && this.s.age(a) <= 12);
    if (!kids.length || this.missing) return;
    const c = this.r.pick(kids);
    const parents = c.info.parents.map((id) => this.ag(id)).filter((a): a is Agent => !!a);
    this.missing = { child: c.info.id, since: this.T(), nights: 0 };
    this.count("missing");
    const far = s.tiles.forest.length ? s.tiles.forest : s.tiles.river;
    this.gather([c], far, "idle", 1200, TX.lostWalk, TX.lostDo, "lost");
    for (const p of parents) { this.emo(p, "fear", 1); p.needs.faith = clamp(p.needs.faith + 0.2); }
    const volunteers = this.adults(15).filter((a) => !parents.includes(a) && !this.injured[a.info.id])
      .map((a) => ({ a, w: a.info.temperament.sociability + a.info.conscience + parents.reduce((m, p) => Math.max(m, a.rel[p.info.id] ?? 0), 0) + this.r.range(-0.3, 0.3) }))
      .sort((x, y) => y.w - x.w).slice(0, this.r.int(4, 8)).map((x) => x.a);
    const searchers = [...parents.filter((p) => this.s.age(p) >= 15), ...volunteers];
    this.gather(searchers, [...s.tiles.forest, ...s.tiles.river], "exploring", 200, TX.searchWalk(this.first(c)), TX.searchDo(this.first(c)), "search");
    this.chron("event", TX.missingStory(this.name(c), searchers.length), [c.info.id, ...parents.map((p) => p.info.id)], true);
    this.timer({ at: this.T() + 220, kind: "search_end", s: searchers.map((a) => a.info.id).join(",") });
  }
  /** the child is found safe and brought home (searchEnd success, or the god event child_found) */
  private foundMissing(m: { child: string; since: number; nights: number }) {
    const s = this.s;
    const c = this.ag(m.child);
    this.missing = undefined;
    if (!c) return;
    const parents = c.info.parents.map((id) => this.ag(id)).filter((a): a is Agent => !!a);
    const searchers = this.adults(15).filter((a) => !parents.includes(a)).sort((a, b) => b.info.temperament.curiosity - a.info.temperament.curiosity);
    const finder = this.r.chance(0.6) && searchers.length ? this.r.pick(searchers.slice(0, 6)) : parents[0] ?? searchers[0];
    const home = s.bById.get(c.info.homeId);
    if (home) { const { inside } = s.taskHelpers(c); s.assign(c, inside(home, "idle", 120, TX.homeWalk, TX.homeDo, { kind: "home" })); }
    this.emo(c, "joy", 0.7);
    for (const p of parents) { this.emo(p, "joy", 1); p.needs.faith = clamp(p.needs.faith - 0.2); if (finder && finder !== p) { this.addRel(p, finder, 0.35); this.addRel(finder, p, 0.1); } }
    if (finder) { this.addRep(finder, 0.15); this.s.remember(finder, TX.foundMem(this.name(c))); }
    this.count("found");
    this.chron("festival", TX.foundStory(finder ? this.name(finder) : undefined, this.name(c), !!m.nights, this.r.pick(TX.foundWhere)), [c.info.id, ...(finder ? [finder.info.id] : []), ...parents.map((p) => p.info.id)], true);
  }
  private searchEnd() {
    const s = this.s, m = this.missing;
    if (!m) return;
    const c = this.ag(m.child);
    if (!c) { this.missing = undefined; return; }
    const parents = c.info.parents.map((id) => this.ag(id)).filter((a): a is Agent => !!a);
    const wolves = this.wolvesUntil > this.T();
    const pFound = m.nights === 0 ? 0.85 : 0.8;
    if (this.r.chance(pFound)) { this.foundMissing(m); return; }
    if (m.nights === 0 && (!wolves || this.r.chance(0.6))) {
      m.nights = 1;
      this.tell(`suchnacht:${c.info.id}`, 5, "event", TX.searchNight(this.name(c), parents.map((p) => this.first(p))), [c.info.id], true);
      this.timer({ at: this.atHour(10, 1), kind: "search_end" });
      for (const p of parents) this.emo(p, "fear", 1);
      return;
    }
    // the worst outcome (rare)
    this.missing = undefined;
    this.count("child_lost");
    s.die(c, wolves ? TX.causeWolves : TX.causeDrowned);
    this.hardship();
  }

  // ================================================================== priest
  private dailyPriest(d: number) {
    const s = this.s;
    const pr = this.priest();
    if (!pr) {
      this.noPriestDays++;
      if (!this.priestComing || this.noPriestDays > 8) { this.priestComing = false; this.priestVacancy(); }
    } else {
      this.noPriestDays = 0;
      // the old priest retires (before the general retirement at 66)
      if (s.age(pr) > 62 && !this.priestComing && this.r.chance(1 / 45)) {
        this.priestComing = true;
        this.chron("event", TX.priestRetires(this.name(pr)), [pr.info.id]);
        this.timer({ at: this.T() + this.r.range(4, 10) * MINUTES_PER_DAY, kind: "priest_arrive", s: "alter" });
      }
      // scandal → the village council may want him gone
      if (this.repOf(pr) < -0.35 && !this.agenda.some((q) => q.kind === "depose_priest") && this.r.chance(0.1)) this.ask({ kind: "depose_priest", subject: pr.info.id, prio: 4 });
    }
    // Sunday sermons (evaluated Monday night): churchgoers drift towards the priest's doctrine, old faithful resist
    if (pr && d % 7 === 0) this.sermons(pr, d);
  }

  private sermons(pr: Agent, d: number) {
    const s = this.s;
    const newish = d - this.priestSince < DAYS_PER_YEAR * 1.5;
    let grumbler: Agent | undefined, gMax = 0;
    for (const a of s.living()) {
      if (a === pr || s.age(a) < 10) continue;
      if (!this.r.chance(0.2 + 0.6 * (a.beliefs.Glaube! + 1) / 2)) continue;
      const old = s.age(a) > 45 && newish;
      let dist = 0;
      for (const b of BELIEFS) dist += Math.abs(pr.beliefs[b]! - a.core[b]!);
      const resist = old ? 0.3 : 1;
      const k = 0.025 * (1 - a.info.temperament.stubbornness * 0.6) * resist;
      for (const b of BELIEFS) {
        a.beliefs[b] = clamp(a.beliefs[b]! + (pr.beliefs[b]! - a.beliefs[b]!) * k, -1, 1);
        if (s.age(a) < 25) a.core[b] = clamp(a.core[b]! + (pr.beliefs[b]! - a.core[b]!) * k * 0.3, -1, 1);
      }
      if (old && dist > gMax && a.beliefs.Glaube! > 0.3) { gMax = dist; grumbler = a; }
    }
    if (grumbler && gMax > 2 && this.r.chance(0.5)) {
      this.emo(grumbler, "anger", 0.4);
      s.story(`murren:${grumbler.info.id}`, 30, "conflict", TX.priestGrumble(this.name(grumbler)), [grumbler.info.id, pr.info.id]);
    }
  }

  newPriest(reason: PriestReason) {
    const s = this.s;
    this.priestComing = false;
    const church = this.byKind("church");
    if (!church) return;
    const old = s.living().filter((a) => a.info.job === "priest");
    for (const o of old) {
      if (s.age(o) >= 55) s.setJob(o, "elder"); else s.setJob(o, "farmer");
      s.remember(o, TX.oldPriestMem);
      this.emo(o, "sadness", 0.6);
    }
    const t = s.randTemperament();
    t.stubbornness = clamp(t.stubbornness + 0.25, 0, 0.98);
    const homeId = old[0]?.info.homeId ?? s.buildings.filter((b) => b.kind === "house").sort((a, b) => Math.hypot(a.x - church.x, a.y - church.y) - Math.hypot(b.x - church.x, b.y - church.y))[0]?.id ?? church.id;
    const p = s.createAgent({ surname: this.r.pick(STRANGER_SURNAMES), sex: "m", age: this.r.int(28, 48), job: "priest", homeId, temperament: t });
    const doct = this.r.pick(DOCTRINES.filter((x) => x.id !== this.lastDoctrine));
    this.lastDoctrine = doct.id;
    for (const b of BELIEFS) p.beliefs[b] = clamp((doct.b[b] ?? p.beliefs[b]! * 0.5) + this.r.gauss() * 0.08, -1, 1);
    p.info.conscience = clamp(p.info.conscience + 0.15, 0, 0.98);
    this.uniqueName(p);
    p.core = { ...p.beliefs };
    p.inside = undefined;
    p.x = s.tiles.westEdge.x + 0.5; p.y = s.tiles.westEdge.y + 0.5;
    s.outbox.push({ type: "agentAdded", agent: p.info });
    s.assign(p, { kind: "arrive", activity: "praying", duration: 120, intentWalk: TX.newPriestWalk, intentDo: TX.newPriestDo, dest: church.door, enter: church.id });
    this.priestSince = this.day();
    this.rep[p.info.id] = 0.2;
    const why = TX.newPriestWhy(reason, old[0] ? this.name(old[0]) : undefined);
    this.count("new_priests");
    this.chron("arrival", TX.newPriest(this.name(p), TX.doctrine[doct.id]!, why), [p.info.id, ...old.map((o) => o.info.id)], true);
  }

  // ================================================================== village council
  private ask(q: Question) {
    if (this.agenda.some((x) => x.kind === q.kind && x.subject === q.subject && x.ext === q.ext)) return;
    this.agenda.push(q);
    this.agenda.sort((a, b) => b.prio - a.prio);
    while (this.agenda.length > 5) { let i = this.agenda.length - 1; while (i > 0 && ["haus_kredit", ...WORKS].includes(this.agenda[i]!.ext ?? "")) i--; this.agenda.splice(i, 1); } // what is to be built keeps its place
  }

  private seasonalQuestion(): Question | undefined {
    const s = this.s;
    const poor = this.adults(16).filter((a) => a.coins < 6).length;
    const recent = this.councils.slice(-3).map((c) => c.kind);
    const cands: [Question, number][] = [];
    const building = this.rules.projects.length > 0;
    for (const [id, p] of Object.entries(PROJECTS)) {
      if (this.rules.built.includes(id) || building) continue;
      const need = id === "palisade" ? (this.history.some((h) => h.ev === "wolves") ? 2 : 0.6) : id === "kornspeicher" ? 1.5 : id === "bruecke" ? (this.history.some((h) => h.ev === "flood") ? 2 : 1) : 1.2;
      if (s.treasury >= p.cost) cands.push([{ kind: "project", project: id, prio: 2 }, 2 * need]);
    }
    const ti = TAX_STEPS.indexOf(this.rules.tax);
    if (ti < TAX_STEPS.length - 1) cands.push([{ kind: "tax", dir: 1, prio: 1 }, s.treasury < 150 ? 1.5 : 0.4]);
    if (ti > 0) cands.push([{ kind: "tax", dir: -1, prio: 1 }, s.treasury > 1500 ? 2 : 0.4]);
    if (!this.rules.poorRelief && poor >= 2) cands.push([{ kind: "poor_relief", prio: 2 }, 1 + poor * 0.3]);
    if (this.rules.poorRelief && s.treasury < 40) cands.push([{ kind: "poor_relief", prio: 1 }, 1]);
    cands.push([{ kind: "strangers", prio: 1 }, 0.5]);
    const pool = cands.filter(([q]) => !recent.includes(q.kind));
    const list = pool.length ? pool : cands;
    return list.length ? this.r.weighted(list, (c) => c[1])[0] : undefined;
  }

  /** ordinary council questions per season */
  /** more in the chest than the dearest building and a bad year would cost: nobody has to pay the levy */
  chestFull(): boolean { return this.s.treasury > Math.max(3000, this.s.living().length * 50); }
  quota(): number { return 3 + clamp(Math.floor((this.s.living().length - 80) / 30), 0, 4); }
  private isWork(q: Question) { return q.kind === "project" || (q.kind === "ext" && /^(entw_projekt|eco_|haus_kredit|umbau$|erdbau$)/.test(q.ext ?? "")); }
  /** [Pacing] Buildings used to wait behind every urgent matter: one every 18 days in a village with 26,000 coins and 31 plans, none at all in a small one.
   *  Now a building has a date of its own: so many days after the last one, sooner the fuller the chest. It is decided on the same evening as the other question. */
  buildGap(): number { const k = this.s.treasury / Math.max(3000, this.s.living().length * 50); const g = k > 2 ? 6 : k > 1 ? 12 : 24; /* [Wish list] nobody lays a brick, plans are waiting, and the next one costs next to nothing: then the council does not wait */ return Math.min(g, this.s.wunsch.pace()); }
  private buildingTurn(): number { const loan = this.agenda.findIndex((q) => q.ext === "haus_kredit"); if (loan >= 0) return loan; /* [Homes] a family does not wait for months */ const last = this.councils.filter((c) => c.work).at(-1)?.day ?? -999; return this.day() - last >= this.buildGap() ? this.agenda.findIndex((q) => WORKS.includes(q.ext ?? "")) : -1; }
  private seasonFull(): boolean { const d = this.day(), from = d - d % 90; return this.councils.filter((c) => c.day >= from && !c.urgent && !c.work).length >= this.quota(); }
  private dailyCouncil(d: number) {
    const dayInSeason = d % 90;
    if (dayInSeason === 5) { const q = this.seasonalQuestion(); if (q) this.ask(q); }
    if (dayInSeason === 50 && this.councils.filter((c) => c.day >= d - dayInSeason).length < 2) { const q = this.seasonalQuestion(); if (q) this.ask(q); }
    this.agenda = this.agenda.filter((q) => !q.subject || this.ag(q.subject));
    if (!this.agenda.length || this.councilBusy || d - this.lastCouncilDay < 6) return;
    // [Pacing] three ordinary questions a season, more in a bigger place; urgent ones do not count. What is to be built waits for its
    // turn instead of being forgotten: big villages used to have full coffers and nothing under construction.
    if (this.seasonFull() && this.agenda[0]!.prio < 4 && this.buildingTurn() < 0) { this.agenda = this.agenda.filter((q) => q.prio >= 4 || this.isWork(q)); return; }
    this.lastCouncilDay = d;
    this.timer({ at: this.atHour(18), kind: "council" });
  }

  private qText(q: Question): { title: string; yes: string; no: string; lage: string } {
    const s = this.s;
    const sub = this.ag(q.subject);
    switch (q.kind) {
      case "tax": {
        const ti = TAX_STEPS.indexOf(this.rules.tax), nv = TAX_STEPS[Math.max(0, Math.min(TAX_STEPS.length - 1, ti + (q.dir ?? 1)))]!;
        return TX.qTax(TX.pct(this.rules.tax), TX.pct(nv), (q.dir ?? 1) > 0, Math.round(s.treasury));
      }
      case "poor_relief": return this.rules.poorRelief ? TX.qReliefEnd(Math.round(s.treasury)) : TX.qReliefStart(Math.round(s.treasury));
      case "strangers": return this.rules.strangers ? TX.qStrangersBan : TX.qStrangersAllow;
      case "stranger_stay": return TX.qStay(sub ? this.name(sub) : undefined, sub ? JOB_LABEL[sub.info.job] : undefined);
      case "banish": return TX.qBanish(sub ? this.name(sub) : undefined, sub ? this.record[sub.info.id] ?? 2 : 0);
      case "wolf_hunt": return TX.qWolfHunt;
      case "project": return TX.qProject(projectText(q.project ?? "brunnen"), PROJECTS[q.project ?? "brunnen"]!.cost, Math.round(s.treasury));
      case "refuse_tax": return this.rules.refuseTax ? TX.qRefuseEnd : TX.qRefuseStart;
      case "ext": return this.extMotions[q.ext ?? ""]?.text(q) ?? TX.qExt; // [Figures]
      case "depose_priest": return TX.qDepose(sub ? this.name(sub) : undefined);
    }
  }

  /** how strongly agent a leans towards "yes" (-1..1) */
  private lean(a: Agent, q: Question): number {
    const b = a.beliefs, t = a.info.temperament;
    const sub = this.ag(q.subject);
    const rich = a.coins > 300 ? 1 : a.coins > 60 ? 0.4 : 0, poor = a.coins < 10 ? 1 : 0;
    switch (q.kind) {
      case "tax": return (q.dir ?? 1) * (b.Teilen! * 0.6 + b.Obrigkeit! * 0.25 - rich * 0.35 + (this.s.treasury < 100 ? 0.2 : -0.2));
      case "poor_relief": return (this.rules.poorRelief ? -1 : 1) * (b.Teilen! * 0.7 + a.info.conscience * 0.3 - 0.2 + poor * 0.6 - rich * 0.2);
      case "strangers": return (this.rules.strangers ? -1 : 1) * (b.Fremde! * 0.9 + (t.anxiety - 0.5) * -0.4);
      case "stranger_stay": return b.Fremde! * 0.7 + (sub ? (a.rel[sub.info.id] ?? 0) * 0.8 : 0) + 0.15;
      case "banish": return (sub ? -(a.rel[sub.info.id] ?? 0) * 0.9 - (sub && this.isFamily(a, sub) ? 1.5 : 0) : 0) + b.Obrigkeit! * 0.3 - b.Teilen! * 0.2 + 0.25;
      case "wolf_hunt": return 0.35 - t.anxiety * 0.7 + (a.info.job === "woodcutter" ? 0.5 : 0) + (this.s.living().some((k) => k.info.parents.includes(a.info.id) && this.s.age(k) < 12) ? 0.2 : 0);
      case "project": return b.Neues! * 0.4 + b.Teilen! * 0.3 + 0.15 - rich * 0.1 + (q.project === "palisade" ? t.anxiety * 0.3 : 0);
      case "refuse_tax": return (this.rules.refuseTax ? 1 : -1) * (b.Obrigkeit! * 0.8 + t.anxiety * 0.4 - 0.2);
      case "ext": return this.extMotions[q.ext ?? ""]?.lean(a, q) ?? -0.3; // [Figures]
      case "depose_priest": return (sub ? -(a.rel[sub.info.id] ?? 0) * 0.7 : 0) + (b.Glaube! > 0.3 ? 0.1 : 0.25) - (sub ? this.repOf(sub) : 0);
    }
  }

  private councilOpen(now = false) {
    const s = this.s;
    if (this.councilBusy) return;
    const turn = this.buildingTurn(), only = turn > 0 && this.seasonFull() && this.agenda[0]!.prio < 4, q = only ? this.agenda.splice(turn, 1)[0] : this.agenda.shift();
    if (!q) return;
    if (q.subject && !this.ag(q.subject)) return;
    if (q.kind === "ext" && !this.extMotions[q.ext ?? ""]) return; // [Figures] handler missing
    if (q.kind === "tax" && TAX_STEPS[Math.max(0, Math.min(TAX_STEPS.length - 1, TAX_STEPS.indexOf(this.rules.tax) + (q.dir ?? 1)))] === this.rules.tax) return; // [Figures] rate already changed by a motion: nothing to vote on
    this.councilBusy = true;
    const attendees = this.adults(16).filter((a) => this.awake(a) && a.info.id !== q.subject);
    this.gather(attendees, s.tiles.plaza, "talking", 70, TX.councilWalk, TX.councilDo, "council");
    this.pending = q;
    this.timer({ at: this.T() + (now ? 30 : 60), kind: "council_tally" });
  }
  private pending?: Question;

  private councilTally() {
    const s = this.s;
    const q = this.pending;
    this.pending = undefined;
    if (!q) { this.councilBusy = false; return; }
    const txt = this.qText(q);
    const voters = this.adults(18).filter((a) => a.info.id !== q.subject && a.info.job !== "child");
    const votes = new Map<Agent, boolean>();
    const leans = new Map<Agent, number>();
    for (const v of voters) leans.set(v, clamp(this.lean(v, q), -1.5, 1.5));
    s.dorf.sway(leans); // [Village life] the elders speak for their villages
    s.wahl.sway(leans); // [Election] so does the head of the village
    try { s.figures?.councilSpeech(q, txt.title, leans); } catch (e) { console.error("[drama] figures speech", e); } // [Figures] special figures speak in the council
    const finalize = () => {
      this.councilBusy = false;
      const yes = [...votes.values()].filter(Boolean).length, no = votes.size - yes;
      const pass = yes > no;
      const leader = (side: boolean) => [...votes.entries()].filter(([, v]) => v === side).map(([a]) => a)
        .sort((a, b) => Math.abs(leans.get(b)!) * (0.5 + b.info.temperament.sociability) * (1 + this.repOf(b)) - Math.abs(leans.get(a)!) * (0.5 + a.info.temperament.sociability) * (1 + this.repOf(a)))[0];
      const ly = leader(true), ln = leader(false);
      const result = this.applyVote(q, pass);
      this.councils.push({ day: this.day(), kind: q.kind, ...(q.prio >= 4 || q.ext === "haus_kredit" ? { urgent: true } : {}), ...(this.isWork(q) && q.ext !== "haus_kredit" /* [Homes] a family's loan does not cost the village its next building */ ? { work: true } : {}) });
      if (this.councils.length > 30) this.councils.shift();
      this.count("councils");
      const camps = TX.councilCamps(ly ? this.name(ly) : undefined, ln ? this.name(ln) : undefined);
      this.chron("event", TX.councilResult(txt.title, pass, yes, no, camps, pass ? txt.yes : txt.no, result), [ly, ln].filter((x): x is Agent => !!x).map((a) => a.info.id), true);
      for (const [a, v] of votes) {
        s.remember(a, TX.councilVoteMem(v, txt.title));
        const l = leans.get(a)!;
        if (v !== pass && Math.abs(l) > 0.6) { this.emo(a, "anger", 0.35); const other = v ? ln : ly; if (other && other !== a && this.r.chance(0.3)) this.onDispute(a, other, 0.6, TX.councilWhy); }
        else if (v === pass && Math.abs(l) > 0.6) this.emo(a, "joy", 0.35);
      }
      const next = this.isWork(q) ? -1 : this.buildingTurn(); if (next >= 0) { this.pending = this.agenda.splice(next, 1)[0]; this.councilBusy = true; this.timer({ at: this.T() + 20, kind: "council_tally" }); } // [Pacing] and now the building
    };
    // the AI decides for a sample of voters (persona + question), the rest by their beliefs
    const ai = s.ai;
    const asks: Promise<void>[] = [];
    const sample = new Set(this.r.shuffle([...voters]).slice(0, 8));
    for (const v of voters) {
      const ruleP = sig(2.8 * leans.get(v)!);
      const pr = ai && sample.has(v) ? ai.askNoul(persona(s, v, q.subject && this.ag(q.subject) ? [this.ag(q.subject)!] : [], true) + TX.situation + TX.councilVoteLage(txt.lage), TX.councilVoteInstr(txt.title, this.name(v)), TX.councilVoteYes(txt.yes), TX.councilVoteNo(txt.no)) : null;
      if (pr) asks.push(pr.then((p) => { votes.set(v, this.r.chance(p === null ? ruleP : 0.7 * p + 0.3 * ruleP)); if (p !== null) this.count("jeff_votes"); }));
      else votes.set(v, this.r.chance(ruleP));
    }
    if (asks.length) void Promise.all(asks).then(finalize, finalize);
    else finalize();
  }

  private applyVote(q: Question, pass: boolean): string {
    const s = this.s;
    const sub = this.ag(q.subject);
    switch (q.kind) {
      case "tax": if (pass) { const ti = TAX_STEPS.indexOf(this.rules.tax); this.rules.tax = TAX_STEPS[Math.max(0, Math.min(TAX_STEPS.length - 1, (ti < 0 ? 2 : ti) + (q.dir ?? 1)))]!; } return "";
      case "poor_relief": if (pass) this.rules.poorRelief = !this.rules.poorRelief; return "";
      case "strangers": if (pass) this.rules.strangers = !this.rules.strangers; return "";
      case "stranger_stay":
        if (!pass && sub) this.timer({ at: this.T() + 600, kind: "stranger_leave", a: sub.info.id });
        if (pass && sub) { this.emo(sub, "joy", 0.8); this.addRep(sub, 0.1); }
        return "";
      case "banish":
        if (pass && sub) { this.count("banished"); this.s.ordnung?.onBanished(sub); this.depart(sub, SIM.cause.banished, TX.banished(this.name(sub)), "conflict"); }
        else if (sub) { this.record[sub.info.id] = 2; this.emo(sub, "joy", 0.5); }
        return "";
      case "wolf_hunt": if (pass && this.wolvesUntil > this.T()) this.timer({ at: this.atHour(7, 1), kind: "hunt" }); return "";
      case "project": {
        const p = PROJECTS[q.project ?? ""];
        if (pass && p && s.treasury >= p.cost) { s.treasury -= p.cost; this.rules.projects.push({ id: q.project!, progress: 0 }); this.count("projects"); return TX.projectStarts(p.days); }
        return "";
      }
      case "refuse_tax": if (pass) this.rules.refuseTax = !this.rules.refuseTax; return "";
      case "ext": { const h = this.extMotions[q.ext ?? ""]; return h ? h.apply(q, pass) : ""; } // [Figures]
      case "depose_priest": if (pass && sub) { this.priestComing = true; this.timer({ at: this.T() + 5 * MINUTES_PER_DAY, kind: "priest_arrive", s: "abgesetzt" }); } return "";
    }
  }

  // ================================================================== client view
  view(): VillageView {
    const s = this.s;
    const T = this.T();
    if (this.viewCache && T - this.viewAt < 30) return this.viewCache;
    this.viewAt = T;
    const burning: string[] = [], charred: string[] = [];
    for (const [id, b] of Object.entries(this.burned)) (T - b.since < 150 ? burning : charred).push(id);
    let wolves: { x: number; y: number }[] | undefined;
    if (this.wolvesUntil > T && s.tiles.forest.length) {
      // a small pack at the forest edge, re-placed every day (deterministic per day)
      const f = s.tiles.forest;
      const base = f[(this.day() * 7919) % f.length]!;
      wolves = [0, 1, 2].map((i) => ({ x: base.x + 0.5 + ((i * 37) % 5 - 2) * 0.4, y: base.y + 0.5 + ((i * 53) % 5 - 2) * 0.4 }));
    }
    const pr = this.priest();
    this.viewCache = {
      treasury: Math.round(s.treasury), tax: this.rules.tax, strangers: this.rules.strangers, poorRelief: this.rules.poorRelief, refuseTax: this.rules.refuseTax,
      projects: this.rules.projects.map((p) => ({ name: TX.projects[p.id]?.name ?? p.id, progress: r2(p.progress) })),
      built: this.rules.built.map((id) => TX.projects[id]?.name ?? id),
      tension: r2(this.tension),
      feuds: Object.values(this.feuds).filter((f) => f.st >= 2).length,
      councils: this.councils.slice(-1).map((c) => c.kind)[0],
      priest: pr ? pr.info.name : undefined,
      burning: burning.length ? burning : undefined, charred: charred.length ? charred : undefined,
      wolves,
    };
    return this.viewCache;
  }
}

