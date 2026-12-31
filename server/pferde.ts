// [Horses] Horses, wagons and journeys (server/pferde.ts, class Pferde, sim.pferde).
//  • Never a burden for a small village: nobody asks before HORSE.day days and HORSE.people inhabitants, and only with a full treasury.
//    Then the council votes on a pair of draught horses; they stand on the farms, have foals in spring and are sold when there are too many.
//  • A carpenter becomes cartwright and builds wagons. With horses and wagons goods travel faster (transport.ts), the trips to the
//    neighbour towns get shorter and carry more (nachbarn.ts), and the ploughing goes quicker (economy.ts).
//  • Journeys: with two horses to spare villagers visit a neighbour town. They leave the map (`inside` = AWAY) and come back after some
//    days with coins, news, a new friend, an idea or a grudge.
import { DAYS_PER_YEAR, type HorseView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Town } from "./nachbarn.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/pferde.ts";

export const HORSE = { day: 60, people: 55, price: 75, reserve: 150, perFarm: 3, wagon: { bretter: 12, eisen: 2, holz: 6 }, journey: [18, 34] as const };
/** `inside` of somebody who is not on the map */
export const AWAY = "@away";
interface Journey { ids: string[]; town: string; back: number; left: boolean }
export interface PferdeSave { v: 1; of: Record<string, { n: number; foals: number }>; wagons: number; wright?: string; asked: number; journey?: Journey; next: number; done: number }

