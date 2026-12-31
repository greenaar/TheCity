// [Raft race] Barrels, doors and optimism (server/flossrennen.ts, class Flossrennen, sim.flossrennen).
//  • Once every summer (50 people): in the morning three or four crews of two nail something together on the bank, in the afternoon they race down
//    a stretch of the river without bridges, and everybody else stands on the bank and knows better.
//  • Hardship, gate "raftwreck" (reife.ts): a raft falls apart in midstream. Its crew swims. The council may pay for real rope.
//    God mode: `raft_breaks` and `raft_race`.
import { riverAt } from "../shared/river.ts";
import type { RaftView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import { alive } from "./amt.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/flossrennen.ts";

export const RAFT = { people: 50, from: 125, to: 172, build: [8.5, 13] as const, board: 13.6, start: 14.5, length: 55, min: 8, max: 17, prize: 20, bad: 0.45, safe: 0.12, price: 40, watch: 0.4 };
/** `inside` of somebody on a raft */ export const ON_RAFT = "@raft";
interface Team { ids: string[]; name: number; v: number; /** it falls apart after this share of the way */ breaks?: number; out?: boolean }
export interface FlossSave { v: 1; day?: number; year: number; n: number; wrecks: number; teams: Team[]; y0: number; y1: number; start?: number; best?: string; rope?: boolean }

export class Flossrennen {
  /** the day of the race */ day?: number; private year = -1; n = 0; wrecks = 0; teams: Team[] = []; private y0 = 0; private y1 = 0; /** the minute of the start */ start?: number; best?: string; rope = false; private force = false; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 877 + 23 + Math.floor(this.s.T)); }
  save(): FlossSave { return { v: 1, day: this.day, year: this.year, n: this.n, wrecks: this.wrecks, teams: this.teams, y0: this.y0, y1: this.y1, start: this.start, best: this.best, rope: this.rope }; }
  load(d?: FlossSave) { this.day = d?.day; this.year = d?.year ?? -1; this.n = d?.n ?? 0; this.wrecks = d?.wrecks ?? 0; this.teams = d?.teams ?? []; this.y0 = d?.y0 ?? 0; this.y1 = d?.y1 ?? 0; this.start = d?.start; this.best = d?.best; this.rope = d?.rope ?? false; this.force = false; for (const a of this.s.agents.values()) if (a.inside === ON_RAFT) a.inside = undefined; this.reseed(); }
  private today() { return this.day === this.s.dayAbs(); }
  private crew(t: Team) { return t.ids.map((id) => alive(this.s, id)).filter((x): x is Agent => !!x); }
  private label(t: Team) { return T.rafts[t.name % T.rafts.length]!; }
  /** open water without anything across it, as near to the square as possible */
  private stretch(): [number, number] | undefined {
    const s = this.s, m = s.map, c = s.tiles.plaza[0]?.y ?? 36, no = new Set([...s.stege.rows(), ...(m.ferry ? [m.ferry.y] : [])]); let best: [number, number] | undefined, v = -1e9, a = -1;
    for (let y = 1; y < m.height; y++) { const free = y < m.height - 1 && m.terrain[y * m.width + Math.floor(riverAt(this.s.map, y))] === "water" && !no.has(y); if (free && a < 0) a = y; if (free || a < 0) continue; const e = y - 1; if (e - a >= RAFT.min) { const len = Math.min(RAFT.max, e - a), mid = clamp(c, a + len / 2, e - len / 2), y0 = Math.round(mid - len / 2), q = len * 1.5 - Math.abs(mid - c); if (q > v) { v = q; best = [y0, y0 + Math.floor(len)]; } } a = -1; } return best;
  }

  daily() {
    this.register(); const s = this.s, d = s.dayAbs(), doy = d % 360, y = Math.floor(d / 360); if (this.day !== undefined && this.day < d) this.clear(); if (this.day !== undefined || s.reife.people() < RAFT.people || this.year === y || doy < RAFT.from || doy > RAFT.to || s.krank.quarantine || s.stormUntil > s.T) return; if (doy < RAFT.to && !this.r.chance(0.12)) return; this.call();
  }
  private clear() { for (const a of this.s.living()) if (a.inside === ON_RAFT) a.inside = undefined; this.day = undefined; this.start = undefined; this.teams = []; }
  private call(): boolean {
    const s = this.s, r = this.r, R = this.stretch(), L = r.shuffle(s.living().filter((x) => s.age(x) >= 16 && s.age(x) < 58 && !s.entw.isVisitor(x) && !s.krank.of(x) && !x.inside?.startsWith("@") && !["priest", "monk"].includes(x.info.job))).sort((p, q) => q.info.temperament.curiosity - q.info.temperament.anxiety - (p.info.temperament.curiosity - p.info.temperament.anxiety)), k = s.reife.people() >= 90 ? 4 : 3; this.year = Math.floor(s.dayAbs() / 360); if (!R || L.length < k * 2) return false;
    [this.y0, this.y1] = R; this.day = s.dayAbs(); this.start = undefined; const names = r.shuffle(T.rafts.map((_, i) => i)); this.teams = Array.from({ length: k }, (_, i) => ({ ids: [L[i * 2]!.info.id, L[i * 2 + 1]!.info.id], name: names[i]!, v: r.range(0.82, 1.18) })); s.addChron("festival", s.chronist.say("floss_heute", T.today.map((f) => f(this.label(this.teams[0]!), this.label(this.teams[1]!), k))), this.teams.map((t) => t.ids[0]!).slice(0, 3), 0); return true;
  }
  private place(t: Team) { return this.start === undefined ? 0 : clamp((this.s.T - this.start) * t.v / RAFT.length); }
  tick() {
    const s = this.s, r = this.r; if (!this.today()) return; const h = s.hour();
    if (!this.teams.length) { for (const a of s.living()) if (a.task?.kind === "floss") { if (a.inside === ON_RAFT) a.task.until = s.T; else a.task = undefined; } return; } // too late for the start: goes home
    if (this.start === undefined) { if (h < RAFT.start) return; if (h > RAFT.start + 2) { this.clear(); return; } this.start = s.T; const lv = this.force ? 1 : s.reife.level("raftwreck") * (this.rope ? RAFT.safe : 1); if (lv > 0 && (this.force || r.chance(RAFT.bad * lv))) r.pick(this.teams).breaks = r.range(0.3, 0.7); this.force = false; return; }
    for (const t of this.teams) if (t.breaks !== undefined && !t.out && this.place(t) >= t.breaks) this.wreck(t);
    const w = this.teams.filter((t) => !t.out && this.place(t) >= 1).sort((a, b) => b.v - a.v)[0]; if (w && this.won !== s.dayAbs()) this.win(w); if (this.teams.every((t) => t.out || this.place(t) >= 1)) { for (const t of this.teams) this.ashore(t); this.teams = []; }
  }
  private won = -1;
  private ashore(t: Team) { const s = this.s; for (const a of this.crew(t)) if (a.task?.kind === "floss") a.task.until = s.T; }
  private win(t: Team) { const s = this.s, C = this.crew(t); this.n++; this.won = s.dayAbs(); this.best = this.label(t); const p = Math.min(s.treasury, RAFT.prize); s.treasury -= p; for (const a of C) { a.coins += p / Math.max(1, C.length); s.life.addJoy(a, 0.12); s.drama.addRep(a, 0.04); } for (const a of s.living()) if (a.task?.kind === "flosszuschauer") s.life.addJoy(a, 0.02); if (C.length > 1) { s.setRel(C[0]!, C[1]!, (C[0]!.rel[C[1]!.info.id] ?? 0) + 0.15); s.setRel(C[1]!, C[0]!, (C[1]!.rel[C[0]!.info.id] ?? 0) + 0.15); } s.addChron("festival", s.chronist.say("floss_sieg", T.won.map((f) => f(C[0]?.info.name ?? T.somebody, C[1]?.info.name ?? T.somebody, this.best!))), C.map((a) => a.info.id), 0); }
  // ------------------------------------------------------------ hardship
  private wreck(t: Team) { const s = this.s, C = this.crew(t); t.out = true; this.wrecks++; for (const a of C) { s.setEmotion(a, "fear", 0.5); s.life.addJoy(a, -0.03); if (this.r.chance(0.3)) s.krank.infect(a, "cold"); } this.ashore(t); s.addChron("event", s.chronist.say("floss_bruch", T.wreck.map((f) => f(C[0]?.info.name ?? T.somebody, C[1]?.info.name ?? T.somebody, this.label(t)))), C.map((a) => a.info.id), 0); if (!this.rope && !s.drama.hasMotion("floss_seil")) s.drama.motion({ kind: "ext", ext: "floss_seil", prio: 3 }); }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.floss_seil = { text: () => T.motion(RAFT.price), lean: (a) => a.info.conscience * 0.4 + a.info.temperament.anxiety * 0.4 - a.info.temperament.curiosity * 0.2 + (s.treasury > 110 ? 0.1 : -0.3) - 0.05, apply: (_q, pass) => { if (!pass || s.treasury < RAFT.price) return T.motionNo; s.treasury -= RAFT.price; this.rope = true; return T.motionYes; } };
  }
  private bank(y: number, near = 3) { return this.s.fluss.bank().filter((p) => Math.abs(p.y - y) <= near); }
  /** sim.decide, before work: whoever is in a crew builds and rows, the others watch */
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, h = s.hour(); if (!this.today() || !this.teams.length || s.stormUntil > s.T) return false; const { outside } = s.taskHelpers(a), t = this.teams.find((q) => q.ids.includes(a.info.id));
    if (t) {
      if (t.out) return false; const L = this.bank(this.y0); if (!L.length) return false;
      if (h >= RAFT.build[0] && h < RAFT.build[1]) { s.assign(a, outside(L, "working", Math.min(r.range(50, 100), (RAFT.board - h) * 60), T.buildWalk, r.pick(T.build), { kind: "flossbau", carryDo: "tools" })); return true; }
      if (h >= RAFT.build[1] && h < RAFT.start + 0.6) { const p = r.pick(L); s.assign(a, { kind: "floss", activity: "exploring", duration: 180, intentWalk: T.boardWalk, intentDo: r.pick(T.row), dest: p, enter: ON_RAFT, noTalk: true, onDone: (x) => { if (x.inside === ON_RAFT) x.inside = undefined; } }); return true; } return false;
    }
    if (h < RAFT.start - 0.7 || h > RAFT.start + 1 || s.age(a) < 4 || s.entw.isVisitor(a) && r.chance(0.5) || s.krank.of(a) || !r.chance(RAFT.watch)) return false; const L = this.bank((this.y0 + this.y1) / 2, (this.y1 - this.y0) / 2 + 1); if (!L.length || Math.hypot(L[0]!.x - a.x, L[0]!.y - a.y) > 40) return false;
    s.assign(a, outside(L, "idle", r.range(40, 70), T.watchWalk, r.pick(T.watch), { kind: "flosszuschauer", onDone: (x) => { s.life.addJoy(x, 0.03); x.needs.social = clamp(x.needs.social - 0.3); } })); return true;
  }
  god(ev: "raft_breaks" | "raft_race") { const s = this.s, live = this.today() && this.start !== undefined ? this.teams.filter((t) => !t.out) : []; if (ev === "raft_breaks") { if (live.length) this.wreck(this.r.pick(live)); else if (this.today() && this.teams.length) { this.force = true; s.addChron("event", T.creaks, [], 0); } else s.addChron("event", T.bath, [], 0); return; } if (this.today() && this.teams.length || s.hour() > 12 || !this.call()) { for (const x of s.living()) s.life.addJoy(x, 0.02); s.addChron("festival", T.ducks, [], 0); } }
  view(): RaftView | undefined {
    if (!this.n && this.day === undefined) return undefined; const s = this.s, on = this.today() && this.teams.length > 0, doy = s.dayAbs() % 360, done = this.year === Math.floor(s.dayAbs() / 360);
    return { n: this.n, ...(on ? { y0: this.y0, y1: this.y1, teams: this.teams.map((t) => ({ name: this.label(t), k: t.name, crew: this.crew(t).length, p: Math.round(this.place(t) * 1000) / 1000, v: Math.round(t.v / RAFT.length * 1e5) / 1e5, ...(t.out ? { out: true as const } : {}) })) } : {}), ...(on && this.start !== undefined ? { on: true as const, from: this.start % 1440 } : {}), ...(!on && !done && doy < RAFT.from ? { next: RAFT.from - doy } : {}), ...(this.best ? { best: this.best } : {}), ...(this.wrecks ? { wrecks: this.wrecks } : {}), ...(this.rope ? { rope: true as const } : {}) };
  }
}
