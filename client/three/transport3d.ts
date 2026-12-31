// [Transport] carts, hearts and the work-site effects in the 3D scene (server/transport.ts, server/naehe.ts):
//  • hand carts (wheelbarrows) in front of villagers who carry ore, charcoal, wood, grain or flour (from AgentState)
//  • ox carts with a carter from `cart` messages, moving along the server path (roads preferred), wheels turning
//  • soft pink hearts rising above a house roof (`heart` message)
//  • smelting furnace glow, sparks and smoke while a smith smelts; the windlass turns while miners work
//  • floating site labels (ore mine, charcoal kiln, smelting furnace) that stay readable when zoomed out — click selects the site
// Everything is instanced (one draw call per part), carts are capped.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { REAL_SECONDS_PER_VILLAGE_MINUTE, type AgentState, type Building, type CartTrip, type SmithyView, type WorldTime } from "../../shared/protocol.ts";
import type { AgentView } from "../state.ts";
import { Smoke } from "./models/smoke.ts";
import { HAND_CART, SITE_ENV } from "./models/sites.ts";
import { Herd, KIT } from "./animals.ts"; // [Residents] ox / horse / carter with a walking gait
import { T } from "../text/three.ts";

const MAX_HAND = 14, MAX_OX = 10;
const FACING: Record<AgentState["facing"], number> = { s: 0, n: Math.PI, e: Math.PI / 2, w: -Math.PI / 2 };
type Load = CartTrip["load"];
const LOADS: Load[] = ["ore", "charcoal", "logs", "grain", "flour", "iron", "tools", "nails"];
const CARRY_LOAD: Partial<Record<NonNullable<AgentState["carrying"]>, Load>> = { ore: "ore", charcoal: "charcoal", wood: "logs", wheat: "grain", flour: "flour" };
const PEOPLE_SCALE = 1.3;

/** cart positions for the minimap (tile coords) */
export const CART_POS: { x: number; y: number; ox: boolean }[] = [];

// ---------------------------------------------------------------- geometry helpers (vertex-coloured, merged)
function col(g: THREE.BufferGeometry, hex: number, m?: THREE.Matrix4): THREE.BufferGeometry {
  let geo = g.index ? g.toNonIndexed() : g;
  if (m) geo.applyMatrix4(m);
  const c = new THREE.Color(hex);
  const n = geo.getAttribute("position").count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  geo.setAttribute("color", new THREE.BufferAttribute(a, 3));
  for (const k of Object.keys(geo.attributes)) if (!["position", "normal", "color"].includes(k)) geo.deleteAttribute(k);
  if (!geo.getAttribute("normal")) geo.computeVertexNormals();
  return geo;
}
const M = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
const B = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
const C = (rt: number, rb: number, h: number, s = 8) => new THREE.CylinderGeometry(rt, rb, h, s);
const merge = (parts: THREE.BufferGeometry[]) => { const g = mergeGeometries(parts, false)!; g.computeBoundingSphere(); return g; };

const WOOD = 0x8a6038, DARKW = 0x5e3f27, IRON = 0x3a3a3c;

