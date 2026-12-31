// [Soapbox race] Downhill, with a crate (server/seifenkiste.ts, class Seifenkiste, sim.seifenkiste).
//  • Once every spring (55 people): in the morning three or four children build carts out of crates and old wheels, in the afternoon they race down the
//    steepest street, and the whole village stands along it.
//  • Hardship, gate "brakes" (reife.ts): a cart has no brakes and ends in somebody's kitchen garden. The council may have every cart tested.
//    God mode: `runaway_cart` and `cart_race`.
import type { CartView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import { alive } from "./amt.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/seifenkiste.ts";

export const KISTE = { people: 55, from: 40, to: 86, build: [8.5, 13] as const, board: 14.4, start: 15, length: 26, min: 8, max: 18, prize: 6, bad: 0.5, safe: 0.1, price: 25, watch: 0.45, reach: 24, age: [7, 15] as const };
/** `inside` of a child in a cart */ export const IN_CART = "@kart";
interface Cart { id: string; name: number; v: number; /** leaves the street after this share of the way */ off?: number; out?: { x: number; y: number } }
export interface KisteSave { v: 1; day?: number; year: number; n: number; crashes: number; carts: Cart[]; path: [number, number][]; start?: number; best?: string; test?: boolean; won: number }

export class Seifenkiste {
  /** the day of the race */ day?: number; private year = -1; n = 0; crashes = 0; carts: Cart[] = []; path: [number, number][] = []; /** the minute of the start */ start?: number; best?: string; test = false; private won = -1; private force = false; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 919 + 61 + Math.floor(this.s.T)); }
  save(): KisteSave { return { v: 1, day: this.day, year: this.year, n: this.n, crashes: this.crashes, carts: this.carts, path: this.path, start: this.start, best: this.best, test: this.test, won: this.won }; }
  load(d?: KisteSave) { this.day = d?.day; this.year = d?.year ?? -1; this.n = d?.n ?? 0; this.crashes = d?.crashes ?? 0; this.carts = d?.carts ?? []; this.path = d?.path ?? []; this.start = d?.start; this.best = d?.best; this.test = d?.test ?? false; this.won = d?.won ?? -1; this.force = false; for (const a of this.s.agents.values()) if (a.inside === IN_CART) a.inside = undefined; this.reseed(); }
  private today() { return this.day === this.s.dayAbs(); }
  private label(c: Cart) { return T.carts[c.name % T.carts.length]!; }
  /** the longest and steepest way down a street without turning back; always to the lowest neighbour, and straight on where it is flat */
  street(): [number, number][] | undefined {
    const m = this.s.map, W = m.width, H = m.height, M = m.terrain, E = m.elevation, c = this.s.tiles.plaza[0]; if (!c) return undefined; const rail = new Set(this.s.tram.path.map((p) => p.y * W + p.x)); let best: number[] | undefined, v = -1;
    for (let y = Math.max(1, c.y - KISTE.reach); y < Math.min(H - 1, c.y + KISTE.reach); y++) for (let x = Math.max(1, c.x - KISTE.reach); x < Math.min(W - 1, c.x + KISTE.reach); x++) {
      const at = y * W + x; if (M[at] !== "road") continue; const P = [at], seen = new Set(P); let dir = 0, turns = 0;
      while (P.length < KISTE.max) { const q = P[P.length - 1]!, N = [1, -1, W, -W].filter((k) => (Math.abs(k) !== 1 || Math.floor((q + k) / W) === Math.floor(q / W)) /* not over the edge of the map */ && M[q + k] === "road" && !seen.has(q + k)); if (!N.length) break; const k = N.reduce((a, b) => (E[q + b]! - (b === dir ? 0.004 : 0) < E[q + a]! - (a === dir ? 0.004 : 0) ? b : a)); if (E[q + k]! > E[q]! + 0.03) break; if (dir && k !== dir) turns++; dir = k; P.push(q + k); seen.add(q + k); for (const j of [1, -1, W, -W]) if (j !== k) seen.add(q + j); }
      if (P.length < KISTE.min) continue; const w = (E[at]! - E[P[P.length - 1]!]!) * 30 + P.length * 0.5 - turns * 0.8 - P.filter((i) => rail.has(i)).length * 0.3 /* [Tram] */ - Math.hypot(x - c.x, y - c.y) * 0.08; if (w > v) { v = w; best = P; }
    }
    return best?.map((i) => [i % W, Math.floor(i / W)] as [number, number]);
  }

  daily() {
    this.register(); const s = this.s, d = s.dayAbs(), q = d % 360, y = Math.floor(d / 360); if (this.day !== undefined && this.day < d) this.clear(); if (this.day !== undefined || s.reife.people() < KISTE.people || this.year === y || q < KISTE.from || q > KISTE.to || s.festivalUntil > s.T || s.krank.quarantine || s.stormUntil > s.T) return; if (q < KISTE.to && !this.r.chance(0.12)) return; this.call();
  }
  private clear() { for (const a of this.s.living()) if (a.inside === IN_CART) a.inside = undefined; this.day = undefined; this.start = undefined; this.carts = []; }
  private call(): boolean {
    const s = this.s, r = this.r, P = this.street(), L = r.shuffle(s.living().filter((x) => s.age(x) >= KISTE.age[0] && s.age(x) < KISTE.age[1] && !s.entw.isVisitor(x) && !s.krank.of(x) && !x.inside?.startsWith("@"))), k = Math.min(4, L.length); this.year = Math.floor(s.dayAbs() / 360); if (!P || k < 3) return false;
    this.path = P; this.day = s.dayAbs(); this.start = undefined; const names = r.shuffle(T.carts.map((_, i) => i)); this.carts = L.slice(0, k).map((a, i) => ({ id: a.info.id, name: names[i]!, v: r.range(0.84, 1.16) })); s.addChron("festival", s.chronist.say("kiste_heute", T.today.map((f) => f(L[0]!.info.name, this.label(this.carts[0]!), k))), this.carts.map((c) => c.id).slice(0, 3), 0); return true;
  }
  private place(c: Cart) { return this.start === undefined ? 0 : clamp((this.s.T - this.start) * c.v / KISTE.length); }
  tick() {
    const s = this.s, r = this.r; if (!this.today()) return; const h = s.hour();
    if (!this.carts.length) { for (const a of s.living()) if (a.task?.kind === "kiste") { if (a.inside === IN_CART) a.task.until = s.T; else a.task = undefined; } return; }
    if (this.start === undefined) { if (h < KISTE.start || h < KISTE.start + 0.7 && this.carts.some((c) => alive(s, c.id) && alive(s, c.id)!.inside !== IN_CART)) return; this.carts = this.carts.filter((c) => alive(s, c.id)?.inside === IN_CART); /* nobody wins without being in the cart */ if (h > KISTE.start + 2 || this.carts.length < 2) { for (const c of this.carts) this.home(c); this.clear(); s.addChron("misc", T.off, [], 0); return; } this.start = s.T; const lv = this.force ? 1 : s.reife.level("brakes") * (this.test ? KISTE.safe : 1); if (lv > 0 && (this.force || r.chance(KISTE.bad * lv))) r.pick(this.carts).off = r.range(0.35, 0.8); this.force = false; return; }
    for (const c of this.carts) if (c.off !== undefined && !c.out && this.place(c) >= c.off) this.crash(c);
    const w = this.carts.filter((c) => !c.out && this.place(c) >= 1).sort((a, b) => b.v - a.v)[0]; if (w && this.won !== s.dayAbs()) this.win(w); if (this.carts.every((c) => c.out || this.place(c) >= 1)) { for (const c of this.carts) this.home(c); this.carts = this.carts.filter((c) => c.out); if (!this.carts.length || h > KISTE.start + 1.6) this.carts = []; }
  }
  private home(c: Cart) { const a = alive(this.s, c.id); if (a?.task?.kind === "kiste") a.task.until = this.s.T; }
  private win(c: Cart) { const s = this.s, a = alive(s, c.id), l = alive(s, this.carts.filter((x) => x !== c && !x.out).sort((p, q) => p.v - q.v)[0]?.id); this.n++; this.won = s.dayAbs(); this.best = this.label(c); if (!a) return; const p = Math.min(s.treasury, KISTE.prize); s.treasury -= p; a.coins += p; s.life.addJoy(a, 0.14); s.setEmotion(a, "joy", 0.9); for (const id of a.info.parents) { const q = alive(s, id); if (q) s.life.addJoy(q, 0.05); } for (const x of s.living()) if (x.task?.kind === "kistenschau") s.life.addJoy(x, 0.02); s.addChron("festival", s.chronist.say("kiste_sieg", T.won.map((f) => f(a.info.name, this.best!, l?.info.name ?? T.somebody))), [a.info.id, ...(l ? [l.info.id] : [])], 0); }
  // ------------------------------------------------------------ hardship
  /** off the street, into the beds beside the nearest house */
  private crash(c: Cart) {
    const s = this.s, m = s.map, a = alive(s, c.id), i = Math.min(this.path.length - 1, Math.round(this.place(c) * (this.path.length - 1))), [px, py] = this.path[i]!, L = s.neighbourTiles({ x: px, y: py }, 2).filter((p) => m.terrain[p.y * m.width + p.x] !== "road" && m.terrain[p.y * m.width + p.x] !== "plaza"), at = L.length ? this.r.pick(L) : { x: px, y: py }; c.out = { x: at.x, y: at.y }; this.crashes++;
    const H = s.buildings.filter((b) => b.kind === "house" && (b.residents ?? []).some((id) => s.agents.get(id)?.alive)).sort((p, q) => Math.hypot(p.x - at.x, p.y - at.y) - Math.hypot(q.x - at.x, q.y - at.y))[0], o = (H?.residents ?? []).map((id) => s.agents.get(id)).find((x) => x?.alive && s.age(x) >= 18 && x !== a);
    if (a) { s.setEmotion(a, "fear", 0.6); s.life.addJoy(a, -0.02); } if (a && o) { s.life.addJoy(o, -0.05); s.setEmotion(o, "anger", 0.5); s.setRel(o, a, (o.rel[a.info.id] ?? 0) - 0.12); } this.home(c);
    s.addChron("event", s.chronist.say("kiste_garten", T.crash.map((f) => f(a?.info.name ?? T.somebody, this.label(c), o?.info.name ?? T.somebody))), [...(a ? [a.info.id] : []), ...(o ? [o.info.id] : [])], 0); if (!this.test && !s.drama.hasMotion("kiste_bremse")) s.drama.motion({ kind: "ext", ext: "kiste_bremse", prio: 3 });
  }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.kiste_bremse = { text: () => T.motion(KISTE.price), lean: (a) => a.info.conscience * 0.4 + a.info.temperament.anxiety * 0.4 - a.info.temperament.curiosity * 0.2 + (s.treasury > 80 ? 0.1 : -0.3) - 0.05, apply: (_q, pass) => { if (!pass || s.treasury < KISTE.price) return T.motionNo; s.treasury -= KISTE.price; this.test = true; return T.motionYes; } };
  }
  /** sim.decide, before school and work: the drivers build and race, the others stand along the street */
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, h = s.hour(); if (!this.today() || !this.carts.length || s.stormUntil > s.T || !this.path.length) return false; const { outside } = s.taskHelpers(a), c = this.carts.find((q) => q.id === a.info.id), top = { x: this.path[0]![0], y: this.path[0]![1] };
    if (c) {
      if (c.out || this.start !== undefined) return false; const L = s.neighbourTiles(top, 2); if (!L.length) return false;
      if (h >= KISTE.build[0] && h < KISTE.build[1]) { s.assign(a, outside(L, "working", Math.min(r.range(50, 100), (KISTE.board - h) * 60), T.buildWalk, r.pick(T.build), { kind: "kistenbau", carryDo: "tools" })); return true; }
      if (h >= KISTE.build[1] && h < KISTE.start + 0.6) { s.assign(a, { kind: "kiste", activity: "exploring", duration: 180, intentWalk: T.boardWalk, intentDo: r.pick(T.ride), dest: top, enter: IN_CART, noTalk: true, onDone: (x) => { if (x.inside === IN_CART) x.inside = undefined; } }); return true; } return false;
    }
    if (h < KISTE.start - 0.7 || h > KISTE.start + 0.8 || s.age(a) < 4 || s.krank.of(a) || !r.chance(KISTE.watch)) return false; const [x, y] = this.path[Math.floor(r.range(0.2, 0.98) * this.path.length)]!, L = s.neighbourTiles({ x, y }, 2).filter((p) => !this.path.some((q) => q[0] === p.x && q[1] === p.y)); if (!L.length || Math.hypot(x - a.x, y - a.y) > 40) return false;
    s.assign(a, outside(L, "idle", r.range(35, 60), T.watchWalk, r.pick(T.watch), { kind: "kistenschau", onDone: (z) => { s.life.addJoy(z, 0.03); z.needs.social = clamp(z.needs.social - 0.3); } })); return true;
  }
  god(ev: "runaway_cart" | "cart_race") { const s = this.s, live = this.today() && this.start !== undefined ? this.carts.filter((c) => !c.out) : []; if (ev === "runaway_cart") { if (live.length) this.crash(this.r.pick(live)); else if (this.today() && this.carts.length) { this.force = true; s.addChron("event", T.squeaks, [], 0); } else s.addChron("event", T.pram, [], 0); return; } if (this.today() && this.carts.length || s.hour() > 12.5 || !this.call()) { for (const x of s.living()) s.life.addJoy(x, 0.02); s.addChron("festival", T.wheelbarrow, [], 0); } }
  view(): CartView | undefined {
    if (!this.n && this.day === undefined) return undefined; const s = this.s, on = this.today() && this.carts.length > 0, q = s.dayAbs() % 360, done = this.year === Math.floor(s.dayAbs() / 360);
    return { n: this.n, ...(on ? { path: this.path, carts: this.carts.map((c) => ({ id: c.id, name: this.label(c), k: c.name, p: Math.round(this.place(c) * 1000) / 1000, v: Math.round(c.v / KISTE.length * 1e5) / 1e5, ...(alive(s, c.id)?.inside === IN_CART ? { in: true as const } : {}), ...(c.out ? { out: c.out } : {}) })) } : {}), ...(on && this.start !== undefined ? { on: true as const, from: this.start % 1440 } : {}), ...(!on && !done && q < KISTE.from ? { next: KISTE.from - q } : {}), ...(this.best ? { best: this.best } : {}), ...(this.crashes ? { crashes: this.crashes } : {}), ...(this.test ? { test: true as const } : {}) };
  }
}
