// Checks for the stork nest: they come in spring, raise young, bring babies, leave in autumn; the chimney and the missing year behind their gate, the wheel, and the save (server/storchennest.ts).
// Usage: bun run tools/stork-check.ts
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
import { STORCH } from "../server/storchennest.ts";
const s = new Sim(7); s.initFresh(); run(s, 3); const f = s.storchennest as any; people(s, STORCH.people - 1); day(s, 20); for (let i = 0; i < 9; i++) f.daily(); ok(!f.at, "a hamlet is too small for storks"); people(s, 40); let lv = 0; gate(s, "nest", () => lv);
const spring = () => { for (let i = STORCH.come[0]; i <= STORCH.come[1] && !f.at && f.gone === undefined; i++) { day(s, i, 1); f.daily(); } }; day(s, 120); f.daily(); ok(!f.at, "nobody comes in summer"); spring(); ok(!!f.at && f.n === 1 && !f.flue && !!s.bById.get(f.at), "in spring a pair builds on a roof, not on the chimney"); const at = f.at; ok(f.mods()[0].geburt > 1, "and the village hopes for children"); ok(!!f.view().name, "the panel knows the house");
const d0 = f.since; s.T = (d0 + STORCH.hatch) * 1440 + 60; f.daily(); ok(f.young >= 2 && f.young <= 4 && f.raised === f.young && !f.view().fly, "young ones hatch"); const kid = s.living()[0]!; kid.birthAbs = s.T - 5; f.from = s.T - 100; f.daily(); ok(f.babies === 1, "a birth is put down to the storks"); s.T = (d0 + STORCH.fly) * 1440 + 60; f.daily(); ok(f.view().fly === true, "they learn to fly"); { const q = reload(s).storchennest as any; ok(q.at === at && q.young === f.young && q.babies === 1, "the nest survives a restart"); }
workday(s, 10); let n = 0; for (const a of s.living()) { a.task = undefined; for (let i = 0; i < 60 && !a.task; i++) if (f.freeTime(a)) n++; } ok(n > 0 && n <= STORCH.watch, "people stand below and look up"); day(s, STORCH.go[1], 1); f.daily(); ok(!f.at && f.young === 0, "in autumn they leave"); f.daily(); ok(!f.at, "and do not come back in the same year"); spring(); ok(f.at === at, "next spring it is the same roof"); day(s, 210); f.daily();
lv = 1; let flue = 0, gone = 0; for (let y = 0; y < 40; y++) { f.gone = undefined; spring(); if (f.flue) flue++; if (f.gone !== undefined) gone++; day(s, 210); f.daily(); } ok(flue > 3 && gone > 1, `gate open: ${flue} times on the chimney, ${gone} times nobody in 40 years`); ok(s.drama.hasMotion("storch_rad"), "the council talks about a cart wheel");
f.gone = undefined; f.at = undefined; f.year = -1; f.come(true); const H = s.bById.get(f.at)!, r = s.agents.get(H.residents!.find((id) => s.agents.get(id)?.alive)!)!; ok(f.flue && f.notes(r).length === 1, "those who live below know about the smoke"); s.treasury = 200; f.register(); (s.drama as any).extMotions.storch_rad.apply({}, true); ok(!!f.wheel && f.at === "wheel" && !f.flue && s.treasury === 200 - STORCH.price, "the wheel on the pole clears the chimney"); ok(s.freizeit.onPlay(f.wheel.x, f.wheel.y), "nobody builds on the pole"); let on = 0; for (let y = 0; y < 30; y++) { day(s, 210); f.daily(); f.gone = undefined; spring(); if (f.flue) on++; } ok(on === 0, "never again on a chimney");
fresh("nest_on_chimney", "stork_luck");
log(fails ? `\n${fails} FAILED` : "\nall good");
process.exit(fails ? 1 : 0);
