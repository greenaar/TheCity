// [Furniture] Beds, dressers and chairs that hold, mostly (server/tischler.ts, class Tischler, sim.tischler).
//  • Project `tischlerei` (40 people): somebody learns the joiner's trade. Families order one piece at a time and pay when it is carried in. Whoever is short of
//    money, or too proud, builds it alone; then it is often crooked, and stays for that very reason.
//  • The pieces stand in the house when its roof is lifted (client/three/innen.ts).
//  • Hardship, gate "chair" (reife.ts): a chair gives way under a guest. The council may ask that every chair is sat on by two people first. God mode:
//    `broken_chair` and `new_furniture`.
import type { Building, FurnitureView, Piece } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { alive, choose } from "./amt.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/tischler.ts";

export const TISCHLER = { price: { bed: 28, dresser: 32, rocker: 22, bench: 14, cradle: 18, shelf: 15 } as Record<Piece, number>, work: 260, most: 5, waits: 4, order: 0.4, own: 0.12, bad: 0.016, pause: 45, safe: 0.15 };
const ALL = Object.keys(TISCHLER.price) as Piece[];
interface Order { house: string; piece: Piece; need: number; got: number }
export interface TischlerSave { v: 1; who?: string; at: Record<string, string[]>; orders: Order[]; made: number; own: number; broke: number; test?: boolean; last: number }

