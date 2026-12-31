// TheCity — [Guilds] guilds and the "Collegium in the Mist" (key GKind "kollegium").
//   Six guilds emerge over the village months (none on day 1), each with a master (special title), members,
//   a treasury (kasse), a meeting place, a reputation in the village and – for the secret ones – a secrecy flag:
//   • Craft guild (guildmaster): craftspeople; guild price + quality, apprentices of members learn faster and
//     are released from their apprenticeship into the guild, a guild sign on the members' houses, a "botcher" can be barred.
//   • Merchants' guild (trademaster): merchants + innkeeper; market days, commission on the grain cart
//     (land.ts), profits in scarcity (grain profiteering) → conflict with the "Teilen" belief and the craftsmen.
//   • Thieves' guild (Shadow King, secret): meets in the tavern cellar; organised break-ins, fencing,
//     protection money from merchants, bribes for the night watch; secret until a member is caught or betrays.
//   • Night watch (watch captain): the watchmen, paid weekly by the village council from the common purse
//     (council vote); fewer thefts, fires caught earlier; bribable by the thieves.
//   • Assassins' guild (Widowmaker, very rare and hidden): a contract needs a deep feud, a lot of money and a
//     weak conscience; it can fail, be exposed and smash the whole guild. HARD LIMITS (checked again right
//     before every attempt): at most one murder per village year, never with fewer than 60 villagers,
//     never against anyone younger than 18 (the rule says 14 – we stay well above it).
//   • Collegium in the Mist (Magister): a tower (BuildingKind "kollegium") built from real goods, money and work;
//     curious, calm villagers (philosopher and master of reckoning first). Research: systematic experiments on the
//     village's natural laws (knowledge.ts test() with better odds), debunking superstition, writing laws into
//     the book so they do not die with the last knower. Magic: invented rules found by trial (full moon,
//     night, dawn, fasting, three casters …); failures can backfire (mostly harmless; deaths practically never,
//     only with ≥ 60 villagers and at most every 3 years). Conflicts: the priest (ban on sorcery), the Being
//     (dislikes competition), merchants (buy knowledge), thieves (steal it).
// Decisions: via AIBrain.askNoul/askChoice (shared drama budget + own daily cap), rules as fallback.
// Chronicle: own small budget (story() with cooldowns, important things via addChron).
// Hooks (all marked "[Guilds]"): sim.ts, drama.ts (theft odds, caught/loot, fire watch), knowledge.ts (test odds,
// knowledge kept in the book), land.ts (grain cart), ai/persona.ts, monatsbericht.ts, newspaper.ts, main.ts.
import { DAYS_PER_YEAR, MINUTES_PER_DAY, type Building, type BerichtItem, type ChronicleEntry, type GildeView, type GildenView, type GodEvent, type Job, type Season } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import { clamp, r2 } from "./rng.ts";
import { persona } from "./ai/persona.ts";
import { conscienceCurve } from "./ai/brain.ts";
import { HYP, HYPS, convinced } from "./knowledge.ts"; // [Development] prereqsMet
import { T, type HowExposed } from "./text/gilden.ts";

export const GILDEN_GODS: GodEvent[] = ["gilde_gruenden", "gilde_diebe", "gilde_auftrag", "gilde_durchbruch"];
export type GKind = GildeView["kind"];
const KINDS: GKind[] = ["handwerk", "haendler", "nachtwache", "kollegium", "diebe", "witwen"];
const DAY = MINUTES_PER_DAY;
const KOLLEG_ID = "bKollegium";
/** hard limits of the Assassinengilde */
const MURDER_MIN_POP = 60;
const MURDER_MIN_AGE = 18; // the rule says "never children (< 14)"; we keep a wide margin
/** LLM questions per village day from this module (on top of the shared drama budget) */
const JEFF_PER_DAY = 6;

const GN = T.guild;
const DEF: Record<GKind, { name: string; title: [string, string]; member?: [string, string]; secret: boolean; max: number; art: string }> = {
  handwerk: { ...GN.handwerk, secret: false, max: 40 },
  haendler: { ...GN.haendler, secret: false, max: 9 },
  diebe: { ...GN.diebe, secret: true, max: 7 },
  nachtwache: { ...GN.nachtwache, secret: false, max: 12 },
  witwen: { ...GN.witwen, secret: true, max: 3 },
  kollegium: { ...GN.kollegium, secret: false, max: 9 },
};
const CRAFT: Job[] = ["smith", "baker", "carpenter", "weaver", "miller", "brickmaker", "limeburner", "glassmaker", "woodcutter", "charcoaler"];
const TRADE: Job[] = ["merchant", "innkeeper"];
const NO_GUILD: Job[] = ["pilgrim", "peddler", "child"];
/** guild sign per job (same keys as server/houses.ts) */
const SIGN: Partial<Record<Job, string>> = { smith: "schmied", baker: "baecker", weaver: "weber", miller: "mueller", woodcutter: "holz", merchant: "haendler", innkeeper: "wirt", scholar: "gelehrt", teacher: "gelehrt" };

// ---------------------------------------------------------------- magic: invented rules of this world
interface Ctx { night: boolean; dawn: boolean; full: boolean; season: Season; fasting: boolean; group: number }
interface SpellDef { name: string; rule: string; hint: string; ok: (c: Ctx) => boolean; cost: number; real: boolean; coins?: number }
const SP = T.spells;
const SPELLS: Record<string, SpellDef> = {
  irrlicht: { ...SP.irrlicht, hint: "night", ok: (c) => c.night, cost: 0.15, real: true },
  wachstum: { ...SP.wachstum, hint: "fullmoon", ok: (c) => c.full && (c.season === "spring" || c.season === "summer"), cost: 0.45, real: true },
  heilhand: { ...SP.heilhand, hint: "fasting", ok: (c) => c.fasting, cost: 0.3, real: true },
  nebel: { ...SP.nebel, hint: "dawn", ok: (c) => c.dawn && (c.season === "autumn" || c.season === "winter"), cost: 0.25, real: true },
  regen: { ...SP.regen, hint: "fullmoon", ok: (c) => c.full && c.group >= 3, cost: 0.35, real: true },
  gold: { ...SP.gold, hint: "", ok: () => false, cost: 0.2, real: false, coins: 3 },
  liebe: { ...SP.liebe, hint: "", ok: () => false, cost: 0.1, real: false, coins: 1 },
};
const HARMLESS = T.harmless;

interface Gilde {
  kind: GKind; founded: number; master?: string; members: string[]; since: Record<string, number>;
  kasse: number; ruf: number; secret: boolean; exposed: boolean; exposedDay?: number; dissolved?: number;
  events: { day: number; text: string }[];
  price?: number;                    // handwerk: guild price (0.05 moderate … 0.15 high)
  pfuscher?: Record<string, number>; // handwerk: botchers barred until day
  lehr?: Record<string, string>;     // handwerk: apprentice → member master
  bribed?: string[];                 // diebe: bribed watchmen
  refused?: Record<string, number>;  // diebe: merchants who refused to pay (until day)
  suspicion?: number;                // diebe: what the night watch suspects 0..2
  meetDay?: number;                  // diebe: weekday of the cellar meeting
  pay?: number; unpaid?: number;     // nachtwache: coins per watchman per week; weeks unpaid
}
interface Contract { client: string; target: string; price: number; day: number; at: number }
interface Murder { day: number; year: number; victim: string; client: string; by: string; solved?: boolean }
interface Spell { tries: number; succ: number; known: boolean; found?: number; stolen?: boolean; fail?: number }
interface Kolleg {
  built: boolean; builtDay?: number;
  bau?: { mat: Record<string, number>; got: Record<string, number>; work: number; need: number; money: number; moneyGot: number; started: number; wait?: string; asked?: boolean };
  book: string[]; bookDay: Record<string, number>; debunked: string[]; tally: Record<string, [number, number]>;
  spells: Record<string, Spell>;
  grudge?: number; banned?: number; incidents: number;
  session?: { at: number; dawn: boolean; done?: boolean };
  nextSession: number; fullMoonWish?: boolean;
  fx: { kind: "irrlicht" | "nebel" | "fehlschlag"; until: number }[];
  lastMagicDeathYear: number;
  lastMagic?: number; // day of the last spell attempt (the priest only preaches against fresh sorcery)
}
interface Plan { at: number; kind: "einbruch" | "turm"; thief: string; victim?: string }
interface LogE { day: number; kind: GKind; text: string; pub: boolean; tag?: BerichtItem["tag"] }

export interface GildenSave {
  v: 1; startDay: number; next: Partial<Record<GKind, number>>;
  gilden: Gilde[]; past: Gilde[];
  contracts: Contract[]; murders: Murder[]; lastMurderYear: number;
  kolleg?: Kolleg; stance: Record<string, number>; cnt: Record<string, number>;
  theftYears: Record<string, [number, number]>; lastStory: number; motionDay: Record<string, number>;
  hoechstpreis?: number; nebelUntil?: number; plans: Plan[]; log: LogE[]; meetAt?: number; meetDone?: number;
  zunftAt?: number; alliance?: Record<string, boolean>;
}

const sig = (x: number) => 1 / (1 + Math.exp(-x));

export class Gilden {
  /** false = module off (baseline tests): every hook returns a neutral value */
  enabled = true;
  startDay = -1;
  next: Partial<Record<GKind, number>> = {};
  gilden: Gilde[] = [];
  past: Gilde[] = [];
  contracts: Contract[] = [];
  murders: Murder[] = [];
  lastMurderYear = -1;
  kolleg?: Kolleg;
  stance: Record<string, number> = {};
  cnt: Record<string, number> = {};
  theftYears: Record<string, [number, number]> = {};
  lastStory = -99;
  motionDay: Record<string, number> = {};
  hoechstpreis = -1;
  nebelUntil = -1;
  plans: Plan[] = [];
  log: LogE[] = [];
  meetAt = -1; meetDone = -1;
  zunftAt = -1;
  alliance: Record<string, boolean> = {};
  private registered = false;
  private jeffToday = 0; private jeffDay = -1;
  private memo = new Map<string, Gilde[]>(); private memoAt = -1;
  private viewCache?: GildenView; private viewAt = -1;
  private attending = new Set<string>();

  constructor(private s: Sim) {}

  // ================================================================== small helpers
  private get r() { return this.s.rng; }
  private day() { return this.s.dayAbs(); }
  private c(k: string, n = 1) { this.cnt[k] = (this.cnt[k] ?? 0) + n; }
  private ag(id?: string) { const a = id ? this.s.agents.get(id) : undefined; return a?.alive ? a : undefined; }
  private name(a: Agent) { return a.info.name; }
  private first(a: Agent) { return this.s.first(a); }
  private when(d: number) { return T.when(Math.floor(d / DAYS_PER_YEAR) + 1, (d % DAYS_PER_YEAR) + 1); }
  private dr() {
    return this.s.drama as unknown as {
      extMotions: Record<string, unknown>; motion(q: unknown): void; hasMotion(e: string, k?: string): boolean;
      addRep(a: Agent, d: number): void; repOf(a: Agent): number; onDispute(a: Agent, b: Agent, w: number, why?: string): void;
      feuds: Record<string, { g: number; st: number }>; injured: Record<string, number>; record: Record<string, number>;
      depart(a: Agent, cause: string, text: string, kind?: ChronicleEntry["kind"]): void; priest(): Agent | undefined;
      timer?: (t: { at: number; kind: string; a?: string; b?: string; s?: string; n?: number }) => void; stats: Record<string, number>;
    };
  }
  private eco() { return this.s.economy as unknown as { take(g: string, n: number): boolean; add(g: string, n: number, src?: string): void; has(g: string, n?: number): boolean; plots?: { st: number; bonus?: number }[]; weather: number }; }
  private isFig(a: Agent) { try { return !!this.s.figures.kindOf(a); } catch { return false; } }
  private adults(min = 16) { return this.s.living().filter((a) => this.s.age(a) >= min && !NO_GUILD.includes(a.info.job)); }
  /** [Watch room] is there a paid night watch? */
  hasWatch() { return !!this.g("nachtwache"); }
  private g(k: GKind) { return this.gilden.find((x) => x.kind === k && x.dissolved === undefined); }
  private masterOf(g: Gilde) { return this.ag(g.master); }
  private membersOf(g: Gilde) { return g.members.map((id) => this.ag(id)).filter((a): a is Agent => !!a); }
  private title(g: Gilde, a: Agent) { return DEF[g.kind].title[a.info.sex === "f" ? 1 : 0]; }
  private moonFull() { const m = this.day() % 30; return m >= 14 && m <= 16; }
  private watchOn() { try { return clamp(this.s.life.nightWatch(), 0, 0.7); } catch { return 0; } }
  private nightNow() { const h = this.s.hour(); return h >= 21 || h < 5; }
  /** guilds of an agent (cached per village minute-ish) */
  guildsOf(a: Agent): Gilde[] {
    if (this.memoAt !== this.s.T) { this.memo.clear(); this.memoAt = this.s.T; for (const g of this.gilden) if (g.dissolved === undefined) for (const id of g.members) { const l = this.memo.get(id); if (l) l.push(g); else this.memo.set(id, [g]); } }
    return this.memo.get(a.info.id) ?? [];
  }
  private dirty() { this.memoAt = -1; this.viewCache = undefined; }
  isMember(k: GKind, a: Agent) { return this.guildsOf(a).some((g) => g.kind === k); }
  private addLog(kind: GKind, text: string, pub: boolean, tag?: BerichtItem["tag"]) {
    this.log.push({ day: this.day(), kind, text, pub, ...(tag ? { tag } : {}) });
    if (this.log.length > 160) this.log.shift();
    const g = this.g(kind) ?? [...this.gilden].reverse().find((x) => x.kind === kind);
    if (g) { g.events.push({ day: this.day(), text }); if (g.events.length > 10) g.events.shift(); }
    this.dirty();
  }
  /** everyday guild stories: own budget (one every 4 days, important ones every 2) */
  private tell(key: string, cool: number, kind: ChronicleEntry["kind"], text: string, ids: string[], prio = 1, witness = 4): boolean {
    const d = this.day();
    if (d - this.lastStory < (prio >= 2 ? 2 : 4)) { this.c("story_gespart"); return false; }
    const ok = this.s.story(key, cool, kind, text, ids, witness);
    if (ok) { this.lastStory = d; this.c("chron"); this.c("story"); }
    return ok;
  }
  private chron(kind: ChronicleEntry["kind"], text: string, ids: string[], all = false) {
    const e = this.s.addChron(kind, text, ids, 4);
    if (all) for (const a of this.s.living()) this.s.learn(a, e.id);
    this.c("chron"); this.lastStory = this.day();
    return e;
  }
  private addRel(a: Agent, b: Agent, d: number) { if (a !== b) this.s.setRel(a, b, (a.rel[b.info.id] ?? 0) + d); }
  private stanceKey(a: GKind, b: GKind) { return [a, b].sort().join("+"); }
  private st(a: GKind, b: GKind) { return this.stance[this.stanceKey(a, b)] ?? 0; }
  private addSt(a: GKind, b: GKind, d: number) { const k = this.stanceKey(a, b); this.stance[k] = clamp((this.stance[k] ?? 0) + d, -1, 1); }

