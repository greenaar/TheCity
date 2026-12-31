// [Nature] Instanced vegetation and nature props.
//  • trees in several species: oak, beech, birch (from tree_oak), spruce and pine (from tree_pine), willows at
//    the river, fruit trees (apple / pear / cherry) in the gardens and small orchards near houses and farms
//  • every broadleaf crown = a few lumpy "core" volumes + clustered alpha-tested leaf cards (FLUX painted leaf
//    textures, near-greyscale, tinted per tree and season); spherical normals give the soft painted volume look
//  • real trunks with branches (bare in winter, snow on top), spring blossoms, autumn reds/yellows, fruit in autumn
//  • forest undergrowth (ferns, mushrooms, fallen mossy logs, mossy boulders), denser bushes at the forest edge,
//    reeds and cattails at the river, wildflower patches on the meadows, mossy stones, stumps
//  • all instanced per spatial chunk, near/far LOD (far = core volumes only), density by quality setting
//  • a vertex-shader wind sway (height-weighted) and a little leaf flutter
import { counted } from "./laden.ts"; // [Loading]
import * as THREE from "three";
import { landOfTile, type Landscape } from "../../shared/landscape.ts"; // [Landscapes]
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Building, Prop, Season, WorldMap } from "../../shared/protocol.ts";
import type { ModelCtx, PropsModel } from "./api.ts";
import { rng, strSeed } from "./models/kit.ts";
import { quality, shadows } from "./quality.ts";
import { GUST } from "./sky.ts"; // [Weather]

const QF = quality === "hoch" ? 1 : quality === "mittel" ? 0.5 : 0; // card / undergrowth density

// ---------------------------------------------------------------- textures
const BASE = "/assets/tex/";
const texCache = new Map<string, THREE.Texture>();
/** Leaf card texture (RGBA png): procedural blobby fallback until the painted one is loaded. */
function leafTex(name: string): THREE.Texture {
  let t = texCache.get(name);
  if (t) return t;
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  const r = rng(strSeed(name));
  for (let i = 0; i < 140; i++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 48;
    const l = 110 + Math.floor(r() * 90);
    g.fillStyle = `rgb(${l},${l},${l})`;
    g.beginPath();
    g.ellipse(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, 7, 4, r() * 3, 0, Math.PI * 2);
    g.fill();
  }
  t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  texCache.set(name, t);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; // solid crown cores sample at uv + 100 (see solidUV)
  const tt = t;
  const img = counted(new Image());
  img.onload = () => {
    tt.dispose();
    const mips = coverageMips(img);
    if (mips) { tt.image = mips[0]; tt.mipmaps = mips; tt.generateMipmaps = false; } else tt.image = img;
    tt.needsUpdate = true;
  };
  img.src = BASE + name + ".webp";
  return t;
}
/** Mip chain whose alpha is rescaled per level so alpha-tested cards keep their coverage in the distance
 *  (plain mipmaps average alpha away and trees would thin out / vanish when zoomed out). */
function coverageMips(img: HTMLImageElement): HTMLCanvasElement[] | null {
  try {
    const N = img.width;
    if (N !== img.height || (N & (N - 1))) return null;
    const out: HTMLCanvasElement[] = [];
    let cov0 = -1;
    for (let s = N; s >= 1; s >>= 1) {
      const c = document.createElement("canvas");
      c.width = c.height = s;
      const g = c.getContext("2d", { willReadFrequently: true })!;
      g.imageSmoothingQuality = "high";
      g.drawImage(out.length ? out[out.length - 1]! : img, 0, 0, s, s);
      if (s >= 4) {
        const d = g.getImageData(0, 0, s, s);
        const a = d.data;
        const cov = (k: number) => { let n = 0; for (let i = 3; i < a.length; i += 4) if (a[i]! * k > 115) n++; return n / (s * s); };
        if (cov0 < 0) cov0 = cov(1);
        else {
          let lo = 1, hi = 4;
          for (let it = 0; it < 12; it++) { const m = (lo + hi) / 2; if (cov(m) < cov0) lo = m; else hi = m; }
          const k = (lo + hi) / 2;
          for (let i = 3; i < a.length; i += 4) a[i] = Math.min(255, a[i]! * k);
          g.putImageData(d, 0, 0);
        }
      }
      out.push(c);
    }
    return out;
  } catch { return null; }
}
/** Seamless opaque leaf fill for the crown cores: dense centre crop of the leaf sprite, tiled mirrored.
 *  Cards keep the full sprite (with its soft alpha rim); cores sample this fill so leaf texture continues
 *  across every lump and across adjacent trees instead of breaking at the blob's empty border. */
const fillCache = new Map<string, THREE.Texture>();
function leafFillTex(name: string): THREE.Texture {
  let t = fillCache.get(name);
  if (t) return t;
  const fill = (c: HTMLCanvasElement, src: CanvasImageSource, N: number) => {
    const g = c.getContext("2d")!;
    g.fillStyle = "#8b927e"; g.fillRect(0, 0, c.width, c.height);
    if (N > 0) { const s = Math.max(4, Math.round(N * 0.36)), o = Math.round((N - s) / 2); g.drawImage(src, o, o, s, s, 0, 0, c.width, c.height); }
  };
  const c = document.createElement("canvas"); c.width = c.height = 256;
  fill(c, leafTex(name).image as CanvasImageSource, 0);
  t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping; // mirrored repeat is continuous across tile borders
  fillCache.set(name, t);
  const tt = t;
  const img = counted(new Image());
  img.onload = () => {
    const c2 = document.createElement("canvas"); c2.width = c2.height = 256;
    fill(c2, img, img.width);
    tt.dispose(); tt.image = c2; tt.needsUpdate = true;
  };
  img.src = BASE + name + ".webp";
  return t;
}
/** uv function for opaque crown cores: box projection of the leaf texture, shifted by +100 = "solid" flag */
function solidUV(scale: number) {
  return (p: THREE.Vector3, n: THREE.Vector3, u: THREE.Vector2) => {
    const ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z);
    if (ay >= ax && ay >= az) u.set(p.x * scale, p.z * scale); else if (ax >= az) u.set(p.z * scale, p.y * scale); else u.set(p.x * scale, p.y * scale);
    u.x += 100; u.y += 100;
  };
}
/** Tileable bark jpg (fallback: the shared bark texture). */
function barkTex(name: string, fb: THREE.Texture | null): THREE.Texture | null {
  let t = texCache.get(name);
  if (t) return t;
  const img = counted(new Image());
  t = new THREE.Texture();
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (fb?.image) { t.image = fb.image; t.needsUpdate = true; }
  const tt = t;
  img.onload = () => { tt.dispose(); tt.image = img; tt.needsUpdate = true; };
  img.src = BASE + name + ".webp";
  texCache.set(name, t);
  return t;
}

// ---------------------------------------------------------------- shader: wind, flutter, snow, two-sided volume normals
const wind = { value: 0 };
const snowU = { value: 0 };
interface ShaderOpts { base?: number; sway?: number; flutter?: number; snow?: number; volume?: boolean; fill?: THREE.Texture }
function natureShader(m: THREE.MeshStandardMaterial, o: ShaderOpts, key: string) {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = wind; sh.uniforms.uGust = GUST; // [Weather]
    sh.uniforms.uSnow = snowU;
    if (o.volume && o.fill) sh.uniforms.uLeafFill = { value: o.fill };
    let vs = sh.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float uTime;\nuniform float uGust;\nvarying float vUp;\nvarying float vSolid;\nvarying vec3 vObjPos;\nvarying vec3 vObjNrm;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
vObjPos = position; vObjNrm = objectNormal;
#ifdef USE_UV
  vSolid = uv.x > 50.0 ? 1.0 : 0.0;
#else
  vSolid = 0.0;
#endif
#ifdef USE_INSTANCING
  vec3 ip = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
#else
  vec3 ip = vec3(0.0);
#endif
  float hgt = max(position.y - ${(o.base ?? 0).toFixed(3)}, 0.0);
  float sw = sin(uTime * 1.3 + ip.x * 0.9 + ip.z * 0.7) * 0.6 + sin(uTime * 2.3 + ip.x * 2.1) * 0.25 + uGust * (1.6 + sin(uTime * 4.1 + ip.x * 0.6 + ip.z * 0.4) * 1.1);
  transformed.x += sw * ${(o.sway ?? 0).toFixed(4)} * hgt;
  transformed.z += sw * ${((o.sway ?? 0) * 0.5).toFixed(4)} * hgt;
  ${o.flutter ? `float fl = sin(uTime * 5.3 + position.x * 23.0 + position.z * 19.0 + ip.x * 3.0) * ${o.flutter.toFixed(4)} * hgt;
  transformed.y += fl; transformed.x += fl * 0.5;` : ""}`)
      .replace("#include <defaultnormal_vertex>", `#include <defaultnormal_vertex>
#ifdef USE_INSTANCING
  vUp = normalize((modelMatrix * instanceMatrix * vec4(objectNormal, 0.0)).xyz).y;
#else
  vUp = normalize((modelMatrix * vec4(objectNormal, 0.0)).xyz).y;
#endif`);
    sh.vertexShader = vs;
    let fs = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float uSnow;\nvarying float vUp;\nvarying float vSolid;")
      .replace("#include <alphatest_fragment>", "if (vSolid > 0.5) diffuseColor.a = 1.0;\n#include <alphatest_fragment>")
      .replace("#include <color_fragment>", `#include <color_fragment>
  float sn = uSnow * ${(o.snow ?? 0).toFixed(3)} * smoothstep(0.15, 0.65, vUp);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.96, 1.0) * (0.85 + 0.15 * vUp), sn);`);
    if (o.volume && o.fill) fs = fs
      // crown cores: triplanar sampling of the seamless leaf fill (connects across every face and lump)
      .replace("#include <common>", "#include <common>\nuniform sampler2D uLeafFill;\nvarying vec3 vObjPos;\nvarying vec3 vObjNrm;")
      .replace("#include <map_fragment>", `#ifdef USE_MAP
  vec4 sampledDiffuseColor;
  if (vSolid > 0.5) {
    vec3 an = abs(normalize(vObjNrm));
    vec3 bw = pow(an, vec3(4.0)); bw /= (bw.x + bw.y + bw.z + 1e-5);
    vec3 p = vObjPos * 2.6;
    vec3 lc = texture2D(uLeafFill, p.zy).rgb * bw.x + texture2D(uLeafFill, p.xz).rgb * bw.y + texture2D(uLeafFill, p.xy).rgb * bw.z;
    sampledDiffuseColor = vec4(lc, 1.0);
  } else sampledDiffuseColor = texture2D(map, vMapUv);
  diffuseColor *= sampledDiffuseColor;
#endif`);
    if (o.volume) fs = fs.replace("normal *= faceDirection;", "/* volume normals: no flip */");
    sh.fragmentShader = fs;
  };
  m.customProgramCacheKey = () => `natur-${key}-${o.base}-${o.sway}-${o.flutter}-${o.snow}-${o.volume}`;
}

