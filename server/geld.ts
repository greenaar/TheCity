// TheCity — "Money": recurring expenses so that the treasury and wealth do not grow without end (server/geld.ts, class Geld, sim.geld).
//
//  1. Upkeep: every finished council work (major projects from entwicklung.ts, old council works from drama.ts, endowments) costs
//     one twelfth of its yearly upkeep every month (share of the build value, GELD.unterhalt). If the money is missing, the work
//     decays (condition 0..1): its effect fades (entw.recalc asks eff()), storms cause damage, the council votes on repairs.
//  2. Liege lord: a count from outside demands the Martinmas rent every year (by head count, treasury, wealth; more as a town). The council
//     pays, haggles for a remission or a delay – or refuses. Then: penalty rent, billeting of men-at-arms (who eat along), seizure.
//     Whoever pays on time earns favour and sometimes privileges (levers for entw.recalc).
//  3. Festivals & endowments: when the treasury is full, the council proposes festivals (fair, kermis, harvest festival, archers' festival,
//     lantern market), the richer, the grander. Endowments (church window, bell, monument, well statue, town hall clock, poor fund) stay
//     and can be seen in 3D.
//  4. Consumer goods: merchant caravans (and the village grocer) sell salt, spices, honey, smoking herb, wine, herbal tea,
//     candles & lamp oil, soap, ribbons and jewellery. Households keep stocks that are used up; habits create
//     cravings. The money leaves the village with the merchants.
// Without AI, rules decide; with AI the module asks Jeff (askNoul) about a few jewellery purchases a day.
// Hooks in shared files are marked [Money].
import { DAYS_PER_YEAR, MINUTES_PER_DAY, type Building, type ChronicleEntry, type GeldView, type GodEvent, type Job } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import { clamp, r2 } from "./rng.ts";
import { PROJECT, type Lever } from "./wissensbaum.ts";
import { STRANGER_SURNAMES } from "./speech.ts";
import { persona } from "./ai/persona.ts";
import { T } from "./text/geld.ts";
import { T as ST } from "./text/sim.ts";

export const GELD_GODS: GodEvent[] = ["geld_zins", "geld_erlass", "geld_fest", "geld_schaden", "geld_reparatur", "geld_ausbau"];

// ====================================================================== tuning knobs
export const GELD = {
  /** yearly upkeep as a share of the build value (coins + material + wages) */
  unterhalt: {
    schulhaus: 0.05, kornhaus: 0.03, gerberei: 0.03, saegewerk: 0.03, wassersaege: 0.04, gattersaege: 0.04, forsthaus: 0.03, baumschule: 0.04, wassermuehle: 0.05, kirche2: 0.02, kirche3: 0.02, schotterwege: 0.02, steinwege: 0.03, badehaus: 0.07, laternen: 0.12,
    wasserleitung: 0.04, steinbruecke: 0.02, buecherei: 0.04, spital: 0.08, rathaus: 0.04, marktplatz: 0.03, stadtmauer: 0.03,
    anleger: 0.05, faehre: 0.06, kahn: 0.06, obstgarten: 0.04, toepferei: 0.03, kloster: 0.01, // [River] [Craft] [Monastery]
    latrinen: 0.05, waschhaus: 0.03, abfluss: 0.03, brauhaus: 0.03, wirtskueche: 0.02, // [Water] [Table]
    hafen: 0.05, leuchtturm: 0.03, tiefschacht: 0.05, pumpwerk: 0.05, gildenbank: 0.02, druckerei: 0.03, dom: 0.05, hochschule: 0.04, kraeutergarten: 0.01, erfinderhaus: 0.03, kanal: 0.03, schleuse: 0.03, fischteich: 0.01, muehlteich: 0.01, kelterei: 0.03, weinberg: 0.03, posthaus: 0.04, museum: 0.03, therme: 0.04, musikpavillon: 0.01, faerberei: 0.03, glashaus: 0.04, berghuette: 0.03, kaffeehaus: 0.03, akademie: 0.05, wetterwarte: 0.02, kutschstation: 0.05, alchemie: 0.03, malstube: 0.02, maschinenhaus: 0.06, spritzenhaus: 0.02, taubenhaus: 0.01, bahnhof: 0.07, gaswerk: 0.05, theater: 0.05, kassenhaus: 0.02, telegrafenamt: 0.04, fotoatelier: 0.03, sportplatz: 0.01, hotel: 0.07, imkerei: 0.01, zoo: 0.05, dynamo: 0.05, kaeserei: 0.01, seifensiederei: 0.01, saline: 0.03, papiermuehle: 0.03, glockengiesserei: 0.03, spielzeug: 0.01, fernsprechamt: 0.04, kino: 0.04, remise: 0.06, kleingarten: 0.005, barbierstube: 0.01, sendehaus: 0.05, garage: 0.05, tischlerei: 0.01, badestelle: 0.01, eiskeller: 0.02, zahnstube: 0.02, flugfeld: 0.06, konditorei: 0.02, stadtpark: 0.03, riesenrad: 0.07, seilbahn: 0.06, backofen: 0.005, uhrturm: 0.02, palmenhaus: 0.05, redaktion: 0.03, dampfersteg: 0.07, tierarztpraxis: 0.02, detektei: 0.02, skihuette: 0.03, aquaedukt: 0.05, karawanserei: 0.04, teehaus: 0.02, botanik: 0.03, express: 0.07, windmuehle: 0.03, korbmacherei: 0.01, altbauhof: 0.02, vermessung: 0.02, hangbuehne: 0.02, baggerhalle: 0.06, rohrpost: 0.06, schokofabrik: 0.05, fundbuero: 0.02, wasserturm: 0.05, springbrunnen: 0.03, irrgarten: 0.03, kinderstube: 0.03, signalturm: 0.03, kaufhaus: 0.07, sternwarte: 0.03, // [Harbour] [Deep mine] [Lending] [Printing]
    brunnen: 0.03, kornspeicher: 0.03, bruecke: 0.04, palisade: 0.06, felder: 0.02,
  } as Record<string, number>,
  unterhaltStiftung: 0.015,
  unterhaltMult: 1,
  /** decay per month without upkeep; recovery per paid month */
  verfallMonat: 0.07, pflegeMonat: 0.01,
  /** damage: chance per work and month, per day during a storm */
  schadenMonat: 0.012, schadenSturm: 0.02,
  /** repairs: from this condition on, cost = build value × factor × (1 − condition); small repairs need no vote */
  repAb: 0.7, repFaktor: 0.4, repKlein: 60,
  /** upgrades (Ausbaustufen) of structures: level 1..max; each level strengthens the effect by `ausbauBonus`
   *  (project modifiers get a higher exponent, bridges & fields are scaled accordingly). The council votes to
   *  extend a well-kept structure once it has stood for `ausbauAlter` days; cost = build value × factor × 1.25^lvl. */
  ausbauMax: 3, ausbauBonus: 0.25, ausbauFaktor: 0.55, ausbauAlter: 180, ausbauAbstand: 45, ausbauCond: 0.6,
  /** [Building time] an upgrade takes a day per so many coins of its cost, within these limits */
  ausbauTaler: 14, ausbauTage: [8, 90] as [number, number],
  /** liege lord: rent = (base + head × inhabitants + treasury × share + wealth × share) × town × favour */
  zinsTag: 282, zinsFrist: 12, zinsGrund: 120, zinsKopf: 5, zinsKasse: 0.08, zinsVermoegen: 0.02, zinsStadt: 1.5, gunstErholung: 0.3,
  /** penalty rent after a refusal, interest on a delay, men-at-arms per 40 inhabitants */
  strafe: 1.5, aufschub: 1.08, aufschubTage: 60, knechtJe: 40, knechtTage: [25, 40] as [number, number],
  /** levy (special tax for the count's war): chance per year, surcharge */
  bedeChance: 0.12, bedeAufschlag: 0.4,
  /** reserve of the treasury: base + per inhabitant. Festivals from 1.3 ×, endowments from 2.2 × the reserve */
  ruecklageGrund: 1200, ruecklageKopf: 12, festAb: 1.3, stiftungAb: 2.2,
  festAbstand: 35, festProJahr: 4, festPrachtMax: 4, stiftungAbstand: 150,
  /** share of the festival cost that stays in the village (innkeeper, bakers, musicians from the village) */
  festLokal: 0.4,
  /** consumer goods: target stock (days), restock below (days), budget per purchase (share of the purse), grocer markup */
  vorratZiel: 45, vorratNach: 14,
  /** quality of the goods bought: base + purse / coins, at most max (price × quality) */
  qualGrund: 0.6, qualTaler: 250, qualMax: 3, budget: 0.07, budgetEitel: 0.08, kraemerAufschlag: 1.35, kraemerTage: 4,
  /** limits of the mood from goods */
  moodMax: 0.08, moodMin: -0.06,
  /** AI: at most this many Jeff questions about purchases per day */
  jeffKaufTag: 2,
};

/** consumer goods */
interface KDef { id: string; name: string; unit: string; price: number; per: "kopf" | "erw" | "haus" | "stueck"; rate: number; mood: number; health: number; habit: number; status: number; wear?: number; minCoins?: number }
const KONSUM_RAW: Omit<KDef, "name" | "unit">[] = [
  { id: "salz", price: 0.5, per: "kopf", rate: 0.025, mood: 0.008, health: 0.985, habit: 0.15, status: 0 },
  { id: "gewuerze", price: 4, per: "kopf", rate: 0.006, mood: 0.02, health: 1, habit: 0.35, status: 0.002 },
  { id: "honig", price: 1.4, per: "kopf", rate: 0.012, mood: 0.016, health: 1, habit: 0.4, status: 0 },
  { id: "rauchkraut", price: 1.2, per: "erw", rate: 0.025, mood: 0.018, health: 1.03, habit: 1, status: 0 },
  { id: "wein", price: 0.9, per: "erw", rate: 0.035, mood: 0.022, health: 1.01, habit: 0.55, status: 0.001 },
  { id: "tee", price: 0.7, per: "kopf", rate: 0.015, mood: 0.006, health: 0.975, habit: 0.15, status: 0 },
  { id: "kerzen", price: 0.45, per: "haus", rate: 0.12, mood: 0.016, health: 1, habit: 0.25, status: 0 },
  { id: "seife", price: 1, per: "kopf", rate: 0.008, mood: 0.006, health: 0.975, habit: 0.2, status: 0.003 },
  { id: "baender", price: 9, per: "stueck", rate: 0, mood: 0.015, health: 1, habit: 0, status: 0.03, wear: 0.004, minCoins: 40 },
  { id: "schmuck", price: 70, per: "stueck", rate: 0, mood: 0.025, health: 1, habit: 0, status: 0.08, wear: 0.0007, minCoins: 220 },
];
export const KONSUM: KDef[] = KONSUM_RAW.map((k) => ({ ...k, ...T.goods[k.id]! }));
const K = new Map(KONSUM.map((k) => [k.id, k]));
const VERBRAUCH = KONSUM.filter((k) => k.per !== "stueck");

/** festivals the council can pay for */
interface FDef { id: string; name: string; base: number; kopf: number; seasons: string[]; joy: number; food: number; text: string[]; acc: string; yes: string }
const FESTE: FDef[] = ([
  { id: "jahrmarkt", base: 350, kopf: 2.5, seasons: ["spring", "summer", "autumn"], joy: 0.2, food: 0.8 },
  { id: "kirmes", base: 250, kopf: 1.5, seasons: ["summer", "autumn"], joy: 0.18, food: 0.9 },
  { id: "erntefest", base: 300, kopf: 2, seasons: ["autumn"], joy: 0.22, food: 1.6 },
  { id: "schuetzenfest", base: 250, kopf: 1.5, seasons: ["spring", "summer"], joy: 0.16, food: 0.8 },
  { id: "lichtermarkt", base: 200, kopf: 1.5, seasons: ["winter"], joy: 0.16, food: 0.6 },
] as const).map((f) => ({ ...f, seasons: [...f.seasons], ...T.fest[f.id]! }));
const FEST = new Map(FESTE.map((f) => [f.id, f]));

/** endowments */
interface SDef { id: string; name: string; the: string; cost: number; needs?: string; mood: number; faith?: number; mods?: Partial<Record<Lever, number>>; benefit: string; acc: string }
const STIFTUNGEN: SDef[] = ([
  { id: "kirchenfenster", cost: 1200, needs: "church", mood: 0.006, faith: 0.08 },
  { id: "glocke", cost: 1000, needs: "church", mood: 0.004, faith: 0.05 },
  { id: "denkmal", cost: 1500, mood: 0.006 },
  { id: "brunnenfigur", cost: 800, mood: 0.005 },
  { id: "ratsuhr", cost: 1400, needs: "rathaus", mood: 0.003, mods: { fleiss: 1.02 } },
  { id: "armenstiftung", cost: 1500, mood: 0.004 },
] as { id: string; cost: number; needs?: string; mood: number; faith?: number; mods?: Partial<Record<Lever, number>> }[]).map((x) => ({ ...x, ...T.stift[x.id]! }));
const STIFT = new Map(STIFTUNGEN.map((x) => [x.id, x]));

