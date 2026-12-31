// DOM HUD for the 3D client (adapted from ui.ts): top bar, agent panel, chronicle, god mode, dashboard, minimap.
import type { AgentInfo, AgentState, BuildingKind, ChronicleEntry, ClientMsg, Emotion, Stats } from "../shared/protocol.ts";
import { ACTIVITY, CARRY, EMOTION, GOD, KIND_COLOR, KIND_LABEL, SEASON, job } from "./labels.ts";
import { EMO_COLOR, emoIcon } from "./three/overlay.ts";
import { S } from "./state.ts";
import { showInside } from "./innen.ts"; // [Inside]
import { showStory } from "./hausbuch.ts"; // [Building book]
import { GOD_DRAMA, drawDorfordnung, rufHtml } from "./drama.ts"; // [Drama]
import { drawPlaceMarks, drawVillages, drawTowns } from "./landmarken.ts"; // [Land]
import { land } from "./spaeter.ts"; // [Smaller download]
import { pad2 } from "./util.ts";
import { haltungBadge } from "./zeitung.ts"; // [Knowledge & Chronicle] skeptic/keeper/chronicler badge
import { renderFamily, renderStory } from "./familie.ts"; // [Family] family tree, life story
import { renderGoals } from "./life.ts"; // [Life] life goals in the agent panel
import { houseHtml } from "./houses.ts"; // [Houses] house history in the building panel
import { freizeitHtml, updateWohnenPanel } from "./wohnen.ts"; // [Housing] [Leisure] house tier, building site, leisure
import { drawGoods, toolHtml } from "./smithy.ts"; // [Smithy] goods box + tool quality
import { drawEconomy, drawWorkshopMarks } from "./economy.ts"; // [Economy] stores & economy, workshop marks on the minimap
import { drawSiteMarks, updateSitePanel } from "./sites.ts"; // [Transport] work sites: panel, minimap icons, carts
import { GOD_FIGUREN, renderFigur } from "./figures.ts"; // [Figures] special figures: god buttons + badge
import { GOD_SEELEN, drawSeelen, renderSeele } from "./seelen.ts"; // [Angel/Demon] god buttons, scales of souls, soul line
import { GOD_ROMANZE, GOD_NACHT } from "./romance.ts"; // [Romance] god buttons: one person, and the night of love for all
import { GOD_ENTW, drawEntw, renderEntw } from "./entwicklung.ts"; // [Development] god buttons, tab "Entwicklung", agent badge
import { GOD_GELD, drawGeld, renderGeld, updateGeldPanel } from "./geld.ts"; // [Money] tab "Kasse", goods in agent / house panel
import { drawLlm } from "./llm.ts"; // [LLM stats] tab "LLM"
import { GOD_WESEN, drawWesen, updateWesenPanel } from "./wesen.ts"; // [Being] god buttons, dashboard box, altar panel
import { GOD_GILDEN, drawGilden, renderGilden, updateGildenPanel } from "./gilden.ts"; // [Guilds] god buttons, tab "Gilden", panels
import { mountQualitySelector } from "./three/quality.ts"; // [World] graphics quality
import { ico } from "./icons.ts"; // [UI] line icons
import { LANG, LOCALE } from "../shared/i18n.ts";
import { T } from "./text/ui.ts";
import { portrait } from "./three/portrait.ts"; // [UI] villager portraits
import { noteRecent } from "./suche.ts"; // [Search] recently selected people and buildings
import { setBuildingLabel } from "./three/overlay.ts"; // [UI] hover label with icon + kind

/** Camera hooks supplied by the 3D scene. */
export interface CamAdapter {
  centerOn(x: number, y: number): void;
  viewQuad(out: [number, number][]): void;
  minimapBase(): HTMLCanvasElement | null;
}
let camA: CamAdapter = { centerOn() {}, viewQuad() {}, minimapBase: () => null };
export function setCamAdapter(a: CamAdapter) { camA = a; }

const $ = <E extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as E;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

let send: (m: ClientMsg) => void = () => {};
export function setSender(fn: (m: ClientMsg) => void) { send = fn; }
// [Password hardening] server verdict on the god-mode password
let pendingGodOpen = false;
/** [Password hardening] change the village speed: needs the god password (asked once, checked by the server) */
export function sendSpeed(speed: number) {
  let pw = localStorage.getItem("thecity.godpw");
  if (!pw) { pw = prompt(T.speedPrompt); if (!pw) return; localStorage.setItem("thecity.godpw", pw); }
  send({ type: "setSpeed", speed, pw });
}
export function onGodAuth(ok: boolean, ctx?: "speed") {
  if (!ok && ctx === "speed") { localStorage.removeItem("thecity.godpw"); alert(T.speedWrong); return; }
  const gp = $("godPanel");
  if (ok) { if (pendingGodOpen) { gp.classList.add("open"); $("godBtn").classList.add("on"); } }
  else {
    localStorage.removeItem("thecity.godpw"); gp.classList.remove("open"); $("godBtn").classList.remove("on");
    alert(pendingGodOpen ? T.godWrong : T.godInvalid);
  }
  pendingGodOpen = false;
}

const SPEEDS: [number, string][] = [[0, ""], [1, "1×"], [2, "2×"], [5, "5×"], [10, "10×"], [25, "25×"], [50, "50×"], [250, "250×"]]; // [Speed selection]

/** the speed before the pause */
let lastSpeed = 1, shownSpeed = -1;
function showSpeed(v: number) {
  if (v) lastSpeed = v; const sel = $("speedSel") as HTMLSelectElement; if (document.activeElement === sel) return; // the list is open
  if (!SPEEDS.some(([x]) => x === v) && !sel.querySelector(`option[value="${v}"]`)) sel.add(new Option(`${v}×`, String(v))); if (sel.value !== String(v)) sel.value = String(v);
  if (v === shownSpeed) return; shownSpeed = v; const b = $("pauseBtn"); b.innerHTML = ico(v ? "pause" : "play"); b.title = v ? T.pauseTitle : T.speedTitle(`${lastSpeed}×`, true); b.setAttribute("aria-label", b.title); b.classList.toggle("on", !v); sel.title = v ? T.speedTitle(`${v}×`, false) : T.paused;
}

