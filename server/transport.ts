// TheCity — "Transport": the work sites of the production chain become real buildings, and carts move goods.
//
//  • Sites (once, then saved with the buildings): pit house with a windlass next to the ore mine ("mine"),
//    charcoal kiln around the charcoal stack ("kiln"), smelting furnace beside the smithy ("smelter"); each gets a dirt
//    track (cart track) to the nearest road so carts and people can find it.
//  • Carts: observes the real transfers of the simulation (ore mined, charcoal drawn, tools handed out,
//    nails taken for house work, iron bought/sold, harvest, flour, timber) and emits small `cart` messages.
//    The client animates them along the road-preferring path. Hand carts of villagers who carry ore,
//    charcoal, wood, grain or flour are drawn by the client from AgentState.carrying (no message needed).
//
// sim.ts only calls `transport.step()` (marked [Transport]). Nothing here touches the simulation rng.
import type { Building, BuildingKind, CartTrip } from "../shared/protocol.ts";
import type { Sim } from "./sim.ts";
import { astar } from "./astar.ts";
import { T } from "./text/transport.ts";

interface Pt { x: number; y: number }
type Load = CartTrip["load"];

const MAX_ACTIVE = 7;               // concurrent carts (server side)
const SPEED = { hand: 1.15, ox: 0.8, horse: 1.4 }; // tiles per village minute
const MAX_TRACK = 30;               // longest cart track that is carved
export const SITE_KINDS: BuildingKind[] = ["mine", "kiln", "smelter"];

