// [Ground] The place where the crew breaks rock, rolls stones or levels a road (server/gelaende.ts): rubble on the finished tiles, stakes with a rope round the rest,
// a wheelbarrow, a pickaxe and a crowbar. One merged mesh; the ground itself changes when the work is done.
import * as THREE from "three";
import { Mx, box, cyl, type Part } from "./bits.ts";

const WOOD = 0x9a7a54, IRON = 0x4a4c52, STONE = [0x8d877b, 0x7a756c, 0xa09a8c], EARTH = [0x7a5c3e, 0x8a6a48], lump = (r: number) => new THREE.DodecahedronGeometry(r, 0);
export function earthworks(kind: "cut" | "rock" | "stone" | "slope", tiles: [number, number][], pct: number, h: (x: number, z: number) => number): Part[] {
  const P: Part[] = [], n = tiles.length, done = Math.floor(pct / 100 * n), col = kind === "slope" ? EARTH : STONE, at = (x: number, z: number, y = 0) => h(x, z) + y, hash = (a: number, b: number) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5; return v - Math.floor(v); };
  tiles.forEach(([tx, ty], k) => {
    if (k < done) { for (let i = 0; i < (kind === "stone" ? 2 : 7); i++) { const x = tx + 0.12 + hash(tx * 7 + i, ty) * 0.76, z = ty + 0.12 + hash(tx, ty * 5 + i) * 0.76, r = 0.045 + hash(i, tx + ty) * 0.075; P.push([lump(r), col[i % col.length]!, Mx(x, at(x, z, r * 0.45), z, i, i * 2, 0)]); } return; }
    if (k > done + 3) return; for (const [a, b] of [[0.08, 0.08], [0.92, 0.92]] as const) { const x = tx + a, z = ty + b; P.push([cyl(0.014, 0.018, 0.36, 5), WOOD, Mx(x, at(x, z, 0.16), z, 0.08, 0, 0.06)], [box(0.05, 0.03, 0.008), 0xc84a3a, Mx(x + 0.02, at(x, z, 0.32), z)]); }
  });
  const [tx, ty] = tiles[Math.min(n - 1, done)]!, x = tx + 0.5, z = ty + 0.5, y = at(x, z), H = (dx: number, dz: number, dy: number) => Mx(x + dx, at(x + dx, z + dz, dy), z + dz);
  // the heap, and what lies in front of it
  for (let i = 0; i < 14; i++) { const l = i < 8 ? 0 : i < 12 ? 1 : 2, a = i * 2.4, q = l === 0 ? 0.2 : l === 1 ? 0.11 : 0.03, r = 0.085 - l * 0.012; P.push([lump(r), col[i % col.length]!, Mx(x + 0.32 + Math.cos(a) * q, at(x + 0.32, z - 0.3, 0.05 + l * 0.09), z - 0.3 + Math.sin(a) * q, a, i, 0)]); }
  // wheelbarrow, half full
  const bx = x - 0.45, bz = z + 0.35, by = at(bx, bz); P.push([box(0.3, 0.02, 0.2), WOOD, Mx(bx, by + 0.14, bz)], [box(0.3, 0.09, 0.015), WOOD, Mx(bx, by + 0.18, bz - 0.1, -0.2)], [box(0.3, 0.09, 0.015), WOOD, Mx(bx, by + 0.18, bz + 0.1, 0.2)], [cyl(0.075, 0.075, 0.03, 12), IRON, Mx(bx - 0.23, by + 0.075, bz, Math.PI / 2)]);
  for (const s of [-1, 1]) P.push([box(0.62, 0.018, 0.018), WOOD, Mx(bx + 0.08, by + 0.125, bz + s * 0.075)], [box(0.018, 0.12, 0.018), WOOD, Mx(bx + 0.12, by + 0.06, bz + s * 0.075)]); for (let i = 0; i < 5; i++) P.push([lump(0.05), col[i % col.length]!, Mx(bx - 0.08 + i * 0.045, by + 0.19 + (i % 2) * 0.03, bz + (i % 3 - 1) * 0.05, i, i, 0)]);
  if (kind === "slope") P.push([cyl(0.012, 0.012, 0.62, 5), WOOD, H(0.05, 0.05, 0.36)], [box(0.11, 0.15, 0.014), IRON, H(0.05, 0.05, 0.08)]);
  else P.push([cyl(0.013, 0.016, 0.52, 6), WOOD, Mx(x + 0.05, y + 0.24, z + 0.1, 0, 0, 0.5)], [box(0.34, 0.03, 0.03), IRON, Mx(x - 0.07, y + 0.47, z + 0.1, 0, 0, 0.5)], [cyl(0.011, 0.011, 0.8, 5), IRON, Mx(x + 0.24, y + 0.3, z + 0.18, 0.35, 0, -0.75)]);
  return P;
}
