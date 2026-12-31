// Checks the herds (server/herde.ts): births, slaughter, wolves, murrain, trade, shepherd, products follow the animals, save.
// Usage: bun run tools/herds-check.ts
import "../server/config.ts";
import { Sim } from "../server/sim.ts";
import { HERDE } from "../server/herde.ts";

const log = console.log; console.log = () => {};
let fails = 0, c = Date.now();
const ok = (x: boolean, what: string) => { log(`  ${x ? "ok" : "FAIL"}: ${what}`); if (!x) fails++; };
const s = new Sim(6); s.initFresh(); const h = s.herde as any;
h.daily(); const farms = s.buildings.filter((b) => b.kind === "farm"), n0 = h.total();
ok(n0.cows === farms.length * HERDE.cows && farms.every((b) => b.herd?.sheep === HERDE.sheep), `every farm has animals: ${n0.cows} cows, ${n0.sheep} sheep on ${farms.length} farms`);
/** only the herds, day by day (the whole village would take minutes) */
const pass = (days: number) => { for (let d = 0; d < days; d++) { s.T += 1440; h.daily(); } };
s.T = 1440 * 4; pass(62); const y = h.total().young; ok(y >= 4, `young in spring: ${y}`);
pass(140); ok(h.total().young === 0 && h.total().sheep > n0.sheep, `they grow up: ${h.total().sheep} sheep`);
for (const b of farms) { h.of[b.id].cows = 12; h.of[b.id].sheep = 22; }
const meat = s.economy.stock().fleisch; pass(255 - (s.dayAbs() % 360)); const w = h.total();
ok(w.cows <= farms.length * HERDE.maxCows && w.sheep <= farms.length * HERDE.maxSheep && s.economy.stock().fleisch > meat + 100, "late autumn: what the hay cannot feed becomes meat");
for (let y2 = 0; y2 < 8; y2++) pass(360);
const e = h.total(); ok(e.cows >= farms.length && e.cows <= farms.length * 11 && e.sheep >= farms.length * 2 && e.sheep <= farms.length * 24, `after nine years the herds are neither gone nor endless (${e.cows}, ${e.sheep})`);
const job = s.living().filter((a) => a.info.job === "shepherd"); ok(job.length >= 1, `a shepherd has been found: ${job[0]?.info.name}`);
const t = h.workTask(job[0]!, 90); ok(!!t && ["herde", "eco_stall", "eco_wool"].includes(t.kind), "and has work to do");
let lost = 0, kept = 0; for (let i = 0; i < 60; i++) { for (const b of farms) h.of[b.id].sheep = 10; if (h.wolves()) lost++; else kept++; } ok(lost > 10 && kept > 15, `the shepherd drives off more than half of the wolves (${kept} of 60)`);
for (const a of job) s.setJob(a, "farmer"); let without = 0; for (let i = 0; i < 60; i++) { for (const b of farms) h.of[b.id].sheep = 10; if (h.wolves()) without++; } ok(without === 60, "without one they take sheep every time");
const f = farms[0]!.id; h.of[f] = { cows: 6, sheep: 9, calves: 0, lambs: 0 }; const milk = h.cows(f); h.of[f].ill = 5; ok(milk === 6 && h.cows(f) === 3, "a murrain halves the milk");
const lead = s.living()[0]!; lead.coins = 900; s.treasury = 1000; h.of[f] = { cows: 0, sheep: 1, calves: 0, lambs: 0 }; for (const b of farms.slice(1)) h.of[b.id] = { cows: 9, sheep: 18, calves: 0, lambs: 0 };
const sum = s.living().reduce((n, a) => n + a.coins, 0) + s.treasury; h.trade(lead);
ok(h.of[f].cows === 1 && h.of[f].sheep === 3 && lead.coins !== 900 && Math.abs(s.living().reduce((n, a) => n + a.coins, 0) + s.treasury - sum) < 1, "caravans buy what is too many and refill an empty barn; no coin gets lost");
const again = new Sim(1); again.load(JSON.parse(JSON.stringify(s.save()))); ok(JSON.stringify(again.herde.of) === JSON.stringify(h.of), "saved");
log(fails ? `${fails} FAILED` : "all ok"); process.exit(fails ? 1 : 0);
