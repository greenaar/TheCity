// [Money] 3D effects of server/geld.ts (driven by Stats.geld.fx and Stats.entw.fx):
//   • Decay: worn council buildings get rubble, fallen planks and dark moss stains around them; a decayed town wall loses
//     stones (rubble along the ring), worn paving shows grass tufts and holes (dark lanterns: see entw3d.ts, fx.lit)
//   • endowments: monument (statue on a plinth), figure fountain, rose window on the church (glows at night), bell in the belfry,
//     town hall clock
//   • festivals: bunting across the plaza and a ribbon pole while a festival paid by the treasury is on
//   • billeting: tents of the lord's men next to the inn
// Static parts are rebuilt only when their key changes.
import * as THREE from "three";
import type { Building, EntwView, GeldView, WorldMap } from "../../shared/protocol.ts";
import { melt } from "./bits.ts";
import { rathausClockSpot } from "./models/entw.ts"; // [Visuals2]

const hash = (x: number, y: number) => { const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return h - Math.floor(h); };
function doorRot(b: Building): number {
  const d = b.door;
  if (d.y >= b.y + b.h) return 0;
  if (d.y < b.y) return Math.PI;
  if (d.x >= b.x + b.w) return Math.PI / 2;
  if (d.x < b.x) return -Math.PI / 2;
  return 0;
}

export class GeldFx {
  private g = new THREE.Group();
  private parts: Record<string, { key: string; obj?: THREE.Object3D }> = {};
  private glassMat = new THREE.MeshStandardMaterial({ color: 0x6a3a8a, emissive: 0xffa040, emissiveIntensity: 0.2, roughness: 0.3 });
  private flags: THREE.Object3D[] = [];

  constructor(scene: THREE.Scene, private heightAt: (x: number, z: number) => number) {
    this.g.name = "geldFx";
    scene.add(this.g);
  }

