// TheCity — [Houses] individual houses and renovations by the inhabitants.
//
// Every house (Building.kind === "house") carries a persistent `look` (shared/protocol.ts HouseLook) that the
// client turns into an individual model (roof shape, materials, annexes, plot, decorations, decay).
// This module keeps that state alive:
//   • init: wealth class (tier), owner family, built year for every house (old saves too)
//   • daily decay of the state of repair (faster for poor, old or depressed households, empty houses, winter)
//   • about every 9–16 days per household a decision (via AIBrain.chooseLater, rule fallback):
//     paint, flower boxes, guild sign, repair, garden, annex (woodpile/shed/bake oven/pen/extension),
//     second storey, new roof (thatch → tiles), nothing
//   • works take 1–5 days; an adult of the household is visibly sent home to work on it in the late afternoon
//   • temporary decorations: mourning crepe after a death, wreath after a wedding, christening wreath after a birth,
//     garlands at festivals
//   • neighbours react (admiration or envy → life.ts envy), the chronicle reports via story() (category "haus")
//   • building materials: coins (partly to woodcutters/smiths of the village), nails/iron from the smithy module
//     when present (defensive: (sim as any).smithy?.take?.("naegel", n), see docs/haeuser.md)
// Changes are sent as { type: "houseLook" } messages; the look is saved with the buildings.
import { DAYS_PER_YEAR, MINUTES_PER_DAY, type Building, type HouseLook } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import { clamp } from "./rng.ts";
import { T } from "./text/houses.ts";
import { isDeparture } from "./text/sim.ts";
import { houseFamily } from "./world.ts";
import type { What } from "./handwerk.ts"; // [Homes]

export interface HousesSave {
  next: Record<string, number>;
  jobs: HJob[];
  lowSeen?: Record<string, number>;
  cnt?: Record<string, number>;
}

interface HJob {
  house: string;
  kind: string;          // option key
  what?: string;         // annex / plot item / sign
  days: number;
  done: number;
  lastDay: number;       // last day someone was sent to work
  doing: string;         // intent text while working
}

interface Opt {
  key: string;
  cost: number;
  days: number;
  nails?: number;
  iron?: number;
  what?: string;
  /** criteria text for the AI */
  desc: string;
  /** rule weight */
  w: number;
  doing: string;
}

/** guild sign per job (texts: T.signs[key]) */
const SIGN: Record<string, { key: string; pl?: boolean }> = {
  smith: { key: "schmied" },
  baker: { key: "baecker" },
  innkeeper: { key: "wirt" },
  healer: { key: "heiler" },
  weaver: { key: "weber" },
  hunter: { key: "jaeger" },
  miller: { key: "mueller" },
  merchant: { key: "haendler" },
  woodcutter: { key: "holz", pl: true },
  scholar: { key: "gelehrt" },
  teacher: { key: "gelehrt" },
};
/** annex costs (texts: T.annex[key]) */
const ANNEX: Record<string, { cost: number; days: number; nails: number }> = {
  holz: { cost: 6, days: 1, nails: 0 },
  schuppen: { cost: 40, days: 2, nails: 40 },
  backofen: { cost: 35, days: 2, nails: 0 },
  stall: { cost: 65, days: 3, nails: 60 },
  anbau: { cost: 110, days: 4, nails: 90 },
};
const BIG = new Set(["schuppen", "stall", "anbau"]);
const IDLE_KINDS = new Set(["home", "home_out", "plaza", "visit", "idle"]);

export class Houses {
  private next: Record<string, number> = {};
  private jobs: HJob[] = [];
  /** house id → lowest condition threshold already reported (0.5 / 0.3) */
  private lowSeen: Record<string, number> = {};
  private chronSeen = -1;
  private charredSeen = new Set<string>();
  /** neighbour pressure: house id → day until which beautifying/extending is more attractive */
  private pressure = new Map<string, number>();
  cnt: Record<string, number> = {};
  private lastStory = -99;

  constructor(private s: Sim) {}

