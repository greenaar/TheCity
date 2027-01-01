// [Wash day] Everybody's linen on one line (server/waschtag.ts, class Waschtag, sim.waschtag). The weekly laundry of single households stays with wasser.ts.
//  • Every twelve days, not on Sundays and not in winter, the village (45 people) washes together: at the washhouse, or by the river while there is none.
//    Whoever comes hears everything, twice. Afterwards the sheets hang on long lines until evening.
//  • Hardship, gate "sock" (reife.ts): somebody else's red sock. The whole village wears pink for some days. The council may have coloured things washed apart.
//    God mode: `red_sock` and `soap_day`.
import type { WashView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/waschtag.ts";

export const WASCH = { people: 45, every: 12, from: 8.5, to: 13, dry: 18.5, hands: 12, price: 30, sock: 0.22, safe: 0.15, pink: [4, 7] as const, pause: 60 };
export interface WaschSave { v: 1; next: number; day?: number; n: number; socks: number; pink?: number; rule?: boolean; last: number; came: number }

export class Waschtag {
  private next = -1; /** the day it is on */ day?: number; n = 0; socks = 0; /** everything is pink until this day */ pink?: number; rule = false; private last = -999; private came = 0; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 829 + 17 + Math.floor(this.s.T)); }
  save(): WaschSave { return { v: 1, next: this.next, day: this.day, n: this.n, socks: this.socks, pink: this.pink, rule: this.rule, last: this.last, came: this.came }; }
  load(d?: WaschSave) { this.next = d?.next ?? -1; this.day = d?.day; this.n = d?.n ?? 0; this.socks = d?.socks ?? 0; this.pink = d?.pink; this.rule = d?.rule ?? false; this.last = d?.last ?? -999; this.came = d?.came ?? 0; this.reseed(); }
  mods(): Partial<Record<Lever, number>>[] { return this.n ? [{ laune: 0.002, gesund: 0.99 }] : []; }
  private today() { return this.day === this.s.dayAbs(); }
  on() { const h = this.s.hour(); return this.today() && h >= WASCH.from && h < WASCH.to && this.s.stormUntil <= this.s.T; }
  /** the lines are full */
  private hung() { const h = this.s.hour(); return this.today() && h >= WASCH.from + 1 && h < WASCH.dry; }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(); if (this.pink !== undefined && d >= this.pink) { this.pink = undefined; s.story("wasch_weiss", 20, "misc", T.white, [], 0); }
    if (this.day !== undefined && this.day < d) { this.day = undefined; if (this.came > 2) { this.n++; const lv = s.reife.level("sock") * (this.rule ? WASCH.safe : 1); if (lv > 0 && d - this.last > WASCH.pause && r.chance(WASCH.sock * lv)) this.sock(); else s.story("waschtag", 24, "misc", s.chronist.say("waschtag", T.done.map((f) => f(this.came))), [], 0); } this.came = 0; }
    if (s.reife.people() < WASCH.people || s.krank.quarantine) return; if (this.next < 0) this.next = d + r.int(2, 6); if (d < this.next || s.isSunday() || s.season() === "winter" || s.stormUntil > s.T) return; this.day = d; this.next = d + WASCH.every;
  }
  // ------------------------------------------------------------ hardship
  private sock() { const s = this.s, r = this.r, L = s.living().filter((x) => s.age(x) >= 14 && !s.entw.isVisitor(x)), a = L.length ? r.pick(L) : undefined; if (!a) return; this.last = s.dayAbs(); this.socks++; this.pink = s.dayAbs() + r.int(...WASCH.pink); for (const x of L) s.life.addJoy(x, x === a ? -0.05 : -0.006); s.addChron("event", s.chronist.say("rote_socke", T.sock.map((f) => f(a.info.name))), [a.info.id], 0); if (!this.rule && !s.drama.hasMotion("wasch_regel")) s.drama.motion({ kind: "ext", ext: "wasch_regel", prio: 3 }); }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.wasch_regel = { text: () => T.motion(WASCH.price), lean: (a) => a.info.conscience * 0.5 + a.info.temperament.anxiety * 0.2 - a.info.temperament.curiosity * 0.3 + (s.treasury > 90 ? 0.1 : -0.3), apply: (_q, pass) => { if (!pass || s.treasury < WASCH.price) return T.motionNo; s.treasury -= WASCH.price; this.rule = true; return T.motionYes; } };
  }
  /** sim.decide, before work: it is a morning off for whoever washes */
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r; if (!this.on() || s.age(a) < 12 || s.entw.isVisitor(a) || s.krank.of(a) || !r.chance(0.12 + a.info.temperament.sociability * 0.12) || s.living().filter((x) => x.task?.kind === "waschtag").length >= WASCH.hands) return false; const w = s.wasser.washhouse(), home = s.taskHelpers(a).home, L = w ? s.neighbourTiles(w.door, 2) : s.tiles.river.filter((p) => Math.hypot(p.x - home.door.x, p.y - home.door.y) < 18); if (!L.length) return false;
    s.assign(a, s.taskHelpers(a).outside(L, "working", r.range(50, 100) * s.seife.quick() /* [Soap maker] */, T.walk, r.pick(T.work), { kind: "waschtag", onDone: (x) => { this.came++; x.needs.social = clamp(x.needs.social - 0.45); s.life.addJoy(x, 0.015); const o = s.living().filter((y) => y !== x && y.task?.kind === "waschtag" && y.phase === "do"); if (o.length) { const y = r.pick(o); s.setRel(x, y, (x.rel[y.info.id] ?? 0) + 0.03); s.setRel(y, x, (y.rel[x.info.id] ?? 0) + 0.03); } } })); return true;
  }
  god(ev: "red_sock" | "soap_day") { const s = this.s; if (ev === "red_sock") { this.sock(); return; } this.pink = undefined; for (const x of s.living()) s.life.addJoy(x, 0.02); s.addChron("festival", T.soap, [], 0); }
  /** the piece of river nearest to the square */
  private bank() { const c = this.s.tiles.plaza[0]; let best: { x: number; y: number } | undefined, d = 1e9; if (c) for (const p of this.s.tiles.river) { const q = Math.hypot(p.x - c.x, p.y - c.y); if (q < d) { d = q; best = p; } } return best; }
  view(): WashView | undefined {
    const s = this.s; if (!this.n && this.day === undefined && this.pink === undefined) return undefined; const R = this.hung() ? s.wasser.washhouse()?.door ?? this.bank() : undefined;
    return { n: this.n, ...(this.on() ? { on: true as const } : {}), ...(R ? { line: { x: R.x, y: R.y } } : {}), ...(this.pink !== undefined ? { pink: Math.max(1, this.pink - s.dayAbs()) } : {}), next: Math.max(0, (this.day ?? this.next) - s.dayAbs()), ...(this.rule ? { rule: true as const } : {}), ...(this.socks ? { socks: this.socks } : {}) };
  }
}
