// [Coach] [Alchemy] [Steam] What the newest expansions show outside their houses (werk3d.ts draws it): the coach with its horses in the yard, the flywheel
// and the thick smoke of the engine, and fireworks over the square.
import * as THREE from "three";
import { Mx, box, cyl, type Part } from "./bits.ts";

const ball = (r: number, a = 10, b = 8) => new THREE.SphereGeometry(r, a, b), DARK = 0x3a2a20, GOLD = 0xd8a840;
/** the coach, 1.5 tiles long, pointing towards +x; two horses in front of it */
export function coach(): Part[] {
  const P: Part[] = [], R = 0x8a2f2a; P.push([box(0.46, 0.26, 0.3), R, Mx(-0.12, 0.36, 0)], [box(0.38, 0.05, 0.26), R, Mx(-0.12, 0.21, 0)], [box(0.5, 0.03, 0.34), DARK, Mx(-0.12, 0.505, 0)], [box(0.42, 0.012, 0.31), GOLD, Mx(-0.12, 0.3, 0)]); for (const s of [-1, 1]) { P.push([box(0.12, 0.12, 0.012), 0xffe0a0, Mx(-0.23, 0.42, s * 0.151)], [box(0.12, 0.12, 0.012), 0xffe0a0, Mx(-0.03, 0.42, s * 0.151)], [box(0.03, 0.03, 0.03), 0xffd070, Mx(0.13, 0.44, s * 0.17)]); for (const [x, r] of [[-0.33, 0.15], [0.13, 0.11]] as const) { P.push([new THREE.TorusGeometry(r, 0.014, 6, 18), GOLD, Mx(x, r + 0.01, s * 0.2)], [cyl(0.024, 0.024, 0.05, 8), DARK, Mx(x, r + 0.01, s * 0.2, Math.PI / 2)]); for (let i = 0; i < 4; i++) P.push([box(0.012, r * 2, 0.01), GOLD, Mx(x, r + 0.01, s * 0.2, 0, 0, i * Math.PI / 4)]); } }
  P.push([box(0.12, 0.03, 0.28), DARK, Mx(0.2, 0.36, 0)], [box(0.02, 0.14, 0.28), DARK, Mx(0.14, 0.43, 0)], [box(0.5, 0.02, 0.02), DARK, Mx(0.5, 0.2, 0)], [box(0.16, 0.09, 0.12), 0x7a5030, Mx(-0.24, 0.565, 0.05)], [box(0.12, 0.07, 0.16), 0x4a6a5a, Mx(-0.05, 0.555, -0.03)]);
  for (const [s, c] of [[-1, 0x7a4a2c], [1, 0x9a6a44]] as const) { const z = s * 0.1, x = 0.62; P.push([ball(0.085).scale(1.75, 1, 0.9), c, Mx(x, 0.33, z)], [cyl(0.032, 0.055, 0.2, 8), c, Mx(x + 0.17, 0.45, z, 0, 0, -0.55)], [ball(0.042).scale(1.7, 1, 0.9), c, Mx(x + 0.27, 0.53, z, 0, 0, -0.4)], [box(0.12, 0.05, 0.014), DARK, Mx(x + 0.13, 0.49, z, 0, 0, -0.95)], [box(0.02, 0.18, 0.02), DARK, Mx(x - 0.16, 0.26, z, 0, 0, -0.25)], [box(0.05, 0.19, 0.17), 0x5a3020, Mx(x + 0.07, 0.34, z)]); for (const u of [-0.1, 0.1]) for (const v of [-0.035, 0.035]) P.push([cyl(0.014, 0.012, 0.26, 6), c, Mx(x + u, 0.13, z + v)]); }
  return P;
}
/** flywheel with six spokes and a crank, turning around z */
export function flywheel(): Part[] { const P: Part[] = [[new THREE.TorusGeometry(0.27, 0.03, 8, 28), 0x3f4a46], [cyl(0.045, 0.045, 0.09, 12), 0xb8863c, Mx(0, 0, 0, Math.PI / 2)], [cyl(0.016, 0.016, 0.1, 8), 0xb8863c, Mx(0.12, 0, 0.05, Math.PI / 2)]]; for (let i = 0; i < 3; i++) P.push([box(0.022, 0.52, 0.022), 0x3f4a46, Mx(0, 0, 0, 0, 0, i * Math.PI / 3)]); return P; }

