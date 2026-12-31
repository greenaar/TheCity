// [Villages] Hamlets by outlying farms and clearings (server/wohnen.ts hamletFor) grow into villages of their own.
//  • Three houses around such a farm or clearing become a hamlet with a name.
//  • Its people then build together, one thing after the other: a well (3 houses), a chapel (5 houses, 14 people) and a
//    market (8 houses, 25 people; the council of the main village has to grant the market right). With the market it is a village.
//    Stone, boards and nails come from the common store, the coins from the neighbours and the treasury.
//  • The buildings are used by those who live there: they pray, trade and meet in their own place (`near`, `green`), the
//    priest rides out to the chapel, one of them becomes the trader. wohnen.ts counts them as well / church / market nearby,
//    so houses out there can be improved like those by the plaza.
import type { Building, BuildingKind, VillageOut } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/weiler.ts";
type Task = NonNullable<Agent["task"]>;
interface Pt { x: number; y: number }
type Good3 = "well" | "chapel" | "market";

export const WEILER = {
  /** distance from the plaza from which on a settlement is its own; distance between two of them; radius of the houses that belong to it */
  far: 24, apart: 16, radius: 13,
  /** upper limit of houses before the well, before the market, afterwards */
  cap: [8, 14, 30] as const,
  /** days until the market right is asked for again: after a refusal; when the council never got round to it */
  again: 60, retry: 12,
};
export const WORKS: Record<Good3, { kind: BuildingKind; w: number; h: number; houses: number; people: number; mat: Record<string, number>; coins: number; work: number }> = {
  well: { kind: "well", w: 1, h: 1, houses: 3, people: 0, mat: { stein: 15, bretter: 5 }, coins: 40, work: 2400 },
  chapel: { kind: "kapelle", w: 2, h: 2, houses: 5, people: 14, mat: { stein: 40, bretter: 40, naegel: 40 }, coins: 160, work: 8000 },
  market: { kind: "market", w: 3, h: 1, houses: 8, people: 25, mat: { bretter: 40, stein: 20 }, coins: 120, work: 5000 },
};
const ORDER: Good3[] = ["well", "chapel", "market"];
export interface Hamlet { id: string; name: string; x: number; y: number; since: number; well?: string; chapel?: string; market?: string; right?: boolean; asked?: number; refused?: number; bau?: { what: Good3; id: string; done: number; step: number } }
export interface WeilerSave { v: 1; list: Hamlet[] }

