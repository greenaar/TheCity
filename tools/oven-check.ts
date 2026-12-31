// Checks for the village oven: dough in the morning, bread in the afternoon, mixed-up loaves behind their gate, the stamps, and the save (server/backofen.ts).
// Usage: bun run tools/oven-check.ts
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
import { OFEN } from "../server/backofen.ts";
const s = new Sim(7); s.initFresh(); run(s, 3); people(s, 60); build(s, "backofen"); const f = s.backofen as any, b = f.house(); ok(!!b, "the oven stands"); let lv = 0; gate(s, "loaves", () => lv); day(s, 100, 1); f.daily(); const w = s.agents.get(f.who)!; ok(!!w, "somebody looks after the fire"); day(s, 101, 1); f.daily(); ok(f.today() && !f.mix, "baking day; gate closed: nothing gets mixed up"); for (const a of s.living()) a.task = undefined;
workday(s, 9); f.day = s.dayAbs(); for (let i = 0; i < 20 && !w.task; i++) f.freeTime(w); ok(w.task?.kind === "backofen", "the oven is heated"); s.economy.add("mehl", 50); const flour = s.economy.stock().mehl; const L: any[] = []; for (const a of s.living()) if (a !== w) for (let i = 0; i < 60 && !a.task; i++) if (f.freeTime(a)) L.push(a); ok(L.length > 1 && L.every((a) => a.task.kind === "teig"), `${L.length} bring dough`); ok(new Set(L.map((a) => a.info.homeId)).size === L.length, "one per household"); for (const a of L) { a.task.onDone(a); a.task = undefined; } ok(f.dough.length === L.length && s.economy.stock().mehl < flour, "it is made of flour"); { const q = reload(s).backofen as any; ok(q.dough.length === f.dough.length && q.who === f.who && q.today(), "dough and keeper survive a restart"); }
workday(s, 14); f.day = s.dayAbs(); f.tick(); ok(!f.mixes, "still nothing mixed up"); const a = L[0]; a.needs.hunger = 0.8; for (let i = 0; i < 30 && !a.task; i++) f.freeTime(a); ok(a.task?.kind === "brotholen", "and fetch their bread"); a.task.onDone(a); ok(a.needs.hunger < 0.6 && f.baked === 1, "a warm loaf fills"); ok(f.view().left === L.length - 1, "the rest is still lying there");
lv = 1; f.mix = true; f.told = false; const rel = JSON.stringify(L.map((x) => x.rel)); f.tick(); ok(f.mixes === 1 && f.view().mix, "gate open: whose is whose?"); ok(JSON.stringify(L.map((x) => x.rel)) !== rel, "neighbours fall out, or get on better"); ok(s.drama.hasMotion("ofen_stempel"), "the council talks about stamps"); s.treasury = 200; (s.drama as any).extMotions.ofen_stempel.apply({}, true); ok(f.stamps && s.treasury === 200 - OFEN.cost, "they cost money"); { const n = () => { let k = 0; for (let i = 0; i < 4000; i++) { f.last = -999; f.next = s.dayAbs(); f.day = undefined; f.daily(); if (f.mix) k++; } return k; }; const w1 = n(); f.stamps = false; const w0 = n(); ok(w0 > w1 * 4, `stamps help (${w0} to ${w1})`); }
day(s, 200, 1); f.dough = ["x"]; f.day = s.dayAbs() - 1; f.daily(); ok(!f.dough.includes("x"), "a new day, a new fire"); { const e = fresh("loaves_mixed", "cake_day"); ok(!e.backofen.house(), "without an oven they are only stories"); }
log(fails ? `${fails} failed` : "all ok"); process.exit(fails ? 1 : 0);
