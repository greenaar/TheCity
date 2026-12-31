// [Mountains] Eagles, an ice cave, an aqueduct, falling rocks (server/gebirge.ts, class Gebirge, sim.gebirge). Needs rock the village knows.
//  • Eagles (30 people): a pair builds a nest on a rock, best of all in the mountains. Eggs in spring, a chick in summer, and in autumn it flies.
//  • Ice cave (55 people): explorers find a cave whose ice never melts. In summer people walk up to see it, and what spoils quickly is stored there.
//  • Project `aquaedukt` (110 people, after the waterworks): arches that carry water from the rock to the houses.
//  • Hardship, gate "rockfall" (reife.ts): stones come down on a road beside the rock. Carts take the long way until they are cleared. The council may hang up nets.
//    God mode: `rocks_fall` and `eagle_year`. Law `steinschlag`: frost loosens the rock, and people look up in time.
import { DAYS_PER_YEAR, type MountainView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { landOfTile } from "../shared/landscape.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/gebirge.ts";

export const BERG = { nest: { people: 30, chance: 0.05, far: 7, look: 0.02 }, cave: { people: 55, chance: 0.04, from: 90, to: 260, look: 0.035, keep: 0.95 }, arch: { step: 1, most: 34 }, fall: { chance: 0.014, thaw: 2.5, pause: 70, stones: [3, 7] as const, work: 260, crew: 8, price: 45, safe: 0.15, reach: 4 } };
type P = { x: number; y: number };
export interface GebirgeSave { v: 1; nest?: P & { since: number; chick?: number; year: number }; flown: number; cave?: P & { since: number }; guests: number; fall?: { L: P[]; day: number; left: number }; falls: number; last: number; nets?: boolean; arches?: P[] }

export class Gebirge {
  nest?: GebirgeSave["nest"]; flown = 0; cave?: GebirgeSave["cave"]; guests = 0; fall?: GebirgeSave["fall"]; falls = 0; private last = -999; nets = false; /** piers of the aqueduct, from the rock to the houses */ arches?: P[]; private r = new Rng(1); private registered = false; private went = -1;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 487 + 67 + Math.floor(this.s.T)); }
  save(): GebirgeSave { return { v: 1, nest: this.nest, flown: this.flown, cave: this.cave, guests: this.guests, fall: this.fall, falls: this.falls, last: this.last, nets: this.nets, arches: this.arches }; }
  load(d?: GebirgeSave) { this.nest = d?.nest; this.flown = d?.flown ?? 0; this.cave = d?.cave; this.guests = d?.guests ?? 0; this.fall = d?.fall; this.falls = d?.falls ?? 0; this.last = d?.last ?? -999; this.nets = d?.nets ?? false; this.arches = d?.arches; this.went = -1; this.reseed(); }
  mods(): Partial<Record<Lever, number>>[] { return [...(this.cave ? [{ verderb: BERG.cave.keep }] : []), ...(this.fall ? [{ handel: 0.88, karawane: 0.8 }] : []), ...(this.done() ? [{ feld: 1.03, gesund: 0.96 }] : [])]; }
  private done() { return (this.s.entw.built["aquaedukt"] ?? 0) > 0; }
  private center() { return this.s.tiles.plaza[0] ?? { x: 26, y: 22 }; }

  // ------------------------------------------------------------ places
  /** known rock, away from the houses; high up and in the mountains counts for more */
  private rock(away: number, reach: number, reachable = false): P | undefined {
    const s = this.s, m = s.map, W = m.width, c = this.center(); let best: P | undefined, v = -1e9; for (let y = 2; y < m.height - 2; y++) for (let x = 2; x < W - 2; x++) { const i = y * W + x; if (m.terrain[i] !== "rock" || !s.land.isKnown(i)) continue; const d = Math.hypot(x - c.x, y - c.y); if (d > reach || s.buildings.some((b) => Math.hypot(b.x + b.w / 2 - x, b.y + b.h / 2 - y) < away)) continue; if (reachable && !s.neighbourTiles({ x, y }, 1).length) continue; if ([this.nest, this.cave].some((o) => o && Math.hypot(o.x - x, o.y - y) < 4)) continue;
      const q = (m.elevation[i] ?? 0) * 10 + (landOfTile(m, i) === "mountains" ? 3 : 0) - d * 0.04 + this.r.next(); if (q > v) { v = q; best = { x, y }; } } return best;
  }
  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(), doy = d % DAYS_PER_YEAR, y = Math.floor(d / DAYS_PER_YEAR), n = s.reife.people(), N = BERG.nest, C = BERG.cave, F = BERG.fall;
    if (!this.nest && n >= N.people && doy < 60 && r.chance(N.chance)) this.settle();
    const q = this.nest; if (q) { if (q.year !== y && doy >= 30 && doy < 60 && r.chance(0.12)) { q.year = y; q.chick = d; s.addChron("event", s.chronist.say("adlerkueken", T.chick), [], 0); } if (q.chick !== undefined && d - q.chick > 130) { q.chick = undefined; this.flown++; s.addChron("event", s.chronist.say("adlerflug", T.flies), [], 1); } }
    if (!this.cave && n >= C.people && s.season() !== "winter" && r.chance(C.chance)) { const at = this.rock(6, 60, true); if (at) { this.cave = { ...at, since: d }; s.addChron("event", s.chronist.say("eishoehle", T.cave), [], 4); } }
    if (this.done() && !this.arches) this.build(); const lv = s.reife.level("rockfall") * (this.nets ? F.safe : 1); if (lv > 0 && !this.fall && d - this.last > F.pause && r.chance(F.chance * lv * (doy < 45 ? F.thaw : 1))) this.drop(); if (this.fall && d - this.fall.day > 12) this.cleared([]);
  }
  private settle(): boolean { const s = this.s, at = this.rock(BERG.nest.far, 70); if (!at) return false; this.nest = { ...at, since: s.dayAbs(), year: -1 }; s.addChron("event", s.chronist.say("adler", T.nest), [], 4); return true; }

  // ------------------------------------------------------------ the aqueduct: a line of piers from the rock to the edge of the houses
  private build() {
    const s = this.s, m = s.map, W = m.width, c = this.center(), at = this.rock(3, 46) ?? { x: Math.max(3, c.x - 20), y: Math.max(3, c.y - 14) }, out: P[] = [], n = Math.ceil(Math.hypot(c.x - at.x, c.y - at.y)), free = (x: number, y: number) => { const t = m.terrain[y * W + x]; return t !== "water" && t !== "road" && t !== "plaza" && t !== "field" && !s.buildings.some((b) => x >= b.x - 1 && x <= b.x + b.w && y >= b.y - 1 && y <= b.y + b.h); };
    let gap = 0; for (let k = 0; k <= n && out.length < BERG.arch.most; k += BERG.arch.step) { const x = Math.round(at.x + (c.x - at.x) * k / n), y = Math.round(at.y + (c.y - at.y) * k / n); if (Math.hypot(c.x - x, c.y - y) < 7) break; if (free(x, y)) { if (gap > 2 && out.length > 5) break; if (gap > 2) out.length = 0; if (!out.some((p) => p.x === x && p.y === y)) out.push({ x, y }); gap = 0; } else gap++; } this.arches = out;
  }

  // ------------------------------------------------------------ rocks on the road
  private roads(): P[] { const m = this.s.map, L: P[] = []; m.terrain.forEach((t, i) => { if (t === "road") L.push({ x: i % m.width, y: Math.floor(i / m.width) }); }); return L; }
  private drop(): boolean {
    const s = this.s, r = this.r, m = s.map, W = m.width, F = BERG.fall, near = (x: number, y: number) => { for (let j = -F.reach; j <= F.reach; j++) for (let i = -F.reach; i <= F.reach; i++) if (m.terrain[(y + j) * W + x + i] === "rock") return true; return false; }, L = this.roads().filter((p) => p.x > 4 && p.y > 4 && p.x < W - 5 && p.y < m.height - 5 && s.land.isKnown(p.y * W + p.x) && near(p.x, p.y) && !s.buildings.some((b) => Math.hypot(b.x + b.w / 2 - p.x, b.y + b.h / 2 - p.y) < 4)); if (!L.length || this.fall) return false;
    const c = r.pick(L), S = L.filter((p) => Math.hypot(p.x - c.x, p.y - c.y) < 3); this.fall = { L: r.shuffle(S).slice(0, r.int(...F.stones)).map((p) => ({ x: p.x, y: p.y })), day: s.dayAbs(), left: F.work }; this.falls++; this.last = s.dayAbs(); for (const a of s.living()) if (Math.hypot(a.x - c.x, a.y - c.y) < 16) s.setEmotion(a, "fear", 0.6); s.addChron("event", s.chronist.say("steinschlag", T.fall), [], 4);
    if (!this.nets && !s.drama.hasMotion("berg_netze")) s.drama.motion({ kind: "ext", ext: "berg_netze", prio: 3 }); return true;
  }
  private dig(a: Agent, min: number) { const f = this.fall; if (!f) return; f.left -= min; this.s.life.addJoy(a, 0.02); if (f.left <= 0) this.cleared([a]); }
  private cleared(A: Agent[]) { const s = this.s; if (!this.fall) return; this.fall = undefined; s.economy.add("stein", 6); s.addChron("event", s.chronist.say("strasse_frei", T.clear), A.map((a) => a.info.id), 1); }
  private register() { if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s, c = BERG.fall.price; s.drama.extMotions.berg_netze = { text: () => T.motion(c), lean: (a) => a.info.conscience * 0.4 + a.info.temperament.anxiety * 0.3 + (["merchant", "miner"].includes(a.info.job) ? 0.2 : 0) + (s.treasury > c * 2.5 ? 0.05 : -0.35) - 0.1, apply: (_q, pass) => { if (!pass || s.treasury < c) return T.motionNo; s.treasury -= c; this.nets = true; return T.motionYes; } }; }

  /** sim.decide, before work: clears the road, walks up to the cave or to a place from which one sees the nest */
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, h = s.hour(), age = s.age(a), f = this.fall; if (h < 7 || h > 18.5 || s.stormUntil > s.T || (!f && !this.cave && !this.nest) || s.krank.of(a) || s.krank.quarantine || s.entw.isVisitor(a) || a.inside?.startsWith("@")) return false; const { outside } = s.taskHelpers(a), busy = (k: string) => s.living().filter((x) => x.task?.kind === k).length, near = (p: P, d: number) => Math.hypot(p.x - a.x, p.y - a.y) < d;
    if (f && age >= 16 && age < 62 && near(f.L[0]!, 60) && busy("steine") < BERG.fall.crew && r.chance(0.3)) { const L = s.neighbourTiles(f.L[0]!, 2), min = r.range(50, 90); if (L.length) { s.assign(a, outside(L, "working", min, T.digWalk, r.pick(T.digDo), { kind: "steine", carryDo: "tools", onDone: (x) => this.dig(x, min) })); return true; } }
    if (a.workId && s.workHours(a).inWork || age < 8 || this.went === s.dayAbs() && busy("eishoehle") + busy("adlerschau") > 5) return false; const C = this.cave, doy = s.dayAbs() % DAYS_PER_YEAR, go = (p: P, k: string, walk: string, act: readonly string[], joy: number) => { const L = s.neighbourTiles(p, 2); if (!L.length) return false; this.went = s.dayAbs(); s.assign(a, outside(L, "exploring", r.range(40, 80), walk, r.pick(act), { kind: k, onDone: (x) => { s.life.addJoy(x, joy); x.needs.curiosity = clamp(x.needs.curiosity - 0.4); if (k === "eishoehle") this.guests++; } })); return true; };
    if (C && doy >= BERG.cave.from && doy < BERG.cave.to && near(C, 55) && r.chance(BERG.cave.look) && go(C, "eishoehle", T.caveWalk, T.caveDo, 0.04)) return true; return !!this.nest && near(this.nest, 50) && r.chance(BERG.nest.look * (this.nest.chick !== undefined ? 2 : 1)) && go(this.nest, "adlerschau", T.nestWalk, this.nest.chick !== undefined ? T.chickDo : T.nestDo, 0.03);
  }
  god(ev: "rocks_fall" | "eagle_year") { const s = this.s; if (ev === "rocks_fall") { if (!this.drop()) s.addChron("event", T.farFall, [], 0); return; } if (!this.nest) this.settle(); if (this.nest) { this.nest.chick = s.dayAbs(); this.nest.year = Math.floor(s.dayAbs() / DAYS_PER_YEAR); } for (const a of s.living()) s.life.addJoy(a, 0.02); s.addChron("festival", T.eagleYear, [], 0); }
  view(): MountainView | undefined {
    const two = (p: P): [number, number] => [p.x, p.y], A = this.done() ? this.arches : undefined; if (!this.nest && !this.cave && !this.fall && !A && !this.falls) return undefined;
    return { ...(this.nest ? { nest: two(this.nest), ...(this.nest.chick !== undefined ? { chick: this.s.dayAbs() - this.nest.chick } : {}) } : {}), ...(this.flown ? { flown: this.flown } : {}), ...(this.cave ? { cave: two(this.cave), guests: this.guests } : {}), ...(this.fall ? { fall: this.fall.L.map(two), left: Math.max(0, Math.round(this.fall.left / BERG.fall.work * 100)) } : {}), ...(this.nets ? { nets: true as const } : {}), ...(A?.length ? { arches: A.map(two) } : {}) };
  }
}
