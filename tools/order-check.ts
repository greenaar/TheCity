// Checks crime and order (server/ordnung.ts): spared young villages, cases, clues, wrong verdicts and their correction, robbers, posse, save.
// Usage: bun run tools/order-check.ts
import "../server/config.ts";
import { Sim } from "../server/sim.ts";
const log = console.log; console.log = () => {};
let fails = 0, c = Date.now(); const ok = (x: boolean, what: string) => { log(`  ${x ? "ok" : "FAIL"}: ${what}`); if (!x) fails++; };
const run = (s: Sim, steps: number, each?: () => void) => { for (let i = 0; i < steps; i++) { s.advance(10, c += 1000); s.outbox.length = 0; each?.(); } };
const s = new Sim(10); s.initFresh(); run(s, 144); const o = s.ordnung as any, asked: string[] = []; (s.drama as any).motion = (q: any) => asked.push(q.ext);
const days = (n: number) => { for (let i = 0; i < n; i++) { s.T += 1440; o.daily(); s.outbox.length = 0; } };
days(300); ok(!o.cases.length && !o.band && o.danger() === 0 && !o.holdUp(100), "a young village has neither poachers nor robbers");
const L = s.living().filter((a) => s.age(a) >= 20 && a.info.job !== "priest"), W = L[0]!; s.setJob(W, "watchman"); const thief = L[1]!, victim = L[2]!;
for (let i = 0; i < 25; i++) { o.open("theft", thief, victim); s.drama.rep[thief.info.id] = 0; days(40); } ok(o.solved >= 5 && o.errors <= o.solved * 0.15, `there the watch only accuses when it is sure (${o.solved} solved, ${o.errors} wrong)`);
Object.assign(s.reife, { level: () => 1, open: () => true }); o.robbers = () => {}; o.solved = 0; o.errors = 0; o.cleared = 0; o.wrong = []; for (let i = 0; i < 60; i++) { s.drama.rep = {}; o.open("theft", L[3 + (i % 6)]!, victim); for (const a of L) a.coins = i % 2 ? 5 : 40; days(30); }
ok(o.solved > 5 && o.errors > 0 && o.errors < o.solved * 1.2, `in a grown one the court can be wrong (${o.solved} right, ${o.errors} wrong)`); ok(o.cleared > 0, `and the truth may come out later (${o.cleared})`);
const w = L[5]!; o.wrong = [{ who: w.info.id, culprit: thief.info.id, kind: "theft", day: 0, by: W.info.id }]; s.drama.rep = {}; for (let i = 0; i < 2000 && o.wrong.length; i++) o.truth(); ok(s.drama.repOf(w) > 0.2 && s.drama.repOf(thief) < 0, "then the innocent get their good name back"); ok(s.economy.stock().fleisch > 0, "poachers bring in meat"); delete o.robbers;
// robbers
o.raise(4); let held = 0; for (let i = 0; i < 400; i++) if (o.holdUp(100)) held++; ok(held > 30 && held < 160 && o.band.known, `a band holds up some of the carts (${held} of 400)`);
asked.length = 0; s.treasury = 1000; o.asked = -999; s.T += 1440; o.band.since = s.dayAbs(); o.robbers(s.dayAbs()); ok(asked.includes("raub_zug"), "the council is asked for a posse");
let won = 0, lost = 0; const alive = s.living().length; for (let i = 0; i < 40; i++) { o.raise(4); s.treasury = 1000; (s.drama as any).extMotions.raub_zug.apply({}, true); if (o.band) lost++; else won++; } ok(won > 8 && lost > 3 && s.living().length === alive, `it can win or lose, nobody dies (${won}:${lost})`);
o.raise(4); o.band.known = true; const f = o.band.force; const bad = L[6]!; bad.info.conscience = 0.2; o.onBanished(bad); ok(o.band.force > f, "whoever is banished may join them"); s.T += 140 * 1440; o.robbers(s.dayAbs()); ok(!o.band, "in the end they move on by themselves");
o.raise(3); o.open("poaching", thief); const again = new Sim(1); again.load(JSON.parse(JSON.stringify(s.save()))); ok(again.ordnung.band?.force === 3 && again.ordnung.cases.length === o.cases.length, "saved");
log(fails ? `${fails} FAILED` : "all ok"); process.exit(fails ? 1 : 0);
