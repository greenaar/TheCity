// [Desert] An oasis, a buried city, nights under the stars, and sandstorms (server/wueste.ts, class Wueste, sim.wueste). Needs open desert sand the village knows.
//  • Oasis (30 people): a pool with palms between the dunes. People rest there on warm days; in autumn dates are picked.
//  • Buried city (60 people): the wind lays bare the top of a wall. People dig, six finds, one after the other, until a street lies open.
//  • Camp under the stars (40 people, an oasis): on clear warm evenings some take a blanket out to the oasis and count shooting stars together.
//  • Hardship, gate "sandstorm" (reife.ts): a wall of sand for some hours. Sand lies on the beds for ten days and part of the dig is covered again. The council may plant a
//    hedge of tamarisks as a windbreak. God mode: `sandstorm` and `lost_city`. Laws: `wuestenglas` (pure sand makes clear glass), `luftspiegel` (hot air bends the light).
import { DAYS_PER_YEAR, type DesertView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { landOfTile } from "../shared/landscape.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/wueste.ts";

export const WUESTE = { sand: 40, reach: 75, oasis: { people: 30, chance: 0.07, far: 7, look: 0.03 }, dates: { from: 215, to: 262, each: 5, look: 0.08, most: 60 }, city: { people: 60, chance: 0.02, far: 9, work: 900, finds: 6, coins: 28, crew: 7, look: 0.08 }, camp: { people: 40, from: 70, to: 262, chance: 0.35, look: 0.12, most: 12 }, storm: { chance: 0.016, pause: 50, hours: [3, 7] as const, dust: 10, price: 50, safe: 0.25, cover: 0.5 } };
type P = { x: number; y: number };
export interface WuesteSave { v: 1; oasis?: P & { since: number }; picked: number; left: number; city?: P & { since: number; done: number; finds: number }; camp: number; nights: number; blow: number; storms: number; last: number; dust: number; hedge?: P[]; met?: boolean }

export class Wueste {
  oasis?: WuesteSave["oasis"]; /** dates picked in all */ picked = 0; /** still on the palms this year */ private left = 0; city?: WuesteSave["city"]; /** day of the next night outside */ private camp = -1; nights = 0; /** the storm blows until (sim minutes) */ blow = -1; storms = 0; private last = -999; private dust = -1; /** the planted windbreak */ hedge?: P[]; private met = false;
  private r = new Rng(1); private registered = false; private cache?: { day: number; w: number; L: P[] }; private went = -1; private seen = new Set<string>();
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 523 + 71 + Math.floor(this.s.T)); }
  save(): WuesteSave { return { v: 1, oasis: this.oasis, picked: this.picked, left: this.left, city: this.city, camp: this.camp, nights: this.nights, blow: this.blow, storms: this.storms, last: this.last, dust: this.dust, hedge: this.hedge, met: this.met }; }
  load(d?: WuesteSave) { this.oasis = d?.oasis; this.picked = d?.picked ?? 0; this.left = d?.left ?? 0; this.city = d?.city; this.camp = d?.camp ?? -1; this.nights = d?.nights ?? 0; this.blow = d?.blow ?? -1; this.storms = d?.storms ?? 0; this.last = d?.last ?? -999; this.dust = d?.dust ?? -1; this.hedge = d?.hedge; this.met = d?.met ?? false; this.cache = undefined; this.went = -1; this.seen.clear(); this.reseed(); }
  mods(): Partial<Record<Lever, number>>[] { return [...(this.dust >= this.s.dayAbs() ? [{ feld: 0.95 }] : []), ...(this.blowing() ? [{ weg: 0.85 }] : []), ...(this.city && this.city.finds >= WUESTE.city.finds ? [{ zuzug: 1.05 }] : [])]; }
  blowing() { return this.blow > this.s.T; }

  // ------------------------------------------------------------ places
  /** open desert sand that people know, worked out once a day */
  private sand(): P[] {
    const s = this.s, m = s.map, W = m.width, d = s.dayAbs(); if (this.cache && this.cache.day === d && this.cache.w === W) return this.cache.L; const L: P[] = [], c = this.center();
    if (m.land === "desert" || m.zones) for (let y = 2; y < m.height - 2; y++) for (let x = 2; x < W - 2; x++) { const i = y * W + x; if (m.terrain[i] === "sand" && Math.hypot(x - c.x, y - c.y) <= WUESTE.reach && s.land.isKnown(i) && landOfTile(m, i) === "desert") L.push({ x, y }); } this.cache = { day: d, w: W, L }; return L;
  }
  private center() { return this.s.tiles.plaza[0] ?? { x: 26, y: 22 }; }
  here() { return this.sand().length >= WUESTE.sand; }
  /** a spot with sand all round it, away from houses, roads and the other place */
  private spot(far: number): P | undefined {
    const s = this.s, m = s.map, W = m.width, c = this.center(), L = this.sand().filter((p) => { for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const k = (p.y + j) * W + p.x + i; if (!["sand", "grass", "meadow"].includes(m.terrain[k] ?? "") || s.blocked[k]) return false; } return ![this.oasis, this.city].some((o) => o && Math.hypot(o.x - p.x, o.y - p.y) < 9) && !s.buildings.some((b) => Math.hypot(b.x + b.w / 2 - p.x, b.y + b.h / 2 - p.y) < far); });
    if (!L.length) return undefined; L.sort((a, b) => Math.hypot(a.x - c.x, a.y - c.y) - Math.hypot(b.x - c.x, b.y - c.y)); const p = this.r.pick(L.slice(0, Math.max(1, Math.ceil(L.length * 0.3)))); return { x: p.x, y: p.y };
  }
  private season(doy: number) { return doy >= WUESTE.dates.from && doy < WUESTE.dates.to; }

  daily() {
    this.register(); if (!this.here()) return; const s = this.s, r = this.r, d = s.dayAbs(), doy = d % DAYS_PER_YEAR, n = s.reife.people(), O = WUESTE.oasis, C = WUESTE.city, S = WUESTE.storm;
    if (!this.met) { this.met = true; s.addChron("event", s.chronist.say("wueste", T.desert), [], 0); } if (s.economy.g.sand < 30) s.economy.add("sand", 2);
    if (!this.oasis && n >= O.people && r.chance(O.chance)) this.settle(); if (this.oasis && doy === WUESTE.dates.from) { this.left = WUESTE.dates.most; s.addChron("event", s.chronist.say("datteln", T.dates), [], 0); } if (!this.season(doy)) this.left = 0;
    if (!this.city && n >= C.people && r.chance(C.chance)) this.uncover();
    if (this.oasis && n >= WUESTE.camp.people && doy >= WUESTE.camp.from && doy < WUESTE.camp.to && !this.blowing() && s.stormUntil <= s.T && r.chance(WUESTE.camp.chance)) { this.camp = d; this.seen.clear(); this.nights++; }
    const lv = s.reife.level("sandstorm") * (this.hedge ? S.safe : 1); if (lv > 0 && d - this.last > S.pause && s.season() !== "winter" && r.chance(S.chance * lv)) this.storm();
  }
  private settle(): boolean { const s = this.s, at = this.spot(WUESTE.oasis.far); if (!at) return false; this.oasis = { ...at, since: s.dayAbs() }; if (this.season(s.dayAbs() % DAYS_PER_YEAR)) this.left = WUESTE.dates.most; s.addChron("event", s.chronist.say("oase", T.oasis), [], 4); return true; }
  private uncover(): boolean { const s = this.s, at = this.spot(WUESTE.city.far); if (!at) return false; this.city = { ...at, since: s.dayAbs(), done: 0, finds: 0 }; s.addChron("event", s.chronist.say("wuestenstadt", T.city), [], 4); return true; }
  private dig(a: Agent, min: number) {
    const s = this.s, c = this.city, C = WUESTE.city; if (!c || c.finds >= C.finds) return; c.done += min; if (c.done < C.work) return; c.done = 0; const i = c.finds++; s.treasury += C.coins; a.coins += 6; s.life.addJoy(a, 0.06); s.drama.addRep(a, 0.03); s.addChron("event", T.finds[i]!(a.info.name), [a.info.id], 4);
    if (c.finds >= C.finds) { for (const x of s.living()) s.life.addJoy(x, 0.02); s.addChron("festival", T.street, [], 0); }
  }
  private storm(): boolean {
    const s = this.s, S = WUESTE.storm, k = this.hedge ? 0.4 : 1; this.blow = s.T + Math.round(this.r.range(S.hours[0], S.hours[1]) * 60 * k); this.last = s.dayAbs(); this.storms++; this.dust = this.last + Math.round(S.dust * k); if (this.camp === this.last) this.camp = -1; const c = this.city; if (c && c.finds < WUESTE.city.finds) c.done *= 1 - S.cover * k; for (const a of s.living()) if (!a.inside) s.setEmotion(a, "fear", 0.4);
    s.addChron("event", s.chronist.say("sandsturm", T.storm), [], 4); if (!this.hedge && !s.drama.hasMotion("wueste_hecke")) s.drama.motion({ kind: "ext", ext: "wueste_hecke", prio: 3 }); return true;
  }
  /** where the sand begins, on the side of the houses */
  private plant() { const s = this.s, c = this.center(), W = s.map.width, D = (p: P) => Math.hypot(p.x - c.x, p.y - c.y), L = this.sand().filter((p) => !s.blocked[p.y * W + p.x] && ![this.oasis, this.city].some((o) => o && Math.hypot(o.x - p.x, o.y - p.y) < 3) && !s.buildings.some((b) => p.x > b.x - 3 && p.x < b.x + b.w + 2 && p.y > b.y - 3 && p.y < b.y + b.h + 2)).sort((a, b) => D(a) - D(b)), q = L[0]; this.hedge = q ? L.filter((p) => Math.hypot(p.x - q.x, p.y - q.y) < 9 && D(p) < D(q) + 2.2).slice(0, 14).map((p) => ({ x: p.x, y: p.y })) : []; }
  private register() { if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s, c = WUESTE.storm.price; s.drama.extMotions.wueste_hecke = { text: () => T.motion(c), lean: (a) => a.info.conscience * 0.4 + a.info.temperament.anxiety * 0.3 + (["farmer", "healer"].includes(a.info.job) ? 0.25 : 0) + (s.treasury > c * 2.5 ? 0.05 : -0.35) - 0.1, apply: (_q, pass) => { if (!pass || s.treasury < c) return T.motionNo; s.treasury -= c; this.plant(); return T.motionYes; } }; }

  /** sim.decide, before work: digs, picks dates, rests at the pool, lies under the stars */
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, h = s.hour(), age = s.age(a), d = s.dayAbs(), O = this.oasis, C = this.city; if ((!O && !C) || h < 7 || h > 22.5 || this.blowing() || s.stormUntil > s.T || age < 6 || s.krank.of(a) || s.krank.quarantine || s.entw.isVisitor(a) || a.inside?.startsWith("@")) return false;
    const { outside } = s.taskHelpers(a), busy = (k: string) => s.living().filter((x) => x.task?.kind === k).length, near = (p: P, q: number) => Math.hypot(p.x - a.x, p.y - a.y) < q, doy = d % DAYS_PER_YEAR;
    if (O && this.camp === d && h >= 19.5 && h < 22 && age >= 12 && !this.seen.has(a.info.id) && near(O, 60) && r.chance(WUESTE.camp.look) && busy("sternlager") < WUESTE.camp.most) { const L = s.neighbourTiles(O, 3); if (L.length) { this.seen.add(a.info.id); s.assign(a, outside(L, "idle", r.range(90, 170), T.campWalk, r.pick(T.campDo), { kind: "sternlager", onDone: (x) => this.stars(x) })); return true; } }
    if (h > 18.5 || a.workId && s.workHours(a).inWork && !r.chance(0.12)) return false;
    if (C && C.finds < WUESTE.city.finds && age >= 14 && age < 66 && near(C, 60) && busy("wuestengrabung") < WUESTE.city.crew && r.chance(WUESTE.city.look * (0.5 + a.info.temperament.curiosity))) { const L = s.neighbourTiles(C, 2), min = r.range(50, 100); if (L.length) { s.assign(a, outside(L, "working", min, T.digWalk, r.pick(T.digDo), { kind: "wuestengrabung", carryDo: "tools", onDone: (x) => this.dig(x, min) })); return true; } }
    if (!O || !near(O, 60) || a.workId && s.workHours(a).inWork) return false; const L = s.neighbourTiles(O, 2); if (!L.length) return false;
    if (this.season(doy) && this.left > 0 && r.chance(WUESTE.dates.look)) { s.assign(a, outside(L, "working", r.range(40, 70), T.dateWalk, r.pick(T.dateDo), { kind: "datteln", onDone: (x) => { const n = Math.min(this.left, WUESTE.dates.each); this.left -= n; this.picked += n; s.economy.add("obst", n); s.life.addJoy(x, 0.03); } })); return true; }
    if (s.season() === "winter" || this.went === d && busy("oase") > 5 || !r.chance(WUESTE.oasis.look)) return false; this.went = d; s.assign(a, outside(L, "idle", r.range(40, 90), T.poolWalk, r.pick(T.poolDo), { kind: "oase", onDone: (x) => { s.life.addJoy(x, 0.04); x.needs.curiosity = clamp(x.needs.curiosity - 0.3); } })); return true;
  }
  private stars(a: Agent) { const s = this.s, O = this.oasis; s.life.addJoy(a, 0.05); a.needs.social = clamp(a.needs.social - 0.4); a.needs.curiosity = clamp(a.needs.curiosity - 0.4); if (O) for (const x of s.living()) if (x !== a && x.task?.kind === "sternlager" && Math.hypot(x.x - O.x, x.y - O.y) < 6) s.setRel(a, x, (a.rel[x.info.id] ?? 0) + 0.03); s.remember(a, T.memStars); if (this.r.chance(0.12)) s.story("sternlager", 30, "misc", s.chronist.say("sternlager", T.wish.map((f) => f(a.info.name))), [a.info.id], 0); }
  god(ev: "sandstorm" | "lost_city") {
    const s = this.s; if (ev === "sandstorm") { if (this.here()) this.storm(); else s.addChron("event", T.farStorm, [], 0); return; }
    if (!this.here() || !this.city && !this.uncover()) { s.addChron("event", T.farCity, [], 0); return; } const c = this.city!, a = s.living().find((x) => s.age(x) > 16); if (a && c.finds < WUESTE.city.finds) { c.done = WUESTE.city.work; this.dig(a, 0); } else s.addChron("event", T.quiet, [], 0);
  }
  view(): DesertView | undefined {
    if (!this.here() && !this.oasis && !this.city) return undefined; const s = this.s, d = s.dayAbs(), two = (p: P): [number, number] => [p.x, p.y];
    return { ...(this.oasis ? { oasis: two(this.oasis) } : {}), ...(this.left > 0 ? { ripe: this.left } : {}), ...(this.picked ? { picked: this.picked } : {}), ...(this.city ? { city: two(this.city), finds: this.city.finds, of: WUESTE.city.finds } : {}), ...(this.camp === d && s.hour() >= 19 ? { camp: true as const } : {}), ...(this.nights ? { nights: this.nights } : {}), ...(this.blowing() ? { storm: true as const } : {}), ...(this.dust >= d ? { dust: true as const } : {}), ...(this.hedge ? { hedge: this.hedge.map(two) } : {}) };
  }
}
