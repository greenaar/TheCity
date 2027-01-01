// TheCity — "Economy": one goods store and a real production engine (server/economy.ts, class Economy, sim.economy).
//
//  • Goods: food (korn, mehl, brot, fleisch, fisch, gemuese, kaese), building materials (holz, bretter, stein, lehm, sand,
//    ziegel, kalk, glas), textiles (wolle, flachs, tuch) and the smithy goods (holzkohle, erz, eisen, werkzeug, naegel,
//    spiesse; smithy.ts keeps its own logic but its `goods` ARE this store).
//  • Food is real: `sim.food` stays the derived edible total (sum of edible goods × nutrition) for the many modules that read it.
//    Every step `sync()` folds outside changes of sim.food back into the goods (proportionally), so code that still does
//    `s.food -= x` / `s.food += x` keeps working. Eating picks goods with variety (mood bonus / porridge monotony malus).
//  • Fields: field tiles are grouped into plots with a year cycle fallow → ploughed → sown/growing → ripe → stubble.
//    Work only advances while a farmer actually works on the plot; ripe crops rot when nobody harvests.
//    Grain → mill (miller: flour) → bakery (baker: bread). Cows/sheep on the farms (cheese, wool), weavers make cloth.
//  • Wood/stone: woodcutters fell wood, the carpenter saws planks, farmers pick field stones in winter, the quarry gives stone.
//  • Workshops (the village council decides once the village is big enough, they cost materials): brickworks (clay + charcoal → brick),
//    lime kiln (stone + charcoal → lime), glassworks (sand + charcoal → glass). New jobs: carpenter, brickmaker, limeburner, glassmaker.
//  • Tools (smithy.ts): every producing job needs a tool; without one work runs at 35 %.
//  • Labour market: demand-based want per job; apprenticeships (life.ts jobDemand), newcomers and coming of age follow it;
//    oversupplied trades take no apprentices and single workers retrain (Jeff decides, rules fallback).
//
// API for other modules (keep names): has(good, n), take(good, n): boolean, add(good, n, src), stock(), demand(good).
// Hooks in shared files are marked [Economy].
import { DAYS_PER_YEAR, MINUTES_PER_DAY, type Building, type BuildingKind, type EconomyView, type Job } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import { clamp } from "./rng.ts";
import { convinced } from "./knowledge.ts";
import { jobLabel } from "./speech.ts";
import { T } from "./text/economy.ts";

type Task = Parameters<Sim["assign"]>[1];
interface Pt { x: number; y: number }

export type Good =
  | "korn" | "mehl" | "brot" | "fleisch" | "fisch" | "gemuese" | "kaese"
  | "holz" | "bretter" | "stein" | "lehm" | "sand" | "ziegel" | "kalk" | "glas"
  | "wolle" | "flachs" | "tuch"
  | "holzkohle" | "erz" | "eisen" | "werkzeug" | "naegel" | "spiesse"
  | "leder" // [Development] tannery
  | "obst" | "mus" | "keramik" // [Craft] fruit, preserves and cider in jars, pottery
  | "honig" | "bier"; // [Table]
export const ALL_GOODS: Good[] = ["korn", "mehl", "brot", "fleisch", "fisch", "gemuese", "kaese", "holz", "bretter", "stein", "lehm", "sand", "ziegel", "kalk", "glas", "wolle", "flachs", "tuch", "holzkohle", "erz", "eisen", "werkzeug", "naegel", "spiesse", "leder", "obst", "mus", "keramik", "honig", "bier"];
/** display names of the goods (world language) */
export const GOOD_LABEL = T.goods as Record<Good, string>;
/** legacy name of GOOD_LABEL */
export const GOOD_DE = GOOD_LABEL;
/** nutrition per unit (rations); korn is eaten as porridge, mehl as flatbread */
export const FOOD: Partial<Record<Good, number>> = { korn: 0.75, mehl: 0.9, brot: 1, fleisch: 1.2, fisch: 1, gemuese: 0.7, kaese: 1.1, obst: 0.6, mus: 1, honig: 1.2 };
const EDIBLE = Object.keys(FOOD) as Good[];
/** spoilage per day */
const SPOIL: Partial<Record<Good, number>> = { korn: 0.0008, mehl: 0.0015, brot: 0.03, fleisch: 0.012, fisch: 0.025, gemuese: 0.006, kaese: 0.002, obst: 0.02, mus: 0.0008, honig: 0.0004, bier: 0.004 };
/** how much people like to eat it (weights for the meal choice) */
const LIKE: Partial<Record<Good, number>> = { brot: 1.3, fleisch: 1.2, fisch: 1, kaese: 1.1, gemuese: 0.9, mehl: 0.45, korn: 0.3, obst: 1.25, mus: 1.3, honig: 0.9 };
const ALIAS: Record<string, Good> = { kohle: "holzkohle", nails: "naegel", wood: "holz", boards: "bretter", stone: "stein", milch: "kaese" };

// ---------------------------------------------------------------- tuning
/** worker-minutes per field tile for each stage */
const WORK = { plough: 260, sow: 110, weed: 130, harvest: 360, stones: 0 };
/** yield per tile at full quality */
const YIELD = { korn: 115, gemuese: 180, flachs: 26 };
const GROW_DAYS = { korn: 135, gemuese: 100, flachs: 110 };
const SEED_PER_TILE = 7;              // grain
const PLOUGH_FROM = 6, SOW_LATE = 72, SOW_END = 100; // day of year
const ROT_AFTER = 24, LOST_AFTER = 60; // days after ripe
/** per working minute (× tool × skill) */
const RATE = { mill: 0.27, bake: 0.2, bread: 1.15, fell: 0.07, saw: 0.035, planks: 2, stones: 0.04, cheese: 0.02, wool: 0.03, weave: 0.008, brick: 0.05, lime: 0.035, glass: 0.012, dig: 0.08 };
const HERD = { cheesePerCowDay: 1.4, woolPerSheepYear: 9 };
const NO_TOOL = 0.35;

const WORKSHOPS = {
  brickworks: { id: "bWsZiegel", name: T.ws.brickworks!.name, job: "brickmaker" as Job, pop: 55, cost: { stein: 30, bretter: 30, holz: 20 } as Partial<Record<Good, number>>, taler: 50, after: undefined as BuildingKind | undefined },
  limekiln: { id: "bWsKalk", name: T.ws.limekiln!.name, job: "limeburner" as Job, pop: 70, cost: { stein: 40, bretter: 20, ziegel: 40 } as Partial<Record<Good, number>>, taler: 60, after: "brickworks" as BuildingKind | undefined },
  glassworks: { id: "bWsGlas", name: T.ws.glassworks!.name, job: "glassmaker" as Job, pop: 90, cost: { ziegel: 80, kalk: 20, bretter: 30, stein: 20 } as Partial<Record<Good, number>>, taler: 90, after: "limekiln" as BuildingKind | undefined },
};
type WsKind = keyof typeof WORKSHOPS;
export const WORKSHOP_KINDS: BuildingKind[] = ["brickworks", "limekiln", "glassworks"];

/** jobs the labour market moves people between */
const MARKET: Job[] = ["farmer", "woodcutter", "carpenter", "miller", "baker", "smith", "hunter", "healer", "weaver", "merchant", "scholar", "watchman", "brickmaker", "limeburner", "glassmaker", "tanner", "forester", "explorer", "shepherd", "potter", "brewer"];
export const ECON_JOBS: Job[] = ["carpenter", "brickmaker", "limeburner", "glassmaker"];
const TALENT: Partial<Record<Job, (a: Agent) => number>> = {
  carpenter: (a) => a.info.temperament.stubbornness * 0.5 + (1 - a.info.temperament.anxiety) * 0.3,
  brickmaker: (a) => a.info.temperament.stubbornness * 0.4 + 0.2,
  limeburner: (a) => (1 - a.info.temperament.sociability) * 0.4 + (1 - a.info.temperament.anxiety) * 0.3,
  glassmaker: (a) => a.info.temperament.curiosity * 0.5 + a.info.conscience * 0.2,
};

type Crop = "korn" | "gemuese" | "flachs";
/** 0 fallow, 1 ploughed, 2 sown/growing, 3 ripe, 4 stubble */
interface Plot { id: number; t: number[]; st: 0 | 1 | 2 | 3 | 4; crop: Crop; w: number; g: number; weed: number; q: number; ripe: number; sown: number; done: number; rest?: boolean; bonus?: number; x: number; y: number }
interface PendingWs { kind: WsKind; since: number }
export interface EconomySave {
  v: 1; g: Partial<Record<Good, number>>; plots: Plot[]; year: number; weather: number;
  firsts: Record<string, number>; stats: Record<string, number>; hist: { day: number; stock: Partial<Record<Good, number>> }[];
  retrained: Record<string, number>; declined: Record<string, number>; lastRetrain: number;
  asked: Record<string, number>; rejected: Record<string, number>; pending: PendingWs[];
  harvests: { year: number; korn: number; gemuese: number; flachs: number; lost: number }[];
  wool: Record<string, number>; want: Partial<Record<Good, number>>;
}

const START: Record<Good, number> = {
  korn: 11000, mehl: 900, brot: 60, fleisch: 160, fisch: 60, gemuese: 500, kaese: 380,
  holz: 60, bretter: 40, stein: 40, lehm: 10, sand: 0, ziegel: 0, kalk: 0, glas: 0, wolle: 20, flachs: 0, tuch: 8,
  holzkohle: 6, erz: 0, eisen: 3, werkzeug: 4, naegel: 300, spiesse: 3, leder: 0, obst: 0, mus: 0, keramik: 0, honig: 0, bier: 0,
};

