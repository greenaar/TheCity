// [Bell foundry] The village casts its own bells (server/glocke.ts, class Glockengiesser, sim.glocke).
//  • Project `glockengiesserei` (120 people, a church): people bring pots, buckles and spoons until there is metal enough. On casting day everybody stands round the
//    pit. The bell cools for days, then it is hauled up into the church. Each one has a name, a weight and its own note; the client rings them
//    (client/klang.ts). Three hang in the church, the others go to the towns.
//  • Hardship, gate "crackedbell" (reife.ts): a bell cracks at its first ring and has to be cast again. The council may let bells cool twice as long.
//    God mode: `cracked_bell` and `bell_rings`.
import type { BellView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { alive, choose } from "./amt.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/glocke.ts";

export const GLOCKE = { metal: 1.6, give: 2.2, iron: 0.15, wait: [3, 6] as const, from: 17, to: 21, cool: [5, 8] as const, own: 3, rest: 50, price: 150, crack: 0.3, cost: 45, safe: 0.1, back: 55, kg: [[620, 880], [380, 520], [210, 300]] as const, note: [220, 277, 330] as const };
interface Bell { name: string; f: number; kg: number; day: number }
export interface GlockeSave { v: 1; who?: string; metal: number; cast?: { day: number; bell: Bell }; cool?: { until: number; bell: Bell }; bells: Bell[]; names: number; sold: number; cracks: number; rest: number; slow: boolean; came: number }

export class Glockengiesser {
  who?: string; /** 0–100, enough for the next bell */ metal = 0; cast?: GlockeSave["cast"]; cool?: GlockeSave["cool"]; bells: Bell[] = []; private names = 0; sold = 0; cracks = 0; private rest = 0; slow = false; private came = 0; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 691 + 13 + Math.floor(this.s.T)); }
  save(): GlockeSave { return { v: 1, who: this.who, metal: this.metal, cast: this.cast, cool: this.cool, bells: this.bells, names: this.names, sold: this.sold, cracks: this.cracks, rest: this.rest, slow: this.slow, came: this.came }; }
  load(d?: GlockeSave) { this.who = d?.who; this.metal = d?.metal ?? 0; this.cast = d?.cast; this.cool = d?.cool; this.bells = d?.bells ?? []; this.names = d?.names ?? 0; this.sold = d?.sold ?? 0; this.cracks = d?.cracks ?? 0; this.rest = d?.rest ?? 0; this.slow = d?.slow ?? false; this.came = d?.came ?? 0; this.reseed(); }
  house() { return this.s.buildings.find((b) => b.kind === "glockengiesserei" && b.construction === undefined); }
  mods(): Partial<Record<Lever, number>>[] { return this.bells.length ? [{ laune: 0.002 * this.bells.length }] : []; }
  /** the metal is running */
  on() { const h = this.s.hour(); return !!this.house() && this.cast?.day === this.s.dayAbs() && h >= GLOCKE.from && h < GLOCKE.to; }
  private design(): Bell { const r = this.r, i = Math.min(this.bells.length, GLOCKE.own - 1), K = GLOCKE.kg[i]!; return { name: T.names[this.names++ % T.names.length]!, f: Math.round(GLOCKE.note[i]! * r.range(0.97, 1.03)), kg: Math.round(r.range(K[0], K[1]) / 10) * 10, day: this.s.dayAbs() }; }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(); if (!this.house()) return; let a = alive(s, this.who); if (a && s.age(a) > 72) a = undefined;
    if (!a) { a = choose(s, r, (x) => x.info.temperament.stubbornness * 0.5, ["glassmaker", "limeburner", "carpenter"], [20, 62]); if (!a) return; const was = this.who; this.who = a.info.id; s.life.addJoy(a, 0.1); s.addChron("event", was ? T.heir(a.info.name) : T.first(a.info.name), [a.info.id], 0); } a.coins += 0.4;
    if (this.cast && this.cast.day < d) { const k = this.cast; this.cast = undefined; if (this.came > 3) { s.addChron("festival", s.chronist.say("glocke_guss", T.castDone.map((f) => f(this.came, k.bell.name))), [a.info.id], 0); } this.came = 0; this.cool = { until: d + r.int(...GLOCKE.cool) * (this.slow ? 2 : 1), bell: k.bell }; return; }
    if (this.cool) { if (d >= this.cool.until) this.ring(a); return; } if (this.cast || d < this.rest) return;
    this.metal += GLOCKE.metal * r.range(0.7, 1.3) + (s.economy.take("eisen", GLOCKE.iron) ? 0.8 : 0); if (r.chance(0.12)) { const L = s.living().filter((x) => s.age(x) > 16 && !s.entw.isVisitor(x)); if (L.length) { const x = r.pick(L); this.metal += GLOCKE.give; s.drama.addRep(x, 0.01); s.story("glocke_gabe", 25, "misc", r.pick(T.gives)(x.info.name), [x.info.id], 0); } }
    if (this.metal >= 100 && s.season() !== "winter" && s.stormUntil <= s.T) { this.metal = 0; const bell = this.design(); this.cast = { day: d + r.int(...GLOCKE.wait), bell }; s.addChron("event", T.soon(bell.name, this.cast.day - d), [a.info.id], 0); }
  }
  /** the first ring: it sings, or it cracks */
  private ring(a?: Agent) {
    const s = this.s, r = this.r, b = this.cool!.bell, lv = s.reife.level("crackedbell") * (this.slow ? GLOCKE.safe : 1); if (lv > 0 && r.chance(GLOCKE.crack * lv)) { this.crack(a); return; } this.cool = undefined; this.rest = s.dayAbs() + GLOCKE.rest; if (a) { s.drama.addRep(a, 0.06); s.life.addJoy(a, 0.15); }
    if (this.bells.length < GLOCKE.own) { this.bells.push({ ...b, day: s.dayAbs() }); for (const x of s.living()) s.life.addJoy(x, 0.025); s.addChron("festival", s.chronist.say("glocke_haengt", T.hung.map((f) => f(b.name, b.kg, this.bells.length))), a ? [a.info.id] : [], 0); return; }
    this.sold++; const t = s.nachbarn.towns; s.treasury += GLOCKE.price * 0.7; if (a) a.coins += GLOCKE.price * 0.3; s.addChron("event", T.sold(b.name, t.length ? r.pick(t).name : T.far, GLOCKE.price), a ? [a.info.id] : [], 0);
  }
  // ------------------------------------------------------------ hardship
  private crack(a?: Agent) { const s = this.s, b = this.cool?.bell ?? this.bells.pop(); if (!b) return false; this.cool = undefined; this.cracks++; this.names = Math.max(0, this.names - 1); this.metal = GLOCKE.back; this.rest = s.dayAbs() + 5; if (a) { s.life.addJoy(a, -0.12); s.setEmotion(a, "sadness", 0.8); } for (const x of s.living()) s.life.addJoy(x, -0.006); s.addChron("event", s.chronist.say("glocke_riss", T.cracked.map((f) => f(b.name, a?.info.name ?? T.somebody))), a ? [a.info.id] : [], 0); if (!this.slow && !s.drama.hasMotion("glocke_ruhe")) s.drama.motion({ kind: "ext", ext: "glocke_ruhe", prio: 3 }); return true; }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.glocke_ruhe = { text: () => T.motion(GLOCKE.cost), lean: (a) => a.info.conscience * 0.5 + a.info.temperament.stubbornness * 0.2 - a.info.temperament.curiosity * 0.3 + (a.info.id === this.who ? 0.5 : 0) + (s.treasury > 140 ? 0.1 : -0.3), apply: (_q, pass) => { if (!pass || s.treasury < GLOCKE.cost) return T.motionNo; s.treasury -= GLOCKE.cost; this.slow = true; return T.motionYes; } };
  }
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, b = this.house(), h = s.hour(); if (!b || s.krank.of(a)) return false; const { inside, outside } = s.taskHelpers(a), me = a.info.id === this.who;
    if (this.on()) { if (h > GLOCKE.to - 0.5 || s.age(a) < 3 || s.stormUntil > s.T || !me && !r.chance(0.6) || s.living().filter((x) => x.task?.kind === "glockenguss").length >= 45) return false; const dur = Math.max(15, Math.min(90, (GLOCKE.to - h) * 60 - 5)); s.assign(a, outside(s.neighbourTiles(b.door, 3), me ? "working" : "idle", dur, T.castWalk, me ? T.pour : r.pick(T.watch), { kind: "glockenguss", onDone: (x) => { this.came++; s.life.addJoy(x, 0.03); x.needs.social = clamp(x.needs.social - 0.3); } })); return true; }
    if (!me || h < 7 || h >= 17 || s.isSunday() || !r.chance(0.7)) return false; s.assign(a, inside(b, "working", r.range(80, 150), T.workWalk, r.pick(T.work), { kind: "glockenform" })); return true;
  }
  god(ev: "cracked_bell" | "bell_rings") { const s = this.s, a = alive(s, this.who); if (ev === "cracked_bell") { if (!this.crack(a)) s.addChron("event", T.oldBell, [], 0); return; } for (const x of s.living()) s.life.addJoy(x, 0.03); if (this.cool) this.cool.until = 0; else if (this.house() && !this.cast && this.bells.length < GLOCKE.own) { const bell = this.design(); this.bells.push(bell); s.addChron("festival", T.hung[0]!(bell.name, bell.kg, this.bells.length), a ? [a.info.id] : [], 0); return; } s.addChron("festival", T.ringing, [], 0); }
  notes(a: Agent): string[] { return a.info.id === this.who && this.house() ? [T.note] : []; }
  view(): BellView | undefined { if (!this.house() && !this.bells.length) return undefined; const s = this.s, d = s.dayAbs(), a = alive(s, this.who); return { ...(a ? { who: a.info.name } : {}), list: this.bells.map(({ name, f, kg }) => ({ name, f, kg })), metal: Math.min(100, Math.round(this.metal)), ...(this.cast ? { next: this.cast.bell.name, days: Math.max(0, this.cast.day - d) } : this.cool ? { next: this.cool.bell.name, cool: Math.max(0, this.cool.until - d) } : {}), ...(this.on() ? { on: true as const } : {}), ...(this.sold ? { sold: this.sold } : {}), ...(this.cracks ? { cracks: this.cracks } : {}), ...(this.slow ? { slow: true as const } : {}) }; }
}
