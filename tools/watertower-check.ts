// Checks for the water tower: the pipes reach one house after the other, fewer people carry water, a burst pipe behind its gate, straw, and the save (server/wasserturm.ts).
// Usage: bun run tools/watertower-check.ts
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
import { TAPS } from "../server/wasserturm.ts";
const s = new Sim(7); s.initFresh(); run(s, 3); people(s, 160); build(s, "wasserturm"); const f = s.wasserturm as any, t = f.house(); ok(!!t, "the tower stands"); day(s, 100, 0); f.daily(); const w = s.agents.get(f.who)!; ok(!!w && f.taps.length === 0 && f.share() === 0, "somebody lays pipes, and no house has a tap yet");
let lv = 0; gate(s, "pipe", () => lv); workday(s, 9); w.task = undefined; s.treasury = 500; ok(f.freeTime(w) && w.task!.kind === "rohre", "the plumber starts"); f.dig(TAPS.house); const H = f.homes(), near = [...H].sort((a: any, b: any) => Math.hypot(a.x - t.x, a.y - t.y) - Math.hypot(b.x - t.x, b.y - t.y))[0]; ok(f.taps.length === 1 && f.taps[0] === near.id && s.treasury === 494, "the nearest house first, for 6 taler"); ok(f.tap(near.id) && !f.tap(H.find((b: any) => b !== near).id), "only that house has running water");
f.dig(TAPS.house * 99); ok(f.taps.length === H.length && Math.abs(f.share() - 1) < 1e-9 && new Set(f.taps).size === H.length, "in the end all of them"); ok(f.mods()[0].gesund < 1, "and people stay healthier"); s.living().forEach((a) => (a.task = undefined)); workday(s, 7); let carry = 0; for (let i = 0; i < 12; i++) run(s, 1, () => { carry += s.living().filter((a) => a.task?.kind === "wasser").length; }); ok(carry === 0, "nobody carries water in the morning any more"); const q = reload(s).wasserturm as any; ok(q.taps.length === H.length && q.tap(near.id), "the taps survive a restart");
for (let i = 0; i < 400; i++) f.daily(); ok(!f.burst, "gate closed: the pipes hold"); lv = 1; f.last = -999; f.straw = false; while (f.taps.length < 4) f.taps.push(f.taps[0]); for (let i = 0; i < 3000 && !f.burst; i++) f.daily(); ok(!!f.burst && f.burst.dry.length > 0 && !f.tap(f.burst.dry[0]), "gate open: one bursts, and houses are dry"); ok(!f.burst.ice, "water in spring"); ok(s.drama.hasMotion("rohr_stroh"), "the council talks about straw"); const x = f.burst.dry[0]; f.burst.done = TAPS.mend; f.daily(); ok(!f.burst && f.tap(x), "mended, the water is back"); day(s, 300, 12); f.crack(); ok(f.burst.ice && f.view().burst.ice, "in winter the street is an ice rink"); s.treasury = 200; f.registered = false; f.register(); s.drama.extMotions.rohr_stroh!.apply(undefined as any, true); ok(f.straw && s.treasury === 80, "straw costs 120");
fresh("pipe_bursts", "free_water");
log(fails ? `\n${fails} FAILED` : "\nall good");
process.exit(fails ? 1 : 0);