  /** yes/no via the LLM (persona + situation), rules as fallback. `need` → moral decision shaped by the conscience curve (yes = the moral option) */
  private yesNo(a: Agent, present: Agent[], lage: string, instr: string, yes: string, no: string, ruleP: number, cb: (yes: boolean) => void, need?: number) {
    const ai = this.s.ai;
    if (this.jeffDay !== this.day()) { this.jeffDay = this.day(); this.jeffToday = 0; }
    if (ai && this.jeffToday < JEFF_PER_DAY) {
      const pr = ai.askNoul(persona(this.s, a, present, true) + T.lagePrefix + lage, instr, yes, no);
      if (pr) {
        this.jeffToday++; this.c("jeff_gefragt");
        void pr.then((p) => {
          if (p !== null) this.c("jeff_antwort");
          const q = p === null ? ruleP : need !== undefined ? conscienceCurve(p, a, need) : 0.7 * p + 0.3 * ruleP;
          try { cb(this.r.chance(q)); } catch (e) { console.error("[gilden]", e); }
        });
        return;
      }
    }
    cb(this.r.chance(ruleP));
  }
  private choose(a: Agent, lage: string, instr: string, opts: Record<string, string>, rule: () => string, cb: (k: string) => void) {
    const ai = this.s.ai;
    if (this.jeffDay !== this.day()) { this.jeffDay = this.day(); this.jeffToday = 0; }
    if (ai && this.jeffToday < JEFF_PER_DAY) {
      const pr = ai.askChoice(persona(this.s, a, [], true) + T.lagePrefix + lage, instr, opts);
      if (pr) { this.jeffToday++; this.c("jeff_gefragt"); void pr.then((k) => { try { cb(k && opts[k] ? k : rule()); } catch (e) { console.error("[gilden]", e); } }); return; }
    }
    cb(rule());
  }

  // ================================================================== who fits where
  /** suitability 0..~1.5 for a guild; −1 = not eligible */
  fit(k: GKind, a: Agent): number {
    const s = this.s, t = a.info.temperament, b = a.beliefs, age = s.age(a);
    if (!a.alive || age < 16 || NO_GUILD.includes(a.info.job)) return -1;
    const mine = this.guildsOf(a).map((g) => g.kind);
    const skill = a.life?.skill ?? 0.3;
    const rec = this.dr().record?.[a.info.id] ?? 0;
    switch (k) {
      case "handwerk": {
        if (!CRAFT.includes(a.info.job)) return -1;
        const pf = this.g("handwerk")?.pfuscher?.[a.info.id];
        if (pf !== undefined && pf > this.day()) return -1;
        return 0.45 + skill * 0.35 + Math.max(0, b.Obrigkeit ?? 0) * 0.1 + t.sociability * 0.15 + (a.info.job === "woodcutter" || a.info.job === "charcoaler" ? -0.15 : 0);
      }
      case "haendler":
        if (!TRADE.includes(a.info.job)) return -1;
        return 0.5 + (a.coins > 100 ? 0.15 : 0) - (b.Teilen ?? 0) * 0.15 + t.stubbornness * 0.1 - ((b.Teilen ?? 0) > 0.6 ? 0.2 : 0);
      case "diebe": {
        if (["priest", "watchman"].includes(a.info.job) || mine.includes("nachtwache") || a.info.conscience >= 0.5 || this.isFig(a) || age < 16) return -1;
        return (0.5 - a.info.conscience) * 1.6 + a.numbness * 0.6 + Math.min(2, rec) * 0.15 + (a.coins < 20 ? 0.15 : 0) + (1 - (b.Obrigkeit ?? 0)) * 0.1 - ((b.Glaube ?? 0) > 0.5 ? 0.15 : 0);
      }
      case "nachtwache":
        return a.info.job === "watchman" && !mine.includes("diebe") ? 1 : -1;
      case "witwen":
        if (age < 22 || age > 60 || ["priest", "watchman"].includes(a.info.job) || this.isFig(a) || a.info.conscience >= 0.28 || mine.includes("nachtwache")) return -1;
        return (0.28 - a.info.conscience) * 3 + a.numbness * 0.8 + Math.min(2, rec) * 0.2 + t.stubbornness * 0.2 + (mine.includes("diebe") ? 0.2 : 0);
      case "kollegium": {
        const fk = (() => { try { return s.figures.kindOf(a); } catch { return undefined; } })();
        const special = a.info.job === "philosopher" || a.info.job === "mathematician";
        if (a.info.job === "priest" || (fk && !special)) return -1;
        if (!special && (t.curiosity < 0.5 || t.anxiety > 0.55)) return -1;
        return t.curiosity * 0.6 + (1 - t.anxiety) * 0.3 + Math.max(0, b.Neues ?? 0) * 0.3 - Math.max(0, b.Glaube ?? 0) * 0.25
          + (special ? 0.6 : a.info.job === "scholar" || a.info.job === "teacher" ? 0.2 : a.info.job === "healer" ? 0.1 : 0);
      }
    }
  }
  private leader(a: Agent) { const t = a.info.temperament; return t.stubbornness * 0.5 + t.sociability * 0.3 + (a.life?.skill ?? 0.3) * 0.3 + Math.min(1, a.coins / 200) * 0.2 + Math.max(0, this.dr().repOf?.(a) ?? 0) * 0.3; }

  // ================================================================== founding
  private found(k: GKind, founder: Agent, initial: Agent[], why: string) {
    const s = this.s, d = this.day();
    const g: Gilde = { kind: k, founded: d, master: founder.info.id, members: [founder.info.id], since: { [founder.info.id]: d }, kasse: 0, ruf: DEF[k].secret ? 0 : 0.1, secret: DEF[k].secret, exposed: false, events: [] };
    if (k === "handwerk") { g.price = 0.08; g.pfuscher = {}; g.lehr = {}; }
    if (k === "diebe") { g.bribed = []; g.refused = {}; g.suspicion = 0; g.meetDay = this.r.int(0, 5); }
    if (k === "nachtwache") { g.pay = 4; g.unpaid = 0; }
    this.gilden.push(g);
    for (const a of initial) if (a !== founder && g.members.length < DEF[k].max) this.join(g, a, true);
    this.dirty();
    this.c("found:" + k); this.cnt["foundDay:" + k] = d;
    const title = this.title(g, founder);
    const names = this.membersOf(g).filter((x) => x !== founder).slice(0, 4).map((x) => this.first(x));
    s.remember(founder, T.foundedMem(DEF[k].name, title));
    s.setEmotion(founder, DEF[k].secret ? "curious" : "joy", 0.6);
    const fname = this.name(founder);
    const txt: Record<GKind, string> = {
      handwerk: T.foundText.handwerk(fname, DEF.handwerk.name, g.members.length, title),
      haendler: T.foundText.haendler(fname, DEF.haendler.name, title, names),
      nachtwache: T.foundText.nachtwache(fname, DEF.nachtwache.name, g.members.length, founder.info.sex, title),
      kollegium: T.foundText.kollegium(fname, DEF.kollegium.name, names),
      diebe: "", witwen: "",
    };
    if (DEF[k].secret) {
      this.addLog(k, k === "diebe" ? T.foundSecret.diebe(fname, DEF.diebe.name, g.members.length) : T.foundSecret.witwen(fname, why), false);
    } else {
      this.chron(k === "kollegium" ? "discovery" : "event", txt[k], g.members.slice(0, 4), true);
      this.addLog(k, T.foundLog(fname, g.members.length, why), true, "neu");
    }
    if (k === "kollegium") this.startKolleg(founder);
    return g;
  }
  private join(g: Gilde, a: Agent, quiet = false) {
    if (g.members.includes(a.info.id) || g.dissolved !== undefined) return;
    g.members.push(a.info.id); g.since[a.info.id] = this.day();
    this.dirty(); this.c("join:" + g.kind);
    const m = this.masterOf(g);
    if (m && m !== a) { this.addRel(a, m, 0.08); this.addRel(m, a, 0.05); }
    this.s.remember(a, T.joinMem(DEF[g.kind].name));
    if (g.kind === "handwerk") this.giveSign(a);
    if (g.kind === "diebe" || g.kind === "witwen") { a.numbness = clamp(a.numbness + 0.05); }
    if (!quiet) {
      this.addLog(g.kind, T.joinLog(this.name(a)), !g.secret);
      if (!g.secret && this.r.chance(0.35)) this.tell(`gilde_beitritt:${g.kind}`, 12, "misc", T.joinTell(this.name(a), DEF[g.kind].name, m ? this.name(m) : undefined), [a.info.id]);
    }
  }
  private leave(g: Gilde, a: Agent, why: string, pub = !g.secret) {
    g.members = g.members.filter((id) => id !== a.info.id);
    delete g.since[a.info.id];
    if (g.bribed) g.bribed = g.bribed.filter((id) => id !== a.info.id);
    this.dirty(); this.c("leave:" + g.kind);
    this.addLog(g.kind, T.leaveLog(this.name(a), why), pub);
    if (g.master === a.info.id) this.succession(g);
  }
  private succession(g: Gilde) {
    const ms = this.membersOf(g).filter((x) => x.info.id !== g.master);
    if (!ms.length) { this.dissolve(g, T.why.noMember, false); return; }
    const nm = ms.sort((x, y) => this.leader(y) - this.leader(x))[0]!;
    g.master = nm.info.id;
    this.dirty();
    this.s.remember(nm, T.succMem(this.title(g, nm), DEF[g.kind].name));
    this.addLog(g.kind, T.succLog(this.name(nm), this.title(g, nm), nm.info.sex), !g.secret);
    if (!g.secret) this.tell(`gilde_meister:${g.kind}`, 30, "event", T.succTell(DEF[g.kind].name, this.title(g, nm), this.name(nm), nm.info.sex), [nm.info.id], 2);
  }
  private dissolve(g: Gilde, why: string, pub: boolean, cool = 150) {
    if (g.dissolved !== undefined) return;
    g.dissolved = this.day();
    this.next[g.kind] = this.day() + cool;
    if (g.kasse > 0 && g.exposed) { this.s.treasury += g.kasse; g.kasse = 0; }
    this.gilden = this.gilden.filter((x) => x !== g);
    this.past.push(g); if (this.past.length > 8) this.past.shift();
    this.contracts = g.kind === "witwen" ? [] : this.contracts;
    this.c("dissolve:" + g.kind);
    this.addLog(g.kind, T.dissolved(DEF[g.kind].name, pub, why), pub, "weg");
    this.dirty();
  }

  /** daily: should a guild be founded now? */
  private foundings() {
    const d = this.day(), s = this.s, r = this.r;
    for (const k of KINDS) {
      if (this.g(k)) continue;
      const due = this.next[k] ?? Infinity;
      if (d < due) continue;
      if (k === "nachtwache") { this.nachtwacheMotion(); continue; }
      if (k === "witwen" && (s.living().length < MURDER_MIN_POP || !r.chance(0.08))) continue; // [bolder] was 0.03
      if (k !== "witwen" && !r.chance(0.2)) continue;
      this.tryFound(k);
    }
  }
  private tryFound(k: GKind, forced = false): boolean {
    const s = this.s, r = this.r;
    const cands = this.adults(k === "witwen" ? 22 : 16).map((a) => ({ a, f: this.fit(k, a) })).filter((x) => x.f > (k === "kollegium" ? 0.55 : 0.45)).sort((x, y) => y.f - x.f);
    const need: Record<GKind, number> = { handwerk: 3, haendler: 2, diebe: 2, nachtwache: 1, witwen: 1, kollegium: 1 };
    if (cands.length < need[k]) { if (!forced) this.next[k] = this.day() + 20; return false; }
    if (k === "witwen" && s.living().length < MURDER_MIN_POP) return false;
    let founder = cands.slice(0, 4).sort((x, y) => (y.f + this.leader(y.a)) - (x.f + this.leader(x.a)))[0]!.a;
    if (k === "kollegium") { const sp = cands.find((x) => x.a.info.job === "philosopher" || x.a.info.job === "mathematician"); if (sp && r.chance(0.7)) founder = sp.a; }
    const initial = cands.filter((x) => x.a !== founder && (forced || x.f > 0.6) && r.chance(k === "handwerk" ? 0.55 : k === "witwen" ? 0 : 0.5)).slice(0, k === "handwerk" ? 6 : k === "diebe" ? 2 : 3).map((x) => x.a);
    if (k === "kollegium") for (const x of cands) if ((x.a.info.job === "philosopher" || x.a.info.job === "mathematician") && x.a !== founder && !initial.includes(x.a)) initial.push(x.a);
    if (k === "diebe" && !initial.length && cands[1]) initial.push(cands[1].a === founder ? cands[0]!.a : cands[1].a);
    const lage: Record<GKind, string> = {
      handwerk: T.foundLage.handwerk(this.name(founder), cands.length),
      haendler: T.foundLage.haendler(this.name(founder), cands.length),
      diebe: T.foundLage.diebe(this.name(founder), cands.length - 1),
      witwen: T.foundLage.witwen(this.name(founder), cands.length),
      kollegium: T.foundLage.kollegium(this.name(founder), cands.length),
      nachtwache: "",
    };
    const go = (yes: boolean) => {
      if (!yes || !founder.alive || this.g(k)) { this.next[k] = this.day() + (forced ? 1 : 15); return; }
      this.found(k, founder, initial.filter((x) => x.alive), k === "witwen" ? T.whyWitwen(r2(founder.info.conscience), r2(founder.numbness)) : "");
    };
    if (forced) { go(true); return true; }
    if (k === "diebe" || k === "witwen") {
      // moral decision: yes = resist
      const resist = k === "witwen" ? 0.55 + founder.info.conscience * 0.8 - founder.numbness * 0.4 : 0.35 + founder.info.conscience - founder.numbness * 0.4 - (founder.coins < 15 ? 0.15 : 0);
      this.yesNo(founder, initial.slice(0, 2), lage[k], k === "witwen" ? T.foundAsk.witwen(this.name(founder)) : T.foundAsk.diebe(this.name(founder)),
        T.foundYes.witwen, k === "witwen" ? T.foundNo.witwen : T.foundNo.diebe, clamp(resist, 0.05, 0.95), (resistYes) => go(!resistYes), 0.6);
    } else {
      this.yesNo(founder, initial.slice(0, 2), lage[k], T.foundAsk.other(this.name(founder), DEF[k].name), T.foundYes.other, T.foundNo.other, k === "kollegium" ? 0.75 : 0.7, go);
    }
    return true;
  }

  // ================================================================== daily
  daily() {
    if (!this.enabled) return;
    const s = this.s, d = this.day();
    this.register();
    if (this.startDay < 0) {
      this.startDay = d;
      // the first guilds emerge within a few village months
      this.next = { handwerk: d + this.r.int(15, 30), haendler: d + this.r.int(30, 50), nachtwache: d + this.r.int(25, 45), kollegium: d + this.r.int(40, 70), diebe: d + this.r.int(50, 90), witwen: d + this.r.int(90, 160), /* [bolder] was 150-260 */ ...this.next };
    }
    this.cleanup();
    this.foundings();
    this.memberships();
    for (const g of [...this.gilden]) {
      try {
        if (g.kind === "handwerk") this.dailyHandwerk(g, d);
        else if (g.kind === "haendler") this.dailyHaendler(g, d);
        else if (g.kind === "diebe") this.dailyDiebe(g, d);
        else if (g.kind === "nachtwache") this.dailyWache(g, d);
        else if (g.kind === "witwen") this.dailyWitwen(g, d);
        else if (g.kind === "kollegium") this.dailyKolleg(g, d);
      } catch (e) { console.error("[gilden] daily", g.kind, e); }
    }
    if (d % 7 === 4) this.weeklyConflicts();
    // dues: members with money pay a coin a week into the treasury
    if (d % 7 === 1) for (const g of this.gilden) for (const a of this.membersOf(g)) if (a.coins > 25) { a.coins -= 1; g.kasse += 1; }
    for (const g of this.gilden) g.ruf = clamp(g.ruf * 0.995, -1, 1);
    // once a month the public guilds hand a surplus back to their members (guild feast, payout) – no money sink
    if (d % 30 === 25) for (const g of this.gilden) {
      if (g.secret || g.kind === "kollegium" && this.kolleg?.bau || g.kasse < 60) continue;
      const ms = this.membersOf(g); if (!ms.length) continue;
      const out = g.kasse * 0.6; g.kasse -= out; for (const a of ms) a.coins += out / ms.length;
      this.c("ausschuettung", out);
    }
    this.fx(); this.dirty();
  }
  private cleanup() {
    for (const g of [...this.gilden]) {
      const dead = g.members.filter((id) => !this.ag(id));
      if (dead.length) { g.members = g.members.filter((id) => this.ag(id)); for (const id of dead) delete g.since[id]; if (g.bribed) g.bribed = g.bribed.filter((id) => this.ag(id)); this.dirty(); }
      // members that no longer fit their trade-based guild leave quietly (job change)
      for (const a of this.membersOf(g)) if ((g.kind === "handwerk" || g.kind === "haendler" || g.kind === "nachtwache") && this.fit(g.kind, a) < 0 && g.master !== a.info.id) this.leave(g, a, T.why.otherJob);
      if (g.master && !this.ag(g.master)) this.succession(g);
      if (g.dissolved === undefined && !g.members.length) this.dissolve(g, T.why.noMembers, false);
    }
    this.contracts = this.contracts.filter((c) => this.ag(c.client) && this.ag(c.target));
  }

