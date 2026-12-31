// [Forest] 3D models of the sawmill and the forester's lodge (server/forst.ts). Both grow with `Building.ausbau`:
//   saegewerk  1 saw pit under an open shed · 2 + water wheel driving an upright blade · 3 + gang saw, second shed, board stacks
//   forsthaus  1 log lodge with green shutters, antlers and tools · 2 + tree nursery with rows of saplings
// Local frame as in kinds.ts: origin = footprint centre on the ground, front (+Z) faces the door, footprint W × D.
import * as THREE from "three";
import { Kit, box, cyl } from "./kit.ts";
import { boxFaces, chimney, doorway, fence, gableRoof, windowAt, type WallStyle } from "./parts.ts";
import type { BCtx } from "./kinds.ts";

const LOG = 0x7d5434, END = 0xe2c08a, BOARD = 0xc99a62, POST = 0x5e3f26, GREEN = 0x3f6e4a;

function logPile(kit: Kit, x: number, z: number, len: number, rows: number[]) {
  rows.forEach((n, ri) => {
    for (let i = 0; i < n; i++) {
      const px = x - (n - 1) * 0.06 + i * 0.12, y = 0.06 + ri * 0.1;
      kit.add("wood", cyl(0.058, 0.058, len, 9), { pos: [px, y, z], rot: [Math.PI / 2, 0, 0], color: LOG });
      kit.add("paint", cyl(0.05, 0.05, 0.005, 9), { pos: [px, y, z + len / 2 + 0.002], rot: [Math.PI / 2, 0, 0], color: END });
    }
  });
}
function boards(kit: Kit, x: number, z: number, layers: number) {
  for (let i = 0; i < layers; i++) for (let k = 0; k < 3; k++) kit.add("planks", box(0.1, 0.022, 0.6), { pos: [x + (k - 1) * 0.115, 0.05 + i * 0.045, z], color: i % 2 ? BOARD : 0xd6aa74 });
  for (const s of [-1, 1]) kit.add("wood", box(0.36, 0.03, 0.03), { pos: [x, 0.02, z + s * 0.2], color: POST });
}
function shed(c: BCtx, cx: number, cz: number, w: number, d: number, h: number) {
  const { kit, snow } = c;
  for (const px of [-1, 1]) for (const pz of [-1, 1]) kit.add("wood", box(0.06, h, 0.06), { pos: [cx + px * (w / 2 - 0.04), h / 2, cz + pz * (d / 2 - 0.04)], color: POST });
  for (const pz of [-1, 1]) kit.add("wood", box(w, 0.05, 0.05), { pos: [cx, h - 0.02, cz + pz * (d / 2 - 0.04)], color: POST });
  gableRoof(kit, snow, { key: "wood", color: 0x8a6a48, length: w, span: d, eaveY: h, pitch: 0.75, cx, cz, gableKey: "planks", gableColor: 0x9b7650, gableTimber: null, overhang: 0.1, thick: 0.045 });
}

