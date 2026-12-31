// [Loading] How far the start has come: pictures still on their way, shader programs not ready yet, and the bar on the loading screen (index3d.html).
import type * as THREE from "three";

let asked = 0, here = 0;
/** count a picture that is being fetched */
export function counted<T extends HTMLImageElement>(img: T): T { asked++; const done = () => { here++; }; img.addEventListener("load", done, { once: true }); img.addEventListener("error", done, { once: true }); return img; }
type Bar = { set(p: number, cap: number): void };
/** p percent are done; until the next report the bar creeps on towards cap */
export function progress(p: number, cap: number) { (window as unknown as { __load?: Bar }).__load?.set(p, cap); }
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** everything the first picture needs, so that nothing pops in afterwards; a slow network or card may cut it short */
export async function ready(r: THREE.WebGLRenderer, scene: THREE.Scene, cam: THREE.Camera) {
  const t0 = performance.now(); while (here < asked && performance.now() - t0 < 9000) { progress(60 + 18 * here / asked, 78); await wait(60); }
  progress(78, 96); let over = false; const all = r.compileAsync(scene, cam).catch((e: unknown) => { console.error("compile", e); }).then(() => { over = true; }), t1 = performance.now();
  while (!over && performance.now() - t1 < 12000) { const L = (r.info.programs ?? []) as unknown as { isReady?: () => boolean }[], n = L.filter((p) => p.isReady?.() ?? true).length; progress(78 + 18 * n / Math.max(1, L.length), 97); await Promise.race([all, wait(80)]); }
  progress(97, 99);
}
