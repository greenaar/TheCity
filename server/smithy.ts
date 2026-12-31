// TheCity — [Smithy]: production chain stage 1 (charcoal burner → charcoal, miners → ore, smith → iron → tools/nails/spears).
//
// Everything lives in this module; sim.ts only calls a few hooks marked [Smithy]:
//   preDecide(a)   – night watch at the burning charcoal stack (before "sleep" in decide())
//   workplaceFor / workTask – the new jobs charcoal burner and miner, the smith's chain work, wood deliveries
//   toolMult(a)    – worn / new / hardened tools change the output of farmers (updateNeeds)
//   daily()        – stack burn + fire risk, tool wear and orders, staffing, council motions, stories
//   view() / detail(a) / save() / load()
// Other modules may call (documented in docs/schmiede.md):
//   have(good), take(good, n), toolMult(a), wear(a, v), huntBonus(n) (drama.ts wolf hunt)
import { MINUTES_PER_DAY, type Building, type Job, type SmithyView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import { clamp } from "./rng.ts";
import { convinced } from "./knowledge.ts";
import { jobLabel } from "./speech.ts";
import { T } from "./text/smithy.ts";

type Task = Parameters<Sim["assign"]>[1];
interface Pt { x: number; y: number }

export type Good = "holzkohle" | "erz" | "eisen" | "werkzeug" | "naegel" | "spiesse";
export const GOODS: Good[] = ["holzkohle", "erz", "eisen", "werkzeug", "naegel", "spiesse"];
export const GOOD_LABEL = T.goods as Record<Good, string>;

type MeilerPhase = "schichten" | "brennt" | "kuehlt";
interface Meiler { x: number; y: number; phase: MeilerPhase; wood: number; next: number; end: number; fire?: boolean; burns: number }
interface Pit { x: number; y: number; mx: number; my: number; name: string }

export interface SmithySave {
  v: 1;
  goods: Record<Good, number>;
  meiler?: Meiler; meilerSite?: Pt;
  pit?: Pit; pitOpen: boolean;
  /** agent id → tool quality 0..1.15 */
  tools: Record<string, number>;
  /** agent ids with hardened tools */
  hard: string[];
  /** agent ids waiting for a new tool */
  orders: string[];
  /** worker id → previous job (to send them back when food runs short) */
  prev: Record<string, Job>;
  /** unmet demand from take() (cleared when satisfied) */
  short: Partial<Record<Good, number>>;
  asked: Record<string, number>; rejected: Record<string, number>; declined: Record<string, number>;
  firsts: Record<string, number>;
  stats: Record<string, number>;
  lastHire: number; freezeUntil: number;
}

// ---------------------------------------------------------------- tuning
// [Economy] every producing trade needs a tool now (economy.ts); without one (quality 0) work runs at 35 %
const TOOL_USERS: Job[] = ["farmer", "woodcutter", "miner", "charcoaler", "miller", "baker", "smith", "hunter", "weaver", "carpenter", "brickmaker", "limeburner", "glassmaker", "tanner", "forester"];
const WEAR = 0.005;                 // tool quality lost per working day (hardened: ×0.6)
const STACK = 60;                   // wood units per stack batch
const COAL_YIELD = 0.5;             // charcoal per wood unit
const BURN_DAYS: [number, number] = [5, 7];
const FIRE_RISK = { watched: 0.006, unwatched: 0.07 };
const ORE_PER_HOUR = 0.27;          // per miner (× tool × skill)
const SMELT = { erz: 2, holzkohle: 2 };      // → 1 eisen (smelting furnace, hammering out the bloom)
const FORGE_COAL = 0.5;             // charcoal per forged piece
const NAILS_PER_IRON = 60, SPEARS_PER_IRON = 2;
const CAP: Record<Good, number> = { holzkohle: 45, erz: 30, eisen: 12, werkzeug: 8, naegel: 900, spiesse: 12 };
const TOOL_PRICE = 6;
const IMPORT_PRICE = 9;             // coins per bar of foreign iron (merchant)
const COST = { meiler: 40, grube: 90 };
const START: Record<Good, number> = { holzkohle: 6, erz: 0, eisen: 3, werkzeug: 1, naegel: 300, spiesse: 3 };

// [Economy] tool of each job (names in T.tools)

export class Smithy {
  /** [Economy] the smithy goods live in the village store (economy.ts); this is the same object */
  get goods(): Record<Good, number> { return this.s.economy.g as unknown as Record<Good, number>; }
  meiler?: Meiler;
  meilerSite?: Pt;
  pit?: Pit;
  pitOpen = false;
  tools: Record<string, number> = {};
  hard = new Set<string>();
  orders: string[] = [];
  prev: Record<string, Job> = {};
  short: Partial<Record<Good, number>> = {};
  asked: Record<string, number> = {};
  rejected: Record<string, number> = {};
  declined: Record<string, number> = {};
  firsts: Record<string, number> = {};
  stats: Record<string, number> = {};
  lastHire = -99; freezeUntil = -1;
  private registered = false;
  private asking = new Set<string>();
  private watch?: { night: number; id: string }; // who holds the watch this night (not persisted)
  private viewCache?: SmithyView; private viewAt = -1;

  constructor(private s: Sim) {}

  // ------------------------------------------------------------ helpers
  private get r() { return this.s.rng; }
  private day() { return this.s.dayAbs(); }
  private cnt(k: string, v = 1) { this.stats[k] = (this.stats[k] ?? 0) + v; }
  private jn(a: Agent, job: Job = a.info.job) { return jobLabel(job, a.info.sex); }
  private add(g: Good, n: number) { this.s.economy.change(g, n, "schmiede"); } // [Economy] through the village store
  private workers(job: Job) { return this.s.living().filter((a) => a.info.job === job); }
  private near(c: Pt, rad: number, list: Pt[]) { return list.filter((p) => Math.abs(p.x - c.x) <= rad && Math.abs(p.y - c.y) <= rad); }
  private ring(c: Pt, r0: number, r1: number): Pt[] {
    const s = this.s, W = s.map.width, H = s.map.height, out: Pt[] = [];
    for (let y = c.y - r1; y <= c.y + r1; y++) for (let x = c.x - r1; x <= c.x + r1; x++) {
      if (x < 0 || y < 0 || x >= W || y >= H) continue;
      const d = Math.max(Math.abs(x - c.x), Math.abs(y - c.y));
      if (d < r0 || d > r1 || !s.walkable(y * W + x)) continue;
      out.push({ x, y });
    }
    return out.length ? out : [s.nearestWalkable(c.x, c.y)];
  }
  private smithyB(): Building | undefined { return this.s.buildings.find((b) => b.kind === "smithy"); }
  private reserveOK() {
    const s = this.s;
    return s.land.ration === 0 && s.food / Math.max(1, s.living().length * 1.8) >= 25;
  }

  // ------------------------------------------------------------ public API (other modules)
  have(g: Good): number { return Math.floor(this.goods[g] ?? 0); }
  /** take n units of a good; false (and nothing taken) if there is not enough — the demand is remembered */
  take(g: Good, n: number): boolean {
    if (!GOODS.includes(g) || !(n >= 0)) return false;
    if ((this.goods[g] ?? 0) >= n) { this.add(g, -n); this.cnt("taken:" + g, n); if (this.short[g]) delete this.short[g]; return true; }
    this.short[g] = Math.min(CAP[g], Math.max(this.short[g] ?? 0, n));
    this.cnt("short:" + g);
    return false;
  }
  tool(a: Agent): number {
    let q = this.tools[a.info.id];
    if (q === undefined) { q = this.tools[a.info.id] = Math.round(this.r.range(0.35, 0.85) * 100) / 100; }
    return q;
  }
  /** output factor of a worker's tool: broken 0.86, average (0.6) 1.0, new 1.10, hardened 1.14 */
  toolMult(a: Agent): number {
    if (!TOOL_USERS.includes(a.info.job)) return 1;
    const q = this.tool(a);
    return q <= 0.02 ? 0.35 : 0.8 + 0.3 * q; // [Economy] broken / no tool: 35 %
  }
  /** [Economy] does this job need a tool */
  usesTool(a: Agent): boolean { return TOOL_USERS.includes(a.info.job); }
  wear(a: Agent, v: number) {
    if (!TOOL_USERS.includes(a.info.job)) return;
    this.tools[a.info.id] = Math.max(0, this.tool(a) - v * (this.hard.has(a.info.id) ? 0.6 : 1));
  }
  /** drama.ts wolf hunt: extra success chance from spears (some break) */
  huntBonus(hunters: number): number {
    const sp = this.have("spiesse");
    if (!sp || hunters <= 0) return 0;
    const used = Math.min(sp, hunters);
    if (this.r.chance(0.35)) this.add("spiesse", -1);
    this.cnt("huntSpears", used);
    return Math.min(0.16, 0.16 * used / hunters);
  }
  /** any smith convinced that oak-bark broth hardens iron (knowledge.ts law "eichenrinde") */
  hardened(): boolean {
    return this.s.living().some((a) => a.info.job === "smith" && convinced(a.ideas["eichenrinde"]));
  }

  // ------------------------------------------------------------ persistence
  save(): SmithySave {
    return {
      v: 1, goods: Object.fromEntries(GOODS.map((k) => [k, this.goods[k]])) as Record<Good, number> /* [Economy] stored in economy too */, meiler: this.meiler, meilerSite: this.meilerSite, pit: this.pit, pitOpen: this.pitOpen,
      tools: this.tools, hard: [...this.hard], orders: this.orders, prev: this.prev, short: this.short,
      asked: this.asked, rejected: this.rejected, declined: this.declined, firsts: this.firsts, stats: this.stats,
      lastHire: this.lastHire, freezeUntil: this.freezeUntil,
    };
  }
  load(d?: Partial<SmithySave>) {
    if (!d) return;
    this.s.economy.migrateSmithy({ ...START, ...(d.goods ?? {}) }); // [Economy] used by economy.load() for old saves
    this.meiler = d.meiler; this.meilerSite = d.meilerSite; this.pit = d.pit; this.pitOpen = !!d.pitOpen;
    this.tools = d.tools ?? {}; this.hard = new Set(d.hard ?? []); this.orders = d.orders ?? []; this.prev = d.prev ?? {};
    this.short = d.short ?? {}; this.asked = d.asked ?? {}; this.rejected = d.rejected ?? {}; this.declined = d.declined ?? {};
    this.firsts = d.firsts ?? {}; this.stats = d.stats ?? {}; this.lastHire = d.lastHire ?? -99; this.freezeUntil = d.freezeUntil ?? -1;
  }

  // ------------------------------------------------------------ sites
  /** charcoal stack: open ground at the forest edge near the woodcutter hut, away from houses */
  private findMeilerSite(): Pt | undefined {
    const s = this.s, W = s.map.width, H = s.map.height, TER = s.map.terrain;
    const wc = s.buildings.find((b) => b.kind === "woodcutter")?.door ?? { x: 12, y: 21 };
    const ter = (x: number, y: number) => (x < 0 || y < 0 || x >= W || y >= H ? "water" : TER[y * W + x]);
    const treeAt = new Set(s.map.props.filter((p) => p.kind.startsWith("tree")).map((p) => Math.floor(p.y) * W + Math.floor(p.x)));
    let best: Pt | undefined, bv = -Infinity;
    for (let y = Math.max(1, wc.y - 14); y <= Math.min(H - 2, wc.y + 14); y++) for (let x = Math.max(1, wc.x - 14); x <= Math.min(W - 2, wc.x + 14); x++) {
      const i = y * W + x;
      if (!(TER[i] === "grass" || TER[i] === "meadow") || !s.walkable(i) || treeAt.has(i)) continue;
      if (s.buildings.some((b) => x >= b.x - 3 && x < b.x + b.w + 3 && y >= b.y - 3 && y < b.y + b.h + 3)) continue;
      let forest = 0, bad = 0;
      for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
        const t = ter(x + dx, y + dy);
        if (t === "forest") forest++;
        if (Math.abs(dx) <= 1 && Math.abs(dy) <= 1 && (t === "road" || t === "field" || t === "water" || t === "plaza")) bad++;
      }
      if (bad || forest < 8) continue;
      const v = Math.min(forest, 20) - Math.hypot(x - wc.x, y - wc.y) * 0.6 - (Math.hypot(x - 26, y - 22) < 12 ? 20 : 0);
      if (v > bv) { bv = v; best = { x, y }; }
    }
    return best;
  }
  /** ore mine: a rock face (rock tile with open ground in front), not too close to the village */
  private findPit(): Pit | undefined {
    const s = this.s, W = s.map.width, H = s.map.height, TER = s.map.terrain;
    const known = (i: number) => !s.map.known || ((Buffer.from(s.map.known, "base64")[i >> 3] ?? 0) >> (i & 7)) & 1;
    let best: Pit | undefined, bv = -Infinity;
    for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) {
      const i = y * W + x;
      if (TER[i] !== "rock") continue;
      const d = Math.hypot(x - 26, y - 22);
      if (d < 15 || d > 45) continue;
      let rock = 0;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (TER[(y + dy) * W + x + dx] === "rock") rock++;
      if (rock < 14) continue;
      for (const [dx, dy] of [[0, 1], [1, 0], [-1, 0], [0, -1]] as const) {
        const mi = (y + dy) * W + x + dx;
        if (!(TER[mi] === "grass" || TER[mi] === "meadow") || !s.walkable(mi) || !known(mi)) continue;
        const v = rock - d * 0.5 + (dy === 1 ? 2 : 0);
        if (v > bv) { bv = v; best = { x, y, mx: x + dx, my: y + dy, name: T.pitName }; }
      }
    }
    return best;
  }

  // ------------------------------------------------------------ hooks: jobs
  workplaceFor(job: Job, a?: Agent): string | undefined {
    if (job !== "charcoaler" && job !== "miner") return undefined;
    if (job === "charcoaler") return this.s.buildings.find((b) => b.kind === "woodcutter")?.id ?? a?.info.homeId;
    return this.smithyB()?.id ?? a?.info.homeId;
  }

  /** charcoal burner night watch while the stack burns (before the sleep rule): one burner per night watches in the
   *  evening and then sleeps in the hut right beside the stack (wakes when the smoke changes) */
  preDecide(a: Agent): boolean {
    if (a.info.job !== "charcoaler") return false;
    const m = this.meiler, s = this.s;
    if (!m || m.phase !== "brennt") return false;
    const h = s.hour();
    if (!(h >= 20.5 || h < 5.5)) return false;
    const night = h < 12 ? this.day() - 1 : this.day();
    if (this.watch?.night !== night) {
      const cur = this.watch && this.watch.night === night ? s.agents.get(this.watch.id) : undefined;
      if (!cur?.alive) this.watch = { night, id: a.info.id };
    }
    if (this.watch?.id !== a.info.id) return false;
    if (a.needs.hunger > 0.7) return false;
    const { outside } = s.taskHelpers(a);
    if (h >= 20.5 && h < 22.5) {
      s.assign(a, outside(this.ring(m, 2, 2), "working", Math.max(15, (22.5 - h) * 60), T.watchWalk, T.watchDo, { kind: "meilerwache", noTalk: true,
        onDone: () => this.cnt("watches") }));
    } else {
      const hut = this.ring({ x: m.x + 2, y: m.y + 1 }, 0, 1);
      s.assign(a, outside(hut, "sleeping", Math.max(20, (h < 5.5 ? 5.5 - h : 29.5 - h) * 60), T.hutWalk, T.hutDo, { kind: "meilerwache", noTalk: true, wander: undefined }));
    }
    return true;
  }

  workTask(a: Agent, wp: Building, workEnd: number): Task | undefined {
    const s = this.s, r = this.r, job = a.info.job;
    const left = Math.max(15, (workEnd - s.hour()) * 60);
    const dur = Math.min(left, r.range(60, 140));
    const { inside, outside } = s.taskHelpers(a);
    switch (job) {
      case "charcoaler": return this.coalTask(a, dur);
      case "miner": return this.mineTask(a, dur, left);
      case "smith": return this.smithTask(a, wp, dur);
      case "woodcutter": {
        const m = this.meiler;
        if (!m || m.wood >= STACK * 1.6 || left < 60 || !r.chance(m.wood < STACK * 0.5 ? 0.18 : 0.08)) return undefined;
        return { ...outside(this.ring(m, 2, 2), "working", r.range(20, 35), T.woodWalk, T.woodDo, { kind: "work", carryWalk: "wood",
          onDone: (x) => { m.wood += 5 * this.toolMult(x); this.cnt("woodDelivered", 5); } }) };
      }
    }
    void inside;
    return undefined;
  }

  private coalTask(a: Agent, dur: number): Task | undefined {
    const s = this.s, r = this.r, m = this.meiler;
    const { outside } = s.taskHelpers(a);
    if (!m) return undefined;
    const forest = this.near(m, 7, s.tiles.forest);
    // charcoal ready → open the stack and carry the coal to the smithy
    if (m.phase === "kuehlt" && s.T >= m.end) {
      return outside(this.ring(m, 2, 2), "working", r.range(60, 100), T.coalOpenWalk, T.coalOpenDo, { kind: "work", carryDo: "charcoal",
        onDone: (x) => { if (m.phase === "kuehlt" && this.s.T >= m.end) this.harvest(x); } });
    }
    const sm = this.smithyB();
    if (sm && this.goods.holzkohle >= 4 && r.chance(0.12)) {
      return { kind: "work", activity: "working", duration: r.range(10, 20), intentWalk: T.coalCarryWalk, intentDo: T.coalCarryDo, dest: sm.door, enter: sm.id, carryWalk: "charcoal" };
    }
    if (m.phase === "brennt" && r.chance(0.45)) {
      return outside(this.ring(m, 2, 2), "working", dur, T.coalTendWalk, r.pick(T.coalTendDo), { kind: "work" });
    }
    // stacking wood (for this batch or the next one)
    if (m.wood >= STACK * 1.6) return outside(this.ring(m, 2, 2), "working", dur, T.coalStackWalk, T.coalStackDo, { kind: "work" });
    const pool = forest.length ? forest : s.tiles.forest;
    const dest = pool.length ? r.pick(pool) : m;
    return { kind: "work", activity: "working", duration: dur, intentWalk: T.coalCutWalk, intentDo: T.coalCutDo, dest, wander: { tiles: this.near(dest, 2, pool), next: 0 }, carryWalk: "tools", carryDo: "wood",
      onDone: (x) => {
        m.wood += dur / 60 * 2.6 * this.toolMult(x);
        this.wear(x, 0.0015);
        this.cnt("woodCut", dur / 60 * 2.6);
        if (m.phase === "schichten" && m.wood >= STACK && this.goods.holzkohle < CAP.holzkohle) this.ignite(x);
      } };
  }

  private ignite(by: Agent) {
    const m = this.meiler!, s = this.s, r = this.r;
    m.phase = "brennt";
    m.next = Math.min(m.wood, STACK);
    m.wood -= m.next;
    m.end = s.T + Math.round(r.range(BURN_DAYS[0], BURN_DAYS[1]) * MINUTES_PER_DAY);
    m.fire = false;
    this.cnt("burns");
    if (!m.burns) s.addChron("event", T.igniteFirst(by.info.name), [by.info.id], 0);
    else s.story(`meiler:${by.info.id}`, 20, "misc", T.igniteAgain(by.info.name), [by.info.id], 0);
    m.burns++;
  }

  private harvest(by?: Agent) {
    const m = this.meiler!, s = this.s, r = this.r;
    const coal = Math.round(m.next * COAL_YIELD * (m.fire ? 0.35 : r.range(0.85, 1.1)));
    this.add("holzkohle", coal);
    this.cnt("coal", coal);
    m.next = 0; m.phase = "schichten"; m.fire = false;
    if (by) {
      s.remember(by, T.harvestMem(coal));
      if (!this.firsts.coal) { this.firsts.coal = this.day(); s.addChron("event", T.harvestFirst(by.info.name, coal), [by.info.id], 0); }
      else s.story(`kohle:${by.info.id}`, 25, "misc", T.harvestAgain(by.info.name, coal), [by.info.id], 0);
    }
    if (m.wood >= STACK && this.goods.holzkohle < CAP.holzkohle && by) this.ignite(by);
  }

  private mineTask(a: Agent, dur: number, left: number): Task | undefined {
    const s = this.s, r = this.r, p = this.pit;
    if (!p || !this.pitOpen || left < 45) return undefined;
    const { outside } = s.taskHelpers(a);
    const mouth = { x: p.mx, y: p.my };
    const sm = this.smithyB();
    if (sm && this.goods.erz >= 3 && r.chance(0.15)) {
      return { kind: "work", activity: "working", duration: r.range(10, 20), intentWalk: T.oreCarryWalk, intentDo: T.oreCarryDo, dest: sm.door, enter: sm.id, carryWalk: "ore" };
    }
    if (this.goods.erz >= CAP.erz) {
      return outside(this.ring(mouth, 0, 1), "working", dur, T.oreFullWalk, T.oreFullDo, { kind: "work", carryWalk: "tools" });
    }
    return outside(this.ring(mouth, 0, 1), "working", dur, T.oreWalk(T.pitRef(p.name)), r.pick(s.schacht.doing() ?? T.oreDo), { kind: "work", carryWalk: "tools", carryDo: "ore",
      onDone: (x) => {
        const sk = x.life?.skill ?? 0.3;
        const ore = dur / 60 * ORE_PER_HOUR * s.schacht.ore() /* [Deep mine] */ * s.maschine.ore() /* [Steam] */ * s.eisenbahn.ore() /* [Railway] */ * this.toolMult(x) * (0.8 + sk * 0.4);
        this.add("erz", ore); this.cnt("ore", ore);
        this.wear(x, 0.002);
        if (x.life) x.life.skill = clamp(sk + 0.002);
        x.needs.energy = clamp(x.needs.energy - 0.07); // hard, tiring work
        if (r.chance(0.0035 * dur / 100)) this.accident(x);
        else if (!this.firsts.ore) { this.firsts.ore = this.day(); s.addChron("event", T.oreFirst(x.info.name, T.pitRef(p.name)), [x.info.id], 0); }
      } });
  }

  private accident(a: Agent) {
    const s = this.s, r = this.r;
    const dr = s.drama as unknown as { injured?: Record<string, number> };
    if (dr.injured) dr.injured[a.info.id] = s.T + r.int(3, 8) * MINUTES_PER_DAY;
    s.setEmotion(a, "fear", 0.85);
    a.mood = Math.max(-1, a.mood - 0.3);
    s.remember(a, T.accidentMem);
    this.cnt("accidents");
    for (const f of s.friendsOf(a, 3)) s.setEmotion(f, "fear", 0.4);
    s.story(`grubenunglueck:${a.info.id}`, 20, "event", T.accidentStory(a.info.name, a.info.sex), [a.info.id], 3);
  }

  private smithTask(a: Agent, wp: Building, dur: number): Task | undefined {
    const s = this.s, r = this.r, g = this.goods;
    if (wp.kind !== "smithy") return undefined;
    const { inside, outside } = s.taskHelpers(a);
    // 1) smelting: ore + charcoal → iron (bloomery, then the bloom is hammered out)
    if (g.erz >= SMELT.erz && g.holzkohle >= SMELT.holzkohle + 1 && g.eisen < CAP.eisen && r.chance(0.7)) {
      const ofen = s.buildings.find((b) => b.kind === "smelter"); // [Transport] the smelting furnace beside the smithy (visible work outside)
      const at = (intentWalk: string, intentDo: string, extra: Parameters<typeof inside>[5]) => ofen ? outside([ofen.door], "working", dur, T.smeltWalkFurnace, intentDo, extra) : inside(wp, "working", dur, intentWalk, intentDo, extra);
      return at(T.smeltWalkForge, T.smeltDo, { kind: "work",
        onDone: (x) => {
          if (g.erz < SMELT.erz || g.holzkohle < SMELT.holzkohle) return;
          this.add("erz", -SMELT.erz); this.add("holzkohle", -SMELT.holzkohle); this.add("eisen", 1); this.cnt("iron");
          if (!this.firsts.iron) { this.firsts.iron = this.day(); s.addChron("discovery", T.ironFirst(x.info.name), [x.info.id], 4); s.setEmotion(x, "joy", 0.8); }
        } });
    }
    // 2) forging from iron
    const prod = g.eisen >= 1 && g.holzkohle >= FORGE_COAL ? this.wantProduct() : undefined;
    if (prod) {
      const hard = prod === "werkzeug" && this.hardened();
      const what = prod === "werkzeug" ? (hard ? T.forgeToolsHard : T.forgeTools) : prod === "naegel" ? T.forgeNails : T.forgeSpears;
      return inside(wp, "working", dur, T.anvilWalk, what, { kind: "work",
        onDone: (x) => {
          if (g.eisen < 1) return;
          this.add("eisen", -1); this.add("holzkohle", -FORGE_COAL);
          if (prod === "werkzeug") { this.add("werkzeug", 1); this.cnt("tools"); if (hard && !this.firsts.hard) { this.firsts.hard = this.day(); s.addChron("discovery", T.hardFirst(x.info.name), [x.info.id], 3); } }
          else if (prod === "naegel") { this.add("naegel", NAILS_PER_IRON); this.cnt("nails", NAILS_PER_IRON); if (this.short.naegel && g.naegel >= this.short.naegel) delete this.short.naegel; }
          else { this.add("spiesse", SPEARS_PER_IRON); this.cnt("spears", SPEARS_PER_IRON); if (!this.firsts.spear) { this.firsts.spear = this.day(); s.story("spiesse", 30, "misc", T.spearsFirst(x.info.name), [x.info.id], 2); } }
          if (x.life) x.life.skill = clamp(x.life.skill + 0.002);
        } });
    }
    // 3) no iron: mend the most worn tool in the village (cannot make it new)
    const worn = s.living().filter((x) => TOOL_USERS.includes(x.info.job) && this.tool(x) < 0.45).sort((p, q) => this.tool(p) - this.tool(q))[0];
    if (worn && r.chance(0.6)) {
      return inside(wp, "working", Math.min(dur, r.range(45, 80)), T.mendWalk, T.mend(s.first(worn), T.tools[worn.info.job] ?? T.defaultTool), { kind: "work",
        onDone: (x) => {
          if (!worn.alive) return;
          this.tools[worn.info.id] = Math.min(0.55, this.tool(worn) + 0.15);
          const fee = Math.min(worn.coins, 1); worn.coins -= fee; x.coins += fee;
          this.cnt("repairs");
        } });
    }
    return undefined;
  }

  private wolvesNow() { const dr = this.s.drama as unknown as { wolvesUntil?: number }; return (dr.wolvesUntil ?? 0) > this.s.T; }

  /** what the smith forges next: open orders, wolves, nails for building, a small stock */
  private wantProduct(): "werkzeug" | "naegel" | "spiesse" | undefined {
    const g = this.goods;
    if (this.orders.length > g.werkzeug && g.werkzeug < CAP.werkzeug) return "werkzeug";
    if (this.wolvesNow() && g.spiesse < 10) return "spiesse";
    if ((this.short.naegel ?? 0) > g.naegel || g.naegel < 200) return "naegel";
    if (g.werkzeug < 2) return "werkzeug";
    if (g.spiesse < 4) return "spiesse";
    if (g.naegel < 400) return "naegel";
    if (g.werkzeug < 3) return "werkzeug";
    return undefined;
  }

  // ------------------------------------------------------------ daily
  daily() {
    this.register();
    this.dailyMeiler();
    this.dailyTools();
    this.dailyStaff();
    this.dailyMotions();
    this.dailyTrade();
    this.viewCache = undefined;
  }

  private dailyMeiler() {
    const s = this.s, r = this.r, m = this.meiler;
    if (!m) return;
    if (m.phase === "brennt") {
      // fire risk tonight: is somebody watching right now (midnight)?
      const watched = s.living().some((a) => a.info.job === "charcoaler" && a.task?.kind === "meilerwache");
      this.cnt(watched ? "nightsWatched" : "nightsUnwatched");
      if (!m.fire && r.chance(watched ? FIRE_RISK.watched : FIRE_RISK.unwatched)) {
        m.fire = true;
        this.cnt("meilerFires");
        const k = this.workers("charcoaler");
        const who = k.length ? r.pick(k) : undefined;
        if (who) { s.setEmotion(who, watched ? "fear" : "shame", 0.8); s.remember(who, watched ? T.fireMemWatched : T.fireMemUnwatched); }
        s.addChron("event", watched
          ? T.fireWatched(who?.info.name)
          : T.fireUnwatched, who ? [who.info.id] : [], 0);
        if (!watched) for (const a of s.living().filter((x) => x.info.temperament.anxiety > 0.6)) s.setEmotion(a, "fear", 0.4);
      }
      if (s.T >= m.end || m.fire) { m.phase = "kuehlt"; m.end = s.T + MINUTES_PER_DAY; }
    } else if (m.phase === "kuehlt" && s.T >= m.end + 3 * MINUTES_PER_DAY && !this.workers("charcoaler").length) {
      this.harvest(); // nobody to open it: the woodcutters do it
    } else if (m.phase === "schichten" && m.wood >= STACK && this.goods.holzkohle < CAP.holzkohle) {
      const k = this.workers("charcoaler")[0];
      if (k) this.ignite(k);
    }
  }

  private dailyTools() {
    const s = this.s, r = this.r, d = this.day();
    const working = !s.isSunday();
    const users = s.living().filter((a) => TOOL_USERS.includes(a.info.job) && s.age(a) >= 14);
    for (const a of users) {
      if (working) this.wear(a, WEAR * r.range(0.6, 1.4) * (this.s.entw?.mult("werkzeug") ?? 1)); // [Development] Lederriemen, Hemmrad
      if (this.tool(a) < 0.3 && !this.orders.includes(a.info.id)) {
        this.orders.push(a.info.id);
        this.cnt("orders");
        s.story(`werkzeugbitte:${a.info.id}`, 40, "misc", T.toolRequest(a.info.name, T.newTool(a.info.job), r.pick(T.toolReasons)), [a.info.id], 2);
      }
    }
    // hand out tools: orders first, then the most worn
    this.orders = this.orders.filter((id) => { const a = s.agents.get(id); return !!a?.alive && TOOL_USERS.includes(a.info.job); });
    const queue = [...this.orders.map((id) => s.agents.get(id)!), ...users.filter((a) => !this.orders.includes(a.info.id) && this.tool(a) < 0.45).sort((p, q) => this.tool(p) - this.tool(q))];
    const smiths = this.workers("smith");
    let given = 0;
    for (const a of queue) {
      if (this.goods.werkzeug < 1 || given >= 3) break;
      if (!this.orders.includes(a.info.id) && this.goods.werkzeug < 2) break; // keep one for orders
      this.add("werkzeug", -1); given++;
      const hard = this.hardened();
      this.tools[a.info.id] = hard ? 1.15 : 1;
      if (hard) this.hard.add(a.info.id); else this.hard.delete(a.info.id);
      this.orders = this.orders.filter((id) => id !== a.info.id);
      const sm = smiths.length ? r.pick(smiths) : undefined;
      const price = Math.min(a.coins, TOOL_PRICE);
      a.coins -= price; if (sm) sm.coins += price; else s.treasury += price;
      this.cnt("toolsGiven");
      s.remember(a, T.toolGotMem(T.newTool(a.info.job), sm?.info.name));
      s.setEmotion(a, "joy", 0.4);
      if (sm) s.setRel(a, sm, (a.rel[sm.info.id] ?? 0) + 0.03);
      s.story(`neuwerkzeug:${a.info.id}`, 30, "misc", T.toolGivenStory(a.info.name, hard, sm?.info.name, a.info.job), [a.info.id, ...(sm ? [sm.info.id] : [])], 2);
    }
    // forget tools of the dead / of people who no longer use them
    if (d % 30 === 0) for (const id of Object.keys(this.tools)) { const a = s.agents.get(id); if (!a?.alive) { delete this.tools[id]; this.hard.delete(id); } }
  }

  // ------------------------------------------------------------ staffing (charcoal burners, miners)
  private talent(a: Agent, job: Job): number {
    const t = a.info.temperament;
    if (job === "charcoaler") return (1 - t.sociability) * 0.6 + (1 - t.anxiety) * 0.3 + (a.info.job === "woodcutter" ? 0.4 : 0);
    return (1 - t.anxiety) * 0.5 + t.stubbornness * 0.4 + (a.info.sex === "m" ? 0.1 : 0);
  }
  private targets(): { charcoaler: number; miner: number } {
    const s = this.s, g = this.goods;
    const adults = s.living().filter((a) => s.age(a) >= 16).length;
    const k = this.meiler ? 1 + (g.holzkohle < 8 && adults >= 28 && this.pitOpen ? 1 : 0) : 0;
    const m = this.pitOpen ? 1 + (g.erz < 4 && g.holzkohle >= 8 && adults >= 28 ? 1 : 0) : 0;
    return { charcoaler: k, miner: m ? m + s.schacht.men() : 0 }; // [Deep mine]
  }
  private dailyStaff() {
    const s = this.s, r = this.r, d = this.day();
    // hard times: the new workers go back to the fields (miners first)
    if (!this.reserveOK() && s.land.ration > 0) {
      const back = [...this.workers("miner"), ...this.workers("charcoaler")].slice(0, 1);
      for (const a of back) this.release(a, T.whyProvisions);
      if (back.length) this.freezeUntil = d + 30;
      return;
    }
    if (d < this.freezeUntil) return;
    const want = this.targets();
    for (const job of ["charcoaler", "miner"] as const) {
      const have = this.workers(job);
      if (have.length > want[job] && d - this.lastHire > 20 && (job === "miner" ? this.goods.erz > 20 : this.goods.holzkohle > 30)) {
        this.release(have[have.length - 1]!, job === "miner" ? T.whyOre : T.whyCoal);
        this.lastHire = d;
        return;
      }
    }
    if (d - this.lastHire < (this.workers("charcoaler").length + this.workers("miner").length ? 8 : 2)) return;
    const gap = (j: "charcoaler" | "miner") => (want[j] ? (want[j] - this.workers(j).length) / want[j] : 0);
    const job = (["charcoaler", "miner"] as const).filter((j) => gap(j) > 0).sort((p, q) => gap(q) - gap(p))[0]; // an empty post first
    if (!job) return;
    const living = s.living(), pop = living.length;
    const count = (j: Job) => living.filter((x) => x.info.job === j).length;
    const spare: Partial<Record<Job, number>> = { woodcutter: count("woodcutter") - 2, farmer: count("farmer") - Math.ceil(pop * 0.18), merchant: count("merchant") - 2, weaver: count("weaver") - 1 };
    const cands = living.filter((a) => {
      const age = s.age(a), sp = spare[a.info.job];
      if (age < 17 || age > 50 || !sp || sp <= 0 || a.life?.apprentice || this.asking.has(a.info.id)) return false;
      if ((this.declined[a.info.id] ?? -999) > d - 60) return false;
      const dr = s.drama as unknown as { injured?: Record<string, number> };
      return !dr.injured?.[a.info.id];
    }).map((a) => ({ a, v: this.talent(a, job) + r.range(0, 0.3) })).sort((p, q) => q.v - p.v);
    if (!cands.length) return;
    const { a, v } = cands[0]!;
    this.lastHire = d;
    const site = job === "charcoaler" ? T.askSiteCoal : T.askSitePit(T.pitRef(this.pit?.name ?? T.pitFallback));
    const apply = (yes: boolean) => {
      this.asking.delete(a.info.id);
      if (!a.alive || this.workers(job).length >= this.targets()[job]) return;
      if (!yes) { this.declined[a.info.id] = this.day(); this.cnt("declined"); return; }
      this.hire(a, job);
    };
    if (s.ai) {
      this.asking.add(a.info.id);
      const old = this.jn(a);
      s.ai.chooseLater(a, T.askPrompt(job, a.info.sex, site, a.info.name, old),
        { ja: T.askYes(this.jn(a, job), job), nein: T.askNo(old) },
        (k) => apply(k === undefined ? r.chance(clamp(v, 0.15, 0.85)) : k === "ja"));
      return;
    }
    apply(r.chance(clamp(v, 0.15, 0.85)));
  }
  private hire(a: Agent, job: "charcoaler" | "miner") {
    const s = this.s;
    this.prev[a.info.id] = a.info.job;
    const old = this.jn(a);
    s.setJob(a, job);
    const hat = s.makeLook(job, a.info.sex).hat;
    if (hat) a.info.look.hat = hat; else delete a.info.look.hat;
    this.tools[a.info.id] = Math.max(this.tool(a), 0.6);
    this.cnt("hired:" + job);
    s.remember(a, T.hireMem(job));
    s.addChron("misc", job === "charcoaler"
      ? T.hireChronCoal(a.info.name, old, this.jn(a, job))
      : T.hireChronMine(a.info.name, old, this.jn(a, job), T.pitRef(this.pit?.name ?? T.pitFallback)), [a.info.id], 0);
  }
  private release(a: Agent, why: string) {
    const s = this.s;
    const job = this.prev[a.info.id] ?? "farmer";
    delete this.prev[a.info.id];
    const old = this.jn(a);
    s.setJob(a, job);
    const hat = s.makeLook(job, a.info.sex).hat;
    if (hat) a.info.look.hat = hat; else delete a.info.look.hat;
    this.cnt("released");
    s.remember(a, T.releaseMem(old));
    s.story(`zurueck:${a.info.id}`, 30, "misc", T.releaseStory(why, a.info.name, old, this.jn(a)), [a.info.id], 0);
  }

  // ------------------------------------------------------------ council motions (drama village council)
  private dr() { return this.s.drama as unknown as { extMotions?: Record<string, unknown>; motion?: (q: unknown) => void; hasMotion?: (e: string, k?: string) => boolean }; }
  private avgTool() {
    const u = this.s.living().filter((a) => TOOL_USERS.includes(a.info.job) && this.s.age(a) >= 14);
    return u.length ? u.reduce((x, a) => x + this.tool(a), 0) / u.length : 1;
  }
  private register() {
    const dr = this.dr();
    if (this.registered || !dr?.extMotions) return;
    this.registered = true;
    const sm = this;
    const smithLean = (a: Agent) => (a.info.job === "smith" ? 0.45 : 0) + (sm.tools[a.info.id] !== undefined && sm.tool(a) < 0.4 ? 0.2 : 0);
    dr.extMotions["smithy_meiler"] = {
      text: () => T.motionMeiler(COST.meiler, Math.round(sm.avgTool() * 100), Math.round(sm.s.treasury)),
      lean: (a: Agent) => 0.12 + smithLean(a) + (a.info.job === "woodcutter" || a.info.job === "farmer" ? 0.15 : 0) + (a.beliefs.Neues ?? 0) * 0.2 - a.info.temperament.anxiety * 0.15,
      apply: (_q: unknown, pass: boolean) => {
        if (!pass) { sm.rejected["meiler"] = sm.day(); return ""; }
        return sm.buildMeiler();
      },
    };
    dr.extMotions["smithy_grube"] = {
      text: () => T.motionGrube(COST.grube, Math.round(sm.s.treasury)),
      lean: (a: Agent) => 0.08 + smithLean(a) + (a.beliefs.Neues ?? 0) * 0.25 + (a.beliefs.Obrigkeit ?? 0) * 0.05 - a.info.temperament.anxiety * 0.2,
      apply: (_q: unknown, pass: boolean) => {
        if (!pass) { sm.rejected["grube"] = sm.day(); return ""; }
        return sm.openPit();
      },
    };
  }
  private motion(kind: "meiler" | "grube", by?: Agent) {
    const dr = this.dr(), ext = "smithy_" + kind;
    if (!dr?.motion || !dr.extMotions?.[ext] || dr.hasMotion?.(ext)) return;
    dr.motion({ kind: "ext", ext, prio: this.goods.eisen < 1 ? 4 : 3, ...(by ? { by: by.info.id } : {}) });
    this.asked[kind] = this.day();
    this.cnt("motions");
    if (by) this.s.story(`antrag:${kind}`, 30, "misc", kind === "meiler"
      ? T.motionMeilerStory(by.info.name)
      : T.motionGrubeStory(by.info.name), [by.info.id], 0);
  }
  private dailyMotions() {
    const s = this.s, d = this.day();
    const smith = this.workers("smith").sort((p, q) => (q.life?.skill ?? 0) - (p.life?.skill ?? 0))[0];
    const recent = (k: string) => d - (this.asked[k] ?? -999) < 10 || d - (this.rejected[k] ?? -999) < 45;
    if (!this.meiler && !recent("meiler") && s.treasury >= COST.meiler && (this.goods.holzkohle < 10 || this.avgTool() < 0.6)) this.motion("meiler", smith);
    else if (this.meiler && !this.pitOpen && !recent("grube") && s.treasury >= COST.grube && this.goods.eisen < 6 && d - (this.asked["meiler"] ?? -999) >= 8) this.motion("grube", smith);
  }
  buildMeiler(): string {
    const s = this.s;
    if (this.meiler) return "";
    const site = this.meilerSite ?? this.findMeilerSite();
    if (!site) return "";
    this.meilerSite = site;
    s.treasury = Math.max(0, s.treasury - COST.meiler);
    this.meiler = { x: site.x, y: site.y, phase: "schichten", wood: 0, next: 0, end: 0, burns: 0 };
    this.cnt("built:meiler");
    this.lastHire = -99;
    return T.meilerBuilt;
  }
  openPit(): string {
    const s = this.s;
    if (this.pitOpen) return "";
    const p = this.pit ?? this.findPit();
    if (!p) return "";
    this.pit = p; this.pitOpen = true;
    s.treasury = Math.max(0, s.treasury - COST.grube);
    this.cnt("built:grube");
    this.lastHire = -99;
    return T.pitOpened(T.pitRef(p.name));
  }

  /** surplus goes to travelling traders; keeps the stocks bounded */
  private dailyTrade() {
    const s = this.s, g = this.goods, d = this.day();
    const smith = this.workers("smith")[0];
    // no own iron yet: a merchant brings a little, expensive iron from the town
    const merchant = this.workers("merchant")[0];
    if (g.eisen < 1 && g.erz < SMELT.erz && merchant && smith && d % 6 === 0) {
      const price = IMPORT_PRICE * 2;
      const pay = Math.min(price, smith.coins * 0.5 + s.treasury * 0.02);
      if (pay >= price * 0.8) {
        const fromSmith = Math.min(smith.coins * 0.5, pay); smith.coins -= fromSmith; s.treasury -= pay - fromSmith; merchant.coins += pay * 0.3;
        this.add("eisen", 2); this.cnt("importIron", 2); this.cnt("importTaler", pay);
        s.story("eisenkauf", 45, "misc", T.ironImport(merchant.info.name, smith.info.name), [merchant.info.id, smith.info.id], 0);
      }
    }
    const sell = (good: Good, n: number, price: number) => { this.add(good, -n); if (smith) smith.coins += price * 0.7; s.treasury += price * 0.3; this.cnt("sold:" + good, n); };
    if (g.werkzeug > CAP.werkzeug) sell("werkzeug", g.werkzeug - CAP.werkzeug, 5);
    if (g.naegel > CAP.naegel) sell("naegel", g.naegel - CAP.naegel, 3);
    if (g.spiesse > CAP.spiesse) sell("spiesse", g.spiesse - CAP.spiesse, 2);
    if (g.erz > CAP.erz * 1.5) this.add("erz", -(g.erz - CAP.erz * 1.5));
    if (g.holzkohle > CAP.holzkohle * 1.3) this.add("holzkohle", -(g.holzkohle - CAP.holzkohle * 1.3));
  }

  // ------------------------------------------------------------ views
  view(): SmithyView {
    const s = this.s;
    if (this.viewCache && s.T - this.viewAt < 10) return this.viewCache;
    this.viewAt = s.T;
    const m = this.meiler, p = this.pit;
    const sb = this.smithyB();
    const h = s.hour();
    const forging = !!sb && h > 6 && h < 18 && s.living().some((a) => a.info.job === "smith" && a.inside === sb.id && a.phase === "do" && a.task?.activity === "working");
    const smelting = s.living().some((a) => a.info.job === "smith" && a.phase === "do" && !!a.task?.intentDo?.startsWith(T.smeltDo)); // [Transport] smelting furnace glow
    const users = s.living().filter((a) => TOOL_USERS.includes(a.info.job) && s.age(a) >= 14);
    this.viewCache = {
      goods: { holzkohle: Math.floor(this.goods.holzkohle), erz: Math.floor(this.goods.erz), eisen: Math.floor(this.goods.eisen), werkzeug: Math.floor(this.goods.werkzeug), naegel: Math.floor(this.goods.naegel), spiesse: Math.floor(this.goods.spiesse) },
      ...(m ? { meiler: { x: m.x, y: m.y, phase: m.phase, wood: Math.round(m.wood), ...(m.phase === "brennt" ? { days: Math.max(0, Math.ceil((m.end - s.T) / MINUTES_PER_DAY)) } : {}), ...(m.fire ? { fire: true } : {}) } } : {}),
      ...(p && this.pitOpen ? { pit: { x: p.x, y: p.y, mx: p.mx, my: p.my, name: p.name } } : {}),
      charcoalers: this.workers("charcoaler").length, miners: this.workers("miner").length, smiths: this.workers("smith").length,
      avgTool: Math.round(this.avgTool() * 100) / 100,
      worn: users.filter((a) => this.tool(a) < 0.3).length,
      orders: this.orders.length,
      ...(this.hardened() ? { hardened: true } : {}),
      ...(forging ? { forging: true } : {}),
      ...(smelting ? { smelting: true } : {}), // [Transport]
    };
    return this.viewCache;
  }

  detail(a: Agent): { werkzeug?: { q: number; text: string } } {
    if (!TOOL_USERS.includes(a.info.job) || this.s.age(a) < 14) return {};
    const q = this.tool(a), hard = this.hard.has(a.info.id);
    const name = T.tools[a.info.job] ?? T.defaultToolName;
    const state = q >= 0.95 ? T.toolState.new : q >= 0.6 ? T.toolState.good : q >= 0.3 ? T.toolState.worn : T.toolState.wornOut;
    const order = this.orders.includes(a.info.id) ? T.toolOrdered : "";
    return { werkzeug: { q: Math.round(q * 100) / 100, text: `${name}: ${state}${hard ? T.toolHardened : ""}${order}` } };
  }

  debugStats(): string {
    const g = this.goods, m = this.meiler;
    return `goods ${GOODS.map((k) => `${k}=${Math.floor(g[k])}`).join(" ")} | meiler ${m ? `${m.phase} wood=${Math.round(m.wood)} burns=${m.burns}` : "-"} pit=${this.pitOpen} | K=${this.workers("charcoaler").length} M=${this.workers("miner").length} S=${this.workers("smith").length} | tool=${this.avgTool().toFixed(2)} orders=${this.orders.length}`;
  }
}