  /** join / leave decisions (LLM for the person, rules as fallback) */
  private memberships() {
    const r = this.r;
    for (const g of this.gilden) {
      if (g.kind === "witwen") continue;
      const k = g.kind;
      // automatic: every watchman belongs to the paid watch
      if (k === "nachtwache") { for (const a of this.adults(16)) if (this.fit("nachtwache", a) > 0 && !g.members.includes(a.info.id)) this.join(g, a); continue; }
      if (g.members.length < DEF[k].max && r.chance(k === "handwerk" ? 0.5 : 0.35)) {
        const cands = this.adults(16).filter((a) => !g.members.includes(a.info.id)).map((a) => ({ a, f: this.fit(k, a) })).filter((x) => x.f > 0.5);
        if (cands.length) {
          const { a, f } = r.weighted(cands, (x) => x.f);
          const m = this.masterOf(g);
          const rufTxt = g.secret ? "" : T.rufTxt(g.ruf > 0.25 ? "good" : g.ruf < -0.25 ? "bad" : "mixed");
          const lage = `${T.invite(m ? `${this.name(m)} (${this.title(g, m)})` : undefined, this.name(a), DEF[k].name, DEF[k].art, g.members.length)}${rufTxt}${k === "kollegium" ? T.inviteExtra.kollegium : k === "handwerk" ? T.inviteExtra.handwerk : ""}`;
          if (k === "diebe") {
            const resist = clamp(0.3 + a.info.conscience * 1.2 - a.numbness * 0.5 - (a.coins < 15 ? 0.15 : 0), 0.05, 0.95);
            this.yesNo(a, m ? [m] : [], lage + T.inviteExtra.diebe, T.joinThiefAsk(this.name(a)), T.joinThiefYes, T.joinThiefNo, resist, (yes) => { if (!yes && a.alive && this.g("diebe") === g) this.join(g, a); }, clamp(1 - a.coins / 60));
          } else {
            this.yesNo(a, m ? [m] : [], lage, T.joinAsk(this.name(a), DEF[k].name), T.joinYes, T.joinNo, clamp(f * 0.55 + g.ruf * 0.15, 0.05, 0.9), (yes) => { if (yes && a.alive && this.g(k) === g) this.join(g, a); });
          }
        }
      }
      // leaving: those who no longer fit, a guilty conscience among the thieves, quarrels with the master
      const ms = this.membersOf(g).filter((a) => a.info.id !== g.master);
      if (ms.length && r.chance(0.25)) {
        const a = r.pick(ms), f = this.fit(k, a), m = this.masterOf(g);
        const bad = m ? (a.rel[m.info.id] ?? 0) < -0.4 : false;
        if (k === "diebe" && (a.info.conscience > 0.42 || a.needs.faith > 0.75) && r.chance(0.3)) { this.leave(g, a, T.why.conscience); if (r.chance(0.25 + a.info.conscience * 0.3)) this.betray(g, a); }
        else if ((f < 0.3 || bad) && r.chance(0.3)) this.leave(g, a, bad ? T.why.quarrel(m ? this.first(m) : undefined) : T.why.noFit);
      }
    }
  }

  // ================================================================== Craft guild
  private giveSign(a: Agent) {
    const key = SIGN[a.info.job];
    const h = this.s.bById.get(a.info.homeId);
    if (!key || !h || h.kind !== "house" || !h.look || h.look.sign === key) return;
    h.look.sign = key;
    const t = this.s.time();
    h.look.log = [{ y: t.year, d: t.day, t: T.signLog }, ...(h.look.log ?? [])].slice(0, 12);
    this.s.outbox.push({ type: "houseLook", id: h.id, look: h.look });
    this.c("zunftzeichen");
  }
  private dailyHandwerk(g: Gilde, d: number) {
    const s = this.s, r = this.r, members = this.membersOf(g);
    // quality: members learn from each other; apprentices of members learn faster and are released into the guild
    for (const a of members) if (a.life) a.life.skill = clamp(a.life.skill + 0.0008);
    g.lehr ??= {};
    for (const a of s.living()) {
      const ap = a.life?.apprentice;
      if (ap?.masterId && g.members.includes(ap.masterId)) { g.lehr[a.info.id] = ap.masterId; if (a.life) a.life.skill = clamp(a.life.skill + 0.0012); }
      else if (g.lehr[a.info.id] && !ap) {
        const m = this.ag(g.lehr[a.info.id]);
        delete g.lehr[a.info.id];
        if (this.fit("handwerk", a) > 0 && !g.members.includes(a.info.id)) {
          this.join(g, a, true);
          this.addLog("handwerk", T.apprenticeLog(this.name(a), m ? this.name(m) : undefined), true);
          this.tell(`zunft_frei:${a.info.id}`, 1, "misc", T.apprenticeTell(this.name(a), DEF.handwerk.name, m ? this.name(m) : undefined), [a.info.id, ...(m ? [m.info.id] : [])]);
        }
      }
    }
    for (const [id, until] of Object.entries(g.pfuscher ?? {})) if (until <= d || !this.ag(id)) delete g.pfuscher![id];
    // weekly: guild price – members earn a little more from their customers
    if (d % 7 === 2) {
      const price = this.hoechstpreis > d ? Math.min(g.price ?? 0.08, 0.05) : (g.price ?? 0.08);
      const customers = s.living().filter((x) => s.age(x) >= 18 && x.coins > 30 && !g.members.includes(x.info.id));
      for (const a of members) {
        if (!customers.length) break;
        const c = r.pick(customers), amt = Math.min(c.coins - 25, 1 + price * 10);
        if (amt <= 0) continue;
        c.coins -= amt; a.coins += amt; this.c("zunftpreis", amt);
        if ((c.beliefs.Teilen ?? 0) > 0.3 && price > 0.1 && g.master) { const m = this.ag(g.master); if (m) this.addRel(c, m, -0.01); }
      }
      // barred botchers lose customers
      for (const id of Object.keys(g.pfuscher ?? {})) { const x = this.ag(id); if (x) x.coins = Math.max(0, x.coins - 2); }
    }
    // monthly guild evening at the smithy: the master sets the price, maybe a botcher is barred
    if (d % 28 === 10) this.zunftAt = d * DAY + 19 * 60;
    if (d % 28 === 11) this.zunftabend(g);
  }
  private zunftabend(g: Gilde) {
    const s = this.s, r = this.r, m = this.masterOf(g), d = this.day();
    if (!m) return;
    const members = this.membersOf(g);
    const opts = T.zunftOpts;
    const rule = () => (m.beliefs.Teilen ?? 0) > 0.3 ? "massvoll" : m.info.temperament.stubbornness > 0.6 ? "streng" : m.coins < 60 ? "hoch" : "massvoll";
    this.choose(m, T.zunftLage(this.name(m), DEF.handwerk.name, members.length, !!this.s.land.ration),
      T.zunftAsk(this.name(m)), opts, rule, (k) => {
        if (this.g("handwerk") !== g) return;
        const old = g.price ?? 0.08;
        g.price = k === "hoch" ? 0.15 : 0.06;
        if (k !== "streng" && Math.abs(old - g.price) > 0.05) {
          this.addLog("handwerk", T.zunftLog(k === "hoch"), true);
          if (k === "hoch") this.tell("zunft_preis", 40, "event", T.zunftTell(DEF.handwerk.name, this.r.chance(0.5)), [m.info.id]);
        }
        if (k === "streng" || r.chance(0.35)) this.maybePfuscher(g, m);
      });
    if (members.length && s.season() !== "winter") for (const a of members) a.mood = clamp(a.mood + 0.03, -1, 1);
    void d;
  }
  private maybePfuscher(g: Gilde, m: Agent) {
    const s = this.s, r = this.r;
    const cands = s.living().filter((x) => CRAFT.includes(x.info.job) && s.age(x) >= 18 && !g.members.includes(x.info.id) && !x.life?.apprentice && (x.life?.skill ?? 0.5) < 0.28 && !(g.pfuscher?.[x.info.id]));
    if (!cands.length) return;
    const x = r.pick(cands);
    g.pfuscher![x.info.id] = this.day() + 180;
    this.dr().addRep?.(x, -0.08);
    this.addRel(x, m, -0.2);
    this.dr().onDispute?.(x, m, 0.7, T.disputeGuildOrder);
    this.s.setEmotion(x, "anger", 0.6);
    this.s.remember(x, T.pfuscherMem(DEF.handwerk.name, this.name(m)));
    this.c("pfuscher");
    this.addLog("handwerk", T.pfuscherLog(this.name(x)), true);
    this.tell(`pfuscher:${x.info.id}`, 60, "conflict", T.pfuscherTell(DEF.handwerk.name, this.name(x), x.info.sex), [x.info.id, m.info.id], 2);
  }

  // ================================================================== Merchants' guild
  /** [Guilds] land.ts: the grain cart arrives – the merchants negotiated a better deal (extra rations) and take a commission */
  grainExtra(amount: number, cost: number): number {
    if (!this.enabled) return 0;
    const g = this.g("haendler");
    if (!g) return 0;
    const extra = Math.round(amount * 0.1);
    const fee = Math.min(this.s.treasury, Math.round(cost * 0.05));
    this.s.treasury -= fee; g.kasse += fee;
    g.ruf = clamp(g.ruf + 0.03, -1, 1);
    this.c("korn_vermittelt"); this.c("korn_extra", extra);
    this.addLog("haendler", T.grainLog(extra, fee), true);
    const m = this.masterOf(g);
    if (m) this.tell("haendler_korn", 30, "event", T.grainTell(this.name(m), DEF.haendler.name, extra, fee), [m.info.id]);
    return extra;
  }
  private dailyHaendler(g: Gilde, d: number) {
    const s = this.s, r = this.r, members = this.membersOf(g), m = this.masterOf(g);
    if (!m) return;
    // market day once a month: a little business for everyone, coins for the merchants
    if (d % 30 === 17 && s.season() !== "winter") {
      for (const a of members) a.coins += 3;
      for (const x of r.shuffle(s.living().filter((x) => s.age(x) >= 8)).slice(0, 10)) s.setEmotion(x, "joy", 0.3);
      g.ruf = clamp(g.ruf + 0.04, -1, 1);
      this.c("markttag");
      this.addLog("haendler", T.marketLog, true);
      this.tell("markttag", 45, "festival", T.marketTell(DEF.haendler.name, this.name(m)), [m.info.id]);
    }
    // scarcity: the merchants profit (grain profiteering) – unless the village council set a maximum price
    if (d % 7 === 5) {
      const reserve = (s.land as unknown as { reserve?: number }).reserve ?? 99;
      const scarce = s.land.ration > 0 || reserve < 14;
      if (scarce && this.hoechstpreis < d) {
        const payers = r.shuffle(s.living().filter((x) => s.age(x) >= 18 && x.coins > 15 && !g.members.includes(x.info.id))).slice(0, 10);
        let sum = 0;
        for (const p of payers) {
          const amt = r.int(1, 3); p.coins -= amt; sum += amt;
          if ((p.beliefs.Teilen ?? 0) > 0.3) { this.addRel(p, m, -0.05); if (r.chance(0.12)) this.dr().onDispute?.(p, m, 0.5, T.disputeGrain); }
        }
        for (const a of members) a.coins += sum * 0.7 / Math.max(1, members.length);
        g.kasse += sum * 0.3;
        g.ruf = clamp(g.ruf - 0.06, -1, 1);
        this.c("wucher"); this.c("wucher_taler", sum);
        this.addSt("haendler", "handwerk", -0.03);
        this.addLog("haendler", T.wucherLog(sum), true, "minus");
        this.tell("wucher", 25, "conflict", T.wucherTell(DEF.haendler.name, this.name(m)), [m.info.id], 2);
        // the village council may set a maximum price
        if (g.ruf < -0.2 && !this.dr().hasMotion?.("gilde_hoechstpreis") && d - (this.motionDay["hoechstpreis"] ?? -999) > 90) {
          this.motionDay["hoechstpreis"] = d;
          this.dr().motion?.({ kind: "ext", ext: "gilde_hoechstpreis", prio: 3 });
        }
      }
    }
  }

  // ================================================================== Night watch
  private nachtwacheMotion() {
    const s = this.s, d = this.day();
    const watchmen = this.adults(16).filter((a) => this.fit("nachtwache", a) > 0);
    if (!watchmen.length) { this.next.nachtwache = d + 30; return; }
    if (s.treasury < 60 || this.dr().hasMotion?.("gilde_nachtwache")) return;
    if (d - (this.motionDay["nachtwache"] ?? -999) < 30) return;
    this.motionDay["nachtwache"] = d;
    this.dr().motion?.({ kind: "ext", ext: "gilde_nachtwache", prio: 4 });
    this.c("motion_nachtwache");
  }
  private dailyWache(g: Gilde, d: number) {
    const s = this.s, members = this.membersOf(g);
    if (d % 7 === 0) {
      const due = (g.pay ?? 4) * members.length;
      if (s.treasury >= due) { s.treasury -= due; for (const a of members) a.coins += g.pay ?? 4; g.unpaid = 0; this.c("wache_lohn", due); }
      else { g.unpaid = (g.unpaid ?? 0) + 1; for (const a of members) { a.mood = clamp(a.mood - 0.05, -1, 1); s.remember(a, T.unpaidMem); } if (g.unpaid === 2) this.tell("wache_unbezahlt", 40, "conflict", T.unpaidTell(DEF.nachtwache.name), members.map((a) => a.info.id).slice(0, 3)); }
    }
    // investigations against the thieves (bribed watchmen look away)
    const diebe = this.g("diebe");
    if (diebe && !diebe.exposed) {
      const honest = members.filter((a) => !(diebe.bribed ?? []).includes(a.info.id)).length;
      if (honest && d - diebe.founded > 20 && this.r.chance(0.0025 * honest * (1 + (diebe.suspicion ?? 0)))) this.expose(diebe, "nachtwache", this.masterOf(g));
      diebe.suspicion = Math.max(0, (diebe.suspicion ?? 0) - 0.01);
    }
  }
  /** multiplier on everyday theft temptation (drama.ts dailyThieves) */
  theftMult(a: Agent): number {
    if (!this.enabled) return 1;
    let m = 1;
    const w = this.g("nachtwache"), di = this.g("diebe");
    const member = di?.members.includes(a.info.id);
    if (member) m *= 1.5;
    if (w && w.members.length && !(member && (di!.bribed ?? []).length)) m *= (w.unpaid ?? 0) >= 2 ? 0.92 : 0.78;
    return m;
  }
  /** change of the discovery chance of a theft (drama.ts theft) */
  discAdd(a: Agent): number {
    if (!this.enabled) return 0;
    let v = 0;
    const w = this.g("nachtwache"), di = this.g("diebe");
    const member = !!di?.members.includes(a.info.id);
    if (w && w.members.length && this.nightNow()) v += member && (di!.bribed ?? []).length ? 0 : 0.1;
    if (member) v -= 0.1; // lookouts
    if (member && this.nebelUntil > this.day()) v -= 0.12;
    return v;
  }
  /** extra night-watch protection against fire (drama.ts fireEvent) */
  fireWatch(): number {
    if (!this.enabled) return 0;
    const w = this.g("nachtwache");
    return w && w.members.length ? ((w.unpaid ?? 0) >= 2 ? 0.05 : 0.15) : 0;
  }