  private day() { return this.s.dayAbs(); }
  private c(k: string, n = 1) { this.cnt[k] = (this.cnt[k] ?? 0) + n; }
  private sur(a: Agent) { return a.info.name.split(" ").slice(1).join(" "); }
  houses() { return this.s.buildings.filter((b) => b.kind === "house"); }
  household(b: Building) { return this.s.living().filter((a) => a.info.homeId === b.id); }
  private adults(b: Building) { return this.household(b).filter((a) => this.s.age(a) >= 18); }
  private wealth(b: Building) { return this.adults(b).reduce((t, a) => t + Math.max(0, a.coins), 0); }
  private famOf(b: Building, look?: HouseLook) {
    const ad = this.adults(b);
    const cnt = new Map<string, number>();
    for (const a of ad) cnt.set(this.sur(a), (cnt.get(this.sur(a)) ?? 0) + 1 + (this.s.age(a) > 40 ? 0.5 : 0));
    let best = look?.family ?? this.s.families.get(b.id) ?? houseFamily(b.name), bn = 0;
    for (const [k, n] of cnt) if (n > bn) { bn = n; best = k; }
    return best;
  }
  private blocked(id: string) {
    const v = this.s.drama.view();
    return !!(v.burning?.includes(id) || v.charred?.includes(id));
  }
  static tierOf(wealth: number): 0 | 1 | 2 | 3 { return wealth < 150 ? 0 : wealth < 500 ? 1 : wealth < 1200 ? 2 : 3; }

  /** make sure every house has a look (old saves, houses built by life.ts) */
  private ensure(b: Building, fresh: boolean): HouseLook {
    if (b.look) return b.look;
    const s = this.s;
    let built = 0;
    if (b.id.startsWith("bL")) {
      const e = [...s.chronicle].reverse().find((c) => T.builtEntry(c.text, b.name));
      built = e?.year ?? s.year();
    } else if (fresh && s.T > MINUTES_PER_DAY * 2) built = s.year();
    const w = this.wealth(b);
    const cond = b.id.startsWith("bL") ? 0.95 : clamp(0.55 + Math.min(0.4, w / 2500) + ((this.hash(b.id) % 100) / 100 - 0.5) * 0.3, 0.3, 1);
    const tier = Houses.tierOf(w);
    b.look = { tier, family: this.famOf(b), built, condition: Math.round(cond * 100) / 100, log: [] };
    if ((this.hash(b.id + "fl") % 100) < 20 + tier * 15) b.look.flowers = true;
    this.next[b.id] = this.day() + 2 + (this.hash(b.id) % 14);
    return b.look;
  }
  private hash(s: string) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

  private send(b: Building) { if (b.look) this.s.outbox.push({ type: "houseLook", id: b.id, look: b.look }); }
  /** [Homes] a hired tradesperson has finished (server/handwerk.ts) */
  done(b: Building, gain: number, log: string, text: string, notable: number) { const L = b.look; if (!L) return; L.work = undefined; L.condition = clamp(L.condition + gain); if (gain > 0.3) delete this.lowSeen[b.id]; this.log(b, log); this.proud(b, "hand", text, notable); }
  /** [Homes] something at the house cannot wait */
  soon(id: string, days: number) { this.next[id] = Math.min(this.next[id] ?? 1e9, this.day() + days); }
  log(b: Building, t: string) {
    const L = b.look!;
    const tm = this.s.time();
    L.log = [{ y: tm.year, d: tm.day, t }, ...(L.log ?? [])].slice(0, 8);
  }

  // ------------------------------------------------------------------ hooks
  /** after load / fresh world */
  load(sv?: HousesSave) {
    this.next = sv?.next ?? {};
    this.jobs = sv?.jobs ?? [];
    this.lowSeen = sv?.lowSeen ?? {};
    this.cnt = sv?.cnt ?? {};
    this.chronSeen = this.s.nextChron;
    for (const b of this.houses()) this.ensure(b, false);
  }
  save(): HousesSave { return { next: this.next, jobs: this.jobs, lowSeen: this.lowSeen, cnt: this.cnt }; }

  onDeath(a: Agent) {
    const b = this.s.bById.get(a.info.homeId);
    if (!b || b.kind !== "house" || isDeparture(a.cause)) return;
    if (!this.household(b).length || this.blocked(b.id)) return;
    const L = this.ensure(b, true);
    L.deco = (L.deco ?? []).filter((d) => d.kind !== "trauer" && d.kind !== "girlande" && d.kind !== "kranz");
    L.deco.push({ kind: "trauer", until: this.day() + this.s.rng.int(21, 35) });
    this.log(b, T.log.mourning(a.info.name));
    this.c("trauer");
    this.s.story(`trauerflor:${b.id}`, 20, "misc", this.s.rng.pick(T.mourningStory(L.family!, b.name, a.info.name)), [a.info.id], 0);
    this.send(b);
  }

