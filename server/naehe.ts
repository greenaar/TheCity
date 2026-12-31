// TheCity — "Nähe" / romance: courtship, dates, nights together, secret affairs and the gossip about them.
//
// Couples come in three kinds:
//  • married – mutual `spouse`. They share a home, so their nights are checked at home (21:00 … 01:00, every 30 minutes).
//  • dating  – two unmarried (or widowed) people from 16 on who court each other ("sweethearts").
//  • affair  – a married adult and somebody else (single or married). Rare, secret, risky.
// Dating and affairs happen by DAY and need a real meeting. Nobody falls in love by magic:
//  • a courtship or an affair starts from a conversation (Sim.endConv → `onTalk`) between two people who like each other;
//  • then the couple meets on DATES (`kind: "date"` tasks): both walk to a venue – a stroll at the river or the hills, a jug at
//    the inn, a visit at one home, or a hideaway far from the houses (affairs mostly use the last two) – and only when both
//    have arrived is the date "on". Dating pairs date in the daytime (10–19:30), affairs any time of the day (8–21);
//    nothing happens at night except between married couples, who are home together anyway.
//  • At a private venue with nobody else around, an adult couple may become intimate (never anybody under 18: the lower
//    dating age is 16, but 16–17 year olds only stroll, drink at the inn or visit; they must also stay within 3 years of
//    each other and never start a courtship with an adult).
// Texts are told plainly (no more "abstract, family-friendly"), but never graphically.
//
// What is written down:
//  • memories of the people involved (variants per venue, throttled so they do not flood the memory list) and what they
//    say when they meet (speech bubbles);
//  • chronicle (kind "love"): courtship begins, break-ups, a jilted sweetheart, "have become lovers"; for the observer only
//    (never told by anybody): quiet nights of married couples and the secret start of an affair;
//  • rumours: whoever is near (outdoors, in the inn, next door) may notice a date; the entry is known to that one person
//    only (`Sim.addChron(…, only)`) and then spreads through the conversations (Sim.pickTopic → hear). The betrayed spouse
//    is shielded from it, but may still hear it from a close friend or catch the couple in person – then there is a scene;
//  • persona line for the dialogue / decision models.
// Traces besides text: mood, bond, a soft "love" glow, a heart above the host house (violet for an affair) and, for married
// couples, a slightly higher chance of a child in the birth roll (birthMult).
//
// sim.ts calls `naehe.step()` (each step), `birthMult` in the birth roll, `marryMult` in the marriage roll, and `onTalk`,
// `onMarry`, `onDeath`, `onNews`, `mayTell`, `relKind`, `personaLine`, `save`, `load` (all marked [Transport] or [Romance]).
import { C } from "./text/chronist.ts";
import { MINUTES_PER_DAY, DAYS_PER_YEAR } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import { Rng, clamp } from "./rng.ts";
import { T, type Venue } from "./text/naehe.ts";

const CHECKS_PER_NIGHT = 8;        // 21:00 … 01:00 every 30 minutes
const MIN_GAP_DAYS = 2;            // between two nights of a married couple
const NIGHT_BASE_MARRIED = 0.5;    // chance per night for a young, happy, loving married couple (≈ 2–3 times a week once the factors are in)
const BABY_WISH_BOOST = 1.5;       // night chance factor for a couple who wants a child (active life goal "kind")
const REL_MIN = { married: 0.15, dating: 0.2, affair: 0.3 } as const; // mutual affinity needed for a night/date
const REL_INTIMATE = { dating: 0.35, affair: 0.4 } as const;           // … and for an intimate moment

const DATING_MIN_AGE = 16;         // courtship from 16 on
const INTIMATE_MIN_AGE = 18;       // intimacy only between adults
const DATING_PER_TALK = 0.25;      // chance that a conversation of two fitting singles who like each other starts a courtship
const DATING_CAP = 0.2;            // at most this share of the singles is courting at the same time
const AFFAIR_PER_TALK = 0.008;     // chance per conversation of a married person with someone they like (scaled by the marriage, conscience …)
const AFFAIR_CAP = 0.07;           // share of married adults that may be in an affair at the same time

const DATE_HOURS = { dating: [17, 21], affair: [8, 21] } as const; // courtships after work, affairs in the daytime (never at night)
const DATE_SLOT_P = { dating: 0.08, affair: 0.05 } as const;         // per 30 minutes inside the window, once the pause is over
const DATE_PAUSE_DAYS = { dating: [1, 2], affair: [0.4, 0.6] } as const;
const FADE_AFTER = 14 * MINUTES_PER_DAY; // without contact this long, the bond fades
const FADE_STEP = 0.02;                  // affinity lost per day while it fades
const JEALOUS_P = 0.35;                  // chance that a partner learns of a talk with a rival
const DATE_MINUTES_CAP = 180;            // dating time per person and day (work and life goals come first)
const PUBLIC_KINDS: string[] = ["church", "market", "school"]; // public meeting places for dates
const INTIMATE_P = { dating: 0.35, affair: 0.6 } as const;          // at a private venue, both adults, nobody else there
const CAUGHT_SUSPICION = 0.03;     // per affair date: the betrayed spouse becomes suspicious and finds out
const LOVE_STORIES_PER_DAY = 5;

type Kind = "married" | "dating" | "affair";
interface DateState { venue: Venue; expires: number; host?: string; spot?: { x: number; y: number }; dur: number; met: boolean; /** who has set out (or is there) and is not done yet */ joined: string[]; /** who has set out at all */ assigned: string[]; /** when the date was set */ set: number; /** a night of love: intimate for sure */ love?: boolean }
export interface Couple {
  a: string; b: string; kind: "dating" | "affair"; since: number;
  /** affair: who is married and cheats */ cheat?: string;
  /** earliest absolute minute of the next date */ nextDate?: number;
  /** dates so far / intimate moments so far */ dates?: number; intimate?: number;
  /** the date going on right now (not saved) */ date?: DateState;
  /** absolute minute of the last date, talk or night together */ lastContact?: number;
}
interface Rumour { kind: "secret" | "affair" | "dating"; ids: string[] }
export interface NaeheSave { v: 2; couples: Omit<Couple, "date">[]; rumours: Record<string, Rumour>; last: Record<string, number>; hist?: Record<string, number[]>; /** state of the romance dice */ rng?: number }

export class Naehe {
  private rng = new Rng(0);
  private rnd = () => this.rng.next();
  private lastSlot = -1;
  /** wife id → absolute night of the last moment of the married couple (spacing + birth roll) */
  private last = new Map<string, number>();
  /** wife id → the last few nights of the married couple (fertility in the birth roll) */
  private hist = new Map<string, number[]>();
  couples: Couple[] = [];
  private byAgent = new Map<string, Couple>();
  /** chronicle entry id → what it is about (who may tell whom) */
  private rumours = new Map<number, Rumour>();
  private dayDone = -1;
  private loveDay = -1; private loveCount = 0;
  private hideCache?: { day: number; tiles: { x: number; y: number }[] };
  stats = { moments: 0, nights: 0, couplesChecked: 0, datingStarted: 0, breakups: 0, affairsStarted: 0, dates: 0, datesStandUp: 0, intimate: 0, rumours: 0, exposed: 0, caught: 0, jilted: 0, kisses: 0, partnerTalks: 0, jealous: 0, faded: 0, publicDates: 0, met: 0, missed: 0 };
  private nightSeen = -1;
  private dateMinutes = new Map<string, { day: number; min: number }>();
  private loveNightAt?: number;
  /** recent dates per person (localized lines, newest first) for the freetime panel */
  private dateLog = new Map<string, string[]>();
  private quiet = false;

  constructor(private s: Sim) {}
  /** Sim.initFresh / load: only then the seed of the world is known (`at` = village minute) */
  reseed(at = 0) { this.rng = new Rng(this.s.seed * 31 + 7 + Math.floor(at)); }

