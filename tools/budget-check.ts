// The performance budget: fails when the village becomes clearly slower or heavier than it is allowed to be. The limits have about a third of headroom;
// whoever needs more raises them here, on purpose. Triangles and draw calls need a browser: look at them with F3.
// Usage: bun run tools/budget-check.ts
import "../server/config.ts";
import { gzipSync } from "node:zlib";
import { readdirSync, statSync } from "node:fs";
import { bundle, needs } from "../server/buendel.ts";
import { LANG } from "../shared/i18n.ts";
import { Sim } from "../server/sim.ts";
import { Slim } from "../shared/takt.ts";
import type { ServerMsg } from "../shared/protocol.ts";
const log = console.log; console.log = () => {}; let fails = 0; const under = (what: string, v: number, max: number, unit: string) => { const ok = v <= max; log(`  ${ok ? "ok" : "FAIL"}: ${what}: ${Math.round(v * 100) / 100} ${unit} (at most ${max})`); if (!ok) fails++; };
/** how fast is this computer? the same arithmetic every time, so that a slow machine gets a longer leash */
const pace = () => { const t = performance.now(); let x = 1; const m = new Map<number, number>(); for (let i = 0; i < 400_000; i++) { x = (x * 16807) % 2147483647; m.set(x & 4095, (m.get(x & 4095) ?? 0) + 1); } return performance.now() - t + x * 0; };
pace(); const unit = () => Math.min(pace(), pace(), pace());
// Whole days in several villages, the first one only to let the engine compile everything: a single village differs by a third from one day to the next (a festival, an illness).
let c = Date.now(), s = new Sim(9), run = (_n: number) => {}; const points: number[] = [];
for (const seed of [2, 2, 5, 11, 17, 9]) { s = new Sim(seed); const v = s; v.initFresh(); run = (n) => { for (let i = 0; i < n; i++) { v.advance(1, c += 1000); v.outbox.length = 0; } }; run(1440); const u = unit(), t = performance.now(); run(4 * 1440); const ms = performance.now() - t; /* before and after: somebody else may be using the machine */ points.push(ms / 5760 / v.living().length / ((u + unit()) / 2) * 1e4); }
const n = s.living().length; under("a village minute, per person, against the pace of this computer", points.slice(1).reduce((a, b) => a + b) / (points.length - 1), 4.4, "points"); /* the build server gets 3.5 where a desktop computer gets 2.6: its memory is slower than its arithmetic */
type Tick = Extract<ServerMsg, { type: "tick" }>; const slim = new Slim(); let bytes = 0; for (let i = 0; i < 100; i++) { run(1); const j = slim.encode(s.tickMsg() as Tick, i * 200); if (i) bytes += j.length; }
under("an update for the browser, per person", bytes / 99 / n, 145, "bytes"); /* at midday; at night it is about 80 */ under("the whole village for a new visitor, packed", gzipSync(JSON.stringify(s.initMsg())).length / 1024, 280, "KB");
// The program comes in parts since the village oven (server/buendel.ts): what the first picture needs, and the scenes and the tab "Land", which follow by themselves.
const made = await bundle(`${import.meta.dir}/../client/main3d.ts`, LANG, { split: true }); if ("error" in made) { log(made.error); process.exit(1); } const kb = (p: { js: string }[]) => p.reduce((n, x) => n + gzipSync(x.js).length, 0) / 1024, later = [...made.parts].filter(([n]) => !made.first.includes(n)).map(([, p]) => p);
const js = [made.entry, ...made.parts.values()].map((p) => p.js).join("\n"), start = [made.entry, ...made.first.map((n) => made.parts.get(n)!)]; under("the program the first picture needs, packed", kb(start), 460, "KB"); const door = made.town[0]!, others = new Set<string>(), walk = (n: string) => { if (n === door || others.has(n)) return; others.add(n); for (const m of needs(made.parts.get(n)!.js)) walk(m); }, asked = new Set([...made.parts.values()].flatMap((p) => needs(p.js))); for (const n of made.parts.keys()) if (!asked.has(n)) walk(n); const grown = new Set(made.town.filter((n) => !others.has(n))), young = [...made.parts].filter(([n]) => !made.first.includes(n) && !grown.has(n)).map(([, p]) => p); under("the parts that follow, packed", kb(young), 200, "KB"); under("what only a grown town fetches, packed", kb([...grown].map((n) => made.parts.get(n)!)), 80, "KB");
under("parts that follow, but are fetched at the start", later.length >= 2 && !start.some((p) => p.js.includes("lgroup")) ? 0 : 1, 0, "");
under("models of later buildings: in the first part, or not found by the server", made.models.length && !made.models.some((n) => made.first.includes(n)) ? 0 : 1, 0, "");
under("the part for a grown town: not found by the server, or mixed up with the others", grown.size && !made.town.some((n) => made.first.includes(n)) ? 0 : 1, 0, "");
under("languages in the program", ["maturity: \"Hardships", "maturity:\"Hardships", "maturity:\"Härten", "maturity:\"Przeciwno"].filter((x) => js.includes(x)).length, 1, "");
const dir = `${import.meta.dir}/../client/assets/tex`; let tex = 0; try { for (const f of readdirSync(dir, { recursive: true }) as string[]) if (f.endsWith(".webp")) tex += statSync(`${dir}/${f}`).size; } catch { /* no textures here */ } under("all textures together", tex / 1048576, 9, "MB");
log(fails ? `${fails} FAILED` : "all ok"); process.exit(fails ? 1 : 0);
