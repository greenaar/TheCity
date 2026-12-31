// Navigation & collision for village animals: static obstacle set (buildings, fences, furniture, trees),
// clearance-preserving steering around them, and soft separation between animals / people.
// Pure TypeScript (no THREE import) so tools/nav-check.ts can exercise it headlessly.

export interface Vec2 { x: number; z: number }

/** Dynamic soft obstacle (another animal). `owner` is the id of an agent the animal may ignore (dogs). */
export interface Body { x: number; z: number; r: number; owner?: string }

/** Person / agent standing in the village: animals treat them as obstacles and step aside. */
export interface PersonCircle { x: number; z: number; r: number; id?: string }

type Obstacle =
  | { kind: 0; x0: number; z0: number; x1: number; z1: number } // axis-aligned rectangle
  | { kind: 1; x: number; z: number; r: number } // circle
  | { kind: 2; x0: number; z0: number; x1: number; z1: number; hw: number }; // thick segment (fence / wall)

// Spatial hash: obstacles are inserted into every 1-tile cell touched by their bbox expanded by PAD.
// A query only visits the cell(s) its path/point touches — any obstacle within PAD of that point was
// inserted there, so queries with radius <= PAD are exact without scanning the whole obstacle set.
const PAD = 0.8;
const OFF = 2048;
const STRIDE = 8192;
const cellKey = (cx: number, cz: number) => (cx + OFF) * STRIDE + (cz + OFF);

export const WALK_MARGIN = 0.03;
export const PERSON_RADIUS = 0.25;

export function wrapAngle(a: number): number {
  a = (a + Math.PI) % (2 * Math.PI);
  if (a < 0) a += 2 * Math.PI;
  return a - Math.PI;
}

// ---------------------------------------------------------------- geometry helpers (2D, x/z plane)
function ptSegDist2(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
  const vx = bx - ax, vz = bz - az;
  const l2 = vx * vx + vz * vz;
  let t = l2 > 1e-12 ? ((px - ax) * vx + (pz - az) * vz) / l2 : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const dx = px - (ax + vx * t), dz = pz - (az + vz * t);
  return dx * dx + dz * dz;
}

function orient(ax: number, az: number, bx: number, bz: number, cx: number, cz: number): number {
  return (bx - ax) * (cz - az) - (bz - az) * (cx - ax);
}

function inBox(px: number, pz: number, ax: number, az: number, bx: number, bz: number): boolean {
  return px >= Math.min(ax, bx) - 1e-12 && px <= Math.max(ax, bx) + 1e-12 && pz >= Math.min(az, bz) - 1e-12 && pz <= Math.max(az, bz) + 1e-12;
}

const ORIENT_EPS = 1e-12;
function segmentsIntersect(ax: number, az: number, bx: number, bz: number, cx: number, cz: number, dx: number, dz: number): boolean {
  const d1 = orient(cx, cz, dx, dz, ax, az);
  const d2 = orient(cx, cz, dx, dz, bx, bz);
  const d3 = orient(ax, az, bx, bz, cx, cz);
  const d4 = orient(ax, az, bx, bz, dx, dz);
  if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) return true;
  if (Math.abs(d1) <= ORIENT_EPS && inBox(ax, az, cx, cz, dx, dz)) return true;
  if (Math.abs(d2) <= ORIENT_EPS && inBox(bx, bz, cx, cz, dx, dz)) return true;
  if (Math.abs(d3) <= ORIENT_EPS && inBox(cx, cz, ax, az, bx, bz)) return true;
  if (Math.abs(d4) <= ORIENT_EPS && inBox(dx, dz, ax, az, bx, bz)) return true;
  return false;
}

function segSegDist2(ax: number, az: number, bx: number, bz: number, cx: number, cz: number, dx: number, dz: number): number {
  if (segmentsIntersect(ax, az, bx, bz, cx, cz, dx, dz)) return 0;
  return Math.min(
    ptSegDist2(ax, az, cx, cz, dx, dz),
    ptSegDist2(bx, bz, cx, cz, dx, dz),
    ptSegDist2(cx, cz, ax, az, bx, bz),
    ptSegDist2(dx, dz, ax, az, bx, bz),
  );
}

