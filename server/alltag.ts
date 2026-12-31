// [A day in a life] Who does what all day, and what they write about it in the evening (server/alltag.ts, class Alltag, sim.alltag).
//  • Every person has a day sheet: when something begins, what it is and where. Two days are kept, in memory only.
//  • In the evening everybody writes a few lines: how the day was, the work, whom they met, what happened, what they hope for.
//    Made from what really happened (memories, goals, the day sheet); it never changes anything in the village.
//  • The diaries of people somebody has looked at (GET /day) are saved with the world, everybody else starts again after a restart.
import type { DayView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import { Rng } from "./rng.ts";
import { MEMORY_PREFIX_RE, T as SIM } from "./text/sim.ts";
import { T } from "./text/alltag.ts";

export const ALLTAG = { keep: 8, kept: 12, sheet: 60, writes: 6 };
/** minute of the day, what, where (building) */
interface Line { m: number; what: string; at?: string; work?: number }
/** how news and small talk begin in the memories: they matter less in a diary */
const NEWS = SIM.heardFrom("\u0000", "").split("\u0000")[0]!, CHAT = SIM.spoke("\u0000", "", "").split("\u0000")[0]!;
interface Page { d: number; text: string }
export interface AlltagSave { v: 1; books: Record<string, Page[]>; read: Record<string, number> }

export class Alltag {
  private sheets = new Map<string, { d: number; today: Line[]; before: Line[]; met: Set<string> }>(); private books: Record<string, Page[]> = {}; /** day somebody last looked, by person */ private read: Record<string, number> = {}; private r = new Rng(1);
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 281 + 13 + Math.floor(this.s.T)); }
  save(): AlltagSave { return { v: 1, books: Object.fromEntries(Object.entries(this.books).filter(([id]) => this.read[id] !== undefined)), read: this.read }; }
  load(d?: AlltagSave) { this.sheets.clear(); this.books = d?.books ?? {}; this.read = d?.read ?? {}; this.reseed(); }
  private sheet(id: string) { const d = this.s.dayAbs(); let q = this.sheets.get(id); if (!q) this.sheets.set(id, q = { d, today: [], before: [], met: new Set() }); if (q.d !== d) { q.before = q.d === d - 1 ? q.today : []; q.today = []; q.met = new Set(); q.d = d; } return q; }
  /** sim.arrive: something begins */
  began(a: Agent) {
    const t = a.task; if (!t || !t.intentDo || t.kind === "talk") return; const q = this.sheet(a.info.id), L = q.today, last = L.at(-1), m = Math.floor(this.s.T % 1440), work = t.activity === "working" || t.activity === "trading" || t.activity === "learning" ? Math.round(t.duration) : 0, at = t.enter && !t.enter.startsWith("@") ? t.enter : undefined;
    if (last && last.what === t.intentDo && last.at === at) { if (work) last.work = (last.work ?? 0) + work; return; } L.push({ m, what: t.intentDo, ...(at ? { at } : {}), ...(work ? { work } : {}) }); if (L.length > ALLTAG.sheet) L.shift();
  }
  /** sim.startConv */
  met(a: Agent, b: Agent) { this.sheet(a.info.id).met.add(b.info.id); this.sheet(b.info.id).met.add(a.info.id); }

  /** just after midnight: the pages about the day that is over */
  daily() {
    const s = this.s, d = s.dayAbs() - 1;
    for (const id of Object.keys(this.books)) if (!s.agents.get(id)?.alive) delete this.books[id];
    for (const id of this.sheets.keys()) if (!s.agents.get(id)?.alive) this.sheets.delete(id);
    const R = Object.entries(this.read).filter(([id]) => s.agents.get(id)?.alive).sort((p, q) => q[1] - p[1]).slice(0, ALLTAG.kept); this.read = Object.fromEntries(R);
    for (const a of s.living()) { if (s.age(a) < ALLTAG.writes) continue; const q = this.sheets.get(a.info.id); if (!q?.today.length || q.d !== d) continue; const B = (this.books[a.info.id] ??= []); if (B.at(-1)?.d === d) continue; B.push({ d, text: this.page(a, q.today, q.met, d) }); if (B.length > ALLTAG.keep) B.shift(); }
  }
  private page(a: Agent, L: Line[], met: Set<string>, d: number): string {
    const s = this.s, r = this.r, out: string[] = [], y = Math.floor(d / 360) + 1, day = (d % 360) + 1, kid = s.age(a) < 14;
    out.push(r.pick(T.mood[a.mood > 0.45 ? 4 : a.mood > 0.15 ? 3 : a.mood > -0.15 ? 2 : a.mood > -0.45 ? 1 : 0]!));
    const by = new Map<string, number>(); for (const l of L) if (l.work) by.set(l.at ?? "", (by.get(l.at ?? "") ?? 0) + l.work); const top = [...by].sort((p, q) => q[1] - p[1])[0];
    if (top && top[1] >= 60) { const h = Math.max(1, Math.round(top[1] / 60)), b = s.bById.get(top[0])?.name; out.push(kid ? T.school(h) : b ? T.workAt(h, b) : T.workOut(h)); } else if (s.isSunday()) out.push(r.pick(T.rest));
    const F = [...met].map((id) => s.agents.get(id)).filter((x): x is Agent => !!x?.alive).sort((p, q) => Math.abs(a.rel[q.info.id] ?? 0) - Math.abs(a.rel[p.info.id] ?? 0)), f = F[0];
    if (f) { const v = a.rel[f.info.id] ?? 0, n = f.info.name.split(" ")[0]!; out.push(v > 0.35 ? T.metGood(n) : v < -0.15 ? T.metBad(n) : T.met(F.slice(0, 2).map((x) => x.info.name.split(" ")[0]!))); } else out.push(r.pick(T.alone));
    const pre = SIM.memoryPrefix(y, day), A = a.memories.filter((m) => m.startsWith(pre)).map((m) => m.replace(MEMORY_PREFIX_RE, "")), own = A.filter((m) => !m.startsWith(NEWS) && !m.startsWith(CHAT)).slice(0, 2); out.push(...own.reverse()); const news = A.find((m) => m.startsWith(NEWS) && m.length < 170); if (!own.length && news) out.push(news);
    if (a.mournUntil > s.T && a.mournFor) { const w = s.agents.get(a.mournFor); if (w) out.push(T.miss(w.info.name.split(" ")[0]!)); }
    const g = s.life.detail(a).goals?.find((x) => x.state === "aktiv"); if (g && r.chance(0.35)) out.push(T.hope(g.text)); else if (r.chance(0.5)) out.push(r.pick(T.night)); return out.join(" ");
  }
  /** GET /day?id= */
  view(id: string): DayView | null {
    const s = this.s, a = s.agents.get(id); if (!a?.alive) return null; this.read[id] = s.dayAbs(); const q = this.sheet(id), where = (l: Line) => ({ m: l.m, what: l.what, ...(l.at && s.bById.get(l.at) ? { at: s.bById.get(l.at)!.name } : {}) });
    return { id, name: a.info.name, writes: s.age(a) >= ALLTAG.writes, today: q.today.map(where), before: q.before.map(where), met: [...q.met].map((x) => s.agents.get(x)).filter((x): x is Agent => !!x?.alive).map((x) => ({ id: x.info.id, name: x.info.name })), hopes: (s.life.detail(a).goals ?? []).filter((g) => g.state === "aktiv").map((g) => g.text), diary: (this.books[id] ?? []).map((p) => ({ year: Math.floor(p.d / 360) + 1, day: (p.d % 360) + 1, text: p.text })).reverse() };
  }
}
