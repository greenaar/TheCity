// TheCity — [Housing]: households & living space, housing levels, real building sites, population regulation.
//
// • Every dwelling has a level (Building.stufe): 1 hut, 2 timber-frame house, 3 burgher house (two storeys),
//   4 town house (three storeys, several households). The level decides the places (Building.capacity).
//   Higher levels need supplies (bread, church, market, school, cloth, tavern, well, healer, night watch);
//   if they are missing for long and the house decays, the level drops again. Missing supplies lower the mood at level ≥ 3.
// • Households: couples + their children; further couples, lodgers at the inn and grown children in full houses
//   need room. First people are rehoused (empty house, a room with relatives), otherwise the family decides
//   (Jeff via AIBrain.chooseLater, rules as fallback): build a hut, build a timber-frame house, ask the village council for help,
//   wait or move away.
// • Building sites (BuildingKind "baustelle" for new buildings, Building.construction 0..1 for extending/renovating a house):
//   family, friends, neighbours and carpenters (woodcutters) visibly work there; material comes from the village store
//   (s.economy?.has/take) or is paid for with coins. When the house is done the family moves in.
// • Regulation: births depend on room, food per head, land per head, number of children and age; whoever gets no room
//   eventually moves away; immigration stays away while it is tight.
// Hooks in shared files are marked with [Housing].
import type { Building } from "../shared/protocol.ts";
import { clamp } from "./rng.ts";
import { astar } from "./astar.ts";
import type { Agent, Sim } from "./sim.ts";
import { houseFamily, houseName, newHouseName } from "./world.ts";
import { T } from "./text/wohnen.ts";
import { T as ST } from "./text/sim.ts";

type Stufe = 1 | 2 | 3 | 4;
interface Pt { x: number; y: number }

export const STUFE_NAME = T.stufe as Record<Stufe, string>;
const CAP: Record<Stufe, number> = { 1: 5, 2: 7, 3: 9, 4: 14 };

/** supply needs per stufe (cumulative) */
const NEED_LABEL = T.needs;
const NEEDS: Record<Stufe, string[]> = {
  1: [], 2: ["brot", "kirche"], 3: ["brot", "kirche", "markt", "schule", "tuch", "wirtshaus"],
  4: ["brot", "kirche", "markt", "schule", "tuch", "wirtshaus", "brunnen", "heiler", "ordnung"],
};

type Art = "neubau" | "ausbau" | "renovierung";
/** materials per job (goods names of server/economy.ts). [Materials] A hut is wood and thatch, a timber-frame house wood and
 *  stone, burgher and town house stone and clay tile; `harm` = how much of the house a repair has to replace (1 = usual) */
export function materials(art: Art, ziel: Stufe, harm = 1): Record<string, number> {
  if (art === "renovierung") {
    const m: Record<string, number> = ziel === 1 ? { holz: 20, bretter: 5, naegel: 10 } : ziel === 2 ? { holz: 10, bretter: 15, stein: 10, naegel: 30 } : { ziegel: 25, stein: 10, bretter: 10, kalk: 5, naegel: 20 };
    return Object.fromEntries(Object.entries(m).map(([g, n]) => [g, Math.max(1, Math.round(n * harm))]));
  }
  if (art === "neubau") return ziel === 1 ? { holz: 40 } : { holz: 20, bretter: 40, stein: 30, naegel: 60 };
  if (ziel === 2) return { bretter: 30, stein: 40, naegel: 50 };
  if (ziel === 3) return { stein: 30, ziegel: 60, kalk: 20, glas: 8, bretter: 20 };
  return { stein: 40, ziegel: 120, kalk: 40, glas: 16, naegel: 120, bretter: 30 };
}
/** builder-minutes: every piece of material has to be worked, so a big change takes long and a small one is quickly done */
const WORK: Record<string, number> = { holz: 20, bretter: 24, stein: 22, naegel: 1.5, ziegel: 16, kalk: 12, glas: 25, eisen: 20 };
export const workOf = (m: Record<string, number>) => Math.round(100 + Object.entries(m).reduce((s, [g, n]) => s + (WORK[g] ?? 15) * n, 0));
/** how much a repair has to replace, from the state of the house: 0.5 for one that is only worn … 1.6 for a ruin */
const harmOf = (b: Building) => clamp((1 - (b.look?.condition ?? 1)) / 0.6, 0.5, 1.6);
/** fallback prices (coins) when a good has to be bought outside or there is no village store */
const PRICE: Record<string, number> = { holz: 0.8, bretter: 1.8, stein: 1, naegel: 0.15, ziegel: 1.4, kalk: 1.6, glas: 6, eisen: 4 };
const GOOD_LABEL = T.goods;
const costOf = (m: Record<string, number>) => Math.round(Object.entries(m).reduce((s, [g, n]) => s + (PRICE[g] ?? 1) * n, 0));

interface Economy { has?(good: string, n: number): boolean; take?(good: string, n: number): unknown; need?(good: string, n: number): void }

export interface WohnSite {
  id: string;              // building id (new "baustelle" building or the house being improved)
  art: Art;
  ziel: Stufe;
  progress: number;        // 0..1
  work: number;            // builder-minutes for 1.0
  mat: Record<string, number>;
  got: Record<string, number>;
  payer: "familie" | "dorfrat";
  /** head of the household that moves in / pays */
  owner?: string;
  family: string[];
  name: string;            // future house name
  started: number;         // day
  /** days the site waited for missing material */
  stall: number;
  /** what the site is waiting for right now (localized text) */
  wait?: string;
  lastSent?: number;
}

export interface WohnenSave {
  v: 1;
  sites: WohnSite[];
  unmet: Record<string, number>;
  nextAsk: Record<string, number>;
  nextUp: Record<string, number>;
  waiting: Record<string, number>;
  lastLeave: number;
  cnt: Record<string, number>;
}

interface Unit { head: Agent; members: Agent[]; from: Building; why: "paar" | "gast" | "erwachsen" | "eng" }

/** [Homes] share of the price a family must have saved before it asks the council for the rest */
const LOAN_OWN = 0.12;
export class Wohnen {
  sites: WohnSite[] = [];
  /** house id → days with unmet supply needs */
  unmet: Record<string, number> = {};
  /** unit head id → next day the household decides again */
  nextAsk: Record<string, number> = {};
  /** house id → next upgrade decision day */
  nextUp: Record<string, number> = {};
  /** unit head id → day they first lacked a home of their own */
  waiting: Record<string, number> = {};
  lastLeave = -999;
  cnt: Record<string, number> = {};
  /** agent id → mood malus (recomputed daily) */
  private malus = new Map<string, number>();
  private crowdHz = new Map<string, number>();
  private units: Unit[] = [];
  private needCache = new Map<string, string[]>();
  private sentKey = new Map<string, string>();

  constructor(private s: Sim) {}

  private get r() { return this.s.rng; }
  private day() { return this.s.dayAbs(); }
  private econ(): Economy | undefined { return (this.s as unknown as { economy?: Economy }).economy; }
  private c(k: string, n = 1) { this.cnt[k] = (this.cnt[k] ?? 0) + n; }
  private sur(a: Agent) { return a.info.name.split(" ").slice(1).join(" "); }

  // ------------------------------------------------------------ houses & capacity
  houses(): Building[] { return this.s.buildings.filter((b) => b.kind === "house"); }
  private burned(id: string) { return !!((this.s as unknown as { drama?: { burned?: Record<string, unknown> } }).drama?.burned?.[id]); }
  res(b: Building): Agent[] { return (b.residents ?? []).map((id) => this.s.agents.get(id)).filter((a): a is Agent => !!a?.alive); }
  stufe(b: Building): Stufe { return (b.stufe ?? this.initialStufe(b)) as Stufe; }
  capacity(b: Building): number {
    if (b.kind !== "house" || this.burned(b.id)) return 0;
    const st = this.stufe(b);
    let c = CAP[st] + (b.look?.annex?.includes("anbau") ? 1 : 0);
    if ((b.look?.condition ?? 1) < 0.3) c -= 1;
    return c;
  }
  totalCapacity() { return this.houses().reduce((n, b) => n + this.capacity(b), 0); }
  /** village-wide crowding: residents / places */
  pressure() { const cap = this.totalCapacity(); return cap ? this.s.living().length / cap : 2; }
  crowded() { return this.pressure() > 0.92 || this.units.length > this.sites.length + 2; }

