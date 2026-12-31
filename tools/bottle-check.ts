// Checks for the message in a bottle: who finds it, the letters, the visit, the letter for somebody else behind its gate, the box, and the save (server/flaschenpost.ts).
// Usage: bun run tools/bottle-check.ts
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
const s = new Sim(7); s.initFresh(); run(s, 3); const f = s.flaschenpost as any; day(s, 100, 0); people(s, 20); for (let i = 0; i < 40; i++) f.daily(); ok(!f.lies && !f.view(), "no bottle comes to a hamlet");
people(s, 45); f.daily(); f.next = s.dayAbs(); f.daily(); ok(!!f.lies && s.fluss.bank().some((p) => p.x === f.lies.x && p.y === f.lies.y), "with 35 people one lies on the bank"); let dry = 0; for (let i = 0; i < 60; i++) { f.wash(); const k = f.lies.y * s.map.width + f.lies.x; if (s.map.terrain[k - 1] !== "water" && s.map.terrain[k + 1] !== "water") dry++; } ok(!dry, "always at the edge of the water"); const old = s.eisenbahn.legs; s.eisenbahn.legs = [{ path: s.fluss.bank() } as any]; f.lies = undefined; ok(!f.wash() && !f.lies, "and never between the rails"); s.eisenbahn.legs = old; f.wash(); const q = reload(s); ok(JSON.stringify((q.flaschenpost as any).lies) === JSON.stringify(f.lies), "it still lies there after a restart");
let lv = 0; gate(s, "letter", () => lv); const A = f.adults(), a = A[0], j = a.info.id; f.found(a); ok(f.friend?.who === j && f.friend.mine && f.letters === 1 && !f.lies, "whoever finds it has a pen friend and owes an answer"); ok(f.notes(a).length === 1, "and thinks of it");
f.friend.mine = undefined; f.friend.next = s.dayAbs(); f.friend.n = 1; f.daily(); ok(f.letters === 2 && f.friend.mine, "an answer brings the next letter"); const g = reload(s).flaschenpost as any; ok(g.friend?.name === f.friend.name && g.letters === 2, "the friendship survives a restart");
workday(s, 10); s.reife.people = () => 45; a.task = undefined; let sent = false; for (let i = 0; i < 60 && !sent; i++) { if (f.freeTime(a)) sent = a.task?.kind === "flasche_antwort"; } ok(sent, "the finder walks down to the water with an answer"); a.task.onDone(a); ok(!f.friend.mine && f.friend.next > s.dayAbs(), "and then waits for weeks");
const n = s.living().length; f.arrive(a, f.friend); ok(s.living().length === n + 1 && f.came === 1 && !f.friend, "the writer may turn up and stay");
f.begin(a); f.friend.n = 10; f.friend.mine = undefined; f.friend.next = 0; (s.drama as any).strangersAllowed = () => false; f.daily(); ok(!f.friend, "other friendships end with a last letter");
f.last = -999; for (let i = 0; i < 40; i++) { f.lies = { x: 1, y: 1, day: s.dayAbs() }; f.found(a); } ok(f.wrongs === 0, "gate closed: every letter is for whoever finds it"); lv = 1; for (let i = 0; i < 60 && !f.wrongs; i++) { f.lies = { x: 1, y: 1, day: s.dayAbs() }; f.found(a); } ok(f.wrongs === 1 && f.friend.who !== j, "gate open: it was meant for somebody else, who has the friend now"); ok(s.drama.hasMotion("flasche_kasten"), "the council talks about a box");
f.lies = { x: 1, y: 1, day: s.dayAbs() }; for (let i = 0; i < 40; i++) { f.lies = { x: 1, y: 1, day: s.dayAbs() }; f.found(a); } ok(f.wrongs === 1, "not twice in three months"); s.treasury = 100; f.registered = false; f.register(); s.drama.extMotions.flasche_kasten!.apply(undefined as any, true); ok(f.box && s.treasury === 82, "the box costs 18");
const w = f.wrongs, e = fresh("wrong_letter", "pen_friend"); ok((e.flaschenpost as any).wrongs === 1 && w === 1, "god mode needs no gate");
log(fails ? `\n${fails} FAILED` : "\nall good");
process.exit(fails ? 1 : 0);
