// [Craft] The village orchard (server/obst.ts, class Obst, sim.obst). Project `obstgarten`, needs seeds: OBST.start of them.
//  • Seeds come from the wild (late summer and autumn at the forest edge, and from places explorers find: apple, pear, cherry, plum)
//    or from travelling merchants and the peddler, who also carry quince and walnut. The common purse pays.
//  • Every seed becomes a tree of its kind; what is found later is planted in spring until all places are taken.
//  • Trees grown from seed bear late and little. Once grafting is known (law pfropfen) the whole orchard bears fully.
//  • Cherries ripen in early summer, everything else in late summer. Mixed orchards lose less to the blight.
//  • Trees take years: nothing in the first two years, a full harvest after four years.
//  • From late summer to autumn the fruit hangs and people pick it in their free time, children too. What nobody picks rots.
//  • With jars from the pottery (meister.ts) fruit becomes preserves and cider, which last through the winter.
//  • Fruit blight is a hardship with a gate of its own (reife.ts "blight"). Lime wash saves half of the trees' strength, and they
//    recover by themselves. God mode: `blight` and `fruit_year`.
import { DAYS_PER_YEAR, type Building, type FruitKind, type OrchardView, type PlaceKind } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/obst.ts";

export const OBST = { trees: 14, first: 700, full: 1440, perTree: 45, pick: [200, 262] as const, bag: [7, 13] as const, jar: 9, lime: 8, blight: 0.35,
  start: 4, wild: 1200, wildYield: 0.6, cherries: [150, 172] as const, forage: [170, 290] as const, luck: 0.4, coins: 6, mixed: 4 };
export const FRUITS: FruitKind[] = ["apple", "pear", "cherry", "plum", "quince", "walnut"];
const WILD: FruitKind[] = ["apple", "apple", "apple", "pear", "pear", "cherry", "cherry", "plum", "plum"];
const CODE: Record<FruitKind, string> = { apple: "a", pear: "b", cherry: "k", plum: "p", quince: "q", walnut: "w" };
interface Tree { k: FruitKind; d: number }
export interface ObstSave { v: 1; planted?: number; health: number; hang: number; picked: number; jars: number; last: number; bore?: boolean; seeds?: Partial<Record<FruitKind, number>>; trees?: Tree[]; grafted?: boolean; told?: number }

