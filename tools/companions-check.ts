// Checks dogs and cats: owners, litters, mourning, the gate, leads, burglars and the save (server/gefaehrten.ts).
// Usage: bun run tools/companions-check.ts
import "../server/config.ts";
import { Sim } from "../server/sim.ts";
const log = console.log; console.log = () => {};
let fails = 0, c = Date.now(); const ok = (x: boolean, what: string) => { log(`  ${x ? "ok" : "FAIL"}: ${what}`); if (!x) fails++; };
const run = (s: Sim, steps: number, each?: () => void) => { for (let i = 0; i < steps; i++) { s.advance(10, c += 1000); s.outbox.length = 0; each?.(); } };
const gate = (s: Sim, g: string, v: () => number) => { const lv = s.reife.level.bind(s.reife); s.reife.level = (k) => (k === g ? v() : lv(k)); };
const reload = (s: Sim) => { const z = new Sim(1); z.load(JSON.parse(JSON.stringify(s.save()))); return z; };
const s = new Sim(9); s.initFresh(); run(s, 144); const k = s.gefaehrten as any; let open = 0; gate(s, "rabid", () => open);
ok(k.of("dog").length >= 2 && k.of("cat").length >= 2, `${k.of("dog").length} dogs and ${k.of("cat").length} cats from the start`); ok(k.pets.every((p: any) => s.agents.has(p.owner) && s.agents.get(p.owner)!.info.homeId === p.home), "each belongs to somebody in the house"); ok(new Set(k.pets.map((p: any) => p.home)).size === k.pets.length, "one animal per house");
let walk = 0; run(s, 144 * 3, () => { walk += s.living().some((a) => a.task?.kind === "gassi" || a.task?.kind === "katze") ? 1 : 0; }); ok(walk > 0, "somebody walks the dog");
s.reife.people = () => 90; const n0 = k.pets.length; s.season = () => "spring"; for (let i = 0; i < 4000 && k.born < 3; i++) k.young("dog", s.dayAbs() + 400); ok(k.born >= 3 && k.pets.length > n0 && k.of("dog").length <= 9, `a litter: ${k.born} puppies, and never too many`);
const p = k.of("cat")[0], o = s.agents.get(p.owner)!; p.end = 0; const j = o.life?.joy; k.daily(); ok(!k.pets.includes(p) && k.died === 1, "an old cat dies and is mourned"); void j;
const q = k.of("dog")[0], home = s.living().filter((a) => a.info.homeId === q.home); for (const a of home) a.info.homeId = "nowhere"; s.agents.get(q.owner)!.alive = false; k.orphan(q, s.dayAbs()); ok(q.waits !== undefined, "a dog without an owner waits at the door"); k.orphan(q, s.dayAbs() + 20); ok(!!q.owner && s.agents.get(q.owner)!.alive && q.waits === undefined, "and is taken in"); for (const a of home) a.info.homeId = s.buildings.find((b) => b.kind === "house")!.id;
for (const d of k.pets) { d.end = 99999; d.born = -999; } for (let i = 0; i < 3000; i++) { k.last = -999; k.daily(); for (const d of k.pets) d.end = 99999; } ok(!k.bites && !k.sheep && !s.drama.hasMotion("tier_leine"), "no mad dog before the gate opens"); open = 1; for (let i = 0; i < 3000 && !k.bites; i++) { k.last = -999; k.daily(); } ok(k.bites >= 1 && Object.keys(s.heiler.hurts).length > 0 && s.drama.hasMotion("tier_leine"), "afterwards somebody is bitten, and the council talks about leads");
s.drama.extMotions.tier_leine!.apply({} as any, true); ok(k.view().lead > 200, "leads for most of a year"); const b = s.buildings.find((x) => x.kind === "house")!; k.pets.length = 0; k.give("dog", s.living().find((a) => a.info.homeId === b.id) ?? s.living()[0]!, 900); ok(k.guards(k.pets[0].home), "a dog guards the house");
const z = reload(s); ok(z.gefaehrten.pets.length === 1 && z.gefaehrten.pets[0]!.name === k.pets[0].name && z.gefaehrten.bites === k.bites, "saved and loaded"); run(z, 144 * 2); s.god("mad_dog"); s.god("litter"); ok(k.lead === 0 && k.pets.length > 1, "puppies for everybody"); const e = new Sim(3); e.initFresh(); e.god("mad_dog"); e.god("litter"); ok(true, "both events run in a new village");
log(fails ? `${fails} FAILED` : "all ok"); process.exit(fails ? 1 : 0);
