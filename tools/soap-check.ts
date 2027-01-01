// Checks for the soap maker: bars, households, a quicker wash day, presents, orders, green people behind the gate, and the save (server/seife.ts).
// Usage: bun run tools/soap-check.ts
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
/** the next day that fits, at an hour */
const at = (s: Sim, h: number, fits = (_d: number) => true) => { let d = s.dayAbs() + 1; while (!fits(d)) d++; s.T = d * 1440 + h * 60; (s as any).lastDay = d; };
const town = (s: Sim) => { s.nachbarn.towns.push({ id: "t1", name: "Testing", side: "east", days: 2, cheap: "korn", dear: "tuch", base: "korn", until: 1e9, stance: 0.2, since: 0, trades: 0, people: [], asked: {} } as any); };
const kinds = (s: Sim, steps: number) => { const seen = new Set<string>(); run(s, steps, () => { for (const a of s.living()) if (a.task && a.phase === "do") seen.add(a.task.kind); }); return seen; };
/** some days at the same hour, until somebody does it */
const does = (s: Sim, kind: string, h: number, steps = 60, fits?: (d: number) => boolean) => { for (let i = 0; i < 7; i++) { at(s, h, fits); if (kinds(s, steps).has(kind)) return true; } return false; };
const pass = (s: Sim, id: string, yes = true) => { s.treasury = 900; return (s.drama as any).extMotions[id].apply({}, yes) as string; };
const nextDays = (s: Sim, m: any, n: number, each?: () => void) => { for (let i = 0; i < n; i++) { s.T += 1440; m.daily(); each?.(); } };
const fresh = (a: any, b: any) => { const e = new Sim(3); e.initFresh(); const n = e.chronicle.length; e.god(a); e.god(b); ok(e.chronicle.length >= n + 2, "both events run in a new village"); return e; };
const s = new Sim(9); s.initFresh(); run(s, 60); let open = 0;
gate(s, "greensoap", () => open); const k = s.seife as any; day(s, 60); ok(k.quick() === 1, "no quicker wash day without soap"); ok(!!build(s, "seifensiederei") && !!k.house(), "a soap house"); k.daily(); ok(!!k.who, "somebody boils"); nextDays(s, k, 30); ok(k.made > 20 && k.bars > 0, `${k.made} bars made`); ok(Object.values(s.geld.haus).some((h: any) => (h.seife ?? 0) > 0), "the households have soap"); ok(k.quick() < 0.8, "wash day is quicker"); ok(k.mods().length === 1, "less illness"); town(s); nextDays(s, k, 80); ok(k.sold > 0, `sold to the town: ${k.sold}`); ok(k.view().scent !== "", `scent: ${k.view().scent}`);
ok(does(s, "seifensieden", 8), "at the kettle"); const r0 = k.r.chance.bind(k.r); k.bars = 40; for (const a of s.living()) a.coins = Math.max(a.coins, 20); k.r.chance = () => true; let gave = false; for (let i = 0; i < 6 && !gave; i++) { at(s, 10); run(s, 60); gave = k.gifts > 0; } k.r.chance = r0; ok(gave, `presents: ${k.gifts}`);
ok(!k.batches, "gate shut: nobody is green"); open = 1; for (let i = 0; i < 4000 && !k.batches; i++) { s.T += 1440; k.last = -999; k.bars = 10; k.daily(); } ok(k.batches > 0 && k.green !== undefined, "gate open: a green batch"); const g = s.living().filter((a) => a.info.look.green); ok(g.length > 5, `${g.length} people are green`); ok(s.drama.hasMotion("seife_probe"), "the council talks about trying it first"); const z = reload(s); ok(z.seife.green === k.green && z.living().filter((a) => a.info.look.green).length === g.length, "saved and loaded, still green"); open = 0; nextDays(s, k, 7); ok(!s.living().some((a) => a.info.look.green) && k.view().green === undefined, "after some days everybody has their own colour again"); pass(s, "seife_probe"); ok(k.test, "tried on the maker first");
s.god("green_batch"); ok(k.green !== undefined, "god mode: green"); s.god("rose_soap"); ok(k.green === undefined && !s.living().some((a) => a.info.look.green), "rose soap washes it off"); const e = fresh("green_batch", "rose_soap"); ok(!e.seife.view(), "no line without a soap house");
log(fails ? `${fails} FAILED` : "all ok"); process.exit(fails ? 1 : 0);
