// [Money] client side of server/geld.ts: tab "Kasse" of the overview (income/expenses, upkeep & condition of buildings,
// liege lord & interest, festivals & endowments, household goods), the goods line in the agent panel and in the house panel, god buttons.
import type { AgentDetail, Building, GeldView, GodEvent } from "../shared/protocol.ts";
import { LANG, LOCALE } from "../shared/i18n.ts";
import { T } from "./text/geld.ts";

export const GOD_GELD: { ev: GodEvent; label: string; tip: string }[] = (["geld_zins", "geld_erlass", "geld_schaden", "geld_reparatur", "geld_fest", "geld_ausbau"] as const).map((ev) => ({ ev, ...T.god[ev] }));

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const fmt = (n: number) => Math.round(n).toLocaleString(LOCALE[LANG]);

let styled = false;
function style() {
  if (styled) return;
  styled = true;
  const st = document.createElement("style");
  st.textContent = `
#dashboard:not([data-tab="kasse"]) #dashGeld { display: none !important; }
#dashGeld { margin: 0 !important; padding: 12px 20px 8px; font: 400 13px/1.45 var(--sans) !important; overflow-y: auto; min-height: 0; }
#dashGeld .ghead { display: flex; align-items: baseline; gap: 14px; flex-wrap: wrap; }
#dashGeld .big { font: 600 18px/1.3 var(--serif); color: #f0d890; }
#dashGeld .gcols { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 10px; margin-top: 8px; }
#dashGeld .gcard { border-radius: 8px; padding: 8px 10px; background: rgba(255,236,190,.05); border: 1px solid rgba(236,200,120,.18); font-size: 12px; }
#dashGeld .gcard h5 { margin: 0 0 4px; font: 600 12px var(--sans); color: var(--dim); text-transform: uppercase; letter-spacing: .04em; }
#dashGeld table { width: 100%; border-collapse: collapse; }
#dashGeld td { padding: 1px 0; } #dashGeld td.n { text-align: right; font-variant-numeric: tabular-nums; }
#dashGeld tr.sum td { border-top: 1px solid rgba(236,200,120,.25); font-weight: 600; }
#dashGeld .bar { height: 6px; border-radius: 3px; background: rgba(0,0,0,.35); overflow: hidden; margin: 1px 0 4px; }
#dashGeld .bar span { display: block; height: 100%; }
#dashGeld .warn { color: #e8907a; } #dashGeld .ok { color: #a8e08a; }
#dashGeld a { cursor: pointer; text-decoration: underline dotted; }
#pGeld { margin: 4px 0 2px; font-size: 12px; line-height: 1.4; }
#pGeld:empty, #bGeld:empty { display: none; }
#pGeld .gb, #bGeld .gb { display: inline-block; margin: 2px 4px 0 0; padding: 2px 8px; border-radius: 10px; font-size: 11px; font-weight: 600; color: #1a1410; background: #d8b8e0; }
#bGeld { margin: 6px 0; font-size: 12px; }
`;
  document.head.appendChild(st);
}

function book(rows: { k: string; v: number }[], sign: string) {
  const sum = rows.reduce((n, r) => n + r.v, 0);
  return `<table>${rows.map((r) => `<tr><td>${esc(r.k)}</td><td class="n">${sign}${fmt(r.v)}</td></tr>`).join("")}<tr class="sum"><td>${T.sum}</td><td class="n">${sign}${fmt(sum)}</td></tr></table>`;
}
const condCol = (c: number) => (c >= 0.7 ? "#8fd08a" : c >= 0.4 ? "#e8c860" : "#e07a6a");
const dayTxt = (d: number) => T.dayTxt(Math.floor(d / 360) + 1, (d % 360) + 1);
let lastHtml = "", lastDash = 0;

