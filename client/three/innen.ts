// [Inside] The lifted roof: when a house is selected its model makes way for a furnished ground floor (hearth, table, beds, a corner for
// the trade, things that show wealth and heirlooms) with the people who are really inside. Every housing tier (hut … town house) has its own look.
import * as THREE from "three";
import type { AgentInfo, AgentState, Building, Job, ShopKind } from "../../shared/protocol.ts";
import { Mx, box, cyl, merged, type Part } from "./bits.ts";
import { rng, strSeed } from "./models/kit.ts";

export interface HouseInside { heirlooms: string[]; /** [Studio] painted portraits on the wall */ portraits?: number; shop?: ShopKind; /** [Furniture] by the joiner; "~" at the end = home-made and crooked */ furn?: string[] }
/** people inside are drawn smaller than outside, so that a family fits around the table */
export const INSIDE_SCALE = 0.82;
const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, side: THREE.DoubleSide });
const WOOD = 0x7a5534, DARK = 0x4a3222, IRON = 0x33343a, CLAY = 0xb5714a, CREAM = 0xe8dcc0, STONE = 0x8d8a84;
const QUILT = [0x9a3b34, 0x35577a, 0x4f7a4a, 0xb98a3a, 0x7a4a72, 0x3f7272];
/** walls and floor per tier: hut, timber-frame house, burgher house, town house */
const TIER = [
  { floor: 0x8a6b48, plank: 0x7d6040, wall: 0xb89a70, cap: 0x5c452e }, { floor: 0x9a7348, plank: 0x8a663e, wall: 0xe6d8bc, cap: 0x5a3a24 },
  { floor: 0xa87e50, plank: 0x966f45, wall: 0xe9dfc8, cap: 0x7d6a58 }, { floor: 0xb08a5c, plank: 0x8a5f3a, wall: 0xdfe4dc, cap: 0x8a8378 },
];
type Trade = "cloth" | "smith" | "bake" | "books" | "herbs" | "field" | "wood" | "hunt" | "clay" | "trade";
const TRADE: Partial<Record<Job, Trade>> = {
  weaver: "cloth", tanner: "cloth", shepherd: "cloth", smith: "smith", miner: "smith", charcoaler: "smith", baker: "bake", miller: "bake", brewer: "bake", innkeeper: "bake", scholar: "books", teacher: "books", priest: "books", monk: "books",
  healer: "herbs", farmer: "field", woodcutter: "wood", carpenter: "wood", forester: "wood", hunter: "hunt", watchman: "hunt", explorer: "hunt", potter: "clay", merchant: "trade",
};
interface Slot { x: number; z: number; f: AgentState["facing"] }

