// [Time-lapse] A small picture of the map every season (server/zeitraffer.ts, class Zeitraffer, sim.zeitraffer), served as GET /timelapse.
//  • A frame holds one character per tile, the buildings, the number of people and what happened since the frame before.
//    Only the first frame and frames after the map has grown are complete; the others list the tiles that changed.
//  • It starts on the day this version goes live; what happened before was never drawn.
//  • At most MOST frames are kept: after that every second old one is merged into the next.
import type { TimelapseFrame, TimelapseView } from "../shared/protocol.ts";
import type { Sim } from "./sim.ts";

export const RAFFER = { most: 160, events: 4 };
const CODE: Record<string, string> = { grass: "g", meadow: "m", forest: "f", water: "w", sand: "s", rock: "r", field: "a", road: "R", plaza: "P" };
const WEIGHT: Partial<Record<string, number>> = { festival: 3, discovery: 3, event: 2, death: 1, conflict: 2, arrival: 1 };
export interface RafferSave { v: 1; frames: TimelapseFrame[]; last: string; seen: number }
/** "aaab" → "a3b" (single characters stay as they are) */
export function pack(s: string) { return s.replace(/(.)\1+/g, (m, c: string) => c + m.length); }
export function unpack(s: string) { return s.replace(/(\D)(\d+)/g, (_m, c: string, n: string) => c.repeat(Number(n))); }

export class Zeitraffer {
  frames: TimelapseFrame[] = [];
  private last = ""; private seen = 0;
  constructor(private s: Sim) {}
  save(): RafferSave { return { v: 1, frames: this.frames, last: pack(this.last), seen: this.seen }; }
  load(d?: RafferSave) { this.frames = d?.frames ?? []; this.last = d ? unpack(d.last) : ""; this.seen = d?.seen ?? this.stamp(); }
  /** position in time of the newest chronicle entry that has been looked at */
  private stamp() { const e = this.s.chronicle[this.s.chronicle.length - 1]; return e ? (e.year - 1) * 360 + e.day : 0; }
  daily() { if (!this.frames.length || this.s.dayAbs() % 90 === 0) this.shoot(); }
  private tiles(): string {
    const m = this.s.map, K = this.s.land.known, trod = new Set((m.trodden ?? []).filter((t) => t % 4 >= 2).map((t) => t >> 2)); let out = "";
    for (let i = 0; i < m.terrain.length; i++) out += !K[i] ? "?" : trod.has(i) && m.terrain[i] !== "road" ? "p" : CODE[m.terrain[i]!] ?? "g";
    return out;
  }
  shoot() {
    const s = this.s, m = s.map, d = s.dayAbs(), now = this.tiles(), p = this.frames[this.frames.length - 1]; if (p?.day === d) return;
    const from = this.seen; this.seen = this.stamp();
    const ev = s.chronicle.filter((e) => (e.year - 1) * 360 + e.day > from && WEIGHT[e.kind]).map((e, i) => ({ e, v: WEIGHT[e.kind]! + i * 0.001 })).sort((a, b) => b.v - a.v).slice(0, RAFFER.events).sort((a, b) => a.v % 1 - b.v % 1).map((o) => o.e.text);
    const whole = !p || p.w !== m.width || p.h !== m.height, diff: (number | string)[] = [];
    if (!whole) for (let i = 0; i < now.length; i++) if (now[i] !== this.last[i]) diff.push(i, now[i]!);
    this.frames.push({ day: d, ...(m.ox ? { ox: m.ox } : {}), ...(m.oy ? { oy: m.oy } : {}), w: m.width, h: m.height, people: s.living().length, ...(whole ? { base: pack(now) } : { diff }), b: s.buildings.map((b) => [b.x, b.y, b.w, b.h, b.construction !== undefined ? 3 : b.kind === "house" ? 0 : b.kind === "farm" ? 1 : 2]), ev });
    this.last = now; if (this.frames.length > RAFFER.most) this.thin();
  }
  /** merge every second frame of the older half into the one after it */
  private thin() {
    const F = this.frames, out: TimelapseFrame[] = [];
    for (let i = 0; i < F.length; i++) {
      const a = F[i]!, b = F[i + 1];
      if (i > 0 && i < F.length / 2 && i % 2 === 1 && b && !a.base && !b.base) { const M = new Map<number, string>(); for (const D of [a.diff!, b.diff!]) for (let k = 0; k < D.length; k += 2) M.set(D[k] as number, D[k + 1] as string); F[i + 1] = { ...b, diff: [...M].flat(), ev: [...a.ev, ...b.ev].slice(0, RAFFER.events) }; }
      else out.push(a);
    }
    this.frames = out;
  }
  view(): TimelapseView { return { frames: this.frames }; }
}
