// Checks what passes from parents to children (server/erben.ts): heirlooms, workshops, upbringing, family reputation, court, save.
// Usage: bun run tools/generations-check.ts
import "../server/config.ts";
import { Sim } from "../server/sim.ts";
const log = console.log; console.log = () => {};
let fails = 0, c = Date.now(); const ok = (x: boolean, what: string) => { log(`  ${x ? "ok" : "FAIL"}: ${what}`); if (!x) fails++; };
const run = (s: Sim, steps: number, each?: () => void) => { for (let i = 0; i < steps; i++) { s.advance(10, c += 1000); s.outbox.length = 0; each?.(); } };
const s = new Sim(12); s.initFresh(); run(s, 144); const e = s.erben as any;
const dad = s.living().find((a) => a.info.job !== "priest" && s.age(a) > 40 && s.living().filter((k) => k.info.parents.includes(a.info.id)).length >= 2) ?? s.living().find((a) => s.living().filter((k) => k.info.parents.includes(a.info.id)).length >= 1)!;
const kids = s.living().filter((k) => k.info.parents.includes(dad.info.id)); for (const k of kids) { k.birthAbs = s.T - 20 * 360 * 1440; s.setJob(k, "farmer"); }
s.setJob(dad, "weaver"); s.life.ensure(dad).skill = 0.9; const p = e.make(dad); ok(p.owner === dad.info.id && s.detail(dad.info.id)!.heirlooms!.length === 1, "a master makes a piece for the family");
let took = false; e.r.chance = (p: number) => p > 0; const lv = s.reife.level("estates"); s.die(dad, "x"); took = kids.some((k) => k.info.job === "weaver");
ok(kids.some((k) => k.info.id === p.owner) || s.agents.get(p.owner)?.info.id === dad.spouse, "it passes on at death"); ok(took, "a child takes over the workshop"); ok(lv === 0 && !s.chronicle.some((x) => x.text.includes("court") && x.agentIds.includes(p.owner)) || lv > 0, "in a young village nobody goes to court over it");
delete e.r.chance; const K2 = s.living().filter((a) => s.age(a) > 18 && a.info.job !== "priest").slice(0, 2), judge = s.living().find((a) => !K2.includes(a) && s.age(a) > 18)!; judge.birthAbs = s.T - 55 * 360 * 1440; if (!e.pieces.includes(p)) e.pieces.push(p); p.owner = K2[0]!.info.id; e.cases = [{ piece: p.id, a: K2[0]!.info.id, b: K2[1]!.info.id, day: s.dayAbs() - 5, dead: "x" }]; const c0 = s.nextChron; e.judge(e.cases[0]); ok(!e.cases.length && s.nextChron > c0 && K2.some((k) => k.info.id === p.owner), "the court settles a dispute");
const solo = s.living().find((a) => s.age(a) > 18 && !a.spouse && !a.info.parents.length && !s.living().some((k) => k.info.parents.includes(a.info.id))); if (solo) { const q = e.make(solo), lost = e.lost; s.die(solo, "x"); ok(!e.pieces.includes(q) && e.lost === lost + 1, "without heirs it goes into the grave"); }
// upbringing
const child = s.living().find((a) => s.age(a) >= 4 && s.age(a) < 12 && s.living().some((x) => x !== a && x.info.homeId === a.info.homeId && s.age(x) >= 18))!; const own = s.living().filter((x) => x.info.homeId === child.info.homeId && s.age(x) >= 18); for (const x of own) { x.info.temperament.curiosity = 0.95; s.setJob(x, "smith"); } child.info.temperament.curiosity = 0.2;
for (let i = 0; i < 100; i++) e.upbringing(s.living()); ok(child.info.temperament.curiosity > 0.4 && child.info.temperament.curiosity < 0.95, `a child becomes a little like those it lives with (${child.info.temperament.curiosity.toFixed(2)})`);
s.life.ensure(child).skill = 0; child.info.job = "smith"; e.onComeOfAge(child); ok(s.life.ensure(child).skill > 0.05, "and knows the trade of the house");
// reputation
const fam = e.family(own[0]!); for (const a of s.living()) if (e.family(a) === fam) s.drama.addRep(a, 1); for (let i = 0; i < 40; i++) e.families(s.living(), i * 10); ok(e.fame[fam] > 0.4, "a family earns a name"); child.info.name = "Test " + fam; const r0 = s.drama.repOf(child); s.drama.addRep(child, -r0); e.onComeOfAge(child); ok(s.drama.repOf(child) > 0.1, "which helps whoever comes of age");
const again = new Sim(1); again.load(JSON.parse(JSON.stringify(s.save()))); ok(JSON.stringify(again.erben.pieces) === JSON.stringify(e.pieces) && again.erben.fame[fam] === e.fame[fam], "saved");
log(fails ? `${fails} FAILED` : "all ok"); process.exit(fails ? 1 : 0);
