// Checks quarrels and repeated offences (server/recht.ts): fading, constant contact, family mediation, harder sentences, verdicts and feuds, save.
// Usage: bun run tools/law-check.ts
import "../server/config.ts";
import { Sim } from "../server/sim.ts";
import { RECHT } from "../server/recht.ts";
const log = console.log; console.log = () => {};
let fails = 0; const ok = (x: boolean, what: string) => { log(`  ${x ? "ok" : "FAIL"}: ${what}`); if (!x) fails++; };
const fresh = () => { const s = new Sim(12); s.initFresh(); let c = Date.now(); for (let i = 0; i < 20; i++) { s.advance(10, c += 1000); s.outbox.length = 0; } return s; };
const s = fresh(), R = s.recht as any, D = s.drama as any;
const L = s.living().filter((a) => s.age(a) >= 20 && s.age(a) < 60 && a.info.job !== "priest");
const strangers = (n = 0) => { let i = 0; for (const a of L) for (const b of L) if (a !== b && a.info.id < b.info.id && !s.related(a, b) && a.info.homeId !== b.info.homeId && a.spouse !== b.info.id && i++ === n * 7) return [a, b] as const; throw new Error("nobody"); };
const rel = (a: any, b: any) => (a.rel[b.info.id] + b.rel[a.info.id]) / 2, set = (a: any, b: any, v: number) => { s.setRel(a, b, v); s.setRel(b, a, v); };
const only = () => { for (const a of s.living()) a.rel = {}; D.feuds = {}; R.q = {}; };
const days = (n: number, near: (d: number) => number, k: string) => { for (let i = 0; i < n; i++) { s.T += 1440; const m = near(i); if (m) R.met.set(k, m); R.daily(); s.outbox.length = 0; } };

// ---- out of sight, out of mind
{ const [a, b] = strangers(), k = s.pair(a, b); only(); set(a, b, -0.6); days(1, () => 0, k); const v0 = rel(a, b);
  days(8, () => 0, k); ok(Math.abs(rel(a, b) - v0) < 1e-9, "a few days apart change nothing");
  days(40, () => 0, k); const v1 = rel(a, b); ok(v1 > v0 + 0.1 && v1 < -0.2, `after weeks without meeting the ill will fades slowly (${v0.toFixed(2)} → ${v1.toFixed(2)})`);
  days(150, () => 0, k); ok(rel(a, b) > -0.13 && rel(a, b) <= 0 && !R.q[k], `in the end nothing is left of it, and they do not become friends by that (${rel(a, b).toFixed(2)})`);
  only(); set(a, b, -0.6); D.feuds[k] = { g: 0.5, st: 2, day: 0, fights: 0 }; const g0 = 0.5; days(40, () => 0, k); ok((D.feuds[k]?.g ?? 0) < g0 - 0.25, "a feud cools down as well");
}
// ---- constant contact
{ let worse = 0, sum = 0; for (let q = 0; q < 12; q++) { const [a, b] = strangers(q), k = s.pair(a, b); only(); R.family = () => {}; set(a, b, -0.3); days(60, () => 6, k); if (rel(a, b) < -0.36) worse++; sum += rel(a, b); delete R.family; }
  ok(worse >= 6 && sum / 12 < -0.34, `who gets in each other's way every day hates more (${worse} of 12 pairs, ${(sum / 12).toFixed(2)} on average)`);
  const [a, b] = strangers(), k = s.pair(a, b); only(); R.family = () => {}; set(a, b, -0.3); R.q[k] = { last: s.dayAbs(), heat: 0, apart: s.dayAbs() + 999 }; days(60, () => 6, k); delete R.family; ok(rel(a, b) > -0.31 && s.recht.apart(a, b), "an order to stay apart stops that");
  // the real look at who stands where
  only(); set(a, b, -0.5); R.q = {}; R.daily(); a.inside = b.inside = undefined; a.task = b.task = undefined; b.x = a.x + 1; b.y = a.y; R.nextLook = 0; R.step(); ok(R.met.get(k) === 1, "people standing next to each other count as meeting"); b.x = a.x + 9; R.nextLook = 0; R.step(); ok(R.met.get(k) === 1, "and nine tiles apart they do not"); R.met.clear(); }
