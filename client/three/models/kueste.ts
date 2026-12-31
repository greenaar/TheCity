// [Harbour] [Lending] [Printing] 3D models of the harbour house, the lighthouse, the guild bank and the printing house.
//   hafen       warehouse with a wide gate and a hoist, a slewing crane, crates, coils of rope, an anchor (jetty and ships: three/hafen3d.ts)
//   leuchtturm  tall white and red tower with a gallery and a lantern room, the keeper's hut at its foot (the beam: three/hafen3d.ts)
//   bankhaus    stone cube with columns, an iron door, barred windows and a pair of scales above the entrance
//   druckerei   timber-framed house with a big window, printed sheets drying on lines, a sign with a letter, bales of paper
// Local frame as in kinds.ts: origin = footprint centre on the ground, front (+Z) faces the door, footprint W × D.
import * as THREE from "three";
import { box, cyl, sphere } from "./kit.ts";
import { barrel, boxFaces, chimney, crate, doorway, gableRoof, windowAt, type WallStyle } from "./parts.ts";
import type { BCtx } from "./kinds.ts";

const POST = 0x5e3f26, BOARD = 0xa98058, STONE = 0xb8ae9c;
/** height of the lamp above the ground */
export const LAMP = 3.05;
const style = (c: BCtx, shutter: number, timber = false): WallStyle => ({ timber, timberCol: POST, frameCol: 0xe8dcc0, shutterCol: shutter, flowerBoxes: false, litChance: 0.6, rnd: c.rnd });

export function hafen(c: BCtx, W: number, D: number) {
  const { kit, snow, rnd } = c, w = W * 0.52, d = D * 0.62, cx = -W / 2 + w / 2 + 0.12, cz = -D / 2 + d / 2 + 0.12, h = 0.86;
  kit.add("stone", box(w + 0.08, 0.14, d + 0.08), { pos: [cx, 0.05, cz], color: STONE }); kit.add("planks", box(w, h, d), { pos: [cx, h / 2 + 0.05, cz], color: 0x8a6a4c });
  const F = boxFaces(w, d, 0.05, cx, cz);
  kit.add("paint", box(0.5, 0.56, 0.02), { pos: [-0.28, 0.29, 0.006], color: 0x241a12, matrix: F.front }); for (const s of [-1, 1]) kit.add("planks", box(0.26, 0.56, 0.03), { pos: [-0.28 + s * 0.38, 0.29, 0.03], color: 0x3f6f7e, matrix: F.front });
  windowAt(kit, F.front, 0.42, 0.44, style(c, 0x3f6f7e)); windowAt(kit, F.left, 0, 0.44, style(c, 0x3f6f7e)); windowAt(kit, F.right, 0, 0.44, style(c, 0x3f6f7e));
  gableRoof(kit, snow, { key: "slate", color: 0x5a6670, length: w, span: d, eaveY: h + 0.05, pitch: 1.05, cx, cz, gableKey: "planks", gableColor: 0x8a6a4c, gableTimber: null, overhang: 0.12, thick: 0.05 });
  // hoist beam over the gate, a crane with a crate on the hook
  kit.add("wood", box(0.05, 0.05, 0.42), { pos: [-0.28, h + 0.1, 0.16], color: POST, matrix: F.front }); kit.add("cloth", cyl(0.006, 0.006, 0.36, 4), { pos: [-0.28, h - 0.1, 0.34], color: 0x9c8a62, matrix: F.front });
  const kx = W / 2 - 0.5, kz = -D / 2 + 0.55; kit.add("stone", cyl(0.22, 0.26, 0.12, 14), { pos: [kx, 0.06, kz], color: STONE }); kit.add("timber", cyl(0.05, 0.07, 1.15, 10), { pos: [kx, 0.66, kz], color: POST });
  kit.add("timber", box(1.0, 0.06, 0.06), { pos: [kx - 0.2, 1.26, kz], rot: [0, 0, -0.32], color: POST }); kit.add("timber", box(0.62, 0.045, 0.045), { pos: [kx - 0.18, 0.95, kz], rot: [0, 0, -0.95], color: POST });
  kit.add("cloth", cyl(0.006, 0.006, 0.7, 4), { pos: [kx - 0.66, 1.05, kz], color: 0x9c8a62 }); crate(kit, kx - 0.66, 0.6, kz, 0.2, 0.3);
  for (const [x, z, s] of [[0.62, D / 2 - 0.26, 0.2], [0.86, D / 2 - 0.3, 0.17], [0.72, D / 2 - 0.5, 0.18]] as const) crate(kit, x, s / 2, z, s, rnd()); crate(kit, 0.72, 0.29, D / 2 - 0.32, 0.16, 0.5);
  barrel(kit, W / 2 - 0.2, D / 2 - 0.28, 0, 1); barrel(kit, W / 2 - 0.4, D / 2 - 0.2, 0, 0.9);
  for (let i = 0; i < 3; i++) kit.add("cloth", new THREE.TorusGeometry(0.1 - i * 0.012, 0.022, 6, 18), { pos: [0.32, 0.03 + i * 0.036, D / 2 - 0.24], rot: [Math.PI / 2, 0, 0], color: 0xb8a478 });
  // an anchor against the wall
  kit.add("metal", box(0.03, 0.42, 0.03), { pos: [w * 0.46, 0.27, 0.07], color: 0x34383c, matrix: F.front }); kit.add("metal", box(0.2, 0.026, 0.026), { pos: [w * 0.46, 0.42, 0.07], color: 0x34383c, matrix: F.front }); kit.add("metal", new THREE.TorusGeometry(0.13, 0.017, 6, 14, Math.PI), { pos: [w * 0.46, 0.18, 0.07], rot: [0, 0, Math.PI], color: 0x34383c, matrix: F.front });
}

