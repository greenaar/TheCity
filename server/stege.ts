// [Crossings] What people build where the ground is in the way (server/stege.ts, class Stege, sim.stege). The crew of gelaende.ts does the work.
//  • Whoever has to walk a long way round remembers it: `detour` looks at what lay in between, a stream or a ridge, and the same spot gathers weight.
//  • A stream of up to three tiles gets stepping stones (35 people), and once enough feet have used them a footbridge (60 people, planks). The big river is
//    too deep for stones; it gets a footbridge at once, but only from 60 people on.
//  • A ridge that is too thick to be broken up gets a tunnel (90 people and "Timbered galleries"), dug from both sides. Roads and rails ask for one, too.
//  • Steep footpaths get wooden steps, steep fields are laid out in terraces with low stone walls (45 people); terraces carry a little more.
//  • Hardship: wet feet and worse on the stones (gate "ford"), a cave-in with people inside (gate "tunnel"). God mode: `tunnel_caves_in` and `bridge_day`.
import type { CrossView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { riverAt } from "../shared/river.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/stege.ts";

/** `way` = shortest path that counts as a detour, `times` = and how many times the straight line; `need` = weight at which somebody starts to build */
export const STEG = { way: 16, times: 1.8, wide: 3, need: { ford: 8, plank: 14, tunnel: 40 }, again: 45, apart: 12, fade: 0.985, use: 90, people: { ford: 35, plank: 60, steps: 45, terrace: 45, tunnel: 90 }, planks: 5, ridge: [4, 16] as const, road: 5, path: 0.055, field: 0.075, band: 0.09, most: { steps: 7, terrace: 12 }, slip: 0.05, cave: 0.02, pause: 25, trapped: [260, 520] as const };
export type StegWork = "ford" | "plank" | "steps" | "terrace" | "tunnel";
interface Tunnel { tiles: number[]; open?: true; rail?: true }
export interface StegeSave { v: 1; need: [string, number][]; use: [number, number][]; falls: number; caves: number; last: number; built?: number; stuck?: { ids: string[]; until: number } }
const STONES = 1, PLANK = 2;

export class Stege {
  private need = new Map<string, number>(); private use = new Map<number, number>(); falls = 0; caves = 0; private last = -999; /** day of the last crossing */ private built = -999; /** people behind fallen rock */ stuck?: { ids: string[]; until: number };
  private kind = new Map<number, number>(); /** tiles of open tunnels */ private bore = new Set<number>(); private stairs = new Set<number>(); private terr = new Set<number>(); private r = new Rng(1);
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 823 + 131 + Math.floor(this.s.T)); }
  save(): StegeSave { return { v: 1, need: [...this.need].map(([k, v]) => [k, Math.round(v * 100) / 100]), use: [...this.use], falls: this.falls, caves: this.caves, last: this.last, built: this.built, stuck: this.stuck }; }
  load(d?: StegeSave) { this.need = new Map(d?.need ?? []); this.use = new Map(d?.use ?? []); this.falls = d?.falls ?? 0; this.caves = d?.caves ?? 0; this.last = d?.last ?? -999; this.built = d?.built ?? -999; this.stuck = d?.stuck; this.index(); this.reseed(); }
  /** the map got wider */
  moveTiles(move: (i: number) => number) {
    const m = this.s.map; if (m.cross) m.cross = m.cross.map((c) => move(c >> 2) * 4 + (c & 3)); if (m.steps) m.steps = m.steps.map((c) => move(c >> 1) * 2 + (c & 1)); if (m.terraces) m.terraces = m.terraces.map(move); if (m.tunnels) for (const t of m.tunnels) t.tiles = t.tiles.map(move);
    this.need = new Map([...this.need].map(([k, v]) => { const [a, t, d] = k.split(":"); return [`${a}:${move(Number(t))}:${d}`, v]; })); this.use = new Map([...this.use].map(([i, v]) => [move(i), v])); this.index();
  }
  /** sim.indexWorld */
  index() { const m = this.s.map; this.kind = new Map((m.cross ?? []).map((c) => [c >> 2, c & 3])); this.stairs = new Set((m.steps ?? []).map((c) => c >> 1)); this.terr = new Set(m.terraces ?? []); this.bore = new Set((m.tunnels ?? []).filter((t) => t.open).flatMap((t) => t.tiles)); }
  /** can somebody walk over this water? */
  over(i: number) { return this.kind.has(i); }
  /** what a step costs here, 0 = nothing special */
  cost(i: number) { const k = this.kind.get(i); return k ? (k === PLANK ? 1.1 : 2) : this.bore.has(i) ? 1 : 0; }
  speed(i: number) { const k = this.kind.get(i); return k ? (k === PLANK ? 0.95 : 0.55) : this.bore.has(i) ? 0.9 : this.stairs.has(i) ? 1.05 : 0; }
  inside(i: number) { return this.bore.has(i); }
  mods(): Partial<Record<Lever, number>>[] { const n = this.terr.size; return n ? [{ feld: 1 + Math.min(0.06, n * 0.0015) }] : []; }

  // ------------------------------------------------------------ what is in the way
  /** sim.planPath: somebody found a way of n tiles from a to b */
  walked(a: number, b: number, p: number[]) {
    for (const i of p) { const k = this.kind.get(i); if (k === STONES) this.use.set(i, (this.use.get(i) ?? 0) + 1); }
    const W = this.s.map.width, ax = a % W, ay = (a / W) | 0, bx = b % W, by = (b / W) | 0, far = Math.max(Math.abs(ax - bx), Math.abs(ay - by)); if (p.length < STEG.way || p.length < far * STEG.times || far < 3) return;
    const M = this.s.map.terrain, saved = Math.min(3, (p.length - far) / 25); for (let k = 1, n = far; k < n; k++) { const i = Math.round(ay + (by - ay) * k / n) * W + Math.round(ax + (bx - ax) * k / n), t = M[i]; if (t !== "water" && t !== "rock" || this.kind.has(i) || this.bore.has(i)) continue; const q = this.gap(i, t); if (!q) return; this.remember(`${t === "water" ? "w" : "r"}:${q.at}:${q.d}`, saved); return; }
  }
  private remember(key: string, n: number) {
    const W = this.s.map.width, [a, t, d] = key.split(":") as [string, string, string], x = Number(t) % W, y = (Number(t) / W) | 0; for (const [k, v] of this.need) { const [b, u, e] = k.split(":") as [string, string, string]; if (a === b && d === e && Math.abs(Number(u) % W - x) + Math.abs(((Number(u) / W) | 0) - y) < 7) { this.need.set(k, v + n); return; } }
    if (this.need.size < 60) this.need.set(key, n);
  }
  /** the narrowest straight way through at this tile; `at` = its first tile, `d` = 0 along x, 1 along y */
  private gap(i: number, t: "water" | "rock"): { at: number; d: 0 | 1; n: number } | undefined {
    let best: { at: number; d: 0 | 1; n: number } | undefined; for (const d of [0, 1] as const) { const L = this.run(i, d, t); if (L && (!best || L.length < best.n)) best = { at: L[0]!, d, n: L.length }; } return best;
  }
  private run(i: number, d: number, t: "water" | "rock"): number[] | undefined {
    const s = this.s, m = s.map, W = m.width, H = m.height, M = m.terrain, st = d ? W : 1, most = t === "water" ? STEG.wide : STEG.ridge[1], ok = (j: number) => { const x = j % W, y = (j / W) | 0; return x > 0 && y > 0 && x < W - 1 && y < H - 1; };
    let a = i; while (ok(a - st) && M[a - st] === t && i - a < most * st) a -= st; const L: number[] = []; for (let j = a; ok(j) && M[j] === t && L.length <= most; j += st) L.push(j);
    const bank = (j: number) => ok(j) && s.walkable(j) && M[j] !== "rock" && M[j] !== "water" && s.land.isKnown(j) && !s.freizeit.onPlay(j % W, (j / W) | 0); return L.length && L.length <= most && bank(L[0]! - st) && bank(L.at(-1)! + st) && L.every((j) => !s.blocked[j] && (t === "water" || !s.gelaende.kept(j)) && !s.fluss.onFerry(j)) ? L : undefined;
  }
  /** the big river where it is three tiles wide */
  private deep(L: number[]) { const W = this.s.map.width; return L.length > 2 && L.some((i) => Math.abs(i % W - riverAt(this.s.map, (i / W) | 0)) < 2.5); }

  // ------------------------------------------------------------ what the crew does next
  private folk() { return this.s.reife.people(); }
  private near(L: number[]) { const W = this.s.map.width, x = L[0]! % W, y = (L[0]! / W) | 0; for (const i of this.kind.keys()) if (Math.hypot(i % W - x, ((i / W) | 0) - y) < STEG.apart) return true; return false; }
  /** rows in which stepping stones lie in the big river: boats turn round there (fluss.ts) */
  rows(): number[] { const W = this.s.map.width, R = new Set<number>(); for (const [i, k] of this.kind) if (k === STONES && Math.abs(i % W - riverAt(this.s.map, (i / W) | 0)) < 2.5) R.add((i / W) | 0); return [...R]; }
  private timber() { return this.s.entw.activeLaws().includes("grubenbau"); }
  /** gelaende.plan */
  plan(): { kind: StegWork; tiles: number[] } | undefined {
    const s = this.s, n = this.folk(), wood = (k: number) => s.economy.has("bretter", k); const w = (s.map.tunnels ?? []).find((t) => !t.open && !t.rail); if (w && n >= STEG.people.tunnel && this.timber()) return { kind: "tunnel", tiles: w.tiles };
    if (s.dayAbs() - this.built >= STEG.again) for (const [k, v] of [...this.need].sort((a, b) => b[1] * (b[0][0] === "r" ? 4 : 1) - a[1] * (a[0][0] === "r" ? 4 : 1))) {
      const [a, t, d] = k.split(":") as ["w" | "r", string, string], L = this.run(Number(t), Number(d), a === "w" ? "water" : "rock"); if (!L || L.some((i) => this.kind.has(i) || this.bore.has(i))) { this.need.delete(k); continue; }
      if (a === "w" && v >= STEG.need.ford && !this.near(L)) { const deep = this.deep(L); if (!deep && n >= STEG.people.ford) return { kind: "ford", tiles: L }; if (deep && v >= STEG.need.plank && n >= STEG.people.plank && wood(L.length * STEG.planks)) return { kind: "plank", tiles: L }; }
      if (a === "r" && v >= STEG.need.tunnel && L.length >= STEG.ridge[0] && n >= STEG.people.tunnel && this.timber()) { (s.map.tunnels ??= []).push({ tiles: L }); this.need.delete(k); return { kind: "tunnel", tiles: L }; }
    }
    if (n >= STEG.people.plank && s.dayAbs() - this.built >= STEG.again) for (const [i, u] of this.use) if (u >= STEG.use && this.kind.get(i) === STONES) { const L = [0, 1].map((d) => this.run(i, d, "water")).filter((q) => q && q.every((j) => this.kind.has(j))).sort((p, q) => p!.length - q!.length)[0]; if (L && wood(L.length * STEG.planks)) return { kind: "plank", tiles: L }; }
    return n >= STEG.people.steps ? this.steep() : undefined;
  }
  /** the steepest path, or the steepest field */
  private steep(): { kind: StegWork; tiles: number[] } | undefined {
    const s = this.s, m = s.map, W = m.width, E = m.elevation, M = m.terrain, path = (i: number) => s.pfade.level(i) > 1 && !this.stairs.has(i), drop = (i: number, ok: (j: number) => boolean) => { let d = 0; for (const o of [1, -1, W, -W]) if (ok(i + o)) d = Math.max(d, Math.abs(E[i]! - E[i + o]!)); return d; };
    let at = -1, w = 1, kind: StegWork = "steps"; for (let i = W; i < M.length - W; i++) { if (path(i)) { const v = drop(i, (j) => s.pfade.level(j) > 1) / STEG.path; if (v > w) { w = v; at = i; kind = "steps"; } } else if (M[i] === "field" && !this.terr.has(i)) { const v = drop(i, (j) => M[j] === "field") / STEG.field; if (v > w) { w = v; at = i; kind = "terrace"; } } }
    if (at < 0) return undefined; const ok = kind === "steps" ? path : (i: number) => M[i] === "field" && !this.terr.has(i), L = [at], seen = new Set(L); for (let q = 0; q < L.length; q++) for (const o of [1, -1, W, -W]) { const j = L[q]! + o; if (L.length < STEG.most[kind as "steps" | "terrace"] && !seen.has(j) && ok(j) && (kind === "terrace" || Math.abs(E[j]! - E[L[q]!]!) > STEG.path * 0.4)) { seen.add(j); L.push(j); } } return { kind, tiles: L };
  }
  /** a road (gelaende.lay) or a railway (eisenbahn.ts) wants to go through here; false = short enough to be broken up */
  ask(L: number[], rail = false): boolean { if (L.length < (rail ? 2 : STEG.road) || L.some((i) => this.s.gelaende.kept(i))) return false; const all = (this.s.map.tunnels ??= []); if (!all.some((t) => t.tiles.some((i) => L.includes(i)))) all.push({ tiles: L, ...(rail ? { rail: true as const } : {}) }); return true; }
  /** the track has come out on the other side */
  railOpen(L: Set<number>) { let n = 0; for (const t of this.s.map.tunnels ?? []) if (t.rail && !t.open && t.tiles.every((i) => L.has(i))) { t.open = true; n = Math.max(n, t.tiles.length); } if (n) { this.index(); this.s.outbox.push(this.s.initMsg()); this.s.addChron("event", this.s.chronist.say("rail_tunnel", T.rail.map((f) => f(n))), [], 0); } }

  /** gelaende.finish: the work is done */
  done(kind: StegWork, L: number[], a: Agent | undefined, days: number) {
    const s = this.s, m = s.map, W = m.width, E = m.elevation, name = a?.info.name ?? T.somebody;
    if (kind !== "steps" && kind !== "terrace") this.built = s.dayAbs(); if (kind === "ford" || kind === "plank") { if (kind === "plank") s.economy.take("bretter", L.length * STEG.planks); const k = kind === "plank" ? PLANK : STONES, set = new Set(L); m.cross = [...(m.cross ?? []).filter((c) => !set.has(c >> 2)), ...L.map((i) => i * 4 + k)]; for (const i of L) this.use.delete(i); for (const [q] of this.need) if (set.has(Number(q.split(":")[1]))) this.need.delete(q); }
    else if (kind === "steps") m.steps = [...(m.steps ?? []), ...L.map((i) => i * 2 + (Math.abs(E[i + 1]! - E[i - 1]!) >= Math.abs(E[i + W]! - E[i - W]!) ? 0 : 1))];
    else if (kind === "terrace") { for (const i of L) E[i] = Math.round(Math.round(E[i]! / STEG.band) * STEG.band * 1000) / 1000; m.terraces = [...(m.terraces ?? []), ...L]; }
    else { const t = m.tunnels?.find((q) => q.tiles[0] === L[0]); if (t) t.open = true; s.economy.add("stein", L.length * 2, "steinbruch"); for (const x of s.living()) s.life.addJoy(x, 0.015); }
    this.index(); const txt = s.chronist.say(`steg_${kind}`, T.built[kind].map((f) => f(name, kind === "tunnel" ? L.length : days))), ids = a ? [a.info.id] : []; if (kind === "tunnel" || kind === "plank") s.addChron("event", txt, ids, 0); else s.story(`steg_${kind}`, kind === "ford" ? 8 : 40, "misc", txt, ids, 0);
  }

  // ------------------------------------------------------------ hardship
  daily() {
    const s = this.s, r = this.r, d = s.dayAbs(); for (const [k, v] of this.need) { const q = v * STEG.fade; if (q < 0.3) this.need.delete(k); else this.need.set(k, q); } if (d - this.last < STEG.pause) return;
    const wet = s.reife.level("ford"); if (wet > 0 && [...this.kind.values()].includes(STONES) && s.season() !== "winter" && r.chance(STEG.slip * wet)) { const L = s.living().filter((x) => s.age(x) > 6 && !s.entw.isVisitor(x) && !x.inside?.startsWith("@")), a = L.length ? r.pick(L) : undefined; if (a) { this.last = d; this.falls++; s.life.addJoy(a, -0.03); s.setEmotion(a, "anger", 0.4); if (r.chance(0.3)) s.heiler.hurt(a, "sprain"); s.story("steg_nass", 20, "misc", s.chronist.say("steg_nass", T.wet.map((f) => f(a.info.name))), [a.info.id], 0); return; } }
    const lv = s.reife.level("tunnel"), J = s.gelaende.job; if (lv > 0 && J?.kind === "tunnel" && J.work > 0 && !this.stuck && r.chance(STEG.cave * 4 * lv)) this.cave();
  }
  /** rock comes down behind the crew: they are dug out hours later */
  private cave(): boolean {
    const s = this.s, r = this.r, J = s.gelaende.job; if (J?.kind !== "tunnel" || this.stuck) return false; const L = s.living().filter((x) => s.age(x) >= 18 && s.age(x) < 60 && !s.entw.isVisitor(x) && !x.inside && ["miner", "smith", "woodcutter", "carpenter", "farmer"].includes(x.info.job)), P = r.shuffle(L).slice(0, r.int(2, 3)); if (!P.length) return false;
    this.last = s.dayAbs(); this.caves++; this.stuck = { ids: P.map((a) => a.info.id), until: s.T + r.range(...STEG.trapped) }; J.work = Math.max(0, J.work - 300); for (const a of P) { s.setEmotion(a, "fear", 0.8); s.life.addJoy(a, -0.05); }
    s.addChron("event", s.chronist.say("steg_einsturz", T.cave.map((f) => f(P[0]!.info.name, P.length))), P.map((a) => a.info.id), 0); return true;
  }
  tick() {
    const q = this.stuck, s = this.s; if (!q || s.T < q.until) return; this.stuck = undefined; const L = q.ids.map((id) => s.agents.get(id)).filter((a): a is Agent => !!a?.alive); if (!L.length) return;
    for (const a of L) { s.life.addJoy(a, 0.06); s.setEmotion(a, "joy", 0.6); if (this.r.chance(0.25)) s.heiler.hurt(a, "cut"); for (const b of L) if (a !== b) s.setRel(a, b, (a.rel[b.info.id] ?? 0) + 0.15); } s.addChron("event", s.chronist.say("steg_gerettet", T.saved.map((f) => f(L[0]!.info.name, L.length))), L.map((a) => a.info.id), 0);
  }
  /** sim.decide: whoever is trapped stays where they are */
  holds(a: Agent): boolean {
    const q = this.stuck, s = this.s; if (!q || !q.ids.includes(a.info.id)) return false; const t = s.gelaende.job?.kind === "tunnel" ? s.gelaende.job.tiles[0]! : undefined; if (t === undefined) return false; const W = s.map.width, L = s.neighbourTiles({ x: t % W, y: (t / W) | 0 }, 1).filter((p) => s.map.terrain[p.y * W + p.x] !== "rock"); if (!L.length) return false;
    s.assign(a, s.taskHelpers(a).outside(L, "idle", clamp(q.until - s.T, 10, 120), T.trappedWalk, this.r.pick(T.trapped), { kind: "verschuettet" })); return true;
  }
  god(ev: "tunnel_caves_in" | "bridge_day") {
    const s = this.s; if (ev === "tunnel_caves_in") { if (!this.cave()) s.addChron("event", T.mole, [], 0); return; }
    const J = s.gelaende.job; if (J && ["ford", "plank", "tunnel"].includes(J.kind)) J.work = s.gelaende.need(); for (const a of s.living()) s.life.addJoy(a, 0.02); s.addChron("festival", (this.kind.size ? T.day : T.dayNone), [], 0);
  }
  view(): CrossView | undefined {
    const m = this.s.map, stones = [...this.kind.values()].filter((k) => k === STONES).length, planks = this.kind.size - stones, open = (m.tunnels ?? []).filter((t) => t.open).length; if (!this.kind.size && !this.stairs.size && !this.terr.size && !m.tunnels?.length) return undefined;
    return { stones, planks, steps: this.stairs.size, terraces: this.terr.size, tunnels: open, ...(this.falls ? { falls: this.falls } : {}), ...(this.stuck ? { stuck: this.stuck.ids.length } : {}) };
  }
}
