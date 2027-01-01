// [Smaller download] What only a grown town shows: canal, steam, railway, gas light, theatre, wires, tram, radio, motor car, flying machine, park, signal tower,
// fountain and pipes, chocolate, cable car, palm house, steamer, detective, ski hill, tube mail, surveyor and steam shovel. Part of stadt.ts, which is
// fetched once the village has one of these things (models/arten.ts).
import * as THREE from "three";
import type { Building, CanalView, Stats, WorldMap } from "../../shared/protocol.ts";
import type { AgentView } from "../state.ts";
import { Mx, box, cyl, merged, type Part } from "./bits.ts";
import { Steam } from "./freuden3d.ts";
import { doorRotation } from "./buildings.ts";
import { Plume, coach, flywheel } from "./dampf3d.ts";
import { along, indexAt, lengths, loco, steps, track, wagon, type Step } from "./bahn3d.ts";
import { haystack } from "./sommer3d.ts";
import { Drops, barrier, hedges, puddle, statue, taps } from "./wasserspiel3d.ts";
import { BASIN } from "./models/wasserspiel.ts";
import { CX } from "./dampfer3d.ts";
import { boom, doubleFence, flags, seats, shovelBase, shovelTop, stick, stones, tripod, wrongHole } from "./umbau3d.ts";
import { PARK } from "./models/umbau.ts";
import { PIPES, SOUP } from "./models/rohr.ts";
import { PALM } from "./models/dampfer.ts";
import { steamerAt } from "../../shared/dampfer.ts";
import { flightAt } from "../../shared/flug.ts";
import { carAt } from "../../shared/auto.ts";
import { round, tramAt, type Leg } from "../../shared/tram.ts";
import { note } from "./garten3d.ts";
import { arcs } from "./bogen3d.ts";
import { telegraph } from "./draht3d.ts";
import { plane, propeller } from "./flieger3d.ts";
import { balloon, carpet, crew, fireBowls, poster } from "./gas3d.ts";
import { LAMP, beam } from "./leuchtfeuer3d.ts";
import { HUB, POND, Wheel, rowBoat } from "./rad3d.ts";
import { bulbs, car, phoneLines, tramChain, tramTrack } from "./schiene3d.ts";
import { FUNNEL, PADDLE, funnel, goat, lampions, paddle, paper, pier, queen, shoal, steamer, vine } from "./schiff3d.ts";
import { Cabins, Line, clearance, sticky, summit, syrup } from "./seil3d.ts";
import { avalanche, capsule, haystack as finishHay, lens, onSlope, skier, slope, trail, tubes, tubeWay } from "./ski3d.ts";
import { duck, motorcar, note as tone, wave } from "./wagen3d.ts";
import { brineSpring, coolingPit, moltenPit } from "./gewerke3d.ts"; // [Salt works] [Bell foundry]
import { type H, Things, ball, glow, iceMat, mat, shine } from "./dinge3d.ts";

const WOOD = 0x8a6040, DARK = 0x5e4028, STONE = 0xb8ae9c;
const wet = new THREE.MeshStandardMaterial({ color: 0x4a8fae, roughness: 0.12, metalness: 0.15 });
const spilt = new THREE.MeshStandardMaterial({ color: 0x5c7880, roughness: 0.08, metalness: 0.2, transparent: true, opacity: 0.7, depthWrite: false });
const TURN = new THREE.Quaternion(), XAXIS = new THREE.Vector3(1, 0, 0), ZAXIS = new THREE.Vector3(0, 0, 1);

/** the ditch as far as it is dug, and its water */
function canal(v: CanalView, h: H, terrain: (x: number, z: number) => string | undefined): { land: Part[]; water: Part[] } {
  const land: Part[] = [], water: Part[] = [], N = v.path; const run = !!v.done && !v.brk;
  const bank = (x0: number, z0: number, x1: number, z1: number) => { const y0 = h(x0, z0), y1 = h(x1, z1), dx = x1 - x0, dz = z1 - z0, L = Math.hypot(dx, dz), a = Math.abs(dx) > Math.abs(dz), q = Math.atan2(y1 - y0, L); land.push([box(a ? L : 0.13, 0.11, a ? 0.13 : L), 0x8a7a54, Mx((x0 + x1) / 2, (y0 + y1) / 2 + 0.055, (z0 + z1) / 2, a ? 0 : -q * Math.sign(dz), 0, a ? q * Math.sign(dx) : 0)]); };
  const half = (x: number, z: number, dx: number, dz: number) => { // from the middle of a tile to its edge
    const y0 = h(x, z), y1 = h(x + dx * 0.5, z + dz * 0.5), y = (y0 + y1) / 2, X = x + dx * 0.25, Z = z + dz * 0.25, tilt = Math.atan2(y1 - y0, 0.5); const rx = dz ? -tilt * dz : 0, rz = dx ? tilt * dx : 0;
    land.push([box(dx ? 0.54 : 0.86, 0.05, dz ? 0.54 : 0.86), 0x6f5a40, Mx(X, y + 0.022, Z, rx, 0, rz)]);
    if (v.done) water.push([box(dx ? 0.54 : 0.62, 0.02, dz ? 0.54 : 0.62), 0xffffff, Mx(X, y + (run ? 0.07 : 0.05), Z, rx, 0, rz)]);
  };
  for (let k = 0; k < Math.min(v.dug, N.length); k++) {
    const [tx, ty, b] = N[k]!, x = tx + 0.5, z = ty + 0.5, D: [number, number][] = []; if (k) D.push([N[k - 1]![0] - tx, N[k - 1]![1] - ty]); else { const r = ([[1, 0], [-1, 0], [0, 1], [0, -1]] as [number, number][]).find(([a, c]) => terrain(tx + a, ty + c) === "water"); if (r) D.push(r); } if (k < N.length - 1) D.push([N[k + 1]![0] - tx, N[k + 1]![1] - ty]);
    for (const [dx, dz] of D) if (Math.abs(dx) + Math.abs(dz) === 1) half(x, z, dx, dz);
    // banks: along every closed side of the tile, and short pieces beside every opening
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) { if (!D.some(([a, c]) => a === dx && c === dz)) bank(x + dx * 0.38 - dz * 0.45, z + dz * 0.38 - dx * 0.45, x + dx * 0.38 + dz * 0.45, z + dz * 0.38 + dx * 0.45); else for (const s of [-1, 1]) bank(x + dx * 0.3 + dz * s * 0.38, z + dz * 0.3 + dx * s * 0.38, x + dx * 0.51 + dz * s * 0.38, z + dz * 0.51 + dx * s * 0.38); }
    if (D.length < 2 || (D[0]![0] !== -D[1]![0] || D[0]![1] !== -D[1]![1])) { land.push([box(0.86, 0.05, 0.86), 0x6f5a40, Mx(x, h(x, z) + 0.02, z)]); if (v.done) water.push([box(0.62, 0.02, 0.62), 0xffffff, Mx(x, h(x, z) + (run ? 0.069 : 0.049), z)]); }
    if (b) { const along = D.some(([dx]) => dx !== 0), y = h(x, z); for (let i = 0; i < 7; i++) { const t = (i - 3) / 3, u = t * 0.5, yy = y + 0.13 + (1 - t * t) * 0.09; land.push([box(along ? 0.5 : 0.155, 0.03, along ? 0.155 : 0.5), i % 2 ? WOOD : 0x9a7a54, Mx(x + (along ? 0 : u), yy, z + (along ? u : 0), along ? t * 0.16 : 0, 0, along ? 0 : -t * 0.16)]); } for (const s of [-1, 1]) { land.push([box(along ? 0.022 : 0.94, 0.022, along ? 0.94 : 0.022), DARK, Mx(x + (along ? s * 0.25 : 0), y + 0.42, z + (along ? 0 : s * 0.25))]); for (const e of [-1, 0, 1]) land.push([box(0.026, 0.26, 0.026), DARK, Mx(x + (along ? s * 0.25 : e * 0.44), y + 0.3, z + (along ? e * 0.44 : s * 0.25))]); } }
  }
  if (v.lock && v.done) { const k = lockAt(v); if (k > 0) { const [tx, ty] = N[k]!, x = tx + 0.5, z = ty + 0.5, along = N[k + 1]![0] !== tx, y = h(x, z); for (const e of [-0.42, 0.42]) { land.push([box(along ? 0.06 : 0.66, 0.34, along ? 0.66 : 0.06), DARK, Mx(x + (along ? e : 0), y + 0.17, z + (along ? 0 : e))], [box(along ? 0.05 : 1.15, 0.05, along ? 1.15 : 0.05), WOOD, Mx(x + (along ? e : 0), y + 0.38, z + (along ? 0 : e))]); for (const s of [-1, 1]) land.push([box(0.2, 0.32, 0.2), STONE, Mx(x + (along ? e : s * 0.46), y + 0.14, z + (along ? s * 0.46 : e))]); } } }
  if (v.brk) { const x = v.brk.x + 0.5, z = v.brk.y + 0.5; for (const [a, b, r] of [[0, 0, 1.2], [0.9, 0.7, 0.9], [-0.8, 0.8, 0.8], [0.3, 1.6, 0.9]] as const) water.push([cyl(r, r, 0.02, 18), 0xffffff, Mx(x + a, h(x + a, z + b) + 0.06, z + b)]); for (let i = 0; i < Math.ceil(v.brk.pct / 12); i++) land.push([ball(0.11), 0xb8a070, Mx(x - 0.4 + (i % 4) * 0.22, h(x, z) + 0.1 + Math.floor(i / 4) * 0.12, z + 0.4)]); }
  return { land, water };
}
const lockAt = (v: CanalView) => { const N = v.path; for (let q = 0; q < N.length; q++) { const k = Math.floor(N.length * 0.4) + (q % 2 ? -1 : 1) * Math.ceil(q / 2), a = N[k - 1], b = N[k], c = N[k + 1]; if (a && b && c && !b[2] && (a[0] === c[0] || a[1] === c[1])) return k; } return -1; };
const barge = (): Part[] => { const P: Part[] = [[box(0.62, 0.06, 0.24), DARK, Mx(0, 0.03, 0)], [box(0.62, 0.07, 0.02), WOOD, Mx(0, 0.08, 0.12)], [box(0.62, 0.07, 0.02), WOOD, Mx(0, 0.08, -0.12)]]; for (const s of [-1, 1]) P.push([box(0.02, 0.07, 0.24), WOOD, Mx(s * 0.31, 0.08, 0)]); for (let i = 0; i < 3; i++) P.push([ball(0.06), i % 2 ? 0xd8c090 : 0xc8a868, Mx(-0.16 + i * 0.13, 0.1, 0)]); return P; };

