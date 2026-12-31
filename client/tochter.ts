// [Daughter village] Go there and look (server/tochter.ts, GET /daughter): the page shows the other map with its houses and people for as long
// as one likes. The people follow their day (door → work → square → home) from the tile paths the server sends; nothing there can be
// changed. While away, news from home are left aside; coming back asks the server for a fresh start (main3d.ts).
import type { AgentInfo, AgentState, DaughterWorld, ServerMsg } from "../shared/protocol.ts";
import { ico } from "./icons.ts";
import { S } from "./state.ts";
import { JOB_ICON_TEXT, T } from "./text/tochter.ts";

export interface VisitHost { enter(w: DaughterWorld): void; leave(): void }
const PACE = 1.5, esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!), $ = (id: string) => document.getElementById(id)!;
type P = DaughterWorld["people"][number];
let world: DaughterWorld | null = null, bar: HTMLElement, host: VisitHost, busy = false; const by = new Map<string, P>();
export const visiting = () => world !== null;

export function initVisit(h: VisitHost) {
  host = h; bar = document.createElement("aside"); bar.id = "visitBar"; bar.className = "card"; document.body.append(bar);
  $("dashboard").addEventListener("pointerdown", (e) => { if ((e.target as HTMLElement).closest("[data-visit]")) { e.preventDefault(); void go(); } });
  bar.addEventListener("click", (e) => { if ((e.target as HTMLElement).closest("#visitBack")) back(); }); addEventListener("keydown", (e: KeyboardEvent) => { if (e.key === "Escape") back(); });
}
export async function go() {
  if (world || busy) return; busy = true; try { const r = await fetch("/daughter", { cache: "no-store" }); if (!r.ok) return; const w = await r.json() as DaughterWorld; by.clear(); for (const p of w.people) by.set(p.info.id, p); world = w; document.body.classList.add("visiting"); $("dashboard").classList.remove("open"); $("dashBtn").classList.remove("on"); host.enter(w); show(); } catch { /* the button stays */ } finally { busy = false; }
}
function back() { if (!world) return; world = null; by.clear(); document.body.classList.remove("visiting"); bar.classList.remove("open"); host.leave(); }
/** what of the server's messages counts while one is away: only the clock */
export const passes = (m: ServerMsg) => !world || m.type === "restarting";
let shown = "";
function show(line = T.hint) { const w = world; if (!w) return; const html = `<div><small>${T.title}</small><b>${esc(w.name)}</b> <span id="visitTime"></span><p>${line}</p></div><button id="visitBack">${ico("close")} ${T.back}</button>`; if (html !== shown) { shown = html; bar.innerHTML = html; } bar.classList.add("open"); }
export function visitClock(minute: number) { const el = document.getElementById("visitTime"), s = `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(Math.floor(minute % 60)).padStart(2, "0")}`; if (el && el.textContent !== s) el.textContent = s; }
export function tellPerson(id: string) { const p = by.get(id); if (p) { const near = [...by.values()].filter((q) => q.info.parents.includes(id)).map((q) => q.info.name.split(" ")[0]!); show(esc(T.person(p.info.name, JOB_ICON_TEXT(p.info), p.age, !!p.old, near))); } }
export function tellBuilding(id: string) { const b = world?.buildings.find((x) => x.id === id); if (b) show(esc(T.building(b.name, (b.residents ?? []).map((r) => by.get(r)?.info.name).filter((x): x is string => !!x)))); }

/** where somebody is at this minute of the day */
export function whereabouts(p: P, minute: number, W: number, doors: Map<string, { x: number; y: number }>): { x: number; y: number; inside?: string; moving: boolean; dir: [number, number]; activity: AgentState["activity"] } {
  const still = (i: number | undefined, inside: string | undefined, activity: AgentState["activity"]) => { const d = i === undefined ? doors.get(inside ?? "") ?? { x: 0, y: 0 } : { x: i % W, y: Math.floor(i / W) }, h = [...p.info.id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 997, 7); return { x: d.x + 0.5 + ((h % 7) - 3) * 0.08, y: d.y + 0.5 + ((h % 5) - 2) * 0.09, inside, moving: false, dir: [0, 1] as [number, number], activity }; };
  const walk = (L: number[], t: number) => { const k = Math.max(0, Math.min(L.length - 1, t * PACE)), i = Math.min(L.length - 2, Math.floor(k)), f = k - i, a = L[i]!, b = L[i + 1]!, ax = a % W, ay = Math.floor(a / W), bx = b % W, by2 = Math.floor(b / W); return { x: ax + (bx - ax) * f + 0.5, y: ay + (by2 - ay) * f + 0.5, moving: true, dir: [bx - ax, by2 - ay] as [number, number], activity: "walking" as const }; };
  if (!p.home.length) return still(undefined, p.info.homeId, minute < 420 || minute > 1200 ? "sleeping" : "idle"); const child = p.age < 15, legs: [number, number[]][] = [[(child ? 470 : 390) + p.start, p.out], [(child ? 790 : 1010) + p.start, p.square], [(child ? 1110 : 1230) + p.start, p.home]];
  for (let i = 2; i >= 0; i--) { const [t0, L] = legs[i]!, t = minute - t0; if (t < 0) continue; if (L.length > 1 && t * PACE < L.length - 1) return walk(L, t); const end = L.at(-1); return i === 0 ? still(end, p.work, child ? "learning" : "working") : i === 1 ? still(end, undefined, child ? "idle" : "talking") : still(end, p.info.homeId, minute > 1290 ? "sleeping" : "idle"); }
  return still(undefined, p.info.homeId, "sleeping");
}
const NEEDS = { hunger: 0.2, energy: 0.9, social: 0.2, curiosity: 0.2, faith: 0.1 };
/** every frame while away: moves the people of the other village */
export function visitStep(minute: number, now: number) {
  const w = world; if (!w) return; doorsOf(w); for (const p of w.people) { const v = S.agents.get(p.info.id); if (!v) continue; const q = whereabouts(p, minute, w.map.width, doors), [dx, dy] = q.dir; v.x = v.fx = v.tx = q.x; v.y = v.fy = v.ty = q.y; v.t0 = now; v.seen = true; v.st = { id: p.info.id, x: q.x, y: q.y, facing: Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "e" : "w") : dy < 0 ? "n" : "s", moving: q.moving, activity: q.activity, emotion: "calm", shown: "calm", intensity: 0.2, needs: NEEDS, mood: 0.3, intent: "", ...(q.inside ? { inside: q.inside } : {}) }; }
}
let doors = new Map<string, { x: number; y: number }>(), of: DaughterWorld | null = null;
function doorsOf(w: DaughterWorld) { if (of !== w) { of = w; doors = new Map(w.buildings.map((b) => [b.id, b.door])); } }
export type { AgentInfo };