export class Interior {
  readonly root = new THREE.Group();
  readonly beds: Slot[] = []; readonly seats: Slot[] = []; readonly hearth: Slot; readonly work: Slot; readonly stand: Slot[] = [];
  private fire: THREE.Mesh; private light: THREE.PointLight; private sleepers: THREE.Mesh[] = []; private hx: number; private hz: number; private spots = new Map<string, Slot>();
  constructor(readonly b: Building, residents: AgentInfo[], inside: HouseInside, W: number, D: number) {
    const r = rng(strSeed(b.id + "#in")), tier = Math.min(3, Math.max(0, (b.stufe ?? 1) - 1)), wealth = b.look?.tier ?? 1, C = TIER[tier]!, P: Part[] = [], hx = (this.hx = W / 2 - 0.06), hz = (this.hz = D / 2 - 0.06), H = 0.42;
    const add = (g: THREE.BufferGeometry, c: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => P.push([g, c, Mx(x, y, z, rx, ry, rz)]);
    // floor: beaten earth in a hut, boards elsewhere
    add(box(hx * 2, 0.06, hz * 2), C.floor, 0, 0.03, 0); if (tier) for (let x = -hx + 0.1; x < hx; x += 0.2) add(box(0.012, 0.004, hz * 2 - 0.02), C.plank, x, 0.062, 0); else for (let i = 0; i < 26; i++) add(box(0.12, 0.004, 0.008), 0xc9a868, (r() - 0.5) * hx * 1.8, 0.063, (r() - 0.5) * hz * 1.8, 0, r() * 3, 0);
    // walls, cut low at the front so that one can look in
    const wall = (w: number, h: number, d: number, x: number, z: number) => { add(box(w, h, d), C.wall, x, h / 2, z); add(box(w + 0.02, 0.025, d + 0.02), C.cap, x, h + 0.012, z); };
    wall(hx * 2, H, 0.07, 0, -hz); wall(0.07, H, hz * 2, -hx, 0); wall(0.07, H, hz * 2, hx, 0); wall(hx - 0.18, 0.13, 0.07, -(hx + 0.18) / 2, hz); wall(hx - 0.18, 0.13, 0.07, (hx + 0.18) / 2, hz);
    if (tier) for (const [x, z] of [[-hx, -hz], [hx, -hz], [-hx, hz], [hx, hz]] as const) add(box(0.09, z > 0 ? 0.2 : H + 0.04, 0.09), C.cap, x, (z > 0 ? 0.2 : H + 0.04) / 2, z);
    for (const x of [-hx * 0.45, hx * 0.45]) { add(box(0.24, 0.18, 0.02), 0x9fc3cf, x, 0.27, -hz + 0.04); add(box(0.26, 0.015, 0.03), C.cap, x, 0.27, -hz + 0.045); }
    // hearth on the right wall: open fire in a hut, a brick hearth, a tiled stove for the wealthy
    const fx = hx - 0.17, fz = -hz * 0.12; this.hearth = { x: fx - 0.27, z: fz, f: "e" };
    if (tier === 0) { for (let i = 0; i < 9; i++) add(cyl(0.035, 0.04, 0.05, 6), STONE, fx - 0.05 + Math.cos(i * 0.7) * 0.12, 0.085, fz + Math.sin(i * 0.7) * 0.12); add(cyl(0.05, 0.035, 0.07, 10), IRON, fx - 0.05, 0.23, fz); for (const s of [-1, 1]) add(box(0.012, 0.26, 0.012), IRON, fx - 0.05, 0.19, fz + s * 0.13); add(box(0.012, 0.012, 0.28), IRON, fx - 0.05, 0.32, fz); }
    else if (tier < 3) { add(box(0.24, 0.13, 0.38), CLAY, fx, 0.125, fz); add(box(0.24, 0.3, 0.06), CLAY, fx, 0.33, fz - 0.17); add(box(0.24, 0.3, 0.06), CLAY, fx, 0.33, fz + 0.17); add(box(0.27, 0.05, 0.42), 0x9a5a3a, fx, 0.5, fz); add(cyl(0.05, 0.04, 0.06, 10), IRON, fx, 0.25, fz + 0.08); }
    else { add(box(0.26, 0.46, 0.34), 0x3f7a6a, fx, 0.29, fz); for (let y = 0; y < 4; y++) for (let z = 0; z < 3; z++) add(box(0.01, 0.09, 0.09), 0x5a9a86, fx - 0.135, 0.13 + y * 0.11, fz - 0.11 + z * 0.11); add(box(0.3, 0.04, 0.38), 0x2f5a50, fx, 0.54, fz); add(box(0.02, 0.1, 0.12), IRON, fx - 0.14, 0.17, fz); }
    this.fire = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.14, 7), new THREE.MeshBasicMaterial({ color: 0xffa040 })); this.fire.position.set(tier === 0 ? fx - 0.05 : tier < 3 ? fx - 0.04 : fx - 0.14, tier < 3 ? 0.2 : 0.17, fz - (tier && tier < 3 ? 0.05 : 0)); if (tier === 3) this.fire.scale.setScalar(0.5);
    this.light = new THREE.PointLight(0xffb060, 1, 3.4, 1.7); this.light.position.set(fx - 0.35, 0.6, fz);
    // logs and pots beside it
    for (let i = 0; i < 4; i++) add(cyl(0.022, 0.022, 0.2, 6), 0x8a6240, fx, 0.085 + (i > 2 ? 0.04 : 0), fz + 0.3 + (i % 3) * 0.045, 0, 0, Math.PI / 2);
    add(box(0.05, 0.015, 0.36), WOOD, hx - 0.07, 0.36, fz + 0.45); for (let i = 0; i < 3; i++) add(cyl(0.022, 0.016, 0.04, 8), [CLAY, CREAM, 0x8a9aa0][i]!, hx - 0.07, 0.39, fz + 0.34 + i * 0.1);
    // beds along the back wall, couples share a wide one
    const pairs = new Set<string>(), n = residents.length; let list: { wide: boolean }[] = []; for (const a of [...residents].sort((p, q) => Number(p.job === "child") - Number(q.job === "child"))) { const kid = a.job === "child"; if (kid) list.push({ wide: false }); else if (pairs.size % 2 === 0) { pairs.add(a.id); list.push({ wide: false }); } else { pairs.add(a.id); const o = [...list].reverse().find((q) => !q.wide); if (o) o.wide = true; } }
    if (!n) list = [{ wide: true }]; const width = (q: { wide: boolean }) => (q.wide ? 0.4 : 0.24), room = hx * 2 - 0.2; let sum = list.reduce((m, q) => m + width(q) + 0.05, 0); const k = Math.min(1, room / sum), k0 = k; let x = -hx + 0.1; sum = 0;
    for (const [i, q] of list.entries()) {
      const w = width(q) * k, cx = x + w / 2, z = -hz + 0.34, col = QUILT[Math.floor(r() * QUILT.length)]!; x += w + 0.05 * k;
      if (tier === 0) { add(box(w, 0.07, 0.5), 0xc9a868, cx, 0.095, z); } else { add(box(w, 0.1, 0.52), WOOD, cx, 0.11, z); add(box(w, 0.2, 0.03), DARK, cx, 0.17, z - 0.26); add(box(w * 0.94, 0.05, 0.48), CREAM, cx, 0.18, z); }
      const y = tier === 0 ? 0.14 : 0.215; add(box(w * 0.96, 0.035, 0.3), col, cx, y, z + 0.09); add(box(w * 0.7, 0.04, 0.09), 0xf4eee0, cx, y, z - 0.18);
      if (inside.heirlooms.includes("quilt") && i === 0) for (let a = 0; a < 4; a++) for (let c = 0; c < 4; c++) add(box(w * 0.21, 0.006, 0.065), QUILT[(a * 3 + c * 5) % QUILT.length]!, cx - w * 0.34 + a * w * 0.225, y + 0.021, z - 0.02 + c * 0.072);
      if (wealth >= 3 && tier >= 2 && q.wide) { for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) add(box(0.02, 0.4, 0.02), DARK, cx + dx * w / 2, 0.26, z + dz * 0.25); add(box(w + 0.03, 0.02, 0.54), 0x8a2e34, cx, 0.46, z); }
      this.beds.push({ x: cx - (q.wide ? w * 0.23 : 0), z, f: "s" }); if (q.wide) this.beds.push({ x: cx + w * 0.23, z, f: "s" });
    }
    // table with benches or chairs, a rug if they can afford one
    const tx = 0.02, tz = hz * 0.34, tw = Math.min(0.62, 0.3 + n * 0.05); if (wealth >= 2) { add(box(tw + 0.45, 0.008, 0.66), wealth > 2 ? 0x8a2e34 : 0x4a6a7a, tx, 0.066, tz); add(box(tw + 0.33, 0.009, 0.54), wealth > 2 ? 0xc9a050 : 0xb9a888, tx, 0.068, tz); add(box(tw + 0.27, 0.01, 0.48), wealth > 2 ? 0x8a2e34 : 0x4a6a7a, tx, 0.07, tz); }
    add(box(tw, 0.025, 0.28), WOOD, tx, 0.235, tz); for (const s of [-1, 1]) for (const c of [-1, 1]) add(box(0.025, 0.17, 0.025), DARK, tx + s * (tw / 2 - 0.03), 0.145, tz + c * 0.11);
    for (const s of [-1, 1]) if (wealth < 2) { add(box(tw, 0.02, 0.09), WOOD, tx, 0.145, tz + s * 0.25); for (const c of [-1, 1]) add(box(0.02, 0.08, 0.08), DARK, tx + c * (tw / 2 - 0.05), 0.1, tz + s * 0.25); } else for (const c of [-1, 1]) { add(box(0.11, 0.02, 0.1), WOOD, tx + c * tw * 0.27, 0.15, tz + s * 0.25); add(box(0.11, 0.14, 0.015), DARK, tx + c * tw * 0.27, 0.22, tz + s * 0.3); }
    add(cyl(0.03, 0.022, 0.035, 10), CLAY, tx, 0.265, tz); add(cyl(0.05, 0.05, 0.012, 12), CREAM, tx - tw * 0.3, 0.254, tz + 0.05); add(box(0.09, 0.04, 0.05), 0xc98a4a, tx + tw * 0.28, 0.265, tz - 0.03);
    if (inside.heirlooms.includes("cup")) add(cyl(0.022, 0.014, 0.05, 10), 0xaab4bc, tx + 0.08, 0.27, tz + 0.06);
    for (let i = 0; i < 6; i++) this.seats.push({ x: tx + (i % 3 - 1) * tw * 0.38, z: tz + (i < 3 ? -0.27 : 0.27), f: i < 3 ? "s" : "n" });
    // the corner for the trade, front left
    const main = residents.find((a) => a.job !== "child" && a.job !== "elder"), cx = -hx + 0.22, cz = hz * 0.42; this.work = { x: cx + 0.24, z: cz, f: "w" }; this.trade(add, inside.shop ? SHOP_TRADE[inside.shop] : TRADE[main?.job ?? "farmer"] ?? "field", cx, cz, r);
    if (inside.shop) { add(box(0.12, 0.17, 0.5), WOOD, cx + 0.12, 0.145, cz); add(box(0.15, 0.02, 0.54), DARK, cx + 0.12, 0.24, cz); this.work.x = cx - 0.02; this.work.f = "e"; }
    // [Furniture] what the joiner has carried in, or somebody has built without help: then it leans, with a folded letter under one leg
    for (const f of inside.furn ?? []) {
      const bad = f.endsWith("~"), k = bad ? f.slice(0, -1) : f, W0 = bad ? 0xb08a5c : 0x8a4a2c, W1 = bad ? 0x9a7448 : 0x6e3820, at = (px: number, pz: number, ry: number) => { const m = Mx(px, 0.06, pz, 0, ry, bad ? 0.13 : 0); if (bad) P.push([box(0.04, 0.012, 0.03), CREAM, m.clone().multiply(Mx(0.07, 0.004, 0.05))]); return (g: THREE.BufferGeometry, c: number, x: number, y: number, z: number, rx = 0, ry2 = 0, rz = 0) => P.push([g, c, m.clone().multiply(Mx(x, y, z, rx, ry2, rz))]); };
      if (k === "dresser") { const p = at(-hx + 0.12, -hz * 0.12, Math.PI / 2); p(box(0.36, 0.2, 0.14), W0, 0, 0.1, 0); for (let i = 0; i < 4; i++) { p(box(0.155, 0.075, 0.01), W1, (i % 2 - 0.5) * 0.17, 0.055 + Math.floor(i / 2) * 0.09, 0.072); p(cyl(0.008, 0.008, 0.012, 7), 0xd9a441, (i % 2 - 0.5) * 0.17, 0.055 + Math.floor(i / 2) * 0.09, 0.08, Math.PI / 2); } for (let i = 0; i < 3; i++) p(cyl(0.042, 0.042, 0.008, 14), i % 2 ? 0x9fc3cf : 0xf4eee0, -0.11 + i * 0.11, 0.243, -0.03, Math.PI / 2 - 0.2); }
      else if (k === "rocker") { const p = at(hx - 0.42, fz + 0.36, -0.9); for (const s of [-1, 1]) { p(new THREE.TorusGeometry(0.2, 0.008, 5, 12, 1.4), W1, s * 0.07, 0.205, 0, 0, Math.PI / 2, -Math.PI / 2 - 0.7); for (const q of [-0.05, 0.06]) p(box(0.012, 0.12, 0.012), W0, s * 0.07, 0.07, q); p(box(0.013, 0.012, 0.14), W1, s * 0.08, 0.2, 0.01); } p(box(0.165, 0.014, 0.15), W0, 0, 0.13, 0); for (let i = 0; i < 4; i++) p(box(0.018, 0.2, 0.009), W0, -0.055 + i * 0.037, 0.24, -0.085, -0.2); p(box(0.17, 0.03, 0.012), W1, 0, 0.34, -0.105, -0.2); p(box(0.13, 0.02, 0.12), QUILT[1]!, 0, 0.147, 0.005); }
      else if (k === "cradle") { const p = at(-hx * 0.42, -hz + 0.8, 0.35); p(box(0.24, 0.02, 0.13), W0, 0, 0.055, 0); for (const s of [-1, 1]) { p(box(0.24, 0.09, 0.012), W0, 0, 0.095, s * 0.07, s * 0.2); p(box(0.014, s > 0 ? 0.11 : 0.17, 0.15), W1, s * 0.12, s > 0 ? 0.1 : 0.13, 0); p(new THREE.TorusGeometry(0.1, 0.009, 5, 10, 1.6), W1, s * 0.09, 0.11, 0, 0, Math.PI / 2, -Math.PI / 2 - 0.8); } p(box(0.2, 0.035, 0.11), 0xf4eee0, 0, 0.085, 0); p(box(0.12, 0.03, 0.12), QUILT[5]!, 0.04, 0.11, 0); }
      else if (k === "shelf") { const p = at(hx - 0.09, -hz + 0.36, -Math.PI / 2); for (const y of [0.25, 0.36]) p(box(0.4, 0.014, 0.08), W0, 0, y, 0); for (const s of [-1, 1]) p(box(0.014, 0.17, 0.08), W1, s * 0.19, 0.3, 0); for (let i = 0; i < 6; i++) p(i % 2 ? cyl(0.018, 0.014, 0.045, 8) : box(0.022, 0.06, 0.05), [CLAY, 0x7a2a2a, CREAM, 0x2f4f6a, 0x8a9aa0, 0x4a6a3a][i]!, -0.14 + i * 0.055, 0.285, 0); p(cyl(0.028, 0.02, 0.04, 9), CLAY, 0.08, 0.388, 0); }
      else if (k === "bench") { const p = at(tx - tw / 2 - 0.2, tz, Math.PI / 2); p(box(0.46, 0.018, 0.12), W0, 0, 0.1, 0); p(box(0.46, 0.13, 0.014), W1, 0, 0.18, -0.06); p(box(0.12, 0.018, 0.2), W0, -0.17, 0.1, 0.14); p(box(0.014, 0.13, 0.26), W1, -0.23, 0.18, 0.07); for (const [a, b] of [[-0.2, -0.04], [0.2, -0.04], [0.2, 0.04], [-0.2, 0.22], [-0.13, 0.22]] as const) p(box(0.016, 0.1, 0.016), W1, a, 0.05, b); p(box(0.2, 0.014, 0.1), 0x9a3b34, 0.08, 0.114, 0); }
      else if (k === "bed" && this.beds[0]) { const p = at(this.beds[0].x, -hz + 0.075, 0), q = Math.min(0.42, list[0]!.wide ? 0.4 * k0 : 0.24 * k0); p(box(q, 0.3, 0.025), W0, list[0]!.wide ? q * 0.23 : 0, 0.15, 0); p(cyl(q * 0.36, q * 0.36, 0.024, 18), W0, list[0]!.wide ? q * 0.23 : 0, 0.3, 0, Math.PI / 2); for (const s of [-1, 1]) p(new THREE.SphereGeometry(0.02, 8, 6), 0xd9a441, (list[0]!.wide ? q * 0.23 : 0) + s * q / 2, 0.32, 0); p(new THREE.SphereGeometry(0.022, 8, 6).scale(1, 1, 0.4), 0xc8392c, list[0]!.wide ? q * 0.23 : 0, 0.33, 0.014); }
    }
    // what they own
    add(box(0.26, 0.13, 0.15), inside.heirlooms.includes("chest") ? 0x9a5a30 : DARK, hx - 0.2, 0.125, hz - 0.2); add(box(0.27, 0.025, 0.16), IRON, hx - 0.2, 0.17, hz - 0.2); if (inside.heirlooms.includes("chest")) for (const s of [-1, 0, 1]) add(cyl(0.025, 0.025, 0.01, 8), 0xd9a441, hx - 0.2 + s * 0.08, 0.12, hz - 0.12, Math.PI / 2);
    for (let i = 0; i < Math.min(4, inside.portraits ?? 0); i++) { const x = tx - 0.27 + i * 0.18, z = -hz + 0.02, y = 0.44 + (i % 2) * 0.03; add(box(0.12, 0.15, 0.012), 0xd0a038, x, y, z); add(box(0.095, 0.125, 0.014), [0x3a4a3a, 0x4a3a52, 0x5a3a2c, 0x2f4458][i]!, x, y, z + 0.002); add(box(0.055, 0.04, 0.014), [0xa83a30, 0x3a6aa8, 0x6a8a3a, 0x8a5a9a][i]!, x, y - 0.042, z + 0.004); add(cyl(0.02, 0.02, 0.014, 10), [0xe8b890, 0xc89068, 0xf0c8a8, 0xa87048][i]!, x, y + 0.005, z + 0.005, Math.PI / 2); add(box(0.044, 0.014, 0.014), [0x3a2418, 0xc8c0b0, 0x7a4a20, 0x1c1a18][i]!, x, y + 0.024, z + 0.006); } // [Studio]
    if (inside.heirlooms.includes("fiddle")) { add(cyl(0.04, 0.04, 0.025, 10), 0xa65a2a, -hx + 0.05, 0.27, -0.02, 0, 0, Math.PI / 2); add(cyl(0.032, 0.032, 0.025, 10), 0xa65a2a, -hx + 0.05, 0.32, -0.02, 0, 0, Math.PI / 2); add(box(0.015, 0.13, 0.015), DARK, -hx + 0.05, 0.39, -0.02); }
    if (inside.heirlooms.includes("hammer")) { add(box(0.015, 0.14, 0.015), 0xc9a878, -hx + 0.05, 0.28, 0.12); add(box(0.03, 0.035, 0.08), IRON, -hx + 0.05, 0.35, 0.12); }
    if (inside.heirlooms.includes("knife")) { add(box(0.008, 0.02, 0.1), 0xc4ccd2, -hx + 0.05, 0.3, 0.24); add(box(0.014, 0.024, 0.05), 0xd8c49a, -hx + 0.05, 0.3, 0.32); }
    if (inside.heirlooms.includes("book")) { add(box(0.12, 0.015, 0.05), WOOD, hx - 0.2, 0.19, hz - 0.2); add(box(0.08, 0.025, 0.06), 0x7a2a2a, hx - 0.2, 0.205, hz - 0.2, 0, 0.3, 0); }
    if (inside.heirlooms.includes("ring")) { add(box(0.05, 0.02, 0.05), 0x5a2a5a, hx - 0.28, 0.195, hz - 0.2); P.push([new THREE.TorusGeometry(0.012, 0.004, 6, 12), 0xdfe6ea, Mx(hx - 0.28, 0.215, hz - 0.2)]); }
    if (wealth >= 2) { add(box(0.02, 0.14, 0.18), 0xc9a050, -hx + 0.045, 0.3, -hz * 0.45); add(box(0.024, 0.11, 0.15), 0x5a7a6a, -hx + 0.046, 0.3, -hz * 0.45); } if (wealth >= 3) { for (let i = 0; i < 6; i++) add(cyl(0.008, 0.008, 0.05, 6), 0xf6eecb, tx + Math.cos(i * 1.05) * 0.1, 0.27, tz + Math.sin(i * 1.05) * 0.06); add(box(0.2, 0.4, 0.09), 0x6a3a22, -hx * 0.05 + hx * 0.62, 0.26, -hz + 0.62); }
    if (wealth === 0) add(cyl(0.05, 0.04, 0.09, 9), WOOD, hx - 0.14, 0.1, -hz + 0.2);
    for (const [sx, sz] of [[-0.3, 0.02], [0.35, 0.1], [0.1, -0.05], [-0.1, 0.72], [0.45, 0.7], [-0.45, -0.1]] as const) this.stand.push({ x: sx * hx, z: sz * hz, f: sz > 0.5 ? "n" : "s" });
    const m = new THREE.Mesh(merged(P), mat); m.castShadow = m.receiveShadow = true; this.root.add(m, this.fire, this.light); this.root.userData.buildingId = b.id;
  }
  private trade(add: (g: THREE.BufferGeometry, c: number, x: number, y: number, z: number, rx?: number, ry?: number, rz?: number) => void, t: Trade, x: number, z: number, r: () => number) {
    const shelf = (cols: number[], tall: number) => { for (let k = 0; k < 2; k++) { add(box(0.1, 0.015, 0.42), WOOD, x - 0.1, 0.2 + k * 0.14, z); for (let i = 0; i < 7; i++) add(box(0.06, tall * (0.7 + r() * 0.3), 0.035), cols[Math.floor(r() * cols.length)]!, x - 0.1, 0.21 + k * 0.14 + tall * 0.42, z - 0.17 + i * 0.056); } };
    switch (t) {
      case "cloth": for (const s of [-1, 1]) add(box(0.03, 0.36, 0.03), WOOD, x, 0.24, z + s * 0.16); for (const y of [0.12, 0.4]) add(box(0.03, 0.03, 0.36), DARK, x, y, z); add(box(0.008, 0.26, 0.28), 0xc9b48a, x, 0.26, z); add(box(0.01, 0.1, 0.28), 0x9a3b34, x, 0.18, z); add(cyl(0.05, 0.05, 0.06, 10), CREAM, x + 0.02, 0.09, z + 0.27); break;
      case "smith": add(cyl(0.05, 0.07, 0.12, 8), WOOD, x, 0.12, z); add(box(0.08, 0.05, 0.18), IRON, x, 0.21, z); for (let i = 0; i < 4; i++) { add(box(0.012, 0.14, 0.012), 0xb08a5a, x - 0.13, 0.28, z - 0.15 + i * 0.1); add(box(0.02, 0.03, 0.05), IRON, x - 0.13, 0.35, z - 0.15 + i * 0.1); } break;
      case "bake": add(box(0.16, 0.16, 0.4), WOOD, x, 0.14, z); for (let i = 0; i < 4; i++) add(cyl(0.035, 0.04, 0.035, 9), 0xc98a4a, x, 0.24, z - 0.14 + i * 0.095); add(cyl(0.07, 0.08, 0.15, 9), 0xe4d8bc, x - 0.02, 0.135, z + 0.3); break;
      case "books": shelf([0x7a2a2a, 0x2f4f6a, 0x4a6a3a, 0x8a6a3a, 0x5a3a5a], 0.09); add(box(0.14, 0.02, 0.24), WOOD, x + 0.04, 0.2, z); add(box(0.08, 0.008, 0.11), 0xf4eee0, x + 0.04, 0.214, z); break;
      case "herbs": shelf([0x8aa06a, 0xc9b48a, 0xa0522d, 0x6a8aa0], 0.06); for (let i = 0; i < 4; i++) add(cyl(0.005, 0.03, 0.1, 6), [0x6a8a3a, 0x8a7ab0, 0xb0a040, 0x5a7a3a][i]!, x - 0.1, 0.42, z - 0.15 + i * 0.1); break;
      case "wood": add(box(0.14, 0.03, 0.42), WOOD, x, 0.2, z); for (const s of [-1, 1]) add(box(0.1, 0.13, 0.03), DARK, x, 0.125, z + s * 0.17); for (let i = 0; i < 3; i++) add(box(0.03, 0.02, 0.4), 0xc9a06a, x - 0.13 + i * 0.012, 0.09 + i * 0.022, z + 0.02); add(box(0.012, 0.2, 0.012), 0xb08a5a, x - 0.14, 0.3, z - 0.1); add(box(0.015, 0.05, 0.06), 0x9aa4aa, x - 0.14, 0.39, z - 0.08); break;
      case "hunt": add(new THREE.TorusGeometry(0.14, 0.01, 5, 14, Math.PI), 0x8a5a30, x - 0.14, 0.3, z, 0, Math.PI / 2, Math.PI / 2); add(box(0.2, 0.012, 0.3), 0x8a6a48, x + 0.03, 0.068, z); for (let i = 0; i < 4; i++) add(box(0.008, 0.18, 0.008), 0xc9b48a, x - 0.1 + i * 0.015, 0.16, z + 0.27, 0.12, 0, 0); break;
      case "clay": add(cyl(0.09, 0.09, 0.02, 14), STONE, x, 0.2, z); add(cyl(0.02, 0.02, 0.14, 8), WOOD, x, 0.13, z); add(cyl(0.035, 0.045, 0.08, 10), CLAY, x, 0.25, z); shelf([CLAY, 0x9a5a3a, CREAM, 0x5a7a86], 0.07); break;
      case "trade": for (let i = 0; i < 4; i++) add(box(0.13, 0.12, 0.13), [WOOD, 0x8a6240, 0x6a4a2e, WOOD][i]!, x - 0.03 + (i % 2) * 0.03, 0.12 + (i > 2 ? 0.12 : 0), z - 0.17 + (i % 3) * 0.16); add(cyl(0.028, 0.028, 0.24, 8), 0x9a3b34, x + 0.12, 0.09, z + 0.22, Math.PI / 2); break;
      default: for (const [i, c] of [0xd9c08a, 0xcfae74, 0xd9c08a].entries()) add(cyl(0.05, 0.07, 0.15, 9), c, x - 0.03, 0.135, z - 0.16 + i * 0.14); add(box(0.012, 0.34, 0.012), 0xb08a5a, x - 0.13, 0.24, z + 0.24, 0.1, 0, 0); add(box(0.012, 0.02, 0.1), IRON, x - 0.13, 0.41, z + 0.27); add(cyl(0.07, 0.055, 0.07, 10), 0xa88050, x + 0.13, 0.1, z + 0.2);
    }
  }
  /** where everybody is; sleepers are drawn as somebody under a blanket (returned without a slot) */
  place(people: { id: string; info: AgentInfo; st: AgentState }[]): Map<string, Slot> {
    const out = this.spots; out.clear(); const L = [...people].sort((a, b) => a.id < b.id ? -1 : 1), sleep = L.filter((p) => p.st.activity === "sleeping"), up = L.filter((p) => p.st.activity !== "sleeping"), cross = up.filter((p) => p.st.emotion === "anger" && p.st.intensity > 0.4);
    this.lie(sleep.slice(0, this.beds.length).map((p) => p.info)); let seat = 0, st = 0, cook = false, work = false;
    if (cross.length > 1) { out.set(cross[0]!.id, { x: -0.13, z: 0, f: "e" }); out.set(cross[1]!.id, { x: 0.13, z: 0, f: "w" }); } // two who quarrel stand in the middle of the room
    for (const p of up) {
      if (out.has(p.id)) continue; const kid = p.info.job === "child", a = p.st.activity;
      if (!cook && !kid && (a === "idle" || a === "eating") && up.length > 1) { cook = true; out.set(p.id, this.hearth); continue; }
      if (!work && !kid && (a === "working" || a === "trading" || a === "learning")) { work = true; out.set(p.id, this.work); continue; }
      if (["eating", "talking", "drinking", "idle"].includes(a) && seat < this.seats.length) { out.set(p.id, this.seats[seat++]!); continue; }
      out.set(p.id, this.stand[st++ % this.stand.length]!);
    }
    for (const p of sleep.slice(this.beds.length)) out.set(p.id, this.stand[st++ % this.stand.length]!); return out;
  }
  private lieKey = "";
  private lie(L: AgentInfo[]) {
    const key = L.map((a) => a.id).join(); if (key === this.lieKey) return; this.lieKey = key; for (const m of this.sleepers) { this.root.remove(m); m.geometry.dispose(); } this.sleepers = [];
    L.forEach((a, i) => { const b = this.beds[i]!, k = a.job === "child" ? 0.7 : 1, hut = (this.b.stufe ?? 1) === 1, y = hut ? 0.16 : 0.235, m = new THREE.Mesh(merged([[new THREE.SphereGeometry(0.042 * k, 10, 8), new THREE.Color(a.look.skin).getHex(), Mx(b.x, y + 0.045, b.z - 0.17)], [new THREE.SphereGeometry(0.046 * k, 10, 8), new THREE.Color(a.look.hair).getHex(), Mx(b.x, y + 0.05, b.z - 0.185)], [new THREE.CapsuleGeometry(0.058 * k, 0.2 * k, 4, 8), QUILT[strSeed(a.id) % QUILT.length]!, Mx(b.x, y + 0.02, b.z + 0.03, Math.PI / 2)]]), mat); m.castShadow = true; this.root.add(m); this.sleepers.push(m); });
  }
  /** local slot → world */
  world(s: { x: number; z: number }, out: THREE.Vector3) { return out.set(Math.max(-this.hx, Math.min(this.hx, s.x)), 0.06, Math.max(-this.hz, Math.min(this.hz, s.z))).applyMatrix4(this.root.matrixWorld); }
  update(t: number, night: number, dark: boolean) { const f = 1 + Math.sin(t * 9) * 0.12 + Math.sin(t * 23) * 0.07; this.fire.scale.y = f * ((this.b.stufe ?? 1) === 4 ? 0.5 : 1); this.light.intensity = (dark ? 0.35 : 0.5 + night * 1.6) * f; }
  dispose() { this.root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); if (m.material !== mat) (m.material as THREE.Material).dispose(); } }); }
}
const SHOP_TRADE: Record<ShopKind, Trade> = { apothecary: "herbs", bookbinder: "books", tailor: "cloth", goldsmith: "smith", hatter: "cloth", confectioner: "bake", clockmaker: "wood", chandler: "trade" };
