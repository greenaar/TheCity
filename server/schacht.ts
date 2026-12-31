// [Deep mine] Under the ore pit it goes on downwards (server/schacht.ts, class Schacht, sim.schacht).
//  • The council has the pit driven deeper once timbering is understood (law "grubenbau"): more ore, more miners, a deeper shaft every week.
//  • Down there are veins: iron that lasts, copper for the kettles, now and then silver. Water comes in too; the deeper, the more. By hand it can
//    only just be kept in check, the pump engine (law "saugpumpe") keeps the shaft dry.
//  • Miners have customs of their own: their greeting, their saint, a lamp for everybody who is still below.
//  • Hardship, gate "shaft" (reife.ts): cave-ins that bury people, and water that breaks in. The village digs; the more help, the sooner they are out.
import type { DeepMineView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/schacht.ts";

export const SCHACHT = {
  /** ore per hour of work: how much more with the shaft, with the pump engine on top; more miners */
  ore: 1.5, orePump: 1.3, men: 1, /** metres per day of work, deepest */ dig: 0.22, deep: 90,
  /** water 0..1 per day and 100 m, how much hands and the engine take out per day; too much from here on */ seep: 0.07, bail: 0.022, pump: 0.12, wet: 0.7,
  vein: 0.012, days: [25, 60] as const, silver: 6, copper: 3, cavein: 0.005, inrush: 0.004, feast: 334, last: 6,
};
type Kind = "iron" | "copper" | "silver";
interface Trapped { ids: string[]; since: number; dug: number; need: number }
export interface SchachtSave { v: 1; depth: number; water: number; vein?: { kind: Kind; until: number }; found: number; silver: number; trapped?: Trapped; last: number; hurt: number; first?: number }

export class Schacht {
  depth = 0; water = 0; vein?: { kind: Kind; until: number }; found = 0; silver = 0; trapped?: Trapped; hurt = 0;
  private last = -999; private first?: number; private r = new Rng(1); private dug = new Set<string>();
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 293 + 7 + Math.floor(this.s.T)); }
  save(): SchachtSave { return { v: 1, depth: Math.round(this.depth * 100) / 100, water: Math.round(this.water * 1000) / 1000, vein: this.vein, found: this.found, silver: Math.round(this.silver), trapped: this.trapped, last: this.last, hurt: this.hurt, first: this.first }; }
  load(d?: SchachtSave) { this.depth = d?.depth ?? 0; this.water = d?.water ?? 0; this.vein = d?.vein; this.found = d?.found ?? 0; this.silver = d?.silver ?? 0; this.trapped = d?.trapped; this.last = d?.last ?? -999; this.hurt = d?.hurt ?? 0; this.first = d?.first; this.reseed(); }
  open() { return this.s.smithy.pitOpen && (this.s.entw.built.tiefschacht ?? 0) > 0; }
  pump() { return this.open() && (this.s.entw.built.pumpwerk ?? 0) > 0; }
  mine() { return this.s.buildings.find((b) => b.kind === "mine"); }
  miners() { return this.s.living().filter((a) => a.info.job === "miner"); }
  /** smithy.ts: factor on the ore, additional miners */
  ore() { return !this.open() ? 1 : (this.water > SCHACHT.wet || this.trapped ? 0.35 : SCHACHT.ore * (this.pump() ? SCHACHT.orePump : 1) * (this.vein?.kind === "iron" ? 1.4 : 1)); }
  men() { return this.open() && this.s.reife.people() >= 60 ? SCHACHT.men : 0; }
  /** smithy.ts: what a miner does there */
  doing(): string[] | undefined { return !this.open() ? undefined : this.water > SCHACHT.wet ? T.bailDo : T.deepDo; }
  /** a building gets a taller frame with the shaft and the engine house (mine.ausbau) */
  private stage() { const b = this.mine(), n = this.pump() ? 3 : this.open() ? 2 : undefined; if (b && b.ausbau !== n && n) { b.ausbau = n; this.s.outbox.push({ type: "building", building: b }); } }

  daily() {
    const s = this.s, r = this.r, d = s.dayAbs(), M = this.miners(); this.dug.clear(); if (!this.open()) return; this.stage(); this.first ??= d; if (this.trapped) { this.rescue(d); return; }
    if (M.length && !s.isSunday() && this.water <= SCHACHT.wet) { const was = this.depth; this.depth = Math.min(SCHACHT.deep, this.depth + SCHACHT.dig * M.length); for (const m of [20, 40, 60, 80]) if (was < m && this.depth >= m) s.addChron("event", T.deep(m), M.slice(0, 1).map((a) => a.info.id), 0); }
    const wet = this.water; this.water = clamp(this.water + SCHACHT.seep * this.depth / 100 * (s.jahr.drought ? 0.4 : 1) - (this.pump() ? SCHACHT.pump : SCHACHT.bail * Math.min(3, M.length) / 2 * (this.water > SCHACHT.wet ? 1.7 : 1))); if (wet <= SCHACHT.wet && this.water > SCHACHT.wet) s.story("grube_wasser", 40, "event", T.wet, M.map((a) => a.info.id), 0); else if (wet > SCHACHT.wet && this.water <= SCHACHT.wet) s.story("grube_trocken", 40, "event", T.dry, M.map((a) => a.info.id), 0);
    if (this.vein) { if (d >= this.vein.until) { s.story("grube_ader", 5, "misc", T.veinEnd(T.vein[this.vein.kind]), [], 0); this.vein = undefined; } else if (M.length && !s.isSunday() && this.water <= SCHACHT.wet) this.yield(M); }
    else if (M.length && this.water <= SCHACHT.wet && r.chance(SCHACHT.vein * (0.5 + this.depth / 60))) this.strike(this.depth > 25 && r.chance(0.3) ? "silver" : r.chance(0.45) ? "copper" : "iron", M);
    if (d % 360 === SCHACHT.feast && M.length) this.feast(M); else if (r.chance(0.006) && M.length) s.story("bergmannsbrauch", 30, "misc", r.pick(T.customs)(r.pick(M).info.name), [], 0);
    const lv = s.reife.level("shaft"); if (lv > 0 && M.length && !s.isSunday() && d - this.last > 60) { if (r.chance(SCHACHT.cavein * lv * (0.5 + this.depth / 60))) this.collapse(); else if (this.depth > 15 && r.chance(SCHACHT.inrush * lv * (this.pump() ? 0.35 : 1))) this.inrush(); }
  }
  private strike(kind: Kind, M: Agent[]) { const s = this.s, a = M.length ? this.r.pick(M) : undefined; this.vein = { kind, until: s.dayAbs() + this.r.int(...SCHACHT.days) }; this.found++; for (const m of M) { s.setEmotion(m, "joy", 0.9); s.life.addJoy(m, 0.1); } s.addChron("event", T.strike[kind](a?.info.name ?? T.somebody, Math.max(5, Math.round(this.depth))), a ? [a.info.id] : [], 0); }
  private yield(M: Agent[]) { const s = this.s, k = this.vein!.kind; if (k === "iron") return; const c = (k === "silver" ? SCHACHT.silver : SCHACHT.copper) * Math.min(3, M.length); if (k === "silver") this.silver += c; for (const m of M) m.coins += c * 0.25 / M.length; s.treasury += c * 0.75; s.kredit.profit("mine", c); }
  private feast(M: Agent[]) { const s = this.s; for (const m of M) { s.life.addJoy(m, 0.15); for (const o of M) if (o !== m) s.setRel(m, o, (m.rel[o.info.id] ?? 0) + 0.1); } s.addChron("festival", T.feast(M.length), M.map((a) => a.info.id), 0); }
  /** the roof comes down: the miners on shift are cut off */
  private collapse() {
    const s = this.s, r = this.r, d = s.dayAbs(), M = this.miners().filter((a) => !a.inside?.startsWith("@") && !s.krank.of(a) && !s.recht.cells[a.info.id]), at = this.mine(); this.last = d; if (!M.length || !at) { s.addChron("event", T.empty, [], 0); return; }
    const L = r.shuffle(M).slice(0, Math.min(M.length, 1 + (r.chance(0.5) ? 1 : 0))); this.trapped = { ids: L.map((a) => a.info.id), since: d, dug: 0, need: r.int(26, 46) };
    for (const a of L) { if (a.convId !== undefined) s.endConv(a.convId); a.task = undefined; a.path = []; a.inside = at.id; a.x = at.door.x + 0.5; a.y = at.door.y + 0.5; s.setEmotion(a, "fear", 1); } for (const a of s.living()) if (!L.includes(a) && s.age(a) > 6) s.setEmotion(a, "fear", L.some((x) => a.spouse === x.info.id || s.related(a, x)) ? 1 : 0.6); s.addChron("event", T.collapse(L.map((a) => a.info.name)), L.map((a) => a.info.id), 0);
  }
  private inrush() { const s = this.s; this.last = s.dayAbs(); this.water = 1; for (const m of this.miners()) { s.setEmotion(m, "fear", 0.9); m.needs.energy = Math.min(m.needs.energy, 0.4); } s.addChron("event", T.inrush(this.pump()), this.miners().map((a) => a.info.id), 0); }
  /** cut off below: nobody can call them (sim.assign) */
  held(id: string) { return !!this.trapped?.ids.includes(id); }
  /** every morning: are they through? Without enough help it can be too late for somebody */
  private rescue(d: number) {
    const s = this.s, t = this.trapped!, L = t.ids.map((id) => s.agents.get(id)).filter((a): a is Agent => !!a?.alive), days = d - t.since; t.dug += 3; if (!L.length) { this.trapped = undefined; return; }
    if (t.dug >= t.need || days >= SCHACHT.last) {
      const late = days >= 4 && s.reife.people() > 45 && this.r.chance(0.3) ? L.at(-1)! : undefined, out = L.filter((a) => a !== late); this.trapped = undefined; for (const a of L) { a.inside = undefined; a.task = undefined; const p = this.mine()?.door; if (p) { a.x = p.x + 0.5; a.y = p.y + 0.5; } }
      for (const a of out) { this.hurt++; a.needs.hunger = 0.6; a.needs.energy = 0.35; s.life.addJoy(a, 0.15); s.remember(a, T.savedMem(days)); for (const o of s.living()) if (o.spouse === a.info.id || s.related(o, a)) s.setEmotion(o, "joy", 1); } if (out.length) s.addChron("event", T.saved(out.map((a) => a.info.name), Math.max(1, days)), out.map((a) => a.info.id), 0); if (late) s.die(late, T.buried);
      return;
    }
    s.story("grube_graben", 1, "event", T.digging(Math.round(clamp(t.dug / t.need) * 100)), [], 0);
  }
  /** sim.decide: whoever is trapped waits; everybody else who can comes and digs */
  preDecide(a: Agent): boolean {
    const t = this.trapped, s = this.s, b = this.mine(); if (!t || !b) return false; const h = s.hour();
    if (this.held(a.info.id)) { a.needs.hunger = Math.min(a.needs.hunger, 0.75); s.assign(a, { kind: "verschuettet", activity: h >= 22 || h < 6 ? "sleeping" : "idle", duration: 120, intentWalk: "", intentDo: this.r.pick(T.waitDo), dest: b.door, enter: b.id, noTalk: true }); return true; }
    if (h < 6 || h >= 21 || s.age(a) < 16 || s.age(a) > 62 || a.inside?.startsWith("@") || a.needs.energy < 0.25 || a.needs.hunger > 0.6 || s.krank.of(a) || s.entw.isVisitor(a) || this.dug.has(a.info.id)) return false;
    const near = t.ids.some((id) => a.spouse === id || (a.rel[id] ?? 0) > 0.3); if (!near && !this.r.chance(a.info.job === "miner" || a.info.job === "smith" ? 0.9 : 0.12 + a.info.conscience * 0.3)) { this.dug.add(a.info.id); return false; } this.dug.add(a.info.id);
    s.assign(a, { kind: "graben", activity: "working", duration: 150, intentWalk: T.digWalk, intentDo: T.digDo, dest: this.r.pick(s.neighbourTiles(b.door, 1)) ?? b.door, carryDo: "tools", onDone: (x) => { if (this.trapped) { this.trapped.dug += 1; s.drama.addRep(x, 0.01); x.needs.energy = clamp(x.needs.energy - 0.1); } } }); return true;
  }
  notes(a: Agent): string[] { return this.held(a.info.id) ? [T.heldNote] : a.info.job === "miner" && this.open() ? [T.note(Math.round(this.depth))] : []; }
  god(ev: "cave_in" | "rich_vein") { const s = this.s; if (ev === "cave_in") { if (this.trapped) return; if (this.open() || (s.smithy.pitOpen && this.miners().length)) this.collapse(); else s.addChron("event", T.sink, [], 0); return; } if (this.trapped) { this.trapped.dug = this.trapped.need; this.trapped.since = Math.max(this.trapped.since, s.dayAbs() - 1); this.rescue(s.dayAbs()); } if (this.open()) { this.water = Math.min(this.water, 0.2); this.strike("silver", this.miners()); } else { s.treasury += 60; s.addChron("event", T.nugget, [], 0); } }
  view(): DeepMineView | undefined { if (!this.open()) return undefined; const d = this.s.dayAbs(); return { depth: Math.round(this.depth), water: Math.round(this.water * 100), pump: this.pump(), miners: this.miners().length, silver: Math.round(this.silver), ...(this.vein ? { vein: this.vein.kind, days: this.vein.until - d } : {}), ...(this.trapped ? { trapped: this.trapped.ids.length, dug: Math.round(clamp(this.trapped.dug / this.trapped.need) * 100) } : {}) }; }
}
