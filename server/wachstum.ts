// [Growth] The map itself grows: when more than GROW.at of the usable land is populated (in use), or more than GROW.tamed of
// it is explored and free of dangers, whichever happens first, 20 % more area is added,
// the same on every side (on the coast the sea stays in the west). ausdehnung.ts moves everything that lies on the map. The new strips
// have landscapes of their own (shared/landscape.ts) and continue river, brook, roads and the lie of the land at the seam and brings a few places worth finding.
// New land is rolled for finds (FINDS) and dangers (HAZARDS), see rollFinds.
// land.ts decides when (daily) and moves the stored tile numbers; here only the pure map work.
import type { Job, PlaceKind, Prop, Terrain, WorldMap } from "../shared/protocol.ts";
import { Rng, clamp } from "./rng.ts";
import { astar } from "./astar.ts";
import { bench } from "./gelaende.ts"; // [Ground]
import { riverX } from "./world.ts";
import { FORMS, LANDSCAPES, landAt, landOfTile, packZones, shoreX, zonesOf, type Landscape } from "../shared/landscape.ts"; // [Beginnings] [Landscapes]
import { brookX, valueNoise, type Place } from "./land.ts";
import { T } from "./text/land.ts";

export const GROW = {
  /** the map grows at this share of usable land in use, or this share explored and subjugated; added area; days between two times */
  at: 0.7, tamed: 0.85, area: 1.2, pause: 30,
  /** largest map (tiles) */
  maxW: 256, maxH: 192,
  /** tiles around a building or field that count as used; how far from settled land people may build */
  around: 5, creep: 12,
  /** tiles around a dangerous place (beyond its radius) that do not count as subjugated */
  menace: 5,
  /** no more newcomers are sought above this population (births go on) */
  people: 360,
  /** fields per person (counted by what they yield) that a town needs to draw newcomers */ fields: 3.2,
  /** from this size on the council takes the clearing of land seriously when bread is short */ town: 80,
};
/** size after the next step, undefined at the maximum */
export function nextSize(w: number, h: number): { w: number; h: number } | undefined {
  const f = Math.sqrt(GROW.area), W = Math.min(GROW.maxW, Math.round((w * f) / 4) * 4), H = Math.min(GROW.maxH, Math.round((w * h * GROW.area) / W));
  return W <= w && H <= h ? undefined : { w: Math.max(w, W), h: Math.max(h, H) };
}
/** brooks of the far east and west, counted from the first tile of the first map */
const BROOKS = [176, 230, -34];
const farBrook = (k: number, y: number) => BROOKS[k]! + 2.5 * Math.sin(y / 10 + k * 2) + 1.2 * Math.sin(y / 4 + k);

