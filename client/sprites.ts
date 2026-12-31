// Procedural sprites: props (trees etc.), buildings, agent figures, emotion icons.
import type { AgentInfo, AgentState, Building, Emotion, Prop, Season } from "../shared/protocol.ts";
import { T, hash2, hashStr, makeCanvas, shade } from "./util.ts";

// ---------------------------------------------------------------- props
export interface Sprite { c: HTMLCanvasElement; ax: number; ay: number } // anchor = feet point inside canvas

const propCache = new Map<string, Sprite>();

function circle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, col: string) {
  ctx.fillStyle = col;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function oak(season: Season, v: number): Sprite {
  const s = 0.8 + v * 0.45;
  const W = Math.ceil(26 * s), H = Math.ceil(30 * s);
  const [c, x] = makeCanvas(W, H);
  const cx = W / 2, base = H - 2;
  // shadow
  x.fillStyle = "rgba(20,30,10,0.28)";
  x.beginPath(); x.ellipse(cx + 3, base, 9 * s, 3 * s, 0, 0, Math.PI * 2); x.fill();
  // trunk
  x.fillStyle = "#5b3f26"; x.fillRect(cx - 1.5 * s, base - 11 * s, 3 * s, 11 * s);
  x.fillStyle = "#7a5634"; x.fillRect(cx - 1.5 * s, base - 11 * s, 1, 11 * s);
  const pal: Record<Season, [string, string, string] | null> = {
    spring: ["#3f7a2c", "#5c9a3a", "#8cc25a"],
    summer: ["#365f22", "#4e7e2e", "#73a344"],
    autumn: ["#8a4a1c", "#c07028", "#e8a848"],
    winter: null,
  };
  const p = pal[season];
  const cy = base - 18 * s;
  if (p) {
    circle(x, cx, cy + 2 * s, 9 * s, p[0]);
    circle(x, cx - 4 * s, cy + 1 * s, 6 * s, p[0]);
    circle(x, cx + 4 * s, cy + 2 * s, 6 * s, p[0]);
    circle(x, cx - 1 * s, cy - 1 * s, 7.5 * s, p[1]);
    circle(x, cx + 3 * s, cy + 1 * s, 5 * s, p[1]);
    circle(x, cx - 3 * s, cy - 3 * s, 3.5 * s, p[2]);
    circle(x, cx + 1 * s, cy - 5 * s, 2.5 * s, p[2]);
    // leaf speckles
    for (let i = 0; i < 30; i++) {
      const a = hash2(i, 1, v * 100) * Math.PI * 2, r = hash2(i, 2, v * 100) * 8 * s;
      x.fillStyle = hash2(i, 3) > 0.5 ? p[2] : p[0];
      x.fillRect(Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r), 1, 1);
    }
  } else {
    // bare branches with snow
    x.strokeStyle = "#5b3f26"; x.lineWidth = 1;
    for (let i = 0; i < 7; i++) {
      const a = -Math.PI / 2 + (hash2(i, 5, v * 50) - 0.5) * 2.4;
      const l = (5 + hash2(i, 6, v * 50) * 6) * s;
      x.beginPath(); x.moveTo(cx, base - 10 * s);
      x.lineTo(cx + Math.cos(a) * l, base - 10 * s + Math.sin(a) * l); x.stroke();
      x.fillStyle = "#f4f8fc";
      x.fillRect(Math.round(cx + Math.cos(a) * l), Math.round(base - 10 * s + Math.sin(a) * l) - 1, 2, 1);
    }
  }
  return { c, ax: cx, ay: base };
}

function pine(season: Season, v: number): Sprite {
  const s = 0.8 + v * 0.5;
  const W = Math.ceil(18 * s), H = Math.ceil(32 * s);
  const [c, x] = makeCanvas(W, H);
  const cx = W / 2, base = H - 2;
  x.fillStyle = "rgba(20,30,10,0.28)";
  x.beginPath(); x.ellipse(cx + 3, base, 6 * s, 2.2 * s, 0, 0, Math.PI * 2); x.fill();
  x.fillStyle = "#4e3520"; x.fillRect(cx - 1, base - 6 * s, 2, 6 * s);
  const dark = "#24462a", mid = "#2f5c33", lite = "#467a43";
  for (let i = 0; i < 4; i++) {
    const y0 = base - 5 * s - i * 5.5 * s;
    const w = (8 - i * 1.6) * s;
    x.fillStyle = dark;
    x.beginPath(); x.moveTo(cx - w, y0); x.lineTo(cx + w, y0); x.lineTo(cx, y0 - 9 * s); x.fill();
    x.fillStyle = mid;
    x.beginPath(); x.moveTo(cx - w + 1, y0 - 1); x.lineTo(cx + 1, y0 - 1); x.lineTo(cx, y0 - 9 * s); x.fill();
    x.fillStyle = lite;
    x.fillRect(Math.round(cx - w / 2), Math.round(y0 - 3 * s), 1, 1);
    if (season === "winter") {
      x.fillStyle = "#f2f6fb";
      x.fillRect(Math.round(cx - w * 0.6), Math.round(y0 - 2), Math.round(w * 0.8), 1);
      x.fillRect(Math.round(cx - 1), Math.round(y0 - 9 * s), 2, 2);
    }
  }
  return { c, ax: cx, ay: base };
}

