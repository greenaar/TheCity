// [Coach] The coach line (server/kutsche.ts, class Kutsche, sim.kutsche).
//  • Project `kutschstation` (85 people, spoked wheels, a known neighbour town): every few days a coach leaves for a neighbour town and comes back. Villagers
//    travel along (they are really gone: inside "@away"), see something new and come home with a thought or with a present.
//  • On the way back the coach brings travellers who spend money, and relatives on a visit.
//  • Hardship, gate "coach" (reife.ts): highwaymen, a broken axle. The council may pay a guard who rides along. God mode: `highwaymen` and
//    `noble_guest`.
import type { CoachView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { AWAY } from "./pferde.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/kutsche.ts";

export const KUTSCHE = { rest: [4, 7] as const, seats: 4, fare: 5, guests: [1, 5] as const, spend: 3, kin: 0.16, idea: 0.16, rob: 0.07, axle: 0.09, late: 4, guard: 45, guarded: 0.25, pause: 30 };
interface Trip { town: string; name: string; from: number; back: number; ids: string[]; late?: boolean }
export interface KutscheSave { v: 1; trip?: Trip; next: number; trips: number; guests: number; kin: number; robbed: number; broken: number; guard?: boolean; last: number; driver?: string; free: number }

export class Kutsche {
  trip?: Trip; trips = 0; guests = 0; /** visits of relatives */ kin = 0; robbed = 0; broken = 0; guard = false; driver?: string; /** a distinguished guest paid: no fare until this day */ free = 0; private next = 0; private last = -999; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 487 + 47 + Math.floor(this.s.T)); }
  save(): KutscheSave { return { v: 1, trip: this.trip, next: this.next, trips: this.trips, guests: this.guests, kin: this.kin, robbed: this.robbed, broken: this.broken, guard: this.guard, last: this.last, driver: this.driver, free: this.free }; }
  load(d?: KutscheSave) { this.trip = d?.trip; this.next = d?.next ?? 0; this.trips = d?.trips ?? 0; this.guests = d?.guests ?? 0; this.kin = d?.kin ?? 0; this.robbed = d?.robbed ?? 0; this.broken = d?.broken ?? 0; this.guard = d?.guard ?? false; this.last = d?.last ?? -999; this.driver = d?.driver; this.free = d?.free ?? 0; this.reseed(); }
  house() { return this.s.buildings.find((b) => b.kind === "kutschstation" && b.construction === undefined); }
  private ag(id?: string): Agent | undefined { const a = id ? this.s.agents.get(id) : undefined; return a?.alive ? a : undefined; }
  aboard(id: string) { return !!this.trip?.ids.includes(id); }
  mods(): Partial<Record<Lever, number>>[] { return this.house() ? [{ handel: 1.03, karawane: 1.05, zuzug: 1.05, laune: 0.002 }] : []; }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(); if (this.trip) { const o = this.trip; if (d >= o.back) this.arrive(o); return; }
    if (!this.house()) return; if (!this.driver) { this.driver = r.pick(T.drivers); this.next = d + 2; s.addChron("event", T.first(this.driver), [], 0); }
    if (d < this.next || s.krank.quarantine || s.krieg.on() || !s.nachbarn.towns.length || s.jahr.frost) return; const t = r.pick(s.nachbarn.towns), cost = this.free > d ? 0 : KUTSCHE.fare;
    const L = s.living().filter((a) => s.age(a) >= 16 && s.age(a) < 72 && a.coins >= cost + 8 && !s.entw.isVisitor(a) && !a.inside?.startsWith("@") && !s.jugend.isAway(a) && !s.krank.of(a) && !s.heiler.hurts[a.info.id] && !["priest", "monk", "innkeeper", "healer", "baker"].includes(a.info.job) && !s.living().some((k) => s.age(k) < 4 && k.info.parents.includes(a.info.id))), n = Math.min(KUTSCHE.seats, Math.floor(s.reife.people() / 30), r.int(1, KUTSCHE.seats)), P: Agent[] = [];
    while (P.length < n && L.length) { const a = r.weighted(L, (x) => 0.05 + x.info.temperament.curiosity ** 2 + (x.info.job === "merchant" ? 0.4 : 0)); L.splice(L.indexOf(a), 1); P.push(a); } for (const a of P) { a.coins -= cost; s.treasury += cost; if (a.task && a.task.kind !== "sleep") a.task = undefined; }
    this.trip = { town: t.id, name: t.name, from: d, back: d + Math.max(2, Math.round(t.days * 1.4)) + r.int(2, 4), ids: P.map((a) => a.info.id) }; if (P.length) s.story("kutsche_ab", 25, "event", r.pick(T.leave)(P.map((a) => s.first(a)).join(", "), t.name, P.length), this.trip.ids.slice(0, 4), 0);
  }
  /** sim.decide, first of all: whoever sits in the coach is away */
  preDecide(a: Agent): boolean {
    const o = this.trip; if (!o?.ids.includes(a.info.id)) return false; const b = this.house(), h = this.s.hour(); if (a.inside !== AWAY && (h < 6 || h >= 20)) return false;
    this.s.assign(a, { kind: "kutsche", activity: a.inside === AWAY ? "exploring" : "walking", duration: 240, intentWalk: T.boardWalk, intentDo: T.onRoad(o.name), dest: b?.door ?? this.s.tiles.eastEdge, enter: AWAY, noTalk: true }); return true;
  }
  private arrive(o: Trip) {
    const s = this.s, r = this.r, d = s.dayAbs(), t = s.nachbarn.towns.find((x) => x.id === o.town), P = o.ids.map((id) => this.ag(id)).filter((a): a is Agent => !!a), lv = s.reife.level("coach"), g = this.guard ? KUTSCHE.guarded : 1;
    if (lv > 0 && !o.late && d - this.last > KUTSCHE.pause && r.chance(KUTSCHE.axle * lv)) { this.axle(o, P); return; } this.trip = undefined; this.next = d + r.int(...KUTSCHE.rest); this.trips++; const p = this.house()?.door ?? s.tiles.eastEdge, rob = lv > 0 && d - this.last > KUTSCHE.pause && r.chance(KUTSCHE.rob * lv * g);
    for (const a of P) { const was = a.inside === AWAY; if (was) { a.inside = undefined; a.x = p.x + 0.5; a.y = p.y + 0.5; } a.task = undefined; a.needs.hunger = Math.min(a.needs.hunger, 0.5); a.needs.energy = Math.max(a.needs.energy, 0.55); if (!was) continue; a.needs.curiosity = Math.max(0, a.needs.curiosity - 0.6); s.life.addJoy(a, 0.07); s.setEmotion(a, "joy", 0.7); s.remember(a, T.mem(o.name)); a.beliefs["Fremde"] = clamp((a.beliefs["Fremde"] ?? 0) + 0.12, -1, 1); if (r.chance(KUTSCHE.idea)) { s.entw.inspire(); s.story("kutsche_idee", 40, "misc", r.pick(T.idea)(a.info.name, o.name), [a.info.id], 0); } }
    if (rob) this.rob(P, o.name); if (t) t.stance = clamp(t.stance + 0.012, -1, 1); if (s.krank.quarantine) return;
    const n = r.int(...KUTSCHE.guests), pay = n * KUTSCHE.spend * r.range(0.7, 1.4); this.guests += n; s.treasury += Math.round(pay * 0.5); const inn = s.living().find((a) => a.info.job === "innkeeper"); if (inn) inn.coins += pay * 0.5; if (r.chance(KUTSCHE.kin)) this.relative(o.name); else s.story("kutsche_an", 25, "misc", r.pick(T.arrive)(n, o.name), [], 0);
  }
  private relative(town: string) { const s = this.s, r = this.r, L = s.living().filter((a) => s.age(a) >= 20 && !s.entw.isVisitor(a) && !a.inside?.startsWith("@")); if (!L.length) return; const a = r.pick(L), H = L.filter((x) => x.info.homeId === a.info.homeId); this.kin++; for (const x of H) { s.life.addJoy(x, 0.05); x.needs.social = Math.max(0, x.needs.social - 0.5); } s.addChron("event", r.pick(T.kin)(a.info.name, town), [a.info.id], 0); }
  // ------------------------------------------------------------ hardship
  private rob(P: Agent[], town: string) { const s = this.s; this.last = s.dayAbs(); this.robbed++; let n = 0; for (const a of P) { const q = Math.round(a.coins * 0.4); a.coins -= q; n += q; s.setEmotion(a, "fear", 0.9); s.life.addJoy(a, -0.08); } s.addChron("conflict", this.r.pick(T.rob)(this.driver ?? T.theDriver, town, n), P.map((a) => a.info.id).slice(0, 4), 0); this.ask(); }
  private axle(o: Trip, P: Agent[]) { const s = this.s; this.last = s.dayAbs(); this.broken++; o.back += KUTSCHE.late; o.late = true; s.treasury = Math.max(0, s.treasury - 12); for (const a of s.living()) if (P.some((p) => p.info.homeId === a.info.homeId && p !== a)) s.setEmotion(a, "fear", 0.5); s.addChron("event", this.r.pick(T.axle)(this.driver ?? T.theDriver, o.name, KUTSCHE.late), P.map((a) => a.info.id).slice(0, 4), 0); }
  private ask() { const s = this.s; if (!this.guard && !s.drama.hasMotion("kutsche_wache")) s.drama.motion({ kind: "ext", ext: "kutsche_wache", prio: 4 }); }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.kutsche_wache = { text: () => T.motion(KUTSCHE.guard), lean: (a) => a.info.temperament.anxiety * 0.5 + (a.info.job === "merchant" ? 0.4 : 0) + (s.treasury > 250 ? 0.1 : -0.3) - 0.1, apply: (_q, pass) => { if (!pass || s.treasury < KUTSCHE.guard) return T.motionNo; s.treasury -= KUTSCHE.guard; this.guard = true; return T.motionYes; } };
  }
  /** sim.decide: children and old people watch the horses */
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, b = this.house(), h = s.hour(), g = s.age(a); if (!b || this.trip || h < 8 || h >= 19 || g < 6 || s.entw.isVisitor(a) || s.stormUntil > s.T || !r.chance(g < 14 ? 0.03 : g > 60 ? 0.02 : 0.004)) return false;
    s.assign(a, s.taskHelpers(a).outside(s.neighbourTiles(b.door, 2), "idle", r.range(20, 45), T.walk, r.pick(T.do), { kind: "kutschhof", onDone: (x) => { s.life.addJoy(x, 0.006); x.needs.curiosity = Math.max(0, x.needs.curiosity - 0.15); } })); return true;
  }
  god(ev: "highwaymen" | "noble_guest") {
    const s = this.s, r = this.r; if (ev === "highwaymen") { const P = (this.trip?.ids ?? []).map((id) => this.ag(id)).filter((a): a is Agent => !!a); if (this.house()) { if (!this.trip) s.treasury = Math.max(0, s.treasury - 25); this.rob(P, this.trip?.name ?? T.afar); } else { s.treasury = Math.max(0, s.treasury - 15); s.addChron("event", T.cart, [], 0); } return; }
    s.treasury += 70; this.free = s.dayAbs() + 60; const L = s.living().filter((a) => s.age(a) >= 6 && !s.entw.isVisitor(a)); for (const a of L) s.life.addJoy(a, 0.025); const a = L.length ? r.pick(L) : undefined; if (a) { a.coins += 12; s.setEmotion(a, "joy", 0.9); s.drama.addRep(a, 0.06); } s.addChron("festival", (this.house() ? T.noble : T.nobleWalk)(a?.info.name ?? "?"), a ? [a.info.id] : [], 0);
  }
  notes(a: Agent): string[] { return this.aboard(a.info.id) ? [T.note(this.trip!.name, Math.max(0, this.trip!.back - this.s.dayAbs()))] : []; }
  view(): CoachView | undefined { const o = this.trip, d = this.s.dayAbs(); if (!this.house()) return undefined; return { driver: this.driver ?? "", trips: this.trips, guests: this.guests, kin: this.kin, ...(o ? { town: o.name, days: Math.max(0, o.back - d), aboard: o.ids.map((id) => this.ag(id)).filter((a): a is Agent => !!a).map((a) => a.info.name), ...(o.late ? { late: true as const } : {}) } : { next: Math.max(0, this.next - d) }), ...(this.robbed ? { robbed: this.robbed } : {}), ...(this.broken ? { broken: this.broken } : {}), ...(this.guard ? { guard: true as const } : {}), ...(this.free > d ? { free: this.free - d } : {}) }; }
}