// ---- the family steps in
{ let tried = 0, good = 0, bad = 0;
  for (let i = 0; i < 60; i++) { const b1 = L.find((x) => x.spouse && s.agents.get(x.spouse)?.alive)!, sp = s.agents.get(b1.spouse!)!, o = L.find((x) => x !== b1 && x !== sp && !s.related(x, b1) && !s.related(x, sp))!, k = s.pair(b1, o); only(); set(b1, o, -0.5); set(sp, b1, 0.8); set(sp, o, 0.1); D.feuds[k] = { g: 0.4, st: 2, day: 0, fights: 0 }; R.cnt = {}; for (let d = 0; d < 40 && !R.cnt.mediated; d++) days(1, () => 0, k); if (R.cnt.mediated) tried++; if (R.cnt.mediated_ok) { good++; if (D.feuds[k]) bad++; } }
  ok(tried > 50, `a spouse tries to settle a feud (${tried} of 60)`); ok(good > 10 && good < tried, `that works sometimes, not always (${good} of ${tried})`); ok(good > 0 && bad < good, "a success ends the feud");
  const [a, b] = strangers(), k = s.pair(a, b); only(); set(a, b, -0.5); for (const m of s.living()) if (m !== a && m !== b) { s.setRel(m, a, -0.5); s.setRel(m, b, -0.5); } R.cnt = {}; days(40, () => 0, k); ok(!R.cnt.mediated, "nobody mediates between people they cannot stand"); }
// ---- repeated offences
{ const [a, v] = strangers(), J = L.find((x) => x !== a && x !== v)!; only(); D.record = {}; const paid: number[] = [], pil: number[] = [], motions: string[] = []; D.motion = (q: any) => motions.push(q.kind);
  for (let n = 1; n <= 5; n++) { a.coins = 1000; D.timers = []; const k = R.offence(a); R.sentence(a, 10, k, v); paid.push(1000 - a.coins); pil.push(D.timers.filter((t: any) => t.kind === "pranger").length); }
  ok(paid.every((x, i) => !i || x >= paid[i - 1]!) && paid[3]! >= paid[0]! * 3, `every offence costs more (${paid.join(", ")})`); ok(pil.join() === "0,1,2,3,3", `and more mornings in the pillory (${pil.join(", ")})`);
  ok(!motions.length, "a young village banishes nobody"); Object.assign(s.reife, { open: () => true, level: () => 1 }); R.sentence(a, 10, 3, v); ok(!motions.length, "not at the third offence either"); R.sentence(a, 10, 4, v); ok(motions.join() === "banish", "a grown one votes on it at the fourth");
  const n0 = D.record[a.info.id]; days(RECHT.forget + 5, () => 0, "-"); ok(D.record[a.info.id] === n0 - 1, "a year without an offence wipes one off"); days(RECHT.forget * 5, () => 0, "-"); ok(!D.record[a.info.id] && !R.off[a.info.id], "and in the end the record is clean");
  // through the real court
  D.record = {}; D.feuds = {}; a.coins = 500; D.record[a.info.id] = 1; let c = a.coins; D.court(a, v, "theft", 10); const first = c - a.coins; D.record[a.info.id] = 3; a.coins = 500; D.timers = []; D.court(a, v, "theft", 10); ok(500 - a.coins === 50 && D.timers.filter((t: any) => t.kind === "pranger").length === 2 && first <= 20, `the village court does that too (first ${first}, third ${500 - a.coins})`);
  (s.ordnung as any).suspects = () => [a, J]; D.record = {}; a.coins = 500; for (let i = 0; i < 40; i++) (s.ordnung as any).trial({ id: i, kind: "theft", culprit: a.info.id, victim: v.info.id, day: 0, clues: {} }, a, undefined); ok(D.record[a.info.id] > 5, "and so does the one the watch leads to"); }
// ---- a verdict and the quarrel behind it
{ const [a, v] = strangers(2); let better = 0, worse = 0; R.cnt = {}; const P = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(strangers); // many characters: one stubborn person alone would decide it
  for (let i = 0; i < 300; i++) { const [a, v] = P[i % 10]!; only(); set(a, v, -0.4); D.feuds[s.pair(a, v)] = { g: 0.5, st: 2, day: 0, fights: 0 }; R.aftermath(a, v, 1 + (i % 4), true); const g = D.feuds[s.pair(a, v)]?.g ?? 0; if (g < 0.4) better++; else if (g > 0.55) worse++; }
  ok(better > 30 && worse > 30, `verdicts settle some feuds and feed others (${better} settled, ${worse} worse of 300)`);
  const wrong = (g: boolean) => { let n = 0; for (let i = 0; i < 300; i++) { only(); set(a, v, -0.4); D.feuds[s.pair(a, v)] = { g: 0.5, st: 2, day: 0, fights: 0 }; R.aftermath(a, v, 1, g); if ((D.feuds[s.pair(a, v)]?.g ?? 0) > 0.55) n++; } return n; };
  const w = wrong(false), g = wrong(true); ok(w > g * 1.5, `somebody convicted without guilt is far more bitter (${w} against ${g})`);
  for (const c of [19.8, 0.6, 7.5]) { a.coins = c; (s.recht as any).sentence(a, 90, 1); ok(a.coins >= 0 && a.coins < 1, `a fine takes no more than somebody has (${c} coins)`); }
  const J = L.find((x) => x !== a && x !== v)!, out = { peace: 0, worse: 0, cells: 0, after: 0, apart: 0 }, fines: number[] = [];
  for (let i = 0; i < 200; i++) { only(); set(a, v, -0.5); for (let n = 0; n < 4; n++) { D.feuds[s.pair(a, v)] ??= { g: 0.9, st: 4, day: 0, fights: 2 }; a.coins = v.coins = 500; R.cnt = {}; a.inside = v.inside = undefined; R.feudVerdict(a, v, J); if (!i) fines.push(500 - a.coins); if (R.cnt.feud_settled) out.peace++; if (R.cnt.feud_worse) out.worse++; if (R.cnt.cells) { out.cells++; if (n < 2) fails++; s.T = R.cells[a.info.id].until; R.release(); if (R.cnt.cells_peace) out.after++; if (R.cnt.feud_apart) out.apart++; } } }
  ok(out.peace > 50 && out.worse > 50 && out.cells === 400 && out.after > 80 && out.apart > 80, `two fines, then the cells; afterwards peace or an order to stay apart (${JSON.stringify(out)})`); ok(fines[1]! > fines[0]! && fines[2] === 0 && fines[3] === 0, `the second fine is dearer, the third time costs no coins (${fines.join(", ")})`); }