export function initUI() {
  // speed buttons
  const sp = $("speed");
  sp.innerHTML = `<button id="pauseBtn"></button><select id="speedSel" aria-label="${T.speedTitle("", false).trim()}">${SPEEDS.map(([v, l]) => `<option value="${v}">${v ? l : T.paused}</option>`).join("")}</select>`;
  $("pauseBtn").onclick = () => { $("pauseBtn").blur(); sendSpeed(S.time?.speed ? 0 : lastSpeed); }; // [Password hardening]
  const sel = $("speedSel") as HTMLSelectElement; sel.onchange = () => { const v = Number(sel.value); sel.blur(); sendSpeed(v); if (S.time) sel.value = String(S.time.speed); }; // shows the real speed until the village confirms the new one (password)
  // god mode
  const gp = $("godPanel");
  for (const [title, list] of [[T.godGroups.nature, GOD], [T.godGroups.fate, GOD_DRAMA], [T.godGroups.figures, GOD_FIGUREN /* [Figures] */], [T.godGroups.angelDemon, GOD_SEELEN /* [Angel/Demon] */], [T.godGroups.being, GOD_WESEN /* [Being] */], [T.godGroups.guilds, GOD_GILDEN /* [Guilds] */], [T.godGroups.development, GOD_ENTW /* [Development] */], [T.godGroups.treasury, GOD_GELD /* [Money] */], [T.godGroups.person, GOD_ROMANZE /* [Romance] */], [T.godGroups.romance, GOD_NACHT /* [Romance] */]] as const) { // [Drama] grouped
  gp.insertAdjacentHTML("beforeend", `<div class="godH">${title}</div>`);
  for (const g of list) {
    const b = document.createElement("button");
    b.textContent = g.label; b.title = g.tip;
    b.onclick = () => {
      if ((g.ev === "romance_friend" || g.ev === "romance_date_now") && !S.selected) return; // [Romance] needs a selected person
      send({ type: "god", event: g.ev, pw: localStorage.getItem("thecity.godpw") ?? "", target: S.selected ?? undefined }); // [Password hardening]
      if (g.ev === "storm") S.rainUntil = performance.now() + 60000;
      b.classList.add("flash"); setTimeout(() => b.classList.remove("flash"), 600);
    };
    gp.appendChild(b);
  }
  }
  // [UI] icons, tabs, dial
  $("crest").innerHTML = ico("crest");
  $("dashBtn").insertAdjacentHTML("afterbegin", ico("chart"));
  $("godBtn").insertAdjacentHTML("afterbegin", ico("god"));
  $("followBtn").innerHTML = ico("follow");
  $("panelClose").innerHTML = $("bClose").innerHTML = $("dashClose").innerHTML = ico("close");
  $("chronIco").innerHTML = ico("chronik");
  $("chronChev").innerHTML = ico("chevron");
  $("mapIco").innerHTML = ico("map");
  initDial();
  initTabs($("pTabs"), $("pBody"), "thecity.ui.ptab");
  initTabs($("dashTabs"), $("dashboard"), "thecity.ui.dtab", () => drawDashboard());
  setBuildingLabel((id) => { const b = S.buildingById.get(id); return b ? { icon: ico(b.kind, "", 16), kind: KIND[b.kind] } : null; });
  // [Password hardening] opening the god panel asks for the password once (kept in localStorage, checked by the server)
  $("godBtn").onclick = () => {
    if (gp.classList.contains("open")) { gp.classList.remove("open"); $("godBtn").classList.remove("on"); return; }
    if (localStorage.getItem("thecity.godpw")) { gp.classList.add("open"); $("godBtn").classList.add("on"); return; }
    const pw = prompt(T.godPrompt);
    if (pw) { pendingGodOpen = true; send({ type: "godAuth", pw }); localStorage.setItem("thecity.godpw", pw); }
  };
  mountQualitySelector($("topbar"), $("dashBtn")); // [World] graphics: low/medium/high
  $("dashBtn").onclick = () => { $("dashboard").classList.toggle("open"); $("dashBtn").classList.toggle("on"); drawDashboard(); };
  $("dashClose").onclick = () => { $("dashboard").classList.remove("open"); $("dashBtn").classList.remove("on"); };
  $("chronToggle").onclick = () => $("chronicle").classList.toggle("collapsed");
  $("panelClose").onclick = () => select(null);
  $("bClose").onclick = () => closeBuilding();
  $("pBack").onclick = () => { const b = backBuilding; if (b) selectBuilding(b); };
  // rows: pointerdown so live re-renders between down/up don't swallow the click
  $("bpanel").addEventListener("pointerdown", (e) => {
    const r = (e.target as HTMLElement).closest("[data-agent]") as HTMLElement | null;
    if (r?.dataset.agent && S.agents.has(r.dataset.agent)) { const b = selBuilding; select(r.dataset.agent, true, b); }
  });
  $("followBtn").onclick = () => { S.follow = !S.follow; $("followBtn").classList.toggle("on", S.follow); };

  // minimap click
  const mm = $<HTMLCanvasElement>("minimap");
  const jump = (e: MouseEvent) => {
    if (!S.map) return;
    const r = mm.getBoundingClientRect();
    camA.centerOn(((e.clientX - r.left) / r.width) * S.map.width, ((e.clientY - r.top) / r.height) * S.map.height);
    S.follow = false; $("followBtn").classList.remove("on");
  };
  mm.addEventListener("mousedown", (e) => { jump(e); const mv = (ev: MouseEvent) => jump(ev); addEventListener("mousemove", mv); addEventListener("mouseup", () => removeEventListener("mousemove", mv), { once: true }); e.stopPropagation(); });

  $("chronList").addEventListener("click", (e) => {
    const li = (e.target as HTMLElement).closest("li[data-agent]") as HTMLElement | null;
    if (li?.dataset.agent) select(li.dataset.agent, true);
  });
  $("panel").addEventListener("click", (e) => {
    const a = (e.target as HTMLElement).closest("[data-agent]") as HTMLElement | null;
    if (a?.dataset.agent) select(a.dataset.agent, true);
  });
}

export function setConnected(ok: boolean) {
  $("banner").classList.toggle("show", !ok);
}

export function select(id: string | null, center = false, backTo: string | null = null) {
  if (id) closeBuilding();
  backBuilding = id ? backTo : null;
  renderBack();
  S.selected = id;
  S.detail = null;
  if (!id || !S.agents.has(id)) {
    if (id && S.infos.has(id)) { /* dead agent: show nothing interactive */ }
    S.selected = id && S.agents.has(id) ? id : null;
    $("panel").classList.toggle("open", !!S.selected);
    S.follow = false; $("followBtn").classList.remove("on");
    return;
  }
  $("panel").classList.add("open");
  noteRecent("agent", id); // [Search]
  send({ type: "inspect", id });
  if (center) {
    const a = S.agents.get(id)!;
    camA.centerOn(a.x, a.y);
  }
  updatePanel(true);
}