  onMarry(m: Agent, f: Agent) {
    const ids = new Set([m.info.homeId, f.info.homeId]);
    let told = false;
    for (const id of ids) {
      const b = this.s.bById.get(id);
      if (!b || b.kind !== "house" || this.blocked(id)) continue;
      const L = this.ensure(b, true);
      if (L.deco?.some((d) => d.kind === "trauer")) continue;
      L.deco = [...(L.deco ?? []).filter((d) => d.kind !== "kranz"), { kind: "kranz", until: this.day() + 10 }];
      this.log(b, T.log.wreath(this.s.first(m), this.s.first(f)));
      if (!told) told = this.s.story(`hauskranz:${b.id}`, 15, "festival", T.weddingWreath(b.name), [m.info.id, f.info.id], 0);
      this.send(b);
    }
    this.c("kranz");
  }

  onBirth(baby: Agent) {
    const b = this.s.bById.get(baby.info.homeId);
    if (!b || b.kind !== "house" || this.blocked(b.id)) return;
    const L = this.ensure(b, true);
    if (L.deco?.some((d) => d.kind === "trauer")) return;
    L.deco = [...(L.deco ?? []).filter((d) => d.kind !== "taufe"), { kind: "taufe", until: this.day() + 12 }];
    this.log(b, T.log.christening(this.s.first(baby)));
    this.c("taufe");
    this.send(b);
  }

  // ------------------------------------------------------------------ step: visible work, festival garlands
  step() {
    const s = this.s;
    // festival in the chronicle → garlands
    if (s.nextChron !== this.chronSeen) {
      const from = this.chronSeen;
      this.chronSeen = s.nextChron;
      for (let i = s.chronicle.length - 1; i >= 0; i--) {
        const e = s.chronicle[i]!;
        if (e.id < from) break;
        if (e.kind === "festival" && T.festivalRe.test(e.text) && !T.notFestivalRe.test(e.text)) { this.garlands(); break; }
      }
    }
    if (!this.jobs.length) return;
    const h = s.hour();
    if (h < 15 || h > 18.5) return;
    const today = this.day();
    for (const j of this.jobs) {
      if (j.lastDay >= today) continue;
      const b = s.bById.get(j.house);
      if (!b) continue;
      const w = this.adults(b).find((a) => a.convId === undefined && a.phase === "do" && (!a.task || IDLE_KINDS.has(a.task.kind)) && a.needs.energy > 0.25);
      if (!w) continue;
      j.lastDay = today;
      const { outside } = s.taskHelpers(w);
      s.assign(w, outside(s.neighbourTiles(b.door, 1), "working", s.rng.range(60, 120), T.goHomeToWork, j.doing, { kind: "haus_arbeit" }));
      this.c("worktasks");
    }
  }

  private garlands() {
    const s = this.s;
    let n = 0;
    for (const b of this.houses()) {
      if (this.blocked(b.id)) continue;
      const hh = this.household(b);
      if (!hh.length) continue;
      const L = this.ensure(b, true);
      if (L.deco?.some((d) => d.kind === "trauer" || d.kind === "girlande")) continue;
      const mood = hh.reduce((t, a) => t + a.mood, 0) / hh.length;
      if (!s.rng.chance(clamp(0.35 + mood * 0.5 + L.tier * 0.08, 0.1, 0.9))) continue;
      L.deco = [...(L.deco ?? []), { kind: "girlande", until: this.day() + 3 }];
      this.send(b);
      n++;
    }
    if (n >= 3) s.story("girlanden", 60, "festival", s.rng.pick(T.garlands(n)), [], 0);
    this.c("girlanden", n);
  }

