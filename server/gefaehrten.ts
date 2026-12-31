// [Companions] Dogs and cats with names (server/gefaehrten.ts, class Gefaehrten, sim.gefaehrten).
//  • Every dog and cat belongs to somebody. Hunters, farmers and shepherds keep dogs, other houses cats. They have young, grow old and are mourned.
//  • Dogs help hunting and scare burglars away; cats keep mice off the stores. Whoever is lonely is less so. In the evening the dog is walked.
//  • When an owner dies the household keeps the animal, otherwise it waits at the door until somebody takes it in.
//  • Hardship, gate "rabid" (reife.ts): a dog bitten by a fox falls ill and bites, another kills sheep. The council may order leads.
import type { CompanionView, PetKind } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { Rng } from "./rng.ts";
import { T } from "./text/gefaehrten.ts";

export const PETS = { per: { dog: 10, cat: 8 } as Record<PetKind, number>, start: { dog: 5, cat: 6 } as Record<PetKind, number>, young: 0.008, litter: [2, 4] as const, life: [6 * 360, 10 * 360] as const, grown: 150, bite: 0.0035, sheep: 0.0035, pause: 60, lead: 240, wait: 12, guard: 0.5 };
export interface Pet { id: string; k: PetKind; name: string; owner?: string; home: string; born: number; end: number; coat: number; /** ill until this day */ ill?: number; /** its owner is dead: waiting since this day */ waits?: number }
export interface GefaehrtenSave { v: 1; pets: Pet[]; n: number; born: number; died: number; bites: number; sheep: number; last: number; lead: number; begun: boolean }
const DOGGY = ["hunter", "shepherd", "farmer", "watchman", "woodcutter", "forester"];

