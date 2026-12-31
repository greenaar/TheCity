// [Smithy] small 3D additions for server/smithy.ts:
//  • Charcoal stack at the forest edge: log stack (schichten = stacking), earth dome with smoke (brennt = burning), thin smoke (kuehlt = cooling), glow on fire
//    plus a little charcoal burner's hut of poles
//  • ore mine: timber-framed adit in the rock face, ore heap and a hand cart
//  • anvil sparks at the smithy while a smith is forging
import * as THREE from "three";
import type { Building, SmithyView } from "../../shared/protocol.ts";

const std = (color: number, rough = 0.9) => new THREE.MeshStandardMaterial({ color, roughness: rough });

export class SmithyFx {
  private meiler: THREE.Group | null = null;
  private meilerKey = "";
  private pit: THREE.Group | null = null;
  private pitKey = "";
  private smoke: THREE.Mesh[] = [];
  private glow: THREE.PointLight | null = null;
  private sparks: THREE.Points | null = null;
  private sparkVel: Float32Array | null = null;
  private sparkKey = "";

  constructor(private scene: THREE.Scene, private heightAt: (x: number, z: number) => number) {}

  update(v: SmithyView | undefined, buildings: Building[], t: number, dt: number) {
    this.updateMeiler(v?.meiler, t);
    this.updatePit(v?.pit);
    this.updateSparks(!!v?.forging, buildings, dt);
  }

