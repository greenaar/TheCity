// [Little zoo] What the circus left behind (server/zoo.ts, class Zoo, sim.zoo).
//  • Project `zoo` (80 people, after a visit of the circus): an old bear and a parrot move in. After every further visit another animal stays, in spring there
//    are young ones. A keeper feeds them at eleven and at four, and half the village comes to watch. The animals eat; visitors leave coins.
//  • Hardship, gate "zoo" (reife.ts): at night a gate is open and somebody with fur or feathers takes a walk through the village. The council may pay for good
//    locks. God mode: `zoo_escape` and `zoo_birth`. The animals are drawn by the client; they are not villagers.
import type { ZooAnimal, ZooView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { Rng } from "./rng.ts";
import { T } from "./text/zoo.ts";

export const ZOO = { most: 9, eat: 0.35, feed: [11, 16] as const, price: 1, seats: 24, young: 0.03, grown: 300, out: 0.012, pause: 40, cost: 70, safe: 0.25 };
type Kind = ZooAnimal["k"];
interface Beast { k: Kind; name: string; day: number; born?: boolean }
export interface ZooSave { v: 1; who?: string; L: Beast[]; circus: number; visits: number; births: number; out?: { i: number; day: number; x: number; y: number }; locks?: boolean; escapes: number; last: number }

export class Zoo {
  who?: string; L: Beast[] = []; visits = 0; births = 0; /** takes a walk through the village */ out?: ZooSave["out"]; locks = false; escapes = 0; private circus = 0; private last = -999; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 619 + 149 + Math.floor(this.s.T)); }
  save(): ZooSave { return { v: 1, who: this.who, L: this.L, circus: this.circus, visits: this.visits, births: this.births, out: this.out, locks: this.locks, escapes: this.escapes, last: this.last }; }
  load(d?: ZooSave) { this.who = d?.who; this.L = d?.L ?? []; this.circus = d?.circus ?? 0; this.visits = d?.visits ?? 0; this.births = d?.births ?? 0; this.out = d?.out; this.locks = d?.locks ?? false; this.escapes = d?.escapes ?? 0; this.last = d?.last ?? -999; this.reseed(); }
  house() { return this.s.buildings.find((b) => b.kind === "zoo" && b.construction === undefined); }
  /** entwicklung.ts: has the circus been here? */
  possible() { return this.s.zirkus.visits > 0 && !this.s.zirkus.show; }
  private ag(id?: string): Agent | undefined { const a = id ? this.s.agents.get(id) : undefined; return a?.alive ? a : undefined; }
  mods(): Partial<Record<Lever, number>>[] { return this.house() && this.L.length ? [{ laune: Math.min(0.008, this.L.length * 0.0012), lehre: 1.01 }] : []; }
  private add(k: Kind, born = false): Beast { const used = new Set(this.L.map((b) => b.name)), N = T.names[k].filter((n) => !used.has(n)), b: Beast = { k, name: this.r.pick(N.length ? N : T.names[k]), day: this.s.dayAbs(), ...(born ? { born: true } : {}) }; this.L.push(b); return b; }
  private young(b: Beast) { return !!b.born && this.s.dayAbs() - b.day < ZOO.grown; }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(), doy = d % 360; if (!this.house()) return; let a = this.ag(this.who); if (a && s.age(a) > 72) a = undefined;
    if (!a) { const L = s.living().filter((x) => s.age(x) >= 16 && s.age(x) < 62 && !s.entw.isVisitor(x) && !x.inside?.startsWith("@") && !["priest", "innkeeper", "healer", "teacher", "baker", "miller"].includes(x.info.job)); if (!L.length) return; a = r.weighted(L, (x) => 0.05 + (1 - x.info.temperament.anxiety) * 0.4 + x.info.conscience * 0.3 + (["shepherd", "hunter"].includes(x.info.job) ? 0.5 : 0) + (s.zirkus.stayed.includes(x.info.id) ? 1 : 0)); const was = this.who; this.who = a.info.id; s.life.addJoy(a, 0.1); if (was) s.addChron("event", T.heir(a.info.name), [a.info.id], 0); }
    if (!this.L.length) { const b = this.add("bear"), p = this.add("parrot"); this.circus = s.zirkus.visits; s.addChron("festival", T.first(a.info.name, b.name, p.name), [a.info.id], 0); }
    else if (s.zirkus.visits > this.circus && !s.zirkus.show) { this.circus = s.zirkus.visits; if (this.L.length < ZOO.most) { const have = (k: Kind) => this.L.filter((b) => b.k === k).length, k = (["monkey", "goat", "peacock", "tortoise"] as const).filter((x) => have(x) < 2).sort((x, y) => have(x) - have(y))[0]; if (k) { const b = this.add(k); s.addChron("arrival", s.chronist.say("zoo_new", T.arrives.map((f) => f(b.name, T.kind[k]))), [a.info.id], 0); } } }
    for (const g of ["gemuese", "obst", "korn"] as const) if (s.economy.has(g, this.L.length * ZOO.eat * 3)) { s.economy.take(g, this.L.length * ZOO.eat); break; }
    a.coins += 0.5; const o = this.out; if (o && o.day < d) this.caught(a); if (doy >= 20 && doy < 85 && this.L.length < ZOO.most && r.chance(ZOO.young)) this.birth(a);
    const lv = s.reife.level("zoo") * (this.locks ? ZOO.safe : 1); if (lv > 0 && !this.out && d - this.last > ZOO.pause && r.chance(ZOO.out * lv)) this.escape();
  }
  private birth(a?: Agent): boolean { const s = this.s, K = (["goat", "monkey", "peacock", "bear"] as const).filter((k) => this.L.some((b) => b.k === k && !this.young(b))), k = K.length ? this.r.pick(K) : undefined; if (!k || this.L.length >= ZOO.most + 2) return false; const b = this.add(k, true); this.births++; for (const x of s.living()) s.life.addJoy(x, s.age(x) < 14 ? 0.05 : 0.015); s.addChron("festival", s.chronist.say("zoo_born", T.born.map((f) => f(b.name, T.kind[k]))), a ? [a.info.id] : [], 0); return true; }
  // ------------------------------------------------------------ hardship
  private escape() { const s = this.s, r = this.r, i = r.int(0, this.L.length - 1), b = this.L[i]!, c = s.tiles.plaza[0] ?? { x: 26, y: 22 }, P = s.neighbourTiles(c, 5).filter((p) => !s.blocked[p.y * s.map.width + p.x]), p = P.length ? r.pick(P) : c; this.last = s.dayAbs(); this.escapes++; this.out = { i, day: s.dayAbs(), x: p.x, y: p.y }; for (const x of s.living()) if (r.chance(0.35)) s.setEmotion(x, b.k === "bear" ? "fear" : "curious", 0.6); const L = s.living().filter((x) => s.age(x) >= 14 && !s.entw.isVisitor(x)), w = L.length ? r.pick(L) : undefined; s.addChron("event", s.chronist.say(b.k === "bear" ? "zoo_bear" : "zoo_out", (b.k === "bear" ? T.bearOut : T.escape).map((f) => f(b.name, T.kind[b.k], w?.info.name ?? "?"))), w ? [w.info.id] : [], 0); if (!this.locks && !s.drama.hasMotion("zoo_schloss")) s.drama.motion({ kind: "ext", ext: "zoo_schloss", prio: 4 }); }
  private caught(a: Agent) { const s = this.s, b = this.L[this.out!.i]; this.out = undefined; if (!b) return; s.drama.addRep(a, 0.03); s.story("zoo_zurueck", 10, "event", s.chronist.say("zoo_back", T.back.map((f) => f(b.name, a.info.name))), [a.info.id], 0); }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.zoo_schloss = { text: () => T.motion(ZOO.cost), lean: (a) => a.info.temperament.anxiety * 0.6 + a.info.conscience * 0.2 + (a.info.id === this.who ? 0.3 : 0) + (s.treasury > 220 ? 0.05 : -0.4) - 0.1, apply: (_q, pass) => { if (!pass || s.treasury < ZOO.cost) return T.motionNo; s.treasury -= ZOO.cost; this.locks = true; return T.motionYes; } };
  }
  private feeding() { const h = this.s.hour(); return ZOO.feed.some((f) => h >= f - 0.3 && h < f + 0.7); }
  /** sim.decide, free time: the keeper with the bucket, everybody else at the fence */
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, b = this.house(), h = s.hour(); if (!b || !this.L.length || h < 9 || h >= 18.5 || s.age(a) < 3 || s.entw.isVisitor(a) || s.krank.of(a) || s.stormUntil > s.T) return false; const me = a.info.id === this.who, now = this.feeding(); if (!r.chance(me ? (now ? 0.95 : 0.4) : (s.age(a) < 14 ? 0.12 : 0.015) * (now ? 3 : 1) * (s.season() === "winter" ? 0.4 : 1))) return false; if (!me && s.living().filter((x) => x.task?.kind === "zoo").length >= ZOO.seats) return false;
    const { outside } = s.taskHelpers(a), E = s.neighbourTiles({ x: b.x + Math.floor(b.w / 2), y: b.y + Math.floor(b.h / 2) }, 3).filter((p) => !(p.x >= b.x && p.x < b.x + b.w && p.y >= b.y && p.y < b.y + b.h)); const q = r.pick(this.L); s.assign(a, outside(E, me ? "working" : "idle", r.range(25, 55), T.walk, me ? r.pick(T.keep)(q.name) : r.pick(T.look[q.k])(q.name), { kind: me ? "zoopflege" : "zoo", onDone: (x) => { if (me) return; this.visits++; s.life.addJoy(x, s.age(x) < 14 ? 0.025 : 0.012); x.needs.curiosity = Math.max(0, x.needs.curiosity - 0.35); if (s.age(x) >= 14 && x.coins > 5) { x.coins -= ZOO.price; s.treasury += ZOO.price; } } })); return true;
  }
  god(ev: "zoo_escape" | "zoo_birth") { const s = this.s; if (ev === "zoo_escape") { if (this.house() && this.L.length && !this.out) this.escape(); else s.addChron("event", T.hen, [], 0); return; } s.treasury += 25; if (!this.house() || !this.birth(this.ag(this.who))) { for (const x of s.living()) s.life.addJoy(x, 0.03); s.addChron("festival", T.kittens, [], 0); } }
  notes(a: Agent): string[] { return a.info.id === this.who ? [T.note(this.L.length)] : []; }
  view(): ZooView | undefined { if (!this.house()) return undefined; const a = this.ag(this.who), o = this.out, b = o && this.L[o.i]; return { ...(a ? { who: a.info.name } : {}), list: this.L.map((x, i) => ({ k: x.k, name: x.name, ...(this.young(x) ? { young: true as const } : {}), ...(o?.i === i ? { gone: true as const } : {}) })), visits: this.visits, ...(this.feeding() ? { feed: true as const } : {}), ...(o && b ? { out: { k: b.k, name: b.name, x: o.x, y: o.y } } : {}), ...(this.births ? { births: this.births } : {}), ...(this.locks ? { locks: true as const } : {}), ...(this.escapes ? { escapes: this.escapes } : {}) }; }
}