  // ------------------------------------------------------------ helpers
  private age(a: Agent) { return ((a.deathAbs ?? this.s.T) - a.birthAbs) / (MINUTES_PER_DAY * DAYS_PER_YEAR); }
  private ag(id?: string) { const a = id ? this.s.agents.get(id) : undefined; return a?.alive ? a : undefined; }
  private first(a: Agent) { return this.s.first(a); }
  private pick<X>(xs: X[]): X { return xs[Math.min(xs.length - 1, Math.floor(this.rnd() * xs.length))]!; }
  private range(lo: number, hi: number) { return lo + this.rnd() * (hi - lo); }
  private spouseOf(a: Agent) { return this.ag(a.spouse); }
  private single(a: Agent) { return !this.spouseOf(a); }
  private excluded(a: Agent) {
    const j = a.info.job;
    if (j === "priest" || j === "child" || j === "pilgrim" || j === "peddler") return true;
    try { return !!this.s.figures.kindOf(a); } catch { return false; }
  }
  private bad(a: Agent) { return a.mournUntil > this.s.T; }
  private other(c: Couple, a: Agent) { return this.ag(c.a === a.info.id ? c.b : c.a); }
  private index() { this.byAgent.clear(); for (const c of this.couples) { this.byAgent.set(c.a, c); this.byAgent.set(c.b, c); } }
  private add(c: Couple) { c.lastContact = this.s.T; this.couples.push(c); this.byAgent.set(c.a, c); this.byAgent.set(c.b, c); }
  private drop(c: Couple) {
    const a = this.ag(c.a), b = this.ag(c.b);
    if (c.date) this.abortDate(c, a, b, false);
    this.couples = this.couples.filter((x) => x !== c); this.byAgent.delete(c.a); this.byAgent.delete(c.b);
  }
  private mem(a: Agent, text: string) { this.s.remember(a, text); }
  private touch(c: Couple) { c.lastContact = this.s.T; }
  private logDate(a: Agent, text: string) { const l = this.dateLog.get(a.info.id) ?? []; l.unshift(text); if (l.length > 4) l.pop(); this.dateLog.set(a.info.id, l); }
  /** the recent dates of a person, for the freetime panel */
  recentDates(a: Agent): string[] { return this.dateLog.get(a.info.id) ?? []; }
  private dateTimeLeft(a: Agent) { const d = this.s.dayAbs(), e = this.dateMinutes.get(a.info.id); return DATE_MINUTES_CAP - (e && e.day === d ? e.min : 0); }
  private spendDate(a: Agent, min: number) { const d = this.s.dayAbs(), e = this.dateMinutes.get(a.info.id); this.dateMinutes.set(a.info.id, { day: d, min: (e && e.day === d ? e.min : 0) + min }); }
  private publicBuildings() { return this.s.buildings.filter((k) => PUBLIC_KINDS.includes(k.kind)); }
  /** Sim.tryEncounters: partners find each other more easily */
  partnered(a: Agent, b: Agent) { const c = this.byAgent.get(a.info.id); return !!c && (c.a === b.info.id || c.b === b.info.id); }
  partnerOf(a: Agent) { const c = this.byAgent.get(a.info.id); return c ? this.other(c, a) : undefined; }
  /** the sweetheart of a courtship (not an affair) */
  datingPartnerOf(a: Agent) { const c = this.byAgent.get(a.info.id); return c?.kind === "dating" ? this.other(c, a) : undefined; }
  /** the character panel: the romance in one line (partner, date going on, plan) */
  romanceText(a: Agent): string | undefined {
    const c = this.byAgent.get(a.info.id), o = c && this.other(c, a);
    if (!c || !o) return undefined;
    const name = this.first(o);
    if (c.date && !c.date.met) return T.romGoing(name);
    if (c.date) return T.romTogether(name);
    if (c.kind === "dating" && c.nextDate !== undefined && c.nextDate > this.s.T) return T.romPlan(name);
    return c.kind === "dating" ? T.romDating(name) : T.romAffair(name);
  }
  /** Sim.endConv with somebody in a romance: a talk with the partner keeps the bond warm; a talk with a rival may reach the partner */
  private talkInRomance(c: Couple, a: Agent, b: Agent) {
    const s = this.s;
    if (c.a === b.info.id || c.b === b.info.id) {
      this.touch(c); this.stats.partnerTalks++;
      s.setRel(a, b, (a.rel[b.info.id] ?? 0) + 0.01); s.setRel(b, a, (b.rel[a.info.id] ?? 0) + 0.01);
      if (this.rnd() < 0.3) { this.mem(a, this.pick(T.memTalk(this.first(b)))); this.mem(b, this.pick(T.memTalk(this.first(a)))); }
      return;
    }
    const p = this.other(c, a);
    if (!p || s.mutual(a, b) < 0.3 || this.rnd() >= JEALOUS_P) return;
    this.stats.jealous++;
    p.mood = clamp(p.mood - 0.15, -1, 1);
    s.setRel(p, a, (p.rel[a.info.id] ?? 0) - 0.03);
    s.setEmotion(p, "anger", 0.4);
    this.mem(p, this.pick(T.memJealous(this.first(b))));
  }
  private bothAdults(a: Agent, b: Agent) { return this.age(a) >= INTIMATE_MIN_AGE && this.age(b) >= INTIMATE_MIN_AGE; }

  /** chronicle entry of kind "love" (rate-limited per day unless `force`); returns its id */
  private write(text: string, ids: string[], opts: { only?: string[]; force?: boolean; secret?: boolean } = {}): number | undefined {
    const s = this.s, d = s.dayAbs();
    if (d !== this.loveDay) { this.loveDay = d; this.loveCount = 0; }
    if (!opts.force && this.loveCount >= LOVE_STORIES_PER_DAY) return undefined;
    this.loveCount++;
    const e = s.addChron("love", text, ids, 6, opts.only);
    if (opts.secret) this.rumours.set(e.id, { kind: "secret", ids });
    return e.id;
  }

  // ------------------------------------------------------------ fitness: are they in the mood / able?
  /** 0 = not now (ill, mourning, plague, storm, hungry, quarrelled …); otherwise a factor 0..~1.2 (affinity × age × mood) */
  private fit(f: Agent, m: Agent, kind: Kind): number {
    const s = this.s;
    if (!f.alive || !m.alive) return 0;
    if (kind === "married" && (f.spouse !== m.info.id || m.spouse !== f.info.id)) return 0;
    const af = this.age(f), am = this.age(m);
    const minAge = kind === "dating" ? DATING_MIN_AGE : INTIMATE_MIN_AGE;
    if (af < minAge || am < minAge) return 0;
    if (this.bad(f) || this.bad(m) || s.krank.of(f) || s.krank.of(m) || s.plagueUntil > s.T || s.stormUntil > s.T) return 0;
    const inj = (s.drama as unknown as { injured?: Record<string, number> }).injured ?? {};
    if ((inj[f.info.id] ?? 0) > s.T || (inj[m.info.id] ?? 0) > s.T) return 0;
    if (f.needs.hunger > 0.75 || m.needs.hunger > 0.75) return 0;
    const rel = ((f.rel[m.info.id] ?? 0) + (m.rel[f.info.id] ?? 0)) / 2;
    if (rel < REL_MIN[kind]) return 0;
    const mood = (f.mood + m.mood) / 2;
    if (mood < -0.25) return 0;
    const relF = Math.max(kind === "married" ? 0 : 0.3, clamp((rel - REL_MIN[kind]) / 0.6, 0, 1) ** 1.3);
    const ageAvg = (af + am) / 2;
    const ageF = ageAvg < 35 ? 1 : ageAvg < 50 ? 1 - (ageAvg - 35) * 0.035 : Math.max(0.12, 0.475 - (ageAvg - 50) * 0.02);
    const moodF = clamp(0.55 + mood * 0.7, 0.3, 1.2);
    return relF * ageF * moodF;
  }

  /** married couples: chance for tonight (0 if they are not both at home / not in the mood) */
  chanceTonight(f: Agent, m: Agent): number {
    const home = f.info.homeId;
    if (m.info.homeId !== home || f.inside !== home || m.inside !== home) return 0;
    const base = this.fit(f, m, "married");
    if (base <= 0) return 0;
    const tired = (f.needs.energy + m.needs.energy) / 2 < 0.15 ? 0.5 : 1;
    return Math.min(0.9, NIGHT_BASE_MARRIED * base * tired * (this.wantsBaby(f, m) ? BABY_WISH_BOOST : 1));
  }

  /** one of them has taken up the life goal "a child" */
  private wantsBaby(f: Agent, m: Agent) {
    return [f, m].some((x) => x.life?.goals.some((g) => g.kind === "kind" && g.state === "aktiv"));
  }

  // ------------------------------------------------------------ per step
  step() {
    const s = this.s;
    const day = s.dayAbs();
    if (day !== this.dayDone) { this.dayDone = day; this.daily(); }
    if (this.loveNightAt !== undefined && s.T >= this.loveNightAt) { this.loveNightAt = undefined; this.runLoveNight(); }
    for (const c of [...this.couples]) if (c.date) this.checkDate(c);
    const slot = Math.floor(s.T / 30);
    if (slot === this.lastSlot) return;
    this.lastSlot = slot;
    this.scheduleDates();
    this.nights();
  }

