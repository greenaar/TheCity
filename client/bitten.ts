// [Petitions] The panel with the villagers' dilemmas. Nothing of it shows until petitions are switched on (game menu → Settings, off by default).
import type { ClientMsg, PetitionView } from "../shared/protocol.ts";
import { select } from "./ui3d.ts";
import { S } from "./state.ts";
import { T } from "./text/bitten.ts";
import { ico } from "./icons.ts";

let send: (m: ClientMsg) => void = () => {}, box: HTMLElement, btn: HTMLElement, key = "", open = false; const waiting = new Set<number>();
export function initPetitions(s: (m: ClientMsg) => void) {
  send = s; btn = document.createElement("button"); btn.id = "petBtn"; btn.className = "tb"; btn.title = T.tip; btn.style.display = "none"; document.getElementById("gameBtn")!.before(btn);
  box = document.createElement("aside"); box.id = "petPanel"; box.className = "card"; document.body.append(box); btn.onclick = () => { open = !open; key = ""; drawPetitions(); };
}
/** god password; asked for once like in god mode */
export function password(): string { let p = localStorage.getItem("thecity.godpw") ?? ""; if (!p) { p = prompt(T.password) ?? ""; if (p) localStorage.setItem("thecity.godpw", p); } return p; }
export function drawPetitions() {
  const v: PetitionView | undefined = S.stats?.petitions; if (!btn) return; btn.style.display = v?.on ? "" : "none"; if (!v?.on) { open = false; box.classList.remove("open"); key = ""; return; }
  for (const id of [...waiting]) if (!v.open.some((p) => p.id === id)) waiting.delete(id);
  const L = v.open.filter((p) => !waiting.has(p.id)), k = JSON.stringify([open, L, v.answered, v.trust]); if (k === key) return; key = k;
  btn.innerHTML = `${ico("petition")}<span class="tl"></span>${L.length ? `<b class="petN">${L.length}</b>` : ""}`; btn.querySelector(".tl")!.textContent = T.title; btn.classList.toggle("on", open); box.classList.toggle("open", open); if (!open) return;
  box.textContent = ""; const el = (tag: string, cls: string, text: string, to: HTMLElement) => { const e = document.createElement(tag); e.className = cls; e.textContent = text; to.append(e); return e; };
  el("div", "petH", T.title, box); if (!L.length) el("p", "dim", T.none, box);
  for (const p of L) { const c = el("section", p.grave ? "pet grave" : "pet", "", box); el("p", "petT", p.text, c); const row = el("div", "petO", "", c); for (const o of p.options) { const b = el("button", "", o.label, row); b.onclick = () => { const pw = password(); if (!pw) return; waiting.add(p.id); send({ type: "answer", id: p.id, choice: o.key, pw }); key = ""; drawPetitions(); }; } const f = el("div", "petF dim", T.days(p.days), c), who = el("button", "petW", p.name, f); who.onclick = () => select(p.who, true); }
  el("p", "dim petS", T.sum(v.answered, v.silent, v.trust), box);
}
/** the password was wrong: show the questions again */
export function petitionsRefused() { waiting.clear(); key = ""; }
