// Sky, sun/moon lighting, fog, background gradient with stars, drifting cloud shadows, season grading,
// rain and snow. Everything is driven by the village clock (WorldTime) — sun arc, golden hour, blue hour,
// moonlit nights. [World] quality-scaled shadow map, shadow frustum fitted to the view.
import * as THREE from "three";
import type { Season } from "../../shared/protocol.ts";
import { quality, shadows } from "./quality.ts";
import { CALM, type Weather } from "../wetter.ts"; // [Weather]
/** [Weather] 0..1 strong wind: trees, bushes and grass bend with it */
export const GUST = { value: 0 };

export interface LightState {
  sunDir: THREE.Vector3;      // towards the sun (or moon at night)
  sunColor: THREE.Color;      // direct light colour × intensity folded in
  sky: THREE.Color;           // horizon colour (fog, water reflection)
  zenith: THREE.Color;
  ambient: THREE.Color;       // approx ambient for unlit shaders (water)
  night: number;              // 0 day … 1 deep night
  dayness: number;            // 0..1 sun elevation factor
  golden: number;             // 0..1 golden hour (low warm sun)
  clouds: number;             // 0..1 cloud cover (cloud shadows, water reflection)
  snowing: number;            // 0..1 snowfall
  raining: number;            // 0..1 rainfall
}

// ------------------------------------------------------------------ global cloud shadows
// Every lit built-in material (standard/physical/lambert/phong/toon) gets the same uniform object by reference
// (plain {x,y,z,w} objects are not cloned by UniformsUtils), so one update moves the shadows everywhere.
/** x,y = drift offset, z = coverage 0..1, w = strength 0..1 */
export const CLOUD = { x: 0, y: 0, z: 0.45, w: 0.0 };
{
  const glsl = /* glsl */ `
uniform vec4 weltCloud;
float weltHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float weltVN(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(weltHash(i), weltHash(i + vec2(1.0, 0.0)), f.x), mix(weltHash(i + vec2(0.0, 1.0)), weltHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float weltCloudShadow(vec3 viewPos) {
  if (weltCloud.w <= 0.0) return 1.0;
  vec3 wp = transpose(mat3(viewMatrix)) * (viewPos - viewMatrix[3].xyz);
  vec2 p = wp.xz * 0.045 + weltCloud.xy;
  float n = weltVN(p) * 0.6 + weltVN(p * 2.3 + 7.1) * 0.3 + weltVN(p * 5.1 + 3.7) * 0.1;
  float c = smoothstep(1.0 - weltCloud.z, 1.0 - weltCloud.z + 0.22, n);
  return 1.0 - c * weltCloud.w;
}
`;
  const SC = THREE.ShaderChunk as unknown as Record<string, string>;
  if (!SC.lights_pars_begin!.includes("weltCloud")) {
    SC.lights_pars_begin = SC.lights_pars_begin + glsl;
    SC.lights_fragment_begin = SC.lights_fragment_begin!.replace(
      "getDirectionalLightInfo( directionalLight, directLight );",
      "getDirectionalLightInfo( directionalLight, directLight );\n\t\tif ( UNROLLED_LOOP_INDEX == 0 ) directLight.color *= weltCloudShadow( geometryPosition );",
    );
    for (const k of ["standard", "physical", "lambert", "phong", "toon"]) {
      const sh = (THREE.ShaderLib as unknown as Record<string, { uniforms: Record<string, unknown> }>)[k];
      if (sh) sh.uniforms.weltCloud = { value: CLOUD };
    }
  }
}

