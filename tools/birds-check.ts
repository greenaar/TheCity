// Check of the flocks overhead (client/three/vogelzug.ts): they fly evenly, whatever the village clock and the camera do.
//   bun tools/birds-check.ts
import { Vogelzug, ZUG, migrating, place } from "../client/three/vogelzug.ts";
let bad = 0; const ok = (n: string, v: boolean, i = "") => { if (!v) bad++; console.log(`${v ? "ok  " : "FAIL"} ${n}${i ? " – " + i : ""}`); };
const z = new Vogelzug(() => 0.5), dt = 1 / 60; let t = 0, flights = 0, most = 0, least = 9, was: ReturnType<typeof place> | undefined, seen = 0;
for (let n = 0; n < 60 * 200; n++) { t += dt; const minute = 400 + Math.floor(n / 90) * 0.5 + (n % 90 === 0 ? 3 : 0); // a clock that jerks
  const f = z.update(dt, minute, false, { x: 40 + Math.sin(n) * 30, z: 40 + n * 0.01 }); // a camera that is never still
  if (!f) { was = undefined; continue; } const p = place(f, 7, t); if (was) { const d = Math.hypot(p[0] - was[0], p[2] - was[2]) / dt; most = Math.max(most, d); least = Math.min(least, d); seen++; } else flights++; was = p; }
ok("flocks come", flights >= 2 && seen > 1000, `${flights} flights`); ok("they fly evenly, without a jump", most < ZUG.speed * 1.1 && least > ZUG.speed * 0.9, `${least.toFixed(2)} to ${most.toFixed(2)} tiles per second`);
{ const f = { x: 0, z: 0, dir: 1 as const, s: 0 }, a = place(f, 0, 1), b = place({ ...f, s: 1 }, 0, 1), yaw = Math.atan2(b[0] - a[0], b[2] - a[2]); ok("beaks first", Math.abs(yaw - a[3]) < 1e-6); const c = place({ ...f, dir: -1 }, 0, 1), d = place({ ...f, dir: -1, s: 1 }, 0, 1); ok("and on the way back", Math.abs(Math.atan2(d[0] - c[0], d[2] - c[2]) - c[3]) < 1e-6); }
ok("they appear and vanish gently", place({ x: 0, z: 0, dir: 1, s: -ZUG.reach }, 3, 0)[4] === 0 && place({ x: 0, z: 0, dir: 1, s: 0 }, 3, 0)[4] === 1);
{ const y = new Vogelzug(); let n = 0; for (let i = 0; i < 3000; i++) if (y.update(0.1, 700, false, { x: 0, z: 0 }) || y.update(0.1, 400, true, { x: 0, z: 0 })) n++; ok("not at noon, not in winter", n === 0 && !migrating(700)); }
{ const y = new Vogelzug(); while (!y.flight) y.update(0.1, 479, false, { x: 0, z: 0 }); y.update(0.1, 600, false, { x: 9, z: 9 }); ok("a flight that has begun is finished", !!y.flight); }
console.log(bad ? `\n${bad} FAILED` : "\nall ok"); process.exit(bad ? 1 : 0);