  private part(name: string, key: string, make: () => THREE.Object3D | undefined) {
    const p = (this.parts[name] ??= { key: "" });
    if (p.key === key) return;
    if (p.obj) { this.g.remove(p.obj); p.obj.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose?.(); }); }
    p.key = key;
    p.obj = make();
    if (p.obj) { p.obj.traverse((o) => { o.userData.dramaFx = true; }); this.g.add(p.obj); }
  }

  update(map: WorldMap | undefined, buildings: Building[], ev: EntwView | undefined, v: GeldView | undefined, night: number, t: number) {
    const fx = v?.fx, efx = ev?.fx;
    if (!map || !fx) { this.g.visible = false; return; }
    this.g.visible = true;
    const cx = efx?.cx ?? map.width / 2, cy = efx?.cy ?? map.height / 2, R = efx?.R ?? 14;
    // decay: bucket the condition so the scene is rebuilt only on visible changes
    const worn = Object.entries(fx.wear).map(([id, c]) => [id, c < 0.3 ? 2 : c < 0.6 ? 1 : 0] as const).filter(([, l]) => l > 0);
    const wkey = worn.map(([id, l]) => `${id}:${l}`).join(",");
    this.part("wear", wkey ? `${wkey}|${buildings.length}|${cx},${cy},${R}` : "", () => (wkey ? melt(this.wear(map, buildings, worn, cx, cy, R)) : undefined));
    this.part("stift", fx.stift.length ? `${fx.stift.join(",")}|${buildings.length}|${cx},${cy}` : "", () => (fx.stift.length ? melt(this.stift(buildings, fx.stift, cx, cy)) : undefined));
    this.part("fest", fx.fest ? `${fx.fest}|${cx},${cy}` : "", () => (fx.fest ? this.bunting(map, cx, cy) : undefined));
    const inn = buildings.find((b) => b.kind === "tavern");
    this.part("tents", fx.soldiers && inn ? `${Math.min(4, Math.ceil(fx.soldiers / 2))}|${inn.id}` : "", () => (fx.soldiers && inn ? melt(this.tents(inn, Math.min(4, Math.ceil(fx.soldiers / 2)))) : undefined));
    const glow = Math.max(0, Math.min(1, (night - 0.2) * 2));
    this.glassMat.emissiveIntensity = 0.15 + glow * 1.6;
    for (let i = 0; i < this.flags.length; i++) { const f = this.flags[i]!; f.rotation.x = Math.sin(t * 3 + i * 0.7) * 0.25; }
  }

  // ------------------------------------------------------------ Decay
  private wear(map: WorldMap, buildings: Building[], worn: (readonly [string, number])[], cx: number, cy: number, R: number) {
    const grp = new THREE.Group();
    const stone = new THREE.MeshStandardMaterial({ color: 0x8a8275, roughness: 1 });
    const plank = new THREE.MeshStandardMaterial({ color: 0x5a4430, roughness: 1 });
    const moss = new THREE.MeshStandardMaterial({ color: 0x2e3a22, roughness: 1, transparent: true, opacity: 0.55, depthWrite: false });
    const grass = new THREE.MeshStandardMaterial({ color: 0x5f7a38, roughness: 1 });
    const rock = new THREE.DodecahedronGeometry(0.07, 0), board = new THREE.BoxGeometry(0.45, 0.025, 0.07), patch = new THREE.CircleGeometry(0.28, 8), tuft = new THREE.ConeGeometry(0.05, 0.12, 4);
    const pile = (x: number, z: number, n: number, seed: number) => {
      for (let k = 0; k < n; k++) {
        const a = hash(seed, k) * Math.PI * 2, r = hash(k, seed) * 0.35;
        const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
        const m = new THREE.Mesh(rock, stone); m.position.set(px, this.heightAt(px, pz) + 0.03, pz); m.rotation.set(a, a * 2, 0); m.scale.setScalar(0.7 + hash(seed + k, 3) * 0.9); m.castShadow = true; grp.add(m);
      }
    };
    for (const [id, lvl] of worn) {
      const b = buildings.find((x) => x.id === `bEntw_${id}`);
      if (b) {
        const n = lvl === 2 ? 7 : 4;
        for (let k = 0; k < n; k++) {
          const side = k % 4, f = hash(b.x + k, b.y - k);
          const px = side < 2 ? b.x + f * b.w : side === 2 ? b.x - 0.15 : b.x + b.w + 0.15, pz = side >= 2 ? b.y + f * b.h : side === 0 ? b.y - 0.15 : b.y + b.h + 0.15;
          if (k % 2 === 0) pile(px, pz, 3 + lvl, b.x * 31 + k);
          else { const m = new THREE.Mesh(board, plank); m.position.set(px, this.heightAt(px, pz) + 0.03, pz); m.rotation.set(0.15, f * 3, 0.25); m.castShadow = true; grp.add(m); }
          const ms = new THREE.Mesh(patch, moss); ms.rotation.x = -Math.PI / 2; ms.position.set(px + 0.1, this.heightAt(px, pz) + 0.015, pz - 0.1); grp.add(ms);
        }
        continue;
      }
      if (id === "stadtmauer") {
        const n = lvl === 2 ? 16 : 8;
        for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2 + hash(k, 7) * 0.3; const px = cx + Math.cos(a) * (R + 0.6), pz = cy + Math.sin(a) * (R + 0.6); pile(px, pz, 4 + lvl * 2, k * 13); }
      } else if (id === "steinwege") {
        const W = map.width;
        let n = 0;
        for (let y = 0; y < map.height && n < (lvl === 2 ? 70 : 35); y++) for (let x = 0; x < W && n < (lvl === 2 ? 70 : 35); x++) {
          if (map.terrain[y * W + x] !== "road" || Math.hypot(x - cx, y - cy) > R + 3 || hash(x, y) > 0.25) continue;
          n++;
          const px = x + 0.2 + hash(y, x) * 0.6, pz = y + 0.2 + hash(x + 1, y) * 0.6, gy = this.heightAt(px, pz);
          for (let k = 0; k < 3; k++) { const m = new THREE.Mesh(tuft, grass); m.position.set(px + k * 0.06, gy + 0.05, pz + (k % 2) * 0.05); grp.add(m); }
          const hole = new THREE.Mesh(patch, moss); hole.rotation.x = -Math.PI / 2; hole.scale.setScalar(0.5); hole.position.set(px - 0.1, gy + 0.012, pz + 0.1); grp.add(hole);
        }
      }
    }
    return grp;
  }

  // ------------------------------------------------------------ endowments
  private stift(buildings: Building[], ids: string[], cx: number, cy: number) {
    const grp = new THREE.Group();
    const stone = new THREE.MeshStandardMaterial({ color: 0xc8c0b0, roughness: 0.85 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x8a8070, roughness: 0.9 });
    const bronze = new THREE.MeshStandardMaterial({ color: 0x8a6a3a, roughness: 0.45, metalness: 0.6 });
    const water = new THREE.MeshStandardMaterial({ color: 0x4a7a9a, roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.85 });
    const figure = (mat: THREE.Material, h: number) => {
      const f = new THREE.Group();
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.06 * h, 0.09 * h, 0.42 * h, 8), mat); body.position.y = 0.21 * h; f.add(body);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.055 * h, 10, 8), mat); head.position.y = 0.48 * h; f.add(head);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.035 * h, 0.22 * h, 0.035 * h), mat); arm.position.set(0.08 * h, 0.36 * h, 0.03 * h); arm.rotation.z = -0.9; f.add(arm);
      return f;
    };
    if (ids.includes("denkmal")) {
      const x = cx - 1.6, z = cy - 1.2, gy = this.heightAt(x, z);
      const d = new THREE.Group(); d.position.set(x, gy, z);
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.12, 0.55), dark); base.position.y = 0.06; d.add(base);
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.5, 0.36), stone); plinth.position.y = 0.37; d.add(plinth);
      const st = figure(bronze, 1.5); st.position.y = 0.62; d.add(st);
      d.traverse((o) => { o.castShadow = true; }); grp.add(d);
    }
    if (ids.includes("brunnenfigur")) {
      const x = cx + 1.6, z = cy + 1.3, gy = this.heightAt(x, z);
      const f = new THREE.Group(); f.position.set(x, gy, z);
      const basin = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.55, 0.22, 16, 1, true), stone); basin.position.y = 0.11; f.add(basin);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.04, 6, 20), stone); rim.rotation.x = Math.PI / 2; rim.position.y = 0.22; f.add(rim);
      const w = new THREE.Mesh(new THREE.CircleGeometry(0.48, 18), water); w.rotation.x = -Math.PI / 2; w.position.y = 0.17; f.add(w);
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 0.45, 8), stone); col.position.y = 0.3; f.add(col);
      const st = figure(stone, 0.9); st.position.y = 0.52; f.add(st);
      f.traverse((o) => { o.castShadow = true; }); grp.add(f);
    }
    const church = buildings.find((b) => b.kind === "church");
    const toWorld = (b: Building, lx: number, ly: number, lz: number) => {
      const rot = doorRot(b), bx = b.x + b.w / 2, bz = b.y + b.h / 2;
      return new THREE.Vector3(bx + lx * Math.cos(rot) + lz * Math.sin(rot), this.heightAt(bx, bz) + ly, bz - lx * Math.sin(rot) + lz * Math.cos(rot));
    };
    if (church && ids.includes("kirchenfenster")) {
      // a round rose window on the back gable above the apse
      const rot = doorRot(church);
      const p = toWorld(church, 0, 1.95, -1.77);
      const rose = new THREE.Group(); rose.position.copy(p); rose.rotation.y = rot + Math.PI;
      const disc = new THREE.Mesh(new THREE.CircleGeometry(0.24, 16), this.glassMat); rose.add(disc);
      const frame = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.03, 6, 20), stone); rose.add(frame);
      for (let k = 0; k < 4; k++) { const bar = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.018, 0.02), stone); bar.rotation.z = (k / 4) * Math.PI; bar.position.z = 0.01; rose.add(bar); }
      grp.add(rose);
    }
    if (church && ids.includes("glocke")) {
      const p = toWorld(church, 1.55, 0, 1.0);
      const fr = new THREE.Group(); fr.position.set(p.x, this.heightAt(p.x, p.z), p.z); fr.rotation.y = doorRot(church);
      const wood = new THREE.MeshStandardMaterial({ color: 0x5a4028, roughness: 0.9 });
      for (const sx of [-0.22, 0.22]) { const post = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.8, 0.06), wood); post.position.set(sx, 0.4, 0); fr.add(post); }
      const beam = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.07, 0.08), wood); beam.position.y = 0.8; fr.add(beam);
      const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.15, 0.2, 12, 1, true), bronze); bell.position.y = 0.64; fr.add(bell);
      const top = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), bronze); top.position.y = 0.74; fr.add(top);
      fr.traverse((o) => { o.castShadow = true; }); grp.add(fr);
    }
    const rh = buildings.find((b) => b.kind === "rathaus");
    if (rh && ids.includes("ratsuhr")) {
      const side = Math.abs(Math.sin(doorRot(rh))) > 0.5; // [Visuals2] on the clock tower of the new town hall model
      const spot = rathausClockSpot(side ? rh.h : rh.w, side ? rh.w : rh.h);
      const p = toWorld(rh, 0, spot.y, spot.z);
      const c = new THREE.Group(); c.position.copy(p); c.rotation.y = doorRot(rh); c.scale.setScalar(spot.r / 0.2);
      const face = new THREE.Mesh(new THREE.CircleGeometry(0.2, 20), new THREE.MeshStandardMaterial({ color: 0xf4ecd8, roughness: 0.6 })); c.add(face);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.025, 6, 24), bronze); c.add(ring);
      const h1 = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.12, 0.01), dark); h1.position.set(0, 0.05, 0.01); c.add(h1);
      const h2 = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.02, 0.01), dark); h2.position.set(0.04, 0, 0.012); c.add(h2);
      grp.add(c);
    }
    return grp;
  }

  // ------------------------------------------------------------ Feste
  private bunting(map: WorldMap, cx: number, cy: number) {
    const grp = new THREE.Group();
    this.flags = [];
    const COLS = [0xd04a3a, 0xe8c050, 0x4a7ac0, 0x6aa050, 0xf0e8d8, 0xb05aa0];
    const wood = new THREE.MeshStandardMaterial({ color: 0x6a4a2e, roughness: 0.9 });
    const rope = new THREE.LineBasicMaterial({ color: 0x3a2a1a });
    const poleH = 1.9;
    const pole = (x: number, z: number) => { const gy = this.heightAt(x, z); const m = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, poleH, 6), wood); m.position.set(x, gy + poleH / 2, z); m.castShadow = true; grp.add(m); return new THREE.Vector3(x, gy + poleH - 0.05, z); };
    const centre = pole(cx, cy);
    // ribbon pole in the middle: a wreath and long ribbons
    const wreath = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.04, 6, 14), new THREE.MeshStandardMaterial({ color: 0x4a7a30 })); wreath.rotation.x = Math.PI / 2; wreath.position.copy(centre).add(new THREE.Vector3(0, -0.2, 0)); grp.add(wreath);
    const flagGeo = new THREE.BufferGeometry(); flagGeo.setAttribute("position", new THREE.Float32BufferAttribute([-0.06, 0, 0, 0.06, 0, 0, 0, -0.14, 0], 3)); flagGeo.computeVertexNormals();
    const mats = COLS.map((c) => new THREE.MeshStandardMaterial({ color: c, side: THREE.DoubleSide, roughness: 0.8 }));
    const N = 6, Rr = 3.2;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2 + 0.3;
      const end = pole(cx + Math.cos(a) * Rr, cy + Math.sin(a) * Rr);
      const pts: THREE.Vector3[] = [];
      for (let k = 0; k <= 12; k++) { const f = k / 12; const p = centre.clone().lerp(end, f); p.y -= Math.sin(f * Math.PI) * 0.35; pts.push(p); }
      grp.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), rope));
      for (let k = 1; k < 12; k++) {
        const f = new THREE.Mesh(flagGeo, mats[(i + k) % mats.length]!);
        f.position.copy(pts[k]!); f.rotation.y = -a;
        grp.add(f); this.flags.push(f);
      }
    }
    void map;
    return grp;
  }

  // ------------------------------------------------------------ Billeting
  private tents(inn: Building, n: number) {
    const grp = new THREE.Group();
    const canvas = new THREE.MeshStandardMaterial({ color: 0x8a3030, roughness: 0.95, side: THREE.DoubleSide });
    const wood = new THREE.MeshStandardMaterial({ color: 0x5a4028, roughness: 0.9 });
    for (let i = 0; i < n; i++) {
      const x = inn.x - 0.8 - (i % 2) * 1.0, z = inn.y + 0.4 + Math.floor(i / 2) * 1.0, gy = this.heightAt(x, z);
      const t = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.6, 4, 1, true), canvas); t.position.set(x, gy + 0.3, z); t.rotation.y = Math.PI / 4; t.castShadow = true; grp.add(t);
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.9, 5), wood); p.position.set(x, gy + 0.45, z); grp.add(p);
      const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.11), new THREE.MeshStandardMaterial({ color: 0xe0c040, side: THREE.DoubleSide })); flag.position.set(x + 0.09, gy + 0.85, z); grp.add(flag);
    }
    return grp;
  }
}
