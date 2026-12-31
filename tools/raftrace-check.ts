// Checks for the raft race: the day, the crews, the river, a raft that falls apart behind its gate, the rope, and the save (server/flossrennen.ts).
// Usage: bun run tools/raftrace-check.ts
import "../server/config.ts";
import { Sim } from "../server/sim.ts";
const log = console.log; console.log = () => {};
let fails = 0, c = Date.now(); const ok = (x: boolean, what: string) => { log(`  ${x ? "ok" : "FAIL"}: ${what}`); if (!x) fails++; };
const run = (s: Sim, steps: number, each?: () => void) => { for (let i = 0; i < steps; i++) { s.advance(10, c += 1000); s.outbox.length = 0; each?.(); } };
const gate = (s: Sim, g: string, v: () => number) => { const lv = s.reife.level.bind(s.reife); s.reife.level = (k) => (k === g ? v() : lv(k)); };
const reload = (s: Sim) => { const z = new Sim(1); z.load(JSON.parse(JSON.stringify(s.save()))); return z; };
/** jump to a day of the year, at an hour, without living through the time between */
const day = (s: Sim, doy: number, h = 0) => { const d = s.dayAbs(), y = Math.floor(d / 360) + (d % 360 >= doy ? 1 : 0); s.T = (y * 360 + doy) * 1440 + h * 60; (s as any).lastDay = s.dayAbs(); };
const fresh = (a: any, b: any) => { const e = new Sim(3); e.initFresh(); const n = e.chronicle.length; e.god(a); e.god(b); ok(e.chronicle.length >= n + 2, "both events run in a new village"); return e; };
/** people, however many there are: the check looks at rules, not at growth */
const people = (s: Sim, n: number) => { s.reife.people = () => n; };
/** a dry workday at an hour */
const workday = (s: Sim, h: number) => { let d = s.dayAbs(); s.T = d * 1440 + h * 60; while (s.isSunday()) s.T = ++d * 1440 + h * 60; (s as any).lastDay = s.dayAbs(); s.stormUntil = 0; s.festivalUntil = 0; };
import { ON_RAFT } from "../server/flossrennen.ts";
const s = new Sim(7); s.initFresh(); run(s, 3); while (s.living().filter((a) => s.age(a) >= 16 && s.age(a) < 58).length < 16) s.createAgent({ name: "Kim", surname: "Baker", sex: "f", age: 30, job: "farmer", homeId: s.buildings.find((b) => b.kind === "house")!.id } as any); const f = s.flossrennen as any; day(s, 171, 0); s.stormUntil = 0; people(s, 40); f.daily(); f.daily(); ok(f.day === undefined, "no race with 40 people");
people(s, 60); day(s, 60, 0); f.daily(); ok(f.day === undefined, "none in spring"); day(s, 172, 0); s.stormUntil = 0; f.daily(); ok(f.day === s.dayAbs() && f.teams.length === 3, "one race every summer, three crews"); ok(new Set(f.teams.flatMap((t: any) => t.ids)).size === 6, "of two people each, nobody twice");
const no = new Set(s.stege.rows()); let clear = true; for (let y = f.y0; y <= f.y1; y++) if (no.has(y) || y === s.map.ferry?.y) clear = false; ok(clear && f.y1 - f.y0 >= 8, "on a stretch without bridges and ferry");
let lv = 0; gate(s, "raftwreck", () => lv); s.T = s.dayAbs() * 1440 + 13.6 * 60; const a = s.agents.get(f.teams[0].ids[0])!; a.task = undefined; f.freeTime(a); ok((a.task as any)?.kind === "floss" && (a.task as any).enter === ON_RAFT, "in the afternoon the crews go on board"); const q = reload(s).flossrennen as any; ok(q.day === f.day && q.teams.length === 3, "a restart does not call it off");
s.T = s.dayAbs() * 1440 + 14.5 * 60; f.tick(); ok(f.start === s.T && f.view().on && f.teams.every((t: any) => t.breaks === undefined), "gate closed: they set off and nothing is loose"); s.T += 30; f.tick(); const v = f.view(); ok(v.teams.every((t: any) => t.p > 0.35 && t.p < 0.75), "after half an hour they are halfway"); s.T += 50; const m = s.treasury = 200; f.tick(); ok(f.n === 1 && !!f.best && s.treasury === m - 20 && !f.teams.length, "somebody wins 20 taler"); f.tick(); ok(f.n === 1, "once"); f.daily(); ok(f.n === 1 && f.year === Math.floor(s.dayAbs() / 360), "and next time next summer");
lv = 1; let broke = 0; for (let i = 0; i < 40 && !broke; i++) { f.clear(); f.call(); f.won = -1; s.T = s.dayAbs() * 1440 + 14.5 * 60; f.tick(); s.T += 45; f.tick(); broke = f.wrecks; } ok(broke === 1 && s.drama.hasMotion("floss_seil"), "gate open: one falls apart, and the council talks about rope"); s.treasury = 100; f.registered = false; f.register(); s.drama.extMotions.floss_seil!.apply(undefined as any, true); ok(f.rope && s.treasury === 60, "real rope costs 40"); f.clear(); f.daily(); ok(s.living().every((x) => x.inside !== ON_RAFT), "nobody is left on the water");
const e = fresh("raft_breaks", "raft_race"); ok(!!e.flossrennen, "and the village still stands");
log(fails ? `\n${fails} FAILED` : "\nall good");
process.exit(fails ? 1 : 0);
