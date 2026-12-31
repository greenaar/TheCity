// [River] Life on the river (server/fluss.ts, class Fluss, sim.fluss).
//  • The law "Clinker-built boats" (bootsbau) lets the council build a landing stage (project `anleger`, from 50 people). The carpenters
//    then build boats, one to three depending on the number of mouths, and two people per boat go fishing in the morning (not in winter).
//    The river has only so many fish: `stock` falls with every trip and recovers by itself.
//  • Rope ferry (project `faehre`): a second way across, far from any bridge, where it is worth it. `WorldMap.ferry` makes the row
//    passable (sim.walkCost). Whoever wants to cross waits on the bank until the raft is there, steps on, and leaves it only on the other side.
//  • Rafts (law `floesserei`): timber from far upstream when wood is short; nobody has to fell it near the village.
//  • Barge (project `kahn`, once a neighbour town is known): trips to the towns on the river (every other one) carry more, are quicker
//    and no robber can stop them (nachbarn.ts).
//  • Boats can capsize: gate "water" (reife.ts). Most people are pulled out.
// Fishers are `inside` BOAT while they are out, so nobody meets them; the client draws them in the boat.
import type { Building, RiverTrip, RiverView } from "../shared/protocol.ts";
import { riverAt } from "../shared/river.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Town } from "./nachbarn.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/fluss.ts";
import { T as DRAMA } from "./text/drama.ts";

export const FLUSS = {
  /** one boat, a second and a third from so many people on */
  boats: [1, 80, 125], boat: { bretter: 14, holz: 8, naegel: 30 }, build: 0.12,
  /** minutes on the water, catch per person and trip */
  trip: [170, 230] as const, catch: [3.5, 6.5] as const,
  /** share of the fish one trip takes; share that comes back per day */
  take: 0.005, back: 0.035, /** below this the village lets the river rest */ rest: 0.3,
  raft: { every: [10, 18] as const, wood: [45, 70] as const, pay: 12, below: 7 },
  barge: { load: 1.6, time: 0.7 },
  /** chance per trip at full force of the gate "water"; of them so many drown */
  capsize: 0.004, drown: 0.12,
  /** rows between the ferry and the nearest bridge, how far people come for it */
  ferryGap: 10, ferryReach: 22,
  /** the raft: how many it carries, tiles per minute, minutes until it casts off, places to stand */
  ferrySeats: 4, ferrySpeed: 0.7, ferryWait: 1.5, ferrySpots: [[-0.26, 0.16], [0.26, -0.16], [0.02, 0.26], [-0.02, -0.26]] as const,
};
/** `inside` of somebody who is out in a boat */
export const BOAT = "@boat";
export interface FlussSave { v: 1; boats: number; stock: number; nextRaft: number; skill: Record<string, number>; caught: number; rafts: number; lost: number; ferry?: { x: number; dir: number; on: string[]; off: number } }

