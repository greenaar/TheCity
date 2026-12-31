// [Rival town] One of the neighbours wants to be better at everything (server/rivale.ts, class Rivale, sim.rivale).
//  • Once a neighbour town is known, the nearest one becomes the rival. Both have fame: ours from what we have built, found out and won,
//    theirs grows by itself. Whoever is ahead gets the better trade.
//  • Four times a year or so there is a contest: tug of war, baking, singing, riddles, a race. Somebody from here has to stand up to them.
//  • Both sides court each other's craftspeople. Whoever is content stays; when our fame is greater, somebody comes over to us.
//  • Hardship, gate "rivalry" (reife.ts): sabotage, tolls on the road, and people who really do leave.
import type { Job, RivalView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Town } from "./nachbarn.ts";
import type { Lever } from "./wissensbaum.ts";
import { Rng, clamp } from "./rng.ts";
import { STRANGER_SURNAMES } from "./speech.ts";
import { T } from "./text/rivale.ts";
import { T as SIM } from "./text/sim.ts";

export const RIVALE = { people: 70, day: 240, contest: [70, 110] as const, notice: 5, court: [90, 170] as const, raise: 40, toll: 110, sabotage: 0.0035, tolls: 0.003, embargo: 60, prize: 20 };
export const GAMES = ["rope", "bake", "song", "riddle", "race"] as const; type Game = (typeof GAMES)[number];
const BEST: Record<Game, Job[]> = { rope: ["smith", "woodcutter", "miner", "carpenter"], bake: ["baker", "miller", "innkeeper"], song: ["innkeeper", "priest", "teacher"], riddle: ["teacher", "scholar", "healer"], race: ["hunter", "merchant", "shepherd"] };
const CRAFT: Job[] = ["smith", "carpenter", "weaver", "potter", "brewer", "baker", "brickmaker"];
interface Contest { game: Game; day: number; who: string }
export interface RivaleSave { v: 1; town?: string; since: number; them: number; ours: number; won: number; lost: number; next: number; court: number; contest?: Contest; offer?: string; embargo: number; last: number; harm: number }

