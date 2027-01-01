// Checks for the paper mill: rags, sheets with a watermark, orders, rag thieves behind the gate, and the save (server/papier.ts).
// Usage: bun run tools/papermill-check.ts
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
gate(s, "rags", () => open); const k = s.papiermuehle as any; ok(!k.view(), "no mill yet"); day(s, 60); ok(!!build(s, "papiermuehle") && !!k.house(), "a paper mill"); const b = k.house()!; ok(Math.min(...s.tiles.river.map((p) => Math.hypot(p.x - b.x - 1, p.y - b.y - 1))) < 14, "near the river"); k.daily(); ok(!!k.who && !!k.mark, `watermark: ${k.mark}`); s.economy.add("holz", 300); nextDays(s, k, 40); ok(k.made > 50 && k.sheets > 0, `${Math.round(k.made)} sheets`); k.sheets = 200; ok(k.mods().length === 1, "school and research have paper"); town(s); nextDays(s, k, 40, () => { k.sheets = Math.max(k.sheets, 150); }); ok(k.sold > 0 && k.earned > 0, `sold: ${k.sold} sheets`);
ok(does(s, "papiermachen", 9), "at the vat"); const r0 = k.r.chance.bind(k.r); k.r.chance = () => true; let rag = false; for (let i = 0; i < 6 && !rag; i++) { k.rags = 2; at(s, 14); rag = kinds(s, 40).has("lumpen"); } k.r.chance = r0; ok(rag, "children collect rags"); day(s, 90);
ok(!k.raids, "gate shut: the washing stays on the line"); open = 1; for (let i = 0; i < 4000 && !k.raids; i++) { s.T += 1440; k.last = -999; k.daily(); } ok(k.raids > 0 && k.view().gone > 0, `gate open: ${k.gone} pieces of washing are missing`); ok(s.drama.hasMotion("papier_lumpen"), "the council talks about rags from outside"); const z = reload(s); ok(z.papiermuehle.mark === k.mark && z.papiermuehle.raids === k.raids && z.papiermuehle.sold === k.sold, "saved and loaded"); pass(s, "papier_lumpen"); ok(k.bought, "rags from outside"); open = 0; nextDays(s, k, 20); ok(k.view().gone === undefined, "the shirts are replaced");
s.god("rag_thieves"); ok(k.gone > 0, "god mode: rag thieves"); s.god("fine_paper"); ok(!k.gone, "fine paper"); const e = fresh("rag_thieves", "fine_paper"); ok(!e.papiermuehle.view(), "no line without a mill");
log(fails ? `${fails} FAILED` : "all ok"); process.exit(fails ? 1 : 0);
