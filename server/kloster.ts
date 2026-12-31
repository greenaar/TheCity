// [Monastery] A small order settles near the village (server/kloster.ts, class Kloster, sim.kloster).
//  • Only a big, settled village (140 people, second year) is asked for land, and the council votes. If it agrees, the monastery becomes a
//    project like any other (`kloster` in wissensbaum.ts); if not, they come back a year later.
//  • Four people of the order move in. They pray, work in the garden, copy books and visit the sick and the lonely old.
//    They do not marry, are not moved around by housing and do not retire; when one dies somebody new is sent.
//  • They want a say: every few months they ask the council for something. `stance` (−1..1) remembers the answers. When it is low
//    their gate stays shut and they help nobody.
import type { Building, MonasteryView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Question } from "./drama.ts";
import { Rng, clamp } from "./rng.ts";
import { STRANGER_SURNAMES } from "./speech.ts";
import { T } from "./text/kloster.ts";

export const KLOSTER = { people: 140, day: 360, again: 360, order: 4, shut: -0.35, wishes: [100, 180] as const, grain: 80, coins: 90, sendAfter: 40 };
const WISH = ["grain", "sunday", "coins", "school"] as const; type Wish = (typeof WISH)[number];
export interface KlosterSave { v: 1; asked: boolean; last: number; opened?: number; stance: number; next: number; lost?: number; books: number; visits: number; school?: boolean; quiet?: number }

