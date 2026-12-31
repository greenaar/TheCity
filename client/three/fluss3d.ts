// [River] The river comes alive (Stats.river from server/fluss.ts, WorldMap.ferry): the pier with its boats, fishing boats with two
// people in them, rafts and the barge under way, and the rope ferry with whoever crosses.
// Boats run along the centre line of the river (shared/river.ts), the same line the server draws the river with. Near a bridge everybody
// on board ducks and the sail comes down. One small group per boat, vertex-coloured (one draw call each).
import * as THREE from "three";
import type { RiverTrip, RiverView, WorldMap } from "../../shared/protocol.ts";
import { here, riverAt } from "../../shared/river.ts";
import type { AgentView } from "../state.ts";
import { Mx, box, cyl, merged, type Part } from "./bits.ts";

const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide });
const DARK = 0x5e4028, WOOD = 0x8a6040, PLANK = 0xa98058;
const CX = (z: number) => riverAt(here, z - 0.5) + 0.5;

/** a person who sits, coarse on purpose: seen from above and mostly from far away */
function sitter(x: number, z: number, shirt: number, hat: number): Part[] {
  return [[cyl(0.045, 0.065, 0.16, 8), shirt, Mx(x, 0.16, z)], [new THREE.SphereGeometry(0.042, 8, 6), 0xe0b48c, Mx(x, 0.285, z)], [cyl(0.03, 0.075, 0.03, 10), hat, Mx(x, 0.32, z)], [box(0.1, 0.05, 0.12), 0x4a3a2e, Mx(x, 0.09, z + 0.05)]];
}
export function hull(len: number, w: number, h: number, col: number): Part[] {
  const s = new THREE.Shape(); s.moveTo(0, len / 2); s.quadraticCurveTo(w / 2, len / 4, w / 2, 0); s.quadraticCurveTo(w / 2, -len / 3, w / 3, -len / 2); s.lineTo(-w / 3, -len / 2); s.quadraticCurveTo(-w / 2, -len / 3, -w / 2, 0); s.quadraticCurveTo(-w / 2, len / 4, 0, len / 2);
  const inner = new THREE.Path(); for (const [i, p] of s.getPoints(8).entries()) { const x = p.x * 0.82, y = p.y * 0.88; if (i) inner.lineTo(x, y); else inner.moveTo(x, y); }
  const floor = new THREE.ShapeGeometry(s, 8); const side = s.clone(); side.holes.push(inner);
  const wall = new THREE.ExtrudeGeometry(side, { depth: h, bevelEnabled: false, curveSegments: 8 });
  return [[wall, col, Mx(0, h - 0.03, 0, Math.PI / 2)], [floor, 0x3e2c1e, Mx(0, 0.02, 0, Math.PI / 2, 0, 0, 0.95)]];
}
const boat = (): Part[] => [...hull(0.95, 0.34, 0.13, WOOD), [box(0.28, 0.018, 0.08), PLANK, Mx(0, 0.075, -0.2)], [box(0.28, 0.018, 0.08), PLANK, Mx(0, 0.075, 0.16)]];
const raftParts = (): Part[] => { const L: Part[] = []; for (let i = 0; i < 9; i++) L.push([cyl(0.055, 0.065, 1.9 + (i % 3) * 0.12, 8), i % 2 ? 0x7d5434 : 0x8a6240, Mx((i - 4) * 0.115, 0.02, (i % 2) * 0.05, Math.PI / 2)]); for (const z of [-0.6, 0.05, 0.65]) L.push([box(1.05, 0.03, 0.05), DARK, Mx(0, 0.085, z)]); return L; };
const bargeParts = (): Part[] => { const L: Part[] = [...hull(2, 0.72, 0.22, 0x6f4a30), [box(0.5, 0.025, 1.3), PLANK, Mx(0, 0.06, 0)]]; for (let i = 0; i < 7; i++) L.push(i % 3 ? [box(0.16, 0.14, 0.16), i % 2 ? 0xb08a58 : 0x9a7048, Mx((i % 2 ? 1 : -1) * 0.12, 0.14, -0.55 + i * 0.16)] : [new THREE.SphereGeometry(0.09, 8, 6), 0xd8c8a0, Mx(0.02, 0.13, -0.55 + i * 0.16)]); return L; };

