// Deterministic headless checks for client/three/nav.ts (animal steering + separation).
// Run with `bun run tools/nav-check.ts`; exits non-zero on any collision/crossing violation.
import { Nav, findWay, separate, steerMove, walkTo, type Walker, type Body, type PersonCircle, type Vec2 } from "../client/three/nav.ts";

let violations = 0;
let checks = 0;
function fail(msg: string) {
  violations++;
  if (violations <= 20) console.log("  VIOLATION:", msg);
}
function ok(cond: boolean, msg: string) {
  checks++;
  if (!cond) fail(msg);
}

// deterministic RNG
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---- geometry assertions (independent of nav internals)
function orient(ax: number, az: number, bx: number, bz: number, cx: number, cz: number) {
  return (bx - ax) * (cz - az) - (bz - az) * (cx - ax);
}
function onBox(px: number, pz: number, ax: number, az: number, bx: number, bz: number) {
  return px >= Math.min(ax, bx) - 1e-9 && px <= Math.max(ax, bx) + 1e-9 && pz >= Math.min(az, bz) - 1e-9 && pz <= Math.max(az, bz) + 1e-9;
}
function segsIntersect(ax: number, az: number, bx: number, bz: number, cx: number, cz: number, dx: number, dz: number) {
  const d1 = orient(cx, cz, dx, dz, ax, az), d2 = orient(cx, cz, dx, dz, bx, bz);
  const d3 = orient(ax, az, bx, bz, cx, cz), d4 = orient(ax, az, bx, bz, dx, dz);
  if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) return true;
  if (Math.abs(d1) < 1e-12 && onBox(ax, az, cx, cz, dx, dz)) return true;
  if (Math.abs(d2) < 1e-12 && onBox(bx, bz, cx, cz, dx, dz)) return true;
  if (Math.abs(d3) < 1e-12 && onBox(cx, cz, ax, az, bx, bz)) return true;
  if (Math.abs(d4) < 1e-12 && onBox(dx, dz, ax, az, bx, bz)) return true;
  return false;
}
function ptSegDist(px: number, pz: number, ax: number, az: number, bx: number, bz: number) {
  const vx = bx - ax, vz = bz - az, l2 = vx * vx + vz * vz;
  const t = l2 > 1e-12 ? Math.max(0, Math.min(1, ((px - ax) * vx + (pz - az) * vz) / l2)) : 0;
  return Math.hypot(px - (ax + vx * t), pz - (az + vz * t));
}
function ptRectDist(px: number, pz: number, x0: number, z0: number, x1: number, z1: number) {
  const dx = px < x0 ? x0 - px : px > x1 ? px - x1 : 0;
  const dz = pz < z0 ? z0 - pz : pz > z1 ? pz - z1 : 0;
  return Math.hypot(dx, dz);
}

interface Fence { x0: number; z0: number; x1: number; z1: number }
interface Arena { nav: Nav; rects: [number, number, number, number][]; circles: [number, number, number][]; fences: Fence[] }

function checkPos(a: Arena, x: number, z: number, r: number, tag: string): boolean {
  if (a.nav.blocked(x, z, r)) return false;
  for (const [x0, z0, x1, z1] of a.rects) if (ptRectDist(x, z, x0, z0, x1, z1) < r - 1e-9) { fail(`${tag} inside rect at ${x.toFixed(2)},${z.toFixed(2)}`); return false; }
  for (const [cx, cz, cr] of a.circles) if (Math.hypot(x - cx, z - cz) < r + cr - 1e-9) { fail(`${tag} inside circle at ${x.toFixed(2)},${z.toFixed(2)}`); return false; }
  for (const f of a.fences) if (ptSegDist(x, z, f.x0, f.z0, f.x1, f.z1) < r + 0.04 - 1e-9) { fail(`${tag} on fence at ${x.toFixed(2)},${z.toFixed(2)}`); return false; }
  return true;
}
function checkMove(a: Arena, x0: number, z0: number, x1: number, z1: number, r: number, tag: string) {
  if (x0 === x1 && z0 === z1) return;
  checks++;
  if (!a.nav.segmentClear(x0, z0, x1, z1, r)) fail(`${tag} swept path blocked (${x0.toFixed(2)},${z0.toFixed(2)})->(${x1.toFixed(2)},${z1.toFixed(2)})`);
  for (const f of a.fences) if (segsIntersect(x0, z0, x1, z1, f.x0, f.z0, f.x1, f.z1)) fail(`${tag} crossed fence (${x0.toFixed(2)},${z0.toFixed(2)})->(${x1.toFixed(2)},${z1.toFixed(2)})`);
}

