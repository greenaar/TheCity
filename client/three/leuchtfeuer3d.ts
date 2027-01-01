// [Smaller download] Part of what only a grown town needs (stadt.ts): [Signal tower] the light.
import * as THREE from "three";

/** the lamp in the local frame of the signal tower */
export const LAMP = { x: -0.28, y: 2.62, z: -0.22 };
/** the beam of the signal tower: two long cones that turn */
export function beam(): THREE.Mesh {
  const g = new THREE.BufferGeometry(), V: number[] = [], A: number[] = [], N = 12, L = 9, r0 = 0.07, r1 = 0.75; for (const s of [-1, 1]) for (let i = 0; i < N; i++) { const a = i / N * Math.PI * 2, b = (i + 1) / N * Math.PI * 2, p = (r: number, t: number, x: number) => [s * x, Math.sin(t) * r, Math.cos(t) * r]; const q = [p(r0, a, 0.16), p(r0, b, 0.16), p(r1, b, L), p(r0, a, 0.16), p(r1, b, L), p(r1, a, L)]; q.forEach((v, k) => { V.push(...v); const e = k === 0 || k === 1 || k === 3 ? 0.085 : 0; A.push(1, 0.82, 0.5, e); }); }
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(V), 3)); g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(A), 4)); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })); m.frustumCulled = false; m.renderOrder = 4; return m;
}
