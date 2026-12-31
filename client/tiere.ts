// [Animals] While petitions are on: click an animal and do something good for it (server/tiere.ts). Off with the petitions.
import type { AnimalCare, ClientMsg } from "../shared/protocol.ts";
import { password } from "./bitten.ts";
import { S } from "./state.ts";
import { T } from "./text/tiere.ts";

export interface Beast { kind: string; x: number; z: number; /** [Companions] */ name?: string; by?: string }
const WILD = ["deer", "boar", "fox", "hare", "duck"], PETS = ["dog", "cat"];
let send: (m: ClientMsg) => void = () => {}, box: HTMLElement;
export function initAnimals(s: (m: ClientMsg) => void) { send = s; box = document.createElement("div"); box.id = "beastMenu"; box.className = "card"; document.body.append(box); addEventListener("keydown", (e: KeyboardEvent) => { if (e.key === "Escape") closeAnimal(); }); }
export function closeAnimal() { box?.classList.remove("open"); }
/** the animal next to the pointer (screen distance), if animals can be cared for at all */
export function openAnimal(list: Beast[], project: (x: number, z: number) => [number, number] | null, px: number, py: number): boolean {
  const care = !!S.stats?.animals; let best: Beast | undefined, bd = care ? 26 : 16; for (const b of list) { if (!care && !b.name) continue; /* [Companions] a named animal always says who it is */ const p = project(b.x, b.z); if (!p) continue; const d = Math.hypot(p[0] - px, p[1] - py); if (d < bd) { bd = d; best = b; } }
  if (!best) return false; show(best, px, py); return true;
}
function show(b: Beast, px: number, py: number) {
  const v = S.stats?.animals, farm = S.buildings.filter((f) => f.kind === "farm" && f.construction === undefined).sort((p, q) => Math.hypot(p.x + p.w / 2 - b.x, p.y + p.h / 2 - b.z) - Math.hypot(q.x + q.w / 2 - b.x, q.y + q.h / 2 - b.z))[0];
  const acts: AnimalCare[] = !v ? [] : PETS.includes(b.kind) ? ["treat"] : WILD.includes(b.kind) ? ["wild"] : farm ? ["water", "fodder", "heal"] : []; if (!acts.length && !b.name) return; const own = acts.length > 1;
  box.textContent = ""; const add = (tag: string, cls: string, text: string) => { const e = document.createElement(tag); e.className = cls; e.textContent = text; box.append(e); return e; };
  add("div", "petH", `${b.name ? `${b.name} · ` : ""}${T.kind[b.kind] ?? T.kind.other}${b.by ? ` · ${b.by}` : ""}${own ? ` · ${farm!.name}` : ""}`); if (own && v?.ill.includes(farm!.id)) add("p", "bad", T.ill);
  for (const a of acts) { const at = own ? farm!.id : "", wait = v!.wait[`${a}:${at}`] ?? 0, e = add("button", "", wait ? `${T.act[a]} (${T.wait(wait)})` : T.act[a]) as HTMLButtonElement; e.disabled = wait > 0; e.onclick = () => { const pw = password(); if (!pw) return; send({ type: "animal", act: a, ...(at ? { at } : {}), pw }); closeAnimal(); }; }
  box.classList.add("open"); const w = box.offsetWidth, h = box.offsetHeight; box.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, px + 14))}px`; box.style.top = `${Math.max(8, Math.min(innerHeight - h - 8, py - h / 2))}px`;
}
