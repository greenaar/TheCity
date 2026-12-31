// Terrain for the 3D client: smooth height field from the protocol's elevation, carved river beds,
// flattened building footprints, splat-textured ground with organic (non-grid) transitions,
// a diorama "earth skirt" around the board, and wooden bridges where roads cross water.
import * as THREE from "three";
import { LANDSCAPES, zonesOf, type Landscape } from "../../shared/landscape.ts"; // [Landscapes]
import { TileMesh } from "./tiles.ts"; // [Performance]
import type { Building, Terrain, WorldMap } from "../../shared/protocol.ts";
import { HEIGHT_SCALE } from "./api.ts";
import { groundArrays, groundNoise, LAYER } from "./texlib.ts";
import { quality } from "./quality.ts";
import type { GrassInputs } from "./grass.ts";
import { getTexture } from "./texlib.ts";
import { buildRoadMask } from "./roads.ts";
import { fbm } from "../util.ts";

/** Vertices per tile edge. */
export const R = 3;

const TYPE_LAYER: Record<Terrain, number> = {
  grass: LAYER.grass!, meadow: LAYER.meadow!, forest: LAYER.forest_floor!, water: LAYER.riverbed!,
  sand: LAYER.sand!, rock: LAYER.rock!, field: LAYER.field_soil!, road: LAYER.dirt_road!, plaza: LAYER.cobble!,
};

export interface Bridge {
  /** deck centreline from abutment to abutment (tile coords); may be diagonal */
  x0: number; z0: number; x1: number; z1: number;
  deckY: number;
  /** deck width (world units) */
  w: number;
}

export interface TerrainData {
  W: number; H: number;
  /** vertex grid ((W*R+1) × (H*R+1)) */
  VW: number; VH: number;
  hv: Float32Array;     // terrain height per vertex
  lv: Float32Array;     // water level per vertex (extended everywhere)
  mv: Float32Array;     // water mask per vertex 0..1
  heightAt(x: number, z: number): number;
  waterLevelAt(x: number, z: number): number;
  isWaterTile(x: number, y: number): boolean;
  bridges: Bridge[];
  plaza: { x: number; z: number };
  minimap: HTMLCanvasElement;
  mesh: TileMesh;
  skirt: THREE.Mesh;
  bridgeGroup: THREE.Group;
  uniforms: TerrainUniforms;
  roadChains: [number, number][][];
  /** [Land] explored tiles (255 = known), sampled by the terrain and water shaders */
  knownTex: THREE.DataTexture;
  /** [Land] update the fog of war (WorldMap.known encoding; undefined = everything known) */
  setKnown(known?: string): void;
  /** [Land] is tile (x, y) explored? */
  isKnown(x: number, y: number): boolean;
  /** [World] textures shared with the GPU grass */
  grassInputs: GrassInputs;
  /** [World] per-tile field state char (EconomyView.fields) for the ground under the crops; null = by season */
  setFields(state: ((x: number, y: number) => string | undefined) | null): void;
  /** [World] road surface grade: 0 dirt only, 1 gravel (radius), 2 gravel + stone (inner radius) */
  setRoadGrade(level: number, cx: number, cy: number, R: number): void;
  /** [Paths] the trodden paths changed */
  setTrodden(map: WorldMap): void;
  /** [World] bridge art grade: 1 timber, 2 reinforced timber, 3 stone */
  setBridgeGrade(grade: number): void;
  dispose(): void;
}

/** [Land] decode WorldMap.known (base64 bitmask) into one byte per tile (255 = known) */
/** 99 = nowhere; only maps with mountains have such tops */
const capOf = (map: WorldMap, h: Float32Array) => { const z = zonesOf(map), M = LANDSCAPES.indexOf("mountains"); if (map.land !== "mountains" && !z?.includes(M)) return 99; let top = 0; for (const v of h) if (v > top) top = v; return top * 0.78; };
export function decodeKnown(known: string | undefined, n: number, out: Uint8Array<ArrayBuffer> = new Uint8Array(n)): Uint8Array<ArrayBuffer> {
  if (!known) { out.fill(255); return out; }
  const bin = atob(known);
  for (let i = 0; i < n; i++) out[i] = ((bin.charCodeAt(i >> 3) >> (i & 7)) & 1) ? 255 : 0;
  return out;
}

export interface TerrainUniforms {
  uSnow: { value: number }; /** [Mountains] from this height on some snow stays all year */ uCap: { value: number };
  uWheat: { value: number };
  uVegTint: { value: THREE.Color };
  uTime: { value: number };
  /** x, y = town centre; z = gravel radius, w = stone radius (0 = not built) */
  uRoad: { value: THREE.Vector4 };
}

/** [World] field state char → shader code (b fallow, p ploughed, s sown, g green, h tall, r ripe, v vegetables, f rotting, x stubble, w resting) */
const FIELD_CODE: Record<string, number> = { b: 1, p: 2, s: 3, g: 4, h: 5, r: 6, v: 7, f: 8, x: 9, w: 10 };

const sstep = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** [Small updates] the gentle waves of the open land depend on the place alone: worked out once per map size, not again for every new road */
let waves: { key: string; f: Float32Array } | undefined;
const wavesFor = (W: number, H: number, VW: number, VH: number) => { const key = `${W},${H},${VW}`; if (waves?.key !== key) { const f = new Float32Array(VW * VH); for (let j = 0; j < VH; j++) for (let i = 0; i < VW; i++) f[j * VW + i] = (fbm(i / R * 0.35, j / R * 0.35, 7, 3) - 0.5) * 0.35; waves = { key, f }; } return waves.f; };