  /** married couples at home, 21:00 … 01:00 */
  private nights() {
    const s = this.s;
    const h = s.hour();
    if (!(h >= 21 || h < 1)) return;
    const night = h < 12 ? s.dayAbs() - 1 : s.dayAbs();
    if (night !== this.nightSeen) { this.nightSeen = night; this.stats.nights++; }
    for (const f of s.living()) {
      if (f.info.sex !== "f" || !f.spouse) continue;
      const m = s.agents.get(f.spouse);
      if (!m) continue;
      const lastDay = this.last.get(f.info.id);
      if (lastDay !== undefined && night - lastDay < MIN_GAP_DAYS) continue;
      const pNight = this.chanceTonight(f, m);
      if (pNight <= 0) continue;
      this.stats.couplesChecked++;
      if (this.rnd() >= 1 - Math.pow(1 - pNight, 1 / CHECKS_PER_NIGHT)) continue;
      this.marriedNight(f, m, night);
    }
  }

  /** soft effects on both: mood, bond, sociability satisfied, a "love" glow; `strong` = an intimate moment */
  private glow(a: Agent, b: Agent, kind: Kind, strong: boolean) {
    const s = this.s;
    for (const [x, y] of [[a, b], [b, a]] as const) {
      x.mood = clamp(x.mood + (strong ? (kind === "affair" ? 0.05 : 0.07) : 0.025), -1, 1);
      s.setRel(x, y, (x.rel[y.info.id] ?? 0) + (strong ? 0.012 : 0.008));
      x.needs.social = clamp(x.needs.social - (strong ? 0.15 : 0.1));
      if (x.emotion === "calm" || x.intensity < 0.35) { x.emotion = "love"; x.shown = "love"; x.intensity = 0.3; }
      if (kind === "affair") x.needs.faith = clamp(x.needs.faith + (strong ? 0.04 : 0.02) * (0.5 + x.info.conscience)); // uneasy conscience
    }
  }

  private marriedNight(f: Agent, m: Agent, night: number) {
    const s = this.s;
    this.last.set(f.info.id, night);
    const h = (this.hist.get(f.info.id) ?? []).filter((d) => night - d <= 14); h.push(night); this.hist.set(f.info.id, h);
    this.stats.moments++;
    this.glow(f, m, "married", true);
    s.outbox.push({ type: "heart", building: f.info.homeId });
    if (this.rnd() < 0.12) { this.mem(f, this.pick(T.memMarried(this.first(m)))); this.mem(m, this.pick(T.memMarried(this.first(f)))); }
    if (this.rnd() < 0.01) this.write(this.s.chronist.say("night", C.night(f.info.name, m.info.name)), [f.info.id, m.info.id], { only: [f.info.id, m.info.id], secret: true });
  }

  // ------------------------------------------------------------ dates: schedule, walk there, meet
  /** can this person drop what they are doing and go to a date? */
  private free(a: Agent): boolean {
    const t = a.task;
    if (a.convId !== undefined || a.mournUntil > this.s.T) return false;
    if (!t) return true;
    const k = t.kind;
    if (k === "date") return false;
    if (k.startsWith("fz_") || k === "explore" || k === "play" || k === "home_out" || k === "idle") return true;
    // slipping away from work now and then (not where others depend on it)
    if (k === "work" && this.s.hour() >= 17) return !t.onDone && !t.carryWalk && !t.carryDo; // after work
    if (k === "tavern" && this.s.hour() >= 17) return true;
    if (k === "work") return !t.onDone && !t.carryWalk && !t.carryDo && !["priest", "innkeeper", "teacher"].includes(a.info.job) && this.rnd() < 0.5;
    return false;
  }

  private scheduleDates() {
    const s = this.s, h = s.hour();
    for (const c of this.couples) {
      if (c.date || (c.nextDate ?? 0) > s.T) continue;
      const [h0, h1] = DATE_HOURS[c.kind];
      if (h < h0 || h >= h1) continue;
      const a = this.ag(c.a), b = this.ag(c.b);
      if (!a || !b) continue;
      const base = this.fit(a, b, c.kind);
      if (base <= 0) continue;
      const p = DATE_SLOT_P[c.kind] * clamp(base * 1.6, 0.3, 1.2) * (c.kind === "dating" && s.isSunday() ? 2 : 1);
      if (this.rnd() >= p) continue;
      if (a.mournUntil > s.T || b.mournUntil > s.T) continue;
      if (this.dateTimeLeft(a) <= 0 || this.dateTimeLeft(b) <= 0) continue;
      const choice = this.chooseVenue(c, a, b);
      if (!choice) continue;
      const [lo, hi] = DATE_PAUSE_DAYS[c.kind];
      c.nextDate = s.T + this.range(lo, hi) * MINUTES_PER_DAY;
      this.startDate(c, a, b, choice.venue, choice.host);
    }
  }

  /** the home that hosts a visit: dating → the one with fewer residents; affair → the single person's home */
  private hostHome(c: Couple, a: Agent, b: Agent) {
    const s = this.s;
    if (c.kind === "affair") {
      if (this.single(a) && !this.single(b)) return s.bById.get(a.info.homeId);
      if (this.single(b) && !this.single(a)) return s.bById.get(b.info.homeId);
      return undefined;
    }
    const ha = s.bById.get(a.info.homeId), hb = s.bById.get(b.info.homeId);
    if (!ha || !hb) return ha ?? hb;
    const na = ha.residents?.length ?? 0, nb = hb.residents?.length ?? 0;
    return na === nb ? (this.rnd() < 0.5 ? ha : hb) : na < nb ? ha : hb;
  }

  private plazaCenter() {
    const pl = this.s.tiles.plaza;
    return pl.length ? { x: pl.reduce((p, q) => p + q.x, 0) / pl.length, y: pl.reduce((p, q) => p + q.y, 0) / pl.length } : { x: 26, y: 22 };
  }

  /** places far from the houses (daily cache) for a hideaway */
  private hideaways() {
    const s = this.s, d = s.dayAbs();
    if (this.hideCache?.day === d) return this.hideCache.tiles;
    const c = this.plazaCenter();
    const pool = [...s.tiles.meadow, ...s.tiles.river, ...s.tiles.hills, ...s.tiles.forest].filter((t) => Math.hypot(t.x - c.x, t.y - c.y) < 32);
    const houses = s.buildings.filter((b) => b.kind !== "graveyard");
    const tiles = pool.filter((t) => houses.every((b) => Math.hypot(b.x + b.w / 2 - t.x, b.y + b.h / 2 - t.y) > Math.max(b.w, b.h) / 2 + 4));
    this.hideCache = { day: d, tiles };
    return tiles;
  }

  private strollTiles() {
    const s = this.s, c = this.plazaCenter();
    return [...s.tiles.river, ...s.tiles.hills, ...s.tiles.meadow, ...s.tiles.plaza].filter((t) => Math.hypot(t.x - c.x, t.y - c.y) < 28);
  }

  private chooseVenue(c: Couple, a: Agent, b: Agent): { venue: Venue; host?: string } | undefined {
    const s = this.s, aff = c.kind === "affair";
    const adults = this.bothAdults(a, b), rel = s.mutual(a, b), h = s.hour();
    const opts: { venue: Venue; w: number; host?: string }[] = [{ venue: "stroll", w: aff ? 0.5 : 3 }];
    if (s.buildings.some((k) => k.kind === "tavern") && h >= 12 && this.age(a) >= 16 && this.age(b) >= 16) opts.push({ venue: "tavern", w: aff ? 0.15 : 1.2 });
    const pub = this.publicBuildings();
    if (pub.length && h >= 8 && h < 21) opts.push({ venue: "public", host: this.pick(pub).id, w: aff ? 0.6 : 1.5 });
    const host = this.hostHome(c, a, b);
    if (host) opts.push({ venue: "visit", host: host.id, w: (aff ? 2 : 1.6) * (s.insideCount(host.id) === 0 ? 1.5 : 0.4) });
    if (adults && rel >= 0.3 && this.hideaways().length) opts.push({ venue: "hideaway", w: (aff ? 2.2 : 1) * (s.season() === "winter" ? 0.3 : 1) });
    let r = this.rnd() * opts.reduce((x, o) => x + o.w, 0);
    for (const o of opts) { r -= o.w; if (r <= 0) return o; }
    return opts[0];
  }

