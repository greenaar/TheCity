// [Herds] The animals of the farms (server/herde.ts, class Herde, sim.herde): cows and sheep are counted per farm.
//  • They have young in spring, grow old, need pasture (room per farm) and fodder in winter; what is too many is slaughtered in late autumn.
//  • Wolves take sheep, a murrain can go through a barn. Both hit less where a shepherd watches.
//  • economy.ts takes milk and wool from the animals that are really there. Caravans buy surplus animals and bring new ones.
//  • New trade shepherd: from HERDE.shepherd sheep on, leads the flocks out to the meadows.
import { DAYS_PER_YEAR, type HerdView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/herde.ts";
type Task = NonNullable<Agent["task"]>;

export const HERDE = { cows: 4, sheep: 6, maxCows: 7, maxSheep: 14, shepherd: 14, per: 45, meat: { cow: 45, sheep: 9 }, coins: { cow: 38, sheep: 9 } };
export interface Flock { cows: number; sheep: number; calves: number; lambs: number; ill?: number }
export interface HerdeSave { v: 1; of: Record<string, Flock>; born: number; taken: number }

export class Herde {
  of: Record<string, Flock> = {};
  born = 0; taken = 0;
  private r = new Rng(1);
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 37 + 11 + Math.floor(this.s.T)); }
  save(): HerdeSave { return { v: 1, of: this.of, born: this.born, taken: this.taken }; }
  load(d?: HerdeSave) { this.of = d?.of ?? {}; this.born = d?.born ?? 0; this.taken = d?.taken ?? 0; this.reseed(); this.sync(); }
  private farms() { return this.s.buildings.filter((b) => b.kind === "farm" && b.construction === undefined); }
  /** every farm has a flock; the numbers also go to the clients with the building */
  private sync() {
    const F = this.farms();
    for (const b of F) { const f = (this.of[b.id] ??= { cows: HERDE.cows, sheep: HERDE.sheep, calves: 0, lambs: 0 }); b.herd = { ...b.herd, cows: f.cows + f.calves, sheep: f.sheep + f.lambs }; }
    for (const id of Object.keys(this.of)) if (!F.some((b) => b.id === id)) delete this.of[id];
  }
  flock(farm: string): Flock { return this.of[farm] ?? { cows: HERDE.cows, sheep: HERDE.sheep, calves: 0, lambs: 0 }; }
  /** cows in milk / sheep to shear (a sick barn gives half) */
  cows(farm: string) { const f = this.flock(farm); return f.cows * (f.ill ? 0.5 : 1) * this.s.tiere.milk(farm) /* [Animals] */; }
  sheep(farm: string) { return this.flock(farm).sheep; }
  total() { let cows = 0, sheep = 0, young = 0, ill = 0; for (const f of Object.values(this.of)) { cows += f.cows; sheep += f.sheep; young += f.calves + f.lambs; if (f.ill) ill++; } return { cows, sheep, young, ill }; }
  shepherds() { return this.s.living().filter((a) => a.info.job === "shepherd"); }
  shepherdsWanted(): number { const n = this.total().sheep; return n >= HERDE.shepherd && this.s.living().length >= 45 ? 1 + Math.floor(n / HERDE.per) : 0; }

  daily() {
    const s = this.s, r = this.r, doy = s.dayAbs() % DAYS_PER_YEAR, guard = this.shepherds().length > 0;
    this.sync();
    for (const b of this.farms()) {
      const f = this.of[b.id]!;
      // young in spring (days 5–65): about two lambs per three ewes, one calf per three cows; a shepherd brings more through
      if (doy >= 5 && doy < 65 && !f.ill) {
        const more = s.tiere.young(b.id); // [Animals]
        if (r.chance(f.sheep * (guard ? 0.013 : 0.01) * more)) { f.lambs++; this.born++; }
        if (r.chance(f.cows * 0.0055 * more)) { f.calves++; this.born++; }
      }
      if (doy === 200) { f.sheep += f.lambs; f.lambs = 0; f.cows += f.calves; f.calves = 0; }
      // old age
      if (r.chance(f.sheep * 0.0004)) f.sheep--;
      if (r.chance(f.cows * 0.0003)) f.cows--;
      // late autumn: what the pasture and the hay cannot feed is slaughtered; when people go hungry one more
      if (doy === 255) {
        const hungry = s.land.ration > 0 ? 1 : 0, room = this.room(b.id);
        const c = Math.max(0, f.cows - Math.max(2, room.cows - hungry)), h = Math.max(0, f.sheep - Math.max(3, room.sheep - hungry * 2));
        if (c + h) { f.cows -= c; f.sheep -= h; s.economy.add("fleisch", c * HERDE.meat.cow + h * HERDE.meat.sheep, "schlachtung"); s.story(`schlachtung:${b.id}`, 200, "misc", T.slaughter(b.name, c, h), [], 0); }
      }
      // murrain
      if (f.ill !== undefined) {
        if (r.chance(guard ? 0.05 : 0.1)) { if (r.chance(0.4) && f.cows > 1) f.cows--; else if (f.sheep > 1) f.sheep--; }
        if (--f.ill <= 0) delete f.ill;
      } else if (s.reife.open("wild") && !s.tiere.safe(b.id) && r.chance((f.cows + f.sheep > 14 ? 0.0012 : 0.0005) * (guard ? 0.6 : 1))) { f.ill = r.int(8, 15); s.story(`viehseuche:${b.id}`, 60, "event", T.murrain(b.name), [], 0); }
      b.herd = { ...b.herd, cows: f.cows + f.calves, sheep: f.sheep + f.lambs };
    }
    if (doy === 66) { const y = this.total().young; if (y >= 3) s.addChron("event", T.spring(y), this.shepherds().slice(0, 1).map((a) => a.info.id), 0); }
    // the first shepherd: somebody calm from a farm (the labour market finds the later ones)
    if (!guard && this.shepherdsWanted() && !s.land.ration && r.chance(0.08)) {
      const farmers = s.living().filter((a) => a.info.job === "farmer");
      const a = farmers.length > 6 ? farmers.filter((x) => s.age(x) >= 16 && s.age(x) < 60 && !x.life?.apprentice && !s.krank.of(x)).sort((p, q) => p.info.temperament.sociability - q.info.temperament.sociability)[0] : undefined;
      if (a) { s.economy.becomes(a, "shepherd"); s.addChron("misc", T.first(a.info.name), [a.info.id], 0); }
    }
  }
  /** room on the pasture and hay for the winter: the more land under the plough per farm, the more straw and stubble */
  private room(farm: string) { const x = { ...this.s.tiere.room(farm) }, hay = this.s.strauch.room(); x.cows += hay.cows; x.sheep += hay.sheep; /* [Animals] [Bushes] */ const per = (this.s.tiles?.fields.length ?? 0) / Math.max(1, this.farms().length), k = clamp(per / 50, 0.6, 1); return { cows: Math.round(HERDE.maxCows * k) + x.cows, sheep: Math.round(HERDE.maxSheep * k) + x.sheep }; }

  /** wolves come to the pasture: returns how many sheep they took (0 = driven off) */
  wolves(): number {
    const L = this.farms().filter((b) => this.of[b.id] && this.of[b.id]!.sheep + this.of[b.id]!.lambs > 0); if (!L.length) return 0;
    const g = this.shepherds();
    if (g.length && this.r.chance(0.55)) { const a = this.r.pick(g); this.s.story("woelfe_hirte", 10, "event", T.drivenOff(a.info.name), [a.info.id], 0); return 0; }
    const f = this.of[this.r.pick(L).id]!; let n = this.r.int(1, 3), k = 0;
    while (n-- > 0) { if (f.lambs > 0) f.lambs--; else if (f.sheep > 1) f.sheep--; else break; k++; }
    this.taken += k; return k;
  }
  /** market day of a caravan: sell what is too many, buy where a barn has got empty (treasury) */
  trade(lead: Agent) {
    const s = this.s; let sold = 0, bought = 0, money = 0;
    for (const b of this.farms()) {
      const f = this.of[b.id]; if (!f || f.ill) continue; const room = this.room(b.id);
      while (f.sheep > room.sheep && sold < 6 && lead.coins >= HERDE.coins.sheep) { f.sheep--; sold++; lead.coins -= HERDE.coins.sheep; money += HERDE.coins.sheep; }
      while (f.cows > room.cows && sold < 8 && lead.coins >= HERDE.coins.cow) { f.cows--; sold++; lead.coins -= HERDE.coins.cow; money += HERDE.coins.cow; }
      if (f.sheep < 4 && s.treasury > 200) { f.sheep += 2; bought += 2; s.treasury -= 2 * HERDE.coins.sheep * 1.3; lead.coins += 2 * HERDE.coins.sheep * 1.3; }
      if (f.cows < 2 && s.treasury > 250) { f.cows++; bought++; s.treasury -= HERDE.coins.cow * 1.3; lead.coins += HERDE.coins.cow * 1.3; }
    }
    if (money) { const farmers = s.living().filter((a) => a.info.job === "farmer" || a.info.job === "shepherd"); for (const a of farmers) a.coins += money / farmers.length; if (!farmers.length) s.treasury += money; }
    if (sold + bought) { s.story("viehhandel", 15, "misc", T.trade(sold, bought), [lead.info.id], 0); this.sync(); }
  }

  /** the shepherd's day: out on the meadow near a farm, shearing in spring */
  workTask(a: Agent, dur: number): Task | undefined {
    if (a.info.job !== "shepherd") return undefined;
    const s = this.s, r = this.r, farm = s.bById.get(a.workId ?? "") ?? this.farms()[0]; if (!farm) return undefined;
    const doy = s.dayAbs() % DAYS_PER_YEAR, H = s.taskHelpers(a), shear = doy >= 60 && doy < 130 && s.economy.wool[farm.id] !== undefined ? r.chance(0.3) : doy >= 60 && doy < 130 && r.chance(0.5);
    if (shear) return H.inside(farm, "working", dur, T.homeWalk, T.shear, { kind: "eco_wool" });
    if (doy >= 270 || doy < 4) return H.inside(farm, "working", dur, T.homeWalk, T.barn, { kind: "eco_stall" });
    const near = s.tiles.meadow.filter((p) => { const d = Math.hypot(p.x - farm.x, p.y - farm.y); return d > 3 && d < 14; });
    const c = s.weite.pasture() /* [Plains] beside the wagon */ ?? (near.length ? r.pick(near) : farm.door);
    return H.outside(s.neighbourTiles(c, 2), "working", dur, T.outWalk, r.pick(T.outDo), { kind: "herde" });
  }
  view(): HerdView { return { ...this.total(), shepherds: this.shepherds().length }; }
}
