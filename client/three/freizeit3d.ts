// [Leisure] small props at leisure gatherings (Stats.freizeit.gatherings from server/freizeit.ts):
//  • Skittles: a plank-edged skittle alley with nine turned (lathe) pins; the ball rolls only when somebody at the line
//    throws it (on the clock of the gesture in people.ts), knocks pins over, and they are set up again;
//    a pin rack and a bench with a beer mug for the players
//  • Dance: a ribbon pole with a green wreath and fluttering bands, a string of bunting, a bench with a drum
//    and a fiddle case, a little barrel
//  • Kinder: a chalk hopscotch, coloured marbles, a hoop and a stick, a rope that swings only while a child skips
//  • Playground (WorldMap.play): a swing set that is always there; a swing moves only while a child sits on it
// [Nature] style pass: vertex-coloured merged pieces (one draw call per static group), soft shapes, shadows.
// One small group per kind, created once, only moved and shown/hidden.
import * as THREE from "three";
import type { FreizeitView } from "../../shared/protocol.ts";
import type { AgentView } from "../state.ts";
import { Mx, box, cyl, merged, type Part } from "./bits.ts";
import { BOWL, ROPE, SWING, isBowling, isSkipping, isSwinging, swingAngle } from "./people.ts";

const vcMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
const flagMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide });
const mat = (c: number) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8 });

const lathe = (pts: [number, number][], seg = 10) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);
const COLS = [0xd83a2a, 0x2a6ad8, 0xf0c020, 0x3aa84a, 0xe8e8e0, 0xc050b0];
/** the ball on the alley: from the hand to the back board (x), tiles per second */
const START = -0.75, END = 1.16, SPEED = 1.7;
const wood = 0x8a6040, woodD = 0x5e4028;

/** the swing set, seen from the middle of the playground: two seats, posts at both ends and in the middle (server/freizeit.ts PLAY) */
const SEATS = [-2, -1], BAR = [-2.5, -0.5] as const, FOOT = 0.3;
export const SWING_POSTS: [number, number][] = BAR.flatMap((x) => [[x, -FOOT], [x, FOOT]] as [number, number][]);
/** where the rope is skipped, seen from the middle of the playground */
const ROPE_AT = { x: 1, z: 0, y: 0.19 };

export class FreizeitFx {
  private swings: THREE.Group[] = [];
  private groups = new Map<string, THREE.Group>();
  private ball?: THREE.Mesh;
  private pins: { o: THREE.Object3D; x: number; z: number; fall: number; dir: number }[] = [];
  /** the throw in progress: start (s), side offset of the ball at the pins */
  private roll?: { t0: number; z: number };
  private ribbons: THREE.Mesh[] = [];
  private bunting?: THREE.Mesh;
  private rope?: THREE.Mesh;
  constructor(private scene: THREE.Scene, private heightAt: (x: number, z: number) => number) {}

