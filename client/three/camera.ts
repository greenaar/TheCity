// Oblique "diorama" camera: orbit around a ground target, damped pan/zoom/rotate.
// Pitch flattens a little when zoomed in (more cinematic close-ups), steeper when zoomed out (map overview).
import * as THREE from "three";

export class CamCtl {
  readonly cam: THREE.PerspectiveCamera;
  // desired
  tx = 0; tz = 0; dist = 14; yaw = 0; tiltOff = 0; // [Camera] tiltOff: user pitch offset (rad)
  // current (damped)
  cx = 0; cz = 0; cy = 0; cdist = 14; cyaw = 0; ctilt = 0;
  minDist = 2.2; maxDist = 85; // [Camera] closer zoom
  bounds = { x0: 0, z0: 0, x1: 64, z1: 48 };
  readonly target = new THREE.Vector3();

  constructor(aspect: number, private heightAt: (x: number, z: number) => number) {
    this.cam = new THREE.PerspectiveCamera(34, aspect, 0.1, 600);
    if (typeof window !== "undefined") {
      addEventListener("pointerdown", () => { this.held = true; this.stopGlide(); }, true);
      addEventListener("pointerup", () => { this.held = false; this.lastRelease = performance.now(); }, true);
      addEventListener("pointercancel", () => { this.held = false; }, true);
    }
  }

  setBounds(w: number, h: number) { this.bounds = { x0: 0, z0: 0, x1: w, z1: h }; this.maxDist = Math.max(85, Math.round(Math.hypot(w, h) * 0.75)); } // [Land] bigger worlds zoom out further

  jumpTo(x: number, z: number, instant = false) {
    this.stopGlide();
    this.tx = x; this.tz = z; this.clamp();
    if (instant) { this.cx = this.tx; this.cz = this.tz; this.cy = this.heightAt(this.cx, this.cz); this.cdist = this.dist; this.cyaw = this.yaw; }
  }

  clamp() {
    const b = this.bounds, m = 2;
    this.tx = Math.max(b.x0 - m, Math.min(b.x1 + m, this.tx));
    this.tz = Math.max(b.z0 - m, Math.min(b.z1 + m, this.tz));
    this.dist = Math.max(this.minDist, Math.min(this.maxDist, this.dist));
  }

  /** world units per screen pixel at the target (for drag panning) */
  unitsPerPixel(viewH: number) {
    return (2 * this.cdist * Math.tan(THREE.MathUtils.degToRad(this.cam.fov / 2))) / viewH;
  }

  // [World] inertia: drag velocity (world units / s) carried on after release, decaying smoothly
  private vx = 0; private vz = 0;
  private lastPan = -1e9;
  private gliding = false;
  private held = false;
  private lastRelease = -1e9;

  pan(dxPix: number, dyPix: number, viewH: number) {
    const now = performance.now();
    const tx0 = this.tx, tz0 = this.tz;
    this.gliding = false;
    const u = this.unitsPerPixel(viewH);
    const pitch = this.pitch();
    const s = Math.sin(this.cyaw), c = Math.cos(this.cyaw);
    // screen-right = (cos yaw, 0, -sin yaw); screen-up(on ground) = (-sin yaw, 0, -cos yaw) stretched by 1/sin(pitch)
    const fy = 1 / Math.max(0.5, Math.sin(pitch));
    this.tx -= (dxPix * c + dyPix * s * fy) * u;
    this.tz -= (-dxPix * s + dyPix * c * fy) * u;
    this.clamp();
    const dts = Math.max(0.008, Math.min(0.1, (now - this.lastPan) / 1000));
    const k = 0.35; // smoothing of the measured velocity
    this.vx = this.vx * k + ((this.tx - tx0) / dts) * (1 - k);
    this.vz = this.vz * k + ((this.tz - tz0) / dts) * (1 - k);
    this.lastPan = now;
  }

