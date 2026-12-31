// [Residents] Animals: cheap instanced critters with a vertex-shader gait (legs, head, tail, wings swing on the GPU;
// the CPU only moves one matrix per animal).
//  • dogs that follow their owner through the village (and wait at the door while the owner is inside)
//  • cats dozing on doorsteps and walls, now and then strolling a few steps
//  • horses tied at the inn, pigs and geese around the farms
//  • bird flocks crossing the valley at dawn and dusk
//  • the kit (ox, horse, carter) is also used by transport3d.ts for the carts (turning wheels stay there)
// Chickens, sheep, cows, ducks and circling birds live in village-detail.ts ([Visuals]).
import * as THREE from "three";
import { clearOf } from "./village-detail.ts"; // [Birds]
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Building, CompanionPet, Season } from "../../shared/protocol.ts";
import type { AgentView } from "../state.ts";
import { quality } from "./quality.ts";
import { Vogelzug, place } from "./vogelzug.ts";
import { Nav, PERSON_RADIUS, WALK_MARGIN, separate, walkTo, type Body, type PersonCircle, type Vec2 } from "./nav.ts";

// ---------------------------------------------------------------- geometry kit
/** part: geometry, colour, placement, animation code (0 body, 1–4 legs FL FR BL BR, 5 head, 6 tail, 7/8 wings L/R), pivot y, pivot z */
type APart = [THREE.BufferGeometry, number, THREE.Matrix4?, number?, number?, number?];
const M = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
const sph = (r: number, w = 9, h = 7) => new THREE.SphereGeometry(r, w, h);
const cap = (r: number, l: number, s = 7) => new THREE.CapsuleGeometry(r, l, 2, s);
const cyl = (a: number, b: number, h: number, s = 7) => new THREE.CylinderGeometry(a, b, h, s);
const tc = new THREE.Color();
function build(parts: APart[]): THREE.BufferGeometry {
  const gs = parts.map(([g0, col, m, code = 0, py = 0, pz = 0]) => {
    const g = g0.index ? g0.toNonIndexed() : g0;
    if (g !== g0) g0.dispose();
    if (m) g.applyMatrix4(m);
    for (const n of Object.keys(g.attributes)) if (n !== "position" && n !== "normal") g.deleteAttribute(n);
    const n = g.getAttribute("position").count;
    tc.set(col);
    const c = new Float32Array(n * 3), a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { c[i * 3] = tc.r; c[i * 3 + 1] = tc.g; c[i * 3 + 2] = tc.b; a[i * 3] = code; a[i * 3 + 1] = py; a[i * 3 + 2] = pz; }
    g.setAttribute("color", new THREE.BufferAttribute(c, 3));
    g.setAttribute("aLeg", new THREE.BufferAttribute(a, 3));
    return g;
  });
  const out = mergeGeometries(gs, false)!;
  for (const g of gs) g.dispose();
  out.computeBoundingSphere();
  return out;
}
const legs = (xs: number, zf: number, zb: number, h: number, r: number, col: number, hoof: number, top = h, py = h): APart[] =>
  ([[-xs, zf, 1], [xs, zf, 2], [-xs, zb, 3], [xs, zb, 4]] as const).flatMap(([x, z, code]) => [
    [cyl(r, r * 0.85, top, 6), col, M(x, top / 2, z), code, py, z] as APart,
    [cyl(r * 0.95, r * 1.05, h * 0.12, 6), hoof, M(x, h * 0.06, z), code, py, z] as APart,
  ]);

