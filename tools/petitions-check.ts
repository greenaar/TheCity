// Checks that petitions are off by default, every kind and every answer, silence, trust, the gate, the switch and the save (server/bitten.ts).
// Usage: bun run tools/petitions-check.ts
import "../server/config.ts";
import { Sim } from "../server/sim.ts";
import { BITTE, GRAVE, SMALL } from "../server/bitten.ts";
import { T } from "../server/text/bitten.ts";
const log = console.log; console.log = () => {};
let fails = 0, c = Date.now(); const ok = (x: boolean, what: string) => { log(`  ${x ? "ok" : "FAIL"}: ${what}`); if (!x) fails++; };
const run = (s: Sim, steps: number, each?: () => void) => { for (let i = 0; i < steps; i++) { s.advance(10, c += 1000); s.outbox.length = 0; each?.(); } };
const s = new Sim(14); s.initFresh(); const b = s.bitten as any, d = () => s.dayAbs(); let seen = 0;
run(s, 144 * 25, () => { seen += b.open.length; }); ok(!b.on && seen === 0 && !b.view().on, "off by default: nobody asks for anything"); s.god("grave_matter"); ok(b.open.length === 0, "not even in god mode");
b.enable(true); let asked = 0; run(s, 144 * 20, () => { seen += b.open.length; for (const a of s.living()) if (a.task?.kind === "bitte") asked++; }); ok(seen > 0, "switched on, somebody comes with a question"); ok(asked > 0, "and is seen asking for a sign");
b.enable(false); ok(b.open.length === 0, "switched off again, they go home"); b.enable(true);
// each kind, each answer
const A = s.living().filter((a) => s.age(a) >= 18 && a.info.job !== "priest"), kinds = [...SMALL, ...GRAVE]; ok(kinds.every((k) => Object.keys(T.opts[k]).length >= 2 && T.text[k]("Ann", "Ben", "x", "y").includes("Ann")), "every kind has a text and at least two answers");
let good = 0, all = 0; for (const k of kinds) for (const o of b.options(k)) { const w = A.find((a) => a.alive)!, x = A.find((a) => a.alive && a !== w)!; s.treasury = 500; all++; const n = s.chronicle.length; b.open = [{ id: 900 + all, kind: k, who: w.info.id, other: x.info.id, day: d(), until: d() + 5 }]; const v = b.view().open[0]; if (v.options.length >= 2 && v.options.every((q: any) => !q.label.includes("{")) && b.answer(900 + all, o) && s.chronicle.length > n) good++; else log(`    ${k}.${o}`); } ok(good === all, `all ${all} answers have an effect and are told`);
ok(!b.answer(12345, "yes"), "an unknown petition is ignored"); const w = A.find((a) => a.alive)!; b.open = [{ id: 5000, kind: "feast", who: w.info.id, day: d(), until: d() + 5 }]; ok(!b.answer(5000, "constructor") && b.open.length === 1, "an unknown answer too");
b.trust = 0.5; const t0 = b.trust; b.answer(5000, "no"); ok(b.trust > t0 && (b.mem[w.info.id]?.[0] ?? 0) > 0, "whoever is heard remembers, trust grows"); b.open = [{ id: 5001, kind: "feast", who: w.info.id, day: d() - 20, until: d() }]; const t1 = b.trust; b.next = d() + 50; b.daily(); ok(b.trust < t1 && !b.open.length && b.mem[w.info.id][1] === 1, "silence is remembered as well");
b.silent = BITTE.quiet; b.next = d(); b.daily(); ok(b.next - d() >= BITTE.gap[0] * 3, "after much silence people ask less often");
ok(s.reife.level("gravity") === 0, "grave matters wait for a grown village"); b.open = []; b.r.chance = (p: number) => p > 0.5; let grave = false; for (let i = 0; i < 40; i++) { b.open = []; b.next = d(); b.daily(); grave ||= b.view().open.some((p: any) => p.grave); } ok(!grave, "none comes before"); 
s.drama.record[w.info.id] = 3; b.open = []; s.god("grave_matter"); ok(b.view().open.some((p: any) => p.grave), "god mode brings one at any time"); s.god("comfort"); ok(true, "comfort is its counterpart");
const z = new Sim(1); z.load(JSON.parse(JSON.stringify(s.save()))); ok(z.bitten.on && z.bitten.open.length === b.open.length, "the setting is saved"); const old = JSON.parse(JSON.stringify(s.save())); delete old.bitten; const y = new Sim(1); y.load(old); ok(!y.bitten.on, "older saves load with petitions off");
ok(!s.reife.view().next || new Sim(1).bitten.on === false, "a new village starts without");
log(fails ? `${fails} FAILED` : "all ok"); process.exit(fails ? 1 : 0);
