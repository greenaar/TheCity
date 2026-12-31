// [Mushrooms] Mushroom season (server/pilze.ts, class Pilze, sim.pilze).
//  • From 30 people: on damp mornings in autumn a group goes into the woods with baskets. Who finds a good place keeps quiet about it: it stays a secret of
//    that person, is whispered to a child some day, or goes to the grave.
//  • After a good morning there is soup in the evening, and the biggest mushroom of the year has a name on it.
//  • Hardship, gate "mushroom" (reife.ts): somebody picks the wrong one, and those who ate it are ill for days. The council may have every basket looked
//    through. God mode: `wrong_mushroom` and `mushroom_year`.
import type { MushroomView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import { alive } from "./amt.ts";
import { Rng } from "./rng.ts";
import { T } from "./text/pilze.ts";

export const PILZE = { people: 30, from: 180, to: 264, dry: 0.16, damp: 0.6, group: [5, 11] as const, start: 6.2, end: 10.5, soup: [17.8, 20.8] as const, enough: 5, reach: 30, spots: 8, spot: 0.07, bad: 0.12, pause: 40, safe: 0.2, year: 30 };
interface Spot { x: number; y: number; who: string }
export interface PilzeSave { v: 1; n: number; kg: number; day: number; who: string[]; found: { id: string; kg: number }[]; soup: number; spots: Spot[]; best?: { id: string; name: string; kg: number; year: number }; king: number; school?: boolean; sick: number; last: number; rich: number }

export class Pilze {
  n = 0; kg = 0; /** the day of the walk */ private day = -1; private who: string[] = []; private found: PilzeSave["found"] = []; soup = -1; spots: Spot[] = []; best?: PilzeSave["best"]; private king = -1; school = false; sick = 0; private last = -999; /** god mode: until this day every morning is a good one */ private rich = -1; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 631 + 157 + Math.floor(this.s.T)); }
  save(): PilzeSave { return { v: 1, n: this.n, kg: this.kg, day: this.day, who: this.who, found: this.found, soup: this.soup, spots: this.spots, best: this.best, king: this.king, school: this.school, sick: this.sick, last: this.last, rich: this.rich }; }
  load(d?: PilzeSave) { this.n = d?.n ?? 0; this.kg = d?.kg ?? 0; this.day = d?.day ?? -1; this.who = d?.who ?? []; this.found = d?.found ?? []; this.soup = d?.soup ?? -1; this.spots = d?.spots ?? []; this.best = d?.best; this.king = d?.king ?? -1; this.school = d?.school ?? false; this.sick = d?.sick ?? 0; this.last = d?.last ?? -999; this.rich = d?.rich ?? -1; this.reseed(); }
  private season() { const x = this.s.dayAbs() % 360; return x >= PILZE.from && x < PILZE.to || this.rich >= this.s.dayAbs(); }
  private woods() { const s = this.s, c = s.tiles.plaza[0] ?? { x: 26, y: 22 }; return s.tiles.forest.filter((p) => Math.hypot(p.x - c.x, p.y - c.y) < PILZE.reach); }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(); if (this.day >= 0 && this.day < d) this.home(); this.graves(); if (!this.season() || s.reife.people() < PILZE.people || s.krank.quarantine || s.stormUntil > s.T || !this.woods().length) return;
    const damp = s.stormUntil > 0 && s.T < s.stormUntil + 2 * 1440 || s.entw.muddy(); if (!r.chance(this.rich >= d ? 0.8 : damp ? PILZE.damp : PILZE.dry)) return; const L = s.living().filter((a) => s.age(a) >= 6 && s.age(a) < 76 && !s.entw.isVisitor(a) && !a.inside?.startsWith("@") && !s.krank.of(a) && !s.heiler.hurts[a.info.id]); this.who = []; for (let i = r.int(...PILZE.group); i > 0 && L.length; i--) { const a = r.weighted(L, (x) => 0.1 + x.info.temperament.curiosity * 0.5 + (["hunter", "woodcutter", "forester"].includes(x.info.job) ? 0.4 : 0) + (this.spots.some((p) => p.who === x.info.id) ? 0.8 : 0)); L.splice(L.indexOf(a), 1); this.who.push(a.info.id); } this.day = d; this.found = [];
  }
  /** a secret place and the death of the one who knew it */
  private graves() { const s = this.s; for (const p of [...this.spots]) { if (alive(s, p.who)) continue; const L = s.living().filter((a) => a.info.parents.includes(p.who) && s.age(a) >= 8), k = L.length && this.r.chance(0.6) ? this.r.pick(L) : undefined, was = s.agents.get(p.who)?.info.name; if (k) { p.who = k.info.id; s.remember(k, T.toldMem); if (was) s.story("pilze_erbe", 20, "misc", T.told(was, k.info.name), [k.info.id], 0); } else { this.spots.splice(this.spots.indexOf(p), 1); if (was) s.story("pilze_grab", 20, "misc", T.grave(was), [], 0); } } }
  private home() {
    const s = this.s, r = this.r, d = s.dayAbs(), F = this.found.filter((f) => alive(s, f.id)); this.day = -1; this.who = []; this.found = []; if (!F.length) return; const sum = F.reduce((n, f) => n + f.kg, 0), top = [...F].sort((a, b) => b.kg - a.kg)[0]!, a = alive(s, top.id)!; this.n++; this.kg += sum; s.economy.add("gemuese", Math.round(sum));
    const y = Math.floor(d / 360); if (!this.best || this.best.year !== y || top.kg > this.best.kg) { const first = this.best?.year !== y; this.best = { id: top.id, name: a.info.name, kg: top.kg, year: y }; if (!first) s.drama.addRep(a, 0.03); }
    if (sum >= PILZE.enough) this.soup = d; s.story("pilze", 6, "event", s.chronist.say("pilze_heim", T.home.map((f) => f(F.length, Math.round(sum), a.info.name))), [top.id], 0);
    if (d % 360 >= 255 && this.king !== y && this.best) { this.king = y; const k = alive(s, this.best.id); if (k) { s.life.addJoy(k, 0.1); s.drama.addRep(k, 0.05); } s.addChron("festival", s.chronist.say("pilze_koenig", T.king.map((f) => f(this.best!.name, this.best!.kg.toFixed(1)))), k ? [k.info.id] : [], 0); }
    const lv = s.reife.level("mushroom") * (this.school ? PILZE.safe : 1); if (lv > 0 && d - this.last > PILZE.pause && r.chance(PILZE.bad * lv)) this.wrong(alive(s, r.pick(F).id));
  }
  // ------------------------------------------------------------ hardship
  private wrong(a?: Agent): boolean { const s = this.s, r = this.r, by = a ?? s.living().find((x) => s.age(x) >= 12 && !s.entw.isVisitor(x)); if (!by) return false; this.last = s.dayAbs(); const L = s.living().filter((x) => x.info.homeId === by.info.homeId || r.chance(0.03)).filter((x) => !s.krank.of(x)).slice(0, 6); let n = 0; for (const x of L) if (s.krank.infect(x, "stomach", true)) { n++; s.life.addJoy(x, -0.05); } this.sick += n; this.soup = -1; s.setEmotion(by, "shame", 0.8); s.drama.addRep(by, -0.04); s.addChron("event", s.chronist.say("pilze_falsch", T.wrong.map((f) => f(by.info.name, n))), [by.info.id], 0); if (!this.school && !s.drama.hasMotion("pilz_schau")) s.drama.motion({ kind: "ext", ext: "pilz_schau", prio: 4 }); return true; }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.pilz_schau = { text: () => T.motion, lean: (a) => a.info.temperament.anxiety * 0.6 + a.info.conscience * 0.25 - (this.spots.some((p) => p.who === a.info.id) ? 0.4 : 0) - 0.15, apply: (_q, pass) => { if (!pass) return T.motionNo; this.school = true; return T.motionYes; } };
  }
  /** sim.decide, before work: the walk into the woods */
  go(a: Agent): boolean {
    const s = this.s, r = this.r, h = s.hour(); if (this.day !== s.dayAbs() || h < PILZE.start || h >= PILZE.end || !this.who.includes(a.info.id) || a.inside?.startsWith("@") || this.found.some((f) => f.id === a.info.id) || s.krank.of(a)) return false; const own = this.spots.find((p) => p.who === a.info.id), { outside } = s.taskHelpers(a), W = this.woods(), q = own ?? (W.length ? r.pick(W) : undefined); if (!q) return false;
    s.assign(a, outside([q, ...s.neighbourTiles(q, 1)].slice(0, 6), "exploring", r.range(70, 130), own ? T.secretWalk : T.walk, r.pick(own ? T.secret : T.look), { kind: "pilze", onDone: (x) => { const kg = r.range(0.4, 1.6) * (own ? 1.8 : 1) * (this.rich >= s.dayAbs() ? 1.8 : 1); this.found.push({ id: x.info.id, kg }); s.life.addJoy(x, 0.02); x.needs.curiosity = Math.max(0, x.needs.curiosity - 0.4); if (!own && this.spots.length < PILZE.spots && s.age(x) >= 10 && r.chance(PILZE.spot)) { this.spots.push({ x: q.x, y: q.y, who: x.info.id }); s.remember(x, T.spotMem); s.story("pilze_platz", 25, "misc", T.spot(x.info.name), [x.info.id], 0); } } })); return true;
  }
  private eating() { const h = this.s.hour(); return this.soup === this.s.dayAbs() && h >= PILZE.soup[0] && h < PILZE.soup[1]; }
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r; if (!this.eating() || s.age(a) < 3 || s.krank.of(a) || !r.chance(0.35) || s.living().filter((x) => x.task?.kind === "pilzsuppe").length >= 24) return false; const { outside } = s.taskHelpers(a);
    s.assign(a, outside(s.tiles.plaza, "eating", r.range(30, 60), T.soupWalk, r.pick(T.soup), { kind: "pilzsuppe", onDone: (x) => { x.needs.hunger = Math.max(0, x.needs.hunger - 0.5); x.needs.social = Math.max(0, x.needs.social - 0.3); s.life.addJoy(x, 0.02); } })); return true;
  }
  god(ev: "wrong_mushroom" | "mushroom_year") { const s = this.s; if (ev === "wrong_mushroom") { if (!this.wrong()) s.addChron("event", T.nobody, [], 0); return; } this.rich = s.dayAbs() + PILZE.year; s.economy.add("gemuese", 25); for (const a of s.living()) s.life.addJoy(a, 0.02); s.addChron("festival", T.rich, [], 0); }
  notes(a: Agent): string[] { return this.spots.some((p) => p.who === a.info.id) ? [T.note] : []; }
  view(): MushroomView | undefined { if (!this.n && this.day < 0 && this.rich < 0) return undefined; const s = this.s, h = s.hour(), on = this.day === s.dayAbs() && h >= PILZE.start && h < PILZE.end + 2; return { n: this.n, kg: Math.round(this.kg), secret: this.spots.length, ...(this.season() ? { spots: this.spots.map((p) => ({ x: p.x, y: p.y })) } : {}), ...(on ? { on: true as const } : {}), ...(this.eating() ? { soup: true as const } : {}), ...(this.best ? { best: { who: this.best.name, kg: Math.round(this.best.kg * 10) / 10 } } : {}), ...(this.school ? { school: true as const } : {}), ...(this.sick ? { sick: this.sick } : {}) }; }
}