// ---------------------------------------------------------------- top bar
const SEASON_COL: Record<string, string> = { spring: "#8fd06a", summer: "#f0c850", autumn: "#e0823c", winter: "#bcd4ec" };
const SEASONS = ["spring", "summer", "autumn", "winter"] as const;
const SVGNS = "http://www.w3.org/2000/svg";
let dialSun: SVGGElement | null = null, dialSky: SVGCircleElement | null = null, dialMark: SVGGElement | null = null;
/** [UI] day/season dial: outer ring = the four seasons with a marker for today, inner disc = sky with sun & moon */
function initDial() {
  const d = $("dial") as unknown as SVGSVGElement;
  const arc = (a0: number, a1: number, r: number) => {
    const p = (a: number) => [22 + r * Math.sin(a), 22 - r * Math.cos(a)];
    const [x0, y0] = p(a0), [x1, y1] = p(a1);
    return `M${x0!.toFixed(2)} ${y0!.toFixed(2)}A${r} ${r} 0 0 1 ${x1!.toFixed(2)} ${y1!.toFixed(2)}`;
  };
  const segs = SEASONS.map((s, i) => `<path d="${arc(i * Math.PI / 2 + 0.06, (i + 1) * Math.PI / 2 - 0.06, 19.5)}" stroke="${SEASON_COL[s]}" stroke-width="3.6" fill="none" opacity=".9"/>`).join("");
  d.innerHTML = `<defs><clipPath id="dialClip"><rect x="0" y="0" width="44" height="23"/></clipPath></defs>
    <circle cx="22" cy="22" r="21.5" fill="#1c130c"/>${segs}
    <circle cx="22" cy="22" r="15.5" fill="#2a1c12" stroke="#c89b52" stroke-width="1"/>
    <circle id="dialSky" cx="22" cy="22" r="14.5" fill="#8cc4e8" clip-path="url(#dialClip)"/>
    <g clip-path="url(#dialClip)"><g id="dialSun"><circle cx="22" cy="12.2" r="3.4" fill="#ffd860" stroke="#fff2b0" stroke-width=".8"/><path d="M22 34.5a3.2 3.2 0 1 1 2.4-5.4a2.6 2.6 0 1 0 0 4.2a3.2 3.2 0 0 1-2.4 1.2z" fill="#f4f0dc"/></g></g>
    <path d="M7.5 22h29a14.5 14.5 0 0 1-29 0z" fill="#5a7a3a"/><path d="M7.5 22h29" stroke="#2a1c12" stroke-width=".8"/>
    <path d="M12 22l3-3 2.5 2 3-4 3.5 5" fill="none" stroke="#3e5a26" stroke-width="1"/>
    <g id="dialMark"><circle cx="22" cy="2.5" r="2.6" fill="#fff8e6" stroke="#1c130c" stroke-width="1"/></g>`;
  dialSun = d.querySelector("#dialSun"); dialSky = d.querySelector("#dialSky"); dialMark = d.querySelector("#dialMark");
}
function skyCol(minute: number) {
  const h = minute / 60;
  if (h < 5 || h >= 21.5) return "#1e2a4a";
  if (h < 6.5) return "#e8a070";
  if (h < 8) return "#a8cce0";
  if (h < 18) return "#8cc4e8";
  if (h < 20) return "#f0b070";
  return "#5a4a78";
}
let lastDial = "";
export function updateTopbar() {
  const t = S.time, s = S.stats;
  if (t) {
    const hm = `${pad2(Math.floor(t.minute / 60))}:${pad2(Math.floor(t.minute % 60))}`;
    $("date").innerHTML = `<span class="tm">${hm}${t.fast ? ` <span title="${T.quietNight}">☾ ×${t.fast}</span>` : ""}</span><span class="dy">${T.dateLine(SEASON[t.season], t.day, t.year)}</span>`;
    $("clock").title = T.clockTitle(SEASON[t.season], t.day, t.year, hm);
    showSpeed(t.speed);
    const key = `${Math.round(t.minute / 4)}|${t.day}`;
    if (key !== lastDial && dialSun) {
      lastDial = key;
      dialSun.setAttribute("transform", `rotate(${(((t.minute - 720) / 1440) * 360).toFixed(1)} 22 22)`);
      dialSky!.setAttribute("fill", skyCol(t.minute));
      const si = SEASONS.indexOf(t.season as typeof SEASONS[number]);
      const frac = si >= 0 ? (si + ((t.day - 1) % 90) / 90) / 4 : (t.day - 1) / 360;
      dialMark!.setAttribute("transform", `rotate(${(frac * 360).toFixed(1)} 22 22)`);
    }
  }
  if (s) {
    const nf = (v: number) => Math.round(v).toLocaleString(LOCALE[LANG]);
    $("stats").innerHTML = [
      chip("einwohner", "people", T.chip.population, T.chipPopulation(s.population, s.births, s.deaths), nf(s.population)),
      chip("stimmung", "mood", T.chip.mood, T.chipMood(T.mood(s.avgMood), s.avgMood.toFixed(2)), T.mood(s.avgMood), moodColor(s.avgMood)),
      `<span class="chip" data-k="wissen" title="${esc(T.chipKnowledge(s.knowledge, s.hypotheses ?? 0, s.superstitions ?? 0))}">${ico("knowledge")}<span class="k">${T.chip.knowledge}</span><span class="v">${s.knowledge}</span><span class="v sub" style="color:#f0d890">?${s.hypotheses ?? 0}</span><span class="v sub" style="color:#e8a8d0">✗${s.superstitions ?? 0}</span></span>`,
      chip("vorraete", "food", T.chip.stores, T.chipStores(nf(s.food)), nf(s.food)),
      chip("muenzen", "coins", T.chip.coins, T.chipCoins(nf(s.wealth)), nf(s.wealth)),
      chip("vielfalt", "diversity", T.chip.diversity, T.chipDiversity(Math.round(s.diversity * 100)), `${Math.round(s.diversity * 100)}%`),
    ].join("");
  }
}
const chip = (k: string, icon: string, label: string, tip: string, v: string, col?: string) =>
  `<span class="chip" data-k="${k}" title="${esc(tip)}">${ico(icon)}<span class="k">${label}</span><span class="v"${col ? ` style="color:${col}"` : ""}>${esc(v)}</span></span>`;
const moodColor = (m: number) => (m > 0.1 ? "#b4e89a" : m > -0.15 ? "#f0e0a0" : "#f09080");

/** [UI] tab strip: buttons with data-tab set the attribute data-tab on `target` (CSS shows the matching pane) */
function initTabs(nav: HTMLElement, target: HTMLElement, store: string, after?: () => void) {
  const set = (t: string) => {
    target.dataset.tab = t;
    for (const b of nav.querySelectorAll<HTMLElement>("button[data-tab]")) b.classList.toggle("on", b.dataset.tab === t);
    try { localStorage.setItem(store, t); } catch { /* private mode */ }
    after?.();
  };
  nav.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest("button[data-tab]") as HTMLElement | null; if (b) set(b.dataset.tab!); });
  const saved = (() => { try { return localStorage.getItem(store); } catch { return null; } })();
  if (saved && nav.querySelector(`button[data-tab="${saved}"]`)) set(saved);
}

