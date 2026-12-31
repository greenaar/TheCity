// [Transport] client UI for the work sites (server/transport.ts): building panel section, minimap marks + carts,
// "To the Mine / To the Charcoal Stack / To the Smelting Furnace" camera jumps from the "Smithy & Goods" box.
import type { Building, SmithyView } from "../shared/protocol.ts";
import { S } from "./state.ts";
import { ico } from "./icons.ts"; // [UI]
import { job as jobLabel } from "./labels.ts";
import { T } from "./text/sites.ts";
import { CART_POS } from "./three/transport3d.ts";

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const SITE = new Set(["mine", "kiln", "smelter"]);

/** which site kind the goto buttons mean */
export type SiteKey = "mine" | "kiln" | "smelter";
export const SITE_BTN: [SiteKey, string][] = [["mine", T.btn.mine], ["kiln", T.btn.kiln], ["smelter", T.btn.smelter]];

/** html of the goto buttons (client/smithy.ts puts them into the "Smithy & Goods" box) */
export function siteButtons(): string {
  const have = (k: string) => S.buildings.some((b) => b.kind === k);
  return `<div class="trgo">${SITE_BTN.filter(([k]) => have(k)).map(([k, t]) => `<button class="trbtn" data-goto="${k}">${ico(k, "", 16)}${t}</button>`).join("")}</div>`;
}

/** delegated click handling for [data-goto] buttons anywhere in `root` */
export function initSiteNav(root: HTMLElement, go: (b: Building) => void) {
  root.addEventListener("pointerdown", (e) => {
    const el = (e.target as HTMLElement).closest("[data-goto]") as HTMLElement | null;
    if (!el) return;
    const b = S.buildings.find((x) => x.kind === el.dataset.goto);
    if (b) { e.preventDefault(); go(b); }
  });
}

function workers(jobs: string[], near?: Building, rad = 8) {
  const out: string[] = [];
  for (const [id, a] of S.agents) {
    if (!a.st || !jobs.includes(a.info.job)) continue;
    const at = near && !a.st.inside && Math.abs(a.x - near.x - near.w / 2) < rad && Math.abs(a.y - near.y - near.h / 2) < rad;
    const jd = jobLabel(a.info.job, a.info.sex === "f" ? "f" : "m");
    const where = a.st.inside ? (S.buildingById.get(a.st.inside)?.name ?? T.inside) : at ? T.here : T.onTheWay;
    out.push(`<div class="prow trw${at ? " here" : ""}" data-agent="${id}"><span class="pmain"><span class="pl1"><b>${esc(a.info.name)}</b> <span class="dim">${jd} · ${esc(where)}</span></span><span class="pl2"><i>${esc(a.st.intent || "—")}</i></span></span></div>`);
  }
  return out;
}

/** [Farms] animals and fields of a farm; a field belongs to the nearest farm */
function farmHtml(b: Building): string {
  const F = S.buildings.filter((x) => x.kind === "farm"), code = S.stats?.economy?.fields ?? "", M = S.map, cnt = new Map<string, number>(); let n = 0;
  if (M) { let i = 0; const d = (q: Building, x: number, y: number) => Math.hypot(q.x + q.w / 2 - x, q.y + q.h / 2 - y); for (let k = 0; k < M.terrain.length; k++) if (M.terrain[k] === "field") { const c = code[i++], x = k % M.width + 0.5, y = Math.floor(k / M.width) + 0.5, me = d(b, x, y); if (F.some((q) => q !== b && d(q, x, y) < me)) continue; n++; if (c) cnt.set(c, (cnt.get(c) ?? 0) + 1); } }
  const h = b.herd, rows: [string, string][] = [...(h ? [[T.farm.cows, String(h.cows)], [T.farm.sheep, String(h.sheep)], ...(h.horses ? [[T.farm.horses, String(h.horses)]] : [])] as [string, string][] : []), [T.farm.land, T.farm.landLine(n)], ...(cnt.size ? [[T.farm.crop, [...cnt].sort((p, q) => q[1] - p[1]).slice(0, 4).map(([c, k]) => `${k}× ${T.farm.state[c] ?? c}`).join(" · ")]] as [string, string][] : [])];
  return `<div class="trsite"><div class="trgrid">${rows.map(([k, x]) => `<span class="k">${k}</span><span>${esc(x)}</span>`).join("")}</div></div>`;
}

