// [Grand hotel] Day trippers and guests (server/hotel.ts, class Hotel, sim.hotel).
//  • Project `hotel` (railway station, 70 people, a theatre or a museum): the train brings guests who look at what the village is proud of. They pay, praise,
//    complain, and write it all into the guest book.
//  • The more there is to see, and the better the name of the house, the more of them come. Too many, and the village gets tired of being looked at.
//  • Hardship, gate "hotel" (reife.ts): bed bugs, and quarrels between guests and people who live here. The council may ask for a visitors' tax and a limit.
//    God mode: `bed_bugs` and `famous_guest`. The guests are drawn by the client; they are not villagers.
import type { HotelView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/hotel.ts";

export const HOTEL = { beds: 30, base: 1.6, pay: 1.3, fee: 0.6, crowd: 0.14, bugs: 0.006, row: 0.012, pause: 60, shut: 12, cap: 0.7, safe: 0.3, spots: 4, keep: 4, season: { spring: 0.9, summer: 1.5, autumn: 1, winter: 0.5 } as Record<string, number> };
const SIGHTS = ["theater", "museum", "therme", "gaswerk", "kaffeehaus", "dom", "hafen", "rathaus", "musikpavillon", "glashaus", "malstube", "weinberg", "wetterwarte", "sportplatz", "fotoatelier"];
export interface HotelSave { v: 1; who?: string; name?: string; fame: number; guests: number; total: number; earned: number; tired: number; book: string[]; spots: { x: number; y: number; n: number }[]; shut: number; tax?: boolean; bugs: number; rows: number; last: number; nextBook: number }

export class Hotel {
  who?: string; name?: string; /** the name of the house, 0..1 */ fame = 0.4; /** in the village today */ guests = 0; total = 0; earned = 0; /** how tired the village is of them, 0..1 */ tired = 0; book: string[] = []; spots: HotelSave["spots"] = []; shut = 0; /** visitors' tax and limit */ tax = false; bugs = 0; rows = 0; private last = -999; private nextBook = 0; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 587 + 109 + Math.floor(this.s.T)); }
  save(): HotelSave { return { v: 1, who: this.who, name: this.name, fame: this.fame, guests: this.guests, total: this.total, earned: this.earned, tired: this.tired, book: this.book, spots: this.spots, shut: this.shut, tax: this.tax, bugs: this.bugs, rows: this.rows, last: this.last, nextBook: this.nextBook }; }
  load(d?: HotelSave) { this.who = d?.who; this.name = d?.name; this.fame = d?.fame ?? 0.4; this.guests = d?.guests ?? 0; this.total = d?.total ?? 0; this.earned = d?.earned ?? 0; this.tired = d?.tired ?? 0; this.book = d?.book ?? []; this.spots = d?.spots ?? []; this.shut = d?.shut ?? 0; this.tax = d?.tax ?? false; this.bugs = d?.bugs ?? 0; this.rows = d?.rows ?? 0; this.last = d?.last ?? -999; this.nextBook = d?.nextBook ?? 0; this.reseed(); }
  house() { return this.s.buildings.find((b) => b.kind === "hotel" && b.construction === undefined); }
  private ag(id?: string): Agent | undefined { const a = id ? this.s.agents.get(id) : undefined; return a?.alive ? a : undefined; }
  sights() { return this.s.buildings.filter((b) => SIGHTS.includes(b.kind) && b.construction === undefined); }
  isOpen() { return !!this.house() && !!this.ag(this.who) && this.shut <= this.s.dayAbs(); }
  mods(): Partial<Record<Lever, number>>[] { return this.isOpen() ? [{ handel: 1.03, zuzug: 1.05, laune: 0.002 - this.tired * 0.008 }] : []; }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(), b = this.house(); if (!b) return; let a = this.ag(this.who); if (a && s.age(a) > 72) a = undefined;
    if (!a) { const L = s.living().filter((x) => s.age(x) >= 24 && s.age(x) < 62 && !s.entw.isVisitor(x) && !x.inside?.startsWith("@") && !["priest", "monk", "healer", "innkeeper"].includes(x.info.job)); if (!L.length) return; a = r.weighted(L, (x) => 0.03 + x.info.temperament.sociability ** 2 + (x.info.job === "merchant" ? 0.4 : 0)); const was = this.who; this.who = a.info.id; this.name ??= r.pick(T.names); s.life.addJoy(a, 0.1); s.addChron("event", (was ? T.heir : T.first)(a.info.name, this.name), [a.info.id], 0); }
    if (this.shut && d >= this.shut) { this.shut = 0; s.addChron("event", T.clean(this.name!), [a.info.id], 0); } this.spots = []; if (this.shut > d || s.krank.quarantine) { this.guests = 0; this.tired = clamp(this.tired - 0.01); return; }
    const S = this.sights(), P = s.reife.people(), feast = s.festivalUntil > s.T ? 1.5 : 1, want = (2 + S.length * HOTEL.base) * (HOTEL.season[s.season()] ?? 1) * (0.4 + this.fame) * feast * (s.eisenbahn.runs() ? 1 : 0.3) * (s.isSunday() ? 1.4 : 1) * r.range(0.8, 1.2) * (s.stormUntil > s.T ? 0.4 : 1); this.guests = Math.round(Math.min(HOTEL.beds + 15, want, this.tax ? P * HOTEL.crowd * HOTEL.cap : 99));
    // who earns by it: the village, the house, and those who carry the trunks
    const pay = this.guests * (HOTEL.pay + (this.tax ? 0.4 : 0)); this.total += this.guests; this.earned += pay; s.treasury += pay * HOTEL.fee; a.coins += pay * 0.15; const help = r.shuffle(s.living().filter((x) => s.age(x) >= 15 && s.age(x) < 60 && x.coins < 60 && !s.entw.isVisitor(x))).slice(0, 4); for (const x of help) x.coins += pay * 0.25 / Math.max(1, help.length);
    this.fame = clamp(this.fame + (S.length * 0.012 - this.fame * 0.08 - this.tired * 0.03) * 0.15 + 0.002, 0.05, 1); this.tired = clamp(this.tired + (this.guests / Math.max(1, P) - HOTEL.crowd) * 0.15 - 0.002); if (this.tired > 0.5 && d % 5 === 0) for (const x of s.living()) if (s.age(x) >= 16 && r.chance(0.2)) x.beliefs.Fremde = clamp((x.beliefs.Fremde ?? 0) - 0.02, -1, 1);
    if (this.tired > 0.45) s.story("hotel_satt", 90, "event", r.pick(T.tired), [], 0);
    // where they stand and look
    const L = r.shuffle([...S]).slice(0, HOTEL.spots); let left = this.guests; for (const q of L) { const t = s.neighbourTiles(q.door, 2).filter((p) => (p.x !== q.door.x || p.y !== q.door.y) && !s.eisenbahn.at(p.x, p.y)), n = Math.min(4, Math.ceil(left / L.length)); if (!t.length || n < 1) continue; const p = r.pick(t); this.spots.push({ x: p.x, y: p.y, n }); left -= n; }
    if (d >= this.nextBook && this.guests > 2) { this.nextBook = d + r.int(6, 14); const good = r.chance(0.35 + this.fame * 0.5), q = r.pick(S.length ? S : [b]), text = s.chronist.say(good ? "hotel_praise" : "hotel_moan", (good ? T.praise : T.moan).map((f) => f(q.name))); this.book = [text, ...this.book].slice(0, HOTEL.keep); this.fame = clamp(this.fame + (good ? 0.01 : -0.008)); s.story("hotel_buch", 25, "misc", T.entry(text), [], 0); }
    const lv = s.reife.level("hotel"); if (lv > 0 && d - this.last > HOTEL.pause) { if (r.chance(HOTEL.bugs * lv)) this.itch(a); else if (r.chance(HOTEL.row * lv * (0.3 + this.tired * 2) * (this.tax ? HOTEL.safe : 1))) this.row(); }
  }
  // ------------------------------------------------------------ hardship
  private itch(a: Agent) { const s = this.s; this.last = s.dayAbs(); this.bugs++; this.shut = s.dayAbs() + HOTEL.shut; this.guests = 0; this.spots = []; this.fame = clamp(this.fame - 0.2, 0.05, 1); s.treasury = Math.max(0, s.treasury - 25); s.setEmotion(a, "shame", 0.9); s.life.addJoy(a, -0.08); s.addChron("event", s.chronist.say("hotel_bugs", T.bugs.map((f) => f(this.name ?? "?"))), [a.info.id], 0); }
  private row() { const s = this.s, r = this.r, L = s.living().filter((x) => s.age(x) >= 18 && !s.entw.isVisitor(x)), x = L.length ? r.weighted(L, (y) => 0.1 + y.info.temperament.stubbornness) : undefined; if (!x) return; this.last = s.dayAbs(); this.rows++; this.tired = clamp(this.tired + 0.15); this.fame = clamp(this.fame - 0.08, 0.05, 1); s.setEmotion(x, "anger", 0.8); s.addChron("conflict", s.chronist.say("hotel_row", T.row.map((f) => f(x.info.name))), [x.info.id], 0); if (!this.tax && !s.drama.hasMotion("hotel_taxe")) s.drama.motion({ kind: "ext", ext: "hotel_taxe", prio: 4 }); }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true;
    this.s.drama.extMotions.hotel_taxe = { text: () => T.motion, lean: (a) => this.tired * 0.7 - (a.beliefs.Fremde ?? 0) * 0.4 + a.info.temperament.anxiety * 0.2 - (["innkeeper", "merchant"].includes(a.info.job) ? 0.4 : 0) - (this.who === a.info.id ? 0.6 : 0), apply: (_q, pass) => { if (!pass) return T.motionNo; this.tax = true; this.tired = clamp(this.tired - 0.2); return T.motionYes; } };
  }
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, b = this.house(), h = s.hour(), me = this.who === a.info.id; if (!b || !this.isOpen() || h < 8 || h >= 22 || s.age(a) < 12 || s.entw.isVisitor(a) || s.krank.of(a)) return false; const { inside, outside } = s.taskHelpers(a);
    if (me) { if (!r.chance(0.45)) return false; s.assign(a, inside(b, "working", r.range(60, 110), T.walk, r.pick(T.do), { kind: "hotel" })); return true; }
    if (h >= 15 && a.coins > 25 && r.chance(0.012 + a.info.temperament.sociability * 0.012)) { s.assign(a, inside(b, "eating", r.range(45, 80), T.teaWalk, r.pick(T.tea), { kind: "teestunde", onDone: (x) => { x.coins -= 2; s.treasury += 1; const w = this.ag(this.who); if (w) w.coins += 1; s.life.addJoy(x, 0.02); x.needs.social = Math.max(0, x.needs.social - 0.3); x.needs.hunger = Math.max(0, x.needs.hunger - 0.4); } })); return true; }
    if (h >= 18 || this.guests < 3 || s.age(a) > 30 || a.coins > 80 || !r.chance(0.03)) return false; s.assign(a, outside(s.neighbourTiles(b.door, 2), "working", r.range(25, 50), T.trunkWalk, r.pick(T.trunk), { kind: "koffer", carryDo: "tools", onDone: (x) => { x.coins += 1; } })); return true;
  }
  god(ev: "bed_bugs" | "famous_guest") {
    const s = this.s, a = this.ag(this.who); if (ev === "bed_bugs") { if (this.house() && a) this.itch(a); else s.addChron("event", T.flea, [], 0); return; }
    s.treasury += 70; this.shut = 0; this.tired = clamp(this.tired - 0.3); this.fame = clamp(this.fame + 0.25); for (const x of s.living()) s.life.addJoy(x, 0.03); const who = this.r.pick(T.famous); s.addChron("festival", this.house() && this.name ? T.guest(who, this.name) : T.guestInn(who), a ? [a.info.id] : [], 0);
  }
  notes(a: Agent): string[] { return this.who === a.info.id ? [T.note(this.name ?? "")] : []; }
  view(): HotelView | undefined { if (!this.house()) return undefined; const d = this.s.dayAbs(), a = this.ag(this.who); return { ...(a ? { who: a.info.name } : {}), name: this.name ?? "", stars: 1 + Math.round(this.fame * 4), guests: this.guests, total: this.total, earned: Math.round(this.earned), tired: Math.round(this.tired * 100), ...(this.spots.length ? { spots: this.spots } : {}), ...(this.book[0] ? { book: this.book[0] } : {}), ...(this.shut > d ? { shut: this.shut - d } : {}), ...(this.tax ? { tax: true as const } : {}), ...(this.bugs + this.rows ? { bad: this.bugs + this.rows } : {}) }; }
}