// ---------------------------------------------------------------- agent panel
function bar(label: string, v: number, col: string, title = "", hot = false) {
  const pct = Math.round(Math.max(0, Math.min(1, v)) * 100);
  return `<div class="bar${hot && v > 0.7 && label !== T.need.energy ? " hot" : ""}" title="${esc(title || `${pct} %`)}"><span class="bl">${hot ? `<i style="background:${col}"></i>` : ""}${label}</span><span class="bt"><span class="bf" style="width:${pct}%;background:${col}"></span></span>${hot ? `<span class="bv">${pct}</span>` : ""}</div>`;
}
function biBar(label: string, v: number, title = "") {
  // -1..1 centred
  const p = Math.round(Math.abs(v) * 50);
  const left = v < 0 ? 50 - p : 50;
  const col = v >= 0 ? "#8fd08a" : "#e07a6a";
  return `<div class="bar" title="${esc(title)}"><span class="bl">${label}</span><span class="bt bi"><span class="bf" style="left:${left}%;width:${p}%;background:${col}"></span></span></div>`;
}

/** [UI] portrait: rendered from the 3D model (three/portrait.ts) or a little SVG face from the look colours */
function faceSvg(info: AgentInfo) {
  const L = info.look, age = (S.time?.year ?? 0) - info.birthYear, kid = age < 14;
  const hat = L.hat ? `<path d="M14 27c0-9 8-15 18-15s18 6 18 15z" fill="${L.hat}"/><path d="M8 27h48" stroke="${L.hat}" stroke-width="4" stroke-linecap="round"/>` : `<path d="M16 31c0-11 7-18 16-18s16 7 16 18c-3-5-9-8-16-8s-13 3-16 8z" fill="${L.hair}"/>`;
  const r = kid ? 13 : 14;
  return `<svg viewBox="0 0 64 64"><path d="M8 64c2-12 12-18 24-18s22 6 24 18z" fill="${L.shirt}"/><path d="M27 44h10v5a5 5 0 0 1-10 0z" fill="${L.skin}"/>` +
    `<circle cx="32" cy="${kid ? 33 : 31}" r="${r}" fill="${L.skin}"/>${hat}` +
    `<circle cx="27" cy="${kid ? 34 : 32}" r="1.6" fill="#2a1a10"/><circle cx="37" cy="${kid ? 34 : 32}" r="1.6" fill="#2a1a10"/>` +
    `<path d="M28 ${kid ? 39 : 37}q4 3 8 0" stroke="#7a3a2a" stroke-width="1.4" fill="none" stroke-linecap="round"/>` +
    `<circle cx="24" cy="${kid ? 37 : 35}" r="2.2" fill="#e88a7a" opacity=".35"/><circle cx="40" cy="${kid ? 37 : 35}" r="2.2" fill="#e88a7a" opacity=".35"/></svg>`;
}
function setFace(info: AgentInfo) {
  const el = $("pFace");
  el.dataset.id = info.id;
  el.innerHTML = faceSvg(info);
  const id = info.id;
  setTimeout(() => { // render after the panel is visible; cached afterwards
    if (S.selected !== id || el.dataset.id !== id) return;
    const url = portrait(info, S.time?.season ?? "summer", S.time?.year ?? 0);
    if (url && S.selected === id) el.innerHTML = `<img src="${url}" alt="">`;
  }, 30);
}

let lastDetailReq = 0;
export function updatePanel(force = false) {
  const id = S.selected;
  if (!id) return;
  const a = S.agents.get(id);
  if (!a) { select(null); return; }
  const now = performance.now();
  if (now - lastDetailReq > 5000) { lastDetailReq = now; send({ type: "inspect", id }); }
  const { info, st } = a;
  const age = S.detail?.id === id ? S.detail.age : (S.time?.year ?? 0) - info.birthYear;
  $("pName").textContent = info.name;
  $("pSub").textContent = T.sub(job(info.job, info.sex), age, !!st.inside, st.inside ? S.buildingById.get(st.inside)?.name : undefined);
  $("pSwatch").style.background = info.look.shirt;
  if (force || $("pFace").dataset.id !== id) setFace(info); // [UI] portrait
  const pretend = st.emotion !== st.shown;
  $("pNow").innerHTML = `
    <div class="intent">${T.quote(esc(st.intent))}</div>
    <div class="row"><span class="tag">${ACTIVITY[st.activity]}</span>${st.carrying ? `<span class="tag">${T.carrying(CARRY[st.carrying])}</span>` : ""}</div>
    <div class="emo">
      <span class="ov-mini">${emoIcon(st.emotion)}</span>${T.feels(EMOTION[st.emotion])}
      ${pretend ? `<span class="ov-mini" style="margin-left:8px">${emoIcon(st.shown)}</span>${T.shows(EMOTION[st.shown])} <span class="pretend">${T.pretendDash}</span>` : ""}
    </div>
    ${bar(T.need.intensity, st.intensity, EMO_COLOR[st.emotion])}
    ${biBar(T.need.mood, st.mood, st.mood.toFixed(2))}
    ${st.say ? `<div class="say">${T.quote(esc(st.say.text))}${st.say.to && S.infos.get(st.say.to) ? ` <span class="to">→ <a data-agent="${st.say.to}">${esc(S.infos.get(st.say.to)!.name)}</a></span>` : ""}</div>` : ""}
  `;
  $("pNeeds").innerHTML =
    bar(T.need.hunger, st.needs.hunger, "#e8a050", "", true) +
    bar(T.need.energy, st.needs.energy, "#7ac0e0", "", true) +
    bar(T.need.loneliness, st.needs.social, "#d890d0", "", true) +
    bar(T.need.thirst, st.needs.curiosity, "#60d0c8", T.need.thirstTip, true) + // [Leisure] renamed: boredom is its own need now
    bar(T.need.boredom, st.needs.boredom ?? 0, "#e0c060", T.need.boredomTip, true) + // [Leisure]
    bar(T.need.conscience, st.needs.faith, "#c0b0f0", T.need.conscienceTip, true);
  if (!$("pNeeds").classList.contains("needs")) $("pNeeds").classList.add("needs");
  if (force || !$("pTemp").innerHTML) {
    const t = info.temperament;
    $("pTemp").innerHTML =
      bar(T.temp.curiosity, t.curiosity, "#60d0c8") +
      bar(T.temp.anxiety, t.anxiety, "#a080d0") +
      bar(T.temp.sociability, t.sociability, "#f0a0c0") +
      bar(T.temp.stubbornness, t.stubbornness, "#c09060") +
      bar(T.temp.conscience, info.conscience, "#e8e0b0", T.temp.conscienceTip);
  }
}

