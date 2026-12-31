// [Circus] The travelling circus (server/zirkus.ts, class Zirkus, sim.zirkus).
//  • From the third year on and with 55 people, a circus comes every summer for four days, if there is a free meadow of 5 × 5 tiles. A tent, wagons, an
//    elephant and a lion; every evening there is a show, and the coins people pay leave with the circus.
//  • Now and then an artist likes it here and stays.
//  • Hardship, gate "circus" (reife.ts): the lion gets out, the tent comes down, somebody young runs away with the circus. The council may ask for a fence
//    and an inspection. God mode: `lion_loose` and `grand_gala`. The artists are drawn by the client; they are not villagers.
import type { CircusView, Job } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import { Rng } from "./rng.ts";
import { freeSpot } from "./platz.ts";
import { T } from "./text/zirkus.ts";
import { T as SIM } from "./text/sim.ts";

export const ZIRKUS = { day: 720, people: 55, size: 5, stay: 4, from: 18, to: 20.6, summer: [95, 175] as const, seats: 60, price: 3, lion: 0.12, tent: 0.1, run: 0.12, stays: 0.18, safe: 0.3 };
interface Show { name: string; from: number; until: number; x: number; y: number; saw: string[]; bad?: boolean; /** the lion is out until this minute */ lion?: number }
export interface ZirkusSave { v: 1; show?: Show; next: number; visits: number; seen: number; lions: number; falls: number; gone: string[]; stayed: string[]; fence?: boolean }

