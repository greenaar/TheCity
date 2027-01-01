// [Forest] The forest around the village is real: woodcutters fell single trees (they become stumps), stumps slowly
// sprout again, saplings grow into trees over years. A forester replants much faster than nature.
//  • Trees are the props of the map (`Prop.g` = growth 0..1 of a young tree, absent = grown), so they are saved with it.
//  • stand(): trees per forest tile near the woodcutter's hut compared with the day this module first ran (1 = as then).
//    Below TUNE.thin the woodcutters bring home less, down to TUNE.minYield.
//  • Stages of the forester:  lodge (`forsthaus`) → tree nursery (`baumschule`) → selective felling and the felling plan
//    (laws `plenterschlag`, `forstordnung`), all through the lever `forst` (planting and growth).
//  • Stages of the sawmill: saw pit (`saegewerk`) → water saw (`wassersaege`) → gang saw (`gattersaege`): faster (lever
//    `saege`) and more boards from each log (boardYield). The building shows its stage (`Building.ausbau`).
// Clients get the changed forest with the next init message: after PUSH_CHANGES trees, at most every PUSH_MS.
import { DAYS_PER_YEAR, type Building, type Prop } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
type Task = NonNullable<Agent["task"]>;
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/forst.ts";
const TEXT = T; // seed() calls the terrain T


const TUNE = {
  /** radius around the woodcutter's hut in which trees are felled and counted */
  radius: 22,
  /** wood from one grown tree */
  wood: 120,
  /** days until a sapling is grown; days until a stump sprouts by itself */
  grow: 6 * DAYS_PER_YEAR, sprout: 1500,
  /** working minutes of the forester per planted tree */
  plant: 900,
  thin: 0.75, minYield: 0.55,
  /** the forester plants up to this stand */
  full: 1.1,
  /** [Forest growth] every `every` days the forest seeds itself: chance per bare forest tile and per open tile at its edge;
   *  a forester makes both `forester` times as likely (times the lever `forst`); where wood is cut (stand below 1) nature is slower */
  every: 10, fill: 0.004, spread: 0.0022, forester: 3, cutShare: 0.35,
  /** distance kept from buildings, roads and fields; the forest never grows beyond this multiple of its first size */
  room: 3, most: 1.35,
};
const PUSH_CHANGES = 12, PUSH_MS = 20 * 60_000;

export interface ForstSave { v: 1; density: number; cut: number; plant: number; felled: number; planted: number; low?: boolean; rng?: number; base?: number; seeded?: number }

const isTree = (p: Prop) => p.kind === "tree_oak" || p.kind === "tree_pine";

export class Forst {
  /** trees per forest tile when the module first ran */
  private density = 0;
  private cut = 0;
  private plant = 0;
  felled = 0; planted = 0;
  /** forest share of the land when this was first counted (0 = not yet); tiles the forest has won since */
  private base = 0; seeded = 0;
  private low = false;
  private rng = new Rng(1);
  private changes = 0; private lastPush = 0;
  private cache?: { T: number; stand: number; young: number };
  constructor(private s: Sim) {}

