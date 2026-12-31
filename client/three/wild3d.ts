// [Wild] Deer, boar, foxes and hares near the camera (server/wild.ts says how many live in the woods; Stats.wild).
// The animals on screen are only a picture of those numbers: the emptier the woods, the fewer you meet. They graze, wander from tile to
// tile and run from people. Whoever is far from the camera is moved to a new place out of sight.
import * as THREE from "three";
import type { WildView, WorldMap } from "../../shared/protocol.ts";
import type { AgentView } from "../state.ts";
import { Herd, KIT } from "./animals.ts";
import { quality } from "./quality.ts";

type Kind = "deer" | "boar" | "fox" | "hare";
interface Beast { k: Kind; x: number; z: number; tx: number; tz: number; yaw: number; wait: number; run: number; phase: number; size: number; grow: number; pitch: number }
const SPEC: Record<Kind, { most: number; speed: number; flee: number; herd: number; col: number[]; night: boolean }> = {
  deer: { most: 14, speed: 0.55, flee: 4.5, herd: 3, col: [0xa8703e, 0x9a6438, 0xb87c48], night: false }, boar: { most: 8, speed: 0.45, flee: 3, herd: 3, col: [0x5a463a, 0x4a3a30], night: true },
  fox: { most: 4, speed: 0.6, flee: 4, herd: 1, col: [0xd0692c, 0xc05c24], night: true }, hare: { most: 10, speed: 0.7, flee: 3, herd: 1, col: [0xb0946c, 0x9c8260], night: false },
};
const FAR = 24, NEAR = 7;

/** is this tile explored? (WorldMap.known: base64 bitmask) */
export function knownMask(b64: string | undefined): (i: number) => boolean { if (!b64) return () => true; const raw = atob(b64); return (i) => ((raw.charCodeAt(i >> 3) >> (i & 7)) & 1) === 1; }
/** how many of a kind to show around the camera: with full woods up to `most`, with empty woods none */
export function shown(k: Kind, v: WildView, night: boolean, low: boolean): number { const full = k === "deer" ? v.room : k === "boar" ? v.room * 0.42 : k === "fox" ? v.room * 0.2 : v.room * 0.9; const share = Math.min(1, v[k] / Math.max(1, full)); return Math.round(SPEC[k].most * share * (night === SPEC[k].night ? 1 : 0.6) * (low ? 0.5 : 1)); }

