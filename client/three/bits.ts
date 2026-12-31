// Small vertex-coloured props: merge coloured parts into one geometry, so that every prop is a single draw call.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export type Part = [THREE.BufferGeometry, number, THREE.Matrix4?];
export function Mx(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) {
  return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(s, s, s));
}
export function merged(parts: Part[]): THREE.BufferGeometry {
  const c = new THREE.Color();
  const gs = parts.map(([g0, col, m]) => {
    const g = g0.index ? g0.toNonIndexed() : g0;
    if (m) g.applyMatrix4(m);
    for (const n of Object.keys(g.attributes)) if (n !== "position" && n !== "normal") g.deleteAttribute(n);
    if (!g.getAttribute("normal")) g.computeVertexNormals();
    c.setHex(col);
    const n = g.getAttribute("position").count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
    g.setAttribute("color", new THREE.BufferAttribute(a, 3));
    return g;
  });
  const out = mergeGeometries(gs, false)!;
  gs.forEach((g) => g.dispose());
  return out;
}
export const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
export const cyl = (a: number, b: number, h: number, s = 8) => new THREE.CylinderGeometry(a, b, h, s);
const molten = new Map<string, THREE.MeshStandardMaterial>();
/** Melt the meshes of a group that never moves: plain opaque ones become one mesh per kind of surface, with their colours in the vertices. Anything special (glowing,
 *  transparent, textured, instanced) stays as it is. A pebble each costs as much to draw as a house. */
export function melt(root: THREE.Object3D): THREE.Object3D {
  root.updateMatrixWorld(true); const back = root.matrixWorld.clone().invert(), by = new Map<string, { parts: Part[]; m: THREE.MeshStandardMaterial; shadow: boolean; from: THREE.Mesh[] }>(), used = new Set<THREE.BufferGeometry>();
  root.traverse((o) => {
    const q = o as THREE.Mesh, m = q.material as THREE.MeshStandardMaterial; if (!q.isMesh || (q as THREE.InstancedMesh).isInstancedMesh || Array.isArray(q.material) || !m.isMeshStandardMaterial || m.transparent || m.map || m.vertexColors || m.emissive.getHex() || q.children.length) return;
    const metal = m.metalness > 0.3, rough = m.roughness < 0.5, k = `${m.side},${metal},${rough},${q.castShadow}`; let e = by.get(k); if (!e) by.set(k, e = { parts: [], m, shadow: q.castShadow, from: [] }); e.parts.push([q.geometry.clone(), m.color.getHex(), back.clone().multiply(q.matrixWorld)]); e.from.push(q);
  });
  for (const [k, e] of by) {
    if (e.from.length < 2) continue; for (const q of e.from) { used.add(q.geometry); q.removeFromParent(); }
    const key = k.slice(0, k.lastIndexOf(",")); let m = molten.get(key); if (!m) molten.set(key, m = new THREE.MeshStandardMaterial({ vertexColors: true, side: e.m.side, roughness: e.m.roughness, metalness: e.m.metalness })); const one = new THREE.Mesh(merged(e.parts), m); one.castShadow = e.shadow; one.receiveShadow = true; root.add(one);
  }
  for (const g of used) g.dispose(); return root;
}
