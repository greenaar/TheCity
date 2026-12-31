// Checks abandoned houses, building materials and building time, the stages of the church and the growing forest.
// Usage: bun run tools/homes-check.ts
import "../server/config.ts";
import * as THREE from "three";
import { Sim, type Agent } from "../server/sim.ts";
import { LEER } from "../server/leerstand.ts";
import { materials, workOf } from "../server/wohnen.ts";
import { PROJECT } from "../server/wissensbaum.ts";
import { createBuilding } from "../client/three/buildings.ts";
import type { Building } from "../shared/protocol.ts";
const log = console.log; console.log = () => {};
let fails = 0, c = Date.now(); const ok = (x: boolean, what: string) => { log(`  ${x ? "ok" : "FAIL"}: ${what}`); if (!x) fails++; };
const fresh = (seed: number) => { const s = new Sim(seed); s.initFresh(); s.advance(5, c += 1000); return s; };
const move = (s: Sim, L: Agent[], b: Building) => { for (const a of L) s.moveHome(a, b.id); };
const houses = (s: Sim) => s.buildings.filter((b) => b.kind === "house" && b.residents?.length), day = (s: Sim) => { s.T += 1440; };

// ---- abandoned, decaying, claimed
{
  const s = fresh(2), L = s.leer as any, [a, b] = houses(s) as [Building, Building]; const others = s.wohnen.res(a); a.look!.flowers = true; a.look!.condition = 0.9; move(s, others, b);
  for (let i = 0; i < LEER.days; i++) { L.daily(); day(s); } ok(a.abandoned === undefined, "a house that has just been left is only empty");
  s.outbox.length = 0; L.daily(); ok(a.abandoned !== undefined && !a.look!.flowers && s.outbox.some((m) => m.type === "init"), "after two months it is abandoned, and the clients let the grass grow");
  const c0 = a.look!.condition; for (let i = 0; i < 100; i++) { L.daily(); day(s); } ok(a.look!.condition < c0 - 0.3, `it falls into disrepair (${c0.toFixed(2)} → ${a.look!.condition.toFixed(2)})`);
  for (let i = 0; i < 400; i++) { L.daily(); day(s); } ok(a.look!.condition >= LEER.floor - 1e-9 && L.free()[0] === a, "a ruin stays standing and can be claimed");
  const saved = new Sim(1); saved.load(JSON.parse(JSON.stringify(s.save()))); ok(saved.leer.free()[0]?.id === a.id && saved.leer.since[a.id] === L.since[a.id], "saved and loaded");
  // newcomers without a home take it, whatever its state
  const tavern = s.buildings.find((x) => x.kind === "tavern")!, w = s.wohnen as any, guest = others.find((x) => s.age(x) >= 18 && s.age(x) < 60) ?? others[0]!; if (s.age(guest) < 18 || s.age(guest) >= 60) guest.birthAbs = s.T - 30 * 360 * 1440; for (const x of s.living()) if (x.info.homeId === tavern.id) s.moveHome(x, b.id); s.moveHome(guest, tavern.id); guest.spouse = undefined; guest.coins = 0; s.treasury = 0;
  const left = w.rehouse([{ head: guest, members: [guest], from: tavern, why: "gast" }]);
  const elsewhere = guest.info.homeId !== a.id; if (elsewhere) s.moveHome(guest, a.id); ok(left.length === 0 && a.abandoned === undefined, `somebody without a home finds one${elsewhere ? " with friends; then the ruin is claimed" : " in the ruin"}`);
  L.daily(); const site = s.wohnen.sites.find((x) => x.id === a.id); ok(!!site && site.art === "renovierung" && site.payer === "familie", "and repairs it, even without a coin"); ok(site!.work > 1.4 * workOf(materials("renovierung", s.wohnen.stufe(a))), "a ruin takes longer to repair than a worn house");
  ok(elsewhere || s.chronicle.some((e) => e.text.includes(a.name)), "the chronicle tells of it"); w.finish(site, a); ok(a.look!.condition >= 0.85, "repaired it is a proper house again");
}
{ // grown children; nobody else is torn from the parental home
  const s = fresh(3), L = s.leer as any, hs = houses(s), a = hs[0]!, L0 = s.wohnen.res(a); move(s, L0, hs[1]!); a.abandoned = s.dayAbs();
  const kid = s.living().find((x) => { const p = s.agents.get(x.info.parents[0] ?? ""); return p?.alive && p.info.homeId === x.info.homeId && !x.spouse; })!; const aged = (y: number) => { kid.birthAbs = s.T - y * 360 * 1440; }; aged(16); L.r.chance = () => true;
  for (const x of s.living()) if (x !== kid && s.age(x) >= 20 && x.info.parents.some((p) => s.agents.get(p)?.alive)) x.info.parents = [];
  L.grownUp(); ok(kid.info.homeId !== a.id, "at sixteen a child stays with the parents"); aged(23); L.grownUp(); ok(kid.info.homeId === a.id && a.abandoned === undefined, "a grown child claims the abandoned house");
  const t = s.living().find((x) => x.spouse)!; s.moveHome(kid, hs[1]!.id); L.repair.clear(); a.abandoned = undefined; s.moveHome(t, a.id); ok(!L.repair.has(a.id), "moving into an ordinary house needs no repair");
}
// ---- materials and time
{
  const M = (z: 1 | 2 | 3 | 4) => materials("ausbau", z), n1 = materials("neubau", 1), T = (z: 1 | 2 | 3 | 4) => workOf(M(z));
  ok(!n1.stein && !n1.ziegel && !!n1.holz, "a hut is wood (and thatch)"); ok(!!M(2).stein && !!M(2).bretter && !M(2).ziegel, "the timber-frame house is wood and stone"); ok(!!M(3).stein && !!M(3).ziegel && !!M(4).ziegel, "burgher and town house are stone and clay tile");
  ok(workOf(n1) < T(2) && T(2) < T(3) && T(3) < T(4) * 0.7, `the bigger the change, the longer it takes (${[workOf(n1), T(2), T(3), T(4)].join(" < ")} minutes)`); ok(workOf(materials("renovierung", 2, 0.5)) * 2 < workOf(materials("renovierung", 2, 1.6)), "so does a repair");
}
// ---- the church
const g2d: any = new Proxy({}, { get: (_t, k) => (k === "createRadialGradient" || k === "createLinearGradient" ? () => ({ addColorStop() {} }) : k === "getImageData" ? (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }) : () => {}), set: () => true });
(globalThis as any).document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => g2d }) };
const ctx = { quality: "hoch", season: "summer", heightAt: () => 0 } as any;
const measure = (b: Building) => { const m = createBuilding(b, ctx); let tris = 0; const keys = new Set<string>(); m.root.traverse((o) => { const g = (o as THREE.Mesh).geometry; if ((o as THREE.Mesh).isMesh) { tris += (g.index?.count ?? g.attributes.position!.count) / 3; keys.add(o.name); } }); const box = new THREE.Box3().setFromObject(m.root); m.dispose(); return { tris, h: box.max.y, w: box.max.x - box.min.x }; };
{
  const s = fresh(4), e = s.entw as any, ch = s.buildings.find((b) => b.kind === "church")!, open = (id: string) => e.projectOpen(PROJECT.get(id)!); s.food = 1e5;
  ok(!open("kirche2"), "a small new village does not enlarge its church"); e.pop = () => 200; ok(!open("kirche2"), "nor one that cannot mix mortar"); s.discovered.push("kalkmoertel"); ok(open("kirche2") && !open("kirche3"), "later it may, one stage after the other");
  s.treasury = 5000; s.economy.add("stein", 400); s.economy.add("bretter", 400); s.economy.add("kalk", 100); s.economy.add("naegel", 400);
  e.projectVote("kirche2", true); const p = e.projects.find((x: any) => x.id === "kirche2"); p.miss = {}; ok(!!p && !ch.ausbau, "the vote only starts the work"); p.done = p.need * 0.4; e.tickProject(p, s.dayAbs());
  ok(ch.umbau === 0.4 && ch.construction === undefined && s.outbox.some((m) => m.type === "building" && m.building.id === ch.id), "the progress shows on the church, which stays in use"); ok(e.siteTiles(p).some((t: any) => Math.hypot(t.x - ch.door.x, t.y - ch.door.y) < 3), "people work there");
  p.done = p.need; e.tickProject(p, s.dayAbs()); ok(ch.ausbau === 2 && ch.umbau === undefined, "then it is the enlarged church"); s.discovered.push("gewoelbe"); ok(open("kirche3") && !open("kirche2"), "and the great church comes next");
  ok(PROJECT.get("kirche3")!.work > PROJECT.get("kirche2")!.work * 1.8, "the bigger change takes longer");
  const base = { ...ch, ausbau: undefined, umbau: undefined }, one = measure(base), half = measure({ ...base, umbau: 0.4 }), two = measure({ ...base, ausbau: 2 }), three = measure({ ...base, ausbau: 3 });
  ok(two.tris > one.tris && three.tris > two.tris && three.h > one.h + 0.8, `each stage looks different (height ${one.h.toFixed(1)}, ${two.h.toFixed(1)}, ${three.h.toFixed(1)})`); ok(half.tris !== one.tris && half.w > one.w, "a church under construction wears a scaffold");
}
{ // every level of house, lived in and abandoned, can be drawn
  const h: Building = { id: "b7", kind: "house", name: "x", x: 5, y: 5, w: 2, h: 2, door: { x: 6, y: 7 }, residents: [] }; let good = 0;
  for (const st of [1, 2, 3, 4] as const) for (let i = 0; i < 12; i++) { const b = { ...h, id: `b${i}`, stufe: st, look: { tier: (st - 1) as 0, condition: 0.2 } }, live = measure(b), gone = measure({ ...b, abandoned: 3 }); if (Number.isFinite(gone.h) && gone.tris !== live.tris) good++; } ok(good === 48, "abandoned houses are boarded up and overgrown");
}
// ---- the forest
{
  const count = (s: Sim) => s.map.terrain.filter((t) => t === "forest").length, years = (n: number, forester: boolean) => { let won = 0, at = 0, bad = 0; for (const seed of [6, 7]) { const s = fresh(seed), F = s.forst, n0 = count(s); if (forester) s.living().find((a) => a.info.job === "farmer")!.info.job = "forester";
      const before = [...s.map.terrain]; for (let i = 0; i < n * 27; i++) { (s as any).T += 1440; if (s.season() !== "winter") F.seed(); } won += count(s) - n0; at += n0;
      s.map.terrain.forEach((t, i) => { if (t !== before[i]) { const x = i % s.map.width, y = (i / s.map.width) | 0; if (t !== "forest" || s.blocked[i] || s.freizeit.onPlay(x, y) || s.buildings.some((b) => x >= b.x - 2 && x < b.x + b.w + 2 && y >= b.y - 2 && y < b.y + b.h + 2)) bad++; } }); if (s.map.props.some((p, i, A) => i && A[i - 1]!.y > p.y)) bad++; } return { won, share: won / at, bad }; };
  const wild = years(3, false), cared = years(3, true); ok(wild.share > 0.01 && wild.share < 0.15, `left alone the forest slowly grows (${(wild.share * 100).toFixed(1)} % in three years)`); ok(cared.won > wild.won * 1.8, `with a forester faster (${(cared.share * 100).toFixed(1)} %)`); ok(!wild.bad && !cared.bad, "never over houses, roads, fields or the playground");
  const long = years(40, true); ok(long.share < 0.36, `and it does not swallow the land (${(long.share * 100).toFixed(0)} % after forty years)`);
  const s = fresh(6), F = s.forst as any, st = F.stand(); s.map.props.filter((p) => p.kind.startsWith("tree")).slice(0, 1); for (let i = 0; i < 80; i++) F.seed(); F.cache = undefined; ok(F.stand() >= st - 0.02, "seedlings on new ground do not make the forest look thin");
}
log(fails ? `${fails} FAILED` : "all ok"); process.exit(fails ? 1 : 0);
