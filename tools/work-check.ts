// Checks who does which job: surplus farmers learn trades that are short, grain is sold only when it is really left over; the village check and the log limit.
// Usage: bun run tools/work-check.ts
import "../server/config.ts";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"; import { join } from "node:path"; import { tmpdir } from "node:os";
import { Sim } from "../server/sim.ts";
import { lage, lageText } from "../server/lage.ts";
import { trimLog } from "../server/ai/llm.ts";
const log = console.log; console.log = () => {};
let fails = 0, c = Date.now(); const ok = (x: boolean, what: string) => { log(`  ${x ? "ok" : "FAIL"}: ${what}`); if (!x) fails++; };
const s = new Sim(9); s.initFresh(); const e = s.economy as any, at = (doy: number) => { s.T = (360 + doy) * 1440 + 600; e.wantCache = undefined; (s as any).lastDay = s.dayAbs(); }, job = (j: string) => s.living().filter((a) => a.info.job === j), run = (n: number) => { for (let i = 0; i < n * 72; i++) { s.advance(20, c += 1000); s.outbox.length = 0; } };
run(1); const P = s.living().length;

at(200); e.g.korn = P * 1.6 * 280 / 0.75; e.sync(); ok(s.economy.spareFood() < 0, "a full barn in autumn is not spare grain"); const rich = P * 2.4 * 700 / 0.75;
e.g.korn = P * 200; e.sync(); const g0 = e.g.korn; for (let d = 200; d < 220; d++) { at(d); e.sellGrain(); } ok(e.g.korn === g0, "what is needed until the harvest is not sold");
s.setJob(s.living().find((a) => s.age(a) > 20)!, "merchant"); e.g.korn = rich; e.sync(); const t0 = s.treasury; for (let d = 200; d < 220; d++) { at(d); e.sellGrain(); } ok(e.g.korn < rich && s.treasury > t0, `what is really left over is sold: ${Math.round(rich - e.g.korn)} grain, ${Math.round(s.treasury - t0)} coins`);
at(60); const g1 = e.g.korn; for (let d = 60; d < 80; d++) { at(d); e.sellGrain(); } ok(e.g.korn === g1, "nothing is sold before the harvest is in"); ok(s.entw.surplus("korn") >= 0, "the traders follow the same rule");

at(200); for (const a of s.living()) if (s.age(a) >= 17 && !["baker", "miller", "smith", "merchant", "woodcutter", "priest", "teacher"].includes(a.info.job)) s.setJob(a, "farmer"); e.wantCache = undefined; e.lastRetrain = -99;
const f0 = job("farmer").length, T0 = e.demandTable(), healers = job("healer").length; ok(f0 > T0.want.farmer * 1.2 + 1, `${f0} farmers, ${T0.want.farmer} needed`); for (let d = 0; d < 60; d++) { at(200 + d); e.dailyRetrain(); } ok(job("farmer").length < f0, `surplus farmers learn a trade: ${f0} to ${job("farmer").length}`); ok(job("healer").length + job("carpenter").length + job("hunter").length > healers, "where people are missing"); e.wantCache = undefined; ok(job("farmer").length >= e.demandTable().want.farmer, "and the fields keep the people they need");
e.wantCache = undefined; const got = Array.from({ length: 40 }, () => s.economy.pickJob(undefined, "farmer")); ok(got.includes("farmer"), "newcomers may still farm");

at(210); const l = lage(s); ok(l.facts.length === 4 && !/undefined|NaN/.test(lageText(l)), "the village check has its figures"); e.g.bretter = 0; s.entw.projects.push({ id: "badehaus", done: 0, need: 100, started: s.dayAbs() - 3, miss: { bretter: 11 }, by: "a0", lastMsg: 0 } as any); const l2 = lage(s); ok(l2.notes.some((x) => x.includes("waits for 11 bretter")) && l2.notes.some((x) => x.startsWith("nothing left of")) && !l2.ok, "it reports work that waits and empty stores"); s.entw.projects.pop();
const dir = mkdtempSync(join(tmpdir(), "log-")), f = join(dir, "a.jsonl"), line = (i: number) => JSON.stringify({ i, x: "ü".repeat(40) }); writeFileSync(f, Array.from({ length: 1000 }, (_, i) => line(i)).join("\n") + "\n"); ok(!(await trimLog(f, 1e9)), "a small log stays"); ok(await trimLog(f, 50000), "a big log is cut"); const R = readFileSync(f, "utf8").trim().split("\n"); ok(R.every((x) => JSON.parse(x).x.length === 40) && JSON.parse(R.at(-1)!).i === 999 && R.length > 100 && R.length < 700, `its newer half stays, whole lines only (${R.length} of 1000)`); rmSync(dir, { recursive: true });
log(fails ? `${fails} FAILED` : "all ok"); process.exit(fails ? 1 : 0);