/** privileges the count grants for punctual payment */
const PRIVILEGIEN: { id: string; name: string; mods: Partial<Record<Lever, number>>; text: string }[] = ([
  { id: "marktprivileg", mods: { karawane: 1.15, handel: 1.05 } },
  { id: "holzrecht", mods: { holz: 1.1 } },
  { id: "jagdrecht", mods: { jagd: 1.2 } },
  { id: "zinsnachlass", mods: {} },
  { id: "freizuegigkeit", mods: { zuzug: 1.1 } },
] as { id: string; mods: Partial<Record<Lever, number>> }[]).map((x) => ({ ...x, ...T.priv[x.id]! }));
const LORD_TITLES = T.lordTitles;
const LORD_SEATS = T.lordSeats;

const BAU_PRICE: Record<string, number> = { bretter: 1.3, stein: 1.2, naegel: 0.1, eisen: 4, glas: 6, ziegel: 0.9, kalk: 1.1, tuch: 5, werkzeug: 8 };
const DRAMA_BAU: Record<string, { name: string; cost: number }> = { brunnen: { name: T.dramaBau.brunnen!, cost: 250 }, kornspeicher: { name: T.dramaBau.kornspeicher!, cost: 400 }, bruecke: { name: T.dramaBau.bruecke!, cost: 300 }, palisade: { name: T.dramaBau.palisade!, cost: 300 } };
const LOCAL_JOBS: Job[] = ["carpenter", "brickmaker", "limeburner", "woodcutter", "smith"];

interface Anlage { cond: number; unpaid: number; since: number; asked?: number; rejected?: number; warned?: number; lvl?: number; uAsked?: number; uRejected?: number; /** [Building time] an upgrade in progress */ bau?: { from: number; days: number; cost: number } }
interface Due { amount: number; base: number; deadline: number; stage: 0 | 1 | 2 | 3; reason: string; demanded: number; haggled?: boolean; refused?: boolean }
interface Lord {
  name: string; title: string; seat: string; favour: number; streak: number; refusals: number; privileges: string[];
  nextDemand: number; due?: Due; soldiers?: { n: number; since: number; until: number; hosts: string[] }; envoy?: { id: string; until: number };
  history: { y: number; amount: number; paid: number; how: string }[]; mistrustUntil: number; lastPriv: number;
}
interface FestPlan { kind: string; cost: number; at: number; pracht: number; by?: string }
interface LogE { day: number; sec: "wirtschaft" | "rat" | "bauten" | "volk"; text: string; tag: "neu" | "plus" | "minus" | "info" | "weg"; prio?: number }

export interface GeldSave {
  v: 1; anlagen: Record<string, Anlage>; lord: Lord; feste: { kind: string; day: number; cost: number; pracht: number }[]; plan?: FestPlan;
  festUntil: number; festMood: number; stiftungen: Record<string, number>; armenFonds: number; lastFestAsk: number; lastStiftAsk: number;
  haus: Record<string, Record<string, number>>; habit: Record<string, Record<string, number>>; owned: Record<string, Record<string, number>>;
  kraemer?: { id: string; stock: Record<string, number>; cost: Record<string, number> }; preis: Record<string, number>;
  years: Record<string, Record<string, number>>; stats: Record<string, number>; log: LogE[]; snap?: Record<string, number>;
}

const hash01 = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return ((h >>> 0) % 10007) / 10007; };

export class Geld {
  anlagen: Record<string, Anlage> = {};
  lord!: Lord;
  feste: GeldSave["feste"] = [];
  plan?: FestPlan;
  festUntil = -1;
  festMood = 0;
  stiftungen: Record<string, number> = {};
  armenFonds = 0;
  lastFestAsk = -99;
  lastStiftAsk = -999;
  haus: Record<string, Record<string, number>> = {};
  habit: Record<string, Record<string, number>> = {};
  owned: Record<string, Record<string, number>> = {};
  kraemer?: { id: string; stock: Record<string, number>; cost: Record<string, number> };
  preis: Record<string, number> = {};
  years: Record<string, Record<string, number>> = {};
  stats: Record<string, number> = {};
  log: LogE[] = [];
  private snap?: Record<string, number>;
  /** switch for comparison runs */
  enabled = true;
  private registered = false;
  private moodCache = new Map<string, number>();
  private healthCache = new Map<string, number>();
  private globalMood = 0;
  private viewCache?: GeldView; private viewAt = -1;
  private jeffToday = 0;
  private likeCache = new Map<string, number>();

  constructor(private s: Sim) { this.lord = this.newLord(); }

  // ================================================================== helpers
  private get r() { return this.s.rng; }
  private day() { return this.s.dayAbs(); }
  private doy() { return this.day() % DAYS_PER_YEAR; }
  private cnt(k: string, n = 1) { this.stats[k] = (this.stats[k] ?? 0) + n; }
  private ycnt(k: string, n = 1) { const y = String(this.s.year()); const o = (this.years[y] ??= {}); o[k] = (o[k] ?? 0) + n; this.cnt(k, n); }
  /** money paid out of the treasury by this module (ledger) */
  private spend(k: string, n: number) { n = Math.max(0, Math.min(n, this.s.treasury)); this.s.treasury -= n; this.ycnt("aus_" + k, n); this.myNet -= n; return n; }
  private income(k: string, n: number) { this.s.treasury += n; this.ycnt("ein_" + k, n); this.myNet += n; }
  private myNet = 0;
  private name(a: Agent) { return a.info.name; }
  private ag(id?: string) { const a = id ? this.s.agents.get(id) : undefined; return a?.alive ? a : undefined; }
  private dr() { return this.s.drama; }
  private entw() { return this.s.entw; }
  isGuest(a: Agent) { return this.lord.envoy?.id === a.info.id; }
  private visitor(a: Agent) { return this.isGuest(a) || !!this.entw()?.isVisitor(a); }
  private adults(min = 18) { return this.s.living().filter((a) => this.s.age(a) >= min && a.info.job !== "child" && !this.visitor(a)); }
  private pop() { return this.s.living().filter((a) => !this.visitor(a)).length; }
  private wealth() { return this.s.living().filter((a) => !this.visitor(a)).reduce((n, a) => n + a.coins, 0); }
  private byKind(k: string) { return this.s.buildings.find((b) => b.kind === k); }
  private addLog(sec: LogE["sec"], text: string, tag: LogE["tag"] = "info", prio = 2) { this.log.push({ day: this.day(), sec, text, tag, prio }); if (this.log.length > 160) this.log.shift(); this.viewCache = undefined; }
  private chron(kind: ChronicleEntry["kind"], text: string, ids: string[], all = false) {
    this.s.addChron(kind, text, ids, 6);
    if (all) { const e = this.s.chronicle[this.s.chronicle.length - 1]; if (e) for (const a of this.s.living()) this.s.learn(a, e.id); }
    this.viewCache = undefined;
  }
  private lordName() { return T.lordName(this.lord); }
  private stadt() { return !!this.entw()?.stadt; }
  /** reserve the treasury should keep: base + per head + half of what the next possible council projects cost */
  ruecklage() { const pos = this.entw()?.view()?.possible ?? []; return GELD.ruecklageGrund + GELD.ruecklageKopf * this.pop() + Math.min(3000, pos.reduce((n, p) => n + p.taler, 0) * 0.5); }
  private newLord(): Lord {
    const r = this.s.rng as Sim["rng"] | undefined; // undefined while the Sim constructor runs: randomised at the first daily()
    const title = r ? r.pick(LORD_TITLES) : LORD_TITLES[0]!, seat = r ? r.pick(LORD_SEATS) : LORD_SEATS[0]!;
    return { name: r ? T.lordName({ title, seat }) : "", title, seat, favour: 0.1, streak: 0, refusals: 0, privileges: [], nextDemand: -1, history: [], mistrustUntil: -1, lastPriv: -999 };
  }

  // ================================================================== hooks for other modules
  /** effect factor of a council work (1 = full; decayed works help less) — used by entw.recalc and drama */
  eff(id: string): number {
    if (!this.enabled) return 1;
    const a = this.anlagen[id];
    if (!a) return 1;
    return a.cond >= 0.7 ? 1 : clamp((a.cond - 0.1) / 0.6, 0, 1);
  }
  cond(id: string): number { return this.anlagen[id]?.cond ?? 1; }
  /** upgrade level (Stufe) of a structure: 1..ausbauMax; one per council vote, raised slowly over the years */
  lvlOf(id: string): number { return Math.max(1, Math.min(GELD.ausbauMax, Math.round(this.anlagen[id]?.lvl ?? 1))); }
  /** structure level factor for effects: 1 at level 1, +ausbauBonus per upgrade (a better built & kept structure serves better) */
  lvlFactor(id: string): number { return this.enabled ? 1 + GELD.ausbauBonus * (this.lvlOf(id) - 1) : 1; }
  /** a structure is restored by heaven's will (god event): condition back to 1; true if it exists */
  restoreWork(id: string): boolean {
    const an = this.anlagen[id]; if (!an) return false;
    an.cond = 1; an.unpaid = 0; an.warned = 1; this.viewCache = undefined; return true;
  }
  /** nature hits an existing structure (flood, storm…): the condition drops by a random blow */
  natureHit(id: string, why: string, lo = 0.2, hi = 0.45) {
    if (!this.enabled) return;
    const an = this.anlagen[id]; if (!an) return;
    const w = this.works().find((x) => x.id === id);
    this.damage(id, w?.name ?? id, why, this.r.range(lo, hi));
  }
  /** extra levers from privileges and endowments (entw.recalc) */
  leverMods(): Partial<Record<Lever, number>>[] {
    if (!this.enabled) return [];
    const out: Partial<Record<Lever, number>>[] = [];
    for (const id of this.lord.privileges) { const p = PRIVILEGIEN.find((x) => x.id === id); if (p) out.push(p.mods); }
    for (const id of Object.keys(this.stiftungen)) { const st = STIFT.get(id); if (st?.mods) out.push(st.mods); }
    return out;
  }
  /** mood offset for one villager (festivals, endowments, goods, cravings, billeted soldiers) — sim.updateNeeds */
  mood(a: Agent): number { if (!this.enabled) return 0; return this.globalMood + (this.moodCache.get(a.info.id) ?? 0); }
  /** death-hazard multiplier (salt, soap, tea help; smoke and wine hurt a little) */
  healthMult(a: Agent): number { if (!this.enabled) return 1; return this.healthCache.get(a.info.id) ?? 1; }
  /** drama.taxCollector: the Schicksal's tax collector is the lord's envoy now */
  godTax(): boolean { if (!this.enabled) return false; if (!this.lord.due) this.demand(true); return true; }

  // ================================================================== daily
  daily() {
    if (!this.enabled) return;
    this.register();
    const d = this.day();
    this.jeffToday = 0;
    this.likeCache.clear();
    if (!this.lord.name) { const L = this.newLord(); this.lord.title = L.title; this.lord.seat = L.seat; this.lord.name = L.name; }
    if (this.lord.nextDemand < 0) this.lord.nextDemand = this.nextDemandDay(d);
    this.syncAnlagen();
    this.tickBau(); // [Building time]
    this.dailyUnterhalt(d);
    this.dailyLord(d);
    this.dailyFeste(d);
    this.dailyStiftungen(d);
    this.dailyKonsum(d);
    this.ledger();
    this.viewCache = undefined;
  }
  private nextDemandDay(d: number) { const y = Math.floor(d / DAYS_PER_YEAR); let n = y * DAYS_PER_YEAR + GELD.zinsTag; if (n <= d + 20) n += DAYS_PER_YEAR; return n; }

  // ---------------------------------------------------------------- ledger (income / expenses of the treasury)
  private counters(): Record<string, number> {
    const s = this.s, dr = this.dr()?.stats ?? {}, en = this.entw()?.stats ?? {}, ec = (s.economy as unknown as { stats?: Record<string, number> })?.stats ?? {};
    let sold = 0; for (const [k, v] of Object.entries(ec)) if (k.startsWith("sold:")) sold += v;
    const life = (s.life as unknown as { counters?: Record<string, number> }).counters ?? {};
    const land = (s.land as unknown as { stats?: Record<string, number> }).stats ?? {};
    return {
      abgabe: dr["tax_in"] ?? 0, armen: dr["relief_out"] ?? 0, zoll: en["zoll"] ?? 0, ueberschuss: sold * 0.2, spenden: life["spenden"] ?? 0,
      bau: (en["bau_lohn"] ?? 0) + (en["bau_zukauf"] ?? 0) + (en["projekt_taler"] ?? 0) + (en["rat_kauf"] ?? 0), aemter: en["amt_lohn"] ?? 0, korn: land["grainTaler"] ?? 0,
      T: s.treasury,
    };
  }
  private ledger() {
    const c = this.counters(), p = this.snap;
    this.snap = c;
    const my = this.myNet; this.myNet = 0;
    if (!p) return;
    const dIn = { abgabe: c.abgabe! - p.abgabe!, zoll: c.zoll! - p.zoll!, ueberschuss: c.ueberschuss! - p.ueberschuss!, spenden: c.spenden! - p.spenden! };
    const dOut = { bau: c.bau! - p.bau!, aemter: c.aemter! - p.aemter!, korn: c.korn! - p.korn!, armen: c.armen! - p.armen! };
    let known = my;
    for (const [k, v] of Object.entries(dIn)) if (v > 0) { this.ycnt("ein_" + k, v); known += v; }
    for (const [k, v] of Object.entries(dOut)) if (v > 0) { this.ycnt("aus_" + k, v); known -= v; }
    const rest = (c.T! - p.T!) - known;
    if (rest > 0.5) this.ycnt("ein_rest", rest); else if (rest < -0.5) this.ycnt("aus_rest", -rest);
  }

