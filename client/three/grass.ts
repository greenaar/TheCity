// [World] GPU grass: instanced tufts of blades in a grid that follows the camera (one draw call, no CPU work per
// frame besides a few uniforms). Each instance decides in the vertex shader whether it grows (terrain type,
// roads, plaza, buildings, river banks, slopes, unexplored land) and sways in the wind. Lit like the rest of the
// scene (Lambert + shadows + fog + cloud shadows). Density / radius by quality; hidden when zoomed out.
import * as THREE from "three";
import type { Building } from "../../shared/protocol.ts";
import { LAYER } from "./texlib.ts";
import { quality } from "./quality.ts";
import { GUST } from "./sky.ts"; // [Weather]

export interface GrassInputs {
  W: number; H: number; VW: number; VH: number; R: number;
  hv: Float32Array; lv: Float32Array;
  typeTex: THREE.Texture; roadTex: THREE.Texture; noise: THREE.Texture; knownTex: THREE.Texture;
}

export class Grass {
  readonly mesh = new THREE.Group(); private parts: THREE.Mesh[] = [];
  private uni = {
    uCenter: { value: new THREE.Vector2() },
    uCam: { value: new THREE.Vector3() },
    uTime: { value: 0 }, uGust: GUST, // [Weather]
    uFade: { value: 1 },
    uTint: { value: new THREE.Color(1, 1, 1) },
    uSnow: { value: 0 },
    uSpacing: { value: 0.15 },
    uRadius: { value: 12 },
  };
  private mat: THREE.Material; private heightTex: THREE.DataTexture;
  private maskTex: THREE.CanvasTexture;
  private maskCanvas: HTMLCanvasElement;
  private readonly spacing: number;
  private readonly n: number;
  static readonly MASK_PX = 8;

  constructor(inp: GrassInputs, buildings: Pick<Building, "x" | "y" | "w" | "h">[]) {
    const { W, H, VW, VH, hv, lv } = inp;
    this.spacing = quality === "hoch" ? 0.11 : 0.15;
    const radius = quality === "hoch" ? 15 : 11;
    this.n = Math.ceil((radius * 2) / this.spacing);
    this.uni.uSpacing.value = this.spacing;
    this.uni.uRadius.value = radius;

    // height + height above water per terrain vertex (half floats, linear filtering)
    const hd = new Uint16Array(VW * VH * 2);
    for (let k = 0; k < VW * VH; k++) { hd[k * 2] = THREE.DataUtils.toHalfFloat(hv[k]!); hd[k * 2 + 1] = THREE.DataUtils.toHalfFloat(hv[k]! - lv[k]!); }
    this.heightTex = new THREE.DataTexture(hd, VW, VH, THREE.RGFormat, THREE.HalfFloatType);
    this.heightTex.magFilter = this.heightTex.minFilter = THREE.LinearFilter;
    this.heightTex.needsUpdate = true;

    // no-grass mask: building footprints (+ margin), extra exclusions (pond …)
    const MP = Grass.MASK_PX;
    this.maskCanvas = document.createElement("canvas");
    this.maskCanvas.width = W * MP; this.maskCanvas.height = H * MP;
    const g = this.maskCanvas.getContext("2d")!;
    g.fillStyle = "#000"; g.fillRect(0, 0, W * MP, H * MP);
    g.fillStyle = "#fff";
    for (const b of buildings) g.fillRect((b.x - 0.15) * MP, (b.y - 0.15) * MP, (b.w + 0.3) * MP, (b.h + 0.3) * MP);
    this.maskTex = new THREE.CanvasTexture(this.maskCanvas);
    this.maskTex.magFilter = this.maskTex.minFilter = THREE.LinearFilter;
    this.maskTex.generateMipmaps = false;
    this.maskTex.flipY = false; // row 0 of the canvas is row 0 of the map, as in the other maps

    // one tuft: 5 tapered blades (1 triangle each) around the origin; attribute "bl" = (blade index, height 0..1)
    const BL = 5;
    const pos: number[] = [], bl: number[] = [], nrm: number[] = [];
    for (let i = 0; i < BL; i++) {
      const a = (i / BL) * Math.PI * 2 + i * 0.7;
      const r = 0.035 + (i % 2) * 0.03;
      const cx = Math.cos(a) * r, cz = Math.sin(a) * r;
      const w = 0.022 + (i % 3) * 0.006;
      const tx = Math.cos(a + 1.57) * w, tz = Math.sin(a + 1.57) * w;
      const lean = 0.25 + (i % 2) * 0.15;
      pos.push(cx - tx, 0, cz - tz, cx + tx, 0, cz + tz, cx + Math.cos(a) * lean * 0.3, 1, cz + Math.sin(a) * lean * 0.3);
      bl.push(i, 0, i, 0, i, 1);
      for (let k = 0; k < 3; k++) nrm.push(Math.cos(a) * 0.3, 1, Math.sin(a) * 0.3);
    }
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("normal", new THREE.Float32BufferAttribute(nrm, 3));
    geo.setAttribute("bl", new THREE.Float32BufferAttribute(bl, 2));
    const N = this.n;

    const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide });
    const u = this.uni;
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u, {
        uHeight: { value: this.heightTex }, uTypes: { value: inp.typeTex }, uRoad: { value: inp.roadTex }, uNoise: { value: inp.noise },
        uMask: { value: this.maskTex }, uKnown: { value: inp.knownTex },
        uMap: { value: new THREE.Vector2(W, H) }, uVGrid: { value: new THREE.Vector2(VW, VH) }, uR: { value: inp.R },
      });
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", `#include <common>
attribute vec2 cell; attribute vec2 bl;
uniform vec2 uCenter; uniform vec3 uCam; uniform float uTime, uGust, uFade, uSnow, uSpacing, uRadius, uR;
uniform vec3 uTint;
uniform sampler2D uHeight, uTypes, uRoad, uNoise, uMask, uKnown;
uniform vec2 uMap, uVGrid;
varying vec3 vGCol;
float gHash(vec2 p) { p = fract(p * vec2(443.897, 441.423)); p += dot(p, p.yx + 19.19); return fract((p.x + p.y) * p.x); }
float gType(vec2 wp) { return floor(texelFetch(uTypes, ivec2(clamp(floor(wp), vec2(0.0), uMap - 1.0)), 0).r * 255.0 + 0.5); }`)
        .replace("#include <beginnormal_vertex>", `#include <beginnormal_vertex>
