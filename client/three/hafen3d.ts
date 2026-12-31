// [Harbour] The sea comes alive (Stats.harbour from server/hafen.ts): the jetty, ships at their moorings, ships that sail out in the morning
// and come home in the evening, a hull on the slipway, and the turning beam of the lighthouse at night.
// Ships leave past the northern or southern edge of the map, away from the road bridge; the sea is the western edge (shared/landscape.ts).
import * as THREE from "three";
import type { Building, HarbourView, ShipOut, WorldMap } from "../../shared/protocol.ts";
import { Mx, box, cyl, merged, type Part } from "./bits.ts";
import { hull } from "./fluss3d.ts";
import { LAMP } from "./models/kueste.ts";

const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide });
const DARK = 0x5e4028, PLANK = 0xa98058, STRIPE = [0xb3402e, 0x3a6a8a, 0x4a7a3e, 0xc08a30];
const ease = (k: number) => k * k * (3 - 2 * k), clamp = (k: number) => Math.max(0, Math.min(1, k));
/** minutes of the day: casting off, out of sight; coming into sight on the last evening, made fast */
const OUT = [450, 640] as const, IN = [990, 1200] as const;

function sail(w: number, h: number, col: number, y: number, z: number): Part[] {
  const g = new THREE.PlaneGeometry(w, h, 8, 3), p = g.getAttribute("position"); for (let i = 0; i < p.count; i++) p.setZ(i, 0.16 * (1 - (p.getX(i) / (w / 2)) ** 2) * (1 - (p.getY(i) / h) ** 2)); g.computeVertexNormals();
  return [[g, col, Mx(0, y, z)], [cyl(0.014, 0.014, w * 1.08, 6), DARK, Mx(0, y + h / 2, z - 0.01, 0, 0, Math.PI / 2)]];
}
function shipParts(): { body: THREE.BufferGeometry; rig: THREE.BufferGeometry } {
  const B: Part[] = [...hull(2.3, 0.78, 0.36, 0x7a4e30), [box(0.62, 0.02, 1.7), PLANK, Mx(0, 0.24, -0.05)], [box(0.58, 0.16, 0.42), 0x8a5e3a, Mx(0, 0.4, -0.82)], [box(0.64, 0.025, 0.48), DARK, Mx(0, 0.49, -0.82)], [box(0.82, 0.03, 0.03), 0xd8b050, Mx(0, 0.36, -1.06)], [cyl(0.018, 0.03, 0.75, 8), DARK, Mx(0, 0.5, 1.28, 1.15)]];
  for (let i = 0; i < 3; i++) B.push([box(0.17, 0.14, 0.17), i % 2 ? 0xb08a58 : 0x9a7048, Mx(i % 2 ? 0.12 : -0.12, 0.32, -0.25 + i * 0.2)]);
  for (const [z, h] of [[0.42, 1.55], [-0.38, 1.75]] as const) B.push([cyl(0.022, 0.036, h, 8), DARK, Mx(0, 0.24 + h / 2, z)]);
  return { body: merged(B), rig: merged([...sail(0.95, 0.66, 0xf0e6cc, 1.02, 0.47), ...sail(0.7, 0.36, 0xe8dcc0, 1.56, 0.46), ...sail(1.05, 0.74, 0xf0e6cc, 1.08, -0.33), ...sail(0.78, 0.4, 0xe8dcc0, 1.68, -0.34)]) };
}
interface Craft { g: THREE.Group; rig: THREE.Mesh; lamp: THREE.Mesh }

