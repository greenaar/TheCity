// [Cable car] Up without legs (server/seilbahn.ts, class Seilbahn, sim.seilbahn).
//  • Project `seilbahn` (170 people, after the steam engine): cabins hang on a rope between the town and the highest hill nearby. At the top there is an inn
//    with a view, and guests come from far away to eat soup up there.
//  • Hardship, gate "gondola" (reife.ts): in the wind it stops halfway, with people in it. Somebody climbs up with a flask and a rope. The council may
//    buy a hand winch. God mode: `gondola_stops` and `summit_day`.
import type { CableView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { alive, choose } from "./amt.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/seilbahn.ts";

export const SEIL = { near: 13, far: 40, open: [8.5, 19] as const, cabins: 6, seats: 12, price: 3, guest: 1.6, bad: 0.05, pause: 45, stuck: [60, 170] as const, safe: 0.2, cost: 160 };
export interface SeilSave { v: 1; who?: string; top?: [number, number]; rides: number; guests: number; last: number; stuck?: number; hero?: string; stops: number; crank?: boolean }

export class Seilbahn {
  who?: string; /** the station on the hill */ top?: [number, number]; rides = 0; /** guests from outside so far */ guests = 0; private last = -999; /** it hangs still until this minute */ stuck?: number; private hero?: string; stops = 0; crank = false; private plan?: number; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 947 + 79 + Math.floor(this.s.T)); }
  save(): SeilSave { return { v: 1, who: this.who, top: this.top, rides: this.rides, guests: this.guests, last: this.last, stuck: this.stuck, hero: this.hero, stops: this.stops, crank: this.crank }; }
  load(d?: SeilSave) { this.who = d?.who; this.top = d?.top; this.rides = d?.rides ?? 0; this.guests = d?.guests ?? 0; this.last = d?.last ?? -999; this.stuck = d?.stuck; this.hero = d?.hero; this.stops = d?.stops ?? 0; this.crank = d?.crank ?? false; this.plan = undefined; this.reseed(); }
  house() { return this.s.buildings.find((b) => b.kind === "seilbahn" && b.construction === undefined); }
  mods(): Partial<Record<Lever, number>>[] { return this.house() && this.top && alive(this.s, this.who) ? [{ laune: 0.005, zuzug: 1.04 }] : []; }
  on() { const s = this.s, h = s.hour(); return !!this.house() && !!this.top && !!alive(s, this.who) && h >= SEIL.open[0] && h < SEIL.open[1] && s.stormUntil <= s.T && !s.krank.quarantine; }
  /** the station on the hill, and a strip around it */ kept(x: number, y: number) { const t = this.top; return !!t && x >= t[0] - 1 && x <= t[0] + 2 && y >= t[1] - 1 && y <= t[1] + 2; }
  private riders(all = false): Agent[] { const b = this.house(); return b ? this.s.living().filter((x) => x.task?.kind === "seilbahn" && (all || x.inside === b.id)) : []; }
  /** the highest place that can be seen from the station, with room for a hut, away from houses, rails and fields */
  private summit(): [number, number] | undefined {
    const s = this.s, b = this.house(), m = s.map, W = m.width, H = m.height, M = m.terrain, E = m.elevation, foot = (j: number) => !s.gelaende.big[j] && !s.freizeit.onPlay(j % W, (j / W) | 0); if (!b) return undefined; const bx = b.x + b.w / 2, by = b.y + b.h / 2, no = new Set(["water", "road", "plaza", "field"]); let best: [number, number] | undefined, v = -1e9;
    for (let y = 2; y < H - 3; y++) for (let x = 2; x < W - 3; x++) { const d = Math.hypot(x - bx, y - by); if (d < SEIL.near || d > SEIL.far) continue; const i = y * W + x, w = E[i]! * 40 - d * 0.25 - (M[i] === "rock" ? 1 : 0); if (w <= v || !s.land.isKnown(i)) continue; let ok = foot(i) && foot(i + 1) && foot(i + W) && foot(i + W + 1); for (let q = 0; q <= 1 && ok; q++) for (let p = 0; p <= 1 && ok; p++) { const j = (y + q) * W + x + p; if (no.has(M[j]!) || s.eisenbahn.legs.some((l) => l.path.some((t) => t.x === x + p && t.y === y + q))) ok = false; } if (!ok || s.buildings.some((q) => x + 3 > q.x && x - 2 < q.x + q.w && y + 3 > q.y && y - 2 < q.y + q.h)) continue; v = w; best = [x, y]; }
    return best;
  }

  /** trees and bushes on the hill make room for the station */
  private clear([x, y]: [number, number]) { const s = this.s, m = s.map; for (const i of [0, 1, m.width, m.width + 1]) { const j = y * m.width + x + i; if (m.terrain[j] === "forest" || m.terrain[j] === "rock") m.terrain[j] = "grass"; } m.props = m.props.filter((p) => p.x < x - 1.2 || p.x > x + 3.2 || p.y < y - 1.2 || p.y > y + 3.2); s.indexWorld(); s.outbox.push(s.initMsg()); }
  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(); if (!this.house()) return; if (!this.top) { this.top = this.summit(); if (this.top) this.clear(this.top); } let a = alive(s, this.who); if (a && s.age(a) > 70) a = undefined;
    if (!a) { a = choose(s, r, (x) => x.info.conscience * 0.3 + x.info.temperament.curiosity * 0.2 - x.info.temperament.anxiety * 0.4, ["smith", "carpenter"], [20, 58]); if (!a) return; const was = this.who; this.who = a.info.id; s.life.addJoy(a, 0.1); s.addChron("event", (was ? T.heir : T.first)(a.info.name), [a.info.id], 0); }
    if (this.top && !s.krank.quarantine && s.stormUntil <= s.T) { const n = r.int(1, s.season() === "summer" ? 9 : s.season() === "winter" ? 3 : 6), was = this.guests; this.guests += n; s.treasury += n * SEIL.guest; if (Math.floor(was / 500) !== Math.floor(this.guests / 500)) s.addChron("event", T.many(Math.floor(this.guests / 500) * 500), [], 0); }
    this.plan = undefined; const lv = s.reife.level("gondola") * (this.crank ? SEIL.safe : 1); if (lv > 0 && this.rides > 10 && d - this.last > SEIL.pause && r.chance(SEIL.bad * lv)) this.plan = d * 1440 + r.range(11, 16.5) * 60;
  }
  tick() { const s = this.s; if (this.stuck !== undefined) { if (s.T >= this.stuck) this.free(); return; } if (this.plan === undefined || s.T < this.plan) return; if (s.T > this.plan + 120 || !this.on()) { this.plan = undefined; return; } if (this.riders().length) this.halt(); }
  // ------------------------------------------------------------ hardship
  private halt(): boolean {
    const s = this.s, r = this.r, L = this.riders(); if (!this.house() || !L.length) return false; this.plan = undefined; this.last = s.dayAbs(); this.stops++; this.stuck = s.T + r.range(...SEIL.stuck) * (this.crank ? 0.4 : 1); for (const a of L) { a.task!.until = this.stuck; s.setEmotion(a, "fear", 0.3 + a.info.temperament.anxiety * 0.6); s.life.addJoy(a, -0.02); }
    const H = s.living().filter((x) => !L.includes(x) && s.age(x) >= 18 && s.age(x) < 50 && !s.entw.isVisitor(x) && !x.inside?.startsWith("@") && !s.krank.of(x)), h = H.length ? r.weighted(H, (x) => 0.05 + (1 - x.info.temperament.anxiety) * x.info.conscience) : undefined; this.hero = h?.info.id; const a = L[0]!;
    s.addChron("event", s.chronist.say("seil_steht", T.stops.map((f) => f(a.info.name, L.length))), L.slice(0, 3).map((x) => x.info.id), 0); if (!this.crank && !s.drama.hasMotion("seil_winde")) s.drama.motion({ kind: "ext", ext: "seil_winde", prio: 4 }); return true;
  }
  private free() { const s = this.s, L = this.riders(), h = alive(s, this.hero); this.stuck = undefined; this.hero = undefined; if (!L.length) return; for (const a of L) { a.task!.until = Math.min(a.task!.until ?? s.T, s.T); s.life.addJoy(a, 0.035); for (const b of L) if (a !== b) s.setRel(a, b, (a.rel[b.info.id] ?? 0) + 0.1); if (h) s.setRel(a, h, (a.rel[h.info.id] ?? 0) + 0.2); } if (h) { s.drama.addRep(h, 0.05); s.life.addJoy(h, 0.05); } const a = this.r.pick(L); s.addChron("misc", h ? s.chronist.say("seil_held", T.hero.map((f) => f(h.info.name, a.info.name))) : T.goes(a.info.name), [...(h ? [h.info.id] : []), a.info.id], 0); }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.seil_winde = { text: () => T.motion(SEIL.cost), lean: (a) => a.info.temperament.anxiety * 0.4 + a.info.conscience * 0.4 + (s.treasury > 400 ? 0.1 : -0.4) - 0.1, apply: (_q, pass) => { if (!pass || s.treasury < SEIL.cost) return T.motionNo; s.treasury -= SEIL.cost; this.crank = true; return T.motionYes; } };
  }
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, b = this.house(), h = s.hour(); if (!b || !this.on() || s.age(a) < 5 || s.krank.of(a) || s.entw.isVisitor(a)) return false; const { inside, outside } = s.taskHelpers(a);
    if (a.info.id === this.who) { if (s.isSunday() ? !r.chance(0.6) : h > 18) return false; s.assign(a, outside(s.neighbourTiles(b.door, 1), "working", r.range(60, 120), T.workWalk, r.pick(T.work), { kind: "seilwart" })); return true; }
    if (this.stuck !== undefined) { if (!r.chance(0.12) || s.living().filter((x) => x.task?.kind === "seil_schau").length >= 12) return false; s.assign(a, outside(s.neighbourTiles(b.door, 3), "talking", r.range(20, 45), T.lookWalk, r.pick(T.advice), { kind: "seil_schau", onDone: (x) => { x.needs.social = clamp(x.needs.social - 0.25); } })); return true; }
    if (h > SEIL.open[1] - 1.5 || a.coins < SEIL.price * 3 || a.info.temperament.anxiety > 0.85 || !r.chance((s.isSunday() ? 0.12 : 0.06) + a.info.temperament.curiosity * 0.05) || this.riders(true).length >= SEIL.seats) return false;
    s.assign(a, inside(b, "idle", r.range(45, 90), T.walk, r.pick(T.ride), { kind: "seilbahn", onDone: (x) => { this.rides++; const pay = Math.min(Math.max(0, x.coins), SEIL.price); x.coins -= pay; s.treasury += pay; s.life.addJoy(x, 0.035); x.needs.curiosity = clamp(x.needs.curiosity - 0.45); x.needs.hunger = clamp(x.needs.hunger - 0.3); } })); return true;
  }
  god(ev: "gondola_stops" | "summit_day") { const s = this.s; if (ev === "gondola_stops") { if (this.stuck !== undefined || !this.halt()) s.addChron("event", this.house() ? T.empty : T.swing, [], 0); return; } this.stuck = undefined; this.hero = undefined; for (const a of s.living()) s.life.addJoy(a, 0.03); if (this.house()) { this.rides += 40; this.guests += 30; s.treasury += 30; } s.addChron("festival", this.house() ? T.summit : T.stool, [], 0); }
  notes(a: Agent): string[] { return a.info.id === this.who && this.house() ? [T.note] : []; }
  view(): CableView | undefined { if (!this.house()) return undefined; const s = this.s, L = this.riders(); return { who: alive(s, this.who)?.info.name, rides: this.rides, guests: this.guests, ...(this.top ? { top: this.top } : {}), ...(this.on() || L.length ? { on: true as const } : {}), ...(L.length ? { in: L.slice(0, SEIL.seats).map((a) => a.info.id) } : {}), ...(this.stuck !== undefined ? { stuck: Math.max(1, Math.round(this.stuck - s.T)) } : {}), ...(this.crank ? { crank: true as const } : {}), ...(this.stops ? { stops: this.stops } : {}) }; }
}
