// Checks for the detective: riddles, the trail, the secret admirer, the wrong person behind the gate, the apology, the two clues, and the save (server/detektei.ts).
// Usage: bun run tools/detective-check.ts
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
import { ADMIRER, DETEKTIV } from "../server/detektei.ts";
import { T } from "../server/text/detektei.ts";
const idle = (s: Sim, x = 0, y = 0) => { for (const a of s.living()) { if (a.inside?.startsWith("@")) continue; if (a.convId !== undefined) s.endConv(a.convId); a.task = undefined; a.inside = undefined; a.needs.energy = 1; a.needs.hunger = 0.1; if (x) { a.x = x + 0.5; a.y = y + 0.5; } } s.krank.healAll(); };

const s = new Sim(7); s.initFresh(); run(s, 3); people(s, 200); const p = build(s, "detektei"), f = s.detektei as any, b = f.house(); ok(!!p && !!b, "the office stands"); let lv = 0; gate(s, "wrongman", () => lv); workday(s, 6); s.krank.healAll(); f.daily(); const w = s.agents.get(f.who)!; ok(!!w && !f.case, "somebody has the magnifying glass, and waits");
f.next = 0; f.daily(); ok(!!f.case && !!T.cases[f.case.k] && f.view().case === T.cases[f.case.k]!.name, `the first riddle: ${f.view().case}`); ok(f.case.marks.length > 0 && f.case.marks.every(([x, y]: number[]) => s.walkable(y! * s.map.width + x!)), `a trail of ${f.case.marks.length} marks`);
workday(s, 11); idle(s); let trail = false; for (let i = 0; i < 40 && !trail; i++) { w.task = undefined; w.inside = undefined; f.freeTime(w); trail = (w.task as any)?.kind === "spurensuche"; } ok(trail && f.view().lens === w.info.id, "the detective follows it"); { const z = reload(s).detektei as any; ok(z.case?.k === f.case.k && z.who === f.who, "saved and loaded"); }
const seen = new Set<number>(); for (let i = 0; i < 30; i++) { if (!f.case) f.open(w); seen.add(f.case.k); const k = f.case.k; f.solve(w); f.open(w); if (f.case.k === k) fails++; } ok(seen.size > 4, `${seen.size} different riddles, never the same twice running`); ok(f.wrongs === 0 && f.n === 30, "gate closed: the innocent are left alone");
for (let i = 0; i < 200 && f.case?.k !== ADMIRER; i++) { f.case = undefined; f.open(w); } ok(f.case.k === ADMIRER && !!f.case.by, "behind a secret admirer there is a real person"); { const c = s.agents.get(f.case.for)!, by = f.case.by, r0 = c.rel[by] ?? 0; f.solve(w); ok((c.rel[by] ?? 0) > r0, "and it ends well"); }
lv = 1; f.open(w); const n = f.n, was = new Map(s.living().map((x) => [x.info.id, x.rel[w.info.id] ?? 0])); ok(f.accuse(w) && !!f.wrong && f.wrongs === 1 && f.n === n + 1 && s.drama.hasMotion("detektiv_beweis"), "gate open: the wrong person is accused"); const x = s.agents.get(f.wrong.id)!, r1 = x.rel[w.info.id] ?? 0; ok(r1 < was.get(x.info.id)! && f.view().wrong === x.info.name && !f.accuse(w), "who is not pleased; one at a time"); s.T = f.wrong.until * 1440 + 360; f.daily(); ok(!f.wrong && (x.rel[w.info.id] ?? 0) > r1, "later there is an apology");
s.treasury = 300; s.drama.extMotions.detektiv_beweis!.apply({} as any, true); ok(f.clues && s.treasury === 300 - DETEKTIV.cost, "the council asks for two clues");
fresh("wrong_culprit", "case_closed");
log(fails ? `${fails} FAILED` : "all ok"); process.exit(fails ? 1 : 0);
