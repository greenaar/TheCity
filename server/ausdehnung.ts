// [Growth] The world grows on all sides, so everything that lies on the map gets new coordinates. This happens in one place: the state of
// the village is written down as for a save game, every position in it is moved, the modules start anew and read it again. Nothing that a
// module remembers on the side (paths, places looked up yesterday) can stay behind with old coordinates. land.ts decides when.
//   • An object with a numeric x and y is a position. Tile numbers were already renumbered by the moveTiles of their modules.
//   • Everything else that is a position is listed in OTHER; tools/outward-check.ts looks for forgotten ones.
import type { Sim, SaveState } from "./sim.ts";

type Any = any; // eslint-disable-line
type Shift = { dx: number; dy: number };
const pair = (p: Any, s: Shift) => { if (Array.isArray(p) && typeof p[0] === "number" && typeof p[1] === "number") { p[0] += s.dx; p[1] += s.dy; } }, pairs = (L: Any, s: Shift) => { for (const p of L ?? []) pair(p, s); };
/** positions that are not written as { x, y } */
const OTHER: ((d: Any, s: Shift) => void)[] = [
  (d, s) => { const m = d.map; if (m.ferry) { m.ferry.y += s.dy; m.ferry.x0 += s.dx; m.ferry.x1 += s.dx; } pairs(m.keep, s); for (const r of [...(m.fences?.gardens ?? []), ...(m.fences?.pastures ?? [])]) { r[1] += s.dx; r[2] += s.dy; } },
  (d, s) => { for (const b of d.buildings) pair(b.roll, s); },
  (d, s) => { if (d.fluss?.ferry) d.fluss.ferry.x += s.dx; },
  (d, s) => { const p = d.smithy?.pit; if (p?.mx !== undefined) { p.mx += s.dx; p.my += s.dy; } },
  (d, s) => pair(d.bagger?.hole?.at, s), (d, s) => pairs(d.kinderstube?.out?.path, s), (d, s) => pairs(d.palmenhaus?.vine?.tiles, s), (d, s) => pairs(d.schokofabrik?.sticky?.tiles, s),
  (d, s) => pairs(d.seifenkiste?.path, s), (d, s) => pair(d.seilbahn?.top, s), (d, s) => { pairs(d.vermesser?.stones, s); pair(d.vermesser?.row?.at, s); },
  (d, s) => { const w = d.eiswagen; pairs(w?.stops, s); pair(w?.roll?.from, s); pair(w?.roll?.to, s); },
  (d, s) => { for (const v of d.vogelscheuche?.list ?? []) pair(v.at, s); }, (d, s) => pairs(d.zeitkapsel?.holes, s),
];
/** these keep their own coordinates: old frames of the time-lapse, and the daughter village, which is a different place */
const APART = new Set(["raffer", "tochter"]);

/** move every position in a saved village (in place) */
export function moveSave(d: SaveState, dx: number, dy: number) {
  const walk = (v: Any) => {
    if (!v || typeof v !== "object") return;
    if (Array.isArray(v)) { if (typeof v[0] !== "number") for (const a of v) walk(a); return; }
    if (typeof v.x === "number" && typeof v.y === "number") { v.x += dx; v.y += dy; }
    for (const k in v) { const c = v[k]; if (c && typeof c === "object") walk(c); }
  };
  const props = d.map.props; d.map.props = []; // already moved, see growWorld
  for (const [k, v] of Object.entries(d)) if (!APART.has(k)) walk(v);
  d.map.props = props;
  for (const f of OTHER) f(d, { dx, dy });
}

/** the same village, moved by (dx, dy); map and tile numbers are already the new ones */
export function moveWorld(s: Sim, dx: number, dy: number, Fresh: new (seed: number) => Sim) {
  const d = JSON.parse(JSON.stringify(s.save())) as SaveState, S = s as Any, z = new Fresh(s.seed) as Any, ai = S.ai, out = S.outbox, dir = S.bericht.dir, log = S.bericht.dialogLog; moveSave(d, dx, dy);
  // A module (it knows its sim) stays the same object, because answers of the language model may still be on their way to it, but it forgets everything and starts
  // like one of a new sim. Functions stay as they are: they belong to this object. All else in the sim starts as in a new one.
  const again = (old: Any, fresh: Any) => { for (const k of Object.keys(old)) if (typeof old[k] !== "function" && !(k in fresh)) delete old[k]; for (const k of Object.keys(fresh)) { const v = fresh[k]; if (typeof v === "function" && typeof old[k] === "function") continue; old[k] = v === z ? s : v; } };
  for (const k of Object.keys(z)) { const v = z[k]; if (typeof v === "function" || k === "seed") continue; if (v && typeof v === "object" && (v.s === z || v.sim === z)) again(S[k], v); else S[k] = v; }
  S.ai = ai; S.outbox = out; S.bericht.dir = dir; S.bericht.dialogLog = log; s.load(d);
}
