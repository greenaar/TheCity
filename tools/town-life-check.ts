// Checks that town life needs the charter: quarters, shops, rooms, market day, evenings, rents and unrest with their gate (server/stadtleben.ts).
// Usage: bun run tools/town-life-check.ts
import "../server/config.ts";
import { Sim } from "../server/sim.ts";
import { STADT } from "../server/stadtleben.ts";
const log = console.log; console.log = () => {};
let fails = 0, c = Date.now(); const ok = (x: boolean, what: string) => { log(`  ${x ? "ok" : "FAIL"}: ${what}`); if (!x) fails++; };
const run = (s: Sim, steps: number, each?: () => void) => { for (let i = 0; i < steps; i++) { s.advance(10, c += 1000); s.outbox.length = 0; each?.(); } };
const s = new Sim(14); s.initFresh(); run(s, 144); const t = s.stadtleben as any, d = () => s.dayAbs();
for (let i = 0; i < 30; i++) t.daily(); ok(!t.quarters.length && !t.shops.length && t.view() === undefined, "nothing of it without the town charter");
s.entw.stadt = { since: d(), nextElection: d() + 700, offices: {} } as any; t.daily(); const Q = t.quarters; ok(Q.length >= 2 && new Set(Q.map((q: any) => q.kind)).size === Q.length && new Set(Q.flatMap((q: any) => q.homes)).size === Q.flatMap((q: any) => q.homes).length, `quarters with names of their own (${Q.map((q: any) => q.kind).join(", ")})`);
// shops
const smith = s.living().find((a) => s.age(a) >= 25 && s.bById.get(a.info.homeId)?.kind === "house" && a.info.job !== "priest")!; s.setJob(smith, "weaver"); smith.coins = 200; s.life.ensure(smith).skill = 0.8; t.r.chance = (p: number) => p === STADT.shopChance; t.trade(1); const x = t.shops[0]; ok(!!x && x.owner === smith.info.id && s.bById.get(x.home)!.look?.sign === x.kind, `a skilled person with savings opens a shop (${x?.kind})`); ok(t.shopAt(x.home) === x && t.notes(smith).length > 1, "known to the house and the notes");
for (const a of s.living()) if (a !== smith) a.coins = 50; const c0 = smith.coins, tr = s.treasury; t.r.chance = () => false; t.trade(9); ok(smith.coins > c0 && s.treasury > tr, "customers come every week, the chest gets its share"); smith.coins = 0; t.trade(1); ok(!t.shops.length && s.bById.get(x.home)!.look?.sign !== x.kind, "an empty purse closes it, the sign comes down");
// rooms
const inn = s.buildings.find((b) => b.kind === "tavern")!, guest = s.createAgent({ surname: "Vogel", sex: "f", age: 24, job: "farmer", homeId: inn.id }); guest.coins = 60; for (const b of s.buildings) if (b.kind === "house") b.stufe = 3; t.r.chance = () => true; t.lodging(1); const q = t.rooms[0]; ok(!!q && q.lodger === guest.info.id && guest.info.homeId === q.home, "a lodger from the inn rents a room"); const g0 = guest.coins; t.lodging(5); ok(guest.coins === g0 - q.rent, "and pays every week");
// market day and evenings
s.season = () => "summer"; s.krank.quarantine = false; s.T = (Math.ceil(d() / 10) * 10 + 3) * 1440 + 7 * 60; (s as any).lastDay = d() - 1; t.r.chance = (p: number) => Math.random() < p; ok(t.marketDay() && t.view().market === 0, "every tenth day is market day"); let went = 0, stroll = 0; run(s, 95, () => { for (const a of s.living()) { if (a.task?.kind === "stadtmarkt") went++; if (a.task?.kind === "bummel") stroll++; } }); ok(went > 0, "people go to the market"); ok(stroll > 0, "and for a stroll in the evening");
// rents, unrest, cap
ok(s.reife.level("unrest") === 0 && t.rent() === STADT.rent, "rents stay low while the gate is shut"); t.unrest = 0; t.r.chance = () => true; t.rooms = [{ lodger: guest.info.id, home: q.home, rent: 2, since: 0 }]; for (let i = 0; i < 20; i++) t.trouble(d()); ok(t.unrest === 0 && t.rooms[0].rent === 2, "nobody raises them, nobody riots"); const lv = s.reife.level.bind(s.reife); s.reife.level = (g) => (g === "unrest" ? 1 : lv(g)) as any;
t.trouble(d()); ok(t.rooms[0].rent === 4 && s.drama.hasMotion("stadt_miete"), "in a big town rents rise and the council has to deal with it"); s.drama.extMotions.stadt_miete!.apply({} as any, true); ok(t.cap && t.rooms[0].rent === STADT.cap && t.rent() === STADT.cap, "it can cap them"); s.reife.level = lv;
const n = s.chronicle.length; s.treasury = 500; s.god("unrest"); ok(s.treasury < 500 && s.chronicle.length > n, "god mode: unrest at any time"); const b = s.treasury; s.god("great_market"); ok(s.treasury > b && t.unrest === 0, "and a great market against it");
const z = new Sim(1); z.load(JSON.parse(JSON.stringify(s.save()))); ok(z.stadtleben.quarters.length === Q.length && z.stadtleben.cap && z.stadtleben.rooms.length === 1, "saved and loaded"); const old = JSON.parse(JSON.stringify(s.save())); delete old.stadtleben; const y = new Sim(1); y.load(old); y.stadtleben.daily(); ok(y.stadtleben.quarters.length > 0, "an older town gets its quarters");
log(fails ? `${fails} FAILED` : "all ok"); process.exit(fails ? 1 : 0);
