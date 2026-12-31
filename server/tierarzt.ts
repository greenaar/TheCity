// [Vet] A practice with a waiting room in which the patients look at each other (server/tierarzt.ts, class Tierarzt, sim.tierarzt).
//  • Project `tierarztpraxis` (85 people): every morning one to four animals come, with their people. Dogs, cats, cows, a goose, sometimes somebody from the
//    zoo. The herds stay healthier for it.
//  • Hardship, gate "mixup" (reife.ts): the patients are given to the wrong people. The goat goes home with the owner of the cat, and some would rather keep
//    it that way. The council may pay for ribbons with names. God mode: `wrong_patient` and `all_healthy`.
import type { VetView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { alive, choose } from "./amt.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/tierarzt.ts";

export const VET = { open: 8.5, close: 15.5, most: 4, price: 2, herd: 1.02, bad: 0.03, pause: 40, days: [2, 5] as const, safe: 0.1, cost: 45 };
/** the same order in the texts and in the scene: dog, cat, cow, goat, hen, horse, rabbit, parrot, tortoise, pig */
export const PATIENTS = 10;
interface Patient { k: number; id: string; done?: boolean }
export interface VetSave { v: 1; who?: string; day?: number; list: Patient[]; cured: number; swap?: { a: string; b: string; ka: number; kb: number; until: number }; swaps: number; plan?: boolean; tags?: boolean; last: number }

export class Tierarzt {
  who?: string; private day?: number; list: Patient[] = []; cured = 0; /** two animals that are with the wrong people */ swap?: VetSave["swap"]; swaps = 0; private plan = false; tags = false; private last = -999; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 1019 + 131 + Math.floor(this.s.T)); }
  save(): VetSave { return { v: 1, who: this.who, day: this.day, list: this.list, cured: this.cured, swap: this.swap, swaps: this.swaps, plan: this.plan, tags: this.tags, last: this.last }; }
  load(d?: VetSave) { this.who = d?.who; this.day = d?.day; this.list = d?.list ?? []; this.cured = d?.cured ?? 0; this.swap = d?.swap; this.swaps = d?.swaps ?? 0; this.plan = d?.plan ?? false; this.tags = d?.tags ?? false; this.last = d?.last ?? -999; this.reseed(); }
  house() { return this.s.buildings.find((b) => b.kind === "tierarztpraxis" && b.construction === undefined); }
  mods(): Partial<Record<Lever, number>>[] { return this.house() && alive(this.s, this.who) ? [{ vieh: VET.herd, laune: 0.002 }] : []; }
  /** who sits in the waiting room right now */
  private waiting() { return this.list.filter((p) => { const a = alive(this.s, p.id); return !p.done && a?.task?.kind === "tierbesuch" && a.phase === "do"; }); }
  private open() { const h = this.s.hour(); return this.day === this.s.dayAbs() && h >= VET.open && h < VET.close; }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(); if (!this.house()) return; let a = alive(s, this.who); if (a && s.age(a) > 74) a = undefined;
    if (!a) { a = choose(s, r, (x) => x.info.conscience * 0.5 + x.info.temperament.curiosity * 0.2 - x.info.temperament.anxiety * 0.2, ["shepherd", "farmer", "scholar"], [22, 64]); if (!a) return; const was = this.who; this.who = a.info.id; s.life.addJoy(a, 0.1); s.addChron("event", (was ? T.heir : T.first)(a.info.name), [a.info.id], 0); }
    if (this.swap && d >= this.swap.until) this.giveBack(); this.day = undefined; this.list = []; this.plan = false; if (s.isSunday() || s.krank.quarantine || s.stormUntil > s.T) return;
    // horses belong to people with a stable, cows and pigs to the farms, the rest to anybody
    const farm = (x: Agent) => ["farmer", "shepherd", "miller"].includes(x.info.job), L = r.shuffle(s.living().filter((x) => s.age(x) >= 8 && s.age(x) < 78 && x.info.id !== this.who && !s.entw.isVisitor(x) && !s.krank.of(x) && !x.inside?.startsWith("@"))), n = Math.min(L.length, r.int(1, VET.most)); this.day = d; for (let i = 0; i < n; i++) this.list.push({ k: farm(L[i]!) ? r.pick([2, 3, 4, 5, 9, 0]) : r.pick([0, 1, 0, 1, 4, 6, 7, 8, 3]), id: L[i]!.info.id });
    const lv = s.reife.level("mixup") * (this.tags ? VET.safe : 1); this.plan = lv > 0 && n > 1 && !this.swap && d - this.last > VET.pause && r.chance(VET.bad * lv);
  }
  // ------------------------------------------------------------ hardship
  private mix(P: Patient[]): boolean {
    const s = this.s, r = this.r, L = P.filter((p) => alive(s, p.id)); let pair: [Patient, Patient] | undefined; for (const a of L) for (const b of L) if (a.id < b.id && a.k !== b.k) pair ??= [a, b]; if (!pair || this.swap) return false; const [p, q] = pair, a = alive(s, p.id)!, b = alive(s, q.id)!; this.plan = false; this.last = s.dayAbs(); this.swaps++; this.swap = { a: p.id, b: q.id, ka: p.k, kb: q.k, until: s.dayAbs() + r.int(...VET.days) };
    for (const x of [a, b]) { s.setEmotion(x, r.chance(0.5) ? "anger" : "curious", 0.5); s.life.addJoy(x, -0.02); } s.addChron("event", s.chronist.say(`vet_tausch${p.k}`, T.swap.map((f) => f(a.info.name, b.info.name, T.animal[p.k]!, T.animal[q.k]!))), [a.info.id, b.info.id], 0); if (!this.tags && !s.drama.hasMotion("tier_schleife")) s.drama.motion({ kind: "ext", ext: "tier_schleife", prio: 3 }); return true;
  }
  private giveBack() { const s = this.s, r = this.r, w = this.swap!, a = alive(s, w.a), b = alive(s, w.b); this.swap = undefined; if (!a || !b) return; const keep = r.chance(0.25); for (const [x, y] of [[a, b], [b, a]] as const) { s.setRel(x, y, (x.rel[y.info.id] ?? 0) + 0.12); s.life.addJoy(x, 0.04); } s.addChron("misc", s.chronist.say(keep ? "vet_behalten" : "vet_zurueck", (keep ? T.keep : T.back).map((f) => f(a.info.name, b.info.name, T.animal[w.ka]!, T.animal[w.kb]!))), [a.info.id, b.info.id], 0); }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.tier_schleife = { text: () => T.motion(VET.cost), lean: (a) => a.info.conscience * 0.5 + (this.swap && [this.swap.a, this.swap.b].includes(a.info.id) ? 0.4 : 0) + (s.treasury > 130 ? 0.05 : -0.35) - 0.05, apply: (_q, pass) => { if (!pass || s.treasury < VET.cost) return T.motionNo; s.treasury -= VET.cost; this.tags = true; return T.motionYes; } };
  }
  /** sim.decide, before work: an ill animal does not wait */
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, b = this.house(), h = s.hour(), me = a.info.id; if (!b || s.krank.of(a) || s.entw.isVisitor(a) || !alive(s, this.who)) return false; const { inside, outside } = s.taskHelpers(a);
    if (me === this.who) { if (h < VET.open - 0.5 || h > 17 || s.isSunday()) return false; const w = this.waiting().length > 0; s.assign(a, inside(b, "working", r.range(35, 80), T.workWalk, r.pick(w ? T.work : T.idle), { kind: "tierarzt" })); return true; }
    const p = this.open() ? this.list.find((x) => x.id === me && !x.done) : undefined; if (!p || h > VET.close - 1 || !r.chance(0.5)) return false;
    s.assign(a, outside(s.neighbourTiles(b.door, 1), "idle", r.range(35, 75), T.walk(T.animal[p.k]!), r.pick(T.wait), { kind: "tierbesuch", onDone: (x) => {
      p.done = true; this.cured++; const w = alive(s, this.who), c = Math.min(Math.max(0, x.coins), VET.price); x.coins -= c; if (w) { w.coins += c; s.setRel(x, w, (x.rel[w.info.id] ?? 0) + 0.06); } s.life.addJoy(x, 0.03); x.needs.social = clamp(x.needs.social - 0.2); if (r.chance(0.12)) s.story("vet_fall", 9, "misc", s.chronist.say(`vet_fall${p.k}`, T.cured.map((f) => f(x.info.name, T.animal[p.k]!, w?.info.name ?? T.somebody))), [x.info.id], 0);
      if (this.plan && this.list.filter((q) => q.done).length > 1) this.mix(this.list.filter((q) => q.done)); } })); return true;
  }
  god(ev: "wrong_patient" | "all_healthy") { const s = this.s; if (ev === "wrong_patient") { if (!this.house() || !this.mix(this.list)) s.addChron("event", this.house() ? T.quiet : T.slippers, [], 0); return; } if (this.swap) this.giveBack(); for (const a of s.living()) s.life.addJoy(a, 0.025); if (this.house()) this.cured += 6; s.addChron("festival", this.house() ? T.healthy : T.wag, [], 0); }
  notes(a: Agent): string[] { return a.info.id === this.who && this.house() ? [T.note] : []; }
  view(): VetView | undefined { if (!this.house()) return undefined; const s = this.s, w = this.waiting().map((p) => p.k), o = this.swap; return { who: alive(s, this.who)?.info.name, cured: this.cured, ...(w.length ? { wait: w } : {}), ...(this.open() ? { left: this.list.filter((p) => !p.done).length } : {}), ...(o ? { swap: [alive(s, o.a)?.info.name ?? "", T.animal[o.kb]!, alive(s, o.b)?.info.name ?? "", T.animal[o.ka]!] as [string, string, string, string] } : {}), ...(this.tags ? { tags: true as const } : {}), ...(this.swaps ? { swaps: this.swaps } : {}) }; }
}
