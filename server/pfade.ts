// [Paths] Where many people walk across the grass, a path appears by itself (server/pfade.ts, class Pfade, sim.pfade).
//  • Every step onto a tile of grass, meadow or forest floor wears it down a little; what nobody walks on grows over again.
//    The wear settles where both balance: about three people a day keep a faint trail, six a clear one, fifteen a bare path.
//    It takes weeks to wear a path and a season or two until the grass has closed again.
//  • Three stages (faint, clear, bare). People walk faster on a path and like to take it, so paths gather traffic.
//  • WorldMap.trodden carries the stages to the client as tile * 4 + stage; changes go out as the message "paths".
import type { Agent, Sim } from "./sim.ts";

export const PFAD = {
  /** wear per step on fresh grass, share that grows over per day (in winter nothing grows, but nothing is seen either) */
  step: 0.0035, regrow: 0.013, regrowWinter: 0.005,
  /** wear at which the stages begin; a stage is only lost `keep` below that */
  stage: [0.42, 0.62, 0.8], keep: 0.08,
  /** below this a tile is forgotten */
  gone: 0.003,
};
const GREEN = new Set(["grass", "meadow", "forest"]);
export interface PfadeSave { v: 1; w: number[] }

export class Pfade {
  /** tile → wear 0..1 */
  wear = new Map<number, number>();
  private stage = new Map<number, number>();
  private at = new Map<string, number>();
  constructor(private s: Sim) {}
  save(): PfadeSave { return { v: 1, w: [...this.wear].flatMap(([i, w]) => [i, Math.round(w * 1000)]) }; }
  load(d?: PfadeSave) {
    this.wear.clear(); this.stage.clear(); const w = d?.w ?? [];
    for (let k = 0; k + 1 < w.length; k += 2) this.wear.set(w[k]!, w[k + 1]! / 1000);
    for (const c of this.s.map.trodden ?? []) this.stage.set(c >> 2, c & 3);
  }
  /** 0 = grass, 1 faint, 2 clear, 3 bare */
  level(i: number): number { return this.stage.get(i) ?? 0; }
  /** sim.move: somebody is on this tile now */
  tread(a: Agent) {
    const i = Math.floor(a.y) * this.s.map.width + Math.floor(a.x); if (this.at.get(a.info.id) === i) return; this.at.set(a.info.id, i);
    if (!GREEN.has(this.s.map.terrain[i]!) || this.s.gelaende.big[i] /* [Ground] the path goes around a big stone */ || this.s.freizeit.onPlay(i % this.s.map.width, Math.floor(i / this.s.map.width))) return;
    const w = this.wear.get(i) ?? 0; this.wear.set(i, w + PFAD.step * (1 - w));
  }
  /** the map got wider: tile numbers change (land.ts) */
  moveTiles(move: (i: number) => number) {
    const m = <T>(x: Map<number, T>) => new Map([...x].map(([i, v]) => [move(i), v] as const));
    this.wear = m(this.wear); this.stage = m(this.stage); this.at.clear(); this.s.map.trodden = this.codes();
  }
  private codes() { return [...this.stage].map(([i, l]) => i * 4 + l).sort((a, b) => a - b); }
  daily() {
    const s = this.s, k = 1 - (s.season() === "winter" ? PFAD.regrowWinter : PFAD.regrow); let changed = 0;
    if (this.at.size > s.agents.size) this.at.clear();
    for (const [i, w0] of this.wear) {
      const w = w0 * k, was = this.level(i);
      if (w < PFAD.gone || !GREEN.has(s.map.terrain[i]!) || s.blocked[i]) { this.wear.delete(i); if (was) { this.stage.delete(i); changed++; } continue; }
      this.wear.set(i, w);
      let l = 0; for (let q = 0; q < 3; q++) if (w >= PFAD.stage[q]! - (was > q ? PFAD.keep : 0)) l = q + 1;
      if (l !== was) { changed++; if (l) this.stage.set(i, l); else this.stage.delete(i); }
    }
    for (const i of this.stage.keys()) if (!this.wear.has(i)) { this.stage.delete(i); changed++; }
    if (changed) { s.map.trodden = this.codes(); s.outbox.push({ type: "paths", trodden: s.map.trodden }); }
    if (this.stage.size >= 25) s.story("trampelpfade", 9999, "misc", s.pathStory(), [], 0);
  }
}
