// [Motor car] The first and only one (server/auto.ts, class Auto, sim.auto). Where it is on the road: shared/auto.ts.
//  • Project `garage` (210 people, gravel roads): somebody buys a car, and the smith sells petrol in cans. On Sundays, and now and then after work, it drives out along
//    the road with a guest beside the driver, stops where the view is nice, and comes back. Dogs bark, children run to the window.
//  • Everybody wants to ride along once; the list is long.
//  • Hardship, gate "car" (reife.ts): it ends up in the pond, among the ducks. The council may demand that somebody walks ahead with a red flag, which is safe and
//    very slow. God mode: `car_in_pond` and `grand_tour`.
import type { CarView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { outing } from "../shared/auto.ts";
import { alive, choose } from "./amt.ts";
import { Rng } from "./rng.ts";
import { T } from "./text/auto.ts";

export const AUTO = { reach: [10, 34] as const, /** tiles to look at for a road */ search: 5000, week: 0.16, hours: [13.5, 16] as const, fuel: 3, pond: 0.09, pause: 50, out: [4, 8] as const, tow: 25, safe: 0.1 };
interface Pt { x: number; y: number }
export interface AutoSave { v: 1; who?: string; trip?: { path: Pt[]; from: number; guest?: string; day: number }; plan?: number; n: number; km: number; rode: string[]; ponds: number; wet?: { x: number; y: number; until: number }; flag?: boolean; last: number }

export class Auto {
  who?: string; trip?: AutoSave["trip"]; /** they are on their way to the garage */ private call?: { path: Pt[]; until: number; guest?: string }; /** the minute of the next outing */ private plan?: number; n = 0; km = 0; /** who has ridden along */ rode: string[] = []; ponds = 0; /** where the car is in the water */ wet?: AutoSave["wet"]; flag = false; private last = -999; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 701 + 223 + Math.floor(this.s.T)); }
  save(): AutoSave { return { v: 1, who: this.who, trip: this.trip, plan: this.plan, n: this.n, km: this.km, rode: this.rode, ponds: this.ponds, wet: this.wet, flag: this.flag, last: this.last }; }
  load(d?: AutoSave) { this.who = d?.who; this.trip = d?.trip; this.plan = d?.plan; this.n = d?.n ?? 0; this.km = d?.km ?? 0; this.rode = d?.rode ?? []; this.ponds = d?.ponds ?? 0; this.wet = d?.wet; this.flag = d?.flag ?? false; this.last = d?.last ?? -999; this.reseed(); }
  house() { return this.s.buildings.find((b) => b.kind === "garage" && b.construction === undefined); }
  /** entwicklung.ts: a car needs a road that carries it */
  possible() { return this.s.entw.roadGrade() > 0; }
  mods(): Partial<Record<Lever, number>>[] { return this.house() && !this.wet && alive(this.s, this.who) ? [{ handel: 1.015, laune: 0.003, zuzug: 1.03 }] : []; }
  private smith() { return this.s.living().find((a) => a.info.job === "smith"); }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(); if (!this.house()) return; let a = alive(s, this.who); if (a && s.age(a) > 74) a = undefined; if (!a) { a = choose(s, r, (x) => x.info.temperament.curiosity * 0.5 + Math.min(0.8, x.coins / 600) - x.info.temperament.anxiety * 0.3, ["merchant", "smith", "miller"], [21, 66]); if (!a) return; const was = this.who; this.who = a.info.id; s.life.addJoy(a, 0.12); s.addChron("event", (was ? T.heir : T.first)(a.info.name), [a.info.id], 0); }
    if (this.trip && this.trip.day < d) this.trip = undefined; if (this.wet) { if (d < this.wet.until) return; this.wet = undefined; s.treasury = Math.max(0, s.treasury - AUTO.tow); s.addChron("event", s.chronist.say("car_out", T.out.map((f) => f(a!.info.name))), [a.info.id], 0); }
    this.call = undefined; this.plan = !a.inside?.startsWith("@") && s.stormUntil <= s.T && !s.krank.quarantine && !(s.season() === "winter" && d % 3) && (s.isSunday() || r.chance(AUTO.week)) ? d * 1440 + r.range(...AUTO.hours) * 60 : undefined;
  }
  /** once a minute: leave, and come back */
  tick() {
    const s = this.s, b = this.house(), o = this.trip; if (o) { if (s.T >= o.from + outing(o.path.length, this.flag)) this.home(); return; } const a = alive(s, this.who), c = this.call; if (c) { if (!b || !a) { this.call = undefined; return; } const g = alive(s, c.guest), sits = (x?: Agent) => !!x && x.inside === b.id && x.task?.kind === "autofahrt"; if (sits(a) && (!g || sits(g))) this.leave(c.path, a, g); else if (s.T > c.until) { if (sits(a)) this.leave(c.path, a, sits(g) ? g : undefined); else this.call = undefined; if (g && !this.trip?.guest && g.task?.kind === "autofahrt") g.task.until = s.T; } return; }
    if (this.plan === undefined || s.T < this.plan) return; const late = s.T > this.plan + 90; this.plan = undefined; if (late || !b || !a || a.inside?.startsWith("@") || s.krank.of(a) || a.convId !== undefined || a.task?.kind === "sleep") return; const path = this.route(); if (!path) return;
    const L = s.living().filter((x) => x !== a && s.age(x) >= 8 && !s.entw.isVisitor(x) && !x.inside?.startsWith("@") && x.convId === undefined && x.task?.kind !== "sleep" && !s.krank.of(x) && Math.hypot(x.x - b.door.x, x.y - b.door.y) < 40), g = L.length ? this.r.weighted(L, (x) => (this.rode.includes(x.info.id) ? 0.1 : 1) * (0.2 + x.info.temperament.curiosity + Math.max(0, a.rel[x.info.id] ?? 0))) : undefined, dur = outing(path.length, this.flag) + 90; this.call = { path, until: s.T + 60, ...(g ? { guest: g.info.id } : {}) };
    // they walk to the garage and get in; while the car is out they count as being inside, and the browser shows them in their seats
    for (const x of [a, ...(g ? [g] : [])]) s.assign(x, s.taskHelpers(x).inside(b, "idle", dur, T.boards, this.r.pick(x === a ? T.drive : T.ride), { kind: "autofahrt", noTalk: true }));
  }
  private leave(path: Pt[], a: Agent, g?: Agent) { const s = this.s, m = this.smith(); this.call = undefined; this.trip = { path, from: s.T, day: s.dayAbs(), ...(g ? { guest: g.info.id } : {}) }; if (m && a.coins >= AUTO.fuel) { a.coins -= AUTO.fuel; m.coins += AUTO.fuel; } }
  private home() { const s = this.s, r = this.r, o = this.trip!, a = alive(s, this.who), g = alive(s, o.guest), d = s.dayAbs(); this.trip = undefined; this.n++; for (const x of [a, g]) if (x?.task?.kind === "autofahrt") x.task.until = s.T; this.km += o.path.length * 2; if (g) { const first = !this.rode.includes(g.info.id); if (first) this.rode.push(g.info.id); s.life.addJoy(g, first ? 0.1 : 0.03); if (a) s.setRel(g, a, (g.rel[a.info.id] ?? 0) + 0.06); } if (a) s.life.addJoy(a, 0.03); const lv = s.reife.level("car") * (this.flag ? AUTO.safe : 1); if (lv > 0 && d - this.last > AUTO.pause && r.chance(AUTO.pond * lv)) { this.splash(); return; } if (a) s.story("auto", 16, "event", s.chronist.say(g ? "car_ride" : "car", (g ? T.rides : T.alone).map((f) => f(a.info.name, g?.info.name ?? ""))), [a.info.id, ...(g ? [g.info.id] : [])], 0); }
  /** along the road to somewhere outside; the way there is also the way back */
  private route(): Pt[] | undefined {
    const s = this.s, b = this.house(); if (!b) return undefined; const W = s.map.width, H = s.map.height, M = s.map.terrain, road = (i: number) => (M[i] === "road" || M[i] === "plaza") && !s.blocked[i], next = (i: number) => { const x = i % W; return [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W].filter((j) => j >= 0 && j < W * H); };
    const trace = (from: Map<number, number>, k: number) => { const P: Pt[] = []; for (; k >= 0; k = from.get(k)!) P.push({ x: k % W, y: (k / W) | 0 }); return P.reverse(); };
    // over the meadow to the nearest road that leads somewhere (a few tiles in front of a barn are no road), then along it
    const q0 = b.door.y * W + b.door.x, came = new Map<number, number>([[q0, -1]]), Z = [q0], seen = new Set<number>();
    for (let q = 0; q < Z.length && q < AUTO.search; q++) {
      const i = Z[q]!; if (road(i) && !seen.has(i)) {
        const from = new Map<number, number>([[i, -1]]), far = new Map<number, number>([[i, 0]]), Q = [i]; for (let k = 0; k < Q.length; k++) { const c = Q[k]!, n = far.get(c)!; seen.add(c); if (n < AUTO.reach[1]) for (const j of next(c)) if (!from.has(j) && road(j)) { from.set(j, c); far.set(j, n + 1); Q.push(j); } }
        const E = Q.filter((c) => far.get(c)! >= AUTO.reach[0]); if (E.length) return [...trace(came, i).slice(0, -1), ...trace(from, this.r.weighted(E, (c) => far.get(c)! ** 2))];
      }
      for (const j of next(i)) if (!came.has(j) && s.walkable(j)) { came.set(j, i); Z.push(j); }
    }
    return undefined;
  }
  // ------------------------------------------------------------ hardship
  /** the water nearest to a road; a village without any has a dung heap */
  private shore(): Pt { const s = this.s, W = s.map.width, H = s.map.height, M = s.map.terrain, b = this.house()!, p = s.buildings.find((x) => x.kind === "fischteich" && x.construction === undefined); if (p) return { x: p.x + Math.floor(p.w / 2), y: p.y + Math.floor(p.h / 2) }; let best: Pt | undefined, m = 1e9; for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { if (M[y * W + x] !== "water") continue; const d = Math.hypot(x - b.door.x, y - b.door.y); if (d < m && [1, -1, W, -W].some((k) => M[y * W + x + k] !== "water")) { m = d; best = { x, y }; } } return best ?? { x: b.door.x + 1, y: b.door.y + 1 }; }
  private splash() { const s = this.s, r = this.r, d = s.dayAbs(), a = alive(s, this.who), p = this.shore(); this.last = d; this.ponds++; this.trip = undefined; this.wet = { ...p, until: d + r.int(...AUTO.out) }; if (a) { s.setEmotion(a, "shame", 0.8); s.life.addJoy(a, -0.05); } for (const x of s.living()) if (s.age(x) < 14) s.life.addJoy(x, 0.03); s.addChron("event", s.chronist.say("car_pond", T.pond.map((f) => f(a?.info.name ?? "?"))), a ? [a.info.id] : [], 0); if (!this.flag && !s.drama.hasMotion("auto_fahne")) s.drama.motion({ kind: "ext", ext: "auto_fahne", prio: 4 }); }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true;
    this.s.drama.extMotions.auto_fahne = { text: () => T.motion, lean: (a) => a.info.temperament.anxiety * 0.6 + a.info.temperament.stubbornness * 0.15 - a.info.temperament.curiosity * 0.3 - (a.info.id === this.who ? 1 : 0), apply: (_q, pass) => { if (!pass) return T.motionNo; this.flag = true; return T.motionYes; } };
  }
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, b = this.house(), h = s.hour(); if (!b || h < 8 || h >= 20 || s.krank.of(a) || s.entw.isVisitor(a)) return false; const { inside, outside } = s.taskHelpers(a); if (a.info.id === this.who && !this.trip && !this.wet && r.chance(0.35)) { s.assign(a, inside(b, "working", r.range(40, 90), T.workWalk, r.pick(T.work), { kind: "autopflege" })); return true; }
    if (this.wet && s.age(a) >= 5 && r.chance(s.age(a) < 14 ? 0.3 : 0.08) && s.living().filter((x) => x.task?.kind === "auto_schau").length < 12) { const L = s.neighbourTiles({ x: Math.floor(this.wet.x), y: Math.floor(this.wet.y) }, 2).filter((p) => !s.blocked[p.y * s.map.width + p.x] && s.map.terrain[p.y * s.map.width + p.x] !== "water"); if (L.length) { s.assign(a, outside(L, "talking", r.range(20, 45), T.lookWalk, r.pick(T.look), { kind: "auto_schau", onDone: (x) => { s.life.addJoy(x, 0.01); } })); return true; } } return false;
  }
  god(ev: "car_in_pond" | "grand_tour") { const s = this.s; if (ev === "car_in_pond") { if (this.house() && !this.wet) this.splash(); else s.addChron("event", T.wheelbarrow, [], 0); return; } this.wet = undefined; for (const a of s.living()) { s.life.addJoy(a, 0.03); if (this.house() && s.age(a) >= 5 && !this.rode.includes(a.info.id) && this.r.chance(0.3)) this.rode.push(a.info.id); } s.addChron("festival", this.house() ? T.tour : T.cardboard, [], 0); }
  notes(a: Agent): string[] { return a.info.id === this.who ? [T.note] : this.rode.includes(a.info.id) ? [T.noteRode] : []; }
  view(): CarView | undefined { if (!this.house()) return undefined; const s = this.s, d = s.dayAbs(), a = alive(s, this.who), o = this.trip, g = alive(s, o?.guest), w = this.wet; return { ...(a ? { who: a.info.name } : {}), n: this.n, km: this.km, rode: this.rode.length, ...(o ? { path: o.path.flatMap((p) => [p.x, p.y]), from: o.from % 1440, ...(g ? { guest: g.info.name } : {}) } : {}), ...(w ? { pond: { x: w.x, y: w.y, days: Math.max(1, w.until - d) } } : {}), ...(this.flag ? { flag: true as const } : {}), ...(this.ponds ? { ponds: this.ponds } : {}) }; }
}