export function leuchtturm(c: BCtx, W: number, D: number) {
  const { kit, snow } = c, x = -W / 2 + 0.74, z = -D / 2 + 0.74, H = 2.6, n = 5;
  kit.add("stone", cyl(0.62, 0.68, 0.2, 24), { pos: [x, 0.1, z], color: STONE });
  for (let i = 0; i < n; i++) { const a = 0.48 - (i / n) * 0.18, b = 0.48 - ((i + 1) / n) * 0.18, hh = (H - 0.2) / n; kit.add("plaster", cyl(b, a, hh, 24), { pos: [x, 0.2 + hh * (i + 0.5), z], color: i % 2 ? 0xb8402e : 0xf2ece0 }); }
  for (const [y, a] of [[0.95, 0.2], [1.45, 1.2], [1.95, 0.2]] as const) kit.add("glassDark", box(0.1, 0.16, 0.04), { pos: [x + Math.sin(a) * (0.46 - y * 0.06), y, z + Math.cos(a) * (0.46 - y * 0.06)], rot: [0, a, 0], color: 0x2a3036 });
  // gallery with a rail, lantern room, cap
  kit.add("wood", cyl(0.44, 0.38, 0.06, 24), { pos: [x, H + 0.03, z], color: 0x4a4038 }); for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; kit.add("metal", cyl(0.007, 0.007, 0.2, 5), { pos: [x + Math.cos(a) * 0.41, H + 0.16, z + Math.sin(a) * 0.41], color: 0x2e3236 }); } kit.add("metal", new THREE.TorusGeometry(0.41, 0.01, 5, 28), { pos: [x, H + 0.26, z], rot: [Math.PI / 2, 0, 0], color: 0x2e3236 });
  kit.add("paint", cyl(0.21, 0.21, 0.4, 12), { pos: [x, H + 0.26, z], color: 0xffe2a0 }); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; kit.add("metal", box(0.02, 0.42, 0.02), { pos: [x + Math.cos(a) * 0.215, H + 0.26, z + Math.sin(a) * 0.215], color: 0x2e3236 }); }
  kit.add("metal", new THREE.ConeGeometry(0.3, 0.26, 16), { pos: [x, H + 0.6, z], color: 0x8a3226 }); kit.add("metal", sphere(0.035, 8, 6), { pos: [x, H + 0.76, z], color: 0xd8b050 });
  const door = boxFaces(0.92, 0.92, 0, x, z); doorway(kit, door.front, 0, { w: 0.24, h: 0.46, col: 0x3f6f7e, frame: 0x8a8070, steps: 1 });
  // the keeper's hut
  const hx = W / 2 - 0.42, hz = D / 2 - 0.5; kit.add("plaster", box(0.62, 0.5, 0.6), { pos: [hx, 0.27, hz], color: 0xf0e8d8 }); const F = boxFaces(0.62, 0.6, 0.02, hx, hz); doorway(kit, F.front, -0.12, { w: 0.2, h: 0.4, col: 0x5a3a26, frame: POST, steps: 1 }); windowAt(kit, F.right, 0, 0.3, style(c, 0xb8402e));
  gableRoof(kit, snow, { key: "roof", color: 0x8a4a34, length: 0.62, span: 0.6, eaveY: 0.52, pitch: 1, cx: hx, cz: hz, gableKey: "plaster", gableColor: 0xf0e8d8, gableTimber: null, overhang: 0.08, thick: 0.045 }); c.chimneys.push(chimney(kit, snow, hx + 0.16, hz - 0.12, 0.6, 0.95, "brick", 0x9a5240)); barrel(kit, -0.02, D / 2 - 0.24, 0, 0.8);
}

