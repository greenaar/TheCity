// [Mutual fund] Savings for bad days (server/kasse.ts, class Kasse, sim.kasse).
//  • Project `kassenhaus` (fourth year, 60 people, double-entry books): people join and pay every seventh day, whoever has more pays more. The fund pays
//    the sick, a pension to the old and a grant to widows and widowers; what it has to spare goes every week to families with small children and to people
//    with an empty purse, and the more it has, the less the members pay.
//  • Once a quarter a full village chest gives its share. In winter the fund buys parcels for the old and the small from outside: that is where coins
//    that nobody needs leave the village. After a good year everybody gets a bonus.
//  • Hardship, gate "fund" (reife.ts): a rumour and everybody wants their money back; a cash box that does not add up. The council may send auditors.
//    God mode: `cashbox_empty` and `golden_year`.
import type { FundView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { Rng } from "./rng.ts";
import { T } from "./text/kasse.ts";

const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));

export const KASSE = { day: 1080, week: 7, dues: 1, keep: 60, share: 0.04, most: 40, sick: 3, pension: 4, old: 62, grant: 15, reserve: 6, town: 0.04, townMost: 1200, parcel: 0.06, bonus: 0.6, bonusMost: 60, run: 0.004, hole: 0.005, pause: 120, shut: 30, kid: 2, poor: 25, need: 120, spend: 0.12, full: 40, cost: 60, safe: 0.25 };
export interface KasseSave { v: 1; members: string[]; cash: number; who?: string; paid: number; pensions: number; parcels: number; bonus: number; runs: number; holes: number; shut: number; checked?: boolean; last: number }