  private startDate(c: Couple, a: Agent, b: Agent, venue: Venue, hostId?: string) {
    const s = this.s;
    const tavern = s.buildings.find((k) => k.kind === "tavern");
    const host = hostId ? s.bById.get(hostId) : undefined;
    const bld = venue === "tavern" ? tavern : venue === "visit" || venue === "public" ? host : undefined;
    if ((venue === "tavern" || venue === "visit" || venue === "public") && !bld) return;
    let spot: { x: number; y: number } | undefined;
    if (!bld) {
      const tiles = venue === "hideaway" ? this.hideaways() : this.strollTiles();
      if (!tiles.length) return;
      spot = this.pick(tiles);
    }
    const dur = c.kind === "affair" ? this.range(30, 75) : venue === "tavern" ? this.range(50, 90) : this.range(45, 90);
    c.date = { venue, expires: s.T + 150, host: hostId, spot, dur, met: false, joined: [], assigned: [], set: s.T };
    this.stats.dates++;
    if (venue === "public") this.stats.publicDates++;
    this.spendDate(a, dur); this.spendDate(b, dur);
    // whoever is free goes now, the other one as soon as their current task is over (preDecide)
    for (const x of [a, b]) {
      if (this.free(x)) this.setOut(c, x);
      else if (this.canLeaveWork(c, x)) { this.leaveWork(c, x); this.setOut(c, x); }
    }
  }

  /** a date may pull a busy person away: sleep and the date itself never; an affair may also break off work or a talk */
  private interruptible(c: Couple, x: Agent) {
    const k = x.task?.kind;
    if (!k || k === "sleep" || k === "date" || x.mournUntil > this.s.T) return false;
    if (k === "work") return this.canLeaveWork(c, x);
    return c.kind === "affair" && this.rnd() < 0.5;
  }

  /** an affair may pull one of them out of work now; the stronger the affair, the likelier */
  private canLeaveWork(c: Couple, x: Agent) {
    const t = x.task, y = this.other(c, x);
    if (c.kind !== "affair" || !y || t?.kind !== "work" || t.onDone || t.carryWalk || t.carryDo || x.convId !== undefined) return false;
    return this.rnd() < clamp((this.s.mutual(x, y) - 0.2) * 1.2, 0.05, 0.6);
  }

  /** the one who slips away from work is seen by a coworker now and then: gossip starts */
  private leaveWork(c: Couple, x: Agent) {
    const s = this.s, y = this.other(c, x);
    if (!y || !x.workId) return;
    const pool = s.living().filter((w) => w !== x && w !== y && w.workId === x.workId && this.age(w) >= 14);
    if (!pool.length || this.rnd() >= 0.5) return;
    const w = this.pick(pool);
    const text = this.pick(T.affairLeftWork(w.info.name, x.info.name, y.info.name));
    const id = this.write(text, [x.info.id, y.info.id], { only: [w.info.id] });
    if (id === undefined) return;
    this.rumours.set(id, { kind: "affair", ids: [x.info.id, y.info.id] });
    this.stats.rumours++;
    this.mem(w, text);
  }

  /** a task for `x` to go to the date */
  private setOut(c: Couple, x: Agent) {
    const s = this.s, d = c.date!, aff = c.kind === "affair";
    const y = this.other(c, x);
    if (!y) return;
    const bld = d.venue === "tavern" ? s.buildings.find((k) => k.kind === "tavern") : (d.venue === "visit" || d.venue === "public") && d.host ? s.bById.get(d.host) : undefined;
    const o = this.first(y);
    const near = d.spot ? [d.spot, ...s.neighbourTiles(d.spot, 2)] : [];
    const task: Parameters<Sim["assign"]>[1] = {
      kind: "date", activity: "talking", duration: d.dur, noTalk: true,
      intentWalk: aff ? T.walkSecret(o) : T.walkDate(o),
      intentDo: (aff ? T.doSecret : T.doDate)[d.venue](o),
      ...(bld ? { dest: bld.door, enter: bld.id } : { dest: d.spot!, wander: { tiles: near.length ? near : [d.spot!], next: 0 } }),
      onDone: (z) => { const dd = c.date; if (!dd) return; dd.joined = dd.joined.filter((id) => id !== z.info.id); if (!dd.joined.length && dd.assigned.length >= 2) c.date = undefined; },
    };
    d.joined.push(x.info.id); d.assigned.push(x.info.id);
    s.assign(x, task);
  }

  /** Sim.decide: the partner who was busy when the date was fixed goes as soon as they are free */
  preDecide(a: Agent): boolean {
    const c = this.byAgent.get(a.info.id), d = c?.date;
    if (!c || !d || d.met || d.assigned.includes(a.info.id) || this.s.T > d.expires) return false;
    const h = this.s.hour();
    if (h < 7 || h >= 21.5 || a.mournUntil > this.s.T) return false;
    this.setOut(c, a);
    return true;
  }

  private checkDate(c: Couple) {
    const s = this.s, d = c.date!;
    const a = this.ag(c.a), b = this.ag(c.b);
    if (!a || !b) { c.date = undefined; return; }
    if (d.met) { if (a.task?.kind !== "date" && b.task?.kind !== "date") c.date = undefined; return; } // over (or interrupted by something else)
    if (s.T > d.expires) {
      const came = [a, b].filter((x) => x.task?.kind === "date" && x.phase === "do").length;
      this.stats.missed++;
      this.logDate(a, T.dateMissed(this.first(b))); this.logDate(b, T.dateMissed(this.first(a)));
      if (!came) { this.mem(a, T.memMissedBoth(this.first(b))); this.mem(b, T.memMissedBoth(this.first(a))); }
      console.log(`[romance] date missed: ${a.info.name} & ${b.info.name} (${d.venue}) – ${came ? "one came" : "nobody came"}`);
      this.abortDate(c, a, b, true); return;
    }
    // the one who was busy when the date was set gets pulled away after a short while (throttled per check)
    for (const x of [a, b]) {
      if (d.assigned.includes(x.info.id) || s.T - d.set < 20 || this.rnd() > 0.1) continue;
      if (this.free(x) || this.interruptible(c, x)) this.setOut(c, x);
    }
    if (a.task?.kind !== "date" || b.task?.kind !== "date" || a.phase !== "do" || b.phase !== "do") return;
    const together = a.inside || b.inside ? a.inside === b.inside : Math.hypot(a.x - b.x, a.y - b.y) < 3.5;
    if (together) this.meet(c, a, b);
  }

  /** the date did not happen (one of them never came, or was held up): whoever waited is let down */
  private abortDate(c: Couple, a: Agent | undefined, b: Agent | undefined, standUp: boolean) {
    const waiting = [a, b].filter((x): x is Agent => !!x && x.task?.kind === "date" && x.phase === "do");
    for (const x of [a, b]) {
      if (!x || x.task?.kind !== "date") continue;
      x.task = undefined; x.path = []; x.pathIdx = 0; x.moving = false;
    }
    c.date = undefined;
    if (!standUp || waiting.length !== 1) return;
    const w = waiting[0]!, o = w === a ? b : a;
    if (!o) return;
    this.stats.datesStandUp++;
    this.s.setRel(w, o, (w.rel[o.info.id] ?? 0) - 0.02);
    this.s.setEmotion(w, "sadness", 0.3);
    this.mem(w, T.memStoodUp(this.first(o)));
  }

  private say(a: Agent, to: Agent, lines: string[]) {
    a.say = { text: this.pick(lines), to: to.info.id, untilReal: Date.now() + 8200 };
  }

