// [Guilds] client side of server/gilden.ts: god-mode buttons, the "Guilds" tab of the overview, the guild
// section in the building panel (meeting places, the College's tower) and the memberships in the agent panel.
// Observer view: secret guilds are shown, but always marked "secret" (the village does not know about them).
import type { AgentDetail, Building, GildeView, GildenView, GodEvent } from "../shared/protocol.ts";
import { T } from "./text/gilden.ts";

export const GOD_GILDEN: { ev: GodEvent; label: string; tip: string }[] = (["gilde_gruenden", "gilde_diebe", "gilde_auftrag", "gilde_frieden", "gilde_durchbruch"] as const).map((ev) => ({ ev, ...T.god[ev] }));

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const COL: Record<GildeView["kind"], string> = { handwerk: "#d0a060", haendler: "#e0c070", diebe: "#9a8aa8", nachtwache: "#7aa0d0", witwen: "#b05050", kollegium: "#90b8e0" };
const SYM: Record<GildeView["kind"], string> = { handwerk: "⚒", haendler: "⚖", diebe: "☾", nachtwache: "☼", witwen: "✝", kollegium: "✶" };

let styled = false;
function style() {
  if (styled) return;
  styled = true;
  const st = document.createElement("style");
  st.textContent = `
#dashboard:not([data-tab="gilden"]) #dashGilden { display: none !important; }
#dashGilden { margin: 0 !important; padding: 12px 20px 8px; font: 400 13px/1.45 var(--sans) !important; overflow-y: auto; min-height: 0; }
#dashGilden .gcards { display: grid; grid-template-columns: repeat(auto-fill, minmax(270px, 1fr)); gap: 10px; margin-top: 8px; }
.gcard { border-radius: 8px; padding: 8px 10px; background: rgba(255,236,190,.05); border: 1px solid rgba(236,200,120,.18); }
.gcard.secret { background: rgba(120,100,140,.10); border-style: dashed; }
.gcard.gone { opacity: .55; }
.gcard .gh { display: flex; align-items: baseline; gap: 6px; font: 600 14px/1.3 var(--serif); }
.gcard .gs { font-size: 15px; }
.gtag { display: inline-block; padding: 0 6px; border-radius: 8px; font: 600 10.5px/1.6 var(--sans); letter-spacing: .03em; text-transform: uppercase; }
.gtag.geheim { background: #4a3a58; color: #e8dcf4; }
.gtag.auf { background: #7a3030; color: #ffe4e0; }
.gcard .gg { display: grid; grid-template-columns: max-content 1fr; gap: 1px 10px; margin-top: 4px; font-size: 12px; }
.gcard .gg .k { color: var(--dim); }
.gcard ul { list-style: none; margin: 4px 0 0; padding: 0; font-size: 11.5px; }
.gcard li { margin: 1px 0; }
.gcard li .dim { margin-right: 4px; }
.gcard a { cursor: pointer; text-decoration: underline dotted; }
.grel { margin-top: 10px; font-size: 12px; }
.grel span { display: inline-block; margin: 2px 8px 2px 0; padding: 1px 7px; border-radius: 8px; background: rgba(255,255,255,.06); }
.grel span.plus { color: #a8e08a; } .grel span.minus { color: #f0a090; }
.gkoll { margin-top: 10px; padding: 8px 10px; border-radius: 8px; background: rgba(140,180,230,.07); border: 1px solid rgba(140,180,230,.2); font-size: 12px; }
.gkoll h5 { margin: 6px 0 2px; font: 600 11.5px var(--sans); color: var(--dim); text-transform: uppercase; letter-spacing: .04em; }
.gbar { height: 6px; border-radius: 3px; background: rgba(0,0,0,.35); overflow: hidden; margin: 3px 0; }
.gbar span { display: block; height: 100%; background: #90b8e0; }
#pGilde { margin: 4px 0 2px; }
#pGilde:empty { display: none; }
#pGilde .gb { display: inline-block; margin: 2px 4px 0 0; padding: 2px 8px; border-radius: 10px; font-size: 11px; font-weight: 600; color: #1a1410; }
#pGilde .gb.secret { outline: 1.5px dashed #e8dcf4; outline-offset: 1px; }
#pGilde .gb .gtag { margin-left: 4px; font-size: 9.5px; }
#bGilde { margin: 8px 0; padding: 8px 10px; border-radius: 8px; background: rgba(255,236,190,.05); border: 1px solid rgba(236,200,120,.18); font: 400 12.5px/1.45 var(--sans); }
#bGilde:empty { display: none; }
#bGilde .dd { font-weight: 600; margin-bottom: 4px; }
#bGilde h4 { margin: 8px 0 2px; font: 600 12px var(--sans); color: var(--dim); text-transform: uppercase; letter-spacing: .04em; }
`;
  document.head.appendChild(st);
}

