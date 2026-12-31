// [Museum] Things that have a story (server/museum.ts, class Museum, sim.museum).
//  • Project `museum`, once there are MUSEUM.need things worth showing: finds from the dig, inventions, wreaths of the great fair, drawings of the
//    sky, old barrels, relics of explorers and wars, and heirlooms that families lend.
//  • Someone keeps it, dusts it and gives tours. People come in their free time and learn; guests from the towns pay.
//  • Hardship, gate "museum" (reife.ts): something is stolen, or the finest piece turns out to be a forgery. A thief can be caught, a stolen
//    piece can come back. The council may pay for locks. God mode: `museum_theft` and `great_exhibition`.
import type { ExhibitKind, MuseumView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/museum.ts";

export const MUSEUM = { need: 4, max: 16, every: 6, theft: 0.0035, forged: 0.002, locks: 60, back: 0.03, fee: 1, guests: 0.45, visit: 0.05 };
interface Piece { id: string; k: ExhibitKind; name: string; of?: string; day: number; /** stolen on this day */ gone?: number; /** known to be a forgery */ fake?: true }
export interface MuseumSave { v: 1; pieces: Piece[]; keeper?: string; visits: number; guests: number; next: number; stolen: number; locks?: boolean; last: number; fair?: number; out: string[] }

export class Museum {
  pieces: Piece[] = []; keeper?: string; visits = 0; guests = 0; stolen = 0; locks = false; /** great exhibition until this day */ fair = 0; private out: string[] = []; private next = 0; private last = -999; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 431 + 29 + Math.floor(this.s.T)); }
  save(): MuseumSave { return { v: 1, pieces: this.pieces, keeper: this.keeper, visits: this.visits, guests: this.guests, next: this.next, stolen: this.stolen, locks: this.locks, last: this.last, fair: this.fair, out: this.out }; }
  load(d?: MuseumSave) { this.pieces = d?.pieces ?? []; this.keeper = d?.keeper; this.visits = d?.visits ?? 0; this.guests = d?.guests ?? 0; this.next = d?.next ?? 0; this.stolen = d?.stolen ?? 0; this.locks = d?.locks ?? false; this.last = d?.last ?? -999; this.fair = d?.fair ?? 0; this.out = d?.out ?? []; this.reseed(); }
  house() { return this.s.buildings.find((b) => b.kind === "museum" && b.construction === undefined); }
  private ag(id?: string): Agent | undefined { const a = id ? this.s.agents.get(id) : undefined; return a?.alive ? a : undefined; }
  shown() { return this.pieces.filter((p) => p.gone === undefined && !p.fake); }
  /** everything in the village that is worth a glass case */
  worth(): Omit<Piece, "day">[] {
    const s = this.s, o: Omit<Piece, "day">[] = []; for (const k of new Set(s.grabung.view()?.finds ?? [])) if (k !== "wall" && k !== "door") o.push({ id: `dig:${k}`, k: "dig", name: T.dig[k as keyof typeof T.dig] });
    for (const m of s.erfinder.made) o.push({ id: `inv:${m.id}`, k: "invention", name: T.inv[m.id], of: m.by }); const w = s.messe.champions[0]; if (w) o.push({ id: "fair", k: "fair", name: T.wreath, of: w.name }); for (const k of ["comet", "eclipse"] as const) if (s.himmel.seen[k]) o.push({ id: `sky:${k}`, k: "sky", name: T.sky[k] });
    if (s.keller.pressed || s.keller.best) o.push({ id: "barrel", k: "craft", name: T.barrel }); if (s.kloster.view()) o.push({ id: "monks", k: "craft", name: T.monks }); if (s.rivale.view()) o.push({ id: "rival", k: "craft", name: T.rival }); if (s.winter.champion) o.push({ id: "skate", k: "fair", name: T.skates, of: s.winter.champion }); for (const p of s.land.places) if (p.found !== undefined && p.kind === "ruins") { o.push({ id: "explorer", k: "explorer", name: T.explorer, of: p.by }); break; }
    for (const h of s.erben.pieces.filter((x) => x.past.length).slice(0, 5)) { const a = this.ag(h.owner); if (a) o.push({ id: `heir:${h.id}`, k: "heirloom", name: T.heir[h.kind], of: h.maker }); } return o;
  }
  ready() { return this.worth().length >= MUSEUM.need; }
  mods(): Partial<Record<Lever, number>>[] { const n = this.house() ? this.shown().length : 0; return n ? [{ lehre: 1 + n * 0.008, zuzug: 1 + n * 0.004, laune: 0.0005 * n }] : []; }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(); if (!this.house()) return; let k = this.ag(this.keeper); if (k && s.age(k) > 78) k = undefined;
    if (!k) { k = s.living().filter((a) => s.age(a) >= 30 && !s.entw.isVisitor(a) && !["priest", "monk", "healer", "innkeeper"].includes(a.info.job)).sort((p, q) => this.fit(q) - this.fit(p))[0]; if (!k) return; const was = this.keeper; this.keeper = k.info.id; s.life.addJoy(k, 0.08); s.addChron("event", was ? T.heir_(k.info.name) : T.first(k.info.name), [k.info.id], 0); }
    if (d >= this.next && this.pieces.length < MUSEUM.max) { this.next = d + MUSEUM.every; const have = new Set([...this.pieces.map((p) => p.id), ...this.out]), N = this.worth().filter((p) => !have.has(p.id)); if (N.length) { const p = N[0]!; this.pieces.push({ ...p, day: d }); s.story("museum_neu", 10, "event", r.pick(T.added)(p.name, k.info.name), [k.info.id], 0); } }
    if (s.nachbarn.towns.length && !s.krank.quarantine && this.shown().length && (d % 3 === 0 || d < this.fair)) { const n = Math.round((this.shown().length * MUSEUM.guests + s.nachbarn.towns.length) * r.range(0.5, 1.3) * (d < this.fair ? 2 : 1)); this.guests += n; s.treasury += n * MUSEUM.fee; k.coins += 1; }
    for (const p of this.pieces) if (p.gone !== undefined && d - p.gone > 12 && r.chance(MUSEUM.back)) { delete p.gone; s.addChron("event", r.pick(T.back)(p.name), [], 0); for (const a of s.living()) if (r.chance(0.3)) s.life.addJoy(a, 0.01); }
    const lv = s.reife.level("museum") * (this.locks ? 0.3 : 1); if (lv > 0 && this.shown().length > 2 && d - this.last > 40) { if (r.chance(MUSEUM.theft * lv * 2)) this.theft(); else if (r.chance(MUSEUM.forged * lv * 2)) this.forgery(); }
  }
  private fit(a: Agent) { return (["scholar", "teacher"].includes(a.info.job) ? 0.6 : 0) + (this.s.age(a) > 55 ? 0.4 : 0) + a.info.temperament.curiosity * 0.4 + a.info.conscience * 0.3; }
  // ------------------------------------------------------------ hardship
  private theft() {
    const s = this.s, r = this.r, L = this.shown(); if (!L.length) return; const p = r.pick(L), w = s.living().find((a) => a.info.job === "watchman"); this.last = s.dayAbs();
    if (r.chance(s.nacht.guard() * 0.6 + (this.locks ? 0.25 : 0))) { if (w) { s.drama.addRep(w, 0.08); w.coins += 6; } s.treasury += 10; s.addChron("conflict", T.caught(p.name, w?.info.name ?? T.somebody), w ? [w.info.id] : [], 0); return; }
    p.gone = this.last; this.stolen++; const k = this.ag(this.keeper); if (k) { s.setEmotion(k, "sadness", 0.9); s.life.addJoy(k, -0.06); s.remember(k, T.theftMem(p.name)); } s.addChron("conflict", r.pick(T.theft)(p.name, k?.info.name ?? T.somebody), k ? [k.info.id] : [], 0); this.ask();
  }
  private forgery() { const s = this.s, r = this.r, L = this.shown().filter((p) => p.k === "dig" || p.k === "heirloom" || p.k === "explorer"); if (!L.length) return; const p = r.pick(L), k = this.ag(this.keeper), b = s.living().filter((a) => s.age(a) > 6 && s.age(a) < 14)[0]; this.last = s.dayAbs(); p.fake = true; this.out.push(p.id); this.pieces = this.pieces.filter((x) => x !== p); if (k) { s.setEmotion(k, "shame", 0.9); s.drama.addRep(k, -0.05); } s.addChron("event", T.forged(p.name, b?.info.name ?? T.somebody, k?.info.name ?? T.somebody), [...(k ? [k.info.id] : []), ...(b ? [b.info.id] : [])], 0); }
  private ask() { const s = this.s; if (!this.locks && !s.drama.hasMotion("museum_schloss")) s.drama.motion({ kind: "ext", ext: "museum_schloss", prio: 4 }); }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.museum_schloss = { text: () => T.motion(MUSEUM.locks), lean: (a) => (a.info.id === this.keeper ? 1 : 0) + a.info.temperament.anxiety * 0.3 + a.info.temperament.curiosity * 0.3 - 0.2 + (s.treasury > 300 ? 0.1 : -0.3), apply: (_q, pass) => { if (!pass || s.treasury < MUSEUM.locks) return T.motionNo; s.treasury -= MUSEUM.locks; this.locks = true; return T.motionYes; } };
  }
  /** sim.decide: a visit, the children with a guided tour */
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, b = this.house(), h = s.hour(), L = this.shown(); if (!b || !L.length || h < 10 || h >= 18 || s.age(a) < 6 || s.entw.isVisitor(a)) return false; const me = a.info.id === this.keeper, kid = s.age(a) < 14; if (!r.chance(me ? 0.6 : MUSEUM.visit * (0.4 + a.info.temperament.curiosity) * (s.dayAbs() < this.fair ? 3 : 1))) return false; const p = r.pick(L);
    s.assign(a, s.taskHelpers(a).inside(b, me ? "working" : "idle", r.range(35, 75), T.walk, me ? r.pick(T.keep)(p.name) : r.pick(kid ? T.kid : T.look)(p.name), { kind: "museum", onDone: (x) => { x.needs.curiosity = Math.max(0, x.needs.curiosity - 0.4); if (me) return; this.visits++; s.life.addJoy(x, 0.01); if (x.coins > 6 && !kid) { x.coins -= MUSEUM.fee; s.treasury += MUSEUM.fee; } if (r.chance(0.15)) s.know.observe(x, 1); if (kid) { const l = s.life.ensure(x); l.skill = clamp((l.skill ?? 0.3) + 0.004); } } })); return true;
  }
  god(ev: "museum_theft" | "great_exhibition") {
    const s = this.s; if (ev === "museum_theft") { if (this.house() && this.shown().length) { const n = this.locks; this.locks = false; this.theft(); this.locks = n; } else s.addChron("event", T.spoon, [], 0); return; }
    for (const p of this.pieces) delete p.gone; for (const a of s.living()) { s.life.addJoy(a, 0.02); a.needs.curiosity = Math.max(0, a.needs.curiosity - 0.3); } if (this.house()) { this.fair = s.dayAbs() + 14; s.addChron("festival", T.exhibition(this.shown().length), [], 0); } else { s.entw.inspire(); s.addChron("festival", T.table, [], 0); }
  }
  notes(a: Agent): string[] { return a.info.id === this.keeper && this.house() ? [T.note(this.shown().length)] : []; }
  view(): MuseumView | undefined {
    if (!this.house()) return undefined; const g = this.pieces.filter((p) => p.gone !== undefined); return { pieces: this.shown().map((p) => ({ k: p.k, name: p.name, ...(p.of ? { of: p.of } : {}) })), visits: this.visits, guests: this.guests, ...(this.ag(this.keeper) ? { keeper: this.ag(this.keeper)!.info.name } : {}), ...(g.length ? { gone: g.map((p) => p.name) } : {}), ...(this.locks ? { locks: true as const } : {}), ...(this.s.dayAbs() < this.fair ? { fair: this.fair - this.s.dayAbs() } : {}) };
  }
}