function segRectDist2(ax: number, az: number, bx: number, bz: number, x0: number, z0: number, x1: number, z1: number): number {
  if (inBox(ax, az, x0, z0, x1, z1) || inBox(bx, bz, x0, z0, x1, z1)) return 0;
  return Math.min(
    segSegDist2(ax, az, bx, bz, x0, z0, x1, z0),
    segSegDist2(ax, az, bx, bz, x1, z0, x1, z1),
    segSegDist2(ax, az, bx, bz, x0, z1, x1, z1),
    segSegDist2(ax, az, bx, bz, x0, z0, x0, z1),
  );
}

function ptRectDist2(x: number, z: number, x0: number, z0: number, x1: number, z1: number): number {
  const dx = x < x0 ? x0 - x : x > x1 ? x - x1 : 0;
  const dz = z < z0 ? z0 - z : z > z1 ? z - z1 : 0;
  return dx * dx + dz * dz;
}

function obsOverlapPoint(o: Obstacle, x: number, z: number, r: number): boolean {
  if (o.kind === 0) return ptRectDist2(x, z, o.x0, o.z0, o.x1, o.z1) < r * r;
  if (o.kind === 1) { const dx = x - o.x, dz = z - o.z, rr = r + o.r; return dx * dx + dz * dz < rr * rr; }
  const rr = r + o.hw;
  return ptSegDist2(x, z, o.x0, o.z0, o.x1, o.z1) < rr * rr;
}

function obsOverlapSeg(o: Obstacle, x0: number, z0: number, x1: number, z1: number, r: number): boolean {
  if (o.kind === 0) return segRectDist2(x0, z0, x1, z1, o.x0, o.z0, o.x1, o.z1) < r * r;
  if (o.kind === 1) { const rr = r + o.r; return ptSegDist2(o.x, o.z, x0, z0, x1, z1) < rr * rr; }
  const rr = r + o.hw;
  return segSegDist2(x0, z0, x1, z1, o.x0, o.z0, o.x1, o.z1) < rr * rr;
}

/** Minimal translation that moves a disk (x,z,r) out of one obstacle; returns false if clear. */
function obsPush(o: Obstacle, x: number, z: number, r: number, out: Vec2): boolean {
  if (o.kind === 1) {
    let dx = x - o.x, dz = z - o.z;
    const rr = r + o.r, d2 = dx * dx + dz * dz;
    if (d2 >= rr * rr) return false;
    let d = Math.sqrt(d2);
    if (d < 1e-6) { dx = 1; dz = 0; d = 1; } else { dx /= d; dz /= d; }
    const need = rr - d + 1e-4;
    out.x = x + dx * need; out.z = z + dz * need;
    return true;
  }
  if (o.kind === 0) {
    if (x > o.x0 && x < o.x1 && z > o.z0 && z < o.z1) {
      const dl = x - o.x0, dr = o.x1 - x, dn = z - o.z0, ds = o.z1 - z;
      const m = Math.min(dl, dr, dn, ds);
      if (m === dl) { out.x = o.x0 - r - 1e-4; out.z = z; }
      else if (m === dr) { out.x = o.x1 + r + 1e-4; out.z = z; }
      else if (m === dn) { out.x = x; out.z = o.z0 - r - 1e-4; }
      else { out.x = x; out.z = o.z1 + r + 1e-4; }
      return true;
    }
    const qx = x < o.x0 ? o.x0 : x > o.x1 ? o.x1 : x;
    const qz = z < o.z0 ? o.z0 : z > o.z1 ? o.z1 : z;
    let dx = x - qx, dz = z - qz;
    const d2 = dx * dx + dz * dz;
    if (d2 >= r * r) return false;
    let d = Math.sqrt(d2);
    if (d < 1e-6) {
      // on the boundary: push along the nearest outward axis
      if (x <= o.x0) { out.x = o.x0 - r - 1e-4; out.z = z; }
      else if (x >= o.x1) { out.x = o.x1 + r + 1e-4; out.z = z; }
      else if (z <= o.z0) { out.x = x; out.z = o.z0 - r - 1e-4; }
      else { out.x = x; out.z = o.z1 + r + 1e-4; }
      return true;
    }
    dx /= d; dz /= d;
    const need = r - d + 1e-4;
    out.x = x + dx * need; out.z = z + dz * need;
    return true;
  }
  // thick segment
  const ax = o.x0, az = o.z0, bx = o.x1, bz = o.z1;
  const vx = bx - ax, vz = bz - az, l2 = vx * vx + vz * vz;
  let t = l2 > 1e-12 ? ((x - ax) * vx + (z - az) * vz) / l2 : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const qx = ax + vx * t, qz = az + vz * t;
  let dx = x - qx, dz = z - qz;
  const rr = r + o.hw, d2 = dx * dx + dz * dz;
  if (d2 >= rr * rr) return false;
  let d = Math.sqrt(d2);
  if (d < 1e-6) {
    const nl = Math.sqrt(l2) || 1;
    dx = -vz / nl; dz = vx / nl; d = 1;
  } else { dx /= d; dz /= d; }
  const need = rr - d + 1e-4;
  out.x = x + dx * need; out.z = z + dz * need;
  return true;
}

