// [Saves] game menu: save the running village, load / delete saves, start a new village (language + seed).
// All requests carry the god password; loading and starting a new village restart the server, the page reloads afterwards.
import { setShadows, shadows, type Shadows } from "./three/quality.ts";
import { setWeather, weatherOn } from "./wetter.ts"; // [Weather]
import type { ClientMsg, GameOpError, SaveMeta, ServerMsg } from "../shared/protocol.ts";
import { LANG, LANGS, LOCALE, type Lang } from "../shared/i18n.ts";
import { SEASON } from "./labels.ts";
import { T } from "./text/ui.ts";
import { S } from "./state.ts";
import { ico } from "./icons.ts";
import { LANDSCAPES, START_GOALS, STORIES, type Landscape, type Story } from "../shared/landscape.ts"; // [Beginnings]

const G = T.game;
const LANG_NAME: Record<Lang, string> = { en: "English", de: "Deutsch", pl: "Polski" };
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const $ = <E extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as E;

let send: (m: ClientMsg) => void = () => {};
let dlg: HTMLElement | null = null;
let saves: SaveMeta[] = [];
let opening = false; // the password was sent, waiting for the first list
let llmDebug = 0; // [LLM debug] level as the server reports it
/** set once the server announced a restart: the next init message means a different world, so the page reloads */
export let reloadOnInit = false;

const pw = () => localStorage.getItem("thecity.godpw") ?? "";

function note(text: string, bad = false) {
  const el = $("gMsg"); el.textContent = text; el.classList.toggle("bad", bad);
}

function build() {
  dlg = document.createElement("div");
  dlg.id = "gameDlg"; dlg.className = "card";
  dlg.innerHTML = `
    <div class="gh"><b>${esc(G.title)}</b><button class="x" id="gClose"></button></div>
    <h4>${esc(G.saveH)}</h4>
    <div class="grow"><input id="gSaveName" maxlength="40" autocomplete="off" placeholder="${esc(G.saveName)}"><button id="gSaveBtn">${esc(G.saveBtn)}</button></div>
    <h4>${esc(G.loadH)}</h4>
    <ul id="gList"></ul>
    <h4>${esc(G.setH)}</h4>
    <label class="gcheck"><input id="gPetitions" type="checkbox"> ${esc(G.petitions)}</label><div class="ghint">${esc(G.petitionsHint)}</div>
    <label class="gcheck"><input id="gWeather" type="checkbox"> ${esc(G.weather)}</label><div class="ghint">${esc(G.weatherHint)}</div>
    <label class="gcheck">${esc(G.shadows)} <select id="gShadows">${(["full", "limited", "off"] as const).map((k) => `<option value="${k}">${esc(G.shadowOpts[k])}</option>`).join("")}</select></label><div class="ghint">${esc(G.shadowsHint)}</div>
    <h4>${esc(G.newH)}</h4>
    <div class="grow">
      <label>${esc(G.newLang)} <select id="gLang">${LANGS.map((l) => `<option value="${l}"${l === LANG ? " selected" : ""}>${LANG_NAME[l]}</option>`).join("")}</select></label>
      <label>${esc(G.newSeed)} <input id="gSeed" type="number" min="0" max="2147483647" step="1" placeholder="${esc(G.newSeedHint)}"></label>
      <label>${esc(G.landH)} <select id="gLand">${LANDSCAPES.map((l) => `<option value="${l}">${esc(G.lands[l])}</option>`).join("")}</select></label>
      <label>${esc(G.storyH)} <select id="gStory">${STORIES.map((l) => `<option value="${l}">${esc(G.stories[l])}</option>`).join("")}</select></label>
      <div class="ggoals"><span>${esc(G.goalsH)}</span>${START_GOALS.map((g) => `<label class="gcheck"><input type="checkbox" data-goal="${g}"> ${esc(G.goals[g])}</label>`).join("")}</div>
      <button id="gNewBtn">${esc(G.newBtn)}</button>
    </div>
    <h4>${esc(G.debugH)}</h4>
    <div class="grow"><select id="gDebug"><option value="0">${esc(G.debugOff)}</option><option value="1">${esc(G.debugReq)}</option><option value="2">${esc(G.debugDeep)}</option></select></div>
    <div id="gMsg"></div>`;
  document.body.appendChild(dlg);
  $("gClose").innerHTML = ico("close");
  $("gClose").onclick = close;
  $("gSaveBtn").onclick = () => {
    const name = $<HTMLInputElement>("gSaveName").value.trim();
    if (!name) return;
    if (saves.some((s) => s.name.toLowerCase() === name.toLowerCase()) && !confirm(G.confirmOverwrite(name))) return;
    send({ type: "saveGame", name, pw: pw() });
  };
  $("gNewBtn").onclick = () => {
    if (!confirm(G.confirmNew)) return;
    const raw = $<HTMLInputElement>("gSeed").value.trim();
    const seed = raw === "" ? undefined : Number(raw);
    send({ type: "newGame", lang: $<HTMLSelectElement>("gLang").value as Lang, seed: seed !== undefined && Number.isSafeInteger(seed) ? seed : undefined, start: { land: $<HTMLSelectElement>("gLand").value as Landscape, story: $<HTMLSelectElement>("gStory").value as Story, goals: START_GOALS.filter((g) => dlg!.querySelector<HTMLInputElement>(`[data-goal="${g}"]`)?.checked) }, pw: pw() });
  };
  $("gPetitions").onchange = () => send({ type: "petitions", on: $<HTMLInputElement>("gPetitions").checked, pw: pw() }); // [Petitions]
  $("gShadows").onchange = () => setShadows($<HTMLSelectElement>("gShadows").value as Shadows); // [Shadows]
  $("gWeather").onchange = () => setWeather($<HTMLInputElement>("gWeather").checked); // [Weather] of this browser, no password
  $("gDebug").onchange = () => send({ type: "llmDebug", level: Number($<HTMLSelectElement>("gDebug").value), pw: pw() });
  $("gList").addEventListener("click", (e) => {
    const b = (e.target as HTMLElement).closest("button[data-act]") as HTMLElement | null;
    const name = b?.dataset.name;
    if (!b || !name) return;
    if (b.dataset.act === "load" && confirm(G.confirmLoad(name))) send({ type: "loadGame", name, pw: pw() });
    if (b.dataset.act === "del" && confirm(G.confirmDelete(name))) send({ type: "deleteSave", name, pw: pw() });
  });
  window.addEventListener("keydown", (e) => { if (e.key === "Escape" && dlg?.classList.contains("open")) close(); });
}