  // ================================================================== 1. Upkeep
  /** all works the council has to keep up */
  private works(): { id: string; name: string; wert: number; rate: number }[] {
    const out: { id: string; name: string; wert: number; rate: number }[] = [];
    const e = this.entw();
    // [Fields] the fields of the village are a structure too: kept up, worn by nature, upgradable
    const fields = this.s.tiles?.fields.length ?? 0;
    if (fields > 0) out.push({ id: "felder", name: T.fieldsWork, wert: this.fieldsWert(), rate: GELD.unterhalt.felder ?? 0.02 });
    for (const [id, n] of Object.entries(e?.built ?? {})) {
      if (!n || id === "felder") continue;
      const p = PROJECT.get(id); if (!p) continue;
      const wert = p.taler + Object.entries(p.mat).reduce((x, [g, m]) => x + m * (BAU_PRICE[g] ?? 1.2), 0) + p.work * 0.025;
      out.push({ id, name: p.name, wert, rate: GELD.unterhalt[id] ?? 0.04 });
    }
    for (const id of this.dr()?.rules.built ?? []) { const p = DRAMA_BAU[id]; if (p && !out.some((x) => x.id === id)) out.push({ id, name: p.name, wert: p.cost * 1.5, rate: GELD.unterhalt[id] ?? 0.04 }); }
    for (const id of Object.keys(this.stiftungen)) { const st = STIFT.get(id); if (st && id !== "armenstiftung") out.push({ id, name: st.name, wert: st.cost, rate: GELD.unterhaltStiftung }); }
    return out;
  }
  private syncAnlagen() { for (const w of this.works()) { const a = (this.anlagen[w.id] ??= { cond: 1, unpaid: 0, since: this.day() }); a.lvl ??= 1; } }
  /** worth of the fields as a structure (scales with the number of field tiles) */
  private fieldsWert() { return 250 + 4 * Math.min(800, this.s.tiles?.fields.length ?? 0); }
  /** yearly upkeep of one work (grows a little with the town) */
  private upkeep(w: { wert: number; rate: number }) { return w.wert * w.rate * GELD.unterhaltMult * (0.7 + 0.3 * Math.min(2, this.pop() / 200)); }
  upkeepYear(): number { return this.works().reduce((n, w) => n + this.upkeep(w), 0); }
  private dailyUnterhalt(d: number) {
    const s = this.s, r = this.r, works = this.works();
    const storm = s.stormUntil > s.T;
    for (const w of works) {
      const an = this.anlagen[w.id]!;
      // storms, frost, floods — fields and bridges lie out in the open and suffer more from storms
      const exposed = w.id === "felder" || w.id === "bruecke" || w.id === "steinbruecke";
      if (s.reife.open("storm") && ((storm && r.chance(GELD.schadenSturm * (exposed ? 2.5 : 1))) || (d % 30 === 20 && r.chance(GELD.schadenMonat)))) this.damage(w.id, w.name, storm ? "sturm" : undefined);
      if (an.cond < 0.5 && (an.warned ?? 1) >= 0.5) { an.warned = an.cond; this.chron("misc", T.decaySigns(this.theName(w.id, w.name), this.decayText(w.id)), [], false); this.addLog("bauten", T.decayLog(w.name, Math.round(an.cond * 100)), "minus", 3); }
      else if (an.cond < 0.2 && (an.warned ?? 1) >= 0.2) { an.warned = an.cond; this.chron("event", T.decayed(this.theName(w.id, w.name), this.decayText(w.id)), [], true); this.addLog("bauten", T.decayedLog(w.name), "minus", 4); for (const a of r.shuffle(this.adults()).slice(0, 10)) s.setEmotion(a, "anger", 0.3); }
      if (an.cond >= 0.7) an.warned = 1;
    }
    // monthly instalment of the upkeep
    if (d % 30 === 12 && works.length) {
      let paid = 0, missed: string[] = [];
      for (const w of works) {
        const an = this.anlagen[w.id]!, due = this.upkeep(w) / 12;
        if (s.treasury >= due) { paid += this.spend("unterhalt", due); an.unpaid = 0; an.cond = Math.min(1, an.cond + GELD.pflegeMonat); this.localShare(due * 0.3); }
        else { an.unpaid++; an.cond = Math.max(0, an.cond - GELD.verfallMonat); missed.push(w.name); }
      }
      if (missed.length) {
        this.ycnt("unterhalt_fehlt", missed.length);
        s.story("unterhalt_fehlt", 60, "event", T.upkeepMissed(missed), [], 0);
        this.addLog("bauten", T.upkeepMissedLog(missed.length), "minus", 3);
      }
      void paid;
    }
    // repairs: small ones the council orders directly, bigger ones go to a vote
    const dr = this.dr();
    for (const w of works) {
      const an = this.anlagen[w.id]!;
      if (an.cond >= GELD.repAb) continue;
      const cost = this.repairCost(w.id);
      if (cost <= GELD.repKlein && s.treasury > cost * 3) { this.repair(w.id, false); continue; }
      if (!dr?.motion || dr.hasMotion?.("geld_reparatur") || d - (an.asked ?? -999) < 25 || d - (an.rejected ?? -999) < 60 || s.treasury < cost) continue;
      an.asked = d;
      dr.motion({ kind: "ext", ext: "geld_reparatur", arg: w.id, prio: an.cond < 0.35 ? 4 : 3 });
      break;
    }
    // upgrades (Ausbaustufen): over time a well-kept structure is extended – the council votes on it
    for (const w of works) {
      const an = this.anlagen[w.id]!;
      if (an.bau || this.lvlOf(w.id) >= GELD.ausbauMax || an.cond < GELD.ausbauCond || d - an.since < GELD.ausbauAlter) continue;
      const cost = this.ausbauCost(w.id);
      if (!dr?.motion || dr.hasMotion?.("geld_ausbau") || d - (an.uAsked ?? -999) < GELD.ausbauAbstand || d - (an.uRejected ?? -999) < 120) continue;
      if (s.treasury < cost + this.ruecklage() * 0.4) continue;
      an.uAsked = d;
      dr.motion({ kind: "ext", ext: "geld_ausbau", arg: w.id, prio: 2 });
      break;
    }
  }
  private theName(id: string, name: string) {
    if (id === "felder") return T.fieldsThe;
    const p = PROJECT.get(id); if (p) return p.the;
    const st = STIFT.get(id); if (st) return st.the;
    return T.theFallback[id] ?? name;
  }
  private decayText(id: string) { return T.decay[id] ?? T.decayDefault; }
  private damage(id: string, name: string, why?: string, hit = this.r.range(0.15, 0.35)) {
    const an = this.anlagen[id]; if (!an) return;
    an.cond = Math.max(0, an.cond - hit);
    this.ycnt("schaeden");
    const what = why === "sturm" ? T.stormCause : why === "flut" ? T.floodCause : this.r.pick(T.damageCauses);
    this.s.story(`schaden:${id}`, 20, "event", T.damage(what, this.theName(id, name), this.decayText(id)), [], 0);
    this.addLog("bauten", T.damageLog(name, Math.round(an.cond * 100)), "minus", 2);
  }
  private wert(id: string) { return this.works().find((w) => w.id === id)?.wert ?? 400; }
  repairCost(id: string) { const an = this.anlagen[id]; return Math.max(15, Math.round(this.wert(id) * GELD.repFaktor * (1 - (an?.cond ?? 1)))); }
  /** cost to extend a structure one level (grows with the level already reached) */
  ausbauCost(id: string) { return Math.max(80, Math.round(this.wert(id) * GELD.ausbauFaktor * Math.pow(1.25, this.lvlOf(id) - 1))); }
  /** raise a structure one level: pays from the treasury (unless heaven does it), restores condition, logs & tells it */
  private ausbau(id: string, free = false): string {
    const s = this.s, an = this.anlagen[id]; if (!an) return "";
    const lvl = this.lvlOf(id);
    if (lvl >= GELD.ausbauMax) return T.ausbauMaxed;
    const cost = free ? 0 : this.ausbauCost(id);
    if (!free && s.treasury < cost) return T.ausbauNoMoney;
    if (cost) { this.spend("ausbau", cost); this.localShare(cost * 0.35); }
    const nl = lvl + 1, nm = this.works().find((w) => w.id === id)?.name ?? id;
    if (!free) { // the craftsmen need time: the more is changed, the longer
      if (an.bau) return "";
      an.uAsked = this.day(); an.bau = { from: this.day(), days: this.ausbauDays(cost), cost }; this.showBau(id); this.viewCache = undefined;
      return T.ausbauBegun(this.theName(id, nm), nl, cost, an.bau.days);
    }
    this.raise(id, 0); return T.ausbauDone(this.theName(id, nm), nl, cost);
  }
  ausbauDays(cost: number) { return Math.round(Math.max(GELD.ausbauTage[0], Math.min(GELD.ausbauTage[1], cost / GELD.ausbauTaler))); }
  /** progress 0..1 of a running upgrade */
  bauOf(id: string): number | undefined { const b = this.anlagen[id]?.bau; return b && Math.max(0, Math.min(0.99, (this.day() - b.from) / b.days)); }
  private showBau(id: string) {
    const p = PROJECT.get(id), b = p?.improves ? undefined : this.s.bById.get(`bEntw_${id}`); if (!b) return;
    const v = this.bauOf(id); if (v === undefined) delete b.umbau; else b.umbau = r2(v);
    this.s.outbox.push({ type: "building", building: b });
  }
  private tickBau() {
    for (const [id, an] of Object.entries(this.anlagen)) {
      if (!an.bau) continue; const done = this.day() - an.bau.from;
      if (done < an.bau.days) { if (Math.floor(done / an.bau.days * 10) !== Math.floor((done - 1) / an.bau.days * 10)) this.showBau(id); this.viewCache = undefined; continue; }
      const cost = an.bau.cost; delete an.bau; this.raise(id, cost); this.showBau(id);
      this.s.story(`ausbau:${id}`, 25, "festival", T.ausbauStory(this.theName(id, this.works().find((w) => w.id === id)?.name ?? id), this.lvlOf(id)), [], 0);
    }
  }
  private raise(id: string, cost: number) {
    const an = this.anlagen[id]!, nl = this.lvlOf(id) + 1; delete an.bau;
    an.lvl = nl; an.cond = 1; an.unpaid = 0; an.warned = 1; an.uAsked = this.day();
    const name = this.works().find((w) => w.id === id)?.name ?? id;
    this.ycnt("ausbauten");
    this.addLog("bauten", T.ausbauLog(name, nl, cost), "plus", 3);
    this.viewCache = undefined;
  }
  private repair(id: string, voted: boolean): string {
    const s = this.s, an = this.anlagen[id]; if (!an) return "";
    const cost = this.repairCost(id);
    if (s.treasury < cost) return T.repairNoMoney;
    this.spend("reparatur", cost);
    this.localShare(cost * 0.4);
    an.cond = 1; an.unpaid = 0; an.warned = 1;
    const name = this.works().find((w) => w.id === id)?.name ?? id;
    this.addLog("bauten", T.repairLog(name, cost), "plus", voted ? 3 : 1);
    if (!voted) s.story(`rep:${id}`, 30, "misc", T.repairStory(this.theName(id, name), cost), [], 0);
    this.viewCache = undefined;
    return T.repairDone(cost);
  }
  /** part of an expense goes to local craftsmen (stays in the village) */
  private localShare(n: number) {
    const loc = this.s.living().filter((a) => LOCAL_JOBS.includes(a.info.job) && !this.visitor(a));
    if (!loc.length || n <= 0) return;
    const pick = this.r.shuffle(loc).slice(0, 3);
    for (const a of pick) a.coins += n / pick.length;
    this.ycnt("lokal", n);
  }

