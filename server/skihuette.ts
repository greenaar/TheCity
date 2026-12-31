// [Ski hill] Two boards and courage (server/skihuette.ts, class Skihuette, sim.skihuette).
//  • Project `skihuette` (145 people): a slope above the town with a rope that pulls people up, and a hut with hot soup. While there is snow people go down it;
//    once every winter, on a Sunday, there is a jumping contest.
//  • Hardship, gate "avalanche" (reife.ts): the slope comes down, or somebody jumps much too well and ends in a haystack. The slope is shut until it is dug
//    free. The council may pay for snow fences. God mode: `snow_slide` and `ski_cup`.
import type { SkiView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { alive, choose } from "./amt.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/skihuette.ts";

export const SKI = { near: 5, far: 13, open: [9.5, 17] as const, seats: 12, price: 2, cup: [300, 344] as const, jump: [12.5, 15] as const, jumpers: 8, prize: 25, bad: 0.03, pause: 25, shut: [2, 5] as const, safe: 0.15, cost: 110 };
type P = [number, number];
export interface SkiSave { v: 1; who?: string; top?: P; foot?: P; rides: number; year: number; day?: number; jumps: { id: string; name: string; m: number }[]; best?: { name: string; m: number }; slide?: { until: number; dug: number; who?: string }; slides: number; hay?: string; fence?: boolean; last: number; list?: string[] }

export class Skihuette {
  who?: string; /** the slope, from up here to down there */ top?: P; private foot?: P; rides = 0; private year = -1; /** the day of the contest */ day?: number; jumps: SkiSave["jumps"] = []; /** who has not jumped yet */ private list: string[] = []; /** the furthest jump ever */ best?: SkiSave["best"]; /** snow on the slope */ slide?: SkiSave["slide"]; slides = 0; /** who sits in the haystack today */ hay?: string; fence = false; private last = -999; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 1031 + 139 + Math.floor(this.s.T)); }
  save(): SkiSave { return { v: 1, who: this.who, top: this.top, foot: this.foot, rides: this.rides, year: this.year, day: this.day, jumps: this.jumps, best: this.best, slide: this.slide, slides: this.slides, hay: this.hay, fence: this.fence, last: this.last, list: this.list }; }
  load(d?: SkiSave) { this.who = d?.who; this.top = d?.top; this.foot = d?.foot; this.rides = d?.rides ?? 0; this.year = d?.year ?? -1; this.day = d?.day; this.jumps = d?.jumps ?? []; this.best = d?.best; this.slide = d?.slide; this.slides = d?.slides ?? 0; this.hay = d?.hay; this.fence = d?.fence ?? false; this.last = d?.last ?? -999; this.list = d?.list ?? []; this.reseed(); }
  house() { return this.s.buildings.find((b) => b.kind === "skihuette" && b.construction === undefined); }
  mods(): Partial<Record<Lever, number>>[] { return this.house() && this.top && this.s.winter.cold() ? [{ laune: 0.006, zuzug: 1.02 }] : []; }
  on() { const s = this.s, h = s.hour(); return !!this.house() && !!this.top && !!alive(s, this.who) && s.winter.cold() && !this.slide && h >= SKI.open[0] && h < SKI.open[1] && s.stormUntil <= s.T && !s.krank.quarantine; }
  today() { return this.day === this.s.dayAbs(); }
  private riders(all = false): Agent[] { const b = this.house(); return b ? this.s.living().filter((x) => x.task?.kind === "skifahren" && (all || x.inside === b.id)) : []; }
  /** the highest place within reach whose way down to the hut is free of houses, water and fields */
  private summit(): P | undefined {
    const s = this.s, b = this.house(), m = s.map, W = m.width; if (!b) return undefined; const bx = b.door.x, by = b.door.y; let best: P | undefined, v = -1e9;
    for (let y = Math.max(2, by - SKI.far); y < Math.min(m.height - 2, by + SKI.far + 1); y++) for (let x = Math.max(2, bx - SKI.far); x < Math.min(W - 2, bx + SKI.far + 1); x++) { const d = Math.hypot(x - bx, y - by), i = y * W + x; if (d < SKI.near || d > SKI.far || !s.land.isKnown(i)) continue; const w = (m.elevation[i]! - m.elevation[by * W + bx]!) * 40 + d * 0.25; if (w <= v) continue; const L = this.line([x, y]), n = L.filter(([p, q]) => this.free(p, q)).length; if (n < L.length * 0.9 || !this.free(x, y)) continue; v = w; best = [x, y]; }
    return best;
  }
  private free(x: number, y: number) { const s = this.s, i = y * s.map.width + x, t = s.map.terrain[i]; return t !== "water" && t !== "road" && t !== "plaza" && t !== "field" && !s.gelaende.big[i] && !s.buildings.some((q) => x >= q.x - 1 && x <= q.x + q.w && y >= q.y - 1 && y <= q.y + q.h && q !== this.house()); }
  /** the fields of the slope from the top to just before the hut */
  private line(top: P): P[] { const b = this.house()!, n = Math.max(1, Math.floor(Math.hypot(top[0] - b.door.x, top[1] - b.door.y))), L: P[] = []; for (let i = 0; i < n - 1; i++) L.push([Math.round(top[0] + (b.door.x - top[0]) * i / n), Math.round(top[1] + (b.door.y - top[1]) * i / n)]); return L; }
  /** nobody builds on the slope */
  kept(x: number, y: number) { const p = this.top, q = this.foot; if (!p || !q) return false; const dx = q[0] - p[0], dy = q[1] - p[1], k = clamp(((x - p[0]) * dx + (y - p[1]) * dy) / Math.max(1, dx * dx + dy * dy)); return Math.hypot(x - p[0] - dx * k, y - p[1] - dy * k) < 1.6; }
  private clear() { const s = this.s, m = s.map; for (let y = 0; y < m.height; y++) for (let x = 0; x < m.width; x++) { const i = y * m.width + x; if (m.terrain[i] === "forest" && this.kept(x, y)) m.terrain[i] = "grass"; } m.props = m.props.filter((p) => !this.kept(p.x, p.y)); s.indexWorld(); s.outbox.push(s.initMsg()); }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(), doy = d % 360, y = Math.floor(d / 360); const b = this.house(); this.foot = b ? [b.door.x, b.door.y] : undefined; if (!b) return; if (!this.top) { this.top = this.summit(); if (this.top) this.clear(); } let a = alive(s, this.who); if (a && s.age(a) > 72) a = undefined; if (this.hay && !this.today()) this.hay = undefined;
    if (!a) { a = choose(s, r, (x) => x.info.temperament.sociability * 0.4 + x.info.temperament.curiosity * 0.2 - x.info.temperament.anxiety * 0.3, ["innkeeper", "hunter", "carpenter"], [20, 62]); if (!a) return; const was = this.who; this.who = a.info.id; s.life.addJoy(a, 0.1); s.addChron("event", (was ? T.heir : T.first)(a.info.name), [a.info.id], 0); }
    if (this.day !== undefined && this.day < d) this.day = undefined; if (this.slide && (d >= this.slide.until || this.slide.dug >= 100 || !s.winter.cold())) { this.slide = undefined; s.addChron("misc", s.chronist.say("ski_frei", T.free), [], 0); }
    if (!this.top || !s.winter.cold() || s.krank.quarantine || s.stormUntil > s.T) return; if (doy >= SKI.cup[0] && doy <= SKI.cup[1] && s.isSunday() && this.year !== y && !this.slide) { this.cup(); return; }
    const lv = s.reife.level("avalanche") * (this.fence ? SKI.safe : 1); if (lv > 0 && !this.slide && d - this.last > SKI.pause && r.chance(SKI.bad * lv)) this.down();
  }
  /** the bravest, which is not the same as the best */
  private cup(): boolean {
    const s = this.s, r = this.r, L = s.living().filter((a) => s.age(a) >= 12 && s.age(a) < 60 && a.info.id !== this.who && !s.entw.isVisitor(a) && !s.krank.of(a) && !a.inside?.startsWith("@")).sort((p, q) => p.info.temperament.anxiety - q.info.temperament.anxiety + r.range(-0.3, 0.3)).slice(0, SKI.jumpers); if (L.length < 3) return false;
    this.year = Math.floor(s.dayAbs() / 360); this.day = s.dayAbs(); this.jumps = []; this.hay = undefined; this.list = L.map((a) => a.info.id); s.addChron("festival", s.chronist.say("ski_heute", T.today.map((f) => f(L.length, L[0]!.info.name))), [L[0]!.info.id], 0); return true;
  }
  /** one after the other between half past twelve and three */
  tick() {
    const s = this.s, h = s.hour(); if (!this.today() || h < SKI.jump[0] || this.jumps.length && !this.list.length) return; if (!this.list.length) { this.day = undefined; return; } const n = this.jumps.length, all = n + this.list.length; if (h < SKI.jump[0] + (SKI.jump[1] - SKI.jump[0]) * n / all && h < SKI.jump[1]) return;
    const a = alive(s, this.list.shift()); if (a) { const m = Math.round((8 + (1 - a.info.temperament.anxiety) * 9 + this.r.range(-3, 7)) * 10) / 10; this.jumps.push({ id: a.info.id, name: a.info.name, m }); s.life.addJoy(a, 0.04); } if (this.list.length) return; if (!this.jumps.length) { this.day = undefined; return; } this.win();
  }
  private win() {
    const s = this.s, r = this.r, L = [...this.jumps].sort((p, q) => q.m - p.m), w = L[0]!, a = alive(s, w.id), rec = !this.best || w.m > this.best.m; if (rec) this.best = { name: w.name, m: w.m }; if (a) { const p = Math.min(Math.max(0, s.treasury), SKI.prize); s.treasury -= p; a.coins += p; s.life.addJoy(a, 0.12); s.drama.addRep(a, 0.05); } for (const x of s.living()) if (x.task?.kind === "skischau") s.life.addJoy(x, 0.015);
    s.addChron("festival", s.chronist.say("ski_sieg", T.won.map((f) => f(w.name, w.m))) + (rec && this.year > 0 ? T.record : ""), a ? [a.info.id] : [], 0); const lv = s.reife.level("avalanche"), b = alive(s, L[1]?.id); if (lv > 0 && b && r.chance(0.5 * lv)) this.stack(b);
  }
  // ------------------------------------------------------------ hardship
  private stack(a: Agent) { const s = this.s; this.hay = a.info.name; s.setEmotion(a, "shame", 0.5); s.life.addJoy(a, -0.02); s.addChron("event", s.chronist.say("ski_heu", T.hay.map((f) => f(a.info.name))), [a.info.id], 0); }
  private down(): boolean {
    const s = this.s, r = this.r; if (!this.house() || !this.top || this.slide) return false; const L = this.riders(), a = L.length ? r.pick(L) : undefined; this.last = s.dayAbs(); this.slides++; this.slide = { until: s.dayAbs() + r.int(...SKI.shut), dug: 0, ...(a ? { who: a.info.id } : {}) }; for (const x of L) { s.setEmotion(x, "fear", 0.8); s.life.addJoy(x, -0.04); x.task!.until = s.T; }
    s.addChron("event", s.chronist.say(a ? "ski_lawine_wer" : "ski_lawine", a ? T.buried.map((f) => f(a.info.name)) : T.slide), a ? [a.info.id] : [], 0); if (!this.fence && !s.drama.hasMotion("ski_zaun")) s.drama.motion({ kind: "ext", ext: "ski_zaun", prio: 4 }); return true;
  }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.ski_zaun = { text: () => T.motion(SKI.cost), lean: (a) => a.info.temperament.anxiety * 0.4 + a.info.conscience * 0.4 + (s.treasury > 300 ? 0.1 : -0.4) - 0.1, apply: (_q, pass) => { if (!pass || s.treasury < SKI.cost) return T.motionNo; s.treasury -= SKI.cost; this.fence = true; return T.motionYes; } };
  }
  /** sim.decide, before work: watching the contest, digging; and in the free time skiing and soup */
  watch(a: Agent): boolean {
    const s = this.s, r = this.r, b = this.house(), h = s.hour(); if (!b || s.age(a) < 4 || s.krank.of(a) || s.entw.isVisitor(a) || s.stormUntil > s.T) return false; const { outside } = s.taskHelpers(a);
    if (this.today() && !this.slide && h >= SKI.jump[0] - 1 && h < SKI.jump[1] - 0.3) { if (!r.chance(0.35) || Math.hypot(b.door.x - a.x, b.door.y - a.y) > 70 || s.living().filter((x) => x.task?.kind === "skischau").length >= 36) return false; s.assign(a, outside(s.neighbourTiles(b.door, 3), "idle", (SKI.jump[1] + 0.1 - h) * 60, T.watchWalk, r.pick(T.watch), { kind: "skischau", onDone: (x) => { x.needs.social = clamp(x.needs.social - 0.35); } })); return true; }
    if (!this.slide || s.age(a) < 16 || s.age(a) > 62 || h < 8 || h > 16 || !r.chance(0.06) || s.living().filter((x) => x.task?.kind === "schneeschaufeln").length >= 6) return false; const L = s.neighbourTiles(b.door, 3); if (!L.length) return false;
    s.assign(a, outside(L, "working", r.range(50, 90), T.digWalk, r.pick(T.dig), { kind: "schneeschaufeln", carryWalk: "tools", onDone: (x) => { if (this.slide) this.slide.dug = Math.min(100, this.slide.dug + 9); s.life.addJoy(x, 0.01); } })); return true;
  }
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, b = this.house(), h = s.hour(); if (!b || !this.on() || s.age(a) < 5 || s.krank.of(a) || s.entw.isVisitor(a)) return false; const { inside } = s.taskHelpers(a);
    if (a.info.id === this.who) { s.assign(a, inside(b, "working", r.range(60, 120), T.workWalk, r.pick(T.work), { kind: "skiwart" })); return true; }
    if (h > SKI.open[1] - 1 || s.age(a) > 66 || a.info.temperament.anxiety > 0.85 || !r.chance((s.isSunday() ? 0.16 : 0.08) + a.info.temperament.curiosity * 0.05) || this.riders(true).length >= SKI.seats) return false;
    s.assign(a, inside(b, "idle", r.range(50, 110), T.walk, r.pick(T.ride), { kind: "skifahren", onDone: (x) => { this.rides++; const p = Math.min(Math.max(0, x.coins), SKI.price), w = alive(s, this.who); x.coins -= p; if (w) w.coins += p * 0.5; s.treasury += p * 0.5; s.life.addJoy(x, 0.035); x.needs.hunger = clamp(x.needs.hunger - 0.3); x.needs.social = clamp(x.needs.social - 0.2); } })); return true;
  }
  god(ev: "snow_slide" | "ski_cup") { const s = this.s; if (ev === "snow_slide") { if (!s.winter.cold() || !this.down()) s.addChron("event", this.house() ? T.dry : T.roof, [], 0); return; } this.slide = undefined; if (this.on() && !this.today() && s.hour() < SKI.jump[0] && this.cup()) return; for (const a of s.living()) s.life.addJoy(a, 0.025); s.addChron("festival", this.house() ? T.soup : T.tray, [], 0); }
  notes(a: Agent): string[] { return a.info.id === this.who && this.house() ? [T.note] : []; }
  view(): SkiView | undefined { if (!this.house()) return undefined; const s = this.s, n = this.riders().length, j = this.today(); return { who: alive(s, this.who)?.info.name, rides: this.rides, ...(this.top ? { top: this.top } : {}), ...(this.on() ? { on: true as const } : {}), ...(n ? { in: n } : {}), ...(s.winter.cold() ? { snow: true as const } : {}), ...(j && s.hour() < SKI.jump[1] + 1 ? { cup: this.jumps.length, ...(this.jumps.length ? { jump: { name: this.jumps.at(-1)!.name, m: this.jumps.at(-1)!.m } } : {}) } : {}), ...(this.best ? { best: this.best } : {}), ...(this.slide ? { slide: this.slide.dug } : {}), ...(this.hay && j ? { hay: this.hay } : {}), ...(this.fence ? { fence: true as const } : {}), ...(this.slides ? { slides: this.slides } : {}) }; }
}
