// Checks the time-lapse (server/zeitraffer.ts, client/zeitraffer.ts): a frame per season, small differences, the client puts together the same map, a growing board, thinning, save.
// Usage: bun run tools/timelapse-check.ts
import "../server/config.ts";
import { Sim } from "../server/sim.ts";
import { RAFFER, pack, unpack } from "../server/zeitraffer.ts";
import type { TimelapseFrame } from "../shared/protocol.ts";
const log = console.log; console.log = () => {};
let fails = 0, c = Date.now(); const ok = (x: boolean, what: string) => { log(`  ${x ? "ok" : "FAIL"}: ${what}`); if (!x) fails++; };
(globalThis as any).document = {}; (globalThis as any).navigator ??= { language: "en" }; const { expand } = await import("../client/zeitraffer.ts");
ok(unpack(pack("aaabccd????")) === "aaabccd????" && pack("aaaaab").length < 6, "packing loses nothing");
const s = new Sim(4); s.initFresh(); const z = s.zeitraffer as any, same = () => { const L = expand(z.frames); return L[L.length - 1]!.join("") === z.tiles(); }; z.daily(); ok(z.frames.length === 1 && !!z.frames[0].base && same(), "the first picture is a whole one"); z.daily(); ok(z.frames.length === 1, "one a season is enough");
const day = (d: number) => { s.T = d * 1440 + 10; z.daily(); }; for (let d = 1; d < 90; d++) day(d); ok(z.frames.length === 1, "nothing in between"); const g = s.map.terrain.findIndex((t) => t === "meadow" || t === "grass"); s.map.terrain[g] = "field"; s.land.known.fill(1, 0, 400); s.addChron("festival", "A test festival.", []); day(90);
ok(z.frames.length === 2 && !z.frames[1].base && z.frames[1].diff.length > 0 && same(), `the next one holds only what changed (${z.frames[1].diff.length / 2} tiles)`); ok(z.frames[1].ev.includes("A test festival.") && z.frames[1].people === s.living().length && z.frames[1].b.length === s.buildings.length, "with people, buildings and what happened"); day(180); ok(!z.frames[2].ev.includes("A test festival."), "every event once");
const w = s.map.width; s.land.known.fill(1); if (typeof (s.land as any).grow === "function") (s.land as any).grow(); if (s.map.width === w) (s.map as any).width = w; day(270); ok(same() && (s.map.width === w || !!z.frames[3].base), "a bigger board starts with a whole picture again");
const r0 = JSON.stringify(z.frames).length; ok(r0 < 60000, `small enough to send (${Math.round(r0 / 1024)} kB for ${z.frames.length} pictures)`); const y = new Sim(1); y.load(JSON.parse(JSON.stringify(s.save()))); (y.zeitraffer as any).tiles = z.tiles.bind(z); ok((y.zeitraffer as any).last === z.last && y.zeitraffer.frames.length === z.frames.length, "saved and loaded");
for (let i = 4; i < 420; i++) { const t = (g + i * 7) % s.map.terrain.length; if (s.map.terrain[t] !== "water") s.map.terrain[t] = i % 2 ? "field" : "forest"; day(i * 90); } ok(z.frames.length <= RAFFER.most && same() && z.frames[0].day === 0, `after a hundred years ${z.frames.length} pictures are left, and the map is still right`); const D = z.frames.map((f: TimelapseFrame) => f.day); ok(D.every((d: number, i: number) => !i || d > D[i - 1]!), "in order");
log(fails ? `${fails} FAILED` : "all ok"); process.exit(fails ? 1 : 0);
