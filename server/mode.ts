// [Fashion] Dye plants, the dye house and what people wear (server/mode.ts, class Mode, sim.mode).
//  • Law `beize`: alum and tannin fix a colour in the cloth. Then the project `faerberei` can be built (70 people): somebody dyes, somebody sews.
//  • People gather woad, madder and weld in summer. Cloth and plants become clothes, and the clothes can be seen: the shirt changes its colour.
//  • Fashion: somebody people like to look at starts a colour, others copy it, and after some months everybody is tired of it. Towns buy the cloth.
//  • Hardship, gate "fashion" (reife.ts): moths eat cloth and clothes, or old and young quarrel about what is decent. The council may buy cedar chests and
//    lavender for everybody. God mode: `moths` and `new_fashion`.
import type { DyeColor, FashionView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/mode.ts";

export const MODE = { perDay: 3, plant: 0.07, cap: 60, use: 0.5, cloth: 0.4, price: 3, season: [70, 130] as const, moths: 0.006, decent: 0.005, chests: 45, grey: "#8d8a80" };
/** every colour with a few shades; violet needs two plants and wealth */
export const DYES: Record<DyeColor, string[]> = { blue: ["#2f5fa8", "#3f74bd", "#274d8c"], red: ["#b3342c", "#c4483a", "#9a2a30"], yellow: ["#d8aa2c", "#e2bb48", "#c4962a"], green: ["#3f8a4a", "#549c56", "#2f7340"], orange: ["#d2742c", "#de8a40", "#bd6424"], violet: ["#7a3f94", "#8d55a6", "#653080"] };
const ALL = Object.keys(DYES) as DyeColor[];
export interface ModeSave { v: 1; dyer?: string; tailor?: string; plants: number; color?: DyeColor; by?: string; since: number; until: number; worn: Record<string, DyeColor>; made: number; sold: number; chests?: boolean; last: number; eaten: number; old: DyeColor[] }

export class Mode {
  dyer?: string; tailor?: string; plants = 0; /** the colour of the moment, who started it */ color?: DyeColor; by?: string; worn: Record<string, DyeColor> = {}; made = 0; sold = 0; chests = false; eaten = 0; private since = 0; private until = 0; private last = -999; private old: DyeColor[] = []; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 443 + 17 + Math.floor(this.s.T)); }
  save(): ModeSave { return { v: 1, dyer: this.dyer, tailor: this.tailor, plants: this.plants, color: this.color, by: this.by, since: this.since, until: this.until, worn: this.worn, made: this.made, sold: this.sold, chests: this.chests, last: this.last, eaten: this.eaten, old: this.old }; }
  load(d?: ModeSave) { this.dyer = d?.dyer; this.tailor = d?.tailor; this.plants = d?.plants ?? 0; this.color = d?.color; this.by = d?.by; this.since = d?.since ?? 0; this.until = d?.until ?? 0; this.worn = d?.worn ?? {}; this.made = d?.made ?? 0; this.sold = d?.sold ?? 0; this.chests = d?.chests ?? false; this.last = d?.last ?? -999; this.eaten = d?.eaten ?? 0; this.old = d?.old ?? []; this.reseed(); }
  house() { return this.s.buildings.find((b) => b.kind === "faerberei" && b.construction === undefined); }
  private ag(id?: string): Agent | undefined { const a = id ? this.s.agents.get(id) : undefined; return a?.alive ? a : undefined; }
  private free(a: Agent) { const s = this.s; return s.age(a) >= 5 && !s.entw.isVisitor(a) && !["priest", "monk", "watchman"].includes(a.info.job); }
  mods(): Partial<Record<Lever, number>>[] { return this.house() ? [{ weben: 1.08, handel: 1.02, laune: 0.003 }] : []; }
  /** the shirt changes for everybody to see */
  private dress(a: Agent, hex: string) { a.info.look = { ...a.info.look, shirt: hex }; this.s.outbox.push({ type: "agentAdded", agent: a.info }); }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(); if (!this.house()) return; const L = s.living().filter((a) => this.free(a)); if (L.length < 5) return; for (const id of Object.keys(this.worn)) if (!this.ag(id)) delete this.worn[id];
    if (!this.ag(this.dyer) || !this.ag(this.tailor)) { const G = L.filter((a) => s.age(a) >= 18 && s.age(a) < 64 && a.info.id !== this.dyer && a.info.id !== this.tailor).sort((p, q) => this.fit(q) - this.fit(p)), had = this.dyer; if (!this.ag(this.dyer)) this.dyer = G.shift()?.info.id; if (!this.ag(this.tailor)) this.tailor = G.shift()?.info.id; const a = this.ag(this.dyer), b = this.ag(this.tailor); if (a && b && !had) s.addChron("event", T.open(a.info.name, b.info.name), [a.info.id, b.info.id], 0); }
    if (d >= this.until) this.trend(L, d); this.sew(L); s.economy.need("tuch", 6);
    if (d % 20 === 0 && s.nachbarn.towns.length && this.plants > 14 && s.economy.has("tuch", 5) && !s.krank.quarantine) { s.economy.take("tuch", 4); this.plants -= 6; this.sold += 4; const t = r.pick(s.nachbarn.towns); s.treasury += 26; t.stance = clamp(t.stance + 0.02, -1, 1); s.story("mode_verkauf", 60, "event", T.sold(t.name, T.color[this.color ?? "blue"]), [], 0); }
    const lv = s.reife.level("fashion"); if (lv > 0 && d - this.last > 50) { if (r.chance(MODE.moths * lv * (this.chests ? 0.25 : 1) * (s.season() === "summer" ? 1.8 : 1))) this.moths(); else if (this.color && r.chance(MODE.decent * lv)) this.decency(); }
  }
  private fit(a: Agent) { return (["weaver", "merchant"].includes(a.info.job) ? 0.7 : 0) + a.info.temperament.curiosity * 0.5 + (a.life?.skill ?? 0.3) * 0.4 + this.r.range(0, 0.2); }
  private trend(L: Agent[], d: number, god = false) {
    const s = this.s, r = this.r, rich = s.nachbarn.towns.length > 0, C = ALL.filter((c) => c !== this.color && !this.old.slice(-2).includes(c) && (c !== "violet" || rich)), was = this.color, c = r.pick(C.length ? C : ALL); const G = L.filter((a) => s.age(a) >= 15 && s.age(a) < 70); if (!G.length) return; const a = r.weighted(G, (x) => 0.1 + x.info.temperament.sociability + Math.max(0, s.drama.repOf(x)) * 1.5 + x.info.temperament.curiosity * 0.4);
    if (was) this.old = [...this.old, was].slice(-4); this.color = c; this.by = a.info.name; this.since = d; this.until = d + r.int(...MODE.season); this.wear(a, c); s.life.addJoy(a, 0.06); s.drama.addRep(a, 0.03); if (!god) s.addChron("event", was ? r.pick(T.trend)(a.info.name, T.color[c], T.color[was]) : T.first(a.info.name, T.color[c]), [a.info.id], 0);
  }
  private wear(a: Agent, c: DyeColor) { this.worn[a.info.id] = c; this.made++; this.dress(a, this.r.pick(DYES[c])); }
  /** a few new clothes a day; most people follow the fashion, stubborn ones do not */
  private sew(L: Agent[]) {
    const s = this.s, r = this.r, c = this.color, w = this.ag(this.tailor), f = this.ag(this.dyer); if (!c || !w || !f) return; const N = Object.values(this.worn).filter((x) => x === c).length / L.length, wants = r.shuffle(L.filter((a) => this.worn[a.info.id] !== c));
    const use = MODE.use * (s.entw.law("waid") ? 0.6 : 1); let n = 0; for (const a of wants) { if (n >= MODE.perDay || this.plants < use || !s.economy.has("tuch", 2)) break; const kid = s.age(a) < 14; if ((!kid && a.coins < MODE.price * 2) || !r.chance(0.02 + a.info.temperament.sociability * 0.1 * (0.4 + N) + (this.worn[a.info.id] ? 0 : 0.05) - a.info.temperament.stubbornness * 0.04)) continue; n++; this.plants -= use; s.economy.take("tuch", MODE.cloth); if (!kid) { a.coins -= MODE.price; w.coins += MODE.price * 0.5; f.coins += MODE.price * 0.5; }
      this.wear(a, r.chance(0.12 + a.info.temperament.stubbornness * 0.2) ? r.pick(ALL.filter((x) => x !== "violet")) : c); s.life.addJoy(a, 0.02); }
    if (N > 0.5) s.story("mode_alle", 120, "misc", T.everybody(T.color[c]), [], 0);
  }
  // ------------------------------------------------------------ hardship
  private moths() {
    const s = this.s, r = this.r, V = r.shuffle(Object.keys(this.worn)).slice(0, 4 + Math.round(6 * s.reife.level("fashion"))); this.last = s.dayAbs(); this.eaten++; s.economy.scale("tuch", 0.55); s.economy.scale("wolle", 0.8); for (const id of V) { const a = this.ag(id); if (!a) continue; delete this.worn[id]; this.dress(a, MODE.grey); s.setEmotion(a, "sadness", 0.5); s.life.addJoy(a, -0.02); } const a = this.ag(V[0]); s.addChron("event", r.pick(T.moths)(a?.info.name ?? T.somebody, V.length), a ? [a.info.id] : [], 0); if (!this.chests && !s.drama.hasMotion("mode_truhen")) s.drama.motion({ kind: "ext", ext: "mode_truhen", prio: 4 });
  }
  private decency() {
    const s = this.s, r = this.r, L = s.living().filter((a) => this.free(a) && s.age(a) >= 16), O = L.filter((a) => s.age(a) > 50 && this.worn[a.info.id] !== this.color), Y = L.filter((a) => s.age(a) < 32 && this.worn[a.info.id] === this.color); if (!O.length || !Y.length) return; this.last = s.dayAbs(); const a = r.pick(O), b = r.pick(Y);
    for (const o of O.slice(0, 8)) for (const y of Y.slice(0, 8)) if (r.chance(0.4)) { s.setRel(o, y, (o.rel[y.info.id] ?? 0) - 0.08); s.setRel(y, o, (y.rel[o.info.id] ?? 0) - 0.08); } s.setEmotion(a, "anger", 0.6); s.setEmotion(b, "anger", 0.6); s.addChron("conflict", r.pick(T.decent)(a.info.name, b.info.name, T.color[this.color!]), [a.info.id, b.info.id], 0);
  }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.mode_truhen = { text: () => T.motion(MODE.chests), lean: (a) => (a.info.id === this.tailor || a.info.job === "weaver" ? 0.8 : 0.1) + (this.worn[a.info.id] ? 0.2 : 0) + (s.treasury > 250 ? 0.1 : -0.3), apply: (_q, pass) => { if (!pass || s.treasury < MODE.chests) return T.motionNo; s.treasury -= MODE.chests; this.chests = true; return T.motionYes; } };
  }
  /** sim.decide: gathering dye plants, work at the vats and with the needle */
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, b = this.house(), h = s.hour(); if (!b || h < 8 || h >= 19 || s.age(a) < 8 || s.entw.isVisitor(a) || s.stormUntil > s.T) return false; const { inside, outside } = s.taskHelpers(a);
    if ((a.info.id === this.dyer || a.info.id === this.tailor) && r.chance(0.35)) { const dye = a.info.id === this.dyer; s.assign(a, dye && r.chance(0.5) ? outside(s.neighbourTiles(b.door, 1), "working", r.range(60, 120), T.workWalk, r.pick(T.dye), { kind: "faerben" }) : inside(b, "working", r.range(60, 120), T.workWalk, r.pick(dye ? T.dye : T.sew), { kind: "faerben" })); return true; }
    const S = s.season(); if (this.plants >= MODE.cap || S === "winter" || !r.chance(MODE.plant * (S === "summer" ? 1.4 : 0.7))) return false; const c = s.taskHelpers(a).home.door, L = s.tiles.meadow.filter((p) => Math.abs(p.x - c.x) < 14 && Math.abs(p.y - c.y) < 14); if (!L.length) return false;
    s.assign(a, outside(L, "working", r.range(40, 80), T.plantWalk, r.pick(T.plant), { kind: "faerberpflanzen", onDone: (x) => { this.plants = Math.min(MODE.cap, this.plants + 2); s.life.addJoy(x, 0.006); x.coins += 0.5; } })); return true;
  }
  god(ev: "moths" | "new_fashion") {
    const s = this.s; if (ev === "moths") { if (Object.keys(this.worn).length) { this.moths(); return; } s.economy.scale("wolle", 0.8); s.addChron("event", T.sock, [], 0); return; }
    const L = s.living().filter((a) => this.free(a)); this.trend(L, s.dayAbs(), true); if (!this.color) return; for (const a of this.r.shuffle(L).slice(0, Math.ceil(L.length * 0.4))) { this.wear(a, this.color); s.life.addJoy(a, 0.03); } for (const t of s.nachbarn.towns) t.stance = clamp(t.stance + 0.04, -1, 1); s.addChron("festival", T.craze(this.by!, T.color[this.color], s.nachbarn.towns.length ? this.r.pick(s.nachbarn.towns).name : undefined), [], 0);
  }
  notes(a: Agent): string[] { const id = a.info.id, c = this.worn[id]; return [...(id === this.dyer && this.house() ? [T.noteDyer] : []), ...(id === this.tailor && this.house() ? [T.noteTailor] : []), ...(c ? [T.note(T.color[c], c === this.color)] : [])]; }
  view(): FashionView | undefined {
    if (!this.color) return undefined; const c = this.color, W = Object.values(this.worn), a = this.ag(this.dyer), b = this.ag(this.tailor); return { color: c, hex: DYES[c][0]!, by: this.by ?? "", worn: W.filter((x) => x === c).length, dyed: W.length, plants: Math.round(this.plants), sold: this.sold, ...(this.house() && a ? { dyer: a.info.name } : {}), ...(this.house() && b ? { tailor: b.info.name } : {}), ...(this.eaten ? { eaten: this.eaten } : {}), ...(this.chests ? { chests: true as const } : {}) };
  }
}
