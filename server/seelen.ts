// TheCity — [Angel/Demon] "scales of souls": two original supernatural figures in disguise.
//   Raffael   – an angel; the village sees a quiet, gentle pilgrim. Heals the sick and injured, comforts
//               mourners, wakes consciences (confession, returning stolen goods, reconciliation of feuds).
//               He cannot force anyone: the AI decides whether a villager listens (rules as fallback).
//               A dark-hearted village tires him; exhausted he withdraws for a while and comes back.
//   Bartimäus – a demon; the village sees a charming peddler and storyteller. Whispers envy, greed and
//               pride, suggests theft and cheating at the market, sows jealousy and gossip, stokes feuds,
//               sells "lucky coins" (a superstition registered in knowledge.ts). He never harms anyone
//               himself, avoids the church; the priest and the very pious resist him. The AI decides
//               whether a villager gives in (persona: conscience, faith, temperament; conscience curve).
//   Both meet secretly at night at the well – rivals in a wager on the village's soul that nobody wins.
//   The observer (UI) sees the "scales of souls": light/shadow influence per villager, balance and history.
//
// The two are special figures of server/figures.ts (FIG_DEFS "engel"/"daemon": arrival, god buttons,
// job, look, persona); figures.ts delegates their everyday role, ideas and actions to this module.
// Hooks (all marked "[Angel/Demon]"): sim.ts preDecide/hear/step/daily/hazard/god/detail/stats/save/load,
// figures.ts (FIG_DEFS + delegation), shared/protocol.ts (jobs, GodEvents, SeelenView, AgentDetail.seele).
import { MINUTES_PER_DAY, type AgentDetail, type GodEvent, type SeelenView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import { clamp, r2 } from "./rng.ts";
import { HYP, HYPS, type Hyp } from "./knowledge.ts";
import { persona } from "./ai/persona.ts";
import { conscienceCurve } from "./ai/brain.ts";
import { T } from "./text/seelen.ts";
import { T as SIM } from "./text/sim.ts";

export type SeelenKind = "engel" | "daemon";
export const SEELEN_GODS: GodEvent[] = ["seelen_raffael", "seelen_bartimaeus"];
const DAY = MINUTES_PER_DAY;
const sig = (x: number) => 1 / (1 + Math.exp(-x));

/** limits of the conscience drift either figure can cause in one person (relaxes back over weeks) */
const DRIFT_MAX = 0.12, DRIFT_MIN = -0.15;

const CHARM: Hyp = {
  id: "daemon_glueckstaler", truth: false, where: ["home"],
  text: T.charm.text,
  short: T.charm.short,
  clause: T.charm.clause,
  anlass: T.charm.anlass,
  test: T.charm.test,
  practice: { intent: T.charm.intent, coins: 0.3 },
};

class Bucket {
  private tokens: number;
  private last = Date.now();
  constructor(private perSec: number, private cap: number) { this.tokens = cap; }
  take(): boolean {
    const now = Date.now();
    this.tokens = Math.min(this.cap, this.tokens + ((now - this.last) / 1000) * this.perSec);
    this.last = now;
    if (this.tokens < 1) return false;
    this.tokens -= 1;
    return true;
  }
}

interface Away { since: number; until: number; why: string }
interface Deed { side: "r" | "b"; text: string; d: number }
interface Cheat { id: string; until: number }
export interface SeelenSave {
  /** id → [light, shadow] influence 0..1 */
  inf: Record<string, [number, number]>;
  /** conscience drift applied by the two (relaxes back) */
  drift: Record<string, number>;
  /** rumours: "the pilgrim is a saint" / "the peddler brings misfortune" 0..1 per villager */
  holy: Record<string, number>;
  dread: Record<string, number>;
  /** healed / blessed until (abs minute): lower death hazard */
  blessed: Record<string, number>;
  /** pending "overnight" healings: id → abs minute */
  heals: Record<string, number>;
  cheats: Cheat[];
  hist: number[];
  kraft: number;
  away: Partial<Record<SeelenKind, Away>>;
  charm: boolean;
  deeds: Deed[];
  counters: Record<string, number>;
  nextMeet: number;
  lastMeeting?: string;
  lastMeetLLM: number;
  /** last day a person was approached by each figure: "e:id" / "d:id" → day */
  cool: Record<string, number>;
  thefts: number[];
  lastThefts: number;
}

export class Seelen {
  inf: Record<string, [number, number]> = {};
  drift: Record<string, number> = {};
  holy: Record<string, number> = {};
  dread: Record<string, number> = {};
  blessed: Record<string, number> = {};
  heals: Record<string, number> = {};
  cheats: Cheat[] = [];
  hist: number[] = [];
  kraft = 1;
  away: Partial<Record<SeelenKind, Away>> = {};
  charm = false;
  deeds: Deed[] = [];
  counters: Record<string, number> = {};
  nextMeet = 0;
  lastMeeting?: string;
  lastMeetLLM = -99;
  cool: Record<string, number> = {};
  /** thefts per day (last 14 days) for the darkness index */
  thefts: number[] = [];
  lastThefts = -1;
  /** notable actions for tests / the report (not persisted) */
  log: string[] = [];
  private meetAt = 0;
  private meetLines?: string[];
  private auraAt = 0;
  private viewAt = -1;
  private viewCache?: SeelenView;
  private bucket = new Bucket(0.25, 5);

  constructor(private s: Sim) {}

  // ================================================================== helpers
  private get r() { return this.s.rng; }
  private day() { return this.s.dayAbs(); }
  private cnt(k: string, n = 1) { this.counters[k] = (this.counters[k] ?? 0) + n; }
  private note(text: string) { const t = this.s.time(); this.log.push(`J${t.year}T${t.day} ${text}`); if (this.log.length > 600) this.log.shift(); }
  fig(k: SeelenKind) { return this.s.figures.fig(k); }
  private st(k: SeelenKind) { return this.s.figures.figs[k]; }
  private kindOf(a: Agent): SeelenKind | undefined { const k = this.s.figures.kindOf(a); return k === "engel" || k === "daemon" ? k : undefined; }
  private isFig(a: Agent) { return !!this.s.figures.kindOf(a); }
  private name(a: Agent) { return a.info.name; }
  private first(a: Agent) { return this.s.first(a); }
  private souls(min = 12) { return this.s.living().filter((a) => this.s.age(a) >= min && !this.isFig(a)); }
  private adults(min = 16) { return this.souls(min).filter((a) => a.info.job !== "child"); }
  private addRel(a: Agent, b: Agent, d: number) { if (a !== b) this.s.setRel(a, b, (a.rel[b.info.id] ?? 0) + d); }
  private I(a: Agent): [number, number] { return (this.inf[a.info.id] ??= [0, 0]); }
  /** the wager is elastic: the further the scale tips to one side, the harder that side's next gain
   *  (neither ever wins outright) – balance is cached once per village day */
  private bal = 0;
  private light(a: Agent, d: number) { const v = this.I(a); v[0] = clamp(v[0] + (d > 0 ? d * clamp(1 - this.bal * 2.5, 0.25, 1.75) : d)); }
  private shadow(a: Agent, d: number) { const v = this.I(a); v[1] = clamp(v[1] + (d > 0 ? d * clamp(1 + this.bal * 2.5, 0.25, 1.75) : d)); }
  /** shift the conscience within the drift limits (relaxes back daily) */
  private conscience(a: Agent, d: number) {
    const cur = this.drift[a.info.id] ?? 0;
    const nd = clamp(cur + d, DRIFT_MIN, DRIFT_MAX);
    const real = clamp(a.info.conscience + (nd - cur), 0.02, 0.98) - a.info.conscience;
    a.info.conscience += real;
    this.drift[a.info.id] = cur + real;
  }
  private rumour(map: Record<string, number>, a: Agent, d: number) { map[a.info.id] = clamp((map[a.info.id] ?? 0) + d); }
  private free(a: Agent) { return a.alive && a.task?.kind !== "sleep" && !["funeral", "council", "court", "pranger", "lost", "arrive"].includes(a.task?.kind ?? ""); }
  private cooled(k: SeelenKind, a: Agent, days: number) { return this.day() - (this.cool[(k === "engel" ? "e:" : "d:") + a.info.id] ?? -99) >= days; }
  private touch(k: SeelenKind, a: Agent) { this.cool[(k === "engel" ? "e:" : "d:") + a.info.id] = this.day(); }
  private deed(side: "r" | "b", text: string) { this.deeds.push({ side, text, d: this.day() }); if (this.deeds.length > 40) this.deeds.shift(); }
  private story(key: string, cool: number, kind: "event" | "conflict" | "misc" | "discovery" | "arrival", text: string, ids: string[], witness = 4) {
    return this.s.story(key, cool, kind, text, ids, witness);
  }
  private say(a: Agent, text: string, to?: Agent, ms = 12000) { a.say = { text, to: to?.info.id, untilReal: Date.now() + ms }; }
  /** the priest and the very pious don't fall for him */
  private pious(a: Agent) { return a.info.job === "priest" || ((a.beliefs.Glaube ?? 0) > 0.65 && a.info.conscience > 0.65); }
  private unstable() {
    const s = this.s, L = s.living();
    const mood = L.reduce((p, a) => p + a.mood, 0) / Math.max(1, L.length);
    return (s.land?.ration ?? 0) >= 1 || L.length < 55 || mood < -0.25 || s.food < L.length * 3 || s.plagueUntil > s.T;
  }
  private dist(a: Agent, b: Agent) { return Math.hypot(a.x - b.x, a.y - b.y); }

  /** villager decision via the AI (own small budget, low priority) with the rule probability as fallback */
  private ask(x: Agent, fig: Agent, lage: string, instr: string, yes: string, no: string, ruleP: number, cb: (yes: boolean) => void, need?: number) {
    const ai = this.s.ai;
    if (ai && this.bucket.take()) {
      this.cnt("jeff_gefragt");
      void ai.jev.decide(persona(this.s, x, [fig], true) + T.situationLabel + lage, { q: { type: "noul", instructions: instr, criteria: { true: yes, false: no } } }, 4000, "low").then((ans) => {
        const p = ans?.q?.type === "noul" ? ans.q.noul : undefined;
        if (!x.alive) return;
        if (p === undefined) { this.cnt("regel"); cb(this.r.chance(ruleP)); return; }
        this.cnt("jeff");
        cb(this.r.chance(need !== undefined ? conscienceCurve(p, x, need) : 0.65 * p + 0.35 * ruleP));
      }, () => { if (x.alive) cb(this.r.chance(ruleP)); });
      return;
    }
    this.cnt("regel");
    cb(this.r.chance(ruleP));
  }
  /** p(villager opens up to Raffael) */
  private listenP(x: Agent, e: Agent) {
    const t = x.info.temperament;
    const z = x.info.conscience * 2 - 0.55 + (x.beliefs.Glaube ?? 0) * 0.4 + (this.holy[x.info.id] ?? 0) * 1.2 + (x.rel[e.info.id] ?? 0) * 0.8
      - t.stubbornness * 0.6 - x.numbness * 1.0 + x.needs.faith * 0.6 + (this.kraft - 0.5) * 0.8 - (this.I(x)[1]) * 0.8;
    return clamp(sig(1.5 * z), 0.05, 0.95);
  }
  /** p(villager resists Bartimäus) */
  private resistP(x: Agent, d: Agent) {
    if (this.pious(x)) return 0.98;
    const t = x.info.temperament;
    const z = x.info.conscience * 3.2 - 1.15 - x.numbness * 1.5 + (x.beliefs.Glaube ?? 0) * 0.6 + (this.dread[x.info.id] ?? 0) * 1.6
      + t.stubbornness * 0.3 - Math.max(0, x.rel[d.info.id] ?? 0) * 0.8 + (this.I(x)[0]) * 1.0 - (this.I(x)[1]) * 0.6 + 0.25;
    return clamp(sig(1.4 * z), 0.1, 0.97);
  }

  // ================================================================== persistence
  save(): SeelenSave {
    return {
      inf: this.inf, drift: this.drift, holy: this.holy, dread: this.dread, blessed: this.blessed, heals: this.heals, cheats: this.cheats,
      hist: this.hist, kraft: this.kraft, away: this.away, charm: this.charm, deeds: this.deeds, counters: this.counters,
      nextMeet: this.nextMeet, lastMeeting: this.lastMeeting, lastMeetLLM: this.lastMeetLLM, cool: this.cool, thefts: this.thefts, lastThefts: this.lastThefts,
    };
  }
  load(d?: Partial<SeelenSave>) {
    this.inf = d?.inf ?? {}; this.drift = d?.drift ?? {}; this.holy = d?.holy ?? {}; this.dread = d?.dread ?? {};
    this.blessed = d?.blessed ?? {}; this.heals = d?.heals ?? {}; this.cheats = d?.cheats ?? [];
    this.hist = d?.hist ?? []; this.kraft = d?.kraft ?? 1; this.away = d?.away ?? {}; this.charm = d?.charm ?? false;
    this.deeds = d?.deeds ?? []; this.counters = d?.counters ?? {}; this.nextMeet = d?.nextMeet ?? 0; this.lastMeeting = d?.lastMeeting;
    this.lastMeetLLM = d?.lastMeetLLM ?? -99; this.cool = d?.cool ?? {}; this.thefts = d?.thefts ?? []; this.lastThefts = d?.lastThefts ?? -1;
    if (this.charm) this.registerCharm();
    this.bal = this.compute().balance;
    this.viewCache = undefined;
  }
  private registerCharm() {
    this.charm = true;
    if (HYP.has(CHARM.id)) return;
    HYPS.push(CHARM); HYP.set(CHARM.id, CHARM);
  }

  // ================================================================== arrival / leaving / returning
  firstImpression(k: string, x: Agent): number {
    const t = x.info.temperament;
    if (k === "engel") return 0.06 * x.info.conscience + (x.mournUntil > this.s.T ? 0.1 : 0) - 0.05 * t.stubbornness;
    return 0.14 * t.sociability + 0.05 * t.curiosity - (this.pious(x) ? 0.2 : 0) - 0.05 * t.anxiety;
  }
  onArrive(k: string, a: Agent) {
    delete this.away[k as SeelenKind];
    a.life && (a.life.trained = true);
    if (k === "engel") { this.kraft = Math.max(this.kraft, 0.8); this.note("Raffael arrives"); }
    else { a.coins = Math.max(a.coins, 40); this.note("Bartimäus arrives"); }
    if (this.fig("engel") && this.fig("daemon") && this.nextMeet < this.day()) this.nextMeet = this.day() + this.r.int(3, 6);
    this.viewCache = undefined;
  }
  /** god mode "fig_engel"/"fig_daemon": an absent figure comes back now (true = handled) */
  godSend(kk: string): boolean {
    const k = kk as SeelenKind;
    const st = this.st(k);
    if (!st?.id || this.fig(k)) return false;
    this.comeBack(k, "gott");
    return true;
  }
  private leave(k: SeelenKind, days: number, why: string, text: string) {
    const a = this.fig(k);
    if (!a) return;
    this.away[k] = { since: this.day(), until: this.day() + days, why };
    this.s.drama.depart(a, SIM.cause.movedOn, text, "misc");
    this.cnt(k === "engel" ? "raffael_fort" : "bartimaeus_fort");
    this.note(`${a.info.name} leaves for ${days} days (${why})`);
    this.viewCache = undefined;
  }
  private comeBack(k: SeelenKind, how: "normal" | "gott" = "normal") {
    const s = this.s, st = this.st(k);
    const a = st?.id ? s.agents.get(st.id) : undefined;
    if (!a || a.alive) { delete this.away[k]; return; }
    const tavern = s.buildings.find((b) => b.kind === "tavern");
    if (!tavern) return;
    a.alive = true; a.deathAbs = undefined; a.cause = undefined; a.task = undefined; a.say = undefined; a.convId = undefined;
    a.phase = "do"; a.path = []; a.pathIdx = 0; a.inside = undefined;
    // lodging: the old host if there is still room, otherwise the inn
    const home = s.bById.get(a.info.homeId);
    if (!home || (home.kind === "house" && (home.residents ?? []).filter((id) => s.agents.get(id)?.alive).length >= 6)) a.info.homeId = tavern.id;
    const h2 = s.bById.get(a.info.homeId);
    if (h2 && h2.kind === "house" && !(h2.residents ?? []).includes(a.info.id)) h2.residents = [...(h2.residents ?? []), a.info.id];
    const edge = this.r.chance(0.5) ? s.tiles.eastEdge : s.tiles.westEdge;
    a.x = edge.x + 0.5; a.y = edge.y + 0.5;
    a.needs.hunger = 0.3; a.needs.energy = 1; a.mood = 0.3;
    s.outbox.push({ type: "agentAdded", agent: a.info });
    s.assign(a, { kind: "arrive", activity: "talking", duration: 60, intentWalk: k === "engel" ? T.walkBackAngel : T.walkBackDemon, intentDo: T.doBack, dest: tavern.door, enter: tavern.id });
    s.figures["reindex"]();
    if (st) { st.nextIdea = this.day() + 1; st.ideaAt = 0; }
    delete this.away[k];
    if (k === "engel") this.kraft = Math.max(this.kraft, 0.75);
    else { for (const id of Object.keys(this.dread)) this.dread[id] = this.dread[id]! * 0.4; this.counters["daemonBack"] = this.day(); } // grass has grown over it
    const text = k === "engel"
      ? (how === "gott" ? T.backChron.angelGod(a.info.name) : T.backChron.angel(a.info.name))
      : (how === "gott" ? T.backChron.demonGod(a.info.name) : T.backChron.demon(a.info.name));
    s.addChron("arrival", text, [a.info.id], 0);
    this.cnt(k === "engel" ? "raffael_zurueck" : "bartimaeus_zurueck");
    this.note(`${a.info.name} comes back (${how})`);
    if (this.fig("engel") && this.fig("daemon")) this.nextMeet = Math.max(this.nextMeet, this.day() + this.r.int(2, 5));
    this.viewCache = undefined;
  }

  // ================================================================== hooks from sim.ts
  /** before sleep: Bartimäus keeps away from the Sunday service */
  preDecide(a: Agent): boolean {
    const s = this.s, h = s.hour();
    if (this.kindOf(a) !== "daemon") return false;
    a.needs.faith = 0;
    if (s.isSunday() && h >= 8 && h < 11.5) {
      const { outside } = s.taskHelpers(a);
      const pool = [...s.tiles.forest, ...s.tiles.hills, ...s.tiles.river];
      s.assign(a, outside(pool.length ? pool : s.tiles.plaza, "exploring", Math.max(30, (11.6 - h) * 60), T.sundayWalk, T.sundayDo, { kind: "seelen" }));
      return true;
    }
    return false;
  }

  /** everyday role (free time), from figures.decide */
  decide(a: Agent, k: "engel" | "daemon" | string): boolean {
    const s = this.s, r = this.r, h = s.hour();
    const { inside, outside, home } = s.taskHelpers(a);
    const well = s.buildings.find((b) => b.kind === "well");
    const wellTiles = well ? s.neighbourTiles(well.door, 1) : s.tiles.plaza;
    if (k === "engel") {
      const tired = this.kraft < 0.3;
      const church = s.buildings.find((b) => b.kind === "church");
      if (tired && r.chance(0.5)) { s.assign(a, outside(wellTiles, "idle", r.range(60, 120), T.angelDay.tiredWalk, T.angelDay.tiredDo, { kind: "seelen", onDone: () => { this.kraft = clamp(this.kraft + 0.01); } })); return true; }
      const roll = r.next();
      if (roll < 0.25) { s.assign(a, outside(wellTiles, "idle", r.range(40, 90), T.angelDay.wellWalk, T.angelDay.wellDo, { kind: "seelen" })); return true; }
      if (roll < 0.42 && church) { s.assign(a, inside(church, "praying", r.range(40, 80), T.angelDay.churchWalk, T.angelDay.churchDo, { kind: "seelen", onDone: () => { this.kraft = clamp(this.kraft + 0.015 * (1 - this.darkness())); } })); return true; }
      if (roll < 0.57 && s.tiles.fields.length && !s.isSunday()) {
        s.assign(a, outside(s.tiles.fields.slice(), "working", r.range(50, 100), T.angelDay.fieldWalk, T.angelDay.fieldDo, { kind: "seelen", onDone: () => { s.food += 4; } }));
        return true;
      }
      if (roll < 0.7 && s.tiles.graveyard.length) { s.assign(a, outside(s.tiles.graveyard, "idle", r.range(30, 60), T.angelDay.graveWalk, T.angelDay.graveDo, { kind: "seelen" })); return true; }
      const walk = [...s.tiles.meadow, ...s.tiles.river];
      if (walk.length && roll < 0.88) { s.assign(a, outside(walk, "exploring", r.range(40, 90), T.angelDay.meadowWalk, T.angelDay.meadowDo, { kind: "seelen" })); return true; }
      s.assign(a, inside(home, "idle", r.range(40, 80), T.angelDay.roomWalk, T.angelDay.roomDo)); return true;
    }
    // Bartimäus: market by day, tales in the inn at night – never the church
    const tav = s.buildings.find((b) => b.kind === "tavern");
    if (h >= 17 && tav && r.chance(0.65)) {
      s.assign(a, inside(tav, "talking", r.range(70, 130), T.demonDay.innWalk, T.demonDay.innDo, { kind: "seelen", onDone: (x) => this.tavernTales(x, tav.id) }));
      return true;
    }
    if (r.chance(0.55)) {
      const m = s.buildings.find((b) => b.kind === "market");
      const tiles = m ? s.neighbourTiles(m.door, 2) : s.tiles.plaza;
      s.assign(a, outside(tiles.length ? tiles : s.tiles.plaza, "trading", r.range(50, 100), T.demonDay.marketWalk, T.demonDay.marketDo, { kind: "seelen", onDone: (x) => this.market(x) }));
      return true;
    }
    if (r.chance(0.5)) { s.assign(a, outside(s.tiles.plaza, "talking", r.range(40, 80), T.demonDay.plazaWalk, T.demonDay.plazaDo, { kind: "seelen" })); return true; }
    const houses = s.buildings.filter((b) => b.kind === "house");
    if (houses.length) { const b = r.pick(houses); s.assign(a, outside(s.neighbourTiles(b.door, 1), "trading", r.range(30, 60), T.demonDay.doorWalk(b.name), T.demonDay.doorDo, { kind: "seelen", onDone: (x) => this.market(x) })); return true; }
    return false;
  }

  /** a listener hears a speaker (sim.hear) */
  onHear(li: Agent, sp: Agent, _topic: string) {
    const s = this.s, r = this.r;
    if (this.isFig(li)) return;
    const k = this.kindOf(sp);
    // rumours travel from mouth to mouth
    if (!k) {
      const h = this.holy[sp.info.id] ?? 0, d = this.dread[sp.info.id] ?? 0;
      if (h > 0.35 && r.chance(0.25)) this.rumour(this.holy, li, 0.025 * h);
      if (d > 0.35 && r.chance(0.25)) this.rumour(this.dread, li, 0.02 * d);
      return;
    }
    if (s.age(li) < 10) return;
    if (k === "engel") {
      this.light(li, 0.007 * (0.4 + 0.6 * this.kraft));
      this.conscience(li, 0.0015);
      li.needs.faith = clamp(li.needs.faith - 0.02);
      if (li.mournUntil > s.T) { li.mournUntil -= 0.15 * DAY; li.mood = Math.min(1, li.mood + 0.05); }
      this.cnt("hoeren_r");
    } else {
      if (this.pious(li) || (this.dread[li.info.id] ?? 0) > 0.6) { this.rumour(this.dread, li, 0.008); this.addRel(li, sp, -0.01); this.cnt("abgeprallt"); return; }
      this.shadow(li, 0.012);
      this.conscience(li, -0.0015);
      this.cnt("hoeren_b");
    }
  }

  step() {
    const s = this.s;
    // overnight healings happen at dawn
    for (const [id, at] of Object.entries(this.heals)) if (s.T >= at) { delete this.heals[id]; this.healDone(id); }
    // the secret meeting at the well
    if (this.meetAt && s.T >= this.meetAt) { this.meetAt = 0; this.meetStart(); }
    // Raffael's quiet presence: people near him feel calmer, their conscience a little more awake
    if (s.T >= this.auraAt) {
      this.auraAt = s.T + 60;
      this.untouchable();
      const e = this.fig("engel");
      if (e && e.task?.kind !== "sleep") for (const x of this.souls(10)) {
        if (x.inside !== e.inside || this.dist(x, e) > 5) continue;
        this.light(x, 0.0015 * this.kraft);
        this.conscience(x, 0.0004);
        x.needs.faith = clamp(x.needs.faith - 0.01);
      }
    }
  }

  /** neither of the two carries a feud, a grudge or grief: they never come to blows and never mourn */
  private untouchable() {
    const s = this.s;
    for (const k of ["engel", "daemon"] as SeelenKind[]) {
      const f = this.fig(k);
      if (!f) continue;
      for (const key of Object.keys(s.drama.feuds)) if (key.split("+").includes(f.info.id)) delete s.drama.feuds[key];
      f.mournUntil = 0; f.mournFor = undefined;
      if (k === "engel") for (const id of Object.keys(f.rel)) if (f.rel[id]! < 0) f.rel[id] = 0;
    }
  }

  daily() {
    const s = this.s, r = this.r, d = this.day();
    const e = this.fig("engel"), b = this.fig("daemon");
    const anyArrived = !!(this.st("engel")?.id || this.st("daemon")?.id);
    // drift relaxes back, influence and rumours fade
    for (const [id, v] of Object.entries(this.drift)) {
      const a = s.agents.get(id);
      if (!a?.alive) { delete this.drift[id]; continue; }
      const back = v * 0.02;
      a.info.conscience = clamp(a.info.conscience - back, 0.02, 0.98);
      this.drift[id] = v - back;
      if (Math.abs(this.drift[id]!) < 0.001) delete this.drift[id];
    }
    for (const [id, v] of Object.entries(this.inf)) {
      if (!s.agents.get(id)?.alive) { delete this.inf[id]; continue; }
      v[0] *= 0.985; v[1] *= 0.985;
      if (v[0] + v[1] < 0.005) delete this.inf[id];
    }
    for (const m of [this.holy, this.dread]) for (const [id, v] of Object.entries(m)) { m[id] = v * (m === this.dread ? 0.98 : 0.985); if (m[id]! < 0.01 || !s.agents.get(id)?.alive) delete m[id]; }
    for (const [id, until] of Object.entries(this.blessed)) if (until < s.T) delete this.blessed[id];
    for (const [k, v] of Object.entries(this.cool)) if (d - v > 60) delete this.cool[k];
    // thefts per day for the darkness index
    const th = s.drama.stats.thefts ?? 0;
    this.thefts.push(this.lastThefts < 0 ? 0 : Math.max(0, th - this.lastThefts));
    this.lastThefts = th;
    if (this.thefts.length > 14) this.thefts.shift();
    if (!anyArrived) return;
    // no marriages for the two: nobody gets that close to them
    for (const f of [e, b]) if (f) for (const x of s.living()) {
      if ((x.rel[f.info.id] ?? 0) > 0.42) x.rel[f.info.id] = 0.42;
      if ((f.rel[x.info.id] ?? 0) > 0.42) f.rel[x.info.id] = 0.42;
    }
    if (b) { b.needs.faith = 0; b.info.conscience = 0.05; b.numbness = 0; }
    if (e) { e.needs.faith = 0; e.info.conscience = 0.98; }
    this.untouchable();
    this.dailyRaffael(d, e);
    this.dailyBartimaeus(d, b);
    this.dailyCheats();
    this.dailyRumours(d, e, b);
    // the secret meeting: every 6–10 days when both are here
    if (e && b && !this.meetAt && d >= this.nextMeet) {
      this.meetAt = d * DAY + r.range(23, 23.8) * 60;
      this.nextMeet = d + r.int(6, 10);
    }
    // history
    const v = this.compute();
    this.bal = v.balance;
    this.hist.push(v.balance);
    if (this.hist.length > 120) this.hist.shift();
    this.viewCache = undefined;
  }

  /** death hazard multiplier: the two are not mortal; the blessed get stronger */
  hazardMult(a: Agent): number {
    if (this.kindOf(a)) return 0;
    const b = this.blessed[a.info.id];
    return b && b > this.s.T ? 0.4 : 1;
  }

  // ================================================================== darkness, Raffael's strength, leaving
  /** 0..1: open feuds, recent thefts, low conscience, shadow influence */
  darkness(): number {
    const s = this.s;
    const feuds = Object.values(s.drama.feuds).filter((f) => f.st >= 2).length;
    const th = this.thefts.reduce((p, q) => p + q, 0);
    const souls = this.souls(12);
    const c = souls.reduce((p, a) => p + a.info.conscience, 0) / Math.max(1, souls.length);
    const sh = souls.reduce((p, a) => p + (this.inf[a.info.id]?.[1] ?? 0), 0) / Math.max(1, souls.length);
    const numb = souls.reduce((p, a) => p + a.numbness, 0) / Math.max(1, souls.length);
    return clamp(0.3 * Math.min(1, feuds / 8) + 0.25 * Math.min(1, th / 6) + 0.2 * clamp((0.58 - c) / 0.2) + 0.15 * Math.min(1, sh * 5) + 0.1 * Math.min(1, numb * 4));
  }
  private dailyRaffael(d: number, e?: Agent) {
    const s = this.s, r = this.r;
    const aw = this.away.engel;
    if (!e) {
      if (aw && d >= aw.until) this.comeBack("engel");
      else if (!aw && this.st("engel")?.id) this.away.engel = { since: d, until: d + r.int(30, 45), why: T.why.sentAway }; // sent away by the village council: he comes back later
      if (aw) this.kraft = clamp(this.kraft + 0.06);
      return;
    }
    const dark = this.darkness();
    const before = this.kraft;
    this.kraft = clamp(this.kraft + (dark < 0.2 ? 0.03 : dark < 0.32 ? 0.008 : -0.1 * (dark - 0.32) / 0.68 - 0.008));
    if (before >= 0.3 && this.kraft < 0.3 && d - (this.counters["lastMuede"] ?? -99) >= 30) {
      this.counters["lastMuede"] = d;
      s.addChron("misc", T.angelTired(e.info.name), [e.info.id], 4);
      this.cnt("raffael_erschoepft");
      this.note(`Raffael exhausted (darkness ${dark.toFixed(2)})`);
    }
    if (this.kraft < 0.1 && r.chance(0.4)) {
      this.leave("engel", r.int(6, 12), T.why.exhausted, T.angelLeaves(e.info.name));
    }
  }
  private dailyBartimaeus(d: number, b?: Agent) {
    const s = this.s, r = this.r;
    const aw = this.away.daemon;
    if (!b) {
      if (aw && d >= aw.until) this.comeBack("daemon");
      else if (!aw && this.st("daemon")?.id) this.away.daemon = { since: d, until: d + r.int(30, 45), why: T.why.sentAway };
      return;
    }
    const ad = this.adults(16);
    const fear = ad.filter((x) => (this.dread[x.info.id] ?? 0) > 0.5).length / Math.max(1, ad.length);
    const arrived = Math.max(this.st("daemon")?.arrived ?? d, this.counters["daemonBack"] ?? -99);
    if (fear > 0.35 && d - arrived > 25) {
      this.leave("daemon", r.int(12, 25), T.why.distrust, T.demonLeavesDistrust(b.info.name));
      return;
    }
    if (d - arrived > 40 && d - (this.counters["lastDaemonTrip"] ?? arrived) > 60 && r.chance(0.02)) {
      this.counters["lastDaemonTrip"] = d;
      this.leave("daemon", r.int(8, 18), T.why.tradeTrip, T.demonLeavesTrip(b.info.name));
    }
  }

  // ================================================================== ideas (options + act, called by figures.ts)
  options(k: string, _a: Agent): Record<string, { desc: string; w: number }> {
    const s = this.s, h = s.hour();
    const o: Record<string, { desc: string; w: number }> = {};
    if (k === "engel") {
      const kr = 0.3 + 0.7 * this.kraft;
      const patients = this.patients();
      if (patients.length) o.heilen = { desc: T.opt.heilen, w: (patients.some((p) => s.drama.injured[p.info.id] || s.plagueUntil > s.T) ? 1.6 : 0.5) * kr };
      if (this.mourners().length) o.troesten = { desc: T.opt.troesten, w: 1.2 * kr };
      if (s.drama.secrets.length) o.gewissen = { desc: T.opt.gewissen, w: 1.3 * kr };
      else if (this.numb().length) o.gewissen = { desc: T.opt.gewissenNumb, w: 0.6 * kr };
      if (this.feudPairs(1).length) o.versoehnen = { desc: T.opt.versoehnen, w: (this.feudPairs(2).length ? 1.2 : 0.5) * kr };
      if (this.shadowed().length) o.gegenlicht = { desc: T.opt.gegenlicht, w: 0.7 * kr };
      if (this.hungry().length) o.helfen = { desc: T.opt.helfen, w: 0.6 * kr };
      o.beten = { desc: T.opt.beten, w: 0.35 + (1 - this.kraft) * 1.2 };
    } else {
      const stable = !this.unstable();
      if (this.poorWithRich().length) o.neid = { desc: T.opt.neid, w: 1.1 };
      if (stable && this.day() - (this.counters["lastTheftIdea"] ?? -99) >= 9 && this.thiefCands().length) o.diebstahl = { desc: T.opt.diebstahl, w: 0.6 };
      if (stable && this.day() - (this.counters["lastCheatIdea"] ?? -99) >= 10 && this.cheatCands().length) o.betrug = { desc: T.opt.betrug, w: 0.6 };
      if (this.richProud().length) o.stolz = { desc: T.opt.stolz, w: 0.6 };
      if (this.day() - (this.counters["lastJealousIdea"] ?? -99) >= 12 && this.jealousCands().length) o.eifersucht = { desc: T.opt.eifersucht, w: 0.55 };
      o.tratsch = { desc: T.opt.tratsch, w: 0.75 };
      if (stable && this.day() - (this.counters["lastFeudIdea"] ?? -99) >= 7 && this.feudPairs(1, true).length) o.fehde = { desc: T.opt.fehde, w: 0.8 };
      if (this.charmBuyers().length) o.gluecksbringer = { desc: T.opt.gluecksbringer, w: 0.9 };
      if (h >= 16) o.geschichten = { desc: T.opt.geschichten, w: 0.6 };
    }
    for (const key of Object.keys(o)) if (o[key]!.w <= 0) delete o[key];
    return o;
  }

  act(k: string, a: Agent, key: string) {
    this.cnt(`einfall_${k}_${key}`);
    if (k === "engel") {
      if (key !== "beten") this.kraft = clamp(this.kraft - 0.02); // every deed costs him a little
      if (this.kraft < 0.2 && key !== "beten" && this.r.chance(0.5)) key = "beten"; // too tired
      switch (key) {
        case "heilen": return this.heilen(a);
        case "troesten": return this.troesten(a);
        case "gewissen": return this.gewissen(a);
        case "versoehnen": return this.versoehnen(a);
        case "gegenlicht": return this.gegenlicht(a);
        case "helfen": return this.helfen(a);
        default: return this.beten(a);
      }
    }
    switch (key) {
      case "neid": return this.neid(a);
      case "diebstahl": return this.diebstahl(a);
      case "betrug": return this.betrug(a);
      case "stolz": return this.stolz(a);
      case "eifersucht": return this.eifersucht(a);
      case "fehde": return this.fehde(a);
      case "gluecksbringer": return this.gluecksbringer(a);
      case "geschichten": { const tav = this.s.buildings.find((b) => b.kind === "tavern"); if (tav) { const { inside } = this.s.taskHelpers(a); this.s.assign(a, inside(tav, "talking", this.r.range(80, 140), T.demonDay.taleWalk, T.demonDay.taleDo, { kind: "seelen", onDone: (x) => this.tavernTales(x, tav.id, true) })); } return; }
      default: return this.tratsch(a);
    }
  }

  /** the figure walks to the person (or into the building where the person is), then `then` runs */
  private visit(f: Agent, x: Agent, intentWalk: string, intentDo: string, minutes: number, then: (f: Agent) => void) {
    const s = this.s;
    const { inside, outside } = s.taskHelpers(f);
    const b = x.inside ? s.bById.get(x.inside) : undefined;
    const done = (ff: Agent) => { if (ff.alive && x.alive) { try { then(ff); } catch (e) { console.error("[seelen]", e); } } };
    if (b) s.assign(f, inside(b, "talking", minutes, intentWalk, intentDo, { kind: "seelen", onDone: done }));
    else s.assign(f, outside(s.neighbourTiles({ x: Math.floor(x.x), y: Math.floor(x.y) }, 1), "talking", minutes, intentWalk, intentDo, { kind: "seelen", onDone: done }));
  }
  private pickTarget(k: SeelenKind, list: Agent[], w: (x: Agent) => number, days = 6) {
    const c = list.filter((x) => this.cooled(k, x, days) && x.alive);
    if (!c.length) return undefined;
    return this.r.weighted(c, (x) => Math.max(0.01, w(x)));
  }

  // ---------------------------------------------------------------- candidate lists
  private patients() {
    const s = this.s;
    return this.souls(0).filter((x) => s.drama.injured[x.info.id] || s.krank.of(x) || (s.age(x) >= 65 && (x.needs.energy < 0.45 || x.mood < -0.2)));
  }
  private mourners() { return this.souls(8).filter((x) => x.mournUntil > this.s.T || (x.life?.bitter ?? 0) > 0.3 || x.mood < -0.5); }
  private numb() { return this.souls(14).filter((x) => x.numbness > 0.2 || (this.drift[x.info.id] ?? 0) < -0.05); }
  private shadowed() { return this.souls(12).filter((x) => (this.inf[x.info.id]?.[1] ?? 0) > 0.2); }
  private hungry() { return this.souls(0).filter((x) => x.needs.hunger > 0.6 && x.coins < 6); }
  private feudPairs(minSt: number, kindle = false) {
    const s = this.s, out: { a: Agent; b: Agent; st: number; g: number; why?: string }[] = [];
    for (const [key, f] of Object.entries(s.drama.feuds)) {
      if (f.st < minSt || f.court) continue;
      if (kindle && (f.st > 2 || f.g > 0.55)) continue; // never push a feud towards fists and court
      const [ia, ib] = key.split("+");
      const a = ia ? s.agents.get(ia) : undefined, b = ib ? s.agents.get(ib) : undefined;
      if (a?.alive && b?.alive && !this.isFig(a) && !this.isFig(b)) out.push({ a, b, st: f.st, g: f.g, why: f.why });
    }
    return out;
  }
  private median() { const c = this.adults(18).map((x) => x.coins).sort((p, q) => p - q); return c[Math.floor(c.length / 2)] ?? 20; }
  private poorWithRich() { const m = this.median(); return this.adults(16).filter((x) => x.coins < m * 0.6 && !this.pious(x)); }
  private thiefCands() { return this.adults(15).filter((x) => x.coins < 12 && !this.pious(x) && x.info.job !== "priest" && !this.s.drama.injured[x.info.id]); }
  private cheatCands() { return this.adults(18).filter((x) => ["merchant", "baker", "miller", "innkeeper"].includes(x.info.job) && !this.pious(x) && !this.cheats.some((c) => c.id === x.info.id)); }
  private richProud() { const m = this.median(); return this.adults(20).filter((x) => x.coins > m * 2 && !this.pious(x)); }
  private jealousCands() { return this.adults(18).filter((x) => x.spouse && this.s.agents.get(x.spouse)?.alive && !this.pious(x)); }
  private charmBuyers() { const k = this.s.know; return this.adults(14).filter((x) => !this.pious(x) && (this.dread[x.info.id] ?? 0) < 0.5 && x.coins >= 4 && !x.ideas[CHARM.id] && (x.info.temperament.anxiety > 0.5 || k.haltung(x) === "hueter" || x.mood < -0.1)); }

  // ================================================================== Raffael
  private heilen(e: Agent) {
    const s = this.s;
    const x = this.pickTarget("engel", this.patients(), (p) => (s.drama.injured[p.info.id] ? 3 : 1) + (s.plagueUntil > s.T ? 1 : 0), 4);
    if (!x) return this.beten(e);
    this.touch("engel", x);
    this.visit(e, x, T.heilen.walk(this.first(x)), T.heilen.do(this.first(x), x.info.sex), this.r.range(40, 70), () => {
      this.light(x, 0.15); this.rumour(this.holy, x, 0.25);
      x.needs.faith = clamp(x.needs.faith - 0.15); x.mood = Math.min(1, x.mood + 0.15);
      s.setEmotion(x, "calm", 0.5);
      this.say(e, this.r.pick(T.heilen.says), x);
      s.remember(x, T.heilen.memory(e.info.name));
      if (this.r.chance(0.55 + 0.4 * this.kraft)) {
        // the healing shows "overnight"
        this.heals[x.info.id] = (this.day() + 1) * DAY + 6 * 60;
        this.kraft = clamp(this.kraft - 0.03);
      }
      this.cnt("besuche_krank");
    });
  }
  private healDone(id: string) {
    const s = this.s, x = s.agents.get(id), e = this.fig("engel");
    if (!x?.alive) return;
    const injured = !!s.drama.injured[id];
    delete s.drama.injured[id]; const ill = s.krank.of(x); s.krank.recover(x, true);
    x.needs.energy = Math.max(x.needs.energy, 0.85); x.mood = Math.min(1, x.mood + 0.2);
    this.blessed[id] = s.T + 20 * DAY;
    s.life.addJoy(x, 0.04);
    s.setEmotion(x, "joy", 0.6);
    this.cnt("heilungen");
    const who = e ? T.heilen.whoFull : T.heilen.whoShort;
    const what = injured ? T.heilen.whatInjured() : ill ? T.heilen.whatPlague() : T.heilen.whatOld(x.info.sex);
    const told = this.story(`engel_heil:${id}`, 6, "misc", T.heilen.story(x.info.name, what, who, x.info.sex), [id, ...(e ? [e.info.id] : [])], 6);
    this.deed("r", T.heilen.deed(x.info.name));
    this.note(`Healing ${x.info.name}${injured ? " (injured)" : ""}`);
    // the household and neighbours start to wonder
    for (const w of s.living()) if (w !== x && !this.isFig(w) && (w.info.homeId === x.info.homeId || (told && this.dist(w, x) < 8))) this.rumour(this.holy, w, 0.12);
  }
  private troesten(e: Agent) {
    const s = this.s;
    const x = this.pickTarget("engel", this.mourners(), (p) => (p.mournUntil > s.T ? 2 : 1) + Math.max(0, -p.mood));
    if (!x) return this.beten(e);
    this.touch("engel", x);
    this.visit(e, x, T.troesten.walk(this.first(x)), T.troesten.do(this.first(x)), this.r.range(40, 70), () => {
      this.ask(x, e, T.troesten.lage(e.info.name, x.info.name, x.mournUntil > s.T ? s.firstById(x.mournFor) : null),
        T.troesten.instr(x.info.name), T.troesten.yes, T.troesten.no, this.listenP(x, e) * 0.5 + 0.45, (yes) => {
          if (!yes) { this.say(x, T.troesten.refuse, e); this.cnt("trost_abgelehnt"); return; }
          if (x.mournUntil > s.T) x.mournUntil = s.T + (x.mournUntil - s.T) * 0.5;
          if (x.life) x.life.bitter = Math.max(0, (x.life.bitter ?? 0) - 0.15);
          x.mood = Math.min(1, x.mood + 0.25); x.needs.faith = clamp(x.needs.faith - 0.15);
          s.life.addJoy(x, 0.03); s.setEmotion(x, "calm", 0.6);
          this.light(x, 0.15); this.rumour(this.holy, x, 0.2); this.addRel(x, e, 0.08);
          this.say(e, this.r.pick(T.troesten.says), x);
          s.remember(x, T.troesten.memory(e.info.name));
          this.story(`engel_trost:${x.info.id}`, 12, "misc", T.troesten.story(e.info.name, x.info.name, x.info.sex, x.mournFor ? s.firstById(x.mournFor) : undefined), [e.info.id, x.info.id]);
          this.deed("r", T.troesten.deed(x.info.name));
          this.cnt("troestungen");
        });
    });
  }
  private gewissen(e: Agent) {
    const s = this.s, dr = s.drama;
    const secret = this.r.chance(0.8) ? dr.secrets.filter((sc) => s.agents.get(sc.thief)?.alive && s.agents.get(sc.victim)?.alive && this.cooled("engel", s.agents.get(sc.thief)!, 6))[0] : undefined;
    const x = secret ? s.agents.get(secret.thief)! : this.pickTarget("engel", this.numb(), (p) => p.numbness + Math.max(0, -(this.drift[p.info.id] ?? 0)) * 3);
    if (!x) return this.beten(e);
    this.touch("engel", x);
    this.visit(e, x, T.gewissen.walk(this.first(x)), T.gewissen.do(this.first(x)), this.r.range(30, 60), () => {
      this.say(e, this.r.pick(T.gewissen.says), x);
      if (secret) {
        const v = s.agents.get(secret.victim);
        if (!v?.alive) return;
        const need = clamp(1 - x.coins / 40) * 0.5;
        this.ask(x, e, T.gewissen.lageSecret(x.info.name, e.info.name, !!secret.food, secret.amount, v.info.name, x.info.sex),
          T.gewissen.instrSecret(x.info.name, v.info.name, x.info.sex), T.gewissen.yesSecret, T.gewissen.noSecret, clamp(this.listenP(x, e) * 0.7), (yes) => {
            if (!yes) {
              x.needs.faith = clamp(x.needs.faith + 0.25); this.conscience(x, 0.02); this.light(x, 0.05);
              this.cnt("gestaendnis_verweigert"); this.deed("r", T.gewissen.refuseDeed(x.info.name));
              s.remember(x, T.gewissen.refuseMemory);
              return;
            }
            const i = dr.secrets.indexOf(secret);
            if (i >= 0) dr.secrets.splice(i, 1);
            if (!secret.food) { const back = Math.min(x.coins, secret.amount); x.coins -= back; v.coins += back; }
            dr.addRep(x, -0.04);
            x.needs.faith = 0.05; x.numbness = Math.max(0, x.numbness - 0.15);
            this.addRel(v, x, 0.08); this.addRel(x, e, 0.1);
            s.setEmotion(x, "shame", 0.4); s.setEmotion(v, "calm", 0.4);
            this.conscience(x, 0.04); this.light(x, 0.25); this.rumour(this.holy, x, 0.2);
            this.story(`engel_gestaendnis:${x.info.id}`, 10, "misc", T.gewissen.confessStory(x.info.name, v.info.name, !!secret.food, secret.amount, x.info.sex), [x.info.id, v.info.id, e.info.id]);
            s.remember(x, T.gewissen.confessMemory(v.info.name));
            s.remember(v, T.gewissen.confessMemoryV(x.info.name, x.info.sex));
            this.deed("r", T.gewissen.confessDeed(x.info.name, v.info.name));
            this.cnt("gestaendnisse");
            this.note(`Confession ${x.info.name} → ${v.info.name}`);
          }, need);
        return;
      }
      this.ask(x, e, T.gewissen.lagePlain(e.info.name, x.info.name, x.info.sex),
        T.gewissen.instrPlain(x.info.name), T.gewissen.yesPlain, T.gewissen.noPlain, this.listenP(x, e), (yes) => {
          if (!yes) { this.addRel(x, e, -0.02); this.cnt("gewissen_abgewiesen"); return; }
          x.numbness = Math.max(0, x.numbness - 0.1); this.conscience(x, 0.03);
          x.needs.faith = clamp(x.needs.faith + 0.12); this.light(x, 0.15); this.addRel(x, e, 0.04);
          s.remember(x, T.gewissen.plainMemory(e.info.name));
          this.story(`engel_gewissen:${x.info.id}`, 20, "misc", T.gewissen.plainStory(x.info.name), [x.info.id], 3);
          this.deed("r", T.gewissen.plainDeed(x.info.name));
          this.cnt("gewissen_geweckt");
        });
    });
  }
  private versoehnen(e: Agent) {
    const s = this.s, dr = s.drama;
    const pairs = this.feudPairs(1).filter((p) => this.cooled("engel", p.a, 8) && this.cooled("engel", p.b, 8));
    if (!pairs.length) return this.beten(e);
    const p = this.r.weighted(pairs, (q) => q.st);
    const [hard, soft] = p.a.info.temperament.stubbornness >= p.b.info.temperament.stubbornness ? [p.a, p.b] : [p.b, p.a];
    this.touch("engel", hard); this.touch("engel", soft);
    this.visit(e, hard, T.versoehnen.walk(this.first(hard)), T.versoehnen.do(this.first(hard)), this.r.range(40, 70), () => {
      const key = s.pair(p.a, p.b), f = dr.feuds[key];
      if (!f) return;
      const t = hard.info.temperament;
      const ruleP = sig(2.2 * (hard.info.conscience + 0.4 * t.sociability - t.stubbornness - f.g + 0.55 + 0.2 * this.kraft + (this.holy[hard.info.id] ?? 0) * 0.5));
      this.say(e, this.r.pick(T.versoehnen.says(this.first(soft))), hard);
      this.ask(hard, e, T.versoehnen.lage(hard.info.name, soft.info.name, f.st >= 2, f.why ?? "", e.info.name, hard.info.sex),
        T.versoehnen.instr(hard.info.name, soft.info.name), T.versoehnen.yes, T.versoehnen.no, ruleP, (yes) => {
          if (!dr.feuds[key] || !p.a.alive || !p.b.alive) return;
          if (!yes) {
            f.g = Math.max(0, f.g - 0.05);
            this.cnt("versoehnung_abgelehnt");
            this.story(`engel_unversoehnlich:${key}`, 30, "conflict", T.versoehnen.refuseStory(hard.info.name, soft.info.name), [e.info.id, hard.info.id, soft.info.id], 2);
            return;
          }
          const wasFeud = f.st >= 2;
          dr["reconcile"](p.a, p.b, "friend", e);
          if (!wasFeud) { this.story(`engel_vers:${key}`, 20, "misc", T.versoehnen.storyDone(hard.info.name, soft.info.name), [hard.info.id, soft.info.id, e.info.id]); }
          for (const x of [p.a, p.b]) { this.light(x, 0.2); this.conscience(x, 0.02); this.rumour(this.holy, x, 0.15); }
          this.deed("r", T.versoehnen.deed(hard.info.name, soft.info.name));
          this.cnt("versoehnungen");
          this.note(`Reconciliation ${hard.info.name} + ${soft.info.name} (stage ${f.st})`);
        });
    });
  }
  private gegenlicht(e: Agent) {
    const x = this.pickTarget("engel", this.shadowed(), (p) => this.inf[p.info.id]?.[1] ?? 0);
    if (!x) return this.beten(e);
    this.touch("engel", x);
    const d = this.fig("daemon");
    this.visit(e, x, T.gegenlicht.walk(this.first(x)), T.gegenlicht.do(this.first(x)), this.r.range(30, 60), () => {
      this.say(e, this.r.pick(T.gegenlicht.says), x);
      this.ask(x, e, T.gegenlicht.lage(e.info.name, x.info.name, d?.info.name),
        T.gegenlicht.instr(x.info.name), T.gegenlicht.yes, T.gegenlicht.no, this.listenP(x, e), (yes) => {
          if (!yes) { this.cnt("gegenlicht_nein"); return; }
          const v = this.I(x); v[1] *= 0.6; this.light(x, 0.15); this.conscience(x, 0.025);
          if (d) this.addRel(x, d, -0.05);
          if (x.life) x.life.envy = Math.max(0, (x.life.envy ?? 0) - 0.15);
          this.deed("r", T.gegenlicht.deed(x.info.name));
          this.cnt("gegenlicht");
        });
    });
  }
  private helfen(e: Agent) {
    const s = this.s;
    const x = this.pickTarget("engel", this.hungry(), (p) => p.needs.hunger, 4);
    if (!x) return this.beten(e);
    this.touch("engel", x);
    const hb = s.bById.get(x.info.homeId);
    const { outside } = s.taskHelpers(e);
    s.assign(e, outside(hb ? s.neighbourTiles(hb.door, 1) : s.tiles.plaza, "idle", 15, T.helfen.walk(hb?.name), T.helfen.do, { kind: "seelen", carryWalk: "bread", onDone: () => {
      for (const y of s.living()) if (y.info.homeId === x.info.homeId) y.needs.hunger = Math.max(0, y.needs.hunger - 0.35);
      this.rumour(this.holy, x, 0.12); this.light(x, 0.08);
      this.story(`engel_brot:${x.info.homeId}`, 20, "misc", T.helfen.story(hb?.name, x.info.name), [x.info.id], 0);
      this.cnt("brot");
    } }));
  }
  private beten(e: Agent) {
    const s = this.s, church = s.buildings.find((b) => b.kind === "church");
    if (!church) return;
    const { inside } = s.taskHelpers(e);
    s.assign(e, inside(church, "praying", this.r.range(60, 100), T.beten.walk, T.beten.do, { kind: "seelen", onDone: () => { this.kraft = clamp(this.kraft + 0.06 * (1 - this.darkness())); this.cnt("gebete"); } }));
  }

  // ================================================================== Bartimäus
  private tempt(d: Agent, x: Agent, lage: string, instr: string, yes: string, no: string, need: number, onFall: () => void, onResist?: () => void, boost = 0) {
    this.touch("daemon", x);
    if (this.pious(x)) {
      this.rumour(this.dread, x, 0.15); this.addRel(x, d, -0.08);
      this.say(x, this.r.pick(T.tempt.pious), d);
      this.cnt("widerstanden"); this.cnt("fromm_widerstanden");
      this.deed("r", T.tempt.deed(x.info.name));
      onResist?.();
      return;
    }
    this.ask(x, d, lage, instr, yes, no, clamp(this.resistP(x, d) - boost, 0.05, 0.98), (resist) => {
      if (resist) {
        this.cnt("widerstanden"); this.light(x, 0.04); this.conscience(x, 0.005);
        if (this.r.chance(0.25)) this.rumour(this.dread, x, 0.08);
        onResist?.();
        return;
      }
      this.cnt("erlegen");
      this.shadow(x, 0.15); this.conscience(x, -0.035); x.numbness = clamp(x.numbness + 0.03);
      onFall();
    }, need);
  }
  private neid(d: Agent) {
    const s = this.s;
    const x = this.pickTarget("daemon", this.poorWithRich(), (p) => 1 + (1 - p.info.conscience));
    if (!x) return this.tratsch(d);
    const rich = s.living().filter((y) => y !== x && !this.isFig(y) && s.age(y) >= 18 && y.coins > x.coins * 3 + 20 && y.info.homeId !== x.info.homeId)
      .sort((p, q) => (Math.hypot(p.x - x.x, p.y - x.y) - p.coins * 0.05) - (Math.hypot(q.x - x.x, q.y - x.y) - q.coins * 0.05))[0];
    if (!rich) return this.tratsch(d);
    this.visit(d, x, T.neid.walk(this.first(x)), T.neid.do(this.first(x)), this.r.range(25, 45), () => {
      this.say(d, this.r.pick(T.neid.says(this.first(rich))), x);
      this.tempt(d, x, T.neid.lage(d.info.name, x.info.name, Math.round(x.coins), rich.info.name, Math.round(rich.coins)),
        T.neid.instr(x.info.name, rich.info.name), T.neid.yes, T.neid.no, 0.2, () => {
          const l = s.life.ensure(x); l.envy = clamp((l.envy ?? 0) + 0.25); l.envyOf = rich.info.id;
          this.addRel(x, rich, -0.12);
          if (this.r.chance(0.35)) s.drama.onDispute(x, rich, 0.35, T.neid.why);
          s.remember(x, T.neid.memory(rich.info.name));
          this.story(`daemon_neid:${x.info.id}`, 14, "conflict", T.neid.story(d.info.name, x.info.name, rich.info.name), [x.info.id, rich.info.id, d.info.id], 0);
          this.deed("b", T.neid.deed(x.info.name, rich.info.name));
          this.cnt("neid");
        });
    });
  }
  private diebstahl(d: Agent) {
    const s = this.s;
    const x = this.pickTarget("daemon", this.thiefCands(), (p) => (1.2 - p.info.conscience) * (1 + p.numbness), 15);
    if (!x) return this.neid(d);
    this.counters["lastTheftIdea"] = this.day();
    this.visit(d, x, T.diebstahl.walk(this.first(x)), T.diebstahl.do(this.first(x)), this.r.range(20, 40), () => {
      this.say(d, this.r.pick(T.diebstahl.says), x);
      const need = clamp(1 - x.coins / 40) * 0.8 + x.needs.hunger * 0.5;
      this.tempt(d, x, T.diebstahl.lage(x.info.name, Math.round(x.coins), d.info.name),
        T.diebstahl.instr(x.info.name), T.diebstahl.yes, T.diebstahl.no, need, () => {
          // the theft itself is decided again tonight by drama.ts (its own conscience check)
          const at = this.day() * DAY + this.r.range(21, 23) * 60;
          s.drama["timer"]({ at: at > s.T ? at : at + DAY, kind: "theft", a: x.info.id, n: 1 });
          this.rumour(this.dread, x, 0.1);
          this.story(`daemon_dieb:${x.info.id}`, 20, "conflict", T.diebstahl.story(d.info.name, x.info.name), [d.info.id, x.info.id], 0);
          this.deed("b", T.diebstahl.deed(x.info.name));
          this.cnt("diebstahl_angestiftet");
          this.note(`Theft instigated: ${x.info.name}`);
        });
    });
  }
  private betrug(d: Agent) {
    const s = this.s;
    const x = this.pickTarget("daemon", this.cheatCands(), (p) => 1.2 - p.info.conscience, 45);
    if (!x) return this.neid(d);
    this.counters["lastCheatIdea"] = this.day();
    this.visit(d, x, T.betrug.walk(this.first(x)), T.betrug.do(this.first(x)), this.r.range(25, 45), () => {
      this.say(d, T.betrug.say, x);
      this.tempt(d, x, T.betrug.lage(d.info.name, x.info.name, T.betrug.jobs[x.info.job] ?? T.betrug.jobs.other!),
        T.betrug.instr(x.info.name), T.betrug.yes, T.betrug.no, 0.25, () => {
          this.cheats.push({ id: x.info.id, until: this.day() + this.r.int(5, 9) });
          this.deed("b", T.betrug.deed(x.info.name));
          this.cnt("betrug_begonnen");
          this.note(`Cheating: ${x.info.name}`);
        }, undefined, 0.1);
    });
  }
  private dailyCheats() {
    const s = this.s, r = this.r;
    for (const c of [...this.cheats]) {
      const x = s.agents.get(c.id);
      if (!x?.alive || this.day() > c.until) { this.cheats.splice(this.cheats.indexOf(c), 1); continue; }
      const victims = r.shuffle(this.adults(16).filter((y) => y !== x && y.coins > 5)).slice(0, 3);
      let gain = 0;
      for (const v of victims) { const g = r.int(1, 2); v.coins -= g; gain += g; }
      x.coins += gain; this.cnt("betrug_taler", gain);
      if (r.chance(0.22) && victims.length) {
        const v = victims[0]!;
        this.cheats.splice(this.cheats.indexOf(c), 1);
        x.coins -= Math.min(x.coins, gain * 2); v.coins += gain;
        s.drama.addRep(x, -0.15);
        s.drama.onDispute(v, x, 1.0, T.betrug.caughtWhy);
        s.setEmotion(x, "shame", 0.7); s.setEmotion(v, "anger", 0.7);
        s.remember(x, T.betrug.caughtMemory);
        this.rumour(this.dread, x, 0.3); this.rumour(this.dread, v, 0.15);
        this.story(`daemon_betrug:${x.info.id}`, 20, "conflict", T.betrug.caughtStory(x.info.name, v.info.name), [x.info.id, v.info.id], 8);
        this.cnt("betrug_aufgeflogen");
      }
    }
  }
  private stolz(d: Agent) {
    const s = this.s;
    const x = this.pickTarget("daemon", this.richProud(), (p) => p.coins / 100 + p.info.temperament.stubbornness, 12);
    if (!x) return this.tratsch(d);
    this.visit(d, x, T.stolz.walk(this.first(x)), T.stolz.do(this.first(x)), this.r.range(25, 45), () => {
      this.say(d, this.r.pick(T.stolz.says(x.info.sex)), x);
      this.tempt(d, x, T.stolz.lage(d.info.name, x.info.name, Math.round(x.coins)),
        T.stolz.instr(x.info.name), T.stolz.yes, T.stolz.no, 0, () => {
          x.beliefs.Teilen = clamp((x.beliefs.Teilen ?? 0) - 0.06, -1, 1);
          const poor = this.adults(16).filter((y) => y !== x && y.coins < 10).slice(0, 4);
          for (const y of poor) { this.addRel(x, y, -0.05); this.addRel(y, x, -0.03); }
          s.remember(x, T.stolz.memory);
          this.story(`daemon_stolz:${x.info.id}`, 25, "misc", T.stolz.story(x.info.name, x.info.sex), [x.info.id], 3);
          this.deed("b", T.stolz.deed(x.info.name));
          this.cnt("stolz");
        });
    });
  }
  private eifersucht(d: Agent) {
    const s = this.s;
    const x = this.pickTarget("daemon", this.jealousCands(), (p) => 0.5 + p.info.temperament.anxiety + p.info.temperament.stubbornness, 20);
    const sp = x?.spouse ? s.agents.get(x.spouse) : undefined;
    if (!x || !sp?.alive) return this.tratsch(d);
    const rival = s.living().filter((z) => z !== x && z !== sp && !this.isFig(z) && z.info.sex !== sp.info.sex && s.age(z) >= 18 && Math.abs(s.age(z) - s.age(sp)) < 15 && (sp.rel[z.info.id] ?? 0) > 0)
      .sort((p, q) => (sp.rel[q.info.id] ?? 0) - (sp.rel[p.info.id] ?? 0))[0];
    if (!rival) return this.tratsch(d);
    this.counters["lastJealousIdea"] = this.day();
    this.visit(d, x, T.eifersucht.walk(this.first(x)), T.eifersucht.do(this.first(x)), this.r.range(20, 35), () => {
      this.say(d, T.eifersucht.say(this.first(sp), this.first(rival)), x);
      this.tempt(d, x, T.eifersucht.lage(d.info.name, x.info.name, sp.info.name, rival.info.name),
        T.eifersucht.instr(x.info.name, sp.info.name), T.eifersucht.yes, T.eifersucht.no, 0.1, () => {
          s.setEmotion(x, "anger", 0.6);
          this.addRel(x, rival, -0.2); this.addRel(x, sp, -0.06);
          s.drama.onDispute(x, rival, 0.6, T.eifersucht.why);
          s.remember(x, T.eifersucht.memory(sp.info.name, rival.info.name));
          this.story(`daemon_eifersucht:${x.info.id}`, 25, "conflict", T.eifersucht.story(x.info.name, rival.info.name, rival.info.sex, sp.info.name), [x.info.id, rival.info.id, sp.info.id], 6);
          this.rumour(this.dread, rival, 0.15); this.rumour(this.dread, sp, 0.1);
          this.deed("b", T.eifersucht.deed(x.info.name, rival.info.name));
          this.cnt("eifersucht");
        }, () => { this.say(x, T.eifersucht.resist(this.first(sp)), d); });
    });
  }
  private tratsch(d: Agent) {
    const s = this.s, dr = s.drama;
    const x = this.pickTarget("daemon", this.adults(16).filter((y) => y.info.temperament.sociability > 0.4), (p) => p.info.temperament.sociability + (1 - p.info.conscience));
    if (!x) return;
    const victim = this.adults(20).filter((y) => y !== x && y.info.homeId !== x.info.homeId).sort((p, q) => dr.repOf(q) - dr.repOf(p))[this.r.int(0, 4)];
    if (!victim) return;
    this.visit(d, x, T.tratsch.walk(this.first(x)), T.tratsch.do(this.first(x)), this.r.range(20, 35), () => {
      this.say(d, T.tratsch.say(this.first(victim)), x);
      this.tempt(d, x, T.tratsch.lage(d.info.name, victim.info.name),
        T.tratsch.instr(x.info.name, victim.info.name), T.tratsch.yes, T.tratsch.no, 0, () => {
          this.addRel(x, victim, -0.1); dr.addRep(victim, -0.03);
          for (const f of s.friendsOf(x, 2)) if (!this.isFig(f) && f !== victim) { this.addRel(f, victim, -0.05); this.shadow(f, 0.03); }
          this.story(`daemon_tratsch:${victim.info.id}`, 20, "misc", T.tratsch.story(victim.info.name, x.info.name), [victim.info.id, x.info.id], 4);
          this.deed("b", T.tratsch.deed(victim.info.name));
          this.cnt("tratsch");
        });
    });
  }
  private fehde(d: Agent) {
    const s = this.s;
    const pairs = this.feudPairs(1, true).filter((p) => this.cooled("daemon", p.a, 10));
    if (!pairs.length) return this.tratsch(d);
    this.counters["lastFeudIdea"] = this.day();
    const p = this.r.pick(pairs);
    const x = p.a.info.temperament.stubbornness >= p.b.info.temperament.stubbornness ? p.a : p.b, y = x === p.a ? p.b : p.a;
    this.visit(d, x, T.fehde.walk(this.first(x)), T.fehde.do(this.first(x)), this.r.range(20, 40), () => {
      this.say(d, T.fehde.say(this.first(y)), x);
      this.tempt(d, x, T.fehde.lage(x.info.name, y.info.name, p.why ?? "", d.info.name),
        T.fehde.instr(x.info.name, y.info.name), T.fehde.yes, T.fehde.no, 0.15, () => {
          s.drama.onDispute(x, y, 0.6, p.why ?? T.fehde.why);
          s.setEmotion(x, "anger", 0.5);
          this.story(`daemon_fehde:${s.pair(x, y)}`, 20, "conflict", T.fehde.story(x.info.name, y.info.name), [x.info.id, y.info.id], 0);
          this.deed("b", T.fehde.deed(x.info.name, y.info.name));
          this.cnt("fehde_geschuert");
        });
    });
  }
  private gluecksbringer(d: Agent) {
    const s = this.s;
    const buyers = this.charmBuyers().filter((x) => this.cooled("daemon", x, 6));
    if (!buyers.length) return this.tratsch(d);
    const { outside } = s.taskHelpers(d);
    s.assign(d, outside(s.tiles.plaza, "trading", this.r.range(50, 90), T.gluecks.walk, T.gluecks.do, { kind: "seelen", onDone: (dd) => {
      this.registerCharm();
      const sold: Agent[] = [];
      for (const x of this.r.shuffle(buyers).slice(0, 3)) {
        if (!x.alive || !this.r.chance(0.6)) continue;
        this.touch("daemon", x);
        const price = this.r.int(2, 4);
        x.coins -= price; dd.coins += price;
        x.ideas[CHARM.id] = { conf: 0.55, tests: 0, successes: 0, heard: 1, from: dd.info.id, since: s.T };
        x.needs.faith = clamp(x.needs.faith - 0.08);
        this.shadow(x, 0.05); this.addRel(x, dd, 0.04);
        sold.push(x);
      }
      if (!sold.length) return;
      this.cnt("glueckstaler", sold.length);
      this.story("daemon_glueck", 15, "misc", T.gluecks.story(dd.info.name, sold.map((x) => x.info.name)), [dd.info.id, ...sold.map((x) => x.info.id)]);
      this.deed("b", T.gluecks.deed(sold.map((x) => x.info.name)));
    } }));
  }
  /** an evening of tales in the inn: good mood, a little shadow, a little greed */
  private tavernTales(d: Agent, tavId: string, big = false) {
    const s = this.s;
    const guests = s.living().filter((x) => x.inside === tavId && x !== d && !this.isFig(x) && s.age(x) >= 14);
    for (const x of guests) {
      s.life.addJoy(x, 0.02); this.addRel(x, d, 0.025);
      if (this.pious(x)) { this.rumour(this.dread, x, 0.05); continue; }
      this.shadow(x, big ? 0.04 : 0.02);
      x.beliefs.Teilen = clamp((x.beliefs.Teilen ?? 0) - 0.005, -1, 1);
    }
    if (guests.length >= 3) {
      const tale = this.r.pick(T.tales);
      this.story("daemon_gasthaus", 14, "misc", T.talesStory(d.info.name, tale), [d.info.id], 6);
      this.cnt("gasthaus_abende");
    }
  }
  /** market: a little trade (coins circulate) */
  private market(d: Agent) {
    const s = this.s, r = this.r;
    const near = s.living().filter((x) => x !== d && !this.isFig(x) && s.age(x) >= 16 && this.dist(x, d) < 10 && x.coins > 8 && (this.dread[x.info.id] ?? 0) < 0.5);
    let n = 0;
    for (const x of near.slice(0, 3)) if (r.chance(0.3)) { const p = r.int(1, 3); x.coins -= p; d.coins += p; s.life.addJoy(x, 0.01); n++; }
    // he spends freely too: a round in the inn, gifts for the children
    if (d.coins > 120) { const give = d.coins - 90; d.coins = 90; s.treasury += Math.round(give * 0.3); for (const x of r.shuffle(this.adults(16)).slice(0, 4)) x.coins += Math.round(give * 0.7 / 4); }
    if (n) this.cnt("verkaeufe", n);
  }

  // ================================================================== rumours, the priest
  private dailyRumours(_d: number, e?: Agent, b?: Agent) {
    const s = this.s, r = this.r;
    const ad = this.adults(16);
    const holyN = ad.filter((x) => (this.holy[x.info.id] ?? 0) > 0.5).length;
    const dreadN = ad.filter((x) => (this.dread[x.info.id] ?? 0) > 0.5).length;
    if (e && holyN >= 6) {
      if (this.story("geruecht_heilig", 45, "misc", T.holyRumour(e.info.name, holyN), [e.info.id], 0)) this.cnt("geruecht_heilig");
      for (const x of ad) if ((this.holy[x.info.id] ?? 0) > 0.5) this.addRel(x, e, 0.01);
    }
    if (b && dreadN >= 6) {
      if (this.story("geruecht_unglueck", 40, "conflict", T.dreadRumour(b.info.name, dreadN), [b.info.id], 0)) this.cnt("geruecht_unglueck");
      for (const x of ad) if ((this.dread[x.info.id] ?? 0) > 0.5) this.addRel(x, b, -0.01);
    }
    // the priest notices: he senses something about the peddler and something about the pilgrim
    const pr = s.drama.priest();
    if (!pr) return;
    if (b) this.rumour(this.dread, pr, 0.015 + (b.inside === undefined && this.dist(pr, b) < 10 ? 0.02 : 0));
    if (e) this.rumour(this.holy, pr, 0.01);
    if (b && s.isSunday() && (this.dread[pr.info.id] ?? 0) > 0.5 && r.chance(0.4)) {
      let n = 0;
      for (const x of ad) if ((x.beliefs.Glaube ?? 0) > 0.2 && r.chance(0.5)) { this.rumour(this.dread, x, 0.06); this.shadow(x, -0.05); n++; }
      if (this.story("predigt_haendler", 28, "conflict", T.sermon(pr.info.name, n), [pr.info.id, b.info.id])) this.cnt("predigten");
    }
    if (e && (this.holy[pr.info.id] ?? 0) > 0.5 && !this.counters["pfarrer_pilger"]) {
      this.counters["pfarrer_pilger"] = 1;
      this.addRel(pr, e, 0.15);
      this.story("pfarrer_pilger", 200, "misc", T.priestInvite(pr.info.name, e.info.name), [pr.info.id, e.info.id]);
    }
  }

  // ================================================================== the secret meeting at the well
  private meetStart() {
    const s = this.s, e = this.fig("engel"), d = this.fig("daemon");
    if (!e || !d) return;
    const well = s.buildings.find((b) => b.kind === "well");
    const tiles = well ? s.neighbourTiles(well.door, 1) : s.tiles.plaza;
    const lines = this.meetLines = this.meetTemplate(e, d);
    for (const [x, other] of [[e, d], [d, e]] as [Agent, Agent][]) {
      if (x.convId !== undefined) s.endConv(x.convId);
      const { outside } = s.taskHelpers(x);
      s.assign(x, outside(tiles, "talking", 55, T.meetWalk, T.meetDo(other.info.name), { kind: "seelen_treffen", noTalk: true, onDone: x === e ? () => this.meetEnd() : undefined }));
    }
    this.cnt("treffen");
    this.note("Meeting at the well");
    // the language model may write the exchange (at most every 10 days, not at high speed)
    const ai = s.ai;
    if (ai?.llm && ai.llm.available && s.speed <= 60 && this.day() - this.lastMeetLLM >= 10) {
      this.lastMeetLLM = this.day();
      const v = this.compute();
      const deedsR = this.deeds.filter((x) => x.side === "r").slice(-3).map((x) => x.text).join("; ") || T.nothingSpecial;
      const deedsB = this.deeds.filter((x) => x.side === "b").slice(-3).map((x) => x.text).join("; ") || T.nothingSpecial;
      const sys = T.meetSys;
      const user = T.meetUser(v.balance, v.balance >= 0 ? "light" : "shadow", this.kraft < 0.3 ? "exhausted" : this.kraft < 0.6 ? "tired" : "good", deedsR, deedsB);
      void ai.llm.chat(sys, user, 260, 20000, 0.85).then((txt) => {
        const ls = txt.split("\n").map((l) => l.trim()).filter((l) => /^[RB]\s*:/.test(l)).map((l) => l.replace(/^R\s*:\s*/, "R: ").replace(/^B\s*:\s*/, "B: ").slice(0, 140));
        if (ls.length >= 2 && this.meetLines === lines) { this.meetLines = ls.slice(0, 4); this.cnt("treffen_ki"); }
      }).catch(() => { /* template stays */ });
    }
    const first = lines[0]?.slice(3);
    if (first) this.say(e, first, d, 9000);
  }
  private meetTemplate(e: Agent, d: Agent): string[] {
    const r = this.r, v = this.compute();
    const dr = this.deeds.filter((x) => x.side === "r" && this.day() - x.d < 12).slice(-3);
    const db = this.deeds.filter((x) => x.side === "b" && this.day() - x.d < 12).slice(-3);
    const lr = dr.length ? r.pick(dr).text : undefined, lb = db.length ? r.pick(db).text : undefined;
    const M = T.meet;
    const R1 = lr ? M.r1(lr, r.pick(M.r1Tail)) : r.pick(M.r1Idle);
    const B1 = lb ? M.b1(lb, r.pick(M.b1Tail)) : r.pick(M.b1Idle);
    const R2 = v.balance >= 0.03 ? r.pick(M.r2Pos) : v.balance <= -0.03 ? r.pick(M.r2Neg(this.kraft)) : M.r2Even;
    const B2 = v.balance >= 0.03 ? r.pick(M.b2Pos) : v.balance <= -0.03 ? r.pick(M.b2Neg) : r.pick(M.b2Even);
    void e; void d;
    return [R1, B1, R2, B2];
  }
  private meetEnd() {
    const s = this.s, e = this.fig("engel"), d = this.fig("daemon");
    const lines = this.meetLines ?? [];
    this.meetLines = undefined;
    if (!e || !d || !lines.length) return;
    const txt = lines.map((l) => T.meetEnd.line(l.startsWith("R:") ? e.info.name : d.info.name, l.slice(3).trim())).join(T.meetEnd.sep);
    this.lastMeeting = T.meetEnd.last(this.s.time().day, txt);
    this.story("seelen_treffen", 4, "misc", T.meetEnd.story(txt), [e.info.id, d.info.id], 0);
    if (lines[3]) this.say(d, lines[3].slice(3), e, 9000);
    // rarely somebody sees them – the night watchman or a sleepless soul
    const watcher = s.living().find((x) => !this.isFig(x) && x.task?.kind !== "sleep" && !x.inside && this.dist(x, e) < 12);
    if (watcher && this.r.chance(0.5)) {
      this.rumour(this.holy, watcher, 0.1); this.rumour(this.dread, watcher, 0.15);
      s.remember(watcher, T.meetEnd.watchMemory);
      this.story(`treffen_gesehen:${watcher.info.id}`, 30, "misc", T.meetEnd.watchStory(watcher.info.name), [watcher.info.id], 3);
      this.cnt("treffen_gesehen");
    }
  }

  // ================================================================== god mode, views
  /** "seelen_raffael" / "seelen_bartimaeus": make the figure act now */
  god(ev: GodEvent): boolean {
    if (!SEELEN_GODS.includes(ev)) return false;
    const k: SeelenKind = ev === "seelen_raffael" ? "engel" : "daemon";
    const a = this.fig(k), st = this.st(k);
    if (!a || !st) { this.s.addChron("misc", T.absentGod(k === "engel"), [], 0); return true; }
    st.ideaAt = this.s.T; st.nextIdea = this.day() + this.r.int(1, 3);
    if (a.task?.kind === "sleep") a.task = undefined;
    this.cnt("gott_" + k);
    return true;
  }

  personaParts(a: Agent): string[] {
    if (this.isFig(a)) return [];
    const out: string[] = [];
    if ((this.holy[a.info.id] ?? 0) > 0.5) out.push(T.persona.holy);
    if ((this.dread[a.info.id] ?? 0) > 0.5) out.push(T.persona.dread);
    if (a.ideas[CHARM.id]) out.push(T.persona.charm);
    return out;
  }

  detail(a: Agent): Pick<AgentDetail, "seele"> {
    const k = this.kindOf(a);
    if (k === "engel") return { seele: { light: 1, shadow: 0, notes: [T.detail.kraft(Math.round(this.kraft * 100), this.kraft < 0.3), T.detail.angelCounts(this.counters["heilungen"] ?? 0, this.counters["versoehnungen"] ?? 0, this.counters["gestaendnisse"] ?? 0)] } };
    if (k === "daemon") return { seele: { light: 0, shadow: 1, notes: [T.detail.demonCounts(this.counters["erlegen"] ?? 0, this.counters["widerstanden"] ?? 0), T.detail.sold(this.counters["glueckstaler"] ?? 0)] } };
    const v = this.inf[a.info.id];
    const notes: string[] = [];
    if ((this.holy[a.info.id] ?? 0) > 0.5) notes.push(T.detail.holy);
    if ((this.dread[a.info.id] ?? 0) > 0.5) notes.push(T.detail.dread);
    if (a.ideas[CHARM.id]) notes.push(T.detail.charm);
    if (this.blessed[a.info.id]) notes.push(T.detail.blessed);
    if (this.cheats.some((c) => c.id === a.info.id)) notes.push(T.detail.cheats);
    const dr = this.drift[a.info.id] ?? 0;
    if (Math.abs(dr) > 0.02) notes.push(T.detail.conscience(dr > 0, `${dr > 0 ? "+" : ""}${dr.toFixed(2)}`));
    if (!v && !notes.length) return {};
    return { seele: { light: r2(v?.[0] ?? 0), shadow: r2(v?.[1] ?? 0), notes } };
  }

  private compute() {
    const souls = this.souls(12);
    let L = 0, S = 0, c = 0;
    const counts = { licht: 0, mitte: 0, schatten: 0 };
    for (const a of souls) {
      const v = this.inf[a.info.id] ?? [0, 0];
      L += v[0]; S += v[1]; c += a.info.conscience;
      const lean = v[0] - v[1];
      if (lean > 0.05) counts.licht++; else if (lean < -0.05) counts.schatten++; else counts.mitte++;
    }
    const n = Math.max(1, souls.length);
    return { balance: r2(clamp((L - S) / n * 2, -1, 1)), light: r2(L / n), shadow: r2(S / n), conscience: r2(c / n), counts };
  }

  view(): SeelenView | undefined {
    const s = this.s;
    const ste = this.st("engel"), std = this.st("daemon");
    if (!ste?.id && !std?.id) return undefined;
    const hour = Math.floor(s.T / 60);
    if (this.viewCache && this.viewAt === hour) return this.viewCache;
    this.viewAt = hour;
    const v = this.compute();
    const figInfo = (k: SeelenKind) => {
      const st = this.st(k);
      const a = st?.id ? s.agents.get(st.id) : undefined;
      if (!a) return undefined;
      const aw = this.away[k];
      const note = aw ? T.view.away(aw.why, Math.max(1, aw.until - this.day())) : undefined;
      return { id: a.info.id, name: a.info.name, here: a.alive, note };
    };
    const fr = figInfo("engel"), fb = figInfo("daemon");
    const per: [string, string, number, number][] = [];
    for (const a of this.souls(12)) { const x = this.inf[a.info.id]; if (x && x[0] + x[1] >= 0.02) per.push([a.info.id, a.info.name, r2(x[0]), r2(x[1])]); }
    per.sort((p, q) => (q[2] - q[3]) - (p[2] - p[3]));
    const ad = this.adults(16);
    const rumours: string[] = [];
    const holyN = ad.filter((x) => (this.holy[x.info.id] ?? 0) > 0.5).length, dreadN = ad.filter((x) => (this.dread[x.info.id] ?? 0) > 0.5).length;
    if (holyN) rumours.push(T.view.holy(holyN));
    if (dreadN) rumours.push(T.view.dread(dreadN));
    const charms = ad.filter((x) => x.ideas[CHARM.id]).length;
    if (charms) rumours.push(T.view.charms(charms));
    const c = this.counters, D = T.view.deeds;
    this.viewCache = {
      ...v, dark: r2(this.darkness()), hist: this.hist.slice(), per,
      raffael: fr ? { ...fr, kraft: r2(this.kraft) } : undefined, bartimaeus: fb,
      deeds: {
        [D.healings]: c["heilungen"] ?? 0, [D.comforts]: c["troestungen"] ?? 0, [D.reconciliations]: c["versoehnungen"] ?? 0, [D.confessions]: c["gestaendnisse"] ?? 0,
        [D.conscience]: (c["gewissen_geweckt"] ?? 0) + (c["gegenlicht"] ?? 0), [D.temptations]: (c["erlegen"] ?? 0) + (c["widerstanden"] ?? 0),
        [D.fell]: c["erlegen"] ?? 0, [D.resisted]: c["widerstanden"] ?? 0, [D.theft]: c["diebstahl_angestiftet"] ?? 0,
        [D.cheating]: c["betrug_begonnen"] ?? 0, [D.jealousy]: c["eifersucht"] ?? 0, [D.feuds]: c["fehde_geschuert"] ?? 0, [D.charms]: c["glueckstaler"] ?? 0,
        [D.meetings]: c["treffen"] ?? 0,
      },
      rumours, lastMeeting: this.lastMeeting,
    };
    return this.viewCache;
  }
}
