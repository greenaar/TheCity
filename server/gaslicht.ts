// [Gas light] Gas lamps and the balloon (server/gaslicht.ts, class Gaslicht, sim.gaslicht).
//  • Project `gaswerk` (140 people, an engine house): charcoal and wood become gas, and pipes grow through the streets, a few lamps a day. The nights get
//    brighter and safer, and people stay out longer.
//  • With gas to spare a balloon is sewn. It rises on fine days, and those on board see land nobody has walked on yet (land.ts `spy`).
//  • Hardship, gate "gas" (reife.ts): a leak, or the balloon is blown away and its crew walks home. The council may appoint an inspector. God mode:
//    `gas_leak` and `balloon_day`.
import type { GasView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { AWAY } from "./pferde.ts";
import { Rng } from "./rng.ts";
import { T } from "./text/gaslicht.ts";

export const GAS = { lamps: 60, day: 2, eat: 0.35, night: 0.88, balloon: 40, every: [14, 26] as const, from: 13, to: 17, sight: 7, reach: 70, leak: 0.005, blown: 0.12, pause: 50, back: [2, 4] as const, repair: [5, 12] as const, cost: 80, safe: 0.25 };
export interface GaslichtSave { v: 1; who?: string; since: number; lamps: number; silk?: boolean; next: number; flight?: { day: number; crew: string[]; back?: number }; flights: number; seen: number; leaks: number; blown: number; shut: number; cold?: boolean; watch?: boolean; last: number }

export class Gaslicht {
  who?: string; /** lamps that burn */ lamps = 0; /** the balloon is ready */ silk = false; /** a flight today, or a crew on its way home (back) */ flight?: { day: number; crew: string[]; back?: number }; flights = 0; /** tiles seen from above */ seen = 0; leaks = 0; blown = 0; shut = 0; cold = false; watch = false; private since = 0; private next = 0; private last = -999; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 547 + 83 + Math.floor(this.s.T)); }
  save(): GaslichtSave { return { v: 1, who: this.who, since: this.since, lamps: this.lamps, silk: this.silk, next: this.next, flight: this.flight, flights: this.flights, seen: this.seen, leaks: this.leaks, blown: this.blown, shut: this.shut, cold: this.cold, watch: this.watch, last: this.last }; }
  load(d?: GaslichtSave) { this.who = d?.who; this.since = d?.since ?? 0; this.lamps = d?.lamps ?? 0; this.silk = d?.silk ?? false; this.next = d?.next ?? 0; this.flight = d?.flight; this.flights = d?.flights ?? 0; this.seen = d?.seen ?? 0; this.leaks = d?.leaks ?? 0; this.blown = d?.blown ?? 0; this.shut = d?.shut ?? 0; this.cold = d?.cold ?? false; this.watch = d?.watch ?? false; this.last = d?.last ?? -999; this.reseed(); }
  house() { return this.s.buildings.find((b) => b.kind === "gaswerk" && b.construction === undefined); }
  private ag(id?: string): Agent | undefined { const a = id ? this.s.agents.get(id) : undefined; return a?.alive ? a : undefined; }
  runs() { return !!this.house() && !!this.who && !this.cold && this.shut <= this.s.dayAbs(); }
  aboard(id: string) { return !!this.flight?.crew.includes(id); }
  mods(): Partial<Record<Lever, number>>[] { if (!this.runs()) return []; const k = Math.min(1, this.lamps / 40); return [{ nacht: 1 - (1 - GAS.night) * k, laune: 0.003 * k }]; }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(), f = this.flight; if (f && d >= (f.back ?? f.day + 1)) this.land(f); if (!this.house()) return; let a = this.ag(this.who); if (a && s.age(a) > 70) a = undefined;
    if (!a) { const L = s.living().filter((x) => s.age(x) >= 18 && s.age(x) < 60 && !s.entw.isVisitor(x) && !x.inside?.startsWith("@") && !["priest", "monk", "innkeeper", "healer", "teacher", "miner"].includes(x.info.job) && x.info.id !== s.maschine.who && x.info.id !== s.eisenbahn.who); if (!L.length) return; a = r.weighted(L, (x) => 0.05 + x.info.temperament.curiosity * 0.4 + x.info.conscience * 0.3 + (["smith", "glassmaker", "charcoaler"].includes(x.info.job) ? 0.4 : 0)); const was = this.who; this.who = a.info.id; s.life.addJoy(a, 0.08); if (!was) this.since = d; s.addChron("event", (was ? T.heir : T.first)(a.info.name), [a.info.id], 0); }
    if (this.shut && d >= this.shut) { this.shut = 0; s.addChron("event", T.mended(a.info.name), [a.info.id], 0); } if (this.shut > d) return;
    const was = this.cold; this.cold = !(s.economy.has("holzkohle", 3) && s.economy.take("holzkohle", GAS.eat)); if (this.cold !== was) { s.entw.forget(); s.story("gas_kohle", 25, "event", this.cold ? T.cold : T.warm, [], 0); } if (this.cold) return;
    if (this.lamps < GAS.lamps) { const n = this.lamps; this.lamps = Math.min(GAS.lamps, n + GAS.day); if (n < 30 && this.lamps >= 30) s.addChron("event", T.half, [], 0); if (this.lamps === GAS.lamps) s.addChron("festival", T.all, [a.info.id], 0); }
    if (!this.silk && d - this.since >= GAS.balloon) { this.silk = true; this.next = d + 2; s.addChron("event", T.silk(a.info.name), [a.info.id], 0); }
    if (this.silk && !this.flight && d >= this.next && s.season() !== "winter" && s.wetterwarte.sky(d) === "calm" && s.stormUntil <= s.T && !s.krank.quarantine) this.start(a);
    const lv = s.reife.level("gas") * (this.watch ? GAS.safe : 1); if (lv > 0 && d - this.last > GAS.pause && r.chance(GAS.leak * lv)) this.leak(a);
  }
  private start(a: Agent) {
    const s = this.s, r = this.r, d = s.dayAbs(), L = s.living().filter((x) => x !== a && x.info.id !== s.eisenbahn.who && s.age(x) >= 16 && s.age(x) < 60 && !s.entw.isVisitor(x) && !x.inside?.startsWith("@") && !s.jugend.isAway(x) && !s.krank.of(x) && !s.heiler.hurts[x.info.id] && !["priest", "innkeeper", "healer", "baker"].includes(x.info.job) && !s.living().some((k) => s.age(k) < 4 && k.info.parents.includes(x.info.id))), C: Agent[] = [];
    while (C.length < 2 && L.length) { const x = r.weighted(L, (q) => 0.03 + q.info.temperament.curiosity ** 2 * (1.2 - q.info.temperament.anxiety) + (q.info.job === "explorer" ? 0.8 : 0)); L.splice(L.indexOf(x), 1); C.push(x); } if (!C.length) return; this.flight = { day: d, crew: C.map((x) => x.info.id) }; this.next = d + r.int(...GAS.every); s.story("ballon_start", 20, "festival", r.pick(T.start)(C.map((x) => s.first(x)).join(" & ")), this.flight.crew, 0);
  }
  /** in the air right now */
  flies() { const s = this.s, f = this.flight, h = s.hour(); return !!f && f.back === undefined && f.day === s.dayAbs() && h >= GAS.from && h < GAS.to; }
  /** sim.decide, first of all: whoever stands in the basket is away */
  preDecide(a: Agent): boolean {
    const s = this.s, f = this.flight; if (!f?.crew.includes(a.info.id)) return false; const h = s.hour(), up = a.inside === AWAY; if (f.back === undefined && !up && (f.day !== s.dayAbs() || h < GAS.from - 1 || h >= GAS.to - 0.5)) return false; if (f.back === undefined && up && h >= GAS.to) { this.land(f); return false; } if (f.back !== undefined && !up) return false;
    const p = s.tiles.plaza[0] ?? { x: Math.floor(a.x), y: Math.floor(a.y) }; s.assign(a, { kind: "ballon", activity: up ? "exploring" : "walking", duration: up ? Math.max(5, f.back === undefined ? (GAS.to - h) * 60 : 240) : 5, intentWalk: T.basketWalk, intentDo: f.back === undefined ? T.above : T.home, dest: p, enter: AWAY, noTalk: true }); return true;
  }
  /** the wind carries them to the edge of the known land, in one of the directions where there is still something to see */
  private look(p: { x: number; y: number }, by: Agent, sight: number): number {
    const s = this.s, W = s.map.width, H = s.map.height, a0 = this.r.range(0, Math.PI * 2), O: { q: number; k: number }[] = []; for (let j = 0; j < 16; j++) { const q = a0 + j * Math.PI / 8; for (let k = 6; k <= GAS.reach; k++) { const x = Math.floor(p.x + Math.cos(q) * k), y = Math.floor(p.y + Math.sin(q) * k); if (x < 0 || y < 0 || x >= W || y >= H) break; if (!s.land.isKnown(y * W + x)) { O.push({ q, k }); break; } } }
    if (!O.length) return 0; const o = this.r.pick(O); let n = 0; for (const k of [o.k, o.k + 5]) n += s.land.spy(p.x + Math.cos(o.q) * k, p.y + Math.sin(o.q) * k, sight, by); return n;
  }
  private land(f: { day: number; crew: string[]; back?: number }) {
    const s = this.s, r = this.r, d = s.dayAbs(), C = f.crew.map((id) => this.ag(id)).filter((a): a is Agent => !!a), up = C.filter((a) => a.inside === AWAY), lv = s.reife.level("gas") * (this.watch ? GAS.safe : 1); if (f.back === undefined && up.length && lv > 0 && d - this.last > GAS.pause && r.chance(GAS.blown * lv)) { this.away(f, up); return; }
    this.flight = undefined; const p = s.tiles.plaza[0] ?? { x: 26, y: 22 }; for (const a of up) { a.inside = undefined; a.x = p.x + 0.5; a.y = p.y + 0.5; a.task = undefined; a.needs.hunger = Math.min(a.needs.hunger, 0.6); a.needs.curiosity = Math.max(0, a.needs.curiosity - 0.7); s.life.addJoy(a, 0.12); s.setEmotion(a, "joy", 0.9); s.remember(a, T.mem); } if (!up.length) return; this.flights++; if (f.back !== undefined) { s.addChron("event", T.walked(up.map((a) => s.first(a)).join(" & ")), up.map((a) => a.info.id), 0); return; }
    const n = this.look(p, up[0]!, GAS.sight); this.seen += n; s.story("ballon_zurueck", 15, "event", n > 12 ? r.pick(T.found)(s.first(up[0]!), n) : r.pick(T.landed)(s.first(up[0]!)), up.map((a) => a.info.id), 0);
  }
  // ------------------------------------------------------------ hardship
  private away(f: { day: number; crew: string[]; back?: number }, up: Agent[]) { const s = this.s, d = s.dayAbs(); this.last = d; this.blown++; f.back = d + this.r.int(...GAS.back); s.treasury = Math.max(0, s.treasury - 25); for (const a of up) for (const x of s.friendsOf(a, 4)) s.setEmotion(x, "fear", 0.7); s.addChron("event", this.r.pick(T.blown)(up.map((a) => s.first(a)).join(" & ")), up.map((a) => a.info.id), 0); this.ask(); }
  private leak(a: Agent) { const s = this.s, r = this.r, d = s.dayAbs(); this.last = d; this.leaks++; this.shut = d + r.int(...GAS.repair); s.entw.forget(); this.lamps = Math.max(0, this.lamps - 10); s.treasury = Math.max(0, s.treasury - 30); const hit = r.chance(0.4) && s.heiler.hurt(a, "cut"); for (const x of s.living()) if (r.chance(0.3)) s.setEmotion(x, "fear", 0.5); s.addChron("event", r.pick(T.leak)(a.info.name, hit), [a.info.id], 0); this.ask(); }
  private ask() { const s = this.s; if (!this.watch && !s.drama.hasMotion("gas_pruefer")) s.drama.motion({ kind: "ext", ext: "gas_pruefer", prio: 5 }); }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.gas_pruefer = { text: () => T.motion(GAS.cost), lean: (a) => a.info.temperament.anxiety * 0.6 + a.info.conscience * 0.2 + (s.treasury > 250 ? 0.1 : -0.3), apply: (_q, pass) => { if (!pass || s.treasury < GAS.cost) return T.motionNo; s.treasury -= GAS.cost; this.watch = true; return T.motionYes; } };
  }
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, b = this.house(), h = s.hour(), g = s.age(a), me = this.who === a.info.id; if (!b || g < 5 || s.entw.isVisitor(a) || s.stormUntil > s.T || s.krank.of(a)) return false; const { outside, inside } = s.taskHelpers(a);
    if (this.flies() && r.chance(g < 14 ? 0.35 : 0.12)) { s.assign(a, outside(s.tiles.plaza, "idle", r.range(25, 60), T.watchWalk, r.pick(T.watch), { kind: "ballonschau", onDone: (x) => { s.life.addJoy(x, 0.012); x.needs.curiosity = Math.max(0, x.needs.curiosity - 0.2); } })); return true; }
    if (!this.runs() || h < 8) return false; if (me && r.chance(0.3)) { s.assign(a, inside(b, "working", r.range(50, 90), T.walk, r.pick(T.do), { kind: "gaswerk" })); return true; }
    if (h >= 19 && h < 22 && this.lamps >= 20 && s.season() !== "winter" && g >= 14 && r.chance(0.03)) { s.assign(a, outside(s.tiles.plaza, "idle", r.range(25, 55), T.strollWalk, r.pick(T.stroll), { kind: "laternenbummel", onDone: (x) => { s.life.addJoy(x, 0.01); x.needs.social = Math.max(0, x.needs.social - 0.2); } })); return true; } return false;
  }
  god(ev: "gas_leak" | "balloon_day") {
    const s = this.s, r = this.r, a = this.ag(this.who); if (ev === "gas_leak") { if (a && this.house()) this.leak(a); else s.addChron("event", T.stove, [], 0); return; }
    const L = s.living().filter((x) => s.age(x) >= 16 && !s.entw.isVisitor(x) && !x.inside?.startsWith("@")), x = L.length ? r.pick(L) : undefined, p = s.tiles.plaza[0]; const n = x && p ? this.look(p, x, 5) : 0; this.seen += n; if (this.house()) { this.silk = true; this.next = s.dayAbs(); this.lamps = Math.min(GAS.lamps, this.lamps + 20); } for (const y of s.living()) s.life.addJoy(y, 0.03); s.addChron("festival", T.day(x?.info.name ?? "?", n), x ? [x.info.id] : [], 0);
  }
  notes(a: Agent): string[] { return this.who === a.info.id ? [T.note(this.lamps)] : this.aboard(a.info.id) ? [T.noteFly] : []; }
  view(): GasView | undefined { if (!this.house()) return undefined; const d = this.s.dayAbs(), a = this.ag(this.who), f = this.flight; return { ...(a ? { who: a.info.name } : {}), lamps: this.lamps, most: GAS.lamps, flights: this.flights, seen: this.seen, ...(this.runs() ? { on: true as const } : {}), ...(this.cold ? { cold: true as const } : {}), ...(this.shut > d ? { shut: this.shut - d } : {}), ...(this.silk ? { silk: true as const, next: Math.max(0, this.next - d) } : {}), ...(this.flies() ? { up: f!.crew.map((id) => this.ag(id)?.info.name ?? "?") } : {}), ...(f?.back !== undefined ? { lost: Math.max(0, f.back - d) } : {}), ...(this.watch ? { watch: true as const } : {}), ...(this.leaks ? { leaks: this.leaks } : {}), ...(this.blown ? { blown: this.blown } : {}) }; }
}
