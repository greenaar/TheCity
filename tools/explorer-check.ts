// Checks the explorers: somebody takes up the trade, scouts the edge of the known land, draws maps and leads people against
// dangers; and that a map can really be explored and subjugated to 90 % at every size. Usage: bun run tools/explorer-check.ts [world.json]
import "../server/config.ts";
import { readFileSync } from "node:fs";
import { Sim } from "../server/sim.ts";
import { EXPLORER } from "../server/land.ts";
import { GROW, HAZARDS, nextSize } from "../server/wachstum.ts";

const log = console.log; console.log = () => {};
let fails = 0, c = Date.now();
const ok = (x: boolean, what: string) => { log(`  ${x ? "ok" : "FAIL"}: ${what}`); if (!x) fails++; };
const make = (seed: number) => { const s = new Sim(seed); if (process.argv[2]) s.load(JSON.parse(readFileSync(process.argv[2], "utf8"))); else s.initFresh(); return s; };
const s = make(4), L = s.land as any;
let scouted = false, mapped = false;
const days = (n: number) => { for (let d = 0; d < n; d++) { s.food = Math.max(s.food, s.living().length * 80); for (let i = 0; i < 144; i++) { s.advance(10, c += 1000); s.outbox.length = 0; for (const a of L.explorers()) if (a.phase === "do") { scouted ||= a.task?.kind === "explore"; mapped ||= a.task?.activity === "learning"; } } } };
days(1);
let n = 1; while (!L.explorers().length && n++ < 40) { days(1); if (n > 8) for (let k = 0; k < 25 && !L.explorers().length; k++) L.dailyExplorers(); } // 15 % a day: after a week the dice are thrown more often
const e = L.explorers()[0];
ok(!!e && n < 40 && e.info.temperament.curiosity > 0.5, `somebody curious becomes the explorer (day ${n}): ${e?.info.name}, curiosity ${e?.info.temperament.curiosity.toFixed(2)}`);
const known = () => { let k = 0; for (const v of L.known) k += v; return k; };
const k0 = known(); days(12);
ok(scouted && mapped, "scouts the edge of the known land and draws maps");
ok(known() - k0 > 12 * EXPLORER.reveal * 0.5 && known() - k0 < 12 * (EXPLORER.reveal * 2 + 50), `new land per day: ${((known() - k0) / 12).toFixed(0)} tiles`);
// ---- leading people against a danger
const p = L.places.filter((q: any) => q.kind === "fertile" && !q.hazard).sort((a: any, b: any) => Math.hypot(a.x - 26, a.y - 22) - Math.hypot(b.x - 26, b.y - 22))[0];
for (const q of L.places) if (q !== p) q.hazard = undefined; p.hazard = "bog"; L.party = undefined; if (p.found === undefined) L.discover(p, e); p.found = -99; L.known[p.y * s.map.width + p.x] = 1;
for (const a of s.living()) if (HAZARDS.bog.skills.includes(a.info.job)) a.info.job = "farmer";
L.tameCache = undefined; const shut = L.tamed(); p.hazard = undefined; L.tameCache = undefined; const open = L.tamed(); p.hazard = "bog"; L.tameCache = undefined;
ok(open > shut, `land under a danger does not count as subjugated (${(shut * 100).toFixed(1)} → ${(open * 100).toFixed(1)} %)`);
{ const x = L.explorers()[0]; if (x) delete (s.drama as any).injured?.[x.info.id]; } // well and ready to go
for (let k = 0; k < 100 && !L.party; k++) { const e2 = L.explorers()[0]; if (!e2) break; L.dailyParty(); }
ok(L.party?.lead && L.party.ids[0] === L.party.lead && L.party.ids.length === HAZARDS.bog.group - 1, `the explorer leads, and ${L.party?.ids.length} people do instead of ${HAZARDS.bog.group}`);
n = 0; while (p.hazard && n++ < 40) days(1); ok(!p.hazard, `they clear it (${n} days)`);
const s2 = new Sim(1); s2.load(JSON.parse(JSON.stringify(s.save()))); ok(s2.land.explorers().length === s.land.explorers().length && s2.land.tamed() > 0, "saved and loaded");
// ---- can 90 % be reached? reveal everything that is seen from ground one can walk to
const t = make(9), M = t.land as any, sizes: string[] = []; let reach = true;
for (;;) {
  const W = t.map.width, H = t.map.height, seen = new Uint8Array(W * H), q = [t.tiles.plaza[0]!.y * W + t.tiles.plaza[0]!.x]; seen[q[0]!] = 1;
  while (q.length) { const i = q.pop()!, x = i % W; for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) if (j >= 0 && j < W * H && !seen[j] && t.walkable(j)) { seen[j] = 1; q.push(j); } }
  const R = Math.floor(EXPLORER.sight);
  seen.forEach((v, i) => { if (v) for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) { const x = (i % W) + dx, y = ((i / W) | 0) + dy; if (x >= 0 && y >= 0 && x < W && y < H && Math.hypot(dx, dy) <= EXPLORER.sight) M.known[y * W + x] = 1; } });
  const hz = M.places.map((q: any) => q.hazard); M.tameCache = undefined; const before = M.tamed(); for (const q of M.places) q.hazard = undefined; M.tameCache = undefined; const after = M.tamed();
  sizes.push(`${W}x${H} ${Math.round(before * 100)}→${Math.round(after * 100)}%`); if (after <= GROW.tamed + 0.03) reach = false; M.places.forEach((q: any, k: number) => { q.hazard = hz[k]; });
  if (!nextSize(W, H) || !M.grow("tamed")) break;
}
ok(reach, `every size can be explored and subjugated beyond 90 % (dangers left → cleared): ${sizes.join(", ")}`);
log(fails ? `\n${fails} FAILED` : "\nALL OK"); process.exit(fails ? 1 : 0);