function small(kind: Prop["kind"], season: Season, v: number): Sprite {
  const [c, x] = makeCanvas(14, 12);
  const cx = 7, base = 10;
  switch (kind) {
    case "bush": {
      x.fillStyle = "rgba(20,30,10,0.25)";
      x.beginPath(); x.ellipse(cx + 1, base, 6, 2, 0, 0, Math.PI * 2); x.fill();
      const col = season === "autumn" ? "#9a6a2a" : season === "winter" ? "#6a6a5a" : "#3f6e2c";
      circle(x, cx - 2, base - 3, 3.5, col);
      circle(x, cx + 2, base - 3, 3.5, col);
      circle(x, cx, base - 5, 3.5, shade(col, 1.25));
      if (season === "summer" && v > 0.5) { x.fillStyle = "#c03040"; x.fillRect(cx - 2, base - 5, 1, 1); x.fillRect(cx + 2, base - 3, 1, 1); }
      if (season === "winter") { x.fillStyle = "#f2f6fb"; x.fillRect(cx - 3, base - 8, 6, 2); }
      break;
    }
    case "stone": {
      x.fillStyle = "rgba(0,0,0,0.25)";
      x.beginPath(); x.ellipse(cx + 1, base, 5, 2, 0, 0, Math.PI * 2); x.fill();
      x.fillStyle = "#7d7a72";
      x.beginPath(); x.ellipse(cx, base - 2, 4 + v * 2, 3 + v, 0, 0, Math.PI * 2); x.fill();
      x.fillStyle = "#a5a196"; x.fillRect(cx - 2, base - 4, 2, 1);
      break;
    }
    case "flowers": {
      const cols = ["#f0d040", "#e870a0", "#ffffff", "#9070e0"];
      for (let i = 0; i < 6; i++) {
        const px = 2 + Math.floor(hash2(i, 1, v * 99) * 10), py = 4 + Math.floor(hash2(i, 2, v * 99) * 6);
        x.fillStyle = "#3f6e2c"; x.fillRect(px, py, 1, 2);
        if (season !== "winter") { x.fillStyle = cols[(i + Math.floor(v * 4)) % 4]!; x.fillRect(px, py - 1, 1, 1); }
      }
      break;
    }
    case "wheat": {
      const col = season === "summer" ? "#c8b848" : season === "autumn" ? "#e0b850" : season === "spring" ? "#8ab84c" : "#8a7a5a";
      for (let i = 0; i < 5; i++) {
        x.fillStyle = col; x.fillRect(3 + i * 2, base - 6, 1, 6);
        x.fillStyle = shade(col, 1.2); x.fillRect(3 + i * 2, base - 7, 1, 2);
      }
      break;
    }
    case "stump": {
      x.fillStyle = "#5b3f26"; x.fillRect(cx - 3, base - 3, 6, 3);
      x.fillStyle = "#b08a5a"; x.fillRect(cx - 3, base - 4, 6, 2);
      break;
    }
    default: break;
  }
  return { c, ax: cx, ay: base };
}

export function propSprite(p: Prop, season: Season): Sprite {
  const v = Math.round(p.v * 3) / 3; // 4 variants per kind
  if (p.g !== undefined && p.g < 0.7) return propSprite({ ...p, kind: "bush", g: undefined }, season); // [Forest] sapling
  const key = `${p.kind}|${season}|${v}`;
  let s = propCache.get(key);
  if (!s) {
    s = p.kind === "tree_oak" ? oak(season, v) : p.kind === "tree_pine" ? pine(season, v) : small(p.kind, season, v);
    propCache.set(key, s);
  }
  return s;
}

// ---------------------------------------------------------------- buildings
export interface BuildingSprite {
  day: HTMLCanvasElement;
  lights: HTMLCanvasElement; // only lit window pixels, drawn additively at night
  ox: number; oy: number;    // canvas offset relative to footprint top-left (world px)
  smoke: { x: number; y: number }[]; // world px relative to footprint top-left
  sails?: { x: number; y: number; r: number };
  snowRoof: HTMLCanvasElement; // snow on roofs for winter
}

const WALLS = ["#e9dcc0", "#dccaa2", "#f0e6d2", "#d8c0a0", "#e6d0b0", "#cdb898"];
const ROOFS = ["#a44a32", "#8c3d2c", "#b5643c", "#6f5a48", "#7d4b3a", "#9b5a3a"];

interface Ctx2 { x: CanvasRenderingContext2D; l: CanvasRenderingContext2D; s: CanvasRenderingContext2D }

function windowAt(g: Ctx2, X: number, Y: number, w = 3, h = 3) {
  g.x.fillStyle = "#3a2e28"; g.x.fillRect(X, Y, w, h);
  g.x.fillStyle = "#6a8aa0"; g.x.fillRect(X, Y, w - 1, h - 1);
  g.x.fillStyle = "#3a2e28"; g.x.fillRect(X + Math.floor(w / 2), Y, 1, h);
  g.l.fillStyle = "#ffd070"; g.l.fillRect(X, Y, w - 1, h - 1);
  g.l.fillStyle = "rgba(255,170,70,0.25)"; g.l.fillRect(X - 1, Y - 1, w + 1, h + 1);
}

function doorAt(g: Ctx2, X: number, Y: number, w = 4, h = 6) {
  g.x.fillStyle = "#4a3220"; g.x.fillRect(X, Y, w, h);
  g.x.fillStyle = "#6a4a2e"; g.x.fillRect(X + 1, Y + 1, w - 2, h - 1);
  g.x.fillStyle = "#c8a050"; g.x.fillRect(X + w - 2, Y + Math.floor(h / 2), 1, 1);
}

