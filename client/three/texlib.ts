// Texture library for the 3D client.
// - Every TexName has a procedural fallback (painted-looking noise texture) so the scene always renders.
// - If client/assets/tex/<name>.webp exists (tools/webp.sh), it replaces the fallback when loaded.
// - Terrain layers are packed into one DataArrayTexture (one sampler in the splat shader).
import { counted } from "./laden.ts"; // [Loading]
import * as THREE from "three";
import type { TexName } from "./api.ts";
import { fbm, hash2, vnoise } from "../util.ts";
import { quality } from "./quality.ts";

export const TEX_SIZE = 512;

/** Terrain layer order in the array texture (index = layer). */
export const TERRAIN_LAYERS: string[] = [
  "grass", "meadow", "forest_floor", "riverbed", "sand", "rock", "field_soil", "field_wheat", "dirt_road", "cobble", "snow",
  "field_stubble", // [World]
];
/** [World] per-layer bump strength for the derived normal maps */
const BUMP: Record<string, number> = {
  grass: 0.7, meadow: 0.7, forest_floor: 1.3, riverbed: 2.4, sand: 0.9, rock: 3.0, field_soil: 2.6, field_wheat: 1.6,
  dirt_road: 1.8, cobble: 3.2, snow: 0.8, field_stubble: 1.4,
};
export const LAYER = Object.fromEntries(TERRAIN_LAYERS.map((n, i) => [n, i])) as Record<string, number>;

type RGB = [number, number, number];
const P = (c: number): RGB => [(c >> 16) & 255, (c >> 8) & 255, c & 255];

// ---------------------------------------------------------------- procedural painters
// All painters are tileable: noise is sampled on a torus via periodic coordinates.
const PN = 256; // procedural fallback resolution (upscaled when packed)
function pnoise(x: number, y: number, period: number, seed: number): number {
  // periodic value noise: wrap lattice coordinates
  const xi = Math.floor(x), yi = Math.floor(y);
  const fx = x - xi, fy = y - yi;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const w = (v: number) => ((v % period) + period) % period;
  const a = hash2(w(xi), w(yi), seed), b = hash2(w(xi + 1), w(yi), seed);
  const c = hash2(w(xi), w(yi + 1), seed), d = hash2(w(xi + 1), w(yi + 1), seed);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}
function pfbm(u: number, v: number, base: number, oct: number, seed: number): number {
  let s = 0, amp = 0.5, n = 0, f = base;
  for (let i = 0; i < oct; i++) { s += pnoise(u * f, v * f, f, seed + i * 31) * amp; n += amp; amp *= 0.5; f *= 2; }
  return s / n;
}

function paint(fn: (u: number, v: number, out: RGB) => void): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = c.height = PN;
  const ctx = c.getContext("2d")!;
  const img = ctx.createImageData(PN, PN);
  const out: RGB = [0, 0, 0];
  for (let y = 0; y < PN; y++) for (let x = 0; x < PN; x++) {
    fn(x / PN, y / PN, out);
    const i = (y * PN + x) * 4;
    img.data[i] = out[0]; img.data[i + 1] = out[1]; img.data[i + 2] = out[2]; img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return c;
}
const mixc = (a: RGB, b: RGB, t: number, o: RGB) => { o[0] = a[0] + (b[0] - a[0]) * t; o[1] = a[1] + (b[1] - a[1]) * t; o[2] = a[2] + (b[2] - a[2]) * t; return o; };
const mul = (o: RGB, f: number) => { o[0] *= f; o[1] *= f; o[2] *= f; return o; };
const sm = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Soft painterly ground: two-colour fbm with fine speckle. */
function ground(c1: number, c2: number, c3: number, base = 4, speck = 0.12, seed = 1) {
  const A = P(c1), B = P(c2), C = P(c3);
  return paint((u, v, o) => {
    const n = pfbm(u, v, base, 5, seed);
    const m = pfbm(u, v, base * 4, 3, seed + 7);
    mixc(A, B, sm(0.3, 0.7, n), o);
    const s = pnoise(u * 128, v * 128, 128, seed + 3);
    if (s > 1 - speck) mixc(o, C, 0.5, o);
    mul(o, 0.88 + m * 0.24);
  });
}

