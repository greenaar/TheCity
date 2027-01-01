// Checks the gate every hardship passes (server/reife.ts): age, people, density and knowledge all have to be there; Fate obeys, god mode does not, more of each means more force.
// Usage: bun run tools/maturity-check.ts
import "../server/config.ts";
import { Sim } from "../server/sim.ts";
import { EVENT_GATE } from "../server/drama.ts";
import { GATES, type Gate } from "../server/reife.ts";

const log = console.log; console.log = () => {};
let fails = 0; const ok = (x: boolean, what: string) => { log(`  ${x ? "ok" : "FAIL"}: ${what}`); if (!x) fails++; };
const s = new Sim(5); s.initFresh(); const r = s.reife as any, K = Object.keys(GATES) as Gate[];
ok(K.every((k) => r.level(k) === 0), `a new village is spared everything (${r.people()} people, density ${r.density().toFixed(2)})`);
const set = (day: number, people: number, density: number, learned = 50) => { r.learned = () => learned; s.T = day * 1440; r.people = () => people; r.density = () => density; };
set(5000, 500, 1); ok(K.every((k) => r.level(k) === 0), "old and big, but spread out thinly: spared");
set(5000, 35, 20); ok(K.every((k) => r.level(k) === 0), "old and dense, but small: spared");
set(30, 500, 20); ok(K.every((k) => r.level(k) === 0), "big and dense, but young: spared");
set(5000, 500, 20, 0); ok(K.every((k) => r.level(k) === 0), "old, big and dense, but without any knowledge: spared");
set(5000, 500, 20); ok(K.every((k) => r.level(k) === 1), "old, big and dense: full force");
set(359, 500, 20); ok(!r.open("frost") && !r.open("drought"), "the first year has neither hard frost nor drought");
set(700, 110, 4.6, 10); const LATE = ["unrest", "war", "ruin", "stuck_train", "print", "daughter", "scaffold", "heresy", "invent", "schism", "dam", "museum", "coffee", "academy", "steam", "rail", "gas", "theatre", "fund", "wire", "photo", "hotel", "circus", "zoo", "power", "phone", "film", "tram", "radio", "wheel", "gondola", "vine", "falsehood", "aground", "wrongman", "avalanche", "tubejam", "vat", "pipe", "likeness", "hedge", "lamp", "lift", "lens", "tunnel", "boat", "car", "plane", "boundary", "echo", "wrongdig", "rags", "crackedbell"], E = K.filter((k) => !LATE.includes(k)), mid = E.map((k) => r.level(k) as number); ok(K.filter((k) => LATE.includes(k)).every((k) => r.level(k) === 0), "unrest, war, ruin, banned books and hunger in the daughter village are still far away"); set(900, 150, 5.2, 13); ok(E.every((k, i) => r.level(k) > mid[i]! && mid[i]! > 0), `it grows step by step (${mid.map((x) => x.toFixed(2)).join(", ")})`);
set(1000, 190, 5.2, 15); const u = r.level("unrest"); ok(u > 0 && u < 1 && r.level("war") === 0, "a big town knows unrest, but no war yet"); set(1600, 200, 5.4, 17); const w = r.level("war"); ok(w > 0 && w < 1 && r.level("unrest") > u, "war is the last gate to open");
// Fate picks only what the village can bear; the gods do as they like
const f = new Sim(6); f.initFresh(); const D = f.drama as any, picks = (): Set<string> => { const o = new Set<string>(); for (let i = 0; i < 3000; i++) { D.tension = 0.9; D.lastCrisisDay = -500; f.T = (i % 360) * 1440 + 600 + 360 * 1440; f.food = 90000; const e = D.pickEvent(f.dayAbs()); if (e) o.add(e); } return o; };
const natural = Object.keys(EVENT_GATE), young = picks(); ok(natural.every((e) => !young.has(e)) && young.size >= 3, `Fate leaves a small village alone: only ${[...young].join(", ")}`);
Object.assign(f.reife, { people: () => 500, density: () => 20, learned: () => 50 }); f.krank.seriousPossible = () => true; const grown = picks(); ok(natural.every((e) => grown.has(e)), "in a grown one everything can happen");
const g = new Sim(7); g.initFresh(); g.god("flood"); g.god("wolves"); g.god("storm"); g.god("plague"); const st = (g.drama as any).stats; ok(st.floods >= 1 && g.stormUntil > g.T && g.krank.serious().length > 0 && st["ev:wolves"] >= 1, "god mode strikes on day 0 if it wants to");
// the tables in docs/gates.md show exactly these numbers (the test image has no docs)
const { existsSync, readFileSync } = await import("node:fs");
for (const [file, sep] of [["docs/gates.md", "."], ["docs/de/gates.md", ","]] as const) {
  const path = `${import.meta.dir}/../${file}`; if (!existsSync(path)) { log(`  skipped: no ${file} here`); continue; }
  const rows = readFileSync(path, "utf8").split("\n").filter((l) => l.startsWith("| **"));
  const bad = K.filter((k) => { const g = GATES[k], cell = (x: readonly [number, number]) => `${x[0]} – ${x[1]}`.replaceAll(".", sep), want = `| ${cell(g.day)} | ${cell(g.people)} | ${cell(g.density)} | ${cell(g.learned)} |`; return !rows.some((l) => (l.startsWith(`| **${k}**`) || l.includes(`(\`${k}\`)`)) && l.endsWith(want)); });
  ok(!bad.length, `${file} lists every gate with the numbers of the code ${bad.join(", ")}`);
}
log(fails ? `${fails} FAILED` : "all ok"); process.exit(fails ? 1 : 0);
