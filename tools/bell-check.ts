// Checks for the bell foundry: metal, casting day with an audience, cooling, three bells of its own, then bells for the towns, the crack behind the gate, and the save (server/glocke.ts).
// Usage: bun run tools/bell-check.ts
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
gate(s, "crackedbell", () => open); const k = s.glocke as any; ok(!k.view(), "no foundry yet"); day(s, 30); ok(!!build(s, "glockengiesserei") && !!k.house(), "a bell foundry"); k.daily(); ok(!!k.who, "somebody digs the pit"); s.economy.add("eisen", 100); for (let i = 0; i < 120 && !k.cast; i++) { s.T += 1440; k.daily(); } ok(!!k.cast, `"${k.cast?.bell.name}" will be cast`); ok(k.view().next === k.cast.bell.name && k.view().days > 0, "the day is known");
s.T = k.cast.day * 1440 + 16.9 * 60; (s as any).lastDay = s.dayAbs(); ok(!k.on(), "not before the evening"); const seen = kinds(s, 24); ok(k.on(), "the metal runs"); ok(seen.has("glockenguss") && k.came > 3, `people watch: ${k.came}`); s.T = (k.cast.day + 1) * 1440; (s as any).lastDay = s.dayAbs(); k.daily(); ok(!!k.cool && !k.cast && k.view().cool > 0, "it cools"); nextDays(s, k, 9); ok(k.bells.length === 1 && k.view().list[0].f > 180, `it hangs in the church: ${k.bells[0]?.name}, ${k.bells[0]?.kg} kg, ${k.bells[0]?.f} Hz`);
const step = () => { s.T += 1440; k.daily(); }; for (let i = 0; i < 900 && k.bells.length < 3; i++) step(); ok(k.bells.length === 3 && new Set(k.bells.map((x: any) => x.name)).size === 3, "three bells, three names"); ok(k.bells[0].f < k.bells[1].f && k.bells[1].f < k.bells[2].f && k.bells[0].kg > k.bells[2].kg, "the biggest is the deepest"); town(s); for (let i = 0; i < 400 && !k.sold; i++) step(); ok(k.sold > 0 && k.bells.length === 3, "the next one is sold");
ok(!k.cracks, "gate shut: none cracks"); open = 1; for (let i = 0; i < 3000 && !k.cracks; i++) step(); ok(k.cracks > 0 && k.metal >= 55, "gate open: one cracks, and the metal is used again"); ok(s.drama.hasMotion("glocke_ruhe"), "the council talks about cooling longer"); pass(s, "glocke_ruhe"); ok(k.slow, "they cool twice as long"); const z = reload(s); ok(z.glocke.slow && z.glocke.bells.length === 3 && z.glocke.cracks === k.cracks, "saved and loaded");
open = 0; k.cool = undefined; k.cast = undefined; s.god("cracked_bell"); ok(k.bells.length === 2, "god mode: a bell cracks"); s.god("bell_rings"); ok(k.bells.length === 3, "and a new one rings"); const e = fresh("cracked_bell", "bell_rings"); ok(!e.glocke.view(), "no line without a foundry");
log(fails ? `${fails} FAILED` : "all ok"); process.exit(fails ? 1 : 0);
