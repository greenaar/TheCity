// [Residents] Stylised miniature villagers, rendered in batches.
//  • Look: people-look.ts builds every figure from parts (face, hair, clothes by job/age/wealth/season) on 15 bones:
//    body, spine, head, upper arms + forearms (elbows), thighs + shins (knees), eyes, mouth, brows.
//  • Rendering: all villagers of a scene share a few skinned "chunk" meshes (24 people each, GPU skinning from one bone
//    texture per chunk) → ~1 draw call per 24 people (+1 shadow) instead of one per person. Every chunk holds a detailed
//    and a light version of each figure; the bone texture shows the one that fits the camera distance (LOD) and folds
//    away hidden people (inside a building). Hand tools / loads are instanced per kind.
//  • Standalone use (portraits) still works: until a person is first updated inside a scene it renders as its own mesh.
//  • Animation: procedural poses blended per frame — walk cycle with knee bend, arm swing, weight shift and bob, idle
//    breathing / looking around / habitual stances, job gestures (hoe, sow, reap, chop, saw, hammer, knead, dig, pick,
//    spin, preach, read, gather, count …), talking with hand gestures, leisure (dance, clap, music, skittles, children's
//    games, fishing), sitting on a bench, kneeling in prayer, faces from the shown emotion.
import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { AgentInfo, AgentState, Emotion, Job } from "../../shared/protocol.ts";
import type { ModelCtx, PersonModel } from "./api.ts";
import { strSeed } from "./models/kit.ts";
import { HAND_CART } from "./models/sites.ts"; // [Transport] pushing a hand cart: load rides in the cart
import { attachSeelenFx, type SeelenFx } from "./seelen3d.ts"; // [Angel/Demon] faint halo / embers
import { BONES, buildFigure, cap, cyl, lathe, lookKey, M, merge, sph, GLOSS, type BoneName, type Part } from "./people-look.ts"; // [Visuals]
import { quality } from "./quality.ts";
import { T } from "../text/three.ts";
export { PEOPLE_ENV } from "./people-look.ts"; // [Visuals]

const NB = BONES.length;
const BI = Object.fromEntries(BONES.map((n, i) => [n, i])) as Record<BoneName, number>;

// ---------------------------------------------------------------- material (shared by people, their items and animals)
/** Vertex-coloured standard material with miniature-painting touches: soft rim light for readable silhouettes,
 *  fabric weave / hair strands from the rest position, warm skin, darker feet (grounding), highlight from the bone texture. */
