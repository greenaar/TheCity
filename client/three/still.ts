// [Performance] Things that never move: their positions are worked out once and again only when whatever they hang on has moved.
import type * as THREE from "three";

export function still<T extends THREE.Object3D>(o: T): T {
  const all = o.updateMatrixWorld.bind(o), at = new Float64Array(16).fill(NaN);
  o.updateMatrixWorld = (force?: boolean) => { const p = o.parent?.matrixWorld.elements; let same = !o.matrixWorldNeedsUpdate; if (p) for (let i = 0; i < 16; i++) if (at[i] !== p[i]) { same = false; at[i] = p[i]!; } if (!same || (!p && force)) all(true); };
  return o;
}
/** people indoors: nobody sees them, so nobody needs to know where their elbows are */
export function idleWhenHidden<T extends THREE.Object3D>(o: T): T { const all = o.updateMatrixWorld.bind(o); o.updateMatrixWorld = (force?: boolean) => { if (o.visible) all(force); }; return o; }
