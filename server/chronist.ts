// [Wording] The chronicler (class Chronist, sim.chronist): the same kind of entry is not told in the same words twice in a row.
//  • say(key, list): takes one wording after the other in mixed order; only when all have been used does it start again. It draws
//    nothing from the village's random numbers, so wordings never change what happens. What has been used is saved with the village.
//  • cause(a, b): what the two fall out over, from what they have to do with each other: the same roof, the fence between them,
//    the same trade, the family, their age, their job. The feud keeps the reason, and all later entries come back to it.
import type { Agent, Sim } from "./sim.ts";
import { C } from "./text/chronist.ts";
export class Chronist {
  /** which wordings of a list have been used (bit mask) */ private used: Record<string, number> = {};
  constructor(private s: Sim) {}
  save() { return { used: this.used }; }
  load(d?: ReturnType<Chronist["save"]>) { this.used = { ...(d?.used ?? {}) }; }
  private hash(t: string): number { let h = 2166136261; for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 16777619); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); return (h ^ (h >>> 12)) >>> 0; }
  say(key: string, list: string[]): string {
    const n = list.length; if (n < 2) return list[0] ?? "";
    let mask = this.used[key] ?? 0, free = list.map((_, i) => i).filter((i) => !(mask & (1 << i)));
    if (!free.length) { const last = mask >>> 26; mask = 0; free = list.map((_, i) => i).filter((i) => i !== last); }
    const i = free[this.hash(`${key}:${this.s.dayAbs()}:${mask}:${list[0]}`) % free.length]!;
    this.used[key] = ((mask & 0x3ffffff) | (1 << i) | (i << 26)) >>> 0; return list[i]!;
  }
  cause(a: Agent, b: Agent): string {
    const s = this.s, c = C.cause, ha = s.bById.get(a.info.homeId), hb = s.bById.get(b.info.homeId), P: [string, string[], number][] = [["any", c.any, 2]];
    if (ha && ha === hb) P.push(["home", c.home, 5]); else if (ha && hb && Math.hypot(ha.x - hb.x, ha.y - hb.y) <= 8) P.push(["near", c.near, 4]);
    if (s.related(a, b) && ha !== hb) P.push(["kin", c.kin, 4]);
    if (a.info.job === b.info.job && a.info.job !== "child") P.push(["trade", c.trade, 3]);
    if (Math.abs(s.age(a) - s.age(b)) > 28) P.push(["age", c.age, 2]);
    for (const x of [a, b]) { const L = c.job[x.info.job]; if (L && a.info.job !== b.info.job) P.push([`job:${x.info.job}`, L, 2]); }
    let r = this.hash(`${s.pair(a, b)}:${s.dayAbs()}`) % P.reduce((n, p) => n + p[2], 0);
    for (const [k, L, w] of P) { if ((r -= w) < 0) return this.say(`cause:${k}`, L); }
    return this.say("cause:any", c.any);
  }
  /** a reason that is only a noun ("a spilled mug") gets the words that join it to a sentence */
  because(why: string): string { return !why || why.startsWith(" ") ? why : C.because(why); }
}
