// [Newcomers] [Rival town] [School of thought] [Medicine] [After dark] What happens in the lanes: pennants on the houses of the newcomers, a banner and
// a rope before a contest, the lectern of a debate (the speakers are real villagers), the cart of a quack, candle light at the secret circle, a covered lantern and barrels of smugglers.
import * as THREE from "three";
import type { Building, FolkId, Stats } from "../../shared/protocol.ts";
import { Mx, box, cyl, merged, type Part } from "./bits.ts";

const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }), glow = new THREE.MeshBasicMaterial({ color: 0xffc060 });
const WOOD = 0x8a6040, DARK = 0x5e4028, GOLD = 0xe0b040;
const COLS: Record<FolkId, [number, number]> = { sunhar: [0xd8862a, 0xf0d890], veyla: [0x3f7298, 0xf0f0ea], orrin: [0x8f3658, 0xe8c8b0] };
const ball = (r: number) => new THREE.SphereGeometry(r, 10, 8), wheel = (x: number, y: number, z: number, r = 0.16): Part[] => [[new THREE.TorusGeometry(r, 0.022, 6, 16), DARK, Mx(x, y, z)], ...[0, 1, 2].map((i): Part => [box(0.018, r * 1.9, 0.018), WOOD, Mx(x, y, z, 0, 0, i * Math.PI / 3)])];
const figure = (x: number, z: number, robe: number, hat: number, arm: number): Part[] => [[cyl(0.065, 0.145, 0.43, 10), robe, Mx(x, 0.215, z)], [ball(0.075), 0xe0b48c, Mx(x, 0.52, z)], [cyl(0.08, 0.088, 0.07, 10), hat, Mx(x, 0.6, z)], [cyl(0.023, 0.03, 0.26, 6), robe, Mx(x + arm * 0.12, 0.41, z + 0.03, 0, 0, arm * 1.9)]];
/** a string of pennants between two short poles */
function pennants(f: FolkId): Part[] { const [a, b] = COLS[f], P: Part[] = [[cyl(0.014, 0.018, 0.86, 6), DARK, Mx(-0.42, 0.43, 0)], [cyl(0.014, 0.018, 0.86, 6), DARK, Mx(0.42, 0.43, 0)]]; for (let i = 0; i < 7; i++) { const k = (i - 3) / 3.5, y = 0.82 - (1 - k * k) * 0.12; P.push([new THREE.ConeGeometry(0.05, 0.12, 3), i % 2 ? a : b, Mx(k * 0.42, y - 0.06, 0, Math.PI, 0, 0)]); if (i) P.push([box(0.13, 0.006, 0.006), DARK, Mx((k - 1 / 7) * 0.42, y, 0)]); } P.push([ball(0.045), a, Mx(-0.42, 0.88, 0)], [ball(0.045), b, Mx(0.42, 0.88, 0)]); return P; }
const contest = (): Part[] => { const P: Part[] = []; for (const [s, c] of [[-1, 0x3a7a4a], [1, 0xb0382e]] as const) { P.push([cyl(0.02, 0.026, 1.5, 8), DARK, Mx(s * 1.1, 0.75, 0)], [box(0.36, 0.56, 0.012), c, Mx(s * 1.1 - s * 0.2, 1.14, 0)], [ball(0.04), GOLD, Mx(s * 1.1, 1.53, 0)], [box(0.12, 0.12, 0.016), 0xf4ecd0, Mx(s * 1.1 - s * 0.2, 1.16, 0, 0, 0, Math.PI / 4)]); } P.push([cyl(0.018, 0.018, 1.9, 6), 0xc8a868, Mx(0, 0.05, 0.12, 0, 0, Math.PI / 2)], [box(0.05, 0.07, 0.07), 0xb0382e, Mx(0, 0.06, 0.12)]); return P; };
const lectern = (): Part[] => [[box(0.36, 0.04, 0.3), WOOD, Mx(0, 0.06, 0.22)], [cyl(0.035, 0.06, 0.34, 8), DARK, Mx(0, 0.22, 0.26)], [box(0.26, 0.02, 0.19), WOOD, Mx(0, 0.41, 0.26, -0.45)], [box(0.18, 0.018, 0.13), 0xf4ecd0, Mx(0, 0.43, 0.262, -0.45)]];
const quack = (): Part[] => { const P: Part[] = [[box(0.95, 0.06, 0.5), WOOD, Mx(0, 0.26, 0)], [box(0.95, 0.5, 0.05), 0x6a3a7a, Mx(0, 0.54, -0.22)], [box(1.06, 0.03, 0.62), 0xd8a02a, Mx(0, 0.92, 0.02, 0.12)], ...wheel(-0.3, 0.17, 0.27), ...wheel(0.3, 0.17, 0.27), ...wheel(-0.3, 0.17, -0.27), ...wheel(0.3, 0.17, -0.27), ...figure(0.66, 0.2, 0x5a2f6a, 0x1c1a20, -1)]; for (const s of [-1, 1]) P.push([cyl(0.018, 0.018, 0.64, 6), DARK, Mx(s * 0.45, 0.6, 0.2)]); for (let i = 0; i < 14; i++) { const c = [0x4a9a6a, 0xb0382e, 0x3a6a9a, 0xd8a02a][i % 4]!, x = -0.39 + (i % 7) * 0.13, y = i < 7 ? 0.35 : 0.62, z = i < 7 ? 0.12 : -0.17; P.push([cyl(0.028, 0.032, 0.1, 8), c, Mx(x, y, z)], [cyl(0.01, 0.014, 0.05, 6), 0xe8dcc0, Mx(x, y + 0.07, z)]); } P.push([box(0.8, 0.02, 0.1), WOOD, Mx(0, 0.56, -0.17)], [ball(0.05), GOLD, Mx(0, 1.0, 0)]); return P; };
const cargo = (): Part[] => { const P: Part[] = [...figure(-0.4, 0.1, 0x3a3834, 0x2a2826, 1), ...figure(0.44, -0.05, 0x45403a, 0x2a2826, -1)]; for (const [x, z] of [[0, 0], [0.2, 0.12], [-0.12, 0.22]] as const) P.push([cyl(0.09, 0.09, 0.2, 12), 0x7a5a3a, Mx(x, 0.1, z)], [cyl(0.094, 0.094, 0.02, 12), 0x3a3836, Mx(x, 0.05, z)], [cyl(0.094, 0.094, 0.02, 12), 0x3a3836, Mx(x, 0.15, z)]); P.push([box(0.24, 0.12, 0.18), 0x9a8460, Mx(0.1, 0.27, 0.05, 0, 0.3)]); return P; };

