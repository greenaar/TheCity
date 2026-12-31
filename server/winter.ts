// [Winter] The cold months are not only for sitting by the stove (server/winter.ts, class Winter, sim.winter).
//  • Children build snowmen, everybody sledges on the nearest slope, and somebody floods the meadow so that it freezes: the ice rink.
//    In spring all of it melts.
//  • From 50 people on there are three days of winter market near the end of the year, with hot cider (cellar, if there is one) and
//    a race on the ice.
//  • Hardship, gate "ice" (reife.ts): the river ice is thin. Somebody breaks through and is pulled out, frozen to the bone. The council
//    may have the ice staked out. God mode: `thin_ice` and `first_snow`.
import type { WinterView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import { Rng, clamp } from "./rng.ts";
import { freeSpot } from "./platz.ts";
import { T } from "./text/winter.ts";

export const WINTER = { from: 274, to: 356, men: 5, man: 0.3, sled: 0.2, skate: 0.28, slope: 26, rink: [284, 352] as const, people: 25, w: 7, h: 4, market: 336, days: 3, crowd: 50, stand: 1.1, ice: 0.02, stakes: 30, race: 1 };
interface Man { x: number; y: number; by: string; day: number; hat: number }
export interface WinterSave { v: 1; men: Man[]; rink?: { x: number; y: number; year: number }; market?: number; year: number; champion?: string; built: number; saved: number; stakes: number; last: number; snow: number }

export class Winter {
  men: Man[] = []; rink?: WinterSave["rink"]; /** first day of the winter market */ market?: number; champion?: string; built = 0; saved = 0; /** the ice is staked out until this day */ stakes = 0; /** a day of snow sent from above: until this day */ snow = 0;
  private year = -1; private last = -999; private hills?: { n: number; day: number; L: { x: number; y: number }[] }; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 419 + 3 + Math.floor(this.s.T)); }
  save(): WinterSave { return { v: 1, men: this.men, rink: this.rink, market: this.market, year: this.year, champion: this.champion, built: this.built, saved: this.saved, stakes: this.stakes, last: this.last, snow: this.snow }; }
  load(d?: WinterSave) { this.men = d?.men ?? []; this.rink = d?.rink; this.market = d?.market; this.year = d?.year ?? -1; this.champion = d?.champion; this.built = d?.built ?? 0; this.saved = d?.saved ?? 0; this.stakes = d?.stakes ?? 0; this.last = d?.last ?? -999; this.snow = d?.snow ?? 0; this.reseed(); }
  private doy() { return this.s.dayAbs() % 360; }
  /** is there snow to play in? */
  cold() { const d = this.doy(); return (d >= WINTER.from && d <= WINTER.to) || this.s.dayAbs() < this.snow; }
  marketDay() { const d = this.s.dayAbs(); return this.market !== undefined && d >= this.market && d < this.market + WINTER.days; }
  /** nobody builds or plants on the ice rink */
  at(x: number, y: number) { const o = this.rink; return !!o && x >= o.x && y >= o.y && x < o.x + WINTER.w && y < o.y + WINTER.h; }
  keep(): [number, number, number, number] | undefined { const o = this.rink; return o && [o.x - 1, o.y - 1, WINTER.w + 2, WINTER.h + 2]; }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(), doy = d % 360, y = Math.floor(d / 360), n = s.reife.people();
    if (!this.cold()) { if (this.men.length) { const m = this.men[0]!; s.addChron("event", T.melt(m.by, this.men.length), [], 0); this.men = []; } this.rink = undefined; this.market = undefined; return; }
    if (!this.rink && doy >= WINTER.rink[0] && doy < WINTER.rink[1] - 20 && n >= WINTER.people) { const p = freeSpot(s, WINTER.w, WINTER.h, s.entw.center(), 5, 42); if (p) { this.rink = { ...p, year: y }; const k = s.living().filter((a) => s.age(a) >= 9 && s.age(a) < 16), a = k.length ? r.pick(k) : undefined; s.story("winter_eis", 200, "event", T.rink(a?.info.name ?? T.somebody), a ? [a.info.id] : [], 0); } }
    if (doy === WINTER.market && this.year !== y && n >= WINTER.crowd && !s.krank.quarantine && !s.land.ration && !s.krieg.on()) { this.year = y; this.market = d; s.festivalUntil = Math.max(s.festivalUntil, s.T + 20 * 60); s.addChron("festival", T.market(!!s.keller.barrels.length), [], 0); }
    if (this.marketDay()) this.marketNight(d - this.market!); const lv = s.reife.level("ice"); if (lv > 0 && doy > 280 && d - this.last > 12 && r.chance(WINTER.ice * lv * (this.stakes > d ? 0.25 : 1) * (doy > 335 ? 1.6 : 1))) this.breakIn();
  }
  private marketNight(k: number) {
    const s = this.s, r = this.r, L = s.living().filter((a) => !s.entw.isVisitor(a) && !a.inside?.startsWith("@")); s.treasury += Math.round(L.length * WINTER.stand * 0.33 + s.nachbarn.towns.length * 4); for (const a of L) { s.life.addJoy(a, s.age(a) < 15 ? 0.03 : 0.012); if (["potter", "weaver", "carpenter", "smith", "baker", "glassmaker", "tailor"].includes(a.info.job)) a.coins += r.range(2, 5); }
    if (k !== WINTER.race || !this.rink) return; const R = L.filter((a) => s.age(a) >= 12 && s.age(a) < 60 && !s.krank.of(a) && !s.heiler.hurts[a.info.id]); if (R.length < 3) return; const a = r.weighted(R, (x) => 0.2 + x.info.temperament.stubbornness + (s.age(x) < 30 ? 0.5 : 0)), b = r.pick(R.filter((x) => x !== a)); this.champion = a.info.name; a.coins += 10; s.life.addJoy(a, 0.12); s.setEmotion(a, "joy", 1); s.drama.addRep(a, 0.08); s.remember(a, T.raceMem); s.addChron("festival", r.pick(T.race)(a.info.name, b.info.name), [a.info.id, b.info.id], 0);
  }
  // ------------------------------------------------------------ hardship
  private breakIn() {
    const s = this.s, r = this.r; this.last = s.dayAbs(); const L = s.living().filter((a) => s.age(a) >= 7 && s.age(a) < 65 && !a.inside?.startsWith("@") && !s.entw.isVisitor(a) && !s.krank.of(a)); if (L.length < 2) return; const a = r.weighted(L, (x) => 0.2 + (1 - x.info.temperament.anxiety) + (s.age(x) < 16 ? 0.7 : 0)), H = L.filter((x) => x !== a && s.age(x) >= 14); if (!H.length) return; const b = r.weighted(H, (x) => 0.1 + x.info.conscience + Math.max(0, a.rel[x.info.id] ?? 0));
    this.saved++; s.setEmotion(a, "fear", 1); s.life.addJoy(a, -0.04); s.krank.infect(a, r.chance(0.25 * s.reife.level("ice")) ? "fever" : "cold"); s.setRel(a, b, (a.rel[b.info.id] ?? 0) + 0.3); s.setRel(b, a, (b.rel[a.info.id] ?? 0) + 0.15); s.drama.addRep(b, 0.12); s.remember(a, T.iceMem(b.info.name)); s.addChron("event", r.pick(T.ice)(a.info.name, b.info.name), [a.info.id, b.info.id], 0); if (this.stakes <= s.dayAbs() && !s.drama.hasMotion("eis_wache")) s.drama.motion({ kind: "ext", ext: "eis_wache", prio: 5 });
  }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.eis_wache = { text: () => T.motion(WINTER.stakes), lean: (a) => a.info.temperament.anxiety * 0.6 + (s.living().some((x) => x.info.homeId === a.info.homeId && s.age(x) < 14) ? 0.3 : 0) - 0.15, apply: (_q, pass) => { if (!pass || s.treasury < WINTER.stakes) return T.motionNo; s.treasury -= WINTER.stakes; this.stakes = s.dayAbs() + 720; return T.motionYes; } };
  }
  private slope(c: { x: number; y: number }) { const s = this.s, d = s.dayAbs(); if (this.hills?.day !== d) this.hills = { n: 0, day: d, L: s.tiles.hills.filter((p) => { const q = s.entw.center(); return Math.hypot(p.x - q.x, p.y - q.y) < WINTER.slope + 14; }) }; return this.hills.L.filter((p) => Math.hypot(p.x - c.x, p.y - c.y) < WINTER.slope); }
  /** sim.decide: out into the snow */
  freeTime(a: Agent): boolean {
    if (!this.cold()) return false; const s = this.s, r = this.r, h = s.hour(), g = s.age(a), kid = g < 15; if (g < 5 || g > 70 || h < 9 || h >= (kid ? 18 : 20) || s.krank.of(a) || s.heiler.hurts[a.info.id] || s.stormUntil > s.T || s.entw.isVisitor(a)) return false; const { outside, home } = s.taskHelpers(a), fun = kid ? 1 : 0.25 + a.info.temperament.sociability * 0.3, joy = (n: number) => (x: Agent) => { s.life.addJoy(x, n); x.needs.social = Math.max(0, x.needs.social - 0.15); x.needs.curiosity = Math.max(0, x.needs.curiosity - 0.1); };
    if (this.marketDay() && r.chance(0.5)) { s.assign(a, outside(s.tiles.plaza, r.chance(0.35) ? "talking" : "idle", r.range(40, 90), T.marketWalk, r.pick(kid ? T.marketKid : T.marketDo), { kind: "wintermarkt", onDone: joy(0.012) })); return true; }
    if (kid && this.men.length < WINTER.men && r.chance(WINTER.man)) { const p = freeSpot(s, 1, 1, home.door, 2, 9, () => r.range(0, 2)); if (p && !this.men.some((m) => Math.hypot(m.x - p.x, m.y - p.y) < 2)) { s.assign(a, outside(s.neighbourTiles(p, 1), "working", r.range(40, 70), T.manWalk, r.pick(T.manDo), { kind: "schneemann", onDone: (x) => { if (!this.cold() || this.men.length >= WINTER.men || this.men.some((m) => m.x === p.x && m.y === p.y)) return; this.men.push({ ...p, by: x.info.name, day: s.dayAbs(), hat: r.int(0, 3) }); this.built++; joy(0.03)(x); s.story("winter_mann", 60, "misc", r.pick(T.man)(x.info.name), [x.info.id], 0); } })); return true; } }
    const o = this.rink; if (o && r.chance(WINTER.skate * fun)) { const L: { x: number; y: number }[] = []; for (let y = 0; y < WINTER.h; y++) for (let x = 0; x < WINTER.w; x++) L.push({ x: o.x + x, y: o.y + y }); s.assign(a, outside(L, "idle", r.range(40, 80), T.skateWalk, r.pick(kid ? T.skateKid : T.skate), { kind: "eislauf", onDone: joy(0.018) })); return true; }
    if (r.chance(WINTER.sled * fun)) { const L = this.slope(home.door); if (L.length > 3) { s.assign(a, outside(L, "idle", r.range(40, 80), T.sledWalk, r.pick(T.sled), { kind: "rodeln", onDone: joy(0.018) })); return true; } }
    return false;
  }
  god(ev: "thin_ice" | "first_snow") {
    const s = this.s; if (ev === "thin_ice") { if (s.season() === "winter") this.breakIn(); else s.addChron("event", T.warmIce, [], 0); return; } const summer = s.season() !== "winter"; this.snow = s.dayAbs() + 2; for (const a of s.living()) s.life.addJoy(a, s.age(a) < 15 ? 0.06 : 0.025); s.addChron("festival", summer ? T.wrongSnow : T.snowDay, [], 0);
  }
  notes(a: Agent): string[] { return [...(a.info.name === this.champion ? [T.note] : []), ...(this.men.some((m) => m.by === a.info.name) ? [T.noteMan] : [])]; }
  view(): WinterView | undefined {
    if (!this.cold()) return undefined; const o = this.rink, s = this.s, who = (k: string) => s.living().filter((a) => a.task?.kind === k && a.phase === "do").slice(0, 12).map((a) => a.info.id), sled = who("rodeln"), skate = who("eislauf");
    return { men: this.men.map((m) => ({ x: m.x, y: m.y, by: m.by, hat: m.hat })), ...(o ? { rink: { x: o.x, y: o.y, w: WINTER.w, h: WINTER.h } } : {}), ...(this.marketDay() ? { market: s.dayAbs() - this.market! + 1 } : {}), ...(sled.length ? { sled } : {}), ...(skate.length ? { skate } : {}), ...(this.champion ? { champion: this.champion } : {}), ...(this.saved ? { saved: this.saved } : {}), ...(this.stakes > s.dayAbs() ? { stakes: true as const } : {}), ...(s.season() !== "winter" ? { odd: true as const } : {}) };
  }
}
