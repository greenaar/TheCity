// Checks how many animals the woods hold, hunting, overhunting, recovery, the closed season, vermin and its gate, and the save (server/wild.ts).
// Usage: bun run tools/wild-check.ts
import "../server/config.ts";
import { Sim } from "../server/sim.ts";
import { WILD } from "../server/wild.ts";
const log = console.log; console.log = () => {};
let fails = 0, c = Date.now(); const ok = (x: boolean, what: string) => { log(`  ${x ? "ok" : "FAIL"}: ${what}`); if (!x) fails++; };
const run = (s: Sim, steps: number, each?: () => void) => { for (let i = 0; i < steps; i++) { s.advance(10, c += 1000); s.outbox.length = 0; each?.(); } };
const s = new Sim(17); s.initFresh(); run(s, 144); const w = s.wild as any; const R = w.room(); ok(w.n.deer > 10 && w.n.deer <= R.deer && w.n.hare > w.n.fox, `animals live in the woods from the start (deer ${Math.round(w.n.deer)}, room ${Math.round(R.deer)})`);
const T0 = s.T, years = (y: number, perDay: number) => { for (let d = 0; d < y * 360; d++) { s.T = T0 + d * 1440; for (let i = 0; i < perDay; i++) w.hunt(9); w.cache = undefined; w.cache = { day: s.dayAbs(), room: R }; w.daily(); } s.T = T0; return w.plenty() as number; };
s.drama.motion = () => {}; const wild = years(3, 0), start = { ...w.n }, two = years(3, 2), small = { ...w.n }; Object.assign(w.n, start); const many = years(3, 9); ok(wild > 0.8 && two > 0.45 && many < WILD.scarce, `left alone the woods are full (${wild.toFixed(2)}), two hunters are no harm (${two.toFixed(2)}), nine empty them (${many.toFixed(2)})`); ok(small.hare > R.hare * 0.2 && small.fox > 1, `hares and foxes live side by side (${Math.round(small.hare)} of ${Math.round(R.hare)}, ${Math.round(small.fox)})`);
const poor = w.hunt(10); Object.assign(w.n, start); ok(poor < 0.6 && w.hunt(10) > 0.9, "empty woods, empty bags"); Object.assign(w.n, { deer: 1, boar: 1 }); const wolves = w.wolves(); ok(wolves > 1.5, "without game the wolves come closer");
const back = years(2, 0); ok(back > 0.5, `left in peace the game returns (${back.toFixed(2)})`);
// closed season
delete (s.drama as any).motion; Object.assign(w.n, { deer: 1, boar: 1 }); w.asked = -999; (s.land as any).ration = 0; w.daily(); ok(s.drama.hasMotion("wild_schonzeit"), "somebody asks for a closed season"); s.drama.extMotions.wild_schonzeit!.apply({} as any, true); const deer = w.n.deer; ok(w.closed() && w.hunt(10) < 0.5 && w.n.deer === deer, "then only hares are taken"); s.T += (WILD.ban + 1) * 1440; w.daily(); ok(!w.closed() && w.ban === undefined, "it ends by itself"); s.T = T0;
// vermin
const plots = (s.economy as any).plots as any[]; for (const p of plots) { p.st = 2; p.q = 1; } const sum = () => plots.reduce((n, p) => n + p.q, 0); Object.assign(w.n, { boar: R.boar, fox: R.fox }); w.r.chance = () => true; const q = sum(); w.daily(); ok(sum() === q, "a young village is spared boar in the fields"); const lv = s.reife.level.bind(s.reife); s.reife.level = (g) => g === "vermin" ? 1 : lv(g); w.daily(); ok(sum() < q, "later they trample the crops");
const q2 = sum(); s.god("boars"); ok(sum() < q2, "god mode: boar at any time"); w.n.deer = 0; s.god("game_returns"); ok(w.n.deer > R.deer * 0.9, "and the game returns"); const z = new Sim(1); z.load(JSON.parse(JSON.stringify(s.save()))); z.wild.daily(); ok(Math.abs(z.wild.n.deer - w.n.deer) < 2, "saved and loaded");
// what is seen of it
const { shown, knownMask } = await import("../client/three/wild3d.ts"); const v = w.view(); ok(shown("deer", v, false, false) > 5 && shown("deer", { ...v, deer: 0 }, false, false) === 0, "the screen shows many or none"); const f = knownMask(btoa(String.fromCharCode(0b101))); ok(f(0) && !f(1) && f(2), "none in unexplored land");
log(fails ? `${fails} FAILED` : "all ok"); process.exit(fails ? 1 : 0);
