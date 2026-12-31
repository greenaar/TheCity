// [Monthly report] "Reports" panel: monthly reports of innovations (server/monatsbericht.ts).
// Self-contained like zeitung.ts: creates its own top-bar button, panel and styles; data via GET /reports and /reports/<id>.
import { ico } from "./icons.ts"; // [UI]
import type { Bericht, BerichtIndexEntry } from "../shared/protocol.ts";
import { T } from "./text/berichte.ts";

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
/** escape + the little markdown the reports use (**bold**) */
const md = (s: string) => esc(s).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>");

let index: BerichtIndexEntry[] = [];
let current: Bericht | undefined;
let selected: string | undefined;
let seen = localStorage.getItem("thecity.berichte.seen") ?? "";

const CSS = `
#berichtBtn { position: relative; }
#berichtBtn .dot { position: absolute; top: -2px; right: -2px; width: 9px; height: 9px; border-radius: 50%; background: #e2583e;
  box-shadow: 0 0 0 2px #2a1c12; display: none; }
#berichtBtn.unread .dot { display: block; }
#berichte { position: fixed; top: 72px; left: 50%; transform: translateX(-50%); width: min(980px, 96vw); height: calc(100vh - 96px);
  display: none; z-index: 9; border-radius: 6px; overflow: hidden; color: #2e2216;
  background:
    radial-gradient(ellipse at 20% 10%, rgba(255,255,255,.35), transparent 55%),
    radial-gradient(ellipse at 85% 90%, rgba(120,80,30,.16), transparent 60%),
    repeating-linear-gradient(0deg, rgba(90,60,20,.025) 0 2px, transparent 2px 4px),
    linear-gradient(180deg, #f4e8c8, #ead9b0);
  box-shadow: 0 0 0 6px rgba(236,200,120,.35), 0 18px 50px rgba(20,14,8,.5), 0 2px 8px rgba(20,14,8,.3), inset 0 0 60px rgba(120,80,30,.2);
  border: 1px solid #120c07; /* [UI] parchment in a thin wooden frame */
  outline: 5px solid #3a281a; outline-offset: 0; margin-top: 5px;
  font-family: var(--serif); font-size: 15px; }
#berichte.open { display: flex; flex-direction: column; }
#berichte .bbar { display: flex; align-items: center; gap: 8px; padding: 8px 12px; border-bottom: 1px solid rgba(90,60,20,.25); font-size: 12px; }
#berichte .bbar .bttl { flex: 1; font-variant: small-caps; letter-spacing: .8px; color: #5a4630; font-size: 14px; }
#berichte .bbar button { color: #3b2c1e; background: rgba(90,60,20,.08); border-color: rgba(90,60,20,.3); }
#berichte .bbar button:hover { background: rgba(90,60,20,.18); }
#berichte .bwrap { display: flex; flex: 1; min-height: 0; }
#berichte .blist { width: 210px; flex: none; overflow-y: auto; border-right: 1px solid rgba(90,60,20,.25); padding: 6px 0; scrollbar-width: thin; }
#berichte .blist div { padding: 7px 12px; cursor: pointer; border-left: 3px solid transparent; font-size: 13.5px; line-height: 1.25; }
#berichte .blist div small { display: block; color: #7a6446; font-size: 11px; }
#berichte .blist div:hover { background: rgba(90,60,20,.08); }
#berichte .blist div.sel { background: rgba(90,60,20,.14); border-left-color: #8a3a22; }
#berichte .blist div.rb { font-style: italic; }
#berichte .bbody { flex: 1; overflow-y: auto; padding: 16px 28px 26px; scrollbar-width: thin; }
#berichte h1 { margin: 0; font-size: 27px; line-height: 1.15; border-bottom: 3px double #3b2c1e; padding-bottom: 6px; }
#berichte .date { font-size: 12px; color: #6b5134; font-variant: small-caps; letter-spacing: .6px; margin: 4px 0 10px; }
#berichte .intro { font-size: 15px; line-height: 1.55; margin: 0 0 12px; }
#berichte .intro::first-letter { float: left; font-size: 40px; line-height: .9; padding: 3px 6px 0 0; font-weight: 700; }
#berichte .facts { display: flex; flex-wrap: wrap; gap: 6px; margin: 0 0 14px; }
#berichte .facts span { border: 1px solid rgba(90,60,20,.3); background: rgba(90,60,20,.06); border-radius: 3px; padding: 3px 8px; font-size: 12px; }
#berichte .facts b { color: #5a4630; font-weight: 600; margin-right: 4px; }
#berichte .cols { columns: 2 330px; column-gap: 26px; column-rule: 1px solid rgba(59,44,30,.3); }
#berichte section.sec { break-inside: avoid; margin: 0 0 14px; }
#berichte section.sec h3 { margin: 0 0 5px; font-size: 16px; border-bottom: 1px solid rgba(59,44,30,.35); padding-bottom: 3px; }
#berichte ul { margin: 0; padding: 0; list-style: none; }
#berichte li { font-size: 13.5px; line-height: 1.45; margin: 0 0 5px; padding-left: 14px; position: relative; }
#berichte li::before { content: "·"; position: absolute; left: 3px; color: #7a6446; font-weight: 700; }
#berichte li .tg { display: inline-block; font-size: 10.5px; font-variant: small-caps; letter-spacing: .5px; border-radius: 3px; padding: 0 5px; margin-right: 5px;
  border: 1px solid; vertical-align: 1px; }
#berichte li .tg.neu { color: #2f6b2a; border-color: rgba(47,107,42,.5); background: rgba(47,107,42,.08); }
#berichte li .tg.weg { color: #8a3a22; border-color: rgba(138,58,34,.5); background: rgba(138,58,34,.07); }
#berichte li .tg.plus { color: #2f6b2a; border-color: transparent; }
#berichte li .tg.minus { color: #8a3a22; border-color: transparent; }
#berichte .gerede { margin-top: 10px; border: 1.5px dashed rgba(138,58,34,.55); border-radius: 5px; padding: 10px 14px; background: rgba(255,250,235,.35); }
#berichte .gerede h3 { margin: 0 0 2px; font-size: 16px; }
#berichte .gerede .sub { font-size: 12px; color: #8a3a22; font-style: italic; margin-bottom: 8px; }
#berichte .gerede li::before { content: "»"; color: #8a3a22; }
#berichte .gerede .n { color: #7a6446; font-size: 12px; }
#berichte .gerede q { display: block; margin: 2px 0 0; font-style: italic; color: #5a4630; font-size: 12.5px; }
#berichte .chips { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 8px; font-size: 12px; align-items: center; }
#berichte .chips span { border: 1px solid rgba(90,60,20,.35); border-radius: 999px; padding: 1px 8px; background: rgba(90,60,20,.06); }
#berichte .foot { text-align: center; font-size: 11px; color: #7a6446; margin-top: 14px; border-top: 1px solid rgba(59,44,30,.3); padding-top: 4px; }
#berichte .empty { text-align: center; padding: 50px 10px; font-style: italic; color: #6b5134; }
#berichte .x { color: #3b2c1e; }
`;

