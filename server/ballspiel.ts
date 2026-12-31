// [Ball club] A pitch, a team and a league (server/ballspiel.ts, class Ballspiel, sim.ballspiel).
//  • Project `sportplatz` (45 people, seven young ones, a known neighbour town): seven players who train in the evening. From spring to autumn there is a
//    match every second or third Sunday against the club of a neighbour town; whoever has time stands at the edge of the pitch.
//  • Practice, form and a little luck decide. The league table counts the season, in autumn there is a champion. Goals make heroes.
//  • Hardship, gate "ball" (reife.ts): a brawl among the spectators, a broken leg. The council may pay for a referee and rules.
//    God mode: `match_brawl` and `cup_win`.
import type { BallView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/ballspiel.ts";

export const BALL = { men: 7, min: 15, max: 36, from: 14, to: 16, gap: [2, 3] as const, start: 12, end: 262, seats: 40, brawl: 0.07, leg: 0.06, pause: 40, cost: 70, safe: 0.3 };
interface Club { town: string; name: string; force: number; pts: number; goals: number }
interface Match { town: string; day: number; /** minutes of the goals: ours, theirs */ us: number[]; them: number[]; who: string[]; told?: boolean }
export interface BallspielSave { v: 1; team: { id: string; skill: number; goals: number }[]; clubs: Club[]; pts: number; goals: number; match?: Match; next: number; season: number; played: number; won: number; cups: number; rules?: boolean; brawls: number; legs: number; last: number; lift?: boolean }

export class Ballspiel {
  team: BallspielSave["team"] = []; clubs: Club[] = []; /** points and goals of the season */ pts = 0; goals = 0; match?: Match; played = 0; won = 0; cups = 0; /** referee and rules */ rules = false; brawls = 0; legs = 0; private lift = false; private next = 0; private season = -1; private last = -999; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 577 + 107 + Math.floor(this.s.T)); }
  save(): BallspielSave { return { v: 1, team: this.team, clubs: this.clubs, pts: this.pts, goals: this.goals, match: this.match, next: this.next, season: this.season, played: this.played, won: this.won, cups: this.cups, rules: this.rules, brawls: this.brawls, legs: this.legs, last: this.last, lift: this.lift }; }
  load(d?: BallspielSave) { this.team = d?.team ?? []; this.clubs = d?.clubs ?? []; this.pts = d?.pts ?? 0; this.goals = d?.goals ?? 0; this.match = d?.match; this.next = d?.next ?? 0; this.season = d?.season ?? -1; this.played = d?.played ?? 0; this.won = d?.won ?? 0; this.cups = d?.cups ?? 0; this.rules = d?.rules ?? false; this.brawls = d?.brawls ?? 0; this.legs = d?.legs ?? 0; this.last = d?.last ?? -999; this.lift = d?.lift ?? false; this.reseed(); }
  house() { return this.s.buildings.find((b) => b.kind === "sportplatz" && b.construction === undefined); }
  private ag(id?: string): Agent | undefined { const a = id ? this.s.agents.get(id) : undefined; return a?.alive ? a : undefined; }
  private young() { const s = this.s; return s.living().filter((a) => s.age(a) >= BALL.min && s.age(a) < BALL.max && !s.entw.isVisitor(a) && !a.inside?.startsWith("@") && !["priest", "monk"].includes(a.info.job)); }
  /** entwicklung.ts: enough people who can run? */
  possible() { return this.s.nachbarn.towns.length > 0 && this.young().length >= BALL.men; }
  level() { return this.team.length ? this.team.reduce((n, p) => n + p.skill, 0) / BALL.men : 0; }
  private minute() { return (this.s.hour() - BALL.from) / (BALL.to - BALL.from) * 90; }
  on() { const m = this.match, h = this.s.hour(); return !!m && !!this.house() && m.day === this.s.dayAbs() && h >= BALL.from && h < BALL.to; }
  mods(): Partial<Record<Lever, number>>[] { return this.house() && this.team.length >= BALL.men ? [{ laune: 0.003, gesund: 0.99 }] : []; }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(), doy = d % 360, yr = Math.floor(d / 360); if (!this.house()) return; const first = !this.team.length;
    this.team = this.team.filter((p) => { const a = this.ag(p.id); return !!a && s.age(a) < BALL.max + 4; }); if (this.team.length < BALL.men) { const L = this.young().filter((a) => !this.team.some((p) => p.id === a.info.id)); while (this.team.length < BALL.men && L.length) { const a = r.weighted(L, (x) => 0.05 + x.info.temperament.sociability * 0.3 + (x.info.job === "smith" || x.info.job === "woodcutter" ? 0.15 : 0) + Math.max(0, 30 - s.age(x)) * 0.02); L.splice(L.indexOf(a), 1); this.team.push({ id: a.info.id, skill: r.range(0.15, 0.4), goals: 0 }); } if (first && this.team.length) s.addChron("event", T.first(this.team.map((p) => s.first(this.ag(p.id)!)).join(", ")), this.team.slice(0, 4).map((p) => p.id), 0); }
    for (const t of s.nachbarn.towns) if (!this.clubs.some((c) => c.town === t.id)) this.clubs.push({ town: t.id, name: r.pick(T.clubs.filter((f) => !this.clubs.some((c) => c.name === f(t.name))))(t.name), force: r.range(0.35, 0.65), pts: 0, goals: 0 });
    const m = this.match; if (m && m.day < d) { this.after(m); this.match = undefined; }
    if (this.season !== yr && doy >= BALL.start && doy < BALL.end - 60) { this.season = yr; this.pts = 0; this.goals = 0; for (const c of this.clubs) { c.pts = 0; c.goals = 0; c.force = clamp(c.force + r.range(-0.08, 0.1), 0.25, 0.85); } this.next = d; }
    if (this.season === yr && doy === BALL.end) this.finish(); if (this.season !== yr || doy < BALL.start || doy >= BALL.end || this.match || d < this.next || !s.isSunday() || this.team.length < BALL.men || !this.clubs.length || s.krank.quarantine) return;
    this.next = d + r.int(...BALL.gap) * 7 - 1; this.kick(d);
  }
  /** the match is decided in the morning, but nobody knows it yet */
  private kick(d: number) {
    const r = this.r, us = this.lift ? 1.2 : this.level(), c = r.weighted(this.clubs, (x) => 1 / (1 + x.pts)), roll = (p: number) => { const G: number[] = []; for (let i = 0; i < 6; i++) if (r.chance(p)) G.push(r.int(3, 88)); return G.sort((x, y) => x - y); }; const A = roll(clamp(0.24 + (us - c.force) * 0.45, 0.05, 0.75)), B = this.lift ? [] : roll(clamp(0.24 + (c.force - us) * 0.45, 0.05, 0.75)); if (this.lift && !A.length) A.push(88); this.lift = false;
    const P = this.team.filter((p) => !this.s.heiler.hurts[p.id]); this.match = { town: c.town, day: d, us: A, them: B, who: A.map(() => r.weighted(P.length ? P : this.team, (p) => 0.1 + p.skill).id) };
  }
  private club(town: string) { return this.clubs.find((c) => c.town === town); }
  private after(m: Match) {
    const s = this.s, r = this.r, c = this.club(m.town), t = s.nachbarn.town(m.town); if (!c) return; const a = m.us.length, b = m.them.length, win = a > b, draw = a === b; this.played++; this.goals += a - b; c.goals += b - a; if (win) { this.won++; this.pts += 3; } else if (draw) { this.pts++; c.pts++; } else c.pts += 3;
    // the others play among themselves
    const O = this.clubs.filter((x) => x !== c); if (O.length >= 2) { const [x, y] = r.shuffle([...O]) as [Club, Club], g = r.int(-2, 2) + Math.round((x.force - y.force) * 3); x.goals += g; y.goals -= g; if (g > 0) x.pts += 3; else if (g < 0) y.pts += 3; else { x.pts++; y.pts++; } }
    for (const id of m.who) { const p = this.team.find((q) => q.id === id); if (p) p.goals++; } for (const p of this.team) { const x = this.ag(p.id); if (!x) continue; p.skill = clamp(p.skill + 0.02 * (1 - p.skill)); s.life.addJoy(x, win ? 0.05 : draw ? 0.01 : -0.02); s.setEmotion(x, win ? "joy" : draw ? "calm" : "sadness", 0.5); if (win) s.drama.addRep(x, 0.01); }
    if (t) s.nachbarn.feel(t, 0.02); const n: Record<string, number> = {}; for (const id of m.who) n[id] = (n[id] ?? 0) + 1; const top = Object.entries(n).sort((x, y) => y[1] - x[1])[0], hero = this.ag(top?.[0]); s.addChron(win ? "festival" : "event", s.chronist.say(win ? "ball_win" : draw ? "ball_draw" : "ball_lose", (win ? T.win : draw ? T.draw : T.lose).map((f) => f(c.name, `${a}:${b}`))), hero ? [hero.info.id] : [], 0); if (hero && (top![1] >= 2 || win && r.chance(0.3))) { s.drama.addRep(hero, 0.05); s.life.addJoy(hero, 0.06); s.remember(hero, T.heroMem(c.name)); s.story("ball_held", 30, "misc", s.chronist.say("ballspiel_hero", T.hero.map((f) => f(hero.info.name, top![1]))), [hero.info.id], 0); }
    const lv = s.reife.level("ball") * (this.rules ? BALL.safe : 1); if (lv > 0 && s.dayAbs() - this.last > BALL.pause) { if (r.chance(BALL.brawl * lv * (win ? 0.7 : 1.3))) this.brawl(c); else if (r.chance(BALL.leg * lv)) this.leg(); }
  }
  /** autumn: who is champion? */
  private finish() { const s = this.s, T0 = this.table(); if (this.played === 0 || T0.length < 2 || !T0.some((x) => x.pts)) return; if (T0[0]!.us) { this.cups++; s.treasury += 30; for (const x of s.living()) s.life.addJoy(x, 0.03); for (const p of this.team) { const a = this.ag(p.id); if (a) { s.drama.addRep(a, 0.05); s.life.addJoy(a, 0.08); } } s.festivalUntil = Math.max(s.festivalUntil, s.T + 12 * 60); s.addChron("festival", s.chronist.say("ballspiel_champion", T.champion.map((f) => f(this.pts))), this.team.slice(0, 4).map((p) => p.id), 0); } else s.addChron("event", s.chronist.say("ballspiel_season", T.season.map((f) => f(T0[0]!.name, T0.findIndex((x) => x.us) + 1))), [], 0); }
  table(): { name: string; pts: number; goals: number; us?: true }[] { return [{ name: T.us, pts: this.pts, goals: this.goals, us: true as const }, ...this.clubs.map((c) => ({ name: c.name, pts: c.pts, goals: c.goals }))].sort((a, b) => b.pts - a.pts || b.goals - a.goals); }
  // ------------------------------------------------------------ hardship
  private brawl(c: Club) { const s = this.s, r = this.r, L = r.shuffle(s.living().filter((a) => s.age(a) >= 17 && s.age(a) < 55 && !s.entw.isVisitor(a) && !a.inside?.startsWith("@"))).slice(0, 4), t = s.nachbarn.town(c.town); this.last = s.dayAbs(); this.brawls++; if (t) s.nachbarn.feel(t, -0.12); const hit = L.filter((a) => r.chance(0.5) && s.heiler.hurt(a, "sprain")); for (const a of L) { s.setEmotion(a, "anger", 0.8); s.drama.addRep(a, -0.03); } s.addChron("conflict", s.chronist.say("ballspiel_brawl", T.brawl.map((f) => f(c.name, hit.map((a) => a.info.name)))), L.map((a) => a.info.id), 0); this.ask(); }
  private leg() { const s = this.s, r = this.r, L = this.team.map((p) => this.ag(p.id)).filter((a): a is Agent => !!a && !s.heiler.hurts[a.info.id]); if (!L.length) return; const a = r.pick(L); if (!s.heiler.hurt(a, r.chance(0.5) ? "break" : "sprain")) return; this.last = s.dayAbs(); this.legs++; s.life.addJoy(a, -0.05); s.addChron("event", s.chronist.say("ballspiel_leg", T.leg.map((f) => f(a.info.name))), [a.info.id], 0); this.ask(); }
  private ask() { const s = this.s; if (!this.rules && !s.drama.hasMotion("ball_regeln")) s.drama.motion({ kind: "ext", ext: "ball_regeln", prio: 4 }); }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.ball_regeln = { text: () => T.motion(BALL.cost), lean: (a) => a.info.conscience * 0.4 + a.info.temperament.anxiety * 0.4 - a.info.temperament.stubbornness * 0.2 + (this.team.some((p) => p.id === a.info.id) ? 0.2 : 0) + (s.treasury > 220 ? 0 : -0.4) - 0.1, apply: (_q, pass) => { if (!pass || s.treasury < BALL.cost) return T.motionNo; s.treasury -= BALL.cost; this.rules = true; return T.motionYes; } };
  }
  /** sim.decide, free time: training, the match, the edge of the pitch */
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, b = this.house(), h = s.hour(), me = this.team.find((p) => p.id === a.info.id); if (!b || s.age(a) < 5 || s.entw.isVisitor(a) || s.stormUntil > s.T || s.krank.of(a) || s.heiler.hurts[a.info.id]) return false; const { inside, outside } = s.taskHelpers(a), m = this.match, today = !!m && m.day === s.dayAbs();
    if (today && h >= BALL.from - 0.7 && h < BALL.to - 0.4) { const dur = (BALL.to - h) * 60; if (me) { s.assign(a, inside(b, "working", dur, T.walk, r.pick(T.play), { kind: "ballspiel", noTalk: true })); return true; } if (!r.chance(0.3 + a.info.temperament.sociability * 0.4) || s.living().filter((x) => x.task?.kind === "anfeuern").length >= BALL.seats) return false; s.assign(a, outside(this.edge(b), "idle", dur, T.watchWalk, r.pick(T.watch), { kind: "anfeuern", onDone: (x) => { s.life.addJoy(x, 0.012 + (m!.us.length > m!.them.length ? 0.012 : 0)); x.needs.social = Math.max(0, x.needs.social - 0.35); } })); return true; }
    if (h < 16 || h >= 20.5 || s.season() === "winter") return false; if (me) { if (!r.chance(0.3)) return false; s.assign(a, outside(this.edge(b), "working", r.range(50, 90), T.walk, r.pick(T.train), { kind: "training", onDone: (x) => { me.skill = clamp(me.skill + 0.01 * (1 - me.skill)); x.needs.social = Math.max(0, x.needs.social - 0.25); s.life.addJoy(x, 0.006); } })); return true; }
    if (s.age(a) > 14 || !r.chance(0.05)) return false; s.assign(a, outside(this.edge(b), "idle", r.range(30, 60), T.kidWalk, r.pick(T.kids), { kind: "bolzen", onDone: (x) => { s.life.addJoy(x, 0.015); } })); return true;
  }
  /** the tiles around the pitch */
  private edge(b: { x: number; y: number; w: number; h: number }) { const s = this.s, L = s.neighbourTiles({ x: b.x + Math.floor(b.w / 2), y: b.y + Math.floor(b.h / 2) }, 4).filter((p) => p.x >= b.x - 1 && p.x <= b.x + b.w && p.y >= b.y - 1 && p.y <= b.y + b.h && !(p.x >= b.x && p.x < b.x + b.w && p.y >= b.y && p.y < b.y + b.h)); return L; }
  god(ev: "match_brawl" | "cup_win") {
    const s = this.s; if (ev === "match_brawl") { if (this.house() && this.clubs.length) this.brawl(this.r.pick(this.clubs)); else s.addChron("event", T.window, [], 0); return; }
    s.treasury += 50; for (const x of s.living()) s.life.addJoy(x, 0.035); if (this.house() && this.team.length) { this.cups++; this.lift = true; for (const p of this.team) { p.skill = clamp(p.skill + 0.15); const a = this.ag(p.id); if (a) s.drama.addRep(a, 0.05); } s.addChron("festival", T.cup, this.team.slice(0, 4).map((p) => p.id), 0); } else s.addChron("festival", T.street, [], 0);
  }
  notes(a: Agent): string[] { const p = this.team.find((q) => q.id === a.info.id); return p ? [T.note(Math.round(p.skill * 100), p.goals)] : []; }
  view(): BallView | undefined { if (!this.house()) return undefined; const d = this.s.dayAbs(), m = this.match, c = m && this.club(m.town), k = this.minute(), top = [...this.team].sort((a, b) => b.goals - a.goals)[0], star = top?.goals ? this.ag(top.id) : undefined; return { team: this.team.length, skill: Math.round(clamp(this.level()) * 100), table: this.table(), played: this.played, ...(this.cups ? { cups: this.cups } : {}), ...(m && c && m.day === d ? { match: { vs: c.name, ...(this.on() ? { on: true as const, score: [m.us.filter((x) => x <= k).length, m.them.filter((x) => x <= k).length] as [number, number] } : {}), ...(k >= 90 ? { score: [m.us.length, m.them.length] as [number, number] } : {}) } } : {}), ...(star ? { star: `${star.info.name} (${top!.goals})` } : {}), ...(this.rules ? { rules: true as const } : {}), ...(this.brawls ? { brawls: this.brawls } : {}) }; }
}
