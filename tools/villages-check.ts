// Checks how a hamlet grows into a village: name, well, chapel, market right and market, and that its people use them.
// Usage: bun run tools/villages-check.ts [world.json]
import "../server/config.ts";
import { readFileSync } from "node:fs";
import type { Building } from "../shared/protocol.ts";
import { Sim } from "../server/sim.ts";
import { WORKS } from "../server/weiler.ts";

const log = console.log; console.log = () => {};
let fails = 0, c = Date.now();
const ok = (x: boolean, what: string) => { log(`  ${x ? "ok" : "FAIL"}: ${what}`); if (!x) fails++; };
const s = new Sim(3);
if (process.argv[2]) s.load(JSON.parse(readFileSync(process.argv[2], "utf8"))); else s.initFresh();
const w = s.weiler as any, wo = s.wohnen as any, eco = s.economy as any;
const days = (n: number, each?: () => void) => { for (let d = 0; d < n; d++) { for (let i = 0; i < 144; i++) { s.advance(10, c += 1000); s.outbox.length = 0; each?.(); } } };
days(1);
const farm = s.buildings.filter((b) => b.kind === "farm").sort((a, b) => Math.hypot(b.x - 26, b.y - 22) - Math.hypot(a.x - 26, a.y - 22))[0]!;
const movable = s.living().filter((a) => !["priest", "innkeeper", "smith", "miller", "baker", "teacher"].includes(a.info.job)).map((a) => a.info.id);
let n = 0;
/** a finished house by the outlying farm with four people in it */
const house = () => {
  const p = wo.findPlot({ x: farm.x, y: farm.y }); if (!p) return false;
  const b: Building = { id: `bTest${n}`, kind: "house", name: `Test ${n++}`, x: p.x, y: p.y, w: 2, h: 2, door: { x: p.x + 1, y: p.y + 2 }, residents: [], stufe: 1 };
  wo.carve(b);
  for (const id of movable.splice(0, 4)) { const a = s.agents.get(id)!, old = s.bById.get(a.info.homeId); if (old?.residents) old.residents = old.residents.filter((q) => q !== id); a.info.homeId = b.id; b.residents!.push(id); a.coins = Math.max(a.coins, 60); }
  return true;
};
const stock = () => { for (const [g, k] of [["stein", 200], ["bretter", 200], ["naegel", 300]] as const) eco.g[g] = Math.max(eco.g[g] ?? 0, k); s.treasury = Math.max(s.treasury, 1500); s.food = Math.max(s.food, 4000); };
stock();
ok(house() && house(), "two houses by the outlying farm"); w.daily();
ok(w.list.length === 0, "are not a hamlet yet");
house(); w.daily();
const h = w.list[0];
ok(!!h?.name && w.houses(h).length === 3, `three houses are: ${h?.name}`);
let a = w.people(h)[0]; const centre = s.buildings.find((b) => b.kind === "well")!;
ok(s.taskHelpers(a).byKind("well") === centre && !wo.needMet("brunnen", s.bById.get(a.info.homeId)), "their well is still the one by the plaza, too far for a better house");
let days0 = 0, seen = false;
while (!h.well && days0++ < 40) { stock(); days(1, () => { seen ||= s.living().some((x) => x.task?.kind === "weiler_bau"); }); }
ok(seen && !!h.well, `the neighbours dig a well themselves (${days0} days)`);
a = w.people(h)[0]; // whoever lives there now
const far = () => w.houses(h).filter((b: Building) => !wo.needMet("brunnen", b)).map((b: Building) => `${b.x},${b.y}`);
ok(!far().length, `the well is close enough for every house ${far().join(" ")}`);
ok(s.taskHelpers(a).byKind("well")?.id === h.well && wo.needMet("brunnen", s.bById.get(a.info.homeId)) && s.weiler.health(a) < 1 && !!s.weiler.green(a)?.length, "and use it: water, housing, meeting place");
ok(!h.chapel && !h.bau, "no chapel with three houses");
house(); house(); w.daily();
/** the rest of the work at once */
const rush = () => { if (h.bau) w.progress(h, a, WORKS[h.bau.what as "chapel"].work * 2); };
ok(h.bau?.what === "chapel", "five houses start a chapel"); const site = s.bById.get(h.bau?.id ?? "");
ok(s.taskHelpers(a).byKind("church")?.kind === "church" && site?.construction === 0, "nobody prays in a building site"); rush();
a = w.people(h)[0];
ok(s.taskHelpers(a).byKind("church")?.id === h.chapel && wo.needMet("kirche", s.bById.get(a.info.homeId)), "then they pray in their own chapel");
const priest = s.living().find((x) => x.info.job === "priest")!; let rides = 0; for (let k = 0; k < 200; k++) if (w.workTask(priest, 120)?.enter === h.chapel) rides++;
ok(rides > 10 && rides < 60, "and the priest rides out now and then");
house(); house(); house(); w.daily();
ok(w.people(h).length >= WORKS.market.people && !h.market && !h.right && h.asked !== undefined, "eight houses ask the council for the market right");
const m = (s.drama as any).extMotions.weiler_markt; ok(!!m.text({ arg: h.id }).title && m.apply({ arg: h.id }, false).length > 0 && !h.right, "a refusal is possible");
h.asked = -99; w.askRight(h); ok(h.asked === -99, "and means waiting"); m.apply({ arg: h.id }, true); w.daily();
ok(h.right && h.bau?.what === "market", "with the right they build it"); rush(); w.daily();
ok(w.view()[0].village && s.living().some((x) => x.workId === h.market && x.info.job === "merchant"), "the hamlet is a village with a trader");
ok(s.buildings.find((b) => b.kind === "market")!.id !== h.market && s.buildings.find((b) => b.kind === "well") === centre, "the main village keeps its own market and well");
const save = JSON.parse(JSON.stringify(s.save())), s2 = new Sim(1); s2.load(save);
ok(JSON.stringify(s2.weiler.view()) === JSON.stringify(s.weiler.view()), "all of it survives save and load");
stock(); days(4); ok(s.living().every((x) => Number.isFinite(x.x) && x.coins >= 0), "life goes on");
delete save.weiler; const s3 = new Sim(1); s3.load(save); ok(s3.weiler.list.length === 0, "an older save simply has no hamlets yet");
log(fails ? `\n${fails} FAILED` : "\nALL OK"); process.exit(fails ? 1 : 0);
