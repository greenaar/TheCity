// [Smaller download] Part of what only a grown town needs (stadt.ts): [Electric light] arc lamps.
import * as THREE from "three";
import type { Building } from "../../shared/protocol.ts";
import { Mx, cyl, type Part } from "./bits.ts";
import { type H, IRON, ball, spot } from "./viecher3d.ts";

/** arc lamps round the square: masts with a curved arm (`masts`), the bulbs (`bulbs`, white hot) */
export function arcs(cx: number, cz: number, n: number, h: H, B: Building[]): { masts: Part[]; bulbs: Part[] } {
  const masts: Part[] = [], bulbs: Part[] = []; for (let i = 0; i < n; i++) { const a = (i + 0.5) * Math.PI / 4, [x, z] = spot(cx, cz, a, 4.1, 3.4, B), y = h(x, z), M = Mx(x, y, z, 0, Math.PI - a), at = (m: THREE.Matrix4) => M.clone().multiply(m); masts.push([cyl(0.05, 0.075, 0.16, 10), IRON, at(Mx(0, 0.08, 0))], [cyl(0.02, 0.034, 1.9, 9), IRON, at(Mx(0, 1.02, 0))], [new THREE.TorusGeometry(0.17, 0.014, 6, 14, Math.PI), IRON, at(Mx(0.17, 1.96, 0))], [cyl(0.03, 0.1, 0.07, 12), 0x2f4a42, at(Mx(0.34, 1.93, 0))]); bulbs.push([ball(0.062, 12, 9), 0xffffff, at(Mx(0.34, 1.85, 0))]); } return { masts, bulbs };
}