  // ------------------------------------------------------------------ daily
  daily() {
    const s = this.s, r = s.rng, day = this.day();
    const v = s.drama.view();
    const charred = new Set(v.charred ?? []);
    for (const b of this.houses()) {
      const fresh = !b.look;
      const L = this.ensure(b, true);
      if (fresh) this.send(b);
      let dirty = false;
      // rebuilt after a fire
      if (this.charredSeen.has(b.id) && !charred.has(b.id) && !v.burning?.includes(b.id)) {
        L.condition = 1; L.deco = []; L.flowers = false; L.sign = undefined; L.annex = (L.annex ?? []).filter((x) => x === "backofen");
        this.log(b, T.log.rebuilt);
        this.jobs = this.jobs.filter((j) => j.house !== b.id);
        dirty = true;
      }
      if (charred.has(b.id) || v.burning?.includes(b.id)) { this.charredSeen.add(b.id); continue; }
      this.charredSeen.delete(b.id);
      // expired decorations
      if (L.deco?.length) {
        const keep = L.deco.filter((d) => d.until > day);
        if (keep.length !== L.deco.length) { L.deco = keep.length ? keep : undefined; dirty = true; }
      }
      // family change (new owners)
      const hh = this.household(b);
      const fam = hh.length ? this.famOf(b, L) : L.family;
      if (fam && fam !== L.family && this.adults(b).length) { L.family = fam; this.log(b, T.log.familyMoved(fam)); dirty = true; }
      // decay
      const old = L.condition;
      L.condition = Math.round(clamp(L.condition - this.decayRate(b, hh), 0.05, 1) * 10000) / 10000;
      const q = (x: number) => Math.floor(x * 20);
      if (q(L.condition) !== q(old)) dirty = true; // client re-renders in 5 % steps
      this.reportDecay(b, L);
      if (dirty) this.send(b);
    }
    // works in progress
    for (const j of [...this.jobs]) {
      j.done++;
      if (j.done >= j.days) { this.jobs.splice(this.jobs.indexOf(j), 1); this.finish(j); }
    }
    // decisions
    for (const b of this.houses()) {
      if ((this.next[b.id] ?? 0) > day) continue;
      this.next[b.id] = day + r.int(20, 34);
      if (this.blocked(b.id) || this.jobs.some((j) => j.house === b.id) || s.handwerk.busy(b.id)) continue;
      this.decide(b);
    }
  }

  private decayRate(b: Building, hh: Agent[]) {
    const s = this.s, L = b.look!;
    let k = 0.0011;
    if (!hh.length) k *= 2.2;
    else {
      const ad = hh.filter((a) => s.age(a) >= 18);
      const w = ad.reduce((t, a) => t + Math.max(0, a.coins), 0);
      if (w < 60) k *= 1.5;
      if (ad.length && ad.every((a) => s.age(a) > 62)) k *= 1.4;
      const mood = hh.reduce((t, a) => t + a.mood, 0) / hh.length;
      if (mood < -0.2) k *= 1.3;
    }
    if (L.tier >= 3) k *= 0.8;            // stone lasts
    if (!L.roof && L.tier === 0) k *= 1.15; // thatch
    const season = s.season();
    if (season === "winter") k *= 1.4; else if (season === "autumn") k *= 1.15;
    if (s.stormUntil > s.T) k *= 2;
    if (L.extras?.includes("dach")) k *= 0.65; // [Homes] a new roof lasts
    return k;
  }

  private reportDecay(b: Building, L: HouseLook) {
    const s = this.s, seen = this.lowSeen[b.id] ?? 1;
    if (L.condition > 0.6 && seen < 1) { delete this.lowSeen[b.id]; return; }
    const ids = this.household(b).map((a) => a.info.id).slice(0, 2);
    if (L.condition < 0.5 && seen > 0.5) {
      this.lowSeen[b.id] = 0.5;
      this.log(b, T.log.moss);
      this.c("verfall");
      s.story(`verfall:${b.id}`, 40, "misc", s.rng.pick(T.neglected(b.name)), ids, 0);
    } else if (L.condition < 0.3 && seen > 0.3) {
      this.lowSeen[b.id] = 0.3;
      this.log(b, T.log.decaying);
      this.c("verfall");
      s.story(`verfall:${b.id}`, 40, "misc", T.decayingStory(b.name, L.family!, this.household(b).length > 0), ids, 0);
    }
  }

