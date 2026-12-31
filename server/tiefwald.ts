// [Deep forest] Willow, sap and noses (server/tiefwald.ts, class Tiefwald, sim.tiefwald).
//  • Project `korbmacherei` (55 people): a basket maker works up willow rods and broom. People buy baskets, and whoever has one gathers more.
//  • Maple syrup (45 people): in the last weeks of winter, when nights freeze and days thaw, buckets hang on up to twelve trees. The sap is boiled down over a fire in the
//    woods, and on the first evening there are pancakes for everybody.
//  • Truffle hunt (70 people): in autumn somebody walks a pig through the woods. It finds what people cannot smell, and town merchants pay well for it.
//  • Law `ahornsaft`: the sap runs on the sunny side; twice as much.
//  • Hardship, gate "snout" (reife.ts): the pig is faster than its human. The council may pay for a muzzle. God mode: `pig_eats` and `black_gold`.
import { DAYS_PER_YEAR, type WoodsView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { alive, choose } from "./amt.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/tiefwald.ts";

export const WALD = { basket: { wood: 0.6, make: [1, 3] as const, most: 18, price: 5, buy: 0.05 }, syrup: { people: 45, from: 326, to: 358, trees: 12, per: 0.35, sap: 6, supper: [17.5, 20.5] as const }, truffle: { people: 70, from: 186, to: 264, chance: 0.16, hours: [6.5, 11.5] as const, price: 14, bad: 0.16, pause: 30, muzzle: 0.15, cost: 25 } };
type P = { x: number; y: number };
export interface TiefwaldSave { v: 1; weaver?: string; baskets: number; sold: number; own: string[]; trees: P[]; fire?: P; sap: number; jars: number; all: number; year: number; cakes: number; who?: string; day: number; at?: P; n: number; best: number; ate: number; last: number; muzzle?: boolean; rich: number }

export class Tiefwald {
  weaver?: string; baskets = 0; sold = 0; private own = new Set<string>(); trees: P[] = []; fire?: P; private sap = 0; jars = 0; all = 0; private year = -1; private cakes = -1; /** leads the pig */ who?: string; private day = -1; private at?: P; n = 0; best = 0; ate = 0; private last = -999; muzzle = false; private rich = -1; private r = new Rng(1); private registered = false; private went = -1; private hung = -1;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 709 + 53 + Math.floor(this.s.T)); }
  save(): TiefwaldSave { return { v: 1, weaver: this.weaver, baskets: this.baskets, sold: this.sold, own: [...this.own], trees: this.trees, fire: this.fire, sap: this.sap, jars: this.jars, all: this.all, year: this.year, cakes: this.cakes, who: this.who, day: this.day, at: this.at, n: this.n, best: this.best, ate: this.ate, last: this.last, muzzle: this.muzzle, rich: this.rich }; }
  load(d?: TiefwaldSave) { this.weaver = d?.weaver; this.baskets = d?.baskets ?? 0; this.sold = d?.sold ?? 0; this.own = new Set(d?.own ?? []); this.trees = d?.trees ?? []; this.fire = d?.fire; this.sap = d?.sap ?? 0; this.jars = d?.jars ?? 0; this.all = d?.all ?? 0; this.year = d?.year ?? -1; this.cakes = d?.cakes ?? -1; this.who = d?.who; this.day = d?.day ?? -1; this.at = d?.at; this.n = d?.n ?? 0; this.best = d?.best ?? 0; this.ate = d?.ate ?? 0; this.last = d?.last ?? -999; this.muzzle = d?.muzzle ?? false; this.rich = d?.rich ?? -1; this.went = this.hung = -1; this.reseed(); }
  shop() { return this.s.buildings.find((b) => b.kind === "korbmacherei" && b.construction === undefined); }
  mods(): Partial<Record<Lever, number>>[] { const n = this.own.size / Math.max(1, this.s.living().length); return this.shop() && n > 0.05 ? [{ sammeln: 1 + Math.min(0.08, n * 0.25) }] : []; }
  /** straucher.ts: more fits into a proper basket */
  carries(a: Agent) { return this.own.has(a.info.id) ? 1.25 : 1; }
  private woods(reach: number) { const s = this.s, c = s.tiles.plaza[0] ?? { x: 26, y: 22 }; return s.tiles.forest.filter((p) => Math.hypot(p.x - c.x, p.y - c.y) < reach && s.land.isKnown(p.y * s.map.width + p.x)); }
  private free() { const s = this.s; return s.stormUntil <= s.T && !s.krank.quarantine; }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(), doy = d % DAYS_PER_YEAR, n = s.reife.people(); for (const id of this.own) if (!alive(s, id)) this.own.delete(id);
    if (this.shop()) {
      if (!alive(s, this.weaver)) { const a = choose(s, r, (x) => (1 - x.info.temperament.stubbornness) * 0.3 + x.info.temperament.curiosity * 0.3, ["weaver", "carpenter"], [16, 70]), was = this.weaver; if (a) { this.weaver = a.info.id; if (!was) this.baskets = 5; s.life.addJoy(a, 0.08); s.addChron("event", s.chronist.say("korb", (was ? T.heir : T.first).map((f) => f(a.info.name))), [a.info.id], 0); } }
      else if (!s.isSunday() && this.baskets < WALD.basket.most && (s.economy.g.holz ?? 0) > 8) { s.economy.take("holz", WALD.basket.wood); this.baskets += r.int(...WALD.basket.make); }
    }
    this.syrup(d, doy, n); const Q = WALD.truffle; if (this.day >= 0 && this.day < d) { this.day = -1; this.at = undefined; }
    if (n >= Q.people && doy >= Q.from && doy < Q.to && this.free() && r.chance(Q.chance * (this.rich >= d ? 3 : 1))) { const L = this.woods(34), a = alive(s, this.who) ?? choose(s, r, (x) => x.info.temperament.curiosity * 0.5, ["farmer", "hunter", "forester"], [14, 66]); if (L.length && a && !s.krank.of(a)) { if (a.info.id !== this.who) { this.who = a.info.id; s.addChron("event", s.chronist.say("trueffel", T.pig.map((f) => f(a.info.name))), [a.info.id], 0); } this.day = d; this.at = { ...r.pick(L) }; } }
  }

  // ------------------------------------------------------------ maple syrup
  private syrup(d: number, doy: number, n: number) {
    const s = this.s, r = this.r, S = WALD.syrup, y = Math.floor(d / DAYS_PER_YEAR), on = doy >= S.from && doy < S.to;
    if (on && this.year !== y && n >= S.people && this.free()) { const L = this.woods(28); if (L.length < 8) return; const c = r.pick(L), N = L.filter((p) => Math.hypot(p.x - c.x, p.y - c.y) < 5); this.trees = r.shuffle(N); const full = new Set(s.map.props.filter((p) => p.kind.startsWith("tree") && Math.abs(p.x - c.x) < 5 && Math.abs(p.y - c.y) < 5).map((p) => `${Math.floor(p.x)},${Math.floor(p.y)}`)); this.trees = this.trees.filter((p) => full.has(`${p.x},${p.y}`)); this.trees = this.trees.slice(0, Math.min(S.trees, 3 + Math.floor(n / 14))); const g = s.neighbourTiles(c, 3).find((p) => !full.has(`${p.x},${p.y}`) && !this.trees.some((q) => q.x === p.x && q.y === p.y)); if (this.trees.length < 3 || !g) { this.trees = []; return; } this.year = y; this.sap = 0; this.jars = 0; this.fire = { x: g.x, y: g.y }; s.addChron("event", s.chronist.say("sirup", T.tap.map((f) => f(this.trees.length))), [], 0); return; }
    if (!on && this.trees.length) { this.trees = []; this.fire = undefined; this.sap = 0; if (this.jars) s.addChron("misc", s.chronist.say("sirup_ende", T.done.map((f) => f(Math.round(this.jars)))), [], 0); }
  }
  private boil(a: Agent) { const s = this.s, S = WALD.syrup; this.sap += this.trees.length * S.per * (s.entw.law("ahornsaft") ? 2 : 1); s.life.addJoy(a, 0.015); if (this.sap < S.sap) return; const n = Math.floor(this.sap / S.sap) * 2; this.sap %= S.sap; const first = !this.jars; this.jars += n; this.all += n; s.economy.add("gemuese", n * 1.5); if (first) { this.cakes = s.dayAbs() + (s.hour() < S.supper[0] ? 0 : 1); s.addChron("festival", s.chronist.say("pfannkuchen", T.cakes.map((f) => f(a.info.name))), [a.info.id], 3); } }

  // ------------------------------------------------------------ the pig
  private found(a: Agent) {
    const s = this.s, r = this.r, Q = WALD.truffle, lv = s.reife.level("snout") * (this.muzzle ? Q.muzzle : 1), d = s.dayAbs(); this.day = -1; this.at = undefined; if (lv > 0 && d - this.last > Q.pause && r.chance(Q.bad * lv)) { this.gone(a); return; }
    const n = r.int(0, 3) + (this.rich >= d ? 2 : 0); if (!n) { s.story("trueffel_nichts", 30, "misc", s.chronist.say("trueffel_nichts", T.nothing.map((f) => f(a.info.name))), [a.info.id], 0); return; } const c = n * Q.price; this.n += n; this.best = Math.max(this.best, n); a.coins += c * 0.5; s.treasury += c * 0.5; s.life.addJoy(a, 0.04); s.drama.addRep(a, 0.01); s.story("trueffel_fund", 12, "event", s.chronist.say("trueffel_fund", T.found.map((f) => f(a.info.name, n))), [a.info.id], 1);
  }
  private gone(a?: Agent): boolean { const s = this.s, w = a ?? alive(s, this.who); if (!w) return false; this.ate++; this.last = s.dayAbs(); s.setEmotion(w, "anger", 0.6); s.addChron("event", s.chronist.say("schwein_frisst", T.eaten.map((f) => f(w.info.name))), [w.info.id], 2); if (!this.muzzle && !s.drama.hasMotion("wald_maulkorb")) s.drama.motion({ kind: "ext", ext: "wald_maulkorb", prio: 4 }); return true; }
  private register() { if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s, c = WALD.truffle.cost; s.drama.extMotions.wald_maulkorb = { text: () => T.motion(c), lean: (a) => a.info.conscience * 0.25 + (a.info.id === this.who ? 0.5 : 0) + a.info.temperament.stubbornness * 0.1 + (s.treasury > 90 ? 0.1 : -0.3) - 0.1, apply: (_q, pass) => { if (!pass || s.treasury < c) return T.motionNo; s.treasury -= c; this.muzzle = true; return T.motionYes; } }; }

  /** sim.decide, before work: the pig, the buckets, the shop */
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, h = s.hour(), age = s.age(a), id = a.info.id, d = s.dayAbs(), Q = WALD.truffle, S = WALD.syrup; if (!this.free() || s.krank.of(a) || s.entw.isVisitor(a) || a.inside?.startsWith("@")) return false; const { outside } = s.taskHelpers(a), busy = (k: string) => s.living().filter((x) => x.task?.kind === k).length;
    if (id === this.who && this.day === d && this.at && this.went !== d && h >= Q.hours[0] && h < Q.hours[1]) { const L = [this.at, ...s.neighbourTiles(this.at, 3)].slice(0, 14); this.went = d; s.assign(a, outside(L, "exploring", r.range(90, 150), T.pigWalk, r.pick(T.pigDo), { kind: "trueffel", onDone: (x) => this.found(x) })); return true; }
    if (this.trees.length && this.fire && age >= 10 && age < 70 && h >= 9 && h < 16.5 && busy("sirup") < 3 && Math.hypot(this.fire.x - a.x, this.fire.y - a.y) < 45 && r.chance(0.12)) { s.assign(a, outside([...this.trees.slice(0, 4), this.fire], "working", r.range(60, 110), T.sapWalk, r.pick(T.sapDo), { kind: "sirup", carryDo: "tools", onDone: (x) => this.boil(x) })); return true; }
    if (this.cakes === d && h >= S.supper[0] && h < S.supper[1] && age >= 3 && busy("pfannkuchen") < 26 && r.chance(0.35)) { s.assign(a, outside(s.tiles.plaza, "eating", r.range(30, 60), T.cakeWalk, r.pick(T.cakeDo), { kind: "pfannkuchen", onDone: (x) => { x.needs.hunger = clamp(x.needs.hunger - 0.5); x.needs.social = clamp(x.needs.social - 0.3); s.life.addJoy(x, 0.03); } })); return true; }
    const b = this.shop(); if (!b || s.isSunday() || h < 8 || h > 17) return false; if (id === this.weaver) { s.assign(a, outside(s.neighbourTiles(b.door, 1), "working", r.range(60, 130), T.shopWalk, r.pick(T.shopDo), { kind: "korbmacherei" })); return true; }
    if (this.baskets < 1 || this.own.has(id) || age < 12 || a.coins < WALD.basket.price + 4 || !r.chance(WALD.basket.buy) || busy("korbkauf") >= 3) return false;
    s.assign(a, outside(s.neighbourTiles(b.door, 1), "idle", r.range(15, 35), T.buyWalk, r.pick(T.buyDo), { kind: "korbkauf", onDone: (x) => { if (this.baskets < 1 || this.own.has(x.info.id)) return; const w = alive(s, this.weaver), p = WALD.basket.price; this.baskets--; this.sold++; this.own.add(x.info.id); x.coins -= p; if (w) w.coins += p * 0.7; s.treasury += p * 0.3; s.life.addJoy(x, 0.02); } })); return true;
  }
  god(ev: "pig_eats" | "black_gold") { const s = this.s; if (ev === "pig_eats") { if (!this.gone()) s.addChron("event", T.nobody, [], 0); return; } this.rich = s.dayAbs() + 40; this.n += 4; s.treasury += 40; for (const a of s.living()) s.life.addJoy(a, 0.02); s.addChron("festival", T.rich, [], 0); }
  notes(a: Agent): string[] { return [...(a.info.id === this.weaver && this.shop() ? [T.noteWeaver] : []), ...(a.info.id === this.who ? [T.notePig] : []), ...(this.own.has(a.info.id) ? [T.noteBasket] : [])]; }
  view(): WoodsView | undefined {
    const s = this.s, b = this.shop(), a = alive(s, this.who), two = (p: P): [number, number] => [p.x, p.y]; if (!b && !this.trees.length && !this.all && !a) return undefined;
    return { ...(b ? { baskets: { who: alive(s, this.weaver)?.info.name, n: this.baskets, sold: this.sold } } : {}), ...(this.trees.length && this.fire ? { tap: this.trees.map(two), kettle: two(this.fire), ...(busyAt(s, "sirup") ? { boils: true as const } : {}) } : {}), ...(this.jars ? { jars: Math.round(this.jars) } : {}), ...(this.all ? { all: Math.round(this.all) } : {}), ...(a ? { pig: { id: a.info.id, who: a.info.name, n: this.n, best: this.best, ...(a.task?.kind === "trueffel" ? { on: true as const } : {}), ...(this.ate ? { ate: this.ate } : {}), ...(this.muzzle ? { muzzle: true as const } : {}) } } : {}), ...(this.cakes === s.dayAbs() ? { cakes: true as const } : {}) };
  }
}
const busyAt = (s: Sim, k: string) => s.living().some((x) => x.task?.kind === k && x.phase === "do");