  private initialStufe(b: Building): Stufe {
    const L = b.look;
    if (L) return L.tier === 0 ? 1 : L.tier === 1 ? (L.floors === 2 ? 3 : 2) : L.tier === 2 ? (L.floors === 2 ? 3 : 2) : 3;
    // fresh world: by household wealth (mostly huts and simple framework houses)
    const res = this.res(b);
    const coins = res.reduce((n, a) => n + a.coins, 0);
    if (!res.length) return 1;
    if (res.every((a) => a.info.job === "elder")) return 1;
    return coins > 45 || res.length >= 5 ? 2 : (this.hash(b.id) % 3 === 0 ? 2 : 1);
  }
  private hash(s: string) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

  /** make the look match the stufe (tier, storeys); keeps the household's renovations */
  private applyLook(b: Building) {
    const st = this.stufe(b);
    const tier = (st - 1) as 0 | 1 | 2 | 3;
    if (!b.look) {
      b.look = { tier, family: houseFamily(b.name), built: 0, condition: Math.round((0.6 + (this.hash(b.id) % 35) / 100) * 100) / 100, log: [] };
    }
    b.look.tier = tier;
    if (st >= 3) b.look.floors = 2;
    else if (st === 1) b.look.floors = 1;
    if (st >= 3 && !b.look.roof) b.look.roof = "ziegel";
  }

  // ------------------------------------------------------------ supply needs
  private needMet(k: string, b: Building): boolean {
    const s = this.s, L = s.living();
    const job = (j: string) => L.some((a) => a.info.job === j);
    const near = (kind: string, d: number) => s.buildings.some((x) => (x.kind === kind || (kind === "church" && x.kind === "kapelle")) && x.construction === undefined && Math.hypot(x.door.x - b.door.x, x.door.y - b.door.y) <= d);
    switch (k) {
      case "brot": return (job("baker") || !!this.econ()?.has?.("brot", Math.ceil(L.length / 4))) && s.food / Math.max(1, L.length) >= 3;
      case "kirche": return near("church", 32);
      case "markt": return near("market", 60) && job("merchant");
      case "schule": return near("school", 60) && job("teacher");
      case "tuch": return job("weaver") || !!this.econ()?.has?.("tuch", 1);
      case "wirtshaus": return near("tavern", 60) && job("innkeeper");
      case "brunnen": return near("well", 16);
      case "heiler": return job("healer");
      case "ordnung": return job("watchman");
    }
    return true;
  }
  /** unmet needs of the house for a stufe (cached per day) */
  unmetFor(b: Building, st: Stufe): string[] {
    const key = `${b.id}:${st}:${this.day()}`;
    const c = this.needCache.get(key);
    if (c) return c;
    const out = NEEDS[st].filter((k) => !this.needMet(k, b));
    this.needCache.set(key, out);
    return out;
  }

  // ------------------------------------------------------------ hooks: mood, hazard, births
  moodMalus(a: Agent) { return this.malus.get(a.info.id) ?? 0; }
  hazardMult(a: Agent) { return this.crowdHz.get(a.info.id) ?? 1; }
  /** multiplier for the daily birth chance of a married woman */
  birthMult(f: Agent): number {
    const s = this.s;
    const home = s.bById.get(f.info.homeId);
    const L = s.living();
    const pop = L.length || 1;
    let m = 1;
    if (!home || home.kind !== "house") m *= 0.15;
    else {
      const occ = this.res(home).length, cap = this.capacity(home);
      m *= occ < cap - 1 ? 1.15 : occ < cap ? 0.6 : occ < cap + 2 ? 0.2 : 0.06;
    }
    const p = this.pressure();
    if (p > 1) m *= 0.4; else if (p > 0.9) m *= 0.75;
    const fpc = s.food / pop;
    m *= fpc < 4 ? 0.3 : fpc < 10 ? 0.7 : 1;
    const fph = s.land.feeds() / pop;
    m *= fph < 2.2 ? 0.15 : fph < 2.6 ? 0.4 : fph < 3 ? 0.8 : 1.15;
    const kids = L.filter((k) => k.info.parents.includes(f.info.id) && s.age(k) < 15).length;
    m *= [1.5, 1.25, 0.9, 0.5, 0.3][Math.min(4, kids)]!;
    const age = s.age(f);
    if (age > 38) m *= 0.5; else if (age > 35) m *= 0.8;
    return m;
  }
  /** land allows another household? (the village council gives no plots when the fields don't feed more people) */
  private landOk(extra: number) {
    const s = this.s;
    return s.land.feeds() / (s.living().length + extra) >= 2.5;
  }

  // ------------------------------------------------------------ households
  /** households that lack a home of their own */
  private findUnits(): Unit[] {
    const s = this.s, out: Unit[] = [];
    const taken = new Set<string>();
    const kidsOf = (a: Agent, sp: Agent | undefined, home: string) => s.living().filter((k) => k.info.homeId === home && s.age(k) < 18 && !k.spouse && (k.info.parents.includes(a.info.id) || (!!sp && k.info.parents.includes(sp.info.id))));
    const coupleUnit = (a: Agent, b: Building, why: Unit["why"]): Unit | undefined => {
      const sp = a.spouse ? s.agents.get(a.spouse) : undefined;
      const members = [a, ...(sp?.alive && sp.info.homeId === b.id ? [sp] : []), ...kidsOf(a, sp?.alive ? sp : undefined, b.id)];
      if (members.some((m) => taken.has(m.info.id))) return undefined;
      for (const m of members) taken.add(m.info.id);
      return { head: a, members, from: b, why };
    };
    for (const b of s.buildings) {
      if (b.kind === "baustelle" || this.burned(b.id)) continue; // fire victims: drama.ts rebuilds and rehouses them
      const res = this.res(b);
      if (!res.length) continue;
      if (b.kind !== "house") {
        // lodgers (tavern, other buildings): every adult household needs a home
        for (const a of res.filter((x) => s.age(x) >= 17).sort((p, q) => s.age(q) - s.age(p))) {
          if (taken.has(a.info.id)) continue;
          if (a.info.job === "priest" || a.info.job === "monk" || ["pilgrim", "peddler", "juggler", "philosopher", "mathematician", "mystic"].includes(a.info.job)) continue;
          const u = coupleUnit(a, b, "gast");
          if (u) out.push(u);
        }
        continue;
      }
      const cap = this.capacity(b);
      // couples in this house; the "main" couple is the oldest whose parents don't live here
      const wives = res.filter((x) => x.info.sex === "f" && x.spouse && s.agents.get(x.spouse)?.alive && s.agents.get(x.spouse)!.info.homeId === b.id);
      const couples = wives.map((f) => s.agents.get(f.spouse!)!).sort((p, q) => {
        const pp = p.info.parents.some((id) => res.some((r) => r.info.id === id)) ? 1 : 0, qp = q.info.parents.some((id) => res.some((r) => r.info.id === id)) ? 1 : 0;
        return pp - qp || s.age(q) - s.age(p);
      });
      for (const h of couples.slice(1)) { const u = coupleUnit(h, b, "paar"); if (u) out.push(u); }
      const occ = res.length;
      if (occ > cap) {
        // grown children (20+, unmarried) of a crowded house
        const grown = res.filter((x) => !x.spouse && s.age(x) >= 20 && s.age(x) < 45 && x.info.parents.some((p) => res.some((r) => r.info.id === p)) && !taken.has(x.info.id))
          .sort((p, q) => s.age(q) - s.age(p));
        let over = occ - cap;
        for (const g of grown) { if (over <= 0) break; taken.add(g.info.id); out.push({ head: g, members: [g], from: b, why: "erwachsen" }); over--; }
        // still too many: the main family itself feels it's too narrow (only one unit per house)
        if (over > 1 && couples[0] && !taken.has(couples[0].info.id) && couples.length === 1) {
          const u = coupleUnit(couples[0], b, "eng");
          if (u) out.push(u);
        }
      }
    }
    return out;
  }

