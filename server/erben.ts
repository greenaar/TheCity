// [Generations] What passes from parents to children (server/erben.ts, class Erben, sim.erben).
//  • Heirlooms: masters make a piece that stays in the family; it passes on with every death and remembers whose it was.
//  • Trades: a grown child takes over the workshop. Children learn the trade of the people they live with and become a little like them.
//  • Families have a reputation that outlives their members; it is the start in life of whoever comes of age.
//  • From the gate "estates" on (reife.ts) two children may both want the same piece, and the village court has to decide.
import type { Job } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/erben.ts";

export const ERBE = { skill: 0.55, age: 32, per: 9, chance: 0.004, raised: 1800, bonus: 0.15 };
const KINDS = ["hammer", "knife", "quilt", "book", "fiddle", "ring", "chest", "cup"] as const;
export type Heir = (typeof KINDS)[number];
export interface Heirloom { id: number; kind: Heir; maker: string; year: number; owner: string; past: string[] }
interface Case { piece: number; a: string; b: string; day: number; dead: string }
export interface ErbenSave { v: 1; pieces: Heirloom[]; next: number; raised: Record<string, Partial<Record<Job, number>>>; fame: Record<string, number>; told: Record<string, number>; cases: Case[]; lost: number }
/** trades somebody can take over from their parents */
const TRADES: Job[] = ["smith", "carpenter", "weaver", "miller", "baker", "healer", "hunter", "shepherd", "merchant", "tanner", "brickmaker", "glassmaker", "limeburner", "forester", "potter"];
const HOBBY: Partial<Record<Job, Heir>> = { smith: "hammer", hunter: "knife", weaver: "quilt", scholar: "book", teacher: "book", priest: "book", carpenter: "chest", merchant: "ring", innkeeper: "cup" };