  // ================================================================== 2. Liege lord
  zinsFor(): { amount: number; base: number; reason: string } {
    const pop = this.pop(), tr = this.s.treasury, W = this.wealth(), L = this.lord;
    let z = GELD.zinsGrund + GELD.zinsKopf * pop + GELD.zinsKasse * Math.max(0, tr) + GELD.zinsVermoegen * W;
    if (this.stadt()) z *= GELD.zinsStadt;
    z *= 1 - 0.12 * L.favour;
    if (L.privileges.includes("zinsnachlass")) z *= 6 / 7;
    let reason: string = T.reasonBase;
    if (L.mistrustUntil > this.day()) { z *= 1.25; reason = T.reasonMistrust; }
    if (this.r.chance(GELD.bedeChance)) { z *= 1 + GELD.bedeAufschlag; reason = T.reasonLevy(this.lord); }
    const amount = Math.round(z / 5) * 5;
    return { amount, base: amount, reason };
  }
  private demand(god = false) {
    const s = this.s, L = this.lord, d = this.day();
    L.favour = r2(L.favour + (0.1 - L.favour) * GELD.gunstErholung); // grudges fade, so does goodwill
    const z = this.zinsFor();
    L.due = { amount: z.amount, base: z.base, deadline: d + GELD.zinsFrist, stage: 0, reason: z.reason, demanded: d };
    L.nextDemand = this.nextDemandDay(d + (god ? 0 : 1));
    const env = this.envoy();
    this.chron("arrival", T.demand({ envoy: env ? this.name(env) : undefined, lord: L, town: this.stadt(), reason: z.reason, amount: z.amount, days: GELD.zinsFrist, treasury: Math.round(s.treasury) }), env ? [env.info.id] : [], true);
    this.addLog("rat", T.demandLog(L, z.amount), "info", 3);
    this.ycnt("zins_gefordert", z.amount);
    this.dr()?.motion?.({ kind: "ext", ext: "geld_zins", prio: 5 });
    this.cnt("forderungen");
  }
  /** the lord's envoy: a visible guest at the tavern for a few days */
  private envoy(): Agent | undefined {
    const s = this.s, r = this.r, L = this.lord;
    const old = this.ag(L.envoy?.id);
    if (old) { L.envoy!.until = this.day() + 4; return old; }
    const tav = this.byKind("tavern");
    if (!tav) return undefined;
    const t = s.randTemperament(); t.stubbornness = clamp(t.stubbornness + 0.35, 0, 0.97); t.sociability = clamp(t.sociability - 0.1, 0.05, 0.9);
    const a = s.createAgent({ surname: r.pick(STRANGER_SURNAMES), sex: "m", age: r.int(35, 58), job: "scholar", homeId: tav.id, temperament: t });
    a.coins = r.int(20, 60);
    a.info.look.shirt = "#5a2a2a";
    a.beliefs.Obrigkeit = 0.9; a.core = { ...a.beliefs };
    a.inside = undefined;
    const edge = r.chance(0.5) ? s.tiles.eastEdge : s.tiles.westEdge;
    a.x = edge.x + 0.5; a.y = edge.y + 0.5;
    s.outbox.push({ type: "agentAdded", agent: a.info });
    const dest = this.byKind("rathaus") ?? this.byKind("market") ?? tav;
    s.assign(a, { kind: "arrive", activity: "walking", duration: r.range(40, 80), intentWalk: T.envoyWalk(L), intentDo: T.envoyDo, dest: dest.door });
    L.envoy = { id: a.info.id, until: this.day() + 5 };
    return a;
  }
  private envoyLeaves() {
    const s = this.s, L = this.lord, a = this.ag(L.envoy?.id);
    L.envoy = undefined;
    if (!a) return;
    if (a.convId !== undefined) s.endConv(a.convId);
    a.alive = false; a.deathAbs = s.T; a.cause = ST.cause.movedOn; a.task = undefined; a.say = undefined;
    const home = s.bById.get(a.info.homeId);
    if (home) home.residents = (home.residents ?? []).filter((id) => id !== a.info.id);
    s.outbox.push({ type: "agentDied", id: a.info.id, cause: ST.cause.movedOn });
  }
  private dailyLord(d: number) {
    const s = this.s, L = this.lord, r = this.r;
    if (L.envoy && (d >= L.envoy.until || !this.ag(L.envoy.id))) this.envoyLeaves();
    if (!L.due && d >= L.nextDemand) { this.demand(); return; }
    const due = L.due;
    if (due) {
      // deadline: a delay ran out or the council never decided
      if (d >= due.deadline && !this.dr()?.hasMotion?.("geld_zins") && !this.dr()?.hasMotion?.("geld_zins2")) {
        if (due.stage === 0 && !due.refused && s.treasury >= due.amount + 50) this.pay("puenktlich"); // nobody objected in time
        else if (due.stage === 1 && s.treasury >= due.amount + 50) this.pay("aufschub");
        else if (due.stage <= 1) this.escalate(due.stage === 0 ? "frist" : "aufschub");
        else this.confiscate();
      }
    }
    // billeted soldiers eat and annoy their hosts
    const so = L.soldiers;
    if (so) {
      s.food = Math.max(0, s.food - so.n * 1.6);
      this.ycnt("knechte_rationen", so.n * 1.6);
      if (r.chance(0.05)) {
        const host = this.ag(r.pick(so.hosts));
        if (host) { s.setEmotion(host, "anger", 0.6); s.story(`knechte:${host.info.id}`, 10, "conflict", r.pick(T.soldierStories)(L, this.name(host)), [host.info.id]); if (r.chance(0.5)) host.coins = Math.max(0, host.coins - r.range(2, 8)); }
      }
      if (d >= so.until) { if (L.due) this.confiscate(); else L.soldiers = undefined; }
    }
  }
  private zinsLean(a: Agent, q: { arg?: string }) {
    const s = this.s, L = this.lord, due = L.due, b = a.beliefs, t = a.info.temperament;
    if (!due) return -0.5;
    const amt = due.amount;
    let v = 0.25 + (b.Obrigkeit ?? 0) * 0.45 + t.anxiety * 0.3 - t.stubbornness * 0.2 + (s.treasury > amt * 3 ? 0.25 : s.treasury < amt * 1.2 ? -0.35 : 0);
    if (L.soldiers) v += 0.35;
    if (due.stage >= 2) v += 0.15 + t.anxiety * 0.2;
    if (this.dr()?.rules.refuseTax) v -= 0.6;
    if (a.coins > 300) v -= 0.05;
    if (L.favour < -0.3) v -= 0.1;
    v += this.pain() * 0.25; // the council remembers what the last refusal cost
    if (s.treasury > amt * 6) v += 0.15;
    void q;
    return v;
  }
  /** recent penalties (penalty rent, seizure, billeting) – make the council more willing to pay */
  private pain(): number {
    const y = this.s.year();
    return Math.min(2, this.lord.history.filter((h) => y - h.y <= 3 && (h.how === "strafe" || h.how === "pfaendung")).length);
  }
  private register() {
    const dr = this.dr();
    if (this.registered || !dr?.extMotions) return;
    this.registered = true;
    dr.extMotions["geld_zins"] = {
      text: () => {
        const due = this.lord.due, amt = due?.amount ?? 0;
        const st = due?.stage ?? 0;
        return T.zinsMotion({ town: this.stadt(), lord: this.lord, reason: due?.reason ?? T.reasonFallback, amount: amt, stage: st, treasury: Math.round(this.s.treasury), soldiers: this.lord.soldiers?.n ?? 0, streak: this.lord.streak });
      },
      lean: (a, q) => this.zinsLean(a, q),
      apply: (_q, pass) => {
        const due = this.lord.due; if (!due) return "";
        if (pass) return this.pay(due.stage >= 2 ? "strafe" : "puenktlich");
        if (due.stage >= 2) return this.refuse(true);
        if (!due.haggled) { this.dr()?.motion?.({ kind: "ext", ext: "geld_zins2", prio: 5 }); return T.zinsHaggleNext; }
        return this.refuse(false);
      },
    };
    dr.extMotions["geld_zins2"] = {
      text: () => T.zinsHaggleMotion(this.lord, this.lord.due?.amount ?? 0, Math.round(this.s.treasury)),
      lean: (a) => 0.35 + a.info.temperament.anxiety * 0.3 + a.info.temperament.sociability * 0.15 - a.info.temperament.stubbornness * 0.25 + (a.beliefs.Obrigkeit ?? 0) * 0.25 - (this.dr()?.rules.refuseTax ? 0.5 : 0) + this.pain() * 0.25,
      apply: (_q, pass) => (pass ? this.haggle() : this.refuse(false)),
    };
    dr.extMotions["geld_reparatur"] = {
      text: (q) => {
        const id = q.arg ?? "", w = this.works().find((x) => x.id === id), cost = this.repairCost(id);
        return T.repairMotion(this.theName(id, w?.name ?? id), cost, Math.round(this.cond(id) * 100), this.decayText(id), Math.round(this.s.treasury));
      },
      lean: (a, q) => {
        const id = q.arg ?? "", c = this.repairCost(id), T = this.s.treasury, b = a.beliefs;
        return 0.3 + (b.Teilen ?? 0) * 0.2 + (T > c * 4 ? 0.3 : T < c * 1.5 ? -0.3 : 0) + (1 - this.cond(id)) * 0.4 - (a.coins > 300 ? 0.05 : 0) + (LOCAL_JOBS.includes(a.info.job) ? 0.2 : 0);
      },
      apply: (q, pass) => { const id = q.arg ?? ""; const an = this.anlagen[id]; if (!pass) { if (an) an.rejected = this.day(); this.addLog("rat", T.repairRejectedLog(id), "minus", 2); return ""; } return this.repair(id, true); },
    };
    dr.extMotions["geld_ausbau"] = {
      text: (q) => {
        const id = q.arg ?? "", w = this.works().find((x) => x.id === id), cost = this.ausbauCost(id), lvl = this.lvlOf(id);
        return T.ausbauMotion(this.theName(id, w?.name ?? id), lvl, cost, Math.round(this.cond(id) * 100), Math.round(this.s.treasury));
      },
      lean: (a, q) => {
        const id = q.arg ?? "", c = this.ausbauCost(id), T = this.s.treasury, b = a.beliefs;
        return 0.25 + (b.Neues ?? 0) * 0.2 + (b.Teilen ?? 0) * 0.15 + (T > c * 4 ? 0.3 : T < c * 1.5 ? -0.35 : 0) + this.cond(id) * 0.25 + (LOCAL_JOBS.includes(a.info.job) ? 0.2 : 0) - (this.lvlOf(id) - 1) * 0.1;
      },
      apply: (q, pass) => {
        const id = q.arg ?? "", an = this.anlagen[id]; if (!an) return "";
        if (!pass) { an.uRejected = this.day(); this.addLog("rat", T.ausbauRejectedLog(this.works().find((x) => x.id === id)?.name ?? id), "minus", 1); return ""; }
        return this.ausbau(id);
      },
    };
    dr.extMotions["geld_fest"] = {
      text: (q) => {
        const [kind, c] = (q.arg ?? "").split("|"), f = FEST.get(kind ?? ""), cost = Number(c ?? 0);
        const by = this.ag(q.by);
        const m = T.festMotion(f?.acc ?? T.festFallbackAcc, cost);
        return { title: m.title, yes: T.festYes(f?.yes ?? T.festFallbackYes), no: m.no, lage: T.festLage(Math.round(this.s.treasury), Math.round(this.ruecklage()), by ? this.name(by) : undefined) };
      },
      lean: (a, q) => {
        const [kind, c] = (q.arg ?? "").split("|"), cost = Number(c ?? 0), t = a.info.temperament, b = a.beliefs, age = this.s.age(a);
        const rich = this.s.treasury / Math.max(1, this.ruecklage());
        return 0.05 + t.sociability * 0.45 + (age < 35 ? 0.2 : age > 60 ? -0.1 : 0) + (a.info.job === "innkeeper" || a.info.job === "merchant" || a.info.job === "baker" ? 0.35 : 0)
          + (rich > 2.5 ? 0.3 : rich < 1.5 ? -0.2 : 0) - t.anxiety * 0.15 - (cost > 2000 ? 0.1 : 0) + (kind === "kirmes" ? (b.Glaube ?? 0) * 0.15 : 0) + (kind === "erntefest" && a.info.job === "farmer" ? 0.25 : 0);
      },
      apply: (q, pass) => {
        const [kind, c] = (q.arg ?? "").split("|"), cost = Number(c ?? 0), f = FEST.get(kind ?? "");
        if (!f) return "";
        if (!pass) { this.addLog("rat", T.festRejectedLog(f.name), "minus", 1); return ""; }
        if (this.s.treasury < cost + this.ruecklage() * 0.5) return T.festNoMoney;
        const at = (this.day() + this.r.int(3, 7)) * MINUTES_PER_DAY + this.r.range(14, 15.5) * 60;
        const rich = this.s.treasury / Math.max(1, this.ruecklage());
        this.plan = { kind: f.id, cost, at, pracht: this.pracht(rich), by: q.by };
        this.addLog("rat", T.festDecidedLog(f.name, cost), "neu", 3);
        return T.festSoon;
      },
    };
    dr.extMotions["geld_stiftung"] = {
      text: (q) => {
        const st = STIFT.get(q.arg ?? "")!, by = this.ag(q.by);
        const m = T.stiftMotion(st.acc, this.stiftCost(st));
        return { title: m.title, yes: T.stiftYes(st.name), no: m.no, lage: T.stiftLage(Math.round(this.s.treasury), st.benefit, by ? this.name(by) : undefined) };
      },
      lean: (a, q) => {
        const st = STIFT.get(q.arg ?? ""), b = a.beliefs, t = a.info.temperament;
        if (!st) return -0.3;
        const rich = this.s.treasury / Math.max(1, this.ruecklage());
        return 0.05 + (rich > 3 ? 0.35 : rich > 2 ? 0.15 : -0.2) + (st.faith ? (b.Glaube ?? 0) * 0.35 + (a.info.job === "priest" ? 0.5 : 0) : 0) + (st.id === "armenstiftung" ? (b.Teilen ?? 0) * 0.45 + (a.coins < 20 ? 0.4 : 0) - (a.coins > 300 ? 0.15 : 0) : 0)
          + (st.id === "ratsuhr" ? (b.Obrigkeit ?? 0) * 0.2 + (b.Neues ?? 0) * 0.2 : 0) + (st.id === "denkmal" || st.id === "brunnenfigur" ? t.sociability * 0.2 + (this.s.age(a) > 50 ? 0.15 : 0) : 0);
      },
      apply: (q, pass) => (pass ? this.endow(q.arg ?? "", q.by) : (this.addLog("rat", T.stiftRejectedLog(STIFT.get(q.arg ?? "")?.name ?? ""), "minus", 1), "")),
    };
  }
  /** pay the open demand from the treasury */
  private pay(how: "puenktlich" | "aufschub" | "strafe" | "nachlass" | "gefeilscht"): string {
    const s = this.s, L = this.lord, due = L.due!;
    const reserve = 50;
    const can = Math.max(0, Math.min(due.amount, s.treasury - reserve));
    if (can < due.amount) {
      // not enough: pay what is there, the rest is postponed (with interest)
      if (can > 0) { this.spend("zins", can); due.amount -= can; this.ycnt("zins_gezahlt", can); }
      due.amount = Math.round(due.amount * GELD.aufschub); due.stage = 1; due.deadline = this.day() + GELD.aufschubTage;
      L.favour = clamp(L.favour - 0.05, -1, 1);
      this.addLog("rat", T.payPartLog(Math.round(can), due.amount, due.deadline % DAYS_PER_YEAR + 1), "minus", 3);
      return T.payPart(Math.round(can), due.amount, GELD.aufschubTage);
    }
    this.spend(how === "strafe" ? "strafe" : "zins", due.amount);
    this.ycnt("zins_gezahlt", due.amount);
    const late = how === "aufschub" || how === "strafe";
    L.history.push({ y: s.year(), amount: due.base, paid: due.amount, how });
    if (L.history.length > 20) L.history.shift();
    L.favour = clamp(L.favour + (how === "puenktlich" ? 0.1 : how === "gefeilscht" || how === "nachlass" ? 0.03 : -0.05), -1, 1);
    L.streak = how === "puenktlich" ? L.streak + 1 : late ? 0 : L.streak;
    const env = this.ag(L.envoy?.id);
    let extra = "";
    if (L.soldiers) { extra += " " + T.payLeave(L.soldiers.n); L.soldiers = undefined; }
    L.due = undefined;
    // favours for punctual payers
    if (how === "puenktlich" && L.streak >= 2 && L.favour >= 0.35 && this.day() - L.lastPriv > 500 && this.r.chance(0.5)) {
      const p = this.r.pick(PRIVILEGIEN.filter((x) => !L.privileges.includes(x.id)));
      if (p) {
        L.privileges.push(p.id); L.lastPriv = this.day();
        extra += " " + T.payPrivilege(L, L.streak, p.name, p.text);
        this.addLog("rat", T.payPrivilegeLog(L, p.name), "neu", 4);
        this.ycnt("privilegien");
        (this.entw() as unknown as { cache?: unknown }).cache = undefined;
      }
    }
    this.addLog("rat", T.payLog(L, due.amount, how === "puenktlich" ? T.payHow.puenktlich : how === "strafe" ? T.payHow.strafe : how === "aufschub" ? T.payHow.aufschub : T.payHow.other), how === "puenktlich" ? "info" : "minus", 3);
    if (env) { s.setEmotion(env, "joy", 0.4); L.envoy!.until = Math.min(L.envoy!.until, this.day() + 1); }
    this.chronPaid(due.amount, how, extra);
    return T.payDone(L, due.amount, extra);
  }
  private chronPaid(amount: number, how: string, extra: string) {
    const L = this.lord;
    if (how === "aufschub") this.chron("event", T.paidDelayed(L, amount, extra), [], false);
    else if (how === "strafe") this.chron("event", T.paidPenalty(this.stadt(), L, amount, extra), [], true);
    else if (extra) this.chron("event", T.paidExtra(L, amount, extra), [], true);
  }
  private haggle(): string {
    const s = this.s, r = this.r, L = this.lord, due = L.due!;
    due.haggled = true;
    const e = this.entw();
    const neg = this.ag(e?.stadt?.mayor) ?? this.ag(e?.stadt?.offices?.["schreiber"]) ?? this.adults(30).sort((a, b) => this.dr().repOf(b) + b.info.temperament.sociability - this.dr().repOf(a) - a.info.temperament.sociability)[0];
    const p = clamp(0.35 + (neg ? neg.info.temperament.sociability * 0.3 : 0) + L.favour * 0.2 + (e?.stadt?.offices?.["schreiber"] ? 0.1 : 0), 0.1, 0.85);
    this.ycnt("gefeilscht");
    const who = neg ? this.name(neg) : T.haggleCommittee;
    if (r.chance(p)) {
      if (r.chance(0.55)) {
        const f = r.range(0.7, 0.88);
        due.amount = Math.round(due.amount * f / 5) * 5;
        if (neg) { this.dr().addRep(neg, 0.05); s.setEmotion(neg, "joy", 0.6); }
        this.chron("event", T.haggleWon(who, L, due.amount), neg ? [neg.info.id] : [], true);
        return this.pay("nachlass");
      }
      due.amount = Math.round(due.amount * GELD.aufschub); due.stage = 1; due.deadline = this.day() + GELD.aufschubTage;
      this.chron("event", T.haggleDelay(who, L, due.amount, GELD.aufschubTage), neg ? [neg.info.id] : [], true);
      this.addLog("rat", T.haggleDelayLog(due.amount, due.deadline % DAYS_PER_YEAR + 1), "info", 3);
      return T.haggleDelayDone;
    }
    if (neg) s.setEmotion(neg, "shame", 0.4);
    this.chron("event", T.haggleHard(who, L, L.title), neg ? [neg.info.id] : [], true);
    L.favour = clamp(L.favour - 0.03, -1, 1);
    return this.pay("gefeilscht");
  }
  private refuse(again: boolean): string {
    const s = this.s, r = this.r, L = this.lord, due = L.due!;
    L.refusals++; L.streak = 0; L.favour = clamp(L.favour - 0.3, -1, 1);
    this.ycnt("verweigert");
    const lost = L.privileges.pop();
    const lostTxt = lost ? T.lostPriv(L, this.stadt(), PRIVILEGIEN.find((p) => p.id === lost)?.name ?? T.privFallback) : "";
    if (lost) (this.entw() as unknown as { cache?: unknown }).cache = undefined;
    for (const a of this.adults()) { if ((a.beliefs.Obrigkeit ?? 0) < -0.1) s.setEmotion(a, "joy", 0.4); else if (a.info.temperament.anxiety > 0.6) s.setEmotion(a, "fear", 0.5); }
    if (again || due.stage >= 2) {
      due.stage = 2; due.deadline = Math.min(due.deadline, this.day() + 10);
      this.chron("event", T.refuseAgain(L, lostTxt), [], true);
      this.addLog("rat", T.refuseAgainLog, "minus", 4);
      return T.refuseAgainDone;
    }
    due.refused = true; due.deadline = this.day() + r.int(18, 28);
    this.chron("event", T.refuseFirst(this.stadt(), L, lostTxt), [], true);
    this.addLog("rat", T.refuseFirstLog(due.amount), "minus", 4);
    this.lord.envoy && (this.lord.envoy.until = this.day());
    return T.refuseFirstDone;
  }
  /** a refusal or a missed delay: penalty tax + soldiers billeted in the village */
  private escalate(why: "frist" | "aufschub") {
    const s = this.s, r = this.r, L = this.lord, due = L.due!;
    due.amount = Math.round(due.amount * (why === "aufschub" ? 1.25 : GELD.strafe) / 5) * 5; due.stage = 2; due.deadline = this.day() + 14; due.haggled = true;
    const n = Math.max(3, Math.round(this.pop() / GELD.knechtJe));
    const hosts = r.shuffle(this.adults(25).filter((a) => a.info.homeId && this.s.bById.get(a.info.homeId)?.kind === "house")).slice(0, Math.ceil(n / 2)).map((a) => a.info.id);
    L.soldiers = { n, since: this.day(), until: this.day() + r.int(GELD.knechtTage[0], GELD.knechtTage[1]), hosts };
    this.ycnt("einquartierung");
    const env = this.envoy();
    this.chron("event", T.escalate({ envoy: env ? this.name(env) : undefined, lord: L, n, town: this.stadt(), amount: due.amount }), env ? [env.info.id] : [], true);
    this.addLog("rat", T.escalateLog(n, due.amount), "minus", 4);
    for (const id of hosts) { const a = this.ag(id); if (a) { s.setEmotion(a, "anger", 0.6); s.remember(a, T.escalateRemember(L)); } }
    this.dr()?.motion?.({ kind: "ext", ext: "geld_zins", prio: 5 });
  }
  /** last resort: the lord's men take what is owed (treasury, purses, grain) */
  private confiscate() {
    const s = this.s, L = this.lord, due = L.due!;
    let need = due.amount;
    const fromT = Math.min(need, Math.max(0, s.treasury));
    this.spend("strafe", fromT); need -= fromT;
    let fromP = 0;
    if (need > 0) {
      for (const a of this.adults(16).sort((x, y) => y.coins - x.coins)) { if (need <= 0) break; const t = Math.min(a.coins * 0.25, need); a.coins -= t; need -= t; fromP += t; if (t > 10) s.setEmotion(a, "anger", 0.7); }
      this.ycnt("pfaendung_leute", fromP);
    }
    let korn = 0;
    if (need > 0) { const ec = s.economy; const have = Math.floor(ec.stock().korn ?? 0); korn = Math.min(have, Math.round(need / 0.3)); if (korn > 0) ec.take("korn", korn); need -= korn * 0.3; }
    L.history.push({ y: s.year(), amount: due.base, paid: due.amount - Math.max(0, need), how: "pfaendung" });
    L.due = undefined; L.soldiers = undefined; L.favour = clamp(L.favour - 0.2, -1, 1); L.mistrustUntil = this.day() + DAYS_PER_YEAR + 30;
    this.ycnt("pfaendungen");
    this.chron("event", T.confiscate(L, Math.round(fromT), Math.round(fromP), korn), [], true);
    this.addLog("rat", T.confiscateLog(Math.round(fromT + fromP), korn), "minus", 5);
    for (const a of this.r.shuffle(this.adults()).slice(0, 30)) { s.setEmotion(a, (a.beliefs.Obrigkeit ?? 0) > 0.3 ? "shame" : "anger", 0.5); a.beliefs.Obrigkeit = clamp((a.beliefs.Obrigkeit ?? 0) - 0.02, -1, 1); }
    this.envoyLeaves();
  }

