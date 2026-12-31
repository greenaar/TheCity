// [Table] What people eat and drink (server/kueche.ts, class Kueche, sim.kueche).
//  • Every household has a favourite dish; when the ingredients are there it is cooked on Sundays.
//  • Honey: with the law about beehives people keep bees and take honey out in summer.
//  • Brewery (law `hopfen`): a brewer turns grain into beer, which is drunk at the inn. Nobody brews while bread is rationed.
//  • Inn kitchen (law `kamin`): a dish of the day from what the stores hold. A dish cooked for the first time is news.
//  • Long table: after a good harvest everybody brings something to the square.
//  • Hardship, gate "brew" (reife.ts): beer that goes sour, and brawls after too much of it.
import type { Building, KitchenView } from "../shared/protocol.ts";
import type { Agent, Sim, Task } from "./sim.ts";
import type { Good } from "./economy.ts";
import { DAYS_PER_YEAR } from "../shared/protocol.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/kueche.ts";

export const KUECHE = { hive: 14, honey: 0.35, brew: 0.03, corn: 0.55, wood: 0.12, perHead: 1.4, thirst: 0.16, price: 1.2, sour: 0.014, brawl: 0.012, guests: 12, table: 236, tableDays: 45 };
export const DISHES: { id: string; needs: Partial<Record<Good, number>>; law?: string }[] = [
  { id: "eintopf", needs: { gemuese: 3, fleisch: 1 } }, { id: "fischsuppe", needs: { fisch: 3, gemuese: 1 } }, { id: "kaesebrot", needs: { brot: 3, kaese: 2 } }, { id: "braten", needs: { fleisch: 4 } }, { id: "gemuesekuchen", needs: { mehl: 2, gemuese: 2, kaese: 1 } },
  { id: "apfelkuchen", needs: { mehl: 2, obst: 3 } }, { id: "honigkuchen", needs: { mehl: 2, honig: 1 } }, { id: "biersuppe", needs: { bier: 2, brot: 2 } }, { id: "raeucherfisch", needs: { fisch: 4 }, law: "raeuchern" }, { id: "pflaumenmus", needs: { mus: 2, brot: 2 } }, { id: "honigbraten", needs: { fleisch: 3, honig: 1 } }, { id: "festpastete", needs: { mehl: 2, fleisch: 2, mus: 1 } },
];
export interface KuecheSave { v: 1; fav: Record<string, string>; known: string[]; today?: string; drunk: number; brewed: number; tables: number; tabled: number; sour?: number }