/** wheelbarrow frame in local space: wheel at the front (+Z), handles back (-Z) */
function handFrameGeo() {
  return merge([
    col(B(0.3, 0.025, 0.36), WOOD, M(0, 0.17, 0.02)),
    col(B(0.025, 0.1, 0.36), WOOD, M(-0.15, 0.215, 0.02, 0, 0, 0.18)),
    col(B(0.025, 0.1, 0.36), WOOD, M(0.15, 0.215, 0.02, 0, 0, -0.18)),
    col(B(0.3, 0.1, 0.025), WOOD, M(0, 0.215, 0.2, -0.2)),
    col(B(0.3, 0.08, 0.025), WOOD, M(0, 0.21, -0.16)),
    col(B(0.025, 0.025, 0.62), DARKW, M(-0.11, 0.17, -0.06, -0.2)),
    col(B(0.025, 0.025, 0.62), DARKW, M(0.11, 0.17, -0.06, -0.2)),
    col(B(0.02, 0.12, 0.02), DARKW, M(-0.1, 0.08, -0.08)),
    col(B(0.02, 0.12, 0.02), DARKW, M(0.1, 0.08, -0.08)),
  ]);
}
/** wheel around the X axis, radius r */
function wheelGeo(r: number, w: number, spokes: number) {
  const parts = [col(new THREE.TorusGeometry(r * 0.92, r * 0.1, 5, 16), IRON, M(0, 0, 0, 0, Math.PI / 2)), col(C(r * 0.86, r * 0.86, w * 0.6, 14), 0x7a5432, M(0, 0, 0, 0, 0, Math.PI / 2)), col(C(r * 0.2, r * 0.2, w * 1.4, 8), DARKW, M(0, 0, 0, 0, 0, Math.PI / 2))];
  for (let i = 0; i < spokes; i++) parts.push(col(B(w * 0.5, r * 1.7, 0.02), DARKW, M(0.001, 0, 0, i * Math.PI / spokes)));
  return merge(parts);
}
function oxCartGeo() {
  return merge([
    col(B(0.62, 0.05, 1.0), WOOD, M(0, 0.32, 0)),
    col(B(0.04, 0.16, 1.0), DARKW, M(-0.31, 0.4, 0)),
    col(B(0.04, 0.16, 1.0), DARKW, M(0.31, 0.4, 0)),
    col(B(0.62, 0.16, 0.04), DARKW, M(0, 0.4, -0.5)),
    col(B(0.62, 0.16, 0.04), DARKW, M(0, 0.4, 0.5)),
    ...[-0.4, -0.13, 0.13, 0.4].flatMap((z) => [col(B(0.03, 0.22, 0.03), DARKW, M(-0.31, 0.43, z)), col(B(0.03, 0.22, 0.03), DARKW, M(0.31, 0.43, z))]),
    col(C(0.025, 0.025, 0.74, 6), IRON, M(0, 0.2, 0.05, 0, 0, Math.PI / 2)),            // axle
    col(B(0.05, 0.05, 0.9), DARKW, M(0, 0.3, 0.92, 0.12)),                              // drawbar to the yoke
  ]);
}
/** load geometry for a hand cart bed (scaled up ×1.9 / ×2.6 for the ox cart) */
function loadGeo(l: Load, rnd: () => number) {
  const p: THREE.BufferGeometry[] = [];
  const lumps = (cols: number[], n: number, s: number) => { for (let i = 0; i < n; i++) { const a = i * 2.39996, r = 0.12 * Math.sqrt((i + 0.5) / n); p.push(col(new THREE.DodecahedronGeometry(s * (0.8 + rnd() * 0.5), 0), cols[i % cols.length]!, M(Math.cos(a) * r, 0.22 + (1 - r / 0.12) * 0.06 + rnd() * 0.02, 0.02 + Math.sin(a) * r * 1.2, rnd() * 3, rnd() * 3))); } };
  switch (l) {
    case "ore": lumps([0x7a4a30, 0x8a5a38, 0x5a4436, 0x6e3f2a], 14, 0.05); break;
    case "charcoal": for (let i = 0; i < 3; i++) p.push(col(new THREE.SphereGeometry(0.085, 9, 6), i === 1 ? 0x3a332a : 0x5a4a38, M(-0.07 + i * 0.07, 0.25 + (i === 1 ? 0.05 : 0), -0.06 + i * 0.06, 0, 0, 0, 0.9, 1.1, 0.85))); lumps([0x161412, 0x222020], 5, 0.03); break;
    case "logs": for (let i = 0; i < 5; i++) p.push(col(C(0.035, 0.035, 0.44, 7), i % 2 ? 0x7d5434 : 0x8a6038, M(-0.08 + (i % 3) * 0.08, 0.22 + Math.floor(i / 3) * 0.06, 0.02, Math.PI / 2))); break;
    case "grain": for (let i = 0; i < 4; i++) { // sheaves: straw bundle, binding band, ears
      const m = M(-0.06 + (i % 2) * 0.12, 0.24 + Math.floor(i / 2) * 0.06, 0.02, Math.PI / 2 + 0.1, 0, (i % 2 ? 1 : -1) * 0.08);
      p.push(col(C(0.045, 0.03, 0.3, 7), 0xcfae5a, m.clone().multiply(M(0, -0.03))));
      p.push(col(C(0.06, 0.045, 0.1, 7), 0xe6c878, m.clone().multiply(M(0, 0.16))));
      p.push(col(C(0.048, 0.048, 0.025, 7), 0x7a5a30, m.clone().multiply(M(0, 0.04))));
    } break;
    case "flour": for (let i = 0; i < 3; i++) p.push(col(new THREE.SphereGeometry(0.085, 9, 6), 0xece4d4, M(-0.07 + i * 0.07, 0.25 + (i === 1 ? 0.05 : 0), -0.06 + i * 0.06, 0, 0, 0, 0.9, 1.1, 0.85))); break;
    case "iron": for (let i = 0; i < 5; i++) p.push(col(B(0.05, 0.03, 0.3), 0x5a5c60, M(-0.08 + (i % 3) * 0.08, 0.2 + Math.floor(i / 3) * 0.035, 0.02))); break;
    case "tools": p.push(col(B(0.22, 0.1, 0.24), 0xa07448, M(0, 0.24, 0.02))); for (let i = 0; i < 3; i++) p.push(col(C(0.012, 0.012, 0.4, 4), 0x8a6a44, M(-0.05 + i * 0.05, 0.36, 0.0, 0.5 + i * 0.1))); p.push(col(B(0.12, 0.03, 0.02), 0x8c9096, M(0, 0.48, 0.1, 0.5))); break;
    case "nails": p.push(col(C(0.07, 0.07, 0.14, 10), 0x8a5a33, M(-0.05, 0.25, 0.02))); p.push(col(B(0.1, 0.08, 0.12), 0xa07448, M(0.08, 0.22, 0.02))); p.push(col(C(0.065, 0.065, 0.01, 10), 0x4a4a4a, M(-0.05, 0.325, 0.02))); break;
  }
  return merge(p);
}

