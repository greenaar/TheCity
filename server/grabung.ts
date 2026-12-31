// [Beneath] An older settlement under the grass (server/grabung.ts, class Grabung, sim.grabung).
//  • One day somebody hits a wall that nobody built. Curious people dig in their free time; bit by bit walls, coins, graves and clay tablets
//    in a lost script come to light. The deeper the dig, the more of the ground plan can be seen on the map.
//  • The tablets are read slowly, faster with a teacher, scholars or a university. In five chapters they tell what became of the people:
//    one of three fates, different in every world. Whoever knows the end looks at the village with other eyes.
//  • Hardship, gate "curse" (reife.ts): grave robbers at night, and people who blame every misfortune on the opened graves. The council may close the dig.
import type { RuinView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { freeSpot } from "./platz.ts";
import { Rng } from "./rng.ts";
import { T } from "./text/grabung.ts";

export const GRABUNG = { people: 45, day: 60, chance: 0.02, w: 6, h: 5, work: 150000, most: 4, read: 0.2, robber: 0.005, fear: 0.006, pause: 60, reward: 90 };
/** what comes to light, at how many percent */
export const FINDS = [["wall", 6], ["pots", 14], ["tablet", 22], ["coins", 32], ["tablet", 42], ["grave", 52], ["mosaic", 62], ["tablet", 72], ["bell", 82], ["tablet", 92], ["door", 100]] as const;
export type FindKind = (typeof FINDS)[number][0];
export const FATES = ["flood", "quarrel", "leaving"] as const;
interface Site { x: number; y: number; since: number; by: string; done: number; found: number; name: number; fate: number; read: number; told: number; robbed: number; closed?: true; dread: number }
export interface GrabungSave { v: 1; site?: Site; last: number; shut: number }

export class Grabung {
  site?: Site; private last = -999; /** the council has closed the dig until this day */ private shut = 0; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 367 + 13 + Math.floor(this.s.T)); }
  save(): GrabungSave { return { v: 1, site: this.site, last: this.last, shut: this.shut }; }
  load(d?: GrabungSave) { this.site = d?.site; this.last = d?.last ?? -999; this.shut = d?.shut ?? 0; this.reseed(); }
  /** nobody builds or ploughs here */
  at(x: number, y: number) { const o = this.site; return !!o && x >= o.x - 1 && y >= o.y - 1 && x <= o.x + GRABUNG.w && y <= o.y + GRABUNG.h; }
  keep(): [number, number, number, number] | undefined { const o = this.site; return o && [o.x - 1, o.y - 1, GRABUNG.w + 2, GRABUNG.h + 2]; }
  private pct(o: Site) { return Math.min(100, (o.done / GRABUNG.work) * 100); }
  private tablets(o: Site) { return FINDS.slice(0, o.found).filter(([k]) => k === "tablet").length; }
  private open() { return !!this.site && this.s.dayAbs() >= this.shut; }
  mods(): Partial<Record<Lever, number>>[] { const o = this.site; return o && o.told >= 5 ? [{ forschung: 1.05, laune: 0.004 }] : []; }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(), o = this.site;
    if (!o) { if (d >= GRABUNG.day && s.reife.people() >= GRABUNG.people && s.season() !== "winter" && r.chance(GRABUNG.chance)) this.discover(); return; }
    if (this.shut && d >= this.shut) { this.shut = 0; delete o.closed; s.addChron("event", T.reopened(T.places[o.name]!), [], 0); }
    this.readOn(o); const lv = s.reife.level("curse"); if (lv <= 0 || !this.open() || d - this.last < GRABUNG.pause) return;
    if (o.found >= 6 && this.pct(o) < 100 && r.chance(GRABUNG.robber * lv * (1.1 - s.nacht.guard()))) this.rob(o); else if (o.found >= 6 && o.told < 5 && r.chance(GRABUNG.fear * lv)) this.dread(o);
  }
  /** a wall that nobody built */
  discover(): boolean {
    const s = this.s, r = this.r, c = s.entw.center(), old = s.land.places.filter((p) => p.kind === "ruins" && p.found !== undefined && !p.hazard && Math.hypot(p.x - c.x, p.y - c.y) < 60)[0], q = (old && freeSpot(s, GRABUNG.w, GRABUNG.h, old, 0, 9)) || freeSpot(s, GRABUNG.w, GRABUNG.h, c, 11, 34, () => r.range(0, 3)); if (!q) return false;
    const L = s.living().filter((a) => s.age(a) >= 12 && !a.inside?.startsWith("@") && !s.entw.isVisitor(a)), J = L.filter((a) => ["farmer", "explorer", "shepherd", "forester"].includes(a.info.job)), a = r.pick(J.length ? J : L); if (!a) return false;
    this.site = { x: q.x, y: q.y, since: s.dayAbs(), by: a.info.name, done: GRABUNG.work * 0.02, found: 0, name: r.int(0, T.places.length - 1), fate: r.int(0, FATES.length - 1), read: 0, told: 0, robbed: 0, dread: 0 };
    s.map.props = s.map.props.filter((p) => !this.at(Math.floor(p.x), Math.floor(p.y))); s.outbox.push(s.initMsg()); s.setEmotion(a, "curious", 0.9); s.drama.addRep(a, 0.08); s.remember(a, T.foundMem); s.addChron("discovery", T.found(a.info.name, T.places[this.site.name]!), [a.info.id], 0); return true;
  }
  /** sim.decide, free time: off to the dig */
  freeTime(a: Agent): boolean {
    const s = this.s, o = this.site, h = s.hour(); if (!o || !this.open() || this.pct(o) >= 100 || h < 8 || h > 18 || s.season() === "winter" || s.age(a) < 10 || s.age(a) > 68 || s.entw.isVisitor(a) || s.krank.quarantine) return false; const c = a.info.temperament.curiosity;
    if (!this.r.chance(0.03 + c * 0.14 + (["teacher", "scholar", "explorer"].includes(a.info.job) ? 0.15 : 0) - a.info.temperament.anxiety * (0.03 + o.dread * 0.1)) || s.living().filter((x) => x.task?.kind === "grabung").length >= GRABUNG.most) return false;
    const L = s.neighbourTiles({ x: o.x + 3, y: o.y + 2 }, 2), dur = this.r.range(60, 130); s.assign(a, s.taskHelpers(a).outside(L, "working", dur, T.walk, this.r.pick(T.dig), { kind: "grabung", carryDo: "tools", onDone: (x) => { const q = this.site; if (!q || !x.alive) return; q.done += dur * (s.entw.law("fundschichten") ? 1.35 : 1) * (0.8 + c * 0.4) * (x.info.job === "scholar" || x.info.job === "teacher" ? 1.3 : 1); s.know.observe(x, 1); x.needs.curiosity = Math.max(0, x.needs.curiosity - 0.3); s.life.addJoy(x, 0.006); this.unearth(q, x); } })); return true;
  }
  private unearth(o: Site, a: Agent) {
    const s = this.s; while (o.found < FINDS.length && this.pct(o) >= FINDS[o.found]![1]) {
      const [k] = FINDS[o.found]!; o.found++; const n = this.tablets(o); s.drama.addRep(a, 0.04); s.setEmotion(a, k === "grave" ? "fear" : "joy", 0.7); s.remember(a, T.findMem[k]); if (k === "coins") s.treasury += GRABUNG.reward; if (k === "door") s.entw.inspire(); if (k === "mosaic" || k === "bell") for (const x of s.living()) if (this.r.chance(0.3)) s.life.addJoy(x, 0.02);
      s.addChron("discovery", k === "tablet" ? T.tablet[n - 1]!(a.info.name) : T.find[k](a.info.name, GRABUNG.reward), [a.info.id], 0);
    }
  }
  /** the tablets: signs, words, sentences */
  private readOn(o: Site) {
    const s = this.s, n = this.tablets(o); if (!n || o.told >= 5 || (o.closed && this.r.chance(0.5))) return; const L = s.living().filter((a) => ["teacher", "scholar", "monk"].includes(a.info.job)), cur = s.living().filter((a) => s.age(a) >= 14 && a.info.temperament.curiosity > 0.75).length; o.read = Math.min(n * 25, o.read + GRABUNG.read * (0.4 + Math.min(4, L.length) * 0.3 + Math.min(6, cur) * 0.05 + (s.denker.house() ? 0.6 : 0) + (s.entw.built.buecherei ? 0.2 : 0)));
    while (o.told < 5 && o.read >= (o.told + 1) * 20) { const a = (L.length ? L : s.living().filter((x) => s.age(x) >= 14)).sort((p, q) => q.info.temperament.curiosity - p.info.temperament.curiosity)[0], end = o.told === 4; s.addChron(end ? "festival" : "discovery", T.chapterHead(a?.info.name ?? "", o.told + 1) + T.story[FATES[o.fate]!][o.told]!(T.places[o.name]!), a ? [a.info.id] : [], 0); o.told++; if (a) { s.drama.addRep(a, 0.06); s.life.addJoy(a, 0.06); } if (end) { o.dread = 0; s.entw.inspire(); for (const x of s.living()) if (s.age(x) > 5) { s.life.addJoy(x, 0.03); if (this.r.chance(0.2)) s.remember(x, T.endMem[FATES[o.fate]!]); } } }
  }
  // ------------------------------------------------------------ hardship
  private rob(o: Site) { const s = this.s, r = this.r; this.last = s.dayAbs(); o.robbed++; o.done = Math.max(GRABUNG.work * (FINDS[o.found - 1]![1] / 100), o.done - GRABUNG.work * 0.04); for (const a of s.living()) if (r.chance(0.3)) s.setEmotion(a, r.chance(0.5) ? "anger" : "fear", 0.5); const w = s.living().find((a) => a.info.job === "watchman"); s.addChron("conflict", T.robbed(T.places[o.name]!, w?.info.name), w ? [w.info.id] : [], 0); if (r.chance(0.5)) this.dread(o); }
  private dread(o: Site) {
    const s = this.s, r = this.r; this.last = s.dayAbs(); o.dread = Math.min(1, o.dread + 0.35); const F = s.living().filter((a) => s.age(a) >= 12 && a.info.temperament.anxiety > 0.45), a = F.length ? r.pick(F) : undefined; for (const x of F) { s.setEmotion(x, "fear", 0.6); s.life.addJoy(x, -0.02); } if (a) s.remember(a, T.dreadMem); s.addChron("event", r.pick(T.curse)(a?.info.name ?? T.somebody), a ? [a.info.id] : [], 0);
    if (!s.drama.hasMotion("grabung_schluss")) s.drama.motion({ kind: "ext", ext: "grabung_schluss", prio: 4 });
  }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.grabung_schluss = { text: () => T.motion(T.places[this.site?.name ?? 0]!), lean: (a) => a.info.temperament.anxiety * 0.8 + (a.info.job === "priest" ? 0.3 : 0) + Math.max(0, a.beliefs.Glaube ?? 0) * 0.2 - a.info.temperament.curiosity * 0.8 - 0.05,
      apply: (_q, pass) => { const o = this.site; if (!o) return ""; if (!pass) { o.dread *= 0.5; return T.motionNo; } o.closed = true; o.dread = 0; this.shut = s.dayAbs() + 180; return T.motionYes; } };
  }
  god(ev: "old_curse" | "golden_find") {
    const s = this.s; if (ev === "old_curse") { if (this.site) this.dread(this.site); else { for (const a of s.living()) if (a.info.temperament.anxiety > 0.5) s.setEmotion(a, "fear", 0.6); s.addChron("event", T.noise, [], 0); } return; }
    if (!this.site) this.discover(); const o = this.site; this.shut = 0; s.treasury += 60; if (!o) { s.addChron("festival", T.potOfGold(60), [], 0); return; } delete o.closed; o.dread = 0; o.done = Math.min(GRABUNG.work, o.done + GRABUNG.work * 0.15); const a = s.living().filter((x) => s.age(x) >= 12).sort((p, q) => q.info.temperament.curiosity - p.info.temperament.curiosity)[0]; if (a) this.unearth(o, a); for (const x of s.living()) if (this.r.chance(0.4)) { s.life.addJoy(x, 0.03); s.setEmotion(x, "joy", 0.6); } s.addChron("festival", T.gold(T.places[o.name]!, 60), a ? [a.info.id] : [], 0);
  }
  notes(a: Agent): string[] { return this.site?.by === a.info.name ? [T.note(T.places[this.site.name]!)] : []; }
  view(): RuinView | undefined {
    const o = this.site; if (!o) return undefined; const n = this.tablets(o); return { name: T.places[o.name]!, x: o.x, y: o.y, w: GRABUNG.w, h: GRABUNG.h, by: o.by, pct: Math.floor(this.pct(o)), finds: FINDS.slice(0, o.found).map(([k]) => k), tablets: n, read: Math.round(o.read), chapters: Array.from({ length: o.told }, (_, i) => T.story[FATES[o.fate]!][i]!(T.places[o.name]!)), robbed: o.robbed, dread: Math.round(o.dread * 100), ...(o.closed ? { closed: Math.max(0, this.shut - this.s.dayAbs()) } : {}) };
  }
}
