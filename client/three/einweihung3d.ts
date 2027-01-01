// [Visuals2] Inauguration of finished council projects (EntwView.fx.einweihung / fx.fest from server/entwicklung.ts):
//   • garlands: two posts wound with fir green in front of the new building, a fir garland with flowers arching over the
//     door and strings of red/gold/white pennants from the posts to the eaves; they fade over 7 days (pennants drop away,
//     colours bleach), works without a building (stone paths, lanterns, wall …) get them on the plaza
//   • while the inauguration runs (fx.fest.on): flower petals and confetti drifting down over the gathering crowd
//     (the villagers walk there by themselves, server side).
// Garland meshes are rebuilt only when their key changes; the petals are one Points object animated in the shader.
import * as THREE from "three";
import type { Building, EntwView } from "../../shared/protocol.ts";

const PENNANT = [0xb3362a, 0xe8b83c, 0xf4f0e6, 0x3a6ea8, 0x4a8a3a];
const BLD: Record<string, string> = { erfinderhaus: "erfinderhaus", fischteich: "fischteich", muehlteich: "muehlteich", kelterei: "kelterei", weinberg: "weinberg", posthaus: "posthaus", museum: "museum", therme: "therme", musikpavillon: "musikpavillon", faerberei: "faerberei", glashaus: "glashaus", berghuette: "berghuette", kaffeehaus: "kaffeehaus", akademie: "akademie", wetterwarte: "wetterwarte", kutschstation: "kutschstation", alchemie: "alchemie", malstube: "malstube", maschinenhaus: "maschinenhaus", spritzenhaus: "spritzenhaus", taubenhaus: "taubenhaus", bahnhof: "bahnhof", gaswerk: "gaswerk", theater: "theater", kassenhaus: "kassenhaus", telegrafenamt: "telegrafenamt", fotoatelier: "fotoatelier", sportplatz: "sportplatz", kleingarten: "kleingarten", barbierstube: "barbierstube", sendehaus: "sendehaus", garage: "garage", tischlerei: "tischlerei", badestelle: "badestelle", eiskeller: "eiskeller", zahnstube: "zahnstube", flugfeld: "flugfeld", konditorei: "konditorei", stadtpark: "stadtpark", riesenrad: "riesenrad", seilbahn: "seilbahn", backofen: "backofen", uhrturm: "uhrturm", palmenhaus: "palmenhaus", redaktion: "redaktion", dampfersteg: "dampfersteg", tierarztpraxis: "tierarztpraxis", detektei: "detektei", skihuette: "skihuette", teehaus: "teehaus", botanik: "botanik", karawanserei: "karawanserei", windmuehle: "windmuehle", korbmacherei: "korbmacherei", altbauhof: "altbauhof", vermessung: "vermessung", hangbuehne: "hangbuehne", baggerhalle: "baggerhalle", rohrpost: "rohrpost", schokofabrik: "schokofabrik", fundbuero: "fundbuero", wasserturm: "wasserturm", springbrunnen: "springbrunnen", irrgarten: "irrgarten", kinderstube: "kinderstube", signalturm: "signalturm", kaufhaus: "kaufhaus", sternwarte: "sternwarte", kaeserei: "kaeserei", seifensiederei: "seifensiederei", saline: "saline", papiermuehle: "papiermuehle", glockengiesserei: "glockengiesserei", spielzeug: "spielzeug", fernsprechamt: "fernsprechamt", kino: "kino", remise: "remise", imkerei: "imkerei", zoo: "zoo", hotel: "hotel", schulhaus: "schulhaus", kornhaus: "kornhaus", gerberei: "gerberei", wassermuehle: "wassermuehle", badehaus: "badehaus", buecherei: "buecherei", spital: "spital", rathaus: "rathaus", saegewerk: "saegewerk", wassersaege: "saegewerk", gattersaege: "saegewerk", forsthaus: "forsthaus", baumschule: "forsthaus", anleger: "anleger", kahn: "anleger", obstgarten: "obstgarten", toepferei: "toepferei", kloster: "kloster", waschhaus: "waschhaus", brauhaus: "brauhaus", wirtskueche: "tavern", hafen: "hafen", leuchtturm: "leuchtturm", tiefschacht: "mine", pumpwerk: "mine", gildenbank: "bankhaus", druckerei: "druckerei", dom: "dom", hochschule: "hochschule", kraeutergarten: "kraeutergarten" };
const hash = (x: number) => { const h = Math.sin(x * 127.1 + 311.7) * 43758.5453; return h - Math.floor(h); };