export class Fluss {
  /** the raft on the ferry rope: where its middle is, which way it moves, who stands on it, when it casts off; `queue` = who waits on which bank */
  private float?: { x: number; dir: number; on: string[]; off: number }; private queue = new Map<string, { side: number; T: number }>();
  boats = 0; stock = 1; caught = 0; rafts = 0; lost = 0;
  private nextRaft = 0; private skill: Record<string, number> = {};
  /** who goes out today: boat → two people; who has been out already */
  private crews: string[][] = []; private done = new Set<string>(); private crewDay = -1;
  /** boats, rafts and barges under way (for the client) */
  private out: RiverTrip[] = []; private nextId = 1;
  private r = new Rng(1);
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 197 + 61 + Math.floor(this.s.T)); }
  save(): FlussSave { return { v: 1, boats: this.boats, stock: Math.round(this.stock * 1000) / 1000, nextRaft: this.nextRaft, skill: this.skill, caught: Math.round(this.caught), rafts: this.rafts, lost: this.lost, ferry: this.float }; }
  load(d?: FlussSave) {
    this.boats = d?.boats ?? 0; this.stock = d?.stock ?? 1; this.nextRaft = d?.nextRaft ?? 0; this.skill = d?.skill ?? {}; this.caught = d?.caught ?? 0; this.rafts = d?.rafts ?? 0; this.lost = d?.lost ?? 0; this.float = d?.ferry; this.queue.clear();
    this.out = []; this.crews = []; this.done.clear(); this.crewDay = -1; this.reseed();
    for (const a of this.s.agents.values()) if (a.inside === BOAT) a.inside = undefined; // whoever was out when the world was saved is back
  }
  landing(): Building | undefined { return this.s.buildings.find((b) => b.kind === "anleger" && b.construction === undefined); }
  has(id: string) { return (this.s.entw.built[id] ?? 0) > 0; }
  /** free tiles by the river itself (not by a brook) */
  bank() { return this.s.tiles.river.filter((p) => Math.abs(p.x + 0.5 - riverAt(this.s.map, p.y)) < 4); }
  /** rows on which something crosses the river */
  private crossings(): number[] {
    const m = this.s.map, out: number[] = [];
    for (let y = 0; y < m.height; y++) { const t = m.terrain[y * m.width + Math.round(riverAt(this.s.map, y))]; if (t !== "water" && t !== undefined) out.push(y); }
    out.push(...this.s.stege.rows()); /* [Crossings] boats do not pass stepping stones */ return out;
  }

  daily() {
    const s = this.s, r = this.r, d = s.dayAbs();
    this.stock = clamp(this.stock + FLUSS.back * (1.05 - this.stock)); this.out = this.out.filter((o) => o.until > s.T);
    for (const id of Object.keys(this.skill)) if (!s.agents.get(id)?.alive) delete this.skill[id];
    const L = this.landing(); if (!L) { this.crews = []; return; }
    // the carpenters build boats
    const P = s.reife.people(), want = FLUSS.boats.filter((n) => P >= n).length, B = FLUSS.boat;
    if (this.boats < want && !s.isSunday() && r.chance(FLUSS.build) && s.economy.has("bretter", B.bretter + 10) && s.economy.has("holz", B.holz) && s.economy.has("naegel", B.naegel)) {
      s.economy.take("bretter", B.bretter); s.economy.take("holz", B.holz); s.economy.take("naegel", B.naegel); this.boats++;
      const a = s.living().filter((x) => x.info.job === "carpenter" && !s.entw.isVisitor(x)).sort((p, q) => (q.life?.skill ?? 0) - (p.life?.skill ?? 0))[0];
      if (a) s.life.addJoy(a, 0.05);
      s.addChron("event", T.boat(a?.info.name, this.boats), a ? [a.info.id] : [], 0);
    }
    this.choose(d); this.raft(d, L);
  }

  // ------------------------------------------------------------ fishing
  private choose(d: number) {
    const s = this.s; this.crews = []; this.done.clear(); this.crewDay = d;
    if (!this.boats || s.isSunday() || s.season() === "winter" || s.krank.quarantine || this.stock < FLUSS.rest) return;
    const doy = d % 360, busy = doy >= 180 && doy < 230; // everybody is needed in the harvest
    const jobs = ["hunter", "woodcutter", "farmer"], cand = s.living().filter((a) => jobs.includes(a.info.job) && s.age(a) >= 16 && s.age(a) < 66 && !s.entw.isVisitor(a) && !s.krank.of(a) && !a.inside?.startsWith("@") && a.mournUntil < s.T && !(busy && a.info.job === "farmer"));
    const v = (a: Agent) => Math.min(1, (this.skill[a.info.id] ?? 0) / 40) * 1.5 + (a.info.job === "hunter" ? 0.4 : 0) + (1 - a.info.temperament.anxiety) * 0.4 + this.r.next() * 0.4;
    const L = cand.map((a) => ({ a, v: v(a) })).sort((p, q) => q.v - p.v).map((o) => o.a.info.id), most = Math.min(this.boats, Math.floor(cand.length / 6));
    for (let i = 0; i < most; i++) this.crews.push([L[i * 2]!, L[i * 2 + 1]!]);
  }
  /** sim.decide, in the morning before the ordinary work */
  preWork(a: Agent): boolean {
    const s = this.s, id = a.info.id, k = this.crews.findIndex((c) => c.includes(id)), h = s.hour();
    if (k < 0 || this.crewDay !== s.dayAbs() || this.done.has(id) || h < 6.5 || h >= 10.5 || s.stormUntil > s.T) return false;
    const L = this.landing(); if (!L) return false;
    this.done.add(id);
    const dur = this.r.range(...FLUSS.trip);
    s.assign(a, { kind: "boot", activity: "exploring", duration: dur, intentWalk: T.walk, intentDo: T.fish, dest: L.door, enter: BOAT, noTalk: true, onDone: (x) => this.home(x, k) });
    return true;
  }
  /** sim.arrive: somebody steps into the boat; the first one casts off */
  board(a: Agent) {
    const s = this.s, k = this.crews.findIndex((c) => c.includes(a.info.id)), L = this.landing(); if (k < 0 || !L) return;
    const o = this.out.find((x) => x.boat === k && x.kind === "fish" && x.until > s.T);
    if (o) { o.n = Math.min(2, o.n + 1); return; }
    this.out.push({ id: this.nextId++, kind: "fish", boat: k, from: s.T, until: s.T + (a.task?.duration ?? 180), y0: L.door.y, y1: this.spot(L.door.y), n: 1 });
  }
  /** a quiet stretch of water that can be reached without passing a bridge */
  private spot(y0: number): number {
    const F = this.s.map.ferry, X = [...this.crossings(), ...(F ? [F.y] : [])], H = this.s.map.height, up = Math.max(1, ...X.filter((y) => y < y0).map((y) => y + 2)), down = Math.min(H - 2, ...X.filter((y) => y > y0).map((y) => y - 2)), a = Math.max(up, y0 - 14), b = Math.min(down, y0 + 14);
    if (b <= a) return y0;
    const L = [0, 1, 2].map(() => Math.round(this.r.range(a, b))); return L.sort((p, q) => Math.abs(q - y0) - Math.abs(p - y0))[0]!;
  }
  private home(a: Agent, k: number) {
    const s = this.s, id = a.info.id; if (a.inside === BOAT) a.inside = undefined;
    const storm = s.stormUntil > s.T;
    if (this.r.chance(FLUSS.capsize * s.reife.level("water") * (storm ? 6 : 1))) { this.capsize(this.crews[k]?.map((x) => s.agents.get(x)).filter((x): x is Agent => !!x?.alive) ?? [a]); return; }
    const sk = this.skill[id] = (this.skill[id] ?? 0) + 1;
    const n = this.r.range(...FLUSS.catch) * (0.3 + 0.7 * this.stock) * (0.8 + 0.4 * Math.min(1, sk / 40)) * Math.min(1.6, s.entw.mult("fisch")) * (storm ? 0.3 : 1);
    this.stock = clamp(this.stock - FLUSS.take); this.caught += n; s.economy.add("fisch", n, "boot"); a.coins += n * 0.08;
    if (sk === 40) { s.remember(a, T.oldHandMem); s.addChron("misc", T.oldHand(a.info.name), [id], 0); s.life.addJoy(a, 0.08); }
    else if (this.r.chance(0.02)) this.big(a);
  }
  private big(a: Agent) { const s = this.s; s.economy.add("fisch", 14, "boot"); s.life.addJoy(a, 0.04); s.remember(a, T.bigMem); s.story("grosserfang", 15, "event", T.big(a.info.name), [a.info.id], 0); }
  /** a boat turns over: people are pulled out wet and cold, rarely somebody drowns */
  private capsize(L: Agent[]) {
    const s = this.s, r = this.r; if (!L.length) return; this.lost++;
    if (this.boats > 0 && r.chance(0.5)) this.boats--;
    const dead = r.chance(FLUSS.drown * L.length / 2) ? L.sort((p, q) => s.age(q) - s.age(p))[0]! : undefined, saved = L.filter((a) => a !== dead), helper = s.living().filter((a) => !L.includes(a) && s.age(a) >= 16 && !a.inside && !s.entw.isVisitor(a)).sort((p, q) => q.info.conscience - q.info.temperament.anxiety - (p.info.conscience - p.info.temperament.anxiety))[0];
    s.addChron("event", T.capsize(L.map((a) => a.info.name), helper?.info.name), [...L.map((a) => a.info.id), ...(helper ? [helper.info.id] : [])], 0);
    for (const a of saved) { s.setEmotion(a, "fear", 0.8); s.remember(a, T.capsizeMem); s.krank.infect(a, "cold"); if (helper) { s.setRel(a, helper, (a.rel[helper.info.id] ?? 0) + 0.3); } }
    if (helper) { s.drama.addRep(helper, 0.12); s.life.addJoy(helper, 0.05); }
    if (dead) { if (dead.inside === BOAT) dead.inside = undefined; s.die(dead, DRAMA.causeDrowned); }
  }
  /** god mode (drama.ts): exempt from the gate */
  god(ev: "boat_accident" | "big_catch") {
    const s = this.s, L = s.living().filter((a) => s.age(a) >= 16 && s.age(a) < 66 && !s.entw.isVisitor(a) && !a.inside?.startsWith("@")); if (!L.length) return;
    const by = [...L].sort((p, q) => (this.skill[q.info.id] ?? 0) - (this.skill[p.info.id] ?? 0));
    if (ev === "big_catch") { const a = by[0]!; this.stock = 1; s.economy.add("fisch", Math.round(s.living().length * 1.2), "boot"); s.life.addJoy(a, 0.06); s.addChron("event", T.swarm(a.info.name), [a.info.id], 0); }
    else this.capsize(by.slice(0, 2));
  }

  // ------------------------------------------------------------ rafts and the barge
  private raft(d: number, L: Building) {
    const s = this.s, R = FLUSS.raft; if (!s.discovered.includes("floesserei") || s.season() === "winter" || d < this.nextRaft || s.isSunday()) return;
    if (s.economy.stock().holz > s.reife.people() * R.below || s.treasury < R.pay + 40) return;
    this.nextRaft = d + this.r.int(...R.every); const n = this.r.int(...R.wood); s.treasury -= R.pay; s.economy.add("holz", n, "floss"); this.rafts++;
    this.launch("raft", 1, L.door.y, 150, 540);
    if (this.rafts === 1) s.addChron("event", T.firstRaft(n), [], 0); else s.story("floss", 40, "misc", T.raft(n), [], 0);
  }
  /** something travels along the river: from row y0 to row y1, `at` minutes after midnight or right now */
  private launch(kind: RiverTrip["kind"], y0: number, y1: number, dur: number, at?: number) {
    const T0 = at === undefined ? this.s.T : Math.max(this.s.T, this.s.dayAbs() * 1440 + at); this.out.push({ id: this.nextId++, kind, boat: 0, from: T0, until: T0 + dur, y0, y1, n: 2 });
  }
  /** the towns that lie on the river: every other one */
  reaches(t: Town) { return Number(t.id.slice(1)) % 2 === 0; }
  /** a trip to this town goes by barge */
  barge(t: Town) { return this.has("kahn") && !!this.landing() && this.reaches(t); }
  bargeOut(home: boolean) { const L = this.landing(); if (!L) return; const end = this.s.map.height - 2; this.launch("barge", home ? end : L.door.y, home ? L.door.y : end, 200, this.s.hour() < 7 ? 480 : undefined); }

  // ------------------------------------------------------------ ferry
  /** the best row for a ferry: far from every crossing, firm ground on both banks, something worth reaching on either side */
  ferrySite(): { y: number; x0: number; x1: number } | undefined {
    const s = this.s, m = s.map, W = m.width, d = s.dayAbs(), L = this.landing(); if (m.ferry) return undefined;
    if (this.siteCache?.day === d && this.siteCache.at === L?.id) return this.siteCache.site;
    const X = this.crossings(), goals = [...s.buildings.filter((b) => b.kind !== "graveyard").map((b) => ({ x: b.door.x, y: b.door.y, w: b.kind === "house" || b.kind === "farm" ? 1 : 0.6 })), ...s.land.places.filter((p) => p.found !== undefined && !p.hazard).map((p) => ({ x: p.x, y: p.y, w: 1.5 }))];
    const ground = (x: number, y: number) => x > 0 && x < W && s.walkable(y * W + x) && m.terrain[y * W + x] !== "rock";
    let best: { y: number; x0: number; x1: number; v: number } | undefined;
    for (let y = 3; y < m.height - 3; y++) {
      if (X.some((c) => Math.abs(c - y) < FLUSS.ferryGap) || (L && Math.abs(L.door.y - y) < 6)) continue; // clear of the bridges and of the landing stage
      let x0 = Math.round(riverAt(this.s.map, y)), x1 = x0; if (m.terrain[y * W + x0] !== "water") continue;
      while (m.terrain[y * W + x0 - 1] === "water") x0--; while (m.terrain[y * W + x1 + 1] === "water") x1++;
      if (x1 - x0 > 5 || !ground(x0 - 1, y) || !ground(x1 + 1, y) || !s.land.known[y * W + x0 - 1] || !s.land.known[y * W + x1 + 1]) continue;
      const side = (east: boolean) => goals.reduce((n, g) => n + ((east ? g.x > x1 : g.x < x0) ? g.w * Math.max(0, 1 - Math.hypot(g.x - (x0 + x1) / 2, g.y - y) / FLUSS.ferryReach) : 0), 0);
      const v = Math.min(side(false), side(true) * 2); if (v > 0.35 && (!best || v > best.v)) best = { y, x0, x1, v };
    }
    const site = best && { y: best.y, x0: best.x0, x1: best.x1 }; this.siteCache = { day: d, at: L?.id, site }; return site;
  }
  private siteCache?: { day: number; at?: string; site?: { y: number; x0: number; x1: number } };
  openFerry() { const f = this.ferrySite(); if (!f) return; this.s.map.ferry = f; this.s.outbox.push(this.s.initMsg()); }
  /** tile number: is this water the way of the ferry? */
  onFerry(i: number): boolean { const f = this.s.map.ferry, W = this.s.map.width; return !!f && (i / W | 0) === f.y && i % W >= f.x0 && i % W <= f.x1; }
  /** the tile on the bank in front of the raft: -1 = west, 1 = east */
  private shore(side: number) { const f = this.s.map.ferry!; return { x: side < 0 ? f.x0 - 1 : f.x1 + 1, y: f.y }; }
  /** sim.planPath: whoever is on the raft goes on from the bank it is heading for */
  lands(a: Agent) { const R = this.float; if (!R || !this.s.map.ferry || !R.on.includes(a.info.id)) return undefined; const f = this.s.map.ferry; return this.shore(R.dir || (R.x < (f.x0 + f.x1 + 1) / 2 ? 1 : -1)); }
  /** sim.move: true = waits for the raft or stands on it */
  ferried(a: Agent): boolean {
    const f = this.s.map.ferry, R = this.float; if (!f) return false; if (R?.on.includes(a.info.id)) return true;
    const p = a.path[a.pathIdx]; if (!p || Math.floor(p.y) !== f.y || p.x < f.x0 || p.x >= f.x1 + 1) return false;
    let k = a.pathIdx; const wet = (q: { x: number; y: number }) => Math.floor(q.y) === f.y && q.x >= f.x0 && q.x < f.x1 + 1; while (k < a.path.length && wet(a.path[k]!)) k++;
    const mid = (f.x0 + f.x1 + 1) / 2, side = a.x < mid ? -1 : 1, end = a.path[k]; if (!end || (end.x < mid ? -1 : 1) === side) return false; // only along the edge
    if (Math.hypot(this.shore(side).x + 0.5 - a.x, f.y + 0.5 - a.y) > 1.6) return false;
    this.queue.set(a.info.id, { side, T: this.s.T }); return true;
  }
  /** sim.step: the raft goes over when somebody stands on it, and comes across empty when somebody waits on the other bank */
  drift(dt: number) {
    const s = this.s, f = s.map.ferry; if (!f) { this.float = undefined; return; } const lo = f.x0 + 0.5, hi = f.x1 + 0.5, R = (this.float ??= { x: lo, dir: 0, on: [], off: 0 }), who = (id: string) => s.agents.get(id);
    R.on = R.on.filter((id) => { const a = who(id); return !!a?.alive && !a.inside && Math.hypot(a.x - R.x, a.y - f.y - 0.5) < 2; }); // taken away by somebody or something else
    for (const [id, q] of this.queue) if (s.T - q.T > 2 + dt * 2 || who(id)?.phase !== "walk" || who(id)?.inside) this.queue.delete(id);
    if (R.dir) {
      R.x = clamp(R.x + R.dir * FLUSS.ferrySpeed * dt, lo, hi);
      if (R.x === (R.dir > 0 ? hi : lo)) { // ashore: everybody off, and on from here
        const on = R.on, b = this.shore(R.dir); R.on = []; R.dir = 0;
        for (const id of on) { const a = who(id)!; a.x = b.x + 0.5; a.y = b.y + 0.5; a.path = []; a.pathIdx = 0; if (a.phase === "walk" && a.task?.dest && !s.planPath(a, a.task.dest, !a.task.enter)) s.arrive(a); }
      }
    } else {
      const side = R.x < (lo + hi) / 2 ? -1 : 1; R.x = side < 0 ? lo : hi;
      for (const [id, q] of this.queue) if (q.side === side && R.on.length < FLUSS.ferrySeats) { const a = who(id)!; if (!R.on.length) R.off = s.T + FLUSS.ferryWait; R.on.push(id); this.queue.delete(id); a.facing = side < 0 ? "e" : "w"; }
      if (R.on.length ? s.T >= R.off : [...this.queue.values()].some((q) => q.side !== side)) R.dir = -side;
    }
    R.on.forEach((id, i) => { const a = who(id)!, [ox, oy] = FLUSS.ferrySpots[i % FLUSS.ferrySpots.length]!; a.x = R.x + ox; a.y = f.y + 0.5 + oy; a.moving = false; });
  }

  notes(a: Agent): string[] { const n = this.skill[a.info.id] ?? 0; return n >= 8 ? [T.note(n)] : []; }
  view(): RiverView | undefined {
    const L = this.landing(); if (!L && !this.s.map.ferry) return undefined;
    return { boats: this.boats, stock: Math.round(this.stock * 100), caught: Math.round(this.caught), rafts: this.rafts, barge: this.has("kahn"), ferry: !!this.s.map.ferry, ...(this.float ? { raft: Math.round(this.float.x * 10) / 10 } : {}), ...(L ? { landing: { x: L.x, y: L.y, w: L.w, h: L.h, row: L.door.y } } : {}), out: this.out.filter((o) => o.until > this.s.T && o.from <= this.s.T + 5), bridges: [...this.crossings(), ...(this.s.map.ferry ? [this.s.map.ferry.y] : [])] };
  }
}
