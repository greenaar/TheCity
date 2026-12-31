// Deterministic village map generation: terrain, river, buildings, roads, props.
import { riverX } from "../shared/river.ts";
import { FORMS, shoreX, type Landscape } from "../shared/landscape.ts"; // [Beginnings]
export { riverX };
import type { Building, BuildingKind, Prop, Terrain, WorldMap } from "../shared/protocol.ts";
import { Rng, clamp } from "./rng.ts";
import { astar } from "./astar.ts";
import { bench } from "./gelaende.ts"; // [Ground]
import { HOUSE_SURNAMES } from "./speech.ts";
import { T } from "./text/world.ts";

export const MAP_W = 64;
export const MAP_H = 48;
export const PLAZA = { x: 23, y: 20, w: 7, h: 5 }; // central village square

export interface GeneratedWorld {
  map: WorldMap;
  buildings: Building[];
  bridgeRow: number;
  /** family name per house building id, so nobody has to parse the localized building name */
  families: Map<string, string>;
}

/** name of a house for a family ("Haus Berger" / "Berger House") */
export const houseName = (family: string) => T.house(family);
/** name of a newly built house for a family ("Neues Haus Berger" / "New Berger House") */
export const newHouseName = (family: string) => T.newHouse(family);
/** family name from a house building name, for old buildings that carry no family field */
export const houseFamily = (name: string) => T.familyOf(name);

/** smooth value noise, returns f(x,y) in 0..1 */
function valueNoise(rng: Rng, w: number, h: number, scale: number) {
  const gw = Math.ceil(w / scale) + 2, gh = Math.ceil(h / scale) + 2;
  const grid = Array.from({ length: gw * gh }, () => rng.next());
  const s = (t: number) => t * t * (3 - 2 * t);
  return (x: number, y: number) => {
    const fx = x / scale, fy = y / scale;
    const ix = Math.floor(fx), iy = Math.floor(fy);
    const tx = s(fx - ix), ty = s(fy - iy);
    const v = (a: number, b: number) => grid[b * gw + a]!;
    const top = v(ix, iy) * (1 - tx) + v(ix + 1, iy) * tx;
    const bot = v(ix, iy + 1) * (1 - tx) + v(ix + 1, iy + 1) * tx;
    return top * (1 - ty) + bot * ty;
  };
}

/** x position of the river centre line at row y */

export const SURNAMES = HOUSE_SURNAMES;
// positions in HOUSE_SURNAMES of the families that give their name to a workplace
const SUR = { bakery: 8, farmA: 12, farmB: 10, farmC: 16, smithy: 20 };

