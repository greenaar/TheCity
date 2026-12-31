// Checks the fences: gardens, pastures and field edges, paths through the gates, nobody walks through a fence or over a rock face, everything stays within reach, and the save (server/zaun.ts).
// Usage: bun run tools/fence-check.ts
import "../server/config.ts";
import { Sim } from "../server/sim.ts";
import { astar } from "../server/astar.ts";
const log = console.log; console.log = () => {};
let fails = 0, c = Date.now(); const ok = (x: boolean, what: string) => { log(`  ${x ? "ok" : "FAIL"}: ${what}`); if (!x) fails++; };
// the path finder: a wall with one gate
const w = 9, wall = new Uint8Array(w * w); for (let x = 0; x < w; x++) if (x !== 7) wall[4 * w + x]! |= 1; const p0 = astar(w, w, () => 1, 2 * w + 1, 6 * w + 1, 1, wall)!, at = p0.findIndex((i) => i >= 4 * w); ok(p0[at]! % w === 7 && p0[at - 1]! % w === 7, `through the gate, straight and not across its corner (${p0.length} tiles)`); ok(astar(w, w, () => 1, 2 * w + 1, 6 * w + 1, 1)!.length === 5, "without a wall the short way");
wall[4 * w + 7]! |= 1; ok(!astar(w, w, () => 1, 2 * w + 1, 6 * w + 1, 1, wall), "no gate, no way");
/** did this step cross a closed edge? */
const crosses = (s: Sim, ax: number, ay: number, bx: number, by: number) => { const W = s.map.width, f = s.zaun.wall; let hit = false; const n = Math.ceil(Math.hypot(bx - ax, by - ay) / 0.02); let px = Math.floor(ax), py = Math.floor(ay); for (let k = 1; k <= n; k++) { const x = Math.floor(ax + (bx - ax) * k / n), y = Math.floor(ay + (by - ay) * k / n); if (x !== px && y === py && f[y * W + Math.max(x, px)]! & 2) hit = true; if (y !== py && x === px && f[Math.max(y, py) * W + x]! & 1) hit = true; px = x; py = y; } return hit; };
for (const seed of [9, 4]) {
  const s = new Sim(seed); s.initFresh(); const m = s.map, W = m.width, H = m.height, F = m.fences!; ok(F.gardens.length > 3 && F.pastures.length >= 1 && F.edges.length > 60, `village ${seed}: ${F.gardens.length} gardens, ${F.pastures.length} pastures, ${F.edges.length} pieces of fence`);
  const start = s.tiles.plaza[0]!, flood = (closed: boolean) => { const seen = new Set([start.y * W + start.x]), Q = [...seen]; while (Q.length) { const i = Q.pop()!, x = i % W, y = (i / W) | 0; for (const [go, j, shut] of [[x < W - 1, i + 1, s.zaun.wall[i + 1]! & 2], [x > 0, i - 1, s.zaun.wall[i]! & 2], [y < H - 1, i + W, s.zaun.wall[i + W]! & 1], [y > 0, i - W, s.zaun.wall[i]! & 1]] as const) if (go && !seen.has(j) && s.walkable(j) && !(closed && shut)) { seen.add(j); Q.push(j); } } return seen.size; }; ok(flood(true) === flood(false), "every place can still be reached, through gates");
  ok(F.gardens.every(([id, x, y, gw, gh]) => { const b = s.bById.get(id)!; return !(b.door.x >= x && b.door.x < x + gw && b.door.y >= y && b.door.y < y + gh); }), "gardens lie behind the house, not in front of the door");
  let steps = 0, through = 0, rock = 0; const mv = s.move.bind(s); s.move = (a, dt) => { let x = a.x, y = a.y; const P = a.path, from = a.pathIdx, r = mv(a, dt); if (x !== a.x || y !== a.y) { steps++; for (const q of [...P.slice(from, a.pathIdx), { x: a.x, y: a.y }]) { if (crosses(s, x, y, q.x, q.y)) through++; x = q.x; y = q.y; } const i = Math.floor(a.y) * W + Math.floor(a.x); if (m.terrain[i] === "rock" && !s.gelaende.site(i)) rock++; } return r; };
  for (let i = 0; i < 1440; i++) { s.advance(1, c += 100); s.outbox.length = 0; }
  ok(steps > 2000 && through === 0, `a day of walking: ${steps} steps, ${through} through a fence`); ok(rock === 0, `${rock} steps on a rock face`);
  const z = new Sim(1); z.load(JSON.parse(JSON.stringify(s.save()))); ok(JSON.stringify(z.map.fences) === JSON.stringify(s.map.fences), "the same fences after loading");
  s.zaun.index(); const now = m.fences!.gardens.length, g = m.fences!.gardens[0]!, i = g[2] * W + g[1]; m.terrain[i] = "road"; s.indexWorld(); ok(!m.fences!.gardens.some((q) => q[0] === g[0]) && s.zaun.dirty, "a garden gives way to a road, and the clients hear about it"); ok(m.fences!.gardens.length === now - 1, "the other gardens stay where they are");
}
// on screen: past a trunk in a soft arc, never into a fence
const { Nav } = await import("../client/three/nav.ts"); const nav = new Nav(), o = { x: 0, z: 0 }; nav.addCircle(5.5, 5.5, 0.18); nav.addSegment(4, 5.75, 7, 5.75); let near = 9, jump = 0, was = 0, over = 0; for (let x = 4; x < 7; x += 0.02) { const z = 5.52, on = nav.aside(x, z, 1, 0, 0.1, o), d = on ? o.z : 0; near = Math.min(near, Math.hypot(x + (on ? o.x : 0) - 5.5, z + d - 5.5)); jump = Math.max(jump, Math.abs(d - was)); was = d; if (z + d > 5.7) over++; }
ok(near >= 0.27 && !over, `people pass a trunk ${near.toFixed(2)} away, on the side without the fence`); ok(jump < 0.12, `without a jump (${jump.toFixed(2)} at most; main3d.ts smooths it further)`);
log(fails ? `${fails} FAILED` : "all ok"); process.exit(fails ? 1 : 0);