vec2 gc = uCenter + cell * uSpacing;
float h1 = gHash(gc * 1.37), h2 = gHash(gc * 2.91 + 3.1), h3 = gHash(gc * 0.77 + 7.3);
vec2 gw = gc + (vec2(h1, h2) - 0.5) * uSpacing * 0.9;
// same organic jitter of tile borders as the terrain splat
vec4 gnz = texture2D(uNoise, gw * 0.09); vec4 gnz2 = texture2D(uNoise, gw * 0.31 + 0.5);
vec2 gjit = (vec2(gnz.r, gnz.b) - 0.5) * 1.1 + (gnz2.rg - 0.5) * 0.45;
float gt = gType(gw + gjit);
float dens = gt == ${LAYER.grass}.0 ? 1.0 : gt == ${LAYER.meadow}.0 ? 1.0 : gt == ${LAYER.forest_floor}.0 ? 0.45 : 0.0;
vec4 rm = texture2D(uRoad, gw / uMap);
float enz = (gnz2.b - 0.5) * 0.38 + (gnz.r - 0.5) * 0.22;
dens *= 1.0 - smoothstep(0.18, 0.4, rm.r + enz);
dens *= 1.0 - smoothstep(0.25, 0.45, rm.g + enz * 1.3);
dens *= 1.0 - smoothstep(0.12, 0.42, rm.a + enz * 0.5); // [Paths] trodden earth
dens *= 1.0 - smoothstep(0.2, 0.5, texture2D(uMask, gw / uMap).r);
vec2 hs = texture2D(uHeight, (gw * uR + 0.5) / uVGrid).rg;
dens *= smoothstep(0.12, 0.3, hs.y + (gnz.g - 0.5) * 0.1);               // not on the wet bank
float e = 1.0 / uR;
float hx = texture2D(uHeight, ((gw + vec2(e, 0.0)) * uR + 0.5) / uVGrid).r, hz = texture2D(uHeight, ((gw + vec2(0.0, e)) * uR + 0.5) / uVGrid).r;
float slope = length(vec2(hx - hs.x, hz - hs.x)) / e;
dens *= 1.0 - smoothstep(0.45, 0.75, slope);
dens *= smoothstep(0.3, 0.7, texture2D(uKnown, gw / uMap).r);
dens *= 1.0 - smoothstep(0.3, 0.8, uSnow);
// clumpy distribution: patches of taller grass, bare spots
float clump = texture2D(uNoise, gw * 0.21).r;
dens *= smoothstep(0.18, 0.5, clump + 0.12);
float dcam = length(gw - uCam.xz);
float fade = (1.0 - smoothstep(uRadius * 0.6, uRadius * 0.98, length(gw - uCenter))) * uFade;
float keep = step(h3, dens * fade * 0.75);
float gh = (0.05 + 0.06 * clump + 0.03 * h1) * keep * smoothstep(0.0, 0.35, dens * fade) * (gt == ${LAYER.forest_floor}.0 ? 0.7 : 1.0);
// colour: dark root → light tip, per-tuft hue variation, meadow a bit warmer
vec3 base = mix(vec3(0.13, 0.24, 0.05), vec3(0.2, 0.3, 0.07), h2);
vec3 tip = mix(vec3(0.36, 0.5, 0.13), vec3(0.5, 0.56, 0.18), h1 * (gt == ${LAYER.meadow}.0 ? 1.0 : 0.5));
vGCol = mix(base, tip, bl.y) * uTint * (0.85 + 0.3 * clump);
objectNormal = normalize(mix(vec3(0.0, 1.0, 0.0), objectNormal, 0.35));`)
        .replace("#include <begin_vertex>", `
