// [Kite day] The whole village looks up (server/drachentag.ts, class Drachentag, sim.drachentag). The first kite of all comes from the inventors (erfinder.ts).
//  • Once a year in autumn, on a windy afternoon, everybody (50 people) brings a home-made kite to the meadow. One prize for the highest, one for the worst crash.
//  • Hardship, gate "kite" (reife.ts): a kite in the church tower. It hangs there for days, until somebody climbs up. The council may have a wide field marked out.
//    God mode: `kite_in_tower` and `good_wind`.
import type { KiteView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/drachentag.ts";

export const DRACHEN = { people: 50, from: 196, to: 250, hours: [13, 18] as const, fly: 14, show: 9, tower: 0.45, safe: 0.15, hang: [8, 18] as const, cost: 40, reach: 26 };
export interface DrachenSave { v: 1; year: number; day?: number; came: string[]; n: number; best?: string; crash?: string; tower?: { until: number; who: string }; field?: boolean; last: number }

export class Drachentag {
  /** the last year it was held */ private year = -1; day?: number; private came = new Set<string>(); n = 0; best?: string; crash?: string; tower?: { until: number; who: string }; field = false; private last = -999; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 839 + 29 + Math.floor(this.s.T)); }
  save(): DrachenSave { return { v: 1, year: this.year, day: this.day, came: [...this.came], n: this.n, best: this.best, crash: this.crash, tower: this.tower, field: this.field, last: this.last }; }
  load(d?: DrachenSave) { this.year = d?.year ?? -1; this.day = d?.day; this.came = new Set(d?.came ?? []); this.n = d?.n ?? 0; this.best = d?.best; this.crash = d?.crash; this.tower = d?.tower; this.field = d?.field ?? false; this.last = d?.last ?? -999; this.reseed(); }
  on() { const s = this.s, h = s.hour(); return this.day === s.dayAbs() && h >= DRACHEN.hours[0] && h < DRACHEN.hours[1] && s.stormUntil <= s.T; }
  private church() { return this.s.buildings.find((b) => b.kind === "church" && b.construction === undefined); }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(), y = Math.floor(d / 360), q = d % 360; if (this.day !== undefined && this.day < d) this.prizes();
    if (this.tower && d >= this.tower.until) { const L = s.living().filter((x) => s.age(x) >= 15 && s.age(x) < 45 && !s.entw.isVisitor(x) && !x.inside?.startsWith("@")), a = L.length ? r.weighted(L, (x) => 0.05 + x.info.temperament.curiosity * (1 - x.info.temperament.anxiety)) : undefined; this.tower = undefined; if (a) { s.drama.addRep(a, 0.04); s.life.addJoy(a, 0.06); s.addChron("misc", s.chronist.say("drachen_geholt", T.fetched.map((f) => f(a.info.name))), [a.info.id], 0); } }
    if (s.reife.people() < DRACHEN.people || this.year >= y || q < DRACHEN.from || q >= DRACHEN.to || s.krank.quarantine || s.stormUntil > s.T || s.festivalUntil > s.T || !r.chance(q > DRACHEN.to - 6 ? 1 : 0.09)) return; this.year = y; this.day = d; this.came.clear(); s.addChron("festival", T.starts, [], 0);
  }
  private prizes() {
    const s = this.s, r = this.r; this.day = undefined; const L = [...this.came].map((id) => s.agents.get(id)).filter((a): a is Agent => !!a?.alive); this.came.clear(); if (L.length < 2) return; this.n++; const [a, b] = r.shuffle(L) as [Agent, Agent]; this.best = a.info.name; this.crash = b.info.name; for (const x of [a, b]) { x.coins += 3; s.life.addJoy(x, 0.1); s.drama.addRep(x, 0.02); }
    s.addChron("festival", s.chronist.say("drachentag", T.prizes.map((f) => f(a.info.name, b.info.name))), [a.info.id, b.info.id], 0); const lv = s.reife.level("kite") * (this.field ? DRACHEN.safe : 1); if (lv > 0 && r.chance(DRACHEN.tower * lv)) this.stuck(r.pick(L));
  }
  // ------------------------------------------------------------ hardship
  private stuck(a: Agent): boolean { const s = this.s; if (!this.church() || this.tower) return false; this.last = s.dayAbs(); this.tower = { until: s.dayAbs() + this.r.int(...DRACHEN.hang), who: a.info.name }; s.life.addJoy(a, -0.05); s.addChron("event", s.chronist.say("drachen_turm", T.tower.map((f) => f(a.info.name))), [a.info.id], 0); if (!this.field && !s.drama.hasMotion("drachen_wiese")) s.drama.motion({ kind: "ext", ext: "drachen_wiese", prio: 3 }); return true; }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.drachen_wiese = { text: () => T.motion(DRACHEN.cost), lean: (a) => a.info.conscience * 0.3 + a.info.temperament.anxiety * 0.3 + (a.info.job === "priest" ? 0.5 : 0) + (s.treasury > 120 ? 0.05 : -0.3) - 0.1, apply: (_q, pass) => { if (!pass || s.treasury < DRACHEN.cost) return T.motionNo; s.treasury -= DRACHEN.cost; this.field = true; return T.motionYes; } };
  }
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r; if (!this.on() || s.age(a) < 5 || s.krank.of(a) || !r.chance(s.age(a) < 15 ? 0.7 : 0.2 + a.info.temperament.curiosity * 0.25)) return false; const c = s.tiles.plaza[0]; if (!c) return false; const L = s.tiles.meadow.filter((p) => Math.abs(p.x - c.x) < DRACHEN.reach && Math.abs(p.y - c.y) < DRACHEN.reach && !s.blocked[p.y * s.map.width + p.x]); if (!L.length) return false; const fly = s.living().filter((x) => x.task?.kind === "drachentag").length < DRACHEN.fly;
    s.assign(a, s.taskHelpers(a).outside(L, fly ? "idle" : "talking", r.range(40, 90), T.walk, r.pick(fly ? T.fly : T.watch), { kind: fly ? "drachentag" : "drachen_schau", onDone: (x) => { if (fly) this.came.add(x.info.id); s.life.addJoy(x, 0.03); x.needs.curiosity = clamp(x.needs.curiosity - 0.35); x.needs.social = clamp(x.needs.social - 0.25); } })); return true;
  }
  god(ev: "kite_in_tower" | "good_wind") { const s = this.s; if (ev === "kite_in_tower") { const L = s.living().filter((x) => s.age(x) >= 6 && s.age(x) < 40); if (!L.length || !this.stuck(this.r.pick(L))) s.addChron("event", T.tree, [], 0); return; } if (this.day === undefined) { this.day = s.dayAbs(); this.came.clear(); } for (const x of s.living()) s.life.addJoy(x, 0.02); s.addChron("festival", T.wind, [], 0); }
  view(): KiteView | undefined { const s = this.s; if (!this.n && this.day === undefined && !this.tower) return undefined; const K = this.on() ? s.living().filter((x) => x.task?.kind === "drachentag" && x.phase === "do").slice(0, DRACHEN.show).map((x) => x.info.id) : []; return { n: this.n, ...(this.on() ? { on: true as const } : {}), ...(K.length ? { up: K } : {}), ...(this.best ? { best: this.best } : {}), ...(this.crash ? { crash: this.crash } : {}), ...(this.tower ? { tower: Math.max(1, this.tower.until - s.dayAbs()) } : {}), ...(this.field ? { field: true as const } : {}) }; }
}
