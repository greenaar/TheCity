// [Coast] Tides, pearls, whales (server/kueste.ts, class Kueste, sim.kueste). Needs land by the sea: a coast from the start, or a bay the map has grown into.
//  • The sea falls and rises twice a day, and more than usual every fifteen days. At low water people walk along the wet sand and pick up what it leaves:
//    shells, driftwood, now and then amber.
//  • Pearl divers (60 people): from late spring to early autumn somebody rows out on calm mornings and dives. Most shells are empty.
//  • Whales (45 people): on some days they pass close to the shore, and whoever can leaves everything and looks.
//  • Hardship, gate "springtide" (reife.ts): at the highest tide the sea comes over the beach, takes salt into the gardens and wood from the stacks. The council may build
//    a dyke. God mode: `spring_tide` and `whales_come`. Laws: `mondflut` (the moon pulls the sea: people are ready), `perlmuschel` (rough shells hold more pearls).
import { DAYS_PER_YEAR, type CoastView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { landOfTile, shoreX } from "../shared/landscape.ts";
import { tideAt, springDay } from "../shared/tide.ts";
import { alive, choose } from "./amt.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/kueste.ts";

export const KUESTE = { beach: 6, reach: 60, low: 0.3, comb: 0.09, crowd: 7, wood: 0.35, amber: 0.03, amberPrice: 18, dive: { people: 60, from: 100, to: 235, hours: [8, 12.5] as const, days: 0.4, pearl: 0.16, price: 34 }, whale: { people: 45, seasons: [[60, 100], [190, 250]] as const, chance: 0.09, look: 0.18, crowd: 18 }, flood: { chance: 0.13, pause: 80, price: 65, wood: 0.12, salt: 24, safe: 0.12 } };
type P = { x: number; y: number };
export interface KuesteSave { v: 1; shells: number; driftwood: number; amber: number; who?: string; dives: number; pearls: number; day: number; whales: number; at?: P; seen: number; floods: number; last: number; salt: number; wet: number; dyke?: boolean; met?: boolean }

export class Kueste {
  shells = 0; driftwood = 0; amber = 0; /** dives for pearls */ who?: string; dives = 0; pearls = 0; private day = -1; /** whales off the shore on this day */ whales = -1; private at?: P; seen = 0; floods = 0; private last = -999; /** salt in the gardens until this day */ private salt = -1; /** the beach is under water until this minute */ private wet = -1; dyke = false; private met = false;
  private r = new Rng(1); private registered = false; private went = -1; private cache?: { day: number; w: number; L: P[]; sea: P[] };
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 577 + 41 + Math.floor(this.s.T)); }
  save(): KuesteSave { return { v: 1, shells: this.shells, driftwood: this.driftwood, amber: this.amber, who: this.who, dives: this.dives, pearls: this.pearls, day: this.day, whales: this.whales, at: this.at, seen: this.seen, floods: this.floods, last: this.last, salt: this.salt, wet: this.wet, dyke: this.dyke, met: this.met }; }
  load(d?: KuesteSave) { this.shells = d?.shells ?? 0; this.driftwood = d?.driftwood ?? 0; this.amber = d?.amber ?? 0; this.who = d?.who; this.dives = d?.dives ?? 0; this.pearls = d?.pearls ?? 0; this.day = d?.day ?? -1; this.whales = d?.whales ?? -1; this.at = d?.at; this.seen = d?.seen ?? 0; this.floods = d?.floods ?? 0; this.last = d?.last ?? -999; this.salt = d?.salt ?? -1; this.wet = d?.wet ?? -1; this.dyke = d?.dyke ?? false; this.met = d?.met ?? false; this.went = -1; this.cache = undefined; this.reseed(); }
  mods(): Partial<Record<Lever, number>>[] { return this.salt >= this.s.dayAbs() ? [{ feld: 0.94 }] : []; }

  // ------------------------------------------------------------ the shore
  /** sand beside the sea that people know, and the water in front of it */
  private shore() {
    const s = this.s, m = s.map, W = m.width, d = s.dayAbs(); if (this.cache && this.cache.day === d && this.cache.w === W) return this.cache; const L: P[] = [], sea: P[] = [], c = s.tiles.plaza[0] ?? { x: 26, y: 22 };
    if (m.land === "coast" || m.zones) for (let y = 1; y < m.height - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; if (Math.hypot(x - c.x, y - c.y) > KUESTE.reach * 1.4 || !s.land.isKnown(i) || !this.salty(x, y)) continue; const t = m.terrain[i], wet = (j: number) => m.terrain[j] === "water";
      if (t === "sand" && (wet(i - 1) || wet(i + 1) || wet(i - W) || wet(i + W))) L.push({ x, y }); else if (wet(i) && wet(i - 1) && wet(i + 1) && wet(i - W) && wet(i + W) && [i - 3, i + 3, i - 3 * W, i + 3 * W].some((j) => m.terrain[j] === "sand")) sea.push({ x, y }); }
    return (this.cache = { day: d, w: W, L, sea });
  }
  /** is the water here the sea, not a river? */
  private salty(x: number, y: number) { const m = this.s.map; if (landOfTile(m, y * m.width + x) !== "coast") return false; return !m.zones ? x < shoreX(y) + 3.5 : !this.near.has(y * m.width + x); }
  private riverDay = -1; private riverSet = new Set<number>();
  private get near(): Set<number> { const s = this.s, d = s.dayAbs(); if (this.riverDay !== d) { this.riverDay = d; const W = s.map.width; this.riverSet = new Set(s.fluss.bank().flatMap((p) => [-2, -1, 0, 1, 2].map((k) => p.y * W + p.x + k))); } return this.riverSet; }
  here() { return this.shore().L.length >= KUESTE.beach; }
  tide() { return tideAt(this.s.T); }
  private free() { return this.s.stormUntil <= this.s.T && !this.s.krank.quarantine; }

  daily() {
    this.register(); if (!this.here()) return; const s = this.s, r = this.r, d = s.dayAbs(), doy = d % DAYS_PER_YEAR, n = s.reife.people(), Q = KUESTE.dive, H = KUESTE.whale, F = KUESTE.flood, sea = this.shore().sea;
    if (!this.met) { this.met = true; s.addChron("event", s.chronist.say("gezeiten", T.tide), [], 0); }
    if (n >= Q.people && doy >= Q.from && doy < Q.to && this.free() && sea.length > 6 && r.chance(Q.days)) { let a = alive(s, this.who); if (a && s.age(a) > 55) a = this.who = undefined; if (!a) { a = choose(s, r, (x) => x.info.temperament.curiosity * 0.4 - x.info.temperament.anxiety * 0.6, ["hunter", "watchman"], [16, 42]); if (a) { this.who = a.info.id; s.addChron("event", s.chronist.say("perlentaucher", T.diver.map((f) => f(a!.info.name))), [a.info.id], 0); } } this.day = a ? d : -1; } else this.day = -1;
    if (n >= H.people && sea.length > 10 && this.whales < d && H.seasons.some(([a, b]) => doy >= a && doy < b) && r.chance(H.chance)) this.whalesCome();
    const lv = s.reife.level("springtide") * (this.dyke ? F.safe : 1) * (s.entw.law("mondflut") ? 0.8 : 1); if (lv > 0 && springDay(d) && d - this.last > F.pause && r.chance(F.chance * lv * (s.stormUntil > s.T ? 2.5 : 1))) this.flood();
  }

  // ------------------------------------------------------------ what happens there
  private comb(a: Agent) {
    const s = this.s, r = this.r, K = KUESTE; this.shells += r.int(1, 4); s.life.addJoy(a, 0.02); a.needs.curiosity = clamp(a.needs.curiosity - 0.2); if (r.chance(K.wood)) { this.driftwood++; s.economy.add("holz", 1); }
    if (r.chance(K.amber)) { this.amber++; a.coins += K.amberPrice; s.life.addJoy(a, 0.06); s.story("bernstein", 40, "event", s.chronist.say("bernstein", T.amber.map((f) => f(a.info.name))), [a.info.id], 1); } else if (s.age(a) < 14 && r.chance(0.1)) s.story("strandfund", 45, "misc", s.chronist.say("strandfund", T.finds.map((f) => f(a.info.name))), [a.info.id], 0);
  }
  private dive(a: Agent) {
    const s = this.s, r = this.r, Q = KUESTE.dive; this.dives++; s.economy.add("fisch", 0.5); if (!r.chance(Q.pearl * (s.entw.law("perlmuschel") ? 1.6 : 1))) return; this.pearls++; a.coins += Q.price * 0.6; s.treasury += Q.price * 0.4; s.life.addJoy(a, 0.08); s.drama.addRep(a, 0.03); s.setEmotion(a, "joy", 0.8);
    s.addChron("event", s.chronist.say("perle", T.pearl.map((f) => f(a.info.name))), [a.info.id], 1);
  }
  private whalesCome(): boolean { const s = this.s, S = this.shore().sea; if (!S.length) return false; const c = s.tiles.plaza[0] ?? S[0]!, near = [...S].sort((a, b) => Math.hypot(a.x - c.x, a.y - c.y) - Math.hypot(b.x - c.x, b.y - c.y)).slice(0, 14); this.whales = s.dayAbs(); this.at = { ...this.r.pick(near) }; this.seen++; s.addChron("event", s.chronist.say("wale", T.whales), [], 4); return true; }
  private flood(): boolean {
    const s = this.s, F = KUESTE.flood, L = this.shore().L; if (!L.length) return false; this.floods++; this.last = s.dayAbs(); this.wet = s.T + 600; const k = this.dyke ? 0.3 : 1, w = Math.floor((s.economy.g.holz ?? 0) * F.wood * k); if (w) s.economy.take("holz", w); this.salt = s.dayAbs() + Math.round(F.salt * k);
    for (const a of s.living()) if (Math.hypot(a.x - L[0]!.x, a.y - L[0]!.y) < 24) s.setEmotion(a, "fear", 0.4); s.addChron("event", s.chronist.say("springflut", T.flood.map((f) => f(w))), [], 4); if (!this.dyke && !s.drama.hasMotion("kueste_deich")) s.drama.motion({ kind: "ext", ext: "kueste_deich", prio: 3 }); return true;
  }
  private register() { if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s, c = KUESTE.flood.price; s.drama.extMotions.kueste_deich = { text: () => T.motion(c), lean: (a) => a.info.conscience * 0.4 + a.info.temperament.anxiety * 0.4 + (s.treasury > c * 2.5 ? 0.05 : -0.35) - 0.1, apply: (_q, pass) => { if (!pass || s.treasury < c) return T.motionNo; s.treasury -= c; this.dyke = true; return T.motionYes; } }; }

  /** sim.decide, before work: dives, looks at whales, walks along the beach at low water */
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, h = s.hour(), age = s.age(a), d = s.dayAbs(); if (h < 7 || h > 20 || !this.free() || s.krank.of(a) || s.entw.isVisitor(a) || a.inside?.startsWith("@")) return false; const mine = a.info.id === this.who && this.day === d && this.went !== d, whale = this.whales === d && this.at && age >= 5; if (!mine && !whale && this.tide() > KUESTE.low) return false; if (!mine && !whale && !r.chance(KUESTE.comb * (age < 14 ? 3 : 1))) return false;
    const L = this.shore().L; if (!L.length) return false; const { outside } = s.taskHelpers(a), busy = (k: string) => s.living().filter((x) => x.task?.kind === k).length, by = (p: P, reach: number) => L.filter((q) => Math.hypot(q.x - p.x, q.y - p.y) < reach);
    if (mine && h >= KUESTE.dive.hours[0] && h < KUESTE.dive.hours[1]) { const N = by(a, KUESTE.reach); if (N.length) { this.went = d; const p = r.pick(N); s.assign(a, outside(by(p, 5), "working", r.range(80, 140), T.diveWalk, r.pick(T.diveDo), { kind: "perlentauchen", onDone: (x) => this.dive(x) })); return true; } }
    if (whale && r.chance(KUESTE.whale.look) && busy("walschau") < KUESTE.whale.crowd) { const N = by(this.at!, 9); if (N.length && Math.hypot(this.at!.x - a.x, this.at!.y - a.y) < KUESTE.reach) { s.assign(a, outside(N, "idle", r.range(30, 70), T.whaleWalk, r.pick(T.whaleDo), { kind: "walschau", onDone: (x) => { s.life.addJoy(x, 0.05); x.needs.curiosity = clamp(x.needs.curiosity - 0.5); s.remember(x, T.memWhale); } })); return true; } }
    if (age < 4 || this.wet > s.T || this.tide() > KUESTE.low || busy("strandgut") >= KUESTE.crowd) return false; const N = by(a, 32); if (N.length < 3) return false; const p = r.pick(N); s.assign(a, outside(by(p, 7), "exploring", r.range(35, 75), T.combWalk, r.pick(age < 14 ? T.combKid : T.combDo), { kind: "strandgut", onDone: (x) => this.comb(x) })); return true;
  }
  god(ev: "spring_tide" | "whales_come") { const s = this.s; if (ev === "spring_tide") { if (!this.flood()) s.addChron("event", T.farFlood, [], 0); return; } if (!this.whalesCome()) s.addChron("festival", T.farWhale, [], 0); for (const a of s.living()) s.life.addJoy(a, 0.02); }
  notes(a: Agent): string[] { return a.info.id === this.who && this.here() ? [T.noteDiver] : []; }
  view(): CoastView | undefined {
    const s = this.s, d = s.dayAbs(); if (!this.here()) return undefined; const w = alive(s, this.who), b = w?.task?.kind === "perlentauchen" && w.phase === "do";
    return { tide: Math.round(this.tide() * 100), ...(springDay(d) ? { spring: true as const } : {}), ...(this.shells ? { shells: this.shells } : {}), ...(this.amber ? { amber: this.amber } : {}), ...(w ? { diver: { id: w.info.id, name: w.info.name, pearls: this.pearls, dives: this.dives, ...(b ? { on: true as const } : {}) } } : {}), ...(this.whales === d && this.at ? { whales: [this.at.x, this.at.y] as [number, number] } : {}), ...(this.wet > s.T ? { flood: true as const } : {}), ...(this.dyke ? { dyke: true as const } : {}), ...(this.salt >= d ? { salt: true as const } : {}) };
  }
}
