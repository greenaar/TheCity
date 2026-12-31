// [Village life] What becomes of the hamlets of weiler.ts once they stand (server/dorf.ts, class Dorf, sim.dorf).
//  • Elder: from 10 people on they elect somebody who speaks for them; the council listens (`sway`).
//  • Dues: every month a share of their coins goes to the common treasury, part of it stays in the village purse. An unhappy village refuses.
//  • Speciality: fish, timber, clay, stone or wool, whatever the land around offers; a cart brings it to the main village every week.
//  • Road: the elder asks the council for a gravelled road to the plaza (WorldMap.gravel).
//  • Rivalry: skittles matches between the villages, quarrels over woods and pasture. A big, bitter village asks to be free of the council.
//  `mood` (−1..1) is what the village thinks of the main one; it drives refusal and separation.
import type { VillageLife } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Hamlet } from "./weiler.ts";
import { astar } from "./astar.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/dorf.ts";

export const DORF = { elder: 10, term: 180, dues: 0.03, purse: 0.3, road: 12, stone: 0.4, coins: 3, free: 35, freeMood: -0.45, match: 28 };
export type Spec = "fish" | "timber" | "clay" | "stone" | "wool";
const SPEC: Record<Spec, { good: string; per: number; load: "grain" | "logs" | "ore" }> = {
  fish: { good: "fisch", per: 0.12, load: "grain" }, timber: { good: "holz", per: 0.03, load: "logs" }, clay: { good: "lehm", per: 0.05, load: "ore" },
  stone: { good: "stein", per: 0.035, load: "ore" }, wool: { good: "wolle", per: 0.015, load: "grain" },
};
interface Life { elder?: string; since?: number; spec?: Spec; purse: number; mood: number; waived?: number; refused?: boolean; road?: { left: number[]; all: number }; paved?: boolean; free?: boolean; asked: Record<string, number>; wins: number; quarrel?: number; seenRefusal?: number }
interface Match { day: number; a: string; b: string; ids: string[] }
export interface DorfSave { v: 1; of: Record<string, Life>; match?: Match; lastMatch: number }
const CENTRE = "centre";

