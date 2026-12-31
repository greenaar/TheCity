// [Development] client side of server/entwicklung.ts: god buttons, tab "Development" of the overview
// (era, knowledge tree, major projects, apprentices, strangers & trade, town) and the badge in the agent panel.
// [Visuals2] project names carry data-entwgo=<project id>: a click flies the camera there (main3d.ts, initEntwNav)
import type { AgentDetail, EntwView, GodEvent } from "../shared/protocol.ts";
import { T } from "./text/entwicklung.ts";

export const GOD_ENTW: { ev: GodEvent; label: string; tip: string }[] = (["entw_karawane", "entw_entdeckung", "entw_projekt", "entw_stadtrecht"] as const).map((ev) => ({ ev, ...T.god[ev] }));

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const ST_COL: Record<string, string> = { bekannt: "#a8e08a", vergessen: "#c0a070", vermutet: "#e0c070", offen: "#9ab8d8", gesperrt: "#6a6258" };

let styled = false;
function style() {
  if (styled) return;
  styled = true;
  const st = document.createElement("style");
  st.textContent = `
#dashboard:not([data-tab="entw"]) #dashEntw { display: none !important; }
#dashEntw { margin: 0 !important; padding: 12px 20px 8px; font: 400 13px/1.45 var(--sans) !important; overflow-y: auto; min-height: 0; }
#dashEntw .ehead { display: flex; align-items: baseline; gap: 12px; flex-wrap: wrap; }
#dashEntw .era { font: 600 17px/1.3 var(--serif); color: #f0d890; }
#dashEntw .ecols { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 10px; margin-top: 8px; }
#dashEntw .ecard { border-radius: 8px; padding: 8px 10px; background: rgba(255,236,190,.05); border: 1px solid rgba(236,200,120,.18); font-size: 12px; }
#dashEntw .ecard h5 { margin: 0 0 4px; font: 600 12px var(--sans); color: var(--dim); text-transform: uppercase; letter-spacing: .04em; }
#dashEntw .ebar { height: 6px; border-radius: 3px; background: rgba(0,0,0,.35); overflow: hidden; margin: 2px 0 5px; }
#dashEntw .ebar span { display: block; height: 100%; background: #e0b860; }
#dashEntw .tiers { display: grid; grid-template-columns: repeat(6, minmax(120px, 1fr)); gap: 6px; margin-top: 8px; }
#dashEntw .tier h6 { margin: 0 0 3px; font: 600 11px var(--sans); color: var(--dim); }
#dashEntw .law { display: block; margin: 0 0 3px; padding: 2px 6px; border-radius: 6px; font-size: 11px; line-height: 1.3; border-left: 3px solid; background: rgba(255,255,255,.04); }
#dashEntw .law.gesperrt { opacity: .45; }
#dashEntw .law .h { color: #f0d890; }
#dashEntw ul { list-style: none; margin: 0; padding: 0; }
#dashEntw li { margin: 1px 0; }
#dashEntw a { cursor: pointer; text-decoration: underline dotted; }
#dashEntw .lev span { display: inline-block; margin: 2px 6px 2px 0; padding: 1px 7px; border-radius: 8px; background: rgba(255,255,255,.06); }
#pEntw { margin: 4px 0 2px; }
#pEntw:empty { display: none; }
#pEntw .eb { display: inline-block; margin: 2px 4px 0 0; padding: 2px 8px; border-radius: 10px; font-size: 11px; font-weight: 600; color: #1a1410; background: #d8c080; }
#pEntw .eb.amt { background: #e0b050; } #pEntw .eb.gast { background: #a0c0e0; } #pEntw .eb.lehr { background: #b8d890; }
`;
  document.head.appendChild(st);
}

const pct = (x: number) => `${Math.round(x * 100)} %`;
let lastHtml = "", lastDash = 0;

