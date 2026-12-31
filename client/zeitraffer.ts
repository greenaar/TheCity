// [Time-lapse] The village season by season (GET /timelapse, server/zeitraffer.ts): own button in the top bar, a panel with a small map,
// a slider, play / pause and what happened in that season. Tiles are drawn on a canvas, one square each.
import type { TimelapseFrame, TimelapseView } from "../shared/protocol.ts";
import { ico } from "./icons.ts";
import { T } from "./text/zeitraffer.ts";

const COL: Record<string, string> = { g: "#8fb35e", m: "#a4c26a", f: "#47763f", w: "#4f93b8", s: "#dcc890", r: "#9a958a", a: "#d9b95a", R: "#b79a70", P: "#cdb896", p: "#ab9560", "?": "#e4d6b0" };
const BLD = ["#a8452e", "#7a4a24", "#5c3a6a", "#c8a060"];
const $ = (id: string) => document.getElementById(id)!;
let frames: TimelapseFrame[] = [], maps: string[][] = [], at = 0, timer = 0;

/** every frame as a full list of tile codes */
export function expand(F: TimelapseFrame[]): string[][] {
  const out: string[][] = [];
  for (const f of F) { const t = f.base !== undefined ? [...f.base.replace(/(\D)(\d+)/g, (_m, c: string, n: string) => c.repeat(Number(n)))] : [...(out[out.length - 1] ?? [])]; const d = f.diff ?? []; for (let i = 0; i < d.length; i += 2) t[d[i] as number] = d[i + 1] as string; out.push(t); }
  return out;
}
const CSS = `
#raffer { position: fixed; top: 77px; left: 50%; transform: translateX(-50%); width: min(780px, 94vw); max-height: calc(100vh - 96px); display: none; flex-direction: column; z-index: 9; border-radius: 6px; overflow: hidden; color: #2e2216;
  background: linear-gradient(180deg, #f4e8c8, #ead9b0); box-shadow: 0 0 0 6px rgba(236,200,120,.35), 0 18px 50px rgba(20,14,8,.5); border: 1px solid #120c07; outline: 5px solid #3a281a; font-family: var(--serif); font-size: 15px; }
#raffer.open { display: flex; }
#raffer .rbar, #raffer .rctl { display: flex; align-items: center; gap: 10px; padding: 8px 12px; }
#raffer .rbar { border-bottom: 1px solid rgba(90,60,20,.25); }
#raffer .rbar b { font-size: 17px; } #raffer .rbar span { flex: 1; color: #5a4630; font-size: 13.5px; }
#raffer button { color: #3b2c1e; background: rgba(90,60,20,.08); border-color: rgba(90,60,20,.3); }
#raffer button:hover { background: rgba(90,60,20,.18); }
#raffer canvas { display: block; margin: 10px auto 2px; max-width: calc(100% - 24px); max-height: 56vh; image-rendering: pixelated; border: 1px solid rgba(59,44,30,.5); }
#raffer .rctl input { flex: 1; min-width: 0; accent-color: #8a3a22; }
#raffer ul { margin: 0; padding: 0 16px 12px 30px; font-size: 13.5px; line-height: 1.4; overflow-y: auto; min-height: 84px; }
#raffer .rmsg { padding: 26px 24px; line-height: 1.5; }
`;

