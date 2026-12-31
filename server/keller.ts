// [Cellars] What becomes of apples and grapes when somebody is patient (server/keller.ts, class Keller, sim.keller).
//  • Project `kelterei` (after the orchard): a press and a cellar. In autumn spare fruit from the store becomes barrels of cider.
//  • Project `weinberg` (law `rebschnitt`): vines on a slope, first grapes after two years. People pick them in their free time.
//  • Barrels grow better with age. One is tapped now and then; good old ones are sold to neighbour towns or kept for great days.
//  • At the end of the grape harvest there is a harvest festival with a crown of vine leaves.
//  • Hardship, gate "cellar" (reife.ts): barrels turn to vinegar or burst, and somebody drinks more than is good for them. Vinegar at least keeps the
//    vegetables. The council may lock the cellar. God mode: `vinegar` and `grand_vintage`.
import type { CellarView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/keller.ts";

export const KELLER = { fruit: 12, spare: 0.5, press: [205, 275] as const, cap: 18, ripen: 720, young: 45, tap: 9, first: 720, full: 1440, grapes: 60, pick: [228, 252] as const, feast: 253, basket: [5, 9] as const, perBarrel: 14, sell: 0.75, sour: 0.012, burst: 0.004, sot: 0.12, lock: 720 };
interface Barrel { k: "cider" | "wine"; day: number; q: number }
export interface KellerSave { v: 1; barrels: Barrel[]; planted?: number; hang: number; grapes: number; year: number; pressed: number; tapped: number; sour: number; last: number; locked: number; feast: number; king?: string; best?: { year: number; q: number } }

export class Keller {
  barrels: Barrel[] = []; planted?: number; /** grapes on the vines */ hang = 0; /** picked, not pressed yet */ grapes = 0; pressed = 0; tapped = 0; sour = 0; /** the cellar key hangs in the council room until this day */ locked = 0; king?: string; best?: KellerSave["best"];
  private year = -1; private last = -999; private feast = -1; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 401 + 7 + Math.floor(this.s.T)); }
  save(): KellerSave { return { v: 1, barrels: this.barrels, planted: this.planted, hang: this.hang, grapes: this.grapes, year: this.year, pressed: this.pressed, tapped: this.tapped, sour: this.sour, last: this.last, locked: this.locked, feast: this.feast, king: this.king, best: this.best }; }
  load(d?: KellerSave) { this.barrels = d?.barrels ?? []; this.planted = d?.planted; this.hang = d?.hang ?? 0; this.grapes = d?.grapes ?? 0; this.year = d?.year ?? -1; this.pressed = d?.pressed ?? 0; this.tapped = d?.tapped ?? 0; this.sour = d?.sour ?? 0; this.last = d?.last ?? -999; this.locked = d?.locked ?? 0; this.feast = d?.feast ?? -1; this.king = d?.king; this.best = d?.best; this.reseed(); }
  house() { return this.s.buildings.find((b) => b.kind === "kelterei" && b.construction === undefined); }
  vines() { return this.s.buildings.find((b) => b.kind === "weinberg" && b.construction === undefined); }
  growth() { return this.planted === undefined ? 0 : clamp((this.s.dayAbs() - this.planted) / KELLER.full); }
  /** how good a barrel is today, 0..1 */
  taste(b: Barrel) { return clamp(b.q + clamp((this.s.dayAbs() - b.day) / KELLER.ripen) * 0.4); }

  daily() {
    this.register(); const s = this.s, d = s.dayAbs(), doy = d % 360, y = Math.floor(d / 360), h = this.house(); if (this.vines()) this.vineyard(d, doy, y); if (!h) return; const lv = s.reife.level("cellar");
    if (doy >= KELLER.press[0] && doy <= KELLER.press[1]) this.press(d);
    if (this.barrels.length > 1 && d % KELLER.tap === 0 && !s.krank.quarantine) this.tap(d);
    if (doy === KELLER.feast && this.feast !== y && (this.pressed || this.grapes) && this.barrels.length) this.festival(y);
    if (lv > 0 && this.barrels.length > 2 && d - this.last > 20) { const summer = s.season() === "summer" ? 2 : 1; if (this.r.chance(KELLER.sour * lv * summer)) this.vinegar(); else if (this.r.chance(KELLER.burst * lv)) this.burst(); }
  }
  private vineyard(d: number, doy: number, y: number) {
    const s = this.s; if (this.planted === undefined) { this.planted = d; s.addChron("event", T.planted, [], 0); return; } if (this.year === y || doy < KELLER.pick[0]) { if (doy > KELLER.pick[1] && this.hang > 0) this.hang = 0; return; } this.year = y; const age = d - this.planted; if (age < KELLER.first) return;
    this.hang = Math.round(KELLER.grapes * (0.3 + 0.7 * this.growth()) * this.r.range(0.7, 1.15) * (s.jahr.drought ? 0.7 : 1)); s.addChron("event", age < KELLER.first + 360 ? T.firstGrapes : T.ripe(this.hang), [], 0);
  }
  private press(d: number) {
    const s = this.s, r = this.r, ec = s.economy; if (this.barrels.length >= KELLER.cap) return; const kinds = s.obst.kinds();
    if (this.grapes >= KELLER.perBarrel) { this.grapes -= KELLER.perBarrel; this.fill({ k: "wine", day: d, q: clamp(0.35 + r.range(-0.12, 0.2) + (s.jahr.drought ? 0.12 : 0) /* a dry year is a sweet one */) }); return; }
    if (ec.stock().obst - s.living().length * KELLER.spare >= KELLER.fruit && ec.take("obst", KELLER.fruit)) this.fill({ k: "cider", day: d, q: clamp(0.25 + kinds * 0.03 + r.range(-0.1, 0.15)) });
  }
  private fill(b: Barrel) { const s = this.s; this.barrels.push(b); this.pressed++; s.story(`keller_${b.k}`, 330, "event", b.k === "wine" ? T.wine : T.cider, [], 0); }
  /** the evening somebody knocks a tap into a barrel */
  private tap(d: number) {
    const s = this.s, r = this.r, ripe = this.barrels.filter((b) => d - b.day >= KELLER.young).sort((a, b) => this.taste(b) - this.taste(a)); if (ripe.length < 2) return; const old = ripe[0]!, q = this.taste(old), year = Math.floor(old.day / 360) + 1;
    if (q >= KELLER.sell && s.nachbarn.towns.length && r.chance(0.5)) { const t = r.pick(s.nachbarn.towns), p = Math.round(20 + q * 45 * (old.k === "wine" ? 1.5 : 1)); this.drop(old); s.treasury += p; t.stance = clamp(t.stance + 0.02, -1, 1); if (!this.best || q > this.best.q) this.best = { year, q }; s.story("keller_verkauf", 40, "event", T.sold(old.k, year, t.name, p), [], 0); return; }
    const b = ripe.at(-1)!; this.drop(b); this.tapped++; const v = this.taste(b), L = s.living().filter((a) => s.age(a) >= 16 && !s.entw.isVisitor(a)), inn = L.find((a) => a.info.job === "innkeeper"); if (inn) inn.coins += 5; for (const a of L) if (r.chance(0.5)) { s.life.addJoy(a, 0.008 + v * 0.02); a.needs.social = Math.max(0, a.needs.social - 0.1); } s.story("keller_zapf", 25, "misc", r.pick(T.tapped)(b.k, v > 0.6), [], 0);
    if (this.locked <= d && r.chance(KELLER.sot * s.reife.level("cellar"))) this.sot();
  }
  private drop(b: Barrel) { const i = this.barrels.indexOf(b); if (i >= 0) this.barrels.splice(i, 1); }
  private festival(y: number) {
    const s = this.s, r = this.r, L = s.living().filter((a) => s.age(a) >= 14 && !a.inside?.startsWith("@") && !s.entw.isVisitor(a)); if (!L.length || s.krank.quarantine) return; this.feast = y; const a = r.weighted(L, (x) => 0.2 + x.info.temperament.sociability); this.king = a.info.name; const old = [...this.barrels].sort((p, q) => this.taste(q) - this.taste(p))[0]!; this.drop(old); this.pressed = 0;
    s.festivalUntil = Math.max(s.festivalUntil, s.T + 20 * 60); for (const x of s.living()) s.life.addJoy(x, 0.03); s.life.addJoy(a, 0.12); s.drama.addRep(a, 0.05); s.addChron("festival", T.feast(a.info.name, this.barrels.length, Math.floor(old.day / 360) + 1), [a.info.id], 0);
  }
  // ------------------------------------------------------------ hardship
  private vinegar() { const s = this.s, b = this.r.pick(this.barrels); this.last = s.dayAbs(); this.drop(b); this.sour++; s.economy.add("gemuese", 4, "keller"); /* pickles, at least */ s.addChron("event", this.r.pick(T.vinegar)(b.k), [], 0); }
  private burst() { const s = this.s, b = this.r.pick(this.barrels), L = s.living().filter((a) => s.age(a) >= 16 && !a.inside?.startsWith("@")), a = L.length ? this.r.pick(L) : undefined; this.last = s.dayAbs(); this.drop(b); if (a) s.heiler.hurt(a, "sprain"); s.addChron("event", T.burst(a?.info.name ?? T.somebody), a ? [a.info.id] : [], 0); }
  private sot() {
    const s = this.s, L = s.living().filter((a) => s.age(a) >= 18 && !a.inside?.startsWith("@") && !s.entw.isVisitor(a)); if (!L.length) return; const a = this.r.weighted(L, (x) => 0.1 + (1 - x.info.conscience) * 0.5 + (1 - x.mood) * 0.3); s.drama.addRep(a, -0.05); s.setEmotion(a, "shame", 0.7); a.needs.energy = Math.min(a.needs.energy, 0.2); s.addChron("conflict", this.r.pick(T.sot)(a.info.name), [a.info.id], 0);
    if (!s.drama.hasMotion("keller_schloss")) s.drama.motion({ kind: "ext", ext: "keller_schloss", prio: 3 });
  }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.keller_schloss = { text: () => T.motion, lean: (a) => a.info.conscience * 0.5 + (a.info.job === "priest" ? 0.3 : 0) - (a.info.job === "innkeeper" ? 0.5 : 0) - a.info.temperament.sociability * 0.4 - 0.05, apply: (_q, pass) => { if (!pass) return T.motionNo; this.locked = s.dayAbs() + KELLER.lock; return T.motionYes; } };
  }
  /** sim.decide: among the vines */
  freeTime(a: Agent): boolean {
    const s = this.s, b = this.hang > 0 ? this.vines() : undefined, h = s.hour(); if (!b || h < 7 || h >= 18 || s.age(a) < 7 || s.entw.isVisitor(a) || !this.r.chance(0.3)) return false;
    s.assign(a, s.taskHelpers(a).outside(s.neighbourTiles(b.door, 2), "working", this.r.range(50, 100), T.walk, this.r.pick(T.pick), { kind: "weinlese", onDone: (x) => { const n = Math.min(this.hang, this.r.int(...KELLER.basket)); this.hang -= n; this.grapes += n; x.coins += 1; s.life.addJoy(x, 0.008); } })); return true;
  }
  god(ev: "vinegar" | "grand_vintage") {
    const s = this.s, d = s.dayAbs(); if (ev === "vinegar") { if (this.barrels.length) this.vinegar(); else s.addChron("event", T.jug, [], 0); return; }
    this.locked = 0; if (this.house()) for (let i = 0; i < 2; i++) this.barrels.push({ k: this.vines() ? "wine" : "cider", day: d - 360, q: 0.55 }); else s.economy.add("obst", 15, "keller"); for (const b of this.barrels) b.q = clamp(b.q + 0.15); for (const a of s.living()) if (this.r.chance(0.5)) s.life.addJoy(a, 0.03); s.addChron("festival", this.house() ? T.grand : T.grandNone, [], 0);
  }
  notes(a: Agent): string[] { return a.info.name === this.king ? [T.note] : []; }
  view(): CellarView | undefined {
    if (!this.house() && !this.vines()) return undefined; const B = this.barrels, old = B.length ? B.reduce((p, q) => (q.day < p.day ? q : p)) : undefined;
    return { barrels: B.length, wine: B.filter((b) => b.k === "wine").length, ...(old ? { oldest: Math.floor(old.day / 360) + 1 } : {}), ...(B.length ? { taste: Math.round(B.reduce((n, b) => n + this.taste(b), 0) / B.length * 100) } : {}), ...(this.vines() ? { vines: Math.round(this.growth() * 100) } : {}), ...(this.hang ? { hang: this.hang } : {}), ...(this.sour ? { sour: this.sour } : {}), ...(this.locked > this.s.dayAbs() ? { locked: true as const } : {}), ...(this.king ? { king: this.king } : {}) };
  }
}