const $ = (id: string) => document.getElementById(id)!;
const isOpen = () => document.getElementById("berichte")?.classList.contains("open") ?? false;

export function initBerichte() {
  const st = document.createElement("style");
  st.textContent = CSS;
  document.head.appendChild(st);
  const btn = document.createElement("button");
  btn.id = "berichtBtn";
  btn.title = T.btnTitle;
  btn.className = "tb"; // [UI]
  btn.innerHTML = `${ico("berichte")}<span class="tl">${T.btnLabel}</span><span class="dot"></span>`;
  const dash = document.getElementById("dashBtn");
  if (dash?.parentElement) dash.parentElement.insertBefore(btn, dash); else document.getElementById("topbar")?.appendChild(btn);
  const panel = document.createElement("section");
  panel.id = "berichte";
  panel.innerHTML = `<div class="bbar"><span class="bttl">${T.barTitle}</span>` +
    `<button id="bMd" title="${T.mdTitle}">${T.md}</button><button id="berClose" class="x" title="${T.closeTitle}">${ico("close")}</button></div>` +
    `<div class="bwrap"><div class="blist" id="bList"></div><div class="bbody" id="bBody"></div></div>`;
  document.body.appendChild(panel);
  btn.onclick = () => {
    panel.classList.toggle("open");
    btn.classList.toggle("on", panel.classList.contains("open"));
    if (panel.classList.contains("open")) void refresh(true);
  };
  $("berClose").onclick = () => { panel.classList.remove("open"); btn.classList.remove("on"); };
  $("bMd").onclick = () => { if (selected) window.open(`/reports/${encodeURIComponent(selected)}.md`, "_blank"); };
  addEventListener("keydown", (e: KeyboardEvent) => { if (e.key === "Escape" && isOpen()) $("berClose").click(); });
  void refresh(false);
}

