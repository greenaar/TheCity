// Checks for the evening classes: lamps, pupils, a second trade, stepping in where hands are missing, two teachers behind the gate, and the save (server/abend.ts).
// Usage: bun run tools/evening-check.ts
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
gate(s, "twoteachers", () => open); const k = s.abend as any; const P = s.living().filter((a) => s.age(a) > 20 && a.info.job === "farmer"); if (!k.teacher()) s.economy.becomes(P.pop()!, "teacher"); if (!k.house()) ok(!!build(s, "schulhaus") || !!build(s, "school") || s.buildings.some((b) => b.kind === "school"), "a school");
k.daily(); ok(!s.drama.hasMotion("abend_licht"), "not in a small village"); const heads = s.reife.people.bind(s.reife); s.reife.people = () => 70; s.treasury = 400; nextDays(s, k, 2); ok(s.drama.hasMotion("abend_licht"), "the council talks about lamps"); ok(!k.view(), "no line without lamps"); pass(s, "abend_licht"); ok(k.lamps && s.treasury === 875, "lamps, paid for");
const want: any = { smith: 2 }, have: any = { smith: 0, farmer: 20 }, dt = s.economy.demandTable; (s.economy as any).demandTable = () => ({ want, have }); nextDays(s, k, 20); const ids = Object.keys(k.pupils); ok(ids.length >= 3 && ids.length <= 10, `${ids.length} pupils`); ok(ids.some((id) => k.pupils[id].job === "smith"), "somebody learns the trade that is short of hands");
ok(does(s, "abendschule", 18.5, 40, (d) => [1, 3, 5].includes(d % 7)), "they sit in school in the evening"); ok(ids.some((id) => k.pupils[id]?.skill > 0), "and learn something"); at(s, 19, (d) => d % 7 === 2); ok(!k.on(), "not on the other evenings");
const id = ids.find((x) => k.pupils[x]?.job === "smith")!, a = s.agents.get(id)!; have[a.info.job] = 20; for (const x of Object.values(k.pupils) as any[]) x.skill = 0.5; k.pupils[id].skill = 1; const from = a.info.job; k.next = 0; k.stepIn(); ok(a.info.job === "smith" && k.helped === 1, `${from} steps in as ${a.info.job}`); ok(k.pupils[id].job === from && k.pupils[id].skill === 1, "the old trade is not forgotten"); k.next = 0; want.smith = 0; k.stepIn(); ok(k.helped === 1, "nobody steps in when nobody is missing"); (s.economy as any).demandTable = dt;
ok(!k.quarrels, "gate shut: nobody quarrels"); open = 1; for (let i = 0; i < 4000 && !k.quarrels; i++) { s.T += 1440; k.last = -999; k.came = 3; k.daily(); } ok(k.quarrels > 0, "gate open: two teachers teach the opposite"); ok(s.drama.hasMotion("abend_buch"), "the council talks about a book"); pass(s, "abend_buch"); ok(k.book, "one book for both");
const z = reload(s); ok(z.abend.lamps && z.abend.book && z.abend.helped === k.helped && Object.keys(z.abend.pupils).length === Object.keys(k.pupils).length, "saved and loaded"); s.reife.people = heads; const e = fresh("teachers_quarrel", "bright_evening"); ok(!e.abend.view(), "no line without lamps");
log(fails ? `${fails} FAILED` : "all ok"); process.exit(fails ? 1 : 0);
