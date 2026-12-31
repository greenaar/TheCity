// Checks for the salvage yard: who runs it, what comes in, buying, the door from home behind its gate, labels, and the save (server/altbauhof.ts).
// Usage: bun run tools/salvage-check.ts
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
import { ALTBAU } from "../server/altbauhof.ts";
const idle = (s: Sim, x = 0, y = 0) => { for (const a of s.living()) { if (a.inside?.startsWith("@")) continue; if (a.convId !== undefined) s.endConv(a.convId); a.task = undefined; a.inside = undefined; a.needs.energy = 1; a.needs.hunger = 0.1; if (x) { a.x = x + 0.5; a.y = y + 0.5; } } s.krank.healAll(); };

const s = new Sim(7); s.initFresh(); run(s, 3); people(s, 260); s.land.known.fill(1); const l0 = s.entw.law.bind(s.entw); s.entw.law = () => true; void l0; const p = build(s, "altbauhof"), f = s.altbauhof as any; ok(!!p && !!f.house(), "the yard is there"); let lv = 0; gate(s, "frontdoor", () => lv); workday(s, 6); f.daily(); const w = s.agents.get(f.who)!; ok(!!w && f.L.length >= ALTBAU.start, "somebody runs it, and there is something to buy");
const n0 = f.L.length; f.bring("Old Mill Cottage", 3); ok(f.L.length === n0 + 5 && f.L.at(-1).from === "Old Mill Cottage", "a house that was taken apart leaves pieces"); for (let i = 0; i < 20; i++) f.bring("x", 4); ok(f.L.length === ALTBAU.most, "the yard is never fuller than it may be");
workday(s, 11); idle(s, f.house().door.x, f.house().door.y); ok(f.on() && f.freeTime(w) && w.task?.kind === "altbauhof", "it is open"); const L = s.living().filter((a) => a !== w && s.age(a) >= 16 && !s.entw.isVisitor(a) && !a.inside?.startsWith("@")); for (const a of L) a.coins = 40; for (let i = 0; i < 300; i++) for (const a of L) if (!a.task) f.freeTime(a); const R = L.filter((a) => a.task?.kind === "stoebern"); ok(R.length > 0 && R.length <= ALTBAU.seats, `${R.length} people look around`); const total = () => s.treasury + s.living().reduce((q, a) => q + a.coins, 0), m0 = total(); for (let i = 0; i < 40 && !f.sold; i++) R[0]!.task!.onDone!(R[0]!); ok(f.sold === 1 && Math.abs(total() - m0) < 1e-6, "somebody buys, and no coin gets lost");
f.last = -999; for (let i = 0; i < 500; i++) { f.daily(); } ok(!f.rows, "gate closed: nobody finds their door"); lv = 1; ok(f.mine() && f.rows === 1 && !!f.view().row && s.drama.hasMotion("altbau_zettel"), "gate open: somebody finds their own"); const z = reload(s).altbauhof as any; ok(z.row?.id === f.row.id && z.L.length === f.L.length && z.who === f.who, "saved and loaded"); f.row.until = 0; f.daily(); ok(!f.row, "it is settled after some days"); s.treasury = 500; s.drama.extMotions.altbau_zettel!.apply({} as any, true); ok(f.labels && s.treasury === 500 - ALTBAU.cost, "labels for everything");
fresh("own_door", "good_find");
log(fails ? `${fails} FAILED` : "all ok"); process.exit(fails ? 1 : 0);