/** [Landscapes] what the ground looks like: lush woods, pale coast, blue-green mountains, straw-coloured plains, warm desert */
const TINT: Record<Landscape, [number, number, number]> = { valley: [1, 1, 1], coast: [1.05, 1.04, 0.98], mountains: [0.9, 0.96, 1.04], forest: [0.86, 0.95, 0.84], plains: [1.16, 1.08, 0.78], desert: [1.24, 1.06, 0.8] };
const soften = (a: Float32Array, W: number, H: number) => { const R = 3, t = new Float32Array(a.length), o = new Float32Array(a.length); for (const [src, dst, along] of [[a, t, true], [t, o, false]] as const) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let s = 0; for (let k = -R; k <= R; k++) s += src[along ? y * W + Math.min(W - 1, Math.max(0, x + k)) : Math.min(H - 1, Math.max(0, y + k)) * W + x]!; dst[y * W + x] = s / (2 * R + 1); } return o; };
export function buildTerrain(map: WorldMap, buildings: Building[], maxAniso: number): TerrainData {
  const W = map.width, H = map.height;
  const ti = (x: number, y: number) => y * W + x;
  const tAt = (x: number, y: number): Terrain => map.terrain[ti(Math.max(0, Math.min(W - 1, x)), Math.max(0, Math.min(H - 1, y)))]!;

  // ---- bridges: road tiles crossing a river channel (axis-aligned or diagonal)
  // Water tiles are grouped into connected water bodies; two bodies that touch the same road tile are one
  // river cut in two by a crossing. For each river the water span of every row (and column) is taken,
  // interpolated across the few rows/columns the crossing interrupts, and every road tile lying inside such
  // a span. Works for rivers that bend and for road runs that cross diagonally.
  const compId = new Int32Array(W * H).fill(-1);
  const waterComps: { x: number; y: number }[][] = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (map.terrain[ti(x, y)] !== "water" || compId[ti(x, y)]! >= 0) continue;
    const id = waterComps.length, tiles: { x: number; y: number }[] = [], st: [number, number][] = [[x, y]];
    compId[ti(x, y)] = id;
    while (st.length) {
      const [cx, cy] = st.pop()!;
      tiles.push({ x: cx, y: cy });
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as [number, number][]) {
        const nx = cx + dx, ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const k = ti(nx, ny);
        if (map.terrain[k] === "water" && compId[k]! < 0) { compId[k] = id; st.push([nx, ny]); }
      }
    }
    waterComps.push(tiles);
  }
  const parent = waterComps.map((_, i) => i);
  const findComp = (i: number): number => { while (parent[i] !== i) { parent[i] = parent[parent[i]]!; i = parent[i]!; } return i; };
  const unionComp = (a: number, b: number) => { a = findComp(a); b = findComp(b); if (a !== b) parent[a] = b; };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (map.terrain[ti(x, y)] !== "road") continue;
    let first = -1;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const id = compId[ti(nx, ny)]!;
      if (id < 0) continue;
      if (first < 0) first = id; else unionComp(first, id);
    }
  }
  const rivers = new Map<number, { x: number; y: number }[]>();
  for (let i = 0; i < waterComps.length; i++) {
    const r = findComp(i);
    const g = rivers.get(r);
    if (g) for (const t of waterComps[i]!) g.push(t); else rivers.set(r, [...waterComps[i]!]);
  }
  const bridgeTile = new Uint8Array(W * H);
  const MAX_SPAN = 12; // a river channel is narrow; wider spans are lakes/wide water and must not mark roads
  const markCrossings = (tiles: { x: number; y: number }[], along: "x" | "y") => {
    const n = along === "x" ? H : W;          // rows (along = x) or columns (along = y)
    const span: ([number, number] | null)[] = new Array(n).fill(null);
    for (const t of tiles) {
      const k = along === "x" ? t.y : t.x, v = along === "x" ? t.x : t.y;
      const sp = span[k];
      if (!sp) span[k] = [v, v + 1];
      else { if (v < sp[0]) sp[0] = v; if (v + 1 > sp[1]) sp[1] = v + 1; }
    }
    // ignore wide spans: a crossing is only where the river is a narrow channel, not a lake
    for (let i = 0; i < n; i++) { const sp = span[i]; if (sp && sp[1] - sp[0] > MAX_SPAN) span[i] = null; }
    // interpolate across the rows/columns the crossing interrupts
    for (let i = 0; i < n; i++) {
      if (span[i]) continue;
      let a = i - 1; while (a >= 0 && !span[a]) a--;
      let b = i + 1; while (b < n && !span[b]) b++;
      if (a >= 0 && b < n && b - a <= 6) {
        const u = (i - a) / (b - a), A = span[a]!, B = span[b]!;
        span[i] = [A[0] + (B[0] - A[0]) * u, A[1] + (B[1] - A[1]) * u];
      }
    }
    const lim = along === "x" ? W : H;
    for (let i = 0; i < n; i++) {
      const sp = span[i];
      if (!sp) continue;
      const from = Math.max(0, Math.floor(sp[0])), to = Math.min(lim - 1, Math.floor(sp[1]));
      for (let v = from; v <= to; v++) {
        const x = along === "x" ? v : i, y = along === "x" ? i : v;
        if (map.terrain[ti(x, y)] !== "road") continue;
        const c = v + 0.5;
        if (c > sp[0] + 1e-4 && c < sp[1] - 1e-4) bridgeTile[ti(x, y)] = 1;
      }
    }
  };
  for (const tiles of rivers.values()) { markCrossings(tiles, "x"); markCrossings(tiles, "y"); }
  // a 1-tile-wide river flowing diagonally gives a 2×2 block with water on one diagonal and road on the other:
  // both road tiles cross the channel and are bridge tiles
  for (let y = 1; y < H; y++) for (let x = 1; x < W; x++) {
    const a = map.terrain[ti(x - 1, y - 1)], b = map.terrain[ti(x, y - 1)], c = map.terrain[ti(x - 1, y)], d = map.terrain[ti(x, y)];
    if (a === "water" && d === "water" && b === "road" && c === "road") { bridgeTile[ti(x, y - 1)] = 1; bridgeTile[ti(x - 1, y)] = 1; }
    else if (b === "water" && c === "water" && a === "road" && d === "road") { bridgeTile[ti(x - 1, y - 1)] = 1; bridgeTile[ti(x, y)] = 1; }
  }
  const wet = (x: number, y: number) => {
    const xx = Math.max(0, Math.min(W - 1, x)), yy = Math.max(0, Math.min(H - 1, y));
    return map.terrain[ti(xx, yy)] === "water" || bridgeTile[ti(xx, yy)] === 1;
  };

  // ---- tile fields
  const blur = (src: Float32Array, passes: number, mask?: (x: number, y: number) => boolean) => {
    let a = src.slice(), b = new Float32Array(W * H);
    for (let p = 0; p < passes; p++) {
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        if (mask && !mask(x, y)) { b[ti(x, y)] = a[ti(x, y)]!; continue; }
        let s = 0, n = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx, yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
          if (mask && !mask(xx, yy)) continue;
          const w = dx === 0 && dy === 0 ? 2 : 1;
          s += a[ti(xx, yy)]! * w; n += w;
        }
        b[ti(x, y)] = s / n;
      }
      [a, b] = [b, a];
    }
    return a;
  };
  const hb = blur(Float32Array.from(map.elevation, (e) => e * HEIGHT_SCALE), 3);

  // water level: local minimum of land around each water tile, smoothed along the river
  const lvl = new Float32Array(W * H).fill(0);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!wet(x, y)) continue;
    let m = Infinity;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      const xx = x + dx, yy = y + dy;
      if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
      m = Math.min(m, hb[ti(xx, yy)]!);
    }
    lvl[ti(x, y)] = m - 0.08;
  }
  const lvlS = blur(lvl, 6, (x, y) => wet(x, y));
  // extend water level to all tiles (nearest water tile) + distance
  const dist = new Float32Array(W * H).fill(1e9);
  const lvlE = new Float32Array(W * H);
  const q: number[] = [];
  for (let i = 0; i < W * H; i++) if (wet(i % W, (i / W) | 0)) { dist[i] = 0; lvlE[i] = lvlS[i]!; q.push(i); }
  for (let h = 0; h < q.length; h++) {
    const i = q[h]!, x = i % W, y = (i / W) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const xx = x + dx, yy = y + dy;
      if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
      const j = ti(xx, yy);
      if (dist[j]! > dist[i]! + 1) { dist[j] = dist[i]! + 1; lvlE[j] = lvlE[i]!; q.push(j); }
    }
  }
  if (q.length === 0) lvlE.fill(-10);
  const wmask = Float32Array.from({ length: W * H }, (_, i) => (wet(i % W, (i / W) | 0) ? 1 : 0));

  // bilinear sample of a tile field at world point (tile centres at +0.5)
  const sampleT = (f: Float32Array, X: number, Z: number) => {
    const fx = Math.max(0, Math.min(W - 1.0001, X - 0.5)), fz = Math.max(0, Math.min(H - 1.0001, Z - 0.5));
    const x0 = Math.floor(fx), z0 = Math.floor(fz), tx = fx - x0, tz = fz - z0;
    const x1 = Math.min(W - 1, x0 + 1), z1 = Math.min(H - 1, z0 + 1);
    const a = f[ti(x0, z0)]!, b = f[ti(x1, z0)]!, c = f[ti(x0, z1)]!, d = f[ti(x1, z1)]!;
    return (a * (1 - tx) + b * tx) * (1 - tz) + (c * (1 - tx) + d * tx) * tz;
  };

  // ---- vertex grid
  const VW = W * R + 1, VH = H * R + 1;
  const vi = (i: number, j: number) => j * VW + i;
  const hv = new Float32Array(VW * VH), lv = new Float32Array(VW * VH), mv = new Float32Array(VW * VH);
  const roadish = new Float32Array(VW * VH);
  const roadF = Float32Array.from(map.terrain, (t) => (t === "road" || t === "plaza" ? 1 : 0));
  // [Ground] a road lies level across its width: its height is taken along the road, not from the slope beside it. Rock stands out of the ground.
  const rockF = Float32Array.from(map.terrain, (t) => (t === "rock" ? 1 : 0)), level = hb.slice();
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (roadF[ti(x, y)]) { let s = 0, n = 0; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < W && yy < H && roadF[ti(xx, yy)]) { s += hb[ti(xx, yy)]!; n++; } } level[ti(x, y)] = s / n; }
  const wave = wavesFor(W, H, VW, VH);
  for (let j = 0; j < VH; j++) for (let i = 0; i < VW; i++) {
    const X = i / R, Z = j / R;
    let h = sampleT(hb, X, Z);
    const m = sampleT(wmask, X, Z);
    const L = sampleT(lvlE, X, Z);
    const d = sampleT(dist, X, Z);
    roadish[vi(i, j)] = sampleT(roadF, X, Z);
    // gentle painterly undulation on open land
    h += wave[vi(i, j)]! * (1 - roadish[vi(i, j)]! * 0.7);
    const rk = sampleT(rockF, X, Z), rd = sstep(0.05, 0.6, roadish[vi(i, j)]!); if (rd > 0) h += (sampleT(level, X, Z) - sampleT(hb, X, Z)) * rd;
    if (rk > 0) h += sstep(0.25, 0.95, rk) * (1 - rd) * (0.16 + fbm(X * 1.1, Z * 1.1, 23, 2) * 0.42);
    if (d < 3.5) h = Math.max(h, L + 0.14 * (1 - sstep(0.3, 0.7, m)) + 0.03 * Math.max(0, 3.5 - d));
    const t = sstep(0.28, 0.72, m);
    hv[vi(i, j)] = t > 0 ? h * (1 - t) + (L - 0.42 - (fbm(X * 0.7, Z * 0.7, 9, 2) - 0.5) * 0.15) * t : h;
    lv[vi(i, j)] = L;
    mv[vi(i, j)] = m;
  }

  // ---- flatten building footprints (soft edges)
  const flatW = new Float32Array(VW * VH);
  const flatH = new Float32Array(VW * VH);
  for (const b of buildings) {
    // target: mean height over the footprint
    let s = 0, n = 0;
    for (let j = Math.floor(b.y * R); j <= Math.ceil((b.y + b.h) * R); j++) for (let i = Math.floor(b.x * R); i <= Math.ceil((b.x + b.w) * R); i++) {
      if (i < 0 || j < 0 || i >= VW || j >= VH) continue;
      s += hv[vi(i, j)]!; n++;
    }
    if (!n) continue;
    const target = s / n;
    const pad = 1.6;
    const x0 = b.x - 0.25, x1 = b.x + b.w + 0.25, z0 = b.y - 0.25, z1 = b.y + b.h + 0.25;
    for (let j = Math.floor((z0 - pad) * R); j <= Math.ceil((z1 + pad) * R); j++) for (let i = Math.floor((x0 - pad) * R); i <= Math.ceil((x1 + pad) * R); i++) {
      if (i < 0 || j < 0 || i >= VW || j >= VH) continue;
      const X = i / R, Z = j / R;
      const dx = Math.max(x0 - X, 0, X - x1), dz = Math.max(z0 - Z, 0, Z - z1);
      const dd = Math.hypot(dx, dz);
      const w = 1 - sstep(0, pad, dd);
      const k = vi(i, j);
      if (w > flatW[k]!) { flatW[k] = w; flatH[k] = target; }
    }
  }
  for (let k = 0; k < hv.length; k++) if (flatW[k]! > 0 && mv[k]! < 0.5) hv[k] = hv[k]! * (1 - flatW[k]!) + flatH[k]! * flatW[k]!;

  // one smoothing pass on land (keeps the river carve crisp)
  {
    const tmp = hv.slice();
    for (let j = 1; j < VH - 1; j++) for (let i = 1; i < VW - 1; i++) {
      const k = vi(i, j);
      if (flatW[k]! > 0.95) continue;
      tmp[k] = (hv[k]! * 4 + hv[k - 1]! + hv[k + 1]! + hv[k - VW]! + hv[k + VW]!) / 8;
    }
    hv.set(tmp);
  }

  /** Ground height from the height field (riverbed under bridges); `heightAt` layers the deck on top. */
  const groundAt = (x: number, z: number) => {
    const fx = Math.max(0, Math.min(VW - 1.0001, x * R)), fz = Math.max(0, Math.min(VH - 1.0001, z * R));
    const i0 = Math.floor(fx), j0 = Math.floor(fz), tx = fx - i0, tz = fz - j0;
    const a = hv[vi(i0, j0)]!, b = hv[vi(i0 + 1, j0)]!, c = hv[vi(i0, j0 + 1)]!, d = hv[vi(i0 + 1, j0 + 1)]!;
    // match the triangle split used by the mesh (diagonal from (i0,j0+1) to (i0+1,j0))
    if (tx + tz <= 1) return a + (b - a) * tx + (c - a) * tz;
    return d + (c - d) * (1 - tx) + (b - d) * (1 - tz);
  };
  const waterLevelAt = (x: number, z: number) => sampleT(lvlE, x, z);

  // ---- terrain mesh
  const pos = new Float32Array(VW * VH * 3);
  for (let j = 0; j < VH; j++) for (let i = 0; i < VW; i++) {
    const k = vi(i, j);
    pos[k * 3] = i / R; pos[k * 3 + 1] = hv[k]!; pos[k * 3 + 2] = j / R;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  { // vertex normals, weighted by area like computeVertexNormals (the tiles make their own index)
    const nr = new Float32Array(VW * VH * 3), add = (a: number, b: number, c: number) => {
      const ux = pos[b * 3]! - pos[a * 3]!, uy = pos[b * 3 + 1]! - pos[a * 3 + 1]!, uz = pos[b * 3 + 2]! - pos[a * 3 + 2]!, wx = pos[c * 3]! - pos[a * 3]!, wy = pos[c * 3 + 1]! - pos[a * 3 + 1]!, wz = pos[c * 3 + 2]! - pos[a * 3 + 2]!, x = uy * wz - uz * wy, y = uz * wx - ux * wz, z = ux * wy - uy * wx;
      for (const k of [a, b, c]) { nr[k * 3]! += x; nr[k * 3 + 1]! += y; nr[k * 3 + 2]! += z; }
    };
    for (let j = 0; j < VH - 1; j++) for (let i = 0; i < VW - 1; i++) { const a = vi(i, j), b = vi(i + 1, j), c = vi(i, j + 1), d = vi(i + 1, j + 1); add(a, c, b); add(b, c, d); }
    geo.setAttribute("normal", new THREE.BufferAttribute(nr, 3)); geo.normalizeNormals();
  }
  { // [World] per vertex: height above the nearest water level, distance to water (tiles) for banks/wetness
    const sh = new Float32Array(VW * VH * 2);
    for (let j = 0; j < VH; j++) for (let i = 0; i < VW; i++) { const k = vi(i, j); sh[k * 2] = hv[k]! - lv[k]!; sh[k * 2 + 1] = sampleT(dist, i / R, j / R); }
    geo.setAttribute("aShore", new THREE.BufferAttribute(sh, 2));
  }
  geo.computeBoundingSphere();

  // terrain type texture (one texel per tile)
  const roads = buildRoadMask(map, (x, y) => bridgeTile[ti(x, y)] === 1);
  const types = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const t = map.terrain[ti(x, y)]!;
    if (bridgeTile[ti(x, y)]) { types[ti(x, y)] = LAYER.riverbed!; continue; }
    if (t === "road" || t === "plaza") {
      // roads/plaza are painted from the smooth masks; underneath use the surrounding ground type
      const count = new Map<number, number>();
      for (let r = 1; r <= 2; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        const nt = tAt(x + dx, y + dy);
        if (nt === "road" || nt === "plaza" || nt === "water" || nt === "rock") continue;
        const l = nt === "field" ? LAYER.grass! : TYPE_LAYER[nt];
        count.set(l, (count.get(l) ?? 0) + 1);
      }
      let best = LAYER.grass!, bn = 0;
      for (const [l, n] of count) if (n > bn) { bn = n; best = l; }
      types[ti(x, y)] = best;
      continue;
    }
    types[ti(x, y)] = TYPE_LAYER[t];
  }
  // building footprints read as trodden ground/grass under the house
  const typeTex = new THREE.DataTexture(types, W, H, THREE.RedFormat, THREE.UnsignedByteType);
  typeTex.magFilter = typeTex.minFilter = THREE.NearestFilter;
  typeTex.needsUpdate = true;
  // [Land] fog of war: explored tiles (linear filtering gives soft edges)
  const knownData = decodeKnown(map.known, W * H);
  const knownTex = new THREE.DataTexture(knownData, W, H, THREE.RedFormat, THREE.UnsignedByteType);
  knownTex.magFilter = knownTex.minFilter = THREE.LinearFilter;
  knownTex.needsUpdate = true;

  // [Landscapes] a tint per landscape (half = unchanged), smoothed so that one fades into the next
  const zones = zonesOf(map), home = LANDSCAPES.indexOf(map.land ?? "valley"), zd = new Uint8Array(W * H * 4); { let f = [0, 1, 2].map((c) => Float32Array.from({ length: W * H }, (_, i) => TINT[LANDSCAPES[zones ? zones[i]! : home]!]![c]!)); if (zones) f = f.map((a) => soften(soften(a, W, H), W, H)); for (let i = 0; i < W * H; i++) { for (let c = 0; c < 3; c++) zd[i * 4 + c] = Math.round(f[c]![i]! * 127.5); zd[i * 4 + 3] = 255; } }
  const zoneTex = new THREE.DataTexture(zd, W, H, THREE.RGBAFormat, THREE.UnsignedByteType); zoneTex.magFilter = zoneTex.minFilter = THREE.LinearFilter; zoneTex.needsUpdate = true;
  const uniforms: TerrainUniforms = {
    uSnow: { value: 0 },
    uCap: { value: capOf(map, hv) },
    uWheat: { value: 0 },
    uVegTint: { value: new THREE.Color(1, 1, 1) },
    uTime: { value: 0 },
    uRoad: { value: new THREE.Vector4(0, 0, 0, 0) },
  };
  // [World] field states per tile (0 = by season; see FIELD_CODE)
  const fieldData = new Uint8Array(W * H);
  const fieldTex = new THREE.DataTexture(fieldData, W, H, THREE.RedFormat, THREE.UnsignedByteType);
  fieldTex.magFilter = fieldTex.minFilter = THREE.NearestFilter;
  fieldTex.needsUpdate = true;
  const arrays = groundArrays(maxAniso);
  const layers = arrays.albedo;
  const noise = groundNoise();
  const HQ = quality === "niedrig" ? 0 : 1;
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.94, metalness: 0 });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms, {
      uLayers: { value: layers }, uNrm: { value: arrays.normal }, uTypes: { value: typeTex }, uNoise: { value: noise },
      uMapSize: { value: new THREE.Vector2(W, H) },
      uRoadMask: { value: roads.tex },
      uKnown: { value: knownTex }, // [Land]
      uZone: { value: zoneTex }, // [Landscapes]
      uField: { value: fieldTex }, // [World]
    });
    sh.defines = { ...(sh.defines ?? {}), WELT_HQ: HQ };
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec2 aShore;\nvarying vec3 vWPos;\nvarying vec3 vWNrm;\nvarying vec2 vShore;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvWNrm = normalize(mat3(modelMatrix) * objectNormal);\nvShore = aShore;");
    const L = LAYER;
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>
varying vec3 vWPos;
varying vec3 vWNrm;
varying vec2 vShore;
uniform highp sampler2DArray uLayers;
uniform highp sampler2DArray uNrm;
uniform sampler2D uTypes;
uniform sampler2D uNoise;
uniform sampler2D uRoadMask;
uniform sampler2D uKnown;
uniform sampler2D uZone;
uniform sampler2D uField;
uniform vec2 uMapSize;
uniform float uSnow;
uniform float uCap;
uniform float uWheat;
uniform vec3 uVegTint;
uniform vec4 uRoad;
float tTypeAt(vec2 c) { return floor(texelFetch(uTypes, ivec2(clamp(c, vec2(0.0), uMapSize - 1.0)), 0).r * 255.0 + 0.5); }
float tFieldAt(vec2 c) { return floor(texelFetch(uField, ivec2(clamp(c, vec2(0.0), uMapSize - 1.0)), 0).r * 255.0 + 0.5); }
float layerScale(float l) {
  return l <= ${L.meadow}.0 ? 0.62 : l == ${L.forest_floor}.0 ? 0.42 : l == ${L.cobble}.0 ? 0.5 : l == ${L.riverbed}.0 ? 0.5
    : (l == ${L.field_soil}.0 || l == ${L.field_wheat}.0 || l == ${L.field_stubble}.0) ? 0.36 : l == ${L.rock}.0 ? 0.28 : l == ${L.snow}.0 ? 0.3 : 0.4;
}
// stochastic anti-tiling: a second, rotated + shifted sample blended in by a macro noise; normals rotated back
const mat2 TROT = mat2(0.6, 0.8, -0.8, 0.6);
void sampleLayer(float l, vec2 wp, float macro, out vec3 c, out vec3 nh) {
  float sc = layerScale(l);
  vec2 uv = wp * sc;
  vec4 a = texture(uLayers, vec3(uv, l), 0.4);
#if WELT_HQ == 1
  vec2 uv2 = TROT * uv * 0.83 + 0.37;
  vec4 b = texture(uLayers, vec3(uv2, l), 1.0);
  vec4 na = texture(uNrm, vec3(uv, l));
  vec4 nb = texture(uNrm, vec3(uv2, l));
  float w = smoothstep(0.3, 0.7, macro);
  // height-aware blend: the taller feature (stone, tuft) wins in the transition
  w = clamp(w + (nb.b - na.b) * 1.2 * w * (1.0 - w) * 4.0, 0.0, 1.0);
  c = mix(a.rgb, b.rgb, w);
  vec2 nxa = na.rg * 2.0 - 1.0, nxb = (nb.rg * 2.0 - 1.0) * TROT;
  nh = vec3(mix(nxa, nxb, w), mix(na.b, nb.b, w));
#else
  c = a.rgb; nh = vec3(0.0, 0.0, dot(a.rgb, vec3(0.33)));
#endif
}
float isVeg(float l) { return l <= ${L.forest_floor}.0 ? 1.0 : 0.0; }
float isPath(float l) { return (l == ${L.dirt_road}.0 || l == ${L.cobble}.0) ? 1.0 : 0.0; }
float layerRough(float l) { return l == ${L.rock}.0 ? 0.82 : l == ${L.cobble}.0 ? 0.8 : l == ${L.snow}.0 ? 0.7 : l == ${L.sand}.0 ? 0.9 : 0.95; }
// one ground layer incl. painterly grading, meadow flowers and field states
void layerCol(float l0, vec2 wp, float macro, vec2 tile, out vec3 c, out vec3 nh) {
  float l = l0 == ${L.meadow}.0 ? ${L.grass}.0 : l0;
  sampleLayer(l, wp, macro, c, nh);
  if (l == ${L.field_soil}.0) {
    float fc = tFieldAt(tile);
    vec3 c2, n2;
    if (fc < 0.5) {
      if (uWheat > 0.01) { sampleLayer(${L.field_wheat}.0, wp, macro, c2, n2); c = mix(c, c2, uWheat); nh = mix(nh, n2, uWheat); }
    } else if (fc < 1.5 || fc > 9.5) {          // b fallow / w resting: grassy fallow
      sampleLayer(${L.grass}.0, wp, macro, c2, n2);
      float g = smoothstep(0.35, 0.65, texture(uNoise, wp * 0.6).g + 0.15);
      c = mix(c, c2 * vec3(1.0, 0.98, 0.82), g * 0.75); nh = mix(nh, n2, g * 0.75);
    } else if (fc < 2.5) {                       // p ploughed: fresh, dark, moist
      c *= vec3(0.82, 0.8, 0.78);
    } else if (fc < 3.5) {                       // s sown: a hint of green
      float rows = smoothstep(0.6, 0.95, sin(wp.y * 9.4) * 0.5 + 0.5) * smoothstep(0.4, 0.7, texture(uNoise, wp * 2.1).g);
      c = mix(c, vec3(0.42, 0.56, 0.22), rows * 0.45);
    } else if (fc < 5.5) {                       // g green / h tall: green rows closing up
      float k = fc < 4.5 ? 0.55 : 0.85;
      sampleLayer(${L.grass}.0, wp * 1.3, macro, c2, n2);
      float rows = smoothstep(0.35 - k * 0.3, 0.9 - k * 0.3, sin(wp.y * 9.4) * 0.5 + 0.5);
      c = mix(c, c2 * vec3(0.95, 1.05, 0.75), rows * k); nh = mix(nh, n2, rows * k);
    } else if (fc < 6.5) {                       // r ripe grain
      sampleLayer(${L.field_wheat}.0, wp, macro, c2, n2); c = c2; nh = n2;
    } else if (fc < 7.5) {                       // v ripe vegetables: dark green rows
      float rows = smoothstep(0.3, 0.7, sin(wp.y * 9.4) * 0.5 + 0.5);
      sampleLayer(${L.grass}.0, wp * 1.6, macro, c2, n2);
      c = mix(c, c2 * vec3(0.7, 0.85, 0.6), rows * 0.8);
    } else if (fc < 8.5) {                       // f faulend: greyish brown, collapsed
      sampleLayer(${L.field_wheat}.0, wp, macro, c2, n2);
      float lum = dot(c2, vec3(0.3, 0.59, 0.11));
      c = mix(c, vec3(lum) * vec3(0.78, 0.7, 0.55), 0.7);
    } else {                                     // x Stoppeln
      sampleLayer(${L.field_stubble}.0, wp, macro, c2, n2); c = c2; nh = n2;
    }
  }
  if (l <= ${L.forest_floor}.0) {
    // richer, warmer, consistent greens with a slow warm/cool drift
    float lum = dot(c, vec3(0.3, 0.59, 0.11));
    c = mix(vec3(lum), c, 1.12) * vec3(1.0, 1.02, 0.9);
    c = mix(c, c * vec3(1.08, 1.02, 0.84), smoothstep(0.3, 0.7, macro) * 0.5);
  }
  if (l0 == ${L.meadow}.0) {
    c *= vec3(1.04, 1.03, 0.92);
    vec3 m = texture(uLayers, vec3(wp * 0.9, ${L.meadow}.0), 0.0).rgb;
    vec3 g = texture(uLayers, vec3(wp * 0.9, ${L.meadow}.0), 4.0).rgb;
    float fl = smoothstep(0.22, 0.4, dot(m - g, vec3(0.33)));
    float clump = smoothstep(0.45, 0.7, texture(uNoise, wp * 0.17).r);
    c = mix(c, m * 1.05, fl * clump * 0.8);
  }
}
`)
      .replace("#include <map_fragment>", `
