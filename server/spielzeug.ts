// [Toys] The toy maker and the puppet stage (server/spielzeug.ts, class Spielzeug, sim.spielzeug).
//  • Project `spielzeug` (55 people): somebody carves animals on wheels, dolls and spinning tops. Every child gets one, drags it through the village, and gives
//    it to a smaller one when it has grown up.
//  • On Sunday afternoons there is a puppet stage on the square. It makes fun of real people, out of the chronicle.
//  • Hardship, gate "toys" (reife.ts): somebody recognises themselves and is deeply offended. The council may ask the stage to ask first. God mode:
//    `insulted_guest` and `toy_day`.
import type { ToyView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { alive, choose } from "./amt.ts";
import { Rng } from "./rng.ts";
import { T } from "./text/spielzeug.ts";

export const SPIELZEUG = { every: 2, from: 3, to: 13, price: 2, show: [15, 16.8] as const, seats: 30, cross: 0.09, pause: 35, safe: 0.2, pull: 16 };
interface Toy { id: string; k: number; day: number; of?: string }
export interface SpielzeugSave { v: 1; who?: string; toys: Toy[]; made: number; passed: number; shows: number; show?: { day: number; x: number; y: number; hero?: string; saw: string[] }; upset: number; ask?: boolean; last: number }

export class Spielzeug {
  who?: string; toys: Toy[] = []; made = 0; /** given on to a smaller child */ passed = 0; shows = 0; show?: SpielzeugSave["show"]; upset = 0; ask = false; private last = -999; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 643 + 167 + Math.floor(this.s.T)); }
  save(): SpielzeugSave { return { v: 1, who: this.who, toys: this.toys, made: this.made, passed: this.passed, shows: this.shows, show: this.show, upset: this.upset, ask: this.ask, last: this.last }; }
  load(d?: SpielzeugSave) { this.who = d?.who; this.toys = d?.toys ?? []; this.made = d?.made ?? 0; this.passed = d?.passed ?? 0; this.shows = d?.shows ?? 0; this.show = d?.show; this.upset = d?.upset ?? 0; this.ask = d?.ask ?? false; this.last = d?.last ?? -999; this.reseed(); }
  house() { return this.s.buildings.find((b) => b.kind === "spielzeug" && b.construction === undefined); }
  mods(): Partial<Record<Lever, number>>[] { return this.house() && alive(this.s, this.who) ? [{ laune: 0.003, kinder: 0.99 }] : []; }
  private on() { const h = this.s.hour(); return !!this.show && alive(this.s, this.who)?.task?.kind === "puppenspiel" && this.show.day === this.s.dayAbs() && h >= SPIELZEUG.show[0] && h < SPIELZEUG.show[1]; }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(); if (!this.house()) return; let a = alive(s, this.who); if (a && s.age(a) > 76) a = undefined; const o = this.show; if (o && o.day < d) { this.show = undefined; this.after(o); }
    if (!a) { a = choose(s, r, (x) => x.info.temperament.curiosity * 0.4 + x.info.temperament.sociability * 0.2, ["carpenter", "woodcutter"], [18, 70]); if (!a) return; const was = this.who; this.who = a.info.id; s.life.addJoy(a, 0.1); s.addChron("event", (was ? T.heir : T.first)(a.info.name), [a.info.id], 0); }
    // whoever is too old for it gives it to a smaller one
    const need = () => s.living().filter((x) => s.age(x) >= SPIELZEUG.from && s.age(x) < SPIELZEUG.to - 2 && !s.entw.isVisitor(x) && !this.toys.some((t) => t.id === x.info.id));
    for (const t of [...this.toys]) { const k = alive(s, t.id); if (k && s.age(k) < SPIELZEUG.to) continue; const N = need(), to = N.length ? r.weighted(N, (x) => (k ? 0.2 + Math.max(0, k.rel[x.info.id] ?? 0) + (x.info.parents.some((p) => k.info.parents.includes(p)) ? 2 : 0) : 1)) : undefined; if (!to) { if (!k) this.toys.splice(this.toys.indexOf(t), 1); continue; } this.passed++; const from = s.agents.get(t.id)?.info.name; t.of ??= from; t.id = to.info.id; s.life.addJoy(to, 0.06); if (k) { s.setRel(to, k, (to.rel[k.info.id] ?? 0) + 0.1); s.remember(to, T.giftMem(from ?? "?", T.toys[t.k]!)); } if (from) s.story("spielzeug_erbe", 20, "misc", s.chronist.say("toy_passed", T.passed.map((f) => f(from, to.info.name, T.toys[t.k]!))), [to.info.id], 0); }
    if (d % SPIELZEUG.every === 0) { const N = need(); if (N.length) { const k = r.pick(N), t = r.int(0, T.toys.length - 1); this.made++; this.toys.push({ id: k.info.id, k: t, day: d }); s.life.addJoy(k, 0.08); const p = k.info.parents.map((x) => alive(s, x)).find((x) => !!x && x.coins > 6); if (p) { p.coins -= SPIELZEUG.price; a.coins += SPIELZEUG.price; } s.story("spielzeug", 25, "misc", s.chronist.say("toy_new", T.gets.map((f) => f(k.info.name, T.toys[t]!, a!.info.name))), [k.info.id], 0); } }
    a.coins += 0.4; if (s.isSunday() && !this.show && s.season() !== "winter" && s.stormUntil <= s.T && !s.krank.quarantine) { const c = s.tiles.plaza[0] ?? { x: 26, y: 22 }, P = s.neighbourTiles(c, 4).filter((p) => !s.blocked[p.y * s.map.width + p.x] && Math.hypot(p.x - c.x, p.y - c.y) > 2 && !s.tram.path.some((q) => Math.abs(q.x - p.x) + Math.abs(q.y - p.y) < 2)), p = P.length ? r.pick(P) : c, h = this.hero(); this.show = { day: d, x: p.x, y: p.y, saw: [], ...(h ? { hero: h.info.id } : {}) }; }
  }
  /** somebody the chronicle has written about lately */
  private hero(): Agent | undefined { const s = this.s, L = [...new Set(s.chronicle.slice(-60).flatMap((c) => (c.kind === "death" ? [] : c.agentIds?.slice(0, 1) ?? [])))].map((id) => alive(s, id)).filter((a): a is Agent => !!a && s.age(a) >= 18 && a.info.id !== this.who && !s.entw.isVisitor(a)); return L.length ? this.r.pick(L) : undefined; }
  private after(o: NonNullable<SpielzeugSave["show"]>) {
    const s = this.s, r = this.r, d = s.dayAbs(), h = alive(s, o.hero); if (o.saw.length < 3) return; this.shows++; const lv = s.reife.level("toys") * (this.ask ? SPIELZEUG.safe : 1); if (h && lv > 0 && d - this.last > SPIELZEUG.pause && r.chance(SPIELZEUG.cross * lv * (0.5 + h.info.temperament.stubbornness))) { this.offend(h); return; }
    s.story("puppen", 14, "event", s.chronist.say(h ? "puppet_hero" : "puppet", (h ? T.shown : T.plain).map((f) => f(h?.info.name ?? "", o.saw.length))), h ? [h.info.id] : [], 0);
  }
  // ------------------------------------------------------------ hardship
  private offend(h: Agent) { const s = this.s, a = alive(s, this.who); this.last = s.dayAbs(); this.upset++; s.setEmotion(h, "anger", 0.9); s.life.addJoy(h, -0.08); if (a) { s.setRel(h, a, (h.rel[a.info.id] ?? 0) - 0.4); s.setRel(a, h, (a.rel[h.info.id] ?? 0) - 0.15); s.drama.addRep(a, -0.03); s.drama.addRep(h, -0.03); } s.addChron("conflict", s.chronist.say("puppet_cross", T.cross.map((f) => f(h.info.name, a?.info.name ?? "?"))), [h.info.id, ...(a ? [a.info.id] : [])], 0); if (!this.ask && !s.drama.hasMotion("puppen_frage")) s.drama.motion({ kind: "ext", ext: "puppen_frage", prio: 4 }); }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true;
    this.s.drama.extMotions.puppen_frage = { text: () => T.motion, lean: (a) => a.info.temperament.anxiety * 0.4 + (a.beliefs.Obrigkeit ?? 0) * 0.3 - a.info.temperament.sociability * 0.3 - (a.info.id === this.who ? 0.8 : 0), apply: (_q, pass) => { if (!pass) return T.motionNo; this.ask = true; return T.motionYes; } };
  }
  private play(a: Agent, o: { x: number; y: number }) { const s = this.s; s.assign(a, s.taskHelpers(a).outside([{ x: o.x, y: o.y }], "working", (SPIELZEUG.show[1] - s.hour()) * 60, T.stageWalk, this.r.pick(T.play), { kind: "puppenspiel", noTalk: true })); }
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, b = this.house(), h = s.hour(), o = this.show, me = a.info.id === this.who; if (!b || s.entw.isVisitor(a) || s.krank.of(a)) return false; const { inside, outside } = s.taskHelpers(a);
    if (o && o.day === s.dayAbs() && h >= SPIELZEUG.show[0] - (me ? 0.5 : 0.3) && h < SPIELZEUG.show[1] - 0.4) { if (me) { this.play(a, o); return true; }
      const m = alive(s, this.who); if (m && m.task?.kind !== "puppenspiel" && !s.krank.of(m) && m.task?.kind !== "sleep" && !m.inside?.startsWith("@")) this.play(m, o); if (m?.task?.kind !== "puppenspiel") return false; // the audience fetches whoever forgot the time
      if (s.age(a) < 3 || o.saw.includes(a.info.id) || !r.chance(s.age(a) < 14 ? 0.8 : 0.25) || s.living().filter((x) => x.task?.kind === "puppen").length >= SPIELZEUG.seats) return false; s.assign(a, outside(s.neighbourTiles({ x: o.x, y: o.y + 1 }, 1).filter((p) => p.y > o.y), "idle", (SPIELZEUG.show[1] - h) * 60, T.walk, r.pick(T.watch), { kind: "puppen", onDone: (x) => { if (!o.saw.includes(x.info.id)) o.saw.push(x.info.id); s.life.addJoy(x, s.age(x) < 14 ? 0.04 : 0.015); x.needs.social = Math.max(0, x.needs.social - 0.3); x.needs.curiosity = Math.max(0, x.needs.curiosity - 0.3); } })); return true; }
    if (me && h >= 8 && h < 18 && r.chance(0.6)) { s.assign(a, inside(b, "working", r.range(70, 140), T.workWalk, r.pick(T.work), { kind: "schnitzen" })); return true; } return false;
  }
  god(ev: "insulted_guest" | "toy_day") { const s = this.s; if (ev === "insulted_guest") { const h = this.hero(); if (this.house() && h) this.offend(h); else s.addChron("event", T.sock, [], 0); return; } s.treasury += 20; for (const a of s.living()) s.life.addJoy(a, s.age(a) < 14 ? 0.1 : 0.02); if (this.house()) for (const k of s.living().filter((x) => s.age(x) >= SPIELZEUG.from && s.age(x) < SPIELZEUG.to - 2 && !this.toys.some((t) => t.id === x.info.id)).slice(0, 12)) { this.made++; this.toys.push({ id: k.info.id, k: this.r.int(0, T.toys.length - 1), day: s.dayAbs() }); } s.addChron("festival", T.day, [], 0); }
  notes(a: Agent): string[] { if (a.info.id === this.who) return [T.note]; const t = this.toys.find((x) => x.id === a.info.id); return t ? [t.of ? T.noteOf(T.toys[t.k]!, t.of) : T.noteToy(T.toys[t.k]!)] : []; }
  view(): ToyView | undefined { if (!this.house()) return undefined; const s = this.s, a = alive(s, this.who), o = this.show, on = this.on(), h = alive(s, o?.hero); return { ...(a ? { who: a.info.name } : {}), made: this.made, kids: this.toys.length, passed: this.passed, shows: this.shows, pull: this.toys.slice(0, SPIELZEUG.pull).map((t) => [t.id, t.k] as [string, number]), ...(on ? { on: { x: o!.x, y: o!.y } } : {}), ...(on && h ? { hero: h.info.name } : {}), ...(this.ask ? { ask: true as const } : {}), ...(this.upset ? { upset: this.upset } : {}) }; }
}
