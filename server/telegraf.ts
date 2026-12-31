// [Telegraph] A wire to the towns (server/telegraf.ts, class Telegraf, sim.telegraf).
//  • Project `telegrafenamt` (a railway station and a known neighbour town): villagers put up poles along the railway. When the last one stands, the
//    apparatus begins to tick.
//  • Telegrams bring prices, news, greetings from relatives who have moved away, and a game of chess against somebody in another town, one move at a time.
//  • Hardship, gate "wire" (reife.ts): a garbled message (ten geese become a hundred) and a broken wire that has to be mended. The council may have every
//    message repeated back. God mode: `garbled_telegram` and `good_wire`.
import type { WireView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { Rng } from "./rng.ts";
import { T } from "./text/telegraf.ts";

export const DRAHT = { every: 3, most: 40, work: 100, wood: 0.6, iron: 0.15, gang: 4, gap: [2, 5] as const, keep: 6, moves: 14, garble: 0.02, cut: 0.02, pause: 45, mend: 12, price: 1.5, cost: 40, safe: 0.25 };
interface Game { town: string; who: string; moves: number; edge: number }
export interface TelegrafSave { v: 1; who?: string; poles: number; work: number; open?: boolean; next: number; sent: number; list: { text: string; day: number }[]; game?: Game; won: number; lost: number; cut: number; garbled: number; twice?: boolean; last: number }

export class Telegraf {
  who?: string; /** poles that stand */ poles = 0; private work = 0; isOpen = false; sent = 0; /** the latest telegrams, the newest first */ list: { text: string; day: number }[] = []; game?: Game; won = 0; lost = 0; /** minutes of work until a broken wire is whole again */ cut = 0; garbled = 0; twice = false; private next = 0; private last = -999; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 569 + 101 + Math.floor(this.s.T)); }
  save(): TelegrafSave { return { v: 1, who: this.who, poles: this.poles, work: this.work, open: this.isOpen, next: this.next, sent: this.sent, list: this.list, game: this.game, won: this.won, lost: this.lost, cut: this.cut, garbled: this.garbled, twice: this.twice, last: this.last }; }
  load(d?: TelegrafSave) { this.who = d?.who; this.poles = d?.poles ?? 0; this.work = d?.work ?? 0; this.isOpen = d?.open ?? false; this.next = d?.next ?? 0; this.sent = d?.sent ?? 0; this.list = d?.list ?? []; this.game = d?.game; this.won = d?.won ?? 0; this.lost = d?.lost ?? 0; this.cut = d?.cut ?? 0; this.garbled = d?.garbled ?? 0; this.twice = d?.twice ?? false; this.last = d?.last ?? -999; this.reseed(); }
  house() { return this.s.buildings.find((b) => b.kind === "telegrafenamt" && b.construction === undefined); }
  private ag(id?: string): Agent | undefined { const a = id ? this.s.agents.get(id) : undefined; return a?.alive ? a : undefined; }
  /** the tiles of the first railway line; the poles stand beside it */
  private line() { return this.s.eisenbahn.legs[0]?.path ?? []; }
  need() { return Math.min(DRAHT.most, Math.max(4, Math.ceil(this.line().length / DRAHT.every))); }
  ticks() { return !!this.house() && !!this.ag(this.who) && this.isOpen && this.cut <= 0; }
  mods(): Partial<Record<Lever, number>>[] { return this.ticks() ? [{ handel: 1.05, karawane: 1.05 }] : []; }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(); if (!this.house()) return; let a = this.ag(this.who); if (a && s.age(a) > 70) a = undefined;
    if (!a) { const L = s.living().filter((x) => s.age(x) >= 16 && s.age(x) < 60 && !s.entw.isVisitor(x) && !x.inside?.startsWith("@") && !["priest", "monk", "healer", "innkeeper"].includes(x.info.job)); if (!L.length) return; a = r.weighted(L, (x) => 0.05 + x.info.temperament.curiosity ** 2 + (x.info.job === "teacher" ? 0.4 : 0)); const was = this.who; this.who = a.info.id; s.life.addJoy(a, 0.08); s.addChron("event", (was ? T.heir : T.first)(a.info.name), [a.info.id], 0); }
    if (!this.isOpen) { if (this.poles < this.need()) return; this.isOpen = true; this.next = d + 1; const t = s.nachbarn.towns[0]; s.entw.forget(); for (const x of s.living()) s.life.addJoy(x, 0.02); s.addChron("festival", T.open(this.poles, t?.name ?? "?"), [a.info.id], 0); return; }
    const lv = s.reife.level("wire"); if (lv > 0 && this.cut <= 0 && d - this.last > DRAHT.pause) { if (r.chance(DRAHT.cut * lv * (s.stormUntil > s.T ? 3 : 1))) { this.snap(); return; } if (r.chance(DRAHT.garble * lv * (this.twice ? DRAHT.safe : 1))) { this.garble(); return; } }
    if (this.cut > 0 || d < this.next || !s.nachbarn.towns.length) return; this.next = d + r.int(...DRAHT.gap); this.receive();
  }
  private put(text: string) { this.sent++; this.list = [{ text, day: this.s.dayAbs() }, ...this.list].slice(0, DRAHT.keep); }
  /** a telegram comes in */
  private receive() {
    const s = this.s, r = this.r, t = r.pick(s.nachbarn.towns), kin = s.nachbarn.towns.flatMap((x) => x.people.map((p) => ({ p, x }))).map((o) => ({ ...o, a: s.living().find((y) => y.info.parents.includes(o.p.id) || y.spouse === o.p.id || (s.agents.get(o.p.id)?.info.parents.includes(y.info.id) ?? false) || (y.rel[o.p.id] ?? 0) > 0.4) })).filter((o) => o.a);
    const kind = r.weighted(["price", "kin", "chess", "news"] as const, (k) => (k === "price" ? 3 : k === "kin" ? (kin.length ? 2.5 : 0) : k === "chess" ? (this.game ? 4 : 1) : 1.5));
    if (kind === "kin") { const o = r.pick(kin), text = s.chronist.say("telegraf_kin", T.kin.map((f) => f(o.p.name, o.x.name))); this.put(text); s.life.addJoy(o.a!, 0.06); s.setEmotion(o.a!, "joy", 0.6); s.remember(o.a!, T.kinMem(o.p.name)); s.story("draht_familie", 12, "misc", T.told(o.a!.info.name, text), [o.a!.info.id], 0); return; }
    if (kind === "chess") { this.chess(t.name); return; }
    if (kind === "price") { const n = r.int(8, 22); s.treasury += n; s.nachbarn.feel(t, 0.01); this.put(s.chronist.say("telegraf_price", T.price.map((f) => f(t.name, n)))); s.story("draht_preis", 25, "misc", this.list[0]!.text, [], 0); return; }
    this.put(s.chronist.say("telegraf_news", T.news.map((f) => f(t.name)))); s.nachbarn.feel(t, 0.01); s.story("draht_neues", 15, "misc", this.list[0]!.text, [], 0);
  }
  /** one move of the game; practice and luck decide who has the better position in the end */
  private chess(town: string) {
    const s = this.s, r = this.r, g = this.game, a = this.ag(g?.who);
    if (!g || !a) { const L = s.living().filter((x) => s.age(x) >= 14 && !s.entw.isVisitor(x)); if (!L.length) return; const b = r.weighted(L, (x) => 0.02 + x.info.temperament.curiosity ** 3 + x.info.temperament.stubbornness * 0.2); this.game = { town, who: b.info.id, moves: 1, edge: 0 }; this.put(T.chessStart(b.info.name, town)); s.story("draht_schach", 60, "event", this.list[0]!.text, [b.info.id], 0); return; }
    g.moves++; g.edge += r.range(-1, 1) + (a.info.temperament.curiosity - 0.45) * 0.5; if (g.moves < DRAHT.moves) { this.put(s.chronist.say("telegraf_move", T.move.map((f) => f(g.town, g.moves)))); return; }
    const won = g.edge > 0; this.game = undefined; if (won) this.won++; else this.lost++; s.life.addJoy(a, won ? 0.12 : -0.03); if (won) s.drama.addRep(a, 0.08); s.setEmotion(a, won ? "joy" : "anger", 0.7); const text = (won ? T.mate : T.mated)(a.info.name, g.town); this.put(text); s.addChron(won ? "festival" : "event", text, [a.info.id], 0);
  }
  private raise(min: number) { const s = this.s; if (this.cut > 0) { this.cut -= min; if (this.cut <= 0) { this.cut = 0; s.entw.forget(); s.addChron("event", this.r.pick(T.whole), this.who ? [this.who] : [], 0); } return; } this.work += min; while (this.work >= DRAHT.work && this.poles < this.need()) { if (!s.economy.has("holz", DRAHT.wood) || !s.economy.has("eisen", DRAHT.iron)) { this.work = DRAHT.work; return; } s.economy.take("holz", DRAHT.wood); s.economy.take("eisen", DRAHT.iron); this.work -= DRAHT.work; this.poles++; } }
  // ------------------------------------------------------------ hardship
  private snap() { const s = this.s; this.last = s.dayAbs(); this.cut = DRAHT.mend * 60; s.entw.forget(); s.addChron("event", this.r.pick(T.cut), this.who ? [this.who] : [], 0); }
  private garble() { const s = this.s, r = this.r, a = this.ag(this.who), n = Math.min(Math.round(s.treasury * 0.3), r.int(25, 55)); this.last = s.dayAbs(); this.garbled++; s.treasury -= n; s.economy.add("fleisch", 12, "telegraf"); if (a) { s.setEmotion(a, "shame", 0.7); s.drama.addRep(a, -0.04); } const text = s.chronist.say("telegraf_garbled", T.garbled.map((f) => f(n))); this.put(text); s.addChron("event", text, a ? [a.info.id] : [], 0); if (!this.twice && !s.drama.hasMotion("draht_probe")) s.drama.motion({ kind: "ext", ext: "draht_probe", prio: 4 }); }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.draht_probe = { text: () => T.motion(DRAHT.cost), lean: (a) => a.info.conscience * 0.4 + a.info.temperament.anxiety * 0.3 + (a.info.job === "merchant" ? 0.5 : 0) + (s.treasury > 200 ? 0 : -0.4) - 0.15, apply: (_q, pass) => { if (!pass || s.treasury < DRAHT.cost) return T.motionNo; s.treasury -= DRAHT.cost; this.twice = true; return T.motionYes; } };
  }
  /** sim.decide, free time: poles, the apparatus, a telegram of one's own */
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, b = this.house(), h = s.hour(), g = s.age(a), me = this.who === a.info.id; if (!b || h < 7.5 || h >= 19 || g < 8 || s.entw.isVisitor(a) || s.stormUntil > s.T || s.krank.of(a) || s.heiler.hurts[a.info.id]) return false; const { inside, outside } = s.taskHelpers(a), P = this.line();
    if ((!this.isOpen || this.cut > 0) && P.length && g >= 17 && g < 60 && r.chance(me ? 0.4 : 0.1 + a.info.conscience * 0.08) && s.living().filter((x) => x.task?.kind === "mast").length < DRAHT.gang) { const i = this.cut > 0 ? r.int(0, P.length - 1) : Math.min(P.length - 1, this.poles * DRAHT.every), L = s.neighbourTiles(P[i]!, 2), dur = r.range(80, 140); if (L.length) { s.assign(a, outside(L, "working", dur, T.poleWalk, r.pick(this.cut > 0 ? T.mend : T.pole), { kind: "mast", carryDo: "tools", onDone: (x) => { this.raise(dur); if (s.treasury > 80) { s.treasury -= 1.5; x.coins += 1.5; } } })); return true; } }
    if (!this.ticks()) return false; const chess = this.game?.who === a.info.id; if (!r.chance(me ? 0.35 : chess ? 0.12 : 0.01)) return false;
    s.assign(a, inside(b, me ? "working" : "idle", me ? r.range(50, 90) : r.range(15, 30), T.walk, r.pick(me ? T.do : chess ? T.think : T.send), { kind: "telegraf", onDone: (x) => { if (me) return; if (!chess && x.coins > 6) { x.coins -= DRAHT.price; s.treasury += DRAHT.price; this.sent++; } s.life.addJoy(x, 0.012); x.needs.curiosity = Math.max(0, x.needs.curiosity - 0.25); } })); return true;
  }
  god(ev: "garbled_telegram" | "good_wire") {
    const s = this.s, a = this.ag(this.who); if (ev === "garbled_telegram") { if (this.house() && this.isOpen) this.garble(); else s.addChron("event", T.whisper, [], 0); return; }
    s.treasury += 60; this.cut = 0; if (this.house()) { this.poles = Math.max(this.poles, Math.min(this.need(), this.poles + Math.ceil(this.need() / 2))); this.next = s.dayAbs(); } for (const t of s.nachbarn.towns) s.nachbarn.feel(t, 0.1); for (const x of s.living()) s.life.addJoy(x, 0.03); s.entw.forget(); s.addChron("festival", this.house() ? T.good : T.goodLetter, a ? [a.info.id] : [], 0);
  }
  notes(a: Agent): string[] { return [...(this.who === a.info.id ? [T.note] : []), ...(this.game?.who === a.info.id ? [T.noteChess(this.game.town, this.game.moves)] : [])]; }
  view(): WireView | undefined { if (!this.house()) return undefined; const a = this.ag(this.who), g = this.game, w = this.ag(g?.who); return { ...(a ? { who: a.info.name } : {}), poles: this.poles, of: this.need(), sent: this.sent, list: this.list.slice(0, 3).map((x) => x.text), ...(this.ticks() ? { on: true as const } : {}), ...(g && w ? { chess: { who: w.info.name, town: g.town, moves: g.moves } } : {}), ...(this.won + this.lost ? { games: [this.won, this.lost] as [number, number] } : {}), ...(this.cut > 0 ? { cut: Math.round((1 - this.cut / (DRAHT.mend * 60)) * 100) } : {}), ...(this.twice ? { twice: true as const } : {}), ...(this.garbled ? { garbled: this.garbled } : {}) }; }
}
