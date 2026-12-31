// [Family] person panel: family tree (generations from top to bottom, every name is a link) and life story.
import type { AgentDetail, FamilyView, KinView } from "../shared/protocol.ts";
import { T } from "./text/familie.ts";

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const kin = (k: KinView) => `<a data-agent="${k.id}" class="kin${k.end ? " gone" : ""}" title="${k.end ? T.end[k.end] : ""}">${esc(k.name)} <span class="dim">${k.end === "dead" ? "† " : k.end === "left" ? "→ " : ""}${k.age}</span></a>`;

export function renderFamily(d: AgentDetail): string {
  const f = d.family; if (!f) return "";
  const rows = (Object.keys(T.rows) as (keyof FamilyView)[]).filter((k) => f[k].length).map((k) => `<div class="gen ${k}"><span class="gl">${T.rows[k]}</span><div class="gk">${f[k].map(kin).join("")}</div></div>`);
  const extra = `${d.familyRep !== undefined ? `<div class="dim">${T.rep(d.familyRep)}</div>` : ""}${(d.heirlooms ?? []).map((h) => `<div class="heirloom">${esc(h)}</div>`).join("")}`; // [Generations]
  return extra + (rows.length ? `<div class="tree">${rows.join("")}</div>` : `<div class="dim">${T.none}</div>`);
}
export function renderStory(d: AgentDetail): string {
  return d.story?.length ? d.story.map((t) => `<li>${esc(t)}</li>`).join("") : `<li class="dim">${T.noStory}</li>`;
}