const C = (h: number) => new THREE.Color(h);
// keyframes by sun elevation (sin of angle): [elev, zenith, horizon, sunColor, sunIntensity, hemiSky, hemiGround, hemiIntensity]
type Key = [number, THREE.Color, THREE.Color, THREE.Color, number, THREE.Color, THREE.Color, number];
const KEYS: Key[] = [
  [-0.5, C(0x0e1838), C(0x243460), C(0x9cb4ec), 0.75, C(0x4a609c), C(0x222838), 1.05],   // deep night (moonlight)
  [-0.14, C(0x1a2a5c), C(0x3e4c86), C(0xa4b8ec), 0.6, C(0x5a6ca8), C(0x2a2c3c), 1.05],   // late dusk
  [-0.05, C(0x2e4482), C(0x9a88b0), C(0xb4b4e0), 0.45, C(0x7a80b8), C(0x3c3640), 1.0],   // blue hour
  [0.0, C(0x4a64a0), C(0xf0a07a), C(0xff9a58), 1.2, C(0x9c94b8), C(0x5a4632), 1.0],      // sunset glow
  [0.1, C(0x6a92cc), C(0xf6c08a), C(0xffb06a), 2.5, C(0xc4c0d4), C(0x8a6e4c), 1.32],     // golden hour
  [0.3, C(0x76abe6), C(0xd4e4ee), C(0xfff0d6), 2.35, C(0xbcd4f0), C(0x84785c), 1.3],     // morning
  [1.0, C(0x68a2e2), C(0xd6e8f4), C(0xfff7ec), 2.5, C(0xc6def4), C(0x8a7e64), 1.35],     // noon
];

const MOON = new THREE.Vector3(-0.35, 0.8, 0.45).normalize();
const GREY = new THREE.Color(0x7a8290), GREY2 = new THREE.Color(0x5a6270);

const DAY: Record<Season, { len: number; maxElev: number }> = {
  spring: { len: 13.5, maxElev: 0.78 },
  summer: { len: 16, maxElev: 0.92 },
  autumn: { len: 11.5, maxElev: 0.66 },
  winter: { len: 9, maxElev: 0.48 },
};

export const SEASON_TINT: Record<Season, THREE.Color> = {
  spring: new THREE.Color(0.98, 1.07, 0.9),
  summer: new THREE.Color(1.03, 1.01, 0.84),
  autumn: new THREE.Color(1.22, 0.92, 0.6),
  winter: new THREE.Color(0.86, 0.9, 0.92),
};

/** shadowed ground radius around the focus, in camera distances */
const SHADOW_REACH = shadows === "limited" ? 0.9 : quality === "hoch" ? 2.4 : quality === "mittel" ? 1.25 : 0.9;
const hash1 = (n: number) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