/** Generic oblique house: wall front at bottom of footprint, gabled roof covering the rest. */
function house(g: Ctx2, X: number, Y: number, W: number, H: number, wall: string, roof: string, wallH: number, opts: { timber?: boolean; windows?: number; doorX?: number; chimney?: boolean; roofExtra?: number } = {}) {
  const eave = Y + H - wallH;
  const top = Y - (opts.roofExtra ?? 2);
  // shadow to the south-east
  g.x.fillStyle = "rgba(25,30,15,0.30)";
  g.x.fillRect(X + 3, Y + 3, W, H);
  // wall
  g.x.fillStyle = wall; g.x.fillRect(X, eave, W, wallH);
  g.x.fillStyle = shade(wall, 0.82); g.x.fillRect(X, Y + H - 1, W, 1);
  g.x.fillStyle = shade(wall, 0.88); g.x.fillRect(X + W - 2, eave, 2, wallH);
  if (opts.timber) {
    g.x.fillStyle = "#5a3e2a";
    g.x.fillRect(X, eave, W, 1);
    for (let i = X; i < X + W; i += 6) g.x.fillRect(i, eave, 1, wallH);
    g.x.fillRect(X, eave + Math.floor(wallH / 2), W, 1);
  }
  // hipped roof seen from above-south: back slope, two hips, lit front slope
  const ridge = top + Math.round((eave - top) * 0.38);
  const inset = Math.min(Math.round(W * 0.22), Math.round((eave - top) * 0.6));
  const L = X - 1, R = X + W + 1;
  const poly = (c: CanvasRenderingContext2D, col: string, pts: number[]) => {
    c.fillStyle = col; c.beginPath(); c.moveTo(pts[0]!, pts[1]!);
    for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i]!, pts[i + 1]!);
    c.closePath(); c.fill();
  };
  poly(g.x, shade(roof, 0.62), [L, top, R, top, R - inset, ridge, L + inset, ridge]);
  poly(g.x, shade(roof, 0.88), [L, top, L + inset, ridge, L, eave + 1]);
  poly(g.x, shade(roof, 0.7), [R, top, R - inset, ridge, R, eave + 1]);
  poly(g.x, roof, [L + inset, ridge, R - inset, ridge, R, eave + 1, L, eave + 1]);
  // tile rows on front slope
  g.x.save();
  g.x.beginPath(); g.x.moveTo(L + inset, ridge); g.x.lineTo(R - inset, ridge); g.x.lineTo(R, eave + 1); g.x.lineTo(L, eave + 1); g.x.closePath(); g.x.clip();
  g.x.fillStyle = shade(roof, 0.84);
  for (let yy = ridge + 3; yy < eave; yy += 3) g.x.fillRect(L, yy, W + 2, 1);
  g.x.fillStyle = shade(roof, 1.12);
  for (let yy = ridge + 1; yy < eave; yy += 3) for (let xx = L + ((yy >> 1) % 2) * 2; xx < R; xx += 4) g.x.fillRect(xx, yy, 1, 1);
  g.x.restore();
  g.x.fillStyle = shade(roof, 1.3); g.x.fillRect(L + inset, ridge, W + 2 - inset * 2, 1);
  g.x.fillStyle = shade(roof, 0.5); g.x.fillRect(L, eave + 1, W + 2, 1); // eave shadow line
  // snow on roof
  poly(g.s, "rgba(245,248,252,0.94)", [L, top, R, top, R, eave, L, eave]);
  poly(g.s, "rgba(200,212,230,0.9)", [R, top, R - inset, ridge, R, eave]);
  g.s.fillStyle = "rgba(215,225,240,0.95)"; g.s.fillRect(L + inset, ridge, W + 2 - inset * 2, 1);
  // chimney
  if (opts.chimney) {
    const cx = X + W - 6;
    g.x.fillStyle = "#7a6a5c"; g.x.fillRect(cx, top - 4, 3, ridge - top + 2);
    g.x.fillStyle = "#5a4a40"; g.x.fillRect(cx, top - 4, 3, 1);
  }
  // door + windows
  const dx = opts.doorX ?? X + Math.floor(W / 2) - 2;
  const dh = Math.min(6, wallH - 1);
  doorAt(g, dx, Y + H - dh - 1, 4, dh);
  const nW = opts.windows ?? Math.max(1, Math.floor(W / 10));
  const wy = eave + Math.max(1, Math.floor((wallH - 4) / 2) - 1);
  for (let i = 0; i < nW; i++) {
    const wx = X + Math.round(((i + 0.5) * W) / nW) - 1;
    if (Math.abs(wx - dx - 1) < 5) continue;
    windowAt(g, wx, wy);
  }
}

