// [Stork nest] Two on one leg (server/storchennest.ts, class Storchennest, sim.storchennest).
//  • From 30 people on a pair of storks comes in spring and builds a nest on a roof, if possible the same one as last year. They raise two to four young,
//    which learn to fly in early summer, and in autumn all of them leave. As long as they are there, the village insists that they bring the babies.
//  • Hardship, gate "nest" (reife.ts): the nest sits on a chimney, and the house below is full of smoke; or one year the storks do not come back.
//    The council may put a cart wheel on a high pole for them. God mode: `nest_on_chimney` and `stork_luck`.
import type { Building, StorkView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/storchennest.ts";

export const STORCH = { people: 30, come: [6, 34] as const, hatch: 34, fly: 64, go: [182, 204] as const, flue: 0.45, away: 0.2, safe: 0.25, price: 35, watch: 10 };
export interface StorchSave { v: 1; at?: string; since: number; young: number; flue?: boolean; wheel?: { x: number; y: number }; year: number; n: number; raised: number; gone?: number; last?: string; babies: number; from: number }

export class Storchennest {
  /** the building under the nest, or "wheel" */ at?: string; private since = 0; young = 0; /** the nest is on the chimney */ flue = false; wheel?: { x: number; y: number }; /** the last year that was decided */ private year = -1; n = 0; raised = 0;
  /** the year in which nobody came */ gone?: number; /** where they were last year */ private last?: string; babies = 0; private from = 0; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 911 + 59 + Math.floor(this.s.T)); }
  save(): StorchSave { return { v: 1, at: this.at, since: this.since, young: this.young, flue: this.flue, wheel: this.wheel, year: this.year, n: this.n, raised: this.raised, gone: this.gone, last: this.last, babies: this.babies, from: this.from }; }
  load(d?: StorchSave) { this.at = d?.at; this.since = d?.since ?? 0; this.young = d?.young ?? 0; this.flue = d?.flue ?? false; this.wheel = d?.wheel; this.year = d?.year ?? -1; this.n = d?.n ?? 0; this.raised = d?.raised ?? 0; this.gone = d?.gone; this.last = d?.last; this.babies = d?.babies ?? 0; this.from = d?.from ?? 0; this.reseed(); }
  private roof(): Building | undefined { return this.at && this.at !== "wheel" ? this.s.bById.get(this.at) : undefined; }
  mods(): Partial<Record<Lever, number>>[] { return this.at ? [{ laune: 0.003, geburt: 1.03 }] : []; }
  /** the pole stands here */ kept(x: number, y: number) { return this.wheel?.x === x && this.wheel.y === y; }
  private age() { return this.s.dayAbs() - this.since; }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(), y = Math.floor(d / 360), q = d % 360;
    if (this.at) {
      if (this.at !== "wheel" && !this.roof()) { this.at = this.wheel ? "wheel" : undefined; this.flue = false; if (!this.at) return; }
      if (!this.young && this.age() >= STORCH.hatch && this.age() < STORCH.fly && q < 150) { this.young = r.int(2, 4); this.raised += this.young; s.addChron("event", s.chronist.say("storch_kueken", T.hatched.map((f) => f(this.young))), [], 0); }
      if (this.young && this.age() === STORCH.fly) s.addChron("misc", s.chronist.say("storch_flug", T.fly.map((f) => f(this.young))), [], 0);
      for (const b of s.living()) if (b.birthAbs > this.from && s.age(b) < 1) { this.babies++; s.story("storch_baby", 9, "misc", s.chronist.say("storch_baby", T.baby.map((f) => f(b.info.name))), [b.info.id], 0); } this.from = s.T;
      if (this.flue) for (const id of this.roof()?.residents ?? []) { const a = s.agents.get(id); if (a?.alive) { s.life.addJoy(a, -0.004); if (r.chance(0.03)) s.krank.infect(a, "cold"); } }
      if (q >= STORCH.go[1] || q >= STORCH.go[0] && r.chance(0.12) || q < STORCH.come[0]) this.leave(); return;
    }
    if (s.reife.people() < STORCH.people || this.year === y || q < STORCH.come[0] || q > STORCH.come[1] || s.stormUntil > s.T || q < STORCH.come[1] && !r.chance(0.12)) return; this.year = y; this.gone = undefined;
    const lv = s.reife.level("nest"); if (this.n > 0 && lv > 0 && r.chance(STORCH.away * lv * (this.wheel ? STORCH.safe : 1))) { this.stayAway(); return; } this.come(!this.wheel && lv > 0 && r.chance(STORCH.flue * lv));
  }
  private come(flue: boolean): boolean {
    const s = this.s, c = s.tiles.plaza[0], B = s.buildings.filter((b) => b.construction === undefined && b.abandoned === undefined && (b.kind === "house" || !flue && (b.kind === "church" || b.kind === "kornhaus")) && (!flue || (b.residents ?? []).some((id) => s.agents.get(id)?.alive))); const old = this.last && !flue ? B.find((b) => b.id === this.last) : undefined;
    const b = old ?? [...B].sort((p, q) => { const w = (x: Building) => (c ? Math.hypot(x.x - c.x, x.y - c.y) : 0) + (x.kind === "house" ? 0 : -3) + ((x.x * 7 + x.y * 13) % 9); return w(p) - w(q); })[0]; if (!b && !this.wheel) return false;
    this.at = this.wheel ? "wheel" : b!.id; this.flue = flue && !this.wheel; this.since = s.dayAbs(); this.from = s.T; this.young = 0; this.n++; this.last = b?.id; const name = this.wheel ? T.wheelName : b!.name; for (const a of s.living()) s.life.addJoy(a, 0.012);
    s.addChron("event", this.flue ? s.chronist.say("storch_schlot", T.flue.map((f) => f(name))) : this.n === 1 ? T.first(name) : s.chronist.say("storch_da", T.come.map((f) => f(name, !!old || !!this.wheel))), [], 0); if (this.flue) this.ask(); return true;
  }
  private ask() { const s = this.s; if (!this.wheel && !s.drama.hasMotion("storch_rad")) s.drama.motion({ kind: "ext", ext: "storch_rad", prio: 4 }); }
  private leave() { const s = this.s, k = this.young; this.at = undefined; this.flue = false; this.young = 0; s.addChron("misc", s.chronist.say("storch_weg", T.leave.map((f) => f(k + 2))), [], 0); }
  private stayAway() { const s = this.s; this.gone = Math.floor(s.dayAbs() / 360); for (const a of s.living()) s.life.addJoy(a, -0.01); s.addChron("event", s.chronist.say("storch_fehlt", T.missing), [], 0); this.ask(); }
  /** a free place for the pole, not far from the square */
  private pole(): { x: number; y: number } | undefined { const s = this.s, m = s.map, c = s.tiles.plaza[0]; if (!c) return undefined; let best: { x: number; y: number } | undefined, v = 1e9; const grown = new Set(m.props.map((q) => Math.floor(q.y) * m.width + Math.floor(q.x))); for (const p of s.tiles.meadow) { const d = Math.hypot(p.x - c.x, p.y - c.y); if (d < 7 || d > v || grown.has(p.y * m.width + p.x) || s.blocked[p.y * m.width + p.x] || s.freizeit.onPlay(p.x, p.y) || s.buildings.some((b) => p.x >= b.x - 1 && p.x <= b.x + b.w && p.y >= b.y - 1 && p.y <= b.y + b.h || b.door.x === p.x && b.door.y === p.y)) continue; v = d; best = { x: p.x, y: p.y }; } return best; }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.storch_rad = { text: () => T.motion(STORCH.price, this.roof()?.name), lean: (a) => 0.15 + a.info.temperament.curiosity * 0.2 + a.info.conscience * 0.2 + (this.flue && (this.roof()?.residents ?? []).includes(a.info.id) ? 1 : 0) + (s.treasury > 90 ? 0.1 : -0.3) - 0.15, apply: (_q, pass) => { const p = pass && s.treasury >= STORCH.price ? this.pole() : undefined; if (!p) return T.motionNo; s.treasury -= STORCH.price; this.wheel = p; if (this.at) this.at = "wheel"; this.flue = false; return T.motionYes; } };
  }
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, h = s.hour(), g = s.age(a); if (!this.at || h < 7 || h > 20 || g < 4 || s.krank.of(a) || !r.chance(g < 14 ? 0.05 : 0.015 + a.info.temperament.curiosity * 0.02) || s.living().filter((x) => x.task?.kind === "storch").length >= STORCH.watch) return false;
    const at = this.at === "wheel" ? this.wheel! : this.roof()!.door, L = s.neighbourTiles(at, 2); if (!L.length || Math.hypot(at.x - a.x, at.y - a.y) > 30) return false;
    s.assign(a, s.taskHelpers(a).outside(L, "idle", r.range(10, 30), T.walk, r.pick(this.flue && g > 14 ? T.smoke : g < 14 ? T.kids : T.watch), { kind: "storch", onDone: (x) => { s.life.addJoy(x, 0.01); x.needs.curiosity = clamp(x.needs.curiosity - 0.15); } })); return true;
  }
  god(ev: "nest_on_chimney" | "stork_luck") {
    const s = this.s; if (ev === "nest_on_chimney") { if (this.wheel) { s.addChron("event", T.sparrow, [], 0); return; } this.at = undefined; if (!this.come(true)) s.addChron("event", T.sparrow, [], 0); return; }
    this.gone = undefined; if (this.flue) this.at = undefined; this.flue = false; if (!this.at) this.come(false); for (const a of s.living()) s.life.addJoy(a, 0.02); s.addChron("festival", T.luck, [], 0);
  }
  notes(a: Agent): string[] { return this.at && (this.roof()?.residents ?? []).includes(a.info.id) ? [this.flue ? T.noteSmoke : T.note] : []; }
  view(): StorkView | undefined { if (!this.n && this.gone === undefined && !this.wheel) return undefined; const k = this.at, b = this.roof(); return { n: this.n, raised: this.raised, ...(k ? { at: k, name: k === "wheel" ? T.wheelName : b?.name ?? "" } : {}), ...(k && this.young ? { young: this.young, ...(this.age() >= STORCH.fly ? { fly: true as const } : {}) } : {}), ...(this.flue ? { flue: true as const } : {}), ...(this.wheel ? { wheel: this.wheel } : {}), ...(this.gone !== undefined ? { gone: true as const } : {}), ...(this.babies ? { babies: this.babies } : {}) }; }
}
