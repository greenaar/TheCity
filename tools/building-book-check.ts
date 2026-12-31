// Checks the building book: every counter exists, use is recorded, the book changes nothing in the village and survives saving.
// Usage: bun run tools/building-book-check.ts
import "../server/config.ts";
import { Sim } from "../server/sim.ts";
import { COUNT, MAKES } from "../server/hausbuch.ts";
import { goodName } from "../server/entwicklung.ts"; import { T } from "../server/text/hausbuch.ts"; import { LANG } from "../shared/i18n.ts";
import type { Building, BuildingKind } from "../shared/protocol.ts";
const log = console.log; console.log = () => {};
let fails = 0, c = Date.now(); const ok = (x: boolean, what: string) => { log(`  ${x ? "ok" : "FAIL"}: ${what}`); if (!x) fails++; };
const run = (s: Sim, days: number) => { for (let i = 0; i < days * 144; i++) { s.advance(10, c += 1000); s.outbox.length = 0; } };
const s = new Sim(9); s.initFresh(); const B = s.hausbuch;

const lost = Object.entries(COUNT).flatMap(([k, L]) => L!.filter(([m, f]) => (B as any).num(m, f) === undefined).map(([m, f]) => `${k}: ${m}.${f}`)); ok(!lost.length, `every counter is there ${lost.join(", ")}`);
run(s, 6);
const of = (k: BuildingKind) => s.buildings.find((b) => b.kind === k)!, st = (k: BuildingKind) => B.story(of(k).id)!;
for (const k of ["church", "well", "farm", "tavern", "school", "bakery", "mill"] as const) { const v = st(k); ok(!!v && v.facts.length >= 1 && v.use.total > 0, `${k}: ${v?.facts.length} facts, ${v?.use.total} visits, ${v?.use.hours} hours a day`); }
ok(st("church").use.days.length === 6 || st("church").use.days.length === 5, "one bar for each day"); ok(st("bakery").goods.some((g) => (g.made ?? 0) > 0), "the bakery has baked bread");
ok(st("graveyard").facts.length >= 2, "the graveyard counts its graves"); ok(B.story(s.buildings.find((b) => b.kind === "house")!.id) === undefined && B.story("nothing") === undefined, "houses are left to their own panel");
ok(!JSON.stringify(s.buildings.map((b) => B.story(b.id))).match(/undefined|NaN|\[object/), "no holes in the texts");
const names = Object.values(MAKES).flatMap((L) => L!.map(([g]) => g)), raw = names.filter((g) => LANG !== "de" && T.goods[g] === undefined && goodName(g) === g); ok(!raw.length, `goods have names ${raw.join(", ")}`);
const w = of("well"), p = B.pages[w.id]!; p.total = 99; p.marks = []; (B as any).at(w).ids.add("a0"); B.daily(); ok(p.marks.length === 1, "the hundredth visit is written down"); 
const sum = (z: Sim) => { const { hausbuch: _h, ...rest } = z.save(); return JSON.stringify(rest); }, before = sum(s); for (const b of s.buildings) B.story(b.id); ok(sum(s) === before, "looking changes nothing");
const kinds = new Set<string>([...Object.keys(COUNT), ...Object.keys(MAKES), "rathaus", "kornhaus", "altar", "kollegium", "kapelle", "schulhaus"]); let bad = ""; for (const k of kinds) { const b = { id: `x_${k}`, kind: k, name: `Test ${k}`, x: 1, y: 1, w: 2, h: 2, door: { x: 1, y: 3 } } as Building; s.buildings.push(b); s.bById.set(b.id, b); const v = B.story(b.id); if (!v?.facts.length || /undefined|NaN/.test(JSON.stringify(v))) bad += ` ${k}`; } ok(!bad, `all ${kinds.size} kinds have something to tell${bad}`);
B.daily(); ok(B.story("x_theater")!.facts[0]![1].length > 0, "a new building begins its page"); for (const k of kinds) { s.buildings.splice(s.buildings.findIndex((b) => b.id === `x_${k}`), 1); s.bById.delete(`x_${k}`); } B.daily(); ok(!Object.keys(B.pages).some((id) => id.startsWith("x_")), "what is torn down leaves the book");
const z = new Sim(1); z.load(JSON.parse(JSON.stringify(s.save()))); ok(JSON.stringify(z.hausbuch.save()) === JSON.stringify(B.save()), "saved and loaded"); const old = JSON.parse(JSON.stringify(s.save())); delete old.hausbuch; const y = new Sim(1); y.load(old); run(y, 1); ok(!!y.hausbuch.story(of("church").id), "a village saved before the book begins it now");
log(fails ? `${fails} FAILED` : "all ok"); process.exit(fails ? 1 : 0);
