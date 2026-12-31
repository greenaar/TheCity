// [Water] Fetching, washing, bathing and what happens when nobody cares about the ditch (server/wasser.ts, class Wasser, sim.wasser).
//  • From the start somebody of every household fetches water in the morning, and once a week the laundry is done by the river.
//  • `foul` (0..1): how dirty the water is. It only rises while the gate "foul" is open (big, dense, older villages), faster in summer.
//    Latrines, drains, a washhouse and the law about boiled water hold it down. Dirty water spreads the illnesses of krankheit.ts.
//  • When it stinks somebody asks the council for a cleaning day: everybody digs out the ditches together.
//  • The bathhouse gets a bath keeper. Whoever bathes is in a better mood and catches less for a while.
import type { Building, WaterView } from "../shared/protocol.ts";
import type { Agent, Sim, Task } from "./sim.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/wasser.ts";

export const WASSER = { dirt: 0.03, flow: 0.01, drain: 0.014, ill: 0.9, stomach: 1.4, boiled: 0.55, stink: 0.45, clean: 0.35, bath: 8, fee: 1, wash: 7, fetch: [6, 8.5] as const };
export interface WasserSave { v: 1; foul: number; fetched: Record<string, number>; washed: Record<string, number>; bathed: Record<string, number>; baths: number; asked: number; dig?: number; cleaned: number }

