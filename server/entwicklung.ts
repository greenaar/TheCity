// TheCity — "Development": the village develops faster (server/entwicklung.ts, class Entwicklung, sim.entw).
//
//  1. Knowledge tree: levers (mult/moodAdd) from the known laws of the knowledge tree (server/wissensbaum.ts) and the
//     finished major projects; eras from the discoveries; chronicle "New knowledge opens …".
//  2. The village council invests: major projects (ext motions "entw_projekt" to the council from drama.ts), built by real
//     workers (communal labour for pay from the treasury, volunteers in their free time), material from the village store.
//  3. Apprentices from 12 (life.ts, age from TUNING.lehrAb): school in the morning, the master in the afternoon, half output.
//  4. Strangers from outside: caravans, travelling scholars, journeymen visit the village as real guests; trade in both
//     directions (villagers sell their own produce, market toll into the treasury, haggling, fraud, smuggling),
//     hints about new knowledge (and rumours), sometimes someone stays.
//  5. Town charter: from TUNING.stadtPop inhabitants and era ≥ 3 the council votes; then mayoral election, offices,
//     conflicts, town hall/market/wall as new projects.
// Without AI, rules decide; with AI the module asks Jeff (askNoul) for some sales and for staying.
// Hooks in shared files are marked with [Development].
import { KASSE } from "./kasse.ts"; // [Mutual fund]
import { DAYS_PER_YEAR, MINUTES_PER_DAY, type Building, type ChronicleEntry, type EntwView, type GateName, type GodEvent, type Job } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import { clamp, r2 } from "./rng.ts";
import { readFileSync } from "node:fs"; // [Farmstead]
import { join } from "node:path"; // [Farmstead]
import { HYP, HYPS, convinced, prereqsMet, type Hyp } from "./knowledge.ts";
import { ERAS, LEVER_DE, PROJECT, PROJECTS, TREE, TUNING, type Lever, type ProjectDef, type TreeHyp } from "./wissensbaum.ts";
import { WHEN, whenName } from "./gesetze.ts"; // [Knowledge]
const TREE_BY = new Map(TREE.map((h) => [h.id, h]));
import { JOB_LABEL, STRANGER_SURNAMES } from "./speech.ts";
import { persona } from "./ai/persona.ts";
import { GREAT } from "./grosswerk.ts"; // [Great works]
import { T } from "./text/entwicklung.ts";
import { T as SIM_T } from "./text/sim.ts";

type Task = Parameters<Sim["assign"]>[1];
interface Pt { x: number; y: number }

export const ENTW_GODS: GodEvent[] = ["entw_karawane", "entw_entdeckung", "entw_projekt", "entw_stadtrecht"];

const HOF = { keepOff: 4, siteOff: 6, minRoom: 40 }; // [Farmstead] fields keep 4 tiles off houses; farmstead 6 tiles off; needs room for ~40 fields
interface Proj { id: string; done: number; need: number; started: number; bid?: string; miss: Record<string, number>; by?: string; lastMsg: number }
type VisitKind = "haendler" | "gelehrter" | "geselle";
interface Visit {
  kind: VisitKind; name: string; from: string; ids: string[]; leader: string; arrived: number; until: number;
  /** trader demand factor per good (1 = normal) */
  demand: Record<string, number>; sold: Record<string, number>; bought: Record<string, number>;
  taler: number; zoll: number; cheat: number; caught: number; smuggled: number; ideas: string[]; staying?: string; wagons: number; /** [Neighbours] id of the town they come from */ town?: string;
}
interface Stadt { since: number; mayor?: string; mayorSince?: number; nextElection: number; offices: Record<string, string>; elder?: string }
interface LogE { day: number; sec: "wissen" | "bauten" | "wirtschaft" | "volk" | "aemter" | "rat"; text: string; tag: "neu" | "plus" | "minus" | "info" | "weg"; prio?: number }

export interface EntwSave {
  v: 1; seen: string[]; discDay: Record<string, number>; era: number; eraDay: Record<string, number>;
  hints: Record<string, number>; ripe?: Record<string, number>; projects: Proj[]; built: Record<string, number>; builtDay: Record<string, number>;
  asked: Record<string, number>; rejected: Record<string, number>; zoll: number; nextCaravan: number; visit?: Visit; hofMig?: boolean;
  visits: { kind: VisitKind; name: string; day: number; taler: number; zoll: number; stayed?: string }[];
  years: Record<string, Record<string, number>>; stadt?: Stadt; stats: Record<string, number>; log: LogE[]; former: string[];
}

/** what each trade can sell to travelling traders (goods of the village store) */
const PRODUCES: Partial<Record<Job, string[]>> = {
  farmer: ["korn", "gemuese"], baker: ["brot"], miller: ["mehl"], weaver: ["tuch", "wolle"], smith: ["werkzeug", "naegel", "spiesse"],
  glassmaker: ["glas"], brickmaker: ["ziegel"], limeburner: ["kalk"], tanner: ["leder"], hunter: ["fleisch"], carpenter: ["bretter"], potter: ["keramik"], // [Craft]
  charcoaler: ["holzkohle"], woodcutter: ["holz"], healer: ["kaese"],
};
/** base price per unit (coins) that traders pay */
const PRICE: Record<string, number> = {
  korn: 0.3, gemuese: 0.25, brot: 0.8, mehl: 0.45, tuch: 5, wolle: 1.2, werkzeug: 8, naegel: 0.1, spiesse: 3.5, glas: 6, ziegel: 0.9,
  kalk: 1.1, leder: 4.5, fleisch: 0.9, bretter: 1.3, holzkohle: 0.5, holz: 0.4, kaese: 1, eisen: 4, keramik: 2.2, mus: 1.4, obst: 0.4,
};
const GOOD_DE = T.goods;
/** good with a count; countable goods take their singular for 1 */
/** a good in the plural, for other modules */
export const goodName = (g: string) => GOOD_DE[g] ?? g;
const goodN = (g: string, n: number) => (n === 1 && T.goodsOne[g]) || GOOD_DE[g] || g;
const ORIGINS = T.origins;
const BAU_JOBS: Job[] = ["farmer", "woodcutter", "carpenter", "brickmaker", "limeburner", "miner", "charcoaler", "hunter", "weaver", "watchman"];

export class Entwicklung {
  seen: string[] = [];
  discDay: Record<string, number> = {};
  era = 1;
  eraDay: Record<string, number> = {};
  hints: Record<string, number> = {};
  /** day on which a law of the knowledge tree became noticeable */
  ripe: Record<string, number> = {};
  projects: Proj[] = [];
  built: Record<string, number> = {};
  builtDay: Record<string, number> = {};
  asked: Record<string, number> = {};
  rejected: Record<string, number> = {};
  zoll = TUNING.zollStart;
  nextCaravan = -1;
  visit?: Visit;
  hofMig = false; // [Farmstead] one-time cleanup of fields between the houses done
  visits: EntwSave["visits"] = [];
  years: Record<string, Record<string, number>> = {};
  stadt?: Stadt;
  stats: Record<string, number> = {};
  log: LogE[] = [];
  /** ids of former visitors who stayed (migrants) */
  former: string[] = [];
  /** switch for comparison runs */
  enabled = true;
  private cache?: { T: number; m: Partial<Record<Lever, number>>; laune: number };
  private registered = false;
  private viewCache?: EntwView; private viewAt = -1;
  private lastDiscCheck = -1;
  /** [Visuals2] running inauguration of a finished project (not saved: it lasts ~1.5 village hours) */
  private fest?: { id: string; x: number; y: number; from: number; until: number; ids: string[]; called?: boolean };

  constructor(private s: Sim) {}

  // ================================================================== helpers
  private get r() { return this.s.rng; }
  private day() { return this.s.dayAbs(); }
  private cnt(k: string, n = 1) { this.stats[k] = (this.stats[k] ?? 0) + n; }
  private ycnt(k: string, n = 1) { const y = String(this.s.year()); const o = (this.years[y] ??= {}); o[k] = (o[k] ?? 0) + n; this.cnt(k, n); }
  private name(a: Agent) { return a.info.name; }
  private er(a: Agent) { return T.he(a.info.sex === "f"); }
  private ag(id?: string) { const a = id ? this.s.agents.get(id) : undefined; return a?.alive ? a : undefined; }
  private adults(min = 18) { return this.s.living().filter((a) => this.s.age(a) >= min && a.info.job !== "child" && !this.isVisitor(a)); }
  private byKind(k: string) { return this.s.buildings.find((b) => b.kind === k); }
  private addLog(sec: LogE["sec"], text: string, tag: LogE["tag"] = "info", prio = 2) { this.log.push({ day: this.day(), sec, text, tag, prio }); if (this.log.length > 160) this.log.shift(); this.viewCache = undefined; }
  private chron(kind: ChronicleEntry["kind"], text: string, ids: string[], all = false) {
    this.s.addChron(kind, text, ids, 6);
    if (all) { const e = this.s.chronicle[this.s.chronicle.length - 1]; if (e) for (const a of this.s.living()) this.s.learn(a, e.id); }
    this.viewCache = undefined;
  }
  private jobName(j: Job, a?: Agent) { const m = JOB_LABEL[j] ?? j; return a?.info.sex === "f" ? T.femaleJob(m) : m; }
  isVisitor(a: Agent) { return (!!this.visit?.ids.includes(a.info.id) && this.visit.staying !== a.info.id) || !!this.s.geld?.isGuest(a); /* [Money] the lord's envoy */ }
  private dr() { return this.s.drama; }

  // ================================================================== 1. levers from knowledge + built projects
  /** laws of the knowledge tree that are in effect (a living villager knows them, or they stand in the Collegium's book) */
  activeLaws(): string[] {
    const known = this.s.know.knownLaws();
    return TREE.filter((h) => h.truth && (known.has(h.id) || this.s.gilden?.inBook(h.id))).map((h) => h.id);
  }
  private act?: Set<string>;
  /** [Knowledge] is this law in effect? (looked up once an hour, like the levers) */
  law(id: string): boolean { if (!this.busy && (!this.cache || !this.act || this.s.T - this.cache.T >= 60)) this.recalc(); return !!this.act?.has(id); }
  /** set while the levers are being worked out: what modules ask meanwhile must not start it again */ private busy = false;
  /** something changed: work the levers out anew */ forget() { this.cache = undefined; }
  /** [Knowledge] how much rarer known laws make a hardship (1 = not at all) */
  soften(g: GateName): number { if (!this.busy && (!this.cache || this.s.T - this.cache.T >= 60)) this.recalc(); return this.soft[g] ?? 1; }
  private soft: Partial<Record<GateName, number>> = {};
  /** [Knowledge] discovered laws without those of gesetze.ts */
  baseLaws(): number { return this.s.discovered.filter((id) => !TREE_BY.get(id)?.extra).length; }
  /** [Knowledge] can anybody in this village think of it: everything it builds on is discovered, and what it is about exists */
  canThink(h: Hyp | undefined): boolean { return prereqsMet(h, this.s.discovered) && (!(h as TreeHyp).when || WHEN[(h as TreeHyp).when!](this.s)); }
  private recalc() {
    const m: Partial<Record<Lever, number>> = {};
    let laune = 0; this.busy = true; this.act = new Set(this.enabled ? this.activeLaws() : []); this.soft = {};
    const apply = (mods?: Partial<Record<Lever, number>>, n = 1) => {
      if (!mods) return;
      for (const [k, v] of Object.entries(mods) as [Lever, number][]) {
        if (k === "laune") laune += v * n;
        else m[k] = (m[k] ?? 1) * Math.pow(v, n);
      }
    };
    if (this.enabled) {
      for (const id of this.act) { const h = TREE_BY.get(id); apply(h?.mods); for (const [g, v] of Object.entries(h?.soft ?? {}) as [GateName, number][]) this.soft[g] = (this.soft[g] ?? 1) * v; }
      for (const [id, n] of Object.entries(this.built)) { const p = PROJECT.get(id); if (p && n > 0) apply(p.mods, (this.s.geld?.eff(id) ?? 1) * (this.s.geld?.lvlFactor(id) ?? 1)); } // [Money] decayed works help less; extended works help more
      for (const mm of [...this.s.fremde.mods(), ...this.s.rivale.mods(), ...this.s.heiler.mods(), ...this.s.gefaehrten.mods(), ...this.s.grabung.mods(), ...this.s.erfinder.mods(), ...this.s.heilige.mods(), ...this.s.wasserbau.mods(), ...this.s.museum.mods(), ...this.s.therme.mods(), ...this.s.musik.mods(), ...this.s.mode.mods(), ...this.s.garten.mods(), ...this.s.eremit.mods(), ...this.s.kaffee.mods(), ...this.s.akademie.mods(), ...this.s.wetterwarte.mods(), ...this.s.kutsche.mods(), ...this.s.alchemie.mods(), ...this.s.maler.mods(), ...this.s.maschine.mods(), ...this.s.falken.mods(), ...this.s.eisenbahn.mods(), ...this.s.gaslicht.mods(), ...this.s.theater.mods(), ...this.s.kasse.mods(), ...this.s.telegraf.mods(), ...this.s.photo.mods(), ...this.s.ballspiel.mods(), ...this.s.hotel.mods(), ...this.s.imker.mods(), ...this.s.zoo.mods(), ...this.s.strom.mods(), ...this.s.kaeserei.mods(), ...this.s.biber.mods(), ...this.s.seife.mods(), ...this.s.saline.mods(), ...this.s.papiermuehle.mods(), ...this.s.glocke.mods(), ...this.s.spielzeug.mods(), ...this.s.telefon.mods(), ...this.s.kino.mods(), ...this.s.tram.mods(), ...this.s.lauben.mods(), ...this.s.barbier.mods(), ...this.s.radio.mods(), ...this.s.auto.mods(), ...this.s.tischler.mods(), ...this.s.badestelle.mods(), ...this.s.eiskeller.mods(), ...this.s.zahn.mods(), ...this.s.flieger.mods(), ...this.s.konditorei.mods(), ...this.s.leihbuch.mods(), ...this.s.stadtpark.mods(), ...this.s.riesenrad.mods(), ...this.s.seilbahn.mods(), ...this.s.backofen.mods(), ...this.s.uhrmacher.mods(), ...this.s.palmenhaus.mods(), ...this.s.redaktion.mods(), ...this.s.raddampfer.mods(), ...this.s.scheuchen.mods(), ...this.s.eiswagen.mods(), ...this.s.tierarzt.mods(), ...this.s.detektei.mods(), ...this.s.skihuette.mods(), ...this.s.erdbau.mods(), ...this.s.altbauhof.mods(), ...this.s.natur.mods(), ...this.s.verbund.mods(), ...this.s.wueste.mods(), ...this.s.rast.mods(), ...this.s.kueste.mods(), ...this.s.gebirge.mods(), ...this.s.weite.mods(), ...this.s.tiefwald.mods(), ...this.s.vermesser.mods(), ...this.s.hangbuehne.mods(), ...this.s.rohrpost.mods(), ...this.s.schokofabrik.mods(), ...this.s.fundbuero.mods(), ...this.s.storchennest.mods(), ...this.s.wasserturm.mods(), ...this.s.bildhauer.mods(), ...this.s.irrgarten.mods(), ...this.s.kinderstube.mods(), ...this.s.signalturm.mods(), ...this.s.kaufhaus.mods(), ...this.s.sternwarte.mods(), ...this.s.waschtag.mods(), ...this.s.stege.mods()]) apply(mm); // [Newcomers] [Rival town] [Medicine]
      for (const mm of this.s.geld?.leverMods() ?? []) apply(mm); // [Money] privileges of the liege lord, endowments
      // goods with an effect: leather straps make tools last; a market town attracts people
      if ((this.s.economy?.stock().leder ?? 0) >= 5) m.werkzeug = (m.werkzeug ?? 1) * 0.92;
      if (this.stadt) { m.karawane = (m.karawane ?? 1) * 1.3; m.zuzug = (m.zuzug ?? 1) * 1.5; }
    }
    this.cache = { T: this.s.T, m, laune }; this.busy = false;
  }
  /** multiplier for a lever (1 = unchanged) */
  mult(l: Lever): number {
    if (!this.cache || this.s.T - this.cache.T >= 60) this.recalc();
    return this.cache!.m[l] ?? 1;
  }
  moodAdd(): number { if (!this.cache || this.s.T - this.cache.T >= 60) this.recalc(); return Math.min(0.06, this.cache!.laune); }
  /** observation boost for a law a traveller has hinted at */
  /** [Sky] watching the sky makes people think */
  nudge(id: string, days = 60) { this.hints[id] = Math.max(this.hints[id] ?? -1, this.day() + days); }
  hint(id: string): number { return (this.hints[id] ?? -1) >= this.day() ? 3 : 1; }
  /** [Horses] a traveller has seen something new: people look more closely at one law they do not know yet */
  inspire() { const L = TREE.filter((h) => h.truth && !this.s.discovered.includes(h.id) && this.hint(h.id) === 1).sort((a, b) => (a.tier ?? 1) - (b.tier ?? 1)).slice(0, 4); if (L.length) this.hints[this.r.pick(L).id] = this.day() + 90; }
  /** may villagers notice this law yet? (tier 1 and superstitions always; true laws of higher tiers once ripe) */
  isRipe(id: string): boolean {
    if (!this.enabled) return true;
    const h = TREE_BY.get(id);
    return !h || !h.truth || h.tier <= 1 || this.ripe[id] !== undefined;
  }
  private dailyRipen(d: number) {
    const s = this.s, r = this.r, f = Math.sqrt(this.mult("forschung")); // research helps, but sub-linearly
    for (const h of TREE) {
      if (!h.truth || this.ripe[h.id] !== undefined || s.discovered.includes(h.id) || !this.canThink(h)) continue;
      const days = h.reif ?? TUNING.reifTage[h.tier] ?? 800;
      const near = h.id === "kielschiff" && s.map.land === "coast" ? 2 : h.id === "dampfdruck" ? 2.5 /* [Steam] whoever has a workshop tinkers with kettles */ : 1; // [Harbour] who lives by the sea thinks about ships
      if (r.chance(clamp(f * near * this.hint(h.id) / days))) { this.ripe[h.id] = d; this.cnt("gereift"); }
    }
  }
  /** production factor of a worker for economy.work (task kind eco_*) */
  workMult(a: Agent, kind: string): number {
    if (!this.enabled) return 1;
    const lever: Record<string, Lever> = { eco_field: "acker", eco_mill: "muehle", eco_bake: "backen", eco_wood: "holz", eco_saw: "saege", eco_weave: "weben", eco_stall: "vieh", eco_wool: "vieh", eco_brick: "ziegel", eco_lime: "kalk", eco_glass: "glas" };
    const l = lever[kind];
    return (l ? this.mult(l) : 1) * this.mult("fleiss") * this.youthFactor(a);
  }
  /** young apprentices work only part of the time and less skilled */
  youthFactor(a: Agent): number {
    const ap = a.life?.apprentice;
    if (!ap) return 1;
    const age = this.s.age(a);
    return age < 15 ? TUNING.lehrJung : age < 17 ? TUNING.lehrMid : 1;
  }
  /** extra protection at night (lanterns, wall) for life.nightWatch() */
  nightBonus(): number { return clamp((1 - this.mult("nacht")) * 0.5, 0, 0.3); }

