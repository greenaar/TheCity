// [Sculptor and fountain] Somebody in stone (server/bildhauer.ts, class Bildhauer, sim.bildhauer).
//  • Project `springbrunnen` (120 people): a basin on the square. The whole town votes whose statue stands in it, a sculptor carves it, and then the
//    water plays around it (not in winter). A coin in the water brings luck, and the treasury fishes it out on Mondays. After four years there is a new vote.
//  • Hardship, gate "likeness" (reife.ts): the statue looks nothing like the person. The council may pay for a second head.
//    God mode: `wrong_face` and `fountain_day`.
import type { StatueView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { alive, choose } from "./amt.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/bildhauer.ts";

export const STATUE = { work: 1500, days: 60, bad: 0.55, safe: 0.08, price: 90, wage: 40, again: 1440, coin: 0.04, run: [6, 23] as const };
interface Figure { id: string; name: string; dead?: boolean; votes: number; of: number; pose: number }
export interface BildSave { v: 1; who?: string; fig?: Figure; done: number; since: number; up?: number; odd?: boolean; second?: boolean; coins: number; n: number; odds: number }

export class Bildhauer {
  who?: string; /** whose statue it is */ fig?: Figure; /** minutes of carving */ done = 0; private since = 0; /** day it was unveiled */ up?: number; odd = false; private second = false; coins = 0; n = 0; odds = 0; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 887 + 47 + Math.floor(this.s.T)); }
  save(): BildSave { return { v: 1, who: this.who, fig: this.fig, done: this.done, since: this.since, up: this.up, odd: this.odd, second: this.second, coins: this.coins, n: this.n, odds: this.odds }; }
  load(d?: BildSave) { this.who = d?.who; this.fig = d?.fig; this.done = d?.done ?? 0; this.since = d?.since ?? 0; this.up = d?.up; this.odd = d?.odd ?? false; this.second = d?.second ?? false; this.coins = d?.coins ?? 0; this.n = d?.n ?? 0; this.odds = d?.odds ?? 0; this.reseed(); }
  house() { return this.s.buildings.find((b) => b.kind === "springbrunnen" && b.construction === undefined); }
  mods(): Partial<Record<Lever, number>>[] { return this.house() && this.up !== undefined ? [{ laune: 0.004, zuzug: 1.03 }] : []; }
  /** the water plays */
  on() { const s = this.s, h = s.hour(); return !!this.house() && s.season() !== "winter" && !s.jahr.frost && h >= STATUE.run[0] && h < STATUE.run[1]; }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(); if (!this.house()) return; let a = alive(s, this.who); if (a && s.age(a) > 74) a = undefined; if (!a) { a = choose(s, r, (x) => x.info.temperament.curiosity * 0.3 + x.info.temperament.stubbornness * 0.3, ["miner", "carpenter", "brickmaker"], [20, 66]); if (!a) return; const was = this.who; this.who = a.info.id; s.addChron("event", (was ? T.heir : T.first)(a.info.name), [a.info.id], 0); }
    if (!this.fig || this.up !== undefined && d - this.up >= STATUE.again) this.vote(); else if (this.up === undefined && (this.done >= STATUE.work || d - this.since > STATUE.days)) this.unveil(); if (this.coins >= 1 && d % 7 === 0) { s.treasury += this.coins; this.coins = 0; }
  }
  /** everybody votes for whom they like best: somebody of good name, the oldest, and somebody who is missed */
  private vote() {
    const s = this.s, r = this.r, A = s.living().filter((x) => s.age(x) >= 16 && !s.entw.isVisitor(x) && x.info.id !== this.fig?.id), rep = (x: Agent) => s.drama.repOf(x); if (A.length < 5) return; const dead = [...s.agents.values()].filter((x) => !x.alive && s.age(x) >= 16 && x.info.id !== this.fig?.id).sort((p, q) => rep(q) - rep(p) || (q.deathAbs ?? 0) - (p.deathAbs ?? 0))[0];
    const C = [...new Set([[...A].sort((p, q) => rep(q) - rep(p))[0]!, [...A].sort((p, q) => s.age(q) - s.age(p))[0]!, ...(dead ? [dead] : [])])]; /* the best loved may also be the oldest: then the next one stands as well */ if (C.length < 2) C.push([...A].sort((p, q) => rep(q) - rep(p)).find((x) => x !== C[0])!); const V = C.map(() => 0); for (const x of A) { let b = 0, v = -9; C.forEach((c, i) => { const q = (x === c ? 0.6 : x.rel[c.info.id] ?? 0) + rep(c) * 0.5 + (c.alive ? 0 : 0.25) + r.next() * 0.35; if (q > v) { v = q; b = i; } }); V[b]!++; }
    const k = V.indexOf(Math.max(...V)), c = C[k]!; let h = 0; for (const z of c.info.id) h = (h * 31 + z.charCodeAt(0)) >>> 0; this.fig = { id: c.info.id, name: c.info.name, ...(c.alive ? {} : { dead: true }), votes: V[k]!, of: A.length, pose: h % 4 }; this.done = 0; this.since = s.dayAbs(); this.up = undefined; this.odd = false; this.second = false; if (c.alive) { s.life.addJoy(c, 0.1); s.setEmotion(c, "joy", 0.8); }
    s.addChron("event", s.chronist.say("statue_wahl", T.vote.map((f) => f(c.info.name, V[k]!, A.length))), c.alive ? [c.info.id] : [], 0);
  }
  private unveil() {
    const s = this.s, f = this.fig!, w = alive(s, this.who), p = Math.min(s.treasury, STATUE.wage); s.treasury -= p; if (w) w.coins += p; this.up = s.dayAbs(); this.n++; for (const x of s.living()) s.life.addJoy(x, 0.015); const lv = s.reife.level("likeness") * (this.second ? STATUE.safe : 1); if (lv > 0 && this.r.chance(STATUE.bad * lv)) { this.wrong(); return; } this.odd = false; s.addChron("festival", s.chronist.say("statue_da", T.up.map((q) => q(f.name, w?.info.name ?? T.somebody))), w ? [w.info.id] : [], 0);
  }
  // ------------------------------------------------------------ hardship
  private wrong() { const s = this.s, f = this.fig!, w = alive(s, this.who), p = alive(s, f.id); this.odd = true; this.odds++; if (w) { s.life.addJoy(w, -0.06); s.setEmotion(w, "anger", 0.4); } if (p) { s.life.addJoy(p, -0.04); if (w && w !== p) s.setRel(p, w, (p.rel[w.info.id] ?? 0) - 0.15); } s.addChron("event", s.chronist.say("statue_falsch", T.wrong.map((q) => q(f.name, w?.info.name ?? T.somebody))), [...(p ? [p.info.id] : []), ...(w ? [w.info.id] : [])], 0); if (!s.drama.hasMotion("statue_kopf")) s.drama.motion({ kind: "ext", ext: "statue_kopf", prio: 4 }); }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.statue_kopf = { text: () => T.motion(this.fig?.name ?? T.somebody, STATUE.price), lean: (a) => (a.info.id === this.fig?.id ? 0.7 : 0) + (a.rel[this.fig?.id ?? ""] ?? 0) * 0.4 + a.info.conscience * 0.3 - a.info.temperament.curiosity * 0.2 + (s.treasury > 220 ? 0.1 : -0.4), apply: (_q, pass) => { if (!pass || s.treasury < STATUE.price || !this.fig) return T.motionNo; s.treasury -= STATUE.price; this.second = true; this.up = undefined; this.odd = false; this.done = STATUE.work * 0.6; this.since = s.dayAbs(); return T.motionYes; } };
  }
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, b = this.house(), h = s.hour(); if (!b || h < 8 || h > 21 || s.krank.of(a) || s.stormUntil > s.T) return false; const { outside } = s.taskHelpers(a);
    if (a.info.id === this.who && this.fig && this.up === undefined && h < 17 && !s.isSunday()) { const dur = r.range(70, 130); s.assign(a, outside(s.neighbourTiles(b.door, 1), "working", dur, T.workWalk, r.pick(T.work)(this.fig.name), { kind: "meisseln", carryDo: "tools", onDone: () => { this.done += dur; } })); return true; }
    if (this.up === undefined || s.age(a) < 4 || !r.chance((0.03 + a.info.temperament.sociability * 0.05) * (this.on() ? 1 : 0.2))) return false;
    s.assign(a, outside(s.neighbourTiles(b.door, 2), "idle", r.range(15, 40), T.walk, r.pick(this.odd ? T.puzzled : T.sit), { kind: "brunnenrand", onDone: (x) => { s.life.addJoy(x, 0.012); x.needs.social = clamp(x.needs.social - 0.2); if (x.coins > 10 && r.chance(0.3)) { x.coins -= 0.5; this.coins += 0.5; s.life.addJoy(x, 0.01); } } })); return true;
  }
  god(ev: "wrong_face" | "fountain_day") { const s = this.s; if (ev === "wrong_face") { if (this.house() && this.fig && this.up !== undefined && !this.odd) this.wrong(); else s.addChron("event", T.snow, [], 0); return; } if (this.odd) this.odd = false; for (const x of s.living()) s.life.addJoy(x, 0.025); s.addChron("festival", this.house() ? T.party : T.buckets, [], 0); }
  notes(a: Agent): string[] { return [...(a.info.id === this.who && this.house() ? [T.note] : []), ...(this.up !== undefined && a.info.id === this.fig?.id ? [this.odd ? T.noteOdd : T.noteStone] : [])]; }
  view(): StatueView | undefined { if (!this.house()) return undefined; const s = this.s, f = this.fig; return { who: alive(s, this.who)?.info.name, ...(f ? { name: f.name, votes: f.votes, of: f.of, pose: f.pose } : {}), ...(f && this.up === undefined ? { pct: Math.min(99, Math.round(this.done / STATUE.work * 100)) } : {}), ...(this.on() ? { on: true as const } : {}), ...(this.odd ? { odd: true as const } : {}), ...(this.n > 1 ? { n: this.n } : {}) }; }
}
