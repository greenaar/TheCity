// Check of conversations and decisions without a language model (server/gespraech.ts): connected lines, all placeholders filled, variety, reasons for setting out, report.
//   bun tools/talk-check.ts [show]
import "../server/config.ts";
import { Sim } from "../server/sim.ts";
import { TALK, type AimKind } from "../server/gespraech.ts";
import { T } from "../server/text/gespraech.ts";
let bad = 0; const log = console.log; console.log = () => {};
const ok = (n: string, v: boolean, i = "") => { if (!v) bad++; log(`${v ? "ok  " : "FAIL"} ${n}${i ? " – " + i : ""}`); };
const s = new Sim(5) as any; s.initFresh(); let c = 1;
// --- the lines themselves
const all: string[] = []; const walk = (x: unknown) => { if (typeof x === "string") all.push(x); else if (x && typeof x === "object") Object.values(x).forEach(walk); }; walk(T);
ok("many different lines", new Set(all).size > 380 && new Set(all).size === all.length, `${all.length} lines, ${all.length - new Set(all).size} twice`);
ok("only known placeholders, no empty lines", all.every((x) => x.length > 1 && !/\{(?![LTN]\})/.test(x)));
// --- days of village life
const G = s.gespraech, scripts: any[] = [], script = G.script.bind(G); G.script = (a: any, b: any, p: any, aim: any) => { const x = script(a, b, p, aim); if (x) scripts.push({ x, a, b, aim, topic: p.topic }); return x; };
let settled = 0; const settle = G.settle.bind(G), kinds = new Set<string>(); G.settle = (a: any, b: any, aim: any) => { settled++; kinds.add(aim.kind); settle(a, b, aim); };
const why = new Set<string>(); let acts = 0; while (s.dayAbs() < 12) { s.advance(5, (c += 6000)); if (++acts % 6 === 0) for (const a of s.living()) if (a.task && / \(.+\)$/.test(a.task.intentWalk)) why.add(a.task.intentWalk); }
const L = scripts.flatMap((q) => q.x.lines.map((l: any) => l.text));
if (process.argv[2] === "show") for (const q of scripts.slice(-26)) log(`\n[${q.aim ? "aim " + q.aim.kind : q.x.topic} · ${q.x.outcome}]\n` + q.x.lines.map((l: any) => `  ${s.first(l.who === "a" ? q.a : q.b)}: ${l.text}`).join("\n"));
ok("people talk in whole conversations", scripts.length > 60, `${scripts.length} in 12 days`);
ok("two to eight lines, both have their say", scripts.every((q) => q.x.lines.length >= 2 && q.x.lines.length <= 8 && new Set(q.x.lines.map((l: any) => l.who)).size === 2), `${Math.min(...scripts.map((q) => q.x.lines.length))}–${Math.max(...scripts.map((q) => q.x.lines.length))}`);
const mix = scripts.filter((q) => q.x.lines.some((l: any, i: number) => i > 0 && l.who === q.x.lines[i - 1].who)).length; ok("one answers the other", mix < scripts.length * 0.6, `${mix} with two lines in a row`);
ok("nothing left unfilled", L.every((t) => !/[{}]|undefined/.test(t)), L.find((t) => /[{}]|undefined/.test(t)) ?? "");
const count = new Map<string, number>(); for (const t of L) count.set(t, (count.get(t) ?? 0) + 1); ok("hardly anything is repeated", count.size > L.length * 0.18 && [...count.values()].sort((p, q) => q - p)[0]! < L.length * 0.02, `${count.size} different of ${L.length}`);
ok("many subjects", Object.keys(G.said).length >= 10, Object.entries(G.said).map(([k, n]) => `${k} ${n}`).join(", "));
const out = (o: string) => scripts.filter((q) => q.x.outcome === o).length; ok("agreement, quarrels and comfort", out("einigung") > 0 && out("streit") > 0 && out("streit") < scripts.length * 0.3, `agreed ${out("einigung")}, quarrel ${out("streit")}, comfort ${out("trost")}, open ${out("neutral")}`);
ok("somebody sets out to see somebody", settled >= 5 && kinds.size >= 2, `${settled} arrived: ${[...kinds].join(", ")}`); ok("reasons are given", why.size >= 2, [...why].slice(0, 3).join("; "));
// --- every reason to set out does what it says
const P = s.living().filter((x: any) => s.age(x) >= 18 && !x.inside?.startsWith("@")), [a, b] = P; const rel = () => [a.rel[b.info.id] ?? 0, b.rel[a.info.id] ?? 0];
for (const k of ["peace", "visit", "help", "learn", "meet", "family"] as AimKind[]) { a.rel[b.info.id] = b.rel[a.info.id] = k === "peace" ? -0.6 : 0; a.coins = 60; b.coins = 0; const [x, y] = rel(), sk = s.life.ensure(a).skill = 0.2; settle(a, b, { kind: k, to: b.info.id, until: 0, asked: true });
  ok(`${k}: it brings the two closer`, rel()[1]! > y! && (k !== "help" || b.coins > 0) && (k !== "learn" || s.life.ensure(a).skill > sk) && (k === "help" || k === "learn" || rel()[0]! > x!), rel().map((v) => v.toFixed(2)).join(" / ")); }
{ a.rel[b.info.id] = b.rel[a.info.id] = -0.6; settle(a, b, { kind: "peace", to: b.info.id, until: 0, asked: false }); ok("refused: hardly anything changes", rel()[0] === -0.6 && rel()[1]! < -0.5); }
// --- decisions by character
{ const N = 200, go = (g: number) => { let n = 0; a.beliefs.Glaube = g; const f = s.faithChoice; s.faithChoice = (_: any, k: string) => { if (k === "church") n++; }; for (let i = 0; i < N; i++) G.faith(a); s.faithChoice = f; return n / N; }; const pious = go(0.9), not = go(-0.9); ok("a restless conscience goes where it believes", pious > not + 0.3, `church ${pious} / ${not}`); }
{ let yes = 0, n = 0; const f = s.reactToStranger; s.reactToStranger = (_: any, __: any, h: boolean) => { n++; if (h) yes++; }; for (const x of P) x.beliefs.Fremde = 0.9; for (let i = 0; i < 40; i++) G.stranger(a); const open = yes / n; yes = n = 0; for (const x of P) x.beliefs.Fremde = -0.9; for (let i = 0; i < 40; i++) G.stranger(a); s.reactToStranger = f; ok("strangers are met as people believe", open > yes / n + 0.3, `${open.toFixed(2)} / ${(yes / n).toFixed(2)}`); }
{ s.food = 1; const f = s.share; let n = 0; s.share = () => { n++; }; for (const x of P) { x.needs.hunger = 0.7; x.coins = 0; } for (const x of P.slice(0, 5)) { x.needs.hunger = 0.1; x.coins = 60; x.info.conscience = 1; x.beliefs.Teilen = 0.9; } for (let i = 0; i < 20; i++) G.sharing(); const kind = n; n = 0; for (const x of P) { x.info.conscience = 0; x.beliefs.Teilen = -0.9; } for (let i = 0; i < 20; i++) G.sharing(); s.share = f; ok("in need the kind ones share, the others do not", kind > 10 && n === 0, `${kind} / ${n}`); }
// --- the model is asked first; when it has nothing, the rules write
{ let asked = 0; s.ai = { dialogue: (_: any, __: any, ___: any, ____: any, _____: any, own: () => void) => { asked++; own(); return true; }, leisure: () => false, faith: () => false, thinks: false, daily() {}, believe: () => false }; const n = scripts.length, [x, y] = P.slice(5, 7); s.endConv(x.convId ?? -1); s.endConv(y.convId ?? -1); s.festivalUntil = 0; let k = 0; while (scripts.length === n && k++ < 20) { s.startConv(x, y); s.endConv(x.convId); } ok("stands in for a model that is down", asked > 0 && scripts.length > n); s.ai = undefined; }
const d = JSON.parse(JSON.stringify(G.save())), G2 = new (G.constructor)(s); G2.load(d); ok("saved and loaded", JSON.stringify(G2.save()) === JSON.stringify(d));
const talk = G.talk(); ok("the season report hears what was talked about", talk.length === 6 && talk.every((x: any) => x.n > 0 && x.was && !/[{}]/.test(x.example ?? "")), talk.map((x: any) => `${x.term} ${x.n}`).join(", ")); ok("and starts counting anew", !Object.keys(G.said).length);
log(bad ? `${bad} failed` : "all ok"); process.exit(bad ? 1 : 0);
