// [A day in a life] Follow one person through the day (server/alltag.ts, GET /day): what they have done so far, whom they met, what
// they hope for, their diary, and the village through their eyes. Opened with a button in the person panel.
import type { DayView } from "../shared/protocol.ts";
import { page } from "./alltag-page.ts";
import { ico } from "./icons.ts";
import { S } from "./state.ts";
import { T } from "./text/alltag.ts";
import { select } from "./ui3d.ts";

let box: HTMLElement, btn: HTMLElement, who: string | null = null, seen = "", next = 0; const st = { eyes: false };
const $ = (id: string) => document.getElementById(id)!, esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
/** whose eyes the camera looks through (scene.ts); null = the usual view */
export const eyesOf = (): string | null => (st.eyes && who && S.agents.get(who)?.st && !S.agents.get(who)!.st.inside ? who : null);
export const following = () => who;
export function initDay(zoom: () => void) {
  btn = document.createElement("button"); btn.id = "dayBtn"; btn.className = "ib"; btn.title = T.tip; btn.setAttribute("aria-label", T.tip); btn.innerHTML = ico("day"); $("followBtn").insertAdjacentElement("beforebegin", btn);
  box = document.createElement("aside"); box.id = "dayPanel"; box.className = "card"; document.body.append(box);
  btn.onclick = () => { if (who) return stop(); if (!S.selected) return; who = S.selected; seen = ""; next = 0; S.follow = true; $("followBtn").classList.add("on"); zoom(); drawDay(performance.now()); };
  box.addEventListener("click", (e) => { const el = e.target as HTMLElement, id = (el.closest("[data-who]") as HTMLElement | null)?.dataset.who; if (el.closest("#dayClose")) stop(); else if (el.closest("#dayEyes")) { st.eyes = !st.eyes; if (st.eyes) { S.follow = true; $("followBtn").classList.add("on"); } else zoom(); el.closest("#dayEyes")!.classList.toggle("on", st.eyes); } else if (id && S.agents.has(id)) { select(id, true); } });
  addEventListener("keydown", (e: KeyboardEvent) => { if (e.key === "Escape") stop(); });
}
function stop() { who = null; st.eyes = false; box.classList.remove("open"); btn.classList.remove("on"); }
/** called now and then: follows the selection, asks the server every few seconds */
export function drawDay(now: number) {
  if (!who) return; if (!S.selected || !S.agents.has(who)) return stop(); if (S.selected !== who) { who = S.selected; seen = ""; next = 0; S.follow = true; $("followBtn").classList.add("on"); }
  btn.classList.add("on"); if (now < next) return; next = now + 4000; const id = who;
  fetch(`/day?id=${encodeURIComponent(id)}`, { cache: "no-store" }).then((r) => (r.ok ? r.json() : Promise.reject())).then((v: DayView) => { if (who === id) render(v); }, () => { /* asked again soon */ });
}
function render(v: DayView) {
  const html = page(v); box.classList.add("open"); if (html === seen) return; const top = box.querySelector(".din")?.scrollTop ?? 0, more = box.querySelector("details")?.open ?? false; seen = html;
  box.innerHTML = `<div class="dh"><div><small>${T.title}</small><b>${esc(v.name)}</b></div><button id="dayEyes" class="${st.eyes ? "on" : ""}">${T.eyes}</button><button id="dayClose" class="x" title="${T.close}" aria-label="${T.close}">${ico("close")}</button></div><div class="din">${html}</div>`;
  box.querySelector(".din")!.scrollTop = top; const d = box.querySelector("details"); if (d) d.open = more;
}
