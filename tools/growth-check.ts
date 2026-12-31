// Checks the growing map: tile numbers stay right when it gets wider, every size up to the maximum works and loads again,
// building sites are no longer tied to the old board. Usage: bun run tools/growth-check.ts [world.json]
import "../server/config.ts";
import { readFileSync } from "node:fs";
import { Sim } from "../server/sim.ts";
import { GROW, nextSize } from "../server/wachstum.ts";

const log = console.log; console.log = () => {};
let fails = 0;
const ok = (c: boolean, what: string) => { log(`  ${c ? "ok" : "FAIL"}: ${what}`); if (!c) fails++; };
const s = new Sim(5);
if (process.argv[2]) s.load(JSON.parse(readFileSync(process.argv[2], "utf8"))); else s.initFresh();
let c = Date.now();
const days = (n: number, sim = s) => { for (let i = 0; i < n * 144; i++) { sim.advance(10, c += 1000); sim.outbox.length = 0; } };
days(2);
const use = s.land.inUse();
ok(use > 0.05 && use < GROW.at, `today ${Math.round(use * 100)} % of the usable land is in use`);
/** counted from the first tile of the first map: the village moves when land is added in the north and west */
const at = (list: number[]) => list.map((i) => `${i % s.map.width - (s.map.ox ?? 0)},${((i / s.map.width) | 0) - (s.map.oy ?? 0)}`).sort().join(" ");
const snap = () => ({ plots: at((s.economy as any).plots.flatMap((p: any) => p.t)), places: s.land.places.slice(0, 14).map((p) => at(p.tiles ?? [])).join("|"), known: at([...s.land.known.keys()].filter((i) => { const x = i % s.map.width - (s.map.ox ?? 0), y = ((i / s.map.width) | 0) - (s.map.oy ?? 0); return s.land.known[i] && x >= 0 && y >= 0 && x < 128 && y < 96; })), fields: s.tiles.fields.length });
let sizes = `${s.map.width}x${s.map.height}`, steps = 0, ratios = true, roads = true, seams = 0;
const before = snap(), pl0 = s.land.places.length;
while (nextSize(s.map.width, s.map.height)) {
  const area = s.map.width * s.map.height, ow = s.map.width, oh = s.map.height, ox = s.map.ox ?? 0, oy = s.map.oy ?? 0;
  if (!s.land.grow()) break;
  steps++; sizes += ` ${s.map.width}x${s.map.height}`;
  const r = (s.map.width * s.map.height) / area;
  if (nextSize(s.map.width, s.map.height) && Math.abs(r - 1.2) > 0.03) ratios = false;
  if (s.map.terrain[s.tiles.eastEdge.y * s.map.width + s.map.width - 1] !== "road") roads = false;
  { const E = s.map.elevation, W = s.map.width, x0 = s.map.ox! - ox, y0 = s.map.oy! - oy; for (let y = y0; y < y0 + oh; y++) for (const x of [x0, x0 + ow]) seams = Math.max(seams, Math.abs(E[y * W + x]! - E[y * W + x - 1]!)); for (let x = x0; x < x0 + ow; x++) for (const y of [y0, y0 + oh]) seams = Math.max(seams, Math.abs(E[y * W + x]! - E[(y - 1) * W + x]!)); }
  if (steps === 1) { const a = snap(); ok(a.plots === before.plots && a.places === before.places && a.fields === before.fields, "plots, places and fields stay where they are"); ok(a.known === before.known, "and so does the explored land"); }
  days(1);
}
ok(ratios, `each step adds 20 %: ${sizes}`);
ok(s.map.width === GROW.maxW && s.map.height === GROW.maxH && !s.land.grow(), "and stops at the largest size");
ok(roads, "the east road always reaches the edge");
ok(seams < 0.25, `no cliff at the seams (largest step ${seams.toFixed(2)})`);
ok(s.land.places.length >= pl0 + steps * 2 && new Set(s.land.places.map((p) => p.id)).size === s.land.places.length && (() => { const n = s.land.places.map((p) => p.name).filter(Boolean); return new Set(n).size === n.length; })(), `${s.land.places.length - pl0} new places, no name twice`);
const inside = s.land.places.every((p) => (p.tiles ?? []).every((i) => Math.hypot((i % s.map.width) - p.x, ((i / s.map.width) | 0) - p.y) < 7));
ok(inside, "fertile tiles lie around their place");
const p0 = s.map.props.every((p) => p.x >= 0 && p.y >= 0 && p.x < s.map.width && p.y < s.map.height); ok(p0, "all trees stand on the map");
const s2 = new Sim(1); s2.load(JSON.parse(JSON.stringify(s.save())));
ok(s2.map.width === s.map.width && s2.land.grown === steps && s2.land.known.length === s.land.known.length && s2.land.places.length === s.land.places.length, "a grown world survives save and load");
days(3, s2);

// building far out: everything explored, a farm in the far corner → houses may go there
s.land.known.fill(1);
const far = s.land.places.filter((p) => p.kind === "fertile").sort((a, b) => b.x + b.y - a.x - a.y)[0]!;
ok(!s.land.canBuild(far.x, far.y), "nobody builds in the middle of nowhere");
for (const i of far.tiles!.slice(0, 20)) s.map.terrain[i] = "field";
s.map.terrain[(far.y + 6) * s.map.width + far.x] = "road"; s.indexWorld();
ok(s.land.canBuild(far.x + 3, far.y + 3), "but next to outlying fields");
const plot = (s.wohnen as any).findPlot({ x: far.x, y: far.y }); ok(!!plot && Math.hypot(plot.x - far.x, plot.y - far.y) < 12, `and a hamlet finds a plot at ${plot?.x},${plot?.y}`);
// automatic growth: 70 % populated or 85 % explored and subjugated → next morning the map is bigger
const s3 = new Sim(5); s3.initFresh(); days(1, s3); const w3 = s3.map.width; s3.land.tamed = () => 0.84; s3.land.inUse = () => 0.69; days(2, s3); const still = s3.map.width === w3; s3.land.inUse = () => 0.71; days(2, s3);
ok(still && s3.map.width > w3, "69 % populated and 84 % subjugated change nothing, 71 % populated makes the map grow"); const w4 = s3.map.width; days(5, s3); ok(s3.map.width === w4, "but only once a month");
s3.land.inUse = () => 0.3; s3.land.tamed = () => 0.86; s3.land.grownAt = -99; days(2, s3); ok(s3.map.width > w4, "86 % explored and subjugated is enough by itself");
log(fails ? `\n${fails} FAILED` : "\nALL OK"); process.exit(fails ? 1 : 0);
