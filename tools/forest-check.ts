// Checks the living forest (felling, stumps, saplings), the forester and the sawmill in their stages.
// Usage: bun run tools/forest-check.ts [world.json]   (with a save: starts from it instead of a new village)
import "../server/config.ts";
import { readFileSync } from "node:fs";
import { Sim } from "../server/sim.ts";
import { PROJECT } from "../server/wissensbaum.ts";

const log = console.log; console.log = () => {};
let fails = 0;
const ok = (c: boolean, what: string) => { log(`  ${c ? "ok" : "FAIL"}: ${what}`); if (!c) fails++; };
const s = new Sim(3);
if (process.argv[2]) s.load(JSON.parse(readFileSync(process.argv[2], "utf8"))); else s.initFresh();
const e = s.entw as any, f = s.forst as any;
let c = Date.now();
const days = (n: number) => { for (let i = 0; i < n * 144; i++) { s.advance(10, c += 1000); s.outbox.length = 0; } };
const finish = (id: string) => { // place and finish a council project at once
  const p = PROJECT.get(id)!, pr: any = { id, done: p.work, need: p.work, started: 0, miss: {}, lastMsg: 0 };
  if (p.bld) { const b = e.placeBuilding(p, pr); if (b) pr.bid = b.id; }
  e.projects.push(pr); e.finishProject(pr); s.outbox.length = 0;
};
const trees = () => s.map.props.filter((p) => p.kind.startsWith("tree")).length;

days(2);
ok(Math.abs(s.forst.stand() - 1) < 0.03, "the forest as it stands counts as full");
const cutter = s.living().find((a) => a.info.job === "woodcutter")!, t0 = trees();
s.forst.fell(1200, cutter);
ok(trees() === t0 - 10 && s.map.props.filter((p) => p.kind === "stump").length >= 10, "1200 wood = ten felled trees that leave stumps");
s.forst.fell(120 * 330, cutter);
const thin = s.forst.stand();
ok(thin < 0.75 && s.forst.yieldMult() < 1 && s.forst.yieldMult() >= 0.55, `a thin forest yields less (stand ${thin.toFixed(2)}, wood ×${s.forst.yieldMult().toFixed(2)})`);
ok(e.projectNeed(PROJECT.get("forsthaus")!) > 2, "and makes a forester urgent");

const wait = PROJECT.get("saegewerk")!;
ok(!e.projectOpen(wait), "no sawmill before the saw pit is known");
finish("saegewerk"); finish("forsthaus");
const mill = s.forst.sawmill(), lodge = s.forst.lodge();
ok(!!mill && !!lodge, "sawmill and lodge are built");
ok(s.living().filter((a) => a.info.job === "carpenter").every((a) => a.workId === mill!.id), "the carpenters work in the sawmill");
let ranger = s.living().find((a) => a.info.job === "forester");
ok(!!ranger && ranger.workId === lodge!.id, "a villager became forester");
if (!ranger) { ranger = cutter; s.setJob(ranger, "forester"); ranger.workId = lodge!.id; }

const y1 = s.forst.boardYield(), saw = () => { s.T += 1; e.cache = undefined; return s.entw.mult("saege"); }, s1 = saw();
finish("wassersaege"); ok(mill!.ausbau === 2, "the water saw improves the same building"); const y2 = s.forst.boardYield(), s2 = saw();
finish("gattersaege"); ok(mill!.ausbau === 3, "the gang saw is its third stage"); const y3 = s.forst.boardYield(), s3 = saw();
ok(1 < y1 && y1 < y2 && y2 < y3 && 1 < s1 && s1 < s2 && s2 < s3, `each stage saws faster (${[s1, s2, s3].map((x) => x.toFixed(2)).join(" < ")}) and wastes less (${[y1, y2, y3].join(" < ")})`);

// growth is slow: a season spends the time, the clock of the check is short
while (s.season() === "winter") s.T += 1440;
days(20);
const n1 = s.forst.planted;
ok(n1 > 0 && s.map.props.some((p) => p.g !== undefined), `the forester plants (${n1} trees in 20 days)`);
finish("baumschule"); e.cache = undefined; s.T += 1;
ok(lodge!.ausbau === 2 && s.entw.mult("forst") > 1.3, `the nursery speeds it up (×${s.entw.mult("forst").toFixed(2)})`);
const young = s.map.props.find((p) => p.g !== undefined)!, g0 = young.g!;
f.daily(); ok((young.g ?? 1) > g0, "saplings grow");
young.g = 0.9999; f.daily(); ok(young.g === undefined, "and become grown trees");
const j = JSON.parse(JSON.stringify(s.save())), s2b = new Sim(); s2b.load(j);
ok(s2b.forst.planted === s.forst.planted && Math.abs(s2b.forst.stand() - s.forst.stand()) < 0.02 && s2b.forst.sawmill()?.ausbau === 3, "forest, stages and counters survive save and load");
delete j.forst; for (const p of j.map.props) delete p.g; const old = new Sim(); old.load(j);
ok(Math.abs(old.forst.stand() - 1) < 0.01, "an old save starts with a full forest");
log(fails ? `\n${fails} FAILED` : "\nALL OK");
process.exit(fails ? 1 : 0);
