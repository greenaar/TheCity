// Smooth road + plaza masks for the terrain shader.
// The server carves roads as 1-tile A* paths with right-angle steps. Rendering those tiles directly looks
// blocky, so we extract a centreline graph from the road tiles, smooth the chains (Laplacian + Chaikin),
// and rasterise them as soft round-capped ribbons into a mask texture (R = road, G = plaza).
import * as THREE from "three";
import type { Terrain, WorldMap } from "../../shared/protocol.ts";

export const MASK_PX = 16; // mask pixels per tile

type Pt = [number, number];

export interface RoadMask {
  tex: THREE.DataTexture;
  /** tiles covered by the masks (road/plaza tiles), for base-type replacement */
  isPathTile(x: number, y: number): boolean;
  chains: Pt[][];
  /** [Paths] redraw the bare earth (alpha channel): trodden paths and the playground */
  setTrodden(map: WorldMap): void;
}

export function buildRoadMask(map: WorldMap, isBridgeTile: (x: number, y: number) => boolean): RoadMask {
  const W = map.width, H = map.height;
  const t = (x: number, y: number): Terrain | null => (x < 0 || y < 0 || x >= W || y >= H ? null : map.terrain[y * W + x]!);
  const isRoad = (x: number, y: number) => t(x, y) === "road" || (x >= 0 && y >= 0 && x < W && y < H && isBridgeTile(x, y));
  const isPlaza = (x: number, y: number) => t(x, y) === "plaza";

  // ---- graph over road tile centres (4-neighbourhood)
  const key = (x: number, y: number) => y * W + x;
  const nbrs = new Map<number, number[]>();
  const add = (a: number, b: number) => {
    if (!nbrs.has(a)) nbrs.set(a, []);
    if (!nbrs.get(a)!.includes(b)) nbrs.get(a)!.push(b);
  };
  // plaza "anchor" nodes: road tiles touching the plaza connect to a point inside the plaza
  const PLAZA_BASE = W * H;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!isRoad(x, y)) continue;
    const k = key(x, y);
    if (!nbrs.has(k)) nbrs.set(k, []);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const xx = x + dx, yy = y + dy;
      if (isRoad(xx, yy)) add(k, key(xx, yy));
      else if (isPlaza(xx, yy)) { const p = PLAZA_BASE + key(xx, yy); add(k, p); add(p, k); }
    }
    // diagonal steps (A* staircases that only touch at corners)
    for (const [dx, dy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]] as const) {
      const xx = x + dx, yy = y + dy;
      if (isRoad(xx, yy) && !isRoad(x + dx, y) && !isRoad(x, y + dy)) add(k, key(xx, yy));
    }
  }
  const pos = (n: number): Pt => {
    const m = n >= PLAZA_BASE ? n - PLAZA_BASE : n;
    return [(m % W) + 0.5, Math.floor(m / W) + 0.5];
  };

  // ---- trace chains between junctions / endpoints
  const visited = new Set<string>();
  const ek = (a: number, b: number) => (a < b ? `${a}_${b}` : `${b}_${a}`);
  const deg = (n: number) => nbrs.get(n)?.length ?? 0;
  const chains: Pt[][] = [];
  const junctions: Pt[] = [];
  const walk = (start: number, next: number) => {
    const pts: number[] = [start];
    let prev = start, cur = next;
    visited.add(ek(prev, cur));
    for (;;) {
      pts.push(cur);
      if (deg(cur) !== 2) break;
      const nx = nbrs.get(cur)!.find((n) => n !== prev)!;
      if (visited.has(ek(cur, nx))) break;
      visited.add(ek(cur, nx));
      prev = cur; cur = nx;
    }
    chains.push(pts.map(pos));
  };
  for (const [n, ns] of nbrs) {
    if (deg(n) === 2) continue;
    if (deg(n) >= 3 && n < PLAZA_BASE) junctions.push(pos(n));
    for (const m of ns) if (!visited.has(ek(n, m))) walk(n, m);
  }
  for (const [n, ns] of nbrs) for (const m of ns) if (!visited.has(ek(n, m))) walk(n, m); // pure loops

  // ---- smoothing
  const smoothed = chains.map((c) => {
    let p = c.map((q) => [q[0], q[1]] as Pt);
    // Laplacian: straightens stair steps into diagonals (endpoints fixed)
    for (let it = 0; it < 4; it++) {
      const q = p.map((v) => [v[0], v[1]] as Pt);
      for (let i = 1; i < p.length - 1; i++) {
        q[i]![0] = p[i]![0] * 0.4 + (p[i - 1]![0] + p[i + 1]![0]) * 0.3;
        q[i]![1] = p[i]![1] * 0.4 + (p[i - 1]![1] + p[i + 1]![1]) * 0.3;
      }
      p = q;
    }
    // Chaikin corner cutting
    for (let it = 0; it < 2 && p.length > 2; it++) {
      const q: Pt[] = [p[0]!];
      for (let i = 0; i < p.length - 1; i++) {
        const a = p[i]!, b = p[i + 1]!;
        q.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
      }
      q.push(p[p.length - 1]!);
      p = q;
    }
    return p;
  });

  // ---- rasterise
  const CW = W * MASK_PX, CH = H * MASK_PX;
  const mk = () => { const c = document.createElement("canvas"); c.width = CW; c.height = CH; return c; };
  const roadC = mk(), plazaC = mk();
  {
    const g = roadC.getContext("2d")!;
    g.fillStyle = "#000"; g.fillRect(0, 0, CW, CH);
    g.strokeStyle = "#fff"; g.fillStyle = "#fff";
    g.lineCap = "round"; g.lineJoin = "round";
    g.lineWidth = 0.72 * MASK_PX;
    for (const c of smoothed) {
      if (c.length < 2) continue;
      g.beginPath();
      g.moveTo(c[0]![0] * MASK_PX, c[0]![1] * MASK_PX);
      for (let i = 1; i < c.length; i++) g.lineTo(c[i]![0] * MASK_PX, c[i]![1] * MASK_PX);
      g.stroke();
    }
    for (const j of junctions) { g.beginPath(); g.arc(j[0] * MASK_PX, j[1] * MASK_PX, 0.5 * MASK_PX, 0, Math.PI * 2); g.fill(); }
    // lone road tiles (no neighbours) → small patch
    for (const [n, ns] of nbrs) if (ns.length === 0) { const p = pos(n); g.beginPath(); g.arc(p[0] * MASK_PX, p[1] * MASK_PX, 0.4 * MASK_PX, 0, Math.PI * 2); g.fill(); }
  }
  {
    const g = plazaC.getContext("2d")!;
    g.fillStyle = "#000"; g.fillRect(0, 0, CW, CH);
    g.fillStyle = "#fff";
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (isPlaza(x, y)) g.fillRect(x * MASK_PX, y * MASK_PX, MASK_PX, MASK_PX);
  }
  const blurred = (src: HTMLCanvasElement, px: number) => {
    const c = mk(), g = c.getContext("2d", { willReadFrequently: true })!;
    g.filter = `blur(${px}px)`;
    g.drawImage(src, 0, 0);
    return g.getImageData(0, 0, CW, CH).data;
  };
  const r = blurred(roadC, 0.16 * MASK_PX);
  const p = blurred(plazaC, 0.45 * MASK_PX);
  // [Village life] gravelled roads to the villages: blue channel, soft edges so it blends along the ribbon
  const gravel = map.gravel?.length ? (() => { const c = mk(), g = c.getContext("2d")!; g.fillStyle = "#000"; g.fillRect(0, 0, CW, CH); g.fillStyle = "#fff"; for (const i of map.gravel!) g.fillRect((i % W - 0.25) * MASK_PX, (Math.floor(i / W) - 0.25) * MASK_PX, 1.5 * MASK_PX, 1.5 * MASK_PX); return blurred(c, 0.3 * MASK_PX); })() : undefined;
  const data = new Uint8Array(CW * CH * 4);
  for (let i = 0; i < CW * CH; i++) { data[i * 4] = r[i * 4]!; data[i * 4 + 1] = p[i * 4]!; if (gravel) data[i * 4 + 2] = gravel[i * 4]!; }
  const tex = new THREE.DataTexture(data, CW, CH, THREE.RGBAFormat);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  // [Paths] bare earth: ribbons between neighbouring trodden tiles (the fainter end decides), the playground as one worn patch
  const setTrodden = (m: WorldMap) => {
    const c = mk(), g = c.getContext("2d")!, lv = new Map((m.trodden ?? []).map((k) => [k >> 2, k & 3]));
    g.fillStyle = "#000"; g.fillRect(0, 0, CW, CH); g.lineCap = "round";
    const at = (i: number): Pt => { const h = Math.imul(i + 7, 2654435761) >>> 0; return [(i % W + 0.5 + ((h & 255) / 255 - 0.5) * 0.34) * MASK_PX, (Math.floor(i / W) + 0.5 + (((h >> 8) & 255) / 255 - 0.5) * 0.34) * MASK_PX]; };
    const pathlike = (x: number, y: number) => isRoad(x, y) || isPlaza(x, y);
    for (const want of [1, 2, 3]) { // the clearest last, so it lies on top
      const v = [0, 125, 185, 255][want]!; g.strokeStyle = g.fillStyle = `rgb(${v},${v},${v})`; g.lineWidth = [0, 0.3, 0.36, 0.44][want]! * MASK_PX;
      for (const [i, l] of lv) {
        const x = i % W, y = Math.floor(i / W), p = at(i); let joined = false;
        for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [-1, 1], [-1, 0], [0, -1], [-1, -1], [1, -1]] as const) {
          const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const j = Y * W + X, o = lv.get(j), road = o === undefined && pathlike(X, Y);
          if (o === undefined && !road) continue;
          if (dx && dy && (lv.has(y * W + X) || lv.has(Y * W + x) || pathlike(X, y) || pathlike(x, Y))) continue; // a diagonal only where there is no corner to go round
          joined = true; if (Math.min(l, o ?? 3) !== want || (o !== undefined && j < i)) continue;
          const q: Pt = road ? [(X + 0.5) * MASK_PX, (Y + 0.5) * MASK_PX] : at(j); g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]); g.stroke();
        }
        if (!joined && l === want) { g.beginPath(); g.arc(p[0], p[1], 0.26 * MASK_PX, 0, Math.PI * 2); g.fill(); }
      }
    }
    if (m.play) { g.fillStyle = "#fff"; g.beginPath(); g.ellipse((m.play.x + 0.5) * MASK_PX, (m.play.y + 0.5) * MASK_PX, 2.75 * MASK_PX, 1.6 * MASK_PX, 0, 0, Math.PI * 2); g.fill(); }
    const a = blurred(c, 0.09 * MASK_PX); for (let i = 0; i < CW * CH; i++) data[i * 4 + 3] = a[i * 4]!;
    tex.needsUpdate = true;
  };
  setTrodden(map);

  return { tex, setTrodden, isPathTile: (x, y) => isRoad(x, y) || isPlaza(x, y), chains: smoothed };
}