/** forward = +z, feet on y = 0 (sizes in tiles; a villager is ≈ 0.6 tall) */
export const KIT = {
  horse(): THREE.BufferGeometry {
    // neck and head lean forward (+z): withers → poll → muzzle; all of it turns around the withers when the horse grazes
    const c = 0xffffff, mane = 0x3a2a20, hoof = 0x2a2420, H = 0.3, py = H + 0.15, pz = 0.17, HEAD = [5, py, pz] as const;
    return build([
      [cap(0.112, 0.27, 12), c, M(0, H + 0.11, 0, Math.PI / 2)], [sph(0.122, 12, 9), c, M(0, H + 0.125, -0.15, 0, 0, 0, 0.95, 1, 1.05)], [sph(0.112, 12, 9), c, M(0, H + 0.11, 0.15, 0, 0, 0, 0.92, 1.05, 1)],
      [cyl(0.05, 0.09, 0.27, 10), c, M(0, H + 0.25, 0.245, 0.6), ...HEAD], [sph(0.056, 10, 8), c, M(0, H + 0.365, 0.325), ...HEAD],
      [cyl(0.034, 0.053, 0.17, 9), c, M(0, H + 0.315, 0.395, 2.2), ...HEAD], [sph(0.038, 9, 7), 0xd8c8b8, M(0, H + 0.262, 0.465, 0, 0, 0, 0.95, 0.9, 1), ...HEAD],
      [new THREE.ConeGeometry(0.018, 0.06, 5), c, M(-0.03, H + 0.435, 0.305, -0.1, 0, 0.15), ...HEAD], [new THREE.ConeGeometry(0.018, 0.06, 5), c, M(0.03, H + 0.435, 0.305, -0.1, 0, -0.15), ...HEAD],
      [new THREE.BoxGeometry(0.026, 0.27, 0.05), mane, M(0, H + 0.295, 0.19, 0.6), ...HEAD], [new THREE.BoxGeometry(0.03, 0.03, 0.07), mane, M(0, H + 0.41, 0.35, 0.6), ...HEAD],
      [cap(0.028, 0.2, 7), mane, M(0, H + 0.03, -0.3, 0.25), 6, H + 0.17, -0.25],
      [sph(0.012, 6, 5), 0x1a1410, M(-0.045, H + 0.36, 0.365), ...HEAD], [sph(0.012, 6, 5), 0x1a1410, M(0.045, H + 0.36, 0.365), ...HEAD],
      ...legs(0.065, 0.18, -0.19, H, 0.027, c, hoof, H + 0.08, H + 0.05),
    ]);
  },
  ox(): THREE.BufferGeometry {
    // neck, head and horns turn together around the withers
    const c = 0xffffff, dark = 0x3a2a1e, horn = 0xe8dcc0, nose = 0xc8a088, H = 0.26, HEAD = [5, H + 0.2, 0.26] as const;
    return build([
      [cap(0.165, 0.3, 12), c, M(0, H + 0.15, 0, Math.PI / 2)], [sph(0.17, 12, 9), c, M(0, H + 0.16, -0.18, 0, 0, 0, 0.95, 1, 0.95)], [sph(0.168, 12, 9), c, M(0, H + 0.18, 0.19, 0, 0, 0, 0.95, 1.08, 0.9)],
      [cyl(0.08, 0.13, 0.24, 10), c, M(0, H + 0.2, 0.36, 1.25), ...HEAD], [sph(0.06, 8, 6), c, M(0, H + 0.1, 0.35, 0.4, 0, 0, 0.45, 1, 1.6), ...HEAD],
      [sph(0.08, 10, 7), c, M(0, H + 0.235, 0.485, 0, 0, 0, 0.98, 0.95, 1), ...HEAD], [cyl(0.052, 0.074, 0.17, 9), c, M(0, H + 0.185, 0.555, 2.15), ...HEAD], [sph(0.056, 9, 7), nose, M(0, H + 0.14, 0.63, 0, 0, 0, 1.08, 0.85, 0.75), ...HEAD],
      ...[-1, 1].flatMap((s): Parameters<typeof build>[0] => [
        [sph(0.013, 6, 5), 0x1a1410, M(s * 0.068, H + 0.24, 0.53), ...HEAD], [sph(0.034, 6, 5), c, M(s * 0.115, H + 0.225, 0.465, 0, 0, s * -0.3, 1.5, 0.5, 0.8), ...HEAD],
        [cyl(0.014, 0.02, 0.1, 6), horn, M(s * 0.09, H + 0.305, 0.47, 0, 0, s * -1.15), ...HEAD], [new THREE.ConeGeometry(0.014, 0.09, 6), horn, M(s * 0.14, H + 0.36, 0.475, 0.1, 0, s * -0.15), ...HEAD],
      ]),
      [new THREE.BoxGeometry(0.46, 0.05, 0.05), 0x5e3f27, M(0, H + 0.36, 0.29)], // yoke
      [cap(0.015, 0.2, 5), dark, M(0, H + 0.06, -0.35, 0.12), 6, H + 0.2, -0.33],
      ...legs(0.095, 0.2, -0.2, H, 0.04, c, dark, H + 0.1, H + 0.06),
    ]);
  },
  dog(): THREE.BufferGeometry {
    const c = 0xffffff, H = 0.09;
    return build([
      [cap(0.045, 0.11, 8), c, M(0, H + 0.04, 0, Math.PI / 2)],
      [sph(0.045, 8, 6), c, M(0, H + 0.1, 0.11), 5, H + 0.07, 0.08],
      [cap(0.022, 0.03, 6), c, M(0, H + 0.085, 0.16, Math.PI / 2), 5, H + 0.07, 0.08],
      [sph(0.011, 5, 4), 0x1a1414, M(0, H + 0.09, 0.193), 5, H + 0.07, 0.08],
      [sph(0.02, 5, 4), 0x6a5040, M(-0.035, H + 0.13, 0.1, 0, 0, 0.5, 0.6, 1.3, 0.8), 5, H + 0.07, 0.08], [sph(0.02, 5, 4), 0x6a5040, M(0.035, H + 0.13, 0.1, 0, 0, -0.5, 0.6, 1.3, 0.8), 5, H + 0.07, 0.08],
      [cap(0.009, 0.07, 4), c, M(0, H + 0.08, -0.1, -0.8), 6, H + 0.06, -0.08],
      ...legs(0.03, 0.065, -0.06, H, 0.012, c, c, H + 0.04, H + 0.025),
    ]);
  },
  cat(): THREE.BufferGeometry {
    const c = 0xffffff, H = 0.05;
    return build([
      [sph(0.045, 8, 6), c, M(0, H + 0.035, -0.01, 0, 0, 0, 0.8, 0.9, 1.2)], // sitting body
      [sph(0.032, 8, 6), c, M(0, H + 0.09, 0.03), 5, H + 0.07, 0.02],
      [new THREE.ConeGeometry(0.012, 0.025, 4), c, M(-0.017, H + 0.12, 0.03), 5, H + 0.07, 0.02], [new THREE.ConeGeometry(0.012, 0.025, 4), c, M(0.017, H + 0.12, 0.03), 5, H + 0.07, 0.02],
      [sph(0.006, 4, 3), 0x8ac040, M(-0.012, H + 0.095, 0.058), 5, H + 0.07, 0.02], [sph(0.006, 4, 3), 0x8ac040, M(0.012, H + 0.095, 0.058), 5, H + 0.07, 0.02],
      [cap(0.008, 0.08, 4), c, M(0, H + 0.018, -0.077, -1.82), 6, H + 0.03, -0.03],
      ...legs(0.02, 0.02, -0.03, H, 0.009, c, c, H + 0.04, H + 0.025),
    ]);
  },
  pig(): THREE.BufferGeometry {
    const c = 0xf0b0a8, H = 0.07;
    return build([
      [cap(0.07, 0.12, 9), c, M(0, H + 0.06, 0, Math.PI / 2)],
      [sph(0.055, 8, 6), c, M(0, H + 0.07, 0.12), 5, H + 0.06, 0.1],
      [cyl(0.025, 0.028, 0.03, 8), 0xe89a90, M(0, H + 0.06, 0.18, Math.PI / 2), 5, H + 0.06, 0.1],
      [new THREE.ConeGeometry(0.02, 0.035, 4), c, M(-0.03, H + 0.12, 0.11, 0.4), 5, H + 0.06, 0.1], [new THREE.ConeGeometry(0.02, 0.035, 4), c, M(0.03, H + 0.12, 0.11, 0.4), 5, H + 0.06, 0.1],
      [new THREE.TorusGeometry(0.012, 0.004, 4, 8), c, M(0, H + 0.09, -0.12), 6, H + 0.09, -0.12],
      ...legs(0.04, 0.06, -0.06, H, 0.016, c, 0x5a3a30, H + 0.05, H + 0.035),
    ]);
  },
  goose(): THREE.BufferGeometry {
    const c = 0xffffff, H = 0.05;
    return build([
      [sph(0.05, 8, 6), c, M(0, H + 0.04, 0, 0, 0, 0, 0.85, 0.8, 1.3)],
      [cap(0.014, 0.07, 5), c, M(0, H + 0.09, 0.045, 0.25), 5, H + 0.04, 0.04],
      [sph(0.022, 6, 5), c, M(0, H + 0.15, 0.065), 5, H + 0.04, 0.04],
      [new THREE.ConeGeometry(0.009, 0.03, 4), 0xe8902a, M(0, H + 0.145, 0.095, Math.PI / 2), 5, H + 0.04, 0.04],
      [cyl(0.004, 0.004, H + 0.035, 3), 0xe8902a, M(-0.02, (H + 0.035) / 2, 0), 1, H + 0.02, 0], [cyl(0.004, 0.004, H + 0.035, 3), 0xe8902a, M(0.02, (H + 0.035) / 2, 0), 2, H + 0.02, 0],
      [new THREE.ConeGeometry(0.02, 0.04, 4), c, M(0, H + 0.06, -0.06, -1.2), 6, H + 0.05, -0.04],
    ]);
  },
  bird(): THREE.BufferGeometry {
    const c = 0x2a2622;
    const wing = (s: number) => new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0.04, s * 0.16, 0, -0.02, 0, 0, -0.03], 3)).toNonIndexed();
    const wl = wing(-1), wr = wing(1);
    wl.computeVertexNormals(); wr.computeVertexNormals();
    return build([[sph(0.018, 5, 4), c, M(0, 0, 0, 0, 0, 0, 0.8, 0.7, 2)], [wl, c, undefined, 7, 0, 0], [wr, c, undefined, 8, 0, 0]]);
  },
  // [Wild] animals of the woods (wild3d.ts)
  deer(): THREE.BufferGeometry {
    const c = 0xffffff, dark = 0x3a2a20, H = 0.2, horn = 0xb09870;
    const horns = ([-1, 1] as const).flatMap((s): APart[] => [[cyl(0.005, 0.008, 0.12, 4), horn, M(s * 0.03, H + 0.35, 0.18, -0.3, 0, -s * 0.45), 5, H + 0.12, 0.13], [cyl(0.003, 0.005, 0.06, 4), horn, M(s * 0.055, H + 0.37, 0.2, 0.6, 0, -s * 0.2), 5, H + 0.12, 0.13]]);
    return build([
      [cap(0.065, 0.19, 9), c, M(0, H + 0.06, 0, Math.PI / 2)],
      [cap(0.035, 0.11, 7), c, M(0, H + 0.17, 0.15, 0.45), 5, H + 0.12, 0.13],
      [cap(0.03, 0.05, 7), c, M(0, H + 0.26, 0.21, Math.PI / 2 - 0.25), 5, H + 0.12, 0.13], [sph(0.014, 5, 4), 0x1a1410, M(0, H + 0.25, 0.265), 5, H + 0.12, 0.13],
      [sph(0.02, 5, 4), c, M(-0.045, H + 0.29, 0.17, 0, 0, 0.9, 0.5, 1.5, 0.7), 5, H + 0.12, 0.13], [sph(0.02, 5, 4), c, M(0.045, H + 0.29, 0.17, 0, 0, -0.9, 0.5, 1.5, 0.7), 5, H + 0.12, 0.13], ...horns,
      [sph(0.03, 6, 5), 0xf4ece0, M(0, H + 0.08, -0.155, 0, 0, 0, 0.9, 1.1, 0.6), 6, H + 0.08, -0.13],
      ...legs(0.04, 0.1, -0.1, H, 0.013, c, dark, H + 0.05, H + 0.03),
    ]);
  },
  boar(): THREE.BufferGeometry {
    const c = 0xffffff, H = 0.08;
    return build([
      [cap(0.085, 0.13, 9), c, M(0, H + 0.075, -0.01, Math.PI / 2)], [sph(0.09, 8, 6), c, M(0, H + 0.1, 0.06, 0, 0, 0, 0.85, 1.05, 1)],
      [cap(0.045, 0.07, 7), c, M(0, H + 0.06, 0.18, Math.PI / 2 + 0.35), 5, H + 0.08, 0.1], [cyl(0.022, 0.026, 0.025, 7), 0x6a5048, M(0, H + 0.025, 0.25, Math.PI / 2 + 0.35), 5, H + 0.08, 0.1],
      [new THREE.ConeGeometry(0.007, 0.035, 4), 0xf0e8d0, M(-0.03, H + 0.05, 0.22, -0.3), 5, H + 0.08, 0.1], [new THREE.ConeGeometry(0.007, 0.035, 4), 0xf0e8d0, M(0.03, H + 0.05, 0.22, -0.3), 5, H + 0.08, 0.1],
      [new THREE.ConeGeometry(0.018, 0.04, 4), c, M(-0.035, H + 0.14, 0.13, 0.2), 5, H + 0.08, 0.1], [new THREE.ConeGeometry(0.018, 0.04, 4), c, M(0.035, H + 0.14, 0.13, 0.2), 5, H + 0.08, 0.1],
      [new THREE.BoxGeometry(0.02, 0.05, 0.2), 0x2a1e18, M(0, H + 0.175, 0.01)], [cap(0.005, 0.05, 4), 0x2a1e18, M(0, H + 0.06, -0.15, 0.3), 6, H + 0.08, -0.14],
      ...legs(0.045, 0.07, -0.08, H, 0.016, c, 0x2a1e18, H + 0.05, H + 0.035),
    ]);
  },
  fox(): THREE.BufferGeometry {
    const c = 0xffffff, dark = 0x3a2420, H = 0.075;
    return build([
      [cap(0.036, 0.11, 8), c, M(0, H + 0.03, 0, Math.PI / 2)], [sph(0.036, 8, 6), c, M(0, H + 0.075, 0.1), 5, H + 0.05, 0.07],
      [new THREE.ConeGeometry(0.02, 0.06, 7), 0xf4e8dc, M(0, H + 0.066, 0.145, Math.PI / 2), 5, H + 0.05, 0.07], [sph(0.007, 5, 4), 0x1a1414, M(0, H + 0.066, 0.176), 5, H + 0.05, 0.07],
      [new THREE.ConeGeometry(0.013, 0.035, 4), dark, M(-0.02, H + 0.115, 0.09), 5, H + 0.05, 0.07], [new THREE.ConeGeometry(0.013, 0.035, 4), dark, M(0.02, H + 0.115, 0.09), 5, H + 0.05, 0.07],
      [cap(0.026, 0.1, 7), c, M(0, H + 0.02, -0.15, -1.75), 6, H + 0.03, -0.08], [sph(0.022, 6, 5), 0xf8f0e4, M(0, H + 0.01, -0.22), 6, H + 0.03, -0.08],
      ...legs(0.024, 0.055, -0.055, H, 0.01, dark, dark, H + 0.03, H + 0.02),
    ]);
  },
  hare(): THREE.BufferGeometry {
    const c = 0xffffff, H = 0.03;
    return build([
      [sph(0.036, 8, 6), c, M(0, H + 0.025, -0.01, 0, 0, 0, 0.85, 0.95, 1.4)], [sph(0.023, 7, 5), c, M(0, H + 0.06, 0.045), 5, H + 0.04, 0.03],
      [cap(0.006, 0.045, 4), c, M(-0.011, H + 0.105, 0.03, -0.25), 5, H + 0.04, 0.03], [cap(0.006, 0.045, 4), c, M(0.011, H + 0.105, 0.03, -0.25), 5, H + 0.04, 0.03],
      [sph(0.013, 5, 4), 0xf8f4ec, M(0, H + 0.035, -0.06), 6, H + 0.035, -0.05], ...legs(0.016, 0.03, -0.03, H, 0.008, c, c, H + 0.02, H + 0.015),
    ]);
  },
  /** a carter in smock and straw hat; legs/arms swing with the gait (code 1/2 legs, 3/4 arms) */
  carter(): THREE.BufferGeometry {
    const smock = 0x7a6a4a, skin = 0xe8b898, pants = 0x4a4038, hat = 0xd8c07a, H = 0.12;
    return build([
      [cap(0.024, 0.09, 6), pants, M(-0.028, 0.069, 0), 1, H, 0], [cap(0.024, 0.09, 6), pants, M(0.028, 0.069, 0), 2, H, 0],
      [sph(0.026, 6, 5), 0x3a2a20, M(-0.028, 0.012, 0.012, 0, 0, 0, 1, 0.6, 1.5), 1, H, 0], [sph(0.026, 6, 5), 0x3a2a20, M(0.028, 0.012, 0.012, 0, 0, 0, 1, 0.6, 1.5), 2, H, 0],
      [cyl(0.055, 0.07, 0.18, 10), smock, M(0, H + 0.085, 0)],
      [cap(0.02, 0.07, 6), smock, M(-0.0577, 0.2022, 0, 0, 0, -0.32), 3, H + 0.13, 0], [cap(0.02, 0.07, 6), smock, M(0.0577, 0.2022, 0, 0, 0, 0.32), 4, H + 0.13, 0],
      [sph(0.02, 6, 5), skin, M(-0.075, H + 0.03, 0), 3, H + 0.13, 0], [sph(0.02, 6, 5), skin, M(0.075, H + 0.03, 0), 4, H + 0.13, 0],
      [sph(0.085, 12, 9), skin, M(0, H + 0.24, 0)],
      [sph(0.011, 5, 4), 0x2a1a14, M(-0.03, H + 0.24, 0.078)], [sph(0.011, 5, 4), 0x2a1a14, M(0.03, H + 0.24, 0.078)],
      [sph(0.012, 5, 4), 0xf09080, M(-0.05, H + 0.215, 0.068, 0, 0, 0, 1, 0.6, 0.5)], [sph(0.012, 5, 4), 0xf09080, M(0.05, H + 0.215, 0.068, 0, 0, 0, 1, 0.6, 0.5)],
      [cyl(0.15, 0.15, 0.012, 14), hat, M(0, H + 0.31, 0)], [cyl(0.07, 0.085, 0.07, 12), hat, M(0, H + 0.35, 0)], [cyl(0.086, 0.086, 0.014, 12), 0x8a3a2a, M(0, H + 0.325, 0)],
      [cyl(0.006, 0.006, 0.55, 4), 0x6a5030, M(0.075, 0.08, 0.266, 1.83), 4, H + 0.13, 0], // goad
    ]);
  },
};

