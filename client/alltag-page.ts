// [A day in a life] The inside of the panel as HTML (client/alltag.ts); without the DOM, so that tools/diary-check.ts can read it.
import type { DayView } from "../shared/protocol.ts";
import { T } from "./text/alltag.ts";
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!), hm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(Math.floor(m % 60)).padStart(2, "0")}`;
export function page(v: DayView): string {
  const L = (x: DayView["today"]) => `<ol class="dl">${x.map((l) => `<li><b>${hm(l.m)}</b> ${esc(l.what)}${l.at ? ` <small>${esc(l.at)}</small>` : ""}</li>`).join("")}</ol>`;
  return `<h4>${T.today}</h4>${v.today.length ? L(v.today) : `<p class="dim">${T.nothing}</p>`}` + (v.met.length ? `<h4>${T.met}</h4><p>${v.met.map((m) => `<a data-who="${esc(m.id)}">${esc(m.name)}</a>`).join(", ")}</p>` : "") + (v.hopes.length ? `<h4>${T.hopes}</h4><p>${v.hopes.map(esc).join("<br>")}</p>` : "") +
    `<h4>${T.diary}</h4>${!v.writes ? `<p class="dim">${T.small}</p>` : v.diary.length ? v.diary.map((p) => `<p class="dp"><small>${T.at(p.year, p.day)}</small>${esc(p.text)}</p>`).join("") : `<p class="dim">${T.empty}</p>`}` + (v.before.length ? `<details><summary>${T.before}</summary>${L(v.before)}</details>` : "");
}