  // ------------------------------------------------------------------ decisions
  private options(b: Building, hh: Agent[]): Opt[] {
    const s = this.s, L = b.look!;
    const money = this.wealth(b);
    const budget = money - 25;
    const o: Opt[] = [];
    const press = (this.pressure.get(b.id) ?? -1) >= this.day() ? 1.7 : 1;
    const paintAge = this.daysSince(L, T.paintedRe);
    const drip = s.handwerk.leaking(b.id); // [Homes]
    if (L.condition < 0.75 || drip) {
      const cost = Math.round(3 + 14 * (1 - L.condition)); // nails and boards; the work is one's own
      if (cost <= budget) o.push({ key: "reparieren", cost, days: L.condition < 0.4 ? 3 : 2, nails: 30, desc: T.opt.repair(cost), w: (1 - L.condition) * 2.6 + (drip ? 4 : 0), doing: T.doing.reparieren });
    }
    for (const h of s.handwerk.offers(b, budget, press)) o.push({ key: "hand", what: h.what, cost: h.cost, days: 0, desc: h.desc, w: h.w, doing: "" }); // [Homes] somebody who knows how to do it
    if (drip) return o;
    if (12 <= budget && paintAge > 90) o.push({ key: "streichen", cost: 12, days: 1, desc: T.opt.paint, w: 0.5 * press + (L.condition < 0.85 ? 0.3 : 0), doing: T.doing.streichen });
    if (!L.flowers && 5 <= budget && s.season() !== "winter") o.push({ key: "blumen", cost: 5, days: 1, desc: T.opt.flowers, w: 0.55 * press, doing: T.doing.blumen });
    // Zunftzeichen
    for (const a of hh) {
      const sg = SIGN[a.info.job];
      if (!sg || L.sign === sg.key || s.age(a) < 18) continue;
      if (15 <= budget) o.push({ key: "zeichen", what: sg.key, cost: 15, days: 1, iron: 1, desc: T.opt.sign(T.signs[sg.key]!.full), w: L.sign ? 0.3 : 1.1, doing: T.doing.zeichen });
      break;
    }
    // annexes
    const ann = L.annex ?? [];
    const bigN = ann.filter((x) => BIG.has(x)).length;
    for (const k of ["holz", "schuppen", "backofen", "stall"]) { // [Homes] an extra room is a job for a mason: handwerk.offers
      if (ann.includes(k) || (BIG.has(k) && bigN >= 2)) continue;
      const A = ANNEX[k]!;
      if (A.cost > budget * (k === "holz" ? 1 : 0.6)) continue;
      const w = k === "holz" ? 0.45 : (0.25 + Math.min(1, money / 600) * 0.6) * press;
      o.push({ key: "anbau", what: k, cost: A.cost, days: A.days, nails: A.nails, desc: T.opt.annex(T.annex[k]!.ask, A.cost), w, doing: T.annex[k]!.doing });
      break; // one annex at a time, in this order of ambition
    }
    // second storey
    const floors = L.floors ?? defaultFloors(b, L);
    if (floors === 1 && L.tier >= 1 && 170 <= budget * 0.6) o.push({ key: "stockwerk", cost: 170, days: 5, nails: 120, desc: T.opt.storey, w: 0.35 + Math.min(0.8, money / 1500) * press, doing: T.doing.stockwerk });
    // plot
    const plot = L.plot ?? [];
    const cand = ["garten", "obstbaum", "beet", "bank", ...(L.tier >= 2 ? ["brunnen"] : [])].filter((k) => !plot.includes(k));
    if (cand.length && plot.length < 3 && 4 <= budget) {
      const k = cand[this.hash(b.id + plot.length) % cand.length]!;
      const cost = k === "brunnen" ? 45 : 4;
      if (cost <= budget * 0.6) o.push({ key: "hof", what: k, cost, days: k === "brunnen" ? 3 : 1, desc: T.opt.plot(T.plot[k]!.ask, cost), w: 0.4, doing: k === "garten" ? T.doing.gardenDig : k === "brunnen" ? T.doing.wellDig : T.doing.yard });
    }
    return o;
  }

  private daysSince(L: HouseLook, re: RegExp) {
    const e = L.log?.find((x) => re.test(x.t));
    if (!e) return 999;
    return (this.s.year() - e.y) * DAYS_PER_YEAR + (this.s.time().day - e.d);
  }

