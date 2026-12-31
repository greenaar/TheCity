// Checks for the steam shovel: driver and name, faster earthworks, spectators, the wrong garden behind its gate, filling in, flags, and the save (server/bagger.ts).
// Usage: bun run tools/shovel-check.ts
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
import { BAGGER } from "../server/bagger.ts";
const idle = (s: Sim, x = 0, y = 0) => { for (const a of s.living()) { if (a.inside?.startsWith("@")) continue; if (a.convId !== undefined) s.endConv(a.convId); a.task = undefined; a.inside = undefined; a.needs.energy = 1; a.needs.hunger = 0.1; if (x) { a.x = x + 0.5; a.y = y + 0.5; } } s.krank.healAll(); };

const s = new Sim(7); s.initFresh(); run(s, 3); people(s, 260); s.land.known.fill(1); const l0 = s.entw.law.bind(s.entw); s.entw.law = () => true; void l0; (s.entw as any).built.maschinenhaus = 1; ok(!!build(s, "baggerhalle"), "the shed is there"); const f = s.bagger as any, e = s.erdbau as any; let lv = 0; gate(s, "wrongdig", () => lv); const summer = (h: number) => { workday(s, h); while (s.season() === "winter" || s.isSunday()) { s.T += 1440; (s as any).lastDay = s.dayAbs(); } }; summer(6); f.daily(); const w = s.agents.get(f.who)!; ok(!!w && !!f.name, `it is called ${f.name}`); ok(f.speed() === BAGGER.speed && !f.view().at, "ready, nothing to dig");
let q: any; for (let i = 0; i < 40 && !q; i++) q = e.find("widen") ?? e.find("pond"); e.begin({ kind: "widen", tiles: q.tiles, cost: 0 }); const d0 = e.big.done; summer(6); f.daily(); ok(e.big.done > d0 && f.dug === 1, "a day of the shovel shows"); summer(10); ok(f.on() && !!f.view().at, "it digs at the site"); idle(s, f.view().at[0] + 2, f.view().at[1]); ok(f.duty(w) && w.task?.kind === "bagger", "the driver drives"); for (let i = 0; i < 100; i++) for (const a of s.living()) if (!a.task && !a.inside) f.duty(a); const A = s.living().filter((a) => a.task?.kind === "baggerschau"); ok(A.length > 2 && A.length <= 14, `${A.length} people watch`); e.big.done = e.big.need; f.daily(); ok(!e.big, "and the work gets finished");
for (let i = 0; i < 300; i++) f.daily(); ok(!f.holes, "gate closed: never in the wrong garden"); lv = 1; s.treasury = 500; const total = () => s.treasury + s.living().reduce((z, a) => z + a.coins, 0), m0 = total(); ok(f.wrong() && f.holes === 1 && Math.abs(total() - m0) < 1e-6 && s.drama.hasMotion("bagger_fahnen"), `gate open: a hole in the garden of ${f.view().garden}, and the village pays`); ok(f.speed() === 1, "until it is filled in, nothing else is dug"); const z = reload(s).bagger as any; ok(z.hole?.b === f.hole.b && z.name === f.name, "saved and loaded"); f.hole.done = BAGGER.mend; f.daily(); ok(!f.hole, "it is filled in"); s.treasury = 500; s.drama.extMotions.bagger_fahnen!.apply({} as any, true); ok(f.flags && s.treasury === 500 - BAGGER.cost, "red flags");
fresh("wrong_garden", "big_dig");
log(fails ? `${fails} FAILED` : "all ok"); process.exit(fails ? 1 : 0);
