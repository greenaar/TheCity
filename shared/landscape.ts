// [Beginnings] What a new village can start with; shared by the generator (server), the new-game menu and the sound mix (client).
export const LANDSCAPES = ["valley", "coast", "mountains", "forest", "plains", "desert"] as const;
export type Landscape = (typeof LANDSCAPES)[number];
export const STORIES = ["settlers", "traders", "pilgrims", "refugees"] as const;
export type Story = (typeof STORIES)[number];
export const START_GOALS = ["town", "crowd", "wise", "green", "friends"] as const;
export type StartGoal = (typeof START_GOALS)[number];
export interface Start { land: Landscape; story: Story; goals: StartGoal[] }
const one = <T extends string>(L: readonly T[], v: unknown, d: T): T => (L.includes(v as T) ? (v as T) : d);
/** older saves call the mountains "hills" */
export const landOf = (v: unknown): Landscape => (v === "hills" ? "mountains" : one(LANDSCAPES, v, "valley"));
/** unknown or missing values fall back to what the game always did */
export function cleanStart(v: unknown): Start {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  return { land: landOf(o.land), story: one(STORIES, o.story, "settlers"), goals: START_GOALS.filter((g) => Array.isArray(o.goals) && o.goals.includes(g)) };
}
/** x of the shore at row y on the coast; the sea lies to the west, so the map grows in the other three directions */
export const shoreX = (y: number) => 4.6 + 1.3 * Math.sin(y / 6 + 0.8) + 0.8 * Math.sin(y / 2.7 + 1);

// ---------------------------------------------------------------- [Landscapes]
/** What a landscape does to the lie of the land and to what grows there: rise = added height, rough = added small hills, wood / meadow = more or less of it,
 *  rock = height from which there is bare rock, sand = share of open sand, away from water */
export interface Form { rise: number; rough: number; wood: number; meadow: number; rock: number; sand: number }
export const FORMS: Record<Landscape, Form> = {
  valley: { rise: 0, rough: 0, wood: 0, meadow: 0, rock: 0.8, sand: 0 },
  coast: { rise: -0.08, rough: 0, wood: -0.1, meadow: 0.04, rock: 0.85, sand: 0.12 },
  mountains: { rise: 0.05, rough: 0.2, wood: -0.04, meadow: 0, rock: 0.72, sand: 0 },
  forest: { rise: 0, rough: 0, wood: 0.13, meadow: -0.04, rock: 0.8, sand: 0 },
  plains: { rise: -0.14, rough: -0.12, wood: -0.2, meadow: 0.16, rock: 0.95, sand: 0 },
  desert: { rise: -0.05, rough: 0.05, wood: -0.32, meadow: -0.3, rock: 0.8, sand: 0.86 },
};
/** distance between the middles of two landscapes, chance that new land differs from the home of the village */
export const CELL = 34, OTHER_LAND = 0.5;
const hash = (a: number, b: number, c: number) => { let h = Math.imul(a, 374761393) ^ Math.imul(b, 668265263) ^ Math.imul(c, 1274126177); h = Math.imul(h ^ (h >>> 13), 1103515245); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
export interface Cell { x: number; y: number; land: Landscape }
/** The land around the first map is divided into patches; which landscape each one is follows from the seed alone, so land that comes into view in several steps fits
 *  together. x, y count from the first tile of the first map. */
export function cellAt(seed: number, home: Landscape, cx: number, cy: number): Cell {
  const q = (k: number) => hash(cx * 7 + k, cy, seed | 0), other = LANDSCAPES.filter((l) => l !== home && l !== "valley");
  return { x: (cx + 0.2 + q(1) * 0.6) * CELL, y: (cy + 0.2 + q(2) * 0.6) * CELL, land: q(3) < OTHER_LAND ? other[Math.floor(q(4) * other.length)]! : home };
}
/** landscape of a tile, and its form with soft transitions to the neighbours */
export function landAt(seed: number, home: Landscape, x: number, y: number): { land: Landscape; form: Form; cell: Cell; d: number } {
  const wx = x + 3.5 * Math.sin(y / 5.3 + seed % 7) + 1.6 * Math.sin(y / 2.1), wy = y + 3.5 * Math.sin(x / 6.1 + seed % 11) + 1.6 * Math.sin(x / 2.4), gx = Math.floor(wx / CELL), gy = Math.floor(wy / CELL);
  const L: { c: Cell; d: number }[] = []; for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) { const c = cellAt(seed, home, gx + u, gy + v); L.push({ c, d: Math.hypot(c.x - wx, c.y - wy) }); }
  L.sort((a, b) => a.d - b.d); const form: Form = { rise: 0, rough: 0, wood: 0, meadow: 0, rock: 0, sand: 0 }; let sum = 0;
  for (const { c, d } of L) { const w = Math.exp((L[0]!.d - d) / 2.5); if (w < 0.01) break; sum += w; for (const k in form) form[k as keyof Form] += FORMS[c.land][k as keyof Form] * w; }
  for (const k in form) form[k as keyof Form] /= sum; return { land: L[0]!.c.land, form, cell: L[0]!.c, d: L[0]!.d };
}
/** landscapes of all tiles, row by row: number, how often, number, how often … (WorldMap.zones) */
export function packZones(z: ArrayLike<number>): number[] { const out: number[] = []; for (let i = 0; i < z.length;) { let n = 1; while (i + n < z.length && z[i + n] === z[i]) n++; out.push(z[i]!, n); i += n; } return out; }
const seen = new WeakMap<number[], Uint8Array>();
/** number of the landscape (LANDSCAPES) of every tile; undefined = all of it is the home landscape */
export function zonesOf(m: { zones?: number[]; width: number; height: number }): Uint8Array | undefined {
  const L = m.zones; if (!L) return undefined; let z = seen.get(L); if (!z) { z = new Uint8Array(m.width * m.height); let i = 0; for (let k = 0; k < L.length; k += 2) { z.fill(L[k]!, i, i + L[k + 1]!); i += L[k + 1]!; } seen.set(L, z); } return z;
}
export function landOfTile(m: { zones?: number[]; land?: Landscape; width: number; height: number }, i: number): Landscape { const z = zonesOf(m); return z ? LANDSCAPES[z[i]!] ?? "valley" : m.land ?? "valley"; }