/** tiny local rng (mulberry32) so visuals never shift the simulation's random sequence */
function mulberry(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export class Transport {
  private rnd: () => number;
  private active: { id: number; end: number; key: string }[] = [];
  private nextId = 1;
  private lastObs = -1;
  private lastSiteCheck = -1;
  private lastDay = -1;
  /** counters of other modules seen last time (smithy.stats …) */
  private seen: Record<string, number> | null = null;
  private acc: Record<string, number> = {};
  private toolSnap: Record<string, number> = {};
  private jobSnap = new Set<string>();
  private pending: { at: number; kind: CartTrip["kind"]; load: Load; from: Pt; to: Pt; label: string; key: string }[] = [];
  /** statistics for tests / docs */
  stats: Record<string, number> = {};

  constructor(private s: Sim) { this.rnd = mulberry(13); }
  /** Sim.initFresh / Sim.load: only then the seed of the world is known (`at` = village minute, so a restart does not repeat the same dice) */
  reseed(at = 0) { this.rnd = mulberry(this.s.seed * 977 + 13 + Math.floor(at)); }

  private cnt(k: string, v = 1) { this.stats[k] = (this.stats[k] ?? 0) + v; }
  private chance(p: number) { return this.rnd() < p; }
  private pick<T>(a: T[]): T { return a[Math.floor(this.rnd() * a.length)]!; }
  private byKind(k: BuildingKind) { return this.s.buildings.find((b) => b.kind === k); }
  private get sm() { return this.s.smithy; }

  // ------------------------------------------------------------ main hook (every sim step)
  step() {
    const s = this.s;
    const hourIdx = Math.floor(s.T / 60);
    if (hourIdx !== this.lastSiteCheck) { this.lastSiteCheck = hourIdx; this.ensureSites(); }
    const d = s.dayAbs();
    if (d !== this.lastDay) { this.lastDay = d; this.daily(); }
    const q = Math.floor(s.T / 15);
    if (q !== this.lastObs) { this.lastObs = q; this.observe(); }
    if (this.pending.length) {
      for (const p of [...this.pending]) if (s.T >= p.at) {
        this.pending.splice(this.pending.indexOf(p), 1);
        this.send(p.kind, p.load, p.from, p.to, p.label, p.key);
      }
    }
  }

  // ------------------------------------------------------------ sites as buildings
  private ter(x: number, y: number) { const W = this.s.map.width; return x < 0 || y < 0 || x >= W || y >= this.s.map.height ? "water" : this.s.map.terrain[y * W + x]; }
  private groundOk(x: number, y: number, allowForest = true) {
    const t = this.ter(x, y);
    return (t === "grass" || t === "meadow" || t === "sand" || (allowForest && t === "forest")) && !this.s.blocked[y * this.s.map.width + x] && !this.s.freizeit?.onPlay(x, y);
  }
  private nearBuilding(x: number, y: number, w: number, h: number, margin: number, except?: Building) {
    return this.s.buildings.some((b) => b !== except && b.kind !== "graveyard" && x < b.x + b.w + margin && x + w + margin > b.x && y < b.y + b.h + margin && y + h + margin > b.y)
      || this.s.buildings.some((b) => b.kind === "graveyard" && x < b.x + b.w && x + w > b.x && y < b.y + b.h && y + h > b.y);
  }
  private reachable(from: Pt, to: Pt) {
    const W = this.s.map.width;
    return !!astar(W, this.s.map.height, this.s.walkCost, from.y * W + from.x, to.y * W + to.x, 1);
  }

  /** create missing site buildings (ore mine open → pit house + smelting furnace; charcoal stack built → charcoal kiln) */
  ensureSites() {
    const s = this.s, sm = this.sm;
    if (!sm) return;
    const added: Building[] = [];
    if (sm.meiler && !this.byKind("kiln")) { const b = this.placeKiln(sm.meiler); if (b) added.push(b); }
    if (sm.pitOpen && sm.pit && !this.byKind("mine")) { const b = this.placeMine(sm.pit); if (b) added.push(b); }
    if (sm.pitOpen && !this.byKind("smelter")) { const b = this.placeSmelter(); if (b) added.push(b); }
    if (!added.length) return;
    for (const b of added) this.carveTrack(b);
    s.indexWorld();
    this.revealSites(added);
    s.outbox.push(s.initMsg()); // clients rebuild the world (new buildings + tracks)
  }

  private addBuilding(b: Building) {
    const s = this.s, W = s.map.width;
    // trees and bushes on the footprint go
    const mg = b.kind === "smelter" ? 0.4 : b.kind === "mine" ? 2.2 : 1.8; // a small clearing around the site so it can be seen
    const inBox = (px: number, py: number) => px >= b.x - mg && px < b.x + b.w + mg && py >= b.y - mg && py < b.y + b.h + mg;
    s.map.props = s.map.props.filter((p) => !inBox(p.x, p.y));
    for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) if (s.map.terrain[y * W + x] === "forest") s.map.terrain[y * W + x] = "grass";
    s.buildings.push(b);
    s.indexWorld();
    this.cnt("site:" + b.kind);
  }
  private sideDoor(x: number, y: number, w: number, h: number, toward: Pt): Pt | undefined {
    const c: Pt[] = [];
    for (let i = 0; i < w; i++) { c.push({ x: x + i, y: y + h }, { x: x + i, y: y - 1 }); }
    for (let j = 0; j < h; j++) { c.push({ x: x + w, y: y + j }, { x: x - 1, y: y + j }); }
    const ok = c.filter((p) => { const t = this.ter(p.x, p.y); return t !== "water" && t !== "rock" && !this.s.blocked[p.y * this.s.map.width + p.x]; });
    ok.sort((p, q) => Math.hypot(p.x - toward.x, p.y - toward.y) - Math.hypot(q.x - toward.x, q.y - toward.y));
    return ok[0];
  }

  private placeKiln(m: { x: number; y: number }): Building | undefined {
    const s = this.s;
    let x = m.x - 1, y = m.y - 1, w = 3, h = 3;
    let ok = true;
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) { const t = this.ter(xx, yy); if (t === "water" || t === "road" || t === "plaza" || t === "field" || s.blocked[yy * s.map.width + xx]) ok = false; }
    if (!ok || this.nearBuilding(x, y, w, h, 1)) { x = m.x; y = m.y; w = 1; h = 1; }
    const road = this.nearestRoad({ x: m.x, y: m.y });
    const door = this.sideDoor(x, y, w, h, road ?? { x: m.x, y: m.y + 3 });
    if (!door) return undefined;
    const b: Building = { id: "bSiteKiln", kind: "kiln", name: T.kilnName, x, y, w, h, door };
    this.addBuilding(b);
    return b;
  }

  private placeMine(p: { x: number; y: number; mx: number; my: number; name: string }): Building | undefined {
    const s = this.s, W = s.map.width;
    const mouth = { x: p.mx, y: p.my };
    const smithy = this.byKind("smithy");
    let best: { x: number; y: number; w: number; h: number; v: number } | undefined;
    for (const [w, h] of [[3, 2], [2, 3], [2, 2]] as const) {
      for (let y = mouth.y - 6; y <= mouth.y + 6; y++) for (let x = mouth.x - 6; x <= mouth.x + 6; x++) {
        let forest = 0, ok = true;
        for (let yy = y; yy < y + h && ok; yy++) for (let xx = x; xx < x + w; xx++) {
          if (Math.abs(xx - mouth.x) <= 1 && Math.abs(yy - mouth.y) <= 1 && !(Math.abs(xx - mouth.x) + Math.abs(yy - mouth.y) === 2)) { ok = false; break; } // keep the mouth and its sides free
          if (!this.groundOk(xx, yy)) { ok = false; break; }
          if (this.ter(xx, yy) === "forest") forest++;
        }
        if (!ok || this.nearBuilding(x, y, w, h, 1)) continue;
        const cx = x + w / 2, cy = y + h / 2;
        const v = Math.hypot(cx - mouth.x - 0.5, cy - mouth.y - 0.5) + forest * 0.5 - w * h * 0.25;
        if (!best || v < best.v) best = { x, y, w, h, v };
      }
    }
    if (!best) return undefined;
    // the mouth must stay reachable from the village
    for (let yy = best.y; yy < best.y + best.h; yy++) for (let xx = best.x; xx < best.x + best.w; xx++) s.blocked[yy * W + xx] = 1;
    const reach = !smithy || this.reachable(smithy.door, mouth);
    for (let yy = best.y; yy < best.y + best.h; yy++) for (let xx = best.x; xx < best.x + best.w; xx++) s.blocked[yy * W + xx] = 0;
    if (!reach) return undefined;
    // the hut faces south (towards the usual camera view and away from the rock face) when that side is free
    const door = this.sideDoor(best.x, best.y, best.w, best.h, { x: best.x + best.w / 2 - 0.5, y: best.y + best.h + 6 });
    if (!door) return undefined;
    const b: Building = { id: "bSiteMine", kind: "mine", name: p.name || T.mineName, x: best.x, y: best.y, w: best.w, h: best.h, door };
    this.addBuilding(b);
    return b;
  }

  private placeSmelter(): Building | undefined {
    const s = this.s, sb = this.byKind("smithy");
    if (!sb) return undefined;
    const plaza = s.tiles.plaza[0];
    let best: { x: number; y: number; v: number } | undefined;
    for (let y = sb.y - 1; y <= sb.y + sb.h; y++) for (let x = sb.x - 1; x <= sb.x + sb.w; x++) {
      if (x >= sb.x && x < sb.x + sb.w && y >= sb.y && y < sb.y + sb.h) continue;
      if (!this.groundOk(x, y, false)) continue;
      if (Math.abs(x - sb.door.x) <= 1 && Math.abs(y - sb.door.y) <= 1) continue;
      if (this.nearBuilding(x, y, 1, 1, 1, sb)) continue;
      const corner = (x < sb.x || x >= sb.x + sb.w) && (y < sb.y || y >= sb.y + sb.h);
      const v = Math.hypot(x - sb.door.x, y - sb.door.y) + (corner ? 1.5 : 0);
      if (!best || v < best.v) best = { x, y, v };
    }
    if (!best) return undefined;
    const W = s.map.width;
    s.blocked[best.y * W + best.x] = 1;
    const reach = !plaza || this.reachable(sb.door, plaza);
    s.blocked[best.y * W + best.x] = 0;
    if (!reach) return undefined;
    // door (where the smith stands): a free side tile, not inside the smithy, nearest to the smithy door
    const door = this.sideDoor(best.x, best.y, 1, 1, sb.door);
    if (!door) return undefined;
    const b: Building = { id: "bSiteOfen", kind: "smelter", name: T.smelterName, x: best.x, y: best.y, w: 1, h: 1, door };
    this.addBuilding(b);
    return b;
  }

  private nearestRoad(c: Pt): Pt | undefined {
    const s = this.s, W = s.map.width, T = s.map.terrain;
    let best = -1, bd = 1e9;
    for (let i = 0; i < T.length; i++) if (T[i] === "road" || T[i] === "plaza") { const d = Math.hypot((i % W) - c.x, ((i / W) | 0) - c.y); if (d < bd) { bd = d; best = i; } }
    return best < 0 ? undefined : { x: best % W, y: (best / W) | 0 };
  }
  /** Cart track: a dirt road from the site door to the nearest road (fields are crossed, not converted) */
  private carveTrack(b: Building) {
    const s = this.s, W = s.map.width, T = s.map.terrain;
    const road = this.nearestRoad(b.door);
    if (!road || Math.hypot(road.x - b.door.x, road.y - b.door.y) > MAX_TRACK) return;
    const cost = (i: number) => {
      if (s.blocked[i] || s.freizeit?.playTile(i)) return Infinity;
      switch (T[i]) { case "water": return Infinity; case "road": case "plaza": return 1; case "field": return 9; case "rock": return 14; case "forest": return 3.2; default: return 2.2; }
    };
    const p = astar(W, s.map.height, cost, b.door.y * W + b.door.x, road.y * W + road.x, 1);
    if (!p || p.length > MAX_TRACK * 1.6) return;
    let n = 0;
    for (const i of p) if (T[i] === "grass" || T[i] === "meadow" || T[i] === "forest" || T[i] === "sand") { T[i] = "road"; n++; }
    const onRoad = (px: number, py: number) => T[Math.floor(py) * W + Math.floor(px)] === "road";
    s.map.props = s.map.props.filter((pr) => !onRoad(pr.x, pr.y));
    this.cnt("trackTiles", n);
  }
  /** the sites must not lie under the fog of war */
  private revealSites(bs: Building[]) {
    const land = this.s.land as unknown as { known?: Uint8Array; fogDirty?: boolean; frontier?: unknown; W?: number };
    if (!land.known) return;
    const W = this.s.map.width, H = this.s.map.height;
    let n = 0;
    for (const b of bs) for (let y = Math.max(0, b.y - 4); y <= Math.min(H - 1, b.y + b.h + 4); y++) for (let x = Math.max(0, b.x - 4); x <= Math.min(W - 1, b.x + b.w + 4); x++) {
      const i = y * W + x;
      if (!land.known[i]) { land.known[i] = 1; n++; }
    }
    if (n) { land.fogDirty = true; land.frontier = undefined; this.cnt("revealed", n); }
  }

  // ------------------------------------------------------------ carts
  private path(from: Pt, to: Pt): number[] | null {
    const s = this.s, W = s.map.width, T = s.map.terrain;
    const a = from.y * W + from.x, b = to.y * W + to.x;
    const cost = (i: number) => {
      if (i === a || i === b) return 1;
      if (s.blocked[i]) return Infinity;
      switch (T[i]) { case "water": return Infinity; case "road": case "plaza": return 1; case "field": return 4; case "rock": return 9; case "forest": return 4.5; default: return 2.6; }
    };
    const p = astar(W, s.map.height, cost, a, b, 1);
    if (!p || p.length < 3) return null;
    // keep only the corners
    const out: number[] = [];
    let pdx = 99, pdy = 99;
    for (let k = 0; k < p.length; k++) {
      const x = p[k]! % W, y = (p[k]! / W) | 0;
      const nx = k + 1 < p.length ? p[k + 1]! % W : x, ny = k + 1 < p.length ? (p[k + 1]! / W) | 0 : y;
      const dx = nx - x, dy = ny - y;
      if (k === 0 || k === p.length - 1 || dx !== pdx || dy !== pdy) out.push(x + 0.5, y + 0.5);
      pdx = dx; pdy = dy;
    }
    return out;
  }
  private busy(key: string) { return this.active.some((t) => t.key === key); }
  /** emit one cart trip (returns false when capped / no path) */
  send(kind: CartTrip["kind"], load: Load, from: Pt, to: Pt, label: string, key = `${load}:${kind}`): boolean {
    const s = this.s;
    if (kind === "ox" && s.pferde.drawn()) kind = "horse"; // [Horses]
    this.active = this.active.filter((t) => t.end > s.T);
    if (this.active.length >= MAX_ACTIVE || this.busy(key)) { this.cnt("skipped"); return false; }
    const path = this.path(from, to);
    if (!path) { this.cnt("noPath"); return false; }
    let len = 0;
    for (let k = 2; k < path.length; k += 2) len += Math.hypot(path[k]! - path[k - 2]!, path[k + 1]! - path[k - 1]!);
    if (len < 3) return false;
    const dur = Math.round((len / SPEED[kind]) * 10) / 10;
    const trip: CartTrip = { id: this.nextId++, kind, load, path, dur, label };
    this.active.push({ id: trip.id, end: s.T + dur, key });
    s.outbox.push({ type: "cart", cart: trip });
    this.cnt("carts"); this.cnt(`${kind}:${load}`); this.cnt("cartTiles", Math.round(len));
    return true;
  }
  private later(minutes: number, kind: CartTrip["kind"], load: Load, from: Pt, to: Pt, label: string, key?: string) {
    this.pending.push({ at: this.s.T + minutes, kind, load, from, to, label, key: key ?? `${load}:${kind}:${to.x},${to.y}` });
  }
  private dayTime() { const h = this.s.hour(); return h >= 6.5 && h < 19; }

  /** snapshot of counters other modules keep (deltas = real transfers) */
  private counters(): Record<string, number> {
    const st = (this.sm?.stats ?? {}) as Record<string, number>;
    const g = (k: string) => st[k] ?? 0;
    return {
      ore: g("ore"), coal: g("coal"), iron: g("iron"), importIron: g("importIron"), nails: g("taken:naegel"),
      sold: g("sold:werkzeug") + g("sold:naegel") + g("sold:spiesse"), toolsGiven: g("toolsGiven"), woodDelivered: g("woodDelivered"),
    };
  }

  private observe() {
    const s = this.s, sm = this.sm;
    const c = this.counters();
    if (!this.seen) { this.seen = c; return; }
    for (const k of Object.keys(c)) this.acc[k] = (this.acc[k] ?? 0) + Math.max(0, c[k]! - (this.seen[k] ?? 0));
    this.seen = c;
    const smithy = this.byKind("smithy"), ofen = this.byKind("smelter") ?? smithy, mine = this.byKind("mine"), kiln = this.byKind("kiln");
    const day = this.dayTime();
    const workday = !s.isSunday();
    // ore: an ox cart for every ~3 units hewn
    if (mine && ofen && day && (this.acc.ore ?? 0) >= 3) {
      if (this.send("ox", "ore", mine.door, ofen.door, T.oreCart)) this.acc.ore = Math.max(0, this.acc.ore! - 3);
    }
    // charcoal drawn from the charcoal stack: sacks to the smithy
    if (kiln && smithy && day && (this.acc.coal ?? 0) >= 6) {
      if (this.send("ox", "charcoal", kiln.door, smithy.door, T.charcoalCart)) this.acc.coal = Math.max(0, this.acc.coal! - 12);
    }
    // iron bought from the town
    if (smithy && day && (this.acc.importIron ?? 0) >= 1) {
      const edge = this.chance(0.5) ? s.tiles.eastEdge : s.tiles.westEdge;
      if (this.send("ox", "iron", edge, smithy.door, T.ironCart)) this.acc.importIron = 0;
    }
    // surplus sold to travelling traders
    if (smithy && day && (this.acc.sold ?? 0) >= 1) {
      const edge = this.chance(0.5) ? s.tiles.eastEdge : s.tiles.westEdge;
      if (this.send("ox", "tools", smithy.door, edge, T.toolsSoldCart)) this.acc.sold = 0;
    }
    // nails for house work: smithy → the house being worked on
    if (smithy && day && (this.acc.nails ?? 0) >= 20) {
      const jobs = ((s.houses as unknown as { jobs?: { house: string }[] }).jobs ?? []);
      const hb = jobs.length ? s.bById.get(jobs[jobs.length - 1]!.house) : undefined;
      if (!hb || this.send("hand", "nails", smithy.door, hb.door, T.nailsCart(hb.name), "nails:" + hb.id)) this.acc.nails = 0;
    }
    if (!day || !workday) return;
    const h = s.hour();
    // timber: the woodcutters bring logs out of the forest
    const wc = this.byKind("woodcutter");
    if (wc && h >= 8 && h < 17) {
      const cutters = s.living().filter((a) => a.info.job === "woodcutter" && !a.inside && a.phase === "do" && a.task?.kind === "work" && s.map.terrain[Math.floor(a.y) * s.map.width + Math.floor(a.x)] === "forest");
      if (cutters.length && this.chance(0.07 * Math.min(3, cutters.length))) {
        const a = this.pick(cutters);
        this.send("ox", "logs", s.nearestWalkable(Math.floor(a.x), Math.floor(a.y)), wc.door, T.logsCart, "logs:wald");
      }
    }
    // grain: harvest carts from the fields to the mill (late summer + autumn)
    const mill = this.byKind("mill");
    const dIn = s.dayAbs() % 360;
    if (mill && h >= 8.5 && h < 17.5 && ((dIn >= 150 && dIn < 180) || (dIn >= 180 && dIn < 250))) {
      const farmers = s.living().filter((a) => a.info.job === "farmer" && !a.inside && a.phase === "do" && s.map.terrain[Math.floor(a.y) * s.map.width + Math.floor(a.x)] === "field");
      if (farmers.length >= 2 && this.chance(dIn >= 180 ? 0.14 : 0.06)) {
        const a = this.pick(farmers);
        this.send("ox", "grain", s.nearestWalkable(Math.floor(a.x), Math.floor(a.y)), mill.door, T.grainCart, "grain:" + Math.floor(this.rnd() * 2));
      }
    }
  }

  daily() {
    const s = this.s, sm = this.sm;
    if (!sm) return;
    // tools handed out last night: the smith's boy wheels them to the households in the morning
    const smithy = this.byKind("smithy");
    const tools = sm.tools ?? {};
    if (smithy) for (const [id, q] of Object.entries(tools)) {
      if (q >= 0.99 && (this.toolSnap[id] ?? 1) < 0.99) {
        const a = s.agents.get(id), hb = a?.alive ? s.bById.get(a.info.homeId) : undefined;
        if (hb) this.later(8 * 60 + Math.floor(this.rnd() * 6 * 60), "hand", "tools", smithy.door, hb.door, T.newToolCart(a!.info.name), "tools:" + hb.id);
      }
    }
    this.toolSnap = { ...tools };
    // flour: mill → bakery every working morning
    const mill = this.byKind("mill"), bakery = this.byKind("bakery");
    const dIn = s.dayAbs() % 360;
    if (mill && bakery && !s.isSunday() && (dIn >= 170 || this.chance(0.6))) this.later(7 * 60 + Math.floor(this.rnd() * 3 * 60), dIn >= 180 && dIn < 270 ? "ox" : "hand", "flour", mill.door, bakery.door, T.flourCart, "flour");
    // timber for new house work [Houses]: one ox cart of logs from the woodcutter
    const wc = this.byKind("woodcutter");
    const jobs = ((s.houses as unknown as { jobs?: { house: string; kind?: string }[] }).jobs ?? []);
    for (const j of jobs) {
      if (this.jobSnap.has(j.house)) continue;
      this.jobSnap.add(j.house);
      const hb = s.bById.get(j.house);
      if (wc && hb && !/anstrich|blumen|zeichen|hof/i.test(j.kind ?? "")) this.later(7 * 60 + Math.floor(this.rnd() * 5 * 60), "ox", "logs", wc.door, hb.door, T.timberCart(hb.name), "logs:" + hb.id);
    }
    for (const id of [...this.jobSnap]) if (!jobs.some((j) => j.house === id)) this.jobSnap.delete(id);
    // tools / spear heads to the market on market days (every 3rd day) when there is stock
    const market = this.byKind("market");
    if (smithy && market && s.dayAbs() % 3 === 0 && (sm.goods?.werkzeug ?? 0) >= 2) this.later(9 * 60 + Math.floor(this.rnd() * 3 * 60), "hand", "tools", smithy.door, market.door, T.marketToolsCart, "tools:markt");
  }

  /** for the debug/offline scripts */
  debugStats(): string {
    return Object.entries(this.stats).sort().map(([k, v]) => `${k}=${Math.round(v)}`).join(" ");
  }
}

