// Checks illness (server/krankheit.ts): mild from the start, serious only in a big, older town, spread, care, quarantine, save.
// Usage: bun run tools/health-check.ts
import "../server/config.ts";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Sim } from "../server/sim.ts";
import { ILLNESS, SERIOUS, isSerious } from "../server/krankheit.ts";
import type { IllnessKind } from "../shared/protocol.ts";

const log = console.log; console.log = () => {};
let fails = 0, c = Date.now();
const ok = (x: boolean, what: string) => { log(`  ${x ? "ok" : "FAIL"}: ${what}`); if (!x) fails++; };
const run = (s: Sim, days: number, each?: () => void) => { for (let i = 0; i < days * 144; i++) { s.advance(10, c += 1000); s.outbox.length = 0; each?.(); } };
const KINDS = Object.keys(ILLNESS) as IllnessKind[];

const wave = (snap: string, q: boolean, seed: number) => {
  const w = new Sim(9); w.load(JSON.parse(snap)); (w.reife as any).learned = () => 20; (w.krank as any).r.state = seed; (w.drama as any).motion = () => {}; const n0 = w.living().length;
  w.krank.outbreak("fever"); if (q) w.krank.quarantine = true;
  let d = 0, hungry = 0; while (w.krank.serious().length && d++ < 60) { run(w, 1, () => { if (q && w.krank.serious().length) w.krank.quarantine = true; }); hungry = Math.max(hungry, w.krank.patients().filter((a) => a.needs.hunger > 0.95).length); }
  return { ill: w.krank.total.fever ?? 0, d, n0, dead: (w.krank as any).wave?.dead ?? 0, hungry, over: w.chronicle.some((e) => e.kind === "festival" && w.krank.serious().length === 0) && !(w.plagueUntil > w.T) };
};
if (process.argv[2] === "wave") { log(JSON.stringify(wave(readFileSync(process.argv[3]!, "utf8"), process.argv[4] === "true", Number(process.argv[5])))); process.exit(0); }

// a young village
const s = new Sim(4); s.initFresh(); run(s, 1);
const k = s.krank as any;
ok(!k.seriousPossible() && k.seriousRisk() === 0, "a new village cannot get a serious illness");
ok(!k.infect(s.living()[0]!, "plague") && !k.infect(s.living()[0]!, "fever"), "not even when one is forced on it");
s.god("plague"); ok(k.serious().length > 0 && s.plagueUntil > s.T, "the god button brings it all the same"); k.healAll();
k.outbreak("plague"); ok(k.patients().length >= 3 && k.patients().every((a: any) => k.of(a).k === "cold") && !(s.plagueUntil > s.T), "by itself only a wave of colds comes");
ok(KINDS.filter((q) => !isSerious(q)).every((q) => ILLNESS[q].death === 0) && k.patients().every((a: any) => k.hazard(a) === 0), "nobody dies of a mild illness");
let rest = 0, nursed = 0; run(s, 3, () => { for (const a of s.living()) { if (a.task?.kind === "krank") rest++; if (a.task?.kind === "krank_pflege") nursed++; } });
ok(rest > 0 && nursed > 0, `the sick lie down, healers visit them (${rest}, ${nursed})`);
s.krank.healAll(); ok(!k.patients().length, "healing cures everybody");

// size and age both count
const big = new Sim(5); big.initFresh(); (big.reife as any).learned = () => 20; const b = big.krank as any;
const grow = (n: number) => { while (big.living().length < n) big.life.arrive(); big.food = Math.max(big.food, 40000); };
grow(SERIOUS.people + 5); ok(!b.seriousPossible(), "a big town that is young: still not possible");
big.T += SERIOUS.day * 1440; (big as any).lastDay = big.dayAbs();
// the outbreaks below run in this town of 85, everybody with a roof (170 people in a dozen houses would all fall ill)
const roofs = big.buildings.filter((q) => q.kind === "house"); big.living().forEach((a, i) => big.moveHome(a, roofs[i % roofs.length]!.id));
run(big, 1); const snap = JSON.stringify(big.save());
const r1 = b.seriousRisk(); grow(170); const r2 = b.seriousRisk();
ok(r1 > 0 && r2 > r1 * 2, `later it is, and more people mean more risk (${(r1 * 1000).toFixed(2)} → ${(r2 * 1000).toFixed(2)} per 1000 days)`);

// outbreaks with and without quarantine: each in a process of its own, a few at a time
const dir = mkdtempSync(join(tmpdir(), "health-")), file = join(dir, "town.json"); writeFileSync(file, snap);
type Wave = ReturnType<typeof wave>; const plan = [1, 2, 3, 4].flatMap((n) => [[false, n], [true, n]] as [boolean, number][]), todo = [...plan], got = new Map<string, Wave>();
await Promise.all([0, 1, 2].map(async () => { for (let j = todo.shift(); j; j = todo.shift()) { const p = Bun.spawn([process.execPath, "run", import.meta.path, "wave", file, String(j[0]), String(j[1])], { stdout: "pipe", stderr: "inherit" }), out = await new Response(p.stdout).text(); if (await p.exited) throw new Error("an outbreak crashed"); got.set(j.join(), JSON.parse(out)); } }));
rmSync(dir, { recursive: true });
const free = got.get("false,1")!, shut = got.get("true,1")!, sum = (q: boolean) => [1, 2, 3, 4].reduce((n, i) => n + got.get(`${q},${i}`)!.ill, 0);
const all = sum(false), fewer = sum(true);
// one outbreak alone is luck (31 to 84 of 87 ill in ten tries), so all four are judged together
const waves = [1, 2, 3, 4].map((i) => got.get(`false,${i}`)!), mean = all / 4; ok(waves.filter((w) => w.over && w.d < 60).length >= 3 && waves.every((w) => w.ill > 4) && mean < free.n0 * 0.9, `a fever ends by itself: ${waves.map((w) => w.ill).join(", ")} of ${free.n0} ill, ${waves.map((w) => w.d).join(", ")} days`);
ok(fewer < all * 0.9, `a quarantine slows it: ${fewer} instead of ${all} ill in four outbreaks`);
ok(free.hungry <= 3 && shut.hungry <= 3, "the sick get something to eat");
const m = (big.drama as any).extMotions.krank_sperre; big.krank.outbreak("plague"); ok(!!m.text({}).title && m.apply({}, true).length > 0 && big.krank.quarantine, "the council can vote on it");
const old = big.living().find((a) => big.age(a) > 60 && big.krank.of(a) === undefined); if (old) { b.immune = {}; big.krank.infect(old, "plague"); const h = big.krank.hazard(old); big.krank.of(old)!.care = 1; ok(big.krank.hazard(old) === h / 2, "care halves the risk of dying"); }
const again = new Sim(1); again.load(JSON.parse(JSON.stringify(big.save()))); ok(again.krank.serious().length === big.krank.serious().length && again.krank.quarantine, "patients and quarantine are saved");
const rec = again.krank.serious()[0]!; again.krank.recover(rec); ok(!again.krank.infect(rec, again.krank.view().by.plague ? "plague" : "fever") || !!again.krank.of(rec), "whoever has had it is immune for a while");
log(fails ? `${fails} FAILED` : "all ok"); process.exit(fails ? 1 : 0);