  /** first try to rehouse without building: empty houses, rooms with relatives */
  private rehouse(units: Unit[]): Unit[] {
    const s = this.s, left: Unit[] = [];
    const occ = new Map<string, number>(this.houses().map((b) => [b.id, this.res(b).length]));
    const reserved = new Set(this.sites.filter((x) => x.art !== "neubau").map((x) => x.id));
    for (const u of units.sort((p, q) => q.members.length - p.members.length)) {
      const n = u.members.length;
      const empty = this.houses().find((b) => !this.burned(b.id) && !reserved.has(b.id) && (occ.get(b.id) ?? 0) === 0 && this.capacity(b) >= Math.min(n, 4)
        && (b.look?.condition ?? 1) >= 0.35);
      if (empty && u.why !== "eng") {
        this.moveUnit(u, empty);
        occ.set(empty.id, n); occ.set(u.from.id, (occ.get(u.from.id) ?? n) - n);
        s.story(`einzug:${empty.id}`, 20, "misc", T.moveInStory(this.names(u), n > 1, empty.name), [u.head.info.id], 0);
        this.c("rehoused");
        continue;
      }
      // singles / childless couples: a room with relatives or friends that have space
      if (n <= 2 && (u.why === "gast" || u.why === "erwachsen")) {
        const host = this.houses().filter((b) => b.id !== u.from.id && !this.burned(b.id) && (occ.get(b.id) ?? 0) + n <= this.capacity(b) - 1 && (occ.get(b.id) ?? 0) > 0)
          .map((b) => ({ b, w: Math.max(...this.res(b).map((o) => (u.head.rel[o.info.id] ?? 0) + (s.related(u.head, o) ? 0.5 : 0))) }))
          .filter((o) => o.w > 0.15).sort((p, q) => q.w - p.w)[0]?.b;
        if (host) {
          this.moveUnit(u, host);
          occ.set(host.id, (occ.get(host.id) ?? 0) + n); occ.set(u.from.id, (occ.get(u.from.id) ?? n) - n);
          for (const m of u.members) s.remember(m, T.roomMem(host.name));
          this.c("rooms");
          continue;
        }
      }
      // [Abandoned] better a ruin than no home: any empty house, whatever its state
      const ruin = u.why === "eng" ? undefined : this.houses().filter((b) => !this.burned(b.id) && !reserved.has(b.id) && (occ.get(b.id) ?? 0) === 0).sort((p, q) => (q.look?.condition ?? 1) - (p.look?.condition ?? 1))[0];
      if (ruin) { ruin.abandoned ??= this.day(); this.moveUnit(u, ruin); occ.set(ruin.id, n); occ.set(u.from.id, (occ.get(u.from.id) ?? n) - n); this.c("claimed"); continue; }
      left.push(u);
    }
    return left;
  }
  private names(u: Unit) {
    const s = this.s;
    if (u.members.length === 1) return u.head.info.name;
    const sp = u.members.find((m) => m.info.id === u.head.spouse);
    if (sp && u.members.length === 2) return T.namesPair(u.head.info.name, sp.info.name);
    return T.namesFamily(s.first(u.head), this.sur(u.head), u.head.info.sex);
  }
  private moveUnit(u: Unit, b: Building) {
    for (const m of u.members) { this.s.moveHome(m, b.id); delete this.waiting[m.info.id]; }
  }

  // ------------------------------------------------------------ daily
  daily() {
    const s = this.s, d = this.day();
    this.needCache.clear();
    for (const b of this.houses()) { if (b.stufe === undefined) { b.stufe = this.initialStufe(b); this.applyLook(b); } }
    // supply needs, crowding effects, quarrels, downgrades
    this.malus.clear(); this.crowdHz.clear();
    for (const b of this.houses()) {
      const res = this.res(b), st = this.stufe(b), cap = this.capacity(b);
      const miss = this.unmetFor(b, st);
      if (miss.length) this.unmet[b.id] = (this.unmet[b.id] ?? 0) + 1; else this.unmet[b.id] = Math.max(0, (this.unmet[b.id] ?? 0) - 2);
      const over = res.length - cap;
      const crowdM = over <= 0 ? 0 : clamp(0.05 + over * 0.04, 0, 0.35);
      const needM = st >= 3 ? Math.min(0.15, miss.length * 0.04) : 0;
      for (const a of res) {
        const m = crowdM + needM;
        if (m > 0) this.malus.set(a.info.id, m);
        if (over > 0) this.crowdHz.set(a.info.id, 1 + Math.min(0.6, over * 0.06));
      }
      if (over >= 2 && res.length >= 4 && this.r.chance(0.08 + over * 0.02)) this.quarrel(b, res);
      // downgrade: long unmet needs + poor condition, or a hut-like neglect
      if (st >= 2 && !this.sites.some((x) => x.id === b.id) && (this.unmet[b.id] ?? 0) > 120 && (b.look?.condition ?? 1) < 0.5 && this.r.chance(0.05)) {
        b.stufe = (st - 1) as Stufe; this.applyLook(b); this.unmet[b.id] = 30;
        this.c("downgrade");
        s.story(`abstieg:${b.id}`, 60, "misc", T.downgrade(b.name, st, miss.map((k) => NEED_LABEL[k]!)), res.slice(0, 2).map((a) => a.info.id), 0);
        if (b.look) (b.look.log ??= []).unshift({ y: s.year(), d: s.time().day, t: T.logDown(st - 1) });
      }
    }
    // households without a home of their own
    let units = this.rehouse(this.findUnits());
    this.units = units;
    for (const u of units) this.waiting[u.head.info.id] ??= d;
    const heads = new Set(units.map((u) => u.head.info.id));
    for (const id of Object.keys(this.waiting)) if (!heads.has(id)) delete this.waiting[id];
    // decisions (staggered)
    let asked = 0;
    for (const u of this.r.shuffle([...units])) {
      if (asked >= 3) break;
      const id = u.head.info.id;
      if ((this.nextAsk[id] ?? 0) > d || u.head.life?.asking) continue;
      if (this.sites.some((x) => x.owner === id || x.family.includes(id))) continue;
      this.nextAsk[id] = d + this.r.int(5, 10);
      asked++;
      this.decideUnit(u);
    }
    // upgrades of existing houses
    this.upgrades();
    // sites: stalls, outside purchases, abandon
    for (const site of [...this.sites]) this.siteDaily(site);
    // keep the client panel in sync (stufe, capacity, needs)
    for (const b of this.houses()) this.sync(b);
    units = [];
  }

  private quarrel(b: Building, res: Agent[]) {
    const s = this.s;
    const ad = res.filter((a) => s.age(a) >= 14);
    if (ad.length < 2) return;
    const a = this.r.pick(ad);
    const o = this.r.pick(ad.filter((x) => x !== a));
    s.setRel(a, o, (a.rel[o.info.id] ?? 0) - 0.06); s.setRel(o, a, (o.rel[a.info.id] ?? 0) - 0.04);
    s.setEmotion(a, "anger", 0.4);
    s.remember(a, T.quarrelMem(o.info.name, b.name));
    this.c("quarrels");
    const what = this.r.pick(T.quarrelWhat);
    s.story(`zank:${b.id}`, 25, "conflict", T.quarrelStory(b.name, res.length, this.capacity(b), a.info.name, o.info.name, what), [a.info.id, o.info.id], 0);
  }