export class EinweihungFx {
  private g = new THREE.Group();
  private parts = new Map<string, { key: string; obj: THREE.Object3D }>();
  private mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide });
  private petals: THREE.Points;
  private petalU = { uT: { value: 0 }, uA: { value: 0 } };

  constructor(scene: THREE.Scene, private heightAt: (x: number, z: number) => number) {
    this.g.name = "einweihungFx";
    scene.add(this.g);
    // petals: fixed random seeds, the vertex shader lets them fall and drift in a 6 × 6 column around the spot
    const n = 700, pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
    const c = new THREE.Color();
    for (let i = 0; i < n; i++) {
      pos[i * 3] = (hash(i) - 0.5) * 5; pos[i * 3 + 1] = hash(i + 0.5) * 3; pos[i * 3 + 2] = (hash(i + 0.25) - 0.5) * 5;
      c.set([0xf2a0b8, 0xffffff, 0xf0d040, 0xd83a3a, 0xa8d8f0, 0xf4c0d0][i % 6]!);
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
    const pm = new THREE.ShaderMaterial({
      uniforms: this.petalU, transparent: true, depthWrite: false, vertexColors: true,
      vertexShader: `uniform float uT; varying vec3 vC; varying float vR;
        void main() {
          vec3 p = position;
          float ph = p.y;
          p.y = 3.0 - mod( ph + uT * 0.35, 3.0 );
          p.x += sin( uT * 1.3 + ph * 4.0 ) * 0.25; p.z += cos( uT * 1.1 + ph * 3.0 ) * 0.25;
          vec4 mv = modelViewMatrix * vec4( p, 1.0 );
          gl_Position = projectionMatrix * mv;
          gl_PointSize = 70.0 / -mv.z;
          vC = color; vR = ph * 17.0 + uT * 3.0;
        }`,
      fragmentShader: `uniform float uA; varying vec3 vC; varying float vR;
        void main() {
          vec2 q = gl_PointCoord - 0.5;
          float c = cos( vR ), s = sin( vR );
          q = vec2( c * q.x - s * q.y, s * q.x + c * q.y );
          if ( abs( q.x ) > 0.45 || abs( q.y ) > 0.22 ) discard; // little turning flakes
          gl_FragColor = vec4( vC, uA );
        }`,
    });
    this.petals = new THREE.Points(geo, pm);
    this.petals.frustumCulled = false;
    this.petals.visible = false;
    this.petals.userData.dramaFx = true;
    this.g.add(this.petals);
  }

  update(buildings: Building[], v: EntwView | undefined, t: number) {
    const fx = v?.fx;
    // works without a building (stone paths, lanterns, wall, bridge …) share one set of garlands on the plaza
    const list: { id: string; days: number }[] = [];
    let plaza = Infinity;
    for (const e of fx?.einweihung ?? []) { if (e.id === "felder") continue; if (BLD[e.id]) list.push(e); else plaza = Math.min(plaza, e.days); }
    if (plaza < Infinity) list.push({ id: "plaza", days: plaza });
    const seen = new Set<string>();
    for (const e of list) {
      const b = BLD[e.id] ? buildings.find((x) => x.kind === BLD[e.id] && x.construction === undefined) : undefined;
      if (BLD[e.id] && !b) continue;
      const stage = Math.min(7, Math.floor(e.days * 2) / 2);
      const key = `${b ? `${b.id}|${b.x},${b.y}` : `${fx!.cx},${fx!.cy}`}|${stage}`;
      seen.add(e.id);
      const p = this.parts.get(e.id);
      if (p?.key === key) continue;
      if (p) { this.g.remove(p.obj); p.obj.traverse((o) => (o as THREE.Mesh).geometry?.dispose()); }
      const obj = b ? this.atBuilding(b, stage) : this.atPlaza(fx!.cx, fx!.cy, stage, e.id);
      obj.traverse((o) => { o.userData.dramaFx = true; if ((o as THREE.Mesh).isMesh) o.castShadow = true; });
      this.g.add(obj);
      this.parts.set(e.id, { key, obj });
    }
    for (const [id, p] of this.parts) if (!seen.has(id)) { this.g.remove(p.obj); p.obj.traverse((o) => (o as THREE.Mesh).geometry?.dispose()); this.parts.delete(id); }
    // petals over the running inauguration
    const f = fx?.fest;
    const target = f?.on ? 1 : 0;
    const a = this.petalU.uA.value;
    this.petalU.uA.value = a + (target - a) * 0.03;
    this.petals.visible = this.petalU.uA.value > 0.02;
    if (f) this.petals.position.set(f.x + 0.5, this.heightAt(f.x + 0.5, f.y + 0.5) + 0.1, f.y + 0.5);
    this.petalU.uT.value = t;
  }

  // ------------------------------------------------------------ geometry
  private add(pos: number[], col: number[], geo: THREE.BufferGeometry, color: number, m: THREE.Matrix4, fade: number) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    g.applyMatrix4(m);
    const P = g.getAttribute("position");
    const c = new THREE.Color(color).lerp(new THREE.Color(0xb8b0a0), fade);
    for (let i = 0; i < P.count; i++) { pos.push(P.getX(i), P.getY(i), P.getZ(i)); col.push(c.r, c.g, c.b); }
    geo.dispose(); if (g !== geo) g.dispose();
  }
  private mesh(pos: number[], col: number[]) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    g.computeVertexNormals();
    return new THREE.Mesh(g, this.mat);
  }
  /** a sagging string of pennants from a to b (world points); keep = share of pennants still hanging */
  private bunting(pos: number[], col: number[], a: THREE.Vector3, b: THREE.Vector3, fade: number, keep: number, seed: number) {
    const L = a.distanceTo(b), n = Math.max(3, Math.round(L / 0.16)), sag = 0.12 + L * 0.06;
    const m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Vector3();
    const dir = new THREE.Vector3().subVectors(b, a).normalize();
    const yaw = Math.atan2(dir.x, dir.z) - Math.PI / 2;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      p.lerpVectors(a, b, t); p.y -= Math.sin(t * Math.PI) * sag;
      if (i < n) {
        q.lerpVectors(a, b, (i + 1) / n); q.y -= Math.sin(((i + 1) / n) * Math.PI) * sag;
        const seg = p.distanceTo(q);
        m.lookAt(p, q, new THREE.Vector3(0, 1, 0)).setPosition((p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2);
        this.add(pos, col, new THREE.CylinderGeometry(0.004, 0.004, seg, 3).rotateX(Math.PI / 2), 0xe8e0c8, m, fade);
      }
      if (i === 0 || i === n || hash(seed + i) > keep) continue;
      // triangle pennant hanging below the string
      const tri = new THREE.BufferGeometry();
      tri.setAttribute("position", new THREE.Float32BufferAttribute([-0.05, 0, 0, 0.05, 0, 0, 0, -0.11, 0], 3));
      m.makeRotationY(yaw).setPosition(p.x, p.y, p.z);
      this.add(pos, col, tri, PENNANT[(i + seed) % PENNANT.length]!, m, fade);
    }
  }
  /** a post wound with fir green and ribbons */
  private post(pos: number[], col: number[], x: number, z: number, h: number, fade: number) {
    const y = this.heightAt(x, z);
    const m = new THREE.Matrix4();
    this.add(pos, col, new THREE.CylinderGeometry(0.022, 0.028, h, 6), 0x7a5a3a, m.makeTranslation(x, y + h / 2, z), fade * 0.3);
    for (let k = 0; k < 7; k++) this.add(pos, col, new THREE.SphereGeometry(0.06, 6, 4), k % 3 ? 0x2e5a2a : 0x3a6a30, m.makeTranslation(x + Math.cos(k * 2.1) * 0.03, y + 0.15 + k * (h - 0.25) / 7, z + Math.sin(k * 2.1) * 0.03), fade * 0.6);
    this.add(pos, col, new THREE.ConeGeometry(0.1, 0.28, 7), 0x2e5a2a, m.makeTranslation(x, y + h + 0.1, z), fade * 0.6);
    for (let k = 0; k < 3; k++) this.add(pos, col, new THREE.BoxGeometry(0.02, 0.3, 0.004), PENNANT[k]!, m.makeRotationY(k * 2.1).setPosition(x + Math.cos(k * 2.1) * 0.06, y + h - 0.1, z + Math.sin(k * 2.1) * 0.06), fade);
    return new THREE.Vector3(x, y + h - 0.05, z);
  }
  /** fir garland with flowers sagging from a to b */
  private garland(pos: number[], col: number[], a: THREE.Vector3, b: THREE.Vector3, fade: number) {
    const n = 14, m = new THREE.Matrix4(), p = new THREE.Vector3();
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      p.lerpVectors(a, b, t); p.y -= Math.sin(t * Math.PI) * 0.18;
      this.add(pos, col, new THREE.SphereGeometry(0.05, 6, 4), i % 2 ? 0x2e5a2a : 0x3e6e34, m.makeTranslation(p.x, p.y, p.z), fade * 0.6);
      if (i % 2 === 0) this.add(pos, col, new THREE.SphereGeometry(0.025, 5, 3), [0xf06080, 0xffffff, 0xf0c040][(i / 2) % 3]!, m.makeTranslation(p.x, p.y + 0.03, p.z + 0.03), fade);
    }
  }

  private atBuilding(b: Building, days: number) {
    const fade = Math.min(1, Math.max(0, (days - 2) / 5)) * 0.7;
    const keep = days < 3 ? 1 : 1 - (days - 3) / 4.5;
    const pos: number[] = [], col: number[] = [];
    const bx = b.x + b.w / 2, bz = b.y + b.h / 2;
    const fx = b.door.x + 0.5 - bx, fz = b.door.y + 0.5 - bz;
    const fwd = Math.abs(fx) > Math.abs(fz) ? new THREE.Vector3(Math.sign(fx), 0, 0) : new THREE.Vector3(0, 0, Math.sign(fz));
    const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
    const W = Math.abs(right.x) > 0.5 ? b.w : b.h, D = Math.abs(fwd.x) > 0.5 ? b.w : b.h;
    const front = new THREE.Vector3(bx, 0, bz).addScaledVector(fwd, D / 2 + 0.25);
    const p1 = front.clone().addScaledVector(right, -0.42), p2 = front.clone().addScaledVector(right, 0.42);
    const a = this.post(pos, col, p1.x, p1.z, 1.0, fade), c = this.post(pos, col, p2.x, p2.z, 1.0, fade);
    if (days < 5.5) this.garland(pos, col, a, c, fade);
    // pennant strings from the posts up to the front corners of the eaves
    const gy = this.heightAt(bx, bz);
    const eave = gy + (b.kind === "gerberei" || b.kind === "saegewerk" || b.kind === "forsthaus" ? 0.72 : b.kind === "badehaus" || b.kind === "buecherei" ? 1.05 : b.kind === "kornhaus" ? 1.4 : 1.3);
    for (const s of [-1, 1]) {
      const corner = new THREE.Vector3(bx, eave, bz).addScaledVector(fwd, D / 2 - 0.25).addScaledVector(right, s * (W / 2 - 0.2));
      this.bunting(pos, col, s < 0 ? a : c, corner, fade, keep, s < 0 ? 3 : 11);
    }
    this.bunting(pos, col, new THREE.Vector3(bx, eave, bz).addScaledVector(fwd, D / 2 - 0.25).addScaledVector(right, -(W / 2 - 0.2)),
      new THREE.Vector3(bx, eave, bz).addScaledVector(fwd, D / 2 - 0.25).addScaledVector(right, W / 2 - 0.2), fade, keep, 7);
    return this.mesh(pos, col);
  }
  private atPlaza(cx: number, cy: number, days: number, id: string) {
    const fade = Math.min(1, Math.max(0, (days - 2) / 5)) * 0.7;
    const keep = days < 3 ? 1 : 1 - (days - 3) / 4.5;
    const pos: number[] = [], col: number[] = [];
    const r = 2.6, off = (id.length % 4) * 0.4;
    const tops: THREE.Vector3[] = [];
    for (let k = 0; k < 4; k++) { const ang = off + (k / 4) * Math.PI * 2; tops.push(this.post(pos, col, cx + Math.cos(ang) * r, cy + Math.sin(ang) * r, 1.3, fade)); }
    for (let k = 0; k < 4; k++) this.bunting(pos, col, tops[k]!, tops[(k + 1) % 4]!, fade, keep, k * 5 + id.length);
    this.bunting(pos, col, tops[0]!, tops[2]!, fade, keep, 17);
    return this.mesh(pos, col);
  }
}

