// [Clockmaker] The time, at last in one place (server/uhrmacher.ts, class Uhrmacher, sim.uhrmacher).
//  • Project `uhrturm` (80 people): a clock tower near the square, with somebody who winds it, mends watches and is right. At noon small figures
//    come out, and children stand below. As long as the clock is right, work goes a little more smoothly.
//  • Hardship, gate "wrongclock" (reife.ts): it is wrong for days, slow or fast, and everybody believes it: they come late, or stand in front of locked
//    doors. The council may put up a sundial. God mode: `clock_wrong` and `gift_hour`.
import type { ClockView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { alive, choose } from "./amt.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/uhrmacher.ts";

export const UHR = { off: [35, 100] as const, days: [2, 6] as const, bad: 0.02, pause: 50, safe: 0.12, cost: 45, price: 3, late: 0.75, good: 1.02, wrong: 0.98 };
export interface UhrSave { v: 1; who?: string; off: number; until: number; since: number; mended: number; wrongs: number; dial?: boolean; last: number }

export class Uhrmacher {
  who?: string; /** minutes the clock is fast; negative = slow */ off = 0; private until = 0; private since = 0; mended = 0; wrongs = 0; dial = false; private last = -999; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 971 + 97 + Math.floor(this.s.T)); }
  save(): UhrSave { return { v: 1, who: this.who, off: this.off, until: this.until, since: this.since, mended: this.mended, wrongs: this.wrongs, dial: this.dial, last: this.last }; }
  load(d?: UhrSave) { this.who = d?.who; this.off = d?.off ?? 0; this.until = d?.until ?? 0; this.since = d?.since ?? 0; this.mended = d?.mended ?? 0; this.wrongs = d?.wrongs ?? 0; this.dial = d?.dial ?? false; this.last = d?.last ?? -999; this.reseed(); }
  house() { return this.s.buildings.find((b) => b.kind === "uhrturm" && b.construction === undefined); }
  mods(): Partial<Record<Lever, number>>[] { return this.house() && alive(this.s, this.who) ? [{ fleiss: this.off ? UHR.wrong : UHR.good }] : []; }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(); if (!this.house()) return; let a = alive(s, this.who); if (a && s.age(a) > 76) a = undefined;
    if (!a) { a = choose(s, r, (x) => x.info.conscience * 0.5 + x.info.temperament.curiosity * 0.3 - x.info.temperament.sociability * 0.1, ["smith", "carpenter", "scholar"], [20, 64]); if (!a) return; const was = this.who; this.who = a.info.id; s.life.addJoy(a, 0.1); s.addChron("event", (was ? T.heir : T.first)(a.info.name), [a.info.id], 0); }
    if (this.off && d >= this.until) this.right();
    if (r.chance(0.35)) { const L = s.living().filter((x) => x !== a && s.age(x) >= 16 && x.coins > UHR.price * 6 && !s.entw.isVisitor(x)); if (L.length) { const x = r.pick(L); x.coins -= UHR.price; a.coins += UHR.price; this.mended++; s.story("uhr_flick", 45, "misc", s.chronist.say("uhr_flick", T.mend.map((f) => f(a!.info.name, x.info.name))), [a.info.id, x.info.id], 0); } }
    const lv = s.reife.level("wrongclock") * (this.dial ? UHR.safe : 1); if (!this.off && lv > 0 && d - this.last > UHR.pause && r.chance(UHR.bad * lv)) this.goWrong();
  }
  // ------------------------------------------------------------ hardship
  private goWrong(): boolean {
    const s = this.s, r = this.r, a = alive(s, this.who); if (!this.house() || !a || this.off) return false; const n = Math.round(r.range(...UHR.off) / 5) * 5; this.off = r.chance(0.7) ? -n : n; this.since = this.last = s.dayAbs(); this.until = this.since + r.int(...UHR.days); this.wrongs++;
    s.addChron("event", s.chronist.say(this.off < 0 ? "uhr_nach" : "uhr_vor", (this.off < 0 ? T.slow : T.fast).map((f) => f(n))), [], 0); if (!this.dial && !s.drama.hasMotion("uhr_sonne")) s.drama.motion({ kind: "ext", ext: "uhr_sonne", prio: 3 }); return true;
  }
  private right() { const s = this.s, a = alive(s, this.who), n = Math.max(1, s.dayAbs() - this.since); this.off = 0; if (a) s.setEmotion(a, "shame", 0.4); s.addChron("misc", s.chronist.say("uhr_recht", T.right.map((f) => f(a?.info.name ?? T.somebody, n))), a ? [a.info.id] : [], 0); }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.uhr_sonne = { text: () => T.motion(UHR.cost), lean: (a) => a.info.conscience * 0.4 + a.info.temperament.anxiety * 0.2 - a.info.temperament.stubbornness * 0.1 + (s.treasury > 140 ? 0.1 : -0.3), apply: (_q, pass) => { if (!pass || s.treasury < UHR.cost) return T.motionNo; s.treasury -= UHR.cost; this.dial = true; return T.motionYes; } };
  }
  /** sim.decide, before work: whoever believes the clock is late, or much too early */
  misled(a: Agent): boolean {
    const s = this.s, r = this.r, h = s.hour(), W = a.workId ? s.bById.get(a.workId) : undefined; if (!this.off || !W || !this.house() || s.isSunday() || a.info.id === this.who || s.entw.isVisitor(a) || ["child", "elder", "innkeeper", "baker"].includes(a.info.job)) return false; const { inside, outside, home } = s.taskHelpers(a);
    if (this.off < 0) { const end = 7 - this.off / 60; if (h < 6.8 || h >= end || !r.chance(UHR.late)) return false; s.assign(a, inside(home, "idle", Math.max(8, (end - h) * 60 + r.range(-5, 10)), T.homeWalk, r.pick(T.late), { kind: "uhr_spaet" })); return true; }
    const from = 7 - this.off / 60; if (h < from || h >= 6.9 || !r.chance(UHR.late)) return false; s.assign(a, outside(s.neighbourTiles(W.door, 1), "idle", Math.max(8, (7 - h) * 60), T.earlyWalk, r.pick(T.early), { kind: "uhr_frueh" })); return true;
  }
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, b = this.house(), h = s.hour(); if (!b || h < 7 || h > 19 || s.krank.of(a) || s.entw.isVisitor(a) || !alive(s, this.who)) return false; const { inside, outside } = s.taskHelpers(a);
    if (a.info.id === this.who) { if (s.isSunday() ? h > 9 : h > 17) return false; if (!r.chance(0.8)) return false; s.assign(a, inside(b, "working", r.range(60, 130), T.workWalk, r.pick(this.off ? T.seek : T.work), { kind: "uhrmacher" })); return true; }
    const noon = h >= 11.3 && h < 12.1; if (!r.chance(noon ? s.age(a) < 13 ? 0.3 : 0.05 : 0.006) || s.stormUntil > s.T || s.living().filter((x) => x.task?.kind === "uhrschau").length >= 14) return false;
    s.assign(a, outside(s.neighbourTiles(b.door, 2), "idle", r.range(12, 35), T.walk, r.pick(this.off ? T.doubt : noon ? T.figures : T.look), { kind: "uhrschau", onDone: (x) => { s.life.addJoy(x, noon ? 0.015 : 0.004); x.needs.social = clamp(x.needs.social - 0.15); } })); return true;
  }
  god(ev: "clock_wrong" | "gift_hour") { const s = this.s; if (ev === "clock_wrong") { if (!this.goWrong()) s.addChron("event", this.off ? T.still : T.rooster, [], 0); return; } if (this.off) this.right(); for (const a of s.living()) { s.life.addJoy(a, 0.03); a.needs.energy = clamp(a.needs.energy + 0.2); } s.addChron("festival", this.house() ? T.golden : T.nap, [], 0); }
  notes(a: Agent): string[] { return a.info.id === this.who && this.house() ? [T.note] : []; }
  view(): ClockView | undefined { if (!this.house()) return undefined; return { who: alive(this.s, this.who)?.info.name, mended: this.mended, ...(this.off ? { off: this.off } : {}), ...(this.dial ? { dial: true as const } : {}), ...(this.wrongs ? { wrongs: this.wrongs } : {}) }; }
}
