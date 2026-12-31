// [Country] What ties the villages together: the spice and tea house, the relay race and the regional express (server/verbund.ts, class Verbund, sim.verbund).
//  • Project `teehaus` (95 people, after the caravanserai): the caravans bring tea and spices. People drink a cup and talk; when the tea is used up there is nettle tea.
//  • Relay race (70 people, two neighbour towns): once a year in early summer four runners carry a baton once around the village, against the teams of the neighbours.
//    Whoever wins, the towns like each other better afterwards.
//  • Project `express` (170 people, after the station, no building): a red train to the neighbour towns, twice a day. People ride there and back, and guests come.
//  • Hardship, gate "stuck_train" (reife.ts): the express stands in a snowdrift or behind a fallen tree, and everybody spends the night in the train. The council may buy
//    a plough. God mode: `express_stuck` and `relay_day`. Laws `gewuerz` (spices keep food), `ortszeit` (noon comes later in the west: one clock for all stations).
import { DAYS_PER_YEAR, type CountryView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/verbund.ts";

export const VERBUND = { tea: { load: 90, look: 0.05, crowd: 8, price: 2 }, race: { people: 70, towns: 2, day: 100, start: 14, leg: 70 }, express: { riders: [2, 6] as const, away: 1, fare: 4, guests: [1, 4] as const, warm: 0.02 }, stuck: { chance: 0.016, winter: 2, pause: 55, price: 60, safe: 0.2 } };
type P = { x: number; y: number };
interface Race { day: number; run: string[]; pts: P[]; leg: number; since: number; done?: number }
export interface VerbundSave { v: 1; cups: number; drunk: number; race?: Race; races: number; wins: number; last: number; to?: string; rides: number; guests: number; stuck: number; late: number; lastStuck: number; plough?: boolean; open?: boolean }

export class Verbund {
  cups = 0; drunk = 0; race?: Race; races = 0; wins = 0; private last = -1; /** the town of today's express */ to?: string; rides = 0; guests = 0; stuck = 0; /** the express stands until this day */ private late = -1; private lastStuck = -999; plough = false; private opened = false;
  private r = new Rng(1); private registered = false; private had = new Set<string>(); private hadDay = -1;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 569 + 97 + Math.floor(this.s.T)); }
  save(): VerbundSave { return { v: 1, cups: this.cups, drunk: this.drunk, race: this.race, races: this.races, wins: this.wins, last: this.last, to: this.to, rides: this.rides, guests: this.guests, stuck: this.stuck, late: this.late, lastStuck: this.lastStuck, plough: this.plough, open: this.opened }; }
  load(d?: VerbundSave) { this.cups = d?.cups ?? 0; this.drunk = d?.drunk ?? 0; this.race = d?.race; this.races = d?.races ?? 0; this.wins = d?.wins ?? 0; this.last = d?.last ?? -1; this.to = d?.to; this.rides = d?.rides ?? 0; this.guests = d?.guests ?? 0; this.stuck = d?.stuck ?? 0; this.late = d?.late ?? -1; this.lastStuck = d?.lastStuck ?? -999; this.plough = d?.plough ?? false; this.opened = d?.open ?? false; this.had.clear(); this.reseed(); }
  mods(): Partial<Record<Lever, number>>[] { return [...(this.tea() && this.cups > 0 ? [{ verderb: 0.98, laune: 1.01 }] : []), ...(this.runs() ? [{ handel: 1.05, zuzug: 1.04 }] : [])]; }
  tea() { return this.s.buildings.find((b) => b.kind === "teehaus" && !b.construction); }
  private line() { return (this.s.entw.built["express"] ?? 0) > 0 && this.s.nachbarn.towns.length > 0 && !!this.s.eisenbahn.house(); }
  runs() { return this.line() && this.late < this.s.dayAbs() && !this.s.krank.quarantine; }
  /** rast.ts: a caravan has unpacked */
  unload(great: boolean) { if (!this.tea()) return; const n = VERBUND.tea.load * (great ? 2 : 1); this.cups = Math.min(300, this.cups + n); this.s.addChron("event", this.s.chronist.say("tee", T.tea), [], 1); }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(), doy = d % DAYS_PER_YEAR, y = Math.floor(d / DAYS_PER_YEAR), R = VERBUND.race, E = VERBUND.express, K = VERBUND.stuck;
    if (this.race && this.race.day < d) this.race = undefined; if (doy >= R.day && doy < R.day + 25 && this.last !== y && s.reife.people() >= R.people && s.nachbarn.towns.length >= R.towns && s.stormUntil <= s.T && !s.krank.quarantine) this.call();
    if (this.tea() && this.cups <= 0) s.story("tee_leer", 40, "misc", s.chronist.say("tee_leer", T.nettle), [], 0);
    if (!this.line()) { this.to = undefined; return; } if (!this.opened) { this.opened = true; s.addChron("festival", T.open(s.nachbarn.towns[0]!.name), [], 0); for (const a of s.living()) s.life.addJoy(a, 0.03); } if (this.late === d) s.addChron("event", s.chronist.say("express_frei", T.free), [], 1); if (!this.runs()) return;
    const L = s.nachbarn.towns, t = L[d % L.length]!; this.to = t.id; const n = Math.min(r.int(...E.riders), Math.floor(s.reife.people() / 30)); this.rides += n; this.guests += r.int(...E.guests); s.treasury += n * E.fare * 0.5; t.stance = clamp(t.stance + E.warm * 0.1, -1, 1); const A = r.shuffle(s.living().filter((a) => s.age(a) >= 14 && !s.entw.isVisitor(a) && a.coins >= E.fare)).slice(0, n); for (const a of A) { a.coins -= E.fare; s.life.addJoy(a, 0.04); a.needs.curiosity = clamp(a.needs.curiosity - 0.4); s.remember(a, T.memRide(t.name)); } if (A[0]) s.story("expressfahrt", 45, "misc", s.chronist.say("expressfahrt", T.ride.map((f) => f(A[0]!.info.name, t.name))), [A[0]!.info.id], 0);
    const lv = s.reife.level("stuck_train") * (this.plough ? K.safe : 1); if (lv > 0 && d - this.lastStuck > K.pause && r.chance(K.chance * lv * (s.season() === "winter" ? K.winter : 1))) this.jam();
  }
  private jam(): boolean {
    const s = this.s, d = s.dayAbs(); if (!this.line()) return false; this.late = d + 1; this.lastStuck = d; this.stuck++; const t = s.nachbarn.town(this.to) ?? s.nachbarn.towns[0]!; for (const a of this.r.shuffle(s.living()).slice(0, 8)) s.setEmotion(a, "fear", 0.3);
    s.addChron("event", s.chronist.say(s.season() === "winter" ? "express_schnee" : "express_baum", (s.season() === "winter" ? T.snow : T.tree).map((f) => f(t.name))), [], 4); if (!this.plough && !s.drama.hasMotion("express_pflug")) s.drama.motion({ kind: "ext", ext: "express_pflug", prio: 3 }); return true;
  }
  private register() { if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s, c = VERBUND.stuck.price; s.drama.extMotions.express_pflug = { text: () => T.motion(c), lean: (a) => a.info.conscience * 0.4 + (["merchant", "smith"].includes(a.info.job) ? 0.25 : 0) + (s.treasury > c * 2.5 ? 0.05 : -0.35) - 0.1, apply: (_q, pass) => { if (!pass || s.treasury < c) return T.motionNo; s.treasury -= c; this.plough = true; return T.motionYes; } }; }

  // ------------------------------------------------------------ the relay race
  /** four runners and five points of a round through the streets; the last one is the square */
  private call(): boolean {
    const s = this.s, r = this.r, m = s.map, W = m.width, c = s.tiles.plaza[0] ?? { x: 26, y: 22 }, F = r.shuffle(s.living().filter((a) => s.age(a) >= 15 && s.age(a) < 45 && !s.entw.isVisitor(a) && !s.krank.of(a) && !a.inside?.startsWith("@"))).sort((a, b) => s.age(a) - s.age(b)).slice(0, 14); if (F.length < 4) return false;
    const road: P[] = []; m.terrain.forEach((t, i) => { if (t === "road" && !s.blocked[i]) { const p = { x: i % W, y: Math.floor(i / W) }, q = Math.hypot(p.x - c.x, p.y - c.y); if (q > 6 && q < 17) road.push(p); } }); if (road.length < 8) return false; const a0 = r.range(0, 6.28), pts: P[] = []; for (let k = 0; k < 4; k++) { const a = a0 + k * 1.57, best = [...road].filter((p) => pts.every((q) => Math.hypot(p.x - q.x, p.y - q.y) > 5)).sort((p, q) => Math.hypot(p.x - c.x - Math.cos(a) * 11, p.y - c.y - Math.sin(a) * 11) - Math.hypot(q.x - c.x - Math.cos(a) * 11, q.y - c.y - Math.sin(a) * 11))[0]; if (!best) return false; pts.push(best); } pts.push({ x: c.x, y: c.y });
    this.last = Math.floor(s.dayAbs() / DAYS_PER_YEAR); this.races++; const run = r.shuffle(F).slice(0, 4).map((a) => a.info.id); this.race = { day: s.dayAbs(), run, pts, leg: -1, since: 0 }; s.addChron("event", s.chronist.say("staffel", T.relay.map((f) => f(run.map((id) => s.agents.get(id)!.info.name), s.nachbarn.towns.slice(0, 2).map((t) => t.name)))), run, 0); return true;
  }
  private send(a: Agent, p: P, walk: string, act: string) { this.s.assign(a, this.s.mkTask({ kind: "staffel", activity: "idle", duration: 400, intentWalk: walk, intentDo: act, dest: { x: p.x, y: p.y }, noTalk: true })); }
  tick() {
    const s = this.s, q = this.race, R = VERBUND.race; if (!q || q.done !== undefined || q.day !== s.dayAbs()) return; const h = s.hour(); if (h < R.start - 1.2) return; const A = q.run.map((id) => s.agents.get(id));
    if (q.leg < 0) { A.forEach((a, i) => { if (a?.alive && !a.inside?.startsWith("@") && a.task?.kind !== "staffel") this.send(a, q.pts[i]!, T.toPost, T.wait); }); if (h >= R.start) { q.leg = 0; q.since = s.T; const a = A[0]; if (a?.alive) this.send(a, q.pts[1]!, T.run, T.run); } return; }
    const a = A[q.leg], p = q.pts[q.leg + 1]!; if (a?.alive && Math.hypot(a.x - p.x - 0.5, a.y - p.y - 0.5) > 1.6 && s.T - q.since < R.leg) return; if (a?.task?.kind === "staffel") { if (a.task.until !== undefined) a.task.until = s.T; a.task.duration = 5; } q.leg++; q.since = s.T; if (q.leg < 4) { const b = A[q.leg]; if (b?.alive) this.send(b, q.pts[q.leg + 1]!, T.run, T.run); } else this.finish(A.filter((x): x is Agent => !!x?.alive));
  }
  private finish(A: Agent[]) {
    const s = this.s, r = this.r, q = this.race!, L = s.nachbarn.towns, us = A.reduce((n, a) => n + 1 - Math.abs(s.age(a) - 25) / 40 + r.range(-0.2, 0.2), 0) / Math.max(1, A.length), them = L.map((t) => ({ t, v: 0.72 + r.range(-0.22, 0.22) })), better = them.filter((t) => t.v > us).sort((a, b) => b.v - a.v); q.done = better.length + 1; for (const t of L) t.stance = clamp(t.stance + 0.06, -1, 1); for (const a of s.living()) s.life.addJoy(a, q.done === 1 ? 0.04 : 0.02);
    if (q.done === 1) { this.wins++; for (const a of A) s.drama.addRep(a, 0.05); s.addChron("festival", s.chronist.say("staffel_sieg", T.won.map((f) => f(A.at(-1)?.info.name ?? ""))), A.map((a) => a.info.id), 0); } else s.addChron("festival", s.chronist.say("staffel_platz", T.lost.map((f) => f(better[0]!.t.name, q.done!))), A.map((a) => a.info.id), 0);
  }

  /** sim.decide, before work: a cup of tea; watches the race */
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, h = s.hour(), d = s.dayAbs(), id = a.info.id, q = this.race; if (h < 8 || h > 21 || s.stormUntil > s.T || s.krank.of(a) || s.krank.quarantine || s.entw.isVisitor(a) || a.inside?.startsWith("@")) return false; if (this.hadDay !== d) { this.hadDay = d; this.had.clear(); }
    if (q && q.day === d && q.done === undefined && h > VERBUND.race.start - 1.2) { if (q.run.includes(id)) return a.task?.kind === "staffel"; if (s.age(a) > 4 && r.chance(0.12)) { const p = q.pts[r.int(1, 4)]!, L = s.neighbourTiles(p, 2); if (L.length) { const { outside } = s.taskHelpers(a); s.assign(a, outside(L, "idle", r.range(30, 60), T.watchWalk, r.pick(T.watchDo), { kind: "staffelschau", onDone: (x) => s.life.addJoy(x, 0.03) })); return true; } } }
    if (!r.chance(VERBUND.tea.look) || s.age(a) < 12 || this.had.has(id) || a.workId && s.workHours(a).inWork || h < 9 || a.coins < VERBUND.tea.price) return false; const b = this.tea(); if (!b || s.living().filter((x) => x.task?.kind === "teehaus").length >= VERBUND.tea.crowd) return false; this.had.add(id); const { inside } = s.taskHelpers(a);
    s.assign(a, inside(b, "drinking", r.range(35, 80), T.teaWalk, r.pick(this.cups > 0 ? T.teaDo : T.nettleDo), { kind: "teehaus", onDone: (x) => { const real = this.cups > 0; if (real) this.cups--; this.drunk++; x.coins -= VERBUND.tea.price; s.treasury += 0.5; s.life.addJoy(x, real ? 0.04 : 0.015); x.needs.social = clamp(x.needs.social - 0.3); if (r.chance(0.02)) s.story("teehaus", 40, "misc", s.chronist.say("teehaus", T.leaves.map((f) => f(x.info.name))), [x.info.id], 0); } })); return true;
  }
  god(ev: "express_stuck" | "relay_day") { const s = this.s; if (ev === "express_stuck") { if (!this.jam()) s.addChron("event", T.farStuck, [], 0); return; } if (s.nachbarn.towns.length && s.hour() < 13 && !this.race && this.call()) return; for (const a of s.living()) s.life.addJoy(a, 0.02); s.addChron("festival", T.farRelay, [], 0); }
  view(): CountryView | undefined {
    const s = this.s, d = s.dayAbs(), q = this.race?.day === d ? this.race : undefined, tea = this.tea(), line = this.line(); if (!tea && !q && !this.races && !line) return undefined;
    return { ...(tea ? { cups: this.cups, drunk: this.drunk } : {}), ...(q ? { race: { run: q.run, pts: q.pts.map((p) => [p.x, p.y] as [number, number]), leg: q.leg, ...(q.done !== undefined ? { place: q.done } : {}) } } : {}), ...(this.races ? { races: this.races, wins: this.wins } : {}), ...(line ? { express: s.nachbarn.town(this.to)?.name ?? "", rides: this.rides, guests: this.guests, ...(this.late >= d && !this.runs() ? { stuck: true as const } : {}), ...(this.plough ? { plough: true as const } : {}) } : {}) };
  }
}