  // ================================================================== 3. Festivals & endowments
  private pracht(rich: number) { return r2(clamp(0.8 + (rich - GELD.festAb) * 0.6, 1, GELD.festPrachtMax)); }
  private festCost(f: FDef, pracht: number) { return Math.round((f.base + f.kopf * this.pop()) * pracht / 10) * 10; }
  private dailyFeste(d: number) {
    const s = this.s, r = this.r, dr = this.dr();
    // the planned festival begins
    if (this.plan && s.T >= this.plan.at) { const p = this.plan; this.plan = undefined; this.holdFest(p); }
    if (this.festUntil >= 0 && d > this.festUntil) { this.festMood = 0; this.festUntil = -1; }
    this.globalMood = this.festMood + Object.keys(this.stiftungen).reduce((n, id) => n + (STIFT.get(id)?.mood ?? 0), 0) * 1;
    // the poor fund pays out weekly
    if (d % 7 === 5 && this.armenFonds > 0) {
      const poor = this.adults(16).filter((a) => a.coins < 12).sort((a, b) => a.coins - b.coins).slice(0, 12);
      if (poor.length) { const each = Math.min(5, this.armenFonds / poor.length); for (const a of poor) a.coins += each; this.armenFonds -= each * poor.length; this.ycnt("armenstiftung_aus", each * poor.length); }
    }
    // proposals: only with a rich treasury; the richer, the more often and the grander
    const R = this.ruecklage(), rich = s.treasury / Math.max(1, R);
    if (this.plan || !dr?.motion || dr.hasMotion?.("geld_fest") || rich < GELD.festAb || d - this.lastFestAsk < GELD.festAbstand) return;
    const thisYear = this.feste.filter((f) => Math.floor(f.day / DAYS_PER_YEAR) === Math.floor(d / DAYS_PER_YEAR)).length;
    if (thisYear >= GELD.festProJahr) return;
    if (!r.chance(clamp(0.04 * (rich - 1)))) return;
    const season = s.season();
    const cands = FESTE.filter((f) => f.seasons.includes(season) && !this.feste.slice(-2).some((x) => x.kind === f.id));
    if (!cands.length) return;
    const f = r.pick(cands);
    const pr = this.pracht(rich), cost = this.festCost(f, pr);
    if (s.treasury - cost < R * 0.8) return;
    this.lastFestAsk = d;
    const by = this.ag(this.entw()?.stadt?.mayor) ?? r.pick(this.adults(20).filter((a) => a.info.temperament.sociability > 0.6 || a.info.job === "innkeeper"));
    dr.motion({ kind: "ext", ext: "geld_fest", arg: `${f.id}|${cost}`, prio: rich > 2.5 ? 4 : 3, by: by?.info.id });
    this.cnt("fest_antraege");
  }
  private holdFest(p: FestPlan) {
    const s = this.s, r = this.r, f = FEST.get(p.kind)!;
    if (s.treasury < p.cost * 0.6) { this.chron("misc", T.festCancelled(f.name), [], false); return; }
    const cost = Math.min(p.cost, s.treasury - 50);
    this.spend("fest", cost);
    // part of the money stays in the village: innkeeper, bakers, musicians
    const loc = cost * GELD.festLokal;
    const inn = s.living().filter((a) => a.info.job === "innkeeper"), bak = s.living().filter((a) => a.info.job === "baker");
    for (const a of inn) a.coins += loc * 0.45 / inn.length;
    for (const a of bak) a.coins += loc * 0.3 / bak.length;
    const mus = r.shuffle(this.adults(16).filter((a) => a.info.temperament.sociability > 0.6)).slice(0, 4);
    for (const a of mus) a.coins += loc * 0.25 / mus.length;
    this.ycnt("fest_lokal", loc);
    const len = (p.kind === "jahrmarkt" ? 1.2 : 0.4) * MINUTES_PER_DAY * Math.min(1.5, Math.sqrt(p.pracht));
    s.festivalUntil = Math.max(s.festivalUntil, s.T + len);
    const k = Math.min(1.6, Math.pow(p.pracht, 0.3));
    for (const a of s.living()) {
      const t = a.info.temperament;
      s.life.addJoy(a, (f.joy * 0.6 + 0.08 * t.sociability) * k - (a.mournUntil > s.T ? 0.08 : 0));
      // the people spend their own money at the fair, too (most of it leaves with the travelling folk)
      if (s.age(a) >= 16 && a.coins > 8 && !this.visitor(a)) {
        const sp = Math.min(a.coins * 0.04, (3 + t.sociability * 8) * k);
        a.coins -= sp; this.ycnt("fest_leute", sp);
        if (inn.length) inn[0]!.coins += sp * 0.25;
      }
    }
    this.festMood = 0.015 * k; this.festUntil = this.day() + 20;
    s.food = Math.max(0, s.food - this.pop() * f.food);
    const dr = this.dr(); if (dr) dr.tension = Math.max(0, dr.tension - 0.05 * k);
    if (p.kind === "jahrmarkt") { const e = this.entw(); if (e && !e.visit) e.arrive("haendler"); }
    if (p.kind === "lichtermarkt") for (const st of Object.values(this.haus)) st["kerzen"] = (st["kerzen"] ?? 0) + 3;
    if (p.kind === "schuetzenfest") { const w = r.pick(this.adults(16).filter((a) => a.info.job === "hunter" || a.info.job === "watchman").concat(r.shuffle(this.adults(16)).slice(0, 3))); if (w) { this.dr().addRep(w, 0.06); s.remember(w, T.festChampion); } }
    this.feste.push({ kind: p.kind, day: this.day(), cost: Math.round(cost), pracht: p.pracht });
    if (this.feste.length > 40) this.feste.shift();
    this.ycnt("feste"); this.ycnt("fest:" + p.kind);
    const grand = p.pracht >= 2.5 ? 2 : p.pracht >= 1.6 ? 1 : 0;
    this.chron("festival", T.festHeld(r.pick(f.text), Math.round(cost), grand), [], true);
    this.addLog("volk", T.festHeldLog(f.name, Math.round(cost)), "plus", 3);
  }
  private stiftCost(st: SDef) { return Math.round(st.cost * (1 + this.pop() / 300) / 10) * 10; }
  private dailyStiftungen(d: number) {
    const s = this.s, r = this.r, dr = this.dr();
    const R = this.ruecklage(), rich = s.treasury / Math.max(1, R);
    if (!dr?.motion || dr.hasMotion?.("geld_stiftung") || rich < GELD.stiftungAb || d - this.lastStiftAsk < GELD.stiftungAbstand) return;
    if (!r.chance(clamp(0.02 * (rich - 1.5)))) return;
    const cands = STIFTUNGEN.filter((st) => !this.stiftungen[st.id] && (!st.needs || this.byKind(st.needs)) && s.treasury - this.stiftCost(st) > R);
    if (!cands.length) return;
    const st = r.pick(cands);
    this.lastStiftAsk = d;
    const by = st.faith ? s.living().find((a) => a.info.job === "priest") : this.ag(this.entw()?.stadt?.mayor) ?? r.pick(this.adults(30).sort((a, b) => b.coins - a.coins).slice(0, 8));
    dr.motion({ kind: "ext", ext: "geld_stiftung", arg: st.id, prio: rich > 3 ? 4 : 3, by: by?.info.id });
  }
  private endow(id: string, byId?: string): string {
    const s = this.s, st = STIFT.get(id);
    if (!st || this.stiftungen[id]) return "";
    const cost = this.stiftCost(st);
    if (s.treasury < cost + 100) return T.stiftNoMoney;
    this.spend("stiftung", cost);
    this.stiftungen[id] = this.day();
    if (id === "armenstiftung") this.armenFonds += cost; else this.localShare(cost * 0.3);
    const by = this.ag(byId);
    if (by) { this.dr().addRep(by, 0.08); s.remember(by, T.stiftRemember(st.name)); }
    if (st.faith) for (const a of s.living()) a.needs.faith = clamp(a.needs.faith - st.faith);
    let honour = "";
    if (id === "denkmal") {
      const dead = [...s.agents.values()].filter((a) => !a.alive && a.cause !== ST.cause.movedOn && (this.dr().repOf(a) > 0.2)).sort((a, b) => this.dr().repOf(b) - this.dr().repOf(a))[0];
      honour = dead ? T.stiftHonourDead(dead.info.name, dead.info.sex) : T.stiftHonourFounders;
    }
    this.ycnt("stiftungen");
    this.chron("festival", T.stiftChron(st.the, cost, st.benefit, honour), by ? [by.info.id] : [], true);
    this.addLog("bauten", T.stiftLog(st.name, cost), "neu", 4);
    (this.entw() as unknown as { cache?: unknown }).cache = undefined;
    return "";
  }

