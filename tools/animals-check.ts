// Checks the small miracles for animals (server/tiere.ts): only with petitions on, every effect, waiting time, unknown input, save.
// Usage: bun run tools/animals-check.ts
import "../server/config.ts";
import { Sim } from "../server/sim.ts";
import { CARES, TIERE } from "../server/tiere.ts";
import { T } from "../server/text/tiere.ts";
import { T as C } from "../client/text/tiere.ts";
const log = console.log; console.log = () => {};
let fails = 0, c = Date.now(); const ok = (x: boolean, what: string) => { log(`  ${x ? "ok" : "FAIL"}: ${what}`); if (!x) fails++; };
const s = new Sim(18); s.initFresh(); for (let i = 0; i < 144 * 3; i++) { s.advance(10, c += 1000); s.outbox.length = 0; }
const farm = s.buildings.find((b) => b.kind === "farm")!.id, t = s.tiere, f = s.herde.of[farm]!, later = (d: number) => { s.T += d * 1440; };
ok(CARES.every((a) => !t.care(a, farm)) && !t.view() && !s.stats().animals && t.n === 0, "without petitions nothing can be done and nothing is shown");
s.bitten.enable(true); ok(!!s.stats().animals, "with petitions the player can do something");
const milk = s.herde.cows(farm); ok(t.care("water", farm) && s.herde.cows(farm) > milk && t.young(farm) > 1, "full troughs: more milk, more young"); ok(!t.care("water", farm) && t.view()!.wait[`water:${farm}`] === TIERE.again, "the same again has to wait"); later(TIERE.again); ok(t.care("water", farm), "and works later"); later(TIERE.water); ok(s.herde.cows(farm) === milk, "it does not last for ever");
const room = (s.herde as any).room(farm); t.care("fodder", farm); const more = (s.herde as any).room(farm); ok(more.cows > room.cows && more.sheep > room.sheep, "full racks: more animals get through the winter");
f.ill = 9; ok(t.view()!.ill.includes(farm), "a sick barn is shown"); ok(t.care("heal", farm) && f.ill === undefined && t.safe(farm), "the murrain is over and stays away for a while");
s.wild.plenty(); s.wild.n.deer = 2; s.wild.n.hare = 1; ok(t.care("wild") && s.wild.n.deer > 2 && s.wild.n.hare > 1, "a clearing brings game back"); for (let i = 0; i < 40; i++) { later(TIERE.again); t.care("wild"); } ok(s.wild.n.deer <= s.wild.room().deer + 0.01, "never more than the woods can feed"); const n = s.chronicle.length, g = s.bitten.trust; ok(t.care("treat") && s.chronicle.length === n + 1 && s.bitten.trust > g, "somebody notices and tells it, trust grows");
ok(!t.care("water", "nowhere") && !t.care("water") && !t.care("constructor" as any, farm) && !t.care("heal", s.buildings.find((b) => b.kind === "church")!.id), "unknown places and acts are ignored");
ok(CARES.every((a) => T.text[a]("Ann", "farm", true).length > 20 && !!T.mem[a] && !!C.act[a]), "every act has its texts");
const z = new Sim(1); z.load(JSON.parse(JSON.stringify(s.save()))); ok(z.tiere.n === t.n && Object.keys(z.tiere.last).length === Object.keys(t.last).length, "saved and loaded"); const old = JSON.parse(JSON.stringify(s.save())); delete old.tiere; const y = new Sim(1); y.load(old); ok(y.tiere.n === 0, "older saves load");
s.bitten.enable(false); later(50); ok(!t.care("treat"), "switched off again, the animals are on their own");
log(fails ? `${fails} FAILED` : "all ok"); process.exit(fails ? 1 : 0);