float tWet = 0.0; float tRough = 0.95;
vec3 tNrmW = normalize(vWNrm);
{
  vec2 wp = vWPos.xz;
  vec4 nz = texture(uNoise, wp * 0.09);
  vec4 nz2 = texture(uNoise, wp * 0.31 + 0.5);
  float macro = texture(uNoise, wp * 0.021).b;
  float macro2 = texture(uNoise, wp * 0.0061 + 0.21).r;
  vec2 jit = (vec2(nz.r, nz.b) - 0.5) * 1.1 + (nz2.rg - 0.5) * 0.45;
  vec2 pp = wp + jit - 0.5;
  vec2 c0 = floor(pp); vec2 f = fract(pp);
  float t00 = tTypeAt(c0), t10 = tTypeAt(c0 + vec2(1.0, 0.0)), t01 = tTypeAt(c0 + vec2(0.0, 1.0)), t11 = tTypeAt(c0 + vec2(1.0, 1.0));
  vec3 col; vec3 nh;
  float veg, path, rough;
  if (t00 == t10 && t00 == t01 && t00 == t11) {
    layerCol(t00, wp, macro, c0, col, nh); veg = isVeg(t00); path = isPath(t00); rough = layerRough(t00);
  } else {
    vec3 c00, c10, c01, c11, n00, n10, n01, n11;
    layerCol(t00, wp, macro, c0, c00, n00); layerCol(t10, wp, macro, c0 + vec2(1.0, 0.0), c10, n10);
    layerCol(t01, wp, macro, c0 + vec2(0.0, 1.0), c01, n01); layerCol(t11, wp, macro, c0 + vec2(1.0, 1.0), c11, n11);
    float w00 = (1.0 - f.x) * (1.0 - f.y), w10 = f.x * (1.0 - f.y), w01 = (1.0 - f.x) * f.y, w11 = f.x * f.y;
    // height-based blending: taller texels (stones, tufts, clods) poke through first
    float h00 = w00 + n00.z * 0.45, h10 = w10 + n10.z * 0.45, h01 = w01 + n01.z * 0.45, h11 = w11 + n11.z * 0.45;
    float hm = max(max(h00, h10), max(h01, h11)) - 0.14;
    w00 = max(h00 - hm, 0.0); w10 = max(h10 - hm, 0.0); w01 = max(h01 - hm, 0.0); w11 = max(h11 - hm, 0.0);
    float ws = w00 + w10 + w01 + w11 + 1e-5;
    col = (c00 * w00 + c10 * w10 + c01 * w01 + c11 * w11) / ws;
    nh = (n00 * w00 + n10 * w10 + n01 * w01 + n11 * w11) / ws;
    veg = (isVeg(t00) * w00 + isVeg(t10) * w10 + isVeg(t01) * w01 + isVeg(t11) * w11) / ws;
    path = (isPath(t00) * w00 + isPath(t10) * w10 + isPath(t01) * w01 + isPath(t11) * w11) / ws;
    rough = (layerRough(t00) * w00 + layerRough(t10) * w10 + layerRough(t01) * w01 + layerRough(t11) * w11) / ws;
  }
  // smooth roads + plaza from the centreline masks: soft worn edges, grass tufts creeping in
  vec4 rmk = texture(uRoadMask, wp / uMapSize);
  float enz = (nz2.b - 0.5) * 0.38 + (nz.r - 0.5) * 0.22;
  float tuft = smoothstep(0.55, 0.78, texture(uNoise, wp * 1.9 + 0.3).g + nz2.r * 0.25);
  float roadRaw = rmk.r + enz;
  float road = smoothstep(0.34, 0.6, roadRaw);
  road *= 1.0 - tuft * (1.0 - smoothstep(0.5, 0.85, roadRaw)) * 0.9;
  float plz = smoothstep(0.38, 0.62, rmk.g + enz * 1.3);
  plz *= 1.0 - tuft * (1.0 - smoothstep(0.55, 0.9, rmk.g + enz)) * 0.8;
  float rim = clamp(max(roadRaw, rmk.g + enz) * 2.2, 0.0, 1.0) * (1.0 - max(road, plz));
  col *= 1.0 - rim * 0.16;                       // trodden, slightly darker and drier verge
  col = mix(col, col * vec3(1.06, 1.0, 0.86), rim * 0.4);
  vec3 rc, rn;
  // [Paths] trodden paths and the playground: bare, dry earth with ragged edges
  float trod = smoothstep(0.22, 0.62, rmk.a + enz * 0.7) * (1.0 - tuft * (1.0 - smoothstep(0.6, 0.95, rmk.a)) * 0.7);
  if (trod > 0.001) {
    layerCol(${L.dirt_road}.0, wp * 1.25 + 3.7, macro, c0, rc, rn);
    col = mix(col, rc * vec3(1.05, 1.0, 0.93), trod * 0.92); nh = mix(nh, rn, trod * 0.8); rough = mix(rough, 0.95, trod);
  }
  if (road > 0.001) {
    layerCol(${L.dirt_road}.0, wp, macro, c0, rc, rn);
    // [World] roads develop: dirt → gravel → stone (outwards from the town centre, soft edges)
    if (rmk.b > 0.02) { // [Village life] gravel road to a village
      vec3 gc, gn; sampleLayer(${L.riverbed}.0, wp * 1.55, macro, gc, gn);
      float gv = smoothstep(0.25, 0.7, rmk.b); rc = mix(rc, gc * vec3(1.06, 1.0, 0.9), gv); rn = mix(rn, gn, gv);
    }
    if (uRoad.z > 0.5) {
      float rd = distance(wp, uRoad.xy) + (nz.g - 0.5) * 1.7 + (nz2.r - 0.5) * 0.8;
      float gr = smoothstep(uRoad.z, uRoad.z - 1.8, rd);
      if (gr > 0.001) {
        vec3 gc, gn; sampleLayer(${L.riverbed}.0, wp * 1.55, macro, gc, gn);
        gc *= vec3(1.06, 1.0, 0.9); // warm gravel tone over the pebble riverbed texture
        rc = mix(rc, gc, gr); rn = mix(rn, gn, gr);
      }
      if (uRoad.w > 0.5) {
        float st = smoothstep(uRoad.w, uRoad.w - 1.5, rd);
        if (st > 0.001) {
          vec3 tc, tn; sampleLayer(${L.cobble}.0, wp, macro, tc, tn);
          rc = mix(rc, tc, st); rn = mix(rn, tn, st);
        }
      }
    }
    col = mix(col, rc, road); nh = mix(nh, rn, road); rough = mix(rough, 0.92, road);
  }
  if (plz > 0.001) { layerCol(${L.cobble}.0, wp, macro, c0, rc, rn); col = mix(col, rc, plz); nh = mix(nh, rn, plz); rough = mix(rough, 0.78, plz); }
  float onPath = max(max(road, plz), trod);
  veg *= 1.0 - onPath;
  path = max(path, onPath);
  vec3 n = normalize(vWNrm);
  // riverbanks: pebbles + sand near the water line, wet and darker right at the edge
  float shore = vShore.x + (nz.g - 0.5) * 0.08, near = 1.0 - smoothstep(1.2, 2.6, vShore.y);
  float bank = (1.0 - smoothstep(0.08, 0.32, shore)) * near * (1.0 - onPath * 0.6);
  if (bank > 0.001) {
    vec3 bc, bn, sc2, sn2;
    sampleLayer(${L.riverbed}.0, wp, macro, bc, bn);
    sampleLayer(${L.sand}.0, wp, macro, sc2, sn2);
    float sandy = smoothstep(0.35, 0.65, nz2.g + shore * 1.5);
    bc = mix(bc, sc2, sandy * 0.6); bn = mix(bn, sn2, sandy * 0.6);
    float bk = smoothstep(0.0, 0.6, bank + (bn.z - 0.5) * 0.5);
    col = mix(col, bc, bk); nh = mix(nh, bn, bk); veg *= 1.0 - bk;
  }
  tWet = (1.0 - smoothstep(-0.02, 0.14, shore)) * near;
  // steep slopes show rock (triplanar so cliffs don't stretch)
  float slope = 1.0 - n.y;
  float rk = smoothstep(0.2, 0.4, slope + (nz.g - 0.5) * 0.15) * (1.0 - onPath);
  if (rk > 0.001) {
    vec3 an = abs(n); an = pow(an, vec3(4.0)); an /= an.x + an.y + an.z;
    float sc = 0.28;
    vec4 ry = texture(uLayers, vec3(wp * sc, ${L.rock}.0));
    vec4 rx = texture(uLayers, vec3(vWPos.zy * sc, ${L.rock}.0));
    vec4 rz = texture(uLayers, vec3(vWPos.xy * sc, ${L.rock}.0));
    vec3 rcol = rx.rgb * an.x + ry.rgb * an.y + rz.rgb * an.z;
    col = mix(col, rcol, rk); rough = mix(rough, 0.85, rk); veg *= 1.0 - rk;
#if WELT_HQ == 1
    vec4 rny = texture(uNrm, vec3(wp * sc, ${L.rock}.0));
    nh.xy = mix(nh.xy, (rny.rg * 2.0 - 1.0) * 1.5, rk);
#endif
  }
  // seasonal grading on vegetation
  col = mix(col, col * uVegTint, veg);
  col *= mix(vec3(1.0), texture(uZone, wp / uMapSize).rgb * 2.0, 1.0 - max(road, plz) * 0.8);
  // painterly macro variation: patches of lusher / drier ground
  col *= 0.92 + 0.15 * macro;
  col = mix(col, col * vec3(1.06, 1.02, 0.86), veg * smoothstep(0.55, 0.8, macro2) * 0.6);
  col = mix(col, col * vec3(0.9, 1.04, 1.0), veg * (1.0 - smoothstep(0.2, 0.45, macro2)) * 0.5);
  // wet ground: darker, more saturated, glossier
  col *= 1.0 - tWet * 0.38;
  rough = mix(rough, 0.42, tWet);
  // snow on upward faces, patchy at the edges
  float sn = uSnow * smoothstep(0.6, 0.9, n.y) * smoothstep(0.25, 0.55, nz.g * 0.6 + uSnow * 0.55 - path * 0.45 + nh.z * 0.2);
  // [Mountains] the highest tops keep some of their snow all year, in hollows and streaks
  sn = max(sn, smoothstep(uCap, uCap + 0.3, vWPos.y + (nz.g - 0.5) * 0.25) * smoothstep(0.5, 0.8, n.y) * smoothstep(0.42, 0.56, macro * 0.6 + macro2 * 0.4 + (nz.g - 0.5) * 0.3) * 0.92);
  sn *= 1.0 - path * 0.45;
  sn *= 1.0 - tWet * 0.7;
  vec3 snc = texture(uLayers, vec3(wp * 0.2, ${L.snow}.0)).rgb * 1.05;
  col = mix(col, snc, sn);
  nh.xy *= 1.0 - sn * 0.6;
  rough = mix(rough, 0.75, sn);
  // [Land] unexplored land: darker, desaturated, bluish haze with a ragged edge
  float kn = texture(uKnown, (wp + (nz.rg - 0.5) * 1.8) / uMapSize).r;
  float fogA = 1.0 - smoothstep(0.15, 0.85, kn);
  vec3 hz = vec3(dot(col, vec3(0.3, 0.59, 0.11))) * vec3(0.52, 0.58, 0.7);
  col = mix(col, hz, fogA * 0.82);
  diffuseColor.rgb *= col;
  tRough = rough;
#if WELT_HQ == 1
  // perturb the world normal with the splatted detail normal (tangent ≈ world X, bitangent ≈ world Z)
  tNrmW = normalize(n + vec3(nh.x, 0.0, nh.y) * (0.5 - veg * 0.22) * (1.0 - fogA * 0.8));
#endif
}
`)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = tRough;")
      .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\nnormal = normalize((viewMatrix * vec4(tNrmW, 0.0)).xyz);");
  };
  mat.customProgramCacheKey = () => "terrain-splat-welt-" + HQ;
  const mesh = new TileMesh(geo, mat, VW, VH, R); // [Performance] casts no shadow: self-shadowing terrain bleeds into dark blobs
  mesh.name = "terrain";

  // ---- skirt (diorama board edge)
  const skirt = buildSkirt(W, H, VW, VH, (i, j) => Math.max(hv[vi(i, j)]!, mv[vi(i, j)]! > 0.4 ? lv[vi(i, j)]! - 0.02 : -99));

  // ---- bridges: group bridge tiles into spans, abutment to abutment (axis-aligned or diagonal)
  const bridges: Bridge[] = [];
  const bridgeEndsOf = new Map<Bridge, [number, number]>();
  {
    const seen = new Uint8Array(W * H);
    const dirs8: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
    const roadAt = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < H && map.terrain[ti(x, y)] === "road";
    const BANK_EXT = 0.7; // how far the deck reaches onto the banks
    for (let sy = 0; sy < H; sy++) for (let sx = 0; sx < W; sx++) {
      if (!bridgeTile[ti(sx, sy)] || seen[ti(sx, sy)]) continue;
      // collect the connected bridge tiles (8-neighbourhood, so diagonal steps connect)
      const comp: [number, number][] = [];
      const stack: [number, number][] = [[sx, sy]]; seen[ti(sx, sy)] = 1;
      while (stack.length) {
        const [cx0, cy0] = stack.pop()!;
        comp.push([cx0, cy0]);
        for (const [dx, dy] of dirs8) {
          const nx = cx0 + dx, ny = cy0 + dy;
          if (nx < 0 || ny < 0 || nx >= W || ny >= H || seen[ti(nx, ny)] || !bridgeTile[ti(nx, ny)]) continue;
          seen[ti(nx, ny)] = 1; stack.push([nx, ny]);
        }
      }
      // direction of the span: farthest pair of bridge tiles; for a single tile the two opposite bank roads give it
      let ux = 1, uy = 0;
      if (comp.length > 1) {
        let best = -1, ax = comp[0]!, bx = comp[0]!;
        for (const a of comp) for (const b of comp) {
          const d = (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;
          if (d > best) { best = d; ax = a; bx = b; }
        }
        ux = bx[0] - ax[0]; uy = bx[1] - ax[1];
      } else {
        const t0 = comp[0]!, nbr: [number, number][] = [];
        for (const [dx, dy] of dirs8) {
          const nx = t0[0] + dx, ny = t0[1] + dy;
          if (roadAt(nx, ny) && !bridgeTile[ti(nx, ny)]) nbr.push([dx, dy]);
        }
        let bestDot = 2;
        for (const a of nbr) for (const b of nbr) {
          const dot = a[0] * b[0] + a[1] * b[1];
          if (dot < bestDot) { bestDot = dot; ux = b[0] - a[0]; uy = b[1] - a[1]; }
        }
      }
      { const l = Math.hypot(ux, uy) || 1; ux /= l; uy /= l; }
      // span along the direction through the tile centres, plus half a tile + the bank extension at each end
      let lo = Infinity, hi = -Infinity;
      for (const [tx, ty] of comp) { const p = (tx + 0.5) * ux + (ty + 0.5) * uy; if (p < lo) lo = p; if (p > hi) hi = p; }
      const halfTile = 0.5 * (Math.abs(ux) + Math.abs(uy)); // extent of a square tile along the span direction
      const along0 = lo - halfTile - BANK_EXT, along1 = hi + halfTile + BANK_EXT;
      const mx = comp.reduce((n, [tx]) => n + tx + 0.5, 0) / comp.length, my = comp.reduce((n, [, ty]) => n + ty + 0.5, 0) / comp.length;
      const C = mx * ux + my * uy;
      const b: Bridge = {
        x0: mx + ux * (along0 - C), z0: my + uy * (along0 - C),
        x1: mx + ux * (along1 - C), z1: my + uy * (along1 - C),
        deckY: 0, w: 0.9,
      };
      const e0 = groundAt(b.x0, b.z0), e1 = groundAt(b.x1, b.z1);
      b.deckY = Math.max(e0, e1, waterLevelAt((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2) + 0.3) + 0.06;
      bridges.push(b);
      bridgeEndsOf.set(b, [e0, e1]);
    }
  }
  const bridgeGroup = new THREE.Group();
  let bridgeGradeNow = -1;
  const rebuildBridges = (grade: number) => {
    if (grade === bridgeGradeNow) return;
    bridgeGradeNow = grade;
    for (const ch of [...bridgeGroup.children]) {
      bridgeGroup.remove(ch);
      ch.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } });
    }
    for (const b of bridges) bridgeGroup.add(buildBridge(b, bridgeEndsOf.get(b)!, maxAniso, grade));
  };
  rebuildBridges(1);

  // walk surface: the deck where a point lies over a bridge footprint, otherwise the ground
  // (people, animals, carts and the camera all sample this, so they ride the deck, not the riverbed)
  const heightAt = (x: number, z: number) => {
    for (const b of bridges) {
      const dx = b.x1 - b.x0, dz = b.z1 - b.z0, L2 = dx * dx + dz * dz || 1;
      const s = ((x - b.x0) * dx + (z - b.z0) * dz) / L2;
      if (s < 0 || s > 1) continue;
      const lat = Math.abs((x - b.x0) * dz - (z - b.z0) * dx) / Math.sqrt(L2);
      if (lat > b.w / 2 + 0.06) continue;
      const ends = bridgeEndsOf.get(b)!;
      return bridgeDeckY(b, ends[0], ends[1], s);
    }
    return groundAt(x, z);
  };

  // plaza centre
  let px = 0, pz = 0, pn = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (map.terrain[ti(x, y)] === "plaza") { px += x + 0.5; pz += y + 0.5; pn++; }
  const plaza = pn ? { x: px / pn, z: pz / pn } : { x: W / 2, z: H / 2 };

  // minimap colours
  const minimap = document.createElement("canvas");
  minimap.width = W * 4; minimap.height = H * 4;
  const paintMinimap = () => {
    const c = minimap.getContext("2d")!;
    const COL: Record<Terrain, [number, number, number]> = {
      grass: [110, 152, 70], meadow: [132, 170, 84], forest: [58, 96, 50], water: [70, 130, 170], sand: [214, 196, 140],
      rock: [140, 134, 124], field: [176, 140, 80], road: [176, 148, 106], plaza: [168, 160, 150],
    };
    const img = c.createImageData(W * 4, H * 4);
    for (let y = 0; y < H * 4; y++) for (let x = 0; x < W * 4; x++) {
      const tx = x >> 2, ty = y >> 2;
      const t = bridgeTile[ti(tx, ty)] ? "road" : map.terrain[ti(tx, ty)]!;
      const e = sampleT(hb, x / 4, y / 4) / HEIGHT_SCALE;
      const k = 0.78 + e * 0.4;
      const col = COL[t];
      const o = (y * W * 4 + x) * 4;
      // [Land] unexplored tiles: dark haze
      const f = knownData[ti(tx, ty)]! ? 1 : 0;
      const lum = (col[0] * 0.3 + col[1] * 0.59 + col[2] * 0.11) * k;
      img.data[o] = f ? col[0] * k : 28 + lum * 0.28; img.data[o + 1] = f ? col[1] * k : 34 + lum * 0.3; img.data[o + 2] = f ? col[2] * k : 46 + lum * 0.36; img.data[o + 3] = 255;
    }
    c.putImageData(img, 0, 0);
    for (const b of buildings) {
      c.fillStyle = b.kind === "church" ? "#f4efe4" : b.kind === "graveyard" ? "#8a8a80" : "#a4553a";
      c.fillRect(b.x * 4, b.y * 4, b.w * 4, b.h * 4);
    }
  };
  paintMinimap();

  return {
    W, H, VW, VH, hv, lv, mv, heightAt, waterLevelAt,
    isWaterTile: (x, y) => wet(x, y),
    bridges, plaza, minimap, mesh, skirt, bridgeGroup, uniforms, roadChains: roads.chains,
    knownTex,
    grassInputs: { W, H, VW, VH, R, hv, lv, typeTex, roadTex: roads.tex, noise, knownTex },
    setKnown(known?: string) { // [Land]
      decodeKnown(known, W * H, knownData);
      knownTex.needsUpdate = true;
      paintMinimap();
    },
    setFields(state) {
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const c = state && map.terrain[ti(x, y)] === "field" ? state(x, y) : undefined;
        fieldData[ti(x, y)] = c ? (FIELD_CODE[c] ?? 0) : 0;
      }
      fieldTex.needsUpdate = true;
    },
    isKnown: (x, y) => knownData[ti(Math.max(0, Math.min(W - 1, x)), Math.max(0, Math.min(H - 1, y)))]! !== 0,
    setRoadGrade(level, cx, cy, R) {
      if (level <= 0) uniforms.uRoad.value.set(cx, cy, 0, 0);
      else if (level === 1) uniforms.uRoad.value.set(cx, cy, R + 8.5, 0);
      else uniforms.uRoad.value.set(cx, cy, R + 8.5, R + 3.2);
    },
    setTrodden(m) { roads.setTrodden(m); },
    setBridgeGrade(grade) { rebuildBridges(Math.max(1, Math.min(3, grade | 0))); },
    dispose() {
      mesh.dispose(); mat.dispose(); fieldTex.dispose(); roads.tex.dispose(); typeTex.dispose(); knownTex.dispose(); zoneTex.dispose();
      skirt.geometry.dispose(); (skirt.material as THREE.Material).dispose();
      bridgeGroup.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
    },
  };
}

// ------------------------------------------------------------------ skirt
function buildSkirt(W: number, H: number, VW: number, VH: number, topAt: (i: number, j: number) => number): THREE.Mesh {
  const BOTTOM = -2.6;
  const ring: [number, number][] = [];
  for (let i = 0; i < VW; i++) ring.push([i, 0]);
  for (let j = 1; j < VH; j++) ring.push([VW - 1, j]);
  for (let i = VW - 2; i >= 0; i--) ring.push([i, VH - 1]);
  for (let j = VH - 2; j >= 1; j--) ring.push([0, j]);
  ring.push(ring[0]!);
  const pos: number[] = [], col: number[] = [], idx: number[] = [];
  const layers: [number, [number, number, number]][] = [
    [0.0, [0.36, 0.5, 0.22]],   // grass lip
    [0.08, [0.42, 0.3, 0.18]],  // topsoil
    [0.45, [0.5, 0.38, 0.24]],  // loam
    [0.7, [0.44, 0.4, 0.36]],   // stony layer
    [1.0, [0.3, 0.27, 0.24]],
  ];
  const cAt = (t: number): [number, number, number] => {
    for (let k = 1; k < layers.length; k++) {
      const [t1, c1] = layers[k]!, [t0, c0] = layers[k - 1]!;
      if (t <= t1) { const u = (t - t0) / (t1 - t0); return [c0[0] + (c1[0] - c0[0]) * u, c0[1] + (c1[1] - c0[1]) * u, c0[2] + (c1[2] - c0[2]) * u]; }
    }
    return layers[layers.length - 1]![1];
  };
  const ROWS = layers.length;
  for (let r = 0; r < ring.length; r++) {
    const [i, j] = ring[r]!;
    const top = topAt(i, j);
    for (let k = 0; k < ROWS; k++) {
      const t = layers[k]![0];
      const y = top + (BOTTOM - top) * t;
      pos.push(i / R, y, j / R);
      const c = cAt(t);
      col.push(c[0], c[1], c[2]);
    }
  }
  for (let r = 0; r < ring.length - 1; r++) for (let k = 0; k < ROWS - 1; k++) {
    const a = r * ROWS + k, b = (r + 1) * ROWS + k, c = a + 1, d = b + 1;
    idx.push(a, b, c, b, d, c);
  }
  // bottom plate
  const base = pos.length / 3;
  pos.push(0, BOTTOM, 0, W, BOTTOM, 0, 0, BOTTOM, H, W, BOTTOM, H);
  for (let k = 0; k < 4; k++) col.push(0.25, 0.22, 0.2);
  idx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(g, m);
  mesh.receiveShadow = true;
  mesh.name = "skirt";
  return mesh;
}

// ------------------------------------------------------------------ bridge
/** deck arch height above the straight end-to-end line, at the middle of the span */
const BRIDGE_ARCH = 0.18;

/** deck surface height at span parameter t ∈ [0, 1] (shared by the deck mesh and the walk surface) */
function bridgeDeckY(b: Bridge, e0: number, e1: number, t: number): number {
  const ends = e0 + (e1 - e0) * t;
  const bump = Math.sin(t * Math.PI);
  return ends * (1 - bump) + (b.deckY + BRIDGE_ARCH * bump) * bump + 0.02;
}

/** bridge deck art by structure level: 1 timber footbridge, 2 reinforced timber, 3 stone bridge */
function buildBridge(b: Bridge, ends: [number, number], aniso: number, grade = 1): THREE.Group {
  const g = new THREE.Group();
  const dx = b.x1 - b.x0, dz = b.z1 - b.z0, len = Math.hypot(dx, dz) || 1, wid = b.w;
  g.position.set(b.x0, 0, b.z0);
  g.rotation.y = Math.atan2(-dz, dx); // local +X runs along the span
  const stone = grade >= 3;
  const wood = getTexture("wood_planks", aniso);
  const stoneTex = getTexture("stone_wall", aniso);
  const deckMat = stone
    ? new THREE.MeshStandardMaterial({ map: stoneTex, color: 0xbab19f, roughness: 0.95 })
    : new THREE.MeshStandardMaterial({ map: wood, color: 0xd8c0a0, roughness: 0.85 });
  const postMat = stone
    ? new THREE.MeshStandardMaterial({ map: stoneTex, color: 0xb0a796, roughness: 0.95 })
    : new THREE.MeshStandardMaterial({ color: 0x5a3e28, roughness: 0.9 });
  const abutMat = new THREE.MeshStandardMaterial({ map: stoneTex, color: 0x9c9384, roughness: 0.96 });
  const SEG = 10;
  const [e0, e1] = ends;
  const yAt = (t: number) => bridgeDeckY(b, e0, e1, t);
  // gently arched deck from segments (planks, or stone slabs at level 3)
  for (let s = 0; s < SEG; s++) {
    const t0 = s / SEG, t1 = (s + 1) / SEG;
    const y0 = yAt(t0), y1 = yAt(t1);
    const segLen = Math.hypot(len / SEG, y1 - y0);
    const bg = new THREE.BoxGeometry(segLen + 0.02, stone ? 0.09 : grade >= 2 ? 0.085 : 0.07, wid);
    const uv = bg.getAttribute("uv") as THREE.BufferAttribute;
    for (let q = 0; q < uv.count; q++) uv.setXY(q, uv.getX(q) * segLen * 0.6 + s * segLen * 0.6, uv.getY(q) * wid * 0.6);
    const box = new THREE.Mesh(bg, deckMat);
    const tm = (t0 + t1) / 2;
    box.position.set(len * tm, (y0 + y1) / 2, 0);
    box.rotation.z = Math.atan2(y1 - y0, len / SEG);
    box.castShadow = box.receiveShadow = true;
    g.add(box);
  }
  const railPts = (side: number, lift: number) => {
    const pts: THREE.Vector3[] = [];
    for (let s = 0; s <= 12; s++) { const t = 0.08 + (s / 12) * 0.84; pts.push(new THREE.Vector3(len * t, yAt(t) + lift, side * (wid / 2 - 0.05))); }
    return pts;
  };
  if (stone) {
    // stone parapets following the arch, with coping stones and end piers
    for (const side of [-1, 1]) {
      for (let s = 0; s < SEG; s++) {
        const t0 = s / SEG, t1 = (s + 1) / SEG, y0 = yAt(t0), y1 = yAt(t1);
        const segLen = Math.hypot(len / SEG, y1 - y0);
        const ang = Math.atan2(y1 - y0, len / SEG);
        const wall = new THREE.Mesh(new THREE.BoxGeometry(segLen + 0.03, 0.2, 0.1), postMat);
        wall.position.set(len * (t0 + t1) / 2, (y0 + y1) / 2 + 0.13, side * (wid / 2 - 0.05));
        wall.rotation.z = ang; wall.castShadow = true; g.add(wall);
        const cope = new THREE.Mesh(new THREE.BoxGeometry(segLen + 0.05, 0.055, 0.16), abutMat);
        cope.position.set(len * (t0 + t1) / 2, (y0 + y1) / 2 + 0.255, side * (wid / 2 - 0.05));
        cope.rotation.z = ang; cope.castShadow = true; g.add(cope);
      }
      for (const t of [0.04, 0.5, 0.96]) {
        const pier = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.42, 0.2), postMat);
        pier.position.set(len * t, yAt(t) + 0.2, side * (wid / 2 - 0.05)); pier.castShadow = true; g.add(pier);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.06, 0.26), abutMat);
        cap.position.set(len * t, yAt(t) + 0.43, side * (wid / 2 - 0.05)); cap.castShadow = true; g.add(cap);
      }
    }
    // stone arch under the deck, spanning the middle of the span
    const rad = len * 0.34;
    const arch = new THREE.Mesh(new THREE.TorusGeometry(rad, 0.11, 6, 20, Math.PI), postMat);
    arch.position.set(len / 2, b.deckY - 0.08 - rad, 0);
    arch.castShadow = true; g.add(arch);
    // stone piers into the water & abutment blocks on both banks
    for (const t of [0.33, 0.67]) {
      for (const side of [-1, 1]) {
        const pil = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.5, 0.2), postMat);
        pil.position.set(len * t, yAt(t) - 0.75, side * (wid / 2 - 0.12)); pil.castShadow = true; g.add(pil);
        const foot = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.1, 0.3), abutMat);
        foot.position.set(len * t, yAt(t) - 0.12, side * (wid / 2 - 0.12)); g.add(foot);
      }
    }
    for (const t of [0.02, 0.98]) {
      const block = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.5, wid + 0.34), abutMat);
      block.position.set(len * t, yAt(t) - 0.24, 0); block.castShadow = block.receiveShadow = true; g.add(block);
    }
    return g;
  }
  // timber grades: level 1 slim posts & rope rails, level 2 heavier posts, double rails & stone abutments
  const heavy = grade >= 2;
  for (const side of [-1, 1]) {
    for (let s = 0; s <= (heavy ? 8 : 6); s++) {
      const t = 0.08 + (s / (heavy ? 8 : 6)) * 0.84;
      const y = yAt(t);
      const post = heavy
        ? new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.44, 0.065), postMat)
        : new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.32, 6), postMat);
      post.position.set(len * t, y + (heavy ? 0.22 : 0.16), side * (wid / 2 - 0.05));
      post.castShadow = true;
      g.add(post);
      if (heavy) {
        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.04, 0.09), abutMat);
        cap.position.set(len * t, y + 0.455, side * (wid / 2 - 0.05)); cap.castShadow = true; g.add(cap);
      }
    }
    const rail = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(railPts(side, heavy ? 0.4 : 0.3)), 24, heavy ? 0.04 : 0.025, 5), postMat);
    rail.castShadow = true; g.add(rail);
    if (heavy) { // second, lower rail and a solid fascia beam under the deck edge
      const low = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(railPts(side, 0.2)), 24, 0.028, 5), postMat);
      low.castShadow = true; g.add(low);
      for (let s = 0; s < SEG; s++) {
        const t0 = s / SEG, t1 = (s + 1) / SEG, y0 = yAt(t0), y1 = yAt(t1), segLen = Math.hypot(len / SEG, y1 - y0);
        const fascia = new THREE.Mesh(new THREE.BoxGeometry(segLen + 0.03, 0.13, 0.06), postMat);
        fascia.position.set(len * (t0 + t1) / 2, (y0 + y1) / 2 - 0.02, side * (wid / 2 - 0.01));
        fascia.rotation.z = Math.atan2(y1 - y0, len / SEG); fascia.castShadow = true; g.add(fascia);
      }
    }
  }
  // pillars into the water
  for (const t of [0.33, 0.67]) {
    for (const side of [-1, 1]) {
      const y = yAt(t);
      const pil = heavy
        ? new THREE.Mesh(new THREE.BoxGeometry(0.11, 1.25, 0.11), postMat)
        : new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 1.2, 7), postMat);
      pil.position.set(len * t, y - 0.61, side * (wid / 2 - 0.1));
      if (heavy) pil.castShadow = true;
      g.add(pil);
      if (heavy) {
        const foot = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.24), abutMat);
        foot.position.set(len * t, y - 0.16, side * (wid / 2 - 0.1)); g.add(foot);
      }
    }
  }
  if (heavy) { // stone abutment blocks at both banks
    for (const t of [0.03, 0.97]) {
      const block = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.42, wid + 0.28), abutMat);
      block.position.set(len * t, yAt(t) - 0.2, 0); block.castShadow = block.receiveShadow = true; g.add(block);
    }
  }
  return g;
}
