// Checks for the vet: the practice, patients, the herds, the animals that go home with the wrong people behind their gate, the ribbons, and the save (server/tierarzt.ts).
// Usage: bun run tools/vet-check.ts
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
import { VET, PATIENTS } from "../server/tierarzt.ts";
import { T } from "../server/text/tierarzt.ts";
const idle = (s: Sim, x = 0, y = 0) => { for (const a of s.living()) { if (a.inside?.startsWith("@")) continue; if (a.convId !== undefined) s.endConv(a.convId); a.task = undefined; a.inside = undefined; a.needs.energy = 1; a.needs.hunger = 0.1; if (x) { a.x = x + 0.5; a.y = y + 0.5; } } s.krank.healAll(); };

const s = new Sim(7); s.initFresh(); run(s, 3); people(s, 150); const p = build(s, "tierarztpraxis"), f = s.tierarzt as any, b = f.house(); ok(!!p && !!b, "the practice stands"); ok(T.animal.length === PATIENTS, "every patient has a name"); let lv = 0; gate(s, "mixup", () => lv);
workday(s, 7); f.daily(); const w = s.agents.get(f.who)!; ok(!!w && s.age(w) >= 22, "somebody becomes the vet"); ok(f.list.length >= 1 && f.list.length <= VET.most && f.view().cured === 0, `${f.list.length} patients today`); ok(f.mods()[0].vieh === VET.herd, "the herds stay healthier");
const L = s.living().filter((x) => x !== w && s.age(x) > 16 && !s.entw.isVisitor(x) && !x.inside?.startsWith("@")).slice(0, 4); f.list = [0, 3, 1, 8].map((k, i) => ({ k, id: L[i]!.info.id })); workday(s, 10); f.day = s.dayAbs(); idle(s, b.door.x, b.door.y); f.freeTime(w); ok(w.task?.kind === "tierarzt", "the vet is at work");
for (const a of L) { a.coins = 20; for (let i = 0; i < 100 && !a.task; i++) f.freeTime(a); } ok(L.every((a) => a.task?.kind === "tierbesuch"), "people bring their animals"); for (const a of L) if (a.phase !== "do") s.arrive(a); ok(f.view().wait?.length === 4 && f.view().left === 4, "the waiting room is full"); for (const a of L) { a.task!.onDone!(a); a.task = undefined; } ok(f.cured === 4 && L.every((a) => a.coins === 20 - VET.price) && f.view().left === 0, "all are treated, and pay"); ok(!f.swap, "gate closed: every animal goes home with its own people");
lv = 1; f.list.forEach((q: any) => (q.done = true)); ok(f.mix(f.list) && f.swaps === 1 && !!f.view().swap && s.drama.hasMotion("tier_schleife"), "gate open: two animals go home with the wrong people"); ok(!f.mix(f.list), "but not two pairs at once"); { const z = reload(s).tierarzt as any; ok(!!z.swap && z.cured === 4 && z.who === f.who, "saved and loaded"); } s.T = f.swap.until * 1440 + 360; f.daily(); ok(!f.swap, "some days later they are exchanged, or not");
s.treasury = 400; s.drama.extMotions.tier_schleife!.apply({} as any, true); ok(f.tags && s.treasury === 400 - VET.cost, "the council pays for ribbons with names"); while (!s.isSunday()) s.T += 1440; f.daily(); ok(!f.list.length, "on Sundays the practice is shut");
fresh("wrong_patient", "all_healthy");
log(fails ? `${fails} FAILED` : "all ok"); process.exit(fails ? 1 : 0);