  // ------------------------------------------------------------ decisions: build, ask the council, wait, leave
  private decideUnit(u: Unit) {
    const s = this.s, r = this.r, a = u.head;
    const n = u.members.length;
    const coins = u.members.reduce((p, m) => p + Math.max(0, m.coins), 0);
    const hut = costOf(materials("neubau", 1)), haus = costOf(materials("neubau", 2));
    const plotOk = this.landOk(0) && this.sites.filter((x) => x.art === "neubau").length < 2 + Math.floor(s.living().length / 70);
    const ziel2 = this.unmetFor(u.from.kind === "house" ? u.from : s.buildings[0]!, 2).length === 0;
    const waited = this.day() - (this.waiting[a.info.id] ?? this.day());
    const treasury = s.treasury;
    const opts: Record<string, string> = {};
    if (plotOk && coins >= hut * 0.7) opts.huette = T.optHut(hut, CAP[1]);
    if (plotOk && ziel2 && coins >= haus * 0.7) opts.haus = T.optHouse(haus, CAP[2]);
    if (plotOk && treasury >= hut && !opts.haus && (n >= 3 || u.why === "gast")) opts.dorfrat = T.optCouncil;
    opts.warten = T.optWait;
    const canLeave = s.living().length > 45 && s.age(a) < 45 && this.day() - this.lastLeave >= 4 && a.info.job !== "priest";
    // leaving is only an option when the village is really tight (or there is no land/plot), or after a long wait
    if (canLeave && (!plotOk || this.pressure() > 0.8 || waited >= 45)) opts.fort = T.optLeave;
    const t = a.info.temperament;
    const rule = (): string => {
      const w: [string, number][] = [];
      if (opts.haus) w.push(["haus", 2 + coins / haus]);
      if (opts.huette) w.push(["huette", 1.5 + (n >= 3 ? 1 : 0)]);
      if (opts.dorfrat) w.push(["dorfrat", 1.2 + t.sociability]);
      w.push(["warten", 1 + t.anxiety + (waited < 20 ? 1 : 0)]);
      if (opts.fort) w.push(["fort", (this.pressure() > 0.85 || !plotOk ? 1 : 0.25) * (0.3 + t.curiosity * 0.8 - t.anxiety * 0.4 + Math.max(0, a.beliefs.Fremde ?? 0) * 0.3 + (plotOk ? 0 : 0.8) + Math.min(1, waited / 60)) * (u.why === "erwachsen" ? 1.4 : 1)]);
      return r.weighted(w, (o) => Math.max(0.05, o[1]))[0];
    };
    const apply = (k?: string) => {
      if (a.life) a.life.asking = false;
      if (!a.alive) return;
      const key = k && opts[k] ? k : rule();
      this.c("ask." + key);
      if (key === "huette" || key === "haus") this.startNeubau(u, key === "haus" ? 2 : 1, "familie");
      else if (key === "dorfrat") this.askCouncil(u);
      else if (key === "fort") this.leave(u);
      else if (r.chance(0.3)) s.remember(a, T.waitMem);
    };
    if (Object.keys(opts).length < 2) return apply("warten");
    const why = T.askWhy(u.why === "gast" ? "gast" : u.why === "erwachsen" ? "erwachsen" : "eng", u.from.name, n > 1);
    if (s.ai) {
      if (a.life) a.life.asking = true;
      s.ai.chooseLater(a, T.askPrompt(a.info.name, why, n, Math.round(coins), a.info.sex), opts, (k) => apply(k));
    } else apply();
  }

  /** the village council decides about a communal hut for a family in need */
  private askCouncil(u: Unit) {
    const s = this.s, a = u.head;
    const cost = costOf(materials("neubau", 1));
    const kids = u.members.filter((m) => s.age(m) < 15).length;
    const yes = s.treasury >= cost && (kids > 0 || u.why === "gast" || this.r.chance(0.4));
    if (yes) {
      this.startNeubau(u, 1, "dorfrat");
      s.story(`ratbau:${a.info.id}`, 30, "event", T.councilYes(this.names(u)), [a.info.id], 0);
    } else {
      s.remember(a, T.councilNo);
      a.life && (a.life.bitter = clamp((a.life.bitter ?? 0) + 0.05));
      this.c("councilNo");
    }
  }

  // ------------------------------------------------------------ emigration
  private leave(u: Unit) {
    const s = this.s, r = this.r, a = u.head;
    if (s.living().length - u.members.length < 40) return;
    this.lastLeave = this.day();
    this.c("leftUnits"); this.c("leftPeople", u.members.length);
    const why = this.r.pick(T.leaveWhy);
    const txt = u.members.length === 1
      ? T.leaveOne(a.info.name, why)
      : T.leaveMany(this.names(u), u.members.length > 2, why);
    if (!s.story(`fortzug:${a.info.id}`, 5, "arrival", txt, u.members.map((m) => m.info.id), 0)) {
      for (const m of u.members) s.remember(m, T.leaveMem);
    }
    const edge = r.chance(0.5) ? s.tiles.eastEdge : s.tiles.westEdge;
    for (const x of u.members) {
      for (const o of s.living()) {
        if (u.members.includes(o)) continue;
        const v = o.rel[x.info.id] ?? 0;
        if (v > 0.45 || o.info.parents.includes(x.info.id) || x.info.parents.includes(o.info.id)) { s.setEmotion(o, "sadness", clamp(0.3 + v * 0.4)); s.remember(o, T.leftMem(x.info.name)); }
      }
      if (x.convId !== undefined) s.endConv(x.convId);
      s.assign(x, { kind: "leave", activity: "walking", duration: 1, intentWalk: T.leaveWalk, intentDo: T.leaveDo, dest: edge, carryWalk: "tools", noTalk: true, onDone: (y) => this.vanish(y) });
    }
  }
  private vanish(a: Agent) {
    const s = this.s;
    if (!a.alive) return;
    const lv = (s.life as unknown as { vanish?: (x: Agent) => void }).vanish;
    if (typeof lv === "function") { lv.call(s.life, a); return; }
    a.alive = false; a.deathAbs = s.T; a.cause = ST.cause.movedAway; a.say = undefined;
    const home = s.bById.get(a.info.homeId);
    if (home) home.residents = (home.residents ?? []).filter((id) => id !== a.info.id);
    s.outbox.push({ type: "agentDied", id: a.info.id, cause: ST.cause.movedAway });
  }

  // ------------------------------------------------------------ construction: start
  /** life.ts "haus" goal: a family that saved enough builds through the construction site system */
  adoptHouseGoal(a: Agent): boolean {
    if (this.sites.some((x) => x.owner === a.info.id)) return true;
    if (!this.landOk(2)) return false;
    const home = this.s.bById.get(a.info.homeId);
    if (!home) return false;
    // only with a real need: no home of one's own, a full house, or a tight village
    const needy = this.units.some((u) => u.head === a || u.members.includes(a)) || home.kind !== "house" || this.res(home).length >= this.capacity(home) - 1 || this.pressure() > 0.75;
    if (!needy) return false;
    const sp = a.spouse ? this.s.agents.get(a.spouse) : undefined;
    const members = [a, ...(sp?.alive && sp.info.homeId === home.id ? [sp] : []), ...this.s.living().filter((k) => k.info.homeId === home.id && this.s.age(k) < 18 && !k.spouse && (k.info.parents.includes(a.info.id) || (!!sp && k.info.parents.includes(sp.info.id))))];
    return this.startNeubau({ head: a, members, from: home, why: "eng" }, this.unmetFor(home, 2).length ? 1 : 2, "familie");
  }
  /** a site owned by (or for the family of) this agent */
  siteFor(a: Agent) { return this.sites.find((x) => x.owner === a.info.id || x.family.includes(a.info.id)); }

