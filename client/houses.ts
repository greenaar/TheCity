// [Houses] building panel: short "house history" (built year, owner family, condition, last changes, decorations).
import type { Building } from "../shared/protocol.ts";
import { T } from "./text/houses.ts";

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
function condWord(c: number) { return T.cond[c > 0.85 ? 0 : c > 0.65 ? 1 : c > 0.45 ? 2 : c > 0.25 ? 3 : 4]!; }

/** inner HTML of the "house history" section ("" for non-houses) */
export function houseHtml(b: Building): string {
  const L = b.look;
  if (b.kind !== "house" || !L) return "";
  const pct = Math.round(Math.max(0, Math.min(1, L.condition)) * 100);
  const col = L.condition > 0.65 ? "#8fd08a" : L.condition > 0.4 ? "#e8d48a" : "#e07a6a";
  const facts: string[] = [];
  facts.push(`<span class="k">${T.family}</span><span>${esc(L.family ?? "–")}</span>`);
  facts.push(`<span class="k">${T.built}</span><span>${L.built ? T.builtIn(L.built) : T.beforeChronicle}</span>`);
  facts.push(`<span class="k">${T.kind}</span><span>${T.tier[L.tier] ?? T.plain}${L.floors === 2 ? T.twoStorey : ""}</span>`);
  if (L.sign) facts.push(`<span class="k">${T.sign_}</span><span>${esc(T.sign[L.sign] ?? L.sign)}</span>`);
  const deco = (L.deco ?? []).map((d) => T.deco[d.kind] ?? d.kind);
  if (deco.length) facts.push(`<span class="k">${T.decoLabel}</span><span>${esc(deco.join(", "))}</span>`);
  if (L.extras?.length) facts.push(`<span class="k">${T.extrasLabel}</span><span>${esc(L.extras.map((k) => T.extras[k]).join(", "))}</span>`); // [Homes]
  if (L.leak) facts.push(`<span class="k">${T.roofLabel}</span><span>${esc(T.leak)}</span>`);
  if (L.work) facts.push(`<span class="k">${T.work}</span><span>${esc(L.work)}</span>`);
  const log = (L.log ?? []).slice(0, 5).map((e) => `<li><span class="dim">${T.stamp(e.y, e.d)}</span> ${esc(e.t)}</li>`).join("");
  return `<h4>${T.head}</h4>
    <div class="hgrid">${facts.join("")}
      <span class="k">${T.condition}</span><span class="hcond"><span class="pmood"><span style="width:${pct}%;background:${col}"></span></span> ${condWord(L.condition)}</span>
    </div>
    <ul class="list hlog">${log || `<li class="dim">${T.noChanges}</li>`}</ul>`;
}
