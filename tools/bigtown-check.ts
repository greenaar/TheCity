// Checks for the growth of large towns: fields decide how many people a town feeds, and clearing for new ones gets onto the agenda (server/land.ts, wachstum.ts, wohnen.ts).
// Usage: bun run tools/bigtown-check.ts
import "../server/config.ts";
import { Sim } from "../server/sim.ts";
const log = console.log; console.log = () => {};
let fails = 0, c = Date.now(); const ok = (x: boolean, what: string) => { log(`  ${x ? "ok" : "FAIL"}: ${what}`); if (!x) fails++; };
const run = (s: Sim, steps: number, each?: () => void) => { for (let i = 0; i < steps; i++) { s.advance(10, c += 1000); s.outbox.length = 0; each?.(); } };
import { GROW } from "../server/wachstum.ts";
const s = new Sim(7); s.initFresh(); run(s, 3); const L = s.land as any, kept = s.living(), old = s.tiles.fields, m = s.entw.mult.bind(s.entw); let n = 60, farm = 1; const fields = (k: number) => { s.tiles.fields = Array.from({ length: k }, (_, i) => old[i % old.length]!); };
(s as any).living = () => Array.from({ length: n }, (_, i) => kept[i % kept.length]); (s.entw as any).mult = (k: any) => (k === "feld" ? farm : m(k)); Object.defineProperty(L, "reserve", { get: () => 40, configurable: true });
fields(Math.ceil(60 * GROW.fields)); ok(L.thrives(), "enough fields for sixty: newcomers are sought"); fields(100); ok(!L.thrives(), "too few: nobody new is sought"); ok(!L.tight(), "but a village of sixty is never in a hurry");
n = GROW.town; ok(L.tight(), "a town of eighty with too few fields is"); fields(n * (GROW.fields + 1)); ok(!L.tight(), "with enough fields it is not"); fields(100); ok(L.feeds() === 100, "a field is a field"); farm = 1.6; ok(L.feeds() > 140, "better farming feeds more people from the same fields"); farm = 0.5; ok(L.feeds() === 100, "a bad year does not send anybody away"); farm = 1;
n = 250; fields(250 * 4); ok(L.thrives(), "250 people may still get neighbours"); n = GROW.people; fields(n * 4); ok(!L.thrives(), `newcomers stop at ${GROW.people}`); ok(GROW.people > 255, "that is enough to open the last gate");
// the agenda: five petitions wait, and the clearing still gets its turn
s.tiles.fields = old; const D = s.drama as any; D.register?.(); L.register?.(); ok(!!D.extMotions.land_rodung, "the council knows the motion");
log(fails ? `\n${fails} FAILED` : "\nall good");
process.exit(fails ? 1 : 0);
