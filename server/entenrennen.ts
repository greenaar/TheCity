// [Duck race] Numbers on wood, coins on numbers (server/entenrennen.ts, class Entenrennen, sim.entenrennen).
//  • From 80 people on, once a year on a Sunday in early summer, wooden ducks race across a pond the village has dug itself (erdbau.ts). People carve them, name
//    them and bet on them. Nobody can steer a duck, which does not stop anybody from trying.
//  • Hardship, gate "ducks" (reife.ts): the real ducks have other plans and lead the field into the reeds. The council may pay for a net. God mode: `ducks_away`
//    and `duck_race`.
import type { DucksView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import { alive } from "./amt.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/entenrennen.ts";

export const ENTEN = { people: 80, doy: [96, 170] as const, at: [14, 16.5] as const, ducks: 6, bet: 2, crowd: 34, bad: 0.55, net: 35 };
interface Duck { id: string; name: string; by: string; v: number; p: number }
export interface EntenSave { v: 1; year: number; day?: number; L: Duck[]; bets: Record<string, number>; done?: string; away?: boolean; n: number; best?: { name: string; by: string }; aways: number; net?: boolean }

export class Entenrennen {
  private year = -1; day?: number; L: Duck[] = []; bets: Record<string, number> = {}; /** name of the duck that won */ done?: string; /** led astray by real ducks */ away = false; n = 0; best?: EntenSave["best"]; aways = 0; net = false; private r = new Rng(1); private registered = false; private at = 0;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 1091 + 229 + Math.floor(this.s.T)); }
  save(): EntenSave { return { v: 1, year: this.year, day: this.day, L: this.L, bets: this.bets, done: this.done, away: this.away, n: this.n, best: this.best, aways: this.aways, net: this.net }; }
  load(d?: EntenSave) { this.year = d?.year ?? -1; this.day = d?.day; this.L = d?.L ?? []; this.bets = d?.bets ?? {}; this.done = d?.done; this.away = d?.away ?? false; this.n = d?.n ?? 0; this.best = d?.best; this.aways = d?.aways ?? 0; this.net = d?.net ?? false; this.reseed(); }
  today() { return this.day === this.s.dayAbs(); }
  daily() {
    this.register(); const s = this.s, d = s.dayAbs(), y = Math.floor(d / 360), doy = d % 360; if (this.day !== undefined && this.day < d) { this.day = undefined; this.L = []; this.bets = {}; this.done = undefined; this.away = false; }
    if (this.day === undefined && this.year !== y && s.isSunday() && doy >= ENTEN.doy[0] && doy <= ENTEN.doy[1] && s.reife.people() >= ENTEN.people && !s.krank.quarantine && s.stormUntil <= s.T) this.call();
  }
  private call(): boolean {
    const s = this.s, r = this.r, p = s.erdbau.pond(), A = r.shuffle(s.living().filter((a) => s.age(a) >= 6 && s.age(a) < 75 && !s.entw.isVisitor(a) && !a.inside?.startsWith("@") && !s.krank.of(a))).slice(0, ENTEN.ducks); if (!p || A.length < 3) return false; const N = r.shuffle(T.names.slice());
    this.year = Math.floor(s.dayAbs() / 360); this.day = s.dayAbs(); this.done = undefined; this.away = false; this.bets = {}; this.L = A.map((a, i) => ({ id: a.info.id, name: N[i % N.length]!, by: a.info.name, v: r.range(0.75, 1.25), p: 0 })); this.at = 0; s.addChron("festival", s.chronist.say("enten_heute", T.today.map((f) => f(this.L[0]!.name, this.L.length))), A.slice(0, 2).map((a) => a.info.id), 0); return true;
  }
  running() { const h = this.s.hour(); return this.today() && !this.done && h >= ENTEN.at[0] && h < ENTEN.at[1] + 1; }
  tick() {
    const s = this.s; if (!this.today() || this.done || s.hour() < ENTEN.at[0]) return; const dt = this.at ? Math.min(30, s.T - this.at) : 0; this.at = s.T; const len = (ENTEN.at[1] - ENTEN.at[0]) * 60 * 0.8, was = Math.max(...this.L.map((q) => q.p)); for (const q of this.L) q.p = Math.min(1, q.p + dt / len * q.v * this.r.range(0.4, 1.6)); const now = Math.max(...this.L.map((q) => q.p));
    const lv = s.reife.level("ducks"); if (was < 0.5 && now >= 0.5 && lv > 0 && !this.net && this.r.chance(ENTEN.bad * lv)) this.astray(); if (now >= 1 || s.hour() > ENTEN.at[1] + 0.5) this.win([...this.L].sort((p, q) => q.p - p.p)[0]!);
  }
  private astray(): boolean { const s = this.s; if (!this.today() || this.done || this.away) return false; this.away = true; this.aways++; for (const q of this.L) { q.p = Math.max(0.1, q.p - 0.3); q.v = this.r.range(0.7, 1.3); } for (const a of s.living()) if (a.task?.kind === "entenschau") s.setEmotion(a, "joy", 0.4); s.addChron("event", s.chronist.say("enten_weg", T.away), [], 0); if (!this.net && !s.drama.hasMotion("enten_netz")) s.drama.motion({ kind: "ext", ext: "enten_netz", prio: 4 }); return true; }
  private win(q: Duck) {
    const s = this.s, k = this.L.indexOf(q), a = alive(s, q.id); this.done = q.name; this.n++; this.best = { name: q.name, by: q.by }; const W = Object.entries(this.bets).filter(([, i]) => i === k), pot = Object.keys(this.bets).length * ENTEN.bet; for (const [id] of W) { const x = alive(s, id); if (x) { x.coins += pot / W.length; s.life.addJoy(x, 0.05); } } if (!W.length) s.treasury += pot; if (a) { s.life.addJoy(a, 0.12); s.drama.addRep(a, 0.03); s.setEmotion(a, "joy", 1); } for (const x of s.living()) if (x.task?.kind === "entenschau") s.life.addJoy(x, 0.015); s.addChron("festival", s.chronist.say("enten_sieg", T.won.map((f) => f(q.name, q.by, W.length))), a ? [a.info.id] : [], 0);
  }
  private register() { if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s; s.drama.extMotions.enten_netz = { text: () => T.motion(ENTEN.net), lean: (a) => a.info.temperament.sociability * 0.3 + a.info.conscience * 0.2 + (s.treasury > 150 ? 0.15 : -0.4), apply: (_q, pass) => { if (!pass || s.treasury < ENTEN.net) return T.motionNo; s.treasury -= ENTEN.net; this.net = true; return T.motionYes; } }; }
  /** sim.decide, before anything else on that Sunday: around the pond */
  watch(a: Agent): boolean {
    const s = this.s, r = this.r, h = s.hour(), p = s.erdbau.pond(); if (!this.today() || this.done || !p || h < ENTEN.at[0] - 1 || h > ENTEN.at[1] || s.age(a) < 4 || s.krank.of(a) || s.stormUntil > s.T) return false; const own = this.L.some((q) => q.id === a.info.id); if (!own && !r.chance(0.3) || s.living().filter((x) => x.task?.kind === "entenschau").length >= ENTEN.crowd) return false;
    const L = s.neighbourTiles({ x: Math.floor(p.x), y: Math.floor(p.y) }, Math.ceil(p.r) + 2).filter((q) => { const d = Math.hypot(q.x + 0.5 - p.x, q.y + 0.5 - p.y); return d > p.r + 0.2 && d < p.r + 2.4 && s.map.terrain[q.y * s.map.width + q.x] !== "water"; }); if (!L.length) return false;
    if (s.age(a) >= 14 && a.coins >= ENTEN.bet && this.bets[a.info.id] === undefined && h < ENTEN.at[0] + 0.3 && r.chance(0.6)) { a.coins -= ENTEN.bet; this.bets[a.info.id] = own ? this.L.findIndex((q) => q.id === a.info.id) : r.int(0, this.L.length - 1); } s.assign(a, s.taskHelpers(a).outside(L, "idle", Math.max(20, (ENTEN.at[1] + 0.2 - h) * 60), T.walk, r.pick(own ? T.own : T.watch), { kind: "entenschau", onDone: (x) => { x.needs.social = clamp(x.needs.social - 0.35); } })); return true;
  }
  god(ev: "ducks_away" | "duck_race") { const s = this.s; if (ev === "ducks_away") { if (!this.astray()) s.addChron("event", T.parade, [], 0); return; } if (!this.today() && s.hour() < ENTEN.at[0] && this.call()) return; for (const a of s.living()) s.life.addJoy(a, 0.02); s.addChron("festival", T.tub, [], 0); }
  notes(a: Agent): string[] { const q = this.L.find((x) => x.id === a.info.id); return q ? [T.note(q.name)] : []; }
  view(): DucksView | undefined { const p = this.s.erdbau.pond(); if (!p && !this.n) return undefined; return { n: this.n, ...(p ? { at: p } : {}), ...(this.today() ? { today: true as const, L: this.L.map((q) => ({ name: q.name, p: Math.round(q.p * 100) / 100 })), bets: Object.keys(this.bets).length } : {}), ...(this.running() ? { on: true as const } : {}), ...(this.done && this.today() ? { won: this.done } : {}), ...(this.best ? { best: this.best } : {}), ...(this.away ? { away: true as const } : {}), ...(this.net ? { net: true as const } : {}), ...(this.aways ? { aways: this.aways } : {}) }; }
}