/** [Visuals2] where the camera flies for a project of the Development tab (building, plaza, bridge, fields, wall) */
export function entwTarget(id: string, buildings: Building[], map: { width: number; height: number; terrain: string[] } | null | undefined, v: EntwView | undefined,
  bridges?: { x0: number; x1: number; z0: number; z1: number }[]): { b?: Building; x: number; z: number; dist: number; yaw?: number } | undefined {
  const kind = BLD[id];
  if (kind) {
    const b = buildings.find((x) => x.kind === kind);
    if (!b) return undefined;
    // look at the front (door side) from three quarters
    const fx = b.door.x + 0.5 - (b.x + b.w / 2), fz = b.door.y + 0.5 - (b.y + b.h / 2);
    const yaw = Math.abs(fx) > Math.abs(fz) ? (fx > 0 ? Math.PI / 2 : -Math.PI / 2) : (fz > 0 ? 0 : Math.PI);
    return { b, x: b.x + b.w / 2, z: b.y + b.h / 2, dist: 9, yaw: yaw + 0.45 };
  }
  const cx = v?.fx.cx ?? (map ? map.width / 2 : 0), cy = v?.fx.cy ?? (map ? map.height / 2 : 0);
  if (id === "steinbruecke" && bridges?.length) {
    let best = bridges[0]!, bd = Infinity;
    for (const b of bridges) { const d = Math.hypot((b.x0 + b.x1) / 2 - cx, (b.z0 + b.z1) / 2 - cy); if (d < bd) { bd = d; best = b; } }
    return { x: (best.x0 + best.x1) / 2, z: (best.z0 + best.z1) / 2, dist: 10 };
  }
  if (id === "felder" && map) {
    let sx = 0, sz = 0, n = 0;
    for (let y = 0; y < map.height; y++) for (let x = 0; x < map.width; x++) if (map.terrain[y * map.width + x] === "field") { sx += x + 0.5; sz += y + 0.5; n++; }
    if (n) return { x: sx / n, z: sz / n, dist: 30 };
  }
  if (id === "marktplatz") { const m = buildings.find((b) => b.kind === "market"); if (m) return { x: m.x + m.w / 2, z: m.y + m.h / 2 + 1, dist: 12 }; }
  return { x: cx, z: cy, dist: id === "stadtmauer" ? 55 : id === "steinwege" || id === "laternen" ? 26 : 14 };
}
