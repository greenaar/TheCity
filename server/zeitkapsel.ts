// [Time capsule] A letter to later (server/zeitkapsel.ts, class Zeitkapsel, sim.zeitkapsel).
//  • With 90 people the village buries a box beside the square: letters, a picture, a guess how many people will live here, and two pages of its own
//    chronicle. Five years later it is opened, everybody hears what was written, and the guess is compared with the truth. A new box follows the next year.
//  • Hardship, gate "buried" (reife.ts): nobody remembers where it was. Holes appear everywhere, until somebody hits wood. The council may put a stone on
//    the next one. God mode: `capsule_lost` and `capsule_open`.
import type { CapsuleView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import { alive } from "./amt.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/zeitkapsel.ts";

export const KAPSEL = { people: 90, from: 95, to: 260, years: 5, pause: 330, bad: 0.6, safe: 0.06, price: 60, dig: 420, holes: 9, hour: [15, 18] as const, show: 1 };
interface Letter { id: string; name: string; k: number }
export interface Box { x: number; y: number; since: number; people: number; guess: number; by: Letter; letters: Letter[]; pages: { year: number; text: string }[] }
export interface KapselSave { v: 1; box?: Box; n: number; opened: number; next: number; lost?: { dug: number; since: number }; holes: [number, number][]; stone?: boolean; lostN: number; day?: number; read?: { year: number; text: string } }

export class Zeitkapsel {
  box?: Box; n = 0; opened = 0; private next = 0; /** they are looking for it: minutes of digging so far */ lost?: { dug: number; since: number }; holes: [number, number][] = []; stone = false; lostN = 0; /** the day it was buried or opened: everybody is there */ day?: number; /** the page that was read out last */ read?: { year: number; text: string }; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 937 + 71 + Math.floor(this.s.T)); }
  save(): KapselSave { return { v: 1, box: this.box, n: this.n, opened: this.opened, next: this.next, lost: this.lost, holes: this.holes, stone: this.stone, lostN: this.lostN, day: this.day, read: this.read }; }
  load(d?: KapselSave) { this.box = d?.box; this.n = d?.n ?? 0; this.opened = d?.opened ?? 0; this.next = d?.next ?? 0; this.lost = d?.lost; this.holes = d?.holes ?? []; this.stone = d?.stone ?? false; this.lostN = d?.lostN ?? 0; this.day = d?.day; this.read = d?.read; this.reseed(); }
  /** the day on which it should be opened */ due() { return this.box ? this.box.since + KAPSEL.years * 360 : undefined; }
  /** nobody builds on top of it */ kept(x: number, y: number) { return this.box?.x === x && this.box.y === y; }
  private free(p: { x: number; y: number }) { const s = this.s, m = s.map, i = p.y * m.width + p.x, t = m.terrain[i]; return (t === "grass" || t === "meadow") && !s.blocked[i] && !s.freizeit.onPlay(p.x, p.y) && !s.buildings.some((b) => p.x >= b.x - 1 && p.x <= b.x + b.w && p.y >= b.y - 1 && p.y <= b.y + b.h || b.door.x === p.x && b.door.y === p.y); }
  private ground(from: number, to: number): { x: number; y: number }[] { const c = this.s.tiles.plaza[0], O: { x: number; y: number }[] = [], W = this.s.map.width, grown = new Set(this.s.map.props.map((p) => Math.floor(p.y) * W + Math.floor(p.x))); if (!c) return O; for (let y = c.y - to; y <= c.y + to; y++) for (let x = c.x - to; x <= c.x + to; x++) { const d = Math.hypot(x - c.x, y - c.y); if (d >= from && d <= to && x > 0 && y > 0 && x < this.s.map.width && y < this.s.map.height && !grown.has(y * W + x) && this.free({ x, y })) O.push({ x, y }); } return O; }

  daily() {
    this.register(); const s = this.s, d = s.dayAbs(), q = d % 360; if (this.day !== undefined && this.day < d) this.day = undefined; if (this.holes.length && !this.lost && d % 6 === 0) this.holes.shift(); // the holes are filled in again
    if (this.lost) { if (this.lost.dug >= KAPSEL.dig || d - this.lost.since > 16) this.find(); return; }
    if (!this.box) { if (s.reife.people() >= KAPSEL.people && d >= this.next && q >= KAPSEL.from && q <= KAPSEL.to && !s.krank.quarantine && s.stormUntil <= s.T && this.r.chance(0.1)) this.bury(); return; }
    if (d < this.due()! || q < KAPSEL.from || q > KAPSEL.to || s.krank.quarantine || s.stormUntil > s.T || !this.r.chance(0.15)) return;
    const lv = s.reife.level("buried") * (this.stone ? KAPSEL.safe : 1); if (lv > 0 && this.r.chance(KAPSEL.bad * lv)) this.forget(); else this.open(false);
  }
  private bury(): boolean {
    const s = this.s, r = this.r, G = this.ground(4, 11), A = r.shuffle(s.living().filter((x) => s.age(x) >= 8 && !s.entw.isVisitor(x) && !x.inside?.startsWith("@"))); if (!G.length || A.length < 4) return false; const p = r.pick(G), P = s.living().length, by = A[0]!;
    const pages = r.shuffle(s.chronicle.filter((e) => ["festival", "conflict", "discovery", "event"].includes(e.kind) && e.text.length > 40 && e.text.length < 190)).slice(0, 2).map((e) => ({ year: e.year, text: e.text }));
    this.box = { ...p, since: s.dayAbs(), people: P, guess: Math.round(P * r.range(0.7, 2.4)), by: { id: by.info.id, name: by.info.name, k: 0 }, letters: A.slice(1, 4).map((a, i) => ({ id: a.info.id, name: a.info.name, k: (this.n * 3 + i) % T.letters.length })), pages }; this.n++; this.day = s.dayAbs(); this.lost = undefined; for (const a of s.living()) s.life.addJoy(a, 0.012);
    s.addChron("festival", s.chronist.say("kapsel_rein", T.bury.map((f) => f(by.info.name, this.box!.guess, KAPSEL.years))), [by.info.id], 0); return true;
  }
  private open(found: boolean) {
    const s = this.s, r = this.r, b = this.box; if (!b) return; const now = s.living().length, y = Math.max(1, Math.round((s.dayAbs() - b.since) / 360)); this.box = undefined; this.lost = undefined; this.opened++; this.day = s.dayAbs(); this.next = s.dayAbs() + KAPSEL.pause; for (const a of s.living()) { s.life.addJoy(a, 0.025); a.needs.curiosity = clamp(a.needs.curiosity - 0.3); }
    const by = alive(s, b.by.id), l = r.pick(b.letters), w = alive(s, l.id), p = b.pages.length ? r.pick(b.pages) : undefined; this.read = p; if (by) s.life.addJoy(by, 0.05); if (w) s.life.addJoy(w, 0.05);
    s.addChron("festival", s.chronist.say(found ? "kapsel_gefunden" : "kapsel_auf", (found ? T.found : T.open).map((f) => f(y, b.people, now))), [], 0); s.addChron("misc", T.guess(b.by.name, b.guess, now, Math.abs(b.guess - now) <= Math.max(3, now * 0.06) ? 0 : b.guess > now ? 1 : -1), by ? [by.info.id] : [], 0);
    s.addChron("misc", (w ? T.letterAlive : T.letterGone)(l.name, T.letters[l.k % T.letters.length]!), w ? [w.info.id] : [], 0); if (p) s.addChron("misc", T.page(p.year, p.text), [], 0);
  }
  // ------------------------------------------------------------ hardship
  private forget() { const s = this.s; this.lost = { dug: 0, since: s.dayAbs() }; this.lostN++; this.holes = []; this.hole(); s.addChron("event", s.chronist.say("kapsel_wo", T.where), [], 0); this.ask(); }
  private ask() { const s = this.s; if (!this.stone && !s.drama.hasMotion("kapsel_stein")) s.drama.motion({ kind: "ext", ext: "kapsel_stein", prio: 3 }); }
  /** another hole in the wrong place */
  private hole() { const G = this.ground(3, 13).filter((p) => !(this.box && p.x === this.box.x && p.y === this.box.y) && !this.holes.some((q) => Math.abs(q[0] - p.x) + Math.abs(q[1] - p.y) < 2)); if (!G.length) return; const p = this.r.pick(G); this.holes.push([p.x, p.y]); if (this.holes.length > KAPSEL.holes) this.holes.shift(); }
  private find() { const b = this.box; this.lost = undefined; if (b) { this.holes.push([b.x, b.y]); this.open(true); } }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.kapsel_stein = { text: () => T.motion(KAPSEL.price), lean: (a) => a.info.conscience * 0.3 + (s.age(a) > 55 ? 0.3 : 0) + a.info.temperament.anxiety * 0.2 + (s.treasury > 140 ? 0.1 : -0.3) - 0.05, apply: (_q, pass) => { if (!pass || s.treasury < KAPSEL.price) return T.motionNo; s.treasury -= KAPSEL.price; this.stone = true; return T.motionYes; } };
  }
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, h = s.hour(); if (s.age(a) < 4 || s.krank.of(a) || s.stormUntil > s.T || s.entw.isVisitor(a)) return false; const { outside } = s.taskHelpers(a);
    if (this.day === s.dayAbs() && h >= KAPSEL.hour[0] && h < KAPSEL.hour[1] && r.chance(0.5)) { const c = this.box ?? (this.holes.length ? { x: this.holes[this.holes.length - 1]![0], y: this.holes[this.holes.length - 1]![1] } : undefined), L = c ? s.neighbourTiles(c, 2) : s.tiles.plaza; if (L.length) { s.assign(a, outside(L, "talking", r.range(30, 60), T.walk, r.pick(this.box ? T.buryDo : T.listen), { kind: "kapsel", onDone: (x) => { s.life.addJoy(x, 0.015); x.needs.social = clamp(x.needs.social - 0.25); } })); return true; } }
    if (!this.lost || h < 9 || h > 19 || s.age(a) < 8 || !r.chance(0.1 + a.info.temperament.curiosity * 0.12) || s.living().filter((x) => x.task?.kind === "graben").length >= 8) return false; const q = r.pick(this.holes) ?? undefined, L = q ? s.neighbourTiles({ x: q[0], y: q[1] }, 1) : s.tiles.plaza; if (!L.length) return false; const dur = r.range(30, 70);
    s.assign(a, outside(L, "working", dur, T.digWalk, r.pick(T.dig), { kind: "graben", carryDo: "tools", onDone: () => { if (!this.lost) return; this.lost.dug += dur * 0.5; if (r.chance(0.35)) this.hole(); } })); return true;
  }
  god(ev: "capsule_lost" | "capsule_open") { const s = this.s; if (ev === "capsule_lost") { if (this.box && !this.lost) this.forget(); else s.addChron("event", T.mole, [], 0); return; } if (this.box) { this.open(!!this.lost); return; } if (!this.bury()) { for (const a of s.living()) s.life.addJoy(a, 0.015); s.addChron("festival", T.jar, [], 0); } }
  view(): CapsuleView | undefined { const b = this.box; if (!b && !this.opened) return undefined; const d = this.s.dayAbs(); return { n: this.n, opened: this.opened, ...(b && !this.lost ? { x: b.x, y: b.y, year: Math.floor(b.since / 360) + 1, days: Math.max(0, this.due()! - d) } : {}), ...(this.lost ? { lost: Math.min(99, Math.floor(this.lost.dug / KAPSEL.dig * 100)) } : {}), ...(this.holes.length ? { holes: this.holes } : {}), ...(this.stone ? { stone: true as const } : {}), ...(this.day === d ? { today: (b ? 1 : 2) as 1 | 2 } : {}), ...(this.read ? { read: this.read } : {}) }; }
}
