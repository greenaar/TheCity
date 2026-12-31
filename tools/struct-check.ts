// Headless checks for structures: bridges & fields are upgradable over time and subject to nature.
// Run: THECITY_LANG=en bun run tools/struct-check.ts
import { Sim } from "../server/sim.ts";
import { PROJECTS } from "../server/wissensbaum.ts";

const s = new Sim();
s.initFresh();
let clock = 1_700_000_000_000;
Date.now = () => clock;
const advance = (min: number) => { for (let t = 0; t < min; t += 6) { clock += 1000; s.advance(6, clock); s.outbox.length = 0; } };
advance(1440 * 2); // two village days: anlagen are synced by the first daily tick

let fails = 0;
const ok = (cond: boolean, msg: string) => { if (!cond) { fails++; console.log("  FAIL:", msg); } else console.log("  ok:", msg); };
const g = s.geld as unknown as {
  anlagen: Record<string, { cond: number; lvl?: number; since: number; bau?: { from: number; days: number } }>;
  works(): { id: string; name: string; wert: number; rate: number }[];
  syncAnlagen(): void;
  ausbauCost(id: string): number;
  ausbauDays(cost: number): number;
  tickBau(): void;
  lvlOf(id: string): number;
  lvlFactor(id: string): number;
  natureHit(id: string, why: string, lo?: number, hi?: number): void;
  restoreWork(id: string): boolean;
  view(): { anlagen: { id: string; lvl: number; cond: number; bau?: number }[] } | undefined;
};
const eco = s.economy as unknown as { plots: { id: number; t: number[]; st: number; crop: string; w: number; g: number; weed: number; q: number; ripe: number; sown: number; done: number; x: number; y: number }[]; quality(p: unknown): number };
const dr = s.drama as unknown as { rules: { built: string[] }; extMotions: Record<string, { text: (q: { arg?: string }) => { title: string; yes: string; no: string; lage: string }; apply: (q: { arg?: string }, pass: boolean) => string }>; millBrokenUntil: number };
const en = s.entw as unknown as { built: Record<string, number>; recalc(): void; mult(l: string): number };

// --- fields are a structure (in works/anlagen with condition & level)
const works = g.works();
const fw = works.find((w) => w.id === "felder");
ok(!!fw, "fields are listed among the council works");
const anF = g.anlagen["felder"];
ok(!!anF, "fields have an anlage (condition + level)");
ok((anF?.lvl ?? 0) === 1, "fields start at level 1");
ok((anF?.cond ?? 0) > 0.9, "fields start in good condition");
const vw = g.view()?.anlagen.find((a) => a.id === "felder");
ok(!!vw && vw.lvl === 1, "the geld view exposes the structure level");

// --- condition & level change the harvest
const p = eco.plots[0]!;
const base = eco.quality(p);
anF!.cond = 0.5;
const worn = eco.quality(p);
ok(Math.abs(worn / base - (0.78 + 0.22 * 0.5)) < 0.02, `worn fields yield less (ratio ${(worn / base).toFixed(3)})`);
anF!.cond = 1; anF!.lvl = 2;
const ext = eco.quality(p);
ok(Math.abs(ext / base - 1.1) < 0.02, `an extended field yields 10 % more (ratio ${(ext / base).toFixed(3)})`);
anF!.lvl = 1;

// --- nature hits the fields
anF!.cond = 1;
g.natureHit("felder", "flut", 0.3, 0.3);
ok(anF!.cond < 0.8, `flood wears the fields (cond ${anF!.cond.toFixed(2)})`);

// --- the council can extend a structure (upgrade over time)
anF!.cond = 1; anF!.lvl = 1; anF!.since = s.dayAbs() - 1000;
s.treasury = 5000;
const before = s.treasury, cost = g.ausbauCost("felder");
const res = dr.extMotions["geld_ausbau"].apply({ arg: "felder" }, true);
ok(g.lvlOf("felder") === 1 && anF!.bau!.days === g.ausbauDays(cost), `geld_ausbau starts the work, which takes time (${res})`);
ok(g.ausbauDays(200) < g.ausbauDays(800), "a bigger change takes longer");
anF!.bau!.from -= anF!.bau!.days - 1; g.tickBau(); ok(g.lvlOf("felder") === 1, "not finished a day early"); ok(g.view()!.anlagen.find((a) => a.id === "felder")!.bau! > 0.8, "and the progress is shown");
anF!.bau!.from -= 1; g.tickBau(); ok(g.lvlOf("felder") === 2 && !anF!.bau, "then the fields are at level 2");
ok(Math.round(before - s.treasury) === cost, `the extension costs the computed price (${cost})`);
ok(anF!.cond === 1, "an extended structure is put in good order");
const txt = dr.extMotions["geld_ausbau"].text({ arg: "felder" });
ok(/3/.test(txt.title + " " + txt.lage), "the upgrade motion text names the next level");