function addRect(a: Arena, x0: number, z0: number, x1: number, z1: number) {
  const r: [number, number, number, number] = [Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1)];
  a.rects.push(r); a.nav.addRect(r[0], r[1], r[2], r[3]);
}
function addCircle(a: Arena, x: number, z: number, rad: number) {
  a.circles.push([x, z, rad]); a.nav.addCircle(x, z, rad);
}
function addFence(a: Arena, x0: number, z0: number, x1: number, z1: number) {
  a.fences.push({ x0, z0, x1, z1 }); a.nav.addSegment(x0, z0, x1, z1, 0.04);
}
function freeSpot(a: Arena, R: () => number, x0: number, x1: number, z0: number, z1: number, r: number): [number, number] {
  for (let i = 0; i < 400; i++) {
    const x = x0 + R() * (x1 - x0), z = z0 + R() * (z1 - z0);
    if (!a.nav.blocked(x, z, r)) return [x, z];
  }
  return [(x0 + x1) / 2, (z0 + z1) / 2];
}

// ================================================================ test 1: random walk among obstacles
function testRandomWalk() {
  console.log("[1] random animals among rect/circle/fence obstacles");
  const R = rng(20261228);
  const a: Arena = { nav: new Nav(), rects: [], circles: [], fences: [] };
  // random solid obstacles in a 14×14 arena, keeping the border free
  for (let i = 0; i < 10; i++) {
    const w = 0.25 + R() * 0.9, d = 0.25 + R() * 0.9;
    const x = -5 + R() * (10 - w), z = -5 + R() * (10 - d);
    addRect(a, x, z, x + w, z + d);
  }
  for (let i = 0; i < 8; i++) addCircle(a, -5 + R() * 10, -5 + R() * 10, 0.15 + R() * 0.35);
  // fence lines (axis aligned length-1 segments like the village fences), some with gaps
  for (let i = 0; i < 10; i++) {
    const hx = -5 + Math.floor(R() * 9), hz = -5 + Math.floor(R() * 9);
    if (R() < 0.5) addFence(a, hx, hz, hx + 1, hz); else addFence(a, hx, hz, hx, hz + 1);
  }
  const bodies: Body[] = [];
  const targets = { tx: [] as number[], tz: [] as number[] };
  const n = 8;
  for (let i = 0; i < n; i++) {
    const rad = 0.09 + R() * 0.1;
    const [x, z] = freeSpot(a, R, -5, 5, -5, 5, rad + 0.02);
    bodies.push({ x, z, r: rad });
    const [tx, tz] = freeSpot(a, R, -5, 5, -5, 5, rad + 0.02);
    targets.tx.push(tx); targets.tz.push(tz);
  }
  const movers = bodies.map((b) => ({ x: b.x, z: b.z, yaw: 0, side: 1 }));
  const out: Vec2 = { x: 0, z: 0 };
  const dt = 1 / 60;
  let moves = 0, retargets = 0;
  const frames = 1800;
  for (let f = 0; f < frames; f++) {
    for (let i = 0; i < n; i++) {
      const b = bodies[i]!, m = movers[i]!;
      const dx = targets.tx[i]! - b.x, dz = targets.tz[i]! - b.z;
      if (dx * dx + dz * dz < 0.04) {
        const [tx, tz] = freeSpot(a, R, -5, 5, -5, 5, b.r + 0.02);
        targets.tx[i] = tx; targets.tz[i] = tz; retargets++;
        continue;
      }
      const ox = b.x, oz = b.z;
      if (steerMove(m, targets.tx[i]!, targets.tz[i]!, { nav: a.nav, r: b.r, speed: 0.55, dt, others: bodies, skip: b, margin: 0.03 })) moves++;
      checkMove(a, ox, oz, b.x, b.z, b.r, `random[${i}] steer`);
      ok(checkPos(a, b.x, b.z, b.r, `random[${i}]`), "random walk obstacle");
      for (let pass = 0; pass < 2; pass++) {
        const sx = b.x, sz = b.z;
        separate(b.x, b.z, b.r, bodies, null, { nav: a.nav, skip: b, margin: 0.03 }, out);
        b.x = out.x; b.z = out.z;
        checkMove(a, sx, sz, b.x, b.z, b.r, `random[${i}] separate`);
        ok(checkPos(a, b.x, b.z, b.r, `random[${i}]`), "random separation obstacle");
      }
    }
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const bi = bodies[i]!, bj = bodies[j]!;
      const d = Math.hypot(bi.x - bj.x, bi.z - bj.z);
      ok(d >= bi.r + bj.r - 1e-6, `random pair overlap ${i},${j} d=${d.toFixed(3)} need=${(bi.r + bj.r).toFixed(3)}`);
    }
  }
  console.log(`    animals=${n} frames=${frames} moves=${moves} retargets=${retargets}`);
}

