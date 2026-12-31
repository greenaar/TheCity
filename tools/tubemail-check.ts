// Checks for the tube mail: the tubes, the capsules, the jam and the love letter behind their gate, the brush, houses that vanish, and the save (server/rohrpost.ts).
// Usage: bun run tools/tubemail-check.ts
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
const fresh = (a: any, b: any) => { const e = new Sim(3); e.initFresh(); const n = e.chronicle.length; e.god(a); e.god(b); ok(e.chronicle.length >= n + 2, "both events run in a new village"); return e; };
/** people, however many there are: the check looks at rules, not at growth */
const people = (s: Sim, n: number) => { s.reife.people = () => n; };
/** a dry workday at an hour */
const workday = (s: Sim, h: number) => { let d = s.dayAbs(); s.T = d * 1440 + h * 60; while (s.isSunday()) s.T = ++d * 1440 + h * 60; (s as any).lastDay = s.dayAbs(); s.stormUntil = 0; s.festivalUntil = 0; };
import { ROHR } from "../server/rohrpost.ts";
const idle = (s: Sim, x = 0, y = 0) => { for (const a of s.living()) { if (a.inside?.startsWith("@")) continue; if (a.convId !== undefined) s.endConv(a.convId); a.task = undefined; a.inside = undefined; a.needs.energy = 1; a.needs.hunger = 0.1; if (x) { a.x = x + 0.5; a.y = y + 0.5; } } s.krank.healAll(); };

const s = new Sim(7); s.initFresh(); run(s, 3); people(s, 320); build(s, "maschinenhaus"); const p = build(s, "rohrpost"), f = s.rohrpost as any, b = f.house(); ok(!!p && !!b, "the central office stands"); let lv = 0; gate(s, "tubejam", () => lv); workday(s, 6); f.daily(); const w = s.agents.get(f.who)!; ok(!!w && f.to.length === 1, "somebody minds it, and the first tube is laid"); f.daily(); ok(f.to.length === 1, "one at a time");
for (let i = 0; i < 12; i++) { f.next = 0; f.daily(); } ok(f.to.length >= 2 && f.to.length <= ROHR.most && new Set(f.to).size === f.to.length, `${f.to.length} buildings have one`); ok(f.to.every((id: string) => { const h = s.bById.get(id)!; return Math.hypot(h.x - b.x, h.y - b.y) < ROHR.reach; }), "none too far away"); ok(f.sent > 0 && f.mods()[0].handel > 1, `${f.sent} capsules, and trade is quicker`); ok(!f.stuck && !f.letters, "gate closed: every capsule arrives");
workday(s, 11); idle(s, b.door.x, b.door.y); f.freeTime(w); ok(w.task?.kind === "rohrpost" && f.view().on, "the office is open"); const a = s.living().find((x) => x !== w && s.age(x) > 16 && !s.entw.isVisitor(x) && !x.inside?.startsWith("@"))!; a.coins = 20; for (let i = 0; i < 3000 && !a.task; i++) f.freeTime(a); ok(a.task?.kind === "rohrsenden", "somebody sends a letter"); const n = f.sent; a.task!.onDone!(a); ok(f.sent === n + 1 && a.coins === 19, "for a coin");
lv = 1; ok(f.jam() && !!f.stuck && f.jams === 1 && s.drama.hasMotion("rohr_buerste"), `gate open: something is stuck on the way to ${f.view().at}`); ok(!f.view().on && !f.mods().length, "nothing moves"); w.task = undefined; w.inside = undefined; f.freeTime(w); ok((w.task as any)?.kind === "rohrklopfen", "somebody knocks on the tube"); { const z = reload(s).rohrpost as any; ok(z.stuck?.i === f.stuck.i && z.to.length === f.to.length, "saved and loaded"); } s.T = f.stuck.until * 1440 + 360; f.daily(); ok(!f.stuck || f.jams > 1, "days later it is free");
f.stuck = undefined; ok(f.letter() && f.letters === 1, "or a love letter arrives in the town hall"); s.treasury = 800; s.drama.extMotions.rohr_buerste!.apply({} as any, true); ok(f.brush && s.treasury === 800 - ROHR.cost, "the council buys a brush on a long rope");
{ const id = f.to[0], k = f.to.length; f.jam(); f.stuck.i = 0; f.next = 1e9; f.last = 1e9; s.buildings = s.buildings.filter((x) => x.id !== id); s.indexWorld(); f.daily(); ok(f.to.length === k - 1 && !f.stuck, "a house that is gone takes its tube along"); }
fresh("capsule_stuck", "express_day");
log(fails ? `${fails} FAILED` : "all ok"); process.exit(fails ? 1 : 0);