// ---------------------------------------------------------------- material with the gait in the vertex shader
const U = { uTime: { value: 0 } };
let animMat: THREE.MeshStandardMaterial | null = null;
/** shared material: instance attribute aAnim = (phase, gait 0..1, head pitch, steps per second) */
export function animalMaterial(): THREE.MeshStandardMaterial {
  if (animMat) return animMat;
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = U.uTime;
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", `#include <common>
        uniform float uTime; attribute vec3 aLeg; attribute vec4 aAnim;
        vec3 rotX(vec3 p, float a, vec2 piv) { p.yz -= piv; float c = cos(a), s = sin(a); p.yz = vec2(c * p.y - s * p.z, s * p.y + c * p.z); p.yz += piv; return p; }`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        {
          float code = aLeg.x; vec2 piv = aLeg.yz;
          float ph = uTime * aAnim.w * 6.2831 + aAnim.x;
          if (code > 0.5 && code < 4.5) {
            float off = (code < 1.5 || (code > 3.5)) ? 0.0 : 3.1416;
            float a = sin(ph + off) * 0.55 * aAnim.y;
            transformed = rotX(transformed, a, piv);
          } else if (code > 4.5 && code < 5.5) {
            transformed = rotX(transformed, aAnim.z + sin(ph * 2.0) * 0.06 * aAnim.y, piv);
          } else if (code > 5.5 && code < 6.5) {
            float a = sin(uTime * 5.0 + aAnim.x) * 0.45;
            vec3 p = transformed; float c = cos(a), s = sin(a);
            p.xz -= vec2(0.0, piv.y); p.xz = vec2(c * p.x + s * p.z, -s * p.x + c * p.z); p.xz += vec2(0.0, piv.y);
            transformed = p;
          } else if (code > 6.5) {
            float a = sin(uTime * 11.0 + aAnim.x) * 0.8 * (code > 7.5 ? 1.0 : -1.0) * max(aAnim.y, 0.15);
            float c = cos(a), s = sin(a);
            transformed.xy = vec2(c * transformed.x - s * transformed.y, s * transformed.x + c * transformed.y);
          }
        }`);
    sh.fragmentShader = sh.fragmentShader.replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
      { float rim = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 2.5); diffuseColor.rgb += rim * (diffuseColor.rgb * 0.35 + 0.02); }`);
  };
  m.customProgramCacheKey = () => "bewohner-animal-v1";
  animMat = m;
  return m;
}
/** advance the shared gait clock (call once per frame) */
export function tickAnimals(t: number) { U.uTime.value = t; }

/** instanced herd of one species: per instance matrix, colour and gait */
export class Herd {
  mesh: THREE.InstancedMesh;
  anim: THREE.InstancedBufferAttribute;
  constructor(geo: THREE.BufferGeometry, public cap: number, shadow = true) {
    this.mesh = new THREE.InstancedMesh(geo, animalMaterial(), cap);
    this.anim = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
    this.anim.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute("aAnim", this.anim);
    this.mesh.count = 0; this.mesh.castShadow = shadow; this.mesh.receiveShadow = false; this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < cap; i++) this.mesh.setColorAt(i, tc.setRGB(1, 1, 1));
  }
  set(i: number, m: THREE.Matrix4, phase: number, gait: number, head: number, rate: number) {
    this.mesh.setMatrixAt(i, m);
    this.anim.setXYZW(i, phase, gait, head, rate);
  }
  color(i: number, c: number) { this.mesh.setColorAt(i, tc.set(c)); this.mesh.instanceColor!.needsUpdate = true; }
  commit(n: number) { this.mesh.count = n; this.mesh.instanceMatrix.needsUpdate = true; this.anim.needsUpdate = true; }
}

// ---------------------------------------------------------------- village animals
interface Critter {
  x: number; z: number; yaw: number; tx: number; tz: number; walk: number; timer: number; phase: number; head: number;
  home: [number, number]; owner?: string; /** [Companions] */ name?: string; by?: string; spd: number;
  /** wander radius (0 = never wanders, e.g. tied horses) */
  wr: number;
  /** body radius for collision / separation */
  r: number;
  side: number;
  stuck: number;
  /** the way round a fence it is following (nav.ts walkTo) */
  way?: Vec2[]; goal?: Vec2; retry?: number; lost?: number;
}
export interface AnimalsFrame {
  /** [Companions] who has which animal */
  pets?: CompanionPet[];
  agents: Map<string, AgentView>;
  buildings: Building[];
  minute: number;
  season: Season;
  night: number;
  camTarget: THREE.Vector3; /** where the lens is */ eye?: THREE.Vector3;
  /** static obstacle index from village-detail */
  nav?: Nav;
  /** animal bodies of the other system (village-detail critters) */
  bodies?: readonly Body[];
  /** walkable land check shared from village-detail (water/rock excluded, bridges crossable) */
  land?: (x: number, z: number) => boolean;
}

const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sv = new THREE.Vector3(), pv = new THREE.Vector3();
const rnd = (s: number) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };

export class Animals {
  private herds: Record<"dog" | "cat" | "horse" | "pig" | "goose" | "bird", Herd>;
  private dogs: Critter[] = []; private cats: Critter[] = []; private horses: Critter[] = []; private pigs: Critter[] = []; private geese: Critter[] = [];
  private key = "";
  private t = 0; private zug = new Vogelzug();
  private nav: Nav | null = null;
  private landFn: ((x: number, z: number) => boolean) | null = null;
  private ownBodies: Body[] = [];
  private dynBodies: Body[] = [];
  private peoplePool: PersonCircle[] = [];
  private peopleList: PersonCircle[] = [];
  private sepOut: Vec2 = { x: 0, z: 0 };
  constructor(private scene: THREE.Scene, private heightAt: (x: number, z: number) => number) {
    const n = quality === "niedrig" ? 0.5 : 1;
    this.herds = {
      dog: new Herd(KIT.dog(), 14), cat: new Herd(KIT.cat(), 14), horse: new Herd(KIT.horse(), 20), pig: new Herd(KIT.pig(), 12),
      goose: new Herd(KIT.goose(), 16, false), bird: new Herd(KIT.bird(), Math.round(24 * n), false),
    };
    for (const h of Object.values(this.herds)) { h.mesh.name = "bewohner-animals"; scene.add(h.mesh); }
  }

  /** (re)place the animals when the village changes */
  private setup(f: AnimalsFrame) {
    const R = rnd(4242);
    const bs = f.buildings;
    const door = (b: Building): [number, number] => [b.door.x + 0.5, b.door.y + 0.5];
    const mk = (x: number, z: number, spd: number, wr: number, br: number, extra: Partial<Critter> = {}): Critter =>
      ({ x, z, yaw: R() * 6.28, tx: x, tz: z, walk: 0, timer: R() * 5, phase: R() * 6, head: 0, home: [x, z], spd, wr, r: br, side: 1, stuck: 0, ...extra });
    // [Companions] the dogs follow their owners, the cats stay near the door; without a list from the server a few of each
    const pets = f.pets, named = (k: "dog" | "cat") => (pets ?? []).filter((p) => p.k === k).slice(0, 14), owners: string[] = [];
    for (const [id, v] of f.agents) if (["hunter", "watchman", "farmer", "woodcutter"].includes(v.info.job) && owners.length < 6 && !owners.some((o) => f.agents.get(o)?.info.homeId === v.info.homeId)) owners.push(id);
    const DOGC = [0x8a5a30, 0x3a302a, 0xd8b880, 0xf0e8dc, 0x6a4a30, 0xb07840];
    this.dogs = owners.map((o, i) => { const v = f.agents.get(o)!; const c = mk(v.x, v.y, 1.6, 0, 0.13, { owner: o }); this.herds.dog.color(i, DOGC[i % DOGC.length]!); return c; });
    if (pets) this.dogs = named("dog").map((p, i) => { const v = p.owner ? f.agents.get(p.owner) : undefined, b = bs.find((q) => q.id === p.home), [x, z] = v ? [v.x, v.y] : b ? door(b) : [0, 0]; this.herds.dog.color(i, DOGC[p.coat % DOGC.length]!); return mk(x, z, 1.6, v ? 0 : 0.6, 0.13, { ...(v ? { owner: p.owner! } : {}), name: p.name, ...(p.by ? { by: p.by } : {}) }); });
    const houses = bs.filter((b) => b.kind === "house").sort((a, b) => (a.id < b.id ? -1 : 1));
    const CATC = [0x3a3434, 0xe89a50, 0xf4efe6, 0x8a8a8a, 0xc8a070, 0x2a2420, 0xe8b070];
    this.cats = houses.filter((_, i) => i % 3 === 1).slice(0, 8).map((h, i) => {
      const [x, z] = door(h); const c = mk(x + (R() - 0.5) * 0.6, z + (R() < 0.5 ? -0.25 : 0.3), 0.5, 1.2, 0.08); this.herds.cat.color(i, CATC[i % CATC.length]!); return c;
    });
    if (pets) this.cats = named("cat").flatMap((p) => { const b = bs.find((q) => q.id === p.home); return b ? [{ p, b }] : []; }).map(({ p, b }, i) => { const [x, z] = door(b); this.herds.cat.color(i, CATC[p.coat % CATC.length]!); return mk(x + (R() - 0.5) * 0.6, z + (R() < 0.5 ? -0.25 : 0.3), 0.5, 1.2, 0.08, { name: p.name, ...(p.by ? { by: p.by } : {}) }); });
    const inn = bs.find((b) => b.kind === "tavern");
    this.horses = inn ? [0, 1].map((i) => { const [x, z] = door(inn); const hx = x + (i ? 0.9 : -0.9), hz = z + 0.45;
      // tied at the rail: they stand still facing the inn and only move their heads (no wandering → no circling)
      const c = mk(hx, hz, 0.4, 0, 0.30); c.yaw = Math.atan2(inn.x + inn.w / 2 - hx, inn.y + inn.h / 2 - hz) + (i ? 0.25 : -0.25); this.herds.horse.color(i, [0x8a5a34, 0x4a3a30, 0xe8e0d4][i]!); return c; }) : [];
    const farms = bs.filter((b) => b.kind === "farm");
    this.pigs = []; this.geese = [];
    farms.forEach((fm, fi) => {
      // [Horses] the farm's own horses graze beside it
      for (let i = 0; i < Math.min(4, fm.herd?.horses ?? 0) && this.horses.length < 20; i++) { this.herds.horse.color(this.horses.length, [0x8a5a34, 0x4a3a30, 0xd8ccbc, 0x6a4028][(i + fi) % 4]!); this.horses.push(mk(fm.x - 1.4 - i * 0.7, fm.y + 0.4 + (i % 2) * 0.9, 0.3, 1.1, 0.3)); }
      const cx = fm.x - 0.6, cz = fm.y + fm.h + 0.6;
      if (fi % 2 === 0) for (let i = 0; i < 3; i++) { this.herds.pig.color(this.pigs.length, i === 0 ? 0xe8a8a0 : 0xf4c0b8); this.pigs.push(mk(cx + (R() - 0.5), cz + (R() - 0.5), 0.25, 1.2, 0.18)); }
      else for (let i = 0; i < 4; i++) { this.herds.goose.color(this.geese.length, i === 0 ? 0xd8d0c4 : 0xffffff); this.geese.push(mk(fm.x + fm.w + 0.6 + (R() - 0.5) * 0.5, fm.y + (R() - 0.5), 0.3, 1.6, 0.12)); }
    });
    this.settle(f);
  }

  /** push spawned animals out of obstacles/water and separate initial overlaps */
  private settle(f: AnimalsFrame) {
    const nav = f.nav ?? null, land = f.land ?? null;
    const all = [...this.dogs, ...this.cats, ...this.horses, ...this.pigs, ...this.geese];
    const out = this.sepOut;
    for (const c of all) {
      let free = true;
      if (nav) {
        nav.pushOut(c.x, c.z, c.r, out);
        c.x = out.x; c.z = out.z;
        if (nav.blocked(c.x, c.z, c.r)) free = false;
      }
      if (free && land && !land(c.x, c.z)) free = false;
      if (!free) {
        const ox = c.x, oz = c.z;
        let found = false;
        for (let k = 0; k < 48 && !found; k++) {
          const a = k * 2.399963, d = 0.1 + k * 0.14;
          const nx = ox + Math.cos(a) * d, nz = oz + Math.sin(a) * d;
          if (nav && nav.blocked(nx, nz, c.r)) continue;
          if (land && !land(nx, nz)) continue;
          c.x = nx; c.z = nz; found = true;
        }
      }
      c.home = [c.x, c.z];
      c.tx = c.x; c.tz = c.z; c.walk = 0; c.stuck = 0;
    }
    const valid = land ? (x: number, z: number) => land(x, z) : undefined;
    for (let iter = 0; iter < 5; iter++) {
      for (const c of all) {
        separate(c.x, c.z, c.r, all, null, { nav, valid, skip: c, margin: WALK_MARGIN }, out);
        c.x = out.x; c.z = out.z;
      }
    }
  }

  /** currently active animal bodies (fresh positions each frame) for the other animal system */
  bodies(): Body[] { return this.ownBodies; }
  /** [Animals] every animal that can be seen now, for picking */
  beasts(): { kind: string; x: number; z: number; name?: string; by?: string }[] { return ([["dog", this.dogs], ["cat", this.cats], ["horse", this.horses], ["pig", this.pigs], ["goose", this.geese]] as const).flatMap(([kind, L]) => (this.herds[kind].mesh.visible && this.herds[kind].mesh.count ? L.map((c) => ({ kind, x: c.x, z: c.z, ...(c.name ? { name: c.name } : {}), ...(c.by ? { by: c.by } : {}) })) : [])); }

  private ground(x: number, z: number) { return this.heightAt(x, z); }
  private wander(c: Critter, dt: number, R: () => number, dyn: readonly Body[], people: readonly PersonCircle[]) {
    if (c.walk > 0) {
      const d = Math.hypot(c.tx - c.x, c.tz - c.z);
      if (d < 0.04) { c.walk = 0; c.timer = 2 + R() * 8; c.stuck = 0; }
      else {
        const moved = c.wr > 0 && walkTo(c, c.tx, c.tz, {
          nav: this.nav, r: c.r, speed: c.spd, dt, turnRate: 5, margin: WALK_MARGIN,
          valid: this.landFn ?? undefined, others: dyn, skip: c, people,
        });
        if (moved) c.stuck = 0; else c.stuck += dt;
        c.timer -= dt;
        // no way there at all: somewhere else; shut in for good: this is home now
        if (c.lost && c.lost >= 6) { c.home = [c.x, c.z]; c.lost = 0; c.walk = 0; c.timer = 1; }
        if (c.stuck > 2.5 || c.timer < (c.way ? -60 : -12)) { c.walk = 0; c.timer = 2 + R() * 8; c.stuck = 0; c.way = undefined; }
      }
    } else if ((c.timer -= dt) <= 0) {
      let picked = false;
      const land = this.landFn;
      for (let k = 0; k < 16; k++) {
        const a = R() * 6.28, rad = Math.sqrt(R()) * c.wr;
        if (rad < 0.05) continue;
        const x = c.home[0] + Math.cos(a) * rad, z = c.home[1] + Math.sin(a) * rad;
        if (land && !land(x, z)) continue;
        if (this.nav && this.nav.blocked(x, z, c.r)) continue;
        c.tx = x; c.tz = z; c.walk = 1; c.timer = 0; c.stuck = 0;
        picked = true;
        break;
      }
      if (!picked) c.timer = 2 + R() * 4;
    }
  }

  update(dt: number, f: AnimalsFrame) {
    dt = Math.min(dt, 0.1);
    this.t += dt;
    tickAnimals(this.t);
    this.nav = f.nav ?? null;
    this.landFn = f.land ?? null;
    const key = f.buildings.length + ":" + f.agents.size + ":" + (f.pets ?? []).map((p) => p.id + (p.owner ?? "")).join();
    if (key !== this.key && f.buildings.length && f.agents.size) { this.key = key; this.setup(f); }
    const R = Math.random;
    const day = f.night < 0.55;
    const showHorses = day;
    const showFarm = day && f.season !== "winter";
    const nav = this.nav;
    const land = this.landFn ?? undefined;
    const valid = land ? (x: number, z: number) => land(x, z) : undefined;
    // pack visible people (indoors / unseen agents ignored) as soft obstacles for the animals
    let pn = 0;
    for (const [id, v] of f.agents) {
      if (!v || !v.seen || v.st?.inside) continue;
      let p = this.peoplePool[pn];
      if (!p) p = this.peoplePool[pn] = { x: 0, z: 0, r: PERSON_RADIUS, id: "" };
      p.x = v.x; p.z = v.y; p.id = id;
      pn++;
    }
    this.peopleList.length = 0;
    for (let i = 0; i < pn; i++) this.peopleList.push(this.peoplePool[i]!);
    const people = this.peopleList;
    // own active animal bodies + combined list with the other animal system
    this.ownBodies.length = 0;
    for (const c of this.dogs) this.ownBodies.push(c);
    for (const c of this.cats) this.ownBodies.push(c);
    if (showHorses) for (const c of this.horses) this.ownBodies.push(c);
    if (showFarm) { for (const c of this.pigs) this.ownBodies.push(c); for (const c of this.geese) this.ownBodies.push(c); }
    this.dynBodies.length = 0;
    if (f.bodies) for (const b of f.bodies) this.dynBodies.push(b);
    for (const c of this.ownBodies) this.dynBodies.push(c);
    const dyn = this.dynBodies;
    const out = this.sepOut;
    // dogs follow their owner (trot to catch up, sit when close); wait at the door while the owner is inside
    this.dogs.forEach((c, i) => {
      const v = c.owner ? f.agents.get(c.owner) : undefined;
      let gx = c.x, gz = c.z;
      if (v?.st && !v.st.inside) {
        const side = i % 2 ? 1 : -1, back = v.st.moving ? 0.45 : 0.3;
        const fy = { s: 0, n: Math.PI, e: Math.PI / 2, w: -Math.PI / 2 }[v.st.facing] ?? 0;
        gx = v.x - Math.sin(fy) * back + Math.cos(fy) * side * 0.25; gz = v.y - Math.cos(fy) * back - Math.sin(fy) * side * 0.25;
      } else if (v?.st?.inside) {
        const b = f.buildings.find((x) => x.id === v.st.inside);
        if (b) { gx = b.door.x + 0.5 + (i % 2 ? 0.3 : -0.3); gz = b.door.y + 0.75; }
      }
      // keep the goal out of obstacles/water; fall back to a free spot beside the owner
      let free = (!nav || !nav.blocked(gx, gz, c.r)) && (!land || land(gx, gz));
      if (!free && nav) {
        nav.pushOut(gx, gz, c.r, out);
        gx = out.x; gz = out.z;
        free = !nav.blocked(gx, gz, c.r) && (!land || land(gx, gz));
      }
      if (!free && v) {
        const base = Math.atan2(c.x - v.x, c.z - v.y);
        for (let k = 0; k < 8 && !free; k++) {
          const a = base + (k === 0 ? 0 : (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.8);
          const x = v.x + Math.sin(a) * 0.36, z = v.y + Math.cos(a) * 0.36;
          if ((!nav || !nav.blocked(x, z, c.r)) && (!land || land(x, z))) { gx = x; gz = z; free = true; }
        }
        if (!free) { gx = v.x; gz = v.y; }
      }
      const dx = gx - c.x, dz = gz - c.z, d = Math.hypot(dx, dz);
      if (d > 8 || ((c.lost ?? 0) >= 5 && d > 1.6)) { // far behind, or shut in without any way out: it jumps the fence
        c.lost = 0; c.way = undefined;
        let tx = gx, tz = gz;
        if (nav) { nav.pushOut(gx, gz, c.r, out); tx = out.x; tz = out.z; }
        if ((nav && nav.blocked(tx, tz, c.r)) || (land && !land(tx, tz))) { tx = c.x; tz = c.z; }
        c.x = tx; c.z = tz; c.stuck = 0;
      } else if (d > 0.12) {
        const spd = d > 1 ? 1.9 : 0.9;
        const moved = walkTo(c, gx, gz, {
          nav, r: c.r, speed: spd, dt, turnRate: 7, margin: WALK_MARGIN, valid,
          others: dyn, skip: c, people, ignoreId: c.owner, near: 1.5,
        });
        c.walk = moved ? Math.min(1, d * 2) : Math.max(0, c.walk - dt * 3);
        if (moved) c.stuck = 0; else c.stuck += dt;
      } else {
        c.walk = Math.max(0, c.walk - dt * 3); c.stuck = 0;
        if (v?.st && !v.st.moving) { const ty = Math.atan2((v.x - c.x), (v.y - c.z)); c.yaw += Math.atan2(Math.sin(ty - c.yaw), Math.cos(ty - c.yaw)) * Math.min(1, dt * 3); }
      }
      for (let pass = 0; pass < 2; pass++) {
        separate(c.x, c.z, c.r, dyn, people, { nav, valid, ignoreId: c.owner, skip: c, margin: WALK_MARGIN }, out);
        c.x = out.x; c.z = out.z;
      }
      c.phase += dt;
      e.set(0, c.yaw, 0); m4.compose(pv.set(c.x, this.ground(c.x, c.z), c.z), q.setFromEuler(e), sv.set(1, c.walk > 0.05 ? 1 : 0.92, 1));
      this.herds.dog.set(i, m4, i * 1.7, c.walk, c.walk > 0.05 ? 0 : -0.15 + Math.sin(c.phase * 0.7) * 0.1, d > 1 ? 3.2 : 2.2);
    });
    this.herds.dog.commit(this.dogs.length);
    const simple = (h: Herd, list: Critter[], rate: number, graze: number, visible: boolean) => {
      h.mesh.visible = visible;
      if (!visible) return;
      list.forEach((c, i) => {
        this.wander(c, dt, R, dyn, people);
        for (let pass = 0; pass < 2; pass++) {
          separate(c.x, c.z, c.r, dyn, people, { nav, valid, skip: c, margin: WALK_MARGIN }, out);
          c.x = out.x; c.z = out.z;
        }
        c.phase += dt;
        c.head += ((c.walk ? 0 : graze * (0.7 + 0.3 * Math.sin(c.phase * 0.6 + i))) - c.head) * Math.min(1, dt * 3);
        e.set(0, c.yaw, 0); m4.compose(pv.set(c.x, this.ground(c.x, c.z), c.z), q.setFromEuler(e), sv.set(1, 1, 1));
        h.set(i, m4, i * 2.3, c.walk, c.head, rate);
      });
      h.commit(list.length);
    };
    simple(this.herds.cat, this.cats, 2.2, -0.25, true);
    simple(this.herds.horse, this.horses, 1.4, 1.75, showHorses);
    simple(this.herds.pig, this.pigs, 2.6, 0.55, showFarm);
    simple(this.herds.goose, this.geese, 2.8, 0.6, showFarm);
    // [Birds] flocks crossing the valley at dawn and dusk: a loose V with a course of its own (vogelzug.ts)
    const bird = this.herds.bird, bn = bird.cap, fl = this.zug.update(dt, f.minute, f.season === "winter", f.camTarget);
    bird.mesh.visible = !!fl;
    if (fl) {
      const h = this.ground(fl.x, fl.z) + 9;
      for (let i = 0; i < bn; i++) { const [x, y, z, yaw, size] = place(fl, i, this.t); e.set(0, yaw, 0); m4.compose(pv.set(x, h + y, z), q.setFromEuler(e), sv.setScalar(2 * size * (f.eye ? clearOf(f.eye, x, h + y, z) : 1))); bird.set(i, m4, i * 1.3, 1, 0, 1); }
      bird.commit(bn);
    }
  }
}
