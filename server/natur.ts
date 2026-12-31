// [Country] The map-maker, a nature reserve and the botanical garden (server/natur.ts, class Natur, sim.natur).
//  • Map-maker (70 people, a third of the map explored): somebody draws the whole country, one sheet for every landscape the village knows and one for every neighbour
//    town. The sheets hang on a board near the square.
//  • Nature reserve (80 people): the council is asked to leave one beautiful place alone. No tree is felled there; people walk its path and count birds.
//  • Project `botanik` (100 people): a garden with six beds, one for each landscape. Plants are brought home from the land; once a year the queen of the night opens.
//  • Hardship, gate "poacher" (reife.ts): somebody sets snares in the reserve or digs up the rarest plant. The council may pay for a watch.
//    God mode: `poachers` and `rare_bloom`. Law `artenvielfalt`: many kinds hold each other up.
import { DAYS_PER_YEAR, type NatureView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { LANDSCAPES, landOfTile, type Landscape } from "../shared/landscape.ts";
import { alive, choose } from "./amt.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/natur.ts";

export const NATUR = { map: { people: 70, known: 0.33, work: 420, look: 0.12, tiles: 30 }, park: { people: 80, chance: 0.02, r: 5, far: 10, reach: 45, again: 180, look: 0.03, wild: 45 }, garden: { work: 160, look: 0.06, visit: 0.02, bloom: 150 }, poach: { chance: 0.014, pause: 60, price: 45, safe: 0.15 } };
type P = { x: number; y: number };
export interface NaturSave { v: 1; who?: string; sheets: string[]; draw: number; board?: P; park?: P & { since: number }; asked: number; site?: P; walks: number; beds: Landscape[]; seek: number; bloom: number; poached: number; last: number; watch?: boolean }

export class Natur {
  who?: string; /** landscapes and ids of towns that are drawn */ sheets: string[] = []; private draw = 0; board?: P; park?: NaturSave["park"]; private asked = -999; private site?: P; walks = 0; beds: Landscape[] = []; private seek = 0; /** day of the night in which the queen opens */ bloom = -1; poached = 0; private last = -999; watch = false;
  private r = new Rng(1); private registered = false; private known?: { day: number; L: Landscape[] }; private went = new Set<string>(); private wentDay = -1;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 557 + 89 + Math.floor(this.s.T)); }
  save(): NaturSave { return { v: 1, who: this.who, sheets: this.sheets, draw: this.draw, board: this.board, park: this.park, asked: this.asked, site: this.site, walks: this.walks, beds: this.beds, seek: this.seek, bloom: this.bloom, poached: this.poached, last: this.last, watch: this.watch }; }
  load(d?: NaturSave) { this.who = d?.who; this.sheets = d?.sheets ?? []; this.draw = d?.draw ?? 0; this.board = d?.board; this.park = d?.park; this.asked = d?.asked ?? -999; this.site = d?.site; this.walks = d?.walks ?? 0; this.beds = d?.beds ?? []; this.seek = d?.seek ?? 0; this.bloom = d?.bloom ?? -1; this.poached = d?.poached ?? 0; this.last = d?.last ?? -999; this.watch = d?.watch ?? false; this.known = undefined; this.went.clear(); this.reseed(); }
  mods(): Partial<Record<Lever, number>>[] { const n = this.sheets.length; return [...(n ? [{ erkunden: 1 + Math.min(0.08, n * 0.01), handel: 1 + Math.min(0.04, n * 0.005) }] : []), ...(this.park ? [{ gesund: 0.98, jagd: 1.03 }] : []), ...(this.beds.length ? [{ sammeln: 1 + this.beds.length * 0.01, ...(this.beds.length > 3 ? { forschung: 1.03 } : {}) }] : [])]; }
  garden() { return this.s.buildings.find((b) => b.kind === "botanik" && !b.construction); }
  /** forst.ts: nobody fells a tree in the reserve */
  inside(x: number, y: number) { const p = this.park; return !!p && Math.hypot(p.x - x, p.y - y) <= NATUR.park.r; }
  private center() { return this.s.tiles.plaza[0] ?? { x: 26, y: 22 }; }
  /** landscapes of which people know a good piece, worked out once a day */
  lands(): Landscape[] { const s = this.s, d = s.dayAbs(); if (this.known?.day === d) return this.known.L; const m = s.map, n = new Map<Landscape, number>(); if (!m.zones) n.set(m.land ?? "valley", 999); else for (let i = 0; i < m.terrain.length; i++) if (s.land.isKnown(i)) { const l = landOfTile(m, i); n.set(l, (n.get(l) ?? 0) + 1); } const L = LANDSCAPES.filter((l) => (n.get(l) ?? 0) >= NATUR.map.tiles); this.known = { day: d, L }; return L; }
  private missing(): string[] { return [...this.lands(), ...this.s.nachbarn.towns.map((t) => t.id)].filter((x) => !this.sheets.includes(x)); }
  private label(x: string) { return this.s.nachbarn.town(x)?.name ?? T.lands[x as Landscape] ?? x; }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(), n = s.reife.people(), M = NATUR.map, K = NATUR.park, H = NATUR.poach, doy = d % DAYS_PER_YEAR;
    if (n >= M.people && s.land.exploredShare() >= M.known) { let a = alive(s, this.who); if (a && s.age(a) > 72) a = this.who = undefined; if (!a) { a = choose(s, r, (x) => x.info.temperament.curiosity * 0.6 + x.info.conscience * 0.2, ["scholar", "merchant", "hunter"], [18, 62]); if (a) { const was = this.sheets.length; this.who = a.info.id; this.board ??= this.place(); s.addChron("event", (was ? T.heir : T.first)(a.info.name), [a.info.id], 0); } } }
    if (!this.park && n >= K.people && d - this.asked > K.again && !s.drama.hasMotion("natur_park") && r.chance(K.chance)) { const at = this.beauty(); if (at) { this.site = at; this.asked = d; s.drama.motion({ kind: "ext", ext: "natur_park", prio: 2 }); } }
    if (this.garden() && this.beds.length > 1 && doy === NATUR.garden.bloom) this.open(false);
    const lv = s.reife.level("poacher") * (this.watch ? H.safe : 1); if (lv > 0 && (this.park || this.beds.length) && d - this.last > H.pause && r.chance(H.chance * lv)) this.poach();
  }
  /** a free place beside the square for the board */
  private place(): P | undefined { const s = this.s, m = s.map, W = m.width, L = s.tiles.plaza, c = this.center(); let best: P | undefined, v = 1e9; for (let j = -9; j <= 9; j++) for (let i = -9; i <= 9; i++) { const x = c.x + i, y = c.y + j, k = y * W + x; if (x < 1 || y < 1 || !["grass", "meadow", "sand"].includes(m.terrain[k] ?? "") || s.blocked[k] || s.buildings.some((b) => x >= b.x - 1 && x <= b.x + b.w && y >= b.y - 1 && y <= b.y + b.h) || m.props.some((p) => Math.hypot(p.x - x - 0.5, p.y - y - 0.5) < 1)) continue; const q = Math.min(...L.map((p) => Math.hypot(p.x - x, p.y - y))); if (q < v) { v = q; best = { x, y }; } } return best; }
  /** the finest piece of land without people: trees, water, meadow and rock close together */
  private beauty(): P | undefined {
    const s = this.s, m = s.map, W = m.width, c = this.center(), K = NATUR.park; let best: P | undefined, v = 0; for (let y = K.r + 1; y < m.height - K.r - 1; y += 2) for (let x = K.r + 1; x < W - K.r - 1; x += 2) { if (!s.land.isKnown(y * W + x) || m.terrain[y * W + x] === "water") continue; const far = Math.hypot(x - c.x, y - c.y); if (far > K.reach || s.buildings.some((b) => Math.hypot(b.x + b.w / 2 - x, b.y + b.h / 2 - y) < K.far)) continue; const n: Record<string, number> = {}; let bad = false; for (let j = -K.r; j <= K.r && !bad; j++) for (let i = -K.r; i <= K.r; i++) if (Math.hypot(i, j) <= K.r) { const t = m.terrain[(y + j) * W + x + i]!; if (t === "field" || t === "plaza" || t === "road") { bad = true; break; } n[t] = (n[t] ?? 0) + 1; } if (bad || (n.water ?? 0) > 40) continue;
      const q = Math.min(30, n.forest ?? 0) + Math.min(14, n.water ?? 0) * 1.2 + Math.min(20, n.meadow ?? 0) + Math.min(8, n.rock ?? 0) - far * 0.15 + this.r.next() * 3; if (q > v) { v = q; best = { x, y }; } } return best;
  }
  private poach() {
    const s = this.s; this.last = s.dayAbs(); this.poached++; const flower = this.beds.length > 1 && (!this.park || this.r.chance(0.5)); if (flower) { const l = this.r.pick(this.beds); this.beds = this.beds.filter((x) => x !== l); s.addChron("conflict", s.chronist.say("wilderer_blume", T.dug.map((f) => f(T.plants[l]))), [], 4); } else s.addChron("conflict", s.chronist.say("wilderer", T.snares), [], 4); for (const a of s.living()) if (a.info.conscience > 0.6) s.setEmotion(a, "anger", 0.4);
    if (!this.watch && !s.drama.hasMotion("natur_wacht")) s.drama.motion({ kind: "ext", ext: "natur_wacht", prio: 3 });
  }
  private open(god: boolean) { const s = this.s; this.bloom = s.dayAbs(); this.went.clear(); s.addChron(god ? "festival" : "event", s.chronist.say("koenigin", T.bloom), [], god ? 0 : 1); }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s, c = NATUR.poach.price;
    s.drama.extMotions.natur_park = { text: () => T.park, lean: (a) => a.info.conscience * 0.4 + a.info.temperament.curiosity * 0.3 - (["woodcutter", "carpenter", "charcoaler"].includes(a.info.job) ? 0.35 : 0) - 0.1, apply: (_q, pass) => { if (!pass || !this.site) { this.site = undefined; return T.parkNo; } this.park = { ...this.site, since: s.dayAbs() }; this.site = undefined; for (const a of s.living()) s.life.addJoy(a, 0.02); return T.parkYes; } };
    s.drama.extMotions.natur_wacht = { text: () => T.guard(c), lean: (a) => a.info.conscience * 0.5 + (["hunter", "watchman"].includes(a.info.job) ? 0.2 : 0) + (s.treasury > c * 2.5 ? 0.05 : -0.35) - 0.1, apply: (_q, pass) => { if (!pass || s.treasury < c) return T.guardNo; s.treasury -= c; this.watch = true; return T.guardYes; } };
  }

  /** sim.decide, before work: draws the country, looks for plants, walks in the reserve, waits for the queen of the night */
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, h = s.hour(), age = s.age(a), d = s.dayAbs(), id = a.info.id; if (h < 7 || h > 23 || s.stormUntil > s.T || age < 6 || s.krank.of(a) || s.krank.quarantine || s.entw.isVisitor(a) || a.inside?.startsWith("@")) return false; if (this.wentDay !== d) { this.wentDay = d; this.went.clear(); }
    const { outside } = s.taskHelpers(a), garden = () => this.garden(), busy = (k: string) => s.living().filter((x) => x.task?.kind === k).length;
    if (this.bloom === d && h >= 19.5 && h < 22.5 && age >= 8 && !this.went.has(id) && r.chance(0.2) && busy("koenigin") < 20) { const G = garden(), L = G ? s.neighbourTiles(G.door, 2) : []; if (L.length) { this.went.add(id); s.assign(a, outside(L, "idle", r.range(60, 110), T.queenWalk, r.pick(T.queenDo), { kind: "koenigin", onDone: (x) => { s.life.addJoy(x, 0.07); s.remember(x, T.memQueen); } })); return true; } }
    if (h > 18.5) return false; if (id === this.who && !this.went.has(id) && r.chance(NATUR.map.look) && this.missing().length) { const L = s.neighbourTiles({ x: Math.floor(a.x), y: Math.floor(a.y) }, 6); const min = r.range(100, 180); if (L.length) { this.went.add(id); s.assign(a, outside(L, "exploring", min, T.drawWalk, r.pick(T.drawDo), { kind: "karte", carryDo: "tools", onDone: (x) => this.sketch(x, min) })); return true; } }
    if (a.workId && s.workHours(a).inWork) return false;
    if (age >= 14 && age < 70 && r.chance(NATUR.garden.look * (0.3 + a.info.temperament.curiosity)) && garden() && this.beds.length < this.lands().length && s.season() !== "winter" && busy("pflanzensuche") < 3) { const L = s.neighbourTiles({ x: Math.floor(a.x), y: Math.floor(a.y) }, 7), min = r.range(50, 90); if (L.length) { s.assign(a, outside(L, "exploring", min, T.seekWalk, r.pick(T.seekDo), { kind: "pflanzensuche", onDone: (x) => this.found(x, min) })); return true; } }
    if (this.went.has(id)) return false; const K = this.park, go = (p: P, k: string, walk: string, act: readonly string[], done: () => void) => { const L = s.neighbourTiles(p, 3); if (!L.length) return false; this.went.add(id); s.assign(a, outside(L, "exploring", r.range(40, 90), walk, r.pick(act), { kind: k, onDone: (x) => { s.life.addJoy(x, 0.04); x.needs.curiosity = clamp(x.needs.curiosity - 0.35); done(); } })); return true; };
    if (K && Math.hypot(K.x - a.x, K.y - a.y) < 55 && r.chance(NATUR.park.look) && go(K, "naturpfad", T.pathWalk, T.pathDo, () => { this.walks++; })) return true; if (!this.beds.length || !r.chance(NATUR.garden.visit)) return false; const G = garden(); return !!G && go(G.door, "botanik", T.gardenWalk, T.gardenDo, () => {});
  }
  private sketch(a: Agent, min: number) { const s = this.s, L = this.missing(); if (!L.length) return; this.draw += min; if (this.draw < NATUR.map.work) return; this.draw = 0; const x = L[0]!; this.sheets.push(x); this.board ??= this.place(); a.coins += 4; s.life.addJoy(a, 0.05); s.drama.addRep(a, 0.02); const all = L.length === 1 && this.sheets.length > 2; s.addChron(all ? "festival" : "event", all ? T.whole(a.info.name, this.sheets.length) : s.chronist.say("blatt", T.sheet.map((f) => f(a.info.name, this.label(x)))), [a.info.id], all ? 0 : 4); }
  private found(a: Agent, min: number) { const s = this.s, L = this.lands().filter((l) => !this.beds.includes(l)); if (!L.length) return; this.seek += min; if (this.seek < NATUR.garden.work) return; this.seek = 0; const l = this.r.pick(L); this.beds.push(l); s.life.addJoy(a, 0.05); s.addChron("event", s.chronist.say("beet", T.bed.map((f) => f(a.info.name, T.plants[l]))), [a.info.id], 1); }
  god(ev: "poachers" | "rare_bloom") { const s = this.s; if (ev === "poachers") { if (this.park || this.beds.length > 1) this.poach(); else s.addChron("event", T.farPoach, [], 0); return; } if (this.garden()) { if (!this.beds.length) this.beds.push(this.lands()[0] ?? "valley"); this.open(true); } else s.addChron("event", T.farBloom, [], 0); for (const a of s.living()) s.life.addJoy(a, 0.02); }
  view(): NatureView | undefined {
    const s = this.s, a = alive(s, this.who), G = this.garden(); if (!a && !this.sheets.length && !this.park && !G) return undefined;
    return { ...(a ? { mapper: a.info.name } : {}), sheets: this.sheets.map((x) => this.label(x)), left: this.missing().length, ...(this.board ? { board: [this.board.x, this.board.y] as [number, number] } : {}), ...(this.park ? { park: [this.park.x, this.park.y, NATUR.park.r] as [number, number, number], walks: this.walks } : {}), ...(G ? { beds: this.beds, plants: this.beds.map((l) => T.plants[l]) } : {}), ...(this.bloom === s.dayAbs() ? { bloom: true as const } : {}), ...(this.poached ? { poached: this.poached } : {}), ...(this.watch ? { watch: true as const } : {}) };
  }
}