  // ================================================================== Thieves' guild
  private theftYear() { const y = String(this.s.year()); return (this.theftYears[y] ??= [0, 0]); }
  /** [Guilds] drama.ts: a thief was caught */
  onCaught(a: Agent, _victim: Agent) {
    if (!this.enabled) return;
    this.theftYear()[0]++;
    const g = this.g("diebe");
    if (!g || !g.members.includes(a.info.id) || g.exposed) return;
    g.suspicion = (g.suspicion ?? 0) + 0.3;
    if (this.r.chance(0.2 + a.info.conscience * 0.35)) this.expose(g, "gefasst", undefined, a);
  }
  /** [Guilds] drama.ts: a theft went unnoticed – guild members hand in a share of the loot */
  onLoot(a: Agent, amount: number) {
    if (!this.enabled) return;
    this.theftYear()[0]++;
    const g = this.g("diebe");
    if (!g || !g.members.includes(a.info.id) || amount <= 0) return;
    const share = Math.round(amount * 0.4);
    a.coins -= share; g.kasse += share;
    this.c("beute_anteil", share);
  }
  private dailyDiebe(g: Gilde, d: number) {
    const s = this.s, r = this.r;
    if (g.exposed) return;
    for (const [id, until] of Object.entries(g.refused ?? {})) if (until < d) delete g.refused![id];
    // weekly cellar meeting at 22:30
    if (d % 7 === (g.meetDay ?? 2) && this.membersOf(g).length >= 2) { this.meetAt = d * DAY + 22 * 60 + 30; this.meetDone = -1; }
    // betrayal: a member whose conscience stirs goes to the watch or the priest
    for (const a of this.membersOf(g)) {
      if (a.info.id === g.master) continue;
      if (r.chance(0.0015 * (a.info.conscience + a.needs.faith) * (this.g("nachtwache") ? 1.5 : 1))) { this.betray(g, a); break; }
    }
  }
  /** the secret meeting in the tavern cellar is over: share out, plan a break-in, protection money, bribes, fencing */
  private cellarMeeting(g: Gilde) {
    const s = this.s, r = this.r, d = this.day();
    const tavern = s.buildings.find((b) => b.kind === "tavern");
    const present = this.membersOf(g).filter((a) => a.inside === tavern?.id);
    this.c("keller_treffen");
    const m = this.masterOf(g);
    if (!m || present.length < 1) return;
    // fencing: goods from the village store disappear and turn into coins
    if (r.chance(0.5)) {
      const eco = this.eco();
      const opts: [string, number, number][] = [["werkzeug", 1, 9], ["tuch", 2, 6], ["naegel", 20, 4], ["kaese", 4, 3]];
      const o = r.pick(opts);
      if (eco.has(o[0], o[1] + 1) && eco.take(o[0], o[1])) { g.kasse += o[2]; this.c("hehlerei"); this.c("hehlerei_taler", o[2]); this.addLog("diebe", T.fenceLog(o[1], T.goodsFenced[o[0]] ?? o[0], o[2]), false); }
    }
    // share out: the master keeps the treasury, members get pocket money
    if (g.kasse > 30) { const each = Math.min(5, g.kasse * 0.25 / present.length); for (const a of present) { a.coins += each; g.kasse -= each; } }
    // plan a break-in tonight (01:00–03:00); at most 6 organised break-ins per village year (keeps it a story, not a plague)
    if (r.chance(0.3) && this.theftYear()[1] < 6) {
      const thieves = present.filter((a) => !this.dr().injured?.[a.info.id]);
      if (thieves.length) {
        const th = r.weighted(thieves, (a) => 1.2 - a.info.conscience + a.numbness);
        const ref = Object.keys(g.refused ?? {}).map((id) => this.ag(id)).filter((x): x is Agent => !!x);
        const rich = s.living().filter((v) => s.age(v) >= 18 && v.coins >= 40 && !g.members.includes(v.info.id) && v.info.homeId !== th.info.homeId);
        const victim = ref.length && r.chance(0.7) ? r.pick(ref) : rich.length ? r.weighted(rich, (v) => Math.sqrt(v.coins)) : undefined;
        if (victim) this.plans.push({ at: (d + 1) * DAY + r.range(60, 180), kind: "einbruch", thief: th.info.id, victim: victim.info.id });
      }
    }
    // protection money from the merchants (once a month)
    if (d % 28 < 7) this.schutzgeld(g, m);
    // bribe a watchman
    const w = this.g("nachtwache");
    if (w && g.kasse >= 12 && r.chance(0.25)) {
      const cands = this.membersOf(w).filter((x) => !(g.bribed ?? []).includes(x.info.id));
      if (cands.length) this.bribe(g, m, r.pick(cands), w);
    }
    // steal the Collegium's secrets
    const k = this.kolleg;
    if (k?.built && d % 30 >= 20 && d % 30 < 27 && r.chance(0.25)) this.plans.push({ at: (d + 1) * DAY + r.range(90, 200), kind: "turm", thief: r.pick(present).info.id });
  }
  private schutzgeld(g: Gilde, m: Agent) {
    const s = this.s, r = this.r;
    const marks = s.living().filter((x) => TRADE.includes(x.info.job) && s.age(x) >= 18 && !g.members.includes(x.info.id));
    for (const v of marks.slice(0, 3)) {
      const amt = r.int(4, 8);
      const ruleP = clamp(0.3 + v.info.temperament.anxiety * 0.5 - v.info.temperament.stubbornness * 0.3 + (this.g("nachtwache") ? -0.15 : 0.1), 0.05, 0.9);
      this.yesNo(v, [], T.schutzLage(this.name(v), amt, !!this.g("nachtwache")),
        T.schutzAsk(this.name(v)), T.schutzYes, T.schutzNo, ruleP, (pay) => {
          const gg = this.g("diebe");
          if (!gg || gg !== g || !v.alive) return;
          if (pay && v.coins >= amt) { v.coins -= amt; g.kasse += amt; this.c("schutzgeld", amt); s.setEmotion(v, "fear", 0.4); s.remember(v, T.schutzPaidMem); this.addSt("diebe", "haendler", -0.02); this.addLog("diebe", T.schutzPaidLog(this.name(v), amt), false); }
          else {
            g.refused![v.info.id] = this.day() + 30;
            this.addSt("diebe", "haendler", -0.05);
            this.addLog("diebe", T.schutzRefusedLog(this.name(v)), false);
            s.remember(v, T.schutzRefusedMem);
            if (this.g("nachtwache") && r.chance(0.35)) { g.suspicion = (g.suspicion ?? 0) + 0.4; this.addLog("nachtwache", T.schutzReportLog(this.name(v)), false); }
          }
        });
    }
  }
  private bribe(g: Gilde, m: Agent, w: Agent, wg: Gilde) {
    const s = this.s, amt = this.r.int(10, 18);
    const resist = clamp(0.25 + w.info.conscience * 0.8 + Math.max(0, w.beliefs.Obrigkeit ?? 0) * 0.2 - ((wg.unpaid ?? 0) >= 1 ? 0.2 : 0) - w.numbness * 0.3, 0.05, 0.95);
    this.yesNo(w, [m], T.bribeLage(this.name(w), w.info.sex, amt, (wg.unpaid ?? 0) >= 1),
      T.bribeAsk(this.name(w)), T.bribeYes, T.bribeNo, resist, (yes) => {
        if (this.g("diebe") !== g || !w.alive) return;
        if (!yes && g.kasse >= amt) {
          g.kasse -= amt; w.coins += amt; g.bribed = [...(g.bribed ?? []), w.info.id];
          w.numbness = clamp(w.numbness + 0.1); w.needs.faith = clamp(w.needs.faith + 0.2 * w.info.conscience);
          this.c("bestechung"); this.addSt("diebe", "nachtwache", 0.1);
          this.addLog("diebe", T.bribeTakenLog(this.name(w), amt), false);
          s.remember(w, T.bribeTakenMem(amt));
        } else {
          g.suspicion = (g.suspicion ?? 0) + 0.5; this.c("bestechung_abgelehnt"); this.addSt("diebe", "nachtwache", -0.1);
          this.addLog("nachtwache", T.bribeRefusedLog(this.name(w)), false);
          if (this.r.chance(0.3)) this.expose(g, "bestechung", w);
        }
      }, 0.3);
  }
  /** a planned break-in happens (step) */
  private runPlan(p: Plan) {
    const s = this.s, r = this.r, g = this.g("diebe");
    const th = this.ag(p.thief);
    if (!g || g.exposed || !th || !g.members.includes(th.info.id)) return;
    const bribedOn = (g.bribed ?? []).some((id) => { const w = this.ag(id); return w?.task?.kind === "patrol"; });
    const watch = this.watchOn() * (bribedOn ? 0.3 : 1) + (this.g("nachtwache") && !bribedOn ? 0.08 : 0);
    const nebel = this.nebelUntil > this.day() ? 0.12 : 0;
    if (p.kind === "turm") {
      const k = this.kolleg, kg = this.g("kollegium");
      if (!k?.built || !kg) return;
      this.c("turm_einbruch");
      const caught = r.chance(clamp(0.2 + watch * 0.5 - nebel));
      if (caught) { this.caughtOrg(g, th, undefined, T.caughtTower); return; }
      const nb = k.spells.nebel;
      if (nb?.known && !nb.stolen) { nb.stolen = true; this.nebelUntil = this.day() + 40; this.addLog("diebe", T.towerNebelLog(this.name(th)), false); }
      else { const loot = Math.round(kg.kasse * 0.3); kg.kasse -= loot; g.kasse += loot; this.addLog("diebe", T.towerLootLog(this.name(th), loot), false); }
      this.addSt("diebe", "kollegium", -0.1);
      this.addLog("kollegium", T.towerBreakLog, true, "minus");
      this.tell("turm_einbruch", 60, "conflict", T.towerBreakTell(DEF.kollegium.name), this.membersOf(kg).slice(0, 2).map((a) => a.info.id), 2);
      return;
    }
    const v = this.ag(p.victim);
    if (!v) return;
    this.c("org_diebstahl");
    const hh = s.living().filter((x) => x.info.homeId === v.info.homeId && s.age(x) >= 8).length;
    const pDisc = clamp(0.1 + watch * 0.4 + hh * 0.03 - 0.1 - nebel, 0.03, 0.7);
    if (r.chance(pDisc)) { this.caughtOrg(g, th, v, T.caughtAt(this.name(v))); return; }
    const loot = Math.round(Math.min(v.coins * 0.12, r.int(6, 22)));
    v.coins -= loot; th.coins += loot * 0.6; g.kasse += loot * 0.4;
    this.theftYear()[1]++;
    th.numbness = clamp(th.numbness + 0.06);
    s.setEmotion(v, r.chance(0.5) ? "anger" : "fear", 0.6);
    s.remember(v, T.burgledMem(loot));
    this.addLog("diebe", T.burgledLog(this.name(v), loot, this.first(th)), false);
    this.tell(`einbruch:${v.info.id}`, 20, "conflict", T.burgledTell(this.name(v), loot), [v.info.id], 1, 0);
  }
  private caughtOrg(g: Gilde, th: Agent, v: Agent | undefined, where: string) {
    const s = this.s, dr = this.dr();
    this.theftYear()[0]++; this.c("org_gefasst");
    dr.addRep?.(th, -0.3);
    if (dr.record) dr.record[th.info.id] = (dr.record[th.info.id] ?? 0) + 1;
    s.setEmotion(th, "shame", 0.8);
    const w = this.g("nachtwache");
    const catcher = w ? this.membersOf(w).find((x) => x.task?.kind === "patrol") : undefined;
    this.chron("conflict", T.caughtChron(catcher ? this.name(catcher) : undefined, this.name(th), where), [th.info.id, ...(v ? [v.info.id] : []), ...(catcher ? [catcher.info.id] : [])], true);
    if (v) { this.dr().onDispute?.(th, v, 2, T.disputeBreakIn); try { dr.timer?.call(this.s.drama, { at: (this.day() + 1) * DAY + 600, kind: "court", a: th.info.id, b: v.info.id, s: "theft", n: 8 }); } catch { /* optional */ } }
    if (w) { w.ruf = clamp(w.ruf + 0.08, -1, 1); this.addSt("diebe", "nachtwache", -0.1); }
    g.suspicion = (g.suspicion ?? 0) + 0.5;
    if (this.r.chance(0.2 + th.info.conscience * 0.3)) this.expose(g, "gefasst", catcher, th);
  }
  /** a member betrays the secret guild */
  private betray(g: Gilde, a: Agent) {
    if (g.exposed || g.dissolved !== undefined) return;
    this.c("verrat:" + g.kind);
    const w = this.g("nachtwache"), wm = w ? this.masterOf(w) : undefined, pr = this.dr().priest?.();
    const to = wm ?? pr;
    a.needs.faith = 0.1; a.numbness = Math.max(0, a.numbness - 0.15);
    this.s.remember(a, T.betrayMem(DEF[g.kind].name, to ? this.name(to) : undefined));
    this.expose(g, "verrat", to, a);
  }
  /** a secret guild is exposed: names, village court / banishment, the guild is smashed */
  expose(g: Gilde, how: HowExposed, by?: Agent, who?: Agent) {
    const s = this.s, dr = this.dr();
    if (g.exposed || g.dissolved !== undefined) return;
    g.exposed = true; g.secret = false; g.exposedDay = this.day();
    this.c("aufgeflogen:" + g.kind);
    const m = this.masterOf(g), members = this.membersOf(g);
    const names = members.map((a) => this.name(a));
    for (const a of members) { dr.addRep?.(a, a === m ? -0.4 : -0.22); s.setEmotion(a, "shame", 0.8); s.remember(a, T.exposedMem(DEF[g.kind].name)); }
    const how_de = T.exposeHow[how](who ? this.name(who) : undefined, who?.info.sex, by ? this.name(by) : undefined);
    if (g.kind === "diebe") {
      const w = this.g("nachtwache");
      const bribed = (g.bribed ?? []).map((id) => this.ag(id)).filter((x): x is Agent => !!x);
      for (const b of bribed) { dr.addRep?.(b, -0.3); if (w) this.leave(w, b, "bestochen", true); }
      g.ruf = -0.7;
      if (w) { w.ruf = clamp(w.ruf + (bribed.length ? -0.1 : 0.15), -1, 1); }
      for (const v of s.living()) if (s.age(v) >= 14 && !g.members.includes(v.info.id) && m) this.addRel(v, m, -0.1);
      this.chron("conflict", T.exposeDiebeChron(how_de, names, m ? this.name(m) : undefined, m ? this.title(g, m) : "", bribed.map((b) => this.name(b)), Math.round(g.kasse)), members.map((a) => a.info.id).slice(0, 6), true);
      if (m) { dr.motion?.({ kind: "banish", subject: m.info.id, prio: 5 }); try { dr.timer?.call(s.drama, { at: (this.day() + 1) * DAY + 600, kind: "court", a: m.info.id, s: "theft", n: 10 }); } catch { /* optional */ } }
      this.addLog("diebe", T.exposeDiebeLog(T.exposeWord[how], names), true, "weg");
      this.dissolve(g, T.why.exposed, true, 200);
    } else if (g.kind === "witwen") {
      const unsolved = this.murders.filter((x) => !x.solved);
      for (const x of unsolved) x.solved = true;
      const clients = [...new Set([...unsolved.map((x) => x.client), ...this.contracts.map((c) => c.client)])].map((id) => this.ag(id)).filter((x): x is Agent => !!x);
      for (const c of clients) { dr.addRep?.(c, -0.6); s.setEmotion(c, "shame", 0.9); }
      const victims = unsolved.map((x) => s.agents.get(x.victim)).filter((x): x is Agent => !!x);
      this.chron("conflict", T.exposeWitwenChron(how_de, m ? this.name(m) : undefined, m?.info.sex ?? "m", victims.map((v) => this.name(v)), clients.map((c) => this.name(c))), [...(m ? [m.info.id] : []), ...clients.map((c) => c.info.id)], true);
      if (m) {
        if (this.r.chance(0.3)) dr.depart?.(m, T.fled, T.fledText(this.name(m)), "conflict");
        else dr.motion?.({ kind: "banish", subject: m.info.id, prio: 6 });
      }
      for (const c of clients) if (unsolved.some((x) => x.client === c.info.id)) dr.motion?.({ kind: "banish", subject: c.info.id, prio: 5 });
      for (const a of s.living()) if (s.age(a) >= 14) { s.setEmotion(a, "fear", 0.4 + a.info.temperament.anxiety * 0.3); }
      this.contracts = [];
      this.addLog("witwen", T.exposeWitwenLog(T.exposeWord[how]), true, "weg");
      this.dissolve(g, T.why.exposed, true, 400);
    }
  }