export class Gefaehrten {
  pets: Pet[] = []; born = 0; died = 0; bites = 0; sheep = 0; /** leads until this day */ lead = 0; private n = 0; private last = -999; private begun = false; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 359 + 7 + Math.floor(this.s.T)); }
  save(): GefaehrtenSave { return { v: 1, pets: this.pets, n: this.n, born: this.born, died: this.died, bites: this.bites, sheep: this.sheep, last: this.last, lead: this.lead, begun: this.begun }; }
  load(d?: GefaehrtenSave) { this.pets = d?.pets ?? []; this.n = d?.n ?? 0; this.born = d?.born ?? 0; this.died = d?.died ?? 0; this.bites = d?.bites ?? 0; this.sheep = d?.sheep ?? 0; this.last = d?.last ?? -999; this.lead = d?.lead ?? 0; this.begun = d?.begun ?? false; this.reseed(); }
  private ag(id?: string): Agent | undefined { const a = id ? this.s.agents.get(id) : undefined; return a?.alive ? a : undefined; }
  of(k: PetKind) { return this.pets.filter((p) => p.k === k); }
  petOf(a: Agent) { return this.pets.find((p) => p.owner === a.info.id); }
  /** nacht.ts: does a dog live in this house? */
  guards(home: string) { return this.pets.some((p) => p.k === "dog" && p.home === home && !p.ill && this.s.dayAbs() - p.born > PETS.grown); }
  mods(): Partial<Record<Lever, number>>[] { return this.pets.length ? [{ verderb: 1 - Math.min(6, this.of("cat").length) * 0.006, jagd: 1 + Math.min(6, this.of("dog").length) * 0.008, nacht: 1 - Math.min(6, this.of("dog").length) * 0.01 }] : []; }

  private give(k: PetKind, a: Agent, age: number): Pet {
    const used = new Set(this.pets.map((p) => p.name)), free = T.names[k].filter((x) => !used.has(x)), d = this.s.dayAbs(), p: Pet = { id: `p${++this.n}`, k, name: this.r.pick(free.length ? free : T.names[k]), owner: a.info.id, home: a.info.homeId, born: d - age, end: d - age + this.r.int(...PETS.life), coat: this.r.int(0, 5) }; if (p.end < d + 60) p.end = d + this.r.int(60, 400); this.pets.push(p); return p;
  }
  /** who would like one: houses without an animal; children beg */
  private wanting(k: PetKind) {
    const s = this.s, has = new Set(this.pets.map((p) => p.home)); return s.living().filter((a) => s.age(a) >= 7 && !s.entw.isVisitor(a) && !a.inside?.startsWith("@") && s.bById.get(a.info.homeId)?.kind === "house" && !has.has(a.info.homeId)).sort((p, q) => this.wish(q, k) - this.wish(p, k));
  }
  private wish(a: Agent, k: PetKind) { return (k === "dog" && DOGGY.includes(a.info.job) ? 0.8 : 0) + (a.info.job === "child" ? 0.5 : 0) + a.info.conscience * 0.3 + (1 - a.info.temperament.sociability) * 0.2 + (a.info.id.charCodeAt(a.info.id.length - 1) % 7) * 0.05; }
  private begin() { this.begun = true; for (const k of ["dog", "cat"] as const) for (let i = 0; i < PETS.start[k]; i++) { const a = this.wanting(k)[0]; if (a) this.give(k, a, this.r.int(100, 4 * 360)); } }

  daily() {
    this.register(); if (!this.begun) this.begin(); const s = this.s, r = this.r, d = s.dayAbs(), lv = s.reife.level("rabid");
    for (const p of [...this.pets]) {
      const a = this.ag(p.owner); if (a && !s.entw.isVisitor(a)) { p.home = a.info.homeId; delete p.waits; if (r.chance(0.1)) { s.life.addJoy(a, 0.004); a.needs.social = Math.max(0, a.needs.social - 0.08); } } else this.orphan(p, d);
      if (p.ill !== undefined && d >= p.ill) { this.gone(p, true); continue; } if (d >= p.end) this.gone(p, false);
    }
    for (const k of ["dog", "cat"] as const) this.young(k, d);
    if (lv > 0 && d - this.last > PETS.pause) { const D = this.of("dog").filter((p) => !p.ill && d - p.born > PETS.grown && this.ag(p.owner)), held = d < this.lead ? 0.2 : 1; if (D.length && r.chance(PETS.bite * lv * held * Math.min(2, D.length / 4))) this.rabid(r.pick(D)); else if (D.length && r.chance(PETS.sheep * lv * held * Math.min(2, D.length / 4))) this.worry(r.pick(D)); }
  }
  private young(k: PetKind, d: number) {
    const s = this.s, r = this.r, q = s.season(), G = this.of(k).filter((p) => d - p.born > 300 && !p.ill && this.ag(p.owner)), room = Math.floor(s.reife.people() / PETS.per[k]) - this.of(k).length; if (room <= 0 || q === "winter" || q === "autumn" && k === "cat") return;
    if (G.length < 2) { if (s.nachbarn.towns.length || s.reife.people() > 30) if (r.chance(0.01)) { const a = this.wanting(k)[0]; if (a) { const p = this.give(k, a, 60); s.story(`tier_zu:${k}`, 40, "misc", T.stray[k](a.info.name, p.name), [a.info.id], 0); } } return; }
    if (!r.chance(PETS.young * Math.min(4, G.length))) return; const m = r.pick(G), o = this.ag(m.owner)!, W = this.wanting(k).slice(0, Math.min(room, r.int(...PETS.litter))); if (!W.length) return; const N = W.map((a) => { const p = this.give(k, a, 0); s.life.addJoy(a, s.age(a) < 15 ? 0.08 : 0.03); s.setEmotion(a, "joy", 0.7); s.remember(a, T.gotMem[k](p.name)); s.setRel(a, o, (a.rel[o.info.id] ?? 0) + 0.06); return p; }); this.born += N.length;
    s.story(`tier_wurf:${k}`, 30, "misc", T.litter[k](m.name, o.info.name, N.map((p) => p.name).join(", ")), [o.info.id, ...W.map((a) => a.info.id)].slice(0, 4), 0);
  }
  private gone(p: Pet, ill: boolean) {
    const s = this.s, a = this.ag(p.owner), H = s.living().filter((x) => x.info.homeId === p.home); this.pets = this.pets.filter((x) => x !== p); this.died++;
    for (const x of H) { s.life.addJoy(x, x === a ? -0.06 : -0.02); s.setEmotion(x, "sadness", x === a ? 0.8 : 0.4); } if (!a) return; s.remember(a, T.lostMem(p.name));
    s.story(`tier_tod:${ill ? "krank" : p.k}`, 14, "misc", ill ? T.diedIll(p.name, a.info.name) : this.r.pick(T.died[p.k])(p.name, a.info.name, Math.max(1, Math.round((s.dayAbs() - p.born) / 360))), [a.info.id], 0);
  }
  /** the owner is gone: the household keeps it, or it waits at the door */
  private orphan(p: Pet, d: number) {
    const s = this.s, r = this.r, was = p.owner ? s.agents.get(p.owner) : undefined, kin = s.living().filter((a) => a.info.homeId === p.home && s.age(a) >= 7 && !s.entw.isVisitor(a))[0]; if (kin) { p.owner = kin.info.id; delete p.waits; return; }
    if (p.waits === undefined) { p.waits = d; if (was) s.story("tier_wartet", 30, "misc", T.waits[p.k](p.name, was.info.name), [], 0); return; } if (d - p.waits < PETS.wait) return;
    const a = [...this.wanting(p.k)].sort((x, y) => (y.rel[p.owner ?? ""] ?? 0) - (x.rel[p.owner ?? ""] ?? 0))[0]; if (!a) { if (d - p.waits > 90) { this.pets = this.pets.filter((x) => x !== p); s.story("tier_fort", 60, "misc", T.left(p.name), [], 0); } return; } p.owner = a.info.id; p.home = a.info.homeId; delete p.waits; s.life.addJoy(a, 0.05); s.drama.addRep(a, 0.02); s.story("tier_neu", 20, "misc", T.adopted(p.name, a.info.name, was?.info.name ?? ""), [a.info.id], 0); if (r.chance(0.5)) s.remember(a, T.adoptMem(p.name));
  }
  // ------------------------------------------------------------ hardship
  private rabid(p: Pet) {
    const s = this.s, r = this.r, d = s.dayAbs(), o = this.ag(p.owner); this.last = d; p.ill = d + r.int(4, 8); this.bites++; const V = s.living().filter((a) => a !== o && s.age(a) >= 5 && !a.inside?.startsWith("@") && !s.entw.isVisitor(a)), v = V.length ? r.pick(V) : undefined; if (!v) return; s.heiler.hurt(v, "cut"); s.setEmotion(v, "fear", 0.9); for (const a of s.living()) if (r.chance(0.3)) s.setEmotion(a, "fear", 0.4);
    if (o) { s.setRel(v, o, (v.rel[o.info.id] ?? 0) - 0.2); s.setEmotion(o, "sadness", 0.7); } s.addChron("conflict", T.bite(p.name, v.info.name, o?.info.name), [v.info.id, ...(o ? [o.info.id] : [])], 0); this.ask();
  }
  private worry(p: Pet) {
    const s = this.s, r = this.r, o = this.ag(p.owner), F = Object.entries(s.herde.of).filter(([, f]) => f.sheep > 3); this.last = s.dayAbs(); if (!F.length || !o) return; const [id, f] = r.pick(F), n = Math.min(r.int(1, 3), f.sheep - 2), b = s.bById.get(id), v = s.living().find((a) => a.workId === id && a !== o); f.sheep -= n; this.sheep += n; const pay = Math.min(o.coins, n * 6); o.coins -= pay; if (v) v.coins += pay;
    s.addChron("conflict", T.sheep(p.name, n, b?.name ?? "", o.info.name, Math.round(pay)), [o.info.id, ...(v ? [v.info.id] : [])], 0); if (v && r.chance(0.6)) s.drama.onDispute(v, o, 1, T.why); this.ask();
  }
  private ask() { const s = this.s; if (s.dayAbs() >= this.lead && !s.drama.hasMotion("tier_leine")) s.drama.motion({ kind: "ext", ext: "tier_leine", prio: 4 }); }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.tier_leine = { text: () => T.motion, lean: (a) => a.info.temperament.anxiety * 0.7 + (["shepherd", "farmer"].includes(a.info.job) ? 0.2 : 0) - (this.petOf(a)?.k === "dog" ? 0.6 : 0) - 0.15,
      apply: (_q, pass) => { if (!pass) { for (const p of this.of("dog")) { const a = this.ag(p.owner); if (a) s.life.addJoy(a, 0.02); } return T.motionNo; } this.lead = s.dayAbs() + PETS.lead; return T.motionYes; } };
  }
  /** sim.decide, free time: a round with the dog */
  freeTime(a: Agent): boolean {
    const s = this.s, h = s.hour(), p = this.petOf(a); if (!p || h > 21 || h < 6 || p.ill || !this.r.chance(p.k === "dog" ? 0.16 : 0.05)) return false; const { inside, outside, home } = s.taskHelpers(a);
    if (p.k === "cat") { s.assign(a, inside(home, "idle", this.r.range(20, 40), T.catWalk(p.name), this.r.pick(T.catDo)(p.name), { kind: "katze", onDone: (x) => s.life.addJoy(x, 0.004) })); return true; }
    const c = home.door, L = [...s.tiles.meadow, ...s.tiles.river].filter((q) => Math.abs(q.x - c.x) < 12 && Math.abs(q.y - c.y) < 12); s.assign(a, outside(L.length ? L : s.neighbourTiles(c, 3), "idle", this.r.range(30, 60), T.dogWalk(p.name), this.r.pick(T.dogDo)(p.name), { kind: "gassi", onDone: (x) => { s.life.addJoy(x, 0.006); x.needs.social = Math.max(0, x.needs.social - 0.1); } })); return true;
  }
  god(ev: "mad_dog" | "litter") {
    const s = this.s, d = s.dayAbs(); if (!this.begun) this.begin();
    if (ev === "mad_dog") { const D = this.of("dog").filter((p) => !p.ill), p = D.length ? this.r.pick(D) : undefined; if (p) this.rabid(p); else s.addChron("event", T.fox, [], 0); return; }
    for (const p of this.pets) if (p.ill !== undefined) { delete p.ill; p.end = Math.max(p.end, d + 300); } this.lead = 0; const k = this.of("dog").length <= this.of("cat").length ? "dog" as const : "cat" as const, W = this.wanting(k).slice(0, 4), N = W.map((a) => { const p = this.give(k, a, 0); s.life.addJoy(a, 0.08); s.setEmotion(a, "joy", 0.8); return p; }); this.born += N.length;
    for (const a of s.living()) if (s.age(a) < 15) s.life.addJoy(a, 0.05); s.addChron("festival", N.length ? T.godLitter[k](N.map((p) => p.name).join(", ")) : T.godNone, W.map((a) => a.info.id).slice(0, 4), 0);
  }
  notes(a: Agent): string[] { const p = this.petOf(a); return p ? [p.ill ? T.noteIll(p.name) : T.note[p.k](p.name)] : []; }
  view(): CompanionView {
    const d = this.s.dayAbs(); return { dogs: this.of("dog").length, cats: this.of("cat").length, born: this.born, bites: this.bites, sheep: this.sheep, ...(d < this.lead ? { lead: this.lead - d } : {}),
      list: this.pets.map((p) => ({ id: p.id, k: p.k, name: p.name, coat: p.coat, home: p.home, ...(this.ag(p.owner) ? { owner: p.owner!, by: this.ag(p.owner)!.info.name } : {}), ...(d - p.born < PETS.grown ? { young: true as const } : {}), ...(p.ill ? { ill: true as const } : {}) })) };
  }
}
