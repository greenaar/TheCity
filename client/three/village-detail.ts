// [Visuals] Village life & detail: everything small that makes the village feel inhabited.
//  • roads: kerb stones near the centre, wheel ruts, street lanterns (glow at night), signposts at crossings
//  • plots & fields: rail fences around fields, pastures with sheep / cows, haystacks (summer/autumn),
//    vegetable patches at the farms, wood piles, barrels / crates / sacks at workshops and the market
//  • washing lines with swaying laundry, flower meadows (spring / summer / autumn palettes), a pond with reeds
//    and ducks, benches, wayside crosses, a maypole on the plaza
//  • animals with idle animation: chickens pecking, dogs trotting, sheep / cows grazing, ducks on river + pond,
//    bird flocks overhead, butterflies over the meadows (spring/summer), fireflies on summer nights
// Static things are baked into a handful of merged vertex-coloured meshes per 16×16-tile chunk and season layer
// (frustum-culled, few draw calls); animals are instanced and animated on the CPU (≈ 70 matrices per frame).
// Everything is deterministic from the map (same village → same details).
import * as THREE from "three";
import type { Building, Season, Terrain, WorldMap } from "../../shared/protocol.ts";
import { rng, strSeed } from "./models/kit.ts";
import type { TerrainData } from "./terrain3d.ts";
import { natureExtras } from "./props.ts"; // [Nature]
import { quality, shadows } from "./quality.ts";
import { SWING_POSTS } from "./freizeit3d.ts";
import { Nav, PERSON_RADIUS, WALK_MARGIN, separate, walkTo, type Body, type PersonCircle, type Vec2 } from "./nav.ts";
import type { AgentView } from "../state.ts";

// ---------------------------------------------------------------- templates (merged, vertex-coloured, non-indexed)
type TPart = [THREE.BufferGeometry, number, THREE.Matrix4?];
interface Tpl { pos: Float32Array; nrm: Float32Array; col: Float32Array; h: number; tris: number }
const tcol = new THREE.Color();
function M(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
  return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
}
function tpl(parts: TPart[]): Tpl {
  let n = 0;
  const geos = parts.map(([g0, c, m]) => {
    const g = g0.index ? g0.toNonIndexed() : g0;
    if (g !== g0) g0.dispose();
    if (m) g.applyMatrix4(m);
    if (!g.getAttribute("normal")) g.computeVertexNormals();
    n += g.getAttribute("position").count;
    return [g, c] as const;
  });
  const pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), col = new Float32Array(n * 3);
  let o = 0, h = 0;
  for (const [g, c] of geos) {
    const p = g.getAttribute("position"), q = g.getAttribute("normal");
    tcol.setHex(c);
    for (let i = 0; i < p.count; i++, o++) {
      pos[o * 3] = p.getX(i); pos[o * 3 + 1] = p.getY(i); pos[o * 3 + 2] = p.getZ(i);
      nrm[o * 3] = q.getX(i); nrm[o * 3 + 1] = q.getY(i); nrm[o * 3 + 2] = q.getZ(i);
      col[o * 3] = tcol.r; col[o * 3 + 1] = tcol.g; col[o * 3 + 2] = tcol.b;
      h = Math.max(h, p.getY(i));
    }
    g.dispose();
  }
  return { pos, nrm, col, h, tris: n / 3 };
}
/** instanced-mesh geometry from a template (for the animated things) */
function tplGeo(t: Tpl): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(t.pos, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(t.nrm, 3));
  g.setAttribute("color", new THREE.BufferAttribute(t.col, 3));
  g.computeBoundingSphere();
  return g;
}
const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
const cyl = (a: number, b: number, h: number, s = 8, open = false) => new THREE.CylinderGeometry(a, b, h, s, 1, open);
const sph = (r: number, w = 8, h = 6) => new THREE.SphereGeometry(r, w, h);
const lathe = (pts: [number, number][], seg = 10) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);
/** a patch with an uneven edge that lies on a cylinder round y: angle, height, half width (radians), half height */
function hide(r: number, ang: number, y: number, da: number, dy: number, seed: number, n = 14, rings = 4) {
  const pos: number[] = [r * Math.sin(ang), y, r * Math.cos(ang)], idx: number[] = [];
  for (let k = 1; k <= rings; k++) for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, q = k / rings * (0.82 + 0.13 * Math.sin(a * 2 + seed) + 0.1 * Math.sin(a * 3 + seed * 2.3)), u = ang + Math.cos(a) * q * da; pos.push(r * Math.sin(u), y + Math.sin(a) * q * dy, r * Math.cos(u)); }
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; idx.push(0, 1 + i, 1 + j); for (let k = 0; k < rings - 1; k++) { const o = 1 + k * n; idx.push(o + i, o + n + i, o + n + j, o + i, o + n + j, o + j); } }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
/** tiles from the camera from which a herd is drawn in its plain version */
const HERD_NEAR = 13;
function lumpy(r: number, detail: number, amp: number, seed: number) {
  const g = new THREE.IcosahedronGeometry(r, detail);
  const p = g.getAttribute("position"), v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const k = 1 + amp * Math.sin(v.x * 37 + seed) * Math.sin(v.y * 29 + seed * 2) * Math.sin(v.z * 31 - seed);
    p.setXYZ(i, v.x * k, v.y * k, v.z * k);
  }
  g.computeVertexNormals();
  return g;
}