function cobble(): HTMLCanvasElement {
  // Voronoi-like stones on a periodic grid
  const cells = 14;
  const pts: [number, number, number][] = [];
  for (let j = 0; j < cells; j++) for (let i = 0; i < cells; i++) pts.push([(i + 0.2 + hash2(i, j, 5) * 0.6) / cells, (j + 0.2 + hash2(i, j, 9) * 0.6) / cells, hash2(i, j, 13)]);
  const S: RGB = P(0x9c948a), D: RGB = P(0x5e574e), G: RGB = P(0x6f6a50);
  return paint((u, v, o) => {
    let d1 = 9, d2 = 9, tone = 0;
    const ci = Math.floor(u * cells), cj = Math.floor(v * cells);
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const ii = ((ci + di) % cells + cells) % cells, jj = ((cj + dj) % cells + cells) % cells;
      const p = pts[jj * cells + ii]!;
      const ox = (ci + di) / cells - ii / cells, oy = (cj + dj) / cells - jj / cells;
      const dx = u - (p[0] + ox), dy = v - (p[1] + oy);
      const d = Math.hypot(dx, dy) * cells;
      if (d < d1) { d2 = d1; d1 = d; tone = p[2]; } else if (d < d2) d2 = d;
    }
    const edge = d2 - d1;
    const n = pfbm(u, v, 16, 3, 4);
    mixc(S, D, tone * 0.5 + n * 0.3, o);
    mul(o, 0.85 + (1 - d1) * 0.25);
    if (edge < 0.12) mixc(o, G, 1 - edge / 0.12, o);
  });
}

function road(): HTMLCanvasElement {
  const A = P(0xa88a62), B = P(0x8a6e4c), C = P(0x6e5a40);
  return paint((u, v, o) => {
    const n = pfbm(u, v, 4, 5, 21);
    mixc(A, B, sm(0.35, 0.7, n), o);
    const p = pnoise(u * 96, v * 96, 96, 22);
    if (p > 0.86) mixc(o, C, 0.6, o); // pebbles
    if (p < 0.08) mul(o, 1.12);
    mul(o, 0.9 + pfbm(u, v, 24, 2, 23) * 0.2);
  });
}

function furrows(wheat: boolean): HTMLCanvasElement {
  const A: RGB = wheat ? P(0xd8b85a) : P(0x7a5a3c), B: RGB = wheat ? P(0xa88a38) : P(0x5a4028), G = P(0x6c8a3a);
  return paint((u, v, o) => {
    const rows = 16;
    const r = Math.sin((v * rows + pfbm(u, v, 4, 2, 31) * 0.4) * Math.PI * 2) * 0.5 + 0.5;
    const n = pfbm(u, v, 8, 4, 32);
    mixc(A, B, r * 0.7 + n * 0.3, o);
    if (!wheat && pnoise(u * 64, v * 64, 64, 33) > 0.85 && r > 0.5) mixc(o, G, 0.5, o);
    if (wheat) { const s = pnoise(u * 200, v * 40, 40, 34); mul(o, 0.85 + s * 0.3); }
  });
}

function rock(): HTMLCanvasElement {
  const A = P(0x8a857c), B = P(0x6a665e), M = P(0x6f7a4a);
  return paint((u, v, o) => {
    const n = pfbm(u, v, 3, 6, 41);
    const cr = Math.abs(pfbm(u, v, 6, 3, 42) - 0.5);
    mixc(A, B, n, o);
    if (cr < 0.03) mul(o, 0.7);
    if (pfbm(u, v, 5, 3, 43) > 0.62) mixc(o, M, 0.35, o);
  });
}