/** server message: a report was written or updated */
export function onBericht(id: string) {
  if (isOpen()) void refresh(false, id === selected ? id : undefined);
  else void refresh(false);
}

async function refresh(openNewest: boolean, reload?: string) {
  try {
    const r = await fetch("/reports", { cache: "no-store" });
    if (!r.ok) return;
    index = await r.json();
  } catch { return; }
  const newest = index.find((e) => e.kind !== "wesen") ?? index[0]; // [Being report] the live Being entry is not "new"
  $("berichtBtn").classList.toggle("unread", !!newest && newest.id !== seen && !isOpen());
  if (openNewest || !selected) selected = newest?.id;
  renderList();
  if (isOpen() && selected && (openNewest || reload || current?.id !== selected)) await load(selected);
  else if (isOpen() && !selected) renderBody();
}

async function load(id: string) {
  selected = id;
  try {
    const r = await fetch(`/reports/${encodeURIComponent(id)}`, { cache: "no-store" });
    current = r.ok ? await r.json() : undefined;
  } catch { current = undefined; }
  const nw = index.find((e) => e.kind !== "wesen");
  if (nw && id === nw.id) { seen = id; localStorage.setItem("thecity.berichte.seen", id); $("berichtBtn").classList.remove("unread"); }
  renderList();
  renderBody();
}

function renderList() {
  const el = document.getElementById("bList");
  if (!el) return;
  el.innerHTML = index.map((e) => `<div data-id="${esc(e.id)}" class="${e.id === selected ? "sel" : ""} ${e.kind === "rueckblick" ? "rb" : ""} ${e.kind === "wesen" ? "wb" : ""}">${esc(e.kind === "rueckblick" ? T.retrospective : e.kind === "monat" || e.kind === "jahr" ? e.title.replace(/^[^,]*, ?/, "") : e.title)}<small>${esc(e.dateLabel)}</small></div>`).join("");
  el.querySelectorAll<HTMLElement>("div[data-id]").forEach((d) => (d.onclick = () => void load(d.dataset.id!)));
}

function renderBody() {
  const body = document.getElementById("bBody");
  if (!body) return;
  const r = current;
  if (!r) { body.innerHTML = `<div class="empty">${T.empty}</div>`; return; }
  const secs = r.sections.filter((s) => s.items.length).map((s) =>
    `<section class="sec"><h3>${esc(s.title)}</h3><ul>${s.items.map((i) => `<li>${i.tag && T.tag[i.tag] ? `<span class="tg ${i.tag}">${T.tag[i.tag]}</span>` : ""}${md(i.text)}</li>`).join("")}</ul></section>`).join("");
  const g = r.gerede;
  const gStatus = T.gStatus[g.status];
  const gItems = g.items.length
    ? `<ul>${g.items.map((i) => `<li><b>${esc(i.term)}</b>${i.art ? ` <i>(${esc(i.art)})</i>` : ""} – ${esc(i.was)} <span class="n">· ${T.inConv(i.n)}</span>${i.example ? `<q>${esc(i.example)}</q>` : ""}</li>`).join("")}</ul>`
    : `<div class="sub" style="color:#6b5134">${gStatus}</div>`;
  const chips = g.counts.length ? `<div class="chips">${T.keywords(g.dialogues)} ${g.counts.map((c) => `<span title="${esc(c.example ?? "")}">${esc(c.term)} ${c.n}</span>`).join("")}</div>` : "";
  body.innerHTML =
    `<h1>${esc(r.title)}</h1><div class="date">${esc(r.dateLabel)}${r.kind === "rueckblick" ? T.stocktaking : ""}</div>` +
    `<p class="intro">${md(r.intro)}</p>` +
    `<div class="facts">${r.facts.map((f) => `<span><b>${esc(f.label)}</b>${esc(f.value)}</span>`).join("")}</div>` +
    `<div class="cols">${secs}</div>` +
    (r.kind === "wesen" ? `<div class="foot">${T.liveFoot}</div>` : // [Being report]
    `<div class="gerede"><h3>${T.talkTitle}</h3><div class="sub">${g.status === "regel" ? T.gStatus.regel : T.talkSub}</div>${gItems}${chips}</div>` +
    `<div class="foot">${T.foot(!!r.introAi, g.status === "ki", esc(r.id))}</div>`);
}