export class TownFx extends Things {
  private water?: THREE.Mesh; private boat?: THREE.Mesh;
  update(st: Stats | undefined | null, map: WorldMap | null | undefined, agents: Map<string, AgentView>, buildings: Building[], plaza: { x: number; z: number }, minute: number, t: number, night: number) {
    this.canal(st?.canal, map, t); this.steamEngine(st, buildings, t); this.rails(st, map, minute, t); this.gasAndStage(st, buildings, plaza, minute, t, night); this.wires(st, map, buildings, plaza, t, night); this.tram(st, map, buildings, minute, t, night);
    this.motor(st, map, buildings, minute, t); this.flight(st, buildings, minute, t); this.park(st, agents, buildings, t, night); this.tower(st, buildings, t, night); this.waters(st, buildings, t); this.cable(st, buildings, t);
    const done = (k: string) => buildings.find((b) => b.kind === k && b.construction === undefined); this.palms(st, buildings, agents, t, night); this.sail(st, buildings, minute, t, night); this.sleuth(st, agents, t); this.skiing(st, done("skihuette"), minute, t); this.whizz(st, buildings, done("rohrpost"), t); this.dig(st, buildings, t); this.trades(st, done("saline"), done("glockengiesserei"), t);
  }
  private panSteam = new Steam(); private castLight?: THREE.PointLight;
  /** [Salt works] the spring, steam over the pans. [Bell foundry] the pit: metal that runs, or a bell that cools */
  private trades(st: Stats | undefined | null, pans: Building | undefined, pit: Building | undefined, t: number) {
    const o = st?.salt, h = this.heightAt; this.put("brine", o ? (o.weak ? "brineW" : "brine") : undefined, (o?.x ?? 0) + 1, (o?.y ?? 0) + 1, brineSpring(!!o?.weak)); if (!this.panSteam.mesh.parent) this.scene.add(this.panSteam.mesh); const X = pans ? pans.x + pans.w / 2 : 0, Z = pans ? pans.y + pans.h / 2 : 0; this.panSteam.update(pans && o?.on ? { x: X, y: h(X, Z) + 0.95, z: Z } : undefined, t);
    const v = st?.bell, r = pit ? doorRotation(pit) : 0, side = Math.abs(Math.sin(r)) > 0.5, W = pit ? (side ? pit.h : pit.w) : 3, D = pit ? (side ? pit.w : pit.h) : 2, x = pit ? pit.x + pit.w / 2 : 0, z = pit ? pit.y + pit.h / 2 : 0; this.put("coolPit", pit && v?.cool !== undefined ? "coolPit" : undefined, x, z, coolingPit(W, D), r);
    const on = !!pit && !!v?.on, m = this.grown("molten", on ? pit!.id : undefined, moltenPit(W, D), shine); if (m) { m.position.set(x, h(x, z), z); m.rotation.y = r; m.scale.y = 1 + Math.sin(t * 9) * 0.12; } if (on && !this.castLight) this.castLight = this.lampOver(); if (this.castLight) { this.castLight.intensity = on ? 5 + Math.sin(t * 11) * 0.8 : 0; if (on) this.castLight.position.set(x + Math.cos(r) * 0.7, h(x, z) + 0.9, z - Math.sin(r) * 0.7); }
  }
  private canal(v: CanalView | undefined, map: WorldMap | null | undefined, t: number) {
    const on = v && v.dug > 0, key = on ? `${v.path.length},${v.dug},${v.path[0]},${!!v.done},${!!v.lock},${v.brk ? `${v.brk.x},${v.brk.y},${Math.ceil(v.brk.pct / 12)}` : ""}` : undefined; let c: ReturnType<typeof canal> | undefined; const get = () => (c ??= canal(v!, this.heightAt, (x, z) => map?.terrain[z * map.width + x]));
    this.grown("ditch", key, () => get().land); this.water = this.grown("ditchWater", key, () => get().water, wet); if (this.water && v) wet.color.setHex(0x4a8fae).lerp(new THREE.Color(0x7a6a48), Math.min(0.85, v.silt / 100));
    const go = !!v?.lock && !!v.done && !v.brk && v.path.length > 8; if (!go) { if (this.boat) { this.scene.remove(this.boat); this.boat = undefined; } return; }
    if (!this.boat) { let g = this.geo.get("barge"); if (!g) this.geo.set("barge", g = merged(barge())); this.boat = this.mesh(g); this.scene.add(this.boat); }
    const n = v!.path.length - 1, s = (t * 0.22) % (2 * n), k = s < n ? s : 2 * n - s, i = Math.min(n - 1, Math.floor(k)), a = v!.path[i]!, b = v!.path[i + 1]!, u = k - i, x = a[0] + 0.5 + (b[0] - a[0]) * u, z = a[1] + 0.5 + (b[1] - a[1]) * u; this.boat.position.set(x, this.heightAt(x, z) + 0.06, z); this.boat.rotation.y = -Math.atan2(b[1] - a[1], b[0] - a[0]);
  }
  private plume?: Plume;
  /** [Steam] the wheel of the engine house, and its smoke */
  private steamEngine(st: Stats | undefined | null, buildings: Building[], t: number) {
    const at = (b: Building, u: number, v: number) => { const r = doorRotation(b), side = Math.abs(Math.sin(r)) > 0.5, X = u * (side ? b.h : b.w) / 2, Z = v * (side ? b.w : b.h) / 2, y = this.heightAt(b.x + b.w / 2, b.y + b.h / 2); return { r, y, on: (dx: number, dz: number) => ({ x: b.x + b.w / 2 + (X + dx) * Math.cos(r) + (Z + dz) * Math.sin(r), z: b.y + b.h / 2 - (X + dx) * Math.sin(r) + (Z + dz) * Math.cos(r) }) }; };
    const e = st?.steam ? buildings.find((b) => b.kind === "maschinenhaus" && b.construction === undefined) : undefined, on = !!st?.steam?.on;
    const q = e && at(e, 1, 1), p = q?.on(-0.42, -0.36), o = e && at(e, 1, -1).on(-0.34, 0.36), w = this.put("wheel", e && "wheel", p?.x ?? 0, p?.z ?? 0, flywheel, q?.r ?? 0); if (w) { w.g.position.y = q!.y + 0.33; w.g.rotation.z = on ? -t * 2.4 : 0.3; } if (on) this.plume ??= new Plume(this.scene); this.plume?.update(e && on ? { x: o!.x, y: q!.y + 2.6, z: o!.z } : undefined, t);
  }
  private line = new Map<number, { key: string; S: Step[]; L: number[] }>(); private smoke?: Plume;
  /** [Railway] the tracks, and the train on one line after the other */
  private rails(st: Stats | undefined | null, map: WorldMap | null | undefined, minute: number, t: number) {
    const v = st?.rail, h = this.heightAt, V: [string, () => Part[]][] = [["loco", loco], ["ore", () => wagon("ore")], ["coachcar", () => wagon("coach")]]; for (let i = 0; i < 2; i++) { const l = v?.legs[i]; this.grown(`rail${i}`, l && map ? `${l.path[0]},${l.path[1]},${l.path.length},${l.laid},${!!v!.signals}` : undefined, () => track(l!, v!, h, map)); }
    const open = v && map ? v.legs.map((l, i) => ({ l, i })).filter((q) => q.l.open) : [], hour = (minute % 1440) / 60; const chain = (i: number) => { const l = v!.legs[i]!, key = `${l.path[0]},${l.path[1]},${l.path.length}`; let c = this.line.get(i); if (!c || c.key !== key) { const S = steps(l, l.path.length / 2, h, map); this.line.set(i, c = { key, S, L: lengths(S) }); } return c; };
    const wreck = !!open.length && !!v!.shut, run = !!open.length && !!v!.on && hour >= 6 && hour < 20.5; if (!open.length || !(wreck || run || v!.on || v!.cold)) { for (const [k] of V) this.put(`train:${k}`, undefined, 0, 0, () => []); this.smoke?.update(undefined, t); return; }
    // there and back with a stop at both ends, then the next line
    const SPEED = 1.25, STOP = 5, N = 0.66, T = open.map((q) => { const D = chain(q.i).L.at(-1)! - 1.9; return { q, D, dur: 2 * (Math.max(0.5, D) / SPEED + STOP) }; }), all = T.reduce((s, x) => s + x.dur, 0); let k = run ? t % all : 0, j = 0; while (j < T.length - 1 && k > T[j]!.dur) k -= T[j++]!.dur; const { q, D, dur } = T[j]!, c = chain(q.i), half = dur / 2, u = k < half ? Math.max(0, Math.min(1, (k - STOP / 2) / (half - STOP))) : 1 - Math.max(0, Math.min(1, (k - half - STOP / 2) / (half - STOP))), head = wreck ? D * 0.5 + 1.6 : 1.6 + Math.max(0, D) * (u * u * (3 - 2 * u));
    const red = st?.country?.express !== undefined && !st.country.stuck && run && Math.floor(t / all) % 2 === 0, cars: typeof V = red ? [["locoR", () => loco(true)], ["oreR", () => wagon("express")], ["coachR", () => wagon("express")]] : V; // [Country] every second round is the express
    V.forEach(([id], i) => { const [kind, make] = cars[i]!; const a = along(c.S, indexAt(c.L, Math.max(0.05, head - i * N))), s = this.put(`train:${id}`, kind, a.x, a.z, make, a.yaw); if (!s) return; s.g.position.y = a.y + 0.11; s.g.rotation.order = "YZX"; s.g.rotation.z = a.tilt; s.g.rotation.x = 0; if (wreck && i < 2) { s.g.rotation.x = i ? 0.5 : 1.45; s.g.position.x += Math.sin(a.yaw) * (0.45 - i * 0.25); s.g.position.z += Math.cos(a.yaw) * (0.45 - i * 0.25); } });
    if (v!.on) this.smoke ??= new Plume(this.scene); const p = along(c.S, indexAt(c.L, head + 0.2)); this.smoke?.update(v!.on ? { x: p.x, y: p.y + 0.78, z: p.z } : undefined, t * (run ? 2.2 : 1), 0.42);
  }
  /** [Gas light] [Theatre] */
  private gasAndStage(st: Stats | undefined | null, buildings: Building[], plaza: { x: number; z: number }, minute: number, t: number, night: number) {
    const h = this.heightAt, done = (k: string) => buildings.find((b) => b.kind === k && b.construction === undefined), hour = (minute % 1440) / 60;
    // the balloon stands beside the gas works; on a flight it leaves the square, drifts round the village and comes back
    const g = st?.gas, w = g?.silk && g.lost === undefined ? done("gaswerk") : undefined, up = g?.up; let x = 0, z = 0, y = 0; if (up) { const k = Math.max(0, Math.min(1, (hour - 13) / 4)), rise = Math.min(1, k * 6, (1 - k) * 6), e = rise * rise * (3 - 2 * rise), a = k * Math.PI * 2; x = plaza.x + Math.sin(a) * 9 * e; z = plaza.z + 0.6 - (1 - Math.cos(a)) * 5 * e; y = 5.5 * e + Math.sin(t * 0.5) * 0.12 * e; } else if (w) { x = w.x + w.w + 0.35; z = w.y + w.h - 0.4; }
    const b = this.put("balloon", up || w ? "balloon" : undefined, x, z, balloon, Math.sin(t * 0.1) * 0.3); if (b) { b.g.position.y = h(x, z) + 0.02 + y; b.g.rotation.z = Math.sin(t * 0.6) * 0.025; b.g.scale.setScalar(up ? 1.15 : 0.82); } const c = this.put("aeronauts", up ? `aeronauts${up.length}` : undefined, x, z, () => crew(up!.length)); if (c && b) { c.g.position.copy(b.g.position); c.g.rotation.copy(b.g.rotation); c.g.scale.copy(b.g.scale); }
    const v = st?.theatre, q = v ? done("theater") : undefined, on = !!v?.on && !!q; this.put("poster", v?.title && !v.shut ? "poster" : undefined, plaza.x + 2.2, plaza.z + 1.5, poster, -0.35); const D = q && { x: q.door.x + 0.5, z: q.door.y + 0.5, r: doorRotation(q) }; this.put("carpet", on ? "carpet" : undefined, D?.x ?? 0, D?.z ?? 0, carpet, D?.r ?? 0); const F = this.put("bowls", on ? "bowls" : undefined, D?.x ?? 0, D?.z ?? 0, fireBowls, D?.r ?? 0, [0.62, 0.3]); if (F) { F.g.scale.y = 1 + Math.sin(t * 9) * 0.06; if (F.lamp) F.lamp.intensity = (0.4 + night) * (2.2 + Math.sin(t * 8) * 0.3); }
  }
  private tramLine?: { key: string; S: Step[]; at: number[]; L: Leg[] }; private tramK = -1;
  /** [Telegraph] [Telephone] [Moving pictures] [Electric light] */
  private wires(st: Stats | undefined | null, map: WorldMap | null | undefined, buildings: Building[], plaza: { x: number; z: number }, t: number, night: number) {
    const h = this.heightAt, done = (k: string) => buildings.find((b) => b.kind === k && b.construction === undefined), w = st?.wire, path = st?.rail?.legs[0]?.path;
    this.grown("wires", w && path && map && w.poles ? `${path[0]},${path[1]},${path.length},${w.poles},${w.cut !== undefined}` : undefined, () => telegraph(path!, w!.poles, 3, h, w!.cut !== undefined, (x, z) => map!.terrain[Math.floor(z) * map!.width + Math.floor(x)] === "water"));
    { const p = st?.phone, x = p && done("fernsprechamt"), W = x ? p.lines.map((id) => buildings.find((b) => b.id === id)).filter((b): b is Building => !!b) : []; this.grown("phones", x && W.length ? `${x.id},${p.quiet ? 1 : 0},${buildings.length},${W.map((b) => b.id + (b.stufe ?? 1)).join()}` : undefined, () => phoneLines(x!, W, h, buildings, !!p!.quiet, (x, z) => map?.terrain[Math.floor(z) * map.width + Math.floor(x)] === "water")); }
    // the picture house in the evening: two rows of bulbs take turns
    const f = st?.film, c = f?.on ? done("kino") : undefined, r = c ? doorRotation(c) : 0, D = c ? (Math.abs(Math.sin(r)) > 0.5 ? c.w : c.h) : 0; for (const k of [0, 1] as const) this.grown(`bulbs${k}`, c && Math.floor(t * 2) % 2 === k ? c.id : undefined, () => { const M = Mx(c!.x + c!.w / 2 + Math.sin(r) * (D * 0.18 + 0.56), h(c!.x + c!.w / 2, c!.y + c!.h / 2), c!.y + c!.h / 2 + Math.cos(r) * (D * 0.18 + 0.56), 0, r); return bulbs(k).map(([g, col, q]): Part => [g, col, M.clone().multiply(q!)]); }, shine);
    const p = st?.power, bright = !!p?.on && night > 0.15; let A: ReturnType<typeof arcs> | undefined; const a = () => (A ??= arcs(plaza.x, plaza.z, p!.lamps, h, buildings)), k = p?.lamps ? `${plaza.x},${plaza.z},${p.lamps},${buildings.length}` : undefined; this.grown("masts", k, () => a().masts); this.grown("bulbs", bright ? k : undefined, () => a().bulbs, shine); if (k) this.square ??= this.lampOver(); if (this.square) { this.square.position.set(plaza.x, h(plaza.x, plaza.z) + 2.6, plaza.z); this.square.intensity = bright ? night * 9 * p!.lamps / p!.of * (p!.fest ? 1.5 : 1) : 0; }
  }
  private square?: THREE.PointLight;
  /** [Tram] */
  private tram(st: Stats | undefined | null, map: WorldMap | null | undefined, buildings: Building[], minute: number, t: number, night: number) {
    const h = this.heightAt;
    const v = st?.tram, key = v?.path.length ? `${v.path[0]},${v.path[1]},${v.path.length},${v.path.at(-1)}` : undefined; this.grown("tramway", key && map ? `${key},${v!.laid},${buildings.length}` : undefined, () => tramTrack(v!, h, map, buildings)); if (!key || !v!.open || !map) { this.put("tramcar", undefined, 0, 0, car); return; }
    if (this.tramLine?.key !== key) this.tramLine = { key, ...tramChain(v!, h, map), L: round(v!.stops) }; const T = this.tramLine, on = !!v!.on, w = tramAt(T.L, minute), goal = on ? w.k : v!.shut || this.tramK >= 0 ? Math.max(0, this.tramK) : 0; if (on && this.tramK >= 0 && Math.abs(goal - this.tramK) < 3) this.tramK += (goal - this.tramK) * 0.25; else this.tramK = goal;
    const k = Math.min(T.at.length - 1.001, this.tramK), i = Math.max(0, Math.floor(k)), a = along(T.S, T.at[i]! + (T.at[i + 1]! - T.at[i]!) * (k - i)), g = this.put("tramcar", "tramcar", a.x, a.z, car, a.yaw + (w.dir < 0 ? Math.PI : 0), [0.5, 0]); if (!g) return; g.g.position.y = a.y + 0.035; g.g.rotation.order = "YZX"; g.g.rotation.z = (w.dir < 0 ? -a.tilt : a.tilt) + (v!.shut ? 0.06 : on && !w.stands ? Math.sin(t * 9) * 0.006 : 0); if (g.lamp) g.lamp.intensity = on ? night * 3 : 0;
  }
  private carLine?: { key: string; S: Step[]; at: number[] }; private carK = -1;
  /** the surface of the water where the car went in: river or lake, or the fish pond with its rim */
  private pondY(w: { x: number; y: number }, h: (x: number, z: number) => number) { const x = w.x + 0.5, z = w.y + 0.5; return Math.max(this.surface(x, z), h(x, z) + 0.06); }
  /** [Radio] [Motor car] */
  private motor(st: Stats | undefined | null, map: WorldMap | null | undefined, buildings: Building[], minute: number, t: number) {
    const h = this.heightAt, done = (k: string) => buildings.find((b) => b.kind === k && b.construction === undefined);
    // waves from the mast, notes over the houses with a set
    const R = st?.radio, m = R?.on ? done("sendehaus") : undefined, mr = m ? doorRotation(m) : 0; for (let i = 0; i < 3; i++) { const o = this.put(`wave${i}`, m && "wave", m ? m.x + m.w / 2 + Math.cos(mr) * (m.w / 2 - 0.36) - Math.sin(mr) * 0.1 : 0, m ? m.y + m.h / 2 - Math.sin(mr) * (m.w / 2 - 0.36) - Math.cos(mr) * 0.1 : 0, wave); if (o) { const u = (t * 0.45 + i / 3) % 1; o.g.scale.set(0.12 + u * 0.95, 0.6 * (1 - u) + 0.05, 0.12 + u * 0.95); o.g.position.y += 3.1 + u * 0.25; } }
    const H = m ? R!.sets : []; for (let i = 0; i < 6; i++) { const b = H.length ? buildings.find((q) => q.id === H[(i * 5 + Math.floor((t + i * 0.7) / 4)) % H.length]) : undefined, u = ((t + i * 0.7) / 4) % 1, o = this.put(`note${i}`, b && i < H.length ? "note" : undefined, b ? b.x + b.w / 2 + Math.sin(u * 7 + i) * 0.12 : 0, b ? b.y + b.h / 2 : 0, tone, Math.sin(t + i) * 0.4); if (o) { o.g.position.y += 1.25 + ((b!.stufe ?? 1) - 1) * 0.42 + u * 0.7; o.g.scale.setScalar(1.3 * Math.sin(Math.PI * u) + 0.01); } }
    // the motor car: out on the road, in the pond, or at the gate of its garage
    const c = st?.car, G = c && done("garage"), w = c?.pond; for (let i = 0; i < 3; i++) { const a = t * 0.13 + i * 2.1, o = this.put(`duck${i}`, w ? "duck" : undefined, (w?.x ?? 0) + 0.5 + (i ? Math.cos(a) * (0.7 + i * 0.14) : -0.12), (w?.y ?? 0) + 0.5 + (i ? Math.sin(a) * (0.7 + i * 0.14) : 0), duck, i ? -a - Math.PI / 2 : t * 0.2); if (o) o.g.position.y = this.pondY(w!, h) + (i ? Math.sin(t * 2 + i) * 0.01 : 0.27); }
    if (w) { const o = this.put("motorcar", "motorcar0", w.x + 0.5, w.y + 0.5, () => motorcar(0, false), 0.7); if (o) { o.g.rotation.order = "YZX"; o.g.rotation.z = -0.32 + Math.sin(t * 1.1) * 0.02; o.g.position.y = this.pondY(w, h) - 0.1; } return; }
    const L = c?.path, key = L?.length && map ? `${L[0]},${L[1]},${L.length},${L.at(-1)},${c!.from}` : undefined; if (key && this.carLine?.key !== key) this.carLine = { key, ...tramChain({ path: L } as unknown as Parameters<typeof tramChain>[0], h, map) };
    const q = key ? carAt(L!.length / 2, (((minute - c!.from!) % 1440) + 1440) % 1440, !!c!.flag) : undefined; if (!q) { const r = G ? doorRotation(G) : 0; const o = this.put("motorcar", G && "motorcar0", G ? G.x + G.w / 2 + Math.sin(r) * (G.h / 2 - 0.42) - Math.cos(r) * 0.55 : 0, G ? G.y + G.h / 2 + Math.cos(r) * (G.h / 2 - 0.42) + Math.sin(r) * 0.55 : 0, () => motorcar(0, false), r - Math.PI / 2); if (o) o.g.rotation.z = 0; return; }
    const C = this.carLine!; if (this.carK < 0 || Math.abs(q.k - this.carK) > 3) this.carK = q.k; else this.carK += (q.k - this.carK) * 0.25; const k = Math.max(0, Math.min(C.at.length - 1.001, this.carK)), i = Math.floor(k), a = along(C.S, C.at[i]! + (C.at[i + 1]! - C.at[i]!) * (k - i)), yaw = a.yaw + (q.back ? Math.PI : 0), side = 0.14, o = this.put("motorcar", `motorcar${c!.guest ? 2 : 1}${c!.flag ? "f" : ""}`, a.x + Math.sin(yaw) * side, a.z + Math.cos(yaw) * side, () => motorcar(c!.guest ? 2 : 1, !!c!.flag), yaw); if (!o) return; o.g.rotation.order = "YZX"; o.g.position.y = a.y + 0.02 + (q.stands ? 0 : Math.abs(Math.sin(t * 11)) * 0.008); o.g.rotation.z = (q.back ? -a.tilt : a.tilt) + (q.stands ? 0 : Math.sin(t * 13) * 0.008);
  }
  private flown?: { from: number; t: number };
  /** [Flying machine] */
  private flight(st: Stats | undefined | null, buildings: Building[], minute: number, t: number) {
    const h = this.heightAt, done = (k: string) => buildings.find((b) => b.kind === k && b.construction === undefined);
    // the flying machine: in the air, upside down in the hay, on somebody's roof, or in front of its hangar
    const v = st?.plane, H = v && done("flugfeld"), w = v?.wreck, roof = w && buildings.find((b) => b.kind === "house" && w.x >= b.x && w.x <= b.x + b.w && w.y >= b.y && w.y <= b.y + b.h); this.put("haystack", w && !roof ? "haystack" : undefined, w?.x ?? 0, w?.y ?? 0, haystack);
    let hub: THREE.Group | undefined, spin = 0; const u = v?.up; if (u) { const m = (((minute - u.from) % 1440) + 1440) % 1440, k = m > 1200 ? 0 : m; if (this.flown?.from !== u.from || Math.abs(k - this.flown.t) > 1.5) this.flown = { from: u.from, t: k }; else this.flown.t += (k - this.flown.t) * 0.2; } else if (this.flown) { const e = ((minute - this.flown.from) % 1440 + 1440) % 1440; if (e > 90) this.flown = undefined; }
    const q = u ? flightAt(u, this.flown!.t) : undefined; if (w) { const o = this.put("plane", "planeB", w.x, w.y, () => plane(0, true), 0.8); if (o) { o.g.rotation.order = "YXZ"; o.g.position.y += roof ? 1.15 + ((roof.stufe ?? 1) - 1) * 0.42 : 0.75; o.g.rotation.x = roof ? 0.35 : 2.7; o.g.rotation.z = -0.5; } }
    else if (q) { const o = this.put("plane", `plane${v!.guest ? 2 : 1}`, q.x, q.y, () => plane(v!.guest ? 2 : 1), Math.atan2(-q.dy, q.dx)); if (o) { const y0 = h(u!.x, u!.y); o.g.rotation.order = "YXZ"; o.g.rotation.x = q.lean; o.g.rotation.z = q.flies ? Math.sin(t * 1.7) * 0.05 : 0; o.g.position.y = Math.max(o.g.position.y, q.h > 0.3 ? y0 : 0) + 0.02 + q.h; hub = o.g; spin = q.flies ? t * 34 : 0; } }
    else { const r = H ? doorRotation(H) : 0, lx = H ? H.w * 0.24 : 0, lz = H ? H.h / 2 - 0.42 : 0, o = this.put("plane", H && "plane0", H ? H.x + H.w / 2 + lx * Math.cos(r) + lz * Math.sin(r) : 0, H ? H.y + H.h / 2 - lx * Math.sin(r) + lz * Math.cos(r) : 0, () => plane(0), r - Math.PI / 2 + 0.25); if (o) { o.g.rotation.x = 0; o.g.rotation.z = 0; hub = o.g; } }
    const p = this.put("propeller", hub && "propeller", hub?.position.x ?? 0, hub?.position.z ?? 0, propeller); if (p && hub) { hub.updateMatrix(); p.g.position.set(0.35, 0.26, 0).applyMatrix4(hub.matrix); p.g.quaternion.copy(hub.quaternion).multiply(TURN.setFromAxisAngle(XAXIS, spin)); }
  }
  private wheel?: Wheel;
  /** [Town park] [Ferris wheel] */
  private park(st: Stats | undefined | null, agents: Map<string, AgentView>, buildings: Building[], t: number, night: number) {
    const h = this.heightAt, done = (k: string) => buildings.find((b) => b.kind === k && b.construction === undefined), local = (b: Building, x: number, z: number) => { const r = doorRotation(b); return { x: b.x + b.w / 2 + x * Math.cos(r) + z * Math.sin(r), z: b.y + b.h / 2 - x * Math.sin(r) + z * Math.cos(r), r, y: h(b.x + b.w / 2, b.y + b.h / 2) }; };
    // boats: people row in circles, the others lie at the landing stage
    const K = st?.park && done("stadtpark"), row = K ? st!.park!.rowing ?? 0 : 0; for (let i = 0; i < 3; i++) { const p = K ? Math.max(0, Math.min(2, row - i * 2)) : 0, a = t * (0.13 + i * 0.03) + i * 2.1, q = 0.62 - i * 0.14, u = p ? { x: POND.x + Math.cos(a) * POND.rx * q, z: POND.z + Math.sin(a) * POND.rz * q, y: -Math.atan2(Math.cos(a) * POND.rz, -Math.sin(a) * POND.rx) } : { x: POND.x + POND.rx - 0.42 - i * 0.05, z: POND.z + 0.3 - i * 0.24, y: 0.15 * i }, o = K && local(K, u.x, u.z), s = this.put(`boat${i}`, K && `rowboat${i}:${p}`, o ? o.x : 0, o ? o.z : 0, () => rowBoat(i, p), o ? o.r + u.y : 0); if (s && o) { s.g.position.y = o.y + 0.062 + Math.sin(t * 1.6 + i) * 0.004; s.g.rotation.x = Math.sin(t * 1.3 + i * 2) * 0.03; } }
    // the Ferris wheel
    const W = st?.wheel && done("riesenrad"); if (W && !this.wheel) { this.wheel = new Wheel(mat); this.scene.add(this.wheel.g); } if (this.wheel) { this.wheel.g.visible = !!W; if (W) { const o = local(W, 0, HUB.z), v = st!.wheel!; this.wheel.g.position.set(o.x, o.y + HUB.y, o.z); this.wheel.g.rotation.y = o.r; this.wheel.update(!!v.on, v.stuck !== undefined, (v.in ?? []).map((id) => agents.get(id)).filter((a): a is AgentView => !!a), t, night); } }
  }
  private beam?: THREE.Mesh; private bulb?: THREE.PointLight;
  /** [Signal tower] */
  private tower(st: Stats | undefined | null, buildings: Building[], t: number, night: number) {
    const h = this.heightAt, done = (k: string) => buildings.find((b) => b.kind === k && b.construction === undefined);
    // the light over the land
    const T = st?.tower?.lit ? done("signalturm") : undefined; if (T) { if (!this.beam) { this.beam = beam(); this.bulb = new THREE.PointLight(0xffc060, 0, 9, 1.5); this.beam.add(new THREE.Mesh(ball(0.075), glow), this.bulb); this.scene.add(this.beam); } const a = doorRotation(T); this.beam.position.set(T.x + T.w / 2 + Math.cos(a) * LAMP.x + Math.sin(a) * LAMP.z, h(T.x + T.w / 2, T.y + T.h / 2) + LAMP.y, T.y + T.h / 2 - Math.sin(a) * LAMP.x + Math.cos(a) * LAMP.z); this.beam.rotation.y = t * 0.45; this.bulb!.intensity = night * 4; (this.beam.material as THREE.MeshBasicMaterial).opacity = Math.max(0.12, night); } if (this.beam) this.beam.visible = !!T;
  }
  private jets?: Drops; private spout?: Drops;
  /** [Hedge maze] [Sculptor and fountain] [Water tower] */
  private waters(st: Stats | undefined | null, buildings: Building[], t: number) {
    const h = this.heightAt, done = (k: string) => buildings.find((b) => b.kind === k && b.construction === undefined), winter = this.day % 360 >= 270;
    const M = st?.maze, E = M && done("irrgarten"), k = Math.round((M?.h ?? 0) / 8) / 12.5; this.grown("hedges", E ? `${E.id},${k},${!!M!.stool},${winter}` : undefined, () => hedges(E!, k, !!M!.stool, winter, h));
    const F = st?.statue, B = F && done("springbrunnen"), pct = F?.pct === undefined ? undefined : Math.floor(F.pct / 20) * 20; this.grown("statue", B && F!.name ? `${B.id},${F!.pose},${pct},${!!F!.odd}` : undefined, () => statue(B!, F!.pose ?? 0, h, pct, !!F!.odd)); const r = B ? doorRotation(B) : 0, bx = B ? B.x + B.w / 2 + Math.sin(r) * BASIN.z : 0, bz = B ? B.y + B.h / 2 + Math.cos(r) * BASIN.z : 0; const W = this.put("basin", B ? (winter ? "basinIce" : "basin") : undefined, bx, bz, () => [[cyl(BASIN.r - 0.06, BASIN.r - 0.06, 0.012, 8), winter ? 0xe4f2f8 : 0x5a9ab0, Mx(0, 0, 0)]], r); if (W) W.g.position.y = h(bx, bz) + BASIN.water;
    if (B && F!.on) this.jets ??= new Drops(this.scene, 84, "fountain"); this.jets?.update(B && F!.on ? { x: bx, y: h(bx, bz), z: bz, r } : undefined, t);
    // a tap at every door the pipe has reached
    const T = st?.taps, X = T?.next ? buildings.find((b) => b.id === T.next) : undefined; this.grown("taps", T ? `${T.n},${T.homes.at(-1)},${T.next},${buildings.length}` : undefined, () => { const set = new Set(T!.homes); return taps(buildings.filter((b) => set.has(b.id)), X, h); });
    const O = T?.burst, ox = (O?.x ?? 0) + 0.5, oz = (O?.y ?? 0) + 0.5; this.put("barrier", O && "barrier", ox, oz, barrier); this.grown("puddle", O && !O.ice ? `${O.x},${O.y}` : undefined, () => puddle(ox, oz, h, false), spilt); this.grown("rinkStreet", O?.ice ? `${O.x},${O.y}` : undefined, () => puddle(ox, oz, h, true), iceMat); if (O) this.spout ??= new Drops(this.scene, 48, "burst"); this.spout?.update(O ? { x: ox, y: h(ox, oz) + 0.05, z: oz } : undefined, t);
  }
  private rope?: { key: string; l: Line }; private cabins?: Cabins;
  /** [Chocolate factory] [Cable car] */
  private cable(st: Stats | undefined | null, buildings: Building[], t: number) {
    const h = this.heightAt, done = (k: string) => buildings.find((b) => b.kind === k && b.construction === undefined);
    // chocolate on the street
    const G = st?.choc?.sticky, left = G ? Math.ceil((100 - G.pct) / 20) / 5 : 0; this.grown("syrup", G ? `${G.tiles[0]},${G.tiles.length},${left}` : undefined, () => sticky(G!.tiles, left, h), syrup);
    // the cable car: rope and pylons, the inn on the hill, six cabins
    const K = st?.cable, V = K?.top && done("seilbahn"), rk = V ? `${V.id},${K!.top},${buildings.length}` : undefined; if (!rk) this.rope = undefined; else if (this.rope?.key !== rk) this.rope = { key: rk, l: new Line(V!.x + V!.w / 2, V!.y + V!.h / 2, K!.top![0] + 1, K!.top![1] + 1, h, clearance(buildings.filter((b) => b !== V))) }; const l0 = this.rope?.l; this.grown("rope", rk, () => l0!.parts(h)); this.put("summit", l0 && "summit", l0?.x1 ?? 0, l0?.z1 ?? 0, summit, l0 ? Math.atan2(-l0.ux, -l0.uz) : 0); if (l0) this.cabins ??= new Cabins(this.scene, mat); this.cabins?.update(l0, !!K?.on, K?.stuck !== undefined, K?.in?.length ?? 0, t);
  }
  /** [Palm house] [Newspaper office] */
  private palms(st: Stats | undefined | null, buildings: Building[], agents: Map<string, AgentView>, t: number, night: number) {
    const h = this.heightAt, done = (k: string) => buildings.find((b) => b.kind === k && b.construction === undefined), spot = (b: Building, x: number, z: number) => { const r = doorRotation(b), X = b.x + b.w / 2, Z = b.y + b.h / 2; return { x: X + x * Math.cos(r) + z * Math.sin(r), y: h(X, Z), z: Z - x * Math.sin(r) + z * Math.cos(r), r }; }, none = { x: 0, y: 0, z: 0, r: 0 };
    // the palm house: one flower, one plant that wants out, one goat
    const P = st?.palms, H = P && done("palmenhaus"), V = P?.vine, left = V ? Math.ceil((100 - V.pct) / 12.5) / 8 : 0; this.grown("vine", H && V ? `${H.id},${V.tiles[0]},${V.tiles.length},${left}` : undefined, () => vine(H!, V!.tiles, left, h)); const k = H ? spot(H, PALM.fx, PALM.fz) : none, q = this.put("queen", H && (P!.kinds > 2 || P!.bloom) ? `queen${P!.bloom === 2}` : undefined, k.x, k.z, () => queen(P!.bloom === 2), k.r, [0.8, 0.2]); if (q?.lamp) { q.lamp.intensity = P!.bloom === 2 ? 0.8 + night * 2.2 : 0; q.g.children[1]!.visible = false; } const g = H && P!.goat ? spot(H, -1.05 + Math.sin(t * 0.11) * 0.25, 1.2) : none, W = this.put("goat", H && P!.goat ? "goat" : undefined, g.x, g.z, goat, g.r + Math.sin(t * 0.17) * 0.8); if (W) W.g.rotation.z = Math.max(0, Math.sin(t * 0.6)) * -0.12;
    // the children hold the paper up high
    const K = st?.press?.sell ?? []; for (let i = 0; i < 2; i++) { const v = K[i] ? agents.get(K[i]!) : undefined, on = !!v?.st && !v.st.inside, e = this.put(`paper${i}`, on ? "paper" : undefined, v?.x ?? 0, v?.y ?? 0, paper, Math.sin(t * 0.7 + i * 2) * 0.6); if (e) e.g.position.y += Math.abs(Math.sin(t * 3 + i)) * 0.05 - 0.08; }
  }
  private ship?: { p: number; from: number; show: number; yaw: number }; private funnelUp = 1; private soot?: Plume;
  /** [Paddle steamer] the ship, its wheels, its funnel and what comes out of it */
  private sail(st: Stats | undefined | null, buildings: Building[], minute: number, t: number, night: number) {
    const v = st?.steamer, B = v && buildings.find((b) => b.kind === "dampfersteg" && b.construction === undefined), h = this.heightAt; this.grown("pier14", B ? `${B.id},${v!.y}` : undefined, () => pier(B!, v!.y + 0.5, h, this.surface));
    if (!B) { for (const k of ["steamer", "funnel14", "paddleA", "paddleB", "lampions"]) this.put(k, undefined, 0, 0, () => []); this.grown("shoal", undefined, () => []); this.soot?.update(undefined, t); this.ship = undefined; return; }
    // the server says where it is every now and then; in between it sails on by itself
    const on = v!.p !== undefined, stuck = v!.stuck !== undefined; this.ship ??= { p: v!.p ?? 0, from: minute, show: v!.p ?? 0, yaw: 0 }; const S = this.ship; if (on && S.p !== v!.p) { S.p = v!.p!; S.from = minute; } const run = ((minute - S.from) % 1440 + 1440) % 1440, to = on ? Math.min(1, S.p + (stuck || run > 60 ? 0 : run / (v!.len || 100))) : 0; S.show = !on ? 0 : Math.abs(to - S.show) > 0.15 ? to : S.show + (to - S.show) * 0.06;
    const w = steamerAt(v!.y, v!.y0, v!.y1, S.show), z = w.y + 0.5, side = on ? 0 : B.x + B.w / 2 < CX(z) ? -0.12 : 0.12, x = CX(z) + side, yaw = Math.atan2((CX(z + 0.5) - CX(z - 0.5)) * w.dir, w.dir), turn = Math.atan2(Math.sin(yaw - S.yaw), Math.cos(yaw - S.yaw)); S.yaw += Math.max(-0.025, Math.min(0.025, turn)); const n = Math.min(10, on ? Math.max(2, Math.ceil((v!.in ?? 0) * 0.7) + 2) : Math.min(4, v!.in ?? 0)), moon = !!v!.moon, y = this.surface(x, z) - 0.04 + (stuck ? 0.05 : Math.sin(t * 1.1) * 0.01), lean = stuck ? 0.11 : Math.sin(t * 0.8) * 0.012;
    const ship = this.put("steamer", `steamer${n},${moon},${!!v!.winter}`, x, z, () => steamer(n, moon, !!v!.winter), S.yaw); if (!ship) return; const pose = (g: THREE.Group, px: number, py: number, pz: number) => { ship.g.updateMatrix(); g.position.set(px, py, pz).applyMatrix4(ship.g.matrix); g.quaternion.copy(ship.g.quaternion); }; ship.g.rotation.order = "YXZ"; ship.g.position.y = y; ship.g.rotation.z = lean; ship.g.rotation.x = stuck ? -0.05 : 0;
    const turnWheel = (on && !stuck ? t * 2.6 : stuck ? Math.sin(t * 5) * 0.4 : 0.2); for (const s of [-1, 1]) { const p = this.put(s < 0 ? "paddleA" : "paddleB", "paddle14", 0, 0, paddle); if (p) { pose(p.g, s * PADDLE.x, PADDLE.y, PADDLE.z); p.g.quaternion.multiply(TURN.setFromAxisAngle(XAXIS, turnWheel)); } }
    const near = Math.min(9, ...(st?.river?.bridges ?? []).map((q) => Math.abs(q + 0.5 - z))), up = near < 2.2 && on ? 0 : 1; this.funnelUp += (up - this.funnelUp) * 0.06; const f = this.put("funnel14", v!.winter ? undefined : "funnel14", 0, 0, funnel); if (f) { pose(f.g, 0, FUNNEL.y + 0.2, FUNNEL.z - 0.12); f.g.quaternion.multiply(TURN.setFromAxisAngle(XAXIS, -(1 - this.funnelUp) * 1.45)); }
    const l = this.put("lampions", moon ? "lampions" : undefined, 0, 0, lampions, 0, [1, 0]); if (l) { pose(l.g, 0, 0, 0); (l.g.children[0] as THREE.Mesh).material = shine; if (l.lamp) l.lamp.intensity = 1 + night * 2.5; }
    if (on) this.soot ??= new Plume(this.scene); this.soot?.update(on && this.funnelUp > 0.7 ? { x, y: y + 1.35, z } : undefined, t, 0.5); this.grown("shoal", stuck ? `${Math.round(z * 4)}` : undefined, () => shoal(x, z, h, this.surface));
  }
  private ways15: { key: string; W: THREE.CurvePath<THREE.Vector3>[] } = { key: "", W: [] }; private brew?: Plume;
  /** [Detective] */
  private sleuth(st: Stats | undefined | null, agents: Map<string, AgentView>, t: number) {
    const h = this.heightAt;
    // chalk on the cobbles, and the glass that finds it
    const D = st?.sleuth; this.grown("trail", D?.marks?.length ? D.marks.map((m) => m.join()).join(";") : undefined, () => trail(D!.marks!, h)); const a = D?.lens ? agents.get(D.lens) : undefined, on = !!a?.st && !a.st.inside, L = this.put("lens", on ? "lens" : undefined, a?.x ?? 0, a?.y ?? 0, lens, Math.sin(t * 0.5) * 0.5); if (L) L.g.position.y += Math.sin(t * 1.3) * 0.03 - 0.05;
  }
  /** [Ski hill] the slope, those who go down it, and what comes down with them */
  private skiing(st: Stats | undefined | null, B: Building | undefined, minute: number, t: number) {
    const v = st?.ski, h = this.heightAt, top: [number, number] = [(v?.top?.[0] ?? 0) + 0.5, (v?.top?.[1] ?? 0) + 0.5], foot: [number, number] = [(B?.door.x ?? 0) + 0.5, (B?.door.y ?? 0) + 0.5], V = B && v?.top ? v : undefined, cup = V?.cup !== undefined && V.slide === undefined, id = V && `${top},${foot}`;
    this.grown("slope", V && `${id},${!!V.snow},${cup},${!!V.fence}`, () => slope(top, foot, !!V!.snow, cup, !!V!.fence, h)); const left = V?.slide === undefined ? 0 : Math.ceil((100 - V.slide) / 20) / 5; this.grown("avalanche", V && left ? `${id},${left}` : undefined, () => avalanche(top, foot, left, h));
    const n = V && !cup ? Math.min(6, V.in ?? 0) : 0, yaw = Math.atan2(foot[0] - top[0], foot[1] - top[1]), len = Math.hypot(foot[0] - top[0], foot[1] - top[1]) || 1;
    for (let i = 0; i < 6; i++) { const p = (t * 0.34 / len + i / Math.max(1, n)) % 1, down = p < 0.45, u = down ? 0.03 + p / 0.45 * 0.89 : 0.92 - (p - 0.45) / 0.55 * 0.89, w = u * len * 1.1 + i * 1.7, [x, z] = onSlope(top, foot, u, down ? Math.sin(w) * 0.42 : 1.02), g = this.put(`skier${i}`, i < n ? `skier${i}` : undefined, x, z, () => skier(i), down ? yaw - Math.cos(w) * 0.55 : yaw + Math.PI); if (g) { g.g.position.y += 0.05; g.g.rotation.order = "YXZ"; g.g.rotation.z = down ? Math.cos(w) * 0.25 : 0; g.g.rotation.x = down ? 0.12 : -0.15; } }
    // the contest: down, over the ramp, and hoping
    const q = (t * 0.11) % 1, u = Math.min(0.94, 0.02 + q * q * 1.15), air = u > 0.44 && u < 0.78 ? (u - 0.44) / 0.34 : 0, [x, z] = onSlope(top, foot, u, 0), J = this.put("jumper", V && cup && V.jump ? `skier${V.cup! % 6}` : undefined, x, z, () => skier(V!.cup! % 6), yaw); if (J) { J.g.rotation.order = "YXZ"; J.g.position.y += 0.05 + (u > 0.36 && u <= 0.44 ? (u - 0.36) / 0.08 * 0.32 : 0) + (air ? (1 - air) * 0.32 + Math.sin(air * Math.PI) * 0.85 : 0); J.g.rotation.x = air ? 0.55 : 0.15; }
    const [hx, hz] = onSlope(top, foot, 0.96, -1.45); this.put("skiHay", V && (cup || V.hay) ? `finishHay${!!V.hay}` : undefined, hx, hz, () => finishHay(!!V!.hay)); if (V?.on && B) { const r = doorRotation(B), X = B.x + B.w / 2, Z = B.y + B.h / 2; this.brew ??= new Plume(this.scene); this.brew.update({ x: X + SOUP.x * Math.cos(r) + SOUP.z * Math.sin(r), y: h(X, Z) + SOUP.y + 0.1, z: Z - SOUP.x * Math.sin(r) + SOUP.z * Math.cos(r) }, t, 0.25); } else this.brew?.update(undefined, t); void minute;
  }
  /** [Tube mail] brass over the roofs, and what runs through it */
  private whizz(st: Stats | undefined | null, buildings: Building[], B: Building | undefined, t: number) {
    const v = st?.tubes, h = this.heightAt, T = B && v ? v.to.map((id) => buildings.find((b) => b.id === id)).filter((b): b is Building => !!b) : [], key = T.length ? `${B!.id},${T.map((b) => b.id).join()}` : ""; if (this.ways15.key !== key) { const r = B ? doorRotation(B) : 0, X = B ? B.x + B.w / 2 : 0, Z = B ? B.y + B.h / 2 : 0, a = { x: X + PIPES.z * Math.sin(r), y: h(X, Z) + PIPES.y, z: Z + PIPES.z * Math.cos(r) }; this.ways15 = { key, W: T.map((b, i) => tubeWay(a, { x: b.x + b.w / 2, z: b.y + b.h / 2 }, i, h)) }; }
    const W = this.ways15.W; this.grown("tubes", key || undefined, () => tubes(W, h, (x, z) => buildings.some((b) => x >= b.x && x < b.x + b.w && z >= b.y && z < b.y + b.h)));
    for (let i = 0; i < 3; i++) { const stuck = i === 0 && v?.stuck !== undefined ? v.stuck : undefined, run = Math.floor(t * 0.22 + i * 0.37), w = W[stuck ?? (run * 2 + i * 3) % Math.max(1, W.length)], show = !!w && (stuck !== undefined || !!v?.on), q = (t * 0.22 + i * 0.37) % 1, u = stuck !== undefined ? 0.8 + Math.sin(t * 9) * 0.004 : run % 2 ? q : 1 - q, p = show ? w!.getPointAt(u) : undefined, d = show ? w!.getTangentAt(u) : undefined, g = this.put(`capsule${i}`, show ? `capsule${i}` : undefined, p?.x ?? 0, p?.z ?? 0, () => capsule(i)); if (g) { g.g.position.y = p!.y; g.g.quaternion.setFromUnitVectors(ZAXIS, d!); if (stuck !== undefined) g.g.scale.setScalar(1.15 + Math.sin(t * 6) * 0.12); else g.g.scale.setScalar(1); } }
  }
  private dig16?: { x: number; z: number; yaw: number; base: number }; private arm16?: { top: THREE.Group; boom: THREE.Group; stick: THREE.Group }; private smoke16?: Plume;
  /** [Surveyor] [Hillside stage] [Steam shovel] */
  private dig(st: Stats | undefined | null, buildings: Building[], t: number) {
    const h = this.heightAt, done = (k: string) => buildings.find((b) => b.kind === k && b.construction === undefined), E = st?.earth;
    // the surveyor's things
    const V = st?.survey, T = V?.stand; this.put("tripod", T ? "tripod" : undefined, T ? T[0] + 0.8 : 0, T ? T[1] + 0.35 : 0, tripod, T ? (T[0] * 1.7) % 6 : 0); this.grown("stones", V?.stones.length ? `${V.stones.length},${V.stones[0]},${V.stones.at(-1)}` : undefined, () => stones(V!.stones, h)); this.grown("fences2", V?.at ? V.at.join() : undefined, () => doubleFence(V!.at!, h));
    const O = st?.openair, S = O && done("hangbuehne"); this.grown("seats", S && O.rows.length ? `${S.id},${S.x},${O.rows.length},${!!O.boards}` : undefined, () => seats(O!.rows, { x: S!.x + S!.w / 2, z: S!.y + S!.h / 2 }, !!O!.boards, h));
    // the steam shovel drives to its site and digs, or stands in front of its gate
    const M = st?.shovel, G = M && done("baggerhalle"); this.grown("wrongHole", M?.hole ? `${M.hole.join()},${Math.floor((M.pct ?? 0) / 20)}` : undefined, () => wrongHole(M!.hole!, 1 - Math.floor((M!.pct ?? 0) / 20) / 5, h)); this.grown("flags16", M?.flags && E?.big ? `${E.big.tiles[0]},${E.big.tiles.length}` : undefined, () => flags(E!.big!.tiles, h));
    if (!M || !G) { this.dig16 = undefined; this.put("shovel", undefined, 0, 0, shovelBase); this.arm16 = undefined; this.smoke16?.update(undefined, t); return; }
    const r = doorRotation(G), gx = G.x + G.w / 2 + PARK.x * Math.cos(r) + PARK.z * Math.sin(r), gz = G.y + G.h / 2 - PARK.x * Math.sin(r) + PARK.z * Math.cos(r), to = M.at ? { x: M.at[0] - 0.55, z: M.at[1] + 0.5 } : { x: gx, z: gz }, c = this.dig16 ??= { ...to, yaw: -r, base: -r }, dx = to.x - c.x, dz = to.z - c.z, d = Math.hypot(dx, dz), go = Math.min(d, 0.012); if (d > 50) Object.assign(c, to); else if (d > 0.02) { c.x += dx / d * go; c.z += dz / d * go; const k = Math.atan2(-dz, dx) - c.base; c.base += Math.atan2(Math.sin(k), Math.cos(k)) * 0.05; }
    const g = this.put("shovel", "shovel", c.x, c.z, shovelBase, c.base); if (!g) return; if (!this.arm16 || this.arm16.top.parent !== g.g) { const top = new THREE.Group(), arm = new THREE.Group(), hand = new THREE.Group(); top.add(this.mesh(merged(shovelTop()))); arm.position.set(0.3, 0.5, 0); arm.add(this.mesh(merged(boom()))); hand.position.set(1.05, 0, 0); hand.add(this.mesh(merged(stick()))); arm.add(hand); top.add(arm); g.g.add(top); this.arm16 = { top, boom: arm, stick: hand }; }
    const A = this.arm16, busy = M.on && d < 0.1, u = busy ? (t * 0.09) % 1 : 0.72, ease = (a: number, b: number) => { const v = Math.min(1, Math.max(0, (u - a) / (b - a))); return v * v * (3 - 2 * v); }, swing = ease(0.35, 0.55) - ease(0.75, 0.97), down = 1 - ease(0.2, 0.36) + ease(0.95, 1); A.top.rotation.y = busy ? swing * 1.7 : 0; A.boom.rotation.z = 0.75 - Math.min(1, down) * 0.62; A.stick.rotation.z = -A.boom.rotation.z + (busy ? 0.35 - ease(0.02, 0.28) * 0.95 + (ease(0.55, 0.68) - ease(0.8, 0.95)) * 1.1 : -0.2);
    const a = c.base + A.top.rotation.y; this.smoke16 ??= new Plume(this.scene); this.smoke16.update(busy ? { x: c.x - Math.cos(a) * 0.26, y: h(c.x, c.z) + 1.3, z: c.z + Math.sin(a) * 0.26 } : undefined, t, 0.7);
  }
}