  /** both have arrived: the date is on */
  private meet(c: Couple, a: Agent, b: Agent) {
    const s = this.s, d = c.date!;
    d.met = true;
    this.touch(c);
    this.stats.met++;
    this.logDate(a, T.dateRecent(this.first(b))); this.logDate(b, T.dateRecent(this.first(a)));
    const aff = c.kind === "affair";
    c.dates = (c.dates ?? 0) + 1;
    const privateVenue = d.venue === "visit" || d.venue === "hideaway";
    const rel = s.mutual(a, b), base = Math.max(0.3, this.fit(a, b, c.kind));
    let intimate = false;
    if (privateVenue && this.bothAdults(a, b) && rel >= REL_INTIMATE[c.kind] && (aff || c.dates >= 2)) {
      const alone = d.venue === "hideaway" || (d.host !== undefined && s.insideCount(d.host) <= 2);
      intimate = alone && this.rnd() < INTIMATE_P[c.kind] * clamp(base * 1.5, 0.3, 1.2);
    }
    if (d.love && this.bothAdults(a, b)) intimate = true;
    this.glow(a, b, c.kind, intimate);
    // what they say
    const lines = intimate ? (aff ? T.sayAffairIntimate : T.sayDateIntimate) : aff ? T.sayAffair : T.sayDate;
    this.say(a, b, lines);
    if (this.rnd() < 0.6) this.say(b, a, lines);
    // memories
    const mk = intimate ? (aff ? T.memAffairIntimate : T.memIntimate)
      : aff ? T.memAffairMeet : { stroll: T.memStroll, tavern: T.memTavern, visit: T.memVisit, hideaway: T.memHideaway, public: T.memPublic }[d.venue];
    this.mem(a, this.pick(mk(this.first(b)))); this.mem(b, this.pick(mk(this.first(a))));
    if (!intimate && this.rnd() < 0.35) { this.stats.kisses++; this.mem(a, this.pick(T.memKiss(this.first(b)))); this.mem(b, this.pick(T.memKiss(this.first(a)))); }
    // intimacy: heart over the house, a line for the observer
    if (intimate) {
      this.stats.intimate++;
      const first = (c.intimate ?? 0) === 0;
      c.intimate = (c.intimate ?? 0) + 1;
      if (d.host) s.outbox.push({ type: "heart", building: d.host, ...(aff ? { secret: true } : {}) });
      if (first || this.rnd() < 0.15) {
        const cheater = aff ? s.agents.get(c.cheat ?? c.a) : undefined, sp = cheater ? this.spouseOf(cheater) : undefined;
        const text = aff && cheater && sp
          ? T.affairFirst(cheater.info.name, sp.info.name, (cheater === a ? b : a).info.name)
          : T.loversFirst(a.info.name, b.info.name);
        this.write(text, [a.info.id, b.info.id], { only: [a.info.id, b.info.id], secret: true, force: first });
      }
    }
    this.noticed(c, a, b, intimate);
    if (aff) this.suspicion(c, a, b);
  }

  // ------------------------------------------------------------ gossip
  /** somebody nearby may notice the date; only that person knows of it, then it spreads through the conversations */
  private noticed(c: Couple, a: Agent, b: Agent, intimate: boolean) {
    const s = this.s, d = c.date!, aff = c.kind === "affair";
    const betrayedHomes = new Set([this.spouseOf(a), this.spouseOf(b)].filter((x): x is Agent => !!x).map((x) => x.info.homeId));
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    const notInvolved = (w: Agent) => w !== a && w !== b && this.age(w) >= 14 && !(aff && betrayedHomes.has(w.info.homeId));
    let pool: Agent[] = [], p = 0, kind: "stroll" | "visit" | "intimate" = "stroll";
    if (d.venue === "stroll" || d.venue === "hideaway") {
      const rad = d.venue === "hideaway" ? 7 : 11;
      pool = s.living().filter((w) => notInvolved(w) && !w.inside && Math.hypot(w.x - mx, w.y - my) < rad);
      p = d.venue === "hideaway" ? (intimate ? 0.4 : 0.2) : aff ? 0.4 : 0.3;
      kind = intimate ? "intimate" : "stroll";
    } else if (d.venue === "tavern" || d.venue === "public") {
      pool = s.living().filter((w) => notInvolved(w) && !!w.inside && w.inside === a.inside);
      p = d.venue === "public" ? (aff ? 0.3 : 0.2) : aff ? 0.5 : 0.15;
    } else {
      const ref = d.host ? s.bById.get(d.host) : undefined;
      if (ref) {
        const cx = ref.x + ref.w / 2, cy = ref.y + ref.h / 2;
        pool = s.living().filter((w) => {
          if (!notInvolved(w) || w.inside === d.host) return false;
          const hb = s.bById.get(w.info.homeId);
          return !!hb && Math.hypot(hb.x + hb.w / 2 - cx, hb.y + hb.h / 2 - cy) < 12;
        });
      }
      p = 0.12; kind = "visit";
    }
    if (!pool.length || this.rnd() >= p) return;
    const weights = pool.map((w) => 0.2 + w.info.temperament.sociability * 1.2);
    let r = this.rnd() * weights.reduce((x, y) => x + y, 0), w = pool[0]!;
    for (let i = 0; i < pool.length; i++) { r -= weights[i]!; if (r <= 0) { w = pool[i]!; break; } }
    let text: string;
    if (!aff) {
      const vars = kind === "intimate" ? T.dateRumourIntimate : kind === "visit" ? T.dateRumourVisit : T.dateRumour;
      text = this.pick(vars(w.info.name, a.info.name, b.info.name));
    } else {
      const cheater = s.agents.get(c.cheat ?? c.a)!, lover = cheater === a ? b : a;
      const sp = this.spouseOf(cheater);
      if (!sp) return;
      const vars = kind === "intimate" ? T.affairRumourIntimate : kind === "visit" ? T.affairRumourVisit : T.affairRumour;
      text = this.pick(vars(w.info.name, cheater.info.name, sp.info.name, lover.info.name));
    }
    const id = this.write(text, [a.info.id, b.info.id], { only: [w.info.id] });
    if (id === undefined) return;
    this.rumours.set(id, { kind: c.kind, ids: [a.info.id, b.info.id] });
    this.stats.rumours++;
    this.mem(w, text);
  }

  /** the betrayed spouse may be around, or becomes suspicious */
  private suspicion(c: Couple, a: Agent, b: Agent) {
    const d = c.date!;
    for (const [x, y] of [[a, b], [b, a]] as const) {
      const sp = this.spouseOf(x);
      if (!sp || sp === y) continue;
      const near = sp.inside ? sp.inside === a.inside : !a.inside && Math.hypot(sp.x - a.x, sp.y - a.y) < 7;
      if (near && (d.venue !== "visit" || sp.inside === d.host) && this.rnd() < 0.6) { this.discover(sp, x, y, true); return; }
      if (this.rnd() < CAUGHT_SUSPICION) { this.discover(sp, x, y, false); return; }
    }
  }

  /** who may tell this piece of news to whom (called from Sim.pickTopic) */
  mayTell(sp: Agent, li: Agent, newsId: number): boolean {
    const r = this.rumours.get(newsId);
    if (!r) return true;
    if (r.kind === "secret") return false;
    if (r.ids.includes(sp.info.id) || r.ids.includes(li.info.id)) return false; // nobody tells the couple about themselves
    if (r.kind === "affair") {
      const betrayed = r.ids.some((id) => this.s.agents.get(id)?.spouse === li.info.id);
      if (betrayed) return (sp.rel[li.info.id] ?? 0) > 0.5 && this.rnd() < 0.3; // only a close friend dares
    }
    return true;
  }

  /** a listener learned a piece of news (called from Sim.hear): a betrayed spouse who hears about the affair confronts the couple */
  onNews(li: Agent, _sp: Agent, newsId: number) {
    const r = this.rumours.get(newsId);
    if (!r || r.kind !== "affair") return;
    const [x, y] = r.ids.map((id) => this.s.agents.get(id)) as [Agent | undefined, Agent | undefined];
    if (!x || !y || !x.alive || !y.alive) return;
    const c = this.byAgent.get(x.info.id);
    if (!c || c.kind !== "affair" || this.byAgent.get(y.info.id) !== c) return;
    if (x.spouse === li.info.id) this.discover(li, x, y, false);
    else if (y.spouse === li.info.id) this.discover(li, y, x, false);
  }

  // ------------------------------------------------------------ consequences
  private discover(betrayed: Agent, cheater: Agent, lover: Agent, inPerson: boolean) {
    const s = this.s;
    const c = this.byAgent.get(cheater.info.id);
    if (!c || c.kind !== "affair") return;
    this.drop(c);
    this.stats.exposed++;
    if (inPerson) this.stats.caught++;
    const rel = (x: Agent, y: Agent, d: number) => s.setRel(x, y, (x.rel[y.info.id] ?? 0) + d);
    rel(betrayed, cheater, inPerson ? -0.45 : -0.35); rel(cheater, betrayed, -0.1);
    rel(betrayed, lover, inPerson ? -0.6 : -0.5); rel(lover, betrayed, -0.15);
    rel(cheater, lover, -0.1); rel(lover, cheater, -0.1);
    betrayed.mood = clamp(betrayed.mood - 0.35, -1, 1);
    cheater.mood = clamp(cheater.mood - 0.2, -1, 1);
    s.setEmotion(betrayed, this.rnd() < 0.4 && !inPerson ? "grief" : "anger", 0.85);
    s.setEmotion(cheater, "shame", 0.8);
    s.setEmotion(lover, "shame", 0.5);
    const why = T.exposedWhy;
    s.drama.onDispute(betrayed, lover, 1.2, why);
    s.drama.onDispute(betrayed, cheater, 0.8, why);
    s.drama.addRep(cheater, -0.25); s.drama.addRep(lover, -0.15);
    const bn = this.first(betrayed), cn = this.first(cheater), ln = this.first(lover);
    this.mem(betrayed, T.betrayedMem(cn, ln));
    this.mem(cheater, T.caughtMem(bn, ln));
    this.mem(lover, T.loverCaughtMem(bn, cn));
    s.addChron("conflict", inPerson ? T.exposedCaught(betrayed.info.name, cheater.info.name, lover.info.name) : s.chronist.say("exposed", C.exposed(betrayed.info.name, cheater.info.name, lover.info.name)), [betrayed.info.id, cheater.info.id, lover.info.id]);
  }