export class Dorf {
  of: Record<string, Life> = {};
  match?: Match;
  private lastMatch = 0;
  private r = new Rng(1);
  private registered = false;
  private gravel?: { src?: number[]; set: Set<number> };
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 43 + 19 + Math.floor(this.s.T)); }
  save(): DorfSave { return { v: 1, of: this.of, match: this.match, lastMatch: this.lastMatch }; }
  load(d?: DorfSave) { this.of = d?.of ?? {}; this.match = d?.match; this.lastMatch = d?.lastMatch ?? this.s.dayAbs(); this.reseed(); }
  life(h: Hamlet): Life { return (this.of[h.id] ??= { purse: 0, mood: 0.2, asked: {}, wins: 0 }); }
  private get list() { return this.s.weiler.list; }
  private elderOf(h: Hamlet) { const id = this.of[h.id]?.elder, a = id ? this.s.agents.get(id) : undefined; return a?.alive && this.s.weiler.hamletOf(a) === h ? a : undefined; }
  private adults(h: Hamlet) { return this.s.weiler.people(h).filter((a) => this.s.age(a) >= 18 && !this.s.entw?.isVisitor(a)); }
  private feel(h: Hamlet, d: number) { const l = this.life(h); l.mood = clamp(l.mood + d, -1, 1); }

  /** a gravelled village road: dry feet even in the mud */
  onGravel(i: number): boolean {
    const src = this.s.map.gravel; if (!src?.length) return false;
    if (this.gravel?.src !== src || this.gravel.set.size !== src.length) this.gravel = { src, set: new Set(src) };
    return this.gravel.set.has(i);
  }

  // ------------------------------------------------------------ daily
  daily() {
    this.register();
    const d = this.s.dayAbs();
    for (const h of this.list) {
      const l = this.life(h), who = this.adults(h);
      l.mood += (0.1 - l.mood) * 0.004; // time heals
      if (h.refused !== undefined && h.refused !== l.seenRefusal) { l.seenRefusal = h.refused; this.feel(h, -0.15); }
      this.elect(h, who, d);
      this.speciality(h, who, d);
      if (d % 30 === (Number(h.id.slice(1)) * 7) % 30) this.dues(h, who);
      this.roadworks(h);
      this.wishes(h, who, d);
      this.quarrel(h, who, d);
    }
    this.matches(d);
  }
  private elect(h: Hamlet, who: Agent[], d: number) {
    const s = this.s, l = this.life(h), old = this.elderOf(h);
    if (who.length < DORF.elder - 3 || s.weiler.people(h).length < DORF.elder || (old && d - (l.since ?? 0) < DORF.term)) return;
    // everybody votes for whom they like best; age and reputation count
    const cands = who.filter((a) => s.age(a) >= 25 && s.age(a) < 72 && a.info.job !== "priest");
    if (!cands.length) return;
    // the three best known stand for election
    const known = (a: Agent) => who.reduce((n, v) => n + (v.rel[a.info.id] ?? 0), 0) / who.length + s.drama.repOf(a) + s.age(a) / 90 + a.info.temperament.sociability * 0.5;
    const list = [...cands].sort((p, q) => known(q) - known(p)).slice(0, 3);
    const votes = new Map<Agent, number>();
    for (const v of who) { const c = [...list].sort((p, q) => score(q) - score(p))[0]!; votes.set(c, (votes.get(c) ?? 0) + 1); function score(a: Agent) { return (v.rel[a.info.id] ?? 0) * 1.2 + s.drama.repOf(a) + s.age(a) / 90 + a.info.temperament.sociability * 0.5 + (a === old ? 0.15 : 0) - (a === v ? 0.2 : 0); } }
    const [win, n] = [...votes].sort((p, q) => q[1] - p[1])[0]!;
    l.elder = win.info.id; l.since = d;
    s.addChron("event", win === old ? T.reelected(win.info.name, h.name, n, who.length) : T.elected(win.info.name, h.name, n, who.length), [win.info.id], 0);
    s.setEmotion(win, "joy", 0.7); s.remember(win, T.electedMem(h.name)); s.drama.addRep(win, 0.1);
  }
  /** the council listens to the elders: their neighbours lean the same way (drama.ts) */
  sway(leans: Map<Agent, number>) {
    for (const h of this.list) {
      const e = this.elderOf(h), v = e && leans.get(e); if (!e || v === undefined) continue;
      const pull = clamp(v, -1, 1) * (0.15 + e.info.temperament.sociability * 0.2);
      for (const a of this.adults(h)) if (a !== e && leans.has(a)) leans.set(a, clamp(leans.get(a)! + pull, -1.5, 1.5));
    }
  }
  private speciality(h: Hamlet, who: Agent[], d: number) {
    const s = this.s, l = this.life(h);
    if (!l.spec) {
      if (!h.well || who.length < 6) return;
      const W = s.map.width, t = { water: 0, forest: 0, meadow: 0, rock: 0 } as Record<string, number>;
      for (let y = Math.max(0, h.y - 12); y < Math.min(s.map.height, h.y + 13); y++) for (let x = Math.max(0, h.x - 12); x < Math.min(W, h.x + 13); x++) { const k = s.map.terrain[y * W + x]!; if (k in t) t[k]!++; }
      const place = (...k: string[]) => s.land.places.filter((p) => k.includes(p.kind) && p.found !== undefined && !p.hazard && Math.hypot(p.x - h.x, p.y - h.y) < 17).length * 3;
      const used = (k: Spec) => this.list.filter((q) => this.of[q.id]?.spec === k).length * 2;
      const v: Record<Spec, number> = { fish: place("fishing") + t.water! / 50, timber: place("timber") + t.forest! / 120, clay: place("clay"), stone: place("stone", "ore") + t.rock! / 60, wool: 1 + t.meadow! / 160 };
      l.spec = (Object.keys(v) as Spec[]).sort((a, b) => v[b] - used(b) - (v[a] - used(a)))[0]!;
      s.addChron("event", T.spec[l.spec](h.name), who.slice(0, 2).map((a) => a.info.id), 0);
      return;
    }
    const S = SPEC[l.spec], n = who.filter((a) => s.age(a) < 66 && !s.krank.of(a)).length;
    s.economy.add(S.good, n * S.per * (l.refused ? 0.4 : 1), "dorf");
    if (s.isSunday() || d % 7 !== Number(h.id.slice(1)) % 6) return;
    const pay = Math.min(s.treasury * 0.02, n * 0.4); s.treasury -= pay; l.purse += pay;
    const from = s.bById.get(h.well!)?.door, to = s.buildings.find((b) => b.kind === "market" && b.id !== h.market)?.door;
    if (from && to) s.transport.send("ox", S.load, from, to, T.cart(h.name, l.spec), `dorf:${h.id}`);
  }
  private dues(h: Hamlet, who: Agent[]) {
    const s = this.s, l = this.life(h), e = this.elderOf(h);
    if (l.free || !e || (l.waived ?? -1) > s.dayAbs()) return;
    if (l.refused || (l.mood < -0.2 && this.r.chance(0.35 + e.info.temperament.stubbornness * 0.5))) {
      if (!l.refused) { l.refused = true; s.addChron("conflict", T.refuses(e.info.name, h.name), [e.info.id], 0); }
      this.ask("dorf_abgabe", h, 40, 4);
      return;
    }
    let sum = 0; for (const a of who) { const x = Math.max(0, a.coins - 20) * DORF.dues; a.coins -= x; sum += x; }
    l.purse += sum * DORF.purse; s.treasury += sum * (1 - DORF.purse); this.feel(h, -0.03);
    if (sum >= 5) s.story(`abgabe:${h.id}`, 85, "misc", T.pays(h.name, Math.round(sum)), [e.info.id], 0);
  }
  private wishes(h: Hamlet, who: Agent[], d: number) {
    const s = this.s, l = this.life(h);
    if (!this.elderOf(h)) return;
    if (!l.paved && !l.road && who.length >= DORF.road && h.well && s.entw.roadGrade() < 2) { const p = this.trace(h); if (p && s.treasury > p.length * DORF.coins + 150 && s.economy.has("stein", p.length * DORF.stone)) this.ask("dorf_strasse", h, 90, 3); }
    if (h.market && !l.free && s.weiler.people(h).length >= DORF.free && l.mood < DORF.freeMood) this.ask("dorf_frei", h, 120, 4);
    // the purse is there for a feast of their own
    if (l.purse > 60 && s.season() !== "winter" && this.r.chance(0.02)) { l.purse -= 45; this.feel(h, 0.06); for (const a of s.weiler.people(h)) { s.life.addJoy(a, 0.06); s.setEmotion(a, "joy", 0.6); } s.addChron("festival", T.feast(h.name), who.slice(0, 3).map((a) => a.info.id), 0); }
    void d;
  }

  // ------------------------------------------------------------ the road
  /** tiles from the village well to the plaza along the tracks (new ones where there is none) */
  private trace(h: Hamlet): number[] | undefined {
    const s = this.s, W = s.map.width, M = s.map.terrain, from = s.bById.get(h.well ?? "")?.door, to = s.tiles.plaza[0]; if (!from || !to) return undefined;
    const p = astar(W, s.map.height, (i) => { if (s.blocked[i] || s.freizeit.playTile(i)) return Infinity; switch (M[i]) { case "road": case "plaza": return 1; case "water": case "field": return Infinity; case "rock": return 12; case "forest": return 4; default: return 2.5; } }, from.y * W + from.x, to.y * W + to.x, 1);
    return p?.filter((i) => M[i] !== "plaza");
  }
  private roadworks(h: Hamlet) {
    const s = this.s, l = this.life(h), R = l.road; if (!R || s.isSunday()) return;
    const M = s.map, n = 3 + Math.floor(this.adults(h).length / 8), now = R.left.splice(0, n);
    for (const i of now) if (!["water", "field", "plaza", "rock"].includes(M.terrain[i]!)) M.terrain[i] = "road";
    M.gravel = [...new Set([...(M.gravel ?? []), ...now])];
    if (R.left.length) return;
    l.road = undefined; l.paved = true; this.feel(h, 0.3);
    const at = new Set(M.gravel); M.props = M.props.filter((p) => !at.has(Math.floor(p.y) * M.width + Math.floor(p.x)));
    s.indexWorld(); s.outbox.push(s.initMsg());
    s.addChron("festival", T.roadDone(h.name), this.adults(h).slice(0, 3).map((a) => a.info.id), 0);
  }
  /** the map got wider: tile numbers change (land.ts) */
  moveTiles(move: (i: number) => number) { if (this.s.map.gravel) this.s.map.gravel = this.s.map.gravel.map(move); for (const l of Object.values(this.of)) if (l.road) l.road.left = l.road.left.map(move); }

  // ------------------------------------------------------------ rivalry
  private name(id: string) { return id === CENTRE ? T.centre : this.list.find((h) => h.id === id)?.name ?? T.centre; }
  private side(id: string): Agent[] { return id === CENTRE ? this.s.living().filter((a) => !this.s.weiler.hamletOf(a) && this.s.age(a) >= 18 && this.s.age(a) < 66 && !this.s.entw?.isVisitor(a)) : this.adults(this.list.find((h) => h.id === id)!).filter((a) => this.s.age(a) < 66); }
  private green(m: Match) { const h = this.list.find((q) => q.id === m.b), w = h && this.s.bById.get(h.well ?? ""); return w ? this.s.neighbourTiles(w.door, 3) : this.s.tiles.plaza; }
  private matches(d: number) {
    const s = this.s, m = this.match;
    if (m && d > m.day) { this.match = undefined; this.result(m); }
    if (this.match || s.season() === "winter" || !s.isSunday() || d - this.lastMatch < DORF.match || s.krank.quarantine || !this.r.chance(0.5)) return;
    const hosts = this.list.filter((h) => h.well && this.adults(h).length >= 6); if (!hosts.length) return;
    const b = this.r.pick(hosts), a = this.r.pick([CENTRE, ...hosts.filter((h) => h !== b).map((h) => h.id)]);
    this.lastMatch = d; this.match = { day: d, a, b: b.id, ids: [] };
  }
  /** Sunday afternoon: players and onlookers go to the green of the host */
  freeTime(a: Agent): boolean {
    const s = this.s, m = this.match, h = s.hour();
    if (!m || m.day !== s.dayAbs() || h < 13 || h > 17 || s.age(a) < 12 || s.krank.of(a)) return false;
    const mine = s.weiler.hamletOf(a)?.id ?? CENTRE; if (mine !== m.a && mine !== m.b) return false;
    if (!m.ids.includes(a.info.id) && !this.r.chance(mine === CENTRE ? 0.12 : 0.6)) return false;
    if (!m.ids.includes(a.info.id)) m.ids.push(a.info.id);
    const tiles = this.green(m), other = this.name(mine === m.a ? m.b : m.a);
    s.assign(a, { ...s.taskHelpers(a).outside(tiles, "idle", this.r.range(50, 100), T.matchWalk(other), this.r.pick(T.matchDo), { kind: "dorf_match" }) });
    return true;
  }
  private result(m: Match) {
    const s = this.s, hb = this.list.find((h) => h.id === m.b), ha = this.list.find((h) => h.id === m.a); if (!hb) return;
    const here = m.ids.map((id) => s.agents.get(id)).filter((a): a is Agent => !!a?.alive);
    const team = (id: string) => here.filter((a) => (s.weiler.hamletOf(a)?.id ?? CENTRE) === id && s.age(a) >= 16).slice(0, 5);
    const A = team(m.a), B = team(m.b); if (A.length < 2 || B.length < 2) return; // hardly anybody came
    const pins = (L: Agent[]) => Math.round(L.reduce((n, a) => n + 4 + (1 - a.info.temperament.anxiety) * 2 + this.r.range(0, 5), 0) / L.length * 5);
    let pa = pins(A), pb = pins(B); if (pa === pb) pb++;
    const win = pa > pb ? A : B, lose = win === A ? B : A, hw = win === A ? ha : hb, hl = win === A ? hb : ha;
    for (const a of here) { const w = win.includes(a); s.setEmotion(a, w ? "joy" : "calm", w ? 0.7 : 0.3); s.life.addJoy(a, w ? 0.05 : 0.02); }
    if (hw) { this.life(hw).wins++; this.feel(hw, 0.05); }
    s.addChron("festival", T.matchStory(this.name(win === A ? m.a : m.b), this.name(win === A ? m.b : m.a), Math.max(pa, pb), Math.min(pa, pb), win[0]!.info.name), [win[0]!.info.id, lose[0]!.info.id], 0);
    if (this.r.chance(0.2)) { if (hl) this.feel(hl, -0.05); s.drama.onDispute(lose[0]!, win[0]!, 0.6, T.matchWhy); }
  }
  private quarrel(h: Hamlet, who: Agent[], d: number) {
    const s = this.s, l = this.life(h);
    if (!who.length || d - (l.quarrel ?? h.since) < 45 || !this.r.chance(0.012 * (1.3 - l.mood))) return;
    const others = [CENTRE, ...this.list.filter((q) => q !== h && this.adults(q).length >= 4).map((q) => q.id)], o = this.r.pick(others), theirs = this.side(o); if (!theirs.length) return;
    l.quarrel = d; const a = this.elderOf(h) ?? this.r.pick(who), b = o === CENTRE ? this.r.pick(theirs) : this.elderOf(this.list.find((q) => q.id === o)!) ?? this.r.pick(theirs); if (a === b) return;
    const what = this.r.pick(T.quarrels);
    s.addChron("conflict", T.quarrel(h.name, this.name(o), what), [a.info.id, b.info.id], 0); s.drama.onDispute(a, b, 0.8, what); this.feel(h, -0.1);
  }

  // ------------------------------------------------------------ votes in the council of the main village
  private dr() { return this.s.drama as unknown as { extMotions?: Record<string, unknown>; motion?: (q: unknown) => void; hasMotion?: (e: string) => boolean }; }
  private ask(ext: string, h: Hamlet, every: number, prio: number) {
    const l = this.life(h), d = this.s.dayAbs(), dr = this.dr();
    if (d - (l.asked[ext] ?? -999) < every || !dr.motion || dr.hasMotion?.(ext)) return;
    l.asked[ext] = d; dr.motion({ kind: "ext", ext, arg: h.id, prio });
  }
  private register() {
    const dr = this.dr(); if (this.registered || !dr?.extMotions) return;
    this.registered = true;
    const by = (q: { arg?: string }) => this.list.find((h) => h.id === q.arg), mine = (a: Agent, q: { arg?: string }) => this.s.weiler.hamletOf(a)?.id === q.arg;
    const add = (k: string, text: (h: Hamlet) => unknown, lean: (a: Agent, own: boolean) => number, apply: (h: Hamlet, pass: boolean) => string) => {
      dr.extMotions![k] = { text: (q: { arg?: string }) => { const h = by(q); return h ? text(h) : { title: "", yes: "", no: "", lage: "" }; }, lean: (a: Agent, q: { arg?: string }) => lean(a, mine(a, q)), apply: (q: { arg?: string }, pass: boolean) => { const h = by(q); return h ? apply(h, pass) : ""; } };
    };
    add("dorf_abgabe", (h) => T.duesMotion(h.name), (a, own) => (own ? -1.1 : 0.25) + (a.beliefs.Obrigkeit ?? 0) * 0.5 - (a.beliefs.Teilen ?? 0) * 0.2, (h, pass) => {
      const l = this.life(h); l.refused = false;
      if (pass) { let n = 0; for (const a of this.adults(h)) { const x = Math.max(0, a.coins - 15) * DORF.dues * 1.5; a.coins -= x; n += x; } this.s.treasury += n; this.feel(h, -0.2); return T.duesForced(h.name, Math.round(n)); }
      l.waived = this.s.dayAbs() + 90; this.feel(h, 0.25); return T.duesWaived(h.name);
    });
    add("dorf_strasse", (h) => T.roadMotion(h.name, Math.round((this.trace(h)?.length ?? 0) * DORF.coins)), (a, own) => (own ? 1 : 0.1) + (a.beliefs.Teilen ?? 0) * 0.35 + (a.beliefs.Neues ?? 0) * 0.25 + (a.info.job === "merchant" ? 0.3 : 0), (h, pass) => {
      const p = this.trace(h), c = (p?.length ?? 0) * DORF.coins;
      if (!pass) { this.feel(h, -0.12); return T.roadNo(h.name); }
      if (!p || this.s.treasury < c || !this.s.economy.take("stein", p.length * DORF.stone)) return T.roadNo(h.name);
      this.s.treasury -= c; this.life(h).road = { left: p, all: p.length }; return T.roadYes(h.name);
    });
    add("dorf_frei", (h) => T.freeMotion(h.name, this.s.weiler.people(h).length), (a, own) => (own ? 1.1 : -0.35) - (a.beliefs.Obrigkeit ?? 0) * 0.4 + (a.beliefs.Neues ?? 0) * 0.3, (h, pass) => {
      if (pass) { const l = this.life(h); l.free = true; l.refused = false; l.mood = 0.4; for (const a of this.s.weiler.people(h)) { this.s.setEmotion(a, "joy", 0.8); this.s.remember(a, T.freeMem(h.name)); } return T.freeYes(h.name); }
      this.feel(h, -0.1); return T.freeNo(h.name);
    });
  }

  view(h: Hamlet): VillageLife | undefined {
    const l = this.of[h.id]; if (!l) return undefined;
    const e = this.elderOf(h);
    return { ...(e ? { elder: e.info.name } : {}), ...(l.spec ? { spec: T.specName[l.spec] } : {}), mood: Math.round(l.mood * 100) / 100, purse: Math.round(l.purse), wins: l.wins,
      state: l.free ? "free" : l.refused ? "refuses" : (l.waived ?? -1) > this.s.dayAbs() ? "waived" : "pays", ...(l.paved ? { road: 100 } : l.road ? { road: Math.round((1 - l.road.left.length / Math.max(1, l.road.all)) * 100) } : {}) };
  }
  notes(a: Agent): string[] { const h = this.s.weiler.hamletOf(a); return h ? [this.elderOf(h) === a ? T.noteElder(h.name) : T.note(h.name)] : []; }
}
