// Checks day sheets and diaries (server/alltag.ts): what is written, who writes, limits, what is saved, and that nothing in the village changes.
// Usage: bun run tools/diary-check.ts
import "../server/config.ts";
import { Sim } from "../server/sim.ts";
import { ALLTAG } from "../server/alltag.ts";
import { page } from "../client/alltag-page.ts";
const log = console.log; console.log = () => {};
let fails = 0, c = Date.now(); const ok = (x: boolean, what: string) => { log(`  ${x ? "ok" : "FAIL"}: ${what}`); if (!x) fails++; };
const run = (s: Sim, steps: number) => { for (let i = 0; i < steps; i++) { s.advance(10, c += 1000); s.outbox.length = 0; } };
const s = new Sim(31); s.initFresh(); run(s, 144 * 11 + 90); const A = s.living(), D = s.alltag, books = (D as any).books;
const big = A.filter((a) => s.age(a) >= ALLTAG.writes), V = big.map((a) => D.view(a.info.id)!); ok(V.filter((v) => v.today.length >= 3 && v.before.length >= 3).length > big.length * 0.8, "everybody has a day sheet for today and yesterday");
ok(V.every((v) => v.today.every((l, i, L) => l.m >= 0 && l.m < 1440 && l.what.length > 2 && (!i || l.m >= L[i - 1]!.m))), "in order, every line says what"); ok(V.filter((v) => v.diary.length >= 5).length > big.length * 0.8 && V.every((v) => v.diary.length <= ALLTAG.keep), "a page every evening, only the last ones are kept"); ok(V.every((v) => v.diary.every((p) => p.text.length > 10 && p.text.length < 900 && !/undefined|NaN|\[object/.test(p.text))), "readable pages"); ok(new Set(V.map((v) => v.diary[0]?.text)).size > big.length * 0.8, "and everybody writes something of their own");
const baby = A.find((a) => s.age(a) < ALLTAG.writes); ok(!baby || !D.view(baby.info.id)!.writes && !books[baby.info.id], "small children do not write"); ok(D.view("nobody") === null && D.view("constructor") === null, "unknown people have none"); ok(page(V[0]!).includes("<h4>") && !page({ ...V[0]!, diary: [{ year: 1, day: 1, text: "<img src=x>" }] }).includes("<img"), "the page is drawn, text stays text");
ok(Object.keys((D.save() as any).books).length <= big.length, "saved"); (D as any).read = { [big[0]!.info.id]: s.dayAbs() }; const sv = JSON.parse(JSON.stringify(s.save())); ok(Object.keys(sv.alltag.books).length === 1, "only the diaries somebody reads go into the save"); const z = new Sim(1); z.load(sv); ok(z.alltag.view(big[0]!.info.id)!.diary.length > 0, "and are there after loading"); delete sv.alltag; const y = new Sim(1); y.load(sv); ok(y.alltag.view(big[0]!.info.id)!.diary.length === 0, "older saves load");
const p = new Sim(8), q = new Sim(8); p.initFresh(); q.initFresh(); q.alltag.daily = () => {}; q.alltag.began = () => {}; run(p, 144 * 4); run(q, 144 * 4); ok(JSON.stringify(p.living().map((a) => [a.x, a.coins, a.mood])) === JSON.stringify(q.living().map((a) => [a.x, a.coins, a.mood])), "a village with diaries lives exactly like one without");
log(fails ? `${fails} FAILED` : "all ok"); process.exit(fails ? 1 : 0);
