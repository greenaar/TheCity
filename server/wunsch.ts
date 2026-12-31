// [Wish list] What people miss, and what the council therefore builds next (server/wunsch.ts, class Wunsch, sim.wunsch).
//  • Every grown-up has at most one wish: a building that could be built now. They pick what suits them (the same leaning as in the vote), what others talk about,
//    and what they have been without for long.
//  • `order` is the list the council works through (entwicklung.ts, dailyProjects): wishes first, then what has waited longest, and what other plans wait for.
//  • When a wish comes true, whoever had it is glad; when the council says no, they are not, and wish for something else.
import type { WishView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import { PROJECTS, type ProjectDef } from "./wissensbaum.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/wunsch.ts";

export const WUNSCH = { age: 14, daily: 0.12, change: 0.01, herd: 1.2, wait: 60, waitMax: 5, share: 9, unlock: 0.5, unlockMax: 2, many: 0.12, show: 5, chest: 500, easy: 5, idle: 8, brisk: 12 };
export interface WunschSave { v: 1; of: Record<string, string>; granted: number }
export interface WishRow { p: ProjectDef; n: number; days: number; score: number }

/** project → how many others need it, directly or further on */
const UNLOCKS = (() => { const M = new Map<string, Set<string>>(), up = (id: string, from: string) => { for (const a of PROJECTS.find((p) => p.id === id)?.after ?? []) { const S = M.get(a) ?? new Set<string>(); if (S.has(from)) continue; S.add(from); M.set(a, S); up(a, from); } }; for (const p of PROJECTS) up(p.id, p.id); return M; })();

export class Wunsch {
  /** person → project */ of: Record<string, string> = {}; granted = 0; private r = new Rng(1);
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 751 + 257 + Math.floor(this.s.T)); }
  save(): WunschSave { return { v: 1, of: this.of, granted: this.granted }; }
  load(d?: WunschSave) { this.of = d?.of ?? {}; this.granted = d?.granted ?? 0; this.at = ""; this.reseed(); }

  /** everything that could be proposed now, the most urgent first */
  order(): WishRow[] { const k = `${Math.floor(this.s.T / 60)}`; if (this.at !== k) { this.at = k; this.list = this.sorted(); } return this.list; }
  private at = ""; private list: WishRow[] = [];
  private sorted(): WishRow[] {
    const s = this.s, e = s.entw, n = new Map<string, number>(); let all = 0; for (const id of Object.values(this.of)) { n.set(id, (n.get(id) ?? 0) + 1); all++; }
    return PROJECTS.filter((p) => e.projectOpen(p) && !e.refused(p.id)).map((p) => { const w = n.get(p.id) ?? 0, days = e.openFor(p.id); return { p, n: w, days, score: e.projectNeed(p) + Math.min(WUNSCH.waitMax, days / WUNSCH.wait) + (all ? w / Math.max(20, all) : 0) * WUNSCH.share + Math.min(WUNSCH.unlockMax, (UNLOCKS.get(p.id)?.size ?? 0) * WUNSCH.unlock) }; }).sort((a, b) => b.score - a.score || (a.p.id < b.p.id ? -1 : 1));
  }

  /** drama.ts, buildGap: at most so many days between two votes on a building, as long as many plans wait and the chest can easily pay */
  pace(): number { const s = this.s, O = this.order(), f = O[0]?.p; if (!f || s.treasury < Math.max(WUNSCH.chest, f.taler * WUNSCH.easy)) return 99; const busy = s.entw.sites(); return busy === 0 ? WUNSCH.idle : busy === 1 && O.length > 9 ? WUNSCH.brisk : 99; }

  daily() {
    this.at = ""; const s = this.s, r = this.r, e = s.entw; for (const id of Object.keys(this.of)) if (!s.agents.get(id)?.alive) delete this.of[id]; const O = this.order(); if (!O.length) { this.of = {}; return; }
    const open = new Set(O.map((o) => o.p.id)), P = Math.max(20, s.living().length);
    for (const a of s.living()) {
      if (s.age(a) < WUNSCH.age || e.isVisitor(a)) continue; const w = this.of[a.info.id]; if (w && open.has(w) && !r.chance(WUNSCH.change)) continue; if (w && !open.has(w)) { if (e.underWay(w)) continue; delete this.of[a.info.id]; } if (!r.chance(WUNSCH.daily)) continue;
      let best: string | undefined, m = -Infinity; for (const o of O) { const v = e.projectLean(a, o.p) + (o.n / P) * WUNSCH.herd + Math.min(0.5, o.days / 400) + r.range(0, 0.45); if (v > m) { m = v; best = o.p.id; } } if (best) this.of[a.info.id] = best;
    }
    this.at = "";
  }
  private who(id: string): Agent[] { return Object.keys(this.of).filter((k) => this.of[k] === id).map((k) => this.s.agents.get(k)).filter((a): a is Agent => !!a?.alive); }
  /** entwicklung.ts: a project is finished */
  built(id: string, days: number) { this.at = ""; const s = this.s, L = this.who(id); if (!L.length) return; for (const a of L) { s.life.addJoy(a, 0.05); delete this.of[a.info.id]; } this.granted++; if (L.length >= 5 && L.length >= s.living().length * WUNSCH.many) s.story("wunsch", 20, "misc", s.chronist.say("wish_granted", T.granted.map((f) => f(s.entw.projectName(id), L.length, L[0]!.info.name, Math.max(1, days)))), [L[0]!.info.id], 0); }
  /** the council has said no */
  refused(id: string) { this.at = ""; for (const a of this.who(id)) { this.s.life.addJoy(a, -0.015); delete this.of[a.info.id]; } }
  notes(a: Agent): string[] { const w = this.of[a.info.id]; return w ? [T.note(this.s.entw.projectName(w))] : []; }
  view(): WishView | undefined { const O = this.order(); return O.length ? { next: O.slice(0, WUNSCH.show).map((o) => ({ name: o.p.name, n: o.n, days: Math.round(o.days), ...(this.s.treasury < o.p.taler + 80 ? { short: Math.ceil(clamp(o.p.taler + 80 - this.s.treasury, 1, 1e6)) } : {}) })), of: O.length, ...(this.granted ? { granted: this.granted } : {}) } : undefined; }
}
