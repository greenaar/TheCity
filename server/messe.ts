// [Great fair] Once a year the village belongs to everybody (server/messe.ts, class Messe, sim.messe).
//  • In early autumn, four days: stalls, jugglers, guests from all known towns. Wrestling on the second day, on the third the prize for
//    the finest animal, on the fourth the great dance. The inn, the traders and the treasury do well, and the name of the village travels.
//  • Whoever wins is remembered; the fair grows from year to year.
//  • Hardship, gate "fair" (reife.ts): pickpockets, false coins, a brawl. The council may pay for guards.
import type { FairView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/messe.ts";

export const MESSE = { people: 70, day: 150, doy: 192, late: 24, notice: 10, days: 4, from: 10, to: 21, stand: 3, guards: 60, thief: 0.5, coin: 0.3, brawl: 0.3 };
interface Fair { from: number; days: number; guests: number; did: number; champion?: string; animal?: string; stolen: number; brawls: number; taken: number; guards?: true; small?: true }
export interface MesseSave { v: 1; cur?: Fair; year: number; held: number; champions: { name: string; year: number }[]; best?: { name: string; of: string; year: number } }

export class Messe {
  cur?: Fair; held = 0; champions: MesseSave["champions"] = []; best?: MesseSave["best"]; private year = -1; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 373 + 19 + Math.floor(this.s.T)); }
  save(): MesseSave { return { v: 1, cur: this.cur, year: this.year, held: this.held, champions: this.champions, best: this.best }; }
  load(d?: MesseSave) { this.cur = d?.cur; this.year = d?.year ?? -1; this.held = d?.held ?? 0; this.champions = d?.champions ?? []; this.best = d?.best; this.reseed(); }
  private ag(id?: string): Agent | undefined { const a = id ? this.s.agents.get(id) : undefined; return a?.alive ? a : undefined; }
  private quiet() { const s = this.s; return !!s.krank.quarantine || !!s.land.ration || s.krieg.on(); }
  /** is it a day of the fair? */
  today() { const o = this.cur, d = this.s.dayAbs(); return !!o && d >= o.from && d < o.from + o.days; }
  on() { const h = this.s.hour(); return this.today() && h >= MESSE.from && h < MESSE.to && this.s.stormUntil <= this.s.T; }

  daily() {
    this.register(); const s = this.s, d = s.dayAbs(), doy = d % 360, y = Math.floor(d / 360), o = this.cur;
    if (o) { if (d >= o.from && this.quiet()) { this.cur = undefined; s.addChron("event", T.off, [], 0); return; } if (d === o.from) this.opening(o); else if (d > o.from) this.morning(o, d - o.from); if (d >= o.from + o.days) this.close(o); return; }
    if (this.year === y || doy < MESSE.doy || doy > MESSE.doy + MESSE.late || d < MESSE.day || s.reife.people() < MESSE.people || this.quiet() || !s.nachbarn.towns.length && !s.drama.strangersAllowed()) return;
    this.announce(d + MESSE.notice, MESSE.days);
  }
  private announce(from: number, days: number) {
    const s = this.s, lv = s.reife.level("fair"), n = Math.round((14 + s.nachbarn.towns.length * 13 + Math.min(12, this.held * 3) + Math.max(0, s.rivale.ours) * 0.15) * this.r.range(0.85, 1.2)); this.year = Math.floor(s.dayAbs() / 360); this.cur = { from, days, guests: n, did: -1, stolen: 0, brawls: 0, taken: 0 };
    s.addChron("event", T.announce(this.held + 1, from - s.dayAbs(), s.nachbarn.towns.map((t) => t.name).join(", ")), [], 0); if (lv > 0 && !s.drama.hasMotion("messe_wache")) s.drama.motion({ kind: "ext", ext: "messe_wache", prio: 5 });
  }
  private opening(o: Fair) { const s = this.s; o.did = 0; const e = s.living().find((a) => ["elder", "innkeeper"].includes(a.info.job)); s.addChron("festival", T.open(o.guests, e?.info.name), e ? [e.info.id] : [], 0); for (const a of s.living()) { s.life.addJoy(a, s.age(a) < 15 ? 0.06 : 0.03); a.needs.curiosity = Math.max(0, a.needs.curiosity - 0.2); } }
  /** what happened yesterday: trade every day, and one great thing */
  private morning(o: Fair, k: number) {
    if (o.did >= k) return; o.did = k; const s = this.s, r = this.r, lv = s.reife.level("fair") * (o.guards ? 0.4 : 1), inn = s.living().find((a) => a.info.job === "innkeeper"), take = o.guests * MESSE.stand * 0.25; s.treasury += take; o.taken += take; if (inn) inn.coins += o.guests * 0.35;
    for (const a of s.living()) { if (s.age(a) < 6 || s.entw.isVisitor(a)) continue; if (["potter", "weaver", "carpenter", "smith", "tanner", "brewer", "baker", "glassmaker", "brickmaker"].includes(a.info.job)) a.coins += r.range(2, 7); else if (a.coins > 12 && r.chance(0.35)) { a.coins -= r.range(1, 4); s.life.addJoy(a, 0.012); } }
    if (!o.small) { if (k === 2) this.wrestling(o); else if (k === 3) this.finest(o); }
    if (lv > 0) { if (r.chance(MESSE.thief * lv)) this.pickpocket(o); if (r.chance(MESSE.coin * lv)) this.falseCoins(o); if (r.chance(MESSE.brawl * lv)) this.brawl(o); }
  }
  private wrestling(o: Fair) {
    const s = this.s, r = this.r, L = s.living().filter((a) => s.age(a) >= 17 && s.age(a) < 50 && !s.krank.of(a) && !s.heiler.hurts[a.info.id] && !a.inside?.startsWith("@") && !s.entw.isVisitor(a)).sort((p, q) => this.might(q) - this.might(p)).slice(0, 6), a = L.length ? r.weighted(L, (x) => this.might(x) ** 2) : undefined; if (!a) return;
    const t = s.nachbarn.towns.length ? r.pick(s.nachbarn.towns).name : T.afar, won = r.chance(0.35 + this.might(a) * 0.3); if (!won) { s.addChron("festival", T.lostRing(a.info.name, t), [a.info.id], 0); s.setEmotion(a, "shame", 0.4); return; }
    o.champion = a.info.name; a.coins += 20; s.drama.addRep(a, 0.15); s.life.addJoy(a, 0.15); s.setEmotion(a, "joy", 1); s.remember(a, T.ringMem); s.rivale.ours += 2; this.champions.push({ name: a.info.name, year: this.year + 1 }); if (this.champions.length > 8) this.champions.shift(); s.addChron("festival", T.wonRing(a.info.name, t), [a.info.id], 0);
  }
  private might(a: Agent) { const s = this.s, g = s.age(a); return clamp((["smith", "miner", "woodcutter", "carpenter", "farmer"].includes(a.info.job) ? 0.4 : 0.15) + a.info.temperament.stubbornness * 0.35 + (1 - a.info.temperament.anxiety) * 0.2 + (g > 20 && g < 35 ? 0.12 : 0), 0.05, 1); }
  /** the finest animal: a cow with a wreath, or somebody's cat */
  private finest(o: Fair) {
    const s = this.s, r = this.r, P = s.gefaehrten.pets.filter((p) => this.ag(p.owner)), farm = s.living().filter((a) => ["farmer", "shepherd"].includes(a.info.job)), p = P.length && r.chance(0.45) ? r.pick(P) : undefined, a = p ? this.ag(p.owner)! : farm.length ? r.pick(farm) : undefined; if (!a) return; const name = p?.name ?? r.pick(T.cows);
    o.animal = name; this.best = { name, of: a.info.name, year: this.year + 1 }; a.coins += 12; s.drama.addRep(a, 0.08); s.life.addJoy(a, 0.12); s.setEmotion(a, "joy", 0.9); s.addChron("festival", p ? T.prizePet[p.k](name, a.info.name) : r.pick(T.prizeCow)(name, a.info.name), [a.info.id], 0);
  }
  private close(o: Fair) {
    const s = this.s; this.cur = undefined; if (o.small) { s.addChron("festival", T.closeSmall(Math.round(o.taken)), [], 0); return; } this.held++; s.rivale.ours += 3; for (const t of s.nachbarn.towns) t.stance = clamp(t.stance + 0.05, -1, 1); for (const a of s.living()) if (s.age(a) > 5) { s.life.addJoy(a, 0.02); a.needs.social = Math.max(0, a.needs.social - 0.3); }
    s.addChron("festival", T.close(o.guests, Math.round(o.taken), o.stolen, o.brawls), [], 0);
  }
  // ------------------------------------------------------------ hardship
  private pickpocket(o: Fair) {
    const s = this.s, r = this.r, V = s.living().filter((a) => a.coins > 25 && s.age(a) >= 16 && !a.inside?.startsWith("@")), v = V.length ? r.pick(V) : undefined; if (!v) return; const n = Math.round(Math.min(20, v.coins * 0.2)); o.stolen++;
    if (r.chance(s.nacht.guard() * 0.6 + (o.guards ? 0.35 : 0) + (s.gefaehrten.petOf(v)?.k === "dog" ? 0.15 : 0))) { const w = s.living().find((a) => a.info.job === "watchman"); if (w) s.drama.addRep(w, 0.05); s.treasury += 8; s.addChron("conflict", T.thiefCaught(v.info.name, w?.info.name), [v.info.id], 0); return; } v.coins -= n; s.setEmotion(v, "anger", 0.7); s.remember(v, T.thiefMem); s.addChron("conflict", T.thief(v.info.name, n), [v.info.id], 0);
  }
  private falseCoins(o: Fair) { const s = this.s, n = Math.round(Math.min(40, Math.max(0, s.treasury) * 0.05 + 5)); s.treasury = Math.max(0, s.treasury - n); o.taken -= n; s.story("messe_falsch", 5, "event", T.falseCoins(n), [], 0); }
  private brawl(o: Fair) { const s = this.s, r = this.r, L = s.living().filter((a) => s.age(a) >= 17 && s.age(a) < 55 && a.info.temperament.stubbornness > 0.5 && !a.inside?.startsWith("@") && !s.entw.isVisitor(a)); if (!L.length) return; const a = r.pick(L); o.brawls++; s.heiler.hurt(a, r.chance(0.5) ? "cut" : "sprain"); s.drama.addRep(a, -0.05); s.addChron("conflict", T.brawl(a.info.name), [a.info.id], 0); }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.messe_wache = { text: () => T.motion(MESSE.guards), lean: (a) => a.info.temperament.anxiety * 0.5 + a.info.conscience * 0.3 + (["watchman", "innkeeper"].includes(a.info.job) ? 0.4 : 0) - 0.3 + (s.treasury > 400 ? 0.2 : -0.3),
      apply: (_q, pass) => { const o = this.cur; if (!o || !pass || s.treasury < MESSE.guards) return T.motionNo; s.treasury -= MESSE.guards; o.guards = true; for (const a of s.living()) if (a.info.job === "watchman") a.coins += 6; return T.motionYes; } };
  }
  /** sim.decide: off to the fair, work can wait */
  visit(a: Agent): boolean {
    const s = this.s, h = s.hour(); if (!this.on() || h > MESSE.to - 0.5 || s.age(a) < 4 || a.needs.hunger > 0.7 || s.entw.isVisitor(a)) return false; if (!this.r.chance(h < 15 ? 0.22 + a.info.temperament.curiosity * 0.15 + (s.age(a) < 15 ? 0.3 : 0) : 0.4 + a.info.temperament.sociability * 0.35)) return false;
    const k = s.dayAbs() - this.cur!.from, L = k === 1 && h < 17 ? T.doRing : k === 2 && h < 17 ? T.doPrize : k === 3 && h > 17 ? T.doDance : s.age(a) < 15 ? T.doKid : T.do; s.assign(a, s.taskHelpers(a).outside(s.tiles.plaza, this.r.chance(0.3) ? "talking" : "idle", this.r.range(40, 100), T.walk, this.r.pick(L), { kind: "messe", onDone: (x) => { s.life.addJoy(x, 0.01); x.needs.social = Math.max(0, x.needs.social - 0.25); x.needs.curiosity = Math.max(0, x.needs.curiosity - 0.15); } })); return true;
  }
  god(ev: "cutpurses" | "fair_days") {
    const s = this.s; if (ev === "cutpurses") { const o = this.cur ?? { from: 0, days: 0, guests: 0, did: 0, stolen: 0, brawls: 0, taken: 0 }; const n = s.chronicle.length; for (let i = 0; i < 2; i++) this.pickpocket(o); if (s.chronicle.length === n) s.addChron("event", T.nothingToSteal, [], 0); return; }
    if (this.cur) { this.cur.guests += 20; this.cur.guards = true; s.addChron("festival", T.moreGuests, [], 0); return; } const y = this.year; this.announce(s.dayAbs() + 1, 2); this.year = y; this.cur!.small = true; this.cur!.guards = true; for (const a of s.living()) if (this.r.chance(0.5)) s.life.addJoy(a, 0.03);
  }
  notes(a: Agent): string[] { const n = this.champions.filter((c) => c.name === a.info.name); return [...(n.length ? [T.noteRing(n.map((c) => c.year).join(", "))] : []), ...(this.best?.of === a.info.name ? [T.noteBest(this.best.name)] : [])]; }
  view(): FairView | undefined {
    const o = this.cur, d = this.s.dayAbs(); if (!o && !this.held) return undefined;
    return { held: this.held, ...(o ? { guests: o.guests, ...(d < o.from ? { days: o.from - d } : {}), ...(this.today() ? { on: true as const, day: d - o.from + 1, of: o.days } : {}), ...(o.stolen ? { stolen: o.stolen } : {}) } : {}), ...(this.champions.length ? { champion: this.champions.at(-1)!.name } : {}), ...(this.best ? { animal: this.best.name, animalOf: this.best.of } : {}) };
  }
}
