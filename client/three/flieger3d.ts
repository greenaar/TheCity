// [Smaller download] Part of what only a grown town needs (stadt.ts): [Flying machine].
import * as THREE from "three";
import { Mx, box, cyl, type Part } from "./bits.ts";
import { DARK, IRON, LIE, LINEN, SKIN, WOOD, ball } from "./sommer3d.ts";

/** the flying machine towards +x: two wings of bed linen, wires, a tail; `people` on board */
export function plane(people: number, broken = false): Part[] {
  const P: Part[] = [], beam = (x: number, y: number, z: number, x2: number, y2: number, z2: number, r: number, c: number) => { const v = new THREE.Vector3(x2 - x, y2 - y, z2 - z), L = v.length(), e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize())); P.push([cyl(r, r, L, 5), c, Mx((x + x2) / 2, (y + y2) / 2, (z + z2) / 2, e.x, e.y, e.z)]); };
  for (const [i, y] of [0.17, 0.47].entries()) { const s = broken && i ? 0.35 : 0; P.push([box(0.27, 0.014, 1.3), LINEN, Mx(0.02 + i * 0.03, y, 0, s)], [box(0.018, 0.022, 1.32), WOOD, Mx(0.155 + i * 0.03, y, 0, s)]); for (let k = -5; k <= 5; k++) P.push([box(0.27, 0.018, 0.012), 0xd8c8a0, Mx(0.02 + i * 0.03, y + 0.002, k * 0.12, s)]); }
  for (const z of [-0.56, -0.24, 0.24, 0.56]) for (const x of [-0.06, 0.12]) beam(x, 0.17, z, x + 0.03, 0.47, z, 0.007, WOOD); for (const s of [-1, 1]) { beam(0.05, 0.17, s * 0.24, 0.07, 0.47, s * 0.56, 0.0025, 0x6a6a70); beam(0.05, 0.47, s * 0.24, 0.05, 0.17, s * 0.56, 0.0025, 0x6a6a70); beam(-0.08, 0.2, s * 0.09, -0.72, 0.27, s * 0.02, 0.008, WOOD); beam(-0.08, 0.4, s * 0.09, -0.72, 0.31, s * 0.02, 0.008, WOOD); beam(0.02, 0.17, s * 0.1, 0.05, 0.07, s * 0.14, 0.008, DARK); P.push([new THREE.TorusGeometry(0.06, 0.012, 6, 18), 0x26262a, Mx(0.05, 0.07, s * 0.16)]); for (let i = 0; i < 3; i++) P.push([box(0.11, 0.006, 0.006), 0xc8c0a8, Mx(0.05, 0.07, s * 0.16, 0, 0, i * Math.PI / 3)]); }
  P.push([box(0.15, 0.012, 0.44), LINEN, Mx(-0.72, 0.29, 0)], [box(0.13, 0.2, 0.012), 0xc8392c, Mx(-0.76, 0.38, 0)], [box(0.36, 0.09, 0.15), 0xb8885a, Mx(0.04, 0.23, 0)], [box(0.1, 0.09, 0.1), IRON, Mx(0.25, 0.25, 0)], [cyl(0.018, 0.018, 0.06, 8), 0xd8a840, Mx(0.32, 0.26, 0, 0, 0, LIE)]); for (let i = 0; i < 3; i++) P.push([cyl(0.008, 0.008, 0.06, 6), 0x8a5a3a, Mx(0.22 + i * 0.03, 0.31, 0)]);
  for (let i = 0; i < people; i++) { const x = 0.1 - i * 0.16, c = i ? 0x3a6a8a : 0x6a4a34; P.push([cyl(0.04, 0.05, 0.11, 9), c, Mx(x, 0.31, 0)], [ball(0.042), SKIN[i]!, Mx(x + 0.004, 0.405, 0)], [ball(0.045, 9, 6).scale(1, 0.75, 1), i ? 0xc89a3c : 0x3a2c24, Mx(x - 0.004, 0.422, 0)], [box(0.13, 0.026, 0.008), 0xf4f0e6, Mx(x - 0.09, 0.37, 0.02, 0, 0.2, 0.1)]); if (!i) for (const s of [-1, 1]) P.push([cyl(0.012, 0.012, 0.01, 8), 0x2a2624, Mx(x + 0.042, 0.41, s * 0.015, 0, 0, LIE)]); }
  return P;
}
/** origin = the hub, turns round x */
export function propeller(): Part[] { return [[box(0.012, 0.4, 0.035), 0x7a4a2c, Mx(0, 0, 0, 0, 0.35)], [cyl(0.022, 0.022, 0.03, 10), 0xd8a840, Mx(0.006, 0, 0, 0, 0, LIE)]]; }
