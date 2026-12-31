// [Theatre] A house of its own for the stage (server/theater.ts, class Theater, sim.theater).
//  • Project `theater` (town charter, 120 people): villagers form a troupe. They write a play from what the chronicle tells, rehearse it for days and
//    perform it on three evenings. Practice counts, and so does the story.
//  • After the first night somebody writes a review, and the whole town has an opinion. Whoever the play is about sits in the first row.
//  • Good evenings bring money and guests; a star is born now and then.
//  • Hardship, gate "theatre" (reife.ts): a flop, or a play that offends the powerful and is forbidden. The council may vote for the freedom of the
//    stage. God mode: `stage_flop` and `standing_ovation`.
import type { TheatreView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/theater.ts";

export const THEATER = { troupe: [4, 7] as const, need: 1500, nights: 3, from: 19, to: 21.6, rest: [10, 20] as const, seats: 40, price: 1.5, flop: 0.14, ban: 0.07, pause: 50, shut: 20, plays: 12, late: 30 };
interface Play { title: string; text: string; hero?: string; comic: boolean; done: number; since: number; from?: number; art?: number; saw: string[]; bad?: boolean }
export interface TheaterSave { v: 1; troupe: { id: string; skill: number }[]; play?: Play; list: { title: string; art: number; by: string; day: number }[]; n: number; next: number; star?: string; flops: number; bans: number; shut: number; free?: boolean; last: number; used: string[]; lift?: number }

export class Theater {
  troupe: { id: string; skill: number }[] = []; play?: Play; /** what has been played, the newest last */ list: TheaterSave["list"] = []; n = 0; star?: string; flops = 0; bans = 0; /** forbidden until this day */ shut = 0; /** freedom of the stage */ free = false; /** god mode: the next first night is a triumph */ private lift = 0; private next = 0; private last = -999; private used: string[] = []; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 557 + 89 + Math.floor(this.s.T)); }
  save(): TheaterSave { return { v: 1, troupe: this.troupe, play: this.play, list: this.list, n: this.n, next: this.next, star: this.star, flops: this.flops, bans: this.bans, shut: this.shut, free: this.free, last: this.last, used: this.used, lift: this.lift }; }
  load(d?: TheaterSave) { this.troupe = d?.troupe ?? []; this.play = d?.play; this.list = d?.list ?? []; this.n = d?.n ?? 0; this.next = d?.next ?? 0; this.star = d?.star; this.flops = d?.flops ?? 0; this.bans = d?.bans ?? 0; this.shut = d?.shut ?? 0; this.free = d?.free ?? false; this.last = d?.last ?? -999; this.used = d?.used ?? []; this.lift = d?.lift ?? 0; this.reseed(); }
  house() { return this.s.buildings.find((b) => b.kind === "theater" && b.construction === undefined); }
  private ag(id?: string): Agent | undefined { const a = id ? this.s.agents.get(id) : undefined; return a?.alive ? a : undefined; }
  private men() { return this.troupe.map((p) => this.ag(p.id)).filter((a): a is Agent => !!a); }
  level() { return this.troupe.length ? this.troupe.reduce((n, p) => n + p.skill, 0) / this.troupe.length : 0; }
  /** the curtain is up */
  on() { const s = this.s, p = this.play, h = s.hour(), d = s.dayAbs(); return !!this.house() && !!p && p.from !== undefined && d >= p.from && d < p.from + THEATER.nights && this.shut <= d && h >= THEATER.from && h < THEATER.to; }
  mods(): Partial<Record<Lever, number>>[] { return this.house() && this.troupe.length && this.shut <= this.s.dayAbs() ? [{ laune: 0.004, zuzug: 1.03 }] : []; }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(); if (!this.house()) return; if (this.shut && d >= this.shut) { this.shut = 0; this.next = d + 2; s.addChron("event", T.open, [], 0); }
    this.troupe = this.troupe.filter((p) => { const a = this.ag(p.id); return !!a && s.age(a) < 74; }); const first = !this.troupe.length; if (first || this.troupe.length < THEATER.troupe[1] && r.chance(0.03)) { const L = s.living().filter((a) => s.age(a) >= 14 && s.age(a) < 62 && !s.entw.isVisitor(a) && !a.inside?.startsWith("@") && !["priest", "monk"].includes(a.info.job) && !this.troupe.some((p) => p.id === a.info.id)); for (let i = first ? THEATER.troupe[0] : 1; i > 0 && L.length; i--) { const a = r.weighted(L, (x) => 0.03 + x.info.temperament.sociability ** 2 + x.info.temperament.curiosity * 0.2); L.splice(L.indexOf(a), 1); this.troupe.push({ id: a.info.id, skill: r.range(0.1, 0.35) }); } if (first && this.troupe.length) { this.next = d + 2; s.addChron("event", T.first(this.men().map((a) => s.first(a)).join(", ")), this.troupe.slice(0, 4).map((p) => p.id), 0); } }
    const p = this.play; if (!this.troupe.length || this.shut > d) return; if (!p) { if (d >= this.next && !s.krank.quarantine) this.write(); return; }
    if (p.from === undefined) { if (p.done >= THEATER.need || d - p.since > THEATER.late) { p.from = d + 1; s.addChron("event", T.poster(p.title), p.hero ? [p.hero] : [], 0); } return; }
    if (d === p.from + 1) this.review(p); if (this.play === p && d >= p.from + THEATER.nights) this.close(p);
  }
  private write() {
    const s = this.s, r = this.r, d = s.dayAbs(), L = s.sagen.legends.filter((l) => !this.used.includes(`l${l.id}`)), l = L.length ? r.weighted(L, (x) => 1 + x.tells * 0.3) : undefined, C = s.chronicle.filter((c) => (c.kind === "conflict" || c.kind === "festival" || c.kind === "event") && c.text.length < 200 && c.agentIds?.length && !this.used.includes(`c${c.id}`)).slice(-60), c = !l || r.chance(0.4) ? (C.length ? r.pick(C) : undefined) : undefined; if (!l && !c) { this.next = d + 5; return; }
    const hero = c ? c.agentIds?.map((id) => this.ag(id)).find((a) => !!a) : this.ag(l!.hero), text = c ? c.text : s.sagen.telling(l!), comic = r.chance(0.5); this.used = [...this.used, c ? `c${c.id}` : `l${l!.id}`].slice(-60); this.play = { title: r.pick(comic ? T.comedies : T.tragedies)(hero ? s.first(hero) : r.pick(T.nobody)), text, comic, done: 0, since: d, saw: [], ...(hero ? { hero: hero.info.id } : {}) }; s.story("theater_probe", 20, "misc", r.pick(T.starts)(this.play.title), hero ? [hero.info.id] : [], 0);
  }
  /** the morning after the first night */
  private review(p: Play) {
    const s = this.s, r = this.r, d = s.dayAbs(), lv = s.reife.level("theatre"), M = this.men(), hero = this.ag(p.hero), calm = lv > 0 && d - this.last > THEATER.pause && this.lift <= 0; p.art = this.lift > 0 ? 1 : clamp(0.2 + this.level() * 0.55 + Math.min(0.2, p.done / THEATER.need * 0.2) + r.range(-0.15, 0.2)); if (calm && r.chance(THEATER.flop * lv * (1.3 - this.level()))) { this.flop(p); return; }
    if (calm && !this.free && r.chance(THEATER.ban * lv)) { this.ban(p); return; } if (this.lift > 0) this.lift--; const critic = r.pick(s.living().filter((a) => s.age(a) >= 20 && !this.troupe.some((q) => q.id === a.info.id) && !s.entw.isVisitor(a)).slice(0, 60)), good = p.art > 0.55; for (const a of M) { s.life.addJoy(a, good ? 0.1 : 0.03); s.drama.addRep(a, good ? 0.04 : 0.01); }
    if (hero) { s.setEmotion(hero, p.comic && !good ? "shame" : "joy", 0.7); s.drama.addRep(hero, p.comic ? 0 : 0.04); s.remember(hero, T.heroMem(p.title)); } if (critic) s.addChron("event", r.pick(good ? T.praise : T.meh)(critic.info.name, p.title), [critic.info.id, ...(hero ? [hero.info.id] : [])], 0); if (p.art > 0.78 && !this.ag(this.star) && M.length) { const a = [...M].sort((x, y) => this.of(y) - this.of(x))[0]!; this.star = a.info.id; s.drama.addRep(a, 0.15); s.life.addJoy(a, 0.15); s.addChron("festival", T.star(a.info.name), [a.info.id], 0); }
  }
  private of(a: Agent) { return this.troupe.find((p) => p.id === a.info.id)?.skill ?? 0; }
  private close(p: Play) { const s = this.s, d = s.dayAbs(), art = p.art ?? 0.4, guests = s.nachbarn.towns.length ? Math.round(art * 12) : 0; s.treasury += Math.round(guests * 1.5); this.n++; this.list.push({ title: p.title, art, by: this.ag(this.star)?.info.name ?? "", day: d }); if (this.list.length > THEATER.plays) this.list.shift(); this.play = undefined; this.next = d + this.r.int(...THEATER.rest); s.story("theater_ende", 40, "misc", T.over(p.title, p.saw.length + guests), [], 0); }
  // ------------------------------------------------------------ hardship
  private flop(p: Play) { const s = this.s, r = this.r; this.last = s.dayAbs(); this.flops++; p.art = 0.05; s.treasury = Math.max(0, s.treasury - 15); for (const a of this.men()) { s.life.addJoy(a, -0.08); s.setEmotion(a, "shame", 0.8); s.drama.addRep(a, -0.02); } s.addChron("event", r.pick(T.flop)(p.title), this.troupe.slice(0, 3).map((x) => x.id), 0); this.close(p); }
  private ban(p: Play) { const s = this.s, d = s.dayAbs(); this.last = d; this.bans++; this.shut = d + THEATER.shut; this.play = undefined; for (const a of this.men()) { s.setEmotion(a, "anger", 0.8); a.beliefs.Obrigkeit = clamp((a.beliefs.Obrigkeit ?? 0) - 0.15, -1, 1); } s.addChron("conflict", this.r.pick(T.ban)(p.title), this.troupe.slice(0, 3).map((x) => x.id), 0); this.ask(); }
  private ask() { const s = this.s; if (!this.free && !s.drama.hasMotion("theater_frei")) s.drama.motion({ kind: "ext", ext: "theater_frei", prio: 4 }); }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.theater_frei = { text: () => T.motion, lean: (a) => (a.beliefs.Neues ?? 0) * 0.5 + a.info.temperament.curiosity * 0.5 - (a.beliefs.Obrigkeit ?? 0) * 0.4 + (this.troupe.some((p) => p.id === a.info.id) ? 0.8 : 0) - 0.1, apply: (_q, pass) => { if (!pass) return T.motionNo; this.free = true; this.shut = 0; this.next = s.dayAbs() + 2; return T.motionYes; } };
  }
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, b = this.house(), p = this.play, h = s.hour(), d = s.dayAbs(), me = this.troupe.find((q) => q.id === a.info.id); if (!b || !p || this.shut > d || s.age(a) < 6 || s.entw.isVisitor(a) || s.krank.of(a)) return false; const { inside } = s.taskHelpers(a);
    if (p.from === undefined) { if (!me || h < 10 || h >= 21 || !r.chance(0.35)) return false; const dur = r.range(60, 120); s.assign(a, inside(b, "talking", dur, T.walk, r.pick(T.rehearse), { kind: "probe", onDone: (x) => { if (this.play === p) p.done += dur; me.skill = clamp(me.skill + 0.012 * (1 - me.skill)); s.life.addJoy(x, 0.01); x.needs.social = Math.max(0, x.needs.social - 0.3); } })); return true; }
    if (d < p.from || d >= p.from + THEATER.nights || h < THEATER.from - 0.8 || h >= THEATER.to - 0.5) return false; if (me) { s.assign(a, inside(b, "working", (THEATER.to - h) * 60, T.walk, r.pick(T.play), { kind: "auftritt", noTalk: true, onDone: (x) => { me.skill = clamp(me.skill + 0.03 * (1 - me.skill)); s.life.addJoy(x, 0.03); } })); return true; }
    if (p.saw.includes(a.info.id) || a.info.id !== p.hero && !r.chance(0.18 + a.info.temperament.sociability * 0.3) || s.living().filter((x) => x.task?.kind === "zuschauen").length >= THEATER.seats) return false;
    s.assign(a, inside(b, "idle", (THEATER.to - h) * 60, T.seatWalk, r.pick(p.comic ? T.laugh : T.cry), { kind: "zuschauen", onDone: (x) => { if (!p.saw.includes(x.info.id)) p.saw.push(x.info.id); if (x.coins >= THEATER.price + 2) { x.coins -= THEATER.price; s.treasury += THEATER.price * 0.6; const m = this.men(); if (m.length) r.pick(m).coins += THEATER.price * 0.4; } s.life.addJoy(x, 0.015 + (p.art ?? 0.5) * 0.03); x.needs.social = Math.max(0, x.needs.social - 0.3); x.needs.curiosity = Math.max(0, x.needs.curiosity - 0.3); } })); return true;
  }
  god(ev: "stage_flop" | "standing_ovation") {
    const s = this.s, r = this.r, d = s.dayAbs(); if (ev === "stage_flop") { if (this.house() && this.troupe.length) { if (!this.play) this.write(); if (this.play) { this.flop(this.play); return; } } s.addChron("event", T.barn, [], 0); return; }
    s.treasury += 50; for (const a of s.living()) if (s.age(a) >= 6) s.life.addJoy(a, 0.035); if (this.house() && this.troupe.length) { this.shut = 0; this.lift = 1; for (const p of this.troupe) p.skill = clamp(p.skill + 0.2); if (!this.play) this.write(); if (this.play && this.play.from === undefined) this.play.from = d + (s.hour() < THEATER.from ? 0 : 1); for (const a of this.men()) s.drama.addRep(a, 0.06); } const L = this.men(), a = L.length ? r.pick(L) : undefined; s.addChron("festival", a ? T.ovation(a.info.name) : T.puppets, a ? [a.info.id] : [], 0);
  }
  notes(a: Agent): string[] { const p = this.troupe.find((q) => q.id === a.info.id); return p ? [this.star === a.info.id ? T.noteStar : T.note(Math.round(p.skill * 100))] : []; }
  view(): TheatreView | undefined { if (!this.house()) return undefined; const d = this.s.dayAbs(), p = this.play, h = this.ag(p?.hero); return { troupe: this.troupe.length, skill: Math.round(this.level() * 100), plays: this.n, ...(p ? { title: p.title, ...(h ? { hero: h.info.name } : {}), ...(p.from === undefined ? { pct: Math.round(clamp(p.done / THEATER.need) * 100) } : { night: Math.max(0, d - p.from) + 1 }), ...(p.from !== undefined && d < p.from ? { soon: true as const } : {}) } : {}), ...(this.on() ? { on: true as const } : {}), ...(this.ag(this.star) ? { star: this.ag(this.star)!.info.name } : {}), ...(this.list.length ? { best: [...this.list].sort((x, y) => y.art - x.art)[0]!.title } : {}), ...(this.shut > d ? { shut: this.shut - d } : {}), ...(this.free ? { free: true as const } : {}), ...(this.flops ? { flops: this.flops } : {}), ...(this.bans ? { bans: this.bans } : {}) }; }
}
