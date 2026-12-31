// [Knowledge & Chronicle] village gazette panel ("Der Dorfbote") + skeptic/keeper badge for the agent panel.
// Self-contained: creates its own top-bar button, panel and styles, so the shared UI files only need hook lines.
import { ico } from "./icons.ts"; // [UI]
import type { AgentDetail, ZeitungIssue } from "../shared/protocol.ts";
import { T } from "./text/zeitung.ts";
import { photograph } from "./foto.ts"; // [Photographer]

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

let issues: ZeitungIssue[] = [];
let idx = -1; // shown issue (index into issues)
let seenNr = Number(localStorage.getItem("thecity.zeitung.seen") ?? 0);

const CSS = `
#zeitungBtn { position: relative; }
#zeitungBtn .dot { position: absolute; top: -2px; right: -2px; width: 9px; height: 9px; border-radius: 50%; background: #e2583e;
  box-shadow: 0 0 0 2px #2a1c12; display: none; }
#zeitungBtn.unread .dot { display: block; }
#zeitung { position: fixed; top: 72px; left: 50%; transform: translateX(-50%); width: min(780px, 94vw); max-height: calc(100vh - 96px);
  display: none; flex-direction: column; z-index: 9; border-radius: 6px; overflow: hidden; color: #2e2216;
  background:
    radial-gradient(ellipse at 20% 10%, rgba(255,255,255,.35), transparent 55%),
    radial-gradient(ellipse at 85% 90%, rgba(120,80,30,.16), transparent 60%),
    repeating-linear-gradient(0deg, rgba(90,60,20,.025) 0 2px, transparent 2px 4px),
    linear-gradient(180deg, #f4e8c8, #ead9b0);
  box-shadow: 0 0 0 6px rgba(236,200,120,.35), 0 18px 50px rgba(20,14,8,.5), 0 2px 8px rgba(20,14,8,.3), inset 0 0 60px rgba(120,80,30,.2);
  border: 1px solid #120c07; /* [UI] parchment in a thin wooden frame */
  outline: 5px solid #3a281a; outline-offset: 0; margin-top: 5px;
  font-family: var(--serif); font-size: 15px; }
#zeitung.open { display: flex; }
#zeitung .zbar { display: flex; align-items: center; gap: 8px; padding: 8px 12px; border-bottom: 1px solid rgba(90,60,20,.25); font-size: 12px; }
#zeitung .zbar button { color: #3b2c1e; background: rgba(90,60,20,.08); border-color: rgba(90,60,20,.3); }
#zeitung .zbar button:hover { background: rgba(90,60,20,.18); }
#zeitung .zbar button:disabled { opacity: .35; cursor: default; }
#zeitung .zbar .znr { flex: 1; text-align: center; color: #6b5134; letter-spacing: .5px; }
#zeitung .zbody { overflow-y: auto; padding: 14px 26px 22px; scrollbar-width: thin; }
#zeitung .mast { text-align: center; border-bottom: 3px double #3b2c1e; padding-bottom: 6px; }
#zeitung .mast .pn { font-family: "UnifrakturMaguntia", "Old English Text MT", "Goudy Text MT", "Iowan Old Style", Georgia, serif;
  font-size: 44px; line-height: 1.05; letter-spacing: 1px; color: #22180e; }
#zeitung .mast .meta { display: flex; justify-content: space-between; font-size: 11.5px; color: #5a4630; border-top: 1px solid #3b2c1e;
  margin-top: 6px; padding-top: 3px; font-variant: small-caps; letter-spacing: .6px; }
#zeitung .headline { font-size: 25px; font-weight: 700; text-align: center; margin: 12px 0 4px; line-height: 1.15; }
#zeitung .byline { text-align: center; font-style: italic; font-size: 12px; color: #6b5134; margin-bottom: 10px; }
#zeitung .zpic { margin: 0 auto 12px; width: min(320px, 90%); text-align: center; font-size: 12px; font-style: italic; color: #5a4630; } #zeitung .zpic svg { display: block; width: 100%; } /* [Photographer] */
#zeitung .cols { columns: 2 260px; column-gap: 26px; column-rule: 1px solid rgba(59,44,30,.35); }
#zeitung article { break-inside: avoid; margin: 0 0 14px; }
#zeitung article h3 { margin: 0 0 4px; font-size: 16.5px; line-height: 1.2; border-bottom: 1px solid rgba(59,44,30,.3); padding-bottom: 3px; }
#zeitung article p { margin: 0; font-size: 13.5px; line-height: 1.5; text-align: justify; hyphens: auto; }
#zeitung article:first-child p::first-letter { float: left; font-size: 40px; line-height: .9; padding: 3px 5px 0 0; font-weight: 700; }
#zeitung article.meinung { background: rgba(90,60,20,.07); border: 1px solid rgba(90,60,20,.25); padding: 8px 10px; border-radius: 3px; }
#zeitung article.meinung h3::before { content: "${T.opinionLabel} · "; font-variant: small-caps; color: #8a3a22; font-weight: 600; }
#zeitung article.meinung p { font-style: italic; }
#zeitung .foot { text-align: center; font-size: 11px; color: #7a6446; margin-top: 8px; border-top: 1px solid rgba(59,44,30,.3); padding-top: 4px; }
#zeitung .empty { text-align: center; padding: 40px 10px; font-style: italic; color: #6b5134; }
#zeitung .x { color: #3b2c1e; }
li.haltung { list-style: none; margin: 0 0 6px; }
.hb { display: inline-block; border-radius: 999px; padding: 1px 10px; font-size: 12px; margin-right: 4px; }
.hb.sk { background: rgba(128,192,255,.22); color: #bfe0ff; border: 1px solid rgba(128,192,255,.45); }
.hb.hu { background: rgba(224,160,200,.2); color: #f2c6e0; border: 1px solid rgba(224,160,200,.45); }
.hb.ch { background: rgba(243,201,107,.2); color: #f3d68b; border: 1px solid rgba(243,201,107,.45); }
`;