  // ================================================================== Assassins' guild
  private murderOk(target?: Agent): boolean {
    const s = this.s;
    if (s.living().length < MURDER_MIN_POP) return false;
    if (this.lastMurderYear === s.year()) return false;
    if (target && s.age(target) < Math.max(14, MURDER_MIN_AGE)) return false;
    return true;
  }
  private dailyWitwen(g: Gilde, d: number) {
    const s = this.s, r = this.r, m = this.masterOf(g);
    if (!m) return;
    // late discovery of an earlier murder
    for (const x of this.murders.filter((x) => !x.solved)) {
      const w = this.g("nachtwache");
      const cl = this.ag(x.client);
      if (r.chance(0.002 * (1 + (w ? this.membersOf(w).length : 0))) || (cl && cl.needs.faith > 0.7 && r.chance(0.01 * cl.info.conscience + 0.002))) { this.expose(g, "mord", w ? this.masterOf(w) : undefined); return; }
    }
    if (this.contracts.length || !this.murderOk() || !r.chance(0.2)) return; // [bolder] was 0.08
    // a deep feud, money and a weak conscience
    const dr = this.dr();
    const pairs: { client: Agent; target: Agent; f: { g: number; st: number } }[] = [];
    for (const [k, f] of Object.entries(dr.feuds ?? {})) {
      if (f.st < 1 || f.g < 0.25) continue; // [bolder] was st 3 / g 0.55 (live feuds rarely exceed g 0.4)
      const [ia, ib] = k.split("+");
      const a = this.ag(ia), b = this.ag(ib);
      if (!a || !b) continue;
      for (const [cl, tg] of [[a, b], [b, a]] as const) {
        if (cl === m || tg === m || g.members.includes(tg.info.id)) continue;
        if (s.age(cl) < 20 || cl.coins < 60 || cl.info.conscience >= 0.5 || !this.murderOk(tg)) continue; // [bolder] was 90 / 0.4
        pairs.push({ client: cl, target: tg, f });
      }
    }
    if (!pairs.length) return;
    const p = r.weighted(pairs, (x) => x.f.g + (0.4 - x.client.info.conscience));
    this.offerContract(g, m, p.client, p.target);
  }
  private offerContract(g: Gilde, m: Agent, cl: Agent, tg: Agent, forced = false) {
    const s = this.s, r = this.r;
    const price = Math.round(clamp(cl.coins * 0.4, 50, 200)); // [bolder] min was 60
    this.c("auftrag_angeboten");
    this.addLog("witwen", T.offerLog(this.name(m), this.name(cl), this.name(tg), price), false);
    const accept = () => {
      if (this.g("witwen") !== g || !cl.alive || !tg.alive || this.contracts.length || !this.murderOk(tg)) return;
      cl.coins -= Math.min(cl.coins, price); g.kasse += price;
      cl.numbness = clamp(cl.numbness + 0.15); cl.needs.faith = clamp(cl.needs.faith + 0.3 * cl.info.conscience);
      s.setEmotion(cl, "fear", 0.5);
      s.remember(cl, T.acceptMem(price));
      this.contracts.push({ client: cl.info.id, target: tg.info.id, price, day: this.day(), at: (this.day() + (forced ? 1 : r.int(3, 9))) * DAY + r.range(60, 200) });
      this.c("auftrag");
      this.addLog("witwen", T.acceptLog(this.name(cl), this.name(tg), price), false);
    };
    if (forced) { accept(); return; }
    const resist = clamp(0.45 + cl.info.conscience * 0.8 - cl.numbness * 0.4, 0.1, 0.95); // [bolder] was 0.52 + 0.9c
    this.yesNo(cl, [tg, m], T.offerLage(this.name(cl), this.name(tg), price),
      T.offerAsk(this.name(cl), this.name(tg)), T.offerYes, T.offerNo, resist, (yes) => {
        if (yes) { this.c("auftrag_abgelehnt"); s.remember(cl, T.declineMem(this.name(tg))); s.setEmotion(cl, "fear", 0.5); this.addLog("witwen", T.declineLog(this.name(cl)), false); return; }
        accept();
      }, 0.9);
  }
  /** the contract is carried out (step); the hard limits are checked once more */
  private execute(c: Contract) {
    const s = this.s, r = this.r, g = this.g("witwen");
    const cl = this.ag(c.client), tg = this.ag(c.target), m = g ? this.masterOf(g) : undefined;
    if (!g || !m || !tg) return;
    if (!this.murderOk(tg)) { if (cl) cl.coins += c.price * 0.5; g.kasse -= c.price * 0.5; this.addLog("witwen", T.limitLog(this.name(tg)), false); this.c("auftrag_grenze"); return; }
    if (cl && r.chance(cl.info.conscience * 0.35)) { // [bolder] was 0.6
      this.c("auftrag_zurueck");
      s.remember(cl, T.withdrawMem(this.name(tg)));
      cl.needs.faith = clamp(cl.needs.faith - 0.2);
      this.addLog("witwen", T.withdrawLog(this.name(cl)), false);
      return;
    }
    const watch = this.watchOn();
    const hh = s.living().filter((x) => x.info.homeId === tg.info.homeId && s.age(x) >= 14).length;
    const pOk = clamp(0.72 - watch * 0.2 - hh * 0.03 + (1 - tg.info.temperament.anxiety) * 0.05, 0.2, 0.75); // [bolder] was 0.42 - 0.25w, max 0.5
    if (r.chance(pOk)) {
      this.lastMurderYear = s.year();
      const cause = r.pick(T.murderCauses);
      this.murders.push({ day: this.day(), year: s.year(), victim: tg.info.id, client: c.client, by: m.info.id });
      this.c("mord");
      this.addLog("witwen", T.murderLog(this.name(tg), cause, this.name(m)), false);
      m.numbness = clamp(m.numbness + 0.1);
      if (cl) { cl.needs.faith = clamp(cl.needs.faith + 0.4 * (0.3 + cl.info.conscience)); s.setEmotion(cl, "shame", 0.7); }
      s.die(tg, cause);
      if (r.chance(0.5)) this.tell(`geruecht:${tg.info.id}`, 60, "misc", T.rumourTell(this.name(tg)), [tg.info.id], 2, 0);
      if (r.chance(0.12 + watch * 0.3)) this.expose(g, "mord", undefined);
    } else {
      this.c("anschlag_misslungen");
      try { this.dr().injured[tg.info.id] = s.T + r.int(4, 8) * DAY; } catch { /* optional */ }
      s.setEmotion(tg, "fear", 0.95);
      s.remember(tg, T.attackMem);
      this.chron("conflict", T.attackChron(this.name(tg)), [tg.info.id], true);
      this.addLog("witwen", T.attackLog(this.name(tg)), false);
      const seen = r.chance(clamp(0.3 + watch * 0.4));
      if (seen) this.expose(g, "mord", undefined);
      else if (cl) this.dr().onDispute?.(tg, cl, 1, T.disputeSuspect);
    }
  }