/** [Work] day of the year by which the grain is in, rations per head and day, days of reserve beyond that; grain on one cart, coins per grain */
const HARVEST_IN = 130, EAT = 1.6, SAFE_DAYS = 45, CART = 120, GRAIN_PRICE = 0.1;

export class Economy {
  g: Record<Good, number> = { ...START };
  plots: Plot[] = [];
  year = -1;
  weather = 1;
  firsts: Record<string, number> = {};
  stats: Record<string, number> = {};
  hist: { day: number; stock: Partial<Record<Good, number>> }[] = [];
  retrained: Record<string, number> = {};
  declined: Record<string, number> = {};
  lastRetrain = -99;
  asked: Record<string, number> = {};
  rejected: Record<string, number> = {};
  pending: PendingWs[] = [];
  harvests: { year: number; korn: number; gemuese: number; flachs: number; lost: number }[] = [];
  /** farm id → wool shorn this year */
  wool: Record<string, number> = {};
  /** unmet demand from take() / regular consumers (decays daily) */
  want: Partial<Record<Good, number>> = {};
  /** produced / consumed today and yesterday (dashboard) */
  prodToday: Partial<Record<Good, number>> = {}; consToday: Partial<Record<Good, number>> = {};
  prodY: Partial<Record<Good, number>> = {}; consY: Partial<Record<Good, number>> = {};
  private lastFood = NaN;
  /** old save loaded in this year: its fields count as sown in spring */
  private migrYear = -1;
  private smithyMigr?: Partial<Record<Good, number>>;
  private plotAt = new Map<number, Plot>();
  private plotsOk = false;
  private assigned = new Map<string, number>();
  private recent = new Map<string, Good[]>();
  private cheeseToday: Record<string, number> = {};
  private wantCache?: { day: number; want: Partial<Record<Job, number>>; have: Partial<Record<Job, number>> };
  private asking = new Set<string>();
  private registered = false;
  private viewCache?: EconomyView; private viewAt = -1;

  constructor(private s: Sim) {}

  // ------------------------------------------------------------ helpers
  private get r() { return this.s.rng; }
  private day() { return this.s.dayAbs(); }
  private doy() { return this.day() % DAYS_PER_YEAR; }
  private cnt(k: string, v = 1) { this.stats[k] = Math.round(((this.stats[k] ?? 0) + v) * 100) / 100; }
  private norm(g: string): Good | undefined { const k = (ALIAS[g] ?? g) as Good; return ALL_GOODS.includes(k) ? k : undefined; }
  private byKind(k: BuildingKind) { return this.s.buildings.find((b) => b.kind === k); }
  private pop() { return this.s.living().length; }
  private toolMult(a: Agent) { return this.s.smithy.toolMult(a); }
  private skillF(a: Agent) { return 0.8 + (a.life?.skill ?? 0.3) * 0.4; }

  // ------------------------------------------------------------ edible total ⇄ sim.food
  edible(): number { let n = 0; for (const k of EDIBLE) n += this.g[k] * FOOD[k]!; return n; }
  /** fold outside changes of sim.food (e.g. `s.food -= x`) into the goods, then derive sim.food again */
  sync() {
    const s = this.s;
    if (Number.isNaN(this.lastFood)) { this.lastFood = this.edible(); s.food = this.lastFood; return; }
    const d = s.food - this.lastFood;
    if (Math.abs(d) > 1e-6) {
      const tot = this.lastFood;
      if (d < 0) { const f = tot > 0 ? Math.max(0, (tot + d) / tot) : 0; for (const k of EDIBLE) this.g[k] *= f; this.cnt("ext:minus", -d); }
      else if (tot > 50) { const f = (tot + d) / tot; for (const k of EDIBLE) this.g[k] *= f; this.cnt("ext:plus", d); }
      else { this.g.korn += d / FOOD.korn!; this.cnt("ext:plus", d); }
    }
    this.lastFood = this.edible();
    s.food = this.lastFood;
  }
  private refresh() { this.lastFood = this.edible(); this.s.food = this.lastFood; }
  /** change a stock (no checks); keeps sim.food in step */
  change(g: Good, n: number, src = "") {
    if (n > 0) n *= this.s.anfang.yield(src); // [Beginnings] what the landscape gives
    if (!n) return;
    const food = FOOD[g] !== undefined;
    if (food) this.sync();
    this.g[g] = Math.max(0, (this.g[g] ?? 0) + n);
    if (n > 0) { this.prodToday[g] = (this.prodToday[g] ?? 0) + n; if (src) this.cnt(`prod:${g}:${src}`, n); }
    else this.consToday[g] = (this.consToday[g] ?? 0) - n;
    if (food) this.refresh();
  }

  // ------------------------------------------------------------ public API
  stock(): Record<Good, number> { const o = {} as Record<Good, number>; for (const k of ALL_GOODS) o[k] = Math.floor(this.g[k] ?? 0); return o; }
  /** whole units of one good, without the list of all of them */
  count(good: Good): number { return Math.floor(this.g[good] ?? 0); }
  has(good: string, n = 1): boolean { const g = this.norm(good); return !!g && (this.g[g] ?? 0) >= n; }
  /** take n units; false (nothing taken) when there is not enough — the demand is remembered (dashboard, workshops, labour market) */
  take(good: string, n: number): boolean {
    const g = this.norm(good);
    if (!g || !(n >= 0)) return false;
    if ((this.g[g] ?? 0) >= n) { this.change(g, -n); this.cnt("taken:" + g, n); return true; }
    this.want[g] = Math.max(this.want[g] ?? 0, n);
    this.cnt("short:" + g);
    return false;
  }
  add(good: string, n: number, src = "extern") { const g = this.norm(good); if (g && n > 0) this.change(g, n, src); }
  /** [Beginnings] a village that starts with less */
  scale(good: string, k: number) { const g = this.norm(good); if (g) this.change(g, (this.g[g] ?? 0) * (k - 1), "anfang"); }
  /** current unmet demand for a good (failed take() calls, decaying) + yesterday's consumption */
  demand(good: string): number { const g = this.norm(good); return g ? Math.round((this.want[g] ?? 0) + (this.consY[g] ?? 0)) : 0; }
  /** other modules may announce a regular need (e.g. tier-3 households: tuch, brot) without taking yet */
  need(good: string, n: number) { const g = this.norm(good); if (g && n > 0) this.want[g] = Math.max(this.want[g] ?? 0, n); }
  /** smithy.ts: its old stock is migrated on load */
  migrateSmithy(goods: Partial<Record<Good, number>>) { this.smithyMigr = goods; }

  // ------------------------------------------------------------ persistence
  save(): EconomySave {
    this.sync();
    const g: Partial<Record<Good, number>> = {};
    for (const k of ALL_GOODS) g[k] = Math.round(this.g[k] * 100) / 100;
    return { v: 1, g, plots: this.plots, year: this.year, weather: this.weather, firsts: this.firsts, stats: this.stats, hist: this.hist,
      retrained: this.retrained, declined: this.declined, lastRetrain: this.lastRetrain, asked: this.asked, rejected: this.rejected,
      pending: this.pending, harvests: this.harvests, wool: this.wool, want: this.want };
  }
  /** call after smithy.load (old saves: migrate sim.food and the smithy goods) */
  load(d?: Partial<EconomySave>) {
    const s = this.s;
    if (d?.g) {
      this.g = { ...START };
      for (const k of ALL_GOODS) this.g[k] = d.g[k] ?? (FOOD[k] !== undefined ? 0 : START[k]);
    } else {
      // old save: the single food number becomes goods, the smithy stock moves here
      const f = Math.max(0, s.food ?? 0);
      this.g = { ...START };
      const share: Partial<Record<Good, number>> = { korn: 0.55, mehl: 0.1, brot: 0.03, fleisch: 0.08, fisch: 0.06, gemuese: 0.1, kaese: 0.08 };
      for (const k of EDIBLE) this.g[k] = f * share[k]! / FOOD[k]!;
      if (this.smithyMigr) for (const [k, v] of Object.entries(this.smithyMigr)) this.g[k as Good] = v ?? 0;
      this.cnt("migrated");
    }
    const migrating = !d?.g;
    this.plots = d?.plots ?? [];
    this.year = d?.year ?? -1; this.weather = d?.weather ?? 1;
    this.firsts = d?.firsts ?? {}; this.stats = d?.stats ?? {}; this.hist = d?.hist ?? [];
    this.retrained = d?.retrained ?? {}; this.declined = d?.declined ?? {}; this.lastRetrain = d?.lastRetrain ?? -99;
    this.asked = d?.asked ?? {}; this.rejected = d?.rejected ?? {}; this.pending = d?.pending ?? [];
    this.harvests = d?.harvests ?? []; this.wool = d?.wool ?? {}; this.want = d?.want ?? {};
    if (migrating && s.T > 0 && s.year() > 1) for (const k of ["first:mehl", "first:brot", "first:bretter", "harvest", "sown"]) this.firsts[k] = s.dayAbs(); // an old village is no "first" anything
    if (migrating && s.T > 0) { this.year = this.migrYear = s.year(); this.harvests = [{ year: this.year, korn: 0, gemuese: 0, flachs: 0, lost: 0 }]; } // old save: this farming year is already running
    this.plotsOk = false;
    this.lastFood = NaN;
    this.sync();
  }

