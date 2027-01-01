// TheCity 3D client entry: WebSocket + state (same protocol as the 2D client), input, main loop.
import { BushFx } from "./three/strauch3d.ts"; // [Bushes]
import { progress, ready } from "./three/laden.ts"; // [Loading]
import { whole } from "../shared/takt.ts";
import { patched, visible } from "../shared/karte.ts"; // [Small updates]
import type { Building } from "../shared/protocol.ts";
import { REAL_SECONDS_PER_VILLAGE_MINUTE, WS_SLIM, type AgentInfo, type AgentState, type ClientMsg, type Season, type ServerMsg } from "../shared/protocol.ts";
import { LANG } from "../shared/i18n.ts";
import { S, type AgentView } from "./state.ts";
import { World3D } from "./three/scene.ts";
import { TransportFx } from "./three/transport3d.ts"; // [Transport] carts, hearts, smelting furnace glow, site labels
import { Animals } from "./three/animals.ts"; // [Villagers]
import { initSiteNav } from "./sites.ts"; // [Transport] "To the mine" etc.
import { PEOPLE_ENV } from "./three/people.ts"; // [Look]
import {
  addChronicle, closeBuilding, drawDashboard, drawMinimap, initDashboard, initUI, recordInsideTalk, renderChronicle,
  select, selectBuilding, selectedBuilding, setCamAdapter, setConnected, setSender, updateBuildingPanel, updateDetail,
  updatePanel, updateTopbar,
  initNext, loadLand, showNext, // [What comes next]
  onGodAuth, sendSpeed, // [Password hardening]
} from "./ui3d.ts";
import { models as fetchModels, scenes as fetchScenes, town as fetchTown } from "./spaeter.ts"; import { isEntwKind, isTown, isTownKind } from "./three/models/arten.ts"; // [Smaller download]
import type { Scenes } from "./three/szenen.ts";
import { clamp } from "./util.ts";
import { addZeitung, initZeitung, setZeitung } from "./zeitung.ts"; // [Knowledge & Chronicle] Dorfzeitung
import { initBerichte, onBericht } from "./berichte.ts"; // [Monthly report] Berichte panel
import { drawPetitions, initPetitions } from "./bitten.ts"; // [Petitions]
import { CALM, weatherAt, weatherOn, type Weather } from "./wetter.ts"; // [Weather]
import { drawDay, eyesOf, initDay } from "./alltag.ts"; // [A day in a life]
import { closeAnimal, initAnimals, openAnimal } from "./tiere.ts"; // [Animals]
import { initInside } from "./innen.ts"; // [Inside]
import { initGameMenu, onGameMsg, reloadOnInit } from "./menu.ts"; // [Saves] save / load / new village
import { setPortraitRenderer } from "./three/portrait.ts"; // [UI]
import { initVisit, passes, tellBuilding, tellPerson, visitClock, visitStep, visiting } from "./tochter.ts"; // [Daughter village]
import { FlussFx } from "./three/fluss3d.ts"; // [River] boats, ferry
import { WildFx } from "./three/wild3d.ts"; // [Wild]
import { initKlang, updateKlang } from "./klang.ts"; // [Sound]
import { initZeitraffer } from "./zeitraffer.ts"; // [Time-lapse]
import { initBuch } from "./buch.ts"; // [Book]
import { FreizeitFx } from "./three/freizeit3d.ts"; // [Leisure] Kegel, Tanzbaum, Murmeln at gatherings
import { initSuche } from "./suche.ts"; // [Search]
import { ico } from "./icons.ts"; // [Search]
import { applyStaticText } from "./i18n-dom.ts";
import { HTML } from "./text/html.ts";

