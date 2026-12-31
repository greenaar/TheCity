// [Lost property] Whose is this? (server/fundbuero.ts, class Fundbuero, sim.fundbuero).
//  • Project `fundbuero` (70 people): somebody collects what others leave lying around, writes a label on it and puts it on the shelf. Many things find
//    their owner again. What nobody asks for in 120 days is auctioned once a year, on the square, and the money goes to the treasury.
//  • Hardship, gate "umbrella" (reife.ts): two people swear that the same umbrella is theirs. The office thinks about it for days. The council may
//    have everybody describe what they have lost before they see it. God mode: `one_umbrella` and `lost_found`.
import type { LostView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { alive, choose } from "./amt.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/fundbuero.ts";

export const FUND = { lose: 0.005, shelf: 24, ask: 0.05, keep: 120, sale: [236, 262] as const, hour: [15, 18] as const, most: 9, bad: 0.03, pause: 50, days: [3, 9] as const, safe: 0.15, price: 30, umbrella: 0 };
interface Thing { k: number; of: string; since: number }
interface Row { a: string; b: string; until: number }
export interface FundSave { v: 1; who?: string; things: Thing[]; back: number; sold: number; year: number; sale?: number; row?: Row; rows: number; words?: boolean; last: number; top?: string; /** the day the hammer fell */ done?: number }

export class Fundbuero {
  who?: string; things: Thing[] = []; /** found its owner */ back = 0; sold = 0; private year = -1; /** the day of the auction */ sale?: number; row?: Row; rows = 0; words = false; private last = -999; /** what fetched most */ top?: string; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 929 + 67 + Math.floor(this.s.T)); }
  save(): FundSave { return { v: 1, who: this.who, things: this.things, back: this.back, sold: this.sold, year: this.year, sale: this.sale, row: this.row, rows: this.rows, words: this.words, last: this.last, top: this.top, done: this.done }; }
  load(d?: FundSave) { this.who = d?.who; this.things = d?.things ?? []; this.back = d?.back ?? 0; this.sold = d?.sold ?? 0; this.year = d?.year ?? -1; this.sale = d?.sale; this.row = d?.row; this.rows = d?.rows ?? 0; this.words = d?.words ?? false; this.last = d?.last ?? -999; this.top = d?.top; this.done = d?.done ?? -1; this.reseed(); }
  house() { return this.s.buildings.find((b) => b.kind === "fundbuero" && b.construction === undefined); }
  mods(): Partial<Record<Lever, number>>[] { return this.house() && alive(this.s, this.who) ? [{ laune: 0.003 }] : []; }
  /** the auction is on */ on() { const h = this.s.hour(); return this.sale === this.s.dayAbs() && h >= FUND.hour[0] && h < FUND.hour[1]; }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(), y = Math.floor(d / 360), q = d % 360; if (!this.house()) return; let a = alive(s, this.who); if (a && s.age(a) > 76) a = undefined;
    if (!a) { a = choose(s, r, (x) => x.info.conscience * 0.4 + x.info.temperament.curiosity * 0.2, ["weaver", "merchant"], [22, 70]); if (!a) return; const was = this.who; this.who = a.info.id; s.life.addJoy(a, 0.06); s.addChron("event", (was ? T.heir : T.first)(a.info.name), [a.info.id], 0); }
    this.things = this.things.filter((t) => s.agents.get(t.of)?.alive || d - t.since < FUND.keep * 2);
    for (const x of s.living()) if (this.things.length < FUND.shelf && s.age(x) >= 4 && r.chance(FUND.lose * (1.4 - x.info.conscience * 0.6))) { const k = r.int(0, T.things.length - 1); this.things.push({ k, of: x.info.id, since: d }); if (r.chance(0.12)) s.story("fund_neu", 14, "misc", s.chronist.say("fund_neu", T.found.map((f) => f(a!.info.name, T.things[k]!))), [a.info.id], 0); }
    if (this.sale !== undefined && this.sale < d) this.sale = undefined; if (this.year !== y && this.sale === undefined && q >= FUND.sale[0] && q <= FUND.sale[1] && s.festivalUntil <= s.T && !s.krank.quarantine && s.stormUntil <= s.T && this.old().length >= 3 && (r.chance(0.15) || q === FUND.sale[1])) { this.year = y; this.sale = d; s.addChron("festival", s.chronist.say("fund_heute", T.saleToday.map((f) => f(this.old().length))), [a.info.id], 0); }
    if (this.row) { if (d >= this.row.until) this.decide(); } else { const lv = s.reife.level("umbrella") * (this.words ? FUND.safe : 1); if (lv > 0 && d - this.last > FUND.pause && r.chance(FUND.bad * lv)) this.claim(); }
  }
  private old() { const d = this.s.dayAbs(); return this.things.filter((t) => d - t.since >= FUND.keep); }
  /** one thing after the other goes under the hammer */
  private hammer() {
    const s = this.s, r = this.r, L = this.old().slice(0, FUND.most), B = s.living().filter((x) => x.task?.kind === "versteigerung" && x.coins > 6 && s.age(x) >= 14 && x.info.id !== this.who); if (!L.length) return; let sum = 0, n = 0, top = 0; let best: { a: Agent; t: Thing } | undefined, own: { a: Agent; t: Thing } | undefined;
    for (const t of L) { if (!B.length) break; const a = r.pick(B), p = Math.min(a.coins - 1, Math.round(r.range(1, 7) * (1 + a.info.temperament.stubbornness))); if (p < 1) continue; a.coins -= p; sum += p; n++; s.life.addJoy(a, 0.02); if (p > top) { top = p; best = { a, t }; } if (t.of === a.info.id) own = { a, t }; this.things.splice(this.things.indexOf(t), 1); }
    if (!n) return; this.sold += n; s.treasury += sum; if (best) this.top = T.things[best.t.k]; const c = own ?? best!; s.addChron("festival", s.chronist.say(own ? "fund_eigen" : "fund_hammer", (own ? T.own : T.sale).map((f) => f(c.a.info.name, T.things[c.t.k]!, n, sum))), [c.a.info.id], 0);
  }
  // ------------------------------------------------------------ hardship
  private claim(): boolean {
    const s = this.s, r = this.r, L = r.shuffle(s.living().filter((x) => s.age(x) >= 18 && !s.entw.isVisitor(x) && !x.inside?.startsWith("@") && x.info.id !== this.who)).sort((p, q) => q.info.temperament.stubbornness - p.info.temperament.stubbornness).slice(0, 8), a = L[0] && r.pick(L), b = a && L.find((x) => x !== a && x.info.homeId !== a.info.homeId); if (!a || !b || !this.house()) return false;
    this.last = s.dayAbs(); this.rows++; this.row = { a: a.info.id, b: b.info.id, until: s.dayAbs() + r.int(...FUND.days) }; for (const [x, z] of [[a, b], [b, a]] as const) { s.setRel(x, z, (x.rel[z.info.id] ?? 0) - 0.12); s.setEmotion(x, "anger", 0.5); } s.addChron("conflict", s.chronist.say("fund_schirm", T.claim.map((f) => f(a.info.name, b.info.name))), [a.info.id, b.info.id], 0); if (!this.words && !s.drama.hasMotion("fund_worte")) s.drama.motion({ kind: "ext", ext: "fund_worte", prio: 3 }); return true;
  }
  private decide() {
    const s = this.s, r = this.r, R = this.row!, a = alive(s, R.a), b = alive(s, R.b); this.row = undefined; if (!a || !b) return; const third = r.chance(0.35) ? s.living().find((x) => x !== a && x !== b && s.age(x) > 60) : undefined, [w, l] = r.chance(0.5) ? [a, b] : [b, a];
    if (third) { for (const [x, z] of [[a, b], [b, a]] as const) s.setRel(x, z, (x.rel[z.info.id] ?? 0) + 0.18); s.life.addJoy(third, 0.04); s.addChron("event", s.chronist.say("fund_dritte", T.third.map((f) => f(a.info.name, b.info.name, third.info.name))), [a.info.id, b.info.id, third.info.id], 0); return; }
    s.life.addJoy(w, 0.03); s.life.addJoy(l, -0.03); s.addChron("event", s.chronist.say("fund_urteil", T.verdict.map((f) => f(w.info.name, l.info.name, alive(s, this.who)?.info.name ?? T.office))), [w.info.id, l.info.id], 0);
  }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.fund_worte = { text: () => T.motion(FUND.price), lean: (a) => a.info.conscience * 0.5 + (a.info.id === this.who ? 0.8 : 0) - a.info.temperament.stubbornness * 0.2 + (s.treasury > 90 ? 0.1 : -0.3) - 0.05, apply: (_q, pass) => { if (!pass || s.treasury < FUND.price) return T.motionNo; s.treasury -= FUND.price; this.words = true; return T.motionYes; } };
  }
  /** the auction: also for those who should be at work */
  bid(a: Agent): boolean { const s = this.s, r = this.r, b = this.on() ? this.house() : undefined, me = a.info.id === this.who; if (!b || s.age(a) < 6 || s.krank.of(a) || s.entw.isVisitor(a) || !me && !r.chance(0.16 + a.info.temperament.curiosity * 0.14) || s.living().filter((x) => x.task?.kind === "versteigerung").length >= 24) return false; s.assign(a, s.taskHelpers(a).outside(s.neighbourTiles(b.door, 3), me ? "working" : "idle", r.range(50, 100), T.saleWalk, me ? T.hammer : r.pick(T.bid), { kind: "versteigerung", onDone: (x) => { x.needs.social = clamp(x.needs.social - 0.3); s.life.addJoy(x, 0.015); } })); return true; }
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, b = this.house(), h = s.hour(); if (!b || h < 8 || h > 18 || s.krank.of(a) || s.entw.isVisitor(a) || !alive(s, this.who)) return false; const { inside, outside } = s.taskHelpers(a);
    if (a.info.id === this.who) { if (s.isSunday() || h > 16 || !r.chance(0.5)) return false; const out = r.chance(0.4); s.assign(a, out ? outside(s.tiles.plaza, "working", r.range(30, 60), T.searchWalk, r.pick(T.search), { kind: "fund" }) : inside(b, "working", r.range(60, 120), T.workWalk, r.pick(T.work), { kind: "fund" })); return true; }
    if (this.row && (this.row.a === a.info.id || this.row.b === a.info.id) && r.chance(0.2)) { s.assign(a, outside(s.neighbourTiles(b.door, 1), "idle", r.range(15, 35), T.walk, r.pick(T.insist), { kind: "fund_frage" })); return true; }
    const t = this.things.find((x) => x.of === a.info.id); if (!t || !r.chance(FUND.ask * (0.5 + a.info.conscience))) return false; const n = T.things[t.k]!;
    s.assign(a, inside(b, "idle", r.range(10, 25), T.askWalk(n), T.ask(n), { kind: "fund_frage", onDone: (x) => { const i = this.things.indexOf(t); if (i < 0) return; this.things.splice(i, 1); this.back++; s.life.addJoy(x, 0.04); const w = alive(s, this.who); if (w) { s.setRel(x, w, (x.rel[w.info.id] ?? 0) + 0.06); if (r.chance(0.2)) s.story("fund_zurueck", 14, "misc", s.chronist.say("fund_zurueck", T.back.map((f) => f(x.info.name, n))), [x.info.id], 0); } } })); return true;
  }
  tick() { const s = this.s; if (this.sale === s.dayAbs() && s.hour() >= FUND.hour[1] - 1 && this.old().length && this.done !== s.dayAbs()) { this.done = s.dayAbs(); this.hammer(); } }
  private done = -1;
  god(ev: "one_umbrella" | "lost_found") {
    const s = this.s; if (ev === "one_umbrella") { if (this.row || !this.claim()) s.addChron("event", T.glove, [], 0); return; } this.row = undefined; const L = this.things.filter((t) => alive(s, t.of)); for (const t of L) s.life.addJoy(alive(s, t.of)!, 0.04); this.back += L.length; this.things = this.things.filter((t) => !L.includes(t)); for (const a of s.living()) s.life.addJoy(a, 0.015); s.addChron("festival", this.house() ? T.allBack(L.length) : T.button, [], 0);
  }
  notes(a: Agent): string[] { const t = this.house() && this.things.find((x) => x.of === a.info.id); return [...(a.info.id === this.who && this.house() ? [T.note] : []), ...(t ? [T.noteLost(T.things[t.k]!)] : [])]; }
  view(): LostView | undefined { if (!this.house()) return undefined; const s = this.s, R = this.row, a = R && alive(s, R.a), b = R && alive(s, R.b); return { who: alive(s, this.who)?.info.name, shelf: this.things.length, back: this.back, sold: this.sold, ...(this.things.length ? { last: T.things[this.things[this.things.length - 1]!.k]! } : {}), ...(this.sale === s.dayAbs() ? { sale: this.on() ? 2 : 1 } : {}), ...(a && b ? { row: [a.info.name, b.info.name] as [string, string] } : {}), ...(this.top ? { top: this.top } : {}), ...(this.words ? { words: true as const } : {}), ...(this.rows ? { rows: this.rows } : {}) }; }
}
