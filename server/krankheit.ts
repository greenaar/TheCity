// [Illness] Illness passes from person to person (server/krankheit.ts, class Krankheit, sim.krank).
//  • Mild: a cold (cold months) and an upset stomach (summer, passed on at the well). Possible from the first day, nobody dies of it.
//  • Serious: fever and pestilence. Only in a town of SERIOUS.people inhabitants or more after SERIOUS.day days; the more people live
//    together, the likelier it breaks out. Fate, the god button and miracles obey the same rule: before that they bring a wave of colds.
//  • It spreads in the household, at work, among friends, at the inn and at the well. Whoever has had it is immune for a while.
//  • The sick rest at home. Healers visit them: they recover faster and die less often. From three serious cases on the council votes on a quarantine.
//  • `sim.plagueUntil` stays as the sign "a serious illness is in the village" that other modules read; this module keeps it up to date.
import { MINUTES_PER_DAY as DAY, type HealthView, type IllnessKind } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/krankheit.ts";
type Task = NonNullable<Agent["task"]>;

export const SERIOUS = { people: 80, day: 120, chance: 0.0012, power: 1.6, pause: 150 };
/** days ill, daily chance to pass it on to one person in the house, daily risk of dying in the prime of life, days immune afterwards */
export const ILLNESS: Record<IllnessKind, { days: [number, number]; beta: number; death: number; immune: number; energy: number }> = {
  cold: { days: [3, 6], beta: 0.075, death: 0, immune: 60, energy: 0.6 },
  stomach: { days: [2, 4], beta: 0.08, death: 0, immune: 40, energy: 0.5 },
  fever: { days: [8, 13], beta: 0.052, death: 0.008, immune: 720, energy: 0.3 },
  plague: { days: [6, 10], beta: 0.075, death: 0.035, immune: 1440, energy: 0.2 },
};
export const isSerious = (k: IllnessKind) => ILLNESS[k].death > 0;
interface Case { k: IllnessKind; since: number; until: number; care?: number }
export interface KrankSave { v: 1; sick: Record<string, Case>; immune: Record<string, Partial<Record<IllnessKind, number>>>; quarantine: boolean; asked: number; last: number; wave?: { k: IllnessKind; since: number; ill: number; dead: number }; total: Partial<Record<IllnessKind, number>> }

