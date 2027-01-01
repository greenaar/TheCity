// Check of the chronicler (server/chronist.ts): wordings change, quarrels are about something, nothing here changes what happens.
//   bun tools/chronicle-check.ts
import "../server/config.ts";
import { Sim } from "../server/sim.ts";
import { C } from "../server/text/chronist.ts";
let bad = 0; const log = console.log; console.log = () => {};
const ok = (n: string, v: boolean, i = "") => { if (!v) bad++; log(`${v ? "ok  " : "FAIL"} ${n}${i ? " – " + i : ""}`); };
const village = () => { const s = new Sim(5); s.initFresh(); let c = 1; while (s.dayAbs() < 2) s.advance(10, (c += 1000)); return s; };
const s = village() as any, W = " over the hens";
// --- every list: distinct, complete, with the names in it
const N = ["Ann Ashby", "Ben Birch", "Cid Cole"] as const, lists: [string, string[], string[]][] = [];
const two = [N[0], N[1]], three = [N[0], N[1], N[2]];
for (const [k, L, names] of [
  ["rub", C.rub(N[0], N[1], W), two], ["inVain", C.inVain(N[2], N[0], N[1], W), three], ["calmed", C.calmed(N[2], N[0], N[1], W), three], ["fellOut", C.fellOut(N[0], N[1], W), two], ["slight", C.slight(N[0], N[1], W), two], ["feud", C.feud(N[0], N[1], W), two], ["feudAgain", C.feudAgain(N[0], N[1], W), two],
  ["brawl", C.brawl(N[0], N[1], N[1], "X", "", W), two], ["incident", C.incident(N[0], N[1], W), two], ["trial", C.trial(N[0], N[1], "SUM", 1, W), [...two, "SUM", W.trim()]], ["trialAgain", C.trial(N[0], N[1], "SUM", 2, W), [...two, "SUM", W.trim(), "2"]], ["peace", C.peace, []], ["worse", C.worse, []], ["apart", C.apart(40), ["40"]], ["noPeace", C.noPeace(N[2], N[0], N[1], W), three], ["argue", C.argue(N[0], N[1], "PLACE", "TOPIC"), [...two, "PLACE", "TOPIC"]], ["confront", C.confront(N[0], N[1]), two],
  ["slander", C.slander(N[0], N[2], N[1]), three], ["madeUp", C.madeUp(N[0], N[1]), two], ["master", C.master(N[0], "TITLE", N[1]), [...two, "TITLE"]], ["exposed", C.exposed(N[0], N[1], N[2]), three], ["envy", C.envy(N[0], N[1]), two], ["friends", C.friends(N[0], N[1]), two], ["happy", C.happy(N[0]), [N[0]]],
  ["heal", C.heal(N[0], N[1]), two], ["alms", C.alms(N[0], N[1], "SUM"), [...two, "SUM"]], ["donate", C.donate(N[0], "SUM"), [N[0], "SUM"]], ["night", C.night(N[0], N[1]), two], ["affair", C.affair(N[0], N[1], N[2]), three], ["inn", C.inn("INN", 17), ["INN", "17"]], ["counsel", C.counsel(N[0], N[1]), [N[0]]], ["birth", C.birth(N[0], N[1], N[2]), three],
] as [string, string[], string[]][]) lists.push([k, L, names]);
const lost = lists.flatMap(([k, L, n]) => L.flatMap((t, i) => n.filter((x) => !t.includes(x)).map((x) => `${k}[${i}] without ${x}`)));
ok("every wording names everybody", !lost.length, lost.slice(0, 6).join("; "));
ok("no wording twice, at least three of each", lists.every(([, L]) => L.length >= 3 && L.length <= 25 && new Set(L).size === L.length), `${lists.length} lists, ${lists.reduce((n, l) => n + l[1].length, 0)} wordings`);
const messy = lists.flatMap(([k, L]) => L.filter((t) => /undefined|\s{2}|\s[.,:]|\.\.(?!\.)/.test(t) || !/[.!?”“"]$/.test(t)).map((t) => `${k}: ${t}`)); ok("clean sentences", !messy.length, messy.slice(0, 3).join(" | "));
const causes = [C.cause.home, C.cause.near, C.cause.trade, C.cause.kin, C.cause.age, C.cause.any, ...Object.values(C.cause.job)].flat(); ok("every reason joins on to a sentence", causes.every((w) => /^ \S/.test(w) && !/[.!?]$/.test(w)) && new Set(causes).size === causes.length, `${causes.length} reasons`);
ok("a bare noun becomes a reason, a reason stays one", /^ \S/.test(s.chronist.because("X")) && s.chronist.because(W) === W && s.chronist.because(s.chronist.because("X")) === s.chronist.because("X"));
for (const k of ["friends", "inn", "counsel"] as const) { const L = lists.find((l) => l[0] === k)![1].slice(1); ok(`everyday news stays out of the quarterly report: ${k}`, L.every((t) => C.routineRe.test(t)), L.filter((t) => !C.routineRe.test(t)).join(" | ")); }
// --- the chronicler
const L10 = C.rub(N[0], N[1], W), said = Array.from({ length: L10.length * 3 }, () => s.chronist.say("test", L10));
ok("all wordings come before one comes again", [0, 1, 2].every((i) => new Set(said.slice(i * L10.length, (i + 1) * L10.length)).size === L10.length)); ok("never the same twice in a row", said.every((t, i) => !i || t !== said[i - 1]));
const t1 = new Sim(1) as any; t1.load(JSON.parse(JSON.stringify(s.save()))); ok("what has been used is saved", JSON.stringify(t1.chronist.save()) === JSON.stringify(s.chronist.save())); { const o = JSON.parse(JSON.stringify(s.save())); delete o.chronist; const t2 = new Sim(1) as any; t2.load(o); ok("an old save loads", t2.chronist.say("x", ["a", "b"]).length === 1); }
{ const r = s.rng.state; s.chronist.say("q", L10); s.chronist.cause(s.living()[0], s.living()[1]); ok("takes nothing from the village's dice", s.rng.state === r); }
// --- quarrels
const G = s.living().filter((a: any) => s.age(a) >= 18), seen = new Set<string>(); let none = 0, day = 0;
for (let i = 0; i < 60; i++) { const a = G[i % G.length], b = G[(i * 7 + 3) % G.length]; if (a === b) continue; const k = s.pair(a, b); delete s.drama.feuds[k]; s.drama.onDispute(a, b, 0.01); const w = s.drama.feuds[k]?.why; if (w) seen.add(w); else none++; }
ok("a quarrel is always about something", none === 0 && seen.size >= 15, `${seen.size} different reasons`);
const [a, b] = G as [any, any], k = s.pair(a, b); delete s.drama.feuds[k]; s.drama.onDispute(a, b, 0.05); const why = s.drama.feuds[k].why; s.drama.onDispute(a, b, 0.05); ok("the reason stays the same while it lasts", s.drama.feuds[k].why === why, why);
s.chronik.enabled = false; // this is about the wording: the filter against too much of the same may drop all six
const told: string[] = []; let about = 0; for (let n = 1; n < 7 && !about; n++) { const q = G[n] as any, p = s.pair(a, q), from = s.nextChron; if (q === a) continue; if (q !== b) delete s.drama.feuds[p]; for (let i = 0; i < 12 && (s.drama.feuds[p]?.st ?? 0) < 2; i++) { s.storyCount = 0; s.storyCat.clear(); s.storyCool.clear(); s.drama.onDispute(a, q, i ? 3 : 0.05); } const w = s.drama.feuds[p]?.why?.trim(), L = s.chronicle.filter((e: any) => e.id >= from && e.kind === "conflict").map((e: any) => e.text); told.push(...L); if (w && L.some((t: string) => t.includes(w))) about++; } ok("the chronicle says what it is about", about > 0, told.slice(0, 2).join(" | ")); s.chronik.enabled = true;
s.drama.feuds[k].why = "X"; s.drama.dailyFeuds(); ok("a reason from an old save is put right", !s.drama.feuds[k] || s.drama.feuds[k].why.startsWith(" "));
// --- the language model lets many conversations end in a quarrel: that must not put the whole village before the court
{ const v = village() as any; let c = 1e9; v.reife.people = () => 70; const A = v.living().filter((x: any) => v.age(x) >= 16), st = () => v.drama.stats ?? {}, t0 = st().courts ?? 0; let talks = 0; for (let d = 0; d < 25; d++) { for (let i = 0; i < 24; i++) { const x = A[(d * 11 + i * 5) % A.length], y = A[(d * 3 + i * 7 + 1) % A.length]; if (x === y) continue; talks++; v.dialogueOutcome(x, y, { topic: ["faith", "food", "discovery", "work"][i % 4], outcome: "streit", persuade: 0.4, lines: [] }); } const until = v.dayAbs() + 1; while (v.dayAbs() < until) { v.advance(10, (c += 1000)); v.outbox.length = 0; } }
  const n = (st().courts ?? 0) - t0, F = Object.values(v.drama.feuds) as any[]; ok("quarrelsome conversations do not end in court by the dozen", n <= 4 && F.filter((f) => f.st >= 2).length < A.length / 3, `${talks} quarrels in 25 days, ${n} trials, ${F.filter((f) => f.st >= 2).length} open feuds among ${A.length}`); }
// --- building gets its turn in a council that always has something urgent
const D = s.drama; D.agenda = []; D.councils = [{ day: 0, kind: "ext", urgent: true }, { day: 1, kind: "ext", urgent: true }]; s.treasury = 50000; for (const [ext, prio] of [["entw_projekt", 3], ["a", 6], ["b", 6], ["c", 5], ["d", 5], ["e", 4]] as const) D.ask({ kind: "ext", ext, prio });
ok("a question about building is not pushed off the agenda", D.agenda.length === 5 && D.agenda.some((q: any) => q.ext === "entw_projekt")); ok("a full chest gives it its turn", D.buildingTurn() >= 0); D.councils.push({ day: s.dayAbs() - 2, kind: "ext", work: true }); ok("then others are heard first", D.buildingTurn() < 0); const today = s.dayAbs(); D.councils = [{ day: today - 10, kind: "ext", work: true }]; s.treasury = 200; ok("with little money it takes longer", D.buildingTurn() < 0);
log(bad ? `\n${bad} FAILED` : "\nall ok"); process.exit(bad ? 1 : 0);
