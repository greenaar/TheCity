// [Smaller download] What the scenes of the village (werk3d.ts) and those of the grown town (stadt3d.ts) have in common: things that stand somewhere, things
// that grow, and their materials.
import * as THREE from "three";
import { merged, type Part } from "./bits.ts";

export type H = (x: number, z: number) => number;
export const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, side: THREE.DoubleSide }), glow = new THREE.MeshBasicMaterial({ color: 0xffc060 }), shine = new THREE.MeshBasicMaterial({ vertexColors: true });
export const iceMat = new THREE.MeshStandardMaterial({ color: 0xbfe0f0, vertexColors: true, roughness: 0.12, metalness: 0.1 });
export const LEFT = Math.PI / 2, ball = (r: number) => new THREE.SphereGeometry(r, 10, 8);
export interface Spot { g: THREE.Group; key: string; lamp?: THREE.PointLight }
export class Things {
  protected live = new Map<string, Spot>(); protected geo = new Map<string, THREE.BufferGeometry>(); protected dummy = new THREE.Object3D();
  /** day of the year, 0–359 */ day = 100;
  constructor(protected scene: THREE.Scene, protected heightAt: H, protected surface: H = heightAt) {}
  protected mesh(g: THREE.BufferGeometry, m: THREE.Material = mat) { const o = new THREE.Mesh(g, m); o.castShadow = m === mat; o.receiveShadow = true; return o; }
  /** a thing with a shape that is shared and stays the same */
  protected put(id: string, kind: string | undefined, x: number, z: number, make: () => Part[], yaw = 0, lamp?: [number, number]): Spot | undefined {
    let s = this.live.get(id); if (s && s.key !== kind) { this.scene.remove(s.g); this.live.delete(id); s = undefined; } if (!kind) return undefined;
    if (!s) { let g = this.geo.get(kind); if (!g) this.geo.set(kind, g = merged(make())); s = { g: new THREE.Group(), key: kind }; s.g.add(this.mesh(g)); if (lamp) { const b = new THREE.Mesh(ball(0.02), glow); b.position.set(-0.12, lamp[0], lamp[1]); s.g.add(b); s.lamp = new THREE.PointLight(0xffb050, 0, 3, 1.7); s.lamp.position.set(0, lamp[0] + 0.12, lamp[1] + 0.05); s.g.add(s.lamp); } this.scene.add(s.g); this.live.set(id, s); }
    s.g.position.set(x, this.heightAt(x, z), z); s.g.rotation.y = yaw; return s;
  }
  /** a thing that is built anew whenever its key changes; parts in world coordinates */
  protected grown(id: string, key: string | undefined, make: () => Part[], m: THREE.Material = mat): THREE.Mesh | undefined {
    let s = this.live.get(id); if (s && s.key !== key) { this.scene.remove(s.g); (s.g.children[0] as THREE.Mesh | undefined)?.geometry.dispose(); this.live.delete(id); s = undefined; } if (!key) return undefined;
    if (!s) { const P = make(); s = { g: new THREE.Group(), key }; if (P.length) s.g.add(this.mesh(merged(P), m)); this.scene.add(s.g); this.live.set(id, s); } return s.g.children[0] as THREE.Mesh | undefined;
  }
  protected lampOver() { const l = new THREE.PointLight(0xffb060, 0, 11, 1.4); this.scene.add(l); return l; }
}