// ---------------------------------------------------------------- obstacle index
export class Nav {
  private grid = new Map<number, Obstacle[]>();
  private n = 0;

  get size(): number { return this.n; }

  private insert(o: Obstacle, x0: number, z0: number, x1: number, z1: number) {
    const cx0 = Math.floor(x0 - PAD), cx1 = Math.floor(x1 + PAD);
    const cz0 = Math.floor(z0 - PAD), cz1 = Math.floor(z1 + PAD);
    for (let cx = cx0; cx <= cx1; cx++) for (let cz = cz0; cz <= cz1; cz++) {
      const k = cellKey(cx, cz);
      let arr = this.grid.get(k);
      if (!arr) this.grid.set(k, (arr = []));
      arr.push(o);
    }
    this.n++;
  }

  addRect(x0: number, z0: number, x1: number, z1: number) {
    const ax = Math.min(x0, x1), bx = Math.max(x0, x1), az = Math.min(z0, z1), bz = Math.max(z0, z1);
    this.insert({ kind: 0, x0: ax, z0: az, x1: bx, z1: bz }, ax, az, bx, bz);
  }

  addCircle(x: number, z: number, r: number) {
    if (!(r > 0)) return;
    this.insert({ kind: 1, x, z, r }, x - r, z - r, x + r, z + r);
  }

