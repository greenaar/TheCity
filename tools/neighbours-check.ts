// Checks the neighbour towns (server/nachbarn.ts): hidden until 60 % is explored, found by explorers, trade, memory, votes, letters, save.
// Usage: bun run tools/neighbours-check.ts
import "../server/config.ts";
import { Sim } from "../server/sim.ts";
import { TOWNS } from "../server/nachbarn.ts";

const log = console.log; console.log = () => {};
let fails = 0, c = Date.now();
const ok = (x: boolean, what: string) => { log(`  ${x ? "ok" : "FAIL"}: ${what}`); if (!x) fails++; };
const s = new Sim(8); s.initFresh(); for (let i = 0; i < 144; i++) { s.advance(10, c += 1000); s.outbox.length = 0; }
const n = s.nachbarn as any, land = s.land as any;
const share = (x: number) => { land.exploredCache = { day: s.dayAbs(), share: x }; };
const day = (k = 1, x = 0.7) => { for (let i = 0; i < k; i++) { s.T += 1440; share(x); n.daily(); s.outbox.length = 0; } };
const real = s.land.exploredShare(); ok(real > 0 && real < TOWNS.explored, `a new village knows ${Math.round(real * 100)} % of its map`);
s.setJob(s.living().find((a) => a.info.job === "farmer")!, "explorer");
day(40, TOWNS.explored - 0.01); ok(!n.towns.length && n.caravanFrom() === undefined && n.view().towns.length === 0, "just below 60 % nobody knows of any town");
const ex = s.land.explorers(); for (const a of ex) s.setJob(a, "farmer"); day(10); ok(!n.towns.length, "60 % without an explorer: still nobody finds the way");
s.setJob(ex[0]!, "explorer"); day(); ok(n.towns.length === 1 && s.chronicle.some((e) => e.kind === "discovery" && e.text.includes(n.towns[0].name)), `an explorer finds the first town: ${n.towns[0]?.name}`);
day(TOWNS.gap[1] * 2 + 2); ok(n.towns.length === TOWNS.most && new Set(n.towns.map((t: any) => t.name)).size === TOWNS.most, `the others follow: ${n.towns.map((t: any) => t.name).join(", ")}`);
day(5, 0.4); ok(n.towns.length === TOWNS.most, "a growing map does not make them disappear");
// caravans
s.entw.arrive("haendler"); let v = (s.entw as any).visit; for (let i = 0; i < 20 && !v?.town; i++) { (s.entw as any).visit = undefined; s.entw.arrive("haendler"); v = (s.entw as any).visit; }
const t = n.towns.find((q: any) => q.id === v.town); ok(!!t && v.from === t.name && v.demand[t.dear] > v.demand[t.cheap] * 2, `a caravan comes from ${t?.name} and pays well for what they lack`);
let st = t.stance, tr = t.trades; n.onLeave(t.id, { taler: 300, caught: 0, smuggled: 0 }); ok(t.stance > st && t.trades === tr + 1, "good trade is remembered");
t.stance = -0.9; ok([...Array(200)].every(() => n.caravanFrom()?.id !== t.id), "a town with a grudge sends nobody");
// votes
const M = (s.drama as any).extMotions; s.treasury = 1000; ok(!!M.nachbar_suehne.text({ arg: t.id }).title && M.nachbar_suehne.apply({ arg: t.id }, true) && t.stance > -0.4 && s.treasury === 1000 - TOWNS.amends, "amends settle it");
M.nachbar_vertrag.apply({ arg: t.id }, true); ok(t.pact && n.often() < 1, "a trade agreement brings caravans more often");
// own cart
s.setJob(s.living().find((a) => a.info.job === "farmer")!, "merchant"); for (const q of n.towns) { q.dear = "tuch"; q.cheap = "korn"; } s.economy.add("tuch", 300); n.nextTrip = 0; n.trip = undefined; s.T += 1440 * (s.isSunday() ? 1 : 0); while (s.season() === "winter" || s.isSunday()) s.T += 1440;
const cloth = s.economy.stock().tuch; n.trips(s.dayAbs()); ok(!!n.trip && s.economy.stock().tuch < cloth, "our cart leaves with goods"); const back = n.trip.back, money = s.treasury; s.T = back * 1440 + 10; n.r.state = 5; n.trips(s.dayAbs()); ok(!n.trip && s.treasury > money, "and comes back with coins");
// people
const a = s.living().find((x) => s.age(x) > 20 && x.spouse)!, kin = s.agents.get(a.spouse!)!; s.drama.depart(a, "x", "", "misc"); a.cause = (await import("../server/text/sim.ts")).T.cause.movedAway; n.seen = s.T - 1; n.emigrants();
const home = n.towns.find((q: any) => q.people.some((p: any) => p.id === a.info.id)); ok(!!home, "whoever moves away settles in a town");
let got = false; for (let i = 0; i < 1500 && !got; i++) { s.T += 1440; n.letters(); got = kin.memories.some((x: string) => x.includes(home.name)); } ok(got, "and writes home");
s.land.ration = 2 as any; home.stance = 0.5; home.helped = undefined; const food = s.economy.stock().korn; n.daily(); ok(s.economy.stock().korn > food, "friends send grain in a famine");
let wed = 0; s.wohnen.crowded = () => false; s.drama.strangersAllowed = () => true; s.krank.quarantine = undefined as any; const alone = s.living().find((x) => s.age(x) > 18 && !s.agents.get(x.spouse ?? "")?.alive) ?? s.living().find((x) => !x.spouse)!; for (let i = 0; i < 1200 && !wed; i++) { s.T += 1440; alone.birthAbs = s.T - 27 * 360 * 1440; alone.mournUntil = 0; s.krank.healAll(); for (const q of n.towns) { q.stance = 0.3; q.trades = 5; } const m0 = s.living().length; n.weddings(s.dayAbs()); if (s.living().length !== m0) wed++; } ok(wed === 1, "people marry across the border");
const again = new Sim(1); again.load(JSON.parse(JSON.stringify(s.save()))); ok(JSON.stringify(again.nachbarn.view().towns.map((q) => q.name)) === JSON.stringify(n.view().towns.map((q: any) => q.name)), "saved");
log(fails ? `${fails} FAILED` : "all ok"); process.exit(fails ? 1 : 0);