function renderList() {
  const fmt = new Intl.DateTimeFormat(LOCALE[LANG], { dateStyle: "medium", timeStyle: "short" });
  $("gList").innerHTML = saves.length ? saves.map((s) => `<li>
    <div class="gi"><b>${esc(s.name)}</b><span class="dim">${esc(G.meta(fmt.format(new Date(s.savedAt)), T.dateLine(SEASON[s.season], s.day, s.year), LANG_NAME[s.lang], s.population))}</span></div>
    <button data-act="load" data-name="${esc(s.name)}">${esc(G.load)}</button><button data-act="del" data-name="${esc(s.name)}">${esc(G.del)}</button>
  </li>`).join("") : `<li class="dim">${esc(G.empty)}</li>`;
}

function open() {
  if (!dlg) build();
  dlg!.classList.add("open"); $("gameBtn").classList.add("on");
  note("");
  const inp = $<HTMLInputElement>("gSaveName");
  if (!inp.value && S.time) inp.value = G.saveDefault(S.time.year, S.time.day);
  renderList();
  $<HTMLInputElement>("gPetitions").checked = !!S.stats?.petitions?.on;
  $<HTMLInputElement>("gWeather").checked = weatherOn(); $<HTMLSelectElement>("gShadows").value = shadows;
  $<HTMLSelectElement>("gDebug").value = String(llmDebug);
}
function close() { dlg?.classList.remove("open"); $("gameBtn").classList.remove("on"); }

export function initGameMenu(sender: (m: ClientMsg) => void) {
  send = sender;
  $("gameBtn").insertAdjacentHTML("afterbegin", ico("game"));
  $("gameBtn").onclick = () => {
    if (dlg?.classList.contains("open")) { close(); return; }
    let p = pw();
    if (!p) { p = prompt(T.godPrompt) ?? ""; if (!p) return; localStorage.setItem("thecity.godpw", p); }
    opening = true;
    send({ type: "saveList", pw: p });
  };
}

/** the game-menu share of the server messages */
export function onGameMsg(m: ServerMsg) {
  switch (m.type) {
    case "saves":
      saves = m.saves;
      llmDebug = m.llmDebug ?? llmDebug;
      if (dlg) $<HTMLSelectElement>("gDebug").value = String(llmDebug);
      if (opening) { opening = false; open(); } else if (dlg?.classList.contains("open")) renderList();
      break;
    case "gameOp":
      if (!dlg) break;
      if (!m.ok) note(G.err[(m.error ?? "io") as GameOpError], true);
      else if (m.op === "save") note(G.saved);
      else if (m.op === "load" || m.op === "new") note(G.restarting);
      break;
    case "restarting":
      reloadOnInit = true;
      if (dlg?.classList.contains("open")) note(G.restarting);
      break;
  }
}

/** god password refused for a game-menu request */
export function onGameAuthFailed() {
  const wasOpening = opening;
  opening = false;
  localStorage.removeItem("thecity.godpw");
  if (wasOpening) alert(T.godWrong); else { close(); alert(T.godInvalid); }
}