  reseed(at = 0) { this.rng = new Rng(this.s.seed * 53 + 11 + Math.floor(at)); }
  private get hut() { return this.s.buildings.find((b) => b.kind === "woodcutter")?.door; }
  /** near() for many places in a row: the hut is looked up once */
  reach() { const h = this.hut; return h && ((x: number, y: number) => Math.abs(x - h.x) <= TUNE.radius && Math.abs(y - h.y) <= TUNE.radius); }
  near(p: { x: number; y: number }) { const h = this.hut; return !!h && Math.abs(p.x - h.x) <= TUNE.radius && Math.abs(p.y - h.y) <= TUNE.radius; }
  private inForest(p: Prop) { return this.s.map.terrain[Math.floor(p.y) * this.s.map.width + Math.floor(p.x)] === "forest"; }
  private woods() { return this.s.map.props.filter((p) => (isTree(p) || p.kind === "stump") && this.near(p) && this.inForest(p)); }
  private count() {
    if (this.cache && this.s.T - this.cache.T < 720 && this.s.T >= this.cache.T) return this.cache;
    const W = this.s.map.width; let tiles = 0, trees = 0, young = 0;
    this.s.map.terrain.forEach((t, i) => { if (t === "forest" && this.near({ x: i % W, y: (i / W) | 0 })) tiles++; });
    for (const p of this.woods()) if (p.wild) tiles--; else if (isTree(p)) { trees += p.g ?? 1; if (p.g !== undefined) young++; }
    if (!this.density) this.density = Math.max(0.1, trees / Math.max(1, tiles));
    return (this.cache = { T: this.s.T, stand: tiles ? trees / (tiles * this.density) : 0, young });
  }
  /** 1 = as many trees as at the start */
  stand(): number { return this.count().stand; }
  /** share of the usual wood a woodcutter still finds */
  yieldMult(): number { return clamp(TUNE.minYield + (1 - TUNE.minYield) * this.stand() / TUNE.thin, TUNE.minYield, 1); }

  private built(id: string) { return (this.s.entw.built[id] ?? 0) > 0; }
  /** boards from the same log: every stage of the sawmill wastes less */
  boardYield(): number { return this.built("gattersaege") ? 1.35 : this.built("wassersaege") ? 1.2 : this.built("saegewerk") ? 1.1 : 1; }
  sawmill(): Building | undefined { return this.s.buildings.find((b) => b.kind === "saegewerk" && b.construction === undefined); }
  lodge(): Building | undefined { return this.s.buildings.find((b) => b.kind === "forsthaus" && b.construction === undefined); }

  /** economy.work: `wood` came out of the forest; every TUNE.wood a tree near the woodcutter falls */
  fell(wood: number, a: Agent) {
    this.cut += wood;
    const per = TUNE.wood * (this.s.know.knownLaws().has("plenterschlag") ? 1.25 : 1); // only the big old trees
    while (this.cut >= per) {
      this.cut -= per;
      const h = this.hut; if (!h) return;
      let best: Prop | undefined, bd = Infinity;
      for (const p of this.woods()) {
        if (!isTree(p) || (p.g ?? 1) < 0.8 || this.s.natur.inside(p.x, p.y)) continue; // [Country] not in the nature reserve
        const d = Math.min(Math.hypot(p.x - a.x, p.y - a.y), 8 + Math.hypot(p.x - h.x, p.y - h.y));
        if (d < bd) { bd = d; best = p; }
      }
      if (!best) return;
      best.kind = "stump"; delete best.g;
      this.felled++; this.changed();
    }
  }
  /** [Beavers] the nearest grown tree within `reach` is gnawed through */
  gnaw(x: number, y: number, reach: number): boolean {
    let best: Prop | undefined, bd = reach; for (const p of this.s.map.props) { if (!isTree(p) || (p.g ?? 1) < 0.5) continue; const d = Math.hypot(p.x - x, p.y - y); if (d < bd) { bd = d; best = p; } }
    if (!best) return false; best.kind = "stump"; delete best.g; this.changed(); return true;
  }
  private sapling(p: Prop) { p.kind = this.rng.chance(this.s.map.elevation[Math.floor(p.y) * this.s.map.width + Math.floor(p.x)]! > 0.55 ? 0.3 : 0.75) ? "tree_oak" : "tree_pine"; p.g = 0.12; this.changed(); }
  private changed() { this.changes++; this.cache = undefined; }