export class Erben {
  pieces: Heirloom[] = []; fame: Record<string, number> = {}; lost = 0;
  private next = 1; private raised: ErbenSave["raised"] = {}; private told: Record<string, number> = {}; private cases: Case[] = [];
  private r = new Rng(1);
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 131 + 5 + Math.floor(this.s.T)); }
  save(): ErbenSave { return { v: 1, pieces: this.pieces, next: this.next, raised: this.raised, fame: this.fame, told: this.told, cases: this.cases, lost: this.lost }; }
  load(d?: ErbenSave) { this.pieces = d?.pieces ?? []; this.next = d?.next ?? 1; this.raised = d?.raised ?? {}; this.fame = d?.fame ?? {}; this.told = d?.told ?? {}; this.cases = d?.cases ?? []; this.lost = d?.lost ?? 0; this.reseed(); }
  private family(a: Agent) { return a.info.name.split(" ").slice(1).join(" "); }
  nameOf(p: Heirloom) { return T.piece[p.kind]; }
  /** what people think of the family, −1..1 */
  fameOf(a: Agent) { return this.fame[this.family(a)] ?? 0; }

  daily() {
    const s = this.s, r = this.r, d = s.dayAbs(), L = s.living();
    // a master makes something that will last
    if (this.pieces.length < L.length / ERBE.per) {
      const c = L.filter((a) => s.age(a) >= ERBE.age && (a.life?.skill ?? 0) >= ERBE.skill && !s.entw.isVisitor(a) && a.info.job !== "elder" && !this.pieces.some((p) => p.owner === a.info.id));
      if (c.length && r.chance(ERBE.chance * c.length)) { const a = r.pick(c); this.make(a); }
    }
    for (const c of [...this.cases]) if (d >= c.day + 2 && !s.isSunday()) this.judge(c);
    if (d % 10 === 3) { this.upbringing(L); this.families(L, d); }
  }
  make(a: Agent) {
    const p: Heirloom = { id: this.next++, kind: HOBBY[a.info.job] ?? this.r.pick(KINDS), maker: a.info.name, year: this.s.year(), owner: a.info.id, past: [] };
    this.pieces.push(p); this.s.life.addJoy(a, 0.06); this.s.addChron("event", T.made(a.info.name, T.piece[p.kind]), [a.info.id], 0); return p;
  }

  // ------------------------------------------------------------ growing up
  private upbringing(L: Agent[]) {
    const s = this.s, homes = new Map<string, Agent[]>();
    for (const a of L) if (s.age(a) >= 18) { const h = homes.get(a.info.homeId); if (h) h.push(a); else homes.set(a.info.homeId, [a]); }
    const alive = new Set(L.map((a) => a.info.id)); for (const id of Object.keys(this.raised)) if (!alive.has(id)) delete this.raised[id];
    for (const k of L) {
      const age = s.age(k); if (age < 3 || age >= 15) continue;
      const own = (homes.get(k.info.homeId) ?? []).filter((a) => !s.entw.isVisitor(a)); if (!own.length || own.length > 8) continue; // at the inn nobody brings up a child
      const mean = (f: (a: Agent) => number) => own.reduce((n, a) => n + f(a), 0) / own.length, t = k.info.temperament;
      for (const q of ["curiosity", "anxiety", "sociability", "stubbornness"] as const) t[q] = clamp(t[q] + (mean((a) => a.info.temperament[q]) - t[q]) * 0.006, 0.02, 0.98);
      k.info.conscience = clamp(k.info.conscience + (mean((a) => a.info.conscience) - k.info.conscience) * 0.006, 0.05, 0.98);
      const m = (this.raised[k.info.id] ??= {}); for (const a of own) if (TRADES.includes(a.info.job)) m[a.info.job] = (m[a.info.job] ?? 0) + 10;
    }
  }
  /** [Care] days spent learning a trade from an old master in the house */
  taught(k: Agent, job: Job, days: number) { if (TRADES.includes(job)) { const m = (this.raised[k.info.id] ??= {}); m[job] = (m[job] ?? 0) + days; } }
  /** sim.comeOfAge, after the trade is chosen */
  onComeOfAge(a: Agent) {
    const m = this.raised[a.info.id], days = m?.[a.info.job] ?? 0, l = this.s.life.ensure(a), f = this.fameOf(a);
    if (days >= 60) { l.skill = clamp(l.skill + ERBE.bonus * Math.min(1, 0.3 + days / ERBE.raised)); this.s.remember(a, T.learnedAtHome); }
    if (Math.abs(f) > 0.05) this.s.drama.addRep(a, f * 0.4);
    delete this.raised[a.info.id];
  }
  private families(L: Agent[], d: number) {
    const s = this.s, by = new Map<string, Agent[]>();
    for (const a of L) if (s.age(a) >= 15 && !s.entw.isVisitor(a)) { const f = this.family(a), q = by.get(f); if (q) q.push(a); else by.set(f, [a]); }
    for (const [f, who] of by) {
      if (!f) continue;
      const mean = who.reduce((n, a) => n + s.drama.repOf(a), 0) / who.length, old = this.fame[f] ?? 0, now = clamp(old + (mean - old) * 0.06, -1, 1); this.fame[f] = now;
      if (who.length >= 2 && Math.abs(now) >= 0.25 && Math.abs(old) < 0.25 && d - (this.told[f] ?? -999) > 360) { this.told[f] = d; s.addChron("misc", now > 0 ? T.good(f) : T.bad(f), who.slice(0, 2).map((a) => a.info.id), 0); }
    }
    for (const f of Object.keys(this.fame)) if (!by.has(f)) { this.fame[f]! *= 0.97; if (Math.abs(this.fame[f]!) < 0.03) delete this.fame[f]; }
  }

  // ------------------------------------------------------------ death
  /** sim.die: returns true when a child has taken over the trade (nobody else has to be appointed) */
  onDeath(a: Agent): boolean {
    const s = this.s, kids = s.living().filter((k) => k.info.parents.includes(a.info.id) && s.age(k) >= 15).sort((p, q) => (q.rel[a.info.id] ?? 0) - (p.rel[a.info.id] ?? 0)), sp = a.spouse ? s.agents.get(a.spouse) : undefined;
    for (const p of this.pieces.filter((q) => q.owner === a.info.id)) {
      const heir = kids[0] ?? (sp?.alive ? sp : undefined) ?? s.living().find((x) => s.fuersorge.fosterOf(x) === a.info.id) /* [Care] */ ?? s.living().find((x) => s.age(x) >= 12 && a.info.parents.length > 0 && x.info.parents.some((q) => a.info.parents.includes(q)));
      p.past.push(a.info.name); if (p.past.length > 6) p.past.splice(1, 1);
      if (!heir) { this.pieces.splice(this.pieces.indexOf(p), 1); this.lost++; s.addChron("misc", T.grave(a.info.name, T.piece[p.kind]), [a.info.id], 0); continue; }
      p.owner = heir.info.id;
      const other = kids[1];
      if (other && this.r.chance(s.reife.level("estates") * (0.25 + 0.4 * (heir.info.temperament.stubbornness + other.info.temperament.stubbornness) / 2))) {
        this.cases.push({ piece: p.id, a: heir.info.id, b: other.info.id, day: s.dayAbs(), dead: a.info.name });
        s.addChron("conflict", T.claim(heir.info.name, other.info.name, T.piece[p.kind], a.info.name), [heir.info.id, other.info.id], 0); s.drama.onDispute(heir, other, 2, T.why); continue;
      }
      s.addChron("misc", T.passed(T.piece[p.kind], a.info.name, heir.info.name, p.past.length), [heir.info.id, a.info.id], 0); s.remember(heir, T.passedMem(T.piece[p.kind], a.info.name));
    }
    // the workshop
    const job = a.info.job; if (!TRADES.includes(job)) return false;
    const had = kids.find((k) => k.info.job === job);
    if (had) { const l = s.life.ensure(had); l.skill = clamp(l.skill + 0.06); s.addChron("misc", T.workshop(had.info.name, a.info.name), [had.info.id, a.info.id], 0); return true; }
    const heir = kids.find((k) => ["farmer", "woodcutter"].includes(k.info.job) && s.age(k) < 45); if (!heir || !this.r.chance(0.6)) return false;
    s.economy.becomes(heir, job); this.onTrade(heir, job); s.addChron("event", T.workshop(heir.info.name, a.info.name), [heir.info.id, a.info.id], 0); return true;
  }
  private onTrade(a: Agent, job: Job) { const l = this.s.life.ensure(a); l.skill = clamp(Math.max(l.skill, 0.2) + (this.raised[a.info.id]?.[job] ? 0.1 : 0)); }
  /** the village court: whoever was closer to the dead gets it, or they share its use */
  private judge(c: Case) {
    const s = this.s; this.cases.splice(this.cases.indexOf(c), 1);
    const p = this.pieces.find((q) => q.id === c.piece), a = s.agents.get(c.a), b = s.agents.get(c.b); if (!p || !a?.alive || !b?.alive || p.owner !== a.info.id) return;
    const head = s.living().filter((x) => x !== a && x !== b && (x.info.job === "priest" || x.info.job === "elder" || s.age(x) > 50)).sort((x, y) => s.drama.repOf(y) - s.drama.repOf(x))[0]; if (!head) return;
    const fair = head.info.conscience > 0.6 && this.r.chance(0.45);
    if (fair) { s.setRel(a, b, (a.rel[b.info.id] ?? 0) + 0.1); s.setRel(b, a, (b.rel[a.info.id] ?? 0) + 0.1); s.addChron("conflict", T.share(head.info.name, a.info.name, b.info.name, T.piece[p.kind]), [a.info.id, b.info.id, head.info.id], 0); return; }
    const w = this.r.chance(0.5 + (s.drama.repOf(a) - s.drama.repOf(b)) * 0.4) ? a : b, l = w === a ? b : a; p.owner = w.info.id;
    s.setRel(l, w, (l.rel[w.info.id] ?? 0) - 0.15); s.setRel(l, head, (l.rel[head.info.id] ?? 0) - 0.08); s.setEmotion(l, "anger", 0.6); s.remember(l, T.lostMem(T.piece[p.kind], w.info.name));
    s.addChron("conflict", T.verdict(head.info.name, w.info.name, l.info.name, T.piece[p.kind]), [w.info.id, l.info.id, head.info.id], 0);
  }
  detail(a: Agent): { heirlooms?: string[]; familyRep?: number } {
    const L = this.pieces.filter((p) => p.owner === a.info.id).map((p) => T.line(T.piece[p.kind], p.maker, p.year, p.past.filter((n) => n !== p.maker))), f = this.fameOf(a);
    return { ...(L.length ? { heirlooms: L } : {}), ...(Math.abs(f) >= 0.03 ? { familyRep: Math.round(f * 100) / 100 } : {}) };
  }
  /** [Inside] what stands in a house (GET /house) */
  inHouse(id: string) { const s = this.s, L = this.pieces.filter((p) => s.agents.get(p.owner)?.alive && s.agents.get(p.owner)!.info.homeId === id); return { heirlooms: [...new Set(L.map((p) => p.kind))], lines: L.map((p) => T.line(T.piece[p.kind], p.maker, p.year, p.past.filter((n) => n !== p.maker))) }; }
  view() { return { heirlooms: this.pieces.length, best: Object.entries(this.fame).filter(([, v]) => v >= 0.1).sort((p, q) => q[1] - p[1]).slice(0, 3).map(([n]) => n) }; }
}