// ================================================================ test 2: head-on animals in a corridor
function testHeadOn() {
  console.log("[2] head-on animals separate without overlap / obstacle pushes");
  const a: Arena = { nav: new Nav(), rects: [], circles: [], fences: [] };
  addRect(a, -6, 0.95, 6, 1.2); // walls of a corridor
  addRect(a, -6, -1.2, 6, -0.95);
  const b1: Body = { x: -1.4, z: 0, r: 0.15 };
  const b2: Body = { x: 1.4, z: 0, r: 0.15 };
  const bodies = [b1, b2];
  const m1 = { x: b1.x, z: b1.z, yaw: 0, side: 1 };
  const m2 = { x: b2.x, z: b2.z, yaw: 0, side: 1 };
  const out: Vec2 = { x: 0, z: 0 };
  const dt = 1 / 60;
  const t1 = { x: 1.6, z: 0 }, t2 = { x: -1.6, z: 0 };
  let minGap = Infinity, reached = false;
  for (let f = 0; f < 2400; f++) {
    const moving = [m1, m2], goals = [t1, t2], sides = [1, -1];
    for (let i = 0; i < 2; i++) {
      const b = bodies[i]!, m = moving[i]!, g = goals[i]!;
      const ox = b.x, oz = b.z;
      steerMove(m, g.x, g.z, { nav: a.nav, r: b.r, speed: 0.7, dt, others: bodies, skip: b, margin: 0.03 });
      b.x = m.x; b.z = m.z;
      checkMove(a, ox, oz, b.x, b.z, b.r, `headon[${i}] steer`);
      for (let pass = 0; pass < 2; pass++) {
        const sx = b.x, sz = b.z;
        separate(b.x, b.z, b.r, bodies, null, { nav: a.nav, skip: b, margin: 0.03 }, out);
        b.x = out.x; b.z = out.z;
        checkMove(a, sx, sz, b.x, b.z, b.r, `headon[${i}] separate`);
      }
    }
    for (let i = 0; i < 2; i++) {
      ok(checkPos(a, bodies[i]!.x, bodies[i]!.z, bodies[i]!.r, `headon[${i}]`), "headon obstacle");
    }
    const d = Math.hypot(b1.x - b2.x, b1.z - b2.z);
    minGap = Math.min(minGap, d);
    ok(d >= b1.r + b2.r - 1e-6, `headon overlap d=${d.toFixed(3)} need=${(b1.r + b2.r).toFixed(3)} frame=${f}`);
    if (Math.hypot(b1.x - t1.x, b1.z - t1.z) < 0.25 && Math.hypot(b2.x - t2.x, b2.z - t2.z) < 0.25) { reached = true; break; }
  }
  ok(reached, "head-on animals did not reach opposite targets");
  ok(minGap >= b1.r + b2.r - 1e-6, `minimum separation ${minGap.toFixed(3)}`);
  console.log(`    reached=${reached} minGap=${minGap.toFixed(3)} (need >= ${(b1.r + b2.r).toFixed(3)})`);
}