/** panel section for a site building ("" for every other building) */
export function siteHtml(b: Building): string {
  if (b.kind === "farm") return farmHtml(b);
  if (!SITE.has(b.kind)) return "";
  const v: SmithyView | undefined = S.stats?.smithy;
  const g = v?.goods;
  const rows: [string, string][] = [];
  let list: string[] = [];
  if (b.kind === "mine") {
    const here = workers(["miner"], b);
    const at = here.filter((x) => x.includes("trw here")).length;
    const full = (g?.erz ?? 0) >= 30;
    rows.push([T.now, T.mineNow(at, full)]);
    rows.push([T.oreStock, g ? `${g.erz}${g.erz >= 30 ? T.oreFull : ""}` : "–"]);
    rows.push([T.miners, String(v?.miners ?? 0)]);
    rows.push([T.route, T.routeText]);
    list = here;
  } else if (b.kind === "kiln") {
    const m = v?.meiler;
    rows.push([T.now, m ? T.kilnNow(T.phase[m.phase] ?? m.phase, m.phase === "brennt" ? m.days : undefined, !!m.fire) : T.noKiln]);
    if (m) rows.push([T.woodAtSite, T.woodLine(m.wood, m.phase === "schichten")]);
    rows.push([T.charcoal, g ? T.baskets(g.holzkohle) : "–"]);
    rows.push([T.charcoalers, String(v?.charcoalers ?? 0)]);
    list = workers(["charcoaler"], b);
  } else {
    rows.push([T.now, v?.smelting ? T.smelterOn : T.smelterOff]);
    rows.push([T.supply, g ? T.supplyLine(g.erz, g.holzkohle, g.eisen) : "–"]);
    rows.push([T.recipe, T.recipeText]);
    list = workers(["smith"], b, 3);
  }
  return `<div class="trsite"><div class="trgrid">${rows.map(([k, x]) => `<span class="k">${k}</span><span>${esc(x)}</span>`).join("")}</div>` +
    (list.length ? `<h4>${T.workers}</h4>${list.join("")}` : `<div class="dim trnone">${T.nobody}</div>`) + `</div>`;
}

/** one-line hook for ui3d.updateBuildingPanel */
export function updateSitePanel(b: Building) {
  let el = document.getElementById("bSite");
  if (!el) {
    const house = document.getElementById("bHouse");
    if (!house) return;
    el = document.createElement("div");
    el.id = "bSite";
    house.after(el);
  }
  el.innerHTML = siteHtml(b);
  // the generic header lines ("0 residents · 0 inside") make no sense for a work site: adjust them after ui3d wrote them
  const site = SITE.has(b.kind);
  queueMicrotask(() => {
    const sum = document.getElementById("bSum"), sub = document.getElementById("bSub");
    if (sum) sum.style.display = site ? "none" : "";
    if (site && sub) {
      const n = el!.querySelectorAll(".trw.here").length;
      sub.textContent = T.subLine(b.kind === "mine" ? T.subMine : b.kind === "kiln" ? T.subKiln : T.subSmelter, n);
    }
  });
}

/** minimap: icons for the sites and dots for carts on the way */
export function drawSiteMarks(x: CanvasRenderingContext2D, sx: number, sy: number) {
  for (const c of CART_POS) {
    x.fillStyle = c.ox ? "#ffd27a" : "#f0e6c8";
    x.strokeStyle = "rgba(30,20,10,.85)"; x.lineWidth = 1;
    const r = c.ox ? 2.2 : 1.6;
    x.fillRect(c.x * sx - r, c.y * sy - r, r * 2, r * 2); x.strokeRect(c.x * sx - r, c.y * sy - r, r * 2, r * 2);
  }
  const sm = S.stats?.smithy;
  for (const b of S.buildings) {
    if (!SITE.has(b.kind)) continue;
    const cx = (b.x + b.w / 2) * sx, cy = (b.y + b.h / 2) * sy, r = 5.5;
    const hot = (b.kind === "kiln" && sm?.meiler?.phase === "brennt") || (b.kind === "smelter" && sm?.smelting);
    x.fillStyle = b.kind === "mine" ? "#7a4a30" : b.kind === "kiln" ? "#2e2a26" : "#b0502a";
    x.strokeStyle = hot ? "#ffb040" : "rgba(255,244,220,.95)"; x.lineWidth = 1.5;
    x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.fill(); x.stroke();
    x.strokeStyle = "#fff4dc"; x.fillStyle = "#fff4dc"; x.lineWidth = 1.3; x.lineCap = "round";
    x.beginPath();
    if (b.kind === "mine") { // pick (hammer and chisel)
      x.moveTo(cx - 3, cy + 3); x.lineTo(cx + 3, cy - 3); x.moveTo(cx - 3, cy - 3); x.lineTo(cx + 3, cy + 3); x.stroke();
    } else if (b.kind === "kiln") { // dome + smoke
      x.arc(cx, cy + 2, 3, Math.PI, 0); x.fill();
      if (hot) { x.beginPath(); x.moveTo(cx, cy - 1); x.quadraticCurveTo(cx + 2, cy - 3, cx, cy - 4.5); x.stroke(); }
    } else { // furnace with flame
      x.fillStyle = hot ? "#ffd060" : "#fff4dc";
      x.moveTo(cx, cy - 3.5); x.quadraticCurveTo(cx + 3, cy, cx, cy + 3); x.quadraticCurveTo(cx - 3, cy, cx, cy - 3.5); x.fill();
    }
  }
}
