// [Far trade] The caravanserai and its camels (server/rast.ts, class Rast, sim.rast). Every village may build it, wherever it lies.
//  • Project `karawanserei` (90 people): a walled yard with arches at the edge of the village. Every three to four weeks a caravan with camels rests there for some days and
//    sells what nobody here has ever seen: dates, salt, silk, spices, carpets, coloured beads. In the evening there are stories by the fire.
//  • Far trade: the village sends glass, cloth or pottery along and is paid for it when the next caravan arrives, better than at any market nearby.
//  • Hardship, gate "camels" (reife.ts): a camel unties itself in the night and the whole string eats the gardens. The council may have a gate put into the yard.
//    God mode: `camels_loose` and `great_caravan`. Law `hoecker`: the hump is fat, not water; whoever knows that lets thin camels rest, and they come back sooner.
import type { CaravanView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import type { Good } from "./economy.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/rast.ts";

export const RAST = { every: [18, 28] as const, first: [2, 6] as const, stay: [3, 5] as const, camels: [4, 7] as const, sell: 0.2, buy: 0.14, stock: 26, send: { most: 12, keep: 6, pay: { glas: 5, tuch: 4, keramik: 3 } as Partial<Record<Good, number>> }, tales: 0.16, crowd: 14, loose: { chance: 0.12, pause: 60, eat: 0.12, price: 40, safe: 0.1 } };
interface Guests { until: number; camels: number; who: number; load: number; left: number; great?: boolean; told: number }
export interface RastSave { v: 1; here?: Guests; next: number; came: number; sold: number; sent?: { good: Good; n: number }; earned: number; loose: number; last: number; night: number; gate?: boolean }

export class Rast {
  /** the caravan in the yard */ here?: Guests; private next = -1; came = 0; sold = 0; sent?: RastSave["sent"]; earned = 0; loose = 0; private last = -999; /** the camels stand in the gardens until this day */ private night = -1; gate = false;
  private r = new Rng(1); private registered = false; private heard = new Set<string>(); private bought = new Set<string>();
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 541 + 83 + Math.floor(this.s.T)); }
  save(): RastSave { return { v: 1, here: this.here, next: this.next, came: this.came, sold: this.sold, sent: this.sent, earned: this.earned, loose: this.loose, last: this.last, night: this.night, gate: this.gate }; }
  load(d?: RastSave) { this.here = d?.here; this.next = d?.next ?? -1; this.came = d?.came ?? 0; this.sold = d?.sold ?? 0; this.sent = d?.sent; this.earned = d?.earned ?? 0; this.loose = d?.loose ?? 0; this.last = d?.last ?? -999; this.night = d?.night ?? -1; this.gate = d?.gate ?? false; this.heard.clear(); this.bought.clear(); this.reseed(); }
  mods(): Partial<Record<Lever, number>>[] { return this.house() ? [{ handel: this.here ? 1.06 : 1.02 }] : []; }
  house() { return this.s.buildings.find((b) => b.kind === "karawanserei" && !b.construction); }
  /** no caravan while it is dangerous or the desert is in the air */
  private open() { const s = this.s; return !s.krank.quarantine && !s.wueste.blowing(); }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(), L = RAST.loose; if (!this.house()) { this.here = undefined; return; }
    if (this.next < 0) this.next = d + r.int(...RAST.first); if (this.here && d >= this.here.until) this.leave(); if (!this.here && d >= this.next && this.open()) this.arrive(false);
    const lv = s.reife.level("camels") * (this.gate ? L.safe : 1); if (this.here && lv > 0 && d - this.last > L.pause && r.chance(L.chance * lv)) this.untie();
  }
  private arrive(great: boolean): boolean {
    const s = this.s, r = this.r, d = s.dayAbs(); if (!this.house()) return false; const who = r.int(0, T.leaders.length - 1), n = great ? 9 : r.int(...RAST.camels); this.here = { until: d + r.int(...RAST.stay), camels: n, who, load: r.int(0, T.loads.length - 1), left: RAST.stock * (great ? 2 : 1), ...(great ? { great: true } : {}), told: r.int(0, T.tales.length - 1) }; this.came++; this.heard.clear(); this.bought.clear();
    s.addChron("event", great ? T.great(T.leaders[who]!, n) : this.came === 1 ? T.first(T.leaders[who]!, n) : s.chronist.say("karawane_da", T.come.map((f) => f(T.leaders[who]!, n, T.loads[this.here!.load]!))), [], 4); for (const a of s.living()) if (s.age(a) < 14) s.life.addJoy(a, 0.03);
    s.verbund.unload(great); const S = this.sent; if (S) { const c = Math.round(S.n * (RAST.send.pay[S.good] ?? 3)); this.sent = undefined; this.earned += c; s.treasury += c; s.addChron("event", s.chronist.say("fernhandel", T.paid.map((f) => f(T.goods[S.good as "glas"], c))), [], 1); } return true;
  }
  private leave() {
    const s = this.s, r = this.r, H = this.here!; this.here = undefined; this.night = -1; this.next = s.dayAbs() + Math.round(r.int(...RAST.every) * (s.entw.law("hoecker") ? 0.85 : 1)); const G = (Object.keys(RAST.send.pay) as Good[]).filter((g) => (s.economy.g[g] ?? 0) >= RAST.send.keep * 2);
    if (G.length) { const good = G.sort((a, b) => s.economy.g[b] - s.economy.g[a])[0]!, n = Math.min(RAST.send.most, Math.floor(s.economy.g[good] - RAST.send.keep)); s.economy.take(good, n); this.sent = { good, n }; s.addChron("event", s.chronist.say("karawane_mit", T.along.map((f) => f(T.leaders[H.who]!, T.goods[good as "glas"], n))), [], 0); } else s.addChron("event", s.chronist.say("karawane_weg", T.gone.map((f) => f(T.leaders[H.who]!))), [], 0);
  }
  private untie(): boolean {
    const s = this.s, L = RAST.loose; if (!this.here) return false; this.last = this.night = s.dayAbs(); this.loose++; const n = Math.floor((s.economy.g.gemuese ?? 0) * L.eat); if (n) s.economy.take("gemuese", n); s.treasury += Math.min(12, Math.round(n * 0.1)); for (const a of s.living()) if (a.info.job === "farmer") s.setEmotion(a, "anger", 0.6);
    s.addChron("conflict", s.chronist.say("kamele_los", T.loose.map((f) => f(T.leaders[this.here!.who]!, n))), [], 4); if (!this.gate && !s.drama.hasMotion("rast_tor")) s.drama.motion({ kind: "ext", ext: "rast_tor", prio: 3 }); return true;
  }
  private register() { if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s, c = RAST.loose.price; s.drama.extMotions.rast_tor = { text: () => T.motion(c), lean: (a) => a.info.conscience * 0.4 + (a.info.job === "farmer" ? 0.4 : 0) - (a.info.job === "merchant" ? 0.1 : 0) + (s.treasury > c * 2.5 ? 0.05 : -0.35), apply: (_q, pass) => { if (!pass || s.treasury < c) return T.motionNo; s.treasury -= c; this.gate = true; return T.motionYes; } }; }

  /** sim.decide, before work: buys something by day, listens in the evening */
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, H = this.here; if (!H) return false; const h = s.hour(), age = s.age(a), b = this.house(); if (!b || h < 8 || h > 21.5 || s.stormUntil > s.T || age < 5 || s.krank.of(a) || s.krank.quarantine || s.entw.isVisitor(a) || a.inside?.startsWith("@") || a.workId && s.workHours(a).inWork) return false;
    const evening = h >= 17.5, id = a.info.id, busy = s.living().filter((x) => x.task?.kind === "karawane").length; if (busy >= RAST.crowd || (evening ? this.heard : this.bought).has(id) || !r.chance(evening ? RAST.tales : RAST.buy)) return false; const L = s.neighbourTiles(b.door, 2); if (!L.length) return false; const { outside } = s.taskHelpers(a); (evening ? this.heard : this.bought).add(id);
    if (evening) s.assign(a, outside(L, "idle", r.range(50, 100), T.taleWalk, r.pick(T.taleDo), { kind: "karawane", onDone: (x) => this.tale(x) })); else s.assign(a, outside(L, "trading", r.range(20, 45), T.buyWalk, r.pick(T.buyDo), { kind: "karawane", onDone: (x) => this.buy(x) })); return true;
  }
  private buy(a: Agent) { const s = this.s, H = this.here, c = 3; if (!H || H.left <= 0) return; s.life.addJoy(a, 0.02); a.needs.curiosity = clamp(a.needs.curiosity - 0.3); if (s.age(a) < 14 || a.coins < c * 3) return; a.coins -= c; s.treasury += c * RAST.sell; H.left--; this.sold++; s.life.addJoy(a, 0.03); if (this.r.chance(0.06)) s.story("karawane_kauf", 25, "misc", s.chronist.say("karawane_kauf", T.bought.map((f) => f(a.info.name, T.loads[H.load]!))), [a.info.id], 0); }
  private tale(a: Agent) { const s = this.s, H = this.here; s.life.addJoy(a, 0.04); a.needs.social = clamp(a.needs.social - 0.4); a.needs.curiosity = clamp(a.needs.curiosity - 0.5); if (H) s.remember(a, T.memTale(T.leaders[H.who]!, T.tales[H.told]!)); }
  god(ev: "camels_loose" | "great_caravan") { const s = this.s; if (!this.house()) { s.addChron("event", ev === "camels_loose" ? T.farLoose : T.farGreat, [], 0); return; } if (ev === "great_caravan") { this.arrive(true); return; } if (!this.here) this.arrive(false); this.untie(); }
  view(): CaravanView | undefined { const b = this.house(); if (!b) return undefined; const s = this.s, H = this.here; return { came: this.came, ...(H ? { leader: T.leaders[H.who]!, camels: H.camels, load: T.loads[H.load]!, tale: T.tales[H.told]!, days: Math.max(0, H.until - s.dayAbs()), ...(H.great ? { great: true as const } : {}) } : {}), ...(this.sold ? { sold: this.sold } : {}), ...(this.sent ? { sent: T.goods[this.sent.good as "glas"], n: this.sent.n } : {}), ...(this.earned ? { earned: this.earned } : {}), ...(H && this.night === s.dayAbs() ? { loose: true as const } : {}), ...(this.gate ? { gate: true as const } : {}) }; }
}