export class Kueche {
  fav: Record<string, string> = {}; known: string[] = []; today?: string; drunk = 0; brewed = 0; /** long tables held */ tables = 0; /** days until the brewer dares again */ sour = 0;
  private tabled = -1; private guests = new Set<string>(); private r = new Rng(1);
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 251 + 29 + Math.floor(this.s.T)); }
  save(): KuecheSave { return { v: 1, fav: this.fav, known: this.known, today: this.today, drunk: Math.round(this.drunk), brewed: Math.round(this.brewed), tables: this.tables, tabled: this.tabled, sour: this.sour }; }
  load(d?: KuecheSave) { this.fav = d?.fav ?? {}; this.known = d?.known ?? []; this.today = d?.today; this.drunk = d?.drunk ?? 0; this.brewed = d?.brewed ?? 0; this.tables = d?.tables ?? 0; this.tabled = d?.tabled ?? -1; this.sour = d?.sour ?? 0; this.guests.clear(); this.reseed(); }
  brewery(): Building | undefined { return this.s.buildings.find((b) => b.kind === "brauhaus" && b.construction === undefined); }
  kitchen() { return (this.s.entw.built.wirtskueche ?? 0) > 0; }
  hives() { return this.s.discovered.includes("bienenkorb") ? Math.max(2, Math.floor(this.s.living().length / KUECHE.hive)) : 0; }
  private can(x: (typeof DISHES)[number]) { return (!x.law || this.s.discovered.includes(x.law)) && Object.entries(x.needs).every(([g, n]) => this.s.economy.has(g as Good, n! * 2)); }
  private use(x: (typeof DISHES)[number], k = 1) { for (const [g, n] of Object.entries(x.needs)) this.s.economy.take(g as Good, n! * k); }

  daily() {
    const s = this.s, d = s.dayAbs(), doy = d % DAYS_PER_YEAR, P = s.living().length, ec = s.economy, r = this.r;
    if (this.sour > 0) this.sour--;
    if (this.hives() && doy >= 40 && doy < 220 && s.stormUntil <= s.T) ec.add("honig", this.hives() * KUECHE.honey * (doy >= 70 && doy < 180 ? 1 : 0.4), "imkerei");
    // the inn: what was drunk yesterday
    const inn = s.living().find((a) => a.info.job === "innkeeper"), beer = Math.min(ec.stock().bier, P * KUECHE.thirst * (s.isSunday() ? 1.6 : 1));
    if (beer > 0.5) { ec.take("bier", beer); this.drunk += beer; const L = r.shuffle(s.living().filter((a) => s.age(a) >= 16 && a.coins > 3)).slice(0, Math.ceil(beer / 2)); for (const a of L) { s.life.addJoy(a, 0.006); const c = Math.min(a.coins, KUECHE.price); a.coins -= c; if (inn) inn.coins += c * 0.5; s.treasury += c * 0.1; const b = this.brewer(); if (b) b.coins += c * 0.4; } this.trouble(L); }
    // the dish of the day
    this.guests.clear(); this.today = undefined;
    if (this.kitchen() && inn && !s.land.ration) { const L = DISHES.filter((x) => this.can(x)); if (L.length) { const x = r.weighted(L, (q) => (this.known.includes(q.id) ? 1 : 1.5)); this.use(x); this.today = x.id; this.know(x.id, inn); } }
    if (s.isSunday() && !s.land.ration) this.sunday();
    if (doy >= KUECHE.table && doy < KUECHE.table + 20 && this.tabled < Math.floor(d / DAYS_PER_YEAR) && !s.isSunday() && s.stormUntil <= s.T && !s.krank.quarantine && !s.land.ration && s.land.storeDays() >= KUECHE.tableDays) this.table(d);
  }
  private know(id: string, a: Agent) { if (this.known.includes(id)) return; this.known.push(id); this.s.story("neues_gericht", 25, "misc", T.firstDish(a.info.name, T.dish[id]!), [a.info.id], 0); }
  /** favourite dishes at home */
  private sunday() {
    const s = this.s, r = this.r;
    for (const b of s.buildings) {
      if (b.kind !== "house") continue; const L = (b.residents ?? []).map((id) => s.agents.get(id)).filter((a): a is Agent => !!a?.alive); if (!L.length) { delete this.fav[b.id]; continue; }
      const f = (this.fav[b.id] ??= r.pick(DISHES.filter((x) => !x.law).slice(0, 7)).id), x = DISHES.find((q) => q.id === f); if (!x || !this.can(x)) continue;
      this.use(x, 0.3); for (const a of L) { s.life.addJoy(a, 0.008); if (s.age(a) < 14 && r.chance(0.02)) s.remember(a, T.favMem(T.dish[f]!)); }
    }
  }
  /** after the harvest: one long table on the square */
  private table(d: number) {
    const s = this.s, P = s.living().length; this.tabled = Math.floor(d / DAYS_PER_YEAR); this.tables++; const L = this.r.shuffle(DISHES.filter((x) => this.can(x))).slice(0, 4); for (const x of L) this.use(x, Math.max(1, P / 40));
    if (s.economy.stock().bier > 5) s.economy.take("bier", Math.min(s.economy.stock().bier * 0.4, P * 0.4)); s.festivalUntil = Math.max(s.festivalUntil, s.T + 21 * 60);
    for (const a of s.living()) { s.life.addJoy(a, 0.03 + L.length * 0.005); a.needs.social = Math.max(0, a.needs.social - 0.3); } s.addChron("festival", T.table(L.map((x) => T.dish[x.id]!), this.tables === 1), [], 0);
  }
  private trouble(L: Agent[]) {
    const s = this.s, r = this.r, lv = s.reife.level("brew"); if (!lv) return;
    if (r.chance(KUECHE.sour * lv) && s.economy.stock().bier > 8) this.spoil();
    if (L.length >= 4 && r.chance(KUECHE.brawl * lv)) this.brawl(L);
  }
  private spoil() { const s = this.s, a = this.brewer(); s.economy.take("bier", s.economy.stock().bier * 0.8); this.sour = 6; if (a) { s.drama.addRep(a, -0.05); s.life.addJoy(a, -0.04); } s.addChron("event", T.sour(a?.info.name), a ? [a.info.id] : [], 0); }
  private brawl(L: Agent[]) {
    const s = this.s; let best: [Agent, Agent] | undefined, w = 1; for (const a of L) for (const b of L) if (a !== b && a.spouse !== b.info.id) { const k = (a.rel[b.info.id] ?? 0) - a.info.temperament.stubbornness * 0.3; if (k < w) { w = k; best = [a, b]; } }
    if (!best) return; const [a, b] = best; s.drama.onDispute(a, b, 0.5, T.brawlWhy); for (const x of best) { x.needs.energy = Math.min(x.needs.energy, 0.35); s.life.addJoy(x, -0.02); } s.story("bierschlaegerei", 12, "conflict", T.brawl(a.info.name, b.info.name), [a.info.id, b.info.id], 0);
  }

  // ------------------------------------------------------------ brewery
  brewer() { return this.s.living().find((a) => a.info.job === "brewer"); }
  appoint(): string { const s = this.s, a = s.living().filter((x) => ["farmer", "woodcutter", "miller", "baker"].includes(x.info.job) && s.age(x) >= 18 && s.age(x) < 58 && !s.entw.isVisitor(x)).sort((p, q) => q.info.temperament.sociability + q.info.temperament.curiosity - p.info.temperament.sociability - p.info.temperament.curiosity)[0]; if (!a) return ""; s.economy.becomes(a, "brewer"); return T.brewer(a.info.name); }
  private enough() { return this.sour > 0 || !!this.s.land.ration || this.s.land.storeDays() < 15 || this.s.economy.stock().bier >= this.s.living().length * KUECHE.perHead; }
  workTask(a: Agent, wp: Building, workEnd: number): Task | undefined {
    if (a.info.job !== "brewer") return undefined; const dur = Math.min(Math.max(15, (workEnd - this.s.hour()) * 60), this.r.range(70, 130));
    return { kind: wp.kind === "brauhaus" ? "brauen" : "work", activity: "working", duration: dur, intentWalk: T.brewWalk, intentDo: this.enough() ? T.brewRest : this.r.pick(T.brewDo), dest: wp.door, enter: wp.id };
  }
  /** per working minute (sim.updateNeeds) */
  work(a: Agent, dt: number) {
    if (a.task?.kind !== "brauen" || !a.inside || this.enough()) return; const ec = this.s.economy, u = dt * KUECHE.brew * (0.6 + 0.8 * (a.life?.skill ?? 0.3)) * this.s.entw.workMult(a, "brauen");
    if (!ec.has("korn", u * KUECHE.corn) || !ec.has("holz", u * KUECHE.wood)) return; ec.take("korn", u * KUECHE.corn); ec.take("holz", u * KUECHE.wood); ec.add("bier", u, "brauerei"); this.brewed += u;
  }
  /** somebody has eaten at the inn (sim.ts, onDone of the meal) */
  meal(a: Agent) { if (!this.today || this.guests.size >= KUECHE.guests || this.guests.has(a.info.id)) return; this.guests.add(a.info.id); this.s.life.addJoy(a, 0.015); a.mood = clamp(a.mood + 0.05, -1, 1); }
  /** beekeepers in their free time */
  freeTime(a: Agent): boolean {
    const s = this.s, doy = s.dayAbs() % DAYS_PER_YEAR, h = s.hour(); if (!this.hives() || doy < 60 || doy > 210 || h < 9 || h > 18 || s.age(a) < 16 || a.info.temperament.anxiety > 0.6 || !this.r.chance(0.05)) return false;
    const home = s.bById.get(a.info.homeId), t = home ? s.tiles.meadow.filter((p) => Math.hypot(p.x - home.x, p.y - home.y) < 14) : []; if (!t.length) return false; const dest = this.r.pick(t);
    s.assign(a, { kind: "imkern", activity: "working", duration: this.r.range(40, 70), intentWalk: T.beeWalk, intentDo: this.r.pick(T.beeDo), dest, wander: { tiles: s.neighbourTiles(dest, 1), next: 0 }, onDone: () => s.economy.add("honig", 0.6, "imkerei") }); return true;
  }
  god(ev: "sour_beer" | "good_brew") {
    const s = this.s; if (ev === "sour_beer") { if (s.economy.stock().bier < 1) s.economy.add("bier", 10); this.spoil(); const L = s.living().filter((a) => s.age(a) >= 18); this.brawl(this.r.shuffle(L).slice(0, 10)); return; }
    this.sour = 0; s.economy.add("bier", s.living().length * 0.8, "brauerei"); for (const a of s.living()) if (s.age(a) >= 16) s.life.addJoy(a, 0.02); s.addChron("festival", T.goodBrew, [], 0);
  }
  notes(a: Agent): string[] { const f = this.fav[a.info.homeId]; return f ? [T.noteFav(T.dish[f]!)] : []; }
  view(): KitchenView | undefined { const s = this.s, v = { hives: this.hives(), beer: Math.round(s.economy.stock().bier), honey: Math.round(s.economy.stock().honig), brewery: !!this.brewery(), dishes: this.known.length, ...(this.today ? { today: T.dish[this.today]! } : {}) }; return v.hives || v.brewery || v.dishes || v.beer ? v : undefined; }
}
