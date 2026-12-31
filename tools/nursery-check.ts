// Checks for the day nursery: who looks after whom, the walk on the rope, one child too few or too many behind its gate, the caps, and the save (server/kinderstube.ts).
// Usage: bun run tools/nursery-check.ts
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
const s = new Sim(7); s.initFresh(); run(s, 3); people(s, 80); ok(!s.kinderstube.view(), "nothing without the house"); build(s, "kinderstube"); const f = s.kinderstube as any; ok(!!f.house(), "the house stands"); while (s.living().filter((a) => f.small(a)).length < 6) s.createAgent({ name: "Kim", surname: "Baker", sex: "f", age: 3, job: "child", homeId: s.buildings.find((b) => b.kind === "house")!.id } as any); f.daily(); const who = s.agents.get(f.who)!; ok(!!who && s.age(who) >= 20, "somebody looks after the children");
let lv = 0; gate(s, "headcount", () => lv); workday(s, 9); const K = s.living().filter((a) => f.small(a)); ok(f.on(), "open on workdays"); let n = 0; for (const k of K) for (let i = 0; i < 40; i++) { k.task = undefined; if (f.freeTime(k)) { n++; break; } } ok(n >= 4, `the smallest go there (${n} of ${K.length})`); const P = f.path(); ok(!!P && P.length > 2 && P.every(([x, y]: number[]) => !s.blocked[y! * s.map.width + x!] || P[0][0] === x), "there is a way across the square");
const b = f.house(); for (const k of K) { k.inside = b.id; k.task = { kind: "kinderstube", until: s.T + 300, activity: "idle", duration: 300 } as any; k.phase = "do" as any; } who.inside = b.id; who.task = { kind: "work", until: s.T + 300, activity: "working", duration: 300 } as any; s.T = s.dayAbs() * 1440 + 10 * 60 + 5; f.tick(); ok(!!f.out && f.out.kids >= 2, "at ten they set off on one rope"); const q = reload(s).kinderstube as any; ok(q.out?.kids === f.out.kids && q.who === f.who, "a restart does not lose anybody");
s.T = f.out.until + 1; f.tick(); ok(!f.out && f.walks === 1 && !f.lost && !f.oops, "gate closed: all of them come back");
lv = 1; let few = false, many = false; for (let i = 0; i < 1500 && !(few && many); i++) { f.last = -999; f.lost = undefined; f.extra = undefined; for (const k of K) { k.inside = b.id; k.task = { kind: "kinderstube", until: s.T + 300, activity: "idle", duration: 300 } as any; } f.out = { path: P, from: s.T - 60, until: s.T - 1, kids: K.length }; f.tick(); few ||= !!f.lost; many ||= !!f.extra; } ok(few, "gate open: sometimes one child too few"); ok(many, "and sometimes one too many"); ok(s.drama.hasMotion("stube_muetzen"), "the council talks about caps"); s.treasury = 100; f.registered = false; f.register(); s.drama.extMotions.stube_muetzen!.apply(undefined as any, true); ok(f.caps && s.treasury === 45 && f.view().caps, "numbered caps cost 55");
fresh("one_too_few", "nursery_song");
log(fails ? `\n${fails} FAILED` : "\nall good");
process.exit(fails ? 1 : 0);