export function updateDetail() {
  const d = S.detail;
  if (!d || d.id !== S.selected) return;
  { const g = document.getElementById("pGoals"); if (g) g.innerHTML = renderGoals(d); } // [Life]
  { const g = document.getElementById("pGoals"); if (g && d.werkzeug) g.insertAdjacentHTML("afterbegin", toolHtml(d)); } // [Smithy] tool quality
  { const f = document.getElementById("pFam"); if (f) f.innerHTML = renderFamily(d); } // [Family]
  { const f = document.getElementById("pStory"); if (f) f.innerHTML = renderStory(d); } // [Family]
  renderFigur(d); // [Figures] Being badge / camps
  renderSeele(d); // [Angel/Demon] light / shadow on this soul
  renderGilden(d); // [Guilds] memberships and titles
  renderEntw(d); // [Development] office, apprentice, guest
  renderGeld(d); // [Money] goods in the house, preferences, habits
  { const g = document.getElementById("pGoals"); if (g) g.insertAdjacentHTML("afterbegin", freizeitHtml(d)); } // [Housing] [Leisure]
  $("pMem").innerHTML = d.memories.length ? d.memories.slice(0, 12).map((m) => `<li>${esc(m)}</li>`).join("") : `<li class="dim">${T.noMemories}</li>`;
  $("pRel").innerHTML = (d.romance ? `<li class="rom">${esc(d.romance)}</li>` : "") + (d.relationships.length
    ? d.relationships.slice(0, 10).map((r) => `<li><a data-agent="${r.id}">${esc(r.name)}</a> <span class="dim">${esc(r.label)}</span>${biBar("", r.affinity, r.affinity.toFixed(2))}</li>`).join("")
    : `<li class="dim">${T.nobody}</li>`);
  const ideas = d.ideas ?? [];
  const ST_COL: Record<string, string> = { "überzeugt": "#a8e08a", "vermutet": "#f0d890", "zweifelt": "#c0b8a8", "verworfen": "#a08888" };
  $("pIdeas").innerHTML = ideas.length
    ? ideas.slice(0, 10).map((i) => `<li class="idea${i.truth === false ? " false" : ""}" title="${i.truth === false ? T.godViewFalse : T.godViewTrue}">` +
        `<div class="it">${i.truth === false ? `<span class="fx" aria-label="${T.ariaFalse}">✗</span>` : `<span class="tx" aria-label="${T.ariaTrue}">✓</span>`}${esc(i.text)}</div>` +
        `<div class="im"><span class="st" style="color:${ST_COL[i.status]}">${T.status[i.status] ?? i.status}</span>` +
        `<span class="cb"><span style="width:${Math.round(Math.max(0, i.conf) * 100)}%;background:${ST_COL[i.status]}"></span></span>` +
        `<span class="dim">${i.tests ? T.tries(i.successes, i.tests) : T.neverTried}</span></div></li>`).join("")
    : `<li class="dim">${T.noHypotheses}</li>`;
  $("pIdeas").insertAdjacentHTML("afterbegin", haltungBadge(d)); // [Knowledge & Chronicle]
  $("pBel").innerHTML = d.beliefs.length ? d.beliefs.map((b) => biBar(esc(T.beliefs[b.topic] ?? b.topic), b.value, b.value.toFixed(2))).join("") : `<div class="dim">—</div>`;
  $("pBel").insertAdjacentHTML("beforeend", rufHtml(d)); // [Drama] reputation & feuds
}

// ---------------------------------------------------------------- chronicle
export function renderChronicle() {
  $("chronList").innerHTML = S.chronicle.slice(0, 200).map(chronItem).join("");
  $("chronCount").textContent = String(S.chronicle.length);
}
export function addChronicle(e: ChronicleEntry) {
  S.chronicle.unshift(e);
  const ul = $("chronList");
  ul.insertAdjacentHTML("afterbegin", chronItem(e));
  const first = ul.firstElementChild as HTMLElement | null;
  first?.classList.add("new");
  while (ul.children.length > 200) ul.lastElementChild!.remove();
  $("chronCount").textContent = String(S.chronicle.length);
  if (e.kind !== "discovery" && T.storm.test(e.text)) S.rainUntil = performance.now() + 60000;
}
function chronItem(e: ChronicleEntry) {
  const first = e.agentIds.find((id) => S.infos.has(id));
  return `<li${first ? ` data-agent="${first}"` : ""}><span class="ck" style="background:${KIND_COLOR[e.kind]}" title="${KIND_LABEL[e.kind]}"></span><span class="ct"><span class="cd">${T.chronDate(KIND_LABEL[e.kind], e.year, e.day)}</span>${esc(e.text)}</span></li>`;
}

// ---------------------------------------------------------------- dashboard
const SERIES: { key: keyof Stats; label: string; col: string; fmt: (v: number) => string; range?: [number, number] }[] = [
  { key: "population", label: T.series.population, col: "#f0e0a0", fmt: (v) => String(Math.round(v)) },
  { key: "avgMood", label: T.series.avgMood, col: "#a8e08a", fmt: (v) => v.toFixed(2), range: [-1, 1] },
  { key: "avgFaith", label: T.series.avgFaith, col: "#c0b0f0", fmt: (v) => `${Math.round(v * 100)}%`, range: [0, 1] },
  { key: "food", label: T.series.food, col: "#e0a050", fmt: (v) => String(Math.round(v)) },
  { key: "wealth", label: T.series.wealth, col: "#f0c838", fmt: (v) => String(Math.round(v)) },
  { key: "diversity", label: T.series.diversity, col: "#60d0c8", fmt: (v) => `${Math.round(v * 100)}%`, range: [0, 1] },
  { key: "knowledge", label: T.series.knowledge, col: "#80c0ff", fmt: (v) => String(Math.round(v)) },
  { key: "hypotheses", label: T.series.hypotheses, col: "#f0d890", fmt: (v) => String(Math.round(v)) },
  { key: "superstitions", label: T.series.superstitions, col: "#e0a0c8", fmt: (v) => String(Math.round(v)) },
  // [Knowledge & Chronicle] how widespread true knowledge vs. superstition is
  { key: "truthSpread", label: T.series.truthSpread, col: "#80c0ff", fmt: (v) => `${Math.round(v * 100)}%`, range: [0, 1] },
  { key: "superstitionSpread", label: T.series.superstitionSpread, col: "#e0a0c8", fmt: (v) => `${Math.round(v * 100)}%`, range: [0, 1] },
  { key: "deaths", label: T.series.deaths, col: "#a0a0b8", fmt: (v) => String(Math.round(v)) },
];

export function initDashboard() {
  const grid = $("dashGrid");
  grid.innerHTML = SERIES.map((s) => `<div class="spark"><div class="sh"><span>${s.label}</span><b id="sv_${s.key}" style="color:${s.col}">–</b></div><canvas id="sc_${s.key}" width="300" height="62"></canvas></div>`).join("");
}

/** [UI] which dashboard tab shows which box (boxes are created by their modules; CSS shows only the active one) */
const DASH_TABS: [string, string][] = [["dorf", "dashDorf"], ["land", "dashLand"], ["wirtschaft", "dashEcon"], ["schmiede", "dashSmithy"], ["seelen", "dashSeelen"], ["wesen", "dashWesen"] /* [Being] */, ["gilden", "dashGilden"] /* [Guilds] */, ["entw", "dashEntw"] /* [Development] */, ["kasse", "dashGeld"] /* [Money] */, ["llm", "dashLlm"] /* [LLM stats] */];

