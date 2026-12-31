// [Night market] Paper lanterns on the square (server/nachtmarkt.ts, class Nachtmarkt, sim.nachtmarkt).
//  • From day 120 on and with 40 people there is a market after sunset every nine to fourteen days in summer: lanterns, food stalls, somebody who tells stories.
//    People spend a coin or two, one part goes to the chest. Two people who like each other like each other more afterwards.
//  • Hardship, gate "lantern" (reife.ts): a paper lantern catches fire and a stall burns. The council may pay for glass. God mode: `lantern_fire` and
//    `night_of_wishes` (everybody lets a lantern with a wish rise).
import type { NightMarketView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import { Rng } from "./rng.ts";
import { T } from "./text/nachtmarkt.ts";

export const NACHTMARKT = { day: 120, people: 40, summer: [92, 178] as const, every: [9, 14] as const, from: 18.2, to: 22, seats: 70, fire: 0.09, pause: 40, cost: 45, safe: 0.2 };
export interface NachtmarktSave { v: 1; today?: number; wish?: boolean; seen: string[]; n: number; visits: number; pairs: number; glass?: boolean; fires: number; next: number; last: number }

export class Nachtmarkt {
  /** the evening it takes place */ today?: number; /** lanterns with wishes rise tonight */ wish = false; seen: string[] = []; n = 0; visits = 0; pairs = 0; glass = false; fires = 0; private next = 0; private last = -999; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 613 + 137 + Math.floor(this.s.T)); }
  save(): NachtmarktSave { return { v: 1, today: this.today, wish: this.wish, seen: this.seen, n: this.n, visits: this.visits, pairs: this.pairs, glass: this.glass, fires: this.fires, next: this.next, last: this.last }; }
  load(d?: NachtmarktSave) { this.today = d?.today; this.wish = d?.wish ?? false; this.seen = d?.seen ?? []; this.n = d?.n ?? 0; this.visits = d?.visits ?? 0; this.pairs = d?.pairs ?? 0; this.glass = d?.glass ?? false; this.fires = d?.fires ?? 0; this.next = d?.next ?? 0; this.last = d?.last ?? -999; this.reseed(); }
  private ag(id?: string): Agent | undefined { const a = id ? this.s.agents.get(id) : undefined; return a?.alive ? a : undefined; }
  on() { const s = this.s, h = s.hour(); return this.today === s.dayAbs() && h >= NACHTMARKT.from && h < NACHTMARKT.to && s.stormUntil <= s.T; }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(), doy = d % 360; if (this.today !== undefined && this.today < d) this.after();
    if (this.today !== undefined || d < NACHTMARKT.day || d < this.next || doy < NACHTMARKT.summer[0] || doy > NACHTMARKT.summer[1] || s.reife.people() < NACHTMARKT.people || s.krank.quarantine || s.land.ration > 0 || s.stormUntil > s.T || s.zirkus.show) return;
    this.next = d + r.int(...NACHTMARKT.every); this.today = d; this.seen = []; if (!this.n) s.addChron("festival", T.first, [], 0);
  }
  /** the morning after */
  private after() {
    const s = this.s, r = this.r, V = this.seen.map((id) => this.ag(id)).filter((a): a is Agent => !!a); this.today = undefined; this.wish = false; this.seen = []; if (V.length < 5) return; this.n++; this.visits += V.length;
    const S = V.filter((a) => !a.spouse && s.age(a) >= 18 && s.age(a) < 60); let best: [Agent, Agent] | undefined, v = 0.15; for (const a of S) for (const b of S) if (a !== b && a.info.name.split(" ").at(-1) !== b.info.name.split(" ").at(-1) && Math.abs(s.age(a) - s.age(b)) < 12) { const k = Math.min(a.rel[b.info.id] ?? 0, b.rel[a.info.id] ?? 0) + r.range(0, 0.1); if (k > v) { v = k; best = [a, b]; } }
    if (best && r.chance(0.6)) { const [a, b] = best; this.pairs++; for (const [x, y] of [[a, b], [b, a]] as const) { s.setRel(x, y, (x.rel[y.info.id] ?? 0) + 0.15); s.life.addJoy(x, 0.05); s.setEmotion(x, "joy", 0.7); } s.story("nachtmarkt_paar", 12, "event", s.chronist.say("nachtmarkt_pair", T.pair.map((f) => f(a.info.name, b.info.name))), [a.info.id, b.info.id], 0); }
    else { const a = r.weighted(V, (x) => 0.1 + (s.age(x) > 50 ? 0.6 : 0) + x.info.temperament.sociability * 0.4); s.drama.addRep(a, 0.02); s.life.addJoy(a, 0.03); s.story("nachtmarkt", 12, "event", s.chronist.say("nachtmarkt_told", T.told.map((f) => f(a.info.name, V.length))), [a.info.id], 0); }
    const lv = s.reife.level("lantern") * (this.glass ? NACHTMARKT.safe : 1); if (lv > 0 && s.dayAbs() - this.last > NACHTMARKT.pause && r.chance(NACHTMARKT.fire * lv)) this.fire(V);
  }
  // ------------------------------------------------------------ hardship
  private fire(V: Agent[]) { const s = this.s, r = this.r, A = V.filter((a) => s.age(a) >= 16 && !a.inside?.startsWith("@")), hero = A.length ? r.weighted(A, (a) => 0.1 + (1 - a.info.temperament.anxiety) + (s.feuerwehr.crew.includes(a.info.id) ? 1.5 : 0)) : undefined, c = Math.min(s.treasury, r.int(15, 35)); this.last = s.dayAbs(); this.fires++; s.treasury -= c; for (const x of V) if (r.chance(0.5)) s.setEmotion(x, "fear", 0.6); const hit = r.pick(A.filter((x) => x !== hero).concat(hero ? [hero] : [])); if (hit && r.chance(0.5)) s.heiler.hurt(hit, "cut"); if (hero) { s.drama.addRep(hero, 0.08); s.life.addJoy(hero, 0.04); } s.addChron("event", s.chronist.say("nachtmarkt_fire", T.fire.map((f) => f(hero?.info.name ?? "?", Math.round(c)))), hero ? [hero.info.id] : [], 0); if (!this.glass && !s.drama.hasMotion("nacht_glas")) s.drama.motion({ kind: "ext", ext: "nacht_glas", prio: 4 }); }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.nacht_glas = { text: () => T.motion(NACHTMARKT.cost), lean: (a) => a.info.temperament.anxiety * 0.5 + a.info.conscience * 0.2 + (s.feuerwehr.crew.includes(a.info.id) ? 0.5 : 0) + (a.info.job === "glassmaker" ? 0.6 : 0) + (s.treasury > 150 ? 0.05 : -0.4) - 0.1, apply: (_q, pass) => { if (!pass || s.treasury < NACHTMARKT.cost) return T.motionNo; s.treasury -= NACHTMARKT.cost; this.glass = true; return T.motionYes; } };
  }
  /** sim.decide, free time */
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, g = s.age(a), h = s.hour(); if (!this.on() || h >= NACHTMARKT.to - 0.6 || g < 4 || g < 10 && h > 20.5 || s.entw.isVisitor(a) || s.krank.of(a) || this.seen.includes(a.info.id)) return false; if (!r.chance(0.35 + a.info.temperament.sociability * 0.45) || s.living().filter((x) => x.task?.kind === "nachtmarkt").length >= NACHTMARKT.seats) return false; const c = s.tiles.plaza[Math.floor(s.tiles.plaza.length / 2)]!, { outside } = s.taskHelpers(a);
    s.assign(a, outside(s.neighbourTiles(c, 3), "talking", Math.min((NACHTMARKT.to - h) * 60, r.range(60, 130)), T.walk, r.pick(g < 14 ? T.kids : T.look), { kind: "nachtmarkt", onDone: (x) => { if (!this.seen.includes(x.info.id)) this.seen.push(x.info.id); if (g >= 14 && x.coins > 4) { x.coins -= 2; s.treasury += 1; } s.life.addJoy(x, 0.022 + (this.wish ? 0.02 : 0)); x.needs.social = Math.max(0, x.needs.social - 0.5); x.needs.hunger = Math.max(0, x.needs.hunger - 0.3); } })); return true;
  }
  god(ev: "lantern_fire" | "night_of_wishes") { const s = this.s; if (ev === "lantern_fire") { if (this.n || this.today !== undefined) this.fire(s.living()); else s.addChron("event", T.candle, [], 0); return; } this.today = s.hour() < NACHTMARKT.to - 1 ? s.dayAbs() : s.dayAbs() + 1; this.wish = true; this.seen = []; for (const x of s.living()) s.life.addJoy(x, 0.035); s.addChron("festival", T.wishes, [], 0); }
  view(): NightMarketView | undefined { const d = this.s.dayAbs(); if (!this.n && this.today === undefined) return undefined; return { n: this.n, visits: this.visits, ...(this.on() ? { on: true as const } : this.today === d ? { tonight: true as const } : {}), ...(this.wish && this.on() ? { wish: true as const } : {}), ...(this.pairs ? { pairs: this.pairs } : {}), ...(this.glass ? { glass: true as const } : {}), ...(this.fires ? { fires: this.fires } : {}) }; }
}
