// Checks the newcomers from afar: arrival, language, customs, suspicion and its gate, the vote and the save (server/fremde.ts).
// Usage: bun run tools/newcomers-check.ts
import "../server/config.ts";
import { Sim } from "../server/sim.ts";
const log = console.log; console.log = () => {};
let fails = 0, c = Date.now(); const ok = (x: boolean, what: string) => { log(`  ${x ? "ok" : "FAIL"}: ${what}`); if (!x) fails++; };
const run = (s: Sim, steps: number, each?: () => void) => { for (let i = 0; i < steps; i++) { s.advance(10, c += 1000); s.outbox.length = 0; each?.(); } };
const gate = (s: Sim, g: string, v: () => number) => { const lv = s.reife.level.bind(s.reife); s.reife.level = (k) => (k === g ? v() : lv(k)); };
const reload = (s: Sim) => { const z = new Sim(1); z.load(JSON.parse(JSON.stringify(s.save()))); return z; };
const s = new Sim(9); s.initFresh(); run(s, 60); const f = s.fremde as any; let open = 0; gate(s, "friction", () => open);
const T0 = s.T; s.T = 60 * 1440; for (let i = 0; i < 300; i++) f.daily(); ok(f.members().length === 0 && f.view() === undefined, "a young, small village gets no newcomers"); s.T = T0;
const n = s.living().length, L = f.arrive("veyla"); ok(L.length >= 3 && s.living().length === n + L.length && f.view().folk[0].id === "veyla", `a family of ${L.length} arrives`); ok(L.every((a: any) => f.who[a.info.id].tongue < 0.2) && L.filter((a: any) => s.age(a) >= 18).every((a: any) => a.spouse), "a couple with children, hardly a word of the language");
const a = L[0], kid = L.find((x: any) => s.age(x) < 15); for (let i = 0; i < 150; i++) { s.T += 1440; f.daily(); } ok(f.who[a.info.id].tongue > 0.2 && (!kid || f.who[kid.info.id].tongue > f.who[a.info.id].tongue), "they learn, children faster"); ok(!s.chronicle.some((e) => e.kind === "conflict" && L.some((x: any) => e.text.includes(x.info.name))) && f.accept >= 0.4, "before the gate opens nobody is spiteful");
f.accept = 0.8; s.T = (s.dayAbs() - (s.dayAbs() % 360) + 360 + 350) * 1440 + 5; f.daily(); ok(f.feasts >= 1 && s.festivalUntil > s.T, "the feast of the Veyla is a feast for everybody"); ok(f.mods().some((m: any) => m.vieh > 1), "they know something about animals that nobody here knew");
open = 1; const low = f.accept; f.trouble(); ok(s.chronicle.some((e) => e.kind === "conflict") && f.accept !== low, "suspicion falls on them once the gate is open"); f.accept = 0.1; f.asked = -999; f.daily(); ok(s.drama.hasMotion("fremde_recht"), "the council is asked for the same law for everybody"); s.drama.extMotions.fremde_recht!.apply({} as any, true); ok(f.accept > 0.3, "with it they belong");
const w = L.find((x: any) => x.info.sex === "f"), m = L.find((x: any) => x.info.sex === "m"); s.birth(m, w); const b = s.living().at(-1)!; ok(f.who[b.info.id]?.born === true, "a child born here grows up with both languages"); ok(f.notes(a).length === 1, "it is written in their notes");
const z = reload(s); ok(Object.keys(z.fremde.who).length === Object.keys(f.who).length && z.fremde.feasts === f.feasts, "saved and loaded"); run(z, 144 * 5); const e = new Sim(3); e.initFresh(); e.god("prejudice"); ok(e.fremde.members().length === 0, "prejudice runs without newcomers"); e.god("welcome_feast"); ok(e.fremde.members().length > 0, "the table of welcome brings a family"); e.god("prejudice"); s.god("welcome_feast"); ok(true, "both events run");
log(fails ? `${fails} FAILED` : "all ok"); process.exit(fails ? 1 : 0);