// ---------------------------------------------------------------- geometry builder
const UP = new THREE.Vector3(0, 1, 0);
const tq = new THREE.Quaternion(), tv = new THREE.Vector3(), tv2 = new THREE.Vector3(), tc = new THREE.Color();
type ColFn = (p: THREE.Vector3, n: THREE.Vector3) => number; // returns grey AO factor 0..1 (times base colour)
class GB {
  parts: THREE.BufferGeometry[] = [];
  /** add geometry (non-indexed after this) with matrix, base colour and optional per-vertex shade */
  add(g0: THREE.BufferGeometry, m: THREE.Matrix4 | null, color: number, shade?: ColFn, uvFn?: (p: THREE.Vector3, n: THREE.Vector3, uv: THREE.Vector2) => void): this {
    const g = g0.index ? g0.toNonIndexed() : g0.clone();
    g0.dispose();
    if (!g.getAttribute("normal")) g.computeVertexNormals();
    if (m) g.applyMatrix4(m);
    for (const n of Object.keys(g.attributes)) if (!["position", "normal", "uv"].includes(n)) g.deleteAttribute(n);
    const pos = g.getAttribute("position"), nor = g.getAttribute("normal");
    if (!g.getAttribute("uv")) g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(pos.count * 2), 2));
    const uv = g.getAttribute("uv") as THREE.BufferAttribute;
    const col = new Float32Array(pos.count * 3);
    const base = new THREE.Color(color);
    const p = new THREE.Vector3(), n = new THREE.Vector3(), u = new THREE.Vector2();
    for (let i = 0; i < pos.count; i++) {
      p.fromBufferAttribute(pos, i); n.fromBufferAttribute(nor, i);
      const s = shade ? shade(p, n) : 1;
      col[i * 3] = base.r * s; col[i * 3 + 1] = base.g * s; col[i * 3 + 2] = base.b * s;
      if (uvFn) { u.fromBufferAttribute(uv, i); uvFn(p, n, u); uv.setXY(i, u.x, u.y); }
    }
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    this.parts.push(g);
    return this;
  }
  /** raw triangles (positions, normals, uvs, colours already computed) */
  raw(pos: number[], nrm: number[], uv: number[], col: number[]): this {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(nrm, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    this.parts.push(g);
    return this;
  }
  build(): THREE.BufferGeometry {
    if (!this.parts.length) this.parts.push(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0, 0, 0, 0], 3))
      .setAttribute("normal", new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3)).setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0], 2))
      .setAttribute("color", new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0, 0, 0, 0], 3)));
    const out = mergeGeometries(this.parts, false)!;
    for (const g of this.parts) g.dispose();
    out.computeBoundingSphere();
    return out;
  }
}
function M(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
  return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
}
function noise3(x: number, y: number, z: number, s: number) {
  return Math.sin(x * 7.1 + s) * Math.sin(y * 6.3 + s * 1.7) * Math.sin(z * 5.9 + s * 0.6)
    + 0.5 * Math.sin(x * 13.7 + y * 11.1 + s) * Math.sin(z * 12.3 - s);
}
/** lumpy icosphere (non-indexed, flat-ish normals replaced by spherical ones) */
function lump(r: number, detail: number, amp: number, seed: number): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(r, detail);
  const p = g.getAttribute("position"), n = g.getAttribute("normal");
  for (let i = 0; i < p.count; i++) {
    tv.fromBufferAttribute(p, i);
    tv2.copy(tv).normalize();
    tv.multiplyScalar(1 + amp * noise3(tv2.x, tv2.y, tv2.z, seed));
    p.setXYZ(i, tv.x, tv.y, tv.z);
    n.setXYZ(i, tv2.x, tv2.y, tv2.z);
  }
  return g;
}
/** cylinder segment from a to b (radii ra at a, rb at b) */
function limb(gb: GB, a: THREE.Vector3, b: THREE.Vector3, ra: number, rb: number, sides: number, color: number, y0: number, y1: number, uvs = 3) {
  const d = tv.copy(b).sub(a);
  const len = d.length();
  const g = new THREE.CylinderGeometry(rb, ra, len, sides, 1, true);
  // bark uv: u around, v along (scaled to world length)
  const uv = g.getAttribute("uv");
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * Math.max(1, Math.round(ra * 30)) * 0.5, uv.getY(i) * len * uvs);
  tq.setFromUnitVectors(UP, d.normalize());
  const m = new THREE.Matrix4().compose(tv2.copy(a).lerp(b, 0.5), tq, new THREE.Vector3(1, 1, 1));
  gb.add(g, m, color, (p) => 0.55 + 0.45 * THREE.MathUtils.smoothstep(p.y, y0, y1));
}

// ---------------------------------------------------------------- species
interface Lobe { c: THREE.Vector3; r: number }
interface TreeSpec {
  trunkH: number; trunkR: number; lean: number;
  crownY: number; crownR: number; crownSY: number;   // crown ellipsoid centre height, radius, vertical squash
  branches: number; branchUp: number; sub: number;    // main branches, their tilt from vertical, sub-branches per main
  lobeR: number; lobes: number; cards: number; card: number;
  barkCol: number; hang?: boolean; birch?: boolean;
}
const SPEC: Record<"oak" | "beech" | "birch" | "willow" | "fruit", TreeSpec> = {
  oak:    { trunkH: 0.5, trunkR: 0.085, lean: 0.05, crownY: 1.0, crownR: 0.52, crownSY: 0.78, branches: 5, branchUp: 0.85, sub: 2, lobeR: 0.25, lobes: 7, cards: 58, card: 0.34, barkCol: 0x8a7a68 },
  beech:  { trunkH: 0.72, trunkR: 0.07, lean: 0.03, crownY: 1.22, crownR: 0.46, crownSY: 1.05, branches: 5, branchUp: 0.55, sub: 2, lobeR: 0.23, lobes: 7, cards: 54, card: 0.31, barkCol: 0xa8a49a },
  birch:  { trunkH: 0.75, trunkR: 0.04, lean: 0.06, crownY: 1.3, crownR: 0.3, crownSY: 1.55, branches: 6, branchUp: 0.45, sub: 1, lobeR: 0.17, lobes: 7, cards: 46, card: 0.27, barkCol: 0xffffff, birch: true },
  willow: { trunkH: 0.45, trunkR: 0.1, lean: 0.08, crownY: 0.92, crownR: 0.6, crownSY: 0.62, branches: 6, branchUp: 1.0, sub: 1, lobeR: 0.26, lobes: 7, cards: 64, card: 0.4, barkCol: 0x7a6a58, hang: true },
  fruit:  { trunkH: 0.3, trunkR: 0.05, lean: 0.08, crownY: 0.68, crownR: 0.36, crownSY: 0.78, branches: 4, branchUp: 0.95, sub: 2, lobeR: 0.2, lobes: 7, cards: 52, card: 0.26, barkCol: 0x8a7a68 },
};
interface TreeGeo { wood: THREE.BufferGeometry; crown: THREE.BufferGeometry; crownLo: THREE.BufferGeometry; woodLo: THREE.BufferGeometry; fruit?: THREE.BufferGeometry }