function grassTex(c1: number, c2: number, c3: number, flowers: boolean, seed: number) {
  const A = P(c1), B = P(c2), C = P(c3);
  const F: RGB[] = [P(0xf4f0e0), P(0xf0d040), P(0xd890c0), P(0x90a8e8)];
  return paint((u, v, o) => {
    const n = pfbm(u, v, 3, 5, seed);
    mixc(A, B, sm(0.3, 0.72, n), o);
    // blade strokes: elongated noise
    const b = pnoise(u * 180, v * 60, 60, seed + 1);
    const b2 = pnoise(u * 60, v * 180, 60, seed + 2);
    mul(o, 0.86 + (b * 0.5 + b2 * 0.5) * 0.26);
    if (pnoise(u * 90, v * 90, 90, seed + 3) > 0.9) mixc(o, C, 0.5, o);
    if (flowers) {
      const f = pnoise(u * 160, v * 160, 160, seed + 4);
      if (f > 0.955) { const k = F[Math.floor(hash2(Math.floor(u * 160), Math.floor(v * 160), seed) * 4)]!; mixc(o, k, 0.85, o); }
    }
  });
}

function planks(c1: number, c2: number): HTMLCanvasElement {
  const A = P(c1), B = P(c2);
  return paint((u, v, o) => {
    const rows = 8;
    const row = Math.floor(v * rows);
    const g = pfbm(u * 0.25 + row * 0.37, v * 4, 4, 4, 51 + row);
    mixc(A, B, g, o);
    mul(o, 0.9 + hash2(row, 0, 52) * 0.2);
    if ((v * rows) % 1 < 0.05) mul(o, 0.6);
  });
}

function roofTiles(c1: number, c2: number, rows = 12): HTMLCanvasElement {
  const A = P(c1), B = P(c2);
  return paint((u, v, o) => {
    const r = Math.floor(v * rows);
    const fu = (u * rows + (r % 2) * 0.5) % 1, fv = (v * rows) % 1;
    const t = hash2(Math.floor(u * rows + (r % 2) * 0.5), r, 61);
    mixc(A, B, t * 0.6 + pfbm(u, v, 8, 3, 62) * 0.4, o);
    mul(o, 0.75 + fv * 0.35);              // overlap shading
    if (fu < 0.05 || fu > 0.95) mul(o, 0.75);
  });
}

function plaster(): HTMLCanvasElement {
  const A = P(0xece2cc), B = P(0xd6c8aa);
  return paint((u, v, o) => { mixc(A, B, pfbm(u, v, 4, 5, 71), o); mul(o, 0.95 + pnoise(u * 128, v * 128, 128, 72) * 0.08); });
}

function stoneWall(): HTMLCanvasElement {
  const A = P(0xa09888), B = P(0x7a7266), G = P(0x585248);
  return paint((u, v, o) => {
    const rows = 8; const r = Math.floor(v * rows);
    const cols = 4 + (r % 2);
    const cu = (u * cols + hash2(r, 1, 81) * 0.5) % 1, cv = (v * rows) % 1;
    const t = hash2(Math.floor(u * cols + hash2(r, 1, 81) * 0.5), r, 82);
    mixc(A, B, t * 0.7 + pfbm(u, v, 8, 3, 83) * 0.3, o);
    if (cv < 0.07 || cu < 0.035) mixc(o, G, 0.8, o);
  });
}

function bark(): HTMLCanvasElement {
  const A = P(0x6a5038), B = P(0x3e2e20);
  return paint((u, v, o) => { const s = pfbm(u * 4, v * 0.5, 6, 4, 91); mixc(A, B, Math.abs(Math.sin(s * 14)), o); });
}

function foliage(): HTMLCanvasElement {
  const A = P(0x5e8a3a), B = P(0x3a6228), C = P(0x8aae4a);
  return paint((u, v, o) => {
    const n = pfbm(u, v, 6, 4, 95);
    mixc(A, B, n, o);
    if (pnoise(u * 64, v * 64, 64, 96) > 0.8) mixc(o, C, 0.6, o);
  });
}

