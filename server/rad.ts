// [Bicycles] Two wheels and a beam (server/rad.ts, class Rad, sim.rad).
//  • With the inventors' workshop, roads of gravel or stone and 60 people the inventor builds a running machine. When it works, the smithy makes one every nine
//    days, and whoever has the coins and the nerve buys it. On roads its owner is nearly half as fast again, except in mud, snow and storm.
//  • Every summer there is a race round the village as soon as four people have a machine. The old shake their heads.
//  • Hardship, gate "bike" (reife.ts): somebody rides into the market stalls. The council may demand bells and brakes. God mode: `bike_crash` and `record_ride`.
import type { BikeView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/rad.ts";

export const RAD = { people: 60, build: 30, make: 9, price: 24, share: 0.22, most: 24, fast: 1.45, race: [100, 170] as const, from: 14, to: 16, crash: 0.02, pause: 35, cost: 40, safe: 0.3 };
export interface RadSave { v: 1; since?: number; done?: boolean; own: string[]; next: number; race?: { day: number; who: string[] }; raced: number; champ?: string; record?: number; bells?: boolean; crashes: number; last: number }

export class Rad {
  /** the inventor has been at it since this day */ since?: number; done = false; own: string[] = []; race?: { day: number; who: string[] }; champ?: string; /** best time in seconds */ record?: number; bells = false; crashes = 0; private raced = -1; private next = 0; private last = -999; private r = new Rng(1); private registered = false; private ring?: { key: number; L: { x: number; y: number }[] };
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 617 + 139 + Math.floor(this.s.T)); }
  save(): RadSave { return { v: 1, since: this.since, done: this.done, own: this.own, next: this.next, race: this.race, raced: this.raced, champ: this.champ, record: this.record, bells: this.bells, crashes: this.crashes, last: this.last }; }
  load(d?: RadSave) { this.since = d?.since; this.done = d?.done ?? false; this.own = d?.own ?? []; this.next = d?.next ?? 0; this.race = d?.race; this.raced = d?.raced ?? -1; this.champ = d?.champ; this.record = d?.record; this.bells = d?.bells ?? false; this.crashes = d?.crashes ?? 0; this.last = d?.last ?? -999; this.reseed(); }
  private ag(id?: string): Agent | undefined { const a = id ? this.s.agents.get(id) : undefined; return a?.alive ? a : undefined; }
  /** fit to ride today */
  private rides() { const s = this.s; return s.season() !== "winter" && s.stormUntil <= s.T; }
  /** sim.ts, walking: how much faster (1 = on foot) */
  speed(a: Agent): number { if (!this.own.length || !this.own.includes(a.info.id) || !this.rides()) return 1; const s = this.s, t = s.map.terrain[Math.floor(a.y) * s.map.width + Math.floor(a.x)]; return t === "road" || t === "plaza" ? RAD.fast : 1; }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(), doy = d % 360, yr = Math.floor(d / 360);
    if (!this.done) { const a = this.ag(s.erfinder.who); if (!a || !s.erfinder.house() || s.entw.roadGrade() < 1 || s.reife.people() < RAD.people) return; if (this.since === undefined) { this.since = d; s.addChron("event", s.chronist.say("rad_plan", T.plan.map((f) => f(a.info.name))), [a.info.id], 0); return; } if (d - this.since < RAD.build) return; this.done = true; this.own = [a.info.id]; this.next = d + RAD.make; s.drama.addRep(a, 0.15); s.life.addJoy(a, 0.2); s.addChron("discovery", T.works(a.info.name), [a.info.id], 0); return; }
    this.own = this.own.filter((id) => { const a = this.ag(id); return !!a && s.age(a) < 66; }); const R = this.race; if (R && R.day < d) { this.race = undefined; this.finish(R.who); }
    if (d >= this.next && this.own.length < Math.min(RAD.most, s.reife.people() * RAD.share)) { this.next = d + RAD.make; this.sell(); }
    if (this.raced !== yr && doy >= RAD.race[0] && doy <= RAD.race[1] && s.isSunday() && this.own.length >= 4 && this.rides() && !s.krank.quarantine) { this.raced = yr; this.race = { day: d, who: r.shuffle([...this.own]).slice(0, 8) }; }
    const lv = s.reife.level("bike") * (this.bells ? RAD.safe : 1); if (lv > 0 && this.rides() && d - this.last > RAD.pause && r.chance(RAD.crash * lv * Math.min(1, this.own.length / 8))) { const a = this.ag(r.pick(this.own)); if (a) this.crash(a); }
  }
  private sell() {
    const s = this.s, r = this.r, L = s.living().filter((a) => s.age(a) >= 14 && s.age(a) < 60 && a.coins >= RAD.price * 1.6 && !this.own.includes(a.info.id) && !s.entw.isVisitor(a) && !["monk"].includes(a.info.job)); if (!L.length || !s.economy.has("eisen", 1) || !s.economy.has("bretter", 1)) return; const a = r.weighted(L, (x) => 0.03 + x.info.temperament.curiosity * (1.2 - x.info.temperament.anxiety) + (["merchant", "healer", "explorer"].includes(x.info.job) ? 0.3 : 0)); s.economy.take("eisen", 1); s.economy.take("bretter", 1); a.coins -= RAD.price;
    const m = s.living().find((x) => x.info.job === "smith"); if (m) m.coins += RAD.price * 0.7; s.treasury += RAD.price * 0.1; this.own.push(a.info.id); s.life.addJoy(a, 0.07); const O = s.living().filter((x) => s.age(x) > 58), old = O.length ? r.pick(O) : undefined; if (old && r.chance(0.5)) s.story("rad_alt", 25, "misc", s.chronist.say("rad_old", T.old.map((f) => f(old.info.name, a.info.name))), [old.info.id, a.info.id], 0); else s.story("rad_neu", 25, "misc", s.chronist.say("rad_new", T.bought.map((f) => f(a.info.name))), [a.info.id], 0);
  }
  private finish(ids: string[], lift?: string) {
    const s = this.s, r = this.r, L = ids.map((id) => this.ag(id)).filter((a): a is Agent => !!a); if (L.length < 2) return; const V = L.map((a) => ({ a, t: Math.round(clamp(190 - (1 - a.info.temperament.anxiety) * 25 - Math.max(0, 35 - Math.abs(s.age(a) - 25)) * 0.8 + r.range(0, 26) - (a.info.id === lift ? 40 : 0), 95, 240)) })).sort((x, y) => x.t - y.t), w = V[0]!, best = this.record === undefined || w.t < this.record; if (best) this.record = w.t; this.champ = w.a.info.name; w.a.coins += 12; s.treasury = Math.max(0, s.treasury - 12); s.drama.addRep(w.a, 0.08); s.life.addJoy(w.a, 0.14); s.setEmotion(w.a, "joy", 0.9); s.remember(w.a, T.winMem); for (const x of s.living()) s.life.addJoy(x, 0.012);
    s.addChron("festival", s.chronist.say("rad_race", T.race.map((f) => f(w.a.info.name, V.at(-1)!.a.info.name, T.time(w.t), best))), [w.a.info.id], 0);
  }
  // ------------------------------------------------------------ hardship
  private crash(a: Agent) { const s = this.s, r = this.r, L = s.living().filter((x) => x !== a && s.age(x) >= 16 && ["merchant", "baker", "farmer", "potter", "fisher"].includes(x.info.job)), b = L.length ? r.pick(L) : undefined, c = Math.min(a.coins, r.int(4, 12)); this.last = s.dayAbs(); this.crashes++; s.heiler.hurt(a, r.chance(0.2) ? "break" : r.chance(0.5) ? "sprain" : "cut"); a.coins -= c; s.setEmotion(a, "shame", 0.8); if (b) { b.coins += c; s.setEmotion(b, "anger", 0.7); s.setRel(b, a, (b.rel[a.info.id] ?? 0) - 0.15); } s.addChron("event", s.chronist.say("rad_crash", T.crash.map((f) => f(a.info.name, b?.info.name ?? "?"))), b ? [a.info.id, b.info.id] : [a.info.id], 0); if (!this.bells && !s.drama.hasMotion("rad_klingel")) s.drama.motion({ kind: "ext", ext: "rad_klingel", prio: 4 }); }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.rad_klingel = { text: () => T.motion(RAD.cost), lean: (a) => a.info.temperament.anxiety * 0.5 + (s.age(a) > 50 ? 0.4 : 0) + a.info.conscience * 0.2 - (this.own.includes(a.info.id) ? 0.35 : 0) + (s.treasury > 150 ? 0.05 : -0.4) - 0.1, apply: (_q, pass) => { if (!pass || s.treasury < RAD.cost) return T.motionNo; s.treasury -= RAD.cost; this.bells = true; return T.motionYes; } };
  }
  /** roads around the square, in order: the course of the race */
  private course() { const s = this.s, d = s.buildings.length; if (this.ring?.key === d) return this.ring.L; const c = s.tiles.plaza[Math.floor(s.tiles.plaza.length / 2)]!, W = s.map.width, S: ({ x: number; y: number; q: number } | undefined)[] = Array(14); for (let y = Math.max(1, c.y - 12); y <= Math.min(s.map.height - 2, c.y + 12); y++) for (let x = Math.max(1, c.x - 12); x <= Math.min(W - 2, c.x + 12); x++) { const q = Math.hypot(x - c.x, y - c.y), t = s.map.terrain[y * W + x]; if (q < 5 || q > 12 || t !== "road" && t !== "grass" && t !== "meadow" || s.blocked[y * W + x]) continue; const i = Math.floor((Math.atan2(y - c.y, x - c.x) + Math.PI) / (Math.PI * 2) * 13.999), v = Math.abs(q - 8) - (t === "road" ? 3 : 0); if (!S[i] || v < S[i]!.q) S[i] = { x, y, q: v }; } const L = S.filter((p) => !!p).map((p) => ({ x: p!.x, y: p!.y })); this.ring = { key: d, L }; return L; }
  /** sim.decide, free time: the race, a look at it, a ride for fun */
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, h = s.hour(), R = this.race; if (!this.done || !this.rides() || s.age(a) < 5 || s.entw.isVisitor(a) || s.krank.of(a) || s.heiler.hurts[a.info.id]) return false; const { outside } = s.taskHelpers(a), today = R?.day === s.dayAbs(), me = this.own.includes(a.info.id), C = today || me ? this.course() : [];
    if (today && C.length > 5 && h >= RAD.from - 0.5 && h < RAD.to - 0.3) { if (R!.who.includes(a.info.id)) { s.assign(a, { kind: "radrennen", activity: "walking", duration: (RAD.to - h) * 60, intentWalk: T.raceWalk, intentDo: r.pick(T.raceDo), dest: C[0]!, noTalk: true, wander: { tiles: C, next: 0, ring: 1 } }); return true; } if (!r.chance(0.25 + a.info.temperament.sociability * 0.3)) return false; s.assign(a, outside(s.neighbourTiles(r.pick(C), 1), "idle", (RAD.to - h) * 60, T.seeWalk, r.pick(T.see), { kind: "radzuschauer", onDone: (x) => { s.life.addJoy(x, 0.015); x.needs.social = Math.max(0, x.needs.social - 0.3); } })); return true; }
    if (!me || h < 15 || h > 19.5 || C.length < 6 || !r.chance(0.08)) return false; const i = r.int(0, C.length - 1); s.assign(a, { kind: "radtour", activity: "walking", duration: r.range(25, 45), intentWalk: T.rideWalk, intentDo: r.pick(T.ride), dest: C[i]!, wander: { tiles: [...C.slice(i), ...C.slice(0, i)], next: 0, ring: 1 }, onDone: (x) => { s.life.addJoy(x, 0.012); x.needs.curiosity = Math.max(0, x.needs.curiosity - 0.3); } }); return true;
  }
  god(ev: "bike_crash" | "record_ride") { const s = this.s, a = this.own.length ? this.ag(this.r.pick(this.own)) : undefined; if (ev === "bike_crash") { if (a) this.crash(a); else s.addChron("event", T.barrow, [], 0); return; } for (const x of s.living()) s.life.addJoy(x, 0.03); s.treasury += 30; if (a && this.own.length >= 2) this.finish(this.own.slice(0, 8).concat(a.info.id), a.info.id); else s.addChron("festival", T.hoop, [], 0); }
  notes(a: Agent): string[] { return this.own.includes(a.info.id) ? [T.note] : []; }
  view(): BikeView | undefined { if (this.since === undefined && !this.done) return undefined; const d = this.s.dayAbs(), h = this.s.hour(); return { n: this.own.length, ...(this.done ? {} : { work: Math.min(99, Math.round((d - this.since!) / RAD.build * 100)) }), ...(this.own.length && this.rides() ? { riders: this.own } : {}), ...(this.race?.day === d && h < RAD.to ? { race: true as const } : {}), ...(this.champ ? { champ: this.champ, time: T.time(this.record ?? 0) } : {}), ...(this.bells ? { bells: true as const } : {}), ...(this.crashes ? { crashes: this.crashes } : {}) }; }
}