  private startNeubau(u: Unit, ziel: Stufe, payer: WohnSite["payer"]): boolean {
    const s = this.s;
    const ham = this.hamletFor(u.head);
    const far = ham ? this.findPlot(ham) : undefined, plot = far ?? this.findPlot();
    if (!plot) { this.c("noPlot"); return false; }
    const mat = materials("neubau", ziel);
    const pay = this.prepay(u.members, mat, payer);
    if (pay === null) return false;
    let n = 0;
    while (s.bById.has(`bW${n}`)) n++;
    const sur = this.sur(u.head);
    const name = s.buildings.some((b) => b.name === houseName(sur)) ? newHouseName(sur) : houseName(sur);
    const b: Building = { id: `bW${n}`, kind: "baustelle", name: T.siteName(name), x: plot.x, y: plot.y, w: 2, h: 2, door: { x: plot.x + 1, y: plot.y + 2 }, residents: [], construction: 0, stufe: ziel };
    this.carve(b);
    const site: WohnSite = { id: b.id, art: "neubau", ziel, progress: 0, work: workOf(mat), mat, got: {}, payer, owner: u.head.info.id, family: u.members.map((m) => m.info.id), name, started: this.day(), stall: 0 };
    this.sites.push(site);
    this.c(`start.neubau${ziel}`);
    b.wohnen = this.siteView(site);
    s.outbox.push(s.initMsg()); // clients rebuild the world once (new plot + road)
    s.story(`baustelle:${u.head.info.id}`, 20, "event", T.startStory(this.names(u), u.members.length > 1, ziel), [u.head.info.id], 0);
    for (const m of u.members) s.remember(m, T.startMem(ziel));
    if (ham && far) { this.c("weiler"); s.story(`weiler:${ham.name}`, 120, "event", T.hamletStory(this.names(u), ham.name), [u.head.info.id], 0); }
    void pay;
    return true;
  }

  /** pay upfront when there is no village store (coins); with a store, goods are taken while building */
  private prepay(members: Agent[], mat: Record<string, number>, payer: WohnSite["payer"], chest = true): number | null {
    const s = this.s;
    const cost = costOf(mat);
    const share = this.econ()?.take ? 0.4 : 1; // with a store: a down payment, the goods are taken later
    const need = Math.round(cost * share);
    if (payer === "dorfrat") { if (s.treasury < need) return null; s.treasury -= need; return need; }
    const adults = members.filter((m) => s.age(m) >= 16);
    let have = adults.reduce((p, m) => p + Math.max(0, m.coins), 0);
    let loan = 0;
    if (have < need) { if (!chest) return null; loan = need - have; if (loan > s.treasury * 0.5 || loan > need * 0.35) return null; s.treasury -= loan; have = need; this.c("loans"); }
    let left = need - loan;
    for (const m of adults.sort((p, q) => q.coins - p.coins)) { const t = Math.min(left, Math.max(0, m.coins)); m.coins -= t; left -= t; }
    // part of the money stays in the village (woodcutters, smith, carpenters)
    const local = s.living().filter((x) => x.info.job === "woodcutter" || x.info.job === "smith" || x.info.job === "carpenter");
    for (const x of local) x.coins += (need * 0.3) / local.length;
    return need;
  }

  /** [Growth] some families settle by an outlying farm or clearing instead of the village: mostly people who work out there */
  private hamletFor(a: Agent): { x: number; y: number; name: string } | undefined {
    const s = this.s, c = s.tiles.plaza[0] ?? { x: 26, y: 22 };
    // [Villages] whoever works out there wants to live there, people of the land like it, others now and then
    const w = s.bById.get(a.workId ?? ""), out = !!w && Math.hypot(w.x - c.x, w.y - c.y) >= 24;
    if (s.living().length < 60 || !this.r.chance(out ? 0.85 : ["farmer", "woodcutter", "forester", "miner", "charcoaler", "hunter"].includes(a.info.job) ? 0.6 : 0.35 + s.weiler.draws())) return undefined;
    const homes = this.houses(), near = (p: Pt) => homes.filter((h) => Math.hypot(h.x - p.x, h.y - p.y) < 10).length;
    const spots = s.weiler.spots().map((p) => ({ x: p.x, y: p.y, name: p.name, n: near(p), ...s.weiler.room(p) })).filter((p) => p.n < p.cap); // [Villages] with a well and a market there is room for more
    // rather join the neighbours who are there already
    return spots.map((p) => ({ p, v: (p.n ? 6 + Math.min(p.n, 8) : 0) + p.pull + this.r.range(0, 8) - Math.hypot(p.x - c.x, p.y - c.y) * 0.05 })).sort((x, y) => y.v - x.v)[0]?.p;
  }

  /** [Rebuilding] a plot for a house that moves; `no` = not there */
  plot(no?: { x: number; y: number; w: number; h: number }, by?: Pt): Pt | undefined { return this.findPlot(by, no); }
  private findPlot(by?: Pt, no?: { x: number; y: number; w: number; h: number }): Pt | undefined {
    const s = this.s, W = s.map.width, H = s.map.height, T = s.map.terrain;
    const homes = this.houses();
    const plaza = s.tiles.plaza[0] ?? { x: 26, y: 22 };
    const busy = (x: number, y: number) => {
      if (x < 1 || y < 1 || x >= W - 1 || y >= H - 1) return true;
      if (s.blocked[y * W + x] || s.freizeit.onPlay(x, y) || no && x >= no.x - 1 && x <= no.x + no.w && y >= no.y - 1 && y <= no.y + no.h) return true;
      for (const b of s.buildings) if (x >= b.x - 1 && x <= b.x + b.w && y >= b.y - 1 && y <= b.y + b.h) return true;
      const lp = (s.life as unknown as { projects?: { x: number; y: number; w: number; h: number }[] }).projects ?? [];
      for (const p of lp) if (x >= p.x - 1 && x <= p.x + p.w && y >= p.y - 1 && y <= p.y + p.h) return true;
      return false;
    };
    const cands: { x: number; y: number; d: number }[] = [];
    for (let y = 2; y < H - 4; y++) for (let x = 2; x < W - 3; x++) {
      const dp = Math.hypot(x - plaza.x, y - plaza.y);
      if (dp < 7) continue;
      if (by && Math.hypot(x - by.x, y - by.y) > 11) continue;
      if (!s.land.canBuild(x, y)) continue; // [Growth] no fixed limit any more, the score keeps the village compact
      // close to the other houses (a village, not a scattered farmstead)
      let dh = 99;
      for (const h of homes) { const dd = Math.hypot(h.x - x, h.y - y); if (dd < dh) dh = dd; }
      if (dh > 9 && !by) continue;
      let ok = true;
      for (let yy = y - 1; yy <= y + 2 && ok; yy++) for (let xx = x - 1; xx <= x + 2 && ok; xx++) {
        if (busy(xx, yy)) { ok = false; break; }
        const t = T[yy * W + xx];
        const inside = xx >= x && xx < x + 2 && yy >= y && yy < y + 2;
        if (t === "water" || t === "plaza" || (inside && (t === "road" || t === "rock" || t === "field"))) ok = false;
      }
      const door = T[(y + 2) * W + x + 1];
      if (!ok || door === "water" || door === "rock" || door === "field") continue;
      cands.push({ x, y, d: (by ? Math.hypot(x - by.x, y - by.y) : dp * 0.6 + dh) + this.r.range(0, 4) });
    }
    cands.sort((p, q) => p.d - q.d);
    for (const c of cands) { // [Growth] all of them: in a grown town the first forty may all lie away from a road
      let bd = 1e9;
      for (let y = Math.max(0, c.y - 8); y < Math.min(H, c.y + 10); y++) for (let x = Math.max(0, c.x - 8); x < Math.min(W, c.x + 10); x++) {
        const t = T[y * W + x];
        if (t === "road" || t === "plaza") bd = Math.min(bd, Math.hypot(x - c.x - 1, y - c.y - 2));
      }
      if (bd <= 7) return { x: c.x, y: c.y };
    }
    return undefined;
  }