export function bankhaus(c: BCtx, W: number, D: number) {
  const { kit, snow } = c, w = W * 0.78, d = D * 0.68, cz = -0.12, h = 1.0, LIGHT = 0xd8cfbc, IRON = 0x34383c;
  for (let i = 0; i < 3; i++) kit.add("stone", box(w + 0.32 - i * 0.12, 0.06, d + 0.4 - i * 0.14), { pos: [0, 0.03 + i * 0.06, cz + 0.05], color: STONE });
  kit.add("stone", box(w, h, d), { pos: [0, h / 2 + 0.18, cz], color: LIGHT }); const F = boxFaces(w, d, 0.18, 0, cz);
  for (const s of [-1.5, -0.5, 0.5, 1.5]) { kit.add("stone", cyl(0.05, 0.058, h - 0.12, 14), { pos: [s * w * 0.29, h / 2 - 0.02, 0.13], color: 0xeae2d0, matrix: F.front }); kit.add("stone", box(0.15, 0.05, 0.15), { pos: [s * w * 0.29, h - 0.07, 0.13], color: 0xeae2d0, matrix: F.front }); kit.add("stone", box(0.15, 0.05, 0.15), { pos: [s * w * 0.29, 0.025, 0.13], color: 0xeae2d0, matrix: F.front }); }
  kit.add("stone", box(w + 0.1, 0.12, d + 0.34), { pos: [0, h + 0.22, cz + 0.08], color: 0xeae2d0 });
  gableRoof(kit, snow, { key: "slate", color: 0x55606a, length: d + 0.26, span: w + 0.06, eaveY: h + 0.28, pitch: 0.62, alongZ: true, cx: 0, cz: cz + 0.08, gableKey: "stone", gableColor: LIGHT, gableTimber: null, overhang: 0.05, thick: 0.045 });
  // iron door with rivets, barred windows
  kit.add("metal", box(0.3, 0.56, 0.03), { pos: [0, 0.29, 0.012], color: 0x3f454a, matrix: F.front }); for (let i = 0; i < 4; i++) for (const s of [-1, 1]) kit.add("metal", sphere(0.013, 6, 4), { pos: [s * 0.12, 0.1 + i * 0.13, 0.032], color: 0xa8a090, matrix: F.front }); kit.add("metal", new THREE.TorusGeometry(0.035, 0.008, 6, 14), { pos: [0.05, 0.3, 0.034], color: 0xd8b050, matrix: F.front });
  for (const [f, x] of [[F.front, -w * 0.29], [F.front, w * 0.29], [F.left, -0.3], [F.left, 0.3], [F.right, -0.3], [F.right, 0.3]] as const) { kit.add("glassDark", box(0.2, 0.3, 0.02), { pos: [x, 0.5, 0.006], color: 0x2a3036, matrix: f }); for (let i = -1; i <= 1; i++) kit.add("metal", box(0.012, 0.32, 0.014), { pos: [x + i * 0.06, 0.5, 0.022], color: IRON, matrix: f }); kit.add("stone", box(0.26, 0.04, 0.04), { pos: [x, 0.33, 0.014], color: 0xeae2d0, matrix: f }); }
  // golden scales in the pediment
  const gy = h + 0.28, gz = cz + 0.08 + (d + 0.26) / 2 + 0.03, GOLD = 0xe0b040; kit.add("metal", box(0.016, 0.2, 0.016), { pos: [0, gy + 0.16, gz], color: GOLD }); kit.add("metal", box(0.28, 0.014, 0.016), { pos: [0, gy + 0.24, gz], color: GOLD }); for (const s of [-1, 1]) { kit.add("metal", cyl(0.055, 0.03, 0.025, 12), { pos: [s * 0.13, gy + 0.13, gz], color: GOLD }); kit.add("metal", box(0.006, 0.1, 0.006), { pos: [s * 0.13, gy + 0.19, gz], color: GOLD }); }
}

