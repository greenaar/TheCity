// [Children's camp] Four days without washing (server/zeltlager.ts, class Zeltlager, sim.zeltlager).
//  • From 60 people and six children on, every summer: tents on a meadow outside, an adult with a lot of patience, knots, a fire, stories in the evening. The
//    children really stay there overnight. For what they learn they get badges.
//  • Hardship, gate "camp" (reife.ts): a storm at night takes the tents, and everybody walks home in the dark, wet and very proud. The council may pay for better
//    canvas. God mode: `camp_storm` and `campfire_night`.
import type { CampView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import { alive } from "./amt.ts";
import { Rng, clamp } from "./rng.ts";
import { freeSpot } from "./platz.ts";
import { T } from "./text/zeltlager.ts";

export const LAGER = { people: 60, kids: 6, most: 12, age: [7, 15] as const, from: 105, to: 160, days: 4, size: 4, reach: [9, 26] as const, far: 48, badges: 6, storm: 0.14, cost: 50, safe: 0.12, sick: 0.35 };
interface Camp { from: number; until: number; x: number; y: number; lead: string; kids: string[]; sick?: boolean }
export interface LagerSave { v: 1; camp?: Camp; next: number; n: number; badges: Record<string, number[]>; storms: number; canvas?: boolean }

export class Zeltlager {
  camp?: Camp; n = 0; /** child → what it can do, index into T.badge */ badges: Record<string, number[]> = {}; storms = 0; canvas = false; private next = 0; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 733 + 239 + Math.floor(this.s.T)); }
  save(): LagerSave { return { v: 1, camp: this.camp, next: this.next, n: this.n, badges: this.badges, storms: this.storms, canvas: this.canvas }; }
  load(d?: LagerSave) { this.camp = d?.camp; this.next = d?.next ?? 0; this.n = d?.n ?? 0; this.badges = d?.badges ?? {}; this.storms = d?.storms ?? 0; this.canvas = d?.canvas ?? false; this.reseed(); }
  /** freizeit.ts: nobody builds or plants between the tents */
  at(x: number, y: number) { const c = this.camp; return !!c && x >= c.x && y >= c.y && x < c.x + LAGER.size && y < c.y + LAGER.size; }
  here(a: Agent) { const c = this.camp; return !!c && (c.lead === a.info.id || c.kids.includes(a.info.id)); }
  private kids() { const s = this.s; return s.living().filter((a) => s.age(a) >= LAGER.age[0] && s.age(a) < LAGER.age[1] + 1 && !s.krank.of(a) && !s.entw.isVisitor(a) && !a.inside?.startsWith("@")); }
  /** naechste.ts */
  children() { return this.kids().length; }
  private tiles() { const c = this.camp!, L = []; for (let y = c.y; y < c.y + LAGER.size; y++) for (let x = c.x; x < c.x + LAGER.size; x++) if (this.s.walkable(y * this.s.map.width + x)) L.push({ x, y }); return L; }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(), y = d % 360, c = this.camp; if (c) { c.kids = c.kids.filter((id) => alive(s, id)); if (!alive(s, c.lead) || c.kids.length < 2 || s.krank.quarantine) { this.camp = undefined; return; } if (d >= c.until) { this.end(c); return; } this.lesson(c); if (d > c.from && s.reife.level("camp") > 0 && r.chance(LAGER.storm * s.reife.level("camp") * (this.canvas ? LAGER.safe : 1))) this.storm(); return; }
    if (d < this.next || y < LAGER.from || y > LAGER.to || s.krank.quarantine || s.land.ration > 0 || s.stormUntil > s.T || s.reife.people() < LAGER.people) return; this.start(d);
  }
  private start(d: number): boolean {
    const s = this.s, r = this.r, K = this.kids(); if (K.length < LAGER.kids) return false; const M = s.tiles.plaza, C = M[Math.floor(M.length / 2)] ?? s.buildings[0]!.door, p = freeSpot(s, LAGER.size, LAGER.size, C, ...LAGER.reach) ?? freeSpot(s, LAGER.size, LAGER.size, C, LAGER.reach[1], LAGER.far) /* a big town: they walk further */, L = s.living().filter((a) => s.age(a) >= 20 && s.age(a) < 60 && !s.krank.of(a) && !s.entw.isVisitor(a) && !a.inside?.startsWith("@") && !["priest", "innkeeper", "healer", "monk"].includes(a.info.job) && !s.living().some((x) => x.info.homeId === a.info.homeId && s.age(x) < 5)); if (!p || !L.length) return false;
    const a = r.weighted(L, (x) => 0.1 + x.info.temperament.sociability * 0.5 + (["teacher", "forester", "hunter", "explorer"].includes(x.info.job) ? 0.8 : 0)), kids = [...K].sort((x, z) => (this.badges[x.info.id]?.length ?? 0) - (this.badges[z.info.id]?.length ?? 0)).slice(0, LAGER.most); this.next = d + 300; this.n++; this.camp = { from: d, until: d + LAGER.days, ...p, lead: a.info.id, kids: kids.map((x) => x.info.id) };
    for (const x of kids) s.life.addJoy(x, 0.06); s.addChron("festival", s.chronist.say("camp_start", T.start.map((f) => f(a.info.name, kids.length))), [a.info.id], 0); return true;
  }
  /** a badge for somebody, and somebody who would rather be at home */
  private lesson(c: Camp) { const s = this.s, r = this.r; for (let i = 0; i < 2; i++) { const id = r.pick(c.kids), a = alive(s, id), have = (this.badges[id] ??= []), L = T.badge.map((_, k) => k).filter((k) => !have.includes(k)); if (!a || !L.length) continue; const k = r.pick(L); have.push(k); s.life.addJoy(a, 0.05); if (!i) s.story("lager_abzeichen", 2, "misc", s.chronist.say("camp_badge", T.badges.map((f) => f(a.info.name, T.badge[k]!))), [id], 0); }
    if (!c.sick && r.chance(LAGER.sick)) { const a = alive(s, r.pick(c.kids)), l = alive(s, c.lead); c.sick = true; if (a && l) { s.setRel(a, l, (a.rel[l.info.id] ?? 0) + 0.15); s.addChron("misc", s.chronist.say("camp_homesick", T.home.map((f) => f(a.info.name, l.info.name))), [a.info.id, l.info.id], 0); } } }
  private end(c: Camp) { const s = this.s, l = alive(s, c.lead); this.camp = undefined; for (const id of c.kids) { const a = alive(s, id); if (!a) continue; s.life.addJoy(a, 0.05); for (const o of c.kids) { const b = alive(s, o); if (b && b !== a) s.setRel(a, b, (a.rel[o] ?? 0) + 0.06); } } if (l) { s.drama.addRep(l, 0.04); l.needs.energy = Math.min(l.needs.energy, 0.3); } s.addChron("festival", s.chronist.say("camp_end", T.end.map((f) => f(l?.info.name ?? "?", c.kids.length))), l ? [l.info.id] : [], 0); if (s.dayAbs() % 60 === 7) for (const id of Object.keys(this.badges)) if (!alive(s, id)) delete this.badges[id]; }
  // ------------------------------------------------------------ hardship
  private storm() { const s = this.s, c = this.camp, l = alive(s, c?.lead); if (!c || !l) return; this.storms++; this.camp = undefined; for (const id of [...c.kids, c.lead]) { const a = alive(s, id); if (!a) continue; s.setEmotion(a, "fear", 0.5); s.life.addJoy(a, -0.03); if (a.task && ["lager", "sleep"].includes(a.task.kind)) a.task.until = s.T; } s.addChron("event", s.chronist.say("camp_storm", T.storm.map((f) => f(l.info.name, c.kids.length))), [l.info.id], 0); if (!this.canvas && !s.drama.hasMotion("lager_plane")) s.drama.motion({ kind: "ext", ext: "lager_plane", prio: 3 }); }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.lager_plane = { text: () => T.motion(LAGER.cost), lean: (a) => a.info.conscience * 0.3 + a.info.temperament.anxiety * 0.2 + (s.living().some((x) => x.info.homeId === a.info.homeId && s.age(x) >= 6 && s.age(x) < 16) ? 0.4 : 0) + (s.treasury > 180 ? 0 : -0.4) - 0.1, apply: (_q, pass) => { if (!pass || s.treasury < LAGER.cost) return T.motionNo; s.treasury -= LAGER.cost; this.canvas = true; return T.motionYes; } };
  }
  /** the night in a tent instead of in bed */
  night(a: Agent, minutes: number): boolean { if (!this.here(a) || a.inside?.startsWith("@") || this.s.krank.of(a)) return false; const s = this.s; s.assign(a, s.taskHelpers(a).outside(this.tiles(), "sleeping", minutes, T.bedWalk, T.sleep, { kind: "sleep", noTalk: true })); return true; }
  day(a: Agent): boolean {
    if (!this.here(a)) return false; const s = this.s, r = this.r, h = s.hour(); if (s.krank.of(a) || a.inside?.startsWith("@") || h < 7 || h > 21.5) return false; const eve = h >= 18.5, lead = a.info.id === this.camp!.lead;
    s.assign(a, s.taskHelpers(a).outside(this.tiles(), eve ? "talking" : "idle", r.range(40, 90), T.walk, r.pick(eve ? (lead ? T.tell : T.fire) : lead ? T.leadDo : T.play), { kind: "lager", onDone: (x) => { x.needs.social = clamp(x.needs.social - 0.4); x.needs.curiosity = clamp(x.needs.curiosity - 0.3); s.kueche.meal(x); } })); return true;
  }
  god(ev: "camp_storm" | "campfire_night") { const s = this.s; if (ev === "camp_storm") { if (this.camp) this.storm(); else s.addChron("event", T.blanket, [], 0); return; } for (const a of s.living()) s.life.addJoy(a, s.age(a) < 16 ? 0.06 : 0.02); if (!this.camp && this.start(s.dayAbs())) return; s.addChron("festival", this.camp ? T.songs : T.candle, [], 0); }
  notes(a: Agent): string[] { const L = this.badges[a.info.id]; return L?.length ? [T.note(L.map((k) => T.badge[k]!))] : []; }
  view(): CampView | undefined { if (!this.n) return undefined; const s = this.s, c = this.camp, h = s.hour(); return { n: this.n, badges: Object.values(this.badges).reduce((n, L) => n + L.length, 0), ...(c ? { on: { x: c.x, y: c.y, day: s.dayAbs() - c.from + 1, of: LAGER.days, kids: c.kids.length, lead: alive(s, c.lead)?.info.name ?? "?" }, ...(h >= 18 || h < 5 ? { fire: true as const } : {}) } : {}), ...(this.canvas ? { canvas: true as const } : {}), ...(this.storms ? { storms: this.storms } : {}) }; }
}
