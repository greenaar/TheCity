// [Watch room] The night watch's own house by the well (server/wache.ts, class Wache, sim.wache).
//  • As soon as the parish pays a night watch (gilden.ts), a small stone house goes up beside the well. Watchmen, carpenters and volunteers build it for
//    a wage, in about a week; if nobody has time it still goes on slowly.
//  • At night the watchmen come in now and then to warm their hands; whoever sits there still counts as on duty (life.nightWatch).
//  • Two cells in the back: quarrellers sit there until the village has a town hall (recht.lockUp).
import type { Building } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import { Rng } from "./rng.ts";
import { T } from "./text/wache.ts";

export const WACHE = { /** minutes of work */ work: 4200, /** share per day without anybody helping */ slow: 0.05, room: 3, wage: 0.025, coins: 40, retry: 12, warm: 0.22 };
export interface WacheSave { v: 1; next: number; from?: { day: number; at: number } }

export class Wache {
  private next = 0; /** when and at which progress the count began */ private from?: WacheSave["from"]; private r = new Rng(1);
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 271 + 3 + Math.floor(this.s.T)); }
  save(): WacheSave { return { v: 1, next: this.next, from: this.from }; }
  load(d?: WacheSave) { this.next = d?.next ?? 0; this.from = d?.from; this.reseed(); }
  private site(): Building | undefined { return this.s.buildings.find((b) => b.kind === "wachstube"); }
  /** the finished room */
  room(): Building | undefined { const b = this.site(); return b && b.construction === undefined ? b : undefined; }
  daily() {
    const s = this.s, d = s.dayAbs(), b = this.site();
    if (b) {
      if (b.construction === undefined) return; this.progress(b, WACHE.slow); return;
    }
    if (d < this.next || !s.gilden.hasWatch() || s.krank.quarantine) return; this.next = d + WACHE.retry;
    if (!s.entw.placeBuilding({ id: "wachstube", name: T.name, bld: { kind: "wachstube", w: 2, h: 2, near: "well" } })) return;
    s.treasury = Math.max(0, s.treasury - Math.min(WACHE.coins, s.treasury * 0.2)); s.addChron("event", T.begun, [], 0);
  }
  private progress(b: Building, n: number, by?: Agent) {
    const s = this.s, d = s.T / 1440; this.from ??= { day: d, at: b.construction ?? 0 }; b.construction = (b.construction ?? 0) + n;
    if (b.construction >= 0.99) { delete b.construction; delete b.site; this.from = undefined; s.addChron("event", T.open, [], 0); } else { b.construction = Math.round(b.construction * 1000) / 1000; s.entw.siteInfo(b, this.from.day, this.from.at, b.construction, by); }
    s.outbox.push({ type: "building", building: b });
  }
  /** sim.decide, during the day: a few hours at the building site */
  build(a: Agent): boolean {
    const s = this.s, b = this.site(), h = s.hour(); if (!b || b.construction === undefined || h < 7.5 || h > 16.5 || s.isSunday() || s.age(a) < 16 || s.age(a) > 68 || s.entw.isVisitor(a) || s.krank.quarantine) return false;
    if (!this.r.chance(["watchman", "carpenter", "brickmaker", "miner", "woodcutter"].includes(a.info.job) ? 0.3 : 0.04) || s.living().filter((x) => x.task?.kind === "wache_bau").length >= WACHE.room) return false;
    const dur = this.r.range(90, 170); s.assign(a, { kind: "wache_bau", activity: "working", duration: dur, intentWalk: T.buildWalk, intentDo: this.r.pick(T.build), dest: b.door, wander: { tiles: s.neighbourTiles(b.door, 1), next: 0 }, carryDo: "tools",
      onDone: (x) => { if (b.construction === undefined || !x.alive) return; const w = Math.min(s.treasury, dur * WACHE.wage); s.treasury -= w; x.coins += w; this.progress(b, dur / WACHE.work, x); } }); return true;
  }
  /** life.watchShift, at night: a quarter of an hour by the stove */
  warm(a: Agent): boolean {
    const s = this.s, b = this.room(); if (!b || !this.r.chance(WACHE.warm)) return false;
    s.assign(a, s.taskHelpers(a).inside(b, "idle", this.r.range(15, 30), T.walk, this.r.pick(T.warm), { kind: "wachstube" })); return true;
  }
}