  private decide(b: Building) {
    const s = this.s, r = s.rng;
    const hh = this.household(b);
    const ad = hh.filter((a) => s.age(a) >= 18);
    if (!ad.length) return;
    const opts = this.options(b, hh);
    if (!opts.length) return;
    const head = [...ad].sort((p, q) => q.coins - p.coins)[0]!;
    const mood = hh.reduce((t, a) => t + a.mood, 0) / hh.length;
    const allOld = ad.every((a) => s.age(a) > 62);
    const L = b.look!;
    this.c("decisions");
    const rule = (): Opt | null => {
      let wn = 3;
      if (mood < -0.15) wn *= 2;
      if (allOld) wn *= 1.6;
      if (head.info.temperament.anxiety > 0.7) wn *= 1.3;
      const items: (Opt | null)[] = [null, ...opts];
      const fix = L.condition < 0.5; // first repair, then the rest
      return r.weighted(items, (x) => (x ? x.w * (fix && x.key !== "reparieren" && x.what !== "reparieren" ? 0.3 : 1) : wn));
    };
    const apply = (o: Opt | null, ai: boolean) => {
      if (!o) { this.c("nichts"); return; }
      // still valid? (async answer)
      if (!b.look || this.blocked(b.id) || this.jobs.some((j) => j.house === b.id)) return;
      if (this.wealth(b) - 25 < o.cost) return;
      this.start(b, o, head, ai);
    };
    const ai = s.ai;
    if (ai && s.speed <= 60) {
      const crit: Record<string, string> = { nichts: T.opt.nothing };
      for (const o of opts) crit[o.key + (o.what ? "_" + o.what : "")] = o.desc;
      const lage = T.situation(L.family!, ad.length, hh.length - ad.length, Math.round(this.wealth(b)), condText(L.condition), (L.annex ?? []).map((x) => T.annex[x]?.name ?? x), (this.pressure.get(b.id) ?? -1) >= this.day());
      ai.chooseLater(head, `${lage}${T.ask(head.info.name, head.info.sex)}`, crit, (k) => {
        if (k === undefined) { apply(rule(), false); return; }
        if (k === "nichts") { apply(null, true); return; }
        apply(opts.find((o) => o.key + (o.what ? "_" + o.what : "") === k) ?? rule(), true);
      });
    } else apply(rule(), false);
  }

  private start(b: Building, o: Opt, head: Agent, ai: boolean) {
    const s = this.s, L = b.look!;
    if (o.key === "hand") { if (s.handwerk.order(b, o.what as What, head)) { this.c("hand:" + o.what); this.c(ai ? "ai" : "rule"); } return; } // [Homes]
    // materials: nails / iron from the smithy module if present (see docs/haeuser.md), else bought for coins
    let extra = 0;
    const sm = (s as any).smithy, goods = (s as any).goods;
    const take = (k: string, alt: string, n: number) => {
      try {
        if (typeof sm?.take === "function" && sm.take(k, n)) return true;
        if (typeof goods?.take === "function" && (goods.take(k, n) || goods.take(alt, n))) return true;
      } catch { /* other module's business */ }
      return false;
    };
    let fromSmithy = false;
    if (o.nails) { if (take("naegel", "nails", o.nails)) fromSmithy = true; else extra += Math.ceil(o.nails * 0.1); }
    if (o.iron) { if ((typeof sm?.have !== "function" || sm.have("eisen") >= 4) && take("eisen", "iron", o.iron)) fromSmithy = true; else extra += 3; }
    const cost = o.cost + extra;
    this.pay(b, cost, fromSmithy ? (o.nails ?? 0) * 0.15 + (o.iron ?? 0) * 3 : 0);
    this.jobs.push({ house: b.id, kind: o.key, what: o.what, days: o.days, done: 0, lastDay: -1, doing: o.doing });
    L.work = workLabel(o);
    this.c("start:" + o.key + (o.what ? ":" + o.what : ""));
    this.c(ai ? "ai" : "rule");
    this.c("spent", cost);
    if (o.days >= 3) s.remember(head, T.startedMemory(o.desc));
    this.send(b);
  }

  /** household pays; part of the money stays in the village (woodcutters, smiths, stone) */
  private pay(b: Building, cost: number, smithShare: number) {
    const s = this.s;
    const ad = this.adults(b).filter((a) => a.coins > 0);
    const tot = ad.reduce((t, a) => t + a.coins, 0);
    if (tot <= 0) return;
    for (const a of ad) a.coins = Math.max(0, a.coins - cost * (a.coins / tot));
    const liv = s.living();
    const wc = liv.filter((a) => a.info.job === "woodcutter");
    const sm = liv.filter((a) => a.info.job === "smith");
    if (wc.length) s.rng.pick(wc).coins += cost * 0.35;
    const smithPay = smithShare > 0 ? smithShare : cost * 0.1;
    if (sm.length) s.rng.pick(sm).coins += Math.min(cost * 0.5, smithPay);
  }

