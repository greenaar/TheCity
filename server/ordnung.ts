// [Order] Crime beyond petty theft and the watch that looks into it (server/ordnung.ts, class Ordnung, sim.ordnung).
//  • Every undiscovered theft (drama.ts) and every poached animal opens a case. The watch collects clues; they point to the right
//    person more often than not. With enough clues somebody stands before the court.
//  • The court can be wrong. Whoever was convicted without guilt remembers it, and the truth may still come out years later.
//    While the gate "poaching" is closed (reife.ts) nobody poaches and the watch only accuses when it is sure.
//  • A robber band (gate "robbers") lives off the trade roads: carts, caravans and riders. The council may send a posse. Nobody dies.
import type { OrderView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/ordnung.ts";

export const ORDNUNG = { clues: 3, cold: 70, right: 0.5, truth: 0.008, posse: 60, bandLife: 130, pause: 150, back: 25 };
type Kind = "theft" | "poaching";
interface Case { id: number; kind: Kind; culprit: string; victim?: string; day: number; clues: Record<string, number> }
interface Wrong { who: string; culprit: string; kind: Kind; day: number; by: string }
export interface Band { force: number; since: number; loot: number; known: boolean }
export interface OrdnungSave { v: 1; cases: Case[]; next: number; wrong: Wrong[]; band?: Band; lastBand: number; asked: number; solved: number; errors: number; cleared: number }

export class Ordnung {
  cases: Case[] = []; wrong: Wrong[] = []; band?: Band; solved = 0; errors = 0; cleared = 0;
  private next = 1; private lastBand = -999; private asked = -999;
  private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 167 + 41 + Math.floor(this.s.T)); }
  save(): OrdnungSave { return { v: 1, cases: this.cases, next: this.next, wrong: this.wrong, band: this.band, lastBand: this.lastBand, asked: this.asked, solved: this.solved, errors: this.errors, cleared: this.cleared }; }
  load(d?: OrdnungSave) { this.cases = d?.cases ?? []; this.next = d?.next ?? 1; this.wrong = d?.wrong ?? []; this.band = d?.band; this.lastBand = d?.lastBand ?? -999; this.asked = d?.asked ?? -999; this.solved = d?.solved ?? 0; this.errors = d?.errors ?? 0; this.cleared = d?.cleared ?? 0; this.reseed(); }
  private ag(id?: string) { const a = id ? this.s.agents.get(id) : undefined; return a?.alive ? a : undefined; }
  private watch() { return this.s.living().filter((a) => a.info.job === "watchman"); }
  private suspects() { return this.s.living().filter((a) => this.s.age(a) >= 14 && a.info.job !== "priest" && !this.s.entw.isVisitor(a)); }

  /** drama.ts: a theft nobody saw */
  open(kind: Kind, culprit: Agent, victim?: Agent) { this.cases.push({ id: this.next++, kind, culprit: culprit.info.id, ...(victim ? { victim: victim.info.id } : {}), day: this.s.dayAbs(), clues: {} }); if (this.cases.length > 12) this.cases.shift(); }

  daily() {
    const d = this.s.dayAbs(); this.register();
    this.poachers(); this.robbers(d); this.truth();
    for (const c of [...this.cases]) { if (!this.ag(c.culprit) || d - c.day > ORDNUNG.cold) { this.drop(c); continue; } this.investigate(c); }
  }
  private drop(c: Case) { this.cases.splice(this.cases.indexOf(c), 1); }
  private poachers() {
    const s = this.s, r = this.r, lv = s.reife.level("poaching"); if (!r.chance(0.03 * lv)) return;
    const L = this.suspects().filter((a) => a.coins < 25 && a.info.job !== "watchman" && a.info.conscience < 0.65 && !s.krank.of(a)); if (!L.length) return;
    const a = r.weighted(L, (x) => 0.1 + (1 - x.info.conscience) + x.needs.hunger); s.economy.add("fleisch", 8, "wilderei"); a.coins += r.int(2, 6); a.numbness = clamp(a.numbness + 0.05);
    this.open("poaching", a); s.story("wilderei", 20, "conflict", T.poached, [], 0);
  }
  private investigate(c: Case) {
    const s = this.s, r = this.r, w = this.watch(), who = w.length ? r.pick(w) : undefined; if (!r.chance(who ? 0.3 : 0.06)) return;
    const sure = !s.reife.open("poaching"), right = r.chance(sure ? 0.97 : ORDNUNG.right + 0.2 * (who?.life?.skill ?? 0));
    let id = c.culprit;
    if (!right) { // suspicion falls on the poor, on those with a bad name and on whom the watch does not like
      const L = this.suspects().filter((a) => a.info.id !== c.culprit && a !== who && a.info.id !== c.victim); if (!L.length) return;
      const had = L.find((a) => c.clues[a.info.id]); // once a rumour has a name it sticks
      id = had && r.chance(0.9) ? had.info.id : r.weighted(L, (a) => 0.05 + Math.max(0, -s.drama.repOf(a)) * 3 + (a.coins < 10 ? 0.6 : 0) + Math.max(0, -(who?.rel[a.info.id] ?? 0))).info.id;
    }
    const n = c.clues[id] = (c.clues[id] ?? 0) + 1, a = this.ag(id);
    if (n >= ORDNUNG.clues && a) this.trial(c, a, who);
  }
  private trial(c: Case, a: Agent, who?: Agent) {
    const s = this.s, guilty = a.info.id === c.culprit, v = this.ag(c.victim); this.drop(c);
    const head = this.suspects().filter((x) => x !== a && x !== who && s.age(x) > 40).sort((p, q) => s.drama.repOf(q) - s.drama.repOf(p))[0], judge = head ?? s.living().find((x) => x.info.job === "priest"); if (!judge) return;
    // a good name helps, whether it is deserved or not
    const p = clamp((guilty ? 0.85 : 0.6) - s.drama.repOf(a) * 0.35 - (judge.rel[a.info.id] ?? 0) * 0.3 - (guilty ? 0 : judge.info.conscience * 0.2), 0.1, 0.95), ids = [a.info.id, judge.info.id, ...(who ? [who.info.id] : [])];
    if (!this.r.chance(p)) { s.addChron("conflict", T.acquitted(a.info.name, judge.info.name, T.kind[c.kind]), ids, 0); s.drama.addRep(a, -0.03); if (who) s.setRel(a, who, (a.rel[who.info.id] ?? 0) - 0.15); return; }
    const n = s.recht.offence(a), base = this.r.int(8, 18); // [Law] harder every time
    if (n < 2) { const fine = Math.min(a.coins, base); a.coins -= fine; if (v) v.coins += fine; else s.treasury += fine; s.addChron("conflict", T.convicted(a.info.name, judge.info.name, T.kind[c.kind], Math.round(fine)), ids, 0); }
    else s.addChron("conflict", T.again(judge.info.name, T.kind[c.kind], s.recht.sentence(a, base, n, v)), ids, 0);
    s.drama.addRep(a, -0.2); s.setEmotion(a, guilty ? "shame" : "anger", 0.8); s.recht.aftermath(a, v, n, guilty);
    s.drama.secrets = s.drama.secrets.filter((x) => !(guilty && c.kind === "theft" && x.thief === c.culprit && x.victim === c.victim));
    if (guilty) { this.solved++; if (who) s.drama.addRep(who, 0.04); return; }
    this.errors++; a.info.conscience = clamp(a.info.conscience - 0.02, 0.05, 0.98); s.remember(a, T.innocentMem(T.kind[c.kind]));
    for (const x of [judge, who]) if (x) s.setRel(a, x, (a.rel[x.info.id] ?? 0) - 0.35);
    this.wrong.push({ who: a.info.id, culprit: c.culprit, kind: c.kind, day: s.dayAbs(), by: judge.info.id });
  }
  /** a wrong verdict may come to light long after */
  private truth() {
    const s = this.s;
    for (const w of [...this.wrong]) {
      const a = this.ag(w.who); if (!a) { this.wrong.splice(this.wrong.indexOf(w), 1); continue; }
      const c = this.ag(w.culprit); if (s.dayAbs() - w.day < 15 || !this.r.chance(ORDNUNG.truth * (c ? 0.5 + c.info.conscience : 0.4))) continue;
      this.wrong.splice(this.wrong.indexOf(w), 1); this.cleared++; if (s.drama.record[w.who]) s.drama.record[w.who]!--; const pay = Math.min(s.treasury, 25); s.treasury -= pay; a.coins += pay; s.drama.addRep(a, 0.35); s.setEmotion(a, "joy", 0.7); s.remember(a, T.clearedMem);
      if (c) { s.drama.addRep(c, -0.3); s.setEmotion(c, "shame", 0.8); const j = this.ag(w.by); if (j) s.drama.addRep(j, -0.08); }
      s.addChron("event", T.cleared(a.info.name, c?.info.name, T.kind[w.kind]), [a.info.id, ...(c ? [c.info.id] : [])], 0);
    }
  }

  // ------------------------------------------------------------ robbers
  /** how likely a cart, a caravan or a rider is held up */
  danger() { return this.band ? clamp(0.05 + this.band.force * 0.025, 0, 0.3) : 0; }
  private seen() { const b = this.band; if (b && !b.known) { b.known = true; this.s.addChron("event", T.band, [], 0); } }
  /** nachbarn.ts: our own cart */
  holdUp(worth: number): boolean { const b = this.band; if (!b || !this.r.chance(this.danger())) return false; b.loot += worth * 0.5; b.force += 0.3; this.seen(); return true; }
  /** entwicklung.ts: a caravan on its way home */
  onCaravan(v: { town?: string; taler: number }) { const s = this.s, b = this.band; if (!b || !this.r.chance(this.danger())) return; this.seen(); b.loot += Math.min(120, v.taler * 0.3); const t = s.nachbarn.town(v.town); if (t) s.nachbarn.feel(t, -0.06); s.addChron("conflict", T.caravan(t?.name), [], 0); }
  /** pferde.ts: riders on their way back */
  onRiders(L: Agent[], town: string) { const s = this.s, b = this.band; if (!b || !this.r.chance(this.danger())) return; this.seen(); for (const a of L) { const n = Math.round(a.coins * 0.3); a.coins -= n; b.loot += n; s.setEmotion(a, "fear", 0.6); s.remember(a, T.riderMem); } s.addChron("conflict", T.riders(L.map((a) => a.info.name), town), L.map((a) => a.info.id), 0); }
  /** drama.ts: somebody was banished */
  onBanished(a: Agent) { const b = this.band; if (b && a.info.conscience < 0.5) { b.force++; this.s.addChron("misc", T.joins(a.info.name), [a.info.id], 0); } }
  raise(force: number) { this.band = { force, since: this.s.dayAbs(), loot: 0, known: false }; }
  /** god mode: at any time, whatever the gate says */
  god(ev: "robbers" | "robbers_gone") { if (ev === "robbers") { if (!this.band) this.raise(3); this.seen(); } else if (this.band) { this.gone(); this.s.addChron("event", T.movedOn, [], 0); } }
  private robbers(d: number) {
    const s = this.s, r = this.r, lv = s.reife.level("robbers"), b = this.band;
    if (!b) { if (lv > 0 && d - this.lastBand > ORDNUNG.pause && r.chance(0.01 * lv)) this.raise(2 + 4 * lv); return; }
    if (d - b.since > ORDNUNG.bandLife) { this.gone(); if (b.known) s.addChron("event", T.movedOn, [], 0); return; }
    if (b.known && d - this.asked > ORDNUNG.back && s.treasury >= ORDNUNG.posse + 60 && !s.drama.hasMotion("raub_zug")) { this.asked = d; s.drama.motion({ kind: "ext", ext: "raub_zug", prio: 5 }); }
  }
  private gone() { this.band = undefined; this.lastBand = this.s.dayAbs(); }
  private posse(): string {
    const s = this.s, b = this.band; if (!b) return T.nobody; if (s.treasury < ORDNUNG.posse) return T.poor; s.treasury -= ORDNUNG.posse;
    const brave = (a: Agent) => (1 - a.info.temperament.anxiety) + (["watchman", "hunter", "explorer", "smith", "woodcutter"].includes(a.info.job) ? 0.7 : 0);
    const L = this.suspects().filter((a) => s.age(a) >= 18 && s.age(a) < 55 && !s.krank.of(a) && a.inside !== "@away").sort((p, q) => brave(q) - brave(p)).slice(0, 8), power = L.reduce((n, a) => n + brave(a), 0), names = L.slice(0, 2).map((a) => a.info.name), ids = L.slice(0, 3).map((a) => a.info.id);
    if (this.r.chance(power / (power + b.force * 1.3))) {
      const back = Math.round(b.loot * 0.6); s.treasury += back; for (const a of L) { s.drama.addRep(a, 0.08); s.life.addJoy(a, 0.05); a.coins += 3; } this.gone();
      s.addChron("event", T.won(names, back), ids, 0); return T.wonShort;
    }
    b.force = Math.max(1, b.force - 1.5); for (const a of L.slice(0, 3)) { a.needs.energy = 0.15; a.mood = Math.max(-1, a.mood - 0.3); s.setEmotion(a, "fear", 0.6); }
    s.addChron("conflict", T.lost(names), ids, 0); return T.lostShort;
  }
  private register() {
    const s = this.s; if (this.registered || !s.drama?.extMotions) return; this.registered = true;
    s.drama.extMotions.raub_zug = { text: () => T.motion(ORDNUNG.posse), lean: (a: Agent) => 0.3 - a.info.temperament.anxiety * 0.5 + (a.beliefs.Obrigkeit ?? 0) * 0.3 + (a.info.job === "merchant" ? 0.7 : 0), apply: (_q: unknown, pass: boolean): string => pass ? this.posse() : T.no };
  }
  view(): OrderView { return { cases: this.cases.length, solved: this.solved, cleared: this.cleared, ...(this.band?.known ? { band: Math.round(this.band.force) } : {}) }; }
}
