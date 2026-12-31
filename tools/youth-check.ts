// Checks friends, rivals, dares, trades of their own, the feast, wandering years, running away and its gate (server/jugend.ts).
// Usage: bun run tools/youth-check.ts
import "../server/config.ts";
import { Sim } from "../server/sim.ts";
import { YOUTH } from "../server/jugend.ts";
const log = console.log; console.log = () => {};
let fails = 0, c = Date.now(); const ok = (x: boolean, what: string) => { log(`  ${x ? "ok" : "FAIL"}: ${what}`); if (!x) fails++; };
const run = (s: Sim, steps: number, each?: () => void) => { for (let i = 0; i < steps; i++) { s.advance(10, c += 1000); s.outbox.length = 0; each?.(); } };
const s = new Sim(14); s.initFresh(); const j = s.jugend as any, d = () => s.dayAbs(); let helped = 0, dared = 0;
run(s, 144 * 40, () => { for (const a of s.living()) { if (a.task?.kind === "helfen") helped++; if (a.task?.kind === "mutprobe") dared++; } });
const B = Object.entries(j.bonds) as [string, any][]; ok(B.length > 0 && B.every(([k]) => k.split("+").every((id) => s.agents.has(id))), `children make friends and rivals (${B.length} bonds after 40 days)`); ok(helped > 0 && j.chores > 0, "children help at home and at work"); ok(dared > 0, "they dare each other");
const F = B.find(([, b]) => b.k === "friend"); ok(!!F && j.notes(s.agents.get(F[0].split("+")[0]!)).length > 0, "a friend stands in the notes");
// a trade against the parents' wish
const kid = s.living().find((a) => a.info.job === "child" && s.age(a) >= 5 && a.info.parents.some((p) => s.agents.get(p)?.alive))!, par = s.agents.get(kid.info.parents.find((p) => s.agents.get(p)?.alive)!)!;
j.dreams[kid.info.id] = { job: "smith", want: "farmer", by: par.info.id, yields: true }; ok(j.weigh(kid, "farmer") > 0 && j.weigh(kid, "smith") === 0, "who gives in learns what the parents want"); j.allow(kid); ok(j.weigh(kid, "smith") > 0, "who does not follows the dream");
if (kid.life) kid.life.joy = 0; const joy = kid.life?.joy ?? 0; j.onTrade(kid, "smith"); ok((kid.life?.joy ?? 0) > joy && !j.dreams[kid.info.id], "the dream comes true");
// the feast
kid.birthAbs = s.T - 15 * 360 * 1440 - 600; j.feast(d()); ok(j.young.includes(kid.info.id), "whoever turns fifteen waits for the feast"); j.waiting = d() - 90; s.isSunday = () => true; s.season = () => "summer"; s.krank.quarantine = false; (s.land as any).ration = 0; s.festivalUntil = 0; const n0 = s.chronicle.length; j.feast(d()); ok(!j.young.length && s.festivalUntil > s.T && s.chronicle.length > n0, "one Sunday they are celebrated");
// wandering years
const w = s.living().find((a) => s.age(a) > 17 && s.age(a) < 60 && a.info.job === "farmer" && !a.spouse) ?? s.living().find((a) => s.age(a) > 17)!; s.life.ensure(w).skill = 0.4; j.leave(w, "wander", d() + 3); ok(j.isAway(w), "somebody sets out");
s.T = d() * 1440 + 10 * 60; (s as any).lastDay = d(); run(s, 50); ok(w.inside === "@away", "and is off the map"); const L = s.living().length; const sk = s.life.ensure(w).skill; j.home(w, j.away[w.info.id]); ok(w.inside !== "@away" && !j.isAway(w) && s.living().length === L && s.life.ensure(w).skill > sk, "comes home and has learned something (nobody is lost while the gate is shut)");
// gate
ok(s.reife.level("youth") === 0, "a young village is spared"); j.r.chance = () => true; j.dare = { ids: [kid.info.id, par.info.id], kind: "tower", day: d() - 1 }; j.settleDare(d()); ok(!s.drama.injured[kid.info.id], "no dare ends badly"); const lv = s.reife.level.bind(s.reife); s.reife.level = (g) => (g === "youth" ? 1 : lv(g)) as any;
j.dare = { ids: [kid.info.id, par.info.id], kind: "tower", day: d() - 1 }; j.settleDare(d()); ok(!!s.drama.injured[kid.info.id], "later one may"); s.reife.level = lv;
// god mode, war, save
{ const c = j.kids().find((a: any) => j.parents(a).length && !j.isAway(a)) ?? kid; c.birthAbs = s.T - 11 * 360 * 1440; c.info.job = "child"; c.inside = undefined; s.krank.healAll(); if (!j.parents(c).length) c.info.parents = [s.living().find((a) => s.age(a) > 30)!.info.id]; } s.god("runaway"); const away = Object.values(j.away) as any[]; ok(away.some((o) => o.kind === "run"), "god mode: a child runs away at any time"); s.god("homecoming"); ok(!Object.keys(j.away).length, "and all come home");
j.toWar(w); ok(j.away[w.info.id].kind === "war", "somebody may follow the drum"); const z = new Sim(1); z.load(JSON.parse(JSON.stringify(s.save()))); ok(z.jugend.isAway(z.agents.get(w.info.id)!) && Object.keys(z.jugend.bonds).length === Object.keys(j.bonds).length, "saved and loaded"); const old = JSON.parse(JSON.stringify(s.save())); delete old.jugend; const y = new Sim(1); y.load(old); y.jugend.daily(); ok(true, "older saves load"); ok(YOUTH.adult === 15, "grown up at fifteen");
log(fails ? `${fails} FAILED` : "all ok"); process.exit(fails ? 1 : 0);
