// [Book] The village book (server/buch.ts, class Buch, sim.buch).
//  • Annals: at every change of season what mattered is written down for good (the chronicle itself only keeps the last 600 entries):
//    people, births, deaths, arrivals, new laws, finished projects and the best stories. Older worlds start with what the chronicle still holds.
//  • GET /book: the whole history as one printable page: a chapter per year with a map, family trees, a page for everybody who was talked about.
//  • GET /away?since=<village minute>&ids=a,b: what happened since a visitor was last here, and to the people they follow.
import { DAYS_PER_YEAR, MINUTES_PER_DAY, type AwayView, type ChronicleEntry } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import { HYP } from "./knowledge.ts";
import { PROJECT } from "./wissensbaum.ts";
import { MOVED_ON, isDeparture } from "./text/sim.ts";
import { unpack } from "./zeitraffer.ts";
import { LANG } from "../shared/i18n.ts";
import { T } from "./text/buch.ts";

export const BUCH = { best: 6, people: 24, trees: 6, away: 8, most: 400 };
const WEIGHT: Partial<Record<ChronicleEntry["kind"], number>> = { event: 2.6, festival: 2.3, discovery: 2.3, conflict: 1.6, arrival: 1.4, wesen: 2, misc: 0.4 };
export interface Annal { q: number; people: number; born: number; died: number; came: number; laws: string[]; built: string[]; best: { d: number; t: string }[] }
export interface BuchSave { v: 1; annals: Annal[]; seen: { laws: number; built: Record<string, number>; day: number } }
const esc = (t: string) => t.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const COL: Record<string, string> = { g: "#8fb35e", m: "#a4c26a", f: "#47763f", w: "#4f93b8", s: "#dcc890", r: "#9a958a", a: "#d9b95a", R: "#b79a70", P: "#cdb896", p: "#ab9560" };
const day = (e: { year: number; day: number }) => (e.year - 1) * DAYS_PER_YEAR + e.day - 1;

export class Buch {
  annals: Annal[] = []; private seen = { laws: 0, built: {} as Record<string, number>, day: 0 };
  constructor(private s: Sim) {}
  save(): BuchSave { return { v: 1, annals: this.annals, seen: this.seen }; }
  load(d?: BuchSave) { this.annals = d?.annals ?? []; this.seen = d?.seen ?? { laws: 0, built: {}, day: 0 }; }
  /** the best of these entries, in order of time; two with nearly the same words count once */
  private pick(L: ChronicleEntry[], n: number, kinds = WEIGHT): ChronicleEntry[] {
    const seen = new Set<string>(), out: { e: ChronicleEntry; w: number; i: number }[] = [];
    L.map((e, i) => ({ e, i, w: (kinds[e.kind] ?? 0) + Math.min(0.5, e.text.length / 500) + (e.agentIds.length ? 0.2 : 0) })).filter((x) => x.w > 0.5).sort((a, b) => b.w - a.w).forEach((x) => { const k = x.e.text.replace(/[^\p{L} ]/gu, "").split(" ").filter((w) => w.length > 5 && w[0] === w[0]!.toLowerCase()).slice(0, 3).join(" "); if (out.length < n && !seen.has(k)) { seen.add(k); out.push(x); } });
    return out.sort((a, b) => a.i - b.i).map((x) => x.e);
  }
  daily() { const d = this.s.dayAbs(); if (d > 0 && d % 90 === 0) this.close(d); }
  /** write down the season that has just ended */
  private close(d: number) {
    const s = this.s, q = d / 90 - 1, from = d - 90; if (this.annals.some((a) => a.q === q)) return; const L = s.chronicle.filter((e) => day(e) >= from && day(e) < d), A = [...s.agents.values()], at = (m?: number) => m !== undefined && m >= from * MINUTES_PER_DAY && m < d * MINUTES_PER_DAY;
    const built: string[] = []; for (const [id, n] of Object.entries(s.entw.built)) if (n > (this.seen.built[id] ?? 0)) { this.seen.built[id] = n; built.push(PROJECT.get(id)?.name ?? id); }
    const laws = s.discovered.slice(this.seen.laws).map((id) => HYP.get(id)?.short ?? id); this.seen.laws = s.discovered.length;
    this.annals.push({ q, people: s.living().length, born: A.filter((a) => a.info.parents.length && at(a.birthAbs)).length, died: A.filter((a) => !a.alive && at(a.deathAbs) && !isDeparture(a.cause)).length, came: L.filter((e) => e.kind === "arrival").length, laws, built, best: this.pick(L, BUCH.best).map((e) => ({ d: day(e), t: e.text })) });
    if (this.annals.length > BUCH.most) this.annals.shift();
  }

