// [Being] client side of server/wesen.ts: god-mode buttons, the "The Being" box in the overview and the
// altar section in the building panel (tier, might, construction, wishes in the pot, miracles, oracle words).
import type { Building, GodEvent, WesenView } from "../shared/protocol.ts";
import { T } from "./text/wesen.ts";

export const GOD_WESEN: { ev: GodEvent; label: string; tip: string }[] = (["wesen_staerken", "wesen_schwaechen", "wesen_erwecken"] as const).map((ev) => ({ ev, ...T.god[ev] }));

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const GOLD = "#f2dc8a", RED = "#d0605a";

let styled = false;
function style() {
  if (styled) return;
  styled = true;
  const st = document.createElement("style");
  st.textContent = `
#dashboard:not([data-tab="wesen"]) #dashWesen { display: none !important; }
#dashWesen { margin: 0 !important; padding: 14px 20px 8px; font: 400 14px/1.45 var(--serif) !important; min-height: 0; }
#dashWesen .dd, #bWesen .dd { font-weight: 600; margin-bottom: 6px; }
#dashWesen .dgrid, #bWesen .dgrid { display: grid; grid-template-columns: max-content 1fr; gap: 3px 12px; margin-top: 6px; font: 400 12.5px/1.45 var(--sans); }
#dashWesen .k, #bWesen .k { color: var(--dim); }
.wmacht { position: relative; height: 10px; border-radius: 5px; background: rgba(0,0,0,.35); box-shadow: inset 0 1px 2px rgba(0,0,0,.5); overflow: hidden; margin: 6px 0 4px; }
.wmacht span { display: block; height: 100%; background: linear-gradient(90deg, #8a6a30, ${GOLD}); box-shadow: 0 0 8px ${GOLD}88; }
.wwords { font-style: italic; font-size: 14px; line-height: 1.4; margin: 6px 0 2px; color: #f4ead0; }
.wwords .dim { font-style: normal; font-size: 11.5px; }
.wlist { list-style: none; margin: 4px 0 0; padding: 0; font: 400 12.5px/1.4 var(--sans); }
.wlist li { margin: 2px 0; padding-left: 12px; position: relative; }
.wlist li::before { content: ""; position: absolute; left: 0; top: 6px; width: 6px; height: 6px; border-radius: 50%; background: ${GOLD}; }
.wlist li.dark::before { background: ${RED}; }
.wlist li.great { font-weight: 600; }
#bWesen { margin: 8px 0; padding: 8px 10px; border-radius: 8px; background: rgba(255,236,190,.05); border: 1px solid rgba(236,200,120,.18); font: 400 12.5px/1.45 var(--sans); }
#bWesen:empty { display: none; }
#bWesen h4 { margin: 8px 0 2px; font: 600 12px var(--sans); color: var(--dim); text-transform: uppercase; letter-spacing: .04em; }
#bWesen .bar { height: 6px; border-radius: 3px; background: rgba(0,0,0,.35); overflow: hidden; margin: 3px 0; }
#bWesen .bar span { display: block; height: 100%; background: #c8a060; }
`;
  document.head.appendChild(st);
}

const pct = (v: number) => Math.round(Math.max(0, Math.min(1, v / 2)) * 100);
const machtWord = (m: number) => T.machtWords[m > 1.4 ? 0 : m > 0.9 ? 1 : m > 0.5 ? 2 : m > 0.2 ? 3 : 4]!;