  // ------------------------------------------------------------ plots
  /** group the field tiles into plots (connected, at most ~10 tiles); keeps existing plots, adds new fields */
  /** also called by sim.renew(): new land is laid out as fields at once */
  ensurePlots() {
    if (this.plotsOk || !this.s.tiles) return;
    const s = this.s, W = s.map.width, T = s.map.terrain;
    const isField = (i: number) => T[i] === "field";
    // drop tiles that are no longer fields
    for (const p of this.plots) p.t = p.t.filter(isField);
    this.plots = this.plots.filter((p) => p.t.length);
    const used = new Set<number>(); for (const p of this.plots) for (const i of p.t) used.add(i);
    const free = s.tiles.fields.map((p) => p.y * W + p.x).filter((i) => !used.has(i));
    const freeSet = new Set(free);
    let nextId = this.plots.reduce((m, p) => Math.max(m, p.id + 1), 0);
    const year = s.year(), doy = this.doy();
    for (const start of free) {
      if (!freeSet.has(start)) continue;
      // BFS chunk of up to 10 connected free tiles
      const q = [start], chunk: number[] = [];
      freeSet.delete(start);
      while (q.length && chunk.length < 10) {
        const i = q.shift()!;
        chunk.push(i);
        for (const j of [i + 1, i - 1, i + W, i - W]) if (freeSet.has(j) && chunk.length + q.length < 10) { freeSet.delete(j); q.push(j); }
      }
      for (const i of q) freeSet.add(i); // not taken: next chunk
      const x = chunk.reduce((m, i) => m + (i % W), 0) / chunk.length, y = chunk.reduce((m, i) => m + ((i / W) | 0), 0) / chunk.length;
      const p: Plot = { id: nextId++, t: chunk, st: 0, crop: "korn", w: 0, g: 0, weed: 0, q: 1, ripe: -1, sown: -1, done: 0, x, y };
      // a plot created mid-season of an old save: assume it was sown in spring (no harvest gap after the update)
      if (this.migrYear === year && doy >= 40 && doy < 262) {
        p.crop = this.cropFor(p); p.st = 2; p.sown = this.day() - (doy - 35); p.g = clamp((doy - 35) / GROW_DAYS[p.crop]); p.weed = 0.5;
        if (p.g >= 1) { p.st = 3; p.ripe = this.day(); }
      }
      this.plots.push(p);
    }
    this.plotAt.clear();
    for (const p of this.plots) for (const i of p.t) this.plotAt.set(i, p);
    this.plotsOk = true;
  }
  /** sim.indexWorld() was called (new fields from clearings) */
  onWorldChanged() { this.plotsOk = false; this.viewCache = undefined; }
  /** [Growth] the map got wider: tile numbers of the plots follow */
  moveTiles(f: (i: number) => number) { for (const p of this.plots) p.t = p.t.map(f); this.plotAt.clear(); this.plotsOk = false; }
  private cropFor(p: Plot): Crop {
    if (p.id % 7 === 2) return "gemuese";
    const weavers = this.s.living().filter((a) => a.info.job === "weaver").length;
    if (weavers && p.id % 11 === 7 && (this.g.flachs ?? 0) < 60) return "flachs";
    return "korn";
  }
  private knowsLaw(id: string) { return this.s.living().some((a) => this.s.age(a) >= 14 && convinced(a.ideas[id])); }

  /** daily: growth, ripening, rot, season changes */
  private dailyFields() {
    this.ensurePlots();
    const s = this.s, d = this.day(), doy = this.doy(), y = s.year();
    if (this.year !== y) {
      // a new farming year (spring): everything lies fallow, weather of the year, crop plan, fallow rotation
      this.year = y;
      this.weather = Math.round(this.r.range(s.reife.open("disaster") ? 0.82 : 0.97, 1.12) * 100) / 100; // [Maturity] no bad year for a young village
      const brache = this.knowsLaw("brache");
      for (const p of this.plots) {
        p.bonus = p.rest ? 1.45 : 1;
        p.st = 0; p.w = 0; p.g = 0; p.weed = 0; p.q = 1; p.ripe = -1; p.sown = -1; p.done = 0;
        p.rest = brache && (p.id + y) % 7 === 0;
        p.crop = this.cropFor(p);
      }
      this.harvests.push({ year: y, korn: 0, gemuese: 0, flachs: 0, lost: 0 });
      if (this.harvests.length > 8) this.harvests.shift();
    }
    const mond = this.knowsLaw("mondsaat") ? 1.08 : 1;
    let rotted = 0, lostPlots = 0;
    for (const p of this.plots) {
      if (p.rest) continue;
      if (p.st === 2) {
        const summer = doy >= 90 && doy < 180 ? 1.08 : 1;
        p.g = Math.min(1, p.g + summer * mond * (this.s.entw?.mult("wachstum") ?? 1) * s.jahr.growth() /* [Seasons] drought */ / GROW_DAYS[p.crop]); // [Development]
        if (p.g >= 1) { p.st = 3; p.ripe = d; p.w = 0; }
        if (doy >= 268) { p.st = 4; this.cnt("frozen"); }
      } else if (p.st === 3) {
        const age = d - p.ripe;
        if (age > ROT_AFTER) { p.q *= 0.965; rotted++; }
        if (age > LOST_AFTER || doy >= 275) { this.lostPart(p); p.st = 4; lostPlots++; }
      } else if (p.st === 1 && doy > SOW_END) { p.st = 0; }
      if (doy >= 275 && p.st !== 0) { p.st = 0; p.w = 0; }
    }
    if (rotted >= 3) s.story("faulende_ernte", 20, "event", T.rotting(rotted), [], 0);
    if (lostPlots) this.cnt("plotsLost", lostPlots);
  }
  private lostPart(p: Plot) {
    const rest = (1 - p.done) * p.t.length * YIELD[p.crop] * p.q;
    const h = this.harvests[this.harvests.length - 1];
    if (h) h.lost += Math.round(rest);
    this.cnt("lost:" + p.crop, rest);
  }

  /** which stage a plot needs now (undefined: nothing to do) */
  private stageOf(p: Plot): "plough" | "sow" | "weed" | "harvest" | undefined {
    const doy = this.doy();
    if (p.rest || doy >= 270) return undefined;
    if (p.st === 0 && doy >= PLOUGH_FROM && doy < SOW_END - 8) return "plough";
    if (p.st === 1 && doy < SOW_END) return (p.crop === "korn" || p.crop === "flachs") && this.g.korn < SEED_PER_TILE * p.t.length ? undefined : "sow";
    if (p.st === 2 && p.weed < 1 && p.g > 0.15 && p.g < 0.85) return "weed";
    if (p.st === 3) return "harvest";
    return undefined;
  }

  /** field work by one worker: minutes of real work on plot p */
  private fieldWork(a: Agent, p: Plot, min: number) {
    const stage = this.stageOf(p);
    if (!stage) return;
    const n = p.t.length;
    if (stage === "plough") {
      p.w += min * this.s.pferde.plough(); // [Horses]
      if (p.w >= WORK.plough * n) { p.st = 1; p.w = 0; this.cnt("ploughed", n); }
    } else if (stage === "sow") {
      const before = p.w;
      p.w += min;
      const frac = (Math.min(p.w, WORK.sow * n) - before) / (WORK.sow * n);
      if (p.crop !== "gemuese" && frac > 0) this.change("korn", -SEED_PER_TILE * n * frac); // seed corn
      if (p.w >= WORK.sow * n) {
        p.st = 2; p.w = 0; p.g = 0; p.sown = this.day();
        const doy = this.doy();
        if (doy > SOW_LATE) p.q *= Math.max(0.5, 1 - (doy - SOW_LATE) / 50);
        this.cnt("sown", n);
        if (!this.firsts.sown) { this.firsts.sown = this.day(); this.s.story("erste_saat", 60, "misc", T.firstSowing(a.info.name), [a.info.id], 0); }
      }
    } else if (stage === "weed") {
      p.weed = Math.min(1, p.weed + min / (WORK.weed * n));
    } else {
      const before = p.done;
      p.done = Math.min(1, p.done + min / (WORK.harvest * n));
      const got = (p.done - before) * n * YIELD[p.crop] * this.quality(p);
      const good: Good = p.crop === "korn" ? "korn" : p.crop === "gemuese" ? "gemuese" : "flachs";
      this.change(good, got, "acker");
      const h = this.harvests[this.harvests.length - 1];
      if (h) h[p.crop] += got;
      if (p.done >= 1) { p.st = 4; p.w = 0; this.cnt("harvested", n); this.firstHarvest(a); }
    }
  }
  private quality(p: Plot) {
    const lore = 1 + 0.08 * Math.min(3, this.s.knownLaws("food"));
    // [Money] the fields are a structure too: a well-kept, extended field serves better; nature wears it down
    const g = this.s.geld, cond = g?.cond("felder") ?? 1, lvl = g?.lvlOf("felder") ?? 1;
    return p.q * (0.86 + 0.18 * p.weed) * this.weather * lore * (this.s.druck?.almanac() ?? 1) /* [Printing] */ * (p.bonus ?? 1) * (this.s.entw?.mult("feld") ?? 1) * (0.78 + 0.22 * clamp(cond, 0, 1)) * (1 + 0.1 * (lvl - 1));
  }
  private firstHarvest(a: Agent) {
    const y = this.s.year();
    if (this.firsts["harvest:" + y]) return;
    this.firsts["harvest:" + y] = this.day();
    if (!this.firsts.harvest) { this.firsts.harvest = this.day(); this.s.addChron("event", T.firstHarvestEver(a.info.name), [a.info.id], 0); }
    else this.s.story("ernte_beginn", 200, "misc", T.harvestBegins(a.info.name), [a.info.id], 0);
  }