const rufWord = (v: number) => T.rufWords[v > 0.4 ? 0 : v > 0.1 ? 1 : v < -0.4 ? 2 : v < -0.1 ? 3 : 4]!;
function tags(g: GildeView) {
  return (g.secret ? ` <span class="gtag geheim" title="${T.secretTitle}">${T.secretTag}</span>` : "") +
    (g.exposed ? ` <span class="gtag auf" title="${T.exposedTitle}">${T.exposedTag}</span>` : "");
}
function card(g: GildeView) {
  return `<div class="gcard${g.secret ? " secret" : ""}${g.dissolved ? " gone" : ""}">` +
    `<div class="gh"><span class="gs" style="color:${COL[g.kind]}">${SYM[g.kind]}</span>${esc(g.name)}${tags(g)}</div>` +
    `<div class="gg">` +
    `<span class="k">${esc(g.title)}</span><span>${g.masterId ? `<a data-agent="${g.masterId}">${esc(g.master ?? "")}</a>` : "–"}</span>` +
    `<span class="k">${T.members}</span><span>${g.members}${g.memberNames.length ? `: ${g.memberNames.filter((m) => m.id !== g.masterId).slice(0, 8).map((m) => `<a data-agent="${m.id}">${esc(m.name.split(" ")[0]!)}</a>`).join(", ")}${g.members > 9 ? " …" : ""}` : ""}</span>` +
    `<span class="k">${T.treasury}</span><span>${T.coins(g.kasse)}</span>` +
    `<span class="k">${T.repute}</span><span>${g.secret ? T.unknown : `${rufWord(g.ruf)} (${g.ruf.toFixed(2)})`}</span>` +
    `<span class="k">${T.meetingPlace}</span><span>${esc(g.place)}</span>` +
    `<span class="k">${T.founded}</span><span>${esc(g.founded)}${g.dissolved ? ` · ${esc(g.dissolved)}` : ""}</span>` +
    (g.note ? `<span class="k">${T.situation}</span><span>${esc(g.note)}</span>` : "") +
    `</div>` +
    (g.events.length ? `<ul>${g.events.slice(0, 4).map((e) => `<li><span class="dim">${esc(e.when)}</span>${esc(e.text)}</li>`).join("")}</ul>` : "") +
    `</div>`;
}
function kollegHtml(v: GildenView) {
  const k = v.kollegium;
  if (!k) return "";
  return `<div class="gkoll"><b>${T.collegeHead}</b>${k.banned ? ` <span class="gtag auf">${T.spellBan}</span>` : ""}` +
    (k.bau ? `<h5>${T.towerBuild(Math.round(k.bau.progress * 100))}</h5><div class="gbar"><span style="width:${Math.round(k.bau.progress * 100)}%"></span></div><div class="dim">${k.bau.mat.map((m) => `${esc(m.good)} ${m.got}/${m.need}`).join(" · ")}${k.bau.wait ? ` – ${esc(k.bau.wait)}` : ""}</div>` : "") +
    `<h5>${T.inBook(k.book.length)}</h5><div>${k.book.length ? k.book.map(esc).join(" · ") : `<span class="dim">${T.empty}</span>`}</div>` +
    `<h5>${T.refuted(k.debunked.length)}</h5><div>${k.debunked.length ? k.debunked.map(esc).join(" · ") : `<span class="dim">${T.nothingYet}</span>`}</div>` +
    `<h5>${T.spells}</h5><div>${k.spells.map((s) => s.known ? T.spellKnown(esc(s.name), esc(s.rule ?? "?")) : T.spellUnknown(esc(s.name), s.tries)).join("<br>")}</div></div>`;
}

