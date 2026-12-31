// [Law] What becomes of quarrels, and what the village court does about those who come back (server/recht.ts, class Recht, sim.recht).
//  • Everybody who cannot stand somebody is a "quarrel" here: who it is, when the two last met and how constantly they meet (heat).
//    Out of sight for RECHT.fade days, and the ill will slowly fades. Constantly in each other's way, and it grows.
//  • Relatives of either side step in and try to settle it. That can fail, and it can draw them into the quarrel.
//  • The court punishes harder every time: RECHT.fine × the usual fine, then the pillory, then several mornings of it, in the end
//    the council votes on banishment (gate "banish" in reife.ts: small young villages keep their people). A year without
//    an offence wipes one off the record.
//  • A verdict does something to the quarrel behind it: it settles it or makes it worse. Two fines are all a feud gets: whoever
//    stands there a third time goes to the cells (RECHT.cell days) to cool off. Afterwards they make it up, or the court keeps them apart.
import { C } from "./text/chronist.ts";
import type { Agent, Sim } from "./sim.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/recht.ts";
type Task = NonNullable<Agent["task"]>;

export const RECHT = {
  /** ill will below this counts as a quarrel */
  hostile: -0.12,
  /** tiles within which two people are in each other's way; minutes between two looks */
  near: 2.5, look: 30,
  /** days without meeting until it begins to fade, and how much of it goes per day */
  fade: 12, perDay: 0.006, feudPerDay: 0.012,
  /** days between two attempts of the family */
  mediate: 12,
  /** factor of the usual fine for the 1st, 2nd, 3rd, 4th … offence; mornings in the pillory */
  fine: [1, 1.5, 2.5, 4], mornings: [0, 1, 2, 3],
  /** from this offence on the council is asked for banishment */
  banish: 4,
  /** days without an offence that wipe one off the record */
  forget: 360,
  /** days the court keeps two people apart */
  apart: 60,
  /** a feud may be fined this often; after that days in the cells, longer every time */
  fined: 2, cell: [3, 5, 8],
};
const sig = (x: number) => 1 / (1 + Math.exp(-x));
export interface Quarrel {
  /** day of the last meeting */ last: number;
  /** 0..1 how constantly they meet */ heat: number;
  /** day the family last tried */ tried?: number;
  /** times this feud stood before the court, and when last */ courts?: number; courtDay?: number;
  /** day until which they have to stay out of each other's way */ apart?: number;
}
/** in the cells: until (minute), where, the quarrel it is about */
export interface Cell { until: number; at: string; k: string }
export interface RechtSave { v: 1; cells?: Record<string, Cell>; q: Record<string, Quarrel>; off: Record<string, number>; cnt: Record<string, number>; rng?: number }

