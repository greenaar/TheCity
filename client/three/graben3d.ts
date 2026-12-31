// [Mill race] The narrow ditch that leads the river under a water wheel and back (WorldMap.races, server/muehlgraben.ts): bed, banks, water and small bridges.
import type { Building, WorldMap } from "../../shared/protocol.ts";
import { wheelOf } from "../../shared/muehlgraben.ts";
import { Mx, box, type Part } from "./bits.ts";

type H = (x: number, z: number) => number;
const BED = 0x5f5344, BANK = 0x74664a, STONE = 0x9a9488, WOOD = 0x9a7a54, DARK = 0x5e4630, WET = 0xffffff, SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;

const bridged = (m: WorldMap, B: Building[]) => { const door = new Set(B.map((b) => b.door.y * m.width + b.door.x)); return (i: number) => door.has(i) || m.terrain[i] === "road" || m.terrain[i] === "plaza"; };
/** changes whenever there is something else to draw */
export function racesKey(m: WorldMap | null | undefined, B: Building[]): string | undefined { if (!m?.races?.length) return undefined; const over = bridged(m, B); return m.width + m.races.map((r) => `${r.b}:${[...r.in, ...r.out].map((i) => `${i}${over(i) ? "b" : ""}`)}`).join(";"); }

export function races(m: WorldMap, B: Building[], h: H): { land: Part[]; water: Part[] } {
  const land: Part[] = [], water: Part[] = [], W = m.width, over = bridged(m, B), net = new Map<number, Set<string>>();
  const open = (i: number, dx: number, dz: number) => { let s = net.get(i); if (!s) net.set(i, s = new Set()); s.add(`${dx},${dz}`); };
  /** a straight piece from one point to another: bed, water and both banks */
  const reach = (x0: number, z0: number, x1: number, z1: number, wide: number, col: number, inner = true) => {
    const y0 = h(x0, z0), y1 = h(x1, z1), dx = x1 - x0, dz = z1 - z0, L = Math.hypot(dx, dz), a = Math.abs(dx) > Math.abs(dz), q = Math.atan2(y1 - y0, L), rx = a ? 0 : -q * Math.sign(dz), rz = a ? q * Math.sign(dx) : 0, X = (x0 + x1) / 2, Y = (y0 + y1) / 2, Z = (z0 + z1) / 2;
    land.push([box(a ? L : wide, 0.05, a ? wide : L), BED, Mx(X, Y + 0.012, Z, rx, 0, rz)]); water.push([box(a ? L : wide, 0.02, a ? wide : L), WET, Mx(X, Y + 0.075, Z, rx, 0, rz)]);
    for (const s of inner ? [-1, 1] : [1]) land.push([box(a ? L : 0.1, 0.14, a ? 0.1 : L), col, Mx(X + (a ? 0 : s * (wide / 2 + 0.04)), Y + 0.06, Z + (a ? s * (wide / 2 + 0.04) : 0), rx, 0, rz)]);
  };
  for (const r of m.races ?? []) {
    const b = B.find((q) => q.id === r.b), w = b && wheelOf(b); if (!b || !w) continue;
    for (const L of [r.in, r.out]) for (let k = 0; k + 1 < L.length; k++) { const i = L[k]!, n = L[k + 1]!, dx = n % W - i % W, dz = Math.floor(n / W) - Math.floor(i / W); open(i, dx, dz); if (m.terrain[n] !== "water") open(n, -dx, -dz); }
    // under the wheel, walled with stone
    const [ax, az] = w.a, [bx, bz] = w.b; open(az * W + ax, w.up ? 0 : 1, w.up ? 1 : 0); open(bz * W + bx, w.up ? 0 : -1, w.up ? -1 : 0);
    const y = h(b.x + b.w / 2, b.y + b.h / 2), len = (w.up ? b.h : b.w) + 0.04, X = w.up ? w.line : b.x + b.w / 2, Z = w.up ? b.y + b.h / 2 : w.line; // the building stands level
    land.push([box(w.up ? 0.36 : len, 0.05, w.up ? len : 0.36), BED, Mx(X, y + 0.012, Z)]); water.push([box(w.up ? 0.36 : len, 0.02, w.up ? len : 0.36), WET, Mx(X, y + 0.08, Z)]);
    for (const s of [-1, 1]) land.push([box(w.up ? 0.09 : len, 0.18, w.up ? len : 0.09), STONE, Mx(X + (w.up ? s * 0.22 : 0), y + 0.05, Z + (w.up ? 0 : s * 0.22))]);
  }
  for (const [i, D] of net) {
    const tx = i % W, tz = Math.floor(i / W), x = tx + 0.5, z = tz + 0.5, y = h(x, z), wide = 0.42;
    for (const d of D) { const [dx, dz] = d.split(",").map(Number) as [number, number], out = m.terrain[(tz + dz) * W + tx + dx] === "water" ? 0.62 : 0.515; reach(x + dx * wide / 2, z + dz * wide / 2, x + dx * out, z + dz * out, wide, BANK); }
    // the middle, with a bank wherever nothing goes on
    land.push([box(wide, 0.05, wide), BED, Mx(x, y + 0.012, z)]); water.push([box(wide, 0.02, wide), WET, Mx(x, y + 0.075, z)]);
    for (const [dx, dz] of SIDES) if (!D.has(`${dx},${dz}`)) land.push([box(dx ? 0.1 : wide + 0.18, 0.14, dz ? 0.1 : wide + 0.18), BANK, Mx(x + dx * (wide / 2 + 0.04), y + 0.06, z + dz * (wide / 2 + 0.04))]);
    if (!over(i)) continue;
    const along = [...D].filter((d) => !d.startsWith("0,")).length * 2 >= D.size; // the water runs along x, people cross along z
    for (let k = 0; k < 5; k++) { const u = (k - 2) * 0.16; land.push([box(along ? 0.8 : 0.15, 0.035, along ? 0.15 : 0.8), k % 2 ? WOOD : 0x8a6a46, Mx(x + (along ? 0 : u), y + 0.17 - Math.abs(k - 2) * 0.012, z + (along ? u : 0))]); }
    for (const s of [-1, 1]) land.push([box(along ? 0.05 : 0.84, 0.05, along ? 0.84 : 0.05), DARK, Mx(x + (along ? s * 0.32 : 0), y + 0.13, z + (along ? 0 : s * 0.32))]);
  }
  return { land, water };
}
