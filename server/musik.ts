// [Band] The village band and choir (server/musik.ts, class Musik, sim.musik).
//  • From 50 people on a few of them take up fiddle, flute and drum, others sing. They rehearse in the evening and slowly get better.
//  • They play at weddings, funerals and village festivals, and once a year, in summer, they give a concert. Whoever listens feels better; how much
//    depends on how well they play. The browser plays their tunes (client/klang.ts).
//  • Project `musikpavillon`: a bandstand on the square. Rehearsals are worth more, concerts are heard by more people.
//  • Hardship, gate "music" (reife.ts): instruments are stolen, or the band falls out and splits in two. The council may pay for new instruments and
//    a chest with a lock. God mode: `band_splits` and `grand_concert`.
import type { BandView, Instrument } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/musik.ts";

export const MUSIK = { people: 50, day: 150, max: 9, practice: 0.2, learn: 0.008, concert: 158, theft: 0.006, split: 0.006, silent: 45, apart: 70, chest: 55 };
export type Gig = "practice" | "wedding" | "funeral" | "feast" | "concert";
interface Player { id: string; play: Instrument; skill: number }
export interface MusikSave { v: 1; name?: string; band: Player[]; silent: number; split: number; other: string[]; chest?: boolean; last: number; year: number; concerts: number; gigs: number; thefts: number; next: number }
const PLAYS: Instrument[] = ["fiddle", "flute", "drum", "voice", "voice", "fiddle", "voice", "flute", "voice"], BUSY = ["sleep", "leave", "funeral", "council", "court", "pranger", "lost", "arrive", "shelter", "fire", "patrol", "verschuettet"];

