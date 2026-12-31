// [Lending library] Two weeks, and please no jam (server/leihbuch.ts, class Leihbuch, sim.leihbuch).
//  • From 65 people on, with a school: a cart full of books in front of it. Once the council has built the big library (paper), the cart moves there.
//  • People borrow one book at a time, read it at home or on the square, and now and then a book changes something: a new hobby, a new opinion about herons.
//  • Hardship, gate "book" (reife.ts): in a novel somebody recognises themselves, and so does everybody else. The council may have a cupboard with a lock. God mode:
//    `scandal_novel` and `reading_fever`.
import type { BooksView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { alive, choose } from "./amt.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/leihbuch.ts";

export const BUCH = { people: 65, open: [8.5, 18.5] as const, most: 45, reads: 4, due: 21, scold: 12, hobby: 0.14, bad: 0.02, pause: 60, cost: 45, safe: 0.15 };
interface Loan { t: number; from: number; read: number; told?: boolean }
export interface LeihSave { v: 1; on?: boolean; who?: string; loans: Record<string, Loan>; read: number; top: Record<string, number>; lost: number; scandals: number; safe?: boolean; last: number }

export class Leihbuch {
  on = false; who?: string; /** reader → book */ loans: Record<string, Loan> = {}; /** books read to the end */ read = 0; /** title → readers */ top: Record<string, number> = {}; lost = 0; scandals = 0; safe = false; private last = -999; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 769 + 271 + Math.floor(this.s.T)); }
  save(): LeihSave { return { v: 1, on: this.on, who: this.who, loans: this.loans, read: this.read, top: this.top, lost: this.lost, scandals: this.scandals, safe: this.safe, last: this.last }; }
  load(d?: LeihSave) { this.on = d?.on ?? false; this.who = d?.who; this.loans = d?.loans ?? {}; this.read = d?.read ?? 0; this.top = d?.top ?? {}; this.lost = d?.lost ?? 0; this.scandals = d?.scandals ?? 0; this.safe = d?.safe ?? false; this.last = d?.last ?? -999; this.reseed(); }
  house() { const B = this.s.buildings, f = (k: string) => B.find((b) => b.kind === k && b.construction === undefined); return f("buecherei") ?? f("schulhaus") ?? f("school"); }
  mods(): Partial<Record<Lever, number>>[] { return this.on && this.read > 5 ? [{ lehre: 1.03, laune: 0.002 }] : []; }
  private title(i: number) { return T.title[i % T.title.length]!; }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(), b = this.house(); if (!b) return;
    if (!this.on) { if (s.reife.people() < BUCH.people || !r.chance(0.08)) return; this.on = true; }
    if (!alive(s, this.who)) { const a = choose(s, r, (x) => x.info.conscience * 0.5 + (1 - x.info.temperament.sociability) * 0.3, ["scholar", "merchant"], [20, 72]); if (!a) return; const was = this.who; this.who = a.info.id; s.life.addJoy(a, 0.08); s.addChron("event", (was ? T.heir : T.first)(a.info.name), [a.info.id], 0); }
    const w = alive(s, this.who)!; let scold: { a: Agent; l: Loan } | undefined; for (const [id, l] of Object.entries(this.loans)) { const a = alive(s, id); if (!a) { delete this.loans[id]; this.lost++; continue; } if (d - l.from > BUCH.due && !l.told) scold ??= { a, l }; if (d - l.from > BUCH.due * 3) { delete this.loans[id]; this.lost++; if (a.coins > 4) { a.coins -= 2; s.treasury += 2; } } }
    if (scold) { const { a, l } = scold; l.told = true; s.setRel(w, a, (w.rel[a.info.id] ?? 0) - 0.05); s.story("buch_spaet", BUCH.scold, "misc", s.chronist.say("book_late", T.late.map((f) => f(w.info.name, a.info.name, this.title(l.t)))), [w.info.id, a.info.id], 0); }
    const lv = s.reife.level("book") * (this.safe ? BUCH.safe : 1); if (lv > 0 && this.read > 8 && d - this.last > BUCH.pause && r.chance(BUCH.bad * lv)) this.scandal();
  }
  private finish(a: Agent, l: Loan) { const s = this.s, r = this.r, n = this.title(l.t); delete this.loans[a.info.id]; this.read++; this.top[l.t] = (this.top[l.t] ?? 0) + 1; s.life.addJoy(a, 0.02); a.needs.curiosity = clamp(a.needs.curiosity - 0.4); if (r.chance(BUCH.hobby)) { s.life.addJoy(a, 0.03); s.remember(a, T.mem(n)); s.story("buch_hobby", 9, "misc", s.chronist.say("book_hobby", T.hobby.map((f) => f(a.info.name, n))), [a.info.id], 0); } }
  // ------------------------------------------------------------ hardship
  private scandal() { const s = this.s, r = this.r, L = s.living().filter((a) => s.age(a) >= 25 && !s.entw.isVisitor(a)); if (!L.length) return; const a = r.weighted(L, (x) => 0.2 + s.drama.repOf(x)); this.last = s.dayAbs(); this.scandals++; s.setEmotion(a, "anger", 0.7); s.life.addJoy(a, -0.07); s.drama.addRep(a, -0.05); s.addChron("event", s.chronist.say("book_scandal", T.scandal.map((f) => f(a.info.name))), [a.info.id], 0); if (!this.safe && !s.drama.hasMotion("buch_schrank")) s.drama.motion({ kind: "ext", ext: "buch_schrank", prio: 3 }); }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.buch_schrank = { text: () => T.motion(BUCH.cost), lean: (a) => a.info.conscience * 0.35 + (a.info.job === "priest" ? 0.5 : 0) + (s.age(a) > 55 ? 0.2 : 0) - a.info.temperament.curiosity * 0.45 + (s.treasury > 160 ? 0.1 : -0.4), apply: (_q, pass) => { if (!pass || s.treasury < BUCH.cost) return T.motionNo; s.treasury -= BUCH.cost; this.safe = true; return T.motionYes; } };
  }
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, h = s.hour(), b = this.on ? this.house() : undefined; if (!b || h < 8 || h > 21 || s.age(a) < 7 || s.krank.of(a) || s.entw.isVisitor(a)) return false; const l = this.loans[a.info.id], { inside, outside, home } = s.taskHelpers(a);
    if (l) { if (!r.chance(0.1 + a.info.temperament.curiosity * 0.14)) return false; const done = (x: Agent) => { l.read++; if (l.read >= BUCH.reads && this.loans[x.info.id] === l) this.finish(x, l); }, n = this.title(l.t); if (h < 19 && s.season() !== "winter" && s.stormUntil <= s.T && r.chance(0.55)) s.assign(a, outside(s.tiles.plaza, "learning", r.range(25, 55), T.readWalk, r.pick(T.read)(n), { kind: "lesen", onDone: done })); else s.assign(a, inside(home, "learning", r.range(30, 70), T.readWalk, r.pick(T.read)(n), { kind: "lesen", onDone: done })); return true; }
    if (h < BUCH.open[0] || h > BUCH.open[1] - 0.5 || Object.keys(this.loans).length >= BUCH.most || !r.chance(a.info.temperament.curiosity * 0.07)) return false;
    s.assign(a, outside(s.neighbourTiles(b.door, 1), "idle", r.range(8, 20), T.walk, r.pick(T.choose), { kind: "ausleihe", onDone: (x) => { if (this.loans[x.info.id]) return; const t = r.int(0, T.title.length - 1); this.loans[x.info.id] = { t, from: s.dayAbs(), read: 0 }; } })); return true;
  }
  god(ev: "scandal_novel" | "reading_fever") { const s = this.s; if (ev === "scandal_novel") { if (this.on) this.scandal(); else s.addChron("event", T.leaflet, [], 0); return; } for (const a of s.living()) { s.life.addJoy(a, 0.02); if (this.on && s.age(a) >= 7 && !this.loans[a.info.id] && Object.keys(this.loans).length < BUCH.most) this.loans[a.info.id] = { t: this.r.int(0, T.title.length - 1), from: s.dayAbs(), read: BUCH.reads - 1 }; } s.addChron("festival", this.on ? T.fever : T.almanac, [], 0); }
  notes(a: Agent): string[] { const l = this.loans[a.info.id]; return [...(a.info.id === this.who ? [T.keeps] : []), ...(l ? [T.note(this.title(l.t))] : [])]; }
  view(): BooksView | undefined { if (!this.on) return undefined; const s = this.s, d = s.dayAbs(), h = s.hour(), b = this.house(), L = Object.values(this.loans), best = Object.entries(this.top).sort((x, y) => y[1] - x[1])[0]; return { who: alive(s, this.who)?.info.name, out: L.length, late: L.filter((l) => d - l.from > BUCH.due).length, read: this.read, ...(best && best[1] > 2 ? { best: this.title(Number(best[0])) } : {}), ...(b && h >= BUCH.open[0] && h < BUCH.open[1] && s.stormUntil <= s.T ? { at: b.id } : {}), ...(this.safe ? { safe: true as const } : {}), ...(this.scandals ? { scandals: this.scandals } : {}) }; }
}
