// [Tram] The electric tram (server/tram.ts, class Tram, sim.tram). Timetable: shared/tram.ts.
//  • Project `remise` (200 people, the dynamo): a depot, and from it rails in the road, right through the village and out on both sides. They are
//    laid bit by bit, then a car with a driver and a bell runs from six to ten in the evening.
//  • People really ride: whoever has a long way and passes a stop when a car is near gets on, sits in it and gets off where the way goes on.
//  • Hardship, gate "tram" (reife.ts): a car and a cart want the same piece of road. Without current it stands still (strom.ts). The council may pay for a warning
//    bell at the crossings. God mode: `tram_crash` and `free_rides`.
import type { TramView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { TRAM, round, tramAt, trip, type Leg } from "../shared/tram.ts";
import { alive, choose } from "./amt.ts";
import { Rng } from "./rng.ts";
import { T } from "./text/tram.ts";

export const BAHNEN = { min: 14, reach: 34, lay: [2, 4] as const, gap: 8, way: 6, wait: 16, /** people rather sit than walk, even if it takes a little longer */ sit: 1.3, seats: 14, price: 0.3, crash: 0.01, pause: 55, shut: [3, 7] as const, cost: 120, safe: 0.25, walk: 1.5, party: 2 };
export const ABOARD = "@tram";
interface Pt { x: number; y: number }
interface Ride { path: Pt[]; from: number; to: number; leave: number; arrive: number; idx: number }
export interface TramSave { v: 1; who?: string; path: Pt[]; stops: number[]; laid: number; open?: boolean; rides: number; shut: number; crashes: number; bell?: boolean; last: number; free: number; retry: number }

export class Tram {
  who?: string; path: Pt[] = []; /** indices on the path */ stops: number[] = []; laid = 0; isOpen = false; rides = 0; shut = 0; crashes = 0; bell = false; private last = -999; /** nobody pays until this day */ free = -1; private retry = 0; private r = new Rng(1); private registered = false; private aboard = new Map<string, Ride>(); private at = new Map<number, number>(); private legs: Leg[] = [];
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 659 + 181 + Math.floor(this.s.T)); }
  save(): TramSave { return { v: 1, who: this.who, path: this.path, stops: this.stops, laid: this.laid, open: this.isOpen, rides: this.rides, shut: this.shut, crashes: this.crashes, bell: this.bell, last: this.last, free: this.free, retry: this.retry }; }
  load(d?: TramSave) { this.who = d?.who; this.path = d?.path ?? []; this.stops = d?.stops ?? []; this.laid = d?.laid ?? 0; this.isOpen = d?.open ?? false; this.rides = d?.rides ?? 0; this.shut = d?.shut ?? 0; this.crashes = d?.crashes ?? 0; this.bell = d?.bell ?? false; this.last = d?.last ?? -999; this.free = d?.free ?? -1; this.retry = d?.retry ?? 0; this.aboard.clear(); for (const a of this.s.agents.values()) if (a.inside === ABOARD) a.inside = undefined; this.index(); this.reseed(); }
  private key(x: number, y: number) { return Math.floor(y) * 4096 + Math.floor(x); }
  private index() { this.at.clear(); this.stops.forEach((k, i) => { const p = this.path[k]!; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const q = this.key(p.x + dx, p.y + dy); if (!this.at.has(q)) this.at.set(q, i); } }); this.legs = this.stops.length > 1 ? round(this.stops) : []; }
  house() { return this.s.buildings.find((b) => b.kind === "remise" && b.construction === undefined); }
  runs() { const h = this.s.hour(), d = this.s.dayAbs(); return this.isOpen && this.legs.length > 0 && !!this.house() && !!alive(this.s, this.who) && this.shut <= d && this.s.strom.runs() && h >= TRAM.from && h < TRAM.to; }
  mods(): Partial<Record<Lever, number>>[] { return this.isOpen && this.shut <= this.s.dayAbs() && this.s.strom.runs() ? [{ handel: 1.03, fleiss: 1.015, laune: 0.003 }] : []; }

  /** entwicklung.ts: is there a road long enough? */
  possible() { const d = this.s.dayAbs(); if (this.planned !== d) { this.planned = d; this.route = this.plan(); } return this.route !== undefined; }
  private planned = -1; private route?: Pt[];
  /** the two longest arms of road out of the square that do not touch each other, joined to one line */
  private plan(): Pt[] | undefined {
    const s = this.s, W = s.map.width, H = s.map.height, M = s.map.terrain, c = s.tiles.plaza[0]; if (!c) return undefined; const ok = (i: number) => (M[i] === "road" || M[i] === "plaza") && !s.blocked[i], a = c.y * W + c.x, from = new Map<number, number>(), far = new Map<number, number>(), Q = [a]; from.set(a, -1); far.set(a, 0);
    for (let q = 0; q < Q.length; q++) { const i = Q[q]!, n = far.get(i)!; if (n >= BAHNEN.reach) continue; const x = i % W; for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) if (j >= 0 && j < W * H && !from.has(j) && ok(j)) { from.set(j, i); far.set(j, n + 1); Q.push(j); } }
    const arm = (i: number) => { const L: number[] = []; for (let k = i; k >= 0; k = from.get(k)!) L.push(k); return L; }, near = (i: number) => { const x = i % W, y = (i / W) | 0; return s.buildings.filter((b) => Math.abs(b.door.x - x) < 5 && Math.abs(b.door.y - y) < 5).length; }, E = Q.filter((i) => far.get(i)! >= 5).map((i) => ({ i, w: far.get(i)! + Math.min(6, near(i)) * 1.5 })).sort((p, q) => q.w - p.w); if (!E.length) return undefined;
    const A = arm(E[0]!.i), on = new Set(A); on.delete(a); const B = E.map((e) => arm(e.i)).find((L) => !L.some((i) => on.has(i))) ?? [a], P = [...A, ...B.reverse().slice(1)].map((i) => ({ x: i % W, y: (i / W) | 0 })); return P.length >= BAHNEN.min ? P : undefined;
  }
  private stake(): boolean { const P = this.plan(); if (!P) return false; const n = P.length - 1, k = Math.max(1, Math.round(n / BAHNEN.gap)); this.path = P; this.stops = Array.from({ length: k + 1 }, (_, i) => Math.round(i * n / k)); this.laid = 0; this.index(); return true; }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(); if (!this.house()) return; let a = alive(s, this.who); if (a && s.age(a) > 66) a = undefined;
    if (!a) { a = choose(s, r, (x) => x.info.temperament.curiosity * 0.3 + x.info.conscience * 0.3, ["smith", "merchant"], [20, 56]); if (!a) return; const was = this.who; this.who = a.info.id; s.life.addJoy(a, 0.1); if (was) s.addChron("event", T.heir(a.info.name), [a.info.id], 0); }
    if (!this.path.length) { if (d < this.retry) return; this.retry = d + 20; if (this.stake()) s.addChron("event", T.staked(this.path.length, this.stops.length), [a.info.id], 0); return; }
    if (!this.isOpen) { this.laid = Math.min(this.path.length, this.laid + r.int(...BAHNEN.lay)); if (this.laid >= this.path.length) { this.isOpen = true; for (const x of s.living()) s.life.addJoy(x, 0.03); s.addChron("festival", T.open(a.info.name, this.stops.length), [a.info.id], 0); } return; }
    a.coins += 0.7; if (this.shut && d >= this.shut) { this.shut = 0; s.addChron("event", T.mended, [a.info.id], 0); }
    const lv = s.reife.level("tram") * (this.bell ? BAHNEN.safe : 1); if (lv > 0 && !this.shut && s.strom.runs() && d - this.last > BAHNEN.pause && r.chance(BAHNEN.crash * lv)) this.crash();
  }
  /** sim.move: gets on, rides or waits; true = this step of the way is done by the tram */
  carry(a: Agent): boolean {
    const s = this.s; let o = this.aboard.get(a.info.id); if (o && o.path !== a.path) { this.off(a); o = undefined; }
    if (o) {
      if (!this.runs()) { const p = this.path[Math.round(tramAt(this.legs, s.T).k)]!; if (a.inside === ABOARD) { a.x = p.x + 0.5; a.y = p.y + 0.5; } const to = a.path.at(-1)!; this.off(a); s.planPath(a, { x: Math.floor(to.x), y: Math.floor(to.y) }, true); return false; } // the current is off: on foot from here
      if (s.T >= o.arrive) { const p = a.path[o.idx]!; a.x = p.x; a.y = p.y; a.pathIdx = o.idx + 1; this.off(a); this.rides++; if (this.free < s.dayAbs() && a.coins > 3) { a.coins -= BAHNEN.price; s.treasury += BAHNEN.price; } s.life.addJoy(a, 0.002); a.moving = true; return false; }
      if (s.T < o.leave) { a.moving = false; return true; } const q = tramAt(this.legs, s.T).k, i = Math.floor(q), p = this.path[i]!, n = this.path[Math.min(this.path.length - 1, i + 1)]!; a.inside = ABOARD; a.moving = true; a.x = p.x + (n.x - p.x) * (q - i) + 0.5; a.y = p.y + (n.y - p.y) * (q - i) + 0.5; return true;
    }
    if (!this.isOpen || a.phase !== "walk" || a.path.length - a.pathIdx < BAHNEN.way) return false; const i = this.at.get(this.key(a.x, a.y)); if (i === undefined || a.inside || a.convId !== undefined || this.aboard.size >= BAHNEN.seats || !this.runs() || s.age(a) < 5) return false;
    // the last stop the way passes, and whether the car is quicker than one's own feet
    for (let k = a.path.length - 1; k >= a.pathIdx + BAHNEN.way; k--) { const p = a.path[k]!, j = this.at.get(this.key(p.x, p.y)); if (j === undefined) continue; if (j === i) return false; const t = trip(this.legs, s.T, this.stops[i]!, this.stops[j]!); if (!t || t.leave > BAHNEN.wait || t.arrive >= (k - a.pathIdx) / BAHNEN.walk * BAHNEN.sit) return false; this.aboard.set(a.info.id, { path: a.path, from: i, to: j, leave: s.T + t.leave, arrive: s.T + t.arrive, idx: k }); a.moving = false; return true; }
    return false;
  }
  private off(a: Agent) { this.aboard.delete(a.info.id); if (a.inside === ABOARD) a.inside = undefined; }
  /** once a minute: whoever does something else now is no longer a passenger */
  tidy() { for (const [id, o] of this.aboard) { const a = alive(this.s, id); if (!a) this.aboard.delete(id); else if (a.path !== o.path || a.phase !== "walk") this.off(a); } }
  // ------------------------------------------------------------ hardship
  private crash() { const s = this.s, r = this.r, d = s.dayAbs(), a = alive(s, this.who), L = s.living().filter((x) => s.age(x) >= 16 && x !== a && ["merchant", "farmer", "miller", "innkeeper"].includes(x.info.job)), x = L.length ? r.pick(L) : undefined; this.last = d; this.crashes++; this.shut = d + r.int(...BAHNEN.shut); for (const id of [...this.aboard.keys()]) { const y = alive(s, id); if (y) { s.setEmotion(y, "fear", 0.7); } } s.treasury = Math.max(0, s.treasury - 20); if (a) s.setEmotion(a, "shame", 0.7); if (a && x) { s.setRel(x, a, (x.rel[a.info.id] ?? 0) - 0.25); s.setEmotion(x, "anger", 0.7); } s.addChron("event", s.chronist.say("tram_crash", T.crash.map((f) => f(x?.info.name ?? "?", a?.info.name ?? "?", this.shut - d))), [...(x ? [x.info.id] : []), ...(a ? [a.info.id] : [])], 0); if (!this.bell && !s.drama.hasMotion("tram_glocke")) s.drama.motion({ kind: "ext", ext: "tram_glocke", prio: 4 }); }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.tram_glocke = { text: () => T.motion(BAHNEN.cost), lean: (a) => a.info.temperament.anxiety * 0.6 + a.info.conscience * 0.2 + (s.treasury > 350 ? 0.05 : -0.4), apply: (_q, pass) => { if (!pass || s.treasury < BAHNEN.cost) return T.motionNo; s.treasury -= BAHNEN.cost; this.bell = true; return T.motionYes; } };
  }
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, b = this.house(), h = s.hour(); if (!b || h < TRAM.from || h >= 20 || s.krank.of(a) || s.entw.isVisitor(a)) return false; const { inside, outside } = s.taskHelpers(a);
    if (a.info.id === this.who) { if (!r.chance(0.7)) return false; s.assign(a, this.isOpen ? inside(b, "working", r.range(80, 160), T.workWalk, r.pick(T.work), { kind: "tramdienst" }) : outside(this.path.slice(Math.max(0, this.laid - 2), this.laid + 2), "working", r.range(60, 120), T.layWalk, r.pick(T.lay), { kind: "schienen" })); return true; }
    if (!this.isOpen && this.path.length && s.age(a) >= 18 && s.age(a) < 60 && r.chance(0.04) && s.living().filter((x) => x.task?.kind === "schienen").length < 6) { s.assign(a, outside(this.path.slice(Math.max(0, this.laid - 2), this.laid + 3), "working", r.range(60, 120), T.layWalk, r.pick(T.lay), { kind: "schienen", onDone: (x) => { x.coins += 0.6; } })); return true; } return false;
  }
  god(ev: "tram_crash" | "free_rides") { const s = this.s; if (ev === "tram_crash") { if (this.isOpen && this.house()) this.crash(); else s.addChron("event", T.barrow, [], 0); return; } this.free = s.dayAbs() + BAHNEN.party; this.shut = 0; s.treasury += 30; for (const a of s.living()) s.life.addJoy(a, 0.03); s.addChron("festival", this.isOpen && this.house() ? T.party : T.hayride, [], 0); }
  notes(a: Agent): string[] { return a.info.id === this.who ? [T.note] : []; }
  view(): TramView | undefined { if (!this.house()) return undefined; const a = alive(this.s, this.who), d = this.s.dayAbs(), on = this.runs(), n = [...this.aboard.values()].filter((o) => this.s.T >= o.leave).length; return { ...(a ? { who: a.info.name } : {}), path: this.path.flatMap((p) => [p.x, p.y]), stops: this.stops, laid: this.laid, rides: this.rides, ...(this.isOpen ? { open: true as const } : {}), ...(on ? { on: true as const } : {}), ...(n ? { aboard: n } : {}), ...(this.shut > d ? { shut: this.shut - d } : {}), ...(this.free >= d ? { free: true as const } : {}), ...(this.bell ? { bell: true as const } : {}), ...(this.crashes ? { crashes: this.crashes } : {}) }; }
}
