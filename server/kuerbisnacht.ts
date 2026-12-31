// [Pumpkin night] One evening a year on which everybody is somebody else (server/kuerbisnacht.ts, class Kuerbisnacht, sim.kuerbisnacht).
//  • From 45 people on, once there are allotments: on one evening in late autumn the pumpkins that won no prize stand carved in front of the doors, children go from
//    house to house in costume (AgentInfo.look.mask), and somebody tells the story with the hand.
//  • Two children dare each other to go into an empty house, if there is one.
//  • Hardship, gate "prank" (reife.ts): a prank goes too far. The council may ring a bell at ten, after which everybody is themselves again. God mode:
//    `prank_too_far` and `lantern_parade`.
import type { PumpkinView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/kuerbisnacht.ts";

export const NACHT = { people: 45, from: 256, to: 268, hours: [17, 22.8] as const, bell: 22, crowd: 34, costumes: 26, masks: 4, bad: 0.65, safe: 0.12 };
export interface KuerbisSave { v: 1; day: number; year: number; n: number; lanterns: number; best?: string; told: number; rules?: boolean; pranks: number }

export class Kuerbisnacht {
  /** the day of the last night */ private day = -1; private year = -1; n = 0; lanterns = 0; best?: string; /** what has happened tonight: 1 the dare, 2 the prank */ private told = 0; rules = false; pranks = 0; private dressed = new Set<string>(); private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 761 + 269 + Math.floor(this.s.T)); }
  save(): KuerbisSave { return { v: 1, day: this.day, year: this.year, n: this.n, lanterns: this.lanterns, best: this.best, told: this.told, rules: this.rules, pranks: this.pranks }; }
  load(d?: KuerbisSave) { this.day = d?.day ?? -1; this.year = d?.year ?? -1; this.n = d?.n ?? 0; this.lanterns = d?.lanterns ?? 0; this.best = d?.best; this.told = d?.told ?? 0; this.rules = d?.rules ?? false; this.pranks = d?.pranks ?? 0; this.dressed = new Set(this.s.living().filter((a) => a.info.look.mask).map((a) => a.info.id)); this.reseed(); }
  private end() { return this.rules ? NACHT.bell : NACHT.hours[1]; }
  on() { const h = this.s.hour(); return this.day === this.s.dayAbs() && h >= NACHT.hours[0] && h < this.end(); }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(), y = d % 360; if (y < NACHT.from || y > NACHT.to || this.year === s.year() || !s.lauben.house() || s.reife.people() < NACHT.people || s.krank.quarantine || s.land.ration > 0 || (s.stormUntil > s.T && y < NACHT.to - 1) || !(r.chance(0.35) || y >= NACHT.to - 2)) return; this.start(d);
  }
  private start(d: number) { const s = this.s, r = this.r, H = s.buildings.filter((b) => b.kind === "house" && b.construction === undefined && b.abandoned === undefined).length, L = s.living().filter((a) => s.age(a) >= 6 && !s.entw.isVisitor(a)); this.day = d; this.year = s.year(); this.n++; this.told = 0; this.lanterns = Math.max(3, Math.round(H * r.range(0.6, 1))); const a = L.length ? r.weighted(L, (x) => 0.2 + x.info.temperament.curiosity) : undefined; this.best = a?.info.name; if (a) s.life.addJoy(a, 0.06); s.addChron("festival", s.chronist.say("pumpkin_night", T.night.map((f) => f(a?.info.name ?? "?", this.lanterns))), a ? [a.info.id] : [], 0); }
  /** sim.ts, every step: costumes on and off, the dare, the prank */
  tick() {
    if (this.day !== this.s.dayAbs() && !this.dressed.size) return; const s = this.s, r = this.r, on = this.on(), h = s.hour();
    if (on && !this.dressed.size) { const L = s.living().filter((a) => s.age(a) >= 4 && !s.entw.isVisitor(a) && !a.inside?.startsWith("@") && (s.age(a) < 15 || r.chance(0.2))).slice(0, NACHT.costumes); for (const a of L) { this.look(a, r.int(1, NACHT.masks)); this.dressed.add(a.info.id); s.life.addJoy(a, 0.03); } }
    if (!on && this.dressed.size) { for (const id of this.dressed) { const a = s.agents.get(id); if (a) this.look(a); } this.dressed.clear(); }
    if (on && h >= 20 && !(this.told & 1)) { this.told |= 1; this.dare(); } if (on && h >= 21.2 && !(this.told & 2)) { this.told |= 2; if (r.chance(NACHT.bad * s.reife.level("prank") * (this.rules ? NACHT.safe : 1))) this.prank(); }
  }
  private look(a: Agent, mask?: number) { const { mask: _, ...look } = a.info.look; a.info.look = mask ? { ...look, mask } : look; this.s.outbox.push({ type: "agentAdded", agent: a.info }); }
  private dare() { const s = this.s, r = this.r, K = s.living().filter((a) => s.age(a) >= 7 && s.age(a) < 16 && !s.krank.of(a)); if (K.length < 2) return; const a = r.pick(K), b = r.pick(K.filter((x) => x !== a)), ruin = s.buildings.find((x) => x.abandoned !== undefined); s.life.addJoy(a, 0.05); s.life.addJoy(b, 0.03); s.setRel(a, b, (a.rel[b.info.id] ?? 0) + 0.12); s.setRel(b, a, (b.rel[a.info.id] ?? 0) + 0.12); s.addChron("misc", s.chronist.say(ruin ? "night_ruin" : "night_dare", (ruin ? T.ruin.map((f) => f(a.info.name, b.info.name, ruin.name)) : T.dare.map((f) => f(a.info.name, b.info.name)))), [a.info.id, b.info.id], 0); }
  // ------------------------------------------------------------ hardship
  private prank() { const s = this.s, r = this.r, L = s.living().filter((a) => s.age(a) >= 9 && s.age(a) < 22 && !s.entw.isVisitor(a)), V = s.living().filter((a) => s.age(a) >= 30 && !s.entw.isVisitor(a)); if (!L.length || !V.length) return; const a = r.pick(L), v = r.weighted(V, (x) => 0.1 + x.info.temperament.stubbornness); this.pranks++; s.setEmotion(v, "anger", 0.8); s.life.addJoy(v, -0.06); s.setRel(v, a, (v.rel[a.info.id] ?? 0) - 0.2); s.drama.addRep(a, -0.04); s.addChron("event", s.chronist.say("night_prank", T.prank.map((f) => f(a.info.name, v.info.name))), [a.info.id, v.info.id], 0); if (!this.rules && !s.drama.hasMotion("nacht_glocke")) s.drama.motion({ kind: "ext", ext: "nacht_glocke", prio: 3 }); }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.nacht_glocke = { text: () => T.motion, lean: (a) => a.info.conscience * 0.4 + a.info.temperament.stubbornness * 0.3 + (s.age(a) > 50 ? 0.35 : s.age(a) < 25 ? -0.4 : 0) - 0.25, apply: (_q, pass) => { if (!pass) return T.motionNo; this.rules = true; return T.motionYes; } };
  }
  freeTime(a: Agent): boolean {
    if (!this.on()) return false; const s = this.s, r = this.r, h = s.hour(), kid = s.age(a) < 15; if (s.age(a) < 4 || s.krank.of(a) || s.entw.isVisitor(a) || h > this.end() - 0.4 || (kid && s.age(a) < 7 && h > 20.5) || !r.chance(kid ? 0.8 : 0.35)) return false; if (s.living().filter((x) => x.task?.kind === "kuerbisnacht").length >= NACHT.crowd) return false;
    const H = kid ? s.buildings.filter((b) => b.kind === "house" && b.construction === undefined && Math.hypot(b.door.x - a.x, b.door.y - a.y) < 14) : []; s.assign(a, s.taskHelpers(a).outside(H.length ? s.neighbourTiles(r.pick(H).door, 1) : s.tiles.plaza, "talking", r.range(12, 30), T.walk, r.pick(kid ? T.kids : T.adults), { kind: "kuerbisnacht", onDone: (x) => { x.needs.social = clamp(x.needs.social - 0.3); s.life.addJoy(x, 0.012); } })); return true;
  }
  god(ev: "prank_too_far" | "lantern_parade") { const s = this.s; if (ev === "prank_too_far") { const n = this.pranks; this.prank(); if (this.pranks === n) s.addChron("event", T.knock, [], 0); return; } for (const a of s.living()) s.life.addJoy(a, s.age(a) < 15 ? 0.05 : 0.02); if (this.day !== s.dayAbs() || !this.on()) { if (s.hour() < NACHT.hours[1] - 1) { this.start(s.dayAbs()); return; } } s.addChron("festival", T.parade, [], 0); }
  view(): PumpkinView | undefined { if (!this.n) return undefined; const s = this.s, d = s.dayAbs() - this.day; return { n: this.n, lanterns: this.lanterns, ...(d === 0 && s.hour() >= 9 || d === 1 && s.hour() < 9 ? { out: true as const } : {}), ...(this.on() ? { on: true as const } : {}), ...(this.best ? { best: this.best } : {}), ...(this.rules ? { rules: true as const } : {}), ...(this.pranks ? { pranks: this.pranks } : {}) }; }
}
