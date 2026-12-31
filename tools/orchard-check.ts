// Checks the seeds of the orchard (server/obst.ts): the project waits for seeds, they come from the wild, new places and traders, kinds are planted, more is planted later,
// ungrafted trees bear late and little, cherries early, a mixed orchard loses less to the blight, older worlds, save.   Usage: bun run tools/orchard-check.ts
import "../server/config.ts";
import { Sim } from "../server/sim.ts";
import { FRUITS, OBST } from "../server/obst.ts";
import { PROJECT } from "../server/wissensbaum.ts";
const log = console.log; console.log = () => {};
let fails = 0, c = Date.now(); const ok = (x: boolean, what: string) => { log(`  ${x ? "ok" : "FAIL"}: ${what}`); if (!x) fails++; };
const run = (s: Sim, steps: number, each?: () => void) => { for (let i = 0; i < steps; i++) { s.advance(10, c += 1000); s.outbox.length = 0; each?.(); } };
const s = new Sim(12); s.initFresh(); run(s, 144); const o = s.obst as any, e = s.entw as any; e.pop = () => 120; s.reife.people = () => 120; const open = () => e.projectOpen(PROJECT.get("obstgarten")) as boolean, waits = () => e.waitsFor("obstgarten") as string | undefined;
for (const [g, n] of [["bretter", 900], ["holz", 900], ["werkzeug", 20], ["naegel", 900]] as const) s.economy.add(g, n); s.treasury = 900;
ok(!!waits() && o.view() === undefined, "without seeds the project waits, and says for what");
// from the wild: real walks in autumn, none in winter
const at = (d: number, h = 9) => { s.T = d * 1440 + h * 60; (s as any).lastDay = s.dayAbs(); s.krank.healAll(); s.stormUntil = 0; }; const adults = s.living().filter((a) => s.age(a) > 15); let go = 0;
at(340); for (let i = 0; i < 3000 && !go; i++) if (o.forage(adults[i % adults.length]!)) go++; ok(!go, "nobody looks for seeds in winter");
at(220); while (s.isSunday()) at(s.dayAbs() + 1); for (let i = 0; i < 4000 && go < 25; i++) { const a = adults[i % adults.length]!; if (a.task?.kind !== "kerne" && o.forage(a)) go++; } const T0 = s.T; ok(go > 3, `in autumn people walk to the forest edge (${go})`); let seen = 0; run(s, 40, () => { seen = Math.max(seen, s.living().filter((a) => a.task?.kind === "kerne").length); }); ok(seen > 0 && s.T > T0 && o.seedCount() > 0, `and bring seeds home (${JSON.stringify(o.seeds)})`);
ok(Object.keys(o.seeds).every((k) => !["quince", "walnut"].includes(k)), "quince and walnut do not grow wild");
// explorers and traders
o.seeds = {}; for (let i = 0; i < 12; i++) o.onPlace("berries", adults[0]); ok(o.seedCount() > 1, "explorers find old fruit trees at new places"); o.seeds = {}; for (let i = 0; i < 40; i++) o.onPlace("stone", adults[0]); ok(o.seedCount() === 0, "but not in a quarry");
const t0 = s.treasury; ok(o.offer("Test") && s.treasury < t0 && s.treasury === t0 - o.seedCount() * OBST.coins, "traders sell seeds, the common purse pays"); s.treasury = 10; ok(!o.offer("Test"), "a poor village buys none"); s.treasury = 5000; for (let i = 0; i < 40; i++) o.offer("Test"); ok(o.seedCount() === OBST.trees && Object.keys(o.seeds).length >= 4, "they bring the kinds that are missing, and never more than there is room for");
// planted from seed
o.seeds = { apple: 3, cherry: 2 }; ok(!waits() && open(), "with enough seeds the council can decide, even without grafting"); e.projectVote("obstgarten", true); const p = e.projects.find((x: any) => x.id === "obstgarten"); e.finishProject(p); const b = o.orchard(); const day = (d: number) => { s.T = d * 1440 + 10; o.daily(); }; o.forage = () => false; o.offer = () => false; day(1810); ok(b?.obst === "aaakk" && o.seedCount() === 0 && !o.grafted, "every seed becomes a tree of its kind");
ok(o.view().need === undefined && o.view().kinds.length === 2 && !o.view().grafted, "the panel knows the kinds"); day(1800 + 360 * 2 + OBST.pick[0]); ok(o.hang === 0, "trees from seed bear nothing in the third autumn"); o.hang = 0; day(1800 + 360 * 7 + OBST.cherries[0]); const ch = o.hang; o.hang = 0; day(1800 + 360 * 7 + OBST.pick[0]); const ap = o.hang; ok(ch > 0 && ap > ch * 0.7, `cherries come in early summer, apples in autumn (${ch.toFixed(0)}, ${ap.toFixed(0)})`);
const wild = o.bearing(); s.discovered.push("pfropfen"); day(1800 + 360 * 7 + 230); ok(o.grafted && o.bearing() > wild * 1.4, "with grafting they bear much more"); o.seeds = { quince: 2, pear: 1 }; day(1800 + 360 * 7 + 300); ok(b.obst.length === 5, "nothing is planted in winter"); day(1800 + 360 * 8 + 40); ok(b.obst.length === 8 && b.obst.includes("q"), "new seeds are planted in spring");
// blight
s.economy.take("kalk", s.economy.stock().kalk ?? 0); o.health = 1; o.hang = 100; s.god("blight"); const mixed = o.health; const T = o.trees; o.trees = T.map((t: any) => ({ ...t, k: "apple" })); o.health = 1; o.hang = 100; s.god("blight"); ok(mixed > o.health, `a mixed orchard loses less to the blight (${mixed.toFixed(2)} against ${o.health.toFixed(2)})`); o.trees = T;
const save = JSON.parse(JSON.stringify(s.save())), z = new Sim(1); z.load(save); ok((z.obst as any).trees.length === 8 && z.obst.grafted, "saved and loaded"); delete save.obst.trees; delete save.obst.grafted; delete save.obst.seeds; const y = new Sim(1); y.load(save); ok((y.obst as any).trees.length === OBST.trees && y.obst.grafted && y.obst.kinds() === 3, "older worlds keep their grafted orchard");
log(fails ? `${fails} FAILED` : "all ok"); process.exit(fails ? 1 : 0);
