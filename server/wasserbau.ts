// [Water works] The village leads the water where it is needed (server/wasserbau.ts, class Wasserbau, sim.wasserbau).
//  • The canal: a real ditch from the river to the fields, dug tile by tile while the project goes on, with footbridges where people walk.
//    Fields near it carry more, and a drought hits them half as hard. A lock turns it into a waterway for barges.
//  • The canal silts up. Whoever has time clears it; if nobody does, less and less water arrives.
//  • Fish ponds feed the village even when the river is frozen; the mill pond keeps the wheel turning.
//  • Hardship, gate "dam" (reife.ts): the bank breaks and floods the land until people repair it; those upstream and downstream quarrel over the water.
import type { CanalView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { astar } from "./astar.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/wasserbau.ts";

export const WASSER = { min: 6, max: 46, along: 14, reach: 4, bridge: 7, wade: 7, feld: 0.16, silt: 0.0035, clean: 0.0009, damp: 0.55, work: 3600, cost: 40, breaks: 0.0045, quarrel: 0.006, pause: 70, order: 720, fish: 1.6, stock: 0.02 };
interface Pt { x: number; y: number } interface Tile extends Pt { /** 1 = footbridge */ b?: 1 }
interface Break extends Pt { since: number; done: number }
export interface WasserbauSave { v: 1; route: Tile[]; dug: number; /** how much of the farmland it reaches, 0..1 */ share: number; silt: number; brk?: Break; last: number; breaks: number; quarrels: number; order: number; stock: number; caught: number }
const GREEN = new Set(["grass", "meadow", "forest", "sand"]);

export class Wasserbau {
  route: Tile[] = []; /** tiles dug so far */ dug = 0; share = 0; silt = 0; brk?: Break; breaks = 0; quarrels = 0; stock = 0.3; caught = 0; private last = -999; /** the water order holds until this day */ private order = 0;
  private r = new Rng(1); private registered = false; private set = new Map<number, Tile>(); private tried?: { day: number; ok: boolean };
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 389 + 31 + Math.floor(this.s.T)); }
  save(): WasserbauSave { return { v: 1, route: this.route, dug: this.dug, share: this.share, silt: this.silt, brk: this.brk, last: this.last, breaks: this.breaks, quarrels: this.quarrels, order: this.order, stock: this.stock, caught: this.caught }; }
  load(d?: WasserbauSave) { this.route = d?.route ?? []; this.dug = d?.dug ?? 0; this.share = d?.share ?? 0; this.silt = d?.silt ?? 0; this.brk = d?.brk; this.last = d?.last ?? -999; this.breaks = d?.breaks ?? 0; this.quarrels = d?.quarrels ?? 0; this.order = d?.order ?? 0; this.stock = d?.stock ?? 0.3; this.caught = d?.caught ?? 0; this.tried = undefined; this.index(); this.reseed(); }
  private index() { this.set = new Map(this.route.map((p) => [p.y * 4096 + p.x, p])); }
  /** nobody builds or ploughs here, whether dug already or only staked out */
  at(x: number, y: number) { return this.set.has(y * 4096 + x); }
  /** a ditch without a bridge: new roads go around it */
  ditch(x: number, y: number) { const p = this.set.get(y * 4096 + x); return !!p && !p.b; }
  /** sim.walkCost: wading costs time */
  wade(i: number) { if (!this.dug) return 0; const W = this.s.map.width; return this.ditch(i % W, Math.floor(i / W)) ? WASSER.wade : 0; }
  done() { return !!this.s.entw.built.kanal; }
  /** 0..1: how much water reaches the fields */
  flow() { return !this.done() || this.brk ? 0 : 1 - this.silt * 0.8; }
  mods(): Partial<Record<Lever, number>>[] { const f = this.flow() * this.share, fair = this.s.dayAbs() < this.order ? 0.93 : 1; return [...(f ? [{ feld: 1 + WASSER.feld * f * fair }] : []), ...(this.brk ? [{ feld: 0.97, weg: 0.98 }] : [])]; }
  /** jahreszeiten.ts: how much of a drought the canal keeps away */
  relief() { return this.flow() * this.share * WASSER.damp; }

  /** entwicklung.ts: is there a way from the river to the fields? */
  possible(): boolean { if (this.route.length) return true; const d = this.s.dayAbs(); if (!this.tried || d - this.tried.day > 40) this.tried = { day: d, ok: !!this.plan() }; return this.tried.ok; }
  private plan(): Tile[] | undefined {
    const s = this.s, W = s.map.width, H = s.map.height, M = s.map.terrain, F = s.tiles.fields; if (F.length < 12) return undefined; const doors = new Set(s.buildings.flatMap((b) => [-1, 0, 1].flatMap((i) => [-1, 0, 1].map((j) => (b.door.y + j) * W + b.door.x + i)))), wall = new Set<number>(); for (const b of s.buildings) for (let y = b.y - 1; y <= b.y + b.h; y++) for (let x = b.x - 1; x <= b.x + b.w; x++) wall.add(y * W + x); const at = (x: number, y: number) => (x < 0 || y < 0 || x >= W || y >= H ? undefined : M[y * W + x]);
    const free = (i: number) => { const x = i % W, y = (i / W) | 0; return !s.blocked[i] && !doors.has(i) && s.land.isKnown(i) && !s.freizeit.onPlay(x, y) && x > 0 && y > 0 && x < W - 1 && y < H - 1; };
    const known = new Float64Array(W * H), cost = (i: number) => known[i] || (known[i] = price(i)), price = (i: number) => { if (!free(i)) return Infinity; const t = M[i]!; return ( /* [Performance] about fifty searches over the same ground */ t === "road" ? 24 : t === "forest" ? 2.2 : GREEN.has(t) ? 1 : Infinity) + (wall.has(i) ? 6 : 0); };
    const wet = (p: Pt) => ([[1, 0], [-1, 0], [0, 1], [0, -1]] as const).some(([a, b]) => at(p.x + a, p.y + b) === "water"), bank = s.fluss.bank().filter((p) => wet(p) && cost(p.y * W + p.x) < 3); if (!bank.length) return undefined;
    const fields = (p: Pt) => { let n = 0; for (let y = p.y - WASSER.reach; y <= p.y + WASSER.reach; y++) for (let x = p.x - WASSER.reach; x <= p.x + WASSER.reach; x++) if (at(x, y) === "field") n++; return n; }, edge = new Map<number, Pt>(); for (const f of F) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) { const i = (f.y + b) * W + f.x + a, t = at(f.x + a, f.y + b); if (t && GREEN.has(t) && free(i) && !wall.has(i)) edge.set(i, { x: f.x + a, y: f.y + b }); }
    const near = (p: Pt) => bank.reduce((b, q) => { const d = Math.abs(q.x - p.x) + Math.abs(q.y - p.y); return d < b.d ? { q, d } : b; }, { q: bank[0]!, d: 999 });
    const G = [...edge.values()].filter((_, k) => k % 2 === 0).map((p) => ({ p, n: near(p), v: fields(p) })).filter((g) => g.n.d >= WASSER.min && g.n.d <= WASSER.max * 0.75 && g.v >= 6).sort((a, b) => b.v - b.n.d * 0.6 - (a.v - a.n.d * 0.6)).slice(0, 40).filter((g, k, A) => !A.slice(0, k).some((q) => Math.abs(g.p.x - q.p.x) + Math.abs(g.p.y - q.p.y) < 4)).slice(0, 8);
    const road = (p?: Pt) => !!p && at(p.x, p.y) === "road", reach = (P: Pt[]) => { const S = new Set<number>(); for (const p of P) for (let y = p.y - WASSER.reach; y <= p.y + WASSER.reach; y++) for (let x = p.x - WASSER.reach; x <= p.x + WASSER.reach; x++) if (at(x, y) === "field") S.add(y * W + x); return S.size; };
    const trim = (P: Pt[]) => { let A = this.straight(P, cost, W); const cut = A.findIndex((p, k) => road(p) && road(A[k + 1]) && road(A[k + 2])); if (cut >= 0) A = A.slice(0, cut); while (A.length && road(A.at(-1))) A.pop(); return A; }; // across roads, never along them
    const pt = (i: number) => ({ x: i % W, y: (i / W) | 0 }); let best: { A: Pt[]; v: number } | undefined; const take = (P: Pt[]) => { const A = trim(P); if (A.length < WASSER.min) return; const v = reach(A) - A.length * 0.4; if (!best || v > best.v) best = { A, v }; };
    for (const g of G) {
      const way = astar(W, H, cost, g.n.q.y * W + g.n.q.x, g.p.y * W + g.p.x, 1); if (!way || way.length > WASSER.max) continue; take(way.map(pt)); const own = new Set(way), last = way.at(-1)!;
      // and on along the fields, as far as it is worth it
      const E = [...edge.values()].filter((p) => { const d = Math.abs(p.x - g.p.x) + Math.abs(p.y - g.p.y); return d >= 6 && d <= WASSER.along; }).sort((a, b) => fields(b) - fields(a)), ends = E.filter((p, k) => !E.slice(0, k).some((q) => Math.abs(p.x - q.x) + Math.abs(p.y - q.y) < 4)).slice(0, 6);
      for (const end of ends) { const more = astar(W, H, (i) => (own.has(i) && i !== last ? Infinity : cost(i)), last, end.y * W + end.x, 1); if (more && more.length <= WASSER.along * 1.6) take([...way, ...more.slice(1)].map(pt)); }
    }
    if (best && reach(best.A) >= 12) {
      const A = best.A; let last = 0; return A.map((p, k) => { // a bridge on every road, and where the ditch runs straight on paths and every few steps
        const a = A[k - 1], z = A[k + 1], line = !!a && !!z && (a.x === z.x || a.y === z.y), b = !!a && !!z && (road(p) || line && (s.pfade.level(p.y * W + p.x) > 0 ? k - last > 2 : k - last >= WASSER.bridge)); if (b) last = k; return b ? { ...p, b: 1 as const } : p;
      });
    }
    return undefined;
  }
  /** water does not flow around corners: diagonal steps get a tile in between */
  private straight(P: Pt[], cost: (i: number) => number, W: number): Pt[] {
    const out: Pt[] = []; for (const p of P) { const l = out.at(-1); if (l && l.x !== p.x && l.y !== p.y) { const a = { x: p.x, y: l.y }, b = { x: l.x, y: p.y }; out.push(cost(a.y * W + a.x) <= cost(b.y * W + b.x) ? a : b); } out.push(p); } const seen = new Set<string>(); return out.filter((p) => { const k = `${p.x},${p.y}`; if (seen.has(k)) return false; seen.add(k); return true; });
  }
  private measure() { const s = this.s, F = s.tiles.fields, R = WASSER.reach; if (!F.length) { this.share = 0; return; } const wet = new Set<number>(); for (const p of this.route) for (let y = p.y - R; y <= p.y + R; y++) for (let x = p.x - R; x <= p.x + R; x++) wet.add(y * 4096 + x); this.share = F.filter((f) => wet.has(f.y * 4096 + f.x)).length / F.length; }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(), lv = s.reife.level("dam"), pr = s.entw.projects.find((p) => p.id === "kanal");
    if (pr || this.done()) { if (!this.route.length) { const p = this.plan(); if (p) { this.route = p; this.index(); const on = new Set(p.map((q) => q.y * s.map.width + q.x)); s.map.props = s.map.props.filter((o) => !on.has(Math.floor(o.y) * s.map.width + Math.floor(o.x))); for (const i of on) if (s.map.terrain[i] === "forest") s.map.terrain[i] = "grass"; s.indexWorld(); s.renew(); s.addChron("event", T.staked(p.length, p.filter((q) => q.b).length), [], 0); } } const n = this.done() ? this.route.length : Math.floor(this.route.length * Math.min(1, pr ? pr.done / pr.need : 0)); if (n !== this.dug) this.dug = n; }
    this.ponds(); if (!this.done() || !this.route.length) return; if (d % 5 === 0 || !this.share) this.measure();
    this.silt = clamp(this.silt + WASSER.silt * (s.season() === "winter" ? 0.4 : 1)); if (this.silt > 0.6) s.story("wasser_schlamm", 120, "event", T.silted, [], 0);
    if (this.brk) { if (this.brk.done >= WASSER.work) this.mended(); return; } if (lv <= 0 || d - this.last < WASSER.pause) return; const wet = s.season() === "spring" ? 2 : s.season() === "autumn" ? 1.3 : 0.5, lock = s.entw.built.schleuse ? 0.5 : 1;
    if (r.chance(WASSER.breaks * lv * wet * lock * (0.7 + this.silt))) this.burst(); else if (this.share > 0.1 && s.season() !== "winter" && r.chance(WASSER.quarrel * lv * (s.jahr.drought ? 4 : 1) * (d < this.order ? 0.15 : 1))) this.quarrel();
  }
  private ponds() { const s = this.s, n = s.buildings.filter((b) => b.kind === "fischteich" && b.construction === undefined).length; if (!n) return; this.stock = clamp(this.stock + WASSER.stock * (s.season() === "winter" ? 0.2 : 1)); const k = WASSER.fish * this.stock * n; s.economy.add("fisch", k); this.caught += k; if (this.stock > 0.9) s.story("wasser_karpfen", 400, "misc", T.carp, [], 0); }
  // ------------------------------------------------------------ hardship
  private burst(small = false) {
    const s = this.s, r = this.r, d = s.dayAbs(), L = this.route.filter((p, k) => !p.b && k > 2 && k < this.route.length - 2), p = L.length ? r.pick(L) : this.route[0]; if (!p) return; this.last = d; this.breaks++; this.brk = { x: p.x, y: p.y, since: d, done: small ? WASSER.work * 0.4 : 0 }; this.silt = clamp(this.silt + 0.15);
    const near = s.living().filter((a) => { const b = s.bById.get(a.info.homeId); return !!b && Math.hypot(b.x - p.x, b.y - p.y) < 8; }); for (const a of near) { s.life.addJoy(a, -0.05); s.setEmotion(a, "fear", 0.8); s.remember(a, T.wetMem); } const farm = s.living().filter((a) => a.info.job === "farmer"), h = r.chance(0.35) && farm.length ? r.pick(farm) : undefined; if (h) s.heiler.hurt(h, "sprain"); s.economy.take("korn", 8 + this.share * 14);
    s.addChron("event", T.burst(new Set(near.map((a) => a.info.homeId)).size, h?.info.name), h ? [h.info.id] : [], 0);
  }
  private mended() { const s = this.s, d = s.dayAbs(), n = d - this.brk!.since; this.brk = undefined; this.last = d; s.treasury = Math.max(0, s.treasury - WASSER.cost); for (const a of s.living()) if (this.r.chance(0.3)) s.life.addJoy(a, 0.02); s.addChron("event", T.mended(n), [], 0); }
  private quarrel() {
    const s = this.s, r = this.r, L = s.living().filter((a) => ["farmer", "shepherd", "miller"].includes(a.info.job)); if (L.length < 2) return; const [a, b] = r.shuffle(L) as [Agent, Agent]; this.last = s.dayAbs(); this.quarrels++; s.setRel(a, b, (a.rel[b.info.id] ?? 0) - 0.15); s.drama.onDispute(a, b, 2, T.why); s.addChron("conflict", r.pick(T.quarrel)(a.info.name, b.info.name), [a.info.id, b.info.id], 0); if (this.last >= this.order && !s.drama.hasMotion("wasser_recht")) s.drama.motion({ kind: "ext", ext: "wasser_recht", prio: 4 });
  }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.wasser_recht = { text: () => T.motion, lean: (a) => a.info.conscience * 0.6 + (a.beliefs.Teilen ?? 0) * 0.4 - (a.info.job === "miller" ? 0.4 : 0) - a.info.temperament.stubbornness * 0.3 - 0.05,
      apply: (_q, pass) => { if (pass) { this.order = s.dayAbs() + WASSER.order; return T.motionYes; } return T.motionNo; } };
  }
  /** sim.decide, free time: mend the bank, clear the ditch, sit by the pond */
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, h = s.hour(), age = s.age(a); if (h < 7 || h > 19 || s.entw.isVisitor(a) || s.stormUntil > s.T) return false; const out = s.taskHelpers(a).outside, busy = (k: string) => s.living().filter((x) => x.task?.kind === k).length;
    if (this.brk && age >= 16 && age < 62 && r.chance(0.3 + a.info.conscience * 0.3) && busy("damm") < 8) { const p = this.brk, L = s.neighbourTiles(p, 1), dur = r.range(70, 130); if (L.length) { s.assign(a, out(L, "working", dur, T.damWalk, r.pick(T.damDo), { kind: "damm", carryDo: "tools", onDone: (x) => { if (this.brk === p) p.done += dur; s.drama.addRep(x, 0.01); x.needs.social = Math.max(0, x.needs.social - 0.15); } })); return true; } }
    if (this.done() && !this.brk && this.silt > 0.15 && s.season() !== "winter" && age >= 14 && age < 65 && r.chance((0.02 + a.info.conscience * 0.05) * (1 + this.silt * 2)) && busy("graben") < 4) { const L = s.neighbourTiles(r.pick(this.route), 1), dur = r.range(60, 110); if (L.length) { s.assign(a, out(L, "working", dur, T.siltWalk, r.pick(T.siltDo), { kind: "graben", carryDo: "tools", onDone: (x) => { this.silt = clamp(this.silt - dur * WASSER.clean); if (s.treasury > 60) { s.treasury -= 1; x.coins += 1; } } })); return true; } }
    const b = s.season() !== "winter" && h > 15 ? s.buildings.find((q) => (q.kind === "fischteich" || q.kind === "muehlteich") && q.construction === undefined) : undefined; if (b && r.chance(0.02)) { s.assign(a, out(s.neighbourTiles(b.door, 1), "idle", r.range(30, 60), T.pondWalk, r.pick(T.pondDo), { kind: "teich", onDone: (x) => s.life.addJoy(x, 0.006) })); return true; }
    return false;
  }
  god(ev: "dam_break" | "full_ponds") {
    const s = this.s; if (ev === "dam_break") { if (this.done() && this.route.length && !this.brk) this.burst(true); else { for (const a of s.living()) if (this.r.chance(0.2)) s.setEmotion(a, "fear", 0.4); s.addChron("event", T.highWater, [], 0); } return; }
    if (this.brk) this.mended(); this.silt = 0; this.stock = 1; this.order = Math.max(this.order, s.dayAbs() + 180); s.economy.add("fisch", 25); for (const a of s.living()) if (this.r.chance(0.4)) s.life.addJoy(a, 0.03); s.addChron("festival", this.done() ? T.clear : T.fishRain, [], 0);
  }
  notes(_a: Agent): string[] { return []; }
  view(): CanalView | undefined {
    const s = this.s, n = s.buildings.filter((b) => b.kind === "fischteich" && b.construction === undefined).length; if (!this.route.length && !n) return undefined; const d = s.dayAbs(); return { path: this.route.map((p) => [p.x, p.y, p.b ?? 0]), dug: this.dug, share: Math.round(this.share * 100), flow: Math.round(this.flow() * 100), silt: Math.round(this.silt * 100), breaks: this.breaks, quarrels: this.quarrels, ...(this.done() ? { done: true as const } : {}), ...(s.entw.built.schleuse ? { lock: true as const } : {}), ...(this.brk ? { brk: { x: this.brk.x, y: this.brk.y, pct: Math.min(100, Math.round(this.brk.done / WASSER.work * 100)) } } : {}), ...(d < this.order ? { order: this.order - d } : {}), ...(n ? { ponds: n, stock: Math.round(this.stock * 100), fish: Math.round(this.caught) } : {}) };
  }
}