  // ------------------------------------------------------------ the forester's work
  workTask(a: Agent, wp: Building, workEnd: number): Task | undefined {
    if (a.info.job !== "forester") return undefined;
    const s = this.s, r = this.rng, dur = Math.min(Math.max(15, (workEnd - s.hour()) * 60), r.range(80, 150));
    const c = this.hut ?? wp.door;
    let pool = s.tiles.forest.filter((p) => Math.abs(p.x - c.x) <= 14 && Math.abs(p.y - c.y) <= 14);
    if (!pool.length) pool = s.tiles.forest;
    if (!pool.length) return undefined;
    const tend = s.season() === "winter" || this.stand() >= TUNE.full;
    return s.taskHelpers(a).outside(pool, "working", dur, T.walk, r.pick(tend ? T.tend : T.plant), { kind: "forst", carryWalk: "tools" });
  }
  /** per working minute (sim.updateNeeds) */
  work(a: Agent, dt: number) {
    if (a.task?.kind !== "forst" || a.inside) return;
    const s = this.s;
    this.plant += dt * s.entw.mult("forst") * s.entw.mult("fleiss") * (s.smithy?.toolMult?.(a) ?? 1);
    if (this.plant < TUNE.plant) return;
    this.plant -= TUNE.plant;
    const woods = this.woods();
    if (s.season() === "winter" || this.stand() >= TUNE.full) { // tending: a few young trees get light and air
      for (const p of this.rng.shuffle(woods.filter((q) => q.g !== undefined)).slice(0, 4)) this.growBy(p, 0.03);
      return;
    }
    const stumps = woods.filter((p) => p.kind === "stump").sort((p, q) => Math.hypot(p.x - a.x, p.y - a.y) - Math.hypot(q.x - a.x, q.y - a.y));
    if (stumps[0]) this.sapling(stumps[0]);
    else { // no stump left: a new tree between the others
      const p: Prop = { kind: "tree_oak", x: Math.floor(a.x) + this.rng.range(0.15, 0.85), y: Math.floor(a.y) + this.rng.range(0.2, 0.9), v: this.rng.next() };
      if (!this.inForest(p)) return;
      s.map.props.push(p); this.sapling(p); s.map.props.sort((x, y) => x.y - y.y);
    }
    this.planted++;
  }
  private growBy(p: Prop, d: number) { const g = (p.g ?? 1) + d; if (g >= 1) { delete p.g; delete p.wild; this.changed(); } else p.g = Math.round(g * 1e4) / 1e4; }

  /** the lodge is finished: somebody from an overstaffed trade takes over the forest */
  appoint(): string {
    const s = this.s, l = this.lodge();
    if (!l) return "";
    const has = s.living().find((a) => a.info.job === "forester");
    if (has) { has.workId = l.id; return ""; }
    const of = (j: string) => s.living().filter((a) => a.info.job === j && !s.entw.isVisitor(a) && s.age(a) >= 18 && s.age(a) < 58 && !a.life?.apprentice);
    const cutters = of("woodcutter"), farmers = of("farmer");
    const pool = cutters.length > 2 ? cutters : farmers.length > 5 ? farmers : [];
    const a = pool.sort((p, q) => q.info.temperament.curiosity + q.info.conscience - p.info.temperament.curiosity - p.info.conscience)[0];
    if (!a) return T.needForester;
    s.economy.becomes(a, "forester");
    a.workId = l.id;
    return T.takesOffice(a.info.name);
  }

  // ------------------------------------------------------------ daily
  daily() {
    const s = this.s, r = this.rng, grow = s.entw.mult("forst") / TUNE.grow;
    for (const p of s.map.props) {
      if (p.g !== undefined) this.growBy(p, grow);
      else if (p.kind === "stump" && r.chance(1 / TUNE.sprout) && this.inForest(p)) this.sapling(p);
    }
    if (s.dayAbs() % TUNE.every === 0) this.seed();
    const st = this.stand();
    if (!this.low && st < 0.65) { this.low = true; s.story("wald_duenn", 90, "event", T.thin, [], 2); }
    else if (this.low && st > 0.85) { this.low = false; s.story("wald_jung", 90, "event", T.recovered, [], 2); }
    if (this.changes >= PUSH_CHANGES && Date.now() - this.lastPush >= PUSH_MS) { this.changes = 0; this.lastPush = Date.now(); s.renew(); }
  }

