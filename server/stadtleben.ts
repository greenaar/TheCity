// [Town] Life in a town (server/stadtleben.ts, class Stadtleben, sim.stadtleben). Everything here begins with the town charter (entwicklung.ts).
//  • Quarters: the houses around the square fall into up to four quarters that get their name from who lives there; each keeps a street feast a year.
//  • Specialist shops: skilled people with savings open one in their house (apothecary, bookbinder, tailor …) and hang out a sign.
//  • Rented rooms: whoever lodges at the inn may rent a room in a house with space; the rent is paid every week.
//  • Market day every tenth day, evening strolls past lit windows.
//  • Hardship, gate "unrest" (reife.ts): rents go up, quarrels between landlords and lodgers, unrest in the streets; the council can cap the rents.
import type { Building, Job, QuarterKind, ShopKind, TownLifeView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import { Rng, clamp } from "./rng.ts";
import { special } from "./jugend.ts";
import { T } from "./text/stadtleben.ts";

export const STADT = { market: 10, rent: 2, top: 6, cap: 2, per: 45, skill: 0.5, coins: 60, radius: 24, count: 60, shopChance: 0.08 };
const TRADE: Record<ShopKind, Job[]> = { apothecary: ["healer"], bookbinder: ["scholar", "teacher"], tailor: ["weaver"], goldsmith: ["smith"], hatter: ["tanner", "weaver"], confectioner: ["baker"], clockmaker: ["carpenter", "smith"], chandler: ["farmer", "merchant"] };
interface Shop { kind: ShopKind; owner: string; home: string; since: number; till: number }
interface Room { lodger: string; home: string; rent: number; since: number }
interface Quarter { kind: QuarterKind; homes: string[] }
export interface StadtlebenSave { v: 1; quarters: Quarter[]; counted: number; shops: Shop[]; rooms: Room[]; unrest: number; cap: boolean; asked: number; feast: number; markets: number }

export class Stadtleben {
  quarters: Quarter[] = []; shops: Shop[] = []; rooms: Room[] = []; unrest = 0; cap = false; markets = 0;
  private counted = -999; private asked = -999; private feast = 0; private went = new Map<string, number>(); private registered = false; private r = new Rng(1);
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 269 + 29 + Math.floor(this.s.T)); }
  save(): StadtlebenSave { return { v: 1, quarters: this.quarters, counted: this.counted, shops: this.shops, rooms: this.rooms, unrest: this.unrest, cap: this.cap, asked: this.asked, feast: this.feast, markets: this.markets }; }
  load(d?: StadtlebenSave) { this.quarters = d?.quarters ?? []; this.counted = d?.counted ?? -999; this.shops = d?.shops ?? []; this.rooms = d?.rooms ?? []; this.unrest = d?.unrest ?? 0; this.cap = d?.cap ?? false; this.asked = d?.asked ?? -999; this.feast = d?.feast ?? 0; this.markets = d?.markets ?? 0; this.reseed(); }
  private ag(id?: string): Agent | undefined { const a = id ? this.s.agents.get(id) : undefined; return a?.alive ? a : undefined; }
  town() { return !!this.s.entw.stadt; }
  shopAt(id: string) { return this.shops.find((x) => x.home === id); }
  marketDay() { const s = this.s; return this.town() && s.dayAbs() % STADT.market === 3 && !s.krank.quarantine && s.season() !== "winter"; }

  daily() {
    this.register(); if (!this.town()) return; const s = this.s, d = s.dayAbs();
    if (d - this.counted >= STADT.count) this.count(d);
    this.trade(d); this.lodging(d); this.streetFeast(d);
    if (this.marketDay()) { this.markets++; const n = s.reife.people(); s.treasury += n * 0.15; const S = s.living().filter((a) => ["merchant", "farmer", "weaver", "baker", "potter", "tanner"].includes(a.info.job)); for (const a of S) a.coins += 1; if (d > 0) s.story("stadtmarkt", 30, "event", T.market(this.r.int(0, 2)), []); }
    this.trouble(d);
  }

  // ------------------------------------------------------------ quarters
  private count(d: number) {
    const s = this.s, first = !this.quarters.length; this.counted = d; const P = s.tiles.plaza, cx = P.reduce((n, p) => n + p.x, 0) / Math.max(1, P.length), cy = P.reduce((n, p) => n + p.y, 0) / Math.max(1, P.length), church = s.buildings.find((b) => b.kind === "church");
    const H = s.buildings.filter((b) => b.kind === "house" && Math.hypot(b.x - cx, b.y - cy) <= STADT.radius); if (H.length < 12) return;
    // four directions; each gets the name it deserves most
    const G: Building[][] = [[], [], [], []]; for (const b of H) { const w = Math.atan2(b.y - cy, b.x - cx); G[Math.floor(((w + Math.PI * 2.25) % (Math.PI * 2)) / (Math.PI / 2)) % 4]!.push(b); }
    const score = (L: Building[]): Record<QuarterKind, number> => {
      const R = L.flatMap((b) => s.wohnen.res(b)).filter((a) => s.age(a) >= 16), share = (J: Job[]) => R.filter((a) => J.includes(a.info.job)).length / Math.max(1, R.length), near = (p: { x: number; y: number } | undefined, k: number) => p ? clamp(1 - L.reduce((n, b) => n + Math.hypot(b.x - p.x, b.y - p.y), 0) / L.length / k) : 0;
      const wet = L.reduce((n, b) => n + Math.min(12, ...s.tiles.river.filter((_, i) => i % 5 === 0).map((p) => Math.hypot(p.x - b.x, p.y - b.y))), 0) / L.length;
      return { church: near(church, 16) * 0.9, crafts: share(["smith", "carpenter", "weaver", "tanner", "potter", "miller", "baker", "brewer"]) * 1.8, fields: share(["farmer", "shepherd", "woodcutter", "forester", "hunter"]) * 0.9, river: clamp(1 - wet / 12), learned: share(["scholar", "teacher", "healer"]) * 3, upper: L.reduce((n, b) => n + (b.look?.tier ?? 0), 0) / L.length / 3 * 0.9 };
    };
    const Q = G.filter((L) => L.length >= 2).map((L) => ({ L, s: score(L) })), used = new Set<QuarterKind>(), out: Quarter[] = [];
    while (out.length < Q.length) { let best: { q: (typeof Q)[number]; k: QuarterKind; v: number } | undefined; for (const q of Q) { if (out.some((o) => o.homes[0] === q.L[0]!.id)) continue; for (const [k, v] of Object.entries(q.s) as [QuarterKind, number][]) { const w = v + (this.quarters.some((o) => o.kind === k && o.homes.includes(q.L[0]!.id)) ? 0.15 : 0); if (!used.has(k) && (!best || w > best.v)) best = { q, k, v: w }; } } if (!best) break; used.add(best.k); out.push({ kind: best.k, homes: best.q.L.map((b) => b.id) }); }
    this.quarters = out; if (first && out.length) s.addChron("event", T.quarters(out.map((q) => T.quarter[q.kind])), [], 0);
  }
  quarterOf(a: Agent) { return this.quarters.find((q) => q.homes.includes(a.info.homeId)); }
  private streetFeast(d: number) {
    const s = this.s, r = this.r; if (!this.quarters.length || d < this.feast || !["spring", "summer"].includes(s.season()) || s.land.ration || s.krank.quarantine || !r.chance(0.03)) return; this.feast = d + 90;
    const q = r.pick(this.quarters), L = s.living().filter((a) => this.quarterOf(a) === q); for (const a of L) { s.life.addJoy(a, 0.05); const b = r.pick(L); if (b !== a) s.setRel(a, b, (a.rel[b.info.id] ?? 0) + 0.08); } this.unrest = Math.max(0, this.unrest - 0.1); s.addChron("festival", T.street(T.quarter[q.kind]), [], 0);
  }

  // ------------------------------------------------------------ shops
  private trade(d: number) {
    const s = this.s, r = this.r;
    for (const x of [...this.shops]) { const a = this.ag(x.owner); if (a && a.info.homeId === x.home && a.coins >= 2 && !s.entw.isVisitor(a)) continue; this.shops = this.shops.filter((y) => y !== x); const b = s.bById.get(x.home); if (b?.look?.sign === x.kind) { b.look.sign = undefined; s.outbox.push({ type: "building", building: b }); } s.story("laden_zu", 20, "misc", T.closed(T.shop[x.kind]), a ? [a.info.id] : []); }
    if (d % 7 === 2) { const rich = s.living().filter((a) => s.age(a) >= 18 && a.coins > 20); for (const x of this.shops) { const a = this.ag(x.owner)!, n = Math.min(rich.length, 5 + Math.round((a.life?.skill ?? 0.5) * 6)); let sum = 0; for (const c of r.shuffle([...rich]).slice(0, n)) { if (c === a) continue; c.coins -= 1; sum++; s.life.addJoy(c, 0.008); } a.coins += sum * 0.85; s.treasury += sum * 0.15; x.till = sum; } }
    if (this.shops.length >= Math.max(2, Math.floor(s.reife.people() / STADT.per)) || !r.chance(STADT.shopChance)) return;
    const free = (Object.keys(TRADE) as ShopKind[]).filter((k) => !this.shops.some((x) => x.kind === k)), C = free.flatMap((kind) => s.living().filter((a) => TRADE[kind].includes(a.info.job) && s.age(a) >= 22 && (a.life?.skill ?? 0) >= STADT.skill && a.coins >= STADT.coins && !s.entw.isVisitor(a) && !special(s, a) && !this.shops.some((x) => x.owner === a.info.id || x.home === a.info.homeId) && s.bById.get(a.info.homeId)?.kind === "house").map((a) => ({ kind, a }))); if (!C.length) return;
    const o = r.weighted(C, (c) => (c.a.life?.skill ?? 0.5) + c.a.info.temperament.sociability), b = s.bById.get(o.a.info.homeId)!; o.a.coins -= 40; s.life.addJoy(o.a, 0.1); this.shops.push({ kind: o.kind, owner: o.a.info.id, home: b.id, since: d, till: 0 });
    if (b.look) { b.look.sign = o.kind; s.outbox.push({ type: "building", building: b }); } s.remember(o.a, T.shopMem); s.addChron("event", T.opened(o.a.info.name, T.shop[o.kind], T.sells[o.kind]), [o.a.info.id], 0);
  }

  // ------------------------------------------------------------ rooms to let
  rent() { return this.cap ? STADT.cap : STADT.rent + (STADT.top - STADT.rent) * this.unrestLevel(); }
  private unrestLevel() { return this.s.reife.level("unrest") * clamp((this.s.wohnen.pressure() - 0.75) * 4); }
  private lodging(d: number) {
    const s = this.s; this.rooms = this.rooms.filter((q) => { const a = this.ag(q.lodger); return a?.info.homeId === q.home && !this.ag(a.spouse) && s.wohnen.res(s.bById.get(q.home)!).some((x) => x !== a && s.age(x) >= 18); });
    if (d % 7 === 5) for (const q of this.rooms) { const a = this.ag(q.lodger)!, L = s.wohnen.res(s.bById.get(q.home)!).filter((x) => x !== a && s.age(x) >= 18).sort((x, y) => s.age(y) - s.age(x))[0]!; q.rent = this.cap ? Math.min(q.rent, STADT.cap) : q.rent; const n = Math.min(a.coins, q.rent); a.coins -= n; L.coins += n; }
    if (!this.r.chance(0.25)) return;
    const a = s.living().filter((x) => s.age(x) >= 17 && !this.ag(x.spouse) && x.coins >= 8 && !s.entw.isVisitor(x) && !special(s, x) && !["priest", "monk", "innkeeper"].includes(x.info.job) && s.bById.get(x.info.homeId)?.kind === "tavern")[0]; if (!a) return;
    const b = s.buildings.filter((x) => x.kind === "house" && (x.stufe ?? 1) >= 2 && s.wohnen.res(x).some((y) => s.age(y) >= 25) && s.wohnen.res(x).length < s.wohnen.capacity(x) && !this.rooms.some((q) => q.home === x.id)).sort((p, q) => (q.stufe ?? 1) - (p.stufe ?? 1))[0]; if (!b) return;
    const L = s.wohnen.res(b).filter((x) => s.age(x) >= 25).sort((x, y) => s.age(y) - s.age(x))[0]!; s.moveHome(a, b.id); this.rooms.push({ lodger: a.info.id, home: b.id, rent: Math.round(this.rent()), since: d }); s.life.addJoy(a, 0.05); s.remember(a, T.roomMem(L.info.name)); s.story("zimmer", 15, "misc", T.room(a.info.name, L.info.name), [a.info.id, L.info.id]);
  }

  // ------------------------------------------------------------ rents and unrest
  private trouble(d: number) {
    const s = this.s, r = this.r, lv = s.reife.level("unrest"), glum = s.living().filter((a) => a.mood < -0.05).length / Math.max(1, s.living().length); this.unrest = clamp(this.unrest + (lv > 0 ? lv * (glum * 0.03 + (this.cap ? -0.01 : this.rooms.filter((q) => q.rent > 3).length * 0.002)) : 0) - 0.008);
    if (lv <= 0) return;
    if (!this.cap && this.rooms.length && r.chance(0.02 * lv)) { const q = r.pick(this.rooms), a = this.ag(q.lodger)!, L = s.wohnen.res(s.bById.get(q.home)!).filter((x) => x !== a && s.age(x) >= 18)[0]; if (L) { q.rent = Math.min(STADT.top, q.rent + 2); this.unrest = clamp(this.unrest + 0.08); s.drama.onDispute(a, L, 0.7, T.rentWhy); s.addChron("conflict", T.raised(L.info.name, a.info.name, q.rent), [L.info.id, a.info.id], 0); if (d - this.asked > 180 && !s.drama.hasMotion("stadt_miete")) { this.asked = d; s.drama.motion({ kind: "ext", ext: "stadt_miete", prio: 3 }); } } }
    if (this.unrest > 0.6 && r.chance(0.15)) this.riot();
  }
  private riot() {
    const s = this.s; this.unrest = 0.25; const g = Math.min(s.treasury * 0.05, 60); s.treasury -= g; for (const a of s.living()) if (s.age(a) >= 16) { if (a.info.temperament.anxiety > 0.5) s.setEmotion(a, "fear", 0.6); else if (a.mood < 0.1) s.setEmotion(a, "anger", 0.6); s.life.addJoy(a, -0.015); } const q = this.quarters.length ? T.quarter[this.r.pick(this.quarters).kind] : undefined; s.addChron("conflict", T.riot(q, Math.round(g)), [], 0);
    if (!this.cap && !s.drama.hasMotion("stadt_miete")) { this.asked = s.dayAbs(); s.drama.motion({ kind: "ext", ext: "stadt_miete", prio: 4 }); }
  }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true;
    this.s.drama.extMotions.stadt_miete = { text: () => T.motion(STADT.cap), lean: (a) => (a.beliefs.Teilen ?? 0) * 0.6 + (this.rooms.some((q) => q.lodger === a.info.id) ? 1 : 0) - (this.rooms.some((q) => q.home === a.info.homeId && q.lodger !== a.info.id) ? 0.9 : 0) + 0.15, apply: (_q, pass) => { if (!pass) return T.motionNo; this.cap = true; this.unrest *= 0.4; for (const q of this.rooms) q.rent = Math.min(q.rent, STADT.cap); return T.motionYes; } };
  }
  god(ev: "unrest" | "great_market") {
    const s = this.s; if (ev === "unrest") { this.riot(); return; }
    this.unrest = 0; s.treasury += s.living().length * 1.5; for (const a of s.living()) { s.life.addJoy(a, 0.04); if (s.age(a) >= 18) a.coins += 3; } s.festivalUntil = Math.max(s.festivalUntil, s.T + 10 * 60); s.addChron("festival", T.great, [], 0);
  }

  // ------------------------------------------------------------ days and evenings (sim.decide)
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r; if (!this.town() || s.age(a) < 6) return false; const h = s.hour(), d = s.dayAbs(), id = a.info.id;
    if (this.marketDay() && h >= 8 && h < 17 && this.went.get(id) !== d) { this.went.set(id, d); const m = s.weiler.near(a, "market") ?? s.buildings.find((b) => b.kind === "market"); if (m && r.chance(0.6)) { s.assign(a, { kind: "stadtmarkt", activity: r.chance(0.5) ? "trading" : "talking", duration: r.range(40, 90), intentWalk: T.marketWalk, intentDo: r.pick(T.marketDo), dest: r.pick(s.tiles.plaza.length ? s.tiles.plaza : s.neighbourTiles(m.door, 2)), onDone: (x) => { if (x.coins > 6 && s.age(x) >= 14) { x.coins -= 1; s.treasury += 1; } s.life.addJoy(x, 0.006); } }); return true; } }
    if (s.age(a) < 14 || h < 17.5 || h >= 22.5 || s.stormUntil > s.T || !r.chance(s.season() === "winter" ? 0.06 : 0.14)) return false;
    const L = this.shops.map((x) => s.bById.get(x.home)).filter((b): b is Building => !!b && b.id !== a.info.homeId);
    if (L.length && r.chance(0.5)) { const b = r.pick(L), k = this.shopAt(b.id)!.kind; s.assign(a, { kind: "bummel", activity: "talking", duration: r.range(20, 45), intentWalk: T.windowWalk, intentDo: T.window(T.shop[k]), dest: r.pick(s.neighbourTiles(b.door, 1)) ?? b.door }); return true; }
    const q = this.quarters.length ? r.pick(this.quarters) : undefined, b = q && s.bById.get(r.pick(q.homes)); if (!b) return false; s.assign(a, { kind: "bummel", activity: "walking", duration: r.range(25, 50), intentWalk: T.strollWalk, intentDo: T.stroll(T.quarter[q!.kind]), dest: b.door, wander: { tiles: s.neighbourTiles(b.door, 5), next: 0 } }); return true;
  }
  notes(a: Agent): string[] { if (!this.town()) return []; const q = this.quarterOf(a), x = this.shops.find((y) => y.owner === a.info.id), o = this.rooms.find((y) => y.lodger === a.info.id); return [...(q ? [T.noteQuarter(T.quarter[q.kind])] : []), ...(x ? [T.noteShop(T.shop[x.kind], x.till)] : []), ...(o ? [T.noteRoom(o.rent)] : [])]; }
  view(): TownLifeView | undefined { if (!this.town()) return undefined; const d = this.s.dayAbs() % STADT.market; return { quarters: this.quarters.map((q) => ({ kind: q.kind, houses: q.homes.length })), shops: this.shops.map((x) => ({ kind: x.kind, name: this.ag(x.owner)?.info.name ?? "", home: x.home })), rooms: this.rooms.length, rent: this.rooms.length ? Math.round(this.rooms.reduce((n, q) => n + q.rent, 0) / this.rooms.length * 10) / 10 : 0, cap: this.cap, unrest: Math.round(this.unrest * 100) / 100, market: (3 - d + STADT.market) % STADT.market }; }
}
