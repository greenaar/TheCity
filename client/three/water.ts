// [World] Animated water for rivers and lakes:
// flow-mapped ripples that follow the river downstream, depth colouring (clear shallows over the riverbed,
// deep teal in the middle), fake sky reflection with drifting clouds (no extra render pass), sun glints and
// sparkles, soft animated shoreline foam, cloud shadows, moonlight at night, ice in deep winter.
import * as THREE from "three";
import { R, type TerrainData } from "./terrain3d.ts";
import { groundNoise } from "./texlib.ts";
import { CLOUD } from "./sky.ts";
import { quality } from "./quality.ts";

export interface WaterUniforms {
  uTime: { value: number };
  uSunDir: { value: THREE.Vector3 };
  uSunCol: { value: THREE.Color };
  uSky: { value: THREE.Color };
  uZenith: { value: THREE.Color };
  uAmbient: { value: THREE.Color };
  uDeep: { value: THREE.Color };
  uShallow: { value: THREE.Color };
  uIce: { value: number };
  uNight: { value: number };
}

export function buildWater(t: TerrainData): { mesh: THREE.Mesh; uniforms: WaterUniforms; dispose(): void } {
  const { VW, VH, hv, lv, mv } = t;
  const vi = (i: number, j: number) => j * VW + i;
  // use vertices near water only
  const used = new Int32Array(VW * VH).fill(-1);
  const keepCell = (i: number, j: number) => {
    for (let dj = -1; dj <= 2; dj++) for (let di = -1; di <= 2; di++) {
      const ii = Math.max(0, Math.min(VW - 1, i + di)), jj = Math.max(0, Math.min(VH - 1, j + dj));
      if (mv[vi(ii, jj)]! > 0.02) return true;
    }
    return false;
  };
  // downstream direction from the water level gradient (smoothed), fallback: gentle drift
  const lvAt = (i: number, j: number) => lv[vi(Math.max(0, Math.min(VW - 1, i)), Math.max(0, Math.min(VH - 1, j)))]!;
  const flowAt = (i: number, j: number): [number, number] => {
    const S = 4;
    const gx = (lvAt(i + S, j) - lvAt(i - S, j)) / (2 * S / R);
    const gz = (lvAt(i, j + S) - lvAt(i, j - S)) / (2 * S / R);
    let fx = -gx, fz = -gz;
    const l = Math.hypot(fx, fz);
    if (l < 1e-4) return [0.15, 0.08];
    const sp = Math.min(1, 0.35 + l * 6);
    fx /= l; fz /= l;
    return [fx * sp, fz * sp];
  };
  const pos: number[] = [], depth: number[] = [], flow: number[] = [], idx: number[] = [];
  const vert = (i: number, j: number) => {
    const k = vi(i, j);
    if (used[k]! >= 0) return used[k]!;
    used[k] = pos.length / 3;
    const L = lv[k]!;
    pos.push(i / R, L, j / R);
    depth.push(L - hv[k]!);
    const f = flowAt(i, j);
    flow.push(f[0], f[1]);
    return used[k]!;
  };
  for (let j = 0; j < VH - 1; j++) for (let i = 0; i < VW - 1; i++) {
    if (!keepCell(i, j)) continue;
    // skip cells fully under high ground
    const k = vi(i, j);
    if (lv[k]! - hv[k]! < -0.6 && lv[k + 1]! - hv[k + 1]! < -0.6 && lv[k + VW]! - hv[k + VW]! < -0.6 && lv[k + VW + 1]! - hv[k + VW + 1]! < -0.6) continue;
    const a = vert(i, j), b = vert(i + 1, j), c = vert(i, j + 1), d = vert(i + 1, j + 1);
    idx.push(a, c, b, b, c, d);
  }
  // smooth the flow field a little (vertex neighbours via the index buffer)
  {
    const n = pos.length / 3;
    for (let pass = 0; pass < 3; pass++) {
      const acc = new Float32Array(n * 2), cnt = new Float32Array(n);
      for (let q = 0; q < idx.length; q += 3) for (let e = 0; e < 3; e++) {
        const a = idx[q + e]!, b = idx[q + (e + 1) % 3]!;
        acc[a * 2] += flow[b * 2]!; acc[a * 2 + 1] += flow[b * 2 + 1]!; cnt[a]++;
      }
      for (let v = 0; v < n; v++) if (cnt[v]) { flow[v * 2] = flow[v * 2]! * 0.4 + (acc[v * 2]! / cnt[v]!) * 0.6; flow[v * 2 + 1] = flow[v * 2 + 1]! * 0.4 + (acc[v * 2 + 1]! / cnt[v]!) * 0.6; }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("depth", new THREE.Float32BufferAttribute(depth, 1));
  g.setAttribute("flow", new THREE.Float32BufferAttribute(flow, 2));
  g.setIndex(idx);
  g.computeBoundingSphere();

  const noise = groundNoise();
  const uniforms: WaterUniforms = {
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(0.3, 0.8, 0.4).normalize() },
    uSunCol: { value: new THREE.Color(1, 0.95, 0.85) },
    uSky: { value: new THREE.Color(0.6, 0.75, 0.9) },
    uZenith: { value: new THREE.Color(0.4, 0.6, 0.9) },
    uAmbient: { value: new THREE.Color(0.6, 0.65, 0.7) },
    uDeep: { value: new THREE.Color(0x174a56) },
    uShallow: { value: new THREE.Color(0x4f8f84) },
    uIce: { value: 0 },
    uNight: { value: 0 },
  };
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    fog: true,
    defines: { HQ: quality === "niedrig" ? 0 : 1 },
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uNoise: { value: null }, uMapSize: { value: new THREE.Vector2(t.W, t.H) } }]),
    vertexShader: /* glsl */ `
      attribute float depth;
      attribute vec2 flow;
      varying float vDepth;
      varying vec2 vFlow;
      varying vec3 vWPos;
      #include <common>
      #include <fog_pars_vertex>
      void main() {
        vDepth = depth;
        vFlow = flow;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWPos = wp.xyz;
        vec4 mvPosition = viewMatrix * wp;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uSunCol;
      uniform vec3 uSky;
      uniform vec3 uZenith;
      uniform vec3 uAmbient;
      uniform vec3 uDeep;
      uniform vec3 uShallow;
      uniform float uIce;
      uniform float uNight;
      uniform vec4 weltCloud;
      uniform sampler2D uNoise;
      uniform sampler2D uKnown;
      uniform vec2 uMapSize;
      varying float vDepth;
      varying vec2 vFlow;
      varying vec3 vWPos;
      #include <common>
      #include <fog_pars_fragment>
      vec2 grad(vec2 p) {
        float e = 1.0 / 256.0;
        float c = texture2D(uNoise, p).r;
        return vec2(texture2D(uNoise, p + vec2(e, 0.0)).r - c, texture2D(uNoise, p + vec2(0.0, e)).r - c) / e;
      }
      // ripples advected along the flow (two phases blended to hide the reset)
      vec2 rippleGrad(vec2 p, vec2 fl) {
        float T = uTime * 0.09;
        float ph0 = fract(T), ph1 = fract(T + 0.5);
        float w = abs(ph0 - 0.5) * 2.0;
        vec2 off = fl * 1.6;
        vec2 g0 = grad(p * 0.16 - off * ph0) * 0.55 + grad(p * 0.41 - off * ph0 * 1.3 + 0.37) * 0.45;
        vec2 g1 = grad(p * 0.16 - off * ph1 + 0.5) * 0.55 + grad(p * 0.41 - off * ph1 * 1.3 + 0.81) * 0.45;
        return mix(g0, g1, w);
      }
      float weltHashW(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float weltVNW(vec2 p) {
        vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(weltHashW(i), weltHashW(i + vec2(1.0, 0.0)), f.x), mix(weltHashW(i + vec2(0.0, 1.0)), weltHashW(i + vec2(1.0, 1.0)), f.x), f.y);
      }
      float cloudAt(vec2 xz) {
        vec2 p = xz * 0.045 + weltCloud.xy;
        float n = weltVNW(p) * 0.6 + weltVNW(p * 2.3 + 7.1) * 0.3 + weltVNW(p * 5.1 + 3.7) * 0.1;
        return smoothstep(1.0 - weltCloud.z, 1.0 - weltCloud.z + 0.22, n);
      }
      void main() {
        vec2 p = vWPos.xz;
        float d = clamp(vDepth, 0.0, 2.0);
        float spd = length(vFlow);
        vec2 g = rippleGrad(p, vFlow) * (0.7 + spd * 0.5);
        // calm, glassy shallows near the banks
        float rough = mix(0.35, 1.0, smoothstep(0.02, 0.3, d));
        vec3 n = normalize(vec3(-g.x * 0.05 * rough, 1.0, -g.y * 0.05 * rough));
        vec3 v = normalize(cameraPosition - vWPos);
        float ndv = max(dot(n, v), 0.0);
        float fres = 0.02 + 0.98 * pow(1.0 - ndv, 5.0);
        fres = clamp(0.22 + fres * 0.9, 0.0, 1.0);

        // body colour: depth absorption
        float deep = smoothstep(0.03, 0.55, d);
        vec3 body = mix(uShallow, uDeep, deep) * (uAmbient * 0.62 + uSunCol * 0.22);
        // fake sky reflection: gradient + drifting clouds seen in the reflected ray
        vec3 rd = reflect(-v, n);
        float up = clamp(rd.y, 0.0, 1.0);
        vec3 skyR = mix(uSky, uZenith, smoothstep(0.05, 0.6, up)) * 0.85;
        #if HQ == 1
          vec2 cp = vWPos.xz + rd.xz / max(rd.y, 0.15) * 6.0;
          float cr = cloudAt(cp * 0.6) * (1.0 - uNight * 0.7);
          skyR = mix(skyR, mix(uSky, vec3(1.0), 0.3) * (uAmbient * 0.75 + uSunCol * 0.3), cr * 0.3);
        #endif
        vec3 col = mix(body, skyR, fres * (0.85 - uNight * 0.3));

        // cloud shadow on the water: darker, less reflective
        float cs = 1.0 - cloudAt(vWPos.xz) * weltCloud.w;

        // sun (or moon) glint + sparkles at the sun angle
        vec3 h = normalize(uSunDir + v);
        float nh = max(dot(n, h), 0.0);
        float spec = pow(nh, 700.0) * 0.55 + pow(nh, 90.0) * 0.06;
        #if HQ == 1
          vec2 sq = p * 9.0 + vFlow * uTime * 0.8;
          float sp = texture2D(uNoise, sq * 0.11).g * texture2D(uNoise, sq * 0.07 + uTime * 0.03).r;
          spec += smoothstep(0.5, 0.56, sp) * pow(nh, 40.0) * 1.4 * (1.0 - uNight);
        #endif
        col += uSunCol * spec * cs * step(0.0, uSunDir.y);
        col *= mix(1.0, cs, 0.6);

        // shoreline foam: soft animated bands along the bank
        float fn = texture2D(uNoise, p * 0.7 - vFlow * uTime * 0.05).g;
        float fn2 = texture2D(uNoise, p * 0.23 + vec2(uTime * 0.01, 0.0)).r;
        float band = 0.5 + 0.5 * sin(d * 60.0 - uTime * 1.3 + fn2 * 6.0);
        float edge = 1.0 - smoothstep(0.0, 0.07 + fn * 0.06, d);
        float foam = edge * smoothstep(0.3, 0.65, fn * 0.7 + band * 0.45);
        // a bit of white water where the flow is fast
        foam = max(foam, smoothstep(0.75, 0.9, fn) * smoothstep(0.1, 0.4, d) * 0.12 * spd);
        col = mix(col, vec3(0.93, 0.96, 0.96) * (uAmbient + uSunCol * 0.35), foam * 0.6);

        // ice in deep winter
        float iceM = uIce * smoothstep(0.3, 0.7, fn2 + 0.25);
        vec3 ice = vec3(0.8, 0.87, 0.92) * (uAmbient + uSunCol * 0.45) + uSunCol * pow(nh, 60.0) * 0.3;
        ice *= 0.92 + 0.08 * texture2D(uNoise, p * 0.5).g;
        col = mix(col, ice, iceM);

        // [Land] unexplored water lies in the haze
        float kn = texture2D(uKnown, p / uMapSize).r;
        col = mix(col, vec3(dot(col, vec3(0.3, 0.59, 0.11))) * vec3(0.52, 0.58, 0.7), (1.0 - smoothstep(0.15, 0.85, kn)) * 0.8);
        float alpha = smoothstep(-0.01, 0.05, d) * (0.5 + 0.42 * smoothstep(0.04, 0.6, d) + fres * 0.25);
        alpha = max(alpha, foam * 0.8 * smoothstep(-0.01, 0.03, d));
        alpha = max(alpha, uIce * 0.92 * smoothstep(-0.01, 0.06, d));
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.97));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  const MU = mat.uniforms as Record<string, { value: unknown }>; MU.uNoise!.value = noise; // shared by every map, so not cloned by merge()
  MU.uTime = uniforms.uTime;
  MU.uKnown = { value: t.knownTex }; // [Land] (shared texture, not cloned)
  MU.weltCloud = { value: CLOUD };
  for (const k of ["uSunDir", "uSunCol", "uSky", "uZenith", "uAmbient", "uDeep", "uShallow", "uIce", "uNight"] as const) MU[k] = uniforms[k];
  const mesh = new THREE.Mesh(g, mat);
  mesh.renderOrder = 2;
  mesh.name = "water";
  return { mesh, uniforms, dispose() { g.dispose(); mat.dispose(); } };
}
