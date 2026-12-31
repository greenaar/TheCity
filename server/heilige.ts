// [Saints] People who are remembered longer than others (server/heilige.ts, class Heilige, sim.heilige).
//  • Whoever was a legend, or died loved by many, may be honoured by the village: the council votes, and a shrine is built by the wayside.
//    A saint watches over the work they did in life, has a feast day of their own, and people come from far away to light a candle.
//  • Quiet people walk to the shrine in the evening. Around the most visited shrine a movement gathers, with bare feet, bells or silence.
//  • Hardship, gate "schism" (reife.ts): dealers in false relics, and a church that splits into two halves over the right way to pray.
import type { SaintView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { freeSpot } from "./platz.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/heilige.ts";

export const HEILIGE = { people: 90, day: 240, most: 3, wait: 40, rest: 240, chance: 0.02, score: 0.62, pilgrims: [3, 12] as const, gift: 1.2, joinAt: 8, relic: 0.005, split: 0.004, pause: 90, heal: 360 };
export const PATRONS = ["health", "harvest", "craft", "learning", "water", "wild", "hearth"] as const; export type Patron = (typeof PATRONS)[number];
const LEVER: Record<Patron, Partial<Record<Lever, number>>> = { health: { gesund: 0.97 }, harvest: { feld: 1.03 }, craft: { bau: 1.04 }, learning: { lehre: 1.04 }, water: { fisch: 1.05 }, wild: { jagd: 1.05 }, hearth: { laune: 0.004 } };
const OF: Record<string, Patron> = { healer: "health", midwife: "health", farmer: "harvest", miller: "harvest", baker: "harvest", shepherd: "harvest", smith: "craft", carpenter: "craft", miner: "craft", potter: "craft", weaver: "craft", brickmaker: "craft", glassmaker: "craft", teacher: "learning", scholar: "learning", monk: "learning", fisher: "water", hunter: "wild", woodcutter: "wild", forester: "wild", explorer: "wild" };
interface Candidate { id: string; name: string; patron: Patron; day: number; score: number; tale?: string; no?: number }
interface Saint { name: string; patron: Patron; x: number; y: number; since: number; doy: number; year: number; visits: number; pilgrims: number }
interface Movement { kind: number; saint: string; since: number; lead: string; ids: string[]; split?: true; ok?: true }
export interface HeiligeSave { v: 1; cand: Candidate[]; saints: Saint[]; move?: Movement; last: number; harm: number; relics: number; splits: number; asked?: string; calm: number }

export class Heilige {
  cand: Candidate[] = []; saints: Saint[] = []; move?: Movement; relics = 0; splits = 0; private asked?: string; private last = -999; private harm = -999; private calm = 0; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 383 + 29 + Math.floor(this.s.T)); }
  save(): HeiligeSave { return { v: 1, cand: this.cand, saints: this.saints, move: this.move, last: this.last, harm: this.harm, relics: this.relics, splits: this.splits, asked: this.asked, calm: this.calm }; }
  load(d?: HeiligeSave) { this.cand = d?.cand ?? []; this.saints = d?.saints ?? []; this.move = d?.move; this.last = d?.last ?? -999; this.harm = d?.harm ?? -999; this.relics = d?.relics ?? 0; this.splits = d?.splits ?? 0; this.asked = d?.asked; this.calm = d?.calm ?? 0; this.reseed(); }
  private ag(id?: string): Agent | undefined { const a = id ? this.s.agents.get(id) : undefined; return a?.alive ? a : undefined; }
  /** nobody builds or ploughs here */
  at(x: number, y: number) { return this.saints.some((o) => o.x === x && o.y === y); }
  mods(): Partial<Record<Lever, number>>[] { return this.saints.map((o) => LEVER[o.patron]); }

  /** sim.die: who will be missed? */
  onDeath(a: Agent) {
    const s = this.s; if (s.age(a) < 16 || s.entw.isVisitor(a)) return; const leg = s.sagen.legends.find((l) => l.hero === a.info.id || l.name === a.info.name), near = s.living().filter((b) => (b.rel[a.info.id] ?? 0) > 0.35).length, score = s.drama.repOf(a) * 0.55 + Math.min(0.3, near * 0.02) + a.info.conscience * 0.2 + (leg ? 0.25 : 0) + (["healer", "priest", "teacher"].includes(a.info.job) ? 0.08 : 0); if (score < HEILIGE.score) return;
    this.cand.push({ id: a.info.id, name: a.info.name, patron: OF[a.info.job] ?? "hearth", day: s.dayAbs(), score, ...(leg ? { tale: leg.text } : {}) }); this.cand.sort((p, q) => q.score - p.score); this.cand.length = Math.min(8, this.cand.length);
  }
  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(), lv = s.reife.level("schism");
    if (d >= HEILIGE.day && s.reife.people() >= HEILIGE.people && this.saints.length < HEILIGE.most && d - this.last > HEILIGE.rest && !this.asked && r.chance(HEILIGE.chance)) this.propose(d);
    if (this.asked && !s.drama.hasMotion("heilige_schrein")) this.asked = undefined; // the motion lapsed
    for (const o of this.saints) { if (d % 360 === o.doy && d > o.since) this.feast(o, d); else if (r.chance(0.12) && s.season() !== "winter" && !s.krank.quarantine) this.pilgrims(o, r.int(1, 3)); }
    this.moving(d, lv); if (lv > 0 && this.saints.length && d - this.harm > HEILIGE.pause) { if (r.chance(HEILIGE.relic * lv)) this.falseRelic(); else if (this.move && !this.move.split && !this.move.ok && d >= this.calm && this.move.ids.length >= 10 && r.chance(HEILIGE.split * lv * 2)) this.split(); }
  }
  private propose(d: number) { const c = this.cand.find((x) => d - x.day >= HEILIGE.wait && x.no === undefined && !this.saints.some((o) => o.name === x.name)); if (!c || this.s.drama.hasMotion("heilige_schrein")) return; this.last = d; this.asked = c.id; this.s.drama.motion({ kind: "ext", ext: "heilige_schrein", prio: 4 }); }
  private honour(c: Candidate): Saint | undefined {
    const s = this.s, p = freeSpot(s, 1, 1, s.entw.center(), 7, 26, (x, y) => (s.pfade.level(y * s.map.width + x) ? 0 : 2) + this.r.range(0, 5) + (this.saints.some((o) => Math.hypot(o.x - x, o.y - y) < 9) ? 20 : 0)); if (!p) return undefined; const d = s.dayAbs(), o: Saint = { name: c.name, patron: c.patron, x: p.x, y: p.y, since: d, doy: d % 360, year: s.reife.people() ? Math.floor(d / 360) + 1 : 1, visits: 0, pilgrims: 0 };
    s.map.props = s.map.props.filter((q) => Math.floor(q.x) !== p.x || Math.floor(q.y) !== p.y); this.saints.push(o); this.cand = this.cand.filter((x) => x.id !== c.id); s.outbox.push(s.initMsg()); const kin = s.living().filter((a) => a.info.parents?.includes(c.id)); for (const a of kin) { s.life.addJoy(a, 0.12); s.drama.addRep(a, 0.05); s.remember(a, T.kinMem); } for (const a of s.living()) a.needs.faith = clamp(a.needs.faith - 0.2); return o;
  }
  private feast(o: Saint, d: number) {
    const s = this.s, n = this.r.int(...HEILIGE.pilgrims) + Math.min(10, s.nachbarn.towns.length * 3) + (s.entw.built.dom ? 6 : 0); this.pilgrims(o, n); for (const a of s.living()) { s.life.addJoy(a, 0.02); a.needs.faith = clamp(a.needs.faith - 0.4); a.needs.social = Math.max(0, a.needs.social - 0.15); } s.story(`heilige_fest:${o.name}`, 300, "festival", T.feast[o.patron](o.name, Math.max(1, Math.round((d - o.since) / 360)), n), [], 0);
  }
  private pilgrims(o: Saint, n: number) { const s = this.s; o.pilgrims += n; s.treasury += n * HEILIGE.gift; const inn = s.living().find((a) => a.info.job === "innkeeper"); if (inn) inn.coins += n * 0.6; if (o.pilgrims >= 15 && o.pilgrims - n < 15) s.addChron("event", T.path(o.name), [], 0); }
  // ------------------------------------------------------------ the movement
  private moving(d: number, lv: number) {
    const s = this.s, r = this.r, m = this.move; if (!m) { const o = [...this.saints].sort((p, q) => q.visits - p.visits)[0]; if (!o || d < this.calm || d - o.since < 60 || o.visits < 40 || !r.chance(0.01)) return; const L = this.devout().slice(0, HEILIGE.joinAt); if (L.length < 5) return; const a = L[0]!; this.move = { kind: r.int(0, T.moves.length - 1), saint: o.name, since: d, lead: a.info.id, ids: L.slice(0, 5).map((x) => x.info.id) }; s.addChron("event", T.moves[this.move.kind]!.start(a.info.name, o.name), [a.info.id], 0); return; }
    m.ids = m.ids.filter((id) => this.ag(id)); if (m.ids.length < 3 || d - m.since > 1080 && r.chance(0.01)) { this.move = undefined; this.calm = d + 200; s.addChron("event", T.faded(T.moves[m.kind]!.name), [], 0); return; } if (!this.ag(m.lead)) m.lead = m.ids[0]!;
    if (r.chance(0.12) && m.ids.length < s.reife.people() * 0.35) { const x = this.devout().find((a) => !m.ids.includes(a.info.id)); if (x) { m.ids.push(x.info.id); s.life.addJoy(x, 0.02); } }
    if (m.split && lv >= 0) { if (r.chance(0.2)) { const A = m.ids.map((id) => this.ag(id)!), B = s.living().filter((a) => s.age(a) >= 14 && !m.ids.includes(a.info.id)); if (B.length) { const a = r.pick(A), b = r.pick(B); s.setRel(a, b, (a.rel[b.info.id] ?? 0) - 0.06); if (r.chance(0.12)) s.drama.onDispute(a, b, 2, T.why); } } if (d - this.harm > HEILIGE.heal) { delete m.split; m.ok = true; s.addChron("event", T.mended(T.moves[m.kind]!.name), [], 0); } }
  }
  private devout() { const s = this.s; return s.living().filter((a) => s.age(a) >= 14 && !s.entw.isVisitor(a) && !a.inside?.startsWith("@")).map((a) => ({ a, v: (a.beliefs.Glaube ?? 0) + a.info.conscience * 0.4 - a.info.temperament.curiosity * 0.2 })).filter((q) => q.v > 0.3).sort((p, q) => q.v - p.v).map((q) => q.a); }
  // ------------------------------------------------------------ hardship
  private falseRelic() {
    const s = this.s, r = this.r, o = r.pick(this.saints), V = s.living().filter((a) => s.age(a) >= 18 && a.coins > 20 && (a.beliefs.Glaube ?? 0) > -0.1 && !s.entw.isVisitor(a)); if (!V.length) return; const v = r.pick(V), n = Math.round(Math.min(25, v.coins * 0.3)); this.harm = s.dayAbs(); this.relics++; v.coins -= n; s.setEmotion(v, "shame", 0.7); s.remember(v, T.relicMem); v.beliefs.Glaube = clamp((v.beliefs.Glaube ?? 0) - 0.1, -1, 1); s.addChron("conflict", r.pick(T.relic)(v.info.name, o.name, n), [v.info.id], 0);
  }
  private split() { const s = this.s, m = this.move!; this.harm = s.dayAbs(); this.splits++; const p = s.living().find((a) => a.info.job === "priest"), l = this.ag(m.lead); for (const a of s.living()) if (this.r.chance(0.4)) { s.life.addJoy(a, -0.02); s.setEmotion(a, this.r.chance(0.5) ? "anger" : "sadness", 0.5); } if (p && l) s.setRel(p, l, (p.rel[l.info.id] ?? 0) - 0.3); m.split = true; s.addChron("conflict", T.split(T.moves[m.kind]!.name, l?.info.name ?? "", p?.info.name), [...(l ? [l.info.id] : []), ...(p ? [p.info.id] : [])], 0); if (!s.drama.hasMotion("heilige_spaltung")) s.drama.motion({ kind: "ext", ext: "heilige_spaltung", prio: 5 }); }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s, c = () => this.cand.find((x) => x.id === this.asked);
    s.drama.extMotions.heilige_schrein = { text: () => { const x = c(); return T.motion(x?.name ?? "", T.patron[x?.patron ?? "hearth"], x?.tale); }, lean: (a) => { const x = c(); return (a.beliefs.Glaube ?? 0) * 0.4 + (x && a.rel[x.id] ? a.rel[x.id]! * 0.6 : 0) + (x ? x.score * 0.3 : 0) + (a.info.job === "priest" ? 0.2 : 0) - a.info.temperament.stubbornness * 0.15; },
      apply: (_q, pass) => { const x = c(); this.asked = undefined; if (!x) return ""; if (!pass) { x.no = s.dayAbs(); return T.motionNo(x.name); } const o = this.honour(x); return o ? T.motionYes[x.patron](x.name) : T.noPlace; } };
    s.drama.extMotions.heilige_spaltung = { text: () => T.splitMotion(T.moves[this.move?.kind ?? 0]!.name), lean: (a) => (this.move?.ids.includes(a.info.id) ? 0.9 : 0) + a.info.temperament.sociability * 0.4 - (a.info.job === "priest" ? 0.4 : 0) - a.info.temperament.stubbornness * 0.4,
      apply: (_q, pass) => { const m = this.move; if (!m) return ""; const nm = T.moves[m.kind]!.name; if (pass) { delete m.split; m.ok = true; for (const a of s.living()) if (this.r.chance(0.4)) s.life.addJoy(a, 0.02); return T.splitYes(nm); } for (const id of m.ids) { const a = this.ag(id); if (a) { s.life.addJoy(a, -0.05); s.setEmotion(a, "anger", 0.6); } } if (this.r.chance(0.5)) { this.move = undefined; this.calm = s.dayAbs() + 360; } return T.splitNo(nm); } };
  }
  /** sim.decide, free time: a candle at the shrine */
  freeTime(a: Agent): boolean {
    const s = this.s, h = s.hour(); if (!this.saints.length || h < 7 || h > 20.5 || s.age(a) < 6 || s.entw.isVisitor(a)) return false; const mine = this.move?.ids.includes(a.info.id), d = s.dayAbs(), f = this.saints.find((q) => d % 360 === q.doy), p = (f ? 0.3 : 0.01) + Math.max(0, a.beliefs.Glaube ?? 0) * 0.06 + (mine ? 0.12 : 0) + a.needs.faith * 0.05 + (a.mournUntil > s.T ? 0.08 : 0); if (!this.r.chance(p)) return false;
    const o = f ?? (mine ? this.saints.find((q) => q.name === this.move!.saint) : undefined) ?? this.r.pick(this.saints), L = s.neighbourTiles(o, 1); if (!L.length) return false; s.assign(a, s.taskHelpers(a).outside(L, "praying", this.r.range(20, 45), T.walk(o.name), mine ? T.moves[this.move!.kind]!.does : this.r.pick(T.pray), { kind: "schrein", onDone: (x) => { o.visits++; x.needs.faith = clamp(x.needs.faith - 0.35); s.life.addJoy(x, 0.005); } })); return true;
  }
  god(ev: "false_relic" | "saints_day") {
    const s = this.s, d = s.dayAbs(); if (ev === "false_relic") { if (this.saints.length) this.falseRelic(); else s.addChron("event", T.bones, [], 0); return; }
    if (this.move?.split) { delete this.move.split; this.move.ok = true; } let o: Saint | undefined = this.saints[0]; if (!o) { const c = this.cand[0]; if (c) o = this.honour(c); if (o) { s.addChron("festival", T.motionYes[o.patron](o.name), [], 0); return; } } if (o) this.pilgrims(o, 12); for (const a of s.living()) { a.needs.faith = clamp(a.needs.faith - 0.5); s.life.addJoy(a, 0.03); if (this.r.chance(0.4)) s.setEmotion(a, "joy", 0.5); } s.addChron("festival", o ? T.feast[o.patron](o.name, Math.max(1, Math.round((d - o.since) / 360)), 12) : T.allSaints, [], 0);
  }
  notes(a: Agent): string[] { const m = this.move, P = a.info.parents, o = P && this.saints.find((q) => P.some((id) => s0(this.s, id) === q.name)); return [...(m?.ids.includes(a.info.id) ? [T.note(T.moves[m.kind]!.name, m.lead === a.info.id)] : []), ...(o ? [T.noteKin(o.name)] : [])]; }
  view(): SaintView | undefined {
    if (!this.saints.length && !this.relics) return undefined; const d = this.s.dayAbs(), m = this.move; return { list: this.saints.map((o) => ({ name: o.name, patron: T.patron[o.patron], kind: o.patron, x: o.x, y: o.y, year: o.year, visits: o.visits, pilgrims: o.pilgrims, days: (o.doy - (d % 360) + 360) % 360 })), relics: this.relics, splits: this.splits, ...(m ? { movement: T.moves[m.kind]!.name, followers: m.ids.length, ...(m.split ? { split: true as const } : {}) } : {}) };
  }
}
const s0 = (s: Sim, id: string) => s.agents.get(id)?.info.name;
