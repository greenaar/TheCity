// The performance budget: fails when the village becomes clearly slower or heavier than it is allowed to be. The limits have about a third of headroom;
// whoever needs more raises them here, on purpose. Triangles and draw calls need a browser: look at them with F3.
// Usage: bun run tools/budget-check.ts
import "../server/config.ts";
import { gzipSync } from "node:zlib";
import { readdirSync, statSync } from "node:fs";
import { oneLanguage } from "../server/einsprachig.ts";
import { LANG } from "../shared/i18n.ts";
import { Sim } from "../server/sim.ts";
import { Slim } from "../shared/takt.ts";
import type { ServerMsg } from "../shared/protocol.ts";
const log = console.log; console.log = () => {}; let fails = 0; const under = (what: string, v: number, max: number, unit: string) => { const ok = v <= max; log(`  ${ok ? "ok" : "FAIL"}: ${what}: ${Math.round(v * 100) / 100} ${unit} (at most ${max})`); if (!ok) fails++; };
/** how fast is this computer? the same arithmetic every time, so that a slow machine gets a longer leash */
const pace = () => { const t = performance.now(); let x = 1; const m = new Map<number, number>(); for (let i = 0; i < 400_000; i++) { x = (x * 16807) % 2147483647; m.set(x & 4095, (m.get(x & 4095) ?? 0) + 1); } return performance.now() - t + x * 0; };
pace(); const unit = Math.min(pace(), pace(), pace());
const s = new Sim(9); s.initFresh(); let c = Date.now(); const run = (n: number) => { for (let i = 0; i < n; i++) { s.advance(1, c += 1000); s.outbox.length = 0; } }; run(1440); const times: number[] = []; for (let k = 0; k < 5; k++) { const t = performance.now(); run(600); times.push((performance.now() - t) / 600); }
const n = s.living().length; under("a village minute, per person, against the pace of this computer", Math.min(...times) / n / unit * 1e4, 4, "points");
type Tick = Extract<ServerMsg, { type: "tick" }>; const slim = new Slim(); let bytes = 0; for (let i = 0; i < 100; i++) { run(1); const j = slim.encode(s.tickMsg() as Tick, i * 200); if (i) bytes += j.length; }
under("an update for the browser, per person", bytes / 99 / n, 110, "bytes"); under("the whole village for a new visitor, packed", gzipSync(JSON.stringify(s.initMsg())).length / 1024, 280, "KB");
const out = await Bun.build({ entrypoints: [`${import.meta.dir}/../client/main3d.ts`], target: "browser", minify: true, plugins: [oneLanguage(LANG)] }); const js = await out.outputs[0]!.text(); under("the program, packed", gzipSync(js).length / 1024, 590, "KB");
under("languages in the program", ["maturity: \"Hardships", "maturity:\"Hardships", "maturity:\"Härten", "maturity:\"Przeciwno"].filter((x) => js.includes(x)).length, 1, "");
const dir = `${import.meta.dir}/../client/assets/tex`; let tex = 0; try { for (const f of readdirSync(dir, { recursive: true }) as string[]) if (f.endsWith(".webp")) tex += statSync(`${dir}/${f}`).size; } catch { /* no textures here */ } under("all textures together", tex / 1048576, 9, "MB");
log(fails ? `${fails} FAILED` : "all ok"); process.exit(fails ? 1 : 0);