  /** the harvest_fail event: crops on the fields suffer (true) — or, without crops, nothing here (false: old storage loss) */
  blight(): boolean {
    this.ensurePlots();
    const hit = this.plots.filter((p) => p.st === 2 || p.st === 3);
    for (const p of hit) p.q *= this.r.range(0.45, 0.7);
    this.sync();
    // mould and rats in the stores: a bit when the crops are hit, more when only the stores are left (after the harvest)
    const loss = hit.length >= 3 ? 0.12 : 0.3;
    for (const k of EDIBLE) this.g[k] *= 1 - loss;
    this.refresh();
    this.cnt("blights");
    return true;
  }

  /** the harvest_bless event: a blessed year – the fields flourish and the stores fill a little */
  bless(): boolean {
    this.ensurePlots();
    const hit = this.plots.filter((p) => p.st === 2 || p.st === 3);
    for (const p of hit) p.q = Math.min(1.4, p.q * 1.35);
    for (const k of EDIBLE) this.g[k] *= 1.06;
    this.sync();
    this.refresh();
    this.cnt("blessings");
    return hit.length > 0;
  }

  // ------------------------------------------------------------ per step
  step(dt: number) {
    this.sync();
    // spoilage per good
    const k = dt / MINUTES_PER_DAY;
    const speicher = (this.s.drama as unknown as { rules?: { built: string[] } }).rules?.built.includes("kornspeicher") ? 0.5 : 1;
    const jars = this.s.meister.keeps() /* [Craft] */, dry = this.s.entw?.mult("verderb") ?? 1;
    for (const g of EDIBLE) {
      const loss = this.g[g] * SPOIL[g]! * k * (g === "korn" || g === "mehl" ? speicher : 1) * jars * dry; // [Development] dry store, smoking, granary
      if (loss > 0) { this.g[g] -= loss; this.consToday[g] = (this.consToday[g] ?? 0) + loss; this.cnt("spoiled", loss * FOOD[g]!); }
    }
    this.refresh();
    if (this.pending.length && this.s.T % 60 < dt) this.buildPending();
  }

  // ------------------------------------------------------------ eating
  /** a meal of `portion` rations; false = not enough food in the village */
  eat(a: Agent, portion: number): boolean {
    this.sync();
    const tot = this.edible();
    if (tot < portion) return false;
    const recent = this.recent.get(a.info.id) ?? [];
    const pop = Math.max(1, this.pop());
    const seed = this.seedNeed();
    let left = portion;
    const eaten: Good[] = [];
    for (let guard = 0; left > 1e-6 && guard < 4; guard++) {
      const cands = EDIBLE.filter((g) => this.avail(g, seed) * FOOD[g]! > 0.05 && !eaten.includes(g));
      if (!cands.length) {
        // only the seed corn is left: eat it (hunger before tomorrow's harvest)
        const g: Good = this.g.korn > 0 ? "korn" : EDIBLE.find((x) => this.g[x] > 0)!;
        if (!g) break;
        const u = Math.min(this.g[g], left / FOOD[g]!); this.g[g] -= u; left -= u * FOOD[g]!; eaten.push(g); this.consToday[g] = (this.consToday[g] ?? 0) + u;
        continue;
      }
      const w = (g: Good) => LIKE[g]! * Math.sqrt(Math.min(1, this.avail(g, seed) * FOOD[g]! / (pop * 3))) * (recent.includes(g) ? 0.35 : 1);
      const g = this.r.weighted(cands, w);
      const u = Math.min(this.avail(g, seed), left / FOOD[g]!);
      this.g[g] -= u; left -= u * FOOD[g]!; eaten.push(g);
      this.consToday[g] = (this.consToday[g] ?? 0) + u;
    }
    this.refresh();
    const main = eaten[0];
    if (main) {
      recent.push(main); if (recent.length > 5) recent.shift();
      this.recent.set(a.info.id, recent);
      const distinct = new Set(recent).size;
      const brei = recent.length >= 5 && recent.every((g) => g === "korn" || g === "mehl");
      if (brei) {
        a.mood = Math.max(-1, a.mood - 0.04); this.cnt("monotonMeals");
        if (this.r.chance(0.02)) this.s.remember(a, T.porridgeAgain);
      } else if (distinct >= 3) { a.mood = Math.min(1, a.mood + 0.03); this.cnt("variedMeals"); }
    }
    return true;
  }
  private seedNeed() {
    const doy = this.doy();
    if (doy >= SOW_END) return this.plots.reduce((n, p) => n + (p.crop === "gemuese" ? 0 : p.t.length), 0) * SEED_PER_TILE * (doy >= 180 ? 1 : 0);
    return this.plots.reduce((n, p) => n + (p.st <= 1 && p.crop !== "gemuese" ? p.t.length : 0), 0) * SEED_PER_TILE;
  }
  private avail(g: Good, seed: number) { return g === "korn" ? Math.max(0, this.g.korn - seed) : this.g[g]; }

  // ------------------------------------------------------------ work tasks (before land/smithy/life/sim tasks)
  workTask(a: Agent, wp: Building, workEnd: number): Task | undefined {
    const s = this.s, r = this.r, job = a.info.job, h = s.hour();
    const left = Math.max(15, (workEnd - h) * 60);
    const dur = Math.min(left, r.range(70, 150));
    const { inside, outside } = s.taskHelpers(a);
    this.assigned.delete(a.info.id);
    switch (job) {
      case "farmer": return this.farmerTask(a, dur, left);
      case "miller": {
        if (this.g.korn - this.seedNeed() < 3 || this.g.mehl > this.mehlTarget()) return this.helpField(a, dur, left) ?? inside(wp, "working", dur, T.task.millWalk, T.task.millSweep, { kind: "work" });
        return inside(wp, "working", dur, T.task.millWalk, r.pick(T.task.millGrind), { kind: "eco_mill", carryDo: "flour" });
      }
      case "baker": {
        if (this.g.mehl < 2 || this.g.brot > this.breadTarget()) {
          const market = this.byKind("market");
          if (market && this.g.brot > 5 && r.chance(0.5)) return { kind: "work", activity: "trading", duration: r.range(20, 40), intentWalk: T.task.breadWalk, intentDo: T.task.breadSell, dest: market.door, carryWalk: "bread", carryDo: "bread", wander: { tiles: s.neighbourTiles(market.door, 1), next: 0 } };
          return this.helpField(a, dur, left) ?? undefined;
        }
        return inside(wp, "working", dur, T.task.bakeWalk, r.pick(T.task.bakeDo), { kind: "eco_bake" });
      }
      case "woodcutter": {
        if (this.g.stein < this.steinTarget() && r.chance(0.25)) return this.stoneTask(a, dur); // building stone from the hillside
        if (this.g.holz > this.holzTarget() * 1.6 && r.chance(0.6)) return undefined; // enough timber: charcoal stack deliveries, clearing, old tasks
        if (r.chance(0.12)) return undefined;
        const forest = s.tiles.forest.filter((p) => Math.abs(p.x - wp.door.x) <= 14 && Math.abs(p.y - wp.door.y) <= 14);
        const pool = forest.length ? forest : s.tiles.forest;
        if (!pool.length) return undefined;
        return outside(pool, "working", dur, T.task.woodWalk, r.pick(T.task.woodDo), { kind: "eco_wood", carryWalk: "tools", carryDo: "wood" });
      }
      case "carpenter": {
        if (this.g.holz < 2 || this.g.bretter > this.bretterTarget()) {
          if (this.g.holz < 20 && s.tiles.forest.length) return outside(this.forestNear(wp.door), "working", dur, T.task.fellWalk, T.task.fellDo, { kind: "eco_wood", carryDo: "wood" });
          return inside(wp, "working", dur, T.task.joinWalk, T.task.joinDo, { kind: "work" });
        }
        return inside(wp, "working", dur, T.task.sawWalk, r.pick(T.task.sawDo), { kind: "eco_saw", carryWalk: "wood" });
      }
      case "brickmaker": case "limeburner": case "glassmaker": return this.workshopTask(a, wp, dur);
      case "weaver": {
        if (this.g.wolle + this.g.flachs >= 1 && this.g.tuch < this.tuchTarget() && r.chance(0.8))
          return inside(wp, "working", dur, T.task.loomWalk, this.g.flachs > this.g.wolle ? T.task.weaveLinen : T.task.weaveWool, { kind: "eco_weave" });
        return undefined; // life.ts: market, old weaving
      }
    }
    return undefined;
  }
  /** a worker without material helps on the fields in harvest / sowing time */
  private helpField(a: Agent, dur: number, left: number): Task | undefined {
    const doy = this.doy();
    if (left < 60 || !((doy >= 140 && doy < 260) || (doy >= 10 && doy < 80))) return undefined;
    if (!this.r.chance(0.6)) return undefined;
    return this.fieldTask(a, dur, true);
  }
  private farmerTask(a: Agent, dur: number, left: number): Task | undefined {
    const s = this.s, r = this.r, doy = this.doy();
    const farm = s.bById.get(a.workId ?? "") ?? this.byKind("farm");
    const winter = doy >= 270 || doy < PLOUGH_FROM;
    if (left < 45) return undefined;
    // stable work: cows (cheese), sheep (wool in spring)
    const stable = farm && farm.kind === "farm" && r.chance(winter ? 0.35 : 0.12) ? farm : undefined;
    if (stable) {
      const shear = doy >= 60 && doy < 130 && (this.wool[stable.id] ?? 0) < s.herde.sheep(stable.id) * HERD.woolPerSheepYear;
      return s.taskHelpers(a).inside(stable, "working", dur, T.task.stableWalk, shear && r.chance(0.5) ? T.task.shear : r.pick(T.task.stableDo), { kind: shear ? "eco_wool" : "eco_stall" });
    }
    if (winter) {
      if (r.chance(0.3) && s.tiles.fields.length) return s.taskHelpers(a).outside(this.nearFields(farm?.door ?? a, 8), "working", dur, T.task.stonesWalk, T.task.stonesDo, { kind: "eco_stones", carryDo: "tools" });
      return undefined; // land.ts: clearing, fishing; sim: barn work
    }
    return this.fieldTask(a, dur, false) ?? undefined;
  }
  private nearFields(c: Pt, rad: number) {
    const f = this.s.tiles.fields.filter((p) => Math.abs(p.x - c.x) <= rad && Math.abs(p.y - c.y) <= rad);
    return f.length ? f : this.s.tiles.fields.slice(0, 50);
  }
  private fieldTask(a: Agent, dur: number, helper: boolean): Task | undefined {
    this.ensurePlots();
    const s = this.s, r = this.r, d = this.day();
    const home = s.bById.get(a.workId ?? "")?.door ?? s.bById.get(a.info.homeId)?.door ?? { x: 26, y: 22 };
    const prio = { harvest: 4, sow: 3, plough: 2, weed: 1 } as const;
    // how many are already on each plot
    const busy = new Map<number, number>();
    for (const pid of this.assigned.values()) busy.set(pid, (busy.get(pid) ?? 0) + 1);
    let best: Plot | undefined, bv = -Infinity;
    for (const p of this.plots) {
      const st = this.stageOf(p);
      if (!st || (helper && st === "weed")) continue;
      const dist = Math.hypot(p.x - home.x, p.y - home.y);
      const crowd = busy.get(p.id) ?? 0;
      const v = prio[st] * 10 + (st === "harvest" ? Math.min(10, d - p.ripe) : 0) - dist * 0.25 - crowd * 6 + r.range(0, 3);
      if (v > bv) { bv = v; best = p; }
    }
    if (!best) return undefined;
    const st = this.stageOf(best)!;
    const W = s.map.width;
    const tiles = best.t.map((i) => ({ x: i % W, y: (i / W) | 0 }));
    const what = T.task.crop[best.crop]!;
    const verb = st === "plough" ? r.pick(T.task.plough) : st === "sow" ? (best.crop === "gemuese" ? T.task.sowVeg : T.task.sow(what))
      : st === "weed" ? T.task.weed : best.crop === "korn" ? r.pick(T.task.reap) : T.task.harvest(what);
    this.assigned.set(a.info.id, best.id);
    return { kind: "eco_field", activity: "working", duration: dur, intentWalk: helper ? T.task.helpWalk : T.task.fieldWalk, intentDo: verb, dest: r.pick(tiles), wander: { tiles, next: 0 },
      carryWalk: "tools", carryDo: st === "harvest" && best.crop === "korn" ? "wheat" : undefined };
  }