export class Sky {
  readonly sun = new THREE.DirectionalLight(0xffffff, 3);
  readonly hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 0.7);
  readonly fog = new THREE.Fog(0xcfe0ee, 30, 120);
  readonly state: LightState = {
    sunDir: new THREE.Vector3(0, 1, 0), sunColor: new THREE.Color(), sky: new THREE.Color(), zenith: new THREE.Color(),
    ambient: new THREE.Color(), night: 0, dayness: 1, golden: 0, clouds: 0.4, snowing: 0, raining: 0,
  };
  /** [Sky] what is happening up there today (server/himmel.ts) */ omen?: "eclipse" | "comet" | "stars";
  readonly bgTex: THREE.CanvasTexture;
  private bg = document.createElement("canvas");
  private stars: [number, number, number][] = [];
  private lastBgKey = "";
  private storm = 0;
  private snowA = 0; private drift = 0; private lastSec = 0;
  private _c1 = new THREE.Color(); private _c2 = new THREE.Color();
  private _v1 = new THREE.Vector3();
  private _v2 = new THREE.Vector3();
  private _v3 = new THREE.Vector3();
  private _v4 = new THREE.Vector3();
  private _pts: THREE.Vector3[] = Array.from({ length: 10 }, () => new THREE.Vector3());
  private mapSize: number;
  private rain?: THREE.LineSegments; private hail?: THREE.Points; private leaves?: THREE.Points;
  private grainUni = { hail: { uTime: { value: 0 }, uCenter: { value: new THREE.Vector3() }, uAlpha: { value: 0 } }, leaves: { uTime: { value: 0 }, uCenter: { value: new THREE.Vector3() }, uAlpha: { value: 0 } } };
  private w: Weather = { ...CALM };
  private rainUni = { uTime: { value: 0 }, uCenter: { value: new THREE.Vector3() }, uAlpha: { value: 0 }, uWind: GUST };
  private snow?: THREE.Points;
  private snowUni = { uTime: { value: 0 }, uCenter: { value: new THREE.Vector3() }, uAlpha: { value: 0 }, uSize: { value: 1 }, uWind: GUST };

  constructor(private scene: THREE.Scene, private mapW: number, private mapH: number) {
    const s = this.sun;
    s.castShadow = shadows !== "off";
    this.mapSize = (quality === "hoch" ? 4096 : quality === "mittel" ? 2048 : 1024) / (shadows === "limited" && quality !== "niedrig" ? 2 : 1);
    s.shadow.mapSize.set(this.mapSize, this.mapSize);
    const r = Math.hypot(mapW, mapH) / 2 + 4;
    const cam = s.shadow.camera;
    cam.left = -r; cam.right = r; cam.top = r; cam.bottom = -r; cam.near = 1; cam.far = 160;
    s.shadow.bias = -0.0004;
    s.shadow.normalBias = 0.03;
    s.shadow.radius = quality === "niedrig" ? 1.5 : quality === "mittel" ? 2.5 : 3;
    s.shadow.blurSamples = quality === "hoch" ? 12 : 8;
    s.target.position.set(mapW / 2, 0, mapH / 2);
    scene.add(s, s.target, this.hemi);
    scene.fog = this.fog;

    this.bg.width = 256; this.bg.height = 256;
    for (let i = 0; i < 220; i++) this.stars.push([Math.random(), Math.random(), Math.random()]);
    this.bgTex = new THREE.CanvasTexture(this.bg);
    this.bgTex.colorSpace = THREE.SRGBColorSpace;
    scene.background = this.bgTex;
  }

  // [Weather] made when it is needed for the first time: whoever has the weather switched off pays nothing for it
  private makeRain(): THREE.LineSegments {
    // rain: slanted streaks around the view centre, animated in the vertex shader
    const N = quality === "niedrig" ? 1200 : 2600;
    const pos = new Float32Array(N * 2 * 3);
    const seed = new Float32Array(N * 2);
    for (let i = 0; i < N; i++) {
      const x = (Math.random() - 0.5) * 50, z = (Math.random() - 0.5) * 50, y = Math.random();
      pos.set([x, y, z, x, y, z], i * 6);
      seed[i * 2] = 0; seed[i * 2 + 1] = 1;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("tip", new THREE.BufferAttribute(seed, 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: this.rainUni,
      vertexShader: `attribute float tip; uniform float uTime; uniform vec3 uCenter; uniform float uWind; varying float vA;
        void main(){ vec3 p = position; float h = fract(p.y - uTime * 0.9) * 14.0; vec3 w = vec3(p.x + uCenter.x + h*(0.12 + uWind*0.55), uCenter.y + h - tip*0.45*(1.0 - uWind*0.35), p.z + uCenter.z + h*0.05);
        vA = 1.0 - tip*0.6; gl_Position = projectionMatrix * viewMatrix * vec4(w,1.0);} `,
      fragmentShader: `uniform float uAlpha; varying float vA; void main(){ gl_FragColor = vec4(0.75,0.8,0.9, uAlpha*vA*0.45); }`,
    });
    this.rain = new THREE.LineSegments(g, m);
    this.rain.frustumCulled = false;
    this.scene.add(this.rain);
    return this.rain;
  }
  private makeSnow(): THREE.Points {
    // snow: soft round flakes drifting down and sideways
    const SN = quality === "niedrig" ? 1500 : quality === "mittel" ? 3000 : 5000;
    const sp = new Float32Array(SN * 3);
    for (let i = 0; i < SN; i++) sp.set([(Math.random() - 0.5) * 56, Math.random(), (Math.random() - 0.5) * 56], i * 3);
    const sg = new THREE.BufferGeometry();
    sg.setAttribute("position", new THREE.BufferAttribute(sp, 3));
    sg.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    const smat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: this.snowUni,
      vertexShader: `uniform float uTime; uniform vec3 uCenter; uniform float uSize; uniform float uWind; varying float vA;
        void main(){ vec3 p = position; float ph = fract(p.x * 7.13 + p.z * 3.7);
          float h = fract(p.y - uTime * (0.035 + ph * 0.02)) * 16.0;
          vec3 w = vec3(p.x + uCenter.x + sin(uTime * 0.7 + ph * 6.28 + h) * 0.35 + h * (0.15 + uWind * 1.1), uCenter.y + h, p.z + uCenter.z + cos(uTime * 0.5 + ph * 9.0) * 0.3);
          vec4 mv = viewMatrix * vec4(w, 1.0);
          vA = smoothstep(0.0, 1.5, h) * smoothstep(16.0, 12.0, h);
          gl_PointSize = uSize * (0.6 + ph * 0.8) * 90.0 / -mv.z;
          gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform float uAlpha; varying float vA; void main(){ vec2 q = gl_PointCoord - 0.5; float d = dot(q, q);
          if (d > 0.25) discard; gl_FragColor = vec4(0.97, 0.98, 1.0, uAlpha * vA * smoothstep(0.25, 0.05, d) * 0.9); }`,
    });
    this.snow = new THREE.Points(sg, smat);
    this.snow.frustumCulled = false;
    this.scene.add(this.snow);
    return this.snow;
  }
  /** hail: white grains that fall fast and jump once; leaves: brown specks that a gale carries along just above the roofs */
  private makeGrains(kind: "hail" | "leaves"): THREE.Points {
    const N = Math.round((kind === "hail" ? 3600 : 260) * (quality === "niedrig" ? 0.5 : 1)), pos = new Float32Array(N * 3), g = new THREE.BufferGeometry();
    for (let i = 0; i < N; i++) pos.set([(Math.random() - 0.5) * 40, Math.random(), (Math.random() - 0.5) * 40], i * 3);
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    const fall = `float c = fract(p.y - uTime * 1.35); float h = c * 12.0; if (c < 0.12) h = 0.35 * sin(c / 0.12 * 3.14159); vec3 w = vec3(p.x + uCenter.x + h * 0.2, uCenter.y + 2.0 + h, p.z + uCenter.z); float s = 0.075;`;
    const fly = `float ph = fract(p.x * 3.7 + p.z * 1.9); vec3 w = vec3(mod(p.x + uTime * (5.0 + ph * 4.0), 40.0) - 20.0 + uCenter.x, uCenter.y + 2.2 + p.y * 2.6 + sin(uTime * 3.0 + ph * 40.0) * 0.35, p.z + uCenter.z + sin(uTime * 1.3 + ph * 20.0) * 0.8); float s = 0.06 + 0.04 * abs(sin(uTime * 9.0 + ph * 30.0));`;
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: this.grainUni[kind],
      vertexShader: `uniform float uTime; uniform vec3 uCenter; varying float vK; void main(){ vec3 p = position; vK = fract(p.x * 5.1); ${kind === "hail" ? fall : fly} vec4 mv = viewMatrix * vec4(w, 1.0); gl_PointSize = clamp(s * 900.0 / -mv.z, 1.5, 12.0); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform float uAlpha; varying float vK; void main(){ vec2 q = gl_PointCoord - 0.5; if (dot(q, q) > 0.25) discard; gl_FragColor = vec4(${kind === "hail" ? "vec3(0.95, 0.97, 1.0)" : "mix(vec3(0.45, 0.28, 0.1), vec3(0.62, 0.5, 0.16), vK)"}, uAlpha); }` });
    const o = this[kind] = new THREE.Points(g, m); o.frustumCulled = false; o.name = kind; this.scene.add(o); return o;
  }

  dispose() {
    this.scene.remove(this.sun, this.sun.target, this.hemi); GUST.value = 0;
    this.sun.shadow.map?.dispose();
    for (const o of [this.rain, this.snow, this.hail, this.leaves]) if (o) { this.scene.remove(o); o.geometry.dispose(); (o.material as THREE.Material).dispose(); }
    this.bgTex.dispose();
  }

  /** minute 0..1439 (fractional ok), season, storm 0..1, camera target + distance for fog/rain; camera for the shadow fit. */
  update(minute: number, season: Season, storm: number, target: THREE.Vector3, camDist: number, timeSec: number, cam?: THREE.PerspectiveCamera, day = 1, weather: Readonly<Weather> = CALM) {
    const st = this.state;
    const d = DAY[season];
    const sunrise = 12.6 - d.len / 2;
    const hour = minute / 60;
    const s = (hour - sunrise) / d.len;            // 0..1 while the sun is up
    // elevation: smooth arc, continues below horizon at night
    const elev = Math.sin(s * Math.PI) * d.maxElev;
    const elevN = s < 0 || s > 1 ? -Math.min(0.5, Math.min(Math.abs(s), Math.abs(s - 1)) * 3) : elev;
    const az = Math.max(-0.15, Math.min(1.15, s)) * Math.PI;
    st.dayness = Math.max(0, Math.min(1, elevN / 0.3));
    st.golden = Math.max(0, 1 - Math.abs(elevN - 0.07) / 0.14) * (elevN > -0.03 ? 1 : 0);

    // interpolate keyframes
    let k = 0;
    while (k < KEYS.length - 2 && elevN > KEYS[k + 1]![0]) k++;
    const a = KEYS[k]!, b = KEYS[k + 1]!;
    const t = Math.max(0, Math.min(1, (elevN - a[0]) / (b[0] - a[0])));
    st.zenith.copy(a[1]).lerp(b[1], t);
    st.sky.copy(a[2]).lerp(b[2], t);
    const sunCol = this._c1.copy(a[3]).lerp(b[3], t);
    let sunI = a[4] + (b[4] - a[4]) * t;
    this.hemi.color.copy(a[5]).lerp(b[5], t);
    this.hemi.groundColor.copy(a[6]).lerp(b[6], t);
    let hemiI = a[7] + (b[7] - a[7]) * t;
    st.night = 1 - Math.max(0, Math.min(1, (elevN + 0.1) / 0.2));

    // light direction: sun by day, moon (high, from the south-west) at night.
    // stylised: keep the light high enough that the village never drowns in grazing shadows,
    // but low enough at golden hour for long, warm shadows
    const sunDir = this._v1.set(Math.cos(az) * 0.9, Math.max(0.3, elevN * 1.1), Math.sin(az) * 0.75 + 0.4).normalize();
    const dirMix = Math.max(0, Math.min(1, (elevN + 0.03) / 0.12));
    st.sunDir.copy(MOON).lerp(sunDir, dirMix).normalize();

    // weather: a storm darkens and cools everything; what falls from the sky only when the player wants to see it (client/wetter.ts)
    const w = this.w, ease = 1 - Math.exp(-Math.max(0.004, Math.min(0.5, timeSec - this.lastSec)) * 1.2); /* the same pace on slow and fast screens */ for (const k of ["rain", "snow", "hail", "wind"] as const) w[k] += (weather[k] - w[k]) * ease; GUST.value = w.wind;
    this.storm += (Math.max(storm, weather.rain * 0.6, weather.hail * 0.7) - this.storm) * ease;
    const sd = this.storm;
    this.snowA = w.snow;
    const overcast = Math.max(sd, this.snowA * 0.6);
    sunI *= 1 - sd * 0.75 - this.snowA * 0.3;
    hemiI *= 1 - sd * 0.25;
    st.sky.lerp(GREY, overcast * 0.7);
    st.zenith.lerp(GREY2, overcast * 0.7);
    sunCol.lerp(GREY, overcast * 0.5);

    // [Sky] an eclipse of the sun, from a quarter to twelve until half past one
    const ecl = this.omen === "eclipse" ? Math.max(0, Math.min(1, (minute - 700) / 22, (818 - minute) / 22)) : 0; if (ecl > 0) { sunI *= 1 - ecl * 0.9; hemiI *= 1 - ecl * 0.55; st.sky.lerp(this._c2.setHex(0x3a3550), ecl * 0.85); st.zenith.lerp(this._c2.setHex(0x14162c), ecl * 0.9); sunCol.lerp(this._c2.setHex(0x9a8fc0), ecl * 0.7); this.hemi.color.lerp(this._c2.setHex(0x5a5a8a), ecl * 0.8); st.night = Math.max(st.night, ecl * 0.75); }
    this.sun.color.copy(sunCol);
    this.sun.intensity = sunI;
    this.hemi.intensity = hemiI;

    // drifting cloud shadows (daylight only, more when overcast)
    const cover = 0.36 + 0.12 * Math.sin(timeSec * 0.013 + day * 1.7) + overcast * 0.4;
    st.clouds = Math.min(1, cover);
    CLOUD.x = (this.drift += Math.max(0, Math.min(0.2, timeSec - this.lastSec)) * (0.006 + w.wind * 0.05)) + day * 3.1; this.lastSec = timeSec; CLOUD.y = timeSec * 0.0035 + day * 1.3;
    CLOUD.z = Math.min(0.95, cover);
    CLOUD.w = (0.34 + overcast * 0.2) * st.dayness * (1 - sd * 0.6);

    this.fitShadow(target, camDist, cam);
    st.sunColor.copy(sunCol).multiplyScalar(sunI / 3);
    st.ambient.copy(this.hemi.color).multiplyScalar(hemiI * 0.9).lerp(st.sunColor, 0.25);

    // fog: atmospheric perspective relative to zoom (bluish by day, warm haze at golden hour, deep blue at night)
    this.fog.color.copy(st.sky).lerp(st.zenith, 0.3 + st.night * 0.3);
    this.fog.near = camDist * (1.15 - st.golden * 0.15);
    this.fog.far = camDist * (3.8 - sd * 1.3 - this.snowA * 0.8);

    // rain / snow
    const rainA = w.rain;
    st.raining = rainA;
    st.snowing = this.snowA;
    const seen = (o: THREE.Object3D | undefined, a: number, make: () => THREE.Object3D) => { if (a > 0.02) (o ?? make()).visible = true; else if (o) o.visible = false; };
    seen(this.rain, rainA, () => this.makeRain()); seen(this.snow, this.snowA, () => this.makeSnow()); seen(this.hail, w.hail, () => this.makeGrains("hail"));
    const loose = season === "winter" ? 0 : Math.max(0, w.wind - 0.35) * 1.4; seen(this.leaves, loose, () => this.makeGrains("leaves"));
    for (const [k, a] of [["hail", w.hail], ["leaves", loose]] as const) { const u = this.grainUni[k]; u.uTime.value = timeSec; u.uAlpha.value = Math.min(1, a * 1.3); u.uCenter.value.set(target.x, target.y - 2, target.z); }
    this.rainUni.uAlpha.value = rainA;
    this.rainUni.uTime.value = timeSec;
    this.rainUni.uCenter.value.set(target.x, target.y - 2, target.z);
    this.snowUni.uAlpha.value = Math.min(1, this.snowA * 1.2);
    this.snowUni.uTime.value = timeSec;
    this.snowUni.uSize.value = Math.max(0.6, Math.min(1.4, 20 / Math.max(8, camDist)));
    this.snowUni.uCenter.value.set(target.x, target.y - 1, target.z);

    this.updateBackground(timeSec);
  }

  /** Shadow camera tightly around the visible ground (light space bounds of the view footprint), texel-snapped. */
  private fitShadow(target: THREE.Vector3, camDist: number, cam?: THREE.PerspectiveCamera) {
    const dir = this.state.sunDir;
    const up = this._v2.set(0, 1, 0);
    const right = this._v3.crossVectors(up, dir).normalize();
    const upv = this._v4.crossVectors(dir, right).normalize();
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    const addP = (p: THREE.Vector3) => {
      const x = p.dot(right), y = p.dot(upv);
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    };
    const gy = target.y;
    const maxT = camDist * 2.6;
    if (cam) {
      cam.updateMatrixWorld();
      const o = cam.position;
      const corners = [[-1, 1], [1, 1], [1, -1], [-1, -1]] as const;
      let n = 0;
      for (const [nx, ny] of corners) {
        const dd = this._pts[n]!.set(nx, ny, 0.5).unproject(cam).sub(o).normalize();
        let tt = dd.y < -0.01 ? (gy - o.y) / dd.y : maxT;
        tt = Math.min(tt, maxT);
        const p = this._pts[n + 4]!.copy(o).addScaledVector(dd, tt);
        p.x = Math.max(-4, Math.min(this.mapW + 4, p.x)); p.z = Math.max(-4, Math.min(this.mapH + 4, p.z));
        // far ground (top of the screen, in haze and tilt-shift blur) gets no shadows: smaller, cheaper shadow pass
        const dx = p.x - target.x, dz = p.z - target.z, dl = Math.hypot(dx, dz), maxR = Math.max(14, camDist * SHADOW_REACH);
        if (dl > maxR) { p.x = target.x + dx / dl * maxR; p.z = target.z + dz / dl * maxR; }
        addP(p);
        // tall things (church spire, trees) just outside the view still cast into it
        p.y += 5; addP(p); p.y -= 7; addP(p);
        n++;
      }
    } else {
      for (const [dx, dz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) addP(this._pts[0]!.set(target.x + dx * camDist, gy, target.z + dz * camDist));
    }
    const pad = 1.5;
    x0 -= pad; x1 += pad; y0 -= pad; y1 += pad;
    // square-ish texel density, snapped to whole texels to avoid shimmering while panning
    let hw = (x1 - x0) / 2, hh = (y1 - y0) / 2;
    const q = 2; // quantise the extent so it doesn't change every frame
    hw = Math.ceil(hw / q) * q; hh = Math.ceil(hh / q) * q;
    const texel = (2 * Math.max(hw, hh)) / this.mapSize;
    let cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    cx = Math.round(cx / texel) * texel; cy = Math.round(cy / texel) * texel;
    const c = this.sun.shadow.camera;
    if (c.right !== hw || c.top !== hh) {
      c.left = -hw; c.right = hw; c.top = hh; c.bottom = -hh;
      c.updateProjectionMatrix();
    }
    const dz = target.dot(dir);
    const center = this._pts[9]!.set(0, 0, 0).addScaledVector(right, cx).addScaledVector(upv, cy).addScaledVector(dir, dz);
    this.sun.target.position.copy(center);
    this.sun.target.updateMatrixWorld();
    this.sun.position.copy(center).addScaledVector(dir, 70);
    c.far = 160;
  }

  private updateBackground(timeSec: number) {
    const st = this.state;
    const key = `${st.zenith.getHexString()}${st.sky.getHexString()}${Math.round(st.night * 20)}${Math.floor(timeSec / 2)}`;
    if (key === this.lastBgKey) return;
    this.lastBgKey = key;
    const c = this.bg.getContext("2d")!;
    const W = this.bg.width, H = this.bg.height;
    const gr = c.createLinearGradient(0, 0, 0, H);
    const z = "#" + st.zenith.getHexString(), h = "#" + st.sky.getHexString();
    gr.addColorStop(0, z);
    gr.addColorStop(0.6, h);
    gr.addColorStop(1, "#" + st.sky.clone().lerp(st.zenith, 0.35).getHexString());
    c.fillStyle = gr;
    c.fillRect(0, 0, W, H);
    // soft glow where the sun/moon sits
    const gx = W * (0.5 + st.sunDir.x * 0.35), gyy = H * (0.25 + (1 - st.sunDir.y) * 0.2);
    const glow = c.createRadialGradient(gx, gyy, 0, gx, gyy, W * 0.55);
    const gc = st.night > 0.5 ? "rgba(190,205,255," : "rgba(255,226,180,";
    glow.addColorStop(0, gc + (0.28 + st.golden * 0.25) + ")");
    glow.addColorStop(1, gc + "0)");
    c.fillStyle = glow;
    c.fillRect(0, 0, W, H);
    // [Sky] a comet, falling stars, the black sun
    if (st.night > 0.4 && this.omen === "comet") { const x = W * 0.3, y = H * 0.14, L = W * 0.3, g = c.createLinearGradient(x, y, x + L, y - H * 0.08); g.addColorStop(0, "rgba(225,240,255,0.95)"); g.addColorStop(1, "rgba(190,215,255,0)"); c.fillStyle = g; c.beginPath(); c.moveTo(x, y - 2.4); c.lineTo(x + L, y - H * 0.13); c.lineTo(x + L * 0.95, y - H * 0.035); c.lineTo(x, y + 2.4); c.fill(); c.fillStyle = "#fff"; c.beginPath(); c.arc(x, y, 2.8, 0, 7); c.fill(); }
    if (st.night > 0.4 && this.omen === "stars") for (let i = 0; i < 4; i++) { const n = Math.floor(timeSec / 2) + i * 31, x = W * hash1(n), y = H * 0.32 * hash1(n + 9), g = c.createLinearGradient(x, y, x - 26, y - 12); g.addColorStop(0, "rgba(255,255,255,0.9)"); g.addColorStop(1, "rgba(255,255,255,0)"); c.strokeStyle = g; c.lineWidth = 1.2; c.beginPath(); c.moveTo(x, y); c.lineTo(x - 26, y - 12); c.stroke(); }
    if (this.omen === "eclipse" && st.night > 0.5 && st.dayness > 0.5) { c.fillStyle = "rgba(255,240,210,0.9)"; c.beginPath(); c.arc(gx, H * 0.12, 11, 0, 7); c.fill(); c.fillStyle = "#0a0a16"; c.beginPath(); c.arc(gx, H * 0.12, 9.6, 0, 7); c.fill(); }
    // painterly cloud wisps drifting by day
    if (st.night < 0.8) {
      const a = (1 - st.night) * (0.12 + st.clouds * 0.2);
      for (let i = 0; i < 9; i++) {
        const x = ((hash1(i) * W + timeSec * (1.5 + hash1(i + 3)) ) % (W * 1.4)) - W * 0.2;
        const y = H * (0.1 + hash1(i + 7) * 0.6);
        const r = W * (0.12 + hash1(i + 11) * 0.14);
        const cg = c.createRadialGradient(x, y, 0, x, y, r);
        const tint = st.golden > 0.3 ? "255,214,180" : "255,255,255";
        cg.addColorStop(0, `rgba(${tint},${a})`); cg.addColorStop(1, `rgba(${tint},0)`);
        c.fillStyle = cg;
        c.save(); c.translate(x, y); c.scale(1.8, 0.55); c.translate(-x, -y);
        c.fillRect(x - r, y - r, r * 2, r * 2);
        c.restore();
      }
    }
    if (st.night > 0.3) {
      const a = (st.night - 0.3) / 0.7;
      for (const [x, y, b] of this.stars) {
        const tw = 0.75 + 0.25 * Math.sin(timeSec * (1 + b * 2) + x * 40);
        c.fillStyle = `rgba(255,250,235,${(0.3 + b * 0.7) * a * tw})`;
        const r = 0.35 + b * 0.8;
        c.beginPath(); c.arc(x * W, y * H, r, 0, Math.PI * 2); c.fill();
      }
      // moon
      const mx = W * 0.72, my = H * 0.18;
      const mg = c.createRadialGradient(mx, my, 0, mx, my, 22);
      mg.addColorStop(0, `rgba(255,250,230,${0.95 * a})`); mg.addColorStop(0.3, `rgba(240,240,255,${0.5 * a})`); mg.addColorStop(1, "rgba(200,210,255,0)");
      c.fillStyle = mg; c.fillRect(mx - 22, my - 22, 44, 44);
    }
    this.bgTex.needsUpdate = true;
  }
}