  addSegment(x0: number, z0: number, x1: number, z1: number, hw = 0.04) {
    this.insert({ kind: 2, x0, z0, x1, z1, hw }, Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1));
  }

  /** disk (x,z,r) overlaps any static obstacle */
  blocked(x: number, z: number, r: number): boolean {
    const arr = this.grid.get(cellKey(Math.floor(x), Math.floor(z)));
    if (!arr) return false;
    for (let i = 0; i < arr.length; i++) if (obsOverlapPoint(arr[i]!, x, z, r)) return true;
    return false;
  }

  /** swept disk along the segment stays clear of every static obstacle (also catches fence crossing) */
  segmentClear(x0: number, z0: number, x1: number, z1: number, r: number): boolean {
    const cx0 = Math.floor(Math.min(x0, x1)), cx1 = Math.floor(Math.max(x0, x1));
    const cz0 = Math.floor(Math.min(z0, z1)), cz1 = Math.floor(Math.max(z0, z1));
    for (let cx = cx0; cx <= cx1; cx++) for (let cz = cz0; cz <= cz1; cz++) {
      const arr = this.grid.get(cellKey(cx, cz));
      if (!arr) continue;
      for (let i = 0; i < arr.length; i++) if (obsOverlapSeg(arr[i]!, x0, z0, x1, z1, r)) return false;
    }
    return true;
  }

  /** [Fences] Somebody walks along (dx, dz) and passes a trunk, a bench or a stone: how far to step aside, in a soft arc. Fences and houses are not
   *  handled here, the server leads people around them; a step that would end in one is taken to the other side or not at all. */
  aside(x: number, z: number, dx: number, dz: number, r: number, out: Vec2): boolean {
    out.x = 0; out.z = 0; const arr = this.grid.get(cellKey(Math.floor(x), Math.floor(z))); if (!arr) return false; const px = -dz, pz = dx; let lo = 0, hi = 0, f = 0;
    for (const o of arr) {
      let cx: number, cz: number, R: number; if (o.kind === 1) { cx = o.x; cz = o.z; R = o.r; } else if (o.kind === 0 && o.x1 - o.x0 < 0.9 && o.z1 - o.z0 < 0.9) { cx = (o.x0 + o.x1) / 2; cz = (o.z0 + o.z1) / 2; R = Math.max(o.x1 - o.x0, o.z1 - o.z0) / 2; } else continue;
      R += r; const ax = x - cx, az = z - cz, long = (ax * dx + az * dz) / (R + 0.5), lat = ax * px + az * pz; if (Math.abs(long) >= 1) continue; if (Math.abs(lat) >= R) continue; f = Math.max(f, 0.5 + 0.5 * Math.cos(Math.PI * long)); lo = Math.min(lo, -R - lat); hi = Math.max(hi, R - lat); // the side is chosen for the widest point of the arc
    }
    if (!lo && !hi) return false; const free = (k: number) => { const X = x + px * k, Z = z + pz * k; for (const o of arr) if (o.kind === 2 || o.kind === 0 && (o.x1 - o.x0 >= 0.9 || o.z1 - o.z0 >= 0.9)) if (obsOverlapSeg(o, x, z, X, Z, 0.05)) return false; return true; };
    for (const k of hi <= -lo ? [hi, lo] : [lo, hi]) if (k && Math.abs(k) < 0.8 && free(k)) { out.x = px * k * f; out.z = pz * k * f; return true; } return false;
  }

  /** push a disk out of any obstacle it overlaps (iterative for corners/junctions). Returns true if moved. */
  pushOut(x: number, z: number, r: number, out: Vec2): boolean {
    let px = x, pz = z, moved = false;
    for (let iter = 0; iter < 8; iter++) {
      const arr = this.grid.get(cellKey(Math.floor(px), Math.floor(pz)));
      if (!arr) break;
      let any = false;
      for (let i = 0; i < arr.length; i++) {
        if (obsPush(arr[i]!, px, pz, r, out)) {
          px = out.x; pz = out.z; any = true; moved = true;
        }
      }
      if (!any) break;
    }
    out.x = px; out.z = pz;
    return moved;
  }
}

// ---------------------------------------------------------------- steering
export interface Mover { x: number; z: number; yaw: number; side?: number }

export interface SteerParams {
  nav?: Nav | null;
  r: number;
  speed: number;
  dt: number;
  turnRate?: number;
  margin?: number;
  /** extra walkability constraint (water/area exclusion), checked at candidate destinations */
  valid?: (x: number, z: number) => boolean;
  /** other animals (soft obstacles) */
  others?: readonly Body[] | null;
  /** self entry to skip inside `others` */
  skip?: Body | null;
  /** people standing in the village */
  people?: readonly PersonCircle[] | null;
  /** id of a person this animal may overlap (a dog's own owner) */
  ignoreId?: string;
}

const OFF_MAG = [0.25, 0.5, 0.75, 1.0, 1.25, 1.45, Math.PI / 2, 1.75, 2.0, 2.3, 2.6, 2.9, Math.PI];

