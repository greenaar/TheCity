// [Electric light] A dynamo in the engine house (server/strom.ts, class Strom, sim.strom).
//  • Project `dynamo` (160 people, engine house and gas works): somebody learns to be an electrician. First arc lamps on the square, then one house after the
//    other: theatre, hotel, station, town hall. It only burns while the engine runs.
//  • Gas and electricity fight for every street; the village takes sides. On a winter evening there is a festival of lights.
//  • Hardship, gate "power" (reife.ts): a blackout for a few days. The council may pay for fuses and a second line. God mode: `blackout` and
//    `festival_of_lights`.
import type { PowerView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { Rng } from "./rng.ts";
import { T } from "./text/strom.ts";

export const STROM = { lamps: 8, day: 3, house: 14, street: [14, 26] as const, streets: 12, out: 0.01, pause: 45, back: [2, 5] as const, cost: 110, safe: 0.25, fest: [296, 306] as const };
const HOUSES = ["theater", "hotel", "bahnhof", "rathaus", "kaffeehaus", "spital"] as const;
type House = (typeof HOUSES)[number];
export interface StromSave { v: 1; who?: string; since: number; lamps: number; houses: House[]; gas: number; el: number; next: number; dark: number; fuses?: boolean; outs: number; last: number; fest: number; party: number }

export class Strom {
  who?: string; /** arc lamps on the square */ lamps = 0; houses: House[] = []; /** streets won by gas and by electricity */ gas = 0; el = 0; /** no current until this day */ dark = 0; fuses = false; outs = 0; /** festival of lights on this day */ party = -1; private fest = -1; private since = 0; private next = 0; private last = -999; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 631 + 151 + Math.floor(this.s.T)); }
  save(): StromSave { return { v: 1, who: this.who, since: this.since, lamps: this.lamps, houses: this.houses, gas: this.gas, el: this.el, next: this.next, dark: this.dark, fuses: this.fuses, outs: this.outs, last: this.last, fest: this.fest, party: this.party }; }
  load(d?: StromSave) { this.who = d?.who; this.since = d?.since ?? 0; this.lamps = d?.lamps ?? 0; this.houses = d?.houses ?? []; this.gas = d?.gas ?? 0; this.el = d?.el ?? 0; this.next = d?.next ?? 0; this.dark = d?.dark ?? 0; this.fuses = d?.fuses ?? false; this.outs = d?.outs ?? 0; this.last = d?.last ?? -999; this.fest = d?.fest ?? -1; this.party = d?.party ?? -1; this.reseed(); }
  private ag(id?: string): Agent | undefined { const a = id ? this.s.agents.get(id) : undefined; return a?.alive ? a : undefined; }
  built() { return (this.s.entw.built.dynamo ?? 0) > 0 && !!this.s.maschine.house(); }
  runs() { return this.built() && !!this.who && this.dark <= this.s.dayAbs() && this.s.maschine.runs(); }
  mods(): Partial<Record<Lever, number>>[] { if (!this.runs()) return []; const k = this.lamps / STROM.lamps, n = this.houses.length / HOUSES.length; return [{ nacht: 1 - 0.05 * k - 0.03 * n, laune: 0.003 * k, fleiss: 1 + 0.015 * n }]; }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(), doy = d % 360, yr = Math.floor(d / 360); if (!this.built()) return; let a = this.ag(this.who); if (a && s.age(a) > 68) a = undefined;
    if (!a) { const L = s.living().filter((x) => s.age(x) >= 17 && s.age(x) < 55 && !s.entw.isVisitor(x) && !x.inside?.startsWith("@") && !["priest", "monk", "innkeeper", "healer", "teacher", "miner"].includes(x.info.job) && ![s.maschine.who, s.eisenbahn.who, s.gaslicht.who, s.erfinder.who].includes(x.info.id)); if (!L.length) return; a = r.weighted(L, (x) => 0.05 + x.info.temperament.curiosity * 0.5 + (["smith", "glassmaker", "scholar"].includes(x.info.job) ? 0.4 : 0)); const was = this.who; this.who = a.info.id; if (!was) { this.since = d; this.next = d + 10; } s.life.addJoy(a, 0.1); s.addChron("event", (was ? T.heir : T.first)(a.info.name), [a.info.id], 0); }
    if (this.dark && d >= this.dark) { this.dark = 0; s.entw.forget(); s.addChron("event", s.chronist.say("strom_back", T.mended.map((f) => f(a!.info.name))), [a.info.id], 0); } if (!this.runs()) return;
    if (this.lamps < STROM.lamps && (d - this.since) % STROM.day === 0) { this.lamps++; s.entw.forget(); if (this.lamps === 1) s.addChron("discovery", T.glow(a.info.name), [a.info.id], 0); if (this.lamps === STROM.lamps) s.addChron("festival", T.square, [a.info.id], 0); }
    else if (this.lamps >= STROM.lamps && (d - this.since) % STROM.house === 0) { const h = HOUSES.find((k) => !this.houses.includes(k) && s.buildings.some((b) => b.kind === k && b.construction === undefined)); if (h) { this.houses.push(h); s.entw.forget(); s.addChron("event", s.chronist.say("strom_house", T.house.map((f) => f(T.at[h]))), [a.info.id], 0); } }
    if (this.lamps >= STROM.lamps && d >= this.next && this.gas + this.el < STROM.streets && s.gaslicht.house()) this.street(a, d);
    if (this.fest !== yr && doy >= STROM.fest[0] && doy <= STROM.fest[1] && this.lamps >= STROM.lamps && s.stormUntil <= s.T && !s.krank.quarantine) { this.fest = yr; this.celebrate(); }
    const lv = s.reife.level("power") * (this.fuses ? STROM.safe : 1); if (lv > 0 && d - this.last > STROM.pause && r.chance(STROM.out * lv)) this.blackout();
  }
  /** gas or electricity? the two of them argue, the neighbours decide */
  private street(a: Agent, d: number) { const s = this.s, r = this.r, g = this.ag(s.gaslicht.who), n = this.gas + this.el, name = T.streets[n % T.streets.length]!, win = r.chance(0.35 + this.el * 0.03 + (this.outs ? -0.1 : 0.1)); this.next = d + r.int(...STROM.street); if (win) this.el++; else this.gas++; if (g && g !== a) { s.setRel(a, g, (a.rel[g.info.id] ?? 0) - 0.06); s.setRel(g, a, (g.rel[a.info.id] ?? 0) - 0.06); } s.life.addJoy(a, win ? 0.04 : -0.02); s.story("strom_strasse", 10, "event", s.chronist.say(win ? "strom_win" : "strom_lose", (win ? T.win : T.lose).map((f) => f(name, a.info.name, g?.info.name ?? T.gasman)).map((x) => x[0]!.toUpperCase() + x.slice(1))), g ? [a.info.id, g.info.id] : [a.info.id], 0); }
  private celebrate() { const s = this.s; this.party = s.dayAbs(); s.festivalUntil = Math.max(s.festivalUntil, s.dayAbs() * 1440 + 22 * 60); for (const x of s.living()) s.life.addJoy(x, 0.035); s.addChron("festival", s.chronist.say("strom_fest", T.fest.map((f) => f())), [], 0); }
  // ------------------------------------------------------------ hardship
  private blackout() { const s = this.s, r = this.r, d = s.dayAbs(), a = this.ag(this.who); this.last = d; this.outs++; this.dark = d + (this.fuses ? 1 : r.int(...STROM.back)); s.entw.forget(); for (const x of s.living()) if (r.chance(0.3)) s.setEmotion(x, "fear", 0.4 + x.info.temperament.anxiety * 0.3); if (a) { s.drama.addRep(a, -0.05); s.setEmotion(a, "shame", 0.6); } const g = this.ag(s.gaslicht.who); if (g) s.life.addJoy(g, 0.04); s.addChron("event", s.chronist.say("strom_out", T.out.map((f) => f(a?.info.name ?? "?", g?.info.name ?? T.gasman))), a ? [a.info.id] : [], 0); if (!this.fuses && !s.drama.hasMotion("strom_sicherung")) s.drama.motion({ kind: "ext", ext: "strom_sicherung", prio: 4 }); }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.strom_sicherung = { text: () => T.motion(STROM.cost), lean: (a) => a.info.temperament.anxiety * 0.4 + a.info.temperament.curiosity * 0.3 + (a.info.id === this.who ? 0.6 : 0) - (a.info.id === s.gaslicht.who ? 0.8 : 0) + (s.treasury > 350 ? 0.05 : -0.4) - 0.15, apply: (_q, pass) => { if (!pass || s.treasury < STROM.cost) return T.motionNo; s.treasury -= STROM.cost; this.fuses = true; return T.motionYes; } };
  }
  /** sim.decide, free time: at the switchboard, under the lamps */
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, h = s.hour(), b = s.maschine.house(); if (!this.built() || !b || s.entw.isVisitor(a) || s.age(a) < 5 || s.krank.of(a)) return false; const { inside, outside } = s.taskHelpers(a), me = a.info.id === this.who;
    if (me && h >= 8 && h < 19 && r.chance(0.45)) { s.assign(a, inside(b, "working", r.range(50, 90), T.walk, r.pick(this.dark ? T.fix : T.work), { kind: "strom", onDone: () => { if (this.dark && r.chance(0.15)) this.dark = Math.max(s.dayAbs() + 1, this.dark - 1); } })); return true; }
    if (!this.runs() || !this.lamps || h < 18.5 || h > 21 || s.stormUntil > s.T || !r.chance(this.party === s.dayAbs() ? 0.5 : 0.04)) return false; const c = s.tiles.plaza[Math.floor(s.tiles.plaza.length / 2)]!; s.assign(a, outside(s.neighbourTiles(c, 3), "idle", r.range(20, 50), T.lampWalk, r.pick(T.lamp), { kind: "bogenlampe", onDone: (x) => { s.life.addJoy(x, 0.01); x.needs.curiosity = Math.max(0, x.needs.curiosity - 0.2); } })); return true;
  }
  god(ev: "blackout" | "festival_of_lights") { const s = this.s; if (ev === "blackout") { if (this.built() && this.who) this.blackout(); else s.addChron("event", T.noCandle, [], 0); return; } s.treasury += 40; if (this.built() && this.who) { this.dark = 0; this.lamps = STROM.lamps; s.entw.forget(); this.celebrate(); } else { for (const x of s.living()) s.life.addJoy(x, 0.03); s.addChron("festival", T.glowworms, [], 0); } }
  notes(a: Agent): string[] { return a.info.id === this.who ? [T.note] : []; }
  view(): PowerView | undefined { if (!this.built()) return undefined; const a = this.ag(this.who), d = this.s.dayAbs(); return { ...(a ? { who: a.info.name } : {}), lamps: this.lamps, of: STROM.lamps, ...(this.runs() ? { on: true as const } : {}), houses: this.houses.map((h) => T.at[h]), streets: [this.gas, this.el], ...(this.dark > d ? { dark: this.dark - d } : {}), ...(this.party === d ? { fest: true as const } : {}), ...(this.fuses ? { fuses: true as const } : {}), ...(this.outs ? { outs: this.outs } : {}) }; }
}
