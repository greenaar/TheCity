// [Wild] The animals of the woods in real numbers (server/wild.ts, class Wild, sim.wild).
//  • Deer, boar, hares and foxes live from the land: forest and meadow set how many there can be (`room`), young come in spring and summer.
//  • Hunting and poaching take animals. Few animals mean empty-handed hunters, many mean good meat. Cleared forest leaves less room.
//  • When the woods are nearly empty the council may declare a closed season; hunters then only take hares.
//  • Too few deer also make the wolves come closer (drama.ts).
//  • Hardship, gate "vermin" (reife.ts): boar in the fields, foxes in the henhouse. More of them the more animals there are.
import type { WildView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import { DAYS_PER_YEAR } from "../shared/protocol.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/wild.ts";

export type Beast = "deer" | "boar" | "hare" | "fox"; const ALL: Beast[] = ["deer", "boar", "hare", "fox"];
export const WILD = {
  /** tiles one animal needs; growth per day in the season with young */
  deer: { tiles: 11, grow: 0.03 }, boar: { tiles: 26, grow: 0.032 }, hare: { tiles: 9, grow: 0.03 }, fox: { tiles: 70, grow: 0.014 },
  /** meat a hunter brings home per animal */ meat: { deer: 20, boar: 26, hare: 2 }, start: 0.8, scarce: 0.3, ban: 150, again: 200, boar_: 0.02, fox_: 0.02, eats: 0.012,
};
export interface WildSave { v: 1; n: Record<Beast, number>; ban?: number; asked: number; taken: number; seen: number }

export class Wild {
  n: Record<Beast, number> = { deer: 0, boar: 0, hare: 0, fox: 0 }; /** closed season until this day */ ban?: number; taken = 0;
  private asked = -999; private cache?: { day: number; room: Record<Beast, number> }; private r = new Rng(1); private registered = false; private set = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 257 + 37 + Math.floor(this.s.T)); this.cache = undefined; }
  save(): WildSave { return { v: 1, n: Object.fromEntries(ALL.map((k) => [k, Math.round(this.n[k] * 100) / 100])) as Record<Beast, number>, ban: this.ban, asked: this.asked, taken: Math.round(this.taken), seen: 1 }; }
  load(d?: WildSave) { this.set = !!d; this.n = { deer: 0, boar: 0, hare: 0, fox: 0, ...d?.n }; this.ban = d?.ban; this.asked = d?.asked ?? -999; this.taken = d?.taken ?? 0; this.reseed(); }
  /** how many the land can feed; people nearby keep them away */
  room(): Record<Beast, number> {
    const s = this.s, d = s.dayAbs(); if (this.cache && d - this.cache.day < 10 && d >= this.cache.day) return this.cache.room;
    let f = 0, m = 0; for (const t of s.map.terrain) if (t === "forest") f++; else if (t === "meadow" || t === "grass") m++;
    const room = { deer: f / WILD.deer.tiles, boar: f / WILD.boar.tiles, hare: (m * 0.7 + f * 0.2) / WILD.hare.tiles, fox: (f + m * 0.3) / WILD.fox.tiles }; this.cache = { day: d, room }; return room;
  }
  private init() { if (this.set) return; this.set = true; const R = this.room(); for (const k of ALL) this.n[k] = R[k] * WILD.start; }
  /** 0..1.2: how full the woods are of game */
  plenty(): number { this.init(); const R = this.room(); return clamp((this.n.deer / Math.max(1, R.deer)) * 0.7 + (this.n.boar / Math.max(1, R.boar)) * 0.3, 0, 1.2); }
  closed() { return this.ban !== undefined && this.s.dayAbs() < this.ban; }
  daily() {
    const s = this.s, d = s.dayAbs(), doy = d % DAYS_PER_YEAR, R = this.room(); this.init(); this.register();
    for (const k of ALL) { const c = Math.max(1, R[k]), young = doy >= 20 && doy < 170 ? 1 : 0; this.n[k] = Math.max(0, this.n[k] + WILD[k].grow * young * this.n[k] * (1 - this.n[k] / c) - (this.n[k] > c ? (this.n[k] - c) * 0.02 : 0) - (doy >= 270 && !young ? this.n[k] * 0.0008 : 0)); if (this.n[k] < c * 0.04) this.n[k] = Math.min(c * 0.04, this.n[k] + 0.02); /* strays from beyond the map */ }
    this.n.hare = Math.max(0, this.n.hare - this.n.fox * WILD.eats * this.n.hare / Math.max(1, R.hare)); // the fewer hares, the harder they are to find
    if (this.ban !== undefined && d >= this.ban) { this.ban = undefined; s.addChron("misc", T.open(Math.round(this.n.deer)), [], 0); }
    const p = this.plenty(); if (p < WILD.scarce && !this.closed() && d - this.asked > WILD.again && !s.drama.hasMotion("wild_schonzeit") && !s.land.ration) { this.asked = d; s.addChron("event", T.empty, [], 0); const by = s.living().find((a) => a.info.job === "forester") ?? s.living().find((a) => a.info.job === "hunter"); s.drama.motion({ kind: "ext", ext: "wild_schonzeit", prio: 3, by: by?.info.id }); }
    const lv = s.reife.level("vermin"); if (lv) { if (this.r.chance(WILD.boar_ * lv * this.n.boar / Math.max(1, R.boar))) this.boars(this.r.int(1, 2)); if (this.r.chance(WILD.fox_ * lv * this.n.fox / Math.max(1, R.fox))) this.foxes(); }
  }
  /** a hunter comes home (life.ts): factor on the catch, and the animals are gone */
  hunt(food: number): number {
    this.init(); const shut = this.closed(), f = shut ? 0.35 : clamp(0.25 + this.plenty() * 0.95, 0.25, 1.15), meat = food * f / 1.2; this.taken++;
    if (shut || this.r.chance(0.3)) this.take("hare", meat / WILD.meat.hare * 0.4); else if (this.r.chance(this.n.boar / Math.max(1, this.n.boar + this.n.deer))) this.take("boar", meat / WILD.meat.boar); else this.take("deer", meat / WILD.meat.deer);
    return f;
  }
  take(k: Beast, n: number) { this.init(); this.n[k] = Math.max(0, this.n[k] - n); }
  /** hungry wolves come closer (weight of the event in drama.ts) */
  wolves() { return 1 + Math.max(0, 0.6 - this.plenty()) * 1.5; }
  private boars(n: number) { const s = this.s, hit = s.economy.trample(n, 0.7, 0.85); if (hit) s.story("wildschweine", 14, "event", T.boars(s.living().some((a) => a.info.job === "hunter") && !this.closed()), [], 0); }
  private foxes() { const s = this.s, f = s.buildings.filter((b) => b.kind === "farm"), b = f.length ? this.r.pick(f) : undefined; if (!b) return; const m = Math.min(s.economy.stock().fleisch, 4); if (m > 0) s.economy.take("fleisch", m); s.story("fuchs", 25, "misc", T.fox(b.name), [], 0); }
  private register() {
    if (this.registered) return; this.registered = true; const s = this.s;
    s.drama.extMotions.wild_schonzeit = { text: () => T.motion, lean: (a: Agent) => (a.info.job === "hunter" ? -0.5 : a.info.job === "forester" || a.info.job === "shepherd" ? 0.6 : 0.1) + a.info.conscience * 0.4 + (a.beliefs.Neues ?? 0) * 0.15 - (s.land.storeDays() < 20 ? 0.4 : 0), apply: (_q, pass) => { if (pass) this.ban = s.dayAbs() + WILD.ban; return pass ? T.motionYes : T.motionNo; } };
  }
  god(ev: "boars" | "game_returns") {
    const s = this.s, R = this.room(); this.init(); if (ev === "game_returns") { for (const k of ["deer", "boar", "hare"] as const) this.n[k] = Math.max(this.n[k], R[k] * 0.95); for (const a of s.living()) if (a.info.job === "hunter" || a.info.job === "forester") s.setEmotion(a, "joy", 0.7); s.addChron("event", T.returns, [], 0); return; }
    this.n.boar = Math.max(this.n.boar, R.boar); s.economy.trample(4, 0.6, 0.8); s.addChron("event", T.boarsGod, [], 0);
  }
  view(): WildView { this.init(); const R = this.room(); return { deer: Math.round(this.n.deer), boar: Math.round(this.n.boar), hare: Math.round(this.n.hare), fox: Math.round(this.n.fox), plenty: Math.round(this.plenty() * 100), room: Math.round(R.deer), ...(this.closed() ? { closed: this.ban! - this.s.dayAbs() } : {}) }; }
}
