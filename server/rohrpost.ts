// [Tube mail] Brass tubes over the roofs (server/rohrpost.ts, class Rohrpost, sim.rohrpost).
//  • Project `rohrpost` (185 people, after the engine house): from the central office tubes grow to the important buildings, one after the other. Capsules
//    whizz through them with letters, orders and sandwiches; trade and the offices get a little quicker.
//  • Hardship, gate "tubejam" (reife.ts): a capsule gets stuck, and the town listens to a wall. Or a love letter arrives in the town hall and is read out,
//    because everything there is read out. The council may buy a brush on a very long rope. God mode: `capsule_stuck` and `express_day`.
import type { BuildingKind, TubeView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { alive, choose } from "./amt.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/rohrpost.ts";

export const ROHR = { every: 5, most: 9, reach: 40, bad: 0.035, pause: 30, days: [1, 4] as const, love: 0.4, safe: 0.15, cost: 90, open: [8, 18] as const };
const FIRST: BuildingKind[] = ["rathaus", "posthaus", "bankhaus", "bahnhof", "redaktion", "tavern", "spital", "hotel", "bakery", "kaffeehaus", "fernsprechamt", "school", "museum", "konditorei"];
export interface RohrSave { v: 1; who?: string; to: string[]; next: number; sent: number; stuck?: { i: number; until: number; what: number }; jams: number; letters: number; brush?: boolean; last: number }

export class Rohrpost {
  who?: string; /** buildings with a tube */ to: string[] = []; private next = 0; /** capsules so far */ sent = 0; stuck?: RohrSave["stuck"]; jams = 0; /** letters at the wrong end */ letters = 0; brush = false; private last = -999; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 1033 + 149 + Math.floor(this.s.T)); }
  save(): RohrSave { return { v: 1, who: this.who, to: this.to, next: this.next, sent: this.sent, stuck: this.stuck, jams: this.jams, letters: this.letters, brush: this.brush, last: this.last }; }
  load(d?: RohrSave) { this.who = d?.who; this.to = d?.to ?? []; this.next = d?.next ?? 0; this.sent = d?.sent ?? 0; this.stuck = d?.stuck; this.jams = d?.jams ?? 0; this.letters = d?.letters ?? 0; this.brush = d?.brush ?? false; this.last = d?.last ?? -999; this.reseed(); }
  house() { return this.s.buildings.find((b) => b.kind === "rohrpost" && b.construction === undefined); }
  mods(): Partial<Record<Lever, number>>[] { const k = Math.min(1, this.to.length / 7); return this.house() && alive(this.s, this.who) && !this.stuck && this.to.length ? [{ handel: 1 + 0.03 * k, fleiss: 1 + 0.01 * k }] : []; }
  private on() { const s = this.s, h = s.hour(); return !!this.house() && !!this.to.length && !!alive(s, this.who) && !this.stuck && h >= ROHR.open[0] && h < ROHR.open[1]; }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(), b = this.house(); if (!b) return; let a = alive(s, this.who); if (a && s.age(a) > 70) a = undefined;
    if (!a) { a = choose(s, r, (x) => x.info.conscience * 0.5 + x.info.temperament.curiosity * 0.2, ["smith", "merchant"], [17, 62]); if (!a) return; const was = this.who; this.who = a.info.id; s.life.addJoy(a, 0.1); s.addChron("event", (was ? T.heir : T.first)(a.info.name), [a.info.id], 0); }
    const o = this.stuck && this.to[this.stuck.i]; this.to = this.to.filter((id) => s.bById.get(id) && s.bById.get(id)!.construction === undefined); if (this.stuck) { const i = o ? this.to.indexOf(o) : -1; if (i < 0) this.stuck = undefined; else this.stuck.i = i; } if (this.stuck && d >= this.stuck.until) { const w = this.stuck.what; this.stuck = undefined; s.addChron("misc", s.chronist.say("rohr_frei", T.free.map((f) => f(a!.info.name, T.goods[w]!))), [a.info.id], 0); }
    if (this.to.length && !this.stuck) { const was = this.sent; this.sent += r.int(1, 3) * this.to.length; if (Math.floor(was / 2000) !== Math.floor(this.sent / 2000)) s.addChron("event", T.many(Math.floor(this.sent / 2000) * 2000), [], 0); s.story("rohr_alltag", 34, "misc", s.chronist.say("rohr_alltag", T.odd), [], 0); }
    if (d >= this.next && this.to.length < ROHR.most) { const x = this.want(b); if (x) { this.next = d + ROHR.every; this.to.push(x.id); s.story("rohr_neu", 12, "event", s.chronist.say("rohr_neu", T.line.map((f) => f(x.name, this.to.length))), [], 0); } }
    const lv = s.reife.level("tubejam") * (this.brush ? ROHR.safe : 1); if (lv > 0 && !this.stuck && this.to.length > 1 && d - this.last > ROHR.pause && r.chance(ROHR.bad * lv)) { if (!r.chance(ROHR.love) || !this.letter()) this.jam(); }
  }
  private want(b: { id: string; x: number; y: number }) { const s = this.s, has = new Set(this.to); for (const k of FIRST) { const h = s.buildings.find((x) => x.kind === k && x.construction === undefined && !has.has(x.id) && Math.hypot(x.x - b.x, x.y - b.y) < ROHR.reach); if (h) return h; } return undefined; }
  // ------------------------------------------------------------ hardship
  private jam(): boolean { const s = this.s, r = this.r; if (this.stuck || !this.to.length) return false; const i = r.int(0, this.to.length - 1), w = r.int(0, T.goods.length - 1), h = s.bById.get(this.to[i]!)!; this.last = s.dayAbs(); this.jams++; this.stuck = { i, what: w, until: s.dayAbs() + r.int(...ROHR.days) }; s.addChron("event", s.chronist.say("rohr_steckt", T.jam.map((f) => f(h.name, T.goods[w]!))), [], 0); this.ask(); return true; }
  /** the wrong switch: what was meant for one person is heard by all */
  private letter(): boolean {
    const s = this.s, r = this.r, L = s.living().filter((x) => s.age(x) >= 18 && s.age(x) < 80 && !s.entw.isVisitor(x) && x.info.id !== this.who && !x.inside?.startsWith("@")); if (L.length < 6) return false; const a = r.weighted(L, (x) => 0.1 + x.info.temperament.sociability), p = alive(s, a.spouse) ?? s.naehe.partnerOf(a) ?? L.filter((x) => x !== a && !s.related(x, a)).sort((x, y) => (a.rel[y.info.id] ?? 0) - (a.rel[x.info.id] ?? 0))[0]; if (!p) return false;
    this.last = s.dayAbs(); this.letters++; s.setEmotion(a, "shame", 0.9); s.life.addJoy(a, -0.04); s.setEmotion(p, "joy", 0.6); s.setRel(p, a, (p.rel[a.info.id] ?? 0) + 0.15); for (const x of s.living()) s.life.addJoy(x, 0.004); s.addChron("event", s.chronist.say("rohr_brief", T.letter.map((f) => f(a.info.name, p.info.name))), [a.info.id, p.info.id], 0); this.ask(); return true;
  }
  private ask() { const s = this.s; if (!this.brush && !s.drama.hasMotion("rohr_buerste")) s.drama.motion({ kind: "ext", ext: "rohr_buerste", prio: 4 }); }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.rohr_buerste = { text: () => T.motion(ROHR.cost), lean: (a) => a.info.conscience * 0.4 + (["merchant", "elder", "smith"].includes(a.info.job) ? 0.2 : 0) + (s.treasury > 260 ? 0.1 : -0.35) - 0.05, apply: (_q, pass) => { if (!pass || s.treasury < ROHR.cost) return T.motionNo; s.treasury -= ROHR.cost; this.brush = true; return T.motionYes; } };
  }
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, b = this.house(), h = s.hour(); if (!b || h < ROHR.open[0] || h >= ROHR.open[1] || s.krank.of(a) || s.entw.isVisitor(a)) return false; const { inside, outside } = s.taskHelpers(a);
    if (a.info.id === this.who) { if (s.isSunday() && !r.chance(0.4)) return false; const q = this.stuck && s.bById.get(this.to[this.stuck.i]!); if (q) s.assign(a, outside(s.neighbourTiles(q.door, 2), "working", r.range(40, 80), T.knockWalk, r.pick(T.knock), { kind: "rohrklopfen", carryWalk: "tools" })); else s.assign(a, inside(b, "working", r.range(60, 130), T.workWalk, r.pick(T.work), { kind: "rohrpost" })); return true; }
    if (this.stuck) { if (s.age(a) < 6 || !r.chance(0.03) || s.living().filter((x) => x.task?.kind === "rohrhorchen").length >= 5) return false; const q = s.bById.get(this.to[this.stuck.i]!); if (!q || Math.hypot(q.door.x - a.x, q.door.y - a.y) > 25) return false; s.assign(a, outside(s.neighbourTiles(q.door, 2), "talking", r.range(12, 30), T.listenWalk, r.pick(T.listen), { kind: "rohrhorchen", onDone: (x) => { x.needs.social = clamp(x.needs.social - 0.25); } })); return true; }
    if (!this.on() || s.age(a) < 8 || a.coins < 6 || !r.chance(0.02 + a.info.temperament.curiosity * 0.02) || s.living().filter((x) => x.task?.kind === "rohrsenden").length >= 4) return false; s.assign(a, inside(b, "idle", r.range(15, 35), T.sendWalk, r.pick(T.send), { kind: "rohrsenden", onDone: (x) => { this.sent++; x.coins -= 1; s.treasury += 1; s.life.addJoy(x, 0.015); x.needs.curiosity = clamp(x.needs.curiosity - 0.25); } })); return true;
  }
  god(ev: "capsule_stuck" | "express_day") { const s = this.s; if (ev === "capsule_stuck") { if (!this.house() || !this.jam()) s.addChron("event", this.house() ? T.rattle : T.drainpipe, [], 0); return; } this.stuck = undefined; if (this.house()) { this.sent += 200; s.treasury += 25; } for (const a of s.living()) s.life.addJoy(a, 0.025); s.addChron("festival", this.house() ? T.express : T.plane, [], 0); }
  notes(a: Agent): string[] { return a.info.id === this.who && this.house() ? [T.note] : []; }
  view(): TubeView | undefined { if (!this.house()) return undefined; const s = this.s, q = this.stuck; return { who: alive(s, this.who)?.info.name, to: this.to, sent: this.sent, ...(this.on() ? { on: true as const } : {}), ...(q ? { stuck: q.i, what: T.goods[q.what]!, at: s.bById.get(this.to[q.i]!)?.name } : {}), ...(this.brush ? { brush: true as const } : {}), ...(this.jams + this.letters ? { jams: this.jams + this.letters } : {}) }; }
}
