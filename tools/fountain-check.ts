// Checks for the fountain: the vote, the carving, the unveiling, a statue that looks like nobody behind its gate, the second head, and the save (server/bildhauer.ts).
// Usage: bun run tools/fountain-check.ts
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
import { STATUE } from "../server/bildhauer.ts";
const s = new Sim(7); s.initFresh(); run(s, 3); people(s, 125); build(s, "springbrunnen"); const f = s.bildhauer as any, b = f.house(), p = s.tiles.plaza; ok(!!b && Math.min(...p.map((q) => Math.hypot(q.x - b.x, q.y - b.y))) < 9, "the basin stands near the square"); ok(!s.buildings.some((o) => o !== b && o.door.x >= b.x && o.door.x < b.x + b.w && o.door.y >= b.y && o.door.y < b.y + b.h), "and in front of nobody's door");
day(s, 120, 0); f.daily(); ok(!!f.fig && f.fig.votes > 0 && f.fig.votes <= f.fig.of && !!s.agents.get(f.fig.id), "the town votes whose statue it will be"); ok(f.view().pct === 0, "nothing carved yet"); const q = reload(s).bildhauer as any; ok(q.fig?.name === f.fig.name && q.who === f.who, "the vote survives a restart");
let lv = 0; gate(s, "likeness", () => lv); workday(s, 10); const w = s.agents.get(f.who)!; w.task = undefined; ok(f.freeTime(w) && w.task!.kind === "meisseln", "the sculptor carves"); w.task!.onDone!(w); ok(f.done > 0, "and gets on"); f.done = STATUE.work; f.daily(); ok(f.up === s.dayAbs() && !f.odd && f.view().pct === undefined, "gate closed: the statue looks like the person"); ok(f.on(), "the water plays"); day(s, 300, 12); ok(!f.on(), "not in winter"); const id = f.fig.id; s.T += 1441 * 1440; f.daily(); ok(f.fig.id !== id && f.up === undefined, "after four years somebody else");
lv = 1; for (let i = 0; i < 60 && !f.odd; i++) { f.up = undefined; f.done = STATUE.work; f.daily(); } ok(f.odd && f.view().odd, "gate open: sometimes it looks like nobody in town"); ok(s.drama.hasMotion("statue_kopf"), "the council talks about a second head"); s.treasury = 200; f.registered = false; f.register(); s.drama.extMotions.statue_kopf!.apply(undefined as any, true); ok(s.treasury === 110 && !f.odd, "it costs 90");
fresh("wrong_face", "fountain_day");
log(fails ? `\n${fails} FAILED` : "\nall good");
process.exit(fails ? 1 : 0);
