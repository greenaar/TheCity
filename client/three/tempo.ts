// [Performance] Keeps the picture fluent on slow graphics cards (client/three/tempo.ts).
//  • Resolution: if the graphics card cannot keep up, the picture is drawn a little coarser, step by step, and finer again when there is room.
//  • ?q=… switches this off (tests and screenshots stay comparable).
//  • F3 (or ?perf=1) shows frames per second, script time, graphics time, triangles and draw calls.
import * as THREE from "three";
import { T } from "../text/three.ts";

const fixed = typeof location !== "undefined" && new URLSearchParams(location.search).has("q");
export class Tempo {
  scale = 1; /** the change waits for the start of the next frame: resizing empties the canvas, after drawing that would be a flash */ private next = 0; private began = false; private dts: number[] = []; private n = 0; private sum = 0; private js = 0; private good = 0; private wait = 4; private last = 0; private hold = 0;
  private box?: HTMLElement; private ext: { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null = null; private q: WebGLQuery | null = null; private open = false; private gpu = 0; private shown = 0;
  constructor(private r: THREE.WebGLRenderer, private apply: (scale: number) => void) {
    if (new URLSearchParams(location.search).get("perf")) this.toggle(); window.addEventListener("keydown", (e: KeyboardEvent) => { if (e.key === "F3") { e.preventDefault(); this.toggle(); } }); document.addEventListener("visibilitychange", () => { this.reset(); });
  }
  private reset() { this.n = this.sum = this.js = this.dts.length = 0; this.last = 0; this.hold = performance.now() + 1500; }
  private toggle() { if (this.box) { this.box.remove(); this.box = undefined; return; } this.ext ??= this.r.getContext().getExtension("EXT_disjoint_timer_query_webgl2"); const b = this.box = document.createElement("div"); b.id = "perf"; b.style.cssText = "position:fixed;left:12px;top:76px;z-index:60;padding:8px 12px;border-radius:8px;background:rgba(20,14,8,.82);color:#f4e8cc;font:12px/1.5 ui-monospace,monospace;white-space:pre;pointer-events:none"; document.body.append(b); }
  begin() { if (!this.began) { this.began = true; this.hold = performance.now() + 6000; } if (this.next) { this.scale = this.next; this.next = 0; this.apply(this.scale); } const gl = this.r.getContext() as WebGL2RenderingContext; if (!this.box || !this.ext || this.q) return; this.q = gl.createQuery(); if (this.q) { gl.beginQuery(this.ext.TIME_ELAPSED_EXT, this.q); this.open = true; } }
  end(ms: number, now: number, stats: { calls: number; tris: number }) {
    const gl = this.r.getContext() as WebGL2RenderingContext; if (this.open) { gl.endQuery(this.ext!.TIME_ELAPSED_EXT); this.open = false; } else if (this.q && gl.getQueryParameter(this.q, gl.QUERY_RESULT_AVAILABLE)) { if (!gl.getParameter(this.ext!.GPU_DISJOINT_EXT)) this.gpu = this.gpu * 0.8 + (gl.getQueryParameter(this.q, gl.QUERY_RESULT) as number) / 1e6 * 0.2; gl.deleteQuery(this.q); this.q = null; }
    if (this.last) { this.sum += now - this.last; this.dts.push(now - this.last); this.js += ms; this.n++; } this.last = now; if (this.n < 45 && this.sum < 2500) return; const js = this.js / this.n, dt = this.dts.sort((a, b) => a - b)[this.dts.length >> 1]!; this.n = this.sum = this.js = this.dts.length = 0; // the median: one hiccup says nothing about the card
    if (this.box && now - this.shown > 500) { this.shown = now; const c = this.r.getDrawingBufferSize(new THREE.Vector2()); this.box.textContent = T.perf(Math.round(1000 / dt), js.toFixed(1), this.gpu ? this.gpu.toFixed(1) : "–", (stats.tris / 1e6).toFixed(2), stats.calls, `${c.x}×${c.y}`, Math.round(this.scale * 100)); }
    if (fixed || now < this.hold) return;
    if (dt > 27 && js < dt * 0.6 && this.scale > 0.5) { if (this.good < 0) this.wait = Math.min(60, this.wait * 2); this.set(Math.max(0.5, this.scale * Math.max(0.65, Math.min(0.9, Math.sqrt(20 / dt)))), now); this.good = 0; } // going finer was too much: try again much later
    else if (dt < 18.5 && this.scale < 1) { if (++this.good >= this.wait) { this.set(Math.min(1, this.scale / 0.92), now); this.good = -3; } } else if (this.good > 0) this.good = 0;
  }
  private set(s: number, now: number) { this.next = s; this.n = this.sum = this.js = this.dts.length = 0; this.hold = now + 800; }
}
