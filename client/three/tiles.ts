// [Performance] Draw only what the camera sees, and only as finely as it can be seen (client/three/tiles.ts).
//  • TileMesh: one large height field as tiles that share their vertices. Tiles outside the view are skipped by the graphics
//    card, distant ones are drawn with a quarter of the triangles. Their rims stay fine, so there are no cracks between tiles.
//  • tiled(): the same for a large InstancedMesh: one InstancedMesh per area of the map.
import * as THREE from "three";

const CELLS = 32;

export class TileMesh extends THREE.Group {
  private tiles: { mesh: THREE.Mesh; fine: THREE.BufferGeometry; coarse: THREE.BufferGeometry; x: number; z: number }[] = [];
  /** VW × VH vertices, R of them per world unit; `src` carries all vertex attributes */
  constructor(private src: THREE.BufferGeometry, mat: THREE.Material, private VW: number, private VH: number, private R: number) {
    super(); const pos = src.getAttribute("position") as THREE.BufferAttribute;
    for (let j0 = 0; j0 < VH - 1; j0 += CELLS) for (let i0 = 0; i0 < VW - 1; i0 += CELLS) {
      const i1 = Math.min(VW - 1, i0 + CELLS), j1 = Math.min(VH - 1, j0 + CELLS), box = new THREE.Box3(), v = new THREE.Vector3(); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) box.expandByPoint(v.fromBufferAttribute(pos, j * VW + i));
      const make = (idx: number[]) => { const g = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(src.attributes)) g.setAttribute(k, a); g.setIndex(new THREE.BufferAttribute(new Uint32Array(idx), 1)); g.boundingBox = box; g.boundingSphere = box.getBoundingSphere(new THREE.Sphere()); return g; };
      const fine = make(this.index(i0, j0, i1, j1, false)), coarse = make(this.index(i0, j0, i1, j1, true)), mesh = new THREE.Mesh(fine, mat); mesh.name = "terrain-tile"; mesh.receiveShadow = true; mesh.castShadow = false; mesh.matrixAutoUpdate = false;
      this.add(mesh); this.tiles.push({ mesh, fine, coarse, x: (i0 + i1) / 2 / R, z: (j0 + j1) / 2 / R });
    }
  }
  private index(i0: number, j0: number, i1: number, j1: number, coarse: boolean): number[] {
    const out: number[] = [], V = (i: number, j: number) => j * this.VW + i, cell = (i: number, j: number) => { const a = V(i, j), b = V(i + 1, j), c = V(i, j + 1), d = V(i + 1, j + 1); out.push(a, c, b, b, c, d); };
    if (!coarse) { for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) cell(i, j); return out; }
    for (let j = j0; j < j1; j += 2) for (let i = i0; i < i1; i += 2) {
      if (i + 2 > i1 || j + 2 > j1) { for (let q = j; q < Math.min(j + 2, j1); q++) for (let p = i; p < Math.min(i + 2, i1); p++) cell(p, q); continue; }
      const n = j === j0, s = j + 2 >= j1 - 1, w = i === i0, e = i + 2 >= i1 - 1;
      if (!n && !s && !w && !e) { const a = V(i, j), b = V(i + 2, j), c = V(i, j + 2), d = V(i + 2, j + 2); out.push(a, c, b, b, c, d); continue; }
      // a fan around the middle; an edge on the rim keeps its middle vertex
      const rim: number[] = [V(i, j)]; if (w) rim.push(V(i, j + 1)); rim.push(V(i, j + 2)); if (s) rim.push(V(i + 1, j + 2)); rim.push(V(i + 2, j + 2)); if (e) rim.push(V(i + 2, j + 1)); rim.push(V(i + 2, j)); if (n) rim.push(V(i + 1, j));
      const m = V(i + 1, j + 1); for (let k = 0; k < rim.length; k++) out.push(m, rim[k]!, rim[(k + 1) % rim.length]!);
    }
    return out;
  }
  /** the camera moved: distant tiles become coarse */
  view(cam: THREE.Vector3, far: number) { for (const t of this.tiles) { const d = Math.hypot(t.x - cam.x, t.z - cam.z, cam.y), was = t.mesh.geometry === t.coarse, c = d > far * (was ? 0.94 : 1.06), g = c ? t.coarse : t.fine; if (t.mesh.geometry !== g) t.mesh.geometry = g; } }
  dispose() { for (const t of this.tiles) { t.fine.dispose(); t.coarse.dispose(); } this.src.dispose(); }
}

/** where a ray meets a height field: walks along it instead of testing hundreds of thousands of triangles */
export function rayOnGround(o: THREE.Vector3, d: THREE.Vector3, W: number, H: number, height: (x: number, z: number) => number, lo = -3, hi = 12): THREE.Vector3 | null {
  if (d.y >= -1e-4 && o.y > hi) return null; let t = o.y > hi ? (hi - o.y) / d.y : 0; const end = Math.min(600, d.y < -1e-4 ? (lo - o.y) / d.y : 600), inside = (x: number, z: number) => x >= 0 && z >= 0 && x <= W && z <= H; let prev = t;
  for (; t <= end; t += 0.2) { const x = o.x + d.x * t, z = o.z + d.z * t; if (inside(x, z) && o.y + d.y * t <= height(x, z)) { let a = prev, b = t; for (let k = 0; k < 10; k++) { const m = (a + b) / 2, mx = o.x + d.x * m, mz = o.z + d.z * m; if (o.y + d.y * m <= height(mx, mz)) b = m; else a = m; } return new THREE.Vector3(o.x + d.x * b, o.y + d.y * b, o.z + d.z * b); } prev = t; }
  return null;
}

/** one InstancedMesh per `size` × `size` tiles of the map, so that the graphics card can skip what is out of view */
export function tiled(im: THREE.InstancedMesh, size = 20): THREE.Object3D {
  if (im.count < 200) return im; const cells = new Map<string, number[]>(), m = new THREE.Matrix4(), c = new THREE.Color(); for (let i = 0; i < im.count; i++) { im.getMatrixAt(i, m); const k = `${Math.floor(m.elements[12]! / size)},${Math.floor(m.elements[14]! / size)}`; let L = cells.get(k); if (!L) cells.set(k, (L = [])); L.push(i); } if (cells.size < 2) return im;
  const g = new THREE.Group(); g.name = im.name; for (const L of cells.values()) { const p = new THREE.InstancedMesh(im.geometry, im.material, L.length); L.forEach((i, k) => { im.getMatrixAt(i, m); p.setMatrixAt(k, m); if (im.instanceColor) { im.getColorAt(i, c); p.setColorAt(k, c); } }); p.castShadow = im.castShadow; p.receiveShadow = im.receiveShadow; p.renderOrder = im.renderOrder; p.computeBoundingSphere(); g.add(p); } im.dispose(); return g;
}
