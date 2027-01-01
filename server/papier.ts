// [Paper mill] Rags become paper (server/papier.ts, class Papiermuehle, sim.papiermuehle).
//  • Project `papiermuehle` (100 people, the law on paper): rags and a little wood become sheets with the village's own watermark. School, letters, printing
//    house and newspaper use them, the towns order the rest. Children collect the rags from door to door.
//  • Hardship, gate "rags" (reife.ts): rag thieves raid the washing lines. The council may buy rags from outside instead. God mode: `rag_thieves` and
//    `fine_paper`.
import type { PaperView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { alive, choose } from "./amt.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/papier.ts";

export const PAPIER = { rags: 0.022, most: 60, day: 3, sheets: 7, wood: 0.1, store: 400, use: 0.09, order: [18, 32] as const, size: 90, price: 0.45, thieves: 0.014, pause: 80, took: [5, 12] as const, cost: 60, safe: 0.12 };
export interface PapierSave { v: 1; who?: string; mark?: string; skill: number; rags: number; sheets: number; made: number; sold: number; earned: number; next: number; raids: number; gone: number; bought: boolean; last: number }

export class Papiermuehle {
  who?: string; /** the watermark */ mark?: string; skill = 0.3; rags = 0; sheets = 0; made = 0; sold = 0; earned = 0; private next = 0; raids = 0; /** shirts that are still missing */ gone = 0; bought = false; private last = -999; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 587 + 101 + Math.floor(this.s.T)); }
  save(): PapierSave { return { v: 1, who: this.who, mark: this.mark, skill: this.skill, rags: this.rags, sheets: this.sheets, made: this.made, sold: this.sold, earned: this.earned, next: this.next, raids: this.raids, gone: this.gone, bought: this.bought, last: this.last }; }
  load(d?: PapierSave) { this.who = d?.who; this.mark = d?.mark; this.skill = d?.skill ?? 0.3; this.rags = d?.rags ?? 0; this.sheets = d?.sheets ?? 0; this.made = d?.made ?? 0; this.sold = d?.sold ?? 0; this.earned = d?.earned ?? 0; this.next = d?.next ?? 0; this.raids = d?.raids ?? 0; this.gone = d?.gone ?? 0; this.bought = d?.bought ?? false; this.last = d?.last ?? -999; this.reseed(); }
  house() { return this.s.buildings.find((b) => b.kind === "papiermuehle" && b.construction === undefined); }
  mods(): Partial<Record<Lever, number>>[] { return this.house() && this.sheets > 10 ? [{ lehre: 1.04, forschung: 1.03 }] : []; }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(); if (!this.house()) return; let a = alive(s, this.who); if (a && s.age(a) > 72) a = undefined;
    if (!a) { a = choose(s, r, (x) => x.info.temperament.curiosity * 0.4, ["miller", "weaver", "scholar"], [18, 62]); if (!a) return; const was = this.who; this.who = a.info.id; this.mark ??= r.pick(T.marks); this.next ||= d + r.int(...PAPIER.order); s.life.addJoy(a, 0.1); s.addChron("event", was ? T.heir(a.info.name) : T.first(a.info.name, this.mark), [a.info.id], 0); }
    this.rags = Math.min(PAPIER.most, this.rags + s.living().length * PAPIER.rags * (this.bought ? 1.8 : 1)); const k = this.sheets < PAPIER.store ? Math.min(PAPIER.day, this.rags) : 0; if (k > 0) { const n = k * PAPIER.sheets * (0.7 + this.skill * 0.6) * (s.economy.take("holz", PAPIER.wood) ? 1 : 0.7); this.rags -= k; this.sheets += n; this.made += n; this.skill = clamp(this.skill + 0.004 * (1 - this.skill)); a.coins += 0.5; }
    this.sheets = Math.max(0, this.sheets - s.living().length * PAPIER.use * (s.buildings.some((b) => b.kind === "druckerei" && b.construction === undefined) ? 1.4 : 1)); if (d % 90 === 12 && this.sheets > 30) s.story("papier_schule", 100, "misc", r.pick(T.used)(this.mark!), [], 0);
    const t = s.nachbarn.towns; if (t.length && d >= this.next) { this.next = d + r.int(...PAPIER.order); if (this.sheets >= PAPIER.size * 1.3) { const sum = Math.round(PAPIER.size * PAPIER.price * (0.8 + this.skill * 0.5)); this.sheets -= PAPIER.size; this.sold += PAPIER.size; this.earned += sum; s.treasury += Math.round(sum * 0.6); a.coins += sum * 0.4; s.story("papier_verkauf", 35, "event", s.chronist.say("papier_verkauf", T.sold.map((f) => f(r.pick(t).name, PAPIER.size, sum, this.mark!))), [a.info.id], 0); } }
    const lv = s.reife.level("rags") * (this.bought ? PAPIER.safe : 1); if (lv > 0 && d - this.last > PAPIER.pause && s.season() !== "winter" && r.chance(PAPIER.thieves * lv)) this.raid(); else if (this.gone && d - this.last > 12) { s.story("papier_zurueck", 30, "misc", r.pick(T.returned)(this.gone), [], 0); this.gone = 0; }
  }
  // ------------------------------------------------------------ hardship
  private raid(): boolean {
    const s = this.s, r = this.r, L = s.living().filter((x) => s.age(x) >= 9 && s.age(x) < 30 && x.info.conscience < 0.6 && !s.entw.isVisitor(x) && x.info.id !== this.who), V = s.living().filter((x) => s.age(x) >= 25 && !s.entw.isVisitor(x)); if (!V.length) return false; const v = r.pick(V), by = L.length ? r.pick(L) : undefined; this.last = s.dayAbs(); this.raids++; this.gone = r.int(...PAPIER.took); this.rags = Math.min(PAPIER.most, this.rags + this.gone); s.life.addJoy(v, -0.06); s.setEmotion(v, "anger", 0.7);
    if (by && by !== v) { s.drama.addRep(by, -0.05); s.setEmotion(by, "shame", 0.4); s.setRel(v, by, (v.rel[by.info.id] ?? 0) - 0.15); } s.addChron("conflict", s.chronist.say("papier_diebe", T.raid.map((f) => f(this.gone, v.info.name, by && by !== v ? by.info.name : T.goat))), [v.info.id, ...(by && by !== v ? [by.info.id] : [])], 0); if (!this.bought && this.house() && !s.drama.hasMotion("papier_lumpen")) s.drama.motion({ kind: "ext", ext: "papier_lumpen", prio: 3 }); return true;
  }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.papier_lumpen = { text: () => T.motion(PAPIER.cost), lean: (a) => a.info.conscience * 0.5 + a.info.temperament.anxiety * 0.2 + (a.info.id === this.who ? 0.5 : 0) + (s.treasury > 180 ? 0.1 : -0.4), apply: (_q, pass) => { if (!pass || s.treasury < PAPIER.cost) return T.motionNo; s.treasury -= PAPIER.cost; this.bought = true; return T.motionYes; } };
  }
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, b = this.house(), h = s.hour(); if (!b || h < 8 || h >= 19 || s.entw.isVisitor(a) || s.krank.of(a)) return false; const { inside, outside } = s.taskHelpers(a);
    if (a.info.id === this.who) { if (h >= 17 || s.isSunday() || !r.chance(0.75)) return false; s.assign(a, inside(b, "working", r.range(90, 160), T.workWalk, r.pick(T.work), { kind: "papiermachen" })); return true; }
    const n = s.age(a); if (n < 7 || n > 15 || h < 13 || this.rags > PAPIER.most * 0.8 || s.stormUntil > s.T || !r.chance(0.06)) return false; const H = s.buildings.filter((q) => q.kind === "house" && q.construction === undefined && Math.hypot(q.x - a.x, q.y - a.y) < 30); if (!H.length) return false;
    s.assign(a, outside(s.neighbourTiles(r.pick(H).door, 1), "working", r.range(15, 30), T.ragWalk, r.pick(T.rag), { kind: "lumpen", onDone: (x) => { this.rags = Math.min(PAPIER.most, this.rags + 1); x.coins += 0.3; s.life.addJoy(x, 0.01); } })); return true;
  }
  god(ev: "rag_thieves" | "fine_paper") { const s = this.s, a = alive(s, this.who); if (ev === "rag_thieves") { this.raid(); return; } this.gone = 0; if (this.house()) { this.skill = clamp(this.skill + 0.15); this.sheets = Math.min(PAPIER.store, this.sheets + 80); } s.treasury += 50; for (const x of s.living()) s.life.addJoy(x, 0.015); if (a) s.drama.addRep(a, 0.06); s.addChron("festival", this.house() && this.mark ? T.fine(this.mark) : T.fineOld, a ? [a.info.id] : [], 0); }
  notes(a: Agent): string[] { return a.info.id === this.who && this.mark && this.house() ? [T.note(this.mark)] : []; }
  view(): PaperView | undefined { if (!this.house()) return undefined; const a = alive(this.s, this.who), h = this.s.hour(); return { ...(a ? { who: a.info.name } : {}), mark: this.mark ?? "", sheets: Math.floor(this.sheets), rags: Math.floor(this.rags), made: Math.round(this.made), sold: this.sold, ...(a && h >= 8 && h < 18 && !this.s.isSunday() && this.rags >= 1 ? { on: true as const } : {}), ...(this.gone ? { gone: this.gone } : {}), ...(this.bought ? { bought: true as const } : {}), ...(this.raids ? { raids: this.raids } : {}) }; }
}