function hitsBodies(x: number, z: number, r: number, list: readonly Body[], skip: Body | null, margin: number): boolean {
  for (let i = 0; i < list.length; i++) {
    const o = list[i]!;
    if (skip && o === skip) continue;
    const rr = r + o.r + margin;
    const dx = x - o.x, dz = z - o.z;
    if (dx * dx + dz * dz < rr * rr) return true;
  }
  return false;
}

function hitsPeople(x: number, z: number, r: number, list: readonly PersonCircle[], ignoreId: string | undefined, margin: number): boolean {
  for (let i = 0; i < list.length; i++) {
    const o = list[i]!;
    if (ignoreId !== undefined && o.id === ignoreId) continue;
    const rr = r + o.r + margin;
    const dx = x - o.x, dz = z - o.z;
    if (dx * dx + dz * dz < rr * rr) return true;
  }
  return false;
}

/**
 * Move a body toward (tx,tz), steering around static obstacles, other animals and people.
 * Keeps a sticky avoidance side so it slides around fences/buildings instead of oscillating,
 * and never moves through an obstacle (each step is clearance-checked). Returns true if it moved.
 */
export function steerMove(m: Mover, tx: number, tz: number, p: SteerParams): boolean {
  const dx = tx - m.x, dz = tz - m.z;
  const dist = Math.hypot(dx, dz);
  if (dist < 1e-4) return false;
  const stepFull = Math.min(dist, p.speed * p.dt);
  if (stepFull <= 1e-6) return false;
  const nav = p.nav ?? null;
  const r = p.r;
  const margin = p.margin ?? WALK_MARGIN;
  const others = p.others ?? null;
  const people = p.people ?? null;
  const valid = p.valid;
  const skip = p.skip ?? null;
  const desired = Math.atan2(dx, dz);

  const okAt = (h: number): boolean => {
    const nx = m.x + Math.sin(h) * stepFull, nz = m.z + Math.cos(h) * stepFull;
    if (nav && !nav.segmentClear(m.x, m.z, nx, nz, r)) return false;
    if (valid && !valid(nx, nz)) return false;
    if (others && hitsBodies(nx, nz, r, others, skip, margin)) return false;
    if (people && hitsPeople(nx, nz, r, people, p.ignoreId, margin)) return false;
    return true;
  };

  let chosen = NaN;
  if (okAt(desired)) chosen = desired;
  else {
    const ndx = m.x + Math.sin(desired) * stepFull, ndz = m.z + Math.cos(desired) * stepFull;
    const staticAllowed = (!nav || nav.segmentClear(m.x, m.z, ndx, ndz, r)) && (!valid || valid(ndx, ndz));
    const dynamicOnly = !!staticAllowed && (
      (!!others && hitsBodies(ndx, ndz, r, others, skip, margin)) ||
      (!!people && hitsPeople(ndx, ndz, r, people, p.ignoreId, margin))
    );
    const sticky = m.side ?? (m.side = 1);
    // When only a body/person blocks the direct path use a consistent passing side (+1), so two
    // animals approaching head-on pick opposite world sides instead of mirroring each other.
    // Around static obstacles keep a sticky side (changing only when that whole side is blocked).
    const first = dynamicOnly ? 1 : sticky;
    for (let s = 0; s < 2 && chosen !== chosen; s++) {
      const sd = s === 0 ? first : -first;
      for (let i = 0; i < OFF_MAG.length; i++) {
        const h = desired + OFF_MAG[i]! * sd;
        if (okAt(h)) { chosen = h; if (!dynamicOnly) m.side = sd; break; }
      }
    }
  }

  const turn = p.turnRate ?? 6;
  if (chosen !== chosen) {
    // fully boxed in: turn toward the goal but stay put
    const dy = wrapAngle(desired - m.yaw);
    m.yaw += dy * Math.min(1, p.dt * turn);
    return false;
  }

  const dy = wrapAngle(chosen - m.yaw);
  m.yaw += dy * Math.min(1, p.dt * turn);
  const ady = Math.abs(wrapAngle(chosen - m.yaw));
  const factor = ady < 0.7 ? 1 : ady < 1.4 ? 0.6 : 0.35;
  const moveLen = stepFull * factor;
  if (moveLen <= 1e-6) return false;
  const nx = m.x + Math.sin(chosen) * moveLen, nz = m.z + Math.cos(chosen) * moveLen;
  if (nav && !nav.segmentClear(m.x, m.z, nx, nz, r)) return false;
  if (valid && !valid(nx, nz)) return false;
  if (others && hitsBodies(nx, nz, r, others, skip, margin)) return false;
  if (people && hitsPeople(nx, nz, r, people, p.ignoreId, margin)) return false;
  m.x = nx; m.z = nz;
  return true;
}

