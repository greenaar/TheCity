// [Trades] Who gets a new post: the same choice for the dairy, the toy workshop, the exchange, the picture house and the tram (server/amt.ts).
import type { Job } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Rng } from "./rng.ts";

export const alive = (s: Sim, id?: string): Agent | undefined => { const a = id ? s.agents.get(id) : undefined; return a?.alive ? a : undefined; };
/** somebody of working age who is not needed elsewhere; `like` = how much the work suits them, `fits` = trades that know something about it */
export function choose(s: Sim, r: Rng, like: (a: Agent) => number, fits: Job[] = [], age: [number, number] = [18, 60]): Agent | undefined {
  const L = s.living().filter((x) => s.age(x) >= age[0] && s.age(x) < age[1] && !s.entw.isVisitor(x) && !x.inside?.startsWith("@") && !["priest", "monk", "innkeeper", "healer", "teacher", "child"].includes(x.info.job)); const busy = new Set(Object.values(s).map((m) => (m as { who?: unknown } | undefined)?.who)); /* rather somebody who has no other post */
  return L.length ? r.weighted(L, (x) => (busy.has(x.info.id) ? 0.1 : 1) * (0.05 + Math.max(0, like(x)) + (fits.includes(x.info.job) ? 0.5 : 0))) : undefined;
}
