// [War] A war passes by (server/krieg.ts, class Krieg, sim.krieg). It is fought between others; no battle ever takes place in the village.
//  • Refugees (gate "refuge", needs a known neighbour town): a family stands at the edge, the council decides whether they may stay.
//  • War (gate "war", the last of all, needs two known towns): first rumours, then soldiers on the road, scarce goods, dear iron.
//    The council decides about quartering soldiers, about a militia and about sending somebody to talk. One young person may follow the drum.
//  • It ends by itself, sooner when people talk to each other. Afterwards both towns remember who helped.
import type { WarView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Town } from "./nachbarn.ts";
import { Rng, clamp } from "./rng.ts";
import { STRANGER_SURNAMES } from "./speech.ts";
import { T } from "./text/krieg.ts";

export const KRIEG = { chance: 0.004, gap: 1080, rumour: [12, 20] as const, long: [70, 140] as const, flee: 0.01, fleeGap: 60, soldiers: [6, 14] as const, stay: [15, 30] as const, militia: 90, envoy: 50, talks: 0.05, reserve: 25 };
interface War { a: string; b: string; since: number; start: number; end: number; soldiers?: { n: number; until: number }; asked: string[]; talks: boolean; drill: boolean; next: number; envoy?: string }
export interface KriegSave { v: 1; war?: War; last: number; flee: number; pending?: number; taken: number; wars: number }

