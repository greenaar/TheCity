// [Hermit] Somebody lives alone on the mountain (server/eremit.ts, class Eremit, sim.eremit).
//  • From day 200 on, where there are hills: somebody without a spouse who has had enough of the village builds a hut far outside and moves there.
//    People climb up for advice when something weighs on them, and most of them come back lighter.
//  • Project `berghuette` (75 people): a mountain hut for travellers. It brings guests and makes journeys safer.
//  • Hardship, gate "mountain" (reife.ts): somebody gets lost in the fog on the way up, or in winter an avalanche buries the hut and people dig all
//    night. The council may mark the path with posts and hang up a bell. God mode: `mountain_fog` and `mountain_rescue`.
import type { Building, HermitView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/eremit.ts";

export const EREMIT = { day: 200, people: 45, find: 0.03, again: 90, visit: 0.018, room: 3, fog: 0.007, snow: 0.012, posts: 45, dig: 900, guests: 6 };
export interface EremitSave { v: 1; id?: string; since: number; next: number; visits: number; guests: number; total: number; lost?: { id: string; until: number }; buried?: number; dug: number; posts?: boolean; last: number; rescued: number; count: number }

export class Eremit {
  id?: string; visits = 0; guests = 0; total = 0; rescued = 0; /** somebody who has not come back */ lost?: EremitSave["lost"]; /** day of the avalanche, minutes of digging so far */ buried?: number; dug = 0; posts = false; count = 0; private since = 0; private next = 0; private last = -999; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 457 + 23 + Math.floor(this.s.T)); }
  save(): EremitSave { return { v: 1, id: this.id, since: this.since, next: this.next, visits: this.visits, guests: this.guests, total: this.total, lost: this.lost, buried: this.buried, dug: this.dug, posts: this.posts, last: this.last, rescued: this.rescued, count: this.count }; }
  load(d?: EremitSave) { this.id = d?.id; this.since = d?.since ?? 0; this.next = d?.next ?? 0; this.visits = d?.visits ?? 0; this.guests = d?.guests ?? 0; this.total = d?.total ?? 0; this.lost = d?.lost; this.buried = d?.buried; this.dug = d?.dug ?? 0; this.posts = d?.posts ?? false; this.last = d?.last ?? -999; this.rescued = d?.rescued ?? 0; this.count = d?.count ?? 0; this.reseed(); }
  hut(): Building | undefined { return this.s.buildings.find((b) => b.kind === "klause" && !b.abandoned); }
  lodge() { return this.s.buildings.find((b) => b.kind === "berghuette" && b.construction === undefined); }
  who(): Agent | undefined { const a = this.id ? this.s.agents.get(this.id) : undefined; return a?.alive ? a : undefined; }
  mods(): Partial<Record<Lever, number>>[] { return this.lodge() ? [{ karawane: 1.06, erkunden: 1.1, zuzug: 1.03 }] : []; }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(); if (this.id && !this.who()) { const a = s.agents.get(this.id); this.id = undefined; this.next = d + EREMIT.again; s.addChron("event", T.empty(a?.info.name ?? T.somebody), a ? [a.info.id] : [], 0); }
    if (!this.id) { if (d >= Math.max(EREMIT.day, this.next) && s.reife.people() >= EREMIT.people && s.tiles.hills.length > 12 && !s.krank.quarantine && r.chance(EREMIT.find)) this.leave(d); return; } if (this.lost && s.T > this.lost.until) this.home();
    if (this.lodge() && s.nachbarn.towns.length && !s.krank.quarantine) { this.guests = Math.max(0, Math.round((this.buried ? 0 : EREMIT.guests) * (s.season() === "winter" ? 0.4 : 1) * r.range(0.2, 1))); this.total += this.guests * 0.5; s.treasury += this.guests * 0.7; if (this.guests > 3) s.story("berg_gast", 60, "misc", r.pick(T.guest)(r.pick(s.nachbarn.towns).name), [], 0); } else this.guests = 0;
    if (this.buried !== undefined && d - this.buried > 3) this.freed(); const lv = s.reife.level("mountain") * (this.posts ? 0.3 : 1); if (lv <= 0 || this.lost || this.buried !== undefined || d - this.last < 30) return; if (s.season() === "winter" && r.chance(EREMIT.snow * lv)) this.avalanche(); else if (r.chance(EREMIT.fog * lv)) this.fog();
  }
  private leave(d: number): boolean {
    const s = this.s, r = this.r, L = s.living().filter((a) => s.age(a) >= 38 && s.age(a) < 74 && !s.entw.isVisitor(a) && !a.spouse && !["priest", "monk", "healer", "innkeeper"].includes(a.info.job) && !s.krank.of(a) && !s.living().some((k) => k.info.parents.includes(a.info.id) && s.age(k) < 15)); if (!L.length) return false; const a = r.weighted(L, (x) => 0.1 + (1 - x.info.temperament.sociability) + x.info.temperament.stubbornness * 0.4 + x.info.conscience * 0.3);
    let b = this.s.buildings.find((q) => q.kind === "klause"); if (!b) { b = s.entw.placeBuilding({ id: "klause", name: T.hut, bld: { kind: "klause", w: 1, h: 1, near: "peak" } }); if (!b) { this.next = d + 60; return false; } } delete b.construction; delete b.abandoned; s.outbox.push({ type: "building", building: b }); this.id = a.info.id; this.since = d; this.count++; s.moveHome(a, b.id); s.life.addJoy(a, 0.12); s.remember(a, T.mem); s.addChron("event", r.pick(T.leave)(a.info.name), [a.info.id], 0); return true;
  }
  /** sim.decide, before work: the hermit has a day of their own */
  preDecide(a: Agent): boolean {
    const s = this.s, r = this.r, h = s.hour(); if (this.lost?.id === a.info.id && s.T >= this.lost.until) this.home(); if (this.lost?.id === a.info.id && s.T < this.lost.until) { const b = this.hut(), H = s.tiles.hills.filter((p) => !b || Math.hypot(p.x - b.x, p.y - b.y) < 12); if (!H.length) return false; s.assign(a, s.taskHelpers(a).outside(H, "idle", 60, T.lostWalk, r.pick(T.lostDo), { kind: "verirrt", noTalk: true })); return true; }
    const b = this.hut(); if (this.buried !== undefined && b && a.info.id !== this.id && s.age(a) >= 16 && s.age(a) < 62 && !s.entw.isVisitor(a) && !s.krank.of(a) && h > 6 && s.living().filter((x) => x.task?.kind === "lawine").length < 8 && r.chance(0.5)) { s.assign(a, s.taskHelpers(a).outside(s.neighbourTiles(b.door, 1), "working", 90, T.digWalk, r.pick(T.dig), { kind: "lawine", carryDo: "tools", onDone: () => { if (this.buried === undefined) return; this.dug += 90; if (this.dug >= EREMIT.dig) this.freed(); } })); return true; }
    if (a.info.id !== this.id || !b || h < 7 || h >= 20.5 || a.needs.hunger > 0.5 || s.stormUntil > s.T || s.krank.of(a)) return false; if (this.buried !== undefined) { s.assign(a, s.taskHelpers(a).inside(b, "idle", 120, "", T.under, { kind: "klause", noTalk: true })); return true; }
    const { inside, outside } = s.taskHelpers(a), dur = r.range(60, 130), cold = s.season() === "winter"; s.assign(a, r.chance(cold ? 0.65 : 0.3) ? inside(b, r.chance(0.5) ? "praying" : "idle", dur, T.homeWalk, r.pick(T.inDo), { kind: "klause" }) : outside(s.neighbourTiles(b.door, r.chance(0.6) ? 2 : 5), r.chance(0.5) ? "working" : "idle", dur, T.outWalk, r.pick(T.outDo), { kind: "klause" })); return true;
  }
  /** sim.decide: up to the hut for advice, or for the view */
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, b = this.hut(), w = this.who(), h = s.hour(); if (!b || !w || w === a || this.buried !== undefined || h < 8 || h >= 15.5 || s.age(a) < 12 || s.age(a) > 72 || s.entw.isVisitor(a) || s.stormUntil > s.T || s.krank.of(a) || s.heiler.hurts[a.info.id]) return false; const sad = ["sadness", "grief", "fear", "shame", "anger"].includes(a.emotion) && a.intensity > 0.3; if (!r.chance(EREMIT.visit * (sad ? 4 : 0.35) * (s.season() === "winter" ? 0.4 : 1)) || s.living().filter((x) => x.task?.kind === "rat").length >= EREMIT.room) return false;
    s.assign(a, s.taskHelpers(a).outside(s.neighbourTiles(b.door, 1), "talking", r.range(45, 80), T.climb(w.info.name), sad ? T.askDo(w.info.name) : r.pick(T.viewDo), { kind: "rat", noTalk: true, onDone: (x) => { this.visits++; s.life.addJoy(x, sad ? 0.05 : 0.015); x.needs.curiosity = Math.max(0, x.needs.curiosity - 0.2); if (sad) s.setEmotion(x, "calm", 0.6); s.setRel(x, w, (x.rel[w.info.id] ?? 0) + 0.06); s.setRel(w, x, (w.rel[x.info.id] ?? 0) + 0.02); if (sad && r.chance(0.35)) { const q = r.pick(T.advice); s.remember(x, T.adviceMem(w.info.name, q)); s.story("berg_rat", 35, "misc", T.advised(x.info.name, w.info.name, q), [x.info.id, w.info.id], 0); } } })); return true;
  }
  // ------------------------------------------------------------ hardship
  private fog(): boolean { const s = this.s, r = this.r, L = s.living().filter((a) => s.age(a) >= 12 && s.age(a) < 62 && a.info.id !== this.id && !s.entw.isVisitor(a) && !s.krank.of(a) && !a.inside?.startsWith("@") && a.task?.kind !== "sleep"); if (!L.length) return false; const a = r.pick(L); this.last = s.dayAbs(); this.lost = { id: a.info.id, until: s.T + r.range(16, 30) * 60 }; s.setEmotion(a, "fear", 0.9); for (const x of s.friendsOf(a, 5)) s.setEmotion(x, "fear", 0.6); s.addChron("event", r.pick(T.fog)(a.info.name), [a.info.id], 0); this.preDecide(a); this.ask(); return true; }
  private home() { const s = this.s, a = this.lost && s.agents.get(this.lost.id), w = this.who(); this.lost = undefined; if (!a?.alive) return; this.rescued++; if (this.r.chance(0.5)) s.krank.infect(a, "cold"); s.setEmotion(a, "joy", 0.8); if (w) { s.drama.addRep(w, 0.1); s.setRel(a, w, (a.rel[w.info.id] ?? 0) + 0.4); } s.remember(a, T.foundMem); s.addChron("event", T.found(a.info.name, w?.info.name ?? T.somebody), [a.info.id, ...(w ? [w.info.id] : [])], 0); }
  private avalanche() { const s = this.s, w = this.who(); this.last = this.buried = s.dayAbs(); this.dug = 0; if (w) s.setEmotion(w, "fear", 1); for (const a of s.living()) if (this.r.chance(0.3)) s.setEmotion(a, "fear", 0.6); s.addChron("event", T.avalanche(w?.info.name ?? T.somebody), w ? [w.info.id] : [], 0); this.ask(); }
  private freed() { const s = this.s, w = this.who(); this.buried = undefined; this.dug = 0; this.rescued++; if (w) { s.setEmotion(w, "joy", 1); s.life.addJoy(w, 0.05); s.krank.infect(w, "cold"); } for (const a of s.living()) if (this.r.chance(0.5)) s.life.addJoy(a, 0.02); s.addChron("event", T.freed(w?.info.name ?? T.somebody), w ? [w.info.id] : [], 0); }
  private ask() { const s = this.s; if (!this.posts && !s.drama.hasMotion("berg_weg")) s.drama.motion({ kind: "ext", ext: "berg_weg", prio: 5 }); }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.berg_weg = { text: () => T.motion(EREMIT.posts), lean: (a) => a.info.temperament.anxiety * 0.4 + a.info.conscience * 0.3 - 0.1 + Math.max(0, a.rel[this.id ?? ""] ?? 0) * 0.5 + (s.treasury > 220 ? 0.1 : -0.3), apply: (_q, pass) => { if (!pass || s.treasury < EREMIT.posts) return T.motionNo; s.treasury -= EREMIT.posts; this.posts = true; if (this.lost) this.lost.until = Math.min(this.lost.until, s.T + 120); return T.motionYes; } };
  }
  god(ev: "mountain_fog" | "mountain_rescue") {
    const s = this.s; if (ev === "mountain_fog") { if (this.id && this.hut() && !this.lost) { if (s.season() === "winter" && this.buried === undefined) this.avalanche(); else this.fog(); } else s.addChron("event", T.mist, [], 0); return; }
    if (this.lost) this.home(); else if (this.buried !== undefined) this.freed(); else { this.rescued++; const L = s.living().filter((a) => s.age(a) >= 16 && !s.entw.isVisitor(a)); if (!L.length) return; const a = this.who() ?? this.r.pick(L); s.drama.addRep(a, 0.15); s.setEmotion(a, "joy", 1); for (const t of s.nachbarn.towns) t.stance = clamp(t.stance + 0.05, -1, 1); s.treasury += 20; s.addChron("festival", T.rescue(a.info.name), [a.info.id], 0); } for (const a of s.living()) s.life.addJoy(a, 0.02);
  }
  notes(a: Agent): string[] { return [...(a.info.id === this.id ? [T.note(this.visits)] : []), ...(this.lost?.id === a.info.id ? [T.noteLost] : [])]; }
  view(): HermitView | undefined {
    const w = this.who(), b = this.hut(); if (!w || !b) return undefined; const l = this.lost && this.s.agents.get(this.lost.id); return { name: w.info.name, x: b.x, y: b.y, visits: this.visits, since: Math.floor(this.since / 360) + 1, rescued: this.rescued, ...(this.lodge() ? { lodge: true as const, guests: this.guests, total: Math.round(this.total) } : {}), ...(l ? { lost: l.info.name } : {}), ...(this.buried !== undefined ? { buried: Math.min(99, Math.round(this.dug / EREMIT.dig * 100)) } : {}), ...(this.posts ? { posts: true as const } : {}) };
  }
}
