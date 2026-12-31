// [Weather house] Forecasts (server/wetterwarte.ts, class Wetterwarte, sim.wetterwarte).
//  • Project `wetterwarte` (65 people, the law of the counter-test): a keeper reads the instruments every evening and says what tomorrow brings. The
//    spells of weather are those the browser can show (shared/wetter.ts); the longer the journal and the more laws (clouds, weight of the air), the more often it is right.
//  • If a storm threatens while the crops are ripe, the bell rings and everybody helps in the field (lever `acker`). A frost or a dry summer
//    is announced days before: wood and water are fetched in time, and it hurts less.
//  • Hardship, gate "weather" (reife.ts): a wrong forecast in the harvest costs part of a field, and the village is angry with the keeper. The council
//    may pay for a second post on the hill. God mode: `wrong_forecast` and `perfect_forecast`.
import type { ForecastView } from "../shared/protocol.ts";
import { spell, type WeatherKind } from "../shared/wetter.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/wetterwarte.ts";

export const WETTER = { base: 0.52, law: 0.11, long: 0.12, second: 0.1, field: 1.3, warn: 0.75, wrong: 0.03, pause: 30, loss: 0.82, second_: 50 };
export type Sky = WeatherKind | "calm";
export interface WetterSave { v: 1; keeper?: string; days: number; hits: number; said?: Sky; for: number; bell: number; bells: number; wrong: number; saved: number; second?: boolean; sure: number; last: number; fired: number }

