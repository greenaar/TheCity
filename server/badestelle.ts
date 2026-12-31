// [Swimming hole] Where the river is slow and the jetty is just high enough (server/badestelle.ts, class Badestelle, sim.badestelle).
//  • Project `badestelle` (45 people, water): in summer people swim after work, children all afternoon. Whoever comes often enough learns to swim.
//  • On one Sunday in summer everybody who can swim races to the reeds and back.
//  • Hardship, gate "swim" (reife.ts): a cramp in the middle of the river, and somebody jumps in with their shoes on. Nobody drowns. The council may pay somebody
//    to keep watch. God mode: `river_rescue` and `perfect_dive`.
import type { SwimView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { alive } from "./amt.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/badestelle.ts";

export const BADEN = { from: 85, to: 190, hours: [10.5, 19.5] as const, most: 9, bank: 14, learn: 0.13, can: 0.6, race: 140, bad: 0.03, pause: 30, wage: 0.4, safe: 0.15, start: 60 };
export interface BadeSave { v: 1; skill: Record<string, number>; visits: number; year: number; best?: string; rescued: number; guard?: boolean; last: number }

export class Badestelle {
  /** how well somebody swims, 0..1 */ skill: Record<string, number> = {}; visits = 0; /** year of the last race */ private year = -1; best?: string; rescued = 0; guard = false; private last = -999; private r = new Rng(1); private registered = false; private water?: { id: string; x: number; y: number };
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 719 + 229 + Math.floor(this.s.T)); }
  save(): BadeSave { return { v: 1, skill: this.skill, visits: this.visits, year: this.year, best: this.best, rescued: this.rescued, guard: this.guard, last: this.last }; }
  load(d?: BadeSave) { this.skill = d?.skill ?? {}; this.visits = d?.visits ?? 0; this.year = d?.year ?? -1; this.best = d?.best; this.rescued = d?.rescued ?? 0; this.guard = d?.guard ?? false; this.last = d?.last ?? -999; this.water = undefined; this.reseed(); }
  house() { return this.s.buildings.find((b) => b.kind === "badestelle" && b.construction === undefined); }
  mods(): Partial<Record<Lever, number>>[] { return this.house() && this.open() ? [{ laune: 0.004, gesund: 0.98 }] : []; }
  private open() { const d = this.s.dayAbs() % 360; return d >= BADEN.from && d < BADEN.to && this.s.stormUntil <= this.s.T && !this.s.krank.quarantine; }
  swims(id: string) { return (this.skill[id] ?? 0) >= BADEN.can; }
  private inIt() { const b = this.house(); return b ? this.s.living().filter((x) => x.task?.kind === "schwimmen" && x.inside === b.id) : []; }
  /** the water one jumps into: the nearest tile with water all round, or at least the nearest */
  spot(): { x: number; y: number } | undefined {
    const b = this.house(); if (!b) return undefined; if (this.water?.id === b.id) return this.water; const W = this.s.map.width, H = this.s.map.height, M = this.s.map.terrain; let best: { id: string; x: number; y: number } | undefined, m = 1e9; const cx = b.x + b.w / 2 - 0.5, cy = b.y + b.h / 2 - 0.5;
    for (let y = Math.max(1, b.y - 7); y < Math.min(H - 1, b.y + b.h + 7); y++) for (let x = Math.max(1, b.x - 7); x < Math.min(W - 1, b.x + b.w + 7); x++) { if (M[y * W + x] !== "water") continue; const d = Math.hypot(x - cx, y - cy) + ([1, -1, W, -W].some((k) => M[y * W + x + k] !== "water") ? 1.5 : 0); if (d < m) { m = d; best = { id: b.id, x, y }; } } return (this.water = best);
  }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(), y = d % 360; if (!this.house()) return; if (y === 80) for (const id of Object.keys(this.skill)) if (!alive(s, id)) delete this.skill[id];
    if (y === BADEN.from) s.story("baden_auf", 200, "festival", s.chronist.say("swim_open", T.open), [], 0); if (!this.open()) return; if (this.guard) s.treasury = Math.max(0, s.treasury - BADEN.wage);
    if (y >= BADEN.race && y < BADEN.race + 20 && s.isSunday() && this.year !== s.year()) { const L = s.living().filter((a) => this.swims(a.info.id) && s.age(a) >= 8 && s.age(a) < 70 && !s.krank.of(a) && !a.inside?.startsWith("@")).sort((p, q) => this.skill[q.info.id]! + r.next() * 0.5 - this.skill[p.info.id]! - r.next() * 0.5); if (L.length >= 3) { this.year = s.year(); const [a, b] = L as [Agent, Agent]; this.best = a.info.name; s.life.addJoy(a, 0.12); s.drama.addRep(a, 0.04); for (const x of L) s.life.addJoy(x, 0.02); s.addChron("festival", s.chronist.say("swim_race", T.race.map((f) => f(a.info.name, b.info.name, L.length))), [a.info.id, b.info.id], 0); } }
    const lv = s.reife.level("swim") * (this.guard ? BADEN.safe : 1); if (lv > 0 && this.visits > 10 && d - this.last > BADEN.pause && r.chance(BADEN.bad * lv)) this.cramp();
  }
  // ------------------------------------------------------------ hardship
  private cramp() {
    const s = this.s, r = this.r, L = s.living().filter((a) => s.age(a) >= 8 && s.age(a) < 70 && !s.entw.isVisitor(a) && !a.inside?.startsWith("@")); if (L.length < 3) return; const a = r.weighted(L, (x) => 0.1 + (this.skill[x.info.id] ?? 0)), h = L.filter((x) => x !== a).sort((p, q) => (this.skill[q.info.id] ?? 0) + (s.age(q) >= 16 ? 0.5 : 0) - (this.skill[p.info.id] ?? 0) - (s.age(p) >= 16 ? 0.5 : 0))[r.int(0, Math.min(3, L.length - 2))]!;
    this.last = s.dayAbs(); this.rescued++; s.setEmotion(a, "fear", 0.9); s.life.addJoy(a, -0.04); s.setRel(a, h, (a.rel[h.info.id] ?? 0) + 0.3); s.setRel(h, a, (h.rel[a.info.id] ?? 0) + 0.12); s.drama.addRep(h, 0.08); s.life.addJoy(h, 0.06); this.skill[a.info.id] = clamp((this.skill[a.info.id] ?? 0) - 0.15); s.addChron("event", s.chronist.say("swim_cramp", T.cramp.map((f) => f(a.info.name, h.info.name))), [a.info.id, h.info.id], 0);
    if (!this.guard && this.house() && !s.drama.hasMotion("bade_wache")) s.drama.motion({ kind: "ext", ext: "bade_wache", prio: 4 });
  }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.bade_wache = { text: () => T.motion, lean: (a) => a.info.temperament.anxiety * 0.4 + a.info.conscience * 0.4 + (s.treasury > 150 ? 0 : -0.4) - 0.15, apply: (_q, pass) => { if (!pass) return T.motionNo; this.guard = true; return T.motionYes; } };
  }
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, b = this.house(), h = s.hour(); if (!b || !this.open() || h < BADEN.hours[0] || h >= BADEN.hours[1] - 0.5 || s.age(a) < 6 || s.age(a) > 74 || s.krank.of(a) || s.entw.isVisitor(a)) return false; const kid = s.age(a) < 16; if (!r.chance((kid ? 0.2 : 0.07) + (this.skill[a.info.id] ?? 0) * 0.05 - a.info.temperament.anxiety * 0.05)) return false; const { inside, outside } = s.taskHelpers(a);
    if (/* also those on their way */ s.living().filter((x) => x.task?.kind === "schwimmen").length >= BADEN.most || r.chance(0.2)) { if (s.living().filter((x) => x.task?.kind === "badewiese").length >= BADEN.bank) return false; s.assign(a, outside(s.neighbourTiles(b.door, 2), "talking", r.range(25, 50), T.walk, r.pick(T.bank), { kind: "badewiese", onDone: (x) => { x.needs.social = clamp(x.needs.social - 0.3); s.life.addJoy(x, 0.008); } })); return true; }
    s.assign(a, inside(b, "idle", r.range(30, 65), T.walk, r.pick(this.swims(a.info.id) ? T.swim : T.paddle), { kind: "schwimmen", noTalk: true, onDone: (x) => this.lesson(x) })); return true;
  }
  private lesson(x: Agent) { const s = this.s, id = x.info.id, was = this.swims(id); this.visits++; this.skill[id] = clamp((this.skill[id] ?? 0) + BADEN.learn * this.r.range(0.6, 1.4) * (s.age(x) < 16 ? 1.3 : 1)); s.life.addJoy(x, 0.015); x.needs.social = clamp(x.needs.social - 0.2); if (!was && this.swims(id)) { s.life.addJoy(x, 0.05); s.remember(x, T.mem); s.story("schwimmen", 9, "misc", s.chronist.say("swim_learnt", T.learnt.map((f) => f(x.info.name))), [id], 0); } }
  god(ev: "river_rescue" | "perfect_dive") { const s = this.s; if (ev === "river_rescue") { if (this.house()) this.cramp(); else s.addChron("event", T.hat, [], 0); return; } const L = s.living().filter((a) => s.age(a) >= 10 && s.age(a) < 80); for (const a of s.living()) s.life.addJoy(a, 0.03); if (!L.length) return; const a = this.r.pick(L); this.skill[a.info.id] = 1; s.addChron("festival", this.house() ? T.dive(a.info.name) : T.puddle(a.info.name), [a.info.id], 0); }
  notes(a: Agent): string[] { return this.house() && this.swims(a.info.id) ? [T.note] : []; }
  view(): SwimView | undefined { if (!this.house()) return undefined; const p = this.spot(), n = this.open() ? this.inIt().length : 0; return { can: Object.keys(this.skill).filter((id) => this.swims(id) && alive(this.s, id)).length, ...(this.open() ? { open: true as const } : {}), ...(p ? { x: p.x, y: p.y } : {}), ...(n ? { in: n } : {}), ...(this.best ? { best: this.best } : {}), ...(this.guard ? { guard: true as const } : {}), ...(this.rescued ? { rescued: this.rescued } : {}) }; }
}