export class Kloster {
  /** the council has granted the land */
  asked = false; stance = 0.2; opened?: number; books = 0; visits = 0; school = false;
  private last = -999; private next = 0; private lost?: number; /** no dancing on Sundays until this day */ private quiet = 0;
  private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 233 + 71 + Math.floor(this.s.T)); }
  save(): KlosterSave { return { v: 1, asked: this.asked, last: this.last, opened: this.opened, stance: Math.round(this.stance * 1000) / 1000, next: this.next, lost: this.lost, books: Math.round(this.books * 100) / 100, visits: this.visits, school: this.school, quiet: this.quiet }; }
  load(d?: KlosterSave) { this.asked = d?.asked ?? false; this.last = d?.last ?? -999; this.opened = d?.opened; this.stance = d?.stance ?? 0.2; this.next = d?.next ?? 0; this.lost = d?.lost; this.books = d?.books ?? 0; this.visits = d?.visits ?? 0; this.school = d?.school ?? false; this.quiet = d?.quiet ?? 0; this.reseed(); }
  house(): Building | undefined { return this.s.buildings.find((b) => b.kind === "kloster" && b.construction === undefined); }
  order(): Agent[] { return this.s.living().filter((a) => a.info.job === "monk"); }
  /** their gate is open and they look after others */
  helps() { return !!this.house() && this.stance > KLOSTER.shut && this.order().length > 0; }

  daily() {
    const s = this.s, d = s.dayAbs(), b = this.house(); this.register();
    if (!b) {
      if (!this.asked && s.reife.people() >= KLOSTER.people && d >= KLOSTER.day && d - this.last >= KLOSTER.again && s.buildings.some((x) => x.kind === "church") && !s.krank.quarantine && !s.land.ration && !s.drama.hasMotion("kloster_land")) { this.last = d; s.addChron("event", T.come, [], 0); s.drama.motion({ kind: "ext", ext: "kloster_land", prio: 3 }); }
      return;
    }
    const L = this.order(); this.stance += (0.1 - this.stance) * 0.002;
    if (L.length < KLOSTER.order) { this.lost ??= d; if (d - this.lost >= KLOSTER.sendAfter) { this.lost = undefined; const a = this.arrive(b); s.addChron("arrival", T.sent(a.info.name), [a.info.id], 0); } } else this.lost = undefined;
    if (this.books >= 1) { this.books -= 1; this.copied(L); }
    if (d >= this.next && this.next && L.length) { this.next = d + this.r.int(...KLOSTER.wishes); const w = this.r.pick(WISH.filter((x) => x !== "school" || !this.school)); if (!s.drama.hasMotion("kloster_bitte")) s.drama.motion({ kind: "ext", ext: "kloster_bitte", arg: w, prio: 2 }); }
  }
  /** the monastery is finished (entwicklung.finishProject) */
  open(b: Building) {
    const s = this.s, d = s.dayAbs(); this.opened = d; this.next = d + this.r.int(...KLOSTER.wishes);
    const L = Array.from({ length: KLOSTER.order }, () => this.arrive(b)); s.addChron("arrival", T.moveIn(L.map((a) => a.info.name.split(" ")[0]!)), L.map((a) => a.info.id), 0);
  }
  private arrive(b: Building): Agent {
    const s = this.s, r = this.r, t = s.randTemperament(); t.curiosity = Math.max(t.curiosity, 0.5);
    const a = s.createAgent({ surname: r.pick(STRANGER_SURNAMES), sex: r.chance(0.5) ? "f" : "m", age: r.int(24, 52), job: "monk", homeId: b.id, temperament: t, conscience: r.range(0.65, 0.95) });
    a.beliefs.Glaube = r.range(0.6, 0.95); a.beliefs.Teilen = Math.max(a.beliefs.Teilen ?? 0, 0.3); a.workId = b.id; a.coins = 5; s.life.ensure(a).arrived = s.dayAbs(); if (!(b.residents ?? []).includes(a.info.id)) b.residents = [...(b.residents ?? []), a.info.id];
    const e = s.tiles.eastEdge; a.inside = undefined; a.x = e.x + 0.5; a.y = e.y + 0.5; s.outbox.push({ type: "agentAdded", agent: a.info }); return a;
  }
  private copied(L: Agent[]) {
    const s = this.s, a = L.length ? this.r.pick(L) : undefined; if (!a) return; s.entw.inspire();
    s.story("abschrift", 40, "misc", T.book(a.info.name, this.r.pick(T.titles)), [a.info.id], 0);
  }

  // ------------------------------------------------------------ their day
  /** sim.decide, before the ordinary work */
  preWork(a: Agent): boolean {
    if (a.info.job !== "monk") return false;
    const s = this.s, r = this.r, h = s.hour(), b = this.house(); if (!b) return false;
    const inside = (activity: "praying" | "working" | "learning" | "eating", dur: number, w: string, t: string, onDone?: (x: Agent) => void) => { s.assign(a, { kind: "kloster", activity, duration: dur, intentWalk: w, intentDo: t, dest: b.door, enter: b.id, noTalk: true, ...(onDone ? { onDone } : {}) }); return true; };
    if (h < 8 || (h >= 12 && h < 12.7) || (h >= 18 && h < 19)) return inside("praying", 40, T.home, T.pray, (x) => { x.needs.faith = 0; });
    if (s.isSunday() || h >= 19) return false;
    if (this.stance > KLOSTER.shut && r.chance(0.4)) { // the sick first
      const p = s.krank.patients().filter((x) => x.info.job !== "monk" && s.krank.of(x)!.until - s.T > 720 && s.krank.of(x)!.care !== s.dayAbs()).sort((p, q) => (s.krank.of(p)!.care ?? -1) - (s.krank.of(q)!.care ?? -1))[0], home = p && s.bById.get(p.info.homeId);
      if (p && home) { s.assign(a, { kind: "pflege", activity: "talking", duration: r.range(40, 70), intentWalk: T.sickWalk(p.info.name), intentDo: T.sickDo(p.info.name), dest: home.door, enter: home.id, noTalk: true, onDone: (x) => { const c = s.krank.of(p); if (c) { c.care = s.dayAbs(); c.until -= (c.until - s.T) * 0.15; } this.visits++; s.setRel(p, x, (p.rel[x.info.id] ?? 0) + 0.05); } }); return true; }
    }
    if (s.fuersorge.freeTime(a)) return true; // an old person who has nobody
    const winter = s.season() === "winter";
    if (!winter && r.chance(0.5)) { s.assign(a, { kind: "kloster", activity: "working", duration: r.range(70, 120), intentWalk: T.gardenWalk, intentDo: T.garden, dest: b.door, wander: { tiles: s.neighbourTiles(b.door, 2), next: 0 }, onDone: () => { s.economy.add("gemuese", 5, "kloster"); } }); return true; }
    return inside("learning", r.range(80, 130), T.home, T.copy, () => { this.books += 0.02; });
  }

  // ------------------------------------------------------------ the council
  private register() {
    if (this.registered) return; this.registered = true; const s = this.s, M = s.drama.extMotions;
    M.kloster_land = {
      text: () => T.landMotion,
      lean: (a) => (a.beliefs.Glaube ?? 0) * 0.6 + (a.beliefs.Fremde ?? 0) * 0.3 + (a.info.job === "healer" || a.info.job === "scholar" || a.info.job === "priest" ? 0.25 : 0) - (a.info.job === "farmer" ? 0.15 : 0) + 0.1,
      apply: (_q, pass) => { this.last = s.dayAbs(); if (pass) { this.asked = true; return T.landYes; } for (const a of s.living()) if ((a.beliefs.Glaube ?? 0) > 0.6) s.life.addJoy(a, -0.02); return T.landNo; },
    };
    M.kloster_bitte = {
      text: (q) => T.wish[(q.arg ?? "grain") as Wish],
      lean: (a, q) => (a.beliefs.Glaube ?? 0) * 0.5 + this.stance * 0.15 + (q.arg === "school" ? (a.beliefs.Neues ?? 0) * 0.3 + 0.2 : q.arg === "sunday" ? -a.info.temperament.sociability * 0.5 + 0.1 : (a.beliefs.Teilen ?? 0) * 0.3 - 0.05) + (a.info.job === "monk" ? 1 : 0),
      apply: (q, pass) => this.decided(q, pass),
    };
  }
  private decided(q: Question, pass: boolean): string {
    const s = this.s, w = (q.arg ?? "grain") as Wish; if (!pass) { const was = this.stance; this.stance = clamp(this.stance - 0.25, -1, 1); return was > KLOSTER.shut && this.stance <= KLOSTER.shut ? T.shut : T.no; }
    if (w === "grain" && !s.economy.take("korn", KLOSTER.grain)) return T.empty; if (w === "coins") { if (s.treasury < KLOSTER.coins) return T.empty; s.treasury -= KLOSTER.coins; }
    if (w === "school") { this.school = true; s.entw.inspire(); s.entw.inspire(); } if (w === "sunday") { this.quiet = s.dayAbs() + 180; for (const a of s.living()) s.life.addJoy(a, (a.beliefs.Glaube ?? 0) > 0.3 ? 0.02 : -0.015); }
    this.stance = clamp(this.stance + 0.25, -1, 1); return T.yes[w];
  }
  /** Sunday evenings without music, as promised (freizeit.ts) */
  noDancing() { return this.s.isSunday() && this.quiet > this.s.dayAbs(); }
  view(): MonasteryView | undefined { return this.house() ? { people: this.order().length, stance: Math.round(this.stance * 100) / 100, open: this.helps(), visits: this.visits, school: this.school } : undefined; }
}