// ================================================================ test 3: agent walking through a group
function testAgentThroughGroup() {
  console.log("[3] agent walking through a group of animals (animals sidestep)");
  const a: Arena = { nav: new Nav(), rects: [], circles: [], fences: [] };
  addRect(a, -6, -1.55, 6, -1.3); // wall beside the group: pushes must not enter it
  const R = rng(4242);
  const bodies: Body[] = [];
  const movers: { x: number; z: number; yaw: number; side: number }[] = [];
  for (let i = 0; i < 9; i++) {
    let x = 0, z = 0, okp = false;
    for (let t = 0; t < 200 && !okp; t++) {
      x = -1.1 + R() * 2.2; z = -1.05 + R() * 0.85;
      okp = !a.nav.blocked(x, z, 0.13);
    }
    const b: Body = { x, z, r: 0.12 + R() * 0.02 };
    bodies.push(b); movers.push({ x: b.x, z: b.z, yaw: R() * 6.28, side: 1 });
  }
  const agent: PersonCircle = { x: -3.2, z: 0, r: 0.25, id: "agent" };
  const people = [agent];
  const out: Vec2 = { x: 0, z: 0 };
  const dt = 1 / 60;
  const speed = 0.9;
  let maxDisp = 0;
  const start = bodies.map((b) => ({ x: b.x, z: b.z }));
  for (let f = 0; f < 520; f++) {
    // move agent straight east through the group
    agent.x += speed * dt;
    for (let i = 0; i < bodies.length; i++) {
      const b = bodies[i]!, m = movers[i]!;
      const ox = b.x, oz = b.z;
      // idle animals turn to face the agent and sidestep via separation
      m.x = b.x; m.z = b.z;
      for (let pass = 0; pass < 2; pass++) {
        const sx = b.x, sz = b.z;
        separate(b.x, b.z, b.r, bodies, people, { nav: a.nav, skip: b, margin: 0.03 }, out);
        b.x = out.x; b.z = out.z;
        checkMove(a, sx, sz, b.x, b.z, b.r, `agentgroup[${i}] separate`);
      }
      checkMove(a, ox, oz, b.x, b.z, b.r, `agentgroup[${i}]`);
      ok(checkPos(a, b.x, b.z, b.r, `agentgroup[${i}]`), "group pushed into obstacle");
      const d = Math.hypot(b.x - agent.x, b.z - agent.z);
      ok(d >= b.r + agent.r - 1e-6, `agent-animal overlap i=${i} f=${f} d=${d.toFixed(3)} need=${(b.r + agent.r).toFixed(3)}`);
      maxDisp = Math.max(maxDisp, Math.hypot(b.x - start[i]!.x, b.z - start[i]!.z));
    }
    for (let i = 0; i < bodies.length; i++) for (let j = i + 1; j < bodies.length; j++) {
      const bi = bodies[i]!, bj = bodies[j]!;
      const d = Math.hypot(bi.x - bj.x, bi.z - bj.z);
      ok(d >= bi.r + bj.r - 1e-6, `group pair overlap ${i},${j} f=${f} d=${d.toFixed(3)} need=${(bi.r + bj.r).toFixed(3)}`);
    }
  }
  ok(agent.x > 3.5, "agent did not cross the group");
  ok(maxDisp > 0.1, "animals did not sidestep");
  console.log(`    animals=${bodies.length} maxDisplacement=${maxDisp.toFixed(2)} agentEndX=${agent.x.toFixed(2)}`);
}

// ================================================================ test 4: goal behind a fence with a gap
function testFenceGap() {
  console.log("[4] animal with goal behind a fence (gap at x=2..3) never crosses");
  const a: Arena = { nav: new Nav(), rects: [], circles: [], fences: [] };
  for (const x of [-1, 0, 1, 3, 4]) addFence(a, x, 0, x + 1, 0);
  const b: Body = { x: 0.5, z: -1.0, r: 0.12 };
  const m = { x: b.x, z: b.z, yaw: 0, side: 1 };
  const tx = 0.5, tz = 1.4;
  const dt = 1 / 60;
  let crossed = false, moved = 0;
  for (let f = 0; f < 1800; f++) {
    const ox = b.x, oz = b.z;
    steerMove(m, tx, tz, { nav: a.nav, r: b.r, speed: 0.9, dt });
    b.x = m.x; b.z = m.z;
    checkMove(a, ox, oz, b.x, b.z, b.r, "fencegap");
    for (const f2 of a.fences) if (segsIntersect(ox, oz, b.x, b.z, f2.x0, f2.z0, f2.x1, f2.z1)) crossed = true;
    ok(checkPos(a, b.x, b.z, b.r, "fencegap"), "fencegap obstacle");
    moved = Math.max(moved, Math.hypot(b.x - 0.5, b.z + 1.0));
    if (Math.hypot(b.x - tx, b.z - tz) < 0.15) break;
  }
  const endDist = Math.hypot(b.x - tx, b.z - tz);
  ok(!crossed, "animal crossed the fence line");
  ok(endDist < 0.15 || b.z < 0.1, "animal neither routed around nor stopped on its side");
  console.log(`    end=(${b.x.toFixed(2)},${b.z.toFixed(2)}) targetDist=${endDist.toFixed(2)} moved=${moved.toFixed(2)} crossed=${crossed}`);
}

