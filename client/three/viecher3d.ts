// [School trips] [Beekeeper] [Night market] [Bicycles] [Little zoo] [Electric light] What these expansions show outside their houses (werk3d.ts, `sixth`):
// bees, paper lanterns and lanterns that rise, running machines under their riders, the animals of the zoo, arc lamps on the square, a class with a rope.
import * as THREE from "three";
import type { Building, ZooAnimal } from "../../shared/protocol.ts";
import type { AgentView } from "../state.ts";
import { Mx, box, cyl, merged, type Part } from "./bits.ts";

type H = (x: number, z: number) => number;
const WOOD = 0x9a7a54, DARK = 0x5e4028, IRON = 0x3a3a40, ball = (r: number, a = 10, b = 7) => new THREE.SphereGeometry(r, a, b), PAPER = [0xff8a4a, 0xffd060, 0xff6a6a, 0x9ad8ff, 0xb8f090];
const eye = (x: number, y: number, z: number, r = 0.009): Part => [ball(r, 6, 5), 0x18120e, Mx(x, y, z)];
/** animals, feet on the ground, looking to +x */
export const BEASTS: Record<ZooAnimal["k"], () => Part[]> = {
  bear: () => { const F = 0x6a4428, P: Part[] = [[ball(0.17, 14, 10).scale(1.45, 1, 0.95), F, Mx(0, 0.25, 0)], [ball(0.12, 12, 9), F, Mx(0.13, 0.32, 0)], [ball(0.095, 12, 9), F, Mx(0.27, 0.37, 0)], [cyl(0.034, 0.05, 0.09, 10), 0xb08a5c, Mx(0.355, 0.35, 0, 0, 0, -Math.PI / 2)], [ball(0.018, 7, 5), 0x1a1210, Mx(0.402, 0.36, 0)], [ball(0.03, 7, 5), F, Mx(-0.25, 0.29, 0)]]; for (const s of [-1, 1]) { P.push([ball(0.032, 8, 6), 0x553520, Mx(0.24, 0.455, s * 0.065)], eye(0.345, 0.4, s * 0.038)); for (const x of [-0.14, 0.14]) P.push([cyl(0.052, 0.058, 0.19, 9), 0x5e3c22, Mx(x, 0.095, s * 0.09)]); } return P; },
  parrot: () => { const P: Part[] = [[ball(0.05, 10, 8).scale(0.85, 1.35, 0.85), 0xd8362c, Mx(0, 0.075, 0, 0, 0, -0.25)], [ball(0.037), 0xd8362c, Mx(0.025, 0.155, 0)], [new THREE.ConeGeometry(0.016, 0.045, 6), 0xf0e0b8, Mx(0.066, 0.145, 0, 0, 0, -2.1)], [box(0.13, 0.014, 0.035), 0x2a6ad0, Mx(-0.07, 0.0, 0, 0, 0, 0.95)]]; for (const s of [-1, 1]) P.push([ball(0.045, 8, 6).scale(0.8, 1.3, 0.25), 0x2f9a4a, Mx(-0.012, 0.075, s * 0.04, 0, 0, -0.25)], [ball(0.016, 6, 5), 0xf4ecd8, Mx(0.036, 0.163, s * 0.026)], eye(0.042, 0.165, s * 0.038, 0.007)); return P; },
  monkey: () => { const F = 0x8a5a34, S = 0xe0b48c, P: Part[] = [[ball(0.07, 10, 8).scale(0.9, 1.15, 0.9), F, Mx(0, 0.15, 0)], [ball(0.058), F, Mx(0.03, 0.265, 0)], [ball(0.043).scale(0.6, 0.9, 1), S, Mx(0.065, 0.258, 0)], [new THREE.TorusGeometry(0.06, 0.012, 5, 12, 4.4), F, Mx(-0.1, 0.16, 0, 0, 0, 1.2)]]; for (const s of [-1, 1]) P.push([ball(0.022, 7, 5), S, Mx(0.02, 0.27, s * 0.06)], eye(0.093, 0.274, s * 0.017, 0.007), [cyl(0.014, 0.014, 0.15, 6), F, Mx(0.05, 0.13, s * 0.07, 0, 0, 0.5)], [cyl(0.018, 0.018, 0.09, 6), F, Mx(0.03, 0.045, s * 0.04)]); return P; },
  goat: () => { const F = 0xb09a78, P: Part[] = [[ball(0.1, 12, 8).scale(1.55, 0.95, 0.85), F, Mx(0, 0.25, 0)], [cyl(0.04, 0.062, 0.15, 9), F, Mx(0.15, 0.34, 0, 0, 0, -0.55)], [ball(0.05).scale(1.45, 0.9, 0.8), F, Mx(0.23, 0.41, 0, 0, 0, -0.35)], [new THREE.ConeGeometry(0.02, 0.07, 6), 0xe8dcc0, Mx(0.255, 0.345, 0, Math.PI)], [ball(0.024, 6, 5), 0xe8dcc0, Mx(-0.16, 0.3, 0)]]; for (const s of [-1, 1]) { P.push([new THREE.TorusGeometry(0.11, 0.017, 6, 12, 2.1), 0x5a4a38, Mx(0.1, 0.45, s * 0.032, s * 0.18, 0, 0.1)], eye(0.262, 0.43, s * 0.038)); for (const x of [-0.11, 0.1]) P.push([cyl(0.016, 0.018, 0.19, 6), 0x8a7654, Mx(x, 0.095, s * 0.05)]); } return P; },
  peacock: () => { const B = 0x1f5ab8, P: Part[] = [[ball(0.065, 10, 8).scale(1.4, 1, 0.9), B, Mx(0, 0.14, 0)], [cyl(0.016, 0.034, 0.15, 8), B, Mx(0.075, 0.235, 0, 0, 0, -0.2)], [ball(0.027), B, Mx(0.095, 0.315, 0)], [new THREE.ConeGeometry(0.01, 0.035, 5), 0xd8c080, Mx(0.13, 0.312, 0, 0, 0, -Math.PI / 2)], eye(0.112, 0.322, 0.02, 0.005), eye(0.112, 0.322, -0.02, 0.005)]; for (let i = 0; i < 13; i++) { const a = (i - 6) * 0.2, L = 0.34; P.push([box(0.008, L, 0.05), i % 2 ? 0x2f8a5a : 0x3a9a6a, new THREE.Matrix4().makeTranslation(-0.07, 0.13, 0).multiply(Mx(0, 0, 0, a, 0, 0.16)).multiply(Mx(0, L / 2, 0))], [cyl(0.024, 0.024, 0.012, 9), 0xe0b840, new THREE.Matrix4().makeTranslation(-0.07, 0.13, 0).multiply(Mx(0, 0, 0, a, 0, 0.16)).multiply(Mx(0, L, 0, 0, 0, Math.PI / 2))], [cyl(0.012, 0.012, 0.018, 8), 0x1f3a9a, new THREE.Matrix4().makeTranslation(-0.07, 0.13, 0).multiply(Mx(0, 0, 0, a, 0, 0.16)).multiply(Mx(0, L, 0, 0, 0, Math.PI / 2))]); } for (const s of [-1, 1]) P.push([cyl(0.006, 0.006, 0.09, 4), 0x8a7a5a, Mx(0, 0.045, s * 0.025)]); return P; },
  tortoise: () => { const G = 0x7a8a4a, P: Part[] = [[new THREE.SphereGeometry(0.1, 12, 7, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.2, 0.8, 1), 0x6a5a30, Mx(0, 0.04, 0)], [cyl(0.115, 0.115, 0.018, 14).scale(1.08, 1, 0.92), 0x4a3e22, Mx(0, 0.04, 0)], [ball(0.03).scale(1.3, 1, 1), G, Mx(0.15, 0.065, 0)], eye(0.176, 0.075, 0.018, 0.005), eye(0.176, 0.075, -0.018, 0.005)]; for (const x of [-0.07, 0.07]) for (const s of [-1, 1]) P.push([ball(0.028, 7, 5), G, Mx(x, 0.02, s * 0.075)]); return P; },
};
/** the running machine: two wheels with spokes, a beam with a saddle, a handlebar; looking to +z like the people */
function machine(): Part[] {
  const P: Part[] = []; for (const z of [-0.17, 0.17]) { P.push([new THREE.TorusGeometry(0.1, 0.011, 6, 20), DARK, Mx(0, 0.11, z, 0, Math.PI / 2)], [cyl(0.016, 0.016, 0.05, 8), IRON, Mx(0, 0.11, z, 0, 0, Math.PI / 2)]); for (let i = 0; i < 4; i++) P.push([cyl(0.004, 0.004, 0.19, 4), WOOD, Mx(0, 0.11, z, i * Math.PI / 4)]); for (const s of [-1, 1]) P.push([box(0.01, 0.11, 0.016), IRON, Mx(s * 0.022, 0.155, z)]); }
  P.push([box(0.045, 0.022, 0.4), 0xa8682c, Mx(0, 0.21, 0)], [ball(0.04, 9, 6).scale(0.9, 0.35, 1.5), 0x5a2a20, Mx(0, 0.235, -0.03)], [cyl(0.008, 0.008, 0.11, 5), IRON, Mx(0, 0.265, 0.15)], [box(0.19, 0.014, 0.014), IRON, Mx(0, 0.32, 0.14)]); for (const s of [-1, 1]) P.push([box(0.035, 0.02, 0.02), DARK, Mx(s * 0.09, 0.32, 0.138)]); return P;
}
/** a machine under everybody who rides and is on the move */
export class Bikes {
  private m?: THREE.InstancedMesh; private o = new THREE.Object3D(); private turn = new Map<string, number>();
  constructor(private scene: THREE.Scene) {}
  update(ids: string[] | undefined, agents: Map<string, AgentView>, h: H) {
    if (!ids?.length) { if (this.m) this.m.visible = false; return; } if (!this.m) { this.m = new THREE.InstancedMesh(merged(machine()), new THREE.MeshLambertMaterial({ vertexColors: true }), 24); this.m.castShadow = true; this.m.frustumCulled = false; this.scene.add(this.m); }
    let n = 0; for (const id of ids) { const a = agents.get(id); if (!a?.st || a.st.inside || !a.st.moving || n >= 24) continue; /* no state yet right after loading */ const dx = a.tx - a.fx, dz = a.ty - a.fy; if (Math.hypot(dx, dz) < 0.02) continue; this.turn.set(id, Math.atan2(dx, dz)); this.o.position.set(a.x, h(a.x, a.y) + 0.01, a.y); this.o.rotation.set(0, this.turn.get(id)!, 0); this.o.updateMatrix(); this.m.setMatrixAt(n++, this.o.matrix); } this.m.count = n; this.m.visible = n > 0; if (n) this.m.instanceMatrix.needsUpdate = true;
  }
}
/** bees: a few dots that circle; `k` = how wide the cloud is */
export class Bees {
  private p?: THREE.Points; private n: number;
  constructor(private scene: THREE.Scene, n: number, private k: number, private size: number) { this.n = n; }
  update(at: { x: number; y: number; z: number } | undefined, t: number) {
    if (!at) { if (this.p) this.p.visible = false; return; } if (!this.p) { this.p = new THREE.Points(new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(new Float32Array(this.n * 3), 3)), new THREE.PointsMaterial({ color: 0xffb020, size: this.size })); this.p.frustumCulled = false; this.scene.add(this.p); }
    this.p.visible = true; this.p.position.set(at.x, at.y, at.z); const A = this.p.geometry.getAttribute("position") as THREE.BufferAttribute; for (let i = 0; i < this.n; i++) { const u = t * (0.9 + (i % 5) * 0.23) + i * 2.4, r = this.k * (0.35 + 0.65 * ((i * 0.618) % 1)); A.setXYZ(i, Math.cos(u) * r, Math.sin(u * 1.7 + i) * this.k * 0.4 + Math.sin(t * 9 + i) * 0.015, Math.sin(u * 1.13) * r); } A.needsUpdate = true;
  }
}
/** the cluster of bees in a tree, a basket below */
export function cluster(): Part[] { return [[cyl(0.03, 0.045, 0.9, 7), DARK, Mx(-0.2, 0.45, 0)], [cyl(0.014, 0.022, 0.5, 6), DARK, Mx(-0.02, 0.84, 0, 0, 0, -1.35)], [ball(0.22, 10, 8), 0x5a8a3a, Mx(-0.26, 1.02, 0)], [ball(0.16, 10, 8), 0x6a9a48, Mx(-0.06, 1.06, 0.06)], [ball(0.075, 10, 8).scale(0.9, 1.7, 0.9), 0x6a4a18, Mx(0.12, 0.76, 0)], [cyl(0.12, 0.09, 0.14, 12), 0xc8a05a, Mx(0.14, 0.07, 0.16)]]; }
/** where a pole can stand: on an ellipse round the square, moved in or out where a building is in the way */
function spot(cx: number, cz: number, a: number, rx: number, rz: number, B: Building[]): [number, number] {
  let x = cx, z = cz; for (const k of [1, 0.9, 1.1, 0.8, 1.2, 0.7, 0.6]) { x = cx + Math.cos(a) * rx * k; z = cz + Math.sin(a) * rz * k; if (!B.some((b) => x > b.x - 0.2 && x < b.x + b.w + 0.2 && z > b.y - 0.2 && z < b.y + b.h + 0.2)) break; } return [x, z];
}
/** strings between eight poles round the square (`ropes`), the paper lanterns on them (`lamps`, they glow) */
export function lanterns(cx: number, cz: number, h: H, B: Building[]): { ropes: Part[]; lamps: Part[] } {
  const ropes: Part[] = [], lamps: Part[] = [], N = 8, T: THREE.Vector3[] = []; for (let i = 0; i < N; i++) { const a = i * Math.PI * 2 / N, [x, z] = spot(cx, cz, a, 3.7, 3, B); ropes.push([cyl(0.018, 0.028, 1.6, 7), DARK, Mx(x, h(x, z) + 0.8, z)]); T.push(new THREE.Vector3(x, h(x, z) + 1.56, z)); } let k = 0;
  const string = (a: THREE.Vector3, b: THREE.Vector3, n: number, sag: number) => { const at = (t: number) => a.clone().lerp(b, t).setY(a.y + (b.y - a.y) * t - sag * 4 * t * (1 - t)); for (let i = 0; i < n * 2; i++) { const p = at(i / n / 2), q = at((i + 1) / n / 2), d = q.clone().sub(p); ropes.push([cyl(0.005, 0.005, d.length(), 3), 0x3a3028, new THREE.Matrix4().compose(p.clone().add(q).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, 1, 1))]); } for (let i = 0; i < n; i++) { const p = at((i + 0.5) / n), c = PAPER[k++ % 5]!, big = k % 3 === 0 ? 1.3 : 1; lamps.push([ball(0.062, 9, 7).scale(1, 1.18, 1), c, Mx(p.x, p.y - 0.09 * big, p.z, 0, 0, 0, big)]); } };
  for (let i = 0; i < N; i++) string(T[i]!, T[(i + 1) % N]!, 4, 0.16); for (let i = 0; i < N / 2; i++) string(T[i]!, T[i + N / 2]!, 7, 0.3); return { ropes, lamps };
}
/** lanterns with wishes that rise into the night */
export class Wishes {
  private m?: THREE.InstancedMesh; private o = new THREE.Object3D();
  constructor(private scene: THREE.Scene) {}
  update(at: { x: number; y: number; z: number } | undefined, t: number) {
    if (!at) { if (this.m) this.m.visible = false; return; } const N = 46; if (!this.m) { this.m = new THREE.InstancedMesh(merged([[cyl(0.075, 0.055, 0.15, 9), 0xffc070, Mx()], [cyl(0.03, 0.075, 0.03, 9), 0xffe0a0, Mx(0, 0.09, 0)]]), new THREE.MeshBasicMaterial({ vertexColors: true }), N); this.m.frustumCulled = false; this.scene.add(this.m); } this.m.visible = true;
    for (let i = 0; i < N; i++) { const k = (t * 0.02 + i * 0.618) % 1, a = i * 2.4, r = 0.6 + (i % 7) * 0.42 + k * 3; this.o.position.set(at.x + Math.cos(a) * r + k * 5, at.y + 0.5 + k * 13, at.z + Math.sin(a) * r + Math.sin(t * 0.3 + i) * 0.3); this.o.scale.setScalar(Math.min(1, k * 12, (1 - k) * 6)); this.o.updateMatrix(); this.m.setMatrixAt(i, this.o.matrix); } this.m.instanceMatrix.needsUpdate = true;
  }
}
/** arc lamps round the square: masts with a curved arm (`masts`), the bulbs (`bulbs`, white hot) */
export function arcs(cx: number, cz: number, n: number, h: H, B: Building[]): { masts: Part[]; bulbs: Part[] } {
  const masts: Part[] = [], bulbs: Part[] = []; for (let i = 0; i < n; i++) { const a = (i + 0.5) * Math.PI / 4, [x, z] = spot(cx, cz, a, 4.1, 3.4, B), y = h(x, z), M = Mx(x, y, z, 0, Math.PI - a), at = (m: THREE.Matrix4) => M.clone().multiply(m); masts.push([cyl(0.05, 0.075, 0.16, 10), IRON, at(Mx(0, 0.08, 0))], [cyl(0.02, 0.034, 1.9, 9), IRON, at(Mx(0, 1.02, 0))], [new THREE.TorusGeometry(0.17, 0.014, 6, 14, Math.PI), IRON, at(Mx(0.17, 1.96, 0))], [cyl(0.03, 0.1, 0.07, 12), 0x2f4a42, at(Mx(0.34, 1.93, 0))]); bulbs.push([ball(0.062, 12, 9), 0xffffff, at(Mx(0.34, 1.85, 0))]); } return { masts, bulbs };
}