/** skeleton + crown for a broadleaf tree */
function broadleaf(sp: TreeSpec, seed: number, cardsF: number): TreeGeo {
  const r = rng(seed);
  const wood = new GB(), woodLo = new GB();
  const top = sp.crownY + sp.crownR * sp.crownSY;
  // trunk in 3 bent segments
  const lx = (r() - 0.5) * sp.lean * 2, lz = (r() - 0.5) * sp.lean * 2;
  const tp: THREE.Vector3[] = [];
  for (let i = 0; i <= 3; i++) { const t = i / 3; tp.push(new THREE.Vector3(lx * t * t + (r() - 0.5) * 0.015 * i, sp.trunkH * t, lz * t * t + (r() - 0.5) * 0.015 * i)); }
  tp[0]!.y = -0.06;
  for (let i = 0; i < 3; i++) limb(wood, tp[i]!, tp[i + 1]!, sp.trunkR * (1.25 - i * 0.12) * (i === 0 ? 1.2 : 1), sp.trunkR * (1.1 - i * 0.12), QF >= 1 ? 8 : 6, sp.barkCol, 0, top);
  // root flare
  for (let k = 0; k < (QF >= 1 ? 4 : 0); k++) {
    const a = k * 1.57 + r() * 0.6;
    limb(wood, new THREE.Vector3(Math.cos(a) * sp.trunkR * 2.1, -0.02, Math.sin(a) * sp.trunkR * 2.1), new THREE.Vector3(Math.cos(a) * sp.trunkR * 0.4, sp.trunkH * 0.22, Math.sin(a) * sp.trunkR * 0.4), sp.trunkR * 0.35, sp.trunkR * 0.55, 5, sp.barkCol, 0, top);
  }
  limb(woodLo, new THREE.Vector3(0, -0.06, 0), tp[3]!, sp.trunkR * 1.3, sp.trunkR * 0.8, 5, sp.barkCol, 0, top);
  const fork = tp[3]!;
  const lobes: Lobe[] = [];
  const cc = new THREE.Vector3(lx, sp.crownY, lz);
  // main branches towards points on the crown ellipsoid
  for (let i = 0; i < sp.branches; i++) {
    const a = (i / sp.branches) * Math.PI * 2 + r() * 0.8;
    const tilt = sp.branchUp * (0.75 + r() * 0.5);
    const dir = new THREE.Vector3(Math.cos(a) * Math.sin(tilt), Math.cos(tilt), Math.sin(a) * Math.sin(tilt));
    const end = cc.clone().add(new THREE.Vector3(dir.x * sp.crownR * 0.72, (dir.y - 0.25) * sp.crownR * sp.crownSY * 0.9, dir.z * sp.crownR * 0.72));
    if (sp.hang) end.y = Math.max(end.y, sp.crownY + 0.05);
    const mid = fork.clone().lerp(end, 0.5).add(new THREE.Vector3((r() - 0.5) * 0.06, (r() - 0.3) * 0.06, (r() - 0.5) * 0.06));
    const rb = sp.trunkR * 0.62;
    limb(wood, fork, mid, rb, rb * 0.7, QF >= 1 ? 6 : 4, sp.barkCol, 0, top);
    limb(wood, mid, end, rb * 0.7, rb * 0.32, QF >= 1 ? 5 : 4, sp.barkCol, 0, top);
    lobes.push({ c: end.clone(), r: sp.lobeR * (0.85 + r() * 0.35) });
    for (let s = 0; s < sp.sub; s++) {
      const from = fork.clone().lerp(end, 0.45 + s * 0.25);
      const sa = a + (s ? 1 : -1) * (0.6 + r() * 0.5);
      const sd = new THREE.Vector3(Math.cos(sa) * 0.8, 0.55 + r() * 0.4, Math.sin(sa) * 0.8).normalize();
      const sl = sp.crownR * (0.35 + r() * 0.25);
      const se = from.clone().addScaledVector(sd, sl);
      limb(wood, from, se, rb * 0.42, rb * 0.15, 4, sp.barkCol, 0, top);
      if (lobes.length < sp.lobes) lobes.push({ c: se.clone(), r: sp.lobeR * (0.7 + r() * 0.3) });
    }
  }
  // twigs for winter silhouettes
  for (let i = 0; i < (QF >= 1 ? 10 : 0); i++) {
    const L = lobes[i % lobes.length]!;
    const d = new THREE.Vector3(r() - 0.5, r() * 0.8 + 0.2, r() - 0.5).normalize();
    limb(wood, L.c, L.c.clone().addScaledVector(d, L.r * (0.7 + r() * 0.5)), 0.008, 0.003, 3, sp.barkCol, 0, top);
  }
  lobes.push({ c: cc.clone().add(new THREE.Vector3(0, sp.crownR * sp.crownSY * 0.25, 0)), r: sp.lobeR * 1.15 });
  // ---- crown: core lumps (texture centre: dense leaves) + leaf cards
  const crown = new GB(), crownLo = new GB();
  const cy0 = sp.crownY - sp.crownR * sp.crownSY, cy1 = top;
  const shade = (p: THREE.Vector3, n: THREE.Vector3) => {
    const h = THREE.MathUtils.smoothstep(p.y, cy0, cy1);
    return (0.5 + 0.5 * h) * (0.8 + 0.2 * Math.max(0, n.y));
  };
  const coreUV = solidUV(2.4);
  lobes.forEach((L, i) => {
    const g = lump(L.r * (sp.hang ? 0.7 : 0.82), i === lobes.length - 1 ? 1 : 0, 0.14, seed + i);
    crown.add(g, M(L.c.x, L.c.y, L.c.z, 0, 0, 0, 1, sp.hang ? 0.75 : 0.92, 1), 0xffffff, shade, coreUV);
    if (i % 3 === 0 || i === lobes.length - 1) crownLo.add(lump(L.r * (i === lobes.length - 1 ? 1.5 : 1.2), 0, 0.12, seed + i), M(L.c.x, L.c.y, L.c.z, 0, 0, 0, 1, 0.92, 1), 0xffffff, shade, coreUV);
  });
  // cards
  const nCards = Math.round(sp.cards * cardsF);
  const pos: number[] = [], nrm: number[] = [], uvs: number[] = [], col: number[] = [];
  const fruitG = new GB();
  for (let i = 0; i < nCards; i++) {
    const L = lobes[Math.floor(r() * lobes.length)]!;
    let d = new THREE.Vector3(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1);
    if (d.lengthSq() < 0.01) d.set(0, 1, 0);
    d.normalize();
    if (sp.hang) d.y = Math.abs(d.y) * 0.6 + 0.2, d.normalize();
    const c = L.c.clone().addScaledVector(d, L.r * (0.55 + r() * 0.45));
    const s = sp.card * (0.8 + r() * 0.4);
    let ax: THREE.Vector3, ay: THREE.Vector3;
    if (sp.hang) {
      // hanging willow curtain: vertical card, texture top at the attachment point
      const out = new THREE.Vector3(c.x - cc.x, 0, c.z - cc.z).normalize();
      ax = new THREE.Vector3(-out.z, 0, out.x).multiplyScalar(s * 0.5);
      ay = new THREE.Vector3(out.x * 0.15, 1, out.z * 0.15).normalize().multiplyScalar(s * 1.5);
      c.y -= s * 0.5;
      c.addScaledVector(out, 0.04);
    } else {
      // card roughly facing outward, random roll
      const nn = d.clone().add(new THREE.Vector3(r() - 0.5, r() - 0.5 + 0.3, r() - 0.5)).normalize();
      const t1 = Math.abs(nn.y) < 0.9 ? new THREE.Vector3(0, 1, 0).cross(nn).normalize() : new THREE.Vector3(1, 0, 0).cross(nn).normalize();
      const t2 = nn.clone().cross(t1);
      const roll = r() * Math.PI * 2;
      ax = t1.clone().multiplyScalar(Math.cos(roll)).addScaledVector(t2, Math.sin(roll)).multiplyScalar(s * 0.5);
      ay = nn.clone().cross(ax).normalize().multiplyScalar(s * 0.5);
    }
    const corners = [[-1, -1, 0, 0], [1, -1, 1, 0], [1, 1, 1, 1], [-1, -1, 0, 0], [1, 1, 1, 1], [-1, 1, 0, 1]] as const;
    for (const [sx, sy, u, v] of corners) {
      const p = c.clone().addScaledVector(ax, sx).addScaledVector(ay, sy);
      const n = p.clone().sub(cc); n.y /= sp.crownSY; n.normalize().lerp(d, 0.35).normalize();
      if (sp.hang) n.y = Math.max(n.y, -0.1), n.normalize();
      const sh = shade(p, n) * (0.85 + 0.15 * (p.distanceTo(L.c) / (L.r * 1.5)));
      pos.push(p.x, p.y, p.z); nrm.push(n.x, n.y, n.z); uvs.push(u, v); col.push(sh, sh, sh);
    }
    // fruit dangling under some cards (apples / pears / cherries – tinted per tree)
    if (!sp.hang && sp === SPEC.fruit && i % 3 === 0) fruitG.add(new THREE.IcosahedronGeometry(0.032, 0), M(c.x, c.y - 0.05, c.z), 0xffffff, (_p, n) => 0.7 + 0.3 * Math.max(0, n.y));
  }
  crown.raw(pos, nrm, uvs, col);
  return { wood: wood.build(), crown: crown.build(), crownLo: crownLo.build(), woodLo: woodLo.build(), fruit: sp === SPEC.fruit ? fruitG.build() : undefined };
}

/** spruce: conical, tiers of drooping needle branches around a cone core */
function spruce(seed: number, cardsF: number): TreeGeo {
  const r = rng(seed);
  const wood = new GB(), woodLo = new GB(), crown = new GB(), crownLo = new GB();
  const H = 1.75, bark = 0x7a6450;
  limb(wood, new THREE.Vector3(0, -0.06, 0), new THREE.Vector3(0, H * 0.95, 0), 0.06, 0.012, 7, bark, 0, H);
  limb(woodLo, new THREE.Vector3(0, -0.06, 0), new THREE.Vector3(0, 0.4, 0), 0.06, 0.04, 5, bark, 0, H);
  const shade = (p: THREE.Vector3, n: THREE.Vector3) => (0.62 + 0.38 * THREE.MathUtils.smoothstep(p.y, 0.2, H)) * (0.8 + 0.2 * Math.max(0, n.y));
  const coreUV = solidUV(2.4);
  // core cones
  const tiers = 5;
  for (let i = 0; i < tiers; i++) {
    const t = i / tiers, y = 0.3 + t * (H - 0.45), rad = 0.46 * (1 - t * 0.82), h = 0.5 - t * 0.12;
    const cone = new THREE.ConeGeometry(rad * 0.85, h * 1.1, 9, 1, true);
    crown.add(cone, M(0, y + h / 2, 0, 0, i * 0.7), 0xffffff, shade, coreUV);
    if (i % 2 === 0) crownLo.add(new THREE.ConeGeometry(rad * 1.02, h * 1.5, 7, 1), M(0, y + h * 0.7, 0, 0, i), 0xffffff, shade, coreUV);
  }
  // branch cards: per whorl a ring of horizontal drooping cards, texture base (v=0) at the stem
  const pos: number[] = [], nrm: number[] = [], uvs: number[] = [], col: number[] = [];
  const whorls = Math.max(5, Math.round(11 * Math.max(cardsF, 0.5)));
  for (let w = 0; w < whorls; w++) {
    const t = w / whorls, y = 0.32 + t * (H - 0.4);
    const len = 0.5 * (1 - t * 0.85) + 0.06;
    const n = Math.max(3, Math.round((8 - t * 4) * Math.max(cardsF, 0.5)));
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + w * 0.9 + r() * 0.4;
      const out = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
      const side = new THREE.Vector3(-out.z, 0, out.x);
      const droop = 0.35 + r() * 0.2;
      const dirv = out.clone().multiplyScalar(Math.cos(droop)).add(new THREE.Vector3(0, -Math.sin(droop), 0));
      const base = new THREE.Vector3(0, y, 0).addScaledVector(out, 0.02);
      const wdt = len * 0.75;
      const tilt = (r() - 0.5) * 0.5;
      const sideT = side.clone().multiplyScalar(Math.cos(tilt)).add(new THREE.Vector3(0, Math.sin(tilt), 0));
      const quad = [[-0.5, 0, 0, 0], [0.5, 0, 1, 0], [0.5, 1, 1, 1], [-0.5, 0, 0, 0], [0.5, 1, 1, 1], [-0.5, 1, 0, 1]] as const;
      for (const [sx, sy, u, v] of quad) {
        const p = base.clone().addScaledVector(sideT, sx * wdt).addScaledVector(dirv, sy * len);
        p.y -= sy * sy * 0.06; // droop curve
        const nn = new THREE.Vector3(p.x, (p.y - y) + 0.35, p.z).normalize();
        const sh = shade(p, nn) * (0.75 + 0.25 * sy);
        pos.push(p.x, p.y, p.z); nrm.push(nn.x, nn.y, nn.z); uvs.push(u, v); col.push(sh, sh, sh);
      }
    }
  }
  // top
  crown.add(new THREE.ConeGeometry(0.06, 0.28, 6), M(0, H + 0.02, 0), 0xffffff, shade, coreUV);
  crown.raw(pos, nrm, uvs, col);
  return { wood: wood.build(), crown: crown.build(), crownLo: crownLo.build(), woodLo: woodLo.build() };
}

