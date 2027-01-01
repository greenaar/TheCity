// [Salt works] A salt spring and the pans beside it (server/salz.ts, class Saline, sim.saline).
//  • An explorer finds a spring that tastes of the sea. Project `saline` (80 people): brine steams in wide pans, wood keeps the fire going. Salted meat and
//    fish last through the winter, every household gets its share, and the towns pay well for the rest.
//  • Hardship, gate "brine" (reife.ts): the spring runs weak for a season. The council may have it dug deeper. God mode: `weak_brine` and `white_gold`.
import type { SaltView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { alive, choose } from "./amt.ts";
import { Rng, clamp } from "./rng.ts";
import { freeSpot } from "./platz.ts";
import { T } from "./text/salz.ts";

export const SALZ = { day: 220, share: 0.1, find: 0.014, w: 2, h: 2, near: [10, 28] as const, rate: 1.1, wood: 0.35, cold: 0.5, most: 70, order: [14, 26] as const, size: 8, price: 7, weak: 0.006, days: [60, 90] as const, thin: 0.3, pause: 150, cost: 110, safe: 0.2, deep: 1.25 };
interface Brine { x: number; y: number; by: string; day: number; name: string }
export interface SalzSave { v: 1; spring?: Brine; who?: string; sacks: number; made: number; sold: number; earned: number; next: number; weak?: number; weaks: number; deep: boolean; last: number }

export class Saline {
  spring?: Brine; who?: string; sacks = 0; made = 0; sold = 0; earned = 0; private next = 0; /** the spring runs weak until this day */ weak?: number; private weaks = 0; deep = false; private last = -999; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 619 + 83 + Math.floor(this.s.T)); }
  save(): SalzSave { return { v: 1, spring: this.spring, who: this.who, sacks: this.sacks, made: this.made, sold: this.sold, earned: this.earned, next: this.next, weak: this.weak, weaks: this.weaks, deep: this.deep, last: this.last }; }
  load(d?: SalzSave) { this.spring = d?.spring; this.who = d?.who; this.sacks = d?.sacks ?? 0; this.made = d?.made ?? 0; this.sold = d?.sold ?? 0; this.earned = d?.earned ?? 0; this.next = d?.next ?? 0; this.weak = d?.weak; this.weaks = d?.weaks ?? 0; this.deep = d?.deep ?? false; this.last = d?.last ?? -999; this.reseed(); }
  house() { return this.s.buildings.find((b) => b.kind === "saline" && b.construction === undefined); }
  /** entwicklung.ts: somebody has to have found the spring */
  possible() { return !!this.spring; }
  keep(): [number, number, number, number] | undefined { const o = this.spring; return o && [o.x, o.y, SALZ.w, SALZ.h]; }
  mods(): Partial<Record<Lever, number>>[] { return this.house() && this.sacks > 2 ? [{ verderb: 0.92, handel: 1.01 }] : []; }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(); if (!this.spring) { if (d < SALZ.day || s.land.exploredShare() < SALZ.share || !r.chance(SALZ.find)) return; const L = s.living().filter((a) => a.info.job === "explorer"); if (L.length) this.find(r.pick(L)); return; }
    if (this.weak !== undefined && d >= this.weak) { this.weak = undefined; s.addChron("event", T.back(this.spring.name), [], 0); } if (!this.house()) return; let a = alive(s, this.who); if (a && s.age(a) > 72) a = undefined;
    if (!a) { a = choose(s, r, (x) => x.info.temperament.stubbornness * 0.4, ["woodcutter", "limeburner", "farmer"], [18, 62]); if (!a) return; const was = this.who; this.who = a.info.id; this.next ||= d + r.int(...SALZ.order); s.life.addJoy(a, 0.1); s.addChron("event", was ? T.heir(a.info.name) : T.first(a.info.name, this.spring.name), [a.info.id], 0); }
    if (this.sacks < SALZ.most) { const n = SALZ.rate * (s.economy.take("holz", SALZ.wood) ? 1 : SALZ.cold) * (this.weak !== undefined ? SALZ.thin : 1) * (this.deep ? SALZ.deep : 1) * r.range(0.8, 1.2); this.sacks += n; this.made += n; a.coins += 0.5; }
    const home = Math.min(this.sacks, s.living().length * 0.004); this.sacks -= home; s.geld.supply("salz", home * 8); if (d % 360 === 290 && this.sacks > 5) s.story("salz_winter", 200, "misc", r.pick(T.winter), [], 0);
    const t = s.nachbarn.towns; if (t.length && d >= this.next) { this.next = d + r.int(...SALZ.order); if (this.sacks >= SALZ.size * 1.5) { const sum = Math.round(SALZ.size * SALZ.price * r.range(0.9, 1.2)); this.sacks -= SALZ.size; this.sold += SALZ.size; this.earned += sum; s.treasury += Math.round(sum * 0.7); a.coins += sum * 0.3; s.story("salz_verkauf", 35, "event", s.chronist.say("salz_verkauf", T.sold.map((f) => f(r.pick(t).name, SALZ.size, sum))), [a.info.id], 0); } }
    const lv = s.reife.level("brine") * (this.deep ? SALZ.safe : 1); if (lv > 0 && this.weak === undefined && d - this.last > SALZ.pause && r.chance(SALZ.weak * lv * (s.jahr.drought ? 2 : 1))) this.runWeak();
  }
  private find(a?: Agent): boolean {
    const s = this.s, c = s.entw.center(), far = (x: number, y: number) => { const t = s.therme.spring; return t && Math.hypot(t.x - x, t.y - y) < 8 ? 20 : 0; }; // with room beside it for the works, further out if need be; the ground is only as good as it is
    const p = freeSpot(s, 7, 5, c, SALZ.near[0], SALZ.near[1], far) ?? freeSpot(s, 7, 5, c, SALZ.near[1], SALZ.near[1] + 24, far) ?? freeSpot(s, SALZ.w, SALZ.h, c, SALZ.near[0], SALZ.near[1], far); if (!p) return false;
    this.spring = { ...p, by: a?.info.name ?? "", day: s.dayAbs(), name: this.r.pick(T.names) }; if (a) { s.drama.addRep(a, 0.12); s.life.addJoy(a, 0.12); s.remember(a, T.foundMem); } s.renew(); s.addChron("discovery", T.found(a?.info.name ?? T.somebody, this.spring.name), a ? [a.info.id] : [], 0); return true;
  }
  // ------------------------------------------------------------ hardship
  private runWeak() { const s = this.s, a = alive(s, this.who); this.last = s.dayAbs(); this.weak = this.last + this.r.int(...SALZ.days); this.weaks++; if (a) { s.life.addJoy(a, -0.06); s.setEmotion(a, "sadness", 0.5); } s.addChron("event", s.chronist.say("salz_schwach", T.weak.map((f) => f(this.spring!.name, a?.info.name ?? T.somebody))), a ? [a.info.id] : [], 0); if (!this.deep && !s.drama.hasMotion("salz_tiefer")) s.drama.motion({ kind: "ext", ext: "salz_tiefer", prio: 4 }); }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.salz_tiefer = { text: () => T.motion(SALZ.cost), lean: (a) => a.info.conscience * 0.3 + (["merchant", "innkeeper", "hunter"].includes(a.info.job) ? 0.3 : 0) + (a.info.id === this.who ? 0.6 : 0) + (s.treasury > 300 ? 0.1 : -0.4), apply: (_q, pass) => { if (!pass || s.treasury < SALZ.cost) return T.motionNo; s.treasury -= SALZ.cost; this.deep = true; if (this.weak !== undefined) this.weak = Math.min(this.weak, s.dayAbs() + 6); return T.motionYes; } };
  }
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, b = this.house(), h = s.hour(); if (!b || a.info.id !== this.who || h < 6 || h >= 17 || s.isSunday() || s.krank.of(a) || !r.chance(0.75)) return false;
    s.assign(a, s.taskHelpers(a).inside(b, "working", r.range(90, 170), T.workWalk, r.pick(T.work), { kind: "salzsieden" })); return true;
  }
  god(ev: "weak_brine" | "white_gold") { const s = this.s, a = alive(s, this.who); if (ev === "weak_brine") { if (this.spring && this.house() && this.weak === undefined) this.runWeak(); else s.addChron("event", T.soup, [], 0); return; } for (const x of s.living()) s.life.addJoy(x, 0.015); if (!this.spring) { const L = s.living().filter((x) => x.info.job === "explorer"); if (this.find(L.length ? this.r.pick(L) : undefined)) return; } this.weak = undefined; if (this.house()) this.sacks = Math.min(SALZ.most, this.sacks + 15); s.treasury += 50; s.addChron("festival", T.gold, a ? [a.info.id] : [], 0); }
  notes(a: Agent): string[] { return a.info.id === this.who && this.house() ? [T.note] : []; }
  view(): SaltView | undefined { const o = this.spring; if (!o) return undefined; const a = alive(this.s, this.who), h = this.s.hour(); return { x: o.x, y: o.y, name: o.name, by: o.by, ...(this.house() ? { sacks: Math.floor(this.sacks), made: Math.round(this.made), sold: this.sold, earned: this.earned, ...(a ? { who: a.info.name } : {}), ...(a && h >= 6 && h < 18 && !this.s.isSunday() ? { on: true as const } : {}) } : {}), ...(this.weak !== undefined ? { weak: Math.max(1, this.weak - this.s.dayAbs()) } : {}), ...(this.deep ? { deep: true as const } : {}) }; }
}
