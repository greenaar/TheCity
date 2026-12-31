// [Working animals] Falcon, ferrets and pigeons (server/falken.ts, class Falken, sim.falken).
//  • Project `taubenhaus` (55 people): a loft on a post and somebody who looks after the animals. At first there are pigeons, then ferrets that keep the rats off
//    the stores, then a falcon that hunts over the meadows.
//  • Pigeons carry short messages between the village and its hamlets, and home again from neighbour towns; whoever lives far away feels closer.
//  • The falcon hunts in the open: hares get fewer (wild.ts), and there is meat. A closed season holds for it too.
//  • Hardship, gate "birds" (reife.ts): the falcon does not come back, the pigeons fall ill. The council may pay for a better loft with a fence. God mode:
//    `falcon_lost` and `falcon_queen`.
import type { FalconView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { Rng, clamp } from "./rng.ts";
import { WILD } from "./wild.ts";
import { T } from "./text/falken.ts";

export const FALKEN = { ferrets: 25, falcon: 60, pigeons: 6, most: 24, grow: 0.12, hunt: 0.35, meat: [2, 5] as const, own: 0.35, post: 0.3, lost: 0.006, ill: 0.006, pause: 50, back: [6, 16] as const, cost: 60, safe: 0.3, spoil: 0.95 };
export interface FalkenSave { v: 1; who?: string; since: number; pigeons: number; ferrets: number; falcon?: { name: string; gone?: number }; caught: number; letters: number; lost: number; ill: number; fence?: boolean; last: number; hunt?: number }

export class Falken {
  who?: string; pigeons = 0; ferrets = 0; falcon?: { name: string; /** back on this day */ gone?: number }; caught = 0; letters = 0; lost = 0; ill = 0; fence = false; /** in the air until this minute */ private hunt = 0; private since = 0; private last = -999; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 523 + 73 + Math.floor(this.s.T)); }
  save(): FalkenSave { return { v: 1, who: this.who, since: this.since, pigeons: this.pigeons, ferrets: this.ferrets, falcon: this.falcon, caught: this.caught, letters: this.letters, lost: this.lost, ill: this.ill, fence: this.fence, last: this.last, hunt: this.hunt }; }
  load(d?: FalkenSave) { this.who = d?.who; this.since = d?.since ?? 0; this.pigeons = d?.pigeons ?? 0; this.ferrets = d?.ferrets ?? 0; this.falcon = d?.falcon; this.caught = d?.caught ?? 0; this.letters = d?.letters ?? 0; this.lost = d?.lost ?? 0; this.ill = d?.ill ?? 0; this.fence = d?.fence ?? false; this.last = d?.last ?? -999; this.hunt = d?.hunt ?? 0; this.reseed(); }
  house() { return this.s.buildings.find((b) => b.kind === "taubenhaus" && b.construction === undefined); }
  private ag(id?: string): Agent | undefined { const a = id ? this.s.agents.get(id) : undefined; return a?.alive ? a : undefined; }
  private bird() { return this.falcon && this.falcon.gone === undefined ? this.falcon : undefined; }
  mods(): Partial<Record<Lever, number>>[] { return this.house() && this.ferrets ? [{ verderb: FALKEN.spoil }] : []; }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(); if (!this.house()) return; let a = this.ag(this.who); if (a && s.age(a) > 74) a = undefined;
    if (!a) { const L = s.living().filter((x) => s.age(x) >= 15 && s.age(x) < 62 && !s.entw.isVisitor(x) && !x.inside?.startsWith("@") && !["priest", "monk", "innkeeper", "teacher"].includes(x.info.job)); if (!L.length) return; a = r.weighted(L, (x) => 0.05 + (1 - x.info.temperament.sociability) * 0.3 + x.info.temperament.curiosity * 0.3 + (["hunter", "shepherd", "forester"].includes(x.info.job) ? 0.6 : 0)); const was = this.who; this.who = a.info.id; s.life.addJoy(a, 0.08); if (!was) { this.since = d; this.pigeons = FALKEN.pigeons; } s.addChron("event", (was ? T.heir : T.first)(a.info.name), [a.info.id], 0); }
    if (!this.ferrets && d - this.since >= FALKEN.ferrets) { this.ferrets = 2; s.entw.forget(); s.addChron("event", T.ferrets(a.info.name), [a.info.id], 0); } if (!this.falcon && d - this.since >= FALKEN.falcon) { this.falcon = { name: r.pick(T.names) }; s.addChron("event", T.falcon(a.info.name, this.falcon.name), [a.info.id], 0); }
    if (this.falcon?.gone !== undefined && d >= this.falcon.gone) { this.falcon.gone = undefined; s.life.addJoy(a, 0.15); s.addChron("event", r.pick(T.back)(a.info.name, this.falcon.name), [a.info.id], 0); }
    if (this.pigeons > 1 && this.pigeons < FALKEN.most && s.season() !== "winter" && r.chance(FALKEN.grow)) this.pigeons++; if (this.pigeons >= 3 && r.chance(FALKEN.post)) this.message(a);
    const lv = s.reife.level("birds") * (this.fence ? FALKEN.safe : 1); if (lv > 0 && d - this.last > FALKEN.pause) { if (this.bird() && r.chance(FALKEN.lost * lv)) this.lose(a); else if (this.pigeons > 5 && r.chance(FALKEN.ill * lv)) this.sick(a); }
  }
  private message(k: Agent) {
    const s = this.s, r = this.r, h = s.weiler.list.length ? r.pick(s.weiler.list) : undefined, out = h ? s.weiler.people(h).filter((a) => s.age(a) >= 14) : [], a = out.length ? r.pick(out) : undefined, L = s.living().filter((x) => s.age(x) >= 14 && x !== a && !s.entw.isVisitor(x) && (a ? (a.rel[x.info.id] ?? 0) > 0.15 : true)); if (a && L.length) { const b = r.pick(L); this.letters++; for (const [x, y] of [[a, b], [b, a]] as const) { s.setRel(x, y, (x.rel[y.info.id] ?? 0) + 0.04); s.life.addJoy(x, 0.02); x.needs.social = Math.max(0, x.needs.social - 0.2); } s.story("tauben_weiler", 25, "misc", r.pick(T.hamlet)(a.info.name, b.info.name, h!.name), [a.info.id, b.info.id], 0); return; }
    const t = s.nachbarn.towns.length ? r.pick(s.nachbarn.towns) : undefined; if (t && r.chance(0.4)) { this.letters++; t.stance = clamp(t.stance + 0.006, -1, 1); s.story("tauben_stadt", 40, "misc", r.pick(T.town)(t.name, k.info.name), [k.info.id], 0); }
  }
  /** over the meadow right now */
  flies() { return !!this.bird() && this.hunt > this.s.T; }
  // ------------------------------------------------------------ hardship
  private lose(a: Agent) { const s = this.s, d = s.dayAbs(); this.last = d; this.lost++; this.hunt = 0; this.falcon!.gone = d + this.r.int(...FALKEN.back); s.life.addJoy(a, -0.15); s.setEmotion(a, "sadness", 0.8); s.addChron("event", this.r.pick(T.lost)(a.info.name, this.falcon!.name), [a.info.id], 0); this.ask(); }
  private sick(a: Agent) { const s = this.s, n = Math.ceil(this.pigeons * 0.5); this.last = s.dayAbs(); this.ill++; this.pigeons -= n; s.setEmotion(a, "sadness", 0.6); s.addChron("event", T.sick(a.info.name, n), [a.info.id], 0); this.ask(); }
  private ask() { const s = this.s; if (!this.fence && !s.drama.hasMotion("falken_schlag")) s.drama.motion({ kind: "ext", ext: "falken_schlag", prio: 3 }); }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.falken_schlag = { text: () => T.motion(FALKEN.cost), lean: (a) => (["hunter", "shepherd", "forester"].includes(a.info.job) ? 0.5 : 0) + a.info.temperament.curiosity * 0.3 + (a.info.id === this.who ? 1 : 0) + (s.treasury > 180 ? 0.1 : -0.3), apply: (_q, pass) => { if (!pass || s.treasury < FALKEN.cost) return T.motionNo; s.treasury -= FALKEN.cost; this.fence = true; return T.motionYes; } };
  }
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, b = this.house(), h = s.hour(), g = s.age(a), me = this.who === a.info.id; if (!b || h < 7 || h >= 19 || g < 5 || s.entw.isVisitor(a) || s.stormUntil > s.T || s.krank.of(a)) return false; const out = s.taskHelpers(a).outside;
    if (me && this.bird() && s.season() !== "winter" && s.tiles.meadow.length && r.chance(FALKEN.hunt * 0.5)) { const dur = r.range(70, 130), f = this.bird()!, M = s.tiles.meadow.filter((p) => Math.hypot(p.x - b.x, p.y - b.y) < 26), p = r.pick(M.length ? M : s.tiles.meadow); s.assign(a, out(s.neighbourTiles(p, 2).length ? s.neighbourTiles(p, 2) : [p], "exploring", dur, T.huntWalk(f.name), r.pick(T.hunt)(f.name), { kind: "beizjagd", noTalk: true, onDone: (x) => { if (!this.bird()) return; const n = r.range(...FALKEN.meat) * (s.wild.closed() ? 0.3 : clamp(0.3 + s.wild.plenty(), 0.3, 1.2)); s.wild.take("hare", n / WILD.meat.hare); this.caught++; s.economy.add("fleisch", n, "falken"); s.life.addJoy(x, 0.02); } })); this.hunt = s.T + dur + 40; return true; }
    if (!r.chance(me ? FALKEN.own : g < 14 ? 0.03 : 0.004)) return false; s.assign(a, out(s.neighbourTiles(b.door, 1), me ? "working" : "idle", r.range(30, 70), me ? T.walk : T.lookWalk, r.pick(me ? T.do : T.look), { kind: "falken", onDone: (x) => { s.life.addJoy(x, 0.008); x.needs.curiosity = Math.max(0, x.needs.curiosity - 0.15); } })); return true;
  }
  god(ev: "falcon_lost" | "falcon_queen") {
    const s = this.s, a = this.ag(this.who); if (ev === "falcon_lost") { if (a && this.bird()) this.lose(a); else if (a && this.pigeons > 1) this.sick(a); else s.addChron("event", T.sparrow, [], 0); return; }
    if (this.house() && a) { this.falcon ??= { name: this.r.pick(T.names) }; this.falcon.gone = undefined; this.pigeons = Math.min(FALKEN.most, this.pigeons + 6); s.life.addJoy(a, 0.2); s.drama.addRep(a, 0.15); } s.economy.add("fleisch", 18, "falken"); for (const x of s.living()) s.life.addJoy(x, 0.02); s.addChron("festival", (this.house() ? T.queen : T.eagle)(a?.info.name ?? "", this.falcon?.name ?? ""), a ? [a.info.id] : [], 0);
  }
  notes(a: Agent): string[] { return this.who === a.info.id ? [T.note(this.pigeons, this.bird()?.name)] : []; }
  view(): FalconView | undefined { if (!this.house()) return undefined; const d = this.s.dayAbs(), a = this.ag(this.who), at = a?.task?.kind === "beizjagd" && !a.inside && this.flies() ? { x: Math.round(a.x), y: Math.round(a.y) } : undefined; return { ...(a ? { who: a.info.name } : {}), pigeons: this.pigeons, ferrets: this.ferrets, caught: this.caught, letters: this.letters, ...(this.falcon ? { falcon: this.falcon.name } : {}), ...(this.falcon?.gone !== undefined ? { gone: Math.max(0, this.falcon.gone - d) } : {}), ...(at ? { hunt: at } : {}), ...(this.fence ? { fence: true as const } : {}), ...(this.lost ? { lost: this.lost } : {}), ...(this.ill ? { ill: this.ill } : {}) }; }
}