// ---------------------------------------------------------------- finding the way round (fences, pastures, houses)
const CELL = 0.25;
const NB = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]] as const;

/** the straight way is free: no obstacle in between and walkable ground all along */
export function wayClear(nav: Nav | null, x0: number, z0: number, x1: number, z1: number, r: number, valid?: (x: number, z: number) => boolean): boolean {
  if (nav && !nav.segmentClear(x0, z0, x1, z1, r)) return false;
  if (valid) { const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.2); for (let i = 1; i <= n; i++) if (!valid(x0 + (x1 - x0) * i / n, z0 + (z1 - z0) * i / n)) return false; }
  return true;
}

/**
 * Way from (x0,z0) to (tx,tz) round everything static (through the gate of a fence, along a house wall): A* on a fine
 * grid, then shortened to the corners that matter. The last point is the goal, or — when it cannot be reached and
 * `near` is given — the reachable spot closest to it, if that is within `near`. null = no way within `reach` tiles.
 */
export function findWay(nav: Nav, x0: number, z0: number, tx: number, tz: number, r: number, valid?: (x: number, z: number) => boolean, near = 0, reach = 12): Vec2[] | null {
  const mx = (x0 + tx) / 2, mz = (z0 + tz) / 2, R = Math.max(Math.abs(tx - x0), Math.abs(tz - z0)) / 2 + reach * 0.6;
  const n = Math.ceil((2 * R) / CELL), size = n * n;
  if (n > 160) return null;
  // the grid runs through the starting point, so the first cell is always free
  const bx = x0 - Math.floor((x0 - mx + R) / CELL) * CELL, bz = z0 - Math.floor((z0 - mz + R) / CELL) * CELL;
  const X = (i: number) => bx + (i % n) * CELL, Z = (i: number) => bz + Math.floor(i / n) * CELL;
  const at = (x: number, z: number) => { const a = Math.round((x - bx) / CELL), b = Math.round((z - bz) / CELL); return a < 0 || b < 0 || a >= n || b >= n ? -1 : b * n + a; };
  const start = at(x0, z0); if (start < 0) return null;
  const g = new Float32Array(size).fill(Infinity), from = new Int32Array(size).fill(-1), done = new Uint8Array(size);
  const free = new Int8Array(size).fill(-1);
  const isFree = (i: number) => { if (free[i]! < 0) free[i] = !nav.blocked(X(i), Z(i), r) && (!valid || valid(X(i), Z(i))) ? 1 : 0; return free[i] === 1; };
  const h = (i: number) => Math.hypot(X(i) - tx, Z(i) - tz);
  // binary heap of [f, cell]
  const hf: number[] = [], hc: number[] = [];
  const push = (f: number, c: number) => { let k = hf.length; hf.push(f); hc.push(c); while (k > 0) { const p = (k - 1) >> 1; if (hf[p]! <= f) break; hf[k] = hf[p]!; hc[k] = hc[p]!; k = p; } hf[k] = f; hc[k] = c; };
  const pop = () => {
    const top = hc[0]!, f = hf.pop()!, c = hc.pop()!, m = hf.length;
    if (m) { let k = 0; for (;;) { let q = 2 * k + 1; if (q >= m) break; if (q + 1 < m && hf[q + 1]! < hf[q]!) q++; if (hf[q]! >= f) break; hf[k] = hf[q]!; hc[k] = hc[q]!; k = q; } hf[k] = f; hc[k] = c; }
    return top;
  };
  g[start] = 0; free[start] = 1; push(h(start), start);
  let end = -1, best = start, bestH = h(start), exact = false;
  while (hf.length) {
    const c = pop(); if (done[c]) continue; done[c] = 1;
    const hc0 = h(c);
    if (hc0 < bestH) { bestH = hc0; best = c; }
    if (hc0 <= CELL * 1.5 && wayClear(nav, X(c), Z(c), tx, tz, r, valid)) { end = c; exact = true; break; }
    const cx = c % n, cz = (c / n) | 0;
    for (const [dx, dz, w] of NB) {
      const a = cx + dx, b = cz + dz; if (a < 0 || b < 0 || a >= n || b >= n) continue;
      const i = b * n + a; if (done[i] || !isFree(i)) continue;
      const v = g[c]! + w * CELL; if (v >= g[i]!) continue;
      if (!nav.segmentClear(X(c), Z(c), X(i), Z(i), r)) continue; // a fence rail between two free cells
      g[i] = v; from[i] = c; push(v + h(i), i);
    }
  }
  if (end < 0) { if (bestH > near || best === start) return null; end = best; }
  const pts: Vec2[] = [];
  for (let c = end; c >= 0; c = from[c]!) pts.push({ x: X(c), z: Z(c) });
  pts.reverse();
  if (exact) pts.push({ x: tx, z: tz });
  // keep only the corners
  const out: Vec2[] = []; let i = 0;
  while (i < pts.length - 1) {
    let j = Math.min(pts.length - 1, i + 40);
    while (j > i + 1 && !wayClear(nav, pts[i]!.x, pts[i]!.z, pts[j]!.x, pts[j]!.z, r, valid)) j--;
    out.push(pts[j]!); i = j;
  }
  return out;
}

