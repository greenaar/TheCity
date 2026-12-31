// Checks the growth on all sides: every position of the village moves with the land, nothing is forgotten, and life goes on (server/ausdehnung.ts,
// wachstum.ts, land.ts, shared/landscape.ts). Usage: bun run tools/outward-check.ts [world.json] [--list]
import "../server/config.ts";
import { readFileSync } from "node:fs";
import { Sim } from "../server/sim.ts";
import { GROW, nextSize } from "../server/wachstum.ts";
import { LANDSCAPES, cellAt, landOf, landOfTile, zonesOf } from "../shared/landscape.ts";

const log = console.log; console.log = () => {};
let fails = 0; const ok = (c: boolean, what: string) => { log(`  ${c ? "ok" : "FAIL"}: ${what}`); if (!c) fails++; };
const file = process.argv.slice(2).find((a) => !a.startsWith("--")), list = process.argv.includes("--list"); let c = Date.now();
const run = (s: Sim, n: number) => { for (let i = 0; i < n; i++) { s.advance(10, c += 1000); s.outbox.length = 0; } };
if (file) { GROW.maxW = 320; GROW.maxH = 240; } // a finished world has to grow once more
const s = new Sim(9); if (file) s.load(JSON.parse(readFileSync(file, "utf8"))); else s.initFresh(); run(s, 144 * (file ? 1 : 12));
type Any = any; // eslint-disable-line
const copy = (x: unknown): Any => JSON.parse(JSON.stringify(x));
const before = copy(s.save()), ow = s.map.width, oh = s.map.height; let steps = 0;
if (nextSize(ow, oh)) { s.land.grow("tamed"); steps++; }
const after = copy(s.save()), W = s.map.width, H = s.map.height, dx = (after.map.ox ?? 0) - (before.map.ox ?? 0), dy = (after.map.oy ?? 0) - (before.map.oy ?? 0), move = (i: number) => (((i / ow) | 0) + dy) * W + (i % ow) + dx;
if (steps) {
  ok(dx > 0 && dy > 0 && Math.abs(W - ow - 2 * dx) <= 1 && Math.abs(H - oh - 2 * dy) <= 1, `new land on every side (${ow}×${oh} → ${W}×${H}, moved by ${dx}, ${dy})`);
  const wrong = before.map.terrain.filter((t: string, i: number) => after.map.terrain[move(i)] !== t).length, tilted = before.map.elevation.filter((t: number, i: number) => after.map.elevation[move(i)] !== t).length; ok(wrong + tilted <= 5, `the old land lies in the new as it was (${wrong} tiles of ground, ${tilted} heights differ)`); // a bridge may be mended
  // every { x, y } has moved, or is known to be something else
  const still = new Map<string, number>(), odd = new Map<string, number>(); let moved = 0;
  const APART = new Set(["raffer", "tochter", "map"]);
  const walk = (a: Any, b: Any, path: string) => {
    if (a === null || b === null || typeof a !== "object" || typeof b !== "object") {
      if (typeof a === "number" && a === b && Number.isInteger(a) && a > ow * 3 && a < ow * oh) odd.set(path, (odd.get(path) ?? 0) + 1);
      if (typeof a === "string" && a === b && /^\D*\d+[,:_]\d+$/.test(a)) odd.set(path + "$", (odd.get(path + "$") ?? 0) + 1); return;
    }
    if (typeof a.x === "number" && typeof a.y === "number" && !Array.isArray(a)) { if (Math.abs(a.x + dx - b.x) < 1e-6 && Math.abs(a.y + dy - b.y) < 1e-6) moved++; else still.set(path, (still.get(path) ?? 0) + 1); }
    if (Array.isArray(a) && a.length >= 2 && a.length <= 5 && typeof a[0] === "number" && typeof a[1] === "number" && a[0] === b[0] && a[1] === b[1] && a[0] > 5 && a[1] > 5 && a[0] < ow && a[1] < oh) odd.set(path + "[]", (odd.get(path + "[]") ?? 0) + 1);
    const big = !Array.isArray(a) && Object.keys(a).length > 40; for (const k in a) { if (big && path && /^\d+$/.test(k) && k in b && Number(k) > ow * 3) odd.set(path + "{key}", (odd.get(path + "{key}") ?? 0) + 1); walk(a[k], b[k], path + (Array.isArray(a) ? "[]" : big && path || /\d/.test(k) ? ".*" : `.${k}`)); }
  };
  for (const k in before) if (!APART.has(k)) walk(before[k], after[k], k);
  for (const k in before.map) if (!["terrain", "elevation", "props", "known", "width", "height", "ox", "oy", "zones"].includes(k)) walk(before.map[k], after.map[k], `map.${k}`);
  ok(moved > 100 && !still.size, `${moved} positions moved, none left behind ${[...still].map(([k, n]) => `${k} ×${n}`).join(", ")}`);
  if (list) for (const [k, n] of odd) log(`     ? ${k} ×${n}`);
  const P = (m: Any) => m.props.map((p: Any) => `${Math.round(p.x * 1000)},${Math.round(p.y * 1000)}`); const now = new Set(P(after.map)); ok(before.map.props.filter((p: Any) => !now.has(`${Math.round((p.x + dx) * 1000)},${Math.round((p.y + dy) * 1000)}`)).length < before.map.props.length * 0.02, "trees and stones stand where they stood");
}
ok(s.living().every((a) => a.x >= 0 && a.y >= 0 && a.x < W && a.y < H) && s.land.places.every((p) => (p.tiles ?? []).every((i) => Math.hypot(i % W - p.x, ((i / W) | 0) - p.y) < 8)), "people and places are on the map");
{ const { map: m } = s, plaza = s.tiles.plaza[0]!, a = s.living().find((q) => !q.inside?.startsWith("@") && s.age(q) > 14)!; a.inside = undefined; a.x = plaza.x + 0.5; a.y = plaza.y + 0.5; const E = s.tiles, bad = [E.eastEdge, E.westEdge].filter((p) => !s.planPath(a, p, false)); ok(!bad.length && m.terrain[E.eastEdge.y * W + W - 1] === "road" && m.terrain[E.westEdge.y * W] === "road", "roads lead to both ends of the world"); }
const people = s.living().length; run(s, 144 * 3); ok(s.living().length > people * 0.85 && s.living().filter((a) => a.path.length || a.inside || a.task).length > people * 0.5, `life goes on (${people} → ${s.living().length})`);
const z = new Sim(1); z.load(copy(s.save())); ok(z.map.ox === s.map.ox && z.map.zones?.length === s.map.zones?.length && z.land.grown === s.land.grown, "saved and loaded");
if (!file) {
  while (nextSize(s.map.width, s.map.height) && s.land.grow("used")) { steps++; run(s, 12); }
  const m = s.map, Z = zonesOf(m)!, seen = new Set([...Z].map((k) => LANDSCAPES[k])); ok(m.width === GROW.maxW && m.height === GROW.maxH && Math.abs((m.ox ?? 0) - (GROW.maxW - 128) / 2) <= 2 && Math.abs((m.oy ?? 0) - (GROW.maxH - 96) / 2) <= 5, `the first map lies in the middle of the largest (${m.ox}, ${m.oy} after ${steps} steps)`);
  ok(seen.size >= 3 && Z.length === m.width * m.height && landOfTile(m, (m.oy! + 20) * m.width + m.ox! + 20) === "valley", `new landscapes: ${[...seen].join(", ")}`); ok(JSON.stringify(m.zones).length < 12000, `described in ${JSON.stringify(m.zones).length} letters`);
  const b = s.buildings.filter((q) => m.terrain[q.door.y * m.width + q.door.x] === "water"); ok(!b.length, "no door in the water"); const riverless = s.fluss.bank().length; ok(riverless > 60, `the river still runs through (${riverless} places on its banks)`);
  let other = 0, n = 0; const kinds = new Set<string>(); for (let seed = 1; seed < 80; seed++) for (const [x, y] of [[-1, 0], [4, 1], [1, 3], [2, -1]]) { const l = cellAt(seed, "valley", x!, y!).land; n++; if (l !== "valley") { other++; kinds.add(l); } } ok(Math.abs(other / n - 0.5) < 0.08 && kinds.size === 5, `about every second patch is another landscape (${Math.round(other / n * 100)} %), all five occur`);
  const sea = new Sim(14); sea.anfang.start = { land: "coast", story: "settlers", goals: [] }; sea.initFresh(); run(sea, 20); sea.land.grow("used"); ok(!sea.map.ox && sea.map.oy! > 0 && sea.map.terrain[40 * sea.map.width] === "water", "on the coast the sea stays in the west");
  ok(landOf("hills") === "mountains" && GROW.tamed === 0.85, "older saves: hills are mountains; the map grows at 85 %");
}
log(fails ? `${fails} FAILED` : "all ok"); process.exit(fails ? 1 : 0);