interface Spot { g: THREE.Object3D; lamp?: THREE.PointLight }
export class GassenFx {
  private live = new Map<string, Spot>(); private geo = new Map<string, THREE.BufferGeometry>(); private flags = new Map<string, THREE.Mesh>();
  constructor(private scene: THREE.Scene, private heightAt: (x: number, z: number) => number) {}
  private mesh(k: string, make: () => Part[]) { let g = this.geo.get(k); if (!g) this.geo.set(k, g = merged(make())); const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; return m; }
  private put(key: string, on: boolean, x: number, z: number, make: () => Part[], lamp?: [number, number]) {
    let s = this.live.get(key); if (!on) { if (s) { this.scene.remove(s.g); this.live.delete(key); } return undefined; }
    if (!s) { const g = new THREE.Group(); g.add(this.mesh(key, make)); s = { g }; if (lamp) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), glow); b.position.set(0, lamp[0], lamp[1]); g.add(b); s.lamp = new THREE.PointLight(0xffb050, 0, 4, 1.7); s.lamp.position.set(0, lamp[0] + 0.1, lamp[1]); g.add(s.lamp); } this.scene.add(g); this.live.set(key, s); }
    s.g.position.set(x, this.heightAt(x, z), z); return s;
  }
  update(st: Stats | undefined | null, buildings: Building[], plaza: { x: number; z: number }, clock: number, night: number) {
    // pennants in front of the houses of the newcomers
    const H = st?.newcomers?.homes ?? {}; for (const [id, m] of this.flags) if (!H[id] || m.name !== H[id]) { this.scene.remove(m); this.flags.delete(id); }
    for (const [id, f] of Object.entries(H)) { let m = this.flags.get(id); if (m) { m.rotation.z = Math.sin(clock * 1.3 + m.position.x) * 0.012; continue; } const b = buildings.find((q) => q.id === id); if (!b) continue; m = this.mesh(`f:${f}`, () => pennants(f)); m.name = f; const cx = b.x + b.w / 2, cz = b.y + b.h / 2, dx = b.door.x + 0.5 - cx, dz = b.door.y + 0.5 - cz, side = Math.abs(dx) / b.w > Math.abs(dz) / b.h, x = side ? cx + Math.sign(dx) * (b.w / 2 + 0.12) : cx - b.w * 0.24, z = side ? cz - b.h * 0.24 : cz + Math.sign(dz) * (b.h / 2 + 0.12); m.scale.setScalar(0.8); m.rotation.y = side ? Math.PI / 2 : 0; m.position.set(x, this.heightAt(x, z), z); this.scene.add(m); this.flags.set(id, m); }
    this.put("contest", !!st?.rival?.game, plaza.x + 0.5, plaza.z - 1.4, contest);
    const t = st?.thought, d = this.put("debate", !!t?.on, (t?.x ?? 0) + 0.5, (t?.y ?? 0) + 0.5, lectern, [0.62, 0.26]); if (d?.lamp) d.lamp.intensity = night * 3;
    const q = st?.medicine?.quack, c = this.put("quack", !!q, (q?.x ?? 0) + 0.5, (q?.y ?? 0) + 0.5, quack, [0.82, 0.2]); if (c?.lamp) c.lamp.intensity = night * 3;
    const r = st?.night?.run, s = this.put("cargo", !!r && night > 0.5, (r?.x ?? 0) + 0.5, (r?.y ?? 0) + 0.5, cargo, [0.34, 0.12]); if (s?.lamp) s.lamp.intensity = 1.1 + Math.sin(clock * 7) * 0.25;
    const h = st?.night?.house, b = h ? buildings.find((x) => x.id === h) : undefined, l = this.put("candle", !!b && night > 0.5, (b?.door.x ?? 0) + 0.5, (b?.door.y ?? 0) + 0.5, () => [[cyl(0.012, 0.012, 0.05, 6), 0xf4ecd0, Mx(0, 0.02, 0)]], [0.08, 0]); if (l?.lamp) l.lamp.intensity = 1.4 + Math.sin(clock * 9) * 0.3;
  }
}
