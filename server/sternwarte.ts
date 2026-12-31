// [Observatory] A dome that opens at night (server/sternwarte.ts, class Sternwarte, sim.sternwarte).
//  • Project `sternwarte` (130 people, after the academy, needs the law of the telescope). On clear evenings the dome opens and people queue to look at the moon.
//    Now and then a new star is found, and it gets the name of somebody from the village.
//  • Hardship, gate "lens" (reife.ts): the great discovery turns out to be a fly on the lens. The council may buy a cover. God mode: `fly_on_lens` and `new_star`.
import type { DomeView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { alive, choose } from "./amt.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/sternwarte.ts";

export const STERN = { from: 20, to: 24, clear: 0.6, star: 0.035, fly: 0.02, safe: 0.12, pause: 50, queue: 9, cost: 60, keep: 40 };
export interface SternSave { v: 1; who?: string; stars: string[]; looks: number; flies: number; clear?: boolean; cover?: boolean; last: number }

export class Sternwarte {
  who?: string; /** whose names the new stars carry */ stars: string[] = []; looks = 0; flies = 0; clear = false; cover = false; private last = -999; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 857 + 53 + Math.floor(this.s.T)); }
  save(): SternSave { return { v: 1, who: this.who, stars: this.stars, looks: this.looks, flies: this.flies, clear: this.clear, cover: this.cover, last: this.last }; }
  load(d?: SternSave) { this.who = d?.who; this.stars = d?.stars ?? []; this.looks = d?.looks ?? 0; this.flies = d?.flies ?? 0; this.clear = d?.clear ?? false; this.cover = d?.cover ?? false; this.last = d?.last ?? -999; this.reseed(); }
  house() { return this.s.buildings.find((b) => b.kind === "sternwarte" && b.construction === undefined); }
  mods(): Partial<Record<Lever, number>>[] { return this.house() && alive(this.s, this.who) ? [{ forschung: 1.04, erkunden: 1.04, laune: 0.003 }] : []; }
  on() { const s = this.s, h = s.hour(); return this.clear && !!this.house() && !!alive(s, this.who) && h >= STERN.from && h < STERN.to && s.stormUntil <= s.T; }
  private folk() { const s = this.s; return s.living().filter((x) => s.age(x) >= 4 && !s.entw.isVisitor(x) && !this.stars.includes(x.info.name)); }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(); if (!this.house()) return; let a = alive(s, this.who); if (a && s.age(a) > 78) a = undefined; if (!a) { a = choose(s, r, (x) => x.info.temperament.curiosity * 0.7, ["scholar", "mathematician", "philosopher", "glassmaker"], [22, 66]); if (!a) return; const was = this.who; this.who = a.info.id; s.life.addJoy(a, 0.1); s.addChron("event", (was ? T.heir : T.first)(a.info.name), [a.info.id], 0); }
    const night = this.clear; this.clear = r.chance(STERN.clear); if (!night || this.looks < 5) return; const lv = s.reife.level("lens") * (this.cover ? STERN.safe : 1); if (lv > 0 && d - this.last > STERN.pause && r.chance(STERN.fly * lv)) { this.fly(a); return; } if (this.stars.length < STERN.keep && r.chance(STERN.star)) this.star(a);
  }
  private star(a: Agent) { const s = this.s, r = this.r, L = this.folk(), b = L.length ? r.pick(L) : a; this.stars.push(b.info.name); s.life.addJoy(b, 0.15); s.life.addJoy(a, 0.06); s.drama.addRep(a, 0.03); s.addChron("discovery", s.chronist.say("neuer_stern", T.star.map((f) => f(a.info.name, b.info.name))), [...new Set([a.info.id, b.info.id])], 0); }
  // ------------------------------------------------------------ hardship
  private fly(a: Agent) { const s = this.s; this.last = s.dayAbs(); this.flies++; s.life.addJoy(a, -0.12); s.setEmotion(a, "sadness", 0.6); s.drama.addRep(a, -0.03); s.addChron("event", s.chronist.say("fliege_linse", T.fly.map((f) => f(a.info.name))), [a.info.id], 0); if (!this.cover && !s.drama.hasMotion("stern_deckel")) s.drama.motion({ kind: "ext", ext: "stern_deckel", prio: 3 }); }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.stern_deckel = { text: () => T.motion(STERN.cost), lean: (a) => a.info.temperament.curiosity * 0.5 + a.info.conscience * 0.2 + (s.treasury > 200 ? 0.05 : -0.4) - 0.1, apply: (_q, pass) => { if (!pass || s.treasury < STERN.cost) return T.motionNo; s.treasury -= STERN.cost; this.cover = true; return T.motionYes; } };
  }
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, b = this.house(); if (!b || !this.on() || s.age(a) < 6 || s.krank.of(a)) return false; const { inside, outside } = s.taskHelpers(a);
    if (a.info.id === this.who) { s.assign(a, inside(b, "working", r.range(50, 100), T.workWalk, r.pick(T.work), { kind: "sternwart" })); return true; }
    if (s.hour() > STERN.to - 0.8 || !r.chance(0.05 + a.info.temperament.curiosity * 0.1)) return false; const n = s.living().filter((x) => x.task?.kind === "sternschau").length; if (n >= STERN.queue) return false; const look = (x: Agent) => { this.looks++; x.needs.curiosity = clamp(x.needs.curiosity - 0.5); s.life.addJoy(x, 0.025); };
    s.assign(a, n < 3 ? inside(b, "idle", r.range(12, 25), T.walk, r.pick(T.look), { kind: "sternschau", onDone: look }) : outside(s.neighbourTiles(b.door, 2), "talking", r.range(15, 35), T.walk, r.pick(T.queue), { kind: "sternschau", onDone: look })); return true;
  }
  god(ev: "fly_on_lens" | "new_star") { const s = this.s, a = alive(s, this.who); if (ev === "fly_on_lens") { if (a && this.house()) this.fly(a); else s.addChron("event", T.firefly, [], 0); return; } this.clear = true; if (a && this.house()) this.star(a); else s.addChron("festival", T.bright, [], 0); for (const x of s.living()) s.life.addJoy(x, 0.015); }
  notes(a: Agent): string[] { return [...(a.info.id === this.who ? [T.note] : []), ...(this.stars.includes(a.info.name) ? [T.own] : [])]; }
  view(): DomeView | undefined { if (!this.house()) return undefined; const s = this.s; return { who: alive(s, this.who)?.info.name, looks: this.looks, stars: this.stars.length, ...(this.stars.length ? { star: this.stars.at(-1)! } : {}), ...(this.on() ? { on: true as const } : {}), ...(this.cover ? { cover: true as const } : {}), ...(this.flies ? { flies: this.flies } : {}) }; }
}
