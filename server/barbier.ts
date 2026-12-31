// [Barber] Hair, beards and everything one has not heard yet (server/barbier.ts, class Barbier, sim.barbier).
//  • Project `barbierstube` (50 people): somebody with scissors and a steady hand, mostly. Whoever has been there looks different afterwards (AgentInfo.look.cut).
//  • The chair is the best place for news: whoever waits hears what the barber knows, and the barber knows what everybody has said.
//  • Hardship, gate "barber" (reife.ts): a haircut goes terribly wrong, preferably right before a wedding. The council may ask for a big mirror, so that everybody
//    can say "stop" in time. God mode: `bad_haircut` and `new_hairdo`.
import type { BarberView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { alive, choose } from "./amt.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/barbier.ts";

export const BARBIER = { cuts: 6, /** the one nobody ordered */ awful: 9, every: 70, price: 2, open: [9, 18.5] as const, bad: 0.012, pause: 45, days: [18, 30] as const, cost: 40, safe: 0.2, news: 3 };
export interface BarbierSave { v: 1; who?: string; at: Record<string, number>; n: number; told: number; oops?: { id: string; until: number }; bad: number; mirror?: boolean; vogue?: number; last: number }

export class Barbier {
  who?: string; /** last visit */ private at: Record<string, number> = {}; n = 0; /** news passed on */ told = 0; oops?: BarbierSave["oops"]; bad = 0; mirror = false; /** the cut everybody wants */ vogue?: number; private last = -999; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 683 + 199 + Math.floor(this.s.T)); }
  save(): BarbierSave { return { v: 1, who: this.who, at: this.at, n: this.n, told: this.told, oops: this.oops, bad: this.bad, mirror: this.mirror, vogue: this.vogue, last: this.last }; }
  load(d?: BarbierSave) { this.who = d?.who; this.at = d?.at ?? {}; this.n = d?.n ?? 0; this.told = d?.told ?? 0; this.oops = d?.oops; this.bad = d?.bad ?? 0; this.mirror = d?.mirror ?? false; this.vogue = d?.vogue; this.last = d?.last ?? -999; this.reseed(); }
  house() { return this.s.buildings.find((b) => b.kind === "barbierstube" && b.construction === undefined); }
  mods(): Partial<Record<Lever, number>>[] { return this.house() && alive(this.s, this.who) ? [{ laune: 0.003 }] : []; }
  private look(a: Agent, cut: number) { if (a.info.look.cut === cut) return; a.info.look = { ...a.info.look, cut }; this.s.outbox.push({ type: "agentAdded", agent: a.info }); }
  private fits(a: Agent) { const s = this.s; return s.age(a) >= 4 && !s.entw.isVisitor(a) && s.figures.kindOf(a) === undefined && a.info.id !== this.who; }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(); if (this.oops && (d >= this.oops.until || !alive(s, this.oops.id))) { const a = alive(s, this.oops.id); this.oops = undefined; if (a) { this.look(a, r.int(1, BARBIER.cuts)); s.remember(a, T.grown); } }
    if (!this.house()) return; let a = alive(s, this.who); if (a && s.age(a) > 72) a = undefined; if (!a) { a = choose(s, r, (x) => x.info.temperament.sociability * 0.6 + x.info.temperament.curiosity * 0.2, ["weaver", "healer"], [18, 64]); if (!a) return; const was = this.who; this.who = a.info.id; s.life.addJoy(a, 0.1); s.addChron("event", (was ? T.heir : T.first)(a.info.name), [a.info.id], 0); }
    a.coins += 0.3; if (d % 90 === 11) this.vogue = r.int(1, BARBIER.cuts); if (d % 60 === 9) for (const id of Object.keys(this.at)) if (!alive(s, id)) delete this.at[id];
    const lv = s.reife.level("barber") * (this.mirror ? BARBIER.safe : 1); if (lv > 0 && !this.oops && d - this.last > BARBIER.pause && r.chance(BARBIER.bad * lv)) this.slip(a);
  }
  /** scissors down: the new look, and what is being said */
  private cut(x: Agent) {
    const s = this.s, r = this.r, a = alive(s, this.who); if (!a || this.oops?.id === x.info.id) return; this.at[x.info.id] = s.dayAbs(); this.n++; if (x.coins >= BARBIER.price + 2) { x.coins -= BARBIER.price; a.coins += BARBIER.price; } let k = this.vogue && r.chance(0.45) ? this.vogue : r.int(1, BARBIER.cuts); if (k === x.info.look.cut) k = k % BARBIER.cuts + 1; this.look(x, k); s.life.addJoy(x, 0.03 + x.info.temperament.sociability * 0.02);
    const to = a.knows.filter((n) => !x.knows.includes(n)).slice(-BARBIER.news), back = x.knows.filter((n) => !a.knows.includes(n)).slice(-BARBIER.news); for (const n of to) if (s.naehe.mayTell(a, x, n)) { s.learn(x, n); this.told++; } for (const n of back) if (s.naehe.mayTell(x, a, n)) { s.learn(a, n); this.told++; } x.needs.curiosity = clamp(x.needs.curiosity - 0.4); x.needs.social = clamp(x.needs.social - 0.4); s.setRel(x, a, (x.rel[a.info.id] ?? 0) + 0.02);
    s.story("barbier", 24, "misc", s.chronist.say("haircut", T.cuts.map((f) => f(x.info.name, a.info.name))), [x.info.id], 0);
  }
  // ------------------------------------------------------------ hardship
  private slip(a: Agent) {
    const s = this.s, r = this.r, P = s.life.pending.filter((p) => p.kind === "hochzeit").flatMap((p) => p.ids).map((id) => alive(s, id)).filter((x): x is Agent => !!x && this.fits(x)), L = s.living().filter((x) => this.fits(x) && s.age(x) >= 14 && s.age(x) < 60 && !x.info.look.hat), x = P.length ? r.pick(P) : L.length ? r.weighted(L, (y) => (s.naehe.datingPartnerOf(y) ? 3 : 1)) : undefined; if (!x) return; const love = P.length > 0 || !!s.naehe.datingPartnerOf(x);
    this.last = s.dayAbs(); this.bad++; this.oops = { id: x.info.id, until: this.last + r.int(...BARBIER.days) }; this.look(x, BARBIER.awful); s.setEmotion(x, "shame", 0.9); s.setEmotion(a, "shame", 0.5); s.life.addJoy(x, -0.07); s.setRel(x, a, (x.rel[a.info.id] ?? 0) - 0.25); s.drama.addRep(a, -0.03); s.addChron("event", s.chronist.say(love ? "awful_cut_love" : "awful_cut", (love ? T.awfulLove : T.awful).map((f) => f(x.info.name, a.info.name))), [x.info.id, a.info.id], 0); if (!this.mirror && !s.drama.hasMotion("barbier_spiegel")) s.drama.motion({ kind: "ext", ext: "barbier_spiegel", prio: 3 });
  }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.barbier_spiegel = { text: () => T.motion(BARBIER.cost), lean: (a) => a.info.temperament.anxiety * 0.4 + a.info.temperament.sociability * 0.3 + (this.oops?.id === a.info.id ? 1 : 0) + (s.treasury > 160 ? 0 : -0.4) - 0.1, apply: (_q, pass) => { if (!pass || s.treasury < BARBIER.cost) return T.motionNo; s.treasury -= BARBIER.cost; this.mirror = true; return T.motionYes; } };
  }
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, b = this.house(), h = s.hour(); if (!b || h < BARBIER.open[0] || h >= BARBIER.open[1] || s.krank.of(a) || s.entw.isVisitor(a)) return false; const { inside } = s.taskHelpers(a); if (a.info.id === this.who) { if (!r.chance(0.8)) return false; s.assign(a, inside(b, "working", r.range(90, 180), T.workWalk, r.pick(T.work), { kind: "frisieren" })); return true; }
    const m = alive(s, this.who); if (m?.task?.kind !== "frisieren" || m.inside !== b.id || !this.fits(a) || this.oops?.id === a.info.id || s.dayAbs() - (this.at[a.info.id] ?? -999) < BARBIER.every || !r.chance(0.18) || s.living().filter((x) => x.task?.kind === "haareschneiden").length >= 3) return false; s.assign(a, inside(b, "talking", r.range(25, 45), T.walk, r.pick(T.sit), { kind: "haareschneiden", onDone: (x) => this.cut(x) })); return true;
  }
  god(ev: "bad_haircut" | "new_hairdo") { const s = this.s, a = alive(s, this.who); if (ev === "bad_haircut") { if (this.house() && a) { this.oops = undefined; this.slip(a); } else s.addChron("event", T.bowl, [], 0); return; } this.vogue = this.r.int(1, BARBIER.cuts); for (const x of s.living()) { s.life.addJoy(x, 0.02); if (this.house() && this.fits(x) && s.age(x) >= 14 && s.age(x) < 40 && this.r.chance(0.5)) this.look(x, this.vogue); } s.addChron("festival", this.house() ? T.fashion : T.parting, [], 0); }
  notes(a: Agent): string[] { return [...(a.info.id === this.who ? [T.note] : []), ...(this.oops?.id === a.info.id ? [T.noteOops] : [])]; }
  view(): BarberView | undefined { if (!this.house()) return undefined; const a = alive(this.s, this.who), x = alive(this.s, this.oops?.id); return { ...(a ? { who: a.info.name } : {}), n: this.n, told: this.told, ...(x ? { oops: x.info.name } : {}), ...(this.mirror ? { mirror: true as const } : {}), ...(this.bad ? { bad: this.bad } : {}) }; }
}