  // ------------------------------------------------------------ daily: bonds, break-ups
  private daily() {
    const s = this.s;
    for (const k of [...this.rumours.keys()]) if (!s.chronicle.some((e) => e.id === k)) this.rumours.delete(k);
    this.hideCache = undefined;

    // clean up: dead partners, widowed cheaters
    for (const c of [...this.couples]) {
      const a = this.ag(c.a), b = this.ag(c.b);
      if (!a || !b) { this.drop(c); continue; }
      if (c.kind === "affair" && this.single(a) && this.single(b)) { c.kind = "dating"; c.cheat = undefined; }
      else if (c.kind === "dating" && (!this.single(a) || !this.single(b))) { c.kind = "affair"; c.cheat = (!this.single(a) ? a : b).info.id; }
    }

    // bonds, fading without contact, break-ups
    for (const c of [...this.couples]) {
      const a = this.ag(c.a)!, b = this.ag(c.b)!;
      if (c.lastContact === undefined) c.lastContact = s.T;
      if (s.T - c.lastContact > FADE_AFTER) {
        s.setRel(a, b, (a.rel[b.info.id] ?? 0) - FADE_STEP); s.setRel(b, a, (b.rel[a.info.id] ?? 0) - FADE_STEP);
        this.stats.faded++;
        if (s.T - c.lastContact < FADE_AFTER + MINUTES_PER_DAY) { this.mem(a, T.memFading(this.first(b))); this.mem(b, T.memFading(this.first(a))); }
      } else {
        s.setRel(a, b, (a.rel[b.info.id] ?? 0) + 0.002); s.setRel(b, a, (b.rel[a.info.id] ?? 0) + 0.002);
      }
      const m = s.mutual(a, b);
      if (c.kind === "dating") {
        if (this.rnd() < (m < 0.1 ? 0.12 : m < 0.3 ? 0.02 : 0.003)) this.breakup(c, a, b);
      } else {
        const guilt = 0.008 + 0.012 * Math.max(a.info.conscience, b.info.conscience);
        if (this.rnd() < (m < 0.15 ? 0.1 : guilt)) this.endAffair(c, a, b, m < 0.15);
      }
    }
    if (s.dayAbs() % 7 === 0) console.log(`[romance] totals: couples ${this.couples.length} · dates ${this.stats.dates} (public ${this.stats.publicDates}) · partner talks ${this.stats.partnerTalks} · kisses ${this.stats.kisses} · intimate ${this.stats.intimate} · jealous ${this.stats.jealous} · faded ${this.stats.faded} · breakups ${this.stats.breakups} · dates met ${this.stats.met} / missed ${this.stats.missed}`);
  }

  private breakup(c: Couple, a: Agent, b: Agent) {
    this.drop(c);
    this.stats.breakups++;
    this.mem(a, T.breakupMem(this.first(b))); this.mem(b, T.breakupMem(this.first(a)));
    this.s.setEmotion(a, "sadness", 0.5); this.s.setEmotion(b, "sadness", 0.5);
    this.write(T.breakup(a.info.name, b.info.name), [a.info.id, b.info.id]);
  }

  private endAffair(c: Couple, a: Agent, b: Agent, faded = false) {
    this.drop(c);
    this.mem(a, faded ? T.affairFaded(this.first(b)) : T.affairOver(this.first(b))); this.mem(b, faded ? T.affairFaded(this.first(a)) : T.affairOver(this.first(a)));
    for (const x of [a, b]) x.needs.faith = clamp(x.needs.faith - 0.15);
  }

  // ------------------------------------------------------------ falling in love: from a real conversation
  /** Sim.endConv: two people talked – a courtship or an affair may start between them */
  onTalk(a: Agent, b: Agent) {
    const ca = this.byAgent.get(a.info.id), cb = this.byAgent.get(b.info.id);
    if (ca) this.talkInRomance(ca, a, b);
    if (cb && cb !== ca) this.talkInRomance(cb, b, a); // both sides may have a partner who gets jealous
    if (ca || cb || a.info.sex === b.info.sex) return;
    const s = this.s;
    const aa = this.age(a), ab = this.age(b);
    if (aa < DATING_MIN_AGE || ab < DATING_MIN_AGE || this.excluded(a) || this.excluded(b) || this.bad(a) || this.bad(b)) return;
    if ((a.rel[b.info.id] ?? 0) < 0.2 || (b.rel[a.info.id] ?? 0) < 0.2) return;
    const m = s.mutual(a, b);
    if (m < 0.3 || s.related(a, b)) return;
    const sa = this.single(a), sb = this.single(b);
    if (sa && sb) {
      if (aa >= 50 || ab >= 50) return;
      // 16–17 year olds only court each other (new courtships; both under 18)
      if (Math.min(aa, ab) < INTIMATE_MIN_AGE ? Math.max(aa, ab) >= INTIMATE_MIN_AGE || Math.abs(aa - ab) > 3 : Math.abs(aa - ab) > 12) return;
      if (this.rnd() >= DATING_PER_TALK * clamp((m - 0.25) / 0.4, 0.3, 1.3)) return;
      const singles = s.living().filter((x) => { const g = this.age(x); return g >= DATING_MIN_AGE && g < 50 && !this.excluded(x) && this.single(x); }).length;
      if (this.couples.filter((c) => c.kind === "dating").length >= Math.max(1, Math.floor(singles * DATING_CAP))) return;
      this.startDatingPair(a, b);
      return;
    }
    // an affair: the married one (or, if both are married, the less satisfied one) cheats
    const cheater = sa ? b : sb ? a : (s.mutual(a, this.spouseOf(a)!) <= s.mutual(b, this.spouseOf(b)!) ? a : b);
    const lover = cheater === a ? b : a;
    const sp = this.spouseOf(cheater)!;
    const ac = this.age(cheater), al = this.age(lover);
    if (ac < 20 || ac >= 58 || al < INTIMATE_MIN_AGE || al >= 60 || Math.abs(ac - al) > 20 || lover === sp) return;
    if ((cheater.rel[lover.info.id] ?? 0) < 0.3 || m < 0.35) return;
    const dissat = clamp(1.3 - s.mutual(cheater, sp) * 1.2, 0.25, 1.3);
    const social = 0.6 + 0.8 * cheater.info.temperament.sociability;
    const consc = clamp(1.4 - cheater.info.conscience, 0.3, 1.4);
    const relF = clamp((m - 0.3) / 0.5, 0.3, 1.2);
    const p = AFFAIR_PER_TALK * dissat * social * consc * relF * (this.spouseOf(lover) ? 0.5 : 1);
    if (this.rnd() >= p) return;
    const married = s.living().filter((x) => { const g = this.age(x); return g >= 20 && g < 58 && !this.excluded(x) && !!this.spouseOf(x); }).length;
    if (this.couples.filter((c) => c.kind === "affair").length >= Math.max(1, Math.floor(married * AFFAIR_CAP))) return;
    this.startAffair(cheater, lover, sp);
  }

