// [Building book] The panel of a shared building: age, use, goods, achievements, chronicle (asked from the server, GET /building).
import type { BuildingStory } from "../shared/protocol.ts";
import { S } from "./state.ts";
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
let shown = "", at = 0;
const list = (L: [string, string][]) => !L.length ? "" : `<dl class="bookrows">${L.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("")}</dl>`;
function html(d: BuildingStory): string {
  const day = d.goods.some((g) => g.day !== undefined), W = d.words, u = d.use, top = Math.max(1, ...u.days), box = (v: number, k: string) => `<div class="bs"><span class="bsv">${v.toLocaleString(document.documentElement.lang || undefined)}</span><span class="bsk">${esc(k)}</span></div>`, more: [string, string][] = [];
  if (u.busy !== undefined) more.push([W.busy, `${u.busy}:00`]); if (u.peak) more.push([W.peak, `${u.peak} (${u.peakDay})`]); if (u.from) more.push([W.from, u.from]);
  return `<h4>${esc(W.history)}</h4>${list(d.facts)}<h4>${esc(W.use)}</h4><div class="bsum">${box(u.today, W.today)}${u.days.length ? box(u.avg, W.avg) + box(u.hours, W.hours) : ""}${box(u.total, W.total)}</div>`
    + (u.days.length > 1 ? `<div class="hbars" role="img" aria-label="${esc(W.chart)}: ${u.days.join(", ")}" title="${esc(W.chart)}">${u.days.map((n) => `<i style="height:${Math.max(4, Math.round(n / top * 100))}%" title="${n}"></i>`).join("")}</div>` : "") + list(more)
    + (d.regulars.length ? `<h4>${esc(W.regulars)}</h4><div>${d.regulars.map((r) => `<div class="prow" data-agent="${esc(r.id)}"><span class="pmain"><b>${esc(r.name)}</b></span><span class="dim">${r.n}×</span></div>`).join("")}</div>` : "")
    + (d.goods.length ? `<h4>${esc(W.goods)}</h4><table class="hbt"><tr><th></th><th>${esc(W.have)}</th>${d.goods.some((g) => g.made !== undefined) ? `${day ? `<th>${esc(W.day)}</th>` : ""}<th>${esc(W.made)}</th>` : ""}</tr>${d.goods.map((g) => `<tr><td>${esc(g.name)}</td>${[g.have, ...(g.made !== undefined ? [...(day ? [g.day ?? 0] : []), g.made] : [])].map((n) => `<td>${n.toLocaleString(document.documentElement.lang || undefined)}</td>`).join("")}</tr>`).join("")}</table>` : "")
    + (d.feats.length ? `<h4>${esc(W.feats)}</h4>${list(d.feats)}` : "") + (d.told.length ? `<h4>${esc(W.told)}</h4>${d.told.map((t) => `<div class="heirloom"><span class="dim">${esc(t.when)}</span><br>${esc(t.text)}</div>`).join("")}` : "");
}
/** called whenever the panel is drawn; asks again every six seconds */
export function showStory(id: string | null) {
  const el = document.getElementById("bStory")!, b = id ? S.buildingById.get(id) : undefined, can = !!b && b.kind !== "house" && b.kind !== "baustelle" && b.construction === undefined;
  if (!can) { shown = ""; el.innerHTML = ""; return; }
  if (shown !== id) { shown = id!; at = 0; el.innerHTML = ""; }
  if (performance.now() - at < 6000) return; at = performance.now();
  void fetch(`/building?id=${encodeURIComponent(id!)}`, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((d: BuildingStory | null) => { if (shown === id && d) el.innerHTML = html(d); }).catch(() => {});
}
