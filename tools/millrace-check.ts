// Checks the water under the mill wheels: from the river to the wheel and back, bridges where people walk, nothing built on it, second mills, a map that grows, and old saves (server/muehlgraben.ts).
// Usage: bun run tools/millrace-check.ts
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
const fresh = (a: any, b: any) => { const e = new Sim(3); e.initFresh(); const n = e.chronicle.length; e.god(a); e.god(b); ok(e.chronicle.length >= n + 2, "both events run in a new village"); return e; };
/** people, however many there are: the check looks at rules, not at growth */
const people = (s: Sim, n: number) => { s.reife.people = () => n; };
/** a dry workday at an hour */
const workday = (s: Sim, h: number) => { let d = s.dayAbs(); s.T = d * 1440 + h * 60; while (s.isSunday()) s.T = ++d * 1440 + h * 60; (s as any).lastDay = s.dayAbs(); s.stormUntil = 0; s.festivalUntil = 0; };
import { wheelOf } from "../shared/muehlgraben.ts";
import { GRABEN } from "../server/muehlgraben.ts";
const W = (s: Sim) => s.map.width, wet = (s: Sim, i: number) => s.map.terrain[i] === "water";
/** every step goes to a neighbour; the last tile is water, no other is */
const whole = (s: Sim, L: number[]) => L.length > 1 && L.every((i, k) => !k || [1, W(s)].includes(Math.abs(i - L[k - 1]!))) && L.slice(0, -1).every((i) => !wet(s, i) && !(s as any).blocked[i]);
let good = 0; for (let seed = 1; seed <= 6; seed++) { const e = new Sim(seed); e.initFresh(); const m = e.buildings.find((b) => b.kind === "mill")!, r = e.map.races?.find((q) => q.b === m.id), w = wheelOf(m)!; if (r && whole(e, r.in) && whole(e, r.out) && wet(e, r.in.at(-1)!) && wet(e, r.out.at(-1)!) && r.in[0] === w.a[1] * W(e) + w.a[0] && r.out[0] === w.b[1] * W(e) + w.b[0]) good++; } ok(good === 6, `in ${good} of 6 new worlds the river runs under the wheel of the mill and back`);
const s = new Sim(7); s.initFresh(); const f = s.muehlgraben as any, m = s.buildings.find((b) => b.kind === "mill")!, R = s.map.races![0]!, dry = [...R.in, ...R.out].filter((i) => !wet(s, i)), xy = (i: number) => [i % W(s), Math.floor(i / W(s))] as const; const w = wheelOf(m)!; ok(w.line > m.x && w.line < m.x + m.w, "the wheel turns inside the bounds of the mill");
ok(dry.every((i) => f.at(...xy(i)) && s.freizeit.onPlay(...xy(i))), "nobody builds or ploughs on it"); ok(!s.map.props.some((p) => dry.includes(Math.floor(p.y) * W(s) + Math.floor(p.x))), "no tree stands in the water"); { const msg = s.initMsg() as any; ok(dry.every((i) => msg.map.keep.some((k: number[]) => k[0] === xy(i)[0] && k[1] === xy(i)[1])), "and no decoration"); }
{ const i = dry[0]!; s.map.terrain[i] = "grass"; f.index(); const deep = s.walkCost(i); s.map.terrain[i] = "road"; f.index(); ok(deep === GRABEN.wade && s.walkCost(i) === 1, "wading takes time; where a road crosses there is a bridge"); s.map.terrain[i] = "grass"; f.index(); }
{ const at = { x: m.door.x, y: m.door.y }; const a = s.living()[0]!; a.inside = undefined; a.x = s.tiles.plaza[0]!.x + 0.5; a.y = s.tiles.plaza[0]!.y + 0.5; ok(s.planPath(a, at, false), "the mill can still be reached"); }
{ const z = reload(s); ok(JSON.stringify(z.map.races) === JSON.stringify(s.map.races), "saved and loaded"); const old = JSON.parse(JSON.stringify(s.save())); delete old.map.races; const o = new Sim(1); o.load(old); ok(o.map.races?.length === 1, "in an old save the wheel gets its water at once"); }
{ // a second mill further down
  people(s, 200); build(s, "wassermuehle"); f.tried.clear(); f.daily(); const b = s.buildings.find((q) => q.kind === "wassermuehle"), r = s.map.races!.find((q) => q.b === b?.id); ok(!!b && !!r && whole(s, r.in) && whole(s, r.out), "the watermill gets its own"); }
{ // the map grows: every tile gets another number
  const at = s.map.races!.map((r) => [...r.in, ...r.out].map(xy)), old = W(s); f.moveTiles((i: number) => Math.floor(i / old) * (old + 10) + (i % old)); ok(s.map.races!.every((r, k) => [...r.in, ...r.out].every((i, j) => i % (old + 10) === at[k]![j]![0] && Math.floor(i / (old + 10)) === at[k]![j]![1])), "when the map grows it stays where it is"); f.moveTiles((i: number) => Math.floor(i / (old + 10)) * old + (i % (old + 10))); }
{ const n = s.map.races!.length; s.buildings = s.buildings.filter((b) => b.id !== m.id); s.indexWorld(); f.daily(); ok(s.map.races?.length === n - 1 || !s.map.races, "without a mill the ditch is filled in"); }
{ const saw = { id: "saw", kind: "saegewerk", x: 10, y: 10, w: 2, h: 2, door: { x: 10, y: 9 } } as any; ok(!wheelOf(saw) && !!wheelOf({ ...saw, ausbau: 2 }), "a saw pit has no wheel, the water saw has"); }
log(fails ? `${fails} FAILED` : "all ok"); process.exit(fails ? 1 : 0);