  private finish(j: HJob) {
    const s = this.s, r = s.rng;
    const b = s.bById.get(j.house);
    if (!b?.look) return;
    const L = b.look;
    L.work = undefined;
    const fam = L.family ?? b.name;
    const ids = this.household(b).map((a) => a.info.id).slice(0, 3);
    let text = "", notable = 0;
    switch (j.kind) {
      case "reparieren":
        { const q = s.handwerk.tried(b); L.condition = clamp((q.gain >= 0.4 ? Math.max(L.condition, 0.55) : L.condition) + q.gain, 0, 1); if (q.gain >= 0.2) delete this.lowSeen[b.id]; if (q.log) this.log(b, q.log); text = q.text; notable = q.good ? 0.5 : 0; if (!q.good && q.text) s.story(`flickwerk:${b.id}`, 40, "misc", q.text, ids, 0); if (s.handwerk.leaking(b.id)) this.soon(b.id, 3); } // [Homes] it may go wrong
        break;
      case "streichen":
        L.paint = (L.paint ?? 0) + 1;
        L.condition = clamp(L.condition + 0.12);
        this.log(b, T.log.painted);
        text = r.pick(T.paintedStory(fam, b.name));
        notable = 0.6;
        break;
      case "blumen":
        L.flowers = true;
        this.log(b, T.log.flowers);
        text = T.flowersStory(b.name);
        notable = 0.4;
        break;
      case "zeichen": {
        L.sign = j.what;
        const sg = Object.values(SIGN).find((x) => x.key === j.what);
        const st = sg ? T.signs[sg.key] : undefined;
        this.log(b, T.log.signHung(st?.bare ?? T.signFallbackBare));
        const who = this.household(b).find((a) => SIGN[a.info.job]?.key === j.what);
        text = T.signStory(who?.info.name, fam, !!sg?.pl, st?.full ?? T.signFallbackFull);
        notable = 0.5;
        break;
      }
      case "anbau": {
        const A = ANNEX[j.what!]!;
        L.annex = [...(L.annex ?? []), j.what!];
        const AT = T.annex[j.what!]!;
        this.log(b, AT.log);
        text = j.what === "holz" ? "" : r.pick([T.annexDone(fam, AT.done), T.annexGrows(b.name, AT.done)]);
        notable = j.what === "holz" ? 0 : 1;
        break;
      }
      case "stockwerk":
        L.floors = 2;
        L.condition = clamp(L.condition + 0.2);
        this.log(b, T.log.storey);
        text = T.storeyStory(b.name, fam);
        notable = 1.5;
        break;
      case "dach":
        L.roof = "ziegel";
        L.condition = clamp(L.condition + 0.25);
        this.log(b, T.log.roof);
        text = T.roofStory(fam);
        notable = 1.2;
        break;
      case "hof": {
        const P = T.plot[j.what!]!;
        L.plot = [...(L.plot ?? []), j.what!];
        this.log(b, P.log);
        text = j.what === "brunnen" ? T.annexDone(fam, P.done) : "";
        notable = j.what === "brunnen" ? 1 : 0.2;
        break;
      }
    }
    this.c("done:" + j.kind);
    this.proud(b, j.kind, text, notable);
  }
  private proud(b: Building, kind: string, text: string, notable: number) {
    const s = this.s, ids = this.household(b).map((a) => a.info.id).slice(0, 3);
    // chronicle: notable works only, and at most one house story every 4 days
    if (text && notable >= 0.5 && this.lastStory + 4 <= this.day() && s.story(`haus:${b.id}:${kind}`, 25, "misc", text, ids, 0)) this.lastStory = this.day();
    // the household is proud
    if (notable) for (const a of this.household(b)) if (s.age(a) >= 12) { a.mood = clamp(a.mood + 0.05 * (1 + notable), -1, 1); }
    if (notable >= 0.5) this.neighbours(b, notable);
    this.send(b);
  }

