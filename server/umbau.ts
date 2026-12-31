// [Rebuilding] Nothing has to stand where it stands (server/umbau.ts, class Umbau, sim.umbau).
//  • Small jobs need one to three people and no vote: a ruin or an empty house is taken apart (law `abbau`), a lane nobody uses any more is taken up or
//    straightened (law `pflockschnur`). From 45 people on, neighbours roll a whole house to a better plot on moving day (law `rollenhebel`).
//  • Large jobs need a vote of the council: a public building moves, a large one takes the place of small houses, a street gets a new line (law `stadtplan`
//    for the last two). Everybody who lives there gets the new house first, and something for the trouble.
//  • Moving works the same way for all of them: the new place is built while the old one stays in use, then the building changes over and the old walls are taken
//    down. The building keeps its id, so whoever lives or works there does not notice more than a longer way.
//  • What is still good is saved: boards, stone and bricks go back into the store, the best pieces to the salvage yard (altbauhof.ts).
//  • Tied to their place, and therefore never moved: church, chapels, graves, shrines, wells, mills, mines, everything at the water, rails and slopes.
//  • Hardships: gate "wall" (a wall falls the wrong way) and gate "stuck" (a house stops halfway, across the street). God mode: `wall_falls`, `many_hands`,
//    `house_stuck`, `moving_day`.
import type { Building, RebuildView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import { astar } from "./astar.ts";
import { Rng, clamp } from "./rng.ts";
import { PROJECTS } from "./wissensbaum.ts";
import { T } from "./text/umbau.ts";

export const UMBAU = {
  small: { chance: 0.05, crew: 3, empty: 150, worn: 0.6 }, big: { chance: 0.02, people: 60, crew: 9, pause: 60, again: 540, old: 360, gain: 8 }, roll: { people: 45, chance: 0.02, least: 7, far: 60, day: 330, hours: [9, 16] as const, stuck: 0.45, free: 420 },
  work: { new: 1500, down: 420, road: 70 }, save: 0.45, price: { base: 60, tile: 22, home: 40, road: 5 }, street: { near: 6, far: 15, longer: 1.5, lane: 7 }, bad: 0.05, comfort: 25,
};
/** public buildings that may move: nothing about them belongs to the place */
export const MOVES = new Set(["schulhaus", "buecherei", "spital", "brauhaus", "druckerei", "hochschule", "erfinderhaus", "posthaus", "museum", "musikpavillon", "glashaus", "kaffeehaus", "akademie", "alchemie", "malstube", "spritzenhaus", "kassenhaus", "telegrafenamt", "fotoatelier", "kaeserei", "spielzeug", "kino", "barbierstube", "tischlerei", "zahnstube", "konditorei", "kaufhaus", "kinderstube", "fundbuero", "backofen", "redaktion", "tierarztpraxis", "detektei", "schokofabrik", "hotel", "altbauhof", "vermessung"]);
const CREW = new Set(["carpenter", "woodcutter", "smith", "brickmaker", "limeburner", "miner", "charcoaler", "farmer", "potter"]);
type Pt = { x: number; y: number };
export type RebuildKind = "ruin" | "lane" | "roll" | "move" | "replace" | "street";
type Step =
  /** the new place of building `of`; `b` = the site */ | { t: "new"; of: string; b: string; done: number; need: number }
  /** old walls */ | { t: "down"; b: string; done: number; need: number }
  /** tiles that become grass, tiles that become road */ | { t: "road"; off: number[]; on: number[]; done: number; need: number };
type Order = { kind: "move" | "replace"; b: string; homes: string[]; x: number; y: number; door: Pt; off: number[]; on: number[]; cost: number } | { kind: "street"; off: number[]; on: number[]; cost: number };
interface Plan { kind: RebuildKind; name: string; steps: Step[]; n: number; since: number; who?: string; /** where the large building goes once the place is free */ last?: { b: string; x: number; y: number; door: Pt } }
interface Roll { b: string; path: number[]; day: number; /** 0..1 of the way */ p: number; stuck?: number; done?: number }
export interface UmbauSave { v: 1; big?: Plan; small?: Plan; roll?: Roll; n: Partial<Record<RebuildKind, number>>; saved: number; last: number; asked: Record<string, number>; order?: Order; falls: number; stops: number; props?: boolean; rolled: number }
type Task = ReturnType<Sim["workTask"]>;
const near4 = (i: number, W: number) => [i - 1, i + 1, i - W, i + W];

export class Umbau {
  /** the council's plan and the small one */ big?: Plan; small?: Plan; roll?: Roll; n: UmbauSave["n"] = {}; /** boards, stones and bricks that were used again */ saved = 0; private last = -999; private asked: Record<string, number> = {}; private order?: Order; falls = 0; stops = 0; props = false; private rolled = -999; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 1061 + 211 + Math.floor(this.s.T)); }
  save(): UmbauSave { return { v: 1, big: this.big, small: this.small, roll: this.roll, n: this.n, saved: this.saved, last: this.last, asked: this.asked, order: this.order, falls: this.falls, stops: this.stops, props: this.props, rolled: this.rolled }; }
  load(d?: UmbauSave) { this.big = d?.big; this.small = d?.small; this.roll = d?.roll; this.n = d?.n ?? {}; this.saved = d?.saved ?? 0; this.last = d?.last ?? -999; this.asked = d?.asked ?? {}; this.order = d?.order; this.falls = d?.falls ?? 0; this.stops = d?.stops ?? 0; this.props = d?.props ?? false; this.rolled = d?.rolled ?? -999; this.reseed(); }
  /** land.ts: the map has grown and the tiles have new numbers */
  moveTiles(f: (i: number) => number) { for (const p of [this.big, this.small]) for (const q of p?.steps ?? []) if (q.t === "road") { q.off = q.off.map(f); q.on = q.on.map(f); } if (this.order) { this.order.off = this.order.off.map(f); this.order.on = this.order.on.map(f); } if (this.roll) this.roll.path = this.roll.path.map(f); }
  /** freizeit.onPlay: the place a large building is waiting for */
  kept(x: number, y: number) { const L = this.big?.last, b = L && this.s.bById.get(L.b); return !!L && !!b && x >= L.x && x < L.x + b.w && y >= L.y && y < L.y + b.h; }
  private get W() { return this.s.map.width; }
  private xy(i: number): Pt { return { x: i % this.W, y: Math.floor(i / this.W) }; }
  private law(id: string) { return this.s.entw.law(id); }
  private burnt(b: Building) { return !!(this.s.drama as unknown as { burned?: Record<string, unknown> }).burned?.[b.id]; }
  private center() { return this.s.entw.center(); }
  private far(b: Building) { const c = this.center(); return Math.hypot(b.x + b.w / 2 - c.x, b.y + b.h / 2 - c.y); }
  private busy(id: string) { return this.roll?.b === id || [this.big, this.small].some((p) => p?.last?.b === id || p?.steps.some((q) => (q.t === "new" && q.of === id) || (q.t !== "road" && q.b === id))) || this.s.wohnen.sites.some((x) => x.id === id) || this.s.entw.projects.some((p) => p.bid === id); }

  // ------------------------------------------------------------ taking away, putting somewhere else
  /** whoever is inside steps out, whoever was on the way there thinks again */
  private empty(b: Building) { for (const a of this.s.living()) if (a.inside === b.id || a.task?.enter === b.id) { if (a.inside === b.id) { a.x = b.door.x + 0.5; a.y = b.door.y + 0.5; } a.inside = undefined; a.task = undefined; } }
  private remove(b: Building) { const s = this.s; this.empty(b); const i = s.buildings.indexOf(b); if (i >= 0) s.buildings.splice(i, 1); for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) if (s.map.terrain[y * this.W + x] !== "road") s.map.terrain[y * this.W + x] = "grass"; s.indexWorld(); }
  /** the building stands somewhere else from now on */
  private place(b: Building, x: number, y: number, door: Pt) { const s = this.s; this.empty(b); b.x = x; b.y = y; b.door = { ...door }; s.garten.list = s.garten.list.filter((g) => g.home !== b.id); s.indexWorld(); (s.life as unknown as { patrolTiles?: unknown }).patrolTiles = undefined; }
  private shell(b: Building): Building { const s = this.s; let n = 0; while (s.bById.has(`bAlt${n}`)) n++; return { id: `bAlt${n}`, kind: b.kind === "house" ? "baustelle" : b.kind, name: T.old(b.name), x: b.x, y: b.y, w: b.w, h: b.h, door: { ...b.door }, construction: 0.99, down: true, ...(b.stufe ? { stufe: b.stufe } : {}) }; }
  private site(of: Building, x: number, y: number, door: Pt): Building { const s = this.s; let n = 0; while (s.bById.has(`bNeu${n}`)) n++; return { id: `bNeu${n}`, kind: of.kind === "house" ? "baustelle" : of.kind, name: T.fresh(of.name), x, y, w: of.w, h: of.h, door: { ...door }, construction: 0, ...(of.kind === "house" ? { stufe: Math.max(2, of.stufe ?? 2) as 2 } : {}) }; }
  /** a road tile somebody's door, a bridge, a rail, a village road or a square needs */
  private needed(i: number) { const s = this.s, W = this.W, { x, y } = this.xy(i); return x < 1 || y < 1 || x >= W - 1 || y >= s.map.height - 1 || !!s.map.gravel?.includes(i) || s.eisenbahn.at(x, y) || !!s.tram.path?.some((p) => p.x === x && p.y === y) || near4(i, W).some((j) => s.map.terrain[j] === "water" || s.map.terrain[j] === "plaza") || s.buildings.some((b) => Math.abs(b.door.x - x) + Math.abs(b.door.y - y) <= 1); }
  /** the end of a lane that leads nowhere since the house is gone */
  private stub(from: Pt) {
    const s = this.s, M = s.map.terrain, W = this.W; let i = from.y * W + from.x, n = 0; while (M[i] === "road" && n < 14 && !this.needed(i)) { const L = near4(i, W).filter((j) => M[j] === "road" || M[j] === "plaza"), D = [i - W - 1, i - W + 1, i + W - 1, i + W + 1].filter((j) => M[j] === "road" && !L.some((k) => near4(k, W).includes(j))); if (L.length + D.length > 1) break; M[i] = "grass"; n++; const j = L[0] ?? D[0]; if (j === undefined) break; i = j; } return n;
  }
  /** all road tiles that can be reached from here without the tiles in `no` */
  private reach(from: number, no: Set<number>) { const M = this.s.map.terrain, W = this.W, S = new Set([from]), Q = [from]; while (Q.length) { const i = Q.pop()!; for (const j of [i - 1, i + 1, i - W, i + W, i - W - 1, i - W + 1, i + W - 1, i + W + 1]) if (!S.has(j) && !no.has(j) && (M[j] === "road" || M[j] === "plaza")) { S.add(j); Q.push(j); } } return S; }
  /** new pieces of road, so that everything around stays connected when `off` is gone; undefined = there is no way around */
  detour(off: Set<number>, walls: Set<number>): number[] | undefined {
    const s = this.s, M = s.map.terrain, W = this.W, E = new Set<number>(); for (const i of off) for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const j = i + b * W + a; if (!off.has(j) && (M[j] === "road" || M[j] === "plaza")) E.add(j); }
    const L = [...E], on: number[] = []; if (L.length < 2) return on; const done = this.reach(L[0]!, off), cost = (i: number) => (off.has(i) || walls.has(i) ? Infinity : done.has(i) ? 0.5 : s.gelaende.price(i));
    for (const i of L) { if (done.has(i)) continue; const p = astar(W, s.map.height, cost, i, L[0]!, 0.5); if (!p || p.length > 60) return undefined; for (const j of p) { if (M[j] !== "road" && M[j] !== "plaza" && !on.includes(j)) on.push(j); done.add(j); } for (const j of this.reach(i, off)) done.add(j); }
    return on.length > 40 ? undefined : on;
  }
  private roads(off: number[], on: number[]) { const s = this.s, M = s.map.terrain; for (const i of off) if (M[i] === "road") M[i] = "grass"; if (on.length) s.gelaende.lay(on); }

  // ------------------------------------------------------------ plans
  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(); for (const k of ["big", "small"] as const) if (this[k]) this.step(k); if (this.roll && d > this.roll.day + 6) this.arrive();
    if (this.order && !s.drama.hasMotion("umbau")) this.order = undefined; // the council never got round to it
    if (s.krank.quarantine || s.land.ration > 0) return; const P = s.reife.people(), calm = s.season() !== "winter";
    if (!this.small && calm && r.chance(UMBAU.small.chance)) this.little();
    if (!this.roll && calm && d >= UMBAU.roll.day && P >= UMBAU.roll.people && this.law("rollenhebel") && d - this.rolled > 120 && r.chance(UMBAU.roll.chance)) this.planRoll();
    if (this.big || this.order || P < UMBAU.big.people || d - this.last < UMBAU.big.pause || !calm || !r.chance(UMBAU.big.chance * (s.vermesser.on() ? 1.6 : 1)) || s.drama.hasMotion("umbau")) return;
    const o = this.idea(); if (!o || s.treasury < o.cost + 150) return; this.order = o; this.last = d; s.drama.motion({ kind: "ext", ext: "umbau", prio: 3 });
  }
  /** what would the council like to change? */
  private idea(): Order | undefined { const plan = this.law("stadtplan"), F = [...(plan ? [() => this.ideaReplace(), () => this.ideaStreet()] : []), ...(this.law("abbau") && this.law("pflockschnur") ? [() => this.ideaMove()] : [])]; for (const f of this.r.shuffle(F)) { const o = f(); if (o) return o; } return undefined; }
  private movable() { const s = this.s, d = s.dayAbs(); return s.buildings.filter((b) => MOVES.has(b.kind) && b.id.startsWith("bEntw_") && b.construction === undefined && b.umbau === undefined && !this.busy(b.id) && d - (this.asked[b.id] ?? -9999) > UMBAU.big.again && d - (s.entw.builtDay[b.id.slice(6)] ?? 0) > UMBAU.big.old); }
  private price(b: Building, homes: number, road: number) { const c = (UMBAU.price.base + b.w * b.h * UMBAU.price.tile + homes * (UMBAU.price.home + UMBAU.comfort) + road * UMBAU.price.road) * (this.s.vermesser.on() ? 0.85 : 1); return Math.round(c); }
  private ideaMove(): Order | undefined {
    const s = this.s; for (const b of this.r.shuffle(this.movable()).slice(0, 6)) { const near = PROJECTS.find((p) => p.id === b.id.slice(6))?.bld?.near ?? "plaza"; if (near === "edge" || this.far(b) < 14) continue; const q = s.entw.spot({ kind: b.kind, w: b.w, h: b.h, near }, b.id); if (!q) continue; const c = this.center(); if (this.far(b) - Math.hypot(q.x + b.w / 2 - c.x, q.y + b.h / 2 - c.y) < UMBAU.big.gain) continue; return { kind: "move", b: b.id, homes: [], x: q.x, y: q.y, door: q.door, off: [], on: [], cost: this.price(b, 0, 0) }; }
    return undefined;
  }
  /** a large building from the edge in place of one to three small houses near the square; a street that is in the way is moved */
  private ideaReplace(): Order | undefined {
    const s = this.s, M = s.map.terrain, W = this.W, c = this.center(), Q = this.movable().filter((b) => b.w * b.h >= 6 && this.far(b) > 12); if (!Q.length) return undefined;
    const H = s.buildings.filter((h) => h.kind === "house" && h.construction === undefined && !this.busy(h.id) && !this.burnt(h) && ((h.stufe ?? 1) <= 3 || h.abandoned !== undefined || (h.look?.condition ?? 1) < 0.4) && s.dayAbs() - (this.asked[h.id] ?? -9999) > UMBAU.big.again); let best: { o: Order; v: number } | undefined;
    for (const b of this.r.shuffle(Q).slice(0, 3)) for (const h of H) { const dh = this.far(h); if (this.far(b) - dh < UMBAU.big.gain) continue;
      for (let y = h.y + h.h - b.h; y <= h.y; y++) for (let x = h.x + h.w - b.w; x <= h.x; x++) {
        const homes = new Set<string>(), off = new Set<number>(), walls = new Set<number>(); let ok = x > 1 && y > 1; for (let yy = y; yy < y + b.h && ok; yy++) for (let xx = x; xx < x + b.w && ok; xx++) { const i = yy * W + xx, o = s.buildings.find((q) => xx >= q.x && xx < q.x + q.w && yy >= q.y && yy < q.y + q.h); walls.add(i); if (o) { if (H.includes(o)) homes.add(o.id); else ok = false; } else if (M[i] === "road") { if (this.solid(i)) ok = false; off.add(i); } else if (M[i] !== "grass" && M[i] !== "meadow" && M[i] !== "forest" && M[i] !== "sand" || s.freizeit.onPlay(xx, yy) && !s.garten.at(xx, yy)) ok = false; }
        if (!ok || homes.size > 3 || s.buildings.some((q) => !homes.has(q.id) && walls.has(q.door.y * W + q.door.x))) continue; const door = this.doorFor(x, y, b.w, b.h, walls, homes); if (!door) continue; const on = off.size ? this.detour(off, walls) : []; if (!on) continue;
        const dc = Math.hypot(x + b.w / 2 - c.x, y + b.h / 2 - c.y), v = dc + homes.size * 3 + [...homes].reduce((p, id) => p + (s.bById.get(id)?.stufe ?? 1), 0) * 1.2 + off.size * 1.5 + on.length * 0.4; if (!best || v < best.v) best = { v, o: { kind: "replace", b: b.id, homes: [...homes], x, y, door, off: [...off], on, cost: this.price(b, homes.size, off.size + on.length) } };
      } }
    return best?.o;
  }
  private solid(i: number) { const s = this.s, { x, y } = this.xy(i); return !!s.map.gravel?.includes(i) || s.eisenbahn.at(x, y) || !!s.tram.path?.some((p) => p.x === x && p.y === y) || near4(i, this.W).some((j) => s.map.terrain[j] === "water"); }
  private doorFor(x: number, y: number, w: number, h: number, walls: Set<number>, homes: Set<string>): Pt | undefined { const s = this.s, M = s.map.terrain, c = this.center(), L: Pt[] = []; for (let i = 0; i < w; i++) L.push({ x: x + i, y: y + h }, { x: x + i, y: y - 1 }); for (let j = 0; j < h; j++) L.push({ x: x + w, y: y + j }, { x: x - 1, y: y + j }); return L.filter((p) => { const i = p.y * this.W + p.x, t = M[i]; return !walls.has(i) && t !== undefined && t !== "water" && t !== "rock" && !s.buildings.some((q) => !homes.has(q.id) && p.x >= q.x && p.x < q.x + q.w && p.y >= q.y && p.y < q.y + q.h); }).sort((p, q) => Math.hypot(p.x - c.x, p.y - c.y) - Math.hypot(q.x - c.x, q.y - c.y))[0]; }
  /** a stretch of road that makes a long detour gets a new line */
  private line(most: number, least: number): { off: number[]; on: number[] } | undefined {
    const s = this.s, r = this.r, M = s.map.terrain, W = this.W, c = this.center(), R: number[] = []; for (let i = 0; i < M.length; i++) if (M[i] === "road") { const p = this.xy(i); if (Math.hypot(p.x - c.x, p.y - c.y) < 34 && s.land.isKnown(i)) R.push(i); } if (R.length < 20) return undefined;
    for (let k = 0; k < 120; k++) {
      const a = r.pick(R), A = this.xy(a), z = r.pick(R), Z = this.xy(z), d = Math.hypot(A.x - Z.x, A.y - Z.y); if (d < UMBAU.street.near || d > UMBAU.street.far) continue; const old = astar(W, s.map.height, (i) => (M[i] === "road" || M[i] === "plaza" ? 1 : Infinity), a, z, 1); if (!old || old.length < d * UMBAU.street.longer || old.length > 70) continue;
      const path = astar(W, s.map.height, (i) => (M[i] === "road" ? 1 : M[i] === "field" ? Infinity : s.gelaende.price(i) * 0.6), a, z, 0.6); if (!path) continue; const on = path.filter((i) => M[i] !== "road" && M[i] !== "plaza"); if (on.length < least || on.length > most || path.length > old.length * 0.8 || on.some((i) => M[i] === "rock")) continue;
      // the old piece may go where no door, bridge or side street needs it
      const keep = new Set(path), cut = old.filter((i) => !keep.has(i) && !this.needed(i)), off = new Set(cut); if (cut.length < Math.max(3, on.length * 0.8)) continue; for (const i of on) M[i] = "road"; const all = this.reach(a, off), whole = this.reach(a, new Set()); for (const i of on) M[i] = "grass"; let fine = true; for (const i of whole) if (!off.has(i) && !all.has(i)) { fine = false; break; } if (!fine) continue; return { off: cut, on };
    }
    return undefined;
  }
  private ideaStreet(): Order | undefined { const q = this.line(24, UMBAU.street.lane + 1); return q && { kind: "street", ...q, cost: Math.round((60 + (q.on.length + q.off.length) * UMBAU.price.road) * (this.s.vermesser.on() ? 0.85 : 1)) }; }
  /** something for one to three people who have a cart and an afternoon */
  private little(): boolean {
    const s = this.s, r = this.r, d = s.dayAbs(), who = r.pick(s.living().filter((a) => CREW.has(a.info.job) && s.age(a) >= 18)); if (!who) return false;
    const E = this.law("abbau") ? s.buildings.filter((b) => b.kind === "house" && b.construction === undefined && !b.residents?.some((id) => s.agents.get(id)?.alive) && !this.busy(b.id) && !this.burnt(b) && b.abandoned !== undefined && (d - b.abandoned > UMBAU.small.empty || (b.look?.condition ?? 1) < 0.25) && (b.look?.condition ?? 1) < UMBAU.small.worn).sort((p, q) => (p.look?.condition ?? 1) - (q.look?.condition ?? 1)) : [];
    if (E.length && s.wohnen.pressure() < 0.95) { this.raze(E[0]!, who); return true; }
    if (this.law("pflockschnur")) { const q = this.line(UMBAU.street.lane, 2); if (q) { this.small = { kind: "lane", name: "", since: d, n: 1, who: who.info.id, steps: [{ t: "road", ...q, done: 0, need: (q.on.length + q.off.length) * UMBAU.work.road }] }; s.addChron("misc", s.chronist.say("umbau_gasse", T.lane.map((f) => f(who.info.name))), [who.info.id], 0); return true; } }
    return false;
  }
  private raze(b: Building, who?: Agent) { const s = this.s; b.kind = "baustelle"; b.construction = 0.99; b.down = true; const name = b.name; b.name = T.old(name); this.small = { kind: "ruin", name, since: s.dayAbs(), n: 1, ...(who ? { who: who.info.id } : {}), steps: [{ t: "down", b: b.id, done: 0, need: UMBAU.work.down * b.w * b.h * 0.8 }] }; s.outbox.push({ type: "building", building: b }); s.addChron("misc", s.chronist.say("umbau_ruine", T.ruin.map((f) => f(who?.info.name ?? T.somebody, name))), who ? [who.info.id] : [], 0); }
  /** the council has said yes */
  private begin(o: Order): boolean {
    const s = this.s, d = s.dayAbs(), road = (): Step[] => (o.off.length + o.on.length ? [{ t: "road", off: o.off, on: o.on, done: 0, need: (o.off.length + o.on.length) * UMBAU.work.road }] : []);
    if (o.kind === "street") { this.big = { kind: "street", name: "", since: d, n: 1, steps: road() }; return true; } const b = s.bById.get(o.b); if (!b || b.construction !== undefined || b.umbau !== undefined || this.busy(b.id)) return false;
    if (o.kind === "move") { const N = this.site(b, o.x, o.y, o.door); this.found(N); this.big = { kind: "move", name: b.name, since: d, n: 2, steps: [this.stepNew(b, N)] }; return true; }
    const homes = o.homes.map((id) => s.bById.get(id)).filter((h): h is Building => !!h && h.kind === "house" && h.construction === undefined && !this.busy(h.id)); if (homes.length !== o.homes.length) return false; const steps: Step[] = [];
    for (const h of homes) { if (!h.residents?.some((id) => s.agents.get(id)?.alive)) { h.kind = "baustelle"; h.construction = 0.99; h.down = true; h.name = T.old(h.name); s.outbox.push({ type: "building", building: h }); steps.push({ t: "down", b: h.id, done: 0, need: UMBAU.work.down * h.w * h.h }); continue; } const q = s.wohnen.plot({ x: o.x, y: o.y, w: b.w, h: b.h }); if (!q) { for (const x of steps) if (x.t === "new") { const N = s.bById.get(x.b); if (N) this.remove(N); } return false; } const N = this.site(h, q.x, q.y, { x: q.x + 1, y: q.y + 2 }); this.found(N); steps.unshift(this.stepNew(h, N)); for (const id of h.residents) { const a = s.agents.get(id); if (a?.alive && s.age(a) >= 16) { const p = Math.min(Math.max(0, s.treasury), UMBAU.comfort / 2); s.treasury -= p; a.coins += p; } } }
    steps.push(...road()); this.big = { kind: "replace", name: b.name, since: d, n: steps.length + homes.length + 2, steps, last: { b: b.id, x: o.x, y: o.y, door: o.door } }; return true;
  }
  private stepNew(of: Building, N: Building): Step { return { t: "new", of: of.id, b: N.id, done: 0, need: UMBAU.work.new * N.w * N.h * (of.kind === "house" ? 0.8 : 1) }; }
  /** stakes in the ground, and a lane to the door */
  private found(N: Building) { const s = this.s, tr = s.transport as unknown as { addBuilding(b: Building): void; carveTrack(b: Building): void }; tr.addBuilding(N); tr.carveTrack(N); s.map.props = s.map.props.filter((p) => s.map.terrain[Math.floor(p.y) * this.W + Math.floor(p.x)] !== "road"); s.indexWorld(); s.outbox.push(s.initMsg()); }

  // ------------------------------------------------------------ the work
  /** the progress of the first step, seen in the building; once a day also whether it is finished */
  private step(k: "big" | "small"): void {
    const s = this.s, P = this[k]!, q = P.steps[0]; if (!q) return this.finish(k); const b = q.t === "road" ? undefined : s.bById.get(q.b); if (q.t !== "road" && !b) { P.steps.shift(); return this.step(k); }
    if (q.done < q.need) { if (b) { const f = clamp(q.done / q.need); b.construction = Math.round((q.t === "new" ? Math.min(0.99, f) : 0.99 - f * 0.98) * 100) / 100; s.entw.siteInfo(b, P.since, 0, f); s.outbox.push({ type: "building", building: b }); } return; }
    P.steps.shift();
    if (q.t === "road") this.roads(q.off, q.on); else if (q.t === "down") { this.salvage(b!, P.name); const door = { ...b!.door }; this.remove(b!); this.stub(door); }
    else { const of = s.bById.get(q.of); s.buildings.splice(s.buildings.indexOf(b!), 1); if (of) { const old = this.shell(of), was = of.name; s.indexWorld(); this.place(of, b!.x, b!.y, b!.door); if (of.kind === "house") { of.stufe = Math.max(2, of.stufe ?? 2) as 2; if (of.look) { of.look.condition = 0.97; of.look.tier = Math.max(1, of.look.tier) as 1; } for (const id of of.residents ?? []) { const a = s.agents.get(id); if (a?.alive) { s.life.addJoy(a, 0.06); s.remember(a, T.newHome); } } } s.buildings.push(old); s.indexWorld(); P.steps.unshift({ t: "down", b: old.id, done: 0, need: UMBAU.work.down * old.w * old.h }); s.addChron("event", s.chronist.say("umbau_umzug", T.moved.map((f) => f(was))), (of.residents ?? []).slice(0, 2), 0); } else s.indexWorld(); }
    if (!P.steps.length && P.last) { const L = P.last, of = s.bById.get(L.b); P.last = undefined; if (of && of.construction === undefined && this.free(L.x, L.y, of.w, of.h)) { const N = this.site(of, L.x, L.y, L.door); this.found(N); P.steps.push(this.stepNew(of, N)); } }
    s.indexWorld(); s.outbox.push(s.initMsg()); if (!P.steps.length) this.finish(k);
  }
  private free(x: number, y: number, w: number, h: number) { const s = this.s; for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) { const t = s.map.terrain[yy * this.W + xx]; if (s.blocked[yy * this.W + xx] || t === "water" || t === "rock" || t === "plaza") return false; } return true; }
  private finish(k: "big" | "small") { const s = this.s, P = this[k]!; this[k] = undefined; this.n[P.kind] = (this.n[P.kind] ?? 0) + 1; if (k === "big") { this.last = s.dayAbs(); for (const a of s.living()) s.life.addJoy(a, 0.008); } s.entw.forget(); s.addChron(k === "big" ? "festival" : "misc", s.chronist.say(`umbau_fertig_${P.kind}`, T.done[P.kind as "ruin"].map((f) => f(P.name, Math.max(1, s.dayAbs() - P.since)))), P.who && s.agents.get(P.who)?.alive ? [P.who] : [], 0); }
  private salvage(b: Building, name: string) { const s = this.s, n = b.w * b.h, st = b.stufe ?? 2, k = UMBAU.save * (this.law("abbau") ? 1 : 0.5), G: [string, number][] = [["bretter", n * 3 * k], ["stein", n * 3 * k], ...(st >= 3 || b.kind !== "baustelle" ? [["ziegel", n * 4 * k] as [string, number]] : [])]; for (const [g, m] of G) { const q = Math.round(m); s.economy.add(g, q, "abbruch"); this.saved += q; } s.altbauhof.bring(name, st); }
  /** sim.workTask: builders, carpenters, and whoever has nothing better to do */
  workTask(a: Agent, dur: number): Task | undefined {
    const s = this.s, r = this.r; if ((!this.big && !this.small) || !CREW.has(a.info.job) || s.stormUntil > s.T) return undefined; const P = this.small && (!this.big || r.chance(0.35)) ? this.small : this.big!, k = P === this.big ? "big" : "small", q = P.steps[0]; if (!q || q.done >= q.need) return undefined;
    if (!r.chance((k === "big" ? 0.2 : 0.14) * (a.info.job === "farmer" ? 0.5 : a.info.job === "carpenter" ? 1.4 : 1)) || s.living().filter((x) => x.task?.kind === `umbau_${k}`).length >= UMBAU[k].crew) return undefined;
    const b = q.t === "road" ? undefined : s.bById.get(q.b), i = q.t === "road" ? [...q.off, ...q.on][Math.min(q.off.length + q.on.length - 1, Math.floor(q.done / UMBAU.work.road))]! : -1, L = b ? s.neighbourTiles(b.door, 2) : s.neighbourTiles(this.xy(i), 1); if (!L.length) return undefined;
    return s.taskHelpers(a).outside(L, "working", dur, T.walk[q.t], r.pick(T.work[q.t]), { kind: `umbau_${k}`, carryDo: "tools", onDone: (x) => { if (this[k] !== P || P.steps[0] !== q) return; q.done += dur * (0.7 + 0.3 * (s.smithy?.toolMult?.(x) ?? 1)); if (b) s.entw.siteInfo(b, P.since, 0, clamp(q.done / q.need), x); if (k === "big") { const w = Math.min(Math.max(0, s.treasury), dur * 0.02); s.treasury -= w; x.coins += w; } s.drama.addRep(x, 0.004); const lv = s.reife.level("wall"); if (q.t === "down" && lv > 0 && r.chance(UMBAU.bad * lv * (this.props ? 0.25 : 1))) this.fall(x); if (q.done >= q.need) this.step(k); } });
  }

  // ------------------------------------------------------------ [Moving day]
  /** a house and a better plot: near somebody they like, or simply nearer to everybody */
  private planRoll(): boolean {
    const s = this.s, r = this.r, H = s.buildings.filter((b) => b.kind === "house" && b.construction === undefined && (b.stufe ?? 1) <= 3 && !this.busy(b.id) && !this.burnt(b) && b.residents?.some((id) => s.agents.get(id)?.alive) && s.dayAbs() - (this.asked[b.id] ?? -9999) > UMBAU.big.again);
    for (const b of r.shuffle(H).slice(0, 12)) {
      // beside whoever they like best, otherwise wherever there is room
      const own = new Set(b.residents), like = (b.residents ?? []).flatMap((id) => Object.entries(s.agents.get(id)?.rel ?? {})).filter(([id, v]) => v > 0.3 && !own.has(id)).sort((p, q) => q[1] - p[1]).slice(0, 3).map(([id]) => s.bById.get(s.agents.get(id)?.info.homeId ?? "")).filter((h): h is Building => h?.kind === "house" && h !== b);
      for (const by of [...like.map((h) => h.door), undefined]) { const q = s.wohnen.plot(b, by); if (!q || Math.hypot(q.x - b.x, q.y - b.y) < UMBAU.roll.least) continue; const path = this.way(b, q); if (!path) continue; this.setRoll(b, q, path, s.dayAbs() + 1); return true; }
    }
    return false;
  }
  private way(b: Building, q: Pt) { const s = this.s, M = s.map.terrain, W = this.W, p = astar(W, s.map.height, (i) => (s.blocked[i] || M[i] === "water" || M[i] === "rock" || s.freizeit.playTile(i) ? Infinity : M[i] === "road" || M[i] === "plaza" ? 1 : M[i] === "field" ? 6 : 1.8), b.door.y * W + b.door.x, (q.y + 2) * W + q.x + 1, 1); return p && p.length > 3 && p.length <= UMBAU.roll.far ? p : undefined; }
  private setRoll(b: Building, q: Pt, path: number[], day: number) {
    const s = this.s, from = { x: b.x, y: b.y }, door = { ...b.door }, home = (b.residents ?? []).map((id) => s.agents.get(id)).filter((a): a is Agent => !!a?.alive); this.asked[b.id] = s.dayAbs(); this.place(b, q.x, q.y, { x: q.x + 1, y: q.y + 2 }); const tr = s.transport as unknown as { carveTrack(b: Building): void }; tr.carveTrack(b); this.stub(door); s.map.props = s.map.props.filter((p) => !(p.x >= b.x - 0.3 && p.x < b.x + b.w + 0.3 && p.y >= b.y - 0.3 && p.y < b.y + b.h + 0.3)); s.indexWorld();
    b.roll = [from.x + b.w / 2, from.y + b.h / 2]; this.roll = { b: b.id, path: [Math.round(from.y + b.h / 2) * this.W + Math.round(from.x + b.w / 2), ...path], day, p: 0 }; s.outbox.push(s.initMsg()); s.addChron("event", s.chronist.say("umbau_rollen", T.roll.map((f) => f(b.name))), home.slice(0, 2).map((a) => a.info.id), 0);
  }
  /** where the house is just now, in tiles (its middle) */
  private spot(R: Roll, b: Building): [number, number] { const n = R.path.length, u = clamp(R.p) * (n - 1), i = Math.min(n - 2, Math.floor(u)), f = u - i, A = this.xy(R.path[Math.max(0, i)]!), B = this.xy(R.path[Math.min(n - 1, i + 1)]!), end = clamp((R.p - 0.9) * 10), x = A.x + (B.x - A.x) * f + 0.5, y = A.y + (B.y - A.y) * f + 0.5, r2 = (v: number) => Math.round(v * 100) / 100; return [r2(x + (b.x + b.w / 2 - x) * end), r2(y + (b.y + b.h / 2 - y) * end)]; }
  tick() {
    const s = this.s, R = this.roll; if (!R) return; const b = s.bById.get(R.b), d = s.dayAbs(), h = s.hour(), [h0, h1] = UMBAU.roll.hours; if (!b) { this.roll = undefined; return; } if (d < R.day || h < h0 || s.stormUntil > s.T) return;
    if (R.stuck !== undefined) { if ((R.done ?? 0) >= UMBAU.roll.free) { R.stuck = undefined; R.done = undefined; s.addChron("event", s.chronist.say("umbau_frei", T.free.map((f) => f(b.name))), [], 0); } return; }
    const was = R.p, now = this.at; this.at = s.T; const dt = now && s.T - now < 60 ? s.T - now : 0; if (h > h1 && R.p < 0.02) return; R.p = Math.min(1, R.p + dt / ((h1 - h0) * 60 * 0.75)); const lv = s.reife.level("stuck"); if (was < 0.5 && R.p >= 0.5 && lv > 0 && this.r.chance(UMBAU.roll.stuck * lv)) { this.stick(); return; } if (R.p >= 1) this.arrive(); else b.roll = this.spot(R, b);
  }
  private at = 0;
  private arrive() { const s = this.s, R = this.roll!, b = s.bById.get(R.b); this.roll = undefined; this.rolled = s.dayAbs(); this.n.roll = (this.n.roll ?? 0) + 1; if (!b) return; delete b.roll; s.outbox.push(s.initMsg()); const home = (b.residents ?? []).map((id) => s.agents.get(id)).filter((a): a is Agent => !!a?.alive); for (const a of home) s.life.addJoy(a, 0.08); for (const a of s.living()) if (a.task?.kind === "umzug") { s.life.addJoy(a, 0.02); s.drama.addRep(a, 0.01); } s.addChron("festival", s.chronist.say("umbau_da", T.arrived.map((f) => f(b.name))), home.slice(0, 2).map((a) => a.info.id), 0); }
  private stick(): boolean { const s = this.s, R = this.roll, b = R && s.bById.get(R.b); if (!R || !b || R.stuck !== undefined) return false; R.p = clamp(R.p, 0.3, 0.75); R.stuck = s.dayAbs(); R.done = 0; this.stops++; b.roll = this.spot(R, b); for (const id of b.residents ?? []) { const a = s.agents.get(id); if (a?.alive) { s.setEmotion(a, "shame", 0.4); s.life.addJoy(a, -0.02); } } s.addChron("event", s.chronist.say("umbau_steckt", T.stuck.map((f) => f(b.name))), (b.residents ?? []).slice(0, 1), 0); return true; }
  /** sim.decide, before work: pulling, and after that watching how others pull */
  help(a: Agent): boolean {
    const s = this.s, r = this.r, R = this.roll, b = R && s.bById.get(R.b), h = s.hour(); if (!R || !b?.roll || s.dayAbs() < R.day || h < UMBAU.roll.hours[0] - 0.5 || h > UMBAU.roll.hours[1] || s.age(a) < 8 || s.age(a) > 72 || s.krank.of(a) || s.entw.isVisitor(a) || s.stormUntil > s.T) return false; const own = a.info.homeId === b.id; if (!own && !r.chance(0.12) || s.living().filter((x) => x.task?.kind === "umzug").length >= 16) return false;
    const L = s.neighbourTiles({ x: Math.floor(b.roll[0]), y: Math.floor(b.roll[1]) }, 2); if (!L.length) return false; const dur = r.range(30, 60); s.assign(a, s.taskHelpers(a).outside(L, s.age(a) >= 15 ? "working" : "idle", dur, T.rollWalk, r.pick(R.stuck !== undefined ? T.stuckDo : T.rollDo), { kind: "umzug", onDone: (x) => { if (R.stuck !== undefined && s.age(x) >= 15) R.done = (R.done ?? 0) + dur; s.life.addJoy(x, 0.01); x.needs.social = clamp(x.needs.social - 0.2); } })); return true;
  }

  // ------------------------------------------------------------ hardship
  private fall(a?: Agent) { const s = this.s, r = this.r; this.falls++; for (const x of s.living()) if (x.task?.kind.startsWith("umbau")) s.setEmotion(x, "fear", 0.5); if (a && r.chance(0.35)) s.heiler.hurt(a, "sprain"); const q = (this.big ?? this.small)?.steps[0]; if (q) q.done = Math.max(0, q.done - 120); s.addChron("event", s.chronist.say("umbau_wand", T.wall.map((f) => f(a?.info.name ?? T.somebody))), a ? [a.info.id] : [], 0); if (!this.props && !s.drama.hasMotion("umbau_stuetzen")) s.drama.motion({ kind: "ext", ext: "umbau_stuetzen", prio: 4 }); }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.umbau = {
      text: () => { const o = this.order; if (!o) return T.motionGone; const b = o.kind === "street" ? undefined : s.bById.get(o.b); return T.motion[o.kind](b?.name ?? "", o.kind === "replace" ? o.homes.map((id) => s.bById.get(id)?.name ?? "").filter(Boolean) : [], o.cost); },
      lean: (a) => { const o = this.order; if (!o) return -1; const mine = o.kind === "replace" && o.homes.includes(a.info.homeId), poor = mine && (s.bById.get(a.info.homeId)?.look?.condition ?? 1) < 0.5; return (a.beliefs.Neues ?? 0) * 0.4 + a.info.temperament.curiosity * 0.25 + 0.12 + (s.treasury > o.cost * 2 ? 0.15 : -0.2) - (mine ? (poor ? 0.05 : 0.6) + a.info.temperament.stubbornness * 0.3 : o.kind === "replace" ? a.info.conscience * 0.1 : 0); },
      apply: (_q, pass) => { const o = this.order; this.order = undefined; if (!o) return ""; if (o.kind !== "street") { this.asked[o.b] = s.dayAbs(); for (const h of o.homes) this.asked[h] = s.dayAbs(); } if (!pass) return T.motionNo; if (s.treasury < o.cost || !this.begin(o)) return T.motionLate; s.treasury -= o.cost; if (o.kind === "replace") for (const id of o.homes) for (const w of s.bById.get(id)?.residents ?? []) { const a = s.agents.get(w); if (a?.alive && s.age(a) > 14 && a.info.temperament.stubbornness > 0.55) { s.setEmotion(a, "anger", 0.4); s.remember(a, T.objects); } } return T.motionYes[o.kind]; },
    };
    s.drama.extMotions.umbau_stuetzen = { text: () => T.propMotion(60), lean: (a) => a.info.temperament.anxiety * 0.4 + a.info.conscience * 0.4 + (s.treasury > 200 ? 0.1 : -0.4) - 0.1, apply: (_q, pass) => { if (!pass || s.treasury < 60) return T.propNo; s.treasury -= 60; this.props = true; return T.propYes; } };
  }
  god(ev: "wall_falls" | "many_hands" | "house_stuck" | "moving_day") {
    const s = this.s, r = this.r;
    if (ev === "wall_falls") { const L = s.living().filter((a) => a.task?.kind.startsWith("umbau")); if (this.big || this.small) this.fall(L.length ? r.pick(L) : undefined); else s.addChron("event", T.shed, [], 0); return; }
    if (ev === "house_stuck") { if (!this.roll) this.rollNow(); if (this.roll) this.roll.p = Math.max(this.roll.p, 0.45); if (!this.stick()) s.addChron("event", T.wheelbarrow, [], 0); return; }
    if (ev === "moving_day") { if (this.roll) { this.roll.stuck = undefined; this.arrive(); } else if (!this.rollNow()) { for (const a of s.living()) s.life.addJoy(a, 0.02); s.addChron("festival", T.sofa, [], 0); } return; }
    let any = false; for (const k of ["big", "small"] as const) { const q = this[k]?.steps[0]; if (q) { q.done = q.need; this.step(k); any = true; } } if (!any && !this.little()) { for (const a of s.living()) s.life.addJoy(a, 0.02); s.addChron("festival", T.tidy, [], 0); }
  }
  private rollNow() { this.asked = {}; if (!this.planRoll()) return false; this.roll!.day = this.s.dayAbs(); return true; }
  notes(a: Agent): string[] { const P = this.big?.kind === "replace" && this.big.steps.some((q) => q.t === "new" && q.of === a.info.homeId); return [...(P ? [T.noteMove] : []), ...(this.roll?.b === a.info.homeId ? [T.noteRoll] : [])]; }
  view(): RebuildView | undefined {
    const W = this.W, one = (P?: Plan) => { const q = P?.steps[0]; if (!P || !q) return undefined; const b = q.t === "road" ? undefined : this.s.bById.get(q.b); return { kind: P.kind, name: P.name, step: q.t, left: P.steps.length + (P.last ? 2 : 0), pct: Math.min(99, Math.floor(clamp(q.done / q.need) * 100)), n: this.s.living().filter((x) => x.task?.kind === `umbau_${P === this.big ? "big" : "small"}` && x.phase === "do").length, ...(b ? { b: b.id } : {}), ...(q.t === "road" ? { off: q.off.map((i) => [i % W, Math.floor(i / W)] as [number, number]), on: q.on.map((i) => [i % W, Math.floor(i / W)] as [number, number]) } : {}) }; };
    const big = one(this.big), small = one(this.small), R = this.roll, b = R && this.s.bById.get(R.b), n = Object.values(this.n).reduce((p, q) => p + q, 0); if (!big && !small && !R && !n) return undefined;
    return { n: this.n, saved: this.saved, ...(big ? { big } : {}), ...(small ? { small } : {}), ...(R && b?.roll ? { roll: { b: b.id, name: b.name, x: b.roll[0], y: b.roll[1], p: Math.round(R.p * 100), ...(R.stuck !== undefined ? { stuck: Math.min(99, Math.round((R.done ?? 0) / UMBAU.roll.free * 100)) } : {}), ...(this.s.dayAbs() < R.day ? { soon: true as const } : {}) } } : {}), ...(this.falls ? { falls: this.falls } : {}), ...(this.stops ? { stops: this.stops } : {}), ...(this.props ? { props: true as const } : {}) };
  }
}
