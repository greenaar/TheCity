// [Bushes] What grows by itself (server/straucher.ts, class Straeucher, sim.strauch).
//  • New bushes come up in spring, near others or at the edge of the forest; in winter old ones die. They flower in spring and bear until late summer
//    (shared/bushes.ts): berries are food, healing bushes fill the jars of the healer, leafy bushes are hay for the winter, willow and broom are material.
//    Each landscape has its own mix. A bush that has been picked bears again next year.
//  • Children pick for fun, grown-ups in their free time, the healer on purpose.
//  • Laws: `beerenkunde` (which berry is which: more in the basket), `rueckschnitt` (cut back in winter: a bush bears twice).
//  • Hardship, gate "caterpillars" (reife.ts): in some years webs hang over the bushes, and there is little left to pick. The council may put up nest boxes for the tits.
//    God mode: `caterpillar_year` and `berry_year`.
import type { BushesView, Prop } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import { BUSH, bushKind, bushTile, kindOf, within, type BushKind } from "../shared/bushes.ts";
import { landOfTile } from "../shared/landscape.ts";
import { Rng } from "./rng.ts";
import { T } from "./text/straucher.ts";

export const STRAUCH = { /** tiles from the door */ reach: 34, atOnce: 8, chance: 0.05, child: 0.14, healer: 0.3, /** what one bush gives */ give: { berry: 3.2, herb: 0.5, leaf: 4, rod: 2.6 } as Record<BushKind, number>,
  /** one bush for so many tiles of open land at the most; new ones per week in spring, old ones that die per week in winter */ room: 15, born: 14, die: 9, again: 32, /** feed for one more cow or two sheep over the winter */ cow: 26, feed: 130, worms: 0.16, eaten: 0.3, pause: 300, boxes: 0.2, cost: 30 };
type Sum = Record<BushKind, number>;
const none = (): Sum => ({ berry: 0, herb: 0, leaf: 0, rod: 0 });
export interface StrauchSave { v: 1; picked: [number, number][]; year: number; got: Sum; all: Sum; feed: number; worms?: number; boxes?: boolean; last: number; rich?: number; first?: boolean }

