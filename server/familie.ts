// [Family] Family tree and life story of a person (server/familie.ts, class Familie, sim.familie).
// The tree is read from AgentInfo.parents and the marriages. For the story the chronicle entries that name somebody are kept per person,
// because the chronicle itself only holds the last 600 entries.
import { DAYS_PER_YEAR, MINUTES_PER_DAY, type ChronicleEntry, type FamilyView, type KinView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import { isDeparture } from "./text/sim.ts";
import { T } from "./text/familie.ts";

/** entries kept per person; the kinds that make a life (everyday "misc" stays out) */
const KEEP = 14, KINDS: ChronicleEntry["kind"][] = ["birth", "death", "event", "discovery", "conflict", "festival", "arrival"];
interface Entry { y: number; d: number; t: string }
export interface FamilieSave { v: 1; of: Record<string, Entry[]> }

export class Familie {
  private of: Record<string, Entry[]> = {};
  constructor(private s: Sim) {}
  save(): FamilieSave { return { v: 1, of: this.of }; }
  load(d?: FamilieSave) { this.of = d?.of ?? {}; if (!d) for (const e of this.s.chronicle) this.note(e); }
  /** every new chronicle entry (sim.addChron); only the first few names are what the entry is about */
  note(e: ChronicleEntry) {
    if (!KINDS.includes(e.kind)) return;
    for (const id of e.agentIds.slice(0, 3)) { const L = (this.of[id] ??= []); L.push({ y: e.year, d: e.day, t: e.text }); if (L.length > KEEP) L.splice(1, 1); } // the beginning stays
  }
  private kin(a: Agent): KinView {
    const s = this.s, end = a.alive ? undefined : isDeparture(a.cause) ? "left" as const : "dead" as const;
    return { id: a.info.id, name: a.info.name, age: Math.max(0, Math.floor(((a.alive ? s.T : a.deathAbs ?? s.T) - a.birthAbs) / (DAYS_PER_YEAR * MINUTES_PER_DAY))), ...(end ? { end } : {}) };
  }
  detail(a: Agent): { family: FamilyView; story: string[] } {
    const s = this.s, all = [...s.agents.values()], id = a.info.id, P = a.info.parents;
    const get = (ids: readonly string[]) => ids.map((x) => s.agents.get(x)).filter((x): x is Agent => !!x);
    const parents = get(P), kids = all.filter((x) => x.info.parents.includes(id)), sp = a.spouse ? s.agents.get(a.spouse) : undefined;
    // the other parent of the children counts as well (a spouse who died is forgotten in `spouse` when somebody marries again)
    const partners = [...new Set([...(sp ? [sp] : []), ...get(kids.flatMap((k) => k.info.parents.filter((x) => x !== id)))])];
    const old = (L: Agent[]) => L.sort((x, y) => x.birthAbs - y.birthAbs).map((x) => this.kin(x));
    const family: FamilyView = {
      grandparents: old([...new Set(get(parents.flatMap((p) => p.info.parents)))]), parents: old(parents), partners: old(partners),
      siblings: old(all.filter((x) => x !== a && P.length > 0 && x.info.parents.some((p) => P.includes(p)))), children: old(kids),
      grandchildren: old(all.filter((x) => x.info.parents.some((p) => kids.some((k) => k.info.id === p)))),
    };
    const story = (this.of[id] ?? []).map((e) => `${T.date(e.y, e.d)}: ${e.t}`);
    const by = Math.floor(a.birthAbs / (DAYS_PER_YEAR * MINUTES_PER_DAY)) + 1;
    if (a.birthAbs < 0) story.unshift(T.before(1 - by));
    if (!a.alive && a.deathAbs !== undefined) { const d = Math.floor(a.deathAbs / MINUTES_PER_DAY); story.push(`${T.date(Math.floor(d / DAYS_PER_YEAR) + 1, (d % DAYS_PER_YEAR) + 1)}: ${T.end(isDeparture(a.cause), a.cause ?? "")}`); }
    return { family, story };
  }
}
