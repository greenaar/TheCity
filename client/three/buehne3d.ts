// [Stage] The players' painted wagon on the square (Stats.stage from server/buehne.ts): a stage with a curtain that opens when they
// perform, three players who act (one always wears the crooked hat), lanterns at night.
import * as THREE from "three";
import type { StageView } from "../../shared/protocol.ts";
import { Mx, box, cyl, merged, type Part } from "./bits.ts";

const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide });
const RED = 0xb03a2e, GOLD = 0xe0b040, BLUE = 0x2e5a8a, WOOD = 0x8a6040, DARK = 0x5e4028;
const DECK = 0.36;

function player(robe: number, hat: number, crooked: boolean): THREE.Mesh {
  return new THREE.Mesh(merged([[cyl(0.045, 0.1, 0.3, 10), robe, Mx(0, 0.15, 0)], [new THREE.SphereGeometry(0.05, 10, 8), 0xe0b48c, Mx(0, 0.36, 0)], [cyl(0.004, 0.06, 0.13, 10), hat, Mx(crooked ? 0.02 : 0, 0.45, 0, 0, 0, crooked ? -0.4 : 0)],
    [cyl(0.016, 0.022, 0.18, 6), robe, Mx(0.09, 0.27, 0.02, 0, 0, 1.1)], [cyl(0.016, 0.022, 0.18, 6), robe, Mx(-0.09, 0.27, 0.02, 0, 0, -0.7)]]), mat);
}
export class BuehneFx {
  private g?: THREE.Group; private key = ""; private curtain: THREE.Mesh[] = []; private cast: THREE.Mesh[] = []; private light?: THREE.PointLight; private open = 0;
  constructor(private scene: THREE.Scene, private heightAt: (x: number, z: number) => number) {}
  private build() {
    const g = new THREE.Group(), P: Part[] = [[box(2.4, 0.05, 1.05), WOOD, Mx(0, DECK - 0.025, 0)], [box(2.4, 0.2, 0.03), BLUE, Mx(0, DECK - 0.12, 0.53)], [box(2.36, 1.15, 0.04), 0x3a5a4a, Mx(0, DECK + 0.57, -0.5)], [box(2.55, 0.05, 1.15), RED, Mx(0, DECK + 1.2, 0)], [box(2.5, 0.2, 0.03), RED, Mx(0, DECK + 1.08, 0.53)]];
    for (const x of [-1, 1]) for (const z of [-1, 1]) P.push([cyl(0.03, 0.035, 1.55, 8), GOLD, Mx(x * 1.17, 0.78, z * 0.49)]);
    for (const x of [-0.8, 0.8]) for (const z of [-0.45, 0.45]) { P.push([new THREE.TorusGeometry(0.2, 0.028, 6, 18), DARK, Mx(x, 0.21, z)]); for (let i = 0; i < 4; i++) P.push([box(0.02, 0.38, 0.02), GOLD, Mx(x, 0.21, z, 0, 0, i * Math.PI / 4)]); }
    for (let i = 0; i < 9; i++) P.push([new THREE.ConeGeometry(0.07, 0.13, 3), i % 2 ? GOLD : 0xf0e8d0, Mx(-1.12 + i * 0.28, DECK + 0.93, 0.545, Math.PI, 0, 0)]);
    // painted backdrop: hills, a sun, a little house
    P.push([new THREE.CircleGeometry(0.15, 20), GOLD, Mx(0.6, DECK + 0.82, -0.47)], [new THREE.CircleGeometry(0.55, 24, 0, Math.PI), 0x6a9a50, Mx(-0.55, DECK + 0.02, -0.468)], [new THREE.CircleGeometry(0.42, 24, 0, Math.PI), 0x4f8a48, Mx(0.35, DECK + 0.02, -0.464)], [box(0.2, 0.16, 0.01), 0xe8d8b0, Mx(-0.5, DECK + 0.62, -0.462)], [new THREE.ConeGeometry(0.15, 0.13, 4), RED, Mx(-0.5, DECK + 0.76, -0.45, 0, Math.PI / 4, 0)]);
    const m = new THREE.Mesh(merged(P), mat); m.castShadow = m.receiveShadow = true; g.add(m);
    this.curtain = [-1, 1].map((s) => { const geo = new THREE.PlaneGeometry(1.12, 0.95, 16, 1); const p = geo.getAttribute("position"); for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin((p.getX(i) + 0.56) * 28) * 0.025); const c = new THREE.Mesh(merged([[geo, 0xa02a3a, Mx(s * 0.56, 0, 0)]]), mat); c.position.set(0, DECK + 0.5, 0.45); g.add(c); return c; });
    this.cast = [player(BLUE, RED, true), player(0x7a3a6a, GOLD, false), player(0x4a6a3a, 0x3e3226, false)]; for (const p of this.cast) { p.castShadow = true; g.add(p); }
    this.light = new THREE.PointLight(0xffc070, 0, 6, 1.6); this.light.position.set(0, DECK + 0.85, 0.7); g.add(this.light); return g;
  }
  update(v: StageView | undefined, clock: number, dt: number, night: number) {
    const key = v ? `${v.x},${v.y}` : "";
    if (key !== this.key) { this.key = key; if (this.g) this.scene.remove(this.g); if (v) { this.g ??= this.build(); const x = v.x + 1.5, z = v.y + 0.9; this.g.position.set(x, this.heightAt(x, z), z); this.scene.add(this.g); this.open = v.on ? 1 : 0; } }
    if (!v || !this.g) return;
    this.open += ((v.on ? 1 : 0) - this.open) * (1 - Math.exp(-dt * 1.5));
    this.curtain.forEach((c, i) => { const s = i ? 1 : -1; c.scale.x = 1 - this.open * 0.8; c.position.x = s * this.open * 0.9; });
    this.cast.forEach((p, i) => { const t = clock * 0.7 + i * 2.1; p.visible = this.open > 0.05; p.position.set(-0.65 + i * 0.65 + Math.sin(t) * 0.16, DECK + Math.abs(Math.sin(clock * 5 + i)) * (Math.sin(t * 1.7) > 0.3 ? 0.045 : 0), 0.02 + Math.cos(t * 1.3) * 0.14); p.rotation.set(Math.max(0, Math.sin(t * 0.8) - 0.8) * 2.2, Math.sin(t * 1.1) * 0.9, Math.sin(clock * 2.6 + i) * 0.07); });
    this.light!.intensity = this.open * night * 5;
  }
}