const PAINTERS: Record<TexName, () => HTMLCanvasElement> = {
  grass: () => grassTex(0x7aa64a, 0x5e8c38, 0x9ac060, false, 101),
  meadow: () => grassTex(0x8cb456, 0x6e9a40, 0xb4cc6a, true, 111),
  forest_floor: () => ground(0x56603a, 0x3e4628, 0x7a6038, 4, 0.18, 121),
  riverbed: () => ground(0x6e7a5e, 0x4e5a48, 0x8a8a70, 5, 0.15, 131),
  sand: () => ground(0xdcc894, 0xc4ac78, 0xeadcae, 6, 0.1, 141),
  rock,
  field_soil: () => furrows(false),
  field_wheat: () => furrows(true),
  dirt_road: road,
  cobble,
  snow: () => ground(0xf4f6fa, 0xdce4ee, 0xffffff, 4, 0.05, 151),
  roof_tiles: () => roofTiles(0xb05a3a, 0x8a3e28),
  roof_slate: () => roofTiles(0x5a6270, 0x3e4450, 14),
  roof_thatch: () => ground(0xc0a060, 0x8a7040, 0xd8bc78, 8, 0.2, 161),
  plaster,
  timber_frame: () => planks(0x5a3c24, 0x3e2816),
  wood_planks: () => planks(0x9a7450, 0x74543a),
  stone_wall: stoneWall,
  bark,
  foliage,
};

// ---------------------------------------------------------------- loading
const BASE = "/assets/tex/";
function loadImage(url: string): Promise<HTMLImageElement | null> {
  return new Promise((res) => {
    const img = counted(new Image());
    img.onload = () => res(img);
    img.onerror = () => res(null);
    img.src = url;
  });
}

const cache = new Map<TexName, THREE.Texture>();
const fallbackCanvas = new Map<TexName, HTMLCanvasElement>();
function fallback(name: TexName): HTMLCanvasElement {
  let c = fallbackCanvas.get(name);
  if (!c) { c = (PAINTERS[name] ?? (() => furrows(true)))(); fallbackCanvas.set(name, c); }
  return c;
}

/** Texture for model use: starts as procedural fallback, swaps to the file if present. Never null. */
export function getTexture(name: TexName, maxAniso = 8): THREE.Texture {
  let t = cache.get(name);
  if (t) return t;
  t = new THREE.CanvasTexture(fallback(name));
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = maxAniso;
  cache.set(name, t);
  const tt = t;
  void loadImage(BASE + name + ".webp").then((img) => {
    if (!img) return;
    tt.dispose();            // storage size changes (canvas → jpg): reallocate on next upload
    tt.image = img;
    tt.needsUpdate = true;
  });
  return t;
}

/** [World] Array textures with all terrain layers: albedo + derived normal/height
 *  (RG = tangent-space normal xy, B = height from luminance, A = 255). Procedural first, jpgs patched in as they load. */