export class Weiler {
  list: Hamlet[] = [];
  private r = new Rng(1);
  private member?: { key: string; of: Map<string, Hamlet> };
  private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 71 + 17 + Math.floor(this.s.T)); }
  save(): WeilerSave { return { v: 1, list: this.list }; }
  load(d?: WeilerSave) { this.list = d?.list ?? []; this.member = undefined; this.reseed(); }

  // ------------------------------------------------------------ who belongs where
  private plaza(): Pt { return this.s.tiles.plaza[0] ?? { x: 26, y: 22 }; }
  /** house id → hamlet (the nearest one, unless the plaza is much closer) */
  private members() {
    const s = this.s, key = `${s.buildings.length}:${this.list.length}:${s.buildings.filter((b) => b.kind === "house").length}`;
    if (this.member?.key === key) return this.member.of;
    const of = new Map<string, Hamlet>(), c = this.plaza();
    for (const b of s.buildings) if (b.kind === "house") {
      const h = this.list.map((q) => ({ q, d: Math.hypot(q.x - b.x, q.y - b.y) })).filter((o) => o.d <= WEILER.radius && o.d < Math.hypot(b.x - c.x, b.y - c.y) * 0.7).sort((p, q) => p.d - q.d)[0];
      if (h) of.set(b.id, h.q);
    }
    this.member = { key, of };
    return of;
  }
  hamletOf(a: Agent): Hamlet | undefined { return this.list.length ? this.members().get(a.info.homeId) : undefined; }
  houses(h: Hamlet): Building[] { const m = this.members(); return this.s.buildings.filter((b) => m.get(b.id) === h); }
  people(h: Hamlet): Agent[] { const m = this.members(); return this.s.living().filter((a) => m.get(a.info.homeId) === h); }
  private ready(id?: string) { const b = id ? this.s.bById.get(id) : undefined; return b && b.construction === undefined ? b : undefined; }
  /** the building of this kind that people of a hamlet use instead of the one by the plaza */
  near(a: Agent, kind: BuildingKind): Building | undefined {
    if (kind !== "church" && kind !== "market" && kind !== "well") return undefined;
    const h = this.hamletOf(a);
    return h && this.ready(kind === "church" ? h.chapel : kind === "market" ? h.market : h.well);
  }
  /** where a hamlet meets: around its well */
  green(a: Agent): Pt[] | undefined { const w = this.near(a, "well"); return w ? this.s.neighbourTiles(w.door, 3) : undefined; }
  /** clean water next door (factor on the risk of dying) */
  health(a: Agent) { return this.near(a, "well") ? 0.97 : 1; }
  /** how many houses there may be around this spot, and how much it draws people (wohnen.ts) */
  room(p: Pt): { cap: number; pull: number } {
    const h = this.list.find((q) => Math.hypot(q.x - p.x, q.y - p.y) <= WEILER.apart);
    return { cap: WEILER.cap[h?.market ? 2 : h?.well ? 1 : 0], pull: h ? 4 + (h.well ? 4 : 0) + (h.chapel ? 4 : 0) : 0 };
  }
  /** a hamlet with a well is a place one likes to move to */
  draws() { return this.list.some((h) => h.well) ? 0.15 : 0; }

  // ------------------------------------------------------------ daily
  daily() {
    this.register();
    this.found();
    for (const h of this.list) {
      if (h.bau && !this.s.bById.has(h.bau.id)) h.bau = undefined;
      if (!h.bau) this.plan(h);
      // the market needs somebody who trades there
      const m = this.ready(h.market);
      if (m && !this.s.living().some((a) => a.workId === m.id && a.info.job === "merchant")) {
        const a = this.people(h).filter((x) => this.s.age(x) >= 18 && this.s.age(x) < 60 && ["farmer", "woodcutter", "weaver", "merchant"].includes(x.info.job)).sort((p, q) => q.info.temperament.sociability - p.info.temperament.sociability)[0];
        if (a) { if (a.info.job !== "merchant") this.s.setJob(a, "merchant"); a.workId = m.id; this.s.addChron("misc", T.trader(a.info.name, h.name), [a.info.id], 0); }
      }
    }
  }
  /** outlying farms and cleared places where people may settle: the heart of a hamlet is one of them (also used by wohnen.ts) */
  spots(): { x: number; y: number; name: string }[] {
    const s = this.s, c = this.plaza();
    return [...s.buildings.filter((b) => b.kind === "farm" && b.construction === undefined), ...s.land.places.filter((p) => p.kind === "fertile" && p.cleared)]
      .filter((p) => Math.hypot(p.x - c.x, p.y - c.y) >= WEILER.far).map((p) => ({ x: p.x, y: p.y, name: p.name }));
  }
  private found() {
    const s = this.s, c = this.plaza();
    for (const p of this.spots()) {
      if (this.list.some((h) => Math.hypot(h.x - p.x, h.y - p.y) < WEILER.apart)) continue;
      const g = s.buildings.filter((b) => b.kind === "house" && !this.members().has(b.id) && Math.hypot(b.x - p.x, b.y - p.y) <= WEILER.radius && Math.hypot(b.x - p.x, b.y - p.y) < Math.hypot(b.x - c.x, b.y - c.y) * 0.7);
      if (g.length < WORKS.well.houses) continue;
      const free = T.names.filter((n) => !this.list.some((h) => h.name === n));
      if (!free.length) return;
      const h: Hamlet = { id: `w${this.list.length}`, name: this.r.pick(free), x: p.x, y: p.y, since: s.dayAbs() };
      this.list.push(h); this.member = undefined;
      const who = this.people(h);
      s.addChron("event", T.founded(h.name, g.length, who.length), who.slice(0, 4).map((a) => a.info.id), 0);
      for (const a of who) { s.setEmotion(a, "joy", 0.5); s.remember(a, T.foundedMem(h.name)); }
      return;
    }
  }
  private next(h: Hamlet): Good3 | undefined { return ORDER.find((k) => !h[k]); }
  private plan(h: Hamlet) {
    const s = this.s, k = this.next(h);
    if (!k) return;
    const w = WORKS[k], who = this.people(h);
    if (this.houses(h).length < w.houses || who.length < w.people) return;
    if (k === "market" && !h.right) { this.askRight(h); return; }
    if (!Object.entries(w.mat).every(([g, n]) => s.economy.has(g, n))) return;
    // the neighbours give what they can spare, the treasury adds at most half
    const rich = who.filter((a) => s.age(a) >= 18 && a.coins > 12), can = rich.reduce((n, a) => n + (a.coins - 12) * 0.3, 0);
    const own = Math.min(w.coins, can), rest = w.coins - own;
    if (rest > w.coins / 2 || rest > s.treasury * 0.3) return;
    const b = this.place(h, k);
    if (!b) return;
    for (const a of rich) a.coins -= ((a.coins - 12) * 0.3 * own) / can;
    s.treasury -= rest;
    for (const [g, n] of Object.entries(w.mat)) s.economy.take(g, n);
    h.bau = { what: k, id: b.id, done: 0, step: 0 };
    s.addChron("event", T.start[k](h.name), who.slice(0, 4).map((a) => a.info.id), 0);
    s.outbox.push(s.initMsg()); // clients rebuild the world (site + track)
  }
  private place(h: Hamlet, k: Good3): Building | undefined {
    const s = this.s, w = WORKS[k], hs = this.houses(h);
    const tr = s.transport as unknown as { groundOk(x: number, y: number, f?: boolean): boolean; nearBuilding(x: number, y: number, w: number, h: number, m: number): boolean; sideDoor(x: number, y: number, w: number, h: number, t: Pt): Pt | undefined; nearestRoad(c: Pt): Pt | undefined; addBuilding(b: Building): void; carveTrack(b: Building): void; revealSites(b: Building[]): void };
    const c = { x: hs.reduce((n, b) => n + b.x + 1, 0) / hs.length, y: hs.reduce((n, b) => n + b.y + 1, 0) / hs.length };
    const W = s.map.width, H = s.map.height, spots: { x: number; y: number; v: number }[] = [];
    for (let y = Math.max(2, Math.floor(c.y - 11)); y < Math.min(H - w.h - 2, c.y + 11); y++) for (let x = Math.max(2, Math.floor(c.x - 11)); x < Math.min(W - w.w - 2, c.x + 11); x++) {
      let ok = s.land.canBuild(x, y) && !tr.nearBuilding(x, y, w.w, w.h, 1);
      for (let yy = y; yy < y + w.h && ok; yy++) for (let xx = x; xx < x + w.w; xx++) if (!tr.groundOk(xx, yy, true) || s.map.terrain[yy * W + xx] === "field") { ok = false; break; }
      if (ok) spots.push({ x, y, v: Math.hypot(x + w.w / 2 - c.x, y + w.h / 2 - c.y) });
    }
    for (const p of spots.sort((a, b) => a.v - b.v).slice(0, 12)) {
      const door = tr.sideDoor(p.x, p.y, w.w, w.h, tr.nearestRoad(p) ?? c);
      if (!door) continue;
      const b: Building = { id: `bWl_${h.id}_${k}`, kind: w.kind, name: T.building[k](h.name), x: p.x, y: p.y, w: w.w, h: w.h, door, construction: 0 };
      tr.addBuilding(b); tr.carveTrack(b); s.indexWorld(); tr.revealSites([b]);
      return b;
    }
    return undefined;
  }
  private progress(h: Hamlet, a: Agent, min: number) {
    const s = this.s, bau = h.bau, b = bau && s.bById.get(bau.id);
    if (!bau || !b) return;
    const w = WORKS[bau.what];
    bau.done += min * (["carpenter", "smith", "woodcutter"].includes(a.info.job) ? 1.3 : 1) * (s.entw?.mult("bau") ?? 1);
    const f = clamp(bau.done / w.work);
    if (f < 1) { const st = Math.floor(f * 8); if (st !== bau.step) { bau.step = st; b.construction = Math.round(Math.min(0.99, f) * 100) / 100; s.outbox.push({ type: "building", building: b }); } return; }
    delete b.construction; h[bau.what] = b.id; const k = bau.what; h.bau = undefined; this.member = undefined;
    s.outbox.push({ type: "building", building: b });
    const who = this.people(h);
    s.addChron(k === "market" ? "festival" : "event", T.done[k](h.name, who.length), who.slice(0, 4).map((x) => x.info.id), 0);
    for (const x of who) { s.setEmotion(x, "joy", 0.6); s.remember(x, T.doneMem[k](h.name)); }
  }

  // ------------------------------------------------------------ tasks
  /** free hours: people of the hamlet build together; friends lend a hand now and then */
  freeTime(a: Agent): boolean {
    if (!this.list.some((h) => h.bau)) return false;
    const s = this.s, age = s.age(a), hr = s.hour();
    if (age < 14 || age > 68 || hr < 7 || hr > 18.5 || s.isSunday()) return false;
    const own = this.hamletOf(a), h = own?.bau ? own : this.r.chance(0.02) ? this.list.find((q) => q.bau) : undefined;
    if (!h?.bau || (own === h && !this.r.chance(0.55))) return false;
    s.assign(a, this.buildTask(h, this.r.range(60, 120)));
    return true;
  }
  private buildTask(h: Hamlet, dur: number): Task {
    const s = this.s, bau = h.bau!, b = s.bById.get(bau.id)!;
    return { kind: "weiler_bau", activity: "working", duration: dur, intentWalk: T.buildWalk[bau.what](h.name), intentDo: T.buildDo[bau.what], dest: b.door, wander: { tiles: s.neighbourTiles(b.door, 1), next: 0 }, carryDo: "tools",
      onDone: (x) => { if (h.bau?.id === bau.id) this.progress(h, x, dur); } };
  }
  /** working hours: neighbours spare a day for it, the priest rides out to a chapel */
  workTask(a: Agent, dur: number): Task | undefined {
    if (!this.list.length || dur < 50) return undefined;
    const s = this.s;
    if (a.info.job === "priest") {
      const ch = this.list.map((h) => ({ h, b: this.ready(h.chapel) })).filter((o) => o.b);
      if (!ch.length || !this.r.chance(0.15)) return undefined;
      const { h, b } = this.r.pick(ch);
      return { kind: "work", activity: "praying", duration: Math.min(dur, 90), intentWalk: T.priestWalk(h.name), intentDo: T.priestDo(h.name), dest: b!.door, enter: b!.id, onDone: () => { for (const x of this.people(h)) x.needs.faith = clamp(x.needs.faith - 0.15); } };
    }
    const h = this.hamletOf(a);
    return h?.bau && s.age(a) >= 15 && this.r.chance(["carpenter", "woodcutter"].includes(a.info.job) ? 0.3 : 0.12) ? this.buildTask(h, Math.min(dur, 150)) : undefined;
  }

  // ------------------------------------------------------------ the market right: a vote in the village council
  private dr() { return this.s.drama as unknown as { extMotions?: Record<string, unknown>; motion?: (q: unknown) => void; hasMotion?: (e: string, s?: string) => boolean }; }
  private register() {
    const dr = this.dr();
    if (this.registered || !dr?.extMotions) return;
    this.registered = true;
    const by = (q: { arg?: string }) => this.list.find((h) => h.id === q.arg);
    dr.extMotions.weiler_markt = {
      text: (q: { arg?: string }) => { const h = by(q); return T.motion(h?.name ?? "", h ? this.people(h).length : 0); },
      // traders by the plaza fear for their customers, people from out there are for it
      lean: (a: Agent) => (this.hamletOf(a) ? 0.8 : 0) + (a.beliefs.Neues ?? 0) * 0.3 + (a.beliefs.Teilen ?? 0) * 0.3 - (["merchant", "innkeeper"].includes(a.info.job) && !this.hamletOf(a) ? 0.5 : 0) + 0.12,
      apply: (q: { arg?: string }, pass: boolean) => { const h = by(q); if (!h) return ""; if (pass) h.right = true; else h.refused = this.s.dayAbs(); return T.motionDone(h.name, pass); },
    };
  }
  private askRight(h: Hamlet) {
    const dr = this.dr(), d = this.s.dayAbs();
    if (d - (h.refused ?? -999) < WEILER.again || d - (h.asked ?? -999) < WEILER.retry) return;
    if (!dr?.motion || !dr.extMotions?.weiler_markt) { h.right = true; return; }
    if (dr.hasMotion?.("weiler_markt")) return;
    h.asked = d;
    dr.motion({ kind: "ext", ext: "weiler_markt", arg: h.id, prio: 4 });
  }

  // ------------------------------------------------------------ client view
  view(): VillageOut[] {
    return this.list.map((h) => {
      const houses = this.houses(h).length, people = this.people(h).length, k = this.next(h), w = k && WORKS[k];
      const need: string[] = [];
      if (k && !h.bau) {
        if (houses < w!.houses) need.push(T.needHouses(w!.houses));
        if (people < w!.people) need.push(T.needPeople(w!.people));
        if (!need.length && k === "market" && !h.right) need.push(T.needRight);
        if (!need.length) need.push(T.needGoods);
      }
      return { name: h.name, x: h.x, y: h.y, village: !!h.market, houses, people, has: ORDER.filter((q) => h[q]), life: this.s.dorf.view(h), // [Village life]
       
        ...(k ? { next: k, ...(h.bau ? { pct: Math.round(clamp(h.bau.done / w!.work) * 100) } : { need }) } : {}) };
    });
  }
}