  // ================================================================== 4. Consumer goods
  private vanity(a: Agent) { return clamp(0.35 * a.info.temperament.sociability + 0.25 * (1 - a.info.conscience) + 0.4 * hash01(a.info.id + "eitel")); }
  /** how much a villager wants a good (0..1), from traits; stable per person */
  like(a: Agent, g: string): number {
    const key = a.info.id + g;
    const c = this.likeCache.get(key); if (c !== undefined) return c;
    const t = a.info.temperament, h = hash01(key), age = this.s.age(a), adult = age >= 16 && a.info.job !== "child";
    let v = 0;
    switch (g) {
      case "salz": v = 0.95; break;
      case "gewuerze": v = 0.2 + 0.35 * t.curiosity + 0.3 * h; break;
      case "honig": v = 0.35 + 0.3 * h + (age < 14 ? 0.3 : 0); break;
      case "rauchkraut": v = adult ? clamp((0.45 * t.sociability + 0.35 * (1 - t.anxiety) + 0.5 * h - 0.55) * 2.2) : 0; break;
      case "wein": v = adult ? 0.2 + 0.4 * t.sociability + 0.35 * h - (a.info.job === "priest" ? 0.2 : 0) : 0; break;
      case "tee": v = 0.15 + 0.3 * t.anxiety + (age > 45 ? 0.25 : 0) + 0.25 * h; break;
      case "kerzen": v = 0.8; break;
      case "seife": v = 0.15 + 0.3 * this.vanity(a) + 0.2 * a.info.conscience; break;
      case "baender": v = adult ? this.vanity(a) : 0; break;
      case "schmuck": v = adult ? this.vanity(a) * this.vanity(a) : 0; break;
    }
    v = clamp(v);
    this.likeCache.set(key, v);
    return v;
  }
  /** households: home building → members (villagers only, no guests at the inn) */
  private households(): Map<string, Agent[]> {
    const m = new Map<string, Agent[]>(), s = this.s;
    for (const a of s.living()) {
      if (this.visitor(a)) continue;
      const b = s.bById.get(a.info.homeId);
      if (!b || b.kind === "tavern") continue;
      const l = m.get(b.id); if (l) l.push(a); else m.set(b.id, [a]);
    }
    return m;
  }
  /** daily need of a household for one good (units) */
  /** [Soap maker] [Salt works] the village makes it itself: `n` units go to the households that have least of it */
  supply(id: string, n: number) {
    const g = K.get(id); if (!g || n <= 0) return; const L = [...this.households()].map(([bid, mem]) => { const need = this.need(g, mem), st = (this.haus[bid] ??= {}); return { st, need, days: need > 0 ? (st[id] ?? 0) / need : 1e9 }; }).filter((x) => x.need > 0 && x.days < GELD.vorratZiel).sort((p, q) => p.days - q.days);
    for (const x of L) { if (n <= 0) return; const k = Math.min(n, (GELD.vorratZiel - x.days) * x.need); x.st[id] = (x.st[id] ?? 0) + k; n -= k; }
  }
  private need(g: KDef, mem: Agent[]): number {
    if (g.per === "haus") { const sea = this.s.season(); return g.rate * (sea === "winter" ? 1.8 : sea === "summer" ? 0.5 : 1) * Math.min(1.5, 0.6 + mem.length * 0.15); }
    let n = 0;
    for (const a of mem) { if (g.per === "erw" && (this.s.age(a) < 16 || a.info.job === "child")) continue; n += this.like(a, g.id) * g.rate; }
    return n;
  }
  private dailyKonsum(d: number) {
    const s = this.s, r = this.r;
    const hh = this.households();
    this.moodCache.clear(); this.healthCache.clear();
    const winter = s.season() === "winter";
    // first day with this module: every household has a little salt, candles and honey in the larder
    if (!this.stats["vorrat_start"]) { this.stats["vorrat_start"] = 1; for (const [bid, mem] of hh) { const st = (this.haus[bid] ??= {}); for (const id of ["salz", "kerzen", "honig"]) st[id] = this.need(K.get(id)!, mem) * r.int(10, 25); } }
    // drop households that are gone
    for (const id of Object.keys(this.haus)) if (!hh.has(id)) delete this.haus[id];
    for (const [bid, mem] of hh) {
      const st = (this.haus[bid] ??= {});
      for (const g of VERBRAUCH) {
        const need = this.need(g, mem);
        if (need <= 0) continue;
        const have = st[g.id] ?? 0;
        const f = have >= need ? 1 : have / need;
        st[g.id] = Math.max(0, have - need);
        if (st[g.id]! < 0.01) { delete st[g.id]; delete st[g.id + ":q"]; }
        for (const a of mem) {
          const lk = g.per === "haus" ? 1 : this.like(a, g.id);
          if (lk < 0.1 || (g.per === "erw" && s.age(a) < 16)) continue;
          const hb = (this.habit[a.info.id] ??= {});
          let m = this.moodCache.get(a.info.id) ?? 0;
          if (f > 0) {
            m += lk * f * g.mood * (g.id === "kerzen" && winter ? 1.8 : 1) * (0.75 + 0.25 * Math.sqrt(st[g.id + ":q"] ?? 1));
            if (g.health !== 1) this.healthCache.set(a.info.id, (this.healthCache.get(a.info.id) ?? 1) * (1 + (g.health - 1) * lk * f));
            hb[g.id] = clamp((hb[g.id] ?? 0) + g.habit * lk * f * 0.012 - 0.002);
          } else {
            const h = hb[g.id] ?? 0;
            if (h > 0.2) { m -= h * g.habit * 0.05; if (h > 0.6 && r.chance(0.004)) s.story(`gier:${a.info.id}`, 45, "misc", T.craving(this.name(a), g.id, g.name), [a.info.id], 0); }
            hb[g.id] = Math.max(0, h - 0.004);
            if (hb[g.id]! < 0.01) delete hb[g.id];
          }
          this.moodCache.set(a.info.id, m);
        }
      }
    }
    // durable goods: ribbons and jewellery wear out slowly, they please the vain
    for (const [id, o] of Object.entries(this.owned)) {
      const a = this.ag(id);
      if (!a) { delete this.owned[id]; continue; }
      for (const [g, q] of Object.entries(o)) {
        const k = K.get(g)!;
        const nq = q - (k.wear ?? 0.001);
        if (nq <= 0.03) { delete o[g]; continue; }
        o[g] = nq;
        this.moodCache.set(id, (this.moodCache.get(id) ?? 0) + k.mood * nq * (0.4 + this.vanity(a)));
      }
      if (!Object.keys(o).length) delete this.owned[id];
    }
    // billeted soldiers sour the mood of their hosts' households
    const so = this.lord.soldiers;
    if (so) for (const id of so.hosts) { const a = this.ag(id); if (!a) continue; for (const x of hh.get(a.info.homeId) ?? [a]) this.moodCache.set(x.info.id, (this.moodCache.get(x.info.id) ?? 0) - 0.04); }
    for (const [id, m] of this.moodCache) this.moodCache.set(id, clamp(m, GELD.moodMin, GELD.moodMax));
    // the village grocer (grocer) sells between caravans
    if (d % GELD.kraemerTage === 1) this.kraemerDay(hh);
  }
  /** price of a good at the traders today */
  private tradePrice(g: KDef, sold: number, pop: number): number {
    const f = this.preis[g.id] ?? 1;
    const sat = g.per === "stueck" ? 1 : Math.sqrt(1 + sold / Math.max(5, pop * Math.max(0.005, g.rate) * 25));
    return g.price * f * sat;
  }
  /** a caravan has arrived: new prices (entw.arrive → marketDay) */
  private newPrices(hh: Map<string, Agent[]>) {
    const r = this.r;
    for (const g of KONSUM) {
      let f = r.range(0.75, 1.35);
      // traders smell scarcity: if many households are out of it, they ask more
      if (g.per !== "stueck") { let out = 0, n = 0; for (const [bid, mem] of hh) { if (this.need(g, mem) <= 0) continue; n++; if ((this.haus[bid]?.[g.id] ?? 0) < this.need(g, mem) * 3) out++; } if (n && out / n > 0.6) f *= 1.15; }
      this.preis[g.id] = r2(f);
    }
  }
  /** every day while traders are at the market (entw.marketDay) */
  marketDay(v: { ids: string[]; leader: string; arrived: number; bought: Record<string, number>; name: string }, lead: Agent) {
    if (!this.enabled) return;
    const s = this.s, r = this.r, d = this.day();
    const hh = this.households();
    if (v.arrived === d || !Object.keys(this.preis).length) this.newPrices(hh);
    const pop = this.pop();
    const sold: Record<string, number> = {};
    let total = 0, buyers = 0;
    const ai = s.ai;
    for (const [bid, mem] of r.shuffle([...hh.entries()])) {
      const spent = this.shop(bid, mem, (g, n) => this.tradePrice(g, sold[g.id] ?? 0, pop) , (g, n, cost) => { sold[g.id] = (sold[g.id] ?? 0) + n; lead.coins += cost; }, "karawane");
      if (spent > 0) { total += spent; buyers++; }
    }
    // durable goods: each vain adult may buy ribbons or jewellery
    for (const a of r.shuffle(this.adults(16)).slice(0, 40)) {
      for (const g of [K.get("baender")!, K.get("schmuck")!]) {
        const q = this.owned[a.info.id]?.[g.id] ?? 0;
        const va = this.vanity(a), lk = this.like(a, g.id);
        if (q > 0.3 || a.coins < (g.minCoins ?? 0) || lk < 0.3) continue;
        const price = Math.round(this.tradePrice(g, 0, pop) * r.range(0.85, 1.2) * 10) / 10;
        if (price > a.coins * (g.id === "schmuck" ? 0.35 : 0.15)) continue;
        const ruleP = clamp((g.id === "schmuck" ? 0.06 : 0.12) * (0.5 + va) * (a.coins > 400 ? 1.6 : 1) * (q > 0 ? 0.5 : 1));
        const buy = () => { if (!a.alive || a.coins < price) return; a.coins -= price; lead.coins += price; (this.owned[a.info.id] ??= {})[g.id] = 1; this.ycnt("konsum_karawane", price); this.ycnt("konsum:" + g.id, price); v.bought["waren"] = (v.bought["waren"] ?? 0) + price; this.dr().addRep(a, g.status); s.setEmotion(a, "joy", 0.5);
          if (g.id === "schmuck") { this.ycnt("schmuck_kauf"); s.story(`schmuck:${a.info.id}`, 60, "misc", T.jewelBought(this.name(a), this.name(lead), a.info.sex === "f" ? r.pick(T.jewelF) : r.pick(T.jewelM), Math.round(price)), [a.info.id, lead.info.id], 0);
            const poor = r.pick(this.adults(16).filter((x) => x.coins < 15)); if (poor) s.setRel(poor, a, (poor.rel[a.info.id] ?? 0) - 0.05); } };
        if (g.id === "schmuck" && ai && this.jeffToday < GELD.jeffKaufTag && r.chance(ruleP * 3)) {
          const pr = ai.askNoul(persona(s, a, [lead], true) + "\n" + T.jewelAsk.lage(this.name(lead), Math.round(price), this.name(a), Math.round(a.coins)), T.jewelAsk.question(this.name(a)), T.jewelAsk.yes, T.jewelAsk.no);
          if (pr) { this.jeffToday++; this.cnt("jeff_kauf"); void pr.then((p) => { if (r.chance(p === null ? ruleP : 0.7 * p + 0.3 * ruleP)) buy(); }); continue; }
        }
        if (r.chance(ruleP)) buy();
      }
    }
    // the grocer stocks up for the time between caravans
    this.kraemerRestock(lead, pop, sold);
    if (total > 0) {
      v.bought["waren"] = (v.bought["waren"] ?? 0) + total;
      const top = Object.entries(sold).sort((a, b) => b[1] * (K.get(b[0])!.price) - a[1] * (K.get(a[0])!.price)).slice(0, 3).map(([g]) => K.get(g)!.name);
      if (buyers >= 5) s.story(`konsum:${v.leader}`, 3, "misc", T.marketCrowd(buyers, top, Math.round(total)), [lead.info.id], 0);
    }
  }
  /** one household goes shopping; returns coins spent */
  private shop(bid: string, mem: Agent[], price: (g: KDef, n: number) => number, done: (g: KDef, n: number, cost: number) => void, where: "karawane" | "kraemer", avail?: Record<string, number>): number {
    const s = this.s, r = this.r;
    const buyer = mem.filter((a) => s.age(a) >= 16 && a.info.job !== "child").sort((a, b) => b.coins - a.coins)[0];
    if (!buyer || buyer.coins < 4) return 0;
    const st = (this.haus[bid] ??= {});
    let budget = buyer.coins * (GELD.budget + GELD.budgetEitel * this.vanity(buyer)) * (where === "kraemer" ? 0.6 : 1);
    let spent = 0;
    // quality: the well-off buy finer goods (pepper instead of caraway, wine from the south) – spending grows with the purse
    const qual = clamp(GELD.qualGrund + buyer.coins / GELD.qualTaler, 0.7, GELD.qualMax) * (0.85 + 0.3 * this.vanity(buyer));
    const goods = VERBRAUCH.map((g) => {
      const need = this.need(g, mem);
      const days = need > 0 ? (st[g.id] ?? 0) / need : 99;
      const hab = mem.reduce((n, a) => Math.max(n, this.habit[a.info.id]?.[g.id] ?? 0), 0);
      const lk = need > 0 ? mem.reduce((n, a) => Math.max(n, g.per === "haus" ? 0.8 : this.like(a, g.id)), 0) : 0;
      return { g, need, days, hab, lk, prio: (g.id === "salz" || g.id === "kerzen" ? 0.4 : 0) + hab * 0.8 + lk * 0.5 - days / 60 };
    }).filter((x) => x.need > 0 && x.days < GELD.vorratNach && (!avail || (avail[x.g.id] ?? 0) >= 1)).sort((a, b) => b.prio - a.prio);
    for (const x of goods) {
      if (budget < 0.5) break;
      const p0 = price(x.g, 0), p = p0 * qual;
      const base = x.g.price;
      const pBuy = clamp(0.2 + 0.45 * x.lk + 0.5 * x.hab - 0.5 * (p0 / base - 1) - (buyer.coins < 30 ? 0.15 : 0) + (x.g.id === "salz" ? 0.3 : 0));
      if (!r.chance(pBuy)) continue;
      let n = Math.max(0, GELD.vorratZiel * x.need - (st[x.g.id] ?? 0));
      if (avail) n = Math.min(n, avail[x.g.id] ?? 0);
      n = Math.min(n, budget / p);
      if (n * p < 0.3) continue;
      n = Math.round(n * 10) / 10;
      const cost = n * p;
      buyer.coins -= cost; budget -= cost; spent += cost;
      const old = st[x.g.id] ?? 0;
      st[x.g.id] = old + n;
      st[x.g.id + ":q"] = r2(((st[x.g.id + ":q"] ?? 1) * old + qual * n) / (old + n));
      done(x.g, n, cost);
      this.ycnt(where === "karawane" ? "konsum_karawane" : "konsum_kraemer", cost); this.ycnt("konsum:" + x.g.id, cost);
    }
    if (spent > 0 && r.chance(0.03)) s.remember(buyer, T.shopped(Math.round(spent), where === "kraemer"));
    return spent;
  }
  private kraemerAgent(): Agent | undefined {
    const k = this.ag(this.kraemer?.id);
    if (k && k.info.job === "merchant") return k;
    const m = this.adults(20).filter((a) => a.info.job === "merchant").sort((a, b) => b.coins - a.coins)[0];
    if (!m) { this.kraemer = undefined; return undefined; }
    const old = this.kraemer;
    this.kraemer = { id: m.info.id, stock: old?.stock ?? {}, cost: old?.cost ?? {} };
    this.s.story(`kraemer:${m.info.id}`, 365, "event", T.grocerSetUp(this.name(m)), [m.info.id], 0);
    this.addLog("wirtschaft", T.grocerLog(this.name(m)), "neu", 2);
    return m;
  }
  private kraemerRestock(lead: Agent, pop: number, sold: Record<string, number>) {
    const k = this.kraemerAgent();
    if (!k || !this.kraemer) return;
    let budget = k.coins * 0.45;
    for (const g of VERBRAUCH) {
      if (budget < 1) break;
      const want = Math.max(0, pop * g.rate * 0.6 * 30 * (g.per === "haus" ? 0.25 : 1) - (this.kraemer.stock[g.id] ?? 0));
      if (want < 1) continue;
      const p = this.tradePrice(g, sold[g.id] ?? 0, pop) * 0.85; // wholesale
      const n = Math.min(want, budget / p);
      if (n < 1) continue;
      const cost = n * p;
      k.coins -= cost; lead.coins += cost; budget -= cost;
      const old = this.kraemer.stock[g.id] ?? 0;
      this.kraemer.cost[g.id] = (old * (this.kraemer.cost[g.id] ?? p) + n * p) / (old + n);
      this.kraemer.stock[g.id] = old + n;
      sold[g.id] = (sold[g.id] ?? 0) + n;
      this.ycnt("kraemer_einkauf", cost);
    }
  }
  private kraemerDay(hh: Map<string, Agent[]>) {
    if (this.entw()?.visit?.kind === "haendler") return;
    const k = this.kraemerAgent();
    const kr = this.kraemer;
    if (!k || !kr || !Object.values(kr.stock).some((n) => n >= 1)) return;
    let total = 0;
    for (const [bid, mem] of this.r.shuffle([...hh.entries()])) {
      if (mem.includes(k)) continue;
      total += this.shop(bid, mem, (g) => (kr.cost[g.id] ?? g.price) * GELD.kraemerAufschlag, (g, n, cost) => { kr.stock[g.id] = Math.max(0, (kr.stock[g.id] ?? 0) - n); k.coins += cost; }, "kraemer", kr.stock);
    }
    if (total > 0) this.ycnt("kraemer_tage");
  }