export function buildingSprite(b: Building): BuildingSprite {
  const pad = 8, extraTop = b.kind === "church" ? 44 : b.kind === "mill" ? 30 : 18;
  const W = b.w * T, H = b.h * T;
  const cw = W + pad * 2, ch = H + extraTop + pad;
  const [day, x] = makeCanvas(cw, ch);
  const [lights, l] = makeCanvas(cw, ch);
  const [snowRoof, s] = makeCanvas(cw, ch);
  const g: Ctx2 = { x, l, s };
  const X = pad, Y = extraTop; // footprint top-left inside canvas
  const r = hashStr(b.id);
  const wall = WALLS[Math.floor(r * WALLS.length)]!;
  const roof = ROOFS[Math.floor(hashStr(b.id + "r") * ROOFS.length)]!;
  const doorX = X + (b.door.x - b.x) * T + T / 2 - 2;
  const smoke: { x: number; y: number }[] = [];
  let sails: BuildingSprite["sails"];
  const wallH = Math.min(14, Math.max(8, Math.round(H * 0.42)));

  switch (b.kind) {
    case "house": {
      house(g, X + 1, Y + 2, W - 2, H - 3, wall, roof, wallH, { timber: r > 0.5, chimney: true, doorX });
      smoke.push({ x: W - 4, y: -1 });
      // little garden fence
      x.fillStyle = "#8a6a44";
      for (let i = 0; i < 4; i++) x.fillRect(X + W - 3 + 0, Y + H - 2 - i * 3, 1, 2);
      break;
    }
    case "church": {
      const towerW = Math.max(10, Math.round(W * 0.28));
      house(g, X + towerW - 2, Y + 4, W - towerW + 1, H - 5, "#e6e0d2", "#5c5a62", Math.min(16, wallH + 4), { windows: 3, doorX: -100, roofExtra: 6 });
      // tower
      const tx = X + 1, tTop = Y - 26;
      x.fillStyle = "rgba(25,30,15,0.30)"; x.fillRect(tx + 3, tTop + 30, towerW, H - 2);
      x.fillStyle = "#ece6d8"; x.fillRect(tx, tTop + 8, towerW, Y + H - 1 - (tTop + 8));
      x.fillStyle = "#cfc6b4"; x.fillRect(tx + towerW - 2, tTop + 8, 2, Y + H - 1 - (tTop + 8));
      // spire
      x.fillStyle = "#4c4a54";
      x.beginPath(); x.moveTo(tx - 1, tTop + 9); x.lineTo(tx + towerW + 1, tTop + 9); x.lineTo(tx + towerW / 2, tTop - 10); x.fill();
      x.fillStyle = "#6a6874";
      x.beginPath(); x.moveTo(tx - 1, tTop + 9); x.lineTo(tx + towerW / 2, tTop + 9); x.lineTo(tx + towerW / 2, tTop - 10); x.fill();
      s.fillStyle = "rgba(245,248,252,0.9)";
      s.beginPath(); s.moveTo(tx, tTop + 8); s.lineTo(tx + towerW / 2, tTop + 8); s.lineTo(tx + towerW / 2, tTop - 6); s.fill();
      // cross
      x.fillStyle = "#d8b048"; x.fillRect(tx + towerW / 2 - 0.5, tTop - 16, 1, 7); x.fillRect(tx + towerW / 2 - 2.5, tTop - 14, 5, 1);
      // clock / bell window
      x.fillStyle = "#3a3440"; x.fillRect(tx + towerW / 2 - 2, tTop + 13, 4, 5);
      x.fillStyle = "#c89a40"; x.fillRect(tx + towerW / 2 - 1, tTop + 16, 2, 2);
      // rose window + door on tower
      windowAt(g, tx + towerW / 2 - 2, tTop + 24, 4, 5);
      x.fillStyle = "#4a3220"; x.fillRect(tx + towerW / 2 - 3, Y + H - 9, 6, 8);
      x.fillStyle = "#6a4a2e"; x.fillRect(tx + towerW / 2 - 2, Y + H - 8, 4, 7);
      l.fillStyle = "rgba(255,200,110,0.55)"; l.fillRect(tx + towerW / 2 - 4, Y + H - 1, 8, 3);
      break;
    }
    case "tavern": {
      house(g, X + 1, Y + 2, W - 2, H - 3, "#d9c49a", "#7a3e2c", wallH + 1, { timber: true, chimney: true, windows: 3, doorX });
      smoke.push({ x: W - 4, y: -1 });
      // hanging sign with mug
      const sx = X + 3, sy = Y + H - wallH - 2;
      x.fillStyle = "#3a2a1a"; x.fillRect(sx, sy, 7, 1); x.fillRect(sx + 6, sy, 1, 3);
      x.fillStyle = "#8a5a2e"; x.fillRect(sx + 3, sy + 3, 7, 6);
      x.fillStyle = "#f0d070"; x.fillRect(sx + 5, sy + 4, 3, 4);
      x.fillStyle = "#fff8e0"; x.fillRect(sx + 5, sy + 4, 3, 1);
      x.fillStyle = "#f0d070"; x.fillRect(sx + 8, sy + 5, 1, 2);
      // benches & barrels
      x.fillStyle = "#6a4a2e"; x.fillRect(X + W - 10, Y + H + 1, 8, 2);
      x.fillStyle = "#7a5230"; x.fillRect(X - 3, Y + H - 6, 4, 6);
      x.fillStyle = "#4a3220"; x.fillRect(X - 3, Y + H - 4, 4, 1);
      l.fillStyle = "rgba(255,190,90,0.5)"; l.fillRect(doorX - 2, Y + H, 8, 4);
      break;
    }
    case "market": {
      x.fillStyle = "rgba(25,30,15,0.25)"; x.fillRect(X + 3, Y + 6, W - 4, H - 6);
      const stalls = Math.max(2, Math.floor(W / 20));
      const cols = [["#c84a3a", "#f2e6d0"], ["#3a6ac8", "#f2e6d0"], ["#d8a030", "#fff4d8"], ["#4a9a5a", "#f2e6d0"]];
      for (let i = 0; i < stalls; i++) {
        const sw = Math.floor((W - 4) / stalls) - 3, sx = X + 2 + i * (sw + 3), sy = Y + 6 + (i % 2) * 4;
        const [a, bcol] = cols[(i + Math.floor(r * 4)) % 4]!;
        // table + goods
        x.fillStyle = "#7a5634"; x.fillRect(sx, sy + 9, sw, 4);
        x.fillStyle = "#5a3e24"; x.fillRect(sx, sy + 13, 1, 4); x.fillRect(sx + sw - 1, sy + 13, 1, 4);
        const goods = ["#e0b040", "#c03030", "#80b040", "#d07020", "#a07850"];
        for (let k = 1; k < sw - 1; k += 2) { x.fillStyle = goods[(k + i) % goods.length]!; x.fillRect(sx + k, sy + 8, 2, 2); }
        // striped awning
        for (let k = 0; k < sw + 2; k++) { x.fillStyle = Math.floor(k / 2) % 2 ? a : bcol; x.fillRect(sx - 1 + k, sy, 1, 6); }
        x.fillStyle = shade(a, 0.7); x.fillRect(sx - 1, sy + 6, sw + 2, 1);
        x.fillStyle = "#5a3e24"; x.fillRect(sx - 1, sy + 6, 1, 7); x.fillRect(sx + sw, sy + 6, 1, 7);
        s.fillStyle = "rgba(245,248,252,0.9)"; s.fillRect(sx - 1, sy, sw + 2, 5);
      }
      // crates & sacks
      x.fillStyle = "#9a7448"; x.fillRect(X + W - 8, Y + H - 6, 5, 5);
      x.fillStyle = "#6a4a2e"; x.fillRect(X + W - 8, Y + H - 4, 5, 1);
      x.fillStyle = "#e8dcc0"; x.fillRect(X + 2, Y + H - 5, 4, 4);
      break;
    }
    case "farm": {
      // farmhouse left, red barn right, fence
      const hw = Math.round(W * 0.45);
      house(g, X + 1, Y + 4, hw, H - 6, wall, roof, wallH, { chimney: true, doorX: X + Math.floor(hw / 2) - 1 });
      smoke.push({ x: hw - 4, y: 1 });
      const bx = X + hw + 3, bw = W - hw - 4;
      house(g, bx, Y + 1, bw, H - 3, "#9a3a2c", "#5a4a3e", wallH + 2, { windows: 0, doorX: -100 });
      x.fillStyle = "#e8dcc0"; // barn door cross
      const ddx = bx + Math.floor(bw / 2) - 4, ddy = Y + H - 2 - (wallH + 2) + 3;
      x.fillRect(ddx, ddy, 8, 1); x.fillRect(ddx, ddy + wallH - 2, 8, 1); x.fillRect(ddx, ddy, 1, wallH - 1); x.fillRect(ddx + 7, ddy, 1, wallH - 1);
      x.fillStyle = "#6a2a20"; x.fillRect(ddx + 1, ddy + 1, 6, wallH - 3);
      x.fillStyle = "#e8dcc0"; for (let k = 0; k < 6; k++) x.fillRect(ddx + 1 + k, ddy + 1 + Math.floor((k * (wallH - 3)) / 6), 1, 1);
      // hay
      x.fillStyle = "#e0c060"; x.fillRect(X + W - 6, Y + H - 3, 5, 3);
      break;
    }
    case "mill": {
      const mx = X + W / 2, base = Y + H - 2;
      x.fillStyle = "rgba(25,30,15,0.3)"; x.beginPath(); x.ellipse(mx + 4, base, W / 2.6, 4, 0, 0, Math.PI * 2); x.fill();
      // tapered tower
      x.fillStyle = "#e4d8c0";
      x.beginPath(); x.moveTo(mx - 10, base); x.lineTo(mx + 10, base); x.lineTo(mx + 7, base - 30); x.lineTo(mx - 7, base - 30); x.fill();
      x.fillStyle = "#c8baa0";
      x.beginPath(); x.moveTo(mx + 4, base); x.lineTo(mx + 10, base); x.lineTo(mx + 7, base - 30); x.lineTo(mx + 3, base - 30); x.fill();
      // cap
      x.fillStyle = "#6a4a3a";
      x.beginPath(); x.moveTo(mx - 9, base - 30); x.lineTo(mx + 9, base - 30); x.lineTo(mx, base - 42); x.fill();
      s.fillStyle = "rgba(245,248,252,0.9)";
      s.beginPath(); s.moveTo(mx - 7, base - 32); s.lineTo(mx + 3, base - 32); s.lineTo(mx, base - 41); s.fill();
      doorAt(g, mx - 2, base - 7, 4, 7);
      windowAt(g, mx - 1, base - 20, 3, 3);
      sails = { x: mx - X, y: base - 31 - Y, r: 17 };
      // sacks
      x.fillStyle = "#efe6d0"; x.fillRect(mx + 9, base - 4, 3, 4); x.fillRect(mx + 12, base - 3, 3, 3);
      break;
    }
    case "bakery": {
      house(g, X + 1, Y + 2, W - 2, H - 3, "#ecdcc0", "#9a5a32", wallH, { chimney: true, timber: r > 0.4, doorX });
      smoke.push({ x: W - 4, y: -1 }, { x: W - 4, y: -1 });
      // pretzel sign
      x.strokeStyle = "#c08a3a"; x.lineWidth = 1.2;
      x.beginPath(); x.arc(X + 6, Y + H - wallH - 3, 3, 0, Math.PI * 2); x.stroke();
      x.fillStyle = "#3a2a1a"; x.fillRect(X + 3, Y + H - wallH - 7, 7, 1);
      // oven glow at night
      l.fillStyle = "rgba(255,140,60,0.5)"; l.fillRect(doorX - 1, Y + H - 1, 6, 3);
      break;
    }
    case "smithy": {
      // open-front workshop: roof on posts, dark interior, anvil, forge
      const wy = Y + H - wallH - 2;
      x.fillStyle = "rgba(25,30,15,0.3)"; x.fillRect(X + 4, Y + 4, W - 2, H - 3);
      x.fillStyle = "#3a302a"; x.fillRect(X + 2, wy, W - 4, wallH);
      x.fillStyle = "#8a8078"; x.fillRect(X + 2, wy, 3, wallH); x.fillRect(X + W - 5, wy, 3, wallH);
      // forge glow
      x.fillStyle = "#c04a20"; x.fillRect(X + 6, wy + wallH - 5, 5, 3);
      x.fillStyle = "#ffb040"; x.fillRect(X + 7, wy + wallH - 5, 3, 1);
      l.fillStyle = "#ff9a40"; l.fillRect(X + 6, wy + wallH - 5, 5, 3);
      l.fillStyle = "rgba(255,120,40,0.35)"; l.fillRect(X + 2, wy + 2, W - 4, wallH);
      // anvil
      x.fillStyle = "#5a5a62"; x.fillRect(X + W - 13, wy + wallH - 3, 6, 2); x.fillRect(X + W - 11, wy + wallH - 1, 2, 2);
      // roof
      const top = Y;
      x.fillStyle = "#5a524a"; x.fillRect(X, top, W, wy - top);
      x.fillStyle = "#6e665c"; for (let yy = top + 2; yy < wy; yy += 3) x.fillRect(X, yy, W, 1);
      x.fillStyle = "#3a342e"; x.fillRect(X, wy, W, 1);
      s.fillStyle = "rgba(245,248,252,0.9)"; s.fillRect(X, top, W, wy - top);
      // big stone chimney
      x.fillStyle = "#7a7068"; x.fillRect(X + 5, top - 8, 5, 10);
      x.fillStyle = "#5a524a"; x.fillRect(X + 5, top - 8, 5, 1);
      smoke.push({ x: 7.5, y: -9 - (Y - top) }, { x: 7.5, y: -9 });
      break;
    }
    case "woodcutter": {
      house(g, X + 1, Y + 3, Math.round(W * 0.6), H - 4, "#b08a5a", "#5a4632", wallH - 1, { timber: false, chimney: true, doorX: X + 6 });
      smoke.push({ x: Math.round(W * 0.6) - 4, y: 0 });
      // log pile
      for (let i = 0; i < 3; i++)
        for (let k = 0; k < 3 - i; k++) {
          const lx = X + Math.round(W * 0.62) + 2 + k * 5 + i * 2, ly = Y + H - 4 - i * 4;
          x.fillStyle = "#7a5634"; x.fillRect(lx, ly, 5, 4);
          x.fillStyle = "#d0aa70"; x.fillRect(lx, ly, 2, 4);
          x.fillStyle = "#a07a48"; x.fillRect(lx, ly + 1, 1, 2);
        }
      // chopping block with axe
      x.fillStyle = "#6a4a2e"; x.fillRect(X + W - 6, Y + H + 1, 4, 3);
      x.fillStyle = "#9a9aa2"; x.fillRect(X + W - 5, Y + H - 2, 2, 2);
      x.fillStyle = "#5a3e24"; x.fillRect(X + W - 4, Y + H - 3, 1, 4);
      break;
    }
    case "well": {
      const cx = X + W / 2, cy = Y + H / 2 + 2;
      x.fillStyle = "rgba(25,30,15,0.3)"; x.beginPath(); x.ellipse(cx + 2, cy + 4, 7, 3, 0, 0, Math.PI * 2); x.fill();
      x.fillStyle = "#8a8478"; x.beginPath(); x.ellipse(cx, cy + 2, 6, 4, 0, 0, Math.PI * 2); x.fill();
      x.fillStyle = "#2a4a64"; x.beginPath(); x.ellipse(cx, cy + 1, 4, 2.4, 0, 0, Math.PI * 2); x.fill();
      x.fillStyle = "#a8a296"; x.fillRect(cx - 6, cy + 2, 12, 2);
      x.fillStyle = "#5a3e24"; x.fillRect(cx - 6, cy - 9, 1, 11); x.fillRect(cx + 5, cy - 9, 1, 11);
      x.fillStyle = "#8c3d2c"; x.fillRect(cx - 8, cy - 12, 16, 3);
      x.fillStyle = "#6c2d20"; x.fillRect(cx - 8, cy - 10, 16, 1);
      s.fillStyle = "rgba(245,248,252,0.9)"; s.fillRect(cx - 8, cy - 12, 16, 2);
      x.fillStyle = "#6a4a2e"; x.fillRect(cx - 1, cy - 5, 3, 3);
      break;
    }
    case "school": {
      house(g, X + 1, Y + 2, W - 2, H - 3, "#e8d8b8", "#4a5a6a", wallH, { windows: 4, doorX, roofExtra: 3 });
      // bell turret
      const bx = X + W / 2 - 3;
      x.fillStyle = "#e8d8b8"; x.fillRect(bx, Y - 8, 6, 6);
      x.fillStyle = "#3a4a5a"; x.beginPath(); x.moveTo(bx - 1, Y - 8); x.lineTo(bx + 7, Y - 8); x.lineTo(bx + 3, Y - 14); x.fill();
      x.fillStyle = "#c8a040"; x.fillRect(bx + 2, Y - 6, 2, 3);
      // slate board by door
      x.fillStyle = "#2a3a30"; x.fillRect(X + 4, Y + H - 9, 6, 5);
      x.fillStyle = "#e8e8e0"; x.fillRect(X + 5, Y + H - 8, 3, 1);
      break;
    }
    case "graveyard": {
      // low stone wall + gate, graves inside
      x.fillStyle = "rgba(20,40,20,0.18)"; x.fillRect(X, Y, W, H);
      x.fillStyle = "#8a8478";
      x.fillRect(X, Y, W, 2); x.fillRect(X, Y + H - 2, W, 2); x.fillRect(X, Y, 2, H); x.fillRect(X + W - 2, Y, 2, H);
      x.fillStyle = "#a8a296"; x.fillRect(X, Y, W, 1);
      // gate gap at door
      const gx = (b.door.x - b.x) * T + T / 2 - 3;
      x.clearRect(X + gx, Y + H - 2, 6, 2);
      x.fillStyle = "#3a3a3a"; x.fillRect(X + gx, Y + H - 2, 1, 2); x.fillRect(X + gx + 5, Y + H - 2, 1, 2);
      for (let gy = Y + 6; gy < Y + H - 6; gy += 9)
        for (let gxx = X + 5; gxx < X + W - 6; gxx += 8) {
          const k = hash2(gxx, gy, 41);
          x.fillStyle = "rgba(60,40,20,0.35)"; x.fillRect(gxx - 1, gy + 3, 5, 3);
          if (k > 0.5) { x.fillStyle = "#a09a90"; x.fillRect(gxx, gy - 2, 3, 5); x.fillStyle = "#c8c2b6"; x.fillRect(gxx, gy - 2, 3, 1); }
          else { x.fillStyle = "#5a4a3a"; x.fillRect(gxx + 1, gy - 3, 1, 6); x.fillRect(gxx - 0, gy - 2, 3, 1); }
          if (k > 0.8) { x.fillStyle = "#e870a0"; x.fillRect(gxx + 1, gy + 3, 1, 1); }
        }
      break;
    }
  }
  return { day, lights, snowRoof, ox: -pad, oy: -extraTop, smoke, sails };
}

