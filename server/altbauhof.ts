// [Salvage yard] Nothing is lost, it only leans somewhere else (server/altbauhof.ts, class Altbauhof, sim.altbauhof).
//  • Project `altbauhof` (65 people): a yard full of old doors, windows and beams. It fills up when houses are taken apart (umbau.ts) and with what people clear
//    out. Whoever has saved a little buys a piece; it makes the house a bit better and the family a bit prouder.
//  • Hardship, gate "frontdoor" (reife.ts): somebody recognises their own front door, for sale. The council may have a label tied to every piece.
//    God mode: `own_door` and `good_find`.
import type { SalvageView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { alive, choose } from "./amt.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/altbauhof.ts";

export const ALTBAU = { open: [9, 17] as const, most: 24, start: 8, buy: 0.05, price: [4, 14] as const, better: 0.06, found: 0.12, bad: 0.02, pause: 40, cost: 45, seats: 6 };
/** what: index in the texts */ export interface Piece { what: number; from?: string; price: number }
export interface AltbauSave { v: 1; who?: string; L: Piece[]; sold: number; row?: { id: string; until: number; what: number }; rows: number; labels?: boolean; last: number }

export class Altbauhof {
  who?: string; L: Piece[] = []; sold = 0; /** whose door it was */ row?: AltbauSave["row"]; rows = 0; labels = false; private last = -999; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 1087 + 227 + Math.floor(this.s.T)); }
  save(): AltbauSave { return { v: 1, who: this.who, L: this.L, sold: this.sold, row: this.row, rows: this.rows, labels: this.labels, last: this.last }; }
  load(d?: AltbauSave) { this.who = d?.who; this.L = d?.L ?? []; this.sold = d?.sold ?? 0; this.row = d?.row; this.rows = d?.rows ?? 0; this.labels = d?.labels ?? false; this.last = d?.last ?? -999; this.reseed(); }
  house() { return this.s.buildings.find((b) => b.kind === "altbauhof" && b.construction === undefined); }
  mods(): Partial<Record<Lever, number>>[] { return this.house() && this.L.length > 4 ? [{ bau: 1.03 }] : []; }
  on() { const s = this.s, h = s.hour(); return !!this.house() && !!alive(s, this.who) && !s.isSunday() && h >= ALTBAU.open[0] && h < ALTBAU.open[1] && s.stormUntil <= s.T && !s.krank.quarantine; }
  /** umbau.ts: what a house leaves behind */
  bring(from: string, stufe: number) { if (this.house()) for (let i = 0; i < 2 + stufe; i++) this.put(from); }
  private put(from?: string) { if (this.L.length >= ALTBAU.most) this.L.shift(); this.L.push({ what: this.r.int(0, T.piece.length - 1), ...(from ? { from } : {}), price: this.r.int(...ALTBAU.price) }); }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(); if (this.row && d >= this.row.until) { const a = alive(s, this.row.id); this.row = undefined; if (a) s.addChron("event", s.chronist.say("altbau_gut", T.settled.map((f) => f(a.info.name))), [a.info.id], 0); }
    if (!this.house()) return; let a = alive(s, this.who); if (a && s.age(a) > 72) a = undefined; if (!a) { a = choose(s, r, (x) => x.info.temperament.curiosity * 0.4 + x.info.temperament.sociability * 0.3, ["carpenter", "merchant", "smith"], [22, 64]); if (!a) return; const was = this.who; this.who = a.info.id; if (!was) for (let i = 0; i < ALTBAU.start; i++) this.put(); s.life.addJoy(a, 0.1); s.addChron("event", (was ? T.heir : T.first)(a.info.name), [a.info.id], 0); }
    if (this.L.length < ALTBAU.most * 0.6 && r.chance(ALTBAU.found)) { const b = r.pick(s.buildings.filter((x) => x.kind === "house" && x.construction === undefined)); if (b) this.put(b.name); }
    const lv = s.reife.level("frontdoor"); if (lv > 0 && !this.row && d - this.last > ALTBAU.pause && r.chance(ALTBAU.bad * lv * (this.labels ? 0.2 : 1))) this.mine();
  }
  /** the door comes from the house of somebody who still lives there */
  private mine(): boolean {
    const s = this.s, r = this.r, L = s.living().filter((x) => s.age(x) >= 18 && x.info.id !== this.who && !s.entw.isVisitor(x) && !x.inside?.startsWith("@") && s.bById.get(x.info.homeId)?.kind === "house"); if (!this.house() || !L.length || this.row) return false; const a = r.weighted(L, (x) => 0.2 + x.info.temperament.stubbornness), k = alive(s, this.who), what = r.int(0, T.own.length - 1); this.last = s.dayAbs(); this.rows++; this.row = { id: a.info.id, until: this.last + r.int(2, 5), what };
    s.setEmotion(a, "anger", 0.8); s.life.addJoy(a, -0.04); if (k) { k.rel[a.info.id] = clamp((k.rel[a.info.id] ?? 0) - 0.2, -1, 1); a.rel[k.info.id] = clamp((a.rel[k.info.id] ?? 0) - 0.3, -1, 1); s.setEmotion(k, "shame", 0.5); } s.addChron("event", s.chronist.say("altbau_tuer", T.mine.map((f) => f(a.info.name, T.own[what]!))), [a.info.id, ...(k ? [k.info.id] : [])], 0); if (!this.labels && !s.drama.hasMotion("altbau_zettel")) s.drama.motion({ kind: "ext", ext: "altbau_zettel", prio: 4 }); return true;
  }
  private register() { if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s; s.drama.extMotions.altbau_zettel = { text: () => T.motion(ALTBAU.cost), lean: (a) => a.info.conscience * 0.5 - a.info.temperament.stubbornness * 0.1 + (s.treasury > 200 ? 0.1 : -0.4), apply: (_q, pass) => { if (!pass || s.treasury < ALTBAU.cost) return T.motionNo; s.treasury -= ALTBAU.cost; this.labels = true; return T.motionYes; } }; }
  /** sim.decide, free time: looking, haggling, carrying home */
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, b = this.house(), h = s.hour(); if (!b || !this.on() || s.age(a) < 12 || s.krank.of(a) || s.entw.isVisitor(a)) return false; if (a.info.id === this.who) { s.assign(a, s.taskHelpers(a).outside(s.neighbourTiles(b.door, 2), "working", r.range(60, 120), T.workWalk, r.pick(T.work), { kind: "altbauhof" })); return true; }
    if (h > ALTBAU.open[1] - 1 || !this.L.length || a.coins < ALTBAU.price[0] + 4 || !r.chance(ALTBAU.buy) || s.living().filter((x) => x.task?.kind === "stoebern").length >= ALTBAU.seats) return false;
    s.assign(a, s.taskHelpers(a).outside(s.neighbourTiles(b.door, 2), "idle", r.range(25, 60), T.walk, r.pick(T.look), { kind: "stoebern", onDone: (x) => { x.needs.social = clamp(x.needs.social - 0.15); const p = this.L.find((q) => q.price + 3 <= x.coins); if (!p || s.age(x) < 16 || !r.chance(0.5)) return; this.sell(x, p); } })); return true;
  }
  private sell(x: Agent, p: Piece) { const s = this.s, k = alive(s, this.who), home = s.bById.get(x.info.homeId); this.L.splice(this.L.indexOf(p), 1); this.sold++; x.coins -= p.price; if (k) k.coins += p.price * 0.6; s.treasury += p.price * 0.4; if (home?.look) home.look.condition = clamp(home.look.condition + ALTBAU.better); s.life.addJoy(x, 0.04); s.story("altbau_kauf", 14, "misc", s.chronist.say("altbau_kauf", T.bought.map((f) => f(x.info.name, T.piece[p.what]!, p.from))), [x.info.id], 0); }
  god(ev: "own_door" | "good_find") { const s = this.s, r = this.r; if (ev === "own_door") { if (!this.mine()) s.addChron("event", T.swap, [], 0); return; } this.row = undefined; if (this.house()) for (let i = 0; i < 6; i++) this.put(); const a = r.pick(s.living().filter((x) => s.age(x) >= 16)); if (a) { a.coins += 15; s.life.addJoy(a, 0.1); s.addChron("festival", s.chronist.say("altbau_fund", T.find.map((f) => f(a.info.name))), [a.info.id], 0); } }
  notes(a: Agent): string[] { return [...(a.info.id === this.who && this.house() ? [T.note] : []), ...(this.row?.id === a.info.id ? [T.noteRow] : [])]; }
  view(): SalvageView | undefined { if (!this.house()) return undefined; const s = this.s, a = alive(s, this.row?.id); return { who: alive(s, this.who)?.info.name, n: this.L.length, sold: this.sold, ...(this.on() ? { on: true as const } : {}), ...(this.L.length ? { best: T.piece[this.L.at(-1)!.what]!, ...(this.L.at(-1)!.from ? { from: this.L.at(-1)!.from } : {}) } : {}), ...(a && this.row ? { row: a.info.name, what: T.own[this.row.what]! } : {}), ...(this.labels ? { labels: true as const } : {}), ...(this.rows ? { rows: this.rows } : {}) }; }
}