function spark(c: HTMLCanvasElement, vals: number[], col: string, range?: [number, number]) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const cw = Math.max(80, Math.round(c.clientWidth || 260)), ch = Math.round(c.clientHeight || 62);
  if (c.width !== cw * dpr || c.height !== ch * dpr) { c.width = cw * dpr; c.height = ch * dpr; }
  const x = c.getContext("2d")!;
  x.setTransform(dpr, 0, 0, dpr, 0, 0);
  x.clearRect(0, 0, cw, ch);
  const W = cw, H = ch, pad = 5;
  // faint guide lines
  x.strokeStyle = "rgba(236,200,120,0.08)"; x.lineWidth = 1;
  for (const f of [0.25, 0.5, 0.75]) { x.beginPath(); x.moveTo(0, Math.round(H * f) + 0.5); x.lineTo(W, Math.round(H * f) + 0.5); x.stroke(); }
  if (vals.length < 2) return;
  let lo = range?.[0] ?? Math.min(...vals), hi = range?.[1] ?? Math.max(...vals);
  if (!range) { const span = Math.max(1, Math.abs(hi) * 0.15); if (hi - lo < span) { const m = (hi + lo) / 2; hi = m + span / 2; lo = m - span / 2; } }
  const px = (i: number) => (i / (vals.length - 1)) * (W - 2 * pad) + pad;
  const py = (v: number) => H - pad - ((v - lo) / (hi - lo)) * (H - 2 * pad);
  if (range && range[0] < 0) { x.strokeStyle = "rgba(255,240,210,0.25)"; x.setLineDash([3, 3]); x.beginPath(); x.moveTo(0, py(0)); x.lineTo(W, py(0)); x.stroke(); x.setLineDash([]); }
  x.beginPath();
  vals.forEach((v, i) => (i ? x.lineTo(px(i), py(v)) : x.moveTo(px(i), py(v))));
  x.lineJoin = "round"; x.strokeStyle = col; x.lineWidth = 2; x.stroke();
  x.lineTo(px(vals.length - 1), H); x.lineTo(px(0), H); x.closePath();
  const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, col + "55"); g.addColorStop(1, col + "00");
  x.fillStyle = g; x.fill();
  const lx = px(vals.length - 1), ly = py(vals[vals.length - 1]!);
  x.fillStyle = col + "44"; x.beginPath(); x.arc(lx, ly, 5, 0, Math.PI * 2); x.fill();
  x.fillStyle = col; x.beginPath(); x.arc(lx, ly, 2.6, 0, Math.PI * 2); x.fill();
}

/** [Land] [What comes next] the tab "Land", as soon as it is here */
let landTab: typeof import("./land.ts") | undefined, askNext = () => {};
export function initNext(f: () => void) { askNext = f; }
export const showNext = (all: { k: string; need: string[] }[]) => landTab?.showNext(all);
export async function loadLand() { landTab ??= await land(); landTab?.initNext(() => askNext()); }
export function drawDashboard() {
  if (!$("dashboard").classList.contains("open")) return;
  const h = S.hist;
  const tab = $("dashboard").dataset.tab ?? "verlauf";
  for (const s of SERIES) {
    const vals = h.map((p) => (p.s[s.key] as number | undefined) ?? 0);
    const cur = vals[vals.length - 1];
    $(`sv_${s.key}`).textContent = cur === undefined ? "–" : s.fmt(cur);
    if (tab === "verlauf") spark($<HTMLCanvasElement>(`sc_${s.key}`), vals, s.col, s.range);
  }
  const s = S.stats;
  drawDorfordnung($("dashboard"), s?.village); // [Drama] village order
  landTab?.drawLand($("dashboard"), s?.land, s?.weiler, s ?? undefined); // [Land] land & food
  drawGoods($("dashboard"), s?.smithy); // [Smithy] smithy & goods
  drawEconomy($("dashboard"), s?.economy); // [Economy] stores & economy
  drawSeelen($("dashboard"), s?.seelen); // [Angel/Demon] scales of souls
  drawWesen($("dashboard"), s?.wesen); // [Being] the Being
  drawGilden($("dashboard"), s?.gilden, (id) => select(id, true)); // [Guilds] guilds
  drawEntw($("dashboard"), s?.entw, (id) => select(id, true)); // [Development]
  drawGeld($("dashboard"), s?.geld, (id) => select(id, true)); // [Money]
  drawLlm($("dashboard"), s?.llm); // [LLM stats]
  for (const [t, id] of DASH_TABS) { // [UI] grey out tabs without content
    const box = document.getElementById(id);
    $("dashTabs").querySelector(`[data-tab="${t}"]`)?.classList.toggle("empty", !box || box.style.display === "none");
  }
  if (s) {
    $("dashKpi").innerHTML = `<span>${T.kpi.births}<b>${s.births}</b></span><span>${T.kpi.deaths}<b>${s.deaths}</b></span>` +
      (s.skeptiker !== undefined ? `<span>${T.kpi.skeptics}<b>${s.skeptiker}</b></span>` : "") + (s.hueter !== undefined ? `<span>${T.kpi.keepers}<b>${s.hueter}</b></span>` : "");
    $("dashFoot").textContent = T.dashFoot(s.births, s.deaths, h.length);
  }
}