export function terrainArrays(maxAniso = 8): { albedo: THREE.DataArrayTexture; normal: THREE.DataArrayTexture; dispose(): void } {
  const N = quality === "hoch" ? 1024 : TEX_SIZE;
  const NN = TEX_SIZE; // normal maps at 512
  const L = TERRAIN_LAYERS.length;
  const mk = (size: number, srgb: boolean) => {
    const data = new Uint8Array(size * size * 4 * L);
    const tex = new THREE.DataArrayTexture(data, size, size, L);
    tex.format = THREE.RGBAFormat;
    tex.type = THREE.UnsignedByteType;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.generateMipmaps = true;
    tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.anisotropy = maxAniso;
    return { tex, data };
  };
  const A = mk(N, true), Nn = mk(NN, false);
  const scratch = document.createElement("canvas");
  const sctx = scratch.getContext("2d", { willReadFrequently: true })!;
  const grab = (src: CanvasImageSource, size: number) => {
    scratch.width = scratch.height = size;
    sctx.clearRect(0, 0, size, size);
    sctx.drawImage(src, 0, 0, size, size);
    return sctx.getImageData(0, 0, size, size).data;
  };
  const putNormal = (i: number, name: string, src: CanvasImageSource) => {
    const px = grab(src, NN);
    const S = NN;
    // height = luminance, softened with a small wrap-around box blur
    const h0 = new Float32Array(S * S);
    for (let k = 0; k < S * S; k++) h0[k] = (px[k * 4]! * 0.3 + px[k * 4 + 1]! * 0.59 + px[k * 4 + 2]! * 0.11) / 255;
    const h = new Float32Array(S * S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      let a = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) a += h0[((y + dy + S) % S) * S + ((x + dx + S) % S)]!;
      h[y * S + x] = a / 9;
    }
    const k = (BUMP[name] ?? 1.5) * 2.2;
    const o = i * S * S * 4;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const xl = (x - 1 + S) % S, xr = (x + 1) % S, yu = (y - 1 + S) % S, yd = (y + 1) % S;
      const gx = (h[y * S + xr]! - h[y * S + xl]!) * k, gy = (h[yd * S + x]! - h[yu * S + x]!) * k;
      const l = Math.hypot(gx, gy, 1);
      const q = o + (y * S + x) * 4;
      Nn.data[q] = (-gx / l * 0.5 + 0.5) * 255;
      Nn.data[q + 1] = (-gy / l * 0.5 + 0.5) * 255;
      Nn.data[q + 2] = h[y * S + x]! * 255;
      Nn.data[q + 3] = 255;
    }
  };
  const put = (i: number, src: CanvasImageSource) => { A.data.set(grab(src, N), i * N * N * 4); };
  TERRAIN_LAYERS.forEach((name, i) => { const f = fallback(name as TexName); put(i, f); putNormal(i, name, f); });
  A.tex.needsUpdate = true; Nn.tex.needsUpdate = true;
  // patch the jpgs in as they arrive, but upload the (large) arrays once, after all of them
  void Promise.all(TERRAIN_LAYERS.map((name, i) => loadImage(BASE + (N <= 512 ? "s/" : "") + name + ".webp").then((img) => {
    if (img) { put(i, img); putNormal(i, name, img); }
  }))).then(() => { A.tex.needsUpdate = true; Nn.tex.needsUpdate = true; });
  return { albedo: A.tex, normal: Nn.tex, dispose() { A.tex.dispose(); Nn.tex.dispose(); } };
}

/** Array texture with all terrain layers (albedo only; kept for compatibility). */
export function terrainArray(maxAniso = 8): THREE.DataArrayTexture {
  const t = terrainArrays(maxAniso);
  t.normal.dispose();
  return t.albedo;
}

/** [Small updates] the pictures of the ground are the same for every map: painted and uploaded once per page, never disposed of */
let shared: ReturnType<typeof terrainArrays> | undefined, clouds: THREE.DataTexture | undefined;
export const groundArrays = (maxAniso: number) => (shared ??= terrainArrays(maxAniso));
export const groundNoise = () => (clouds ??= noiseTexture());

/** Small tileable value-noise texture (R = noise, G = second octave) used for organic blending in shaders. */
export function noiseTexture(): THREE.DataTexture {
  const S = 256;
  const d = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = x / S, v = y / S, i = (y * S + x) * 4;
    d[i] = pfbm(u, v, 8, 4, 201) * 255;
    d[i + 1] = pfbm(u, v, 32, 3, 202) * 255;
    d[i + 2] = pfbm(u, v, 4, 3, 203) * 255;
    d[i + 3] = 255;
  }
  const t = new THREE.DataTexture(d, S, S, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

// keep unused imports tree-shaken but referenced for future painters
void fbm; void vnoise;