export class WildFx {
  private L: Beast[] = []; private H?: Record<Kind, Herd>; private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private p = new THREE.Vector3(); private sc = new THREE.Vector3(); private e = new THREE.Euler(0, 0, 0, "YXZ");
  private mask: { of?: string; f: (i: number) => boolean } = { f: () => true }; private look = 0; private at?: { x: number; z: number };
  constructor(private scene: THREE.Scene, private heightAt: (x: number, z: number) => number) {}
  /** [Animals] for picking */
  beasts(): { kind: string; x: number; z: number }[] { return this.L.map((b) => ({ kind: b.k, x: b.x, z: b.z })); }
  private terrain(map: WorldMap, x: number, z: number) { const i = Math.floor(z) * map.width + Math.floor(x); return x < 1 || z < 1 || x >= map.width - 1 || z >= map.height - 1 || !this.mask.f(i) ? undefined : map.terrain[i]; }
  private fits(map: WorldMap, k: Kind, x: number, z: number) { const t = this.terrain(map, x, z); return t === "forest" || ((t === "meadow" || t === "grass") && (k === "hare" || k === "fox" || this.nearWood(map, x, z))); }
  private nearWood(map: WorldMap, x: number, z: number) { for (const [dx, dz] of [[2, 0], [-2, 0], [0, 2], [0, -2]] as const) if (this.terrain(map, x + dx, z + dz) === "forest") return true; return false; }
  /** in the open or at the edge of the wood, where one can see them */
  private open(map: WorldMap, x: number, z: number) { if (this.terrain(map, x, z) !== "forest") return true; for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [-2, 0], [0, 2], [0, -2]] as const) { const t = this.terrain(map, x + dx, z + dz); if (t && t !== "forest" && t !== "water") return true; } return false; }
  private people(agents: Map<string, AgentView>, x: number, z: number, r: number) { for (const a of agents.values()) if (a.st && !a.st.inside && Math.hypot(a.x - x, a.y - z) < r) return a; return undefined; }
  /** a place at the edge of what the camera sees */
  private place(map: WorldMap, k: Kind, c: THREE.Vector3, agents: Map<string, AgentView>, near: number): [number, number] | undefined {
    for (let i = 0; i < 24; i++) { const a = Math.random() * Math.PI * 2, d = near + Math.random() * (FAR - near - 2), x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d; if (this.fits(map, k, x, z) && (i > 15 || this.open(map, x, z)) && !this.people(agents, x, z, SPEC[k].flee + 1)) return [x, z]; } return undefined;
  }
  update(dt: number, o: { map: WorldMap | null; wild?: WildView; agents: Map<string, AgentView>; cam: THREE.Vector3; night: number }) {
    const { map, wild } = o; if (!map || !wild) return; const low = quality === "niedrig";
    if (this.mask.of !== map.known) this.mask = { of: map.known, f: knownMask(map.known) };
    if (!this.H) { this.H = { deer: new Herd(KIT.deer(), SPEC.deer.most), boar: new Herd(KIT.boar(), SPEC.boar.most), fox: new Herd(KIT.fox(), SPEC.fox.most), hare: new Herd(KIT.hare(), SPEC.hare.most, false) }; for (const h of Object.values(this.H)) { h.mesh.name = "wild"; this.scene.add(h.mesh); } }
    // the view has jumped somewhere else: start afresh there
    if (this.at && Math.hypot(this.at.x - o.cam.x, this.at.z - o.cam.z) > 10) { this.look = 0; if (Math.hypot(this.at.x - o.cam.x, this.at.z - o.cam.z) > FAR) this.L = []; } this.at = { x: o.cam.x, z: o.cam.z };
    // now and then: too few or too many around the camera?
    if ((this.look -= dt) <= 0) {
      const first = !this.L.length; this.look = 0.8; this.L = this.L.filter((b) => Math.hypot(b.x - o.cam.x, b.z - o.cam.z) < FAR + 3);
      for (const k of Object.keys(SPEC) as Kind[]) {
        const S = SPEC[k], want = shown(k, wild, o.night > 0.5, low); let have = this.L.filter((b) => b.k === k).length;
        if (have > want) { const far = this.L.filter((b) => b.k === k).sort((a, b) => Math.hypot(b.x - o.cam.x, b.z - o.cam.z) - Math.hypot(a.x - o.cam.x, a.z - o.cam.z))[0]!; this.L.splice(this.L.indexOf(far), 1); continue; }
        for (let tries = 0; have < want && tries < (first ? 8 : 1); tries++) { const at = this.place(map, k, o.cam, o.agents, first ? 3 : NEAR); if (!at) continue; for (let i = 0; i < S.herd && have < want; i++) { const x = at[0] + (Math.random() - 0.5) * 1.8, z = at[1] + (Math.random() - 0.5) * 1.8; if (!this.fits(map, k, x, z)) continue; this.L.push({ k, x, z, tx: x, tz: z, yaw: Math.random() * 6.28, wait: Math.random() * 6, run: 0, phase: Math.random() * 6.28, size: 0.85 + Math.random() * 0.3, grow: first ? 1 : 0, pitch: 0 }); have++; } }
      }
    }
    const n: Record<Kind, number> = { deer: 0, boar: 0, fox: 0, hare: 0 };
    for (const b of this.L) {
      const S = SPEC[b.k], who = this.people(o.agents, b.x, b.z, S.flee); b.grow = Math.min(1, b.grow + dt * 1.5);
      if (who && b.run <= 0) { const a = Math.atan2(b.z - who.y, b.x - who.x); for (let i = 0; i < 8; i++) { const d = a + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.4, x = b.x + Math.cos(d) * 5, z = b.z + Math.sin(d) * 5; if (this.fits(map, b.k, x, z)) { b.tx = x; b.tz = z; break; } } b.run = 1.8; b.wait = 0; }
      b.run = Math.max(0, b.run - dt); let gait = 0; const dx = b.tx - b.x, dz = b.tz - b.z, d = Math.hypot(dx, dz);
      if (b.wait > 0) { b.wait -= dt; b.pitch += ((b.k === "fox" ? 0.1 : 0.75) - b.pitch) * Math.min(1, dt * 2); if (b.wait <= 0) for (let i = 0; i < 5; i++) { const a = Math.random() * 6.28, r = 1 + Math.random() * 2.5, x = b.x + Math.cos(a) * r, z = b.z + Math.sin(a) * r; if (this.fits(map, b.k, x, z)) { b.tx = x; b.tz = z; break; } } }
      else if (d < 0.08) b.wait = 3 + Math.random() * 9;
      else {
        const v = Math.min(d, S.speed * (b.run > 0 ? 3.4 : 1) * dt), x = b.x + (dx / d) * v, z = b.z + (dz / d) * v; b.pitch += (0 - b.pitch) * Math.min(1, dt * 5); gait = b.run > 0 ? 1.4 : 0.8;
        if (this.fits(map, b.k, x, z)) { b.x = x; b.z = z; } else { b.tx = b.x; b.tz = b.z; }
        let t = Math.atan2(dx, dz) - b.yaw; while (t > Math.PI) t -= Math.PI * 2; while (t < -Math.PI) t += Math.PI * 2; b.yaw += t * Math.min(1, dt * 6);
      }
      const h = this.H[b.k], i = n[b.k]; if (i >= S.most) continue; n[b.k]++; const s = b.size * b.grow, hop = b.k === "hare" && gait ? Math.abs(Math.sin(performance.now() * 0.009 + b.phase)) * 0.05 : 0;
      this.m.compose(this.p.set(b.x, this.heightAt(b.x, b.z) + hop, b.z), this.q.setFromEuler(this.e.set(0, b.yaw, 0)), this.sc.setScalar(s)); h.set(i, this.m, b.phase, gait, b.pitch, b.run > 0 ? 2.6 : 1.4); h.color(i, S.col[Math.floor(b.phase * 10) % S.col.length]!);
    }
    for (const k of Object.keys(n) as Kind[]) this.H[k].commit(n[k]);
  }
}