/** a mover that remembers the way it has found */
export interface Walker extends Mover { way?: Vec2[]; goal?: Vec2; retry?: number; /** searches in a row that found no way */ lost?: number }

/**
 * steerMove with sense of direction: straight on while the way is clear, otherwise a way round is looked up once and
 * followed corner by corner. After a failed search the animal tries again a little later. `pathValid` is the ground it
 * may cross on the way (default `valid`), `near` how close to an unreachable goal is good enough.
 */
export function walkTo(m: Walker, tx: number, tz: number, p: SteerParams & { pathValid?: (x: number, z: number) => boolean; near?: number }): boolean {
  const nav = p.nav ?? null, valid = p.pathValid ?? p.valid;
  if (m.retry) m.retry = Math.max(0, m.retry - p.dt);
  if (m.goal && Math.hypot(m.goal.x - tx, m.goal.z - tz) > 0.5) { m.way = undefined; m.goal = undefined; }
  const direct = !nav || wayClear(nav, m.x, m.z, tx, tz, p.r, p.valid);
  if (direct) { m.way = undefined; m.lost = 0; }
  else if (!m.way && !m.retry) {
    const w = findWay(nav!, m.x, m.z, tx, tz, p.r, valid, p.near ?? 0);
    if (w?.length) { m.way = w; m.goal = { x: tx, z: tz }; m.lost = 0; m.retry = 0.5; } else { m.lost = (m.lost ?? 0) + 1; m.retry = 2; }
  }
  while (m.way?.length) { // round the corner only once the next leg is clear from here
    const c = m.way[0]!, d = Math.hypot(c.x - m.x, c.z - m.z), nx = m.way[1];
    if (d < 0.015 || (d < 0.12 && (!nx || wayClear(nav, m.x, m.z, nx.x, nx.z, p.r, valid)))) m.way.shift(); else break;
  }
  if (m.way && !m.way.length) m.way = undefined;
  const to = m.way?.[0];
  if (!to) return steerMove(m, tx, tz, p);
  const moved = steerMove(m, to.x, to.z, { ...p, valid });
  // pushed off the way (another animal, a passer-by): look it up again
  if (!moved || !wayClear(nav, m.x, m.z, to.x, to.z, p.r)) { if (!m.retry) m.way = undefined; }
  return moved;
}