  private workshopTask(a: Agent, wp: Building, dur: number): Task | undefined {
    const s = this.s, r = this.r, job = a.info.job;
    const { inside, outside } = s.taskHelpers(a);
    const at = wp.kind === "brickworks" || wp.kind === "limekiln" || wp.kind === "glassworks" ? wp : undefined;
    const river = () => { const c = at?.door ?? wp.door; const t = s.tiles.river.filter((p) => Math.abs(p.x - c.x) <= 16 && Math.abs(p.y - c.y) <= 16); return t.length ? t : s.tiles.river; };
    if (job === "brickmaker") {
      if (this.g.lehm < 4) return outside(river(), "working", dur, T.task.clayWalk, T.task.clayDo, { kind: "eco_lehm", carryDo: "tools" });
      if (!at || this.g.ziegel > this.target("ziegel")) return outside(river(), "working", dur, T.task.clayWalk, T.task.clayDo, { kind: "eco_lehm" });
      return inside(at, "working", dur, T.task.brickWalk, r.pick(T.task.brickDo), { kind: "eco_brick" });
    }
    if (job === "limeburner") {
      if (!at || this.g.kalk > this.target("kalk")) return this.stoneTask(a, dur);
      if (this.g.stein < 3) return this.stoneTask(a, dur);
      return inside(at, "working", dur, T.task.limeWalk, r.pick(T.task.limeDo), { kind: "eco_lime" });
    }
    // glassmaker
    if (this.g.sand < 3) return outside(river(), "working", dur, T.task.sandWalk, T.task.sandDo, { kind: "eco_sand", carryDo: "tools" });
    if (!at || this.g.glas > this.target("glas")) return outside(river(), "working", dur, T.task.sandWalk, T.task.sandDo, { kind: "eco_sand" });
    return inside(at, "working", dur, T.task.glassWalk, r.pick(T.task.glassDo), { kind: "eco_glass" });
  }
  private stoneTask(a: Agent, dur: number): Task {
    const s = this.s;
    const hills = s.tiles.hills.filter((p) => Math.hypot(p.x - 26, p.y - 22) < 30);
    return s.taskHelpers(a).outside(hills.length ? hills : s.tiles.fields, "working", dur, T.task.quarryWalk, T.task.quarryDo, { kind: "eco_stones", carryDo: "tools" });
  }

  /** per working minute (sim.updateNeeds while working, phase "do") */
  work(a: Agent, dt: number) {
    const t = a.task;
    if (!t) return;
    const k = t.kind;
    if (!k.startsWith("eco_")) return;
    const f = dt * this.toolMult(a) * this.skillF(a) * this.s.fuersorge.vigor(a) /* [Care] */ * (this.s.entw?.workMult(a, k) ?? 1); // [Development] knowledge tree + young apprentices
    const s = this.s;
    switch (k) {
      case "eco_field": {
        if (a.inside) return;
        const pid = this.assigned.get(a.info.id);
        const W = s.map.width;
        const p = this.plotAt.get(Math.floor(a.y) * W + Math.floor(a.x)) ?? this.plots.find((q) => q.id === pid);
        if (p) this.fieldWork(a, p, f);
        return;
      }
      case "eco_mill": { if (!a.inside) return; const u = Math.min(f * RATE.mill, Math.max(0, this.g.korn - this.seedNeed())); if (u > 0) { this.change("korn", -u); this.change("mehl", u, "muehle"); this.firstOf("mehl", a); } return; }
      case "eco_bake": { if (!a.inside) return; const u = Math.min(f * RATE.bake, this.g.mehl); if (u > 0) { this.change("mehl", -u); this.change("brot", u * RATE.bread, "baecker"); this.firstOf("brot", a); } return; }
      case "eco_wood": if (!a.inside) { const u = f * RATE.fell * s.forst.yieldMult(); this.change("holz", u, "wald"); s.forst.fell(u, a); } return; // [Forest]
      case "eco_saw": { if (!a.inside) return; const u = Math.min(f * RATE.saw, this.g.holz); if (u > 0) { this.change("holz", -u); this.change("bretter", u * RATE.planks * s.forst.boardYield(), "zimmerei"); this.firstOf("bretter", a); } return; }
      case "eco_stones": if (!a.inside) this.change("stein", f * RATE.stones, "lesesteine"); return;
      case "eco_lehm": if (!a.inside) this.change("lehm", f * RATE.dig, "lehmstich"); return;
      case "eco_sand": if (!a.inside) this.change("sand", f * RATE.dig, "ufer"); return;
      case "eco_stall": {
        const b = a.inside; if (!b) return;
        const cap = this.s.herde.cows(b) * HERD.cheesePerCowDay * (this.doy() >= 270 ? 0.6 : 1);
        const done = this.cheeseToday[b] ?? 0;
        const u = Math.min(f * RATE.cheese, Math.max(0, cap - done));
        if (u > 0) { this.cheeseToday[b] = done + u; this.change("kaese", u, "stall"); }
        return;
      }
      case "eco_wool": {
        const b = a.inside; if (!b) return;
        const cap = this.s.herde.sheep(b) * HERD.woolPerSheepYear, done = this.wool[b] ?? 0;
        const u = Math.min(f * RATE.wool, Math.max(0, cap - done));
        if (u > 0) { this.wool[b] = done + u; this.change("wolle", u, "schafe"); }
        return;
      }
      case "eco_weave": {
        if (!a.inside) return;
        const src: Good = this.g.flachs > this.g.wolle ? "flachs" : "wolle";
        const u = Math.min(f * RATE.weave * 2, this.g[src]);
        if (u > 0) { this.change(src, -u); this.change("tuch", u / 2, "weber"); }
        return;
      }
      case "eco_brick": { if (!a.inside) return; const fuel = this.fuel(f * RATE.brick * 0.15); if (!fuel) return; const u = Math.min(f * RATE.brick, this.g.lehm / 0.5); if (u > 0) { this.change("lehm", -u * 0.5); this.change("ziegel", u, "ziegelei"); this.firstOf("ziegel", a); } return; }
      case "eco_lime": { if (!a.inside) return; const fuel = this.fuel(f * RATE.lime * 0.4); if (!fuel) return; const u = Math.min(f * RATE.lime, this.g.stein / 1.5); if (u > 0) { this.change("stein", -u * 1.5); this.change("kalk", u, "kalkofen"); this.firstOf("kalk", a); } return; }
      case "eco_glass": { if (!a.inside) return; const fuel = this.fuel(f * RATE.glass * 1.2); if (!fuel) return; const u = Math.min(f * RATE.glass, this.g.sand / 2); if (u > 0) { this.change("sand", -u * 2); this.change("glas", u, "glashuette"); this.firstOf("glas", a); } return; }
    }
  }
  /** fuel for the kilns: charcoal if there is spare, else wood (×2) */
  private fuel(n: number): boolean {
    if (this.g.holzkohle - n > 8) { this.change("holzkohle", -n); return true; }
    if (this.g.holz >= n * 2) { this.change("holz", -n * 2); return true; }
    this.want.holz = Math.max(this.want.holz ?? 0, 20);
    return false;
  }
  private firstOf(g: Good, a: Agent) {
    if (this.firsts["first:" + g]) return;
    this.firsts["first:" + g] = this.day();
    const txt = T.first[g];
    if (txt) this.s.story("first:" + g, 999, g === "glas" || g === "ziegel" ? "discovery" : "misc", txt(a.info.name), [a.info.id], 0);
  }