let shown = false;
function loadText(key: string) { const el = document.getElementById("loadText"); if (el) el.textContent = HTML[key] ?? ""; }
function loadDone() { progress(100, 100); const el = document.getElementById("loading"); if (!el) return; el.classList.add("done"); setTimeout(() => el.remove(), 700); }
applyStaticText(); // static HTML text in the language of the world, before anything renders
const params = new URLSearchParams(location.search);
const world = new World3D(document.getElementById("stage")!, document.getElementById("overlay")!, {
  fx: params.get("fx") !== "0",
  dpr: params.has("dpr") ? Number(params.get("dpr")) : undefined,
});
const transportFx = new TransportFx(world.scene, (x, z) => world.terrain?.heightAt(x, z) ?? 0, document.getElementById("overlay")!); // [Transport]
const freizeitFx = new FreizeitFx(world.scene, (x, z) => world.terrain?.heightAt(x, z) ?? 0); // [Leisure]
const flussFx = new FlussFx(world.scene, (x, z) => world.terrain?.heightAt(x, z) ?? 0, (x, z) => world.terrain?.waterLevelAt(x, z) ?? 0); // [River]
world.deckAt = (x, z) => scenes?.werk.decks.deckAt(x, z) ?? flussFx.deckAt(x, z); // [River] ferry [Crossings] stones, footbridges, tunnels
const bushFx = new BushFx(world.scene, (x, z) => world.terrain?.heightAt(x, z) ?? 0); // [Bushes] flowers and berries
const wildFx = new WildFx(world.scene, (x, z) => world.terrain?.heightAt(x, z) ?? 0); // [Wild] deer, boar, foxes, hares
const animals = new Animals(world.scene, (x, z) => world.terrain?.heightAt(x, z) ?? 0); // [Villagers] dogs, cats, horses, pigs, geese, bird flocks
/** [Smaller download] everything the first picture does not need; it is on its way while the ground is being built */
let scenes: Scenes | undefined, goal: typeof import("./three/szenen.ts").entwTarget | undefined;
void fetchScenes().then((m) => { if (m) { goal = m.entwTarget; scenes = new m.Scenes(world.scene, (x, z) => world.terrain?.heightAt(x, z) ?? 0, (x, z) => world.terrain?.waterLevelAt(x, z) ?? 0); joinTown(); } void loadLand(); });
/** the part a grown town needs: fetched as soon as the village has something in it, and only then */
let townPart: typeof import("./three/stadt.ts") | undefined, townOnItsWay: Promise<void> | undefined, townAsked = 0;
const joinTown = () => { if (townPart) scenes?.townHere(townPart.TownFx, world.scene, (x, z) => world.terrain?.heightAt(x, z) ?? 0, (x, z) => world.terrain?.waterLevelAt(x, z) ?? 0); };
const needTown = () => townOnItsWay ??= fetchTown().then((m) => { if (m) { townPart = m; joinTown(); world.townHere(m.buildTown); } });
const modelsHere = fetchModels().then((m) => { if (m) world.modelsHere(m); });
const cc = world.camCtl;
setCamAdapter({
  centerOn: (x, y) => cc.jumpTo(x, y),
  viewQuad: (out) => world.viewQuad(out),
  minimapBase: () => world.terrain?.minimap ?? null,
});
setPortraitRenderer(world.renderer); // [UI] villager portraits use the scene renderer
initUI();
initZeitung(); // [Knowledge & Chronicle]
initBerichte(); // [Monthly report]
initZeitraffer(); initBuch(); initKlang(); // [Time-lapse] [Sound]
initDashboard();
world.overlay.onBuildingClick = (id) => selectBuilding(id);
initSuche({ // [Search] find a person or building: select it, fly there, follow the person
  icon: ico("suche"),
  onAgent: (id) => { cc.dist = Math.min(cc.dist, 16); select(id, true); S.follow = true; document.getElementById("followBtn")?.classList.add("on"); },
  onBuilding: (id) => { const b = S.buildingById.get(id); if (!b) return; cc.dist = Math.min(cc.dist, 17); cc.jumpTo(b.x + b.w / 2, b.y + b.h / 2); S.follow = false; document.getElementById("followBtn")?.classList.remove("on"); selectBuilding(id); },
});
{ // [Transport] site labels select the site; dashboard buttons fly the camera there
  const goSite = (b: { id: string; x: number; y: number; w: number; h: number }) => {
    cc.dist = Math.min(cc.dist, 17); cc.jumpTo(b.x + b.w / 2, b.y + b.h / 2);
    S.follow = false; document.getElementById("followBtn")?.classList.remove("on");
    document.getElementById("dashboard")?.classList.remove("open"); document.getElementById("dashBtn")?.classList.remove("on");
    selectBuilding(b.id);
  };
  transportFx.onSiteClick = (id) => { const b = S.buildingById.get(id); if (b) goSite(b); };
  initSiteNav(document.getElementById("dashboard")!, goSite);
}
{ // [Look2] tab "Entwicklung": a click on a built or running project flies the camera there
  document.getElementById("dashboard")!.addEventListener("pointerdown", (e) => {
    const el = (e.target as HTMLElement).closest("[data-entwgo]") as HTMLElement | null;
    if (!el) return;
    const t = goal?.(el.dataset.entwgo!, S.buildings, S.map, S.stats?.entw, world.terrain?.bridges);
    if (!t) return;
    e.preventDefault();
    cc.dist = t.dist; cc.jumpTo(t.x, t.z);
    if (t.yaw !== undefined) cc.yaw = t.yaw + Math.PI * 2 * Math.round((cc.yaw - t.yaw) / (Math.PI * 2)); // turn towards the front
    S.follow = false; document.getElementById("followBtn")?.classList.remove("on");
    document.getElementById("dashboard")?.classList.remove("open"); document.getElementById("dashBtn")?.classList.remove("on");
    if (t.b) selectBuilding(t.b.id);
  });
}
let hoverBuilding: string | null = null;