// ---------------------------------------------------------------- agents
export const EMO_COLOR: Record<Emotion, string> = {
  calm: "#9ab0a0", joy: "#f4d03a", sadness: "#5a8ad0", anger: "#e04a3a", fear: "#9a6ad0",
  curious: "#3ac0c8", love: "#f07aa8", grief: "#4a4a6a", shame: "#e8865a",
};

/** Emotion icon centred at (cx,cy) in world px, 7x7. */
export function drawEmotion(ctx: CanvasRenderingContext2D, e: Emotion, cx: number, cy: number, alpha = 1) {
  ctx.globalAlpha = alpha;
  const x = Math.round(cx) - 3, y = Math.round(cy) - 3;
  ctx.fillStyle = "rgba(20,15,10,0.85)";
  ctx.fillRect(x, y - 1, 7, 9); ctx.fillRect(x - 1, y, 9, 7);
  ctx.fillStyle = EMO_COLOR[e];
  ctx.fillRect(x, y, 7, 7);
  const k = "#1a1410";
  ctx.fillStyle = k;
  const P = (a: number, b: number) => ctx.fillRect(x + a, y + b, 1, 1);
  switch (e) {
    case "joy": P(2, 2); P(4, 2); P(1, 4); P(5, 4); P(2, 5); P(3, 5); P(4, 5); break;
    case "sadness": P(2, 2); P(4, 2); P(2, 4); P(3, 4); P(4, 4); P(1, 5); P(5, 5); ctx.fillStyle = "#bfe0ff"; P(5, 3); break;
    case "anger": P(1, 1); P(2, 2); P(5, 1); P(4, 2); P(2, 5); P(3, 5); P(4, 5); break;
    case "fear": P(2, 2); P(4, 2); P(3, 4); P(3, 5); P(2, 4); P(4, 4); P(2, 5); P(4, 5); break;
    case "curious": P(2, 1); P(3, 1); P(4, 1); P(4, 2); P(3, 3); P(3, 5); break; // "?"
    case "love": ctx.fillStyle = "#fff0f6"; P(1, 2); P(2, 1); P(4, 1); P(5, 2); P(1, 3); P(2, 3); P(3, 2); P(4, 3); P(5, 3); P(2, 4); P(3, 4); P(4, 4); P(3, 5); break;
    case "grief": ctx.fillStyle = "#cfd0e8"; P(2, 2); P(4, 2); P(2, 4); P(3, 4); P(4, 4); ctx.fillStyle = "#9fd0ff"; P(2, 3); P(4, 3); break;
    case "shame": P(2, 3); P(4, 3); ctx.fillStyle = "#c03a2a"; P(1, 4); P(5, 4); ctx.fillStyle = k; P(3, 5); break;
    case "calm": P(2, 2); P(4, 2); P(2, 5); P(3, 5); P(4, 5); break;
  }
  ctx.globalAlpha = 1;
}

