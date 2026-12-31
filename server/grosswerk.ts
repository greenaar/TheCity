// [Great works] Buildings that take longer than anybody's patience (server/grosswerk.ts, class Grosswerk, sim.grosswerk).
//  • Three projects of the council are great works: the cathedral, the stone bridge and the town wall. Only one at a time.
//  • They have a master builder and take most of a year or longer: a day has only so much room on the scaffold (`room`). Three times
//    the next stage has to be paid; without the coins the work stands still. Rich and devout people help out.
//  • Finished, a great work is remembered with its master's mark. The cathedral draws pilgrims.
//  • Hardship, gate "scaffold" (reife.ts): scaffolds fall, stones crack, and it all costs more than was said. The council pays or saves on the lime.
import type { GreatWorkView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import { Rng, clamp } from "./rng.ts";
import { PROJECT } from "./wissensbaum.ts";
import { T } from "./text/grosswerk.ts";

/** shortest time in days */
export const GREAT: Record<string, number> = { dom: 450, steinbruecke: 180, stadtmauer: 270 };
export const GROSSWERK = { stages: 3, stage: 0.35, over: 0.35, overrun: 0.3, fall: 0.0045, cheap: 2, back: [0.04, 0.12] as const, kill: 0.08, pilgrims: 0.05 };
interface Work { id: string; master?: string; name: string; since: number; stage: number; owed?: number; cheap?: true; falls: number; extra: number }
export interface GrosswerkSave { v: 1; cur?: Work; done: { id: string; name: string; day: number; years: number }[]; pilgrims: number }

export class Grosswerk {
  cur?: Work; done: GrosswerkSave["done"] = []; pilgrims = 0; private today = { d: -1, n: 0 }; private booked = new Map<string, { d: number; n: number }>(); private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 337 + 5 + Math.floor(this.s.T)); }
  save(): GrosswerkSave { return { v: 1, cur: this.cur, done: this.done, pilgrims: this.pilgrims }; }
  load(d?: GrosswerkSave) { this.cur = d?.cur; this.done = d?.done ?? []; this.pilgrims = d?.pilgrims ?? 0; this.today = { d: -1, n: 0 }; this.booked.clear(); this.reseed(); }
  private ag(id?: string): Agent | undefined { const a = id ? this.s.agents.get(id) : undefined; return a?.alive ? a : undefined; }
  private proj() { return this.s.entw.projects.find((p) => GREAT[p.id] !== undefined); }
  /** entwicklung.ts: another great work is still going on */
  busy(id: string) { return GREAT[id] !== undefined && !!this.proj(); }
  /** entwicklung.ts: is there anything left to do on the scaffold today? */
  room(id: string) {
    if (GREAT[id] === undefined) return true; const p = this.proj(); if (!p || this.cur?.owed) return false; const s = this.s, d = s.dayAbs();
    let n = this.today.d === d ? this.today.n : 0; for (const [who, b] of this.booked) { if (b.d !== d || this.ag(who)?.task?.kind !== "entw_bau") this.booked.delete(who); else n += b.n; } return n < p.need / GREAT[id]!;
  }
  /** somebody sets out for the scaffold: the place is taken until they are done */
  book(id: string, who: string, n: number) { if (GREAT[id] !== undefined) this.booked.set(who, { d: this.s.dayAbs(), n }); }
  /** entwicklung.ts: what somebody has done there; returns what counts */
  did(id: string, n: number, who?: string) {
    if (GREAT[id] === undefined) return n; if (who) this.booked.delete(who); const d = this.s.dayAbs(), cap = (this.proj()?.need ?? 0) / GREAT[id]!; if (this.today.d !== d) this.today = { d, n: 0 };
    const x = Math.min(n * (0.95 + (this.ag(this.cur?.master)?.life?.skill ?? 0.3) * 0.2), Math.max(0, cap - this.today.n)); this.today.n += x; return x;
  }

  daily() {
    this.register(); const s = this.s, d = s.dayAbs(), p = this.proj(), w = this.cur;
    if (!p) { if (w) this.finish(w, d); this.after(); return; }
    if (!w || w.id !== p.id) { this.begin(p.id, d, Math.min(GROSSWERK.stages, Math.floor(p.done / p.need * (GROSSWERK.stages + 1)))); return; }
    if (!this.ag(w.master)) { const a = this.pick(); if (a) { const was = w.name; w.master = a.info.id; w.name = a.info.name; s.addChron("event", T.heir(a.info.name, was, T.work[p.id]!), [a.info.id], 0); } }
    const f = p.done / p.need; if (w.owed) this.collect(w, p.id); else if (w.stage < GROSSWERK.stages && f >= (w.stage + 1) / (GROSSWERK.stages + 1)) this.nextStage(w, p.id);
    const lv = s.reife.level("scaffold"); if (lv > 0 && !w.owed && f > 0.08 && this.r.chance(GROSSWERK.fall * lv * (w.cheap ? GROSSWERK.cheap : 1))) this.fall(w, false);
  }
  /** the best hand in stone and timber */
  private pick(): Agent | undefined { const s = this.s; return s.living().filter((a) => s.age(a) >= 24 && s.age(a) < 66 && !s.entw.isVisitor(a) && !["priest", "healer", "teacher", "innkeeper", "child", "elder", "monk"].includes(a.info.job)).sort((p, q) => this.fit(q) - this.fit(p))[0]; }
  private fit(a: Agent) { return (["carpenter", "brickmaker", "smith"].includes(a.info.job) ? 0.5 : 0) + (a.life?.skill ?? 0.3) + a.info.temperament.stubbornness * 0.3 + a.info.temperament.curiosity * 0.3; }
  private begin(id: string, d: number, stage: number) {
    const s = this.s, a = this.pick(); this.cur = { id, master: a?.info.id, name: a?.info.name ?? T.nobody, since: d, stage, falls: 0, extra: 0 };
    if (a) { s.drama.addRep(a, 0.1); s.remember(a, T.masterMem(T.work[id]!)); s.life.addJoy(a, 0.1); } s.addChron("event", T.begin(T.work[id]!, a?.info.name ?? T.nobody), a ? [a.info.id] : [], 0);
  }
  private nextStage(w: Work, id: string) {
    const s = this.s, lv = s.reife.level("scaffold"), base = Math.round(PROJECT.get(id)!.taler * GROSSWERK.stage); w.stage++; w.owed = base; s.addChron("event", T.stage[id]![w.stage - 1]!, w.master ? [w.master] : [], 0);
    if (lv > 0 && !w.cheap && this.r.chance(GROSSWERK.overrun + 0.3 * lv) && !s.drama.hasMotion("grosswerk_mehr")) { w.extra = Math.round(base * GROSSWERK.over * (1 + lv)); s.drama.motion({ kind: "ext", ext: "grosswerk_mehr", prio: 4 }); }
    this.collect(w, id);
  }
  /** the coins for the next stage: treasury first, then those who can and want to */
  private collect(w: Work, id: string) {
    const s = this.s, x = Math.min(w.owed!, Math.max(0, s.treasury - 60)); s.treasury -= x; w.owed! -= x;
    if (w.owed! > 0) {
      const L = s.living().filter((a) => a.coins > 150 && s.age(a) >= 18 && !s.entw.isVisitor(a) && (a.beliefs.Glaube ?? 0) + (a.beliefs.Teilen ?? 0) + a.info.conscience > 0.6), a = L.length && this.r.chance(0.15) ? this.r.pick(L) : undefined;
      if (a) { const g = Math.min(Math.ceil(w.owed!), Math.round(a.coins * 0.2)); a.coins -= g; w.owed! -= g; s.drama.addRep(a, 0.08); s.story("grosswerk_gabe", 12, "misc", T.gift(a.info.name, g, T.work[id]!), [a.info.id], 0); }
    }
    if (w.owed! < 1) w.owed = undefined; else s.story("grosswerk_ruht", 45, "event", T.halt(T.work[id]!, Math.round(w.owed!)), [], 0);
  }
  private fall(w: Work, god: boolean) {
    const s = this.s, r = this.r, p = this.proj()!, L = s.living().filter((a) => a.task?.kind === "entw_bau" && s.age(a) >= 16), C = L.length ? L : s.living().filter((a) => ["carpenter", "farmer", "woodcutter", "smith"].includes(a.info.job) && !a.inside?.startsWith("@") && !s.krank.of(a)), a = C.length ? r.pick(C) : undefined;
    w.falls++; p.done = Math.max(0, p.done - p.need * r.range(...GROSSWERK.back)); for (const x of s.living()) if (r.chance(0.4)) s.setEmotion(x, "fear", 0.6);
    s.addChron("event", T.fall(T.work[w.id]!, a?.info.name), a ? [a.info.id] : [], 0); if (!a) return;
    if (!god && s.reife.people() > 80 && a.info.id !== w.master && r.chance(GROSSWERK.kill * s.reife.level("scaffold"))) s.die(a, T.cause); else s.heiler.hurt(a, "break");
  }
  private finish(w: Work, d: number) {
    const s = this.s, a = this.ag(w.master); this.cur = undefined; if ((s.entw.built[w.id] ?? 0) <= 0) return;
    this.done.push({ id: w.id, name: w.name, day: d, years: Math.max(1, Math.round((d - w.since) / 360)) });
    if (a) { s.drama.addRep(a, 0.4); s.life.addJoy(a, 0.4); s.setEmotion(a, "joy", 1); s.remember(a, T.doneMem(T.work[w.id]!)); }
    for (const x of s.living()) if (s.age(x) > 4) { s.life.addJoy(x, 0.08); s.setEmotion(x, "joy", 0.7); }
    s.festivalUntil = Math.max(s.festivalUntil, s.T + 21 * 60); s.rivale.ours += 8; s.addChron("festival", T.done(T.work[w.id]!, w.name, d - w.since, w.falls), a ? [a.info.id] : [], 0);
  }
  /** a cathedral is known far and wide */
  private after() {
    const s = this.s; if ((s.entw.built.dom ?? 0) <= 0 || s.season() === "winter" || s.krank.quarantine || s.krieg.on() || !this.r.chance(GROSSWERK.pilgrims)) return;
    const n = this.r.int(4, 14), half = n * 1.5, inn = s.living().find((a) => a.info.job === "innkeeper"); this.pilgrims += n; s.treasury += inn ? half : half * 2; if (inn) inn.coins += half; s.story("pilger_dom", 60, "event", T.pilgrims(n), [], 0);
  }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.grosswerk_mehr = {
      text: () => T.motion(T.work[this.cur?.id ?? ""] ?? "", this.cur?.extra ?? 0), lean: (a) => (a.info.id === this.cur?.master ? 1 : 0) + a.info.conscience * 0.4 + a.info.temperament.anxiety * 0.3 - 0.25 + (s.treasury > (this.cur?.extra ?? 0) * 3 ? 0.2 : -0.35),
      apply: (_q, pass) => { const w = this.cur; if (!w) return ""; if (pass) { w.owed = (w.owed ?? 0) + w.extra; this.collect(w, w.id); return T.motionYes; } w.cheap = true; return T.motionNo; },
    };
  }
  god(ev: "scaffold_falls" | "masterstroke") {
    const s = this.s, w = this.cur, p = this.proj();
    if (ev === "scaffold_falls") {
      if (w && p) { this.fall(w, true); return; }
      const a = s.living().find((x) => ["carpenter", "woodcutter"].includes(x.info.job) && !x.inside?.startsWith("@")); if (a) s.heiler.hurt(a, "sprain"); s.addChron("event", T.ladder(a?.info.name), a ? [a.info.id] : [], 0); return;
    }
    if (w && p) { w.owed = undefined; w.cheap = undefined; p.done = Math.min(p.need, p.done + p.need * 0.2); w.stage = Math.min(GROSSWERK.stages, Math.floor(clamp(p.done / p.need) * (GROSSWERK.stages + 1))); } else s.treasury += 60;
    for (const a of s.living()) if (s.age(a) > 4 && this.r.chance(0.5)) { s.life.addJoy(a, 0.04); s.setEmotion(a, "joy", 0.6); } s.addChron("festival", w ? T.stroke(T.work[w.id]!, w.name) : T.strokeNone, w?.master ? [w.master] : [], 0);
  }
  notes(a: Agent): string[] { const w = this.cur; return [...(w?.master === a.info.id ? [T.note(T.work[w.id]!)] : []), ...this.done.filter((x) => x.name === a.info.name).map((x) => T.noteDone(T.work[x.id]!))]; }
  view(): GreatWorkView | undefined {
    const w = this.cur, p = this.proj(); if (!w && !this.done.length) return undefined;
    return { ...(w && p ? { now: { name: PROJECT.get(w.id)!.name, master: w.name, pct: Math.floor(p.done / p.need * 100), stage: w.stage, days: this.s.dayAbs() - w.since, falls: w.falls, ...(w.owed ? { owed: Math.round(w.owed) } : {}), ...(w.cheap ? { cheap: true as const } : {}) } } : {}), done: this.done.map((x) => ({ name: PROJECT.get(x.id)!.name, master: x.name, year: Math.floor(x.day / 360) + 1 })), pilgrims: this.pilgrims };
  }
}