  // ------------------------------------------------------------ while you were away
  away(since: number, ids: string[]): AwayView {
    const s = this.s, now = s.T, A = [...s.agents.values()], from = Math.max(0, Math.min(since, now)), d0 = Math.floor(from / MINUTES_PER_DAY), L = s.chronicle.filter((e) => day(e) >= d0), at = (m?: number) => m !== undefined && m >= from && m <= now;
    const people = ids.slice(0, 20).map((id) => s.agents.get(id)).filter((a): a is Agent => !!a).map((a) => ({ id: a.info.id, name: a.info.name, alive: a.alive, news: L.filter((e) => e.kind !== "misc" && e.agentIds.slice(0, 3).includes(a.info.id)).slice(-4).map((e) => e.text) }));
    return { T: Math.floor(now), days: Math.floor(now / MINUTES_PER_DAY) - d0, people: s.living().length, born: A.filter((a) => a.info.parents.length && at(a.birthAbs)).map((a) => a.info.name).slice(0, 12), died: A.filter((a) => !a.alive && at(a.deathAbs) && !isDeparture(a.cause)).map((a) => a.info.name).slice(0, 12), left: A.filter((a) => !a.alive && at(a.deathAbs) && isDeparture(a.cause) && a.cause !== MOVED_ON).length, top: this.pick(L, BUCH.away).map((e) => ({ year: e.year, day: e.day, text: e.text })), follow: people };
  }

