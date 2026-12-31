// Checks the small map updates: whoever gets only the changes has the same village as somebody who gets all of it, for a fraction of the bytes (shared/karte.ts).
// Usage: bun run tools/patch-check.ts
import "../server/config.ts";
import { Sim } from "../server/sim.ts";
import { Patcher, patched, visible } from "../shared/karte.ts";
import type { Building, ServerMsg, WorldMap } from "../shared/protocol.ts";
const log = console.log; console.log = () => {};
let fails = 0; const ok = (x: boolean, what: string) => { log(`  ${x ? "ok" : "FAIL"}: ${what}`); if (!x) fails++; };
type Init = Extract<ServerMsg, { type: "init" }>;
const s = new Sim(5); s.initFresh(); const P = new Patcher(), init = () => s.initMsg() as Init; ok(P.step(init()) === undefined, "the first message is the whole village");
let map: WorldMap = JSON.parse(JSON.stringify(s.map)), B = new Map<string, Building>(init().buildings.map((b) => [b.id, JSON.parse(JSON.stringify(b))]));
const down = (x: number) => Math.floor(x * 1000 + 1e-6) / 1000, props = (m: WorldMap) => m.props.map((p) => `${p.kind},${down(p.x)},${down(p.y)},${down(p.v)},${p.g ?? ""}`).sort().join(";");
const same = (what: string) => {
  const whole = JSON.stringify(init()).length, m = P.step(init())!, text = JSON.stringify(m), q = JSON.parse(text) as typeof m; map = patched(map, q); for (const b of q.b ?? []) B.set(b.id, b); for (const id of q.gone ?? []) B.delete(id);
  const bad = [map.terrain.join() !== s.map.terrain.join() && "terrain", map.elevation.some((e, i) => Math.abs(e - s.map.elevation[i]!) > 0.00051) && "heights", props(map) !== props(s.map) && "props", [...B.values()].map((b) => JSON.stringify(b)).sort().join() !== s.buildings.map((b) => JSON.stringify(b)).sort().join() && "buildings", JSON.stringify(map.fences) !== JSON.stringify(s.map.fences) && "fences", JSON.stringify(map.keep) !== JSON.stringify(s.map.keep) && "keep"].filter(Boolean);
  ok(!bad.length, `${what}: the same village${bad.length ? ` – differs in ${bad.join(", ")}` : ""} (${text.length} bytes instead of ${whole})`); return { m: q, k: text.length / whole };
};
ok(!visible(same("nothing has happened").m), "nothing to draw anew"); const W = s.map.width, c = s.tiles.meadow.find((p) => p.x > 4 && p.y > 4 && !s.buildings.some((b) => Math.hypot(b.x - p.x, b.y - p.y) < 4))!, i = c.y * W + c.x;
s.map.terrain[i] = "water"; s.map.elevation[i] = 0.123; s.map.props = s.map.props.filter((p) => Math.floor(p.x) !== c.x); s.indexWorld(); ok(same("a pond").k < 0.1, "a small message");
s.map.terrain[i] = "grass"; const b = s.buildings.find((q) => q.kind === "house")!; s.buildings.splice(s.buildings.indexOf(b), 1); s.indexWorld(); same("a house is gone"); s.buildings.push({ ...b, x: b.x + 1 }); s.indexWorld(); same("and stands somewhere else");
s.map.play = { x: 3, y: 3 }; same("something new on the map"); delete s.map.play; same("and gone again"); let c0 = Date.now(); for (let k = 0; k < 144 * 12; k++) { s.advance(10, c0 += 1000); s.outbox.length = 0; } ok(same("after twelve days").k < 0.5, "still small");
s.map.width++; ok(P.step({ ...init(), map: { ...s.map, terrain: Array(s.map.width * s.map.height).fill("grass"), elevation: Array(s.map.width * s.map.height).fill(0), props: [] } }) === undefined, "a map that has grown is sent whole");
log(fails ? `${fails} FAILED` : "all ok"); process.exit(fails ? 1 : 0);
