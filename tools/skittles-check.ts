// Checks the skittle alley: players take turns at the line, the ball rolls only when somebody throws, pins fall and are set up
// again, and nothing moves when nobody plays. Usage: bun run tools/skittles-check.ts
import "../server/config.ts";
import * as THREE from "three";
import { Sim } from "../server/sim.ts";
import { FreizeitFx } from "../client/three/freizeit3d.ts";

const log = console.log; console.log = () => {};
let fails = 0, c = Date.now();
const ok = (x: boolean, what: string) => { log(`  ${x ? "ok" : "FAIL"}: ${what}`); if (!x) fails++; };
// ---- server: turns
const s = new Sim(3); s.initFresh();
while (s.hour() < 15) s.advance(5, c += 1000);
const who = s.living().filter((a) => s.age(a) > 18 && s.age(a) < 60).slice(0, 5), start = (min: number) => { for (const a of who) if (a.task?.kind !== "fz_kegeln") { a.convId = undefined; s.freizeit.start(a, "kegeln"); a.task!.duration = min; a.task!.onDone = undefined; } };
start(150);
const x = s.freizeit.sessions.get("kegeln")!, lx = Math.floor(x.x), ly = Math.floor(x.y), threw = new Set<string>();
let two = 0, before = 0, lane = 0, frames = 0, sample: any;
for (let i = 0; i < 560; i++) {
  s.advance(0.25, c += 200); s.outbox.length = 0; if (i % 60 === 59) start(150); // whoever wandered off comes back
  const L = who.filter((a) => a.task?.kind === "fz_kegeln" && a.phase === "do"); if (L.length < 3) continue; frames++;
  const at = L.filter((a) => !a.moving && Math.hypot(a.x - lx + 0.5, a.y - ly - 0.5) < 0.25);
  if (at.length > 1 && before > 1) two++; before = at.length; /* a chat that ends while somebody walks past stops them for one moment */ if (at.length === 1 && at[0]!.facing === "e") { threw.add(at[0]!.info.id); sample ??= { st: s.state(at[0]!), id: at[0]!.info.id }; }
  if (L.some((a) => !a.moving && a.convId === undefined && Math.floor(a.y) === ly && Math.floor(a.x) >= lx)) lane++;
}
ok(frames > 100 && threw.size >= 3 && two === 0, `players take turns at the line (${threw.size} of ${who.length} threw, never two at once)`);
ok(lane < frames * 0.05, "nobody waits on the lane");
// ---- client: the alley on its own clock
const scene = new THREE.Scene(), fx = new FreizeitFx(scene, () => 0) as any;
const gather = { boredom: 0, gatherings: [{ kind: "kegeln", label: "", x: x.x, y: x.y, n: 3 }] };
const down = () => fx.pins.filter((p: any) => Math.abs(p.o.rotation.z) > 1.4).length;
const run = (v: any, agents: Map<string, any>, secs: number, t0: number) => { let rolled = 0, most = 0, hits = 0, seq = 0, upAgain = 0, was = 0; for (let t = t0; t < t0 + secs; t += 1 / 60) { fx.update(v, t, agents); if (fx.ball?.visible) rolled++; const d = down(); if (d > was) hits++; if (was && !d) { upAgain++; seq += most; most = 0; } most = Math.max(most, d); was = d; } return { rolled, hits, upAgain, avg: upAgain ? seq / upAgain : 0, parts: fx.pins.length }; };
const thrower = new Map([["a", { st: { ...sample.st, moving: false } }]]), waiting = new Map([["a", { st: { ...sample.st, y: sample.st.y + 1 } }]]);
let r = run(gather, new Map(), 60, 0); ok(r.rolled === 0 && r.hits === 0 && r.parts === 9, "an alley without players: ball and pins do not move");
r = run(gather, waiting, 60, 60); ok(r.rolled === 0, "somebody who only stands beside it does not make it roll");
r = run(gather, thrower, 120, 120); ok(r.rolled > 0 && r.upAgain >= 18 && r.avg >= 2 && r.avg <= 9, `a player throws: the pins fall (${r.avg.toFixed(1)} on average) and are set up again (${r.upAgain} throws in 2 minutes)`);
r = run({ boredom: 0, gatherings: [] }, thrower, 20, 240); ok(r.rolled === 0 && down() === 0 && !fx.groups.get("kegeln").visible, "when the game is over the alley is gone");
log(fails ? `\n${fails} FAILED` : "\nALL OK"); process.exit(fails ? 1 : 0);
