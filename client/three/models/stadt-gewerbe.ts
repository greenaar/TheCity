// [Smaller download] Part of what only a grown town needs (stadt.ts): buildings from about 100 people on.
import * as THREE from "three";
import { box, cyl, sphere } from "./kit.ts";
import { boxFaces, doorway, gableRoof, windowAt } from "./parts.ts";
import { bell } from "./civic.ts";
import type { BCtx } from "./kinds.ts";
import { PLASTER, POST, STONE, style } from "./gewerbe.ts";

export function kloster(c: BCtx, W: number, D: number) {
  const { kit, snow } = c, hall = (x: number, z: number, w: number, d: number, h: number, alongZ: boolean, col: number) => {
    kit.add("stone", box(w + 0.06, 0.12, d + 0.06), { pos: [x, 0.04, z], color: STONE }); kit.add("plaster", box(w, h, d), { pos: [x, h / 2 + 0.05, z], color: PLASTER });
    gableRoof(kit, snow, { key: "slate", color: col, length: alongZ ? d : w, span: alongZ ? w : d, eaveY: h + 0.05, pitch: 1.15, alongZ, cx: x, cz: z, gableKey: "plaster", gableColor: PLASTER, gableTimber: null, overhang: 0.09, thick: 0.05 }); return boxFaces(w, d, 0.05, x, z);
  };
  const st = style(c, 0x6b4a32), L = -W / 2 + 0.6, B = -D / 2 + 0.55, wC = 0.94, dC = D - 0.5;
  // church along the left side, dormitory at the back, workshops on the right
  const FC = hall(L, 0, wC, dC, 1.05, true, 0x6a6660), FB = hall(0.45, B, W - 1.5, 0.8, 0.72, false, 0x7a5a48), FR = hall(W / 2 - 0.5, 0.2, 0.72, D - 1.7, 0.66, true, 0x7a5a48);
  doorway(kit, FC.front, 0, { w: 0.3, h: 0.58, col: 0x5a3a26, frame: 0x8a8070, steps: 2 });
  kit.add("paint", cyl(0.12, 0.12, 0.02, 20), { pos: [0, 0.92, 0.01], rot: [Math.PI / 2, 0, 0], color: 0x3a5a7a, matrix: FC.front }); kit.add("paint", new THREE.TorusGeometry(0.12, 0.018, 6, 20), { pos: [0, 0.92, 0.02], color: 0xd8ccb0, matrix: FC.front });
  for (const F of [FC.left, FC.right]) for (let i = 0; i < 5; i++) { const x = -dC / 2 + 0.4 + i * ((dC - 0.8) / 4); kit.add("paint", box(0.12, 0.44, 0.012), { pos: [x, 0.56, 0.006], color: 0x3a4a5a, matrix: F }); kit.add("paint", cyl(0.06, 0.06, 0.012, 14), { pos: [x, 0.78, 0.006], rot: [Math.PI / 2, 0, 0], color: 0x3a4a5a, matrix: F }); }
  for (let i = -2; i <= 2; i++) windowAt(kit, FB.front, i * 0.42, 0.4, st);
  windowAt(kit, FR.right, -0.4, 0.38, st); windowAt(kit, FR.right, 0.4, 0.38, st); doorway(kit, FR.front, 0, { w: 0.24, h: 0.46, col: 0x5a3a26, frame: POST, steps: 1 });
  // the little tower over the front of the church
  const tz = dC / 2 - 0.32, ty = 1.5;
  kit.add("plaster", box(0.42, 0.75, 0.42), { pos: [L, ty, tz], color: PLASTER }); kit.add("paint", box(0.16, 0.24, 0.43), { pos: [L, ty + 0.16, tz], color: 0x2a241e }); kit.add("paint", box(0.43, 0.24, 0.16), { pos: [L, ty + 0.16, tz], color: 0x2a241e });
  bell(kit, L, ty + 0.18, tz + 0.2, 0.7); kit.add("slate", new THREE.ConeGeometry(0.36, 0.55, 4), { pos: [L, ty + 0.65, tz], rot: [0, Math.PI / 4, 0], color: 0x6a6660 });
  kit.add("metal", box(0.014, 0.16, 0.014), { pos: [L, ty + 0.98, tz], color: 0xd8b050 }); kit.add("metal", box(0.09, 0.014, 0.014), { pos: [L, ty + 1.0, tz], color: 0xd8b050 });
  // cloister walk with arches around the herb garden
  const x0 = L + wC / 2 + 0.05, x1 = W / 2 - 0.9, z0 = B + 0.45, z1 = D / 2 - 0.45;
  const pillar = (x: number, z: number) => { kit.add("stone", cyl(0.028, 0.034, 0.36, 8), { pos: [x, 0.18, z], color: 0xcfc6b4 }); kit.add("stone", box(0.08, 0.035, 0.08), { pos: [x, 0.37, z], color: 0xcfc6b4 }); };
  for (let i = 0; i <= 5; i++) { const x = x0 + (i / 5) * (x1 - x0); pillar(x, z0 + 0.22); if (i !== 2 && i !== 3) pillar(x, z1); }
  kit.add("roof", box(x1 - x0 + 0.1, 0.03, 0.34), { pos: [(x0 + x1) / 2, 0.44, z0 + 0.08], rot: [0.28, 0, 0], color: 0x7a5a48 });
  for (const s of [0, 1]) kit.add("roof", box((x1 - x0) * 0.44, 0.03, 0.16), { pos: [s ? x1 - (x1 - x0) * 0.2 : x0 + (x1 - x0) * 0.2, 0.41, z1], color: 0x7a5a48 });
  const gx = (x0 + x1) / 2, gz = (z0 + z1) / 2 + 0.15;
  kit.add("paint", box(x1 - x0 - 0.1, 0.012, z1 - z0 - 0.4), { pos: [gx, 0.006, gz], color: 0x86a858 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const bx = gx + sx * (x1 - x0) * 0.24, bz = gz + sz * (z1 - z0) * 0.2; kit.add("paint", box(0.5, 0.04, 0.4), { pos: [bx, 0.02, bz], color: 0x5a4028 }); for (let i = 0; i < 12; i++) kit.add("paint", sphere(0.03, 6, 4), { pos: [bx - 0.2 + (i % 4) * 0.13, 0.055, bz - 0.12 + Math.floor(i / 4) * 0.12], color: [0x4f8a3e, 0x8a6ab0, 0x7aa04a, 0xd8c050][(i + sx + sz + 4) % 4]! }); }
  kit.add("stone", cyl(0.13, 0.15, 0.16, 14), { pos: [gx, 0.08, gz], color: STONE }); kit.add("paint", cyl(0.1, 0.1, 0.01, 14), { pos: [gx, 0.162, gz], color: 0x4a86a8 });
}