export function saegewerk(c: BCtx, W: number, D: number, stage: number) {
  const { kit } = c;
  const w = W * 0.66, d = D * 0.5, cx = -W / 2 + w / 2 + 0.12, cz = -D / 2 + d / 2 + 0.12, h = 0.78;
  shed(c, cx, cz, w, d, h);
  // back wall of boards, the pit and the log on its trestle
  kit.add("planks", box(w - 0.08, h * 0.85, 0.03), { pos: [cx, h * 0.43, cz - d / 2 + 0.05], color: 0x9b7650 });
  kit.add("paint", box(w * 0.62, 0.012, 0.26), { pos: [cx, 0.008, cz], color: 0x2c2018 });
  for (const s of [-1, 1]) {
    kit.add("wood", box(0.05, 0.34, 0.34), { pos: [cx + s * w * 0.3, 0.17, cz], color: POST });
  }
  kit.add("wood", cyl(0.07, 0.07, w * 0.86, 10), { pos: [cx, 0.41, cz], rot: [0, 0, Math.PI / 2], color: LOG });
  kit.add("paint", cyl(0.06, 0.06, 0.006, 10), { pos: [cx + w * 0.43 + 0.002, 0.41, cz], rot: [0, 0, Math.PI / 2], color: END });
  // the blades: a long pit saw, then one upright blade, then a gang of three
  const n = stage >= 3 ? 3 : 1;
  const saw = new Kit(c.ctx, 0);
  for (let i = 0; i < n; i++) saw.add("metal", box(0.05, 0.52, 0.008), { pos: [0, 0, (i - (n - 1) / 2) * 0.045], color: 0xb8bcc0 });
  for (const s of [-1, 1]) saw.add("wood", box(stage >= 2 ? 0.08 : 0.03, 0.035, stage >= 2 ? 0.3 : 0.2), { pos: [0, s * 0.27, 0], color: POST });
  const g = saw.build();
  g.position.set(cx - 0.05, 0.4, cz);
  c.extra.push(g);
  c.anims.push((_dt, t) => { g.position.y = 0.4 + Math.sin(t * (stage >= 2 ? 5 : 2.2)) * 0.06; });
  kit.add("paint", cyl(0.14, 0.2, 0.05, 10), { pos: [cx + 0.18, 0.025, cz + 0.22], color: 0xe0c090 }); // sawdust
  logPile(kit, -W / 2 + 0.42, D / 2 - 0.42, 0.66, [5, 4, 3]);
  boards(kit, 0.25, D / 2 - 0.4, 2 + stage * 2);
  if (stage >= 3) { shed(c, W / 2 - 0.34, D / 2 - 0.42, 0.5, 0.74, 0.5); boards(kit, W / 2 - 0.34, D / 2 - 0.42, 7); }
  if (stage < 2) return;
  // water wheel on the +X side with shaft and flume
  const R = 0.46, wx = cx + w / 2 + 0.22, wy = 0.36;
  const wheel = new Kit(c.ctx, 0);
  for (const s of [-1, 1]) wheel.add("wood", new THREE.TorusGeometry(R, 0.025, 6, 24), { pos: [s * 0.09, 0, 0], rot: [0, Math.PI / 2, 0], color: 0x6b4a2e });
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) wheel.add("wood", box(0.022, R * 2, 0.022), { pos: [s * 0.09, 0, 0], rot: [(i / 6) * Math.PI, 0, 0], color: POST });
  for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; wheel.add("wood", box(0.22, 0.12, 0.022), { pos: [0, Math.cos(a) * (R - 0.03), Math.sin(a) * (R - 0.03)], rot: [-a, 0, 0], color: LOG }); }
  const wg = wheel.build();
  const pivot = new THREE.Group();
  pivot.position.set(wx, wy, cz);
  pivot.add(wg);
  c.extra.push(pivot);
  c.anims.push((dt) => { wg.rotation.x -= dt * 0.8; });
  kit.add("wood", cyl(0.03, 0.03, 0.5, 8), { pos: [wx - 0.24, wy, cz], rot: [0, 0, Math.PI / 2], color: POST });
  kit.add("wood", box(0.26, 0.05, 0.7), { pos: [wx, wy + R + 0.09, cz - 0.38], color: 0x7a5232 });
  kit.add("water", box(0.19, 0.015, 0.69), { pos: [wx, wy + R + 0.12, cz - 0.38], color: 0x5f8fa8 });
  for (const s of [-1, 1]) kit.add("wood", box(0.04, wy + R + 0.08, 0.04), { pos: [wx + s * 0.12, (wy + R + 0.08) / 2, cz - 0.68], color: POST });
}

