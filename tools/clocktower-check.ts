// Checks for the clock tower: somebody winds it, watches, the wrong time behind its gate, who comes late, the sundial, and the save (server/uhrmacher.ts).
// Usage: bun run tools/clocktower-check.ts
import "../server/config.ts";
import { Sim } from "../server/sim.ts";
const log = console.log; console.log = () => {};
let fails = 0, c = Date.now(); const ok = (x: boolean, what: string) => { log(`  ${x ? "ok" : "FAIL"}: ${what}`); if (!x) fails++; };
const run = (s: Sim, steps: number, each?: () => void) => { for (let i = 0; i < steps; i++) { s.advance(10, c += 1000); s.outbox.length = 0; each?.(); } };
const gate = (s: Sim, g: string, v: () => number) => { const lv = s.reife.level.bind(s.reife); s.reife.level = (k) => (k === g ? v() : lv(k)); };
const reload = (s: Sim) => { const z = new Sim(1); z.load(JSON.parse(JSON.stringify(s.save()))); return z; };
const build = (s: Sim, id: string) => { const e = s.entw as any; s.treasury = Math.max(s.treasury, 9000); for (const g of ["bretter", "stein", "ziegel", "naegel", "eisen", "kalk", "glas", "werkzeug"]) s.economy.add(g, 900); e.projectVote(id, true); const p = e.projects.find((x: any) => x.id === id); if (p) { p.miss = {}; e.finishProject(p); } return p; };
/** jump to a day of the year, at an hour, without living through the time between */
const day = (s: Sim, doy: number, h = 0) => { const d = s.dayAbs(), y = Math.floor(d / 360) + (d % 360 >= doy ? 1 : 0); s.T = (y * 360 + doy) * 1440 + h * 60; (s as any).lastDay = s.dayAbs(); };
const fresh = (a: any, b: any) => { const e = new Sim(3); e.initFresh(); const n = e.chronicle.length; e.god(a); e.god(b); ok(e.chronicle.length >= n + 2, "both events run in a new village"); return e; };
/** people, however many there are: the check looks at rules, not at growth */
const people = (s: Sim, n: number) => { s.reife.people = () => n; };
/** a dry workday at an hour */
const workday = (s: Sim, h: number) => { let d = s.dayAbs(); s.T = d * 1440 + h * 60; while (s.isSunday()) s.T = ++d * 1440 + h * 60; (s as any).lastDay = s.dayAbs(); s.stormUntil = 0; s.festivalUntil = 0; };
import { SEIL } from "../server/seilbahn.ts";
import { UHR } from "../server/uhrmacher.ts";
const s = new Sim(7); s.initFresh(); run(s, 3); people(s, 100); build(s, "uhrturm"); const f = s.uhrmacher as any, b = f.house(); ok(!!b, "the tower stands"); let lv = 0; gate(s, "wrongclock", () => lv); day(s, 120, 1); f.daily(); const w = s.agents.get(f.who)!; ok(!!w && f.mods()[0].fleiss > 1, "somebody winds it, and work goes a little better"); for (const a of s.living()) { a.task = undefined; a.coins = 100; } for (let i = 0; i < 60; i++) f.daily(); ok(f.mended > 5, "watches are mended for money"); for (let i = 0; i < 900; i++) { s.T += 1440; f.daily(); } ok(!f.off, "gate closed: it is always right");
workday(s, 11.5); for (let i = 0; i < 20 && !w.task; i++) f.freeTime(w); ok(w.task?.kind === "uhrmacher", "it is wound up"); const a = s.living().find((x) => x !== w)!; for (let i = 0; i < 900 && !a.task; i++) f.freeTime(a); ok(a.task?.kind === "uhrschau", "people stand below at noon"); for (const x of s.living()) x.task = undefined;
lv = 1; for (let i = 0; i < 2000 && !f.off; i++) { s.T += 1440; f.daily(); } ok(f.off !== 0 && Math.abs(f.off) >= UHR.off[0] && Math.abs(f.off) <= UHR.off[1], `gate open: ${f.off} minutes`); ok(f.mods()[0].fleiss < 1 && f.view().off === f.off, "work suffers"); ok(s.drama.hasMotion("uhr_sonne"), "the council talks about a sundial"); { const q = reload(s).uhrmacher as any; ok(q.off === f.off && q.until === f.until, "it is still wrong after a restart"); }
const W = s.living().filter((x) => x.workId && x !== w && !["innkeeper", "baker"].includes(x.info.job) && s.age(x) > 16); f.off = -60; workday(s, 7.2); for (const x of W) for (let i = 0; i < 9 && !x.task; i++) f.misled(x); ok(W.some((x) => x.task?.kind === "uhr_spaet"), "slow: a second breakfast"); ok(W.every((x) => !x.task || x.task.duration < 75), "but not for longer than the clock is wrong"); for (const x of s.living()) x.task = undefined; f.off = 60; workday(s, 6.2); for (const x of W) for (let i = 0; i < 9 && !x.task; i++) f.misled(x); ok(W.some((x) => x.task?.kind === "uhr_frueh"), "fast: in front of locked doors"); for (const x of s.living()) x.task = undefined; f.off = 0; ok(!W.some((x) => f.misled(x)), "right: everybody on time");
f.off = -40; f.until = s.dayAbs(); f.daily(); ok(!f.off, "after some days it is set right"); s.treasury = 200; (s.drama as any).extMotions.uhr_sonne.apply({}, true); ok(f.dial && s.treasury === 200 - UHR.cost, "a sundial costs money"); { const n = () => { let k = 0; for (let i = 0; i < 6000; i++) { f.off = 0; f.last = -999; f.daily(); if (f.off) k++; } return k; }; const w1 = n(); f.dial = false; const w0 = n(); ok(w0 > w1 * 3, `and helps (${w0} to ${w1})`); } fresh("clock_wrong", "gift_hour");
log(fails ? `${fails} failed` : "all ok"); process.exit(fails ? 1 : 0);
