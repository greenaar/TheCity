// [Smaller download] Part of what only a grown town needs (stadt.ts): [Telegraph] poles and wires.
import * as THREE from "three";
import { Mx, box, cyl, type Part } from "./bits.ts";
import { DARK, type H, rope } from "./reise3d.ts";

/** `n` poles beside the line, one every `every` tiles, with two wires; `cut` leaves one span on the ground */
export function telegraph(path: number[], n: number, every: number, h: H, cut: boolean, wet?: (x: number, z: number) => boolean): Part[] {
  const P: Part[] = [], N = path.length / 2, T: THREE.Vector3[][] = [], broken = cut ? Math.floor(n / 2) : -1;
  for (let i = 0; i < n; i++) {
    if (i && (i - 1) * every >= N - 1) break; const k = Math.min(N - 1, i * every), a = Math.max(0, k - 1), b = Math.min(N - 1, k + 1), dx = path[b * 2]! - path[a * 2]!, dz = path[b * 2 + 1]! - path[a * 2 + 1]!, L = Math.hypot(dx, dz) || 1, nx = -dz / L, nz = dx / L, x = path[k * 2]! + 0.5 - nx * 0.47, z = path[k * 2 + 1]! + 0.5 - nz * 0.47, y = h(x, z), yaw = Math.atan2(-nz, nx), top: THREE.Vector3[] = []; if (wet?.(x, z)) continue; // the wire spans the river
    P.push([cyl(0.022, 0.034, 1.5, 7), DARK, Mx(x, y + 0.72, z)], [box(0.36, 0.028, 0.028), DARK, Mx(x, y + 1.36, z, 0, yaw)], [cyl(0.004, 0.026, 0.05, 6), 0x4a4a4e, Mx(x, y + 1.49, z)]); for (const s of [-1, 1]) { const u = x + nx * s * 0.15, w = z + nz * s * 0.15; P.push([cyl(0.01, 0.017, 0.045, 6), 0xf4f6f4, Mx(u, y + 1.396, w)]); top.push(new THREE.Vector3(u, y + 1.41, w)); } T.push(top);
  }
  for (let i = 1; i < T.length; i++) { const D = T[i - 1]![0]!.distanceTo(T[i]![0]!); for (const s of [0, 1] as const) { const a = T[i - 1]![s]!, b = T[i]![s]!; if (i === broken && s) { for (const [p, q] of [[a, b], [b, a]] as const) { const e = p.clone().lerp(q, 0.3); e.y = h(e.x, e.z) + 0.03; rope(P, p, e, 0.12, 0.006, 0x4a4a4e, 4); } continue; } rope(P, a, b, Math.min(0.24, D * 0.03), 0.006, 0x3a3a3e); } } return P;
}
