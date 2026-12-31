// Checks water carriers, laundry, foul water and its gate, latrines and drains, the cleaning day, the bathhouse and the save (server/wasser.ts).
// Usage: bun run tools/water-check.ts
import "../server/config.ts";
import { Sim } from "../server/sim.ts";
import { WASSER } from "../server/wasser.ts";
const log = console.log; console.log = () => {};
let fails = 0, c = Date.now(); const ok = (x: boolean, what: string) => { log(`  ${x ? "ok" : "FAIL"}: ${what}`); if (!x) fails++; };
const run = (s: Sim, steps: number, each?: () => void) => { for (let i = 0; i < steps; i++) { s.advance(10, c += 1000); s.outbox.length = 0; each?.(); } };
const s = new Sim(15); s.initFresh(); const w = s.wasser as any; const seen = new Set<string>(); run(s, 144 * 9, () => { for (const a of s.living()) if (a.task) seen.add(a.task.kind); });
ok(seen.has("wasserholen") && seen.has("waschen"), "from the start water is fetched and laundry is done"); ok(w.foul === 0 && w.ill() === 1 && w.view() === undefined, "in a young village the water stays clean");
const lv = s.reife.level.bind(s.reife); let open = 1; s.reife.level = (g) => g === "foul" ? open : lv(g); const settle = () => { w.foul = 0; for (let i = 0; i < 400; i++) w.step(1); return w.foul as number; };
const bare = settle(); s.entw.built.latrinen = 1; const lat = settle(); s.entw.built.abfluss = 1; const drains = settle(); ok(bare > WASSER.stink && lat < bare && drains < WASSER.stink * 0.7, `it goes foul without any care (${bare.toFixed(2)}), less with latrines (${lat.toFixed(2)}) and drains (${drains.toFixed(2)})`); s.entw.built.latrinen = 0; s.entw.built.abfluss = 0;
w.foul = 0.8; const bad = w.ill(true), some = w.ill(); s.discovered.push("abkochen"); ok(bad > some && some > 1.5 && w.ill(true) < bad, "foul water spreads illness, above all of the stomach; boiled water helps"); s.discovered.pop();
// cleaning day
w.asked = -999; w.daily(); ok(s.drama.hasMotion("wasser_putzen"), "somebody asks for a cleaning day"); s.drama.extMotions.wasser_putzen!.apply({} as any, true); ok(w.dig > s.dayAbs(), "the council agrees"); const before = w.foul; s.krank.healAll(); s.T = w.dig * 1440 + 6 * 60; (s as any).lastDay = s.dayAbs(); s.stormUntil = 0; open = 0; let dig = 0; run(s, 60, () => { dig = Math.max(dig, s.living().filter((a) => a.task?.kind === "putzen").length); }); run(s, 60); ok(dig >= 5 && w.foul < before * 0.75 && w.cleaned === 1, `and ${dig} people dig at once: the water is better`);
// bathhouse
const e = s.entw as any; e.pop = () => 120; s.treasury = 9000; for (const g of ["bretter", "stein", "ziegel", "holz", "naegel", "eisen", "kalk"]) s.economy.add(g as any, 900); s.discovered.push("seife"); e.projectVote("badehaus", true); e.finishProject(e.projects.find((x: any) => x.id === "badehaus")); w.r.chance = () => true; w.daily(); const k = s.living().find((a) => a.info.job === "bather"); ok(!!w.bathhouse() && !!k && s.workplaceFor("bather") === w.bathhouse().id, "the bathhouse gets a keeper"); w.r = new ((w.r.constructor) as any)(3); for (const a of s.living()) a.coins += 20; run(s, 144 * 4); ok(w.baths > 0, `people bathe (${w.baths})`);
const cl = s.living().find((a) => w.fresh(a) < 1); ok(!!cl, "whoever has bathed catches less"); e.projectVote("waschhaus", true); e.finishProject(e.projects.find((x: any) => x.id === "waschhaus")); ok(!!w.washhouse(), "the washhouse stands");
s.god("foul_water"); ok(w.foul > 0.8, "god mode: foul water at any time"); const z = new Sim(1); z.load(JSON.parse(JSON.stringify(s.save()))); ok(z.wasser.foul === w.foul && z.wasser.baths === w.baths, "saved and loaded"); s.god("clean_spring"); ok(w.foul === 0 && !s.krank.patients().some((a) => s.krank.of(a)!.k === "stomach"), "and a clear spring undoes it");
{ // [Bath] whoever bathed lately catches less
  const v = new Sim(9); v.initFresh(); v.advance(5, 1.7e12); const K = v.krank as any, W = v.wasser as any, src = v.living()[0]!; const caught = (clean: boolean) => { let n = 0; for (let i = 0; i < 15000; i++) { K.sick = {}; K.immune = {}; K.infect(src, "cold"); W.bathed = {}; if (clean) for (const a of v.living()) W.bathed[a.info.id] = v.dayAbs(); K.spread(); n += Object.keys(K.sick).length - 1; } return n; };
  const dirty = caught(false), clean = caught(true); ok(dirty > 300 && clean < dirty * 0.87 && clean > dirty * 0.62, `bathing keeps illness away (${clean} instead of ${dirty} infections)`); }
log(fails ? `${fails} FAILED` : "all ok"); process.exit(fails ? 1 : 0);
