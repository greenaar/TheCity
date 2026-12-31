// Checks the post: riders, letters and answers, lost and opened letters behind their gate, seals and the save (server/post.ts).
// Usage: bun run tools/post-check.ts
import "../server/config.ts";
import { Sim } from "../server/sim.ts";
const log = console.log; console.log = () => {};
let fails = 0, c = Date.now(); const ok = (x: boolean, what: string) => { log(`  ${x ? "ok" : "FAIL"}: ${what}`); if (!x) fails++; };
const run = (s: Sim, steps: number, each?: () => void) => { for (let i = 0; i < steps; i++) { s.advance(10, c += 1000); s.outbox.length = 0; each?.(); } };
const gate = (s: Sim, g: string, v: () => number) => { const lv = s.reife.level.bind(s.reife); s.reife.level = (k) => (k === g ? v() : lv(k)); };
const reload = (s: Sim) => { const z = new Sim(1); z.load(JSON.parse(JSON.stringify(s.save()))); return z; };
const build = (s: Sim, id: string) => { const e = s.entw as any; s.treasury = Math.max(s.treasury, 9000); for (const g of ["bretter", "stein", "ziegel", "naegel", "eisen", "kalk", "glas", "werkzeug"]) s.economy.add(g, 900); e.projectVote(id, true); const p = e.projects.find((x: any) => x.id === id); if (p) { p.miss = {}; e.finishProject(p); } return p; };
/** jump to a day of the year, at an hour, without living through the time between */
const day = (s: Sim, doy: number, h = 0) => { const d = s.dayAbs(), y = Math.floor(d / 360) + (d % 360 >= doy ? 1 : 0); s.T = (y * 360 + doy) * 1440 + h * 60; (s as any).lastDay = s.dayAbs(); };
const town = (s: Sim) => { s.nachbarn.towns.push({ id: "t1", name: "Testing", side: "east", days: 2, cheap: "korn", dear: "tuch", base: "korn", until: 1e9, stance: 0.2, since: 0, trades: 0, people: [], asked: {} } as any); };
const told = (s: Sim, n: number) => s.chronicle.length > n;
const s = new Sim(9); s.initFresh(); run(s, 60); const k = s.post as any; let open = 0; gate(s, "mail", () => open); const e0 = s.entw as any; ok(e0.waitsFor("posthaus") !== undefined, "no post house without a neighbour town"); town(s); ok(e0.waitsFor("posthaus") === undefined && !!build(s, "posthaus") && !!k.house(), "a post house"); k.daily(); ok(!!k.rider, `rider: ${k.rider}`);
for (const a of s.living()) a.coins += 50; let w = 0; run(s, 144 * 40, () => { w += s.living().some((a) => a.task?.kind === "brief") ? 1 : 0; }); ok(w > 0 && k.sent > 0, `${k.sent} letters sent`); ok(k.came > 0, `${k.came} answers`); ok(k.lost === 0 && k.opened === 0, "nothing is lost or opened before the gate opens"); const f = Object.keys(k.friends)[0]!; ok(k.notes(s.agents.get(f)).length === 1, "pen friends show in the person panel");
open = 1; const id = s.living().find((a) => s.age(a) > 20)!.info.id; for (let i = 0; i < 400 && (!k.lost || !k.opened); i++) k.arrive({ town: "t1", name: "Testing", from: 0, back: 0, bag: [{ by: id, to: "Rowan", town: "t1", day: 0 }] }); ok(k.lost > 0 && k.opened > 0, "afterwards letters get lost and read by others"); s.treasury = 500; s.drama.extMotions.post_siegel!.apply({} as any, true); ok(k.seals && s.treasury === 450, "the council pays for seals");
const z = reload(s); ok(z.post.sent === k.sent && z.post.seals && z.post.rider === k.rider, "saved and loaded"); run(z, 144 * 2); k.box = [{ by: id, to: "Rowan", town: "t1", day: 0 }]; k.ride = undefined; const l0 = k.lost; s.god("lost_mail"); ok(k.lost === l0 + 1 && !k.box.length, "god mode: a lost bag"); const m = s.treasury; s.god("good_news"); ok(s.treasury === m + 25, "good news with coins"); const e = new Sim(3); e.initFresh(); const n = e.chronicle.length; e.god("lost_mail"); e.god("good_news"); ok(told(e, n), "both events run in a new village");
log(fails ? `${fails} FAILED` : "all ok"); process.exit(fails ? 1 : 0);
