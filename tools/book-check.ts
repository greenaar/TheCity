// Checks the annals, the printed village book, "while you were away", escaping and the save (server/buch.ts, client/buch.ts).
// Usage: bun run tools/book-check.ts
import "../server/config.ts";
import { Sim } from "../server/sim.ts";
import { T } from "../server/text/buch.ts";
const log = console.log; console.log = () => {};
let fails = 0, c = Date.now(); const ok = (x: boolean, what: string) => { log(`  ${x ? "ok" : "FAIL"}: ${what}`); if (!x) fails++; };
const run = (s: Sim, steps: number, each?: () => void) => { for (let i = 0; i < steps; i++) { s.advance(10, c += 1000); s.outbox.length = 0; each?.(); } };
const s = new Sim(18); s.initFresh(); const b = s.buch as any; run(s, 144 * 3); const T1 = s.T; run(s, 144 * 4);
const a = s.living().find((x) => s.age(x) > 20)!; s.addChron("event", "A <b>bold</b> & strange thing happens to somebody", [a.info.id], 0); const w = s.buch.away(T1, [a.info.id, "nobody"]); ok(w.days === 4 && w.people === s.living().length && w.top.length > 0 && w.top.length <= 8, "what happened since the last visit"); ok(w.follow.length === 1 && w.follow[0]!.news.length > 0, "and to the people somebody follows"); ok(s.buch.away(9e9, []).days === 0 && s.buch.away(-5, []).days >= 6, "odd times do no harm");
for (let q = 1; q <= 5; q++) { s.T = q * 90 * 1440 + 5; if (q === 2) { s.entw.built.schulhaus = 1; s.discovered.push("fruchtfolge"); } s.addChron("festival", `Festival number ${q} is celebrated on the square`, [], 0); s.zeitraffer.daily(); b.daily(); b.daily(); }
ok(b.annals.length === 5 && new Set(b.annals.map((x: any) => x.q)).size === 5, "every season is written down once"); ok(b.annals.some((x: any) => x.built.length && x.laws.length), "with new knowledge and buildings");
s.chronicle.length = 0; const h = s.buch.html(); ok(h.startsWith("<!doctype html>") && h.includes(T.year(1)) && h.includes(T.year(2)) && h.includes("Festival number"), "the book has a chapter for every year, even when the chronicle has forgotten it"); ok(h.includes("<svg") && h.includes(T.families) && h.includes("⚭"), "with maps and family trees"); ok((h.match(/<li>/g) ?? []).length === (h.match(/<\/li>/g) ?? []).length && (h.match(/<section>/g) ?? []).length === (h.match(/<\/section>/g) ?? []).length, "and is well formed");
ok(!h.includes("<b>bold</b>") && !/<script/i.test(h), "text from the village cannot become markup"); ok(h.length < 3_000_000, `its size is fine (${Math.round(h.length / 1000)} kB)`);
const z = new Sim(1); z.load(JSON.parse(JSON.stringify(s.save()))); ok(z.buch.annals.length === 5, "saved and loaded");
(globalThis as any).localStorage ??= { getItem: () => null, setItem() {} }; const { parseWatch, sinceWhen } = await import("../client/buch-merken.ts"); ok(parseWatch("nonsense").length === 0 && parseWatch('[{"id":"a1","name":"X"},3]').length === 1, "a damaged list of followed people counts as empty"); ok(sinceWhen(1000, 1000 + 5 * 1440).away && !sinceWhen(1000, 2000).away && !sinceWhen(90000, 1000).away, "the summary opens after a long absence, not in another village");
log(fails ? `${fails} FAILED` : "all ok"); process.exit(fails ? 1 : 0);
