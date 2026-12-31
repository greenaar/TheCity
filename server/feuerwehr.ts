// [Fire crew] Volunteers against fire (server/feuerwehr.ts, class Feuerwehr, sim.feuerwehr).
//  • From 50 people on somebody gathers volunteers. Every other Sunday they practise with buckets, and each drill makes them better. When a house
//    burns, they run, form a chain from the well and may save it (drama.ts asks `fights()`).
//  • Project `spritzenhaus` (60 people): a small station with ladders, a hose tower and a bell; the crew is faster and practises indoors in winter.
//  • Hardship, gate "crew" (reife.ts): the crew oversleeps, or the well is empty. The council may put water butts beside every house. God mode:
//    `crew_asleep` and `crew_heroes`.
import type { Building } from "../shared/protocol.ts";
import type { CrewView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/feuerwehr.ts";

export const WEHR = { people: 50, day: 90, min: 4, per: 14, most: 14, drill: 14, learn: 0.07, rust: 0.004, base: 0.18, skill: 0.42, house: 0.15, butts: 0.12, burn: 90, sleepy: 0.35, dry: 0.2, pause: 45, cost: 70, sure: 120 };
export interface FeuerwehrSave { v: 1; crew: string[]; chief?: string; skill: number; drills: number; last: number; saved: number; failed: number; slept: number; butts?: boolean; sure: number; fire?: { b: string; until: number; ok: boolean }; hint: number }

export class Feuerwehr {
  crew: string[] = []; chief?: string; /** 0..1 */ skill = 0; drills = 0; saved = 0; failed = 0; slept = 0; butts = false; /** god mode: they cannot fail until this day */ private sure = 0; /** a house on fire right now */ fire?: { b: string; until: number; ok: boolean }; private last = -999; private hint = -999; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 521 + 71 + Math.floor(this.s.T)); }
  save(): FeuerwehrSave { return { v: 1, crew: this.crew, chief: this.chief, skill: this.skill, drills: this.drills, last: this.last, saved: this.saved, failed: this.failed, slept: this.slept, butts: this.butts, sure: this.sure, fire: this.fire, hint: this.hint }; }
  load(d?: FeuerwehrSave) { this.crew = d?.crew ?? []; this.chief = d?.chief; this.skill = d?.skill ?? 0; this.drills = d?.drills ?? 0; this.last = d?.last ?? -999; this.saved = d?.saved ?? 0; this.failed = d?.failed ?? 0; this.slept = d?.slept ?? 0; this.butts = d?.butts ?? false; this.sure = d?.sure ?? 0; this.fire = d?.fire; this.hint = d?.hint ?? -999; this.reseed(); }
  house() { return this.s.buildings.find((b) => b.kind === "spritzenhaus" && b.construction === undefined); }
  private ag(id?: string): Agent | undefined { const a = id ? this.s.agents.get(id) : undefined; return a?.alive ? a : undefined; }
  private men() { return this.crew.map((id) => this.ag(id)).filter((a): a is Agent => !!a); }
  private well() { const s = this.s; return s.buildings.find((b) => b.kind === "well"); }
  /** every other Sunday from three to five */
  drill() { const s = this.s; return this.crew.length > 0 && s.isSunday() && Math.floor(s.dayAbs() / 7) % 2 === 0; }
  burning() { return this.fire && this.fire.until > this.s.T ? this.fire : undefined; }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(); if (this.fire && this.fire.until <= s.T) this.fire = undefined; if (!this.crew.length && (s.reife.people() < WEHR.people || d < WEHR.day)) return;
    const fit = (a: Agent) => s.age(a) >= 17 && s.age(a) < 58 && !s.entw.isVisitor(a) && !["priest", "monk", "healer"].includes(a.info.job); this.crew = this.men().filter((a) => s.age(a) < 62).map((a) => a.info.id); const want = Math.min(WEHR.most, Math.max(WEHR.min, Math.floor(s.reife.people() / WEHR.per))), first = !this.crew.length;
    if (first ? r.chance(0.12) : this.crew.length < want && r.chance(0.15)) { const L = s.living().filter((a) => fit(a) && !this.crew.includes(a.info.id)); for (let i = first ? WEHR.min : 1; i > 0 && L.length; i--) { const a = r.weighted(L, (x) => 0.05 + x.info.conscience * 0.6 + (1 - x.info.temperament.anxiety) * 0.4 + (["smith", "carpenter", "miller"].includes(x.info.job) ? 0.3 : 0)); L.splice(L.indexOf(a), 1); this.crew.push(a.info.id); } }
    let c = this.ag(this.chief); if (!c || !this.crew.includes(c.info.id)) { const L = this.men(); if (!L.length) return; c = [...L].sort((a, b) => s.drama.repOf(b) - s.drama.repOf(a))[0]!; const was = this.chief; this.chief = c.info.id; s.life.addJoy(c, 0.05); s.addChron("event", (was ? T.heir : T.first)(c.info.name, this.crew.length), [c.info.id], 0); }
    this.skill = clamp(this.skill - WEHR.rust); if (this.drill()) { this.drills++; if (this.drills % 5 === 1) s.story("wehr_uebung", 60, "misc", r.pick(T.drill)(c.info.name), [c.info.id], 0); }
  }
  /** drama.ts, a house is on fire: does the crew put it out in time? (undefined = there is no crew) */
  fights(b: Building): boolean | undefined {
    const s = this.s, r = this.r, d = s.dayAbs(), M = this.men().filter((a) => !a.inside?.startsWith("@") && !s.krank.of(a) && !s.heiler.hurts[a.info.id]); if (M.length < 2) return undefined; const lv = s.reife.level("crew"), h = s.hour(), night = h >= 21 || h < 6, c = this.ag(this.chief) ?? M[0]!, sure = this.sure > d;
    const bad = !sure && lv > 0 && d - this.last > WEHR.pause ? (night && r.chance(WEHR.sleepy * lv) ? "slept" : (s.jahr.drought || s.jahr.frost) && !this.butts && r.chance(WEHR.dry * lv * 2) ? "dry" : undefined) : undefined; if (bad) { this.last = d; this.oops(bad, b, c); this.fire = { b: b.id, until: s.T + WEHR.burn, ok: false }; return false; }
    const ok = sure || r.chance(clamp((WEHR.base + this.skill * WEHR.skill + (this.house() ? WEHR.house : 0) + (this.butts ? WEHR.butts : 0)) * Math.min(1, M.length / 6 + 0.35), 0, 0.85)); this.fire = { b: b.id, until: s.T + WEHR.burn, ok };
    const near = s.neighbourTiles(b.door, 3); for (const a of M) { s.setEmotion(a, "fear", 0.4); if (near.length && !a.task?.kind.startsWith("krank")) s.assign(a, s.taskHelpers(a).outside(near, "working", r.range(60, 90), T.runWalk(b.name), r.pick(T.runDo), { kind: "loeschen", noTalk: true })); }
    if (ok) { this.saved++; for (const a of M) { s.drama.addRep(a, 0.04); s.life.addJoy(a, 0.05); } for (const id of b.residents ?? []) { const x = this.ag(id); if (x) { s.setRel(x, c, (x.rel[c.info.id] ?? 0) + 0.15); s.remember(x, T.savedMem(c.info.name)); } } s.addChron("event", r.pick(T.saved)(b.name, c.info.name, M.length), [c.info.id, ...M.filter((a) => a !== c).slice(0, 3).map((a) => a.info.id)], 0); } else { this.failed++; s.story("wehr_zu_spaet", 5, "event", r.pick(T.late)(b.name, c.info.name), [c.info.id], 0); }
    this.skill = clamp(this.skill + 0.05); return ok;
  }
  // ------------------------------------------------------------ hardship
  private oops(k: "slept" | "dry", b: Building | undefined, c: Agent) { const s = this.s; if (k === "slept") this.slept++; this.failed++; s.drama.addRep(c, -0.08); s.setEmotion(c, "shame", 0.8); s.addChron("event", this.r.pick(T[k])(c.info.name, b?.name), [c.info.id], 0); if (!this.butts && !s.drama.hasMotion("wehr_fass")) s.drama.motion({ kind: "ext", ext: "wehr_fass", prio: 5 }); }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.wehr_fass = { text: () => T.motion(WEHR.cost), lean: (a) => a.info.temperament.anxiety * 0.5 + (this.crew.includes(a.info.id) ? 0.5 : 0.05) + (s.treasury > 200 ? 0.1 : -0.25), apply: (_q, pass) => { if (!pass || s.treasury < WEHR.cost) return T.motionNo; s.treasury -= WEHR.cost; this.butts = true; return T.motionYes; } };
  }
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, h = s.hour(), g = s.age(a); if (!this.drill() || h < 14.5 || h >= 17 || g < 5 || s.entw.isVisitor(a) || s.stormUntil > s.T || s.krank.of(a)) return false; const me = this.crew.includes(a.info.id); if (!r.chance(me ? 0.6 : g < 14 ? 0.12 : 0.02)) return false;
    const w = s.season() === "winter" && me ? this.house() : undefined, p = this.house() ?? this.well(); if (!p) return false; const end = { kind: "wehr", onDone: (x: Agent) => { x.needs.social = Math.max(0, x.needs.social - 0.25); if (me) this.skill = clamp(this.skill + WEHR.learn / 6 * (this.house() ? 1.3 : 1)); else s.life.addJoy(x, 0.01); } }; if (w) { s.assign(a, s.taskHelpers(a).inside(w, "working", r.range(40, 80), T.walk, r.pick(T.dry_), end)); return true; }
    s.assign(a, s.taskHelpers(a).outside(s.neighbourTiles(p.door, 3), me ? "working" : "idle", r.range(40, 80), me ? T.walk : T.lookWalk, r.pick(me ? T.do : T.look), end)); return true;
  }
  god(ev: "crew_asleep" | "crew_heroes") {
    const s = this.s, r = this.r, c = this.ag(this.chief), L = s.living().filter((a) => s.age(a) >= 18 && !s.entw.isVisitor(a)); if (!L.length) return; if (ev === "crew_asleep") { if (c) { this.skill = clamp(this.skill - 0.25); this.oops("slept", undefined, c); } else s.addChron("event", T.pan(r.pick(L).info.name), [], 0); return; }
    if (!this.crew.length) { const P = r.shuffle([...L]).slice(0, WEHR.min); this.crew = P.map((a) => a.info.id); this.chief = P[0]!.info.id; } this.skill = clamp(this.skill + 0.4); this.sure = s.dayAbs() + WEHR.sure; for (const a of this.men()) { s.drama.addRep(a, 0.08); s.life.addJoy(a, 0.12); } s.addChron("festival", T.heroes(this.ag(this.chief)!.info.name), this.crew.slice(0, 4), 0);
  }
  notes(a: Agent): string[] { return a.info.id === this.chief ? [T.noteChief(this.saved)] : this.crew.includes(a.info.id) ? [T.note] : []; }
  view(): CrewView | undefined { if (!this.crew.length) return undefined; const s = this.s, f = this.burning(), b = f && s.bById.get(f.b), w = this.well(), h = s.hour(); return { n: this.crew.length, skill: Math.round(this.skill * 100), saved: this.saved, failed: this.failed, ...(this.ag(this.chief) ? { chief: this.ag(this.chief)!.info.name } : {}), ...(this.drill() ? { drill: true as const } : {}), ...(this.drill() && h >= 14.5 && h < 17.5 ? { now: true as const } : {}), ...(b ? { fire: { b: b.id, x: b.x + b.w / 2, y: b.y + b.h / 2, ok: f!.ok, ...(w ? { wx: w.x + 0.5, wy: w.y + 0.5 } : {}) } } : {}), ...(this.butts ? { butts: true as const } : {}), ...(this.slept ? { slept: this.slept } : {}), ...(this.sure > s.dayAbs() ? { sure: this.sure - s.dayAbs() } : {}) }; }
}