/** tab "Guilds" in the overview */
export function drawGilden(dash: HTMLElement, v: GildenView | undefined, onAgent?: (id: string) => void) {
  let box = dash.querySelector<HTMLElement>("#dashGilden");
  if (!v) { if (box) box.style.display = "none"; return; }
  style();
  if (!box) {
    box = document.createElement("div");
    box.id = "dashGilden";
    dash.insertBefore(box, dash.querySelector("#dashFoot"));
    box.addEventListener("click", (e) => { const a = (e.target as HTMLElement).closest("[data-agent]") as HTMLElement | null; if (a?.dataset.agent) onAgent?.(a.dataset.agent); });
  }
  box.style.display = "";
  if (box.matches(":hover") && performance.now() - lastDash < 4000) return; // let clicks land
  const th = v.thefts.map((t) => T.theft(t.year, t.n, t.org)).join(" · ");
  const html = `<div class="dd">${T.dashHead} <span class="dim">${T.dashHeadNote}</span></div>` +
    `<div class="dim">${T.thefts(th, v.murders)}</div>` +
    `<div class="gcards">${v.guilds.map(card).join("")}</div>` +
    (v.relations.length ? `<div class="grel">${v.relations.map((r) => `<span class="${r.v > 0 ? "plus" : "minus"}">${esc(r.a)} – ${esc(r.b)}: ${esc(r.label)}</span>`).join("")}</div>` : "") +
    kollegHtml(v);
  if (html === lastHtml) return; // only touch the DOM when something changed (keeps links clickable)
  lastHtml = html; lastDash = performance.now();
  box.innerHTML = html;
}
let lastDash = 0, lastHtml = "";

/** guild section in the building panel (meeting places + the tower) */
export function updateGildenPanel(b: Building, v: GildenView | undefined) {
  let el = document.getElementById("bGilde");
  const here = v?.guilds.filter((g) => g.placeId === b.id && !g.dissolved) ?? [];
  if (!here.length && b.kind !== "kollegium") { if (el) el.innerHTML = ""; return; }
  style();
  if (!el) {
    const anchor = document.getElementById("bHouse");
    if (!anchor?.parentElement) return;
    el = document.createElement("div");
    el.id = "bGilde";
    anchor.parentElement.insertBefore(el, anchor);
  }
  if (!v) { el.innerHTML = ""; return; }
  el.innerHTML = here.map((g) => `<div class="dd" style="color:${COL[g.kind]}">${SYM[g.kind]} ${esc(g.place)}: ${esc(g.name)}${tags(g)}</div>` +
    `<div>${T.panelLine(esc(g.title), esc(g.master ?? "–"), g.members, g.kasse)}</div>` +
    (g.secret ? `<div class="dim">${T.villageUnaware}</div>` : "") +
    (g.events[0] ? `<div class="dim">${esc(g.events[0].when)}: ${esc(g.events[0].text)}</div>` : "")).join("") +
    (b.kind === "kollegium" ? kollegHtml(v) : "");
}

/** memberships in the agent panel */
export function renderGilden(d: AgentDetail) {
  style();
  let el = document.getElementById("pGilde");
  if (!el) {
    const fig = document.getElementById("pFigur") ?? document.getElementById("pNow");
    if (!fig) return;
    el = document.createElement("section");
    el.id = "pGilde";
    fig.insertAdjacentElement("afterend", el);
  }
  const gs = d.gilden ?? [];
  el.innerHTML = gs.map((g) => {
    const col = COL[g.kind as GildeView["kind"]] ?? "#c0a060";
    return `<span class="gb${g.secret ? " secret" : ""}" style="background:${col}" title="${T.memberTitle(!!g.secret, g.since ? esc(g.since) : undefined)}">${SYM[g.kind as GildeView["kind"]] ?? ""} ${esc(g.name)}${g.title ? ` · ${esc(g.title)}` : ""}${g.secret ? ` <span class="gtag geheim">${T.secretTag}</span>` : ""}${g.exposed ? ` <span class="gtag auf">${T.exposedTag}</span>` : ""}</span>`;
  }).join("");
}
