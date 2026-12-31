// [Performance] Slim ticks: five times a second only what changed since the last one, everything every five seconds.
// Clients ask for them with WS_SLIM; everybody else (old tabs, tools) keeps getting complete ticks.
import type { AgentState, ServerMsg } from "./protocol.ts";

/** part of a state; null = the entry is gone (nobody is inside, nothing is carried, nothing is said) */
export type StatePart = { id: string } & { [K in Exclude<keyof AgentState, "id">]?: AgentState[K] | null };
type Tick = Extract<ServerMsg, { type: "tick" }>;

export class Slim {
  private stats = new Map<string, string>(); private agents = new Map<string, Map<string, string>>(); private fullAt = -Infinity;
  /** the next tick is complete, e.g. after another village was loaded */
  reset() { this.fullAt = -Infinity; }
  encode(m: Tick, now: number): string {
    const full = now - this.fullAt > 5000; if (full) this.fullAt = now; // what is known stays: also a complete tick has to say what is gone
    const parts: string[] = [], gone: string[] = [], seen = new Set<string>(), L: string[] = [], alive = new Set<string>();
    for (const [k, v] of Object.entries(m.stats)) { const j = JSON.stringify(v); if (j === undefined) continue; seen.add(k); if (!full && this.stats.get(k) === j) continue; this.stats.set(k, j); parts.push(`${JSON.stringify(k)}:${j}`); }
    for (const k of this.stats.keys()) if (!seen.has(k)) { this.stats.delete(k); gone.push(k); }
    for (const a of m.agents) {
      alive.add(a.id); let old = this.agents.get(a.id); if (!old) this.agents.set(a.id, (old = new Map())); let out = "";
      for (const [k, v] of Object.entries(a)) { if (k === "id") continue; const j = JSON.stringify(v); if (j === undefined || (!full && old.get(k) === j)) continue; old.set(k, j); out += `,"${k}":${j}`; }
      for (const k of old.keys()) if ((a as unknown as Record<string, unknown>)[k] === undefined) { old.delete(k); out += `,"${k}":null`; }
      if (out) L.push(`{"id":${JSON.stringify(a.id)}${out}}`);
    }
    for (const id of this.agents.keys()) if (!alive.has(id)) this.agents.delete(id);
    return `{"type":"tick","time":${JSON.stringify(m.time)},"agents":[${L.join(",")}],"stats":{${parts.join(",")}}${gone.length ? `,"gone":${JSON.stringify(gone)}` : ""}}`;
  }
}

/** the whole state again; undefined as long as nothing complete has arrived for this person */
export function whole(old: AgentState | undefined, part: StatePart): AgentState | undefined {
  if (!old && (part.x === undefined || part.needs === undefined)) return undefined;
  const st = { ...old, ...part } as Record<string, unknown>; for (const k in part) if (st[k] === null) delete st[k]; return st as unknown as AgentState;
}