// ---------------------------------------------------------------- minimap
const quad: [number, number][] = [];
export function resetMinimap() {}
export function drawMinimap() {
  const mm = $<HTMLCanvasElement>("minimap");
  const base = camA.minimapBase();
  if (!S.map || !base) return;
  const W = mm.width, H = Math.round((W * S.map.height) / S.map.width);
  if (mm.height !== H) mm.height = H;
  const x = mm.getContext("2d")!;
  x.imageSmoothingEnabled = true;
  x.drawImage(base, 0, 0, W, H);
  const sx = W / S.map.width, sy = H / S.map.height;
  drawPlaceMarks(x, sx, sy, S.stats?.land); // [Land] discovered places
  drawVillages(x, sx, sy, S.stats?.weiler); // [Villages]
  drawTowns(x, S.stats?.neighbours?.towns); // [Neighbours]
  drawSiteMarks(x, sx, sy); // [Transport] mine, charcoal stack, smelting furnace + carts
  drawWorkshopMarks(x, sx, sy, S.buildings); // [Economy] brickworks, lime kiln, glassworks
  // [UI] villagers as small outlined dots, the selected one as a gold pin
  x.lineWidth = 0.8; x.strokeStyle = "rgba(25,16,8,.75)";
  for (const a of S.agents.values()) {
    if (!a.st || a.st.inside || a.info.id === S.selected) continue;
    x.fillStyle = EMO_COLOR[a.st.shown];
    x.beginPath(); x.arc(a.x * sx, a.y * sy, 1.7, 0, Math.PI * 2); x.fill(); x.stroke();
  }
  const sel = S.selected ? S.agents.get(S.selected) : undefined;
  if (sel) {
    const px = sel.x * sx, py = sel.y * sy;
    x.fillStyle = "rgba(255,224,96,.3)"; x.beginPath(); x.arc(px, py, 6, 0, Math.PI * 2); x.fill();
    x.fillStyle = "#ffe060"; x.strokeStyle = "#2a1a0a"; x.lineWidth = 1.2; x.beginPath(); x.arc(px, py, 3, 0, Math.PI * 2); x.fill(); x.stroke();
  }
  camA.viewQuad(quad);
  if (quad.length === 4) {
    x.lineJoin = "round";
    x.beginPath();
    quad.forEach(([qx, qz], k) => (k ? x.lineTo(qx * sx, qz * sy) : x.moveTo(qx * sx, qz * sy)));
    x.closePath();
    x.fillStyle = "rgba(255,240,200,.1)"; x.fill();
    x.strokeStyle = "rgba(20,12,6,.7)"; x.lineWidth = 3; x.stroke();
    x.strokeStyle = "#f3d48c"; x.lineWidth = 1.4; x.stroke();
  }
  // soft vignette so the map sits inside its frame
  const vg = x.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.62);
  vg.addColorStop(0, "rgba(30,20,10,0)"); vg.addColorStop(1, "rgba(30,20,10,.45)");
  x.fillStyle = vg; x.fillRect(0, 0, W, H);
}

// ---------------------------------------------------------------- buildings
const KIND: Record<BuildingKind, string> = T.kind;
export const KIND_ICON: Record<BuildingKind, string> = { // emoji variant (the panel uses icons.ts now)
  house: "🏠", church: "⛪", tavern: "🍺", market: "🧺", farm: "🌾", mill: "⚙", bakery: "🥖", smithy: "⚒",
  woodcutter: "🪓", well: "💧", school: "📖", graveyard: "✝",
  mine: "⛏", kiln: "♨", smelter: "🔥", // [Transport]
  baustelle: "🏗", // [Housing]
  brickworks: "🧱", limekiln: "⚪", glassworks: "🔮", // [Economy]
  altar: "🕯", // [Being]
  kollegium: "✶", // [Guilds]
  schulhaus: "📖", kornhaus: "🌾", gerberei: "🟫", wassermuehle: "⚙", badehaus: "♨", steinbruecke: "🌉", buecherei: "📚", spital: "✚", rathaus: "🏛", saegewerk: "🪚", forsthaus: "🌲", kapelle: "⛪", anleger: "⛵", obstgarten: "🍎", toepferei: "🏺", kloster: "⛪", waschhaus: "🧺", brauhaus: "🍺", hafen: "⚓", leuchtturm: "🗼", bankhaus: "🏦", druckerei: "📰", dom: "⛪", hochschule: "🎓", kraeutergarten: "🌿", wachstube: "🏮", erfinderhaus: "⚙", fischteich: "🐟", muehlteich: "💧", kelterei: "🍷", weinberg: "🍇", posthaus: "✉", museum: "🏺", therme: "♨", musikpavillon: "🎻", faerberei: "🎨", glashaus: "🌷", klause: "🪵", berghuette: "🏔", kaffeehaus: "☕", akademie: "🎓", wetterwarte: "🌦", kutschstation: "🐎", alchemie: "⚗", malstube: "🖼", maschinenhaus: "⚙", spritzenhaus: "🚒", taubenhaus: "🕊", bahnhof: "🚂", gaswerk: "💡", theater: "🎭", kassenhaus: "💰", telegrafenamt: "⚡", fotoatelier: "📷", kleingarten: "🎃", barbierstube: "💈", sendehaus: "📻", garage: "🚗", tischlerei: "🪑", badestelle: "🏊", eiskeller: "🍦", zahnstube: "🦷", konditorei: "🍰", stadtpark: "🌳", riesenrad: "🎡", seilbahn: "🚠", backofen: "🍞", uhrturm: "🕰", palmenhaus: "🌴", redaktion: "🗞", dampfersteg: "🚢", tierarztpraxis: "🐾", detektei: "🔎", skihuette: "🎿", teehaus: "🍵", botanik: "🌺", karawanserei: "🐪", windmuehle: "🌬", korbmacherei: "🧺", altbauhof: "🚪", vermessung: "📐", hangbuehne: "🎭", baggerhalle: "🚜", rohrpost: "🧪", schokofabrik: "🍫", fundbuero: "🌂", wasserturm: "🚰", springbrunnen: "⛲", irrgarten: "🌿", kinderstube: "🧸", signalturm: "🚨", kaufhaus: "🏬", sternwarte: "🔭", flugfeld: "🛩", kaeserei: "🧀", spielzeug: "🪆", fernsprechamt: "☎", kino: "🎞", remise: "🚋", imkerei: "🐝", zoo: "🐻", sportplatz: "⚽", hotel: "🏨", // [Development]
};
export const GATHERING: ReadonlySet<BuildingKind> = new Set(["tavern", "church", "school", "market"]);

let selBuilding: string | null = null;
let backBuilding: string | null = null;
let onBuildingChange: (id: string | null) => void = () => {};
export function setOnBuildingChange(fn: (id: string | null) => void) { onBuildingChange = fn; }
export function selectedBuilding() { return selBuilding; }

interface Talk { id: string; text: string; shown: Emotion; t: number; day: string }
const talks = new Map<string, Talk[]>();          // building id → newest first
const lastSay = new Map<string, string>();        // agent id → last recorded text (dedupe)

/** call on every tick: remembers what is said inside buildings */
export function recordInsideTalk(states: AgentState[]) {
  const stamp = S.time ? `${pad2(Math.floor(S.time.minute / 60))}:${pad2(Math.floor(S.time.minute % 60))}` : "";
  for (const st of states) {
    if (!st.inside || !st.say) { if (!st.say) lastSay.delete(st.id); continue; }
    if (lastSay.get(st.id) === st.say.text) continue;
    lastSay.set(st.id, st.say.text);
    let l = talks.get(st.inside);
    if (!l) talks.set(st.inside, (l = []));
    l.unshift({ id: st.id, text: st.say.text, shown: st.shown, t: performance.now(), day: stamp });
    if (l.length > 8) l.length = 8;
  }
}

function renderBack() {
  const el = $("pBack");
  const b = backBuilding ? S.buildingById.get(backBuilding) : undefined;
  el.style.display = b ? "block" : "none";
  el.textContent = b ? T.back(b.name) : "";
}

