// [Palm house] Somewhere it is always summer (server/palmenhaus.ts, class Palmenhaus, sim.palmenhaus).
//  • Project `palmenhaus` (110 people, needs glass that keeps the warmth): a tall house of glass. Plants come from far away, one after the other,
//    people pay a coin to be warm in winter, and a few times a year the queen of the night opens, for one night only.
//  • Hardship, gate "vine" (reife.ts): one plant takes over. It climbs out through the roof and across the street until enough people have cut it back. The
//    council may keep a goat. God mode: `vine_takes_over` and `night_bloom`.
import type { PalmView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { alive, choose } from "./amt.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/palmenhaus.ts";

export const PALME = { every: [18, 40] as const, open: [9, 18.5] as const, price: 1, bloom: [45, 90] as const, night: [20, 23.5] as const, bad: 0.012, pause: 55, safe: 0.12, cost: 60, work: 800, days: 11, tiles: 12, guests: 10 };
export interface PalmeSave { v: 1; who?: string; kinds: number[]; next: number; bloom: number; on?: number; visits: number; vine?: { tiles: [number, number][]; done: number; since: number }; vines: number; goat?: boolean; last: number }

export class Palmenhaus {
  who?: string; /** which plants are there */ kinds: number[] = []; private next = -1; private bloom = -1; /** the night of the flower */ on?: number; visits = 0; vine?: PalmeSave["vine"]; vines = 0; goat = false; private last = -999; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 977 + 101 + Math.floor(this.s.T)); }
  save(): PalmeSave { return { v: 1, who: this.who, kinds: this.kinds, next: this.next, bloom: this.bloom, on: this.on, visits: this.visits, vine: this.vine, vines: this.vines, goat: this.goat, last: this.last }; }
  load(d?: PalmeSave) { this.who = d?.who; this.kinds = d?.kinds ?? []; this.next = d?.next ?? -1; this.bloom = d?.bloom ?? -1; this.on = d?.on; this.visits = d?.visits ?? 0; this.vine = d?.vine; this.vines = d?.vines ?? 0; this.goat = d?.goat ?? false; this.last = d?.last ?? -999; this.reseed(); }
  house() { return this.s.buildings.find((b) => b.kind === "palmenhaus" && b.construction === undefined); }
  mods(): Partial<Record<Lever, number>>[] { return this.house() && alive(this.s, this.who) ? [{ laune: this.s.season() === "winter" ? 0.008 : 0.004, zuzug: 1.02 }] : []; }
  private tonight() { return this.on === this.s.dayAbs(); }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(); if (!this.house()) return; let a = alive(s, this.who); if (a && s.age(a) > 74) a = undefined;
    if (!a) { a = choose(s, r, (x) => x.info.temperament.curiosity * 0.4 + x.info.conscience * 0.3 - x.info.temperament.sociability * 0.1, ["farmer", "scholar"], [20, 64]); if (!a) return; const was = this.who; this.who = a.info.id; s.life.addJoy(a, 0.1); if (!was) { this.kinds = [0, 1]; this.next = d + 12; this.bloom = d + 25; } s.addChron("event", (was ? T.heir : T.first)(a.info.name), [a.info.id], 0); }
    if (d >= this.next) { this.next = d + r.int(...PALME.every); const L = T.plants.map((_, i) => i).filter((i) => !this.kinds.includes(i)); if (L.length) { const k = r.pick(L); this.kinds.push(k); s.life.addJoy(a, 0.04); s.addChron("event", s.chronist.say("palme_neu", T.fresh.map((f) => f(T.plants[k]!, a!.info.name))), [a.info.id], 0); } }
    if (this.on !== undefined && this.on < d) this.on = undefined; if (d >= this.bloom && !this.vine && s.stormUntil <= s.T && !s.krank.quarantine) { this.bloom = d + r.int(...PALME.bloom); this.flower(); }
    if (this.vine && (this.vine.done >= PALME.work || d - this.vine.since >= PALME.days)) { const n = Math.max(1, d - this.vine.since); this.vine = undefined; s.addChron("event", s.chronist.say("palme_frei", T.cut.map((f) => f(n))), [], 0); }
    const lv = s.reife.level("vine") * (this.goat ? PALME.safe : 1); if (!this.vine && lv > 0 && this.kinds.length > 2 && s.season() !== "winter" && d - this.last > PALME.pause && r.chance(PALME.bad * lv)) this.grow();
  }
  private flower() { const s = this.s, a = alive(s, this.who); this.on = s.dayAbs(); s.addChron("festival", s.chronist.say("palme_nacht", T.bloom.map((f) => f(a?.info.name ?? T.somebody))), a ? [a.info.id] : [], 0); }
  // ------------------------------------------------------------ hardship
  private grow(): boolean {
    const s = this.s, b = this.house(), m = s.map, W = m.width; if (!b || this.vine) return false; const free = (x: number, y: number) => x > 0 && y > 0 && x < W - 1 && y < m.height - 1 && m.terrain[y * W + x] !== "water" && !s.buildings.some((q) => q !== b && x >= q.x && x < q.x + q.w && y >= q.y && y < q.y + q.h), dist = (x: number, y: number) => Math.max(b.x - x, x - b.x - b.w + 1, b.y - y, y - b.y - b.h + 1), T0: [number, number][] = [];
    for (let y = b.y - 3; y < b.y + b.h + 3; y++) for (let x = b.x - 3; x < b.x + b.w + 3; x++) if (dist(x, y) > 0 && free(x, y)) T0.push([x, y]); if (!T0.length) return false; T0.sort((p, q) => dist(...p) * 2 + Math.hypot(p[0] - b.door.x, p[1] - b.door.y) - dist(...q) * 2 - Math.hypot(q[0] - b.door.x, q[1] - b.door.y));
    this.last = s.dayAbs(); this.vines++; this.on = undefined; this.vine = { tiles: T0.slice(0, PALME.tiles), done: 0, since: s.dayAbs() }; const a = alive(s, this.who); if (a) { s.setEmotion(a, "fear", 0.4); s.life.addJoy(a, -0.03); }
    s.addChron("event", s.chronist.say("palme_wild", T.wild.map((f) => f(a?.info.name ?? T.somebody))), a ? [a.info.id] : [], 0); if (!this.goat && !s.drama.hasMotion("palme_ziege")) s.drama.motion({ kind: "ext", ext: "palme_ziege", prio: 4 }); return true;
  }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.palme_ziege = { text: () => T.motion(PALME.cost), lean: (a) => a.info.temperament.sociability * 0.2 + a.info.temperament.anxiety * 0.3 + (["farmer", "hunter"].includes(a.info.job) ? 0.3 : 0) + (s.treasury > 200 ? 0.1 : -0.3), apply: (_q, pass) => { if (!pass || s.treasury < PALME.cost) return T.motionNo; s.treasury -= PALME.cost; this.goat = true; return T.motionYes; } };
  }
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, b = this.house(), h = s.hour(), age = s.age(a); if (!b || age < 4 || s.krank.of(a) || s.entw.isVisitor(a) || !alive(s, this.who)) return false; const { inside, outside } = s.taskHelpers(a), me = a.info.id, V = this.vine, night = this.tonight() && h >= PALME.night[0] - 0.5 && h < PALME.night[1] - 0.5;
    if (V && h >= 7 && h < 20 && s.stormUntil <= s.T && age >= 12 && (me === this.who || r.chance(0.08)) && s.living().filter((x) => x.task?.kind === "ranke").length < 12) { const L = V.tiles.map(([x, y]) => ({ x, y })).filter((p) => s.walkable(p.y * s.map.width + p.x)), dur = r.range(30, 70); s.assign(a, outside(L.length ? L : s.neighbourTiles(b.door, 2), "working", dur, T.cutWalk, r.pick(T.cutting), { kind: "ranke", carryDo: "tools", onDone: (x) => { if (this.vine) this.vine.done += dur; s.life.addJoy(x, 0.005); } })); return true; }
    if (me === this.who) { if (h < 7 || h > (s.isSunday() ? 10 : 17) || !r.chance(0.8)) return false; s.assign(a, inside(b, "working", r.range(60, 130), T.workWalk, r.pick(T.work), { kind: "palmenhaus" })); return true; }
    if (night) { if (age < 8 || !r.chance(0.3) || s.living().filter((x) => x.task?.kind === "nachtblume").length >= 26) return false; const go = r.chance(0.5) ? inside : undefined, x0 = { kind: "nachtblume", onDone: (x: Agent) => { this.visits++; s.life.addJoy(x, 0.035); x.needs.social = clamp(x.needs.social - 0.3); x.needs.curiosity = clamp(x.needs.curiosity - 0.3); } }, dur = r.range(35, 80); s.assign(a, go ? go(b, "idle", dur, T.nightWalk, r.pick(T.night), x0) : outside(s.neighbourTiles(b.door, 2), "idle", dur, T.nightWalk, r.pick(T.queue), x0)); return true; }
    const cold = s.season() === "winter"; if (h < PALME.open[0] || h > PALME.open[1] - 0.7 || V || a.coins < PALME.price * 5 && age >= 14 || !r.chance((cold ? 0.07 : 0.03) + (s.isSunday() ? 0.03 : 0)) || s.living().filter((x) => x.task?.kind === "palmenbesuch").length >= PALME.guests) return false; const k = r.pick(this.kinds.length ? this.kinds : [0]);
    s.assign(a, inside(b, "idle", r.range(25, 60), T.walk, r.pick(cold ? T.warm : T.look)(T.plants[k]!), { kind: "palmenbesuch", onDone: (x) => { this.visits++; if (s.age(x) >= 14) { const p = Math.min(Math.max(0, x.coins), PALME.price); x.coins -= p; s.treasury += p; } s.life.addJoy(x, cold ? 0.025 : 0.015); x.needs.curiosity = clamp(x.needs.curiosity - 0.35); } })); return true;
  }
  god(ev: "vine_takes_over" | "night_bloom") { const s = this.s; if (ev === "vine_takes_over") { if (!this.grow()) s.addChron("event", this.vine ? T.more : T.ivy, [], 0); return; } if (this.house()) { this.vine = undefined; if (s.hour() < 22) this.flower(); else s.addChron("festival", T.lateBloom, [], 0); } else s.addChron("festival", T.daisy, [], 0); for (const a of s.living()) s.life.addJoy(a, 0.02); }
  notes(a: Agent): string[] { return a.info.id === this.who && this.house() ? [T.note] : []; }
  view(): PalmView | undefined { if (!this.house()) return undefined; const s = this.s, V = this.vine, h = s.hour(), k = this.kinds.at(-1); return { who: alive(s, this.who)?.info.name, kinds: this.kinds.length, visits: this.visits, ...(k !== undefined ? { last: T.plants[k]! } : {}), ...(this.tonight() && h < PALME.night[1] ? { bloom: (h >= PALME.night[0] ? 2 : 1) as 1 | 2 } : {}), ...(V ? { vine: { tiles: V.tiles, pct: Math.min(99, Math.round(V.done / PALME.work * 100)) } } : {}), ...(this.goat ? { goat: true as const } : {}), ...(this.vines ? { vines: this.vines } : {}) }; }
}
