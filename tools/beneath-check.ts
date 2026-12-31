// Checks the buried settlement: discovery, digging, finds, tablets, the story, the curse behind its gate and the save (server/grabung.ts).
// Usage: bun run tools/beneath-check.ts
import "../server/config.ts";
import { Sim } from "../server/sim.ts";
import { GRABUNG } from "../server/grabung.ts";
const log = console.log; console.log = () => {};
let fails = 0, c = Date.now(); const ok = (x: boolean, what: string) => { log(`  ${x ? "ok" : "FAIL"}: ${what}`); if (!x) fails++; };
const run = (s: Sim, steps: number, each?: () => void) => { for (let i = 0; i < steps; i++) { s.advance(10, c += 1000); s.outbox.length = 0; each?.(); } };
const gate = (s: Sim, g: string, v: () => number) => { const lv = s.reife.level.bind(s.reife); s.reife.level = (k) => (k === g ? v() : lv(k)); };
const reload = (s: Sim) => { const z = new Sim(1); z.load(JSON.parse(JSON.stringify(s.save()))); return z; };
const s = new Sim(9); s.initFresh(); run(s, 60); const k = s.grabung as any; let open = 0; gate(s, "curse", () => open);
for (let i = 0; i < 300; i++) k.daily(); ok(!k.site, "nothing is found in a young village"); s.T = 100 * 1440 + 600; s.reife.people = () => 60; for (let i = 0; i < 2000 && !k.site; i++) k.daily(); ok(!!k.site, `found: ${k.view()?.name}`); const o = k.site; ok(s.land.isKnown(o.y * s.map.width + o.x) && !s.buildings.some((b) => b.x < o.x + 6 && b.x + b.w > o.x && b.y < o.y + 5 && b.y + b.h > o.y), "on free, known land"); ok(s.freizeit.onPlay(o.x + 2, o.y + 2) && !s.land.canBuild(o.x + 2, o.y + 2), "nobody builds on it");
let dug = 0; const d0 = o.done; run(s, 144 * 8, () => { dug = Math.max(dug, s.living().filter((a) => a.task?.kind === "grabung").length); }); ok(dug > 0 && dug <= 6 /* four may start; whoever stopped for a chat comes back to the spade */ && o.done > d0, `up to ${dug} people dig`); const a = s.living()[0]!; for (const f of [0.3, 0.6, 1.01]) { o.done = GRABUNG.work * f; k.unearth(o, a); } ok(k.view().finds.length === 11 && k.view().tablets === 4, "eleven finds, four of them tablets");
for (let i = 0; i < 2000; i++) { k.last = -999; k.daily(); } ok(!o.robbed && !o.dread && !s.drama.hasMotion("grabung_schluss"), "no robbers and no curse before the gate opens"); ok(k.view().chapters.length === 5 && k.view().chapters.every((x: string) => x.length > 20) && k.mods().length === 1, "the whole story has been read"); o.told = 0; o.read = 0; o.done = GRABUNG.work * 0.6; o.found = 6; open = 1; for (let i = 0; i < 4000 && (!o.robbed || !o.dread); i++) { k.last = -999; o.told = 0; o.read = 0; k.daily(); } ok(o.robbed > 0 && o.dread > 0 && s.drama.hasMotion("grabung_schluss"), "afterwards grave robbers and the talk of a curse");
s.drama.extMotions.grabung_schluss!.apply({} as any, true); ok(k.view().closed > 100 && !k.open(), "closed by the council"); s.T += 181 * 1440; k.daily(); ok(k.view().closed === undefined, "and open again half a year later"); const z = reload(s); ok(z.grabung.view()!.pct === k.view().pct && z.grabung.view()!.name === k.view().name, "saved and loaded"); run(z, 144 * 2);
s.god("old_curse"); s.god("golden_find"); ok(o.dread === 0, "a golden find drives the fear away"); const e = new Sim(3); e.initFresh(); e.god("old_curse"); e.god("golden_find"); ok(!!e.grabung.site, "both events run in a new village");
log(fails ? `${fails} FAILED` : "all ok"); process.exit(fails ? 1 : 0);