export class Krankheit {
  sick: Record<string, Case> = {};
  private immune: KrankSave["immune"] = {};
  quarantine = false;
  private asked = -999;
  private last = -999;
  private wave?: KrankSave["wave"];
  total: KrankSave["total"] = {};
  private r = new Rng(1);
  private guests = new Set<string>();
  private registered = false;
  private hour = -1;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 53 + 29 + Math.floor(this.s.T)); }
  save(): KrankSave { return { v: 1, sick: this.sick, immune: this.immune, quarantine: this.quarantine, asked: this.asked, last: this.last, wave: this.wave, total: this.total }; }
  load(d?: KrankSave) {
    this.sick = d?.sick ?? {}; this.immune = d?.immune ?? {}; this.quarantine = d?.quarantine ?? false; this.asked = d?.asked ?? -999; this.last = d?.last ?? -999; this.wave = d?.wave; this.total = d?.total ?? {};
    this.guests.clear(); this.reseed();
    if (!d) this.s.plagueUntil = 0; // old saves: the general plague of before has no patients
  }

  // ------------------------------------------------------------ who may fall ill
  private pop() { return this.s.living().filter((a) => !this.s.entw?.isVisitor(a)).length; }
  /** serious illness needs a big town that has existed for a while */
  seriousPossible(): boolean { return this.pop() >= SERIOUS.people && this.s.dayAbs() >= SERIOUS.day && this.s.reife.open("illness"); }
  /** chance per day that a serious illness breaks out */
  seriousRisk(): number { return this.seriousPossible() && this.s.dayAbs() - this.last >= SERIOUS.pause && !this.serious().length ? SERIOUS.chance * (0.4 + 0.6 * this.s.reife.level("illness")) * (this.pop() / SERIOUS.people) ** SERIOUS.power * this.clean() : 0; }
  /** soap, infirmary, water pipes, springs */
  private clean() { return clamp((this.s.entw?.mult("gesund") ?? 1) * this.s.land.health() * (this.s.drama.works("brunnen") ? 0.8 : 1), 0.3, 1.2); }
  private open(a: Agent, k: IllnessKind) {
    return a.alive && !this.sick[a.info.id] && (this.immune[a.info.id]?.[k] ?? 0) <= this.s.T && !this.s.entw?.isVisitor(a) && this.s.seelen.hazardMult(a) > 0;
  }
  of(a: Agent): Case | undefined { return this.sick[a.info.id]; }
  patients(): Agent[] { return Object.keys(this.sick).map((id) => this.s.agents.get(id)).filter((a): a is Agent => !!a?.alive); }
  serious(): Agent[] { return this.patients().filter((a) => isSerious(this.sick[a.info.id]!.k)); }

  infect(a: Agent, k: IllnessKind, force = false): boolean {
    if (isSerious(k) && !force && !this.seriousPossible() && !this.serious().length) return false; // the rule, whoever asks
    if (!this.open(a, k)) return false;
    const s = this.s, I = ILLNESS[k], age = s.age(a);
    this.sick[a.info.id] = { k, since: s.T, until: s.T + this.r.range(I.days[0], I.days[1]) * DAY * (age > 60 || age < 6 ? 1.2 : 1) };
    this.total[k] = (this.total[k] ?? 0) + 1;
    a.needs.energy = Math.min(a.needs.energy, I.energy);
    if (isSerious(k)) { s.setEmotion(a, "fear", 0.6); a.mood = Math.max(-1, a.mood - 0.2); this.wave ??= { k, since: s.T, ill: 0, dead: 0 }; this.wave.ill++; s.plagueUntil = Math.max(s.plagueUntil, s.T + 1.5 * DAY); }
    s.remember(a, T.fell[k]);
    return true;
  }
  /** a serious illness comes to the village; while that is not possible yet: a wave of colds. Returns what came */
  outbreak(k: "fever" | "plague" = "plague", force = false): IllnessKind {
    const s = this.s, real: IllnessKind = force || this.seriousPossible() ? k : "cold";
    // it starts with those who live most crowded
    const c = this.r.shuffle(s.living().filter((a) => s.age(a) >= 3 && this.open(a, real))).sort((p, q) => (s.bById.get(q.info.homeId)?.residents?.length ?? 0) - (s.bById.get(p.info.homeId)?.residents?.length ?? 0));
    const first = c.slice(0, isSerious(real) ? 2 + Math.floor(this.pop() / 100) : Math.max(3, Math.round(this.pop() / 10)));
    for (const a of first) this.infect(a, real, force);
    if (isSerious(real)) this.last = s.dayAbs();
    s.addChron("event", T.outbreak[real](first[0]?.info.name ?? ""), first.slice(0, 3).map((a) => a.info.id), 0);
    return real;
  }
  recover(a: Agent, quiet = false) {
    const c = this.sick[a.info.id]; if (!c) return;
    delete this.sick[a.info.id];
    (this.immune[a.info.id] ??= {})[c.k] = this.s.T + ILLNESS[c.k].immune * DAY;
    a.needs.energy = Math.max(a.needs.energy, 0.7);
    if (isSerious(c.k)) { this.s.setEmotion(a, "joy", 0.6); a.mood = Math.min(1, a.mood + 0.2); if (!quiet) this.s.story(`genesen:${a.info.id}`, 20, "misc", T.recovered(a.info.name, T.name[c.k], !!c.care), [a.info.id], 0); }
  }
  healAll() { for (const a of this.patients()) this.recover(a, true); this.end(); }
  /** a small miracle: the worst is over sooner */
  ease() { for (const c of Object.values(this.sick)) c.until = this.s.T + (c.until - this.s.T) / 2; }
  died(id: string) { if (this.sick[id] && this.wave && isSerious(this.sick[id]!.k)) this.wave.dead++; delete this.sick[id]; delete this.immune[id]; }
  /** risk of dying from the illness today (added to the usual one) */
  hazard(a: Agent): number {
    const c = this.sick[a.info.id]; if (!c || !isSerious(c.k)) return 0;
    const age = this.s.age(a);
    return ILLNESS[c.k].death * (age > 60 ? 3 : age < 6 ? 1.8 : 1) * (c.care ? 0.5 : 1);
  }
  cause(a: Agent): string | undefined { const c = this.sick[a.info.id]; return c && isSerious(c.k) ? T.name[c.k] : undefined; }

  // ------------------------------------------------------------ time
  /** once an hour: who sits at the inn together */
  step() {
    const h = Math.floor(this.s.T / 60); if (h === this.hour) return; this.hour = h;
    if (!Object.keys(this.sick).length) return;
    const inn = this.s.buildings.find((b) => b.kind === "tavern")?.id;
    for (const a of this.s.living()) if (inn && a.inside === inn) this.guests.add(a.info.id);
  }
  daily() {
    const s = this.s, r = this.r, season = s.season(), P = this.pop();
    this.register();
    for (const id of Object.keys(this.sick)) if (!s.agents.get(id)?.alive) this.died(id);
    for (const [id, m] of Object.entries(this.immune)) { for (const k of Object.keys(m) as IllnessKind[]) if (m[k]! <= s.T) delete m[k]; if (!Object.keys(m).length) delete this.immune[id]; }
    for (const a of this.patients()) if (this.sick[a.info.id]!.until <= s.T) this.recover(a);
    this.spread();
    this.guests.clear();
    // new cases out of nowhere
    const some = (k: IllnessKind, p: number) => { if (!r.chance(p)) return; const c = s.living().filter((a) => this.open(a, k) && !(k === "cold" && s.handwerk.warm(a) && r.chance(0.5)) /* [Homes] a good stove */); if (c.length) this.infect(r.pick(c), k); };
    some("cold", P * s.jahr.coldRisk() /* [Seasons] herbs */ * (season === "winter" ? 0.0022 : season === "summer" ? 0.0003 : 0.0011));
    some("stomach", P * (season === "summer" ? 0.0014 : 0.0003) * this.clean() * this.s.wasser.ill(true)); // [Water]
    if (r.chance(this.seriousRisk())) this.outbreak(r.chance(0.7) ? "fever" : "plague");
    // nobody knows about herbs and several are ill: somebody curious or caring takes it up at once (the labour market is slower)
    if (this.patients().length >= 3 && !s.living().some((a) => a.info.job === "healer")) {
      const care = (a: Agent) => a.info.temperament.curiosity * 0.5 + a.info.conscience * 0.5 + (a.info.job === "farmer" ? 0.2 : 0);
      const a = s.living().filter((x) => ["farmer", "woodcutter", "weaver", "carpenter"].includes(x.info.job) && s.age(x) >= 20 && s.age(x) < 65 && !this.of(x) && !s.entw.isVisitor(x)).sort((p, q) => care(q) - care(p))[0];
      if (a) { s.economy.becomes(a, "healer"); s.addChron("misc", T.firstHealer(a.info.name), [a.info.id], 0); }
    }
    // the state of the village
    const bad = this.serious();
    for (const a of this.patients()) a.needs.energy = Math.min(a.needs.energy, ILLNESS[this.sick[a.info.id]!.k].energy + 0.1);
    if (bad.length) { s.plagueUntil = s.T + 1.5 * DAY; this.askQuarantine(bad.length); }
    else if (this.wave) this.end();
    else { this.quarantine = false; const ill = this.patients().length; if (ill >= 6 && ill > P * 0.12) s.story("krank_welle", 40, "misc", T.wave(ill), [], 0); }
  }
  private spread() {
    const s = this.s, r = this.r, all = s.living(), P = all.length;
    for (const a of this.patients()) {
      const c = this.sick[a.info.id]!, I = ILLNESS[c.k], bad = isSerious(c.k), hy = this.clean() * (c.k === "stomach" ? this.s.weiler.health(a) : 1) * s.wasser.ill(c.k === "stomach"); // [Water]
      const crowded = Math.min(1.5, s.wohnen.hazardMult(a));
      // at home: those who share the room (in a crowded inn not the whole house)
      for (const x of r.shuffle(all.filter((y) => y !== a && y.info.homeId === a.info.homeId && this.open(y, c.k))).slice(0, 5)) if (r.chance(I.beta * hy * crowded * s.wasser.fresh(x))) this.infect(x, c.k);
      // outside: colleagues, friends, those at the inn; with an upset stomach those who draw from the same well
      const well = s.weiler.hamletOf(a);
      const pool = all.filter((x) => x !== a && x.info.homeId !== a.info.homeId && this.open(x, c.k) && (c.k === "stomach" ? s.weiler.hamletOf(x) === well
        : (!!a.workId && x.workId === a.workId) || (a.rel[x.info.id] ?? 0) > 0.3 || (this.guests.has(a.info.id) && this.guests.has(x.info.id))));
      for (const x of r.shuffle(pool).slice(0, 3 + Math.floor(P / 120))) if (r.chance(I.beta * 0.35 * hy * s.wasser.fresh(x) * (bad ? (this.quarantine ? 0.15 : 0.7) : 1))) this.infect(x, c.k);
    }
  }
  private end() {
    const s = this.s, w = this.wave;
    this.wave = undefined; s.plagueUntil = 0;
    if (w) {
      s.addChron("festival", T.over(T.name[w.k], w.ill, w.dead, this.quarantine), [], 0);
      for (const a of s.living()) { s.setEmotion(a, "joy", 0.5); a.needs.faith = clamp(a.needs.faith - 0.15); }
    }
    this.quarantine = false;
  }

  // ------------------------------------------------------------ what people do
  /** the seriously ill stay in bed, whatever else is going on; with a cold one rests more often */
  preDecide(a: Agent): boolean {
    const c = this.sick[a.info.id]; if (!c) return false;
    const s = this.s, h = s.hour(), night = h >= 21 || h < 7;
    if (night && a.needs.hunger < 0.9) return false; // the usual sleep
    if (!isSerious(c.k) && (a.needs.hunger > 0.55 || !this.r.chance(0.45))) return false;
    const { inside, home } = s.taskHelpers(a);
    if (a.needs.hunger > 0.55) { s.assign(a, inside(home, "eating", 30, T.bedWalk, T.soup, { kind: "eat", noTalk: true, onDone: (x) => s.eat(x) })); return true; }
    s.assign(a, inside(home, "sleeping", this.r.range(80, 160), T.bedWalk, T.bed[c.k], { kind: "krank", noTalk: true }));
    return true;
  }
  /** healers: the worst cases first */
  nurse(a: Agent): Task | undefined {
    const s = this.s, d = s.dayAbs();
    const c = this.patients().filter((p) => p !== a && this.sick[p.info.id]!.care !== d).sort((p, q) => ILLNESS[this.sick[q.info.id]!.k].death - ILLNESS[this.sick[p.info.id]!.k].death || s.age(q) - s.age(p));
    const p = c[0], hb = p && s.bById.get(p.info.homeId);
    if (!p || !hb) return undefined;
    return { kind: "krank_pflege", activity: "talking", duration: this.r.range(25, 45), intentWalk: T.nurseWalk(p.info.name), intentDo: T.nurseDo(p.info.name), dest: hb.door, enter: hb.id, carryWalk: "herbs", noTalk: true,
      onDone: (x) => {
        const k = this.sick[p.info.id]; if (!p.alive || !k) return;
        k.care = d; k.until -= 0.4 * DAY;
        s.setRel(p, x, (p.rel[x.info.id] ?? 0) + 0.06); s.life.addJoy(p, 0.03);
        const l = s.life.ensure(x); l.skill = clamp(l.skill + 0.003);
        const fee = Math.min(p.coins, this.r.int(0, 2)); p.coins -= fee; x.coins += fee;
        if (isSerious(k.k) && this.r.chance(0.1 * (0.5 + l.skill))) this.infect(x, k.k); // the risk of the trade
      } };
  }
  /** more healers while many are ill */
  healersWanted() { return Math.floor(this.patients().length / 12); }
  notes(a: Agent): string[] { const c = this.sick[a.info.id]; return c ? [T.note(T.name[c.k], 1 + Math.floor((this.s.T - c.since) / DAY), c.care !== undefined && c.care >= this.s.dayAbs() - 1)] : []; }

  // ------------------------------------------------------------ quarantine: a vote in the village council
  private dr() { return this.s.drama as unknown as { extMotions?: Record<string, unknown>; motion?: (q: unknown) => void; hasMotion?: (e: string) => boolean }; }
  private register() {
    const dr = this.dr(); if (this.registered || !dr?.extMotions) return;
    this.registered = true;
    dr.extMotions.krank_sperre = {
      text: () => T.motion(this.serious().length),
      lean: (a: Agent) => a.info.temperament.anxiety * 0.8 + (this.sick[a.info.id] ? -0.2 : 0.1) - (["merchant", "innkeeper"].includes(a.info.job) ? 0.6 : 0) + (a.info.job === "healer" ? 0.6 : 0) - 0.15,
      apply: (_q: unknown, pass: boolean) => { if (pass && this.serious().length) this.quarantine = true; return T.motionDone(pass); },
    };
  }
  private askQuarantine(n: number) {
    const dr = this.dr(), d = this.s.dayAbs();
    if (n < 3 || this.quarantine || d - this.asked < 12 || !dr.motion || dr.hasMotion?.("krank_sperre")) return;
    this.asked = d; dr.motion({ kind: "ext", ext: "krank_sperre", prio: 6 });
  }

  view(): HealthView {
    const by: Partial<Record<IllnessKind, number>> = {}; let care = 0;
    for (const a of this.patients()) { const c = this.sick[a.info.id]!; by[c.k] = (by[c.k] ?? 0) + 1; if ((c.care ?? -9) >= this.s.dayAbs() - 1) care++; }
    return { by, care, healers: this.s.living().filter((a) => a.info.job === "healer").length, quarantine: this.quarantine, serious: this.seriousPossible() };
  }
}