// --- upgrade strengthens project effects (steinbruecke)
en.built["steinbruecke"] = 1;
g.syncAnlagen();
const anB = g.anlagen["steinbruecke"]!;
anB.cond = 1; anB.lvl = 1; en.recalc();
const m1 = en.mult("karawane");
anB.lvl = 3; en.recalc();
const m3 = en.mult("karawane");
ok(m3 > m1 + 0.05, `an extended stone bridge boosts trade more (${m1.toFixed(2)} -> ${m3.toFixed(2)})`);
ok(Math.abs(g.lvlFactor("steinbruecke") - 1.5) < 1e-9, "level factor at level 3 is 1.5");

// --- bridges & fields are subject to nature: flood damages both, silt heals them
dr.rules.built.push("bruecke");
g.syncAnlagen();
const anBr = g.anlagen["bruecke"]!;
anBr.cond = 1; anBr.lvl = 1; anF!.cond = 1; anF!.lvl = 1;
s.god("flood");
ok(anF!.cond < 1, `flood damages the fields (cond ${anF!.cond.toFixed(2)})`);
ok(anBr.cond < 1, `flood damages the bridge (cond ${anBr.cond.toFixed(2)})`);
ok(dr.millBrokenUntil > s.T, "flood breaks the mill");
s.god("flood_silt");
ok(anF!.cond === 1 && anBr.cond === 1, "flood_silt restores fields & bridge");
ok(dr.millBrokenUntil === 0, "flood_silt repairs the mill");

// --- god event: extend a structure
const lvls = () => Object.values(g.anlagen).reduce((n, a) => n + (a.lvl ?? 1), 0);
const sum0 = lvls();
s.god("geld_ausbau");
ok(lvls() === sum0 + 1, "geld_ausbau raises one structure by a level");

// --- storm wears fields & bridges faster than ordinary works
anF!.cond = 1; anBr!.cond = 1;
{ const open = s.reife.open.bind(s.reife); s.reife.open = (k) => k === "storm" || open(k); } // as if the village were grown: a young one is spared (maturity-check)
s.stormUntil = s.T + 1440 * 60;
let hitF = 0, hitB = 0;
for (let i = 0; i < 400 && !hitF && !hitB; i++) {
  const beforeF = anF!.cond, beforeB = anBr.cond;
  (g as unknown as { dailyUnterhalt(d: number): void }).dailyUnterhalt(s.dayAbs());
  if (anF!.cond < beforeF) hitF = 1;
  if (anBr.cond < beforeB) hitB = 1;
  advance(1440);
}
ok(!!(hitF || hitB), `storms damage exposed structures (fields: ${hitF}, bridge: ${hitB})`);

// --- roads develop dirt → gravel → stone; bridge art follows its level
const en2 = s.entw as unknown as { built: Record<string, number>; view(): { fx: { road: number; bridge: number } } | undefined; viewCache?: unknown };
const fx = () => { en2.viewCache = undefined; return en2.view()!.fx; };
ok(PROJECTS.some((p) => p.id === "schotterwege"), "gravel roads exist as a council project");
ok(!!PROJECTS.find((p) => p.id === "steinwege")?.after?.includes("schotterwege"), "stone roads come after gravel roads");
en2.built["schotterwege"] = 1; en2.built["steinwege"] = 0;
ok(fx().road === 1, "gravel roads grade the road surface to gravel");
g.syncAnlagen();
ok(g.works().some((w) => w.id === "schotterwege"), "gravel roads are a council work with upkeep");
en2.built["steinwege"] = 1;
ok(fx().road === 2, "stone roads grade the road surface to stone");
en2.built["schotterwege"] = 0; en2.built["steinwege"] = 0;
ok(fx().road === 0, "unbuilt roads stay plain dirt");
en2.built["steinbruecke"] = 1;
ok(fx().bridge === 3, "a built stone bridge shows the stone bridge art");
en2.built["steinbruecke"] = 0; g.anlagen["bruecke"]!.lvl = 2; g.anlagen["bruecke"]!.cond = 1;
ok(fx().bridge === 2, "a level 2 timber bridge shows reinforced timber art");
g.anlagen["bruecke"]!.lvl = 1;
ok(fx().bridge === 1, "a level 1 bridge shows the simple timber art");

console.log(fails ? `\n${fails} FAILED` : "\nALL OK");
process.exit(fails ? 1 : 0);