  // ------------------------------------------------------------ targets
  private mehlTarget() { return Math.max(60, this.pop() * 6); }
  private breadTarget() { return Math.max(20, this.pop() * 1.4); }
  private holzTarget() { return 50 + this.pop() * 0.6 + (this.want.holz ?? 0) + (this.byKind("brickworks") ? 30 : 0); }
  private bretterTarget() { return 40 + this.pop() * 0.4 + (this.want.bretter ?? 0); }
  private steinTarget() { return 40 + this.pop() * 0.3 + (this.want.stein ?? 0); }
  private tuchTarget() { return 10 + this.pop() * 0.25 + (this.want.tuch ?? 0); }
  private target(g: Good) { return g === "ziegel" ? 80 + (this.want.ziegel ?? 0) : g === "kalk" ? 30 + (this.want.kalk ?? 0) : 20 + (this.want.glas ?? 0); }

  // ------------------------------------------------------------ until the next harvest
  /** days until the next grain is in */
  toHarvest() { const doy = this.doy(); return doy < HARVEST_IN ? HARVEST_IN - doy : DAYS_PER_YEAR - doy + HARVEST_IN; }
  /** [Work] rations that are left over when everybody has eaten until the next harvest is in: the village grows meanwhile, and a reserve stays. Negative: it may get tight */
  spareFood() {
    const P = Math.max(1, this.pop()), days = this.toHarvest();
    return this.s.food - this.seedNeed() * 0.75 - P * EAT * (1 + days / DAYS_PER_YEAR * 0.3) * (days + SAFE_DAYS);
  }
  /** more farmers than the fields need, and nobody goes hungry: some may learn a trade that is short of people */
  private spareFarmers() { const { want, have } = this.demandTable(), w = want.farmer ?? 0; return (have.farmer ?? 0) - w - Math.max(1, Math.floor(w * 0.2)); }
  /** grain nobody will need goes to the neighbours by the cart; only when the harvest is in */
  private sellGrain() {
    const s = this.s, d = this.day(), n = Math.floor(Math.min(CART * Math.ceil(this.pop() / 40), this.spareFood() / 0.75 * 0.5, this.g.korn)); if (d % 10 !== 5 || this.doy() < HARVEST_IN || n < CART / 2) return;
    const who = s.living().filter((a) => a.info.job === "merchant")[0], coins = n * GRAIN_PRICE; if (!who) return;
    this.change("korn", -n); s.treasury += coins; this.cnt("sold:korn", n); s.story("kornverkauf", 60, "misc", T.grainSold(who.info.name, n, Math.round(coins)), [who.info.id], 0);
  }

  // ------------------------------------------------------------ labour market
  /** desired number of workers per market job */
  demandTable() {
    const d = this.day();
    if (this.wantCache && this.wantCache.day === d) return this.wantCache;
    this.ensurePlots();
    const s = this.s, living = s.living(), P = living.length;
    const have: Partial<Record<Job, number>> = {};
    for (const a of living) if (!s.entw?.isVisitor(a)) have[a.info.job] = (have[a.info.job] ?? 0) + (a.life?.apprentice && s.age(a) < 15 ? 0.5 : 1); // [Development] young apprentices count half, visitors not
    const toolUsers = living.filter((a) => s.age(a) >= 14 && s.smithy.usesTool(a)).length;
    const tiles = this.plots.reduce((n, p) => n + p.t.length, 0);
    const reserve = s.food / Math.max(1, P * 1.8);
    const hungry = s.land.ration > 0 || reserve < 40;
    const want: Partial<Record<Job, number>> = {
      farmer: Math.max(4, Math.round(tiles / 24) + (hungry ? 2 : 0)),
      miller: P < 25 ? 0 : Math.max(1, Math.ceil(P / 95)),
      baker: P < 20 ? 0 : Math.max(1, Math.ceil(P / 70)),
      smith: Math.max(1, Math.ceil(toolUsers / 32) + ((this.want.naegel ?? 0) > this.g.naegel ? 1 : 0)),
      woodcutter: 1 + Math.ceil(P / 70) + (this.g.holz < this.holzTarget() * 0.5 || this.g.stein < this.steinTarget() * 0.3 ? 1 : 0),
      carpenter: P < 30 ? 0 : 1 + Math.floor(P / 110) + (this.g.bretter < this.bretterTarget() * 0.6 && P >= 60 ? 1 : 0),
      hunter: Math.max(1, Math.round(P / (hungry ? 30 : 45))),
      healer: Math.max(1, Math.round(P / 40) + s.krank.healersWanted()), // [Illness]
      shepherd: have.shepherd ? s.herde.shepherdsWanted() : 0, // [Herds] the first one is found by herde.ts
      weaver: Math.max(1, Math.round(P / 60) + ((this.want.tuch ?? 0) > this.g.tuch ? 1 : 0)),
      merchant: Math.max(1, Math.round(P / 45)),
      scholar: Math.max(1, Math.round(P / 55)),
      watchman: P >= 60 ? Math.max(1, Math.round(P / 90)) : (have.watchman ? 1 : 0),
      brickmaker: this.byKind("brickworks") ? 1 + (P > 130 && (this.want.ziegel ?? 0) > this.g.ziegel ? 1 : 0) : 0,
      limeburner: this.byKind("limekiln") ? 1 : 0,
      glassmaker: this.byKind("glassworks") ? 1 : 0,
      forester: s.forst.lodge() ? 1 + (P > 150 ? 1 : 0) : 0, // [Forest]
      explorer: have.explorer ? s.land.explorersWanted() : 0, // [Explorer] the first one is found by land.ts: somebody curious
      tanner: this.byKind("gerberei") ? 1 + (P > 150 ? 1 : 0) : 0, // [Development]
      potter: s.meister.pottery() ? 1 + (P > 170 ? 1 : 0) : 0, // [Craft]
      brewer: s.kueche.brewery() ? 1 : 0, // [Table]
    };
    this.wantCache = { day: d, want, have };
    return this.wantCache;
  }
  /** [Wild] animals in the fields: `n` plots that are growing or ripe lose part of their harvest; returns how many were hit */
  trample(n: number, lo: number, hi: number): number {
    const L = this.r.shuffle(this.plots.filter((p) => p.st === 2 || p.st === 3)).slice(0, n); for (const p of L) p.q *= this.r.range(lo, hi); return L.length;
  }
  /** life.ts apprenticeships: −2 (closed: oversupplied) … +1 (urgently needed); undefined for jobs outside the market */
  jobDemand(job: Job): number | undefined {
    if (!MARKET.includes(job)) return undefined;
    const { want, have } = this.demandTable();
    const w = want[job] ?? 0, h = have[job] ?? 0;
    if (job === "farmer") return clamp((w - h) / Math.max(1, w), -0.3, 1); // farming is never closed
    if (w <= 0) return -2;
    if (h >= w + 1 && h > w * 1.15) return -2;
    return clamp((w - h) / w, -0.5, 1);
  }
  /** a job for a newcomer / a young adult without trade: the biggest shortage, else the wish, else farmer */
  pickJob(a: Agent | undefined, wish?: Job): Job {
    const { want, have } = this.demandTable();
    const enough = wish === "farmer" && this.spareFarmers() > 0; // [Work] the fields have people enough: a trade that is short comes first
    if (wish && !enough && MARKET.includes(wish) && (this.jobDemand(wish) ?? 0) > -1) return wish;
    if (wish && !MARKET.includes(wish) && wish !== "child") return wish;
    const gaps = MARKET.filter((j) => j !== "farmer" && (want[j] ?? 0) - (have[j] ?? 0) >= 1).map((j) => ({ j, v: ((want[j] ?? 0) - (have[j] ?? 0)) / Math.max(1, want[j] ?? 1) + ((a && TALENT[j]?.(a)) ?? 0.2) * 0.3 }));
    if (gaps.length && this.r.chance(0.75)) return gaps.sort((p, q) => q.v - p.v)[0]!.j;
    return "farmer";
  }
  /** oversupplied trades: single workers retrain to a trade in demand (Jeff decides, rules fallback) */
  private dailyRetrain() {
    const s = this.s, d = this.day();
    const { want, have } = this.demandTable();
    const surplus: { j: Job; n: number }[] = MARKET.filter((j) => j !== "farmer").map((j) => ({ j, n: (have[j] ?? 0) - (want[j] ?? 0) - Math.max(1, Math.floor((want[j] ?? 0) * 0.2)) })).filter((o) => o.n > 0).sort((p, q) => q.n - p.n);
    const short = MARKET.map((j) => ({ j, n: (want[j] ?? 0) - (have[j] ?? 0) })).filter((o) => o.n >= 1).sort((p, q) => q.n / Math.max(1, want[q.j] ?? 1) - p.n / Math.max(1, want[p.j] ?? 1));
    const fields = this.spareFarmers(); if (fields > 0 && short.some((o) => o.j !== "farmer") && s.land.ration <= 0) { surplus.push({ j: "farmer", n: fields }); surplus.sort((p, q) => q.n - p.n); } // [Work] farmers too, but only towards a trade that is short
    const big = (surplus[0]?.n ?? 0) > 5;
    // a vital trade nobody does (baker died, no smith …): the least-needed trade gives one person even without a real surplus
    const VITAL: Job[] = ["baker", "miller", "smith", "woodcutter"];
    const empty = VITAL.find((j) => (want[j] ?? 0) >= 1 && !(have[j] ?? 0));
    if (!surplus.length && empty) {
      const spare = MARKET.filter((j) => j !== empty && !VITAL.includes(j) && (have[j] ?? 0) >= (j === "farmer" ? 5 : 1))
        .map((j) => ({ j, n: (have[j] ?? 0) - (want[j] ?? 0) + (j === "farmer" ? -1.5 : 0) })).sort((p, q) => q.n - p.n)[0];
      if (spare) surplus.push({ j: spare.j, n: 1 });
    }
    if (!surplus.length || d - this.lastRetrain < (big ? 1 : 3)) return;
    const from = surplus[0]!.j;
    const to: Job = (empty && from !== empty && !(surplus[0]!.n > 1) ? empty : undefined) ?? short.find((o) => o.j !== from)?.j ?? "farmer";
    if (to === "farmer" && fields > 0) return; // [Work] nobody is needed anywhere: better stay with the own trade
    const dr = s.drama as unknown as { injured?: Record<string, number> };
    const cands = s.living().filter((a) => a.info.job === from && s.age(a) >= 17 && s.age(a) <= 55 && !a.life?.apprentice && !this.asking.has(a.info.id)
      && d - (this.retrained[a.info.id] ?? -999) > 200 && d - (this.declined[a.info.id] ?? -999) > 40 && !dr.injured?.[a.info.id])
      .sort((p, q) => (p.life?.skill ?? 0.3) - (q.life?.skill ?? 0.3) + (q.info.temperament.stubbornness - p.info.temperament.stubbornness) * 0.3);
    const a = cands[0];
    if (!a) return;
    this.lastRetrain = d;
    const apply = (yes: boolean) => {
      this.asking.delete(a.info.id);
      if (!a.alive || a.info.job !== from) return;
      if (!yes) { this.declined[a.info.id] = this.day(); this.cnt("retrainDeclined"); return; }
      this.retrain(a, to, from);
    };
    const oldN = jobLabel(from, a.info.sex), newN = jobLabel(to, a.info.sex);
    const fit = clamp(0.55 + (TALENT[to]?.(a) ?? 0.2) * 0.3 - a.info.temperament.stubbornness * 0.3 - (a.life?.skill ?? 0.3) * 0.2, 0.2, 0.9);
    if (s.ai) {
      this.asking.add(a.info.id);
      s.ai.chooseLater(a, T.retrainAsk(have[from] ?? 0, jobLabel(from, "m"), want[from] ?? 0, jobLabel(to, "m"), a.info.name, a.info.sex),
        { ja: T.retrainYes(newN), nein: T.retrainNo(oldN) },
        (k) => apply(k === undefined ? this.r.chance(fit) : k === "ja"));
      return;
    }
    apply(this.r.chance(fit));
  }
  /** forest within reach of a workplace, or any forest if there is none (the sawmill stands by the river) */
  private forestNear(d: { x: number; y: number }) { const f = this.s.tiles.forest, n = f.filter((p) => Math.abs(p.x - d.x) <= 12 && Math.abs(p.y - d.y) <= 12); return n.length ? n : f; }
  /** a villager changes trade for good (retraining, first forester) */
  becomes(a: Agent, to: Job) { this.retrain(a, to, a.info.job); }
  private retrain(a: Agent, to: Job, from: Job) {
    const s = this.s;
    s.setJob(a, to);
    const hat = s.makeLook(to, a.info.sex).hat;
    if (hat) a.info.look.hat = hat; else delete a.info.look.hat;
    s.outbox.push({ type: "agentAdded", agent: a.info });
    this.retrained[a.info.id] = this.day();
    if (a.life) a.life.skill = clamp((a.life.skill ?? 0.3) * 0.6);
    this.cnt("retrained"); this.cnt(`retrain:${from}>${to}`);
    s.remember(a, T.retrainRemember(jobLabel(to, a.info.sex), jobLabel(from, a.info.sex)));
    s.story("umschulung", 12, "misc", T.retrainStory(a.info.name, jobLabel(from, a.info.sex), jobLabel(to, a.info.sex), a.info.sex), [a.info.id], 0);
  }