export class Wasser {
  foul = 0; baths = 0; /** cleaning days held */ cleaned = 0; /** day of the next cleaning day */ dig?: number;
  private fetched: Record<string, number> = {}; private washed: Record<string, number> = {}; private bathed: Record<string, number> = {}; private asked = -999; private dug = new Set<string>();
  private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 241 + 53 + Math.floor(this.s.T)); }
  save(): WasserSave { return { v: 1, foul: Math.round(this.foul * 1000) / 1000, fetched: this.fetched, washed: this.washed, bathed: this.bathed, baths: this.baths, asked: this.asked, dig: this.dig, cleaned: this.cleaned }; }
  load(d?: WasserSave) { this.foul = d?.foul ?? 0; this.fetched = d?.fetched ?? {}; this.washed = d?.washed ?? {}; this.bathed = d?.bathed ?? {}; this.baths = d?.baths ?? 0; this.asked = d?.asked ?? -999; this.dig = d?.dig; this.cleaned = d?.cleaned ?? 0; this.dug.clear(); this.reseed(); }
  private built(id: string) { return (this.s.entw.built[id] ?? 0) > 0; }
  bathhouse(): Building | undefined { return this.s.buildings.find((b) => b.kind === "badehaus" && b.construction === undefined); }
  washhouse(): Building | undefined { return this.s.buildings.find((b) => b.kind === "waschhaus" && b.construction === undefined); }
  /** what a day adds and what the river takes away */
  private step(lv: number) {
    const warm = this.s.season(), up = WASSER.dirt * lv * (warm === "summer" ? 1.5 : warm === "winter" ? 0.5 : 1) * (this.built("latrinen") ? 0.55 : 1) * (this.built("abfluss") ? 0.55 : 1) * (this.washhouse() ? 0.85 : 1);
    this.foul = clamp(this.foul + up * (1 - this.foul) - (WASSER.flow + (this.built("abfluss") ? WASSER.drain : 0)) * this.foul);
  }
  daily() {
    const s = this.s, d = s.dayAbs(), was = this.foul; this.register(); this.step(s.reife.level("foul"));
    const live = (m: Record<string, number>, keep: number) => { for (const [k, v] of Object.entries(m)) if (d - v > keep) delete m[k]; }; live(this.fetched, 1); live(this.washed, 14); live(this.bathed, WASSER.bath * 2);
    if (was < WASSER.stink && this.foul >= WASSER.stink) s.story("wasser_faul", 60, "event", T.stinks, [], 0);
    if (this.dig !== undefined && d > this.dig) { const n = this.dug.size; this.dig = undefined; this.dug.clear(); this.foul *= n >= 8 ? WASSER.clean : 0.7; this.cleaned++; s.addChron("event", T.dug(n), [], 0); for (const a of s.living()) s.life.addJoy(a, 0.01); }
    if (this.foul >= WASSER.stink && this.dig === undefined && d - this.asked > 45 && !s.drama.hasMotion("wasser_putzen")) { this.asked = d; const by = s.living().filter((a) => a.info.job === "healer" || a.info.job === "scholar")[0]; s.drama.motion({ kind: "ext", ext: "wasser_putzen", prio: 3, by: by?.info.id }); }
    if (this.bathhouse() && !s.living().some((a) => a.info.job === "bather")) { const a = s.living().filter((x) => ["farmer", "woodcutter", "weaver"].includes(x.info.job) && s.age(x) >= 18 && s.age(x) < 58 && !s.entw.isVisitor(x) && !x.life?.apprentice).sort((p, q) => q.info.temperament.sociability - p.info.temperament.sociability)[0]; if (a && this.r.chance(0.2)) { s.economy.becomes(a, "bather"); s.addChron("misc", T.keeper(a.info.name), [a.info.id], 0); } }
  }
  /** factor on how easily illnesses spread (krankheit.ts); `stomach` = complaints that come from the water itself */
  ill(stomach = false) { const k = this.foul * (this.s.discovered.includes("abkochen") ? WASSER.boiled : 1); return 1 + k * (stomach ? WASSER.stomach : WASSER.ill); }
  /** factor for one person: freshly bathed */
  fresh(a: Agent) { return this.s.dayAbs() - (this.bathed[a.info.id] ?? -999) < WASSER.bath ? 0.75 : 1; }

  // ------------------------------------------------------------ everyday tasks
  private well(a: Agent) { return this.s.weiler.near(a, "well") ?? this.s.buildings.find((b) => b.kind === "well"); }
  /** mornings, before the ordinary work (sim.decide) */
  preWork(a: Agent): boolean {
    const s = this.s, h = s.hour(), d = s.dayAbs(), age = s.age(a), home = s.bById.get(a.info.homeId); if (home?.kind !== "house" || s.krank.of(a) || s.stormUntil > s.T) return false;
    if (this.dig === d && h >= 7 && h < 13 && age >= 15 && age < 68 && !["priest", "innkeeper", "baker", "monk"].includes(a.info.job) && !this.dug.has(a.info.id)) {
      const t = s.tiles.plaza; if (!t.length) return false;
      s.assign(a, { kind: "putzen", activity: "working", duration: this.r.range(90, 150), intentWalk: T.digWalk, intentDo: this.r.pick(T.digDo), dest: this.r.pick(t), wander: { tiles: t, next: 0 }, carryWalk: "tools", onDone: (x) => { this.dug.add(x.info.id); } }); return true;
    }
    if (h >= WASSER.fetch[0] && h < WASSER.fetch[1] && age >= 10 && age < 75 && this.fetched[home.id] !== d && !s.wasserturm.tap(home.id) /* [Water tower] a tap at home */) {
      const w = this.well(a), t = w ? s.neighbourTiles(w.door, 1) : s.tiles.river; if (!t.length || (w && Math.hypot(w.x - home.x, w.y - home.y) > 26)) return false;
      this.fetched[home.id] = d; s.assign(a, { kind: "wasserholen", activity: "working", duration: this.r.range(5, 10), intentWalk: T.fetchWalk, intentDo: this.foul > WASSER.stink ? T.fetchFoul : T.fetchDo, dest: this.r.pick(t), onDone: (x) => { x.needs.social = Math.max(0, x.needs.social - 0.05); } }); return true;
    }
    return false;
  }
  freeTime(a: Agent): boolean {
    const s = this.s, h = s.hour(), d = s.dayAbs(), age = s.age(a), home = s.bById.get(a.info.homeId), r = this.r; if (age < 12 || home?.kind !== "house" || h < 8 || h > 20.5) return false;
    if (h < 18 && !s.isSunday() && s.season() !== "winter" && d - (this.washed[home.id] ?? -999) >= WASSER.wash && r.chance(0.35)) {
      const w = this.washhouse(), t = w ? s.neighbourTiles(w.door, 1) : s.tiles.river.filter((p) => Math.hypot(p.x - home.door.x, p.y - home.door.y) < 18); if (!t.length) return false;
      this.washed[home.id] = d; const dest = r.pick(t); s.assign(a, { kind: "waschen", activity: "working", duration: r.range(35, 60) * (w ? 0.7 : 1), intentWalk: T.washWalk, intentDo: r.pick(T.washDo), dest, wander: { tiles: s.neighbourTiles(dest, 1), next: 0 }, onDone: (x) => { x.needs.social = Math.max(0, x.needs.social - 0.15); } }); return true;
    }
    const b = this.bathhouse();
    if (b && h >= 14 && a.coins >= WASSER.fee + 1 && d - (this.bathed[a.info.id] ?? -999) >= WASSER.bath && r.chance(0.25)) {
      s.assign(a, { kind: "baden", activity: "idle", duration: r.range(40, 75), intentWalk: T.bathWalk, intentDo: r.pick(T.bathDo), dest: b.door, enter: b.id, onDone: (x) => { this.bathed[x.info.id] = s.dayAbs(); this.baths++; x.needs.energy = Math.min(1, x.needs.energy + 0.1); s.life.addJoy(x, 0.012); const k = s.living().find((q) => q.info.job === "bather"); if (x.coins >= WASSER.fee) { x.coins -= WASSER.fee; if (k) k.coins += WASSER.fee; else s.treasury += WASSER.fee; } } }); return true;
    }
    return false;
  }
  workTask(a: Agent, wp: Building, workEnd: number): Task | undefined {
    if (a.info.job !== "bather") return undefined; const s = this.s, dur = Math.min(Math.max(15, (workEnd - s.hour()) * 60), this.r.range(60, 120));
    return { kind: "work", activity: "working", duration: dur, intentWalk: T.keepWalk, intentDo: this.r.pick(T.keepDo), dest: wp.door, enter: wp.id };
  }
  private register() {
    if (this.registered) return; this.registered = true; const s = this.s;
    s.drama.extMotions.wasser_putzen = { text: () => T.motion, lean: (a) => 0.25 + a.info.temperament.anxiety * 0.3 + (a.info.job === "healer" ? 0.6 : 0) + (a.beliefs.Teilen ?? 0) * 0.3 - (s.age(a) < 25 ? 0.15 : 0), apply: (_q, pass) => { if (pass) { let d = s.dayAbs() + 2; if (d % 7 === 6) d++; this.dig = d; this.dug.clear(); } return pass ? T.motionYes : T.motionNo; } };
  }
  god(ev: "foul_water" | "clean_spring") {
    const s = this.s; if (ev === "clean_spring") { this.foul = 0; for (const a of s.krank.patients()) if (s.krank.of(a)!.k === "stomach") s.krank.recover(a, true); for (const a of s.living()) s.life.addJoy(a, 0.02); s.addChron("event", T.spring, [], 0); return; }
    this.foul = 0.9; const L = this.r.shuffle(s.living().filter((a) => s.age(a) >= 3)).slice(0, 4).filter((a) => s.krank.infect(a, "stomach", true)); s.addChron("event", T.foulGod, L.map((a) => a.info.id), 0);
  }
  view(): WaterView | undefined { const v = { foul: Math.round(this.foul * 100), latrines: this.built("latrinen"), drains: this.built("abfluss"), washhouse: !!this.washhouse(), baths: this.baths, ...(this.dig !== undefined ? { dig: Math.max(0, this.dig - this.s.dayAbs()) } : {}) }; return v.foul || v.latrines || v.drains || v.washhouse || v.baths ? v : undefined; }
}