const CARRY_COL: Record<NonNullable<AgentState["carrying"]>, [string, string]> = {
  wheat: ["#e0c050", "#b89a30"], flour: ["#f4efe4", "#c8c0b0"], bread: ["#b8783a", "#8a5428"],
  wood: ["#8a5e34", "#d0aa70"], tools: ["#9aa0a8", "#5a5a62"], herbs: ["#5ab04a", "#2f7a2a"], coins: ["#f0c838", "#b08a20"],
  ore: ["#8a5a3a", "#5a3a28"], charcoal: ["#2a2828", "#111"], // [Smithy]
};

/**
 * Draw a little person with feet at (fx, fy) world px. Height ≈ 14px adult.
 * phase: walk cycle (radians); child: smaller.
 */
export function drawAgent(ctx: CanvasRenderingContext2D, info: AgentInfo, st: AgentState, fx: number, fy: number, phase: number, child: boolean, alpha = 1) {
  ctx.save();
  ctx.globalAlpha = alpha;
  fx = Math.round(fx); fy = Math.round(fy);
  ctx.translate(fx, fy);
  if (child) ctx.scale(0.72, 0.72);
  const L = info.look;
  const walking = st.moving;
  const step = walking ? Math.sin(phase) : 0;
  const bob = walking ? Math.abs(Math.cos(phase)) > 0.7 ? -1 : 0 : 0;
  const sleepy = st.activity === "sleeping";
  // shadow
  ctx.fillStyle = "rgba(20,20,10,0.35)";
  ctx.fillRect(-3, -1, 6, 2); ctx.fillRect(-2, -2, 4, 1);
  const side = st.facing === "e" ? 1 : st.facing === "w" ? -1 : 0;
  // legs
  ctx.fillStyle = shade(L.pants, 0.75);
  const l1 = step > 0.3 ? -1 : 0, l2 = step < -0.3 ? -1 : 0;
  if (side) {
    ctx.fillRect(-1 + Math.round(step * 1.5), -4 + l1, 1, 4 - l1 * 0);
    ctx.fillRect(0 - Math.round(step * 1.5), -4 + l2, 1, 4);
  } else {
    ctx.fillRect(-2, -4 + l1, 1, 4 - l1);
    ctx.fillRect(1, -4 + l2, 1, 4 - l2);
  }
  ctx.fillStyle = "#2a1e16"; // shoes
  if (!side) { ctx.fillRect(-2, -1 + l1, 1, 1); ctx.fillRect(1, -1 + l2, 1, 1); }
  // pants + body
  ctx.translate(0, bob);
  ctx.fillStyle = L.pants; ctx.fillRect(-2, -6, 4, 2);
  ctx.fillStyle = L.shirt; ctx.fillRect(-2, -10, 4, 4);
  ctx.fillStyle = shade(L.shirt, 1.2); ctx.fillRect(-2, -10, 1, 3);
  // arms
  ctx.fillStyle = shade(L.shirt, 0.8);
  const arm = walking ? Math.round(step) : 0;
  const working = st.activity === "working";
  const swing = working ? Math.round(Math.sin(phase * 1.4) * 1.5) : 0;
  if (side) ctx.fillRect(side > 0 ? 0 : -1, -9 + arm, 1, 3);
  else { ctx.fillRect(-3, -9 + arm, 1, 3 + (st.activity === "praying" ? -1 : 0)); ctx.fillRect(2, -9 - arm + swing, 1, 3); }
  ctx.fillStyle = L.skin;
  if (!side) { ctx.fillRect(-3, -6 + arm, 1, 1); ctx.fillRect(2, -6 - arm + swing, 1, 1); }
  // head
  ctx.fillStyle = L.skin; ctx.fillRect(-2, -14, 4, 4);
  ctx.fillStyle = L.hair;
  if (st.facing === "n") ctx.fillRect(-2, -14, 4, 4);
  else if (side) { ctx.fillRect(-2, -14, 4, 1); ctx.fillRect(side > 0 ? -2 : 1, -14, 1, 3); }
  else { ctx.fillRect(-2, -14, 4, 1); ctx.fillRect(-2, -13, 1, 1); ctx.fillRect(1, -13, 1, 1); }
  if (info.sex === "f" && st.facing !== "s") { ctx.fillRect(-2, -12, 1, 3); ctx.fillRect(1, -12, 1, 3); }
  if (info.sex === "f" && st.facing === "s") { ctx.fillRect(-3, -13, 1, 3); ctx.fillRect(2, -13, 1, 3); }
  // eyes
  if (st.facing !== "n") {
    ctx.fillStyle = "#1a1410";
    if (sleepy) { if (!side) ctx.fillRect(-1, -11, 2, 1); }
    else if (side) ctx.fillRect(side > 0 ? 1 : -2, -12, 1, 1);
    else { ctx.fillRect(-1, -12, 1, 1); ctx.fillRect(1, -12, 1, 1); }
  }
  if (L.hat) {
    ctx.fillStyle = L.hat; ctx.fillRect(-3, -14, 6, 1); ctx.fillRect(-2, -16, 4, 2);
  }
  // carried item
  if (st.carrying) {
    const [a, b2] = CARRY_COL[st.carrying];
    if (st.carrying === "wood") { ctx.fillStyle = a; ctx.fillRect(-4, -12, 8, 2); ctx.fillStyle = b2; ctx.fillRect(3, -12, 1, 2); }
    else if (st.carrying === "flour" || st.carrying === "wheat") { ctx.fillStyle = a; ctx.fillRect(1, -16, 4, 4); ctx.fillStyle = b2; ctx.fillRect(1, -13, 4, 1); }
    else { ctx.fillStyle = a; ctx.fillRect(2, -8, 3, 3); ctx.fillStyle = b2; ctx.fillRect(2, -6, 3, 1); }
  }
  ctx.restore();
}
