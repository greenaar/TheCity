// [Lending] Who owes whom (server/kredit.ts, class Kredit, sim.kredit).
//  • From the start: people with coins to spare lend to those they trust. A little is paid back every week, friends take no interest.
//  • With the town charter and double-entry books (law "doppelbuch") the council can found a guild bank: savings, loans for workshops and
//    houses, and shares in ships (hafen.ts) and in the deep mine (schacht.ts) that pay when a ship comes home or silver is found.
//  • Hardship, gate "ruin" (reife.ts): whoever cannot pay goes bankrupt, and a rumour can empty the bank. Before that an overdue debt is
//    simply given more time.
//  • Every coin belongs to somebody: what one side gets, the other side has paid.
import type { LendingView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/kredit.ts";

export const KREDIT = {
  /** private: chance per day and 100 people, what lenders keep, how poor borrowers are */
  chance: 0.09, rich: 110, poor: 14, sum: [15, 45] as const, term: 180, open: 0.12,
  /** interest per year: strangers, bank loans, savings */ rate: 0.08, bank: 0.06, save: 0.02,
  /** bank: capital from the treasury, share of the coins above `keep` that is deposited, loans at most, reserve that always stays */
  capital: 250, deposit: 0.25, most: 200, keep: 90, reserve: 0.25, loan: [60, 160] as const, share: 25, ruin: 0.02, run: 0.0025, closed: 45,
};
export type Why = "tools" | "roof" | "wedding" | "cow" | "winter" | "workshop";
export interface Loan { id: number; from: string; to: string; sum: number; left: number; rate: number; day: number; due: number; why: Why; late?: number }
export interface Bank { day: number; cash: number; dep: Record<string, number>; shares: Record<string, { ship: number; mine: number }>; /** closed until this day */ shut?: number; paid: number }
export interface KreditSave { v: 1; loans: Loan[]; id: number; bank?: Bank; broke: number; done: number; runs: number; last: number }

export class Kredit {
  loans: Loan[] = []; bank?: Bank; broke = 0; done = 0; runs = 0; private id = 1; private last = -999; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 307 + 41 + Math.floor(this.s.T)); }
  save(): KreditSave { return { v: 1, loans: this.loans, id: this.id, bank: this.bank, broke: this.broke, done: this.done, runs: this.runs, last: this.last }; }
  load(d?: KreditSave) { this.loans = d?.loans ?? []; this.id = d?.id ?? 1; this.bank = d?.bank; this.broke = d?.broke ?? 0; this.done = d?.done ?? 0; this.runs = d?.runs ?? 0; this.last = d?.last ?? -999; this.reseed(); }
  private ag(id: string): Agent | undefined { const a = this.s.agents.get(id); return a?.alive ? a : undefined; }
  house() { return this.s.buildings.find((b) => b.kind === "bankhaus" && b.construction === undefined); }
  private adults() { const s = this.s; return s.living().filter((a) => s.age(a) >= 18 && !s.entw.isVisitor(a) && !a.inside?.startsWith("@")); }
  owes(id: string) { return this.loans.filter((l) => l.to === id).reduce((n, l) => n + l.left, 0); }
  deposits() { return Object.values(this.bank?.dep ?? {}).reduce((n, x) => n + x, 0); }
  isOpen() { return !!this.bank && !(this.bank.shut && this.s.dayAbs() < this.bank.shut); }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(); this.estates();
    if (!this.bank && this.house()) this.found(); const b = this.bank; if (b?.shut && d >= b.shut) { b.shut = undefined; s.addChron("event", T.reopens, [], 0); }
    if (r.chance(KREDIT.chance * s.reife.people() / 100)) this.lend(); if (d % 7 === 5) this.collect(d); if (b && this.isOpen()) { if (d % 7 === 2) this.counter(); const lv = s.reife.level("ruin"); if (lv > 0 && d - this.last > 360 && this.deposits() > 80 && r.chance(KREDIT.run * lv)) this.panic(); }
  }
  /** who has died: heirs of the lender are paid by whoever inherits (nobody chases the dead) */
  private estates() {
    for (const l of [...this.loans]) if (!this.ag(l.to)) this.drop(l); else if (l.from !== "bank" && !this.ag(l.from)) { const h = this.s.living().find((a) => a.info.parents.includes(l.from) || a.spouse === l.from); if (h && h.info.id !== l.to) l.from = h.info.id; else this.drop(l); }
    const b = this.bank; if (!b) return; for (const id of new Set([...Object.keys(b.dep), ...Object.keys(b.shares)])) if (!this.ag(id)) { const h = this.s.living().find((a) => a.info.parents.includes(id) || a.spouse === id)?.info.id, n = b.dep[id] ?? 0, q = b.shares[id]; delete b.dep[id]; delete b.shares[id]; if (h) { if (n) b.dep[h] = (b.dep[h] ?? 0) + n; if (q) { const t = (b.shares[h] ??= { ship: 0, mine: 0 }); t.ship += q.ship; t.mine += q.mine; } } }
  }
  private drop(l: Loan) { const i = this.loans.indexOf(l); if (i >= 0) this.loans.splice(i, 1); }
  private why(a: Agent): Why { const s = this.s, L: Why[] = ["roof"]; if (a.info.job === "farmer" || a.info.job === "shepherd") L.push("cow", "cow"); else L.push("tools", "tools"); if (!a.spouse && s.age(a) < 32) L.push("wedding"); if (s.season() === "autumn" || s.season() === "winter") L.push("winter"); return this.r.pick(L); }
  private grant(from: Agent | undefined, to: Agent, sum: number, rate: number, why: Why): Loan { const d = this.s.dayAbs(), l: Loan = { id: this.id++, from: from?.info.id ?? "bank", to: to.info.id, sum, left: sum, rate, day: d, due: d + (from ? KREDIT.term : KREDIT.term * 2), why }; if (from) from.coins -= sum; else this.bank!.cash -= sum; to.coins += sum; this.loans.push(l); return l; }
  /** somebody with little asks somebody with much */
  private lend() {
    const s = this.s, r = this.r, A = this.adults(), need = A.filter((a) => a.coins < KREDIT.poor && !this.loans.some((l) => l.to === a.info.id) && a.info.job !== "elder"); if (!need.length) return; const to = r.pick(need), sum = r.int(...KREDIT.sum);
    const C = A.filter((a) => a !== to && a.info.homeId !== to.info.homeId && a.coins > KREDIT.rich + sum && (a.rel[to.info.id] ?? 0) > KREDIT.open - (a.info.job === "merchant" ? 0.15 : 0) && this.loans.filter((l) => l.from === a.info.id).length < 4); if (!C.length) return; const by = r.weighted(C, (a) => 0.2 + Math.max(0, a.rel[to.info.id] ?? 0) + a.info.conscience * 0.3), friend = (by.rel[to.info.id] ?? 0) > 0.45 || s.related(by, to), why = this.why(to);
    this.grant(by, to, sum, friend ? 0 : KREDIT.rate, why); s.setRel(to, by, (to.rel[by.info.id] ?? 0) + 0.12); s.remember(to, T.lentMem(by.info.name, sum)); s.story("leihe", 14, "misc", T.lent(by.info.name, to.info.name, sum, T.why[why], friend), [by.info.id, to.info.id], 0);
  }
  /** once a week: interest, a part of the debt, and what happens to those who are late */
  private collect(d: number) {
    const s = this.s;
    for (const l of [...this.loans]) {
      const a = this.ag(l.to)!, from = l.from === "bank" ? undefined : this.ag(l.from); l.left *= 1 + l.rate * 7 / 360; const can = Math.max(0, a.coins - (s.land.ration ? 10 : 4)), pay = Math.min(l.left, d >= l.due ? can * 0.6 : Math.min(can * 0.5, Math.max(1, l.sum / 20))); a.coins -= pay; l.left -= pay; if (from) from.coins += pay; else if (this.bank) this.bank.cash += pay; else s.treasury += pay;
      if (l.left < 0.5) { this.drop(l); this.done++; s.life.addJoy(a, 0.05); s.remember(a, T.freeMem); if (from) { s.setRel(from, a, (from.rel[a.info.id] ?? 0) + 0.1); s.story("schuld_getilgt", 30, "misc", T.paid(a.info.name, from.info.name), [a.info.id, from.info.id], 0); } continue; }
      if (d < l.due) continue; l.late = (l.late ?? 0) + 1; const lv = s.reife.level("ruin");
      if (lv > 0 && l.left > a.coins * 3 && l.late >= 4 && this.r.chance(KREDIT.ruin * lv * 7)) { this.bankrupt(a); continue; }
      if (l.late === 1 || (l.late >= 8 && l.late % 8 === 0)) this.overdue(l, a, from);
    }
  }
  private overdue(l: Loan, a: Agent, from?: Agent) {
    const s = this.s; if (!from) { l.due += 60; return; } const kind = from.info.conscience - from.info.temperament.stubbornness * 0.5 + (from.rel[a.info.id] ?? 0) * 0.6;
    if (l.late! >= 8 && kind > 0.45) { this.drop(l); s.setRel(a, from, (a.rel[from.info.id] ?? 0) + 0.3); s.drama.addRep(from, 0.06); s.addChron("misc", T.forgiven(from.info.name, a.info.name), [from.info.id, a.info.id], 0); return; }
    if (kind > 0.1 || this.s.reife.level("ruin") === 0) { l.due += 90; s.story("schuld_frist", 30, "misc", T.moreTime(from.info.name, a.info.name), [from.info.id, a.info.id], 0); return; }
    l.due += 60; s.setRel(from, a, (from.rel[a.info.id] ?? 0) - 0.2); s.setRel(a, from, (a.rel[from.info.id] ?? 0) - 0.15); s.setEmotion(a, "shame", 0.6); s.drama.onDispute(from, a, 0.7, T.disputeWhy); s.story("schuld_streit", 25, "conflict", T.dun(from.info.name, a.info.name), [from.info.id, a.info.id], 0);
  }
  private bankrupt(a: Agent) {
    const s = this.s, L = this.loans.filter((l) => l.to === a.info.id), all = L.reduce((n, l) => n + l.left, 0), have = Math.max(0, a.coins - 3); a.coins -= have; for (const l of L) { const part = have * l.left / all, f = l.from === "bank" ? undefined : this.ag(l.from); if (f) { f.coins += part; s.setRel(f, a, (f.rel[a.info.id] ?? 0) - 0.2); } else if (this.bank) this.bank.cash += part; this.drop(l); }
    this.broke++; s.drama.addRep(a, -0.15); s.setEmotion(a, "shame", 1); a.mood = Math.max(-1, a.mood - 0.4); if (a.life) a.life.bitter = clamp(a.life.bitter + 0.2); s.remember(a, T.brokeMem); s.addChron("event", T.broke(a.info.name, Math.round(all)), [a.info.id], 0);
  }

  // ------------------------------------------------------------ the guild bank
  /** what the bank owns beyond the savings: coins in the chest and money lent */
  private surplus() { return Math.max(0, this.bank!.cash + this.loans.reduce((n, l) => n + (l.from === "bank" ? l.left : 0), 0) - this.deposits()); }
  private found() { const s = this.s, c = Math.max(0, Math.min(KREDIT.capital, s.treasury * 0.4)); s.treasury -= c; this.bank = { day: s.dayAbs(), cash: c, dep: {}, shares: {}, paid: 0 }; for (const l of this.loans) l.rate = Math.min(l.rate, KREDIT.bank); s.addChron("event", T.founded(Math.round(c)), [], 0); }
  /** one day a week at the counter: savings, interest, shares, loans */
  private counter() {
    const s = this.s, r = this.r, b = this.bank!, A = this.adults(), base = () => b.cash - Math.max(20, this.deposits() * KREDIT.reserve);
    const week = KREDIT.save * 7 / 360, due = this.deposits() * week, pays = due > 0 ? clamp(this.surplus() * 0.1 / due) : 0; // interest only from what the bank has over, so that savings never outgrow it
    for (const [id, n] of Object.entries(b.dep)) b.dep[id] = n * (1 + week * pays);
    for (const a of A) {
      const id = a.info.id, trust = 0.4 + a.info.temperament.curiosity * 0.4 - a.info.temperament.anxiety * 0.3 - (this.runs ? 0.15 : 0), n = b.dep[id] ?? 0;
      if (a.coins > KREDIT.keep * 1.5 && n < KREDIT.most && r.chance(trust * 0.3)) { const x = Math.floor(Math.min(KREDIT.most - n, (a.coins - KREDIT.keep) * KREDIT.deposit)); if (x > 0) { a.coins -= x; b.cash += x; b.dep[id] = n + x; } }
      else if (a.coins < 6 && n > 1) { const x = Math.min(n, 15, Math.max(0, b.cash)); a.coins += x; b.cash -= x; b.dep[id] = n - x; if (b.dep[id]! < 0.5) delete b.dep[id]; }
      const kind = s.hafen.ships.length && (!s.schacht.open() || r.chance(0.6)) ? "ship" : s.schacht.open() ? "mine" : undefined; if (kind && (b.dep[id] ?? 0) > KREDIT.share * 2 && r.chance(0.06 + a.info.temperament.curiosity * 0.1)) { b.dep[id]! -= KREDIT.share; b.cash -= KREDIT.share; s.treasury += KREDIT.share; const q = (b.shares[id] ??= { ship: 0, mine: 0 }); q[kind]++; if (Object.values(b.shares).reduce((m, x) => m + x.ship + x.mine, 0) === 1) s.addChron("event", T.firstShare(a.info.name, kind), [id], 0); }
    }
    if (this.loans.filter((l) => l.from === "bank").length < 2 + Math.floor(s.reife.people() / 30) && base() > KREDIT.loan[0] && r.chance(0.5)) { const C = A.filter((a) => a.coins < 70 && s.age(a) < 55 && !this.loans.some((l) => l.to === a.info.id) && s.drama.repOf(a) > -0.1 && ["smith", "carpenter", "weaver", "baker", "miller", "farmer", "merchant", "innkeeper", "potter", "brewer"].includes(a.info.job)); if (C.length) { const a = r.pick(C), sum = Math.round(Math.min(base(), r.int(...KREDIT.loan))); this.grant(undefined, a, sum, KREDIT.bank, "workshop"); if (a.life) a.life.skill = clamp((a.life.skill ?? 0.3) + 0.03); s.life.addJoy(a, 0.06); s.remember(a, T.bankMem(sum)); s.story("bankkredit", 25, "misc", T.bankLoan(a.info.name, sum), [a.info.id], 0); } }
  }
  /** hafen.ts, schacht.ts: a ship has come home, a vein pays; the treasury passes on the part of the shareholders */
  profit(kind: "ship" | "mine", coins: number) {
    const b = this.bank, s = this.s; if (!b || coins <= 0) return; const L = Object.entries(b.shares).filter(([id, q]) => q[kind] > 0 && this.ag(id)), n = L.reduce((m, [, q]) => m + q[kind], 0); if (!n) return; const pot = Math.min(coins * 0.3, n * (kind === "ship" ? 8 : 0.4), Math.max(0, s.treasury)); if (pot <= 0) return; s.treasury -= pot; b.paid += pot; for (const [id, q] of L) this.ag(id)!.coins += pot * q[kind] / n; if (kind === "ship") s.story("dividende", 25, "misc", T.dividend(L.length, Math.round(pot)), L.slice(0, 3).map(([id]) => id), 0);
  }
  /** a rumour: everybody wants their coins back at once */
  private panic(god = false) {
    const s = this.s, r = this.r, b = this.bank!, d = s.dayAbs(); this.last = d; this.runs++; const L = this.adults().filter((a) => (b.dep[a.info.id] ?? 0) > 1); s.addChron("conflict", T.run(L.length), L.slice(0, 4).map((a) => a.info.id), 0);
    for (const a of r.shuffle(L)) { if (!god && !r.chance(0.35 + a.info.temperament.anxiety * 0.5)) continue; s.setEmotion(a, "fear", 0.7); const x = Math.min(b.dep[a.info.id]!, Math.max(0, b.cash)); a.coins += x; b.cash -= x; b.dep[a.info.id]! -= x; if (b.dep[a.info.id]! < 0.5) delete b.dep[a.info.id]; }
    if (b.cash < 1 && this.deposits() > 5) { for (const a of L) if ((b.dep[a.info.id] ?? 0) > 1) s.setEmotion(a, "anger", 0.8); b.shut = d + KREDIT.closed; if (!s.drama.hasMotion("bank_rettung")) s.drama.motion({ kind: "ext", ext: "bank_rettung", prio: 5 }); s.addChron("conflict", T.closed(KREDIT.closed), [], 0); } else s.addChron("misc", T.held, [], 0);
  }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s, need = () => Math.round(Math.min(this.deposits() * 0.6, 400));
    s.drama.extMotions.bank_rettung = { text: () => T.motion(need()), lean: (a) => ((this.bank?.dep[a.info.id] ?? 0) > 1 ? 1 : -0.15) + (a.beliefs.Teilen ?? 0) * 0.2 + (s.treasury > need() * 2 ? 0.25 : -0.35),
      apply: (_q, pass) => { const b = this.bank; if (!b) return ""; if (pass) { const c = Math.max(0, Math.min(s.treasury, need())); s.treasury -= c; b.cash += c; b.shut = undefined; return T.motionYes; } for (const id of Object.keys(b.dep)) { b.dep[id]! *= 0.6; const a = this.ag(id); if (a) s.setEmotion(a, "sadness", 0.6); } return T.motionNo; } };
  }
  god(ev: "bank_run" | "debt_relief") {
    const s = this.s; if (ev === "bank_run") { if (this.bank && this.deposits() > 1) this.panic(true); else { const L = this.loans.filter((l) => l.from !== "bank").sort((p, q) => q.left - p.left), a = L[0] && this.ag(L[0].to); if (a) this.bankrupt(a); else s.addChron("event", T.badCoins, [], 0); } return; }
    for (const l of [...this.loans]) { const a = this.ag(l.to); if (a) { s.life.addJoy(a, 0.12); s.setEmotion(a, "joy", 0.9); } if (l.from === "bank") this.bank!.cash += l.left; else { const f = this.ag(l.from); if (f) f.coins += l.left; } this.drop(l); } if (this.bank) this.bank.shut = undefined; s.addChron("festival", T.jubilee, [], 0);
  }
  notes(a: Agent): string[] {
    const id = a.info.id, b = this.bank, out: string[] = []; for (const l of this.loans) if (l.to === id) out.push(T.noteOwes(Math.ceil(l.left), l.from === "bank" ? T.theBank : this.ag(l.from)?.info.name ?? "", T.why[l.why])); const lent = this.loans.filter((l) => l.from === id); if (lent.length) out.push(T.noteLent(Math.round(lent.reduce((n, l) => n + l.left, 0)), lent.length)); if (b?.dep[id]) out.push(T.noteSaved(Math.round(b.dep[id]!))); const q = b?.shares[id]; if (q && q.ship + q.mine) out.push(T.noteShares(q.ship, q.mine)); return out;
  }
  view(): LendingView | undefined { const b = this.bank; if (!this.loans.length && !b && !this.done) return undefined; return { loans: this.loans.length, sum: Math.round(this.loans.reduce((n, l) => n + l.left, 0)), late: this.loans.filter((l) => l.late).length, broke: this.broke, ...(b ? { bank: { cash: Math.round(b.cash), saved: Math.round(this.deposits()), savers: Object.keys(b.dep).length, shares: Object.values(b.shares).reduce((n, q) => n + q.ship + q.mine, 0), paid: Math.round(b.paid), ...(b.shut ? { shut: Math.max(1, b.shut - this.s.dayAbs()) } : {}) } } : {}) }; }
}
