// [Moving pictures] The picture house (server/kino.ts, class Kino, sim.kino).
//  • Project `kino` (170 people, a photographer and the dynamo): somebody turns a crank, and the village sees itself. A film takes some days to shoot and runs for
//    three evenings. At the very first one a train comes towards the audience, and the audience leaves.
//  • Whoever is seen often becomes a star. The light needs current (strom.ts).
//  • Hardship, gate "film" (reife.ts): film burns faster than paper. The council may pay for a booth of iron. God mode: `film_fire` and `box_office_hit`.
import type { FilmView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { alive, choose } from "./amt.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/kino.ts";

export const KINO = { shoot: [3, 6] as const, nights: 3, rest: [2, 6] as const, from: 19.3, to: 21.6, seats: 36, price: 1.5, fire: 0.035, pause: 50, shut: [8, 14] as const, cost: 100, safe: 0.15, keep: 8 };
interface Film { title: string; hero?: string; from: number; since: number; art: number; saw: string[]; train?: boolean }
export interface KinoSave { v: 1; who?: string; film?: Film; list: { title: string; art: number }[]; n: number; seen: number; roles: Record<string, number>; next: number; shut: number; booth?: boolean; fires: number; last: number }

export class Kino {
  who?: string; film?: Film; list: KinoSave["list"] = []; n = 0; seen = 0; /** how often somebody was the hero */ private roles: Record<string, number> = {}; private next = 0; shut = 0; booth = false; fires = 0; private last = -999; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 653 + 179 + Math.floor(this.s.T)); }
  save(): KinoSave { return { v: 1, who: this.who, film: this.film, list: this.list, n: this.n, seen: this.seen, roles: this.roles, next: this.next, shut: this.shut, booth: this.booth, fires: this.fires, last: this.last }; }
  load(d?: KinoSave) { this.who = d?.who; this.film = d?.film; this.list = d?.list ?? []; this.n = d?.n ?? 0; this.seen = d?.seen ?? 0; this.roles = d?.roles ?? {}; this.next = d?.next ?? 0; this.shut = d?.shut ?? 0; this.booth = d?.booth ?? false; this.fires = d?.fires ?? 0; this.last = d?.last ?? -999; this.reseed(); }
  house() { return this.s.buildings.find((b) => b.kind === "kino" && b.construction === undefined); }
  /** entwicklung.ts: does anybody here know how to make pictures? */
  possible() { return !!alive(this.s, this.s.photo.who); }
  private night() { const f = this.film, d = this.s.dayAbs(); return f && d >= f.from && d < f.from + KINO.nights ? d - f.from + 1 : 0; }
  on() { const h = this.s.hour(); return !!this.house() && this.night() > 0 && this.shut <= this.s.dayAbs() && this.s.strom.runs() && h >= KINO.from && h < KINO.to; }
  mods(): Partial<Record<Lever, number>>[] { return this.house() && this.shut <= this.s.dayAbs() && this.n ? [{ laune: 0.004, zuzug: 1.03 }] : []; }
  private star(): Agent | undefined { const e = Object.entries(this.roles).filter(([id, n]) => n >= 2 && alive(this.s, id)).sort((a, b) => b[1] - a[1])[0]; return alive(this.s, e?.[0]); }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(); if (!this.house()) return; let a = alive(s, this.who); if (a && s.age(a) > 70) a = undefined;
    if (!a) { a = alive(s, s.photo.who) && !this.who && r.chance(0.5) ? alive(s, s.photo.who) : choose(s, r, (x) => x.info.temperament.curiosity ** 2 * 0.8, ["smith", "carpenter"]); if (!a) return; const was = this.who; this.who = a.info.id; this.next = d + 1; s.life.addJoy(a, 0.1); s.addChron("event", (was ? T.heir : T.first)(a.info.name), [a.info.id], 0); }
    if (this.shut && d >= this.shut) { this.shut = 0; this.next = d + 1; s.addChron("event", T.open, [a.info.id], 0); } if (this.shut) return; const f = this.film; if (!f) { if (d >= this.next && !s.krank.quarantine) this.shoot(a); return; } if (d >= f.from + KINO.nights) { this.over(f, a); return; }
    const lv = s.reife.level("film") * (this.booth ? KINO.safe : 1); if (d > f.from && lv > 0 && d - this.last > KINO.pause && r.chance(KINO.fire * lv)) this.burn();
  }
  private shoot(a: Agent) { const s = this.s, r = this.r, d = s.dayAbs(), train = !this.n, L = [...new Set(s.chronicle.slice(-80).flatMap((c) => (c.kind === "death" ? [] : c.agentIds?.slice(0, 1) ?? [])))].map((id) => alive(s, id)).filter((x): x is Agent => !!x && s.age(x) >= 6 && !s.entw.isVisitor(x)), st = this.star(), h = train || !L.length ? undefined : st && r.chance(0.35) ? st : r.pick(L); this.film = { title: train ? T.train : h ? r.pick(T.titles)(s.first(h)) : r.pick(T.plain), since: d, from: d + r.int(...KINO.shoot), art: clamp(0.25 + Math.min(0.35, this.n * 0.03) + r.range(-0.15, 0.3)), saw: [], ...(h ? { hero: h.info.id } : {}), ...(train ? { train: true } : {}) }; if (h) s.life.addJoy(h, 0.04); s.story("kino_dreh", 18, "misc", s.chronist.say("film_shoot", T.shoots.map((f) => f(a.info.name, this.film!.title))), [a.info.id, ...(h ? [h.info.id] : [])], 0); }
  private over(f: Film, a: Agent) {
    const s = this.s, d = s.dayAbs(), h = alive(s, f.hero); this.film = undefined; this.next = d + this.r.int(...KINO.rest); if (!f.saw.length) return; this.n++; this.list.push({ title: f.title, art: f.art }); if (this.list.length > KINO.keep) this.list.shift(); s.drama.addRep(a, 0.03); if (f.train) { s.addChron("festival", T.panic(f.saw.length), [a.info.id], 0); return; }
    if (h) { this.roles[h.info.id] = (this.roles[h.info.id] ?? 0) + 1; s.drama.addRep(h, 0.03); if (this.roles[h.info.id] === 2) s.addChron("festival", T.star(h.info.name), [h.info.id], 0); } s.story("kino", 9, "event", s.chronist.say(f.art > 0.5 ? "film_good" : "film_bad", (f.art > 0.5 ? T.good : T.meh).map((x) => x(f.title, f.saw.length))), h ? [h.info.id] : [a.info.id], 0);
  }
  // ------------------------------------------------------------ hardship
  private burn() { const s = this.s, d = s.dayAbs(), a = alive(s, this.who), t = this.film?.title ?? T.train, loss = Math.min(40, Math.round(Math.max(0, s.treasury) * 0.05)); this.last = d; this.fires++; this.film = undefined; this.shut = d + this.r.int(...KINO.shut); s.treasury -= loss; if (a) { s.setEmotion(a, "fear", 0.8); s.life.addJoy(a, -0.08); } s.addChron("event", s.chronist.say("film_fire", T.fire.map((f) => f(t, a?.info.name ?? "?", loss))), a ? [a.info.id] : [], 0); if (!this.booth && !s.drama.hasMotion("kino_kabine")) s.drama.motion({ kind: "ext", ext: "kino_kabine", prio: 4 }); }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.kino_kabine = { text: () => T.motion(KINO.cost), lean: (a) => a.info.temperament.anxiety * 0.6 + a.info.conscience * 0.2 + (a.info.id === this.who ? 0.5 : 0) + (s.treasury > 300 ? 0.05 : -0.4) - 0.1, apply: (_q, pass) => { if (!pass || s.treasury < KINO.cost) return T.motionNo; s.treasury -= KINO.cost; this.booth = true; return T.motionYes; } };
  }
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, b = this.house(), f = this.film, h = s.hour(), d = s.dayAbs(), me = a.info.id === this.who; if (!b || !f || this.shut > d || s.age(a) < 5 || s.entw.isVisitor(a) || s.krank.of(a)) return false; const { inside, outside } = s.taskHelpers(a);
    if (d < f.from) { if (!me || h < 9 || h >= 18 || !r.chance(0.5)) return false; s.assign(a, outside(s.tiles.plaza, "working", r.range(40, 80), T.shootWalk, r.pick(T.crank), { kind: "drehen" })); return true; }
    if (!this.night() || !s.strom.runs() || h < KINO.from - 0.6 || h >= KINO.to - 0.5) return false; if (me) { s.assign(a, inside(b, "working", (KINO.to - h) * 60, T.workWalk, r.pick(T.work), { kind: "vorfuehren", noTalk: true })); return true; }
    if (f.saw.includes(a.info.id) || a.info.id !== f.hero && !r.chance(0.2 + a.info.temperament.curiosity * 0.3) || s.living().filter((x) => x.task?.kind === "kino").length >= KINO.seats) return false;
    s.assign(a, inside(b, "idle", (KINO.to - h) * 60, T.walk, r.pick(f.train ? T.flee : T.watch), { kind: "kino", onDone: (x) => { if (!f.saw.includes(x.info.id)) { f.saw.push(x.info.id); this.seen++; } if (x.coins >= KINO.price + 2) { x.coins -= KINO.price; s.treasury += KINO.price * 0.6; const m = alive(s, this.who); if (m) m.coins += KINO.price * 0.4; } s.life.addJoy(x, 0.015 + f.art * 0.03); x.needs.curiosity = Math.max(0, x.needs.curiosity - 0.5); x.needs.social = Math.max(0, x.needs.social - 0.2); } })); return true;
  }
  god(ev: "film_fire" | "box_office_hit") { const s = this.s, a = alive(s, this.who); if (ev === "film_fire") { if (this.house() && a) this.burn(); else s.addChron("event", T.lantern, [], 0); return; } s.treasury += 60; for (const x of s.living()) if (s.age(x) >= 5) s.life.addJoy(x, 0.03); if (this.house() && a) { this.shut = 0; if (!this.film) this.shoot(a); this.film!.art = 1; this.film!.from = Math.min(this.film!.from, s.dayAbs()); s.addChron("festival", T.hit(this.film!.title), [a.info.id], 0); } else s.addChron("festival", T.shadow, [], 0); }
  notes(a: Agent): string[] { return [...(a.info.id === this.who ? [T.note] : []), ...(this.star()?.info.id === a.info.id ? [T.noteStar] : [])]; }
  view(): FilmView | undefined { if (!this.house()) return undefined; const d = this.s.dayAbs(), a = alive(this.s, this.who), f = this.film, st = this.star(), nt = this.night(); return { ...(a ? { who: a.info.name } : {}), n: this.n, seen: this.seen, ...(f ? { title: f.title, ...(nt ? { night: nt } : { days: f.from - d }) } : {}), ...(this.on() ? { on: true as const } : {}), ...(st ? { star: st.info.name } : {}), ...(this.list.length ? { best: [...this.list].sort((x, y) => y.art - x.art)[0]!.title } : {}), ...(this.shut > d ? { shut: this.shut - d } : {}), ...(this.booth ? { booth: true as const } : {}), ...(this.fires ? { fires: this.fires } : {}) }; }
}