export class Musik {
  name?: string; band: Player[] = []; /** no instruments until this day */ silent = 0; /** two bands until this day, `other` is the second one */ split = 0; other: string[] = []; chest = false; concerts = 0; gigs = 0; thefts = 0;
  private gig?: { k: Gig; x: number; y: number; until: number }; private last = -999; private year = -1; private next = 0; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 439 + 13 + Math.floor(this.s.T)); }
  save(): MusikSave { return { v: 1, name: this.name, band: this.band, silent: this.silent, split: this.split, other: this.other, chest: this.chest, last: this.last, year: this.year, concerts: this.concerts, gigs: this.gigs, thefts: this.thefts, next: this.next }; }
  load(d?: MusikSave) { this.name = d?.name; this.band = d?.band ?? []; this.silent = d?.silent ?? 0; this.split = d?.split ?? 0; this.other = d?.other ?? []; this.chest = d?.chest ?? false; this.last = d?.last ?? -999; this.year = d?.year ?? -1; this.concerts = d?.concerts ?? 0; this.gigs = d?.gigs ?? 0; this.thefts = d?.thefts ?? 0; this.next = d?.next ?? 0; this.gig = undefined; this.reseed(); }
  stand() { return this.s.buildings.find((b) => b.kind === "musikpavillon" && b.construction === undefined); }
  private ag(id: string): Agent | undefined { const a = this.s.agents.get(id); return a?.alive ? a : undefined; }
  /** 0..1, how well they play together */
  level() { const L = this.band; return L.length ? clamp(L.reduce((n, p) => n + p.skill, 0) / L.length * (this.split > this.s.dayAbs() ? 0.7 : 1)) : 0; }
  quiet() { return this.silent > this.s.dayAbs(); }
  mods(): Partial<Record<Lever, number>>[] { return this.band.length && !this.quiet() ? [{ laune: 0.002 + this.level() * 0.006 }] : []; }
  private spot(): { x: number; y: number } { const b = this.stand(); return b ? b.door : this.s.tiles.plaza[0] ?? this.s.entw.center(); }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(), y = Math.floor(d / 360), n = s.reife.people(); if (d < MUSIK.day || n < MUSIK.people) return;
    this.band = this.band.filter((p) => { const a = this.ag(p.id); return a && s.age(a) < 82; }); this.other = this.other.filter((id) => this.ag(id));
    if (d >= this.next && this.band.length < Math.min(MUSIK.max, 3 + Math.floor(n / 25))) this.join(d);
    if (this.silent && d >= this.silent) { this.silent = 0; s.addChron("event", T.carved, [], 0); }
    if (this.split && d >= this.split) this.peace();
    if (!this.name || s.krank.quarantine) return; if (d % 360 === MUSIK.concert && this.year !== y && this.band.length >= 3 && !this.quiet()) { this.year = y; this.concert(false); }
    const lv = s.reife.level("music"); if (lv > 0 && !this.quiet() && !this.split && d - this.last > 60) { if (r.chance(MUSIK.theft * lv * (this.chest ? 0.25 : 1))) this.steal(); else if (this.band.length >= 5 && r.chance(MUSIK.split * lv)) this.quarrel(); }
  }
  private join(d: number) {
    const s = this.s, r = this.r, have = new Set(this.band.map((p) => p.id)), L = s.living().filter((a) => !have.has(a.info.id) && s.age(a) >= 12 && s.age(a) < 66 && !s.entw.isVisitor(a) && !["monk", "watchman"].includes(a.info.job)); if (L.length < 4) return; const first = !this.name;
    for (let i = 0; i < (first ? 3 : 1); i++) { const a = r.weighted(L.filter((x) => !have.has(x.info.id)), (x) => 0.1 + x.info.temperament.sociability + x.info.temperament.curiosity * 0.6); have.add(a.info.id); const play = PLAYS[this.band.length % PLAYS.length]!; this.band.push({ id: a.info.id, play, skill: r.range(0.08, 0.3) + (s.entw.law("notenschrift") ? this.level() * 0.4 : 0) /* reads the old songs from the sheet */ }); s.life.addJoy(a, 0.06); if (!first) s.story("musik_neu", 40, "misc", r.pick(T.joined)(a.info.name, T.play[play]), [a.info.id], 0); }
    this.next = d + r.int(12, 30); if (first) { this.name = r.pick(T.names); s.addChron("event", T.founded(this.name, this.band.map((p) => s.first(this.ag(p.id)!))), this.band.map((p) => p.id), 0); }
  }
  /** everybody who can walks to the place and plays; true if there is music */
  play(k: Gig, at?: { x: number; y: number }, skip: string[] = []): boolean {
    const s = this.s, r = this.r; if (!this.name || this.quiet() || (this.split > s.dayAbs() && k !== "practice" && this.band.length - this.other.length < 2)) return false; const c = at ?? this.spot(), tiles = s.neighbourTiles(c, 1);
    const L = this.band.filter((p) => { const a = this.ag(p.id); return a && !skip.includes(p.id) && !(this.split && this.other.includes(p.id)) && !a.inside?.startsWith("@") && (!BUSY.includes(a.task?.kind ?? "") || (k === "funeral" && a.task?.kind === "funeral")) && !s.krank.of(a) && !s.heiler.hurts[p.id]; }); if (L.length < 2) return false; const dur = k === "practice" ? r.range(60, 100) : r.range(90, 130); this.gig = { k, x: c.x + 0.5, y: c.y + 0.5, until: s.T + dur + 40 };
    for (const p of L) { const a = this.ag(p.id)!; s.assign(a, { kind: "musik", activity: "idle", duration: dur, intentWalk: T.walk, intentDo: T.doing[k](T.play[p.play]), dest: r.pick(tiles), noTalk: true, onDone: (x) => { p.skill = clamp(p.skill + MUSIK.learn * (1 - p.skill) * (k === "practice" ? (this.stand() ? 1.5 : 1) * (s.entw.law("harmonie") ? 1.33 : 1) : 1.5)); s.life.addJoy(x, 0.015); x.needs.social = Math.max(0, x.needs.social - 0.25); } }); }
    if (k !== "practice") { this.gigs++; const q = this.level(); for (const x of s.living()) if (!x.inside?.startsWith("@") && r.chance(k === "concert" ? 0.8 : 0.35)) s.life.addJoy(x, 0.006 + q * (k === "concert" ? 0.05 : 0.02)); s.story(`musik_${k}`, k === "concert" ? 1 : 50, "festival", r.pick(T.gig[k])(this.name, q > 0.45), L.map((p) => p.id).slice(0, 4), 0); }
    return true;
  }
  private concert(great: boolean) { const s = this.s; if (!this.play("concert")) return false; this.concerts++; s.festivalUntil = Math.max(s.festivalUntil, s.T + 18 * 60); const n = s.nachbarn.towns.length * (great ? 8 : 4); if (n) { s.treasury += n; for (const t of s.nachbarn.towns) t.stance = clamp(t.stance + (great ? 0.08 : 0.03), -1, 1); } return true; }
  // ------------------------------------------------------------ hardship
  private steal() { const s = this.s, a = this.ag(this.band[0]?.id ?? ""); this.last = s.dayAbs(); this.silent = this.last + MUSIK.silent; this.thefts++; this.gig = undefined; for (const p of this.band) { const x = this.ag(p.id); if (x) { s.setEmotion(x, "sadness", 0.8); s.life.addJoy(x, -0.05); } } s.addChron("conflict", this.r.pick(T.stolen)(this.name!, a?.info.name ?? T.somebody), a ? [a.info.id] : [], 0); this.ask(); }
  private quarrel() {
    const s = this.s, r = this.r, A = this.band.map((p) => this.ag(p.id)).filter((a): a is Agent => !!a).sort((p, q) => q.info.temperament.stubbornness - p.info.temperament.stubbornness); if (A.length < 4) return; const [a, b] = A as [Agent, Agent]; this.last = s.dayAbs(); this.split = this.last + MUSIK.apart; this.other = [b.info.id, ...A.slice(2).filter((_, i) => i % 2).map((x) => x.info.id)];
    for (const x of A) for (const y of A) if (x !== y && this.other.includes(x.info.id) !== this.other.includes(y.info.id)) s.setRel(x, y, (x.rel[y.info.id] ?? 0) - 0.12); s.setEmotion(a, "anger", 0.8); s.setEmotion(b, "anger", 0.8); s.addChron("conflict", r.pick(T.split)(a.info.name, b.info.name), [a.info.id, b.info.id], 0);
  }
  private peace() { const s = this.s, L = this.band.map((p) => this.ag(p.id)).filter((a): a is Agent => !!a); this.split = 0; this.other = []; for (const x of L) { s.life.addJoy(x, 0.03); for (const y of L) if (x !== y) s.setRel(x, y, (x.rel[y.info.id] ?? 0) + 0.12); } s.addChron("event", T.peace(this.name ?? ""), L.slice(0, 2).map((a) => a.info.id), 0); }
  private ask() { const s = this.s; if (!this.chest && !s.drama.hasMotion("musik_truhe")) s.drama.motion({ kind: "ext", ext: "musik_truhe", prio: 4 }); }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.musik_truhe = { text: () => T.motion(this.name ?? "", MUSIK.chest), lean: (a) => (this.band.some((p) => p.id === a.info.id) ? 1 : 0) + a.info.temperament.sociability * 0.6 - 0.2 + (s.treasury > 250 ? 0.1 : -0.3), apply: (_q, pass) => { if (!pass || s.treasury < MUSIK.chest) return T.motionNo; s.treasury -= MUSIK.chest; this.chest = true; this.silent = 0; return T.motionYes; } };
  }
  /** sim.decide: an evening rehearsal; somebody starts, the others follow */
  freeTime(a: Agent): boolean {
    const s = this.s, h = s.hour(); if (h < 17 || h >= 19.5 || !this.band.length || this.quiet() || (this.gig && this.gig.until > s.T) || !this.band.some((p) => p.id === a.info.id) || !this.r.chance(MUSIK.practice)) return false;
    return this.play("practice") && a.task?.kind === "musik";
  }
  god(ev: "band_splits" | "grand_concert") {
    const s = this.s; if (ev === "band_splits") { if (!this.name || this.band.length < 4) { s.addChron("event", T.spoons, [], 0); return; } if (this.split) this.steal(); else this.quarrel(); return; }
    this.silent = 0; if (this.split) this.peace(); for (const p of this.band) p.skill = clamp(p.skill + 0.12); for (const a of s.living()) s.life.addJoy(a, 0.03); const h = s.hour(); if (!this.name || !(h > 8 && h < 21 && this.concert(true))) s.addChron("festival", T.sing, [], 0); else s.addChron("festival", T.grand(this.name), [], 0);
  }
  notes(a: Agent): string[] { const p = this.band.find((x) => x.id === a.info.id); return p ? [T.note(T.play[p.play], this.name ?? "", Math.round(p.skill * 100))] : []; }
  view(): BandView | undefined {
    if (!this.name || !this.band.length) return undefined; const s = this.s, d = s.dayAbs(), g = this.gig, on = this.band.filter((p) => { const a = this.ag(p.id); return a?.task?.kind === "musik" && a.phase === "do"; }), live = g && g.until > s.T && on.length > 1;
    return { name: this.name, members: this.band.length, skill: Math.round(this.level() * 100), concerts: this.concerts, gigs: this.gigs, ...(live ? { now: g.k, x: g.x, y: g.y, on: on.map((p) => ({ id: p.id, play: p.play })) } : {}), ...(this.silent > d ? { silent: this.silent - d } : {}), ...(this.split > d ? { split: this.split - d } : {}), ...(this.chest ? { chest: true as const } : {}) };
  }
}
