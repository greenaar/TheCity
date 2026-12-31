// [Performance] Joins points that are the same in every attribute, like mergeVertices of three.js, and gives the same result point for point. The generic version writes a
// long text for every point and looks that up; with two hundred people that was a second of loading time. This one compares numbers.
import * as THREE from "three";

import { CLOTH, type Part } from "./people-look.ts";

let table = new Int32Array(0), keys = new Int32Array(0);
const f = Math.fround, tint = new THREE.Color(), nm = new THREE.Matrix3();
/** The parts of a figure as one row of triangles, not welded yet. `parts[i]` hang on bone `bones[i]`, whose place is `rel[bones[i]]`; every point is written once. */
export function row(parts: Part[], bones: number[], rel: THREE.Matrix4[], cls: (p: Part) => number | undefined): THREE.BufferGeometry {
  let n = 0; for (const [g] of parts) n += g.index ? g.index.count : g.getAttribute("position").count;
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Float32Array(n * 3), M = new Float32Array(n), B = new Uint16Array(n); let o = 0;
  parts.forEach((part, at) => {
    const [g, col, m] = part, bone = bones[at]!, ix = g.index?.array, p = g.getAttribute("position").array, q = g.getAttribute("normal").array, k = ix ? ix.length : g.getAttribute("position").count, from = o; tint.set(col); M.fill(cls(part) ?? CLOTH, o, o + k); B.fill(bone, o, o + k);
    for (let i = 0; i < k; i++, o++) { const j = (ix ? ix[i]! : i) * 3, w = o * 3; P[w] = p[j]!; P[w + 1] = p[j + 1]!; P[w + 2] = p[j + 2]!; N[w] = q[j]!; N[w + 1] = q[j + 1]!; N[w + 2] = q[j + 2]!; C[w] = tint.r; C[w + 1] = tint.g; C[w + 2] = tint.b; }
    for (const T of m ? [m, rel[bone]!] : [rel[bone]!]) { // the same arithmetic as BufferGeometry.applyMatrix4, rounding included
      const e = T.elements, r = nm.getNormalMatrix(T).elements; for (let w = from * 3; w < o * 3; w += 3) {
        let x = P[w]!, y = P[w + 1]!, z = P[w + 2]!; P[w] = f(e[0]! * x + e[4]! * y + e[8]! * z + e[12]!); P[w + 1] = f(e[1]! * x + e[5]! * y + e[9]! * z + e[13]!); P[w + 2] = f(e[2]! * x + e[6]! * y + e[10]! * z + e[14]!);
        x = N[w]!; y = N[w + 1]!; z = N[w + 2]!; const a = r[0]! * x + r[3]! * y + r[6]! * z, b = r[1]! * x + r[4]! * y + r[7]! * z, c = r[2]! * x + r[5]! * y + r[8]! * z, l = 1 / (Math.sqrt(a * a + b * b + c * c) || 1); N[w] = f(a * l); N[w + 1] = f(b * l); N[w + 2] = f(c * l);
      }
    }
  });
  const out = new THREE.BufferGeometry(); out.setAttribute("position", new THREE.BufferAttribute(P, 3)); out.setAttribute("normal", new THREE.BufferAttribute(N, 3)); out.setAttribute("color", new THREE.BufferAttribute(C, 3)); out.setAttribute("aMat", new THREE.BufferAttribute(M, 1)); out.setAttribute("skinIndex", new THREE.BufferAttribute(B, 1)); return out;
}
/** for geometries without an index whose attributes are plain (not interleaved, not normalised) */
export function weld(g: THREE.BufferGeometry, tolerance = 1e-5): THREE.BufferGeometry {
  const A = Object.entries(g.attributes) as [string, THREE.BufferAttribute][], n = g.getAttribute("position").count, width = A.reduce((s, [, a]) => s + a.itemSize, 0), mul = Math.pow(10, Math.log10(1 / tolerance)), add = tolerance * 0.5 * mul;
  let size = 1024; while (size < n * 2) size *= 2; if (table.length < size) table = new Int32Array(size); table.fill(0, 0, size); if (keys.length < n * width) keys = new Int32Array(n * width);
  let o = 0; for (const [, a] of A) { const k = a.itemSize, from = a.array; for (let i = 0; i < n; i++) for (let c = 0; c < k; c++) keys[i * width + o + c] = Math.trunc(from[i * k + c]! * mul + add); o += k; }
  const source = new Uint32Array(n), index = new Uint32Array(n); let kept = 0;
  for (let i = 0; i < n; i++) {
    const at = i * width; let h = 17; for (let c = 0; c < width; c++) h = Math.imul(h ^ keys[at + c]!, 0x9e3779b1) ^ (h >>> 15);
    let q = (h ^ (h >>> 13)) & (size - 1), found = -1;
    for (; table[q]; q = (q + 1) & (size - 1)) { const j = table[q]! - 1, other = source[j]! * width; let c = 0; while (c < width && keys[other + c] === keys[at + c]) c++; if (c === width) { found = j; break; } }
    if (found < 0) { found = kept; source[kept++] = i; table[q] = kept; } index[i] = found;
  }
  const out = new THREE.BufferGeometry(); for (const [name, a] of A) { const k = a.itemSize, from = a.array, to = new (from.constructor as Float32ArrayConstructor)(kept * k); for (let i = 0; i < kept; i++) for (let c = 0; c < k; c++) to[i * k + c] = from[source[i]! * k + c]!; out.setAttribute(name, new THREE.BufferAttribute(to, k, a.normalized)); }
  out.setIndex(new THREE.BufferAttribute(kept > 65535 ? index : Uint16Array.from(index), 1)); return out;
}
