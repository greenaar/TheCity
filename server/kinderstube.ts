// [Day nursery] One, two, three, seven (server/kinderstube.ts, class Kinderstube, sim.kinderstube).
//  • Project `kinderstube` (75 people): somebody looks after the children between one and six on workdays, so that parents get something done.
//    In the late morning all of them walk through the town in single file, everybody holding on to the same rope.
//  • Hardship, gate "headcount" (reife.ts): they come back with one child too few, or with one too many. The council may pay for numbered caps.
//    God mode: `one_too_few` and `nursery_song`.
import type { NurseryView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { alive, choose } from "./amt.ts";
import { astar } from "./astar.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/kinderstube.ts";

export const STUBE = { age: [1, 6] as const, from: 8, to: 15.5, walk: 10, speed: 0.55, way: 34, most: 14, bad: 0.03, safe: 0.12, pause: 45, away: [80, 190] as const, price: 55, wage: 1 };
export interface StubenSave { v: 1; who?: string; n: number; walks: number; oops: number; lost?: { id: string; until: number }; extra?: number; caps?: boolean; last: number; out?: { path: [number, number][]; from: number; until: number; kids: number } }

export class Kinderstube {
  who?: string; n = 0; walks = 0; oops = 0; /** a child that did not come back with the others */ lost?: { id: string; until: number }; /** one too many, until this day is over */ extra?: number; caps = false; out?: StubenSave["out"]; private last = -999; private route?: { key: string; path: [number, number][] }; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 881 + 37 + Math.floor(this.s.T)); }
  save(): StubenSave { return { v: 1, who: this.who, n: this.n, walks: this.walks, oops: this.oops, lost: this.lost, extra: this.extra, caps: this.caps, last: this.last, out: this.out }; }
  load(d?: StubenSave) { this.who = d?.who; this.n = d?.n ?? 0; this.walks = d?.walks ?? 0; this.oops = d?.oops ?? 0; this.lost = d?.lost; this.extra = d?.extra; this.caps = d?.caps ?? false; this.last = d?.last ?? -999; this.out = d?.out; this.route = undefined; this.reseed(); }
  house() { return this.s.buildings.find((b) => b.kind === "kinderstube" && b.construction === undefined); }
  mods(): Partial<Record<Lever, number>>[] { return this.house() && alive(this.s, this.who) ? [{ fleiss: 1.015, kinder: 0.96, laune: 0.003 }] : []; }
  on() { const s = this.s, h = s.hour(); return !!this.house() && !!alive(s, this.who) && !s.isSunday() && h >= STUBE.from && h < STUBE.to && !s.krank.quarantine; }
  private inside() { const b = this.house(); return b ? this.s.living().filter((x) => x.task?.kind === "kinderstube" && x.inside === b.id) : []; }
  private small(a: Agent) { const g = this.s.age(a); return g >= STUBE.age[0] && g < STUBE.age[1]; }

  daily() {
    this.register(); const s = this.s, r = this.r; if (!this.house()) return; this.extra = undefined; if (this.out && this.out.until < s.T) this.out = undefined; let a = alive(s, this.who); if (a && s.age(a) > 68) a = undefined;
    if (!a) { a = choose(s, r, (x) => x.info.temperament.sociability * 0.4 + x.info.conscience * 0.3 - x.info.temperament.anxiety * 0.3, ["weaver", "baker"], [20, 62]); if (!a) return; const was = this.who; this.who = a.info.id; s.life.addJoy(a, 0.06); s.addChron("event", (was ? T.heir : T.first)(a.info.name), [a.info.id], 0); } if (!s.isSunday() && s.treasury > 20) { s.treasury -= STUBE.wage; a.coins += STUBE.wage; }
  }
  /** from the door across the square and back again */
  private path(): [number, number][] | undefined {
    const s = this.s, b = this.house(); if (!b) return undefined; const key = `${b.id},${s.buildings.length}`; if (this.route?.key === key) return this.route.path; const W = s.map.width, H = s.map.height, c = s.tiles.plaza.length ? s.tiles.plaza[Math.floor(s.tiles.plaza.length / 2)]! : undefined; if (!c) return undefined;
    const M = s.map.terrain, P = astar(W, H, (i) => (s.blocked[i] || M[i] === "water" || M[i] === "rock" ? Infinity : M[i] === "road" || M[i] === "plaza" ? 1 : M[i] === "field" ? 6 : 2.5), b.door.y * W + b.door.x, c.y * W + c.x, 1); if (!P || P.length < 3) return undefined; const path = P.slice(0, STUBE.way).map((i) => [i % W, (i / W) | 0] as [number, number]); this.route = { key, path }; return path;
  }
  tick() {
    const s = this.s, r = this.r, l = this.lost; if (l && s.T >= l.until) this.back(l.id); const h = s.hour(), o = this.out;
    if (o) { if (s.T >= o.until) { this.out = undefined; this.walks++; const K = this.inside().filter((x) => this.small(x)), lv = s.reife.level("headcount") * (this.caps ? STUBE.safe : 1); if (K.length > 1 && lv > 0 && s.dayAbs() - this.last > STUBE.pause && r.chance(STUBE.bad * lv)) { if (r.chance(0.6)) this.few(r.pick(K)); else this.many(K.length); } else s.story("stube_reihe", 30, "misc", s.chronist.say("stube_reihe", T.walked.map((f) => f(o.kids))), this.who ? [this.who] : [], 0); } return; }
    if (h < STUBE.walk || h >= STUBE.walk + 0.4 || !this.on() || s.stormUntil > s.T || s.season() === "winter" && s.jahr.frost || this.lost) return; const K = this.inside().filter((x) => this.small(x)), w = alive(s, this.who), P = K.length > 1 && w?.inside === this.house()!.id ? this.path() : undefined; if (P) this.out = { path: P, from: s.T, until: s.T + 2 * P.length / STUBE.speed + 8, kids: Math.min(STUBE.most, K.length) };
  }
  // ------------------------------------------------------------ hardship
  private few(k: Agent): boolean {
    const s = this.s, r = this.r, P = this.path(), q = P?.[Math.floor(P.length * 0.6)]; if (!q) return false; const L = s.neighbourTiles({ x: q[0], y: q[1] }, 4); if (!L.length) return false; this.last = s.dayAbs(); this.oops++; const n = r.range(...STUBE.away); k.inside = undefined; const at = r.pick(L); k.x = at.x + 0.5; k.y = at.y + 0.5; s.assign(k, { ...s.taskHelpers(k).outside(L, "exploring", n, T.strayWalk, r.pick(T.stray), { kind: "verlaufen", noTalk: true }) }); this.lost = { id: k.info.id, until: s.T + n };
    for (const id of k.info.parents) { const p = alive(s, id); if (p) { s.setEmotion(p, "fear", 0.9); s.life.addJoy(p, -0.04); } } const w = alive(s, this.who); if (w) { s.setEmotion(w, "fear", 0.8); s.life.addJoy(w, -0.05); } s.addChron("event", s.chronist.say("stube_fehlt", T.few.map((f) => f(k.info.name, w?.info.name ?? T.somebody))), [k.info.id, ...(w ? [w.info.id] : [])], 0); this.ask(); return true;
  }
  private back(id: string) { const s = this.s, k = alive(s, id); this.lost = undefined; if (!k) return; if (k.task?.kind === "verlaufen") k.task.until = s.T; for (const p of k.info.parents) { const a = alive(s, p); if (a) { s.setEmotion(a, "joy", 0.8); s.life.addJoy(a, 0.05); } } s.addChron("misc", s.chronist.say("stube_da", T.back.map((f) => f(k.info.name))), [k.info.id], 0); }
  private many(n: number) { const s = this.s, w = alive(s, this.who); this.last = s.dayAbs(); this.oops++; this.extra = n + 1; for (const x of this.inside()) s.life.addJoy(x, 0.03); if (w) s.setEmotion(w, "curious", 0.8); s.addChron("event", s.chronist.say("stube_mehr", T.many.map((f) => f(w?.info.name ?? T.somebody, n))), w ? [w.info.id] : [], 0); this.ask(); }
  private ask() { const s = this.s; if (!this.caps && !s.drama.hasMotion("stube_muetzen")) s.drama.motion({ kind: "ext", ext: "stube_muetzen", prio: 4 }); }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.stube_muetzen = { text: () => T.motion(STUBE.price), lean: (a) => a.info.temperament.anxiety * 0.4 + a.info.conscience * 0.3 + (s.living().some((k) => this.small(k) && k.info.parents.includes(a.info.id)) ? 0.35 : 0) + (s.treasury > 150 ? 0.1 : -0.3) - 0.1, apply: (_q, pass) => { if (!pass || s.treasury < STUBE.price) return T.motionNo; s.treasury -= STUBE.price; this.caps = true; return T.motionYes; } };
  }
  /** sim.decide, before work and before play */
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, b = this.house(), h = s.hour(); if (!b || !this.on() || s.krank.of(a)) return false; const { inside, outside } = s.taskHelpers(a);
    if (a.info.id === this.who) { s.assign(a, inside(b, "working", Math.min(r.range(90, 150), (STUBE.to - h) * 60 + 5), T.workWalk, r.pick(T.work), { kind: "stubenwart" })); return true; }
    if (this.small(a)) { if (h > STUBE.to - 1.5 || h > STUBE.walk - 0.1 && h < STUBE.walk + 2 && !!this.out || Math.hypot(a.x - b.door.x, a.y - b.door.y) > 40 || !r.chance(0.85)) return false; s.assign(a, inside(b, "idle", Math.max(20, (Math.min(STUBE.to, h + r.range(2.5, 6)) - h) * 60), T.walk, r.pick(T.play), { kind: "kinderstube", onDone: (x) => { this.n++; x.needs.social = clamp(x.needs.social - 0.5); s.life.addJoy(x, 0.015); } })); return true; }
    const l = this.lost, k = l && alive(s, l.id); if (!k || s.age(a) < 14 || !(k.info.parents.includes(a.info.id) || r.chance(0.08)) || s.living().filter((x) => x.task?.kind === "kindsuche").length >= 8) return false; s.assign(a, outside(s.neighbourTiles({ x: Math.floor(k.x), y: Math.floor(k.y) }, 7), "exploring", r.range(20, 40), T.searchWalk, r.pick(T.search), { kind: "kindsuche", onDone: () => { if (this.lost === l && r.chance(0.35)) l!.until = Math.min(l!.until, s.T); } })); return true;
  }
  god(ev: "one_too_few" | "nursery_song") { const s = this.s, r = this.r, K = s.living().filter((x) => this.small(x)); if (ev === "one_too_few") { if (this.house() && K.length && !this.lost && this.few(r.pick(K))) return; s.addChron("event", T.recount, [], 0); return; } if (this.lost) this.back(this.lost.id); for (const x of s.living()) s.life.addJoy(x, this.small(x) ? 0.06 : 0.02); s.addChron("festival", T.song, [], 0); }
  notes(a: Agent): string[] { return a.info.id === this.who ? [T.note] : []; }
  view(): NurseryView | undefined { if (!this.house()) return undefined; const s = this.s, o = this.out, n = this.inside().filter((x) => this.small(x)).length, l = this.lost && alive(s, this.lost.id); return { who: alive(s, this.who)?.info.name, walks: this.walks, ...(n ? { in: n } : {}), ...(o ? { out: { path: o.path, from: o.from % 1440, kids: o.kids } } : {}), ...(l ? { lost: l.info.name } : {}), ...(this.extra ? { extra: this.extra } : {}), ...(this.caps ? { caps: true as const } : {}), ...(this.oops ? { oops: this.oops } : {}) }; }
}
