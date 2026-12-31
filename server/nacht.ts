// [After dark] What happens when the shutters are closed (server/nacht.ts, class Nacht, sim.nacht).
//  • Night owls found a secret circle: cards, verses, stars or an old map. They meet by candlelight every week or two. The village guesses;
//    one day it comes out, and it is almost always harmless.
//  • The guard (0..1) comes from night watchmen, lanterns and the town wall. It keeps thieves and smugglers away.
//  • Hardship, gate "smuggling" (reife.ts): a ring brings goods past the toll by night, and burglars open shutters. The council can
//    lower the toll, which ends smuggling for a while, or put more people on watch.
import type { NightView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/nacht.ts";

export const NACHT = { people: 55, day: 120, meet: [6, 12] as const, from: 21.5, to: 24, reveal: 0.09, rest: [120, 260] as const, ring: 0.005, run: [9, 18] as const, pay: 6, toll: 12, burglary: 0.007, take: 40, pause: 45, calm: 200, extra: 120 };
export const CIRCLES = ["cards", "verses", "stars", "map"] as const; type CircleKind = (typeof CIRCLES)[number];
interface Circle { kind: CircleKind; ids: string[]; host: string; next: number; met: number; since: number }
interface Ring { ids: string[]; since: number; next: number; runs: number; x: number; y: number }
export interface NachtSave { v: 1; circle?: Circle; free: number; circles: number; ring?: Ring; rings: number; quiet: number; extra: number; asked: number; last: number; burglaries: number; caught: number; smuggled: number }

export class Nacht {
  circle?: Circle; circles = 0; ring?: Ring; rings = 0; burglaries = 0; caught = 0; smuggled = 0; private free = 0; private quiet = 0; /** more people on watch until this day */ extra = 0; private asked = -999; private last = -999; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 353 + 37 + Math.floor(this.s.T)); }
  save(): NachtSave { return { v: 1, circle: this.circle, free: this.free, circles: this.circles, ring: this.ring, rings: this.rings, quiet: this.quiet, extra: this.extra, asked: this.asked, last: this.last, burglaries: this.burglaries, caught: this.caught, smuggled: this.smuggled }; }
  load(d?: NachtSave) { this.circle = d?.circle; this.free = d?.free ?? 0; this.circles = d?.circles ?? 0; this.ring = d?.ring; this.rings = d?.rings ?? 0; this.quiet = d?.quiet ?? 0; this.extra = d?.extra ?? 0; this.asked = d?.asked ?? -999; this.last = d?.last ?? -999; this.burglaries = d?.burglaries ?? 0; this.caught = d?.caught ?? 0; this.smuggled = d?.smuggled ?? 0; this.reseed(); }
  private ag(id?: string): Agent | undefined { const a = id ? this.s.agents.get(id) : undefined; return a?.alive ? a : undefined; }
  private about(a: Agent) { const s = this.s; return !s.entw.isVisitor(a) && !a.inside?.startsWith("@") && !s.krank.of(a) && !s.recht.cells[a.info.id]; }
  /** how well the night is watched, 0..0.85 */
  guard() { const s = this.s, w = s.living().filter((a) => a.info.job === "watchman").length; return clamp(0.08 + Math.min(3, w) * 0.14 + (1 - Math.min(1, s.entw.mult("nacht"))) * 0.45 + (s.dayAbs() < this.extra ? 0.2 : 0), 0, 0.85); }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(); this.dailyCircle(d); const lv = s.reife.level("smuggling"), g = this.guard();
    if (this.ring) this.dailyRing(this.ring, d, g); else if (lv > 0 && d >= this.quiet && s.nachbarn.towns.length && r.chance(NACHT.ring * lv * (1.1 - g))) this.startRing(d);
    if (lv > 0 && d - this.last > NACHT.pause && r.chance(NACHT.burglary * lv * (1.1 - g))) this.burgle();
    if (lv > 0 && d - this.asked > 240 && (this.smuggled >= 3 || this.burglaries >= 2) && (this.ring || d - this.last < 20) && !s.drama.hasMotion("nacht_wache")) { this.asked = d; s.drama.motion({ kind: "ext", ext: "nacht_wache", prio: 4 }); }
  }
  // ------------------------------------------------------------ the secret circle
  private dailyCircle(d: number) {
    const s = this.s, r = this.r, c = this.circle; if (!c) { if (d < NACHT.day || d < this.free || s.reife.people() < NACHT.people || !r.chance(0.04)) return; const L = s.living().filter((a) => s.age(a) >= 17 && this.about(a) && !["priest", "watchman", "innkeeper", "baker"].includes(a.info.job)).sort((p, q) => this.owl(q) - this.owl(p)).slice(0, 12); if (L.length < 5) return; const M = r.shuffle(L).slice(0, r.int(4, 6)), k = r.pick([...CIRCLES]); this.circle = { kind: k, ids: M.map((a) => a.info.id), host: M[0]!.info.id, next: d + 1, met: 0, since: d }; this.circles++; s.addChron("misc", T.rumour, [], 0); return; }
    c.ids = c.ids.filter((id) => this.ag(id)); if (c.ids.length < 3) { this.circle = undefined; this.free = d + r.int(...NACHT.rest); return; } if (!this.ag(c.host)) c.host = c.ids[0]!;
    if (d <= c.next) return; c.met++; c.next = d + r.int(...NACHT.meet); const M = c.ids.map((id) => this.ag(id)!); for (const a of M) { s.life.addJoy(a, 0.02); for (const b of M) if (a !== b) s.setRel(a, b, (a.rel[b.info.id] ?? 0) + 0.02); } if (c.kind === "stars" || c.kind === "map") s.entw.inspire(); if (c.met % 3 === 1 && c.met > 1) s.story("nacht_licht", 40, "misc", r.pick(T.hints), [], 0);
    if (c.met < 5 || !r.chance(NACHT.reveal * (0.6 + this.guard()))) return; const h = this.ag(c.host)!; this.circle = undefined; this.free = d + r.int(...NACHT.rest); for (const a of M) { s.drama.addRep(a, 0.03); s.setEmotion(a, "shame", 0.3); } for (const a of s.living()) if (r.chance(0.3)) s.life.addJoy(a, 0.02); s.addChron("event", T.revealed[c.kind](h.info.name, c.ids.length), c.ids.slice(0, 3), 0);
  }
  private owl(a: Agent) { return a.chrono * 0.6 + a.info.temperament.sociability * 0.3 + a.info.temperament.curiosity * 0.4 - a.info.temperament.anxiety * 0.3 + this.r.range(0, 0.4); }
  /** sim.decide, before going to bed: off to the circle */
  evening(a: Agent): boolean {
    const s = this.s, c = this.circle, h = s.hour(); if (!c || h < NACHT.from || h > 23.2 || s.dayAbs() !== c.next || !c.ids.includes(a.info.id) || !this.about(a) || a.needs.energy < 0.15 || s.stormUntil > s.T) return false; const host = this.ag(c.host), b = host && s.bById.get(host.info.homeId); if (!b) return false; const H = s.taskHelpers(a), hill = c.kind === "stars" && s.tiles.hills.length && s.season() !== "winter" ? s.neighbourTiles([...s.tiles.hills].sort((p, q) => Math.hypot(p.x - b.x, p.y - b.y) - Math.hypot(q.x - b.x, q.y - b.y))[0]!, 1) : [], extra = { kind: "nachtkreis", noTalk: true };
    s.assign(a, hill.length ? H.outside(hill, "exploring", (NACHT.to - h) * 60, T.sneak, T.circleDo.stars, extra) : H.inside(b, "talking", (NACHT.to - h) * 60, T.sneak, T.circleDo[c.kind], extra)); return true;
  }
  // ------------------------------------------------------------ smugglers
  /** outside the village towards a road out, on land that somebody knows, not under a tree */
  private hideout(c: { x: number; y: number }, e: { x: number; y: number }) {
    const s = this.s, W = s.map.width, wood = new Set(s.map.props.map((o) => `${Math.floor(o.x)},${Math.floor(o.y)}`)); for (let k = 0.55; k > 0.15; k -= 0.03) for (const q of s.neighbourTiles({ x: Math.round(c.x + (e.x - c.x) * k), y: Math.round(c.y + (e.y - c.y) * k) }, 2)) if (s.land.isKnown(q.y * W + q.x) && !wood.has(`${q.x},${q.y}`) && !s.tiles.plaza.some((p) => Math.hypot(p.x - q.x, p.y - q.y) < 6)) return q;
    return s.nearestWalkable(Math.round(c.x + (e.x - c.x) * 0.3), Math.round(c.y + (e.y - c.y) * 0.3));
  }
  private startRing(d: number) {
    const s = this.s, r = this.r, L = s.living().filter((a) => s.age(a) >= 18 && s.age(a) < 60 && this.about(a) && !["priest", "watchman", "teacher", "healer"].includes(a.info.job)).sort((p, q) => this.shady(q) - this.shady(p)).slice(0, 8); if (L.length < 3) return false; const M = r.shuffle(L).slice(0, r.int(2, 4)), e = r.chance(0.5) ? s.tiles.eastEdge : s.tiles.westEdge, c = s.entw.center(), p = this.hideout(c, e);
    this.ring = { ids: M.map((a) => a.info.id), since: d, next: d + r.int(2, 6), runs: 0, x: p.x, y: p.y }; this.rings++; return true;
  }
  private shady(a: Agent) { return -a.info.conscience + (a.coins < 25 ? 0.25 : 0) + a.numbness * 0.3 + (a.info.job === "merchant" ? 0.15 : 0) - (a.beliefs.Obrigkeit ?? 0) * 0.2; }
  private dailyRing(o: Ring, d: number, g: number) {
    const s = this.s, r = this.r; o.ids = o.ids.filter((id) => this.ag(id)); if (o.ids.length < 2) { this.endRing(d); return; } if (d <= o.next) return; o.next = d + r.int(...NACHT.run); if (s.krank.quarantine) return;
    if (r.chance(g * 0.4)) { const a = this.ag(r.pick(o.ids))!, w = s.living().find((x) => x.info.job === "watchman"), fine = Math.min(a.coins, 15); this.caught++; a.coins -= fine; s.treasury += fine; s.drama.addRep(a, -0.2); s.recht.offence(a); s.setEmotion(a, "shame", 0.8); s.remember(a, T.caughtMem); if (w) { s.drama.addRep(w, 0.08); w.coins += 2; } o.ids = o.ids.filter((id) => id !== a.info.id); s.addChron("conflict", T.caught(a.info.name, w?.info.name, fine), [a.info.id, ...(w ? [w.info.id] : [])], 0); if (o.ids.length < 2 || r.chance(0.5)) this.endRing(d); return; }
    o.runs++; this.smuggled++; const lost = Math.min(NACHT.toll, Math.max(0, s.treasury) * 0.05); s.treasury -= lost; for (const id of o.ids) this.ag(id)!.coins += NACHT.pay; for (const a of s.living()) if (r.chance(0.06)) s.life.addJoy(a, 0.02); s.story("nacht_schmuggel", 30, "misc", r.pick(T.runs), [], 0);
  }
  private endRing(d: number) { this.ring = undefined; this.quiet = d + NACHT.calm; }
  // ------------------------------------------------------------ burglars
  private burgle(): boolean {
    const s = this.s, r = this.r, V = s.living().filter((a) => s.age(a) >= 20 && a.coins > 60 && s.bById.get(a.info.homeId)?.kind === "house" && !s.entw.isVisitor(a)), L = s.living().filter((a) => s.age(a) >= 17 && s.age(a) < 60 && this.about(a) && a.coins < 40 && a.info.conscience < 0.55 && a.info.job !== "watchman"); if (!V.length || !L.length) return false; const v = r.weighted(V, (a) => Math.sqrt(a.coins)), T0 = L.filter((a) => a.info.homeId !== v.info.homeId); if (!T0.length) return false; const t = r.weighted(T0, (a) => 1.1 - a.info.conscience); this.last = s.dayAbs(); this.burglaries++;
    if (s.gefaehrten.guards(v.info.homeId) && r.chance(0.5)) { /* [Companions] */ s.addChron("conflict", T.barked(v.info.name), [v.info.id], 0); return true; } if (r.chance(this.guard())) { this.caught++; const w = s.living().find((x) => x.info.job === "watchman"); s.drama.addRep(t, -0.3); s.recht.offence(t); s.setEmotion(t, "shame", 0.9); s.setRel(v, t, (v.rel[t.info.id] ?? 0) - 0.4); if (w) s.drama.addRep(w, 0.1); s.drama.onDispute(t, v, 2, T.why); s.addChron("conflict", T.stopped(t.info.name, v.info.name, w?.info.name), [t.info.id, v.info.id], 0); return true; }
    const n = Math.round(Math.min(NACHT.take, v.coins * 0.2)); v.coins -= n; t.coins += n; t.numbness = clamp(t.numbness + 0.1); s.setEmotion(v, "fear", 0.8); s.life.addJoy(v, -0.05); s.remember(v, T.robbedMem); s.ordnung.open("theft", t, v); s.addChron("conflict", r.pick(T.burgled)(v.info.name, n), [v.info.id], 0); return true;
  }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.nacht_wache = { text: () => T.motion, lean: (a) => a.info.temperament.anxiety * 0.6 + (a.beliefs.Obrigkeit ?? 0) * 0.4 + (a.info.job === "watchman" ? 0.6 : 0) - (a.info.job === "merchant" ? 0.3 : 0) - (this.ring?.ids.includes(a.info.id) ? 0.3 : 0) - 0.15 + (s.treasury > 300 ? 0.1 : -0.2),
      apply: (_q, pass) => { const d = s.dayAbs(); if (pass) { s.treasury -= Math.min(60, Math.max(0, s.treasury)); this.extra = d + NACHT.extra; return T.motionYes; } if (this.ring) this.endRing(d); this.quiet = Math.max(this.quiet, d + NACHT.calm); s.treasury -= Math.min(40, Math.max(0, s.treasury) * 0.1); return T.motionNo; } };
  }
  god(ev: "burglary" | "quiet_night") {
    const s = this.s, d = s.dayAbs(); if (ev === "burglary") { if (!this.burgle()) s.addChron("conflict", T.rattle, [], 0); return; }
    if (this.ring) this.endRing(d); this.extra = Math.max(this.extra, d + 30); for (const a of s.living()) { a.needs.energy = Math.max(a.needs.energy, 0.8); s.life.addJoy(a, 0.02); if (this.r.chance(0.3)) s.setEmotion(a, "joy", 0.4); } s.addChron("festival", T.quietNight, [], 0);
  }
  notes(a: Agent): string[] { return [...(this.circle?.ids.includes(a.info.id) ? [T.noteCircle] : []), ...(this.ring?.ids.includes(a.info.id) ? [T.noteRing] : [])]; }
  /** whoever watches from above sees more than the village */
  view(): NightView {
    const d = this.s.dayAbs(), h = this.s.hour(), c = this.circle, o = this.ring, b = c && this.s.bById.get(this.ag(c.host)?.info.homeId ?? "");
    return { guard: Math.round(this.guard() * 100), extra: Math.max(0, this.extra - d), circles: this.circles, burglaries: this.burglaries, caught: this.caught, smuggled: this.smuggled, ...(c ? { circle: T.circle[c.kind], members: c.ids.length, ...(d === c.next && h >= NACHT.from && b ? { house: b.id } : {}) } : {}), ...(o ? { ring: o.ids.length, ...(d === o.next ? { run: { x: o.x, y: o.y } } : {}) } : {}) };
  }
}