export function forsthaus(c: BCtx, W: number, D: number, stage: number) {
  const { kit, snow, rnd } = c;
  const w = W * 0.62, d = D * 0.5, cx = -W / 2 + w / 2 + 0.14, cz = -D / 2 + d / 2 + 0.16, h = 0.66;
  kit.add("stone", box(w + 0.08, 0.14, d + 0.08), { pos: [cx, 0, cz], color: 0x9d9486 });
  kit.add("wood", box(w, h, d, 0.02), { pos: [cx, h / 2 + 0.05, cz], color: 0x7a5232 });
  for (let i = 0; i < 6; i++) {
    const y = 0.1 + i * 0.105;
    for (const s of [-1, 1]) kit.add("wood", cyl(0.05, 0.05, w + 0.14, 8), { pos: [cx, y, cz + s * d / 2], rot: [0, 0, Math.PI / 2], color: 0x835a36 });
    for (const s of [-1, 1]) kit.add("wood", cyl(0.05, 0.05, d + 0.14, 8), { pos: [cx + s * w / 2, y + 0.05, cz], rot: [Math.PI / 2, 0, 0], color: 0x7a5232 });
  }
  const F = boxFaces(w + 0.1, d + 0.1, 0.05, cx, cz);
  doorway(kit, F.front, 0.24, { w: 0.24, h: 0.46, col: GREEN, frame: POST, steps: 1 });
  const st: WallStyle = { timber: false, timberCol: 0, frameCol: 0xe8dcc0, shutterCol: GREEN, flowerBoxes: true, litChance: 0.7, rnd };
  windowAt(kit, F.front, -0.28, 0.38, st);
  windowAt(kit, F.left, 0, 0.38, st);
  windowAt(kit, F.right, 0, 0.38, st);
  const roof = gableRoof(kit, snow, { key: "wood", color: 0x5f4a36, length: w + 0.1, span: d + 0.1, eaveY: h + 0.05, pitch: 1.1, cx, cz, gableKey: "planks", gableColor: 0x8a6540, gableTimber: null, overhang: 0.16, thick: 0.06, trim: GREEN });
  c.chimneys.push(chimney(kit, snow, cx - 0.3, cz - 0.1, roof.ridgeY - 0.3, roof.ridgeY + 0.16, "stone", 0x9d9486));
  // antlers over the door
  for (const s of [-1, 1]) {
    kit.add("paint", cyl(0.008, 0.012, 0.16, 6), { pos: [0.24 + s * 0.045, 0.58, 0.04], rot: [0.2, 0, -s * 0.6], color: 0xe8dcc0, matrix: F.front });
    kit.add("paint", cyl(0.005, 0.008, 0.08, 6), { pos: [0.24 + s * 0.08, 0.62, 0.05], rot: [0.2, 0, s * 0.3], color: 0xe8dcc0, matrix: F.front });
  }
  // spades leaning on the wall, stakes in a bundle
  for (let i = 0; i < 2; i++) {
    kit.add("wood", cyl(0.012, 0.012, 0.44, 6), { pos: [cx + w / 2 + 0.12, 0.23, cz - 0.1 + i * 0.12], rot: [0, 0, 0.2], color: 0x9b7650 });
    kit.add("metal", box(0.012, 0.12, 0.08), { pos: [cx + w / 2 + 0.165, 0.05, cz - 0.1 + i * 0.12], rot: [0, 0, 0.2], color: 0x6a6e72 });
  }
  const rows = stage >= 2 ? 4 : 1, x0 = -W / 2 + 0.2, x1 = W / 2 - 0.2;
  // seed bed (stage 1: one row) or nursery with four rows behind a fence
  for (let r = 0; r < rows; r++) {
    const z = D / 2 - 0.2 - r * 0.17;
    kit.add("paint", box(stage >= 2 ? x1 - x0 : 0.8, 0.03, 0.12), { pos: [stage >= 2 ? (x0 + x1) / 2 : x0 + 0.4, 0.015, z], color: 0x5a4028 });
    const n = stage >= 2 ? 11 : 5;
    for (let i = 0; i < n; i++) {
      const x = x0 + 0.08 + i * (((stage >= 2 ? x1 - x0 : 0.8) - 0.16) / (n - 1)), s = 0.7 + rnd() * 0.5 + r * 0.12;
      kit.add("wood", cyl(0.005, 0.007, 0.06 * s, 5), { pos: [x, 0.05, z], color: LOG });
      kit.add("paint", new THREE.ConeGeometry(0.035 * s, 0.11 * s, 6), { pos: [x, 0.07 + 0.055 * s, z], color: r % 2 ? 0x4f8a3e : 0x3c7040 });
    }
  }
  if (stage >= 2) { fence(kit, x0 - 0.08, D / 2 - 0.06, x1 + 0.08, D / 2 - 0.06); fence(kit, x1 + 0.08, D / 2 - 0.06, x1 + 0.08, D / 2 - 0.86); }
}
