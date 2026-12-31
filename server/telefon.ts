// [Telephone] The exchange (server/telefon.ts, class Telefon, sim.telefon).
//  • Project `fernsprechamt` (150 people, after the telegraph): an exchange with an operator who plugs the lines together. First the important houses get a
//    wire, then families who can pay for it. A call saves a walk, keeps friends close and brings the doctor sooner.
//  • Hardship, gate "phone" (reife.ts): the operator listens in, and a secret goes round; in a storm the lines go quiet for days. The council may ask for an
//    oath of silence. God mode: `overheard_call` and `far_call`.
import type { BuildingKind, PhoneView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { alive, choose } from "./amt.ts";
import { Rng } from "./rng.ts";
import { T } from "./text/telefon.ts";

export const TELEFON = { every: 4, most: 18, rent: 0.3, rich: 45, call: 0.09, from: 8, to: 21, listen: 0.016, storm: 0.25, quiet: [2, 5] as const, pause: 40, safe: 0.2, reach: 34 };
const FIRST: BuildingKind[] = ["rathaus", "spital", "bahnhof", "hotel", "spritzenhaus", "tavern", "posthaus", "kaffeehaus"];
export interface TelefonSave { v: 1; who?: string; lines: string[]; next: number; calls: number; quiet: number; heard: number; oath?: boolean; last: number }

export class Telefon {
  who?: string; /** buildings with a wire */ lines: string[] = []; private next = 0; calls = 0; /** the lines are dead until this day */ quiet = 0; heard = 0; oath = false; private last = -999; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 647 + 173 + Math.floor(this.s.T)); }
  save(): TelefonSave { return { v: 1, who: this.who, lines: this.lines, next: this.next, calls: this.calls, quiet: this.quiet, heard: this.heard, oath: this.oath, last: this.last }; }
  load(d?: TelefonSave) { this.who = d?.who; this.lines = d?.lines ?? []; this.next = d?.next ?? 0; this.calls = d?.calls ?? 0; this.quiet = d?.quiet ?? 0; this.heard = d?.heard ?? 0; this.oath = d?.oath ?? false; this.last = d?.last ?? -999; this.reseed(); }
  house() { return this.s.buildings.find((b) => b.kind === "fernsprechamt" && b.construction === undefined); }
  runs() { return !!this.house() && !!alive(this.s, this.who) && this.quiet <= this.s.dayAbs() && this.lines.length > 1; }
  mods(): Partial<Record<Lever, number>>[] { const k = Math.min(1, this.lines.length / 10); return this.runs() ? [{ handel: 1 + 0.03 * k, gesund: 1 - 0.02 * k, fleiss: 1 + 0.01 * k }] : []; }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(), b = this.house(); if (!b) return; let a = alive(s, this.who); if (a && s.age(a) > 68) a = undefined;
    if (!a) { a = choose(s, r, (x) => x.info.temperament.sociability * 0.6 + x.info.conscience * 0.2, ["merchant"], [16, 60]); if (!a) return; const was = this.who; this.who = a.info.id; s.life.addJoy(a, 0.1); s.addChron("event", (was ? T.heir : T.first)(a.info.name), [a.info.id], 0); }
    a.coins += 0.6; this.lines = this.lines.filter((id) => s.bById.get(id) && s.bById.get(id)!.construction === undefined); if (this.quiet && d >= this.quiet) { this.quiet = 0; s.story("telefon_wieder", 10, "event", T.back(a.info.name), [a.info.id], 0); }
    for (const id of this.lines) { const h = s.living().find((x) => x.info.homeId === id && x.coins > 20); if (h) { h.coins -= TELEFON.rent; s.treasury += TELEFON.rent * 0.6; a.coins += TELEFON.rent * 0.1; } }
    if (d >= this.next && this.lines.length < TELEFON.most && this.quiet <= d) { const x = this.want(b); if (x) { this.next = d + TELEFON.every; this.lines.push(x.id); const who = s.living().find((y) => y.info.homeId === x.id); s.story("telefon_neu", 9, "event", s.chronist.say(who ? "phone_home" : "phone_house", who ? T.home.map((f) => f(who.info.name, this.lines.length)) : T.public.map((f) => f(x.name, this.lines.length))), who ? [who.info.id] : [], 0); } }
    const lv = s.reife.level("phone"); if (lv <= 0 || !this.runs() || d - this.last <= TELEFON.pause) return; if (s.stormUntil > s.T - 1440 && s.stormUntil > 0 && r.chance(TELEFON.storm * lv)) { this.last = d; this.quiet = d + r.int(...TELEFON.quiet); s.addChron("event", T.dead(this.quiet - d), [a.info.id], 0); return; } if (r.chance(TELEFON.listen * lv * (this.oath ? TELEFON.safe : 1))) this.listen(a);
  }
  /** who gets the next wire: the important houses first, then those who can pay */
  private want(b: { x: number; y: number }) { const s = this.s, has = new Set(this.lines), near = (x: { x: number; y: number }) => Math.hypot(x.x - b.x, x.y - b.y) < TELEFON.reach; for (const k of FIRST) { const h = s.buildings.find((x) => x.kind === k && x.construction === undefined && !has.has(x.id) && near(x)); if (h) return h; } const L = s.living().filter((x) => x.coins >= TELEFON.rich && s.age(x) >= 20 && !has.has(x.info.homeId)).sort((p, q) => q.coins - p.coins); for (const x of L) { const h = s.bById.get(x.info.homeId); if (h && h.kind === "house" && near(h)) return h; } return undefined; }
  // ------------------------------------------------------------ hardship
  private listen(a: Agent): boolean { const s = this.s, r = this.r, L = s.living().filter((x) => s.age(x) >= 16 && x !== a && !s.entw.isVisitor(x) && this.lines.includes(x.info.homeId)), x = L.length ? r.pick(L) : undefined; if (!x) return false; const O = L.filter((y) => y !== x), y = O.length ? r.pick(O) : undefined; this.last = s.dayAbs(); this.heard++; s.setEmotion(x, "shame", 0.8); s.life.addJoy(x, -0.05); s.setRel(x, a, (x.rel[a.info.id] ?? 0) - 0.35); s.drama.addRep(a, -0.06); if (y) s.setRel(y, a, (y.rel[a.info.id] ?? 0) - 0.15); s.addChron("conflict", s.chronist.say("phone_heard", T.heard.map((f) => f(a.info.name, x.info.name, r.pick(T.secrets)))), [x.info.id, a.info.id], 0); if (!this.oath && !s.drama.hasMotion("telefon_eid")) s.drama.motion({ kind: "ext", ext: "telefon_eid", prio: 4 }); return true; }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.telefon_eid = { text: () => T.motion, lean: (a) => a.info.conscience * 0.5 + a.info.temperament.anxiety * 0.3 + (this.lines.includes(a.info.homeId) ? 0.3 : -0.1) - (a.info.id === this.who ? 0.5 : 0) - 0.2, apply: (_q, pass) => { if (!pass) return T.motionNo; this.oath = true; const a = alive(s, this.who); if (a) s.remember(a, T.oathMem); return T.motionYes; } };
  }
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, b = this.house(), h = s.hour(); if (!b || h < TELEFON.from || h >= TELEFON.to || s.krank.of(a) || s.entw.isVisitor(a)) return false; const { inside } = s.taskHelpers(a);
    if (a.info.id === this.who) { if (h >= 18 || !r.chance(0.75)) return false; s.assign(a, inside(b, "working", r.range(90, 180), T.workWalk, r.pick(this.quiet > s.dayAbs() ? T.idle : T.work), { kind: "vermitteln" })); return true; }
    if (s.age(a) < 12 || !this.runs() || !this.lines.includes(a.info.homeId) || !r.chance(TELEFON.call * (0.5 + a.info.temperament.sociability))) return false; const home = s.bById.get(a.info.homeId); if (!home) return false; const L = s.living().filter((x) => x !== a && s.age(x) >= 12 && x.info.homeId !== a.info.homeId && this.lines.includes(x.info.homeId) && (a.rel[x.info.id] ?? 0) > 0.05), o = L.length ? r.weighted(L, (x) => 0.1 + (a.rel[x.info.id] ?? 0)) : undefined; if (!o) return false;
    s.assign(a, inside(home, "talking", r.range(8, 25), T.callWalk, r.pick(T.call)(s.first(o)), { kind: "telefonieren", noTalk: true, onDone: (x) => { this.calls++; x.needs.social = Math.max(0, x.needs.social - 0.35); if (o.alive) { o.needs.social = Math.max(0, o.needs.social - 0.2); s.setRel(x, o, (x.rel[o.info.id] ?? 0) + 0.015); s.setRel(o, x, (o.rel[x.info.id] ?? 0) + 0.015); } } })); return true;
  }
  god(ev: "overheard_call" | "far_call") { const s = this.s, a = alive(s, this.who); if (ev === "overheard_call") { if (!(this.house() && a && this.listen(a))) s.addChron("event", T.cups, [], 0); return; } s.treasury += 45; for (const x of s.living()) s.life.addJoy(x, 0.02); s.addChron("festival", a && this.house() ? T.far(a.info.name, s.nachbarn.towns[0]?.name ?? T.somewhere) : T.farLetter, a ? [a.info.id] : [], 0); }
  notes(a: Agent): string[] { return a.info.id === this.who ? [T.note] : []; }
  view(): PhoneView | undefined { const b = this.house(); if (!b) return undefined; const a = alive(this.s, this.who), d = this.s.dayAbs(); return { ...(a ? { who: a.info.name } : {}), lines: this.lines, calls: this.calls, ...(this.runs() ? { on: true as const } : {}), ...(this.quiet > d ? { quiet: this.quiet - d } : {}), ...(this.oath ? { oath: true as const } : {}), ...(this.heard ? { heard: this.heard } : {}) }; }
}