const $ = (id: string) => document.getElementById(id)!;

export function initZeitung() {
  const st = document.createElement("style");
  st.textContent = CSS;
  document.head.appendChild(st);
  const btn = document.createElement("button");
  btn.id = "zeitungBtn";
  btn.title = T.btnTitle;
  btn.className = "tb"; // [UI]
  btn.innerHTML = `${ico("zeitung")}<span class="tl">${T.btnLabel}</span><span class="dot"></span>`;
  const dash = document.getElementById("dashBtn");
  if (dash?.parentElement) dash.parentElement.insertBefore(btn, dash); else document.getElementById("topbar")?.appendChild(btn);
  const panel = document.createElement("section");
  panel.id = "zeitung";
  panel.innerHTML = `<div class="zbar"><button id="zOld" title="${T.olderTitle}">${T.older}</button><span class="znr" id="zNr"></span>` +
    `<button id="zNew" title="${T.newerTitle}">${T.newer}</button><button id="zClose" class="x" title="${T.closeTitle}">${ico("close")}</button></div><div class="zbody" id="zBody"></div>`;
  document.body.appendChild(panel);
  btn.onclick = () => { panel.classList.toggle("open"); btn.classList.toggle("on", panel.classList.contains("open")); if (panel.classList.contains("open")) { idx = issues.length - 1; render(); } };
  $("zClose").onclick = () => { panel.classList.remove("open"); btn.classList.remove("on"); };
  $("zOld").onclick = () => { if (idx > 0) { idx--; render(); } };
  $("zNew").onclick = () => { if (idx < issues.length - 1) { idx++; render(); } };
  addEventListener("keydown", (e: KeyboardEvent) => { if (e.key === "Escape" && panel.classList.contains("open")) $("zClose").click(); });
}

export function setZeitung(list: ZeitungIssue[]) {
  issues = [...list].sort((a, b) => a.nr - b.nr);
  idx = issues.length - 1;
  render();
}
export function addZeitung(issue: ZeitungIssue) {
  issues.push(issue);
  if (issues.length > 20) issues.shift();
  const open = document.getElementById("zeitung")?.classList.contains("open");
  if (!open || idx === issues.length - 2) idx = issues.length - 1;
  render();
}

function render() {
  const btn = document.getElementById("zeitungBtn"), body = document.getElementById("zBody");
  if (!btn || !body) return;
  const latest = issues[issues.length - 1];
  const open = document.getElementById("zeitung")!.classList.contains("open");
  if (open && latest && idx === issues.length - 1) { seenNr = latest.nr; localStorage.setItem("thecity.zeitung.seen", String(seenNr)); }
  btn.classList.toggle("unread", !!latest && latest.nr > seenNr);
  const z = issues[idx];
  ($("zOld") as HTMLButtonElement).disabled = idx <= 0;
  ($("zNew") as HTMLButtonElement).disabled = idx >= issues.length - 1;
  if (!z) { $("zNr").textContent = ""; body.innerHTML = `<div class="empty">${T.empty}</div>`; return; }
  $("zNr").textContent = T.issueOf(idx + 1, issues.length);
  body.innerHTML =
    `<div class="mast"><div class="pn">${esc(z.paper)}</div>` +
    `<div class="meta"><span>${T.nr(z.nr)}</span><span>${T.date(z.year, z.day)}</span><span>${T.price}</span></div></div>` +
    `<div class="headline">${esc(z.title)}</div><div class="byline">${esc(T.byline(z.author))}</div>` +
    (z.pic ? `<div class="zpic">${photograph(z.pic)}${esc(z.pic.title)}</div>` : "") + // [Photographer]
    `<div class="cols">${z.articles.map((a) => `<article class="${a.kind}"><h3>${esc(a.kind === "meinung" ? a.head.replace(T.opinionPrefix, "") : a.head)}</h3><p>${esc(a.text)}</p></article>`).join("")}</div>` +
    `<div class="foot">${z.ai ? T.footAi : T.footPlain} · ${T.footTail}</div>`;
}

/** badges for the agent panel: skeptic / keeper of the old knowledge / chronicler */
export function haltungBadge(d: AgentDetail): string {
  const b: string[] = [];
  if (d.haltung === "skeptiker") b.push(`<span class="hb sk" title="${T.skepticTip}">${T.skeptic}</span>`);
  if (d.haltung === "hueter") b.push(`<span class="hb hu" title="${T.keeperTip}">${T.keeper}</span>`);
  if (d.chronist) b.push(`<span class="hb ch" title="${T.chroniclerTip}">${T.chronicler}</span>`);
  return b.length ? `<li class="haltung">${b.join("")}</li>` : "";
}
