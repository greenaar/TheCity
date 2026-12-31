// Checks the slim ticks: whoever puts the parts together has the same village as with complete ticks, for a fraction of the bytes (shared/takt.ts).
// Usage: bun run tools/ticks-check.ts
import "../server/config.ts";
import { Sim } from "../server/sim.ts";
import { Slim, whole, type StatePart } from "../shared/takt.ts";
import type { AgentState, ServerMsg } from "../shared/protocol.ts";
const log = console.log; console.log = () => {}; let fails = 0; const ok = (x: boolean, what: string) => { log(`  ${x ? "ok" : "FAIL"}: ${what}`); if (!x) fails++; };
type Tick = Extract<ServerMsg, { type: "tick" }>; const sort = (o: unknown): unknown => (o && typeof o === "object" && !Array.isArray(o) ? Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => [k, sort(v)])) : o), same = (a: unknown, b: unknown) => JSON.stringify(sort(JSON.parse(JSON.stringify(a)))) === JSON.stringify(sort(b));
const s = new Sim(9); s.initFresh(); let c = Date.now(), now = 0, big = 0, small = 0, wrong = 0, says = 0, inside = 0; const slim = new Slim(), agents = new Map<string, AgentState>(); let stats: Record<string, unknown> = {};
for (let i = 0; i < 1500; i++) {
  s.advance(1, c += 1000); s.outbox.length = 0; const m = s.tickMsg() as Tick; if (i === 700) { slim.reset(); agents.clear(); stats = {}; } // somebody loads another village
  const text = slim.encode(m, (now += 200)), p = JSON.parse(text) as Tick; big += JSON.stringify(m).length; small += text.length;
  stats = { ...stats, ...p.stats }; for (const k of p.gone ?? []) delete stats[k]; for (const a of p.agents) { const w = whole(agents.get(a.id), a as StatePart); if (w) agents.set(a.id, w); }
  for (const a of m.agents) { if (a.say) says++; if (a.inside) inside++; if (!same(a, agents.get(a.id))) wrong++; } if (!same(m.stats, stats)) wrong++;
}
ok(wrong === 0, `1500 ticks put together again without a difference (${says} with speech, ${inside} inside)`); ok(says > 0 && inside > 0, "entries came and went"); ok(small < big * 0.45, `${Math.round((small / big) * 100)} % of the bytes`);
ok(whole(undefined, { id: "x", mood: 1 }) === undefined, "a part without a beginning is ignored"); ok(!("say" in whole(m0(), { id: "x", say: null })!), "null takes an entry away");
function m0() { return { id: "x", x: 1, y: 1, needs: {}, say: { text: "a" } } as unknown as AgentState; }
log(fails ? `${fails} FAILED` : "all ok"); process.exit(fails ? 1 : 0);
