// Free ground for things that are no buildings: a dig, a shrine, the meadow of the fair, a dam.
import type { Sim } from "./sim.ts";
interface Pt { x: number; y: number }

/** the free w × h spot that suits best (top left tile), min to max tiles away from c; green, known land without houses, fields, paths and doors */
export function freeSpot(s: Sim, w: number, h: number, c: Pt, min: number, max: number, score: (x: number, y: number) => number = () => 0): Pt | undefined {
  const W = s.map.width, H = s.map.height, T = s.map.terrain, doors = new Set(s.buildings.flatMap((b) => [-1, 0, 1].flatMap((i) => [-1, 0, 1].map((j) => (b.door.y + j) * W + b.door.x + i))));
  const taken = new Set<number>(); for (const [X, Y, A, B] of [...s.buildings.map((b) => [b.x, b.y, b.w, b.h] as const), ...(s.map.keep ?? [])]) for (let y = Y; y < Y + B; y++) for (let x = X; x < X + A; x++) taken.add(y * W + x); // also where one can walk: a churchyard, a park, a pond
  const ok = (x: number, y: number) => { const i = y * W + x; return x > 1 && y > 1 && x < W - 2 && y < H - 2 && (T[i] === "grass" || T[i] === "meadow") && !s.blocked[i] && !taken.has(i) && !doors.has(i) && s.land.isKnown(i) && !s.freizeit.onPlay(x, y) && s.pfade.level(i) < 2; };
  let best: Pt | undefined, bv = Infinity;
  for (let y = Math.max(2, Math.floor(c.y - max)); y <= Math.min(H - h - 2, c.y + max); y++) for (let x = Math.max(2, Math.floor(c.x - max)); x <= Math.min(W - w - 2, c.x + max); x++) {
    const d = Math.hypot(x + w / 2 - c.x, y + h / 2 - c.y); if (d < min || d > max) continue; let v = d * 0.3 + score(x, y); if (v >= bv) continue;
    let all = true; for (let yy = y; yy < y + h && all; yy++) for (let xx = x; xx < x + w; xx++) if (!ok(xx, yy)) { all = false; break; } if (all) for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) if (s.zaun.yard(yy * W + xx)) v += 3; /* [Fences] rather not in a garden */ if (all && v < bv) { best = { x, y }; bv = v; }
  }
  return best;
}
