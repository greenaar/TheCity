// [Allotments] Small gardens outside the village (server/lauben.ts, class Lauben, sim.lauben).
//  • Project `kleingarten` (35 people): eight plots, each with somebody who loves it. They sow in spring, water and weed in the evening, and talk over the fence.
//  • Everybody secretly grows a pumpkin. On one day in autumn the biggest is weighed on the square; the vegetables go into the stores.
//  • Hardship, gate "plot" (reife.ts): at night somebody helps themselves in the beds, sometimes on two legs. The council may pay for a fence and a dog. God mode:
//    `night_raid` and `giant_pumpkin`.
import type { PlotView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { alive } from "./amt.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/lauben.ts";

export const LAUBEN = { plots: 8, from: 20, fair: 250, end: 262, grow: 0.42, food: 5, raid: 0.02, pause: 35, cost: 70, safe: 0.15, work: [17, 20.5] as const };
interface Plot { id: string; care: number; kg: number; wins: number }
export interface LaubenSave { v: 1; plots: Plot[]; best?: { who: string; kg: number }; record: number; year: number; raids: number; fence?: boolean; last: number }

export class Lauben {
  plots: Plot[] = []; best?: LaubenSave["best"]; record = 0; /** the year whose pumpkins have been weighed */ private year = -1; raids = 0; fence = false; private last = -999; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 673 + 193 + Math.floor(this.s.T)); }
  save(): LaubenSave { return { v: 1, plots: this.plots, best: this.best, record: this.record, year: this.year, raids: this.raids, fence: this.fence, last: this.last }; }
  load(d?: LaubenSave) { this.plots = d?.plots ?? []; this.best = d?.best; this.record = d?.record ?? 0; this.year = d?.year ?? -1; this.raids = d?.raids ?? 0; this.fence = d?.fence ?? false; this.last = d?.last ?? -999; this.reseed(); }
  house() { return this.s.buildings.find((b) => b.kind === "kleingarten" && b.construction === undefined); }
  mods(): Partial<Record<Lever, number>>[] { return this.house() && this.plots.length ? [{ laune: 0.003, gesund: 0.99 }] : []; }
  private doy() { return this.s.dayAbs() % 360; }
  private season() { const d = this.doy(); return d >= LAUBEN.from && d < LAUBEN.end; }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(), y = this.doy(); if (!this.house()) return; this.plots = this.plots.filter((p) => { const a = alive(s, p.id); return a && s.age(a) < 82; });
    if (this.plots.length < LAUBEN.plots && r.chance(0.35)) { const L = s.living().filter((a) => s.age(a) >= 20 && s.age(a) < 75 && !s.entw.isVisitor(a) && !a.inside?.startsWith("@") && !this.plots.some((p) => p.id === a.info.id || alive(s, p.id)?.info.homeId === a.info.homeId)); if (L.length) { const a = r.weighted(L, (x) => 0.2 + x.info.temperament.stubbornness * 0.4 + (s.age(x) > 50 ? 0.5 : 0) + (x.info.job === "farmer" ? -0.15 : 0.2)); this.plots.push({ id: a.info.id, care: 0.4, kg: 0, wins: 0 }); s.life.addJoy(a, 0.06); s.story("laube", 25, "misc", s.chronist.say("plot", T.gets.map((f) => f(a.info.name))), [a.info.id], 0); } }
    if (!this.season()) return; if (y === LAUBEN.from) for (const p of this.plots) p.kg = 0.1;
    if (y < LAUBEN.fair) for (const p of this.plots) { p.care = clamp(p.care - 0.045, 0.05, 1); p.kg += LAUBEN.grow * p.care * (0.4 + Math.min(1, (y - LAUBEN.from) / 120)) * r.range(0.4, 1.6); } if (y % 10 === 4 && y > 70) s.economy.add("gemuese", Math.round(this.plots.reduce((n, p) => n + p.care, 0) * LAUBEN.food), "lauben");
    const lv = s.reife.level("plot") * (this.fence ? LAUBEN.safe : 1); if (lv > 0 && y > 110 && y < LAUBEN.fair && d - this.last > LAUBEN.pause && r.chance(LAUBEN.raid * lv)) this.raid();
    if (y >= LAUBEN.fair && this.year !== s.year() && !s.krank.quarantine) { this.year = s.year(); this.weigh(); }
  }
  /** the day of the scales */
  private weigh() {
    const s = this.s, L = [...this.plots].filter((p) => p.kg > 2).sort((a, b) => b.kg - a.kg); if (L.length < 2) return; const w = L[0]!, a = alive(s, w.id)!, b = alive(s, L[1]!.id)!, kg = Math.round(w.kg), rec = kg > this.record && this.record > 0; w.wins++; this.record = Math.max(this.record, kg); this.best = { who: a.info.name, kg }; s.life.addJoy(a, 0.15); s.drama.addRep(a, 0.05); if (b.info.temperament.stubbornness > 0.55) s.setRel(b, a, (b.rel[a.info.id] ?? 0) - 0.08); for (const x of s.living()) s.life.addJoy(x, 0.01);
    s.addChron("festival", s.chronist.say(rec ? "pumpkin_record" : "pumpkin", (rec ? T.record : T.wins).map((f) => f(a.info.name, b.info.name, kg))), [a.info.id, b.info.id], 0); s.economy.add("gemuese", Math.round(L.reduce((n, p) => n + p.kg, 0) * 0.5), "lauben");
  }
  // ------------------------------------------------------------ hardship
  private raid() { const s = this.s, r = this.r, L = this.plots.filter((p) => p.kg > 1), p = L.length ? r.weighted(L, (x) => x.kg) : this.plots[0], a = alive(s, p?.id); if (!p || !a) return; this.last = s.dayAbs(); this.raids++; p.kg *= 0.35; for (const q of this.plots) if (q !== p) q.kg *= 0.9; s.setEmotion(a, "anger", 0.8); s.life.addJoy(a, -0.07); s.addChron("event", s.chronist.say("garden_raid", T.raid.map((f) => f(a.info.name))), [a.info.id], 0); if (!this.fence && !s.drama.hasMotion("garten_zaun")) s.drama.motion({ kind: "ext", ext: "garten_zaun", prio: 3 }); }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.garten_zaun = { text: () => T.motion(LAUBEN.cost), lean: (a) => (this.plots.some((p) => p.id === a.info.id) ? 0.7 : 0) + a.info.temperament.anxiety * 0.3 + a.info.conscience * 0.2 + (s.treasury > 220 ? 0.05 : -0.4) - 0.1, apply: (_q, pass) => { if (!pass || s.treasury < LAUBEN.cost) return T.motionNo; s.treasury -= LAUBEN.cost; this.fence = true; return T.motionYes; } };
  }
  freeTime(a: Agent): boolean {
    const p = this.plots.find((x) => x.id === a.info.id), s = this.s, b = p && this.house(), h = s.hour(); if (!p || !b || !this.season() || h < LAUBEN.work[0] - 1.5 || h > LAUBEN.work[1] - 0.8 || s.krank.of(a) || s.stormUntil > s.T || !this.r.chance(0.55)) return false;
    s.assign(a, s.taskHelpers(a).outside(s.neighbourTiles(b.door, 2), "working", this.r.range(50, 110), T.walk, this.r.pick(T.work), { kind: "laube", carryWalk: "tools", onDone: (x) => { p.care = clamp(p.care + 0.16); s.life.addJoy(x, 0.012); x.needs.social = Math.max(0, x.needs.social - 0.2); } })); return true;
  }
  god(ev: "night_raid" | "giant_pumpkin") { const s = this.s; if (ev === "night_raid") { if (this.house() && this.plots.length) this.raid(); else s.addChron("event", T.hare, [], 0); return; } for (const a of s.living()) s.life.addJoy(a, 0.02); if (!this.house() || !this.plots.length) { s.addChron("festival", T.wild, [], 0); return; } const p = this.r.pick(this.plots), a = alive(s, p.id); if (!a) return; p.kg = Math.max(p.kg, this.record) + 40; s.life.addJoy(a, 0.1); s.addChron("festival", T.giant(a.info.name, Math.round(p.kg)), [a.info.id], 0); }
  notes(a: Agent): string[] { const p = this.plots.find((x) => x.id === a.info.id); return p ? [T.note(p.wins)] : []; }
  view(): PlotView | undefined { if (!this.house()) return undefined; const y = this.doy(), on = this.season(); return { n: this.plots.length, of: LAUBEN.plots, ...(on && y > 60 && this.plots.length ? { big: Math.round(Math.max(...this.plots.map((p) => p.kg))), size: this.plots.map((p) => Math.round(clamp(p.kg / 110) * 100)) } : {}), ...(on && y < LAUBEN.fair ? { days: LAUBEN.fair - y } : {}), ...(y >= LAUBEN.fair && y < LAUBEN.end && this.best ? { fair: true as const } : {}), ...(this.best ? { best: this.best } : {}), ...(this.fence ? { fence: true as const } : {}), ...(this.raids ? { raids: this.raids } : {}) }; }
}
