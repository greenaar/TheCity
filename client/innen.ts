// [Inside] Lifting the roof: which house is open, what stands in it (asked from the server), and the line in the building panel.
import type { AgentInfo, Building } from "../shared/protocol.ts";
import type { HouseInside } from "./three/innen.ts";
import { S } from "./state.ts";
import { T } from "./text/innen.ts";

type World = { openHouse(b: Building | null, residents?: AgentInfo[], inside?: HouseInside): void; opened(): string | null };
let world: World | undefined, off = false, asked = "", info: (HouseInside & { lines: string[] }) | undefined;
export function initInside(w: World) { world = w; const b = document.getElementById("roofBtn")!; b.onclick = () => { off = !off; showInside(asked || null); }; }
const can = (b: Building | undefined): b is Building => !!b && b.kind === "house" && b.construction === undefined;
/** a building was selected (null: nothing) */
export function showInside(id: string | null) {
  const b = id ? S.buildingById.get(id) : undefined, btn = document.getElementById("roofBtn")!; asked = id ?? ""; btn.style.display = can(b) ? "" : "none"; btn.textContent = off ? T.lift : T.close; draw(undefined);
  if (!can(b) || off) { world?.openHouse(null); return; }
  const residents = [...S.agents.values()].filter((a) => a.info.homeId === b.id).map((a) => a.info), open = (d: HouseInside) => { if (asked === id && !off) world?.openHouse(b, residents, d); };
  void fetch(`/house?id=${encodeURIComponent(b.id)}`, { cache: "no-store" }).then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status))))).then((d) => { info = d as HouseInside & { lines: string[] }; open(info); if (asked === id) draw(info); }).catch(() => open({ heirlooms: [] }));
}
function draw(d: { lines: string[] } | undefined) { const el = document.getElementById("bTreasures")!; el.textContent = ""; if (!d?.lines.length) return; const h = document.createElement("h4"); h.textContent = T.treasures; el.append(h); for (const l of d.lines) { const p = document.createElement("div"); p.className = "heirloom"; p.textContent = l; el.append(p); } }
