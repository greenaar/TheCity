// Checks elder, campaign, vote, promises, bought votes, the recall and its gate, the mayor and the save (server/wahl.ts).
// Usage: bun run tools/election-check.ts
import "../server/config.ts";
import { Sim } from "../server/sim.ts";
import { WAHL } from "../server/wahl.ts";
const log = console.log; console.log = () => {};
let fails = 0, c = Date.now(); const ok = (x: boolean, what: string) => { log(`  ${x ? "ok" : "FAIL"}: ${what}`); if (!x) fails++; };
const run = (s: Sim, steps: number, each?: () => void) => { for (let i = 0; i < steps; i++) { s.advance(10, c += 1000); s.outbox.length = 0; each?.(); } };
const s = new Sim(14); s.initFresh(); run(s, 144 * 2); const w = s.wahl as any, d = () => s.dayAbs();
ok(w.head?.kind === "elder" && s.age(w.who()) >= 40, "a young village listens to an elder"); w.daily(); ok(!w.run, "nobody is elected while the village is small");
s.reife.people = () => 100; s.T = (WAHL.day + 5) * 1440 + 600; (s as any).lastDay = d(); s.krank.healAll(); s.krank.quarantine = false; (s.land as any).ration = 0; w.next = 0; w.daily();
ok(!!w.run && w.run.cands.length >= 2 && new Set(w.run.cands.map((x: any) => x.promise)).size === w.run.cands.length, "with enough people there is a campaign, each candidate with an own promise");
ok(new Set(w.run.cands.map((x: any) => x.camp)).size === w.run.cands.length, "one candidate from each camp"); ok(!w.run.cands.some((x: any) => x.bought), "nobody buys votes while the gate is shut");
// on the day of the vote people come to the square
s.T = w.run.day * 1440 + 9 * 60; (s as any).lastDay = d(); let came = 0; run(s, 54, () => { came = Math.max(came, s.living().filter((a) => a.task?.kind === "wahl").length); }); const cast = Object.keys(w.run?.votes ?? {}).length;
ok(came > 0 && cast > 0, `people walk to the square and vote there (${cast} votes)`); s.T = (w.run.day + 1) * 1440 + 60; const n0 = s.chronicle.length; w.daily(); ok(w.head?.kind === "head" && w.head.until === d() + WAHL.term && !w.run && s.chronicle.length > n0, "the day after there is a head of the village, for a year");
// promises
const a = w.who(); const term = (promise: string, prepare: () => void) => { w.head = { id: a.info.id, kind: "head", since: d() - 300, until: d(), promise, base: 0 }; w.head.base = w.measure(promise); prepare(); const r = [...(w.record[a.info.id] ?? [0, 0])]; w.settle(); const q = w.record[a.info.id]; return q[0] > r[0] ? "kept" : q[1] > r[1] ? "broken" : "?"; };
s.drama.rules.tax = 0.05; ok(term("tax", () => { s.drama.rules.tax = 0.02; }) === "kept" && term("tax", () => {}) === "broken", "lower taxes: kept if they are lower"); s.drama.rules.poorRelief = false; ok(term("poor", () => { s.drama.rules.poorRelief = true; }) === "kept", "bread for the poor: kept once there is relief");
ok(term("build", () => { s.entw.built.schulhaus = 1; }) === "kept" && term("build", () => {}) === "broken", "something new: kept if something was built"); ok(term("feast", () => {}) === "broken", "a feast that never took place is a broken promise"); ok(w.weight(a) !== 0 && w.notes(a).length > 0, "the village remembers the record");
// the head speaks, the council listens
w.head = { id: a.info.id, kind: "head", since: d(), until: d() + 300 }; for (const x of s.living()) if (x !== a) x.rel[a.info.id] = 0.4; const L = new Map<any, number>(s.living().filter((x) => s.age(x) >= 18).map((x) => [x, 0] as const)); L.set(a, 1); w.sway(L); ok([...L].every(([x, l]) => x === a || l > 0), "others lean the way the head does");
// intrigue: gate, scandal, recall
ok(s.reife.level("intrigue") === 0, "a young village is spared intrigue"); w.head.since = d() - 90; for (const x of s.living()) if (x !== a) x.rel[a.info.id] = -0.8; s.drama.addRep(a, -2); w.r.chance = () => true; w.daily(); ok(!s.drama.hasMotion("wahl_abwahl"), "so even an unpopular head stays");
const lv = s.reife.level.bind(s.reife); s.reife.level = (g) => (g === "intrigue" ? 1 : lv(g)) as any; w.daily(); ok(s.drama.hasMotion("wahl_abwahl"), "later the council may be asked to remove an unpopular head"); const M = s.drama.extMotions.wahl_abwahl!; M.apply({ arg: a.info.id } as any, false); ok(w.head?.id === a.info.id, "voted down: the head stays"); M.apply({ arg: a.info.id } as any, true); ok(!w.head, "passed: the office is free");
// god mode, mayor, save
w.head = { id: a.info.id, kind: "head", since: d(), until: d() + 300 }; for (const x of s.living()) if (x !== a) x.rel[a.info.id] = 0; s.drama.addRep(a, 1); s.god("trusted"); const up = w.popularity(); s.god("scandal"); ok(w.popularity() < up, "god mode: a scandal costs trust, a trusted head gains it");
const m = s.living().find((x) => x !== a && s.age(x) > 30)!; s.entw.stadt = { since: d(), mayor: m.info.id, nextElection: d() + 700, offices: {} } as any; w.daily(); ok(w.head?.kind === "mayor" && w.head.id === m.info.id && !!w.head.promise, "in a town the mayor leads, with a promise too"); s.entw.stadt = undefined;
const z = new Sim(1); z.load(JSON.parse(JSON.stringify(s.save()))); ok(z.wahl.head?.id === w.head.id && JSON.stringify(z.wahl.record) === JSON.stringify(w.record), "saved and loaded"); const old = JSON.parse(JSON.stringify(s.save())); delete old.wahl; const y = new Sim(1); y.load(old); y.wahl.daily(); ok(y.wahl.head?.kind === "elder", "an older world starts with an elder");
s.die(m, "test"); w.daily(); ok(w.head?.id !== m.info.id, "nobody rules from the graveyard");
log(fails ? `${fails} FAILED` : "all ok"); process.exit(fails ? 1 : 0);