/** pine: tall bare reddish trunk, a few flat needle clusters at the top */
function pine(seed: number, cardsF: number): TreeGeo {
  const r = rng(seed);
  const wood = new GB(), woodLo = new GB(), crown = new GB(), crownLo = new GB();
  const H = 1.25, bark = 0xb08870;
  const lx = (r() - 0.5) * 0.16, lz = (r() - 0.5) * 0.16;
  const mid = new THREE.Vector3(lx * 0.3, H * 0.5, lz * 0.3), topP = new THREE.Vector3(lx, H, lz);
  limb(wood, new THREE.Vector3(0, -0.06, 0), mid, 0.062, 0.048, 7, bark, 0, H + 0.4);
  limb(wood, mid, topP, 0.048, 0.03, 6, bark, 0, H + 0.4);
  limb(woodLo, new THREE.Vector3(0, -0.06, 0), topP, 0.06, 0.035, 5, bark, 0, H + 0.4);
  const lobes: Lobe[] = [{ c: topP.clone().add(new THREE.Vector3(0, 0.22, 0)), r: 0.2 }];
  for (let i = 0; i < 4; i++) {
    const a = i * 1.6 + r() * 0.8;
    const from = mid.clone().lerp(topP, 0.55 + i * 0.12);
    const e = from.clone().add(new THREE.Vector3(Math.cos(a) * (0.25 + r() * 0.1), 0.16 + r() * 0.12, Math.sin(a) * (0.25 + r() * 0.1)));
    limb(wood, from, e, 0.022, 0.01, 5, bark, 0, H + 0.4);
    lobes.push({ c: e.clone().add(new THREE.Vector3(0, 0.05, 0)), r: 0.15 + r() * 0.05 });
  }
  const shade = (p: THREE.Vector3, n: THREE.Vector3) => (0.55 + 0.45 * THREE.MathUtils.smoothstep(p.y, H - 0.1, H + 0.5)) * (0.75 + 0.25 * Math.max(0, n.y));
  const coreUV = solidUV(2.4);
  for (const [i, L] of lobes.entries()) {
    crown.add(lump(L.r * 0.75, 1, 0.15, seed + i), M(L.c.x, L.c.y, L.c.z, 0, 0, 0, 1, 0.55, 1), 0xffffff, shade, coreUV);
    if (i % 2 === 0) crownLo.add(lump(L.r * 1.25, 0, 0.12, seed + i), M(L.c.x, L.c.y, L.c.z, 0, 0, 0, 1, 0.6, 1), 0xffffff, shade, coreUV);
  }
  const pos: number[] = [], nrm: number[] = [], uvs: number[] = [], col: number[] = [];
  const n = Math.round(30 * Math.max(cardsF, 0.5));
  for (let i = 0; i < n; i++) {
    const L = lobes[i % lobes.length]!;
    const a = r() * Math.PI * 2;
    const out = new THREE.Vector3(Math.cos(a), 0.35 + r() * 0.5, Math.sin(a)).normalize();
    const base = L.c.clone().addScaledVector(out, L.r * 0.2);
    const len = L.r * 1.5, wdt = len * 0.8;
    const side = new THREE.Vector3(-out.z, 0, out.x).normalize();
    const quad = [[-0.5, 0, 0, 0], [0.5, 0, 1, 0], [0.5, 1, 1, 1], [-0.5, 0, 0, 0], [0.5, 1, 1, 1], [-0.5, 1, 0, 1]] as const;
    for (const [sx, sy, u, v] of quad) {
      const p = base.clone().addScaledVector(side, sx * wdt).addScaledVector(out, sy * len);
      const nn = p.clone().sub(topP).normalize();
      nn.y = Math.abs(nn.y) + 0.3; nn.normalize();
      const sh = shade(p, nn);
      pos.push(p.x, p.y, p.z); nrm.push(nn.x, nn.y, nn.z); uvs.push(u, v); col.push(sh, sh, sh);
    }
  }
  crown.raw(pos, nrm, uvs, col);
  return { wood: wood.build(), crown: crown.build(), crownLo: crownLo.build(), woodLo: woodLo.build() };
}

/** bush: a few low lobes with leaf cards */
function bushGeo(seed: number, cardsF: number): { hi: THREE.BufferGeometry; lo: THREE.BufferGeometry } {
  const r = rng(seed);
  const hi = new GB(), lo = new GB();
  const lobes: Lobe[] = [{ c: new THREE.Vector3(0, 0.13, 0), r: 0.17 }, { c: new THREE.Vector3(0.14, 0.09, 0.05), r: 0.13 }, { c: new THREE.Vector3(-0.12, 0.08, -0.06), r: 0.12 }, { c: new THREE.Vector3(0.02, 0.08, 0.14), r: 0.11 }];
  const shade = (p: THREE.Vector3, n: THREE.Vector3) => (0.5 + 0.5 * THREE.MathUtils.smoothstep(p.y, -0.02, 0.32)) * (0.8 + 0.2 * Math.max(0, n.y));
  const coreUV = solidUV(2.4);
  lobes.forEach((L, i) => {
    hi.add(lump(L.r * 0.8, 1, 0.15, seed + i), M(L.c.x, L.c.y, L.c.z, 0, 0, 0, 1, 0.85, 1), 0xffffff, shade, coreUV);
    if (i < 2) lo.add(lump(L.r * 1.05, QF >= 1 ? 1 : 0, 0.15, seed + i), M(L.c.x, L.c.y, L.c.z, 0, 0, 0, 1, 0.85, 1), 0xffffff, shade, coreUV);
  });
  const pos: number[] = [], nrm: number[] = [], uvs: number[] = [], col: number[] = [];
  const cc = new THREE.Vector3(0, 0.08, 0);
  const n = Math.round(22 * cardsF);
  for (let i = 0; i < n; i++) {
    const L = lobes[i % lobes.length]!;
    const d = new THREE.Vector3(r() * 2 - 1, r() * 1.4 - 0.3, r() * 2 - 1).normalize();
    const c = L.c.clone().addScaledVector(d, L.r * (0.6 + r() * 0.4));
    const s = 0.17 * (0.8 + r() * 0.4);
    const nn = d.clone().add(new THREE.Vector3(r() - 0.5, r() - 0.2, r() - 0.5)).normalize();
    const t1 = Math.abs(nn.y) < 0.9 ? new THREE.Vector3(0, 1, 0).cross(nn).normalize() : new THREE.Vector3(1, 0, 0).cross(nn).normalize();
    const t2 = nn.clone().cross(t1).multiplyScalar(s * 0.5); t1.multiplyScalar(s * 0.5);
    const corners = [[-1, -1, 0, 0], [1, -1, 1, 0], [1, 1, 1, 1], [-1, -1, 0, 0], [1, 1, 1, 1], [-1, 1, 0, 1]] as const;
    for (const [sx, sy, u, v] of corners) {
      const p = c.clone().addScaledVector(t1, sx).addScaledVector(t2, sy);
      const nm = p.clone().sub(cc).normalize().lerp(d, 0.3).normalize();
      const sh = shade(p, nm);
      pos.push(p.x, Math.max(p.y, 0.0), p.z); nrm.push(nm.x, nm.y, nm.z); uvs.push(u, v); col.push(sh, sh, sh);
    }
  }
  hi.raw(pos, nrm, uvs, col);
  return { hi: hi.build(), lo: lo.build() };
}