/** Grow the map in place: the old one lies at dx, dy of the new. `have` and the new places it returns count from the new first tile (ids continue those in `have`). */
export function growWorld(map: WorldMap, seed: number, W: number, H: number, have: Place[], dx = 0, dy = 0, home = seed): Place[] {
  const ow = map.width, oh = map.height, rng = new Rng((seed * 9301 + 777) | 0), ox = (map.ox ?? 0) + dx, oy = (map.oy ?? 0) + dy, base = map.land ?? "valley", own = LANDSCAPES.indexOf(base);
  const idx = (x: number, y: number) => y * W + x, on = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < H, nx = (x: number) => clamp(x, dx, dx + ow - 1), ny = (y: number) => clamp(y, dy, dy + oh - 1), old = (x: number, y: number) => x === nx(x) && y === ny(y);
  const dist = (x: number, y: number) => Math.hypot(x - nx(x), y - ny(y)), seam = (x: number, y: number) => idx(nx(x), ny(y));
  const terrain: Terrain[] = new Array(W * H).fill("grass"), elevation: number[] = new Array(W * H).fill(0), zones = new Uint8Array(W * H).fill(own), was = zonesOf(map);
  for (let y = 0; y < oh; y++) for (let x = 0; x < ow; x++) { const i = idx(x + dx, y + dy), j = y * ow + x; terrain[i] = map.terrain[j]!; elevation[i] = map.elevation[j]!; if (was) zones[i] = was[j]!; }
  const n1 = valueNoise(rng, W, H, 13), n2 = valueNoise(rng, W, H, 5), n3 = valueNoise(rng, W, H, 2.5), forestN = valueNoise(rng, W, H, 6), meadowN = valueNoise(rng, W, H, 5), sandN = valueNoise(rng, W, H, 3);
  const stream = (X: number, Y: number) => { const x = X - ox, y = Y - oy; let d = Math.abs(x - riverX(y)) - 0.55; if (x > 80) d = Math.min(d, Math.abs(x - brookX(y))); BROOKS.forEach((_, k) => { d = Math.min(d, Math.abs(x - farBrook(k, y))); }); return d; };
  const strip = (): { x: number; y: number } => { for (;;) { const x = rng.int(2, W - 3), y = rng.int(2, H - 3); if (!old(x, y)) return { x, y }; } };
  const hills = Array.from({ length: 3 }, () => ({ ...strip(), h: rng.range(0.25, 0.5), r: rng.range(50, 130) }));
  const ease = (t: number) => { t = clamp(t); return t * t * (3 - 2 * t); }, sea = base === "coast";
  // ---- lie of the land and ground cover; every patch of new land has its landscape (shared/landscape.ts)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (old(x, y)) continue;
    const i = idx(x, y), d = dist(x, y), dw = stream(x, y), shore = sea ? x - ox - shoreX(y - oy) : 99, L = landAt(home, base, x - ox, y - oy), at = sea && shore < 14 ? FORMS.coast : L.form;
    zones[i] = sea && shore < 14 ? own : LANDSCAPES.indexOf(L.land);
    /** a landscape by the sea far from the home coast has a bay of its own */
    const bay = L.land === "coast" && !(sea && shore < 40) ? L.d - 8.5 - 2.5 * n3(x, y) : 99, wet = Math.min(dw, bay + 0.8);
    let e = n1(x, y) * 0.6 + n2(x, y) * 0.3 + n3(x, y) * 0.1 + at.rise + at.rough * n2(x, y);
    for (const q of hills) e += q.h * Math.exp(-((x - q.x) ** 2 + (y - q.y) ** 2) / q.r);
    if (sea) e *= clamp(shore / 12, 0.1, 1); // [Beginnings]
    if (wet < 7) e *= 0.55 + 0.45 * Math.max(0, wet) / 7;
    e = clamp((e - 0.12) / 0.8);
    if (d < 7) e = elevation[seam(x, y)]! * (1 - ease(d / 7)) + e * ease(d / 7);
    elevation[i] = e;
    let t: Terrain = meadowN(x, y) + at.meadow > 0.55 ? "meadow" : "grass";
    if (forestN(x, y) + at.wood > (dw < 9 ? 0.72 : 0.58)) t = "forest"; // open banks
    if (at.sand > 0.02 && dw > 3 && t !== "forest" && sandN(x, y) * 0.5 + n2(x, y) * 0.5 < at.sand) t = "sand";
    if (e > at.rock) t = "rock";
    if (shore < 2.2 || bay < 2.4) t = "sand";
    if (dw < 0.8 || bay < 0) t = "water"; else if (dw < 1.7 && sandN(x, y) > 0.47) t = "sand";
    if (shore < 0) t = "water"; // [Beginnings] the sea
    if (t !== "water" && d < 3.5 && rng.chance(1 - d / 3.8)) { const o = terrain[seam(x, y)]!; t = o === "water" || o === "road" || o === "plaza" || o === "field" ? "grass" : o; }
    terrain[i] = t;
  }
  // ---- the roads that left the old map go on to the new edge
  const cost = (i: number) => { if (old(i % W, (i / W) | 0)) return Infinity; switch (terrain[i]) { case "road": return 1; case "water": return 30; case "rock": return 24; case "forest": return 6; default: return 4; } };
  const carve = (sx: number, sy: number, gx: number, gy: number) => { if (terrain[idx(gx, gy)] !== "road") terrain[idx(gx, gy)] = "grass"; for (const i of astar(W, H, cost, idx(sx, sy), idx(gx, gy), 1) ?? []) terrain[i] = "road"; };
  const x1 = dx + ow - 1, y1 = dy + oh - 1, road = (x: number, y: number) => terrain[idx(x, y)] === "road";
  for (const [on, x, sx, gx] of [[W - 1 > x1, x1, x1 + 1, W - 1], [dx > 0, dx, dx - 1, 0]] as const) if (on) for (let y = dy; y <= y1; y++) if (road(x, y) && (y === dy || !road(x, y - 1))) carve(sx, y, gx, clamp(y + rng.int(-4, 4), 1, H - 2));
  for (const [on, y, sy, gy] of [[H - 1 > y1, y1, y1 + 1, H - 1], [dy > 0, dy, dy - 1, 0]] as const) if (on) for (let x = dx; x <= x1; x++) if (road(x, y) && (x === dx || !road(x - 1, y))) carve(x, sy, clamp(x + rng.int(-4, 4), 1, W - 2), gy);
  // ---- trees, bushes, flowers, stones (same rules as land.ts)
  const props: Prop[] = map.props.map((p) => ({ ...p, x: Math.round((p.x + dx) * 1000) / 1000, y: Math.round((p.y + dy) * 1000) / 1000 }));
  const put = (kind: Prop["kind"], x: number, y: number) => props.push({ kind, x: Math.round((x + rng.range(0.15, 0.85)) * 1000) / 1000, y: Math.round((y + rng.range(0.2, 0.9)) * 1000) / 1000, v: Math.round(rng.next() * 1000) / 1000 });
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (old(x, y)) continue;
    const t = terrain[idx(x, y)], tree = (): Prop["kind"] => (rng.chance(elevation[idx(x, y)]! > 0.55 || LANDSCAPES[zones[idx(x, y)]!] === "mountains" ? 0.75 : LANDSCAPES[zones[idx(x, y)]!] === "desert" || LANDSCAPES[zones[idx(x, y)]!] === "plains" ? 0.12 : LANDSCAPES[zones[idx(x, y)]!] === "forest" ? 0.35 : 0.5) ? "tree_pine" : "tree_oak");
    if (t === "forest") { put(tree(), x, y); if (rng.chance(0.55)) put(tree(), x, y); if (rng.chance(0.06)) put("bush", x, y); }
    else if (t === "grass" || t === "meadow") { if (rng.chance(t === "meadow" ? 0.18 : 0.03)) put("flowers", x, y); else if (rng.chance(0.04)) put("bush", x, y); else if (rng.chance(0.03)) put(tree(), x, y); else if (rng.chance(0.01)) put("stone", x, y); }
    else if (t === "rock") { if (rng.chance(0.3)) put("stone", x, y); if (rng.chance(0.1)) put("tree_pine", x, y); }
    else if (t === "sand") { if (rng.chance(0.05)) put("stone", x, y); else if (rng.chance(0.03)) put("bush", x, y); }
  }
  map.width = W; map.height = H; map.terrain = terrain; if (ox) map.ox = ox; if (oy) map.oy = oy; if (zones.some((z) => z !== own)) map.zones = packZones(zones);
  map.elevation = elevation.map((e) => Math.round(e * 1000) / 1000);
  map.props = props.sort((a, b) => a.y - b.y);
  mendRoads(map); bench(map, (i) => !old(i % W, (i / W) | 0)); // [Ground]
  return rollFinds(map, rng, (x, y) => !old(x, y) && dist(x, y) >= 2, have, ["fertile"], 2);
}