export class Tischler {
  who?: string; /** house → its pieces; "~" behind the name = home-made and crooked */ at: Record<string, string[]> = {}; orders: Order[] = []; made = 0; own = 0; broke = 0; test = false; private last = -999; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 709 + 227 + Math.floor(this.s.T)); }
  save(): TischlerSave { return { v: 1, who: this.who, at: this.at, orders: this.orders, made: this.made, own: this.own, broke: this.broke, test: this.test, last: this.last }; }
  load(d?: TischlerSave) { this.who = d?.who; this.at = d?.at ?? {}; this.orders = d?.orders ?? []; this.made = d?.made ?? 0; this.own = d?.own ?? 0; this.broke = d?.broke ?? 0; this.test = d?.test ?? false; this.last = d?.last ?? -999; this.reseed(); }
  house() { return this.s.buildings.find((b) => b.kind === "tischlerei" && b.construction === undefined); }
  mods(): Partial<Record<Lever, number>>[] { return this.house() && this.made ? [{ laune: 0.002 }] : []; }
  /** innen.ts, for the opened house */
  in(house: string): string[] { return this.at[house] ?? []; }
  line(house: string): string[] { const L = this.in(house); return L.length ? [T.inHouse(L.map((k) => (k.endsWith("~") ? T.crooked(T.piece[k.slice(0, -1) as Piece]) : T.piece[k as Piece])))] : []; }
  private wish(b: Building): Piece | undefined { const have = new Set([...this.in(b.id).map((k) => k.replace("~", "")), ...this.orders.filter((o) => o.house === b.id).map((o) => o.piece)]); if (have.size >= TISCHLER.most) return undefined; const baby = this.s.houses.household(b).some((a) => this.s.age(a) < 3), L = ALL.filter((k) => !have.has(k) && (k !== "cradle" || baby)); return baby && L.includes("cradle") ? "cradle" : L.length ? this.r.pick(L) : undefined; }
  private adults(b: Building) { return this.s.houses.household(b).filter((a) => this.s.age(a) >= 18); }
  private put(b: Building, k: string) { (this.at[b.id] ??= []).push(k); for (const a of this.s.houses.household(b)) this.s.life.addJoy(a, 0.03); }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(); if (!this.house()) return; let a = alive(s, this.who); if (a && s.age(a) > 72) a = undefined; if (!a) { a = choose(s, r, (x) => x.info.temperament.stubbornness * 0.3 + (x.life?.skill ?? 0.3) * 0.4, ["carpenter", "woodcutter", "forester"], [18, 62]); if (!a) return; const was = this.who; this.who = a.info.id; s.life.addJoy(a, 0.1); s.addChron("event", (was ? T.heir : T.first)(a.info.name), [a.info.id], 0); }
    for (const id of Object.keys(this.at)) if (s.bById.get(id)?.kind !== "house") delete this.at[id]; this.orders = this.orders.filter((o) => { const b = s.bById.get(o.house); return b?.kind === "house" && this.adults(b).length; });
    for (const o of [...this.orders]) if (o.got >= o.need) this.deliver(o, a);
    const H = s.houses.houses().filter((b) => b.abandoned === undefined && this.adults(b).length); if (!H.length) return; const b = r.weighted(H, (x) => 1 / (1 + this.in(x.id).length)), k = this.wish(b), A = this.adults(b), purse = A.reduce((n, x) => n + Math.max(0, x.coins), 0);
    if (k && purse > TISCHLER.price[k] * 1.6 && this.orders.length < TISCHLER.waits && r.chance(TISCHLER.order)) this.orders.push({ house: b.id, piece: k, need: TISCHLER.work * (0.6 + TISCHLER.price[k] / 40), got: 0 });
    else if (k && !A.some((x) => x.info.id === this.who) && r.chance(TISCHLER.own * (purse > 60 ? 0.6 : 1.4))) this.alone(b, k, r.pick(A));
    const lv = s.reife.level("chair") * (this.test ? TISCHLER.safe : 1); if (lv > 0 && d - this.last > TISCHLER.pause && r.chance(TISCHLER.bad * lv)) this.crash();
  }
  private deliver(o: Order, a: Agent) {
    const s = this.s, b = s.bById.get(o.house)!, A = this.adults(b), sum = A.reduce((n, x) => n + Math.max(0, x.coins), 0), pay = Math.min(TISCHLER.price[o.piece], sum); this.orders.splice(this.orders.indexOf(o), 1); if (sum > 0) for (const x of A) x.coins -= pay * Math.max(0, x.coins) / sum; a.coins += pay; this.made++; this.put(b, o.piece); s.drama.addRep(a, 0.01);
    s.story("moebel", 12, "misc", s.chronist.say(`furn_${o.piece}`, T.made[o.piece].map((f) => f(b.name, a.info.name))), [a.info.id], 0);
  }
  /** by their own hands */
  private alone(b: Building, k: Piece, a: Agent) { const s = this.s, good = this.r.chance(0.15 + s.handwerk.handy(a) * 0.7); this.own++; this.put(b, good ? k : `${k}~`); s.story("moebel_selbst", 14, "misc", s.chronist.say(good ? "furn_own" : "furn_crooked", (good ? T.own : T.skew).map((f) => f(a.info.name, T.piece[k]))), [a.info.id], 0); }
  // ------------------------------------------------------------ hardship
  private crash() {
    const s = this.s, r = this.r, H = s.houses.houses().filter((b) => this.adults(b).length && b.abandoned === undefined), F = H.filter((b) => this.in(b.id).some((k) => /^(rocker|bench)/.test(k))), b = F.length ? r.pick(F) : H.length ? r.pick(H) : undefined; if (!b) return; const h = r.pick(this.adults(b)), G = s.living().filter((x) => x.info.homeId !== b.id && s.age(x) >= 25 && !s.entw.isVisitor(x)); if (!G.length) return;
    const g = r.weighted(G, (x) => 0.2 + s.drama.repOf(x) + (["priest", "scholar", "merchant"].includes(x.info.job) ? 1 : 0)); this.last = s.dayAbs(); this.broke++; const L = this.at[b.id], i = L?.findIndex((k) => /^(rocker|bench)/.test(k)) ?? -1; if (i >= 0) L!.splice(i, 1); s.setEmotion(h, "shame", 0.8); s.setEmotion(g, "anger", 0.4); s.life.addJoy(h, -0.05); s.setRel(g, h, (g.rel[h.info.id] ?? 0) - 0.08);
    s.addChron("event", s.chronist.say("chair_broke", T.crash.map((f) => f(g.info.name, h.info.name))), [g.info.id, h.info.id], 0); if (!this.test && !s.drama.hasMotion("tischler_probe")) s.drama.motion({ kind: "ext", ext: "tischler_probe", prio: 3 });
  }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true;
    this.s.drama.extMotions.tischler_probe = { text: () => T.motion, lean: (a) => a.info.temperament.anxiety * 0.4 + a.info.conscience * 0.3 - (a.info.id === this.who ? 0.5 : 0) - 0.1, apply: (_q, pass) => { if (!pass) return T.motionNo; this.test = true; return T.motionYes; } };
  }
  /** at the bench, as long as somebody waits */
  workTask(a: Agent) { const o = this.orders[0], b = this.house(), s = this.s; if (!o || !b || a.info.id !== this.who || o.got >= o.need || s.krank.of(a) || !this.r.chance(0.75)) return undefined; const dur = this.r.range(80, 150); return s.taskHelpers(a).inside(b, "working", dur, T.walk, this.r.pick(T.work), { kind: "tischlern", onDone: () => { o.got += dur * (0.8 + clamp(a.life?.skill ?? 0.3) * 0.5); } }); }
  god(ev: "broken_chair" | "new_furniture") { const s = this.s; if (ev === "broken_chair") { if (this.house()) this.crash(); else s.addChron("event", T.stool, [], 0); return; } for (const a of s.living()) s.life.addJoy(a, 0.02); if (this.house()) for (const b of s.houses.houses().filter((x) => x.abandoned === undefined && this.adults(x).length)) { const k = this.wish(b); if (k) this.put(b, k); } s.addChron("festival", this.house() ? T.gift : T.cushions, [], 0); }
  notes(a: Agent): string[] { return a.info.id === this.who ? [T.note(this.orders.length)] : []; }
  view(): FurnitureView | undefined { if (!this.house()) return undefined; const a = alive(this.s, this.who), n = Object.values(this.at).flat(); return { ...(a ? { who: a.info.name } : {}), made: this.made, own: this.own, n: n.length, wait: this.orders.length, ...(this.test ? { test: true as const } : {}), ...(this.broke ? { broke: this.broke } : {}) }; }
}
