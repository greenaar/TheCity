// Checks the season reports (server/monatsbericht.ts): one at the end of every season, with its own file name.
// Usage: bun run tools/season-report-check.ts
import "../server/config.ts";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Sim } from "../server/sim.ts";
import { listReports, readReport } from "../server/monatsbericht.ts";

const log = console.log; console.log = () => {};
let fails = 0; const ok = (x: boolean, what: string) => { log(`  ${x ? "ok" : "FAIL"}: ${what}`); if (!x) fails++; };
const dir = mkdtempSync(join(tmpdir(), "thecity-rep-"));
const s = new Sim(2); s.initFresh(); s.bericht.dir = dir; s.T = 60 * 1440; s.bericht.start();
for (let d = 60; d < 365; d++) { s.T = d * 1440; s.bericht.daily(); }
const L = listReports(dir), ids = L.map((r) => r.id);
ok(["1-q1", "1-q2", "1-q3", "1-q4"].every((i) => ids.includes(i)) && L.filter((r) => r.kind === "quartal").length === 4, `four reports in a year: ${ids.join(", ")}`);
ok(new Set(L.map((r) => r.title)).size === L.length, `each named after its season: ${L[0]!.title}`);
ok(L[0]!.id === "1-q4" && !!readReport(dir, "1-q2", true) && readReport(dir, "../x") === null, "newest first, readable as text");
rmSync(dir, { recursive: true, force: true });
log(fails ? `${fails} FAILED` : "all ok"); process.exit(fails ? 1 : 0);