/** Nobody walks between two road tiles that only touch at a corner when there is water on both sides (astar.ts cuts no corners):
 *  where a road crosses a stream diagonally the bridge gets the missing tile. Without it all land beyond is out of reach. */
export function mendRoads(map: WorldMap): number {
  const W = map.width, H = map.height, t = map.terrain; let n = 0;
  for (let y = 0; y < H - 1; y++) for (let x = 0; x < W - 1; x++) {
    const a = y * W + x, b = a + 1, c = a + W, d = c + 1;
    if (t[a] === "road" && t[d] === "road" && (t[b] === "water" || t[c] === "water") && t[b] !== "road" && t[c] !== "road") { t[t[b] === "water" ? b : c] = "road"; n++; }
    else if (t[b] === "road" && t[c] === "road" && (t[a] === "water" || t[d] === "water") && t[a] !== "road" && t[d] !== "road") { t[t[a] === "water" ? a : d] = "road"; n++; }
  }
  return n;
}

/** what a site in new land turns out to be: weights in percent (the rest of 100 is nothing at all) */
export const FINDS: [PlaceKind, number][] = [
  ["fertile", 14], ["timber", 11], ["stone", 10], ["hunting", 10], ["ore", 9], ["spring", 8], ["clay", 8], ["fishing", 6], ["berries", 5], ["mushrooms", 4], // useful: 85 %
  ["scenic", 9], ["ruins", 3], // decorative
];
/** [Landscapes] what lies rather in one landscape than in another */
const LEAN: Partial<Record<Landscape, Partial<Record<PlaceKind, number>>>> = {
  mountains: { ore: 2, stone: 2, fertile: 0.6 }, forest: { timber: 1.6, mushrooms: 1.6, hunting: 1.4 }, plains: { fertile: 1.6, hunting: 1.2, ore: 0.5 }, coast: { fishing: 2, clay: 1.4 }, desert: { fertile: 0.5, ruins: 2, spring: 1.6, clay: 0.6 },
};
/** one site per so many tiles of new land; chance that something dangerous sits there (scenery: half) */
export const SITE_TILES = 280, HAZARD_CHANCE = 0.3;
export type Hazard = "wolves" | "bandits" | "rockfall" | "bog" | "snakes" | "haunting";
/** who can deal with it alone; how many it takes without them; working minutes */
export const HAZARDS: Record<Hazard, { skills: Job[]; group: number; work: number; at?: PlaceKind[] }> = {
  wolves: { skills: ["hunter", "watchman"], group: 4, work: 4500, at: ["hunting", "timber", "berries", "mushrooms", "fertile", "scenic"] },
  bandits: { skills: ["watchman"], group: 6, work: 6000 },
  rockfall: { skills: ["miner", "smith"], group: 4, work: 7000, at: ["stone", "ore", "ruins"] },
  bog: { skills: ["carpenter", "brickmaker"], group: 5, work: 7000, at: ["spring", "clay", "fishing", "fertile"] },
  snakes: { skills: ["healer", "hunter"], group: 3, work: 3500, at: ["fertile", "berries", "stone", "scenic", "clay"] },
  haunting: { skills: ["priest", "mystic", "philosopher"], group: 5, work: 3000, at: ["ruins", "scenic", "timber", "spring"] },
};

