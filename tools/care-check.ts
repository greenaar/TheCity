// Checks foster families and old age (server/fuersorge.ts): who takes a child in, siblings together, the council pays, growing up, care visits, neglect, the gate, old masters.
// Usage: bun run tools/care-check.ts
import "../server/config.ts";
import { Sim, type Agent } from "../server/sim.ts";
import { SORGE } from "../server/fuersorge.ts";
const log = console.log; console.log = () => {};
let fails = 0, c = Date.now(); const ok = (x: boolean, what: string) => { log(`  ${x ? "ok" : "FAIL"}: ${what}`); if (!x) fails++; };
const run = (s: Sim, steps: number, each?: () => void) => { for (let i = 0; i < steps; i++) { s.advance(10, c += 1000); s.outbox.length = 0; each?.(); } };
const fresh = (seed: number) => { const s = new Sim(seed); s.initFresh(); run(s, 60); return s; };
/** a family whose grown-ups are all gone */
const orphan = (s: Sim, kids = 1): Agent[] => {
  const by = new Map<string, Agent[]>(); for (const a of s.living()) if (s.bById.get(a.info.homeId)?.kind === "house") { const L = by.get(a.info.homeId) ?? []; L.push(a); by.set(a.info.homeId, L); }
  const h = [...by.values()].filter((L) => L.filter((a) => s.age(a) < 14 && a.info.parents.length).length >= kids && L.some((a) => s.age(a) >= 17)).sort((a, b) => a.length - b.length)[0]!; const K = h.filter((a) => s.age(a) < 14); for (const a of h) if (s.age(a) >= 14) s.die(a, "test"); return K;
};
{
  const s = fresh(3), f = s.fuersorge as any; ok(!f.orphans() && !f.taken, "nobody is moved without need"); const [k] = orphan(s) as [Agent]; ok(!f.guarded(k), "a child is left alone"); f.daily(); const by = s.agents.get(f.foster[k.info.id]?.by);
  ok(!!by?.alive && k.info.homeId === by.info.homeId && f.guarded(k), `${by?.info.name} takes ${k.info.name} in at once, whatever the size of the village`); ok(s.chronicle.some((e) => e.agentIds.includes(k.info.id) && e.agentIds.includes(by!.info.id)), "the chronicle tells of it");
  ok(s.detail(k.info.id)!.relationships.some((r) => r.id === by!.info.id && r.label !== s.detail(k.info.id)!.relationships.find((x) => x.id !== by!.info.id)?.label) && s.detail(k.info.id)!.lifeNotes!.length > 0, "both know what they are to each other");
  // growing up
  f.foster[k.info.id].how = "kin"; by!.info.conscience = 0.8; const r0 = k.rel[by!.info.id] ?? 0; k.birthAbs = s.T - 17.1 * 360 * 1440; f.daily(); ok(!f.foster[k.info.id] && f.raised[k.info.id] === by!.info.id && k.rel[by!.info.id]! > r0, "grown up they stay attached");
  s.setJob(k, "farmer"); const p = s.erben.make(by!); for (const x of s.living()) if (x.info.parents.includes(by!.info.id)) x.info.parents = []; by!.spouse = undefined; s.die(by!, "test"); ok(p.owner === k.info.id, "and inherit when there are no children");
}
{
  const s = fresh(5), f = s.fuersorge as any, kids = orphan(s, 2); f.daily(); f.daily(); ok(new Set(kids.map((k) => k.info.homeId)).size === 1 && kids.every((k) => f.guarded(k)), `brothers and sisters stay together (${kids.length})`);
}
{ // nobody wants to
  const s = fresh(7), f = s.fuersorge as any, [k] = orphan(s) as [Agent]; f.will = () => 0.1; s.treasury = 100; const kin = s.living().filter((a) => f.kin(k, a) >= 0.8 && s.age(a) >= 20 && s.age(a) < 68); f.daily(); const o = f.foster[k.info.id], by = s.agents.get(o.by)!;
  ok(o.how === "paid" && k.info.homeId === by.info.homeId, "if nobody is willing the council pays a family"); const t = s.treasury, m = by.coins; f.fostered(); ok(s.treasury < t && by.coins > m, "every day"); if (kin.length > 1) ok(kin.some((a) => a !== by && (k.rel[a.info.id] ?? 0) < 0), "the child remembers who looked away");
  const z = new Sim(1); z.load(JSON.parse(JSON.stringify(s.save()))); ok(z.fuersorge.foster[k.info.id]?.how === "paid", "saved and loaded");
}
{ // old age
  const s = fresh(9), f = s.fuersorge as any, old = s.living().find((a) => s.age(a) >= 66) ?? s.living().find((a) => s.age(a) > 40)!; old.birthAbs = s.T - 84 * 360 * 1440; s.setJob(old, "elder"); const die = s.die.bind(s); s.die = (a, c) => { if (a !== old) die(a, c); }; // at 84 anything can happen, but not during this check
  f.daily(); ok(!f.help[old.info.id] && f.vigor(old) === 1, "in a small young village the old simply manage"); const lv = s.reife.level.bind(s.reife); s.reife.level = ((g: string) => (g === "care" ? 1 : lv(g as never))) as never;
  f.daily(); const h = f.help[old.info.id]; ok(!!h, "in a grown one they need help"); ok(f.vigor(old) === 1 - SORGE.slow, "and work more slowly");
  // somebody from outside the house looks after them
  const empty = s.buildings.find((b) => b.kind === "house" && !(b.residents ?? []).length); if (empty) s.moveHome(old, empty.id); else for (const x of s.living()) if (x !== old && x.info.homeId === old.info.homeId) s.moveHome(x, s.buildings.find((b) => b.kind === "house" && b.id !== old.info.homeId)!.id);
  old.spouse = undefined; const kid = s.living().find((x) => s.age(x) > 20 && s.age(x) < 45 && x.info.job === "farmer" && x.info.homeId !== old.info.homeId)!; kid.info.parents = [old.info.id]; kid.info.conscience = 0.95; kid.rel[old.info.id] = 0.8; f.r.chance = () => false; f.find(old, h); ok(h.by === kid.info.id && h.how === "child", "a grown child takes care of it");
  h.seen = s.dayAbs() - 2; let seen = false; run(s, 144 * 2, () => { if (kid.task?.kind === "pflege") seen = true; }); for (let i = 0; i < 3 && !(seen && s.dayAbs() - h.seen <= 1); i++) run(s, 144, () => { if (kid.task?.kind === "pflege") seen = true; }); ok(seen && s.dayAbs() - h.seen <= 1, "and really goes there"); ok(f.hazardMult(old) < 1, "which keeps them well");
  f.find = () => {}; h.seen = s.dayAbs() - 30; h.alone = 0; const rep = s.drama.repOf(kid), joy = old.life?.joy ?? 0; for (let i = 0; i < 9; i++) { s.T += 1440; f.old(1); } ok(f.hazardMult(old) > 1 && s.drama.repOf(kid) < rep && (old.life?.joy ?? 0) < joy, "whom nobody visits is lonely and at risk, and people talk about the children");
  const w = s.living().filter((x) => x.info.job === "farmer" && s.age(x) < 45); f.onRetire(old, "farmer"); s.life.ensure(old).skill = 0.9; for (const x of w) s.life.ensure(x).skill = 0.3; f.teach(); ok(w.some((x) => x.life!.skill > 0.3), "old masters pass on what they know");
}
log(fails ? `${fails} FAILED` : "all ok"); process.exit(fails ? 1 : 0);