  // ================================================================== god mode
  god(ev: GodEvent): boolean {
    if (!this.enabled) return false;
    switch (ev) {
      case "geld_zins": { const L = this.lord; if (L.due) { if (L.due.stage < 2) this.escalate("frist"); else this.confiscate(); } else this.demand(true); return true; }
      case "geld_fest": {
        const season = this.s.season();
        const f = this.r.pick(FESTE.filter((x) => x.seasons.includes(season)));
        const pr = this.pracht(this.s.treasury / Math.max(1, this.ruecklage()));
        const cost = this.festCost(f, pr);
        if (this.s.treasury < cost) this.s.treasury += cost;
        this.holdFest({ kind: f.id, cost, at: this.s.T, pracht: pr });
        return true;
      }
      case "geld_schaden": { const w = this.works(); if (!w.length) return true; this.syncAnlagen(); const x = this.r.pick(w); this.damage(x.id, x.name, "sturm"); this.damage(x.id, x.name, "sturm"); return true; }
      case "geld_erlass": {
        const L = this.lord;
        if (L.due) {
          const amt = L.due.amount;
          L.due = undefined;
          L.favour = clamp(L.favour + 0.2, -1, 1);
          this.ycnt("zins_erlassen", amt);
          this.chron("event", T.erlass(this.lordName(), amt), [], true);
        } else {
          L.favour = clamp(L.favour + 0.1, -1, 1);
          this.chron("event", T.erlassQuiet(this.lordName()), [], true);
        }
        return true;
      }
      case "geld_reparatur": {
        const w = this.works();
        this.syncAnlagen();
        let n = 0;
        for (const x of w) { const an = this.anlagen[x.id]!; if (an.cond < 1) { an.cond = 1; an.unpaid = 0; an.warned = 1; n++; } }
        if (n) this.ycnt("reparaturen", n);
        this.chron("event", T.repariert(n), [], true);
        return true;
      }
      case "geld_ausbau": {
        this.syncAnlagen();
        const cand = this.works().filter((x) => this.lvlOf(x.id) < GELD.ausbauMax).sort((a, b) => this.cond(b.id) - this.cond(a.id));
        if (!cand.length) { this.chron("event", T.ausbauMaxed, [], true); return true; }
        const x = cand[0]!, nm = x.name;
        this.ausbau(x.id, true);
        this.chron("event", T.ausbauChron(this.theName(x.id, nm), this.lvlOf(x.id)), [], true);
        return true;
      }
    }
    return false;
  }