const SHELLS = 7, SPARKS = 90, COL = [0xff5a4a, 0x6ad8ff, 0xffd860, 0x8aff8a, 0xff8ae0, 0xffffff, 0xffa040];
/** seven rockets, one after the other: each climbs, bursts and falls as sparks. One draw call, made for the first feast. */
export class Fireworks {
  private pts?: THREE.Points; private dir = new Float32Array(SHELLS * SPARKS * 3);
  constructor(private scene: THREE.Scene) {}
  update(at: { x: number; y: number; z: number } | undefined, t: number) {
    if (!at) { if (this.pts) this.pts.visible = false; return; }
    if (!this.pts) {
      const g = new THREE.BufferGeometry(), n = SHELLS * SPARKS; g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(n * 3), 3)); for (let i = 0; i < n; i++) { const u = ((i % SPARKS) + 0.5) / SPARKS * 2 - 1, a = i * 2.39996, q = Math.sqrt(1 - u * u), v = 0.82 + ((i * 7919) % 97) / 97 * 0.36; this.dir[i * 3] = Math.cos(a) * q * v; this.dir[i * 3 + 1] = u * v; this.dir[i * 3 + 2] = Math.sin(a) * q * v; }
      this.pts = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.16, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); this.pts.frustumCulled = false; this.scene.add(this.pts);
    }
    this.pts.visible = true; const p = this.pts.geometry.getAttribute("position") as THREE.BufferAttribute, q = this.pts.geometry.getAttribute("color") as THREE.BufferAttribute, c = new THREE.Color();
    for (let s = 0; s < SHELLS; s++) {
      const T = t / 4.2 + s / SHELLS, k = T % 1, round = Math.floor(T) * 13 + s * 5, h = (n: number) => { const v = Math.sin(round * 12.9898 + n * 78.233) * 43758.5453; return v - Math.floor(v); }, x = at.x + (h(1) - 0.5) * 9, z = at.z + (h(2) - 0.5) * 5, top = at.y + 5.5 + h(3) * 2.8; c.setHex(COL[Math.floor(h(4) * COL.length)]!);
      for (let i = 0; i < SPARKS; i++) { const j = s * SPARKS + i; if (k < 0.24) { const u = k / 0.24; p.setXYZ(j, x + Math.sin(i + t * 20) * 0.02, at.y + 0.3 + (top - at.y - 0.3) * (1 - (1 - u) ** 2) - (i % 12) * 0.05 * (1 - u), z); const b = i < 12 ? (1 - i / 12) * 0.9 : 0; q.setXYZ(j, b, b * 0.75, b * 0.4); continue; } const u = (k - 0.24) / 0.76, r = (1.1 + h(5) * 0.9) * (1 - Math.exp(-u * 5)), f = Math.max(0, 1 - u) ** 1.4 * (u > 0.5 && (i + Math.floor(t * 12)) % 3 === 0 ? 0.25 : 1); p.setXYZ(j, x + this.dir[j * 3]! * r, top + this.dir[j * 3 + 1]! * r - u * u * 1.5, z + this.dir[j * 3 + 2]! * r); q.setXYZ(j, c.r * f, c.g * f, c.b * f); }
    }
    p.needsUpdate = true; q.needsUpdate = true;
  }
}
/** thick smoke of the engine: puffs that rise and drift */
export class Plume {
  private m?: THREE.InstancedMesh; private o = new THREE.Object3D();
  constructor(private scene: THREE.Scene) {}
  update(at: { x: number; y: number; z: number } | undefined, t: number, size = 1) {
    if (!at) { if (this.m) this.m.visible = false; return; } if (!this.m) { this.m = new THREE.InstancedMesh(ball(0.2, 9, 7), new THREE.MeshLambertMaterial({ color: 0x5c5853, transparent: true, opacity: 0.62, depthWrite: false }), 12); this.m.frustumCulled = false; this.scene.add(this.m); }
    this.m.visible = true; for (let i = 0; i < 12; i++) { const k = (t * 0.11 + i / 12) % 1; this.o.position.set(at.x + (k * 1.5 + Math.sin(i * 3 + t * 0.4) * 0.12 * k) * size, at.y + k * 1.9 * size, at.z + Math.cos(i * 2.1) * 0.2 * k * size); this.o.scale.setScalar(size * (0.35 + k * 1.7) * Math.min(1, (1 - k) * 3)); this.o.updateMatrix(); this.m.setMatrixAt(i, this.o.matrix); } this.m.instanceMatrix.needsUpdate = true;
  }
}