export class Obst {
  planted?: number; health = 1; hang = 0; picked = 0; jars = 0;
  seeds: Partial<Record<FruitKind, number>> = {}; trees: Tree[] = []; grafted = false;
  private last = -999; private bore = false; private told = 0;
  private r = new Rng(1);
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 223 + 19 + Math.floor(this.s.T)); }
  save(): ObstSave { return { v: 1, planted: this.planted, health: this.health, hang: Math.round(this.hang), picked: Math.round(this.picked), jars: Math.round(this.jars), last: this.last, bore: this.bore, seeds: this.seeds, trees: this.trees, grafted: this.grafted, told: this.told }; }
  load(d?: ObstSave) { this.planted = d?.planted; this.health = d?.health ?? 1; this.hang = d?.hang ?? 0; this.picked = d?.picked ?? 0; this.jars = d?.jars ?? 0; this.last = d?.last ?? -999; this.bore = d?.bore ?? false; this.seeds = d?.seeds ?? {}; this.told = d?.told ?? 0;
    this.trees = d?.trees ?? (this.planted === undefined ? [] : Array.from({ length: OBST.trees }, (_, i) => ({ k: (["apple", "pear", "plum"] as const)[i % 3]!, d: this.planted! }))); this.grafted = d?.grafted ?? this.planted !== undefined; this.reseed(); } // older worlds: a grafted orchard of three kinds
  orchard() { return this.s.buildings.find((b) => b.kind === "obstgarten" && b.construction === undefined); }
  /** 0 saplings … 1 grown-up trees */
  growth() { return this.planted === undefined ? 0 : clamp((this.s.dayAbs() - this.planted) / OBST.full); }
  private first() { return this.grafted ? OBST.first : OBST.wild; }
  private bears(t: Tree) { const age = this.s.dayAbs() - t.d, f = this.first(); return age < f ? 0 : (0.25 + 0.75 * clamp((age - f) / (OBST.full - f))) * (this.grafted ? 1 : OBST.wildYield); }
  /** harvest of all trees of these kinds, in full-grown trees */
  private bearing(of: (k: FruitKind) => boolean = () => true) { return this.trees.reduce((n, t) => n + (of(t.k) ? this.bears(t) : 0), 0) * this.s.imker.fruit(this.orchard()); /* [Beekeeper] */ }
  kinds() { return new Set(this.trees.map((t) => t.k)).size; }
  seedCount() { return Object.values(this.seeds).reduce((n, x) => n + x, 0); }
  /** places that still wait for a seed */
  private room() { return Math.max(0, OBST.trees - this.trees.length - this.seedCount()); }
  /** enough seeds for a first orchard (council project) */
  ready() { return this.seedCount() >= OBST.start; }
  private sync(b: Building) { const o = this.trees.map((t) => CODE[t.k]).join(""); if (b.obst !== o) { b.obst = o; return true; } return false; }

  // ------------------------------------------------------------ seeds
  private gain(k: FruitKind, n: number) { this.seeds[k] = (this.seeds[k] ?? 0) + n; const s = this.s; if (!this.orchard() && !this.told && this.ready()) { this.told = 1; s.addChron("event", T.enough(this.seedCount()), [], 0); } }
  /** free time in late summer and autumn: a walk to the forest edge for pips and stones */
  private forage(a: Agent): boolean {
    const s = this.s, d = s.dayAbs() % DAYS_PER_YEAR, h = s.hour(); if (d < OBST.forage[0] || d > OBST.forage[1] || !this.room() || s.age(a) < 8 || s.age(a) > 72 || h < 8 || h > 17 || s.entw.isVisitor(a) || s.krank.quarantine) return false;
    if (!this.r.chance(a.info.job === "explorer" || a.info.job === "forester" ? 0.08 : 0.012 + a.info.temperament.curiosity * 0.02)) return false;
    const home = s.bById.get(a.info.homeId)?.door ?? s.entw.center(), F = s.tiles.forest.filter((p) => { const q = Math.hypot(p.x - home.x, p.y - home.y); return q > 5 && q < 30; }); if (!F.length) return false;
    const p = this.r.pick(F); s.assign(a, { kind: "kerne", activity: "working", duration: this.r.range(50, 90), intentWalk: T.seedWalk, intentDo: T.seedDo, dest: p, wander: { tiles: s.neighbourTiles(p, 2), next: 0 }, carryDo: "herbs",
      onDone: (x) => { if (!x.alive || !this.room() || !this.r.chance(OBST.luck)) return; const k = this.r.pick(WILD); this.gain(k, 1); s.life.addJoy(x, 0.01); s.remember(x, T.seedMem(T.fruit[k])); s.story("kerne", 12, "discovery", T.wild(x.info.name, T.fruit[k]), [x.info.id], 0); } }); return true;
  }
  /** land.discover: a wild fruit tree stands at the new place */
  onPlace(kind: PlaceKind, a: Agent) { if (!["berries", "mushrooms", "fertile", "scenic", "ruins"].includes(kind) || !this.room() || !this.r.chance(0.45)) return; const k = this.r.pick(WILD), n = Math.min(this.room(), this.r.int(1, 3)); this.gain(k, n); this.s.addChron("discovery", T.place(a.info.name, T.fruit[k], n), [a.info.id], 0); }
  /** entwicklung.arrive (traders) and the peddler: a bag of seeds, paid from the common purse */
  offer(who: string): boolean {
    const s = this.s, n = Math.min(this.room(), this.r.int(2, 4)), cost = n * OBST.coins; if (n < 1 || s.treasury < cost + 60) return false;
    const missing = FRUITS.filter((k) => !this.trees.some((t) => t.k === k) && !this.seeds[k]), k = this.r.pick(missing.length ? missing : FRUITS); s.treasury -= cost; this.gain(k, n); s.addChron("event", T.bought(who, T.fruit[k], n, cost), [], 0); return true;
  }
  onTraders(who: string) { if (this.s.dayAbs() >= 20 && this.r.chance(0.55)) this.offer(who); }
  private planting(d: number, doy: number, b: Building) {
    if (doy < 20 || doy > 85 || this.trees.length >= OBST.trees || !this.seedCount()) return; const L: FruitKind[] = []; for (const k of FRUITS) while ((this.seeds[k] ?? 0) > 0 && this.trees.length < OBST.trees) { this.seeds[k]!--; this.trees.push({ k, d }); L.push(k); }
    if (this.sync(b)) this.s.outbox.push({ type: "building", building: b }); this.s.addChron("misc", T.more(L.length, [...new Set(L)].map((k) => T.fruit[k])), [], 0);
  }

  daily() {
    const s = this.s, d = s.dayAbs(), doy = d % DAYS_PER_YEAR, b = this.orchard();
    this.preserve(doy); if (this.r.chance(0.012)) { const p = s.living().find((a) => a.info.job === "peddler"); if (p) this.offer(p.info.name); }
    if (!b) { this.planted = undefined; this.trees = []; this.hang = 0; return; }
    if (this.planted === undefined) {
      this.planted = d; this.grafted = s.discovered.includes("pfropfen"); if (!this.seedCount()) this.seeds = { apple: OBST.start }; // decided by god mode or an older vote: a few apples are always to be had
      for (const k of FRUITS) while ((this.seeds[k] ?? 0) > 0 && this.trees.length < OBST.trees) { this.seeds[k]!--; this.trees.push({ k, d }); } this.sync(b); s.outbox.push({ type: "building", building: b }); s.addChron("event", T.planted(this.trees.length, [...new Set(this.trees.map((t) => t.k))].map((k) => T.fruit[k]), this.grafted), [], 0);
    }
    if (!this.grafted && s.discovered.includes("pfropfen")) { this.grafted = true; s.addChron("event", T.graft, [], 0); }
    this.planting(d, doy, b); if (this.sync(b)) s.outbox.push({ type: "building", building: b });
    const st = this.growth() >= 0.8 ? 3 : this.growth() >= 0.35 ? 2 : undefined; if (b.ausbau !== st) { if (st) b.ausbau = st; else delete b.ausbau; s.outbox.push({ type: "building", building: b }); }
    this.health = clamp(this.health + 0.0015);
    if (doy >= 40 && doy < 90 && d - this.last > DAYS_PER_YEAR && this.bearing() > 0 && this.r.chance(OBST.blight / 50 * s.reife.level("blight"))) this.blight();
    if (doy === OBST.cherries[0] || doy === OBST.pick[0]) {
      this.hang += OBST.perTree * this.bearing((k) => (k === "cherry") === (doy === OBST.cherries[0])) * this.health * this.r.range(0.75, 1.2);
      if (this.hang > 5 && !this.bore) { this.bore = true; s.addChron("festival", T.firstFruit, [], 0); for (const a of s.living()) s.life.addJoy(a, 0.02); }
    }
    if ((doy >= OBST.pick[1] || (doy >= OBST.cherries[1] && doy < OBST.pick[0])) && this.hang) this.hang = this.hang < 5 ? 0 : this.hang * 0.8;
  }
  /** fruit and jars become preserves and cider */
  private preserve(doy: number) {
    const s = this.s, ec = s.economy; if (doy < OBST.pick[0]) return;
    const spare = ec.stock().obst - s.living().length * 0.6, n = Math.min(spare, ec.stock().keramik * OBST.jar, 45); if (n < OBST.jar) return;
    ec.take("obst", n); ec.take("keramik", n / OBST.jar); ec.add("mus", n * 0.85, "mus"); this.jars += n / OBST.jar;
    s.story("einkochen", 60, "misc", T.preserves, [], 0);
  }
  /** sim.decide, free time while the fruit hangs */
  freeTime(a: Agent): boolean {
    const s = this.s, b = this.hang >= 5 ? this.orchard() : undefined, h = s.hour(); if (!b || s.age(a) < 6 || h < 8 || h > 19 || !this.r.chance(0.35)) return this.forage(a);
    s.assign(a, { kind: "obst", activity: "working", duration: this.r.range(40, 80), intentWalk: T.walk, intentDo: T.pick, dest: b.door, wander: { tiles: s.neighbourTiles(b.door, 2), next: 0 },
      onDone: (x) => { const n = Math.min(this.hang, this.r.range(...OBST.bag) * (s.age(x) < 14 ? 0.6 : 1)); if (n <= 0) return; this.hang -= n; this.picked += n; s.economy.add("obst", n, "obst"); x.needs.hunger = Math.max(0, x.needs.hunger - 0.15); s.life.addJoy(x, 0.005); } });
    return true;
  }
  /** fungus in the leaves */
  blight(god = false) {
    const s = this.s, b = this.orchard(); this.last = s.dayAbs();
    if (!b) { if (!god) return; const lost = s.economy.stock().gemuese * 0.25; s.economy.take("gemuese", lost); s.addChron("event", T.hedgeBlight, [], 0); return; }
    const lime = s.economy.has("kalk", OBST.lime); if (lime) s.economy.take("kalk", OBST.lime);
    const mild = this.kinds() >= OBST.mixed ? 0.55 : 1, left = (x: number) => 1 - (1 - x) * mild; this.health *= left(lime ? 0.65 : 0.3); this.hang *= left(lime ? 0.6 : 0.2); s.addChron("event", T.blight(lime), [], 0);
  }
  god(ev: "blight" | "fruit_year") {
    const s = this.s; if (ev === "blight") { this.blight(true); return; }
    this.health = 1; const n = s.living().length * 1.5; if (this.orchard()) this.hang += n + OBST.perTree * Math.max(this.trees.length * 0.3, this.bearing()); else s.economy.add("obst", n, "obst");
    s.addChron("event", this.orchard() ? T.plenty : T.hedges, [], 0);
  }
  view(): OrchardView | undefined { const b = this.orchard(); const count = (L: Partial<Record<FruitKind, number>>) => FRUITS.filter((k) => L[k]).map((k): [FruitKind, number] => [k, L[k]!]), of: Partial<Record<FruitKind, number>> = {}; for (const t of this.trees) of[t.k] = (of[t.k] ?? 0) + 1;
    return b || this.jars || this.seedCount() ? { trees: b ? this.trees.length : 0, kinds: count(of), seeds: count(this.seeds), ...(b ? { grafted: this.grafted } : { need: OBST.start }), growth: Math.round(this.growth() * 100), health: Math.round(this.health * 100), hang: Math.round(this.hang), jars: Math.round(this.jars), bears: this.planted === undefined ? undefined : Math.max(0, this.planted + this.first() - this.s.dayAbs()) } : undefined; }
}
