// [Neighbours] Towns beyond the edge of the map (server/nachbarn.ts, class Nachbarn, sim.nachbarn).
//  • Nobody knows of them until 60 % of the map is explored; then an explorer finds the road to the first one, the others follow within weeks.
//  • Every town has goods it sells cheaply and goods it lacks, an opinion of the village (`stance` −1..1) and a memory: honest trade, cheating
//    and quarantines count. Most caravans now come from one of them (entwicklung.ts asks `caravanFrom`).
//  • The village sends its own carts, news comes from there and moves the prices, people marry across the border, emigrants write home.
//  • The council votes on a trade agreement and on compensation when a town bears a grudge. Friends help in a famine. War among the towns: krieg.ts.
import type { Job, TownOut } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import { Rng, clamp } from "./rng.ts";
import { FLUSS } from "./fluss.ts"; // [River]
import { T as RIVER } from "./text/fluss.ts";
import { T } from "./text/nachbarn.ts";
import { T as SIM, isDeparture } from "./text/sim.ts";

export const TOWNS = { explored: 0.6, most: 3, gap: [8, 20] as const, pactCost: 120, amends: 150 };
const GOODS = ["korn", "tuch", "werkzeug", "kaese", "holz", "ziegel", "wolle", "fleisch", "bretter"] as const;
type News = "fair" | "fire" | "blight" | "fever" | "wedding" | "boom";
export interface Town { id: string; name: string; side: "east" | "west"; days: number; cheap: string; dear: string; base: string; until: number; stance: number; since: number; trades: number; pact?: boolean; people: { id: string; name: string; home: string; since: number }[]; news?: string; helped?: number; asked: Record<string, number> }
interface Trip { town: string; good: string; n: number; worth: number; back: number; who?: string; /** [River] by barge */ boat?: boolean }
export interface NachbarnSave { v: 1; towns: Town[]; nextTown: number; nextNews: number; nextTrip: number; lastWedding: number; trip?: Trip; seen: number }

