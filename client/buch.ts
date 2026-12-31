// [Book] The village book (server/buch.ts): a button in the top bar with what happened lately, the people you follow (star in the person
// panel, kept in this browser) and the link to the printable book. After a longer absence it opens by itself: "While you were away".
import type { AwayView } from "../shared/protocol.ts";
import { S } from "./state.ts";
import { select } from "./ui3d.ts";
import { ico } from "./icons.ts";
import { DAY, parseWatch, sinceWhen, type Kept } from "./buch-merken.ts";
import { T } from "./text/buch.ts";

const WATCH = "thecity.book.watch", SEEN = "thecity.book.seen";
const $ = (id: string) => document.getElementById(id)!, esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const get = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } }, put = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private window */ } };
let watch = parseWatch(get(WATCH)), started = false, first: { since: number; away: boolean } | undefined;
const now = () => S.time ? ((S.time.year - 1) * 360 + S.time.day - 1) * DAY + S.time.minute : undefined;
const CSS = `
#buch { position: fixed; top: 77px; left: 50%; transform: translateX(-50%); width: min(620px, 94vw); max-height: calc(100vh - 96px); display: none; flex-direction: column; z-index: 9; border-radius: 6px; overflow: hidden; color: #2e2216;
  background: linear-gradient(180deg, #f4e8c8, #ead9b0); box-shadow: 0 0 0 6px rgba(236,200,120,.35), 0 18px 50px rgba(20,14,8,.5); border: 1px solid #120c07; outline: 5px solid #3a281a; font-family: var(--serif); font-size: 15px; }
#buch.open { display: flex; }
#buch .bbar { display: flex; align-items: center; gap: 10px; padding: 8px 12px; border-bottom: 1px solid rgba(90,60,20,.25); } #buch .bbar b { flex: 1; font-size: 17px; }
#buch .bin { padding: 6px 18px 16px; overflow-y: auto; line-height: 1.45; } #buch h4 { margin: 14px 0 4px; font-size: 15px; color: #6a2a1a; } #buch p { margin: 5px 0; } #buch small { color: #6a5434; }
#buch button { color: #3b2c1e; background: rgba(90,60,20,.08); border-color: rgba(90,60,20,.3); } #buch button:hover { background: rgba(90,60,20,.18); }
#buch a { color: #7a2f1a; cursor: pointer; } #buch a.whole { display: inline-block; margin-top: 12px; padding: 6px 14px; border: 1px solid rgba(90,60,20,.45); border-radius: 4px; background: rgba(90,60,20,.1); text-decoration: none; }
#starBtn.on { color: #f0c040; }
`;
export function initBuch() {
  const st = document.createElement("style"); st.textContent = CSS; document.head.appendChild(st);
  const btn = document.createElement("button"); btn.id = "buchBtn"; btn.className = "tb"; btn.title = T.tip; btn.innerHTML = `${ico("buch")}<span class="tl">${T.btn}</span>`;
  const dash = document.getElementById("dashBtn"); if (dash?.parentElement) dash.parentElement.insertBefore(btn, dash); else document.getElementById("topbar")?.appendChild(btn);
  const p = document.createElement("section"); p.id = "buch"; p.innerHTML = `<div class="bbar"><b id="buchHead"></b><button id="buchClose" class="x" title="${T.close}" aria-label="${T.close}">${ico("close")}</button></div><div class="bin" id="buchIn"></div>`; document.body.appendChild(p);
  const shut = () => { p.classList.remove("open"); btn.classList.remove("on"); }; btn.onclick = () => { if (p.classList.contains("open")) shut(); else void open(); }; $("buchClose").onclick = shut;
  addEventListener("keydown", (e: KeyboardEvent) => { if (e.key === "Escape" && p.classList.contains("open")) shut(); });
  p.addEventListener("click", (e) => { const id = ((e.target as HTMLElement).closest("[data-who]") as HTMLElement | null)?.dataset.who; if (id && S.agents.has(id)) { shut(); select(id, true); } });
  const star = document.createElement("button"); star.id = "starBtn"; star.className = "ib"; star.innerHTML = ico("star"); $("followBtn").insertAdjacentElement("beforebegin", star);
  star.onclick = () => { const id = S.selected, a = id ? S.agents.get(id) : undefined; if (!a) return; watch = watched(a.info.id) ? watch.filter((w) => w.id !== a.info.id) : [...watch, { id: a.info.id, name: a.info.name }].slice(-20); put(WATCH, JSON.stringify(watch)); mark(); };
  addEventListener("pagehide", keep); setInterval(tick, 1000); mark();
}
const watched = (id: string) => watch.some((w) => w.id === id);
function mark() { const b = $("starBtn"), on = !!S.selected && watched(S.selected); b.classList.toggle("on", on); b.title = on ? T.starOff : T.star; b.setAttribute("aria-label", b.title); b.setAttribute("aria-pressed", String(on)); }
function keep() { const t = now(); if (t !== undefined && started && document.visibilityState !== "hidden") put(SEEN, String(Math.floor(t))); }
function tick() {
  mark(); const t = now(); if (t === undefined) return;
  if (!started) { first = sinceWhen(Number(get(SEEN) ?? 0), t); started = true; if (first.away) void open(); }
  keep();
}
async function open() {
  const t = now(); if (t === undefined) return; const o = first?.away ? first : sinceWhen(t, t); first = undefined; $("buch").classList.add("open"); $("buchBtn").classList.add("on"); $("buchHead").textContent = o.away ? T.away : T.btn; let v: AwayView | undefined;
  try { const r = await fetch(`/away?since=${Math.floor(o.since)}&ids=${encodeURIComponent(watch.map((w) => w.id).join(","))}`, { cache: "no-store" }); if (!r.ok) throw 0; v = (await r.json()) as AwayView; } catch { /* shown below */ }
  $("buchIn").innerHTML = v ? page(v, o.away, watch) : `<p>${T.fail}</p>`;
}
export function page(v: AwayView, away: boolean, kept: Kept[]): string {
  const mine = v.follow.filter((f) => kept.some((w) => w.id === f.id && w.name === f.name)); // another village has other people under the same number
  return `<p>${away ? `${T.days(v.days)} ` : ""}${T.people(v.people)} ${[v.born.length ? T.born(v.born) : "", v.died.length ? T.died(v.died) : "", v.left ? T.left(v.left) : ""].filter(Boolean).map(esc).join(" ")}</p>` +
    (v.top.length ? `<h4>${T.lately}</h4>${v.top.map((e) => `<p><small>${T.at(e.year, e.day)}</small> ${esc(e.text)}</p>`).join("")}` : "") +
    `<h4>${T.watched}</h4>${mine.length ? mine.map((f) => `<p>${f.alive ? `<a data-who="${esc(f.id)}">${esc(f.name)}</a>` : `<b>${esc(f.name)}</b> <small>(${T.gone})</small>`}: ${f.news.length ? f.news.map(esc).join(" ") : T.noNews}</p>`).join("") : `<p>${T.none}</p>`}` +
    `<a class="whole" href="/book" target="_blank" rel="noopener">${T.open}</a><p><small>${T.openNote}</small></p>`;
}
