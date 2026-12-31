// [Plains] Wind, horses, a wagon on the pasture, and fire in dry grass (server/weite.ts, class Weite, sim.weite).
//  • Project `windmuehle` (70 people): a mill that grinds when there is wind. Every day has its wind; on a still day the miller sleeps in the doorway.
//  • Wild horses (40 people, day 60): a herd roams the open grassland, best of all where the landscape is plains. From 50 people somebody goes out to it every morning
//    until one horse lets itself be led; it joins the horses of the farms.
//  • Shepherd's wagon (45 people, a shepherd and sheep): a little house on wheels that follows the flock from pasture to pasture. In the evening there are stories.
//  • Hardships: gate "bolt": a half-tamed horse throws whoever sits on it (the council may pay for a paddock). Gate "grassfire": in a dry summer the grass burns; people
//    beat it out, houses are never reached, and in spring the burnt land is the greenest (the council may have a strip ploughed as a firebreak).
//    God mode: `horse_bolts`, `wild_herd`, `grass_fire`, `green_flush`.
import { DAYS_PER_YEAR, type PlainsView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { landOfTile } from "../shared/landscape.ts";
import { bushTile } from "../shared/bushes.ts";
import { alive, choose } from "./amt.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/weite.ts";

export const WEITE = { mill: 0.16, herd: { people: 40, day: 60, come: 0.05, size: [4, 7] as const, most: 12, far: 9, keep: 3 }, tame: { people: 50, hours: [6.5, 11] as const, step: [0.07, 0.15] as const, reach: 55, rest: 25, throws: 0.05, paddock: 50 }, wagon: { people: 45, cost: 30, boards: 12, from: 50, to: 262, stay: 8, tales: 0.12 },
  fire: { from: 85, to: 200, chance: 0.012, dry: 5, pause: 120, most: 46, cut: 14, step: 9, crew: 16, away: 4, black: 150, price: 55 } };
type P = { x: number; y: number };
interface Fire { L: P[]; at: number; next: number; beaten: number; most: number; who?: string }
export interface WeiteSave { v: 1; wind: number; miller?: string; herd?: P & { n: number; foals: number }; tamer?: string; pct: number; tamed: number; rest: number; paddock?: boolean; threw: number; lastThrow: number; wagon?: P & { since: number }; fire?: Fire; burnt: (P & { d: number })[]; fires: number; lastFire: number; strip?: boolean; green: number }

export class Weite {
  /** 0 still … 1 stormy */ wind = 0.5; miller?: string; herd?: WeiteSave["herd"]; tamer?: string; pct = 0; tamed = 0; private rest = -999; paddock = false; threw = 0; private lastThrow = -999; wagon?: WeiteSave["wagon"]; fire?: Fire; burnt: WeiteSave["burnt"] = []; fires = 0; private lastFire = -999; strip = false; /** the year after a fire: until this day */ private green = -1;
  private r = new Rng(1); private registered = false; private went = -1;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 641 + 31 + Math.floor(this.s.T)); }
  save(): WeiteSave { return { v: 1, wind: this.wind, miller: this.miller, herd: this.herd, tamer: this.tamer, pct: this.pct, tamed: this.tamed, rest: this.rest, paddock: this.paddock, threw: this.threw, lastThrow: this.lastThrow, wagon: this.wagon, fire: this.fire, burnt: this.burnt, fires: this.fires, lastFire: this.lastFire, strip: this.strip, green: this.green }; }
  load(d?: WeiteSave) { this.wind = d?.wind ?? 0.5; this.miller = d?.miller; this.herd = d?.herd; this.tamer = d?.tamer; this.pct = d?.pct ?? 0; this.tamed = d?.tamed ?? 0; this.rest = d?.rest ?? -999; this.paddock = d?.paddock ?? false; this.threw = d?.threw ?? 0; this.lastThrow = d?.lastThrow ?? -999; this.wagon = d?.wagon; this.fire = d?.fire; this.burnt = d?.burnt ?? []; this.fires = d?.fires ?? 0; this.lastFire = d?.lastFire ?? -999; this.strip = d?.strip ?? false; this.green = d?.green ?? -1; this.went = -1; this.reseed(); }
  mill() { return this.s.buildings.find((b) => b.kind === "windmuehle" && b.construction === undefined); }
  mods(): Partial<Record<Lever, number>>[] { return [...(this.mill() ? [{ muehle: 1 + WEITE.mill * Math.min(1, this.wind * 1.6) }] : []), ...(this.wagon ? [{ vieh: 1.03 }] : []), ...(this.green >= this.s.dayAbs() ? [{ vieh: 1.05, sammeln: 1.05 }] : [])]; }

  // ------------------------------------------------------------ places
  private far(p: P, d: number) { return !this.s.buildings.some((b) => p.x > b.x - d && p.x < b.x + b.w + d && p.y > b.y - d && p.y < b.y + b.h + d); }
  private grass(x: number, y: number) { const m = this.s.map, i = y * m.width + x; return x > 0 && y > 0 && x < m.width - 1 && y < m.height - 1 && (m.terrain[i] === "grass" || m.terrain[i] === "meadow") && this.s.land.isKnown(i); }
  /** open grassland away from the houses; plains count for more; `near` and `reach`: not further than that */
  private open(away: number, near?: P, reach = 1e9): P | undefined {
    const m = this.s.map, r = this.r; let best: P | undefined, v = 0; for (let n = 0; n < 160; n++) { const x = near ? near.x + r.int(-reach, reach) : r.int(2, m.width - 3), y = near ? near.y + r.int(-reach, reach) : r.int(2, m.height - 3); if (!this.grass(x, y) || !this.far({ x, y }, away)) continue;
      let q = landOfTile(m, y * m.width + x) === "plains" ? 14 : 0; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) if (this.grass(x + i, y + j)) q++; if (q > v) { v = q; best = { x, y }; } } return v > 14 ? best : undefined;
  }
  private center() { return this.s.tiles.plaza[0] ?? { x: 26, y: 22 }; }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(), doy = d % DAYS_PER_YEAR, n = s.reife.people(); this.wind = clamp(this.wind * 0.5 + r.range(0, 1) * 0.5 + (doy > 180 && doy < 300 ? 0.08 : 0) + (s.stormUntil > s.T ? 0.4 : 0));
    if (this.mill()) { if (!alive(s, this.miller)) { const a = choose(s, r, (x) => 0.3 + x.info.temperament.curiosity * 0.3, ["miller", "farmer", "carpenter"], [18, 66]), was = this.miller; if (a) { this.miller = a.info.id; s.life.addJoy(a, 0.08); s.addChron("event", s.chronist.say("windmuehle", (was ? T.heir : T.mill).map((f) => f(a.info.name))), [a.info.id], 0); } } else if (this.wind < 0.12) s.story("flaute", 40, "misc", s.chronist.say("flaute", T.still.map((f) => f(alive(s, this.miller)!.info.name))), [this.miller!], 0); }
    this.horses(d, doy, n); this.cart(d, doy, n); const b = this.burnt.length; this.burnt = this.burnt.filter((q) => d - q.d < WEITE.fire.black && !(doy >= 4 && doy < 90 && d - q.d > 20)); if (b && !this.burnt.length) { this.green = d + 90; s.addChron("misc", s.chronist.say("gruen", T.green), [], 0); }
    const F = WEITE.fire, lv = s.reife.level("grassfire"); if (lv > 0 && !this.fire && doy >= F.from && doy < F.to && d - this.lastFire > F.pause && s.stormUntil <= s.T && !s.entw.muddy() && r.chance(F.chance * lv * (s.jahr.drought ? F.dry : 1))) this.ignite();
  }

  // ------------------------------------------------------------ wild horses
  private horses(d: number, doy: number, n: number) {
    const s = this.s, r = this.r, W = WEITE.herd; if (!this.herd) { if (n < W.people || d < W.day || doy > 200 || !r.chance(W.come)) return; this.arrive(); return; }
    const h = this.herd, near = r.chance(0.4) ? this.center() : h, to = this.open(W.far, near, near === h ? 14 : 40) ?? this.open(W.far); if (to) { h.x = to.x; h.y = to.y; } if (doy === 30 && h.n < W.most) { h.foals = r.int(1, Math.max(1, Math.floor(h.n / 3))); s.story("fohlen", 200, "misc", s.chronist.say("fohlen", T.foals.map((f) => f(h.foals))), [], 0); } if (doy === 200 && h.foals) { h.n = Math.min(W.most, h.n + h.foals); h.foals = 0; }
    let a = alive(s, this.tamer); if (a && (s.age(a) > 58 || s.krank.of(a) && s.age(a) > 50)) a = this.tamer = undefined; if (!a && n >= WEITE.tame.people && h.n > W.keep && d - this.rest > WEITE.tame.rest && s.buildings.some((b) => b.kind === "farm" && b.construction === undefined) && s.stormUntil <= s.T) { a = choose(s, r, (x) => x.info.temperament.curiosity * 0.6 - x.info.temperament.anxiety * 0.5, ["farmer", "shepherd", "hunter"], [16, 45]); if (a) { this.tamer = a.info.id; this.pct = 0; s.addChron("event", s.chronist.say("zaehmen", T.start.map((f) => f(a!.info.name))), [a.info.id], 0); } }
  }
  private arrive(): boolean { const s = this.s, at = this.open(WEITE.herd.far); if (!at) return false; this.herd = { ...at, n: this.r.int(...WEITE.herd.size), foals: 0 }; s.addChron("event", s.chronist.say("wildpferde", T.herd.map((f) => f(this.herd!.n))), [], 4); return true; }
  private session(a: Agent) {
    const s = this.s, r = this.r, h = this.herd, W = WEITE.tame; if (!h || a.info.id !== this.tamer) return; const lv = s.reife.level("bolt") * (this.paddock ? 0.2 : 1); s.life.addJoy(a, 0.01);
    if (this.pct > 0.4 && lv > 0 && s.dayAbs() - this.lastThrow > 20 && r.chance(W.throws * 2 * lv)) { this.throwOff(a); return; } this.pct += r.range(...W.step) * (0.7 + a.info.temperament.curiosity * 0.6) * (this.paddock ? 1.3 : 1); if (this.pct < 1) return;
    this.pct = 0; this.rest = s.dayAbs(); this.tamer = undefined; h.n--; this.tamed++; s.pferde.addHorses(1); s.life.addJoy(a, 0.12); s.drama.addRep(a, 0.06); s.setEmotion(a, "joy", 0.9); s.remember(a, T.memTame); s.addChron("event", s.chronist.say("gezaehmt", T.tame.map((f) => f(a.info.name, r.pick(T.names)))), [a.info.id]);
  }
  private throwOff(a: Agent) { const s = this.s; this.threw++; this.lastThrow = s.dayAbs(); this.pct *= 0.4; s.heiler.hurt(a, "sprain"); s.setEmotion(a, "shame", 0.5); s.addChron("event", s.chronist.say("abgeworfen", T.thrown.map((f) => f(a.info.name))), [a.info.id], 2); if (!this.paddock && !s.drama.hasMotion("weite_koppel")) s.drama.motion({ kind: "ext", ext: "weite_koppel", prio: 4 }); }

  // ------------------------------------------------------------ the shepherd's wagon
  private cart(d: number, doy: number, n: number) {
    const s = this.s, W = WEITE.wagon, a = s.herde.shepherds()[0], farm = a && s.bById.get(a.workId ?? ""); if (!this.wagon) { if (n < W.people || !a || !farm || doy < W.from || doy > W.to - 40 || s.treasury < W.cost * 2 || (s.economy.g.bretter ?? 0) < W.boards) return; const at = this.open(2, farm, 13); if (!at) return; s.treasury -= W.cost; s.economy.take("bretter", W.boards); this.wagon = { ...at, since: d }; s.life.addJoy(a, 0.1); s.addChron("event", s.chronist.say("schaeferwagen", T.wagon.map((f) => f(a.info.name))), [a.info.id], 0); return; }
    if (doy < W.from || doy > W.to || !farm) { if (farm && Math.hypot(this.wagon.x - farm.door.x, this.wagon.y - farm.door.y) > 3) { const q = this.r.pick(s.neighbourTiles(farm.door, 2)); if (q) this.wagon = { x: q.x, y: q.y, since: d }; } return; }
    if (d - this.wagon.since >= W.stay) { const at = this.open(2, farm, 13); if (at) this.wagon = { ...at, since: d }; }
  }
  /** herde.ts: the flock grazes where the wagon stands */
  pasture(): P | undefined { const doy = this.s.dayAbs() % DAYS_PER_YEAR; return this.wagon && doy >= WEITE.wagon.from && doy <= WEITE.wagon.to ? this.wagon : undefined; }

  // ------------------------------------------------------------ fire
  private ignite(): boolean {
    const s = this.s, r = this.r, F = WEITE.fire, at = this.open(F.away + 3, this.center(), 45) ?? this.open(F.away + 3); if (!at || this.fire) return false; this.fires++; this.lastFire = s.dayAbs(); const a = r.pick(s.living().filter((x) => s.age(x) >= 12)); this.fire = { L: [at], at: s.T, next: s.T + F.step, beaten: 0, most: this.strip ? F.cut : r.int(26, F.most), who: a?.info.id };
    if (this.herd && Math.hypot(this.herd.x - at.x, this.herd.y - at.y) < 25) { const q = this.open(WEITE.herd.far); if (q) Object.assign(this.herd, q); } s.addChron("event", s.chronist.say("steppenbrand", T.fire.map((f) => f(a?.info.name ?? ""))), a ? [a.info.id] : [], 6); for (const x of s.living()) if (Math.hypot(x.x - at.x, x.y - at.y) < 30) s.setEmotion(x, "fear", 0.5); return true;
  }
  tick() {
    const s = this.s, f = this.fire, F = WEITE.fire; if (!f) return; const crew = s.living().filter((a) => a.task?.kind === "loeschen" && a.phase === "do").length; f.beaten += crew * 0.0042 * Math.max(0, s.T - (this.went < 0 ? s.T : this.went)); this.went = s.T;
    if (s.T >= f.next && f.L.length < f.most) { f.next = s.T + F.step * (1.5 - this.wind * 0.8); for (let n = 1 + Math.round(this.wind * 2 + this.r.next()); n > 0 && f.L.length < f.most; n--) { const b = this.r.pick(f.L), [i, j] = this.r.pick([[1, 0], [1, 0], [0, 1], [0, -1], [-1, 0], [1, 1], [1, -1]] as const), q = { x: b.x + i, y: b.y + j }; if (this.grass(q.x, q.y) && this.far(q, F.away) && !f.L.some((o) => o.x === q.x && o.y === q.y)) f.L.push(q); } }
    if (f.beaten >= f.L.length * 0.1 && s.T - f.at > 60 || s.T - f.at > 720 || s.stormUntil > s.T) this.out();
  }
  private out() {
    const s = this.s, f = this.fire!, d = s.dayAbs(), n = f.L.length; this.fire = undefined; this.went = -1; this.burnt.push(...f.L.map((p) => ({ ...p, d }))); const on = new Set(f.L.map((p) => p.y * s.map.width + p.x)); s.strauch.bare(s.map.props.filter((p) => p.kind === "bush").map((p) => bushTile(s.map, p)).filter((i) => on.has(i)));
    const C = s.living().filter((a) => a.task?.kind === "loeschen"); for (const a of C) { s.life.addJoy(a, 0.04); s.drama.addRep(a, 0.02); if (a.task) a.task.until = s.T; } s.addChron("event", s.chronist.say("brand_aus", T.out.map((g) => g(n, C.length))), C.slice(0, 4).map((a) => a.info.id), 2); if (!this.strip && !s.drama.hasMotion("weite_schneise")) s.drama.motion({ kind: "ext", ext: "weite_schneise", prio: 3 });
  }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s, pay = (n: number, on: () => void) => (_q: unknown, pass: boolean) => { if (!pass || s.treasury < n) return T.motionNo; s.treasury -= n; on(); return T.motionYes; };
    s.drama.extMotions.weite_koppel = { text: () => T.paddock(WEITE.tame.paddock), lean: (a) => a.info.conscience * 0.4 + a.info.temperament.anxiety * 0.2 + (["farmer", "shepherd"].includes(a.info.job) ? 0.2 : 0) + (s.treasury > 150 ? 0.05 : -0.35) - 0.1, apply: pay(WEITE.tame.paddock, () => { this.paddock = true; }) };
    s.drama.extMotions.weite_schneise = { text: () => T.strip(WEITE.fire.price), lean: (a) => a.info.temperament.anxiety * 0.6 + a.info.conscience * 0.3 + (s.treasury > 150 ? 0.05 : -0.35) - 0.1, apply: pay(WEITE.fire.price, () => { this.strip = true; }) };
  }

  /** sim.decide, before work: beats out the fire, goes to the horses, sits by the wagon in the evening, looks after the mill */
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, h = s.hour(), age = s.age(a), id = a.info.id; if (s.krank.of(a) || s.entw.isVisitor(a) || a.inside?.startsWith("@")) return false; const { outside } = s.taskHelpers(a), round = (p: P, n: number) => s.neighbourTiles({ x: Math.floor(p.x), y: Math.floor(p.y) }, n);
    const f = this.fire; if (f && age >= 16 && age < 62) { const p = f.L[f.L.length - 1]!, C = s.living().filter((x) => x.task?.kind === "loeschen").length; if (C < WEITE.fire.crew && Math.hypot(p.x - a.x, p.y - a.y) < 60 && r.chance(0.5)) { const L = round(r.pick(f.L), 2); if (L.length) { s.assign(a, outside(L, "working", r.range(60, 110), T.fireWalk, r.pick(T.beat), { kind: "loeschen", carryDo: "tools", noTalk: true })); return true; } } }
    if (s.stormUntil > s.T) return false;
    if (id === this.tamer && this.herd && h >= WEITE.tame.hours[0] && h < WEITE.tame.hours[1] && this.day !== s.dayAbs() && Math.hypot(this.herd.x - a.x, this.herd.y - a.y) < WEITE.tame.reach) { const L = round(this.herd, 2); if (L.length) { this.day = s.dayAbs(); s.assign(a, outside(L, "working", r.range(60, 120), T.tameWalk, r.pick(this.pct > 0.5 ? T.tameLate : T.tameDo), { kind: "zaehmen", onDone: (x) => this.session(x) })); return true; } }
    const b = this.mill(); if (b && id === this.miller && !s.isSunday() && h >= 7.5 && h < 16.5) { const q = this.wind < 0.12; s.assign(a, outside(s.neighbourTiles(b.door, 1), q ? "idle" : "working", r.range(60, 130), T.millWalk, r.pick(q ? T.millStill : T.millDo), { kind: "windmuehle" })); return true; }
    const w = this.pasture(); if (w && h >= 17.5 && h < 21 && age >= 5 && Math.hypot(w.x - a.x, w.y - a.y) < 30 && r.chance(WEITE.wagon.tales * (age < 14 ? 2.5 : 1)) && s.living().filter((x) => x.task?.kind === "wagengeschichte").length < 9) { const L = round(w, 2); if (L.length) { s.assign(a, outside(L, "idle", r.range(35, 70), T.taleWalk, r.pick(T.tale), { kind: "wagengeschichte", onDone: (x) => { x.needs.social = clamp(x.needs.social - 0.3); s.life.addJoy(x, 0.02); } })); return true; } }
    return false;
  }
  private day = -1;
  god(ev: "horse_bolts" | "wild_herd" | "grass_fire" | "green_flush") {
    const s = this.s; if (ev === "horse_bolts") { const a = alive(s, this.tamer); if (a) this.throwOff(a); else s.addChron("event", T.bolted, [], 0); return; }
    if (ev === "wild_herd") { if (this.herd) { this.herd.n = Math.min(WEITE.herd.most + 4, this.herd.n + 4); s.addChron("festival", T.more, [], 0); } else if (!this.arrive()) s.addChron("festival", T.dust, [], 0); return; }
    if (ev === "grass_fire") { if (!this.ignite()) s.addChron("event", T.smell, [], 0); return; } if (this.fire) this.out(); this.burnt = []; this.green = s.dayAbs() + 90; for (const a of s.living()) s.life.addJoy(a, 0.02); s.addChron("festival", T.flush, [], 0);
  }
  notes(a: Agent): string[] { return [...(a.info.id === this.tamer ? [T.noteTamer(Math.round(this.pct * 100))] : []), ...(a.info.id === this.miller && this.mill() ? [T.noteMiller] : [])]; }
  view(): PlainsView | undefined {
    const s = this.s, h = this.herd, f = this.fire, two = (p: P): [number, number] => [p.x, p.y]; if (!h && !this.mill() && !this.wagon && !f && !this.burnt.length) return undefined;
    return { wind: Math.round(this.wind * 100), ...(this.mill() ? { miller: alive(s, this.miller)?.info.name } : {}), ...(h ? { herd: { x: h.x, y: h.y, n: h.n, foals: h.foals } } : {}), ...(alive(s, this.tamer) ? { tamer: { id: this.tamer!, name: alive(s, this.tamer)!.info.name, pct: Math.round(this.pct * 100) } } : {}), ...(this.tamed ? { tamed: this.tamed } : {}), ...(this.wagon ? { wagon: two(this.wagon) } : {}), ...(f ? { fire: f.L.map(two), beaten: Math.round(clamp(f.beaten / Math.max(0.1, f.L.length * 0.1)) * 100) } : {}), ...(this.burnt.length ? { burnt: this.burnt.map(two) } : {}), ...(this.paddock ? { paddock: true as const } : {}), ...(this.strip ? { strip: true as const } : {}), ...(this.fires ? { fires: this.fires } : {}) };
  }
}