// ---- the cells
{ const n = fresh(), L2 = n.living().filter((a) => n.age(a) >= 20 && n.age(a) < 60 && a.info.job !== "priest"), a = L2[0]!, b = L2.find((x) => x !== a && !n.related(x, a) && a.spouse !== x.info.id)!, Q = n.recht as any, k = n.pair(a, b); let c = Date.now(); const run = (min: number, each?: () => void) => { for (let i = 0; i < min / 10; i++) { n.advance(10, c += 1000); n.outbox.length = 0; each?.(); } };
  (n.drama as any).feuds[k] = { g: 0.9, st: 3, day: 0, fights: 2 }; Q.q[k] = { last: n.dayAbs(), heat: 0.5, courts: 2, courtDay: n.dayAbs() }; Q.feudVerdict(a, b, L2.at(-1)!); const at = Q.cells[a.info.id].at; run(240); ok(a.inside === at && b.inside === at && Q.cells[b.info.id].k === k, "both are taken to the cells");
  n.assign(a, { kind: "walk", activity: "walking", duration: 30, intentWalk: "", intentDo: "", dest: n.tiles.plaza[0]! }); ok(a.inside === at, "and nobody can call them away"); let out = 0, fed = true, talked = 0; run(2 * 1440, () => { if (a.inside !== at || b.inside !== at) out++; if (a.needs.hunger > 0.95) fed = false; if (a.convId !== undefined) talked++; }); ok(out === 0 && fed && talked === 0, "they stay, eat and talk to nobody"); { const D = n.drama as any, u = Q.cells[a.info.id].until; D.feuds[k] = { g: 0.95, st: 3, day: 0, fights: 3 }; D.escalate(a, b, D.feuds[k]); D.court(a, b, "feud", 0); ok(Q.cells[a.info.id].until === u && D.feuds[k].st === 3 && !D.feuds[k].court, "nobody is sentenced a second time while in the cells"); D.feuds[k] = { g: 0.4, st: 2, day: 0, fights: 0 }; } ok(n.detail(a.info.id)!.lifeNotes!.some((x) => /cell|Zelle|celi/.test(x)), "the person panel says so");
  const z = new Sim(1); z.load(JSON.parse(JSON.stringify(n.save()))); ok(!!z.recht.cells[a.info.id], "it is saved"); run(2 * 1440); ok(!Q.cells[a.info.id] && !Q.cells[b.info.id] && (Q.cnt.cells_peace || n.recht.apart(a, b)), "after three days the doors open"); run(600); ok(a.inside !== at || a.task?.kind !== "zelle", "and life goes on");
  const kid = n.living().find((x) => n.age(x) >= 12 && n.age(x) < 16) ?? n.living().find((x) => n.age(x) < 16)!; Q.q[n.pair(a, kid)] = { last: 0, heat: 0, courts: 2, courtDay: n.dayAbs() }; Q.feudVerdict(a, kid, b); ok(!Q.cells[kid.info.id] && !Q.cells[a.info.id], "nobody under 16 is locked up"); }
// ---- save, old saves, a year of village life
{ R.q = { "a1+a2": { last: 3, heat: 0.4, courts: 2 } }; R.off = { a1: 7 }; const again = new Sim(1); again.load(JSON.parse(JSON.stringify(s.save()))); ok(again.recht.q["a1+a2"]?.courts === 2 && again.recht.off.a1 === 7, "saved and loaded");
  const old = JSON.parse(JSON.stringify(s.save())); delete old.recht; const o = new Sim(1); o.load(old); let c = Date.now(); for (let i = 0; i < 300; i++) { o.advance(10, c += 1000); o.outbox.length = 0; } ok(Object.keys(o.recht.q).length >= 0 && o.living().length > 30, "a save without it keeps running"); }
log(fails ? `${fails} FAILED` : "all ok"); process.exit(fails ? 1 : 0);
