// Checks for the beavers: they settle by the river, the pond grows, trees fall, the council's two votes, the flood behind the gate, and the save (server/biber.ts).
// Usage: bun run tools/beaver-check.ts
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
/** the next day that fits, at an hour */
const at = (s: Sim, h: number, fits = (_d: number) => true) => { let d = s.dayAbs() + 1; while (!fits(d)) d++; s.T = d * 1440 + h * 60; (s as any).lastDay = d; };
const town = (s: Sim) => { s.nachbarn.towns.push({ id: "t1", name: "Testing", side: "east", days: 2, cheap: "korn", dear: "tuch", base: "korn", until: 1e9, stance: 0.2, since: 0, trades: 0, people: [], asked: {} } as any); };
const kinds = (s: Sim, steps: number) => { const seen = new Set<string>(); run(s, steps, () => { for (const a of s.living()) if (a.task && a.phase === "do") seen.add(a.task.kind); }); return seen; };
/** some days at the same hour, until somebody does it */
const does = (s: Sim, kind: string, h: number, steps = 60, fits?: (d: number) => boolean) => { for (let i = 0; i < 7; i++) { at(s, h, fits); if (kinds(s, steps).has(kind)) return true; } return false; };
const pass = (s: Sim, id: string, yes = true) => { s.treasury = 900; return (s.drama as any).extMotions[id].apply({}, yes) as string; };
const nextDays = (s: Sim, m: any, n: number, each?: () => void) => { for (let i = 0; i < n; i++) { s.T += 1440; m.daily(); each?.(); } };
const fresh = (a: any, b: any) => { const e = new Sim(3); e.initFresh(); const n = e.chronicle.length; e.god(a); e.god(b); ok(e.chronicle.length >= n + 2, "both events run in a new village"); return e; };
const s = new Sim(9); s.initFresh(); run(s, 60); let open = 0;
gate(s, "beaverpond", () => open); const k = s.biber as any; k.daily(); ok(!k.den, "not in a new, small village"); const heads = s.reife.people.bind(s.reife); s.reife.people = () => 60; day(s, 60); for (let i = 0; i < 400 && !k.den; i++) { s.T += 1440; if (s.season() !== "winter") k.daily(); } ok(!!k.den, "a family settles"); day(s, 60);
const o = k.den, near = Math.min(...s.tiles.river.map((p) => Math.hypot(p.x - o.x - 1.5, p.y - o.y - 1))); ok(near < 6, `beside the river (${near.toFixed(1)} tiles)`); const stumps = () => s.map.props.filter((p) => p.kind === "stump").length, n0 = stumps(); nextDays(s, k, 45); ok(k.den.pct === 100, "the pond is full"); ok(k.den.trees > 0 && stumps() >= n0 + k.den.trees, `trees felled: ${k.den.trees}`); ok(k.den.trees <= 7, "not all of them");
ok(s.drama.hasMotion("biber_frage"), "the council talks about them"); ok(k.wade((o.y + 1) * s.map.width + o.x + 1) > 3 && k.wade((o.y + 6) * s.map.width + o.x + 1) === 0, "nobody walks through the pond"); ok(!s.buildings.some((b) => b.x < o.x + 4 && b.x + b.w > o.x && b.y < o.y + 3 && b.y + b.h > o.y), "no building in the pond");
ok(k.mods().length === 1, "more fish"); const r0 = k.r.chance.bind(k.r); let seen = false; k.r.chance = () => true; for (let i = 0; i < 5 && !seen; i++) { at(s, 17); seen = kinds(s, 30).has("biber"); } k.r.chance = r0; ok(seen, "people go to look at them"); day(s, 90);
ok(!k.floods, "gate shut: the gardens stay dry"); open = 1; for (let i = 0; i < 4000 && !k.floods; i++) { s.T += 1440; k.last = -999; if (s.season() !== "winter") k.daily(); } ok(k.floods > 0, "gate open: the pond reaches the gardens"); ok(s.drama.hasMotion("biber_rohr"), "the council talks about a pipe"); pass(s, "biber_rohr"); ok(k.pipe, "a pipe in the dam");
const z = reload(s); ok(z.biber.pipe && z.biber.den?.x === k.den.x && z.biber.floods === k.floods, "saved and loaded"); const before = { ...k.den }; pass(s, "biber_frage", false); pass(s, "biber_umzug"); ok(k.moved === 1 ? k.den.x !== before.x || k.den.y !== before.y : k.opened === 1, k.moved ? "carried to a quieter place" : "no quieter place: the dam is opened"); k.opened = 0; pass(s, "biber_umzug", false); ok(k.den?.pct === 10, "the dam is opened, and they mend it"); pass(s, "biber_umzug", false); ok(!k.den && !k.view(), "after the second time they leave"); nextDays(s, k, 60); ok(!k.den, "and do not come back at once"); s.reife.people = heads;
const e = fresh("beaver_flood", "beaver_family"); ok(!!e.biber.den, "god mode brings a family"); e.god("beaver_family"); ok(e.biber.den!.n === 4, "and more of them");
log(fails ? `${fails} FAILED` : "all ok"); process.exit(fails ? 1 : 0);
