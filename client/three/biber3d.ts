// [Beavers] The pond with its dam of branches, the lodge, gnawed stumps, and the family that swims its rounds.
import * as THREE from "three";
import type { BeaverView } from "../../shared/protocol.ts";
import { Mx, box, cyl, type Part } from "./bits.ts";
import { type H, ball } from "./dinge3d.ts";

const BARK = 0x6a4c34, MUD = 0x5c4a36, CUT = 0xe0c090, FUR = 0x5a3c28;
/** land and water in world coordinates; the water stands level at the lowest shore */
export function beaverPond(v: BeaverView, h: H, trees: number): { land: Part[]; water: Part[]; y: number; rx: number; rz: number } {
  const land: Part[] = [], water: Part[] = [], k = 0.35 + v.pct / 100 * 0.65, cx = v.x + v.w / 2, cz = v.y + v.h / 2, rx = v.w * 0.46 * k, rz = v.h * 0.46 * k; let y = -99; for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8; for (const q of [0.5, 1]) y = Math.max(y, h(cx + Math.cos(a) * rx * q, cz + Math.sin(a) * rz * q)); } y = Math.max(y, h(cx, cz)) + 0.045;
  const disc = (r: number, t: number) => { const g = new THREE.CylinderGeometry(r, r, t, 30); g.scale(rx, 1, rz); return g; }; land.push([disc(1.07, 0.05), MUD, Mx(cx, y - 0.034, cz)]); water.push([disc(1, 0.02), 0xffffff, Mx(cx, y, cz)]);
  // the dam: branches along the side that faces away from the lodge
  for (let i = 0; i < 46; i++) { const a = Math.PI * 0.18 + (i / 46) * Math.PI * 0.64, j = (i * 7 % 5 - 2) * 0.03, x = cx + Math.cos(a) * (rx * 1.04 + j), z = cz + Math.sin(a) * (rz * 1.06 + j), L = 0.42 + (i * 5 % 4) * 0.09; land.push([cyl(0.014 + (i % 3) * 0.006, 0.02 + (i % 3) * 0.006, L, 5), i % 4 ? BARK : 0x8a6a4a, Mx(x, y + 0.02 + (i * 3 % 5) * 0.028, z, Math.PI / 2, 0, -a + (i * 11 % 7 - 3) * 0.16)]); if (i % 5 === 0) land.push([ball(0.1), MUD, Mx(x, y - 0.02, z)]); }
  // the lodge
  const lx = cx - rx * 0.42, lz = cz - rz * 0.3, R = 0.24 + k * 0.16; land.push([new THREE.ConeGeometry(R, R * 1.1, 10), MUD, Mx(lx, y + R * 0.5, lz)]); for (let i = 0; i < 26; i++) { const a = i * 2.4, q = (i % 6) / 6; land.push([cyl(0.012, 0.018, R * 1.05, 5), i % 3 ? BARK : 0x96765a, Mx(lx + Math.cos(a) * R * (0.68 - q * 0.45), y + R * (0.3 + q * 0.5), lz + Math.sin(a) * R * (0.68 - q * 0.45), Math.sin(a) * 0.8, 0, -Math.cos(a) * 0.8 + 0.3)]); }
  // stumps like sharpened pencils, a felled trunk, reeds
  for (let i = 0; i < Math.min(4, trees + 1); i++) { const a = Math.PI + 0.5 + i * 0.62, x = cx + Math.cos(a) * v.w * 0.52, z = cz + Math.sin(a) * v.h * 0.54, g = h(x, z); land.push([cyl(0.08, 0.1, 0.16, 9), BARK, Mx(x, g + 0.08, z)], [new THREE.ConeGeometry(0.078, 0.14, 9), CUT, Mx(x, g + 0.22, z)]); if (i === 1) { land.push([cyl(0.05, 0.075, 1, 8), BARK, Mx(x + 0.5, g + 0.09, z + 0.16, 0, 0.3, Math.PI / 2)], [new THREE.ConeGeometry(0.073, 0.13, 9), CUT, Mx(x - 0.03, g + 0.09, z, 0, 0.3, Math.PI / 2)]); } }
  for (let i = 0; i < 14; i++) { const a = -0.55 + i * 0.075, x = cx + Math.cos(a) * rx * 1.02, z = cz + Math.sin(a) * rz * 1.02, q = 0.24 + (i * 5 % 4) * 0.06; land.push([cyl(0.006, 0.009, q, 4), 0x6a8a4a, Mx(x, y + q / 2, z, (i % 3 - 1) * 0.1, 0, (i % 4 - 1.5) * 0.08)]); if (i % 3 === 0) land.push([cyl(0.014, 0.014, 0.06, 6), 0x5a3a20, Mx(x, y + q, z)]); }
  if (v.pipe) land.push([cyl(0.05, 0.05, 1, 10), 0x6a6e74, Mx(cx + 0.1, y + 0.03, cz + rz * 1.05, Math.PI / 2 + 0.16)]);
  return { land, water, y, rx, rz };
}
/** a beaver in the water, nose towards +x: back, head, flat tail, a twig in its teeth */
export const beaver = (twig: boolean) => (): Part[] => { const P: Part[] = [[new THREE.SphereGeometry(0.09, 12, 8).scale(1.5, 0.6, 0.85), FUR, Mx(0, 0.015, 0)], [ball(0.055), 0x6a4830, Mx(0.14, 0.04, 0)], [ball(0.026), 0x4a3020, Mx(0.19, 0.03, 0)], [box(0.15, 0.012, 0.075), 0x3a2a20, Mx(-0.19, 0.012, 0)]]; for (const s of [-1, 1]) P.push([ball(0.014), 0x4a3020, Mx(0.12, 0.088, s * 0.032)], [ball(0.008), 0x100c0a, Mx(0.175, 0.06, s * 0.03)]); if (twig) P.push([cyl(0.008, 0.01, 0.3, 5), BARK, Mx(0.205, 0.028, 0, Math.PI / 2)], [ball(0.03), 0x6a9a4a, Mx(0.205, 0.04, 0.15)]); return P; };