/** tab "Development" in the overview */
export function drawEntw(dash: HTMLElement, v: EntwView | undefined, onAgent?: (id: string) => void) {
  let box = dash.querySelector<HTMLElement>("#dashEntw");
  if (!v) { if (box) box.style.display = "none"; return; }
  style();
  if (!box) {
    box = document.createElement("div");
    box.id = "dashEntw";
    dash.insertBefore(box, dash.querySelector("#dashFoot"));
    box.addEventListener("click", (e) => { const a = (e.target as HTMLElement).closest("[data-agent]") as HTMLElement | null; if (a?.dataset.agent) onAgent?.(a.dataset.agent); });
  }
  box.style.display = "";
  if (box.matches(":hover") && performance.now() - lastDash < 4000) return;
  const tiers: string[] = [];
  for (let t = 1; t <= 6; t++) {
    const laws = v.tree.filter((h) => h.tier === t);
    if (!laws.length) continue;
    tiers.push(`<div class="tier"><h6>${T.tier(t)}</h6>${laws.map((h) => `<span class="law ${h.state}" style="border-color:${ST_COL[h.state]}" title="${esc(T.lawTitle(T.state[h.state] ?? h.state, h.req, h.unlock))}">${h.hint ? `<span class="h" title="${T.hintTitle}">✦ </span>` : ""}${esc(h.short)}</span>`).join("")}</div>`);
  }
  const nx = v.next;
  const vis = v.visit;
  const st = v.stadt;
  const c = T.coinShort;
  const html =
    `<div class="ehead"><span class="era">${esc(v.eraName)}</span><span class="dim">${esc(v.eraDesc)}</span></div>` +
    `<div class="dim">${T.lawsLine(v.laws, v.lawsTotal, v.thisYear, v.lastYear)}${nx ? T.nextEra(esc(nx.name), nx.laws, nx.key.length ? esc(nx.key.join(", ")) : "", !!nx.stadt) : ""}</div>` +
    (v.levers.length ? `<div class="lev">${v.levers.map((l) => `<span>${esc(l.name)} ${l.pct > 0 ? "+" : ""}${l.pct} %</span>`).join("")}</div>` : "") +
    `<div class="ecols">` +
    `<div class="ecard"><h5>${T.projectsHead}</h5>` +
    (v.projects.length ? v.projects.map((p) => `<div><a data-entwgo="${p.id}" title="${T.flyTo}"><b>${esc(p.name)}</b></a> ${pct(p.progress)}</div><div class="ebar"><span style="width:${pct(p.progress)}"></span></div>${p.missing.length ? `<div class="dim">${T.missing(esc(p.missing.join(", ")))}</div>` : ""}`).join("") : `<div class="dim">${T.nothingBuilding}</div>`) +
    (v.built.length ? `<div style="margin-top:4px">${T.built}${v.built.map((b) => `<a data-entwgo="${b.id}" title="${T.flyTo}">${esc(b.name)}</a>` + (b.n > 1 ? ` ×${b.n}` : "")).join(" · ")}</div>` : "") +
    (v.possible.length ? `<div class="dim" style="margin-top:4px">${T.possible}${v.possible.map((p) => `${esc(p.name)} (${p.taler} ${c})`).join(" · ")}</div>` : "") +
    (v.locked?.length ? `<div class="dim" style="margin-top:4px">${T.locked}</div>${v.locked.map((p) => `<div class="dim">· ${T.lockedNeeds(esc(p.name), esc(p.needs.join(" + ")))}</div>`).join("")}` : "") +
    (v.roads ? `<div style="margin-top:4px">${T.roads(v.roads.grade, v.roads.pct, v.roads.muddy)}</div>` : "") +
    (v.forest ? `<div>${T.forest(v.forest.stand, v.forest.young, v.forest.planted)}</div>` : "") + `</div>` +
    `<div class="ecard"><h5>${T.strangersHead}</h5>` +
    (vis ? `<div>${T.visitLine(esc(vis.name), esc(vis.from), vis.daysLeft)}</div>` +
      `<div>${T.guests} ${vis.ids.map((id) => `<a data-agent="${id}">●</a>`).join(" ")}${vis.wagons ? T.wagons(vis.wagons) : ""}</div>` +
      (vis.sold.length ? `<div>${T.sold(esc(vis.sold.join(", ")), vis.taler, vis.zoll)}</div>` : "") +
      (vis.ideas.length ? `<div class="dim">${T.ideas(esc(vis.ideas.join(", ")))}</div>` : "") : `<div class="dim">${T.noGuests}</div>`) +
    `<div style="margin-top:4px">${T.tradeLine(Math.round(v.trade.zoll * 100), v.trade.year.verkauf, v.trade.year.zoll, v.trade.year.schmuggel, v.trade.year.erwischt, v.trade.year.betrug)}</div>` +
    `<div class="dim">${T.tradeLast(v.trade.lastYear.verkauf, v.trade.lastYear.zoll, v.migrants)}</div>` +
    (v.visits.length ? `<ul style="margin-top:4px">${v.visits.map((x) => `<li class="dim">${T.visitRow(esc(x.name), x.taler, x.zoll, x.stayed ? esc(x.stayed) : undefined)}</li>`).join("")}</ul>` : "") + `</div>` +
    `<div class="ecard"><h5>${st ? T.townHead : T.charterHead}</h5>` +
    (st ? `<div>${st.mayorId ? `${T.mayor}<a data-agent="${st.mayorId}">${esc(st.mayor ?? "–")}</a>` : T.noMayor}</div>${st.offices.map((o) => `<div>${esc(o.amt)}: <a data-agent="${o.id}">${esc(o.name)}</a></div>`).join("")}<div class="dim">${T.townSince(Math.floor(st.since / 360) + 1, Math.floor(st.nextElection / 360) + 1, (st.nextElection % 360) + 1)}</div>`
      : v.stadtNeed ? `<div>${T.popNeed(v.stadtNeed.pop, v.stadtNeed.need)}</div><div class="ebar"><span style="width:${pct(Math.min(1, v.stadtNeed.pop / v.stadtNeed.need))}"></span></div><div class="dim">${T.alsoNeed(v.stadtNeed.era, v.era)}</div>` : "") + `</div>` +
    `<div class="ecard"><h5>${T.apprentices(v.lehrlinge.length)}</h5>` +
    (v.lehrlinge.length ? `<ul>${v.lehrlinge.slice(0, 14).map((l) => `<li><a data-agent="${l.id}">${esc(l.name.split(" ")[0]!)}</a> (${l.age}) ${esc(l.job)}${l.master ? T.apprenticeAt(esc(l.master)) : ""}</li>`).join("")}</ul>` : `<div class="dim">${T.none}</div>`) + `</div>` +
    `</div>` +
    `<div class="ecard" style="margin-top:10px"><h5>${T.treeHead}</h5><div class="dim">${T.legend}</div><div class="tiers">${tiers.join("")}</div></div>`;
  if (html === lastHtml) return;
  lastHtml = html; lastDash = performance.now();
  box.innerHTML = html;
}

/** badge in the agent panel */
export function renderEntw(d: AgentDetail) {
  style();
  let el = document.getElementById("pEntw");
  if (!el) {
    const fig = document.getElementById("pGilde") ?? document.getElementById("pFigur") ?? document.getElementById("pNow");
    if (!fig) return;
    el = document.createElement("section");
    el.id = "pEntw";
    fig.insertAdjacentElement("afterend", el);
  }
  const e = d.entw;
  el.innerHTML = e ? [
    e.amt ? `<span class="eb amt">⚑ ${esc(e.amt)}</span>` : "",
    e.lehrling ? `<span class="eb lehr">✎ ${esc(e.lehrling)}</span>` : "",
    e.besuch ? `<span class="eb gast">⇄ ${T.badgeGuest(esc(e.besuch))}</span>` : "",
    e.zugezogen ? `<span class="eb gast">${T.badgeSettled}</span>` : "",
  ].join("") : "";
}