  /** [Romance] god button: `a` courts their best-fitting friend now, or cheats if married (no roll, no cap); nothing happens if nobody fits */
  godCourt(a: Agent): boolean {
    const s = this.s;
    const aa = this.age(a), who = a.info.name;
    if (!a.alive) return this.logCourt(`${who}: not alive`);
    if (this.byAgent.has(a.info.id)) return this.logCourt(`${who}: already in a ${this.byAgent.get(a.info.id)!.kind}`);
    if (!this.single(a)) return this.godAffair(a, who);
    if (aa < DATING_MIN_AGE || aa >= 50) return this.logCourt(`${who}: age ${aa.toFixed(0)} outside 16-49`);
    if (this.excluded(a)) return this.logCourt(`${who}: excluded (role or figure)`);
    if (this.bad(a)) return this.logCourt(`${who}: mourning`);
    let best: Agent | undefined, bestScore = -1, bestM = 0;
    const rejects: string[] = [];
    for (const b of s.living()) {
      if (b === a) continue;
      const ab = this.age(b), name = b.info.name;
      const no = (why: string) => { rejects.push(`${name} (${why})`); };
      if (this.byAgent.has(b.info.id)) { no("already in a couple"); continue; }
      if (this.excluded(b)) { no(`role ${b.info.job}`); continue; }
      if (this.bad(b)) { no("mourning"); continue; }
      if (s.related(a, b)) { no("family"); continue; }
      const m = s.mutual(a, b);
      if (!this.single(b)) {
        if (ab < 20 || ab >= 58 || aa < INTIMATE_MIN_AGE || aa >= 60 || Math.abs(aa - ab) > 20) { no(`affair age ${ab.toFixed(0)}`); continue; }
        if ((b.rel[a.info.id] ?? 0) < 0.2 || m < 0.2) { no(`affair affinity ${m.toFixed(2)}`); continue; }
      } else {
        if (ab < DATING_MIN_AGE || ab >= 50) { no(`age ${ab.toFixed(0)}`); continue; }
        const ra = a.rel[b.info.id] ?? 0, rb = b.rel[a.info.id] ?? 0;
        if (ra < 0.1 || rb < 0.1) { no(`affinity ${ra.toFixed(2)} / ${rb.toFixed(2)}`); continue; }
        if (m < 0.2) { no(`mutual affinity ${m.toFixed(2)}`); continue; }
        const young = Math.min(aa, ab) < INTIMATE_MIN_AGE;
        if (young ? Math.max(aa, ab) >= INTIMATE_MIN_AGE || Math.abs(aa - ab) > 3 : Math.abs(aa - ab) > 12) { no("age gap"); continue; }
      }
      const score = m + 0.1 * Math.max(0, 1 - Math.abs(aa - ab) / 12);
      if (score > bestScore) { best = b; bestScore = score; bestM = m; }
    }
    if (!best) return this.logCourt(`${who}: no fitting friend${rejects.length ? ` – ${rejects.join("; ")}` : " (no candidates)"}`);
    if (this.single(best)) {
      this.startDatingPair(a, best);
      return this.logCourt(`${who} courts ${best.info.name} (affinity ${bestM.toFixed(2)}, age ${aa.toFixed(0)} / ${this.age(best).toFixed(0)})`, true);
    }
    const sp = this.spouseOf(best)!;
    this.startAffair(best, a, sp);
    return this.logCourt(`${who} starts an affair with married ${best.info.name} (affinity ${bestM.toFixed(2)}, spouse ${sp.info.name})`, true);
  }

  /** [Romance] god button: a married person cheats with their best-fitting friend now (affair rules of onTalk, no roll, no cap) */
  private godAffair(cheater: Agent, who: string): boolean {
    const s = this.s;
    const ac = this.age(cheater);
    const sp = this.spouseOf(cheater)!;
    if (ac < 20 || ac >= 58) return this.logCourt(`${who}: age ${ac.toFixed(0)} outside 20-57 for an affair`);
    let best: Agent | undefined, bestScore = -1, bestM = 0;
    const rejects: string[] = [];
    for (const lover of s.living()) {
      if (lover === cheater || lover === sp) continue;
      const al = this.age(lover), name = lover.info.name;
      const no = (why: string) => { rejects.push(`${name} (${why})`); };
      if (this.byAgent.has(lover.info.id)) { no("already in a couple"); continue; }
      if (this.excluded(lover)) { no(`role ${lover.info.job}`); continue; }
      if (this.bad(lover)) { no("mourning"); continue; }
      if (al < INTIMATE_MIN_AGE || al >= 60 || Math.abs(ac - al) > 20) { no(`age ${al.toFixed(0)}`); continue; }
      const rc = cheater.rel[lover.info.id] ?? 0;
      if (rc < 0.2) { no(`affinity ${rc.toFixed(2)}`); continue; }
      const m = s.mutual(cheater, lover);
      if (m < 0.2) { no(`mutual affinity ${m.toFixed(2)}`); continue; }
      if (s.related(cheater, lover)) { no("family"); continue; }
      const score = m + 0.1 * (1 - Math.abs(ac - al) / 20);
      if (score > bestScore) { best = lover; bestScore = score; bestM = m; }
    }
    if (!best) return this.logCourt(`${who}: no fitting affair${rejects.length ? ` – ${rejects.join("; ")}` : " (no candidates)"}`);
    this.startAffair(cheater, best, sp);
    return this.logCourt(`${who} starts an affair with ${best.info.name} (affinity ${bestM.toFixed(2)}, spouse ${sp.info.name})`, true);
  }

  /** [Romance] god button: the selected person and their partner drop everything and meet now (test aid) */
  godDateNow(a: Agent): boolean {
    const s = this.s, c = this.byAgent.get(a.info.id), b = c && this.other(c, a);
    if (!c || !b) { console.log(`[romance] date now: ${a.info.name} has no partner`); return false; }
    if (c.date) this.abortDate(c, a, b, false);
    const choice = this.chooseVenue(c, a, b) ?? { venue: "stroll" as Venue };
    const [lo, hi] = DATE_PAUSE_DAYS[c.kind];
    c.nextDate = s.T + this.range(lo, hi) * MINUTES_PER_DAY;
    this.startDate(c, a, b, choice.venue, choice.host);
    if (!c.date) { console.log(`[romance] date now: ${a.info.name} & ${b.info.name} – no place to meet (${choice.venue})`); return false; }
    for (const x of [a, b]) if (!c.date.assigned.includes(x.info.id)) this.setOut(c, x);
    console.log(`[romance] date now: ${a.info.name} & ${b.info.name} drop their work and meet (${choice.venue})`);
    return true;
  }

  /** [Romance] god button: at the next 22:00 every couple has a night together, every married couple shares a night, and everybody without a partner looks for one */
  godLoveNight(): boolean {
    const s = this.s, day = Math.floor(s.T / MINUTES_PER_DAY);
    let at = day * MINUTES_PER_DAY + 22 * 60;
    if (at <= s.T) at += MINUTES_PER_DAY;
    this.loveNightAt = at;
    console.log(`[romance] night of love set for ${Math.floor(at / MINUTES_PER_DAY)} at 22:00`);
    return true;
  }

  /** the night of love: married couples share a night, dating and affair couples meet in private, the rest look for a partner */
  private runLoveNight() {
    const s = this.s, night = s.dayAbs();
    let married = 0;
    const pairs: { c: Couple; a: Agent; b: Agent; fresh: boolean }[] = [];
    for (const f of s.living()) {
      if (f.info.sex !== "f" || !f.spouse) continue;
      const m = s.agents.get(f.spouse);
      if (!m?.alive) continue;
      this.marriedNight(f, m, night); married++;
    }
    const before = new Set(this.couples);
    this.quiet = true;
    let courted = 0;
    for (const x of s.living()) if (!this.byAgent.has(x.info.id) && this.godCourt(x)) courted++;
    this.quiet = false;
    let dated = 0;
    for (const c of [...this.couples]) {
      const a = this.ag(c.a), b = this.ag(c.b);
      if (!a || !b || c.date) continue;
      this.startDate(c, a, b, this.bothAdults(a, b) ? "hideaway" : "stroll");
      const d = c.date as DateState | undefined;
      if (!d) continue;
      d.love = true;
      for (const x of [a, b]) if (!d.assigned.includes(x.info.id)) this.setOut(c, x);
      pairs.push({ c, a, b, fresh: !before.has(c) });
      dated++;
    }
    console.log(`[romance] night of love: ${married} married nights, ${dated} dates, ${courted} new couples`);
    this.nightSummary(married, pairs);
  }

