// [Smaller download] Part of what only a grown town needs (stadt.ts): [Town park] boats, [Ferris wheel].
import * as THREE from "three";
import { Mx, box, cyl, merged, type Part } from "./bits.ts";
import type { AgentView } from "../state.ts";
import { CREAM, DARK, IRON, LIE, SKIN, WOOD, ball } from "./vergnuegen3d.ts";

/** the hub of the wheel in the local frame of its building, and its radius */
export const HUB = { y: 1.98, z: -0.08 }, RIM = 1.6;
/** the pond in the local frame of the park */
export const POND = { x: -0.82, z: -0.62, rx: 0.86, rz: 0.72 };
/** a rowing boat towards +x with up to two people; oars out if somebody sits in it */
export function rowBoat(k: number, people: number): Part[] {
  const hull = [0xc84a3a, 0x3a7a98, 0xe0b040][k % 3]!, P: Part[] = [[cyl(0.1, 0.07, 0.07, 16).scale(1.9, 1, 1), hull, Mx(0, 0.025, 0)], [cyl(0.086, 0.086, 0.012, 16).scale(1.9, 1, 1), 0x7a5636, Mx(0, 0.056, 0)], [new THREE.TorusGeometry(0.1, 0.009, 5, 24).scale(1.9, 1, 1), CREAM, Mx(0, 0.062, 0, LIE)]]; for (const x of [-0.08, 0.06]) P.push([box(0.035, 0.01, 0.17), WOOD, Mx(x, 0.074, 0)]);
  for (let i = 0; i < people; i++) { const x = i ? -0.09 : 0.055, c = [0x3a6a8a, 0xb8485a, 0x5a8a4a, 0xd89a3a, 0x7a5a9a][(k * 2 + i) % 5]!; P.push([cyl(0.022, 0.03, 0.075, 9), c, Mx(x, 0.115, 0)], [ball(0.027, 10, 8), SKIN[(k + i) % 4]!, Mx(x, 0.175, 0)], ...(i ? [[new THREE.ConeGeometry(0.075, 0.035, 14), 0xf4ecd8, Mx(x, 0.255, 0.02)], [cyl(0.003, 0.003, 0.11, 4), DARK, Mx(x, 0.195, 0.03)], [ball(0.028, 9, 6).scale(1, 0.8, 1), 0x7a4a20, Mx(x - 0.003, 0.184, 0)]] as Part[] : [[cyl(0.036, 0.036, 0.006, 14), 0xe8cc88, Mx(x, 0.193, 0)], [cyl(0.02, 0.022, 0.02, 12), 0xe8cc88, Mx(x, 0.203, 0)]] as Part[])); }
  for (const s of [-1, 1]) P.push(people ? [cyl(0.005, 0.005, 0.26, 4), WOOD, Mx(0.02, 0.07, s * 0.17, s * 1.75)] : [cyl(0.005, 0.005, 0.26, 4), WOOD, Mx(-0.01, 0.075, s * 0.04, 0, 0, LIE)]); if (people) for (const s of [-1, 1]) P.push([box(0.035, 0.006, 0.07), WOOD, Mx(0.02, 0.05, s * 0.3)]); return P;
}
const PAINT = [0xd8483c, 0x3a78a8, 0xe8b83c, 0x4a9a58, 0xd86a9a, 0x7a5ab0, 0xe88a38, 0x48a0a0], skinOf = new THREE.Color();
/** The turning part of the Ferris wheel. Draw calls: rim, bulbs, cabins, bodies and heads, one each. */
export class Wheel {
  readonly g = new THREE.Group(); private rim: THREE.Mesh; private bulbs: THREE.Mesh; private cabins: THREE.InstancedMesh; private body: THREE.InstancedMesh; private head: THREE.InstancedMesh; private a = 0; private last = 0; private d = new THREE.Object3D(); private who = ""; /** cabin → who sits in it; nobody changes cabins on the way */ private seat: (AgentView | undefined)[] = new Array(8).fill(undefined); private light = new THREE.MeshBasicMaterial({ vertexColors: true });
  constructor(m: THREE.Material) {
    const P: Part[] = [], N = 24; for (const z of [-0.17, 0.17]) { P.push([new THREE.TorusGeometry(RIM, 0.026, 6, 64), 0xf4f0e6, Mx(0, 0, z)], [new THREE.TorusGeometry(RIM * 0.62, 0.016, 5, 48), 0xc83a34, Mx(0, 0, z)], [cyl(0.15, 0.15, 0.03, 18), 0xc83a34, Mx(0, 0, z, LIE)]); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; P.push([box(RIM, 0.026, 0.02), i % 2 ? 0xc83a34 : 0xf4f0e6, Mx(Math.cos(a) * RIM / 2, Math.sin(a) * RIM / 2, z, 0, 0, a)]); const b = a + Math.PI / 8, x0 = Math.cos(a) * RIM * 0.62, y0 = Math.sin(a) * RIM * 0.62, x1 = Math.cos(b) * RIM, y1 = Math.sin(b) * RIM; P.push([box(Math.hypot(x1 - x0, y1 - y0), 0.012, 0.012), 0xf4f0e6, Mx((x0 + x1) / 2, (y0 + y1) / 2, z, 0, 0, Math.atan2(y1 - y0, x1 - x0))]); } }
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; P.push([cyl(0.014, 0.014, 0.4, 6), IRON, Mx(Math.cos(a) * RIM, Math.sin(a) * RIM, 0, LIE)]); }
    const B: Part[] = [], C = [0xfff0c0, 0xff9a70, 0xfff0c0, 0x90d8ff]; for (const z of [-0.2, 0.2]) { for (let i = 0; i < N * 2; i++) { const a = i / (N * 2) * Math.PI * 2; B.push([new THREE.OctahedronGeometry(0.026, 0), C[i % 4]!, Mx(Math.cos(a) * RIM, Math.sin(a) * RIM, z)]); } for (let i = 0; i < 8; i++) for (let k = 1; k < 6; k++) { const a = i * Math.PI / 4, q = 0.15 + k * 0.24; B.push([new THREE.OctahedronGeometry(0.021, 0), C[(i + k) % 4]!, Mx(Math.cos(a) * q, Math.sin(a) * q, z)]); } }
    this.rim = new THREE.Mesh(merged(P), m); this.bulbs = new THREE.Mesh(merged(B), this.light); this.rim.castShadow = true;
    const cab: Part[] = [[cyl(0.17, 0.13, 0.12, 10), 0xffffff, Mx(0, -0.32, 0)], [new THREE.TorusGeometry(0.17, 0.012, 5, 18), 0xf0e0b0, Mx(0, -0.26, 0, LIE)], [new THREE.ConeGeometry(0.15, 0.08, 10), 0xffffff, Mx(0, 0.075, 0)]]; for (let i = 0; i < 4; i++) { const a = (i + 0.5) * LIE; cab.push([cyl(0.006, 0.006, 0.31, 4), 0xf0e0b0, Mx(Math.cos(a) * 0.14, -0.105, Math.sin(a) * 0.14)]); }
    const inst = (g: THREE.BufferGeometry) => { const o = new THREE.InstancedMesh(g, m, 8); o.frustumCulled = false; return o; }; this.cabins = inst(merged(cab)); this.cabins.castShadow = true; for (let i = 0; i < 8; i++) this.cabins.setColorAt(i, skinOf.setHex(PAINT[i]!));
    this.body = inst(merged([[cyl(0.042, 0.058, 0.15, 10), 0xffffff, Mx(0, -0.2, 0.02)], [cyl(0.015, 0.015, 0.13, 6), 0xffffff, Mx(0.075, -0.13, 0.05, 0.5, 0, -0.7)]])); this.head = inst(merged([[ball(0.066, 14, 10), 0xffffff, Mx(0, -0.065, 0.02)], [ball(0.07, 12, 8).scale(1, 0.78, 1), 0x4a3020, Mx(0, -0.043, 0.01)], [ball(0.009, 6, 5), 0x2a1a12, Mx(-0.024, -0.072, 0.083)], [ball(0.009, 6, 5), 0x2a1a12, Mx(0.024, -0.072, 0.083)]])); this.g.add(this.rim, this.bulbs, this.cabins, this.body, this.head);
  }
  /** `on` turns, `stuck` swings a little; `riders` = everybody in the cabins */
  update(on: boolean, stuck: boolean, riders: AgentView[], t: number, night: number) {
    const S = this.seat; for (let i = 0; i < 8; i++) if (S[i] && !riders.includes(S[i]!)) S[i] = undefined; for (const r of riders) if (!S.includes(r)) for (let k = 0; k < 8; k++) if (!S[k * 3 % 8]) { S[k * 3 % 8] = r; break; }
    const dt = Math.min(0.1, Math.max(0, t - this.last)); this.last = t; if (on && !stuck) this.a += dt * 0.16; this.rim.rotation.z = this.bulbs.rotation.z = this.a; const blink = on ? 0.9 + Math.sin(t * 3) * 0.1 : 0.42; this.light.color.setScalar((0.5 + night * 0.75) * blink); const D = this.d;
    for (let i = 0; i < 8; i++) { const a = this.a + i * Math.PI / 4; D.position.set(Math.cos(a) * RIM, Math.sin(a) * RIM, 0); D.rotation.set(0, 0, Math.sin(t * (stuck ? 1.9 : 1.1) + i) * (stuck ? 0.1 : on ? 0.045 : 0.01)); D.scale.setScalar(1); D.updateMatrix(); this.cabins.setMatrixAt(i, D.matrix); if (!S[i]) D.scale.setScalar(0.0001); D.updateMatrix(); this.body.setMatrixAt(i, D.matrix); this.head.setMatrixAt(i, D.matrix); }
    for (const m of [this.cabins, this.body, this.head]) m.instanceMatrix.needsUpdate = true; this.body.visible = this.head.visible = riders.length > 0;
    const key = S.map((r) => r?.info.id ?? "").join(); if (key !== this.who) { this.who = key; S.forEach((r, i) => { if (!r) return; this.body.setColorAt(i, skinOf.set(r.info.look.shirt)); this.head.setColorAt(i, skinOf.set(r.info.look.skin)); }); if (this.body.instanceColor) this.body.instanceColor.needsUpdate = true; if (this.head.instanceColor) this.head.instanceColor.needsUpdate = true; }
  }
}