  private make(kind: string): THREE.Group | undefined {
    const g = new THREE.Group();
    const add = (geo: THREE.BufferGeometry, m: THREE.Material = vcMat, shadow = true) => { const o = new THREE.Mesh(geo, m); o.castShadow = shadow; o.receiveShadow = true; g.add(o); return o; };
    if (kind === "kegeln") {
      const p: Part[] = [];
      // alley: packed clay strip with plank edges, a back board
      p.push([box(1.7, 0.012, 0.28), 0xa89068, Mx(0.35, 0.006, 0)]);
      p.push([box(1.7, 0.05, 0.03), 0x7a5634, Mx(0.35, 0.025, 0.155)], [box(1.7, 0.05, 0.03), 0x7a5634, Mx(0.35, 0.025, -0.155)]);
      p.push([box(0.04, 0.16, 0.36), 0x6a4a30, Mx(1.22, 0.08, 0)]);
      // nine turned pins in a diamond, red neck band
      const pinGeo = merged([[lathe([[0, 0], [0.02, 0], [0.026, 0.04], [0.018, 0.085], [0.011, 0.1], [0.016, 0.12], [0.012, 0.138], [0, 0.142]], 8), 0xf2ede0], [cyl(0.0125, 0.0125, 0.012, 8), 0xb83a2a, Mx(0, 0.1, 0)]]);
      const pin = (x: number, z: number) => { const o = add(pinGeo); o.position.set(x, 0.012, z); o.rotation.order = "YXZ"; this.pins.push({ o, x, z, fall: -1, dir: 0 }); };
      [[0], [-1, 1], [-2, 0, 2], [-1, 1], [0]].forEach((row, i) => row.forEach((k) => pin(0.88 + i * 0.07, k * 0.045)));
      // bench for the players with a mug, a rack with spare balls
      p.push([box(0.42, 0.025, 0.1), 0x8b5e3a, Mx(-0.35, 0.13, 0.42)], [box(0.03, 0.13, 0.09), woodD, Mx(-0.53, 0.065, 0.42)], [box(0.03, 0.13, 0.09), woodD, Mx(-0.17, 0.065, 0.42)]);
      p.push([cyl(0.018, 0.016, 0.045, 8), 0x9a8a78, Mx(-0.25, 0.165, 0.42)], [new THREE.TorusGeometry(0.012, 0.003, 4, 8, Math.PI), 0x9a8a78, Mx(-0.232, 0.165, 0.42, 0, 0, -Math.PI / 2)]);
      p.push([box(0.3, 0.02, 0.1), 0x7a5634, Mx(-0.6, 0.08, -0.3)], [box(0.02, 0.08, 0.1), woodD, Mx(-0.74, 0.04, -0.3)], [box(0.02, 0.08, 0.1), woodD, Mx(-0.46, 0.04, -0.3)]);
      for (const x of [-0.66, -0.56]) p.push([new THREE.SphereGeometry(0.04, 10, 8), 0x6b4426, Mx(x, 0.13, -0.3)]);
      add(merged(p));
      this.ball = new THREE.Mesh(new THREE.SphereGeometry(0.04, 12, 9), mat(0x6b4426)); this.ball.castShadow = true; this.ball.visible = false; g.add(this.ball);
    } else if (kind === "tanz") {
      const p: Part[] = [];
      // pole: white/blue spiral, stone foot, green wreath with flowers, small crown
      const H = 1.7, n = 14;
      for (let i = 0; i < n; i++) p.push([cyl(0.032, 0.034, H / n, 8), i % 2 ? 0x3a6ab0 : 0xf2ede0, Mx(0, (i + 0.5) * (H / n), 0, 0, i * 0.4, 0)]);
      p.push([lathe([[0, 0], [0.1, 0], [0.085, 0.06], [0, 0.07]], 8), 0x8a8478]);
      p.push([new THREE.TorusGeometry(0.17, 0.03, 6, 18), 0x3f6a3a, Mx(0, 1.48, 0, Math.PI / 2)]);
      for (let i = 0; i < 9; i++) p.push([new THREE.IcosahedronGeometry(0.022, 0), [0xd83a3a, 0xf0d040, 0xffffff][i % 3]!, Mx(Math.cos(i * 0.7) * 0.17, 1.49, Math.sin(i * 0.7) * 0.17)]);
      p.push([new THREE.ConeGeometry(0.1, 0.22, 8), 0x3f6a3a, Mx(0, H + 0.1, 0)]);
      // musicians' bench with drum, a small barrel
      p.push([box(0.5, 0.025, 0.12), 0x8b5e3a, Mx(0.7, 0.13, 0.45)], [box(0.03, 0.13, 0.1), woodD, Mx(0.48, 0.065, 0.45)], [box(0.03, 0.13, 0.1), woodD, Mx(0.92, 0.065, 0.45)]);
      p.push([cyl(0.075, 0.075, 0.1, 12), 0xa0603a, Mx(0.6, 0.2, 0.45)], [cyl(0.077, 0.077, 0.006, 12), 0xf0e4c8, Mx(0.6, 0.253, 0.45)]);
      for (let k = 0; k < 6; k++) p.push([cyl(0.003, 0.003, 0.1, 3), 0xe8dcc0, Mx(0.6 + Math.cos(k) * 0.076, 0.2, 0.45 + Math.sin(k) * 0.076, 0, 0, 0.3)]);
      p.push([lathe([[0, 0], [0.06, 0], [0.072, 0.075], [0.06, 0.15], [0, 0.15]], 10), 0x8a5a33, Mx(0.95, 0, 0.2)]);
      p.push([lathe([[0, 0], [0.03, 0.0], [0.04, 0.04], [0.025, 0.08], [0.035, 0.12], [0, 0.13]], 8), 0x9a5a2a, Mx(0.82, 0.145, 0.45, Math.PI / 2, 0, 0.3)]);
      add(merged(p));
      cols6(this.ribbons, g);
      // bunting from the wreath to two short posts
      const bp: Part[] = [];
      for (const [x, z] of [[1.3, -0.4], [-1.2, 0.5]] as const) {
        bp.push([cyl(0.02, 0.025, 1.1, 6), woodD, Mx(x, 0.55, z)]);
        const segs = 9;
        for (let i = 0; i < segs; i++) {
          const t = (i + 0.5) / segs;
          const px = x * t, pz = z * t, py = 1.45 + (1.08 - 1.45) * t - Math.sin(t * Math.PI) * 0.12;
          const tri = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute([-0.045, 0, 0, 0.045, 0, 0, 0, -0.09, 0], 3));
          bp.push([tri, COLS[i % COLS.length]!, Mx(px, py, pz, 0, Math.atan2(-z, x), 0)]);
        }
      }
      this.bunting = add(merged(bp), flagMat, false);
      g.add(this.bunting);
    } else if (kind === "kinder") {
      const p: Part[] = [];
      // the hopscotch: scratched into the bare earth and drawn over with chalk
      const chalk = 0xf4f0e8;
      const sq = (x: number, z: number) => { for (const [w, d, ox, oz] of [[0.2, 0.012, 0, 0.1], [0.2, 0.012, 0, -0.1], [0.012, 0.2, 0.1, 0], [0.012, 0.2, -0.1, 0]] as const) p.push([box(w, 0.004, d), chalk, Mx(x + ox, 0.004, z + oz)]); };
      [[0, 0], [0.2, 0], [0.4, -0.1], [0.4, 0.1], [0.6, 0], [0.8, -0.1], [0.8, 0.1]].forEach(([x, z]) => sq(x! + 0.35, z! - 0.95));
      p.push([new THREE.TorusGeometry(0.1, 0.006, 3, 14, Math.PI), chalk, Mx(1.25, 0.004, -0.95, -Math.PI / 2, 0, -Math.PI / 2)]);
      // marbles in a chalk circle
      p.push([new THREE.TorusGeometry(0.25, 0.006, 3, 24), chalk, Mx(0, 0.005, 0, Math.PI / 2)]);
      COLS.slice(0, 5).forEach((c, i) => p.push([new THREE.SphereGeometry(0.018, 8, 6), c, Mx(Math.cos(i * 1.3) * 0.12, 0.018, Math.sin(i * 1.3) * 0.12)]));
      // hoop and stick lying about, a little wooden horse
      p.push([new THREE.TorusGeometry(0.16, 0.01, 5, 20), 0xc8a060, Mx(0.9, 0.012, 1.0, Math.PI / 2)], [cyl(0.006, 0.006, 0.3, 4), woodD, Mx(1.12, 0.008, 1.1, Math.PI / 2, 0.8, 0)]);
      p.push([new THREE.CapsuleGeometry(0.035, 0.12, 3, 8), 0xb07040, Mx(0, 0.13, 1.0, 0, 0, Math.PI / 2)], [new THREE.CapsuleGeometry(0.025, 0.05, 3, 8), 0xb07040, Mx(0.09, 0.19, 1.0, 0, 0, -0.6)]);
      for (const [x, z] of [[-0.05, 0.97], [-0.05, 1.03], [0.05, 0.97], [0.05, 1.03]]) p.push([cyl(0.01, 0.01, 0.1, 4), 0x8a5030, Mx(x, 0.06, z)]);
      p.push([box(0.2, 0.012, 0.05), woodD, Mx(0, 0.008, 1.0)]);
      add(merged(p));
      // the skipping rope: lies on the ground until somebody skips
      this.rope = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.005, 4, 24, Math.PI), mat(0xc8a870)); this.rope.scale.x = 0.7; this.rope.castShadow = true; g.add(this.rope);
    } else if (kind === "schaukel") {
      const p: Part[] = [], H = SWING.bar, len = Math.hypot(H + 0.03, FOOT), lean = Math.atan2(FOOT, H + 0.03);
      for (const x of BAR) { for (const s of [-1, 1]) p.push([cyl(0.022, 0.028, len, 7), 0x7a5634, Mx(x, H / 2, s * FOOT / 2, -s * lean)]); p.push([box(0.03, 0.03, FOOT * 0.95), 0x6a4a30, Mx(x, H * 0.52, 0)]); }
      p.push([cyl(0.024, 0.024, BAR[1] - BAR[0] + 0.16, 8), 0x8b6038, Mx((BAR[0] + BAR[1]) / 2, H, 0, 0, 0, Math.PI / 2)]);
      add(merged(p));
      for (const x of SEATS) { // each swing hangs from the bar and turns about it
        const s = new THREE.Group(), L = H - SWING.seat, q: Part[] = [[box(0.17, 0.014, 0.08), 0xa87848, Mx(0, -L, 0)]];
        for (const o of [-0.075, 0.075]) q.push([cyl(0.004, 0.004, L, 4), 0xc8b088, Mx(o, -L / 2, 0)], [new THREE.TorusGeometry(0.028, 0.005, 4, 10), 0xc8b088, Mx(o, 0, 0, 0, Math.PI / 2)]);
        const m = new THREE.Mesh(merged(q), vcMat); m.castShadow = true; s.add(m); s.position.set(x, H, 0); g.add(s); this.swings.push(s);
      }
    } else return undefined;
    g.visible = false;
    this.scene.add(g);
    return g;
  }

  /** rope and swings move only while a child is using them */
  private children(agents: Map<string, AgentView>, t: number) {
    const on = (x: number, z: number, is: typeof isSkipping) => { for (const { st } of agents.values()) if (st && Math.abs(st.x - x) < 0.35 && Math.abs(st.y - z) < 0.35 && is(st)) return true; return false; };
    const k = this.groups.get("kinder"), rope = this.rope;
    if (k?.visible && rope) {
      if (on(k.position.x + ROPE_AT.x, k.position.z + ROPE_AT.z, isSkipping)) { rope.position.set(ROPE_AT.x, ROPE_AT.y, ROPE_AT.z); rope.rotation.x = (t * ROPE.rate % 1) * Math.PI * 2; }
      else { rope.position.set(ROPE_AT.x, 0.008, ROPE_AT.z + 0.32); rope.rotation.x = -Math.PI / 2; }
    }
    const s = this.groups.get("schaukel"); if (!s?.visible) return;
    this.swings.forEach((o, i) => { const x = s.position.x + SEATS[i]!; const a = on(x, s.position.z, isSwinging) ? swingAngle(t, Math.floor(x) & 1) : -o.rotation.x * 0.95; o.rotation.x = Math.abs(a) < 0.002 ? 0 : -a; });
  }

  /** the ball rolls when somebody throws it, and only then; what it hits falls over and is set up again */
  private skittles(agents: Map<string, AgentView>, t: number) {
    const g = this.groups.get("kegeln"), ball = this.ball;
    if (!g || !ball) return;
    if (!g.visible) { this.roll = undefined; ball.visible = false; for (const p of this.pins) { p.o.rotation.set(0, 0, 0); p.o.position.set(p.x, 0.012, p.z); } return; }
    const since = (t % BOWL.cycle) - BOWL.release;
    if (!this.roll && since >= 0 && since < 0.3) {
      let there = false;
      for (const { st } of agents.values()) if (Math.abs(st.x - g.position.x + 1) < 0.4 && Math.abs(st.y - g.position.z) < 0.4 && isBowling(st)) { there = true; break; }
      if (there) {
        const z = (Math.random() - 0.5) * 0.12, reach = 0.025 + Math.random() * 0.09;
        this.roll = { t0: t - since, z };
        for (const p of this.pins) { const d = p.z - z; p.fall = Math.abs(d) < reach ? (p.x - START) / SPEED + Math.abs(d) * 1.5 : -1; p.dir = Math.max(-1.2, Math.min(1.2, d * 14 + (Math.random() - 0.5) * 0.8)); }
      }
    }
    const q = this.roll, e = q ? t - q.t0 : 0, up = BOWL.cycle - BOWL.release - 0.7; // pins go up again just before the next throw
    if (q && (e < 0 || e > up + 0.5)) { this.roll = undefined; ball.visible = false; }
    if (this.roll) {
      const x = Math.min(END, START + SPEED * e), k = Math.max(0, Math.min(1, (x - START) / (0.88 - START)));
      ball.visible = e < up;
      ball.position.set(x, 0.052, q!.z * k); ball.rotation.z = -(x - START) / 0.04;
    }
    for (const p of this.pins) {
      let a = 0; // 0 stands … 1 lies
      if (this.roll && p.fall >= 0 && e > p.fall) { const f = Math.min(1, (e - p.fall) / 0.32); a = f * f; if (e > up) a = Math.max(0, 1 - (e - up) / 0.4); }
      p.o.rotation.set(0, -p.dir * (a > 0 ? 1 : 0), -a * Math.PI / 2);
      p.o.position.set(p.x + 0.03 * a, 0.012 + 0.024 * a, p.z + 0.03 * a * p.dir);
    }
  }

  update(v: FreizeitView | undefined, t: number, agents: Map<string, AgentView>, play?: { x: number; y: number }) {
    const seen = new Set<string>();
    for (const x of v?.gatherings ?? []) {
      let g = this.groups.get(x.kind);
      if (g === undefined && !this.groups.has(x.kind)) { g = this.make(x.kind); this.groups.set(x.kind, g as THREE.Group); }
      if (!g) continue;
      seen.add(x.kind);
      const px = x.kind === "tanz" ? x.x + 0.2 : x.x, pz = x.kind === "tanz" ? x.y + 0.2 : x.y;
      g.position.set(px, this.heightAt(px, pz), pz);
      g.visible = true;
    }
    if (play) { // the swings are always there
      let g = this.groups.get("schaukel"); if (!g) { g = this.make("schaukel")!; this.groups.set("schaukel", g); }
      const x = play.x + 0.5, z = play.y + 0.5; seen.add("schaukel"); g.position.set(x, this.heightAt(x, z), z); g.visible = true;
    }
    for (const [k, g] of this.groups) if (g && !seen.has(k)) g.visible = false;
    this.children(agents, t);
    this.skittles(agents, t);
    for (const r of this.ribbons) if (r.parent?.visible) { const a = r.userData.a + t * 1.2; r.position.set(Math.cos(a) * 0.22, 1.0, Math.sin(a) * 0.22); r.rotation.y = -a; r.rotation.z = Math.sin(t * 3 + r.userData.a) * 0.15; }
    if (this.bunting?.parent?.visible) this.bunting.rotation.y = Math.sin(t * 1.7) * 0.01;
  }
}

/** six coloured ribbons hanging from the wreath (animated around the pole) */
function cols6(list: THREE.Mesh[], g: THREE.Group) {
  COLS.forEach((c, i) => {
    const geo = new THREE.PlaneGeometry(0.03, 0.95, 1, 4);
    const p = geo.getAttribute("position");
    for (let k = 0; k < p.count; k++) p.setZ(k, Math.sin((p.getY(k) + 0.5) * 4) * 0.02);
    geo.computeVertexNormals();
    const r = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: c, roughness: 0.7, side: THREE.DoubleSide }));
    const a = (i / COLS.length) * Math.PI * 2;
    r.position.set(Math.cos(a) * 0.2, 1.0, Math.sin(a) * 0.2); r.userData.a = a; r.castShadow = true;
    g.add(r); list.push(r);
  });
}