  /** the chronicle's word on the night: a few news lines of different kinds, never the whole truth (kind "event" so the gazette can print it) */
  private nightSummary(married: number, pairs: { c: Couple; a: Agent; b: Agent; fresh: boolean }[]) {
    const s = this.s;
    const cands: { ids: string[]; text: string }[] = [];
    const affairs = pairs.filter((p) => p.c.kind === "affair").map((p) => {
      const cheater = this.ag(p.c.cheat) ?? p.a;
      return { ids: [p.a.info.id, p.b.info.id], cheater, lover: cheater === p.a ? p.b : p.a };
    });
    if (affairs.length >= 3) {
      const [x, y] = affairs;
      cands.push({ ids: [...x!.ids, ...y!.ids], text: this.pick(T.nightCheatMass(x!.lover.info.name, x!.cheater.info.name, y!.lover.info.name, y!.cheater.info.name)) });
    } else if (affairs.length >= 1) {
      const x = affairs[0]!;
      cands.push({ ids: x.ids, text: this.pick(T.nightCheatOne(x.lover.info.name, x.cheater.info.name)) });
    }
    if (married + pairs.length >= 3) cands.push({ ids: [], text: this.pick(T.nightLove(married + pairs.length)) });
    const young = pairs.find((p) => {
      const lo = Math.min(this.age(p.a), this.age(p.b));
      return p.c.kind === "dating" && lo >= DATING_MIN_AGE && lo < INTIMATE_MIN_AGE;
    });
    if (young) {
      const age = Math.floor(Math.min(this.age(young.a), this.age(young.b)));
      cands.push({ ids: [young.a.info.id, young.b.info.id], text: this.pick(T.nightFirstDate(age, young.a.info.name, young.b.info.name)) });
    }
    const fresh = pairs.find((p) => p.fresh && p.c.kind === "dating");
    if (fresh) cands.push({ ids: [fresh.a.info.id, fresh.b.info.id], text: this.pick(T.nightNew(fresh.a.info.name, fresh.b.info.name)) });
    const chosen = cands.sort(() => this.rnd() - 0.5).slice(0, 2);
    if (!chosen.length) chosen.push({ ids: [], text: this.pick(T.nightQuiet) });
    const involved = [...new Set(pairs.flatMap((p) => [p.a.info.id, p.b.info.id]))];
    for (const x of chosen) {
      const heard = s.living().filter((a) => this.age(a) >= 14 && this.rnd() < 0.35).map((a) => a.info.id);
      s.addChron("event", x.text, involved, 60, [...new Set([...involved, ...heard])]);
    }
  }

  private logCourt(msg: string, ok = false): boolean {
    if (!this.quiet) console.log(`[romance] ${ok ? "" : "no courtship, "}${msg}`);
    return ok;
  }

  private startDatingPair(a: Agent, b: Agent) {
    const s = this.s;
    this.add({ a: a.info.id, b: b.info.id, kind: "dating", since: s.dayAbs(), nextDate: s.T + this.range(0.3, 2) * MINUTES_PER_DAY });
    this.stats.datingStarted++;
    for (const [x, y] of [[a, b], [b, a]] as const) {
      s.setRel(x, y, (x.rel[y.info.id] ?? 0) + 0.03);
      s.setEmotion(x, "love", 0.5);
      this.mem(x, T.datingMemBegin(this.first(y)));
    }
    this.write(T.datingBegin(a.info.name, b.info.name), [a.info.id, b.info.id], { force: true });
  }

  private startAffair(cheater: Agent, lover: Agent, spouse: Agent) {
    const s = this.s;
    this.add({ a: cheater.info.id, b: lover.info.id, kind: "affair", since: s.dayAbs(), cheat: cheater.info.id, nextDate: s.T + this.range(1, 5) * MINUTES_PER_DAY });
    this.stats.affairsStarted++;
    this.mem(cheater, T.affairMemBegin(this.first(lover), this.first(spouse)));
    this.mem(lover, T.affairMemLover(this.first(cheater), this.first(spouse)));
    cheater.needs.faith = clamp(cheater.needs.faith + 0.1);
    this.write(this.s.chronist.say("affair", C.affair(cheater.info.name, spouse.info.name, lover.info.name)), [cheater.info.id, lover.info.id], { only: [cheater.info.id, lover.info.id], secret: true, force: true });
  }

  /** life.ts: a courting visit by a "familie" goal starts the courtship, so the pair goes on dates */
  courtFromGoal(a: Agent, b: Agent): boolean {
    const s = this.s;
    if (this.byAgent.has(a.info.id) || this.byAgent.has(b.info.id) || !this.single(a) || !this.single(b)) return false;
    if (a.info.sex === b.info.sex || this.excluded(a) || this.excluded(b) || this.bad(a) || this.bad(b) || s.related(a, b)) return false;
    const aa = this.age(a), ab = this.age(b);
    if (aa < DATING_MIN_AGE || ab < DATING_MIN_AGE || aa >= 50 || ab >= 50) return false;
    if (Math.min(aa, ab) < INTIMATE_MIN_AGE ? Math.max(aa, ab) >= INTIMATE_MIN_AGE || Math.abs(aa - ab) > 3 : Math.abs(aa - ab) > 12) return false;
    if ((a.rel[b.info.id] ?? 0) < 0.1 || (b.rel[a.info.id] ?? 0) < 0.1 || s.mutual(a, b) < 0.2) return false;
    this.startDatingPair(a, b);
    return true;
  }

  // ------------------------------------------------------------ hooks
  /** Sim.marry: a courtship ends in a wedding, or the sweetheart is left behind */
  onMarry(m: Agent, f: Agent) {
    const s = this.s;
    for (const [x, y] of [[m, f], [f, m]] as const) {
      const c = this.byAgent.get(x.info.id);
      if (!c) continue;
      const z = this.other(c, x);
      this.drop(c);
      if (!z || z === y) continue;
      this.stats.jilted++;
      s.setRel(z, x, (z.rel[x.info.id] ?? 0) - 0.2);
      s.setEmotion(z, "sadness", 0.6);
      this.mem(z, T.jiltedMem(this.first(x), this.first(y)));
      if (c.kind === "dating") this.write(T.jilted(z.info.name, x.info.name, y.info.name), [z.info.id, x.info.id, y.info.id], { force: true });
    }
  }

  /** Sim.die: a secret lover mourns in silence */
  onDeath(a: Agent) {
    const c = this.byAgent.get(a.info.id);
    if (!c) return;
    const o = this.other(c, a);
    this.drop(c);
    if (o && c.kind === "affair") { this.mem(o, T.lostMem(this.first(a))); this.s.setEmotion(o, "sadness", 0.6); }
  }

  /** multiplier for the marriage roll: a courtship usually comes first */
  marryMult(a: Agent, partner: Agent): number {
    const c = this.byAgent.get(a.info.id), c2 = this.byAgent.get(partner.info.id);
    if (c && c === c2) return this.s.dayAbs() - c.since < 10 ? 0.7 : 1.5;
    if (c || c2) return 0.15;
    return 1;
  }

  /** detail view: relationship label of `o` as seen by `a` ("sweetheart" / "lover"), else undefined */
  relKind(a: Agent, o: Agent): "sweetheart" | "lover" | undefined {
    const c = this.byAgent.get(a.info.id);
    if (!c || (c.a !== o.info.id && c.b !== o.info.id)) return undefined;
    return c.kind === "dating" ? "sweetheart" : "lover";
  }

  personaLine(a: Agent): string | undefined {
    const c = this.byAgent.get(a.info.id);
    const o = c ? this.other(c, a) : undefined;
    if (!c || !o) return undefined;
    if (c.kind === "dating") return T.personaDating(this.first(o));
    const mine = this.spouseOf(a), theirs = this.spouseOf(o);
    if (mine) return T.personaAffair(this.first(o), this.first(mine));
    if (theirs) return T.personaAffairLover(this.first(o), this.first(theirs));
    return undefined;
  }

  /** multiplier for the daily birth roll of a married woman: a little higher after a recent moment */
  birthMult(f: Agent): number {
    const day = this.s.dayAbs();
    const n = (this.hist.get(f.info.id) ?? []).filter((d) => day - d <= 14).length;
    const m = f.spouse ? this.ag(f.spouse) : undefined;
    const wish = m && this.wantsBaby(f, m) ? 1.2 : 1;
    // about 3–4 nights in two weeks is the average couple (≈ ×1.0); no nights, hardly any child
    return clamp(0.35 + 0.2 * n, 0.35, 1.2) * wish;
  }

  // ------------------------------------------------------------ persistence
  save(): NaeheSave {
    return { v: 2, rng: this.rng.state, couples: this.couples.map(({ date: _d, ...c }) => c), rumours: Object.fromEntries(this.rumours), last: Object.fromEntries(this.last), hist: Object.fromEntries(this.hist) };
  }

  load(d?: { v?: number; couples?: Omit<Couple, "date">[]; rumours?: Record<string, Rumour>; last?: Record<string, number>; hist?: Record<string, number[]>; rng?: number }) {
    if (d?.rng !== undefined) this.rng = new Rng(d.rng); else this.reseed(this.s.T);
    this.couples = (d?.couples ?? []).filter((c) => this.s.agents.get(c.a)?.alive && this.s.agents.get(c.b)?.alive);
    this.index();
    this.rumours = new Map(Object.entries(d?.rumours ?? {}).map(([k, v]) => [Number(k), v]));
    this.last = new Map(Object.entries(d?.last ?? {}));
    this.hist = new Map(Object.entries(d?.hist ?? {}));
  }
}
