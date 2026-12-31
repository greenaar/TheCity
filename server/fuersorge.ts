// [Care] Who looks after those who cannot look after themselves (server/fuersorge.ts, class Fuersorge, sim.fuersorge).
//  • Orphans: a child without a grown-up of the family at home is taken in, brothers and sisters together. Relatives are asked first,
//    then neighbours with a heart and some room; if nobody is willing the council pays a family. Whoever takes a child in gains
//    respect; a close relative who looks away loses some, and the child does not forget it.
//  • Foster children learn the trade of their new family like their own (erben.ts goes by the household), inherit after the own
//    children and look after their foster parents one day.
//  • Old age: from the gate "care" on (reife.ts) the very old need help. Somebody in the house does it, else a child, a friend, a monk
//    or nun, else somebody the council pays. Without help they are lonely and die sooner, and their children quarrel about whose turn it is.
//  • Old masters teach: somebody who has retired passes the trade on to children and young workers. From 60 on people work more slowly.
import type { CareView, Job } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/fuersorge.ts";

export const SORGE = {
  /** a child up to this age needs somebody; at this age somebody counts as grown-up */
  child: 15, adult: 17,
  /** willing from here on; relatives below `away` have looked away */
  will: 0.55, away: 0.35,
  /** coins per day the council pays for a child, for the care of an old person */
  pay: 0.35, payOld: 0.25,
  /** frailty 0..1 between these ages; help is needed from `need` on */
  frail: [66, 88] as const, need: 0.15,
  /** days without a visit until somebody counts as left alone; factors on the risk of dying */
  lapse: 4, risk: 1.35, cared: 0.92,
  slow: 0.25,
};
type How = "kin" | "heart" | "paid";
interface Foster { by: string; how: How; since: number }
interface Help { by?: string; how?: "home" | "child" | "friend" | "order" | "paid"; seen: number; alone: number; told?: number }
export interface SorgeSave { v: 1; foster: Record<string, Foster>; raised: Record<string, string>; help: Record<string, Help>; was: Record<string, Job>; taken: number }

