// [Dentist] A chair, a lamp and a great deal of courage (server/zahn.ts, class Zahn, sim.zahn).
//  • Project `zahnstube` (90 people, the village doctor): teeth ache now and then. Whoever has it wears a scarf round the head (AgentInfo.look.ache), is in a bad mood and
//    has excellent reasons not to go today. After a while they go after all.
//  • Whoever can afford it takes a gold tooth, and smiles at everything for a week.
//  • Hardship, gate "tooth" (reife.ts): the wrong one is pulled. The council may pay for a gas that makes people laugh. God mode: `wrong_tooth` and `golden_smile`.
import type { DentistView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { alive, choose } from "./amt.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/zahn.ts";

export const ZAHN = { ache: 0.0011, clean: 0.6, price: 4, gold: 24, open: [8.5, 17.5] as const, drag: 16, most: 7, bad: 0.02, pause: 50, cost: 70, safe: 0.12 };
export interface ZahnSave { v: 1; who?: string; aches: Record<string, number>; gold: string[]; pulled: number; fled: number; wrong: number; gas?: boolean; last: number }

export class Zahn {
  who?: string; /** who has a toothache, since which day */ aches: Record<string, number> = {}; /** gold teeth */ gold: string[] = []; pulled = 0; /** turned round at the door */ fled = 0; wrong = 0; gas = false; private last = -999; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 739 + 241 + Math.floor(this.s.T)); }
  save(): ZahnSave { return { v: 1, who: this.who, aches: this.aches, gold: this.gold, pulled: this.pulled, fled: this.fled, wrong: this.wrong, gas: this.gas, last: this.last }; }
  load(d?: ZahnSave) { this.who = d?.who; this.aches = d?.aches ?? {}; this.gold = d?.gold ?? []; this.pulled = d?.pulled ?? 0; this.fled = d?.fled ?? 0; this.wrong = d?.wrong ?? 0; this.gas = d?.gas ?? false; this.last = d?.last ?? -999; this.reseed(); }
  house() { return this.s.buildings.find((b) => b.kind === "zahnstube" && b.construction === undefined); }
  /** entwicklung.ts: somebody has to teach it */
  possible() { return !!alive(this.s, this.s.heiler.doctor); }
  mods(): Partial<Record<Lever, number>>[] { return this.house() && alive(this.s, this.who) ? [{ gesund: 0.98 }] : []; }
  private scarf(a: Agent, on: boolean) { if (!!a.info.look.ache === on) return; const { ache: _, ...look } = a.info.look; a.info.look = on ? { ...look, ache: true } : look; this.s.outbox.push({ type: "agentAdded", agent: a.info }); }
  private fits(a: Agent) { const s = this.s; return s.age(a) >= 7 && !s.entw.isVisitor(a) && s.figures.kindOf(a) === undefined && a.info.id !== this.who && this.aches[a.info.id] === undefined; }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(); this.gold = this.gold.filter((id) => alive(s, id)); if (!this.house()) return; let a = alive(s, this.who); if (a && s.age(a) > 70) a = undefined; if (!a) { a = choose(s, r, (x) => x.info.temperament.stubbornness * 0.4 + (1 - x.info.temperament.anxiety) * 0.3, ["smith", "scholar", "carpenter"], [22, 62]); if (!a) return; const was = this.who; this.who = a.info.id; delete this.aches[a.info.id]; this.scarf(a, false); s.life.addJoy(a, 0.08); s.addChron("event", (was ? T.heir : T.first)(a.info.name), [a.info.id], 0); }
    a.coins += 0.4; for (const [id, since] of Object.entries(this.aches)) { const x = alive(s, id); if (!x) { delete this.aches[id]; continue; } s.life.addJoy(x, -0.006); if (d - since >= ZAHN.drag && !x.inside?.startsWith("@")) { const F = s.friendsOf(x, 4)[0]; s.story("zahn_schleppen", 25, "misc", s.chronist.say("tooth_drag", T.drag.map((f) => f(x.info.name, F?.info.name ?? a!.info.name))), [id], 0); this.treat(x); } }
    if (Object.keys(this.aches).length < ZAHN.most) { const L = s.living().filter((x) => this.fits(x)), p = L.length * ZAHN.ache * (s.entw.activeLaws().includes("zahnpflege") ? ZAHN.clean : 1); if (L.length && r.chance(p)) this.start(r.pick(L)); }
    const lv = s.reife.level("tooth") * (this.gas ? ZAHN.safe : 1); if (lv > 0 && d - this.last > ZAHN.pause && this.pulled > 2 && r.chance(ZAHN.bad * lv)) this.slip(a);
  }
  private start(x: Agent) { const s = this.s; this.aches[x.info.id] = s.dayAbs(); this.scarf(x, true); s.remember(x, T.mem); s.story("zahn_weh", 18, "misc", s.chronist.say("tooth_ache", T.ache.map((f) => f(x.info.name))), [x.info.id], 0); }
  /** out with it */
  private treat(x: Agent) {
    const s = this.s, a = alive(s, this.who), id = x.info.id; if (!a) return; delete this.aches[id]; this.scarf(x, false); this.pulled++; s.life.addJoy(x, 0.08); if (x.coins > ZAHN.price + 2) { x.coins -= ZAHN.price; a.coins += ZAHN.price; }
    if (s.age(x) >= 20 && x.coins > ZAHN.gold * 3 && !this.gold.includes(id) && this.r.chance(0.15 + x.info.temperament.sociability * 0.4)) { x.coins -= ZAHN.gold; a.coins += ZAHN.gold * 0.6; s.treasury += ZAHN.gold * 0.4; this.gold.push(id); s.life.addJoy(x, 0.05); s.story("zahn_gold", 20, "misc", s.chronist.say("tooth_gold", T.golden.map((f) => f(x.info.name, a.info.name))), [id], 0); return; }
    s.story("zahn_raus", 14, "misc", s.chronist.say("tooth_out", T.out.map((f) => f(x.info.name, a.info.name))), [id], 0);
  }
  // ------------------------------------------------------------ hardship
  private slip(a: Agent) { const s = this.s, r = this.r, id = Object.keys(this.aches)[0], L = s.living().filter((y) => this.fits(y) && s.age(y) >= 16), x = alive(s, id) ?? (L.length ? r.pick(L) : undefined); if (!x) return; this.last = s.dayAbs(); this.wrong++; if (this.aches[x.info.id] === undefined) { this.aches[x.info.id] = this.last; this.scarf(x, true); } s.setEmotion(x, "anger", 0.9); s.setEmotion(a, "shame", 0.7); s.life.addJoy(x, -0.05); s.setRel(x, a, (x.rel[a.info.id] ?? 0) - 0.25); s.drama.addRep(a, -0.04); s.addChron("event", s.chronist.say("tooth_wrong", T.wrong.map((f) => f(x.info.name, a.info.name))), [x.info.id, a.info.id], 0); if (!this.gas && !s.drama.hasMotion("zahn_gas")) s.drama.motion({ kind: "ext", ext: "zahn_gas", prio: 3 }); }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.zahn_gas = { text: () => T.motion(ZAHN.cost), lean: (a) => a.info.temperament.anxiety * 0.5 + a.info.temperament.curiosity * 0.3 + (this.aches[a.info.id] !== undefined ? 0.8 : 0) + (s.treasury > 220 ? 0 : -0.4) - 0.2, apply: (_q, pass) => { if (!pass || s.treasury < ZAHN.cost) return T.motionNo; s.treasury -= ZAHN.cost; this.gas = true; return T.motionYes; } };
  }
  /** sim.ts, before work and school */
  duty(a: Agent): boolean { return (a.info.id === this.who || this.aches[a.info.id] !== undefined) && this.freeTime(a); }
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, b = this.house(), h = s.hour(); if (!b || h < ZAHN.open[0] || h >= ZAHN.open[1] || s.krank.of(a)) return false; const { inside, outside } = s.taskHelpers(a);
    if (a.info.id === this.who) { if (!r.chance(0.75)) return false; s.assign(a, inside(b, "working", r.range(90, 170), T.workWalk, r.pick(T.work), { kind: "zahnarzt" })); return true; }
    const since = this.aches[a.info.id], m = alive(s, this.who); if (since === undefined || m?.task?.kind !== "zahnarzt" || m.inside !== b.id || !r.chance(0.12 + (s.dayAbs() - since) * 0.05)) return false;
    if (!this.gas && r.chance(0.2 + a.info.temperament.anxiety * 0.4)) { this.fled++; s.assign(a, outside(s.neighbourTiles(b.door, 1), "idle", r.range(8, 18), T.walk, r.pick(T.doubt), { kind: "zahn_zoegern", onDone: (x) => { s.story("zahn_flucht", 16, "misc", s.chronist.say("tooth_flee", T.flee.map((f) => f(x.info.name))), [x.info.id], 0); } })); return true; }
    s.assign(a, inside(b, "idle", r.range(25, 45), T.walk, r.pick(this.gas ? T.laugh : T.sit), { kind: "zahnziehen", onDone: (x) => { if (this.aches[x.info.id] !== undefined) this.treat(x); } })); return true;
  }
  god(ev: "wrong_tooth" | "golden_smile") { const s = this.s, a = alive(s, this.who); if (ev === "wrong_tooth") { if (this.house() && a) this.slip(a); else s.addChron("event", T.nut, [], 0); return; } for (const x of s.living()) { s.life.addJoy(x, 0.03); if (this.aches[x.info.id] !== undefined) { delete this.aches[x.info.id]; this.scarf(x, false); } } if (this.house()) for (const x of s.living().filter((y) => s.age(y) >= 20 && !s.entw.isVisitor(y) && !this.gold.includes(y.info.id)).slice(0, 5)) this.gold.push(x.info.id); s.addChron("festival", this.house() ? T.smile : T.apple, [], 0); }
  notes(a: Agent): string[] { return [...(a.info.id === this.who ? [T.note] : []), ...(this.aches[a.info.id] !== undefined ? [T.noteAche(this.s.dayAbs() - this.aches[a.info.id]!)] : []), ...(this.gold.includes(a.info.id) ? [T.noteGold] : [])]; }
  view(): DentistView | undefined { if (!this.house()) return undefined; const a = alive(this.s, this.who); return { ...(a ? { who: a.info.name } : {}), aches: Object.keys(this.aches).length, pulled: this.pulled, gold: clamp(this.gold.length, 0, 999), fled: this.fled, ...(this.gas ? { gas: true as const } : {}), ...(this.wrong ? { wrong: this.wrong } : {}) }; }
}