export class Pferde {
  of: Record<string, { n: number; foals: number }> = {};
  wagons = 0; journey?: Journey; done = 0;
  private wright?: string; private asked = -999; private next = 0;
  private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 101 + 23 + Math.floor(this.s.T)); }
  save(): PferdeSave { return { v: 1, of: this.of, wagons: this.wagons, wright: this.wright, asked: this.asked, journey: this.journey, next: this.next, done: this.done }; }
  load(d?: PferdeSave) { this.of = d?.of ?? {}; this.wagons = d?.wagons ?? 0; this.wright = d?.wright; this.asked = d?.asked ?? -999; this.journey = d?.journey; this.next = d?.next ?? 0; this.done = d?.done ?? 0; this.reseed(); this.sync(); }
  private farms() { return this.s.buildings.filter((b) => b.kind === "farm" && b.construction === undefined); }
  private sync() {
    const F = this.farms();
    for (const id of Object.keys(this.of)) if (!F.some((b) => b.id === id)) { const o = this.of[id]!; delete this.of[id]; if (F[0]) { const t = (this.of[F[0].id] ??= { n: 0, foals: 0 }); t.n += o.n; t.foals += o.foals; } }
    for (const b of F) if (b.herd) { const o = this.of[b.id]; b.herd.horses = o ? o.n + o.foals : 0; }
  }
  count() { return Object.values(this.of).reduce((n, o) => n + o.n, 0); }
  foals() { return Object.values(this.of).reduce((n, o) => n + o.foals, 0); }
  private room() { return this.farms().length * HORSE.perFarm; }
  cartwright(): Agent | undefined { const a = this.wright ? this.s.agents.get(this.wright) : undefined; return a?.alive && a.info.job === "carpenter" ? a : undefined; }
  /** horses that are not on a journey */
  free() { return Math.max(0, this.count() - (this.journey ? 2 : 0)); }
  /** goods go by horse and wagon */
  drawn() { return this.free() >= 1 && this.wagons >= 1; }
  /** ploughing with horses: up to a third faster when every farm has one */
  plough() { return 1 + 0.33 * clamp(this.free() / Math.max(1, this.farms().length)); }
  /** trips to the towns: share of the usual time, how much more the wagon carries */
  tripTime() { return this.drawn() ? 0.6 : 1; }
  tripLoad() { return this.drawn() ? 1 + 0.25 * Math.min(3, this.wagons) : 1; }
  addHorses(n: number) { const F = this.farms().sort((a, b) => (this.of[a.id]?.n ?? 0) - (this.of[b.id]?.n ?? 0)); for (let i = 0; i < n && F.length; i++) { const o = (this.of[F[i % F.length]!.id] ??= { n: 0, foals: 0 }); o.n++; } this.sync(); }

  daily() {
    const s = this.s, r = this.r, d = s.dayAbs(), doy = d % DAYS_PER_YEAR; this.register();
    for (const o of Object.values(this.of)) {
      if (doy >= 10 && doy < 60 && o.n && this.count() >= 2 /* the farms bring them together */ && this.count() + this.foals() < this.room() + 2 && r.chance(o.n * 0.01)) { o.foals++; s.story("fohlen", 20, "event", T.foal, [], 0); }
      if (doy === 210) { o.n += o.foals; o.foals = 0; }
      if (o.n && r.chance(o.n * 0.0002)) o.n--;
    }
    // too many: sold to one of the towns
    if (doy === 215 && this.count() > this.room()) { let k = 0; for (const o of Object.values(this.of)) while (o.n > HORSE.perFarm) { o.n--; k++; } if (k) { s.treasury += k * HORSE.price * 0.8; s.addChron("misc", T.sold(k, Math.round(k * HORSE.price * 0.8)), [], 0); } }
    this.sync();
    if (this.count() < 2 && s.reife.people() >= HORSE.people && d >= HORSE.day && s.treasury >= HORSE.price * 2 + HORSE.reserve + s.reife.people() * 2 && !s.land.ration && d - this.asked >= 70 && !s.drama.hasMotion("pferd_kauf")) { this.asked = d - 60; /* a full agenda may drop it: ask again after 10 days, 70 after a vote */ s.drama.motion({ kind: "ext", ext: "pferd_kauf", prio: 3 }); }
    this.workshop(); this.travel(d);
  }
  private workshop() {
    const s = this.s; if (!this.count()) return;
    if (!this.cartwright()) { const a = s.living().filter((x) => x.info.job === "carpenter" && s.age(x) >= 18).sort((p, q) => (q.life?.skill ?? 0) - (p.life?.skill ?? 0))[0]; if (!a) return; this.wright = a.info.id; s.addChron("misc", T.wright(a.info.name), [a.info.id], 0); return; }
    const W = HORSE.wagon, a = this.cartwright()!;
    if (this.wagons >= Math.min(3, Math.ceil(this.count() / 2)) || s.isSunday() || !this.r.chance(0.08)) return;
    if (!s.economy.has("bretter", W.bretter + 20) || !s.economy.has("eisen", W.eisen) || !s.economy.has("holz", W.holz + 20)) return;
    s.economy.take("bretter", W.bretter); s.economy.take("eisen", W.eisen); s.economy.take("holz", W.holz); this.wagons++; s.life.addJoy(a, 0.06);
    s.addChron("event", T.wagon(a.info.name, this.wagons), [a.info.id], 0);
  }

  // ------------------------------------------------------------ journeys
  private travel(d: number) {
    const s = this.s, r = this.r, j = this.journey;
    if (j) { if (d >= j.back) this.home(j); return; }
    if (d < this.next || this.count() < 2 || !s.nachbarn.towns.length || s.season() === "winter" || s.krank.quarantine || s.isSunday() || s.land.ration) return;
    this.next = d + r.int(...HORSE.journey);
    const L = s.nachbarn.towns.filter((t) => t.stance > -0.5); if (!L.length) return;
    const needed = ["priest", "miller", "baker", "smith", "innkeeper", "teacher", "healer", "shepherd", "child", "elder", "monk"];
    const cands = s.living().filter((a) => !s.entw.isVisitor(a) && !special(s, a) && s.age(a) >= 18 && s.age(a) < 60 && !needed.includes(a.info.job) && !s.krank.of(a) && a.mournUntil < s.T && !a.inside?.startsWith("@") && a.info.homeId && s.bById.get(a.info.homeId)?.kind === "house");
    if (cands.length < 12) return;
    // the curious go first, and take along whom they like
    const a = r.weighted(cands, (x) => 0.1 + x.info.temperament.curiosity ** 2 + (s.nachbarn.kinIn(x) ? 0.8 : 0)), t = s.nachbarn.kinIn(a) ?? r.pick(L);
    const b = cands.filter((x) => x !== a).sort((p, q) => (a.rel[q.info.id] ?? 0) - (a.rel[p.info.id] ?? 0))[0]!;
    this.journey = { ids: [a.info.id, b.info.id], town: t.id, back: d + Math.max(2, Math.ceil(t.days * 2 * 0.6) + r.int(1, 3)), left: false };
    s.addChron("event", T.leave(a.info.name, b.info.name, t.name), this.journey.ids, 0);
    for (const x of [a, b]) { s.remember(x, T.leaveMem(t.name)); if (x.task && x.task.kind !== "sleep") x.task = undefined; }
  }
  /** sim.decide, before anything else: travellers go to the edge of the map and stay away */
  preDecide(a: Agent): boolean {
    const j = this.journey;
    if (!j?.ids.includes(a.info.id)) { if (a.inside === AWAY && !this.s.jugend.isAway(a) /* [Youth] */) a.inside = undefined; return false; }
    const t = this.s.nachbarn.town(j.town); if (!t) return false;
    const h = this.s.hour(); if (a.inside !== AWAY && (h < 6 || h >= 19)) return false; // nobody sets out at night
    if (a.inside === AWAY) j.left = true;
    this.s.assign(a, { kind: "reise", activity: a.inside === AWAY ? "exploring" : "walking", duration: 240, intentWalk: T.walk(t.name), intentDo: T.away(t.name), dest: this.s.nachbarn.edgeOf(t), enter: AWAY, noTalk: true });
    return true;
  }
  private home(j: Journey) {
    const s = this.s, r = this.r, t = s.nachbarn.town(j.town); this.journey = undefined; this.done++;
    const L = j.ids.map((id) => s.agents.get(id)).filter((a): a is Agent => !!a?.alive); if (!L.length || !t) return;
    const was = L.filter((a) => a.inside === AWAY), e = s.nachbarn.edgeOf(t);
    for (const a of L) { a.task = undefined; if (a.inside === AWAY) { a.inside = undefined; a.x = e.x + 0.5; a.y = e.y + 0.5; } a.needs.hunger = Math.min(a.needs.hunger, 0.4); a.needs.energy = Math.max(a.needs.energy, 0.6); a.needs.curiosity = 0.1; }
    if (!was.length) return; // never got away (a storm, an illness): nothing to tell
    const a = was[0]!, b = was[1], ids = was.map((x) => x.info.id), k = this.outcome(t, a);
    for (const x of was) { s.life.addJoy(x, k === "quarrel" ? -0.03 : 0.06); s.remember(x, T.homeMem(t.name)); if (b) s.setRel(x, x === a ? b : a, (x.rel[(x === a ? b : a).info.id] ?? 0) + 0.12); }
    s.ordnung.onRiders(was, t.name); // [Order]
    s.addChron(k === "quarrel" ? "conflict" : "event", T.home(a.info.name, b?.info.name, t.name, k), ids, 0);
  }
  private outcome(t: Town, a: Agent): "trade" | "idea" | "friend" | "quarrel" | "news" {
    const s = this.s, r = this.r;
    if (r.chance(clamp(0.1 - t.stance * 0.12 + (1 - a.info.conscience) * 0.08, 0.03, 0.3))) { s.nachbarn.feel(t, -0.12); return "quarrel"; }
    s.nachbarn.feel(t, 0.05);
    const x = r.next();
    if (x < 0.35) { const g = r.int(15, 40); a.coins += g; s.treasury += Math.round(g * 0.3); return "trade"; }
    if (x < 0.6) { s.entw.inspire(); return "idea"; }
    if (x < 0.8) { s.nachbarn.feel(t, 0.08); return "friend"; }
    return "news";
  }

  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true;
    const cost = HORSE.price * 2;
    this.s.drama.extMotions.pferd_kauf = {
      text: () => T.motion(cost),
      lean: (a: Agent) => (a.beliefs.Neues ?? 0) * 0.5 + (["farmer", "merchant", "carpenter", "woodcutter"].includes(a.info.job) ? 0.5 : 0) + 0.2,
      apply: (_q: unknown, pass: boolean): string => { this.asked = this.s.dayAbs(); if (!pass) return T.no; if (this.s.treasury < cost) return T.poor; this.s.treasury -= cost; this.addHorses(2); return T.yes; },
    };
  }
  notes(a: Agent): string[] { const j = this.journey, t = j?.ids.includes(a.info.id) ? this.s.nachbarn.town(j.town) : undefined; return [...(t ? [T.note(t.name, Math.max(0, j!.back - this.s.dayAbs()))] : []), ...(this.wright === a.info.id && this.cartwright() ? [T.noteWright] : [])]; }
  view(): HorseView { const j = this.journey, t = j && this.s.nachbarn.town(j.town); return { horses: this.count(), foals: this.foals(), wagons: this.wagons, ...(t ? { journey: { town: t.name, names: j!.ids.map((id) => this.s.agents.get(id)?.info.name ?? ""), days: Math.max(0, j!.back - this.s.dayAbs()) } } : {}) }; }
}
function special(s: Sim, a: Agent) { try { return !!s.figures.kindOf(a); } catch { return false; } }