export class Nachbarn {
  towns: Town[] = [];
  private nextTown = -1; private nextNews = 0; private nextTrip = 0; private lastWedding = -999; private seen = 0;
  trip?: Trip;
  private r = new Rng(1);
  private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 89 + 7 + Math.floor(this.s.T)); }
  save(): NachbarnSave { return { v: 1, towns: this.towns, nextTown: this.nextTown, nextNews: this.nextNews, nextTrip: this.nextTrip, lastWedding: this.lastWedding, trip: this.trip, seen: this.seen }; }
  load(d?: NachbarnSave) {
    this.towns = d?.towns ?? []; this.nextTown = d?.nextTown ?? -1; this.nextNews = d?.nextNews ?? 0; this.nextTrip = d?.nextTrip ?? 0; this.lastWedding = d?.lastWedding ?? -999; this.trip = d?.trip; this.seen = d?.seen ?? this.s.T; this.reseed();
  }
  town(id?: string) { return this.towns.find((t) => t.id === id); }
  feel(t: Town, d: number) { t.stance = clamp(t.stance + d, -1, 1); }
  private edge(t: Town) { return t.side === "east" ? this.s.tiles.eastEdge : this.s.tiles.westEdge; }

  daily() {
    const s = this.s, d = s.dayAbs();
    this.register(); this.discover(d);
    if (!this.towns.length) { this.seen = s.T; return; }
    for (const t of this.towns) {
      t.stance += ((t.pact ? 0.35 : 0.1) - t.stance) * 0.003;
      if (s.krank.quarantine) this.feel(t, -0.004);
      if (t.until <= d) t.dear = t.base;
      if (!t.pact && t.stance > 0.3 && t.trades >= 3 && s.treasury > TOWNS.pactCost + 150) this.ask("nachbar_vertrag", t, 120);
      if (t.stance < -0.4 && s.treasury > TOWNS.amends + 100) this.ask("nachbar_suehne", t, 90);
      // friends help when the bread runs out
      if (s.land.ration > 0 && t.stance > 0.2 && d - (t.helped ?? -999) > 180) { t.helped = d; const n = Math.round(s.living().length * 10); s.economy.add("korn", n, "nachbarn"); s.transport.send("ox", "grain", this.edge(t), this.market() ?? s.tiles.plaza[0]!, T.cartHelp(t.name), "nachbar:hilfe"); s.addChron("event", T.help(t.name, n), [], 0); }
    }
    this.emigrants(); this.letters(); this.trips(d); this.weddings(d);
    if (d >= this.nextNews) { this.nextNews = d + this.r.int(12, 22); this.tellNews(d); }
  }
  /** the way to the first town is found by an explorer once 60 % of the map is known */
  private discover(d: number) {
    const s = this.s; if (this.towns.length >= TOWNS.most) return;
    const who = s.land.explorers(); if (!who.length) return;
    if (!this.towns.length ? s.land.exploredShare() < TOWNS.explored : d < this.nextTown) return;
    const r = this.r, free = T.names.filter((n) => !this.towns.some((t) => t.name === n)), used = this.towns.flatMap((t) => [t.cheap, t.base]);
    const cheap = r.pick(GOODS.filter((g) => !used.includes(g))), base = r.pick(GOODS.filter((g) => g !== cheap && !used.includes(g)));
    const t: Town = { id: `t${this.towns.length}`, name: r.pick(free), side: this.towns.length % 2 ? "west" : "east", days: r.int(1, 4), cheap, dear: base, base, until: 0, stance: r.range(0, 0.25), since: d, trades: 0, people: [], asked: {} };
    this.towns.push(t); this.nextTown = d + r.int(...TOWNS.gap);
    if (this.towns.length === 1) { this.nextNews = d + r.int(6, 12); this.nextTrip = d + r.int(8, 15); }
    const a = r.pick(who);
    s.addChron("discovery", T.found(a.info.name, t.name, t.days, T.goods[cheap]!, T.goods[base]!, this.towns.length === 1), [a.info.id], 0);
    s.setEmotion(a, "joy", 0.8); s.remember(a, T.foundMem(t.name)); s.drama.addRep(a, 0.15);
  }
  private market() { return this.s.buildings.find((b) => b.kind === "market")?.door; }

  // ------------------------------------------------------------ caravans (entwicklung.ts)
  /** where the next caravan comes from; undefined = from far away, as before */
  caravanFrom(): Town | undefined { const L = this.towns.filter((t) => t.stance > -0.4); return L.length && this.r.chance(0.75) ? this.r.weighted(L, (t) => 1 + t.stance + (t.pact ? 0.8 : 0)) : undefined; }
  edgeOf(t: Town) { return this.edge(t); }
  /** what they pay for: they lack one thing and have plenty of another */
  prices(t: Town, demand: Record<string, number>) { const k = 1 + t.stance * 0.12 + (t.pact ? 0.1 : 0); for (const g of Object.keys(demand)) demand[g] = demand[g]! * k; demand[t.dear] = this.r.range(1.5, 1.9) * k; demand[t.cheap] = 0.55; }
  /** a caravan has left: they remember how it went */
  onLeave(id: string | undefined, v: { taler: number; caught: number; smuggled: number }) {
    const t = this.town(id); if (!t) return;
    t.trades++; this.feel(t, 0.03 + Math.min(0.05, v.taler / 4000) - v.smuggled * 0.02);
    if (v.caught >= 2 && this.r.chance(0.5)) { this.feel(t, -0.25); this.s.addChron("conflict", T.toll(t.name), [], 0); }
    // what travels with strangers
    if (this.r.chance(0.12)) { const L = this.s.living().filter((a) => this.s.age(a) >= 12); const x = L.length ? this.r.pick(L) : undefined; if (x) this.s.krank.infect(x, "cold"); }
  }
  /** caravans come more often with an agreement */
  often() { return (this.towns.some((t) => t.pact) ? 0.8 : 1) * this.s.krieg.often(); /* [War] */ }

  /** [Horses] the town where relatives of this person live */
  kinIn(a: Agent): Town | undefined { return this.towns.find((t) => t.stance > -0.5 && t.people.some((p) => a.info.parents.includes(p.id) || (this.s.agents.get(p.id)?.info.parents.includes(a.info.id) ?? false))); }

  // ------------------------------------------------------------ own carts
  /** [River] the barge carries more than any wagon */
  private cargo(t: Town) { return Math.max(this.s.pferde.tripLoad(), this.s.fluss.barge(t) ? FLUSS.barge.load : 0); }
  private trips(d: number) {
    const s = this.s, r = this.r, tr = this.trip;
    if (tr && d >= tr.back) {
      this.trip = undefined; const t = this.town(tr.town), a = tr.who ? s.agents.get(tr.who) : undefined; if (!t) return;
      if (tr.boat) s.fluss.bargeOut(true); // [River] no robbers on the water
      if (!tr.boat && s.ordnung.holdUp(tr.worth)) { // [Order] only while a robber band is about
        this.feel(t, -0.02); s.addChron("conflict", T.robbed(t.name), a?.alive ? [a.info.id] : [], 0); return; }
      if (tr.boat && r.chance(0.12 * s.reife.level("water"))) { tr.worth *= 0.5; s.addChron("event", RIVER.bargeAground(t.name), a?.alive ? [a.info.id] : [], 0); } // [River]
      const goods = Math.round(tr.worth * 0.3 / s.entw.priceOf(t.cheap)), cash = tr.worth * 0.7;
      s.economy.add(t.cheap, goods, "nachbarn"); s.treasury += cash * 0.65; if (a?.alive) a.coins += cash * 0.35; else s.treasury += cash * 0.35;
      t.trades++; this.feel(t, 0.05);
      const m = this.market(); if (m && !tr.boat) s.transport.send("ox", "grain", this.edge(t), m, T.cartBack(t.name), "nachbar:rueck");
      s.addChron("misc", T.back(t.name, Math.round(cash), goods, T.goods[t.cheap]!), a?.alive ? [a.info.id] : [], 0);
      return;
    }
    if (tr || d < this.nextTrip || s.krank.quarantine || s.season() === "winter" || s.isSunday()) return;
    this.nextTrip = d + r.int(18, 32);
    const a = s.living().filter((x) => x.info.job === "merchant" && !s.entw.isVisitor(x) && !s.krank.of(x)).sort((p, q) => (q.life?.skill ?? 0) - (p.life?.skill ?? 0))[0];
    const L = this.towns.filter((t) => t.stance > -0.4).map((t) => ({ t, n: Math.floor(Math.min(s.entw.surplus(t.dear) * 0.5, 160 * this.cargo(t) / s.entw.priceOf(t.dear))) })).filter((o) => o.n >= 1).sort((p, q) => q.n * s.entw.priceOf(q.t.dear) - p.n * s.entw.priceOf(p.t.dear));
    const o = L[0]; if (!a || !o || o.n * s.entw.priceOf(o.t.dear) < 8 || !s.economy.take(o.t.dear, o.n)) return;
    const boat = s.fluss.barge(o.t);
    this.trip = { town: o.t.id, good: o.t.dear, n: o.n, worth: o.n * s.entw.priceOf(o.t.dear) * 1.4 * (1 + o.t.stance * 0.12 + (o.t.pact ? 0.1 : 0)), back: d + Math.ceil(o.t.days * 2 * Math.min(s.pferde.tripTime(), boat ? FLUSS.barge.time : 1)) + 1, who: a.info.id, ...(boat ? { boat } : {}) };
    if (boat) { s.fluss.bargeOut(false); s.addChron("misc", RIVER.bargeOut(a.info.name, o.t.name, o.n, T.goods[o.t.dear]!), [a.info.id], 0); return; }
    const m = this.market(); if (m) s.transport.send("ox", "grain", m, this.edge(o.t), T.cartOut(o.t.name), "nachbar:hin");
    s.addChron("misc", T.out(a.info.name, o.t.name, o.n, T.goods[o.t.dear]!), [a.info.id], 0);
  }

  // ------------------------------------------------------------ news, letters, weddings
  private tellNews(d: number) {
    const r = this.r, t = r.pick(this.towns), k = r.pick<News>(["fair", "fire", "blight", "fever", "wedding", "boom"]);
    const want = ({ fire: "bretter", blight: "korn", boom: "ziegel", fair: "tuch" } as Partial<Record<News, string>>)[k];
    if (want && want !== t.cheap) { t.dear = want; t.until = d + 40; }
    t.news = T.newsShort[k]; this.s.addChron("misc", T.news[k](t.name), [], 0);
  }
  private known(a: Agent) { let f = false; try { f = !!this.s.figures.kindOf(a); } catch { /* optional */ } return !f && !this.s.entw?.isVisitor(a); }
  /** whoever moves away may settle in one of the towns */
  private emigrants() {
    const s = this.s, from = this.seen; this.seen = s.T;
    for (const a of s.agents.values()) if (!a.alive && (a.deathAbs ?? -1) >= from && isDeparture(a.cause) && a.cause !== SIM.cause.movedOn && this.known(a) && !this.towns.some((t) => t.people.some((p) => p.id === a.info.id))) this.settle(this.r.pick(this.towns), a);
  }
  private settle(t: Town, a: Agent) { t.people.push({ id: a.info.id, name: a.info.name, home: a.info.homeId, since: this.s.dayAbs() }); if (t.people.length > 30) t.people.shift(); }
  private letters() {
    const s = this.s, r = this.r;
    for (const t of this.towns) for (const p of t.people) {
      if (s.dayAbs() - p.since < 15 || !r.chance(0.008)) continue;
      const kin = s.living().filter((a) => a.info.parents.includes(p.id) || a.spouse === p.id || (s.agents.get(p.id)?.info.parents.includes(a.info.id) ?? false) || (a.rel[p.id] ?? 0) > 0.4);
      if (!kin.length) continue;
      const a = r.pick(kin), gift = r.chance(0.3) ? r.int(5, 20) : 0;
      a.coins += gift; s.setEmotion(a, "joy", 0.5); s.life.addJoy(a, 0.05); s.remember(a, T.letterMem(p.name, t.name));
      s.addChron("misc", T.letter(p.name, t.name, a.info.name, r.pick(T.letterText), gift), [a.info.id], 0); return;
    }
  }
  private weddings(d: number) {
    const s = this.s, r = this.r; if (d - this.lastWedding < 50 || s.krank.quarantine || !r.chance(0.02)) return;
    const L = this.towns.filter((t) => t.stance > -0.1 && t.trades > 0); if (!L.length) return;
    const single = s.living().filter((a) => this.known(a) && s.age(a) >= 19 && s.age(a) < 40 && !s.agents.get(a.spouse ?? "")?.alive && a.mournUntil < s.T && !s.naehe.partnerOf(a) && !s.krank.of(a)); if (!single.length) return;
    const a = r.pick(single), t = r.pick(L); this.lastWedding = d;
    const vital: Job[] = ["priest", "miller", "baker", "smith", "teacher", "innkeeper", "healer", "explorer", "shepherd"];
    if (r.chance(0.35) && !vital.includes(a.info.job) && s.living().length > 45) {
      this.settle(t, a); s.drama.depart(a, SIM.cause.movedAway, T.marriesAway(a.info.name, t.name), "festival"); this.feel(t, 0.08); return;
    }
    if (s.wohnen.crowded() || !s.drama.strangersAllowed()) return;
    const fem = a.info.sex === "m", x = s.createAgent({ surname: a.info.name.split(" ").slice(-1)[0]!, sex: fem ? "f" : "m", age: clamp(Math.round(s.age(a) + r.int(-4, 4)), 18, 42), job: s.economy.pickJob(undefined), homeId: a.info.homeId, temperament: s.randTemperament() });
    x.coins = r.int(20, 70); const e = this.edge(t); x.inside = undefined; x.x = e.x + 0.5; x.y = e.y + 0.5; s.life.ensure(x).arrived = d;
    s.setRel(a, x, 0.65); s.setRel(x, a, 0.65); s.marry(fem ? a : x, fem ? x : a, false);
    s.outbox.push({ type: "agentAdded", agent: x.info }); this.feel(t, 0.08);
    s.addChron("festival", T.marriesHere(a.info.name, x.info.name, t.name), [a.info.id, x.info.id], 0); s.setEmotion(a, "joy", 0.9);
  }

  // ------------------------------------------------------------ votes
  private dr() { return this.s.drama as unknown as { extMotions?: Record<string, unknown>; motion?: (q: unknown) => void; hasMotion?: (e: string) => boolean }; }
  private ask(ext: string, t: Town, every: number) { const d = this.s.dayAbs(), dr = this.dr(); if (d - (t.asked[ext] ?? -999) < every || !dr.motion || dr.hasMotion?.(ext)) return; t.asked[ext] = d; dr.motion({ kind: "ext", ext, arg: t.id, prio: 3 }); }
  private register() {
    const dr = this.dr(); if (this.registered || !dr?.extMotions) return; this.registered = true;
    const none = { title: "", yes: "", no: "", lage: "" }, by = (q: { arg?: string }) => this.town(q.arg);
    dr.extMotions.nachbar_vertrag = {
      text: (q: { arg?: string }) => { const t = by(q); return t ? T.pactMotion(t.name, TOWNS.pactCost) : none; },
      lean: (a: Agent) => (a.beliefs.Fremde ?? 0) * 0.6 + (a.beliefs.Neues ?? 0) * 0.2 + (a.info.job === "merchant" ? 0.6 : 0) + 0.15,
      apply: (q: { arg?: string }, pass: boolean) => { const t = by(q); if (!t) return ""; if (pass && this.s.treasury >= TOWNS.pactCost) { this.s.treasury -= TOWNS.pactCost; t.pact = true; this.feel(t, 0.2); return T.pactYes(t.name); } this.feel(t, -0.05); return T.pactNo(t.name); },
    };
    dr.extMotions.nachbar_suehne = {
      text: (q: { arg?: string }) => { const t = by(q); return t ? T.amendsMotion(t.name, TOWNS.amends) : none; },
      lean: (a: Agent) => (a.beliefs.Fremde ?? 0) * 0.5 + a.info.conscience * 0.5 - a.info.temperament.stubbornness * 0.4 + (a.info.job === "merchant" ? 0.5 : 0) + 0.05,
      apply: (q: { arg?: string }, pass: boolean) => { const t = by(q); if (!t) return ""; if (pass && this.s.treasury >= TOWNS.amends) { this.s.treasury -= TOWNS.amends; this.feel(t, 0.6); return T.amendsYes(t.name); } t.pact = false; return T.amendsNo(t.name); },
    };
  }
  view(): { towns: TownOut[]; explored: number; need: number } {
    const d = this.s.dayAbs();
    return { explored: Math.round(this.s.land.exploredShare() * 100), need: Math.round(TOWNS.explored * 100), towns: this.towns.map((t) => ({ name: t.name, side: t.side, days: t.days, stance: Math.round(t.stance * 100) / 100, cheap: T.goods[t.cheap]!, dear: T.goods[t.dear]!, pact: !!t.pact, trades: t.trades, emigrants: t.people.length, ...(t.news ? { news: t.news } : {}), ...(this.trip?.town === t.id ? { cart: Math.max(0, this.trip.back - d) } : {}) })) };
  }
}
