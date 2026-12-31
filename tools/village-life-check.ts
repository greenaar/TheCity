// Checks village life (server/dorf.ts): elder, voice in the council, dues, speciality, road, match, quarrel, separation; family tree and life story.
// Usage: bun run tools/village-life-check.ts
import "../server/config.ts";
import type { Building } from "../shared/protocol.ts";
import { Sim } from "../server/sim.ts";
import type { Agent } from "../server/sim.ts";

const log = console.log; console.log = () => {};
let fails = 0, c = Date.now();
const ok = (x: boolean, what: string) => { log(`  ${x ? "ok" : "FAIL"}: ${what}`); if (!x) fails++; };
const s = new Sim(3); s.initFresh(); const adv = (n: number, each?: () => void) => { for (let i = 0; i < n; i++) { s.advance(10, c += 1000); s.outbox.length = 0; each?.(); } }; adv(144);
const w = s.weiler as any, wo = s.wohnen as any, D = s.dorf as any;
// a hamlet with six houses and a well
const farm = s.buildings.filter((b) => b.kind === "farm").sort((a, b) => Math.hypot(b.x - 26, b.y - 22) - Math.hypot(a.x - 26, a.y - 22))[0]!;
const movable = s.living().filter((a) => !["priest", "innkeeper", "smith", "miller", "baker", "teacher"].includes(a.info.job)).map((a) => a.info.id);
for (let n = 0; n < 6; n++) { const p = wo.findPlot({ x: farm.x, y: farm.y }); if (!p) break; const b: Building = { id: `bT${n}`, kind: "house", name: `T ${n}`, x: p.x, y: p.y, w: 2, h: 2, door: { x: p.x + 1, y: p.y + 2 }, residents: [], stufe: 1 }; wo.carve(b); for (const id of movable.splice(0, 4)) { const a = s.agents.get(id)!, o = s.bById.get(a.info.homeId); if (o?.residents) o.residents = o.residents.filter((q) => q !== id); a.info.homeId = b.id; b.residents!.push(id); } }
for (const [g, k] of [["stein", 600], ["bretter", 300], ["naegel", 300]] as const) s.economy.add(g, k); s.treasury = 3000; for (const a of s.living()) a.coins = Math.max(a.coins, 60);
w.member = undefined; w.daily(); let h = w.list[0]; for (let i = 0; i < 20 && !h.well; i++) { if (h.bau) w.progress(h, w.people(h)[0], 1e6); else { s.stormUntil = 0; w.member = undefined; w.daily(); } } ok(!!h?.well, `a hamlet with a well: ${h?.name}`);
D.daily(); let l = D.life(h); const e = D.elderOf(h) as Agent; ok(!!e && s.age(e) >= 25, `it elects an elder: ${e?.info.name}`);
const leans = new Map(s.living().filter((a) => s.age(a) >= 18).map((a) => [a, a === e ? 1 : 0])); D.sway(leans); const mine = D.adults(h).find((a: Agent) => a !== e), other = s.living().find((a) => s.age(a) >= 18 && !w.hamletOf(a))!; ok(leans.get(mine)! > 0 && leans.get(other) === 0, "whose voice counts in the council, among their own");
D.daily(); ok(!!l.spec, `it finds a trade: ${l.spec}`); const good = ({ fish: "fisch", timber: "holz", clay: "lehm", stone: "stein", wool: "wolle" } as any)[l.spec], g0 = (s.economy as any).g[good]; D.speciality(h, D.adults(h), s.dayAbs()); ok((s.economy as any).g[good] > g0, "and supplies the store");
// dues
for (const a of D.adults(h)) a.coins = 100; l.mood = 0.3; const t0 = s.treasury, p0 = l.purse; D.dues(h, D.adults(h)); ok(s.treasury > t0 && l.purse > p0, "content villages pay their dues, part stays in the purse");
l.mood = -0.9; for (let i = 0; i < 40 && !l.refused; i++) D.dues(h, D.adults(h)); ok(l.refused, "a bitter one refuses");
const M = (s.drama as any).extMotions, q = { arg: h.id }; M.dorf_abgabe.apply(q, false); const t1 = s.treasury; D.dues(h, D.adults(h)); ok(!l.refused && s.treasury === t1 && D.view(h).state === "waived", "the council can waive them for a season"); const m0 = l.mood; l.waived = undefined; M.dorf_abgabe.apply(q, true); ok(s.treasury > t1 && l.mood < m0, "or collect them, which hurts");
// road
const text = M.dorf_strasse.text(q); ok(/\d/.test(text.lage), "the road has a price"); const t2 = s.treasury; M.dorf_strasse.apply(q, true); ok(!!l.road && s.treasury < t2, "a road is granted"); for (let i = 0; i < 80 && l.road; i++) { if (s.isSunday()) s.T += 1440; D.roadworks(h); }
const W = s.map.width, G = s.map.gravel!; ok(l.paved && G.length > 10 && G.every((i) => !["water", "field"].includes(s.map.terrain[i]!) || s.walkable(i)), `it is built: ${G.length} tiles`);
s.T = Math.floor(s.T / (360 * 1440)) * 360 * 1440 + 245 * 1440 + 600; const gi = G.find((i) => s.map.terrain[i] === "road")!; ok(s.speedAt(gi % W, Math.floor(gi / W)) > s.entw.mult("weg") * s.entw.mudFactor(true) * 1.02, "and dry in the mud of autumn");
const tiles = G.map((i) => s.map.terrain[i]).join(); s.land.grow(); h = w.list[0]; l = D.life(h); /* the village was written down and read again */ ok(s.map.gravel!.map((i) => s.map.terrain[i]).join() === tiles, "it stays in place when the map grows");
// a match on a Sunday
s.T = (Math.floor(s.T / (360 * 1440)) + 1) * 360 * 1440 + 20 * 1440; while (!s.isSunday()) s.T += 1440; (s as any).lastDay = s.dayAbs(); D.match = { day: s.dayAbs(), a: "centre", b: h.id, ids: [] };
for (const a of s.living()) a.needs = { ...a.needs, hunger: 0.1, energy: 0.9 }; s.T += 780; let there = 0; adv(24, () => { there = Math.max(there, s.living().filter((a) => a.task?.kind === "dorf_match").length); }); const c0 = s.nextChron, mm = D.match; ok(there >= 4, `people go to the skittles match (${there})`);
D.match = undefined; mm.ids = [...D.adults(h).slice(0, 4), ...s.living().filter((a) => !w.hamletOf(a) && s.age(a) >= 18).slice(0, 4)].map((a: Agent) => a.info.id); D.result(mm); ok(s.nextChron > c0, "and there is a winner"); l.quarrel = -999; l.mood = -1; for (let i = 0; i < 600 && l.quarrel === -999; i++) D.quarrel(h, D.adults(h), s.dayAbs()); ok(l.quarrel !== -999, "neighbours fall out now and then");
M.dorf_frei.apply(q, true); const t3 = s.treasury; D.dues(h, D.adults(h)); ok(D.view(h).state === "free" && s.treasury === t3, "a village that is let go pays nothing any more");
// family
const kid = s.living().find((a) => a.info.parents.length === 2 && s.agents.get(a.info.parents[0]!)?.alive)!, mum = s.agents.get(kid.info.parents[0]!)!; const dk = s.detail(kid.info.id)!, dm = s.detail(mum.info.id)!;
ok(dk.family!.parents.length === 2 && dm.family!.children.some((x) => x.id === kid.info.id) && dm.family!.partners.length >= 1, "parents, children and partners are in the family tree"); const sib = dk.family!.siblings[0]; ok(!sib || s.detail(sib.id)!.family!.siblings.some((x) => x.id === kid.info.id), "siblings know each other");
for (let i = 0; i < 30; i++) s.addChron("event", `test ${i}`, [kid.info.id], 0); ok(s.detail(kid.info.id)!.story!.length <= 16 && s.detail(kid.info.id)!.story!.at(-1)!.includes("test 29"), "the life story keeps the beginning and the latest"); s.die(kid, "x"); ok(s.detail(mum.info.id)!.family!.children.find((x) => x.id === kid.info.id)?.end === "dead" && s.detail(kid.info.id)!.story!.at(-1)!.includes("x"), "and its end");
const again = new Sim(1); again.load(JSON.parse(JSON.stringify(s.save()))); ok(JSON.stringify(again.dorf.view(again.weiler.list[0]!)) === JSON.stringify(D.view(h)) && again.detail(mum.info.id)!.story!.length === s.detail(mum.info.id)!.story!.length, "saved");
log(fails ? `${fails} FAILED` : "all ok"); process.exit(fails ? 1 : 0);
