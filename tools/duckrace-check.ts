// Checks for the duck race: only with a dug pond, bets, the race, real ducks behind their gate, the net, and the save (server/entenrennen.ts).
// Usage: bun run tools/duckrace-check.ts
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
import { ENTEN } from "../server/entenrennen.ts";
const idle = (s: Sim, x = 0, y = 0) => { for (const a of s.living()) { if (a.inside?.startsWith("@")) continue; if (a.convId !== undefined) s.endConv(a.convId); a.task = undefined; a.inside = undefined; a.needs.energy = 1; a.needs.hunger = 0.1; if (x) { a.x = x + 0.5; a.y = y + 0.5; } } s.krank.healAll(); };

const s = new Sim(7); s.initFresh(); run(s, 3); people(s, 260); s.land.known.fill(1); const l0 = s.entw.law.bind(s.entw); s.entw.law = () => true; void l0; const f = s.entenrennen as any, e = s.erdbau as any; let lv = 0; gate(s, "ducks", () => lv); const sunday = (h: number) => { day(s, ENTEN.doy[0] + 3, 6); while (!s.isSunday()) s.T += 1440; s.T = s.dayAbs() * 1440 + h * 60; (s as any).lastDay = s.dayAbs(); s.stormUntil = 0; s.festivalUntil = 0; s.krank.healAll(); }; sunday(6); f.daily(); ok(!f.today() && !f.view(), "without a pond there is no race"); let q: any; for (let i = 0; i < 40 && !q; i++) q = e.find("pond"); ok(!!q, "there is room for a pond");  e.begin({ kind: "pond", tiles: q.tiles, cost: 0 }); e.big.done = e.big.need; e.advance("big"); ok(!!e.pond(), "the pond is dug");
f.daily(); ok(f.today() && f.L.length >= 3 && f.L.length <= ENTEN.ducks && new Set(f.L.map((x: any) => x.name)).size === f.L.length, `${f.L.length} ducks, each with its own name`); s.T = s.dayAbs() * 1440 + 13.8 * 60; const p = e.pond(); idle(s, Math.round(p.x + p.r + 2), Math.round(p.y)); for (const a of s.living()) a.coins = 20; for (let i = 0; i < 20; i++) for (const a of s.living()) if (!a.task && !a.inside) f.watch(a); const A = s.living().filter((a) => a.task?.kind === "entenschau"); ok(A.length > 5 && A.length <= ENTEN.crowd, `${A.length} people stand around the pond`); ok(A.every((a) => s.map.terrain[a.task!.dest!.y * s.map.width + a.task!.dest!.x] !== "water"), "none of them in it"); const B = Object.keys(f.bets).length; ok(B > 0, `${B} bets`); const total = () => s.treasury + s.living().reduce((z, a) => z + a.coins, 0) + (f.done ? 0 : B * ENTEN.bet), m0 = total();
{ for (let i = 0; i < 6; i++) { s.T += 10; f.tick(); } const z = reload(s).entenrennen as any; ok(z.L.length === f.L.length && z.L[0].p === f.L[0].p && Object.keys(z.bets).length === B, "saved in the middle of the race"); } for (let i = 0; i < 40 && !f.done; i++) { s.T += 10; f.tick(); } ok(!!f.done && f.n === 1 && f.best.name === f.done && !f.away, `${f.done} wins`); ok(Math.abs(total() - m0) < 1e-6, "every bet is paid out"); s.T += 1440; f.daily(); ok(!f.today() && !f.L.length, "once a year");
s.T += 340 * 1440; sunday(6); f.daily(); ok(f.today(), "next year again"); lv = 9; for (let h = 14; h < 17.4 && !f.done; h += 0.15) { s.T = s.dayAbs() * 1440 + h * 60; f.tick(); } ok(f.aways === 1 && s.drama.hasMotion("enten_netz") && !!f.done, "gate open: real ducks lead the field astray, and still somebody wins"); s.treasury = 500; s.drama.extMotions.enten_netz!.apply({} as any, true); ok(f.net && s.treasury === 500 - ENTEN.net, "the council buys a net");
fresh("ducks_away", "duck_race");
log(fails ? `${fails} FAILED` : "all ok"); process.exit(fails ? 1 : 0);