export class Straeucher {
  /** tile → day it was picked */ private picked = new Map<number, number>(); private year = -1; got = none(); all = none(); /** leaves dried for the winter */ feed = 0; /** the year of the caterpillars */ private worms?: number; boxes = false; private last = -999; private rich = -1; private first = false;
  private r = new Rng(1); private registered = false; private cache?: { day: number; L: { p: Prop; k: BushKind; i: number }[] };
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 1187 + 71 + Math.floor(this.s.T)); }
  save(): StrauchSave { return { v: 1, picked: [...this.picked], year: this.year, got: this.got, all: this.all, feed: Math.round(this.feed * 10) / 10, worms: this.worms, boxes: this.boxes, last: this.last, rich: this.rich, first: this.first }; }
  load(d?: StrauchSave) { this.picked = new Map(d?.picked ?? []); this.year = d?.year ?? -1; this.got = d?.got ?? none(); this.all = d?.all ?? none(); this.feed = d?.feed ?? 0; this.worms = d?.worms; this.boxes = d?.boxes ?? false; this.last = d?.last ?? -999; this.rich = d?.rich ?? -1; this.first = d?.first ?? false; this.cache = undefined; this.reseed(); }
  moveTiles(move: (i: number) => number) { this.picked = new Map([...this.picked].map(([i, d]) => [move(i), d])); this.cache = undefined; }
  private doy() { return this.s.dayAbs() % 360; }
  private eaten() { return this.worms === Math.floor(this.s.dayAbs() / 360); }

  daily() {
    this.register(); const s = this.s, d = s.dayAbs(), y = Math.floor(d / 360), doy = d % 360; this.cache = undefined;
    if (this.year !== y) { this.year = y; this.got = none(); this.picked.clear(); }
    if (d % 7 === 0) { if (doy >= 4 && doy < 88) this.sprout(); else if (doy >= 285) this.wither(); }
    if (doy === 300 && this.feed >= STRAUCH.cow) s.story("laubheu", 300, "misc", s.chronist.say("strauch_heu", T.hay.map((f) => f(Math.round(this.feed)))), [], 0);
    if (doy >= 280 || doy < 20) this.feed = Math.max(0, this.feed - 1.2);
    if (doy === 40) { const lv = s.reife.level("caterpillars") * (this.boxes ? STRAUCH.boxes : 1); if (lv > 0 && d - this.last > STRAUCH.pause && this.r.chance(STRAUCH.worms * lv)) this.web(); }
  }
  /** open ground where a bush may stand */
  private free(x: number, y: number, taken: Set<number>) {
    const s = this.s, m = s.map, W = m.width, i = y * W + x; if (x < 2 || y < 2 || x >= W - 2 || y >= m.height - 2 || taken.has(i) || s.blocked[i] || !s.land.isKnown(i) || s.freizeit.onPlay(x, y)) return false; const t = m.terrain[i]; if (t !== "grass" && t !== "meadow" && t !== "sand") return false;
    for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) { const j = i + v * W + u; if (s.blocked[j] || m.terrain[j] === "plaza" || m.terrain[j] === "road" && !u !== !v) return false; } return true;
  }
  private sprout() {
    const s = this.s, r = this.r, m = s.map, W = m.width, B = m.props.filter((p) => p.kind === "bush"), taken = new Set(m.props.map((p) => bushTile(m, p))); for (const [x, y, w, h] of m.keep ?? []) for (let v = y; v < y + h; v++) for (let u = x; u < x + w; u++) taken.add(v * W + u);
    for (const [, x, y, w, h] of [...(m.fences?.gardens ?? []), ...(m.fences?.pastures ?? [])]) for (let v = y; v < y + h; v++) for (let u = x; u < x + w; u++) taken.add(v * W + u); let open = 0; m.terrain.forEach((t, i) => { if ((t === "grass" || t === "meadow") && s.land.isKnown(i)) open++; });
    let n = 0; for (let k = 0; k < 160 && n < STRAUCH.born && B.length + n < open / STRAUCH.room; k++) {
      const by = B.length && r.chance(0.6) ? r.pick(B) : s.tiles.forest.length ? r.pick(s.tiles.forest) : undefined; if (!by) break; const x = Math.floor(by.x) + r.int(-4, 4), y = Math.floor(by.y) + r.int(-4, 4); if (!this.free(x, y, taken)) continue;
      taken.add(y * W + x); m.props.push({ kind: "bush", x: Math.round((x + r.range(0.25, 0.75)) * 1000) / 1000, y: Math.round((y + r.range(0.25, 0.75)) * 1000) / 1000, v: Math.round(r.next() * 1000) / 1000 }); n++;
    }
    if (n) { m.props.sort((a, b) => a.y - b.y); s.outbox.push(s.initMsg()); }
  }
  /** old bushes die, but never so many that a landscape is bare in spring */
  private wither() { const s = this.s, m = s.map, B = m.props.filter((p) => p.kind === "bush"); if (B.length < 60) return; const gone = new Set(this.r.shuffle(B).slice(0, Math.min(STRAUCH.die, Math.floor(B.length / 40)))); m.props = m.props.filter((p) => !gone.has(p)); s.outbox.push(s.initMsg()); }
  /** everything that can be picked today */
  ripe() {
    const s = this.s, d = s.dayAbs(), doy = this.doy(), m = s.map; if (this.cache?.day === d) return this.cache.L; const again = s.entw.law("rueckschnitt"), eaten = this.eaten(), L: { p: Prop; k: BushKind; i: number }[] = [];
    for (const p of m.props) { if (p.kind !== "bush") continue; const i = bushTile(m, p), k = bushKind(p, landOfTile(m, i)), was = this.picked.get(i); if (!within(BUSH[k].ripe, doy) || !s.land.isKnown(i) || !s.walkable(i) || was !== undefined && !(again && d - was > STRAUCH.again) || eaten && (p.v * 977) % 1 > STRAUCH.eaten) continue; L.push({ p, k, i }); }
    this.cache = { day: d, L }; return L;
  }
  /** sim.decide, free time: takes a basket along */
  /** [Plains] a fire has gone over these tiles */
  bare(L: number[]) { const d = this.s.dayAbs(); for (const i of L) this.picked.set(i, d); this.cache = undefined; }
  /** [Plans] is there anything of this kind to pick? */
  ready(k: BushKind) { return this.ripe().some((q) => q.k === k); }
  /** `kind`: somebody has planned to look for this */
  freeTime(a: Agent, kind?: BushKind): boolean {
    const s = this.s, r = this.r, age = s.age(a), h = s.hour(), healer = a.info.job === "healer"; if (age < 5 || age > 78 || h < 7 || h > 19 || s.stormUntil > s.T || s.krank.of(a) || s.entw.isVisitor(a) || !kind && !r.chance(healer ? STRAUCH.healer : age < 14 ? STRAUCH.child : STRAUCH.chance)) return false;
    if (s.living().filter((x) => x.task?.kind === "strauch").length >= STRAUCH.atOnce) return false; const home = s.bById.get(a.info.homeId)?.door ?? { x: Math.floor(a.x), y: Math.floor(a.y) }, reach = age < 14 ? STRAUCH.reach * 0.5 : STRAUCH.reach;
    const L = this.ripe().filter((q) => !this.taken(q.i) && Math.abs(q.p.x - home.x) < reach && Math.abs(q.p.y - home.y) < reach && (kind ? q.k === kind : !healer || q.k === "herb")); if (!L.length) return false;
    // whoever lacks something looks for that; otherwise the nearest of a few
    const want = s.land.ration > 0 ? "berry" : undefined, Q = L.filter((q) => q.k === want), q = Array.from({ length: 4 }, () => r.pick(Q.length ? Q : L)).sort((p, o) => Math.hypot(p.p.x - a.x, p.p.y - a.y) - Math.hypot(o.p.x - a.x, o.p.y - a.y))[0]!, at = { x: q.i % s.map.width, y: Math.floor(q.i / s.map.width) };
    const near = L.filter((o) => o.k === q.k && Math.hypot(o.p.x - q.p.x, o.p.y - q.p.y) < 7).slice(0, 5); this.going.set(a.info.id, near.map((o) => o.i));
    const { outside } = s.taskHelpers(a); s.assign(a, outside([at, ...near.map((o) => ({ x: o.i % s.map.width, y: Math.floor(o.i / s.map.width) }))], "exploring", r.range(35, 75), T.walk[q.k], r.pick(age < 14 ? T.child : T.pick[q.k]), { kind: "strauch", onDone: (x) => this.home(x, q.k, near.map((o) => o.i)) })); return true;
  }
  private going = new Map<string, number[]>();
  private taken(i: number) { for (const [id, L] of this.going) { if (this.s.agents.get(id)?.task?.kind !== "strauch") this.going.delete(id); else if (L.includes(i)) return true; } return false; }
  private home(a: Agent, k: BushKind, L: number[]) {
    const s = this.s, d = s.dayAbs(); this.going.delete(a.info.id); let n = 0; for (const i of L) { if (this.picked.get(i) === d) continue; this.picked.set(i, d); n += STRAUCH.give[k]; } this.cache = undefined; if (!n) return;
    n *= (s.entw.law("beerenkunde") ? 1.3 : 1) * (this.rich >= d ? 1.6 : 1) * (s.age(a) < 14 ? 0.6 : 1) * s.tiefwald.carries(a); this.got[k] += n; this.all[k] += n;
    if (k === "berry") { s.economy.add("gemuese", n); a.needs.hunger = Math.max(0, a.needs.hunger - 0.25); } else if (k === "rod") s.economy.add("holz", n); else if (k === "leaf") this.feed = Math.min(STRAUCH.feed, this.feed + n); else s.heiler.herbs = Math.min(s.heiler.herbs + n, Math.max(12, s.heiler.herbs));
    s.life.addJoy(a, 0.02); a.needs.curiosity = Math.max(0, a.needs.curiosity - 0.25);
    if (!this.first) { this.first = true; s.addChron("discovery", T.first(a.info.name), [a.info.id], 0); } else if (this.r.chance(0.05)) s.story("strauch", 25, "misc", s.chronist.say(`strauch_${k}`, T.news[k].map((f) => f(a.info.name))), [a.info.id], 0);
  }
  /** herde.ts: dried leaves carry more animals through the winter */
  room() { const n = Math.floor(this.feed / STRAUCH.cow); return { cows: Math.min(2, n >> 1), sheep: Math.min(5, n) }; }

  private web(): boolean { const s = this.s, y = Math.floor(s.dayAbs() / 360); if (this.worms === y || this.doy() > 180) return false; this.worms = y; this.last = s.dayAbs(); this.cache = undefined; s.addChron("event", s.chronist.say("strauch_raupen", T.worms), [], 0); if (!this.boxes && !s.drama.hasMotion("strauch_kasten")) s.drama.motion({ kind: "ext", ext: "strauch_kasten", prio: 4 }); return true; }
  private register() { if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s; s.drama.extMotions.strauch_kasten = { text: () => T.motion(STRAUCH.cost), lean: (a) => a.info.conscience * 0.35 + a.info.temperament.curiosity * 0.25 + (s.treasury > 120 ? 0.1 : -0.35), apply: (_q, pass) => { if (!pass || s.treasury < STRAUCH.cost) return T.motionNo; s.treasury -= STRAUCH.cost; this.boxes = true; return T.motionYes; } }; }
  god(ev: "caterpillar_year" | "berry_year") {
    const s = this.s; if (ev === "caterpillar_year") { if (!this.web()) s.addChron("event", T.moths, [], 0); return; }
    this.rich = s.dayAbs() + 60; this.worms = undefined; this.picked.clear(); this.cache = undefined; s.economy.add("gemuese", 20); for (const a of s.living()) s.life.addJoy(a, 0.02); s.addChron("festival", T.rich, [], 0);
  }
  /** gesetze.ts: something has been picked, so somebody can think about it */
  known() { return this.first; }
  private seen?: { key: string; v?: BushesView };
  /** asked several times a second, counted again only when something has changed */
  view(): BushesView | undefined { const s = this.s, key = `${s.dayAbs()},${s.map.props.length},${s.map.width},${this.picked.size},${Math.round(this.feed)},${this.eaten()},${this.boxes},${Math.round((this.got.berry + this.got.herb + this.got.leaf + this.got.rod) * 10)}`; if (this.seen?.key !== key) this.seen = { key, v: this.count() }; return this.seen.v; }
  private count(): BushesView | undefined {
    const s = this.s, m = s.map; let n = 0; const K = none(); for (const p of m.props) if (p.kind === "bush" && s.land.isKnown(bushTile(m, p))) { n++; K[kindOf(m, p)]++; } if (!n) return undefined; const again = s.entw.law("rueckschnitt"), d = s.dayAbs(), R = (o: Sum) => ({ berry: Math.round(o.berry), herb: Math.round(o.herb * 10) / 10, leaf: Math.round(o.leaf), rod: Math.round(o.rod) });
    return { n, kinds: K, ripe: this.ripe().length, got: R(this.got), feed: Math.round(this.feed), picked: [...this.picked].filter(([, q]) => !(again && d - q > STRAUCH.again)).map(([i]) => i), ...(this.eaten() ? { worms: true as const } : {}), ...(this.boxes ? { boxes: true as const } : {}) };
  }
}