export class HafenFx {
  private jetty?: THREE.Mesh; private key = ""; private at?: { x: number; z: number; end: number; exit: number }; private crafts = new Map<number, Craft>(); private geo?: ReturnType<typeof shipParts>; private yard?: THREE.Mesh; private beam?: THREE.Group;
  constructor(private scene: THREE.Scene, private heightAt: (x: number, z: number) => number, private water: (x: number, z: number) => number) {}
  update(v: HarbourView | undefined, map: WorldMap | undefined, buildings: Building[], T: number, clock: number, night: number) {
    const b = v && map?.land === "coast" ? buildings.find((q) => q.kind === "hafen" && q.construction === undefined) : undefined, key = b ? `${b.x},${b.y},${map!.height}` : "";
    if (key !== this.key) { this.key = key; this.clear(); if (b) this.build(b, map!); }
    this.light(buildings, clock, night); if (!v || !this.at) return;
    const live = new Set<number>(); v.ships.forEach((s, i) => { if (s.state === "yard") return; const p = this.place(s, i, T); if (!p) return; live.add(s.id); this.show(s, p, clock, night); }); for (const [id, c] of this.crafts) if (!live.has(id)) { this.scene.remove(c.g); c.rig.geometry !== this.geo?.rig && c.rig.geometry.dispose(); this.crafts.delete(id); }
    const y = v.ships.find((s) => s.state === "yard"); if (this.yard) { this.yard.visible = !!y; }
  }
  private clear() { for (const m of [this.jetty, this.yard]) if (m) { this.scene.remove(m); m.geometry.dispose(); } this.jetty = this.yard = undefined; this.at = undefined; for (const c of this.crafts.values()) this.scene.remove(c.g); this.crafts.clear(); }
  private build(b: Building, map: WorldMap) {
    const z = b.y + b.h / 2; let x = b.x; while (x > 1 && this.heightAt(x, z) > this.water(0.5, z) + 0.05) x -= 0.1; const wl = this.water(0.5, z), y = wl + 0.2, end = Math.max(1.1, x - 3), from = Math.min(b.x, x + 1.2), len = from - end, P: Part[] = [], n = Math.ceil(len / 0.14);
    for (let i = 0; i < n; i++) P.push([box(0.125, 0.035, 0.8), i % 3 ? PLANK : 0x96704c, Mx(from - (i + 0.5) * (len / n), y, z)]); const k = Math.max(2, Math.round(len / 0.9)); for (let i = 0; i <= k; i++) for (const s of [-1, 1]) P.push([cyl(0.04, 0.05, 1.1, 8), DARK, Mx(from - 0.1 - i * (len - 0.2) / k, y - 0.32 + (i % 2 ? 0.12 : 0), z + s * 0.42)]);
    P.push([box(0.9, 0.035, 2.4), PLANK, Mx(end + 0.3, y, z)]); for (const s of [-1, 1]) P.push([cyl(0.045, 0.05, 1.2, 8), DARK, Mx(end + 0.3, y - 0.3, z + s * 1.15)], [box(0.2, 0.18, 0.2), 0xb08a58, Mx(end + 0.45, y + 0.1, z + s * 0.75)]);
    this.jetty = new THREE.Mesh(merged(P), mat); this.jetty.castShadow = this.jetty.receiveShadow = true; this.scene.add(this.jetty); 
    // out to the side where no road bridge crosses the water
    const W = map.width; let pier = -1; for (let q = 1; q < map.height - 1; q++) if (map.terrain[q * W] === "road" && map.terrain[(q - 1) * W] === "water") { pier = q; break; } this.at = { x, z, end, exit: pier >= 0 && z > pier ? map.height + 2.5 : -2.5 };
    // the next hull on the slipway: keel and ribs, half planked
    const R: Part[] = [[box(0.07, 0.08, 1.9), DARK, Mx(0, 0.14, 0)]]; for (let i = 0; i < 8; i++) { const w = 0.34 * Math.sin(Math.PI * (0.12 + i * 0.108)); for (const s of [-1, 1]) R.push([box(0.04, 0.44, 0.05), 0xb88a58, Mx(s * w, 0.34, -0.85 + i * 0.24, 0, 0, -s * 0.35)]); } for (const s of [-1, 1]) R.push([box(0.02, 0.1, 1.3), PLANK, Mx(s * 0.3, 0.22, 0, 0, 0, -s * 0.35)], [box(0.02, 0.1, 1.1), PLANK, Mx(s * 0.35, 0.33, 0, 0, 0, -s * 0.35)]); for (const q of [-0.6, 0, 0.6]) R.push([box(0.9, 0.06, 0.08), DARK, Mx(0, 0.05, q)]);
    this.yard = new THREE.Mesh(merged(R), mat); this.yard.castShadow = true; const yz = z + (b.y > 6 ? -2.6 : 2.6); let yx = x + 0.9; while (yx < x + 3 && this.heightAt(yx, yz) < wl + 0.05) yx += 0.1; this.yard.position.set(yx, this.heightAt(yx, yz), yz); this.yard.rotation.y = Math.PI / 2; this.scene.add(this.yard);
  }
  /** where a ship is right now; undefined = beyond the horizon */
  private place(s: ShipOut, i: number, T: number): { x: number; z: number; yaw: number; sails: number } | undefined {
    const A = this.at!, side = i % 2 ? 1 : -1, home = { x: A.end - 0.35 + (i === 2 ? 1.6 : 0), z: A.z + (i === 2 ? 1.9 : side * 1.35) }, way = (k: number) => { const out = Math.max(1.3, home.x - 1.2); return { x: home.x + (out - home.x) * ease(clamp(k * 2.2)), z: home.z + (A.exit - home.z) * k * k }; };
    const berth = { ...home, yaw: A.exit < 0 ? Math.PI : 0, sails: 0 }; if (s.state === "home" || s.from === undefined || s.until === undefined) return berth;
    const a = T - s.from * 1440, e = T - (s.until - 1) * 1440; if (a < OUT[0]) return berth; if (a <= OUT[1]) { const k = (a - OUT[0]) / (OUT[1] - OUT[0]); return { ...way(k), yaw: A.exit < 0 ? Math.PI : 0, sails: clamp(k * 5) }; } if (e < IN[0]) return undefined; if (e >= IN[1]) return berth; const k = 1 - (e - IN[0]) / (IN[1] - IN[0]); return { ...way(k), yaw: (k > 0.06 ? 0 : Math.PI * (1 - k / 0.06)) + (A.exit < 0 ? 0 : Math.PI), sails: clamp(k * 5) };
  }
  private show(s: ShipOut, p: { x: number; z: number; yaw: number; sails: number }, clock: number, night: number) {
    let c = this.crafts.get(s.id); if (!c) { const G = (this.geo ??= shipParts()), g = new THREE.Group(), body = new THREE.Mesh(G.body, mat), rig = new THREE.Mesh(G.rig, mat), flag = new THREE.Mesh(merged([[box(0.012, 0.1, 0.24), STRIPE[s.id % STRIPE.length]!, Mx(0, 2.05, -0.5)], [box(0.014, 0.05, 2.0), STRIPE[s.id % STRIPE.length]!, Mx(0.375, 0.3, -0.05)], [box(0.014, 0.05, 2.0), STRIPE[s.id % STRIPE.length]!, Mx(-0.375, 0.3, -0.05)]]), mat), lamp = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffd070 })); lamp.position.set(0, 0.68, -1.05); g.add(body, rig, flag, lamp); for (const m of [body, rig]) m.castShadow = true; this.scene.add(g); this.crafts.set(s.id, c = { g, rig, lamp }); }
    c.g.position.set(p.x, this.water(p.x, Math.max(0.5, p.z)) + 0.02 + Math.sin(clock * 0.9 + s.id) * 0.015, p.z); c.g.rotation.set(Math.sin(clock * 0.7 + s.id) * 0.015, p.yaw, Math.sin(clock * 0.8 + s.id * 2) * 0.03); c.rig.scale.set(1, 1, 1); c.rig.visible = p.sails > 0.02; c.rig.scale.x = Math.max(0.05, p.sails); c.lamp.visible = night > 0.35;
  }
  private light(buildings: Building[], clock: number, night: number) {
    const b = buildings.find((q) => q.kind === "leuchtturm" && q.construction === undefined); if (!b || night < 0.25) { if (this.beam) this.beam.visible = false; return; }
    if (!this.beam) { const g = new THREE.Group(), m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uA: { value: 0 } }, vertexShader: "varying float vK; void main(){ vK = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }", fragmentShader: "uniform float uA; varying float vK; void main(){ gl_FragColor = vec4(1.0, 0.86, 0.55, uA * pow(vK, 1.6)); }" }); for (const s of [0, Math.PI]) { const cone = new THREE.CylinderGeometry(0.09, 1.1, 13, 18, 1, true); cone.translate(0, -6.5, 0); const q = new THREE.Mesh(cone, m); q.rotation.set(0, s, Math.PI / 2 - 0.04, "YXZ"); g.add(q); } g.userData.m = m; const glow = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffe6a8, transparent: true, opacity: 0.9 })); g.add(glow); this.scene.add(g); this.beam = g; }
    const d = b.door, ang = Math.atan2(d.x + 0.5 - (b.x + b.w / 2), d.y + 0.5 - (b.y + b.h / 2)), q = Math.round(ang / (Math.PI / 2)) * (Math.PI / 2), lx = -b.w / 2 + 0.74, lz = -b.h / 2 + 0.74, cx = b.x + b.w / 2 + lx * Math.cos(q) + lz * Math.sin(q), cz = b.y + b.h / 2 - lx * Math.sin(q) + lz * Math.cos(q);
    this.beam.visible = true; this.beam.position.set(cx, this.heightAt(b.x + b.w / 2, b.y + b.h / 2) + LAMP - 0.2, cz); this.beam.rotation.y = clock * 0.45; (this.beam.userData.m as THREE.ShaderMaterial).uniforms.uA!.value = 0.1 * clamp((night - 0.25) * 2);
  }
}