export function druckerei(c: BCtx, W: number, D: number) {
  const { kit, snow, rnd } = c, w = W * 0.66, d = D * 0.62, cx = -W / 2 + w / 2 + 0.12, cz = -D / 2 + d / 2 + 0.14, h = 0.94, WALL = 0xe6dcc2, INK = 0x2a2622;
  kit.add("stone", box(w + 0.06, 0.14, d + 0.06), { pos: [cx, 0.05, cz], color: STONE }); kit.add("plaster", box(w, h, d), { pos: [cx, h / 2 + 0.05, cz], color: WALL }); const F = boxFaces(w, d, 0.05, cx, cz);
  for (const f of [F.front, F.back]) { for (const s of [-1, 0.12, 1]) kit.add("timber", box(0.05, h, 0.02), { pos: [s * (w / 2 - 0.025), h / 2, 0.008], color: POST, matrix: f }); for (const y of [0.03, h - 0.03]) kit.add("timber", box(w, 0.05, 0.02), { pos: [0, y, 0.008], color: POST, matrix: f }); }
  doorway(kit, F.front, w * 0.31, { w: 0.25, h: 0.5, col: 0x4a5a3a, frame: POST, steps: 1 });
  // the big window with the press behind it
  kit.add("glassDark", box(w * 0.42, 0.42, 0.02), { pos: [-w * 0.2, 0.48, 0.01], color: 0x35404a, matrix: F.front }); for (let i = 0; i < 4; i++) kit.add("wood", box(0.014, 0.42, 0.02), { pos: [-w * 0.2 + (i - 1.5) * w * 0.14, 0.48, 0.02], color: 0xe8dcc0, matrix: F.front }); kit.add("wood", box(w * 0.42, 0.014, 0.02), { pos: [-w * 0.2, 0.48, 0.02], color: 0xe8dcc0, matrix: F.front }); kit.add("timber", box(w * 0.48, 0.04, 0.07), { pos: [-w * 0.2, 0.25, 0.03], color: POST, matrix: F.front });
  windowAt(kit, F.left, -0.24, 0.48, style(c, 0x4a5a3a)); windowAt(kit, F.left, 0.24, 0.48, style(c, 0x4a5a3a)); windowAt(kit, F.right, 0, 0.48, style(c, 0x4a5a3a));
  gableRoof(kit, snow, { key: "roof", color: 0x7a4a3a, length: w, span: d, eaveY: h + 0.05, pitch: 1.1, cx, cz, gableKey: "plaster", gableColor: WALL, gableTimber: { col: POST, frame: 0xe8dcc0, rnd: c.rnd, litChance: 0.6 }, overhang: 0.12, thick: 0.05 }); c.chimneys.push(chimney(kit, snow, cx - w * 0.3, cz - d * 0.16, h, 0.75, "brick", 0x9a5240));
  // sign: a block of type with the letter A
  kit.add("metal", box(0.012, 0.012, 0.26), { pos: [w * 0.1, 0.86, 0.13], color: 0x3a3430, matrix: F.front }); kit.add("paint", box(0.2, 0.22, 0.03), { pos: [w * 0.1, 0.72, 0.2], color: 0xf4ecd8, matrix: F.front }); for (const s of [-1, 1]) kit.add("paint", box(0.022, 0.16, 0.034), { pos: [w * 0.1 + s * 0.034, 0.72, 0.2], rot: [0, 0, s * 0.42], color: INK, matrix: F.front }); kit.add("paint", box(0.07, 0.02, 0.034), { pos: [w * 0.1, 0.7, 0.2], color: INK, matrix: F.front });
  // sheets drying on two lines
  const x0 = W / 2 - 0.3, z0 = -D / 2 + 0.22, z1 = D / 2 - 0.3; for (const q of [0, 0.2]) { for (const z of [z0, z1]) kit.add("wood", cyl(0.016, 0.02, 0.6, 6), { pos: [x0 + q, 0.3, z], color: POST }); kit.add("wood", cyl(0.005, 0.005, z1 - z0, 4), { pos: [x0 + q, 0.56, (z0 + z1) / 2], rot: [Math.PI / 2, 0, 0], color: 0xd8c8a0 }); for (let i = 0; i < 7; i++) { const z = z0 + 0.14 + i * ((z1 - z0 - 0.28) / 6), a = (rnd() - 0.5) * 0.3; kit.add("paint", box(0.008, 0.2, 0.14), { pos: [x0 + q, 0.455, z], rot: [0, 0, a], color: 0xf6f0de }); for (let k = 0; k < 3; k++) kit.add("paint", box(0.012, 0.012, 0.1), { pos: [x0 + q + Math.sin(a) * (0.04 - k * 0.05), 0.5 - k * 0.045, z], rot: [0, 0, a], color: INK }); } }
  for (let i = 0; i < 3; i++) kit.add("paint", box(0.26, 0.09, 0.2), { pos: [-W / 2 + 0.3 + (i === 2 ? 0.14 : i * 0.3), i === 2 ? 0.135 : 0.045, D / 2 - 0.22], rot: [0, i * 0.12, 0], color: 0xeee4c8 }); barrel(kit, 0.26, D / 2 - 0.24, 0, 0.65);
}