interface Craft { g: THREE.Group; crew: THREE.Object3D; sail?: THREE.Object3D; x: number; z: number; yaw: number }

export class FlussFx {
  private pier?: THREE.Group; private pierKey = "";
  private moored: THREE.Mesh[] = [];
  private crafts = new Map<number, Craft>();
  private ferry?: { g: THREE.Group; raft: THREE.Mesh; f: NonNullable<WorldMap["ferry"]>; x: number };
  private boatGeo?: THREE.BufferGeometry; private raftGeo?: THREE.BufferGeometry; private bargeGeo?: THREE.BufferGeometry;
  constructor(private scene: THREE.Scene, private heightAt: (x: number, z: number) => number, private water: (x: number, z: number) => number) {}

  /** where somebody on the ferry stands (scene.ts); undefined = not on the ferry */
  deckAt = (x: number, z: number): number | undefined => {
    const f = this.ferry?.f; if (!f || z < f.y - 0.1 || z > f.y + 1.1 || x < f.x0 - 0.05 || x > f.x1 + 1.05) return undefined;
    return this.water(x, z) + 0.11;
  };

  update(v: RiverView | undefined, map: WorldMap | undefined, T: number, clock: number, dt: number, agents: Map<string, AgentView>) {
    this.landing(v, clock); this.trips(v, T, clock, dt); this.rope(map, clock, dt, agents, v?.raft);
  }

  // ------------------------------------------------------------ pier
  private landing(v: RiverView | undefined, clock: number) {
    const L = v?.landing, key = L ? `${L.x},${L.y}` : "";
    if (key !== this.pierKey) {
      this.pierKey = key; if (this.pier) { this.scene.remove(this.pier); (this.pier.children[0] as THREE.Mesh).geometry.dispose(); } this.pier = undefined; this.moored = [];
      if (L) {
        const z = L.row + 0.5, cx = CX(z), side = L.x + L.w / 2 < cx ? -1 : 1; let x = cx + side * 5; while (Math.abs(x - cx) > 1 && this.heightAt(x, z) > this.water(cx, z) + 0.06) x -= side * 0.1; // the water's edge
        const y = this.water(cx, z) + 0.17, x0 = x + side * 0.7, x1 = cx + side * 0.75, len = Math.max(0.8, Math.abs(x0 - x1)), P: Part[] = [];
        const n = Math.ceil(len / 0.13); for (let i = 0; i < n; i++) P.push([box(0.115, 0.03, 0.62), i % 3 ? PLANK : 0x96704c, Mx(x0 - side * (i + 0.5) * (len / n), y, z)]);
        for (let i = 0; i <= 3; i++) for (const s of [-1, 1]) P.push([cyl(0.03, 0.035, 0.9, 8), DARK, Mx(x0 - side * (0.1 + i * (len - 0.2) / 3), y - 0.26 + (i === 3 ? 0.14 : 0), z + s * 0.32)]);
        P.push([box(0.7, 0.03, 0.4), PLANK, Mx(x1 + side * 0.2, y, z + 0.5)]);
        const g = new THREE.Group(), m = new THREE.Mesh(merged(P), mat); m.castShadow = m.receiveShadow = true; g.add(m); this.scene.add(g); this.pier = g;
        this.boatGeo ??= merged(boat());
        for (let i = 0; i < 3; i++) { const b = new THREE.Mesh(this.boatGeo, mat); b.castShadow = true; b.position.set(x1 + side * (0.1 + (i === 1 ? 0.45 : 0)), this.water(cx, z), z + [-0.85, 1.05, -1.9][i]!); b.rotation.y = 0.12 * (i - 1); g.add(b); this.moored.push(b); }
      }
    }
    if (!v || !this.pier) return;
    const home = v.boats - v.out.filter((o) => o.kind === "fish").length;
    this.moored.forEach((b, i) => { b.visible = i < home; b.rotation.z = Math.sin(clock * 1.1 + i * 2) * 0.04; b.rotation.x = Math.sin(clock * 0.8 + i) * 0.02; });
  }