  // ================================================================== Collegium in the Mist
  private startKolleg(founder: Agent) {
    this.kolleg ??= { built: false, book: [], bookDay: {}, debunked: [], tally: {}, spells: {}, incidents: 0, nextSession: this.day() + 2, fx: [], lastMagicDeathYear: -99 };
    const k = this.kolleg;
    for (const id of Object.keys(SPELLS)) k.spells[id] ??= { tries: 0, succ: 0, known: false };
    if (!k.built && !k.bau) {
      k.bau = { mat: { stein: 40, bretter: 20, holz: 12 }, got: {}, work: 0, need: 1500, money: 100, moneyGot: 0, started: this.day() };
      const give = Math.min(founder.coins * 0.4, 50); founder.coins -= give; k.bau.moneyGot += give;
      this.placeTower();
    }
  }
  private tower(): Building | undefined { return this.s.bById.get(KOLLEG_ID); }
  private placeTower(): boolean {
    const s = this.s;
    if (this.tower()) return true;
    const tr = s.transport as unknown as { groundOk(x: number, y: number, f?: boolean): boolean; nearBuilding(x: number, y: number, w: number, h: number, m: number): boolean; sideDoor(x: number, y: number, w: number, h: number, t: { x: number; y: number }): { x: number; y: number } | undefined; nearestRoad(c: { x: number; y: number }): { x: number; y: number } | undefined; addBuilding(b: Building): void; carveTrack(b: Building): void; revealSites(b: Building[]): void };
    if (!tr?.addBuilding) return false;
    const W = s.map.width, H = s.map.height, T = s.map.terrain, E = s.map.elevation;
    const pl = s.tiles.plaza.length ? s.tiles.plaza : [{ x: 26, y: 22 }];
    const cx = pl.reduce((n, p) => n + p.x, 0) / pl.length, cy = pl.reduce((n, p) => n + p.y, 0) / pl.length;
    const ter = (x: number, y: number) => (x < 0 || y < 0 || x >= W || y >= H ? "water" : T[y * W + x]);
    const altar = s.bById.get("bAltar");
    let best: { x: number; y: number; v: number } | undefined;
    for (let pass = 0; pass < 2 && !best; pass++) for (let y = 2; y < H - 3; y++) for (let x = 2; x < W - 3; x++) {
      const dc = Math.hypot(x + 1 - cx, y + 1 - cy);
      if (dc < (pass ? 5 : 7) || dc > (pass ? 30 : 20)) continue;
      let ok = true, water = 0;
      for (let yy = y; yy < y + 2 && ok; yy++) for (let xx = x; xx < x + 2; xx++) if (!tr.groundOk(xx, yy, pass === 1) || ter(xx, yy) === "field") { ok = false; break; }
      if (!ok || tr.nearBuilding(x, y, 2, 2, pass ? 1 : 2)) continue;
      if (!pass) try { if (!s.land.inHome(x, y)) continue; } catch { /* optional */ }
      if (altar && Math.hypot(altar.x - x, altar.y - y) < 8) continue;
      for (let yy = y - 4; yy <= y + 5; yy++) for (let xx = x - 4; xx <= x + 5; xx++) if (ter(xx, yy) === "water") water++;
      const elev = E[y * W + x] ?? 0.5;
      // a little apart, on high ground, mist from the water nearby
      const v = Math.abs(dc - 12) * 0.5 - elev * 7 - Math.min(water, 10) * 0.2;
      if (!best || v < best.v) best = { x, y, v };
    }
    if (!best) { this.c("turm_platzfehler"); return false; }
    const road = tr.nearestRoad({ x: best.x, y: best.y }) ?? { x: Math.round(cx), y: Math.round(cy) };
    const door = tr.sideDoor(best.x, best.y, 2, 2, road);
    if (!door) { this.c("turm_platzfehler"); return false; }
    const b: Building = { id: KOLLEG_ID, kind: "kollegium", name: DEF.kollegium.name, x: best.x, y: best.y, w: 2, h: 2, door, construction: 0 };
    tr.addBuilding(b); tr.carveTrack(b); s.indexWorld(); tr.revealSites([b]);
    s.outbox.push(s.initMsg());
    this.c("turm_platziert");
    return true;
  }
  private sendTower() {
    const b = this.tower(), k = this.kolleg;
    if (!b || !k) return;
    b.construction = k.built ? undefined : Math.round((k.bau ? this.bauProgress() : 0) * 100) / 100;
    this.s.outbox.push({ type: "building", building: b });
  }
  private bauProgress(): number {
    const bau = this.kolleg?.bau;
    if (!bau) return this.kolleg?.built ? 1 : 0;
    const mat = Object.entries(bau.mat).reduce((n, [gd, need]) => n + Math.min(1, (bau.got[gd] ?? 0) / need), 0) / Object.keys(bau.mat).length;
    return clamp(Math.min(mat, bau.moneyGot / bau.money, bau.work / bau.need));
  }
  private dailyKolleg(g: Gilde, d: number) {
    const s = this.s, r = this.r, k = this.kolleg;
    if (!k) { const m = this.masterOf(g); if (m) this.startKolleg(m); return; }
    if (!k.built && k.bau && !this.tower() && !this.placeTower()) return;
    if (!k.built && k.bau) {
      const bau = k.bau, eco = this.eco();
      const before = this.bauProgress();
      bau.wait = undefined;
      for (const [gd, need] of Object.entries(bau.mat)) {
        const miss = need - (bau.got[gd] ?? 0);
        if (miss <= 0) continue;
        const n = Math.min(miss, 8);
        if (eco.has(gd, n + 5) && eco.take(gd, n)) bau.got[gd] = (bau.got[gd] ?? 0) + n;
        else bau.wait = T.waitFor(gd);
      }
      if (bau.moneyGot < bau.money) {
        for (const a of this.membersOf(g)) if (a.coins > 40) { const x = Math.min(4, bau.money - bau.moneyGot); a.coins -= x; bau.moneyGot += x; }
        if (g.kasse > 0) { const x = Math.min(g.kasse, bau.money - bau.moneyGot); g.kasse -= x; bau.moneyGot += x; }
        if (bau.moneyGot < bau.money) bau.wait = bau.wait ?? T.waitMoney;
        if (!bau.asked && d - bau.started > 15 && bau.moneyGot < bau.money * 0.8 && !this.dr().hasMotion?.("gilde_kollegium")) { bau.asked = true; this.dr().motion?.({ kind: "ext", ext: "gilde_kollegium", prio: 2 }); }
      }
      if (d % 5 === 0 || this.bauProgress() !== before) this.sendTower();
      if (this.bauProgress() >= 1) {
        k.built = true; k.builtDay = d; k.bau = undefined;
        this.sendTower();
        const m = this.masterOf(g);
        this.chron("event", T.towerDoneChron(DEF.kollegium.name, m ? this.name(m) : undefined), this.membersOf(g).slice(0, 4).map((a) => a.info.id), true);
        this.addLog("kollegium", T.towerDoneLog, true, "neu");
        for (const a of this.membersOf(g)) s.setEmotion(a, "joy", 0.7);
      }
    }
    // the book: laws nobody living knows any more are read again
    for (const id of k.book) {
      if (s.living().some((x) => convinced(x.ideas[id]))) continue;
      const reader = this.membersOf(g)[0] ?? s.living().find((x) => (x.info.job === "scholar" || x.info.job === "teacher") && s.age(x) >= 16);
      const h = HYP.get(id);
      if (!reader || !h) continue;
      reader.ideas[id] = { conf: 0.92, tests: 0, successes: 0, heard: 4, since: s.T };
      this.c("buch_gelesen");
      this.addLog("kollegium", T.bookLog(this.name(reader), h.short), true, "plus");
      this.tell(`buch:${id}`, 120, "discovery", T.bookTell(this.name(reader), DEF.kollegium.name, h.text), [reader.info.id], 2);
    }
    // sessions every few evenings (sometimes at dawn); a full-moon session if someone suspects the moon
    if (k.built && !k.session && d >= k.nextSession && this.membersOf(g).length >= 1) {
      const dawn = r.chance(0.3);
      k.session = { at: d * DAY + (dawn ? 5 * 60 + 10 : 20 * 60 + 40), dawn };
    }
    if (k.grudge && k.grudge < d) k.grudge = undefined;
    // the priest preaches against magic (Sunday), the Being dislikes competition, merchants want to buy knowledge
    const knownMagic = Object.entries(k.spells).filter(([id, sp]) => sp.known && SPELLS[id]!.real).length;
    if (s.isSunday() && (knownMagic || k.incidents >= 2)) this.priestSermon(g, k);
    if (d % 30 === 8) this.buyKnowledge(g, k);
    if (d % 30 === 21) this.shareWithCraft(g, k);
    if (k.incidents >= 2 && !(k.banned && k.banned > d) && d - (this.motionDay["zauber"] ?? -999) > 150 && this.dr().priest?.() && !this.dr().hasMotion?.("gilde_zauberverbot") && r.chance(0.05)) {
      this.motionDay["zauber"] = d;
      this.dr().motion?.({ kind: "ext", ext: "gilde_zauberverbot", prio: 3 });
    }
  }
  private priestSermon(g: Gilde, k: Kolleg) {
    const s = this.s, pr = this.dr().priest?.();
    if (!pr || this.r.chance(0.6) || this.day() - (k.lastMagic ?? -999) > 14) return; // only against fresh sorcery
    if ((pr.beliefs.Neues ?? 0) > 0.4 && this.r.chance(0.7)) return; // an open-minded priest stays quiet
    this.c("predigt_magie");
    g.ruf = clamp(g.ruf - 0.03, -1, 1);
    for (const a of s.living()) {
      if ((a.beliefs.Glaube ?? 0) < 0.4 || g.members.includes(a.info.id)) continue;
      for (const m of this.membersOf(g)) this.addRel(a, m, -0.02);
    }
    for (const m of this.membersOf(g)) { s.setEmotion(m, "anger", 0.3); this.addRel(m, pr, -0.04); }
    this.addLog("kollegium", T.sermonLog(this.name(pr)), true, "minus");
    this.tell("predigt_magie", 45, "conflict", T.sermonTell(this.name(pr), DEF.kollegium.name), [pr.info.id], 2);
  }
  private buyKnowledge(g: Gilde, k: Kolleg) {
    const s = this.s, h = this.g("haendler");
    if (!h || !k.book.length) return;
    const hm = this.masterOf(h), km = this.masterOf(g);
    if (!hm || !km) return;
    const law = k.book.map((id) => HYP.get(id)).find((x) => x && (x.effect === "wealth" || x.effect === "food") && !convinced(hm.ideas[x.id]));
    if (!law) return;
    const price = this.r.int(25, 50);
    this.c("wissen_angebot");
    const opts = { verkaufen: T.sellOpts.verkaufen(price), verschenken: T.sellOpts.verschenken, ablehnen: T.sellOpts.ablehnen };
    const rule = () => (km.beliefs.Teilen ?? 0) > 0.35 ? "verschenken" : g.kasse < 30 || km.coins < 40 ? "verkaufen" : "ablehnen";
    this.choose(km, T.sellLage(this.name(hm), DEF.haendler.name, DEF.kollegium.name, law.short, price), T.sellAsk(this.name(km)), opts, rule, (c) => {
      if (this.g("kollegium") !== g || !hm.alive) return;
      if (c === "verkaufen" && h.kasse + hm.coins >= price) {
        const fromK = Math.min(h.kasse, price); h.kasse -= fromK; hm.coins -= price - fromK; g.kasse += price;
        for (const a of this.membersOf(h)) a.ideas[law.id] = { conf: 0.92, tests: 0, successes: 0, heard: 4, since: s.T };
        this.addSt("kollegium", "haendler", 0.1); this.c("wissen_verkauft");
        this.addLog("kollegium", T.soldLog(law.short, price), true);
        this.tell("wissen_verkauft", 60, "event", T.soldTell(DEF.kollegium.name, DEF.haendler.name, law.short, price), [km.info.id, hm.info.id]);
      } else if (c === "verschenken") {
        let n = 0;
        for (const a of this.r.shuffle(s.living().filter((x) => s.age(x) >= 14)).slice(0, 12)) { const i = a.ideas[law.id]; if (!i) { a.ideas[law.id] = { conf: 0.6, tests: 0, successes: 0, heard: 2, since: s.T }; n++; } }
        g.ruf = clamp(g.ruf + 0.1, -1, 1); this.addSt("kollegium", "haendler", -0.1); this.c("wissen_verschenkt");
        this.addLog("kollegium", T.postedLog(law.short), true, "plus");
        this.tell("wissen_aushang", 60, "discovery", T.postedTell(this.name(km), this.name(hm), law.short, n), [km.info.id, hm.info.id]);
      } else { this.addSt("kollegium", "haendler", -0.05); this.addLog("kollegium", T.declinedLog, true); }
    });
  }
  private shareWithCraft(g: Gilde, k: Kolleg) {
    const h = this.g("handwerk");
    if (!h || !k.book.includes("eichenrinde")) return;
    const smiths = this.membersOf(h).filter((a) => a.info.job === "smith" && !convinced(a.ideas.eichenrinde));
    if (!smiths.length) return;
    for (const a of smiths) a.ideas.eichenrinde = { conf: 0.9, tests: 0, successes: 0, heard: 4, since: this.s.T };
    this.addSt("kollegium", "handwerk", 0.15);
    this.addLog("kollegium", T.shareLog, true, "plus");
    this.tell("kolleg_zunft", 90, "event", T.shareTell(DEF.kollegium.name, DEF.handwerk.name), smiths.slice(0, 3).map((a) => a.info.id));
  }
  /** a session in the tower is over: systematic experiments and magic */
  private runSession() {
    const s = this.s, r = this.r, k = this.kolleg!, g = this.g("kollegium");
    const sess = k.session!;
    k.session = undefined;
    k.nextSession = this.day() + r.int(2, 4);
    this.attending.clear();
    if (!g) return;
    const tw = this.tower();
    const present = this.membersOf(g).filter((a) => a.inside === tw?.id);
    this.c("sitzung"); this.c("sitzung_anwesend", present.length);
    if (!present.length) return;
    const math = present.some((a) => a.info.job === "mathematician");
    const ctx = (a: Agent): Ctx => ({ night: this.nightNow(), dawn: sess.dawn, full: this.moonFull(), season: s.season(), fasting: a.needs.hunger >= 0.5, group: present.length });
    const banned = !!(k.banned && k.banned > this.day());
    // at most one systematic experiment and up to two spell attempts per session: the village has only a few
    // dozen open questions, the Collegium should need years (not months) to work through them
    let actions = 0, researched = false;
    for (const a of r.shuffle([...present])) {
      if (actions >= 3) break;
      actions++;
      const doMagic = r.chance(banned ? 0.15 : 0.45);
      if (doMagic && this.magic(g, k, a, ctx(a), present, banned)) k.lastMagic = this.day();
      else if (!researched && r.chance(0.7)) { researched = true; this.research(g, k, a, present, math); }
      a.needs.curiosity = clamp(a.needs.curiosity - 0.3);
    }
  }
  /** a systematic experiment on a natural law / a superstition */
  private research(g: Gilde, k: Kolleg, a: Agent, present: Agent[], math: boolean) {
    const s = this.s, r = this.r;
    // questions somebody in the village has raised, not yet settled by the Collegium
    const open = HYPS.filter((h) => !k.book.includes(h.id) && !k.debunked.includes(h.id) && s.living().some((x) => (x.ideas[h.id]?.conf ?? 0) > 0.15));
    if (!open.length) return;
    const h = r.weighted(open, (x) => 1 + (a.ideas[x.id] ? 1.5 : 0) + s.living().filter((y) => convinced(y.ideas[x.id])).length * 0.2 + (k.tally[x.id] ? 1.5 : 0));
    if (!a.ideas[h.id]) a.ideas[h.id] = { conf: 0.3, tests: 0, successes: 0, heard: 0, since: s.T };
    const ok = this.s.know.test(a, h.id, math ? [0.97, 0.03] : [0.9, 0.06]);
    const t = (k.tally[h.id] ??= [0, 0]);
    t[0]++; if (ok) t[1]++;
    this.c("versuch");
    const need = math ? 3 : 4;
    if (t[0] < need) return;
    const rate = t[1] / t[0];
    if (rate >= 0.7 && h.truth) {
      k.book.push(h.id); k.bookDay[h.id] = this.day(); delete k.tally[h.id];
      for (const m of this.membersOf(g)) { const i = m.ideas[h.id]; m.ideas[h.id] = { ...(i ?? { tests: 0, heard: 0, since: s.T }), conf: 0.95, successes: Math.max(2, i?.successes ?? 0), heard: Math.max(4, i?.heard ?? 0) } as typeof m.ideas[string]; }
      if (!s.discovered.includes(h.id)) s.discovered.push(h.id);
      g.ruf = clamp(g.ruf + 0.08, -1, 1);
      this.c("bewiesen");
      this.addLog("kollegium", T.provenLog(h.short, t[1], t[0]), true, "neu");
      this.chron("discovery", T.provenChron(DEF.kollegium.name, t[0], h.text), present.slice(0, 3).map((x) => x.info.id), true);
    } else if (rate <= 0.25) {
      k.debunked.push(h.id); delete k.tally[h.id];
      let moved = 0;
      for (const x of s.living()) {
        const i = x.ideas[h.id];
        if (!i || s.age(x) < 12) continue;
        if (g.members.includes(x.info.id)) { i.conf = -0.6; continue; }
        const hut = s.know.haltung(x) === "hueter";
        if (!hut && i.conf > 0 && r.chance(0.5)) { i.conf = clamp(i.conf - 0.35, -1, 1); moved++; }
        else if (hut && i.conf > 0) i.conf = clamp(i.conf + 0.05, -1, 1);
      }
      this.c("widerlegt");
      this.addLog("kollegium", T.refutedLog(h.short, t[1], t[0], moved), true, "plus");
      if (!h.truth) this.chron("discovery", T.refutedChron(DEF.kollegium.name, h.clause, t[0], moved, s.living().some((x) => s.know.haltung(x) === "hueter")), present.slice(0, 2).map((x) => x.info.id), true);
    } else if (t[0] >= 8) delete k.tally[h.id]; // inconclusive, start over later
  }
  /** a magic attempt; false = nothing sensible to try (do research instead) */
  private magic(g: Gilde, k: Kolleg, a: Agent, c: Ctx, present: Agent[], banned: boolean): boolean {
    const s = this.s, r = this.r;
    const ids = Object.keys(SPELLS);
    // known real spells are only cast when their conditions hold; unknown ones are tried at random
    const known = ids.filter((id) => k.spells[id]?.known && SPELLS[id]!.real && SPELLS[id]!.ok(c));
    const unknown = ids.filter((id) => !k.spells[id]?.known);
    if (!known.length && !unknown.length) return false;
    const id = known.length && (r.chance(0.6) || !unknown.length) ? r.pick(known) : unknown.length ? r.pick(unknown) : undefined;
    if (!id) return false;
    const def = SPELLS[id]!, sp = (k.spells[id] ??= { tries: 0, succ: 0, known: false });
    sp.tries++;
    this.c("zauber_versuch");
    a.needs.energy = clamp(a.needs.energy - def.cost);
    a.needs.hunger = clamp(a.needs.hunger + def.cost * 0.3);
    if (def.coins) { const x = Math.min(a.coins, def.coins); a.coins -= x; }
    const grudge = !!(k.grudge && k.grudge >= this.day());
    const ok = !grudge && (def.ok(c) ? r.chance(sp.known ? 0.9 : 0.85) : r.chance(0.02));
    if (ok) {
      sp.succ++;
      this.c("zauber_ok");
      this.spellEffect(g, k, id, a, present);
      // the Being does not like competition
      const w = s.wesen as unknown as { phase?: string; macht?: number };
      if (w?.phase === "verehrt" && (w.macht ?? 0) > 0.4 && r.chance(0.2)) {
        k.grudge = this.day() + r.int(10, 25);
        this.c("wesen_groll");
        this.addLog("kollegium", T.wesenGrollLog, false, "minus");
        this.tell("wesen_groll", 90, "wesen", T.wesenGrollTell(DEF.kollegium.name), [], 2, 0);
        const bel = s.living().filter((x) => ((s.wesen as unknown as { glaube?: Record<string, number> }).glaube?.[x.info.id] ?? 0) >= 0.4 && x !== a);
        if (bel.length && r.chance(0.5)) this.dr().onDispute?.(r.pick(bel), a, 0.5, T.disputeMagic);
      }
      // finding the rule
      if (!sp.known && sp.succ >= 2 && sp.tries >= 4 && r.chance(0.4 + (present.some((x) => x.info.job === "mathematician" || x.info.job === "philosopher") ? 0.3 : 0))) this.ruleFound(g, k, id, a);
    } else {
      sp.fail = (sp.fail ?? 0) + 1;
      if (!def.real && sp.tries >= 8 && !sp.known) { sp.known = true; sp.found = this.day(); this.c("zauber_verworfen"); this.addLog("kollegium", T.giveUpLog(def.name, def.rule), true); this.tell(`zauber_aufgegeben:${id}`, 365, "discovery", T.giveUpTell(DEF.kollegium.name, sp.tries, def.name, def.rule), [a.info.id], 2); }
      if (def.real && !sp.known && sp.fail >= 6 && def.hint === "fullmoon" && !k.fullMoonWish) { k.fullMoonWish = true; this.addLog("kollegium", T.moonLog(this.first(a), def.name), false); }
      const pBack = (sp.known ? 0.08 : 0.22) + (grudge ? 0.3 : 0);
      if (r.chance(pBack)) this.backfire(g, k, id, a, banned);
    }
    // a full-moon session next time, if someone suspects the moon
    if (k.fullMoonWish) { const m = this.day() % 30; const toFull = (14 - m + 30) % 30; if (toFull > 0 && toFull <= 12 && r.chance(0.5)) { k.nextSession = this.day() + toFull; k.fullMoonWish = false; } }
    return true;
  }
  private ruleFound(g: Gilde, k: Kolleg, id: string, a: Agent) {
    const sp = k.spells[id]!, def = SPELLS[id]!;
    sp.known = true; sp.found = this.day();
    g.ruf = clamp(g.ruf + 0.03, -1, 1);
    this.c("regel_gefunden");
    this.s.setEmotion(a, "joy", 0.9);
    this.s.remember(a, T.ruleMem(def.name, def.rule));
    this.addLog("kollegium", T.ruleLog(def.name, def.rule), true, "neu");
    this.chron("discovery", T.ruleChron(this.name(a), DEF.kollegium.name, def.name, def.rule), [a.info.id], false);
  }
  private spellEffect(g: Gilde, k: Kolleg, id: string, a: Agent, present: Agent[]) {
    const s = this.s, r = this.r, eco = this.eco();
    const addFx = (kind: Kolleg["fx"][number]["kind"], min: number) => { k.fx.push({ kind, until: s.T + min }); if (k.fx.length > 6) k.fx.shift(); };
    for (const x of present) s.setEmotion(x, "joy", 0.5);
    switch (id) {
      case "irrlicht": addFx("irrlicht", 120); for (const x of s.living().filter((x) => !x.inside && s.age(x) >= 6).slice(0, 6)) s.setEmotion(x, "curious", 0.5); this.tell("irrlicht", 40, "misc", T.fxIrrlicht(DEF.kollegium.name, this.name(a)), [a.info.id]); break;
      case "wachstum": { let n = 0; for (const p of eco.plots ?? []) if (p.st === 2 && n < 12) { p.bonus = Math.min(1.3, (p.bonus ?? 1) * 1.04); n++; } this.c("wachstum_felder", n); this.tell("wachstum", 40, "misc", T.fxWachstum(this.name(a)), [a.info.id]); break; }
      case "heilhand": { const inj = Object.keys(this.dr().injured ?? {}).map((x) => this.ag(x)).filter((x): x is Agent => !!x); const v = inj[0]; if (v) { delete this.dr().injured[v.info.id]; this.addRel(v, a, 0.15); s.setEmotion(v, "joy", 0.6); this.c("geheilt"); this.tell(`heilhand:${v.info.id}`, 30, "misc", T.fxHeilhand(this.name(a), this.name(v)), [a.info.id, v.info.id], 2); } break; }
      case "nebel": addFx("nebel", 240); break;
      case "regen": eco.weather = Math.min(1.22, eco.weather + 0.04); this.c("regen"); this.tell("regenruf", 60, "misc", T.fxRegen, present.slice(0, 3).map((x) => x.info.id), 2); break;
    }
  }
  private backfire(g: Gilde, k: Kolleg, id: string, a: Agent, banned: boolean) {
    const s = this.s, r = this.r;
    const sev = r.next();
    k.fx.push({ kind: "fehlschlag", until: s.T + 40 }); if (k.fx.length > 6) k.fx.shift();
    this.c("rueckschlag");
    if (sev < 0.72) {
      const txt = r.pick(HARMLESS).replace(/\{n\}/g, this.first(a));
      s.setEmotion(a, "shame", 0.4); a.mood = clamp(a.mood - 0.05, -1, 1);
      this.c("rueckschlag_harmlos");
      this.addLog("kollegium", T.mishapLog(SPELLS[id]!.name, txt), true);
      this.tell(`rueckschlag:${a.info.id}`, 20, "misc", txt, [a.info.id], 1, 0);
      return;
    }
    k.incidents++;
    g.ruf = clamp(g.ruf - 0.06, -1, 1);
    const pop = s.living().length, yr = s.year();
    if (sev > 0.97) {
      // severe: hurt for a long time; a death only in extremely rare cases
      if (pop >= MURDER_MIN_POP && yr - k.lastMagicDeathYear >= 3 && r.chance(0.04)) {
        k.lastMagicDeathYear = yr; this.c("magie_tod");
        this.addLog("kollegium", T.deathLog(this.name(a)), true, "minus");
        s.die(a, T.deathCause);
        return;
      }
      this.c("rueckschlag_schwer");
      try { this.dr().injured[a.info.id] = s.T + r.int(6, 10) * DAY; } catch { /* optional */ }
      s.setEmotion(a, "fear", 0.8);
      this.addLog("kollegium", T.severeLog(this.name(a)), true, "minus");
      this.chron("conflict", T.severeChron(DEF.kollegium.name, SPELLS[id]!.name, this.name(a), a.info.sex), [a.info.id], true);
    } else {
      this.c("rueckschlag_mittel");
      const what = id === "regen" ? "storm" : id === "wachstum" ? "welk" : "hurt";
      if (what === "storm" && s.stormUntil < s.T) { s.stormUntil = s.T + 90; this.tell("hagel", 40, "event", T.hailTell(DEF.kollegium.name), [a.info.id], 2); }
      else if (what === "welk") { let n = 0; for (const p of this.eco().plots ?? []) if (p.st === 2 && n < 6) { p.bonus = Math.max(0.8, (p.bonus ?? 1) * 0.97); n++; } this.tell("welk", 40, "misc", T.witherTell(this.name(a)), [a.info.id], 1); }
      else { try { this.dr().injured[a.info.id] = s.T + r.int(2, 5) * DAY; } catch { /* optional */ } this.tell(`verbrannt:${a.info.id}`, 30, "misc", T.burnedTell(this.name(a)), [a.info.id], 1); }
      this.addLog("kollegium", T.mishapMildLog(SPELLS[id]!.name), true, "minus");
    }
    if (banned) {
      const fine = 10;
      for (const m of this.membersOf(g)) { const x = Math.min(m.coins, fine); m.coins -= x; s.treasury += x; }
      this.c("verbot_strafe");
      this.addLog("kollegium", T.banLog, true, "minus");
      this.tell("verbot_strafe", 60, "conflict", T.banTell(fine, DEF.kollegium.name), [a.info.id], 2);
    }
  }
  /** [Guilds] knowledge.ts onDeath: is this law kept in the Collegium's book? */
  inBook(id: string): boolean { return this.enabled && !!this.kolleg?.book.includes(id); }

