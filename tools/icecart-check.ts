// Checks for the ice cream cart: needs an ice house, the round, the flavours, customers, the cart that rolls away behind its gate, the brake, and the save (server/eiswagen.ts).
// Usage: bun run tools/icecart-check.ts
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
import { WAGEN } from "../server/eiswagen.ts";
import { T } from "../server/text/eiswagen.ts";
const idle = (s: Sim, x = 0, y = 0) => { for (const a of s.living()) { if (a.inside?.startsWith("@")) continue; if (a.convId !== undefined) s.endConv(a.convId); a.task = undefined; a.inside = undefined; a.needs.energy = 1; a.needs.hunger = 0.1; if (x) { a.x = x + 0.5; a.y = y + 0.5; } } s.krank.healAll(); };

const s = new Sim(7); s.initFresh(); run(s, 3); people(s, 150); const f = s.eiswagen as any; day(s, 120, 6); s.stormUntil = 0; s.treasury = 500; f.daily(); ok(f.view() === undefined, "without an ice house there is no ice cream"); build(s, "eiskeller"); ok(!!s.eiskeller.house(), "the ice house stands");
people(s, WAGEN.people - 1); f.daily(); ok(!f.who, "too few people: nobody buys a cart"); people(s, 150); s.eiskeller.stock = 80; let lv = 0; gate(s, "cartroll", () => lv); f.daily(); ok(!!f.who && f.stops.length >= 1 && f.stops.length <= WAGEN.stops, `${s.agents.get(f.who)?.info.name} has a cart and ${f.stops.length} stops`); ok(s.eiskeller.stock < 80, "it takes ice from the ice house"); ok(f.now() === undefined, "before noon it is shut");
s.T = s.dayAbs() * 1440 + 12.2 * 60; ok(f.now() === 0 && !!f.view().at, "at noon the bell rings"); const [x, y] = f.stops[0]; idle(s, x, y); const w = s.agents.get(f.who)!; f.freeTime(w); ok(w.task?.kind === "eiswagen", "the seller is with the cart");
const kid = s.living().find((a) => a !== w && s.age(a) >= 3 && s.age(a) < 60 && !s.entw.isVisitor(a) && !a.inside)!; kid.coins = 10; for (let i = 0; i < 400 && !kid.task; i++) f.freeTime(kid); ok(kid.task?.kind === "eisholen", "somebody runs after it"); const had = w.coins; kid.task!.onDone!(kid); ok(kid.coins === 10 - WAGEN.price && w.coins === had + WAGEN.price && f.sold === 1, "and pays for a scoop"); kid.task = undefined; for (let i = 0; i < 400; i++) f.freeTime(kid); ok(!kid.task, "one a day is enough");
{ const seen = new Set<number>(); for (let i = 0; i < 12; i++) { s.T += 7 * 1440; if (s.dayAbs() % 360 >= WAGEN.to) day(s, WAGEN.from, 6); s.stormUntil = 0; s.eiskeller.stock = 80; const k = f.k; f.daily(); if (f.day === s.dayAbs()) { seen.add(f.k); if (f.k === k) fails++; } } ok(seen.size > 3, `every week another flavour (${seen.size} so far)`); ok(T.odd.every((k: number) => !!T.flavours[k]), "some of them odd"); }
lv = 1; day(s, 130, 12.3); s.stormUntil = 0; s.eiskeller.stock = 80; f.daily(); ok(f.away() && !!f.roll && f.rolls === 1 && !!f.view().roll, "gate open: the cart sets off by itself"); { const { from, to } = f.roll, E = s.map.elevation, W = s.map.width; ok(E[to[1] * W + to[0]]! <= E[from[1] * W + from[0]]! + 0.15, "downhill"); }
idle(s, f.roll.to[0], f.roll.to[1]); w.info.id === f.who && f.freeTime(s.agents.get(f.who)); ok(s.agents.get(f.who)!.task?.kind === "eisretten", "the seller runs after it"); { const z = reload(s).eiswagen as any; ok(!!z.roll && z.k === f.k && z.sold === f.sold, "saved and loaded"); } s.T = f.roll.until + 1; f.tick(); ok(!f.roll, "later it is back on its wheels");
s.treasury = 300; f.register(); s.drama.extMotions.eis_bremse!.apply({} as any, true); ok(f.brake && s.treasury === 300 - WAGEN.cost, "the council pays for a brake"); day(s, 300, 12.5); f.daily(); ok(f.now() === undefined, "nobody sells ice cream in winter");
fresh("cart_rolls", "free_ice");
log(fails ? `${fails} FAILED` : "all ok"); process.exit(fails ? 1 : 0);
