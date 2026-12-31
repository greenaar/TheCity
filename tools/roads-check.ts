// Checks the road path (dirt → gravel → stone), mud, the locked-project list and the road & household laws.
// Usage: bun run tools/roads-check.ts [world.json]   (with a save: also loads it and runs it for ten days)
import "../server/config.ts";
import { readFileSync } from "node:fs";
import { Sim } from "../server/sim.ts";
import { PROJECT } from "../server/wissensbaum.ts";
import { MINUTES_PER_DAY as DAY } from "../shared/protocol.ts";

const log = console.log; console.log = () => {};
let fails = 0;
const ok = (c: boolean, what: string) => { log(`  ${c ? "ok" : "FAIL"}: ${what}`); if (!c) fails++; };
const s = new Sim(3); s.initFresh();
const e = s.entw as any;
const view = () => { e.cache = undefined; e.viewCache = undefined; return s.entw.view()!; };
const open = (id: string): boolean => e.projectOpen(PROJECT.get(id)!);
const know = (...ids: string[]) => { for (const id of ids) { s.discovered.push(id); s.living()[0]!.ideas[id] = { conf: 1, tests: 3, successes: 3, heard: 3, since: 0, seen: 1 } as any; } e.cache = undefined; };
const day = (d: number) => { s.T = d * DAY + 600; e.cache = undefined; };
const road = s.map.terrain.indexOf("road"), grass = s.map.terrain.indexOf("grass"), W = s.map.width;
const at = (i: number) => s.speedAt((i % W) + 0.5, Math.floor(i / W) + 0.5);

ok(!open("schotterwege") && !open("steinwege"), "at the start neither gravel nor stone is on offer");
know("schwerer_pflug"); ok(!open("schotterwege"), "the plough no longer unlocks gravel");
know("quellwasser", "wegebau"); ok(open("schotterwege"), "ditches and camber unlock gravel");
const lock = view().locked!.find((p) => p.name === PROJECT.get("steinwege")!.name)!;
ok(lock.needs.length === 3, `stone roads list what they wait for: ${lock.needs.join(" + ")}`);

const speeds: number[][] = [];
for (const g of ["", "schotterwege", "steinwege"]) {
  if (g) e.built[g] = 1;
  day(100); const dry = at(road), land = at(grass); day(5); const wet = at(road);
  speeds.push([dry, wet, land, at(grass)]);
}
const [dirt, gravel, stone] = speeds as [number[], number[], number[]];
ok(dirt[1]! < dirt[0]! && dirt[1]! > dirt[3]!, "mud slows dirt roads, which still beat open ground");
ok(gravel[0]! > dirt[0]! && stone[0]! > gravel[0]!, `each step is faster (${speeds.map((x) => x[0]!.toFixed(2)).join(" < ")})`);
ok(gravel[1]! / gravel[0]! > 0.9 && stone[1] === stone[0], "gravel is nearly mud-proof, stone completely");
day(100); s.stormUntil = s.T - 60; ok(view().roads!.muddy, "mud after a storm"); s.T += 2 * DAY; ok(!view().roads!.muddy, "it dries within a day or so");
e.built = { steinwege: 1 }; ok(!open("schotterwege") && !view().locked!.some((p) => p.name === PROJECT.get("schotterwege")!.name), "paved villages are not offered gravel");
e.built = {}; know("pflaster", "kalkmoertel"); ok(!open("steinwege"), "stone needs gravel first"); e.built = { schotterwege: 1 }; ok(open("steinwege"), "then stone is on offer");
e.built = {};
for (const [id, lever, up] of [["pfropfen", "sammeln", 1], ["fettgerbung", "leder", 1], ["labkaese", "vieh", 1], ["hopfen", "verderb", 0], ["kamin", "gesund", 0], ["speichenrad", "karawane", 1]] as const) {
  e.cache = undefined; const b = s.entw.mult(lever); know(id); s.T += 30; /* known laws are looked up every half hour */ e.cache = undefined; const a = s.entw.mult(lever);
  ok(up ? a > b : a < b, `${id} changes ${lever}: ${b.toFixed(2)} → ${a.toFixed(2)}`);
}
if (process.argv[2]) {
  const w = new Sim(); w.load(JSON.parse(readFileSync(process.argv[2], "utf8")));
  const n = w.living().length; let c = Date.now();
  for (let i = 0; i < 10 * 240; i++) { w.advance(6, c += 1000); w.outbox.length = 0; }
  const v = w.entw.view()!;
  ok(w.living().length > n * 0.8 && v.lawsTotal > 70, `the save runs on (${w.living().length} inhabitants, ${v.laws} of ${v.lawsTotal} laws)`);
  log("  roads:", JSON.stringify(v.roads), "\n  locked:", v.locked!.slice(0, 6).map((p) => `${p.name} ← ${p.needs.join(" + ")}`).join("; "));
}
log(fails ? `\n${fails} FAILED` : "\nALL OK");
process.exit(fails ? 1 : 0);
