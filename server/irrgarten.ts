// [Hedge maze] Left, left, right, bench (server/irrgarten.ts, class Irrgarten, sim.irrgarten).
//  • Project `irrgarten` (110 people): planted knee-high, it grows for three years until nobody can look over it. The taller the hedge, the longer
//    people walk; in the middle stands a bench. Somebody clips it in spring and summer.
//  • Hardship, gate "hedge" (reife.ts): at supper time somebody is still in there. The council may put up a stool to shout directions from.
//    God mode: `lost_in_maze` and `maze_prize`.
import type { MazeView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { alive, choose } from "./amt.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/irrgarten.ts";

export const MAZE = { from: 9, to: 18.5, inside: 10, grow: 1080, small: 0.22, walk: [14, 60] as const, bad: 0.06, safe: 0.12, pause: 40, late: [70, 200] as const, price: 45, clip: 6 };
export interface IrrSave { v: 1; planted?: number; who?: string; n: number; lost?: { id: string; until: number }; losses: number; stool?: boolean; last: number; clipped: number; plan?: number }

export class Irrgarten {
  planted?: number; who?: string; n = 0; /** somebody does not find the way out until this minute */ lost?: { id: string; until: number }; losses = 0; stool = false; private last = -999; private clipped = -999; private plan?: number; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 883 + 43 + Math.floor(this.s.T)); }
  save(): IrrSave { return { v: 1, planted: this.planted, who: this.who, n: this.n, lost: this.lost, losses: this.losses, stool: this.stool, last: this.last, clipped: this.clipped, plan: this.plan }; }
  load(d?: IrrSave) { this.planted = d?.planted; this.who = d?.who; this.n = d?.n ?? 0; this.lost = d?.lost; this.losses = d?.losses ?? 0; this.stool = d?.stool ?? false; this.last = d?.last ?? -999; this.clipped = d?.clipped ?? -999; this.plan = d?.plan; this.reseed(); }
  house() { return this.s.buildings.find((b) => b.kind === "irrgarten" && b.construction === undefined); }
  mods(): Partial<Record<Lever, number>>[] { return this.house() ? [{ laune: 0.001 + this.height() * 0.003, zuzug: 1.02 }] : []; }
  /** 0..1 of the full height */
  height() { return this.planted === undefined ? 0 : clamp(MAZE.small + (1 - MAZE.small) * (this.s.dayAbs() - this.planted) / MAZE.grow); }
  on() { const s = this.s, h = s.hour(); return !!this.house() && h >= MAZE.from && h < MAZE.to && s.stormUntil <= s.T && !s.krank.quarantine; }
  private people() { const b = this.house(); return b ? this.s.living().filter((x) => x.task?.kind === "irrgarten" && x.inside === b.id) : []; }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(); if (!this.house()) return; if (this.planted === undefined) { this.planted = d; s.addChron("event", T.planted, [], 0); } let a = alive(s, this.who); if (a && s.age(a) > 72) a = undefined; if (!a) { a = choose(s, r, (x) => x.info.conscience * 0.4 + x.info.temperament.stubbornness * 0.2, ["farmer", "woodcutter"], [18, 64]); if (!a) return; const was = this.who; this.who = a.info.id; if (was) s.story("irr_neu", 60, "misc", T.heir(a.info.name), [a.info.id], 0); }
    if (this.height() >= 0.75) s.story("irr_hoch", 9999, "event", T.tall, [], 0); this.plan = undefined; const lv = s.reife.level("hedge") * (this.stool ? MAZE.safe : 1); if (lv > 0 && this.height() > 0.5 && d - this.last > MAZE.pause && r.chance(MAZE.bad * lv)) this.plan = d * 1440 + r.range(16.5, 18.2) * 60;
  }
  tick() { const s = this.s, l = this.lost; if (l) { const a = alive(s, l.id); if (!a || a.task?.kind !== "irrgarten") this.lost = undefined; else if (s.T >= l.until) this.free(a); return; } if (this.plan === undefined || s.T < this.plan) return; if (s.T > this.plan + 90) { this.plan = undefined; return; } const L = this.people(); if (L.length) { this.plan = undefined; this.stray(this.r.pick(L)); } }
  // ------------------------------------------------------------ hardship
  private stray(a: Agent) { const s = this.s, r = this.r; this.last = s.dayAbs(); this.losses++; const u = Math.max(s.T, s.dayAbs() * 1440 + 18.5 * 60) + r.range(...MAZE.late); a.task!.until = u; this.lost = { id: a.info.id, until: u }; s.setEmotion(a, "fear", 0.4 + a.info.temperament.anxiety * 0.5); s.life.addJoy(a, -0.03); s.addChron("event", s.chronist.say("irr_verirrt", T.lost.map((f) => f(a.info.name))), [a.info.id], 0); if (!this.stool && !s.drama.hasMotion("irr_hocker")) s.drama.motion({ kind: "ext", ext: "irr_hocker", prio: 4 }); }
  private free(a: Agent) { const s = this.s; this.lost = undefined; a.task!.until = s.T; s.setEmotion(a, "joy", 0.7); s.life.addJoy(a, 0.05); const H = s.living().filter((x) => x.task?.kind === "irrruf"); for (const x of H) { s.setRel(a, x, (a.rel[x.info.id] ?? 0) + 0.1); s.life.addJoy(x, 0.02); } s.addChron("misc", s.chronist.say("irr_frei", T.free.map((f) => f(a.info.name))), [a.info.id], 0); }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.irr_hocker = { text: () => T.motion(MAZE.price), lean: (a) => a.info.temperament.anxiety * 0.4 + a.info.conscience * 0.3 - a.info.temperament.curiosity * 0.2 + (s.treasury > 130 ? 0.1 : -0.3) - 0.05, apply: (_q, pass) => { if (!pass || s.treasury < MAZE.price) return T.motionNo; s.treasury -= MAZE.price; this.stool = true; return T.motionYes; } };
  }
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, b = this.house(), h = s.hour(); if (!b || s.krank.of(a)) return false; const { inside, outside } = s.taskHelpers(a), l = this.lost;
    if (l && l.id !== a.info.id && h > 18) { const k = alive(s, l.id); if (!k || !(k.info.homeId === a.info.homeId || r.chance(0.1)) || s.age(a) < 10) return false; s.assign(a, outside(s.neighbourTiles(b.door, 2), "idle", r.range(20, 40), T.callWalk, r.pick(T.call), { kind: "irrruf", onDone: () => { if (this.lost === l && r.chance(0.3)) l.until = Math.min(l.until, s.T); } })); return true; }
    if (!this.on() || this.height() <= 0) return false; const d = s.dayAbs(), warm = s.season() === "spring" || s.season() === "summer";
    if (a.info.id === this.who && warm && d - this.clipped >= MAZE.clip && h < 17) { s.assign(a, outside(s.neighbourTiles(b.door, 1), "working", r.range(60, 120), T.clipWalk, r.pick(T.clip), { kind: "heckenschnitt", carryDo: "tools", onDone: () => { this.clipped = d; } })); return true; }
    if (s.age(a) < 7 || h > MAZE.to - 0.6 || this.people().length >= MAZE.inside || !r.chance((0.03 + a.info.temperament.curiosity * 0.05) * (s.season() === "winter" ? 0.3 : 1))) return false; const k = MAZE.walk[0] + (MAZE.walk[1] - MAZE.walk[0]) * this.height();
    s.assign(a, inside(b, "exploring", k * r.range(0.7, 1.3), T.walk, r.pick(this.height() < 0.5 ? T.low : T.high), { kind: "irrgarten", onDone: (x) => { this.n++; s.life.addJoy(x, 0.02 + this.height() * 0.02); x.needs.curiosity = clamp(x.needs.curiosity - 0.35); const o = this.people().filter((y) => y !== x); if (o.length && s.age(x) >= 14) { const y = r.pick(o); s.setRel(x, y, (x.rel[y.info.id] ?? 0) + 0.04); s.setRel(y, x, (y.rel[x.info.id] ?? 0) + 0.04); } } })); return true;
  }
  god(ev: "lost_in_maze" | "maze_prize") { const s = this.s, L = this.people(); if (ev === "lost_in_maze") { if (L.length && !this.lost) this.stray(this.r.pick(L)); else s.addChron("event", this.house() ? T.cat : T.shed, [], 0); return; } const l = this.lost && alive(s, this.lost.id); if (l) this.free(l); for (const x of s.living()) s.life.addJoy(x, 0.02); s.addChron("festival", this.house() ? T.prize : T.chalk, [], 0); }
  notes(a: Agent): string[] { return a.info.id === this.who && this.house() ? [T.note] : []; }
  view(): MazeView | undefined { if (!this.house()) return undefined; const s = this.s, n = this.people().length, l = this.lost && alive(s, this.lost.id); return { who: alive(s, this.who)?.info.name, h: Math.round(this.height() * 100), n: this.n, ...(n ? { in: n } : {}), ...(l ? { lost: l.info.name } : {}), ...(this.stool ? { stool: true as const } : {}), ...(this.losses ? { losses: this.losses } : {}) }; }
}
