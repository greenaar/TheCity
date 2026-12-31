// [Craft] Pottery and craft quality (server/meister.ts, class Meister, sim.meister).
//  • The pottery (project `toepferei`, law toepferscheibe): the potter digs clay by the river and turns and fires pots. Pots keep food
//    from spoiling, hold preserves and cider (obst.ts), sell well, and break now and then.
//  • Renown: whoever is good at a craft becomes known for it, slowly, first in the village, then beyond. Goods of a known maker fetch
//    better prices from traders.
//  • Commissions: a neighbour town asks for a piece by a certain maker, by name. It takes days and material and pays coins to the
//    maker and the village; the town remembers good work.
import type { Building, CraftView, Job } from "../shared/protocol.ts";
import type { Agent, Sim, Task } from "./sim.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/meister.ts";

export const MEISTER = { skill: 0.55, grow: 0.002, known: 0.35, famed: 0.7, people: 60, gap: [22, 45] as const, days: [6, 12] as const, share: 0.65, price: 0.25, dig: 0.05, turn: 0.022, keep: 0.12, broken: 0.003 };
/** craft → its product, material of a commission, basic pay */
const CRAFT: Partial<Record<Job, { good: string; mat: Record<string, number>; pay: number }>> = {
  smith: { good: "werkzeug", mat: { eisen: 2, holzkohle: 3 }, pay: 70 }, weaver: { good: "tuch", mat: { wolle: 6 }, pay: 60 }, carpenter: { good: "bretter", mat: { bretter: 12, naegel: 20 }, pay: 55 },
  potter: { good: "keramik", mat: { lehm: 4, holz: 3 }, pay: 55 }, tanner: { good: "leder", mat: { leder: 2 }, pay: 60 }, glassmaker: { good: "glas", mat: { glas: 4 }, pay: 80 },
};
interface Order { town: string; who: string; piece: number; from: number; due: number; pay: number }
export interface MeisterSave { v: 1; renown: Record<string, number>; order?: Order; next: number; done: number }