// ---------------------------------------------------------------- small nature props
function smallGeos() {
  const r = rng(77);
  // mossy stone: rock-textured lump with moss on top (vertex colour)
  const stoneG = (seed: number, flat: number) => {
    const g = lump(0.14, 1, 0.22, seed);
    const p = g.getAttribute("position");
    for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) * flat);
    g.computeVertexNormals();
    return g;
  };
  const moss = (p: THREE.Vector3, n: THREE.Vector3) => n.y;
  const mossCol = (g: THREE.BufferGeometry, y0: number) => {
    const c = g.getAttribute("color"), n = g.getAttribute("normal"), p = g.getAttribute("position");
    const rock = new THREE.Color(0xb8b2a6), mo = new THREE.Color(0x6a8a3a);
    for (let i = 0; i < c.count; i++) {
      const t = THREE.MathUtils.smoothstep(n.getY(i) + Math.sin(p.getX(i) * 40 + p.getZ(i) * 33) * 0.15, 0.45, 0.85);
      const ao = 0.6 + 0.4 * THREE.MathUtils.smoothstep(p.getY(i), y0, y0 + 0.2);
      tc.copy(rock).lerp(mo, t).multiplyScalar(ao);
      c.setXYZ(i, tc.r, tc.g, tc.b);
    }
    return g;
  };
  void moss;
  const stone = mossCol(new GB().add(stoneG(3, 0.62), M(0, 0.03, 0), 0xffffff).build(), -0.05);
  const boulder = mossCol(new GB().add(stoneG(9, 0.75), M(0, 0.06, 0, 0, 0, 0, 2.6, 2.2, 2.4), 0xffffff).add(stoneG(5, 0.7), M(0.28, 0.02, 0.12, 0, 1, 0, 1.3), 0xffffff).build(), -0.05);
  // stump: cut top with rings (lighter), roots, a little moss
  const stG = new GB();
  stG.add(new THREE.CylinderGeometry(0.075, 0.1, 0.14, 10, 1, true), M(0, 0.06, 0), 0x6a5038, (p) => 0.6 + 0.4 * THREE.MathUtils.smoothstep(p.y, -0.02, 0.13));
  stG.add(new THREE.CircleGeometry(0.075, 10).rotateX(-Math.PI / 2), M(0, 0.13, 0), 0xd8b888, (p) => 0.75 + 0.25 * Math.cos(Math.hypot(p.x, p.z) * 120));
  for (let k = 0; k < 4; k++) { const a = k * 1.6 + 0.3; stG.add(new THREE.CylinderGeometry(0.012, 0.035, 0.14, 5), M(Math.cos(a) * 0.1, 0.015, Math.sin(a) * 0.1, Math.sin(a) * 1.2, 0, -Math.cos(a) * 1.2), 0x5a4430); }
  stG.add(lump(0.05, 0, 0.2, 2), M(0.06, 0.08, 0.05, 0, 0, 0, 1, 0.4, 1), 0x6a8a3a);
  const stump = stG.build();
  // fallen log: bark cylinder, light end grain, moss on top, a broken branch
  const lg = new GB();
  lg.add(new THREE.CylinderGeometry(0.075, 0.085, 0.95, 9, 1, true), M(0, 0.07, 0, 0, 0, Math.PI / 2), 0x6e5a44, (_p, n) => 0.6 + 0.4 * Math.max(0, n.y));
  lg.add(new THREE.CircleGeometry(0.075, 9).rotateY(Math.PI / 2), M(0.475, 0.07, 0), 0xc8a878);
  lg.add(new THREE.CircleGeometry(0.085, 9).rotateY(-Math.PI / 2), M(-0.475, 0.07, 0), 0xc8a878);
  lg.add(new THREE.CylinderGeometry(0.076, 0.087, 0.55, 9, 1, true, -0.9, 1.8), M(0.1, 0.075, 0, 0, 0, Math.PI / 2, 1.04, 1, 1.04), 0x6a7a40, (p) => 0.75 + 0.2 * Math.sin(p.x * 30));
  lg.add(new THREE.CylinderGeometry(0.012, 0.025, 0.25, 5), M(-0.2, 0.17, 0.05, 0.4, 0, 0.6), 0x6e5a44);
  for (let i = 0; i < 3; i++) lg.add(new THREE.CylinderGeometry(0.02, 0.028, 0.03, 7), M(0.1 + i * 0.12, 0.14, -0.04 + i * 0.03), 0xd8c0a0); // little bracket fungi
  const log = lg.build();
  // fern: arching fronds (crossed bent strips), tinted per season; uses the needle card texture
  const fe = new GB();
  {
    const pos: number[] = [], nrm: number[] = [], uvs: number[] = [], col: number[] = [];
    const fronds = 7;
    for (let i = 0; i < fronds; i++) {
      const a = (i / fronds) * Math.PI * 2 + r() * 0.4;
      const out = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)), side = new THREE.Vector3(-out.z, 0, out.x);
      const L = 0.24 + r() * 0.08, W = 0.11, segs = 3;
      for (let s = 0; s < segs; s++) {
        const pt = (t: number) => new THREE.Vector3(0, 0, 0).addScaledVector(out, t * L).add(new THREE.Vector3(0, Math.sin(t * Math.PI * 0.85) * 0.17 + 0.01, 0));
        const t0 = s / segs, t1 = (s + 1) / segs;
        const p0 = pt(t0), p1 = pt(t1);
        const w0 = W * (1 - t0 * 0.7), w1 = W * (1 - t1 * 0.7);
        const quad: [THREE.Vector3, number, number][] = [
          [p0.clone().addScaledVector(side, -w0 / 2), 0, t0], [p0.clone().addScaledVector(side, w0 / 2), 1, t0], [p1.clone().addScaledVector(side, w1 / 2), 1, t1],
          [p0.clone().addScaledVector(side, -w0 / 2), 0, t0], [p1.clone().addScaledVector(side, w1 / 2), 1, t1], [p1.clone().addScaledVector(side, -w1 / 2), 0, t1],
        ];
        for (const [p, u, v] of quad) { pos.push(p.x, p.y, p.z); nrm.push(out.x * 0.3, 0.95, out.z * 0.3); uvs.push(u, v); const sh = 0.6 + 0.4 * v; col.push(sh, sh, sh); }
      }
    }
    fe.raw(pos, nrm, uvs, col);
  }
  const fern = fe.build();
  // mushrooms: a small group of caps (red with dots / brown)
  const mu = new GB();
  for (let i = 0; i < 5; i++) {
    const a = r() * 6.28, d = r() * 0.09, x = Math.cos(a) * d, z = Math.sin(a) * d, h = 0.03 + r() * 0.035, red = i % 2 === 0;
    mu.add(new THREE.CylinderGeometry(0.008, 0.011, h, 5), M(x, h / 2, z), 0xf0e8d8);
    mu.add(new THREE.SphereGeometry(0.026 + r() * 0.012, 6, 2, 0, Math.PI * 2, 0, Math.PI / 2), M(x, h, z, 0, 0, 0, 1, 0.75, 1), red ? 0xc8302a : 0x9a6a3a, (_p, n) => 0.6 + 0.4 * n.y);
    if (red) for (let k = 0; k < 3; k++) mu.add(new THREE.IcosahedronGeometry(0.005, 0), M(x + Math.cos(k * 2.1) * 0.014, h + 0.015, z + Math.sin(k * 2.1) * 0.014), 0xffffff);
  }
  const mushroom = mu.build();
  // reeds: a clump of tall blades; cattail: blades + brown cigars
  const blades = (g: GB, n: number, hMin: number, hMax: number, color: number, seed: number) => {
    const rr = rng(seed);
    for (let i = 0; i < n; i++) {
      const a = rr() * 6.28, d = rr() * 0.08, h = hMin + rr() * (hMax - hMin);
      const tilt = (rr() - 0.5) * 0.35;
      const bl = new THREE.PlaneGeometry(0.03, h, 1, 2);
      const p = bl.getAttribute("position");
      for (let k = 0; k < p.count; k++) { const y = p.getY(k) + h / 2; p.setX(k, p.getX(k) * (1 - y / h * 0.85)); p.setZ(k, (y / h) * (y / h) * 0.06); }
      g.add(bl, M(Math.cos(a) * d, h / 2, Math.sin(a) * d, tilt, rr() * 6.28, (rr() - 0.5) * 0.3), color, (pp) => 0.55 + 0.45 * Math.min(1, pp.y / h));
    }
  };
  const rg = new GB(); blades(rg, 16, 0.22, 0.42, 0x8aa858, 5);
  const reed = rg.build();
  const cg = new GB(); blades(cg, 10, 0.25, 0.4, 0x7a9a4a, 8);
  for (let i = 0; i < 4; i++) { const a = i * 1.7, x = Math.cos(a) * 0.04, z = Math.sin(a) * 0.04, h = 0.36 + i * 0.03; cg.add(new THREE.CylinderGeometry(0.004, 0.004, h, 3), M(x, h / 2, z), 0x6a7a40); cg.add(new THREE.CylinderGeometry(0.014, 0.014, 0.07, 5), M(x, h - 0.02, z), 0x5a3a22); }
  const cattail = cg.build();
  return { stone, boulder, stump, log, fern, mushroom, reed, cattail };
}

/** flowers: green tuft + blooms (tinted per instance), wheat: stalk bundle — kept from the original set */
function cropGeos() {
  const r = rng(42);
  const fl = new GB(), fb = new GB();
  for (let i = 0; i < 9; i++) {
    const a = r() * Math.PI * 2, d = r() * 0.14, h = 0.05 + r() * 0.07;
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    fl.add(new THREE.ConeGeometry(0.018, h, 4), M(x, h / 2, z, (r() - 0.5) * 0.4, 0, (r() - 0.5) * 0.4), 0x4a7a32, (p) => 0.6 + 0.4 * Math.min(1, p.y / 0.1));
    fb.add(new THREE.IcosahedronGeometry(0.02 + r() * 0.008, 0), M(x, h + 0.01, z, 0, r() * 3, 0, 1, 0.6, 1), 0xffffff, (_p, n) => 0.8 + 0.2 * n.y);
  }
  fl.add(lump(0.06, 1, 0.2, 9), M(0, 0.02, 0, 0, 0, 0, 1.2, 0.45, 1.2), 0x5a8a3a);
  const wh = new GB(), whLo = new GB();
  // Wheat grows in five loose rows across the tile. Every stem is built with its base at the origin, so the
  // tilt pivots in the soil and the ear/blade use the very same matrix – nothing detaches or floats.
  const rowZ = [-0.36, -0.18, 0, 0.18, 0.36];
  for (const zr of rowZ) {
    for (let k = 0; k < 7; k++) {
      const x = -0.42 + k * 0.14 + (r() - 0.5) * 0.05;
      const z = zr + (r() - 0.5) * 0.05;
      const h = 0.2 + r() * 0.07;
      const tx = (r() - 0.5) * 0.26, tz = (r() - 0.5) * 0.26;
      const sh = (p: THREE.Vector3) => 0.55 + 0.45 * Math.min(1, p.y / 0.3);
      const stem = new THREE.CylinderGeometry(0.0045, 0.0075, h, 4, 1, true); stem.translate(0, h / 2, 0);
      wh.add(stem, M(x, 0, z, tx, 0, tz), 0xffffff, sh);
      const ear = new THREE.ConeGeometry(0.013, 0.075, 5, 1, true); ear.translate(0, h + 0.032, 0);
      wh.add(ear, M(x, 0, z, tx, 0, tz), 0xffffff, sh);
      const bh = 0.13 + r() * 0.05;
      const blade = new THREE.ConeGeometry(0.014, bh, 3, 1, true); blade.translate(0, bh / 2, 0);
      wh.add(blade, M(x + (r() - 0.5) * 0.03, 0.012, z + (r() - 0.5) * 0.03, 0.35 + r() * 0.3, r() * 6.28, 0, 1, 1, 0.35), 0xffffff, sh);
    }
  }
  // far LOD: a simple strip per row
  for (const zr of rowZ) whLo.add(new THREE.BoxGeometry(0.84, 0.25, 0.05), M(0, 0.125, zr), 0xffffff, (p) => 0.55 + 0.45 * Math.min(1, p.y / 0.3));
  return { flowerLeaves: fl.build(), flowerBlooms: fb.build(), wheat: wh.build(), wheatLo: whLo.build() };
}

// ---------------------------------------------------------------- extra nature placement from the map (shared with village-detail)
export type NatKind = "oak" | "beech" | "birch" | "willow" | "fruit" | "pine" | "spruce" | "bush" | "stone" | "boulder" | "stump" | "log" | "fern" | "mushroom" | "reed" | "cattail" | "flowers" | "wheat";
export interface NatItem { k: NatKind; x: number; y: number; v: number; prop?: Prop }
export interface NaturEnv { map: WorldMap; buildings: Building[] }
/** [Landscapes] willows stand by rivers, hardly on beaches */
const WILLOW: Record<Landscape, number> = { valley: 0.16, coast: 0.02, mountains: 0.06, forest: 0.18, plains: 0.12, desert: 0.03 };
const extrasCache = new WeakMap<WorldMap, { items: NatItem[]; blocked: Set<number> }>();
/** Deterministic extra nature (orchards, willows, reeds, undergrowth …) placed from the map. `blocked` = tiles
 *  taken by added trees (village-detail keeps them free). */
