// [Hot springs] Warm water that comes out of the ground by itself (server/therme.ts, class Therme, sim.therme).
//  • Explorers find a steaming pool in the known land. People bathe there in the evening, in winter more than in summer.
//  • Law `quellfassung` and project `therme`: a small bath house beside the spring. Then guests come from the towns, pay and tell others. Sick and
//    injured people recover faster.
//  • Hardship, gate "spring" (reife.ts): the spring dries up for months and the guests stay away. The council may have it dug deeper. God mode:
//    `spring_dries` and `spring_gushes`.
import type { SpringView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { Rng, clamp } from "./rng.ts";
import { freeSpot } from "./platz.ts";
import { T } from "./text/therme.ts";

export const THERME = { day: 260, share: 0.12, find: 0.012, w: 3, h: 3, guests: 14, pay: 1.6, dry: 0.0022, days: [70, 150] as const, dig: 90, heal: 0.35, bathe: 0.05 };
interface Spring { x: number; y: number; by: string; day: number; name: string }
export interface ThermeSave { v: 1; spring?: Spring; fame: number; guests: number; total: number; cured: number; dry?: number; last: number; baths: number; deep?: boolean }

export class Therme {
  spring?: Spring; /** 0..1 */ fame = 0; /** staying today */ guests = 0; total = 0; cured = 0; baths = 0; /** dry until this day */ dry = 0; deep = false; private last = -999; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 433 + 11 + Math.floor(this.s.T)); }
  save(): ThermeSave { return { v: 1, spring: this.spring, fame: this.fame, guests: this.guests, total: this.total, cured: this.cured, dry: this.dry, last: this.last, baths: this.baths, deep: this.deep }; }
  load(d?: ThermeSave) { this.spring = d?.spring; this.fame = d?.fame ?? 0; this.guests = d?.guests ?? 0; this.total = d?.total ?? 0; this.cured = d?.cured ?? 0; this.dry = d?.dry ?? 0; this.last = d?.last ?? -999; this.baths = d?.baths ?? 0; this.deep = d?.deep ?? false; this.reseed(); }
  house() { return this.s.buildings.find((b) => b.kind === "therme" && b.construction === undefined); }
  flows() { return !!this.spring && this.dry <= this.s.dayAbs(); }
  /** the pool itself stays free */
  at(x: number, y: number) { const o = this.spring; return !!o && x >= o.x && y >= o.y && x < o.x + THERME.w && y < o.y + THERME.h; }
  keep(): [number, number, number, number] | undefined { const o = this.spring; return o && [o.x, o.y, THERME.w, THERME.h]; }
  mods(): Partial<Record<Lever, number>>[] { return this.spring && this.flows() ? [{ gesund: this.house() ? 0.94 : 0.98, laune: this.house() ? 0.008 : 0.003, ...(this.house() ? { zuzug: 1 + this.fame * 0.08 } : {}) }] : []; }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(); if (!this.spring) { if (d < THERME.day || s.land.exploredShare() < THERME.share || !r.chance(THERME.find)) return; const L = s.living().filter((a) => a.info.job === "explorer"), a = L.length ? r.pick(L) : undefined; if (a) this.find(a); return; }
    if (this.dry && d >= this.dry) { this.dry = 0; s.addChron("event", T.back(this.spring.name), [], 0); } if (!this.flows()) { this.guests = 0; return; }
    if (this.house()) { this.season(); this.heal(); } const lv = s.reife.level("spring") * (this.deep ? 0.35 : 1); if (lv > 0 && this.house() && d - this.last > 200 && r.chance(THERME.dry * lv * (s.jahr.drought ? 3 : 1))) this.runDry();
  }
  private find(a: Agent): boolean {
    const s = this.s, H = s.tiles.hills, c = s.entw.center(), near = H.length ? H.filter((_, i) => i % Math.ceil(H.length / 40) === 0) : [], p = freeSpot(s, THERME.w, THERME.h, c, 11, 26, (x, y) => (near.length ? Math.min(...near.map((q) => Math.hypot(q.x - x, q.y - y))) * 0.8 : 0)); if (!p) return false;
    this.spring = { ...p, by: a.info.name, day: s.dayAbs(), name: this.r.pick(T.names) }; s.drama.addRep(a, 0.15); s.life.addJoy(a, 0.15); s.setEmotion(a, "joy", 1); s.remember(a, T.foundMem); s.addChron("discovery", T.found(a.info.name, this.spring.name), [a.info.id], 0); return true;
  }
  private season() {
    const s = this.s, r = this.r, n = s.nachbarn.towns.length; if (!n || s.krank.quarantine || s.krieg.on()) { this.guests = 0; return; } const best = THERME.guests * (0.25 + 0.75 * this.fame) * (0.5 + Math.min(3, n) * 0.2) * (s.season() === "winter" ? 0.7 : 1), was = this.guests; this.guests = Math.max(0, Math.round(was + (best - was) * 0.3 + r.range(-1, 1)));
    this.fame = clamp(this.fame + 0.0012 + this.guests * 0.0001); this.total += this.guests * 0.2; s.treasury += this.guests * THERME.pay * 0.35; const inn = s.living().find((a) => a.info.job === "innkeeper"); if (inn) inn.coins += this.guests * 0.12; if (this.guests > 2) s.story("therme_gast", 45, "misc", r.pick(T.guest)(this.spring!.name, r.pick(s.nachbarn.towns).name), [], 0);
  }
  /** whoever is ill or injured gets well sooner */
  private heal() {
    const s = this.s, r = this.r, heal = THERME.heal * (s.entw.law("heilwasser") ? 1.4 : 1); for (const a of s.krank.patients()) { const c = s.krank.of(a)!; if (c.k === "plague" || c.until - s.T < 1440 || !r.chance(heal)) continue; c.until -= 1440; this.cured += 0.5; }
    for (const [id, h] of Object.entries(s.heiler.hurts)) if (h.until - s.T > 1440 && r.chance(heal)) { h.until -= 1440; this.cured += 0.25; const a = s.agents.get(id); if (a?.alive) s.life.addJoy(a, 0.005); }
  }
  // ------------------------------------------------------------ hardship
  private runDry() { const s = this.s; this.last = s.dayAbs(); this.dry = this.last + this.r.int(...THERME.days); this.guests = 0; this.fame *= 0.7; for (const a of s.living()) if (this.r.chance(0.3)) s.setEmotion(a, "sadness", 0.4); s.addChron("event", this.r.pick(T.dry)(this.spring!.name), [], 0); if (!s.drama.hasMotion("quelle_graben")) s.drama.motion({ kind: "ext", ext: "quelle_graben", prio: 5 }); }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.quelle_graben = { text: () => T.motion(this.spring?.name ?? "", THERME.dig), lean: (a) => (["miner", "innkeeper", "healer"].includes(a.info.job) ? 0.5 : 0.1) + (s.treasury > 350 ? 0.15 : -0.3) - (a.beliefs.Glaube ?? 0) * 0.1, apply: (_q, pass) => { if (!this.dry || !this.spring) return T.motionLate; if (!pass || s.treasury < THERME.dig) return T.motionNo; s.treasury -= THERME.dig; this.deep = true; const d = s.dayAbs(); this.dry = Math.min(this.dry, d + 12); return T.motionYes; } };
  }
  /** sim.decide: a warm bath */
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, o = this.spring, h = s.hour(); if (!o || !this.flows() || h < 9 || h >= 21 || s.age(a) < 6 || s.entw.isVisitor(a) || s.stormUntil > s.T) return false; const old = s.age(a) > 55 || !!s.heiler.hurts[a.info.id]; if (!r.chance(THERME.bathe * (s.season() === "winter" ? 1.6 : s.season() === "summer" ? 0.5 : 1) * (old ? 1.8 : 1) * (h > 17 ? 1.4 : 1))) return false;
    const b = this.house(), { inside, outside } = s.taskHelpers(a), end = (x: Agent) => { this.baths++; s.life.addJoy(x, 0.015); x.needs.energy = Math.min(1, x.needs.energy + 0.1); x.needs.social = Math.max(0, x.needs.social - 0.15); }, dur = r.range(35, 70), txt = r.pick(s.season() === "winter" ? T.winterDo : T.do); s.assign(a, b && r.chance(0.5) ? inside(b, "idle", dur, T.walk(o.name), txt, { kind: "quelle", onDone: end }) : outside(this.rim(o), r.chance(0.3) ? "talking" : "idle", dur, T.walk(o.name), txt, { kind: "quelle", onDone: end })); return true;
  }
  private rim(o: Spring) { const L: { x: number; y: number }[] = []; for (let y = 0; y < THERME.h; y++) for (let x = 0; x < THERME.w; x++) if (x !== 1 || y !== 1) L.push({ x: o.x + x, y: o.y + y }); return L; }
  god(ev: "spring_dries" | "spring_gushes") {
    const s = this.s; if (ev === "spring_dries") { if (this.flows()) this.runDry(); else s.addChron("event", T.kettle, [], 0); return; } if (this.dry) { this.dry = 0; s.addChron("event", T.back(this.spring!.name), [], 0); } this.fame = clamp(this.fame + 0.2);
    const L = s.living().filter((a) => s.age(a) >= 14 && !s.entw.isVisitor(a)); if (!this.spring && L.length && this.find(this.r.pick(L.filter((a) => a.info.job === "explorer").length ? L.filter((a) => a.info.job === "explorer") : L))) return; for (const a of s.living()) if (this.r.chance(0.6)) { s.life.addJoy(a, 0.03); a.needs.energy = Math.min(1, a.needs.energy + 0.1); } s.addChron("festival", this.spring ? T.gush(this.spring.name) : T.warmRain, [], 0);
  }
  notes(a: Agent): string[] { return this.spring?.by === a.info.name ? [T.note(this.spring.name)] : []; }
  view(): SpringView | undefined {
    const o = this.spring; if (!o) return undefined; const d = this.s.dayAbs(); return { name: o.name, x: o.x, y: o.y, by: o.by, baths: this.baths, guests: this.guests, total: Math.round(this.total), cured: Math.round(this.cured), ...(this.house() ? { house: true as const } : {}), ...(this.dry > d ? { dry: this.dry - d } : {}) };
  }
}
