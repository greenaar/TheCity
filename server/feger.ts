// [Chimney sweep] Up on the roofs (server/feger.ts, class Feger, sim.feger).
//  • From 60 people on somebody takes a brush, a ladder and a black hat and sweeps one chimney after the other. Swept chimneys burn less often (`fire`).
//    Whoever may touch a button of the coat has a good day; most people find a reason to stand near the ladder.
//  • Hardship, gate "soot" (reife.ts): the brush gets stuck and a house fills with smoke. The council may buy a longer brush. God mode: `brush_stuck` and `lucky_button`.
import type { Building, SweepView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import { alive, choose } from "./amt.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/feger.ts";

export const FEGER = { people: 60, stays: 180, fire: 0.45, bad: 0.02, safe: 0.15, pause: 45, smoke: [180, 360] as const, cost: 45, fee: 1, touch: 0.3 };
export interface FegerSave { v: 1; who?: string; at: Record<string, number>; n: number; stuck: number; smoke?: { id: string; until: number }; brush?: boolean; last: number; luck: number; job?: string }

export class Feger {
  who?: string; /** day each house was swept */ private at: Record<string, number> = {}; n = 0; stuck = 0; smoke?: { id: string; until: number }; brush = false; luck = 0; private last = -999; private job?: string; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 853 + 41 + Math.floor(this.s.T)); }
  save(): FegerSave { return { v: 1, who: this.who, at: this.at, n: this.n, stuck: this.stuck, smoke: this.smoke, brush: this.brush, last: this.last, luck: this.luck, job: this.job }; }
  load(d?: FegerSave) { this.who = d?.who; this.at = d?.at ?? {}; this.n = d?.n ?? 0; this.stuck = d?.stuck ?? 0; this.smoke = d?.smoke; this.brush = d?.brush ?? false; this.last = d?.last ?? -999; this.luck = d?.luck ?? 0; this.job = d?.job; this.reseed(); }
  private houses(): Building[] { return this.s.buildings.filter((b) => (b.kind === "house" || b.kind === "farm") && b.construction === undefined); }
  /** share of the chimneys that are clean */
  clean() { const H = this.houses(), d = this.s.dayAbs(); return H.length ? H.filter((b) => d - (this.at[b.id] ?? -999) < FEGER.stays).length / H.length : 0; }
  /** drama.ts: how much rarer a house fire is */
  fire() { return this.who ? 1 - FEGER.fire * this.clean() : 1; }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(); if (s.reife.people() < FEGER.people && !this.who) return; let a = alive(s, this.who); if (a && s.age(a) > 60) a = undefined; if (!a) { a = choose(s, r, (x) => x.info.temperament.curiosity * 0.3 + (1 - x.info.temperament.anxiety) * 0.4, ["carpenter", "limeburner", "charcoaler"], [16, 45]); if (!a) return; const was = this.who; this.who = a.info.id; s.addChron("event", (was ? T.heir : T.first)(a.info.name), [a.info.id], 0); }
    for (const id of Object.keys(this.at)) if (!s.bById.get(id)) delete this.at[id]; this.job = undefined; if (s.isSunday() || s.stormUntil > s.T) return; const H = this.houses().filter((b) => d - (this.at[b.id] ?? -999) >= FEGER.stays * 0.8).sort((p, q) => (this.at[p.id] ?? -999) - (this.at[q.id] ?? -999)); this.job = H[0]?.id;
  }
  tick() { const q = this.smoke, s = this.s; if (!q || s.T < q.until) return; this.smoke = undefined; const b = s.bById.get(q.id); if (b) s.story("feger_frei", 10, "misc", s.chronist.say("feger_frei", T.free.map((f) => f(alive(s, this.who)?.info.name ?? T.somebody))), this.who ? [this.who] : [], 0); }
  // ------------------------------------------------------------ hardship
  private jam(b: Building, a: Agent) { const s = this.s, r = this.r, L = s.living().filter((x) => x.info.homeId === b.id); this.last = s.dayAbs(); this.stuck++; this.smoke = { id: b.id, until: s.T + r.range(...FEGER.smoke) }; for (const x of L) { s.life.addJoy(x, -0.04); s.setEmotion(x, "anger", 0.5); s.setRel(x, a, (x.rel[a.info.id] ?? 0) - 0.06); } const v = L[0] ?? a; s.addChron("event", s.chronist.say("feger_rauch", T.jam.map((f) => f(a.info.name, v.info.name))), [a.info.id, ...(v !== a ? [v.info.id] : [])], 0); if (!this.brush && !s.drama.hasMotion("feger_besen")) s.drama.motion({ kind: "ext", ext: "feger_besen", prio: 4 }); }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.feger_besen = { text: () => T.motion(FEGER.cost), lean: (a) => a.info.temperament.anxiety * 0.4 + a.info.conscience * 0.3 + (s.treasury > 130 ? 0.1 : -0.3) - 0.05, apply: (_q, pass) => { if (!pass || s.treasury < FEGER.cost) return T.motionNo; s.treasury -= FEGER.cost; this.brush = true; return T.motionYes; } };
  }
  /** sim.decide, before work: the sweep to the next chimney, others for a button */
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, h = s.hour(), b = this.job ? s.bById.get(this.job) : undefined; if (!b || h < 8 || h >= 16 || s.stormUntil > s.T) return false; const { outside } = s.taskHelpers(a);
    if (a.info.id === this.who) { if (s.krank.of(a) || !r.chance(0.9)) return false; s.assign(a, outside(s.neighbourTiles(b.door, 1), "working", r.range(60, 100), T.walk, r.pick(T.work), { kind: "feger", carryDo: "tools", onDone: (x) => { if (this.job !== b.id) return; this.job = undefined; this.at[b.id] = s.dayAbs(); this.n++; const o = s.living().find((q) => q.info.homeId === b.id && q.coins > 4 && s.age(q) >= 18); if (o && o !== x) { o.coins -= FEGER.fee; x.coins += FEGER.fee; } const lv = s.reife.level("soot") * (this.brush ? FEGER.safe : 1); if (lv > 0 && s.dayAbs() - this.last > FEGER.pause && r.chance(FEGER.bad * lv)) this.jam(b, x); } })); return true; }
    const f = alive(s, this.who); if (!f || f.task?.kind !== "feger" || f.phase !== "do" || s.entw.isVisitor(a) || Math.hypot(a.x - f.x, a.y - f.y) > 14 || !r.chance(FEGER.touch)) return false;
    s.assign(a, outside(s.neighbourTiles(b.door, 2), "idle", r.range(8, 16), T.touchWalk, r.pick(T.touch), { kind: "feger_knopf", onDone: (x) => { this.luck++; s.life.addJoy(x, 0.035); x.needs.curiosity = clamp(x.needs.curiosity - 0.15); } })); return true;
  }
  god(ev: "brush_stuck" | "lucky_button") { const s = this.s, r = this.r, H = this.houses(), a = alive(s, this.who); if (ev === "brush_stuck") { if (a && H.length) this.jam(r.pick(H), a); else s.addChron("event", T.stork, [], 0); return; } this.smoke = undefined; for (const x of s.living()) s.life.addJoy(x, 0.03); this.luck++; s.addChron("festival", a ? T.lucky(a.info.name) : T.luckyNone, a ? [a.info.id] : [], 0); }
  notes(a: Agent): string[] { return a.info.id === this.who ? [T.note] : []; }
  view(): SweepView | undefined { const s = this.s, a = alive(s, this.who); if (!a) return undefined; const up = a.task?.kind === "feger" && a.phase === "do" && this.job; return { who: a.info.name, n: this.n, clean: Math.round(this.clean() * 100), ...(up ? { at: up } : {}), ...(this.smoke ? { smoke: this.smoke.id } : {}), ...(this.brush ? { brush: true as const } : {}), ...(this.stuck ? { stuck: this.stuck } : {}) }; }
}