interface Tpls { [k: string]: Tpl }
let T: Tpls | null = null;
function templates(): Tpls {
  if (T) return T;
  const wood = 0x8a6040, woodD = 0x5e4028, woodL = 0xb08a5a, iron = 0x3a3a3a;
  const t: Tpls = {};
  // fence segment along +x, length 1 (rail fence: posts at both ends, two rails, one diagonal brace)
  t.fence = tpl([
    [box(0.035, 0.26, 0.035), woodD, M(0, 0.13, 0)],
    [box(1.0, 0.025, 0.02), wood, M(0.5, 0.09, 0)],
    [box(1.0, 0.025, 0.02), wood, M(0.5, 0.2, 0)],
    [box(0.03, 0.2, 0.03), woodD, M(0.5, 0.1, 0)],
  ]);
  t.stone = tpl([[new THREE.DodecahedronGeometry(0.05, 0), 0xffffff, M(0, 0.012, 0, 0, 0, 0, 1, 0.45, 0.8)]]);
  t.lanternPost = tpl([
    [cyl(0.022, 0.03, 0.9, 6), 0x3a342e, M(0, 0.45, 0)],
    [cyl(0.05, 0.06, 0.05, 6), 0x5a5048, M(0, 0.025, 0)],
    [box(0.16, 0.018, 0.018), 0x2e2a26, M(0.07, 0.86, 0)],
    [cyl(0.004, 0.004, 0.06, 4), iron, M(0.14, 0.83, 0)],
    [new THREE.ConeGeometry(0.055, 0.045, 4), 0x2a2622, M(0.14, 0.79, 0, 0, Math.PI / 4, 0)],
    [cyl(0.032, 0.026, 0.012, 4), 0x2a2622, M(0.14, 0.69, 0, 0, Math.PI / 4, 0)],
  ]);
  t.lanternGlass = tpl([[cyl(0.036, 0.03, 0.08, 4), 0xffffff, M(0.14, 0.735, 0, 0, Math.PI / 4, 0)]]);
  t.signPost = tpl([[cyl(0.02, 0.024, 0.72, 6), woodD, M(0, 0.36, 0)], [new THREE.ConeGeometry(0.03, 0.04, 6), woodD, M(0, 0.74, 0)]]);
  t.signBoard = tpl([
    [box(0.2, 0.05, 0.012), 0xd8c8a0, M(0.12, 0, 0)],
    [new THREE.CylinderGeometry(0.025, 0.025, 0.012, 3), 0xd8c8a0, M(0.235, 0, 0, Math.PI / 2, 0, -Math.PI / 2)],
    [box(0.12, 0.008, 0.014), 0x5a4a3a, M(0.11, 0, 0)],
  ]);
  t.bench = tpl([
    [box(0.4, 0.025, 0.1), 0x8b5e3a, M(0, 0.12, 0)],
    [box(0.4, 0.06, 0.02), 0x7b5232, M(0, 0.19, -0.045, -0.15)],
    [box(0.025, 0.12, 0.09), woodD, M(-0.16, 0.06, 0)], [box(0.025, 0.12, 0.09), woodD, M(0.16, 0.06, 0)],
    [box(0.022, 0.1, 0.02), woodD, M(-0.16, 0.16, -0.05)], [box(0.022, 0.1, 0.02), woodD, M(0.16, 0.16, -0.05)],
  ]);
  t.cross = tpl([
    [box(0.05, 0.85, 0.05), 0x6a4a30, M(0, 0.425, 0)],
    [box(0.34, 0.045, 0.045), 0x6a4a30, M(0, 0.62, 0)],
    [box(0.14, 0.012, 0.13), 0x5a3a24, M(-0.06, 0.88, 0, 0, 0, 0.55)], [box(0.14, 0.012, 0.13), 0x5a3a24, M(0.06, 0.88, 0, 0, 0, -0.55)],
    [box(0.03, 0.14, 0.012), 0xe8dcc0, M(0, 0.6, 0.03)], [box(0.1, 0.025, 0.012), 0xe8dcc0, M(0, 0.63, 0.03)],
    [lathe([[0, 0], [0.12, 0], [0.13, 0.06], [0, 0.07]], 8), 0x8a8478, M(0, -0.03, 0)],
  ]);
  t.crossFlowers = tpl([[sph(0.03, 6, 4), 0xd84a5a, M(0.07, 0.05, 0.06)], [sph(0.026, 6, 4), 0xf0d040, M(-0.06, 0.05, 0.07)], [sph(0.025, 6, 4), 0xffffff, M(0.0, 0.05, 0.09)]]);
  t.barrel = tpl([
    [lathe([[0, 0], [0.062, 0], [0.074, 0.075], [0.062, 0.15], [0, 0.15]], 10), 0x8a5a33],
    [cyl(0.07, 0.07, 0.012, 10, true), iron, M(0, 0.035, 0)], [cyl(0.07, 0.07, 0.012, 10, true), iron, M(0, 0.115, 0)],
    [cyl(0.06, 0.06, 0.004, 10), 0x6a4426, M(0, 0.15, 0)],
  ]);
  t.crate = tpl([
    [box(0.17, 0.11, 0.13), 0xa07448, M(0, 0.055, 0)],
    [box(0.175, 0.015, 0.135), 0x7a5432, M(0, 0.03, 0)], [box(0.175, 0.015, 0.135), 0x7a5432, M(0, 0.085, 0)],
  ]);
  t.apples = tpl([0, 1, 2, 3, 4, 5].map((i) => [sph(0.025, 6, 5), i % 3 ? 0xc8342c : 0xd8a030, M(-0.05 + (i % 3) * 0.05, 0.115, (i < 3 ? -0.025 : 0.025))] as TPart));
  t.cabbages = tpl([0, 1, 2, 3].map((i) => [sph(0.035, 7, 5), 0x7aa858, M(-0.04 + (i % 2) * 0.08, 0.12, (i < 2 ? -0.03 : 0.03))] as TPart));
  t.sack = tpl([
    [lathe([[0, 0], [0.06, 0], [0.07, 0.05], [0.055, 0.11], [0.02, 0.135], [0, 0.14]], 9), 0xd8c8a0],
    [cyl(0.022, 0.026, 0.02, 6), 0x9a7a50, M(0, 0.135, 0)],
  ]);
  t.basket = tpl([[lathe([[0, 0], [0.06, 0], [0.075, 0.07], [0.0, 0.07]], 10), 0xb08850], [sph(0.03, 6, 4), 0xd8a030, M(0.02, 0.07, 0)], [sph(0.028, 6, 4), 0xc8342c, M(-0.025, 0.07, 0.01)]]);
  t.pumpkin = tpl([[sph(0.07, 10, 7), 0xe07a20, M(0, 0.045, 0, 0, 0, 0, 1, 0.65, 1)], [cyl(0.008, 0.01, 0.03, 5), 0x5a6a2a, M(0, 0.1, 0)]]);
  // wood pile: logs lying along x, 4 + 3 + 2, light end grain
  {
    const p: TPart[] = [];
    const rows = [4, 3, 2];
    rows.forEach((n, ri) => {
      for (let i = 0; i < n; i++) {
        const z = (i - (n - 1) / 2) * 0.095, y = 0.045 + ri * 0.08;
        p.push([cyl(0.045, 0.045, 0.56, 7), 0x7a5232, M(0, y, z, 0, 0, Math.PI / 2)]);
        for (const s of [-1, 1]) p.push([cyl(0.041, 0.041, 0.006, 7), 0xc8a070, M(s * 0.281, y, z, 0, 0, Math.PI / 2)]);
      }
    });
    p.push([box(0.04, 0.3, 0.04), woodD, M(-0.24, 0.15, 0.21)], [box(0.04, 0.3, 0.04), woodD, M(0.24, 0.15, 0.21)]);
    t.woodpile = tpl(p);
    t.woodSnow = tpl([[box(0.6, 0.04, 0.24), 0xf4f8fc, M(0, 0.25, 0)], [box(0.5, 0.03, 0.34), 0xf4f8fc, M(0, 0.17, 0, 0.7, 0, 0)]]);
  }
  // hay stook: hay stack around a pole
  t.hay = tpl([
    [lathe([[0, 0], [0.24, 0], [0.25, 0.08], [0.2, 0.26], [0.11, 0.4], [0.03, 0.47], [0, 0.48]], 12), 0xc0a058],
    [cyl(0.012, 0.012, 0.16, 5), woodD, M(0, 0.52, 0)],
    [lathe([[0.255, 0.07], [0.258, 0.1], [0.2, 0.1]], 12), 0xa88a40],
  ]);
  // vegetable patch 1.4 × 1.0: soil bed with ridges
  {
    const p: TPart[] = [[box(1.4, 0.03, 1.0), 0x5a4030, M(0, 0.0, 0)]];
    for (let i = 0; i < 4; i++) p.push([box(1.3, 0.035, 0.1), 0x6a4a34, M(0, 0.02, -0.36 + i * 0.24)]);
    p.push([box(1.44, 0.05, 0.03), woodD, M(0, 0.02, 0.52)], [box(1.44, 0.05, 0.03), woodD, M(0, 0.02, -0.52)], [box(0.03, 0.05, 1.04), woodD, M(0.72, 0.02, 0)], [box(0.03, 0.05, 1.04), woodD, M(-0.72, 0.02, 0)]);
    t.bed = tpl(p);
    const c: TPart[] = [];
    for (let i = 0; i < 3; i++) for (let k = 0; k < 6; k++) c.push([lumpy(0.055, 0, 0.18, i * 7 + k), i === 1 ? 0x6a9a4a : 0x88aa70, M(-0.55 + k * 0.22, 0.07, -0.36 + i * 0.24, 0, k, 0, 1, 0.75, 1)]);
    for (let k = 0; k < 3; k++) for (const [dx, dz] of [[-0.05, -0.04], [0.05, -0.04], [0, 0.05]]) c.push([cyl(0.006, 0.006, 0.42, 4), 0x8a6a40, M(-0.45 + k * 0.45 + dx, 0.22, 0.36 + dz, dz * 2, 0, -dx * 2)]);
    for (let k = 0; k < 3; k++) c.push([lumpy(0.05, 0, 0.3, k), 0x4a8a3a, M(-0.45 + k * 0.45, 0.2, 0.36, 0, 0, 0, 0.8, 2.2, 0.8)]);
    t.crops = tpl(c);
  }
  // washing line: two posts 1.2 apart along x + rope
  t.linePosts = tpl([[box(0.035, 0.5, 0.035), woodD, M(-0.6, 0.25, 0)], [box(0.035, 0.5, 0.035), woodD, M(0.6, 0.25, 0)], [cyl(0.003, 0.003, 1.2, 3), 0xe8e0d0, M(0, 0.46, 0, 0, 0, Math.PI / 2)]]);
  t.cloth = tpl([[box(0.15, 0.17, 0.006), 0xffffff, M(0, -0.085, 0)]]);
  t.shirt = tpl([[box(0.13, 0.15, 0.006), 0xffffff, M(0, -0.075, 0)], [box(0.07, 0.05, 0.006), 0xffffff, M(-0.09, -0.02, 0, 0, 0, 0.5)], [box(0.07, 0.05, 0.006), 0xffffff, M(0.09, -0.02, 0, 0, 0, -0.5)]]);
  // flowers: stems (green) + blossoms (tinted)
  {
    const s: TPart[] = [], b: TPart[] = [];
    const r = rng(11);
    for (let i = 0; i < 3; i++) {
      const x = (r() - 0.5) * 0.12, z = (r() - 0.5) * 0.12, h = 0.07 + r() * 0.06;
      s.push([new THREE.PlaneGeometry(0.012, h), 0x4a7a32, M(x, h / 2, z, 0, r() * 3, 0)]);
      b.push([new THREE.OctahedronGeometry(0.021, 0), 0xffffff, M(x, h, z, 0, r() * 3, 0, 1, 0.7, 1)]);
    }
    s.push([new THREE.ConeGeometry(0.035, 0.05, 4), 0x5a8a3a, M(0, 0.02, 0)]);
    t.stems = tpl(s); t.blooms = tpl(b);
  }
  t.reed = tpl([0, 1, 2, 3, 4].map((i) => [new THREE.ConeGeometry(0.012, 0.32 + (i % 3) * 0.06, 3), 0x6a8a4a, M((i - 2) * 0.03, 0.16, (i % 2) * 0.03, (i - 2) * 0.08, 0, 0)] as TPart).concat([[cyl(0.012, 0.012, 0.06, 5), 0x5a3a24, M(0.02, 0.36, 0.01)]]));
  // maypole: spiral-striped pole, wreath, guild boards, little crown
  {
    const p: TPart[] = [];
    const H = 3.4, n = 26;
    for (let i = 0; i < n; i++) p.push([cyl(0.045 - i * 0.0008, 0.046 - i * 0.0008, H / n, 8), i % 2 ? 0x3a6ab0 : 0xf4f0e6, M(0, (i + 0.5) * (H / n), 0, 0, i * 0.4, 0.06)]);
    p.push([new THREE.TorusGeometry(0.28, 0.035, 6, 20), 0x3a6a3a, M(0, 2.75, 0, Math.PI / 2)]);
    for (let i = 0; i < 8; i++) p.push([sph(0.03, 5, 4), [0xd83a3a, 0xf0d040, 0xffffff][i % 3]!, M(Math.cos(i * 0.785) * 0.28, 2.75, Math.sin(i * 0.785) * 0.28)]);
    for (let i = 0; i < 4; i++) p.push([cyl(0.004, 0.004, 0.5, 3), 0xe8e0d0, M(Math.cos(i * 1.57) * 0.14, 2.52, Math.sin(i * 1.57) * 0.14, Math.sin(i * 1.57) * 0.5, 0, -Math.cos(i * 1.57) * 0.5)]);
    p.push([box(0.6, 0.02, 0.02), woodD, M(0, 2.2, 0)], [box(0.02, 0.02, 0.6), woodD, M(0, 2.0, 0)]);
    for (const [x, z, c] of [[0.3, 0, 0xc8a040], [-0.3, 0, 0x8a3a2a], [0, 0.3, 0x3a6a8a], [0, -0.3, 0x6a8a3a]] as const) p.push([box(x ? 0.012 : 0.14, 0.16, x ? 0.14 : 0.012), c, M(x, x ? 2.1 : 1.9, z)]);
    p.push([new THREE.ConeGeometry(0.18, 0.5, 8), 0x3f6a3a, M(0, H + 0.2, 0)]);
    p.push([new THREE.ConeGeometry(0.13, 0.3, 8), 0x4a7a44, M(0, H + 0.42, 0)]);
    p.push([lathe([[0, 0], [0.12, 0], [0.1, 0.08], [0, 0.08]], 8), 0x8a8478]);
    t.maypole = tpl(p);
  }
  // ---- [Nature] garden & farmyard clutter
  // picket fence segment along +x (length 1): pointed pickets between two rails, weathered whitewash
  {
    const p: TPart[] = [[box(0.04, 0.3, 0.04), woodD, M(0, 0.15, 0)], [box(1.0, 0.03, 0.018), 0xd8d0bc, M(0.5, 0.09, -0.012)], [box(1.0, 0.03, 0.018), 0xd8d0bc, M(0.5, 0.2, -0.012)]];
    for (let i = 0; i < 8; i++) {
      p.push([box(0.06, 0.24, 0.014), i % 3 ? 0xe8e2d2 : 0xdcd4c0, M(0.07 + i * 0.122, 0.13, 0)]);
      p.push([new THREE.ConeGeometry(0.043, 0.05, 4), 0xe8e2d2, M(0.07 + i * 0.122, 0.275, 0, 0, Math.PI / 4, 0, 1, 1, 0.33)]);
    }
    t.picket = tpl(p);
  }
  // wattle fence segment along +x (length 1): stakes with woven willow rods
  {
    const p: TPart[] = [];
    for (let i = 0; i < 5; i++) p.push([cyl(0.014, 0.017, 0.3, 5), woodD, M(i * 0.25, 0.15, 0)]);
    for (let k = 0; k < 6; k++) for (let i = 0; i < 4; i++) {
      const z = ((i + k) % 2 ? 0.012 : -0.012);
      p.push([cyl(0.011, 0.011, 0.26, 4), k % 2 ? 0x9a7a4a : 0x8a6a40, M(i * 0.25 + 0.125, 0.05 + k * 0.038, z, 0, 0, Math.PI / 2)]);
    }
    t.wattle = tpl(p);
  }
  // dry stone wall segment along +x (length 1): two courses of lumpy stones, moss on top
  {
    const p: TPart[] = [];
    const r = rng(91);
    for (let c = 0; c < 2; c++) for (let i = 0; i < 6; i++) {
      const g = 0.55 + r() * 0.2;
      tcol.setRGB(g, g * 0.97, g * 0.9);
      p.push([lumpy(0.1, 0, 0.25, i * 3 + c), tcol.getHex(), M(0.085 + i * 0.167 + (c ? 0.08 : 0), 0.07 + c * 0.12, (r() - 0.5) * 0.03, 0, r() * 3, 0, 1, 0.62, 0.85)]);
    }
    for (let i = 0; i < 4; i++) p.push([lumpy(0.07, 0, 0.3, i + 40), 0x6a8040, M(0.15 + i * 0.25 + r() * 0.05, 0.27, 0, 0, 0, 0, 1.4, 0.35, 1)]);
    t.stoneWall = tpl(p);
  }
  // flower bed along a wall (along +x, length 0.9): soil edge + mixed perennials
  {
    const p: TPart[] = [[box(0.9, 0.04, 0.22), 0x5a4030, M(0, 0.01, 0)]];
    const r = rng(17);
    const cols = [0xd8434f, 0xf5d04a, 0xffffff, 0xb88ae0, 0xf29ac0, 0xe8803a];
    for (let i = 0; i < 9; i++) {
      const x = -0.4 + i * 0.1 + (r() - 0.5) * 0.04, z = (r() - 0.5) * 0.1, h = 0.06 + r() * 0.08;
      p.push([lumpy(0.045, 0, 0.25, i), 0x4f7a34, M(x, 0.04, z, 0, 0, 0, 1, 0.8, 1)]);
      const c = cols[Math.floor(r() * cols.length)]!;
      for (let k = 0; k < 3; k++) p.push([new THREE.IcosahedronGeometry(0.018, 0), c, M(x + (r() - 0.5) * 0.06, h, z + (r() - 0.5) * 0.06, 0, 0, 0, 1, 0.7, 1)]);
      if (i % 3 === 0) p.push([cyl(0.006, 0.006, h + 0.08, 3), 0x5a8a3a, M(x, (h + 0.08) / 2, z)], [new THREE.ConeGeometry(0.022, 0.08, 6), cols[(i + 2) % cols.length]!, M(x, h + 0.1, z)]);
    }
    t.flowerBed = tpl(p);
  }
  // straw bee skeps on a little bench
  {
    const p: TPart[] = [[box(0.5, 0.025, 0.16), 0x8b5e3a, M(0, 0.16, 0)], [box(0.03, 0.16, 0.14), woodD, M(-0.2, 0.08, 0)], [box(0.03, 0.16, 0.14), woodD, M(0.2, 0.08, 0)], [box(0.56, 0.02, 0.2), 0x6a4a30, M(0, 0.42, 0)]];
    for (const x of [-0.14, 0.14]) {
      p.push([lathe([[0, 0], [0.075, 0], [0.078, 0.05], [0.068, 0.1], [0.045, 0.14], [0.015, 0.16], [0, 0.162]], 10), 0xc8a050, M(x, 0.172, 0)]);
      for (let k = 0; k < 3; k++) p.push([new THREE.TorusGeometry(0.074 - k * 0.012, 0.006, 4, 12), 0xa88238, M(x, 0.2 + k * 0.04, 0, Math.PI / 2)]);
      p.push([box(0.03, 0.012, 0.01), 0x2a2018, M(x, 0.18, 0.074)]);
    }
    t.skeps = tpl(p);
  }
  // scarecrow: pole, cross arm, coat, sack head, straw hat, straw tufts
  t.scarecrow = tpl([
    [cyl(0.018, 0.022, 0.95, 5), woodD, M(0, 0.47, 0)],
    [cyl(0.014, 0.014, 0.6, 5), woodD, M(0, 0.68, 0, 0, 0, Math.PI / 2)],
    [box(0.2, 0.26, 0.1), 0x5a6a8a, M(0, 0.6, 0)],
    [box(0.52, 0.07, 0.08), 0x5a6a8a, M(0, 0.69, 0)],
    [box(0.06, 0.06, 0.06), 0xd8c070, M(-0.28, 0.68, 0)], [box(0.06, 0.06, 0.06), 0xd8c070, M(0.28, 0.68, 0)],
    [sph(0.075, 8, 6), 0xd8c8a0, M(0, 0.82, 0)],
    [lathe([[0, 0], [0.15, 0], [0.15, 0.012], [0.07, 0.02], [0.06, 0.09], [0, 0.1]], 10), 0xc8a050, M(0, 0.86, 0)],
    [box(0.07, 0.06, 0.07), 0xa03a2a, M(0, 0.5, 0.03)],
    [new THREE.ConeGeometry(0.06, 0.12, 5), 0xd8c070, M(0, 0.43, 0, Math.PI)],
  ]);
  // hay cart (parked, shafts resting on the ground) along +x
  {
    const p: TPart[] = [
      [box(0.6, 0.04, 0.36), 0x8a6040, M(0, 0.22, 0)],
      [box(0.6, 0.1, 0.02), 0x7a5232, M(0, 0.28, 0.17)], [box(0.6, 0.1, 0.02), 0x7a5232, M(0, 0.28, -0.17)],
      [box(0.02, 0.1, 0.36), 0x7a5232, M(-0.3, 0.28, 0)],
      [cyl(0.012, 0.016, 0.62, 5), woodD, M(0.56, 0.12, 0.12, 0, 0, Math.PI / 2 + 0.33)], [cyl(0.012, 0.016, 0.62, 5), woodD, M(0.56, 0.12, -0.12, 0, 0, Math.PI / 2 + 0.33)],
      [cyl(0.02, 0.02, 0.48, 5), iron, M(-0.05, 0.13, 0, Math.PI / 2)],
    ];
    for (const z of [-0.22, 0.22]) {
      p.push([new THREE.TorusGeometry(0.12, 0.016, 5, 14), 0x5a3e28, M(-0.05, 0.13, z)]);
      for (let k = 0; k < 3; k++) p.push([box(0.012, 0.23, 0.012), 0x6a4a30, M(-0.05, 0.13, z, 0, 0, k * Math.PI / 3)]);
      p.push([cyl(0.03, 0.03, 0.03, 6), 0x4a3424, M(-0.05, 0.13, z, Math.PI / 2)]);
    }
    t.cart = tpl(p);
    t.cartHay = tpl([[lumpy(0.2, 1, 0.12, 3), 0xd0b060, M(0, 0.36, 0, 0, 0, 0, 1.5, 0.6, 0.95)]]);
    t.cartSacks = tpl([[sph(0.08, 7, 5), 0xd8c8a0, M(-0.12, 0.3, 0.06, 0, 0, 0, 1.1, 0.8, 0.9)], [sph(0.08, 7, 5), 0xd0bc90, M(0.1, 0.3, -0.05, 0, 0, 0, 1.1, 0.8, 0.9)], [sph(0.075, 7, 5), 0xd8c8a0, M(0, 0.38, 0.02, 0, 0, 0, 1.1, 0.8, 0.9)]]);
    t.cartLogs = tpl([0, 1, 2, 3, 4].map((i) => [cyl(0.045, 0.045, 0.7, 7), i % 2 ? 0x7a5232 : 0x6a4a2c, M(0, 0.29 + (i > 2 ? 0.08 : 0), -0.1 + (i % 3) * 0.1 + (i > 2 ? 0.05 : 0), 0, 0, Math.PI / 2)] as TPart));
  }
  // wooden water trough
  t.trough = tpl([[box(0.6, 0.14, 0.22), 0x7a5634, M(0, 0.09, 0)], [box(0.54, 0.01, 0.16), 0x4f7f8a, M(0, 0.15, 0)], [box(0.04, 0.04, 0.26), woodD, M(-0.24, 0.02, 0)], [box(0.04, 0.04, 0.26), woodD, M(0.24, 0.02, 0)]]);
  // chopping block with axe
  t.chopBlock = tpl([[cyl(0.08, 0.09, 0.14, 9), 0x7a5232, M(0, 0.07, 0)], [cyl(0.077, 0.077, 0.006, 9), 0xc8a070, M(0, 0.142, 0)], [cyl(0.008, 0.008, 0.2, 4), 0x9a7a50, M(0.03, 0.2, 0, 0, 0, 0.5)], [box(0.05, 0.035, 0.01), iron, M(-0.02, 0.15, 0, 0, 0, 0.5)]]);
  // flower pots by doors
  t.pots = tpl([[lathe([[0, 0], [0.04, 0], [0.05, 0.07], [0, 0.07]], 8), 0xb0603a, M(0, 0, 0)], [lumpy(0.045, 0, 0.3, 4), 0x4f7a34, M(0, 0.09, 0)], [sph(0.016, 5, 4), 0xd8434f, M(0.02, 0.12, 0.01)], [sph(0.016, 5, 4), 0xd8434f, M(-0.02, 0.11, -0.01)],
    [lathe([[0, 0], [0.032, 0], [0.04, 0.055], [0, 0.055]], 8), 0xa8583a, M(0.11, 0, 0.02)], [lumpy(0.035, 0, 0.3, 6), 0x5a8a3a, M(0.11, 0.07, 0.02)], [sph(0.014, 5, 4), 0xf5d04a, M(0.12, 0.095, 0.02)]]);

  // pond rim stones and water handled separately; animals (built along +z = forward)
  t.chicken = tpl([
    [sph(0.042, 8, 6), 0xffffff, M(0, 0.06, 0, 0, 0, 0, 0.9, 0.85, 1.25)],
    [new THREE.ConeGeometry(0.028, 0.05, 5), 0xffffff, M(0, 0.085, -0.05, -0.6)],
    [sph(0.022, 7, 5), 0xffffff, M(0, 0.105, 0.04)],
    [new THREE.ConeGeometry(0.008, 0.02, 4), 0xe8a030, M(0, 0.103, 0.065, Math.PI / 2)],
    [sph(0.009, 5, 4), 0xd8282a, M(0, 0.128, 0.042, 0, 0, 0, 0.6, 1, 1.4)],
    [cyl(0.004, 0.004, 0.06, 3), 0xe0a030, M(-0.015, 0.03, 0)], [cyl(0.004, 0.004, 0.06, 3), 0xe0a030, M(0.015, 0.03, 0)],
  ]);
  t.sheepBody = tpl([
    [lumpy(0.12, 1, 0.12, 3), 0xffffff, M(0, 0.2, 0, 0, 0, 0, 0.95, 0.8, 1.25)],
    ...[[-0.06, -0.09], [0.06, -0.09], [-0.06, 0.09], [0.06, 0.09]].map(([x, z]) => [cyl(0.016, 0.014, 0.18, 5), 0x2e2a28, M(x, 0.09, z)] as TPart),
  ]);
  t.sheepHead = tpl([
    [new THREE.CapsuleGeometry(0.038, 0.05, 3, 7), 0x2e2a28, M(0, 0, 0.04, Math.PI / 2 - 0.3)],
    [lumpy(0.045, 0, 0.15, 5), 0xffffff, M(0, 0.03, 0.0)],
    [sph(0.02, 5, 4), 0x2e2a28, M(-0.045, 0.01, 0.02, 0, 0, 0, 1, 0.5, 1.4)], [sph(0.02, 5, 4), 0x2e2a28, M(0.045, 0.01, 0.02, 0, 0, 0, 1, 0.5, 1.4)],
  ]);
  // cow: barrel, hips and shoulders in one line, patches that lie flush in the coat; the head piece starts with the neck at the withers, so that a grazing cow
  // reaches the grass
  const cowC = 0x9a5a30, cowW = 0xf4f0e6, hornC = 0xe8dcc0, L4 = [-1, 1];
  // near ones in full, and a plain version (about a fifth of the triangles) for a herd that is far away
  for (const far of [false, true]) {
    const less = (n: number, min: number) => (far ? Math.max(min, Math.round(n * 0.5)) : n), sph = (r: number, w = 8, h = 6) => new THREE.SphereGeometry(r, less(w, 4), less(h, 3)), cyl = (a: number, b: number, h: number, n = 8) => new THREE.CylinderGeometry(a, b, h, less(n, 4), 1, far);
    const coat = (r: number, ang: number, y: number, da: number, dy: number, seed: number) => (far ? hide(r + 0.004, ang, y, da, dy, seed, 7, 2) : hide(r, ang, y, da, dy, seed));
    t[`cowBody${far ? "Far" : ""}`] = tpl([
      [cyl(0.116, 0.12, 0.32, 14), cowC, M(0, 0.3, 0, Math.PI / 2, 0, 0, 0.94, 1, 1.02)],
      [sph(0.118, 12, 9), cowC, M(0, 0.303, -0.16, 0, 0, 0, 0.96, 1.02, 0.9)], [sph(0.116, 12, 9), cowC, M(0, 0.298, 0.16, 0, 0, 0, 0.92, 1.05, 0.85)],
      [sph(0.105, 10, 7), cowW, M(0, 0.255, -0.01, 0, 0, 0, 0.96, 0.86, 1.6)], [sph(0.05, 8, 6), cowC, M(0, 0.225, 0.225, 0, 0, 0, 0.75, 1.1, 0.9)],
      // patches: pieces of the same surfaces, a hair larger
      [coat(0.1225, 1.75, 0.035, 0.95, 0.1, 1), cowW, M(0, 0.3, 0, Math.PI / 2, 0, 0, 0.94, 1, 1.02)], [coat(0.1225, -1.9, -0.045, 0.75, 0.085, 4), cowW, M(0, 0.3, 0, Math.PI / 2, 0, 0, 0.94, 1, 1.02)],
      [new THREE.SphereGeometry(far ? 0.125 : 0.1205, far ? 4 : 8, far ? 3 : 6, 2.2, 1.7, 0.5, 1.3), cowW, M(0, 0.303, -0.16, 0, 0, 0, 0.96, 1.02, 0.9)],
      [new THREE.SphereGeometry(far ? 0.123 : 0.1185, far ? 4 : 8, far ? 3 : 6, -0.7, 1.5, 0.7, 1.2), cowW, M(0, 0.298, 0.16, 0, 0, 0, 0.92, 1.05, 0.85)],
      ...L4.flatMap((s): TPart[] => [
        [sph(0.026, 7, 5), cowC, M(s * 0.055, 0.386, -0.19, 0, 0, 0, 1.1, 0.7, 1.6)], [sph(0.06, 8, 6), cowC, M(s * 0.062, 0.235, -0.185, 0, 0, 0, 0.7, 1.35, 1)], [sph(0.05, 8, 6), cowC, M(s * 0.06, 0.235, 0.165, 0, 0, 0, 0.7, 1.3, 0.9)],
        [cyl(0.03, 0.02, 0.13, 7), cowC, M(s * 0.062, 0.145, -0.195, 0.1)], [cyl(0.026, 0.02, 0.13, 7), cowC, M(s * 0.06, 0.145, 0.165)],
        [cyl(0.019, 0.02, 0.09, 7), cowW, M(s * 0.062, 0.06, -0.2)], [cyl(0.019, 0.02, 0.09, 7), cowW, M(s * 0.06, 0.06, 0.165)],
        [cyl(0.022, 0.027, 0.026, 7), 0x2a2420, M(s * 0.062, 0.013, -0.2)], [cyl(0.022, 0.027, 0.026, 7), 0x2a2420, M(s * 0.06, 0.013, 0.167)],
        [cyl(0.007, 0.006, 0.026, 4), 0xe09a98, M(s * 0.018, 0.143, -0.1)], [cyl(0.007, 0.006, 0.026, 4), 0xe09a98, M(s * 0.018, 0.143, -0.135)],
      ]),
      [sph(0.045, 8, 6), 0xe8a8a4, M(0, 0.178, -0.115, 0, 0, 0, 0.95, 0.75, 1.1)],
      [cyl(0.009, 0.007, 0.21, 5), cowC, M(0, 0.275, -0.278, 0.1)], [sph(0.017, 6, 5), 0x3a2a20, M(0, 0.16, -0.29, 0, 0, 0, 0.9, 1.9, 0.9)],
    ]);
    t[`cowHead${far ? "Far" : ""}`] = tpl([
      [cyl(0.052, 0.088, 0.2, 10), cowC, M(0, 0.03, 0.065, 1.15)], [sph(0.045, 7, 5), cowC, M(0, -0.02, 0.075, 0.4, 0, 0, 0.42, 1, 1.5)],
      [sph(0.054, 9, 7), cowC, M(0, 0.083, 0.17, 0, 0, 0, 0.95, 0.95, 1)], [cyl(0.036, 0.051, 0.13, 9), cowC, M(0, 0.058, 0.222, 2)],
      [sph(0.024, 7, 5), cowW, M(0, 0.099, 0.212, 0.42, 0, 0, 0.75, 0.5, 2.1)],
      [sph(0.041, 9, 7), 0xe8b0a0, M(0, 0.03, 0.287, 0, 0, 0, 1.08, 0.85, 0.75)],
      ...(far ? [] : L4).flatMap((s): TPart[] => [
        [sph(0.006, 5, 4), 0x7a4a44, M(s * 0.018, 0.04, 0.314)], [sph(0.0105, 6, 5), 0x1a1410, M(s * 0.045, 0.088, 0.202)],
        [sph(0.025, 6, 5), cowC, M(s * 0.078, 0.088, 0.158, 0, 0, s * -0.25, 1.5, 0.5, 0.8)], [sph(0.016, 5, 4), 0xe8b0a0, M(s * 0.082, 0.085, 0.166, 0, 0, s * -0.25, 1.4, 0.4, 0.7)],
        [cyl(0.009, 0.013, 0.045, 6), hornC, M(s * 0.05, 0.13, 0.16, 0, 0, s * -1)], [new THREE.ConeGeometry(0.009, 0.045, 6), hornC, M(s * 0.073, 0.158, 0.163, 0.1, 0, s * -0.25)],
      ]),
    ]);
  }
  t.dog = tpl([
    [new THREE.CapsuleGeometry(0.045, 0.11, 3, 8), 0xffffff, M(0, 0.13, 0, Math.PI / 2)],
    [sph(0.045, 8, 6), 0xffffff, M(0, 0.19, 0.11)],
    [new THREE.CapsuleGeometry(0.022, 0.035, 3, 6), 0xffffff, M(0, 0.175, 0.16, Math.PI / 2)],
    [sph(0.011, 5, 4), 0x1a1414, M(0, 0.18, 0.193)],
    [sph(0.02, 5, 4), 0xa08060, M(-0.035, 0.22, 0.1, 0, 0, 0.5, 0.6, 1.3, 0.8)], [sph(0.02, 5, 4), 0xa08060, M(0.035, 0.22, 0.1, 0, 0, -0.5, 0.6, 1.3, 0.8)],
    ...[[-0.03, -0.06], [0.03, -0.06], [-0.03, 0.07], [0.03, 0.07]].map(([x, z]) => [cyl(0.012, 0.011, 0.13, 5), 0xffffff, M(x, 0.065, z)] as TPart),
    [cyl(0.009, 0.006, 0.09, 4), 0xffffff, M(0, 0.18, -0.1, -0.7)],
  ]);
  t.duck = tpl([
    [sph(0.045, 8, 6), 0xffffff, M(0, 0.03, 0, 0, 0, 0, 0.85, 0.65, 1.3)],
    [sph(0.026, 7, 5), 0xd8e0d0, M(0, 0.075, 0.045)],
    [new THREE.BoxGeometry(0.02, 0.008, 0.03), 0xe8a030, M(0, 0.07, 0.075)],
    [new THREE.ConeGeometry(0.02, 0.04, 4), 0xffffff, M(0, 0.05, -0.055, -1.1)],
  ]);
  t.bird = tpl([
    [new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0.04, -0.15, 0.07, -0.02, 0, 0, -0.03, 0, 0, 0.04, 0, 0, -0.03, 0.15, 0.07, -0.02], 3)), 0x2a2622],
    [sph(0.018, 5, 4), 0x2a2622, M(0, 0, 0.0, 0, 0, 0, 0.8, 0.7, 2)],
  ]);
  t.butterfly = tpl([
    [new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0.02, -0.05, 0, 0.035, -0.045, 0, -0.03, 0, 0, 0.02, -0.045, 0, -0.03, 0, 0, -0.02, 0, 0, 0.02, 0, 0, -0.02, 0.045, 0, -0.03, 0, 0, 0.02, 0.045, 0, -0.03, 0.05, 0, 0.035], 3)), 0xffffff],
  ]);
  T = t;
  return t;
}