// optional overrides for screenshots / debugging: ?minute=1180&season=winter&day=30&cam=x,z,dist,yawDeg
const ov = {
  minute: params.has("minute") ? Number(params.get("minute")) : null as number | null,
  season: (params.get("season") as Season | null),
  day: params.has("day") ? Number(params.get("day")) : null as number | null,
  storm: params.get("storm") === "1",
  weather: (params.has("weather") ? { ...CALM, ...Object.fromEntries(params.get("weather")!.split(",").map((k) => [k, 1])) } : null) as Weather | null, // [Weather] ?weather=hail,wind for screenshots
};

// ---------------------------------------------------------------- network
let ws: WebSocket | null = null;
let retry = 1000, everConnected = false;
/** the connection index3d.html opened before this program was loaded, with what has arrived so far */
let early = (window as unknown as { __early?: { ws: WebSocket; q: string[] } }).__early;
function connect() {
  const pre = early && early.ws.readyState <= WebSocket.OPEN ? early : undefined; early = undefined;
  ws = pre?.ws ?? new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}${WS_SLIM}`);
  ws.onopen = () => { S.connected = everConnected = true; retry = 1000; setConnected(true); };
  ws.onclose = () => {
    S.connected = false; if (everConnected) setConnected(false); else loadText("loadRetry"); // a first visit has not lost anything yet
    setTimeout(connect, retry);
    retry = Math.min(retry * 1.6, 8000);
  };
  ws.onerror = () => ws?.close();
  const read = (data: string) => { let m: ServerMsg; try { m = JSON.parse(data); } catch { return; } handle(m); };
  ws.onmessage = (ev) => read(ev.data as string);
  if (pre) { // everything in order: first what came before
    const cur = ws, q = pre.q; ws.onmessage = (ev) => { q.push(ev.data as string); }; if (cur.readyState === WebSocket.OPEN) { S.connected = everConnected = true; }
    setTimeout(() => { for (const d of q) read(d); if (ws === cur) cur.onmessage = (ev) => read(ev.data as string); }, 0);
  }
}
const send = (m: ClientMsg) => { if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(m)); };
initNext(() => send({ type: "next" }));
setSender(send);
initGameMenu(send); // [Saves]
initPetitions(send); // [Petitions]
initAnimals(send); // [Animals]
initDay(() => { cc.dist = 6; cc.tiltOff = -0.25; }); // [A day in a life]
initInside(world); // [Inside]
let homeView: [number, number, number] | null = null; // [Daughter village] where the camera was before the journey
initVisit({
  enter: (w) => {
    homeView = [cc.tx, cc.tz, cc.dist]; select(null); closeBuilding(); closeAnimal(); S.follow = false; S.map = w.map; S.buildings = w.buildings; S.buildingById = new Map(w.buildings.map((b) => [b.id, b])); S.agents.clear(); S.stats = null; S.rainUntil = 0;
    world.initWorld(w.map, w.buildings, ov.season ?? S.time?.season ?? "spring"); for (const p of w.people) addAgent(p.info, false); const p = world.terrain!.plaza; cc.dist = 15; cc.jumpTo(p.x, p.z + 0.5, true);
  },
  leave: () => { const old = ws; if (old) { old.onclose = old.onmessage = old.onerror = null; old.close(); } connect(); }, // a new connection: the server sends everything afresh
});
connect();

function addAgent(info: AgentInfo, fresh: boolean) {
  S.infos.set(info.id, info);
  const existing = S.agents.get(info.id);
  if (existing) { existing.info = info; world.addPerson(info, false); return; } // upsert
  const home = S.buildingById.get(info.homeId);
  const x = home ? home.door.x + 0.5 : 0, y = home ? home.door.y + 0.5 : 0;
  const v: AgentView = {
    info, st: undefined as unknown as AgentState,
    fx: x, fy: y, tx: x, ty: y, t0: 0, x, y, phase: Math.random() * 6,
    born: fresh ? performance.now() : -1e9, seen: false,
  };
  S.agents.set(info.id, v);
  world.addPerson(info, fresh);
}

let initialised = false, drawable = false;
/** [Loading] the graphics card prepares its programs in the background, then the first picture is drawn and the loading screen goes */
async function firstPicture() {
  loadText("loadPicture"); progress(60, 78); await new Promise((r) => setTimeout(r, 0));
  await Promise.all([S.buildings.some((b) => isEntwKind(b.kind)) && modelsHere, S.buildings.some((b) => isTownKind(b.kind)) && needTown()]); // a grown town waits for its models, a village does not
  await ready(world.renderer, world.scene, cc.cam);
  drawable = true;
}
let clockBase = { minute: 0, at: 0, speed: 1 };
/** does the building have to be drawn anew? */
const looksNew = (old: Building, b: Building) => old.kind !== b.kind || old.construction !== b.construction || old.stufe !== b.stufe || old.ausbau !== b.ausbau || old.umbau !== b.umbau || (old.abandoned === undefined) !== (b.abandoned === undefined) || old.look?.tier !== b.look?.tier || old.look?.floors !== b.look?.floors
          || old.altar?.stufe !== b.altar?.stufe || old.altar?.ruine !== b.altar?.ruine; // [Being]
function handle(m: ServerMsg) {
  if (!passes(m)) { if (m.type === "tick") { S.time = m.time; clockBase = { minute: m.time.minute, at: performance.now(), speed: m.time.fast ?? m.time.speed }; } return; } // [Daughter village] away from home
  switch (m.type) {
    case "init": {
      if (reloadOnInit || m.lang !== LANG) { location.reload(); return; } // [Saves] the server came back with another world (or language)
      if (!initialised) progress(50, 60);
      if (S.map && initialised) { const dx = (m.map.ox ?? 0) - (S.map.ox ?? 0), dy = (m.map.oy ?? 0) - (S.map.oy ?? 0); if (dx || dy) { if (homeView) { homeView[0] += dx; homeView[1] += dy; } else homeView = [cc.tx + dx, cc.tz + dy, cc.dist]; } } // [Growth] the land has grown to the north and west: the view stays on the same spot
      S.map = m.map;
      S.buildings = m.buildings;
      S.buildingById = new Map(m.buildings.map((b) => [b.id, b]));
      S.agents.clear();
      PEOPLE_ENV.year = m.time.year; PEOPLE_ENV.tierOf = (id) => S.buildingById.get(id)?.look?.tier; // [Look] age + wealth for the villagers' looks
      world.initWorld(m.map, m.buildings, ov.season ?? m.time.season);
      for (const a of m.agents) addAgent(a, false);
      S.dead = new Map((m.dead ?? []).map((d) => [d.id, d])); // [Search]
      S.time = m.time; S.stats = m.stats;
      clockBase = { minute: m.time.minute, at: performance.now(), speed: m.time.fast ?? m.time.speed }; // [Night fast-forward]
      S.chronicle = [...m.chronicle].sort((a, b) => b.year - a.year || b.day - a.day);
      S.hist = [{ t: performance.now(), s: m.stats }];
      renderChronicle();
      setZeitung(m.zeitung ?? []); // [Knowledge & Chronicle]
      if (homeView) { [cc.tx, cc.tz, cc.dist] = homeView; cc.jumpTo(cc.tx, cc.tz, true); homeView = null; } // [Daughter village] back home
      if (!initialised) {
        const p = world.terrain!.plaza;
        cc.dist = 14;
        cc.jumpTo(p.x, p.z + 0.5, true);
        const camP = params.get("cam");
        if (camP) {
          const [x, z, d, yaw] = camP.split(",").map(Number);
          cc.tx = x!; cc.tz = z!; if (d) cc.dist = d; if (yaw !== undefined && !isNaN(yaw)) cc.yaw = (yaw * Math.PI) / 180;
          cc.jumpTo(cc.tx, cc.tz, true);
        }
        initialised = true; void firstPicture();
      }
      updateTopbar();
      break;
    }
    case "map": { // [Small updates] part of the village has changed: only that is built anew, people stay where they are
      if (!S.map) break; for (const a of m.a ?? []) if (S.agents.has(a.id)) addAgent(a, false);
      const redo: Building[] = []; let place = !!m.gone; for (const b of m.b ?? []) { const old = S.buildingById.get(b.id), i = old ? S.buildings.indexOf(old) : -1; if (i >= 0) S.buildings[i] = b; else S.buildings.push(b); S.buildingById.set(b.id, b); if (!old || old.x !== b.x || old.y !== b.y || old.w !== b.w || old.h !== b.h || old.door.x !== b.door.x || old.door.y !== b.door.y) { place = true; redo.push(b); } else if (looksNew(old, b)) redo.push(b); }
      for (const id of m.gone ?? []) { S.buildingById.delete(id); S.buildings = S.buildings.filter((b) => b.id !== id); if (selectedBuilding() === id) closeBuilding(); }
      if (visible(m)) S.map = patched(S.map, m); world.change(S.map, S.buildings, { redo, gone: m.gone ?? [], ground: place || !!(m.t || m.h), props: !!m.p, rest: Object.keys(m.rest ?? {}) }); updateBuildingPanel(true); break;
    }
    case "tick": {
      const now = performance.now();
      S.time = m.time; { const st = { ...S.stats, ...m.stats } as Record<string, unknown>; for (const k of m.gone ?? []) delete st[k]; S.stats = st as unknown as NonNullable<typeof S.stats>; }
      clockBase = { minute: m.time.minute, at: now, speed: m.time.fast ?? m.time.speed }; // [Night fast-forward]
      PEOPLE_ENV.year = m.time.year; // [Look]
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
        v.fx = jump ? st.x : v.x - (v.sx ?? 0); v.fy = jump ? st.y : v.y - (v.sy ?? 0); if (jump) v.sx = v.sy = 0;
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
      recordInsideTalk(states);
      if (S.selected) updatePanel();
      updateBuildingPanel();
      break;
    }
    case "agentAdded": addAgent(m.agent, true); break;
    case "agentDied": {
      { const i = S.infos.get(m.id), y = S.time?.year ?? 0; if (i) S.dead.set(m.id, { id: i.id, name: i.name, sex: i.sex, job: i.job, birthYear: i.birthYear, deathYear: y, age: y - i.birthYear, cause: m.cause }); } // [Search]
      world.killPerson(m.id, m.cause);
      S.agents.delete(m.id);
      if (S.selected === m.id) select(null);
      break;
    }
    case "chronicle": addChronicle(m.entry); break;
    case "zeitung": addZeitung(m.issue); break; // [Knowledge & Chronicle]
    case "bericht": onBericht(m.id); break; // [Monthly report]
    case "houseLook": { // [Houses] renovation / decoration / decay of one house
      const b = S.buildingById.get(m.id);
      if (b) { b.look = m.look; world.rebuildBuilding(b); updateBuildingPanel(true); }
      break;
    }
    case "cart": transportFx.addCart(m.cart); break; // [Transport]
    case "heart": transportFx.addHeart(S.buildingById.get(m.building), !!m.secret); break; // [Transport] [Romance]
    case "building": { // [Housing] stufe / capacity / construction progress of one building changed: rebuild only it
      const old = S.buildingById.get(m.building.id);
      if (old) {
        const i = S.buildings.indexOf(old);
        if (i >= 0) S.buildings[i] = m.building;
        S.buildingById.set(m.building.id, m.building);
        const vis = looksNew(old, m.building);
        if (vis) world.rebuildBuilding(m.building);
        updateBuildingPanel(true);
      }
      break;
    }
    case "fog": if (S.map) { S.map.known = m.known; world.setKnown(m.known); } break; // [Land] exploration
    case "paths": if (S.map) { S.map.trodden = m.trodden; world.terrain?.setTrodden(S.map); } break; // [Paths]
    case "godAuth": onGodAuth(m.ok); break; // [Password hardening]
    case "saves": case "gameOp": case "restarting": onGameMsg(m); break; // [Saves]
    case "next": showNext(m.all); break; // [What comes next]
    case "agentDetail": if (m.detail.id === S.selected) { S.detail = m.detail; updateDetail(); updatePanel(); } break;
  }
}

// ---------------------------------------------------------------- input
const canvas = world.renderer.domElement;
let drag: { x: number; y: number; moved: boolean; btn: number } | null = null;
// [Touch] all active pointers; two fingers = pinch zoom + twist rotate + parallel drag tilts
const pts = new Map<number, { x: number; y: number; type: string }>();
let pinch: { d: number; a: number; my: number } | null = null;
let multiTouched = false; // a gesture with 2+ fingers happened → no tap selection at its end
canvas.style.touchAction = "none";
canvas.addEventListener("contextmenu", (e) => e.preventDefault());
const pinchState = () => {
  const [p, q] = [...pts.values()];
  return { d: Math.hypot(q!.x - p!.x, q!.y - p!.y), a: Math.atan2(q!.y - p!.y, q!.x - p!.x), my: (p!.y + q!.y) / 2 };
};
canvas.addEventListener("pointerdown", (e) => {
  pts.set(e.pointerId, { x: e.clientX, y: e.clientY, type: e.pointerType });
  try { canvas.setPointerCapture(e.pointerId); } catch { /* synthetic or already released pointer */ }
  if (pts.size === 1) { drag = { x: e.clientX, y: e.clientY, moved: false, btn: e.button }; multiTouched = false; }
  else { drag = null; multiTouched = true; if (pts.size === 2) pinch = pinchState(); }
});
canvas.addEventListener("pointermove", (e) => {
  const pt = pts.get(e.pointerId);
  if (pt) { pt.x = e.clientX; pt.y = e.clientY; }
  if (pts.size === 2 && pinch && pt) {
    const now = pinchState();
    if (now.d > 1 && pinch.d > 1) cc.zoom(pinch.d / now.d);
    let da = now.a - pinch.a; da = Math.atan2(Math.sin(da), Math.cos(da));
    cc.rotate(da);
    cc.tilt((now.my - pinch.my) * 0.006);
    pinch = now;
    if (S.follow) { S.follow = false; document.getElementById("followBtn")!.classList.remove("on"); }
  } else if (drag && pts.size <= 1) {
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    const slop = e.pointerType === "touch" ? 10 : 4;
    if (!drag.moved && Math.abs(dx) + Math.abs(dy) > slop) drag.moved = true;
    if (drag.moved) {
      if (drag.btn === 2 || drag.btn === 1 || e.shiftKey) { cc.rotate(-dx * 0.006); cc.tilt(dy * 0.005); } // [Camera] right/middle drag: turn + tilt
      else {
        cc.pan(dx, dy, canvas.clientHeight);
        if (S.follow) { S.follow = false; document.getElementById("followBtn")!.classList.remove("on"); }
      }
      drag.x = e.clientX; drag.y = e.clientY;
    }
  }
  if (e.pointerType === "mouse") hoverAt = [e.clientX, e.clientY];
});
const pointerEnd = (e: PointerEvent) => {
  const had = pts.has(e.pointerId);
  pts.delete(e.pointerId);
  if (!had) return;
  if (e.type === "pointerup" && drag && !drag.moved && drag.btn === 0 && !multiTouched) {
    const a = world.pick(e.clientX, e.clientY, S.agents); closeAnimal();
    if (visiting()) { const b = a ? null : world.pickBuilding(e.clientX, e.clientY); if (a) tellPerson(a); else if (b) tellBuilding(b); drag = null; return; } // [Daughter village]
    if (a) select(a);
    else if (openAnimal([...(world.detail?.beasts() ?? []), ...animals.beasts(), ...wildFx.beasts()], (x, z) => world.toScreen(x, z), e.clientX, e.clientY)) { /* [Animals] the menu is open */ }
    else {
      const b = world.pickBuilding(e.clientX, e.clientY);
      if (b) selectBuilding(b); else { select(null); closeBuilding(); }
    }
  }
  if (pts.size === 2) pinch = pinchState();
  else pinch = null;
  if (pts.size === 1) { const [p] = [...pts.values()]; drag = { x: p!.x, y: p!.y, moved: true, btn: 0 }; } // keep panning with the remaining finger
  else drag = null;
  canvas.style.cursor = "";
};
canvas.addEventListener("pointerup", pointerEnd);
canvas.addEventListener("pointercancel", pointerEnd);
canvas.addEventListener("pointerleave", () => { hoverAt = null; S.hover = null; hoverBuilding = null; });
canvas.addEventListener("wheel", (e) => {
  e.preventDefault();
  cc.zoom(Math.pow(1.0018, e.deltaY));
}, { passive: false });
let hoverAt: [number, number] | null = null;

const keys = new Set<string>();
window.addEventListener("keydown", (e: KeyboardEvent) => {
  if (["INPUT", "SELECT", "TEXTAREA"].includes((e.target as HTMLElement).tagName)) return;
  keys.add(e.key.toLowerCase());
  if (e.key === "+" || e.key === "=") cc.zoom(0.8);
  if (e.key === "-") cc.zoom(1.25);
  if (e.key === "Escape") { select(null); closeBuilding(); }
  if (e.key === "Home") cc.resetView(); // [Camera]
  if (e.key === " ") { document.getElementById("pauseBtn")?.click(); e.preventDefault(); } // [Password hardening]
});
window.addEventListener("keyup", (e: KeyboardEvent) => keys.delete(e.key.toLowerCase()));

// ---------------------------------------------------------------- loop
let lastFrame = performance.now();
let lastUi = 0, lastHover = 0;
/** [Sound] tiles to the nearest forest, coarse; looked up again only when the view moves */
let forestAt = { x: -99, z: -99, d: 99 };
function forestNear(x: number, z: number): number {
  const m = S.map; if (!m || Math.hypot(x - forestAt.x, z - forestAt.z) < 2) return forestAt.d; let d = 99;
  for (let dy = -14; dy <= 14; dy += 2) for (let dx = -14; dx <= 14; dx += 2) { const X = Math.floor(x + dx), Y = Math.floor(z + dy); if (X >= 0 && Y >= 0 && X < m.width && Y < m.height && m.terrain[Y * m.width + X] === "forest") d = Math.min(d, Math.hypot(dx, dy)); }
  forestAt = { x, z, d }; return d;
}
const STEP = { x: 0, z: 0 }; // [Fences]
function frame(now: number) {
  const dt = Math.min(0.1, (now - lastFrame) / 1000);
  lastFrame = now;

  // keyboard pan / rotate
  let kx = 0, ky = 0;
  if (keys.has("arrowleft") || keys.has("a")) kx -= 1;
  if (keys.has("arrowright") || keys.has("d")) kx += 1;
  if (keys.has("arrowup") || keys.has("w")) ky -= 1;
  if (keys.has("arrowdown") || keys.has("s")) ky += 1;
  if (kx || ky) { cc.pan(-kx * 900 * dt, -ky * 900 * dt, canvas.clientHeight); S.follow = false; }
  if (keys.has("q")) cc.rotate(dt * 1.6);
  if (keys.has("e")) cc.rotate(-dt * 1.6);
  if (keys.has("r")) cc.tilt(dt * 0.9); // [Camera] steeper
  if (keys.has("f")) cc.tilt(-dt * 0.9); // [Camera] flatter

  // interpolate agents
  for (const v of S.agents.values()) {
    if (!v.seen) continue;
    const k = clamp((now - v.t0) / S.tickInterval, 0, 1);
    v.x = v.fx + (v.tx - v.fx) * k; v.y = v.fy + (v.ty - v.fy) * k;
    if (v.st?.inside) v.sx = v.sy = 0; else { // [Fences] step aside for trunks, benches and stones
      const mx = v.tx - v.fx, my = v.ty - v.fy, L = Math.hypot(mx, my), nav = world.detail?.nav; if (L > 0.004 && nav) { const on = nav.aside(v.x, v.y, mx / L, my / L, 0.1, STEP), q = Math.min(1, dt * 7); v.sx = (v.sx ?? 0) + ((on ? STEP.x : 0) - (v.sx ?? 0)) * q; v.sy = (v.sy ?? 0) + ((on ? STEP.z : 0) - (v.sy ?? 0)) * q; }
      v.x += v.sx ?? 0; v.y += v.sy ?? 0;
    }
  }

  if (hoverAt && now - lastHover > 60) {
    lastHover = now;
    S.hover = world.pick(hoverAt[0], hoverAt[1], S.agents);
    hoverBuilding = S.hover || drag?.moved ? null : world.pickBuilding(hoverAt[0], hoverAt[1]);
    canvas.style.cursor = S.hover || hoverBuilding ? "pointer" : drag?.moved ? "grabbing" : "grab";
  }

  // smooth clock between ticks (sim minutes advance with speed)
  const t = S.time;
  let minute = ov.minute ?? (t ? clockBase.minute + ((now - clockBase.at) / 1000) * clockBase.speed / REAL_SECONDS_PER_VILLAGE_MINUTE : 600);
  if (t && ov.minute === null) minute = Math.min(minute, clockBase.minute + 30);
  minute = ((minute % 1440) + 1440) % 1440;
  if (visiting()) { visitStep(minute, now); visitClock(minute); } // [Daughter village]
  const sky = ov.weather ?? (weatherOn() && t ? weatherAt(t.year * 360 + (ov.day ?? t.day), minute, ov.season ?? t.season, ov.storm || S.rainUntil > now) : CALM); // [Weather] off by default
  if (world.terrain && S.map) world.setFields(S.stats?.economy?.fields, S.map); // [Economy] crops per field tile
  if (world.terrain) freizeitFx.update(S.stats?.freizeit, world.clock /* the ball leaves with the gesture */, S.agents, S.map?.play); // [Leisure]
  if (world.terrain && t) { // [River] [Stage]
    flussFx.update(S.stats?.river, S.map ?? undefined, ((t.year - 1) * 360 + t.day - 1) * 1440 + minute, world.clock, dt, S.agents);
    bushFx.update(S.map, S.stats?.bushes, ov.day ?? t.day - 1, cc.target, cc.cdist, (x, z) => world.terrain!.isKnown(Math.floor(x), Math.floor(z)));
    wildFx.update(dt, { map: S.map, wild: S.stats?.wild, agents: S.agents, cam: cc.target, night: world.sky?.state.night ?? 0 });
  }
  if (world.terrain && t) scenes?.update(S.stats, S.map ?? undefined, S.buildings, S.agents, world.terrain.plaza, { now: now / 1000, dt, total: ((t.year - 1) * 360 + t.day - 1) * 1440 + minute, minute, day: ov.day ?? t.day, clock: world.clock, night: world.sky?.state.night ?? 0, season: ov.season ?? t.season, eye: { x: cc.target.x, z: cc.target.z, dist: cc.cdist, cam: cc.cam.position } });
  if (!townOnItsWay && now > townAsked) { townAsked = now + 2000; if (isTown(S.buildings, S.stats)) void needTown(); }
  if (scenes) world.carry(scenes.werk.carried); // [Moving day]
  if (t && S.map) updateKlang({ x: cc.cx, z: cc.cz, dist: cc.cdist, minute, season: ov.season ?? t.season, rain: sky.rain + sky.hail + sky.snow > 0.15, wind: sky.wind, perHour: 60 * REAL_SECONDS_PER_VILLAGE_MINUTE / Math.max(0.01, clockBase.speed), buildings: S.buildings, agents: S.agents, river: S.stats?.river, stage: S.stats?.stage, band: S.stats?.band, bells: S.stats?.bell?.list, forest: forestNear(cc.cx, cc.cz), mapW: S.map.width }); // [Sound]
  if (world.terrain && S.stats?.entw?.fx) { // [World] roads dirt→gravel→stone, bridge art by level
    const fx = S.stats.entw.fx;
    world.terrain.setRoadGrade(fx.road ?? 0, fx.cx, fx.cy, fx.R);
    world.terrain.setBridgeGrade(fx.bridge ?? 1);
  }
  if (world.terrain) transportFx.update(dt, now, { agents: S.agents, buildings: S.buildings, smithy: S.stats?.smithy, time: S.time, camDist: cc.cdist, camTarget: cc.target, cam: cc.cam, w: canvas.clientWidth, h: canvas.clientHeight, night: world.sky?.state.night ?? 0 }); // [Transport]
  if (world.terrain) animals.update(dt, {
    pets: S.stats?.companions?.list,
    agents: S.agents, buildings: S.buildings, minute, season: ov.season ?? t?.season ?? "spring", night: world.sky?.state.night ?? 0, camTarget: cc.target, eye: cc.cam.position,
    nav: world.detail?.nav, bodies: world.detail?.bodies(), land: world.detail?.land,
  }); // [Villagers]
  if (world.sky) world.sky.omen = S.stats?.sky?.now; // [Sky]
  if (drawable) world.frame(dt, now, {
    agents: S.agents,
    minute,
    day: ov.day ?? t?.day ?? 1,
    season: ov.season ?? t?.season ?? "spring",
    storm: ov.storm || S.rainUntil > now, weather: sky,
    selected: S.selected, hover: S.hover, follow: S.follow, eyes: eyesOf(),
    selectedBuilding: selectedBuilding(), hoverBuilding,
    animalBodies: animals.bodies(),
  });
  if (drawable && !shown) { shown = true; loadDone(); }
  if (now - lastUi > 250) { lastUi = now; drawMinimap(); drawDashboard(); drawPetitions(); drawDay(now); }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// debug hook for automated tests
(window as unknown as { __city: unknown }).__city = {
  S, world, cc, select, selectBuilding, ov,
  animals, // [Villagers] live animals for automated verification
  get detail() { return world.detail; }, // [Visuals] current village detail + nav/bodies
  transportFx, // [Transport] for screenshot scripts
  get scenes() { return scenes; }, // for screenshot scripts
  frames: () => world.renderer.info.render.frame,
};