export function natureExtras(map: WorldMap, buildings: Building[]): { items: NatItem[]; blocked: Set<number> } {
  const hit = extrasCache.get(map);
  if (hit) return hit;
  const W = map.width, H = map.height;
  const ter = (x: number, y: number) => (x < 0 || y < 0 || x >= W || y >= H ? null : map.terrain[y * W + x]!);
  const items: NatItem[] = [], blocked = new Set<number>();
  const occ = new Uint8Array(W * H); // 1 building + margin, 2 prop tree/stone, 3 road-ish
  for (const b of buildings) {
    for (let y = b.y - 1; y < b.y + b.h + 1; y++) for (let x = b.x - 1; x < b.x + b.w + 1; x++) if (x >= 0 && y >= 0 && x < W && y < H) occ[y * W + x] = 1;
    if (b.door.x >= 0 && b.door.y >= 0 && b.door.x < W && b.door.y < H) occ[b.door.y * W + b.door.x] = 1;
  }
  for (const p of map.props) if (p.kind !== "flowers" && p.kind !== "wheat") { const x = Math.floor(p.x), y = Math.floor(p.y); if (x >= 0 && y >= 0 && x < W && y < H && !occ[y * W + x]) occ[y * W + x] = 2; }
  for (const [kx, ky, kw, kh] of map.keep ?? []) for (let y = ky; y < ky + kh; y++) for (let x = kx; x < kx + kw; x++) if (x >= 0 && y >= 0 && x < W && y < H) occ[y * W + x] = 1; // [Beneath] [Saints] [Water works]
  if (map.play) for (let y = map.play.y - 1; y <= map.play.y + 1; y++) for (let x = map.play.x - 3; x <= map.play.x + 3; x++) if (x >= 0 && y >= 0 && x < W && y < H) occ[y * W + x] = 1; // [Leisure] the playground
  for (const k of map.trodden ?? []) if ((k & 3) >= 2 && !occ[k >> 2]) occ[k >> 2] = 3; // [Paths] nothing grows on a clear path
  for (const [, gx, gy, gw, gh] of [...(map.fences?.gardens ?? []), ...(map.fences?.pastures ?? [])]) for (let y = gy; y < gy + gh; y++) for (let x = gx; x < gx + gw; x++) if (!occ[y * W + x]) occ[y * W + x] = 3; // [Fences]
  const green = (x: number, y: number) => { const t = ter(x, y); return t === "grass" || t === "meadow"; };
  const nearWater = (x: number, y: number, d: number) => { for (let yy = y - d; yy <= y + d; yy++) for (let xx = x - d; xx <= x + d; xx++) if (ter(xx, yy) === "water") return true; return false; };
  const near = (x: number, y: number, t: string) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => ter(x + dx!, y + dy!) === t);
  const roadNear = (x: number, y: number) => [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => { const t = ter(x + dx!, y + dy!); return t === "road" || t === "plaza"; });
  // ---- fruit trees in the gardens / small orchards
  const homes = buildings.filter((b) => b.kind === "house" || b.kind === "farm" || b.kind === "tavern" || b.kind === "mill");
  for (const b of homes) {
    const r = rng(strSeed(b.id + ":orchard"));
    const want = b.kind === "farm" ? 4 + Math.floor(r() * 3) : b.kind === "house" ? (r() < 0.75 ? 1 + Math.floor(r() * 2.4) : 0) : 1;
    const cand: [number, number, number][] = [];
    for (let y = b.y - 4; y < b.y + b.h + 4; y++) for (let x = b.x - 4; x < b.x + b.w + 4; x++) {
      if (!green(x, y) || occ[y * W + x] || roadNear(x, y)) continue;
      const dx = Math.max(b.x - x - 1, 0, x - (b.x + b.w)), dy = Math.max(b.y - y - 1, 0, y - (b.y + b.h));
      const d = Math.max(dx, dy);
      if (d < 1 || d > 3) continue;
      cand.push([x, y, d + r() * 1.5]);
    }
    cand.sort((a, c) => a[2] - c[2]);
    let n = 0;
    for (const [x, y] of cand) {
      if (n >= want) break;
      if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => blocked.has((y + dy!) * W + x + dx!))) continue; // a little space between trees
      occ[y * W + x] = 2; blocked.add(y * W + x);
      items.push({ k: "fruit", x: x + 0.5 + (r() - 0.5) * 0.3, y: y + 0.5 + (r() - 0.5) * 0.3, v: r() });
      n++;
    }
  }
  // ---- per-tile nature: willows + reeds at the water, forest undergrowth, edge bushes, boulders, wildflowers
  const dens = QF;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const t = ter(x, y);
    const r = rng(strSeed(`nat${x},${y}`));
    const o = occ[y * W + x];
    if (t === "water" || t === "road" || t === "plaza" || t === "field") continue;
    const shore = t !== "rock" && near(x, y, "water");
    if (shore && o !== 1) {
      // reeds / cattails along the bank (on the water side of the tile)
      const wdir = [[1, 0], [-1, 0], [0, 1], [0, -1]].find(([dx, dy]) => ter(x + dx!, y + dy!) === "water")!;
      const nr = dens ? 1 + Math.floor(r() * 3 * dens) : r() < 0.4 ? 1 : 0;
      for (let i = 0; i < nr; i++) {
        const along = r(), off = 0.72 + r() * 0.26;
        const px = x + 0.5 + wdir[0]! * (off - 0.5) + (wdir[0] ? 0 : along - 0.5), py = y + 0.5 + wdir[1]! * (off - 0.5) + (wdir[1] ? 0 : along - 0.5);
        items.push({ k: r() < 0.3 ? "cattail" : "reed", x: px, y: py, v: r() });
      }
      if (!o && (t === "grass" || t === "meadow" || t === "sand") && r() < WILLOW[landOfTile(map, y * W + x)] && !blocked.has((y - 1) * W + x) && !blocked.has(y * W + x - 1)) {
        items.push({ k: "willow", x: x + 0.5 + (r() - 0.5) * 0.3, y: y + 0.5 + (r() - 0.5) * 0.3, v: r() });
        occ[y * W + x] = 2; blocked.add(y * W + x);
      }
      continue;
    }
    if (!dens) continue;
    if (t === "forest") {
      const edge = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => [dx!, dy!, ter(x + dx!, y + dy!)] as const).find(([, , tt]) => tt === "grass" || tt === "meadow");
      if (edge && r() < 0.6) items.push({ k: "bush", x: x + 0.5 + edge[0] * (0.25 + r() * 0.2) + (edge[0] ? 0 : r() - 0.5) * 0.8, y: y + 0.5 + edge[1] * (0.25 + r() * 0.2) + (edge[1] ? 0 : r() - 0.5) * 0.8, v: r() });
      if (r() < 0.55 * dens) items.push({ k: "fern", x: x + 0.15 + r() * 0.7, y: y + 0.15 + r() * 0.7, v: r() });
      if (r() < 0.3 * dens) items.push({ k: "fern", x: x + 0.15 + r() * 0.7, y: y + 0.15 + r() * 0.7, v: r() });
      if (r() < 0.07 * dens) items.push({ k: "mushroom", x: x + 0.2 + r() * 0.6, y: y + 0.2 + r() * 0.6, v: r() });
      if (r() < 0.03 * dens) items.push({ k: "log", x: x + 0.5, y: y + 0.5, v: r() });
      if (r() < 0.03 * dens) items.push({ k: "boulder", x: x + 0.3 + r() * 0.4, y: y + 0.3 + r() * 0.4, v: r() });
    } else if (t === "rock") {
      if (r() < 0.1 * dens) items.push({ k: "boulder", x: x + 0.3 + r() * 0.4, y: y + 0.3 + r() * 0.4, v: r() });
      if (r() < 0.12 * dens) items.push({ k: "stone", x: x + r(), y: y + r(), v: r() });
    } else if ((t === "meadow" || t === "grass") && !o) {
      const nf = near(x, y, "forest");
      if (nf && r() < 0.3 * dens) items.push({ k: "bush", x: x + 0.2 + r() * 0.6, y: y + 0.2 + r() * 0.6, v: r() });
      if (t === "meadow" && r() < 0.14 * dens) items.push({ k: "flowers", x: x + r(), y: y + r(), v: r() });
      if (r() < 0.015 * dens) items.push({ k: "stone", x: x + r(), y: y + r(), v: r() });
    }
  }
  const res = { items, blocked };
  extrasCache.set(map, res);
  return res;
}

// ---------------------------------------------------------------- seasonal palettes (target colours; foliage gets a gain for the texture)
type Pal = Record<Season, number[]>;
const PAL: Record<string, Pal> = {
  oak:    { spring: [0x9cc862, 0x8fbf58, 0xa8cf6a], summer: [0x5f8f3a, 0x557f34, 0x6a9a42], autumn: [0xc47a2a, 0xa8642c, 0xb88a30, 0x8a8a34, 0xd09034], winter: [0x8a7a5a] },
  beech:  { spring: [0xb2d868, 0xa6d060], summer: [0x6a9a40, 0x5f8f3a], autumn: [0xc8642a, 0xd8822a, 0xb8502a, 0xe0a030], winter: [0x9a6a3a] },
  birch:  { spring: [0xc0e078, 0xb4d870], summer: [0x8ab050, 0x98bc58], autumn: [0xf0c840, 0xe8b830, 0xf4d860], winter: [0xc8a860] },
  willow: { spring: [0xc0d880, 0xb4d078], summer: [0x8aaa58, 0x7c9e50], autumn: [0xc8c060, 0xb8b050], winter: [0xa8a070] },
  fruit:  { spring: [0xffe6ee, 0xffc4d8, 0xfff2f4, 0xffb8d0], summer: [0x6a9a44, 0x5f9040], autumn: [0xb89038, 0xc07a34, 0x9a9a40], winter: [0x888060] },
  spruce: { spring: [0x6a9a5a, 0x62945a], summer: [0x5a8a50, 0x52824c], autumn: [0x58824c, 0x527a48], winter: [0x4a6e48] },
  pine:   { spring: [0x7aa05a, 0x749a56], summer: [0x678c50, 0x60864c], autumn: [0x64864a, 0x5e8048], winter: [0x587a4a] },
  bush:   { spring: [0xa8d070, 0x9cc866], summer: [0x6f9a48, 0x7aa450], autumn: [0xc77a35, 0xa8913f, 0xb05a30], winter: [0x8f8064] },
  fern:   { spring: [0x9cd070], summer: [0x6aa048, 0x78aa50], autumn: [0xb8883a, 0xa87a34], winter: [0x8a7a5a] },
};
const FOL_GAIN = 1.75;
const BLOOMS = [0xf5d04a, 0xffffff, 0xd8434f, 0xb88ae0, 0xf29ac0, 0x7aa2e8];
const FRUIT = [0xc8302a, 0xd84a2a, 0xe0c040, 0xa82838];