export class Kasse {
  members: string[] = []; cash = 0; /** the treasurer */ who?: string; /** coins paid out so far */ paid = 0; /** pensioners this week */ pensions = 0; /** who got an allowance this week */ families = 0; parcels = 0; /** the last bonus per head */ bonus = 0; runs = 0; holes = 0; shut = 0; checked = false; private last = -999; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 563 + 97 + Math.floor(this.s.T)); }
  save(): KasseSave { return { v: 1, members: this.members, cash: this.cash, who: this.who, paid: this.paid, pensions: this.pensions, parcels: this.parcels, bonus: this.bonus, runs: this.runs, holes: this.holes, shut: this.shut, checked: this.checked, last: this.last }; }
  load(d?: KasseSave) { this.members = d?.members ?? []; this.cash = d?.cash ?? 0; this.who = d?.who; this.paid = d?.paid ?? 0; this.pensions = d?.pensions ?? 0; this.parcels = d?.parcels ?? 0; this.bonus = d?.bonus ?? 0; this.runs = d?.runs ?? 0; this.holes = d?.holes ?? 0; this.shut = d?.shut ?? 0; this.checked = d?.checked ?? false; this.last = d?.last ?? -999; this.reseed(); }
  house() { return this.s.buildings.find((b) => b.kind === "kassenhaus" && b.construction === undefined); }
  private ag(id?: string): Agent | undefined { const a = id ? this.s.agents.get(id) : undefined; return a?.alive ? a : undefined; }
  private list() { return this.members.map((id) => this.ag(id)).filter((a): a is Agent => !!a); }
  open() { return !!this.house() && !!this.ag(this.who) && this.shut <= this.s.dayAbs(); }
  payday() { return this.s.dayAbs() % KASSE.week === 4; }
  mods(): Partial<Record<Lever, number>>[] { return this.open() && this.members.length >= 10 ? [{ gesund: 0.97, laune: 0.003 }] : []; }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(); if (!this.house()) return; let a = this.ag(this.who); if (a && s.age(a) > 72) a = undefined;
    if (!a) { const L = s.living().filter((x) => s.age(x) >= 28 && s.age(x) < 66 && !s.entw.isVisitor(x) && !x.inside?.startsWith("@") && !["priest", "monk", "healer"].includes(x.info.job)); if (!L.length) return; a = r.weighted(L, (x) => 0.03 + x.info.conscience ** 3 + (["merchant", "teacher"].includes(x.info.job) ? 0.4 : 0)); const was = this.who; this.who = a.info.id; s.life.addJoy(a, 0.08); s.addChron("event", (was ? T.heir : T.first)(a.info.name), [a.info.id], 0); }
    if (this.shut && d >= this.shut) { this.shut = 0; s.addChron("event", T.reopen, [a.info.id], 0); }
    // a member has died: the grant goes to the wife or husband
    for (const id of [...this.members]) { const x = s.agents.get(id); if (x?.alive) continue; this.members.splice(this.members.indexOf(id), 1); const w = this.ag(x?.spouse); if (w && this.pay(w, KASSE.grant)) { s.remember(w, T.grantMem); s.story("kasse_witwe", 20, "misc", s.chronist.say("kasse_grant", T.grant.map((f) => f(w.info.name))), [w.info.id], 0); } }
    if (this.shut > d) return; if (this.payday()) this.week(d); if (d % 90 === 5) this.town(); if (d % 360 === 350) this.year();
    const lv = s.reife.level("fund") * (this.checked ? KASSE.safe : 1); if (lv > 0 && this.members.length >= 15 && d - this.last > KASSE.pause) { if (r.chance(KASSE.run * lv)) this.panic(); else if (r.chance(KASSE.hole * lv)) this.hole(a); }
  }
  private pay(a: Agent, n: number): boolean { if (this.cash < n) return false; this.cash -= n; this.paid += n; a.coins += n; return true; }
  private week(d: number) {
    const s = this.s, r = this.r, me = new Set(this.members), n0 = this.members.length;
    for (const a of s.living()) if (!me.has(a.info.id) && s.age(a) >= 16 && !s.entw.isVisitor(a) && r.chance(0.03 + a.info.conscience * 0.1 + a.info.temperament.anxiety * 0.1 + (s.age(a) > 50 ? 0.08 : 0))) this.members.push(a.info.id);
    if (n0 < 10 && this.members.length >= 10) s.addChron("event", T.begins(this.members.length), [this.who!], 0);
    const L = this.list(), ease = clamp(1.5 - this.cash / Math.max(1, L.length * KASSE.full), 0.2, 1); for (const a of L) { if (a.coins < 6 || s.age(a) >= KASSE.old && a.coins < KASSE.keep) continue; const x = Math.min(KASSE.most, KASSE.dues + Math.max(0, a.coins - KASSE.keep) * KASSE.share * ease); a.coins -= x; this.cash += x; }
    this.pensions = 0; let ill = 0; for (const a of L) { if (s.krank.of(a) || s.heiler.hurts[a.info.id]) { if (this.pay(a, KASSE.sick)) { ill++; s.life.addJoy(a, 0.01); } } if (s.age(a) >= KASSE.old && a.coins < 200 && this.pay(a, KASSE.pension)) { this.pensions++; s.life.addJoy(a, 0.008); } }
    if (this.pensions >= 3) s.story("kasse_zahltag", 60, "misc", s.chronist.say("kasse_pay", T.pay.map((f) => f(this.pensions, ill))), [], 0);
    // what is left over: an allowance for small children, a few coins for empty purses
    this.families = 0; const extra = this.cash - L.length * KASSE.reserve; if (extra > 60) { const poor = s.living().filter((a) => s.age(a) >= 16 && !s.entw.isVisitor(a) && a.coins < KASSE.need), kids = s.living().filter((k) => s.age(k) < 12), W = poor.map((a) => ({ a, n: kids.filter((k) => k.info.parents.includes(a.info.id)).length * KASSE.kid + (a.coins < KASSE.poor ? KASSE.kid : 0) })).filter((w) => w.n > 0), all = W.reduce((n, w) => n + w.n, 0), k = all ? Math.min(4, extra * KASSE.spend / all) : 0; for (const w of W) { this.pay(w.a, w.n * k); s.life.addJoy(w.a, 0.004); } this.families = W.length; if (W.length >= 5) s.story("kasse_kinder", 80, "misc", s.chronist.say("kasse_kids", T.kids.map((f) => f(W.length))), [], 0); }
    // parcels come from outside, so these coins are gone
    const need = s.living().filter((a) => s.age(a) >= KASSE.old || s.age(a) < 10).length, spare = this.cash - this.members.length * KASSE.reserve; if (s.season() === "winter" && spare > 20 && need) { const x = Math.min(spare * KASSE.parcel * 3, need * 12); this.cash -= x; this.paid += x; this.parcels += need; s.economy.add("korn", Math.round(x * 0.4), "kasse"); for (const a of s.living()) if (s.age(a) >= KASSE.old || s.age(a) < 10) s.life.addJoy(a, 0.006); s.story("kasse_paket", 70, "misc", s.chronist.say("kasse_parcel", T.parcel.map((f) => f(need))), [], 0); }
  }
  /** the village chest gives its share when it is full */
  private town() { const s = this.s; if (!s.drama.chestFull()) return; const n = Math.min(KASSE.townMost, Math.round(s.treasury * KASSE.town)); s.treasury -= n; this.cash += n; s.story("kasse_dorf", 170, "event", T.town(n), [], 0); }
  /** after a good year */
  private year() { const s = this.s, L = this.list(), spare = this.cash - L.length * KASSE.reserve * 2; if (L.length < 10 || spare < L.length * 2) return; const n = Math.min(KASSE.bonusMost, Math.floor(spare * KASSE.bonus / L.length)); if (n < 1) return; this.bonus = n; for (const a of L) if (this.pay(a, n)) s.life.addJoy(a, 0.02); s.addChron("festival", s.chronist.say("kasse_bonus", T.bonus.map((f) => f(n))), [], 0); }
  // ------------------------------------------------------------ hardship
  private panic() { const s = this.s, r = this.r, d = s.dayAbs(), L = r.shuffle(this.list()), each = this.cash * 0.8 / Math.max(1, L.length); this.last = d; this.runs++; let n = 0; for (const a of L) if (r.chance(0.6 + a.info.temperament.anxiety * 0.3)) { if (this.pay(a, each)) { n++; if (r.chance(0.6)) this.members.splice(this.members.indexOf(a.info.id), 1); } else { s.setEmotion(a, "fear", 0.7); s.life.addJoy(a, -0.05); } } this.shut = d + KASSE.shut; s.addChron("conflict", s.chronist.say("kasse_run", T.run.map((f) => f(n))), this.who ? [this.who] : [], 0); this.ask(); }
  private hole(a: Agent) { const s = this.s, r = this.r, n = Math.round(this.cash * r.range(0.15, 0.4)); this.last = s.dayAbs(); this.holes++; this.cash -= n; const back = Math.min(n, a.coins * 0.7); a.coins -= back; this.cash += back; s.setEmotion(a, "shame", 0.9); s.life.addJoy(a, -0.12); s.drama.addRep(a, -0.2); s.addChron("conflict", s.chronist.say("kasse_hole", T.hole.map((f) => f(a.info.name, n))), [a.info.id], 0); this.who = undefined; this.ask(); }
  private ask() { const s = this.s; if (!this.checked && !s.drama.hasMotion("kasse_pruefung")) s.drama.motion({ kind: "ext", ext: "kasse_pruefung", prio: 5 }); }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.kasse_pruefung = { text: () => T.motion(KASSE.cost), lean: (a) => a.info.conscience * 0.5 + a.info.temperament.anxiety * 0.3 + (this.members.includes(a.info.id) ? 0.3 : 0) + (s.treasury > 200 ? 0 : -0.4) - 0.2, apply: (_q, pass) => { if (!pass || s.treasury < KASSE.cost) return T.motionNo; s.treasury -= KASSE.cost; this.checked = true; this.shut = 0; return T.motionYes; } };
  }
  /** sim.decide, free time: the treasurer goes from door to door, the old wait for their pension */
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, b = this.house(), h = s.hour(), me = this.who === a.info.id; if (!b || !this.open() || h < 8 || h >= 18 || !this.payday() || s.entw.isVisitor(a) || s.krank.of(a)) return false; const { inside, outside } = s.taskHelpers(a);
    if (me) { if (!r.chance(0.6)) return false; const L = this.list(), m = L.length ? s.bById.get(r.pick(L).info.homeId) : undefined; if (m && r.chance(0.6)) s.assign(a, outside(s.neighbourTiles(m.door, 1), "talking", r.range(15, 30), T.roundWalk, r.pick(T.round), { kind: "kassieren" })); else s.assign(a, inside(b, "working", r.range(40, 80), T.walk, r.pick(T.do), { kind: "kasse" })); return true; }
    if (s.age(a) < KASSE.old || !this.members.includes(a.info.id) || !r.chance(0.35)) return false; s.assign(a, outside(s.neighbourTiles(b.door, 2), "talking", r.range(20, 45), T.queueWalk, r.pick(T.queue), { kind: "zahltag", onDone: (x) => { s.life.addJoy(x, 0.01); x.needs.social = Math.max(0, x.needs.social - 0.25); } })); return true;
  }
  god(ev: "cashbox_empty" | "golden_year") {
    const s = this.s, L = this.list(); if (ev === "cashbox_empty") { const a = this.ag(this.who); if (this.house() && a && L.length) { this.cash = Math.max(this.cash, 40); if (this.r.chance(0.5)) this.panic(); else this.hole(a); } else s.addChron("event", T.sock, [], 0); return; }
    s.treasury += 60; this.shut = 0; if (this.house()) this.cash += 100 + L.length * 5; const n = 5; for (const a of s.living()) if (s.age(a) >= 14 && !s.entw.isVisitor(a)) { a.coins += n; s.life.addJoy(a, 0.03); } this.bonus = n; s.addChron("festival", T.golden(n), [], 0);
  }
  notes(a: Agent): string[] { return this.who === a.info.id ? [T.noteWho] : this.members.includes(a.info.id) ? [this.s.age(a) >= KASSE.old ? T.noteOld : T.note] : []; }
  view(): FundView | undefined { if (!this.house()) return undefined; const d = this.s.dayAbs(), a = this.ag(this.who); return { ...(a ? { who: a.info.name } : {}), members: this.members.length, cash: Math.round(this.cash), paid: Math.round(this.paid), pensions: this.pensions, ...(this.families ? { families: this.families } : {}), ...(this.payday() && this.open() ? { today: true as const } : {}), ...(this.bonus ? { bonus: this.bonus } : {}), ...(this.shut > d ? { shut: this.shut - d } : {}), ...(this.checked ? { checked: true as const } : {}), ...(this.runs + this.holes ? { bad: this.runs + this.holes } : {}) }; }
}