  private dispose(g: THREE.Object3D) {
    g.removeFromParent();
    g.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh || (o as THREE.Points).isPoints) { m.geometry.dispose(); const mat = m.material; (Array.isArray(mat) ? mat : [mat]).forEach((x) => x.dispose()); } });
  }

  // ------------------------------------------------------------ Charcoal stack
  private updateMeiler(m: SmithyView["meiler"], t: number) {
    const key = m ? `${m.x},${m.y},${m.phase},${m.fire ? 1 : 0},${m.phase === "schichten" ? Math.min(6, Math.floor(m.wood / 10)) : 0}` : "";
    if (key !== this.meilerKey) {
      this.meilerKey = key;
      if (this.meiler) { this.dispose(this.meiler); this.meiler = null; this.smoke = []; this.glow = null; }
      if (m) this.meiler = this.buildMeiler(m);
    }
    if (!this.meiler || !m) return;
    // smoke puffs rise, grow and fade in a loop
    const strong = m.phase === "brennt";
    this.smoke.forEach((p, i) => {
      const n = this.smoke.length;
      const k = ((t * (strong ? 0.22 : 0.12) + i / n) % 1);
      p.position.set(Math.sin(i * 2.3 + t * 0.3) * 0.25 + k * 0.6, 0.9 + k * (strong ? 4.5 : 2.5), Math.cos(i * 1.7) * 0.25 + k * 0.3);
      p.scale.setScalar(0.2 + k * (strong ? 1.4 : 0.8));
      (p.material as THREE.MeshBasicMaterial).opacity = Math.min(1, k * 5) * (1 - k) * (strong ? 0.3 : 0.16);
    });
    if (this.glow) this.glow.intensity = 4 + Math.sin(t * 11) * 1.5 + Math.sin(t * 5.3);
  }

  private buildMeiler(m: NonNullable<SmithyView["meiler"]>): THREE.Group {
    const g = new THREE.Group();
    g.name = "smithy-meiler";
    const cx = m.x + 0.5, cz = m.y + 0.5;
    g.position.set(cx, this.heightAt(cx, cz), cz);
    // flat charcoal ground 
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.45, 0.06, 20), std(0x2c2620));
    plate.position.y = 0.02; plate.receiveShadow = true; g.add(plate);
    if (m.phase === "schichten") {
      // log stack grows with the wood: rings of upright billets around a central pole
      const wood = std(0x8a5d38), cut = std(0xc9a070);
      const rings = Math.max(1, Math.min(6, Math.floor(m.wood / 10)));
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.4, 6), wood); pole.position.y = 0.7; g.add(pole);
      for (let r = 0; r < rings; r++) {
        const rad = 0.15 + r * 0.17, n = 6 + r * 5, hgt = 0.9 - r * 0.1;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2 + r * 0.3;
          const log = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, hgt, 6), i % 3 ? wood : cut);
          log.position.set(Math.cos(a) * rad, hgt / 2 + 0.05, Math.sin(a) * rad);
          log.rotation.set(Math.sin(a) * 0.12, 0, -Math.cos(a) * 0.12);
          log.castShadow = true; g.add(log);
        }
      }
    } else {
      // dome of earth and sods (stack cover)
      const dome = new THREE.Mesh(new THREE.SphereGeometry(1.15, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), std(m.phase === "brennt" ? 0x4a3d2c : 0x3a332a, 1));
      dome.scale.y = 0.75; dome.position.y = 0.03; dome.castShadow = true; dome.receiveShadow = true; g.add(dome);
      // a few sods / patches of grass on the cover
      const sod = std(0x5a6a38, 1);
      for (let i = 0; i < 7; i++) {
        const a = i * 0.9, r = 0.55 + (i % 3) * 0.15;
        const s = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.05, 0.18), sod);
        s.position.set(Math.cos(a) * r, 0.86 * Math.sqrt(Math.max(0, 1 - (r / 1.15) ** 2)) - 0.02, Math.sin(a) * r);
        s.lookAt(Math.cos(a) * r * 2, 0, Math.sin(a) * r * 2); s.rotateX(-Math.PI / 2);
        g.add(s);
      }
      if (m.phase === "brennt" || m.fire) {
        const n = m.phase === "brennt" ? 14 : 6;
        for (let i = 0; i < n; i++) {
          const p = new THREE.Mesh(new THREE.IcosahedronGeometry(0.5, 1), new THREE.MeshBasicMaterial({ color: m.fire ? 0x5a5550 : 0xb8b4aa, transparent: true, opacity: 0.4, depthWrite: false }));
          g.add(p); this.smoke.push(p);
        }
      }
      if (m.fire) {
        this.glow = new THREE.PointLight(0xff6a20, 5, 7, 1.6); this.glow.position.set(0, 1.2, 0); g.add(this.glow);
        const ember = new THREE.Mesh(new THREE.SphereGeometry(0.35, 10, 6), new THREE.MeshBasicMaterial({ color: 0xff7a28 }));
        ember.position.set(0.3, 0.7, 0.2); g.add(ember);
      }
    }
    // [Transport] charcoal burner's hut, wood stacks etc. are part of the "kiln" building now (client/three/models/sites.ts)
    this.scene.add(g);
    return g;
  }

  // ------------------------------------------------------------ ore mine
  private updatePit(p: SmithyView["pit"]) {
    const key = p ? `${p.x},${p.y},${p.mx},${p.my}` : "";
    if (key === this.pitKey) return;
    this.pitKey = key;
    if (this.pit) { this.dispose(this.pit); this.pit = null; }
    if (!p) return;
    const g = new THREE.Group();
    g.name = "smithy-pit";
    const dx = p.mx - p.x, dz = p.my - p.y;
    // the adit opening sits on the boundary between the rock tile and the mouth tile, facing the mouth
    const ex = p.x + 0.5 + dx * 0.45, ez = p.y + 0.5 + dz * 0.45;
    g.position.set(ex, this.heightAt(p.mx + 0.5, p.my + 0.5), ez);
    g.rotation.y = Math.atan2(dx, dz);
    const timber = std(0x6b4a2b);
    for (const sx of [-0.42, 0.42]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.15, 0.12), timber);
      post.position.set(sx, 0.57, 0); post.rotation.z = sx > 0 ? 0.06 : -0.06; post.castShadow = true; g.add(post);
    }
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.14, 0.16), timber); lintel.position.set(0, 1.16, 0); lintel.castShadow = true; g.add(lintel);
    const hole = new THREE.Mesh(new THREE.BoxGeometry(0.82, 1.1, 0.12), new THREE.MeshBasicMaterial({ color: 0x0b0908 })); // a block, not a plane: a plane is gone when seen from behind
    hole.position.set(0, 0.55, -0.12); g.add(hole);
    // rock face around the opening
    const rock = std(0x7a756c, 1);
    for (const [x, y, s] of [[-0.85, 0.5, 0.55], [0.85, 0.45, 0.5], [0, 1.45, 0.6], [-0.6, 1.25, 0.4], [0.62, 1.3, 0.42]] as const) {
      const r = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), rock);
      r.position.set(x, y, -0.35); r.castShadow = true; g.add(r);
    }
    // the hill the adit leads into: closes the back and both sides, and runs out into the ground
    for (const [x, y, z, s, sy, c] of [[0, 0.5, -0.86, 0.78, 1.15, 0x7a756c], [-0.1, 1.05, -0.78, 0.6, 0.9, 0x7f796f], [-0.62, 0.3, -0.8, 0.62, 1, 0x6f6a61], [0.64, 0.32, -0.78, 0.6, 1, 0x827d73], [0.05, 0.16, -1.4, 0.62, 0.75, 0x746f65], [-0.5, 0.06, -1.32, 0.42, 0.7, 0x7d776c], [0.58, 0.06, -1.3, 0.44, 0.7, 0x6c675e]] as const) {
      const r = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), std(c, 1)); r.scale.y = sy; r.position.set(x, y, z); r.rotation.y = x * 3 + z; r.castShadow = r.receiveShadow = true; g.add(r);
    }
    // ore heap (rust-brown)
    const ore = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.38, 8), std(0x7a4a30, 1));
    ore.position.set(-0.95, 0.19, 0.75); ore.castShadow = true; g.add(ore);
    for (let i = 0; i < 5; i++) {
      const c = new THREE.Mesh(new THREE.DodecahedronGeometry(0.07, 0), std(i % 2 ? 0x8a5a38 : 0x5a4436, 1));
      c.position.set(-0.95 + Math.cos(i * 1.3) * 0.45, 0.05, 0.75 + Math.sin(i * 1.3) * 0.4); g.add(c);
    }
    // hand cart (Hunt) with ore
    const cart = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.25, 0.38), std(0x7d5434)); body.position.y = 0.27; body.castShadow = true; cart.add(body);
    const load = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2), std(0x7a4a30, 1)); load.position.y = 0.38; load.scale.set(1.2, 0.6, 0.85); cart.add(load);
    for (const [x, z] of [[-0.17, 0.21], [0.17, 0.21], [-0.17, -0.21], [0.17, -0.21]] as const) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.05, 10), std(0x3a2a1c)); w.rotation.x = Math.PI / 2; w.position.set(x, 0.09, z); cart.add(w);
    }
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.5, 5), timber); handle.rotation.z = Math.PI / 2 - 0.3; handle.position.set(0.45, 0.4, 0); cart.add(handle);
    cart.position.set(0.95, 0, 0.8); cart.rotation.y = 0.4; g.add(cart);
    this.scene.add(g);
    this.pit = g;
  }

  // ------------------------------------------------------------ anvil sparks
  private updateSparks(on: boolean, buildings: Building[], dt: number) {
    const b = buildings.find((x) => x.kind === "smithy");
    const key = b ? `${b.id}:${b.door.x},${b.door.y}` : "";
    if (key !== this.sparkKey) {
      this.sparkKey = key;
      if (this.sparks) { this.dispose(this.sparks); this.sparks = null; }
      if (b) {
        const n = 24;
        const geo = new THREE.BufferGeometry();
        geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
        this.sparkVel = new Float32Array(n * 4);
        for (let i = 0; i < n; i++) this.sparkVel[i * 4 + 3] = Math.random(); // age
        this.sparks = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xffb040, size: 0.07, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending }));
        // just outside the door, where the anvil stands in the open forge
        const ax = b.door.x + 0.5 + (b.door.x < b.x ? 0.3 : b.door.x >= b.x + b.w ? -0.3 : 0.45);
        const az = b.door.y + 0.5 + (b.door.y < b.y ? 0.3 : b.door.y >= b.y + b.h ? -0.3 : 0);
        this.sparks.position.set(ax, this.heightAt(ax, az) + 0.55, az);
        this.sparks.frustumCulled = false;
        this.scene.add(this.sparks);
      }
    }
    if (!this.sparks || !this.sparkVel) return;
    this.sparks.visible = on;
    if (!on) return;
    const pos = this.sparks.geometry.getAttribute("position") as THREE.BufferAttribute;
    const v = this.sparkVel, n = pos.count;
    const step = Math.min(0.05, dt);
    for (let i = 0; i < n; i++) {
      v[i * 4 + 3]! += step * 1.6;
      if (v[i * 4 + 3]! >= 1) { // new burst from the anvil
        v[i * 4 + 3] = Math.random() * 0.3;
        pos.setXYZ(i, 0, 0, 0);
        const a = Math.random() * Math.PI * 2, sp = 0.6 + Math.random() * 1.2;
        v[i * 4] = Math.cos(a) * sp; v[i * 4 + 1] = 1 + Math.random() * 1.5; v[i * 4 + 2] = Math.sin(a) * sp;
        continue;
      }
      v[i * 4 + 1]! -= 5 * step;
      pos.setXYZ(i, pos.getX(i) + v[i * 4]! * step, Math.max(-0.5, pos.getY(i) + v[i * 4 + 1]! * step), pos.getZ(i) + v[i * 4 + 2]! * step);
    }
    pos.needsUpdate = true;
  }
}
