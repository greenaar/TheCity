// [Village oven] One oven for everybody (server/backofen.ts, class Backofen, sim.backofen).
//  • Project `backofen` (30 people): every few days somebody lights the big oven near the square. In the morning every household brings its dough, in the
//    afternoon everybody fetches a loaf, and in between there is time to talk. One fire instead of many: a little flour becomes a little more bread.
//  • Hardship, gate "loaves" (reife.ts): the loaves get mixed up. Some fall out over a crust, others discover that the neighbours bake better. The council
//    may have a wooden stamp carved for every household. God mode: `loaves_mixed` and `cake_day`.
import type { OvenView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { alive, choose } from "./amt.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/backofen.ts";

export const OFEN = { every: 4, loaves: 14, fire: 6, bring: [7.2, 11.5] as const, ready: 13, close: 19, flour: 1.4, bread: 2.2, bad: 0.2, pause: 28, safe: 0.1, cost: 25, quarrel: 0.6 };
export interface OfenSave { v: 1; who?: string; next: number; day?: number; dough: string[]; out: string[]; baked: number; mix?: boolean; told?: boolean; mixes: number; stamps?: boolean; last: number }

export class Backofen {
  who?: string; private next = -1; /** the day of the fire */ day?: number; /** who has brought dough; who has fetched a loaf */ dough: string[] = []; out: string[] = []; baked = 0; /** nobody knows whose is whose today */ mix = false; private told = false; mixes = 0; stamps = false; private last = -999; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 953 + 83 + Math.floor(this.s.T)); }
  save(): OfenSave { return { v: 1, who: this.who, next: this.next, day: this.day, dough: this.dough, out: this.out, baked: this.baked, mix: this.mix, told: this.told, mixes: this.mixes, stamps: this.stamps, last: this.last }; }
  load(d?: OfenSave) { this.who = d?.who; this.next = d?.next ?? -1; this.day = d?.day; this.dough = d?.dough ?? []; this.out = d?.out ?? []; this.baked = d?.baked ?? 0; this.mix = d?.mix ?? false; this.told = d?.told ?? false; this.mixes = d?.mixes ?? 0; this.stamps = d?.stamps ?? false; this.last = d?.last ?? -999; this.reseed(); }
  house() { return this.s.buildings.find((b) => b.kind === "backofen" && b.construction === undefined); }
  mods(): Partial<Record<Lever, number>>[] { return this.house() && alive(this.s, this.who) ? [{ laune: 0.003 }] : []; }
  today() { return this.day === this.s.dayAbs(); }
  private left() { return this.dough.filter((id) => !this.out.includes(id)); }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(); if (!this.house()) return; let a = alive(s, this.who); if (a && s.age(a) > 74) a = undefined;
    if (!a) { a = choose(s, r, (x) => x.info.conscience * 0.4 + x.info.temperament.sociability * 0.3, ["baker", "miller"], [20, 66]); if (!a) return; const was = this.who; this.who = a.info.id; if (!was) this.next = d + 1; s.life.addJoy(a, 0.08); s.addChron("event", (was ? T.heir : T.first)(a.info.name), [a.info.id], 0); }
    if (this.day !== undefined && this.day < d) { const n = this.left().length; if (n > 2) { s.story("ofen_rest", 40, "misc", s.chronist.say("ofen_rest", T.left.map((f) => f(n))), [], 0); s.economy.add("brot", n, "backofen"); } this.day = undefined; this.dough = []; this.out = []; this.mix = false; this.told = false; }
    if (d < this.next || s.krank.quarantine || s.stormUntil > s.T) return; this.next = d + OFEN.every; this.day = d; const lv = s.reife.level("loaves") * (this.stamps ? OFEN.safe : 1); this.mix = lv > 0 && d - this.last > OFEN.pause && r.chance(OFEN.bad * lv);
  }
  tick() { const s = this.s; if (this.mix && !this.told && this.today() && s.hour() >= OFEN.ready) { this.told = true; if (this.dough.length < 2 || !this.mixUp()) this.mix = false; } }
  // ------------------------------------------------------------ hardship
  private mixUp(): boolean {
    const s = this.s, r = this.r, L = r.shuffle(this.dough.map((id) => alive(s, id)).filter((x): x is Agent => !!x)); if (L.length < 2) return false; this.last = s.dayAbs(); this.mixes++; this.mix = true; this.told = true; let row: [Agent, Agent] | undefined, nice: [Agent, Agent] | undefined;
    for (let i = 0; i + 1 < L.length && i < 6; i += 2) { const a = L[i]!, b = L[i + 1]!, bad = r.chance(OFEN.quarrel); if (bad) row ??= [a, b]; else nice ??= [a, b]; for (const [x, y] of [[a, b], [b, a]] as const) { s.setRel(x, y, (x.rel[y.info.id] ?? 0) + (bad ? -0.1 : 0.12)); s.setEmotion(x, bad ? "anger" : "joy", 0.5); } }
    s.addChron("event", s.chronist.say("ofen_tausch", T.mixed.map((f) => f(L[0]!.info.name, L[1]!.info.name, L.length))), L.slice(0, 2).map((x) => x.info.id), 0); if (row && nice) s.story("ofen_rezept", 30, "misc", s.chronist.say("ofen_rezept", T.better.map((f) => f(nice![0].info.name, nice![1].info.name))), nice.map((x) => x.info.id), 0);
    if (!this.stamps && !s.drama.hasMotion("ofen_stempel")) s.drama.motion({ kind: "ext", ext: "ofen_stempel", prio: 3 }); return true;
  }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.ofen_stempel = { text: () => T.motion(OFEN.cost), lean: (a) => a.info.conscience * 0.5 + (this.dough.includes(a.info.id) ? 0.2 : 0) - a.info.temperament.sociability * 0.15 + (s.treasury > 80 ? 0.1 : -0.3), apply: (_q, pass) => { if (!pass || s.treasury < OFEN.cost) return T.motionNo; s.treasury -= OFEN.cost; this.stamps = true; return T.motionYes; } };
  }
  /** sim.decide, before work: the dough does not wait */
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, b = this.house(), h = s.hour(), me = a.info.id; if (!b || !this.today() || h < OFEN.fire || h > OFEN.close || s.krank.of(a) || s.entw.isVisitor(a) || !alive(s, this.who) || s.stormUntil > s.T) return false; const { outside } = s.taskHelpers(a), at = s.neighbourTiles(b.door, 1);
    if (me === this.who) { if (h > OFEN.ready + 3 || !r.chance(0.85)) return false; s.assign(a, outside(at, "working", r.range(50, 100), T.workWalk, r.pick(h < OFEN.ready ? T.work : T.hand), { kind: "backofen", carryDo: h < 8 ? "wood" : "bread" })); return true; }
    if (s.age(a) < 13) return false; const mine = this.dough.includes(me);
    if (!mine && h >= OFEN.bring[0] && h < OFEN.bring[1] && this.dough.length < OFEN.loaves) {
      if (!a.info.homeId || this.dough.some((id) => s.agents.get(id)?.info.homeId === a.info.homeId) || !r.chance(0.3)) return false; const way = s.living().filter((x) => x.task?.kind === "teig"); if (this.dough.length + way.length >= OFEN.loaves || way.some((x) => x.info.homeId === a.info.homeId)) return false;
      s.assign(a, outside(at, "talking", r.range(8, 20), T.bringWalk, r.pick(T.bring), { kind: "teig", carryWalk: "flour", onDone: (x) => { if (!this.today() || this.dough.includes(me) || this.dough.length >= OFEN.loaves) return; this.dough.push(me); x.needs.social = clamp(x.needs.social - 0.2); if (s.economy.take("mehl", OFEN.flour)) s.economy.add("brot", OFEN.bread, "backofen"); } })); return true;
    }
    if (mine && !this.out.includes(me) && h >= OFEN.ready && r.chance(0.6)) { s.assign(a, outside(at, "idle", r.range(12, 30), T.fetchWalk, r.pick(this.mix ? T.whose : T.fetch), { kind: "brotholen", carryDo: "bread", onDone: (x) => { if (!this.today() || this.out.includes(me)) return; this.out.push(me); this.baked++; s.life.addJoy(x, this.mix ? 0.005 : 0.015); x.needs.hunger = clamp(x.needs.hunger - 0.3); x.needs.social = clamp(x.needs.social - 0.25); } })); return true; }
    return false;
  }
  god(ev: "loaves_mixed" | "cake_day") {
    const s = this.s; if (ev === "loaves_mixed") { if (!this.today() || this.told || !this.mixUp()) s.addChron("event", T.toast, [], 0); return; }
    this.mix = false; for (const a of s.living()) { s.life.addJoy(a, 0.03); a.needs.hunger = clamp(a.needs.hunger - 0.2); } if (this.house()) this.baked += 10; s.addChron("festival", this.house() ? T.cake : T.pan, [], 0);
  }
  notes(a: Agent): string[] { return a.info.id === this.who && this.house() ? [T.note] : []; }
  view(): OvenView | undefined { if (!this.house()) return undefined; const s = this.s, h = s.hour(), on = this.today(); return { who: alive(s, this.who)?.info.name, baked: this.baked, ...(on && h >= OFEN.fire && h < OFEN.close ? { on: true as const } : {}), ...(on ? { dough: this.dough.length, left: this.left().length, ...(h >= OFEN.ready ? { ready: true as const } : {}) } : { days: Math.max(1, this.next - s.dayAbs()) }), ...(on && this.mix && this.told ? { mix: true as const } : {}), ...(this.stamps ? { stamps: true as const } : {}), ...(this.mixes ? { mixes: this.mixes } : {}) }; }
}