  /** register the plot as a building and carve a short road from its door to the network */
  private carve(b: Building) {
    const s = this.s, W = s.map.width, T = s.map.terrain;
    for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) T[y * W + x] = "grass";
    s.buildings.push(b);
    s.indexWorld();
    const door = b.door.y * W + b.door.x;
    let best = -1, bd = 1e9;
    for (let y = Math.max(0, b.door.y - 12); y < Math.min(s.map.height, b.door.y + 12); y++) for (let x = Math.max(0, b.door.x - 12); x < Math.min(W, b.door.x + 12); x++) {
      const i = y * W + x;
      if ((T[i] === "road" || T[i] === "plaza") && i !== door) { const dd = Math.hypot(x - b.door.x, y - b.door.y); if (dd < bd) { bd = dd; best = i; } }
    }
    if (best >= 0) {
      const p = astar(W, s.map.height, (i) => s.gelaende.price(i), door, best, 1);
      s.gelaende.lay(p ?? []); // [Ground]
    }
    const inBox = (px: number, py: number) => px >= b.x - 0.3 && px < b.x + b.w + 0.3 && py >= b.y - 0.3 && py < b.y + b.h + 0.3;
    s.map.props = s.map.props.filter((p) => !inBox(p.x, p.y) && T[Math.floor(p.y) * W + Math.floor(p.x)] !== "road");
    s.indexWorld();
    const lp = s.life as unknown as { patrolTiles?: unknown };
    lp.patrolTiles = undefined;
  }

  // ------------------------------------------------------------ upgrades & renovations
  private upgrades() {
    const s = this.s, d = this.day();
    let asked = 0;
    const running = this.sites.filter((x) => x.art !== "neubau").length;
    if (running >= 2 + Math.floor(s.living().length / 80)) return;
    for (const b of this.houses()) {
      if (asked >= 2) break;
      if (this.burned(b.id) || this.sites.some((x) => x.id === b.id)) continue;
      const res = this.res(b);
      if (!res.length) continue;
      if ((this.nextUp[b.id] ?? -1) < 0) this.nextUp[b.id] = d + 5 + (this.hash(b.id) % 25);
      if (this.nextUp[b.id]! > d) continue;
      this.nextUp[b.id] = d + this.r.int(20, 40);
      const st = this.stufe(b);
      const head = res.filter((a) => s.age(a) >= 18).sort((p, q) => q.coins - p.coins)[0];
      if (!head) continue;
      const coins = res.filter((a) => s.age(a) >= 16).reduce((p, a) => p + Math.max(0, a.coins), 0);
      const cap = this.capacity(b), full = res.length >= cap - 1;
      // a run-down house: renovation first
      const cond = b.look?.condition ?? 1;
      const opts: Record<string, string> = {}; /** [Homes] it takes a loan */ let short = false;
      const renCost = costOf(materials("renovierung", st, harmOf(b)));
      if (cond < 0.4 && coins >= renCost * 0.6) opts.renovieren = T.optRenovate(renCost);
      if (st < 4) {
        const ziel = (st + 1) as Stufe;
        const cost = costOf(materials("ausbau", ziel));
        const miss = this.unmetFor(b, ziel);
        const council = s.treasury > cost * 2.5 && st <= 2 && (full || coins >= cost * LOAN_OWN); // [Homes] with a loan: no room left, or something saved already
        short = coins < cost * 0.4;
        if (!miss.length && (coins >= cost * 0.7 || council)) opts.ausbauen = T.optExtend(ziel, cost, CAP[ziel]);
      }
      if (!Object.keys(opts).length) continue;
      opts.nichts = T.optNothing;
      asked++;
      const rule = (): string => {
        if (opts.renovieren && this.r.chance(0.7)) return "renovieren";
        if (opts.ausbauen && (full ? this.r.chance(0.75) : this.r.chance(short ? 0.12 + head.info.temperament.curiosity * 0.15 : 0.3 + Math.min(0.4, coins / 1000)))) return "ausbauen";
        return "nichts";
      };
      const apply = (k?: string) => {
        if (head.life) head.life.asking = false;
        const key = k && opts[k] ? k : rule();
        this.c("up." + key);
        if (key === "ausbauen") this.startAusbau(b, res, (st + 1) as Stufe, "ausbau");
        else if (key === "renovieren") this.startAusbau(b, res, st, "renovierung");
      };
      if (s.ai) {
        if (head.life) head.life.asking = true;
        s.ai.chooseLater(head, T.upPrompt(head.info.name, b.name, st, res.length, cap, Math.round(cond * 100), Math.round(coins)), opts, apply);
      } else apply();
    }
  }

  /** [Homes] the council lends the money: the work begins if the family still lives there and the house is still smaller */
  onLoan(b: Building, ziel: number): boolean { if (b.kind !== "house" || this.stufe(b) >= ziel || this.sites.some((x) => x.id === b.id)) return false; const n = this.sites.length; this.startAusbau(b, this.res(b), ziel as Stufe, "ausbau", false, true); return this.sites.length > n; }
  /** [Homes] a hired carpenter works at the site of the customer (server/handwerk.ts) */
  siteTask(a: Agent, id: string) { const x = this.sites.find((q) => q.id === id); return x ? { ...this.mkBuildTask(a, x, T.siteCarpenter(x.name)), kind: "bau" } : undefined; }
  private startAusbau(b: Building, res: Agent[], ziel: Stufe, art: Art, claim = false, lent = false) {
    const s = this.s;
    const full = materials(art, ziel, harmOf(b));
    let mat = full;
    const adults = res.filter((a) => s.age(a) >= 16);
    const payer = "familie" as const;
    // [Homes] one's own house is one's own business: no vote, and no money from the chest behind anybody's back. Whoever needs some asks for a loan.
    let paid = this.prepay(adults, mat, "familie", false);
    if (paid === null && art === "ausbau" && adults.length) {
      const need = Math.round(costOf(mat) * (this.econ()?.take ? 0.4 : 1)), have = adults.reduce((n, a) => n + Math.max(0, a.coins - 8), 0), lack = Math.max(5, Math.ceil(need - have)); if (!lent) { this.s.handwerk.askLoan(b, [...adults].sort((p, q) => q.coins - p.coins)[0]!, lack, ziel); return; }
      if (s.treasury < lack) return; s.treasury -= lack; for (const a of adults) a.coins = Math.min(a.coins, 8); this.s.handwerk.lend(b, adults[0]!.info.id, lack); paid = need; this.c("loans");
    }
    if (paid === null && claim) { mat = { holz: Math.round(20 * harmOf(b)) }; paid = 0; } // [Abandoned] no money at all: with their own hands and wood from the forest
    if (paid === null || !adults.length) return;
    const head = adults.sort((p, q) => s.age(q) - s.age(p))[0]!;
    const site: WohnSite = { id: b.id, art, ziel, progress: 0, work: workOf(full), mat, got: {}, payer, owner: head.info.id, family: res.map((a) => a.info.id), name: b.name, started: this.day(), stall: 0 };
    this.sites.push(site);
    b.construction = 0;
    b.wohnen = this.siteView(site);
    this.c(`start.${art}${ziel}`);
    this.send(b);
    if (art === "ausbau") this.s.handwerk.foreman(b, adults); // [Homes]
    if (art === "ausbau")
      s.story(`ausbau:${b.id}`, 30, "event", T.extendStory(b.name, head.info.name, ziel, false), [head.info.id], 0);
    else if (!claim) s.story(`renov:${b.id}`, 40, "misc", T.renovateStory(b.name), [head.info.id], 0);
  }

  /** [Abandoned] whoever claimed an abandoned house puts it in order */
  claimRepair(b: Building) { if ((b.look?.condition ?? 1) < 0.8) this.startAusbau(b, this.res(b), this.stufe(b), "renovierung", true); }

  // ------------------------------------------------------------ building work
  private siteView(site: WohnSite): NonNullable<Building["wohnen"]> {
    return {
      art: site.art, ziel: site.ziel, zielName: STUFE_NAME[site.ziel], name: site.name,
      mat: Object.entries(site.mat).map(([g, n]) => ({ good: GOOD_LABEL[g] ?? g, need: n, got: Math.min(n, Math.round(site.got[g] ?? 0)) })),
      wait: site.wait, payer: site.payer, family: site.family.length,
      builders: this.s.living().filter((a) => a.task?.kind === "bau" && a.task.enter === undefined && (a.task as { site?: string }).site === site.id).length,
    };
  }

  /** take the goods needed up to the current progress (+ a little ahead); returns false if something is missing */
  private supply(site: WohnSite): boolean {
    const eco = this.econ();
    if (!eco?.take) return true; // no village store: everything was paid upfront
    const ahead = Math.min(1, site.progress + 0.15);
    let ok = true;
    const missing: string[] = [];
    for (const [g, total] of Object.entries(site.mat)) {
      const want = Math.ceil(total * ahead) - (site.got[g] ?? 0);
      if (want <= 0) continue;
      let took = false;
      try {
        if (!eco.has || eco.has(g, want)) { const res = eco.take(g, want); took = res !== false && res !== 0 && res !== null; }
      } catch { took = false; }
      if (took) site.got[g] = (site.got[g] ?? 0) + want;
      else if ((site.got[g] ?? 0) < total * site.progress + 0.01) { ok = false; missing.push(GOOD_LABEL[g] ?? g); try { eco.need?.(g, want); } catch { /* optional */ } }
    }
    site.wait = missing.length ? T.waitingFor(missing.join(", ")) : undefined;
    return ok;
  }

  private siteDaily(site: WohnSite) {
    const s = this.s;
    const b = s.bById.get(site.id);
    if (!b) { this.sites.splice(this.sites.indexOf(site), 1); return; }
    const ok = this.supply(site);
    if (!ok) site.stall++; else site.stall = 0;
    // waiting too long for goods: bought from the merchants outside (2× price) if someone can pay
    const patience = site.art === "ausbau" && site.ziel >= 3 ? 40 : 12;
    if (site.stall >= patience) {
      const owner = site.owner ? s.agents.get(site.owner) : undefined;
      let cost = 0;
      const buy: [string, number][] = [];
      for (const [g, total] of Object.entries(site.mat)) {
        const lack = Math.ceil(total * Math.min(1, site.progress + 0.3)) - (site.got[g] ?? 0);
        if (lack > 0) { buy.push([g, lack]); cost += lack * (PRICE[g] ?? 1) * 2; }
      }
      cost = Math.round(cost);
      const fam = site.family.map((id) => s.agents.get(id)).filter((x): x is Agent => !!x?.alive && s.age(x) >= 16);
      const famCoins = fam.reduce((p, x) => p + Math.max(0, x.coins), 0);
      if (cost > 0 && (site.payer === "dorfrat" ? s.treasury >= cost : famCoins + (site.art === "neubau" || s.handwerk.owes(site.id) ? s.treasury * 0.3 : 0) >= cost)) {
        let left = cost;
        if (site.payer === "familie") for (const x of fam) { const t = Math.min(left, Math.max(0, x.coins)); x.coins -= t; left -= t; }
        s.treasury -= left; if (left > 0 && site.payer === "familie" && site.art !== "neubau") s.handwerk.lend(b, site.owner ?? "", left); // [Homes]
        for (const [g, n] of buy) site.got[g] = (site.got[g] ?? 0) + n;
        site.stall = 0; site.wait = undefined;
        this.c("boughtOutside", cost);
        s.story(`zukauf:${site.id}`, 30, "misc", T.buyOutside(site.art === "neubau", site.name, buy.map(([g]) => GOOD_LABEL[g] ?? g).join(", ")), owner ? [owner.info.id] : [], 0);
      } else if (site.stall > 90 && site.progress < 0.3) {
        // given up
        this.c("abandoned");
        this.sites.splice(this.sites.indexOf(site), 1);
        if (b.kind === "baustelle") { s.buildings.splice(s.buildings.indexOf(b), 1); s.indexWorld(); s.outbox.push(s.initMsg()); }
        else { b.construction = undefined; b.wohnen = undefined; this.send(b); }
        s.story(`aufgegeben:${site.id}`, 60, "misc", T.abandoned(site.name), owner ? [owner.info.id] : [], 0);
        return;
      }
    }
    b.wohnen = this.siteView(site);
    this.send(b);
  }

  /** [Raising] the neighbours lift the frame: progress without material and wages; negative when it collapses (server/richtfest.ts) */
  lift(id: string, by: number) { const x = this.sites.find((q) => q.id === id), b = this.s.bById.get(id); if (!x || !b) return; x.progress = clamp(x.progress + by, 0, 0.97); b.construction = Math.round(x.progress * 100) / 100; x.lastSent = x.progress; b.wohnen = this.siteView(x); this.send(b, by > 0); }
  /** progress from one work shift */
  private work(site: WohnSite, minutes: number, a: Agent) {
    const s = this.s;
    if (!this.sites.includes(site)) return;
    if (!this.supply(site)) return;
    const skill = a.info.job === "carpenter" ? 1.8 : a.info.job === "woodcutter" || a.info.job === "smith" ? 1.4 : s.age(a) < 18 ? 0.6 : s.age(a) > 60 ? 0.6 : 1;
    site.progress = Math.min(1, site.progress + (minutes * skill) / site.work);
    a.coins += site.payer === "dorfrat" ? minutes * 0.01 : 0; // the council pays a small wage
    a.needs.social = clamp(a.needs.social - 0.05);
    const b = s.bById.get(site.id);
    if (!b) return;
    b.construction = Math.round(site.progress * 100) / 100;
    if (site.progress >= 1) { this.finish(site, b); return; }
    if (Math.floor(site.progress * 10) !== Math.floor((site.lastSent ?? -1) * 10)) { site.lastSent = site.progress; b.wohnen = this.siteView(site); this.send(b, true); }
  }

  private finish(site: WohnSite, b: Building) {
    const s = this.s;
    this.sites.splice(this.sites.indexOf(site), 1);
    const owner = site.owner ? s.agents.get(site.owner) : undefined;
    b.construction = undefined; b.wohnen = undefined;
    this.c(`done.${site.art}${site.ziel}`);
    if (site.art === "neubau") {
      b.kind = "house"; b.name = site.name; b.stufe = site.ziel;
      b.look = { tier: (site.ziel - 1) as 0 | 1, family: houseFamily(site.name), built: s.year(), condition: 0.97, log: [{ y: s.year(), d: s.time().day, t: T.logBuilt(site.ziel) }] };
      this.applyLook(b);
      s.indexWorld();
      const fam = site.family.map((id) => s.agents.get(id)).filter((x): x is Agent => !!x?.alive);
      for (const m of fam) { s.moveHome(m, b.id); delete this.waiting[m.info.id]; s.remember(m, T.movedInMem(site.ziel)); s.setEmotion(m, "joy", 0.8); }
      if (owner) { const l = owner.life; if (l) l.joy = clamp((l.joy ?? 0) + 0.2); }
      s.addChron("festival", T.toppingOut(site.name, site.ziel, fam.length > 0, owner?.info.name), owner ? [owner.info.id] : [], 0);
      this.lifeGoalDone(owner);
    } else if (site.art === "ausbau") {
      const from = this.stufe(b);
      b.stufe = Math.max(from, site.ziel) as Stufe;
      this.applyLook(b);
      if (b.look) { b.look.condition = Math.max(b.look.condition, 0.9); (b.look.log ??= []).unshift({ y: s.year(), d: s.time().day, t: T.logExtended(site.ziel) }); }
      for (const m of this.res(b)) { s.setEmotion(m, "joy", 0.6); s.remember(m, T.nowMem(site.ziel)); }
      s.story(`ausgebaut:${b.id}`, 30, "festival", T.nowStory(b.name, site.ziel, this.capacity(b)), owner ? [owner.info.id] : [], 0);
    } else {
      if (b.look) { b.look.condition = Math.max(b.look.condition, 0.85); (b.look.log ??= []).unshift({ y: s.year(), d: s.time().day, t: T.logRepaired }); }
      this.unmet[b.id] = 0;
    }
    this.send(b, true);
  }

  private lifeGoalDone(a?: Agent) {
    if (!a?.life) return;
    const g = a.life.goals.find((x) => x.kind === "haus" && x.state === "aktiv");
    if (g) this.s.life.endGoal(a, g, "erreicht");
  }

  /** a building task at a site (used by freeTime/workTask/life.ts goal step) */
  buildTask(a: Agent, site: WohnSite, intentPrefix?: string) { this.s.assign(a, this.mkBuildTask(a, site, intentPrefix)); }
  private mkBuildTask(a: Agent, site: WohnSite, intentPrefix?: string) {
    const s = this.s, r = this.r;
    const b = s.bById.get(site.id)!;
    const tiles = s.neighbourTiles(b.door, 1).concat(s.neighbourTiles({ x: b.x + (r.chance(0.5) ? -1 : b.w), y: b.y + 1 }, 0));
    const verb = site.art === "neubau"
      ? site.progress < 0.25 ? T.buildVerbs.foundation : site.progress < 0.55 ? T.buildVerbs.frame : site.progress < 0.8 ? T.buildVerbs.roof : T.buildVerbs.finish
      : site.art === "ausbau" ? (site.ziel >= 3 ? T.buildVerbs.upperStorey : T.buildVerbs.extension) : T.buildVerbs.repair;
    const dur = r.range(60, 120);
    const t = {
      kind: "bau", activity: "working" as const, duration: dur,
      intentWalk: intentPrefix ?? T.siteGoes(site.name), intentDo: T.siteDo(verb, site.name),
      dest: r.pick(tiles.length ? tiles : [b.door]), wander: { tiles: tiles.length ? tiles : [b.door], next: 0 },
      carryWalk: r.chance(0.5) ? "wood" as const : "tools" as const, carryDo: "tools" as const,
      onDone: (x: Agent) => this.work(site, dur, x),
    };
    (t as { site?: string }).site = site.id;
    return t;
  }

  /** free time (hook in Sim.decide): family, friends and neighbours lend a hand */
  freeTime(a: Agent): boolean {
    if (!this.sites.length) return false;
    const s = this.s, h = s.hour(), age = s.age(a);
    if (h < 7 || h > 19 || age < 15 || age > 66 || s.isSunday()) return false;
    for (const site of this.sites) {
      if (site.wait) continue;
      const own = site.family.includes(a.info.id);
      const owner = site.owner ? s.agents.get(site.owner) : undefined;
      const friend = owner ? (a.rel[owner.info.id] ?? 0) > 0.35 : false;
      const builders = s.living().filter((x) => x.task?.kind === "bau" && (x.task as { site?: string }).site === site.id).length;
      if (builders >= 6) continue;
      const p = own ? 0.55 : friend ? 0.12 + a.info.temperament.sociability * 0.1 : site.payer === "dorfrat" ? 0.05 + a.info.conscience * 0.06 : 0.015;
      if (!this.r.chance(p)) continue;
      this.buildTask(a, site, own ? T.siteOwn : owner ? T.siteHelp(s.first(owner)) : undefined);
      if (!own && owner && this.r.chance(0.2)) {
        s.setRel(owner, a, (owner.rel[a.info.id] ?? 0) + 0.04);
        s.story(`bauhilfe:${site.id}`, 30, "misc", T.siteHelpStory(a.info.name, site.name), [a.info.id, owner.info.id], 3);
      }
      return true;
    }
    return false;
  }

  /** work hours (hook in Sim.workTask): woodcutters work as carpenters, farmers help in winter */
  workTask(a: Agent) {
    if (!this.sites.length) return undefined;
    const s = this.s, job = a.info.job;
    const p = job === "carpenter" ? 0.6 : job === "woodcutter" ? 0.25 : job === "farmer" && s.season() === "winter" ? 0.12 : 0;
    if (!p || !this.r.chance(p)) return undefined;
    const open = this.sites.filter((x) => !x.wait);
    if (!open.length) return undefined;
    const site = this.r.pick(open);
    return { ...this.mkBuildTask(a, site, job === "woodcutter" || job === "carpenter" ? T.siteCarpenter(site.name) : undefined), kind: "bau" };
  }

  // ------------------------------------------------------------ client sync, view, persistence
  private send(b: Building, force = false) {
    if (b.kind === "house") { b.capacity = this.capacity(b); b.unmet = this.unmetFor(b, this.stufe(b)).map((k) => NEED_LABEL[k]!); b.nextNeeds = this.stufe(b) < 4 ? this.unmetFor(b, (this.stufe(b) + 1) as Stufe).map((k) => NEED_LABEL[k]!) : undefined; }
    const key = JSON.stringify([b.kind, b.stufe, b.capacity, b.unmet, b.nextNeeds, b.construction, b.wohnen?.wait, b.wohnen?.mat, b.look?.tier, b.look?.floors]);
    if (!force && this.sentKey.get(b.id) === key) return;
    this.sentKey.set(b.id, key);
    this.s.outbox.push({ type: "building", building: b });
  }
  private sync(b: Building) { this.send(b); }

  view() {
    const hs = this.houses();
    const st = [0, 0, 0, 0];
    let crowded = 0;
    for (const b of hs) { st[this.stufe(b) - 1]!++; if (this.res(b).length > this.capacity(b)) crowded++; }
    const L = this.s.living();
    return {
      capacity: this.totalCapacity(), residents: L.filter((a) => this.s.bById.get(a.info.homeId)?.kind === "house").length,
      lodgers: L.filter((a) => this.s.bById.get(a.info.homeId)?.kind !== "house").length,
      crowded, stufen: st, waiting: this.units.length,
      sites: this.sites.map((x) => ({ name: x.name, art: x.art, progress: Math.round(x.progress * 100) / 100, wait: x.wait })),
    };
  }

  detail(a: Agent): { wohnen?: string } {
    const b = this.s.bById.get(a.info.homeId);
    if (!b) return {};
    if (b.kind !== "house") return { wohnen: T.detailNoHome(b.name) };
    const n = this.res(b).length, cap = this.capacity(b);
    const site = this.siteFor(a);
    return { wohnen: T.detail(this.stufe(b), n, cap, site ? { name: site.name, pct: Math.round(site.progress * 100) } : undefined) };
  }

  debug() {
    const v = this.view();
    return `cap ${v.capacity} stufen ${v.stufen.join("/")} crowded ${v.crowded} waiting ${v.waiting} sites ${v.sites.map((x) => `${x.art}${Math.round(x.progress * 100)}${x.wait ? "W" : ""}`).join(",")} | ${Object.entries(this.cnt).map(([k, n]) => `${k}:${Math.round(n)}`).join(" ")}`;
  }

  save(): WohnenSave {
    return { v: 1, sites: this.sites, unmet: this.unmet, nextAsk: this.nextAsk, nextUp: this.nextUp, waiting: this.waiting, lastLeave: this.lastLeave, cnt: this.cnt };
  }
  load(sv?: WohnenSave) {
    if (sv) {
      this.sites = sv.sites ?? []; this.unmet = sv.unmet ?? {}; this.nextAsk = sv.nextAsk ?? {}; this.nextUp = sv.nextUp ?? {};
      this.waiting = sv.waiting ?? {}; this.lastLeave = sv.lastLeave ?? -999; this.cnt = sv.cnt ?? {};
      this.sites = this.sites.filter((x) => this.s.bById.has(x.id));
    }
    for (const b of this.houses()) if (b.stufe === undefined) { b.stufe = this.initialStufe(b); this.applyLook(b); }
    for (const b of this.houses()) { b.capacity = this.capacity(b); }
  }
}