// ---------------------------------------------------------------- soft separation (overlaps)
export interface SeparateParams {
  nav?: Nav | null;
  margin?: number;
  valid?: (x: number, z: number) => boolean;
  ignoreId?: string;
  skip?: Body | null;
  maxPush?: number;
}

/**
 * Push a disk out of overlap with other animals and people. The move is only applied when the
 * destination is static-obstacle free and satisfies `valid` (so animals are never pushed into walls,
 * furniture, water, …). Tries rotated push directions to sidestep along a wall. Writes into `out`.
 */
export function separate(
  x: number, z: number, r: number,
  others: readonly Body[] | null | undefined,
  people: readonly PersonCircle[] | null | undefined,
  p: SeparateParams,
  out: Vec2,
): boolean {
  const margin = p.margin ?? WALK_MARGIN;
  let px = 0, pz = 0;
  if (others) {
    for (let i = 0; i < others.length; i++) {
      const o = others[i]!;
      if (p.skip && o === p.skip) continue;
      const dx = x - o.x, dz = z - o.z;
      const rr = r + o.r + margin;
      const d2 = dx * dx + dz * dz;
      if (d2 >= rr * rr) continue;
      let d = Math.sqrt(d2), ux: number, uz: number;
      if (d < 1e-6) {
        const a = (i * 2.399963) % 6.283185;
        ux = Math.cos(a); uz = Math.sin(a); d = 0;
      } else { ux = dx / d; uz = dz / d; }
      const need = rr - d;
      px += ux * need; pz += uz * need;
    }
  }
  if (people) {
    for (let i = 0; i < people.length; i++) {
      const o = people[i]!;
      if (p.ignoreId !== undefined && o.id === p.ignoreId) continue;
      const dx = x - o.x, dz = z - o.z;
      const rr = r + o.r + margin;
      const d2 = dx * dx + dz * dz;
      if (d2 >= rr * rr) continue;
      let d = Math.sqrt(d2), ux: number, uz: number;
      if (d < 1e-6) { ux = 1; uz = 0; d = 0; } else { ux = dx / d; uz = dz / d; }
      const need = rr - d;
      px += ux * need; pz += uz * need;
    }
  }
  if (px === 0 && pz === 0) { out.x = x; out.z = z; return false; }
  const cap = p.maxPush ?? 0.5;
  const mag = Math.hypot(px, pz);
  if (mag > cap) { const k = cap / mag; px *= k; pz *= k; }
  const nav = p.nav ?? null;
  const valid = p.valid;
  const clear = (nx: number, nz: number): boolean => {
    if (nav && !nav.segmentClear(x, z, nx, nz, r)) return false;
    if (valid && !valid(nx, nz)) return false;
    return true;
  };
  const ANGLES = [0, Math.PI / 2, -Math.PI / 2, Math.PI / 4, -Math.PI / 4, (3 * Math.PI) / 4, (-3 * Math.PI) / 4, Math.PI];
  for (let k = 0; k < ANGLES.length; k++) {
    const ang = ANGLES[k]!;
    const ca = Math.cos(ang), sa = Math.sin(ang);
    const qx = px * ca - pz * sa, qz = px * sa + pz * ca;
    for (let f = 0; f < 2; f++) {
      const scale = f === 0 ? 1 : 0.5;
      const nx = x + qx * scale, nz = z + qz * scale;
      if (clear(nx, nz)) { out.x = nx; out.z = nz; return true; }
    }
  }
  out.x = x; out.z = z;
  return false;
}
