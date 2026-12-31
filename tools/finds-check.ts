// Checks the finds and dangers of new land: what turns up, how often, and how villagers clear a danger (alone or in a group).
// Usage: bun run tools/finds-check.ts
import "../server/config.ts";
import { Sim } from "../server/sim.ts";
import { FINDS, HAZARDS } from "../server/wachstum.ts";

const log = console.log; console.log = () => {};
let fails = 0, c = Date.now();
const ok = (x: boolean, what: string) => { log(`  ${x ? "ok" : "FAIL"}: ${what}`); if (!x) fails++; };
const days = (n: number, sim: Sim) => { for (let i = 0; i < n * 144; i++) { sim.advance(10, c += 1000); sim.outbox.length = 0; } };
// ---- finds and dangers
const tally = new Map<string, number>(); let sites = 0, risky = 0, wrong = 0;
for (let k = 0; k < 24; k++) {
  const t = new Sim(100 + k); t.initFresh(); // the unknown land of a new village is rolled like any other
  for (const p of t.land.places.slice(14)) { sites++; tally.set(p.kind, (tally.get(p.kind) ?? 0) + 1); if (p.hazard) risky++; if (["water", "road"].includes(t.map.terrain[p.y * t.map.width + p.x]!) || t.land.known[p.y * t.map.width + p.x]) wrong++; }
}
ok(FINDS.every(([k]) => tally.has(k)) && wrong === 0, `every kind turns up, on ground nobody has entered (${sites} sites: ${[...tally].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${Math.round((n / sites) * 100)}%`).join(", ")})`);
ok(risky / sites > 0.2 && risky / sites < 0.36, `${Math.round((risky / sites) * 100)} % of them are dangerous`);
{ const t = new Sim(7); t.initFresh(); const L = t.land as any; ok(L.places.every((p: any) => L.placeTiles(p).every((q: any) => Number.isInteger(q.x) && Number.isInteger(q.y))), "people are only ever sent to whole tiles"); }
for (const pro of [true, false]) {
  const t = new Sim(7); t.initFresh(); days(1, t); const L = t.land as any;
  for (const p of L.places) if (p.hazard) p.hazard = undefined;
  const p = L.places.filter((q: any) => q.kind === "fertile").sort((a: any, b: any) => Math.hypot(a.x - 26, a.y - 22) - Math.hypot(b.x - 26, b.y - 22))[0]; p.hazard = "wolves"; if (!pro) for (const a of t.living()) if (["hunter", "watchman"].includes(a.info.job)) a.info.job = "farmer";
  if (pro && !t.living().some((a) => a.info.job === "hunter")) t.living().find((a) => a.info.job === "farmer")!.info.job = "hunter";
  const who = t.living().find((a) => t.age(a) > 20)!; L.known[p.y * t.map.width + p.x] = 1; L.discover(p, who);
  (t.land as any).places.forEach((q: any) => { if (q !== p) q.hazard = undefined; });
  p.found -= 3; for (let k = 0; k < 200 && !L.party; k++) L.dailyParty();
  const shut = !L.found("fertile", who).includes(p); let size = L.party?.ids.length ?? 0, skilled = !!L.party?.skilled, need = L.party?.need ?? HAZARDS.wolves.group, n = 0;
  while (p.hazard && n++ < 60) { days(1, t); if (L.party) { size = L.party.ids.length; need = L.party.need ?? HAZARDS.wolves.group; skilled ||= !!L.party.skilled; } if (!pro) for (const a of t.living()) if (["hunter", "watchman"].includes(a.info.job)) a.info.job = "farmer"; }
  ok(shut && !p.hazard && (pro ? skilled : !skilled && size >= need && need >= HAZARDS.wolves.group - 1), `wolves keep the village out until ${pro ? "someone with the right trade" : `a group of ${size}`} clears them (day ${n})`);
  ok(L.found("fertile", who).includes(p), "then the place can be used");
}
log(fails ? `\n${fails} FAILED` : "\nALL OK"); process.exit(fails ? 1 : 0);