export class Krieg {
  war?: War; taken = 0; wars = 0; private last = -9999; private flee = 0; /** refugees who wait for the council */ pending?: number; private registered = false; private r = new Rng(1);
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 271 + 31 + Math.floor(this.s.T)); }
  save(): KriegSave { return { v: 1, war: this.war, last: this.last, flee: this.flee, pending: this.pending, taken: this.taken, wars: this.wars }; }
  load(d?: KriegSave) { this.war = d?.war; this.last = d?.last ?? -9999; this.flee = d?.flee ?? 0; this.pending = d?.pending; this.taken = d?.taken ?? 0; this.wars = d?.wars ?? 0; this.reseed(); }
  /** soldiers are on the roads */
  on() { return !!this.war && this.s.dayAbs() >= this.war.start; }
  drilling() { return this.on() && !!this.war!.drill; }
  /** caravans come less often (nachbarn.ts) */
  often() { return this.on() ? 1.7 : 1; }
  private sides(w = this.war): Town[] { return w ? [w.a, w.b].map((id) => this.s.nachbarn.town(id)).filter((t): t is Town => !!t) : []; }
  private names(w = this.war): [string, string] { const L = this.sides(w); return [L[0]?.name ?? T.far, L[1]?.name ?? T.far]; }
  private adults() { const s = this.s; return s.living().filter((a) => s.age(a) >= 18 && s.age(a) < 60 && !s.entw.isVisitor(a)); }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(), w = this.war, N = s.nachbarn.towns;
    const f = w && this.on() ? 0.03 : N.length ? KRIEG.flee * s.reife.level("refuge") : 0;
    if (f > 0 && d >= this.flee && this.pending === undefined && s.reife.open("refuge") && !s.krank.quarantine && s.season() !== "winter" && r.chance(f)) this.knock();
    if (!w) { const lv = s.reife.level("war"); if (lv > 0 && N.length >= 2 && d - this.last > KRIEG.gap && !s.land.ration && !s.krank.quarantine && r.chance(KRIEG.chance * lv)) this.begin(r.int(...KRIEG.rumour)); return; }
    if (d < w.start) return;
    if (d === w.start) { for (const t of this.sides()) { t.dear = "eisen"; t.until = Math.max(t.until, w.end); } for (const a of s.living()) if (a.info.temperament.anxiety > 0.4) s.setEmotion(a, "fear", 0.5); s.addChron("conflict", T.begins(...this.names()), [], 0); }
    if (d >= w.end || (w.talks && r.chance(KRIEG.talks))) { this.peace(); return; }
    this.troops(w, d);
    if (d >= w.next && !s.drama.agenda.some((q) => q.ext?.startsWith("krieg_"))) { const L = ["krieg_quartier", "krieg_miliz", "krieg_frieden"].filter((k) => !w.asked.includes(k)); if (L.length) { w.asked.push(L[0]!); w.next = d + r.int(9, 14); s.drama.motion({ kind: "ext", ext: L[0]!, prio: 5 }); } }
    if (!w.asked.includes("drum") && d - w.start > 15 && r.chance(0.03)) { w.asked.push("drum"); this.drum(); }
  }
  private begin(rumour: number) {
    const s = this.s, d = s.dayAbs(), L = this.r.shuffle([...s.nachbarn.towns]).slice(0, 2), start = d + rumour; this.wars++; this.last = d; this.war = { a: L[0]?.id ?? "", b: L[1]?.id ?? "", since: d, start, end: start + this.r.int(...KRIEG.long), asked: [], talks: false, drill: false, next: start + this.r.int(3, 7) }; s.addChron("event", T.rumour(...this.names()), [], 0);
  }
  /** soldiers eat what they find; quartered ones pay a little and keep others away */
  private troops(w: War, d: number) {
    const s = this.s, r = this.r, spare = s.land.storeDays() > KRIEG.reserve && !s.land.ration;
    if (w.soldiers) { if (d >= w.soldiers.until) { w.soldiers = undefined; s.addChron("misc", T.leave, [], 0); return; } if (spare) { s.economy.take("brot", Math.min(w.soldiers.n, s.economy.stock().brot)); s.economy.take("bier", Math.min(w.soldiers.n / 2, s.economy.stock().bier)); } s.treasury += w.soldiers.n * 0.3; return; }
    if (!r.chance(w.drill ? 0.015 : 0.03) || !spare) return;
    const got: Record<string, number> = {}; for (const [g, k] of [["korn", 0.08], ["fleisch", 0.1], ["bier", 0.1]] as const) { const n = Math.floor(s.economy.stock()[g] * k * (w.drill ? 0.5 : 1)); if (n > 0 && s.economy.take(g, n)) got[g] = n; } this.taken += Object.values(got).reduce((n, x) => n + x, 0); for (const a of s.living()) if (a.info.temperament.anxiety > 0.5) s.setEmotion(a, "fear", 0.5); s.addChron("conflict", T.taken(got.korn ?? 0, w.drill), [], 0);
  }
  private drum() { const s = this.s, L = this.adults().filter((a) => s.age(a) < 26 && !s.agents.get(a.spouse ?? "")?.alive && s.jugend.mayGo(a)); if (!L.length) return; const a = this.r.weighted(L, (x) => 1.1 - x.info.temperament.anxiety); s.jugend.toWar(a); s.remember(a, T.drumMem); s.addChron("event", T.drum(a.info.name), [a.info.id], 0); }
  private knock() { const s = this.s; this.flee = s.dayAbs() + KRIEG.fleeGap; this.pending = this.r.int(2, 5); s.addChron("arrival", T.knock(this.pending), [], 0); s.drama.motion({ kind: "ext", ext: "krieg_zuflucht", prio: 5 }); }
  /** the family moves in: an empty house, otherwise the inn */
  private settle(n: number): Agent[] {
    const s = this.s, r = this.r, empty = s.buildings.find((b) => b.kind === "house" && !(b.residents ?? []).some((id) => s.agents.get(id)?.alive)), tavern = s.buildings.find((b) => b.kind === "tavern"); const homeId = (empty ?? tavern)?.id; if (!homeId) return [];
    const surname = r.pick(STRANGER_SURNAMES), job = s.economy.pickJob(undefined, "farmer"), f = s.createAgent({ surname, sex: "f", age: r.int(24, 40), job, homeId }), L = [f]; let m: Agent | undefined;
    if (n > 2) { m = s.createAgent({ surname, sex: "m", age: r.int(25, 45), job: "farmer", homeId }); s.marry(m, f, false); L.push(m); }
    while (L.length < n) { const c = s.createAgent({ surname, sex: r.chance(0.5) ? "f" : "m", age: r.int(2, Math.min(13, Math.max(3, Math.floor(s.age(f)) - 19))), job: "child", homeId, parents: m ? [m, f] : [f] }); L.push(c); }
    const e = r.chance(0.5) ? s.tiles.eastEdge : s.tiles.westEdge; for (const a of L) { a.coins = s.age(a) >= 18 ? r.int(0, 8) : 0; a.inside = undefined; a.x = e.x + 0.5; a.y = e.y + 0.5; s.life.ensure(a).arrived = s.dayAbs(); for (const b of L) if (b !== a) s.setRel(a, b, 0.8); s.setEmotion(a, "sadness", 0.5); s.remember(a, T.fledMem); s.outbox.push({ type: "agentAdded", agent: a.info }); }
    return L;
  }
  private peace() {
    const s = this.s, w = this.war!; for (const t of this.sides()) { t.until = s.dayAbs(); s.nachbarn.feel(t, w.talks ? 0.3 : 0.05); } this.war = undefined; this.last = s.dayAbs(); s.festivalUntil = Math.max(s.festivalUntil, s.T + 16 * 60); for (const a of s.living()) { s.setEmotion(a, "joy", 0.7); s.life.addJoy(a, 0.05); } const e = w.envoy ? s.agents.get(w.envoy) : undefined; if (e?.alive && w.talks) s.drama.addRep(e, 0.25); s.addChron("festival", T.peace(...this.names(w), w.talks && e?.alive ? e.info.name : undefined), e?.alive ? [e.info.id] : [], 0);
  }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s, M = s.drama.extMotions, r = this.r;
    M.krieg_zuflucht = { text: () => T.mRefuge(this.pending ?? 3), lean: (a) => (a.beliefs.Fremde ?? 0) * 0.7 + (a.beliefs.Teilen ?? 0) * 0.4 + (a.info.conscience - 0.4) - (s.land.ration ? 0.4 : 0) - (s.wohnen.crowded() ? 0.15 : 0), apply: (_q, pass) => { const n = this.pending; this.pending = undefined; if (!n) return ""; if (!pass) { for (const a of this.adults()) if (a.info.conscience > 0.6) s.life.addJoy(a, -0.02); return T.refugeNo; } this.taken_in(n); return T.refugeYes; } };
    M.krieg_quartier = { text: () => T.mQuarter, lean: (a) => (a.beliefs.Obrigkeit ?? 0) * 0.5 + (a.info.temperament.anxiety - 0.5) * 0.5 - (a.beliefs.Fremde ?? 0) * -0.2 + (a.info.job === "innkeeper" ? 0.5 : 0), apply: (_q, pass) => { const w = this.war; if (!w) return ""; if (!pass) { for (const t of this.sides()) s.nachbarn.feel(t, -0.05); return T.quarterNo; } w.soldiers = { n: r.int(...KRIEG.soldiers), until: s.dayAbs() + r.int(...KRIEG.stay) }; return T.quarterYes(w.soldiers.n); } };
    M.krieg_miliz = { text: () => T.mMilitia(KRIEG.militia), lean: (a) => (["watchman", "hunter", "smith"].includes(a.info.job) ? 0.5 : 0) + (a.beliefs.Obrigkeit ?? 0) * 0.3 + (a.info.temperament.anxiety - 0.4) * 0.6 - (a.info.conscience - 0.5) * 0.3, apply: (_q, pass) => { const w = this.war; if (!w) return ""; if (!pass) return T.militiaNo; if (s.treasury < KRIEG.militia) return T.poor; s.treasury -= KRIEG.militia; w.drill = true; return T.militiaYes; } };
    M.krieg_frieden = { text: () => T.mPeace(...this.names(), KRIEG.envoy), lean: (a) => 0.25 + a.info.conscience * 0.4 + (a.beliefs.Fremde ?? 0) * 0.4 - a.info.temperament.stubbornness * 0.2, apply: (_q, pass) => { const w = this.war; if (!w) return ""; if (!pass) return T.peaceNo; const e = s.wahl.who() ?? this.adults().sort((p, q) => q.info.temperament.sociability + s.drama.repOf(q) - p.info.temperament.sociability - s.drama.repOf(p))[0]; s.treasury -= Math.min(s.treasury, KRIEG.envoy); w.talks = true; if (e) w.envoy = e.info.id; return T.peaceYes(e?.info.name ?? ""); } };
  }
  private taken_in(n: number) { const s = this.s, L = this.settle(n); if (!L.length) return; for (const a of this.adults()) if ((a.beliefs.Teilen ?? 0) > 0.2 && !L.includes(a)) for (const b of L) if (this.r.chance(0.3)) s.setRel(a, b, 0.2); s.addChron("arrival", T.stay(L.map((a) => a.info.name)), L.map((a) => a.info.id), 0); }
  /** evenings: the militia drills on the square (sim.decide) */
  freeTime(a: Agent): boolean {
    const s = this.s, h = s.hour(); if (!this.drilling() || h < 17 || h > 19.5 || s.dayAbs() % 3 || s.age(a) < 18 || s.age(a) > 50 || ["priest", "monk", "elder", "healer"].includes(a.info.job) || a.info.temperament.anxiety > 0.6 || !s.tiles.plaza.length || a.task?.kind === "miliz") return false;
    s.assign(a, { kind: "miliz", activity: "exploring", duration: Math.max(20, (19.5 - h) * 60), intentWalk: T.drillWalk, intentDo: this.r.pick(T.drillDo), dest: this.r.pick(s.tiles.plaza) }); return true;
  }
  god(ev: "war" | "peace") {
    const s = this.s; if (ev === "war") { if (!this.war) this.begin(1); else { this.war.start = Math.min(this.war.start, s.dayAbs() + 1); } return; }
    if (this.war) { this.war.talks = true; this.peace(); return; } for (const t of s.nachbarn.towns) s.nachbarn.feel(t, 0.15); for (const a of s.living()) s.life.addJoy(a, 0.02); s.addChron("festival", T.calm, [], 0);
  }
  notes(a: Agent): string[] { return this.war?.envoy === a.info.id && this.war.talks ? [T.noteEnvoy] : []; }
  view(): WarView | undefined { const w = this.war, d = this.s.dayAbs(); if (!w && this.pending === undefined) return undefined; return { ...(w ? { towns: this.names(), on: d >= w.start, days: Math.max(0, d - w.start), soldiers: w.soldiers?.n ?? 0, militia: w.drill, talks: w.talks } : { on: false, days: 0, soldiers: 0, militia: false, talks: false }), waiting: this.pending ?? 0 }; }
}
