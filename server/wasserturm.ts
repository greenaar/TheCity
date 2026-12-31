// [Water tower] Water comes to the people (server/wasserturm.ts, class Wasserturm, sim.wasserturm).
//  • Project `wasserturm` (150 people, after the steam engine): pipes are laid from the tower outwards, one house after the other. Whoever has a tap
//    no longer carries water in the morning (wasser.ts), and people stay healthier.
//  • Hardship, gate "pipe" (reife.ts): a pipe bursts. A fountain stands in the street and the houses around are dry until it is mended; in winter the
//    water freezes and the children have an ice rink. The council may have the pipes wrapped in straw. God mode: `pipe_bursts` and `free_water`.
import type { Building, TapsView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { alive, choose } from "./amt.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/wasserturm.ts";

export const TAPS = { house: 320, cost: 6, bad: 0.012, frost: 3, safe: 0.2, pause: 40, mend: 1100, near: 9, price: 120, hands: 6, slide: 0.3 };
interface Burst { x: number; y: number; since: number; done: number; ice?: true; dry: string[] }
export interface TurmSave { v: 1; who?: string; taps: string[]; lay: number; burst?: Burst; bursts: number; straw?: boolean; last: number; all?: boolean }

export class Wasserturm {
  who?: string; /** houses with running water */ taps: string[] = []; private lay = 0; burst?: Burst; bursts = 0; straw = false; private last = -999; private all = false; private set = new Set<string>(); private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 907 + 53 + Math.floor(this.s.T)); }
  save(): TurmSave { return { v: 1, who: this.who, taps: this.taps, lay: this.lay, burst: this.burst, bursts: this.bursts, straw: this.straw, last: this.last, all: this.all }; }
  load(d?: TurmSave) { this.who = d?.who; this.taps = d?.taps ?? []; this.set = new Set(this.taps); this.lay = d?.lay ?? 0; this.burst = d?.burst; this.bursts = d?.bursts ?? 0; this.straw = d?.straw ?? false; this.last = d?.last ?? -999; this.all = d?.all ?? false; this.reseed(); }
  house() { return this.s.buildings.find((b) => b.kind === "wasserturm" && b.construction === undefined); }
  private homes(): Building[] { return this.s.buildings.filter((b) => b.kind === "house" && b.construction === undefined); }
  /** wasser.ts: nobody has to fetch water for this house */
  tap(id: string) { return this.set.has(id) && !!this.house() && !this.burst?.dry.includes(id); }
  share() { const H = this.homes(); return H.length && this.house() ? H.filter((b) => this.tap(b.id)).length / H.length : 0; }
  mods(): Partial<Record<Lever, number>>[] { const k = this.share(); return k ? [{ gesund: 1 - 0.05 * k, fleiss: 1 + 0.015 * k, laune: 0.004 * k }] : []; }
  /** the next house the pipe reaches */
  private following(): Building | undefined { const t = this.house(); if (!t) return undefined; let best: Building | undefined, d = 1e9; for (const b of this.homes()) { if (this.set.has(b.id)) continue; const q = Math.hypot(b.x - t.x, b.y - t.y); if (q < d) { d = q; best = b; } } return best; }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(); if (!this.house()) return; let a = alive(s, this.who); if (a && s.age(a) > 66) a = undefined; if (!a) { a = choose(s, r, (x) => x.info.temperament.curiosity * 0.3 + x.info.conscience * 0.3, ["smith", "carpenter"], [18, 58]); if (!a) return; const was = this.who; this.who = a.info.id; s.addChron("event", (was ? T.heir : T.first)(a.info.name), [a.info.id], 0); }
    const n = this.taps.length; this.taps = this.taps.filter((id) => s.bById.get(id)); if (n !== this.taps.length) this.set = new Set(this.taps); const o = this.burst; if (o) { if (o.done >= TAPS.mend) this.mended(); return; } const lv = s.reife.level("pipe") * (this.straw ? TAPS.safe : 1); if (lv > 0 && this.taps.length > 3 && d - this.last > TAPS.pause && r.chance(TAPS.bad * lv * (s.season() === "winter" ? TAPS.frost : 1))) this.crack();
  }
  /** somebody has worked on the pipe for so many minutes */
  private dig(n: number) {
    const s = this.s; this.lay += n; while (this.lay >= TAPS.house) { const b = this.following(); if (!b || s.treasury < TAPS.cost) { this.lay = Math.min(this.lay, TAPS.house); return; } this.lay -= TAPS.house; s.treasury -= TAPS.cost; this.taps.push(b.id); this.set.add(b.id); for (const x of s.living()) if (x.info.homeId === b.id) s.life.addJoy(x, 0.05); const k = this.taps.length; if (k === 1) s.addChron("event", T.firstTap(b.name), [], 0); else if (k % 10 === 0) s.story("taps_zehn", 20, "event", s.chronist.say("taps_zehn", T.more.map((f) => f(k))), [], 0); if (!this.all && !this.following()) { this.all = true; for (const x of s.living()) s.life.addJoy(x, 0.03); s.addChron("festival", T.all(k), [], 0); } }
  }
  // ------------------------------------------------------------ hardship
  private crack(): boolean {
    const s = this.s, r = this.r, H = this.homes().filter((b) => this.set.has(b.id)), b = H.length ? r.pick(H) : undefined; if (!b) return false; const L = s.neighbourTiles(b.door, 2).filter((p) => { const t = s.map.terrain[p.y * s.map.width + p.x]; return t !== "water" && t !== "field"; }), p = L.length ? r.pick(L) : b.door, ice = s.season() === "winter" || !!s.jahr.frost; this.last = s.dayAbs(); this.bursts++;
    this.burst = { x: p.x, y: p.y, since: s.dayAbs(), done: 0, ...(ice ? { ice: true as const } : {}), dry: H.filter((q) => Math.hypot(q.x - b.x, q.y - b.y) < TAPS.near).map((q) => q.id) }; for (const x of s.living()) if (this.burst.dry.includes(x.info.homeId)) s.life.addJoy(x, s.age(x) < 14 && ice ? 0.05 : -0.03); const w = alive(s, this.who); s.addChron("event", s.chronist.say(ice ? "rohr_eis" : "rohr_bruch", (ice ? T.ice : T.crack).map((f) => f(b.name, this.burst!.dry.length))), w ? [w.info.id] : [], 0); if (!this.straw && !s.drama.hasMotion("rohr_stroh")) s.drama.motion({ kind: "ext", ext: "rohr_stroh", prio: 4 }); return true;
  }
  private mended() { const s = this.s, o = this.burst!; this.burst = undefined; this.last = s.dayAbs(); const w = alive(s, this.who); if (w) s.life.addJoy(w, 0.04); s.addChron("misc", s.chronist.say("rohr_ganz", T.mended.map((f) => f(Math.max(1, s.dayAbs() - o.since)))), w ? [w.info.id] : [], 0); }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.rohr_stroh = { text: () => T.motion(TAPS.price), lean: (a) => a.info.conscience * 0.4 + a.info.temperament.anxiety * 0.3 + (this.burst?.dry.includes(a.info.homeId) ? 0.4 : 0) + (s.treasury > 300 ? 0.1 : -0.4) - 0.1, apply: (_q, pass) => { if (!pass || s.treasury < TAPS.price) return T.motionNo; s.treasury -= TAPS.price; this.straw = true; return T.motionYes; } };
  }
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, h = s.hour(), o = this.burst; if (!this.house() || h < 7 || h > 19 || s.krank.of(a) || s.entw.isVisitor(a) || s.stormUntil > s.T) return false; const { outside } = s.taskHelpers(a), me = a.info.id === this.who, age = s.age(a);
    if (o) {
      if (age >= 16 && age < 64 && (me || r.chance(0.05 + a.info.conscience * 0.1)) && s.living().filter((x) => x.task?.kind === "rohrbruch").length < TAPS.hands) { const dur = r.range(60, 110); s.assign(a, outside(s.neighbourTiles(o, 1), "working", dur, T.mendWalk, r.pick(T.mend), { kind: "rohrbruch", carryDo: "tools", onDone: () => { if (this.burst === o) o.done += dur * (me ? 1.5 : 1); } })); return true; }
      if (age >= 4 && age < 15 && Math.hypot(o.x - a.x, o.y - a.y) < 25 && r.chance(TAPS.slide)) { s.assign(a, outside(s.neighbourTiles(o, 2), "idle", r.range(25, 50), T.playWalk, r.pick(o.ice ? T.slide : T.splash), { kind: "rohrspass", onDone: (x) => { s.life.addJoy(x, 0.05); x.needs.social = clamp(x.needs.social - 0.3); } })); return true; } return false;
    }
    const next = me && !s.isSunday() && h < 17 && s.season() !== "winter" && s.treasury >= TAPS.cost + 40 ? this.following() : undefined; if (!next) return false; const dur = r.range(90, 160); s.assign(a, outside(s.neighbourTiles(next.door, 1), "working", dur, T.layWalk, r.pick(T.lay), { kind: "rohre", carryWalk: "tools", carryDo: "tools", onDone: () => this.dig(dur) })); return true;
  }
  god(ev: "pipe_bursts" | "free_water") { const s = this.s; if (ev === "pipe_bursts") { if (this.burst || !this.house() || !this.crack()) s.addChron("event", T.bucket, [], 0); return; } if (this.burst) this.mended(); if (this.house()) this.lay = TAPS.house; this.dig(this.house() ? TAPS.house * 4 : 0); for (const x of s.living()) s.life.addJoy(x, 0.02); s.addChron("festival", this.house() ? T.gift : T.rain, [], 0); }
  notes(a: Agent): string[] { return a.info.id === this.who && this.house() ? [T.note] : []; }
  view(): TapsView | undefined { if (!this.house()) return undefined; const s = this.s, H = this.homes(), o = this.burst, n = !o && s.season() !== "winter" ? this.following() : undefined; return { who: alive(s, this.who)?.info.name, n: this.taps.length, of: H.length, homes: this.taps, ...(n ? { next: n.id } : {}), ...(o ? { burst: { x: o.x, y: o.y, pct: Math.min(100, Math.round(o.done / TAPS.mend * 100)), dry: o.dry.length, ...(o.ice ? { ice: true as const } : {}) } } : {}), ...(this.straw ? { straw: true as const } : {}), ...(this.bursts ? { bursts: this.bursts } : {}) }; }
}