  // ------------------------------------------------------------ the printed book
  private maps(): Map<number, string> {
    const out = new Map<number, string>(); let t: string[] = [];
    for (const f of this.s.zeitraffer.frames) {
      t = f.base !== undefined ? [...unpack(f.base)] : t; const D = f.diff ?? []; for (let i = 0; i < D.length; i += 2) t[D[i] as number] = D[i + 1] as string;
      const y = Math.floor(f.day / DAYS_PER_YEAR); if (!f.b.length || (out.has(y) && f.day % DAYS_PER_YEAR < 180)) continue;
      // only the part people live in, with some land around it
      const x0 = Math.max(0, Math.min(...f.b.map((b) => b[0]!)) - 8), y0 = Math.max(0, Math.min(...f.b.map((b) => b[1]!)) - 6), x1 = Math.min(f.w, Math.max(...f.b.map((b) => b[0]! + b[2]!)) + 8), y1 = Math.min(f.h, Math.max(...f.b.map((b) => b[1]! + b[3]!)) + 6);
      let r = ""; for (let yy = y0; yy < y1; yy++) for (let x = x0; x < x1;) { const c = t[yy * f.w + x]!; let n = 1; while (x + n < x1 && t[yy * f.w + x + n] === c) n++; if (COL[c]) r += `<path fill="${COL[c]}" d="M${x} ${yy}h${n}v1h-${n}z"/>`; x += n; }
      for (const b of f.b) r += `<path fill="${["#a8452e", "#7a4a24", "#5c3a6a", "#c8a060"][b[4]!] ?? "#5c3a6a"}" d="M${b[0]} ${b[1]}h${b[2]}v${b[3]}h-${b[2]}z"/>`;
      out.set(y, `<figure><svg viewBox="${x0} ${y0} ${x1 - x0} ${y1 - y0}" shape-rendering="crispEdges">${r}</svg><figcaption>${esc(T.map(y + 1, f.people, f.b.length))}</figcaption></figure>`);
    }
    return out;
  }
  private life(a: Agent) { const y = (m: number) => Math.floor(m / (DAYS_PER_YEAR * MINUTES_PER_DAY)) + 1, b = a.birthAbs < 0 ? "" : `* ${y(a.birthAbs)}`, e = a.alive ? "" : a.deathAbs !== undefined ? `${isDeparture(a.cause) ? "→" : "†"} ${y(a.deathAbs)}` : ""; return [b, e].filter(Boolean).join(", "); }
  /** families with the most descendants, as nested lists */
  private trees(): string {
    const A = [...this.s.agents.values()], kids = new Map<string, Agent[]>(); for (const a of A) for (const p of a.info.parents) kids.set(p, [...(kids.get(p) ?? []), a]);
    const count = (a: Agent, seen = new Set<string>()): number => (kids.get(a.info.id) ?? []).reduce((n, k) => seen.has(k.info.id) ? n : (seen.add(k.info.id), n + 1 + count(k, seen)), 0);
    const done = new Set<string>(), item = (a: Agent, deep: number): string => { done.add(a.info.id); const K = (kids.get(a.info.id) ?? []).filter((k) => !done.has(k.info.id)).sort((p, q) => p.birthAbs - q.birthAbs), mates = [...new Set((kids.get(a.info.id) ?? []).flatMap((k) => k.info.parents).filter((p) => p !== a.info.id))].map((p) => this.s.agents.get(p)).filter((x): x is Agent => !!x); for (const m of mates) done.add(m.info.id); const l = this.life(a); return `<li><b>${esc(a.info.name)}</b>${l ? ` <small>${esc(l)}</small>` : ""}${mates.length ? ` ⚭ ${mates.map((m) => esc(m.info.name)).join(", ")}` : ""}${K.length && deep < 6 ? `<ul>${K.map((k) => item(k, deep + 1)).join("")}</ul>` : ""}</li>`; };
    const roots = A.filter((a) => !a.info.parents.some((p) => this.s.agents.has(p))).map((a) => ({ a, n: count(a) })).filter((x) => x.n > 1).sort((p, q) => q.n - p.n); let out = "", n = 0;
    for (const { a } of roots) { if (n >= BUCH.trees) break; if (done.has(a.info.id)) continue; n++; out += `<ul class="tree">${item(a, 0)}</ul>`; } return out;
  }
  html(): string {
    const s = this.s, M = this.maps(), years = new Map<number, Annal[]>(); for (const a of this.annals) { const y = Math.floor(a.q / 4); years.set(y, [...(years.get(y) ?? []), a]); } const p = (t: string) => `<p>${esc(t)}</p>`; let body = "";
    const now = Math.floor(s.dayAbs() / DAYS_PER_YEAR), fresh = s.chronicle.filter((e) => day(e) >= Math.floor(s.dayAbs() / 90) * 90);
    for (let y = 0; y <= now; y++) {
      const L = years.get(y) ?? []; if (!L.length && y !== now) continue; body += `<section><h2>${esc(T.year(y + 1))}</h2>${M.get(y) ?? ""}`;
      for (const a of L) body += `<h3>${esc(T.season[a.q % 4]!)}</h3><p class="sum">${esc(T.sum(a.people, a.born, a.died))}</p>${a.best.map((b) => p(b.t)).join("")}${a.laws.length ? `<p class="sum">${esc(T.laws(a.laws))}</p>` : ""}${a.built.length ? `<p class="sum">${esc(T.built(a.built))}</p>` : ""}`;
      if (y === now && fresh.length) body += `<h3>${esc(T.now(T.season[Math.floor(s.dayAbs() / 90) % 4]!))}</h3>${this.pick(fresh, BUCH.best).map((e) => p(e.text)).join("")}`; body += "</section>";
    }
    const A = [...s.agents.values()], told = A.map((a) => ({ a, L: s.familie.detail(a).story })).filter((x) => x.L.length > 3).sort((p, q) => q.L.length - p.L.length || p.a.birthAbs - q.a.birthAbs).slice(0, BUCH.people), gone = A.filter((a) => !a.alive && a.deathAbs !== undefined && !isDeparture(a.cause)).sort((p, q) => p.deathAbs! - q.deathAbs!), trees = this.trees();
    return `<!doctype html><html lang="${LANG}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(T.title)}</title><style>${CSS}</style></head><body><header><h1>${esc(T.title)}</h1><p>${esc(T.sub(now + 1, s.living().length))}</p><button onclick="print()">${esc(T.print)}</button></header>${body}${trees ? `<section><h2>${esc(T.families)}</h2>${trees}</section>` : ""}${told.length ? `<section><h2>${esc(T.people)}</h2>${told.map((x) => `<article><h3>${esc(x.a.info.name)}</h3>${x.L.map(p).join("")}</article>`).join("")}</section>` : ""}${gone.length ? `<section><h2>${esc(T.gone)}</h2><p class="gone">${gone.map((a) => `${esc(a.info.name)} <small>${esc(this.life(a))}</small>`).join(" · ")}</p></section>` : ""}</body></html>`;
  }
}
const CSS = `body{margin:0 auto;max-width:44rem;padding:2rem 1.2rem 5rem;background:#f4e8c8;color:#2e2216;font:17px/1.55 Georgia,"Times New Roman",serif}header{text-align:center;padding:3rem 0 2rem;border-bottom:3px double #8a6a3a}h1{font-size:2.3rem;margin:0 0 .3rem}h2{font-size:1.6rem;margin:3rem 0 .6rem;border-bottom:1px solid #b89a60;color:#6a2a1a}h3{margin:1.6rem 0 .3rem;font-size:1.12rem}p{margin:.45rem 0}.sum{color:#6a5434;font-style:italic;font-size:.92rem}figure{margin:1rem 0}svg{width:100%;height:auto;border:1px solid #8a6a3a;background:#e4d6b0;display:block}figcaption{font-size:.85rem;color:#6a5434;text-align:center;padding-top:.3rem}ul{margin:.1rem 0;padding-left:1.3rem;list-style:none;border-left:1px solid #c8ac74}ul.tree{border:0;padding:0;margin:1rem 0 1.6rem}small{color:#7a6444}button{font:inherit;padding:.4rem 1rem;border:1px solid #8a6a3a;border-radius:4px;background:#ead9b0;cursor:pointer}article{break-inside:avoid}@media print{body{background:none;padding:0;font-size:11pt}button{display:none}h2{break-after:avoid}section{break-before:page}svg{print-color-adjust:exact;-webkit-print-color-adjust:exact}}`;