export class Recht {
  q: Record<string, Quarrel> = {};
  /** day of the last offence, by person (the number of offences is drama.record) */
  off: Record<string, number> = {};
  cnt: Record<string, number> = {};
  /** [Cells] who is locked up, by person */ cells: Record<string, Cell> = {};
  private met = new Map<string, number>(); private nextLook = 0;
  private r = new Rng(1);
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 173 + 59 + Math.floor(this.s.T)); }
  save(): RechtSave { return { v: 1, cells: this.cells, q: this.q, off: this.off, cnt: this.cnt, rng: this.r.state }; }
  load(d?: RechtSave) { this.q = d?.q ?? {}; this.off = d?.off ?? {}; this.cnt = d?.cnt ?? {}; this.cells = d?.cells ?? {}; this.reseed(); if (d?.rng !== undefined) this.r = new Rng(d.rng); }
  private c(k: string) { this.cnt[k] = (this.cnt[k] ?? 0) + 1; }
  private ag(id?: string) { const a = id ? this.s.agents.get(id) : undefined; return a?.alive ? a : undefined; }
  private worst(a: Agent, b: Agent) { return Math.min(a.rel[b.info.id] ?? 0, b.rel[a.info.id] ?? 0); }
  private add(a: Agent, b: Agent, d: number) { this.s.setRel(a, b, (a.rel[b.info.id] ?? 0) + d); this.s.setRel(b, a, (b.rel[a.info.id] ?? 0) + d); }
  private feud(k: string) { return this.s.drama.feuds[k]; }
  private entry(k: string) { return (this.q[k] ??= { last: this.s.dayAbs(), heat: 0 }); }
  /** the court has ordered them to stay out of each other's way */
  apart(a: Agent, b: Agent) { return (this.q[this.s.pair(a, b)]?.apart ?? -1) > this.s.dayAbs(); }

  // ------------------------------------------------------------ who meets whom
  /** every half hour: which of the quarrelling people are close to each other right now */
  step() {
    const s = this.s; if (s.T < this.nextLook) return; this.nextLook = s.T + RECHT.look;
    for (const k of Object.keys(this.q)) {
      const [x, y] = k.split("+"), a = this.ag(x), b = this.ag(y); if (!a || !b || a.inside !== b.inside || a.task?.kind === "sleep" || b.task?.kind === "sleep") continue;
      if (a.inside ? !a.inside.startsWith("@") : Math.hypot(a.x - b.x, a.y - b.y) <= RECHT.near) this.met.set(k, (this.met.get(k) ?? 0) + 1);
    }
  }

  daily() {
    const s = this.s, d = s.dayAbs();
    for (const a of s.living()) if (s.age(a) >= 12) for (const [id, v] of Object.entries(a.rel)) if (v < RECHT.hostile) { const b = this.ag(id); if (b && s.age(b) >= 12) this.entry(s.pair(a, b)); }
    for (const k of Object.keys(s.drama.feuds)) this.entry(k);
    for (const [k, q] of Object.entries(this.q)) {
      const [x, y] = k.split("+"), a = this.ag(x), b = this.ag(y); if (!a || !b) { delete this.q[k]; continue; }
      const met = this.met.get(k) ?? 0; if (met) q.last = d;
      q.heat = Math.round((q.heat * 0.9 + Math.min(1, met / 3) * 0.1) * 1000) / 1000;
      if (q.courts && d - (q.courtDay ?? d) > RECHT.forget) { q.courts--; q.courtDay = d; }
      const f = this.feud(k); if (!f && this.worst(a, b) >= RECHT.hostile) { if (!q.courts && !(q.apart && q.apart > d)) delete this.q[k]; continue; }
      if (d - q.last >= RECHT.fade) this.fade(a, b, k);
      else if (q.heat > 0.5 && !this.apart(a, b)) this.rub(a, b, q);
      if (this.q[k]) this.family(a, b, k, q, d);
    }
    this.met.clear(); this.release();
    const rec = s.drama.record;
    for (const id of Object.keys(rec)) { if (!this.ag(id)) { delete rec[id]; delete this.off[id]; continue; } this.off[id] ??= d; if (d - this.off[id]! > RECHT.forget) { this.off[id] = d; if (--rec[id]! <= 0) { delete rec[id]; delete this.off[id]; } } }
  }
  /** they have not met for a while: it loses its sting */
  private fade(a: Agent, b: Agent, k: string) {
    const s = this.s, f = this.feud(k); this.c("faded");
    for (const [x, y] of [[a, b], [b, a]] as const) { const v = x.rel[y.info.id] ?? 0; if (v < 0) s.setRel(x, y, Math.min(0, v + RECHT.perDay * (1.3 - x.info.temperament.stubbornness * 0.6))); }
    if (f) f.g = Math.max(0, f.g - RECHT.feudPerDay); // drama.ts ends the feud when nothing is left of it
    else if (this.worst(a, b) >= RECHT.hostile) for (const [x, y] of [[a, b], [b, a]] as const) s.remember(x, T.fadedMem(y.info.name));
  }
  /** what it is about: the feud remembers it */
  private why(a: Agent, b: Agent): string { return this.feud(this.s.pair(a, b))?.why ?? this.s.chronist.cause(a, b); }
  /** in each other's way day after day */
  private rub(a: Agent, b: Agent, q: Quarrel) {
    const st = (a.info.temperament.stubbornness + b.info.temperament.stubbornness) / 2; if (!this.r.chance(q.heat * (0.05 + 0.12 * st))) return;
    this.c("rubbed"); this.add(a, b, -0.03); this.s.drama.onDispute(a, b, 0.5);
    this.s.story(`reibung:${this.s.pair(a, b)}`, 40, "conflict", this.s.chronist.say("rub", C.rub(a.info.name, b.info.name, this.why(a, b))), [a.info.id, b.info.id], 0);
  }

  // ------------------------------------------------------------ the family steps in
  private family(a: Agent, b: Agent, k: string, q: Quarrel, d: number) {
    const s = this.s, r = this.r, f = this.feud(k); if ((f?.st ?? 0) < 1 && this.worst(a, b) > -0.25) return;
    if (d - (q.tried ?? -999) < RECHT.mediate || !r.chance(0.2)) return;
    const kin = (m: Agent) => { const ra = s.related(m, a) || m.spouse === a.info.id, rb = s.related(m, b) || m.spouse === b.info.id; return ra || rb ? (m.rel[a.info.id] ?? 0) + (m.rel[b.info.id] ?? 0) + (ra && rb ? 0.5 : 0) : -9; };
    const m = s.living().filter((x) => x !== a && x !== b && s.age(x) >= 16 && (x.rel[a.info.id] ?? 0) > -0.2 && (x.rel[b.info.id] ?? 0) > -0.2 && kin(x) > 0).sort((x, y) => kin(y) - kin(x) || (x.info.id < y.info.id ? -1 : 1))[0];
    if (!m) return;
    q.tried = d; this.c("mediated");
    const t = (x: Agent) => x.info.conscience - x.info.temperament.stubbornness, likes = ((a.rel[m.info.id] ?? 0) + (b.rel[m.info.id] ?? 0)) / 2, ids = [m.info.id, a.info.id, b.info.id];
    if (r.chance(sig(0.2 + t(a) + t(b) + likes * 1.5 + m.info.temperament.sociability * 0.5 - (f?.g ?? 0) * 2))) {
      this.c("mediated_ok"); this.add(a, b, 0.18); s.drama.addRep(m, 0.04);
      if (f && f.st >= 2 && f.g < 0.55) { s.drama.reconcile(a, b, "family", m); return; }
      if (f) { f.g = Math.max(0, f.g - 0.25); f.st = Math.min(f.st, f.g < 0.42 ? 1 : 2); }
      s.story(`familie_schlichtet:${k}`, 25, "misc", s.chronist.say("calmed", C.calmed(m.info.name, a.info.name, b.info.name, this.why(a, b))), ids, 0); return;
    }
    s.story(`familie_scheitert:${k}`, 40, "conflict", s.chronist.say("inVain", C.inVain(m.info.name, a.info.name, b.info.name, this.why(a, b))), ids, 0);
    if (r.chance(0.2)) { const o = kin(m) && (m.rel[a.info.id] ?? 0) < (m.rel[b.info.id] ?? 0) ? a : b; this.c("drawn_in"); s.setRel(m, o, (m.rel[o.info.id] ?? 0) - 0.12); s.setRel(o, m, (o.rel[m.info.id] ?? 0) - 0.12); s.drama.onDispute(o, m, 0.5); }
  }

  // ------------------------------------------------------------ the court
  /** an offence goes on the record; returns how many there are now */
  offence(a: Agent): number { this.off[a.info.id] = this.s.dayAbs(); return (this.s.drama.record[a.info.id] = (this.s.drama.record[a.info.id] ?? 0) + 1); }
  factor(n: number) { return RECHT.fine[clamp(n, 1, RECHT.fine.length) - 1]!; }
  /** is banishment on the table? */
  mayBanish(a: Agent, n: number) { return n >= RECHT.banish && this.s.age(a) >= 16 && this.s.reife.open("banish"); }
  /** harder every time: fine, pillory, compensation for the victim. Returns the sentence as text. */
  sentence(a: Agent, base: number, n: number, victim?: Agent): string {
    const s = this.s, fine = Math.round(base * this.factor(n)), paid = Math.max(0, Math.floor(Math.min(a.coins, fine))), days = RECHT.mornings[clamp(n, 1, RECHT.mornings.length) - 1]!;
    a.coins -= paid; const back = victim ? Math.round(paid / 2) : 0; if (victim) victim.coins += back; s.treasury += paid - back;
    s.drama.addRep(a, -0.05 * n); if (days) s.drama.pillory(a, days);
    if (this.mayBanish(a, n)) s.drama.motion({ kind: "banish", subject: a.info.id, prio: 5 });
    this.c(`sentence${Math.min(n, 4)}`);
    return T.sentence(a.info.name, n, paid, days, this.mayBanish(a, n));
  }
  /** what the verdict does to the quarrel behind it: n = which offence it was, guilty = whether they really did it */
  aftermath(a: Agent, victim: Agent | undefined, n: number, guilty = true) {
    const s = this.s, r = this.r; if (!victim || victim === a || !victim.alive || !a.alive) return;
    const k = s.pair(a, victim), hard = Math.min(n, 4) / 4, ta = a.info, tv = victim.info, ids = [a.info.id, tv.id]; this.entry(k);
    const content = r.chance(clamp(0.35 + 0.35 * hard + tv.conscience * 0.2 - tv.temperament.stubbornness * 0.3, 0.05, 0.95));
    const bitter = r.chance(clamp(0.1 + 0.3 * hard - ta.conscience * 0.35 + ta.temperament.stubbornness * 0.35 + (guilty ? 0 : 0.5), 0.03, 0.97));
    if (content) s.setRel(victim, a, (victim.rel[ta.id] ?? 0) + 0.15); else s.setRel(victim, a, (victim.rel[ta.id] ?? 0) - 0.1);
    const f = this.feud(k);
    if (content && !bitter) {
      this.c("settled"); if (f) f.g = Math.max(0, f.g - 0.35);
      if (f && f.st >= 2) s.drama.reconcile(a, victim, "court"); else s.story(`urteil:${k}`, 20, "misc", T.settled(ta.name, tv.name), ids, 0);
    } else if (bitter) {
      this.c("worse"); s.setRel(a, victim, (a.rel[tv.id] ?? 0) - 0.2); s.setEmotion(a, "anger", 0.7); s.drama.onDispute(a, victim, 1 + hard, T.why);
      s.story(`urteil:${k}`, 20, "conflict", T.worse(ta.name, tv.name), ids, 0);
    }
  }
  /** a feud stands before the court (drama.ts): both pay more every time; it ends or gets worse, in the end they are kept apart */
  feudVerdict(a: Agent, b: Agent, judge: Agent): string {
    const s = this.s, k = s.pair(a, b), q = this.entry(k), f = this.feud(k), w = this.why(a, b), n = q.courts = (q.courts ?? 0) + 1; q.courtDay = s.dayAbs();
    if (n > RECHT.fined && this.lockUp(a, b, k, n)) return T.cells(a.info.name, b.info.name, n, this.cellDays(n), T.where(s.bById.get(this.cells[a.info.id]!.at)?.name ?? ""));
    const fine = Math.round(5 * this.factor(n) * (n > 2 ? 1.6 : 1)), m = (g: (x: Agent) => number) => (g(a) + g(b)) / 2;
    for (const p of [a, b]) { const paid = Math.min(p.coins, fine); p.coins -= paid; s.treasury += paid; s.drama.addRep(p, -0.05 * n); s.setEmotion(p, "shame", 0.5); }
    if (f) { f.fights = 0; f.court = false; f.again = true; }
    const p = clamp(0.55 + m((x) => x.info.conscience) * 0.35 - m((x) => x.info.temperament.stubbornness) * 0.5 + m((x) => x.rel[judge.info.id] ?? 0) * 0.3 + s.drama.repOf(judge) * 0.1 - (n - 1) * 0.08, 0.1, 0.9);
    let out: "peace" | "worse" | "apart";
    if (this.r.chance(p)) { out = "peace"; this.c("feud_settled"); s.drama.reconcile(a, b, "court"); }
    else if (n >= 3) { out = "apart"; this.c("feud_apart"); q.apart = s.dayAbs() + RECHT.apart; if (f) { f.g = 0.4; f.st = 2; } for (const [x, y] of [[a, b], [b, a]] as const) s.remember(x, T.apartMem(y.info.name)); }
    else { out = "worse"; this.c("feud_worse"); this.add(a, b, -0.15); if (f) { f.g = 0.62; f.st = 2; } }
    const say = (key: string, L: string[]) => s.chronist.say(key, L); // [Wording]
    return `${say(n === 1 ? "trial" : "trialAgain", C.trial(a.info.name, b.info.name, C.coins(fine), n, w))} ${out === "apart" ? say("courtApart", C.apart(RECHT.apart)) : say(`court:${out}`, C[out])}`;
  }

  // ------------------------------------------------------------ the cells
  private cellDays(n: number) { return RECHT.cell[clamp(n - RECHT.fined, 1, RECHT.cell.length) - 1]!; }
  /** two doors side by side: under the town hall, before that in the watch room or the cellar of the inn. Nobody under 16, nobody who is ill. */
  private lockUp(a: Agent, b: Agent, k: string, n: number): boolean {
    const s = this.s, at = (s.buildings.find((x) => x.kind === "rathaus" && x.construction === undefined) ?? s.wache.room() /* [Watch room] */ ?? s.buildings.find((x) => x.kind === "tavern"))?.id;
    if (!at || [a, b].some((x) => s.age(x) < 16 || s.krank.of(x) || x.inside?.startsWith("@"))) return false;
    const until = s.T + this.cellDays(n) * 1440, f = this.feud(k); this.c("cells"); this.entry(k).apart = s.dayAbs() + this.cellDays(n) + 1; if (f) { f.g = 0.4; f.st = 2; f.fights = 0; f.court = false; f.again = true; }
    for (const [x, y] of [[a, b], [b, a]] as const) { this.cells[x.info.id] = { until, at, k }; s.setEmotion(x, "anger", 0.7); s.remember(x, T.cellMem(y.info.name)); if (x.convId !== undefined) s.endConv(x.convId); if (x.task?.kind !== "court") x.task = undefined; }
    return true;
  }
  /** is one of the two in the cells? */
  celled(a: Agent, b: Agent) { return !!(this.cells[a.info.id] || this.cells[b.info.id]); }
  /** behind the door: no other module can call them away (sim.assign) */
  held(a: Agent, t: Task) { const c = this.cells[a.info.id]; return !!c && a.inside === c.at && t.kind !== "zelle" && a.alive; }
  /** sim.decide: sleeping, eating and thinking it over */
  preDecide(a: Agent): boolean {
    const c = this.cells[a.info.id]; if (!c) return false; const s = this.s, b = s.bById.get(c.at); if (s.T >= c.until) { this.release(); return false; } if (!b || s.krank.of(a)) { this.free(a.info.id); return false; }
    const h = s.hour(), night = h >= 21 || h < 6, hungry = a.needs.hunger > 0.5, other = this.other(c.k, a.info.id);
    s.assign(a, { kind: "zelle", activity: night ? "sleeping" : hungry ? "eating" : "idle", duration: Math.max(5, Math.min(c.until - s.T, night ? ((30 - h) % 24) * 60 : hungry ? 30 : 120)), intentWalk: T.cellWalk, intentDo: night ? T.cellNight : hungry ? T.cellEat : this.r.pick(T.cellDo(other?.info.name ?? "")), dest: b.door, enter: b.id, noTalk: true, ...(hungry && !night ? { onDone: (x: Agent) => s.eat(x) } : {}) }); return true;
  }
  private other(k: string, id: string) { const [x, y] = k.split("+"); return this.ag(x === id ? y : x); }
  private free(id: string) { const c = this.cells[id], a = this.ag(id); delete this.cells[id]; if (a && a.inside === c?.at) { a.task = undefined; a.mood = Math.max(a.mood, -0.2); } }
  /** the doors open: some days behind the same wall take the heat out of it */
  private release() {
    const s = this.s; const done = new Set<string>(); for (const [id, c] of Object.entries(this.cells)) { if (!this.ag(id)) { delete this.cells[id]; continue; } if (s.T >= c.until) { this.free(id); done.add(c.k); } }
    for (const k of done) {
      const [x, y] = k.split("+"), a = this.ag(x), b = this.ag(y); if (!a || !b) continue; const f = this.feud(k), st = (a.info.temperament.stubbornness + b.info.temperament.stubbornness) / 2, ids = [a.info.id, b.info.id];
      this.add(a, b, 0.2); if (f) f.g = Math.max(0, f.g - 0.2); for (const p of [a, b]) s.setEmotion(p, "shame", 0.4);
      if (this.r.chance(clamp(0.75 - st * 0.5, 0.2, 0.75))) { this.c("cells_peace"); s.addChron("misc", T.freePeace(a.info.name, b.info.name), ids, 0); if (f) { f.st = 1; /* told already */ s.drama.reconcile(a, b, "court"); } }
      else { this.c("feud_apart"); this.entry(k).apart = s.dayAbs() + RECHT.apart; for (const [p, o] of [[a, b], [b, a]] as const) s.remember(p, T.apartMem(o.info.name)); s.addChron("misc", T.freeApart(a.info.name, b.info.name, RECHT.apart), ids, 0); }
    }
  }

  /** person panel */
  notes(a: Agent): string[] {
    const d = this.s.dayAbs(), out: string[] = [], c = this.cells[a.info.id]; if (c) out.push(T.cellNote(Math.max(1, Math.ceil((c.until - this.s.T) / 1440))));
    for (const [k, q] of Object.entries(this.q)) { if ((q.apart ?? -1) <= d) continue; const [x, y] = k.split("+"); if (x !== a.info.id && y !== a.info.id) continue; const o = this.ag(x === a.info.id ? y : x); if (o) out.push(T.apartNote(o.info.name, q.apart! - d)); }
    return out;
  }
}