export class Rivale {
  town?: string; since = 0; /** fame of the rival */ them = 0; /** fame of ours that was won or lost in contests */ ours = 0; won = 0; lost = 0; harm = 0; contest?: Contest; /** who has an offer from over there */ offer?: string; embargo = 0;
  private next = 0; private court = 0; private last = -999; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 331 + 23 + Math.floor(this.s.T)); }
  save(): RivaleSave { return { v: 1, town: this.town, since: this.since, them: this.them, ours: this.ours, won: this.won, lost: this.lost, next: this.next, court: this.court, contest: this.contest, offer: this.offer, embargo: this.embargo, last: this.last, harm: this.harm }; }
  load(d?: RivaleSave) { this.town = d?.town; this.since = d?.since ?? 0; this.them = d?.them ?? 0; this.ours = d?.ours ?? 0; this.won = d?.won ?? 0; this.lost = d?.lost ?? 0; this.next = d?.next ?? 0; this.court = d?.court ?? 0; this.contest = d?.contest; this.offer = d?.offer; this.embargo = d?.embargo ?? 0; this.last = d?.last ?? -999; this.harm = d?.harm ?? 0; this.reseed(); }
  private t(): Town | undefined { return this.town ? this.s.nachbarn.town(this.town) : undefined; }
  private ag(id?: string): Agent | undefined { const a = id ? this.s.agents.get(id) : undefined; return a?.alive ? a : undefined; }
  /** our fame, 0..100 */
  fame() { const s = this.s; return clamp((Object.values(s.entw.built).reduce((n, x) => n + x, 0) * 1.6 + s.reife.learned() * 0.8 + s.reife.people() * 0.08 + this.ours) / 100) * 100; }
  /** entwicklung.ts: who is ahead gets the better trade; being behind only hurts once the gate is open */
  mods(): Partial<Record<Lever, number>>[] { if (!this.t()) return []; const k = clamp((this.fame() - this.them) / 250, this.s.reife.open("rivalry") ? -0.06 : 0, 0.08), e = this.s.dayAbs() < this.embargo ? 0.92 : 1; return [{ handel: (1 + k) * e }]; }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(), t = this.t();
    if (!t) {
      const L = [...s.nachbarn.towns].sort((a, b) => a.days - b.days); if (!L.length || d < RIVALE.day || s.reife.people() < RIVALE.people || !r.chance(0.05)) return;
      this.town = L[0]!.id; this.since = d; this.them = clamp((this.fame() + r.int(3, 12)) / 100) * 100; this.next = d + r.int(12, 30); this.court = d + r.int(...RIVALE.court); s.addChron("event", T.begins(L[0]!.name), [], 0); return;
    }
    this.them = Math.min(96, this.them + r.range(0, 0.05)); if (r.chance(0.006)) { this.them = Math.min(96, this.them + 3); s.story("rivale_baut", 60, "misc", r.pick(T.builds)(t.name), [], 0); }
    const quiet = s.krank.quarantine || !!s.land.ration || s.krieg.on();
    if (this.contest) { if (d >= this.contest.day) this.play(t); } else if (d >= this.next && !quiet && s.season() !== "winter") this.call(t, d);
    if (d >= this.court && !quiet) { this.court = d + r.int(...RIVALE.court); if (this.fame() > this.them + 4 && r.chance(0.5)) this.gain(t); else this.woo(t); }
    if (d === this.embargo) s.addChron("event", T.embargoEnds(t.name), [], 0);
    const lv = s.reife.level("rivalry"); if (lv <= 0 || t.stance >= 0.6 || d - this.last <= 60) return;
    if (r.chance(RIVALE.sabotage * lv)) this.sabotage(t);
    else if (d >= this.embargo && r.chance(RIVALE.tolls * lv) && !s.drama.hasMotion("rivale_zoll")) { this.last = d; s.drama.motion({ kind: "ext", ext: "rivale_zoll", prio: 4 }); }
  }
  private strength(a: Agent, g: Game) { const t = a.info.temperament, age = this.s.age(a); return (BEST[g].includes(a.info.job) ? 0.4 + (a.life?.skill ?? 0.3) * 0.4 : 0) + (g === "song" ? t.sociability : g === "riddle" ? t.curiosity : g === "bake" ? a.info.conscience * 0.5 : age < 40 ? 0.45 : 0.1) * 0.5 - t.anxiety * 0.15; }
  private call(t: Town, d: number) {
    const s = this.s, game = this.r.pick([...GAMES]), L = s.living().filter((a) => s.age(a) >= 16 && s.age(a) < 60 && a.mournUntil < s.T && !s.krank.of(a) && !s.entw.isVisitor(a) && !a.inside?.startsWith("@") && !s.recht.cells[a.info.id]).sort((a, b) => this.strength(b, game) - this.strength(a, game)).slice(0, 3); if (!L.length) return;
    const a = this.r.pick(L); this.contest = { game, day: d + RIVALE.notice, who: a.info.id }; s.remember(a, T.chosenMem(t.name)); s.setEmotion(a, a.info.temperament.anxiety > 0.5 ? "fear" : "joy", 0.5); s.addChron("event", T.call[game](t.name, a.info.name), [a.info.id], 0);
  }
  private play(t: Town) {
    const s = this.s, c = this.contest!, a = this.ag(c.who); this.contest = undefined; this.next = s.dayAbs() + this.r.int(...RIVALE.contest); if (!a) return;
    const win = this.r.chance(clamp(0.28 + this.strength(a, c.game) * 0.5, 0.2, 0.8)); this[win ? "won" : "lost"]++; this.ours += win ? 3 : -1; this.them = clamp((this.them + (win ? -2 : 2)) / 100) * 100; s.nachbarn.feel(t, 0.02);
    s.drama.addRep(a, win ? 0.12 : 0.02); s.life.addJoy(a, win ? 0.15 : -0.03); s.setEmotion(a, win ? "joy" : "shame", 0.8); s.remember(a, win ? T.wonMem(t.name) : T.lostMem(t.name));
    if (win) { const n = Math.min(RIVALE.prize, Math.max(0, s.treasury)); s.treasury -= n; a.coins += n; }
    for (const x of s.living()) if (x !== a && s.age(x) > 4 && this.r.chance(0.5)) { s.life.addJoy(x, win ? 0.03 : -0.005); if (win) s.setEmotion(x, "joy", 0.5); }
    s.addChron(win ? "festival" : "event", (win ? T.won : T.lost)[c.game](t.name, a.info.name), [a.info.id], 0);
  }
  /** they would like to have somebody of ours */
  private woo(t: Town) {
    const s = this.s, L = s.living().filter((a) => CRAFT.includes(a.info.job) && s.age(a) < 50 && (a.life?.skill ?? 0) > 0.35 && !s.entw.isVisitor(a) && s.jugend.mayGo(a)); if (!L.length || s.drama.hasMotion("rivale_lohn")) return; const a = this.r.pick(L);
    if (a.mood >= 0.05 || a.spouse) { s.story("rivale_angebot", 40, "misc", T.stays(a.info.name, t.name), [a.info.id], 0); s.drama.addRep(a, 0.03); return; }
    this.offer = a.info.id; s.addChron("event", T.offer(a.info.name, t.name), [a.info.id], 0); s.drama.motion({ kind: "ext", ext: "rivale_lohn", prio: 4 });
  }
  /** somebody from over there prefers it here */
  private gain(t: Town) {
    const s = this.s, r = this.r, h = s.buildings.find((b) => b.kind === "house" && b.construction === undefined && !b.abandoned && !(b.residents ?? []).some((id) => s.agents.get(id)?.alive)); if (!h || s.wohnen.crowded() || !s.drama.strangersAllowed()) return;
    const have = new Set(s.living().map((a) => a.info.job)), L = CRAFT.filter((j) => have.has(j) && !["potter", "brewer"].includes(j)); if (!L.length) return;
    const a = s.createAgent({ surname: r.pick(STRANGER_SURNAMES), sex: r.chance(0.5) ? "f" : "m", age: r.int(22, 42), job: r.pick(L), homeId: h.id }), e = t.side === "east" ? s.tiles.eastEdge : s.tiles.westEdge;
    a.coins = r.int(20, 60); a.inside = undefined; a.x = e.x + 0.5; a.y = e.y + 0.5; const l = s.life.ensure(a); l.arrived = s.dayAbs(); l.skill = 0.6; s.outbox.push({ type: "agentAdded", agent: a.info });
    this.them = Math.max(0, this.them - 1); s.addChron("arrival", T.gain(a.info.name, t.name), [a.info.id], 0);
  }
  private sabotage(t: Town | undefined) {
    const s = this.s, r = this.r, [g, n] = r.pick<[string, number]>([["korn", 25], ["tuch", 8], ["bretter", 25]]); this.last = s.dayAbs(); this.harm++;
    const have = Math.min(n, Math.floor((s.economy.stock() as Record<string, number>)[g] ?? 0) * 0.2); if (have > 0) s.economy.take(g, have); const cost = Math.round(Math.min(Math.max(0, s.treasury) * 0.1, 45)); s.treasury -= cost;
    if (t) s.nachbarn.feel(t, -0.12); for (const a of s.living()) if (s.age(a) > 14 && r.chance(0.3)) s.setEmotion(a, "anger", 0.6); s.addChron("conflict", r.pick(T.sabotage)(t?.name ?? T.far, cost), [], 0);
    const Y = s.living().filter((a) => s.age(a) >= 15 && s.age(a) < 25 && a.info.temperament.stubbornness > 0.45 && s.jugend.mayGo(a));
    if (t && Y.length && r.chance(0.4)) { const a = r.pick(Y); s.nachbarn.feel(t, -0.05); s.life.addJoy(a, 0.05); s.addChron("misc", T.prank(a.info.name, t.name), [a.info.id], 0); }
  }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s, M = s.drama.extMotions, name = () => this.t()?.name ?? T.far;
    M.rivale_lohn = {
      text: () => T.mWage(this.ag(this.offer)?.info.name ?? "", name(), RIVALE.raise), lean: (a) => (a.info.id === this.offer ? 1 : 0) + (a.rel[this.offer ?? ""] ?? 0) * 0.8 + 0.1 + (s.treasury > 400 ? 0.2 : -0.2),
      apply: (_q, pass) => {
        const a = this.ag(this.offer); this.offer = undefined; if (!a) return "";
        if (pass && s.treasury >= RIVALE.raise) { s.treasury -= RIVALE.raise; a.coins += RIVALE.raise; s.life.addJoy(a, 0.15); s.drama.addRep(a, 0.05); return T.wageYes(a.info.name); }
        if (s.reife.open("rivalry") && s.jugend.mayGo(a)) { this.them = Math.min(96, this.them + 2); s.drama.depart(a, SIM.cause.movedAway, T.goes(a.info.name, name()), "event"); return ""; }
        s.life.addJoy(a, -0.05); return T.wageNo(a.info.name);
      },
    };
    M.rivale_zoll = {
      text: () => T.mToll(name(), RIVALE.toll), lean: (a) => (a.info.job === "merchant" ? 0.6 : 0) + a.info.conscience * 0.2 - a.info.temperament.stubbornness * 0.5 + (s.treasury > 500 ? 0.15 : -0.2),
      apply: (_q, pass) => {
        const t = this.t(); if (!t) return "";
        if (pass && s.treasury >= RIVALE.toll) { s.treasury -= RIVALE.toll; s.nachbarn.feel(t, 0.2); return T.tollYes(t.name); }
        this.embargo = s.dayAbs() + RIVALE.embargo; s.nachbarn.feel(t, -0.2); this.them = Math.max(0, this.them - 3); return T.tollNo(t.name, RIVALE.embargo);
      },
    };
  }
  god(ev: "sabotage" | "fair_play") {
    const s = this.s, t = this.t(); if (ev === "sabotage") { this.sabotage(t); return; }
    this.embargo = 0; if (t) { s.nachbarn.feel(t, 0.4); this.ours += 2; } s.treasury += 50;
    for (const a of s.living()) if (s.age(a) > 4) { s.life.addJoy(a, 0.03); if (this.r.chance(0.3)) s.setEmotion(a, "joy", 0.6); } s.addChron("festival", T.fair(t?.name ?? T.far), [], 0);
  }
  notes(a: Agent): string[] { return this.contest?.who === a.info.id ? [T.note(this.t()?.name ?? T.far)] : []; }
  view(): RivalView | undefined {
    const t = this.t(), d = this.s.dayAbs(), c = this.contest;
    return t && { name: t.name, ours: Math.round(this.fame()), theirs: Math.round(this.them), won: this.won, lost: this.lost, harm: this.harm, ...(c ? { game: T.game[c.game], days: Math.max(0, c.day - d), champion: this.ag(c.who)?.info.name ?? "" } : {}), ...(this.embargo > d ? { embargo: this.embargo - d } : {}) };
  }
}
