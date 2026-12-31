// [Development] 3D effects of server/entwicklung.ts (driven by Stats.entw.fx):
//   • stone paths: road tiles around the village centre get instanced flat paving stones
//   • lanterns: lantern posts along the paved streets; glowing heads + a small pool of point lights at night
//   • town wall: a ring wall with towers and gates around the town (low and unfinished while it is built)
//   • market place: market stalls with coloured awnings around the plaza
//   • caravan: covered wagons next to the market while traders are in the village
// Static parts are rebuilt only when their key changes (cheap per frame).
import { KIT } from "./animals.ts";
import * as THREE from "three";
import { tiled } from "./tiles.ts"; // [Performance]
/** the underside of a paving stone is never seen */
const noBottom = (g: THREE.CylinderGeometry) => { const b = g.groups[2]!; g.setIndex([...(g.index!.array as Uint16Array)].slice(0, b.start)); g.clearGroups(); return g; };
import type { Building, EntwView, WorldMap } from "../../shared/protocol.ts";
import { Deco, R_FLAG, flagU } from "./models/civic.ts"; // [Visuals2] village flags on the market place

const LIGHTS = 4;

function haloTex(): THREE.Texture {
  const c = document.createElement("canvas"); c.width = c.height = 64;
  const x = c.getContext("2d")!;
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "rgba(255,220,150,1)"); g.addColorStop(0.35, "rgba(255,180,90,.45)"); g.addColorStop(1, "rgba(255,160,60,0)");
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
const hash = (x: number, y: number) => { const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return h - Math.floor(h); };

export class EntwFx {
  private g = new THREE.Group();
  private parts: Record<string, { key: string; obj?: THREE.Object3D }> = {};
  private lanternHeads: THREE.Vector3[] = [];
  private headMat = new THREE.MeshStandardMaterial({ color: 0x40362a, emissive: 0xffb050, emissiveIntensity: 0 });
  private lights: THREE.PointLight[] = []; private tint = 0;
  private halos?: THREE.InstancedMesh;
  private tex = haloTex();

  constructor(scene: THREE.Scene, private heightAt: (x: number, z: number) => number) {
    this.g.name = "entwFx";
    for (let i = 0; i < LIGHTS; i++) { const l = new THREE.PointLight(0xffb45a, 0, 6, 1.6); this.lights.push(l); this.g.add(l); }
    scene.add(this.g);
  }

