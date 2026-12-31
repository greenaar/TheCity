// Checks for the surveyor: who measures, houses on the map, boundary stones, two maps behind their gate, one map, cheaper rebuilding, and the save (server/vermesser.ts).
// Usage: bun run tools/survey-check.ts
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
import { MESS } from "../server/vermesser.ts";
const idle = (s: Sim, x = 0, y = 0) => { for (const a of s.living()) { if (a.inside?.startsWith("@")) continue; if (a.convId !== undefined) s.endConv(a.convId); a.task = undefined; a.inside = undefined; a.needs.energy = 1; a.needs.hunger = 0.1; if (x) { a.x = x + 0.5; a.y = y + 0.5; } } s.krank.healAll(); };

const s = new Sim(7); s.initFresh(); run(s, 3); people(s, 260); s.land.known.fill(1); const l0 = s.entw.law.bind(s.entw); s.entw.law = () => true; void l0; ok(!!build(s, "vermessung"), "the office is there"); const f = s.vermesser as any; let lv = 0; gate(s, "boundary", () => lv); workday(s, 6); f.daily(); const w = s.agents.get(f.who)!; ok(!!w && !f.on(), "somebody measures, there is no map yet");
workday(s, 10); while (s.season() === "winter") s.T += 1440; workday(s, 10); const H = s.buildings.filter((b) => b.kind === "house").length; let out = 0, desk = 0; for (let i = 0; i < 900 && f.done.length < H; i++) { idle(s, s.tiles.plaza[0]!.x, s.tiles.plaza[0]!.y); if (!f.duty(w)) continue; const t = w.task!; if (t.enter) desk++; else { out++; t.onDone!(w); } } ok(f.done.length === H && out >= H && desk > 0, `all ${H} houses are on the map, ${desk} hours at the drawing table`); ok(f.on() && f.view().pct === 100, "now there is a map"); ok(f.stones.length > 5 && f.stones.length <= MESS.stones && f.stones.every(([x, y]: number[]) => !s.blocked[y! * s.map.width + x!]), `${f.stones.length} boundary stones`); ok((s.umbau as any).price({ w: 2, h: 2 }, 0, 0) < 60 + 4 * 22, "rebuilding costs less");
for (let i = 0; i < 500; i++) f.daily(); ok(!f.rows, "gate closed: no quarrel"); lv = 1; ok(f.quarrel() && f.rows === 1 && !!f.view().row && s.drama.hasMotion("mess_karte"), `gate open: ${f.view().row?.join(" and ")} quarrel`); const z = reload(s).vermesser as any; ok(z.row?.a === f.row.a && z.done.length === f.done.length && z.stones.length === f.stones.length, "saved and loaded"); const a = s.agents.get(f.row.a)!, was = a.rel[f.row.b] ?? 0, b = f.row.b; workday(s, 10); for (let i = 0; i < 60 && f.row.n < MESS.again; i++) { idle(s, s.tiles.plaza[0]!.x, s.tiles.plaza[0]!.y); if (f.duty(w)) w.task!.onDone!(w); } f.daily(); ok(!f.row && (a.rel[b] ?? 0) > was, "measured again, they get on once more"); s.treasury = 500; s.drama.extMotions.mess_karte!.apply({} as any, true); ok(f.one && s.treasury === 500 - MESS.cost, "one map for all");
{ const h = s.buildings.filter((q) => q.kind === "house")[0]!; f.stones.push([h.x, h.y]); f.daily(); ok(!f.stones.some(([x, y]: number[]) => x === h.x && y === h.y), "a stone where a house stands is taken away"); }
fresh("two_maps", "new_map");
log(fails ? `${fails} FAILED` : "all ok"); process.exit(fails ? 1 : 0);