export function initZeitraffer() {
  const st = document.createElement("style"); st.textContent = CSS; document.head.appendChild(st);
  const btn = document.createElement("button"); btn.id = "rafferBtn"; btn.className = "tb"; btn.title = T.tip; btn.innerHTML = `${ico("timelapse")}<span class="tl">${T.btn}</span>`;
  const dash = document.getElementById("dashBtn"); if (dash?.parentElement) dash.parentElement.insertBefore(btn, dash); else document.getElementById("topbar")?.appendChild(btn);
  const p = document.createElement("section"); p.id = "raffer";
  p.innerHTML = `<div class="rbar"><b id="rWhen"></b><span id="rWho"></span><button id="rClose" class="x" title="${T.close}" aria-label="${T.close}">${ico("close")}</button></div><div class="rmsg" id="rMsg"></div><div id="rBody"><canvas id="rMap"></canvas><div class="rctl"><button id="rPlay"></button><input id="rAt" type="range" min="0" step="1" aria-label="${T.slider}"></div><ul id="rEv"></ul></div>`;
  document.body.appendChild(p);
  const shut = () => { stop(); p.classList.remove("open"); btn.classList.remove("on"); };
  btn.onclick = () => { if (p.classList.contains("open")) { shut(); return; } p.classList.add("open"); btn.classList.add("on"); void load(); };
  $("rClose").onclick = shut; addEventListener("keydown", (e: KeyboardEvent) => { if (e.key === "Escape" && p.classList.contains("open")) shut(); });
  ($("rAt") as HTMLInputElement).oninput = (e) => { stop(); at = Number((e.target as HTMLInputElement).value); draw(); };
  $("rPlay").onclick = () => { if (timer) stop(); else play(); };
}
function play() { if (at >= frames.length - 1) at = 0; draw(); timer = window.setInterval(() => { if (at >= frames.length - 1) { stop(); return; } at++; draw(); }, 700); playLabel(); }
function stop() { if (timer) clearInterval(timer); timer = 0; playLabel(); }
function playLabel() { const b = $("rPlay"); b.innerHTML = ico(timer ? "pause" : "play"); b.title = timer ? T.pause : T.play; b.setAttribute("aria-label", b.title); }
async function load() {
  let bad = false; try { const r = await fetch("/timelapse", { cache: "no-store" }); if (!r.ok) throw 0; frames = ((await r.json()) as TimelapseView).frames; maps = expand(frames); } catch { bad = true; frames = []; }
  const none = bad || !frames.length; $("rMsg").textContent = bad ? T.fail : frames.length < 2 ? T.few : ""; $("rMsg").style.display = frames.length < 2 ? "" : "none"; $("rBody").style.display = none ? "none" : "";
  if (none) { $("rWhen").textContent = T.btn; $("rWho").textContent = ""; return; }
  const s = $("rAt") as HTMLInputElement; s.max = String(frames.length - 1); at = frames.length - 1; draw(); playLabel(); if (frames.length > 1) play();
}
function draw() {
  const f = frames[at], t = maps[at]; if (!f || !t) return;
  const last = frames[frames.length - 1]!, dx = (last.ox ?? 0) - (f.ox ?? 0), dy = (last.oy ?? 0) - (f.oy ?? 0); // [Growth] the village stays where it is, the land grows around it
  const cv = $("rMap") as HTMLCanvasElement, W = Math.max(...frames.map((q) => q.w)), H = Math.max(...frames.map((q) => q.h)), k = Math.max(4, Math.floor(760 / W)); if (cv.width !== W * k || cv.height !== H * k) { cv.width = W * k; cv.height = H * k; }
  const c = cv.getContext("2d")!, before = at && frames[at - 1]!.w === f.w && frames[at - 1]!.h === f.h ? maps[at - 1] : undefined; c.fillStyle = COL["?"]!; c.setTransform(1, 0, 0, 1, 0, 0); c.fillRect(0, 0, cv.width, cv.height); c.setTransform(1, 0, 0, 1, dx * k, dy * k);
  for (let i = 0; i < t.length; i++) { const x = i % f.w, y = (i / f.w) | 0; c.fillStyle = COL[t[i]!] ?? COL.g!; c.fillRect(x * k, y * k, k, k); if (before && before[i] === "?" && t[i] !== "?") { c.fillStyle = "rgba(255,240,170,.35)"; c.fillRect(x * k, y * k, k, k); } }
  const old = new Set((frames[at - 1]?.b ?? []).map((b) => `${b[0]},${b[1]}`));
  for (const b of f.b) { const [x, y, w, h, n] = b as [number, number, number, number, number]; c.fillStyle = BLD[n] ?? BLD[2]!; c.fillRect(x * k + 1, y * k + 1, w * k - 2, h * k - 2); if (at && !old.has(`${x},${y}`)) { c.strokeStyle = "#fff6c8"; c.lineWidth = 2; c.strokeRect(x * k, y * k, w * k, h * k); } }
  $("rWhen").textContent = T.when((["spring", "summer", "autumn", "winter"] as const)[Math.floor((f.day % 360) / 90)]!, Math.floor(f.day / 360) + 1); $("rWho").textContent = T.people(f.people, f.b.length);
  ($("rAt") as HTMLInputElement).value = String(at); const ul = $("rEv"); ul.replaceChildren(...(f.ev.length ? f.ev : [T.quiet]).map((e) => { const li = document.createElement("li"); li.textContent = e; return li; }));
}
