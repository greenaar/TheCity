// [School trips] The class goes out (server/ausflug.ts, class Ausflug, sim.ausflug).
//  • With 30 people, a teacher and four children between 6 and 13 the class leaves the schoolroom every ten to sixteen days, spring to autumn: to the forest,
//    the river, a meadow, the smithy, the mine, the station. They come home with drawings, questions and now and then a find.
//  • Hardship, gate "trip" (reife.ts): one child is missing when they count. People go and look; the next morning it is back at the latest. The council may
//    decide that the class walks in pairs, on a rope. God mode: `lost_on_trip` and `great_find`.
import type { TripView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import { Rng } from "./rng.ts";
import { T } from "./text/ausflug.ts";

export const AUSFLUG = { people: 30, kids: 4, every: [10, 16] as const, from: 8.4, to: 14, find: 0.2, lost: 0.14, pause: 45, safe: 0.25 };
export type TripKind = "forest" | "river" | "meadow" | "smithy" | "mine" | "station";
interface Trip { day: number; kind: TripKind; x: number; y: number; who: string; kids: string[]; been: string[] }
export interface AusflugSave { v: 1; trip?: Trip; lost?: { id: string; x: number; y: number; day: number }; n: number; finds: number; drawings: number; pairs?: boolean; next: number; last: number; lostN: number; been: Partial<Record<TripKind, number>> }

export class Ausflug {
  trip?: Trip; lost?: AusflugSave["lost"]; n = 0; finds = 0; drawings = 0; /** walk in pairs, on a rope */ pairs = false; lostN = 0; private been: AusflugSave["been"] = {}; private next = 0; private last = -999; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 601 + 127 + Math.floor(this.s.T)); }
  save(): AusflugSave { return { v: 1, trip: this.trip, lost: this.lost, n: this.n, finds: this.finds, drawings: this.drawings, pairs: this.pairs, next: this.next, last: this.last, lostN: this.lostN, been: this.been }; }
  load(d?: AusflugSave) { this.trip = d?.trip; this.lost = d?.lost; this.n = d?.n ?? 0; this.finds = d?.finds ?? 0; this.drawings = d?.drawings ?? 0; this.pairs = d?.pairs ?? false; this.next = d?.next ?? 0; this.last = d?.last ?? -999; this.lostN = d?.lostN ?? 0; this.been = d?.been ?? {}; this.reseed(); }
  private ag(id?: string): Agent | undefined { const a = id ? this.s.agents.get(id) : undefined; return a?.alive ? a : undefined; }
  private well(a: Agent) { const s = this.s; return !s.krank.of(a) && !s.heiler.hurts[a.info.id] && !a.inside?.startsWith("@") && !s.entw.isVisitor(a); }
  private kids() { const s = this.s; return s.living().filter((a) => s.age(a) >= 6 && s.age(a) < 14 && this.well(a)); }
  private teacher() { return this.s.living().find((a) => a.info.job === "teacher" && this.well(a)); }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(); if (this.lost && this.lost.day < d) this.found(); const t = this.trip; if (t && t.day < d) { this.trip = undefined; this.home(t); }
    if (this.trip || this.lost || d < this.next || s.season() === "winter" || s.isSunday() || s.stormUntil > s.T || s.krank.quarantine || s.land.ration > 0 || s.reife.people() < AUSFLUG.people) return; const a = this.teacher(), K = this.kids(); if (!a || K.length < AUSFLUG.kids) return;
    const G = this.goals(); if (!G.length) { this.next = d + 10; return; } const g = r.weighted(G, (x) => 1 / (1 + (this.been[x.kind] ?? 0))); this.next = d + r.int(...AUSFLUG.every); this.been[g.kind] = (this.been[g.kind] ?? 0) + 1; this.trip = { day: d, ...g, who: a.info.id, kids: r.shuffle(K).slice(0, 14).map((k) => k.info.id), been: [] };
  }
  /** where a class can walk to: 5 to 26 tiles from the square */
  private goals(): { kind: TripKind; x: number; y: number }[] {
    const s = this.s, r = this.r, c = s.tiles.plaza[0] ?? { x: 26, y: 22 }, W = s.map.width, near = (p: { x: number; y: number }) => { const q = Math.hypot(p.x - c.x, p.y - c.y); return q > 5 && q < 26; }, O: { kind: TripKind; x: number; y: number }[] = [], add = (kind: TripKind, L: { x: number; y: number }[]) => { if (L.length) { const p = r.pick(L); O.push({ kind, x: p.x, y: p.y }); } };
    const M = s.tiles.meadow.filter((p) => near(p) && !s.blocked[p.y * W + p.x]), wet = (p: { x: number; y: number }) => [1, -1, W, -W].some((i) => s.map.terrain[p.y * W + p.x + i] === "water"); add("forest", s.tiles.forest.filter(near)); add("river", M.filter(wet)); add("meadow", M);
    for (const [kind, k] of [["smithy", "smithy"], ["mine", "mine"], ["station", "bahnhof"]] as const) { const b = s.buildings.find((x) => x.kind === k && x.construction === undefined); if (b && Math.hypot(b.door.x - c.x, b.door.y - c.y) < 34) O.push({ kind, x: b.door.x, y: b.door.y }); } return O;
  }
  /** the day after: what they tell at home */
  private home(t: Trip) {
    const s = this.s, r = this.r, a = this.ag(t.who), K = t.been.map((id) => this.ag(id)).filter((x): x is Agent => !!x && x.info.id !== t.who); if (!a || K.length < 2) return; this.n++; this.drawings += K.length; s.know.observe(a, 1); s.drama.addRep(a, 0.01);
    if (r.chance(AUSFLUG.find)) this.find(r.pick(K), t.kind); else s.story(`ausflug:${t.kind}`, 20, "event", s.chronist.say(`ausflug_${t.kind}`, T.told[t.kind].map((f) => f(r.pick(K).info.name, a.info.name))), [a.info.id], 0);
    const lv = s.reife.level("trip") * (this.pairs ? AUSFLUG.safe : 1); if (lv > 0 && s.dayAbs() - this.last > AUSFLUG.pause && r.chance(AUSFLUG.lost * lv)) this.lose(r.pick(K), t);
  }
  private find(k: Agent, kind: TripKind) { const s = this.s, r = this.r, i = r.int(0, T.things.length - 1), c = r.int(8, 24); this.finds++; s.treasury += c; s.life.addJoy(k, 0.15); s.drama.addRep(k, 0.06); s.remember(k, T.findMem(T.things[i]!)); s.addChron("discovery", s.chronist.say("ausflug_find", T.find.map((f) => f(k.info.name, T.things[i]!, c))), [k.info.id], 0); void kind; }
  // ------------------------------------------------------------ hardship
  private lose(k: Agent, t: { x: number; y: number }) { const s = this.s; this.last = s.dayAbs(); this.lostN++; this.lost = { id: k.info.id, x: t.x, y: t.y, day: s.dayAbs() }; k.task = undefined; s.setEmotion(k, "fear", 0.8); for (const id of k.info.parents) { const p = this.ag(id); if (p) s.setEmotion(p, "fear", 1); } const a = this.teacher(); if (a) { s.drama.addRep(a, -0.04); s.setEmotion(a, "shame", 0.7); } s.addChron("event", s.chronist.say("ausflug_lost", T.lost.map((f) => f(k.info.name))), [k.info.id], 0); if (!this.pairs && !s.drama.hasMotion("ausflug_seil")) s.drama.motion({ kind: "ext", ext: "ausflug_seil", prio: 4 }); }
  private found(by?: Agent) { const s = this.s, o = this.lost, k = this.ag(o?.id); this.lost = undefined; if (!k) return; k.task = undefined; s.setEmotion(k, "joy", 0.7); s.remember(k, T.lostMem); for (const id of k.info.parents) { const p = this.ag(id); if (p) { s.setEmotion(p, "joy", 1); s.life.addJoy(p, 0.05); } } if (by) { s.drama.addRep(by, 0.08); s.life.addJoy(by, 0.06); s.addChron("event", s.chronist.say("ausflug_found", T.found.map((f) => f(k.info.name, by.info.name))), [k.info.id, by.info.id], 0); } else s.addChron("event", s.chronist.say("ausflug_alone", T.alone.map((f) => f(k.info.name))), [k.info.id], 0); }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.ausflug_seil = { text: () => T.motion, lean: (a) => a.info.temperament.anxiety * 0.6 + a.info.conscience * 0.2 + (s.living().some((k) => k.info.parents.includes(a.info.id) && s.age(k) < 14) ? 0.35 : 0) - a.info.temperament.curiosity * 0.3, apply: (_q, pass) => { if (!pass) return T.motionNo; this.pairs = true; return T.motionYes; } };
  }
  /** sim.decide, before school and work: the class is out, a child sits in the forest */
  go(a: Agent): boolean {
    const s = this.s, r = this.r, h = s.hour(), o = this.lost, t = this.trip, { outside } = s.taskHelpers(a); if (o?.id === a.info.id && h >= 6 && h < 21) { s.assign(a, outside([{ x: o.x, y: o.y }], "idle", 60, T.lostWalk, r.pick(T.lostDo), { kind: "verlaufen", noTalk: true })); return true; }
    if (!t || t.day !== s.dayAbs() || h < AUSFLUG.from || h >= AUSFLUG.to - 0.5 || t.been.includes(a.info.id)) return false; const me = t.who === a.info.id; if (!me && !t.kids.includes(a.info.id) || !this.well(a)) return false;
    s.assign(a, outside(s.neighbourTiles({ x: t.x, y: t.y }, 1), me ? "working" : "learning", Math.max(30, (AUSFLUG.to - h) * 60 - 40), T.walk, me ? r.pick(T.lead) : r.pick(T.look[t.kind]), { kind: "ausflug", onDone: (x) => { if (!t.been.includes(x.info.id)) t.been.push(x.info.id); x.needs.curiosity = Math.max(0, x.needs.curiosity - 0.5); x.needs.social = Math.max(0, x.needs.social - 0.3); s.life.addJoy(x, 0.025); } })); return true;
  }
  /** free time: people go and look for the missing child */
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, o = this.lost, h = s.hour(); if (!o || o.id === a.info.id || h < 7 || h >= 20 || s.age(a) < 16 || !this.well(a)) return false; const kin = this.ag(o.id)?.info.parents.includes(a.info.id); if (!kin && (!r.chance(0.12 + a.info.conscience * 0.2) || s.living().filter((x) => x.task?.kind === "suche").length >= 10)) return false; const { outside } = s.taskHelpers(a);
    s.assign(a, outside(s.neighbourTiles({ x: o.x, y: o.y }, 4), "exploring", r.range(30, 60), T.seekWalk, r.pick(T.seek), { kind: "suche", onDone: (x) => { if (this.lost === o && r.chance(0.35)) this.found(x); } })); return true;
  }
  god(ev: "lost_on_trip" | "great_find") { const s = this.s, r = this.r, K = this.kids(), G = this.goals(); if (ev === "lost_on_trip") { if (K.length && G.length && !this.lost) this.lose(r.pick(K), r.pick(G)); else s.addChron("event", T.cap, [], 0); return; } for (const x of s.living()) s.life.addJoy(x, s.age(x) < 14 ? 0.06 : 0.02); s.treasury += 30; if (K.length) this.find(r.pick(K), "forest"); else s.addChron("discovery", T.dogFind, [], 0); }
  notes(a: Agent): string[] { return this.lost?.id === a.info.id ? [T.note] : []; }
  view(): TripView | undefined { if (!this.n && !this.trip && !this.lost) return undefined; const t = this.trip, h = this.s.hour(), on = !!t && t.day === this.s.dayAbs() && h >= AUSFLUG.from && h < AUSFLUG.to, k = this.ag(this.lost?.id); return { n: this.n, drawings: this.drawings, finds: this.finds, ...(on ? { to: T.to[t!.kind], kids: t!.kids.length, x: t!.x, y: t!.y } : {}), ...(k ? { lost: k.info.name } : {}), ...(this.pairs ? { pairs: true as const } : {}) }; }
}
