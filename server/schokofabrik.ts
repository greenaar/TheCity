// [Chocolate factory] The whole town smells of it (server/schokofabrik.ts, class Schokofabrik, sim.schokofabrik).
//  • Project `schokofabrik` (130 people): cocoa comes by train or ship, or in small sacks with the mule cart. Three people make chocolate out of it, the
//    window is full of it, the rest is sold to other towns, and people in love give each other a box.
//  • Hardship, gate "vat" (reife.ts): a vat runs over, and the street in front is sticky for days. The council may hang a bell on the vat.
//    God mode: `vat_overflows` and `chocolate_day`.
import type { ChocolateView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { alive, choose } from "./amt.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/schokofabrik.ts";

export const SCHOKO = { start: 40, every: 12, big: 30, small: 12, most: 90, crew: 3, bars: 0.05, bean: 0.35, store: 60, price: 2, export: 0.9, gift: 6, bad: 0.012, pause: 50, safe: 0.15, cost: 110, scrub: 700, days: 9, tiles: 12, open: [8, 19] as const };
export interface SchokoSave { v: 1; who?: string; crew: string[]; cocoa: number; bars: number; next: number; sold: number; gifts: number; sticky?: { tiles: [number, number][]; done: number; since: number }; spills: number; bell?: boolean; last: number; way?: string; kind: number }

export class Schokofabrik {
  who?: string; crew: string[] = []; cocoa = 0; bars = 0; private next = -1; sold = 0; gifts = 0; /** the street under chocolate */ sticky?: SchokoSave["sticky"]; spills = 0; bell = false; private last = -999; /** how the last cocoa came */ way?: string; /** today's kind */ kind = 0; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 941 + 73 + Math.floor(this.s.T)); }
  save(): SchokoSave { return { v: 1, who: this.who, crew: this.crew, cocoa: Math.round(this.cocoa * 100) / 100, bars: Math.round(this.bars * 100) / 100, next: this.next, sold: this.sold, gifts: this.gifts, sticky: this.sticky, spills: this.spills, bell: this.bell, last: this.last, way: this.way, kind: this.kind }; }
  load(d?: SchokoSave) { this.who = d?.who; this.crew = d?.crew ?? []; this.cocoa = d?.cocoa ?? 0; this.bars = d?.bars ?? 0; this.next = d?.next ?? -1; this.sold = d?.sold ?? 0; this.gifts = d?.gifts ?? 0; this.sticky = d?.sticky; this.spills = d?.spills ?? 0; this.bell = d?.bell ?? false; this.last = d?.last ?? -999; this.way = d?.way; this.kind = d?.kind ?? 0; this.reseed(); }
  house() { return this.s.buildings.find((b) => b.kind === "schokofabrik" && b.construction === undefined); }
  mods(): Partial<Record<Lever, number>>[] { return this.house() && alive(this.s, this.who) && this.bars > 1 ? [{ laune: 0.005, zuzug: 1.02 }] : []; }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(), b = this.house(); if (!b) return; let a = alive(s, this.who); if (a && s.age(a) > 72) a = undefined; if (!a) { a = choose(s, r, (x) => x.info.temperament.curiosity * 0.4 + x.info.temperament.sociability * 0.2, ["baker", "brewer"], [22, 62]); if (!a) return; const was = this.who; this.who = a.info.id; s.life.addJoy(a, 0.1); if (!was) { this.cocoa = SCHOKO.start; this.next = d + SCHOKO.every; } s.addChron("event", (was ? T.heir : T.first)(a.info.name), [a.info.id], 0); }
    this.crew = this.crew.filter((id) => { const x = alive(s, id); return x && s.age(x) < 66 && id !== this.who; }); if (this.crew.length < SCHOKO.crew - 1) { const x = choose(s, r, (y) => (y.info.id === this.who || this.crew.includes(y.info.id) ? -9 : 0.3 + y.info.conscience * 0.3), ["weaver", "baker"], [16, 55]); if (x && x.info.id !== this.who && !this.crew.includes(x.info.id)) this.crew.push(x.info.id); }
    if (d >= this.next) { this.next = d + SCHOKO.every; const train = s.eisenbahn.runs(), ship = !train && !!s.buildings.find((x) => x.kind === "hafen" && x.construction === undefined), n = train || ship ? SCHOKO.big : SCHOKO.small; this.cocoa = Math.min(SCHOKO.most, this.cocoa + n); this.way = train ? "train" : ship ? "ship" : "cart"; const c = Math.min(s.treasury, n * 0.3); s.treasury -= c; if (r.chance(0.2)) s.story("schoko_kakao", 40, "misc", s.chronist.say("schoko_kakao", T.cocoa[this.way as "train"].map((f) => f(n))), [], 0); }
    this.kind = (this.kind + r.int(1, T.kinds.length - 1)) % T.kinds.length; if (this.bars > 12) { const n = Math.min(8, this.bars - 12); this.bars -= n; s.treasury += n * SCHOKO.export; this.sold += Math.round(n); } this.gift();
    if (this.sticky && (this.sticky.done >= SCHOKO.scrub || d - this.sticky.since >= SCHOKO.days)) { const n = Math.max(1, d - this.sticky.since); this.sticky = undefined; s.addChron("event", s.chronist.say("schoko_sauber", T.clean.map((f) => f(n))), [], 0); }
    const lv = s.reife.level("vat") * (this.bell ? SCHOKO.safe : 1); if (!this.sticky && lv > 0 && this.bars > 2 && d - this.last > SCHOKO.pause && r.chance(SCHOKO.bad * lv)) this.spill();
  }
  /** people in love, a box and a bow */
  private gift() { const s = this.s, r = this.r; if (this.bars < 4 || !r.chance(0.3)) return; const L = s.living().filter((x) => s.age(x) >= 16 && x.coins > SCHOKO.gift * 2 && s.naehe.partnerOf(x)?.alive); if (!L.length) return; const a = r.pick(L), b = s.naehe.partnerOf(a)!; a.coins -= SCHOKO.gift; s.treasury += SCHOKO.gift * 0.5; const w = alive(s, this.who); if (w) w.coins += SCHOKO.gift * 0.5; this.bars--; this.gifts++; for (const [x, y] of [[a, b], [b, a]] as const) { s.setRel(x, y, (x.rel[y.info.id] ?? 0) + 0.08); s.life.addJoy(x, 0.03); } s.setEmotion(b, "love", 0.7); s.story("schoko_schachtel", 16, "misc", s.chronist.say("schoko_schachtel", T.gift.map((f) => f(a.info.name, b.info.name, T.kinds[this.kind]!))), [a.info.id, b.info.id], 0); }
  // ------------------------------------------------------------ hardship
  private spill(): boolean {
    const s = this.s, b = this.house(), m = s.map; if (!b) return false; const T0 = [...s.neighbourTiles(b.door, 5)].filter((p) => { const t = m.terrain[p.y * m.width + p.x]; return t === "road" || t === "plaza" || Math.abs(p.x - b.door.x) + Math.abs(p.y - b.door.y) < 2; }).filter((p) => !s.buildings.some((q) => p.x >= q.x && p.x < q.x + q.w && p.y >= q.y && p.y < q.y + q.h)).sort((p, q) => Math.hypot(p.x - b.door.x, p.y - b.door.y) - Math.hypot(q.x - b.door.x, q.y - b.door.y)).slice(0, SCHOKO.tiles); if (!T0.length) T0.push({ x: b.door.x, y: b.door.y });
    this.last = s.dayAbs(); this.spills++; this.bars = Math.max(0, this.bars - 8); this.sticky = { tiles: T0.map((p) => [p.x, p.y]), done: 0, since: s.dayAbs() }; const w = alive(s, this.who); if (w) { s.setEmotion(w, "shame", 0.6); s.life.addJoy(w, -0.05); } s.addChron("event", s.chronist.say("schoko_kessel", T.spill.map((f) => f(w?.info.name ?? T.somebody))), w ? [w.info.id] : [], 0); if (!this.bell && !s.drama.hasMotion("schoko_glocke")) s.drama.motion({ kind: "ext", ext: "schoko_glocke", prio: 4 }); return true;
  }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.schoko_glocke = { text: () => T.motion(SCHOKO.cost), lean: (a) => a.info.conscience * 0.4 + a.info.temperament.anxiety * 0.3 - (s.age(a) < 20 ? 0.6 : 0) + (s.treasury > 300 ? 0.1 : -0.4), apply: (_q, pass) => { if (!pass || s.treasury < SCHOKO.cost) return T.motionNo; s.treasury -= SCHOKO.cost; this.bell = true; return T.motionYes; } };
  }
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, b = this.house(), h = s.hour(); if (!b || h < SCHOKO.open[0] - 1 || h > SCHOKO.open[1] || s.krank.of(a) || s.entw.isVisitor(a) || !alive(s, this.who)) return false; const { inside, outside } = s.taskHelpers(a), me = a.info.id, kid = s.age(a) < 14, S = this.sticky;
    if (S && s.stormUntil <= s.T && s.age(a) >= 4 && (me === this.who || this.crew.includes(me) || r.chance(kid ? 0.3 : 0.06)) && s.living().filter((x) => x.task?.kind === "klebrig").length < 14) { const L = S.tiles.map(([x, y]) => ({ x, y })), dur = r.range(25, 60); s.assign(a, outside(L, kid ? "idle" : "working", dur, T.stickyWalk, r.pick(kid ? T.lick : T.scrub), { kind: "klebrig", ...(kid ? {} : { carryDo: "tools" as const }), onDone: (x) => { if (this.sticky) this.sticky.done += dur * (kid ? 0.5 : 1); if (kid) s.life.addJoy(x, 0.06); } })); return true; }
    if ((me === this.who || this.crew.includes(me)) && !s.isSunday() && h < 17) { if (this.cocoa < 1 || this.bars >= SCHOKO.store || !r.chance(0.8)) return false; const dur = r.range(70, 140); s.assign(a, inside(b, "working", dur, T.workWalk, r.pick(T.work), { kind: "schokofabrik", onDone: (x) => { const n = Math.min(dur * SCHOKO.bars, this.cocoa / SCHOKO.bean); this.cocoa -= n * SCHOKO.bean; this.bars += n; const w = Math.min(s.treasury, 1.2); s.treasury -= w; x.coins += w; } })); return true; }
    if (h < SCHOKO.open[0] + 1 || s.age(a) < 4 || this.bars < 1 || !r.chance(kid ? 0.07 : 0.03) || s.living().filter((x) => x.task?.kind === "schoko").length >= 8) return false; const pay = a.coins >= SCHOKO.price * 4; if (!pay && !kid) return false;
    if (!pay || r.chance(0.3)) { s.assign(a, outside(s.neighbourTiles(b.door, 1), "idle", r.range(8, 20), T.walk, r.pick(T.window), { kind: "schoko", onDone: (x) => s.life.addJoy(x, 0.006) })); return true; }
    s.assign(a, inside(b, "eating", r.range(10, 25), T.walk, r.pick(T.eat)(T.kinds[this.kind]!), { kind: "schoko", onDone: (x) => { if (this.bars < 1) return; const pay = Math.min(Math.max(0, x.coins), SCHOKO.price); this.bars--; this.sold++; x.coins -= pay; s.treasury += pay * 0.5; const w = alive(s, this.who); if (w) w.coins += pay * 0.5; s.life.addJoy(x, 0.025); } })); return true;
  }
  god(ev: "vat_overflows" | "chocolate_day") { const s = this.s; if (ev === "vat_overflows") { if (this.sticky || !this.spill()) s.addChron("event", T.cocoaCup, [], 0); return; } this.sticky = undefined; if (this.house()) { this.cocoa = Math.min(SCHOKO.most, this.cocoa + 20); this.bars += 10; this.sold += s.living().length; } for (const a of s.living()) s.life.addJoy(a, 0.03); s.addChron("festival", this.house() ? T.all : T.rabbit, [], 0); }
  notes(a: Agent): string[] { return !this.house() ? [] : a.info.id === this.who ? [T.note] : this.crew.includes(a.info.id) ? [T.noteCrew] : []; }
  view(): ChocolateView | undefined { if (!this.house()) return undefined; const s = this.s, S = this.sticky, h = s.hour(); return { who: alive(s, this.who)?.info.name, today: T.kinds[this.kind]!, cocoa: Math.round(this.cocoa), bars: Math.floor(this.bars), sold: this.sold, gifts: this.gifts, ...(this.way ? { way: this.way as "train" | "ship" | "cart" } : {}), ...(this.cocoa >= 1 && !s.isSunday() && h >= 7 && h < 18 ? { on: true as const } : {}), ...(S ? { sticky: { tiles: S.tiles, pct: Math.min(99, Math.round(S.done / SCHOKO.scrub * 100)) } } : {}), ...(this.bell ? { bell: true as const } : {}), ...(this.spills ? { spills: this.spills } : {}) }; }
}
