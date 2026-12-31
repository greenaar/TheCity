// [Steam] The engine house (server/maschine.ts, class Maschine, sim.maschine) and the beginning of the age of steam.
//  • Project `maschinenhaus` (120 people, the law `dampfdruck`): an engine burns charcoal and never gets tired. Belts and rods reach one work after the
//    other: first the mill, then the sawmill, then the mine; each is faster while the engine runs.
//  • It eats charcoal every day. Without charcoal it stands still.
//  • Hardship, gate "steam" (reife.ts): smoke makes people cough, the boiler bursts, or the workers strike. The council may set rules: a safety valve and
//    shorter shifts. The governor (law `fliehkraftregler`) helps too. God mode: `boiler_bursts` and `steam_holiday`.
import type { SteamView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/maschine.ts";

export type Belt = "mill" | "saw" | "mine";
export const MASCHINE = { eat: 0.9, keep: 6, belt: 30, mill: 1.3, saw: 1.25, mine: 1.25, smoke: 1.05, burst: 0.005, strike: 0.008, pause: 60, repair: [12, 25] as const, out: [6, 14] as const, rules: 80, ruled: 0.35, own: 0.3, holiday: 3 };
export interface MaschineSave { v: 1; who?: string; belts: Belt[]; next: number; since: number; hours: number; shut: number; strike: number; rules?: boolean; bursts: number; strikes: number; last: number; cold?: boolean; free: number }

export class Maschine {
  who?: string; /** what the engine drives */ belts: Belt[] = []; /** days it has run */ hours = 0; shut = 0; /** nobody works at the engine until this day */ strike = 0; rules = false; bursts = 0; strikes = 0; /** no charcoal */ cold = false; /** a day off for everybody, until this day */ free = 0; private since = 0; private next = 0; private last = -999; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 503 + 61 + Math.floor(this.s.T)); }
  save(): MaschineSave { return { v: 1, who: this.who, belts: this.belts, next: this.next, since: this.since, hours: this.hours, shut: this.shut, strike: this.strike, rules: this.rules, bursts: this.bursts, strikes: this.strikes, last: this.last, cold: this.cold, free: this.free }; }
  load(d?: MaschineSave) { this.who = d?.who; this.belts = d?.belts ?? []; this.next = d?.next ?? 0; this.since = d?.since ?? 0; this.hours = d?.hours ?? 0; this.shut = d?.shut ?? 0; this.strike = d?.strike ?? 0; this.rules = d?.rules ?? false; this.bursts = d?.bursts ?? 0; this.strikes = d?.strikes ?? 0; this.last = d?.last ?? -999; this.cold = d?.cold ?? false; this.free = d?.free ?? 0; this.reseed(); }
  house() { return this.s.buildings.find((b) => b.kind === "maschinenhaus" && b.construction === undefined); }
  runs() { const d = this.s.dayAbs(); return !!this.house() && !!this.who && !this.cold && this.shut <= d && this.strike <= d; }
  private ag(id?: string): Agent | undefined { const a = id ? this.s.agents.get(id) : undefined; return a?.alive ? a : undefined; }
  mods(): Partial<Record<Lever, number>>[] { if (!this.runs()) return []; const g = this.s.entw.law("fliehkraftregler") ? 1.05 : 1; return [{ fleiss: 1.02, gesund: 1 + (MASCHINE.smoke - 1) * (this.s.reife.level("steam") > 0 ? (this.rules ? 0.5 : 1) : 0), ...(this.belts.includes("mill") ? { muehle: MASCHINE.mill * g } : {}), ...(this.belts.includes("saw") ? { saege: MASCHINE.saw * g } : {}) }]; }
  /** smithy.ts: ore from the mine while the engine lifts the baskets */
  ore() { return this.runs() && this.belts.includes("mine") ? MASCHINE.mine : 1; }
  private can(k: Belt) { const s = this.s; return k === "mill" ? s.buildings.some((b) => ["mill", "wassermuehle"].includes(b.kind)) : k === "saw" ? !!s.forst.sawmill() : !!s.schacht.mine(); }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(); if (!this.house()) return; let a = this.ag(this.who); if (a && s.age(a) > 72) a = undefined;
    if (!a) { const L = s.living().filter((x) => s.age(x) >= 18 && s.age(x) < 60 && !s.entw.isVisitor(x) && !x.inside?.startsWith("@") && !["priest", "monk", "innkeeper", "healer", "teacher"].includes(x.info.job)); if (!L.length) return; a = s.erfinder.who && !this.who ? L.find((x) => x.info.id === s.erfinder.who) : undefined; a ??= r.weighted(L, (x) => 0.05 + x.info.temperament.curiosity * 0.5 + (["smith", "miller", "miner", "carpenter"].includes(x.info.job) ? 0.5 : 0)); const was = this.who; this.who = a.info.id; s.life.addJoy(a, 0.08); if (!was) { this.since = d; this.next = d + 1; } s.addChron("event", (was ? T.heir : T.first)(a.info.name), [a.info.id], 0); }
    if (this.shut && d >= this.shut) { this.shut = 0; s.addChron("event", T.mended(a.info.name), [a.info.id], 0); } if (this.strike && d >= this.strike) { this.strike = 0; s.treasury = Math.max(0, s.treasury - 20); s.addChron("event", T.strikeOver, [], 0); }
    if (this.shut > d || this.strike > d) return; const was = this.cold; this.cold = !(s.economy.has("holzkohle", MASCHINE.keep) && s.economy.take("holzkohle", MASCHINE.eat)); if (this.cold !== was) s.story("maschine_kohle", 25, "event", this.cold ? T.cold : T.warm, [a.info.id], 0); if (this.cold) return; this.hours++;
    if (d >= this.next && this.belts.length < 3) { const k = (["mill", "saw", "mine"] as Belt[]).find((x) => !this.belts.includes(x) && this.can(x)); this.next = d + MASCHINE.belt; if (k) { this.belts.push(k); s.entw.forget(); s.addChron("event", T.belt[k](a.info.name), [a.info.id], 0); } }
    const lv = s.reife.level("steam"), k = this.rules ? MASCHINE.ruled : 1; if (lv > 0 && d - this.last > MASCHINE.pause) { if (r.chance(MASCHINE.burst * lv * k)) this.burst(a); else if (r.chance(MASCHINE.strike * lv * k)) this.walkOut(); else { s.story("maschine_rauch", 120, "event", r.pick(T.smoke), [], 0); if (!this.rules && this.hours > 40) this.ask(); } }
  }
  // ------------------------------------------------------------ hardship
  private burst(a: Agent) { const s = this.s, r = this.r, d = s.dayAbs(); this.last = d; this.bursts++; this.shut = d + r.int(...MASCHINE.repair); s.treasury = Math.max(0, s.treasury - 35); const hit = s.heiler.hurt(a, r.chance(0.5) ? "break" : "cut"); for (const x of s.friendsOf(a, 4)) s.setEmotion(x, "fear", 0.8); for (const x of s.living()) if (r.chance(0.3)) s.setEmotion(x, "fear", 0.4); s.addChron("event", r.pick(T.burst)(a.info.name, hit), [a.info.id], 0); this.ask(); }
  private walkOut() { const s = this.s, r = this.r, L = s.living().filter((a) => s.age(a) >= 18 && ["miner", "miller", "woodcutter", "carpenter", "charcoaler", "smith"].includes(a.info.job)); if (!L.length) return; const a = r.weighted(L, (x) => 0.1 + x.info.temperament.stubbornness + x.info.temperament.sociability * 0.4); this.last = s.dayAbs(); this.strikes++; this.strike = this.last + r.int(...MASCHINE.out); for (const x of L) { s.setEmotion(x, "anger", 0.6); if (x !== a) s.setRel(x, a, (x.rel[a.info.id] ?? 0) + 0.1); } s.addChron("conflict", r.pick(T.strike)(a.info.name), [a.info.id], 0); this.ask(); }
  private ask() { const s = this.s; if (!this.rules && !s.drama.hasMotion("maschine_regeln")) s.drama.motion({ kind: "ext", ext: "maschine_regeln", prio: 5 }); }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.maschine_regeln = { text: () => T.motion(MASCHINE.rules, this.strike > s.dayAbs()), lean: (a) => (["miner", "miller", "woodcutter", "carpenter", "charcoaler", "smith"].includes(a.info.job) ? 0.6 : 0) + a.info.conscience * 0.3 - (a.info.job === "merchant" ? 0.4 : 0) + (s.treasury > 300 ? 0.05 : -0.3), apply: (_q, pass) => { if (!pass || s.treasury < MASCHINE.rules) return T.motionNo; s.treasury -= MASCHINE.rules; this.rules = true; this.strike = 0; return T.motionYes; } };
  }
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, b = this.house(), h = s.hour(), me = this.who === a.info.id, g = s.age(a); if (!b || !this.runs() || h < 7 || h >= 20 || g < 6 || s.entw.isVisitor(a) || !r.chance(me ? MASCHINE.own : g < 14 ? 0.03 : 0.008 * a.info.temperament.curiosity)) return false; const end = { kind: "maschine", noTalk: me, onDone: (x: Agent) => { x.needs.curiosity = Math.max(0, x.needs.curiosity - 0.25); if (!me) s.life.addJoy(x, 0.005); else s.know.observe(x, 0.6); } };
    s.assign(a, me ? s.taskHelpers(a).inside(b, "working", r.range(60, 110), T.walk, r.pick(T.do), end) : s.taskHelpers(a).outside(s.neighbourTiles(b.door, 2), "idle", r.range(20, 40), T.lookWalk, r.pick(T.look), end)); return true;
  }
  god(ev: "boiler_bursts" | "steam_holiday") {
    const s = this.s, a = this.ag(this.who); if (ev === "boiler_bursts") { if (this.house() && a) this.burst(a); else s.addChron("event", T.kettle, [], 0); return; } this.shut = 0; this.strike = 0; this.cold = false; if (this.house()) s.economy.add("holzkohle", 15, "maschine"); this.free = s.dayAbs() + 1; s.festivalUntil = Math.max(s.festivalUntil, s.T + 8 * 60); for (const x of s.living()) { s.life.addJoy(x, 0.04); x.needs.energy = Math.min(1, x.needs.energy + 0.2); } s.addChron("festival", this.house() ? T.holiday : T.toy, a ? [a.info.id] : [], 0);
  }
  notes(a: Agent): string[] { return this.who === a.info.id ? [T.note(this.hours)] : []; }
  view(): SteamView | undefined { if (!this.house()) return undefined; const d = this.s.dayAbs(), a = this.ag(this.who); return { ...(a ? { who: a.info.name } : {}), days: this.hours, belts: this.belts, ...(this.runs() ? { on: true as const } : {}), ...(this.cold ? { cold: true as const } : {}), ...(this.shut > d ? { shut: this.shut - d } : {}), ...(this.strike > d ? { strike: this.strike - d } : {}), ...(this.rules ? { rules: true as const } : {}), ...(this.bursts ? { bursts: this.bursts } : {}) }; }
}