function heartTexture(secret = false): THREE.Texture {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  const path = new Path2D("M64 112 C 20 82, 6 56, 18 34 C 30 12, 58 16, 64 38 C 70 16, 98 12, 110 34 C 122 56, 108 82, 64 112 Z");
  g.shadowColor = secret ? "rgba(170,120,255,0.9)" : "rgba(255,120,160,0.9)"; g.shadowBlur = 16;
  const grd = g.createLinearGradient(0, 16, 0, 112);
  grd.addColorStop(0, secret ? "#c9a0ff" : "#ff9ab8"); grd.addColorStop(1, secret ? "#7a38e0" : "#e0385e");
  g.fillStyle = grd; g.fill(path);
  g.shadowBlur = 0;
  g.fillStyle = "rgba(255,255,255,0.55)";
  g.beginPath(); g.ellipse(42, 40, 12, 7, -0.6, 0, Math.PI * 2); g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

interface OxTrip { trip: CartTrip; start: number; cum: number[]; len: number; yaw: number; wheel: number; x: number; z: number; done: boolean; cx: number; cz: number } // [Carts] cx/cz: trailing cart body
interface HandState { yaw: number; wheel: number; px: number; py: number }
interface Heart { sprites: THREE.Sprite[]; pos: THREE.Vector3; t0: number }

export interface TransportFrame {
  agents: Map<string, AgentView>;
  buildings: Building[];
  smithy?: SmithyView;
  time: WorldTime | null;
  camDist: number;
  camTarget: THREE.Vector3;
  cam: THREE.Camera;
  w: number; h: number;
  night: number;
}

export class TransportFx {
  private mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
  private handFrame: THREE.InstancedMesh;
  private handWheel: THREE.InstancedMesh;
  private oxBed: THREE.InstancedMesh;
  private oxWheel: THREE.InstancedMesh;
  private ox: Herd; private horse: Herd; // [Residents]
  private carter: Herd;
  private loads = new Map<Load, THREE.InstancedMesh>();
  private loadN = new Map<Load, number>();
  private trips: OxTrip[] = [];
  private hand = new Map<string, HandState>();
  private hearts: Heart[] = [];
  private heartTex: THREE.Texture | null = null;
  private secretHeartTex: THREE.Texture | null = null; // [Romance] affairs: violet
  private clock = -1;
  private tmpM = new THREE.Matrix4();
  private tmpQ = new THREE.Quaternion();
  private tmpS = new THREE.Vector3();
  private tmpP = new THREE.Vector3();
  private v = new THREE.Vector3();
  private up = new THREE.Vector3(0, 1, 0);
  private va = new THREE.Vector3(); private vb = new THREE.Vector3(); private vc = new THREE.Vector3(); private tiltM = new THREE.Matrix4(); private bodyM = new THREE.Matrix4(); private locM = new THREE.Matrix4(); // [Carts]
  // smelting furnace
  private ofenKey = "";
  private ofenLight: THREE.PointLight;
  private ofenGlow: THREE.Mesh;
  private ofenMouth: THREE.Mesh;
  private ofenSmoke: Smoke | null = null;
  private ofenSparks: THREE.Points;
  private sparkV = new Float32Array(16 * 4);
  private smeltK = 0;
  // labels
  private labels = new Map<string, { el: HTMLDivElement; key: string; vis: boolean }>();
  onSiteClick: (id: string) => void = () => {};

  constructor(private scene: THREE.Scene, private heightAt: (x: number, z: number) => number, private host: HTMLElement) {
    let seed = 7;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const inst = (geo: THREE.BufferGeometry, n: number) => {
      const m = new THREE.InstancedMesh(geo, this.mat, n);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.count = 0; m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false;
      scene.add(m);
      return m;
    };
    this.handFrame = inst(handFrameGeo(), MAX_HAND);
    this.handWheel = inst(wheelGeo(0.09, 0.05, 4), MAX_HAND);
    this.oxBed = inst(oxCartGeo(), MAX_OX);
    this.oxWheel = inst(wheelGeo(0.24, 0.06, 6), MAX_OX * 2);
    // [Residents] animated draught animals: heavy loads behind an ox, light goods behind a horse
    this.ox = new Herd(KIT.ox(), MAX_OX); this.horse = new Herd(KIT.horse(), MAX_OX); this.carter = new Herd(KIT.carter(), MAX_OX + MAX_HAND);
    for (const h of [this.ox, this.horse, this.carter]) scene.add(h.mesh);
    this.horse.color(0, 0x8a5a34); for (let i = 0; i < MAX_OX; i++) { this.ox.color(i, [0x8a6040, 0x6e4e34, 0xb08860, 0x5a4030][i % 4]!); this.horse.color(i, [0x8a5a34, 0x4a3a30, 0xd8ccbc, 0x6a4028][i % 4]!); }
    for (const l of LOADS) this.loads.set(l, inst(loadGeo(l, rnd), MAX_HAND + MAX_OX));
    // smelting furnace effects (kept in the scene; intensity 0 when cold → no shader recompiles)
    this.ofenLight = new THREE.PointLight(0xff7a30, 0, 5, 1.6);
    this.ofenGlow = new THREE.Mesh(new THREE.CircleGeometry(0.13, 14).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.ofenMouth = new THREE.Mesh(new THREE.PlaneGeometry(0.13, 0.13), new THREE.MeshBasicMaterial({ color: 0xff8a28, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false }));
    const sg = new THREE.BufferGeometry();
    sg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(16 * 3), 3));
    this.ofenSparks = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffb040, size: 0.06, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.ofenSparks.frustumCulled = false;
    for (const o of [this.ofenLight, this.ofenGlow, this.ofenMouth, this.ofenSparks]) { o.visible = o === this.ofenLight; scene.add(o); }
  }

  // ------------------------------------------------------------ messages
  addCart(trip: CartTrip) {
    if (this.clock < 0) return;
    const p = trip.path;
    if (p.length < 4) return;
    if (this.trips.length >= MAX_OX) this.trips.shift();
    const cum = [0];
    for (let k = 2; k < p.length; k += 2) cum.push(cum[cum.length - 1]! + Math.hypot(p[k]! - p[k - 2]!, p[k + 1]! - p[k - 1]!));
    const yaw = Math.atan2(p[2]! - p[0]!, p[3]! - p[1]!);
    this.trips.push({ trip, start: this.clock, cum, len: cum[cum.length - 1]!, yaw, wheel: 0, x: p[0]!, z: p[1]!, done: false, cx: p[0]! - Math.sin(yaw) * 0.75, cz: p[1]! - Math.cos(yaw) * 0.75 });
  }

  addHeart(b: Building | undefined, secret = false) {
    if (!b) return;
    if (!this.heartTex) this.heartTex = heartTexture();
    if (secret && !this.secretHeartTex) this.secretHeartTex = heartTexture(true);
    const tex = secret ? this.secretHeartTex! : this.heartTex;
    const cx = b.x + b.w / 2, cz = b.y + b.h / 2;
    let top = this.heightAt(cx, cz) + 1.9;
    const root = this.scene.getObjectByName(`building-${b.id}`);
    if (root) { const box = new THREE.Box3().setFromObject(root); if (isFinite(box.max.y)) top = box.max.y + 0.15; }
    const sprites: THREE.Sprite[] = [];
    for (let i = 0; i < 3; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0 }));
      s.renderOrder = 5; s.visible = false;
      this.scene.add(s); sprites.push(s);
    }
    this.hearts.push({ sprites, pos: new THREE.Vector3(cx, top, cz), t0: performance.now() });
    if (this.hearts.length > 12) this.dropHeart(this.hearts[0]!);
  }
  private dropHeart(h: Heart) {
    for (const s of h.sprites) { s.removeFromParent(); s.material.dispose(); }
    this.hearts.splice(this.hearts.indexOf(h), 1);
  }

  // ------------------------------------------------------------ per frame
  update(dt: number, now: number, f: TransportFrame) {
    this.tickClock(dt, f.time);
    for (const l of LOADS) this.loadN.set(l, 0);
    CART_POS.length = 0;
    this.updateHand(dt, f);
    this.updateOx(dt, f);
    for (const [l, m] of this.loads) { m.count = this.loadN.get(l)!; m.instanceMatrix.needsUpdate = true; }
    this.updateHearts(now, f);
    this.updateOfen(dt, now, f);
    SITE_ENV.mining = this.miningNow(f);
    this.updateLabels(f);
  }

  /** client-side village clock (minutes), continuous between ticks */
  private tickClock(dt: number, t: WorldTime | null) {
    if (!t) return;
    const target = (t.year * 360 + (t.day - 1)) * 1440 + t.minute + 0.5;
    if (this.clock < 0 || Math.abs(this.clock - target) > 4) this.clock = target;
    else { this.clock += (dt * t.speed) / REAL_SECONDS_PER_VILLAGE_MINUTE; this.clock += (target - this.clock) * Math.min(1, dt * 0.5); }
  }

  private addLoad(l: Load, m: THREE.Matrix4) {
    const im = this.loads.get(l)!, n = this.loadN.get(l)!;
    if (n >= im.instanceMatrix.count) return;
    im.setMatrixAt(n, m); this.loadN.set(l, n + 1);
  }

  private updateHand(dt: number, f: TransportFrame) {
    HAND_CART.clear();
    const cand: { id: string; v: AgentView; d: number }[] = [];
    for (const [id, v] of f.agents) {
      const st = v.st;
      if (!st || !v.seen || st.inside || !st.carrying || !CARRY_LOAD[st.carrying] || st.activity !== "walking" || !st.moving) continue;
      cand.push({ id, v, d: Math.hypot(v.x - f.camTarget.x, v.y - f.camTarget.z) });
    }
    cand.sort((a, b) => a.d - b.d);
    let n = 0;
    for (const { id, v } of cand) {
      if (n >= MAX_HAND) break;
      let hs = this.hand.get(id);
      if (!hs) { hs = { yaw: FACING[v.st.facing], wheel: 0, px: v.x, py: v.y }; this.hand.set(id, hs); }
      // [Carts] heading from the person's real movement (facing only knows n/e/s/w)
      const mdx = v.x - hs.px, mdz = v.y - hs.py;
      const moved = Math.hypot(mdx, mdz);
      const tgt = moved > 0.002 ? Math.atan2(mdx, mdz) : hs.yaw;
      let d = tgt - hs.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
      hs.yaw += d * (1 - Math.exp(-8 * dt));
      hs.px = v.x; hs.py = v.y;
      hs.wheel -= moved / 0.09;
      const fx = Math.sin(hs.yaw), fz = Math.cos(hs.yaw);
      const cx = v.x + fx * 0.36, cz = v.y + fz * 0.36;
      const y = this.heightAt(cx, cz);
      this.tilt(this.tmpQ, cx, cz, hs.yaw, 0.28, 0.14);
      this.bodyM.compose(this.tmpP.set(cx, y, cz), this.tmpQ, this.tmpS.set(1, 1, 1));
      this.handFrame.setMatrixAt(n, this.bodyM);
      this.addLoad(CARRY_LOAD[v.st.carrying!]!, this.bodyM);
      // wheel at the front
      const wq = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), hs.wheel);
      this.handWheel.setMatrixAt(n, this.part(this.tmpM, 0, 0.09, 0.25, wq));
      HAND_CART.add(id);
      CART_POS.push({ x: cx, y: cz, ox: false });
      n++;
    }
    this.handFrame.count = this.handWheel.count = n;
    this.handFrame.instanceMatrix.needsUpdate = this.handWheel.instanceMatrix.needsUpdate = true;
    if (this.hand.size > 64) for (const id of [...this.hand.keys()]) if (!HAND_CART.has(id)) this.hand.delete(id);
  }

  private posAt(t: OxTrip, s: number, out: { x: number; z: number; yaw: number }) {
    const p = t.trip.path, cum = t.cum;
    s = Math.max(0, Math.min(t.len, s));
    let k = 1;
    while (k < cum.length - 1 && cum[k]! < s) k++;
    const s0 = cum[k - 1]!, s1 = cum[k]!, u = s1 > s0 ? (s - s0) / (s1 - s0) : 0;
    const x0 = p[(k - 1) * 2]!, z0 = p[(k - 1) * 2 + 1]!, x1 = p[k * 2]!, z1 = p[k * 2 + 1]!;
    out.x = x0 + (x1 - x0) * u; out.z = z0 + (z1 - z0) * u; out.yaw = Math.atan2(x1 - x0, z1 - z0);
  }

  // [Carts] smoothed path position + heading: rounds the stair-step tile corners into diagonals and curves
  private smoothAt(t: OxTrip, s: number, out: { x: number; z: number; yaw: number }) {
    const a = { x: 0, z: 0, yaw: 0 }, b = { x: 0, z: 0, yaw: 0 }, c = { x: 0, z: 0, yaw: 0 };
    const w = 0.6;
    this.posAt(t, s - w, a); this.posAt(t, s, b); this.posAt(t, s + w, c);
    out.x = (a.x + 2 * b.x + c.x) / 4; out.z = (a.z + 2 * b.z + c.z) / 4;
    const dx = c.x - a.x, dz = c.z - a.z;
    out.yaw = Math.hypot(dx, dz) > 1e-4 ? Math.atan2(dx, dz) : b.yaw;
  }

  // [Carts] orientation that follows the ground: yaw plus pitch/roll from the terrain under the cart
  private tilt(out: THREE.Quaternion, cx: number, cz: number, yaw: number, hl: number, hw: number) {
    const fx = Math.sin(yaw), fz = Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
    const hF = this.heightAt(cx + fx * hl, cz + fz * hl), hB = this.heightAt(cx - fx * hl, cz - fz * hl);
    const hR = this.heightAt(cx + rx * hw, cz + rz * hw), hL = this.heightAt(cx - rx * hw, cz - rz * hw);
    const zA = this.va.set(fx * 2 * hl, hF - hB, fz * 2 * hl).normalize();
    const xA = this.vb.set(rx * 2 * hw, hR - hL, rz * 2 * hw).normalize();
    const yA = this.vc.crossVectors(zA, xA).normalize();
    xA.crossVectors(yA, zA).normalize();
    this.tiltM.makeBasis(xA, yA, zA);
    return out.setFromRotationMatrix(this.tiltM);
  }

  /** [Carts] world matrix of a part given in cart-local coordinates (x right, y up, z forward) */
  private part(out: THREE.Matrix4, lx: number, ly: number, lz: number, q?: THREE.Quaternion, sx = 1, sy = 1, sz = 1) {
    this.locM.compose(this.tmpP.set(lx, ly, lz), q ?? new THREE.Quaternion(), this.tmpS.set(sx, sy, sz));
    return out.multiplyMatrices(this.bodyM, this.locM);
  }

  private updateOx(dt: number, f: TransportFrame) {
    let n = 0, no = 0, nh = 0;
    const tmp = { x: 0, z: 0, yaw: 0 };
    const isOx = (t: OxTrip) => t.trip.kind !== "hand";
    for (const t of this.trips) {
      const prog = (this.clock - t.start) / Math.max(1, t.trip.dur);
      if (prog >= 1) { t.done = true; continue; }
      const s = Math.max(0, prog) * t.len;
      // the cart body sits behind the pulling point (ox ahead, or the pusher behind a hand cart)
      const lead = isOx(t) ? 0.75 : 0;
      this.smoothAt(t, s, tmp); // [Carts] smoothed hitch point + heading
      const ax = tmp.x, az = tmp.z;
      let d = tmp.yaw - t.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
      t.yaw += d * (1 - Math.exp(-5 * dt)); // heading of the animal
      const fx = Math.sin(t.yaw), fz = Math.cos(t.yaw);
      const moved = Math.hypot(ax - t.x, az - t.z);
      t.x = ax; t.z = az;
      // [Carts] the cart is a trailer: its body is dragged behind the hitch and turns towards it
      let tdx = ax - t.cx, tdz = az - t.cz;
      const tl = Math.hypot(tdx, tdz);
      if (tl > 1e-4) { tdx /= tl; tdz /= tl; } else { tdx = fx; tdz = fz; }
      t.cx = ax - tdx * lead; t.cz = az - tdz * lead;
      const cx = t.cx, cz = t.cz, cyaw = Math.atan2(tdx, tdz);
      const y = this.heightAt(cx, cz);
      const kind = t.trip.kind;
      if (kind !== "hand") {
        t.wheel -= moved / 0.24;
        this.tilt(this.tmpQ, cx, cz, cyaw, 0.45, 0.37);
        this.bodyM.compose(this.tmpP.set(cx, y, cz), this.tmpQ, this.tmpS.set(1, 1, 1));
        this.oxBed.setMatrixAt(n, this.bodyM);
        // load: scaled hand-cart load on the bed
        this.addLoad(t.trip.load, this.part(this.tmpM, 0, 0.05, 0, undefined, 2.1, 1.5, 2.3));
        for (const side of [-1, 1]) {
          const wq = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), t.wheel);
          this.oxWheel.setMatrixAt(n * 2 + (side > 0 ? 1 : 0), this.part(this.tmpM, side * 0.37, 0.24, 0.05, wq));
        }
        this.tilt(this.tmpQ, ax + fx * 0.55, az + fz * 0.55, t.yaw, 0.3, 0.15); // the animal follows the slope too
        // [Residents] the ox (or a horse for light goods) walks ahead with a real gait; the carter walks beside it
        const light = t.trip.kind === "horse" || t.trip.load === "tools" || t.trip.load === "nails" || t.trip.load === "flour";
        const walking = moved > 1e-4 ? 1 : 0;
        const ox = ax + fx * 0.55, oz = az + fz * 0.55;
        this.tmpM.compose(this.tmpP.set(ox, this.heightAt(ox, oz), oz), this.tmpQ, this.tmpS.set(1, 1, 1));
        (light ? this.horse : this.ox).set(light ? nh : no, this.tmpM, t.trip.id, walking, 0.1, light ? 1.5 : 1.1);
        if (light) nh++; else no++;
        this.tmpQ.setFromAxisAngle(this.up, t.yaw); // [Carts] the carter stays upright
        const lx = ox - Math.cos(t.yaw) * 0.42 - fx * 0.1, lz = oz + Math.sin(t.yaw) * 0.42 - fz * 0.1;
        this.tmpM.compose(this.tmpP.set(lx, this.heightAt(lx, lz), lz), this.tmpQ, this.tmpS.set(PEOPLE_SCALE * 0.95, PEOPLE_SCALE * 0.95, PEOPLE_SCALE * 0.95));
        this.carter.set(n, this.tmpM, t.trip.id * 0.7, walking, 0, 1.7);
        CART_POS.push({ x: cx, y: cz, ox: true });
        n++;
      }
    }
    this.trips = this.trips.filter((t) => !t.done);
    this.oxBed.count = n; this.ox.commit(no); this.horse.commit(nh); this.carter.commit(n);
    this.oxWheel.count = n * 2;
    for (const m of [this.oxBed, this.oxWheel]) m.instanceMatrix.needsUpdate = true;
    // hand-cart trips from the server (tools, nails …) are pushed by a figure as well
    this.updateHandTrips(dt);
  }

  /** server hand-cart trips: a wheelbarrow pushed by a carter figure (reuses the hand/carter instances above the agent ones) */
  private updateHandTrips(dt: number) {
    let hn = this.handFrame.count, cn = this.carter.mesh.count;
    const tmp = { x: 0, z: 0, yaw: 0 };
    for (const t of this.trips) {
      if (t.trip.kind !== "hand") continue;
      if (hn >= MAX_HAND || cn >= MAX_OX) break;
      const prog = (this.clock - t.start) / Math.max(1, t.trip.dur);
      if (prog < 0 || prog >= 1) continue;
      this.smoothAt(t, prog * t.len, tmp); // [Carts]
      let d = tmp.yaw - t.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
      t.yaw += d * (1 - Math.exp(-6 * dt));
      const fx = Math.sin(t.yaw), fz = Math.cos(t.yaw);
      const moved = Math.hypot(tmp.x - t.x, tmp.z - t.z);
      t.x = tmp.x; t.z = tmp.z; t.wheel -= moved / 0.09;
      const cx = tmp.x + fx * 0.36, cz = tmp.z + fz * 0.36, y = this.heightAt(cx, cz);
      this.tilt(this.tmpQ, cx, cz, t.yaw, 0.28, 0.14);
      this.bodyM.compose(this.tmpP.set(cx, y, cz), this.tmpQ, this.tmpS.set(1, 1, 1));
      this.handFrame.setMatrixAt(hn, this.bodyM);
      this.addLoad(t.trip.load, this.bodyM);
      const wq = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), t.wheel);
      this.handWheel.setMatrixAt(hn, this.part(this.tmpM, 0, 0.09, 0.25, wq));
      this.tmpQ.setFromAxisAngle(this.up, t.yaw); // the carter stays upright
      this.tmpM.compose(this.tmpP.set(tmp.x, this.heightAt(tmp.x, tmp.z), tmp.z), this.tmpQ, this.tmpS.set(PEOPLE_SCALE * 0.9, PEOPLE_SCALE * 0.9, PEOPLE_SCALE * 0.9));
      this.carter.set(cn, this.tmpM, t.trip.id * 0.7, moved > 1e-4 ? 1 : 0, 0, 2.0); // [Residents]
      CART_POS.push({ x: cx, y: cz, ox: false });
      hn++; cn++;
    }
    this.handFrame.count = this.handWheel.count = hn;
    this.carter.commit(cn);
  }

  private updateHearts(now: number, f: TransportFrame) {
    const life = 5200;
    const scale = 0.34 * Math.max(1, f.camDist / 20);
    for (const h of [...this.hearts]) {
      const age = now - h.t0;
      if (age > life + 1400) { this.dropHeart(h); continue; }
      h.sprites.forEach((s, i) => {
        const a = (age - i * 650) / life;
        if (a < 0 || a > 1) { s.visible = false; return; }
        s.visible = true;
        const k = i === 0 ? 1 : 0.7;
        const pulse = 1 + Math.sin(age / 1000 * 7 + i) * 0.1;
        s.scale.setScalar(scale * k * pulse * (0.6 + 0.4 * Math.min(1, a * 4)));
        s.position.set(h.pos.x + Math.sin(a * 5 + i * 2) * 0.12 * (1 + i * 0.5) + (i - 1) * 0.12 * scale, h.pos.y + a * 1.3 * Math.max(1, f.camDist / 30), h.pos.z);
        s.material.opacity = Math.min(1, a * 6) * (1 - Math.max(0, (a - 0.6) / 0.4)) * 0.92;
      });
    }
  }

  private updateOfen(dt: number, now: number, f: TransportFrame) {
    const b = f.buildings.find((x) => x.kind === "smelter");
    const key = b ? `${b.id}:${b.x},${b.y}` : "";
    if (key !== this.ofenKey) {
      this.ofenKey = key;
      if (this.ofenSmoke) { this.ofenSmoke.points.removeFromParent(); this.ofenSmoke.dispose(); this.ofenSmoke = null; }
      if (b) {
        const cx = b.x + 0.5, cz = b.y + 0.5, y0 = this.heightAt(cx, cz);
        const d = b.door;
        const dir = d.y >= b.y + b.h ? [0, 1] : d.y < b.y ? [0, -1] : d.x >= b.x + b.w ? [1, 0] : [-1, 0];
        this.ofenGlow.position.set(cx, y0 + 0.92, cz);
        this.ofenMouth.position.set(cx + dir[0]! * 0.345, y0 + 0.22, cz + dir[1]! * 0.345);
        this.ofenMouth.rotation.y = Math.atan2(dir[0]!, dir[1]!);
        this.ofenLight.position.set(cx + dir[0]! * 0.5, y0 + 0.7, cz + dir[1]! * 0.5);
        this.ofenSparks.position.set(cx, y0 + 0.92, cz);
        this.ofenSmoke = new Smoke([new THREE.Vector3(cx, y0 + 0.95, cz)], 1.3);
        this.ofenSmoke.amount = 0;
        this.scene.add(this.ofenSmoke.points);
      }
    }
    const on = !!b && !!f.smithy?.smelting;
    this.smeltK += ((on ? 1 : 0) - this.smeltK) * Math.min(1, dt * 1.5);
    const k = this.smeltK;
    const flick = 0.75 + Math.sin(now / 1000 * 13) * 0.12 + Math.sin(now / 1000 * 7.3) * 0.13;
    this.ofenLight.intensity = b ? k * (2.2 + f.night * 2.5) * flick : 0;
    this.ofenGlow.visible = this.ofenMouth.visible = this.ofenSparks.visible = k > 0.03;
    (this.ofenGlow.material as THREE.MeshBasicMaterial).opacity = k * flick;
    (this.ofenMouth.material as THREE.MeshBasicMaterial).opacity = k * (0.6 + flick * 0.4);
    if (this.ofenSmoke) { this.ofenSmoke.amount = k * 0.9; this.ofenSmoke.update(dt, now / 1000); }
    if (this.ofenSparks.visible) {
      const pos = this.ofenSparks.geometry.getAttribute("position") as THREE.BufferAttribute, v = this.sparkV;
      const st = Math.min(0.05, dt);
      for (let i = 0; i < pos.count; i++) {
        v[i * 4 + 3]! += st * 1.2;
        if (v[i * 4 + 3]! >= 1) { v[i * 4 + 3] = Math.random() * 0.4; pos.setXYZ(i, 0, 0, 0); const a = Math.random() * 6.28; v[i * 4] = Math.cos(a) * 0.25; v[i * 4 + 1] = 0.8 + Math.random() * 1.2; v[i * 4 + 2] = Math.sin(a) * 0.25; continue; }
        v[i * 4 + 1]! -= 1.2 * st;
        pos.setXYZ(i, pos.getX(i) + v[i * 4]! * st, pos.getY(i) + v[i * 4 + 1]! * st, pos.getZ(i) + v[i * 4 + 2]! * st);
      }
      pos.needsUpdate = true;
    }
  }

  private miningNow(f: TransportFrame) {
    const m = f.buildings.find((b) => b.kind === "mine");
    if (!m) return false;
    for (const v of f.agents.values()) {
      if (v.info.job !== "miner" || !v.st || v.st.inside || v.st.activity !== "working") continue;
      if (Math.abs(v.x - m.x - m.w / 2) < 5 && Math.abs(v.y - m.y - m.h / 2) < 5) return true;
    }
    return false;
  }

  // ------------------------------------------------------------ floating site labels
  private updateLabels(f: TransportFrame) {
    const show = f.camDist > 15;
    const seen = new Set<string>();
    for (const b of f.buildings) {
      if (b.kind !== "mine" && b.kind !== "kiln" && b.kind !== "smelter") continue;
      seen.add(b.id);
      let L = this.labels.get(b.id);
      if (!L) {
        const el = document.createElement("div");
        el.className = "tr-site";
        el.title = T.site.title;
        const id = b.id;
        el.addEventListener("pointerdown", (e) => { e.stopPropagation(); this.onSiteClick(id); });
        this.host.appendChild(el);
        L = { el, key: "", vis: true };
        this.labels.set(b.id, L);
      }
      const cx = b.x + b.w / 2, cz = b.y + b.h / 2;
      const lift = b.kind === "mine" ? 2.25 : b.kind === "kiln" ? 1.75 : 1.35;
      this.v.set(cx, this.heightAt(cx, cz) + lift, cz).project(f.cam);
      const inView = this.v.z < 1 && Math.abs(this.v.x) < 1.05 && Math.abs(this.v.y) < 1.05;
      const vis = show && inView;
      if (vis !== L.vis) { L.vis = vis; L.el.style.display = vis ? "" : "none"; }
      if (!vis) continue;
      const sm = f.smithy;
      const icon = b.kind === "mine" ? "⛏" : b.kind === "kiln" ? "♨" : "🔥";
      const name = b.kind === "mine" ? T.site.mine : b.kind === "kiln" ? T.site.kiln : T.site.smelter;
      const st = b.kind === "kiln" ? (sm?.meiler?.phase === "brennt" ? T.site.smoulders : sm?.meiler?.phase === "kuehlt" ? T.site.cools : T.site.stacking)
        : b.kind === "smelter" ? (sm?.smelting ? T.site.glows : "") : (SITE_ENV.mining ? T.site.running : "");
      const key = `${icon}|${name}|${st}`;
      if (key !== L.key) { L.key = key; L.el.innerHTML = `<span class="i">${icon}</span>${name}${st ? ` <span class="s">${st}</span>` : ""}`; L.el.classList.toggle("hot", st === T.site.glows || st === T.site.smoulders); }
      const x = (this.v.x * 0.5 + 0.5) * f.w, y = (-this.v.y * 0.5 + 0.5) * f.h;
      L.el.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) scale(${f.camDist > 45 ? 0.9 : 1})`;
    }
    for (const [id, L] of this.labels) if (!seen.has(id)) { L.el.remove(); this.labels.delete(id); }
  }
}