  // ================================================================== weekly conflicts between guilds
  private weeklyConflicts() {
    const s = this.s, r = this.r, d = this.day();
    const hw = this.g("handwerk"), ha = this.g("haendler"), w = this.g("nachtwache");
    if (hw && ha && r.chance(0.25 + ((hw.price ?? 0) > 0.1 ? 0.2 : 0))) {
      const a = this.membersOf(hw), b = this.membersOf(ha);
      if (a.length && b.length) {
        const x = r.pick(a), y = r.pick(b);
        this.dr().onDispute?.(x, y, 0.5, T.disputePrices);
        this.addSt("handwerk", "haendler", -0.04);
        this.c("preisstreit");
        if (this.st("handwerk", "haendler") < -0.4) this.tell("zunft_haendler", 45, "conflict", T.zunftHaendlerTell(this.name(x), this.name(y)), [x.info.id, y.info.id], 1);
      }
    }
    // alliance: the merchants pay the watch extra to guard the market
    if (ha && w && ha.kasse >= 20 && r.chance(0.3)) {
      ha.kasse -= 10; w.kasse += 10; for (const m of this.membersOf(w)) m.coins += 10 / Math.max(1, w.members.length);
      this.addSt("haendler", "nachtwache", 0.08);
      this.c("schutzgeld_wache");
      if (this.st("haendler", "nachtwache") >= 0.4 && !this.alliance["haendler+nachtwache"]) {
        this.alliance["haendler+nachtwache"] = true;
        this.addLog("haendler", T.allianceLog, true, "plus");
        this.tell("buendnis_markt", 120, "event", T.allianceTell(DEF.haendler.name, DEF.nachtwache.name), [], 2);
      }
    }
    void s; void d;
  }

  // ================================================================== council motions (drama.ts ext)
  private register() {
    const dr = this.dr();
    if (this.registered || !dr?.extMotions) return;
    this.registered = true;
    const G = this;
    dr.extMotions["gilde_nachtwache"] = {
      text: () => ({
        title: T.motions.nachtwache.title,
        yes: T.motions.nachtwache.yes, no: T.motions.nachtwache.no,
        lage: T.motions.nachtwache.lage(G.adults(16).filter((a) => G.fit("nachtwache", a) > 0).length, G.theftYear()[0] + G.theftYear()[1], Math.round(G.s.treasury)),
      }),
      lean: (a: Agent) => -0.05 + (a.beliefs.Obrigkeit ?? 0) * 0.35 + a.info.temperament.anxiety * 0.35 + (a.memories.slice(0, 12).some((m) => T.theftMemory.test(m)) ? 0.4 : 0) - (a.coins > 200 ? 0.05 : 0) - (G.isMember("diebe", a) ? 1 : 0) + (a.info.job === "watchman" ? 1 : 0),
      apply: (_q: unknown, pass: boolean) => {
        if (!pass) { G.next.nachtwache = G.day() + 90; G.c("nachtwache_abgelehnt"); return T.motions.nachtwache.rejected; }
        if (G.g("nachtwache")) return "";
        const ws = G.adults(16).filter((a) => G.fit("nachtwache", a) > 0);
        if (!ws.length) return "";
        const head = ws.sort((x, y) => G.leader(y) - G.leader(x))[0]!;
        G.found("nachtwache", head, ws, T.whyCouncil);
        return T.motions.nachtwache.becomes(G.name(head), G.title(G.g("nachtwache")!, head));
      },
    };
    dr.extMotions["gilde_hoechstpreis"] = {
      text: () => ({
        title: T.motions.hoechstpreis.title(DEF.haendler.name),
        yes: T.motions.hoechstpreis.yes, no: T.motions.hoechstpreis.no,
        lage: T.motions.hoechstpreis.lage(DEF.haendler.name),
      }),
      lean: (a: Agent) => -0.1 + (a.beliefs.Teilen ?? 0) * 0.6 + (a.coins < 40 ? 0.2 : 0) - (G.isMember("haendler", a) ? 1.2 : 0),
      apply: (_q: unknown, pass: boolean) => {
        const h = G.g("haendler");
        if (!pass) { if (h) h.ruf = clamp(h.ruf - 0.05, -1, 1); return T.motions.hoechstpreis.rejected; }
        G.hoechstpreis = G.day() + 150; G.c("hoechstpreis");
        if (h) { for (const m of G.membersOf(h)) G.s.setEmotion(m, "anger", 0.5); h.ruf = clamp(h.ruf + 0.1, -1, 1); G.addLog("haendler", T.motions.hoechstpreis.log, true, "minus"); }
        return T.motions.hoechstpreis.passed;
      },
    };
    dr.extMotions["gilde_kollegium"] = {
      text: () => ({
        title: T.motions.kollegium.title(DEF.kollegium.name),
        yes: T.motions.kollegium.yes, no: T.motions.kollegium.no,
        lage: T.motions.kollegium.lage(DEF.kollegium.name, Math.round((G.kolleg?.bau?.money ?? 0) - (G.kolleg?.bau?.moneyGot ?? 0))),
      }),
      lean: (a: Agent) => -0.1 + (a.beliefs.Neues ?? 0) * 0.5 + a.info.temperament.curiosity * 0.3 - Math.max(0, a.beliefs.Glaube ?? 0) * 0.35 - (a.info.job === "priest" ? 1.2 : 0) + (G.isMember("kollegium", a) ? 1.2 : 0),
      apply: (_q: unknown, pass: boolean) => {
        const bau = G.kolleg?.bau;
        if (!pass || !bau) return pass ? "" : T.motions.kollegium.rejected;
        const x = Math.min(G.s.treasury, bau.money - bau.moneyGot, 80);
        G.s.treasury -= x; bau.moneyGot += x; G.c("kollegium_zuschuss", x);
        G.addLog("kollegium", T.motions.kollegium.log(Math.round(x)), true, "plus");
        return T.motions.kollegium.passed(Math.round(x));
      },
    };
    dr.extMotions["gilde_zauberverbot"] = {
      text: () => ({
        title: T.motions.zauberverbot.title(DEF.kollegium.name),
        yes: T.motions.zauberverbot.yes, no: T.motions.zauberverbot.no,
        lage: T.motions.zauberverbot.lage(G.kolleg?.incidents ?? 0),
      }),
      lean: (a: Agent) => -0.15 + Math.max(0, a.beliefs.Glaube ?? 0) * 0.55 + a.info.temperament.anxiety * 0.3 - (a.beliefs.Neues ?? 0) * 0.4 - a.info.temperament.curiosity * 0.2 + (a.info.job === "priest" ? 1.5 : 0) - (G.isMember("kollegium", a) ? 1.5 : 0),
      apply: (_q: unknown, pass: boolean) => {
        const k = G.kolleg, g = G.g("kollegium");
        if (!pass || !k) { if (g) g.ruf = clamp(g.ruf + 0.05, -1, 1); return pass ? "" : T.motions.zauberverbot.rejected; }
        k.banned = G.day() + 240; G.c("zauberverbot");
        if (g) { for (const m of G.membersOf(g)) G.s.setEmotion(m, "anger", 0.6); G.addLog("kollegium", T.motions.zauberverbot.log, true, "minus"); }
        return T.motions.zauberverbot.passed;
      },
    };
  }

  // ================================================================== step + decisions
  step() {
    if (!this.enabled) return;
    const now = this.s.T;
    // secret cellar meeting: gather at 22:30, over at 23:50
    if (this.meetAt > 0 && now >= this.meetAt && this.meetDone !== this.meetAt) {
      const g = this.g("diebe");
      if (!g || g.exposed) { this.meetAt = -1; }
      else if (now < this.meetAt + 6) { for (const a of this.membersOf(g)) this.callTo(a); this.meetDone = this.meetAt; }
    }
    if (this.meetAt > 0 && now >= this.meetAt + 80) { const g = this.g("diebe"); this.meetAt = -1; this.attending.clear(); if (g) this.cellarMeeting(g); }
    // Collegium session
    const k = this.kolleg;
    if (k?.session) {
      const sess = k.session;
      if (!sess.done && now >= sess.at) { sess.done = true; const g = this.g("kollegium"); if (g) for (const a of this.membersOf(g)) if (!this.dr().injured?.[a.info.id]) this.callTo(a); }
      if (now >= sess.at + 150) this.runSession();
    }
    // guild evening
    if (this.zunftAt > 0 && now >= this.zunftAt) { const g = this.g("handwerk"); if (g) for (const a of this.membersOf(g).slice(0, 12)) if (a.task?.kind !== "sleep") this.callTo(a); this.zunftAt = -1; }
    // planned break-ins, contracts
    if (this.plans.length) for (const p of [...this.plans]) if (now >= p.at) { this.plans.splice(this.plans.indexOf(p), 1); try { this.runPlan(p); } catch (e) { console.error("[gilden] plan", e); } }
    if (this.contracts.length) for (const c of [...this.contracts]) if (now >= c.at) { this.contracts.splice(this.contracts.indexOf(c), 1); try { this.execute(c); } catch (e) { console.error("[gilden] auftrag", e); } }
  }
  /** interrupt the current activity so the next decide() reaches preDecide */
  private callTo(a: Agent) {
    if (!a.alive || this.s.age(a) < 16 || a.convId !== undefined && a.task?.kind === "talk") return;
    if (["funeral", "court", "pranger", "shelter", "fire", "patrol"].includes(a.task?.kind ?? "")) return;
    this.attending.add(a.info.id);
    a.task = undefined;
  }
  /** before the sleep check in decide(): meetings and sessions */
  preDecide(a: Agent): boolean {
    if (!this.enabled || !this.attending.has(a.info.id)) return false;
    const s = this.s, now = s.T, r = this.r;
    const { inside } = s.taskHelpers(a);
    const k = this.kolleg;
    if (k?.session && now >= k.session.at && now < k.session.at + 150 && this.isMember("kollegium", a)) {
      const tw = this.tower();
      if (tw) {
        this.attending.delete(a.info.id);
        s.assign(a, inside(tw, "learning", Math.max(20, k.session.at + 150 - now), k.session.dawn ? T.sessionWalkDawn : T.sessionWalk, r.chance(0.5) ? T.sessionDo1 : T.sessionDo2, { kind: "kolleg_sitzung" }));
        return true;
      }
    }
    if (this.meetAt > 0 && now >= this.meetAt && now < this.meetAt + 80 && this.isMember("diebe", a)) {
      const tav = s.buildings.find((b) => b.kind === "tavern");
      if (tav) {
        this.attending.delete(a.info.id);
        s.assign(a, inside(tav, "drinking", Math.max(15, this.meetAt + 80 - now), T.cellarWalk, T.cellarDo, { kind: "gilde_keller", noTalk: true }));
        return true;
      }
    }
    if (this.isMember("handwerk", a)) {
      const sm = s.buildings.find((b) => b.kind === "smithy");
      const h = s.hour();
      if (sm && h >= 18.5 && h < 21.5) {
        this.attending.delete(a.info.id);
        s.assign(a, inside(sm, "talking", r.range(70, 110), T.zunftWalk, T.zunftDo, { kind: "zunftabend" }));
        return true;
      }
    }
    this.attending.delete(a.info.id);
    return false;
  }
  /** free time: build the tower, read in the book */
  freeTime(a: Agent): boolean {
    if (!this.enabled) return false;
    const k = this.kolleg;
    if (!k || k.built || !k.bau || !this.isMember("kollegium", a) || this.s.age(a) < 15 || !this.r.chance(0.3)) return false;
    const tw = this.tower();
    if (!tw) return false;
    const s = this.s, dur = this.r.range(60, 120);
    const { outside } = s.taskHelpers(a);
    s.assign(a, outside(s.neighbourTiles(tw.door, 2), "working", dur, T.buildWalk, T.buildDo, { kind: "kolleg_bau", onDone: () => { if (this.kolleg?.bau) this.kolleg.bau.work += dur; } }));
    return true;
  }