export class Wetterwarte {
  keeper?: string; /** days in the journal, forecasts that came true */ days = 0; hits = 0; said?: Sky; private for = -1; /** everybody in the field on this day */ bell = -1; bells = 0; wrong = 0; /** frosts and droughts seen coming */ saved = 0; second = false; /** no mistakes until this day */ sure = 0; fired = 0; private last = -999; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 479 + 43 + Math.floor(this.s.T)); }
  save(): WetterSave { return { v: 1, keeper: this.keeper, days: this.days, hits: this.hits, said: this.said, for: this.for, bell: this.bell, bells: this.bells, wrong: this.wrong, saved: this.saved, second: this.second, sure: this.sure, last: this.last, fired: this.fired }; }
  load(d?: WetterSave) { this.keeper = d?.keeper; this.days = d?.days ?? 0; this.hits = d?.hits ?? 0; this.said = d?.said; this.for = d?.for ?? -1; this.bell = d?.bell ?? -1; this.bells = d?.bells ?? 0; this.wrong = d?.wrong ?? 0; this.saved = d?.saved ?? 0; this.second = d?.second ?? false; this.sure = d?.sure ?? 0; this.last = d?.last ?? -999; this.fired = d?.fired ?? 0; this.reseed(); }
  house() { return this.s.buildings.find((b) => b.kind === "wetterwarte" && b.construction === undefined); }
  private ag(id?: string): Agent | undefined { const a = id ? this.s.agents.get(id) : undefined; return a?.alive ? a : undefined; }
  /** 0..1: how often the forecast is right */
  skill() { const s = this.s; return this.sure > s.dayAbs() ? 1 : clamp(WETTER.base + (s.entw.law("wolkenkunde") ? WETTER.law : 0) + (s.entw.law("luftdruck") ? WETTER.law : 0) + Math.min(1, this.days / 360) * WETTER.long + (this.second ? WETTER.second : 0), 0, 0.95); }
  /** what the day brings: the worse half counts */
  sky(day: number): Sky { const q = day % 360, se = q < 90 ? "spring" : q < 180 ? "summer" : q < 270 ? "autumn" : "winter", L = ([0, 1] as const).map((h) => spell(day, h, se)?.kind), W: Sky[] = ["blizzard", "hail", "gale", "snow", "rain"]; return W.find((k) => L.includes(k as WeatherKind)) ?? "calm"; }
  mods(): Partial<Record<Lever, number>>[] { return this.house() && this.keeper ? [{ fisch: 1.03, handel: 1.01, ...(this.bell === this.s.dayAbs() ? { acker: WETTER.field } : {}) }] : []; }
  /** jahreszeiten.ts: a frost or a drought begins. Was it announced? Then it is milder. */
  warned(k: "frost" | "drought"): number { const s = this.s, a = this.ag(this.keeper); if (!this.house() || !a || !this.r.chance(this.skill())) return 1; this.saved++; s.drama.addRep(a, 0.05); s.addChron("event", (k === "frost" ? T.frost : T.drought)(a.info.name), [a.info.id], 0); return WETTER.warn; }
  private ripe() { return this.s.economy.plots.filter((p) => p.st === 3 && p.done < 0.8); }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(); if (!this.house()) return; let a = this.ag(this.keeper); if (a && s.age(a) > 76) a = undefined;
    if (!a) { const L = s.living().filter((x) => s.age(x) >= 18 && s.age(x) < 66 && !s.entw.isVisitor(x) && !x.inside?.startsWith("@") && !["priest", "monk", "innkeeper", "healer"].includes(x.info.job)); if (!L.length) return; a = r.weighted(L, (x) => 0.05 + x.info.temperament.curiosity ** 2 + (["scholar", "teacher", "fisher", "shepherd"].includes(x.info.job) ? 0.3 : 0)); const was = this.keeper; this.keeper = a.info.id; s.life.addJoy(a, 0.08); s.addChron("event", (was ? T.heir : T.first)(a.info.name), [a.info.id], 0); }
    // was yesterday's word right?
    const now = this.sky(d), rough = (k?: Sky) => !!k && k !== "calm"; if (this.said && this.for === d) { const ok = this.said === now || (rough(this.said) && rough(now)); this.days++; if (ok) this.hits++; else if (rough(now) || this.bell === d) this.missed(a, now); if (ok && ["hail", "gale", "blizzard"].includes(now)) { s.drama.addRep(a, 0.01); s.story("wetter_recht", 30, "misc", r.pick(T.right)(a.info.name, T.sky[now]), [a.info.id], 0); } }
    const to = this.sky(d + 1), K: Sky[] = d % 360 >= 270 ? ["calm", "snow", "gale"] : ["calm", "rain", "gale"]; this.said = r.chance(this.skill()) ? to : r.pick(K.filter((k) => (k === "calm") !== (to === "calm"))); this.for = d + 1;
    if (["hail", "gale", "rain"].includes(this.said) && this.ripe().length >= 3 && d - this.bell > 6 && !s.krank.quarantine) { this.bell = d + 1; this.bells++; s.story("wetter_glocke", 12, "event", r.pick(T.bell)(a.info.name), [a.info.id], 0); }
  }
  // ------------------------------------------------------------ hardship
  private missed(a: Agent, now: Sky) { const s = this.s, d = s.dayAbs(), lv = s.reife.level("weather"); if (lv > 0 && this.sure <= d && d - this.last > WETTER.pause && this.ripe().length && this.r.chance(0.5 * lv)) this.blame(a, now); }
  private blame(a: Agent, now: Sky) {
    const s = this.s, r = this.r, P = this.ripe(), f = r.pick(T.fields), false_ = now === "calm"; this.last = s.dayAbs(); this.wrong++; for (const p of P.slice(0, 2)) p.q *= WETTER.loss; s.drama.addRep(a, -0.08); s.setEmotion(a, "shame", 0.7); s.life.addJoy(a, -0.05); for (const x of s.living()) if (x !== a && x.info.job === "farmer") { s.setEmotion(x, "anger", 0.6); s.setRel(x, a, (x.rel[a.info.id] ?? 0) - 0.08); }
    s.addChron("conflict", (false_ ? T.falseAlarm : T.surprise)(a.info.name, f), [a.info.id], 0); if ((a.info.temperament.anxiety > 0.6 || s.drama.repOf(a) < -0.3) && r.chance(0.4)) { this.fired++; this.keeper = undefined; s.addChron("event", T.quits(a.info.name), [a.info.id], 0); } this.ask();
  }
  private ask() { const s = this.s; if (!this.second && !s.drama.hasMotion("wetter_posten")) s.drama.motion({ kind: "ext", ext: "wetter_posten", prio: 4 }); }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.wetter_posten = { text: () => T.motion(WETTER.second_), lean: (a) => (["farmer", "fisher", "shepherd"].includes(a.info.job) ? 0.5 : 0.1) + a.info.temperament.curiosity * 0.2 + (s.treasury > 260 ? 0.1 : -0.35) - 0.1, apply: (_q, pass) => { if (!pass || s.treasury < WETTER.second_) return T.motionNo; s.treasury -= WETTER.second_; this.second = true; return T.motionYes; } };
  }
  /** sim.decide: the keeper reads the instruments, children come and ask */
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, b = this.house(), h = s.hour(), me = this.keeper === a.info.id; if (!b || !this.keeper || h < 7 || h >= 21 || s.age(a) < 6 || s.entw.isVisitor(a) || !r.chance(me ? 0.35 : s.age(a) < 14 ? 0.025 : ["farmer", "fisher"].includes(a.info.job) ? 0.02 : 0.005)) return false; const o = me && r.chance(0.6) && s.stormUntil <= s.T, dur = me ? r.range(30, 60) : r.range(15, 35), end = { kind: "wetter", noTalk: me, onDone: (x: Agent) => { x.needs.curiosity = Math.max(0, x.needs.curiosity - 0.2); if (r.chance(me ? 0.12 : 0.05)) s.know.observe(x, 1); } };
    s.assign(a, o || !me ? s.taskHelpers(a).outside(s.neighbourTiles(b.door, 1), me ? "working" : "idle", dur, T.walk, r.pick(me ? T.do : T.ask), end) : s.taskHelpers(a).inside(b, "working", dur, T.walk, T.write, end)); return true;
  }
  god(ev: "wrong_forecast" | "perfect_forecast") {
    const s = this.s, a = this.ag(this.keeper); if (ev === "wrong_forecast") { if (this.house() && a) { this.blame(a, "calm"); return; } const x = s.living().filter((q) => s.age(q) > 40)[0]; if (x) { s.drama.addRep(x, -0.05); s.setEmotion(x, "shame", 0.6); } for (const p of this.ripe().slice(0, 1)) p.q *= WETTER.loss; s.addChron("event", T.knee(x?.info.name ?? T.somebody), x ? [x.info.id] : [], 0); return; }
    this.sure = s.dayAbs() + 90; for (const p of s.economy.plots) if (p.st === 2 || p.st === 3) p.q = Math.min(1.15, p.q * 1.06); for (const x of s.living()) s.life.addJoy(x, 0.02); if (a) { s.drama.addRep(a, 0.15); s.setEmotion(a, "joy", 1); } s.addChron("festival", this.house() && a ? T.perfect(a.info.name) : T.frogs, a ? [a.info.id] : [], 0);
  }
  notes(a: Agent): string[] { return this.keeper === a.info.id ? [T.note(this.days ? Math.round(this.hits / this.days * 100) : 0)] : []; }
  view(): ForecastView | undefined { const a = this.ag(this.keeper), d = this.s.dayAbs(); if (!this.house() || !a) return undefined; return { keeper: a.info.name, now: this.sky(d), ...(this.said ? { next: this.said } : {}), days: this.days, pct: this.days ? Math.round(this.hits / this.days * 100) : 0, bells: this.bells, saved: this.saved, ...(this.bell === d ? { bell: true as const } : {}), ...(this.wrong ? { wrong: this.wrong } : {}), ...(this.second ? { second: true as const } : {}), ...(this.sure > d ? { sure: this.sure - d } : {}) }; }
}
