// [Signal tower] A light over the land (server/signalturm.ts, class Signalturm, sim.signalturm). Villages on the coast have the lighthouse of hafen.ts instead.
//  • Project `signalturm` (100 people, inland): somebody lives at the top, lights the lamp in the evening and looks out for smoke and high water.
//    While somebody keeps watch, fire and flood are noticed earlier and strike less often (`warn`).
//  • Hardship, gate "lamp" (reife.ts): in a storm the lamp goes out, and a traveller spends the night in a hedge. The council may pay for glass all round.
//    God mode: `lamp_out` and `bright_lamp`.
import type { TowerView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { alive, choose } from "./amt.ts";
import { Rng } from "./rng.ts";
import { T } from "./text/signalturm.ts";

export const SIGNAL = { from: 18, to: 6, warn: 0.65, out: 0.3, safe: 0.12, pause: 40, dark: [240, 480] as const, cost: 90 };
export interface SignalSave { v: 1; who?: string; nights: number; outs: number; dark?: number; glass?: boolean; last: number; storm?: boolean; warned: number }

export class Signalturm {
  who?: string; nights = 0; outs = 0; /** no light until this minute */ dark?: number; glass = false; warned = 0; private last = -999; /** this storm has been thrown for already */ private storm = false; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 863 + 71 + Math.floor(this.s.T)); }
  save(): SignalSave { return { v: 1, who: this.who, nights: this.nights, outs: this.outs, dark: this.dark, glass: this.glass, last: this.last, storm: this.storm, warned: this.warned }; }
  load(d?: SignalSave) { this.who = d?.who; this.nights = d?.nights ?? 0; this.outs = d?.outs ?? 0; this.dark = d?.dark; this.glass = d?.glass ?? false; this.last = d?.last ?? -999; this.storm = d?.storm ?? false; this.warned = d?.warned ?? 0; this.reseed(); }
  house() { return this.s.buildings.find((b) => b.kind === "signalturm" && b.construction === undefined); }
  private watch() { return !!this.house() && !!alive(this.s, this.who) && this.dark === undefined; }
  /** entwicklung.soften: fire and flood */
  warn() { return this.watch() ? SIGNAL.warn : 1; }
  lit() { const h = this.s.hour(); return this.watch() && (h >= SIGNAL.from || h < SIGNAL.to || this.s.stormUntil > this.s.T); }
  mods(): Partial<Record<Lever, number>>[] { return this.watch() ? [{ nacht: 1.04, karawane: 1.03 }] : []; }

  daily() {
    this.register(); const s = this.s, r = this.r; if (!this.house()) return; let a = alive(s, this.who); if (a && s.age(a) > 74) a = undefined; if (!a) { a = choose(s, r, (x) => (1 - x.info.temperament.sociability) * 0.4 + x.info.conscience * 0.3, ["watchman", "hunter"], [20, 64]); if (!a) return; const was = this.who; this.who = a.info.id; s.addChron("event", (was ? T.heir : T.first)(a.info.name), [a.info.id], 0); } if (this.dark === undefined) this.nights++;
  }
  tick() {
    const s = this.s; if (this.dark !== undefined) { if (s.T >= this.dark) { this.dark = undefined; s.entw.forget(); } return; } const st = s.stormUntil > s.T; if (!st) { this.storm = false; return; } if (this.storm || !this.lit()) return; this.storm = true; const lv = s.reife.level("lamp") * (this.glass ? SIGNAL.safe : 1); if (lv > 0 && s.dayAbs() - this.last > SIGNAL.pause && this.r.chance(SIGNAL.out * lv)) this.out();
  }
  /** drama.ts: something has happened that is seen from up here first */
  seen(what: "fire" | "flood") { const s = this.s, a = alive(s, this.who); if (!this.watch() || !a) return; this.warned++; s.drama.addRep(a, 0.03); s.story("turm_warnt", 15, "event", s.chronist.say(`turm_${what}`, T.warn[what].map((f) => f(a.info.name))), [a.info.id], 0); }
  // ------------------------------------------------------------ hardship
  private out(): boolean { const s = this.s, r = this.r, a = alive(s, this.who); if (!a || !this.house() || this.dark !== undefined) return false; this.last = s.dayAbs(); this.outs++; this.dark = s.T + r.range(...SIGNAL.dark); s.entw.forget(); s.life.addJoy(a, -0.05); s.setEmotion(a, "fear", 0.5); s.treasury = Math.max(0, s.treasury - 5); s.addChron("event", s.chronist.say("lampe_aus", T.out.map((f) => f(a.info.name))), [a.info.id], 0); if (!this.glass && !s.drama.hasMotion("turm_glas")) s.drama.motion({ kind: "ext", ext: "turm_glas", prio: 4 }); return true; }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.turm_glas = { text: () => T.motion(SIGNAL.cost), lean: (a) => a.info.temperament.anxiety * 0.4 + a.info.conscience * 0.3 + (a.info.job === "merchant" ? 0.2 : 0) + (s.treasury > 250 ? 0.1 : -0.4) - 0.1, apply: (_q, pass) => { if (!pass || s.treasury < SIGNAL.cost) return T.motionNo; s.treasury -= SIGNAL.cost; this.glass = true; return T.motionYes; } };
  }
  /** sim.decide, before sleep and work: up there day and night are the other way round */
  freeTime(a: Agent): boolean { const s = this.s, r = this.r, b = this.house(), h = s.hour(); if (!b || a.info.id !== this.who || s.krank.of(a) || a.needs.hunger > 0.7) return false; const night = h >= SIGNAL.from || h < 1; if (!night || a.needs.energy < 0.2) return false; s.assign(a, s.taskHelpers(a).inside(b, "working", r.range(60, 120), T.walk, r.pick(T.work), { kind: "turmwart" })); return true; }
  god(ev: "lamp_out" | "bright_lamp") { const s = this.s; if (ev === "lamp_out") { if (!this.out()) s.addChron("event", T.candle, [], 0); return; } if (this.dark !== undefined) { this.dark = undefined; s.entw.forget(); } for (const x of s.living()) s.life.addJoy(x, 0.02); s.addChron("festival", this.house() ? T.bright : T.lantern, [], 0); }
  notes(a: Agent): string[] { return a.info.id === this.who ? [T.note] : []; }
  view(): TowerView | undefined { if (!this.house()) return undefined; const s = this.s; return { who: alive(s, this.who)?.info.name, nights: this.nights, ...(this.lit() ? { lit: true as const } : {}), ...(this.dark !== undefined ? { dark: Math.max(1, Math.round((this.dark - s.T) / 60)) } : {}), ...(this.glass ? { glass: true as const } : {}), ...(this.outs ? { outs: this.outs } : {}), ...(this.warned ? { warned: this.warned } : {}) }; }
}
