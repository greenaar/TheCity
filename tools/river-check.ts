// Checks life on the river (server/fluss.ts): landing stage, boats by headcount, fishing trips, the fish stock, rafts, the ferry people really use, the barge, accidents and their gate, save.
// Usage: bun run tools/river-check.ts
import "../server/config.ts";
import { Sim, type Agent } from "../server/sim.ts";
import { BOAT, FLUSS } from "../server/fluss.ts";
import { PROJECT } from "../server/wissensbaum.ts";
import { riverX } from "../shared/river.ts";
const log = console.log; console.log = () => {};
let fails = 0, c = Date.now(); const ok = (x: boolean, what: string) => { log(`  ${x ? "ok" : "FAIL"}: ${what}`); if (!x) fails++; };
const run = (s: Sim, steps: number, each?: () => void) => { for (let i = 0; i < steps; i++) { s.advance(10, c += 1000); s.outbox.length = 0; each?.(); } };
const s = new Sim(8); s.initFresh(); run(s, 144); const f = s.fluss as any, e = s.entw as any; let P = 50; s.reife.people = () => P; e.pop = () => P;
const open = (id: string) => e.projectOpen(PROJECT.get(id)) as boolean; s.treasury = 9000; for (const [g, n] of [["bretter", 900], ["holz", 900], ["naegel", 900], ["eisen", 50]] as const) s.economy.add(g, n);
const build = (id: string) => { e.projectVote(id, true); const p = e.projects.find((x: any) => x.id === id); if (p) e.finishProject(p); };
ok(!open("anleger"), "without the law about boats there is no landing stage"); s.discovered.push("bootsbau"); ok(open("anleger"), "with it, from 50 people on"); P = 49; ok(!open("anleger"), "but not before"); P = 50;
ok(!f.view(), "nothing on the river yet"); build("anleger"); const L = f.landing(); ok(!!L && Math.abs(L.x + 1 - riverX(L.y)) < 9, `the landing stage stands by the river (${L && Math.abs(L.x + 1 - riverX(L.y)).toFixed(1)} tiles from its middle)`);
const boats = (n: number, days = 200) => { P = n; for (let i = 0; i < days; i++) { s.T += 1440; f.r.chance = () => true; f.daily(); } f.reseed(); f.r.chance = Object.getPrototypeOf(f.r).chance.bind(f.r); return f.boats; };
ok(boats(50, 14) === 1, "a small village has one boat"); ok(boats(90, 14) === 2, "a bigger one two"); ok(boats(130, 14) === 3, "a big one three");
// a real day on the water
s.T = (360 + 20) * 1440 + 300; while (s.isSunday()) s.T += 1440; (s as any).lastDay = s.dayAbs(); s.krank.healAll(); s.stormUntil = 0; f.stock = 1; P = 130; s.reife.level = () => 0; for (const a of s.living().filter((x) => s.age(x) > 18 && s.age(x) < 60 && !["merchant", "carpenter", "smith"].includes(x.info.job)).slice(0, 26)) s.setJob(a, "farmer"); f.choose(s.dayAbs());
const crew = f.crews.flat().map((id: string) => s.agents.get(id)!) as Agent[], fish0 = f.caught; ok(crew.length >= 4 && crew.length % 2 === 0 && new Set(crew).size === crew.length, `two people in each boat, as many as the village can spare (${crew.length} of ${s.living().filter((a) => s.age(a) >= 16).length} grown-ups)`); let most = 0, trips = 0, straight = true;
run(s, 78, () => { most = Math.max(most, crew.filter((a) => a.inside === BOAT).length); trips = Math.max(trips, f.view().out.length); for (const o of f.view().out) if (f.view().bridges.some((y: number) => (y - o.y0) * (y - o.y1) < 0)) straight = false; });
ok(most >= 3 && trips >= 2, `they go out (${most} people in ${trips} boats at once)`); ok(straight, "and never pass under a bridge to fish"); ok(f.caught > fish0 + 5 && crew.every((a) => a.inside !== BOAT), `and come home with ${(f.caught - fish0).toFixed(0)} fish`); ok(f.stock < 1, "the river has a little less fish");
f.stock = FLUSS.rest - 0.01; f.choose(s.dayAbs()); ok(!f.crews.length, "when fish are scarce the river is left to rest"); f.stock = 1; const w = s.season; s.season = () => "winter"; f.choose(s.dayAbs()); ok(!f.crews.length, "nobody fishes on the icy river"); s.season = w;
let k = 1; for (let i = 0; i < 400; i++) { k = Math.min(1, k + FLUSS.back * (1.05 - k)); if (k >= FLUSS.rest) k -= 6 * FLUSS.take; } ok(k > 0.2, `three boats do not empty the river (${k.toFixed(2)})`);
// rafts
s.discovered.push("floesserei"); while (s.isSunday()) s.T += 1440; s.economy.take("holz", s.economy.stock().holz); f.nextRaft = 0; const gold = s.treasury; f.raft(s.dayAbs(), L); ok(s.economy.stock().holz >= FLUSS.raft.wood[0] - 1 && s.treasury < gold && f.out.some((o: any) => o.kind === "raft"), "a raft brings timber when wood is short"); const n0 = f.rafts; f.nextRaft = 0; s.economy.add("holz", 2000); f.raft(s.dayAbs(), L); ok(f.rafts === n0, "none when there is plenty");
// ferry
s.land.known.fill(1); f.siteCache = undefined; P = 130; const site = f.ferrySite();
if (!site) { s.land.places.push({ id: "px", kind: "fertile", x: 60, y: 8, r: 3, found: 1 } as any); f.siteCache = undefined; }
const at = f.ferrySite(); ok(!!at && f.crossings().every((y: number) => Math.abs(y - at.y) >= FLUSS.ferryGap), "the ferry goes far from every bridge");
if (at) {
  const W = s.map.width, i = at.y * W + at.x0, before = s.walkCost(i); build("faehre"); ok(before === Infinity && s.walkCost(i) < 9 && !s.walkable(i), "it makes a way across the water, but nobody stays on it");
  s.stormUntil = 0; const a = s.living().find((x) => s.age(x) > 20 && s.age(x) < 50 && !x.inside?.startsWith("@") && x.info.job === "farmer")!; if (a.convId !== undefined) s.endConv(a.convId); a.inside = undefined; a.x = at.x0 - 0.5; a.y = at.y + 0.5; a.ox = a.oy = 0;
  ok(s.planPath(a, { x: at.x1 + 1, y: at.y }, false) && a.path.length <= at.x1 - at.x0 + 4, "the way over is short now"); let wet = false; a.task = s.mkTask({ kind: "x", activity: "idle", duration: 5, intentWalk: "", intentDo: "", dest: { x: at.x1 + 1, y: at.y } } as any); a.phase = "walk"; f.float = { x: at.x1 + 0.5, dir: 0, on: [], off: 0 }; let alone = 0, moved = 0;
  const go = (p: typeof a, until: () => boolean, each?: () => void) => { for (let q = 0; q < 400 && !until(); q++) { s.T += 0.25; f.drift(0.25); if (p.phase === "walk" && s.move(p, 0.25)) s.arrive(p); const w = s.map.terrain[Math.floor(p.y) * W + Math.floor(p.x)] === "water"; if (w) { wet = true; if (Math.abs(p.x - f.float.x) > 0.5) alone++; } each?.(); } };
  go(a, () => f.float.on.includes(a.info.id), () => { if (f.float.x > at.x0 + 0.6 && a.x > at.x0) moved++; }); ok(!moved && f.float.on.includes(a.info.id), "the raft lies on the far bank: whoever wants to cross waits until it has come");
  go(a, () => a.phase !== "walk"); ok(wet && a.x > at.x1 + 1, "somebody crosses"); ok(alone === 0, "nobody is ever on the water without the raft");
  { // somebody changes their mind in midstream
    a.x = at.x0 - 0.5; a.y = at.y + 0.5; a.task = s.mkTask({ kind: "x", activity: "idle", duration: 5, intentWalk: "", intentDo: "", dest: { x: at.x1 + 3, y: at.y } } as any); a.phase = "walk"; s.planPath(a, a.task.dest!, false); go(a, () => a.x > (at.x0 + at.x1 + 1) / 2 && f.float.on.includes(a.info.id)); const mid = f.float.on.includes(a.info.id);
    s.assign(a, { kind: "y", activity: "idle", duration: 5, intentWalk: "", intentDo: "", dest: { x: at.x0 - 1, y: at.y } } as any); let ashore = false; go(a, () => a.phase !== "walk" && !f.float.on.includes(a.info.id), () => { if (a.x > at.x1 + 1) ashore = true; });
    ok(mid && ashore && alone === 0 && a.x < at.x0, "a new errand in midstream: over to the bank first, then back with the raft"); }
  { // more people than places, and the save
    const L = s.living().filter((x) => s.age(x) > 16 && !x.inside?.startsWith("@")).slice(0, 6); for (const x of L) { if (x.convId !== undefined) s.endConv(x.convId); x.inside = undefined; x.x = at.x0 - 0.5; x.y = at.y + 0.5; x.ox = x.oy = 0; x.task = s.mkTask({ kind: "x", activity: "idle", duration: 500, intentWalk: "", intentDo: "", dest: { x: at.x1 + 1, y: at.y } } as any); x.phase = "walk"; s.planPath(x, x.task.dest!, false); }
    let most = 0, lost = 0, saved = false; for (let q = 0; q < 900 && L.some((x) => x.phase === "walk"); q++) { s.T += 0.25; f.drift(0.25); for (const x of L) { if (x.phase === "walk" && s.move(x, 0.25)) s.arrive(x); if (s.map.terrain[Math.floor(x.y) * W + Math.floor(x.x)] === "water" && !f.float.on.includes(x.info.id)) lost++; } most = Math.max(most, f.float.on.length); if (!saved && f.float.on.length && f.float.dir) { saved = true; const c = new Sim(1); c.load(JSON.parse(JSON.stringify(s.save()))); ok((c.fluss as any).float.on.length === f.float.on.length && (c.fluss as any).float.dir === f.float.dir, "a crossing under way is saved"); } }
    ok(most === FLUSS.ferrySeats && !lost && L.every((x) => x.x > at.x1 + 1), `six people need two crossings (${most} at most at a time)`); }
}
// barge
const n = s.nachbarn as any, town = (id: string) => ({ id, name: "Testham", side: "east", days: 2, cheap: "korn", dear: "tuch", base: "tuch", until: 0, stance: 0.4, since: 0, trades: 1, people: [], asked: {} }); ok(!open("kahn"), "no barge while no town is known"); n.towns = [town("t0"), town("t1")]; ok(open("kahn"), "a known town makes it worth it"); build("kahn");
ok(f.barge(n.towns[0]) && !f.barge(n.towns[1]), "it reaches the towns on the river only"); n.towns = [town("t0")]; if (!s.living().some((a) => a.info.job === "merchant")) s.setJob(s.living().find((a) => a.info.job === "farmer")!, "merchant"); s.krank.healAll(); s.economy.add("tuch", 200); n.trip = undefined; n.nextTrip = 0; while (s.isSunday() || s.season() === "winter") s.T += 1440;
s.ordnung.holdUp = () => true; n.trips(s.dayAbs()); ok(!!n.trip?.boat && f.out.some((o: any) => o.kind === "barge"), "the merchant sails"); const back = n.trip.back - s.dayAbs(); ok(back <= 1 + Math.ceil(4 * FLUSS.barge.time), `and is back sooner (${back} days)`); const g0 = s.treasury; n.trips(n.trip.back); ok(!n.trip && s.treasury > g0, "no robber can stop it");
// accidents
s.reife.level = Object.getPrototypeOf(s.reife).level.bind(s.reife); ok(s.reife.level("water") === 0, "in a young village no boat overturns"); const pop = s.living().length, lost = f.lost; let deaths = 0; for (let i = 0; i < 12; i++) { const l0 = s.living().length; s.god("boat_accident"); deaths += l0 - s.living().length; s.krank.healAll(); } ok(f.lost === lost + 12 && deaths <= 5 && s.living().length === pop - deaths, `god mode is exempt; of 24 people in the water ${deaths} drown`);
const q0 = s.economy.stock().fisch; s.god("big_catch"); ok(s.economy.stock().fisch > q0, "a shoal of fish is the other side of it");
// save
f.boats = 2; const back2 = s.living()[3]!; back2.inside = BOAT; const z = new Sim(1); z.load(JSON.parse(JSON.stringify(s.save()))); ok(z.fluss.boats === 2 && z.agents.get(back2.info.id)!.inside === undefined && !!z.map.ferry && z.walkCost(z.map.ferry!.y * z.map.width + z.map.ferry!.x0) < 9, "saved and loaded: nobody is lost on the water, the ferry still goes");
const old = JSON.parse(JSON.stringify(s.save())); for (const key of ["fluss", "sorge", "obst", "meister", "buehne", "kloster", "raffer"]) delete old[key]; const y = new Sim(1); y.load(old); run(y, 144 * 2); ok(y.fluss.boats === 0 && y.living().length > 30, "old saves load and run");
log(fails ? `${fails} FAILED` : "all ok"); process.exit(fails ? 1 : 0);
