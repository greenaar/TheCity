// [Beavers] A family at the edge of the village (server/biber.ts, class Biber, sim.biber).
//  • From 40 people on beavers may settle beside the river. Their pond grows, they fell a few trees, other animals come to drink, and people go to look at
//    them in the evening.
//  • The council decides (vote `biber_frage`): leave them in peace, or not. Then it decides once more (`biber_umzug`): carry them to a quieter place, or open
//    the dam. An open dam is closed again within weeks; after the second time they move away by themselves.
//  • Hardship, gate "beaverpond" (reife.ts): the pond reaches the gardens. The council may have a pipe laid through the dam, which the beavers never notice.
//    God mode: `beaver_flood` and `beaver_family`.
import type { BeaverView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { Rng, clamp } from "./rng.ts";
import { freeSpot } from "./platz.ts";
import { T } from "./text/biber.ts";

export const BIBER = { people: 40, day: 50, come: 0.045, w: 4, h: 3, near: [12, 32] as const, far: [30, 62] as const, bank: 3.5, grow: 3, ask: 55, again: 120, most: 6, every: 5, trees: 7, reach: 8, rest: [120, 220] as const, seep: 0.02, pause: 80, cost: 40, safe: 0.1, wade: 7 };
interface Den { x: number; y: number; since: number; /** how full the pond is */ pct: number; n: number; trees: number }
export interface BiberSave { v: 1; den?: Den; kept: boolean; pipe: boolean; moved: number; opened: number; floods: number; asked: number; back: number; last: number; seen: number }

export class Biber {
  den?: Den; /** the council wants them to stay */ kept = false; pipe = false; moved = 0; opened = 0; floods = 0; private asked = -999; private back = 0; private last = -999; private seen = 0; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 877 + 29 + Math.floor(this.s.T)); }
  save(): BiberSave { return { v: 1, den: this.den, kept: this.kept, pipe: this.pipe, moved: this.moved, opened: this.opened, floods: this.floods, asked: this.asked, back: this.back, last: this.last, seen: this.seen }; }
  load(d?: BiberSave) { this.den = d?.den; this.kept = d?.kept ?? false; this.pipe = d?.pipe ?? false; this.moved = d?.moved ?? 0; this.opened = d?.opened ?? 0; this.floods = d?.floods ?? 0; this.asked = d?.asked ?? -999; this.back = d?.back ?? 0; this.last = d?.last ?? -999; this.seen = d?.seen ?? 0; this.reseed(); }
  mods(): Partial<Record<Lever, number>>[] { return this.den && this.den.pct > 50 ? [{ fisch: 1.03, laune: 0.002 }] : []; }
  keep(): [number, number, number, number] | undefined { const o = this.den; return o && [o.x, o.y, BIBER.w, BIBER.h]; }
  /** sim.walkCost: nobody likes to walk through the pond */
  wade(i: number) { const o = this.den; if (!o || o.pct < 20) return 0; const W = this.s.map.width, x = i % W, y = (i - x) / W; return x >= o.x && y >= o.y && x < o.x + BIBER.w && y < o.y + BIBER.h ? BIBER.wade : 0; }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(), o = this.den;
    if (!o) { if (d >= this.back && d >= BIBER.day && s.season() !== "winter" && s.reife.people() >= BIBER.people && r.chance(BIBER.come)) this.settle(BIBER.near); return; }
    if (s.buildings.some((b) => b.x < o.x + BIBER.w && b.x + b.w > o.x && b.y < o.y + BIBER.h && b.y + b.h > o.y)) { this.den = undefined; this.back = d + 30; return; } const winter = s.season() === "winter"; if (!winter) o.pct = Math.min(100, o.pct + BIBER.grow); if (d % 360 === 75 && o.n < BIBER.most) { const k = r.int(1, 2); o.n = Math.min(BIBER.most, o.n + k); s.story("biber_jung", 200, "misc", T.young[k - 1]!, [], 0); }
    if (!winter && o.trees < BIBER.trees && (d - o.since) % BIBER.every === 2 && s.forst.gnaw(o.x + BIBER.w / 2, o.y + BIBER.h / 2, BIBER.reach)) { o.trees++; s.story("biber_baum", 40, "misc", r.pick(T.tree), [], 0); }
    if (o.pct > 60 && o.pct - BIBER.grow <= 60) s.story("biber_voegel", 60, "discovery", r.pick(T.birds), [], 0);
    if (!this.kept && o.pct >= BIBER.ask && d - this.asked > BIBER.again && !s.drama.hasMotion("biber_frage") && !s.drama.hasMotion("biber_umzug")) { this.asked = d; s.drama.motion({ kind: "ext", ext: "biber_frage", prio: 4 }); }
    const lv = s.reife.level("beaverpond") * (this.pipe ? BIBER.safe : 1); if (lv > 0 && o.pct > 85 && !winter && d - this.last > BIBER.pause && r.chance(BIBER.seep * lv)) this.flood();
  }
  /** a place on dry land right beside the river, `from`–`to` steps from the square */
  private settle([from, to]: readonly [number, number], god = false): boolean {
    const s = this.s, c = s.entw.center(), R = s.tiles.river.filter((p) => Math.hypot(p.x - c.x, p.y - c.y) < to + 6), dist = (x: number, y: number) => { let b = 99; for (const p of R) { const q = Math.abs(p.x - x - 1.5) + Math.abs(p.y - y - 1); if (q < b) b = q; } return b; }; if (!R.length) return false;
    const p = freeSpot(s, BIBER.w, BIBER.h, c, from, to, (x, y) => { const q = dist(x, y); return q > BIBER.bank + 1 ? 500 : q * 2; }); if (!p || dist(p.x, p.y) > BIBER.bank + 1) return false;
    const first = !this.seen; this.seen++; this.den = { ...p, since: s.dayAbs(), pct: god ? 60 : 8, n: 2, trees: 0 }; s.renew(); s.addChron("discovery", s.chronist.say("biber_da", first ? T.first : T.again), [], 0); return true;
  }
  // ------------------------------------------------------------ hardship
  private flood() { const s = this.s, n = s.economy.trample(2, 0.65, 0.88); this.last = s.dayAbs(); this.floods++; const L = s.living().filter((a) => a.info.job === "farmer"); for (const a of L) s.life.addJoy(a, -0.02); const a = L.length ? this.r.pick(L) : undefined; s.addChron("event", s.chronist.say("biber_flut", T.flood.map((f) => f(a?.info.name ?? T.somebody, n > 0))), a ? [a.info.id] : [], 0); if (!this.pipe && !s.drama.hasMotion("biber_rohr")) s.drama.motion({ kind: "ext", ext: "biber_rohr", prio: 4 }); }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.biber_frage = { text: () => T.motion, lean: (a) => a.info.temperament.curiosity * 0.5 + a.info.conscience * 0.3 + (s.age(a) < 25 ? 0.2 : 0) - (["farmer", "woodcutter", "miller"].includes(a.info.job) ? 0.35 : 0) - this.floods * 0.08 - 0.15, apply: (_q, pass) => { if (!this.den) return T.gone; if (pass) { this.kept = true; return T.motionYes; } s.drama.motion({ kind: "ext", ext: "biber_umzug", prio: 4 }); return T.motionNo; } };
    s.drama.extMotions.biber_umzug = { text: () => T.moveMotion, lean: (a) => a.info.conscience * 0.5 + a.info.temperament.sociability * 0.2 - a.info.temperament.stubbornness * 0.4 + 0.1, apply: (_q, pass) => { if (!this.den) return T.gone; if (pass) { const n = this.den.n, old = this.den; if (this.settle(BIBER.far)) { this.den!.n = n; this.moved++; this.kept = true; return T.moved; } this.den = old; } return this.open(); } };
    s.drama.extMotions.biber_rohr = { text: () => T.pipeMotion(BIBER.cost), lean: (a) => a.info.conscience * 0.3 + a.info.temperament.curiosity * 0.3 + (a.info.job === "farmer" ? 0.3 : 0) + (s.treasury > 120 ? 0.1 : -0.3), apply: (_q, pass) => { if (!pass || s.treasury < BIBER.cost) return T.pipeNo; s.treasury -= BIBER.cost; this.pipe = true; return T.pipeYes; } };
  }
  private open() { this.opened++; this.pipe = false; if (this.opened >= 2) { this.den = undefined; this.back = this.s.dayAbs() + this.r.int(...BIBER.rest); this.opened = 0; this.s.renew(); return T.left; } this.den!.pct = 10; return T.openedDam; }
  /** in the evening, very quietly, to the pond */
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, o = this.den, h = s.hour(); if (!o || o.pct < 30 || h < 16.5 || h > 21 || s.season() === "winter" || s.stormUntil > s.T || s.age(a) < 4 || s.entw.isVisitor(a) || s.krank.of(a) || !r.chance(s.age(a) < 14 ? 0.05 : 0.025) || Math.hypot(o.x - a.x, o.y - a.y) > 45 || s.living().filter((x) => x.task?.kind === "biber").length >= 6) return false;
    const L = s.neighbourTiles({ x: o.x + 1, y: o.y + 1 }, 4).filter((p) => !this.wade(p.y * s.map.width + p.x)); if (!L.length) return false; s.assign(a, s.taskHelpers(a).outside(L, "exploring", r.range(20, 45), T.walk, r.pick(T.look), { kind: "biber", onDone: (x) => { s.life.addJoy(x, 0.018); x.needs.curiosity = clamp(x.needs.curiosity - 0.35); } })); return true;
  }
  god(ev: "beaver_flood" | "beaver_family") { const s = this.s; if (ev === "beaver_flood") { if (this.den) { this.den.pct = 100; this.flood(); } else s.addChron("event", T.noBeavers, [], 0); return; } for (const a of s.living()) s.life.addJoy(a, 0.015); if (this.den) { this.den.n = Math.min(BIBER.most, this.den.n + 2); s.addChron("festival", T.family, [], 0); } else if (!this.settle(BIBER.near, true) && !this.settle(BIBER.far, true)) s.addChron("event", T.passing, [], 0); }
  notes(_a: Agent): string[] { return []; }
  view(): BeaverView | undefined { const o = this.den; return o && { x: o.x, y: o.y, w: BIBER.w, h: BIBER.h, pct: Math.round(o.pct), n: o.n, trees: o.trees, ...(this.kept ? { kept: true as const } : {}), ...(this.pipe ? { pipe: true as const } : {}), ...(this.moved ? { moved: this.moved } : {}), ...(this.floods ? { floods: this.floods } : {}) }; }
}
