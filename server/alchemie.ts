// [Alchemy] The alchemist's kitchen (server/alchemie.ts, class Alchemie, sim.alchemie).
//  • Project `alchemie` (80 people, the potter's wheel): one person boils, grinds and tastes better not. At first there are inks and ointments; with the laws of the tree
//    come spirit for the healers (`destillieren`), powder for fireworks (`schwarzpulver`) and porcelain that all towns want (`porzellan`).
//  • Fireworks light up the evening of a feast and the last evening of the year.
//  • Hardship, gate "alchemy" (reife.ts): the kitchen blows up, or a stranger promises gold and leaves with the savings. The council may pay for a
//    vault and buckets of sand. God mode: `gold_swindler` and `grand_fireworks`.
import type { AlchemyView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/alchemie.ts";

export type Brew = "ink" | "spirit" | "powder" | "china";
export const ALCHEMIE = { work: { ink: 700, spirit: 900, powder: 1000, china: 1500 } as Record<Brew, number>, gain: { ink: 9, spirit: 7, powder: 4, china: 26 } as Record<Brew, number>, most: { ink: 99, spirit: 12, powder: 3, china: 12 } as Record<Brew, number>, seats: 2, own: 0.4, help: 0.015, boom: 0.006, swindle: 0.005, pause: 60, shut: 20, vault: 60, new_year: 359, from: 20, to: 22.8 };
export interface AlchemieSave { v: 1; who?: string; brew?: Brew; done: number; made: Partial<Record<Brew, number>>; powder: number; china: number; sold: number; show: number; shows: number; booms: number; swindles: number; shut: number; vault?: boolean; last: number; feast: number }

export class Alchemie {
  who?: string; brew?: Brew; done = 0; made: Partial<Record<Brew, number>> = {}; powder = 0; china = 0; /** cups sold to other towns */ sold = 0; /** fireworks on the evening of this day */ show = -1; shows = 0; booms = 0; swindles = 0; shut = 0; vault = false; private feast = -99; private last = -999; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 491 + 53 + Math.floor(this.s.T)); }
  save(): AlchemieSave { return { v: 1, who: this.who, brew: this.brew, done: this.done, made: this.made, powder: this.powder, china: this.china, sold: this.sold, show: this.show, shows: this.shows, booms: this.booms, swindles: this.swindles, shut: this.shut, vault: this.vault, last: this.last, feast: this.feast }; }
  load(d?: AlchemieSave) { this.who = d?.who; this.brew = d?.brew; this.done = d?.done ?? 0; this.made = d?.made ?? {}; this.powder = d?.powder ?? 0; this.china = d?.china ?? 0; this.sold = d?.sold ?? 0; this.show = d?.show ?? -1; this.shows = d?.shows ?? 0; this.booms = d?.booms ?? 0; this.swindles = d?.swindles ?? 0; this.shut = d?.shut ?? 0; this.vault = d?.vault ?? false; this.last = d?.last ?? -999; this.feast = d?.feast ?? -99; this.reseed(); }
  house() { return this.s.buildings.find((b) => b.kind === "alchemie" && b.construction === undefined); }
  runs() { return !!this.house() && this.shut <= this.s.dayAbs(); }
  private ag(id?: string): Agent | undefined { const a = id ? this.s.agents.get(id) : undefined; return a?.alive ? a : undefined; }
  /** fireworks in the sky right now */
  on() { const s = this.s, h = s.hour(); return this.show === s.dayAbs() && h >= ALCHEMIE.from && h < ALCHEMIE.to; }
  mods(): Partial<Record<Lever, number>>[] { return this.runs() ? [{ forschung: 1.02, handel: 1 + Math.min(12, this.china) * 0.003, laune: 0.001 }] : []; }
  private can(k: Brew) { const s = this.s; return k === "ink" || (s.entw.law(k === "spirit" ? "destillieren" : k === "powder" ? "schwarzpulver" : "porzellan") && (k === "china" ? this.china : k === "powder" ? this.powder : 0) < ALCHEMIE.most[k]); }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(); if (!this.house()) return; let a = this.ag(this.who); if (a && s.age(a) > 78) a = undefined;
    if (!a) { const L = s.living().filter((x) => s.age(x) >= 18 && s.age(x) < 66 && !s.entw.isVisitor(x) && !x.inside?.startsWith("@") && !["priest", "monk", "innkeeper"].includes(x.info.job)); if (!L.length) return; a = r.weighted(L, (x) => 0.04 + x.info.temperament.curiosity ** 2 * (1.2 - x.info.temperament.anxiety) + (["healer", "potter", "glassmaker", "scholar"].includes(x.info.job) ? 0.35 : 0)); const was = this.who; this.who = a.info.id; s.life.addJoy(a, 0.08); s.addChron("event", (was ? T.heir : T.first)(a.info.name), [a.info.id], 0); }
    if (this.shut && d >= this.shut) { this.shut = 0; s.addChron("event", T.again(a.info.name), [a.info.id], 0); } if (!this.runs()) return;
    if (!this.brew) { const K = (["ink", "spirit", "powder", "china"] as Brew[]).filter((k) => this.can(k)); this.brew = r.weighted(K, (k) => ({ ink: 1, spirit: 2, powder: this.powder ? 1 : 4, china: 4 })[k]); this.done = 0; } if (this.done >= ALCHEMIE.work[this.brew]) this.finish(a, this.brew);
    if (this.china > 0 && s.nachbarn.towns.length && !s.krank.quarantine && r.chance(0.1)) { const n = Math.min(this.china, r.int(1, 4)), t = r.pick(s.nachbarn.towns); this.china -= n; this.sold += n; s.treasury += n * 6; a.coins += n * 2; s.story("alchemie_porzellan", 45, "event", r.pick(T.china)(t.name, n), [a.info.id], 0); }
    // a feast today, or the last evening of the year
    if (this.powder > 0 && this.show < d && d - this.feast > 12 && (d % 360 === ALCHEMIE.new_year || (s.festivalUntil > s.T && s.festivalUntil - s.T > 240)) && s.stormUntil <= s.T) { this.powder--; this.fireworks(d); }
    const lv = s.reife.level("alchemy"); if (lv > 0 && d - this.last > ALCHEMIE.pause) { if (r.chance(ALCHEMIE.boom * lv * (this.vault ? 0.25 : 1))) this.boom(a); else if (s.drama.strangersAllowed() && !s.krank.quarantine && r.chance(ALCHEMIE.swindle * lv)) this.swindle(); }
  }
  private finish(a: Agent, k: Brew) { const s = this.s, r = this.r, one = !this.made[k]; this.made[k] = (this.made[k] ?? 0) + 1; this.brew = undefined; this.done = 0; a.coins += 3; if (k === "powder") this.powder += 1; else if (k === "china") this.china += 4; else { s.treasury += ALCHEMIE.gain[k]; if (k === "spirit") s.heiler.herbs += 3; } if (one) { s.life.addJoy(a, 0.1); s.drama.addRep(a, 0.06); s.addChron("event", T.made[k](a.info.name), [a.info.id], 0); } else s.story(`alchemie_${k}`, 60, "misc", r.pick(T.more[k]), [a.info.id], 0); }
  private fireworks(d: number) { const s = this.s; this.show = d; this.feast = d; this.shows++; for (const a of s.living()) if (s.age(a) >= 4 && !a.inside?.startsWith("@")) { s.life.addJoy(a, s.age(a) < 14 ? 0.05 : 0.025); a.needs.curiosity = Math.max(0, a.needs.curiosity - 0.2); } const a = this.ag(this.who); s.addChron("festival", d % 360 === ALCHEMIE.new_year ? T.newYear : this.r.pick(T.show), a ? [a.info.id] : [], 0); }
  // ------------------------------------------------------------ hardship
  private boom(a: Agent) { const s = this.s; this.last = s.dayAbs(); this.booms++; this.brew = undefined; this.done = 0; this.powder = 0; this.china = Math.max(0, this.china - 4); this.shut = this.last + ALCHEMIE.shut; const hit = s.heiler.hurt(a, "cut"); for (const x of s.friendsOf(a, 4)) s.setEmotion(x, "fear", 0.7); s.treasury = Math.max(0, s.treasury - 15); s.addChron("event", this.r.pick(T.boom)(a.info.name, hit), [a.info.id], 0); this.ask(); }
  private swindle(): boolean { const s = this.s, r = this.r, L = s.living().filter((a) => s.age(a) >= 20 && a.coins >= 10 && !s.entw.isVisitor(a) && !a.inside?.startsWith("@")); if (!L.length) return false; this.last = s.dayAbs(); this.swindles++; const V: Agent[] = []; for (let i = 0; i < 3 && L.length; i++) { const a = r.weighted(L, (x) => 0.1 + (1 - x.info.temperament.curiosity * 0.4) * 0.5 + Math.min(1, x.coins / 100)); L.splice(L.indexOf(a), 1); V.push(a); } let n = 0; for (const a of V) { const q = Math.round(Math.min(40, a.coins * 0.45)); a.coins -= q; n += q; s.setEmotion(a, "shame", 0.8); s.life.addJoy(a, -0.07); a.ideas.goldkoch ??= { conf: 0.4, tests: 0, successes: 0, heard: 2, since: s.T, seen: 0 }; } s.addChron("conflict", r.pick(T.swindle)(V.map((a) => a.info.name).join(", "), n), V.map((a) => a.info.id), 0); return true; }
  private ask() { const s = this.s; if (!this.vault && !s.drama.hasMotion("alchemie_gewoelbe")) s.drama.motion({ kind: "ext", ext: "alchemie_gewoelbe", prio: 4 }); }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.alchemie_gewoelbe = { text: () => T.motion(ALCHEMIE.vault), lean: (a) => a.info.temperament.anxiety * 0.5 + (a.info.id === this.who ? 0.6 : 0) + (s.treasury > 280 ? 0.1 : -0.3) - 0.05, apply: (_q, pass) => { if (!pass || s.treasury < ALCHEMIE.vault) return T.motionNo; s.treasury -= ALCHEMIE.vault; this.vault = true; this.shut = 0; return T.motionYes; } };
  }
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, b = this.house(), h = s.hour(), me = this.who === a.info.id;
    if (this.on() && s.age(a) >= 5 && !s.krank.of(a) && !s.entw.isVisitor(a) && s.stormUntil <= s.T && r.chance(0.6)) { s.assign(a, s.taskHelpers(a).outside(s.neighbourTiles(s.tiles.plaza[0]!, 5), "idle", r.range(25, 50), T.showWalk, r.pick(T.showDo), { kind: "feuerwerk", onDone: (x) => { s.life.addJoy(x, 0.01); } })); return true; }
    if (!b || !this.runs() || !this.brew || h < 8 || h >= 21 || s.age(a) < 15 || s.age(a) > 78 || s.entw.isVisitor(a) || s.krank.of(a) || s.heiler.hurts[a.info.id] || !r.chance(me ? ALCHEMIE.own : ALCHEMIE.help * a.info.temperament.curiosity) || s.living().filter((x) => x.task?.kind === "alchemie").length >= ALCHEMIE.seats) return false; const dur = r.range(60, 120), k = this.brew;
    s.assign(a, s.taskHelpers(a).inside(b, "working", dur, T.walk, r.pick(T.do[k]), { kind: "alchemie", onDone: (x) => { if (this.brew === k) this.done += dur * (me ? 1.2 : 0.8); x.needs.curiosity = Math.max(0, x.needs.curiosity - 0.3); s.know.observe(x, 0.6); } })); return true;
  }
  god(ev: "gold_swindler" | "grand_fireworks") { const s = this.s; if (ev === "gold_swindler") { if (!this.swindle()) s.addChron("event", T.poor, [], 0); return; } this.shut = 0; const now = s.hour(), d = s.dayAbs() + (now >= ALCHEMIE.to - 0.5 ? 1 : 0); if (this.house()) this.powder = Math.min(ALCHEMIE.most.powder, this.powder + 1); this.fireworks(d); }
  notes(a: Agent): string[] { return this.who === a.info.id ? [T.note(Object.values(this.made).reduce((n, x) => n + (x ?? 0), 0))] : []; }
  view(): AlchemyView | undefined { const live = this.on(); if (!this.house()) return live ? { made: 0, shows: this.shows, on: true } : undefined; const d = this.s.dayAbs(), a = this.ag(this.who); return { ...(a ? { who: a.info.name } : {}), made: Object.values(this.made).reduce((n, x) => n + (x ?? 0), 0), shows: this.shows, ...(this.brew ? { brew: this.brew, pct: Math.round(clamp(this.done / ALCHEMIE.work[this.brew]) * 100) } : {}), ...(this.powder ? { powder: this.powder } : {}), ...(this.china ? { china: this.china } : {}), ...(this.sold ? { sold: this.sold } : {}), ...(live ? { on: true as const } : {}), ...(this.shut > d ? { shut: this.shut - d } : {}), ...(this.vault ? { vault: true as const } : {}), ...(this.booms ? { booms: this.booms } : {}) }; }
}