export class Zirkus {
  show?: Show; visits = 0; /** tickets sold */ seen = 0; lions = 0; falls = 0; /** ran away with the circus */ gone: string[] = []; /** artists who stayed */ stayed: string[] = []; fence = false; private next = 0; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 593 + 113 + Math.floor(this.s.T)); }
  save(): ZirkusSave { return { v: 1, show: this.show, next: this.next, visits: this.visits, seen: this.seen, lions: this.lions, falls: this.falls, gone: this.gone, stayed: this.stayed, fence: this.fence }; }
  load(d?: ZirkusSave) { this.show = d?.show; this.next = d?.next ?? 0; this.visits = d?.visits ?? 0; this.seen = d?.seen ?? 0; this.lions = d?.lions ?? 0; this.falls = d?.falls ?? 0; this.gone = d?.gone ?? []; this.stayed = d?.stayed ?? []; this.fence = d?.fence ?? false; this.reseed(); }
  /** nobody builds or plants on the meadow while the tent stands */
  at(x: number, y: number) { const o = this.show; return !!o && x >= o.x && y >= o.y && x < o.x + ZIRKUS.size && y < o.y + ZIRKUS.size; }
  on() { const o = this.show, h = this.s.hour(); return !!o && !o.bad && h >= ZIRKUS.from && h < ZIRKUS.to; }
  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(), o = this.show, doy = d % 360; if (o) { if (d >= o.until || s.krank.quarantine) this.leave(o); else if (d > o.from) this.trouble(o); return; }
    if (d < ZIRKUS.day || s.reife.people() < ZIRKUS.people || s.krank.quarantine || s.land.ration > 0) return; if (this.next < d - 200) this.next = d - doy + r.int(...ZIRKUS.summer) + (doy > ZIRKUS.summer[1] ? 360 : 0); if (d >= this.next && doy >= ZIRKUS.summer[0] - 5 && doy <= ZIRKUS.summer[1] + 15) this.come();
  }
  private come(): boolean {
    const s = this.s, r = this.r, d = s.dayAbs(), c = s.tiles.plaza[Math.floor(s.tiles.plaza.length / 2)]!, p = freeSpot(s, ZIRKUS.size, ZIRKUS.size, c, 5, 45); if (!p) { this.next = d + 12; return false; }
    this.next = d - d % 360 + 360 + r.int(...ZIRKUS.summer); this.visits++; this.show = { name: r.pick(T.names), from: d, until: d + ZIRKUS.stay, x: p.x, y: p.y, saw: [] }; for (const a of s.living()) if (s.age(a) < 14) s.life.addJoy(a, 0.05); s.addChron("festival", s.chronist.say("zirkus_come", T.come.map((f) => f(this.show!.name))), [], 0); return true;
  }
  /** what may go wrong in the night */
  private trouble(o: Show) {
    const s = this.s, r = this.r, lv = s.reife.level("circus"); if (o.bad || lv <= 0) return; const k = lv * (this.fence ? ZIRKUS.safe : 1);
    if (s.stormUntil > s.T ? r.chance(0.5 * k) : r.chance(ZIRKUS.tent * k * 0.4)) { this.fall(o); return; } if (o.lion === undefined && r.chance(ZIRKUS.lion * k)) this.lion(o);
  }
  private leave(o: Show) {
    const s = this.s, r = this.r; this.show = undefined; const n = o.saw.length; s.addChron("event", s.chronist.say("zirkus_leave", T.leave.map((f) => f(o.name, n))), [], 0); const lv = s.reife.level("circus");
    if (lv > 0 && s.living().length > 60 && r.chance(ZIRKUS.run * lv)) { const L = s.living().filter((a) => s.age(a) >= 16 && s.age(a) < 25 && !a.spouse && !s.entw.isVisitor(a) && !a.inside?.startsWith("@") && !["priest", "monk", "healer", "teacher", "miller", "baker", "smith", "innkeeper"].includes(a.info.job)); if (L.length) { const a = r.weighted(L, (x) => 0.05 + x.info.temperament.curiosity ** 2); this.gone = [...this.gone, a.info.name].slice(-6); s.drama.depart(a, SIM.cause.movedAway, s.chronist.say("zirkus_gone", T.gone.map((f) => f(a.info.name, o.name))), "event"); return; } }
    if (n >= 10 && r.chance(ZIRKUS.stays)) this.stay(o.name);
  }
  /** an artist likes it here */
  private stay(circus: string): boolean {
    const s = this.s, r = this.r; if (s.wohnen.crowded() || !s.drama.strangersAllowed()) return false; const home = s.buildings.find((b) => b.kind === "tavern"); if (!home) return false; const i = r.int(0, T.arts.length - 1), a = s.createAgent({ surname: r.pick(T.surnames), sex: r.chance(0.5) ? "f" : "m", age: r.int(20, 38), job: s.economy.pickJob(undefined) as Job, homeId: home.id, temperament: { ...s.randTemperament(), curiosity: r.range(0.6, 0.95), sociability: r.range(0.55, 0.95) } });
    a.coins = r.int(15, 40); a.inside = undefined; a.x = home.door.x + 0.5; a.y = home.door.y + 0.5; s.life.ensure(a).arrived = s.dayAbs(); s.outbox.push({ type: "agentAdded", agent: a.info }); this.stayed = [...this.stayed, a.info.id].slice(-6); s.addChron("arrival", T.stays(a.info.name, T.arts[i]!, circus), [a.info.id], 0); return true;
  }
  // ------------------------------------------------------------ hardship
  private lion(o: Show) { const s = this.s, r = this.r; o.lion = s.T + 5 * 60; this.lions++; for (const a of s.living()) if (s.age(a) >= 4) s.setEmotion(a, "fear", 0.4 + a.info.temperament.anxiety * 0.4); const L = s.living().filter((a) => s.age(a) >= 7 && !s.entw.isVisitor(a)), a = L.length ? r.weighted(L, (x) => 0.1 + (1 - x.info.temperament.anxiety) + (x.info.job === "shepherd" ? 1 : 0)) : undefined; if (a) { s.drama.addRep(a, 0.12); s.life.addJoy(a, 0.08); s.remember(a, T.lionMem); } s.addChron("event", s.chronist.say("zirkus_lion", T.lion.map((f) => f(a?.info.name ?? "?"))), a ? [a.info.id] : [], 0); this.ask(); }
  private fall(o: Show) { const s = this.s, r = this.r; o.bad = true; this.falls++; const L = r.shuffle(s.living().filter((a) => s.age(a) >= 12 && !s.entw.isVisitor(a) && !a.inside?.startsWith("@"))).slice(0, 3), hit = L.filter((a) => r.chance(0.6) && s.heiler.hurt(a, "sprain")); s.addChron("event", s.chronist.say("zirkus_fall", T.fall.map((f) => f(o.name, hit.map((a) => a.info.name)))), hit.map((a) => a.info.id), 0); this.ask(); }
  private ask() { const s = this.s; if (!this.fence && !s.drama.hasMotion("zirkus_gitter")) s.drama.motion({ kind: "ext", ext: "zirkus_gitter", prio: 4 }); }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true;
    this.s.drama.extMotions.zirkus_gitter = { text: () => T.motion, lean: (a) => a.info.temperament.anxiety * 0.6 + a.info.conscience * 0.2 + (a.info.job === "shepherd" ? 0.4 : 0) - a.info.temperament.curiosity * 0.2 - 0.05, apply: (_q, pass) => { if (!pass) return T.motionNo; this.fence = true; return T.motionYes; } };
  }
  /** sim.decide, free time: at the wagons in the afternoon, in the evening under the big top */
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, o = this.show, h = s.hour(); if (!o || h < 10 || s.age(a) < 3 || s.entw.isVisitor(a) || s.krank.of(a) || s.stormUntil > s.T || (o.lion ?? 0) > s.T) return false; const { outside } = s.taskHelpers(a), mid = { x: o.x + 2, y: o.y + 1 };
    if (this.on() && h < ZIRKUS.to - 0.5) { if (!r.chance(o.saw.includes(a.info.id) ? 0.1 : 0.55) || a.coins < ZIRKUS.price + 2 && s.age(a) >= 14 || s.living().filter((x) => x.task?.kind === "zirkus").length >= ZIRKUS.seats) return false; const L = s.neighbourTiles(mid, 1); s.assign(a, outside(L, "idle", (ZIRKUS.to - h) * 60, T.walk, r.pick(T.watch), { kind: "zirkus", noTalk: true, onDone: (x) => { if (!o.saw.includes(x.info.id)) o.saw.push(x.info.id); this.seen++; if (s.age(x) >= 14) x.coins = Math.max(0, x.coins - ZIRKUS.price); s.life.addJoy(x, s.age(x) < 14 ? 0.05 : 0.025); x.needs.curiosity = Math.max(0, x.needs.curiosity - 0.5); x.needs.social = Math.max(0, x.needs.social - 0.3); } })); return true; }
    if (h >= 17.5 || !r.chance(s.age(a) < 14 ? 0.25 : 0.03)) return false; const L = s.neighbourTiles({ x: o.x + 2, y: o.y + ZIRKUS.size }, 2).filter((p) => p.y >= o.y + 3); s.assign(a, outside(L, "idle", r.range(25, 50), T.lookWalk, r.pick(T.look), { kind: "elefant", onDone: (x) => { s.life.addJoy(x, 0.012); } })); return true;
  }
  god(ev: "lion_loose" | "grand_gala") {
    const s = this.s; if (ev === "lion_loose") { if (this.show) this.lion(this.show); else s.addChron("event", T.cat, [], 0); return; }
    s.treasury += 40; for (const a of s.living()) s.life.addJoy(a, 0.035); if (this.show) { this.show.bad = undefined; this.show.lion = undefined; this.show.until = Math.max(this.show.until, s.dayAbs() + 2); s.addChron("festival", T.gala(this.show.name), [], 0); } else if (!this.come()) s.addChron("festival", T.juggler, [], 0);
  }
  notes(a: Agent): string[] { return this.stayed.includes(a.info.id) ? [T.note] : []; }
  view(): CircusView | undefined { const o = this.show, d = this.s.dayAbs(); if (!o && !this.visits) return undefined; return { visits: this.visits, seen: this.seen, ...(o ? { name: o.name, x: o.x, y: o.y, days: o.until - d, ...(this.on() ? { on: true as const } : {}), ...(o.bad ? { bad: true as const } : {}), ...((o.lion ?? 0) > this.s.T ? { lion: true as const } : {}) } : {}), ...(this.gone.length ? { gone: this.gone.length } : {}), ...(this.stayed.length ? { stayed: this.stayed.length } : {}), ...(this.fence ? { fence: true as const } : {}) }; }
}
