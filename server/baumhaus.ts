// [Tree house] Adults keep out (server/baumhaus.ts, class Baumhaus, sim.baumhaus).
//  • From 35 people and four children on: the children pick a tree near the village and build with planks that were surely not needed. No vote, because nobody asks.
//    Rope ladder, password, secret club. The adults know nothing about it, and say so without being asked.
//  • The password changes every few weeks. Whoever turns fifteen is too old and hands over the key, although there is no door.
//  • Hardship, gate "branch" (reife.ts): a branch breaks. A scare, a scratched knee, and weeks of repairs. The council may have props put under it, officially for
//    the tree. God mode: `branch_breaks` and `secret_club`.
import type { TreeHouseView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import { alive } from "./amt.ts";
import { freeSpot } from "./platz.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/baumhaus.ts";

interface Pt { x: number; y: number }
export const BAUM = { people: 35, kids: 4, age: [6, 15] as const, reach: [4, 20] as const, size: 2, step: [1.6, 3.4] as const, most: 7, word: [16, 38] as const, bad: 0.022, pause: 55, cost: 35, safe: 0.12, hours: [13, 19.5] as const };
export interface BaumSave { v: 1; at?: Pt; done: number; club: string[]; word: number; next: number; n: number; broke: number; props?: boolean; last: number }

export class Baumhaus {
  at?: Pt; /** percent */ done = 0; club: string[] = []; /** index into T.word */ word = 0; private next = 0; /** passwords so far */ n = 0; broke = 0; props = false; private last = -999; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 757 + 263 + Math.floor(this.s.T)); }
  save(): BaumSave { return { v: 1, at: this.at, done: this.done, club: this.club, word: this.word, next: this.next, n: this.n, broke: this.broke, props: this.props, last: this.last }; }
  load(d?: BaumSave) { this.at = d?.at; this.done = d?.done ?? 0; this.club = d?.club ?? []; this.word = d?.word ?? 0; this.next = d?.next ?? 0; this.n = d?.n ?? 0; this.broke = d?.broke ?? 0; this.props = d?.props ?? false; this.last = d?.last ?? -999; this.reseed(); }
  /** freizeit.ts: nobody builds or plants under the tree */
  on(x: number, y: number) { const p = this.at; return !!p && x >= p.x && y >= p.y && x < p.x + BAUM.size && y < p.y + BAUM.size; }
  private fits(a: Agent) { const g = this.s.age(a); return g >= BAUM.age[0] && g < BAUM.age[1] && !this.s.entw.isVisitor(a); }
  /** naechste.ts */
  children() { return this.s.living().filter((a) => this.fits(a)).length; }
  private round(): Pt[] { const p = this.at!, s = this.s, L: Pt[] = []; for (let y = p.y - 1; y <= p.y + BAUM.size; y++) for (let x = p.x - 1; x <= p.x + BAUM.size; x++) if (!this.on(x, y) && s.walkable(y * s.map.width + x)) L.push({ x, y }); return L; }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(); if (!this.at) { if (s.reife.people() >= BAUM.people && this.children() >= BAUM.kids && s.season() !== "winter" && !(s.land.ration > 0) && r.chance(0.06)) this.begin(); return; }
    for (const id of [...this.club]) { const a = alive(s, id); if (a && s.age(a) < BAUM.age[1]) continue; this.club.splice(this.club.indexOf(id), 1); if (a) { s.life.addJoy(a, -0.02); s.remember(a, T.mem); s.story("baum_alt", 40, "misc", s.chronist.say("tree_old", T.old.map((f) => f(a.info.name))), [id], 0); } }
    if (this.done < 100) return; if (d >= this.next && this.club.length) this.password();
    const lv = s.reife.level("branch") * (this.props ? BAUM.safe : 1); if (lv > 0 && d - this.last > BAUM.pause && r.chance(BAUM.bad * lv)) this.crack();
  }
  private begin(): boolean { const s = this.s, M = s.tiles.plaza, C = M[Math.floor(M.length / 2)] ?? s.buildings[0]!.door, p = freeSpot(s, BAUM.size, BAUM.size, C, ...BAUM.reach) ?? freeSpot(s, BAUM.size, BAUM.size, C, BAUM.reach[1], 40); if (!p) return false; this.at = p; this.done = 0; this.last = s.dayAbs(); s.addChron("event", s.chronist.say("tree_start", T.start), [], 0); return true; }
  private password() { const s = this.s, r = this.r, a = alive(s, r.pick(this.club)); this.next = s.dayAbs() + r.int(...BAUM.word); this.word = (this.word + r.int(1, T.word.length - 1)) % T.word.length; this.n++; if (a) s.story("baum_wort", 30, "misc", s.chronist.say("tree_word", T.words.map((f) => f(a.info.name, T.word[this.word]!))), [a.info.id], 0); }
  private built(a: Agent) { const s = this.s; if (this.done >= 100) return; this.done = Math.min(100, this.done + this.r.range(...BAUM.step) * (this.broke ? 1.4 : 1)); if (!this.club.includes(a.info.id)) this.club.push(a.info.id); if (this.done < 100) return; for (const id of this.club) { const x = alive(s, id); if (x) s.life.addJoy(x, 0.08); } s.addChron("festival", s.chronist.say(this.broke ? "tree_again" : "tree_done", (this.broke ? T.again : T.done).map((f) => f(a.info.name, this.club.length))), [a.info.id], 0); this.next = s.dayAbs() + 1; }
  // ------------------------------------------------------------ hardship
  private crack() { const s = this.s, r = this.r, K = this.club.map((id) => alive(s, id)).filter((a): a is Agent => !!a), a = K.length ? r.pick(K) : undefined; this.last = s.dayAbs(); this.broke++; this.done = 55; if (a) { s.setEmotion(a, "fear", 0.7); s.life.addJoy(a, -0.05); } s.addChron("event", s.chronist.say("tree_crack", T.crack.map((f) => f(a?.info.name ?? T.child))), a ? [a.info.id] : [], 0); if (!this.props && !s.drama.hasMotion("baumhaus_stuetze")) s.drama.motion({ kind: "ext", ext: "baumhaus_stuetze", prio: 3 }); }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.baumhaus_stuetze = { text: () => T.motion(BAUM.cost), lean: (a) => a.info.conscience * 0.3 + a.info.temperament.anxiety * 0.3 + (s.living().some((x) => x.info.parents.includes(a.info.id) && this.club.includes(x.info.id)) ? 0.5 : 0) + (s.treasury > 150 ? 0.05 : -0.4) - 0.1, apply: (_q, pass) => { if (!pass || s.treasury < BAUM.cost) return T.motionNo; s.treasury -= BAUM.cost; this.props = true; return T.motionYes; } };
  }
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, h = s.hour(); if (!this.at || h < BAUM.hours[0] || h >= BAUM.hours[1] - 0.5 || s.stormUntil > s.T || s.krank.of(a) || s.entw.isVisitor(a)) return false; const kid = this.fits(a);
    if (!r.chance(kid ? (this.done < 100 ? 0.3 : s.season() === "winter" ? 0.05 : 0.15) : s.age(a) >= 20 && s.age(a) < 60 && this.done > 20 ? 0.006 : 0)) return false; if (kid && s.living().filter((x) => x.task?.kind === "baumhaus").length >= BAUM.most) return false; const L = this.round(); if (!L.length) return false; const work = this.done < 100;
    s.assign(a, s.taskHelpers(a).outside(L, kid && work ? "working" : "talking", r.range(30, 70), kid ? T.walk : T.adultWalk, r.pick(kid ? (work ? T.work : T.meet) : T.adult), { kind: "baumhaus", ...(kid && work ? { carryWalk: "wood" as const } : {}), onDone: (x) => { x.needs.social = clamp(x.needs.social - 0.25); s.life.addJoy(x, 0.012); if (kid) { if (work) this.built(x); else if (!this.club.includes(x.info.id)) { this.club.push(x.info.id); s.story("baum_neu", 25, "misc", s.chronist.say("tree_joins", T.joins.map((f) => f(x.info.name))), [x.info.id], 0); } } } })); return true;
  }
  god(ev: "branch_breaks" | "secret_club") { const s = this.s; if (ev === "branch_breaks") { if (this.at && this.done > 10) this.crack(); else s.addChron("event", T.twig, [], 0); return; } const K = s.living().filter((a) => this.fits(a)); for (const a of K) s.life.addJoy(a, 0.06); if (!this.at && (!K.length || !this.begin())) { s.addChron("festival", T.blanket, [], 0); return; } this.done = 100; for (const a of K) if (!this.club.includes(a.info.id)) this.club.push(a.info.id); s.addChron("festival", T.party(this.club.length), [], 0); }
  notes(a: Agent): string[] { return this.club.includes(a.info.id) ? [T.note] : []; }
  view(): TreeHouseView | undefined { if (!this.at) return undefined; const n = this.s.living().filter((x) => x.task?.kind === "baumhaus" && x.phase === "do").length; return { x: this.at.x, y: this.at.y, done: Math.round(this.done), club: this.club.length, ...(this.done >= 100 && this.n ? { word: T.word[this.word]! } : {}), ...(n ? { now: n } : {}), ...(this.props ? { props: true as const } : {}), ...(this.broke ? { broke: this.broke } : {}) }; }
}
