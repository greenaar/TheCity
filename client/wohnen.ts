// [Housing] [Leisure] client panels: housing tier, places, supply needs and construction progress in the building panel;
// housing line + leisure (now / recent / favourite) in the person panel.
import type { AgentDetail, Building } from "../shared/protocol.ts";
import { T } from "./text/wohnen.ts";

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));

function progressBar(p: number, col = "#d8b060") {
  const pct = Math.round(Math.max(0, Math.min(1, p)) * 100);
  return `<div class="wbar"><span style="width:${pct}%;background:${col}"></span><em>${pct} %</em></div>`;
}

/** building panel block (houses and construction sites) */
export function wohnenHtml(b: Building, residents: number): string {
  const pct = b.umbau ?? (b.wohnen ? undefined : b.construction), o = b.site; // [Building time]
  if (pct !== undefined) return `<div class="wsite"><div class="wsh">🏗 ${b.down ? T.down : b.umbau !== undefined ? T.umbau : T.neubau}</div>${progressBar(b.down ? 1 - pct : pct)}${o?.miss ? `<div class="wneed bad">${T.missing(esc(o.miss))}</div>` : ""}<div class="dim">${o?.days ? T.daysLeft(o.days) : T.daysOpen} · ${T.hands(o?.hands ?? 0)}</div></div>`;
  if (b.kind !== "house" && b.kind !== "baustelle") return "";
  let h = "";
  if (b.abandoned !== undefined) h += `<div class="wneed bad">🏚 ${T.abandoned}</div>`;
  if (b.kind === "house" && b.stufe) {
    const cap = b.capacity ?? 0;
    const over = cap && residents > cap;
    h += `<div class="wrow"><span class="wst s${b.stufe}">${T.tierLine(b.stufe, T.stufe[b.stufe]!)}</span>` +
      `<span class="wcap${over ? " over" : ""}" title="${T.capTitle}">${T.capLine(residents, cap, !!over)}</span></div>`;
    h += `<div class="wneed dim">${T.stoff[b.stufe]}</div>`; // [Materials]
    if (b.unmet?.length) h += `<div class="wneed bad">${T.missing(b.unmet.map(esc).join(", "))}</div>`;
    if (b.stufe < 4) h += b.nextNeeds?.length
      ? `<div class="wneed dim">${T.missingFor(T.stufe[b.stufe + 1]!, b.nextNeeds.map(esc).join(", "))}</div>`
      : `<div class="wneed ok">${T.ready(T.stufe[b.stufe + 1]!)}</div>`;
  }
  const w = b.wohnen;
  if (w && b.construction !== undefined) {
    h += `<div class="wsite"><div class="wsh">🏗 ${T.art[w.art] ?? w.art}: ${esc(w.name)} → ${esc(w.zielName)}${w.payer === "dorfrat" ? T.councilPays : ""}</div>` +
      progressBar(b.construction) +
      (w.wait ? `<div class="wneed bad">${esc(w.wait)}</div>` : "") +
      `<div class="wmat">${w.mat.map((m) => `<span class="${m.got >= m.need ? "ok" : ""}">${esc(m.good)} ${m.got}/${m.need}</span>`).join("")}</div>` +
      `<div class="dim">${T.siteFoot(w.art === "neubau" ? (w.family ?? 0) : 0, w.builders)}</div></div>`;
  }
  return h;
}

/** person panel: housing + leisure */
export function freizeitHtml(d: AgentDetail): string {
  let h = "";
  if (d.wohnen) h += `<li class="wli"><b>${T.housing}</b> ${esc(d.wohnen)}</li>`;
  const f = d.freizeit;
  if (f && (f.now || f.recent.length || f.liebste)) {
    h += `<li class="wli"><b>${T.leisure}</b> ${f.now ? T.rightNow(esc(f.now)) : "—"}` +
      (f.recent.length ? `<br><span class="dim">${T.recently(f.recent.map(esc).join(", "))}</span>` : "") +
      (f.liebste ? `<br><span class="dim">${T.favourite(esc(f.liebste))}</span>` : "") + `</li>`;
  }
  return h;
}

/** container below the Houses block (created on demand) */
export function updateWohnenPanel(b: Building, residents: number) {
  let el = document.getElementById("bWohnen");
  if (!el) {
    const anchor = document.getElementById("bHouse");
    if (!anchor?.parentElement) return;
    el = document.createElement("div");
    el.id = "bWohnen";
    anchor.parentElement.insertBefore(el, anchor);
  }
  el.innerHTML = wohnenHtml(b, residents);
}
