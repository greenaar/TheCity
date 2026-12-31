// Checks for the hedge maze: it grows, people walk in it, somebody is late for supper behind its gate, the stool, and the save (server/irrgarten.ts).
// Usage: bun run tools/maze-check.ts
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
import { MAZE } from "../server/irrgarten.ts";
const s = new Sim(7); s.initFresh(); run(s, 3); people(s, 115); build(s, "irrgarten"); const f = s.irrgarten as any; f.daily(); ok(!!f.house() && f.height() === MAZE.small && !!s.agents.get(f.who), "planted knee-high, and somebody clips it"); f.planted = s.dayAbs() - 540; const h = f.height(); ok(h > 0.55 && h < 0.65, "after a year and a half it is halfway up"); f.planted = s.dayAbs() - 2000; ok(f.height() === 1, "and after three years full-grown");
let lv = 0; gate(s, "hedge", () => lv); f.planted = s.dayAbs() - 1100; day(s, 120, 0); workday(s, 11); const a: any = s.living().find((x) => s.age(x) > 20 && x.info.id !== f.who)!; let went = false; for (let i = 0; i < 400 && !went; i++) { a.task = undefined; went = f.freeTime(a) && a.task?.kind === "irrgarten"; } ok(went, "people walk in it"); const n = f.n; a.task!.onDone!(a); ok(f.n === n + 1, "and most find the bench");
for (let i = 0; i < 300; i++) f.daily(); ok(f.plan === undefined, "gate closed: everybody is home for supper"); lv = 1; for (let i = 0; i < 400 && f.plan === undefined; i++) f.daily(); ok(f.plan !== undefined, "gate open: one evening somebody is not"); a.inside = f.house().id; a.task = { kind: "irrgarten", until: s.T + 9e3, activity: "exploring", duration: 9e3 } as any; s.T = f.plan + 1; f.tick(); ok(f.lost?.id === a.info.id && f.view().lost === a.info.name && f.losses === 1, "still in there"); ok(s.drama.hasMotion("irr_hocker"), "the council talks about a stool");
const q = reload(s).irrgarten as any; ok(q.lost?.id === a.info.id && q.planted === f.planted, "also after a restart"); s.T = f.lost.until + 1; f.tick(); ok(!f.lost && a.task!.until <= s.T, "in the end there is a way out"); s.treasury = 100; f.registered = false; f.register(); s.drama.extMotions.irr_hocker!.apply(undefined as any, true); ok(f.stool && s.treasury === 55, "the stool costs 45"); s.T = Math.floor(s.T / 1440) * 1440 + 23 * 60; ok(!f.on(), "closed at night");
fresh("lost_in_maze", "maze_prize");
log(fails ? `\n${fails} FAILED` : "\nall good");
process.exit(fails ? 1 : 0);