/** box in the overview (tab "The Being") */
export function drawWesen(dash: HTMLElement, v: WesenView | undefined) {
  let box = dash.querySelector<HTMLElement>("#dashWesen");
  if (!v) { if (box) box.style.display = "none"; return; }
  style();
  if (!box) {
    box = document.createElement("div");
    box.id = "dashWesen";
    dash.insertBefore(box, dash.querySelector("#dashFoot"));
  }
  box.style.display = "";
  const last = v.miracles[0];
  box.innerHTML = `<div class="dd">${T.dashHead} <span class="dim">${T.dashHeadNote}</span></div>` +
    `<div class="wmacht" title="${T.mightTitle(v.macht.toFixed(2))}"><span style="width:${pct(v.macht)}%"></span></div>` +
    `<div class="dgrid">` +
    `<span class="k">${T.state}</span><span>${(T.phase[v.phase] ?? v.phase)}${v.stufeName ? ` · ${v.ruine ? T.ruin : esc(v.stufeName)}` : ""}</span>` +
    `<span class="k">${T.might}</span><span>${v.macht.toFixed(2)} – ${machtWord(v.macht)}</span>` +
    `<span class="k">${T.believers}</span><span>${T.believersDash(v.believers, v.churchgoers)}</span>` +
    `<span class="k">${T.wonders}</span><span>${T.wondersLine(v.wonders, v.greatWonders)}</span>` +
    (last ? `<span class="k">${T.last}</span><span>${esc(last.when)}: ${esc(last.text)}</span>` : "") +
    (v.wishes[0] ? `<span class="k">${T.topWish}</span><span>${esc(v.wishes[0].text)} <span class="dim">(${v.wishes[0].by.map(esc).join(", ")})</span></span>` : "") +
    `</div>` +
    (v.oracle ? `<div class="wwords">${T.oracleDash(esc(v.oracle.words), esc(v.oracle.who), esc(v.oracle.when))}</div>` : "");
}

/** section in the building panel of the altar */
export function updateWesenPanel(b: Building, v: WesenView | undefined) {
  let el = document.getElementById("bWesen");
  if (b.kind !== "altar") { if (el) el.innerHTML = ""; return; }
  style();
  if (!el) {
    const anchor = document.getElementById("bHouse");
    if (!anchor?.parentElement) return;
    el = document.createElement("div");
    el.id = "bWesen";
    anchor.parentElement.insertBefore(el, anchor);
  }
  if (!v) { el.innerHTML = `<div class="dim">${T.quiet}</div>`; return; }
  const bau = v.bau;
  el.innerHTML = `<div class="dd">${v.ruine ? T.ruinHead : T.siteOf(v.stufeName ? esc(v.stufeName) : undefined)}</div>` +
    `<div class="wmacht" title="${T.mightTitle(v.macht.toFixed(2))}"><span style="width:${pct(v.macht)}%"></span></div>` +
    `<div class="dgrid"><span class="k">${T.tier}</span><span>${v.stufe ? T.tierOf(v.stufe) : T.underConstruction}</span>` +
    `<span class="k">${T.might}</span><span>${v.macht.toFixed(2)} – ${machtWord(v.macht)}</span>` +
    `<span class="k">${T.believers}</span><span>${T.believersPanel(v.believers, v.churchgoers)}</span></div>` +
    (bau ? `<h4>${T.buildHead(esc(bau.ziel), Math.round(bau.progress * 100))}</h4><div class="bar"><span style="width:${Math.round(bau.progress * 100)}%"></span></div>` +
      `<div class="dim">${bau.mat.map((m) => `${esc(m.good)} ${m.got}/${m.need}`).join(" · ")}${bau.wait ? ` – ${esc(bau.wait)}` : ""}</div>` : "") +
    `<h4>${T.wishPot}</h4>` +
    (v.wishes.length ? `<ul class="wlist">${v.wishes.map((w) => `<li class="${w.dark ? "dark" : ""}">${esc(w.text)} <span class="dim">· ${w.weight.toFixed(1)} · ${w.by.map(esc).join(", ")}</span></li>`).join("")}</ul>` : `<div class="dim">${T.noWishes}</div>`) +
    `<h4>${T.wondersHead}</h4>` +
    (v.miracles.length ? `<ul class="wlist">${v.miracles.map((m) => `<li class="${m.good ? "" : "dark"}${m.great ? " great" : ""}"><span class="dim">${esc(m.when)}${m.great ? T.great : ""}</span> ${esc(m.text)}</li>`).join("")}</ul>` : `<div class="dim">${T.noWonders}</div>`) +
    `<h4>${T.lastWords}</h4>` +
    (v.oracle ? `<div class="wwords">${T.oraclePanel(esc(v.oracle.words), esc(v.oracle.who), v.oracle.wish ? esc(v.oracle.wish) : undefined, esc(v.oracle.when))}</div>` : `<div class="dim">${T.notSpoken}</div>`);
}
