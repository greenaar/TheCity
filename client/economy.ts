// [Economy] client side of server/economy.ts: "Stores & economy" box in the overview
// (stock per good, production / consumption yesterday, shortages, fields, labour market).
import type { EconomyView } from "../shared/protocol.ts";
import { job as jobName } from "./labels.ts";
import { T } from "./text/economy.ts";

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const GROUPS: [string, string[]][] = [
  ["food", ["korn", "mehl", "brot", "fleisch", "fisch", "gemuese", "kaese", "obst", "mus", "honig", "bier"]],
  ["building", ["holz", "bretter", "stein", "lehm", "sand", "ziegel", "kalk", "glas"]],
  ["cloth", ["wolle", "flachs", "tuch"]],
  ["smithy", ["holzkohle", "erz", "eisen", "werkzeug", "naegel", "spiesse", "keramik"]],
];
const FIELD: [string, string][] = [
  ["b", "#9a9468"], ["p", "#6a4a2e"], ["s", "#a6d870"], ["g", "#7cb848"], ["h", "#b4c456"],
  ["r", "#f0cf6a"], ["v", "#4f8a3a"], ["f", "#8a7448"], ["x", "#d8c890"], ["w", "#8aaa5a"],
];

export function drawEconomy(dash: HTMLElement, v: EconomyView | undefined) {
  let box = dash.querySelector<HTMLElement>("#dashEcon");
  if (!v) { if (box) box.style.display = "none"; return; }
  if (!box) {
    box = document.createElement("div");
    box.id = "dashEcon";
    dash.insertBefore(box, dash.querySelector("#dashSmithy") ?? dash.querySelector("#dashFoot"));
  }
  box.style.display = "";
  const delta = (k: string) => {
    const p = v.prod[k] ?? 0, c = v.cons[k] ?? 0;
    if (!p && !c) return "";
    const d = p - c;
    return ` <span class="${d >= 0 ? "ep" : "em"}" title="${T.deltaTip(p, c)}">${d >= 0 ? "+" : "−"}${Math.abs(d)}</span>`;
  };
  const groups = GROUPS.map(([gk, gs]) => {
    const title = T.groups[gk];
    const items = gs.filter((k) => (v.stock[k] ?? 0) > 0 || v.prod[k] || v.cons[k]);
    if (!items.length) return "";
    return `<div class="erow"><span class="k">${title}</span><span class="dproj">${items.map((k) => `<span class="tag"><b>${v.stock[k] ?? 0}</b> ${T.goods[k]}${delta(k)}</span>`).join(" ")}</span></div>`;
  }).join("");
  const total = Object.values(v.fieldSum).reduce((a, b) => a + b, 0) || 1;
  const bar = FIELD.filter(([c]) => v.fieldSum[c]).map(([c, col]) => `<span style="width:${(v.fieldSum[c]! / total) * 100}%;background:${col}" title="${T.fieldTip(T.field[c]!, v.fieldSum[c]!)}"></span>`).join("");
  const legend = FIELD.filter(([c]) => v.fieldSum[c]).map(([c, col]) => `<span class="eleg"><i style="background:${col}"></i>${T.fieldLeg(T.field[c]!, v.fieldSum[c]!)}</span>`).join(" ");
  const jobs = v.jobs.filter((j) => j.have || j.want).map((j) => {
    const cls = j.have < j.want ? "em" : j.have > j.want * 1.25 + 1 && j.job !== "farmer" ? "eo" : "";
    return `<span class="tag ${cls}" title="${T.jobTip(j.have, j.want)}">${esc(jobName(j.job, "m"))} <b>${j.have}</b>/${j.want}</span>`;
  }).join(" ");
  const h = v.harvest;
  box.innerHTML = `<div class="dd">${T.head} <span class="dim">${T.headNote}</span></div>` +
    `<div class="dgrid"><span class="k">${T.food}</span><span>${T.foodLine(v.foodPerHead, v.reserveDays)}</span>` +
    (h ? `<span class="k">${T.harvest(h.year)}</span><span>${T.harvestLine(h.korn, h.gemuese, h.lost, v.weather ? Math.round(v.weather * 100) : undefined)}</span>` : "") +
    `</div>` + groups +
    `<div class="erow"><span class="k">${T.fields}</span><span><span class="ebar">${bar}</span><span class="elegs">${legend}</span></span></div>` +
    `<div class="erow"><span class="k">${T.labour}</span><span class="dproj">${jobs}</span></div>` +
    (v.workshops?.some((w) => w.state !== "–") ? `<div class="erow"><span class="k">${T.workshops}</span><span>${v.workshops.filter((w) => w.state !== "–").map((w) => `${esc(w.name)}: ${esc(w.state)}`).join(" · ")}</span></div>` : "") +
    (v.short.length ? `<div class="erow"><span class="k">${T.shortage}</span><span class="em">${v.short.map(esc).join(" · ")}</span></div>` : "");
}

/** minimap: round marks for the workshops (brickworks red with a brick, lime kiln white, glassworks blue-green) */
export function drawWorkshopMarks(x: CanvasRenderingContext2D, sx: number, sy: number, buildings: { kind: string; x: number; y: number; w: number; h: number }[]) {
  for (const b of buildings) {
    const col = b.kind === "brickworks" ? "#a4553a" : b.kind === "limekiln" ? "#d8d4c8" : b.kind === "glassworks" ? "#3a7a8a" : "";
    if (!col) continue;
    const cx = (b.x + b.w / 2) * sx, cy = (b.y + b.h / 2) * sy;
    x.fillStyle = col; x.strokeStyle = "rgba(255,244,220,.95)"; x.lineWidth = 1.5;
    x.beginPath(); x.arc(cx, cy, 5.5, 0, Math.PI * 2); x.fill(); x.stroke();
    x.fillStyle = b.kind === "limekiln" ? "#5a5248" : "#fff4dc";
    if (b.kind === "brickworks") { x.fillRect(cx - 3, cy - 1, 2.6, 1.6); x.fillRect(cx + 0.4, cy - 1, 2.6, 1.6); x.fillRect(cx - 1.3, cy + 1, 2.6, 1.6); }
    else if (b.kind === "limekiln") { x.fillRect(cx - 2.5, cy - 2, 5, 4.5); }
    else { x.beginPath(); x.arc(cx, cy, 2.6, 0, Math.PI * 2); x.fill(); }
  }
}
