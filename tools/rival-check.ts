// Checks the rival town: fame, contests, craftspeople, sabotage and tolls behind their gate, and the save (server/rivale.ts).
// Usage: bun run tools/rival-check.ts
import "../server/config.ts";
import { Sim } from "../server/sim.ts";
const log = console.log; console.log = () => {};
let fails = 0, c = Date.now(); const ok = (x: boolean, what: string) => { log(`  ${x ? "ok" : "FAIL"}: ${what}`); if (!x) fails++; };
const run = (s: Sim, steps: number, each?: () => void) => { for (let i = 0; i < steps; i++) { s.advance(10, c += 1000); s.outbox.length = 0; each?.(); } };
const gate = (s: Sim, g: string, v: () => number) => { const lv = s.reife.level.bind(s.reife); s.reife.level = (k) => (k === g ? v() : lv(k)); };
const reload = (s: Sim) => { const z = new Sim(1); z.load(JSON.parse(JSON.stringify(s.save()))); return z; };
const s = new Sim(9); s.initFresh(); run(s, 60); const v = s.rivale as any; let open = 0; gate(s, "rivalry", () => open); s.reife.people = () => 100; s.T += 300 * 1440;
for (let i = 0; i < 100; i++) v.daily(); ok(v.view() === undefined, "without a neighbour town there is no rival"); s.land.exploredShare = () => 0.9; if (!s.land.explorers().length) s.setJob(s.living().find((a) => a.info.job === "farmer")!, "explorer"); (s.nachbarn as any).discover(s.dayAbs()); ok(s.nachbarn.towns.length === 1, "an explorer finds a town");
for (let i = 0; i < 400 && !v.town; i++) v.daily(); ok(!!v.view()?.name && v.them > 0, `${v.view()?.name} becomes the rival`); const t = s.nachbarn.town(v.town)!;
const call = () => { v.call(t, s.dayAbs()); return v.contest; }; ok(!!call() && !!v.view().game && v.notes(s.agents.get(v.contest.who)!).length === 1, `a contest: ${v.view().game}, ${v.view().champion} for us`); for (let i = 0; i < 40; i++) { if (!v.contest) call(); v.play(t); } ok(v.won > 5 && v.lost > 5, `${v.won} won and ${v.lost} lost`);
v.ours = 60; v.them = 5; ok(v.mods()[0].handel > 1, "whoever is ahead trades better"); v.ours = -60; v.them = 90; ok(v.mods()[0].handel === 1, "being behind costs nothing while the gate is shut");
const h0 = v.harm; for (let i = 0; i < 3000; i++) { v.last = -999; v.daily(); } ok(v.harm === h0 && !s.drama.hasMotion("rivale_zoll"), "no sabotage and no toll before the gate opens"); open = 1; t.stance = 0; for (let i = 0; i < 6000 && !(v.harm > h0 && s.drama.hasMotion("rivale_zoll")); i++) { v.last = -999; t.stance = 0; v.daily(); } ok(v.harm > h0 && s.drama.hasMotion("rivale_zoll"), "afterwards there are both"); s.drama.extMotions.rivale_zoll!.apply({} as any, false); ok(v.view().embargo === 60 && v.mods()[0].handel < 1, "no toll, no road for sixty days"); s.god("fair_play"); ok(v.view().embargo === undefined, "a cake opens it again");
const free = () => s.living().find((x) => s.jugend.mayGo(x) && s.age(x) > 20 && !x.spouse); if (!free()) { const x = s.living().find((q) => s.jugend.mayGo(q) && s.age(q) > 20)!, y = s.agents.get(x.spouse!); x.spouse = undefined; if (y) y.spouse = undefined; } const a = free()!; v.offer = a.info.id; s.drama.extMotions.rivale_lohn!.apply({} as any, false); ok(!s.living().includes(a), "whoever is not kept leaves");
const z = reload(s); ok(z.rivale.town === v.town && z.rivale.won === v.won, "saved and loaded"); run(z, 144 * 3); const e = new Sim(3); e.initFresh(); e.god("sabotage"); e.god("fair_play"); s.god("sabotage"); ok(true, "both events run with and without a rival");
log(fails ? `${fails} FAILED` : "all ok"); process.exit(fails ? 1 : 0);