/** roll the finds for the land where `free` holds (nobody has been there yet); changes terrain and props to match */
export function rollFinds(map: WorldMap, rng: Rng, free: (x: number, y: number) => boolean, have: Place[], always: PlaceKind[] = [], rim = 3): Place[] {
  const W = map.width, H = map.height, terrain = map.terrain, idx = (x: number, y: number) => y * W + x, on = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < H;
  const spots: { x: number; y: number }[] = [];
  let land = 0; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (free(x, y) && terrain[idx(x, y)] !== "water") { if (x >= rim && y >= rim && x < W - rim && y < H - rim) spots.push({ x, y }); if (rim < 3 || x > 2 && y > 2 && x < W - 3 && y < H - 3) land++; }
  if (!spots.length) return [];
  const count = (cx: number, cy: number, r: number, ok: (t: Terrain) => boolean) => { let n = 0; for (let y = Math.ceil(cy - r); y <= cy + r; y++) for (let x = Math.ceil(cx - r); x <= cx + r; x++) if (on(x, y) && Math.hypot(x - cx, y - cy) <= r && ok(terrain[idx(x, y)]!)) n++; return n; };
  const open = (t: Terrain) => t === "grass" || t === "meadow", wet = (t: Terrain) => t === "water", wood = (t: Terrain) => t === "forest";
  const places: Place[] = [], props: Prop[] = [], cleared = new Set<number>();
  let id = have.reduce((n, p) => Math.max(n, Number(p.id.slice(1)) || 0), -1);
  /** change the ground around a site; roads, water and fields stay */
  const stamp = (cx: number, cy: number, r: number, to: Terrain, chance = 1) => {
    for (let y = Math.ceil(cy - r); y <= cy + r; y++) for (let x = Math.ceil(cx - r); x <= cx + r; x++) {
      if (!on(x, y) || !free(x, y) || Math.hypot(x - cx, y - cy) > r || !rng.chance(chance)) continue;
      const t = terrain[idx(x, y)]!; if (open(t) || wood(t) || t === "sand" || t === "rock") { terrain[idx(x, y)] = to; cleared.add(idx(x, y)); }
    }
  };
  const put = (kind: Prop["kind"], x: number, y: number, r: number) => { const a = rng.range(0, Math.PI * 2), d = Math.sqrt(rng.next()) * r, px = x + 0.5 + Math.cos(a) * d, py = y + 0.5 + Math.sin(a) * d; if (on(Math.floor(px), Math.floor(py)) && free(Math.floor(px), Math.floor(py)) && !["water", "road", "field"].includes(terrain[idx(Math.floor(px), Math.floor(py))]!)) props.push({ kind, x: Math.round(px * 1000) / 1000, y: Math.round(py * 1000) / 1000, v: Math.round(rng.next() * 1000) / 1000 }); };
  const KIND: Record<PlaceKind, { r: number; score: (x: number, y: number) => number; make?: (p: Place) => void }> = {
    fertile: { r: 4.6, score: (x, y) => count(x, y, 4.5, (t) => open(t) || wood(t)) - count(x, y, 5, (t) => wet(t) || t === "rock" || t === "road") * 3, make: (p) => {
      const tiles: number[] = [], far = (i: number) => Math.hypot((i % W) - p.x, ((i / W) | 0) - p.y);
      for (let y = p.y - 5; y <= p.y + 5; y++) for (let x = p.x - 5; x <= p.x + 5; x++) if (on(x, y) && free(x, y) && Math.hypot(x - p.x, y - p.y) <= p.r && (open(terrain[idx(x, y)]!) || wood(terrain[idx(x, y)]!)) && !count(x, y, 1, wet)) tiles.push(idx(x, y));
      p.tiles = tiles.sort((a, b) => far(a) - far(b)).slice(0, 44);
    } },
    timber: { r: 4, score: (x, y) => count(x, y, 4, wood) - 8, make: (p) => { stamp(p.x, p.y, 3.6, "forest"); for (let k = 0; k < 46; k++) put(rng.chance(0.5) ? "tree_oak" : "tree_pine", p.x, p.y, 3.6); } },
    stone: { r: 2.6, score: (x, y) => map.elevation[idx(x, y)]! * 6 + count(x, y, 3, (t) => t === "rock"), make: (p) => { stamp(p.x, p.y, 2.2, "rock", 0.85); for (let k = 0; k < 7; k++) put("stone", p.x, p.y, 2.4); } },
    ore: { r: 2.6, score: (x, y) => map.elevation[idx(x, y)]! * 10, make: (p) => { stamp(p.x, p.y, 1.8, "rock"); for (let k = 0; k < 4; k++) put("stone", p.x, p.y, 2); } },
    clay: { r: 2, score: (x, y) => 1 + count(x, y, 3, wet) + count(x, y, 2, (t) => t === "sand"), make: (p) => stamp(p.x, p.y, 1.6, "sand") },
    spring: { r: 2.5, score: (x, y) => (count(x, y, 5, wet) ? 0 : 5 + rng.range(0, 6)), make: (p) => { stamp(p.x, p.y, 2.3, "meadow"); stamp(p.x + 1, p.y, 0.5, "water"); stamp(p.x + 1, p.y + 1, 0.5, "water"); for (let k = 0; k < 6; k++) put(rng.chance(0.7) ? "flowers" : "bush", p.x - 1, p.y, 1.6); } },
    fishing: { r: 3, score: (x, y) => (count(x, y, 1, wet) ? count(x, y, 3, wet) : 0) },
    hunting: { r: 5, score: (x, y) => count(x, y, 5, wood) - 25 }, mushrooms: { r: 3, score: (x, y) => count(x, y, 3, wood) - 12 },
    berries: { r: 3, score: (x, y) => { const f = count(x, y, 3, wood); return Math.min(f, 28 - f) - 5; }, make: (p) => { for (let k = 0; k < 9; k++) put("bush", p.x, p.y, 2.6); } },
    scenic: { r: 3, score: () => 1 + rng.range(0, 8), make: (p) => { stamp(p.x, p.y, 2.8, "meadow"); for (let k = 0; k < 16; k++) put("flowers", p.x, p.y, 2.8); if (rng.chance(0.5)) props.push({ kind: "tree_oak", x: p.x + 0.5, y: p.y + 0.5, v: 0.98 }); else for (let k = 0; k < 7; k++) props.push({ kind: "stone", x: p.x + 0.5 + Math.cos(k * 0.9) * 1.7, y: p.y + 0.5 + Math.sin(k * 0.9) * 1.7, v: 0.9 }); } },
    ruins: { r: 2, score: (x, y) => map.elevation[idx(x, y)]! * 10 - 4, make: (p) => { stamp(p.x, p.y, 2.6, "grass"); for (let k = 0; k < 14; k++) if (!rng.chance(0.25)) { const a = (k / 14) * Math.PI * 2, r = 1.9 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))); props.push({ kind: "stone", x: p.x + 0.5 + Math.cos(a) * r, y: p.y + 0.5 + Math.sin(a) * r, v: 0.75 + rng.next() * 0.25 }); } } },
  };
  /** [Landscapes] a find that does not suit the landscape is mostly rolled again */
  const suits = (k: PlaceKind, x: number, y: number) => LEAN[landOfTile(map, idx(x, y))]?.[k] ?? 1;
  const roll = (): PlaceKind | undefined => { let q = rng.range(0, 100); for (const [k, w] of FINDS) if ((q -= w) < 0) return k; return undefined; };
  const n = Math.round(land / SITE_TILES);
  for (let s = 0; s < n; s++) {
    const kind = always[s] ?? roll(); if (!kind) continue;
    const K = KIND[kind];
    let b: { x: number; y: number; v: number } | undefined;
    for (let k = 0; k < 140; k++) {
      const { x, y } = rng.pick(spots), t = terrain[idx(x, y)]!;
      if (t === "water" || t === "road" || t === "field" || [...have, ...places].some((p) => Math.hypot(p.x - x, p.y - y) < p.r + K.r + 2)) continue;
      const v = K.score(x, y) * suits(kind, x, y); if (v > 0 && (!b || v > b.v)) b = { x, y, v };
    }
    if (!b) continue;
    const name = rng.shuffle([...(T.farPlaces[kind] ?? [])]).find((q) => ![...have, ...places].some((p) => p.name === q.name));
    const p: Place = { id: `p${++id}`, kind, name: name?.name ?? "", at: name?.at ?? "", x: b.x, y: b.y, r: K.r }; // without a name: it gets the finder's
    K.make?.(p);
    if (rng.chance(kind === "scenic" ? HAZARD_CHANCE / 2 : HAZARD_CHANCE)) p.hazard = rng.pick((Object.keys(HAZARDS) as Hazard[]).filter((h) => !HAZARDS[h].at || HAZARDS[h].at!.includes(kind)));
    places.push(p);
  }
  map.props = [...map.props.filter((p) => !cleared.has(idx(Math.floor(p.x), Math.floor(p.y)))), ...props].sort((a, b) => a.y - b.y);
  return places;
}