  // ------------------------------------------------------------ workshops (village council)
  private dr() { return this.s.drama as unknown as { extMotions?: Record<string, unknown>; motion?: (q: unknown) => void; hasMotion?: (e: string, k?: string) => boolean }; }
  private register() {
    const dr = this.dr();
    if (this.registered || !dr?.extMotions) return;
    this.registered = true;
    const ec = this;
    for (const kind of Object.keys(WORKSHOPS) as WsKind[]) {
      const W = WORKSHOPS[kind];
      const costTxt = T.items(Object.entries(W.cost).map(([g, n]) => ({ n: n!, name: GOOD_LABEL[g as Good] })));
      dr.extMotions["eco_" + kind] = {
        text: () => ({ ...T.wsMotion(W.name, costTxt, W.taler),
          lage: T.wsLage(ec.pop(), T.ws[kind]!.desc, T.items(Object.keys(W.cost).map((g) => ({ n: Math.floor(ec.g[g as Good]), name: GOOD_LABEL[g as Good] }))), Math.round(ec.s.treasury)) }),
        lean: (a: Agent) => 0.1 + (a.beliefs.Neues ?? 0) * 0.25 + (a.info.job === "carpenter" || a.info.job === "smith" ? 0.15 : 0) + ((ec.want[kind === "brickworks" ? "ziegel" : kind === "limekiln" ? "kalk" : "glas"] ?? 0) > 0 ? 0.25 : 0) - a.info.temperament.anxiety * 0.1,
        apply: (_q: unknown, pass: boolean) => {
          if (!pass) { ec.rejected[kind] = ec.day(); return ""; }
          if (!ec.pending.some((p) => p.kind === kind)) ec.pending.push({ kind, since: ec.day() });
          ec.buildPending();
          return ec.byKind(kind) ? T.wsSoon(W.name) : T.wsWhenReady(W.name);
        },
      };
    }
  }
  private dailyWorkshops() {
    const s = this.s, d = this.day(), P = this.pop(), dr = this.dr();
    if (!dr?.motion) return;
    for (const kind of Object.keys(WORKSHOPS) as WsKind[]) {
      const W = WORKSHOPS[kind];
      if (this.byKind(kind) || this.pending.some((p) => p.kind === kind)) continue;
      if (W.after && !this.byKind(W.after)) continue;
      const g: Good = kind === "brickworks" ? "ziegel" : kind === "limekiln" ? "kalk" : "glas";
      const wanted = (this.want[g] ?? 0) > 0;
      if (P < W.pop * (wanted ? 0.75 : 1)) continue;
      if (d - (this.asked[kind] ?? -999) < 20 || d - (this.rejected[kind] ?? -999) < 60 || s.treasury < W.taler) continue;
      if (dr.hasMotion?.("eco_" + kind)) continue;
      dr.motion({ kind: "ext", ext: "eco_" + kind, prio: wanted ? 3 : 2 });
      this.asked[kind] = d;
      this.cnt("motion:" + kind);
      return; // one at a time
    }
  }
  private buildPending() {
    const s = this.s;
    for (const p of [...this.pending]) {
      const W = WORKSHOPS[p.kind];
      if (this.byKind(p.kind)) { this.pending.splice(this.pending.indexOf(p), 1); continue; }
      const miss = Object.entries(W.cost).filter(([g, n]) => this.g[g as Good] < n!);
      if (miss.length) {
        for (const [g, n] of miss) this.want[g as Good] = Math.max(this.want[g as Good] ?? 0, n!);
        if (this.day() - p.since > 3) s.story("ws_warten:" + p.kind, 30, "misc", T.wsWaiting(W.name, miss.map(([g]) => GOOD_LABEL[g as Good])), [], 0);
        continue;
      }
      const b = this.placeWorkshop(p.kind);
      if (!b) { this.cnt("placeFail:" + p.kind); continue; }
      for (const [g, n] of Object.entries(W.cost)) this.change(g as Good, -n!);
      s.treasury = Math.max(0, s.treasury - W.taler);
      this.pending.splice(this.pending.indexOf(p), 1);
      this.wantCache = undefined;
      s.addChron("event", T.wsBuilt(W.name, W.job, jobLabel(W.job, "m")), [], 0);
    }
  }
  /** a free spot near the river (brickworks, glassworks) or the hills (lime kiln), with a cart track — uses the transport.ts site helpers */
  private placeWorkshop(kind: WsKind): Building | undefined {
    const s = this.s, W = WORKSHOPS[kind];
    const tr = s.transport as unknown as { groundOk(x: number, y: number, f?: boolean): boolean; nearBuilding(x: number, y: number, w: number, h: number, m: number): boolean; sideDoor(x: number, y: number, w: number, h: number, t: Pt): Pt | undefined; nearestRoad(c: Pt): Pt | undefined; addBuilding(b: Building): void; carveTrack(b: Building): void; revealSites(b: Building[]): void };
    if (!tr?.addBuilding) return undefined;
    const ref = kind === "limekiln" ? s.tiles.hills : s.tiles.river;
    const cx = 26, cy = 22;
    let best: { x: number; y: number; v: number } | undefined;
    const w = 2, h = 2;
    for (let y = 2; y < Math.min(s.map.height - 3, 60); y++) for (let x = 2; x < Math.min(s.map.width - 3, 70); x++) {
      const dc = Math.hypot(x - cx, y - cy);
      if (dc < 9 || dc > 26) continue;
      let ok = true;
      for (let yy = y; yy < y + h && ok; yy++) for (let xx = x; xx < x + w; xx++) if (!tr.groundOk(xx, yy, false)) { ok = false; break; }
      if (!ok || tr.nearBuilding(x, y, w, h, 1)) continue;
      let dref = 99;
      for (const p of ref) { const dd = Math.abs(p.x - x) + Math.abs(p.y - y); if (dd < dref) dref = dd; if (dref <= 2) break; }
      const v = dref * 1.2 + dc * 0.35 + (dref < 2 ? 4 : 0);
      if (!best || v < best.v) best = { x, y, v };
    }
    if (!best) return undefined;
    const road = tr.nearestRoad(best) ?? { x: cx, y: cy };
    const door = tr.sideDoor(best.x, best.y, w, h, road);
    if (!door) return undefined;
    const b: Building = { id: W.id, kind, name: W.name, x: best.x, y: best.y, w, h, door };
    tr.addBuilding(b);
    tr.carveTrack(b);
    s.indexWorld();
    tr.revealSites([b]);
    s.renew();
    this.cnt("built:" + kind);
    return b;
  }
  workplaceFor(job: Job, a?: Agent): string | undefined {
    if (job === "carpenter") return this.s.forst.sawmill()?.id ?? this.byKind("woodcutter")?.id ?? a?.info.homeId;
    const k = job === "brickmaker" ? "brickworks" : job === "limeburner" ? "limekiln" : job === "glassmaker" ? "glassworks" : undefined;
    if (!k) return undefined;
    return this.byKind(k)?.id ?? this.byKind("woodcutter")?.id ?? a?.info.homeId;
  }

