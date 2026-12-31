// [Flying machine] Canvas, wire and no plan for landing (server/flieger.ts, class Flieger, sim.flieger). Where it is in the air: shared/flug.ts.
//  • Project `flugfeld` (230 people, the motor car, the inventors' workshop): somebody builds a machine out of ash wood and bed linen. On dry days they try: twelve metres at
//    first, then a field, then over the hedge, and one day once round the church tower.
//  • After that it flies on Sundays, now and then with a guest, and everybody stands on the meadow with their head back.
//  • Hardship, gate "plane" (reife.ts): it comes down on a roof or in a haystack. Nobody is seriously hurt. The council may demand cushions, a helmet and a
//    doctor nearby. God mode: `crash_landing` and `loop_flight`.
import type { PlaneView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { FLUG, flightTime, type Flight } from "../shared/flug.ts";
import { alive, choose } from "./amt.ts";
import { freeSpot } from "./platz.ts";
import { Rng } from "./rng.ts";
import { T } from "./text/flieger.ts";

export const FLIEGER = { every: 5, hours: [10, 16] as const, first: 12, grow: 1.34, crowd: 40, bad: 0.13, pause: 45, days: [8, 14] as const, dent: 0.15, cost: 90, safe: 0.12, fuel: 4 };
export interface FliegerSave { v: 1; who?: string; best: number; n: number; next: number; plan?: number; up?: Flight & { from: number; guest?: string }; wreck?: { x: number; y: number; until: number }; round?: number; crashes: number; pad?: boolean; last: number }

export class Flieger {
  who?: string; /** metres */ best = 0; /** attempts */ n = 0; private next = 0; private plan?: number; up?: FliegerSave["up"]; wreck?: FliegerSave["wreck"]; /** day of the first round */ round?: number; crashes = 0; pad = false; private last = -999; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 743 + 251 + Math.floor(this.s.T)); }
  save(): FliegerSave { return { v: 1, who: this.who, best: this.best, n: this.n, next: this.next, plan: this.plan, up: this.up, wreck: this.wreck, round: this.round, crashes: this.crashes, pad: this.pad, last: this.last }; }
  load(d?: FliegerSave) { this.who = d?.who; this.best = d?.best ?? 0; this.n = d?.n ?? 0; this.next = d?.next ?? 0; this.plan = d?.plan; this.up = d?.up; this.wreck = d?.wreck; this.round = d?.round; this.crashes = d?.crashes ?? 0; this.pad = d?.pad ?? false; this.last = d?.last ?? -999; this.reseed(); }
  house() { return this.s.buildings.find((b) => b.kind === "flugfeld" && b.construction === undefined); }
  mods(): Partial<Record<Lever, number>>[] { return this.house() && alive(this.s, this.who) ? [{ zuzug: 1.03, forschung: 1.03, ...(this.round !== undefined ? { laune: 0.004 } : {}) }] : []; }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(); if (!this.house()) return; let a = alive(s, this.who); if (a && s.age(a) > 66) a = undefined; if (!a) { a = choose(s, r, (x) => x.info.temperament.curiosity * 0.7 - x.info.temperament.anxiety * 0.4, ["scholar", "smith", "carpenter"], [19, 58]); if (!a) return; const was = this.who; this.who = a.info.id; s.life.addJoy(a, 0.12); s.addChron("event", (was ? T.heir : T.first)(a.info.name), [a.info.id], 0); }
    if (this.wreck && d >= this.wreck.until) { this.wreck = undefined; s.addChron("event", s.chronist.say("plane_mended", T.mended.map((f) => f(a!.info.name))), [a.info.id], 0); }
    if (this.up && s.T > this.up.from + 300) this.up = undefined; const fine = !this.wreck && s.stormUntil <= s.T && !s.krank.quarantine && s.season() !== "winter" && !a.inside?.startsWith("@") && !s.krank.of(a); this.plan = fine && (this.round === undefined ? d >= this.next : s.isSunday()) ? d * 1440 + r.range(...FLIEGER.hours) * 60 : undefined;
  }
  /** once a minute: start and land */
  tick() {
    const s = this.s, u = this.up; if (u) { if (s.T >= u.from + flightTime(u)) this.land(u); return; } if (this.plan === undefined || s.T < this.plan) return; const late = s.T > this.plan + 150, a = alive(s, this.who), b = this.house(); if (late || !a || !b || this.wreck) { this.plan = undefined; return; }
    if (a.inside === b.id && a.task?.kind === "flugzeug") { this.plan = undefined; this.start(a); } else if (a.convId === undefined && a.task?.kind !== "sleep" && a.task?.kind !== "flugzeug" && !a.inside?.startsWith("@")) s.assign(a, s.taskHelpers(a).inside(b, "working", 200, T.workWalk, T.ready, { kind: "flugzeug", noTalk: true }));
  }
  private start(a: Agent) {
    const s = this.s, r = this.r, b = this.house()!, c = s.buildings.find((x) => x.kind === "church") ?? s.buildings[0]!, m = this.round !== undefined ? FLUG.round + r.int(100, 900) : Math.round(Math.max(FLIEGER.first, this.best * r.range(0.75, FLIEGER.grow * 1.25))); this.n++; this.next = s.dayAbs() + FLIEGER.every; const f: Flight = { x: b.x + b.w / 2, y: b.y + b.h - 0.5, cx: c.x + c.w / 2, cy: c.y + c.h / 2, m };
    const L = this.round !== undefined ? s.living().filter((x) => x !== a && s.age(x) >= 12 && !x.inside?.startsWith("@") && x.convId === undefined && x.task?.kind !== "sleep" && !s.krank.of(x) && !s.entw.isVisitor(x) && Math.hypot(x.x - b.door.x, x.y - b.door.y) < 14 && x.info.temperament.anxiety < 0.6) : [], g = L.length && r.chance(0.7) ? r.weighted(L, (x) => 0.1 + x.info.temperament.curiosity) : undefined;
    this.up = { ...f, from: s.T, ...(g ? { guest: g.info.id } : {}) }; const dur = flightTime(f) + 4; for (const x of [a, ...(g ? [g] : [])]) s.assign(x, s.taskHelpers(x).inside(b, "idle", dur + (x === g ? 20 : 0), T.workWalk, x === a ? T.fly : T.ride, { kind: "flugzeug", noTalk: true })); if (a.coins > FLIEGER.fuel) a.coins -= FLIEGER.fuel;
  }
  private land(u: NonNullable<FliegerSave["up"]>) {
    const s = this.s, r = this.r, a = alive(s, this.who), g = alive(s, u.guest), d = s.dayAbs(), rec = u.m > this.best; this.up = undefined; if (!a) return; const lv = s.reife.level("plane") * (this.pad ? FLIEGER.safe : 1); if (lv > 0 && d - this.last > FLIEGER.pause && r.chance(FLIEGER.bad * lv)) { this.crash(); return; }
    this.best = Math.max(this.best, u.m); s.life.addJoy(a, rec ? 0.06 : 0.02); if (g) { s.life.addJoy(g, 0.12); s.setRel(g, a, (g.rel[a.info.id] ?? 0) + 0.08); s.remember(g, T.memRide); } for (const x of s.living()) if (x.task?.kind === "flug_schau") s.life.addJoy(x, 0.02);
    if (u.m >= FLUG.round && this.round === undefined) { this.round = d; for (const x of s.living()) s.life.addJoy(x, 0.05); s.drama.addRep(a, 0.15); s.addChron("festival", T.tower(a.info.name, this.n), [a.info.id], 0); return; }
    if (this.round !== undefined) s.story("flug", 24, "festival", s.chronist.say(g ? "plane_guest" : "plane_sunday", (g ? T.guests : T.sunday).map((f) => f(a.info.name, g?.info.name ?? ""))), [a.info.id, ...(g ? [g.info.id] : [])], 0); else s.addChron("event", s.chronist.say(rec ? "plane_further" : "plane_short", (rec ? T.further : T.short).map((f) => f(a.info.name, u.m))), [a.info.id], 0);
  }
  // ------------------------------------------------------------ hardship
  private crash() {
    const s = this.s, r = this.r, a = alive(s, this.who), b = this.house(); if (!a || !b) return; const H = s.buildings.filter((x) => x.kind === "house" && x.look && x.construction === undefined && x.abandoned === undefined && Math.hypot(x.x - b.x, x.y - b.y) < 30), h = H.length && r.chance(0.6) ? r.pick(H) : undefined; this.last = s.dayAbs(); this.crashes++; this.up = undefined; this.plan = undefined; const g = h ? undefined : /* the haystack stands on dry ground */ freeSpot(s, 2, 2, { x: b.x + b.w / 2, y: b.y + b.h / 2 }, 2, 16); this.wreck = { x: h ? h.x + h.w / 2 : g ? g.x + 1 : b.door.x + 0.5, y: h ? h.y + h.h / 2 : g ? g.y + 1 : b.door.y + 0.5, until: this.last + r.int(...FLIEGER.days) };
    s.setEmotion(a, "shame", 0.7); s.life.addJoy(a, -0.05); if (h) { h.look!.condition = Math.max(0.15, h.look!.condition - FLIEGER.dent); s.outbox.push({ type: "houseLook", id: h.id, look: h.look! }); for (const x of s.houses.household(h)) s.setEmotion(x, "anger", 0.5); } s.addChron("event", h ? s.chronist.say("plane_roof", T.roof.map((f) => f(a.info.name, h.name))) : s.chronist.say("plane_hay", T.hay.map((f) => f(a.info.name))), [a.info.id], 0); if (!this.pad && !s.drama.hasMotion("flug_helm")) s.drama.motion({ kind: "ext", ext: "flug_helm", prio: 4 });
  }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.flug_helm = { text: () => T.motion(FLIEGER.cost), lean: (a) => a.info.temperament.anxiety * 0.5 + a.info.conscience * 0.3 + (s.treasury > 280 ? 0 : -0.4) - (a.info.id === this.who ? 0.4 : 0) - 0.1, apply: (_q, pass) => { if (!pass || s.treasury < FLIEGER.cost) return T.motionNo; s.treasury -= FLIEGER.cost; this.pad = true; return T.motionYes; } };
  }
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, b = this.house(), h = s.hour(); if (!b || h < 8 || h > 19 || s.krank.of(a) || s.entw.isVisitor(a)) return false; const { inside, outside } = s.taskHelpers(a); if (a.info.id === this.who) { if (this.up || !r.chance(0.5)) return false; s.assign(a, inside(b, "working", r.range(50, 110), T.workWalk, r.pick(this.wreck ? T.repair : T.work), { kind: "flugzeug" })); return true; }
    const soon = this.up || this.plan !== undefined && s.T > this.plan - 70; if (!soon || s.age(a) < 4 || !r.chance(s.age(a) < 16 ? 0.7 : 0.35) || s.living().filter((x) => x.task?.kind === "flug_schau").length >= FLIEGER.crowd) return false; s.assign(a, outside(s.neighbourTiles(b.door, 3), "talking", r.range(40, 80), T.walk, r.pick(T.watch), { kind: "flug_schau" })); return true;
  }
  god(ev: "crash_landing" | "loop_flight") { const s = this.s, a = alive(s, this.who); if (ev === "crash_landing") { if (this.house() && a) this.crash(); else s.addChron("event", T.kite, [], 0); return; } for (const x of s.living()) s.life.addJoy(x, 0.03); if (this.house() && a) { this.wreck = undefined; this.best = Math.max(this.best, FLUG.round); this.round ??= s.dayAbs(); this.up = undefined; if (!a.inside?.startsWith("@")) this.start(a); } s.addChron("festival", this.house() && a ? T.loop(a.info.name) : T.goose, a && this.house() ? [a.info.id] : [], 0); }
  notes(a: Agent): string[] { return a.info.id === this.who ? [T.note(this.best)] : []; }
  view(): PlaneView | undefined { if (!this.house()) return undefined; const s = this.s, a = alive(s, this.who), u = this.up, w = this.wreck, g = alive(s, u?.guest); return { ...(a ? { who: a.info.name } : {}), best: this.best, n: this.n, ...(this.round !== undefined ? { round: true as const } : {}), ...(u ? { up: { x: u.x, y: u.y, cx: u.cx, cy: u.cy, m: u.m, from: Math.round((u.from % 1440) * 10) / 10 } } : {}), ...(g ? { guest: g.info.name } : {}), ...(w ? { wreck: { x: w.x, y: w.y, days: Math.max(1, w.until - s.dayAbs()) } } : {}), ...(this.pad ? { pad: true as const } : {}), ...(this.crashes ? { crashes: this.crashes } : {}) }; }
}
