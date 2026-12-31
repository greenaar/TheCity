// [Railway] The railway (server/eisenbahn.ts, class Eisenbahn, sim.eisenbahn).
//  • Project `bahnhof` (150 people, an engine house): a station, and from it a real track that is laid tile by tile through the land, first to the mine, then to
//    a hamlet. It goes around houses and squares, crosses roads on the level and water on a trestle.
//  • Trains run by day, one line after the other. The ore line brings more out of the mine; the hamlet line brings people together, and both help trade.
//    The locomotive burns charcoal like the engine house.
//  • Hardship, gate "rail" (reife.ts): cows on the line, a derailment. The council may pay for signals and fences. God mode: `derailment` and
//    `royal_train`.
import type { RailView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { astar } from "./astar.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/eisenbahn.ts";

export const BAHN = { max: 130, min: 5, tile: 190, iron: 0.35, wood: 1, gang: 7, second: 30, eat: 0.5, ore: 1.25, from: 6, to: 20, derail: 0.005, cow: 0.01, pause: 60, repair: [5, 12] as const, cost: 90, safe: 0.25, retry: 30, legs: 2 };
interface Pt { x: number; y: number }
interface Leg { kind: "mine" | "hamlet"; name: string; id: string; path: Pt[]; laid: number; work: number; since: number; open?: boolean }
export interface EisenbahnSave { v: 1; legs: Leg[]; who?: string; name?: string; next: number; shut: number; cold?: boolean; crashes: number; cows: number; rides: number; signals?: boolean; last: number }

export class Eisenbahn {
  legs: Leg[] = []; /** the driver */ who?: string; /** what the locomotive is called */ name?: string; shut = 0; cold = false; crashes = 0; cows = 0; rides = 0; signals = false; private next = 0; private last = -999; private r = new Rng(1); private registered = false; private set = new Set<number>(); private seen?: { day: number; ok: boolean };
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 541 + 79 + Math.floor(this.s.T)); }
  save(): EisenbahnSave { return { v: 1, legs: this.legs, who: this.who, name: this.name, next: this.next, shut: this.shut, cold: this.cold, crashes: this.crashes, cows: this.cows, rides: this.rides, signals: this.signals, last: this.last }; }
  load(d?: EisenbahnSave) { this.legs = d?.legs ?? []; this.who = d?.who; this.name = d?.name; this.next = d?.next ?? 0; this.shut = d?.shut ?? 0; this.cold = d?.cold ?? false; this.crashes = d?.crashes ?? 0; this.cows = d?.cows ?? 0; this.rides = d?.rides ?? 0; this.signals = d?.signals ?? false; this.last = d?.last ?? -999; this.seen = undefined; this.index(); this.reseed(); }
  private index() { this.set = new Set(this.legs.flatMap((l) => l.path.map((p) => p.y * 4096 + p.x))); }
  /** nobody builds or ploughs on the line, whether it is laid already or only staked out */
  at(x: number, y: number) { return this.set.has(y * 4096 + x); }
  house() { return this.s.buildings.find((b) => b.kind === "bahnhof" && b.construction === undefined); }
  private ag(id?: string): Agent | undefined { const a = id ? this.s.agents.get(id) : undefined; return a?.alive ? a : undefined; }
  runs() { return !!this.house() && !!this.who && !this.cold && this.shut <= this.s.dayAbs() && this.legs.some((l) => l.open); }
  private line(k: Leg["kind"]) { return this.runs() && this.legs.some((l) => l.open && l.kind === k); }
  /** smithy.ts: ore from the mine */
  ore() { return this.line("mine") ? BAHN.ore : 1; }
  mods(): Partial<Record<Lever, number>>[] { return this.runs() ? [{ handel: 1.04, karawane: 1.06, fleiss: 1.01, ...(this.line("hamlet") ? { zuzug: 1.05, laune: 0.003 } : {}) }] : []; }

  /** entwicklung.ts: is there anywhere to go? */
  possible(): boolean { const s = this.s; return !!s.schacht.mine() || s.weiler.list.length > 0; }
  /** a way for the rails: not through houses, squares and rock; roads are crossed, water is bridged */
  private plan(from: Pt, to: Pt): Pt[] | undefined {
    const s = this.s, W = s.map.width, H = s.map.height, M = s.map.terrain, near = new Set<number>(), doors = new Set(s.buildings.map((b) => b.door.y * W + b.door.x)), a = from.y * W + from.x, z = to.y * W + to.x; for (const b of s.buildings) for (let y = b.y - 1; y <= b.y + b.h; y++) for (let x = b.x - 1; x <= b.x + b.w; x++) near.add(y * W + x);
    const cost = (i: number) => { if (i === a || i === z) return 1; const x = i % W, y = (i / W) | 0; if (x < 1 || y < 1 || x >= W - 1 || y >= H - 1 || doors.has(i) || !s.land.isKnown(i) || this.set.has(y * 4096 + x)) return Infinity; const t = M[i]!; if (t === "water") return 9; if (s.blocked[i] || t === "plaza") return Infinity; if (t === "rock") return s.gelaende.kept(i) ? Infinity : 13; /* [Crossings] a tunnel */ if (s.freizeit.onPlay(x, y)) return s.wasserbau.at(x, y) ? 5 : Infinity; return (t === "road" ? 4 : t === "field" ? 5 : t === "forest" ? 1.6 : 1) + (near.has(i) ? 5 : 0); };
    const way = astar(W, H, cost, a, z, 1); if (!way) return undefined;
    // rails do not cut corners: every diagonal step gets a tile in between
    const P: Pt[] = []; for (const i of way) { const p = { x: i % W, y: (i / W) | 0 }, l = P.at(-1); if (l && l.x !== p.x && l.y !== p.y) { const q = [{ x: p.x, y: l.y }, { x: l.x, y: p.y }].sort((e, f) => cost(e.y * W + e.x) - cost(f.y * W + f.x))[0]!; if (!isFinite(cost(q.y * W + q.x))) return undefined; P.push(q); } P.push(p); }
    return P.length >= BAHN.min && P.length <= BAHN.max ? P : undefined;
  }
  /** the next line: the mine first, then the biggest hamlet */
  private stake(): boolean {
    const s = this.s, b = this.house(); if (!b) return false; const have = new Set(this.legs.map((l) => l.id)), m = s.schacht.mine(), O: { kind: Leg["kind"]; id: string; name: string; p: Pt }[] = [...(m && m.construction === undefined ? [{ kind: "mine" as const, id: m.id, name: m.name, p: m.door }] : []), ...[...s.weiler.list].sort((x, y) => s.weiler.people(y).length - s.weiler.people(x).length).filter((h) => s.weiler.people(h).length >= 4).map((h) => ({ kind: "hamlet" as const, id: h.id, name: h.name, p: { x: Math.round(h.x), y: Math.round(h.y) } }))].filter((o) => !have.has(o.id) && !(o.kind === "hamlet" && this.legs.some((l) => l.kind === "hamlet")));
    const W = s.map.width, open = (p: Pt) => { const i = p.y * W + p.x; return !s.blocked[i] && ["grass", "meadow", "forest", "sand", "road", "hill", "hills"].includes(s.map.terrain[i]!) && !s.freizeit.onPlay(p.x, p.y); };
    const around = (p: Pt, n: number, door: boolean) => s.neighbourTiles(p, n).filter((q) => open(q) && (door || q.x !== p.x || q.y !== p.y)).sort((q, t) => Math.hypot(q.x - p.x, q.y - p.y) - Math.hypot(t.x - p.x, t.y - p.y));
    for (const o of O) { const A = around(b.door, 2, false).filter((q) => !this.at(q.x, q.y)).slice(0, 4), Z = around(o.p, 3, false).slice(0, 3); let best: Pt[] | undefined; for (const q of A) for (const t of Z) { const w = this.plan(q, t); if (w && (!best || w.length < best.length)) best = w; } if (!best) continue;
      this.legs.push({ kind: o.kind, id: o.id, name: o.name, path: best, laid: 0, work: 0, since: s.dayAbs() }); this.index(); let run: number[] = []; for (const i of [...best.map((q) => q.y * W + q.x), -1]) { if (i >= 0 && s.map.terrain[i] === "rock") { run.push(i); continue; } if (run.length && !s.stege.ask(run, true)) for (const j of run) s.map.terrain[j] = "grass"; run = []; } /* [Crossings] */ const on = new Set(best.map((q) => q.y * W + q.x)); s.map.props = s.map.props.filter((q) => !on.has(Math.floor(q.y) * W + Math.floor(q.x))); for (const i of on) if (s.map.terrain[i] === "forest") s.map.terrain[i] = "grass"; s.indexWorld(); s.outbox.push(s.initMsg()); s.addChron("event", T.staked(o.kind, o.name, best.length), [], 0); return true; }
    return false;
  }
  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(); if (!this.house()) return; let a = this.ag(this.who); if (a && s.age(a) > 70) a = undefined;
    if (!a) { const L = s.living().filter((x) => s.age(x) >= 20 && s.age(x) < 58 && !s.entw.isVisitor(x) && !x.inside?.startsWith("@") && !["priest", "monk", "innkeeper", "healer", "teacher", "miner"].includes(x.info.job)); if (!L.length) return; a = r.weighted(L, (x) => 0.05 + x.info.temperament.curiosity * 0.4 + (["smith", "miller", "carpenter"].includes(x.info.job) ? 0.5 : 0)); const was = this.who; this.who = a.info.id; this.name ??= r.pick(T.names); s.life.addJoy(a, 0.1); s.addChron("event", was ? T.heir(a.info.name, this.name) : T.first(a.info.name, this.name), [a.info.id], 0); }
    if (this.shut && d >= this.shut) { this.shut = 0; s.addChron("event", T.mended(this.name!), [a.info.id], 0); }
    for (const l of this.legs) if (!l.open && l.laid >= l.path.length) { l.open = true; this.next = d + BAHN.second; s.entw.forget(); s.festivalUntil = Math.max(s.festivalUntil, s.T + 14 * 60); for (const x of s.living()) s.life.addJoy(x, 0.03); s.addChron("festival", T.opened(l.kind, l.name, this.name!, a.info.name), [a.info.id], 0); }
    if (this.legs.length < BAHN.legs && this.legs.every((l) => l.open) && d >= this.next) { if (!this.stake()) { this.next = d + BAHN.retry; if (!this.legs.length) s.story("bahn_kein_weg", 90, "event", T.noWay, [], 0); } }
    if (!this.legs.some((l) => l.open) || this.shut > d) return; const was = this.cold; this.cold = !(s.economy.has("holzkohle", 4) && s.economy.take("holzkohle", BAHN.eat)); if (this.cold !== was) { s.entw.forget(); s.story("bahn_kohle", 25, "event", (this.cold ? T.cold : T.warm)(this.name!), [a.info.id], 0); } if (this.cold) return;
    const lv = s.reife.level("rail") * (this.signals ? BAHN.safe : 1); if (lv > 0 && d - this.last > BAHN.pause) { if (r.chance(BAHN.derail * lv)) this.crash(a); else if (r.chance(BAHN.cow * lv)) this.cow(a); }
  }
  /** where rails are being laid, or undefined */
  private site() { return this.house() ? this.legs.find((l) => l.laid < l.path.length) : undefined; }
  /** lay n minutes of track */
  private lay(l: Leg, min: number) { const s = this.s; l.work += min; const price = () => { const p = l.path[l.laid]; return p && s.map.terrain[p.y * s.map.width + p.x] === "rock" ? BAHN.tile * 3 : BAHN.tile; }; while (l.laid < l.path.length && l.work >= price()) { if (!s.economy.has("eisen", BAHN.iron) || !s.economy.has("bretter", BAHN.wood)) { l.work = price(); s.story("bahn_material", 40, "event", T.waiting, [], 0); return; } s.economy.take("eisen", BAHN.iron); s.economy.take("bretter", BAHN.wood); l.work -= price(); l.laid++; } s.stege.railOpen(new Set(l.path.slice(0, l.laid).map((p) => p.y * s.map.width + p.x))); }
  // ------------------------------------------------------------ hardship
  private crash(a: Agent) { const s = this.s, r = this.r, d = s.dayAbs(); this.last = d; this.crashes++; this.shut = d + r.int(...BAHN.repair); s.entw.forget(); s.treasury = Math.max(0, s.treasury - 40); const L = [a, ...r.shuffle(s.living().filter((x) => x !== a && s.age(x) >= 16 && !s.entw.isVisitor(x) && !x.inside?.startsWith("@"))).slice(0, 3)], hit = L.filter((x) => r.chance(0.5) && s.heiler.hurt(x, r.chance(0.25) ? "break" : "sprain")); for (const x of L) s.setEmotion(x, "fear", 0.9); s.addChron("event", r.pick(T.crash)(this.name ?? "?", hit.map((x) => x.info.name)), L.map((x) => x.info.id), 0); this.ask(); }
  private cow(a: Agent) { const s = this.s; this.last = s.dayAbs(); this.cows++; const f = s.living().find((x) => x.info.job === "shepherd" || x.info.job === "farmer"); if (f && f !== a) { s.setRel(f, a, (f.rel[a.info.id] ?? 0) - 0.12); s.setRel(a, f, (a.rel[f.info.id] ?? 0) - 0.08); s.setEmotion(f, "anger", 0.6); } s.addChron("conflict", this.r.pick(T.cow)(this.name ?? "?", f?.info.name ?? a.info.name), f ? [a.info.id, f.info.id] : [a.info.id], 0); this.ask(); }
  private ask() { const s = this.s; if (!this.signals && !s.drama.hasMotion("bahn_signale")) s.drama.motion({ kind: "ext", ext: "bahn_signale", prio: 5 }); }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.bahn_signale = { text: () => T.motion(BAHN.cost), lean: (a) => a.info.temperament.anxiety * 0.5 + a.info.conscience * 0.2 + (["farmer", "shepherd"].includes(a.info.job) ? 0.4 : 0) + (s.treasury > 250 ? 0.05 : -0.3), apply: (_q, pass) => { if (!pass || s.treasury < BAHN.cost) return T.motionNo; s.treasury -= BAHN.cost; this.signals = true; return T.motionYes; } };
  }
  /** sim.decide, free time: lay rails, travel, wave from the platform */
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, b = this.house(), h = s.hour(), g = s.age(a); if (!b || h < 7 || h >= 19 || g < 5 || s.entw.isVisitor(a) || s.stormUntil > s.T || s.krank.of(a) || s.heiler.hurts[a.info.id]) return false; const { outside, inside } = s.taskHelpers(a), l = this.site(), me = this.who === a.info.id;
    if (l && s.season() !== "winter" && g >= 17 && g < 60 && r.chance(0.12 + (["smith", "carpenter", "miner", "woodcutter"].includes(a.info.job) ? 0.12 : 0) + a.info.conscience * 0.06) && s.living().filter((x) => x.task?.kind === "gleis").length < BAHN.gang) { const p = l.path[Math.min(l.laid, l.path.length - 1)]!, L = s.neighbourTiles(p, 2), dur = r.range(90, 150); if (L.length) { s.assign(a, outside(L, "working", dur, T.layWalk, r.pick(T.lay), { kind: "gleis", carryDo: "tools", onDone: (x) => { this.lay(l, dur); x.needs.social = Math.max(0, x.needs.social - 0.15); if (s.treasury > 80) { s.treasury -= 1.5; x.coins += 1.5; } } })); return true; } }
    if (!this.runs() || !r.chance(me ? 0.35 : g < 14 ? 0.04 : 0.012)) return false; const L = this.legs.filter((q) => q.open), q = r.pick(L);
    if (me || g >= 8 && r.chance(0.5)) { s.assign(a, inside(b, me ? "working" : "exploring", r.range(50, 90), me ? T.walk : T.rideWalk, me ? r.pick(T.do) : T.ride(q.name), { kind: "bahn", onDone: (x) => { if (me) return; this.rides++; s.life.addJoy(x, 0.02); x.needs.curiosity = Math.max(0, x.needs.curiosity - 0.35); if (x.coins > 6) { x.coins -= 1; s.treasury += 1; } if (q.kind === "hamlet") { const H = s.weiler.list.find((w) => w.id === q.id), P = H ? s.weiler.people(H).filter((y) => y !== x && s.age(y) >= 14) : []; if (P.length) { const y = r.pick(P); s.setRel(x, y, (x.rel[y.info.id] ?? 0) + 0.04); s.setRel(y, x, (y.rel[x.info.id] ?? 0) + 0.04); s.story("bahn_ausflug", 30, "misc", r.pick(T.trip)(x.info.name, y.info.name, H!.name), [x.info.id, y.info.id], 0); } } } })); return true; }
    s.assign(a, outside(s.neighbourTiles(b.door, 2), "idle", r.range(20, 40), T.lookWalk, r.pick(T.look), { kind: "bahnsteig", onDone: (x) => { s.life.addJoy(x, 0.008); } })); return true;
  }
  god(ev: "derailment" | "royal_train") {
    const s = this.s, a = this.ag(this.who); if (ev === "derailment") { if (a && this.legs.some((l) => l.laid > 0)) this.crash(a); else s.addChron("event", T.toyCrash, [], 0); return; }
    s.treasury += 60; const l = this.site(); if (l) l.laid = Math.min(l.path.length, l.laid + Math.ceil(l.path.length * 0.5)); this.shut = 0; if (this.house()) { s.economy.add("holzkohle", 20, "bahn"); s.economy.add("eisen", 15, "bahn"); this.cold = false; } s.entw.forget(); for (const x of s.living()) s.life.addJoy(x, 0.03); s.addChron("festival", this.house() ? T.royal(this.name ?? "") : T.royalWalk, a ? [a.info.id] : [], 0);
  }
  notes(a: Agent): string[] { return this.who === a.info.id ? [T.note(this.name ?? "")] : []; }
  view(): RailView | undefined { if (!this.house()) return undefined; const d = this.s.dayAbs(), a = this.ag(this.who); return { ...(a ? { who: a.info.name } : {}), name: this.name ?? "", legs: this.legs.map((l) => ({ kind: l.kind, name: l.name, path: l.path.flatMap((p) => [p.x, p.y]), laid: l.laid, ...(l.open ? { open: true as const } : {}) })), rides: this.rides, ...(this.runs() ? { on: true as const } : {}), ...(this.cold ? { cold: true as const } : {}), ...(this.shut > d ? { shut: this.shut - d } : {}), ...(this.signals ? { signals: true as const } : {}), ...(this.crashes ? { crashes: this.crashes } : {}), ...(this.cows ? { cows: this.cows } : {}) }; }
}