export function selectBuilding(id: string | null) {
  if (id && !S.buildingById.has(id)) id = null;
  if (id) { select(null); noteRecent("building", id); } // [Search]
  selBuilding = id;
  $("bpanel").classList.toggle("open", !!id);
  onBuildingChange(id); showInside(id); // [Inside]
  if (id) updateBuildingPanel(true);
}
export function closeBuilding() {
  if (!selBuilding) return;
  selBuilding = null;
  $("bpanel").classList.remove("open");
  onBuildingChange(null); showInside(null); showStory(null);
}

function miniNeeds(st: AgentState) {
  const n = st.needs;
  const b = (v: number, col: string, t: string) => `<span class="mn" title="${t} ${Math.round(v * 100)}%"><span style="height:${Math.round(Math.max(0.06, Math.min(1, v)) * 100)}%;background:${col}"></span></span>`;
  return `<span class="mns">${b(n.hunger, "#e0a050", T.mn.hunger)}${b(1 - n.energy, "#7ac0e0", T.mn.tired)}${b(n.social, "#d090d0", T.mn.loneliness)}${b(n.curiosity, "#60d0c8", T.mn.boredom)}${b(n.faith, "#c0b0f0", T.mn.conscience)}</span>`;
}

function personRow(id: string, where: string | null) {
  const a = S.agents.get(id);
  if (!a || !a.st) return "";
  const { info, st } = a;
  const age = (S.time?.year ?? 0) - info.birthYear;
  const pretend = st.emotion !== st.shown;
  const mood = Math.round(((st.mood + 1) / 2) * 100);
  const moodCol = st.mood > 0.1 ? "#8fd08a" : st.mood > -0.15 ? "#e8d48a" : "#e07a6a";
  return `<div class="prow" data-agent="${id}">
    <span class="pemo" title="${T.shownFelt(EMOTION[st.shown], pretend ? EMOTION[st.emotion] : null)}">${emoIcon(st.shown)}${pretend ? `<span class="pfelt">${emoIcon(st.emotion)}</span>` : ""}</span>
    <span class="pmain">
      <span class="pl1"><b>${esc(info.name)}</b> <span class="dim">${esc(job(info.job, info.sex))}, ${age}</span>${pretend ? ` <span class="pretend">${T.pretend}</span>` : ""}</span>
      <span class="pl2">${ACTIVITY[st.activity]}${where ? ` · ${esc(where)}` : ""} · <i>${esc(st.intent)}</i></span>
      <span class="pl3"><span class="pmood" title="${T.moodTitle(st.mood.toFixed(2))}"><span style="width:${mood}%;background:${moodCol}"></span></span>${miniNeeds(st)}</span>
    </span>
  </div>`;
}

export function updateBuildingPanel(force = false) {
  const id = selBuilding;
  if (!id) return;
  const b = S.buildingById.get(id);
  if (!b) { closeBuilding(); return; }
  if (!force && document.getElementById("bpanel")!.matches(":hover") && performance.now() - lastBRender < 900) return;
  lastBRender = performance.now();
  const inside: string[] = [], residents: string[] = [];
  for (const [aid, a] of S.agents) {
    if (!a.st) continue;
    if (a.st.inside === id) inside.push(aid);
    if (a.info.homeId === id) residents.push(aid);
  }
  { const hh = document.getElementById("bHouse"); if (hh) hh.innerHTML = houseHtml(b); } // [Houses]
  showStory(b.id); // [Building book]
  updateSitePanel(b); // [Transport] ore mine / charcoal kiln / smelting furnace
  updateWohnenPanel(b, residents.length); // [Housing] tier, places, supply, building site
  updateWesenPanel(b, S.stats?.wesen); // [Being] altar: tier, power, wishes, miracles, oracle words
  updateGildenPanel(b, S.stats?.gilden); // [Guilds] guild meeting place / Collegium tower
  updateGeldPanel(b, S.stats?.geld); // [Money] household goods / condition of a council work
  $("bIcon").innerHTML = ico(b.kind, "", 30); $("bIcon").title = KIND[b.kind]; // [UI] line icon instead of emoji
  $("bName").textContent = b.name;
  $("bSub").textContent = b.kind === "house" || residents.length ? T.bSub(KIND[b.kind], residents.length, inside.length) : KIND[b.kind];
  // summary
  if (inside.length) {
    let m = 0; const cnt = new Map<Emotion, number>();
    for (const aid of inside) { const st = S.agents.get(aid)!.st; m += st.mood; cnt.set(st.shown, (cnt.get(st.shown) ?? 0) + 1 + st.intensity); }
    m /= inside.length;
    let dom: Emotion = "calm", dn = -1;
    for (const [e, n] of cnt) if (n > dn) { dn = n; dom = e; }
    const pct = Math.round(((m + 1) / 2) * 100);
    $("bSum").innerHTML = `<div class="bsum">
      <div class="bs"><span class="bsv">${inside.length}</span><span class="bsk">${T.inside}</span></div>
      <div class="bs wide"><span class="bsk">${T.moodLine(T.mood(m))}</span><span class="pmood big"><span style="width:${pct}%;background:${m > 0.1 ? "#8fd08a" : m > -0.15 ? "#e8d48a" : "#e07a6a"}"></span></span></div>
      <div class="bs"><span class="bse">${emoIcon(dom)}</span><span class="bsk">${EMOTION[dom]}</span></div>
    </div>`;
  } else {
    $("bSum").innerHTML = `<div class="bsum empty dim">${T.nobodyInside}</div>`;
  }
  inside.sort((x, y) => (S.agents.get(y)!.st.intensity - S.agents.get(x)!.st.intensity));
  $("bInH").style.display = inside.length ? "" : "none";
  $("bIn").innerHTML = inside.map((a) => personRow(a, null)).join("");
  // talk feed (gatherings)
  const tl = talks.get(id) ?? [];
  const showTalk = GATHERING.has(b.kind) || tl.length > 0;
  $("bTalkWrap").style.display = showTalk ? "" : "none";
  if (showTalk) {
    $("bTalk").innerHTML = tl.length
      ? tl.map((t) => { const n = S.infos.get(t.id)?.name ?? "?"; return `<li data-agent="${t.id}"><span class="tem">${emoIcon(t.shown)}</span><span><b>${esc(n)}</b> <span class="dim">${t.day}</span><br>${T.quote(esc(t.text))}</span></li>`; }).join("")
      : `<li class="dim">${T.nothingHeard}</li>`;
  }
  // residents (those not inside), with where they are
  const out = residents.filter((r) => !inside.includes(r));
  $("bResH").style.display = residents.length ? "" : "none";
  $("bResH").textContent = inside.length && out.length ? T.residentsAway : T.residents;
  $("bRes").innerHTML = out.map((r) => {
    const st = S.agents.get(r)!.st;
    const where = st.inside ? (S.buildingById.get(st.inside)?.name ?? T.inside) : T.outside;
    return personRow(r, where);
  }).join("");
}
let lastBRender = 0;