// ---------------------------------------------------------------- baking into layer/chunk buffers
type Layer = "static" | "snow" | "hay" | "crops" | "flSpring" | "flSummer" | "flAutumn" | "laundry" | "reeds" | "glass" | "pool";
const SWAY: Partial<Record<Layer, number>> = { flSpring: 0.02, flSummer: 0.02, flAutumn: 0.02, laundry: 0.06, reeds: 0.05 };
const SHADOW: Partial<Record<Layer, boolean>> = { static: quality === "hoch" && shadows === "full", hay: quality !== "niedrig", laundry: quality === "hoch" && shadows === "full" }; // [Nature] small clutter casts no shadows below "hoch"
class Buf {
  pos: number[] = []; nrm: number[] = []; col: number[] = []; sway: number[] = [];
}
const v3 = new THREE.Vector3(), n3 = new THREE.Vector3(), nm = new THREE.Matrix3();

// ---------------------------------------------------------------- public object
export interface VillageDetailCtx {
  agents?: Map<string, AgentView>;
  /** animal bodies of other systems (animals.ts) for cross-species separation */
  bodies?: readonly Body[];
}

export interface VillageDetail {
  root: THREE.Group;
  /** draw calls / triangles of what is currently visible (approx.) */
  stats(): { meshes: number; tris: number; info: Record<string, unknown> };
  /** static obstacle index built from buildings, fences, furniture and nature props */
  nav: Nav;
  /** currently active critter bodies (fresh positions each frame) for cross-system avoidance */
  bodies(): Body[];
  /** [Animals] every animal that can be seen now, for picking */
  beasts(): { kind: string; x: number; z: number }[];
  /** walkable land check (water/rock excluded, bridges crossable) shared with animals.ts */
  land(x: number, z: number): boolean;
  update(dt: number, t: number, night: number, season: Season, camPos: THREE.Vector3, ctx?: VillageDetailCtx): void;
  dispose(): void;
}

const CH = 32;