  /** neighbours notice: admiration or envy (life.ts envy), and some want to keep up */
  private neighbours(b: Building, notable: number) {
    const s = this.s, r = s.rng, L = b.look!;
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    const myW = this.wealth(b);
    const near = this.houses().filter((o) => o !== b && Math.hypot(o.x + o.w / 2 - cx, o.y + o.h / 2 - cy) < 8);
    const owner = [...this.adults(b)].sort((p, q) => q.coins - p.coins)[0];
    let n = 0;
    for (const o of r.shuffle(near)) {
      if (n >= 3) break;
      const ad = this.adults(o);
      if (!ad.length) continue;
      const a = r.pick(ad);
      n++;
      const theirW = this.wealth(o);
      const t = a.info.temperament;
      const envyP = clamp((theirW < myW * 0.6 ? 0.25 : 0.05) + t.stubbornness * 0.15 - a.info.conscience * 0.15 + ((a.life?.envy ?? 0) * 0.3));
      if (r.chance(envyP) && s.figures.kindOf(a) !== "engel" /* [Engel/Dämon] the pilgrim envies no one */) {
        this.c("neid");
        s.setEmotion(a, "anger", 0.25 + 0.1 * notable);
        if (owner) s.setRel(a, owner, (a.rel[owner.info.id] ?? 0) - 0.03 * notable);
        if (a.life) { a.life.envy = clamp(a.life.envy + 0.04 * notable); if (owner && a.life.envy > 0.15) a.life.envyOf = owner.info.id; }
        s.remember(a, T.envyMemory(L.family!));
        if (notable >= 1 && owner) s.story(`hausneid:${a.info.id}`, 40, "conflict", T.envyStory(a.info.name, L.family!), [a.info.id, owner.info.id], 0);
      } else {
        this.c("bewunderung");
        s.setEmotion(a, r.chance(0.5) ? "joy" : "curious", 0.2 + 0.1 * notable);
        if (owner) s.setRel(a, owner, (a.rel[owner.info.id] ?? 0) + 0.02 * notable);
        s.remember(a, T.admireMemory(L.family!));
        // keeping up with the neighbours
        if (theirW > 60 && r.chance(0.5)) { this.pressure.set(o.id, this.day() + 20); this.next[o.id] = Math.min(this.next[o.id] ?? 0, this.day() + r.int(2, 6)); }
      }
    }
  }

  // ------------------------------------------------------------------ test/debug
  summary() {
    const hs = this.houses().filter((b) => b.look);
    const avg = hs.reduce((t, b) => t + b.look!.condition, 0) / Math.max(1, hs.length);
    const f = (k: string) => Math.round(this.cnt[k] ?? 0);
    const starts = Object.entries(this.cnt).filter(([k]) => k.startsWith("done:")).map(([k, v]) => `${k.slice(5)} ${v}`).join(", ");
    return `houses ${hs.length} cond avg ${avg.toFixed(2)} min ${Math.min(...hs.map((b) => b.look!.condition)).toFixed(2)} | decisions ${f("decisions")} nichts ${f("nichts")} ai ${f("ai")} rule ${f("rule")} | done: ${starts} | spent ${f("spent")} | trauer ${f("trauer")} kranz ${f("kranz")} taufe ${f("taufe")} girl ${f("girlanden")} verfall ${f("verfall")} | neid ${f("neid")} bew ${f("bewunderung")} worktasks ${f("worktasks")}`;
  }
}

/** default storeys when look.floors is unset — MUST match client/three/models/house.ts */
export function defaultFloors(b: Building, L: HouseLook): 1 | 2 {
  if (L.tier === 0) return 1;
  let h = 2166136261;
  const str = b.id + b.name;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return ((h >>> 0) % 100) < (L.tier >= 2 ? 80 : 55) ? 2 : 1;
}

function condText(c: number) { return T.condition[c > 0.85 ? 0 : c > 0.65 ? 1 : c > 0.45 ? 2 : c > 0.25 ? 3 : 4]!; }
function workLabel(o: Opt) {
  switch (o.key) {
    case "anbau": return T.annex[o.what!]?.name ?? T.workFallbackAnbau;
    case "hof": return T.plot[o.what!]?.work ?? T.plotFallbackWork;
    default: return T.work[o.key] ?? o.key;
  }
}