/** `land` changes only the lie of the land; the river, the square and the building spots stay, and "valley" is what every seed always gave */
export function generateWorld(seed = 1337, land: Landscape = "valley"): GeneratedWorld {
  const rng = new Rng(seed);
  const W = MAP_W, H = MAP_H, F = land === "plains" || land === "desert" ? FORMS[land] : undefined;
  const idx = (x: number, y: number) => y * W + x;
  const inb = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < H;

  // ---- elevation ----
  const n1 = valueNoise(rng, W, H, 12), n2 = valueNoise(rng, W, H, 5), n3 = valueNoise(rng, W, H, 2.5);
  const elevation: number[] = new Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let e = n1(x, y) * 0.6 + n2(x, y) * 0.3 + n3(x, y) * 0.1;
    // hills in the north-east and south-west corners
    e += 0.45 * Math.exp(-((x - 57) ** 2 + (y - 5) ** 2) / 70);
    e += 0.3 * Math.exp(-((x - 5) ** 2 + (y - 42) ** 2) / 60);
    if (F) e += F.rise + F.rough * n2(x, y); if (land === "mountains") e += 0.22 * n2(x, y) + 0.3 * Math.exp(-((x - 7) ** 2 + (y - 9) ** 2) / 90) + 0.35 * Math.exp(-((x - 55) ** 2 + (y - 40) ** 2) / 90); // [Beginnings]
    if (land === "coast") e *= clamp((x - shoreX(y)) / 12, 0.1, 1);
    // valley around the river, flat village centre
    const dr = Math.abs(x - riverX(y));
    if (dr < 6) e *= 0.55 + 0.45 * (dr / 6);
    const dc = Math.hypot(x - 26, y - 22);
    if (dc < 12) e = e * (0.6 + 0.4 * dc / 12) + 0.15 * (1 - dc / 12);
    elevation[idx(x, y)] = e;
  }
  // normalise
  let mn = Infinity, mx = -Infinity;
  for (const e of elevation) { mn = Math.min(mn, e); mx = Math.max(mx, e); }
  for (let i = 0; i < elevation.length; i++) elevation[i] = clamp((elevation[i]! - mn) / (mx - mn));

  // ---- base terrain ----
  const terrain: Terrain[] = new Array(W * H).fill("grass");
  const forestN = valueNoise(rng, W, H, 6), meadowN = valueNoise(rng, W, H, 5), sandN = valueNoise(rng, W, H, 3);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = idx(x, y);
    const dr = Math.abs(x - riverX(y));
    const dc = Math.hypot(x - 26, y - 22);
    let f = forestN(x, y);
    if (x < 14) f += 0.25;
    if (x > 50) f += 0.12;
    if (y < 6) f += 0.1;
    if (land === "forest") f += 0.24; else if (land === "mountains") f -= 0.06; else if (F) f += F.wood * (dr < 9 || x < 10 ? 0.25 : 1); // a village needs some wood in reach else if (land === "coast" && x < 14) f -= 0.3; // [Beginnings]
    let t: Terrain = "grass";
    if (meadowN(x, y) + (F?.meadow ?? 0) > 0.56) t = "meadow"; if (F?.sand && dr > 5 && dc > 15 && sandN(x, y) * 0.5 + n2(x, y) * 0.5 < F.sand) t = "sand"; // [Landscapes] a village in the desert lies in its oasis
    if (f > 0.68 && dc > (land === "forest" ? 11 : 13)) t = "forest";
    if (elevation[i]! > (land === "mountains" && dc > 12 ? 0.7 : 0.8)) t = "rock";
    if (land === "coast") { const ds = x - shoreX(y); if (ds < 0) { terrain[i] = "water"; continue; } if (ds < 2.2) t = "sand"; } // [Beginnings] the sea
    if (dr < 1.35) t = "water";
    else if (dr < 2.4 && sandN(x, y) > 0.45) t = "sand";
    terrain[i] = t;
  }
  // plaza
  for (let y = PLAZA.y; y < PLAZA.y + PLAZA.h; y++) for (let x = PLAZA.x; x < PLAZA.x + PLAZA.w; x++) terrain[idx(x, y)] = "plaza";

  // bridge across the river on the plaza row
  const bridgeRow = PLAZA.y + 2;
  for (let x = 0; x < W; x++) if (terrain[idx(x, bridgeRow)] === "water") terrain[idx(x, bridgeRow)] = "road";

  // ---- buildings ----
  const occupied = new Int16Array(W * H).fill(-1); // building index or -1
  const buildings: Building[] = [];
  const isPlaza = (x: number, y: number) =>
    x >= PLAZA.x && x < PLAZA.x + PLAZA.w && y >= PLAZA.y && y < PLAZA.y + PLAZA.h;

  function canPlace(x: number, y: number, w: number, h: number, onPlaza: boolean) {
    if (x < 2 || y < 2 || x + w > W - 2 || y + h + 1 > H - 2) return false;
    for (let yy = y - 1; yy <= y + h; yy++) for (let xx = x - 1; xx <= x + w; xx++) {
      if (!inb(xx, yy)) return false;
      if (occupied[idx(xx, yy)] !== -1) return false; // keep a 1-tile gap around buildings
      const inside = xx >= x && xx < x + w && yy >= y && yy < y + h;
      const t = terrain[idx(xx, yy)];
      if (inside) {
        if (t === "water" || t === "rock" || t === "road") return false;
        if (!onPlaza && isPlaza(xx, yy)) return false;
        if (onPlaza && !isPlaza(xx, yy)) return false;
      } else if (t === "water" && yy === y + h) return false;
    }
    const dx = x + Math.floor(w / 2), dy = y + h;
    const dt = terrain[idx(dx, dy)];
    return dt !== "water" && dt !== "rock";
  }

  function place(kind: BuildingKind, name: string, w: number, h: number, nx: number, ny: number, onPlaza = false): Building | null {
    for (let r = 0; r < 30; r++) {
      const cands: [number, number][] = [];
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        cands.push([nx + dx, ny + dy]);
      }
      for (const [x, y] of cands) {
        if (!canPlace(x, y, w, h, onPlaza)) continue;
        const b: Building = {
          id: `b${buildings.length}`, kind, name, x, y, w, h,
          door: { x: x + Math.floor(w / 2), y: y + h },
        };
        for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) {
          occupied[idx(xx, yy)] = buildings.length;
          if (!onPlaza) terrain[idx(xx, yy)] = "grass";
        }
        buildings.push(b);
        return b;
      }
    }
    console.warn(`[world] could not place ${kind} ${name}`);
    return null;
  }

  place("well", T.well, 1, 1, 26, 21, true);
  place("market", T.market, 3, 1, 23, 20, true);
  const church = place("church", T.church, 4, 5, 25, 12);
  place("graveyard", T.graveyard, 4, 3, church ? church.x + 6 : 32, church ? church.y + 1 : 12);
  place("tavern", T.tavern, 4, 3, 33, 20);
  place("school", T.school, 4, 3, 17, 15);
  place("bakery", T.bakery(HOUSE_SURNAMES[SUR.bakery]!), 3, 2, 20, 27);
  place("smithy", T.smithy(HOUSE_SURNAMES[SUR.smithy]!), 3, 2, 32, 27);
  place("mill", T.mill, 3, 3, Math.round(riverX(16)) - 5, 15);
  place("woodcutter", T.woodcutter, 3, 2, 12, 22);
  const farms = [
    place("farm", T.farm(HOUSE_SURNAMES[SUR.farmA]!), 3, 3, 14, 33),
    place("farm", T.farm(HOUSE_SURNAMES[SUR.farmB]!), 3, 3, 33, 36),
    place("farm", T.farm(HOUSE_SURNAMES[SUR.farmC]!), 3, 3, 54, 27),
  ].filter(Boolean) as Building[];

  // houses in rings around the plaza
  const names = rng.shuffle([...HOUSE_SURNAMES]);
  const families = new Map<string, string>();
  for (let i = 0; i < 20; i++) {
    const ang = (i / 20) * Math.PI * 2 + 0.3;
    const rad = 9 + (i % 3) * 2.5;
    const hx = Math.round(26 + Math.cos(ang) * rad * 1.25);
    const hy = Math.round(22 + Math.sin(ang) * rad);
    const family = names[i % names.length]!;
    const b = place("house", T.house(family), 2, 2, hx, hy);
    if (b) families.set(b.id, family);
  }

  // ---- fields around farms ----
  for (const f of farms) {
    for (let y = f.y - 3; y <= f.y + f.h + 5; y++) for (let x = f.x - 4; x <= f.x + f.w + 5; x++) {
      if (!inb(x, y)) continue;
      const i = idx(x, y);
      if (occupied[i] !== -1) continue;
      if (x >= f.x - 1 && x <= f.x + f.w && y >= f.y - 1 && y <= f.y + f.h + 1) continue; // yard
      const t = terrain[i];
      if (t === "grass" || t === "meadow" || t === "forest") terrain[i] = "field";
    }
  }

  // ---- roads (A* from every door to the plaza, plus to the map edges) ----
  const roadCost = (i: number) => {
    if (occupied[i] !== -1) return Infinity;
    switch (terrain[i]) {
      case "road": return 1;
      case "plaza": return 1;
      case "water": return Infinity;
      case "field": return 7;
      case "forest": return 6;
      case "rock": return 22;
      default: return 4;
    }
  };
  const plazaTarget = idx(PLAZA.x + 3, PLAZA.y + PLAZA.h - 1);
  const carve = (from: number, to: number) => {
    const p = astar(W, H, roadCost, from, to, 1);
    if (!p) { console.warn("[world] no road", from % W, (from / W) | 0); return; }
    for (const i of p) if (terrain[i] !== "plaza") terrain[i] = "road";
  };
  // main east–west road through the village (crosses the bridge)
  const eastEdge = idx(W - 1, bridgeRow), westEdge = idx(0, bridgeRow);
  terrain[eastEdge] = terrain[eastEdge] === "water" ? "road" : terrain[eastEdge]!;
  carve(idx(PLAZA.x + PLAZA.w - 1, bridgeRow), eastEdge);
  carve(idx(PLAZA.x, bridgeRow), westEdge);
  carve(plazaTarget, idx(26, H - 1)); // road to the south
  const sorted = [...buildings].sort((a, b) =>
    Math.hypot(a.door.x - 26, a.door.y - 22) - Math.hypot(b.door.x - 26, b.door.y - 22));
  for (const b of sorted) {
    const d = idx(b.door.x, b.door.y);
    if (terrain[d] !== "plaza") carve(d, plazaTarget);
  }

  // ---- props ----
  const props: Prop[] = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = idx(x, y);
    if (occupied[i] !== -1) continue;
    const t = terrain[i];
    const e = elevation[i]!;
    const tree = (): Prop["kind"] => (e > 0.55 || x > 50 ? (rng.chance(0.7) ? "tree_pine" : "tree_oak") : (rng.chance(0.75) ? "tree_oak" : "tree_pine"));
    if (t === "forest") {
      const n = rng.chance(0.55) ? 2 : 1;
      for (let k = 0; k < n; k++) props.push({ kind: tree(), x: x + rng.range(0.15, 0.85), y: y + rng.range(0.2, 0.9), v: rng.next() });
      if (rng.chance(0.08)) props.push({ kind: "stump", x: x + rng.range(0.2, 0.8), y: y + rng.range(0.2, 0.8), v: rng.next() });
    } else if (t === "field") {
      props.push({ kind: "wheat", x: x + 0.5, y: y + 0.5, v: rng.next() });
    } else if (t === "grass" || t === "meadow") {
      const nearDoor = buildings.some((b) => Math.abs(b.door.x - x) <= 1 && Math.abs(b.door.y - y) <= 1);
      if (nearDoor) continue;
      if (rng.chance(t === "meadow" ? 0.18 : 0.03)) props.push({ kind: "flowers", x: x + rng.range(0.2, 0.8), y: y + rng.range(0.2, 0.8), v: rng.next() });
      else if (rng.chance(0.035)) props.push({ kind: "bush", x: x + rng.range(0.2, 0.8), y: y + rng.range(0.2, 0.8), v: rng.next() });
      else if (rng.chance(0.025)) props.push({ kind: tree(), x: x + rng.range(0.2, 0.8), y: y + rng.range(0.3, 0.9), v: rng.next() });
      else if (rng.chance(0.01)) props.push({ kind: "stone", x: x + rng.range(0.2, 0.8), y: y + rng.range(0.2, 0.8), v: rng.next() });
    } else if (t === "rock") {
      if (rng.chance(0.3)) props.push({ kind: "stone", x: x + rng.range(0.2, 0.8), y: y + rng.range(0.2, 0.8), v: rng.next() });
      if (rng.chance(0.1)) props.push({ kind: "tree_pine", x: x + rng.range(0.2, 0.8), y: y + rng.range(0.3, 0.9), v: rng.next() });
    } else if (t === "sand") {
      if (rng.chance(0.06)) props.push({ kind: "stone", x: x + rng.range(0.2, 0.8), y: y + rng.range(0.2, 0.8), v: rng.next() });
    }
  }
  // sort by y so the client can draw back-to-front without sorting
  props.sort((a, b) => a.y - b.y);

  const map: WorldMap = { ...(land === "valley" ? {} : { land }), width: W, height: H, terrain, elevation: elevation.map((e) => Math.round(e * 1000) / 1000), props }; bench(map, () => true); // [Ground]
  return { map, buildings, bridgeRow, families };
}
