// [Surveyor] Every garden ends somewhere (server/vermesser.ts, class Vermesser, sim.vermesser).
//  • Project `vermessung` (105 people, law `stadtplan`): an office with a drawing table. The surveyor walks from plot to plot with a tripod and sets boundary stones.
//    With a map, rebuilding and earthworks cost 15 % less, and the council has more ideas (umbau.ts, erdbau.ts).
//  • Hardship, gate "boundary" (reife.ts): two maps disagree about a strip of garden, and two neighbours agree with one map each, until it has been measured
//    again. The council may order a single map. God mode: `two_maps` and `new_map`.
import type { SurveyView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { alive, choose } from "./amt.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/vermesser.ts";

export const MESS = { walk: 0.55, stones: 80, near: 9, bad: 0.03, pause: 45, until: [4, 9] as const, again: 3, cost: 70 };
export interface MessSave { v: 1; who?: string; done: string[]; stones: [number, number][]; row?: { a: string; b: string; at: [number, number]; until: number; n: number }; rows: number; one?: boolean; last: number; day: number }

export class Vermesser {
  who?: string; /** ids of the houses on the map */ done: string[] = []; stones: MessSave["stones"] = []; row?: MessSave["row"]; rows = 0; one = false; private last = -999; private day = 0; /** where the tripod stands just now */ private stand?: [number, number]; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 1093 + 233 + Math.floor(this.s.T)); }
  save(): MessSave { return { v: 1, who: this.who, done: this.done, stones: this.stones, row: this.row, rows: this.rows, one: this.one, last: this.last, day: this.day }; }
  load(d?: MessSave) { this.who = d?.who; this.done = d?.done ?? []; this.stones = d?.stones ?? []; this.row = d?.row; this.rows = d?.rows ?? 0; this.one = d?.one ?? false; this.last = d?.last ?? -999; this.day = d?.day ?? 0; this.reseed(); }
  house() { return this.s.buildings.find((b) => b.kind === "vermessung" && b.construction === undefined); }
  /** is there a map worth the name? */
  on() { return !!this.house() && !!alive(this.s, this.who) && this.done.length >= 6; }
  private homes() { return this.s.buildings.filter((b) => b.kind === "house" && b.construction === undefined); }
  share() { const L = this.homes(), S = new Set(this.done); return L.length ? L.filter((b) => S.has(b.id)).length / L.length : 0; }
  mods(): Partial<Record<Lever, number>>[] { return this.on() ? [{ bau: 1 + 0.05 * this.share(), weg: 1.01 }] : []; }
  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(); this.stand = undefined; if (this.stones.length) { const B = s.buildings, M = s.map; this.stones = this.stones.filter(([x, y]) => { const t = M.terrain[y * M.width + x]; return t !== "water" && t !== "road" && t !== "plaza" && !B.some((b) => x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h); }); } this.done = this.done.filter((id) => s.bById.has(id));
    if (this.row && (d >= this.row.until || this.row.n >= MESS.again)) this.settle(); if (!this.house()) return; let a = alive(s, this.who); if (a && s.age(a) > 70) a = undefined;
    if (!a) { a = choose(s, r, (x) => x.info.conscience * 0.5 + x.info.temperament.curiosity * 0.4 - x.info.temperament.sociability * 0.1, ["scholar", "carpenter", "merchant"], [20, 62]); if (!a) return; const was = this.who; this.who = a.info.id; s.life.addJoy(a, 0.1); s.addChron("event", (was ? T.heir : T.first)(a.info.name), [a.info.id], 0); }
    const lv = s.reife.level("boundary"); if (lv > 0 && !this.row && this.done.length > 5 && d - this.last > MESS.pause && r.chance(MESS.bad * lv * (this.one ? 0.2 : 1))) this.quarrel();
  }
  /** a corner of the plot: four little stones at most */
  private measure(id: string) { const s = this.s, b = s.bById.get(id), W = s.map.width; if (!b) return; if (!this.done.includes(id)) this.done.push(id); for (const [x, y] of [[b.x - 1, b.y - 1], [b.x + b.w, b.y - 1], [b.x - 1, b.y + b.h], [b.x + b.w, b.y + b.h]] as [number, number][]) { const t = s.map.terrain[y * W + x]; if ((t === "grass" || t === "meadow") && !s.blocked[y * W + x] && !this.stones.some(([p, q]) => Math.abs(p - x) + Math.abs(q - y) < 2) && this.stones.length < MESS.stones) this.stones.push([x, y]); } if (this.done.length === this.homes().length && this.day === 0) { this.day = s.dayAbs(); s.addChron("festival", T.whole(alive(s, this.who)?.info.name ?? T.somebody), this.who ? [this.who] : [], 0); } }
  private quarrel(): boolean {
    const s = this.s, r = this.r, H = this.homes().filter((b) => (b.residents ?? []).some((id) => { const x = alive(s, id); return x && s.age(x) >= 20; })), P: [string, string, [number, number]][] = []; if (!this.house() || this.row) return false; for (const p of H) for (const q of H) if (p.id < q.id && Math.hypot(p.x - q.x, p.y - q.y) < MESS.near) P.push([p.id, q.id, [Math.round((p.x + q.x) / 2 + 0.5), Math.round((p.y + q.y) / 2 + 0.5)]]); if (!P.length) return false;
    const [i, j, at] = r.pick(P), one = (id: string) => r.pick((s.bById.get(id)!.residents ?? []).map((x) => alive(s, x)).filter((x): x is Agent => !!x && s.age(x) >= 20)), a = one(i), b = one(j); this.last = s.dayAbs(); this.rows++; this.row = { a: a.info.id, b: b.info.id, at, until: this.last + r.int(...MESS.until), n: 0 }; for (const [x, y] of [[a, b], [b, a]] as const) { x.rel[y.info.id] = clamp((x.rel[y.info.id] ?? 0) - 0.25, -1, 1); s.setEmotion(x, "anger", 0.7); s.life.addJoy(x, -0.03); }
    s.addChron("event", s.chronist.say("mess_streit", T.row.map((f) => f(a.info.name, b.info.name, r.int(2, 9)))), [a.info.id, b.info.id], 0); if (!this.one && !s.drama.hasMotion("mess_karte")) s.drama.motion({ kind: "ext", ext: "mess_karte", prio: 4 }); return true;
  }
  private settle() { const s = this.s, w = this.row!, a = alive(s, w.a), b = alive(s, w.b); this.row = undefined; if (!a || !b) return; const good = w.n >= MESS.again; for (const [x, y] of [[a, b], [b, a]] as const) x.rel[y.info.id] = clamp((x.rel[y.info.id] ?? 0) + (good ? 0.25 : 0.08), -1, 1); s.addChron("event", s.chronist.say(good ? "mess_gut" : "mess_muede", (good ? T.settled : T.tired).map((f) => f(a.info.name, b.info.name))), [w.a, w.b], 0); }
  private register() { if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s; s.drama.extMotions.mess_karte = { text: () => T.motion(MESS.cost), lean: (a) => a.info.conscience * 0.4 + (a.info.job === "scholar" ? 0.3 : 0) - a.info.temperament.stubbornness * 0.2 + (s.treasury > 250 ? 0.1 : -0.4), apply: (_q, pass) => { if (!pass || s.treasury < MESS.cost) return T.motionNo; s.treasury -= MESS.cost; this.one = true; return T.motionYes; } }; }
  /** sim.decide, before work: the surveyor in the field, or at the drawing table */
  duty(a: Agent): boolean {
    const s = this.s, r = this.r, b = this.house(), h = s.hour(); if (a.info.id !== this.who || !b || h < 8 || h > 16 || s.isSunday() || s.krank.of(a) || s.stormUntil > s.T || !r.chance(0.8)) return false; const { inside, outside } = s.taskHelpers(a), S = new Set(this.done), L = this.homes().filter((q) => !S.has(q.id)).sort((p, q) => Math.hypot(p.x - a.x, p.y - a.y) - Math.hypot(q.x - a.x, q.y - a.y)), w = this.row;
    if (w) { const at = { x: w.at[0], y: w.at[1] }, N = s.neighbourTiles(at, 1); if (N.length) { this.stand = w.at; s.assign(a, outside(N, "working", r.range(50, 90), T.againWalk, r.pick(T.again), { kind: "vermessen", carryDo: "tools", onDone: () => { if (this.row === w) w.n++; } })); return true; } }
    const t = L[0]; if (!t || s.season() === "winter" || !r.chance(MESS.walk)) { s.assign(a, inside(b, "working", r.range(70, 130), T.deskWalk, r.pick(T.desk), { kind: "vermessen" })); return true; } const N = s.neighbourTiles(t.door, 1); if (!N.length) return false; this.stand = [N[0]!.x, N[0]!.y]; s.assign(a, outside(N, "working", r.range(50, 90), T.walk(t.name), r.pick(T.work), { kind: "vermessen", carryDo: "tools", onDone: () => this.measure(t.id) })); return true;
  }
  god(ev: "two_maps" | "new_map") { const s = this.s; if (ev === "two_maps") { if (!this.quarrel()) s.addChron("event", T.pie, [], 0); return; } if (this.row) { this.row.n = MESS.again; this.settle(); } if (this.house()) { for (const b of this.homes()) this.measure(b.id); s.addChron("festival", T.wall, [], 0); } else { for (const a of s.living()) s.life.addJoy(a, 0.02); s.addChron("festival", T.treasure, [], 0); } }
  notes(a: Agent): string[] { return [...(a.info.id === this.who && this.house() ? [T.note] : []), ...(this.row && (this.row.a === a.info.id || this.row.b === a.info.id) ? [T.noteRow] : [])]; }
  view(): SurveyView | undefined { if (!this.house()) return undefined; const s = this.s, a = alive(s, this.who), w = this.row, out = a?.task?.kind === "vermessen" && !a.inside && a.phase === "do" ? this.stand : undefined; return { who: a?.info.name, pct: Math.round(this.share() * 100), stones: this.stones, ...(out ? { stand: out } : {}), ...(w ? { row: [alive(s, w.a)?.info.name ?? "?", alive(s, w.b)?.info.name ?? "?"] as [string, string], at: w.at } : {}), ...(this.one ? { one: true as const } : {}), ...(this.rows ? { rows: this.rows } : {}) }; }
}