  private roadMap?: WorldMap; private roadAt = -9; private roadN = 0;
  private part(name: string, key: string, make: () => THREE.Object3D | undefined) {
    const p = (this.parts[name] ??= { key: "" });
    if (p.key === key) return;
    if (p.obj) { this.g.remove(p.obj); p.obj.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose?.(); }); }
    p.key = key;
    p.obj = make();
    if (p.obj) { p.obj.traverse((o) => { o.userData.dramaFx = true; }); this.g.add(p.obj); }
  }

  update(map: WorldMap | undefined, buildings: Building[], v: EntwView | undefined, night: number, t: number, /** [Gas light] share of the lamps that burn gas */ gas = 0) {
    const fx = v?.fx;
    flagU.uFlagT.value = t; // [Visuals2] wind clock of the civic flags
    if (!map || !fx) { this.g.visible = false; return; }
    this.g.visible = true;
    const ck = `${fx.cx},${fx.cy},${fx.R}`;
    if (map !== this.roadMap || t - this.roadAt > 2) { this.roadMap = map; this.roadAt = t; this.roadN = map.terrain.reduce((n, x) => n + (x === "road" || x === "plaza" ? 1 : 0), 0); } const roadN = this.roadN; // [Performance] not in every frame
    this.part("paved", fx.paved ? `${ck}|${roadN}` : "", () => (fx.paved ? this.paving(map, fx.cx, fx.cy, fx.R + 3) : undefined));
    const has = fx.lanterns || gas > 0; this.part("lanterns", has ? `${ck}|${roadN}` : "", () => (has ? this.lanterns(map, fx.cx, fx.cy, fx.R + 1) : undefined));
    this.part("wall", fx.wall ? `${ck}|${fx.wallDone}|${roadN}` : "", () => (fx.wall ? this.wall(map, fx.cx, fx.cy, fx.R, fx.wallDone) : undefined));
    const plaza = buildings.find((b) => b.kind === "market");
    this.part("market", fx.market && plaza ? `${plaza.id}|${roadN}` : "", () => (fx.market ? this.stalls(map, fx.cx, fx.cy) : undefined));
    this.part("wagons", fx.wagons && plaza ? `${fx.wagons}|${plaza.id}` : "", () => (fx.wagons && plaza ? this.wagons(plaza, fx.wagons) : undefined));
    // lantern glow at night: heads emit, a few real lights near the camera-independent centre
    const glow = Math.max(0, Math.min(1, (night - 0.25) * 2));
    const lit = Math.max(fx.lanterns ? fx.lit ?? 1 : 0, gas), G = 1 + gas * 0.7; { const c = gas > 0.3 ? 0xf4f2c4 : 0xffb050; if (this.tint !== c) { this.tint = c; this.headMat.emissive.setHex(c); for (const l of this.lights) { l.color.setHex(gas > 0.3 ? 0xfff0c0 : 0xffb45a); l.distance = gas > 0.3 ? 9 : 6; } } } // [Gas light] the same posts, brighter and whiter
    // [Money] without upkeep the tallow runs out: fewer lanterns burn
    this.headMat.emissiveIntensity = has ? glow * 2.2 * lit * G : 0;
    if (this.halos) { (this.halos.material as THREE.MeshBasicMaterial).opacity = has ? Math.min(1, glow * 0.7 * lit * G) : 0; this.halos.visible = has && glow > 0.02; }
    for (let i = 0; i < LIGHTS; i++) {
      const l = this.lights[i]!, h = has ? this.lanternHeads[Math.floor((i / LIGHTS) * this.lanternHeads.length)] : undefined;
      if (!h || glow <= 0) { l.intensity = 0; continue; }
      l.position.copy(h);
      l.intensity = (i / LIGHTS < lit ? 2.2 * G : 0) * glow * (0.9 + Math.sin(t * 7 + i * 1.7) * 0.06);
    }
  }

  // ------------------------------------------------------------ stone paths
  private paving(map: WorldMap, cx: number, cy: number, R: number) {
    const W = map.width, H = map.height;
    const tiles: [number, number][] = [];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const tt = map.terrain[y * W + x];
      if (tt !== "road") continue; // the plaza is already cobbled
      if (Math.hypot(x + 0.5 - cx, y + 0.5 - cy) > R) continue;
      tiles.push([x, y]);
    }
    if (!tiles.length) return undefined;
    // [Visuals2] 4×4 small, darker, slightly domed setts with joints (the old 3×3 light slabs read as loose plates)
    const per = 16;
    const geo = noBottom(new THREE.CylinderGeometry(0.128, 0.138, 0.028, 6));
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 });
    const im = new THREE.InstancedMesh(geo, mat, tiles.length * per);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), col = new THREE.Color(), up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), sc = new THREE.Vector3();
    let i = 0;
    for (const [x, y] of tiles) for (let k = 0; k < per; k++) {
      const row = Math.floor(k / 4), off = row % 2 ? 0.06 : -0.02;
      const px = x + 0.125 + (k % 4) * 0.25 + off + (hash(x, y + k) - 0.5) * 0.03, pz = y + 0.125 + row * 0.25 + (hash(y, x + k) - 0.5) * 0.03;
      q.setFromAxisAngle(up, hash(x + k, y) * 1.05);
      m.compose(v.set(px, this.heightAt(px, pz) + 0.006, pz), q, sc.set(1 + (hash(k, x) - 0.5) * 0.25, 1, 1 + (hash(y, k) - 0.5) * 0.25));
      im.setMatrixAt(i, m);
      const g = 0.12 + hash(x * 3 + k, y * 5) * 0.09;
      col.setRGB(g * 1.08, g, g * 0.88);
      im.setColorAt(i, col);
      i++;
    }
    im.receiveShadow = true;
    im.instanceMatrix.needsUpdate = true;
    return tiled(im);
  }

  // ------------------------------------------------------------ lanterns
  private lanterns(map: WorldMap, cx: number, cy: number, R: number) {
    const W = map.width, H = map.height, T = map.terrain;
    const spots: [number, number][] = [];
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      if (T[y * W + x] !== "road" || (x * 7 + y * 3) % 5 !== 0) continue;
      if (Math.hypot(x + 0.5 - cx, y + 0.5 - cy) > R) continue;
      // next to the road, on a non-road tile
      const side = [[1, 0], [-1, 0], [0, 1], [0, -1]].find(([dx, dy]) => { const t2 = T[(y + dy!) * W + x + dx!]; return t2 !== "road" && t2 !== "water" && t2 !== "plaza"; });
      if (!side) continue;
      if (spots.some(([sx, sy]) => Math.abs(sx - x) + Math.abs(sy - y) < 3)) continue;
      spots.push([x + 0.5 + side[0]! * 0.45, y + 0.5 + side[1]! * 0.45]);
      if (spots.length >= 60) break;
    }
    const grp = new THREE.Group();
    const post = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.018, 0.024, 0.62, 6), new THREE.MeshStandardMaterial({ color: 0x3a2a1c, roughness: 0.9 }), spots.length);
    const head = new THREE.InstancedMesh(new THREE.BoxGeometry(0.07, 0.09, 0.07), this.headMat, spots.length);
    const halo = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.5, 0.5), new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }), spots.length);
    const m = new THREE.Matrix4();
    this.lanternHeads = [];
    spots.forEach(([x, z], i) => {
      const y = this.heightAt(x, z);
      m.makeTranslation(x, y + 0.31, z); post.setMatrixAt(i, m);
      m.makeTranslation(x, y + 0.66, z); head.setMatrixAt(i, m);
      m.makeRotationX(-Math.PI / 2).setPosition(x, y + 0.02, z); halo.setMatrixAt(i, m); // pool of light on the ground
      this.lanternHeads.push(new THREE.Vector3(x, y + 0.7, z));
    });
    post.castShadow = true;
    this.halos = halo;
    grp.add(post, head, halo);
    return grp;
  }

  // ------------------------------------------------------------ town wall
  private wall(map: WorldMap, cx: number, cy: number, R: number, done: boolean) {
    const W = map.width, H = map.height, T = map.terrain;
    const N = Math.max(48, Math.round(R * 2 * Math.PI / 0.7));
    const h = done ? 0.62 : 0.28;
    const stone = new THREE.MeshStandardMaterial({ color: 0xa89c88, roughness: 0.95 });
    const seg: THREE.Matrix4[] = [], merlons: THREE.Matrix4[] = [], towers: THREE.Matrix4[] = [], roofs: THREE.Matrix4[] = [];
    const q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < N; i++) {
      const a0 = (i / N) * Math.PI * 2, a1 = ((i + 1) / N) * Math.PI * 2;
      const x0 = cx + Math.cos(a0) * R, z0 = cy + Math.sin(a0) * R, x1 = cx + Math.cos(a1) * R, z1 = cy + Math.sin(a1) * R;
      const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
      const tx = Math.floor(mx), tz = Math.floor(mz);
      if (tx < 0 || tz < 0 || tx >= W || tz >= H) continue;
      const tt = T[tz * W + tx];
      if (tt === "water") continue;
      const len = Math.hypot(x1 - x0, z1 - z0) + 0.03;
      const yaw = -Math.atan2(z1 - z0, x1 - x0);
      q.setFromAxisAngle(up, yaw);
      const y = this.heightAt(mx, mz);
      if (tt === "road") { // gate: two towers either side, no wall
        if (i % 2 === 0) towers.push(new THREE.Matrix4().compose(new THREE.Vector3(mx, y + h * 0.75, mz), q, new THREE.Vector3(1, done ? 1.5 : 0.7, 1)));
        continue;
      }
      seg.push(new THREE.Matrix4().compose(new THREE.Vector3(mx, y + h / 2 - 0.05, mz), q, new THREE.Vector3(len, h + 0.1, 0.18)));
      if (done) for (const f of [-0.25, 0.25]) merlons.push(new THREE.Matrix4().compose(new THREE.Vector3(mx + Math.cos(-yaw) * f * len, y + h + 0.06, mz + Math.sin(-yaw) * f * len), q, new THREE.Vector3(0.14, 0.12, 0.2)));
      if (done && i % 12 === 0) {
        towers.push(new THREE.Matrix4().compose(new THREE.Vector3(mx, y + 0.5, mz), q, new THREE.Vector3(1, 1.4, 1)));
        roofs.push(new THREE.Matrix4().compose(new THREE.Vector3(mx, y + 1.22, mz), q, new THREE.Vector3(1, 1, 1)));
      }
    }
    const grp = new THREE.Group();
    const mk = (geo: THREE.BufferGeometry, mat: THREE.Material, list: THREE.Matrix4[]) => {
      if (!list.length) return;
      const im = new THREE.InstancedMesh(geo, mat, list.length);
      list.forEach((m, i) => im.setMatrixAt(i, m));
      im.castShadow = true; im.receiveShadow = true;
      grp.add(im);
    };
    mk(new THREE.BoxGeometry(1, 1, 1), stone, seg);
    mk(new THREE.BoxGeometry(1, 1, 1), stone, merlons);
    mk(new THREE.CylinderGeometry(0.28, 0.32, 0.72, 10), stone, towers);
    mk(new THREE.ConeGeometry(0.36, 0.45, 10), new THREE.MeshStandardMaterial({ color: 0x8a3e2a, roughness: 0.8 }), roofs);
    if (!done) { // scaffolding poles at a few spots
      const poles: THREE.Matrix4[] = [];
      for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2; const x = cx + Math.cos(a) * (R + 0.2), z = cy + Math.sin(a) * (R + 0.2); poles.push(new THREE.Matrix4().makeTranslation(x, this.heightAt(x, z) + 0.35, z)); }
      mk(new THREE.CylinderGeometry(0.015, 0.02, 0.7, 5), new THREE.MeshStandardMaterial({ color: 0x9a7a50 }), poles);
    }
    return grp;
  }

  // ------------------------------------------------------------ market place
  private stalls(map: WorldMap, cx: number, cy: number) {
    const W = map.width, T = map.terrain;
    const plaza: [number, number][] = [];
    for (let y = 0; y < map.height; y++) for (let x = 0; x < W; x++) if (T[y * W + x] === "plaza") plaza.push([x, y]);
    const ring = plaza.filter(([x, y]) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => T[(y + dy!) * W + x + dx!] !== "plaza"));
    const pick = ring.length ? ring : plaza;
    const grp = new THREE.Group();
    const AW = [0xc84a3a, 0xe0c050, 0x4a7ac0, 0x6aa050, 0xe8e0d0, 0xb05aa0];
    const wood = new THREE.MeshStandardMaterial({ color: 0x6a4a2e, roughness: 0.9 });
    const n = Math.min(8, pick.length);
    for (let i = 0; i < n; i++) {
      const [x, y] = pick[Math.floor((i / n) * pick.length)]!;
      const px = x + 0.5, pz = y + 0.5, gy = this.heightAt(px, pz);
      const s = new THREE.Group();
      s.position.set(px, gy, pz);
      s.rotation.y = Math.atan2(cx - px, cy - pz);
      const table = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.05, 0.28), wood); table.position.y = 0.26; s.add(table);
      for (const sx of [-0.23, 0.23]) for (const sz of [-0.12, 0.12]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.55, 0.025), wood); p.position.set(sx, 0.275, sz); s.add(p); }
      const aw = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.02, 0.36), new THREE.MeshStandardMaterial({ color: AW[i % AW.length], roughness: 0.85 }));
      aw.position.set(0, 0.56, 0.02); aw.rotation.x = 0.2; s.add(aw);
      for (let k = 0; k < 3; k++) { const g = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 5), new THREE.MeshStandardMaterial({ color: [0xd8a040, 0xa04030, 0x8aa050][(i + k) % 3] })); g.position.set(-0.15 + k * 0.15, 0.31, 0); s.add(g); }
      s.traverse((o) => { o.castShadow = true; });
      grp.add(s);
    }
    // [Visuals2] two tall poles with the village flag (red/gold, village coat of arms) at opposite sides of the market place
    if (pick.length >= 2) {
      const deco = new Deco();
      const poleMat = new THREE.MeshStandardMaterial({ color: 0x5a3e28, roughness: 0.85 }), gold = new THREE.MeshStandardMaterial({ color: 0xdcb44a, metalness: 0.8, roughness: 0.35 });
      for (const k of [0, Math.floor(pick.length / 2)]) {
        const [x, y] = pick[k]!;
        const px = x + 0.5 + (cx - x - 0.5) * 0.25, pz = y + 0.5 + (cy - y - 0.5) * 0.25, gy = this.heightAt(px, pz), h = 2.1;
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.026, h, 6), poleMat); pole.position.set(px, gy + h / 2, pz); pole.castShadow = true; grp.add(pole);
        const ball = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), gold); ball.position.set(px, gy + h + 0.02, pz); grp.add(ball);
        deco.cloth(R_FLAG, 0.54, 0.36, new THREE.Matrix4().makeRotationY(0.4 + k).setPosition(px, gy + h - 0.03, pz), 0.08, k);
      }
      for (const o of deco.build()) grp.add(o);
    }
    return grp;
  }

  // ------------------------------------------------------------ caravan
  private wagons(market: Building, n: number) {
    const grp = new THREE.Group();
    const wood = new THREE.MeshStandardMaterial({ color: 0x6a4a2e, roughness: 0.9 });
    const canvas = new THREE.MeshStandardMaterial({ color: 0xe8dcc0, roughness: 0.95, side: THREE.DoubleSide });
    const horse = new THREE.MeshStandardMaterial({ color: 0x9a6a44, roughness: 0.9, vertexColors: true }), pony = KIT.horse(); // the same horse as everywhere (animals.ts), standing
    const d = market.door;
    for (let i = 0; i < n; i++) {
      const a = (i / Math.max(1, n)) * Math.PI * 0.9 - 0.4;
      const x = d.x + 0.5 + Math.cos(a) * 1.6, z = d.y + 0.5 + Math.sin(a) * 1.6 + 0.6;
      const w = new THREE.Group();
      w.position.set(x, this.heightAt(x, z), z);
      w.rotation.y = a + Math.PI / 2;
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.14, 0.7), wood); body.position.y = 0.2; w.add(body);
      const top = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.68, 12, 1, true, -Math.PI / 2, Math.PI), canvas);
      top.rotation.x = Math.PI / 2; top.rotation.y = Math.PI / 2; top.position.y = 0.27; w.add(top);
      for (const sx of [-0.22, 0.22]) for (const sz of [-0.24, 0.24]) {
        const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.03, 12), wood);
        wh.rotation.z = Math.PI / 2; wh.position.set(sx, 0.11, sz); w.add(wh);
      }
      const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.4), wood); shaft.position.set(0, 0.15, 0.55); w.add(shaft);
      const hb = new THREE.Mesh(pony, horse); hb.position.z = 0.92; hb.scale.setScalar(0.8); w.add(hb);
      w.traverse((o) => { o.castShadow = true; });
      grp.add(w);
    }
    return grp;
  }
}
