// Checks the pace of the council: ordinary and urgent questions, building projects that wait their turn, the levy that rests while the chest is full (server/drama.ts, [Pacing]).
// Usage: bun run tools/council-check.ts
import "../server/config.ts";
import { Sim } from "../server/sim.ts";
const log = console.log; console.log = () => {};
let fails = 0; const ok = (x: boolean, what: string) => { log(`  ${x ? "ok" : "FAIL"}: ${what}`); if (!x) fails++; };
const s = new Sim(4); s.initFresh(); s.advance(5, 1.7e12); const D = s.drama as any, people = s.living(), real = s.living.bind(s);
const size = (n: number) => { (s as any).living = () => Array.from({ length: n }, (_, i) => people[i % people.length]!); };
const q = [60, 80, 110, 170, 400].map((n) => { size(n); return D.quota(); }); (s as any).living = real; ok(q.join() === "3,3,4,6,7", `three questions a season, more in a bigger place, at most seven (${q.join(", ")})`);
// an evening in the season: is a council called, and what stays on the agenda?
const evening = (held: { urgent?: boolean }[], agenda: any[]) => { const d = 90 * 4 + 40; D.councils = held.map((h) => ({ day: 90 * 4 + 6, kind: "tax", ...h })); D.agenda = agenda.slice(); D.lastCouncilDay = -99; D.councilBusy = false; let called = false; const t = D.timer; D.timer = (x: any) => { if (x.kind === "council") called = true; }; D.dailyCouncil(d); D.timer = t; return { called, left: D.agenda.map((x: any) => x.ext ?? x.kind).join() }; };
const work = { kind: "ext", ext: "entw_projekt", arg: "badehaus", prio: 3 }, talk = { kind: "strangers", prio: 2 }, need = { kind: "wolf_hunt", prio: 5 }, n = D.quota();
let e = evening(Array(n - 1).fill({}), [work, talk]); ok(e.called, "there is room for one more question");
s.treasury = 200; const built = (ago: number) => [...Array(n).fill({}), { work: true, day: 90 * 4 + 40 - ago }]; s.T = (90 * 4 + 40) * 1440; s.wunsch.pace = () => 99; /* the shorter wait while nothing is being built: wish-check.ts */ const gapOf = (x: number) => { s.treasury = x; return D.buildGap(); }; ok([gapOf(200), gapOf(4000), gapOf(20000)].join() === "24,12,6", "the fuller the chest, the sooner the next building: after 24, 12 or 6 days"); s.treasury = 200;
e = evening(built(8), [work, talk]); ok(!e.called && e.left === "entw_projekt", `the season is used up and something was built last week: the building waits, small talk is dropped (${e.left})`);
e = evening(built(30), [work, talk]); ok(e.called, "a month later it gets an evening of its own");
for (const ext of ["umbau", "erdbau"]) { e = evening(built(30), [{ kind: "ext", ext, prio: 3 }, talk]); ok(e.called, `${ext}: what is to be moved or dug has a turn of its own, like a building`); e = evening(built(8), [{ kind: "ext", ext, prio: 3 }, talk]); ok(!e.called && e.left === ext, `${ext}: and waits for it instead of being forgotten`); }
{ s.treasury = 20000; D.councils = []; D.agenda = [need, work]; D.pending = undefined; D.councilBusy = false; const kinds: string[] = [], v = D.applyVote; D.applyVote = (x: any) => { kinds.push(x.ext ?? x.kind); return ""; }; D.councilOpen(true); D.councilTally(); ok(D.councilBusy && D.pending?.ext === "entw_projekt", "after the urgent matter the building comes up on the same evening"); D.councilTally(); ok(kinds.join() === "wolf_hunt,entw_projekt" && !D.councilBusy, `both are decided (${kinds.join(", ")})`); D.applyVote = v; }
e = evening(Array(n + 3).fill({ urgent: true }), [work]); ok(e.called, "urgent questions do not use up the season");
e = evening(Array(n).fill({}), [need, work]); ok(e.called, "something urgent is always dealt with");
// levy
D.rules.tax = 0.05; const levy = (chest: number) => { for (const a of s.living()) a.coins = 200; s.treasury = chest; D.dailyEconomy(7); return s.living().reduce((m, a) => m + 200 - a.coins, 0); };
const poor = levy(500), rich = levy(50000); ok(poor > 0 && rich === 0, `the levy rests while the chest is full (${Math.round(poor)} coins, then ${Math.round(rich)})`); ok(levy(500) > 0, "and is due again when money is needed");
log(fails ? `${fails} FAILED` : "all ok"); process.exit(fails ? 1 : 0);
