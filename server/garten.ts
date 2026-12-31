// [Gardens] Front gardens, the flower show and the glasshouse (server/garten.ts, class Garten, sim.garten).
//  • From 60 people on people lay out small gardens beside their houses. What grows there depends on who they are: tidy rows, a wild meadow, vegetables,
//    roses, herbs, or a prize marrow. Somebody has to look after them, otherwise they fade.
//  • Rare seeds come from the towns and from the road. In early summer the flower show awards a prize.
//  • Law `glaswaerme` and project `glashaus`: fresh vegetables in winter and better plants for the show.
//  • Hardship, gate "garden" (reife.ts): slugs, and somebody who cuts up the favourite's marrow the night before the show. The council may bring in
//    hedgehogs and ducks. God mode: `slugs` and `blossom_year`.
import type { GardensView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/garten.ts";

export const GARTEN = { people: 60, day: 170, max: 26, every: 5, show: 98, care: 0.08, fade: 0.012, slugs: 0.008, cut: 0.35, hedgehogs: 25, seeds: 0.012 };
/** style: 0 tidy rows, 1 wild meadow, 2 vegetables, 3 roses, 4 herbs, 5 one enormous marrow */
export interface Garden { home: string; x: number; y: number; style: number; by: string; care: number }
export interface GartenSave { v: 1; list: Garden[]; next: number; seeds: string[]; year: number; prize?: { name: string; year: number; style: number }; slugs: number; hedgehogs?: boolean; last: number; cut: number; bloom: number; shows: number }

export class Garten {
  list: Garden[] = []; /** names of rare plants */ seeds: string[] = []; prize?: GartenSave["prize"]; /** slugs until this day */ slugs = 0; hedgehogs = false; cut = 0; shows = 0; /** everything blossoms until this day */ bloom = 0; private next = 0; private year = -1; private last = -999; private r = new Rng(1); private registered = false; private taken?: Set<number>;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 449 + 19 + Math.floor(this.s.T)); this.taken = undefined; }
  save(): GartenSave { return { v: 1, list: this.list, next: this.next, seeds: this.seeds, year: this.year, prize: this.prize, slugs: this.slugs, hedgehogs: this.hedgehogs, last: this.last, cut: this.cut, bloom: this.bloom, shows: this.shows }; }
  load(d?: GartenSave) { this.list = d?.list ?? []; this.next = d?.next ?? 0; this.seeds = d?.seeds ?? []; this.year = d?.year ?? -1; this.prize = d?.prize; this.slugs = d?.slugs ?? 0; this.hedgehogs = d?.hedgehogs ?? false; this.last = d?.last ?? -999; this.cut = d?.cut ?? 0; this.bloom = d?.bloom ?? 0; this.shows = d?.shows ?? 0; this.reseed(); }
  house() { return this.s.buildings.find((b) => b.kind === "glashaus" && b.construction === undefined); }
  private key(x: number, y: number) { return y * this.s.map.width + x; }
  /** nobody builds on a garden */
  at(x: number, y: number) { this.taken ??= new Set(this.list.map((g) => this.key(g.x, g.y))); return this.taken.has(this.key(x, y)); }
  keep(): [number, number, number, number][] { return this.list.map((g) => [g.x, g.y, 1, 1]); }
  mods(): Partial<Record<Lever, number>>[] { const n = this.list.length; return n ? [{ laune: Math.min(0.008, n * 0.0004), gesund: this.house() ? 0.98 : 1, zuzug: 1 + n * 0.002 }] : []; }
  private owner(g: Garden): Agent | undefined { const s = this.s, L = (s.bById.get(g.home)?.residents ?? []).map((id) => s.agents.get(id)).filter((a): a is Agent => !!a?.alive && s.age(a) >= 14); return L.find((a) => a.info.name === g.by) ?? L[0]; }
  /** 0..1 how much is in flower today */
  blossom(g: Garden): number { const s = this.s, d = s.dayAbs(), doy = d % 360; if (d < this.bloom) return 1; const t = doy < 30 ? doy / 60 : doy < 230 ? 0.5 + 0.5 * clamp((doy - 30) / 50) : doy < 285 ? 1 - (doy - 230) / 55 : 0; return clamp(t * (0.35 + 0.65 * g.care) * (this.slugs > d ? 0.45 : 1)); }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(), doy = d % 360, y = Math.floor(d / 360); if (s.reife.people() < GARTEN.people || d < GARTEN.day) return; const n = this.list.length; this.list = this.list.filter((g) => { const b = s.bById.get(g.home); return !!b && !b.abandoned && !s.blocked[this.key(g.x, g.y)]; }); if (n !== this.list.length) this.taken = undefined;
    for (const g of this.list) g.care = clamp(g.care - GARTEN.fade * (doy > 285 ? 0.2 : 1)); if (this.slugs && d >= this.slugs) { this.slugs = 0; s.story("garten_ende", 60, "misc", T.slugsGone, [], 0); }
    if (d >= this.next && doy < 240 && this.list.length < GARTEN.max) { this.next = d + GARTEN.every; this.lay(); }
    if (this.list.length > 2 && s.nachbarn.towns.length && this.seeds.length < T.seeds.length && r.chance(GARTEN.seeds * (s.entw.law("erbgang") ? 2 : 1))) { const q = T.seeds[this.seeds.length]!, g = r.pick(this.list), a = this.owner(g); this.seeds.push(q); g.care = clamp(g.care + 0.3); s.addChron("discovery", T.seed(a?.info.name ?? g.by, q, r.pick(s.nachbarn.towns).name), a ? [a.info.id] : [], 0); }
    if (this.house() && s.season() === "winter" && d % 3 === 0) { s.economy.add("gemuese", 3, "glashaus"); s.story("garten_glas", 200, "misc", T.winterGreen, [], 0); }
    const lv = s.reife.level("garden"); if (doy === GARTEN.show && this.year !== y && this.list.length >= 4 && !s.krank.quarantine) { this.year = y; this.show(y, lv); }
    if (lv > 0 && !this.slugs && doy > 40 && doy < 220 && d - this.last > 40 && r.chance(GARTEN.slugs * lv * (this.hedgehogs ? 0.25 : 1))) this.slugTime();
  }
  private style(a: Agent): number { const t = a.info.temperament, W = [a.info.conscience, t.curiosity, a.info.job === "farmer" ? 1.1 : 0.45, t.sociability, a.info.job === "healer" || this.s.age(a) > 60 ? 1.1 : t.anxiety * 0.6, t.stubbornness]; let k = 0; for (let i = 1; i < 6; i++) if (W[i]! + this.r.range(0, 0.25) > W[k]!) k = i; return k; }
  private lay(): boolean {
    const s = this.s, r = this.r, W = s.map.width, have = new Set(this.list.map((g) => g.home)), doors = new Set(s.buildings.map((b) => this.key(b.door.x, b.door.y)));
    for (const b of r.shuffle(s.buildings.filter((b) => b.kind === "house" && b.construction === undefined && !b.abandoned && !have.has(b.id) && (b.residents?.length ?? 0) > 0))) {
      const a = b.residents!.map((id) => s.agents.get(id)).filter((x): x is Agent => !!x?.alive && s.age(x) >= 18).sort((p, q) => q.info.temperament.curiosity - p.info.temperament.curiosity)[0]; if (!a) continue; let best: { x: number; y: number } | undefined, bv = 99;
      for (let y = b.y - 1; y <= b.y + b.h; y++) for (let x = b.x - 1; x <= b.x + b.w; x++) { if ((x >= b.x && x < b.x + b.w) && (y >= b.y && y < b.y + b.h)) continue; if (x < 1 || y < 1 || x >= W - 1 || y >= s.map.height - 1) continue; const i = this.key(x, y), t = s.map.terrain[i]; if ((t !== "grass" && t !== "meadow") || s.blocked[i] || doors.has(i) || s.freizeit.onPlay(x, y) || s.pfade.level(i) >= 2) continue; const v = Math.hypot(x - b.door.x, y - b.door.y); if (v < bv) { bv = v; best = { x, y }; } }
      if (!best) continue; const g: Garden = { home: b.id, ...best, style: this.style(a), by: a.info.name, care: 0.6 }; this.list.push(g); this.taken = undefined; s.life.addJoy(a, 0.04); if (this.list.length === 1) s.addChron("event", T.first(a.info.name, T.style[g.style]!), [a.info.id], 0); else s.story("garten_neu", 45, "misc", r.pick(T.laid)(a.info.name, T.style[g.style]!), [a.info.id], 0); return true;
    }
    return false;
  }
  private show(y: number, lv: number) {
    const s = this.s, r = this.r, L = this.list.map((g) => ({ g, a: this.owner(g), v: g.care + r.range(0, 0.4) + (this.house() ? 0.05 : 0) + (g.style === 5 ? 0.12 : 0) })).filter((q): q is { g: Garden; a: Agent; v: number } => !!q.a).sort((p, q) => q.v - p.v); if (L.length < 3) return; this.shows++; let k = 0;
    if (lv > 0 && r.chance(GARTEN.cut * lv)) { this.sabotage(L[0]!, L.slice(1).map((q) => q.a)); k = 1; } const w = L[k]!; this.prize = { name: w.a.info.name, year: y + 1, style: w.g.style }; w.a.coins += 12; s.life.addJoy(w.a, 0.15); s.drama.addRep(w.a, 0.08); s.setEmotion(w.a, "joy", 1); s.remember(w.a, T.prizeMem); for (const a of s.living()) if (r.chance(0.5)) s.life.addJoy(a, 0.015); s.festivalUntil = Math.max(s.festivalUntil, s.T + 18 * 60); s.addChron("festival", r.pick(T.show)(w.a.info.name, T.entry[w.g.style]!, L[k + 1]!.a.info.name), [w.a.info.id, L[k + 1]!.a.info.id], 0);
  }
  // ------------------------------------------------------------ hardship
  private sabotage(q: { g: Garden; a: Agent }, rivals: Agent[]) { const s = this.s, r = this.r, b = r.weighted(rivals.slice(0, 6), (x) => 0.1 + (1 - x.info.conscience) + x.info.temperament.stubbornness * 0.5); this.cut++; q.g.care *= 0.3; s.setEmotion(q.a, "sadness", 1); s.life.addJoy(q.a, -0.08); const seen = r.chance(0.5); if (seen) { s.drama.addRep(b, -0.15); s.setRel(q.a, b, (q.a.rel[b.info.id] ?? 0) - 0.4); s.setEmotion(b, "shame", 0.9); } s.addChron("conflict", seen ? T.caught(q.a.info.name, b.info.name) : T.cut(q.a.info.name), [q.a.info.id, ...(seen ? [b.info.id] : [])], 0); }
  private slugTime() { const s = this.s; this.last = s.dayAbs(); this.slugs = this.last + this.r.int(18, 34); for (const g of this.list) { g.care *= 0.65; const a = this.owner(g); if (a && this.r.chance(0.4)) { s.setEmotion(a, "anger", 0.4); s.life.addJoy(a, -0.015); } } s.economy.scale("gemuese", 0.82); s.addChron("event", this.r.pick(T.slugs), [], 0); if (!this.hedgehogs && !s.drama.hasMotion("garten_igel")) s.drama.motion({ kind: "ext", ext: "garten_igel", prio: 4 }); }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.garten_igel = { text: () => T.motion(GARTEN.hedgehogs), lean: (a) => (this.list.some((g) => g.home === a.info.homeId) ? 0.5 : 0.1) + a.info.temperament.curiosity * 0.2 + (s.treasury > 150 ? 0.1 : -0.3), apply: (_q, pass) => { if (!pass || s.treasury < GARTEN.hedgehogs) return T.motionNo; s.treasury -= GARTEN.hedgehogs; this.hedgehogs = true; if (this.slugs) this.slugs = Math.min(this.slugs, s.dayAbs() + 4); return T.motionYes; } };
  }
  /** sim.decide: an hour in the garden */
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, h = s.hour(); if (!this.list.length || h < 7 || h >= 21 || s.dayAbs() % 360 > 280 || s.age(a) < 10 || s.stormUntil > s.T) return false; const g = this.list.find((q) => q.home === a.info.homeId); if (!g || !r.chance(GARTEN.care * (a.info.name === g.by ? 2.2 : 1) * (g.care < 0.4 ? 1.8 : 1))) return false;
    s.assign(a, s.taskHelpers(a).outside(s.neighbourTiles(g, 1), "working", r.range(30, 65), T.walk, this.slugs ? T.slugDo : r.pick(T.do[g.style]!), { kind: "garten", onDone: (x) => { g.care = clamp(g.care + 0.14 + (x.life?.skill ?? 0.3) * 0.06); s.life.addJoy(x, 0.01); x.needs.energy = Math.max(0, x.needs.energy - 0.03); if (g.style === 2 && r.chance(0.5)) s.economy.add("gemuese", 1, "garten"); } })); return true;
  }
  god(ev: "slugs" | "blossom_year") {
    const s = this.s; if (ev === "slugs") { if (this.list.length) this.slugTime(); else { s.economy.scale("gemuese", 0.8); s.addChron("event", T.oneSlug, [], 0); } return; }
    this.slugs = 0; this.bloom = s.dayAbs() + 40; for (const g of this.list) g.care = 1; for (let i = 0; i < 3 && this.list.length < GARTEN.max; i++) this.lay(); s.economy.add("honig", 6, "garten"); for (const a of s.living()) s.life.addJoy(a, 0.03); s.addChron("festival", T.blossom, [], 0);
  }
  notes(a: Agent): string[] { const g = this.list.find((q) => q.home === a.info.homeId && q.by === a.info.name); return [...(g ? [T.note(T.style[g.style]!)] : []), ...(this.prize?.name === a.info.name ? [T.notePrize(this.prize.year)] : [])]; }
  view(): GardensView | undefined {
    if (!this.list.length) return undefined; const d = this.s.dayAbs(); return { list: this.list.map((g) => [g.x, g.y, g.style, Math.round(this.blossom(g) * 4), ...(this.prize?.name === g.by ? [1] : [])]), seeds: this.seeds.length, ...(this.prize ? { prize: { name: this.prize.name, what: T.entry[this.prize.style]!, year: this.prize.year } } : {}), ...(this.slugs > d ? { slugs: this.slugs - d } : {}), ...(this.hedgehogs ? { hedgehogs: true as const } : {}), ...(this.house() ? { glass: true as const } : {}), ...(this.bloom > d ? { bloom: this.bloom - d } : {}) };
  }
}
