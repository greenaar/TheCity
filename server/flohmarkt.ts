// [Flea market] Attics are cleared and other people's treasures carried home (server/flohmarkt.ts, class Flohmarkt, sim.flohmarkt).
//  • From 40 people on, every few weeks outside winter: blankets and tables on the square, from the morning to the afternoon. What one family wants to be rid of,
//    another has always been looking for.
//  • Now and then something turns up that belonged to somebody in the chronicle.
//  • Hardship, gate "flea" (reife.ts): a family heirloom (erben.ts) is sold by mistake. The council may give everybody three days to change their mind. God mode:
//    `lost_heirloom` and `attic_treasure`.
import type { FleaView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import { alive } from "./amt.ts";
import { Rng } from "./rng.ts";
import { T } from "./text/flohmarkt.ts";

export const FLOH = { people: 40, every: [32, 55] as const, hours: [9, 15] as const, stalls: 6, price: [1, 7] as const, treasure: 0.35, lost: 0.14, pause: 70, undo: 3, keep: 6 };
interface Lost { piece: number; from: string; to: string; day: number }
export interface FlohSave { v: 1; next: number; on?: { day: number; who: string[]; sold: number; seen: string[] }; n: number; sold: number; finds: string[]; losts: number; back: number; undo?: boolean; lost?: Lost; last: number }

export class Flohmarkt {
  private next = 0; on?: FlohSave["on"]; n = 0; sold = 0; finds: string[] = []; /** heirlooms sold by mistake, and how many came back */ losts = 0; back = 0; undo = false; private lost?: Lost; private last = -999; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 677 + 197 + Math.floor(this.s.T)); }
  save(): FlohSave { return { v: 1, next: this.next, on: this.on, n: this.n, sold: this.sold, finds: this.finds, losts: this.losts, back: this.back, undo: this.undo, lost: this.lost, last: this.last }; }
  load(d?: FlohSave) { this.next = d?.next ?? 0; this.on = d?.on; this.n = d?.n ?? 0; this.sold = d?.sold ?? 0; this.finds = d?.finds ?? []; this.losts = d?.losts ?? 0; this.back = d?.back ?? 0; this.undo = d?.undo ?? false; this.lost = d?.lost; this.last = d?.last ?? -999; this.reseed(); }
  open() { const h = this.s.hour(); return !!this.on && this.on.day === this.s.dayAbs() && h >= FLOH.hours[0] && h < FLOH.hours[1]; }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(); if (this.on && this.on.day < d) { const o = this.on; this.on = undefined; this.after(o); } if (this.lost && d - this.lost.day >= (this.undo ? FLOH.undo : 12)) this.settle();
    if (s.reife.people() < FLOH.people) return; if (!this.next) { this.next = d + r.int(4, 14); return; } if (d < this.next || s.season() === "winter" || s.isSunday() || s.stormUntil > s.T || s.krank.quarantine) return;
    const homes = new Map<string, Agent>(); for (const a of r.shuffle(s.living().filter((x) => s.age(x) >= 16 && !s.entw.isVisitor(x) && !x.inside?.startsWith("@")))) if (!homes.has(a.info.homeId)) homes.set(a.info.homeId, a); const L = [...homes.values()].slice(0, FLOH.stalls); if (L.length < 3) return; this.on = { day: d, who: L.map((a) => a.info.id), sold: 0, seen: [] }; this.next = d + r.int(...FLOH.every);
  }
  private after(o: NonNullable<FlohSave["on"]>) {
    const s = this.s, r = this.r, d = s.dayAbs(); if (o.sold < 2) return; this.n++; const sell = o.who.map((id) => alive(s, id)).filter((a): a is Agent => !!a), buy = o.seen.map((id) => alive(s, id)).filter((a): a is Agent => !!a && s.age(a) >= 14), lv = s.reife.level("flea");
    if (lv > 0 && d - this.last > FLOH.pause && r.chance(FLOH.lost * lv) && this.slip(sell, buy)) return;
    const old = r.chance(FLOH.treasure) || !this.n ? this.famous() : undefined, b = buy.length ? r.pick(buy) : undefined, a = sell.find((x) => x !== b); if (old && b) { const t = r.pick(T.things); this.finds.push(`${t} (${old.name}, ${old.year})`); if (this.finds.length > FLOH.keep) this.finds.shift(); s.life.addJoy(b, 0.08); s.drama.addRep(b, 0.02); s.addChron("event", s.chronist.say("flea_find", T.found.map((f) => f(b.info.name, t, old.name, old.year))), [b.info.id], 0); return; }
    s.story("flohmarkt", 20, "event", s.chronist.say("flea", T.day.map((f) => f(a?.info.name ?? "?", b?.info.name ?? "?", o.sold))), [...(a ? [a.info.id] : []), ...(b ? [b.info.id] : [])], 0);
  }
  /** somebody the chronicle remembers and who is no longer there */
  private famous(): { name: string; year: number } | undefined { const s = this.s, L = [...s.agents.values()].filter((a) => !a.alive && a.deathAbs !== undefined && s.age(a) > 30); if (!L.length) return undefined; const a = this.r.pick(L); return { name: a.info.name, year: Math.max(1, Math.floor((a.deathAbs ?? 0) / (360 * 1440)) + 1) }; }
  // ------------------------------------------------------------ hardship
  private slip(sell: Agent[], buy: Agent[]): boolean {
    const s = this.s, P = s.erben.pieces.filter((p) => alive(s, p.owner)), own = P.filter((p) => sell.some((a) => a.info.homeId === alive(s, p.owner)!.info.homeId)), p = own.length ? this.r.pick(own) : P.length ? this.r.pick(P) : undefined; if (!p) return false; const h = alive(s, p.owner)!, B = buy.filter((x) => x.info.homeId !== h.info.homeId), b = B.length ? this.r.pick(B) : s.living().find((x) => s.age(x) >= 18 && x.info.homeId !== h.info.homeId && !s.entw.isVisitor(x)); if (!b) return false;
    this.last = s.dayAbs(); this.losts++; this.lost = { piece: p.id, from: h.info.id, to: b.info.id, day: this.last }; p.owner = b.info.id; s.setEmotion(h, "sadness", 0.8); s.life.addJoy(h, -0.08); s.life.addJoy(b, 0.03); s.addChron("event", s.chronist.say("heirloom_sold", T.lost.map((f) => f(h.info.name, b.info.name, s.erben.nameOf(p)))), [h.info.id, b.info.id], 0); if (!this.undo && !s.drama.hasMotion("floh_frist")) s.drama.motion({ kind: "ext", ext: "floh_frist", prio: 4 }); return true;
  }
  /** does the buyer give it back? With the law always, otherwise if they have a heart */
  private settle() { const s = this.s, o = this.lost!, p = s.erben.pieces.find((x) => x.id === o.piece), a = alive(s, o.from), b = alive(s, o.to); this.lost = undefined; if (!p || !a || !b || p.owner !== o.to) return; const n = s.erben.nameOf(p); if (this.undo || this.r.chance(0.25 + b.info.conscience * 0.6 + (b.rel[a.info.id] ?? 0) * 0.3)) { p.owner = a.info.id; this.back++; s.life.addJoy(a, 0.1); s.setRel(a, b, (a.rel[b.info.id] ?? 0) + 0.15); s.drama.addRep(b, 0.04); s.addChron("event", s.chronist.say("heirloom_back", T.returned.map((f) => f(a.info.name, b.info.name, n))), [a.info.id, b.info.id], 0); } else { p.past.push(a.info.name); s.setRel(a, b, (a.rel[b.info.id] ?? 0) - 0.35); s.setRel(b, a, (b.rel[a.info.id] ?? 0) - 0.1); s.setEmotion(a, "anger", 0.7); s.addChron("conflict", T.kept(a.info.name, b.info.name, n), [a.info.id, b.info.id], 0); } }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true;
    this.s.drama.extMotions.floh_frist = { text: () => T.motion(FLOH.undo), lean: (a) => a.info.conscience * 0.5 + a.info.temperament.anxiety * 0.3 - (a.info.job === "merchant" ? 0.6 : 0) - 0.1, apply: (_q, pass) => { if (!pass) return T.motionNo; this.undo = true; return T.motionYes; } };
  }
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, o = this.on; if (!o || o.day !== s.dayAbs() || s.age(a) < 6 || s.entw.isVisitor(a) || s.krank.of(a)) return false; const h = s.hour(), c = s.tiles.plaza[0]; if (!c || h < FLOH.hours[0] - 0.8 || h >= FLOH.hours[1] - 0.4) return false; const { outside } = s.taskHelpers(a);
    if (o.who.includes(a.info.id)) { s.assign(a, outside(s.neighbourTiles(c, 3), "trading", (FLOH.hours[1] - h) * 60, T.standWalk, r.pick(T.stand), { kind: "flohstand", carryWalk: "tools" })); return true; }
    if (o.seen.includes(a.info.id) || !r.chance(0.35) || s.living().filter((x) => x.task?.kind === "flohmarkt").length >= 24) return false;
    s.assign(a, outside(s.neighbourTiles(c, 3), "talking", r.range(30, 70), T.walk, r.pick(T.look), { kind: "flohmarkt", onDone: (x) => { if (o.seen.includes(x.info.id)) return; o.seen.push(x.info.id); const n = r.int(...FLOH.price), v = alive(s, r.pick(o.who)); x.needs.curiosity = Math.max(0, x.needs.curiosity - 0.35); x.needs.social = Math.max(0, x.needs.social - 0.25); s.life.addJoy(x, 0.012); if (v && v !== x && x.coins >= n + 3 && r.chance(0.7)) { x.coins -= n; v.coins += n; o.sold++; this.sold++; } } })); return true;
  }
  /** sim.workTask: whoever has a stall takes the morning off, and some look in during a break */
  free(a: Agent) { const o = this.on; return !!o && o.day === this.s.dayAbs() && this.s.hour() < FLOH.hours[1] - 0.5 && this.s.hour() > FLOH.hours[0] - 0.8 && (o.who.includes(a.info.id) || !o.seen.includes(a.info.id) && this.r.chance(0.12)); }
  god(ev: "lost_heirloom" | "attic_treasure") { const s = this.s, r = this.r, L = s.living().filter((a) => s.age(a) >= 18 && !s.entw.isVisitor(a)); if (ev === "lost_heirloom") { if (!this.slip(r.shuffle([...L]).slice(0, 6), r.shuffle([...L]).slice(0, 6))) s.addChron("event", T.teapot, [], 0); return; } if (!L.length) return; const a = r.pick(L), n = r.int(30, 60); a.coins += n; s.life.addJoy(a, 0.12); s.addChron("event", T.treasure(a.info.name, n), [a.info.id], 0); }
  notes(a: Agent): string[] { return this.open() && this.on!.who.includes(a.info.id) ? [T.note] : []; }
  view(): FleaView | undefined { if (!this.n && !this.on) return undefined; const d = this.s.dayAbs(); return { n: this.n, sold: this.sold, ...(this.open() ? { on: this.on!.who.length } : {}), ...(!this.on && this.next > d ? { days: this.next - d } : {}), ...(this.finds.length ? { find: this.finds.at(-1)! } : {}), ...(this.losts ? { lost: this.losts, back: this.back } : {}), ...(this.undo ? { undo: true as const } : {}) }; }
}
