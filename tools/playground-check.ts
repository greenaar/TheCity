// Checks the playground and trodden paths: one place for the children, turns at the rope and the swings, nothing moves by itself,
// paths appear where people walk and grow over again. Usage: bun run tools/playground-check.ts
import "../server/config.ts";
import * as THREE from "three";
import { Sim } from "../server/sim.ts";
import { PLAY } from "../server/freizeit.ts";
import { FreizeitFx } from "../client/three/freizeit3d.ts";
import { isSkipping, isSwinging } from "../client/three/people.ts";
const log = console.log; console.log = () => {};
let fails = 0, c = Date.now(); const ok = (x: boolean, what: string) => { log(`  ${x ? "ok" : "FAIL"}: ${what}`); if (!x) fails++; };
// ---- the place
let found = 0; for (let q = 1; q <= 6; q++) { const v = new Sim(q); v.initFresh(); v.advance(5, c += 1000); const p = v.map.play; if (!p) continue; let good = true; for (let dy = -PLAY.h; dy <= PLAY.h; dy++) for (let dx = -PLAY.w; dx <= PLAY.w; dx++) { const i = (p.y + dy) * v.map.width + p.x + dx; if (v.blocked[i] || !["grass", "meadow"].includes(v.map.terrain[i]!) || v.land.canBuild(p.x + dx, p.y + dy)) good = false; } if (good && !v.map.props.some((t) => Math.abs(Math.floor(t.x) - p.x) <= PLAY.w && Math.abs(Math.floor(t.y) - p.y) <= PLAY.h)) found++; }
ok(found === 6, `every village has a free playground where nobody builds (${found} of 6)`);
// ---- turns
const s = new Sim(3); s.initFresh(); while (s.hour() < 14) s.advance(5, c += 1000);
for (const a of s.living().filter((x) => s.age(x) < 30 && !x.spouse).slice(0, 8)) if (s.age(a) < 5 || s.age(a) >= 13) a.birthAbs = s.T - 8 * 360 * 1440; // enough of them, whoever happens to live here
const P = s.map.play!, kids = s.living().filter((a) => s.age(a) >= 5 && s.age(a) < 13), F = s.freizeit as any; for (const a of kids) a.info.homeId = kids[0]!.info.homeId;
const play = (a: any, key: string) => { F.kidGames = [{ key, label: "", verb: "" }]; F.r.chance = () => true; a.convId = undefined; F.childPlay(a); };
const states: Record<string, any> = {}; let two = 0, seats = 0, skips = new Set<string>(), swings = new Set<string>();
s.freizeit.view = s.freizeit.view.bind(s.freizeit); const chance = s.rng.chance.bind(s.rng);
for (const [key, spots] of [["seilspringen", [PLAY.rope]], ["schaukeln", PLAY.swings]] as const) {
  s.freizeit.sessions.clear(); for (const a of kids.slice(0, 5)) { a.task = undefined; play(a, key); } s.rng.chance = chance;
  for (let i = 0; i < 700; i++) {
    s.T += 0.25; for (const a of kids) if ((a as any).pathIdx < (a as any).path.length) (s as any).move(a, 0.25); else if (a.phase === "walk") { a.phase = "do"; } F.step();
    const st = kids.slice(0, 5).map((a) => s.state(a)), at = (o: { x: number; y: number }) => st.filter((q) => !q.moving && Math.hypot(q.x - P.x - o.x - 0.5, q.y - P.y - o.y - 0.5) < 0.2);
    for (const o of spots) { const use = key === "seilspringen" ? isSkipping : isSwinging, L = at(o).filter(use); if (L.length > 1) two++; if (L.length === 1) { const q = L[0]!; if (key === "seilspringen" ? isSkipping(q) : isSwinging(q)) { (key === "seilspringen" ? skips : swings).add(q.id); states[key] = { ...q }; } } }
    if (key === "schaukeln" && spots.every((o) => at(o).length === 1)) seats++;
    if (st.filter(isSkipping).length > 1) two++;
  }
}
ok(kids.length >= 5, "there are children to play"); ok(skips.size >= 3 && two === 0, `they take turns at the rope, never two in one place (${skips.size})`); ok(swings.size >= 3 && seats > 100, `and at the two swings (${swings.size})`);
{ // two children, two swings: nobody has to get up
  s.freizeit.sessions.clear(); const two2 = kids.slice(0, 2); for (const a of kids) a.task = undefined; for (const a of two2) play(a, "schaukeln"); s.rng.chance = chance; let both = 0, n = 0;
  for (let i = 0; i < 300; i++) { s.T += 0.25; for (const a of two2) if ((a as any).pathIdx < (a as any).path.length) (s as any).move(a, 0.25); else if (a.phase === "walk") a.phase = "do"; F.step(); if (i > 120) { n++; if (two2.every((a) => isSwinging(s.state(a)))) both++; } }
  ok(both === n, `two children keep their two swings (${both} of ${n})`);
}
// ---- client
const fx = new FreizeitFx(new THREE.Scene(), () => 0) as any, g = { boredom: 0, gatherings: [{ kind: "kinder", label: "", x: P.x + 0.5, y: P.y + 0.5, n: 3 }] }, none = { boredom: 0, gatherings: [] };
const moves = (v: any, agents: Map<string, any>, t0: number) => { let rope = 0, sw = 0, r0 = NaN, s0 = NaN; for (let t = t0; t < t0 + 6; t += 1 / 60) { fx.update(v, t, agents, P); const r = fx.rope?.rotation.x ?? 0, w = fx.swings[0].rotation.x + fx.swings[1].rotation.x; if (t > t0 + 3) { if (Math.abs(r - r0) > 1e-6) rope++; if (Math.abs(w - s0) > 1e-6) sw++; } r0 = r; s0 = w; } return { rope, sw }; };
const who = (k: string) => new Map([["a", { st: states[k] }]]);
let m = moves(g, new Map(), 0); ok(m.rope === 0 && m.sw === 0, "nobody there: rope and swings hang still"); ok(fx.rope.position.y < 0.02, "the rope lies on the ground");
m = moves(g, who("seilspringen"), 10); ok(m.rope > 100 && m.sw === 0, "a child skips: the rope turns, the swings do not"); m = moves(g, who("schaukeln"), 20); ok(m.sw > 100 && m.rope === 0, "a child swings: only a swing moves");
m = moves(g, new Map([["a", { st: { ...states.seilspringen, x: states.seilspringen.x + 1 } }]]), 30); ok(m.rope === 0, "a child beside the rope does not make it turn");
moves(none, new Map(), 40); ok(fx.groups.get("schaukel").visible && !fx.groups.get("kinder").visible, "the swing set stays when the children go home");
// ---- trodden paths
{ const v = new Sim(5); v.initFresh(); v.advance(5, c += 1000); const T = v.pfade as any, W = v.map.width, i = v.map.terrain.findIndex((t, k) => t === "grass" && !v.blocked[k] && !v.freizeit.onPlay(k % W, (k / W) | 0)), a: any = { x: i % W + 0.5, y: Math.floor(i / W) + 0.5, info: { id: "z" } };
  const days = (n: number, steps: number) => { for (let d = 0; d < n; d++) { for (let q = 0; q < steps; q++) { T.at.clear(); T.tread(a); } T.daily(); v.outbox.length = 0; } };
  const c0 = v.walkCost(i), sp0 = v.speedAt(a.x, a.y); days(60, 1); ok(T.level(i) === 0, "one person a day leaves no trace"); days(150, 4); const l1 = T.level(i); days(120, 20); ok(l1 >= 1 && l1 < 3 && T.level(i) === 3, `many people wear a path (stage ${l1}, then ${T.level(i)})`);
  ok(v.walkCost(i) < c0 && v.speedAt(a.x, a.y) > sp0, "a path is faster, and people prefer it"); ok(v.map.trodden!.includes(i * 4 + 3), "the client is told"); const n0 = v.map.trodden!.length;
  const again = new Sim(1); again.load(JSON.parse(JSON.stringify(v.save()))); ok(again.pfade.level(i) === 3 && Math.abs(again.pfade.wear.get(i)! - T.wear.get(i)) < 0.01, "saved and loaded");
  days(250, 0); ok(T.level(i) === 0 && n0 > 0, "nobody walks there any more: the grass comes back");
  days(120, 20); const t = v.map.terrain[i]; v.map.terrain[i] = "road"; T.daily(); ok(T.level(i) === 0, "a real road replaces the path"); v.map.terrain[i] = t!; }
log(fails ? `${fails} FAILED` : "all ok"); process.exit(fails ? 1 : 0);