  // [A day in a life] through somebody's eyes: overrides the position after update()
  private eye?: { x: number; y: number; z: number; yaw: number };
  look(p: { x: number; y: number; z: number; yaw: number } | null, dt: number) {
    if (!p) { if (this.eye) { this.eye = undefined; this.cam.fov = 34; this.cam.updateProjectionMatrix(); } return; }
    if (!this.eye) { this.eye = { ...p }; this.cam.fov = 62; this.cam.updateProjectionMatrix(); }
    const e = this.eye, k = 1 - Math.exp(-dt * 9); e.x += (p.x - e.x) * k; e.y += (p.y - e.y) * k; e.z += (p.z - e.z) * k; e.yaw += Math.atan2(Math.sin(p.yaw - e.yaw), Math.cos(p.yaw - e.yaw)) * (1 - Math.exp(-dt * 2.6));
    this.cam.position.set(e.x, e.y, e.z); this.cam.lookAt(e.x + Math.sin(e.yaw) * 4, e.y - 0.35, e.z + Math.cos(e.yaw) * 4);
  }

  /** stop any glide (e.g. when jumping to a place) */
  stopGlide() { this.vx = this.vz = 0; this.gliding = false; }

  zoom(factor: number) { this.dist *= factor; this.clamp(); }
  rotate(dy: number) { this.yaw += dy; }
  /** [Camera] tilt: positive = steeper (more top-down), negative = flatter (towards the horizon) */
  tilt(d: number) { this.tiltOff = Math.max(-0.75, Math.min(0.9, this.tiltOff + d)); }
  resetView() { this.tiltOff = 0; this.yaw = Math.round(this.yaw / (Math.PI * 2)) * Math.PI * 2; }

  pitch(d = this.cdist) {
    const t = (d - 5) / (this.maxDist - 5); // auto pitch as before (reference 5 = old min distance)
    const auto = THREE.MathUtils.degToRad(35 + 23 * Math.sqrt(Math.max(0, Math.min(1, t))) - (d < 5 ? (5 - d) * 4 : 0));
    return Math.max(THREE.MathUtils.degToRad(6), Math.min(THREE.MathUtils.degToRad(88), auto + this.ctilt)); // [Camera]
  }

  update(dt: number) {
    const since = performance.now() - this.lastPan;
    if (!this.gliding && !this.held && since > 20 && (this.vx || this.vz)) {
      // released while moving → glide; released after holding still → stop
      const rel = this.lastRelease > this.lastPan ? this.lastRelease - this.lastPan : since;
      this.gliding = rel < 90 && Math.hypot(this.vx, this.vz) > 0.5;
      if (!this.gliding) this.vx = this.vz = 0;
    }
    if (this.gliding) {
      const cap = this.cdist * 3;
      const sp = Math.hypot(this.vx, this.vz);
      if (sp > cap) { this.vx *= cap / sp; this.vz *= cap / sp; }
      this.tx += this.vx * dt; this.tz += this.vz * dt;
      const d = Math.exp(-dt * 4.5);
      this.vx *= d; this.vz *= d;
      this.clamp();
      if (Math.hypot(this.vx, this.vz) < 0.05) this.stopGlide();
    }
    const k = 1 - Math.exp(-dt * 8);
    this.cx += (this.tx - this.cx) * k;
    this.cz += (this.tz - this.cz) * k;
    this.cdist += (this.dist - this.cdist) * (1 - Math.exp(-dt * 7));
    this.cyaw += (this.yaw - this.cyaw) * (1 - Math.exp(-dt * 7));
    this.ctilt += (this.tiltOff - this.ctilt) * (1 - Math.exp(-dt * 7));
    const gy = this.heightAt(this.cx, this.cz);
    this.cy += (gy - this.cy) * (1 - Math.exp(-dt * 3));
    const p = this.pitch();
    const h = Math.cos(p) * this.cdist;
    this.target.set(this.cx, this.cy, this.cz);
    this.cam.position.set(this.cx + Math.sin(this.cyaw) * h, this.cy + Math.sin(p) * this.cdist, this.cz + Math.cos(this.cyaw) * h);
    // [Camera] never dip below the ground when flat / close
    const ground = this.heightAt(this.cam.position.x, this.cam.position.z) + 0.35;
    if (this.cam.position.y < ground) this.cam.position.y = ground;
    this.cam.lookAt(this.target);
  }
}