  // ------------------------------------------------------------ under way
  private craft(o: RiverTrip): Craft {
    const g = new THREE.Group(); let crew: Part[], sail: THREE.Object3D | undefined;
    if (o.kind === "fish") { g.add(new THREE.Mesh(this.boatGeo ??= merged(boat()), mat)); crew = [...sitter(0, -0.2, 0x4a6a8a, 0xd8c07a), ...(o.n > 1 ? sitter(0, 0.16, 0x8a5a3a, 0x5a3d2b) : []), [cyl(0.006, 0.01, 0.75, 5), 0xb89868, Mx(0.2, 0.32, 0.3, 0.3, 0, -0.9)]]; }
    else if (o.kind === "raft") { g.add(new THREE.Mesh(this.raftGeo ??= merged(raftParts()), mat)); crew = [...sitter(-0.2, 0.7, 0x7a4030, 0x6b4526), ...sitter(0.22, -0.7, 0x4a5a3a, 0x3e3226), [cyl(0.012, 0.012, 1.4, 6), 0xb89868, Mx(0.4, 0.4, -0.75, 0.5, 0, -0.35)]]; }
    else {
      g.add(new THREE.Mesh(this.bargeGeo ??= merged(bargeParts()), mat)); crew = [...sitter(0, -0.82, 0x8a3a2a, 0x3e3226), ...sitter(0.12, 0.72, 0x3a5a7a, 0xd8c07a)];
      sail = new THREE.Group(); const cloth = new THREE.PlaneGeometry(0.75, 0.7, 6, 1), p = cloth.getAttribute("position"); for (let i = 0; i < p.count; i++) p.setZ(i, 0.12 * (1 - (p.getX(i) / 0.375) ** 2)); cloth.computeVertexNormals();
      const sm = new THREE.Mesh(merged([[cyl(0.018, 0.026, 1.25, 8), DARK, Mx(0, 0.65, 0.25)], [cyl(0.012, 0.012, 0.82, 6), DARK, Mx(0, 1.12, 0.27, 0, 0, Math.PI / 2)], [cloth, 0xe8dcc0, Mx(0, 0.76, 0.28)]]), mat); sm.castShadow = true; sail.add(sm); g.add(sail);
    }
    const c = new THREE.Mesh(merged(crew), mat); g.add(c); g.traverse((m) => { m.castShadow = true; }); this.scene.add(g); return { g, crew: c, sail, x: 0, z: 0, yaw: 0 };
  }
  private trips(v: RiverView | undefined, T: number, clock: number, dt: number) {
    const live = new Set<number>();
    for (const o of v?.out ?? []) {
      if (T < o.from || T >= o.until) continue; live.add(o.id);
      const k = (T - o.from) / (o.until - o.from), d = o.y1 - o.y0; let z = o.y0 + 0.5, dir = Math.sign(d) || 1;
      if (o.kind === "fish") { const e = k < 0.18 ? k / 0.18 : k > 0.82 ? (1 - k) / 0.18 : 1; z += d * e * e * (3 - 2 * e) + (e >= 1 ? Math.sin(k * 40 + o.boat) * 0.4 : 0); if (k > 0.82) dir = -dir; } else z += d * k;
      let c = this.crafts.get(o.id); const fresh = !c; if (!c) this.crafts.set(o.id, c = this.craft(o));
      const x = CX(z) + (o.kind === "fish" ? (o.boat - 1) * 0.55 : 0), slope = CX(z + 0.4) - CX(z - 0.4), yaw = Math.atan2(slope * dir, 0.8 * dir);
      const turn = Math.atan2(Math.sin(yaw - c.yaw), Math.cos(yaw - c.yaw)); c.yaw = fresh ? yaw : c.yaw + turn * (1 - Math.exp(-dt * 1.5)); c.x = x; c.z = z;
      c.g.position.set(x, this.water(x, z) + Math.sin(clock * 1.3 + o.id) * 0.008, z); c.g.rotation.set(Math.sin(clock * 0.9 + o.id) * 0.015, c.yaw, Math.sin(clock * 1.2 + o.id) * 0.03);
      const near = Math.min(9, ...(v?.bridges ?? []).map((y) => Math.abs(y + 0.5 - z))), up = Math.max(0, Math.min(1, (near - 1.6) / 0.9)); // under the bridge
      c.crew.scale.y = 0.4 + 0.6 * up; if (c.sail) c.sail.scale.y = Math.max(0.08, up);
    }
    for (const [id, c] of this.crafts) if (!live.has(id)) { this.scene.remove(c.g); c.g.traverse((m) => { const q = (m as THREE.Mesh).geometry; if (q && q !== this.boatGeo && q !== this.raftGeo && q !== this.bargeGeo) q.dispose(); }); this.crafts.delete(id); }
  }

