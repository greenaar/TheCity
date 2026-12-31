// Checks for the Land tab's list of what comes next: nearest first, honest numbers, nothing that has begun, nothing impossible (server/naechste.ts).
// Usage: bun run tools/next-check.ts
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
const town = (s: Sim) => { s.nachbarn.towns.push({ id: "t1", name: "Testing", side: "east", days: 2, cheap: "korn", dear: "tuch", base: "korn", until: 1e9, stance: 0.2, since: 0, trades: 0, people: [], asked: {} } as any); };
const kinds = (s: Sim, steps: number) => { const seen = new Set<string>(); run(s, steps, () => { for (const a of s.living()) if (a.task && a.phase === "do") seen.add(a.task.kind); }); return seen; };
const fresh = (a: any, b: any) => { const e = new Sim(3); e.initFresh(); const n = e.chronicle.length; e.god(a); e.god(b); ok(e.chronicle.length >= n + 2, "both events run in a new village"); return e; };
const s = new Sim(9); s.initFresh(); run(s, 30); const N = () => { (s.naechste as any).at = -1; return s.stats().upcoming ?? []; }, L = N(); ok(L.length >= 4 && L.length <= 6, L.map((n) => `${n.k}: ${n.need.join(", ")}`).join(" | ")); ok(L.every((n) => n.need.length > 0 && n.need.every((x) => x && !/undefined|NaN/.test(x))), "each one says what it waits for"); const st = s.stats() as any; ok(L.every((n) => st[n.k] === undefined), "nothing that has begun"); const pop = s.reife.people(), z = s.entw.waiting("zoo")!; ok(z.people === 80 && z.more.length > 0, `the zoo: ${z.people} people and ${z.more.join(", ")}`);
if (!s.hafen.coast()) ok(!s.entw.waiting("hafen"), "no harbour without a sea"); day(s, 200); for (const [k, id, people] of [["dairy", "kaeserei", 45], ["toys", "spielzeug", 55]] as const) { const w = s.entw.waiting(id)!; ok(w.people === people, `${k} from ${people} people`); } s.reife.people = () => 54; const t = N().find((n) => n.k === "toys"); ok(!!t && /^1 |: 1$/.test(t.need[0]!) || /noch 1 /.test(t?.need[0] ?? ""), `one short: ${t?.need[0]}`); s.reife.people = () => pop; build(s, "spielzeug"); s.spielzeug.daily(); ok(!N().some((n) => n.k === "toys"), "gone from the list once it is there");
{ const st2 = s.stats(), A = s.naechste.all(); ok(A.length > 12 && A.length === (st2.upcoming?.length ?? 0) + (st2.upcomingMore ?? 0) && new Set(A.map((n) => n.k)).size === A.length && (st2.upcoming ?? []).every((n) => A.some((x) => x.k === n.k)), `the whole list on request: ${A.length}, ${JSON.stringify(A).length} bytes`); ok(A.every((n) => n.need.length > 0), "each of those says what it waits for"); }
const T0 = performance.now(); for (let i = 0; i < 200; i++) s.naechste.view(st); const ms = (performance.now() - T0) / 200; ok(ms < 0.2, `costs ${ms.toFixed(3)} ms per update`);
log(fails ? `${fails} FAILED` : "all ok"); process.exit(fails ? 1 : 0);
