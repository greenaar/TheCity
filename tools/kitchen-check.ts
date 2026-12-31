// Checks honey, brewery, inn kitchen, favourite dishes, the long table, sour beer and brawls with their gate, and the save (server/kueche.ts).
// Usage: bun run tools/kitchen-check.ts
import "../server/config.ts";
import { Sim } from "../server/sim.ts";
import { DISHES } from "../server/kueche.ts";
import { T } from "../server/text/kueche.ts";
import { PROJECT } from "../server/wissensbaum.ts";
const log = console.log; console.log = () => {};
let fails = 0, c = Date.now(); const ok = (x: boolean, what: string) => { log(`  ${x ? "ok" : "FAIL"}: ${what}`); if (!x) fails++; };
const run = (s: Sim, steps: number, each?: () => void) => { for (let i = 0; i < steps; i++) { s.advance(10, c += 1000); s.outbox.length = 0; each?.(); } };
const s = new Sim(16); s.initFresh(); run(s, 144); const k = s.kueche as any, e = s.entw as any, st = () => s.economy.stock(); e.pop = () => 120; s.treasury = 9000; for (const g of ["bretter", "stein", "eisen", "holz", "naegel"]) s.economy.add(g as any, 900);
ok(DISHES.every((x) => !!T.dish[x.id]), "every dish has a name"); const open = (id: string) => e.projectOpen(PROJECT.get(id)); const build = (id: string) => { e.projectVote(id, true); e.finishProject(e.projects.find((x: any) => x.id === id)); }; const at = (d: number, h = 0) => { s.T = d * 1440 + h * 60 + 5; (s as any).lastDay = s.dayAbs(); };
at(100); k.daily(); ok(st().honig === 0 && k.hives() === 0, "no honey without the law about beehives"); s.discovered.push("bienenkorb"); for (let d = 100; d < 110; d++) { at(d); k.daily(); } const h = st().honig; at(300); k.daily(); ok(h > 5 && st().honig <= h, `bees give honey in summer (${h.toFixed(1)}), none in winter`);
ok(!open("brauhaus") && !open("wirtskueche"), "neither brewery nor inn kitchen without the knowledge"); s.discovered.push("hopfen", "kamin"); ok(open("brauhaus") && open("wirtskueche"), "hops and the chimney open both"); build("brauhaus"); const b = s.living().find((a) => a.info.job === "brewer")!; ok(!!k.brewery() && !!b && s.workplaceFor("brewer") === k.brewery().id, "somebody becomes a brewer");
(s.land as any).ration = 0; s.economy.add("korn", 9000); s.krank.healAll(); at(120, 7); while (s.isSunday()) at(s.dayAbs() + 1, 7); const corn = st().korn; let worked = 0; run(s, 144 * 3, () => { if (b.task?.kind === "brauen" && b.inside) worked++; }); ok(worked > 5 && k.brewed > 3 && st().korn < corn, `and turns grain into beer (${k.brewed.toFixed(1)})`);
const made = k.brewed; (s.land as any).ration = 1; b.task = { ...b.task!, kind: "brauen" }; k.work(b, 60); ok(k.brewed === made, "nobody brews while bread is rationed"); (s.land as any).ration = 0;
s.economy.add("bier", 60); const beer = st().bier; k.daily(); ok(st().bier < beer && k.drunk > 0, "the inn pours it out");
for (const g of ["fleisch", "gemuese", "brot", "kaese", "mehl", "fisch"]) s.economy.add(g as any, 300); build("wirtskueche"); k.daily(); ok(!!k.today && k.known.length >= 1, `the inn cooks a dish of the day (${T.dish[k.today]})`); const g0 = s.living()[0]!; k.meal(g0); ok(k.guests.size === 1, "guests enjoy it");
while (!s.isSunday()) at(s.dayAbs() + 1); k.daily(); ok(Object.keys(k.fav).length > 5 && k.notes(s.living().find((a) => k.fav[a.info.homeId])!).length === 1, "families have favourite dishes");
let day = 236; while (day % 7 === 6) day++; at(day); s.stormUntil = 0; s.krank.quarantine = false; k.tabled = -1; const n = s.chronicle.length; k.daily(); ok(k.tables === 1 && s.chronicle.length > n, "after a good harvest there is a long table on the square"); k.daily(); ok(k.tables === 1, "once a year");
// hardship
k.r.chance = () => true; const q = st().bier; s.economy.add("bier", 40); k.trouble(s.living().filter((a) => s.age(a) > 20).slice(0, 8)); ok(st().bier >= q + 39, "a young village is spared sour beer"); const lv = s.reife.level.bind(s.reife); s.reife.level = (g) => g === "brew" ? 1 : lv(g); k.trouble(s.living().filter((a) => s.age(a) > 20).slice(0, 8)); ok(st().bier < (q + 40) * 0.5 && k.sour > 0, "later a batch may spoil");
s.god("good_brew"); ok(k.sour === 0 && st().bier > 30, "god mode: a good brew"); const z = new Sim(1); z.load(JSON.parse(JSON.stringify(s.save()))); ok(z.kueche.known.length === k.known.length && z.economy.stock().bier === st().bier && z.kueche.tables === 1, "saved and loaded"); s.god("sour_beer"); ok(k.sour > 0, "god mode: sour beer at any time");
log(fails ? `${fails} FAILED` : "all ok"); process.exit(fails ? 1 : 0);
