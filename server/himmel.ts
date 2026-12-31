// [Sky] What happens above the village and what people make of it (server/himmel.ts, class Himmel, sim.himmel).
//  • Shooting stars every summer, a comet every few years, now and then an eclipse of the sun. All of them can be seen in the sky.
//  • Nobody knows at first what they mean. Whoever watches learns something; the law `himmelslauf` turns up sooner that way, and with it the
//    village can say beforehand when the next one comes. Then an eclipse is a feast and not a fright.
//  • Hardship, gate "omens" (reife.ts): panic, and a false prophet who gathers followers and their coins until the day they named passes.
//    The council may send them away. God mode: `false_prophet` and `star_shower`.
import type { SkyKind, SkyView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/himmel.ts";

export const HIMMEL = { stars: 132, nights: 4, eclipse: [420, 760] as const, comet: [820, 1500] as const, shine: 14, tell: 8, noon: [11.7, 13.6] as const, prophet: 0.7, stay: [14, 26] as const, tithe: 3, law: "himmelslauf" };
interface Prophet { name: string; from: number; until: number; ids: string[]; taken: number }
export interface HimmelSave { v: 1; eclipse: number; comet: number; stars: number; seen: Partial<Record<SkyKind, number>>; wise: number; told?: number; gazed: number; prophet?: Prophet; prophets: number; year: number; sent?: number }

export class Himmel {
  /** absolute days of the next ones */ eclipse = 0; comet = 0; /** shooting stars until this day */ stars = 0; seen: HimmelSave["seen"] = {}; /** 0..1 how well people know the sky */ wise = 0; prophet?: Prophet; prophets = 0;
  private told = -1; /** day of the last eclipse people stood and stared */ private gazed = -1; private year = -1; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 421 + 17 + Math.floor(this.s.T)); }
  save(): HimmelSave { return { v: 1, eclipse: this.eclipse, comet: this.comet, stars: this.stars, seen: this.seen, wise: this.wise, told: this.told, gazed: this.gazed, prophet: this.prophet, prophets: this.prophets, year: this.year }; }
  load(d?: HimmelSave) { this.eclipse = d?.eclipse ?? 0; this.comet = d?.comet ?? 0; this.stars = d?.stars ?? 0; this.seen = d?.seen ?? {}; this.wise = d?.wise ?? 0; this.told = d?.told ?? -1; this.gazed = d?.gazed ?? -1; this.prophet = d?.prophet; this.prophets = d?.prophets ?? 0; this.year = d?.year ?? -1; this.reseed(); }
  /** can the village say beforehand what is coming? */
  knows() { return this.s.discovered.includes(HIMMEL.law) || this.wise >= 1; }
  /** what is in the sky today */
  now(): SkyKind | undefined { const d = this.s.dayAbs(); return this.eclipse && d === this.eclipse ? "eclipse" : d >= this.comet && d < this.comet + HIMMEL.shine && this.comet ? "comet" : d < this.stars ? "stars" : undefined; }
  dark() { const h = this.s.hour(); return this.eclipse > 0 && this.s.dayAbs() === this.eclipse && h >= HIMMEL.noon[0] && h < HIMMEL.noon[1]; }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(), doy = d % 360, y = Math.floor(d / 360); if (!this.eclipse) this.eclipse = d + r.int(...HIMMEL.eclipse); if (!this.comet) this.comet = d + r.int(...HIMMEL.comet); if (d > this.eclipse) this.eclipse = d + r.int(...HIMMEL.eclipse); if (d >= this.comet + HIMMEL.shine) this.comet = d + r.int(...HIMMEL.comet);
    if (doy === HIMMEL.stars && this.year !== y) { this.year = y; this.shower(HIMMEL.nights); } const next = Math.min(this.eclipse, this.comet);
    if (this.knows() && next - d === HIMMEL.tell && this.told !== next) { this.told = next; const w = this.sage(); s.addChron("discovery", T.foretold[next === this.eclipse ? "eclipse" : "comet"](w?.info.name ?? T.somebody, HIMMEL.tell), w ? [w.info.id] : [], 0); if (w) s.drama.addRep(w, 0.05); }
    if (d === this.comet) this.sight("comet"); if (this.prophet) this.preach(this.prophet, d);
  }
  private sage() { const s = this.s; return s.living().filter((a) => s.age(a) >= 16 && !s.entw.isVisitor(a)).sort((p, q) => this.head(q) - this.head(p))[0]; }
  private head(a: Agent) { return a.info.temperament.curiosity + (["scholar", "teacher"].includes(a.info.job) ? 0.5 : 0); }
  private learn(n: number) { const s = this.s, was = this.wise; s.entw.nudge(HIMMEL.law); this.wise = clamp(this.wise + n * (s.discovered.includes("fernrohr") ? 2 : 1)); if (was < 1 && this.wise >= 1 && !s.discovered.includes(HIMMEL.law)) s.addChron("discovery", T.understood, [], 0); }
  private shower(n: number) { const s = this.s; this.stars = s.dayAbs() + n; this.seen.stars = (this.seen.stars ?? 0) + 1; this.learn(0.05); s.addChron("event", this.r.pick(T.stars), [], 0); }
  /** a comet or an eclipse appears: a feast for those who knew it, a fright for the others */
  private sight(k: "eclipse" | "comet") {
    const s = this.s, r = this.r, knew = this.knows(), lv = s.reife.level("omens"); this.seen[k] = (this.seen[k] ?? 0) + 1; this.learn(k === "comet" ? 0.2 : 0.16);
    if (knew) { for (const a of s.living()) if (s.age(a) > 4) { s.life.addJoy(a, 0.025); a.needs.curiosity = Math.max(0, a.needs.curiosity - 0.4); } s.addChron("festival", T.calm[k], [], 0); return; }
    for (const a of s.living()) { if (s.age(a) < 4) continue; const f = a.info.temperament.anxiety * 0.7 + (a.beliefs.Glaube ?? 0) * 0.2 - a.info.temperament.curiosity * 0.4; if (f > 0.15) { s.setEmotion(a, "fear", 0.4 + f * 0.5); if (lv > 0) s.life.addJoy(a, -0.03 * lv); } else { s.setEmotion(a, "curious", 0.7); if (r.chance(0.3)) s.know.observe(a, 1); } } s.addChron("event", T.fright[k], [], 0);
    if (lv > 0) { if (r.chance(0.6)) { const loss = Math.round(Math.min(60, Math.max(0, s.treasury) * 0.06 * lv)); s.treasury -= loss; if (loss > 4) s.addChron("event", T.panic(loss), [], 0); } if (!this.prophet && r.chance(HIMMEL.prophet * lv)) this.come(); }
  }
  // ------------------------------------------------------------ hardship
  private come() { const s = this.s, d = s.dayAbs(); this.prophets++; this.prophet = { name: this.r.pick(T.prophets), from: d, until: d + this.r.int(...HIMMEL.stay), ids: [], taken: 0 }; s.addChron("event", T.come(this.prophet.name, this.prophet.until - d), [], 0); }
  private preach(p: Prophet, d: number) {
    const s = this.s, r = this.r, F = p.ids.map((id) => s.agents.get(id)).filter((a): a is Agent => !!a?.alive); if (d >= p.until || (this.knows() && r.chance(0.3))) { this.prophet = undefined; const by = d < p.until ? this.sage() : undefined; for (const a of F) { s.setEmotion(a, "shame", 0.8); s.remember(a, T.fooled(p.name)); a.info.temperament.anxiety > 0.5 && s.life.addJoy(a, -0.03); } s.addChron("event", by ? T.exposed(p.name, by.info.name) : T.passed(p.name, F.length, Math.round(p.taken)), by ? [by.info.id] : [], 0); this.learn(0.08); return; }
    if (d - p.from === 2 && !s.drama.hasMotion("himmel_prophet")) s.drama.motion({ kind: "ext", ext: "himmel_prophet", prio: 6 });
    const L = s.living().filter((a) => s.age(a) >= 14 && !p.ids.includes(a.info.id) && !s.entw.isVisitor(a) && !a.inside?.startsWith("@")); for (const a of L) if (r.chance(clamp((a.info.temperament.anxiety * 0.5 + (a.beliefs.Glaube ?? 0) * 0.3 - a.info.temperament.curiosity * 0.45 + F.length / 60) * 0.12))) { p.ids.push(a.info.id); if (p.ids.length === 1) s.addChron("event", T.follower(a.info.name, p.name), [a.info.id], 0); }
    for (const a of F) { const n = Math.min(a.coins * 0.15, HIMMEL.tithe); a.coins -= n; p.taken += n; } for (const a of F) if (r.chance(0.04)) { const kin = s.living().find((x) => x !== a && x.info.homeId === a.info.homeId && !p.ids.includes(x.info.id) && s.age(x) > 16); if (kin) { s.setRel(kin, a, (kin.rel[a.info.id] ?? 0) - 0.1); s.story("himmel_streit", 6, "conflict", T.quarrel(kin.info.name, a.info.name), [kin.info.id, a.info.id], 0); } }
  }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.himmel_prophet = { text: () => T.motion(this.prophet?.name ?? T.somebody), lean: (a) => (this.prophet?.ids.includes(a.info.id) ? -0.9 : 0.15) + a.info.temperament.curiosity * 0.5 - a.info.temperament.anxiety * 0.4 + (a.info.job === "priest" ? 0.6 : 0), apply: (_q, pass) => { const p = this.prophet; if (!p) return T.motionLate; if (!pass) return T.motionNo(p.name); this.prophet = undefined; const back = Math.round(p.taken * 0.5); for (const id of p.ids) { const a = s.agents.get(id); if (a?.alive) { a.coins += back / Math.max(1, p.ids.length); s.setEmotion(a, "sadness", 0.5); } } return T.motionYes(p.name, back); } };
  }
  /** sim.decide, early: when the sun goes dark everybody stops and looks up */
  gaze(a: Agent): boolean {
    if (!this.dark()) return false; const s = this.s; if (this.gazed !== this.eclipse) { this.gazed = this.eclipse; this.sight("eclipse"); } if (s.age(a) < 4 || a.inside?.startsWith("@") || s.krank.of(a)) return false;
    const left = (HIMMEL.noon[1] - s.hour()) * 60, knew = this.knows(), afraid = !knew && a.info.temperament.anxiety > 0.55, { inside, outside, home } = s.taskHelpers(a); s.assign(a, afraid ? inside(home, "idle", Math.max(15, left), T.hideWalk, this.r.pick(T.hide), { kind: "finsternis", noTalk: true }) : outside(s.neighbourTiles({ x: Math.floor(a.x), y: Math.floor(a.y) }, 2), "idle", Math.max(15, left), T.lookWalk, this.r.pick(knew ? T.lookKnow : T.look), { kind: "finsternis" })); return true;
  }
  /** sim.decide, evening: out on the meadow with the head back */
  evening(a: Agent): boolean {
    const k = this.now(), s = this.s, h = s.hour(); if (!k || k === "eclipse" || h < 20.5 || h > 22.5 || s.age(a) < 6 || s.age(a) > 75 || a.needs.energy < 0.2 || s.stormUntil > s.T || s.krank.of(a) || s.entw.isVisitor(a) || !this.r.chance(0.1 + a.info.temperament.curiosity * 0.25)) return false;
    const { outside, home } = s.taskHelpers(a), L = s.tiles.meadow.filter((p) => Math.hypot(p.x - home.door.x, p.y - home.door.y) < 11); s.assign(a, outside(L.length ? L : s.neighbourTiles(home.door, 3), "idle", this.r.range(40, 80), T.nightWalk, this.r.pick(k === "comet" ? T.nightComet : T.nightStars), { kind: "sterne", onDone: (x) => { s.life.addJoy(x, 0.015); x.needs.curiosity = Math.max(0, x.needs.curiosity - 0.3); this.learn(0.002); if (this.r.chance(0.1)) s.know.observe(x, 1); } })); return true;
  }
  god(ev: "false_prophet" | "star_shower") {
    const s = this.s; if (ev === "false_prophet") { if (this.prophet) this.prophet.until += 7; else this.come(); return; } if (this.prophet) { const p = this.prophet; this.prophet = undefined; s.addChron("event", T.leaves(p.name), [], 0); } this.shower(2); for (const a of s.living()) { s.life.addJoy(a, 0.02); a.needs.curiosity = Math.max(0, a.needs.curiosity - 0.2); }
  }
  notes(a: Agent): string[] { return this.prophet?.ids.includes(a.info.id) ? [T.note(this.prophet.name)] : []; }
  view(): SkyView | undefined {
    const d = this.s.dayAbs(), k = this.now(), p = this.prophet, n = Object.values(this.seen).reduce((x, y) => x + y, 0); if (!k && !n && !p) return undefined; const next = Math.min(this.eclipse > d ? this.eclipse : Infinity, this.comet > d ? this.comet : Infinity);
    return { seen: { ...this.seen }, wise: Math.round((this.knows() ? 1 : this.wise) * 100), ...(k ? { now: k } : {}), ...(this.knows() && next < Infinity ? { next: next === this.eclipse ? "eclipse" as const : "comet" as const, days: next - d } : {}), ...(p ? { prophet: p.name, followers: p.ids.length, until: p.until - d } : {}) };
  }
}
