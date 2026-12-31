// [Newspaper office] Yesterday, printed today (server/redaktion.ts, class Redaktion, sim.redaktion).
//  • Project `redaktion` (140 people, after the printing house): a daily sheet with one headline, taken from yesterday's chronicle. Two children sell it on the
//    square in the morning and shout. The village gazette of the chronicler goes on as before, once a week.
//  • Hardship, gate "falsehood" (reife.ts): a headline is made up, and people believe it for a day or two: some pack, some hoard, some say that they always knew.
//    Then comes the correction, small, on page four. The council may pay for a proofreader. God mode: `false_headline` and `exclusive`.
import type { PressView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { alive, choose } from "./amt.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/redaktion.ts";

export const PRESSE = { open: [7.5, 11] as const, price: 1, most: 40, bad: 0.02, pause: 40, safe: 0.12, cost: 70, days: [1, 2] as const, long: 120 };
export interface PresseSave { v: 1; who?: string; kids: string[]; head: string; day: number; copies: number; sold: number; lie?: { k: number; until: number }; lies: number; proof?: boolean; last: number }

export class Redaktion {
  who?: string; /** the children who sell it */ kids: string[] = []; head = ""; private day = -1; /** left over today */ copies = 0; sold = 0; /** which untruth everybody believes */ lie?: PresseSave["lie"]; lies = 0; proof = false; private last = -999; private read = new Set<string>(); private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 983 + 103 + Math.floor(this.s.T)); }
  save(): PresseSave { return { v: 1, who: this.who, kids: this.kids, head: this.head, day: this.day, copies: this.copies, sold: this.sold, lie: this.lie, lies: this.lies, proof: this.proof, last: this.last }; }
  load(d?: PresseSave) { this.who = d?.who; this.kids = d?.kids ?? []; this.head = d?.head ?? ""; this.day = d?.day ?? -1; this.copies = d?.copies ?? 0; this.sold = d?.sold ?? 0; this.lie = d?.lie; this.lies = d?.lies ?? 0; this.proof = d?.proof ?? false; this.last = d?.last ?? -999; this.read.clear(); this.reseed(); }
  house() { return this.s.buildings.find((b) => b.kind === "redaktion" && b.construction === undefined); }
  mods(): Partial<Record<Lever, number>>[] { return this.house() && alive(this.s, this.who) ? [{ lehre: 1.02, laune: this.lie ? -0.004 : 0.003 }] : []; }
  /** the first sentence of something from yesterday, without the small print */
  private news(d: number): string {
    const s = this.s, y = Math.floor((d - 1) / 360) + 1, day = (d - 1) % 360 + 1, W: Record<string, number> = { festival: 3, conflict: 3, discovery: 3, event: 2.5, birth: 1, arrival: 1, death: 0.6, misc: 0.5 }, L = s.chronicle.slice(-60).filter((e) => e.year === y && e.day === day && W[e.kind]); if (!L.length) return this.r.pick(T.quiet);
    const t = this.r.weighted(L, (e) => W[e.kind]!).text.replace(/\*\*/g, ""), cut = /^.{12,}?[.!?](?=\s|$)/.exec(t)?.[0] ?? t; return cut.length > PRESSE.long ? `${cut.slice(0, PRESSE.long - 1).replace(/\s+\S*$/, "")} …` : cut;
  }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(); if (!this.house()) return; let a = alive(s, this.who); if (a && s.age(a) > 74) a = undefined; this.read.clear();
    if (!a) { a = choose(s, r, (x) => x.info.temperament.curiosity * 0.5 + x.info.temperament.sociability * 0.2, ["scholar", "merchant"], [22, 66]); if (!a) return; const was = this.who; this.who = a.info.id; s.life.addJoy(a, 0.1); s.addChron("event", (was ? T.heir : T.first)(a.info.name), [a.info.id], 0); }
    this.kids = this.kids.filter((id) => { const x = alive(s, id); return x && s.age(x) < 15; }); for (let i = 0; i < 4 && this.kids.length < 2; i++) { const L = s.living().filter((x) => s.age(x) >= 9 && s.age(x) < 14 && !s.entw.isVisitor(x) && !this.kids.includes(x.info.id)); if (!L.length) break; this.kids.push(r.weighted(L, (x) => 0.1 + x.info.temperament.sociability).info.id); }
    if (this.lie && d >= this.lie.until) this.correct(a); if (s.krank.quarantine) { this.copies = 0; return; } this.day = d; this.copies = Math.min(PRESSE.most, Math.round(s.reife.people() * 0.25));
    const lv = s.reife.level("falsehood") * (this.proof ? PRESSE.safe : 1); if (!this.lie && lv > 0 && d - this.last > PRESSE.pause && r.chance(PRESSE.bad * lv)) this.invent(); else if (!this.lie) this.head = this.news(d);
  }
  // ------------------------------------------------------------ hardship
  private invent(): boolean {
    const s = this.s, r = this.r, a = alive(s, this.who); if (!this.house() || !a || this.lie) return false; const k = r.int(0, T.lies.length - 1); this.lie = { k, until: s.dayAbs() + r.int(...PRESSE.days) }; this.last = s.dayAbs(); this.lies++; this.head = T.lies[k]!; this.copies = Math.max(this.copies, 15); for (const x of s.living()) if (s.age(x) > 12 && r.chance(0.35)) s.setEmotion(x, x.info.temperament.anxiety > 0.4 ? "fear" : "curious", 0.6);
    s.addChron("event", s.chronist.say("presse_ente", T.duck.map((f) => f(a.info.name, T.lies[k]!))), [a.info.id], 0); if (!this.proof && !s.drama.hasMotion("presse_lektor")) s.drama.motion({ kind: "ext", ext: "presse_lektor", prio: 4 }); return true;
  }
  private correct(a: Agent) { const s = this.s, L = this.lie!; this.lie = undefined; s.drama.addRep(a, -0.08); s.setEmotion(a, "shame", 0.5); for (const x of s.living()) if (x.task?.kind === "zeitungsangst") x.task = undefined; s.addChron("misc", s.chronist.say("presse_richtig", T.sorry.map((f) => f(a.info.name, T.lies[L.k]!))), [a.info.id], 0); }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.presse_lektor = { text: () => T.motion(PRESSE.cost), lean: (a) => a.info.conscience * 0.4 + a.info.temperament.anxiety * 0.3 - a.info.temperament.curiosity * 0.2 + (s.treasury > 250 ? 0.1 : -0.3), apply: (_q, pass) => { if (!pass || s.treasury < PRESSE.cost) return T.motionNo; s.treasury -= PRESSE.cost; this.proof = true; return T.motionYes; } };
  }
  /** sim.decide, before work: selling, and whoever believes everything */
  morning(a: Agent): boolean {
    const s = this.s, r = this.r, h = s.hour(), me = a.info.id; if (!this.house() || s.krank.of(a) || s.stormUntil > s.T || s.entw.isVisitor(a) || !alive(s, this.who)) return false; const { outside, home } = s.taskHelpers(a);
    if (this.kids.includes(me)) { const free = h >= 6.8 && h < 7.7 || s.isSunday() && h >= 9 && h < 12 || h >= 13 && h < 15; if (!free || !this.copies || this.day !== s.dayAbs() || !r.chance(0.8)) return false; s.assign(a, outside(s.tiles.plaza, "trading", h < 8 ? Math.max(10, (7.8 - h) * 60) : r.range(30, 60), T.sellWalk, r.pick(T.sell), { kind: "zeitungskind", onDone: (x) => { const n = Math.min(this.copies, r.int(2, 6)); this.copies -= n; this.sold += n; x.coins += n * 0.2; s.treasury += n * 0.3; s.life.addJoy(x, 0.01); } })); return true; }
    if (!this.lie || h < 8 || h > 19 || s.age(a) < 16 || ["priest", "healer", "innkeeper", "teacher"].includes(a.info.job) || !r.chance(0.05 + a.info.temperament.anxiety * 0.1) || s.living().filter((x) => x.task?.kind === "zeitungsangst").length >= 16) return false;
    s.assign(a, outside(s.neighbourTiles(home.door, 1), "idle", r.range(25, 60), T.panicWalk, r.pick(T.panic), { kind: "zeitungsangst", onDone: (x) => s.life.addJoy(x, -0.006) })); return true;
  }
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, b = this.house(), h = s.hour(), me = a.info.id; if (!b || h < 7 || h > 21 || s.krank.of(a) || s.entw.isVisitor(a) || !alive(s, this.who)) return false; const { inside, outside } = s.taskHelpers(a);
    if (me === this.who) { if (s.isSunday() || h > 19 || !r.chance(0.8)) return false; s.assign(a, inside(b, "working", r.range(60, 130), T.workWalk, r.pick(T.work), { kind: "redaktion" })); return true; }
    if (this.day !== s.dayAbs() || !this.copies || this.read.has(me) || s.age(a) < 14 || a.coins < PRESSE.price * 5 || !r.chance(0.05 + a.info.temperament.curiosity * 0.08) || s.stormUntil > s.T) return false; this.read.add(me);
    s.assign(a, outside(s.tiles.plaza, "idle", r.range(12, 30), T.readWalk, r.pick(this.lie ? T.shocked : T.reads), { kind: "zeitungleser", onDone: (x) => { if (this.copies > 0) { this.copies--; this.sold++; const p = Math.min(Math.max(0, x.coins), PRESSE.price); x.coins -= p; s.treasury += p * 0.5; const w = alive(s, this.who); if (w) w.coins += p * 0.5; } s.life.addJoy(x, 0.008); x.needs.curiosity = clamp(x.needs.curiosity - 0.3); } })); return true;
  }
  god(ev: "false_headline" | "exclusive") { const s = this.s; if (ev === "false_headline") { if (!this.invent()) s.addChron("event", this.lie ? T.second : T.rumour, [], 0); return; } const a = alive(s, this.who); if (this.lie && a) this.correct(a); if (this.house()) this.sold += s.living().length; for (const x of s.living()) { s.life.addJoy(x, 0.025); x.needs.curiosity = clamp(x.needs.curiosity - 0.3); } s.addChron("festival", this.house() ? T.scoop : T.fence, [], 0); }
  notes(a: Agent): string[] { return !this.house() ? [] : a.info.id === this.who ? [T.note] : this.kids.includes(a.info.id) ? [T.noteKid] : []; }
  view(): PressView | undefined { if (!this.house()) return undefined; const s = this.s, S = this.kids.filter((id) => alive(s, id)?.task?.kind === "zeitungskind"); return { who: alive(s, this.who)?.info.name, head: this.head, sold: Math.round(this.sold), ...(S.length ? { sell: S } : {}), ...(this.lie ? { lie: true as const } : {}), ...(this.proof ? { proof: true as const } : {}), ...(this.lies ? { lies: this.lies } : {}) }; }
}
