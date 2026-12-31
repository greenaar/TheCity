// [Coffee] The coffee house and its board game (server/kaffee.ts, class Kaffee, sim.kaffee).
//  • Project `kaffeehaus` (100 people, a known neighbour town): beans come with the traders. In the afternoon people sit there, read the paper, argue and
//    think a little faster.
//  • They play "Fox and Towers". Everybody has a strength that grows with every game; once a year there is a tournament, and the best player is
//    called master.
//  • Hardship, gate "coffee" (reife.ts): people play for money and lose more than they have, or the coffee house is closed because it keeps
//    everybody from sleeping. The council may set a house rule: play for a bun. God mode: `coffee_ban` and `grandmaster`.
import type { CoffeeView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/kaffee.ts";

export const KAFFEE = { every: 14, sack: 30, cost: 22, cap: 90, visit: 0.07, cup: 1.2, seats: 12, cupDay: 318, players: 8, debt: 0.012, ban: 0.005, shut: 45, start: 1000 };
export interface KaffeeSave { v: 1; beans: number; next: number; cups: number; elo: Record<string, number>; games: number; master?: string; year: number; champions: { name: string; year: number }[]; ban: number; rule?: boolean; last: number; debts: number; opened?: boolean }

export class Kaffee {
  /** cups that can still be brewed */ beans = 0; cups = 0; elo: Record<string, number> = {}; games = 0; master?: string; champions: { name: string; year: number }[] = []; /** closed until this day */ ban = 0; rule = false; debts = 0; private next = 0; private year = -1; private last = -999; private opened = false; private waiting?: { id: string; at: number }; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 463 + 37 + Math.floor(this.s.T)); }
  save(): KaffeeSave { return { v: 1, beans: this.beans, next: this.next, cups: this.cups, elo: this.elo, games: this.games, master: this.master, year: this.year, champions: this.champions, ban: this.ban, rule: this.rule, last: this.last, debts: this.debts, opened: this.opened }; }
  load(d?: KaffeeSave) { this.beans = d?.beans ?? 0; this.next = d?.next ?? 0; this.cups = d?.cups ?? 0; this.elo = d?.elo ?? {}; this.games = d?.games ?? 0; this.master = d?.master; this.year = d?.year ?? -1; this.champions = d?.champions ?? []; this.ban = d?.ban ?? 0; this.rule = d?.rule ?? false; this.last = d?.last ?? -999; this.debts = d?.debts ?? 0; this.opened = d?.opened ?? false; this.waiting = undefined; this.reseed(); }
  house() { return this.s.buildings.find((b) => b.kind === "kaffeehaus" && b.construction === undefined); }
  runs() { return !!this.house() && this.ban <= this.s.dayAbs() && this.beans > 0; }
  private ag(id?: string): Agent | undefined { const a = id ? this.s.agents.get(id) : undefined; return a?.alive ? a : undefined; }
  private power(a: Agent) { return this.elo[a.info.id] ?? KAFFEE.start; }
  mods(): Partial<Record<Lever, number>>[] { return this.runs() ? [{ forschung: 1.05, fleiss: 1.02, handel: 1.02, laune: 0.004 }] : []; }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(), y = Math.floor(d / 360), b = this.house(); if (!b) return; for (const id of Object.keys(this.elo)) if (!this.ag(id)) delete this.elo[id];
    if (this.ban && d >= this.ban) { this.ban = 0; s.addChron("event", T.openAgain, [], 0); } if (!this.opened) { this.opened = true; this.beans = KAFFEE.sack; s.addChron("event", T.first, [], 0); }
    if (d >= this.next && s.nachbarn.towns.length && !s.krank.quarantine && this.beans < KAFFEE.cap - KAFFEE.sack) { this.next = d + KAFFEE.every; if (s.treasury > KAFFEE.cost * 2) { s.treasury -= KAFFEE.cost; this.beans += KAFFEE.sack * (s.entw.law("roesten") ? 1.35 : 1); s.story("kaffee_sack", 90, "misc", r.pick(T.sack)(r.pick(s.nachbarn.towns).name), [], 0); } }
    if (!this.runs()) return; if (d % 360 === KAFFEE.cupDay && this.year !== y && Object.keys(this.elo).length >= 4) { this.year = y; this.tournament(y); }
    const lv = s.reife.level("coffee"); if (lv > 0 && d - this.last > 35) { if (!this.rule && r.chance(KAFFEE.debt * lv)) this.debt(); else if (r.chance(KAFFEE.ban * lv)) this.close(); }
  }
  private game(a: Agent, b: Agent): Agent {
    const s = this.s, r = this.r, p = this.power(a), q = this.power(b), e = 1 / (1 + 10 ** ((q - p) / 400)), wit = (x: Agent) => x.info.temperament.curiosity * 0.08 + (["scholar", "teacher", "mathematician"].includes(x.info.job) ? 0.06 : 0), win = r.chance(clamp(e + wit(a) - wit(b), 0.04, 0.96)), k = 36; this.elo[a.info.id] = Math.round(p + k * ((win ? 1 : 0) - e) + 2); this.elo[b.info.id] = Math.round(q - k * ((win ? 1 : 0) - e) + 2); this.games++;
    const w = win ? a : b, l = win ? b : a; s.life.addJoy(w, 0.012); s.setRel(a, b, (a.rel[b.info.id] ?? 0) + 0.03); s.setRel(b, a, (b.rel[a.info.id] ?? 0) + 0.03); if (l.info.temperament.stubbornness > 0.75 && r.chance(0.2)) s.setEmotion(l, "anger", 0.4); return w;
  }
  private tournament(y: number) {
    const s = this.s, r = this.r, L = Object.keys(this.elo).map((id) => this.ag(id)).filter((a): a is Agent => !!a && !a.inside?.startsWith("@")).sort((p, q) => this.power(q) - this.power(p)).slice(0, KAFFEE.players); if (L.length < 4) return; let R = r.shuffle([...L]), last: Agent[] = R; while (R.length > 1) { last = R; const N: Agent[] = []; for (let i = 0; i < R.length; i += 2) N.push(R[i + 1] ? this.game(R[i]!, R[i + 1]!) : R[i]!); R = N; } const a = R[0]!, b = last.find((x) => x !== a)!, was = this.master;
    this.master = a.info.id; this.champions.push({ name: a.info.name, year: y + 1 }); if (this.champions.length > 8) this.champions.shift(); a.coins += 15; s.drama.addRep(a, 0.1); s.life.addJoy(a, 0.15); s.setEmotion(a, "joy", 1); s.remember(a, T.cupMem); for (const x of s.living()) if (r.chance(0.4)) s.life.addJoy(x, 0.012); s.addChron("festival", was === a.info.id ? T.cupAgain(a.info.name, b.info.name) : r.pick(T.cup)(a.info.name, b.info.name), [a.info.id, b.info.id], 0);
  }
  // ------------------------------------------------------------ hardship
  private debt(): boolean {
    const s = this.s, r = this.r, L = Object.keys(this.elo).map((id) => this.ag(id)).filter((a): a is Agent => !!a && s.age(a) >= 18); if (L.length < 2) return false; const a = r.weighted(L, (x) => 0.1 + (1 - x.info.conscience) + x.info.temperament.stubbornness * 0.4), b = r.pick(L.filter((x) => x !== a)), n = Math.round(Math.min(a.coins, 10 + a.coins * 0.6)); this.last = s.dayAbs(); this.debts++; a.coins -= n; b.coins += n; s.life.addJoy(a, -0.08); s.setEmotion(a, "shame", 0.9); s.setRel(a, b, (a.rel[b.info.id] ?? 0) - 0.25); const p = this.ag(a.spouse); if (p) { s.setEmotion(p, "anger", 0.8); s.setRel(p, a, (p.rel[a.info.id] ?? 0) - 0.15); } s.addChron("conflict", r.pick(T.debt)(a.info.name, b.info.name, n), [a.info.id, b.info.id], 0); this.ask(); return true;
  }
  private close() { const s = this.s, r = this.r, L = s.living().filter((a) => s.age(a) > 45 && this.elo[a.info.id] === undefined), a = L.find((x) => x.info.job === "priest") ?? (L.length ? r.pick(L) : undefined); this.last = s.dayAbs(); this.ban = this.last + KAFFEE.shut; for (const id of Object.keys(this.elo)) { const x = this.ag(id); if (x) { s.life.addJoy(x, -0.025); s.setEmotion(x, "anger", 0.4); } } s.addChron("conflict", r.pick(T.ban)(a?.info.name ?? T.somebody), a ? [a.info.id] : [], 0); this.ask(); }
  private ask() { const s = this.s; if (!s.drama.hasMotion("kaffee_regel") && (!this.rule || this.ban)) s.drama.motion({ kind: "ext", ext: "kaffee_regel", prio: 4 }); }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.kaffee_regel = { text: () => T.motion(!!this.ban), lean: (a) => (this.elo[a.info.id] !== undefined ? 0.6 : 0) + a.info.conscience * 0.3 - (s.know.haltung(a) === "hueter" ? 0.3 : 0), apply: (_q, pass) => { if (!pass) return T.motionNo; this.rule = true; this.ban = 0; return T.motionYes; } };
  }
  /** sim.decide, in the afternoon: a cup, the paper, a game with whoever sits there */
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, b = this.house(), h = s.hour(); if (!b || !this.runs() || h < 13 || h >= 21 || s.age(a) < 15 || s.entw.isVisitor(a) || a.coins < 4 || s.krank.of(a) || !r.chance(KAFFEE.visit * (0.4 + a.info.temperament.curiosity * 0.6 + a.info.temperament.sociability * 0.4)) || s.living().filter((x) => x.task?.kind === "kaffee").length >= KAFFEE.seats) return false; const play = r.chance(0.55); if (this.waiting && !(this.ag(this.waiting.id)?.task?.kind === "kaffee")) this.waiting = undefined;
    const o = play ? this.ag(this.waiting?.id) : undefined, me = a.info.id, end = (x: Agent) => { this.beans = Math.max(0, this.beans - 1); this.cups++; x.coins -= KAFFEE.cup; s.treasury += KAFFEE.cup * 0.7; const inn = s.living().find((q) => q.info.job === "innkeeper"); if (inn) inn.coins += KAFFEE.cup * 0.3; x.needs.energy = Math.min(1, x.needs.energy + 0.08); x.needs.social = Math.max(0, x.needs.social - 0.25); x.needs.curiosity = Math.max(0, x.needs.curiosity - 0.15); s.life.addJoy(x, 0.01); if (r.chance(0.06)) s.know.observe(x, 1); if (o?.alive) { const w = this.game(x, o); s.story("kaffee_partie", 25, "misc", r.pick(T.game)(w.info.name, (w === x ? o : x).info.name), [x.info.id, o.info.id], 0); } };
    if (o && o !== a) this.waiting = undefined; else if (play) this.waiting = { id: me, at: s.T }; const dur = r.range(45, 90), txt = play ? (o ? T.playDo(s.first(o)) : T.waitDo) : r.pick(T.do); s.assign(a, s.season() !== "winter" && r.chance(0.45) ? s.taskHelpers(a).outside(s.neighbourTiles(b.door, 1), "drinking", dur, T.walk, txt, { kind: "kaffee", onDone: end }) : s.taskHelpers(a).inside(b, "drinking", dur, T.walk, txt, { kind: "kaffee", onDone: end })); return true;
  }
  god(ev: "coffee_ban" | "grandmaster") {
    const s = this.s, r = this.r; if (ev === "coffee_ban") { if (this.house() && !this.ban) this.close(); else s.addChron("event", T.acorn, [], 0); return; } this.ban = 0; if (this.house()) this.beans = Math.min(KAFFEE.cap, this.beans + 20); const a = this.ag(this.master) ?? Object.keys(this.elo).map((id) => this.ag(id)).filter((x): x is Agent => !!x).sort((p, q) => this.power(q) - this.power(p))[0];
    for (const x of s.living()) { s.life.addJoy(x, 0.025); x.needs.curiosity = Math.max(0, x.needs.curiosity - 0.2); } for (const id of Object.keys(this.elo)) this.elo[id]! += 25; if (!a || !this.house()) { s.addChron("festival", T.guestGame, [], 0); return; } const win = r.chance(0.35); this.elo[a.info.id] = this.power(a) + (win ? 80 : 30); s.drama.addRep(a, win ? 0.2 : 0.08); s.setEmotion(a, "joy", 1); s.addChron("festival", (win ? T.masterWin : T.masterDraw)(a.info.name), [a.info.id], 0);
  }
  notes(a: Agent): string[] { const e = this.elo[a.info.id]; return e === undefined ? [] : [a.info.id === this.master ? T.noteMaster(e) : T.note(e)]; }
  view(): CoffeeView | undefined {
    if (!this.house()) return undefined; const s = this.s, d = s.dayAbs(), top = Object.entries(this.elo).sort((p, q) => q[1] - p[1])[0], on = s.living().filter((a) => a.task?.kind === "kaffee" && a.phase === "do").length; return { beans: Math.round(this.beans), cups: this.cups, games: this.games, players: Object.keys(this.elo).length, ...(this.ag(this.master) ? { master: this.ag(this.master)!.info.name } : {}), ...(top && this.ag(top[0]) ? { best: this.ag(top[0])!.info.name, elo: top[1] } : {}), ...(on ? { guests: on } : {}), ...(this.ban > d ? { ban: this.ban - d } : {}), ...(this.rule ? { rule: true as const } : {}), ...(this.debts ? { debts: this.debts } : {}) };
  }
}