export class Fuersorge {
  /** child → who took it in; grown foster child → foster parent; old person → help */
  foster: Record<string, Foster> = {}; raised: Record<string, string> = {}; help: Record<string, Help> = {}; was: Record<string, Job> = {}; taken = 0;
  private r = new Rng(1);
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 211 + 37 + Math.floor(this.s.T)); }
  save(): SorgeSave { return { v: 1, foster: this.foster, raised: this.raised, help: this.help, was: this.was, taken: this.taken }; }
  load(d?: SorgeSave) { this.foster = d?.foster ?? {}; this.raised = d?.raised ?? {}; this.help = d?.help ?? {}; this.was = d?.was ?? {}; this.taken = d?.taken ?? 0; this.reseed(); }
  private ag(id?: string): Agent | undefined { const a = id ? this.s.agents.get(id) : undefined; return a?.alive ? a : undefined; }
  /** foster parent, also of somebody who has grown up */
  fosterOf(a: Agent): string | undefined { return this.foster[a.info.id]?.by ?? this.raised[a.info.id]; }
  /** own and foster children who are grown up */
  private grown(a: Agent) { return this.s.living().filter((k) => this.s.age(k) >= SORGE.adult && (k.info.parents.includes(a.info.id) || this.fosterOf(k) === a.info.id)); }
  /** 1 brother, sister or grandparent; 0.8 aunt or uncle; 0 not related */
  private kin(k: Agent, a: Agent): number {
    const s = this.s, P = k.info.parents, G = P.flatMap((p) => s.agents.get(p)?.info.parents ?? []);
    if (G.includes(a.info.id) || P.includes(a.info.id) || a.info.parents.some((p) => P.includes(p))) return 1;
    const sp = a.spouse ? s.agents.get(a.spouse) : undefined;
    return a.info.parents.some((p) => G.includes(p)) || (sp && (G.includes(sp.info.id) || sp.info.parents.some((p) => G.includes(p) || P.includes(p)))) ? 0.8 : 0;
  }
  private inHouse(a: Agent) { return this.s.bById.get(a.info.homeId)?.kind === "house"; }

  daily() {
    this.orphans(); this.fostered();
    const care = this.s.reife.level("care"); this.old(care);
    if (this.s.dayAbs() % 10 === 6) this.teach();
  }

  // ------------------------------------------------------------ orphans
  /** somebody grown-up of the family (or the foster family) lives with this child */
  guarded(k: Agent): boolean {
    const f = this.ag(this.foster[k.info.id]?.by); if (f && f.info.homeId === k.info.homeId) return true;
    return this.s.living().some((a) => a.info.homeId === k.info.homeId && this.s.age(a) >= SORGE.adult && this.kin(k, a) > 0);
  }
  private orphans() {
    const s = this.s, L = s.living().filter((k) => s.age(k) < SORGE.child && !s.entw.isVisitor(k) && !this.guarded(k)); if (!L.length) return;
    const seen = new Set<string>(); let n = 0;
    for (const k of L) {
      if (seen.has(k.info.id) || n >= 2) continue; n++;
      const group = L.filter((x) => x === k || (x.info.homeId === k.info.homeId && x.info.parents.some((p) => k.info.parents.includes(p)))); for (const x of group) seen.add(x.info.id);
      this.place(group);
    }
  }
  /** how much somebody wants to take these children in */
  private will(a: Agent, kids: Agent[]): number {
    const s = this.s, b = s.bById.get(a.info.homeId), k = kids[0]!, res = (b?.residents ?? []).length, own = s.living().filter((x) => x.info.homeId === a.info.homeId && s.age(x) < 15).length;
    const parents = k.info.parents.reduce((n, p) => n + (a.rel[p] ?? 0), 0) / Math.max(1, k.info.parents.length);
    return this.kin(k, a) * 0.6 + a.info.conscience * 0.45 + (a.beliefs.Teilen ?? 0) * 0.2 + (a.rel[k.info.id] ?? 0) * 0.3 + parents * 0.35 + (own ? 0 : 0.15) - own * 0.1 - (res + kids.length > (b?.capacity ?? 7) ? 0.25 : 0) - (kids.length - 1) * 0.06 - (s.land.ration ? 0.2 : 0) - (a.coins < 10 ? 0.1 : 0);
  }
  private place(kids: Agent[]) {
    const s = this.s, k = kids[0]!, d = s.dayAbs(), names = kids.map((x) => x.info.name.split(" ")[0]!), ids = kids.map((x) => x.info.id);
    const C = s.living().filter((a) => s.age(a) >= 20 && s.age(a) < 68 && this.inHouse(a) && !s.entw.isVisitor(a) && a.info.job !== "monk" && !s.krank.of(a) && !s.drama.burned[a.info.homeId]); if (!C.length) return;
    const v = C.map((a) => ({ a, v: this.will(a, kids), kin: this.kin(k, a) })).sort((p, q) => q.v - p.v), first = v[0]!;
    let how: How, by: Agent;
    if (first.v >= SORGE.will) { by = first.a; how = first.kin > 0 ? "kin" : "heart"; }
    else { by = [...v].sort((p, q) => q.a.info.conscience + q.v - (p.a.info.conscience + p.v))[0]!.a; how = "paid"; }
    // a close relative who could have done it
    const shame = v.filter((o) => o.kin >= 0.8 && o.a !== by && o.a.info.homeId !== by.info.homeId && o.v < SORGE.away).sort((p, q) => p.v - q.v)[0]?.a;
    for (const x of kids) { this.foster[x.info.id] = { by: by.info.id, how, since: d }; if (x.info.homeId !== by.info.homeId) s.moveHome(x, by.info.homeId); s.setRel(x, by, (x.rel[by.info.id] ?? 0) + 0.25); s.setRel(by, x, (by.rel[x.info.id] ?? 0) + 0.25); s.remember(x, T.takenMem(by.info.name)); }
    this.taken += kids.length; if (how !== "paid") s.drama.addRep(by, 0.12); s.remember(by, T.tookMem(names.join(", ")));
    s.addChron("event", T.taken(names, by.info.name, how), [by.info.id, ...ids], 0);
    if (shame) { s.drama.addRep(shame, -0.1); for (const x of kids) s.setRel(x, shame, (x.rel[shame.info.id] ?? 0) - 0.35); s.setEmotion(shame, "shame", 0.5); s.story(`weggesehen:${shame.info.id}`, 60, "conflict", T.lookedAway(shame.info.name, names), [shame.info.id, ...ids], 0); }
  }
  private fostered() {
    const s = this.s;
    for (const [id, f] of Object.entries(this.foster)) {
      const k = this.ag(id), by = this.ag(f.by); if (!k) { delete this.foster[id]; continue; }
      if (!by) { if (s.age(k) >= SORGE.adult) delete this.foster[id]; continue; } // orphans() looks for somebody else
      s.setRel(k, by, Math.min(0.9, (k.rel[f.by] ?? 0) + 0.003)); s.setRel(by, k, Math.min(0.9, (by.rel[id] ?? 0) + 0.003));
      if (f.how === "paid") { if (s.treasury >= SORGE.pay) { s.treasury -= SORGE.pay; by.coins += SORGE.pay; } if (s.dayAbs() - f.since === 180 && (by.rel[id] ?? 0) > 0.5) { f.how = "heart"; s.addChron("misc", T.noMore(by.info.name, k.info.name), [f.by, id], 0); s.drama.addRep(by, 0.08); } }
      if (s.age(k) < SORGE.adult) continue;
      delete this.foster[id]; this.raised[id] = f.by;
      const bad = f.how === "paid" && by.info.conscience < 0.4;
      s.setRel(k, by, (k.rel[f.by] ?? 0) + (bad ? -0.6 : 0.2)); s.remember(k, bad ? T.badMem(by.info.name) : T.goodMem(by.info.name)); s.life.addJoy(k, bad ? -0.05 : 0.05);
      s.addChron("misc", bad ? T.grownBad(k.info.name, by.info.name) : T.grownGood(k.info.name, by.info.name), [id, f.by], 0);
    }
    for (const id of Object.keys(this.raised)) if (!s.agents.has(id)) delete this.raised[id];
  }

  // ------------------------------------------------------------ old age
  frailty(a: Agent, care = this.s.reife.level("care")) { const [x, y] = SORGE.frail; return clamp((this.s.age(a) - x) / (y - x)) * care; }
  private old(care: number) {
    const s = this.s, d = s.dayAbs(), L = care > 0 ? s.living().filter((a) => this.frailty(a, care) >= SORGE.need && !s.entw.isVisitor(a) && a.info.job !== "monk") : [], ids = new Set(L.map((a) => a.info.id));
    for (const id of Object.keys(this.help)) if (!ids.has(id)) delete this.help[id];
    for (const a of L) {
      const h = (this.help[a.info.id] ??= { seen: d, alone: 0 }), by = this.ag(h.by);
      if (h.how === "home" ? by?.info.homeId !== a.info.homeId : !by || (d - h.seen > SORGE.lapse && this.r.chance(0.3))) this.find(a, h);
      if (h.how === "home") h.seen = d;
      if (h.how === "paid" && h.by) { if (s.treasury > 60) { s.treasury -= SORGE.payOld; const p = this.ag(h.by); if (p) p.coins += SORGE.payOld; } else { delete h.by; delete h.how; } }
      if (d - h.seen <= SORGE.lapse) { h.alone = 0; continue; }
      h.alone++; s.life.addJoy(a, -0.004); a.needs.social = clamp(a.needs.social + 0.1);
      if (h.alone === 8 && d - (h.told ?? -999) > 60) { h.told = d; this.neglected(a); }
    }
  }
  private find(a: Agent, h: Help) {
    const s = this.s, me = a.info.id, fit = (x: Agent) => x !== a && s.age(x) >= SORGE.adult && this.frailty(x) < SORGE.need && !s.entw.isVisitor(x) && !s.krank.of(x), old = h.by;
    delete h.by; delete h.how;
    const home = s.living().filter((x) => x.info.homeId === a.info.homeId && fit(x) && (x.spouse === me || this.kin(a, x) || this.fosterOf(x) === me || x.info.parents.includes(me) || (x.rel[me] ?? 0) > 0.3))[0];
    if (home) { h.by = home.info.id; h.how = "home"; return; }
    const busy = (x: Agent) => Object.values(this.help).filter((o) => o.by === x.info.id).length;
    const kids = this.grown(a).filter((x) => fit(x) && busy(x) < 2).map((x) => ({ x, v: (x.rel[me] ?? 0) * 0.5 + x.info.conscience * 0.6 - busy(x) * 0.2 - (old === x.info.id ? 0.3 : 0) })).sort((p, q) => q.v - p.v)[0];
    if (kids && kids.v >= 0.3) {
      const b = s.bById.get(kids.x.info.homeId);
      if (b?.kind === "house" && (b.residents ?? []).length < (b.capacity ?? 7) && !(this.ag(a.spouse)) && this.r.chance(0.3)) { s.moveHome(a, b.id); h.by = kids.x.info.id; h.how = "home"; s.addChron("misc", T.movesIn(a.info.name, kids.x.info.name), [me, kids.x.info.id], 0); return; }
      h.by = kids.x.info.id; h.how = "child"; return;
    }
    const fr = s.living().filter((x) => fit(x) && (x.rel[me] ?? 0) > 0.4 && x.info.conscience > 0.5 && busy(x) < 1).sort((p, q) => (q.rel[me] ?? 0) - (p.rel[me] ?? 0))[0]; if (fr) { h.by = fr.info.id; h.how = "friend"; return; }
    const mk = s.kloster.helps() ? s.living().filter((x) => x.info.job === "monk" && busy(x) < 3)[0] : undefined; if (mk) { h.by = mk.info.id; h.how = "order"; return; }
    if (h.alone >= 15 && s.treasury > 250) { const p = s.living().filter((x) => fit(x) && s.age(x) < 60 && busy(x) < 1 && x.info.job !== "monk").sort((p, q) => q.info.conscience - p.info.conscience)[0]; if (p) { h.by = p.info.id; h.how = "paid"; s.addChron("misc", T.paidOld(p.info.name, a.info.name), [p.info.id, me], 0); } }
  }
  /** everybody sees it: nobody comes */
  private neglected(a: Agent) {
    const s = this.s, K = this.grown(a).sort((p, q) => (p.rel[a.info.id] ?? 0) - (q.rel[a.info.id] ?? 0)); s.remember(a, T.aloneMem);
    for (const k of K) s.drama.addRep(k, -0.06);
    s.addChron("misc", T.alone(a.info.name, K[0]?.info.name), [a.info.id, ...K.slice(0, 2).map((k) => k.info.id)], 0);
    if (K.length >= 2 && this.r.chance(0.5)) { s.drama.onDispute(K[0]!, K[1]!, 1.2, T.why(a.info.name)); s.story(`pflegestreit:${a.info.id}`, 60, "conflict", T.whoseTurn(K[0]!.info.name, K[1]!.info.name, a.info.name), [K[0]!.info.id, K[1]!.info.id], 0); }
  }
  /** sim.decide, free time: a visit to the old person somebody looks after */
  freeTime(a: Agent): boolean {
    const s = this.s, d = s.dayAbs(), h = s.hour(); if (h < 8 || h > 19.5) return false;
    const e = Object.entries(this.help).find(([, o]) => o.by === a.info.id && o.how !== "home" && o.seen < d); if (!e) return false;
    const o = this.ag(e[0]), b = o && s.bById.get(o.info.homeId); if (!o || !b) return false;
    s.assign(a, { kind: "pflege", activity: "talking", duration: this.r.range(30, 55), intentWalk: T.visitWalk(o.info.name), intentDo: T.visitDo(o.info.name), dest: b.door, enter: b.id, noTalk: true,
      onDone: (x) => { const q = this.help[e[0]]; if (q) { q.seen = s.dayAbs(); q.alone = 0; } if (!o.alive) return; s.setRel(o, x, (o.rel[x.info.id] ?? 0) + 0.02); s.setRel(x, o, (x.rel[o.info.id] ?? 0) + 0.008); o.needs.social = Math.max(0, o.needs.social - 0.4); s.drama.addRep(x, 0.003); } });
    return true;
  }
  hazardMult(a: Agent) { const h = this.help[a.info.id]; return !h ? 1 : h.alone > 5 ? SORGE.risk : h.by ? SORGE.cared : 1; }
  /** people over 60 work more slowly once the village is big enough to spare them (economy.ts) */
  vigor(a: Agent) { const age = this.s.age(a); return age < 60 ? 1 : 1 - SORGE.slow * clamp((age - 60) / 12) * this.s.reife.level("care"); }

  // ------------------------------------------------------------ old masters
  onRetire(a: Agent, job: Job) { this.was[a.info.id] = job; }
  private teach() {
    const s = this.s;
    for (const [id, job] of Object.entries(this.was)) {
      const a = this.ag(id); if (!a) { delete this.was[id]; continue; }
      const sk = a.life?.skill ?? 0; if (sk < 0.4) continue;
      const kid = s.living().find((k) => k.info.homeId === a.info.homeId && s.age(k) >= 7 && s.age(k) < 15); if (kid) s.erben.taught(kid, job, 15);
      const w = s.living().filter((x) => x.info.job === job && s.age(x) < 45 && (x.life?.skill ?? 0) < sk - 0.05 && (x.rel[id] ?? 0) > -0.1).sort((p, q) => (q.rel[id] ?? 0) - (p.rel[id] ?? 0))[0]; if (!w) continue;
      const l = s.life.ensure(w); l.skill = clamp(l.skill + 0.012); s.setRel(w, a, (w.rel[id] ?? 0) + 0.02); s.life.addJoy(a, 0.01);
      if (this.r.chance(0.08)) s.story(`altmeister:${id}`, 120, "misc", T.teaches(a.info.name, w.info.name), [id, w.info.id], 0);
    }
  }

  relLabel(a: Agent, o: Agent): string | undefined { const f = o.info.sex === "f" ? "f" : "m"; return this.fosterOf(a) === o.info.id ? T.parent[f] : this.fosterOf(o) === a.info.id ? T.child[f] : undefined; }
  notes(a: Agent): string[] {
    const id = a.info.id, f = this.fosterOf(a), fn = f ? this.s.agents.get(f)?.info.name : undefined, h = this.help[id], mine = Object.entries(this.help).filter(([, o]) => o.by === id).map(([x]) => this.ag(x)?.info.name).filter((x): x is string => !!x);
    return [...(fn ? [this.foster[id] ? T.noteFoster(fn) : T.noteRaised(fn)] : []), ...(mine.length ? [T.noteCares(mine)] : []), ...(h ? [h.alone > 5 ? T.noteAlone : this.ag(h.by) ? T.noteCared(this.ag(h.by)!.info.name) : ""] : [])].filter(Boolean);
  }
  view(): CareView { const H = Object.values(this.help); return { foster: Object.keys(this.foster).length, paid: Object.values(this.foster).filter((f) => f.how === "paid").length, taken: this.taken, frail: H.length, alone: H.filter((h) => h.alone > 5).length }; }
}
