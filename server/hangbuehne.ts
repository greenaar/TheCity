// [Hillside stage] The hill does the listening (server/hangbuehne.ts, class Hangbuehne, sim.hangbuehne).
//  • Project `hangbuehne` (135 people, law `stuetzmauer`): the crew cuts a hollow and steps of grass into a slope, with a stage of boards at its foot. In the warm
//    half of the year there is something to hear on Saturday evenings: a choir, a tall story, a play with too few actors, one flute.
//  • Hardship, gate "echo" (reife.ts): the hill answers, a line late and not always the same line, until nobody knows who is speaking. The council may pay for
//    sounding boards. God mode: `echo_answers` and `open_air`.
import type { OpenAirView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { alive } from "./amt.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/hangbuehne.ts";

export const HANG = { doy: [60, 260] as const, hour: [18, 20.5] as const, cast: 5, seats: 40, bad: 0.3, cost: 80, coin: 0.5 };
export interface HangSave { v: 1; shaped?: boolean; day?: number; kind: number; cast: string[]; n: number; guests: number; echo?: boolean; echoes: number; boards?: boolean; best?: { name: string; n: number }; over?: boolean }

export class Hangbuehne {
  /** the hollow has been cut */ private shaped = false; day?: number; private kind = 0; cast: string[] = []; n = 0; guests = 0; echo = false; echoes = 0; boards = false; best?: HangSave["best"]; private over = false; private r = new Rng(1); private registered = false; private seats?: { key: string; L: { x: number; y: number }[] };
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 1097 + 239 + Math.floor(this.s.T)); }
  save(): HangSave { return { v: 1, shaped: this.shaped, day: this.day, kind: this.kind, cast: this.cast, n: this.n, guests: this.guests, echo: this.echo, echoes: this.echoes, boards: this.boards, best: this.best, over: this.over }; }
  load(d?: HangSave) { this.shaped = d?.shaped ?? false; this.day = d?.day; this.kind = d?.kind ?? 0; this.cast = d?.cast ?? []; this.n = d?.n ?? 0; this.guests = d?.guests ?? 0; this.echo = d?.echo ?? false; this.echoes = d?.echoes ?? 0; this.boards = d?.boards ?? false; this.best = d?.best; this.over = d?.over ?? false; this.seats = this.taken = undefined; this.reseed(); }
  house() { return this.s.buildings.find((b) => b.kind === "hangbuehne" && b.construction === undefined); }
  mods(): Partial<Record<Lever, number>>[] { return this.house() && this.n ? [{ laune: 0.005, zuzug: 1.02 }] : []; }
  /** direction from the back of the stage to the audience: the side with the door */
  /** the stage, also while it is being built: its meadow is spoken for from the first day */
  private place() { return this.s.buildings.find((b) => b.kind === "hangbuehne"); }
  private front() { const b = this.place()!; return b.door.y >= b.y + b.h ? [0, 1] as const : b.door.y < b.y ? [0, -1] as const : b.door.x >= b.x + b.w ? [1, 0] as const : [-1, 0] as const; }
  /** where the audience would find most room: the side to face and how many of the 32 places are open grass (entwicklung.ts asks before it builds) */
  room(x: number, y: number, w: number, h: number): { n: number; door: { x: number; y: number } } { const s = this.s, m = s.map, cx = x + (w - 1) / 2, cy = y + (h - 1) / 2; let best = { n: -1, door: { x, y: y + h } }; for (const [dx, dy] of [[0, 1], [1, 0], [0, -1], [-1, 0]] as const) { let n = 0; for (let k = 3; k <= 6; k++) for (let q = -k + 1; q <= k - 1; q++) { const X = Math.round(cx + dx * k + (dx ? 0 : q)), Y = Math.round(cy + dy * k + (dy ? 0 : q)), i = Y * m.width + X; if (X > 0 && Y > 0 && X < m.width - 1 && Y < m.height - 1 && ["grass", "meadow", "forest", "sand"].includes(m.terrain[i]!) && !s.blocked[i] && !s.freizeit.onPlay(X, Y)) n++; } const door = { x: dx > 0 ? x + w : dx < 0 ? x - 1 : x + Math.floor(w / 2), y: dy > 0 ? y + h : dy < 0 ? y - 1 : y + Math.floor(h / 2) }; if (n > best.n && s.walkable(door.y * m.width + door.x)) best = { n, door }; } return best; }
  /** rows of grass that rise away from the stage */
  rows(): { x: number; y: number }[] {
    const b = this.place(); if (!b) return []; const key = `${b.x},${b.y},${this.s.buildings.length}`; if (this.seats?.key === key) return this.seats.L; const s = this.s, [dx, dy] = this.front(), cx = b.x + (b.w - 1) / 2, cy = b.y + (b.h - 1) / 2, L: { x: number; y: number }[] = [];
    for (let k = 3; k <= 6; k++) for (let q = -k + 1; q <= k - 1; q++) { const x = Math.round(cx + dx * k + (dx ? 0 : q)), y = Math.round(cy + dy * k + (dy ? 0 : q)), i = y * s.map.width + x, t = s.map.terrain[i]; if ((t === "grass" || t === "meadow" || t === "forest" || t === "sand") && s.walkable(i) && !L.some((p) => p.x === x && p.y === y)) L.push({ x, y }); } this.seats = { key, L }; return L;
  }
  private shape() { const s = this.s, b = this.house()!, m = s.map, W = m.width, E = m.elevation, [dx, dy] = this.front(), cx = b.x + (b.w - 1) / 2, cy = b.y + (b.h - 1) / 2, base = E[b.door.y * W + b.door.x] ?? 0.3, S = new Set<number>(); this.shaped = true; for (const p of this.rows()) { const k = Math.abs(dx ? p.x - cx : p.y - cy), i = p.y * W + p.x; E[i] = Math.round(Math.max(E[i]!, Math.min(1, base + (k - 2) * 0.03)) * 1000) / 1000; if (m.terrain[i] === "forest") m.terrain[i] = "grass"; S.add(i); } m.props = m.props.filter((p) => !S.has(Math.floor(p.y) * W + Math.floor(p.x))); s.indexWorld(); s.renew(); }
  /** nobody builds where people sit */
  kept(x: number, y: number) { const T = this.s.T, n = this.s.buildings.length; if (this.taken?.T !== T || this.taken.n !== n) this.taken = { T, n, at: new Set(this.rows().map((p) => p.y * 4096 + p.x)) }; return this.taken.at.has(y * 4096 + x); }
  /** [Performance] asked for thousands of tiles in a row */ private taken?: { T: number; n: number; at: Set<number> };
  today() { return this.day === this.s.dayAbs(); }
  on() { const h = this.s.hour(); return this.today() && !this.over && h >= HANG.hour[0] && h < HANG.hour[1]; }

  daily() {
    this.register(); const s = this.s, d = s.dayAbs(), doy = d % 360; if (this.day !== undefined && this.day < d) { this.day = undefined; this.cast = []; this.echo = false; this.over = false; } if (!this.house()) return; if (!this.shaped) this.shape();
    if (this.day === undefined && d % 7 === 5 && doy >= HANG.doy[0] && doy <= HANG.doy[1] && s.stormUntil <= s.T && !s.krank.quarantine) this.bill();
  }
  private bill(): boolean { const s = this.s, r = this.r, A = s.living().filter((a) => s.age(a) >= 12 && s.age(a) < 72 && !s.entw.isVisitor(a) && !a.inside?.startsWith("@") && !s.krank.of(a)).sort((p, q) => q.info.temperament.sociability - p.info.temperament.sociability + r.range(-0.5, 0.5)).slice(0, HANG.cast); if (!this.house() || A.length < 2) return false; this.day = s.dayAbs(); this.kind = r.int(0, T.show.length - 1); this.cast = A.map((a) => a.info.id); this.echo = false; this.over = false; if (!this.n) s.addChron("festival", T.first(T.show[this.kind]!), this.cast.slice(0, 2), 0); else s.story("hang_heute", 20, "misc", s.chronist.say("hang_heute", T.today.map((f) => f(T.show[this.kind]!, A[0]!.info.name))), this.cast.slice(0, 1), 0); return true; }
  tick() { const s = this.s, h = s.hour(); if (!this.today() || this.over || h < HANG.hour[0]) return; if (!this.echo && h > HANG.hour[0] + 0.6 && h < HANG.hour[0] + 0.8) { const lv = s.reife.level("echo"); if (lv > 0 && this.r.chance(HANG.bad * lv * 0.05 * (this.boards ? 0.15 : 1))) this.answer(); } if (h >= HANG.hour[1] - 0.2 || s.stormUntil > s.T) this.end(); }
  private crowd() { return this.s.living().filter((x) => x.task?.kind === "hangschau"); }
  private end() { const s = this.s, L = this.crowd(), C = this.cast.map((id) => alive(s, id)).filter((a): a is Agent => !!a); this.over = true; this.n++; this.guests += L.length; for (const x of L) s.life.addJoy(x, 0.025); for (const a of C) { s.life.addJoy(a, 0.05); s.drama.addRep(a, 0.02); a.coins += L.length * HANG.coin / C.length; } const w = T.show[this.kind]!; if (L.length > (this.best?.n ?? 0)) this.best = { name: w, n: L.length }; if (L.length >= 4) s.story("hang_ende", 14, "festival", s.chronist.say(this.echo ? "hang_echo_ende" : "hang_ende", (this.echo ? T.endEcho : T.end).map((f) => f(w, L.length, C[0]?.info.name ?? T.somebody))), C.slice(0, 1).map((a) => a.info.id), 0); }
  private answer(): boolean { const s = this.s; if (!this.on() || this.echo) return false; this.echo = true; this.echoes++; for (const id of this.cast) { const a = alive(s, id); if (a) s.setEmotion(a, "shame", 0.5); } for (const x of this.crowd()) s.life.addJoy(x, 0.01); s.addChron("event", s.chronist.say("hang_echo", T.echo.map((f) => f(alive(s, this.cast[0])?.info.name ?? T.somebody))), this.cast.slice(0, 1), 0); if (!this.boards && !s.drama.hasMotion("hang_bretter")) s.drama.motion({ kind: "ext", ext: "hang_bretter", prio: 4 }); return true; }
  private register() { if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s; s.drama.extMotions.hang_bretter = { text: () => T.motion(HANG.cost), lean: (a) => (this.cast.includes(a.info.id) ? 0.5 : 0) + a.info.conscience * 0.3 + (s.treasury > 250 ? 0.1 : -0.4) - a.info.temperament.curiosity * 0.1, apply: (_q, pass) => { if (!pass || s.treasury < HANG.cost) return T.motionNo; s.treasury -= HANG.cost; this.boards = true; return T.motionYes; } }; }
  /** sim.decide, in the evening: on the stage, or on the grass */
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, b = this.house(), h = s.hour(); if (!b || !this.today() || this.over || h < HANG.hour[0] - 0.7 || h >= HANG.hour[1] - 0.4 || s.age(a) < 5 || s.krank.of(a) || s.stormUntil > s.T) return false; const dur = Math.max(20, (HANG.hour[1] - h) * 60), { outside } = s.taskHelpers(a);
    if (this.cast.includes(a.info.id)) { s.assign(a, outside(s.neighbourTiles(b.door, 1), "talking", dur, T.stageWalk, this.echo ? T.echoDo : r.pick(T.play), { kind: "hangspiel" })); return true; }
    const L = this.rows(); if (!L.length || !r.chance(0.28 + a.info.temperament.sociability * 0.2) || this.crowd().length >= Math.min(HANG.seats, L.length)) return false; s.assign(a, outside([r.pick(L)], "idle", dur, T.walk, r.pick(T.watch), { kind: "hangschau", onDone: (x) => { x.needs.social = clamp(x.needs.social - 0.35); const c = Math.min(Math.max(0, x.coins), HANG.coin); x.coins -= c; } })); return true;
  }
  god(ev: "echo_answers" | "open_air") { const s = this.s; if (ev === "echo_answers") { if (!this.answer()) s.addChron("event", T.cow, [], 0); return; } this.echo = false; if (this.house() && !this.today() && s.hour() < HANG.hour[0] && this.bill()) { for (const a of s.living()) s.life.addJoy(a, 0.01); return; } for (const a of s.living()) s.life.addJoy(a, 0.02); s.addChron("festival", T.hum, [], 0); }
  notes(a: Agent): string[] { return this.cast.includes(a.info.id) && this.today() ? [T.note(T.show[this.kind]!)] : []; }
  view(): OpenAirView | undefined { if (!this.house()) return undefined; const n = this.crowd().length; return { n: this.n, guests: this.guests, rows: this.rows().map((p) => [p.x, p.y] as [number, number]), ...(this.today() ? { today: T.show[this.kind]! } : {}), ...(this.on() ? { on: true as const, in: n } : {}), ...(this.echo && this.today() ? { echo: true as const } : {}), ...(this.boards ? { boards: true as const } : {}), ...(this.best ? { best: this.best } : {}), ...(this.echoes ? { echoes: this.echoes } : {}) }; }
}