// ---------------------------------------------------------------- main
export function createProps(props: Prop[], ctx: ModelCtx, env?: NaturEnv): PropsModel {
  const root = new THREE.Group();
  root.name = "props";
  const cardsF = Math.max(QF, 0.0001);
  const hiOK = QF > 0; // niedrig: far geometry everywhere

  // ---- items: map props → species, plus extras from the map
  const items: NatItem[] = [];
  const W = env?.map.width ?? 0, Hh = env?.map.height ?? 0;
  const waterAt = (x: number, y: number) => !!env && x >= 0 && y >= 0 && x < W && y < Hh && env.map.terrain[y * W + x] === "water";
  const nearWater = (x: number, y: number) => { for (let yy = y - 1; yy <= y + 1; yy++) for (let xx = x - 1; xx <= x + 1; xx++) if (waterAt(xx, yy)) return true; return false; };
  for (const p of props) {
    const h = (strSeed(`${p.x.toFixed(2)},${p.y.toFixed(2)}`) % 1000) / 1000;
    let k: NatKind;
    if (p.kind === "tree_oak") k = env && nearWater(Math.floor(p.x), Math.floor(p.y)) && h < 0.6 ? "willow" : h < 0.5 ? "oak" : h < 0.8 ? "beech" : "birch";
    else if (p.kind === "tree_pine") k = h < 0.62 ? "spruce" : "pine";
    else k = p.kind as NatKind;
    items.push({ k, x: p.x, y: p.y, v: p.v, prop: p });
  }
  if (env) for (const it of natureExtras(env.map, env.buildings).items) items.push(it);

  // ---- materials
  const bark = ctx.tex("bark"), rock = ctx.tex("rock");
  const mats: THREE.Material[] = [];
  const mk = (o: THREE.MeshStandardMaterialParameters, so: ShaderOpts, key: string) => {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, ...o });
    natureShader(m, so, key);
    mats.push(m);
    return m;
  };
  const leafMat = (tex: string, so: ShaderOpts, key: string) => mk({ map: leafTex(tex), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.85, shadowSide: THREE.DoubleSide }, { ...so, volume: true, fill: leafFillTex(tex) }, key);
  const mBark = mk({ map: bark ?? null }, { base: 0.3, sway: 0.012, snow: 0.8 }, "bark");
  const mBirch = mk({ map: barkTex("bark_birch", bark) }, { base: 0.3, sway: 0.014, snow: 0.8 }, "birchbark");
  const mPineBark = mk({ map: barkTex("bark_pine", bark) }, { base: 0.3, sway: 0.01, snow: 0.7 }, "pinebark");
  const mBroad = leafMat("leaves_broad", { base: 0.45, sway: 0.03, flutter: 0.006, snow: 0 }, "broad");
  const mBirchL = leafMat("leaves_birch", { base: 0.5, sway: 0.04, flutter: 0.01, snow: 0 }, "birchl");
  const mWillow = leafMat("leaves_willow", { base: 0.4, sway: 0.05, flutter: 0.012, snow: 0 }, "willowl");
  const mNeedle = leafMat("leaves_needle", { base: 0.3, sway: 0.022, flutter: 0.003, snow: 0.9 }, "needle");
  const mBush = leafMat("leaves_broad", { base: 0.0, sway: 0.06, flutter: 0.01, snow: 0.6 }, "bushl");
  const mFern = leafMat("leaves_needle", { base: 0.0, sway: 0.1, flutter: 0.02, snow: 0 }, "fern");
  const mStone = mk({ map: rock ?? null }, { snow: 0.9 }, "stone");
  const mPlain = mk({}, { snow: 0.8 }, "plain");
  const mFruit = mk({ roughness: 0.6 }, { base: 0.4, sway: 0.03 }, "fruit");
  const mReed = mk({ side: THREE.DoubleSide }, { base: 0, sway: 0.16, flutter: 0.01 }, "reed");
  const mBloom = mk({ roughness: 0.7 }, { base: 0, sway: 0.12 }, "bloom");
  const mFLeaf = mk({}, { base: 0, sway: 0.12 }, "fleaf");
  const mWheat = mk({ roughness: 0.9 }, { base: 0, sway: 0.18 }, "wheat");

  // ---- part definitions per kind (+ variants)
  interface PartDef { id: string; hi: THREE.BufferGeometry; lo: THREE.BufferGeometry | null | undefined; mat: THREE.Material; shadow: boolean; role: "wood" | "crown" | "fruit" | "other" }
  const kinds = new Map<string, PartDef[]>(); // key "oak#0"
  const VAR: Record<string, number> = { oak: quality === "niedrig" ? 1 : 3, beech: quality === "niedrig" ? 1 : 2, birch: 2, willow: 2, fruit: 2, spruce: 2, pine: 2, bush: 2 };
  const treeParts = (key: string, tg: TreeGeo, wood: THREE.Material, leaves: THREE.Material) => {
    const parts: PartDef[] = [
      { id: key + ".wood", hi: tg.wood, lo: tg.woodLo, mat: wood, shadow: true, role: "wood" },
      { id: key + ".crown", hi: hiOK ? tg.crown : tg.crownLo, lo: tg.crownLo, mat: leaves, shadow: true, role: "crown" },
    ];
    if (tg.fruit) parts.push({ id: key + ".fruit", hi: tg.fruit, lo: null, mat: mFruit, shadow: false, role: "fruit" });
    kinds.set(key, parts);
  };
  const used = new Set(items.map((i) => i.k));
  for (const sp of ["oak", "beech", "birch", "willow", "fruit"] as const) {
    if (!used.has(sp)) continue;
    for (let v = 0; v < VAR[sp]!; v++) treeParts(`${sp}#${v}`, broadleaf(SPEC[sp], strSeed(sp) + v * 101, cardsF), sp === "birch" ? mBirch : mBark, sp === "birch" ? mBirchL : sp === "willow" ? mWillow : mBroad);
  }
  if (used.has("spruce")) for (let v = 0; v < VAR.spruce!; v++) treeParts(`spruce#${v}`, spruce(700 + v * 13, cardsF), mBark, mNeedle);
  if (used.has("pine")) for (let v = 0; v < VAR.pine!; v++) treeParts(`pine#${v}`, pine(900 + v * 17, cardsF), mPineBark, mNeedle);
  for (let v = 0; v < VAR.bush!; v++) { const b = bushGeo(300 + v * 7, hiOK ? cardsF : 0); kinds.set(`bush#${v}`, [{ id: `bush${v}`, hi: hiOK ? b.hi : b.lo, lo: b.lo, mat: mBush, shadow: QF >= 1, role: "crown" }]); }
  const sg = smallGeos(), cg = cropGeos();
  kinds.set("stone#0", [{ id: "stone", hi: sg.stone, lo: QF >= 1 ? undefined : null, mat: mStone, shadow: false, role: "other" }]);
  kinds.set("boulder#0", [{ id: "boulder", hi: sg.boulder, lo: undefined, mat: mStone, shadow: QF >= 1, role: "other" }]);
  kinds.set("stump#0", [{ id: "stump", hi: sg.stump, lo: QF >= 1 ? undefined : null, mat: mPlain, shadow: false, role: "other" }]);
  kinds.set("log#0", [{ id: "log", hi: sg.log, lo: null, mat: mPlain, shadow: QF >= 1, role: "other" }]);
  kinds.set("fern#0", [{ id: "fern", hi: sg.fern, lo: null, mat: mFern, shadow: false, role: "crown" }]);
  kinds.set("mushroom#0", [{ id: "mushroom", hi: sg.mushroom, lo: null, mat: mPlain, shadow: false, role: "other" }]);
  kinds.set("reed#0", [{ id: "reed", hi: sg.reed, lo: null, mat: mReed, shadow: false, role: "other" }]);
  kinds.set("cattail#0", [{ id: "cattail", hi: sg.cattail, lo: null, mat: mReed, shadow: false, role: "other" }]);
  kinds.set("flowers#0", [
    { id: "flowerLeaves", hi: cg.flowerLeaves, lo: null, mat: mFLeaf, shadow: false, role: "other" },
    { id: "flowerBlooms", hi: cg.flowerBlooms, lo: null, mat: mBloom, shadow: false, role: "other" },
  ]);
  kinds.set("wheat#0", [{ id: "wheat", hi: cg.wheat, lo: cg.wheatLo, mat: mWheat, shadow: false, role: "other" }]);

  const variantOf = (it: NatItem) => { const n = VAR[it.k] ?? 1; return `${it.k}#${Math.floor(it.v * 997) % n}`; };

  // ---- spatial chunks with near/far LOD
  const CH = 24;
  interface Chunk { cx: number; cz: number; far: boolean }
  const chunks = new Map<number, Chunk>();
  const byChunk = new Map<number, Map<string, NatItem[]>>();
  let maxX = 1, maxZ = 1;
  for (const it of items) {
    const k = Math.floor(it.y / CH) * 1000 + Math.floor(it.x / CH);
    let m = byChunk.get(k);
    if (!m) { m = new Map(); byChunk.set(k, m); chunks.set(k, { cx: (Math.floor(it.x / CH) + 0.5) * CH, cz: (Math.floor(it.y / CH) + 0.5) * CH, far: false }); }
    const vk = variantOf(it);
    let l = m.get(vk);
    if (!l) { l = []; m.set(vk, l); }
    l.push(it);
    maxX = Math.max(maxX, it.x); maxZ = Math.max(maxZ, it.y);
  }
  const big = maxX > 70 || maxZ > 52;
  interface Set_ { mesh: THREE.InstancedMesh; items: NatItem[]; part: PartDef; kind: NatKind; chunk: Chunk; lod: -1 | 0 | 1 }
  const sets: Set_[] = [];
  for (const [k, m] of byChunk) {
    const chunk = chunks.get(k)!;
    for (const [vk, list] of m) {
      const kind = vk.split("#")[0] as NatKind;
      for (const part of kinds.get(vk) ?? []) {
        const mkI = (geo: THREE.BufferGeometry, lod: -1 | 0 | 1, shadow: boolean) => {
          // far chunks: thin out small things (bushes, wheat) – fewer instances in the distance, more so below "hoch"
          const thin = lod === 1 && (kind === "bush" || kind === "boulder") ? list.filter((it) => it.v < (QF >= 1 ? 0.7 : 0.45)) : list;
          if (!thin.length) return;
          const mesh = new THREE.InstancedMesh(geo, part.mat, thin.length);
          mesh.castShadow = shadow; mesh.receiveShadow = true;
          // [Performance] near trees throw the shadow of their simple version, which is not drawn itself
          if (lod === 1) { let n = 0; mesh.onBeforeRender = () => { n = mesh.count; if (!chunk.far) mesh.count = 0; }; mesh.onAfterRender = () => { mesh.count = n; }; }
          mesh.name = `props-${part.id}`;
          root.add(mesh);
          sets.push({ mesh, items: thin, part, kind, chunk, lod });
        };
        if (!big || part.lo === undefined) mkI(part.hi, -1, part.shadow);
        else {
          mkI(part.hi, 0, part.shadow && !part.lo);
          if (part.lo) mkI(part.lo, 1, part.shadow && part.role === "crown");
        }
      }
    }
  }

  // ---- layout / colours / visibility
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), pv = new THREE.Vector3();
  const col = new THREE.Color(), haze = new THREE.Color(0.52, 0.58, 0.7);
  let season: Season = ctx.season;
  let known: ((x: number, y: number) => boolean) | null = null;
  // [Economy] field states from the server (economy.ts): height and colour of the crop per tile
  let fieldState: ((x: number, y: number) => string | undefined) | null = null;
  const FIELD_SY: Record<string, number> = { b: 0.14, p: 0, s: 0.16, g: 0.5, h: 0.85, r: 1.05, v: 0.45, f: 0.8, x: 0.16, w: 0.3 };
  const FIELD_COL: Record<string, number> = { b: 0x9a9468, p: 0x5a4028, s: 0x94c25e, g: 0x76a846, h: 0xa4bd52, r: 0xe8c662, v: 0x558d3c, f: 0x8c7448, x: 0xcdb67c, w: 0x8aaa5a };
  const fieldAt = (it: NatItem) => fieldState?.(Math.floor(it.x), Math.floor(it.y));
  const deciduous = (k: NatKind) => k === "oak" || k === "beech" || k === "birch" || k === "willow" || k === "fruit";
  const TREE_S: Partial<Record<NatKind, [number, number]>> = { oak: [0.85, 0.45], beech: [0.85, 0.4], birch: [0.8, 0.35], willow: [0.9, 0.35], fruit: [0.85, 0.3], spruce: [0.75, 0.55], pine: [0.85, 0.45] };
  /** autumn: a few trees already bare, winter: all broadleaf crowns gone */
  const crownHidden = (it: NatItem) => deciduous(it.k) && (season === "winter" || (season === "autumn" && it.v > 0.9));

  function layout() {
    for (const set of sets) {
      const { mesh, items: list, kind, part } = set;
      list.forEach((it, i) => {
        const rr = rng(Math.floor(it.v * 1e6) + 7);
        const y = ctx.heightAt(it.x, it.y);
        let sc = 0.8 + it.v * 0.45, sy = sc;
        e.set((rr() - 0.5) * 0.06, rr() * 6.28, (rr() - 0.5) * 0.06);
        const fc = kind === "wheat" ? fieldAt(it) : undefined; // [Economy]
        const ts = TREE_S[kind];
        if (ts) { sc = (ts[0] + it.v * ts[1]) * (0.12 + 0.88 * (it.prop?.g ?? 1)) /* [Forest] young trees */; sy = sc * (0.92 + rr() * 0.16); }
        if (kind === "wheat") {
          sc = 1; sy = fc && FIELD_SY[fc] !== undefined ? FIELD_SY[fc]! * (0.92 + it.v * 0.16) : season === "spring" ? 0.55 : season === "summer" ? 1.1 : season === "autumn" ? 0.28 : 0.15;
          e.set(0, it.v < 0.5 ? 0 : Math.PI, 0); // keep the crop rows aligned; half the tiles are flipped
        } else if (kind === "flowers") { sc = sy = 0.8 + it.v * 0.6; e.set(0, rr() * 6.28, 0); }
        else if (kind === "stone") { sc = 0.6 + it.v * 1.1; sy = sc * (0.7 + rr() * 0.6); e.set(0, rr() * 6.28, 0); }
        else if (kind === "boulder") { sc = 0.7 + it.v * 0.7; sy = sc * (0.8 + rr() * 0.4); e.set(0, rr() * 6.28, 0); }
        else if (kind === "bush") { sc = sy = 0.75 + it.v * 0.6; if (season === "winter") sy *= 0.85; e.set(0, rr() * 6.28, 0); }
        else if (kind === "fern") { sc = sy = 0.8 + it.v * 0.7; e.set(0, rr() * 6.28, 0); if (season === "winter") sc = sy = 0; }
        else if (kind === "reed" || kind === "cattail") { sc = 0.8 + it.v * 0.5; sy = sc * (season === "winter" ? 0.55 : season === "spring" ? 0.75 : 1); e.set(0, rr() * 6.28, 0); }
        else if (kind === "log") { sc = sy = 0.8 + it.v * 0.5; e.set(0, it.v * 31, 0); }
        else if (kind === "mushroom") { sc = sy = season === "autumn" || season === "summer" ? 0.9 + it.v * 0.6 : 0; e.set(0, rr() * 6.28, 0); }
        if (part.role === "crown" && crownHidden(it)) sc = sy = 0;
        if (part.role === "fruit" && !(season === "autumn" || (season === "summer" && it.v > 0.4))) sc = sy = 0;
        pv.set(it.x, y - 0.02, it.y);
        m4.compose(pv, q.setFromEuler(e), s.set(sc, sy, sc));
        mesh.setMatrixAt(i, m4);
      });
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
  }

  function colours() {
    for (const { mesh, items: list, kind, part } of sets) {
      list.forEach((it, i) => {
        const v = it.v;
        const pal = PAL[kind];
        if (part.role === "crown" && pal) {
          const arr = pal[season];
          col.setHex(arr[Math.floor(v * 97) % arr.length]!).multiplyScalar((0.9 + ((v * 13.7) % 1) * 0.2) * FOL_GAIN);
        } else if (part.role === "fruit") col.setHex(FRUIT[Math.floor(v * 31) % FRUIT.length]!);
        else if (part.role === "wood") col.setRGB(1, 1, 1).multiplyScalar(0.85 + v * 0.3);
        else switch (kind) {
          case "flowers": col.setHex(part.id === "flowerBlooms" ? BLOOMS[Math.floor(v * 61) % BLOOMS.length]! : season === "autumn" ? 0xb0a060 : 0xffffff); break;
          case "reed": case "cattail": col.setHex(season === "autumn" ? 0xd8c070 : season === "winter" ? 0xc8b890 : season === "spring" ? 0xc0f0a0 : 0xffffff); break;
          case "wheat": { const fc = fieldAt(it); col.setHex(fc && FIELD_COL[fc] !== undefined ? FIELD_COL[fc]! : season === "spring" ? 0x8fc25a : season === "summer" ? 0xf0cf6a : season === "autumn" ? 0xd8c28a : 0xc8c2b0); if (fc) col.multiplyScalar(0.92 + v * 0.16); break; } // [Economy]
          default: col.setRGB(1, 1, 1).multiplyScalar(0.88 + v * 0.24);
        }
        // [Land] unexplored land: dark, hazy silhouettes
        if (known && !known(Math.floor(it.x), Math.floor(it.y))) { const l = col.r * 0.3 + col.g * 0.59 + col.b * 0.11; col.setRGB(l * haze.r, l * haze.g, l * haze.b).multiplyScalar(0.5); }
        mesh.setColorAt(i, col);
      });
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }

  const seasonVisible = (set: Set_) => {
    const { kind, part } = set;
    if (part.role === "crown" && deciduous(kind)) return season !== "winter";
    if (part.role === "fruit") return season === "autumn" || season === "summer";
    if (kind === "fern") return season !== "winter";
    if (kind === "mushroom") return season === "summer" || season === "autumn";
    if (part.id === "flowerLeaves") return season !== "winter";
    if (part.id === "flowerBlooms") return season === "spring" || season === "summer";
    if (kind === "wheat") return fieldState ? true : season !== "winter"; // [Economy] states decide
    return true;
  };
  /** near: only there for its shadow */
  const proxy = (set: Set_) => set.lod === 1 && !set.chunk.far && set.part.shadow && shadows !== "off" && (shadows === "full" || set.part.role === "crown" && set.kind !== "bush");
  function visibility() {
    for (const set of sets) set.mesh.visible = seasonVisible(set) && (set.lod === -1 || (set.lod === 1) === set.chunk.far || proxy(set)); for (const set of sets) if (set.lod === 1) set.mesh.castShadow = proxy(set) || (set.part.shadow && set.part.role === "crown");
  }

  const applySeason = () => { snowU.value = season === "winter" ? 1 : 0; layout(); colours(); visibility(); };
  applySeason();

  const NEAR = quality === "hoch" ? 30 : quality === "mittel" ? 18 : 0;
  return {
    root,
    setSeason(sn: Season) {
      if (sn === season) return;
      season = sn;
      applySeason();
    },
    update(_dt: number, t: number) { wind.value = t; snowU.value = season === "winter" ? 1 : 0; },
    setKnown(fn: ((x: number, y: number) => boolean) | null) { known = fn; colours(); },
    setFields(fn: ((x: number, y: number) => string | undefined) | null) { fieldState = fn; layout(); colours(); visibility(); }, // [Economy]
    view(cam: THREE.Vector3) {
      if (!big) return;
      let changed = false;
      for (const c of chunks.values()) {
        // distance from the camera to the chunk's footprint (not its centre: chunks are large)
        const dx = Math.max(0, Math.abs(cam.x - c.cx) - CH / 2), dz = Math.max(0, Math.abs(cam.z - c.cz) - CH / 2);
        const d = Math.hypot(dx, dz, cam.y);
        const far = c.far ? d > NEAR - 2 : d > NEAR + 2; // hysteresis
        if (far !== c.far) { c.far = far; changed = true; }
      }
      if (changed) visibility();
    },
    dispose() {
      const geos = new Set<THREE.BufferGeometry>();
      for (const { mesh } of sets) { geos.add(mesh.geometry); mesh.dispose(); }
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
    },
  };
}
