// [Scarecrows] Every spring the prettiest scarecrow of the year (server/vogelscheuche.ts, class Vogelscheuchen, sim.scheuchen). No building.
//  • From 30 people on, once every spring: in the morning up to nine households put up a scarecrow on the fields, at three they are judged. They stay until
//    autumn, and while they stand a little more seed stays in the ground.
//  • Hardship, gate "lookalike" (reife.ts): one of them looks so much like the elder that people greet it, ask it for advice and follow it. The council may
//    hang a sign round every neck. God mode: `wrong_elder` and `scarecrow_day`.
import type { ScareView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { alive } from "./amt.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/vogelscheuche.ts";

export const SCHEUCHE = { people: 30, from: 52, to: 84, end: 262, start: 7.5, judge: 15, close: 18.5, entries: 9, apart: 4, prize: 12, seed: 1.015, bad: 0.45, days: [6, 12] as const, safe: 0.1, cost: 20 };
interface Scare { id: string; name: string; at: [number, number]; look: number }
export interface ScheucheSave { v: 1; year: number; day?: number; list: Scare[]; win?: number; n: number; best?: string; twin?: { i: number; who: string; until: number }; twins: number; signs?: boolean }

export class Vogelscheuchen {
  private year = -1; /** the day of the contest */ day?: number; /** what stands on the fields */ list: Scare[] = []; win?: number; n = 0; best?: string; /** the one that is taken for somebody */ twin?: ScheucheSave["twin"]; twins = 0; signs = false; private force = false; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 1009 + 113 + Math.floor(this.s.T)); }
  save(): ScheucheSave { return { v: 1, year: this.year, day: this.day, list: this.list, win: this.win, n: this.n, best: this.best, twin: this.twin, twins: this.twins, signs: this.signs }; }
  load(d?: ScheucheSave) { this.year = d?.year ?? -1; this.day = d?.day; this.list = d?.list ?? []; this.win = d?.win; this.n = d?.n ?? 0; this.best = d?.best; this.twin = d?.twin; this.twins = d?.twins ?? 0; this.signs = d?.signs ?? false; this.reseed(); }
  mods(): Partial<Record<Lever, number>>[] { return this.list.length ? [{ feld: SCHEUCHE.seed }] : []; }
  today() { return this.day === this.s.dayAbs(); }
  private spot(q: Scare) { return this.s.neighbourTiles({ x: q.at[0], y: q.at[1] }, 1); }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(), doy = d % 360, y = Math.floor(d / 360); if (this.day !== undefined && this.day < d) this.day = undefined;
    if (this.list.length && (doy >= SCHEUCHE.end || doy < SCHEUCHE.from)) { this.list = []; this.win = undefined; this.twin = undefined; s.story("scheuche_weg", 200, "misc", s.chronist.say("scheuche_weg", T.away), [], 0); }
    // a field may have become something else
    const f = (q: Scare) => s.map.terrain[q.at[1] * s.map.width + q.at[0]] === "field"; if (this.list.some((q) => !f(q))) { const w = this.win !== undefined ? this.list[this.win] : undefined, t = this.twin ? this.list[this.twin.i] : undefined; this.list = this.list.filter(f); this.win = w && this.list.includes(w) ? this.list.indexOf(w) : undefined; if (this.twin) { if (t && this.list.includes(t)) this.twin.i = this.list.indexOf(t); else this.twin = undefined; } }
    if (this.twin && d >= this.twin.until) { const a = alive(s, this.twin.who); this.twin = undefined; if (a) { s.life.addJoy(a, 0.03); s.addChron("misc", s.chronist.say("scheuche_ende", T.over.map((q) => q(a.info.name))), [a.info.id], 0); } }
    if (s.reife.people() < SCHEUCHE.people || this.year === y || doy < SCHEUCHE.from || doy > SCHEUCHE.to || s.krank.quarantine || s.stormUntil > s.T || doy < SCHEUCHE.to && !r.chance(0.08)) return; this.call();
  }
  /** one from every household that has time, spread over the fields */
  private call(): boolean {
    const s = this.s, r = this.r, m = s.map, W = m.width, F = r.shuffle([...m.terrain.keys()].filter((i) => m.terrain[i] === "field" && s.land.isKnown(i))), at: [number, number][] = []; if (F.length < 6) return false; const c = s.tiles.plaza[0] ?? { x: 30, y: 30 };
    F.sort((a, b) => Math.hypot(a % W - c.x, ((a / W) | 0) - c.y) - Math.hypot(b % W - c.x, ((b / W) | 0) - c.y)); for (const i of F) { const x = i % W, y = (i / W) | 0; if (at.length >= SCHEUCHE.entries) break; if (at.some(([p, q]) => Math.hypot(p - x, q - y) < SCHEUCHE.apart) || !s.neighbourTiles({ x, y }, 1).length) continue; at.push([x, y]); }
    const homes = new Set<string>(), L = r.shuffle(s.living().filter((a) => s.age(a) >= 9 && s.age(a) < 78 && !s.entw.isVisitor(a) && !s.krank.of(a) && !a.inside?.startsWith("@"))).filter((a) => !homes.has(a.info.homeId) && homes.add(a.info.homeId)).slice(0, at.length); if (L.length < 3 || at.length < 3) return false;
    this.year = Math.floor(s.dayAbs() / 360); this.day = s.dayAbs(); this.win = undefined; this.twin = undefined; this.list = L.map((a, i) => ({ id: a.info.id, name: a.info.name, at: at[i]!, look: (i * 5 + r.int(0, 2)) % 7 })); s.addChron("festival", s.chronist.say("scheuche_heute", T.today.map((f) => f(L[0]!.info.name, L[1]!.info.name, L.length))), L.slice(0, 2).map((a) => a.info.id), 0); return true;
  }
  tick() { const s = this.s; if (this.today() && this.win === undefined && s.hour() >= SCHEUCHE.judge && this.list.length) this.judge(); }
  private judge() {
    const s = this.s, r = this.r, q = r.weighted(this.list, (x) => { const a = alive(s, x.id); return 0.2 + (a?.info.temperament.curiosity ?? 0) * 0.6 + (["weaver", "carpenter"].includes(a?.info.job ?? "") ? 0.4 : 0); }), a = alive(s, q.id); this.win = this.list.indexOf(q); this.n++; this.best = q.name; if (a) { const p = Math.min(Math.max(0, s.treasury), SCHEUCHE.prize); s.treasury -= p; a.coins += p; s.life.addJoy(a, 0.1); s.drama.addRep(a, 0.04); }
    s.addChron("festival", s.chronist.say(`scheuche_sieg${q.look}`, T.won.map((f) => f(q.name, T.look[q.look]!))), a ? [a.info.id] : [], 0); for (const x of s.living()) if (x.task?.kind === "scheuchschau") s.life.addJoy(x, 0.012);
    const lv = this.force ? 1 : s.reife.level("lookalike") * (this.signs ? SCHEUCHE.safe : 1); if (lv > 0 && (this.force || r.chance(SCHEUCHE.bad * lv))) this.mistake(); this.force = false;
  }
  // ------------------------------------------------------------ hardship
  private mistake(): boolean {
    const s = this.s, r = this.r, L = s.living().filter((a) => s.age(a) > 18 && !s.entw.isVisitor(a) && !a.inside?.startsWith("@")), a = L.find((x) => x.info.job === "elder") ?? [...L].sort((p, q) => s.age(q) - s.age(p))[0]; if (!a || !this.list.length || this.twin) return false; const i = r.int(0, this.list.length - 1); this.twin = { i, who: a.info.id, until: s.dayAbs() + r.int(...SCHEUCHE.days) }; this.twins++; s.setEmotion(a, "shame", 0.6); s.life.addJoy(a, -0.05);
    s.addChron("event", s.chronist.say("scheuche_doppel", T.twin.map((f) => f(a.info.name, this.list[i]!.name))), [a.info.id, this.list[i]!.id], 0); if (!this.signs && !s.drama.hasMotion("scheuche_schild")) s.drama.motion({ kind: "ext", ext: "scheuche_schild", prio: 3 }); return true;
  }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.scheuche_schild = { text: () => T.motion(SCHEUCHE.cost), lean: (a) => a.info.conscience * 0.5 + (this.twin?.who === a.info.id ? 0.5 : 0) - a.info.temperament.curiosity * 0.2 + (s.treasury > 60 ? 0.1 : -0.3), apply: (_q, pass) => { if (!pass || s.treasury < SCHEUCHE.cost) return T.motionNo; s.treasury -= SCHEUCHE.cost; this.signs = true; this.twin = undefined; return T.motionYes; } };
  }
  /** sim.decide, before work: straw in the morning, a walk along the fields in the afternoon, a chat with the wrong elder */
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, h = s.hour(); if (!this.list.length || s.krank.of(a) || s.entw.isVisitor(a) || s.stormUntil > s.T || h < SCHEUCHE.start || h > SCHEUCHE.close) return false; const { outside } = s.taskHelpers(a), near = (L: { x: number; y: number }[], d: number) => !!L.length && Math.hypot(L[0]!.x - a.x, L[0]!.y - a.y) < d;
    if (this.today()) {
      const mine = this.list.find((q) => q.id === a.info.id); if (mine && h < SCHEUCHE.judge - 0.5) { s.assign(a, outside(this.spot(mine), "working", Math.max(15, (SCHEUCHE.judge - h) * 60), T.workWalk, r.pick(T.work), { kind: "scheuche", carryWalk: "tools" })); return true; }
      if (h < SCHEUCHE.judge - 1.5 || s.age(a) < 4 || !r.chance(0.3)) return false; const L = this.spot(r.pick(this.list)); if (!near(L, 45) || s.living().filter((x) => x.task?.kind === "scheuchschau").length >= 30) return false; s.assign(a, outside(L, "idle", r.range(20, 45), T.watchWalk, r.pick(T.watch), { kind: "scheuchschau", onDone: (x) => { x.needs.social = clamp(x.needs.social - 0.25); } })); return true;
    }
    const t = this.twin; if (!t || t.who === a.info.id || s.age(a) < 10 || !r.chance(0.05) || s.living().filter((x) => x.task?.kind === "strohrat").length >= 4) return false; const L = this.spot(this.list[t.i]!), e = alive(s, t.who); if (!e || !near(L, 35)) return false;
    s.assign(a, outside(L, "talking", r.range(10, 25), T.askWalk(e.info.name), r.pick(T.ask), { kind: "strohrat", onDone: (x) => { x.needs.social = clamp(x.needs.social - 0.3); s.life.addJoy(x, 0.012); } })); return true;
  }
  god(ev: "wrong_elder" | "scarecrow_day") {
    const s = this.s; if (ev === "wrong_elder") { if (this.today() && this.win === undefined) { this.force = true; s.addChron("event", T.hat, [], 0); } else if (!this.mistake()) s.addChron("event", T.coat, [], 0); return; }
    if (this.today() || s.hour() > 11 || !this.call()) { for (const x of s.living()) s.life.addJoy(x, 0.02); s.addChron("festival", T.straw, [], 0); }
  }
  view(): ScareView | undefined {
    if (!this.list.length && !this.n) return undefined; const s = this.s, doy = s.dayAbs() % 360, t = this.twin; return { n: this.n, ...(this.list.length ? { list: this.list.map((q) => [...q.at, q.look] as [number, number, number]) } : {}), ...(this.win !== undefined ? { win: this.win } : {}), ...(this.today() && s.hour() < SCHEUCHE.close ? { on: (this.win === undefined ? 1 : 2) as 1 | 2 } : {}), ...(t ? { twin: t.i, as: alive(s, t.who)?.info.name } : {}), ...(this.best ? { best: this.best } : {}), ...(this.year !== Math.floor(s.dayAbs() / 360) && doy < SCHEUCHE.from ? { next: SCHEUCHE.from - doy } : {}), ...(this.signs ? { signs: true as const } : {}), ...(this.twins ? { twins: this.twins } : {}) };
  }
}