  // ================================================================== views
  view(): GeldView | undefined {
    if (!this.enabled) return undefined;
    const s = this.s;
    if (this.viewCache && s.T - this.viewAt < 30) return this.viewCache;
    this.viewAt = s.T;
    const y = this.years[String(s.year())] ?? {}, py = this.years[String(s.year() - 1)] ?? {};
    const L = this.lord;
    const book = (o: Record<string, number>) => ({
      ein: (["abgabe", "zoll", "ueberschuss", "spenden", "rest"] as const).map((k) => ({ k: T.ledgerIn[k]!, v: Math.round(o["ein_" + k] ?? 0) })).filter((x) => x.v > 0),
      aus: (["bau", "unterhalt", "reparatur", "zins", "strafe", "fest", "stiftung", "korn", "armen", "aemter", "rest"] as const).map((k) => ({ k: T.ledgerOut[k]!, v: Math.round(o["aus_" + k] ?? 0) })).filter((x) => x.v > 0),
    });
    const works = this.works();
    const hh = this.households();
    const konsum = KONSUM.map((g) => ({ name: g.name, year: Math.round(y["konsum:" + g.id] ?? 0), last: Math.round(py["konsum:" + g.id] ?? 0), preis: r2(g.price * (this.preis[g.id] ?? 1)) }));
    let out = 0, n = 0;
    for (const [bid, mem] of hh) for (const g of VERBRAUCH) { const nd = this.need(g, mem); if (nd <= 0) continue; n++; if ((this.haus[bid]?.[g.id] ?? 0) < nd) out++; }
    const habits: Record<string, number> = {};
    for (const h of Object.values(this.habit)) for (const [g, v] of Object.entries(h)) if (v > 0.5) habits[g] = (habits[g] ?? 0) + 1;
    const haus: Record<string, string> = {};
    for (const [bid, mem] of hh) { const st = this.haus[bid] ?? {}; const items = VERBRAUCH.filter((g) => this.need(g, mem) > 0).map((g) => { const dd = (st[g.id] ?? 0) / Math.max(1e-6, this.need(g, mem)); return dd >= 1 ? T.stockItem(g.name, dd) : ""; }).filter(Boolean); haus[bid] = items.length ? items.join(" · ") : T.noGoods; }
    this.viewCache = {
      kasse: Math.round(s.treasury), ruecklage: Math.round(this.ruecklage()), year: book(y), lastYear: book(py),
      unterhaltJahr: Math.round(this.upkeepYear()),
      anlagen: works.map((w) => ({ id: w.id, name: w.name, cond: r2(this.cond(w.id)), lvl: this.lvlOf(w.id), bau: this.bauOf(w.id), jahr: Math.round(this.upkeep(w)), rep: this.cond(w.id) < 0.98 ? this.repairCost(w.id) : 0 })).sort((a, b) => a.cond - b.cond),
      lord: { name: this.lordName(), favour: r2(L.favour), streak: L.streak, refusals: L.refusals, privileges: L.privileges.map((id) => PRIVILEGIEN.find((p) => p.id === id)?.name ?? id),
        due: L.due ? { amount: L.due.amount, deadline: L.due.deadline, stage: L.due.stage, reason: L.due.reason } : undefined, nextDay: L.nextDemand, soldiers: L.soldiers?.n ?? 0,
        history: L.history.slice(-6).reverse().map((h) => ({ y: h.y, amount: Math.round(h.amount), paid: Math.round(h.paid), how: h.how })), envoy: this.ag(L.envoy?.id)?.info.id },
      feste: this.feste.slice(-6).reverse().map((f) => ({ name: FEST.get(f.kind)?.name ?? f.kind, day: f.day, cost: f.cost, pracht: f.pracht })), plan: this.plan ? { name: FEST.get(this.plan.kind)?.name ?? this.plan.kind, day: Math.floor(this.plan.at / MINUTES_PER_DAY) } : undefined,
      stiftungen: Object.entries(this.stiftungen).map(([id, day]) => ({ id, name: STIFT.get(id)?.name ?? id, day })), armenFonds: Math.round(this.armenFonds),
      konsum, konsumJahr: Math.round((y["konsum_karawane"] ?? 0) + (y["konsum_kraemer"] ?? 0)), abfluss: Math.round((y["konsum_karawane"] ?? 0) + (y["kraemer_einkauf"] ?? 0)), knapp: n ? r2(out / n) : 0, gewohnheiten: Object.entries(habits).map(([g, c]) => ({ name: K.get(g)?.name ?? g, n: c })),
      kraemer: this.ag(this.kraemer?.id) ? { id: this.kraemer!.id, name: this.ag(this.kraemer!.id)!.info.name, stock: Math.round(Object.values(this.kraemer!.stock).reduce((a, b) => a + b, 0)) } : undefined,
      haus,
      fx: { wear: Object.fromEntries(works.map((w) => [w.id, r2(this.cond(w.id))])), stift: Object.keys(this.stiftungen), fest: this.feste.length && this.day() - this.feste[this.feste.length - 1]!.day <= 1 ? this.feste[this.feste.length - 1]!.kind : undefined, soldiers: L.soldiers?.n ?? 0 },
    };
    return this.viewCache;
  }
  detail(a: Agent): { geld?: { haus?: string; vorlieben?: string; gewohnheit?: string; besitz?: string; gast?: string } } {
    if (!this.enabled) return {};
    const o: { haus?: string; vorlieben?: string; gewohnheit?: string; besitz?: string; gast?: string } = {};
    if (this.isGuest(a)) o.gast = T.guest(this.lord);
    const st = this.haus[a.info.homeId];
    if (st) { const items = VERBRAUCH.filter((g) => (st[g.id] ?? 0) >= 0.5).map((g) => g.name); if (items.length) o.haus = items.join(", "); }
    const likes = KONSUM.filter((g) => this.like(a, g.id) >= 0.6 && g.id !== "salz" && g.id !== "kerzen").map((g) => g.name);
    if (likes.length) o.vorlieben = likes.slice(0, 4).join(", ");
    const hb = Object.entries(this.habit[a.info.id] ?? {}).filter(([, v]) => v > 0.35).sort((x, y) => y[1] - x[1]).map(([g, v]) => `${K.get(g)?.name ?? g} (${v > 0.7 ? T.habitStrong : T.habitMild})`);
    if (hb.length) o.gewohnheit = hb.join(", ");
    const ow = Object.entries(this.owned[a.info.id] ?? {}).map(([g, q]) => `${K.get(g)?.name ?? g}${q < 0.3 ? " " + T.worn : ""}`);
    if (ow.length) o.besitz = ow.join(", ");
    return Object.keys(o).length ? { geld: o } : {};
  }
  personaLine(a: Agent): string | undefined {
    const d = this.detail(a).geld;
    if (!d) return undefined;
    const p: string[] = [];
    if (d.gast) p.push(T.personaGuest(d.gast));
    if (d.gewohnheit) p.push(T.personaHabit(d.gewohnheit));
    if (d.besitz) p.push(T.personaWears(d.besitz));
    const so = this.lord.soldiers;
    if (so?.hosts.includes(a.info.id)) p.push(T.personaHosts(this.lord));
    return p.length ? p.join(". ") + "." : undefined;
  }
  headline(text: string): string | undefined {
    for (const h of T.headlines) if (h.re.test(text) && (!h.and || h.and.test(text))) return h.head;
    return undefined;
  }
  /** items for the monthly / yearly report */
  berichtItems(fromDay: number, toDay: number): Record<string, { text: string; tag: "neu" | "plus" | "minus" | "info" | "weg"; prio?: number; short?: string }[]> {
    const out: Record<string, { text: string; tag: "neu" | "plus" | "minus" | "info" | "weg"; prio?: number; short?: string }[]> = {};
    if (!this.enabled) return out;
    const push = (sec: string, x: { text: string; tag: "neu" | "plus" | "minus" | "info" | "weg"; prio?: number; short?: string }) => (out[sec] ??= []).push(x);
    for (const e of this.log) if (e.day >= fromDay && e.day <= toDay) push(e.sec, { text: e.text, tag: e.tag, prio: e.prio, short: e.text.replace(/\*\*/g, "").split(/[–(:]/)[0]!.trim() });
    const v = this.view();
    if (!v) return out;
    // period sums from the yearly ledger (whole year if the period is a year; else the current year so far)
    const yr = Math.floor(toDay / DAYS_PER_YEAR) + 1, o = this.years[String(yr)] ?? {};
    const yearly = toDay - fromDay > 200;
    const f = (k: string) => Math.round(o[k] ?? 0);
    push("wirtschaft", { text: T.reportTreasury(yearly, f("aus_unterhalt"), f("aus_reparatur"), f("aus_zins") + f("aus_strafe"), f("aus_fest"), f("aus_stiftung")), tag: "info", prio: yearly ? 3 : 1 });
    const kons = f("konsum_karawane") + f("konsum_kraemer");
    if (kons > 0) push("wirtschaft", { text: T.reportGoods(kons, f("konsum_karawane"), f("konsum_kraemer"), Math.round(v.knapp * 100), v.gewohnheiten), tag: "info", prio: 1 });
    const bad = v.anlagen.filter((a) => a.cond < 0.6);
    if (bad.length) push("bauten", { text: T.reportBad(bad.map((a) => ({ name: a.name, pct: Math.round(a.cond * 100) }))), tag: "minus", prio: 2 });
    if (v.lord.due) push("rat", { text: T.reportOpenRent(v.lord.name, v.lord.due.amount, v.lord.soldiers), tag: "minus", prio: 3 });
    return out;
  }
  /** numbers for the offline test runner */
  testRow(): Record<string, unknown> {
    const y = this.years[String(this.s.year())] ?? {}, f = (k: string) => Math.round(y[k] ?? 0);
    const conds = Object.values(this.anlagen).map((a) => a.cond);
    return {
      g_unterhalt: f("aus_unterhalt"), g_rep: f("aus_reparatur"), g_zins: f("aus_zins"), g_strafe: f("aus_strafe"), g_fest: f("aus_fest"), g_stift: f("aus_stiftung"),
      g_konsum: f("konsum_karawane") + f("konsum_kraemer"), g_kons_k: f("konsum_karawane"), g_kraemer: f("konsum_kraemer"), g_kr_ein: f("kraemer_einkauf"), g_festleute: f("fest_leute"),
      g_feste: f("feste"), g_verweigert: this.stats["verweigert"] ?? 0, g_pfaend: this.stats["pfaendungen"] ?? 0, g_einq: this.stats["einquartierung"] ?? 0, g_feilsch: this.stats["gefeilscht"] ?? 0,
      g_priv: this.lord.privileges.join(","), g_favour: r2(this.lord.favour), g_condMin: conds.length ? r2(Math.min(...conds)) : 1, g_condAvg: conds.length ? r2(conds.reduce((a, b) => a + b, 0) / conds.length) : 1,
      g_stiftungen: Object.keys(this.stiftungen).join(","), g_ein: Math.round(Object.entries(y).filter(([k]) => k.startsWith("ein_")).reduce((n, [, v]) => n + v, 0)),
      g_aus: Math.round(Object.entries(y).filter(([k]) => k.startsWith("aus_")).reduce((n, [, v]) => n + v, 0)), g_habit: Object.keys(this.habit).length,
    };
  }
  finalReport() { return { years: this.years, stats: this.stats, lord: this.lord, feste: this.feste, stiftungen: this.stiftungen, anlagen: this.anlagen }; }

  // ================================================================== persistence
  save(): GeldSave {
    return { v: 1, anlagen: this.anlagen, lord: this.lord, feste: this.feste, plan: this.plan, festUntil: this.festUntil, festMood: this.festMood, stiftungen: this.stiftungen, armenFonds: this.armenFonds,
      lastFestAsk: this.lastFestAsk, lastStiftAsk: this.lastStiftAsk, haus: this.haus, habit: this.habit, owned: this.owned, kraemer: this.kraemer, preis: this.preis, years: this.years, stats: this.stats, log: this.log, snap: this.snap };
  }
  load(d?: Partial<GeldSave>) {
    if (!d) {
      // old save: works in good repair, a new liege lord, first demand at the next Martinmas, empty larders
      this.lord = this.newLord();
      this.lord.nextDemand = this.nextDemandDay(this.day());
      return;
    }
    Object.assign(this, {
      anlagen: d.anlagen ?? {}, lord: { ...this.newLord(), ...(d.lord ?? {}) }, feste: d.feste ?? [], plan: d.plan, festUntil: d.festUntil ?? -1, festMood: d.festMood ?? 0, stiftungen: d.stiftungen ?? {},
      armenFonds: d.armenFonds ?? 0, lastFestAsk: d.lastFestAsk ?? -99, lastStiftAsk: d.lastStiftAsk ?? -999, haus: d.haus ?? {}, habit: d.habit ?? {}, owned: d.owned ?? {}, kraemer: d.kraemer,
      preis: d.preis ?? {}, years: d.years ?? {}, stats: d.stats ?? {}, log: d.log ?? [], snap: d.snap,
    });
    if (this.lord.envoy && !this.s.agents.get(this.lord.envoy.id)?.alive) this.lord.envoy = undefined;
    for (const a of Object.values(this.anlagen)) a.lvl ??= 1;
    this.viewCache = undefined;
  }
}
