// [Stage] Travelling players (server/buehne.ts, class Buehne, sim.buehne).
//  • From 70 people on, when the village has legends of its own (sagen.ts), a troupe stops by every few months, never in winter.
//    They set up their wagon on the square, ask around and perform one of the village's own legends on two evenings.
//  • Whoever the legend is about sits in the audience: proud, or red in the face. The legend is told more often afterwards.
//  • People throw coins into the hat. In a bigger village now and then somebody young runs away with the players.
// The players themselves are drawn by the client; they are not villagers.
import type { StageView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Legend } from "./sagen.ts";
import { Rng } from "./rng.ts";
import { T } from "./text/buehne.ts";
import { T as SIM } from "./text/sim.ts";

export const BUEHNE = { people: 70, day: 90, gap: [60, 120] as const, stay: 3, from: 18, to: 20.5, runaway: 90, runChance: 0.12 };
interface Show { name: string; from: number; until: number; legend: number; comic: boolean; x: number; y: number; played: number; saw: string[] }
export interface BuehneSave { v: 1; show?: Show; next: number; shows: number }

export class Buehne {
  show?: Show; shows = 0;
  private next = 0; private r = new Rng(1);
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 229 + 11 + Math.floor(this.s.T)); }
  save(): BuehneSave { return { v: 1, show: this.show, next: this.next, shows: this.shows }; }
  load(d?: BuehneSave) { this.show = d?.show; this.next = d?.next ?? 0; this.shows = d?.shows ?? 0; this.reseed(); }
  private legend(id: number): Legend | undefined { return this.s.sagen.legends.find((l) => l.id === id); }
  daily() {
    const s = this.s, d = s.dayAbs(), o = this.show;
    if (o) { if (d > o.from) this.after(o); if (d >= o.until || s.krank.quarantine) this.leave(o); return; }
    if (this.next === 0) this.next = d + this.r.int(10, 40);
    if (d < this.next || d < BUEHNE.day || s.reife.people() < BUEHNE.people || s.season() === "winter" || !s.sagen.legends.length || s.krank.quarantine || s.land.ration || s.drama.strangersAllowed?.() === false) return;
    this.come(d);
  }
  come(d = this.s.dayAbs()) {
    const s = this.s, r = this.r, L = s.sagen.legends.filter((x) => x.name); if (!L.length) return;
    const l = r.weighted(L, (x) => 1 + Math.min(6, x.tells) * 0.3), c = this.square(); this.next = d + r.int(...BUEHNE.gap); this.shows++;
    this.show = { name: r.pick(T.troupes), from: d, until: d + BUEHNE.stay, legend: l.id, comic: r.chance(0.45), x: c.x, y: c.y, played: 0, saw: [] };
    s.addChron("event", T.come(this.show.name), [], 0);
  }
  /** a corner of the square with room for the wagon */
  private square() {
    const s = this.s, P = s.tiles.plaza, set = new Set(P.map((p) => `${p.x},${p.y}`)), door = new Set(s.buildings.map((b) => `${b.door.x},${b.door.y}`)), full = (x: number, y: number) => [0, 1, 2].every((i) => [0, 1].every((j) => set.has(`${x + i},${y + j}`) && !door.has(`${x + i},${y + j}`)));
    return P.filter((p) => full(p.x, p.y)).sort((a, b) => a.y - b.y || a.x - b.x)[0] ?? P[0] ?? { x: 0, y: 0 };
  }
  private on() { const h = this.s.hour(); return !!this.show && this.s.dayAbs() < this.show.until && h >= BUEHNE.from && h < BUEHNE.to && this.s.stormUntil <= this.s.T; }
  /** sim.decide, in the evening: off to the square */
  evening(a: Agent): boolean {
    const s = this.s, o = this.show, h = s.hour(); if (!o || !this.on() || h > BUEHNE.to - 0.4 || s.age(a) < 4 || a.info.job === "innkeeper") return false;
    const hero = this.legend(o.legend)?.hero === a.info.id; if (!hero && !this.r.chance(0.35 + a.info.temperament.sociability * 0.4 + a.info.temperament.curiosity * 0.2 - (o.saw.includes(a.info.id) ? 0.35 : 0))) return false;
    const seats = s.tiles.plaza.filter((p) => p.y >= o.y + 2 && p.y <= o.y + 7 && Math.abs(p.x - o.x - 1) <= 5);
    s.assign(a, { kind: "theater", activity: "idle", duration: (BUEHNE.to - h) * 60, intentWalk: T.walk, intentDo: T.watch(o.name), dest: this.r.pick(seats.length ? seats : s.tiles.plaza), noTalk: true, onDone: (x) => { if (this.show && !this.show.saw.includes(x.info.id)) this.show.saw.push(x.info.id); if (x.coins >= 2) x.coins -= 0.5; s.life.addJoy(x, 0.015); x.needs.social = Math.max(0, x.needs.social - 0.3); } });
    return true;
  }
  /** the morning after a performance */
  private after(o: Show) {
    const s = this.s, r = this.r, l = this.legend(o.legend), who = l?.name ?? "", n = o.saw.length; if (o.played || !l || n < 5) return; o.played++;
    l.tells++; const a = l.hero ? s.agents.get(l.hero) : undefined;
    if (!a?.alive) { s.addChron("festival", T.played(o.name, who, n), [], 0); return; }
    const red = o.comic && r.chance(0.35 + a.info.temperament.anxiety * 0.6);
    s.addChron("festival", red ? T.mocked(o.name, who, n) : T.praised(o.name, who, n), [a.info.id], 0); s.drama.addRep(a, red ? -0.02 : 0.08); s.life.addJoy(a, red ? -0.04 : 0.08); s.setEmotion(a, red ? "shame" : "joy", 0.7); s.remember(a, red ? T.mockedMem : T.praisedMem);
  }
  private leave(o: Show) {
    const s = this.s, r = this.r; this.show = undefined;
    if (s.reife.people() >= BUEHNE.runaway && r.chance(BUEHNE.runChance)) {
      const a = r.shuffle(s.living().filter((x) => o.saw.includes(x.info.id) && s.age(x) >= 17 && s.age(x) < 26 && !x.spouse && ["farmer", "woodcutter", "weaver", "hunter", "merchant"].includes(x.info.job) && !x.life?.apprentice && x.info.temperament.curiosity > 0.65 && !s.krank.of(x) && !s.naehe.partnerOf(x) && !s.entw.isVisitor(x)))[0];
      if (a) { s.drama.depart(a, SIM.cause.movedAway, T.runaway(a.info.name, o.name), "event"); return; }
    }
    s.story("spielleute", 5, "misc", T.leave(o.name), [], 0);
  }
  view(): StageView | undefined { const o = this.show; return o ? { name: o.name, x: o.x, y: o.y, on: this.on(), title: this.legend(o.legend)?.name ?? "", days: o.until - this.s.dayAbs() } : undefined; }
}
