// [Beginnings] Where and how a village began (server/anfang.ts, class Anfang, sim.anfang): landscape (terrain in world.ts, land.ts, wachstum.ts),
// founding story and optional goals. Only villages started that way are affected; older saves are settlers in a river valley without goals.
import type { StartView } from "../shared/protocol.ts";
import { cleanStart, type Landscape, type Start, type StartGoal } from "../shared/landscape.ts";
import type { Agent, Sim } from "./sim.ts";
import { clamp } from "./rng.ts";
import { T } from "./text/anfang.ts";

/** what the land gives, by where the goods come from (economy.ts) */
const LAND: Record<Landscape, Record<string, number>> = {
  valley: {}, coast: { boot: 1.4, fisch: 1.4, ufer: 1.3, acker: 0.93 }, mountains: { lesesteine: 1.6, lehmstich: 1.3, schafe: 1.3, stall: 1.2, acker: 0.9 }, forest: { wald: 1.35, jagd: 1.3, acker: 0.9 }, plains: { acker: 1.1, schafe: 1.2, stall: 1.15, wald: 0.8, lesesteine: 0.8 }, desert: { ufer: 1.6, acker: 0.92, wald: 0.75, lesesteine: 1.2 },
};
export const GOAL = { crowd: 150, wise: 25, green: 0.3, friends: 0.5 };
export interface AnfangSave extends Start { v: 1; done: Partial<Record<StartGoal, number>> }

export class Anfang {
  start: Start = cleanStart(undefined); done: Partial<Record<StartGoal, number>> = {};
  constructor(private s: Sim) {}
  save(): AnfangSave { return { v: 1, ...this.start, done: this.done }; }
  load(d?: AnfangSave) { this.start = cleanStart(d); this.done = d?.done ?? {}; }
  /** share of a normal yield */
  yield(src?: string): number { return src ? LAND[this.start.land][src] ?? 1 : 1; }
  /** right after the first inhabitants have moved in */
  found() {
    const s = this.s, L = s.living(), A = L.filter((a) => s.age(a) >= 18), belief = (a: Agent, k: string, v: number) => { a.beliefs[k] = clamp((a.beliefs[k] ?? 0) + v, -1, 1); a.core[k] = a.beliefs[k]!; };
    switch (this.start.story) {
      case "settlers": break;
      case "traders": for (const a of A) { a.coins = Math.round(a.coins * 1.6 + 10); belief(a, "Neues", 0.2); belief(a, "Teilen", -0.15); } s.treasury += 120; s.economy.scale("korn", 0.75); break;
      case "pilgrims": for (const a of A) { belief(a, "Glaube", 0.35); belief(a, "Teilen", 0.25); a.coins = Math.round(a.coins * 0.7); } break;
      case "refugees": // the harsh one: they own little, but they have been through it together
        for (const a of L) { a.coins = Math.round(a.coins * 0.3); belief(a, "Fremde", 0.3); belief(a, "Teilen", 0.3); for (const b of L) if (a !== b) s.setRel(a, b, (a.rel[b.info.id] ?? 0) + 0.12); } s.treasury = Math.round(s.treasury * 0.4); for (const g of ["korn", "mehl", "brot", "fleisch", "kaese", "bretter", "werkzeug", "naegel"]) s.economy.scale(g, 0.55); break;
    }
    if (this.start.land !== "valley" || this.start.story !== "settlers") s.addChron("event", `${T.story[this.start.story]} ${T.land[this.start.land]}`, [], 0);
  }
  progress(g: StartGoal): number {
    const s = this.s; switch (g) {
      case "town": return s.entw.stadt ? 1 : Math.min(0.95, s.reife.people() / 160); case "crowd": return s.reife.people() / GOAL.crowd; case "wise": return s.discovered.length / GOAL.wise;
      case "friends": { const L = s.nachbarn.towns; return L.length < 2 ? L.length * 0.2 : Math.min(...L.slice(0, 2).map((t) => clamp(t.stance / GOAL.friends))); }
      case "green": { const m = s.map; let n = 0, k = 0; for (const t of m.terrain) { if (t === "water" || t === "rock") continue; k++; if (t === "forest") n++; } return Math.min(s.dayAbs() / 720, n / Math.max(1, k) / GOAL.green); }
    }
  }
  daily() {
    const s = this.s; if (s.dayAbs() < 5) return; for (const g of this.start.goals) { if (this.done[g] !== undefined || this.progress(g) < 1) continue; this.done[g] = s.dayAbs(); s.festivalUntil = Math.max(s.festivalUntil, s.T + 14 * 60); for (const a of s.living()) s.life.addJoy(a, 0.05); s.addChron("festival", T.reached[g], [], 0); if (this.start.goals.every((x) => this.done[x] !== undefined)) s.addChron("event", T.all, [], 0); }
  }
  view(): StartView | undefined { const o = this.start; if (o.land === "valley" && o.story === "settlers" && !o.goals.length) return undefined; return { land: o.land, story: o.story, goals: o.goals.map((goal) => ({ goal, pct: this.done[goal] !== undefined ? 100 : Math.min(99, Math.floor(this.progress(goal) * 100)), done: this.done[goal] !== undefined })) }; }
}