  // ================================================================== eras
  private trueDiscovered() { return this.s.discovered.filter((id) => HYP.get(id)?.truth).length; }
  private eraFor(): number {
    const n = this.baseLaws(), d = this.s.discovered;
    let e = 1;
    for (const er of ERAS) {
      if (n < er.laws || !(er.key ?? []).every((k) => d.includes(k))) break;
      if (er.n >= 6 && !this.stadt) break;
      e = er.n;
    }
    return e;
  }
  checkDiscoveries() {
    const s = this.s;
    for (const id of s.discovered) {
      if (this.seen.includes(id)) continue;
      this.seen.push(id);
      this.discDay[id] = this.day();
      const h = HYP.get(id) as (typeof TREE)[number] | undefined;
      if (!h?.truth) continue;
      this.ycnt("entdeckungen");
      const tree = TREE.find((t) => t.id === id);
      if (tree?.unlock) {
        const next = TREE.filter((t) => t.truth && t.requires.includes(id) && this.canThink(t)).map((t) => t.short);
        const projs = PROJECTS.filter((p) => p.needs?.includes(id)).map((p) => p.name);
        this.chron("discovery", T.discoveryNews(tree.unlock, projs, next), [], false);
        this.addLog("wissen", T.discoveryLog(tree.short, tree.unlock), "neu", 4);
      }
      this.cache = undefined; if (id === "blutkreis") for (const a of s.living()) { const i = a.ideas.aderlass; if (i) i.conf = Math.min(i.conf, -0.3); } // [Knowledge] nobody needs bloodletting any more
    }
    const e = this.eraFor();
    if (e > this.era) {
      for (let k = this.era + 1; k <= e; k++) {
        const er = ERAS[k - 1]!;
        this.eraDay[String(k)] = this.day();
        this.chron("festival", T.eraDawns(er.name, er.desc), [], true);
        this.addLog("wissen", T.eraLog(er.name), "neu", 5);
        for (const a of this.r.shuffle(this.s.living()).slice(0, 25)) if ((a.beliefs.Neues ?? 0) > 0) this.s.setEmotion(a, "joy", 0.5);
      }
      this.era = e;
      this.cnt("eras");
    }
  }

  // ================================================================== step / daily
  step() {
    if (!this.enabled) return;
    const q = Math.floor(this.s.T / 60);
    if (q !== this.lastDiscCheck) { this.lastDiscCheck = q; if (this.s.discovered.length !== this.seen.length) this.checkDiscoveries(); }
  }
  daily() {
    if (!this.hofMig) { this.hofMig = true; this.hofMigrate(); } // [Farmstead]
    if (!this.enabled) return;
    this.register();
    const d = this.day();
    this.checkDiscoveries();
    for (const [k, v] of Object.entries(this.hints)) if (v < d) delete this.hints[k];
    this.dailyRipen(d);
    this.dailyProjects(d);
    this.dailyVisitors(d);
    this.dailyStadt(d);
    this.dailyApprentices(d);
    this.viewCache = undefined;
  }

  // ================================================================== 2. Major projects
  private register() {
    const dr = this.dr();
    if (this.registered || !dr?.extMotions) return;
    this.registered = true;
    dr.extMotions["entw_projekt"] = {
      text: (q) => {
        const p = PROJECT.get(q.arg ?? "")!;
        const mat = Object.entries(p.mat).map(([g, n]) => `${n} ${goodN(g, n)}`).join(", ");
        const by = this.ag(q.by);
        return T.projectMotion({ what: p.what, taler: p.taler, mat, name: p.name, treasury: Math.round(this.s.treasury), benefit: p.benefit, by: by ? this.name(by) : undefined });
      },
      lean: (a, q) => this.projectLean(a, PROJECT.get(q.arg ?? "")),
      apply: (q, pass) => this.projectVote(q.arg ?? "", pass, q.by),
    };
    dr.extMotions["entw_zoll"] = {
      text: (q) => {
        const nv = this.zollStep(q.dir ?? 1);
        return T.zollMotion({ from: Math.round(this.zoll * 100), to: Math.round(nv * 100), up: (q.dir ?? 1) > 0, lastYear: Math.round(this.yearVal("zoll", 1)), treasury: Math.round(this.s.treasury) });
      },
      lean: (a, q) => (q.dir ?? 1) * ((a.beliefs.Teilen ?? 0) * 0.4 + (a.beliefs.Obrigkeit ?? 0) * 0.2 - (PRODUCES[a.info.job] ? 0.35 : 0) - (a.info.job === "merchant" ? 0.3 : 0) + (this.s.treasury < 300 ? 0.3 : -0.1)),
      apply: (q, pass) => { if (pass) this.zoll = this.zollStep(q.dir ?? 1); return ""; },
    };
    dr.extMotions["entw_stadtrecht"] = {
      text: () => T.stadtMotion({ fee: TUNING.stadtGebuehr, pop: this.pop(), era: ERAS[this.era - 1]!.name }),
      lean: (a) => 0.1 + (a.beliefs.Neues ?? 0) * 0.35 + (a.beliefs.Obrigkeit ?? 0) * 0.1 + (a.info.job === "merchant" || a.info.job === "innkeeper" ? 0.35 : 0) - (a.info.job === "farmer" ? 0.1 : 0)
        - (this.s.age(a) > 60 ? 0.25 : 0) - (this.s.know.haltung(a) === "hueter" ? 0.25 : 0) + (a.coins > 100 ? 0.1 : 0),
      apply: (_q, pass) => { if (pass) return this.grantStadt(false); this.rejected["stadtrecht"] = this.day(); return T.stadtRejected; },
    };
  }
  private zollStep(dir: number) { const st = TUNING.zollStufen; let i = st.findIndex((v) => Math.abs(v - this.zoll) < 1e-6); if (i < 0) i = 2; return st[clamp(i + dir, 0, st.length - 1)]!; }
  private yearVal(k: string, back = 0) { return this.years[String(this.s.year() - back)]?.[k] ?? 0; }
  private pop() { let n = 0; for (const a of this.s.agents.values()) if (a.alive && !this.isVisitor(a)) n++; return n; }