/** tab "Kasse" in the overview */
export function drawGeld(dash: HTMLElement, v: GeldView | undefined, onAgent?: (id: string) => void) {
  let box = dash.querySelector<HTMLElement>("#dashGeld");
  if (!v) { if (box) box.style.display = "none"; return; }
  style();
  if (!box) {
    box = document.createElement("div");
    box.id = "dashGeld";
    dash.insertBefore(box, dash.querySelector("#dashFoot"));
    box.addEventListener("click", (e) => { const a = (e.target as HTMLElement).closest("[data-agent]") as HTMLElement | null; if (a?.dataset.agent) onAgent?.(a.dataset.agent); });
  }
  box.style.display = "";
  if (box.matches(":hover") && performance.now() - lastDash < 4000) return;
  const L = v.lord;
  const rich = v.kasse / Math.max(1, v.ruecklage);
  const richIdx = rich >= 2.2 ? 0 : rich >= 1.3 ? 1 : rich >= 0.6 ? 2 : 3;
  const favIdx = L.favour >= 0.4 ? 0 : L.favour >= 0 ? 1 : L.favour > -0.4 ? 2 : 3;
  const c = T.coin;
  const html =
    `<div class="ghead"><span class="big">${T.treasury(fmt(v.kasse))}</span><span class="dim">${T.head(fmt(v.ruecklage), T.richWords[richIdx]!, fmt(v.unterhaltJahr))}</span></div>` +
    `<div class="gcols">` +
    `<div class="gcard"><h5>${T.incomeHead}</h5>${book(v.year.ein, "+")}<div class="dim" style="margin-top:3px">${T.lastYear} +${fmt(v.lastYear.ein.reduce((n, r) => n + r.v, 0))}</div></div>` +
    `<div class="gcard"><h5>${T.expenseHead}</h5>${book(v.year.aus, "−")}<div class="dim" style="margin-top:3px">${T.lastYear} −${fmt(v.lastYear.aus.reduce((n, r) => n + r.v, 0))}</div></div>` +
    `<div class="gcard"><h5>${T.lordHead(esc(L.name))}</h5>` +
    `<div>${T.favour(`<b class="${L.favour >= 0 ? "ok" : "warn"}">${T.favourWords[favIdx]}</b>`, L.favour.toFixed(2), L.streak, L.refusals)}</div>` +
    (L.due ? `<div class="warn">${T.due(fmt(L.due.amount), esc(L.due.reason), T.dueStages[Math.min(2, L.due.stage)]!, dayTxt(L.due.deadline))}</div>` : `<div>${T.nextInterest(dayTxt(L.nextDay))}</div>`) +
    (L.soldiers ? `<div class="warn">${T.soldiers(L.soldiers)}</div>` : "") +
    (L.envoy ? `<div>${T.envoy(`<a data-agent="${L.envoy}">●</a>`)}</div>` : "") +
    (L.privileges.length ? `<div class="ok">${T.privileges}${esc(L.privileges.join(", "))}</div>` : "") +
    (L.history.length ? `<table style="margin-top:3px">${L.history.map((h) => `<tr><td class="dim">${T.histYear(h.y)}</td><td class="n">${fmt(h.paid)} ${c}</td><td class="dim">&nbsp;${esc(T.how[h.how] ?? h.how)}</td></tr>`).join("")}</table>` : "") + `</div>` +
    `<div class="gcard"><h5>${T.upkeepHead}</h5>` +
    (v.anlagen.length ? v.anlagen.slice(0, 9).map((a) => `<div>${esc(a.name)}${a.lvl > 1 ? ` <span class="dim">${T.lvlTag(a.lvl)}</span>` : ""}${a.bau !== undefined ? ` 🏗 ${Math.round(a.bau * 100)} %` : ""} <span class="dim">${T.perYear(fmt(a.jahr))}${a.rep ? T.repair(fmt(a.rep)) : ""}</span></div><div class="bar"><span style="width:${Math.round(a.cond * 100)}%;background:${condCol(a.cond)}"></span></div>`).join("") + (v.anlagen.length > 9 ? `<div class="dim">${T.moreGood(v.anlagen.length - 9)}</div>` : "") : `<div class="dim">${T.noBuildings}</div>`) + `</div>` +
    `<div class="gcard"><h5>${T.festHead}</h5>` +
    (v.plan ? `<div><b>${T.planned}</b> ${esc(v.plan.name)} (${dayTxt(v.plan.day)})</div>` : "") +
    (v.feste.length ? `<table>${v.feste.map((f) => `<tr><td>${esc(f.name)}</td><td class="dim">${dayTxt(f.day)}</td><td class="n">${fmt(f.cost)} ${c}</td></tr>`).join("")}</table>` : `<div class="dim">${T.noFeste}</div>`) +
    (v.stiftungen.length ? `<div style="margin-top:4px">${T.endowed}${v.stiftungen.map((s) => esc(s.name)).join(" · ")}</div>` : "") +
    (v.armenFonds > 0 ? `<div class="dim">${T.poorFund(fmt(v.armenFonds))}</div>` : "") + `</div>` +
    `<div class="gcard"><h5>${T.goodsHead}</h5>` +
    `<div>${T.consumed(fmt(v.konsumJahr), fmt(v.abfluss), Math.round(v.knapp * 100))}</div>` +
    `<table style="margin-top:3px">${v.konsum.map((k) => `<tr><td>${esc(k.name)}</td><td class="n">${fmt(k.year)} ${c}</td><td class="n dim">${T.lastShort(fmt(k.last))}</td><td class="n dim">${k.preis.toFixed(2)} ${c}</td></tr>`).join("")}</table>` +
    (v.kraemer ? `<div style="margin-top:3px">${T.shopkeeper(`<a data-agent="${v.kraemer.id}">${esc(v.kraemer.name)}</a>`, fmt(v.kraemer.stock))}</div>` : `<div class="dim">${T.noShopkeeper}</div>`) +
    (v.gewohnheiten.length ? `<div class="dim">${T.habits}${v.gewohnheiten.map((g) => `${esc(g.name)} ${g.n}`).join(", ")}</div>` : "") + `</div>` +
    `</div>`;
  if (html === lastHtml) return;
  lastHtml = html; lastDash = performance.now();
  box.innerHTML = html;
}

