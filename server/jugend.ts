// [Youth] Childhood and growing up (server/jugend.ts, class Jugend, sim.jugend).
//  • Friends and rivals: children who play together become best friends, two stubborn ones become rivals. Both last into old age.
//  • Dares in the afternoon, small chores at home and in the parents' workshop.
//  • A trade of their own: from ten on a child dreams of one. Parents may want something else; one of the two gives in (life.ts asks `weigh`).
//  • Coming-of-age feast on a Sunday for everybody who has turned fifteen.
//  • Wandering years: a curious young person leaves for some weeks and comes home changed.
//  • Hardship, gate "youth" (reife.ts): dares that end badly, children who run away, wanderers who never come back.
import type { Job, YouthView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import { AWAY } from "./pferde.ts";
import { Rng, clamp } from "./rng.ts";
import { jobLabel } from "./speech.ts";
import { T } from "./text/jugend.ts";
import { T as SIM } from "./text/sim.ts";

export const YOUTH = { friend: 0.32, rival: -0.12, dream: 10, adult: 15, day: 120, people: 60, per: 60, away: [40, 110] as const, gap: 35, dare: [6, 12] as const, run: 0.006, lost: 0.15, hurt: 0.3 };
const NEEDED: Job[] = ["priest", "miller", "baker", "smith", "innkeeper", "teacher", "healer", "shepherd", "child", "elder", "monk"];
const TRADES: Job[] = ["farmer", "woodcutter", "miller", "baker", "smith", "innkeeper", "merchant", "teacher", "scholar", "healer", "hunter", "weaver", "watchman", "forester", "shepherd", "explorer", "carpenter"];
export const DARES = ["tower", "stream", "graves", "forest"] as const; type Dare = (typeof DARES)[number];
interface Bond { k: "friend" | "rival"; since: number }
interface Away { kind: "wander" | "run" | "war"; back: number; side: "east" | "west"; since: number; out?: boolean }
interface Dream { job: Job; /** what a parent wants instead, and who gave in */ want?: Job; by?: string; yields?: boolean }
export interface JugendSave { v: 1; bonds: Record<string, Bond>; dreams: Record<string, Dream>; away: Record<string, Away>; young: string[]; waiting: number; next: number; nextDare: number; dare?: { ids: [string, string]; kind: Dare; day: number }; chores: number; back: number }

export class Jugend {
  bonds: Record<string, Bond> = {}; dreams: Record<string, Dream> = {}; away: Record<string, Away> = {};
  /** turned fifteen, waiting for the feast */ young: string[] = []; private waiting = 0;
  private next = 0; private nextDare = 0; dare?: JugendSave["dare"]; private chores = 0; private back = 0; private did = new Set<string>(); private r = new Rng(1);
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 251 + 19 + Math.floor(this.s.T)); }
  save(): JugendSave { return { v: 1, bonds: this.bonds, dreams: this.dreams, away: this.away, young: this.young, waiting: this.waiting, next: this.next, nextDare: this.nextDare, dare: this.dare, chores: this.chores, back: this.back }; }
  load(d?: JugendSave) { this.bonds = d?.bonds ?? {}; this.dreams = d?.dreams ?? {}; this.away = d?.away ?? {}; this.young = d?.young ?? []; this.waiting = d?.waiting ?? 0; this.next = d?.next ?? 0; this.nextDare = d?.nextDare ?? 0; this.dare = d?.dare; this.chores = d?.chores ?? 0; this.back = d?.back ?? 0; this.reseed(); }
  private ag(id?: string): Agent | undefined { const a = id ? this.s.agents.get(id) : undefined; return a?.alive ? a : undefined; }
  private kids() { const s = this.s; return s.living().filter((a) => s.age(a) >= 5 && s.age(a) < YOUTH.adult && !s.entw.isVisitor(a) && !this.away[a.info.id]); }
  private parents(a: Agent) { return a.info.parents.map((id) => this.ag(id)).filter((p): p is Agent => !!p); }
  private key(a: Agent, b: Agent) { return this.s.pair(a, b); }
  bond(a: Agent, b: Agent): Bond | undefined { return this.bonds[this.key(a, b)]; }
  private bondsOf(a: Agent, k: Bond["k"]): Agent[] { return Object.entries(this.bonds).filter(([p, b]) => b.k === k && p.split("+").includes(a.info.id)).map(([p]) => this.ag(p.split("+").find((x) => x !== a.info.id))).filter((x): x is Agent => !!x); }
  private bump(a: Agent, b: Agent, d: number) { this.s.setRel(a, b, (a.rel[b.info.id] ?? 0) + d); this.s.setRel(b, a, (b.rel[a.info.id] ?? 0) + d); }

  daily() {
    const s = this.s, d = s.dayAbs(); this.did.clear();
    for (const k of Object.keys(this.bonds)) if (k.split("+").some((id) => !this.ag(id))) delete this.bonds[k];
    for (const id of Object.keys(this.dreams)) { const a = this.ag(id); if (!a || (s.age(a) >= 18 && a.info.job !== "child")) delete this.dreams[id]; }
    this.settleDare(d); const K = this.kids(); this.playmates(K, d); this.dreaming(K); this.planDare(K, d); this.travel(d); this.feast(d);
    const lv = s.reife.level("youth"); if (lv > 0 && !s.krank.quarantine && this.r.chance(YOUTH.run * lv)) this.runAway();
  }

  // ------------------------------------------------------------ friends and rivals
  private playmates(K: Agent[], d: number) {
    const s = this.s, r = this.r;
    for (const a of K) {
      const L = K.filter((b) => b !== a && Math.abs(s.age(a) - s.age(b)) <= 3 && b.info.homeId !== a.info.homeId); if (!L.length) continue;
      const b = r.weighted(L, (x) => Math.max(0.05, 0.4 + (a.rel[x.info.id] ?? 0) * 1.6)), t = a.info.temperament, u = b.info.temperament;
      const clash = t.stubbornness + u.stubbornness > 1.15; this.bump(a, b, clash ? r.range(-0.05, 0.02) : r.range(-0.006, 0.03));
      const m = ((a.rel[b.info.id] ?? 0) + (b.rel[a.info.id] ?? 0)) / 2; if (this.bond(a, b)) { const k = this.key(a, b), o = this.bonds[k]!; if (o.k === "friend" ? m < -0.05 : m > 0.25) { if (o.k === "rival") { this.bonds[k] = { k: "friend", since: d }; s.story("jugend_versoehnt", 20, "misc", T.madeUp(a.info.name, b.info.name), [a.info.id, b.info.id]); } else delete this.bonds[k]; } continue; }
      if (m >= YOUTH.friend && this.bondsOf(a, "friend").length < 2 && this.bondsOf(b, "friend").length < 2 && r.chance(0.12)) { this.bonds[this.key(a, b)] = { k: "friend", since: d }; for (const [x, y] of [[a, b], [b, a]] as const) { s.remember(x, T.friendMem(y.info.name)); s.life.addJoy(x, 0.04); } s.story("jugend_freund", 8, "misc", T.friends(a.info.name, b.info.name, r.int(0, 2)), [a.info.id, b.info.id]); }
      else if (m <= YOUTH.rival && s.age(a) >= 7 && !this.bondsOf(a, "rival").length && !this.bondsOf(b, "rival").length && r.chance(0.12)) { this.bonds[this.key(a, b)] = { k: "rival", since: d }; for (const [x, y] of [[a, b], [b, a]] as const) s.remember(x, T.rivalMem(y.info.name)); s.story("jugend_rivale", 15, "conflict", T.rivals(a.info.name, b.info.name), [a.info.id, b.info.id]); }
    }
  }

  // ------------------------------------------------------------ dares
  private planDare(K: Agent[], d: number) {
    const s = this.s, r = this.r; if (d < this.nextDare || s.season() === "winter" || s.krank.quarantine) return; this.nextDare = d + r.int(...YOUTH.dare);
    const P = Object.keys(this.bonds).map((k) => k.split("+").map((id) => K.find((a) => a.info.id === id))).filter((p): p is Agent[] => p.every((a) => !!a && s.age(a) >= 8 && !s.krank.of(a))); if (!P.length) return;
    const [a, b] = r.pick(P) as [Agent, Agent], [x, y] = a.info.temperament.anxiety <= b.info.temperament.anxiety ? [a, b] : [b, a]; this.dare = { ids: [x.info.id, y.info.id], kind: r.pick([...DARES].filter((k) => this.place(k).length)), day: d };
  }
  private place(k: Dare) { const s = this.s, c = s.buildings.find((b) => b.kind === "church"); return k === "tower" ? (c ? s.neighbourTiles(c.door, 2) : []) : k === "stream" ? s.tiles.river : k === "graves" ? s.tiles.graveyard : s.tiles.forest.filter((p) => Math.hypot(p.x - 26, p.y - 22) < 26); }
  private settleDare(d: number) {
    const o = this.dare; if (!o || o.day >= d) return; this.dare = undefined; const s = this.s, r = this.r, a = this.ag(o.ids[0]), b = this.ag(o.ids[1]); if (!a || !b) return; const ids = [...o.ids], n = [a.info.name, b.info.name] as const, lv = s.reife.level("youth");
    if (lv > 0 && r.chance(YOUTH.hurt * lv)) { s.drama.injured[a.info.id] = s.T + r.int(4, 9) * 1440; s.setEmotion(a, "fear", 0.6); s.life.addJoy(a, -0.05); for (const p of this.parents(a)) s.setEmotion(p, "fear", 0.7); s.remember(a, T.hurtMem); s.addChron("event", T.hurt(...n, o.kind), ids, 0); return; }
    const won = r.chance(0.75 - a.info.temperament.anxiety * 0.5); this.bump(a, b, 0.05); s.life.addJoy(won ? a : b, 0.04); a.info.temperament.anxiety = clamp(a.info.temperament.anxiety + (won ? -0.02 : 0.01), 0.02, 0.98); s.remember(a, won ? T.wonMem(o.kind) : T.lostMem(o.kind));
    s.story(`mutprobe:${o.kind}`, 40, "misc", won ? T.won(...n, o.kind) : T.lost(...n, o.kind), ids);
  }
  /** today is the day: two children slip away in the afternoon */
  private dareNow(a: Agent): boolean {
    const s = this.s, h = s.hour(), id = a.info.id, o = this.dare;
    if (o?.day === s.dayAbs() && o.ids.includes(id) && h >= 13.2 && h < 18.5) { const L = this.place(o.kind); if (L.length && !this.did.has(id)) { this.did.add(id); s.assign(a, { kind: "mutprobe", activity: "exploring", duration: this.r.range(40, 70), intentWalk: T.dareWalk[o.kind], intentDo: o.ids[0] === id ? T.dareDo[o.kind] : T.dareWatch, dest: L[Math.floor((o.day * 7919) % L.length)]! }); return true; } }
    return false;
  }
  /** afternoons of children (sim.decide, before play) */
  freeTime(a: Agent): boolean {
    const s = this.s, h = s.hour(), id = a.info.id, age = s.age(a);
    if (age < 7 || h < 13.5 || h > 18 || this.did.has(id) || !this.r.chance(0.22)) return false; this.did.add(id);
    const p = this.parents(a).find((x) => x.workId && x.info.job !== "farmer"), w = p && s.bById.get(p.workId!), home = s.bById.get(a.info.homeId); if (!home) return false;
    if (p && w && this.r.chance(this.dreams[id]?.job === p.info.job ? 0.8 : 0.35)) { s.assign(a, { kind: "helfen", activity: "working", duration: this.r.range(40, 80), intentWalk: T.helpWalk, intentDo: T.helpDo(jobLabel(p.info.job, p.info.sex)), dest: w.door, enter: w.id, onDone: (x) => { this.chores++; this.bump(x, p, 0.01); } }); return true; }
    const k = this.r.pick(T.chores); s.assign(a, { kind: "helfen", activity: "working", duration: this.r.range(25, 55), intentWalk: T.choreWalk, intentDo: k, dest: this.r.pick(s.neighbourTiles(home.door, 3)) ?? home.door, onDone: () => { this.chores++; s.economy.add("holz", 0.1, "kinder"); } }); return true;
  }

  // ------------------------------------------------------------ a trade of one's own
  private dreaming(K: Agent[]) {
    const s = this.s, r = this.r;
    for (const a of K) {
      if (a.info.job !== "child" || s.age(a) < YOUTH.dream || this.dreams[a.info.id] || !r.chance(0.05)) continue;
      const tal = (j: Job) => (s.life as unknown as { talent(a: Agent, j: Job): number }).talent(a, j), L = TRADES.filter((j) => s.living().some((x) => x.info.job === j)); if (!L.length) continue;
      const P = this.parents(a), job = L.map((j) => ({ j, v: tal(j) + (P.some((p) => p.info.job === j) ? 0.2 : 0) + r.range(0, 0.45) })).sort((p, q) => q.v - p.v)[0]!.j, o: Dream = (this.dreams[a.info.id] = { job }); s.remember(a, T.dreamMem(jobLabel(job, a.info.sex)));
      const p = P.filter((x) => x.info.job !== job && !["elder", "child"].includes(x.info.job) && x.info.temperament.stubbornness > 0.55)[0];
      if (!p) { s.story("jugend_traum", 12, "misc", T.dream(a.info.name, jobLabel(job, a.info.sex)), [a.info.id]); continue; }
      o.want = p.info.job; o.by = p.info.id; o.yields = a.info.temperament.stubbornness + r.range(-0.2, 0.25) < p.info.temperament.stubbornness; this.bump(a, p, -0.06); s.setEmotion(a, "anger", 0.4);
      s.story("jugend_streit", 25, "conflict", T.clash(a.info.name, p.info.name, jobLabel(job, a.info.sex), jobLabel(p.info.job, a.info.sex), o.yields), [a.info.id, p.info.id]);
    }
  }
  /** what the dream and the parents add to a trade when the apprenticeship is chosen (life.ts) */
  weigh(a: Agent, j: Job): number { const o = this.dreams[a.info.id]; return !o ? 0 : j === (o.yields ? o.want : o.job) ? 0.6 : 0; }
  onTrade(a: Agent, job: Job) {
    const o = this.dreams[a.info.id], s = this.s; if (!o) return; const p = this.ag(o.by), l = jobLabel(o.job, a.info.sex);
    if (job === o.job) { s.life.addJoy(a, 0.12); s.remember(a, T.gotMem(l)); if (p) { this.bump(a, p, 0.05); s.remember(p, T.parentMem(a.info.name)); } } else { s.life.addJoy(a, -0.05); s.remember(a, T.gaveUpMem(l)); if (p && o.yields) this.s.setRel(a, p, (a.rel[p.info.id] ?? 0) - 0.12); }
    delete this.dreams[a.info.id];
  }
  /** the village allows it after all (petitions) */
  allow(a: Agent) { const o = this.dreams[a.info.id]; if (o) o.yields = false; }

  // ------------------------------------------------------------ the feast
  private feast(d: number) {
    const s = this.s; for (const a of s.living()) { const y = s.age(a); if (y >= YOUTH.adult && y - 1 / 360 < YOUTH.adult && !s.entw.isVisitor(a) && !this.young.includes(a.info.id)) { if (!this.young.length) this.waiting = d; this.young.push(a.info.id); } }
    this.young = this.young.filter((id) => this.ag(id)); const L = this.young.map((id) => this.ag(id)!).filter((a) => !this.away[a.info.id]);
    if (!L.length || !s.isSunday() || s.season() === "winter" || s.krank.quarantine || s.land.ration || (L.length < 3 && d - this.waiting < 60) || s.festivalUntil > s.T) return;
    this.young = []; s.festivalUntil = Math.max(s.festivalUntil, s.T + 18 * 60);
    for (const a of L) { for (const p of this.parents(a)) { const g = Math.min(p.coins * 0.05, 15); p.coins -= g; a.coins += g; s.setEmotion(p, "joy", 0.6); } s.life.addJoy(a, 0.12); s.setEmotion(a, "joy", 0.8); s.remember(a, T.feastMem); for (const b of L) if (b !== a) s.setRel(a, b, (a.rel[b.info.id] ?? 0) + 0.06); }
    s.addChron("festival", T.feast(L.map((a) => a.info.name)), L.map((a) => a.info.id), 0);
  }

  // ------------------------------------------------------------ wandering years and running away
  isAway(a: Agent) { return !!this.away[a.info.id] || this.s.hafen.aboard(a.info.id) /* [Harbour] */ || this.s.kutsche.aboard(a.info.id) /* [Coach] */ || this.s.gaslicht.aboard(a.info.id) && a.inside?.startsWith("@") === true; /* [Gas light] */ }
  private travel(d: number) {
    const s = this.s, r = this.r; for (const [id, o] of Object.entries(this.away)) { const a = this.ag(id); if (!a) { delete this.away[id]; continue; } if (d >= o.back) this.home(a, o); }
    if (d < this.next || d < YOUTH.day || s.reife.people() < YOUTH.people || s.season() === "winter" || s.krank.quarantine || s.land.ration || Object.keys(this.away).length >= Math.floor(s.reife.people() / YOUTH.per)) return;
    const L = s.living().filter((a) => s.age(a) >= 17 && s.age(a) < 25 && !NEEDED.includes(a.info.job) && !this.ag(a.spouse) && !s.naehe.partnerOf(a) && a.info.temperament.curiosity > 0.5 && !s.krank.of(a) && a.mournUntil < s.T && !a.inside?.startsWith("@") && !s.entw.isVisitor(a) && !special(s, a) && !a.life?.apprentice); if (!L.length) return;
    this.next = d + YOUTH.gap + r.int(0, 20); const a = r.weighted(L, (x) => x.info.temperament.curiosity ** 2); this.leave(a, "wander", d + r.int(...YOUTH.away)); s.remember(a, T.leaveMem); for (const p of this.parents(a)) s.setEmotion(p, "sadness", 0.5); s.addChron("event", T.leave(a.info.name), [a.info.id], 0);
  }
  private leave(a: Agent, kind: Away["kind"], back: number) { this.away[a.info.id] = { kind, back, side: this.r.chance(0.5) ? "east" : "west", since: this.s.dayAbs() }; if (a.task && a.task.kind !== "sleep") a.task = undefined; }
  /** free to leave for a while (krieg.ts) */
  mayGo(a: Agent) { const s = this.s; return !this.isAway(a) && !s.schacht.held(a.info.id) && !NEEDED.includes(a.info.job) && !s.krank.of(a) && !a.inside?.startsWith("@") && !s.entw.isVisitor(a) && !special(s, a); }
  /** [War] follows the drum */
  toWar(a: Agent) { this.leave(a, "war", this.s.dayAbs() + this.r.int(60, 110)); }
  private runAway() {
    const s = this.s, K = this.kids().filter((a) => s.age(a) >= 9 && a.info.job === "child" && !s.krank.of(a) && this.parents(a).length && !a.inside?.startsWith("@") && s.drama.missing?.child !== a.info.id); if (!K.length || Object.values(this.away).some((o) => o.kind === "run")) return false;
    const a = this.r.weighted(K, (x) => 0.1 + Math.max(0, 0.4 - x.mood) + (this.dreams[x.info.id]?.yields ? 1 : 0) + x.info.temperament.stubbornness * 0.3), P = this.parents(a); this.leave(a, "run", s.dayAbs() + this.r.int(1, 3)); for (const p of P) s.setEmotion(p, "fear", 0.9);
    s.addChron("event", T.ran(a.info.name, P[0]!.info.name), [a.info.id, ...P.map((p) => p.info.id)], 0); return true;
  }
  /** sim.decide, before anything else */
  preDecide(a: Agent): boolean {
    const o = this.away[a.info.id]; if (!o) return this.dare ? this.dareNow(a) : false; const h = this.s.hour(); if (a.inside !== AWAY && o.kind !== "run" && (h < 6 || h >= 19)) return false; if (a.inside === AWAY) o.out = true;
    this.s.assign(a, { kind: "wandern", activity: a.inside === AWAY ? "exploring" : "walking", duration: 240, intentWalk: o.kind === "run" ? T.runWalk : T.wanderWalk, intentDo: o.kind === "run" ? T.runDo : T.wanderDo, dest: o.side === "east" ? this.s.tiles.eastEdge : this.s.tiles.westEdge, enter: AWAY, noTalk: true }); return true;
  }
  private home(a: Agent, o: Away) {
    const s = this.s, r = this.r, P = this.parents(a); delete this.away[a.info.id]; const was = a.inside === AWAY, lv = s.reife.level("youth");
    if (o.kind === "wander" && was && lv > 0 && r.chance(YOUTH.lost * lv)) { s.drama.depart(a, SIM.cause.movedAway, T.stays(a.info.name)); return; }
    a.task = undefined; if (was) { const e = o.side === "east" ? s.tiles.eastEdge : s.tiles.westEdge; a.inside = undefined; a.x = e.x + 0.5; a.y = e.y + 0.5; } a.needs.hunger = Math.min(a.needs.hunger, 0.5); a.needs.energy = Math.max(a.needs.energy, 0.6);
    if (o.kind === "run") { for (const p of P) { this.bump(a, p, 0.1); s.setEmotion(p, "joy", 0.8); } this.allow(a); s.remember(a, T.ranMem); s.addChron("event", T.ranHome(a.info.name), [a.info.id, ...P.map((p) => p.info.id)], 0); return; }
    if (o.kind === "war") { if (!was) return; if (r.chance(0.12 * s.reife.level("war"))) { s.drama.depart(a, SIM.cause.movedAway, T.stays(a.info.name)); return; } a.info.temperament.anxiety = clamp(a.info.temperament.anxiety + r.range(-0.1, 0.15), 0.02, 0.98); a.coins += r.int(10, 40); s.setEmotion(a, "calm", 0.5); for (const p of P) s.setEmotion(p, "joy", 0.9); s.remember(a, T.warMem); s.addChron("arrival", T.warHome(a.info.name), [a.info.id], 0); return; }
    if (!was) return; this.back++; const l = s.life.ensure(a); l.skill = clamp(l.skill + 0.12); for (const b of ["Neues", "Fremde"]) { a.beliefs[b] = clamp((a.beliefs[b] ?? 0) + 0.25, -1, 1); a.core[b] = clamp((a.core[b] ?? 0) + 0.2, -1, 1); } a.info.temperament.anxiety = clamp(a.info.temperament.anxiety - 0.06, 0.02, 0.98);
    const k = r.weighted(["idea", "coins", "tales"] as const, (x) => (x === "idea" ? a.info.temperament.curiosity : 0.5)); if (k === "idea") s.entw.inspire(); if (k === "coins") a.coins += r.int(15, 45); s.life.addJoy(a, 0.1); s.drama.addRep(a, 0.08); for (const p of P) s.setEmotion(p, "joy", 0.7); s.remember(a, T.homeMem); s.addChron("arrival", T.home(a.info.name, s.dayAbs() - o.since, k), [a.info.id], 0);
  }
  god(ev: "runaway" | "homecoming") {
    const s = this.s; if (ev === "runaway") { this.runAway(); return; }
    const L = Object.entries(this.away).map(([id, o]) => ({ a: this.ag(id), o })).filter((x): x is { a: Agent; o: Away } => !!x.a); for (const { a, o } of L) { delete this.away[a.info.id]; a.task = undefined; if (a.inside === AWAY) { a.inside = undefined; const e = o.side === "east" ? s.tiles.eastEdge : s.tiles.westEdge; a.x = e.x + 0.5; a.y = e.y + 0.5; } s.life.addJoy(a, 0.08); }
    for (const a of this.kids()) for (const p of this.parents(a)) this.bump(a, p, 0.1); s.addChron("festival", T.homecoming(L.map((x) => x.a.info.name)), L.map((x) => x.a.info.id), 0);
  }
  notes(a: Agent): string[] {
    const o = this.away[a.info.id], d = this.dreams[a.info.id], F = this.bondsOf(a, "friend"), R = this.bondsOf(a, "rival"), child = this.s.age(a) < YOUTH.adult;
    return [...(F.length ? [T.noteFriend(F.map((x) => x.info.name), child)] : []), ...(R.length ? [T.noteRival(R[0]!.info.name, child)] : []), ...(d ? [T.noteDream(jobLabel(d.job, a.info.sex), d.want && jobLabel(d.want, a.info.sex), !!d.yields)] : []), ...(o ? [o.kind === "run" ? T.noteRun : T.noteAway(Math.max(0, o.back - this.s.dayAbs()))] : [])];
  }
  view(): YouthView { const B = Object.values(this.bonds); return { children: this.kids().length, friends: B.filter((b) => b.k === "friend").length, rivals: B.filter((b) => b.k === "rival").length, dreams: Object.keys(this.dreams).length, back: this.back, away: Object.entries(this.away).filter(([id]) => this.ag(id)).map(([id, o]) => ({ name: this.ag(id)!.info.name, run: o.kind === "run", days: Math.max(0, o.back - this.s.dayAbs()) })) }; }
}
/** one of the travelling figures (philosopher, peddler, pilgrim …) */
export function special(s: Sim, a: Agent) { try { return !!s.figures.kindOf(a); } catch { return false; } }