export class Meister {
  renown: Record<string, number> = {}; order?: Order; done = 0;
  private next = 0; private r = new Rng(1);
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 227 + 43 + Math.floor(this.s.T)); }
  save(): MeisterSave { return { v: 1, renown: Object.fromEntries(Object.entries(this.renown).map(([k, v]) => [k, Math.round(v * 1000) / 1000])), order: this.order, next: this.next, done: this.done }; }
  load(d?: MeisterSave) { this.renown = d?.renown ?? {}; this.order = d?.order; this.next = d?.next ?? 0; this.done = d?.done ?? 0; this.reseed(); }
  pottery(): Building | undefined { return this.s.buildings.find((b) => b.kind === "toepferei" && b.construction === undefined); }
  /** the pottery is finished: somebody curious takes it over. Returns a sentence for the chronicle */
  appoint(): string {
    const s = this.s, a = s.living().filter((x) => ["farmer", "woodcutter", "brickmaker", "weaver"].includes(x.info.job) && s.age(x) >= 17 && s.age(x) < 55 && !s.entw.isVisitor(x)).sort((p, q) => q.info.temperament.curiosity + q.info.temperament.stubbornness * 0.5 - p.info.temperament.curiosity - p.info.temperament.stubbornness * 0.5)[0];
    if (!a) return ""; s.economy.becomes(a, "potter"); return T.potter(a.info.name);
  }

  // ------------------------------------------------------------ pots
  private enough() { return this.s.economy.stock().keramik >= 30 + this.s.living().length * 0.8; }
  workTask(a: Agent, wp: Building, workEnd: number): Task | undefined {
    if (a.info.job !== "potter") return undefined;
    const s = this.s, dur = Math.min(Math.max(15, (workEnd - s.hour()) * 60), this.r.range(70, 130)), bank = s.tiles.river.filter((p) => Math.hypot(p.x - wp.door.x, p.y - wp.door.y) < 14);
    if (s.economy.stock().lehm < 4 && bank.length) return { kind: "topf_lehm", activity: "working", duration: dur, intentWalk: T.clayWalk, intentDo: T.clayDo, dest: this.r.pick(bank), wander: { tiles: bank, next: 0 }, carryDo: "tools" };
    return { kind: wp.kind === "toepferei" ? "topf" : "work", activity: "working", duration: dur, intentWalk: T.walk, intentDo: this.enough() ? T.paint : this.r.pick(T.work), dest: wp.door, enter: wp.id };
  }
  /** per working minute (sim.updateNeeds) */
  work(a: Agent, dt: number) {
    const k = a.task?.kind, s = this.s, ec = s.economy; if (k === "topf_lehm") { if (!a.inside) ec.add("lehm", dt * MEISTER.dig, "lehmstich"); return; }
    if (k !== "topf" || !a.inside || this.enough()) return;
    const u = dt * MEISTER.turn * (0.6 + 0.8 * (a.life?.skill ?? 0.3)) * s.entw.workMult(a, "topf"); if (!ec.has("lehm", u * 0.5) || !ec.has("holz", u * 0.15)) return;
    ec.take("lehm", u * 0.5); ec.take("holz", u * 0.15); ec.add("keramik", u, "toepferei");
  }
  /** factor on the spoilage of food (economy.ts): lids and jars keep mice and damp out */
  keeps() { return 1 - MEISTER.keep * clamp(this.s.economy.stock().keramik / Math.max(10, this.s.living().length * 0.4)); }

  // ------------------------------------------------------------ renown
  of(a: Agent) { return this.renown[a.info.id] ?? 0; }
  /** the best known maker of a good, factor on its price */
  quality(good: string) { let m = 0; for (const [id, v] of Object.entries(this.renown)) { const a = this.s.agents.get(id); if (a?.alive && CRAFT[a.info.job]?.good === good) m = Math.max(m, v); } return 1 + MEISTER.price * m; }
  daily() {
    const s = this.s, d = s.dayAbs();
    for (const id of Object.keys(this.renown)) if (!s.agents.get(id)?.alive) delete this.renown[id];
    if (this.pottery() && s.economy.stock().keramik > 0) s.economy.take("keramik", s.economy.stock().keramik * MEISTER.broken);
    if (!s.isSunday()) for (const a of s.living()) {
      const sk = a.life?.skill ?? 0; if (!CRAFT[a.info.job] || sk < MEISTER.skill || a.life?.apprentice || s.entw.isVisitor(a) || s.krank.of(a)) continue;
      const was = this.of(a), now = this.renown[a.info.id] = clamp(was + MEISTER.grow * (sk - MEISTER.skill + 0.1) * (1 - was * 0.7));
      if (was < MEISTER.known && now >= MEISTER.known) { s.addChron("misc", T.known(a.info.name, T.product[a.info.job]!), [a.info.id], 0); s.life.addJoy(a, 0.05); s.drama.addRep(a, 0.08); }
      else if (was < MEISTER.famed && now >= MEISTER.famed) { s.addChron("event", T.famed(a.info.name, T.product[a.info.job]!), [a.info.id], 0); s.life.addJoy(a, 0.08); s.drama.addRep(a, 0.12); s.remember(a, T.famedMem); }
    }
    this.orders(d);
  }
  private orders(d: number) {
    const s = this.s, r = this.r, o = this.order;
    if (o) {
      const a = s.agents.get(o.who), t = s.nachbarn.town(o.town);
      if (!t || !a?.alive || !CRAFT[a.info.job]) { this.order = undefined; if (t && a) { s.nachbarn.feel(t, -0.03); s.addChron("misc", T.cancelled(t.name, a.info.name), [], 0); } return; }
      if (d < o.due) return;
      if (s.krank.of(a)) { o.due = d + 2; return; }
      this.order = undefined; this.done++; s.treasury += o.pay * (1 - MEISTER.share); a.coins += o.pay * MEISTER.share; this.renown[o.who] = clamp(this.of(a) + 0.08); s.nachbarn.feel(t, 0.06);
      s.life.addJoy(a, 0.07); s.remember(a, T.orderMem(t.name)); s.drama.addRep(a, 0.05); s.addChron("event", T.delivered(a.info.name, T.pieces[a.info.job]![o.piece]!, t.name, Math.round(o.pay)), [o.who], 0); return;
    }
    if (d < this.next || s.reife.people() < MEISTER.people || s.krank.quarantine) return;
    const L = s.nachbarn.towns.filter((t) => t.stance > -0.2), C = s.living().filter((a) => this.of(a) >= MEISTER.known && CRAFT[a.info.job] && !s.krank.of(a) && Object.entries(CRAFT[a.info.job]!.mat).every(([g, n]) => s.economy.has(g as never, n))); if (!L.length || !C.length) return;
    this.next = d + r.int(...MEISTER.gap); const a = r.weighted(C, (x) => this.of(x) ** 2), t = r.pick(L), K = CRAFT[a.info.job]!, piece = r.int(0, T.pieces[a.info.job]!.length - 1);
    for (const [g, n] of Object.entries(K.mat)) s.economy.take(g as never, n);
    this.order = { town: t.id, who: a.info.id, piece, from: d, due: d + r.int(...MEISTER.days), pay: K.pay * (0.7 + this.of(a)) * (1 + t.stance * 0.2) };
    s.addChron("event", T.order(t.name, a.info.name, T.pieces[a.info.job]![piece]!), [a.info.id], 0); s.setEmotion(a, "joy", 0.6);
  }
  notes(a: Agent): string[] { const v = this.of(a), o = this.order, K = CRAFT[a.info.job]; return !K ? [] : [...(v >= MEISTER.known ? [v >= MEISTER.famed ? T.noteFamed(T.product[a.info.job]!) : T.noteKnown(T.product[a.info.job]!)] : []), ...(o?.who === a.info.id ? [T.noteOrder(T.pieces[a.info.job]![o.piece]!, this.s.nachbarn.town(o.town)?.name ?? "")] : [])]; }
  view(): CraftView | undefined {
    const s = this.s, best = Object.entries(this.renown).filter(([, v]) => v >= MEISTER.known).sort((p, q) => q[1] - p[1]).slice(0, 3).map(([id, v]) => ({ name: s.agents.get(id)?.info.name ?? "", what: T.product[s.agents.get(id)?.info.job ?? ""] ?? "", famed: v >= MEISTER.famed })).filter((x) => x.name && x.what), o = this.order, a = o && s.agents.get(o.who);
    return best.length || this.pottery() ? { pots: s.economy.stock().keramik, makers: best, done: this.done, ...(o && a ? { order: { name: a.info.name, piece: T.pieces[a.info.job]?.[o.piece] ?? "", town: s.nachbarn.town(o.town)?.name ?? "" } } : {}) } : undefined;
  }
}
