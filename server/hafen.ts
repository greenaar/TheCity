// [Harbour] Ships for the sea (server/hafen.ts, class Hafen, sim.hafen). Only for villages on the coast (map.land "coast").
//  • The council builds the harbour once keel and ribs are understood (law "kielschiff"), then one ship after the other, later a lighthouse.
//  • From spring to autumn the ships sail to towns overseas with what the village has to spare, and come home with goods, coins and now
//    and then something nobody has ever seen. Two or three villagers are on board; they are gone for weeks.
//  • Hardship, gate "sea" (reife.ts): ships are wrecked, a storm surge comes into the harbour. A lighthouse prevents more than half of it.
//    Before the gate opens every ship comes home.
import type { HarbourView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import { GOOD_LABEL, type Good } from "./economy.ts";
import { Rng } from "./rng.ts";
import { AWAY } from "./pferde.ts";
import { T } from "./text/hafen.ts";

export const HAFEN = {
  /** coins and goods for a ship, days to build it, days at home between two voyages, length of a voyage */
  cost: 200, mat: { bretter: 50, eisen: 3, tuch: 4, naegel: 60 } as Partial<Record<Good, number>>, build: 24, rest: 9, days: [15, 32] as const, most: 3, per: 55,
  /** season for voyages (day of the year) */ sail: [15, 255] as const, wreck: 0.2, surge: 0.006, light: 0.4, drown: 0.22, walk: [8, 16] as const, shut: 25, share: 0.3, wonder: 0.22,
};
/** what a ship takes along: value per unit, what stays at home */
const OUT: [Good, number, number][] = [["tuch", 3, 25], ["keramik", 2.4, 20], ["kaese", 1.3, 40], ["bretter", 0.9, 90], ["werkzeug", 5, 14], ["leder", 2.2, 15], ["honig", 1.8, 15], ["mus", 1.2, 25]];
const BACK: [Good, number][] = [["glas", 4], ["wolle", 1.6], ["korn", 0.7], ["eisen", 6], ["fisch", 0.9], ["kalk", 1]];
interface Voyage { port: number; from: number; until: number; crew: string[]; worth: number; /** fate, settled when they sail */ lost?: boolean }
export interface Ship { id: number; name: string; day: number; ready: number; voy?: Voyage; home: number; trips: number }
export interface HafenSave { v: 1; ships: Ship[]; id: number; lost: number; earned: number; shut: number; asked: number; walk: Record<string, number>; wonders: number[]; surge: number }

export class Hafen {
  ships: Ship[] = []; lost = 0; earned = 0; /** harbour damaged until this day */ shut = 0; /** shipwrecked people on the way home: day they arrive */ walk: Record<string, number> = {}; wonders: number[] = [];
  private id = 1; private asked = -999; private surged = -999; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 283 + 19 + Math.floor(this.s.T)); }
  save(): HafenSave { return { v: 1, ships: this.ships, id: this.id, lost: this.lost, earned: Math.round(this.earned), shut: this.shut, asked: this.asked, walk: this.walk, wonders: this.wonders, surge: this.surged }; }
  load(d?: HafenSave) { this.ships = d?.ships ?? []; this.id = d?.id ?? 1; this.lost = d?.lost ?? 0; this.earned = d?.earned ?? 0; this.shut = d?.shut ?? 0; this.asked = d?.asked ?? -999; this.walk = d?.walk ?? {}; this.wonders = d?.wonders ?? []; this.surged = d?.surge ?? -999; this.reseed(); }
  private ag(id: string): Agent | undefined { const a = this.s.agents.get(id); return a?.alive ? a : undefined; }
  coast() { return this.s.map.land === "coast"; }
  /** land next to the sea, one tile per row (the sea is the western edge of the map) */
  shore(): { x: number; y: number }[] { if (!this.coast()) return []; const { width: W, height: H, terrain: t } = this.s.map, out = []; for (let y = 2; y < H - 2; y++) { let x = 0; while (x < 16 && t[y * W + x] === "water") x++; if (x > 0 && x < 16) out.push({ x, y }); }
    const pier = this.pier(), free = out.filter((q) => pier < 0 || Math.abs(q.y - pier) > 5); return free.length ? free : out; } // room for the ships beside the old road bridge
  /** the row where the road to the west crosses the sea on a bridge, -1 without one */
  private pier() { const { width: W, height: H, terrain: t } = this.s.map; for (let y = 1; y < H - 1; y++) if (t[y * W] === "road" && t[(y - 1) * W] === "water") return y; return -1; }
  harbour() { return this.s.buildings.find((b) => b.kind === "hafen" && b.construction === undefined); }
  private light() { return this.s.buildings.some((b) => b.kind === "leuchtturm" && b.construction === undefined); }
  /** on a ship, or walking home from a wreck */
  aboard(id: string) { return this.walk[id] !== undefined || this.ships.some((x) => x.voy?.crew.includes(id)); }
  /** a wreck is worth talking about: names of the towns overseas */
  port(i: number) { return T.ports[i % T.ports.length]!; }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs();
    for (const [id, day] of Object.entries(this.walk)) { const a = this.ag(id); if (!a) { delete this.walk[id]; continue; } if (d >= day) { delete this.walk[id]; this.ashore(a); s.life.addJoy(a, 0.1); s.remember(a, T.savedMem); for (const o of this.kin(a)) s.setEmotion(o, "joy", 1); s.addChron("event", T.walkedHome(a.info.name), [a.info.id], 0); } }
    const h = this.harbour(); if (!h) return; const doy = d % 360, season = doy >= HAFEN.sail[0] && doy < HAFEN.sail[1];
    for (const x of [...this.ships]) {
      if (d === x.ready) this.launch(x);
      if (x.voy) { if (x.voy.lost && d >= Math.floor((x.voy.from + x.voy.until) / 2)) this.wreck(x); else if (d >= x.voy.until) this.back(x); }
      else if (d >= x.ready && season && doy < HAFEN.sail[1] - 25 && d >= x.home + HAFEN.rest && d >= this.shut && !s.krank.quarantine && !s.krieg.on() && r.chance(0.25)) this.sail(x);
    }
    const want = Math.min(HAFEN.most, 1 + Math.floor(s.reife.people() / HAFEN.per / 1.5)); if (this.ships.length < want && !this.ships.some((x) => x.ready > d) && d - this.asked > 40 && s.treasury > HAFEN.cost + 80 && !s.land.ration && !s.drama.hasMotion("hafen_schiff")) { this.asked = d; s.drama.motion({ kind: "ext", ext: "hafen_schiff", prio: 3 }); }
    if (doy > 200 && d - this.surged > 200) { const lv = s.reife.level("sea"); if (lv > 0 && r.chance(HAFEN.surge * lv * (this.light() ? HAFEN.light : 1))) this.surge(lv); }
  }
  private kin(a: Agent) { return this.s.living().filter((o) => o !== a && (o.spouse === a.info.id || this.s.related(o, a))); }
  private launch(x: Ship) { const s = this.s, K = s.living().filter((a) => a.info.job === "child" && s.age(a) >= 5), k = K.length ? this.r.pick(K) : undefined; for (const a of s.living()) if (s.age(a) > 5 && this.r.chance(0.4)) { s.setEmotion(a, "joy", 0.6); s.life.addJoy(a, 0.02); } s.addChron("festival", T.launch(x.name, k?.info.name), k ? [k.info.id] : [], 0); }
  private sail(x: Ship) {
    const s = this.s, r = this.r, d = s.dayAbs(), like: Record<string, number> = { merchant: 3, hunter: 2, carpenter: 1.5, explorer: 3, farmer: 0.7, woodcutter: 0.8 }, L = s.living().filter((a) => s.age(a) >= 18 && s.age(a) < 58 && a.mournUntil < s.T && !this.aboard(a.info.id) && s.jugend.mayGo(a) && !s.recht.cells[a.info.id] && !s.living().some((k) => s.age(k) < 4 && k.info.parents.includes(a.info.id))); if (L.length < 12) return;
    const crew: Agent[] = []; for (let i = 0; i < 2 + (s.reife.people() > 110 ? 1 : 0); i++) { const C = L.filter((a) => !crew.includes(a)); crew.push(r.weighted(C, (a) => (like[a.info.job] ?? 0.5) * (0.3 + a.info.temperament.curiosity) * (1.3 - a.info.temperament.anxiety))); }
    let worth = 0, room = 60; for (const [g, v, keep] of OUT) { const n = Math.min(room, Math.floor((s.economy.stock()[g] - keep) * 0.5), 25); if (n > 0 && s.economy.take(g, n)) { worth += n * v; room -= n; } }
    const until = d + r.int(...HAFEN.days), lv = s.reife.level("sea"), rough = until % 360 > 200 ? 1.4 : 1; x.voy = { port: r.int(0, T.ports.length - 1), from: d, until, crew: crew.map((a) => a.info.id), worth: Math.round(worth + 25), ...(lv > 0 && r.chance(HAFEN.wreck * lv * rough * (this.light() ? HAFEN.light : 1)) ? { lost: true } : {}) };
    for (const a of crew) { s.remember(a, T.sailMem(x.name, this.port(x.voy.port))); if (a.task?.kind !== "sleep") a.task = undefined; for (const o of this.kin(a)) s.setEmotion(o, "sadness", 0.35); } s.story(`segel:${x.id}`, 20, "event", T.sails(x.name, this.port(x.voy.port), crew.map((a) => a.info.name)), crew.map((a) => a.info.id), 0);
  }
  private ashore(a: Agent) { if (a.inside === AWAY) { const p = this.harbour()?.door ?? this.s.tiles.plaza[0]!; a.inside = undefined; a.x = p.x + 0.5; a.y = p.y + 0.5; } a.task = undefined; a.needs.hunger = Math.min(a.needs.hunger, 0.5); a.needs.energy = Math.max(a.needs.energy, 0.5); }
  private back(x: Ship) {
    const s = this.s, r = this.r, v = x.voy!, C = v.crew.map((id) => this.ag(id)).filter((a): a is Agent => !!a); x.voy = undefined; x.home = s.dayAbs(); x.trips++;
    const sum = v.worth * r.range(1.35, 1.9), half = sum * 0.5, got: string[] = []; for (const [g, w] of r.shuffle([...BACK]).slice(0, 2)) { const n = Math.floor(half / 2 / w); if (n > 0) { s.economy.add(g, n, "uebersee"); got.push(T.good(n, GOOD_LABEL[g])); } }
    const coins = Math.round(half), share = Math.round(coins * HAFEN.share); s.treasury += coins - share; this.earned += coins; for (const a of C) { a.coins += share / Math.max(1, C.length); this.ashore(a); s.life.addJoy(a, 0.12); a.needs.curiosity = 0; s.remember(a, T.homeMem(this.port(v.port))); for (const o of this.kin(a)) s.setEmotion(o, "joy", 0.7); }
    s.kredit.profit("ship", coins); s.story(`heim:${x.id}`, 12, "event", T.home(x.name, this.port(v.port), got, coins), C.map((a) => a.info.id), 0);
    const W = T.wonders.map((_, i) => i).filter((i) => !this.wonders.includes(i)); if (W.length && C[0] && r.chance(HAFEN.wonder)) { const i = r.pick(W); this.wonders.push(i); for (const a of s.living()) if (s.age(a) > 3) { a.needs.curiosity = Math.max(0, a.needs.curiosity - 0.4); if (r.chance(0.5)) s.setEmotion(a, "curious", 0.6); s.life.addJoy(a, 0.015); } s.addChron("event", T.wonders[i]!(C[0].info.name), [C[0].info.id], 0); }
  }
  private wreck(x: Ship) {
    const s = this.s, r = this.r, v = x.voy!, C = v.crew.map((id) => this.ag(id)).filter((a): a is Agent => !!a), dead: Agent[] = []; this.ships.splice(this.ships.indexOf(x), 1); this.lost++; this.asked = s.dayAbs();
    for (const a of C) if (dead.length < C.length - 1 && s.reife.people() > 45 && r.chance(HAFEN.drown)) dead.push(a); else this.walk[a.info.id] = s.dayAbs() + r.int(...HAFEN.walk);
    s.addChron("event", T.wrecked(x.name, this.port(v.port)), [], 0); for (const a of C) { if (a.convId !== undefined) s.endConv(a.convId); a.inside = AWAY; a.task = undefined; for (const o of this.kin(a)) s.setEmotion(o, "fear", 1); } for (const a of dead) { a.inside = undefined; s.die(a, T.drowned); }
  }
  private surge(lv: number) {
    const s = this.s, d = s.dayAbs(), cost = Math.round(Math.min(s.treasury * 0.4, 40 + 90 * lv)); this.surged = d; this.shut = d + HAFEN.shut; s.treasury -= cost; const L = this.ships.filter((x) => !x.voy && d >= x.ready), x = L.length && this.r.chance(0.35) ? this.r.pick(L) : undefined; if (x) { this.ships.splice(this.ships.indexOf(x), 1); this.lost++; }
    for (const a of s.living()) if (a.info.temperament.anxiety > 0.4) s.setEmotion(a, "fear", 0.7); s.addChron("event", T.surge(cost, x?.name, this.light()), [], 0);
  }
  /** sim.decide: whoever has signed on goes to the harbour and is gone from the map */
  preDecide(a: Agent): boolean {
    const id = a.info.id; if (!this.aboard(id)) return false; const x = this.ships.find((y) => y.voy?.crew.includes(id)), door = this.harbour()?.door ?? this.s.tiles.westEdge;
    if (a.inside !== AWAY && this.walk[id] === undefined && this.s.hour() < 5) return false; this.s.assign(a, { kind: "seefahrt", activity: a.inside === AWAY ? "exploring" : "walking", duration: 240, intentWalk: T.boardWalk, intentDo: x?.voy ? T.atSea(x.name) : T.castaway, dest: door, enter: AWAY, noTalk: true }); return true;
  }
  notes(a: Agent): string[] { const x = this.ships.find((y) => y.voy?.crew.includes(a.info.id)); return x?.voy ? [T.note(x.name, this.port(x.voy.port), Math.max(1, x.voy.until - this.s.dayAbs()))] : this.walk[a.info.id] !== undefined ? [T.castaway] : []; }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.hafen_schiff = { text: () => T.motion(HAFEN.cost), lean: (a) => (a.info.job === "merchant" ? 0.5 : a.info.job === "carpenter" ? 0.4 : 0.1) + (a.beliefs.Neues ?? 0) * 0.3 - a.info.temperament.anxiety * 0.25 + (s.treasury > HAFEN.cost * 3 ? 0.2 : 0) - (this.lost > this.ships.length ? 0.15 : 0),
      apply: (_q, pass) => { if (!pass) return T.motionNo; for (const [g, n] of Object.entries(HAFEN.mat) as [Good, number][]) { const have = Math.min(n, s.economy.stock()[g]); if (have) s.economy.take(g, have); s.treasury -= (n - have) * 0.8; } s.treasury -= HAFEN.cost; const used = new Set(this.ships.map((x) => x.name)), names = T.names.filter((n) => !used.has(n)), d = s.dayAbs(); this.ships.push({ id: this.id++, name: this.r.pick(names.length ? names : [...T.names]), day: d, ready: d + HAFEN.build, home: d + HAFEN.build - 5, trips: 0 }); return T.motionYes; } };
  }
  god(ev: "shipwreck" | "rich_voyage") {
    const s = this.s, at = this.ships.filter((x) => x.voy), any = at.length ? this.r.pick(at) : undefined;
    if (ev === "shipwreck") { if (any) this.wreck(any); else { s.economy.add("bretter", 15, "strandgut"); s.addChron("event", this.coast() ? T.wreckage : T.wreckNews, [], 0); } return; }
    if (any) { any.voy!.lost = undefined; any.voy!.worth = any.voy!.worth * 2 + 80; any.voy!.until = s.dayAbs(); this.back(any); return; } s.treasury += 60; s.economy.add("glas", 8, "uebersee"); s.addChron("event", this.coast() ? T.foreign : T.foreignInland, [], 0);
  }
  view(): HarbourView | undefined {
    const h = this.harbour(); if (!h) return undefined; const d = this.s.dayAbs();
    return { ships: this.ships.map((x) => ({ id: x.id, name: x.name, state: x.ready > d ? "yard" as const : x.voy ? "sea" as const : "home" as const, ...(x.ready > d ? { days: x.ready - d } : {}), ...(x.voy ? { port: this.port(x.voy.port), days: Math.max(0, x.voy.until - d), from: x.voy.from, until: x.voy.until } : {}) })), lost: this.lost, earned: Math.round(this.earned), light: this.light(), ...(this.shut > d ? { shut: this.shut - d } : {}), wonders: this.wonders.length };
  }
}