  projectLean(a: Agent, p?: ProjectDef): number {
    if (!p) return -0.3;
    const b = a.beliefs, t = a.info.temperament, s = this.s;
    const rich = a.coins > 300 ? 1 : a.coins > 80 ? 0.4 : 0;
    let v = 0.1 + (b.Neues ?? 0) * 0.3 + (b.Teilen ?? 0) * 0.2 - rich * 0.08 + (s.treasury > p.taler * 4 ? 0.25 : s.treasury < p.taler * 1.5 ? -0.2 : 0);
    const kids = s.living().some((k) => k.info.parents.includes(a.info.id) && s.age(k) < 14);
    switch (p.id) {
      case "felder": v += a.info.job === "farmer" ? 0.35 : 0.1; break;
      case "schulhaus": case "buecherei": v += (kids ? 0.3 : 0) + (a.info.job === "teacher" || a.info.job === "scholar" ? 0.4 : 0) - (s.know.haltung(a) === "hueter" ? 0.2 : 0); break;
      case "kornhaus": v += a.info.job === "farmer" || a.info.job === "miller" ? 0.3 : 0.1; break;
      case "wassermuehle": v += a.info.job === "miller" ? 0.5 : a.info.job === "carpenter" ? 0.3 : 0.05; break;
      case "saegewerk": case "wassersaege": case "gattersaege": v += a.info.job === "carpenter" || a.info.job === "woodcutter" ? 0.4 : 0.05; break;
      case "forsthaus": case "baumschule": v += (a.info.job === "woodcutter" || a.info.job === "hunter" ? 0.3 : 0) + (1 - Math.min(1, s.forst.stand())) * 0.8; break;
      case "gerberei": v += a.info.job === "hunter" || a.info.job === "smith" ? 0.3 : 0; break;
      case "badehaus": case "spital": case "wasserleitung": case "aquaedukt": /* [Mountains] */ case "latrinen": case "waschhaus": case "abfluss": /* [Water] */ v += t.anxiety * 0.3 + (a.info.job === "healer" ? 0.4 : 0) + (s.age(a) > 55 ? 0.15 : 0); break;
      case "laternen": case "stadtmauer": v += t.anxiety * 0.35 + (a.info.job === "watchman" ? 0.4 : 0) - (p.id === "stadtmauer" && a.info.job === "farmer" ? 0.25 : 0); break;
      case "marktplatz": case "steinbruecke": v += a.info.job === "merchant" ? 0.45 : 0.05; break;
      case "kirche2": case "kirche3": case "dom": v += (b.Glaube ?? 0) * 0.5 + (a.info.job === "priest" ? 0.6 : 0); break; // [Church]
      case "anleger": case "kahn": case "faehre": v += a.info.job === "merchant" || a.info.job === "hunter" ? 0.4 : 0.1; break; // [River]
      case "obstgarten": v += a.info.job === "farmer" ? 0.35 : 0.15; break; // [Craft]
      case "toepferei": v += a.info.job === "merchant" || a.info.job === "brickmaker" ? 0.35 : 0.1; break;
      case "brauhaus": case "wirtskueche": v += t.sociability * 0.35 + (a.info.job === "innkeeper" ? 0.4 : 0) - (a.info.job === "priest" ? 0.15 : 0); break; // [Table]
      case "hafen": case "leuchtturm": v += a.info.job === "merchant" ? 0.45 : 0.05 + t.curiosity * 0.25 - t.anxiety * 0.15; break; // [Harbour]
      case "tiefschacht": case "pumpwerk": v += a.info.job === "miner" || a.info.job === "smith" ? 0.45 : 0.05; break; // [Deep mine]
      case "gildenbank": v += a.info.job === "merchant" || a.coins > 150 ? 0.4 : -0.05; break; // [Lending]
      case "druckerei": v += t.curiosity * 0.35 + (a.info.job === "teacher" || a.info.job === "scholar" ? 0.4 : 0) - (s.know.haltung(a) === "hueter" ? 0.3 : 0); break; // [Printing]
      case "kloster": v += (b.Glaube ?? 0) * 0.6 + (a.info.job === "healer" || a.info.job === "scholar" ? 0.2 : 0) - (a.info.job === "farmer" ? 0.1 : 0); break; // [Monastery]
      case "hochschule": v += t.curiosity * 0.35 + (a.info.job === "teacher" || a.info.job === "scholar" ? 0.5 : 0) - (s.know.haltung(a) === "hueter" ? 0.25 : 0); break; // [School of thought]
      case "kelterei": case "weinberg": v += t.sociability * 0.3 + (["farmer", "innkeeper"].includes(a.info.job) ? 0.4 : 0.05) - (a.info.job === "priest" ? 0.1 : 0); break; // [Cellars]
      case "posthaus": v += t.sociability * 0.3 + (a.info.job === "merchant" ? 0.4 : 0.05); break; // [Post]
      case "museum": v += t.curiosity * 0.4 + (["teacher", "scholar"].includes(a.info.job) ? 0.4 : 0) - 0.05; break; // [Museum]
      case "musikpavillon": v += t.sociability * 0.4 + (s.musik.band.some((p) => p.id === a.info.id) ? 0.5 : 0) - 0.05; break; // [Band]
      case "faerberei": v += t.curiosity * 0.3 + (["weaver", "merchant"].includes(a.info.job) ? 0.5 : 0.05); break; // [Fashion]
      case "glashaus": v += t.curiosity * 0.35 + (["farmer", "glassmaker", "healer"].includes(a.info.job) ? 0.4 : 0.05); break; // [Gardens]
      case "berghuette": v += 0.1 + (["explorer", "merchant", "shepherd"].includes(a.info.job) ? 0.45 : 0) + t.curiosity * 0.2; break; // [Hermit]
      case "kaffeehaus": v += t.sociability * 0.25 + t.curiosity * 0.25 + (a.info.job === "innkeeper" ? -0.3 : ["merchant", "scholar", "teacher"].includes(a.info.job) ? 0.4 : 0); break; // [Coffee]
      case "akademie": v += t.curiosity * 0.4 + (["scholar", "teacher", "healer"].includes(a.info.job) ? 0.5 : -0.05); break; // [Academy]
      case "wetterwarte": v += 0.1 + (["farmer", "fisher", "shepherd"].includes(a.info.job) ? 0.45 : 0) + t.anxiety * 0.2; break; // [Weather house]
      case "kutschstation": v += t.curiosity * 0.3 + t.sociability * 0.15 + (["merchant", "innkeeper"].includes(a.info.job) ? 0.45 : 0); break; // [Coach]
      case "alchemie": v += t.curiosity * 0.45 - t.anxiety * 0.25 + (["healer", "potter", "glassmaker"].includes(a.info.job) ? 0.35 : 0.05); break; // [Alchemy]
      case "malstube": v += t.sociability * 0.2 + t.curiosity * 0.3 + (["weaver", "innkeeper"].includes(a.info.job) ? 0.2 : 0); break; // [Studio]
      case "maschinenhaus": v += t.curiosity * 0.35 - t.anxiety * 0.15 + (["miner", "miller", "carpenter", "smith", "merchant"].includes(a.info.job) ? 0.4 : 0); break; // [Steam]
      case "spritzenhaus": v += 0.1 + t.anxiety * 0.35 + (s.feuerwehr.crew.includes(a.info.id) ? 0.5 : 0); break; // [Fire crew]
      case "taubenhaus": v += t.curiosity * 0.25 + (["hunter", "shepherd", "farmer"].includes(a.info.job) ? 0.4 : 0.05); break; // [Working animals]
      case "bahnhof": v += t.curiosity * 0.4 - t.anxiety * 0.15 + (["miner", "merchant", "smith", "innkeeper"].includes(a.info.job) ? 0.45 : 0.05); break; // [Railway]
      case "gaswerk": v += t.curiosity * 0.3 + t.anxiety * 0.15 + (["merchant", "innkeeper", "smith"].includes(a.info.job) ? 0.3 : 0.05); break; // [Gas light]
      case "theater": v += t.sociability * 0.35 + t.curiosity * 0.25 + (["innkeeper", "teacher", "weaver"].includes(a.info.job) ? 0.25 : 0); break; // [Theatre]
      case "kassenhaus": v += a.info.conscience * 0.35 + t.anxiety * 0.25 + (s.age(a) > 50 ? 0.25 : 0); break; // [Mutual fund]
      case "telegrafenamt": v += t.curiosity * 0.4 + (["merchant", "teacher", "innkeeper"].includes(a.info.job) ? 0.35 : 0.05); break; // [Telegraph]
      case "fotoatelier": v += t.sociability * 0.2 + t.curiosity * 0.3 + (s.age(a) < 40 ? 0.1 : 0); break; // [Photographer]
      case "sportplatz": v += t.sociability * 0.3 + (s.age(a) < 35 ? 0.35 : 0); break; // [Ball club]
      case "hotel": v += (a.beliefs.Fremde ?? 0) * 0.3 + t.sociability * 0.2 + (["innkeeper", "merchant"].includes(a.info.job) ? 0.45 : 0.05); break; // [Grand hotel]
      case "imkerei": v += 0.05 + (["farmer", "shepherd", "innkeeper"].includes(a.info.job) ? 0.4 : 0.1) - t.anxiety * 0.1; break; // [Beekeeper]
      case "seifensiederei": v += 0.05 + a.info.conscience * 0.3 + (["tanner", "weaver", "healer"].includes(a.info.job) ? 0.3 : 0); break; // [Soap maker]
      case "saline": v += 0.1 + (["merchant", "innkeeper", "hunter", "explorer"].includes(a.info.job) ? 0.4 : 0.1); break; // [Salt works]
      case "papiermuehle": v += 0.05 + a.info.temperament.curiosity * 0.25 + (["scholar", "teacher", "miller"].includes(a.info.job) ? 0.35 : 0); break; // [Paper mill]
      case "glockengiesserei": v += a.info.temperament.sociability * 0.25 + (["priest", "smith"].includes(a.info.job) ? 0.5 : 0.05); break; // [Bell foundry]
      case "kaeserei": v += 0.05 + (["farmer", "shepherd", "innkeeper", "merchant"].includes(a.info.job) ? 0.4 : 0.1); break; // [Dairy]
      case "spielzeug": v += t.sociability * 0.2 + (kids ? 0.4 : 0.02); break; // [Toys]
      case "fernsprechamt": v += t.sociability * 0.4 + t.curiosity * 0.15 - t.anxiety * 0.15 + (["merchant", "innkeeper", "healer"].includes(a.info.job) ? 0.25 : 0); break; // [Telephone]
      case "kino": v += t.curiosity * 0.4 + t.sociability * 0.15 - t.anxiety * 0.1 + (s.photo.who === a.info.id ? 0.6 : 0); break; // [Moving pictures]
      case "kleingarten": v += 0.15 + (s.age(a) > 45 ? 0.3 : 0.05) + t.stubbornness * 0.15; break; // [Allotments]
      case "barbierstube": v += t.sociability * 0.4 + 0.05; break; // [Barber]
      case "sendehaus": v += t.curiosity * 0.4 + t.sociability * 0.2 - t.anxiety * 0.1; break; // [Radio]
      case "garage": v += t.curiosity * 0.4 - t.anxiety * 0.25 + (["merchant", "smith"].includes(a.info.job) ? 0.4 : 0); break; // [Motor car]
      case "tischlerei": v += t.sociability * 0.2 + (["carpenter", "woodcutter", "forester"].includes(a.info.job) ? 0.5 : 0.1); break; // [Furniture]
      case "badestelle": v += t.sociability * 0.4 - t.anxiety * 0.3 + (s.age(a) < 30 ? 0.3 : 0); break; // [Swimming hole]
      case "eiskeller": v += t.curiosity * 0.2 + 0.1 + (["innkeeper", "fisher", "hunter", "shepherd"].includes(a.info.job) ? 0.4 : 0); break; // [Ice house]
      case "zahnstube": v += (s.zahn.aches[a.info.id] !== undefined ? 1 : 0.15) - t.anxiety * 0.2; break; // [Dentist]
      case "konditorei": v += t.sociability * 0.3 + (kids ? 0.25 : 0.1) + (["baker", "miller"].includes(a.info.job) ? 0.3 : 0); break; // [Pastry shop]
      case "stadtpark": v += t.sociability * 0.35 + (kids ? 0.15 : 0) + (s.age(a) > 55 ? 0.3 : 0.05) - (a.info.job === "farmer" ? 0.15 : 0); break; // [Town park]
      case "sternwarte": v += t.curiosity * 0.5 - (a.info.job === "farmer" ? 0.15 : 0) + (["scholar", "mathematician", "teacher"].includes(a.info.job) ? 0.4 : 0); break; // [Observatory]
      case "kaufhaus": v += t.curiosity * 0.35 + (["merchant", "innkeeper", "weaver"].includes(a.info.job) ? 0.35 : 0) - (["elder", "priest"].includes(a.info.job) ? 0.15 : 0) + (kids ? 0.05 : 0.1); break; // [Department store]
      case "signalturm": v += t.anxiety * 0.4 + a.info.conscience * 0.2 + (["watchman", "merchant", "hunter"].includes(a.info.job) ? 0.35 : 0); break; // [Signal tower]
      case "kinderstube": v += a.info.conscience * 0.2 + t.sociability * 0.2 + (kids ? 0.6 : 0) - (["monk", "hunter"].includes(a.info.job) ? 0.15 : 0); break; // [Day nursery]
      case "irrgarten": v += t.curiosity * 0.45 - t.anxiety * 0.2 + (["farmer", "woodcutter"].includes(a.info.job) ? 0.15 : 0) + (s.age(a) < 30 ? 0.15 : 0); break; // [Hedge maze]
      case "springbrunnen": v += t.sociability * 0.4 + (["miner", "merchant", "innkeeper"].includes(a.info.job) ? 0.25 : 0) - (["farmer", "elder"].includes(a.info.job) ? 0.1 : 0); break; // [Sculptor and fountain]
      case "wasserturm": v += t.curiosity * 0.3 + a.info.conscience * 0.15 + (kids ? 0.2 : 0) + (["smith", "healer", "innkeeper"].includes(a.info.job) ? 0.3 : 0); break; // [Water tower]
      case "fundbuero": v += a.info.conscience * 0.35 + (s.age(a) > 55 ? 0.2 : 0) + (["weaver", "merchant"].includes(a.info.job) ? 0.15 : 0) - t.stubbornness * 0.1; break; // [Lost property]
      case "schokofabrik": v += 0.15 + t.sociability * 0.25 + (s.age(a) < 30 ? 0.25 : 0) + (["baker", "innkeeper", "merchant"].includes(a.info.job) ? 0.25 : 0); break; // [Chocolate factory]
      case "backofen": v += t.sociability * 0.4 + (["baker", "miller", "farmer"].includes(a.info.job) ? 0.3 : 0); break; // [Village oven]
      case "uhrturm": v += a.info.conscience * 0.3 - t.sociability * 0.1 + (["smith", "merchant", "teacher"].includes(a.info.job) ? 0.3 : 0); break; // [Clockmaker]
      case "palmenhaus": v += t.curiosity * 0.5 + (["farmer", "healer", "scholar"].includes(a.info.job) ? 0.3 : 0) - 0.05; break; // [Palm house]
      case "redaktion": v += t.curiosity * 0.4 - t.stubbornness * 0.1 + (["scholar", "teacher", "merchant"].includes(a.info.job) ? 0.3 : 0); break; // [Newspaper office]
      case "tierarztpraxis": v += a.info.conscience * 0.4 + (["farmer", "shepherd", "hunter"].includes(a.info.job) ? 0.35 : 0) - 0.05; break; // [Vet]
      case "detektei": v += t.curiosity * 0.5 + (["scholar", "teacher"].includes(a.info.job) ? 0.2 : 0) - 0.05; break; // [Detective]
      case "teehaus": v += t.sociability * 0.35 + (s.age(a) > 50 ? 0.15 : 0); break; // [Country]
      case "botanik": v += t.curiosity * 0.35 + (["healer", "scholar", "teacher"].includes(a.info.job) ? 0.35 : 0); break; // [Country]
      case "express": v += t.curiosity * 0.3 + (a.info.job === "merchant" ? 0.4 : 0); break; // [Country]
      case "karawanserei": v += t.curiosity * 0.4 + (["merchant", "innkeeper"].includes(a.info.job) ? 0.4 : 0) - t.anxiety * 0.15; break; // [Far trade]
      case "windmuehle": v += t.curiosity * 0.3 + (["miller", "farmer", "baker"].includes(a.info.job) ? 0.35 : 0); break; // [Plains]
      case "korbmacherei": v += a.info.conscience * 0.3 + (["weaver", "farmer", "merchant"].includes(a.info.job) ? 0.3 : 0); break; // [Deep forest]
      case "altbauhof": v += t.curiosity * 0.3 + (["carpenter", "merchant", "innkeeper"].includes(a.info.job) ? 0.3 : 0); break; // [Salvage yard]
      case "vermessung": v += a.info.conscience * 0.4 - t.stubbornness * 0.2 + (["scholar", "carpenter"].includes(a.info.job) ? 0.3 : 0); break; // [Surveyor]
      case "hangbuehne": v += t.sociability * 0.5 + (["innkeeper", "scholar"].includes(a.info.job) ? 0.2 : 0); break; // [Hillside stage]
      case "baggerhalle": v += t.curiosity * 0.4 - t.anxiety * 0.3 + (["smith", "miner"].includes(a.info.job) ? 0.3 : 0); break; // [Steam shovel]
      case "skihuette": v += t.curiosity * 0.4 - t.anxiety * 0.3 + (["innkeeper", "hunter", "carpenter"].includes(a.info.job) ? 0.3 : 0); break; // [Ski hill]
      case "rohrpost": v += t.curiosity * 0.4 - t.stubbornness * 0.1 + (["smith", "merchant", "scholar"].includes(a.info.job) ? 0.3 : 0); break; // [Tube mail]
      case "dampfersteg": v += t.curiosity * 0.4 - t.anxiety * 0.2 + (["innkeeper", "smith", "merchant"].includes(a.info.job) ? 0.3 : 0); break; // [Paddle steamer]
      case "seilbahn": v += t.curiosity * 0.4 - t.anxiety * 0.3 + (["innkeeper", "smith", "miner"].includes(a.info.job) ? 0.3 : 0); break; // [Cable car]
      case "riesenrad": v += t.curiosity * 0.45 - t.anxiety * 0.35 + (s.age(a) < 35 ? 0.25 : 0) + (["innkeeper", "merchant"].includes(a.info.job) ? 0.25 : 0); break; // [Ferris wheel]
      case "flugfeld": v += t.curiosity * 0.6 - t.anxiety * 0.3; break; // [Flying machine]
      case "remise": v += t.curiosity * 0.35 - t.anxiety * 0.1 + (["merchant", "smith", "innkeeper"].includes(a.info.job) ? 0.3 : 0.05); break; // [Tram]
      case "zoo": v += t.curiosity * 0.3 + t.sociability * 0.15 - t.anxiety * 0.15 + (kids ? 0.3 : 0); break; // [Little zoo]
      case "dynamo": v += t.curiosity * 0.4 - t.anxiety * 0.1 + (["smith", "innkeeper", "merchant"].includes(a.info.job) ? 0.35 : 0.05) - (s.gaslicht.who === a.info.id ? 0.9 : 0); break; // [Electric light]
      case "therme": v += 0.15 + (["healer", "innkeeper"].includes(a.info.job) ? 0.45 : 0) + (s.age(a) > 50 ? 0.2 : 0); break; // [Hot springs]
      case "erfinderhaus": v += t.curiosity * 0.45 - t.anxiety * 0.2 - (s.know.haltung(a) === "hueter" ? 0.2 : 0); break; // [Inventors]
      case "kanal": case "schleuse": case "fischteich": case "muehlteich": v += 0.1 + (["farmer", "miller", "fisher"].includes(a.info.job) ? 0.5 : 0) + (p.id === "kanal" && s.jahr.drought ? 0.4 : 0); break; // [Water works]
      case "kraeutergarten": v += t.anxiety * 0.25 + (a.info.job === "healer" ? 0.6 : 0.1); break; // [Medicine]
      case "rathaus": v += (b.Obrigkeit ?? 0) * 0.3 + (this.stadt?.mayor === a.info.id ? 0.6 : 0); break;
    }
    if (this.stadt?.mayor && this.stadt.mayor !== a.info.id) { const m = this.ag(this.stadt.mayor); if (m) v += (a.rel[m.info.id] ?? 0) * 0.25; } // the mayor's friends follow him
    return v;
  }
  private builtN(id: string) { return this.built[id] ?? 0; }
  projectOpen(p: ProjectDef): boolean {
    const s = this.s;
    if (this.projects.some((x) => x.id === p.id)) return false;
    if (this.builtN(p.id) >= (p.repeat ?? 1)) return false;
    if (p.needs && !p.needs.every((n) => s.discovered.includes(n))) return false;
    if (p.after && !p.after.every((x) => this.builtN(x) > 0)) return false;
    if (p.id === "schotterwege" && this.builtN("steinwege") > 0) return false; // old saves paved the roads without gravel
    if (p.pop && this.pop() < p.pop) return false;
    if (p.improves?.[0] === "church" && !this.improved(p.id)) return false;
    if (p.stadt && !this.stadt) return false;
    if (this.waitsFor(p.id)) return false; // [River] [Monastery]
    if (p.id === "felder" && !this.hofSite()) return false; // [Farmstead] needs room for a new farmstead
    return true;
  }
  /** [River] [Monastery] what else a project waits for (undefined = nothing) */
  private waitsFor(id: string): string | undefined {
    const s = this.s;
    if (id === "kahn" && !s.nachbarn.towns.length) return T.needTowns;
    if (id === "faehre" && !s.fluss.ferrySite()) return T.needFarBank;
    if (id === "kloster" && !s.kloster.asked) return T.needOrder;
    if (id === "hafen" && !s.hafen.coast()) return T.needSea; // [Harbour]
    if (id === "signalturm" && s.hafen.coast()) return T.needInland; // [Signal tower]
    if (id === "tiefschacht" && !s.schacht.mine()) return T.needPit; // [Deep mine]
    if (id === "obstgarten" && !s.obst.ready()) return T.needSeeds; // [Craft]
    if (id === "kanal" && !s.wasserbau.possible()) return T.needRiver; // [Water works]
    if (id === "posthaus" && !s.nachbarn.towns.length) return T.needTowns; // [Post]
    if (id === "museum" && !s.museum.ready()) return T.needPieces; // [Museum]
    if (id === "therme" && !s.therme.spring) return T.needSpring; // [Hot springs]
    if (id === "berghuette" && !s.eremit.hut()) return T.needHermit; // [Hermit]
    if ((id === "kaffeehaus" || id === "kutschstation") && !s.nachbarn.towns.length) return T.needTowns; // [Coffee] [Coach]
    if (id === "spritzenhaus" && !s.feuerwehr.crew.length) return T.needCrew; // [Fire crew]
    if (id === "bahnhof" && !s.eisenbahn.possible()) return T.needGoal; // [Railway]
    if (id === "kassenhaus" && s.dayAbs() < KASSE.day) return T.needYear(KASSE.day / 360 + 1); // [Mutual fund]
    if ((id === "telegrafenamt" || id === "sportplatz") && !s.nachbarn.towns.length) return T.needTowns; // [Telegraph] [Ball club]
    if (id === "telegrafenamt" && !s.eisenbahn.legs.some((l) => l.open)) return T.needLine; // [Telegraph]
    if (id === "sportplatz" && !s.ballspiel.possible()) return T.needTeam; // [Ball club]
    if (id === "hotel" && !s.buildings.some((b) => (b.kind === "theater" || b.kind === "museum") && b.construction === undefined)) return T.needSight; // [Grand hotel]
    if (id === "zoo" && !s.zoo.possible()) return T.needCircus; // [Little zoo]
    if (id === "kaeserei" && !s.kaeserei.possible()) return T.needCows; // [Dairy]
    if (id === "saline" && !s.saline.possible()) return T.needBrine; // [Salt works]
    if (id === "kino" && !s.kino.possible()) return T.needPhotographer; // [Moving pictures]
    if (id === "remise" && !s.tram.possible()) return T.needRoad; // [Tram]
    if (id === "garage" && !s.auto.possible()) return T.needGravel; // [Motor car]
    if (id === "eiskeller" && !s.eiskeller.possible()) return T.needWinter; // [Ice house]
    if (id === "zahnstube" && !s.zahn.possible()) return T.needDoctor; // [Dentist]
    if (id === "musikpavillon" && !s.musik.name) return T.needBand; // [Band]
    if (s.grosswerk.busy(id)) return T.needGreat; // [Great works] one at a time
    return undefined;
  }
  /** what a project still waits for: how many people it needs, and everything else by name */
  private wants(p: (typeof PROJECTS)[number], build = (x: string) => x, know = build): { people: number; more: string[] } {
    const w = this.waitsFor(p.id); return { people: p.pop ?? 0, more: [...(p.after ?? []).filter((x) => this.builtN(x) <= 0).map((x) => build(PROJECT.get(x)!.name)), ...(p.needs ?? []).filter((n) => !this.s.discovered.includes(n)).map((n) => know(HYP.get(n)?.short ?? n)), ...(p.stadt && !this.stadt ? [T.needTown] : []), ...(w ? [w] : [])] };
  }
  /** [What comes next] naechste.ts; nothing for what is built, being built or impossible here */
  waiting(id: string, build?: (x: string) => string, know?: (x: string) => string): { people: number; more: string[]; taler: number } | undefined {
    const p = PROJECT.get(id); if (!p || this.builtN(id) > 0 || this.projects.some((x) => x.id === id) || (id === "hafen" && !this.s.hafen.coast()) || (id === "signalturm" && this.s.hafen.coast())) return undefined; return { ...this.wants(p, build, know), taler: p.taler };
  }
  projectName(id: string): string { return PROJECT.get(id)?.name ?? id; }
  /** council projects that are still locked and what each one waits for (nearest first) */
  private projectsLocked(): { name: string; needs: string[] }[] {
    const out: { name: string; needs: string[] }[] = [];
    for (const p of PROJECTS) {
      if (this.builtN(p.id) > 0 || this.projects.some((x) => x.id === p.id) || (p.id === "schotterwege" && this.builtN("steinwege") > 0) || (!this.s.hafen.coast() && (p.id === "hafen" || p.id === "leuchtturm")) || (p.id === "signalturm" && this.s.hafen.coast()) /* never, far from the sea */) continue;
      const w = this.wants(p), needs = [...w.more, ...(this.pop() < w.people ? [T.needPop(w.people)] : [])];
      if (needs.length && (!p.stadt || this.stadt)) out.push({ name: p.name, needs }); // town projects have their own card
    }
    return out.sort((a, b) => a.needs.length - b.needs.length);
  }
  /** road surface: 0 dirt, 1 gravel, 2 stone */
  roadGrade(): 0 | 1 | 2 { return this.builtN("steinwege") > 0 ? 2 : this.builtN("schotterwege") > 0 ? 1 : 0; }
  /** wet ground: for a day after a storm, in the snowmelt (first 20 days of spring) and in the rains of late autumn (last 30 days) */
  muddy(): boolean {
    const s = this.s, d = s.dayAbs() % DAYS_PER_YEAR;
    return d < 20 || (d >= 240 && d < 270) || (s.stormUntil > 0 && s.T < s.stormUntil + MINUTES_PER_DAY);
  }
  /** walking speed on wet ground (1 = dry): gravel is nearly mud-proof, stone completely */
  mudFactor(road: boolean): number {
    if (!this.enabled || !this.muddy()) return 1;
    return road ? TUNING.matschWeg[this.roadGrade()]! : TUNING.matschLand;
  }
  /** [Wish list] the council said no less than two months ago */
  refused(id: string): boolean { return this.day() - (this.rejected[id] ?? -999) < 60; }
  /** … since how many days it could have been built */
  openFor(id: string): number { const d = this.asked[`frei:${id}`]; return d === undefined ? 0 : this.day() - d; }
  /** buildings the village is working on, without the great works that take years */
  /** [Talk] a building site people can talk about */
  siteName(): string | undefined { const p = this.projects.find((x) => GREAT[x.id] === undefined && x.done > 0); return p && PROJECT.get(p.id)?.name; }
  sites(): number { return this.projects.filter((p) => GREAT[p.id] === undefined).length; }
  underWay(id: string): boolean { return this.projects.some((x) => x.id === id); }
  projectNeed(p: ProjectDef): number {
    const s = this.s, P = Math.max(1, this.pop());
    switch (p.id) {
      case "felder": { const f = s.land.view().fields / P; return f < 2.6 ? 3 : f < 3.2 ? 2 : 0.6; }
      case "schulhaus": return 1 + s.living().filter((a) => a.info.job === "child").length / P * 3;
      case "kornhaus": return s.food > P * 200 ? 2.2 : 1.2;
      case "wassermuehle": return 2;
      case "gerberei": case "saegewerk": return 1.6;
      case "forsthaus": case "baumschule": return 1.4 + (1 - Math.min(1, s.forst.stand())) * 4; // the thinner the forest, the more urgent
      case "stadtmauer": return 1.2 + (this.dr().history.some((h) => h.ev === "wolves") ? 0.6 : 0);
      case "rathaus": case "erfinderhaus": case "maschinenhaus": return 2.5; // much else waits for these
      default: return 1.3;
    }
  }
  private dailyProjects(d: number) {
    const s = this.s, dr = this.dr();
    for (const x of PROJECTS) if (this.projectOpen(x)) this.asked[`frei:${x.id}`] ??= d; // [Pacing] since when it has been possible
    // progress of the running projects: materials, finish
    for (const p of [...this.projects]) this.tickProject(p, d);
    // proposals: at most 2 running, one question at a time, every ~12 days
    if (this.projects.filter((p) => GREAT[p.id] === undefined).length /* [Great works] take their own time */ >= (s.treasury > 2500 ? TUNING.projMax : this.pop() > 140 ? 2 : 1) || !dr?.motion || dr.hasMotion?.("entw_projekt")) return;
    if (d - (this.asked["_last"] ?? -99) < TUNING.projGap) return;
    // [Wish list] what most people miss, what has been possible for long, what other plans wait for: the first on the list that can be paid
    const p = s.wunsch.order().find((o) => s.treasury >= o.p.taler + 80)?.p; if (!p) return;
    this.asked["_last"] = d; this.asked[p.id] = d;
    // the mayor (or a scholar / merchant / the oldest respected adult) files it
    const by = this.ag(this.stadt?.mayor) ?? this.r.pick(this.adults(25).sort((x, y) => (this.dr().repOf(y) - this.dr().repOf(x))).slice(0, 6));
    dr.motion({ kind: "ext", ext: "entw_projekt", arg: p.id, prio: 3, by: by?.info.id });
    this.cnt("motions");
  }
  private projectVote(id: string, pass: boolean, byId?: string): string {
    const p = PROJECT.get(id), s = this.s;
    if (!p) return "";
    if (!pass) { this.rejected[id] = this.day(); s.wunsch.refused(id); this.addLog("rat", T.projectRejectedLog(p.name), "minus", 2); return ""; }
    if (s.treasury < p.taler) return T.projectNoFunds;
    s.treasury -= p.taler;
    this.ycnt("projekt_taler", p.taler); // [Money] ledger
    const pr: Proj = { id, done: 0, need: p.work, started: this.day(), miss: { ...p.mat, ...(p.mat.stein && ["dom", "kirche3", "stadtmauer"].includes(id) && this.law("strebewerk") ? { stein: Math.round(p.mat.stein * 0.8) } : {}) }, by: byId, lastMsg: 0 };
    this.takeMaterials(pr);
    if (p.bld) { const b = this.placeBuilding(p); if (b) pr.bid = b.id; }
    if (id === "felder") { const b = this.placeHof(); if (b) pr.bid = b.id; } // [Farmstead] new farmstead instead of fields around the houses
    this.projects.push(pr);
    this.ycnt("projekte_begonnen");
    this.addLog("rat", T.projectDecidedLog(p.name, p.taler), "neu", 4);
    this.addLog("bauten", T.projectStartLog(p.name), "neu", 3);
    const miss = Object.keys(pr.miss).length;
    return T.projectStarted(miss > 0);
  }
  private takeMaterials(p: Proj) {
    const ec = this.s.economy;
    for (const [g, n] of Object.entries(p.miss)) {
      const have = Math.floor((ec.stock() as Record<string, number>)[g] ?? 0);
      const take = Math.min(have, n);
      if (take > 0 && ec.take(g, take)) p.miss[g] = n - take;
      if ((p.miss[g] ?? 0) <= 0) delete p.miss[g];
      else ec.need(g, p.miss[g]!);
    }
  }
  private tickProject(p: Proj, d: number) {
    const s = this.s, def = PROJECT.get(p.id)!;
    if (Object.keys(p.miss).length) {
      this.takeMaterials(p);
      // after two weeks the council buys what is missing from outside (or from the caravan)
      if (Object.keys(p.miss).length && d - p.started > 14) {
        let cost = 0;
        for (const [g, n] of Object.entries(p.miss)) cost += n * (PRICE[g] ?? 1.2) * 1.4;
        if (s.treasury >= cost) { s.treasury -= cost; this.ycnt("bau_zukauf", cost); s.story(`zukauf:${p.id}`, 30, "misc", T.boughtMaterial(def.the, Math.round(cost)), [], 0); p.miss = {}; }
      }
    }
    const frac = p.done / p.need;
    const own = p.bid ? s.bById.get(p.bid) : undefined, b = own ?? this.improved(p.id); // [Building time] an improved building stays in use under its scaffold
    if (b && Math.floor(frac * 20) !== p.lastMsg) { p.lastMsg = Math.floor(frac * 20); b[own ? "construction" : "umbau"] = Math.min(0.99, r2(frac)); this.siteInfo(b, p.started, 0, frac, undefined, p); s.outbox.push({ type: "building", building: b }); }
    else if (b) { this.siteInfo(b, p.started, 0, frac, undefined, p); s.outbox.push({ type: "building", building: b }); }
    if (p.done >= p.need && !Object.keys(p.miss).length) this.finishProject(p);
    else if (this.r.chance(0.08)) {
      const w = this.r.shuffle(this.adults(16)).slice(0, 2);
      if (w.length === 2) s.story("gemeinwerk", 8, "misc", T.communalWork(this.name(w[0]!), this.name(w[1]!), def.the, Math.round(frac * 100)), w.map((x) => x.info.id), 0);
    }
  }
  private crew = new Map<string, Map<string, number>>();
  /** [Building time] what the building panel says about a site: days left at the pace so far, who lent a hand within the last day */
  siteInfo(b: Building, since: number, at: number, frac: number, by?: Agent, p?: Proj) {
    const now = this.s.T, C = this.crew.get(b.id) ?? new Map<string, number>(); this.crew.set(b.id, C); if (by) C.set(by.info.id, now); for (const [id, t] of C) if (now - t > 1440) C.delete(id);
    const days = now / 1440 - since, got = frac - at, miss = p ? Object.keys(p.miss) : []; b.site = { hands: C.size, ...(got > 0.02 && days > 0.4 ? { days: Math.max(1, Math.ceil((1 - frac) * days / got)) } : {}), ...(miss.length ? { miss: miss.map((g) => `${Math.round(p!.miss[g]!)} ${goodN(g, Math.round(p!.miss[g]!))}`).join(", ") } : {}) };
  }
  private finishProject(p: Proj) {
    const s = this.s, def = PROJECT.get(p.id)!;
    this.projects.splice(this.projects.indexOf(p), 1);
    this.built[p.id] = this.builtN(p.id) + 1;
    this.builtDay[p.id] = this.day();
    s.wunsch.built(p.id, this.openFor(p.id)); delete this.asked[`frei:${p.id}`]; // [Wish list]
    this.ycnt("projekte_fertig");
    const b = p.bid ? s.bById.get(p.bid) : undefined;
    if (b) { delete b.construction; delete b.site; s.outbox.push({ type: "building", building: b }); }
    const better = this.improved(p.id); // [Forest] a stage of an existing building
    if (better) { better.ausbau = def.improves![1]; delete better.umbau; delete better.site; s.outbox.push({ type: "building", building: better }); }
    let extra = "";
    if (p.id === "felder") extra = b && b.kind === "farm" ? this.hofFields(b, 36) : this.makeFields(); // [Farmstead]
    if (p.id === "gerberei") extra = T.needTanner;
    if (p.id === "forsthaus") extra = s.forst.appoint();
    if (p.id === "faehre") s.fluss.openFerry(); // [River]
    if (p.id === "toepferei") extra = s.meister.appoint(); // [Craft]
    if (p.id === "brauhaus") extra = s.kueche.appoint(); // [Table]
    if (p.id === "kloster" && b) s.kloster.open(b); // [Monastery]
    if (p.id === "saegewerk" && b) for (const a of s.living()) if (a.info.job === "carpenter") a.workId = b.id;
    if (p.id === "steinwege" || p.id === "marktplatz" || p.id === "stadtmauer") s.renew(); // clients redraw roads/plaza/wall
    for (const a of this.r.shuffle(s.living()).slice(0, 20)) s.setEmotion(a, "joy", 0.5);
    this.chron("festival", T.projectFinished(def.the, def.id === "felder", def.benefit, extra), [], true);
    this.addLog("bauten", T.finishLog(def.name, def.benefit), "neu", 4);
    this.cache = undefined;
    this.planFest(p.id, b ?? better); // [Visuals2]
  }
  // [Visuals2] inauguration: idle villagers nearby gather at the new building for ~1.5 hours (by day), then a chronicle line
  private planFest(id: string, b?: Building) {
    const s = this.s;
    const c = this.center();
    const spot = b ? b.door : s.nearestWalkable(Math.round(c.x), Math.round(c.y));
    const h = s.hour(), d0 = s.dayAbs() * MINUTES_PER_DAY;
    const from = h < 8 ? d0 + 9 * 60 : h >= 18 ? d0 + MINUTES_PER_DAY + 10 * 60 : s.T;
    this.fest = { id, x: spot.x, y: spot.y, from, until: from + 100, ids: [] };
    this.viewCache = undefined;
  }
  private festDecide(a: Agent): boolean {
    const s = this.s, f = this.fest!;
    if (s.T > f.until) {
      const def = PROJECT.get(f.id);
      const n = f.ids.length;
      if (def && n >= 2) {
        const names = f.ids.map((id) => this.ag(id)).filter((x): x is Agent => !!x);
        this.chron("festival", T.inauguration(n, def.the, names[0] ? this.name(names[0]) : undefined), names.slice(0, 3).map((x) => x.info.id));
      }
      this.fest = undefined; this.viewCache = undefined;
      return false;
    }
    if (s.T >= f.from && !f.called) {
      // the bell rings: villagers standing around idle or chatting nearby come at once
      f.called = true;
      for (const x of s.living()) {
        if (x === a || x.inside || !x.task || x.task.partner || (x.task.activity !== "idle" && x.task.activity !== "talking") || x.task.kind.startsWith("entw_")) continue;
        if (Math.hypot(x.x - f.x, x.y - f.y) > 25 || s.age(x) < 4) continue;
        this.festJoin(x);
        if (f.ids.length >= 20) break;
      }
    }
    if (s.T < f.from || a.inside || f.ids.length >= 32 || this.s.age(a) < 4 || f.ids.includes(a.info.id)) return false;
    if (Math.hypot(a.x - f.x, a.y - f.y) > 30 || !this.r.chance(0.6)) return false;
    this.festJoin(a);
    return true;
  }
  private festJoin(a: Agent) {
    const s = this.s, f = this.fest!;
    const def = PROJECT.get(f.id);
    const tiles = s.neighbourTiles({ x: f.x, y: f.y }, 2);
    const dest = tiles.length ? this.r.pick(tiles) : { x: f.x, y: f.y };
    f.ids.push(a.info.id);
    s.assign(a, { kind: "entw_fest", activity: "talking", duration: Math.max(20, f.until - s.T), intentWalk: T.festWalk(def?.name), intentDo: T.festDo, dest, wander: { tiles: tiles.length ? tiles : [dest], next: 0 },
      onDone: (x) => { s.setEmotion(x, "joy", 0.4); } });
  }
  /** grass / meadow tiles next to existing fields in the home range */
  // ================================================================== [Farmstead] new farmsteads at the edge of the village
  /** Chebyshev distance of every tile to the nearest non-farm building (houses, workshops, civic) */
  private bldDist(): Int16Array {
    const s = this.s, W = s.map.width, H = s.map.height, d = new Int16Array(W * H).fill(999);
    const q: number[] = [];
    for (const b of s.buildings) {
      if (b.kind === "farm") continue;
      for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) if (x >= 0 && y >= 0 && x < W && y < H) { d[y * W + x] = 0; q.push(y * W + x); }
    }
    for (let i = 0; i < q.length; i++) {
      const c = q[i]!, x = c % W, y = (c / W) | 0, nd = d[c]! + 1;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
        const j = yy * W + xx; if (d[j]! > nd) { d[j] = nd; q.push(j); }
      }
    }
    return d;
  }
  private hofFree(x: number, y: number, bd: Int16Array): boolean {
    const s = this.s, W = s.map.width, t = s.map.terrain[y * W + x];
    return (t === "grass" || t === "meadow") && !s.blocked[y * W + x] && bd[y * W + x]! >= HOF.keepOff;
  }
  /** best 3×3 spot for a new farmstead: far enough from houses, room for its fields, not too far out */
  hofSite(): { x: number; y: number } | undefined {
    const s = this.s, W = s.map.width, H = s.map.height, bd = this.bldDist(), c = this.center();
    const tr = s.transport as unknown as { groundOk(x: number, y: number, f?: boolean): boolean; nearBuilding(x: number, y: number, w: number, h: number, m: number): boolean };
    if (!tr?.groundOk) return undefined;
    let best: { x: number; y: number; v: number } | undefined;
    for (let y = 3; y < H - 6; y++) for (let x = 3; x < W - 6; x++) {
      const dc = Math.hypot(x + 1 - c.x, y + 1 - c.y);
      if (dc < 12 || (dc > 40 && !s.land.canBuild(x, y))) continue; // [Growth]
      let ok = true;
      for (let yy = y; yy < y + 3 && ok; yy++) for (let xx = x; xx < x + 3; xx++) if (!tr.groundOk(xx, yy, false) || s.map.terrain[yy * W + xx] === "field" || bd[yy * W + xx]! < HOF.siteOff) { ok = false; break; }
      if (!ok || tr.nearBuilding(x, y, 3, 3, 2)) continue;
      let room = 0;
      for (let yy = y - 4; yy <= y + 6; yy++) for (let xx = x - 4; xx <= x + 6; xx++) {
        if (xx < 1 || yy < 1 || xx >= W - 1 || yy >= H - 1) continue;
        if (xx >= x && xx < x + 3 && yy >= y && yy < y + 3) continue;
        if (this.hofFree(xx, yy, bd)) room++;
      }
      if (room < HOF.minRoom) continue;
      const v = dc * 1.0 - room * 0.15;
      if (!best || v < best.v) best = { x, y, v };
    }
    return best ? { x: best.x, y: best.y } : undefined;
  }
  private placeHof(): Building | undefined {
    const s = this.s, site = this.hofSite();
    const tr = s.transport as unknown as { sideDoor(x: number, y: number, w: number, h: number, t: Pt): Pt | undefined; nearestRoad(c: Pt): Pt | undefined; addBuilding(b: Building): void; carveTrack(b: Building): void; revealSites(b: Building[]): void };
    if (!site || !tr?.addBuilding) { this.cnt("platzfehler:hof"); return undefined; }
    const c = this.center();
    const road = tr.nearestRoad(site) ?? { x: Math.round(c.x), y: Math.round(c.y) };
    const door = tr.sideDoor(site.x, site.y, 3, 3, road);
    if (!door) { this.cnt("platzfehler:hof"); return undefined; }
    let n = 1; while (s.bById.has(`bEntw_hof${n}`)) n++;
    const names = T.hofNames;
    const b: Building = { id: `bEntw_hof${n}`, kind: "farm", name: names[(n - 1) % names.length]!, x: site.x, y: site.y, w: 3, h: 3, door, construction: 0 };
    tr.addBuilding(b); tr.carveTrack(b); s.indexWorld(); tr.revealSites([b]);
    s.renew();
    return b;
  }
  /** plough up to n field tiles around a farmstead (growing outward from it, never next to houses); move nearby farmers there */
  hofFields(b: Building, n: number): string {
    const s = this.s, W = s.map.width, H = s.map.height, bd = this.bldDist();
    const cx = b.x + 1, cy = b.y + 1;
    const cand: { x: number; y: number; d: number }[] = [];
    for (let y = b.y - 6; y <= b.y + 8; y++) for (let x = b.x - 6; x <= b.x + 8; x++) {
      if (x < 1 || y < 1 || x >= W - 1 || y >= H - 1) continue;
      if (x >= b.x - 1 && x <= b.x + 3 && y >= b.y - 1 && y <= b.y + 3) continue; // yard around the farmhouse
      if (Math.abs(x - b.door.x) <= 1 && Math.abs(y - b.door.y) <= 1) continue;
      if (!this.hofFree(x, y, bd)) continue;
      cand.push({ x, y, d: Math.hypot(x - cx, y - cy) });
    }
    cand.sort((p, q) => p.d - q.d);
    const tiles = cand.slice(0, n);
    for (const t of tiles) s.map.terrain[t.y * W + t.x] = "field";
    const onT = new Set(tiles.map((t) => t.y * W + t.x));
    s.map.props = s.map.props.filter((p) => !onT.has(Math.floor(p.y) * W + Math.floor(p.x)));
    s.indexWorld();
    // farmers living closest to the new farmstead move their work there (about a fair share)
    const farms = s.buildings.filter((x) => x.kind === "farm" && x.construction === undefined).length || 1;
    const farmers = s.living().filter((a) => a.info.job === "farmer" && a.workId !== b.id);
    const share = Math.max(2, Math.round(farmers.length / farms));
    const cnt = new Map<string, number>(); for (const a of farmers) cnt.set(a.workId ?? "", (cnt.get(a.workId ?? "") ?? 0) + 1);
    const byDist: { a: Agent; d: number }[] = [];
    for (const x of farmers.map((a) => { const h = s.bById.get(a.info.homeId); return { a, d: h ? Math.hypot(h.x - cx, h.y - cy) : 99 }; }).sort((p, q) => p.d - q.d)) {
      if (byDist.length >= share) break;
      const k = x.a.workId ?? ""; if ((cnt.get(k) ?? 0) <= share) continue; // never strip another farm below a fair share
      cnt.set(k, (cnt.get(k) ?? 0) - 1); byDist.push(x);
    }
    for (const { a } of byDist) a.workId = b.id;
    s.renew();
    this.ycnt("neue_felder", tiles.length);
    return T.hofFields(b.name, tiles.length, byDist.length);
  }
  /** [Farmstead] one-time cleanup: fields the old farmland projects ploughed between the houses go back to meadow; a farmstead outside replaces them */
  private hofMigrate() {
    const s = this.s, W = s.map.width;
    let list: number[] = [];
    try { list = JSON.parse(readFileSync(join(process.cwd(), "data", "hof-migration.json"), "utf8")).tiles ?? []; } catch { return; }
    let back = 0;
    for (const i of list) if (s.map.terrain[i] === "field") { s.map.terrain[i] = "meadow"; back++; }
    if (!back) return;
    s.indexWorld();
    let made = 0, txt = "";
    for (let k = 0; k < 3 && made < back; k++) {
      const b = this.placeHof(); if (!b) break;
      delete b.construction;
      txt += this.hofFields(b, Math.min(36, back - made));
      made += Math.min(36, back - made);
    }
    this.chron("festival", T.hofMigrate(back, txt), [], true);
    console.log(`[hof] Migration: ${back} fields in the residential area back to meadow, ${made} new fields at new farmsteads`);
  }
  private fieldCandidates(n: number): Pt[] {
    const s = this.s, m = s.map, W = m.width, H = m.height, T = m.terrain;
    const out: Pt[] = [];
    const isField = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < H && T[y * W + x] === "field";
    for (const f of s.tiles.fields) {
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const x = f.x + dx, y = f.y + dy;
        if (x < 1 || y < 1 || x >= W - 1 || y >= H - 1) continue;
        const t = T[y * W + x];
        if ((t !== "grass" && t !== "meadow") || s.blocked[y * W + x] || out.some((p) => p.x === x && p.y === y)) continue;
        if (!s.land.canBuild(x, y)) continue; // [Growth]
        let nb = 0; for (const [ex, ey] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) if (isField(x + ex, y + ey)) nb++;
        if (nb >= 1) out.push({ x, y });
        if (out.length >= n * 3) break;
      }
      if (out.length >= n * 3) break;
    }
    return out.slice(0, n);
  }
  private makeFields(): string {
    const s = this.s, W = s.map.width;
    let tiles = this.fieldCandidates(36);
    // grow a second ring if the first was thin
    for (let k = 0; k < 3 && tiles.length < 36; k++) {
      for (const t of tiles) s.map.terrain[t.y * W + t.x] = "field";
      s.indexWorld();
      const more = this.fieldCandidates(36 - tiles.length);
      tiles = tiles.concat(more);
      if (!more.length) break;
    }
    for (const t of tiles) s.map.terrain[t.y * W + t.x] = "field";
    const onT = new Set(tiles.map((t) => t.y * W + t.x));
    s.map.props = s.map.props.filter((p) => !onT.has(Math.floor(p.y) * W + Math.floor(p.x)));
    s.indexWorld();
    s.renew();
    this.ycnt("neue_felder", tiles.length);
    return T.newFields(tiles.length);
  }
  /** where the builders go */
  private improved(id: string): Building | undefined { const i = PROJECT.get(id)?.improves; return i?.[0] === "church" ? this.s.buildings.find((b) => b.kind === "church") : i && this.s.bById.get(`bEntw_${i[0]}`); }
  private siteTiles(p: Proj): Pt[] {
    const s = this.s;
    const b = p.bid ? s.bById.get(p.bid) : this.improved(p.id);
    if (b) return s.neighbourTiles(b.door, 1);
    switch (p.id) {
      case "felder": { const c = this.fieldCandidates(12); return c.length ? c : s.tiles.fields.slice(0, 20); }
      case "schotterwege": case "steinwege": case "laternen": { const W = s.map.width, out: Pt[] = []; for (const pl of s.tiles.plaza) for (const n of s.neighbourTiles(pl, 4)) if (s.map.terrain[n.y * W + n.x] === "road") out.push(n); return out.length ? out.slice(0, 40) : s.tiles.plaza; }
      case "faehre": { const f = s.fluss.ferrySite(); return f ? s.neighbourTiles({ x: f.x0 - 1, y: f.y }, 1) : s.tiles.plaza; } // [River]
      case "kahn": { const l = s.fluss.landing(); return l ? s.neighbourTiles(l.door, 2) : s.tiles.plaza; }
      case "tiefschacht": case "pumpwerk": { const m = s.schacht.mine(); return m ? s.neighbourTiles(m.door, 1) : s.tiles.plaza; } // [Deep mine]
      case "steinbruecke": { const c = this.center(); const riv = s.tiles.river.filter((p) => Math.hypot(p.x - c.x, p.y - c.y) < 20); return (riv.length ? riv : s.tiles.river).slice(0, 30); }
      case "stadtmauer": { const c = this.center(), R = this.wallRadius(); const out: Pt[] = []; for (let k = 0; k < 24; k++) { const a = (k / 24) * Math.PI * 2; out.push(s.nearestWalkable(Math.round(c.x + Math.cos(a) * R), Math.round(c.y + Math.sin(a) * R))); } return out; }
      default: return s.tiles.plaza;
    }
  }
  center(): Pt { const pl = this.s.tiles.plaza; if (!pl.length) return { x: 26, y: 22 }; return { x: pl.reduce((n, p) => n + p.x, 0) / pl.length + 0.5, y: pl.reduce((n, p) => n + p.y, 0) / pl.length + 0.5 }; }
  wallRadius(): number {
    const c = this.center();
    const ds = this.s.buildings.filter((b) => b.kind === "house" || b.kind === "church" || b.kind === "tavern" || b.kind === "market").map((b) => Math.hypot(b.x + b.w / 2 - c.x, b.y + b.h / 2 - c.y)).sort((a, b) => a - b);
    return Math.round(Math.min(26, (ds[Math.floor(ds.length * 0.85)] ?? 12) + 2.5));
  }
  /** [Watch room] also for buildings that are no council project */
  placeBuilding(p: { id: string; name: string; bld?: { kind: string; w: number; h: number; near: string } }): Building | undefined {
    const s = this.s, bd = p.bld!, tr = s.transport as unknown as { addBuilding(b: Building): void; carveTrack(b: Building): void; revealSites(b: Building[]): void }, at = this.spot(bd, p.id); if (!at) return undefined;
    const b: Building = { id: `bEntw_${p.id}`, kind: bd.kind as Building["kind"], name: p.name.replace(/^(.)/, (m) => m.toUpperCase()), x: at.x, y: at.y, w: bd.w, h: bd.h, door: at.door, construction: 0 };
    tr.addBuilding(b); tr.carveTrack(b); s.indexWorld(); tr.revealSites([b]);
    s.renew();
    return b;
  }
  /** the best place for a building of this kind and size; `v`: the lower, the better ([Rebuilding] compares it with where something stands now) */
  spot(bd: { kind: string; w: number; h: number; near: string }, id: string): { x: number; y: number; v: number; door: Pt } | undefined {
    const s = this.s;
    const tr = s.transport as unknown as { groundOk(x: number, y: number, f?: boolean): boolean; nearBuilding(x: number, y: number, w: number, h: number, m: number): boolean; sideDoor(x: number, y: number, w: number, h: number, t: Pt): Pt | undefined; nearestRoad(c: Pt): Pt | undefined; addBuilding(b: Building): void; carveTrack(b: Building): void; revealSites(b: Building[]): void };
    if (!tr?.addBuilding) return undefined;
    const W = s.map.width, H = s.map.height;
    const c = this.center();
    const ref: Pt[] = bd.near === "stream" ? s.fluss.bank() : bd.near === "sea" ? s.hafen.shore() /* [Harbour] */ : bd.near === "river" ? s.tiles.river : bd.near === "hills" ? s.tiles.hills : bd.near === "forest" ? s.tiles.forest
      : bd.near === "well" ? [this.byKind("well")?.door ?? c] /* [Watch room] */ : bd.near === "spring" && s.therme.spring ? [{ x: s.therme.spring.x + 1, y: s.therme.spring.y + 1 }] /* [Hot springs] */ : bd.near === "brine" && s.saline.spring ? [{ x: s.saline.spring.x + 1, y: s.saline.spring.y + 1 }] /* [Salt works] */ : bd.near === "peak" ? (s.eremit.hut() ? [s.eremit.hut()!.door] : s.tiles.hills) /* [Hermit] */ : bd.near === "school" ? [this.byKind("school")?.door ?? c] : bd.near === "mill" ? [(id === "muehlteich" ? this.byKind("wassermuehle") : undefined)?.door /* [Water works] */ ?? this.byKind("mill")?.door ?? c] : [c];
    const tight = bd.kind === "springbrunnen"; // [Sculptor and fountain] squeezes in beside the square, but not in front of a door
    let best: { x: number; y: number; v: number } | undefined;
    for (let pass = 0; pass < 3 && !best; pass++) for (let y = 2; y < H - bd.h - 2; y++) for (let x = 2; x < W - bd.w - 2; x++) {
      const dc = Math.hypot(x - c.x, y - c.y);
      if (dc < (bd.near === "plaza" || bd.near === "well" ? 3 : 5) || (bd.near === "peak" ? dc > 60 : pass === 2 ? !s.land.canBuild(x, y) : dc > (pass || bd.near === "sea" || bd.near === "spring" ? 34 : bd.near === "brine" ? 60 : 22))) continue; // [Growth] third pass: anywhere next to the settled land
      let ok = true;
      for (let yy = y; yy < y + bd.h && ok; yy++) for (let xx = x; xx < x + bd.w; xx++) if (!tr.groundOk(xx, yy, pass > 0) || s.map.terrain[yy * W + xx] === "field") { ok = false; break; }
      if (!ok || tr.nearBuilding(x, y, bd.w, bd.h, tight ? 0 : 1) || tight && s.buildings.some((q) => q.door.x >= x - 1 && q.door.x <= x + bd.w && q.door.y >= y - 1 && q.door.y <= y + bd.h)) continue;
      if ((bd.near === "spring" || bd.near === "brine") && !s.land.isKnown(y * W + x)) continue; // [Hot springs] beside the water, wherever that is
      if (bd.near === "peak" && (dc < 13 - pass || !s.land.isKnown(y * W + x) || (bd.kind === "klause" && s.buildings.some((q) => Math.max(q.x - x, x - q.x - q.w + 1, q.y - y, y - q.y - q.h + 1) < 9 - pass * 2)))) continue; // [Hermit] far from every house, but on known land
      if (!pass && bd.near !== "sea" && bd.near !== "spring" && bd.near !== "brine" && bd.near !== "peak" && s.land.inHome && !s.land.inHome(x, y)) continue;
      let dref = 99;
      for (const q of ref) { const dd = Math.abs(q.x - x) + Math.abs(q.y - y); if (dd < dref) dref = dd; if (dref <= 1) break; }
      const v = dref * 1.3 + dc * (bd.near === "peak" ? 0.05 : 0.25) + (bd.near === "river" && dref < 1 ? 3 : 0) + (bd.kind === "hangbuehne" ? Math.max(0, 32 - s.hangbuehne.room(x, y, bd.w, bd.h).n) * 1.2 : 0) /* [Hillside stage] the audience wants grass, not houses */;
      if (!best || v < best.v) best = { x, y, v };
    }
    if (!best) { this.cnt("platzfehler:" + id); return undefined; }
    const road = tr.nearestRoad(best) ?? { x: Math.round(c.x), y: Math.round(c.y) };
    const door = bd.kind === "hangbuehne" ? s.hangbuehne.room(best.x, best.y, bd.w, bd.h).door : tr.sideDoor(best.x, best.y, bd.w, bd.h, road);
    if (!door) { this.cnt("platzfehler:" + id); return undefined; }
    return { ...best, door };
  }

  /** free time: a hand at the community project */
  freeTime(a: Agent): boolean {
    const open = this.projects.filter((p) => this.s.grosswerk.room(p.id)); // [Great works] only so much room on the scaffold
    if (!this.enabled || !open.length || this.isVisitor(a)) return false;
    const s = this.s, r = this.r, age = s.age(a);
    if (age < 14 || age > 70 || s.hour() > 18.5 || s.isSunday()) return false;
    const w = 0.03 + Math.max(0, a.beliefs.Teilen ?? 0) * 0.05 + a.info.conscience * 0.02;
    if (!r.chance(w)) return false;
    const p = r.pick(open);
    return this.assignBuild(a, p, r.range(50, 100), false);
  }
  private assignBuild(a: Agent, p: Proj, dur: number, paid: boolean): boolean {
    const s = this.s, def = PROJECT.get(p.id)!;
    const tiles = this.siteTiles(p);
    if (!tiles.length) return false;
    const dest = this.r.pick(tiles);
    const what = T.buildDo[p.id] ?? T.buildDoDefault(def.name);
    s.assign(a, { kind: "entw_bau", activity: "working", duration: dur, intentWalk: T.buildWalk(def.name), intentDo: what, dest, wander: { tiles: s.neighbourTiles(dest, 1), next: 0 }, carryDo: "tools",
      onDone: (x) => {
        const pr = this.projects.find((q) => q.id === p.id);
        if (!pr || !x.alive) return;
        const mult = this.mult("bau") * (0.6 + 0.4 * (s.smithy?.toolMult?.(x) ?? 1)) * this.youthFactor(x);
        pr.done += this.s.grosswerk.did(p.id, dur * mult * (paid ? 1 : 0.85), x.info.id); // [Great works]
        if (paid) { const wage = Math.min(s.treasury, dur * 0.025); s.treasury -= wage; x.coins += wage; this.ycnt("bau_lohn", wage); }
        else { this.dr().addRep(x, 0.004); s.setEmotion(x, "joy", 0.3); }
        this.ycnt("bau_minuten", dur);
        const at = (pr.bid ? s.bById.get(pr.bid) : undefined) ?? this.improved(pr.id); if (at) { this.siteInfo(at, pr.started, 0, pr.done / pr.need, x, pr); s.outbox.push({ type: "building", building: at }); }
      } });
    s.grosswerk.book(p.id, a.info.id, dur * this.mult("bau")); // [Great works]
    return true;
  }

  // ================================================================== work hours: apprentices at school, builders, tanners
  /** called in sim.decide before the ordinary work/school choice; true = assigned */
  preWork(a: Agent): boolean {
    if (!this.enabled) return false;
    if (this.fest && this.festDecide(a)) return true; // [Visuals2] inauguration of a finished project
    const s = this.s, r = this.r, h = s.hour(), age = s.age(a);
    const workday = !s.isSunday();
    // young apprentices: school in the morning, the master's workshop in the afternoon
    if (a.life?.apprentice && age < 15 && workday && h >= 7.8 && h < 11.5) {
      const school = this.byKind("school");
      if (school) { s.assign(a, { kind: "school", activity: "learning", duration: Math.max(15, (11.5 - h) * 60), intentWalk: T.schoolWalk, intentDo: T.schoolDo, dest: school.door, enter: school.id }); return true; }
    }
    // a visiting scholar lectures on the plaza
    if (this.visit?.kind === "gelehrter" && this.visit.ids.includes(a.info.id) && workday && h >= 10 && h < 16 && r.chance(0.3)) return this.lecture(a);
    // communal labour: paid builders during working hours
    if (!this.projects.length || !workday || h < 7 || h >= 16.5 || age < 15 || this.isVisitor(a)) return false;
    if (!BAU_JOBS.includes(a.info.job)) return false;
    if (a.info.job === "farmer" && s.season() === "autumn" && r.chance(0.8)) return false; // harvest first
    const busy = s.living().filter((x) => x.task?.kind === "entw_bau").length;
    if (busy >= 6 + 3 * this.projects.length) return false;
    if (!r.chance(TUNING.bauChance)) return false;
    const open = this.projects.filter((q) => s.grosswerk.room(q.id)); if (!open.length) return false; // [Great works]
    const p = r.pick(open);
    return this.assignBuild(a, p, Math.min((16.5 - h) * 60, r.range(100, 180)), true);
  }
  workplaceFor(job: Job): string | undefined { return job === "potter" ? this.s.meister.pottery()?.id : job === "monk" ? this.s.kloster.house()?.id : job === "tanner" ? this.s.buildings.find((b) => b.kind === "gerberei")?.id : job === "forester" ? this.s.forst.lodge()?.id : job === "brewer" ? this.s.kueche.brewery()?.id : job === "bather" ? this.s.wasser.bathhouse()?.id : undefined; }
  workTask(a: Agent, wp: Building, workEnd: number): Task | undefined {
    if (a.info.job !== "tanner") return undefined;
    const s = this.s, dur = Math.min(Math.max(15, (workEnd - s.hour()) * 60), this.r.range(80, 150));
    if (wp.kind !== "gerberei") return { kind: "work", activity: "working", duration: dur, intentWalk: T.tannerWalk, intentDo: T.tannerDoElsewhere, dest: wp.door, enter: wp.id };
    return { kind: "entw_gerben", activity: "working", duration: dur, intentWalk: T.tannerWalkHome, intentDo: this.r.pick(T.tannerWork), dest: wp.door, enter: wp.id };
  }
  /** per working minute (sim.updateNeeds) */
  work(a: Agent, dt: number) {
    if (a.task?.kind !== "entw_gerben" || !a.inside) return;
    const ec = this.s.economy;
    const u = dt * 0.012 * this.mult("leder") * (this.s.smithy?.toolMult?.(a) ?? 1) * this.youthFactor(a);
    if (ec.has("holz", u * 0.3)) { ec.take("holz", u * 0.3); ec.add("leder", u, "gerberei"); }
  }

  // ================================================================== 3. apprentices
  private dailyApprentices(d: number) {
    const s = this.s;
    if (d % 7 !== 2) return;
    const ap = s.living().filter((a) => a.life?.apprentice && s.age(a) < 17);
    const young = ap.filter((a) => s.age(a) < 15);
    this.stats["lehrlinge"] = ap.length; this.stats["lehrlinge_jung"] = young.length;
    const a = this.r.pick(young.length ? young : ap);
    if (!a) return;
    const m = this.ag(a.life!.apprentice!.masterId);
    if (m && this.r.chance(0.5)) s.story(`lehrling:${a.info.id}`, 60, "misc", T.apprenticeStory(this.name(a), Math.floor(s.age(a)), this.name(m), m.info.sex === "f"), [a.info.id, m.info.id], 0);
  }

  // ================================================================== 4. visitors
  private dailyVisitors(d: number) {
    const s = this.s, r = this.r;
    if (this.nextCaravan < 0) this.nextCaravan = d + r.int(6, 20);
    const v = this.visit;
    if (v) {
      for (const id of v.ids) { const a = this.ag(id); if (a && this.isVisitor(a)) this.visitorDay(a, v); }
      if (v.kind === "haendler") this.marketDay(v);
      if (d >= v.until) this.leave(v);
      return;
    }
    if (d < this.nextCaravan || s.krank.quarantine) return; // [Illness] nobody comes in during a quarantine
    const winter = s.season() === "winter";
    const gap = TUNING.karawaneTage;
    this.nextCaravan = d + Math.round(r.int(gap[0], gap[1]) / Math.min(TUNING.karawaneMax, this.mult("karawane")) * s.nachbarn.often() * (winter ? 1.6 : 1));
    if (winter && r.chance(0.6)) { s.story("karawane_schnee", 60, "arrival", T.passSnowed, [], 0); return; }
    this.arrive();
  }
  arrive(kind?: VisitKind): Visit | undefined {
    const s = this.s, r = this.r;
    const tavern = this.byKind("tavern"), market = this.byKind("market");
    if (!tavern) return undefined;
    const k: VisitKind = kind ?? r.weighted<VisitKind>(["haendler", "gelehrter", "geselle"], (x) => (x === "haendler" ? 0.55 : x === "gelehrter" ? 0.27 : 0.18));
    const sur = r.pick(STRANGER_SURNAMES);
    const town = k === "haendler" ? s.nachbarn.caravanFrom() : undefined; // [Neighbours]
    const from = town?.name ?? r.pick(ORIGINS);
    const edge = town ? s.nachbarn.edgeOf(town) : r.chance(0.5) ? s.tiles.eastEdge : s.tiles.westEdge;
    const n = k === "haendler" ? r.int(2, 3) : k === "geselle" ? r.int(1, 2) : 1;
    const ids: string[] = [];
    const ideas: string[] = [];
    for (let i = 0; i < n; i++) {
      const t = s.randTemperament();
      if (k === "gelehrter") { t.curiosity = r.range(0.75, 0.97); t.anxiety = r.range(0.05, 0.35); }
      if (k === "haendler") t.sociability = r.range(0.6, 0.95);
      for (const key of Object.keys(t) as (keyof typeof t)[]) if (r.chance(0.2)) t[key] = r.chance(0.5) ? r.range(0.03, 0.15) : r.range(0.85, 0.97);
      const job: Job = k === "haendler" ? "merchant" : k === "gelehrter" ? "scholar" : r.pick<Job>(["carpenter", "smith", "weaver", "brickmaker", "healer", "hunter"]);
      const a = s.createAgent({ surname: i === 0 ? sur : r.pick(STRANGER_SURNAMES), sex: r.chance(k === "haendler" ? 0.3 : 0.45) ? "f" : "m", age: r.int(22, 52), job, homeId: tavern.id, temperament: t });
      a.coins = k === "haendler" ? r.int(300, 900) : r.int(10, 60);
      a.beliefs.Fremde = Math.max(a.beliefs.Fremde ?? 0, 0.3); a.beliefs.Neues = clamp((a.beliefs.Neues ?? 0) + 0.3, -1, 1);
      a.core = { ...a.beliefs };
      a.inside = undefined; a.x = edge.x + 0.5 + r.range(-0.5, 0.5); a.y = edge.y + 0.5 + r.range(-0.5, 0.5);
      if (market && job === "merchant") a.workId = market.id;
      const l = s.life.ensure(a); l.arrived = this.day(); l.skill = r.range(0.45, 0.85); l.trained = true;
      // ideas from far away: the next steps of the knowledge tree (and rumours)
      // scholars know of the next steps (tier 2–3 even if the village is not ripe yet), traders only gossip about what is already "in the air"
      const avail = TREE.filter((h) => this.canThink(h) && !s.discovered.includes(h.id) && (this.isRipe(h.id) || (k === "gelehrter" && h.tier <= 3)));
      const tr = avail.filter((h) => h.truth), fa = HYPS.filter((h) => !h.truth && this.canThink(h));
      const nIdeas = k === "gelehrter" ? (r.chance(0.3) ? 2 : 1) : r.chance(0.3) ? 1 : 0;
      for (let j = 0; j < nIdeas; j++) {
        const pool = r.chance(k === "gelehrter" ? 0.78 : 0.45) ? tr : fa;
        const h = pool.length ? r.pick(pool) : undefined;
        if (!h || a.ideas[h.id]) continue;
        a.ideas[h.id] = { conf: 0.92, tests: 2, successes: 2, heard: 4, since: s.T, seen: 1 };
        if (!ideas.includes(h.id)) ideas.push(h.id);
        if (h.truth) { this.hints[h.id] = this.day() + 90; if (k === "gelehrter" && (h.tier ?? 1) <= 3) this.ripe[h.id] ??= this.day(); } // only scholars make an idea ripe at once; traders' tales only speed it up
      }
      ids.push(a.info.id);
      s.outbox.push({ type: "agentAdded", agent: a.info });
      s.assign(a, { kind: "arrive", activity: "walking", duration: r.range(40, 90), intentWalk: T.arriveWalk(k === "haendler"), intentDo: T.arriveDo(k === "haendler"), dest: (market ?? tavern).door });
    }
    const lead = s.agents.get(ids[0]!)!;
    const demand: Record<string, number> = {};
    for (const g of Object.keys(PRICE)) demand[g] = r.chance(0.35) ? r.range(1.2, 1.7) : r.range(0.6, 1.1);
    if (town) s.nachbarn.prices(town, demand); // [Neighbours]
    const names = ids.map((id) => this.name(s.agents.get(id)!));
    const name = T.visitName(k, this.name(lead), lead.info.sex === "f", names);
    const stay = r.int(TUNING.besuchTage[0], TUNING.besuchTage[1]);
    if (k === "haendler") s.obst.onTraders(name); // [Craft] seeds of fruit trees
    const v: Visit = { kind: k, name, from, ids, leader: ids[0]!, arrived: this.day(), until: this.day() + stay, demand, sold: {}, bought: {}, taler: 0, zoll: 0, cheat: r.chance(0.25) ? r.range(0.2, 0.45) : 0, caught: 0, smuggled: 0, ideas, wagons: k === "haendler" ? r.int(1, 3) : 0 };
    if (town) v.town = town.id;
    this.visit = v;
    this.ycnt("besuche"); this.ycnt("besucher", ids.length); this.ycnt("besuch:" + k);
    const want = Object.entries(demand).filter(([, f]) => f > 1.2).map(([g]) => GOOD_DE[g] ?? g).slice(0, 3);
    const txt = T.arriveNews({ kind: k, name, from, wagons: v.wagons, names, stay, leadF: lead.info.sex === "f", want });
    this.chron("arrival", txt, ids, true);
    this.addLog("volk", T.arriveLog(name, from), "info", 2);
    this.viewCache = undefined;
    return v;
  }
  private lecture(a: Agent): boolean {
    const s = this.s, r = this.r, v = this.visit!;
    const spot = r.pick(s.tiles.plaza.length ? s.tiles.plaza : [s.nearestWalkable(Math.floor(a.x), Math.floor(a.y))]);
    const id = v.ideas.length ? r.pick(v.ideas) : undefined;
    const h = id ? HYP.get(id) : undefined;
    s.assign(a, { kind: "entw_vortrag", activity: "talking", duration: r.range(60, 100), intentWalk: T.lectureWalk, intentDo: T.lectureDo(h?.short), dest: spot, noTalk: true,
      onDone: (x) => {
        if (!h) return;
        const near = s.living().filter((y) => y !== x && s.age(y) >= 12 && !y.inside && Math.hypot(y.x - x.x, y.y - x.y) < 8).slice(0, 12);
        for (const y of near) s.know.consider(y, x, h.id);
        if (near.length >= 2) s.story(`vortrag:${h.id}`, 20, "discovery", T.lectureStory(this.name(x), near.length, h.text, h.truth), [x.info.id, ...near.slice(0, 2).map((y) => y.info.id)], 0);
        this.ycnt("vortraege");
      } });
    return true;
  }
  /** one day of a visitor: talks, craftsmen lend a hand */
  private visitorDay(a: Agent, v: Visit) {
    const s = this.s, r = this.r;
    // scholars also share their ideas with the scholars, teacher and curious of the village directly
    if (v.kind === "gelehrter") {
      const listeners = s.living().filter((x) => !this.isVisitor(x) && s.age(x) >= 16 && (x.info.job === "scholar" || x.info.job === "teacher" || x.info.temperament.curiosity > 0.7));
      for (const x of r.shuffle(listeners).slice(0, 3)) for (const id of v.ideas) if (r.chance(0.5)) s.know.consider(x, a, id);
    }
    if (v.kind === "geselle" && this.projects.length && r.chance(0.5)) { const p = r.pick(this.projects); p.done += 240 * this.mult("bau"); this.ycnt("gesellen_hilfe"); }
  }

  // ---------------------------------------------------------------- trade: villagers sell, traders buy & sell
  /** what may leave the store: stock above a reserve (food for ~150 days, materials for projects) */
  priceOf(g: string) { return PRICE[g] ?? 1; } // [Neighbours]
  surplus(g: string): number {
    const s = this.s, ec = s.economy, st = ec.stock() as Record<string, number>, P = Math.max(1, this.pop());
    const reserveFood = P * 1.8 * TUNING.vorratTage; // rations
    const food: Record<string, number> = { korn: 0.75, mehl: 0.9, brot: 1, fleisch: 1.2, gemuese: 0.7, kaese: 1.1 };
    if (food[g]) {
      const extra = Math.min(s.food - reserveFood, ec.spareFood()); // [Work] never what is needed until the next harvest
      if (extra <= 0) return 0;
      const keep = g === "brot" ? P * 1.2 : g === "korn" ? P * 30 : 0;
      return Math.max(0, Math.min((st[g] ?? 0) - keep, extra / food[g]! * 0.5));
    }
    const keep: Record<string, number> = { werkzeug: 4 + P / 25, naegel: 300, spiesse: 3, glas: 20, ziegel: 150, kalk: 50, tuch: 20 + P * 0.2, wolle: 20, leder: 4, keramik: 15 + P * 0.2, bretter: 100, holzkohle: 30, holz: 150 };
    let reserve = keep[g] ?? 50;
    for (const p of this.projects) reserve += p.miss[g] ?? 0;
    for (const id of PROJECTS.filter((x) => this.projectOpen(x)).map((x) => x.id)) reserve += (PROJECT.get(id)!.mat[g] ?? 0) * 0.5;
    return Math.max(0, (st[g] ?? 0) - reserve);
  }
  private marketDay(v: Visit) {
    const s = this.s, r = this.r;
    const traders = v.ids.map((id) => this.ag(id)).filter((x): x is Agent => !!x);
    const lead = traders[0];
    if (!lead) return;
    // villagers who produce something come to sell
    const spare = new Map<string, boolean>(), has = (g: string) => { let v = spare.get(g); if (v === undefined) spare.set(g, v = this.surplus(g) >= 1); return v; }; // [Performance] asked once per good, not once per seller
    const sellers = r.shuffle(this.adults(16).filter((a) => (PRODUCES[a.info.job] ?? []).some(has))).slice(0, 10);
    let asked = 0;
    for (const a of sellers) {
      const goods = (PRODUCES[a.info.job] ?? []).filter((g) => this.surplus(g) >= 1);
      if (!goods.length) continue;
      const g = goods.sort((x, y) => (v.demand[y] ?? 1) * (PRICE[y] ?? 1) - (v.demand[x] ?? 1) * (PRICE[x] ?? 1))[0]!;
      const price = this.offer(v, g);
      // rule: need money, want money, the price is good; generous / communal people hesitate to sell the village's food
      const t = a.info.temperament;
      const isFood = ["korn", "mehl", "brot", "fleisch", "gemuese", "kaese"].includes(g);
      const ruleP = clamp(0.25 + (a.coins < 30 ? 0.3 : a.coins > 300 ? -0.15 : 0) + (price / (PRICE[g] ?? 1) - 1) * 0.6 + t.sociability * 0.15
        - (isFood ? Math.max(0, a.beliefs.Teilen ?? 0) * 0.3 : 0) + (a.beliefs.Fremde ?? 0) * 0.15 - t.anxiety * 0.1, 0.03, 0.95);
      const go = (yes: boolean) => { if (yes && a.alive && this.visit === v) this.sell(a, v, g, lead); };
      const ai = s.ai;
      if (ai && asked < 3 && r.chance(0.5)) {
        const pr = ai.askNoul(persona(s, a, [lead], true) + T.tradeSituation({ from: v.from, lead: this.name(lead), good: GOOD_DE[g] ?? g, price: price.toFixed(2), usual: (PRICE[g] ?? 1).toFixed(2), zoll: Math.round(this.zoll * 100), name: a.info.name, coins: Math.round(a.coins) }),
          T.tradeQuestion(this.name(a), a.info.sex === "f", this.jobName(a.info.job, a)), T.tradeYes(GOOD_DE[g] ?? g), T.tradeNo);
        if (pr) { asked++; this.cnt("jeff_handel"); void pr.then((p) => go(r.chance(p === null ? ruleP : 0.7 * p + 0.3 * ruleP))); continue; }
      }
      go(r.chance(ruleP));
    }
    // the traders sell too: rich villagers buy luxury, the council buys what the village lacks
    if (s.geld?.enabled) s.geld.marketDay(v, lead); // [Money] consumer goods for the households (replaces the flat luxury purchases)
    else for (const a of r.shuffle(this.adults(18).filter((x) => x.coins > 70)).slice(0, 6)) {
      if (!r.chance(0.25 + a.info.temperament.curiosity * 0.2)) continue;
      const spend = Math.min(a.coins * 0.12, r.range(6, 25));
      a.coins -= spend; lead.coins += spend;
      v.bought["waren"] = (v.bought["waren"] ?? 0) + spend;
      this.ycnt("gekauft_taler", spend);
      s.setEmotion(a, "joy", 0.4); a.mood = Math.min(1, a.mood + 0.03);
      if (r.chance(0.3)) s.story(`kauf:${a.info.id}`, 40, "misc", T.luxuryStory(this.name(a), this.name(lead), r.pick(T.luxuries), Math.round(spend)), [a.info.id, lead.info.id], 0);
    }
    s.herde.trade(lead); // [Herds]
    const ec = s.economy;
    for (const g of ["eisen", "werkzeug", "glas"] as const) {
      const want = ec.demand(g);
      if (want < 2 || s.treasury < 150) continue;
      const n = Math.min(want, g === "eisen" ? 20 : 8), cost = n * (PRICE[g] ?? 4) * 1.3;
      if (s.treasury < cost + 100) continue;
      s.treasury -= cost; ec.add(g, n, "karawane");
      v.bought[g] = (v.bought[g] ?? 0) + n;
      this.ycnt("rat_kauf", cost);
      s.story(`ratkauf:${g}`, 20, "misc", T.councilBuy(Math.round(n), goodN(g, Math.round(n)), Math.round(cost)), [lead.info.id], 0);
    }
  }
  /** price per unit the traders offer today (demand, how much they already bought, trade lever) */
  private offer(v: Visit, g: string): number {
    const base = PRICE[g] ?? 1, d = v.demand[g] ?? 1, sold = v.sold[g] ?? 0;
    const sat = 1 / (1 + sold / (60 / Math.max(0.1, base)));
    return base * d * sat * this.mult("handel") * this.s.meister.quality(g) /* [Craft] a known maker */ * (this.stadt ? 1.05 : 1);
  }
  private sell(a: Agent, v: Visit, g: string, lead: Agent) {
    const s = this.s, r = this.r, ec = s.economy;
    const sur = this.surplus(g);
    if (sur < 1) return;
    const skill = a.life?.skill ?? 0.4;
    // how much: a share of the surplus, more for the eager, limited by the traders' purse
    let n = Math.floor(Math.min(sur * r.range(0.08, 0.25) * (0.7 + skill), 2000 / Math.max(0.05, PRICE[g] ?? 1) * 0.1));
    if (n < 1) n = 1;
    let price = this.offer(v, g);
    // haggling: stubborn & sociable sellers vs. the trader
    const t = a.info.temperament, lt = lead.info.temperament;
    const hag = clamp(1 + (t.stubbornness * 0.5 + t.sociability * 0.3 - lt.stubbornness * 0.4 - lt.sociability * 0.2) * 0.3 + r.range(-0.06, 0.06), 0.82, 1.25);
    const guild = s.gilden?.isMember?.("handwerk", a) ? 1.05 : 1; // [Guilds] Zunftpreis
    price *= hag * guild;
    let total = n * price;
    const lim = Math.max(0, lead.coins + 300 - v.taler);
    if (total > lim) { n = Math.floor(lim / price); total = n * price; }
    if (n < 1 || !ec.take(g, n)) return;
    // cheating traders: false weights
    let cheated = false;
    if (v.cheat > 0 && r.chance(0.5)) {
      const noticed = r.chance(clamp(t.curiosity * 0.5 + (s.discovered.includes("rechenbrett") ? 0.25 : 0) + (a.info.job === "merchant" ? 0.2 : 0)));
      if (noticed) {
        v.caught++; this.ycnt("betrug_bemerkt");
        s.setRel(a, lead, (a.rel[lead.info.id] ?? 0) - 0.3); s.setEmotion(a, "anger", 0.6);
        s.story(`betrug:${v.leader}`, 10, "conflict", T.cheatCaught(this.name(a), this.name(lead), Math.round(v.cheat * 100)), [a.info.id, lead.info.id]);
        v.cheat = Math.max(0, v.cheat - 0.15);
      } else { total *= 1 - v.cheat; cheated = true; this.ycnt("betrogen", n * price - total); }
    }
    // market toll – or smuggling past the collector
    let zoll = total * this.zoll;
    const c = a.info.conscience;
    if (zoll > 0.5 && c < 0.4 && r.chance(0.5 * (1 - c / 0.4) + (a.coins < 20 ? 0.1 : 0))) {
      const vogt = this.ag(this.stadt?.offices["marktvogt"]);
      const pCatch = 0.25 + (vogt ? 0.3 : 0) + (s.living().some((x) => x.info.job === "watchman" && !x.inside && s.hour() > 7) ? 0.1 : 0);
      if (r.chance(pCatch)) {
        const fine = Math.min(a.coins + total - zoll, zoll * 3);
        s.treasury += fine + zoll; a.coins += total - zoll - fine;
        this.dr().addRep(a, -0.15); s.setEmotion(a, "shame", 0.6);
        v.caught++; this.ycnt("schmuggel_erwischt"); this.ycnt("zoll", zoll + fine);
        s.story(`schmuggel:${a.info.id}`, 30, "conflict", T.smuggleCaught(this.name(a), GOOD_DE[g] ?? g, vogt ? { name: this.name(vogt), f: vogt.info.sex === "f" } : undefined, Math.round(fine)), [a.info.id, ...(vogt ? [vogt.info.id] : [])]);
        this.addLog("wirtschaft", T.smuggleLog(this.name(a), Math.round(fine)), "minus", 2);
      } else { zoll = 0; v.smuggled++; this.ycnt("schmuggel"); a.coins += total; s.remember(a, T.smuggleMemory(GOOD_DE[g] ?? g)); }
    } else { s.treasury += zoll; a.coins += total - zoll; this.ycnt("zoll", zoll); }
    lead.coins = Math.max(0, lead.coins - total);
    v.sold[g] = (v.sold[g] ?? 0) + n; v.taler += total; v.zoll += zoll;
    this.ycnt("verkauf_taler", total); this.ycnt("verkaeufe"); this.ycnt("verkauft:" + g, n);
    s.setEmotion(a, cheated ? "calm" : "joy", 0.35);
    s.remember(a, T.saleMemory(n, goodN(g, n), this.name(lead), Math.round(total), zoll));
    if (total >= 25 || r.chance(0.15)) s.story(`verkauf:${a.info.id}`, 20, "misc", T.saleStory(this.name(a), n, goodN(g, n), Math.round(total), zoll, hag > 1.08 ? 1 : hag < 0.92 ? -1 : 0), [a.info.id, lead.info.id], 0);
    // the trader walks over: visible deal at the market
    if (!a.task || a.task.kind !== "sleep") {
      const m = this.byKind("market");
      if (m && s.hour() >= 8 && s.hour() < 18 && !a.task?.noTalk) s.assign(a, { kind: "entw_handel", activity: "trading", duration: this.r.range(20, 40), intentWalk: T.tradeWalk(GOOD_DE[g] ?? g), intentDo: T.tradeDo(s.first(lead), GOOD_DE[g] ?? g), dest: m.door, carryWalk: g === "brot" ? "bread" : g === "korn" || g === "mehl" ? "wheat" : "tools", wander: { tiles: s.neighbourTiles(m.door, 1), next: 0 } });
    }
  }
  private leave(v: Visit) {
    const s = this.s, r = this.r;
    // maybe someone stays: a craftsman, a scholar – or a trader who liked it here
    let stayer: Agent | undefined;
    const cands = v.ids.map((id) => this.ag(id)).filter((x): x is Agent => !!x);
    const roomy = !s.wohnen.crowded();
    const base = TUNING.bleiben * this.mult("zuzug") * (v.kind === "geselle" ? 1.6 : v.kind === "gelehrter" ? 0.8 : 0.5) * (roomy ? 1 : 0.35) * (this.dr().strangersAllowed() ? 1 : 0);
    if (cands.length && r.chance(clamp(base))) {
      stayer = cands.sort((x, y) => Object.values(y.rel).reduce((n, q) => n + Math.max(0, q), 0) - Object.values(x.rel).reduce((n, q) => n + Math.max(0, q), 0))[0];
    }
    if (stayer) this.settle(stayer, v);
    for (const a of cands) if (a !== stayer) this.depart(a);
    const goods = Object.entries(v.sold).filter(([, n]) => n >= 1).map(([g, n]) => `${Math.round(n)} ${goodN(g, Math.round(n))}`);
    const txt = v.kind === "haendler"
      ? T.leaveTrader({ name: v.name, goods, taler: Math.round(v.taler), zoll: Math.round(v.zoll), smuggled: v.smuggled, caught: v.caught, stayer: stayer ? this.name(stayer) : undefined })
      : T.leaveOther({ name: v.name, ideas: v.ideas.map((id) => HYP.get(id)?.short).filter((x): x is string => !!x).slice(0, 2), stayer: stayer ? this.name(stayer) : undefined });
    this.chron(stayer ? "arrival" : "misc", txt, stayer ? [stayer.info.id] : [], false);
    // the market toll comes up in the council now and then: sellers want it lower, an empty treasury wants it higher
    const dr = this.dr();
    if (v.kind === "haendler" && !dr.hasMotion?.("entw_zoll") && this.day() - (this.asked["zoll"] ?? -999) > 120) {
      const seller = this.r.pick(this.adults(20).filter((a) => PRODUCES[a.info.job] && a.info.temperament.stubbornness > 0.5));
      if (s.treasury < 300) { this.asked["zoll"] = this.day(); dr.motion({ kind: "ext", ext: "entw_zoll", dir: 1, prio: 2 }); }
      else if (v.zoll > 25 && seller && this.r.chance(0.25)) { this.asked["zoll"] = this.day(); dr.motion({ kind: "ext", ext: "entw_zoll", dir: -1, prio: 2, by: seller.info.id }); }
    }
    if (v.kind === "haendler") s.ordnung.onCaravan(v); // [Order]
    s.nachbarn.onLeave(v.town, v); // [Neighbours]
    if (v.kind === "haendler") this.addLog("wirtschaft", T.leaveLog(v.name, goods, Math.round(v.taler), Math.round(v.zoll)), "info", 2);
    this.visits.push({ kind: v.kind, name: v.name, day: this.day(), taler: Math.round(v.taler), zoll: Math.round(v.zoll), ...(stayer ? { stayed: stayer.info.name } : {}) });
    if (this.visits.length > 30) this.visits.shift();
    this.visit = undefined;
    this.viewCache = undefined;
  }
  private depart(a: Agent) {
    const s = this.s;
    if (!a.alive) return;
    if (a.convId !== undefined) s.endConv(a.convId);
    a.alive = false; a.deathAbs = s.T; a.cause = SIM_T.cause.movedOn; a.task = undefined; a.say = undefined;
    const home = s.bById.get(a.info.homeId);
    if (home) home.residents = (home.residents ?? []).filter((id) => id !== a.info.id);
    s.outbox.push({ type: "agentDied", id: a.info.id, cause: SIM_T.cause.movedOn });
  }
  /** a visitor settles: a new villager with fresh traits and some know-how from outside */
  private settle(a: Agent, v: Visit) {
    const s = this.s, r = this.r;
    v.staying = a.info.id;
    const empty = s.buildings.find((b) => b.kind === "house" && !(b.residents ?? []).some((id) => s.agents.get(id)?.alive));
    if (empty) s.moveHome(a, empty.id);
    let job: Job = a.info.job;
    if (job === "merchant" || job === "scholar") { const dem = s.economy.jobDemand(job) ?? 0; if (dem < -0.5) job = s.economy.pickJob(a, undefined); }
    if (job !== a.info.job) s.setJob(a, job);
    a.workId = s.workplaceFor(job, a);
    const l = s.life.ensure(a);
    l.arrived = this.day();
    if (!empty) { const d = this.day(); l.goals.push({ kind: "haus", state: "aktiv", since: d, until: d + 360, progress: 0, steps: 0 }); }
    this.former.push(a.info.id);
    this.ycnt("zugezogen");
    this.addLog("volk", T.stayedLog(this.name(a), this.jobName(job, a), v.from), "neu", 3);
    s.outbox.push({ type: "agentAdded", agent: a.info });
    s.gespraech.stranger(a);
    this.dr().onArrival(a);
    for (const x of s.living()) if (x !== a && x.info.temperament.curiosity > 0.65 && r.chance(0.3)) s.setEmotion(x, "curious", 0.4);
  }

  // ================================================================== 5. Town charter
  private dailyStadt(d: number) {
    const s = this.s, r = this.r, dr = this.dr();
    if (!this.stadt) {
      if (this.pop() < TUNING.stadtPop || this.era < TUNING.stadtEra || s.treasury < TUNING.stadtGebuehr + 100) return;
      if (d - (this.rejected["stadtrecht"] ?? -999) < 90 || d - (this.asked["stadtrecht"] ?? -999) < 30 || dr.hasMotion?.("entw_stadtrecht")) return;
      this.asked["stadtrecht"] = d;
      dr.motion({ kind: "ext", ext: "entw_stadtrecht", prio: 4 });
      this.chron("event", T.townDebate(this.pop()), [], false);
      return;
    }
    const st = this.stadt;
    // the mayor's salary, elections, conflicts
    if (d % 7 === 4) { const m = this.ag(st.mayor); if (m && s.treasury > 20) { s.treasury -= 5; m.coins += 5; this.ycnt("amt_lohn", 5); } }
    if (!this.ag(st.mayor) || d >= st.nextElection) this.election();
    for (const [k, id] of Object.entries(st.offices)) if (!this.ag(id)) delete st.offices[k];
    this.fillOffices();
    if (r.chance(0.04)) this.townConflict();
  }
  grantStadt(god: boolean): string {
    const s = this.s, d = this.day();
    if (this.stadt) return "";
    if (!god) s.treasury = Math.max(0, s.treasury - TUNING.stadtGebuehr);
    this.stadt = { since: d, nextElection: d, offices: {} };
    const elder = this.adults(55).sort((x, y) => this.dr().repOf(y) + this.s.age(y) / 100 - (this.dr().repOf(x) + this.s.age(x) / 100))[0];
    if (elder) this.stadt.elder = elder.info.id;
    this.ycnt("stadtrecht");
    this.chron("festival", T.charterChron, [], true);
    this.addLog("aemter", T.charterLog, "neu", 5);
    for (const a of this.r.shuffle(s.living()).slice(0, 40)) s.setEmotion(a, (a.beliefs.Neues ?? 0) > -0.2 ? "joy" : "fear", 0.5);
    this.election();
    this.cache = undefined;
    this.checkDiscoveries();
    return T.stadtGranted;
  }
  private election() {
    const s = this.s, r = this.r, st = this.stadt!;
    const dr = this.dr();
    const cands = this.adults(28).filter((a) => !["priest", "juggler", "philosopher", "mathematician", "mystic", "pilgrim", "peddler"].includes(a.info.job) && s.age(a) < 70)
      .map((a) => ({ a, w: dr.repOf(a) * 2 + a.info.temperament.sociability + (a.beliefs.Obrigkeit ?? 0) * 0.3 + a.coins / 400 + (st.mayor === a.info.id ? 0.4 : 0) + s.wahl.weight(a) /* [Election] promises kept */ + r.range(0, 0.4) }))
      .sort((x, y) => y.w - x.w).slice(0, 3).map((x) => x.a);
    if (!cands.length) return;
    const votes = new Map<Agent, number>();
    for (const v of this.adults(18)) {
      const pick = cands.map((c) => ({ c, w: (v.rel[c.info.id] ?? 0) + dr.repOf(c) * 0.8 + (c === v ? 1 : 0) + r.range(0, 0.5) })).sort((x, y) => y.w - x.w)[0]!.c;
      votes.set(pick, (votes.get(pick) ?? 0) + 1);
    }
    const res = [...votes.entries()].sort((x, y) => y[1] - x[1]);
    const [win, wv] = res[0]!;
    const loser = res[1]?.[0];
    const again = st.mayor === win.info.id;
    st.mayor = win.info.id; st.mayorSince = again ? st.mayorSince : this.day(); st.nextElection = this.day() + 720;
    dr.addRep(win, 0.1);
    s.setEmotion(win, "joy", 0.8);
    s.remember(win, T.electedMemory(again));
    const tally = res.map(([a, n]) => `${this.name(a)} ${n}`).join(", ");
    this.chron("event", T.electedChron({ again, name: this.name(win), f: win.info.sex === "f", tally, loser: loser ? this.name(loser) : undefined, hard: !!loser && loser.info.temperament.stubbornness > 0.6 }), [win.info.id, ...(loser ? [loser.info.id] : [])], true);
    this.addLog("aemter", T.electedLog(again, win.info.sex === "f", this.name(win), wv), "neu", 4);
    if (loser && loser.info.temperament.stubbornness > 0.6) dr.onDispute(loser, win, 0.5, T.electionDispute);
    // the old elder feels pushed aside
    const el = this.ag(st.elder);
    if (el && el !== win && !again) { s.setRel(el, win, (el.rel[win.info.id] ?? 0) - 0.1); s.remember(el, T.elderMemory(this.name(win))); }
    this.ycnt("wahlen");
    void wv;
  }
  private fillOffices() {
    const s = this.s, st = this.stadt!;
    const taken = new Set([st.mayor, ...Object.values(st.offices)]);
    const pick = (f: (a: Agent) => boolean, score: (a: Agent) => number) => this.adults(20).filter((a) => !taken.has(a.info.id) && f(a)).sort((x, y) => score(y) - score(x))[0];
    const want: [string, (a: Agent) => boolean, (a: Agent) => number][] = [
      ["schreiber", (a) => a.info.job === "teacher" || a.info.job === "scholar" || a.info.job === "mathematician", (a) => a.info.temperament.curiosity],
      ["marktvogt", (a) => a.info.job === "merchant" || a.info.job === "innkeeper", (a) => a.info.conscience],
      ["buettel", (a) => a.info.job === "watchman" || a.info.job === "hunter", (a) => 1 - a.info.temperament.anxiety],
    ];
    for (const [k, f, sc] of want) {
      if (st.offices[k]) continue;
      const a = pick(f, sc);
      if (!a) continue;
      st.offices[k] = a.info.id; taken.add(a.info.id);
      const title = T.offices[k]!.m;
      s.remember(a, T.officeMemory(title));
      this.dr().addRep(a, 0.05);
      s.story(`amt:${k}`, 30, "event", T.officeStory(this.name(a), a.info.sex === "f" ? T.offices[k]!.f : title), [a.info.id], 0);
      this.addLog("aemter", T.officeLog(title, this.name(a)), "neu", 3);
    }
  }
  private townConflict() {
    const s = this.s, r = this.r, st = this.stadt!, dr = this.dr();
    const m = this.ag(st.mayor);
    if (!m) return;
    const el = this.ag(st.elder), vogt = this.ag(st.offices["marktvogt"]);
    const zunft = s.gilden?.view?.()?.guilds?.find((g) => g.kind === "handwerk" && !g.dissolved);
    const opts: (() => void)[] = [];
    if (el && el !== m) opts.push(() => { dr.onDispute(el, m, 0.4, T.conflictElderWhy); s.story("stadtstreit:aeltester", 40, "conflict", T.conflictElder(this.name(el), this.name(m)), [el.info.id, m.info.id]); });
    if (zunft?.masterId) { const zm = this.ag(zunft.masterId); if (zm && zm !== m) opts.push(() => { dr.onDispute(zm, m, 0.3, T.conflictGuildWhy); s.story("stadtstreit:zunft", 40, "conflict", T.conflictGuild(m.info.sex === "f", this.name(m), this.name(zm)), [zm.info.id, m.info.id]); }); }
    if (vogt) opts.push(() => { const c = r.pick(this.adults(20).filter((a) => PRODUCES[a.info.job])); if (!c || c === vogt) return; dr.onDispute(c, vogt, 0.3, T.conflictTollWhy); s.story("stadtstreit:zoll", 40, "conflict", T.conflictToll(this.name(c), this.name(vogt)), [c.info.id, vogt.info.id]); if (r.chance(0.3) && !dr.hasMotion?.("entw_zoll")) dr.motion({ kind: "ext", ext: "entw_zoll", dir: -1, prio: 2 }); });
    if (this.projects.some((p) => p.id === "stadtmauer")) opts.push(() => { const f = r.pick(this.adults(20).filter((a) => a.info.job === "farmer")); if (!f) return; dr.onDispute(f, m, 0.25, T.conflictWallWhy); s.story("stadtstreit:mauer", 40, "conflict", T.conflictWall(this.name(f), this.name(m)), [f.info.id, m.info.id]); });
    if (s.treasury < 200) opts.push(() => { if (!dr.hasMotion?.("entw_zoll")) dr.motion({ kind: "ext", ext: "entw_zoll", dir: 1, prio: 2, by: m.info.id }); s.story("stadtstreit:kasse", 40, "event", T.conflictTreasury(this.name(m)), [m.info.id]); });
    if (!opts.length) return;
    r.pick(opts)();
    this.ycnt("stadtstreit");
  }

  // ================================================================== god mode
  god(ev: GodEvent): boolean {
    const s = this.s;
    switch (ev) {
      case "entw_karawane": if (this.visit) this.visit.until = this.day(); else this.arrive(); return true;
      case "entw_entdeckung": {
        const h = TREE.find((x) => x.truth && this.canThink(x) && !s.discovered.includes(x.id));
        const a = s.living().filter((x) => x.info.job === "scholar" || x.info.job === "teacher")[0] ?? this.adults(20)[0];
        if (!h || !a) return true;
        a.ideas[h.id] = { conf: 0.95, tests: 3, successes: 3, heard: 4, since: s.T, seen: 1 };
        s.discovered.push(h.id);
        this.chron("discovery", T.godDiscovery(this.name(a), h.text), [a.info.id], true);
        this.checkDiscoveries();
        return true;
      }
      case "entw_projekt": {
        if (this.projects.length) { const p = this.projects[0]!; p.done = p.need; p.miss = {}; this.finishProject(p); return true; }
        const p = PROJECTS.find((x) => this.projectOpen(x));
        if (p) { s.treasury += p.taler; this.projectVote(p.id, true); }
        return true;
      }
      case "entw_stadtrecht": if (!this.stadt) this.grantStadt(true); else this.election(); return true;
    }
    return false;
  }

  // ================================================================== views
  view(): EntwView | undefined {
    if (!this.enabled) return undefined;
    const s = this.s;
    if (this.viewCache && s.T - this.viewAt < 30) return this.viewCache;
    this.viewAt = s.T;
    const disc = s.discovered, active = new Set(this.activeLaws());
    const tree = TREE.filter((h) => h.truth).map((h) => ({
      id: h.id, short: h.short, tier: h.tier, unlock: h.unlock ?? "",
      req: [...h.requires.map((r) => HYP.get(r)?.short ?? r), ...(h.when && !WHEN[h.when](s) ? [whenName(h.when)] : [])],
      state: (active.has(h.id) ? "bekannt" : disc.includes(h.id) ? "vergessen" : s.living().some((a) => (a.ideas[h.id]?.conf ?? 0) > 0.2) ? "vermutet" : this.canThink(h) ? "offen" : "gesperrt") as "bekannt" | "vergessen" | "vermutet" | "offen" | "gesperrt",
      hint: this.hint(h.id) > 1 || undefined,
    }));
    const next = ERAS[this.era];
    const ap = s.living().filter((a) => a.life?.apprentice && s.age(a) < 17);
    const v = this.visit;
    const lev = (["feld", "acker", "muehle", "verderb", "gesund", "kinder", "lehre", "forschung", "bau", "handel", "werkzeug", "fisch", "jagd"] as Lever[])
      .map((l) => ({ l, v: this.mult(l) })).filter((x) => Math.abs(x.v - 1) > 0.005).map((x) => ({ name: LEVER_DE[x.l], pct: Math.round((x.v - 1) * 100) }));
    const y = this.years[String(s.year())] ?? {}, py = this.years[String(s.year() - 1)] ?? {};
    const st = this.stadt;
    const c = this.center();
    this.viewCache = {
      era: this.era, eraName: ERAS[this.era - 1]!.name, eraDesc: ERAS[this.era - 1]!.desc,
      next: next ? { name: next.name, laws: next.laws + this.trueDiscovered() - this.baseLaws() /* [Knowledge] */, key: (next.key ?? []).filter((k) => !disc.includes(k)).map((k) => HYP.get(k)?.short ?? k), stadt: next.n >= 6 && !st } : undefined,
      laws: this.trueDiscovered(), lawsTotal: HYPS.filter((h) => h.truth).length,
      thisYear: y["entdeckungen"] ?? 0, lastYear: py["entdeckungen"] ?? 0,
      tree, levers: lev,
      projects: this.projects.map((p) => ({ id: p.id, name: PROJECT.get(p.id)!.name, progress: r2(Math.min(1, p.done / p.need)), missing: Object.entries(p.miss).map(([g, n]) => `${Math.round(n)} ${goodN(g, Math.round(n))}`) })),
      built: Object.entries(this.built).filter(([, n]) => n > 0).map(([id, n]) => ({ id, name: PROJECT.get(id)?.name ?? id, n })),
      possible: PROJECTS.filter((p) => this.projectOpen(p)).map((p) => ({ name: p.name, taler: p.taler })),
      locked: this.projectsLocked(),
      forest: this.s.forst.view(),
      roads: { grade: this.roadGrade(), pct: Math.round((this.mult("weg") * this.mudFactor(true) - 1) * 100), muddy: this.muddy() },
      lehrlinge: ap.map((a) => ({ id: a.info.id, name: a.info.name, age: Math.floor(s.age(a)), job: this.jobName(a.life!.apprentice!.job, a), master: this.ag(a.life!.apprentice!.masterId)?.info.name })).slice(0, 30),
      visit: v ? { kind: v.kind, name: v.name, from: v.from, daysLeft: Math.max(0, v.until - this.day()), ids: v.ids.filter((id) => this.ag(id)), taler: Math.round(v.taler), zoll: Math.round(v.zoll), sold: Object.entries(v.sold).map(([g, n]) => `${Math.round(n)} ${goodN(g, Math.round(n))}`), ideas: v.ideas.map((id) => HYP.get(id)?.short ?? id), wagons: v.wagons } : undefined,
      visits: this.visits.slice(-6).reverse().map((x) => ({ name: x.name, day: x.day, taler: x.taler, zoll: x.zoll, stayed: x.stayed })),
      trade: { zoll: this.zoll, year: { verkauf: Math.round(y["verkauf_taler"] ?? 0), zoll: Math.round(y["zoll"] ?? 0), schmuggel: y["schmuggel"] ?? 0, erwischt: y["schmuggel_erwischt"] ?? 0, betrug: y["betrug_bemerkt"] ?? 0 }, lastYear: { verkauf: Math.round(py["verkauf_taler"] ?? 0), zoll: Math.round(py["zoll"] ?? 0) } },
      migrants: this.stats["zugezogen"] ?? 0,
      stadt: st ? { since: st.since, mayor: this.ag(st.mayor)?.info.name, mayorId: st.mayor, nextElection: st.nextElection, offices: Object.entries(st.offices).map(([k, id]) => ({ amt: T.offices[k]?.m ?? k, name: this.ag(id)?.info.name ?? T.nothing, id })) } : undefined,
      stadtNeed: st ? undefined : { pop: this.pop(), need: TUNING.stadtPop, era: TUNING.stadtEra },
      fx: {
        paved: this.builtN("steinwege") > 0, lanterns: this.builtN("laternen") > 0, wall: this.builtN("stadtmauer") > 0 || this.projects.some((p) => p.id === "stadtmauer"),
        wallDone: this.builtN("stadtmauer") > 0, market: this.builtN("marktplatz") > 0,
        // [World] roads develop dirt → gravel (`schotterwege`) → stone (`steinwege`); the bridge art follows its level
        road: this.roadGrade(),
        bridge: this.builtN("steinbruecke") > 0 ? 3 : Math.max(1, this.s.geld?.lvlOf("bruecke") ?? 1),
        cx: r2(c.x), cy: r2(c.y), R: this.wallRadius(),
        wagons: v?.wagons ? v.wagons : 0, era: this.era, lit: r2(this.s.geld?.eff("laternen") ?? 1), // [Money]
        // [Visuals2] garlands on projects finished in the last 7 days, the running inauguration
        einweihung: Object.entries(this.builtDay).filter(([id, d]) => this.builtN(id) > 0 && s.T / MINUTES_PER_DAY - d < 7).map(([id, d]) => ({ id, days: r2(Math.max(0, s.T / MINUTES_PER_DAY - d - 0.5)) })),
        fest: this.fest ? { id: this.fest.id, x: this.fest.x, y: this.fest.y, on: s.T >= this.fest.from } : undefined,
      },
    };
    return this.viewCache;
  }
  detail(a: Agent): { entw?: { amt?: string; lehrling?: string; besuch?: string; zugezogen?: boolean } } {
    const st = this.stadt, o: { amt?: string; lehrling?: string; besuch?: string; zugezogen?: boolean } = {};
    const f = a.info.sex === "f";
    if (st?.mayor === a.info.id) o.amt = f ? T.mayor.f : T.mayor.m;
    else if (st) for (const [k, id] of Object.entries(st.offices)) if (id === a.info.id) o.amt = f ? T.offices[k]!.f : T.offices[k]!.m;
    if (st?.elder === a.info.id && !o.amt) o.amt = f ? T.elder.f : T.elder.m;
    const ap = a.life?.apprentice;
    if (ap && this.s.age(a) < 17) { const m = this.ag(ap.masterId); o.lehrling = T.apprenticeLabel(f, this.jobName(ap.job, a), m?.info.name, this.s.age(a) < 15); }
    if (this.isVisitor(a)) o.besuch = this.visit && this.visit.ids.includes(a.info.id) ? T.visitLabel(this.visit.name, this.visit.from) : T.envoy; // [Crashfix] envoy has no visit
    if (this.former.includes(a.info.id)) o.zugezogen = true;
    return Object.keys(o).length ? { entw: o } : {};
  }
  personaLine(a: Agent): string | undefined {
    const d = this.detail(a).entw;
    if (!d) return undefined;
    const p: string[] = [];
    if (d.amt) p.push(T.personaOffice(d.amt, this.stadt?.mayor === a.info.id));
    if (d.lehrling) p.push(d.lehrling);
    if (d.besuch) p.push(T.personaPassing(d.besuch));
    if (d.zugezogen) p.push(T.personaStayed);
    return p.join(". ") + ".";
  }
  headline(text: string): string | undefined {
    return T.headlines.find(([test]) => test(text))?.[1];
  }
  /** items for the monthly / yearly report */
  berichtItems(fromDay: number, toDay: number): Record<string, { text: string; tag: "neu" | "plus" | "minus" | "info" | "weg"; prio?: number; short?: string }[]> {
    const out: Record<string, { text: string; tag: "neu" | "plus" | "minus" | "info" | "weg"; prio?: number; short?: string }[]> = {};
    if (!this.enabled) return out;
    const push = (sec: string, x: { text: string; tag: "neu" | "plus" | "minus" | "info" | "weg"; prio?: number; short?: string }) => (out[sec] ??= []).push(x);
    for (const e of this.log) if (e.day >= fromDay && e.day <= toDay) push(e.sec, { text: e.text, tag: e.tag, prio: e.prio, short: e.text.replace(/\*\*/g, "").split(/[–(]/)[0]!.trim() });
    // sums over the period
    let verkauf = 0, zoll = 0, schm = 0;
    for (const v of this.visits) if (v.day >= fromDay && v.day <= toDay) { verkauf += v.taler; zoll += v.zoll; }
    void schm;
    const vNow = this.view();
    if (vNow) {
      push("wissen", { text: T.reportEra(vNow.eraName, vNow.laws, vNow.lawsTotal, vNow.next?.name), tag: "info" });
      if (vNow.projects.length) push("bauten", { text: T.reportBuilding(vNow.projects.map((p) => ({ name: p.name, pct: Math.round(p.progress * 100), missing: p.missing }))), tag: "info" });
      if (verkauf || zoll) push("wirtschaft", { text: T.reportTrade(Math.round(verkauf), Math.round(zoll), Math.round(this.zoll * 100)), tag: "plus", prio: 3 });
      if (vNow.lehrlinge.length) push("aemter", { text: T.reportApprentices(vNow.lehrlinge.length, vNow.lehrlinge.filter((l) => l.age < 15).length), tag: "info" });
      if (vNow.stadt) push("aemter", { text: T.reportTown(vNow.stadt.since % DAYS_PER_YEAR + 1, Math.floor(vNow.stadt.since / DAYS_PER_YEAR) + 1, vNow.stadt.mayor ?? T.nothing, vNow.stadt.offices.map((o) => `${o.amt} ${o.name}`).join(", ") || T.nothing), tag: "info" });
    }
    return out;
  }
  /** numbers for the offline test runner */
  testRow(): Record<string, unknown> {
    const s = this.s, y = this.years[String(s.year())] ?? {};
    return {
      era: this.era, laws: this.trueDiscovered(), active: this.activeLaws().length, projActive: this.projects.map((p) => `${p.id}:${Math.round(p.done / p.need * 100)}`).join(","),
      built: Object.entries(this.built).map(([k, n]) => (n > 1 ? `${k}×${n}` : k)).join(","), appr: s.living().filter((a) => a.life?.apprentice && s.age(a) < 17).length,
      apprYoung: s.living().filter((a) => a.life?.apprentice && s.age(a) < 15).length, visits: this.stats["besuche"] ?? 0, visitors: this.stats["besucher"] ?? 0,
      migrants: this.stats["zugezogen"] ?? 0, sales: Math.round(this.stats["verkauf_taler"] ?? 0), zoll: Math.round(this.stats["zoll"] ?? 0), smuggle: this.stats["schmuggel"] ?? 0,
      smuggleCaught: this.stats["schmuggel_erwischt"] ?? 0, cheatCaught: this.stats["betrug_bemerkt"] ?? 0, stadt: this.stadt ? `T${this.stadt.since}` : "", mayor: this.ag(this.stadt?.mayor)?.info.name ?? "",
      fields: s.land.view().fields, discYear: y["entdeckungen"] ?? 0,
    };
  }
  finalReport() { return { discDay: this.discDay, eraDay: this.eraDay, builtDay: this.builtDay, years: this.years, stats: this.stats, visits: this.visits, stadt: this.stadt }; }

  // ================================================================== persistence
  save(): EntwSave {
    return { v: 1, seen: this.seen, discDay: this.discDay, era: this.era, eraDay: this.eraDay, hints: this.hints, ripe: this.ripe, projects: this.projects, built: this.built, builtDay: this.builtDay,
      asked: this.asked, rejected: this.rejected, zoll: this.zoll, nextCaravan: this.nextCaravan, visit: this.visit, visits: this.visits, years: this.years, stadt: this.stadt, stats: this.stats, log: this.log, former: this.former, hofMig: this.hofMig };
  }
  load(d?: Partial<EntwSave>) {
    const s = this.s;
    if (!d) {
      // old save: everything discovered so far counts as announced; era from the discoveries; first visitors in a few days
      this.seen = [...s.discovered];
      this.era = 1; this.era = Math.max(1, this.eraFor());
      this.nextCaravan = this.day() + 6 + Math.floor(s.rng.next() * 14);
      return;
    }
    Object.assign(this, {
      seen: d.seen ?? [...s.discovered], discDay: d.discDay ?? {}, era: d.era ?? 1, eraDay: d.eraDay ?? {}, hints: d.hints ?? {}, ripe: d.ripe ?? {}, projects: d.projects ?? [], built: d.built ?? {},
      builtDay: d.builtDay ?? {}, asked: d.asked ?? {}, rejected: d.rejected ?? {}, zoll: d.zoll ?? TUNING.zollStart, nextCaravan: d.nextCaravan ?? -1, visit: d.visit, visits: d.visits ?? [],
      years: d.years ?? {}, stadt: d.stadt, stats: d.stats ?? {}, log: d.log ?? [], former: d.former ?? [],
    });
    this.hofMig = !!(d as { hofMig?: boolean }).hofMig; // [Farmstead]
    if (this.visit && !this.visit.ids.some((id) => s.agents.get(id)?.alive)) this.visit = undefined;
    this.cache = undefined; this.viewCache = undefined;
  }
}
