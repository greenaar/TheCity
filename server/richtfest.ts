// [Raising] Barn raising (server/richtfest.ts, class Richtfest, sim.richtfest).
//  • From day 40 and 35 people on: when a new house is ready for its frame, the family sets a day and asks the neighbours. Whoever comes lifts beams for
//    a day, and the house grows by weeks. In the evening there is food at a long table in front of it.
//  • People remember who came and who stayed at home: the family likes the helpers more, and expects those to be there whom it once helped itself.
//  • Hardship, gate "raising" (reife.ts): the frame collapses. The council may pay a master who checks every joint first. God mode: `frame_falls`
//    and `helping_hands`.
import type { RaisingView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import { Rng } from "./rng.ts";
import { T } from "./text/richtfest.ts";

export const RICHTFEST = { day: 40, people: 35, from: 0.18, to: 0.6, ahead: 2, start: 9, end: 17, supper: 21, rest: 10, most: 16, per: 0.022, cap: 0.34, fall: 0.11, pause: 60, master: 40, checked: 0.25 };
interface Day { site: string; family: string[]; name: string; day: number; help: string[]; fed?: boolean; bad?: boolean }
export interface RichtfestSave { v: 1; plan?: Day; next: number; done: number; fell: number; last: number; master?: boolean; count: Record<string, number>; gift?: boolean }

export class Richtfest {
  plan?: Day; done = 0; fell = 0; master = false; /** how often somebody helped */ count: Record<string, number> = {}; /** god mode: everybody comes to the next one */ private gift = false; private next = 0; private last = -999; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 509 + 67 + Math.floor(this.s.T)); }
  save(): RichtfestSave { return { v: 1, plan: this.plan, next: this.next, done: this.done, fell: this.fell, last: this.last, master: this.master, count: this.count, gift: this.gift }; }
  load(d?: RichtfestSave) { this.plan = d?.plan; this.next = d?.next ?? 0; this.done = d?.done ?? 0; this.fell = d?.fell ?? 0; this.last = d?.last ?? -999; this.master = d?.master ?? false; this.count = d?.count ?? {}; this.gift = d?.gift ?? false; this.reseed(); }
  private ag(id?: string): Agent | undefined { const a = id ? this.s.agents.get(id) : undefined; return a?.alive ? a : undefined; }
  private site(id?: string) { return this.s.wohnen.sites.find((x) => x.id === id); }
  /** the family that builds, as far as it is still there */
  private kin(p: Day) { return p.family.map((id) => this.ag(id)).filter((a): a is Agent => !!a); }
  /** today, while beams are lifted (work) or eaten at the long table (supper) */
  on(): "work" | "supper" | undefined { const s = this.s, p = this.plan, h = s.hour(); if (!p || p.day !== s.dayAbs() || !s.bById.get(p.site)) return undefined; return p.bad ? undefined : h >= RICHTFEST.start && h < RICHTFEST.end ? "work" : h >= RICHTFEST.end && h < RICHTFEST.supper && p.help.length ? "supper" : undefined; }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(), p = this.plan; if (p && d > p.day) this.after(p); if (this.plan && !this.site(this.plan.site)) this.plan = undefined;
    if (this.plan || d < RICHTFEST.day || d < this.next || s.reife.people() < RICHTFEST.people || s.krank.quarantine || s.season() === "winter" || s.jahr.frost) return;
    const L = s.wohnen.sites.filter((x) => x.art === "neubau" && x.progress >= RICHTFEST.from && x.progress < RICHTFEST.to && x.family.some((id) => this.ag(id))); if (!L.length) return; const x = r.pick(L), F = x.family.map((id) => this.ag(id)).filter((a): a is Agent => !!a);
    this.plan = { site: x.id, family: F.map((a) => a.info.id), name: x.name, day: d + RICHTFEST.ahead, help: [] }; s.story("richtfest_plan", 20, "event", r.pick(T.plan)(F[0]!.info.name), [F[0]!.info.id], 0);
  }
  private after(p: Day) {
    const s = this.s, r = this.r, d = s.dayAbs(), F = this.kin(p); this.plan = undefined; this.next = d + RICHTFEST.rest; this.gift = false; if (p.bad || !p.help.length || !F.length) return; this.done++;
    const H = p.help.map((id) => this.ag(id)).filter((a): a is Agent => !!a); for (const a of H) { this.count[a.info.id] = (this.count[a.info.id] ?? 0) + 1; s.drama.addRep(a, 0.02); }
    s.addChron("festival", r.pick(T.done)(F[0]!.info.name, H.length), [F[0]!.info.id, ...H.slice(0, 3).map((a) => a.info.id)], 0);
    // those who owed them a day and were not seen
    const away = s.living().filter((a) => s.age(a) >= 16 && s.age(a) < 65 && !p.help.includes(a.info.id) && !p.family.includes(a.info.id) && !a.inside?.startsWith("@") && !s.krank.of(a) && !s.heiler.hurts[a.info.id] && F.some((f) => (f.rel[a.info.id] ?? 0) > 0.35)); if (away.length && r.chance(0.6)) { const a = r.pick(away), f = F.find((q) => (q.rel[a.info.id] ?? 0) > 0.35)!; s.setRel(f, a, (f.rel[a.info.id] ?? 0) - 0.12); s.setEmotion(f, "sadness", 0.4); s.story(`richtfest_fehlt:${a.info.id}`, 60, "conflict", r.pick(T.missing)(a.info.name, f.info.name), [a.info.id, f.info.id], 0); }
    for (const id of Object.keys(this.count)) if (!this.ag(id)) delete this.count[id];
  }
  /** sim.decide, before work: lend a hand, sit at the long table */
  lend(a: Agent): boolean {
    const s = this.s, r = this.r, k = this.on(), p = this.plan; if (!k || !p) return false; const b = s.bById.get(p.site), g = s.age(a), own = p.family.includes(a.info.id), been = p.help.includes(a.info.id); if (!b || g < 4 || s.entw.isVisitor(a) || s.stormUntil > s.T || s.krank.of(a) || s.heiler.hurts[a.info.id] || a.needs.energy < 0.2 || k === "work" && a.needs.hunger > 0.7) return false;
    const out = s.taskHelpers(a).outside, near = s.neighbourTiles(b.door, 2); if (!near.length) return false;
    if (k === "supper") { if (!own && !been && !r.chance(0.15)) return false; s.assign(a, out(near, "eating", r.range(50, 110), T.eatWalk, r.pick(T.eat), { kind: "richtschmaus", onDone: (x) => { x.needs.hunger = Math.max(0, x.needs.hunger - 0.6); x.needs.social = Math.max(0, x.needs.social - 0.4); s.life.addJoy(x, 0.03); } })); return true; }
    if (g < 14) { if (!r.chance(0.12)) return false; s.assign(a, out(near, "idle", r.range(25, 50), T.kidWalk, r.pick(T.kid), { kind: "richtfest", onDone: (x) => { s.life.addJoy(x, 0.01); } })); return true; }
    const F = this.kin(p), like = F.reduce((m, f) => Math.max(m, a.rel[f.info.id] ?? 0), 0), owes = F.some((f) => (this.count[f.info.id] ?? 0) > 0), busy = s.living().filter((x) => x.task?.kind === "richtfest").length; if (g > 68 || busy >= RICHTFEST.most || !own && !this.gift && !r.chance(0.12 + like * 0.5 + a.info.conscience * 0.2 + (owes ? 0.12 : 0) + (a.info.job === "carpenter" ? 0.35 : 0) + (been ? 0.4 : 0))) return false;
    const dur = r.range(80, 140); s.assign(a, out(near, "working", dur, T.walk(F[0] ? s.first(F[0]) : p.name), r.pick(T.do), { kind: "richtfest", carryDo: "wood", onDone: (x) => this.lifted(x, p, dur) })); return true;
  }
  private lifted(x: Agent, p: Day, dur: number) {
    const s = this.s, r = this.r, w = this.site(p.site); if (this.plan !== p || !w || p.bad) return; if (!p.family.includes(x.info.id) && !p.help.includes(x.info.id)) { p.help.push(x.info.id); for (const f of this.kin(p)) { s.setRel(f, x, (f.rel[x.info.id] ?? 0) + 0.1); s.setRel(x, f, (x.rel[f.info.id] ?? 0) + 0.05); } }
    const add = Math.min(RICHTFEST.per * dur / 110 * (x.info.job === "carpenter" ? 1.8 : 1), RICHTFEST.cap + RICHTFEST.to - w.progress); if (add > 0) s.wohnen.lift(p.site, add); x.needs.social = Math.max(0, x.needs.social - 0.3); s.life.addJoy(x, 0.015);
    const lv = s.reife.level("raising"); if (lv > 0 && s.dayAbs() - this.last > RICHTFEST.pause && p.help.length > 2 && r.chance(RICHTFEST.fall / 8 * lv * (this.master ? RICHTFEST.checked : 1))) this.collapse(p, x);
  }
  // ------------------------------------------------------------ hardship
  private collapse(p: Day, x: Agent) {
    const s = this.s, r = this.r; this.last = s.dayAbs(); this.fell++; p.bad = true; s.wohnen.lift(p.site, -0.25); const L = [x, ...p.help.map((id) => this.ag(id)).filter((a): a is Agent => !!a && a !== x)].slice(0, 6), hit = L.filter((_, i) => i === 0 || r.chance(0.25)).filter((a) => s.heiler.hurt(a, r.chance(0.35) ? "break" : "sprain")); for (const a of L) { s.setEmotion(a, "fear", 0.8); s.remember(a, T.fellMem); }
    s.addChron("event", r.pick(T.fell)(p.name, hit.map((a) => a.info.name)), L.slice(0, 4).map((a) => a.info.id), 0); if (!this.master && !s.drama.hasMotion("richt_meister")) s.drama.motion({ kind: "ext", ext: "richt_meister", prio: 4 });
  }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.richt_meister = { text: () => T.motion(RICHTFEST.master), lean: (a) => a.info.temperament.anxiety * 0.4 + (a.info.job === "carpenter" ? 0.5 : 0) + a.info.conscience * 0.3 + (s.treasury > 150 ? 0.05 : -0.3), apply: (_q, pass) => { if (!pass || s.treasury < RICHTFEST.master) return T.motionNo; s.treasury -= RICHTFEST.master; this.master = true; return T.motionYes; } };
  }
  god(ev: "frame_falls" | "helping_hands") {
    const s = this.s, r = this.r, L = s.wohnen.sites.filter((x) => x.art === "neubau"); if (ev === "frame_falls") { const w = L.length ? r.pick(L) : undefined, W = s.living().filter((a) => s.age(a) >= 18 && s.age(a) < 60 && !s.entw.isVisitor(a) && !a.inside?.startsWith("@")), x = W.length ? r.pick(W) : undefined; if (!w || !x) { s.addChron("event", T.shed, [], 0); return; } this.collapse({ site: w.id, family: w.family, name: w.name, day: s.dayAbs(), help: [] }, x); return; }
    if (this.plan) this.plan.day = Math.max(this.plan.day, s.dayAbs()); this.gift = true; this.next = 0; for (const w of L) s.wohnen.lift(w.id, 0.2); for (const a of s.living()) if (s.age(a) >= 14) { s.life.addJoy(a, 0.02); a.needs.social = Math.max(0, a.needs.social - 0.2); } s.addChron("festival", L.length ? T.hands(L.length) : T.handsNone, [], 0);
  }
  notes(a: Agent): string[] { const n = this.count[a.info.id] ?? 0, p = this.plan; return [...(p?.family.includes(a.info.id) ? [T.noteOwn(Math.max(0, p.day - this.s.dayAbs()))] : []), ...(n ? [T.note(n)] : [])]; }
  view(): RaisingView | undefined { const s = this.s, p = this.plan, b = p && s.bById.get(p.site), k = this.on(); if (!p && !this.done && !this.fell) return undefined; return { done: this.done, ...(p && b ? { site: p.name, days: Math.max(0, p.day - s.dayAbs()), help: p.help.length, x: b.door.x, y: b.door.y } : {}), ...(k ? { on: k } : {}), ...(this.fell ? { fell: this.fell } : {}), ...(this.master ? { master: true as const } : {}) }; }
}
