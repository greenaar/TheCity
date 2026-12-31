// Checks horses and journeys (server/pferde.ts): not before the village can afford it, wagons, faster carts and ploughs, travellers leave and return, save.
// Usage: bun run tools/horses-check.ts
import "../server/config.ts";
import { Sim } from "../server/sim.ts";
import { AWAY, HORSE } from "../server/pferde.ts";
const log = console.log; console.log = () => {};
let fails = 0, c = Date.now(); const ok = (x: boolean, what: string) => { log(`  ${x ? "ok" : "FAIL"}: ${what}`); if (!x) fails++; };
const run = (s: Sim, steps: number, each?: () => void) => { for (let i = 0; i < steps; i++) { s.advance(10, c += 1000); s.outbox.length = 0; each?.(); } };
const s = new Sim(8); s.initFresh(); run(s, 144); const p = s.pferde as any, M = (s.drama as any).extMotions, asked: string[] = []; (s.drama as any).motion = (q: any) => asked.push(q.ext);
s.treasury = 5000; p.daily(); ok(!asked.includes("pferd_kauf"), "a young village is not asked, however rich");
s.T = (HORSE.day + 20) * 1440 + 600; s.reife.people = () => HORSE.people; s.treasury = 200; p.daily(); ok(!asked.includes("pferd_kauf"), "nor a poor one"); s.treasury = 5000; p.daily(); ok(asked.includes("pferd_kauf"), "a grown one with money votes on horses");
p.asked = -999; p.daily(); asked.length = 0; for (let i = 0; i < 11; i++) { s.T += 1440; p.daily(); } ok(asked.includes("pferd_kauf"), "asked again soon if the full agenda dropped it");
ok(!p.drawn() && p.plough() === 1, "without horses nothing changes"); M.pferd_kauf.apply({}, true); ok(p.count() === 2 && s.treasury === 5000 - 2 * HORSE.price && s.buildings.some((b) => b.herd?.horses), "a pair is bought and stands on a farm");
if (!s.living().some((a) => a.info.job === "carpenter")) s.setJob(s.living().find((a) => a.info.job === "farmer")!, "carpenter");
for (const [g, n] of [["bretter", 300], ["eisen", 60], ["holz", 300]] as const) s.economy.add(g, n); for (let i = 0; i < 200 && !p.wagons; i++) p.workshop();
ok(!!p.cartwright() && p.wagons === 1 && p.drawn() && p.plough() > 1 && p.tripTime() < 1 && p.tripLoad() > 1, "a cartwright builds a wagon: faster carts, ploughs and trips");
s.outbox.length = 0; const R = s.buildings; s.transport.send("ox", "grain", R.find((b) => b.kind === "farm")!.door, R.find((b) => b.kind === "church")!.door, "x", "x"); const cart = s.outbox.find((m) => m.type === "cart") as any; ok(cart?.cart.kind === "horse", "carts are drawn by horses");
let foal = false; for (let i = 0; i < 400 && !foal; i++) { s.T = (360 + 10 + (i % 45)) * 1440; p.daily(); foal = p.foals() > 0; } p.addHorses(4); ok(foal, "the bought pair has foals in spring, also on two farms");
// a journey
const n = s.nachbarn as any; n.towns = [{ id: "t0", name: "Testham", side: "east", days: 1, cheap: "korn", dear: "tuch", base: "tuch", until: 0, stance: 0.4, since: 0, trades: 1, people: [], asked: {} }];
s.T = (360 + 40) * 1440 + 480; while (s.isSunday()) s.T += 1440; (s as any).lastDay = s.dayAbs(); s.krank.healAll(); s.stormUntil = 0; s.festivalUntil = 0; p.journey = undefined; p.next = 0; p.travel(s.dayAbs()); const j = p.journey; ok(j?.ids.length === 2, "two people set out");
const T2 = j.ids.map((id: string) => s.agents.get(id)!); const T2before = new Map<any, string>(T2.map((a: any) => [a, a.memories.find((m: string) => m.includes("Testham"))])); let away = false, starving = 0; const real = p.home.bind(p); let home = 0, told = false; /* looked at on arrival: a talkative person soon has thirty newer memories */ p.home = (x: any) => { home++; real(x); told = T2.every((a: any) => a.memories.some((m: string) => m.includes("Testham") && !m.includes(T2before.get(a) ?? "\0"))); }; const back0 = j.back; run(s, 144 * 6, () => { if (T2.every((a: any) => a.inside === AWAY)) away = true; if (T2.some((a: any) => a.inside === AWAY && a.needs.hunger > 0.95)) starving++; });
ok(away && !starving, "they leave the map and are looked after"); ok(home >= 1 && s.dayAbs() >= back0 && T2.every((a: any) => a.alive && a.inside !== AWAY), "and come home"); ok(told, "with something to tell");
p.journey = { ids: [T2[0].info.id], town: "t0", back: s.dayAbs() + 3, left: true }; T2[0].inside = AWAY; const again = new Sim(1); again.load(JSON.parse(JSON.stringify(s.save()))); ok(again.agents.get(T2[0].info.id)!.inside === AWAY && again.pferde.count() === p.count() && again.pferde.wagons === p.wagons, "saved, travellers included");
run(again, 144 * 5); ok(again.agents.get(T2[0].info.id)!.inside !== AWAY, "and they still come home after a restart");
log(fails ? `${fails} FAILED` : "all ok"); process.exit(fails ? 1 : 0);