// ================================================================ test 5: pushOut resolves spawn overlaps
function testPushOut() {
  console.log("[5] pushOut resolves spawn overlaps");
  const a: Arena = { nav: new Nav(), rects: [], circles: [], fences: [] };
  addRect(a, 0, 0, 2, 1.5);
  addCircle(a, 4, 4, 0.4);
  addFence(a, -3, -2, -2, -2);
  const out: Vec2 = { x: 0, z: 0 };
  const tests: [number, number, number][] = [
    [1, 0.75, 0.2], [0.1, 0.1, 0.15], [4, 4, 0.2], [-2.5, -2, 0.15], [-2.5, -1.95, 0.12],
  ];
  for (const [x, z, r] of tests) {
    a.nav.pushOut(x, z, r, out);
    ok(!a.nav.blocked(out.x, out.z, r), `pushOut failed for (${x},${z},r=${r}) -> (${out.x.toFixed(2)},${out.z.toFixed(2)})`);
    ok(checkPos(a, out.x, out.z, r, "pushOut"), "pushOut landed in obstacle");
  }
  console.log(`    resolved ${tests.length} spawn overlaps, nav obstacles=${a.nav.size}`);
}

// ---- [6] caught on the wrong side of a fence: every animal finds the gate, and nobody walks through a rail
function testWayRound() {
  console.log("[6] animals on the wrong side of a fence find their way round");
  const R = rng(77); let reached = 0, straight = 0, n = 0, slow = 0;
  for (let k = 0; k < 120; k++) {
    const a: Arena = { nav: new Nav(), rects: [], circles: [], fences: [] };
    const w = 3 + Math.floor(R() * 4), h = 3 + Math.floor(R() * 3), gate = Math.floor(R() * (2 * w + 2 * h)); let i = 0;
    const rail = (x0: number, z0: number, x1: number, z1: number) => { if (i++ !== gate) addFence(a, x0, z0, x1, z1); };
    for (let q = 0; q < w; q++) { rail(q, 0, q + 1, 0); rail(q, h, q + 1, h); }
    for (let q = 0; q < h; q++) { rail(0, q, 0, q + 1); rail(w, q, w, q + 1); }
    addRect(a, w + 1.2, 0, w + 3.2, 2); // a house beside the pasture
    const r = [0.07, 0.13, 0.24][k % 3]!, inside = k % 2 === 0;
    const pin = [w / 2, h / 2] as const, pout = [-1.5 - R() * 2, R() * h] as const;
    const from = inside ? pin : pout, to = inside ? pout : pin;
    const run = (move: (m: Walker) => void) => { const m: Walker = { x: from[0], z: from[1], yaw: 0 }; let f = 0; for (; f < 60 * 60 && Math.hypot(m.x - to[0], m.z - to[1]) > 0.1; f++) { const px = m.x, pz = m.z; move(m); checkMove(a, px, pz, m.x, m.z, r, "way"); } return f; };
    n++;
    const p = { nav: a.nav, r, speed: 0.9, dt: 1 / 60 };
    const f = run((m) => walkTo(m, to[0], to[1], p)); if (f < 3600) reached++; else slow++;
    if (run((m) => steerMove(m, to[0], to[1], p)) < 3600) straight++;
  }
  ok(reached === n, `only ${reached} of ${n} animals found the gate`);
  ok(straight < n * 0.7, `the test is too easy: ${straight} of ${n} manage it without looking for a way`);
  // no gate at all: no way, and a reachable spot near the goal only when asked for
  const a: Arena = { nav: new Nav(), rects: [], circles: [], fences: [] };
  addFence(a, 0, 0, 4, 0); addFence(a, 4, 0, 4, 4); addFence(a, 4, 4, 0, 4); addFence(a, 0, 4, 0, 0);
  ok(findWay(a.nav, 2, 2, 8, 2, 0.1) === null, "found a way out of a closed pen");
  const w = findWay(a.nav, 2, 2, 5, 2, 0.1, undefined, 2);
  ok(!!w && w[w.length - 1]!.x < 4, "near: did not stop at the rail");
  const t0 = performance.now(); for (let i = 0; i < 20; i++) findWay(a.nav, 8, 2, 2, 2, 0.1); const ms = (performance.now() - t0) / 20;
  console.log(`    ${reached}/${n} arrive (${straight} without a search); hopeless search ${ms.toFixed(1)} ms`);
}

testRandomWalk();
testHeadOn();
testAgentThroughGroup();
testFenceGap();
testPushOut();
testWayRound();

console.log(`\n${violations ? `FAILED: ${violations} violation(s)` : "OK: all nav checks passed"} (${checks} assertions)`);
if (violations) process.exitCode = 1;
