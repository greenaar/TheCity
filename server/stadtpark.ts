// [Town park] Keep off the grass, except today (server/stadtpark.ts, class Stadtpark, sim.stadtpark).
//  • Project `stadtpark` (120 people): a pavilion, flower beds, a pond with rowing boats. From spring to autumn people stroll, sit on benches and row in circles.
//    Whoever sits next to somebody long enough likes them a little better.
//  • On Sundays, if there is a band, it plays in the pavilion.
//  • Hardship, gate "boat" (reife.ts): a boat tips over. The pond reaches up to the hips, but nobody knows that beforehand. The council may buy cork vests. God mode:
//    `boat_tips` and `park_concert`.
import type { ParkView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/stadtpark.ts";

export const PARK = { from: 45, to: 262, hours: [9, 21] as const, boats: 3, row: [10.5, 19.5] as const, most: 22, music: [15, 17.5] as const, price: 1, bad: 0.022, pause: 45, cost: 90, safe: 0.12 };
export interface ParkSave { v: 1; visits: number; rides: number; tipped: number; vests?: boolean; last: number; couples: number }

export class Stadtpark {
  visits = 0; rides = 0; tipped = 0; vests = false; /** people who liked each other after a bench */ couples = 0; private last = -999; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 787 + 281 + Math.floor(this.s.T)); }
  save(): ParkSave { return { v: 1, visits: this.visits, rides: this.rides, tipped: this.tipped, vests: this.vests, last: this.last, couples: this.couples }; }
  load(d?: ParkSave) { this.visits = d?.visits ?? 0; this.rides = d?.rides ?? 0; this.tipped = d?.tipped ?? 0; this.vests = d?.vests ?? false; this.last = d?.last ?? -999; this.couples = d?.couples ?? 0; this.reseed(); }
  house() { return this.s.buildings.find((b) => b.kind === "stadtpark" && b.construction === undefined); }
  mods(): Partial<Record<Lever, number>>[] { return this.house() ? [{ laune: this.open() ? 0.006 : 0.002, gesund: 0.98 }] : []; }
  private open() { const d = this.s.dayAbs() % 360; return d >= PARK.from && d < PARK.to && this.s.stormUntil <= this.s.T && !this.s.krank.quarantine; }
  private rowing(all = false) { const b = this.house(); return b ? this.s.living().filter((x) => x.task?.kind === "rudern" && (all || x.inside === b.id)) : []; }
  music() { const s = this.s, h = s.hour(); return this.open() && s.isSunday() && !!s.musik.name && s.musik.band.length > 1 && h >= PARK.music[0] && h < PARK.music[1]; }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(); if (!this.house()) return; if (d % 360 === PARK.from) s.story("park_auf", 200, "festival", s.chronist.say("park_open", T.open), [], 0); if (!this.open()) return;
    if (s.isSunday() && s.musik.name && s.musik.band.length > 1) s.story("park_musik", 45, "festival", s.chronist.say("park_music", T.music.map((f) => f(s.musik.name!))), [], 0);
    const lv = s.reife.level("boat") * (this.vests ? PARK.safe : 1); if (lv > 0 && this.rides > 6 && d - this.last > PARK.pause && r.chance(PARK.bad * lv)) this.tip();
  }
  // ------------------------------------------------------------ hardship
  private tip() { const s = this.s, r = this.r, L = s.living().filter((a) => s.age(a) >= 10 && s.age(a) < 75 && !s.entw.isVisitor(a) && !a.inside?.startsWith("@")); if (L.length < 2) return; const a = r.pick(L), b = r.pick(L.filter((x) => x !== a)); this.last = s.dayAbs(); this.tipped++; for (const x of [a, b]) { s.setEmotion(x, "fear", 0.5); s.life.addJoy(x, -0.04); } s.setRel(a, b, (a.rel[b.info.id] ?? 0) + (r.chance(0.5) ? 0.15 : -0.1)); s.addChron("event", s.chronist.say("park_boat", T.tip.map((f) => f(a.info.name, b.info.name))), [a.info.id, b.info.id], 0); if (!this.vests && !s.drama.hasMotion("park_westen")) s.drama.motion({ kind: "ext", ext: "park_westen", prio: 3 }); }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.park_westen = { text: () => T.motion(PARK.cost), lean: (a) => a.info.temperament.anxiety * 0.4 + a.info.conscience * 0.3 + (s.treasury > 260 ? 0.1 : -0.4) - 0.1, apply: (_q, pass) => { if (!pass || s.treasury < PARK.cost) return T.motionNo; s.treasury -= PARK.cost; this.vests = true; return T.motionYes; } };
  }
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, b = this.house(), h = s.hour(); if (!b || !this.open() || h < PARK.hours[0] || h > PARK.hours[1] - 0.6 || s.age(a) < 4 || s.krank.of(a) || s.entw.isVisitor(a)) return false; const { inside, outside } = s.taskHelpers(a);
    if (this.music() && s.musik.band.some((p) => p.id === a.info.id)) { s.assign(a, outside(s.neighbourTiles(b.door, 1), "working", Math.max(10, (PARK.music[1] - h) * 60), T.playWalk, r.pick(T.play), { kind: "parkmusik", noTalk: true })); return true; }
    if (!r.chance((s.isSunday() ? 0.14 : 0.05) + a.info.temperament.sociability * 0.05 + (this.music() ? 0.15 : 0))) return false; if (s.living().filter((x) => x.task?.kind === "park").length >= PARK.most) return false;
    if (h >= PARK.row[0] && h < PARK.row[1] && s.age(a) >= 10 && s.age(a) < 72 && a.coins > 6 && this.rowing(true).length < PARK.boats * 2 && r.chance(0.4)) { s.assign(a, inside(b, "idle", r.range(25, 50), T.walk, r.pick(T.row), { kind: "rudern", onDone: (x) => { this.rides++; x.coins -= PARK.price; s.treasury += PARK.price; s.life.addJoy(x, 0.025); x.needs.curiosity = clamp(x.needs.curiosity - 0.2); } })); return true; }
    s.assign(a, outside(s.neighbourTiles(b.door, 3), "talking", r.range(25, 60), T.walk, r.pick(this.music() ? T.listen : T.stroll), { kind: "park", onDone: (x) => this.bench(x) })); return true;
  }
  private bench(x: Agent) { const s = this.s, r = this.r; this.visits++; s.life.addJoy(x, 0.015); x.needs.social = clamp(x.needs.social - 0.35); const L = s.living().filter((y) => y !== x && y.task?.kind === "park" && y.phase === "do"); if (!L.length) return; const y = r.pick(L), v = (x.rel[y.info.id] ?? 0) + 0.05; s.setRel(x, y, v); s.setRel(y, x, (y.rel[x.info.id] ?? 0) + 0.04); if (v > 0.45 && s.age(x) >= 17 && s.age(y) >= 17 && r.chance(0.12) && s.story("park_bank", 20, "misc", s.chronist.say("park_bench", T.bench.map((f) => f(x.info.name, y.info.name))), [x.info.id, y.info.id], 0)) this.couples++; }
  god(ev: "boat_tips" | "park_concert") { const s = this.s; if (ev === "boat_tips") { if (this.house()) this.tip(); else s.addChron("event", T.tub, [], 0); return; } for (const a of s.living()) s.life.addJoy(a, 0.03); s.addChron("festival", this.house() ? T.concert : T.comb, [], 0); }
  notes(): string[] { return []; }
  view(): ParkView | undefined { if (!this.house()) return undefined; const n = this.open() ? this.rowing().length : 0; return { visits: this.visits, rides: this.rides, ...(this.open() ? { open: true as const } : {}), ...(n ? { rowing: n } : {}), ...(this.music() ? { music: this.s.musik.name! } : {}), ...(this.vests ? { vests: true as const } : {}), ...(this.tipped ? { tipped: this.tipped } : {}), ...(this.couples ? { couples: this.couples } : {}) }; }
}