float ang = h1 * 6.2831;
mat2 rr = mat2(cos(ang), sin(ang), -sin(ang), cos(ang));
vec3 transformed = vec3(0.0);
transformed.xz = rr * position.xz;
transformed.y = position.y * gh;
transformed.xz *= (0.55 + gh * 4.0) * step(0.001, gh);
// wind: gusts travelling across the field
float gust = sin(uTime * 1.3 + gw.x * 0.45 + gw.y * 0.3) * 0.5 + 0.5;
float sway = (sin(uTime * 2.4 + h1 * 6.0 + gw.x * 1.7) * 0.35 + gust * 0.65) * bl.y * bl.y;
float wave = smoothstep(0.45, 1.0, sin(uTime * 0.85 - gw.x * 0.24 - gw.y * 0.12 + sin(gw.y * 0.31 + gw.x * 0.09) * 0.9)); // long waves of light that run over the grass
vGCol *= 1.0 + wave * bl.y * 0.2; sway += wave * 0.5 * bl.y * bl.y;
transformed.xz += vec2(0.07, 0.035) * sway * (gh * 6.0) * (1.0 + uGust * 2.2);
transformed += vec3(gw.x, hs.x, gw.y);
`);
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vGCol;")
        .replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb *= vGCol;");
    };
    mat.customProgramCacheKey = () => "welt-grass";
    // [Performance] in PARTS × PARTS patches, so that the ones beside and behind the view are skipped; none in the corners outside the circle
    const PARTS = 6, step = Math.ceil(N / PARTS);
    for (let q = 0; q < N; q += step) for (let p = 0; p < N; p += step) {
      const cell: number[] = []; for (let j = q; j < Math.min(N, q + step); j++) for (let i = p; i < Math.min(N, p + step); i++) if (Math.hypot(i - N / 2, j - N / 2) * this.spacing < radius) cell.push(i - N / 2, j - N / 2); if (!cell.length) continue;
      const g = new THREE.InstancedBufferGeometry(); for (const k of ["position", "normal", "bl"]) g.setAttribute(k, geo.getAttribute(k)); g.setAttribute("cell", new THREE.InstancedBufferAttribute(new Float32Array(cell), 2)); g.instanceCount = cell.length / 2;
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3((p + step / 2 - N / 2) * this.spacing, 0, (q + step / 2 - N / 2) * this.spacing), step * this.spacing * 0.71 + 0.4); const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.name = "grass"; this.parts.push(m); this.mesh.add(m);
    }
    this.mesh.name = "grass"; this.mat = mat;
  }

  /** extra no-grass circle (pond, …) */
  exclude(x: number, z: number, r: number) {
    const g = this.maskCanvas.getContext("2d")!;
    const MP = Grass.MASK_PX;
    g.fillStyle = "#fff"; g.beginPath(); g.arc(x * MP, z * MP, r * MP, 0, Math.PI * 2); g.fill();
    this.maskTex.needsUpdate = true;
  }

  /** no grass in this rectangle (a flower bed), rotated by rot around the vertical axis */
  excludeRect(x: number, z: number, w: number, d: number, rot: number) {
    const g = this.maskCanvas.getContext("2d")!, MP = Grass.MASK_PX;
    g.save(); g.translate(x * MP, z * MP); g.rotate(-rot); g.fillStyle = "#fff"; g.fillRect(-w / 2 * MP, -d / 2 * MP, w * MP, d * MP); g.restore();
    this.maskTex.needsUpdate = true;
  }

  update(t: number, target: THREE.Vector3, cam: THREE.Camera, camDist: number, tint: THREE.Color, snow: number) {
    const u = this.uni;
    const fade = 1 - THREE.MathUtils.smoothstep(camDist, 20, 30);
    u.uFade.value = fade;
    this.mesh.visible = fade > 0.01;
    if (!this.mesh.visible) return;
    // centre slightly ahead of the target (the camera sees more ground above the focus point)
    const fx = target.x - cam.position.x, fz = target.z - cam.position.z;
    const l = Math.hypot(fx, fz) || 1;
    const ahead = u.uRadius.value * 0.25;
    const s = this.spacing;
    u.uCenter.value.set(Math.round((target.x + (fx / l) * ahead) / s) * s, Math.round((target.z + (fz / l) * ahead) / s) * s);
    this.mesh.position.set(u.uCenter.value.x, 0, u.uCenter.value.y); u.uCam.value.copy(cam.position);
    u.uTime.value = t;
    u.uTint.value.copy(tint);
    u.uSnow.value = snow;
  }

  dispose() {
    for (const m of this.parts) m.geometry.dispose(); this.mat.dispose();
    this.heightTex.dispose(); this.maskTex.dispose();
  }
}