  /** the forest left to itself: gaps close, and at its edge it slowly takes back the open land that nobody uses */
  seed() {
    const s = this.s, M = s.map, W = M.width, H = M.height, T = M.terrain, r = this.rng; if (s.season() === "winter") return 0;
    let land = 0, forest = 0; for (const t of T) { if (t !== "water" && t !== "rock") land++; if (t === "forest") forest++; }
    this.base ||= forest / Math.max(1, land);
    const care = (s.living().some((a) => a.info.job === "forester") ? TUNE.forester : 1) * s.entw.mult("forst"), taken = new Set<number>();
    for (const p of M.props) if (p.kind !== "flowers") taken.add(Math.floor(p.y) * W + Math.floor(p.x));
    const used = new Uint8Array(W * H), mark = (x: number, y: number) => { for (let j = Math.max(0, y - TUNE.room); j <= Math.min(H - 1, y + TUNE.room); j++) for (let i = Math.max(0, x - TUNE.room); i <= Math.min(W - 1, x + TUNE.room); i++) used[j * W + i] = 1; };
    T.forEach((t, i) => { if (t === "road" || t === "plaza" || t === "field") mark(i % W, (i / W) | 0); });
    for (const b of s.buildings) for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) mark(x, y);
    if (M.play) mark(M.play.x, M.play.y);
    for (const p of s.land.places) if (p.kind === "fertile") for (const i of p.tiles ?? []) used[i] = 1; // kept for fields
    const add = (i: number, wild: boolean) => { const p: Prop = { kind: "tree_oak", x: i % W + r.range(0.2, 0.8), y: Math.floor(i / W) + r.range(0.25, 0.9), v: r.next() }; if (wild) p.wild = true; M.props.push(p); this.sapling(p); };
    const thin = clamp(this.stand(), 0, 1), near = this.reach(), room = forest < land * this.base * TUNE.most, won: number[] = []; let n = 0;
    for (let i = 0; i < T.length; i++) {
      const x = i % W, y = (i / W) | 0, cut = near?.(x, y) ? TUNE.cutShare + (1 - TUNE.cutShare) * thin : 1;
      if (T[i] === "forest") { if (!taken.has(i) && !s.blocked[i] && s.pfade.level(i) < 2 && r.chance(TUNE.fill * care * cut)) { add(i, false); n++; } continue; }
      if (!room || (T[i] !== "grass" && T[i] !== "meadow") || used[i] || taken.has(i) || s.blocked[i] || s.pfade.level(i) || s.freizeit.onPlay(x, y)) continue;
      const k = (x > 0 && T[i - 1] === "forest" ? 1 : 0) + (x < W - 1 && T[i + 1] === "forest" ? 1 : 0) + (y > 0 && T[i - W] === "forest" ? 1 : 0) + (y < H - 1 && T[i + W] === "forest" ? 1 : 0);
      if (k && r.chance(TUNE.spread * k * care * cut)) won.push(i);
    }
    for (const i of won) { M.props = M.props.filter((p) => p.kind !== "flowers" || Math.floor(p.y) * W + Math.floor(p.x) !== i); T[i] = "forest"; add(i, true); }
    if (n + won.length) M.props.sort((a, b) => a.y - b.y);
    if (won.length) { this.seeded += won.length; s.indexWorld(); if (this.seeded >= 40) s.story("wald_waechst", 9999, "misc", TEXT.spreads, [], 0); }
    return n + won.length;
  }

  view() { const c = this.count(); return { stand: Math.round(c.stand * 100), young: c.young, felled: this.felled, planted: this.planted }; }
  save(): ForstSave { return { v: 1, density: this.density, cut: this.cut, plant: this.plant, felled: this.felled, planted: this.planted, low: this.low, rng: this.rng.state, base: this.base, seeded: this.seeded }; }
  load(d?: ForstSave) {
    this.reseed(this.s.T);
    this.density = d?.density ?? 0; this.cut = d?.cut ?? 0; this.plant = d?.plant ?? 0; this.felled = d?.felled ?? 0; this.planted = d?.planted ?? 0; this.low = d?.low ?? false; this.base = d?.base ?? 0; this.seeded = d?.seeded ?? 0;
    if (d?.rng !== undefined) this.rng = new Rng(d.rng);
    this.cache = undefined;
  }
}