  // ================================================================== god mode
  god(ev: GodEvent): boolean {
    if (!GILDEN_GODS.includes(ev)) return false;
    if (!this.enabled) return true;
    this.register();
    if (this.startDay < 0) { this.startDay = this.day(); }
    const s = this.s;
    switch (ev) {
      case "gilde_gruenden": {
        for (const k of KINDS) {
          if (this.g(k)) continue;
          if (k === "witwen" && s.living().length < MURDER_MIN_POP) continue;
          if (k === "nachtwache") {
            const ws = this.adults(16).filter((a) => this.fit("nachtwache", a) > 0);
            if (!ws.length) continue;
            this.found("nachtwache", ws.sort((x, y) => this.leader(y) - this.leader(x))[0]!, ws, T.whyGod);
            return true;
          }
          if (this.tryFound(k, true)) return true;
        }
        this.addLog("handwerk", T.godNone, false);
        return true;
      }
      case "gilde_diebe": {
        let g = this.g("diebe");
        if (!g) { this.tryFound("diebe", true); g = this.g("diebe"); }
        if (g) this.expose(g, "gott");
        return true;
      }
      case "gilde_auftrag": {
        let g = this.g("witwen");
        if (!g && s.living().length >= MURDER_MIN_POP) { this.tryFound("witwen", true); g = this.g("witwen"); }
        const m = g ? this.masterOf(g) : undefined;
        if (!g || !m) { this.addLog("witwen", T.godNoWidow, false); return true; }
        if (!this.murderOk()) { this.addLog("witwen", T.godWidowRefuses(s.living().length < MURDER_MIN_POP), false); return true; }
        if (this.contracts.length) { this.contracts[0]!.at = Math.min(this.contracts[0]!.at, s.T + 60); return true; }
        // the deepest feud (any stage) between adults
        let best: { cl: Agent; tg: Agent; v: number } | undefined;
        for (const [key, f] of Object.entries(this.dr().feuds ?? {})) {
          const [ia, ib] = key.split("+"); const a = this.ag(ia), b = this.ag(ib);
          if (!a || !b || a === m || b === m) continue;
          for (const [cl, tg] of [[a, b], [b, a]] as const) { const v = f.g + f.st * 0.2 + (1 - cl.info.conscience) * 0.5; if (s.age(cl) >= 20 && cl.info.job !== "priest" && this.murderOk(tg) && (!best || v > best.v)) best = { cl, tg, v }; }
        }
        if (!best) { this.addLog("witwen", T.godNoHate, false); return true; }
        if (best.cl.coins < 60) best.cl.coins = 60;
        this.offerContract(g, m, best.cl, best.tg, true);
        return true;
      }
      case "gilde_durchbruch": {
        let g = this.g("kollegium");
        if (!g) { this.tryFound("kollegium", true); g = this.g("kollegium"); }
        const k = this.kolleg;
        if (!g || !k) return true;
        if (!k.built && k.bau) { for (const [gd, n] of Object.entries(k.bau.mat)) k.bau.got[gd] = n; k.bau.moneyGot = k.bau.money; k.bau.work = k.bau.need; this.dailyKolleg(g, this.day()); return true; }
        const a = this.masterOf(g) ?? this.membersOf(g)[0];
        if (!a) return true;
        const sp = Object.keys(SPELLS).find((id) => SPELLS[id]!.real && !k.spells[id]?.known);
        if (sp) { k.spells[sp] ??= { tries: 0, succ: 0, known: false }; k.spells[sp]!.tries = Math.max(4, k.spells[sp]!.tries); k.spells[sp]!.succ = Math.max(2, k.spells[sp]!.succ); this.ruleFound(g, k, sp, a); return true; }
        const law = HYPS.find((h) => h.truth && !k.book.includes(h.id) && this.s.entw.canThink(h)); // [Development] knowledge tree order
        if (law) { k.tally[law.id] = [6, 6]; k.book.push(law.id); k.bookDay[law.id] = this.day(); delete k.tally[law.id]; this.chron("discovery", T.godBreakChron(DEF.kollegium.name, this.name(a), law.text), [a.info.id], true); this.addLog("kollegium", T.godBreakLog(law.short), true, "neu"); }
        return true;
      }
    }
    return true;
  }

  // ================================================================== views
  private fx() { const k = this.kolleg; if (k) k.fx = k.fx.filter((f) => f.until > this.s.T); }
  detail(a: Agent): { gilden?: { kind: string; name: string; title?: string; secret?: boolean; exposed?: boolean; since?: string }[] } {
    if (!this.enabled) return {};
    const list = this.guildsOf(a).map((g) => ({
      kind: g.kind, name: DEF[g.kind].name,
      ...(g.master === a.info.id ? { title: this.title(g, a) } : DEF[g.kind].member ? { title: DEF[g.kind].member![a.info.sex === "f" ? 1 : 0] } : {}),
      ...(g.secret ? { secret: true } : {}), ...(g.exposed ? { exposed: true } : {}),
      since: this.when(g.since[a.info.id] ?? g.founded),
    }));
    const pf = this.g("handwerk")?.pfuscher?.[a.info.id];
    if (pf && pf > this.day()) list.push({ kind: "handwerk", name: T.pfuscherDetail, since: this.when(pf - 180) } as typeof list[number]);
    return list.length ? { gilden: list } : {};
  }
  personaLine(a: Agent): string | undefined {
    if (!this.enabled) return undefined;
    const gs = this.guildsOf(a);
    if (!gs.length) return undefined;
    return T.personaLine(gs.map((g) => T.personaItem(g.secret, g.master === a.info.id ? this.title(g, a) : undefined, DEF[g.kind].name)));
  }
  /** [Guilds] newspaper.ts: headline for a guild entry */
  headline(text: string): string | undefined {
    if (!this.enabled) return undefined;
    return T.headline(text);
  }
  /** [Guilds] yearly report (monatsbericht.ts, section "volk") */
  berichtItems(fromDay: number, toDay: number): { text: string; tag: BerichtItem["tag"]; prio?: number; short?: string }[] {
    if (!this.enabled) return [];
    const out: { text: string; tag: BerichtItem["tag"]; prio?: number; short?: string }[] = [];
    const pubG = this.gilden.filter((g) => !g.secret);
    if (pubG.length) out.push({ text: T.report.guilds(pubG.map((g) => `${DEF[g.kind].name} (${g.members.length}${this.masterOf(g) ? `, ${this.title(g, this.masterOf(g)!)} ${this.name(this.masterOf(g)!)}` : ""})`).join("; ")), tag: "info" });
    for (const e of this.log.filter((e) => e.pub && e.day >= fromDay && e.day <= toDay && (e.tag === "neu" || e.tag === "weg"))) {
      out.push({ text: `${DEF[e.kind].name}: ${e.text}`, tag: e.tag!, prio: e.tag === "neu" ? 3 : 2, short: `${DEF[e.kind].name}: ${e.text.split(/[.(]/)[0]}` });
    }
    const k = this.kolleg;
    if (k) {
      const nb = k.book.filter((id) => (k.bookDay[id] ?? -1) >= fromDay && (k.bookDay[id] ?? -1) <= toDay).length;
      const sp = Object.entries(k.spells).filter(([, s]) => s.found !== undefined && s.found >= fromDay && s.found <= toDay).map(([id]) => SPELLS[id]!.name);
      if (nb || sp.length) out.push({ text: T.report.kolleg(DEF.kollegium.name, nb, sp), tag: "plus", prio: 2 });
    }
    const y = Math.floor(toDay / DAYS_PER_YEAR) + 1, ty = this.theftYears[String(y)];
    if (ty && ty[0] + ty[1]) out.push({ text: T.report.thefts(ty[0] + ty[1], !!this.g("nachtwache")), tag: "info" });
    return out;
  }
  view(): GildenView | undefined {
    if (!this.enabled) return undefined;
    const s = this.s, now = s.T;
    if (!this.gilden.length && !this.past.length) return undefined;
    if (this.viewCache && now - this.viewAt < 20) return this.viewCache;
    this.viewAt = now;
    const toV = (g: Gilde): GildeView => {
      const m = this.masterOf(g);
      const note = g.kind === "handwerk" ? T.note.handwerk((g.price ?? 0.08) > 0.1, Object.keys(g.pfuscher ?? {}).length, this.hoechstpreis > this.day())
        : g.kind === "nachtwache" ? T.note.nachtwache(g.pay ?? 4, g.unpaid ?? 0)
        : g.kind === "diebe" ? T.note.diebe((g.bribed ?? []).length, r2(g.suspicion ?? 0), Object.keys(g.refused ?? {}).length)
        : g.kind === "witwen" ? T.note.witwen(!!this.contracts.length, MURDER_MIN_POP)
        : g.kind === "haendler" ? T.note.haendler(this.hoechstpreis > this.day(), !!this.alliance["haendler+nachtwache"])
        : g.kind === "kollegium" ? T.note.kollegium(!!this.kolleg?.built, !!(this.kolleg?.banned && this.kolleg.banned > this.day())) : undefined;
      const place = g.kind === "kollegium" ? (this.tower() ? { name: this.kolleg?.built ? T.place.towerBuilt : T.place.towerSite, id: KOLLEG_ID } : { name: T.place.school, id: s.buildings.find((b) => b.kind === "school")?.id })
        : g.kind === "diebe" ? { name: T.place.diebe, id: s.buildings.find((b) => b.kind === "tavern")?.id }
        : g.kind === "handwerk" ? { name: T.place.handwerk, id: s.buildings.find((b) => b.kind === "smithy")?.id }
        : g.kind === "haendler" ? { name: T.place.haendler, id: s.buildings.find((b) => b.kind === "market")?.id }
        : g.kind === "nachtwache" ? (s.wache.room() ? { name: T.place.nachtwache, id: s.wache.room()!.id } : { name: T.place.watchSoon, id: s.buildings.find((b) => b.kind === "wachstube" || b.kind === "well")?.id })
        : { name: T.place.witwen, id: s.buildings.find((b) => b.kind === "graveyard")?.id };
      return {
        kind: g.kind, name: DEF[g.kind].name, title: m ? this.title(g, m) : DEF[g.kind].title[0],
        ...(m ? { master: m.info.name, masterId: m.info.id } : {}),
        members: g.members.length,
        memberNames: this.membersOf(g).slice(0, 14).map((a) => ({ id: a.info.id, name: a.info.name })),
        kasse: Math.round(g.kasse), ruf: r2(g.ruf), secret: g.secret, exposed: g.exposed,
        ...(g.dissolved !== undefined ? { dissolved: T.dissolvedView(this.when(g.dissolved)) } : {}),
        place: place.name, ...(place.id ? { placeId: place.id } : {}),
        founded: this.when(g.founded), ...(note ? { note } : {}),
        events: [...g.events].reverse().slice(0, 6).map((e) => ({ when: this.when(e.day), text: e.text })),
      };
    };
    const k = this.kolleg;
    const rel: GildenView["relations"] = [];
    for (const [key, v] of Object.entries(this.stance)) {
      if (Math.abs(v) < 0.1) continue;
      const [a, b] = key.split("+") as [GKind, GKind];
      rel.push({ a: DEF[a].name, b: DEF[b].name, v: r2(v), label: T.relLabel(v) });
    }
    const v: GildenView = {
      guilds: [...this.gilden.map(toV), ...this.past.slice(-3).reverse().map(toV)],
      relations: rel,
      ...(k ? { kollegium: {
        book: k.book.map((id) => HYP.get(id)?.short ?? id), debunked: k.debunked.map((id) => HYP.get(id)?.short ?? id),
        spells: Object.entries(k.spells).map(([id, sp]) => ({ name: SPELLS[id]?.name ?? id, known: sp.known, tries: sp.tries, ...(sp.known ? { rule: SPELLS[id]?.rule } : {}) })),
        ...(k.bau ? { bau: { progress: r2(this.bauProgress()), mat: [...Object.entries(k.bau.mat).map(([gd, need]) => ({ good: T.goods[gd] ?? gd, need, got: Math.round(k.bau!.got[gd] ?? 0) })), { good: T.coins, need: k.bau.money, got: Math.round(k.bau.moneyGot) }], ...(k.bau.wait ? { wait: k.bau.wait } : {}) } } : {}),
        ...(k.banned && k.banned > this.day() ? { banned: true } : {}),
      } } : {}),
      thefts: Object.entries(this.theftYears).map(([y, [n, o]]) => ({ year: Number(y), n: n + o, org: o })).sort((a, b) => a.year - b.year).slice(-4),
      murders: this.murders.length,
      ...(k?.fx.length ? { fx: k.fx.filter((f) => f.until > now).map((f) => ({ kind: f.kind, left: Math.round(f.until - now) })) } : {}),
    };
    this.viewCache = v;
    return v;
  }

  // ================================================================== persistence
  save(): GildenSave {
    return {
      v: 1, startDay: this.startDay, next: this.next, gilden: this.gilden, past: this.past, contracts: this.contracts, murders: this.murders,
      lastMurderYear: this.lastMurderYear, ...(this.kolleg ? { kolleg: this.kolleg } : {}), stance: this.stance, cnt: this.cnt, theftYears: this.theftYears,
      lastStory: this.lastStory, motionDay: this.motionDay, hoechstpreis: this.hoechstpreis, nebelUntil: this.nebelUntil, plans: this.plans, log: this.log,
      meetAt: this.meetAt, meetDone: this.meetDone, zunftAt: this.zunftAt, alliance: this.alliance,
    };
  }
  load(d?: Partial<GildenSave>) {
    this.startDay = d?.startDay ?? -1;
    this.next = d?.next ?? {};
    this.gilden = (d?.gilden ?? []).filter((g) => g && KINDS.includes(g.kind)).map((g) => ({ ...g, since: g.since ?? {}, events: g.events ?? [], members: g.members ?? [] }));
    this.past = d?.past ?? [];
    this.contracts = d?.contracts ?? [];
    this.murders = d?.murders ?? [];
    this.lastMurderYear = d?.lastMurderYear ?? -1;
    this.kolleg = d?.kolleg ? Object.assign({ built: false, incidents: 0, fx: [], bookDay: {}, lastMagicDeathYear: -99, tally: {}, debunked: [], book: [], spells: {}, nextSession: 0 } as Kolleg, d.kolleg) : undefined;
    if (this.kolleg) this.kolleg.session = undefined; // sessions restart after a reload
    this.stance = d?.stance ?? {};
    this.cnt = d?.cnt ?? {};
    this.theftYears = d?.theftYears ?? {};
    this.lastStory = d?.lastStory ?? -99;
    this.motionDay = d?.motionDay ?? {};
    this.hoechstpreis = d?.hoechstpreis ?? -1;
    this.nebelUntil = d?.nebelUntil ?? -1;
    this.plans = d?.plans ?? [];
    this.log = d?.log ?? [];
    this.meetAt = d?.meetAt ?? -1; this.meetDone = d?.meetDone ?? -1;
    this.zunftAt = d?.zunftAt ?? -1;
    this.alliance = d?.alliance ?? {};
    this.registered = false;
    this.dirty();
  }
}