/** goods, likings and habits in the agent panel */
export function renderGeld(d: AgentDetail) {
  style();
  let el = document.getElementById("pGeld");
  if (!el) {
    const anchor = document.getElementById("pEntw") ?? document.getElementById("pGilde") ?? document.getElementById("pNow");
    if (!anchor) return;
    el = document.createElement("section");
    el.id = "pGeld";
    anchor.insertAdjacentElement("afterend", el);
  }
  const g = d.geld;
  el.innerHTML = g ? [
    g.gast ? `<span class="gb">⚜ ${esc(g.gast)}</span>` : "",
    g.haus ? `<div><span class="dim">${T.inHouse}</span> ${esc(g.haus)}</div>` : "",
    g.vorlieben ? `<div><span class="dim">${T.likes}</span> ${esc(g.vorlieben)}</div>` : "",
    g.gewohnheit ? `<div><span class="dim">${T.habit}</span> ${esc(g.gewohnheit)}</div>` : "",
    g.besitz ? `<div><span class="dim">${T.owns}</span> ${esc(g.besitz)}</div>` : "",
  ].join("") : "";
}

/** household goods in the building panel of a house */
export function updateGeldPanel(b: Building, v: GeldView | undefined) {
  style();
  let el = document.getElementById("bGeld");
  if (!el) {
    const anchor = document.getElementById("bHouse");
    if (!anchor) return;
    el = document.createElement("div");
    el.id = "bGeld";
    anchor.insertAdjacentElement("afterend", el);
  }
  const t = v?.haus[b.id];
  const an = v?.anlagen.find((a) => b.id === `bEntw_${a.id}`);
  el.innerHTML = t ? `<span class="dim">${T.householdStores}</span> ${esc(t)}` : an ? `<span class="dim">${T.condition}</span> <b style="color:${condCol(an.cond)}">${Math.round(an.cond * 100)} %</b>${an.lvl > 1 ? ` · <span class="dim">${T.lvlTag(an.lvl)}</span>` : ""} <span class="dim">${T.upkeepLine(fmt(an.jahr), an.rep ? fmt(an.rep) : undefined)}</span>` : "";
}