  // ------------------------------------------------------------ rope ferry
  private rope(map: WorldMap | undefined, clock: number, dt: number, agents: Map<string, AgentView>, at?: number) {
    const f = map?.ferry;
    if (this.ferry && (!f || f.y !== this.ferry.f.y || f.x0 !== this.ferry.f.x0)) { this.scene.remove(this.ferry.g); this.ferry = undefined; }
    if (!f) return;
    if (!this.ferry) {
      const g = new THREE.Group(), z = f.y + 0.5, wl = this.water((f.x0 + f.x1 + 1) / 2, z), P: Part[] = [], a = f.x0 - 0.35, b = f.x1 + 1.35, ya = this.heightAt(a, z), yb = this.heightAt(b, z);
      for (const [x, y] of [[a, ya], [b, yb]] as const) P.push([cyl(0.045, 0.055, 0.95, 8), DARK, Mx(x, y + 0.42, z - 0.55)], [box(0.5, 0.03, 0.8), PLANK, Mx(x + (x === a ? 0.2 : -0.2), Math.max(y, wl) + 0.03, z)]);
      const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(a, ya + 0.75, z - 0.55), new THREE.Vector3((a + b) / 2, Math.min(ya, yb) + 0.52, z - 0.55), new THREE.Vector3(b, yb + 0.75, z - 0.55)]); P.push([new THREE.TubeGeometry(curve, 16, 0.012, 5), 0xc8b088]);
      g.add(new THREE.Mesh(merged(P), mat));
      const D: Part[] = []; for (let i = 0; i < 8; i++) D.push([box(0.135, 0.04, 0.95), i % 3 ? PLANK : 0x96704c, Mx((i - 3.5) * 0.14, 0.09, 0)]); for (const s of [-1, 1]) D.push([cyl(0.07, 0.07, 1.05, 8), WOOD, Mx(0, 0.03, s * 0.34, 0, 0, Math.PI / 2)], [box(1.05, 0.025, 0.025), DARK, Mx(0, 0.34, s * 0.45)]); for (const x of [-0.5, 0, 0.5]) for (const s of [-1, 1]) D.push([cyl(0.014, 0.014, 0.27, 6), DARK, Mx(x, 0.22, s * 0.45)]);
      const raft = new THREE.Mesh(merged(D), mat); raft.castShadow = raft.receiveShadow = true; g.add(raft); g.children[0]!.castShadow = true; this.scene.add(g); this.ferry = { g, raft, f, x: f.x0 + 0.5 };
    }
    const F = this.ferry; let on = 0, sum = 0; // it lies under whoever stands on it, otherwise where the server has it
    for (const v of agents.values()) if (v.seen && !v.st?.inside && Math.abs(v.y - f.y - 0.5) < 0.5 && v.x >= f.x0 + 0.1 && v.x <= f.x1 + 0.9 && (at === undefined || Math.abs(v.x - at) < 1.6)) { on++; sum += v.x; }
    const to = Math.max(f.x0 + 0.5, Math.min(f.x1 + 0.5, on ? sum / on : at ?? F.x)); F.x += (to - F.x) * (1 - Math.exp(-dt * (on ? 12 : 2.5)));
    F.raft.position.set(F.x, this.water(F.x, f.y + 0.5) + Math.sin(clock * 1.2) * 0.006, f.y + 0.5); F.raft.rotation.z = Math.sin(clock * 1.1) * 0.012;
  }
}
