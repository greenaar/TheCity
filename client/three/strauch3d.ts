// [Bushes] Flowers, berries and catkins on the bushes near the camera (one draw call). Which bush is what, and when it flowers and bears, is in shared/bushes.ts;
// what has been picked is bare. The bushes themselves are drawn by props.ts.
import * as THREE from "three";
import type { BushesView, WorldMap } from "../../shared/protocol.ts";
import { BUSH, bushTile, kindOf, within, type BushKind } from "../../shared/bushes.ts";
import { rng } from "./models/kit.ts";
import { quality } from "./quality.ts";

const REACH = 26, STEP = 5, DOTS = quality === "niedrig" ? 7 : 13, MOST = quality === "niedrig" ? 1400 : 3600;
const LOBES = [[0, 0.13, 0, 0.17], [0.14, 0.09, 0.05, 0.13], [-0.12, 0.08, -0.06, 0.12], [0.02, 0.08, 0.14, 0.11]] as const; // as in props.ts bushGeo
const BLOOM: Record<BushKind, number[]> = { berry: [0xffffff, 0xffe4ee], herb: [0xb48ae0, 0xf4e27a], leaf: [0xe8f0a8], rod: [0xffd83a, 0xf0ecd0] };
const FRUIT: Record<BushKind, number[]> = { berry: [0xc8202e, 0x33408f, 0x5a1f4a], herb: [0xe08a30, 0xb48ae0], leaf: [0xa0713c], rod: [0xf0e4b8] };
const frac = (x: number) => x - Math.floor(x), hash = (a: number, b: number) => frac(Math.sin(a * 127.1 + b * 311.7) * 43758.5453);

export class BushFx {
  private mesh?: THREE.InstancedMesh; private key = ""; private at = { x: 1e9, z: 1e9 };
  constructor(private scene: THREE.Scene, private heightAt: (x: number, z: number) => number) {}
  update(map: WorldMap | null | undefined, v: BushesView | undefined, day: number, cam: { x: number; z: number }, dist: number, known: (x: number, z: number) => boolean) {
    if (!map || dist > 34) { if (this.mesh) this.mesh.visible = false; return; }
    const doy = day % 360, key = `${map.width},${map.props.length},${doy},${v?.picked.length ?? 0},${!!v?.worms}`; if (this.mesh) this.mesh.visible = this.mesh.count > 0;
    if (key === this.key && Math.hypot(cam.x - this.at.x, cam.z - this.at.z) < STEP) return; this.key = key; this.at = { x: cam.x, z: cam.z };
    if (!this.mesh) { this.mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ roughness: 0.45 }), MOST); this.mesh.frustumCulled = false; this.scene.add(this.mesh); }
    const M = this.mesh, bare = new Set(v?.picked ?? []), m4 = new THREE.Matrix4(), c = new THREE.Color(); let n = 0;
    for (const p of map.props) {
      if (p.kind !== "bush" || Math.abs(p.x - cam.x) > REACH || Math.abs(p.y - cam.z) > REACH || !known(p.x, p.y)) continue;
      const k = kindOf(map, p), bloom = within(BUSH[k].bloom, doy), ripe = within(BUSH[k].ripe, doy) && !bare.has(bushTile(map, p)); if (!bloom && !ripe || v?.worms && (p.v * 977) % 1 > 0.3) continue;
      const L = bloom ? BLOOM[k] : FRUIT[k], col = L[Math.floor(hash(p.v, 5) * L.length)]!, s = 0.75 + p.v * 0.6, y = this.heightAt(p.x, p.y), turn = rng(Math.floor(p.v * 1e6) + 7)() * 6.28 /* as props.ts turns it */, co = Math.cos(turn), si = Math.sin(turn), r = bloom ? 0.021 : k === "berry" ? 0.019 : 0.016;
      for (let i = 0; i < DOTS && n < MOST; i++) {
        const [lx, ly, lz, lr] = LOBES[i % LOBES.length]!, a = hash(p.v + i, 1) * Math.PI * 2, q = 0.15 + hash(p.v + i, 2) * 0.8, w = Math.sqrt(1 - q * q), R = lr * 0.88, px = (lx + Math.cos(a) * w * R) * s, pz = (lz + Math.sin(a) * w * R) * s;
        m4.makeScale(r * s, r * s * (bloom ? 0.6 : 1), r * s); m4.setPosition(p.x + px * co + pz * si, y + (ly + q * R * 0.9) * s, p.y - px * si + pz * co); M.setMatrixAt(n, m4); M.setColorAt(n, c.setHex(col)); n++;
      }
    }
    M.count = n; M.visible = n > 0; M.instanceMatrix.needsUpdate = true; if (M.instanceColor) M.instanceColor.needsUpdate = true;
  }
}
