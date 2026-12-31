// TheCity client entry: WebSocket, message handling, input, main loop.
import { whole } from "../shared/takt.ts";
import { WS_SLIM, type AgentInfo, type AgentState, type ClientMsg, type ServerMsg } from "../shared/protocol.ts";
import { ZOOMS, cam, clampCam, initRenderer, pickAgent, render, screenToWorld } from "./renderer.ts";
import { buildingSprite } from "./sprites.ts";
import { S, TICK_MS, type AgentView } from "./state.ts";
import { buildTerrain, resetTerrainCaches } from "./terrain.ts";
import {
  addChronicle, drawDashboard, drawMinimap, initDashboard, initUI, renderChronicle, resetMinimap,
  select, setConnected, setSender, updateDetail, updatePanel, updateTopbar,
} from "./ui.ts";
import { T, clamp } from "./util.ts";
import { applyStaticText } from "./i18n-dom.ts";

applyStaticText(); // static HTML text in the language of the world, before anything renders

const canvas = document.getElementById("game") as HTMLCanvasElement;
initRenderer(canvas);
initUI();
initDashboard();

// ---------------------------------------------------------------- network
let ws: WebSocket | null = null;
let retry = 1000;
function connect() {
  ws = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}${WS_SLIM}`);
  ws.onopen = () => { S.connected = true; retry = 1000; setConnected(true); };
  ws.onclose = () => {
    S.connected = false; setConnected(false);
    setTimeout(connect, retry);
    retry = Math.min(retry * 1.6, 8000);
  };
  ws.onerror = () => ws?.close();
  ws.onmessage = (ev) => {
    let m: ServerMsg;
    try { m = JSON.parse(ev.data as string); } catch { return; }
    handle(m);
  };
}
const send = (m: ClientMsg) => { if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(m)); };
setSender(send);
setConnected(false);
connect();

function addAgent(info: AgentInfo, fresh: boolean) {
  S.infos.set(info.id, info);
  // Server sends agentAdded also as an update (job, look, home changed): keep position/animation.
  const existing = S.agents.get(info.id);
  if (existing) { existing.info = info; return; }
  const home = S.buildingById.get(info.homeId);
  const x = home ? home.door.x + 0.5 : 0, y = home ? home.door.y + 0.5 : 0;
  const v: AgentView = {
    info, st: undefined as unknown as AgentState,
    fx: x, fy: y, tx: x, ty: y, t0: 0, x, y, phase: Math.random() * 6,
    born: fresh ? performance.now() : -1e9, seen: false,
  };
  S.agents.set(info.id, v);
}

function handle(m: ServerMsg) {
  switch (m.type) {
    case "init": {
      S.map = m.map;
      S.buildings = m.buildings;
      S.buildingById = new Map(m.buildings.map((b) => [b.id, b]));
      S.bSprites = new Map(m.buildings.map((b) => [b.id, buildingSprite(b)]));
      resetTerrainCaches();
      S.terrain = buildTerrain(m.map);
      resetMinimap();
      S.agents.clear();
      for (const a of m.agents) addAgent(a, false);
      S.time = m.time; S.stats = m.stats;
      S.chronicle = [...m.chronicle].sort((a, b) => b.year - a.year || b.day - a.day);
      S.hist = [{ t: performance.now(), s: m.stats }];
      renderChronicle();
      if (!initialised) {
        cam.x = S.terrain.plaza.x; cam.y = S.terrain.plaza.y;
        initialised = true;
      }
      updateTopbar();
      break;
    }
    case "tick": {
      const now = performance.now();
      S.time = m.time; { const st = { ...S.stats, ...m.stats } as Record<string, unknown>; for (const k of m.gone ?? []) delete st[k]; S.stats = st as unknown as NonNullable<typeof S.stats>; }
      S.tickInterval = clamp(now - S.lastTick, 80, 600);
      S.lastTick = now;
      const states: AgentState[] = [];
      for (const part of m.agents) {
        let v = S.agents.get(part.id);
        if (!v) {
          const info = S.infos.get(part.id);
          if (!info) continue;
          addAgent(info, false);
          v = S.agents.get(part.id)!;
        }
        const st = whole(v.seen ? v.st : undefined, part); if (!st) continue; states.push(st); // [Performance] only what changed arrives
        const jump = !v.seen || Math.hypot(st.x - v.x, st.y - v.y) > 4;
        v.fx = jump ? st.x : v.x; v.fy = jump ? st.y : v.y;
        v.tx = st.x; v.ty = st.y; v.t0 = now;
        if (jump) { v.x = st.x; v.y = st.y; }
        v.st = st; v.seen = true;
      }
      const last = S.hist[S.hist.length - 1];
      if (!last || now - last.t > 1000) {
        S.hist.push({ t: now, s: S.stats! });
        if (S.hist.length > 900) S.hist.shift();
      }
      updateTopbar();
      if (S.selected) updatePanel();
      break;
    }
    case "agentAdded": addAgent(m.agent, true); break;
    case "agentDied": {
      const v = S.agents.get(m.id);
      if (v) S.ghosts.push({ info: v.info, x: v.x, y: v.y, t: performance.now(), cause: m.cause });
      S.agents.delete(m.id);
      if (S.selected === m.id) select(null);
      break;
    }
    case "chronicle": addChronicle(m.entry); break;
    case "agentDetail": if (m.detail.id === S.selected) { S.detail = m.detail; updateDetail(); updatePanel(); } break;
  }
}
let initialised = false;

// ---------------------------------------------------------------- input
let drag: { x: number; y: number; cx: number; cy: number; moved: boolean } | null = null;
canvas.addEventListener("pointerdown", (e) => {
  drag = { x: e.clientX, y: e.clientY, cx: cam.x, cy: cam.y, moved: false };
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener("pointermove", (e) => {
  if (drag) {
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (Math.abs(dx) + Math.abs(dy) > 4) drag.moved = true;
    if (drag.moved) {
      cam.x = drag.cx - dx / cam.z; cam.y = drag.cy - dy / cam.z;
      clampCam();
      if (S.follow) { S.follow = false; document.getElementById("followBtn")!.classList.remove("on"); }
    }
  }
  S.hover = pickAgent(e.clientX, e.clientY);
  canvas.style.cursor = S.hover ? "pointer" : drag?.moved ? "grabbing" : "grab";
});
canvas.addEventListener("pointerup", (e) => {
  if (drag && !drag.moved) select(pickAgent(e.clientX, e.clientY));
  drag = null;
});
canvas.addEventListener("pointerleave", () => { S.hover = null; });
canvas.addEventListener("wheel", (e) => {
  e.preventDefault();
  const before = screenToWorld(e.clientX, e.clientY);
  cam.zi = clamp(cam.zi + (e.deltaY < 0 ? 1 : -1), 0, ZOOMS.length - 1);
  const after = screenToWorld(e.clientX, e.clientY);
  cam.x += before.x - after.x; cam.y += before.y - after.y;
  clampCam();
}, { passive: false });

const keys = new Set<string>();
window.addEventListener("keydown", (e: KeyboardEvent) => {
  if ((e.target as HTMLElement).tagName === "INPUT") return;
  keys.add(e.key.toLowerCase());
  if (e.key === "+" || e.key === "=") cam.zi = Math.min(cam.zi + 1, ZOOMS.length - 1);
  if (e.key === "-") cam.zi = Math.max(cam.zi - 1, 0);
  if (e.key === "Escape") select(null);
  if (e.key === " ") { send({ type: "setSpeed", speed: S.time?.speed ? 0 : 1 }); e.preventDefault(); }
});
window.addEventListener("keyup", (e: KeyboardEvent) => keys.delete(e.key.toLowerCase()));

// ---------------------------------------------------------------- loop
let lastFrame = performance.now();
let lastUi = 0;
function frame(now: number) {
  const dt = Math.min(0.1, (now - lastFrame) / 1000);
  lastFrame = now;

  // keyboard pan
  const sp = (600 * dt) / cam.z;
  let kx = 0, ky = 0;
  if (keys.has("arrowleft") || keys.has("a")) kx -= 1;
  if (keys.has("arrowright") || keys.has("d")) kx += 1;
  if (keys.has("arrowup") || keys.has("w")) ky -= 1;
  if (keys.has("arrowdown") || keys.has("s")) ky += 1;
  if (kx || ky) { cam.x += kx * sp; cam.y += ky * sp; clampCam(); S.follow = false; }

  // interpolate agents
  for (const v of S.agents.values()) {
    if (!v.seen) continue;
    const k = clamp((now - v.t0) / S.tickInterval, 0, 1);
    const nx = v.fx + (v.tx - v.fx) * k, ny = v.fy + (v.ty - v.fy) * k;
    const moved = Math.hypot(nx - v.x, ny - v.y);
    v.x = nx; v.y = ny;
    if (v.st.moving) v.phase += Math.max(dt * 9, moved * 30);
    else if (v.st.activity === "working") v.phase += dt * 6;
  }
  S.ghosts = S.ghosts.filter((g) => now - g.t < 6000);

  if (S.follow && S.selected) {
    const a = S.agents.get(S.selected);
    if (a) { cam.x += (a.x * T - cam.x) * Math.min(1, dt * 5); cam.y += (a.y * T - cam.y) * Math.min(1, dt * 5); }
  }

  render(now);
  if (now - lastUi > 250) {
    lastUi = now;
    drawMinimap(innerWidth, innerHeight);
    drawDashboard();
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// debug hook for automated tests
(window as unknown as { __city: unknown }).__city = { S, cam, select };