export function createVillageDetail(map: WorldMap, buildings: Building[], terrain: TerrainData): VillageDetail {
  const W = map.width, Hh = map.height;
  const tp = templates();
  const fract = (v: number) => v - Math.floor(v); // [Free orientation]
  const LOOSE = new Set<Tpl | undefined>([tp.sack, tp.bench, tp.crate, tp.barrel, tp.chopBlock, tp.trough, tp.skeps, tp.basket, tp.pumpkin, tp.hay, tp.scarecrow, tp.pots, tp.stone]);
  const root = new THREE.Group();
  root.name = "village-detail";
  const R = rng(strSeed(`detail:${W}x${Hh}:${buildings.length > 0 ? buildings[0]!.id : ""}`));
  const hAt = (x: number, z: number) => terrain.heightAt(x, z);
  const ter = (x: number, y: number): Terrain | null => (x < 0 || y < 0 || x >= W || y >= Hh ? null : map.terrain[y * W + x]!);
  const known = (x: number, y: number) => terrain.isKnown(Math.floor(x), Math.floor(y));

  // ---- occupancy: 1 building (+margin), 2 blocked by a prop (tree/stone/bush), 3 used by us
  const occ = new Uint8Array(W * Hh);
  const bldg = new Uint8Array(W * Hh);
  const nav = new Nav();
  for (const b of buildings) {
    const m = b.kind === "house" || b.kind === "farm" ? 1 : b.kind === "graveyard" || b.kind === "well" || b.kind === "market" ? 0 : 1;
    for (let y = b.y - m; y < b.y + b.h + m; y++) for (let x = b.x - m; x < b.x + b.w + m; x++) if (x >= 0 && y >= 0 && x < W && y < Hh) occ[y * W + x] = 1;
    for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) if (x >= 0 && y >= 0 && x < W && y < Hh) bldg[y * W + x] = 1;
    if (b.door.x >= 0 && b.door.y >= 0 && b.door.x < W && b.door.y < Hh) occ[b.door.y * W + b.door.x] = 1;
    nav.addRect(b.x, b.y, b.x + b.w, b.y + b.h); // exact building footprint (animals walk around it)
  }
  for (const p of map.props) if (p.kind !== "flowers" && p.kind !== "wheat") { const x = Math.floor(p.x), y = Math.floor(p.y); if (x >= 0 && y >= 0 && x < W && y < Hh && !occ[y * W + x]) occ[y * W + x] = 2; }
  for (const [kx, ky, kw, kh] of map.keep ?? []) for (let y = ky; y < ky + kh; y++) for (let x = kx; x < kx + kw; x++) if (x >= 0 && y >= 0 && x < W && y < Hh && !occ[y * W + x]) occ[y * W + x] = 3; // [Beneath] [Saints] [Water works]
  // [Leisure] the playground stays free; the posts of the swings are in the way of animals
  if (map.play) {
    for (let y = map.play.y - 1; y <= map.play.y + 1; y++) for (let x = map.play.x - 3; x <= map.play.x + 3; x++) if (x >= 0 && y >= 0 && x < W && y < Hh && !occ[y * W + x]) occ[y * W + x] = 3;
    for (const [px, pz] of SWING_POSTS) nav.addCircle(map.play.x + 0.5 + px, map.play.y + 0.5 + pz, 0.05);
  }
  for (const k of map.trodden ?? []) if ((k & 3) >= 2 && !occ[k >> 2]) occ[k >> 2] = 3; // [Paths] no fence across a clear path
  /** flower beds and pots: no tall grass in front of them, as long as somebody lives there */
  const beds: { x: number; z: number; w: number; d: number; rot: number }[] = [];
  const nat = natureExtras(map, buildings);
  for (const i of nat.blocked) if (!occ[i]) occ[i] = 2; // [Nature] fruit trees / willows from props.ts
  // solid nature props/trees are circles too: land animals walk around trunks/bushes/boulders
  for (const p of map.props) {
    let pr = 0;
    if (p.kind === "tree_oak") pr = 0.18; else if (p.kind === "tree_pine") pr = 0.16; else if (p.kind === "bush") pr = 0.2;
    else if (p.kind === "stone") pr = 0.18; else if (p.kind === "stump") pr = 0.13;
    if (pr > 0) nav.addCircle(p.x, p.y, pr * (p.g !== undefined ? 0.4 + 0.6 * p.g : 1));
  }
  for (const it of nat.items) {
    let pr = 0;
    switch (it.k) {
      case "oak": case "beech": case "birch": pr = 0.18; break;
      case "willow": case "fruit": pr = 0.16; break;
      case "pine": case "spruce": pr = 0.15; break;
      case "bush": pr = 0.2; break;
      case "boulder": pr = 0.24; break;
      case "stone": pr = 0.12; break;
      case "stump": case "log": pr = 0.14; break;
      default: pr = 0;
    }
    if (pr > 0) nav.addCircle(it.x, it.y, pr);
  }
  const isGreen = (x: number, y: number) => { const t = ter(x, y); return t === "grass" || t === "meadow"; };
  const free = (x: number, y: number) => isGreen(x, y) && !occ[y * W + x] && known(x, y);
  const use = (x: number, y: number) => { if (x >= 0 && y >= 0 && x < W && y < Hh) occ[y * W + x] = 3; };
  const plaza = terrain.plaza;
  // village extent (buildings bbox)
  let bx0 = W, by0 = Hh, bx1 = 0, by1 = 0;
  for (const b of buildings) { bx0 = Math.min(bx0, b.x); by0 = Math.min(by0, b.y); bx1 = Math.max(bx1, b.x + b.w); by1 = Math.max(by1, b.y + b.h); }
  if (!buildings.length) { bx0 = plaza.x - 10; by0 = plaza.z - 10; bx1 = plaza.x + 10; by1 = plaza.z + 10; }
  const inVillage = (x: number, y: number, m = 4) => x >= bx0 - m && x <= bx1 + m && y >= by0 - m && y <= by1 + m;
  const dPlaza = (x: number, z: number) => Math.hypot(x - plaza.x, z - plaza.z);

  // ---- baking
  const bufs = new Map<string, Buf>();
  let triCount = 0;
  const tmp = new THREE.Matrix4();
  // ---- static obstacle recording: fences become segments, solid furniture/props become rectangles
  const KNOWN_TPL = new Set<Tpl>(Object.values(tp));
  const FENCE_LIKE = new Set<Tpl>([tp.fence!, tp.stoneWall!, tp.picket!, tp.wattle!]);
  const NON_SOLID = new Set<Tpl>([
    tp.stems!, tp.blooms!, tp.cloth!, tp.shirt!, tp.reed!, tp.lanternGlass!, tp.apples!, tp.cabbages!,
    tp.crops!, tp.bed!, tp.flowerBed!, tp.crossFlowers!, tp.woodSnow!, tp.cartHay!, tp.cartSacks!, tp.cartLogs!,
    tp.signBoard!,
  ]);
  const tplBoxes = new Map<Tpl, { cx: number; cz: number; hx: number; hz: number }>();
  const tplBox = (t: Tpl) => {
    let b = tplBoxes.get(t);
    if (b) return b;
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let i = 0; i < t.pos.length; i += 3) {
      const px = t.pos[i]!, pz = t.pos[i + 2]!;
      if (px < x0) x0 = px; if (px > x1) x1 = px;
      if (pz < z0) z0 = pz; if (pz > z1) z1 = pz;
    }
    b = { cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, hx: (x1 - x0) / 2, hz: (z1 - z0) / 2 };
    tplBoxes.set(t, b);
    return b;
  };
  function add(layer: Layer, t: Tpl, x: number, z: number, rotY = 0, s = 1, tint?: number | THREE.Color, y?: number, extra?: THREE.Matrix4) {
    const key = layer === "static" ? `${layer}|${Math.floor(x / CH)},${Math.floor(z / CH)}` : `${layer}|all`; // big static layer chunked for culling
    let b = bufs.get(key);
    if (!b) bufs.set(key, (b = new Buf()));
    const gy = y ?? hAt(x, z);
    if (LOOSE.has(t)) rotY += (fract(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) - 0.5) * 0.9; // [Free orientation] loose items stand at natural angles (±26°)
    // obstacle geometry (same final placement transform as the mesh)
    if (KNOWN_TPL.has(t)) {
      if (FENCE_LIKE.has(t)) {
        const sx = extra ? Math.hypot(extra.elements[0]!, extra.elements[1]!, extra.elements[2]!) : 1;
        const len = s * sx;
        nav.addSegment(x, z, x + Math.cos(rotY) * len, z - Math.sin(rotY) * len, 0.04);
      } else if (!NON_SOLID.has(t)) {
        const bb = tplBox(t);
        if (Math.max(bb.hx, bb.hz) * s >= 0.05) {
          const c = Math.cos(rotY), sn = Math.sin(rotY);
          let wx0 = Infinity, wx1 = -Infinity, wz0 = Infinity, wz1 = -Infinity;
          for (let k = 0; k < 4; k++) {
            const lx = (k & 1 ? bb.hx : -bb.hx) * s, lz = (k & 2 ? bb.hz : -bb.hz) * s;
            // local (lx, 0, lz) → rotate around Y by rotY → translate
            const px = x + bb.cx * s * c + bb.cz * s * sn + c * lx + sn * lz;
            const pz = z - bb.cx * s * sn + bb.cz * s * c - sn * lx + c * lz;
            if (px < wx0) wx0 = px; if (px > wx1) wx1 = px;
            if (pz < wz0) wz0 = pz; if (pz > wz1) wz1 = pz;
          }
          nav.addRect(wx0, wz0, wx1, wz1);
        }
      }
    }
    tmp.compose(v3.set(x, gy, z), new THREE.Quaternion().setFromAxisAngle(n3.set(0, 1, 0), rotY), new THREE.Vector3(s, s, s));
    if (extra) tmp.multiply(extra);
    nm.getNormalMatrix(tmp);
    if (tint !== undefined) tcol.set(tint); else tcol.setRGB(1, 1, 1);
    const sw = SWAY[layer] ?? 0;
    const n = t.pos.length / 3;
    for (let i = 0; i < n; i++) {
      v3.set(t.pos[i * 3]!, t.pos[i * 3 + 1]!, t.pos[i * 3 + 2]!);
      const ly = v3.y;
      v3.applyMatrix4(tmp);
      n3.set(t.nrm[i * 3]!, t.nrm[i * 3 + 1]!, t.nrm[i * 3 + 2]!).applyMatrix3(nm).normalize();
      b.pos.push(v3.x, v3.y, v3.z); b.nrm.push(n3.x, n3.y, n3.z);
      b.col.push(t.col[i * 3]! * tcol.r, t.col[i * 3 + 1]! * tcol.g, t.col[i * 3 + 2]! * tcol.b);
      if (sw) b.sway.push(layer === "laundry" ? Math.max(0, -ly) * 8 * sw : Math.max(0, ly) / Math.max(0.05, t.h) * sw);
    }
    triCount += t.tris;
  }

  // ================================================================ placements
  const chains = terrain.roadChains;
  const onBridge = (x: number, z: number) => terrain.bridges.some((b) => x >= b.x0 - 0.3 && x <= b.x1 + 0.3 && z >= b.z0 - 0.3 && z <= b.z1 + 0.3);
  const lanterns: [number, number, number][] = []; // x, z, y of the glass
  const roadSide = (x: number, z: number) => { const t = ter(Math.floor(x), Math.floor(z)); return t !== "water" && !bldg[Math.floor(z) * W + Math.floor(x)] && !onBridge(x, z); };

  // ---- kerb stones near the centre + wheel ruts along the roads in the village
  const rutQuads: number[] = [];
  for (const c of chains) {
    if (c.length < 2) continue;
    let acc = 0, li = 0;
    for (let i = 0; i < c.length - 1; i++) {
      const [x0, z0] = c[i]!, [x1, z1] = c[i + 1]!;
      const L = Math.hypot(x1 - x0, z1 - z0);
      if (L < 1e-4) continue;
      const dx = (x1 - x0) / L, dz = (z1 - z0) / L, nx = -dz, nz = dx;
      const steps = Math.max(1, Math.ceil(L / 0.3));
      for (let k = 0; k < steps; k++) {
        const t0 = k / steps, t1 = (k + 1) / steps;
        const ax = x0 + (x1 - x0) * t0, az = z0 + (z1 - z0) * t0, bx = x0 + (x1 - x0) * t1, bz = z0 + (z1 - z0) * t1;
        const tx = Math.floor(ax), tz = Math.floor(az);
        if (!inVillage(ax, az, 6) || ter(tx, tz) === "plaza" || ter(tx, tz) === "water" || onBridge(ax, az) || !known(ax, az)) { acc += L / steps; continue; }
        // ruts: two thin dark strips
        for (const off of [-0.15, 0.15]) {
          for (const [px, pz] of [[ax, az], [bx, bz]]) {
            for (const w of [-0.035, 0.035]) {
              const qx = px + nx * (off + w), qz = pz + nz * (off + w);
              rutQuads.push(qx, hAt(qx, qz) + 0.018, qz, w < 0 ? 0 : 1);
            }
          }
        }
        // kerb stones within ~15 tiles of the plaza
        acc += L / steps;
        if (dPlaza(ax, az) < 9 && acc > 0.19) {
          acc = 0;
          for (const s of [-1, 1]) {
            const qx = ax + nx * s * (0.42 + R() * 0.03), qz = az + nz * s * (0.42 + R() * 0.03);
            if (!roadSide(qx, qz) || ter(Math.floor(qx), Math.floor(qz)) === "plaza") continue;
            const g = 0.4 + R() * 0.16;
            add("static", tp.stone!, qx, qz, Math.atan2(dx, dz) + (R() - 0.5) * 0.5, 0.8 + R() * 0.35, new THREE.Color().setRGB(g, g * 0.96, g * 0.9, THREE.SRGBColorSpace));
          }
        }
        // street lanterns along the inner roads
        li += L / steps;
        if (dPlaza(ax, az) < 16 && li > 4.2) {
          const s = lanterns.length % 2 ? 1 : -1;
          const qx = ax + nx * s * 0.6, qz = az + nz * s * 0.6;
          if (roadSide(qx, qz) && ter(Math.floor(qx), Math.floor(qz)) !== "road" && lanterns.every(([lx, lz]) => Math.hypot(lx - qx, lz - qz) > 3)) {
            li = 0;
            const rot = Math.atan2(-nx * s, -nz * s) - Math.PI / 2; // arm reaches over the road
            add("static", tp.lanternPost!, qx, qz, rot);
            add("glass", tp.lanternGlass!, qx, qz, rot);
            const gy = hAt(qx, qz);
            const ax2 = qx + Math.cos(rot) * 0.14, az2 = qz - Math.sin(rot) * 0.14;
            lanterns.push([ax2, az2, gy + 0.735]);
          }
        }
      }
    }
  }
  // ---- signposts at road junctions (chain endpoints shared by ≥ 3 chains), outside the plaza
  {
    const ends = new Map<string, { x: number; z: number; dirs: number[] }>();
    for (const c of chains) {
      if (c.length < 3) continue;
      for (const [a, b] of [[0, Math.min(3, c.length - 1)], [c.length - 1, Math.max(0, c.length - 4)]] as const) {
        const p = c[a]!, q = c[b]!;
        const k = `${p[0].toFixed(1)},${p[1].toFixed(1)}`;
        let e = ends.get(k);
        if (!e) ends.set(k, (e = { x: p[0], z: p[1], dirs: [] }));
        e.dirs.push(Math.atan2(q[1] - p[1], q[0] - p[0]));
      }
    }
    let n = 0;
    for (const e of ends.values()) {
      if (e.dirs.length < 3 || !inVillage(e.x, e.z, 8) || !known(e.x, e.z)) continue;
      if (ter(Math.floor(e.x), Math.floor(e.z)) === "plaza" || dPlaza(e.x, e.z) < 4) continue;
      // free corner around the junction
      let best: [number, number] | null = null;
      for (const [ox, oz] of [[0.62, 0.62], [-0.62, 0.62], [0.62, -0.62], [-0.62, -0.62]]) {
        const qx = e.x + ox, qz = e.z + oz;
        const t = ter(Math.floor(qx), Math.floor(qz));
        if (t !== "road" && t !== "plaza" && t !== "water" && !bldg[Math.floor(qz) * W + Math.floor(qx)]) { best = [qx, qz]; break; }
      }
      if (!best) continue;
      add("static", tp.signPost!, best[0], best[1], R() * 6);
      e.dirs.slice(0, 3).forEach((d, i) => add("static", tp.signBoard!, best![0], best![1], -d, 1, undefined, hAt(best![0], best![1]) + 0.62 - i * 0.09));
      use(Math.floor(best[0]), Math.floor(best[1]));
      if (++n > 8) break;
    }
  }

  // ---- rail fences around fields
  for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) {
    if (ter(x, y) !== "field" || !known(x, y)) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const t = ter(x + dx, y + dy);
      if (t === "field" || t === "road" || t === "plaza" || t === "water" || t === null) continue;
      if (bldg[(y + dy) * W + x + dx]) continue;
      if (R() < 0.22) continue; // gaps / gates
      // the edge between the tiles, fence slightly outside the field
      const fen = strSeed(`sw${Math.floor(x / 7)},${Math.floor(y / 7)}`) % 3 === 0 ? tp.stoneWall! : tp.fence!; // [Nature] dry stone walls on some field edges
      if (dx) { const fx = dx > 0 ? x + 1.04 : x - 0.04; add("static", fen, fx, y, -Math.PI / 2, 1, undefined, (hAt(fx, y) + hAt(fx, y + 1)) / 2); }
      else { const fz = dy > 0 ? y + 1.04 : y - 0.04; add("static", fen, x, fz, 0, 1, undefined, (hAt(x, fz) + hAt(x + 1, fz)) / 2); }
    }
  }

  // ---- farms: pasture with animals, haystacks, vegetable patch, barrels, chickens
  const farms = buildings.filter((b) => b.kind === "farm");
  const pastures: { x0: number; z0: number; x1: number; z1: number; kind: "sheep" | "cow"; n?: number }[] = [];
  const chickenSpots: [number, number][] = [];
  const findRect = (cx: number, cz: number, w: number, h: number, dmin: number, dmax: number): [number, number] | null => {
    let best: [number, number] | null = null, bd = 1e9;
    for (let y = Math.floor(cz - dmax); y <= cz + dmax; y++) for (let x = Math.floor(cx - dmax); x <= cx + dmax; x++) {
      const d = Math.hypot(x + w / 2 - cx, y + h / 2 - cz);
      if (d < dmin || d > dmax || d >= bd) continue;
      let ok = true;
      for (let yy = y; yy < y + h && ok; yy++) for (let xx = x; xx < x + w && ok; xx++) if (!free(xx, yy)) ok = false;
      if (ok) { best = [x, y]; bd = d; }
    }
    return best;
  };
  const fenceRect = (x0: number, z0: number, w: number, h: number, gate: number) => {
    let i = 0;
    for (let k = 0; k < w; k++) { if (i++ !== gate) add("static", tp.fence!, x0 + k, z0, 0); if (i++ !== gate) add("static", tp.fence!, x0 + k, z0 + h, 0); }
    for (let k = 0; k < h; k++) { if (i++ !== gate) add("static", tp.fence!, x0, z0 + k, -Math.PI / 2); if (i++ !== gate) add("static", tp.fence!, x0 + w, z0 + k, -Math.PI / 2); }
  };
  farms.forEach((f, fi) => {
    const cx = f.x + f.w / 2, cz = f.y + f.h / 2;
    const fr = rng(strSeed(f.id + ":farm"));
    // pasture
    const pw = 5, ph = 4;
    const pr = findRect(cx, cz, pw, ph, 3, 11);
    if (pr) {
      const [x0, z0] = pr;
      for (let y = z0; y < z0 + ph; y++) for (let x = x0; x < x0 + pw; x++) use(x, y);
      fenceRect(x0, z0, pw, ph, Math.floor(fr() * 18));
      pastures.push({ x0: x0 + 0.35, z0: z0 + 0.35, x1: x0 + pw - 0.35, z1: z0 + ph - 0.35, kind: fi % 2 ? "cow" : "sheep", n: f.herd && (fi % 2 ? f.herd.cows : f.herd.sheep) }); // [Herds] as many as the farm has
      add("static", tp.trough!, x0 + 0.5, z0 + 0.3, 0); // [Nature] water trough
    }
    // vegetable patch
    const vr = findRect(cx, cz, 2, 2, 2, 7);
    if (vr) {
      const [x0, z0] = vr;
      for (let y = z0; y < z0 + 2; y++) for (let x = x0; x < x0 + 2; x++) use(x, y);
      const rot = fr() < 0.5 ? 0 : Math.PI / 2;
      add("crops", tp.bed!, x0 + 1, z0 + 1, rot);
      add("crops", tp.crops!, x0 + 1, z0 + 1, rot);
      // [Nature] wattle fence around the patch (gap on one side)
      const hw = rot ? 0.6 : 0.82, hd = rot ? 0.82 : 0.6;
      add("static", tp.wattle!, x0 + 1 - hw, z0 + 1 - hd, 0, 1, undefined, undefined, new THREE.Matrix4().makeScale(hw * 2, 1, 1));
      add("static", tp.wattle!, x0 + 1 - hw, z0 + 1 + hd, 0, 1, undefined, undefined, new THREE.Matrix4().makeScale(hw * 0.8, 1, 1));
      add("static", tp.wattle!, x0 + 1 - hw, z0 + 1 - hd, -Math.PI / 2, 1, undefined, undefined, new THREE.Matrix4().makeScale(hd * 2, 1, 1));
      add("static", tp.wattle!, x0 + 1 + hw, z0 + 1 - hd, -Math.PI / 2, 1, undefined, undefined, new THREE.Matrix4().makeScale(hd * 2, 1, 1));
    }
    // haystacks on free tiles next to fields
    let hay = 0;
    for (let tries = 0; tries < 80 && hay < 4; tries++) {
      const x = Math.floor(cx + (fr() - 0.5) * 16), y = Math.floor(cz + (fr() - 0.5) * 16);
      if (!free(x, y)) continue;
      const nearField = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => ter(x + dx!, y + dy!) === "field");
      if (!nearField) continue;
      use(x, y);
      add("hay", tp.hay!, x + 0.5 + (fr() - 0.5) * 0.3, y + 0.5 + (fr() - 0.5) * 0.3, fr() * 6, 0.9 + fr() * 0.25);
      hay++;
    }
    // barrels + sacks by the farm door, chickens in front
    const d = f.door;
    for (let k = 0; k < 2; k++) add("static", tp.barrel!, d.x + 0.15 + k * 0.17, d.y + 0.2, fr() * 6);
    add("static", tp.sack!, d.x + 0.85, d.y + 0.25, fr() * 6);
    chickenSpots.push([d.x + 0.5, d.y + 0.9]);
    // [Nature] parked hay cart, bee skeps, a chopping block
    const cr = findRect(cx, cz, 1, 1, 2, 5);
    if (cr) { use(cr[0], cr[1]); const rr = fr() * 6; add("static", tp.cart!, cr[0] + 0.5, cr[1] + 0.5, rr); add("hay", tp.cartHay!, cr[0] + 0.5, cr[1] + 0.5, rr); }
    const br = findRect(cx, cz, 1, 1, 3, 7);
    if (br) { use(br[0], br[1]); add("static", tp.skeps!, br[0] + 0.5, br[1] + 0.5, fr() * 6); }
    add("static", tp.chopBlock!, d.x + 0.5 + (fr() < 0.5 ? -0.75 : 0.75), d.y + 0.55, fr() * 6);
  });

  // ---- workshops & market: crates, barrels, sacks, wood piles
  const near = (b: Building, cb: (x: number, z: number, rot: number) => void, n: number, salt: string) => {
    const r = rng(strSeed(b.id + salt));
    let placed = 0;
    for (let tries = 0; tries < 40 && placed < n; tries++) {
      const side = Math.floor(r() * 4);
      const along = r();
      let x: number, z: number, rot: number;
      if (side === 0) { x = b.x + along * b.w; z = b.y - 0.28; rot = 0; }
      else if (side === 1) { x = b.x + along * b.w; z = b.y + b.h + 0.28; rot = Math.PI; }
      else if (side === 2) { x = b.x - 0.28; z = b.y + along * b.h; rot = Math.PI / 2; }
      else { x = b.x + b.w + 0.28; z = b.y + along * b.h; rot = -Math.PI / 2; }
      const tx = Math.floor(x), tz = Math.floor(z);
      if (Math.abs(tx - b.door.x) + Math.abs(tz - b.door.y) < 1) continue;
      const t = ter(tx, tz);
      if (t === "water" || t === "road" || bldg[tz * W + tx]) continue;
      cb(x, z, rot); placed++;
    }
  };
  for (const b of buildings) {
    const r = rng(strSeed(b.id + ":props"));
    if (b.kind === "woodcutter") near(b, (x, z, rot) => { add("static", tp.woodpile!, x, z, rot, 1); add("snow", tp.woodSnow!, x, z, rot, 1); }, 3, "wp");
    if (b.kind === "bakery") { near(b, (x, z, rot) => { add("static", tp.woodpile!, x, z, rot, 0.8); add("snow", tp.woodSnow!, x, z, rot, 0.8); }, 1, "wp"); near(b, (x, z) => add("static", tp.sack!, x, z, r() * 6, 1), 3, "sk"); }
    if (b.kind === "mill" || b.kind === "woodcutter") { // [Nature] parked cart with sacks / logs
      const c = findRect(b.x + b.w / 2, b.y + b.h / 2, 1, 1, 2, 4);
      if (c) { use(c[0], c[1]); const rr = r() * 6; add("static", tp.cart!, c[0] + 0.5, c[1] + 0.5, rr); add("static", b.kind === "mill" ? tp.cartSacks! : tp.cartLogs!, c[0] + 0.5, c[1] + 0.5, rr); }
    }
    if (b.kind === "woodcutter") add("static", tp.chopBlock!, b.door.x + 0.2, b.door.y + 0.6, r() * 6);
    if (b.kind === "mill") near(b, (x, z) => { add("static", tp.sack!, x, z, r() * 6, 1); add("static", tp.sack!, x + 0.13, z + 0.05, r() * 6, 0.9); }, 3, "sk");
    if (b.kind === "tavern") near(b, (x, z) => { add("static", tp.barrel!, x, z, r() * 6); if (r() < 0.6) add("static", tp.crate!, x + 0.2, z, r()); }, 2, "br");
    if (b.kind === "church") near(b, (x, z, rot) => add("static", tp.bench!, x, z, rot), 2, "bn");
    if (b.kind === "school") near(b, (x, z, rot) => add("static", tp.bench!, x, z, rot), 1, "bn");
    if (b.kind === "market") {
      // produce crates and baskets in front of the stalls (front = door side)
      for (let i = 0; i < b.w * 2; i++) {
        const x = b.x + 0.25 + i * 0.5 + (r() - 0.5) * 0.08, z = b.y + b.h + 0.18 + (r() - 0.5) * 0.06;
        const k = r();
        if (k < 0.35) { add("static", tp.crate!, x, z, (r() - 0.5) * 0.4); add("static", r() < 0.5 ? tp.apples! : tp.cabbages!, x, z, (r() - 0.5) * 0.4); }
        else if (k < 0.6) add("static", tp.basket!, x, z, r() * 6);
        else if (k < 0.75) add("static", tp.sack!, x, z, r() * 6);
        else add("hay", tp.pumpkin!, x, z, r() * 6, 0.8 + r() * 0.3); // autumn/summer produce
      }
    }
  }

  // ---- [Nature] around the houses: flower beds and pots at the front, firewood at a side wall, a bench by the door,
  //      fenced back gardens (picket or wattle) with bee skeps; scarecrows on the fields; lanterns at public doors
  const houses = buildings.filter((b) => b.kind === "house");
  const front = (b: Building): [number, number] => b.door.y >= b.y + b.h ? [0, 1] : b.door.y < b.y ? [0, -1] : b.door.x >= b.x + b.w ? [1, 0] : [-1, 0];
  const okTile = (x: number, z: number) => { const tx = Math.floor(x), tz = Math.floor(z); const t = ter(tx, tz); return t !== null && t !== "road" && t !== "water" && t !== "plaza" && t !== "field" && !bldg[tz * W + tx] && occ[tz * W + tx] !== 3 && known(tx, tz); };
  /** wall frame: centre of the wall on side (sx,sz), its direction along, and length */
  const wall = (b: Building, sx: number, sz: number) => {
    const cx = b.x + b.w / 2 + sx * b.w / 2, cz = b.y + b.h / 2 + sz * b.h / 2;
    return { cx, cz, ax: sz ? 1 : 0, az: sx ? 1 : 0, len: sz ? b.w : b.h, rot: sz ? 0 : -Math.PI / 2 };
  };
  for (const h of houses) {
    const r = rng(strSeed(h.id + ":garden"));
    const [fx, fz] = front(h);
    const dcx = h.door.x + 0.5, dcz = h.door.y + 0.5;
    // flower beds along the front wall, left and right of the door
    const fw = wall(h, fx, fz);
    for (const s of [-1, 1]) {
      const along = s * (fw.len / 2 - 0.5);
      const x = fw.cx + fw.ax * along + fx * 0.16, z = fw.cz + fw.az * along + fz * 0.16;
      if (Math.hypot(x - dcx + fx * 0.5, z - dcz + fz * 0.5) < 0.45 || !okTile(x, z)) continue;
      if (r() < 0.75) { add("crops", tp.flowerBed!, x, z, fw.rot + (fz < 0 || fx > 0 ? Math.PI : 0), 1); if (h.abandoned === undefined) beds.push({ x: x + fx * 0.14, z: z + fz * 0.14, w: 1.1, d: 0.62, rot: fw.rot }); }
    }
    if (r() < 0.6) { const s = r() < 0.5 ? -0.5 : 0.5; const x = dcx - fx * 0.3 + (fz ? s : 0), z = dcz - fz * 0.3 + (fx ? s : 0); if (okTile(x, z)) { add("crops", tp.pots!, x, z, r() * 6, 0.9); if (h.abandoned === undefined) beds.push({ x, z, w: 0.6, d: 0.6, rot: 0 }); } }
    if (r() < 0.3) { const s = r() < 0.5 ? -0.85 : 0.85; const x = dcx - fx * 0.28 + (fz ? s : 0), z = dcz - fz * 0.28 + (fx ? s : 0); if (okTile(x, z)) add("static", tp.bench!, x, z, Math.atan2(fx, fz)); }
    // firewood against a side wall
    if (r() < 0.55) {
      const sides: [number, number][] = fx ? [[0, 1], [0, -1]] : [[1, 0], [-1, 0]];
      const [sx, sz] = sides[Math.floor(r() * 2)]!;
      const sw = wall(h, sx, sz);
      const x = sw.cx + sx * 0.2, z = sw.cz + sz * 0.2;
      if (okTile(x, z)) { add("static", tp.woodpile!, x, z, sw.rot, 0.85); add("snow", tp.woodSnow!, x, z, sw.rot, 0.85); }
    }
    // fenced back garden (behind the house, 2 tiles deep, house width + 2)
    if (r() < 0.65) {
      const bx = -fx, bz = -fz; // back direction
      const wide = (bz ? h.w : h.h) + 2, deep = 2;
      // garden rectangle in tile coords
      let gx0: number, gz0: number, gw: number, gd: number;
      if (bz) { gx0 = h.x - 1; gw = wide; gd = deep; gz0 = bz < 0 ? h.y - deep : h.y + h.h; }
      else { gz0 = h.y - 1; gw = deep; gd = wide; gx0 = bx < 0 ? h.x - deep : h.x + h.w; }
      let ok = true;
      for (let z = gz0; z < gz0 + gd && ok; z++) for (let x = gx0; x < gx0 + gw && ok; x++) if (!okTile(x + 0.5, z + 0.5)) ok = false;
      if (ok) {
        const fen = r() < 0.6 ? tp.picket! : tp.wattle!;
        const gate = Math.floor(r() * 3);
        // outer edge parallel to the house + the two sides (the house wall closes the fourth side)
        if (bz) {
          const ze = bz < 0 ? gz0 : gz0 + gd;
          for (let k = 0; k < gw; k++) if (k !== gate + 1) add("static", fen, gx0 + k, ze, 0, 1, undefined, (hAt(gx0 + k, ze) + hAt(gx0 + k + 1, ze)) / 2);
          for (let k = 0; k < gd; k++) for (const xe of [gx0, gx0 + gw]) add("static", fen, xe, gz0 + k, -Math.PI / 2, 1, undefined, (hAt(xe, gz0 + k) + hAt(xe, gz0 + k + 1)) / 2);
        } else {
          const xe = bx < 0 ? gx0 : gx0 + gw;
          for (let k = 0; k < gd; k++) if (k !== gate + 1) add("static", fen, xe, gz0 + k, -Math.PI / 2, 1, undefined, (hAt(xe, gz0 + k) + hAt(xe, gz0 + k + 1)) / 2);
          for (let k = 0; k < gw; k++) for (const ze of [gz0, gz0 + gd]) add("static", fen, gx0 + k, ze, 0, 1, undefined, (hAt(gx0 + k, ze) + hAt(gx0 + k + 1, ze)) / 2);
        }
        // inside: herb/veg rows or bee skeps; mark used so laundry etc. stays out
        const ix = gx0 + gw / 2 + (bz ? (r() - 0.5) * (gw - 1.5) : 0), iz = gz0 + gd / 2 + (bx ? (r() - 0.5) * (gd - 1.5) : 0);
        const fi = Math.floor(iz) * W + Math.floor(ix);
        if (occ[fi] !== 2) {
          if (r() < 0.3) add("static", tp.skeps!, ix, iz, Math.atan2(bx, bz));
          else { add("crops", tp.bed!, ix, iz, bz ? 0 : Math.PI / 2, 0.55); add("crops", tp.crops!, ix, iz, bz ? 0 : Math.PI / 2, 0.55); }
        }
        for (let z = gz0; z < gz0 + gd; z++) for (let x = gx0; x < gx0 + gw; x++) if (occ[z * W + x] !== 2) use(x, z);
      }
    }
  }
  // scarecrows: one per field area (no other within 7 tiles), in the field's interior
  {
    const crows: [number, number][] = [];
    for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) {
      if (ter(x, y) !== "field" || !known(x, y)) continue;
      if (![[1, 0], [-1, 0], [0, 1], [0, -1]].every(([dx, dy]) => ter(x + dx!, y + dy!) === "field")) continue;
      if (crows.some(([cx, cz]) => Math.hypot(cx - x, cz - y) < 7)) continue;
      if (strSeed(`crow${x},${y}`) % 5 !== 0) continue;
      crows.push([x, y]);
      add("static", tp.scarecrow!, x + 0.5, y + 0.5, (strSeed(`cr${x}`) % 628) / 100);
    }
  }
  // lanterns by the doors of tavern, church, school and mill (glow at night)
  for (const b of buildings) {
    if (!["tavern", "church", "school", "mill", "bakery", "smithy"].includes(b.kind)) continue;
    const [fx, fz] = front(b);
    const x = b.door.x + 0.5 + (fz ? 0.62 : 0) - fx * 0.15, z = b.door.y + 0.5 + (fx ? 0.62 : 0) - fz * 0.15;
    if (!okTile(x, z) || lanterns.some(([lx, lz]) => Math.hypot(lx - x, lz - z) < 1.5)) continue;
    const rot = Math.atan2(fx, fz) - Math.PI / 2;
    add("static", tp.lanternPost!, x, z, rot);
    add("glass", tp.lanternGlass!, x, z, rot);
    lanterns.push([x + Math.cos(rot) * 0.14, z - Math.sin(rot) * 0.14, hAt(x, z) + 0.735]);
  }

  // ---- washing lines behind a few houses
  const lines: { x: number; z: number; rot: number }[] = [];
  for (const h of houses) {
    const r = rng(strSeed(h.id + ":wash"));
    if (r() > 0.42 || lines.length >= 9 || h.abandoned !== undefined) continue;
    const d = h.door;
    const cands: [number, number, number][] = [];
    const back: [number, number, number] = d.y >= h.y + h.h ? [h.x + h.w / 2, h.y - 1.5, 0] : d.y < h.y ? [h.x + h.w / 2, h.y + h.h + 1.5, 0] : d.x >= h.x + h.w ? [h.x - 1.5, h.y + h.h / 2, Math.PI / 2] : [h.x + h.w + 1.5, h.y + h.h / 2, Math.PI / 2];
    cands.push(back);
    if (back[2] === 0) cands.push([h.x - 1.5, h.y + h.h / 2, Math.PI / 2], [h.x + h.w + 1.5, h.y + h.h / 2, Math.PI / 2]);
    else cands.push([h.x + h.w / 2, h.y - 1.5, 0], [h.x + h.w / 2, h.y + h.h + 1.5, 0]);
    const okAt = ([x, z, rot]: [number, number, number]) => [-0.6, 0, 0.6].every((o) => { const qx = x + (rot ? 0 : o), qz = z + (rot ? o : 0); const tx = Math.floor(qx), tz = Math.floor(qz); return isGreen(tx, tz) && occ[tz * W + tx] !== 2 && occ[tz * W + tx] !== 3 && !bldg[tz * W + tx] && known(tx, tz); });
    const spot = cands.find(okAt);
    if (!spot) continue;
    const [x, z, rot] = spot;
    lines.push({ x, z, rot });
    add("static", tp.linePosts!, x, z, rot);
    const y0 = (hAt(x - (rot ? 0 : 0.6), z - (rot ? 0.6 : 0)) + hAt(x + (rot ? 0 : 0.6), z + (rot ? 0.6 : 0))) / 2;
    const cols = [0xf4f0e6, 0xf4f0e6, 0x9ab8d8, 0xd8a0a0, 0xe8d8a0, 0xb8c8a8, 0xf4f0e6];
    for (let i = 0; i < 4 + Math.floor(r() * 3); i++) {
      const o = -0.45 + i * 0.18 + (r() - 0.5) * 0.04;
      const cx = x + (rot ? 0 : o), cz = z + (rot ? o : 0);
      add("laundry", r() < 0.35 ? tp.shirt! : tp.cloth!, cx, cz, rot, 0.9 + r() * 0.3, cols[Math.floor(r() * cols.length)], y0 + 0.455);
    }
    use(Math.floor(x), Math.floor(z));
  }

  // ---- benches at the plaza edge, facing the centre; the maypole on the plaza
  {
    const cand: [number, number][] = [];
    for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) {
      if (!free(x, y)) continue;
      if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => ter(x + dx!, y + dy!) === "plaza")) cand.push([x + 0.5, y + 0.5]);
    }
    const chosen: [number, number][] = [];
    for (const c of cand.sort((a, b) => strSeed(a.join()) - strSeed(b.join()))) {
      if (chosen.length >= 3) break;
      if (chosen.some((o) => Math.hypot(o[0] - c[0], o[1] - c[1]) < 4)) continue;
      chosen.push(c);
      const rot = Math.atan2(plaza.x - c[0], plaza.z - c[1]);
      add("static", tp.bench!, c[0], c[1], rot);
      use(Math.floor(c[0]), Math.floor(c[1]));
    }
    // maypole: plaza tile farthest from any building
    let best: [number, number] | null = null, bd = 0;
    for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) {
      if (ter(x, y) !== "plaza") continue;
      if (![[1, 0], [-1, 0], [0, 1], [0, -1]].every(([dx, dy]) => ter(x + dx!, y + dy!) === "plaza" || ter(x + dx!, y + dy!) === "road")) continue;
      let d = 1e9;
      for (const b of buildings) d = Math.min(d, Math.max(0, Math.abs(x + 0.5 - (b.x + b.w / 2)) - b.w / 2) + Math.max(0, Math.abs(y + 0.5 - (b.y + b.h / 2)) - b.h / 2));
      if (d > bd) { bd = d; best = [x + 0.5, y + 0.5]; }
    }
    if (best && bd >= 1.5) add("static", tp.maypole!, best[0], best[1], 0.3);
  }

  // ---- wayside crosses at the village edge (by a road, 10–22 tiles from the plaza)
  {
    let n = 0;
    const order = chains.map((c, i) => [c, strSeed(`cross${i}`)] as const).sort((a, b) => a[1] - b[1]);
    for (const [c] of order) {
      if (n >= 2) break;
      for (let i = 1; i < c.length - 1; i++) {
        const [x, z] = c[i]!, [x1, z1] = c[i + 1]!;
        const d = dPlaza(x, z);
        if (d < 11 || d > 22 || !known(x, z)) continue;
        const L = Math.hypot(x1 - x, z1 - z) || 1, nx = -(z1 - z) / L, nz = (x1 - x) / L;
        const qx = x + nx * 0.8, qz = z + nz * 0.8;
        if (!free(Math.floor(qx), Math.floor(qz))) continue;
        add("static", tp.cross!, qx, qz, Math.atan2(-nx, -nz));
        add("crops", tp.crossFlowers!, qx, qz, Math.atan2(-nx, -nz));
        use(Math.floor(qx), Math.floor(qz)); n++;
        break;
      }
    }
  }

  // ---- pond: flattest 3×3 free spot 7–20 tiles from the plaza
  let pond: { x: number; z: number; y: number; r: number; lo: number } | null = null;
  {
    let bestV = 0.14;
    for (let y = Math.floor(plaza.z - 20); y < plaza.z + 20; y++) for (let x = Math.floor(plaza.x - 20); x < plaza.x + 20; x++) {
      const d = dPlaza(x + 1.5, y + 1.5);
      if (d < 7 || d > 20) continue;
      let ok = true, lo = 1e9, hi = -1e9;
      for (let yy = y; yy < y + 3 && ok; yy++) for (let xx = x; xx < x + 3 && ok; xx++) {
        if (!free(xx, yy)) { ok = false; break; }
        for (const [ox, oz] of [[0.1, 0.1], [0.9, 0.9], [0.5, 0.5]]) { const h = hAt(xx + ox!, yy + oz!); lo = Math.min(lo, h); hi = Math.max(hi, h); }
      }
      if (!ok || hi - lo >= bestV) continue;
      bestV = hi - lo;
      pond = { x: x + 1.5, z: y + 1.5, y: hi + 0.02, r: 1.15, lo };
    }
    if (pond) {
      const p = pond;
      for (let yy = Math.floor(p.z - 1.5); yy < p.z + 1.5; yy++) for (let xx = Math.floor(p.x - 1.5); xx < p.x + 1.5; xx++) use(xx, yy);
      for (let i = 0; i < 26; i++) {
        const a = (i / 26) * Math.PI * 2, rr = p.r * (1 + Math.sin(a * 3) * 0.08);
        const g = 0.42 + R() * 0.16;
        add("static", tp.stone!, p.x + Math.cos(a) * rr, p.z + Math.sin(a) * rr * 0.8, R() * 6, 1.3 + R() * 0.6, new THREE.Color().setRGB(g, g * 0.97, g * 0.9, THREE.SRGBColorSpace), p.y - 0.02);
        if (i % 3 === 0) add("reeds", tp.reed!, p.x + Math.cos(a) * (rr - 0.12), p.z + Math.sin(a) * (rr - 0.12) * 0.8, R() * 6, 0.8 + R() * 0.5, undefined, p.y - 0.03);
      }
      add("static", tp.bench!, p.x, p.z + p.r * 0.8 + 0.45, Math.PI);
      // earthen bank under the rim so a pond on slightly uneven ground never floats
      const bank = tpl([[new THREE.CylinderGeometry(p.r * 1.08, p.r * 1.22, p.y - p.lo + 0.08, 28, 1, true), 0x5a4a32, M(0, -(p.y - p.lo + 0.08) / 2 + 0.01, 0, 0, 0, 0, 1, 1, 1)]]);
      add("static", bank, p.x, p.z, 0, 1, undefined, p.y, new THREE.Matrix4().makeScale(1, 1, 0.8));
    }
  }

  // ---- flower meadows around the village (three seasonal palettes)
  const flowerSpots: [number, number][] = [];
  {
    const SP = [0xf5d040, 0xffffff, 0xf8e060, 0xc8a0e8, 0xffffff], SU = [0xd8343a, 0x5a7ae0, 0xffffff, 0xf0d040, 0xe070b0, 0xd8343a], AU = [0xa070d0, 0xe0a040, 0xc06080];
    for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) {
      if (!inVillage(x, y, 12) || !free(x, y)) continue;
      const mead = ter(x, y) === "meadow";
      const r = rng(strSeed(`fl${x},${y}`));
      if (r() > (mead ? 0.85 : 0.18) * (quality === "niedrig" ? 0.4 : quality === "mittel" ? 0.7 : 1)) continue; // [Nature] density by quality
      const n = mead ? 2 + Math.floor(r() * 3) : 1;
      for (let i = 0; i < n; i++) {
        const fx = x + 0.1 + r() * 0.8, fz = y + 0.1 + r() * 0.8, rot = r() * 6, s = 0.8 + r() * 0.5;
        const which = r();
        const layer: Layer = which < 0.42 ? "flSpring" : which < 0.88 ? "flSummer" : "flAutumn";
        const pal = layer === "flSpring" ? SP : layer === "flSummer" ? SU : AU;
        add(layer, tp.stems!, fx, fz, rot, s);
        add(layer, tp.blooms!, fx, fz, rot, s, pal[Math.floor(r() * pal.length)]);
      }
      if (mead && r() < 0.5) flowerSpots.push([x + 0.5, y + 0.5]);
    }
  }

  // ================================================================ build meshes
  const solidMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88 });
  const uTime = { value: 0 };
  const swayMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide });
  swayMat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = uTime;
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float uTime;\nattribute float aSway;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
  float ph = uTime * 2.1 + position.x * 1.7 + position.z * 1.3;
  transformed.x += (sin(ph) * 0.7 + sin(ph * 2.3) * 0.3) * aSway;
  transformed.z += cos(ph * 0.8) * aSway * 0.6;`);
  };
  swayMat.customProgramCacheKey = () => "village-sway";
  const glassMat = new THREE.MeshBasicMaterial({ color: 0x3a3a34 });
  const poolTex = (() => {
    const c = document.createElement("canvas"); c.width = c.height = 64;
    const g = c.getContext("2d")!; const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, "rgba(255,255,255,1)"); grd.addColorStop(0.5, "rgba(255,255,255,0.35)"); grd.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const meshes: { mesh: THREE.Mesh; layer: Layer }[] = [];
  for (const [key, b] of bufs) {
    const layer = key.split("|")[0] as Layer;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(b.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(b.nrm, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(b.col, 3));
    if (b.sway.length) g.setAttribute("aSway", new THREE.Float32BufferAttribute(b.sway, 1));
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, layer === "glass" ? glassMat : b.sway.length ? swayMat : solidMat);
    m.castShadow = !!SHADOW[layer]; m.receiveShadow = layer !== "glass";
    m.name = `detail-${key}`;
    root.add(m);
    meshes.push({ mesh: m, layer });
  }
  // wheel ruts (one transparent ribbon mesh)
  let rutMesh: THREE.Mesh | null = null;
  if (rutQuads.length) {
    const pos: number[] = [], uv: number[] = [];
    // rutQuads holds groups of 4 points: (a,w-) (a,w+) (b,w-) (b,w+) for each strip segment
    for (let i = 0; i + 15 < rutQuads.length; i += 16) {
      const P = (k: number) => [rutQuads[i + k * 4]!, rutQuads[i + k * 4 + 1]!, rutQuads[i + k * 4 + 2]!] as const;
      const a0 = P(0), a1 = P(1), b0 = P(2), b1 = P(3);
      pos.push(...a0, ...b0, ...a1, ...a1, ...b0, ...b1);
      uv.push(0, 0, 0, 1, 1, 0, 1, 0, 0, 1, 1, 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    const c = document.createElement("canvas"); c.width = 16; c.height = 1;
    const cg = c.getContext("2d")!; const grd = cg.createLinearGradient(0, 0, 16, 0);
    grd.addColorStop(0, "rgba(255,255,255,0)"); grd.addColorStop(0.5, "rgba(255,255,255,1)"); grd.addColorStop(1, "rgba(255,255,255,0)");
    cg.fillStyle = grd; cg.fillRect(0, 0, 16, 1);
    const at = new THREE.CanvasTexture(c);
    rutMesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x3a2a1a, alphaMap: at, transparent: true, opacity: 0.42, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    rutMesh.renderOrder = 1; rutMesh.name = "detail-ruts";
    root.add(rutMesh);
    triCount += pos.length / 9;
  }
  // pond water
  let pondMesh: THREE.Mesh | null = null;
  const pondMat = new THREE.MeshStandardMaterial({ color: 0x3f6f7a, roughness: 0.08, metalness: 0.2, transparent: true, opacity: 0.88 });
  if (pond) {
    const g = new THREE.CircleGeometry(pond.r, 28).rotateX(-Math.PI / 2);
    g.scale(1, 1, 0.8);
    pondMesh = new THREE.Mesh(g, pondMat);
    pondMesh.position.set(pond.x, pond.y, pond.z);
    pondMesh.receiveShadow = true; pondMesh.name = "detail-pond";
    root.add(pondMesh);
  }
  // lantern glow sprites + light pools on the ground
  let glow: THREE.Points | null = null, pools: THREE.Mesh | null = null;
  if (lanterns.length) {
    const gp = new THREE.BufferGeometry();
    gp.setAttribute("position", new THREE.Float32BufferAttribute(lanterns.flat(), 3));
    glow = new THREE.Points(gp, new THREE.PointsMaterial({ color: 0xffc070, size: 0.9, map: poolTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
    glow.name = "detail-lantern-glow";
    root.add(glow);
    const pp: number[] = [], pu: number[] = [];
    for (const [x, z] of lanterns) {
      const s = 0.95, y = (cx: number, cz: number) => hAt(cx, cz) + 0.03;
      const q = [[x - s, z - s], [x + s, z - s], [x - s, z + s], [x + s, z + s]] as const;
      for (const k of [0, 2, 1, 1, 2, 3]) { const [qx, qz] = q[k]!; pp.push(qx, y(qx, qz), qz); pu.push(k & 1, k >> 1); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pp, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(pu, 2));
    pools = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xffb060, map: poolTex, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
    pools.renderOrder = 2; pools.name = "detail-lantern-pools";
    root.add(pools);
  }

  // ================================================================ animals
  const animMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
  const birdMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide });
  interface Critter {
    x: number; z: number; yaw: number; tx: number; tz: number; walk: boolean; timer: number; phase: number;
    speed: number; tint: THREE.Color; area: (x: number, z: number) => boolean; pick: () => [number, number]; head: number; water: boolean;
    /** body radius for collision / separation */
    r: number;
    /** sticky avoidance side used when steering around static obstacles */
    side: number;
    /** seconds without progress while walking (re-target when stuck) */
    stuck: number;
    /** ground it may cross on a way round a fence, outside its own patch */
    range?: (x: number, z: number) => boolean;
    way?: Vec2[]; goal?: Vec2; retry?: number; lost?: number;
  }
  const species: { name: string; body: THREE.InstancedMesh; head?: THREE.InstancedMesh; headOff?: THREE.Vector3; list: Critter[]; night: boolean; winter: boolean; peck?: boolean; /** body and head, near and far */ lod?: [THREE.BufferGeometry, THREE.BufferGeometry][]; far?: boolean }[] = [];
  const mkInst = (t: Tpl, n: number, shadow: boolean, mat = animMat) => {
    const m = new THREE.InstancedMesh(tplGeo(t), mat, Math.max(1, n));
    m.count = n; m.castShadow = shadow; m.receiveShadow = false;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.frustumCulled = false;
    root.add(m);
    return m;
  };
  const walkable = (x: number, z: number) => { const tx = Math.floor(x), tz = Math.floor(z); const t = ter(tx, tz); return t !== null && t !== "water" && t !== "rock" && !bldg[tz * W + tx]; };
  const roam = (cx: number, cz: number, rad: number, ok: (x: number, z: number) => boolean, r: () => number) => (): [number, number] => {
    for (let i = 0; i < 8; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * rad; const x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d; if (ok(x, z)) return [x, z]; }
    return [cx, cz];
  };
  const AR = rng(strSeed("animals" + W));
  const mkCritter = (x: number, z: number, speed: number, tint: number, area: (x: number, z: number) => boolean, pick: () => [number, number], r: number, water = false, range?: (x: number, z: number) => boolean): Critter =>
    ({ range, x, z, yaw: AR() * 6.28, tx: x, tz: z, walk: false, timer: AR() * 4, phase: AR() * 10, speed, tint: new THREE.Color(tint), area, pick, head: 0, water, r, side: 1, stuck: 0 });
  // chickens
  {
    const list: Critter[] = [];
    for (const [cx, cz] of chickenSpots) for (let i = 0; i < 6; i++) {
      const ok = (x: number, z: number) => walkable(x, z) && Math.hypot(x - cx, z - cz) < 2.2;
      const p = roam(cx, cz, 1.6, ok, AR)();
      list.push(mkCritter(p[0], p[1], 0.35, [0xffffff, 0xf4ece0, 0xa86a3a, 0x8a4a2a, 0x3a3434, 0xd8c8a8][Math.floor(AR() * 6)]!, ok, roam(cx, cz, 1.8, ok, AR), 0.07, false, walkable));
    }
    if (list.length) species.push({ name: "chicken", body: mkInst(tp.chicken!, list.length, false), list, night: false, winter: true, peck: true });
  }
  // sheep & cows in the pastures
  for (const kind of ["sheep", "cow"] as const) {
    const list: Critter[] = [];
    for (const p of pastures.filter((q) => q.kind === kind)) {
      const ok = (x: number, z: number) => x > p.x0 && x < p.x1 && z > p.z0 && z < p.z1;
      const pick = () => [p.x0 + AR() * (p.x1 - p.x0), p.z0 + AR() * (p.z1 - p.z0)] as [number, number];
      const n = Math.min(kind === "sheep" ? 14 : 8, p.n ?? (kind === "sheep" ? 7 : 4));
      for (let i = 0; i < n; i++) {
        const [x, z] = pick();
        const tint = kind === "sheep" ? (AR() < 0.15 ? 0x4a4040 : AR() < 0.5 ? 0xf4efe4 : 0xe8e0d0) : [0xffffff, 0xd8c8b8, 0xf0e0d0, 0xb8a090][Math.floor(AR() * 4)]!;
        list.push(mkCritter(x, z, kind === "sheep" ? 0.22 : 0.18, tint, ok, pick, kind === "sheep" ? 0.18 : 0.24));
      }
    }
    if (list.length) {
      const body = mkInst(kind === "sheep" ? tp.sheepBody! : tp.cowBody!, list.length, true);
      const head = mkInst(kind === "sheep" ? tp.sheepHead! : tp.cowHead!, list.length, true);
      species.push({ name: kind, body, head, headOff: kind === "sheep" ? new THREE.Vector3(0, 0.25, 0.16) : new THREE.Vector3(0, 0.325, 0.19), list, night: false, winter: false, ...(kind === "cow" ? { lod: [[body.geometry, head.geometry], [tplGeo(tp.cowBodyFar!), tplGeo(tp.cowHeadFar!)]] } : {}) });
    }
  }
  // dogs: trotting around a few houses and the plaza
  {
    const list: Critter[] = [];
    const homes = [...houses].sort((a, b) => strSeed(a.id + "dog") - strSeed(b.id + "dog")).slice(0, 3);
    const spots: [number, number][] = homes.map((h) => [h.door.x + 0.5, h.door.y + 0.5]);
    spots.push([plaza.x, plaza.z + 1]);
    for (const [cx, cz] of spots) {
      const ok = (x: number, z: number) => walkable(x, z) && Math.hypot(x - cx, z - cz) < 4;
      list.push(mkCritter(cx, cz, 0.7, [0x8a5a30, 0x3a302a, 0xd8b880, 0xf0e8dc, 0x6a4a30][Math.floor(AR() * 5)]!, ok, roam(cx, cz, 3.5, ok, AR), 0.12, false, walkable));
    }
    species.push({ name: "dog", body: mkInst(tp.dog!, list.length, true), list, night: false, winter: true });
  }
  // ducks: on the river near the village and on the pond
  {
    const list: Critter[] = [];
    const wet: [number, number][] = [];
    for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) if (terrain.isWaterTile(x, y) && inVillage(x, y, 8) && known(x, y)) wet.push([x + 0.5, y + 0.5]);
    wet.sort((a, b) => dPlaza(a[0], a[1]) - dPlaza(b[0], b[1]));
    const groups: [number, number][] = [];
    for (const w of wet) { if (groups.length >= 2) break; if (groups.every((g) => Math.hypot(g[0] - w[0], g[1] - w[1]) > 8)) groups.push(w); }
    for (const [cx, cz] of groups) {
      const ok = (x: number, z: number) => terrain.isWaterTile(Math.floor(x), Math.floor(z)) && Math.hypot(x - cx, z - cz) < 4;
      for (let i = 0; i < 4; i++) list.push(mkCritter(cx + (AR() - 0.5), cz + (AR() - 0.5), 0.15, i === 0 ? 0xffffff : 0xe0d0b8, ok, roam(cx, cz, 3, ok, AR), 0.09, true));
    }
    if (pond) {
      const p = pond;
      const ok = (x: number, z: number) => Math.hypot((x - p.x) / p.r, (z - p.z) / (p.r * 0.8)) < 0.75;
      for (let i = 0; i < 3; i++) list.push(mkCritter(p.x + (AR() - 0.5) * 0.5, p.z + (AR() - 0.5) * 0.4, 0.1, i === 0 ? 0xffffff : 0xe0d0b8, ok, roam(p.x, p.z, 0.8, ok, AR), 0.09, true));
    }
    if (list.length) species.push({ name: "duck", body: mkInst(tp.duck!, list.length, false), list, night: false, winter: false });
  }
  // birds (two flocks) and butterflies
  const flocks = [0, 1].map((i) => ({ cx: plaza.x + (i ? 8 : -6), cz: plaza.z + (i ? -5 : 6), r: 7 + i * 3, h: 6 + i * 2, sp: 0.12 + i * 0.05, n: 6 + i }));
  const nBirds = flocks.reduce((s, f) => s + f.n, 0);
  const birds = mkInst(tp.bird!, nBirds, false, birdMat);
  const flies = flowerSpots.sort((a, b) => dPlaza(a[0], a[1]) - dPlaza(b[0], b[1])).slice(0, 28);
  const butter = mkInst(tp.butterfly!, Math.max(1, flies.length), false, birdMat);
  butter.count = flies.length;
  const BUT = [0xf8f0e0, 0xf0d040, 0xe8a030, 0x8ab0f0, 0xf0f0f0, 0xd86a8a];
  flies.forEach((_, i) => butter.setColorAt(i, new THREE.Color(BUT[i % BUT.length]!)));
  if (butter.instanceColor) butter.instanceColor.needsUpdate = true;
  // fireflies (summer nights)
  const nFire = 70;
  const fireBase = new Float32Array(nFire * 3);
  {
    const spots = flowerSpots.length ? flowerSpots : [[plaza.x, plaza.z] as [number, number]];
    for (let i = 0; i < nFire; i++) { const s = spots[Math.floor(AR() * spots.length)]!; fireBase[i * 3] = s[0] + (AR() - 0.5) * 2; fireBase[i * 3 + 2] = s[1] + (AR() - 0.5) * 2; fireBase[i * 3 + 1] = hAt(fireBase[i * 3]!, fireBase[i * 3 + 2]!) + 0.2 + AR() * 0.6; }
  }
  const fireGeo = new THREE.BufferGeometry();
  fireGeo.setAttribute("position", new THREE.BufferAttribute(fireBase.slice(), 3));
  const fireflies = new THREE.Points(fireGeo, new THREE.PointsMaterial({ color: 0xd8ff70, size: 0.16, map: poolTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
  fireflies.frustumCulled = false; fireflies.name = "detail-fireflies";
  root.add(fireflies);

  for (const s of species) {
    s.body.name = `detail-${s.name}`;
    s.list.forEach((c, i) => { s.body.setColorAt(i, c.tint); s.head?.setColorAt(i, c.tint); });
    if (s.body.instanceColor) s.body.instanceColor.needsUpdate = true;
    if (s.head?.instanceColor) s.head.instanceColor.needsUpdate = true;
  }

  // ---- resolve spawned overlaps: push critters out of obstacles / water edges and separate initial overlaps
  const spawnOut: Vec2 = { x: 0, z: 0 };
  const allCritters: Critter[] = [];
  for (const s of species) for (const c of s.list) allCritters.push(c);
  const critterWater: Critter[] = allCritters.filter((c) => c.water);
  const settleCritter = (c: Critter) => {
    if (!c.water) {
      if (nav.pushOut(c.x, c.z, c.r, spawnOut)) { c.x = spawnOut.x; c.z = spawnOut.z; }
      if (!c.area(c.x, c.z) || nav.blocked(c.x, c.z, c.r)) {
        for (let k = 0; k < 24; k++) {
          const p = c.pick();
          if (c.area(p[0], p[1]) && !nav.blocked(p[0], p[1], c.r)) { c.x = p[0]; c.z = p[1]; break; }
        }
      }
    }
    c.tx = c.x; c.tz = c.z; c.walk = false; c.stuck = 0;
  };
  for (const c of allCritters) settleCritter(c);
  for (let iter = 0; iter < 4; iter++) {
    for (const c of allCritters) {
      const list: readonly Body[] = c.water ? critterWater : allCritters;
      const valid = (x: number, z: number) => c.area(x, z);
      separate(c.x, c.z, c.r, list, null, { nav: c.water ? null : nav, valid, skip: c, margin: WALK_MARGIN }, spawnOut);
      c.x = spawnOut.x; c.z = spawnOut.z;
    }
  }

  // ================================================================ per-frame
  const m4 = new THREE.Matrix4(), hm = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sv = new THREE.Vector3(), pv = new THREE.Vector3();
  const staticTris = triCount;
  const land = (x: number, z: number): boolean => {
    const tx = Math.floor(x), tz = Math.floor(z);
    const t = ter(tx, tz);
    if (t === null || t === "rock") return false;
    return t !== "water" || onBridge(x, z);
  };
  const peoplePool: PersonCircle[] = [];
  const peopleList: PersonCircle[] = [];
  let peoplePoolN = 0;
  const dynBodies: Body[] = [];
  const activeCritters: Critter[] = [];
  const duckCritters: Critter[] = [];
  const activeBodies: Body[] = [];
  const sepOut: Vec2 = { x: 0, z: 0 };
  for (const c of allCritters) activeBodies.push(c); // visible list for cross-system queries before first update
  const speciesVis = (s: { name: string; winter: boolean }, sn: Season, day: boolean) =>
    (day || s.name === "duck") && (sn !== "winter" || s.winter) && !(s.name === "duck" && sn === "winter");
  const visible = (layer: Layer, sn: Season, night: number) => {
    switch (layer) {
      case "snow": return sn === "winter";
      case "hay": return sn === "summer" || sn === "autumn";
      case "crops": return sn !== "winter";
      case "flSpring": return sn === "spring";
      case "flSummer": return sn === "summer";
      case "flAutumn": return sn === "autumn" || sn === "summer";
      case "laundry": return sn !== "winter" && night < 0.6;
      case "reeds": return true;
      default: return true;
    }
  };
  const step = (c: Critter, dt: number, ground: (x: number, z: number) => number, dyn: readonly Body[], people: readonly PersonCircle[], ducks: readonly Body[]) => {
    if (c.walk) {
      const dx = c.tx - c.x, dz = c.tz - c.z, d = Math.hypot(dx, dz);
      if (d < 0.05) { c.walk = false; c.timer = 1.5 + AR() * 6; c.stuck = 0; }
      else {
        const moved = walkTo(c, c.tx, c.tz, {
          nav: c.water ? null : nav, r: c.r, speed: c.speed, dt, turnRate: 5, margin: WALK_MARGIN,
          valid: c.area, pathValid: c.range, others: c.water ? ducks : dyn, skip: c, people,
        });
        if (moved) c.stuck = 0;
        else { c.stuck += dt; if (c.stuck > 2.5) { c.walk = false; c.timer = 0.4 + AR() * 0.8; c.stuck = 0; c.way = undefined; } }
      }
    } else {
      c.timer -= dt;
      if (c.timer <= 0) {
        let picked = false;
        for (let k = 0; k < 12; k++) {
          const p = c.pick();
          if (!c.area(p[0], p[1])) continue;
          if (!c.water && nav.blocked(p[0], p[1], c.r)) continue;
          c.tx = p[0]; c.tz = p[1]; c.walk = true; c.stuck = 0; picked = true; break;
        }
        if (!picked) { c.tx = c.x; c.tz = c.z; c.timer = 0.5 + AR(); }
      }
    }
    c.phase += dt;
    return ground(c.x, c.z);
  };

  return {
    root,
    stats() {
      let n = 0;
      root.traverse((o) => { if ((o as THREE.Mesh).isMesh || (o as THREE.Points).isPoints) if (o.visible) n++; });
      return { meshes: n, tris: staticTris, info: { pond, beds, pastures, lanterns: lanterns.length, lines: lines.length, critters: species.map((s) => `${s.name}:${s.list.length}`).join(" ") } };
    },
    nav,
    bodies() { return activeBodies; },
    beasts() { return species.flatMap((s) => (s.body.visible ? s.list.map((c) => ({ kind: s.name, x: c.x, z: c.z })) : [])); },
    land,
    update(dt: number, t: number, night: number, sn: Season, cam: THREE.Vector3, ctx?: VillageDetailCtx) {
      dt = Math.min(dt, 0.1);
      uTime.value = t;
      for (const { mesh, layer } of meshes) mesh.visible = visible(layer, sn, night);
      // lanterns
      const lit = THREE.MathUtils.smoothstep(night, 0.25, 0.6);
      glassMat.color.setRGB(0.23 + lit * 0.9, 0.23 + lit * 0.7, 0.2 + lit * 0.32);
      if (glow) { const gm = glow.material as THREE.PointsMaterial; gm.opacity = lit * (0.75 + Math.sin(t * 7.3) * 0.04); glow.visible = lit > 0.01; }
      if (pools) { const pm = pools.material as THREE.MeshBasicMaterial; pm.opacity = lit * 0.38; pools.visible = lit > 0.01; }
      if (rutMesh) rutMesh.visible = sn !== "winter";
      if (pondMesh) { const ice = sn === "winter"; pondMat.color.setHex(ice ? 0xcfe0ea : 0x3f6f7a); pondMat.roughness = ice ? 0.5 : 0.08; pondMat.opacity = ice ? 1 : 0.88; }
      // animals
      const day = night < 0.55;
      // pack visible people (agents indoors are skipped); animals treat them as obstacles
      peoplePoolN = 0;
      if (ctx?.agents) {
        for (const [id, v] of ctx.agents) {
          if (!v || !v.seen || v.st?.inside) continue;
          let p = peoplePool[peoplePoolN];
          if (!p) p = peoplePool[peoplePoolN] = { x: 0, z: 0, r: PERSON_RADIUS, id: "" };
          p.x = v.x; p.z = v.y; p.id = id;
          peoplePoolN++;
        }
      }
      peopleList.length = 0;
      for (let i = 0; i < peoplePoolN; i++) peopleList.push(peoplePool[i]!);
      // active critters, water-only duck list and combined cross-system body list
      activeCritters.length = 0; duckCritters.length = 0; activeBodies.length = 0;
      for (const s of species) {
        const vis = speciesVis(s, sn, day);
        s.body.visible = vis; if (s.head) s.head.visible = vis;
        if (!vis) continue;
        for (const c of s.list) { activeCritters.push(c); activeBodies.push(c); if (c.water) duckCritters.push(c); }
      }
      dynBodies.length = 0;
      if (ctx?.bodies) for (const b of ctx.bodies) dynBodies.push(b);
      for (const c of activeCritters) dynBodies.push(c);
      for (const s of species) {
        const vis = speciesVis(s, sn, day);
        if (!vis) continue;
        if (s.lod) { const near = HERD_NEAR + (s.far ? 0 : 2), far = !s.list.some((c) => (c.x - cam.x) ** 2 + (c.z - cam.z) ** 2 + cam.y ** 2 < near * near); if (far !== !!s.far) { s.far = far; [s.body.geometry, s.head!.geometry] = s.lod[far ? 1 : 0]!; } }
        s.list.forEach((c, i) => {
          const ground = c.water ? (x: number, z: number) => (pond && Math.hypot(x - pond.x, z - pond.z) < pond.r ? pond.y : terrain.waterLevelAt(x, z)) : hAt;
          step(c, dt, ground, dynBodies, peopleList, duckCritters);
          // soft separation: land animals avoid all bodies; ducks only each other; never into obstacles/water edges
          for (let pass = 0; pass < 2; pass++) {
            const others: readonly Body[] = c.water ? duckCritters : dynBodies;
            separate(c.x, c.z, c.r, others, peopleList, { nav: c.water ? null : nav, valid: c.way && c.range ? c.range : c.area, skip: c, margin: WALK_MARGIN }, sepOut);
            c.x = sepOut.x; c.z = sepOut.z;
          }
          const gy = ground(c.x, c.z);
          let pitch = 0, bob = 0;
          if (s.peck && !c.walk) pitch = Math.max(0, Math.sin(c.phase * 3.1)) > 0.85 ? 0.7 : 0.05;
          if (c.walk) bob = Math.abs(Math.sin(c.phase * (s.name === "chicken" ? 18 : s.name === "dog" ? 14 : 8))) * (s.name === "dog" ? 0.015 : 0.008);
          if (c.water) bob = Math.sin(c.phase * 2 + i) * 0.006;
          e.set(pitch, c.yaw, 0, "YXZ");
          m4.compose(pv.set(c.x, gy + bob, c.z), q.setFromEuler(e), sv.set(1, 1, 1));
          s.body.setMatrixAt(i, m4);
          if (s.head && s.headOff) {
            c.head += ((c.walk ? 0 : (s.name === "cow" ? 1.2 : 0.9) + Math.sin(c.phase * 0.7) * 0.15) - c.head) * Math.min(1, dt * 3); // graze: head down
            hm.compose(s.headOff, q.setFromEuler(e.set(c.head, Math.sin(c.phase * 0.5) * 0.2, 0)), sv.set(1, 1, 1));
            s.head.setMatrixAt(i, hm.premultiply(m4));
          }
        });
        s.body.instanceMatrix.needsUpdate = true;
        if (s.head) s.head.instanceMatrix.needsUpdate = true;
      }
      // birds circling (crows in winter)
      birds.visible = day;
      if (day) {
        let k = 0;
        for (const f of flocks) {
          for (let i = 0; i < f.n; i++, k++) {
            if (sn === "winter" && f !== flocks[0]) { m4.makeScale(0, 0, 0); birds.setMatrixAt(k, m4); continue; }
            const a = t * f.sp + i * 0.35 + Math.sin(t * 0.3 + i) * 0.1, rr = f.r + Math.sin(i * 2.1 + t * 0.2) * 1.2;
            const x = f.cx + Math.cos(a) * rr, z = f.cz + Math.sin(a) * rr, y = f.h + Math.sin(t * 0.7 + i) * 0.5 + hAt(f.cx, f.cz);
            const flap = Math.sin(t * 9 + i * 1.7);
            e.set(0, -a, 0, "YXZ");
            m4.compose(pv.set(x, y, z), q.setFromEuler(e), sv.set(1.6, 1.6 * (Math.abs(flap) > 0.06 ? flap : 0.06), 1.6));
            birds.setMatrixAt(k, m4);
          }
        }
        birds.instanceMatrix.needsUpdate = true;
      }
      // butterflies
      const bf = (sn === "spring" || sn === "summer") && night < 0.3;
      butter.visible = bf && flies.length > 0;
      if (butter.visible) {
        flies.forEach(([fx, fz], i) => {
          const a = t * (0.5 + (i % 5) * 0.08) + i * 1.3;
          const x = fx + Math.sin(a) * 0.9 + Math.sin(a * 2.7) * 0.2, z = fz + Math.cos(a * 0.8) * 0.9;
          const y = hAt(x, z) + 0.28 + Math.abs(Math.sin(a * 3.1)) * 0.25;
          const flap = 0.25 + Math.abs(Math.sin(t * 14 + i)) * 0.75;
          e.set(0, Math.atan2(Math.cos(a) * 0.9, -Math.sin(a * 0.8) * 0.72), 0, "YXZ");
          m4.compose(pv.set(x, y, z), q.setFromEuler(e), sv.set(flap * 1.4, 1.4, 1.4));
          butter.setMatrixAt(i, m4);
        });
        butter.instanceMatrix.needsUpdate = true;
      }
      // fireflies
      const ff = sn === "summer" ? THREE.MathUtils.smoothstep(night, 0.5, 0.85) : 0;
      fireflies.visible = ff > 0.01;
      if (fireflies.visible) {
        (fireflies.material as THREE.PointsMaterial).opacity = ff * (0.6 + Math.sin(t * 3) * 0.2);
        const p = fireGeo.getAttribute("position") as THREE.BufferAttribute;
        for (let i = 0; i < nFire; i++) p.setXYZ(i, fireBase[i * 3]! + Math.sin(t * 0.4 + i) * 0.4, fireBase[i * 3 + 1]! + Math.sin(t * 0.9 + i * 1.7) * 0.15, fireBase[i * 3 + 2]! + Math.cos(t * 0.35 + i * 0.7) * 0.4);
        p.needsUpdate = true;
      }
    },
    dispose() {
      root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh || (o as THREE.Points).isPoints) m.geometry.dispose(); });
      for (const s of species) for (const G of s.lod ?? []) for (const g of G) g.dispose();
      for (const m of [solidMat, swayMat, glassMat, pondMat, animMat, birdMat]) m.dispose();
      if (glow) (glow.material as THREE.Material).dispose();
      if (pools) (pools.material as THREE.Material).dispose();
      if (rutMesh) { const mm = rutMesh.material as THREE.MeshBasicMaterial; mm.alphaMap?.dispose(); mm.dispose(); }
      (fireflies.material as THREE.Material).dispose();
      poolTex.dispose();
    },
  };
}
