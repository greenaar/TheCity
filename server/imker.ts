// [Beekeeper] Hives, swarms, honey and wax (server/imker.ts, class Imker, sim.imker).
//  • Project `imkerei` (35 people): somebody patient becomes the beekeeper. Hives give honey from spring to late summer, wax becomes candles for the church,
//    and an orchard within 14 tiles bears up to a quarter more.
//  • In May and June swarms leave the hives. Whoever catches one in time has a hive more; a hard winter costs one.
//  • Hardship, gate "bees" (reife.ts): an angry swarm on the square, stings for whoever stands there. The council may pay for veils and a smoker.
//    God mode: `angry_swarm` and `honey_year`.
import type { BeeView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { Rng } from "./rng.ts";
import { T } from "./text/imker.ts";

export const IMKER = { start: 3, most: 14, honey: 0.22, wax: 7, from: 40, to: 225, swarm: [60, 150] as const, out: 0.05, reach: 14, fruit: 0.25, angry: 0.03, pause: 40, cost: 30, safe: 0.25 };
interface Swarm { x: number; y: number; day: number; got?: boolean }
export interface ImkerSave { v: 1; who?: string; hives: number; honey: number; candles: number; swarm?: Swarm; caught: number; veils?: boolean; stings: number; last: number; gold: number }

export class Imker {
  who?: string; hives = 0; /** honey and candles so far */ honey = 0; candles = 0; swarm?: Swarm; caught = 0; veils = false; stings = 0; /** a golden year until this day */ gold = 0; private last = -999; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 607 + 131 + Math.floor(this.s.T)); }
  save(): ImkerSave { return { v: 1, who: this.who, hives: this.hives, honey: Math.round(this.honey), candles: this.candles, swarm: this.swarm, caught: this.caught, veils: this.veils, stings: this.stings, last: this.last, gold: this.gold }; }
  load(d?: ImkerSave) { this.who = d?.who; this.hives = d?.hives ?? 0; this.honey = d?.honey ?? 0; this.candles = d?.candles ?? 0; this.swarm = d?.swarm; this.caught = d?.caught ?? 0; this.veils = d?.veils ?? false; this.stings = d?.stings ?? 0; this.last = d?.last ?? -999; this.gold = d?.gold ?? 0; this.reseed(); }
  house() { return this.s.buildings.find((b) => b.kind === "imkerei" && b.construction === undefined); }
  private ag(id?: string): Agent | undefined { const a = id ? this.s.agents.get(id) : undefined; return a?.alive ? a : undefined; }
  mods(): Partial<Record<Lever, number>>[] { return this.house() && this.hives ? [{ feld: 1 + Math.min(0.03, this.hives * 0.003), sammeln: 1.02 }] : []; }
  /** obst.ts: bees next door, more fruit */
  fruit(b?: { x: number; y: number }): number { const o = this.house(); return o && b && Math.hypot(o.x - b.x, o.y - b.y) < IMKER.reach ? 1 + IMKER.fruit * Math.min(1, this.hives / 8) : 1; }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(), doy = d % 360; if (!this.house()) return; let a = this.ag(this.who); if (a && s.age(a) > 78) a = undefined;
    if (!a) { const L = s.living().filter((x) => s.age(x) >= 18 && s.age(x) < 70 && !s.entw.isVisitor(x) && !x.inside?.startsWith("@") && !["priest", "innkeeper", "healer", "teacher", "smith", "miner"].includes(x.info.job)); if (!L.length) return; a = r.weighted(L, (x) => 0.05 + (1 - x.info.temperament.anxiety) * 0.5 + (["farmer", "shepherd"].includes(x.info.job) ? 0.3 : 0) + (s.age(x) > 45 ? 0.2 : 0)); const was = this.who; this.who = a.info.id; if (!was) this.hives = Math.max(this.hives, IMKER.start); s.life.addJoy(a, 0.08); s.addChron("event", (was ? T.heir : T.first)(a.info.name), [a.info.id], 0); }
    if (doy >= IMKER.from && doy < IMKER.to && s.stormUntil <= s.T && this.hives) { const n = this.hives * IMKER.honey * (doy >= 70 && doy < 180 ? 1 : 0.45) * (d < this.gold ? 1.8 : 1); s.economy.add("honig", n, "imkerei"); this.honey += n; a.coins += n * 0.25; }
    if (d % IMKER.wax === 0 && this.hives && s.buildings.some((b) => b.kind === "church")) { const n = Math.ceil(this.hives / 3); this.candles += n; a.coins += n * 0.4; for (const x of r.shuffle(s.living()).slice(0, n * 4)) if ((x.beliefs.Glaube ?? 0) > 0) s.life.addJoy(x, 0.006); }
    const w = this.swarm; if (w && w.day < d) { this.swarm = undefined; if (!w.got) s.story("schwarm_weg", 25, "misc", s.chronist.say("imker_gone", T.gone.map((f) => f(a!.info.name))), [a.info.id], 0); }
    if (!this.swarm && doy >= IMKER.swarm[0] && doy <= IMKER.swarm[1] && s.stormUntil <= s.T && this.hives && this.hives < IMKER.most && r.chance(IMKER.out)) this.leave(d);
    if (doy === 350 && this.hives > 3 && r.chance(0.35)) { this.hives--; s.story("imker_winter", 100, "event", s.chronist.say("imker_winter", T.winter.map((f) => f(a!.info.name))), [a.info.id], 0); }
    if (doy === 200 && this.hives) s.story("imker_ernte", 100, "event", s.chronist.say("imker_harvest", T.harvest.map((f) => f(a!.info.name, this.hives))), [a.info.id], 0);
    const lv = s.reife.level("bees") * (this.veils ? IMKER.safe : 1); if (lv > 0 && doy >= 60 && doy < 200 && d - this.last > IMKER.pause && r.chance(IMKER.angry * lv)) this.angry(a);
  }
  private leave(d: number) { const s = this.s, b = this.house()!, L = s.tiles.meadow.filter((p) => { const q = Math.hypot(p.x - b.x, p.y - b.y); return q > 3 && q < 13 && !s.blocked[p.y * s.map.width + p.x]; }); if (!L.length) return; const p = this.r.pick(L); this.swarm = { x: p.x, y: p.y, day: d }; }
  // ------------------------------------------------------------ hardship
  private angry(a: Agent) { const s = this.s, r = this.r, n = this.veils ? 1 : r.int(2, 4), L = r.shuffle(s.living().filter((x) => s.age(x) >= 5 && !s.entw.isVisitor(x) && !x.inside?.startsWith("@"))).slice(0, n); this.last = s.dayAbs(); this.stings += L.length; for (const x of L) { s.setEmotion(x, "fear", 0.8); s.life.addJoy(x, -0.04); x.needs.energy = Math.min(x.needs.energy, 0.4); s.setRel(x, a, (x.rel[a.info.id] ?? 0) - 0.08); s.remember(x, T.stungMem); } s.addChron("event", s.chronist.say("imker_angry", T.angry.map((f) => f(L.map((x) => x.info.name), a.info.name))), [a.info.id, ...L.map((x) => x.info.id)], 0); if (!this.veils && !s.drama.hasMotion("imker_schleier")) s.drama.motion({ kind: "ext", ext: "imker_schleier", prio: 4 }); }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.imker_schleier = { text: () => T.motion(IMKER.cost), lean: (a) => a.info.temperament.anxiety * 0.6 + a.info.conscience * 0.2 + (a.info.id === this.who ? 0.4 : 0) + (s.treasury > 120 ? 0.05 : -0.4) - 0.1, apply: (_q, pass) => { if (!pass || s.treasury < IMKER.cost) return T.motionNo; s.treasury -= IMKER.cost; this.veils = true; return T.motionYes; } };
  }
  /** sim.decide, free time: at the hives, after a swarm, children at a safe distance */
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, b = this.house(), h = s.hour(), doy = s.dayAbs() % 360, w = this.swarm; if (!b || h < 8 || h >= 19 || doy < IMKER.from || doy > IMKER.to + 30 || s.age(a) < 5 || s.entw.isVisitor(a) || s.krank.of(a) || s.stormUntil > s.T) return false; const { outside } = s.taskHelpers(a), me = a.info.id === this.who;
    if (me && w && !w.got) { s.assign(a, outside(s.neighbourTiles(w, 1), "working", r.range(30, 50), T.catchWalk, r.pick(T.catch), { kind: "schwarm", noTalk: true, onDone: (x) => { if (this.swarm !== w || w.got) return; if (!r.chance(0.7)) return; w.got = true; this.hives++; this.caught++; s.life.addJoy(x, 0.05); s.story("schwarm", 18, "event", s.chronist.say("imker_caught", T.caught.map((f) => f(x.info.name, this.hives))), [x.info.id], 0); } })); return true; }
    if (!r.chance(me ? 0.55 : s.age(a) < 14 ? 0.03 : 0.006)) return false; const L = s.neighbourTiles({ x: b.x + 1, y: b.y + 1 }, 2).filter((p) => !(p.x >= b.x && p.x < b.x + b.w && p.y >= b.y && p.y < b.y + b.h)); s.assign(a, outside(L, me ? "working" : "idle", r.range(40, 80), T.walk, r.pick(me ? T.work : T.watch), { kind: me ? "imkerei" : "bienen", onDone: (x) => { s.life.addJoy(x, 0.01); x.needs.curiosity = Math.max(0, x.needs.curiosity - 0.15); } })); return true;
  }
  god(ev: "angry_swarm" | "honey_year") { const s = this.s, a = this.ag(this.who); if (ev === "angry_swarm") { if (this.house() && a) this.angry(a); else s.addChron("event", T.wasp, [], 0); return; } this.gold = s.dayAbs() + 360; s.economy.add("honig", 25, "imkerei"); for (const x of s.living()) s.life.addJoy(x, 0.03); if (this.house()) this.hives = Math.min(IMKER.most, this.hives + 2); s.addChron("festival", this.house() ? T.golden : T.wild, a ? [a.info.id] : [], 0); }
  notes(a: Agent): string[] { return a.info.id === this.who ? [T.note(this.hives)] : []; }
  view(): BeeView | undefined { if (!this.house()) return undefined; const s = this.s, a = this.ag(this.who), doy = s.dayAbs() % 360, h = s.hour(), w = this.swarm; return { ...(a ? { who: a.info.name } : {}), hives: this.hives, honey: Math.round(this.honey), candles: this.candles, ...(doy >= IMKER.from && doy < IMKER.to && h > 7 && h < 20 && s.stormUntil <= s.T ? { fly: true as const } : {}), ...(w && !w.got ? { swarm: { x: w.x, y: w.y } } : {}), ...(this.veils ? { veils: true as const } : {}), ...(this.stings ? { stings: this.stings } : {}) }; }
}
