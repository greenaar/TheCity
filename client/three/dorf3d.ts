// [Raising] [Fire crew] [Working animals] [Gas light] [Theatre] What these expansions show outside their houses (werk3d.ts draws it): the long table and the
// lifting poles, flames with a bucket chain, water butts, pigeons and the falcon, the balloon, and the entrance of the theatre on a play night.
import * as THREE from "three";
import type { Building } from "../../shared/protocol.ts";
import { Mx, box, cyl, merged, type Part } from "./bits.ts";

type P3 = { x: number; y: number; z: number };
const WOOD = 0x9a7a54, DARK = 0x5e4028, LINEN = 0xf4ecd8, GOLD = 0xd8a840, RED = 0xc8392c, C = [0xc83a3a, 0xe8c040, 0x3a7ac8, 0x4a9a5a];
const ball = (r: number, a = 9, b = 7) => new THREE.SphereGeometry(r, a, b);
/** pennants on a string between two poles, along x */
const garland = (P: Part[], w: number, y: number, z: number) => { for (const s of [-1, 1]) P.push([cyl(0.016, 0.02, y + 0.06, 6), DARK, Mx(s * w / 2, (y + 0.06) / 2, z)]); for (let i = 0; i < 13; i++) { const t = (i + 0.5) / 13, d = Math.sin(t * Math.PI) * 0.16; P.push([new THREE.ConeGeometry(0.045, 0.1, 3), C[i % 4]!, Mx((t - 0.5) * w, y - d - 0.05, z, Math.PI)]); } };
/** a long table with benches, bowls and jugs, a garland above it */
export function longTable(): Part[] { const P: Part[] = [[box(2.3, 0.04, 0.4), LINEN, Mx(0, 0.3, 0)], [box(2.3, 0.1, 0.41), LINEN, Mx(0, 0.26, 0)]]; for (const x of [-0.95, 0, 0.95]) P.push([box(0.05, 0.28, 0.34), DARK, Mx(x, 0.14, 0)]); for (const s of [-1, 1]) { P.push([box(2.2, 0.03, 0.14), WOOD, Mx(0, 0.17, s * 0.38)]); for (const x of [-0.9, 0.9]) P.push([box(0.04, 0.16, 0.12), DARK, Mx(x, 0.08, s * 0.38)]); } for (let i = 0; i < 9; i++) { const x = -1 + i * 0.25; P.push([cyl(0.045, 0.028, 0.035, 10), i % 2 ? 0xd8a070 : 0x8a5a3a, Mx(x, 0.335, i % 2 ? 0.1 : -0.1)]); if (i % 3 === 0) P.push([cyl(0.03, 0.036, 0.1, 10), 0x4a7a9a, Mx(x + 0.1, 0.37, 0)], [ball(0.05), 0xd8a050, Mx(x + 0.17, 0.35, 0.02)]); } garland(P, 2.6, 1.05, -0.52); return P; }
/** two lifting poles with a tackle, a heap of beams and a barrel of drinking water */
export function lifting(): Part[] { const P: Part[] = []; for (const s of [-1, 1]) P.push([cyl(0.026, 0.034, 1.7, 8), DARK, Mx(s * 0.26, 0.82, 0, 0, 0, s * 0.3)]); P.push([cyl(0.05, 0.05, 0.06, 10), GOLD, Mx(0, 1.56, 0, Math.PI / 2)], [box(0.012, 0.9, 0.012), 0xd8c8a0, Mx(0, 1.12, 0)], [box(0.9, 0.09, 0.09), WOOD, Mx(0.1, 0.64, 0, 0, 0.2, 0.08)]); for (let i = 0; i < 6; i++) P.push([box(1.1, 0.09, 0.09), i % 2 ? WOOD : 0xb08a5c, Mx(0.95, 0.05 + Math.floor(i / 3) * 0.1, -0.12 + (i % 3) * 0.12, 0, 0.12)]); P.push([cyl(0.11, 0.1, 0.24, 12), 0x8a6040, Mx(-0.8, 0.12, 0.1)], [cyl(0.095, 0.095, 0.01, 12), 0x5a9ab8, Mx(-0.8, 0.236, 0.1)]); return P; }
/** a board with the poster of the new play */
export function poster(): Part[] { return [[box(0.03, 0.62, 0.03), DARK, Mx(-0.2, 0.31, 0)], [box(0.03, 0.62, 0.03), DARK, Mx(0.2, 0.31, 0)], [box(0.44, 0.46, 0.024), WOOD, Mx(0, 0.46, 0)], [box(0.36, 0.39, 0.028), RED, Mx(0, 0.46, 0)], [box(0.27, 0.05, 0.032), LINEN, Mx(0, 0.59, 0)], [box(0.2, 0.02, 0.032), LINEN, Mx(0, 0.53, 0)], [ball(0.07).scale(0.85, 1.1, 0.3), GOLD, Mx(-0.06, 0.4, 0.014)], [ball(0.07).scale(0.85, 1.1, 0.3), LINEN, Mx(0.07, 0.37, 0.018)], [box(0.5, 0.02, 0.08), DARK, Mx(0, 0.7, 0)]]; }
/** red carpet and fire bowls in front of the theatre */
export function carpet(): Part[] { const P: Part[] = [[box(0.5, 0.012, 1.1), 0xa8282c, Mx(0, 0.02, 0)], [box(0.03, 0.014, 1.1), GOLD, Mx(-0.23, 0.021, 0)], [box(0.03, 0.014, 1.1), GOLD, Mx(0.23, 0.021, 0)]]; for (const s of [-1, 1]) P.push([cyl(0.02, 0.03, 0.5, 8), 0x3a3a3e, Mx(s * 0.42, 0.25, 0.3)], [cyl(0.09, 0.04, 0.08, 12), 0x3a3a3e, Mx(s * 0.42, 0.53, 0.3)]); return P; }
export const fireBowls = (): Part[] => [-1, 1].flatMap((s): Part[] => [[new THREE.ConeGeometry(0.06, 0.18, 7), 0xffa030, Mx(s * 0.42, 0.65, 0.3)], [new THREE.ConeGeometry(0.035, 0.12, 6), 0xffe890, Mx(s * 0.42, 0.63, 0.33)]]);
/** the balloon: striped silk, a net of ropes, a basket with sandbags and a flag */
export function balloon(): Part[] {
  const P: Part[] = [], R = 0.95, prof = Array.from({ length: 15 }, (_, i) => { const a = i / 14 * Math.PI, y = -Math.cos(a), r = Math.sin(a) * (y < 0 ? 1 + y * 0.28 : 1); return new THREE.Vector2(Math.max(0.05, r * R), y * R * 1.12); }); for (let i = 0; i < 12; i++) P.push([new THREE.LatheGeometry(prof, 3, i * Math.PI / 6, Math.PI / 6), [RED, LINEN, 0xe0a83a, LINEN][i % 4]!, Mx(0, 2.35, 0)]);
  P.push([new THREE.TorusGeometry(R + 0.006, 0.02, 6, 36), GOLD, Mx(0, 2.35, 0, Math.PI / 2)], [box(0.34, 0.24, 0.28), 0xa87a48, Mx(0, 0.12, 0)], [box(0.38, 0.04, 0.32), 0x7a5230, Mx(0, 0.25, 0)], [box(0.3, 0.01, 0.24), DARK, Mx(0, 0.246, 0)]); for (let i = 0; i < 8; i++) { const a = (i + 0.5) * Math.PI / 4, x0 = Math.cos(a) * 0.17, z0 = Math.sin(a) * 0.14, x1 = Math.cos(a) * 0.62, z1 = Math.sin(a) * 0.62, y0 = 0.26, y1 = 1.62, d = new THREE.Vector3(x1 - x0, y1 - y0, z1 - z0), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()); P.push([cyl(0.006, 0.006, d.length(), 4), 0xd8c8a0, new THREE.Matrix4().compose(new THREE.Vector3((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), q, new THREE.Vector3(1, 1, 1))]); } for (const [x, z] of [[-0.19, 0.1], [0.19, 0.1], [-0.19, -0.1], [0.19, -0.1]] as const) P.push([ball(0.045), 0xc8b080, Mx(x, 0.12, z)]); P.push([cyl(0.006, 0.006, 0.3, 4), DARK, Mx(0.19, 0.4, 0)], [box(0.16, 0.1, 0.006), 0x3a7ac8, Mx(0.27, 0.49, 0)]); return P;
}
/** two people in the basket */
export const crew = (n: number): Part[] => Array.from({ length: n }, (_, i): Part[] => { const x = n > 1 ? -0.07 + i * 0.14 : 0; return [[cyl(0.035, 0.05, 0.16, 8), [0x3a6a8a, 0x8a4a3a][i % 2]!, Mx(x, 0.32, 0)], [ball(0.042), 0xe8bc94, Mx(x, 0.44, 0)], [ball(0.044, 9, 5).scale(1, 0.6, 1), [0x4a3020, 0xb8863c][i % 2]!, Mx(x, 0.462, -0.004)]]; }).flat();
/** one bird with spread wings, towards +x; the wings are folded in update() by squeezing it */
const bird = (body: number, wing: number): Part[] => { const w = (s: number) => { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array([0.05, 0, 0, -0.05, 0, 0, -0.03, 0.09, s * 0.17, 0.05, 0, 0, -0.03, 0.09, s * 0.17, 0.03, 0.08, s * 0.15]), 3)); g.computeVertexNormals(); return g; }; return [[ball(0.034, 7, 5).scale(1.9, 0.9, 0.9), body, Mx()], [w(1), wing, Mx()], [w(-1), wing, Mx()], [box(0.05, 0.006, 0.05), wing, Mx(-0.08, 0, 0)]]; };
const flat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
/** pigeons that circle over the loft, and the falcon above the meadow */
export class Birds {
  private m?: THREE.InstancedMesh; private f?: THREE.Mesh; private o = new THREE.Object3D();
  constructor(private scene: THREE.Scene) {}
  update(at: P3 | undefined, n: number, hunt: P3 | undefined, t: number) {
    if (at && !this.m) { this.m = new THREE.InstancedMesh(merged(bird(0xe8e8f0, 0xb8bccc)), flat, 10); this.m.frustumCulled = false; this.scene.add(this.m); } if (this.m) { this.m.visible = !!at; if (at) { this.m.count = Math.min(10, n); for (let i = 0; i < this.m.count; i++) { const a = t * 0.62 + i * 0.23 + Math.sin(i * 5) * 0.2, r = 1.7 + Math.sin(t * 0.21 + i) * 0.35 + (i % 3) * 0.2; this.o.position.set(at.x + Math.cos(a) * r, at.y + 2 + Math.sin(t * 0.8 + i * 1.3) * 0.18 + (i % 4) * 0.1, at.z + Math.sin(a) * r); this.o.rotation.set(0, -a - Math.PI / 2, 0); this.o.scale.set(1, Math.sin(t * 13 + i * 1.7) * 1.1, 1); this.o.updateMatrix(); this.m.setMatrixAt(i, this.o.matrix); } this.m.instanceMatrix.needsUpdate = true; } }
    if (hunt && !this.f) { this.f = new THREE.Mesh(merged(bird(0x7a5a3a, 0x5a4230)), flat); this.scene.add(this.f); } if (!this.f) return; this.f.visible = !!hunt; if (!hunt) return; const k = (t * 0.09) % 1, dive = k > 0.8 ? Math.sin((k - 0.8) * 5 * Math.PI) : 0, a = t * 0.5; this.f.position.set(hunt.x + Math.cos(a) * 2.2 * (1 - dive * 0.7), hunt.y + 2.9 - dive * 2.5, hunt.z + Math.sin(a) * 2.2 * (1 - dive * 0.7)); this.f.rotation.set(0, -a - Math.PI / 2, dive * -0.9); this.f.scale.set(1.7, dive > 0.2 ? 0.5 : 1.1 + Math.sin(t * 5) * 0.7, 1.7);
  }
}
/** flames out of the windows and on the roof, and the buckets on their way from the well */
export class Blaze {
  private m?: THREE.InstancedMesh; private b?: THREE.InstancedMesh; private o = new THREE.Object3D();
  constructor(private scene: THREE.Scene) {}
  update(at: P3 | undefined, /** height of the eaves */ top: number, small: boolean, from: { x: number; z: number } | undefined, h: (x: number, z: number) => number, t: number) {
    if (!at) { if (this.m) this.m.visible = false; if (this.b) this.b.visible = false; return; }
    if (!this.m) { this.m = new THREE.InstancedMesh(merged([[new THREE.ConeGeometry(0.17, 0.6, 7), 0xff7a20, Mx(0, 0.3, 0)], [new THREE.ConeGeometry(0.1, 0.42, 6), 0xffd860, Mx(0.02, 0.24, 0.05)]]), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.88, depthWrite: false }), 14); this.m.frustumCulled = false; this.b = new THREE.InstancedMesh(merged([[cyl(0.06, 0.042, 0.1, 9), 0x8a5a36, Mx()], [cyl(0.054, 0.054, 0.008, 9), 0x6ab0d0, Mx(0, 0.05, 0)]]), flat, 10); this.b.frustumCulled = false; this.scene.add(this.m, this.b); }
    this.m.visible = true; for (let i = 0; i < 14; i++) { const wall = i % 2 === 0, k = i >> 1, a = wall ? (k % 4) * Math.PI / 2 : i * 2.4, r = wall ? 0.88 : 0.12 + (i % 5) * 0.12, side = wall ? (k < 4 ? -0.34 : 0.34) : 0, f = (wall ? 0.75 : 1.25) + Math.sin(t * (7 + i % 4) + i * 2) * 0.3; this.o.position.set(at.x + Math.cos(a) * r - Math.sin(a) * side, at.y + (wall ? top * (0.42 + (k % 3) * 0.22) : top + 0.8 - r * 0.8), at.z + Math.sin(a) * r + Math.cos(a) * side); this.o.rotation.set(Math.sin(t * 3 + i) * 0.12, t + i, Math.cos(t * 4 + i) * 0.12); this.o.scale.set(1.15, f, 1.15).multiplyScalar(small ? 0.8 : 1.3); this.o.updateMatrix(); this.m.setMatrixAt(i, this.o.matrix); } this.m.instanceMatrix.needsUpdate = true;
    this.b!.visible = !!from; if (!from) return; const D = Math.hypot(at.x - from.x, at.z - from.z), s = Math.min(1, 9 / D), x0 = at.x + (from.x - at.x) * s, z0 = at.z + (from.z - at.z) * s, e = 1 - 1.1 / Math.max(1.2, D * s); for (let i = 0; i < 10; i++) { const k = (t * 0.16 + i / 10) % 1, x = x0 + (at.x - x0) * k * e, z = z0 + (at.z - z0) * k * e; this.o.position.set(x, h(x, z) + 0.34 + Math.abs(Math.sin(k * 20)) * 0.1, z); this.o.rotation.set(0, 0, Math.sin(k * 20) * 0.2); this.o.scale.setScalar(1); this.o.updateMatrix(); this.b!.setMatrixAt(i, this.o.matrix); } this.b!.instanceMatrix.needsUpdate = true;
  }
}
/** a water butt at the corner of every house: one mesh for all of them */
export class Butts {
  private m?: THREE.InstancedMesh; private key = "";
  constructor(private scene: THREE.Scene) {}
  update(on: boolean, B: Building[], h: (x: number, z: number) => number) {
    if (!on) { if (this.m) this.m.visible = false; return; } const L = B.filter((b) => b.kind === "house" && b.construction === undefined), key = `${L.length},${L.at(-1)?.id}`; if (key === this.key && this.m) { this.m.visible = true; return; } this.key = key; if (this.m) { this.scene.remove(this.m); this.m.dispose(); this.m.geometry.dispose(); }
    this.m = new THREE.InstancedMesh(merged([[cyl(0.1, 0.09, 0.24, 11), 0x8a6040, Mx(0, 0.12, 0)], [cyl(0.103, 0.103, 0.02, 11), 0x4a4a4e, Mx(0, 0.18, 0)], [cyl(0.085, 0.085, 0.01, 11), 0x5a9ab8, Mx(0, 0.238, 0)]]), flat, L.length); this.m.castShadow = true; const m = new THREE.Matrix4(); L.forEach((b, i) => { const x = b.x + b.w - 0.08, z = b.y + b.h - 0.08; this.m!.setMatrixAt(i, m.makeTranslation(x, h(x, z), z)); }); this.m.computeBoundingSphere(); this.scene.add(this.m);
  }
}
