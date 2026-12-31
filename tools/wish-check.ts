// Checks for the wish list: who wishes for what, the order the council builds in, the pace, joy when a wish comes true, and the save (server/wunsch.ts).
// Usage: bun run tools/wish-check.ts
import "../server/config.ts";
import { Sim } from "../server/sim.ts";
const log = console.log; console.log = () => {};
let fails = 0, c = Date.now(); const ok = (x: boolean, what: string) => { log(`  ${x ? "ok" : "FAIL"}: ${what}`); if (!x) fails++; };
const s = new Sim(9); s.initFresh(); for (let i = 0; i < 60; i++) { s.advance(10, c += 1000); s.outbox.length = 0; }
const w = s.wunsch as any, e = s.entw as any; s.treasury = 6000; for (let i = 0; i < 30; i++) w.daily(); const adults = s.living().filter((a) => s.age(a) >= 14).length, n = Object.keys(w.of).length;
ok(n > adults * 0.6 && n <= adults, `${n} of ${adults} grown-ups have a wish`); ok(Object.values(w.of).every((id: any) => e.projectOpen({ ...w.order().find((o: any) => o.p.id === id)?.p })), "only for what could be built"); const O = w.order(); ok(O.length > 5 && O.every((o: any, i: number) => !i || O[i - 1].score >= o.score), `${O.length} plans in order`);
const last = O.at(-1).p.id, was = O.at(-1).score, G = s.living().filter((a) => s.age(a) >= 14); for (const a of G) w.of[a.info.id] = last; w.at = ""; ok(w.order()[0].p.id === last && w.order()[0].score > was, "what everybody wants comes first"); ok(s.wunsch.view()!.next[0]!.n === G.length, "and the Land tab says so"); ok(s.wunsch.notes(G[0]!).length === 1, "people can talk about their wish");
let asked = ""; const m = s.drama.motion.bind(s.drama); (s.drama as any).motion = (q: any) => { if (q.ext === "entw_projekt") asked = q.arg; return m(q); }; e.projects.length = 0; e.asked._last = -99; (s.drama as any).agenda = []; e.dailyProjects(s.dayAbs()); ok(asked === last, `the council is asked about ${last}`);
const chest = s.treasury; ok(s.drama.buildGap() <= 8, "nothing under construction and a full chest: it does not wait long"); s.treasury = 90; ok(s.drama.buildGap() === 24, "with an empty chest it does"); s.treasury = chest;
const joy = G[0]!.life?.joy ?? 0; w.built(last, 40); ok(Object.values(w.of).every((x) => x !== last) && w.granted === 1 && (G[0]!.life?.joy ?? 1) >= joy, "a wish comes true"); w.of[G[0]!.info.id] = O[0].p.id; e.projectVote(O[0].p.id, false); ok(!w.of[G[0]!.info.id] && w.order().every((o: any) => o.p.id !== O[0].p.id), "after a no the wish is gone, and so is the plan for two months");
for (let i = 0; i < 20; i++) w.daily(); const z = new Sim(1); z.load(JSON.parse(JSON.stringify(s.save()))); ok(JSON.stringify((z.wunsch as any).of) === JSON.stringify(w.of), "saved and loaded"); const old = JSON.parse(JSON.stringify(s.save())); delete old.wunsch; z.load(old); ok(!Object.keys((z.wunsch as any).of).length && !!z.wunsch.view(), "an older save has none yet");
log(fails ? `${fails} FAILED` : "all ok"); process.exit(fails ? 1 : 0);
