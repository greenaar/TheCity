// Checks for the scarecrow contest: the day, the fields, the winner, the crows, the scarecrow that is taken for the elder behind its gate, the signs, autumn, and the save (server/vogelscheuche.ts).
// Usage: bun run tools/scarecrow-check.ts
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
import { SCHEUCHE } from "../server/vogelscheuche.ts";
const idle = (s: Sim, x = 0, y = 0) => { for (const a of s.living()) { if (a.inside?.startsWith("@")) continue; if (a.convId !== undefined) s.endConv(a.convId); a.task = undefined; a.inside = undefined; a.needs.energy = 1; a.needs.hunger = 0.1; if (x) { a.x = x + 0.5; a.y = y + 0.5; } } s.krank.healAll(); };

const s = new Sim(7); s.initFresh(); run(s, 3); const f = s.scheuchen as any; people(s, SCHEUCHE.people - 1); day(s, SCHEUCHE.to, 5); s.stormUntil = 0; f.daily(); ok(f.view() === undefined, "too few people: no contest");
people(s, 120); let lv = 0; gate(s, "lookalike", () => lv); day(s, SCHEUCHE.to, 5); s.stormUntil = 0; f.daily(); const v = f.view(); ok(v?.list?.length >= 3 && v.list.length <= SCHEUCHE.entries && f.today(), `${v?.list?.length} scarecrows are put up`);
ok(v.list.every(([x, y]: number[]) => s.map.terrain[y! * s.map.width + x!] === "field"), "all on the fields"); ok(new Set(f.list.map((q: any) => s.agents.get(q.id)!.info.homeId)).size === f.list.length, "one from each household"); ok(f.mods()[0]?.feld === SCHEUCHE.seed, "more seed stays in the ground");
s.T = s.dayAbs() * 1440 + 9 * 60; idle(s); const mine = s.agents.get(f.list[0].id)!; ok(f.freeTime(mine) && mine.task?.kind === "scheuche", "in the morning people stuff straw"); s.T = s.dayAbs() * 1440 + 14 * 60; idle(s, f.list[1].at[0], f.list[1].at[1]); const w = s.living().find((x) => !f.list.some((q: any) => q.id === x.info.id) && s.age(x) > 6 && !s.entw.isVisitor(x) && !x.inside)!; for (let i = 0; i < 300 && !w.task; i++) f.freeTime(w); ok(w.task?.kind === "scheuchschau", "in the afternoon others come to look");
s.treasury = 200; s.T = s.dayAbs() * 1440 + 15.1 * 60; f.tick(); ok(f.win !== undefined && s.treasury === 200 - SCHEUCHE.prize && f.n === 1, `${f.best} wins the prize`); ok(!f.twin, "gate closed: nobody takes it for a person"); f.tick(); ok(f.n === 1, "there is one winner a year");
{ const z = reload(s).scheuchen as any; ok(z.list.length === f.list.length && z.win === f.win && z.n === 1, "saved and loaded"); }
s.T += 1440; f.daily(); ok(!f.today() && f.list.length > 0, "they stay on the fields"); f.daily(); ok(f.n === 1 && !f.today(), "and there is no second contest");
lv = 1; f.mistake(); ok(!!f.twin && f.view().as !== undefined && s.drama.hasMotion("scheuche_schild"), `gate open: one is taken for ${f.view().as}, and the council talks about signs`); { s.T = s.dayAbs() * 1440 + 11 * 60; const t = f.list[f.twin.i]; idle(s, t.at[0], t.at[1]); const q = s.living().find((x) => x.info.id !== f.twin.who && s.age(x) > 12 && !s.entw.isVisitor(x) && !x.inside)!; s.stormUntil = 0; for (let i = 0; i < 2000 && !q.task; i++) f.freeTime(q); ok(q.task?.kind === "strohrat", "somebody asks it for advice"); }
s.T += 13 * 1440; f.daily(); ok(!f.twin, "after some days it is noticed"); f.mistake(); s.drama.extMotions.scheuche_schild!.apply({} as any, true); ok(f.signs && !f.twin, "with signs round their necks they are only straw");
{ const [x, y] = f.list[0].at, n = f.list.length; s.map.terrain[y * s.map.width + x] = "grass"; f.daily(); ok(f.list.length === n - 1, "where the field is gone, the scarecrow goes too"); } day(s, SCHEUCHE.end, 5); f.daily(); ok(!f.list.length && !f.mods().length, "in autumn they are taken away");
{ const e = fresh("wrong_elder", "scarecrow_day"); ok(e.scheuchen.twins === 0 || !!e.scheuchen.twin, "and god mode does not ask about the gate"); }
log(fails ? `${fails} FAILED` : "all ok"); process.exit(fails ? 1 : 0);
