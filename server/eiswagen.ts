// [Ice cream cart] A bell in the street (server/eiswagen.ts, class Eiswagen, sim.eiswagen). No building of its own; the ice comes from the ice house.
//  • From 55 people on, once there is an ice house: in summer somebody pushes a cart from street to street, five stops a day. Children run after the bell,
//    and every week there is another flavour, not always a good idea.
//  • Hardship, gate "cartroll" (reife.ts): on a slope the cart sets off by itself, downhill, with everything on it. The council may pay for a wedge and a
//    brake. God mode: `cart_rolls` and `free_ice`.
import type { IceCartView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { alive, choose } from "./amt.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/eiswagen.ts";

export const WAGEN = { people: 55, from: 88, to: 184, open: 12, close: 19, stops: 5, use: 0.35, price: 1, buy: 25, bad: 0.02, pause: 30, lies: [120, 260] as const, far: 14, safe: 0.12, cost: 40 };
type P = [number, number];
export interface WagenSave { v: 1; who?: string; week: number; k: number; day?: number; stops: P[]; sold: number; plan?: number; roll?: { from: P; to: P; at: number; until: number; wet?: boolean }; rolls: number; brake?: boolean; last: number; free?: number }

export class Eiswagen {
  who?: string; private week = -1; /** the flavour */ k = 0; private day?: number; stops: P[] = []; sold = 0; private plan?: number; /** it has rolled away and lies there */ roll?: WagenSave["roll"]; rolls = 0; brake = false; private last = -999; /** a day on which nobody pays */ private free?: number; private ate = new Set<string>(); private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 1013 + 127 + Math.floor(this.s.T)); }
  save(): WagenSave { return { v: 1, who: this.who, week: this.week, k: this.k, day: this.day, stops: this.stops, sold: this.sold, plan: this.plan, roll: this.roll, rolls: this.rolls, brake: this.brake, last: this.last, free: this.free }; }
  load(d?: WagenSave) { this.who = d?.who; this.week = d?.week ?? -1; this.k = d?.k ?? 0; this.day = d?.day; this.stops = d?.stops ?? []; this.sold = d?.sold ?? 0; this.plan = d?.plan; this.roll = d?.roll; this.rolls = d?.rolls ?? 0; this.brake = d?.brake ?? false; this.last = d?.last ?? -999; this.free = d?.free; this.ate.clear(); this.reseed(); }
  mods(): Partial<Record<Lever, number>>[] { return this.day === this.s.dayAbs() ? [{ laune: 0.004 }] : []; }
  private span() { return (WAGEN.close - WAGEN.open) / WAGEN.stops; }
  /** the stop it is at right now */
  now(): number | undefined { const h = this.s.hour(); if (this.day !== this.s.dayAbs() || !this.stops.length || h < WAGEN.open || h >= WAGEN.close || this.s.stormUntil > this.s.T || !alive(this.s, this.who)) return undefined; return Math.min(this.stops.length - 1, Math.floor((h - WAGEN.open) / this.span())); }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(), doy = d % 360; this.ate.clear(); this.plan = undefined; if (this.free !== undefined && this.free < d) this.free = undefined; if (!this.who && s.reife.people() < WAGEN.people || !s.eiskeller.house()) return;
    let a = alive(s, this.who); if (a && s.age(a) > 72) a = undefined; if (!a) { if (!this.who && s.treasury < WAGEN.buy * 3) return; a = choose(s, r, (x) => x.info.temperament.sociability * 0.6 - x.info.temperament.anxiety * 0.2, ["merchant", "baker", "peddler"], [16, 66]); if (!a) return; const was = this.who; if (!was) s.treasury -= WAGEN.buy; this.who = a.info.id; s.life.addJoy(a, 0.08); s.addChron("event", (was ? T.heir : T.first)(a.info.name), [a.info.id], 0); }
    if (doy < WAGEN.from || doy >= WAGEN.to || s.krank.quarantine || s.stormUntil > s.T || s.eiskeller.stock < 1) return;
    if (this.week !== Math.floor(d / 7)) { this.week = Math.floor(d / 7); let k = this.k; while (k === this.k) k = r.int(0, T.flavours.length - 1); this.k = k; const odd = T.odd.includes(k); s.story(odd ? "eiswagen_seltsam" : "eiswagen_sorte", odd ? 20 : 40, "misc", s.chronist.say(odd ? "eiswagen_seltsam" : "eiswagen_sorte", (odd ? T.strange : T.week).map((f) => f(T.flavours[k]!, a!.info.name))), [a.info.id], 0); }
    // five streets, not always the same ones
    const H = r.shuffle(s.buildings.filter((b) => b.kind === "house" && b.construction === undefined && b.residents?.length)), L: P[] = []; for (const b of H) { const p = s.neighbourTiles(b.door, 1)[0]; if (p && !L.some(([x, y]) => Math.hypot(x - p.x, y - p.y) < 6)) L.push([p.x, p.y]); if (L.length >= WAGEN.stops) break; } if (!L.length) return;
    // a sensible round: always on to the nearest one
    const S = [L.shift()!]; while (L.length) { const [x, y] = S.at(-1)!; L.sort((p, q) => Math.hypot(p[0] - x, p[1] - y) - Math.hypot(q[0] - x, q[1] - y)); S.push(L.shift()!); } this.stops = S; this.day = d; s.eiskeller.stock = Math.max(0, s.eiskeller.stock - WAGEN.use);
    const lv = s.reife.level("cartroll") * (this.brake ? WAGEN.safe : 1); if (lv > 0 && d - this.last > WAGEN.pause && r.chance(WAGEN.bad * lv)) this.plan = d * 1440 + r.range(WAGEN.open + 1, WAGEN.close - 3) * 60;
  }
  tick() { const s = this.s; if (this.roll) { if (s.T >= this.roll.until) { const a = alive(s, this.who); this.roll = undefined; if (a) s.addChron("misc", s.chronist.say("eiswagen_wieder", T.back.map((f) => f(a.info.name))), [a.info.id], 0); } return; } if (this.plan !== undefined && s.T >= this.plan) { this.plan = undefined; this.away(); } }
  // ------------------------------------------------------------ hardship
  /** downhill, always to the lowest tile next door, until something is in the way */
  private slope([x0, y0]: P): { to: P; wet: boolean } {
    const s = this.s, m = s.map, W = m.width; let x = x0, y = y0, wet = false; const been = new Set([y * W + x]); for (let n = 0; n < WAGEN.far; n++) { let b: P | undefined, v = m.elevation[y * W + x]! + 0.02; for (const [p, q] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]] as const) { const X = x + p, Y = y + q, i = Y * W + X; if (X < 1 || Y < 1 || X >= W - 1 || Y >= m.height - 1 || been.has(i)) continue; const water = m.terrain[i] === "water"; if (!water && !s.walkable(i)) continue; const e = m.elevation[i]! - (water ? 0.1 : 0) + (p && q ? 0.005 : 0); if (e < v) { v = e; b = [X, Y]; } } if (!b) break; [x, y] = b; been.add(y * W + x); if (m.terrain[y * W + x] === "water") { wet = true; break; } } return { to: [x, y], wet };
  }
  private away(): boolean {
    const s = this.s, r = this.r, i = this.now(), a = alive(s, this.who); if (i === undefined || !a || this.roll) return false; const from = this.stops[i]!, { to, wet } = this.slope(from); this.roll = { from, to, at: s.T, until: s.T + r.range(...WAGEN.lies), ...(wet ? { wet: true } : {}) }; this.rolls++; this.last = s.dayAbs(); this.sold += 5; s.setEmotion(a, "fear", 0.8); s.life.addJoy(a, -0.04); a.task = undefined;
    for (const x of s.living()) if (x.task?.kind === "eisholen") { s.life.addJoy(x, 0.04); x.task.until = s.T; } s.addChron("event", s.chronist.say(wet ? "eiswagen_nass" : "eiswagen_weg", (wet ? T.wet : T.gone).map((f) => f(a.info.name, T.flavours[this.k]!))), [a.info.id], 0); if (!this.brake && !s.drama.hasMotion("eis_bremse")) s.drama.motion({ kind: "ext", ext: "eis_bremse", prio: 3 }); return true;
  }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.eis_bremse = { text: () => T.motion(WAGEN.cost), lean: (a) => a.info.conscience * 0.4 + a.info.temperament.anxiety * 0.3 + (this.who === a.info.id ? 0.4 : 0) + (s.treasury > 120 ? 0.05 : -0.35) - 0.05, apply: (_q, pass) => { if (!pass || s.treasury < WAGEN.cost) return T.motionNo; s.treasury -= WAGEN.cost; this.brake = true; return T.motionYes; } };
  }
  /** sim.decide, before work: the seller walks from stop to stop, everybody else runs after the bell */
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, i = this.now(); if (i === undefined || s.krank.of(a) || s.entw.isVisitor(a)) return false; const [x, y] = this.stops[i]!, me = a.info.id, at = s.neighbourTiles({ x, y }, 1), { outside } = s.taskHelpers(a);
    if (this.roll) { const o = this.roll; if (me !== this.who && (s.age(a) < 8 || !r.chance(0.1) || Math.hypot(o.to[0] - a.x, o.to[1] - a.y) > 25 || s.living().filter((q) => q.task?.kind === "eisretten").length >= 6)) return false; const L = s.neighbourTiles({ x: o.to[0], y: o.to[1] }, 1); if (!L.length) return false; s.assign(a, outside(L, "working", r.range(20, 45), T.saveWalk, r.pick(T.save), { kind: "eisretten", onDone: (q) => { this.roll && (this.roll.until -= 25); s.life.addJoy(q, 0.02); } })); return true; }
    if (me === this.who) { const end = (WAGEN.open + (i + 1) * this.span() - s.hour()) * 60; if (end < 4) return false; s.assign(a, { kind: "eiswagen", activity: "trading", duration: end, intentWalk: T.workWalk, intentDo: r.pick(T.work), dest: { x, y } }); return true; }
    const age = s.age(a); if (age < 3 || this.ate.has(me) || Math.hypot(x - a.x, y - a.y) > (age < 15 ? 26 : 12) || !r.chance(age < 15 ? 0.3 : 0.05) || s.living().filter((q) => q.task?.kind === "eisholen").length >= 12) return false;
    this.ate.add(me); s.assign(a, outside(at, "idle", r.range(8, 20), T.walk, r.pick(T.odd.includes(this.k) ? T.eatOdd : T.eat), { kind: "eisholen", noTalk: false, onDone: (q) => { if (this.free !== s.dayAbs()) { const p = Math.min(Math.max(0, q.coins), WAGEN.price), w = alive(s, this.who); q.coins -= p; if (w) w.coins += p; } this.sold++; s.life.addJoy(q, T.odd.includes(this.k) ? 0.015 : 0.03); q.needs.hunger = clamp(q.needs.hunger - 0.08); } })); return true;
  }
  god(ev: "cart_rolls" | "free_ice") { const s = this.s; if (ev === "cart_rolls") { if (!this.away()) s.addChron("event", this.who ? T.shed : T.wheelbarrow, [], 0); return; } this.free = s.dayAbs(); for (const a of s.living()) s.life.addJoy(a, s.age(a) < 14 ? 0.05 : 0.02); s.addChron("festival", this.who ? T.free : T.snow, [], 0); }
  notes(a: Agent): string[] { return a.info.id === this.who ? [T.note(T.flavours[this.k]!)] : []; }
  view(): IceCartView | undefined { if (!this.who) return undefined; const s = this.s, i = this.now(), o = this.roll, p = i === undefined ? undefined : this.stops[i]; return { who: alive(s, this.who)?.info.name, flavour: T.flavours[this.k]!, k: this.k, sold: this.sold, ...(p ? { at: p } : {}), ...(o ? { roll: { from: o.from, to: o.to, t: Math.round(s.T - o.at), ...(o.wet ? { wet: true as const } : {}) } } : {}), ...(this.brake ? { brake: true as const } : {}), ...(this.rolls ? { rolls: this.rolls } : {}) }; }
}