export function peopleMaterial(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0 });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float aMat;\nvarying float vMat;\nvarying vec3 vRest;\nvarying float vHi;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvMat = aMat; vRest = position; vHi = 0.0;")
      .replace("#include <skinning_vertex>", "#include <skinning_vertex>\n#ifdef USE_SKINNING\nvHi = boneMatX[0][3];\n#endif");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vMat;\nvarying vec3 vRest;\nvarying float vHi;")
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
      {
        float isSkin = 1.0 - step(0.5, vMat);
        float isCloth = step(0.5, vMat) * (1.0 - step(1.5, vMat));
        float isHair = step(1.5, vMat) * (1.0 - step(2.5, vMat));
        float isGloss = step(2.5, vMat) * (1.0 - step(3.5, vMat));
        float isGlow = step(3.5, vMat) * (1.0 - step(4.5, vMat)); // [Angel] Raffael: a faint inner light
        float isEmber = step(4.5, vMat);                         // [Demon] Bartimäus: a red glint in the eyes
        // fine fabric weave and hair strands, faded out where they would shimmer
        vec2 wq = vec2(vRest.x * 0.7 + vRest.z * 0.7, vRest.y) * 950.0;
        float fw = clamp(1.6 - length(fwidth(wq)) * 0.5, 0.0, 1.0);
        float weave = sin(wq.x) * sin(wq.y);
        float strands = sin((vRest.x - vRest.z) * 1300.0 + sin(vRest.y * 260.0) * 2.5);
        float fh = clamp(1.6 - length(fwidth(vec2((vRest.x - vRest.z) * 1300.0))) * 0.5, 0.0, 1.0);
        diffuseColor.rgb *= 1.0 + isCloth * weave * 0.06 * fw + isHair * strands * 0.08 * fh;
        // grounding: a touch darker towards the feet
        diffuseColor.rgb *= mix(0.78, 1.0, smoothstep(0.0, 0.2, vRest.y));
        // soft rim → silhouettes read from the tilted top-down camera
        float rim = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 2.5);
        diffuseColor.rgb += rim * (diffuseColor.rgb * 0.45 + 0.025);
        roughnessFactor = isSkin * 0.62 + isCloth * 0.88 + isHair * 0.5 + isGloss * 0.28 + isGlow * 0.7 + isEmber * 0.25;
        totalEmissiveRadiance += diffuseColor.rgb * isGlow * vec3(0.16, 0.14, 0.09) + vec3(0.32, 0.03, 0.0) * isEmber;
        totalEmissiveRadiance += diffuseColor.rgb * isSkin * vec3(0.07, 0.04, 0.025);
        totalEmissiveRadiance += vec3(1.0, 0.82, 0.42) * clamp(vHi, 0.0, 1.0) * 0.22;
      }`);
  };
  m.customProgramCacheKey = () => "bewohner-v1";
  return m;
}
let shadowMat: THREE.MeshBasicMaterial | null = null;
/** casts shadows, draws nothing in the colour pass */
function shadowOnlyMat() { return (shadowMat ??= new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); }
let bodyMat: THREE.MeshStandardMaterial | null = null;
let hiMat: THREE.MeshStandardMaterial | null = null;
let ringMat: THREE.MeshBasicMaterial | null = null;
function mats() {
  if (!bodyMat) {
    bodyMat = peopleMaterial();
    hiMat = peopleMaterial();
    hiMat.emissive.setHex(0xffd27a);
    hiMat.emissiveIntensity = 0.12;
    hiMat.customProgramCacheKey = () => "bewohner-v1-hi";
    ringMat = new THREE.MeshBasicMaterial({ color: 0xffd46a, transparent: true, opacity: 0.85, depthWrite: false });
  }
  return { body: bodyMat, hi: hiMat!, ring: ringMat! };
}

// ---------------------------------------------------------------- items (shared geometries)
export type ItemKind = NonNullable<AgentState["carrying"]> | "hammer" | "axe" | "hoe" | "book" | "mug" | "loaf" | "paddle" | "cane" | "basket" | "bow" | "lantern" | "spindle" // [Life] bow, lantern, spindle
  | "balls" | "staff" | "slate" | "pendulum" // [Figures] juggler, philosopher, mathematician, mystic
  | "pick" | "shovel" // [Smithy] pickaxe (miners), shovel (charcoal burners)
  | "sickle" | "tongs" | "fiddle" | "fbow" | "flute" | "kball" | "rod" | "bench" | "sack" | "pail" | "seedbag" | "saw" | "drum" | "sticks" | "rag"; // [Residents]
const itemGeo = new Map<ItemKind, THREE.BufferGeometry>();
function item(kind: ItemKind): THREE.BufferGeometry {
  let g = itemGeo.get(kind);
  if (g) return g;
  const wood = 0x8a5d38, dark = 0x5e3f26, iron = 0x7d828a;
  switch (kind) {
    case "wheat": {
      const p: Part[] = [];
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2, r = 0.018 * (i % 3);
        p.push([cyl(0.006, 0.006, 0.2, 4), 0xd7b65a, M(Math.cos(a) * r, 0, Math.sin(a) * r, Math.cos(a) * 0.12, 0, Math.sin(a) * 0.12)]);
        p.push([cap(0.011, 0.03), 0xe3c262, M(Math.cos(a) * r * 1.5, 0.11, Math.sin(a) * r * 1.5)]);
      }
      p.push([cyl(0.03, 0.03, 0.02, 10), 0x9a7a3a, M(0, -0.01, 0)]);
      g = merge(p); break;
    }
    case "flour": g = merge([[sph(0.07), 0xf2ecdc, M(0, 0, 0, 0, 0, 0, 1, 1.25, 0.85)], [cyl(0.02, 0.03, 0.03, 8), 0xd8cdb0, M(0, 0.09, 0)]]); break;
    case "bread": g = merge([
      [lathe([[0, 0], [0.07, 0], [0.08, 0.05], [0.075, 0.055], [0.0, 0.03]], 12), 0xb48a50],
      [cap(0.024, 0.06), 0xc0843e, M(-0.02, 0.05, 0, 0, 0.3, Math.PI / 2)],
      [cap(0.024, 0.05), 0xa86a30, M(0.03, 0.055, 0.02, 0, -0.4, Math.PI / 2)],
    ]); break;
    case "wood": g = merge([
      [cyl(0.03, 0.03, 0.26, 8), 0x7d5434, M(0, 0, 0, 0, 0, Math.PI / 2)],
      [cyl(0.028, 0.028, 0.24, 8), 0x8a5d38, M(0.01, 0.045, 0.03, 0, 0, Math.PI / 2)],
      [cyl(0.027, 0.027, 0.25, 8), 0x7a5232, M(-0.01, 0.04, -0.03, 0, 0, Math.PI / 2)],
    ]); break;
    case "tools": g = merge([
      [new THREE.BoxGeometry(0.14, 0.06, 0.07), wood],
      [new THREE.TorusGeometry(0.03, 0.006, 4, 8, Math.PI), dark, M(0, 0.03, 0)],
      [cyl(0.006, 0.006, 0.12, 5), dark, M(0.02, 0.04, 0, 0, 0, 1.2)],
      [new THREE.BoxGeometry(0.03, 0.02, 0.02), iron, M(0.07, 0.065, 0)],
    ]); break;
    case "herbs": g = merge([
      [lathe([[0, 0], [0.05, 0], [0.06, 0.05], [0.0, 0.05]], 10), 0xb48a50],
      [sph(0.035, 8, 6), 0x5f9a45, M(-0.015, 0.06, 0)], [sph(0.03, 8, 6), 0x7cb35a, M(0.02, 0.065, 0.01)],
      [sph(0.012, 6, 4), 0xd9d36a, M(0.0, 0.09, 0.01)],
    ]); break;
    case "coins": g = merge([
      [sph(0.035, 10, 8), 0x7a5232, M(0, 0, 0, 0, 0, 0, 1, 1.1, 1)], [cyl(0.012, 0.02, 0.02, 8), 0x6b4426, M(0, 0.04, 0)],
      [cyl(0.018, 0.018, 0.005, 10), 0xe2bf4a, M(0.03, 0.03, 0.02, 1.2, 0, 0)],
    ]); break;
    case "hammer": g = merge([[cyl(0.007, 0.007, 0.13, 5), wood, M(0, 0.065, 0)], [new THREE.BoxGeometry(0.05, 0.025, 0.025), iron, M(0, 0.13, 0)]]); break;
    case "axe": g = merge([[cyl(0.007, 0.007, 0.18, 5), wood, M(0, 0.09, 0)], [new THREE.BoxGeometry(0.045, 0.04, 0.01), iron, M(0.025, 0.165, 0)]]); break;
    case "hoe": g = merge([[cyl(0.006, 0.006, 0.3, 5), wood, M(0, 0.1, 0)], [new THREE.BoxGeometry(0.05, 0.012, 0.04), iron, M(0.0, 0.245, 0.02)]]); break;
    case "paddle": g = merge([[cyl(0.006, 0.006, 0.26, 5), wood, M(0, 0.1, 0)], [new THREE.BoxGeometry(0.05, 0.07, 0.008), 0xb48a50, M(0, 0.25, 0)]]); break;
    case "book": g = merge([[new THREE.BoxGeometry(0.07, 0.015, 0.05), 0x7a2a2a], [new THREE.BoxGeometry(0.066, 0.012, 0.046), 0xf1e8d2, M(0.003, 0.001, 0)]]); break;
    case "mug": g = merge([[cyl(0.018, 0.016, 0.04, 8), 0xa8743a], [sph(0.017, 8, 4), 0xfaf3e0, M(0, 0.022, 0, 0, 0, 0, 1, 0.5, 1)], [new THREE.TorusGeometry(0.012, 0.004, 4, 8), 0xa8743a, M(0.02, 0, 0)]]); break;
    case "loaf": g = merge([[cap(0.018, 0.03), 0xc0843e, M(0, 0, 0, 0, 0, Math.PI / 2)]]); break;
    case "cane": g = merge([[cyl(0.006, 0.006, 0.17, 5), 0x6b4426, M(0, -0.085, 0)], [new THREE.TorusGeometry(0.015, 0.006, 4, 8, Math.PI), 0x6b4426, M(-0.015, 0, 0)]]); break;
    case "basket": g = merge([[lathe([[0, 0], [0.05, 0], [0.06, 0.05], [0.0, 0.05]], 10), 0xb48a50], [sph(0.02, 6, 4), 0xc8342c, M(0.01, 0.05, 0)]]); break;
    // [Life] tools of the new trades
    case "bow": g = merge([[new THREE.TorusGeometry(0.11, 0.006, 4, 12, Math.PI * 0.9), wood, M(0, 0.1, 0, 0, Math.PI / 2, Math.PI / 2 - 0.15)], [cyl(0.0015, 0.0015, 0.21, 3), 0xe8e0d0, M(0, 0.1, -0.035)]]); break;
    case "lantern": g = merge([[cyl(0.004, 0.004, 0.12, 4), wood, M(0, 0.06, 0)], [cyl(0.022, 0.026, 0.05, 6), 0x3a3530, M(0, -0.02, 0)], [sph(0.017, 8, 6), 0xffd070, M(0, -0.02, 0)]]); break;
    // [Figures] props of the special figures
    case "balls": g = merge([[sph(0.02, 8, 6), 0xd83a2a, M(0, 0.05, 0)], [sph(0.02, 8, 6), 0x2a8ad8, M(0.03, 0.11, 0.01)], [sph(0.02, 8, 6), 0xf0c020, M(-0.03, 0.15, -0.01)]]); break;
    case "staff": g = merge([[cyl(0.007, 0.008, 0.42, 5), 0x6b4a2b, M(0, 0.05, 0)], [sph(0.014, 6, 5), 0x5a3a20, M(0, 0.26, 0)]]); break;
    case "slate": g = merge([[new THREE.BoxGeometry(0.09, 0.065, 0.008), 0x6a4a2a], [new THREE.BoxGeometry(0.08, 0.055, 0.009), 0x2a2e2e, M(0, 0, 0.001)], [new THREE.BoxGeometry(0.04, 0.003, 0.01), 0xe8e8e0, M(-0.01, 0.01, 0.002)], [new THREE.BoxGeometry(0.03, 0.003, 0.01), 0xe8e8e0, M(0.005, -0.008, 0.002)]]); break;
    case "pendulum": g = merge([[cyl(0.0012, 0.0012, 0.1, 3), 0xd8c890, M(0, -0.05, 0)], [new THREE.OctahedronGeometry(0.016), 0x9a70e0, M(0, -0.105, 0)]]); break;
    // [Smithy] ore basket, charcoal sack, pickaxe, charcoal burner's shovel
    case "ore": g = merge([[lathe([[0, 0], [0.055, 0], [0.065, 0.05], [0.0, 0.05]], 10), 0x8a6a40], [new THREE.DodecahedronGeometry(0.03), 0x7a4a30, M(-0.015, 0.055, 0)], [new THREE.DodecahedronGeometry(0.025), 0x9a5a38, M(0.022, 0.06, 0.01)], [new THREE.DodecahedronGeometry(0.02), 0x5a4a40, M(0.0, 0.07, -0.02)]]); break;
    case "charcoal": g = merge([[sph(0.07, 10, 8), 0x8a7a5a, M(0, 0, 0, 0, 0, 0, 1, 1.2, 0.85)], [cyl(0.02, 0.03, 0.03, 8), 0x6a5a40, M(0, 0.09, 0)], [new THREE.DodecahedronGeometry(0.022), 0x1a1a1a, M(0.0, 0.1, 0.0)]]); break;
    case "pick": g = merge([[cyl(0.007, 0.007, 0.2, 5), wood, M(0, 0.1, 0)], [cyl(0.008, 0.004, 0.13, 5), iron, M(0, 0.2, 0, 0, 0, Math.PI / 2)]]); break;
    case "shovel": g = merge([[cyl(0.006, 0.006, 0.28, 5), wood, M(0, 0.1, 0)], [new THREE.BoxGeometry(0.05, 0.065, 0.01), iron, M(0, 0.26, 0)]]); break;
    case "spindle": g = merge([[cyl(0.004, 0.004, 0.14, 5), wood, M(0, 0.05, 0)], [sph(0.025, 8, 6), 0xd8c8e8, M(0, 0.07, 0, 0, 0, 0, 1, 1.4, 1)], [cyl(0.02, 0.02, 0.008, 8), dark, M(0, 0.0, 0)]]); break;
    // [Residents] gesture props
    case "sickle": g = merge([[cyl(0.007, 0.007, 0.07, 5), wood, M(0, 0.03, 0)], [new THREE.TorusGeometry(0.045, 0.005, 4, 10, Math.PI * 1.1), iron, M(0.04, 0.075, 0, 0, 0, -0.3), GLOSS]]); break;
    case "tongs": g = merge([[cyl(0.004, 0.004, 0.16, 4), iron, M(-0.006, 0.08, 0, 0, 0, 0.05), GLOSS], [cyl(0.004, 0.004, 0.16, 4), iron, M(0.006, 0.08, 0, 0, 0, -0.05), GLOSS], [new THREE.BoxGeometry(0.05, 0.012, 0.02), 0xd85a20, M(0, 0.165, 0)]]); break;
    case "fiddle": g = merge([[sph(0.035, 8, 6), 0x9a4a1e, M(0, 0, 0, 0, 0, 0, 0.8, 1.25, 0.35)], [sph(0.028, 8, 6), 0x9a4a1e, M(0, 0.05, 0, 0, 0, 0, 0.75, 0.9, 0.35)], [cyl(0.006, 0.006, 0.08, 4), 0x2a1a10, M(0, 0.11, 0)]]); break;
    case "fbow": g = merge([[cyl(0.003, 0.003, 0.2, 3), 0x5a3a20, M(0, 0.07, 0)]]); break;
    case "flute": g = merge([[cyl(0.006, 0.006, 0.14, 5), 0xc8a060, M(0, 0.05, 0)]]); break;
    case "kball": g = merge([[sph(0.035, 10, 8), 0x6b4426]]); break;
    case "rod": g = merge([[cyl(0.003, 0.005, 0.55, 4), 0x8a6a40, M(0, 0.25, 0)], [cyl(0.0008, 0.0008, 0.4, 3), 0xe8e8e0, M(0, 0.3, 0.2, 1.1)]]); break;
    case "bench": g = merge([[new THREE.BoxGeometry(0.3, 0.02, 0.1), 0x8a5d38], ...[-0.12, 0.12].map((x) => [new THREE.BoxGeometry(0.02, 0.07, 0.08), 0x6b4426, M(x, -0.045, 0)] as Part)]); break;
    case "sack": g = merge([[sph(0.07, 10, 8), 0xd8c8a0, M(0, 0, 0, 0, 0, 0.3, 1.25, 0.85, 0.85)], [cyl(0.02, 0.028, 0.03, 8), 0xc0b088, M(0.08, 0.03, 0, 0, 0, 1.4)]]); break;
    case "pail": g = merge([[cyl(0.03, 0.025, 0.05, 10), 0x8a6a48], [cyl(0.027, 0.027, 0.003, 10), 0xf4f2ea, M(0, 0.02, 0)], [new THREE.TorusGeometry(0.03, 0.0025, 3, 10, Math.PI), iron, M(0, 0.025, 0)]]); break;
    case "seedbag": g = merge([[sph(0.045, 9, 7), 0xb89a68, M(0, 0, 0, 0, 0, 0, 1, 0.8, 0.7)], [sph(0.03, 7, 5), 0xd8c070, M(0, 0.03, 0, 0, 0, 0, 1, 0.4, 0.7)]]); break;
    case "saw": g = merge([[new THREE.BoxGeometry(0.03, 0.03, 0.012), wood], [new THREE.BoxGeometry(0.02, 0.17, 0.003), iron, M(0, 0.095, 0), GLOSS]]); break;
    case "drum": g = merge([[cyl(0.06, 0.06, 0.07, 12), 0xa0603a], [cyl(0.061, 0.061, 0.004, 12), 0xf0e4c8, M(0, 0.036, 0)]]); break;
    case "sticks": g = merge([[cyl(0.003, 0.003, 0.09, 3), 0xd8c090, M(0, 0.045, 0)]]); break;
    case "rag": g = merge([[new THREE.BoxGeometry(0.04, 0.01, 0.035), 0xe8e0d0]]); break;
  }
  itemGeo.set(kind, g!);
  return g!;
}

// how an item sits in the hand: tools point forward from the fist (grip partway up the handle), "up" items stay upright
const GRIP: Partial<Record<ItemKind, { up?: boolean; y?: number; rx?: number; ry?: number; rz?: number }>> = {
  hoe: { y: -0.13, rx: 2.0 }, shovel: { y: -0.12 }, pick: { y: -0.06 }, axe: { y: -0.05 }, staff: { y: -0.16, rx: 0 }, rod: { y: -0.04, rx: 0.9 },
  paddle: { y: -0.08 }, saw: { y: 0 }, sickle: { y: -0.01, rz: -0.4 }, tongs: { y: -0.02, rx: 1.9 }, lantern: { up: true, y: -0.11 },
  cane: { up: true, y: 0.012 }, fbow: { y: -0.05, rz: 1.2 }, flute: { y: -0.05, rz: Math.PI / 2, rx: 0 }, sticks: { y: -0.02, rx: 1.2 },
  mug: { up: true, y: -0.01 }, loaf: { up: true }, coins: { up: true, y: -0.02 }, book: { up: true, y: 0.01 }, basket: { up: true, y: -0.05 },
  balls: { up: true }, slate: { up: true, y: 0.02 }, pendulum: { up: true }, pail: { up: true, y: -0.05 }, kball: { up: true, y: -0.01 },
  seedbag: { up: true, y: -0.03 }, rag: { up: true }, bow: { y: 0, rx: 0 }, spindle: { y: -0.02, rx: 0 }, hammer: { y: -0.02 },
};

// ---------------------------------------------------------------- batching
const CH = 24, SLOT = NB * 2;
const ZERO16 = new Float32Array(16 * SLOT);
const _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _e = new THREE.Euler();
const lodFar = () => (quality === "hoch" ? 30 : quality === "mittel" ? 21 : 13);

interface Rec {
  root: THREE.Object3D;
  bones: THREE.Bone[];
  inv: THREE.Matrix4[];
  geo: [THREE.BufferGeometry, THREE.BufferGeometry]; // full, lite (local bone indices)
  lod: 0 | 1;
  hi: number;
  chunk: Chunk | null; slot: number;
  itemsShown: boolean;
  shownLast: boolean;
  inView: boolean;
  items: Map<string, { kind: ItemKind; idx: number }>;
}

class ItemBatch {
  private kinds = new Map<ItemKind, { m: THREE.InstancedMesh; free: number[]; n: number }>();
  constructor(private parent: THREE.Object3D, private mat: THREE.Material) {}
  private entry(kind: ItemKind) {
    let e = this.kinds.get(kind);
    if (!e) {
      const m = new THREE.InstancedMesh(item(kind), this.mat, 32);
      m.count = 0; m.castShadow = true; m.frustumCulled = false; m.name = `bewohner-item-${kind}`;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.parent.add(m);
      e = { m, free: [], n: 0 };
      this.kinds.set(kind, e);
    }
    return e;
  }
  alloc(kind: ItemKind): number {
    const e = this.entry(kind);
    if (e.free.length) return e.free.pop()!;
    if (e.n >= e.m.instanceMatrix.count) { // grow
      const cap = e.m.instanceMatrix.count * 2;
      const m = new THREE.InstancedMesh(e.m.geometry, this.mat, cap);
      (m.instanceMatrix.array as Float32Array).set(e.m.instanceMatrix.array as Float32Array);
      m.castShadow = true; m.frustumCulled = false; m.name = e.m.name; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.parent.add(m); e.m.removeFromParent(); e.m.dispose();
      e.m = m;
    }
    e.m.count = e.n + 1;
    return e.n++;
  }
  set(kind: ItemKind, i: number, m: THREE.Matrix4) { const e = this.kinds.get(kind)!; e.m.setMatrixAt(i, m); e.m.instanceMatrix.needsUpdate = true; }
  hide(kind: ItemKind, i: number) { const e = this.kinds.get(kind)!; (e.m.instanceMatrix.array as Float32Array).fill(0, i * 16, i * 16 + 16); e.m.instanceMatrix.needsUpdate = true; }
  release(kind: ItemKind, i: number) { this.hide(kind, i); this.kinds.get(kind)!.free.push(i); }
}

class Chunk {
  recs: (Rec | null)[] = new Array(CH).fill(null);
  mesh: THREE.SkinnedMesh;
  shadow: THREE.SkinnedMesh;
  skel: THREE.Skeleton;
  dirty = false;
  /** which people (and which LOD) the current geometry holds; hidden people are left out (rebuilt, throttled) */
  sig = ""; want = ""; lastBuild = -1e9;
  constructor(private batch: Batch) {
    const n = CH * SLOT;
    this.skel = new THREE.Skeleton(new Array(n).fill(null), Array.from({ length: n }, () => new THREE.Matrix4()));
    this.skel.update = () => this.updateBones();
    const g = new THREE.BufferGeometry();
    this.mesh = new THREE.SkinnedMesh(g, batch.mat);
    this.mesh.bind(this.skel, new THREE.Matrix4());
    this.mesh.frustumCulled = false;
    this.mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6); // (no CPU skinning for sorting)
    this.mesh.castShadow = false; this.mesh.receiveShadow = true;
    this.mesh.name = "bewohner-chunk";
    // shadows come from the light version of everyone (invisible in the colour pass)
    this.shadow = new THREE.SkinnedMesh(new THREE.BufferGeometry(), shadowOnlyMat());
    this.shadow.bind(this.skel, new THREE.Matrix4());
    this.shadow.frustumCulled = false; this.shadow.castShadow = true; this.shadow.receiveShadow = false;
    this.shadow.boundingSphere = this.mesh.boundingSphere; this.shadow.name = "bewohner-shadow"; this.shadow.renderOrder = -1;
    // [Performance] nothing at all in the colour pass, where nobody would see it
    this.shadow.onBeforeRender = () => { this.shadow.geometry.setDrawRange(0, 0); }; this.shadow.onBeforeShadow = () => { this.shadow.geometry.setDrawRange(0, Infinity); };
    batch.parent.add(this.shadow);
    this.mesh.onBeforeRender = (_r, _s2, cam) => {
      if (!(cam as THREE.PerspectiveCamera).isPerspectiveCamera) return;
      batch.cam.setFromMatrixPosition(cam.matrixWorld);
      // a slightly widened view frustum: people outside are left out of the geometry (and their pose updates thin out)
      _m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
      batch.frustum.setFromProjectionMatrix(_m);
      batch.hasFrustum = true;
    };
    batch.parent.add(this.mesh);
  }
  free() { return this.recs.indexOf(null); }
  private use(r: Rec | null): r is Rec { return !!r && r.shownLast; }
  build() {
    this.dirty = false;
    this.lastBuild = performance.now();
    this.sig = this.want;
    const set = (m: THREE.SkinnedMesh, g: THREE.BufferGeometry) => { const old = m.geometry; m.geometry = g; old.dispose(); };
    set(this.mesh, this.geo((r) => r.lod));
    set(this.shadow, this.geo(() => 1));
  }
  private geo(lodOf: (r: Rec) => 0 | 1): THREE.BufferGeometry {
    let nv = 0, ni = 0;
    for (const r of this.recs) if (this.use(r)) { const g = r.geo[lodOf(r)]; nv += g.getAttribute("position").count; ni += g.index!.count; }
    const out = new THREE.BufferGeometry();
    out.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    if (!nv) return out;
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3), mat = new Float32Array(nv);
    const si = new Uint16Array(nv), sw = new Uint8Array(nv * 4);
    const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
    let v = 0, k = 0;
    this.recs.forEach((r, s) => {
      if (!this.use(r)) return;
      const lod = lodOf(r), g = r.geo[lod];
      const n = g.getAttribute("position").count, base = s * SLOT + lod * NB;
      pos.set(g.getAttribute("position").array as Float32Array, v * 3);
      nor.set(g.getAttribute("normal").array as Float32Array, v * 3);
      col.set(g.getAttribute("color").array as Float32Array, v * 3);
      mat.set(g.getAttribute("aMat").array as Float32Array, v);
      const ls = g.getAttribute("skinIndex").array as Uint16Array;
      for (let i = 0; i < n; i++) { si[v + i] = base + ls[i]!; sw[(v + i) * 4] = 255; }
      const gi = g.index!.array;
      for (let i = 0; i < gi.length; i++) idx[k + i] = gi[i]! + v;
      v += n; k += gi.length;
    });
    out.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    out.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
    out.setAttribute("color", new THREE.BufferAttribute(col, 3));
    out.setAttribute("aMat", new THREE.BufferAttribute(mat, 1));
    out.setAttribute("skinIndex", new THREE.BufferAttribute(si, 1));
    out.setAttribute("skinWeight", new THREE.BufferAttribute(sw, 4, true));
    out.setIndex(new THREE.BufferAttribute(idx, 1));
    return out;
  }
  updateBones() {
    const bm = this.skel.boneMatrices!;
    const far = lodFar(), cam = this.batch.cam;
    let want = "";
    for (let s = 0; s < CH; s++) {
      const r = this.recs[s], o = s * SLOT * 16;
      const shown = !!r && r.root.visible && !!r.root.parent && r.root.parent.visible && r.root.scale.x > 1e-3 && (r.inView = this.batch.inView(r.root.position));
      if (r && shown) r.lod = cam.distanceTo(r.root.position) > far * (r.lod ? 0.92 : 1.08) ? 1 : 0;
      if (r) { r.shownLast = shown; if (shown) want += s + ":" + r.lod + ","; }
      if (!shown) {
        bm.set(ZERO16, o);
        if (r?.itemsShown) { r.itemsShown = false; for (const it of r.items.values()) this.batch.items.hide(it.kind, it.idx); }
        continue;
      }
      // both ranges: the colour pass uses this person's current LOD, the shadow pass the light one
      for (let b = 0; b < NB; b++) {
        const i = o + b * 16;
        _m.multiplyMatrices(r.bones[b]!.matrixWorld, r.inv[b]!).toArray(bm, i);
        bm[i + 3] = r.hi; // highlight rides in the unused 4th row (skinning only uses xyz)
        bm.copyWithin(i + NB * 16, i, i + 16);
      }
    }
    if (this.skel.boneTexture) this.skel.boneTexture.needsUpdate = true;
    this.want = want;
  }
  /** geometry out of date? (new people immediately, LOD / visibility changes at most every 0.4 s) */
  needs(now: number) { return this.dirty || (this.want !== this.sig && now - this.lastBuild > 400); }
}

class Batch {
  chunks: Chunk[] = [];
  items: ItemBatch;
  cam = new THREE.Vector3(0, 30, 0);
  frustum = new THREE.Frustum(); hasFrustum = false;
  private sph = new THREE.Sphere();
  /** inside the (widened) view? */
  inView(p: THREE.Vector3) { if (!this.hasFrustum) return true; this.sph.center.copy(p); this.sph.radius = 2.2; return this.frustum.intersectsSphere(this.sph); }
  constructor(public parent: THREE.Object3D, public mat: THREE.Material) { this.items = new ItemBatch(parent, mat); }
  add(r: Rec) {
    let c = this.chunks.find((x) => x.free() >= 0);
    if (!c) { c = new Chunk(this); this.chunks.push(c); }
    const s = c.free();
    c.recs[s] = r; r.chunk = c; r.slot = s; c.dirty = true;
  }
  remove(r: Rec) {
    if (r.chunk) { r.chunk.recs[r.slot] = null; r.chunk = null; }
    for (const it of r.items.values()) this.items.release(it.kind, it.idx);
    r.items.clear();
  }
  flush() { const now = performance.now(); for (const c of this.chunks) if (c.needs(now)) c.build(); }
}
const batches = new WeakMap<THREE.Object3D, Batch>();
function batchFor(parent: THREE.Object3D): Batch {
  let b = batches.get(parent);
  if (!b) { b = new Batch(parent, mats().body); batches.set(parent, b); }
  return b;
}

/** bake the figure's parts per bone into one indexed geometry in turn space (rest pose) with local bone indices */
function bake(parts: Record<BoneName, Part[]>, rel: THREE.Matrix4[]): THREE.BufferGeometry {
  const geos: THREE.BufferGeometry[] = [];
  BONES.forEach((n, bi) => {
    const p = parts[n];
    if (!p.length) return;
    const g = merge(p);
    g.applyMatrix4(rel[bi]!);
    g.setAttribute("skinIndex", new THREE.BufferAttribute(new Uint16Array(g.getAttribute("position").count).fill(bi), 1));
    geos.push(g);
  });
  const all = mergeGeometries(geos, false)!;
  for (const g of geos) g.dispose();
  const ix = mergeVertices(all, 1e-5);
  all.dispose();
  ix.setAttribute("skinWeight", new THREE.BufferAttribute(new Uint8Array(ix.getAttribute("position").count * 4).map((_, i) => (i % 4 ? 0 : 255)), 4, true));
  return ix;
}

// ---------------------------------------------------------------- gestures
type Gest = "idle" | "walk" | "hoe" | "sow" | "reap" | "chop" | "saw" | "hammer" | "tinker" | "knead" | "dig" | "pick" | "spin" | "preach" | "read"
  | "gather" | "milk" | "count" | "wipe" | "bow" | "lantern" | "talk" | "trade" | "drink" | "eat" | "pray" | "mourn" | "sleep" | "lookout"
  | "dance" | "clap" | "fiddle" | "flute" | "drum" | "bowl" | "setpins" | "play" | "skip" | "swing" | "marbles" | "hide" | "fish" | "sit" | "juggle"
  | "stargaze" | "chalk" | "sing" | "water";
const KEYS: [RegExp, Gest][] = T.gestKeys.map(([src, g]) => [new RegExp(src), g as Gest]);
const ADULT_PLAY_RE = new RegExp(T.adultPlayRe), RUN_RE = new RegExp(T.runRe, "i"), STROLL_RE = new RegExp(T.strollRe), PLAY_WORD_RE = new RegExp(T.playWordRe);
const JOB_WORK: Partial<Record<Job, Gest>> = {
  farmer: "hoe", woodcutter: "chop", smith: "hammer", baker: "knead", miller: "dig", carpenter: "saw", forester: "dig", explorer: "gather", shepherd: "gather", potter: "knead", monk: "read", brewer: "knead", bather: "knead", miner: "pick", charcoaler: "dig",
  brickmaker: "dig", limeburner: "dig", glassmaker: "flute", weaver: "spin", healer: "gather", hunter: "bow", watchman: "lantern",
  priest: "preach", teacher: "read", scholar: "read", merchant: "count", innkeeper: "wipe", elder: "tinker", child: "play",
  juggler: "juggle", philosopher: "preach", mathematician: "chalk", mystic: "stargaze", pilgrim: "gather", peddler: "trade",
};
const GEST_ITEM: Partial<Record<Gest, [ItemKind | null, ItemKind | null]>> = { // right hand, left hand
  hoe: ["hoe", null], sow: [null, "seedbag"], reap: ["sickle", null], chop: ["axe", null], saw: ["saw", null], hammer: ["hammer", "tongs"],
  tinker: ["hammer", null], dig: ["shovel", null], pick: ["pick", null], spin: [null, "spindle"], read: [null, "book"], gather: [null, "basket"],
  milk: ["pail", null], count: ["coins", null], wipe: ["rag", "mug"], bow: [null, "bow"], lantern: ["lantern", null], trade: ["coins", null],
  drink: ["mug", null], eat: ["loaf", null], fiddle: ["fbow", null], flute: ["flute", null], drum: ["sticks", "sticks"], bowl: ["kball", null],
  fish: ["rod", null], juggle: ["balls", null], stargaze: [null, "pendulum"], chalk: [null, "slate"], water: ["pail", null], preach: [null, null],
};
const SEATED = new Set<Gest>(["sit", "fish", "milk", "drum"]);
/** gesture from activity, intent text and job */
/** one throw at the skittles: length of the whole cycle, of the swing, and when the ball leaves the hand (s) */
export const BOWL = { cycle: 6, swing: 3.2, release: 1.95 };
/** does this person stand there and throw? */
export function isBowling(st: AgentState) { return !st.moving && !st.inside && gestureOf(st, "farmer", false) === "bowl"; }

/** the skipping rope: rounds per second; the feet leave the ground when it passes below (half way) */
export const ROPE = { rate: 1.4 };
export function isSkipping(st: AgentState) { return !st.moving && !st.inside && gestureOf(st, "child", true) === "skip"; }
/** the swings: height of the bar, of the seat, widest angle and speed; the seat (0 = west, 1 = east) decides the beat */
export const SWING = { bar: 0.62, seat: 0.13, amp: 0.62, w: 3.1 };
export const swingAngle = (t: number, seat: number) => SWING.amp * Math.sin(t * SWING.w + seat * 1.9);
export function isSwinging(st: AgentState) { return !st.moving && !st.inside && gestureOf(st, "child", true) === "swing"; }

function gestureOf(st: AgentState, job: Job, kid: boolean): Gest {
  const it = st.intent ? st.intent.toLowerCase() : "";
  if (st.moving) return "walk";
  for (const [re, g] of KEYS) if (re.test(it)) {
    if (g === "play" && !kid && !ADULT_PLAY_RE.test(it)) continue;
    if (g === "pray" && st.activity !== "praying" && st.activity !== "idle") continue;
    return g;
  }
  switch (st.activity) {
    case "working": return JOB_WORK[job] ?? "tinker";
    case "praying": return "pray";
    case "talking": return "talk";
    case "trading": return "trade";
    case "drinking": return "drink";
    case "eating": return "eat";
    case "learning": return job === "mathematician" ? "chalk" : "read";
    case "mourning": return "mourn";
    case "sleeping": return "sleep";
    case "exploring": return "lookout";
    default: return kid && PLAY_WORD_RE.test(it) ? "play" : "idle";
  }
}

const JOB_TOOL: Partial<Record<Job, ItemKind>> = { // walking with the tool of the trade
  woodcutter: "axe", farmer: "hoe", priest: "book", teacher: "book", scholar: "book", hunter: "bow", watchman: "lantern",
  philosopher: "staff", pilgrim: "staff", miner: "pick", charcoaler: "shovel", forester: "shovel", explorer: "staff", shepherd: "staff", monk: "book", juggler: "balls", mystic: "pendulum",
};

// ---------------------------------------------------------------- person
const FACING: Record<AgentState["facing"], number> = { s: 0, n: Math.PI, e: Math.PI / 2, w: -Math.PI / 2 };
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const damp = (cur: number, target: number, k: number, dt: number) => cur + (target - cur) * (1 - Math.exp(-k * dt));
const fract = (x: number) => x - Math.floor(x);
const ss = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** strike cycle: slow lift (0 → 1) then a fast blow back to 0 */
const strike = (u: number) => { const f = fract(u); return f < 0.68 ? ss(0, 0.68, f) : 1 - ss(0.68, 0.86, f); };

/** [Visuals] facial expression targets: mouth curve (1 smile … -1 frown), brow tilt (+ = angry V, - = worried), brow raise, eye open */
const FACE: Partial<Record<Emotion, [number, number, number, number]>> = {
  joy: [1, 0, 0.002, 0.62], love: [0.8, -0.1, 0.002, 0.7], sadness: [-0.8, -0.35, 0, 0.85], grief: [-1, -0.45, 0, 0.7], shame: [-0.5, -0.3, -0.002, 0.75],
  anger: [-0.6, 0.45, -0.003, 0.9], fear: [-0.3, -0.4, 0.004, 1.22], curious: [0.25, -0.15, 0.004, 1.12],
};

const P0 = { bodyY: 0, bodyRx: 0, bodyRy: 0, bodyRz: 0, spX: 0, spY: 0, spZ: 0, hX: 0, hY: 0, hZ: 0,
  aLx: 0, aLy: 0, aLz: 0, eL: 0, aRx: 0, aRy: 0, aRz: 0, eR: 0, lLx: 0, lLz: 0, kL: 0, lRx: 0, lRz: 0, kR: 0,
  smile: 0, brow: 0, browUp: 0, eyes: 1, mouthO: 0 };
type Pose = typeof P0;
const PKEYS = Object.keys(P0) as (keyof Pose)[];

export function createPerson(info: AgentInfo, ctx: ModelCtx): PersonModel {
  const { body: mat, hi, ring: ringM } = mats();
  const root = new THREE.Group();
  root.name = `person-${info.id}`;
  root.userData.agentId = info.id;
  const turn = new THREE.Group(); turn.name = "turn"; root.add(turn);
  const B = {} as Record<BoneName, THREE.Bone>;
  for (const n of BONES) { B[n] = new THREE.Bone(); B[n].name = n; }
  const { body, upper, head: headP } = B;
  turn.add(body); body.add(upper, B.legL, B.legR); upper.add(B.armL, B.armR, headP); headP.add(B.eyes, B.mouth, B.browL, B.browR);
  B.armL.add(B.foreL); B.armR.add(B.foreR); B.legL.add(B.shinL); B.legR.add(B.shinR);

  const ring = new THREE.Mesh(new THREE.RingGeometry(0.13, 0.17, 28), ringM);
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.012; ring.visible = false; ring.renderOrder = 3;
  root.add(ring);

  const rec: Rec = { root, bones: BONES.map((n) => B[n]), inv: BONES.map(() => new THREE.Matrix4()), geo: [new THREE.BufferGeometry(), new THREE.BufferGeometry()],
    lod: 0, hi: 0, chunk: null, slot: -1, itemsShown: false, shownLast: true, inView: true, items: new Map() };
  let batch: Batch | null = null;
  let solo: THREE.SkinnedMesh | null = null; // standalone rendering (portraits) until batched
  let F: ReturnType<typeof buildFigure>;
  let isChild = false, isElder = false, robe = false, stoop = 0;
  let curInfo = info, curKey = "", keyCheck = 0;
  const seed = (strSeed(info.id) % 1000) / 1000;
  const habit0 = Math.floor(seed * 997) % 5;
  let mouthY0 = 0, browY0 = 0;
  let fx: SeelenFx | null = null; // [Angel/Demon]

  function setInfo(i: AgentInfo) {
    curInfo = i;
    fx?.dispose(); fx = attachSeelenFx(i.job, root, headP, 0.15); // [Angel/Demon]
    F = buildFigure(i, ctx.season);
    const FL = buildFigure(i, ctx.season, true);
    curKey = F.key;
    robe = F.robe; stoop = F.stoop;
    isChild = F.kid; isElder = F.elder;
    // rest pose
    for (const n of BONES) { B[n].position.set(0, 0, 0); B[n].rotation.set(0, 0, 0); B[n].scale.set(1, 1, 1); }
    body.scale.setScalar(F.scale);
    upper.position.y = F.hip;
    B.armL.position.set(-F.shoulderX, F.shoulderY, 0); B.armR.position.set(F.shoulderX, F.shoulderY, 0);
    B.foreL.position.y = B.foreR.position.y = F.elbowY;
    B.legL.position.set(-F.legX, F.hip, 0); B.legR.position.set(F.legX, F.hip, 0);
    B.shinL.position.y = B.shinR.position.y = F.kneeY;
    headP.position.set(0, F.neckY, 0); headP.scale.setScalar(F.headK);
    B.eyes.position.set(0, F.eyeY, F.eyeZ); B.mouth.position.set(0, F.mouthY, F.mouthZ);
    B.browL.position.set(-F.browX, F.browY, F.browZ); B.browR.position.set(F.browX, F.browY, F.browZ);
    mouthY0 = F.mouthY; browY0 = F.browY;
    turn.updateMatrixWorld(true);
    const tinv = new THREE.Matrix4().copy(turn.matrixWorld).invert();
    const rel = rec.bones.map((b) => new THREE.Matrix4().multiplyMatrices(tinv, b.matrixWorld));
    rel.forEach((m, k) => rec.inv[k]!.copy(m).invert());
    for (const g of rec.geo) g.dispose();
    rec.geo = [bake(F.parts, rel), bake(FL.parts, rel)];
    if (batch && rec.chunk) rec.chunk.dirty = true;
    if (!batch) {
      if (solo) { solo.removeFromParent(); solo.skeleton.dispose(); }
      const m = new THREE.SkinnedMesh(rec.geo[0], highlighted ? hi : mat);
      m.castShadow = true; m.frustumCulled = false; m.userData.agentId = i.id;
      rec.geo[0].computeBoundingSphere(); m.boundingSphere = rec.geo[0].boundingSphere!.clone(); m.boundingSphere.radius *= 1.4;
      turn.add(m); m.updateMatrixWorld(true);
      m.bind(new THREE.Skeleton(rec.bones, rec.inv.map((x) => x.clone())), new THREE.Matrix4());
      solo = m;
    }
    model.headHeight = F.top * F.scale + 0.02;
  }

  // ---- items
  function setItem(slot: string, kind: ItemKind | null) {
    const cur = rec.items.get(slot);
    if ((cur?.kind ?? null) === kind || !batch) return;
    if (cur) { batch.items.release(cur.kind, cur.idx); rec.items.delete(slot); }
    if (kind) rec.items.set(slot, { kind, idx: batch.items.alloc(kind) });
  }
  function placeItems(seatY: number) {
    if (!batch) return;
    rec.itemsShown = true;
    const k = root.scale.x * F.scale;
    for (const [slot, it] of rec.items) {
      if (slot === "R" || slot === "L") {
        const fore = slot === "R" ? B.foreR : B.foreL;
        const g = GRIP[it.kind] ?? {};
        _v.set(0, -F.foreLen, 0.012).applyMatrix4(fore.matrixWorld);
        if (g.up) {
          _q.setFromAxisAngle(_s.set(0, 1, 0), turn.rotation.y + (g.ry ?? 0));
          _m.compose(_v, _q, _s.set(k, k, k));
          _m.multiply(_m2.makeTranslation(0, g.y ?? 0, 0));
        } else {
          _m.copy(fore.matrixWorld).multiply(_m2.makeTranslation(0, -F.foreLen, 0.012))
            .multiply(_m2.makeRotationFromEuler(_e.set(g.rx ?? Math.PI / 2, g.ry ?? 0, g.rz ?? 0)))
            .multiply(_m2.makeTranslation(0, g.y ?? 0, 0));
        }
      } else if (slot === "C") { // carried load on the upper body
        _m.copy(upper.matrixWorld).multiply(carryM);
      } else { // seat: a little bench under the hips
        _m.copy(turn.matrixWorld).multiply(_m2.makeTranslation(0, seatY, -0.035)).multiply(_m2.makeScale(F.scale, F.scale, F.scale));
      }
      batch.items.set(it.kind, it.idx, _m);
    }
  }
  const carryM = new THREE.Matrix4();
  let carryKey = "";

  // ---- animation state
  let skipT = 0;
  let yaw = 0, phase = seed * 6, walkAmt = 0, highlighted = false, spd = 0;
  let blinkAt = 1 + seed * 4, glanceAt = 2 + seed * 5, glance = 0, tilt = 0, habit = habit0, habitAt = 6 + seed * 10;
  const lastPos = new THREE.Vector3(NaN, 0, 0);
  const pose: Pose = { ...P0 }, tgt: Pose = { ...P0 };
  let gest: Gest = "idle", lastIntent = "", lastAct = "", lastMoving = false;

  const model: PersonModel = {
    root, headHeight: 0.5,
    setInfo,
    update(st: AgentState, dt: number, t: number) {
      dt = Math.min(dt, 0.1);
      // [Residents] join the scene's batch on the first update (until then: standalone mesh)
      if (!batch && root.parent) {
        batch = batchFor(root.parent);
        batch.add(rec);
        if (solo) { solo.removeFromParent(); solo.skeleton.dispose(); solo = null; }
      }
      batch?.flush();
      if (batch && !rec.inView && root.visible) { skipT += dt; if (skipT < 0.5) { lastPos.copy(root.position); return; } dt = Math.min(skipT, 0.1); skipT = 0; }
      // [Visuals] age / season / wealth changed → rebuild the look (checked every ~2 s, staggered)
      keyCheck -= dt;
      if (keyCheck <= 0) { keyCheck = 2 + seed; if (lookKey(curInfo, ctx.season) !== curKey) setInfo(curInfo); }
      fx?.update(t, dt); // [Angel/Demon]
      // facing (the dance turns on top)
      yaw += wrap(FACING[st.facing] - yaw) * (1 - Math.exp(-10 * dt));
      // real ground speed → stride rate (no foot sliding)
      if (Number.isFinite(lastPos.x)) { const d = lastPos.distanceTo(root.position); spd = damp(spd, Math.min(3, d / Math.max(dt, 1e-3)), 6, dt); }
      lastPos.copy(root.position);
      walkAmt = damp(walkAmt, st.moving ? 1 : 0, 7, dt);
      if (st.intent !== lastIntent || st.activity !== lastAct || st.moving !== lastMoving) {
        lastIntent = st.intent; lastAct = st.activity; lastMoving = st.moving;
        gest = gestureOf(st, curInfo.job, isChild);
      }
      const kid = isChild, old = isElder || stoop > 0;
      const run = kid && st.moving && RUN_RE.test(st.intent);
      const stride = 0.21 * F.scale * Math.max(0.5, root.scale.x) * (run ? 1.35 : 1);
      phase += Math.max(st.moving ? 5 : 0, (spd / stride) * Math.PI) * walkAmt * dt;
      const p = phase, s = Math.sin(p), c = Math.cos(p);
      const u = t + seed * 17; // per-person time for gestures

      // ---------------- target pose
      Object.assign(tgt, P0);
      tgt.spX = old ? 0.16 + stoop : 0;
      tgt.aLz = 0.06; tgt.aRz = -0.06; tgt.eL = tgt.eR = 0.12;
      // face: emotion → mouth / brows / eyes; blinking
      const fc = FACE[st.shown];
      const fk = fc ? Math.min(1, 0.4 + st.intensity) : 0;
      tgt.smile = fc ? fc[0] * fk : 0.15; tgt.brow = fc ? fc[1] * fk : 0; tgt.browUp = fc ? fc[2] * fk : 0;
      tgt.eyes = fc ? 1 + (fc[3] - 1) * fk : 1;
      if (t > blinkAt) { tgt.eyes = 0.08; if (t > blinkAt + 0.12) blinkAt = t + 2 + Math.random() * 4; }
      if (t > glanceAt) { glance = (Math.random() - 0.5) * 1.1; tilt = (Math.random() - 0.5) * 0.25; glanceAt = t + 3 + Math.random() * 6; if (Math.random() < 0.4) glance = 0; }
      if (t > habitAt) { habitAt = t + 8 + Math.random() * 14; habit = Math.random() < 0.45 ? 0 : habit0; }
      let hR: ItemKind | null = null, hL: ItemKind | null = null, seat = false;
      const g = gest;
      const gi = GEST_ITEM[g];
      if (gi) { hR = gi[0]; hL = gi[1]; }
      const idleStance = () => {
        tgt.hY = glance; tgt.hZ = tilt * 0.5;
        tgt.bodyRz = Math.sin(u * 0.45) * 0.025; tgt.kL = 0.06 + Math.max(0, Math.sin(u * 0.45)) * 0.12; tgt.kR = 0.06 + Math.max(0, -Math.sin(u * 0.45)) * 0.12;
        const h = old && habit === 0 ? 1 : habit;
        if (h === 1) { tgt.aLx = tgt.aRx = 0.38; tgt.eL = tgt.eR = 0.9; tgt.aLz = 0.22; tgt.aRz = -0.22; } // hands behind the back
        else if (h === 2 && !curInfo.sex.startsWith("f") && !kid) { tgt.aLx = tgt.aRx = -0.5; tgt.eL = tgt.eR = 1.85; tgt.aLz = 0.42; tgt.aRz = -0.42; } // arms crossed
        else if (h === 3) { tgt.aLz = -0.45; tgt.aRz = 0.45; tgt.aLy = 1.1; tgt.aRy = -1.1; tgt.eL = tgt.eR = 1.25; tgt.aLx = tgt.aRx = 0.1; } // hands on hips
        else if (h === 4) { tgt.aLx = tgt.aRx = -0.3; tgt.eL = tgt.eR = 1.05; tgt.aLz = 0.3; tgt.aRz = -0.3; } // hands folded in front
      };
      const sitPose = () => { seat = true; tgt.lLx = tgt.lRx = -1.45; tgt.kL = tgt.kR = 1.45; tgt.bodyY = -0.072; tgt.lLz = -0.08; tgt.lRz = 0.08; tgt.spX = 0.05; };
      const crouch = (k = 1) => { tgt.lLx = tgt.lRx = -1.25 * k; tgt.kL = tgt.kR = 2.2 * k; tgt.bodyY = -0.068 * k; tgt.spX = 0.45 * k; };
      switch (g) {
        case "walk": case "idle": idleStance(); break;
        case "hoe": case "chop": case "pick": {
          const big = g === "hoe" ? 1.25 : 1.85, k = strike(u * (g === "hoe" ? 0.75 : 0.65));
          tgt.aRx = tgt.aLx = -0.55 - big * k; tgt.eR = tgt.eL = 0.35 + 0.35 * k; tgt.aLz = 0.32; tgt.aRz = -0.32;
          tgt.spX = 0.3 - 0.32 * k; tgt.lLx = -0.28; tgt.lRx = 0.18; tgt.kL = 0.25; tgt.hX = 0.25 - 0.15 * k;
          tgt.bodyY = -0.006 * (1 - k);
          break;
        }
        case "dig": {
          const k = Math.sin(u * 2.4);
          tgt.aRx = -0.8 - 0.4 * k; tgt.aLx = -1.0 - 0.3 * k; tgt.eR = 0.5; tgt.eL = 0.9; tgt.aLz = 0.3; tgt.aRz = -0.2;
          tgt.spX = 0.35 + 0.15 * k; tgt.kL = tgt.kR = 0.35 + 0.2 * k; tgt.bodyY = -0.012 - 0.008 * k; tgt.lLx = -0.3; tgt.lRx = 0.1; tgt.hX = 0.3;
          break;
        }
        case "sow": {
          const k = Math.sin(u * 1.9);
          tgt.aLx = -0.35; tgt.eL = 1.35; tgt.aLz = 0.25; tgt.aRx = -0.55 - 0.35 * Math.abs(k); tgt.aRz = 0.35 + 0.65 * k; tgt.eR = 0.3;
          tgt.spY = -0.25 * k; tgt.hY = -0.3 * k; tgt.hX = 0.2;
          break;
        }
        case "reap": {
          const k = Math.sin(u * 1.6);
          crouch(0.45); tgt.spX = 0.6; tgt.aRx = -0.9; tgt.aRz = -0.1 + 0.7 * k; tgt.eR = 0.4; tgt.aLx = -0.9; tgt.eL = 0.6; tgt.spY = -0.25 * k; tgt.hX = 0.3;
          break;
        }
        case "saw": {
          const k = Math.sin(u * 4.2);
          tgt.aRx = -1.05 + 0.25 * k; tgt.eR = 1.0 - 0.55 * k; tgt.aLx = -0.7; tgt.eL = 0.8; tgt.aLz = 0.2; tgt.spX = 0.3; tgt.hX = 0.35; tgt.spY = 0.06 * k;
          tgt.lLx = -0.25; tgt.lRx = 0.2;
          break;
        }
        case "hammer": case "tinker": {
          const k = strike(u * (g === "hammer" ? 1.25 : 0.9));
          tgt.aRx = -0.65 - 1.35 * k; tgt.eR = 0.55 + 0.9 * k; tgt.aRz = -0.15;
          tgt.aLx = -0.75; tgt.eL = 0.75; tgt.aLz = 0.2; tgt.spX = 0.2 + 0.06 * (1 - k); tgt.hX = 0.3; tgt.lLx = -0.15; tgt.lRx = 0.12;
          break;
        }
        case "knead": {
          const k = Math.sin(u * 2.6);
          tgt.aLx = tgt.aRx = -0.9 - 0.2 * k; tgt.eL = tgt.eR = 0.75 - 0.35 * k; tgt.aLz = 0.25; tgt.aRz = -0.25; tgt.spX = 0.24 + 0.1 * k; tgt.hX = 0.3;
          break;
        }
        case "spin": {
          tgt.aLx = -1.25; tgt.eL = 1.3; tgt.aLz = 0.15; tgt.aRx = -0.55; tgt.eR = 1.35 + 0.18 * Math.sin(u * 9); tgt.aRy = 0.2 * Math.sin(u * 4.5); tgt.hX = 0.12; tgt.hY = -0.15;
          break;
        }
        case "preach": case "sing": {
          const k = Math.sin(u * 0.9), k2 = Math.max(0, Math.sin(u * 1.7 + 1));
          tgt.aLx = tgt.aRx = -0.95 - 0.55 * k2; tgt.aLz = -0.55 - 0.35 * k; tgt.aRz = 0.55 + 0.35 * k; tgt.eL = tgt.eR = 0.45; tgt.spX = -0.06; tgt.hX = -0.12; tgt.hY = 0.3 * Math.sin(u * 0.4);
          tgt.mouthO = g === "sing" ? 0.6 + 0.3 * Math.sin(u * 3) : 0.3 + 0.3 * Math.sin(u * 9);
          if (g === "sing") { tgt.aLz *= 0.4; tgt.aRz *= 0.4; tgt.aLx = tgt.aRx = -0.25; tgt.eL = tgt.eR = 1.0; tgt.aLz = 0.25; tgt.aRz = -0.25; }
          break;
        }
        case "read": case "chalk": {
          tgt.aLx = -0.55; tgt.eL = 1.35; tgt.aLz = 0.25; tgt.aRx = -0.5; tgt.eR = 1.3 + 0.1 * Math.sin(u * 0.7); tgt.aRz = -0.2; tgt.hX = 0.38; tgt.hY = -0.08;
          if (g === "chalk") { tgt.eR = 1.45 + 0.12 * Math.sin(u * 6); tgt.aRy = 0.15 * Math.sin(u * 3); }
          break;
        }
        case "gather": {
          const k = Math.sin(u * 1.7);
          crouch(0.7); tgt.aRx = -0.9 - 0.25 * k; tgt.eR = 0.3; tgt.aLx = -0.6; tgt.eL = 1.1; tgt.hX = 0.4; tgt.spY = 0.12 * k;
          break;
        }
        case "milk": { sitPose(); tgt.aLx = tgt.aRx = -1.0; tgt.eL = 0.5 + 0.3 * Math.sin(u * 6); tgt.eR = 0.5 - 0.3 * Math.sin(u * 6); tgt.spX = 0.35; tgt.hX = 0.2; break; }
        case "count": case "trade": {
          tgt.aRx = -0.65; tgt.eR = 1.25; tgt.aLx = -0.6; tgt.eL = 1.2; tgt.aLz = 0.25; tgt.aRz = -0.2; tgt.hX = 0.32;
          if (g === "trade") { tgt.aRx = -1.05 - 0.15 * Math.sin(u * 1.3); tgt.eR = 0.5; tgt.hX = 0; tgt.hY = glance * 0.5; tgt.smile = Math.max(tgt.smile, 0.5); tgt.mouthO = 0.2 + 0.2 * Math.sin(u * 8); }
          else tgt.eR = 1.25 + 0.1 * Math.sin(u * 5);
          break;
        }
        case "wipe": { tgt.aLx = -0.6; tgt.eL = 1.3; tgt.aRx = -0.6 + 0.12 * Math.sin(u * 5); tgt.eR = 1.35 + 0.15 * Math.cos(u * 5); tgt.aRz = -0.15; tgt.hX = 0.28; break; }
        case "bow": { tgt.aLx = -1.5; tgt.aLz = -0.05; tgt.eL = 0.05; tgt.aRx = -1.45; tgt.eR = 2.0 + 0.2 * Math.sin(u * 0.8); tgt.aRz = -0.2; tgt.spY = 0.35; tgt.hY = -0.35; tgt.lLx = -0.25; tgt.lRx = 0.2; break; }
        case "lantern": { idleStance(); tgt.aRx = -1.1; tgt.eR = 0.55; tgt.aRz = -0.1; tgt.hY = Math.sin(u * 0.5) * 0.6; break; }
        case "water": { idleStance(); tgt.aRx = -0.1; tgt.aRz = -0.15; tgt.eR = 0.1; tgt.spZ = -0.06; break; }
        case "lookout": { idleStance(); tgt.aRx = -2.05; tgt.eR = 2.15; tgt.aRz = 0.35; tgt.hY = Math.sin(u * 0.45) * 0.55; tgt.hX = -0.1; tgt.spX = 0.02; break; }
        case "talk": {
          const speaking = !!st.say;
          idleStance();
          if (speaking) {
            const g1 = Math.max(0, Math.sin(u * 1.9)), g2 = Math.sin(u * 1.13 + 1), g3 = Math.max(0, Math.sin(u * 1.4 + 2.5));
            tgt.aRx = -0.35 - 0.6 * g1; tgt.eR = 0.8 + 0.7 * g1; tgt.aRz = -0.1 + 0.25 * g2; tgt.aRy = -0.3 * g1;
            if (habit !== 2) { tgt.aLx = -0.2 - 0.5 * g3; tgt.eL = 0.5 + 0.8 * g3; tgt.aLz = 0.1 - 0.2 * g2; tgt.aLy = 0.3 * g3; }
            tgt.hX = Math.sin(u * 2.7) * 0.07; tgt.hY = glance * 0.3; tgt.mouthO = 0.25 + 0.35 * Math.max(0, Math.sin(u * 11)) * Math.max(0, Math.sin(u * 2.3));
            if (st.shown === "anger") { tgt.aRx = -0.9 - 0.5 * strike(u * 1.2); tgt.eR = 1.6; tgt.spX = 0.08; }
            if (st.shown === "joy") { tgt.aLz = -0.4 * g3; tgt.aRz = 0.4 * g1; }
          } else { tgt.hX = Math.max(0, Math.sin(u * 1.6)) * 0.1; tgt.hZ = 0.1 + tilt * 0.4; }
          break;
        }
        case "drink": case "eat": {
          const sip = ss(0.45, 0.65, Math.sin(u * (g === "eat" ? 1.3 : 0.9)));
          tgt.aRx = -0.55 - 0.45 * sip; tgt.eR = 1.35 + 0.85 * sip; tgt.aRz = -0.1 + 0.25 * sip; tgt.hX = -0.18 * sip + 0.05; idleStance(); tgt.hY *= 0.3;
          tgt.aRx = -0.55 - 0.45 * sip; tgt.eR = 1.35 + 0.85 * sip;
          break;
        }
        case "pray": {
          tgt.lLx = tgt.lRx = -0.05; tgt.kL = tgt.kR = 1.6; tgt.bodyY = -0.06; tgt.aLx = tgt.aRx = -0.65; tgt.eL = tgt.eR = 1.55; tgt.aLz = 0.42; tgt.aRz = -0.42;
          tgt.hX = 0.32; tgt.eyes = 0.1; tgt.spX = 0.08; tgt.mouthO = 0.1 * Math.max(0, Math.sin(u * 5));
          break;
        }
        case "mourn": { tgt.hX = 0.5; tgt.spX = 0.22; tgt.aLx = tgt.aRx = -0.3; tgt.eL = tgt.eR = 1.0; tgt.aLz = 0.3; tgt.aRz = -0.3; tgt.smile = -0.8; tgt.brow = -0.4; tgt.eyes = 0.55; break; }
        case "sleep": { sitPose(); tgt.hX = 0.45; tgt.eyes = 0.06; tgt.smile = 0; tgt.aLx = tgt.aRx = -0.4; tgt.eL = tgt.eR = 0.6; break; }
        case "dance": {
          const k = Math.sin(u * 5.2), hop = Math.abs(Math.sin(u * 5.2));
          tgt.bodyY = 0.018 * hop; tgt.bodyRy = Math.sin(u * 0.9) * 1.2; tgt.lLx = -0.45 * Math.max(0, k); tgt.lRx = -0.45 * Math.max(0, -k); tgt.kL = 0.6 * Math.max(0, k); tgt.kR = 0.6 * Math.max(0, -k);
          tgt.aLz = -1.1 - 0.25 * k; tgt.aRz = 1.1 - 0.25 * k; tgt.eL = tgt.eR = 0.4; tgt.aLx = tgt.aRx = -0.3; tgt.spZ = 0.08 * k; tgt.hZ = -0.1 * k;
          tgt.smile = Math.max(tgt.smile, 0.9); tgt.eyes = Math.min(tgt.eyes, 0.75);
          break;
        }
        case "clap": {
          idleStance(); const k = Math.sin(u * 10);
          tgt.aLx = tgt.aRx = -0.95; tgt.eL = tgt.eR = 1.25; tgt.aLz = 0.32 + 0.18 * k; tgt.aRz = -0.32 - 0.18 * k; tgt.bodyY = 0.006 * Math.abs(Math.sin(u * 5)); tgt.smile = Math.max(tgt.smile, 0.8);
          break;
        }
        case "fiddle": {
          tgt.aLx = -1.35; tgt.aLz = -0.25; tgt.eL = 1.95; tgt.aRx = -0.95; tgt.eR = 1.0 + 0.55 * Math.sin(u * 4); tgt.aRz = 0.25 + 0.2 * Math.sin(u * 4); tgt.hZ = -0.3; tgt.hX = 0.1;
          tgt.bodyRz = 0.05 * Math.sin(u * 2.6); tgt.eyes = 0.5; tgt.smile = 0.6;
          break;
        }
        case "flute": { tgt.aLx = tgt.aRx = -1.25; tgt.eL = tgt.eR = 2.05; tgt.aLz = 0.35; tgt.aRz = -0.55; tgt.hX = -0.05; tgt.bodyRz = 0.04 * Math.sin(u * 2.2); tgt.spX = -0.04 * Math.sin(u * 1.1); break; }
        case "drum": { sitPose(); const k = Math.sin(u * 9); tgt.aLx = -0.75 - 0.3 * k; tgt.aRx = -0.75 + 0.3 * k; tgt.eL = tgt.eR = 1.2; tgt.aLz = 0.25; tgt.aRz = -0.25; tgt.hX = 0.25; tgt.hY = 0.2 * Math.sin(u * 1.3); break; }
        case "bowl": {
          const f2 = Math.min(1, (t % BOWL.cycle) / BOWL.swing); // the alley (freizeit3d.ts) rolls the ball on the same clock
          const back = ss(0.3, 0.5, f2) * (1 - ss(0.5, 0.62, f2)), fwd = ss(0.5, 0.62, f2) * (1 - ss(0.8, 1, f2)), lunge = ss(0.45, 0.6, f2) * (1 - ss(0.82, 1, f2));
          tgt.aRx = -0.65 + 1.4 * back - 1.0 * fwd; tgt.eR = 1.2 * (1 - back - fwd) + 0.1; tgt.aRz = -0.05;
          tgt.aLx = -0.4 - 0.5 * lunge; tgt.aLz = -0.35 * lunge; tgt.eL = 0.5;
          tgt.lLx = -0.75 * lunge; tgt.kL = 0.7 * lunge; tgt.lRx = 0.35 * lunge; tgt.kR = 0.25 * lunge; tgt.bodyY = -0.03 * lunge; tgt.spX = 0.35 * lunge; tgt.hX = -0.1 * fwd;
          if (f2 > 0.62) hR = null;
          break;
        }
        case "setpins": crouch(0.6); tgt.aRx = tgt.aLx = -0.9; tgt.eR = tgt.eL = 0.4; break;
        case "play": {
          const k = Math.sin(u * 7), hop = Math.abs(Math.sin(u * 3.5));
          tgt.bodyY = 0.028 * hop; tgt.kL = tgt.kR = 0.4 * (1 - hop); tgt.aLx = -1.6 + 0.9 * k; tgt.aRx = -1.6 - 0.9 * k; tgt.aLz = -0.4; tgt.aRz = 0.4; tgt.eL = tgt.eR = 0.5;
          tgt.bodyRy = Math.sin(u * 1.3) * 0.8; tgt.smile = Math.max(tgt.smile, 1); tgt.mouthO = 0.5; tgt.eyes = Math.min(tgt.eyes, 0.7);
          break;
        }
        case "skip": {
          const f2 = fract(t * ROPE.rate), air = Math.sin(Math.PI * f2);
          tgt.bodyY = 0.04 * air; tgt.kL = tgt.kR = 0.15 + 0.5 * (1 - air) * (1 - air); tgt.lLx = tgt.lRx = -0.2 * air;
          tgt.aLz = -0.55; tgt.aRz = 0.55; tgt.aLx = tgt.aRx = -0.3 + 0.5 * Math.cos(f2 * Math.PI * 2); tgt.eL = tgt.eR = 0.7; tgt.smile = Math.max(tgt.smile, 0.9);
          break;
        }
        case "swing": { // sits on the board and holds the ropes; the body follows the seat below
          tgt.lLx = tgt.lRx = -1.45; tgt.kL = tgt.kR = 1.1 - 0.7 * Math.cos(t * SWING.w); tgt.aLx = tgt.aRx = -1.0; tgt.eL = tgt.eR = 1.5; tgt.aLz = -0.3; tgt.aRz = 0.3;
          tgt.spX = -0.1; tgt.smile = 1; tgt.mouthO = 0.35; tgt.eyes = Math.min(tgt.eyes, 0.75);
          break;
        }
        case "marbles": { crouch(0.95); tgt.spX = 0.6; tgt.aRx = -0.85; tgt.eR = 0.3 + 0.5 * strike(u * 0.8); tgt.aLx = -0.5; tgt.eL = 0.6; tgt.hX = 0.45; break; }
        case "hide": { crouch(1); tgt.spX = 0.7; tgt.aLx = tgt.aRx = -1.6; tgt.eL = tgt.eR = 2.3; tgt.aLz = 0.4; tgt.aRz = -0.4; tgt.hX = 0.3; tgt.hY = Math.sin(u * 0.7) * 0.4; break; }
        case "fish": { sitPose(); tgt.aRx = -0.95 + 0.06 * Math.sin(u * 0.6) - (fract(u * 0.13) < 0.06 ? 0.35 : 0); tgt.eR = 0.55; tgt.aLx = -0.5; tgt.eL = 1.2; tgt.hX = 0.12; break; }
        case "sit": {
          sitPose();
          if (st.activity === "talking" && st.say) { const g1 = Math.max(0, Math.sin(u * 1.9)); tgt.aRx = -0.4 - 0.5 * g1; tgt.eR = 0.9 + 0.6 * g1; tgt.mouthO = 0.3 * Math.max(0, Math.sin(u * 11)); }
          else { tgt.aLx = tgt.aRx = -0.45; tgt.eL = tgt.eR = 0.9; tgt.aLz = 0.15; tgt.aRz = -0.15; }
          tgt.hY = glance; break;
        }
        case "juggle": {
          tgt.aLx = -0.85 - 0.35 * Math.sin(u * 6); tgt.aRx = -0.85 + 0.35 * Math.sin(u * 6); tgt.eL = tgt.eR = 1.2; tgt.aLz = 0.15; tgt.aRz = -0.15; tgt.hX = -0.35; tgt.smile = 0.8;
          break;
        }
        case "stargaze": { idleStance(); tgt.hX = -0.55; tgt.aLx = -0.95; tgt.eL = 0.9; tgt.spX = -0.08; tgt.hY = Math.sin(u * 0.3) * 0.4; break; }
      }
      // emotion body language on calm stances
      if (g === "idle" || g === "walk" || g === "talk") {
        const e = st.shown, ki = Math.min(1, st.intensity + 0.2);
        if (e === "sadness" || e === "grief") { tgt.spX += 0.14 * ki; tgt.hX += 0.28 * ki; }
        else if (e === "shame") { tgt.hX += 0.35 * ki; tgt.hY += 0.3 * ki; }
        else if (e === "anger") { tgt.spX += 0.06; tgt.aLz -= 0.12 * ki; tgt.aRz += 0.12 * ki; if (!st.moving && g !== "talk") { tgt.eL = tgt.eR = Math.max(tgt.eL, 0.5); } }
        else if (e === "fear") { tgt.spX += 0.08; tgt.aLz += 0.2; tgt.aRz -= 0.2; tgt.eL = tgt.eR = 1.2; tgt.hX += 0.1; }
        else if (e === "joy" && !st.moving) tgt.bodyY += 0.006 * Math.max(0, Math.sin(u * 5)) * ki;
        else if (e === "curious") { tgt.hZ += 0.15; tgt.spX += 0.05; }
        else if (e === "love") { tgt.hZ -= 0.12; }
      }
      if (!seat && !st.moving && gest !== "walk") seat = SEATED.has(g);
      // walking: tool of the trade over the shoulder / in hand; elders with a cane
      if (st.moving) {
        hR = JOB_TOOL[curInfo.job] ?? null; hL = null;
        if (STROLL_RE.test(st.intent)) { tgt.aLx = tgt.aRx = 0.38; tgt.eL = tgt.eR = 0.9; tgt.aLz = 0.22; tgt.aRz = -0.22; }
      }
      if (isElder) hL = hL ?? "cane";
      // carrying: both arms busy
      const carrying = st.carrying && !HAND_CART.has(st.id) /* [Transport] */ ? st.carrying : undefined;
      if (carrying) {
        hR = null; if (hL !== "cane") hL = null;
        if (carrying === "wood" || carrying === "flour" || carrying === "charcoal") { tgt.aRx = -2.5; tgt.eR = 1.6; tgt.aRz = 0.12; tgt.spZ = -0.06; }
        else if (carrying === "herbs" || carrying === "bread") { tgt.aLx = -0.25; tgt.eL = 1.5; tgt.aLz = 0.1; }
        else if (carrying === "coins") hR = "coins";
        else { tgt.aLx = tgt.aRx = -0.85; tgt.eL = tgt.eR = 0.9; tgt.aLz = 0.32; tgt.aRz = -0.32; }
      }
      // smooth everything (eyes snap faster)
      const kk = 13;
      for (const key of PKEYS) pose[key] = damp(pose[key], tgt[key], key === "eyes" ? 40 : kk, dt);

      // ---------------- walk cycle on top
      const w = walkAmt, A = (kid ? 1.15 : old ? 0.6 : 1) * (run ? 1.3 : 1);
      const swing = robe ? 0.35 : 1;
      const lLx = pose.lLx * (1 - w) - 0.5 * A * s * w * swing, lRx = pose.lRx * (1 - w) + 0.5 * A * s * w * swing;
      const kL = pose.kL * (1 - w) + w * A * (0.08 + 0.8 * Math.max(0, c)) * swing, kR = pose.kR * (1 - w) + w * A * (0.08 + 0.8 * Math.max(0, -c)) * swing;
      const armFree = !carrying && g !== "lantern";
      let aLx = pose.aLx, aRx = pose.aRx, eL = pose.eL, eR = pose.eR;
      if (w > 0.01) {
        const aw = (run ? 0.9 : 0.42) * A * w;
        if (armFree && !(hL === "cane")) { aLx += aw * s; eL += w * (0.15 + 0.3 * Math.max(0, -s)) * (run ? 2.5 : 1); }
        if (armFree && !hR) { aRx -= aw * s; eR += w * (0.15 + 0.3 * Math.max(0, s)) * (run ? 2.5 : 1); }
        else if (hR && armFree) { aRx = aRx * (1 - w) + w * -0.35; eR = eR * (1 - w) + w * 0.9; }
        if (hL === "cane") { aLx = aLx * (1 - w) + w * (-0.45 + 0.12 * s); eL = eL * (1 - w) + w * 0.4; }
      }
      const bob = w * A * 0.011 * c * c * (run ? 2.2 : 1);
      // ---------------- apply
      turn.rotation.y = yaw + pose.bodyRy;
      body.position.y = (pose.bodyY + bob) * F.scale;
      if (g === "swing") { // on the clock of the swings (freizeit3d.ts): the hip sits on the board, the body leans with the ropes
        const a = swingAngle(t, Math.floor(st.x) & 1), L = SWING.bar - SWING.seat, rs = Math.max(0.2, root.scale.x), fz = Math.cos(yaw) < 0 ? -1 : 1, hip = F.hip * F.scale, tilt = -a * fz;
        const y = (SWING.bar - L * Math.cos(a) + 0.02) / rs, z = L * Math.sin(a) * fz / rs;
        body.position.set(0, y - hip * Math.cos(tilt), z - hip * Math.sin(tilt)); pose.bodyRx = tilt;
      } else body.position.z = 0;
      body.rotation.set(pose.bodyRx, w * 0.09 * A * s, pose.bodyRz - w * 0.035 * c);
      upper.rotation.set(pose.spX + w * (run ? 0.2 : 0.05), pose.spY - w * 0.13 * A * s, pose.spZ);
      const breathe = Math.sin(t * 2.2 + seed * 6) * 0.008 * (1 - w);
      upper.scale.set(1, 1 + breathe, 1 + breathe * 0.6);
      headP.rotation.set(pose.hX - w * 0.04, pose.hY * (1 - w * 0.6), pose.hZ + w * 0.025 * c);
      B.armL.rotation.set(aLx, pose.aLy, pose.aLz); B.foreL.rotation.x = -eL;
      B.armR.rotation.set(aRx, pose.aRy, pose.aRz); B.foreR.rotation.x = -eR;
      B.legL.rotation.set(lLx, 0, pose.lLz); B.shinL.rotation.x = kL;
      B.legR.rotation.set(lRx, 0, pose.lRz); B.shinR.rotation.x = kR;
      // face bones
      B.eyes.scale.set(1, Math.max(0.05, pose.eyes), 1);
      const sm = pose.smile, mo = pose.mouthO;
      B.mouth.rotation.z = sm < 0 ? Math.PI : 0;
      B.mouth.scale.set(1 - Math.abs(sm) * 0.15 - mo * 0.25, 0.25 + Math.abs(sm) * 0.75 + mo * 1.2, 1);
      B.mouth.position.y = mouthY0 + (sm < 0 ? -0.004 : 0) - mo * 0.002;
      B.browL.rotation.z = -pose.brow; B.browR.rotation.z = pose.brow;
      B.browL.position.y = B.browR.position.y = browY0 + pose.browUp;

      // ---------------- items (instanced, placed from the bone matrices)
      if (batch) {
        if (!root.visible) { if (rec.itemsShown) { rec.itemsShown = false; for (const it of rec.items.values()) batch.items.hide(it.kind, it.idx); } return; }
        setItem("R", hR); setItem("L", hL); setItem("S", seat ? "bench" : null);
        const ck = carrying ?? "";
        if (ck !== carryKey) {
          carryKey = ck;
          const y0 = F.shoulderY;
          if (ck === "wood") carryM.compose(_v.set(0.075, y0 + 0.025, -0.01), _q.setFromEuler(_e.set(0, 0.25, 0.1)), _s.set(1, 1, 1));
          else if (ck === "flour" || ck === "charcoal") carryM.compose(_v.set(0.06, y0 + 0.04, -0.02), _q.setFromEuler(_e.set(0, Math.PI / 2, 0.3)), _s.set(0.85, 0.85, 0.85));
          else if (ck === "herbs" || ck === "bread") carryM.compose(_v.set(-0.075, y0 - 0.12, 0.08), _q.identity(), _s.set(1, 1, 1));
          else carryM.compose(_v.set(0, y0 - 0.07, 0.085), _q.identity(), _s.set(1, 1, 1));
        }
        setItem("C", ck && ck !== "coins" ? (ck === "flour" ? "sack" : ck === "herbs" ? "basket" : ck) as ItemKind : null);
        root.updateMatrixWorld(true);
        placeItems((F.hip - 0.098) * F.scale);
      }
    },
    setHighlight(on: boolean) {
      highlighted = on;
      rec.hi = on ? 1 : 0;
      if (solo) solo.material = on ? hi : mat;
      ring.visible = on;
    },
    dispose() {
      fx?.dispose(); // [Angel/Demon]
      batch?.remove(rec);
      if (solo) { solo.removeFromParent(); solo.skeleton.dispose(); }
      for (const g of rec.geo) g.dispose();
      ring.geometry.dispose();
    },
  };
  setInfo(info);
  return model;
}
