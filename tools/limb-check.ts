// Geometric attachment check for the KIT animals: every limb must overlap the body.
// Run with `bun run tools/limb-check.ts`; exits non-zero if a limb floats.
import * as THREE from "three";
import { KIT } from "../client/three/animals.ts";

const TOL = 0.01;
const SPECIES = ["horse", "ox", "dog", "cat", "pig", "goose", "carter", "bird"] as const;
const LIMBS = [1, 2, 3, 4, 6, 7, 8] as const;

type Tri = [THREE.Vector3, THREE.Vector3, THREE.Vector3];

function bodyTriangles(geo: THREE.BufferGeometry): Tri[] {
  const pos = geo.getAttribute("position") as THREE.BufferAttribute;
  const leg = geo.getAttribute("aLeg") as THREE.BufferAttribute;
  const tris: Tri[] = [];
  for (let i = 0; i < pos.count; i += 3) {
    if (leg.getX(i) !== 0) continue;
    tris.push([
      new THREE.Vector3().fromBufferAttribute(pos, i),
      new THREE.Vector3().fromBufferAttribute(pos, i + 1),
      new THREE.Vector3().fromBufferAttribute(pos, i + 2),
    ]);
  }
  return tris;
}

// signed solid angle sum over the body shells: |w| > 2π means inside the union.
function insideBody(p: THREE.Vector3, tris: Tri[]): boolean {
  let sum = 0;
  for (const [a, b, c] of tris) {
    const A = a.clone().sub(p), B = b.clone().sub(p), C = c.clone().sub(p);
    const la = A.length(), lb = B.length(), lc = C.length();
    if (la === 0 || lb === 0 || lc === 0) return true;
    const det = A.dot(new THREE.Vector3().crossVectors(B, C));
    const den = la * lb * lc + A.dot(B) * lc + B.dot(C) * la + C.dot(A) * lb;
    sum += 2 * Math.atan2(det, den);
  }
  return Math.abs(sum) > 2 * Math.PI;
}

const tmpTri = new THREE.Triangle(), tmpClosest = new THREE.Vector3();
function surfaceDist(p: THREE.Vector3, tris: Tri[]): number {
  let d = Infinity;
  for (const [a, b, c] of tris) {
    tmpTri.set(a, b, c);
    tmpTri.closestPointToPoint(p, tmpClosest);
    d = Math.min(d, p.distanceTo(tmpClosest));
  }
  return d;
}

function limbCodes(geo: THREE.BufferGeometry): Map<number, THREE.Vector3[]> {
  const pos = geo.getAttribute("position") as THREE.BufferAttribute;
  const leg = geo.getAttribute("aLeg") as THREE.BufferAttribute;
  const map = new Map<number, THREE.Vector3[]>();
  for (let i = 0; i < pos.count; i++) {
    const code = leg.getX(i);
    if (code === 0 || code === 5) continue;
    let v = map.get(code);
    if (!v) map.set(code, (v = []));
    v.push(new THREE.Vector3().fromBufferAttribute(pos, i));
  }
  return map;
}

function attachment(code: number, verts: THREE.Vector3[], body: Tri[]): THREE.Vector3 {
  if (code === 6) {
    // tail: base end = the tail vertex closest to the body
    let best = verts[0]!, bestD = Infinity;
    for (const v of verts) {
      const d = surfaceDist(v, body);
      if (d < bestD) { bestD = d; best = v; }
    }
    return best.clone();
  }
  if (code >= 7) {
    // wings: midpoint of the base edge (vertices closest to the body's x = 0 plane)
    let minX = Infinity;
    for (const v of verts) minX = Math.min(minX, Math.abs(v.x));
    const base = verts.filter((v) => Math.abs(v.x) <= minX + 1e-6);
    return base.reduce((s, v) => s.add(v), new THREE.Vector3()).multiplyScalar(1 / base.length);
  }
  // legs / arms: centre of the topmost face (embed end)
  let maxY = -Infinity;
  for (const v of verts) maxY = Math.max(maxY, v.y);
  const top = verts.filter((v) => v.y >= maxY - 1e-6);
  return top.reduce((s, v) => s.add(v), new THREE.Vector3()).multiplyScalar(1 / top.length);
}

let failed = 0;
for (const name of SPECIES) {
  const geo = KIT[name]();
  const body = bodyTriangles(geo);
  const limbs = limbCodes(geo);
  console.log(`\n${name}: body tris=${body.length}`);
  for (const code of LIMBS) {
    const verts = limbs.get(code);
    if (!verts) continue;
    const p = attachment(code, verts, body);
    const inside = insideBody(p, body);
    const gap = inside ? 0 : surfaceDist(p, body);
    const ok = inside || gap <= TOL;
    if (!ok) failed++;
    console.log(
      `  code ${code} ${code >= 7 ? "wing" : code === 6 ? "tail" : "limb"} at (${p.x.toFixed(3)}, ${p.y.toFixed(3)}, ${p.z.toFixed(3)})  ` +
        `${inside ? "INSIDE" : `gap=${gap.toFixed(4)}`}  ${ok ? "ok" : "FAIL"}`,
    );
  }
}
console.log(failed ? `\nFAILED: ${failed} limb(s) detached` : "\nOK: all limbs attached");
if (failed) process.exitCode = 1;