  // ------------------------------------------------------------ daily
  daily() {
    const s = this.s, d = this.day();
    this.sync();
    this.register();
    this.prodY = this.prodToday; this.consY = this.consToday; this.prodToday = {}; this.consToday = {};
    this.cheeseToday = {};
    if (this.doy() === 0) this.wool = {};
    this.wantCache = undefined;
    this.dailyFields();
    this.dailyRetrain();
    this.dailyWorkshops();
    this.dailyStories();
    for (const g of Object.keys(this.want) as Good[]) { this.want[g] = (this.want[g] ?? 0) * 0.85; if ((this.want[g] ?? 0) < 1) delete this.want[g]; }
    this.sellGrain();
    // sell large surpluses of building goods to traders (keeps stocks bounded)
    const cap: Partial<Record<Good, number>> = { holz: 400 + this.pop() * 2, bretter: 300 + this.pop() * 2, stein: 400, lehm: 150, sand: 120, ziegel: 600, kalk: 200, glas: 120, tuch: 120, wolle: 150, flachs: 120 };
    for (const [g, c] of Object.entries(cap)) if (this.g[g as Good] > c!) { const n = this.g[g as Good] - c!; this.change(g as Good, -n); s.treasury += n * 0.2; this.cnt("sold:" + g, n); }
    if (d % 10 === 0) { this.hist.push({ day: d, stock: this.stock() }); if (this.hist.length > 40) this.hist.shift(); }
    this.viewCache = undefined;
  }
  private dailyStories() {
    const s = this.s, P = this.pop(), doy = this.doy();
    if (P < 5) return;
    // bread shortage: the bakery is empty though people expect bread
    if (s.living().some((a) => a.info.job === "baker") && this.g.brot < P * 0.1 && this.g.mehl < 5 && this.edible() > P * 3)
      s.story("brotmangel", 30, "event", this.g.korn > 50 ? T.breadShortageFlour : T.breadShortage, [], 0);
    // tool shortage
    const users = s.living().filter((a) => s.age(a) >= 14 && s.smithy.usesTool(a));
    const broken = users.filter((a) => s.smithy.tool(a) <= 0.02).length;
    if (users.length >= 6 && broken >= Math.max(3, users.length * 0.15) && this.g.werkzeug < 1)
      s.story("werkzeugmangel", 30, "event", T.toolShortage(broken), [], 0);
    // a harvest summary when the season is over
    if (doy === 262) {
      const h = this.harvests[this.harvests.length - 1];
      if (h) {
        const per = h.korn / Math.max(1, P);
        const lastY = this.harvests[this.harvests.length - 2];
        const bad = per < 150 || (lastY && h.korn < lastY.korn * 0.7);
        const good = per > 320;
        const txt = bad ? T.harvestBad(Math.round(h.korn), Math.round(per), Math.round(h.lost))
          : good ? T.harvestGood(Math.round(h.korn), Math.round(h.gemuese))
          : T.harvestNormal(Math.round(h.korn), Math.round(h.gemuese), Math.round(h.lost));
        s.story("ernte:" + s.year(), 300, "event", txt, [], 0);
        if (bad) for (const a of s.living().filter((x) => x.info.job === "farmer")) s.setEmotion(a, "sadness", 0.5);
      }
    }
  }

  // ------------------------------------------------------------ views
  fieldCode(): string {
    this.ensurePlots();
    const s = this.s, W = s.map.width, T = s.map.terrain, d = this.day();
    let out = "";
    for (let i = 0; i < T.length; i++) {
      if (T[i] !== "field") continue;
      const p = this.plotAt.get(i);
      if (!p) { out += "b"; continue; }
      if (p.rest) { out += "w"; continue; }
      switch (p.st) {
        case 0: out += "b"; break;
        case 1: out += "p"; break;
        case 2: out += p.g < 0.15 ? "s" : p.g < 0.6 ? "g" : "h"; break;
        case 3: out += d - p.ripe > ROT_AFTER ? "f" : p.crop === "gemuese" ? "v" : "r"; break;
        default: out += "x";
      }
    }
    void W;
    return out;
  }
  view(): EconomyView {
    const s = this.s;
    if (this.viewCache && s.T - this.viewAt < 20) return this.viewCache;
    this.viewAt = s.T;
    const P = Math.max(1, this.pop());
    const { want, have } = this.demandTable();
    const short: string[] = [];
    const reserve = s.food / (P * 1.8);
    if (reserve < 30) short.push(T.shortFood(Math.round(reserve)));
    if (this.g.brot < P * 0.2 && s.living().some((a) => a.info.job === "baker")) short.push(T.shortBread);
    if (this.g.werkzeug < 1 && s.smithy.view().orders > 0) short.push(T.shortTools(s.smithy.view().orders));
    for (const [g, n] of Object.entries(this.want)) if ((n ?? 0) >= 1 && this.g[g as Good] < (n ?? 0)) short.push(T.shortWanted(GOOD_LABEL[g as Good], Math.round(n!)));
    for (const j of MARKET) { const w = want[j] ?? 0, h = have[j] ?? 0; if (w - h >= 1 && j !== "farmer") short.push(T.shortJob(jobLabel(j, "m"))); }
    const sum: Record<string, number> = {};
    for (const c of this.fieldCode()) sum[c] = (sum[c] ?? 0) + 1;
    const r1 = (o: Partial<Record<Good, number>>) => Object.fromEntries(Object.entries(o).filter(([, v]) => (v ?? 0) >= 0.5).map(([k, v]) => [k, Math.round(v!)]));
    const h = this.harvests[this.harvests.length - 1];
    this.viewCache = {
      stock: this.stock(),
      prod: r1(this.prodY), cons: r1(this.consY),
      short: short.slice(0, 8),
      fields: this.fieldCode(),
      fieldSum: sum,
      jobs: MARKET.filter((j) => (want[j] ?? 0) > 0 || (have[j] ?? 0) > 0).map((j) => ({ job: j, have: have[j] ?? 0, want: want[j] ?? 0 })),
      foodPerHead: Math.round(s.food / P),
      reserveDays: Math.round(reserve),
      ...(h ? { harvest: { year: h.year, korn: Math.round(h.korn), gemuese: Math.round(h.gemuese), lost: Math.round(h.lost) } } : {}),
      workshops: (Object.keys(WORKSHOPS) as WsKind[]).map((k) => ({ kind: k, name: WORKSHOPS[k].name, state: this.byKind(k) ? T.wsStateBuilt : this.pending.some((p) => p.kind === k) ? T.wsStateDecided : "–" })),
      weather: this.weather,
    };
    return this.viewCache;
  }

  debug(): string {
    const st = this.stock();
    const sum: Record<string, number> = {};
    for (const c of this.fieldCode()) sum[c] = (sum[c] ?? 0) + 1;
    const h = this.harvests[this.harvests.length - 1];
    return `korn ${st.korn} mehl ${st.mehl} brot ${st.brot} fl ${st.fleisch} fi ${st.fisch} gem ${st.gemuese} kae ${st.kaese} | holz ${st.holz} bret ${st.bretter} stein ${st.stein} lehm ${st.lehm} zieg ${st.ziegel} kalk ${st.kalk} glas ${st.glas} wolle ${st.wolle} tuch ${st.tuch} | kohle ${st.holzkohle} eisen ${st.eisen} wz ${st.werkzeug} naegel ${st.naegel} | fields ${JSON.stringify(sum)} | harvest ${h ? `${Math.round(h.korn)}/${Math.round(h.gemuese)} lost ${Math.round(h.lost)}` : "-"} w${this.weather} | tool ${this.s.smithy.view().avgTool} broken ${this.s.living().filter((a) => this.s.smithy.usesTool(a) && this.s.age(a) >= 14 && this.s.smithy.tool(a) <= 0.02).length}`;
  }
}
