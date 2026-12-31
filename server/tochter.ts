// [Daughter village] People set out and begin somewhere else (server/tochter.ts, class Tochter, sim.tochter).
//  • Once the village is big and old enough the council may send settlers: eight to twelve people with seed, tools and coins leave for good.
//  • Their village has a map of its own (world.ts, another seed, another landscape) and a life of its own, told in days rather than minutes:
//    houses, workshops, births, newcomers. Letters come home every few weeks, once a month a cart with goods. One can go there and look (GET /daughter).
//  • Hardship, gate "daughter" (reife.ts): the first winter is hungry. The council can send help; without it some come home, and not everybody survives.
import type { AgentInfo, Building, BuildingKind, DaughterView, DaughterWorld, Job, WorldMap } from "../shared/protocol.ts";
import { LANDSCAPES, landOf, type Landscape } from "../shared/landscape.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Good } from "./economy.ts";
import { Rng, clamp } from "./rng.ts";
import { astar } from "./astar.ts";
import { FEMALE, MALE, STRANGER_SURNAMES } from "./speech.ts";
import { PLAZA, generateWorld, houseName } from "./world.ts";
import { T } from "./text/tochter.ts";
import { T as SIM } from "./text/sim.ts";

export const TOCHTER = {
  people: 130, day: 600, learned: 12, treasury: 400, cost: 300, mat: { korn: 80, bretter: 40, werkzeug: 4 } as Partial<Record<Good, number>>, group: [8, 12] as const, ask: 200, window: [8, 130] as const,
  most: 60, letter: [18, 30] as const, trade: 30, help: { korn: 80, taler: 80 }, keep: 14,
};
/** what stands there: kind, people and days it takes (in this order) */
const WORKS: [BuildingKind, number, number][] = [["well", 0, 3], ["farm", 0, 12], ["woodcutter", 0, 25], ["smithy", 12, 70], ["tavern", 14, 110], ["church", 16, 170], ["mill", 18, 220], ["bakery", 20, 280], ["farm", 22, 330], ["school", 25, 400], ["market", 30, 520], ["farm", 34, 640], ["graveyard", 0, 200]];
const WORK_AT: Partial<Record<Job, BuildingKind>> = { farmer: "farm", woodcutter: "woodcutter", smith: "smithy", innkeeper: "tavern", priest: "church", miller: "mill", baker: "bakery", teacher: "school", merchant: "market" };
const SHIRTS = ["#7a4a3a", "#4a6a8a", "#6a7a4a", "#8a6a3a", "#5a4a6a", "#a05a4a", "#3f6f63"];
export interface Settler { info: AgentInfo; /** absolute day of birth */ born: number; mate?: string; /** born in the mother village */ old?: true }
export interface Letter { day: number; from: string; to?: string; text: string }
export interface Daughter { name: string; land: Landscape; seed: number; day: number; people: Settler[]; houses: number; /** 0..1 how well they are doing */ well: number; /** -1..1 what they think of home */ heart: number; works: number; next: number; trade: number; hungry?: number; winter?: true; free?: number; id: number; dead: number; letters: Letter[]; sent: number }
export interface TochterSave { v: 1; d?: Daughter; asked: number }

export class Tochter {
  d?: Daughter; private asked = -999; private r = new Rng(1); private registered = false; private cache?: { key: string; v: DaughterWorld }; private going?: string[];
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 313 + 29 + Math.floor(this.s.T)); }
  save(): TochterSave { return { v: 1, d: this.d, asked: this.asked }; }
  load(d?: TochterSave) { this.d = d?.d; if (this.d) this.d.land = landOf(this.d.land); this.asked = d?.asked ?? -999; this.cache = undefined; this.reseed(); }
  private ageOf(p: Settler) { return (this.s.dayAbs() - p.born) / 360; }

  daily() {
    this.register(); const s = this.s, d = s.dayAbs(), D = this.d; if (D) { this.live(D, d); return; } const doy = d % 360;
    if (s.reife.people() < TOCHTER.people || d < TOCHTER.day || s.reife.learned() < TOCHTER.learned || s.treasury < TOCHTER.treasury || s.land.ration || s.krank.quarantine || s.krieg.on() || doy < TOCHTER.window[0] || doy > TOCHTER.window[1] || d - this.asked < TOCHTER.ask || s.drama.hasMotion("tochter_gruendung")) return;
    if (!this.r.chance(0.08) || this.group().length < TOCHTER.group[0]) return; this.asked = d; s.drama.motion({ kind: "ext", ext: "tochter_gruendung", prio: 4 });
  }
  /** who would go: young couples with their children, and single people who are curious */
  private group(): Agent[] {
    const s = this.s, r = this.r, L = s.living().filter((a) => s.age(a) >= 18 && s.age(a) < 42 && s.jugend.mayGo(a) && !s.hafen.aboard(a.info.id) && !s.recht.cells[a.info.id] && !s.schacht.held(a.info.id) && !["healer", "teacher", "explorer"].includes(a.info.job)), out: Agent[] = [], want = r.int(...TOCHTER.group), pull = (a: Agent) => a.info.temperament.curiosity - a.info.temperament.anxiety * 0.5 + (a.beliefs.Neues ?? 0) * 0.4 + r.range(0, 0.5) - (a.coins > 200 ? 0.3 : 0);
    for (const a of L.map((x) => ({ x, v: pull(x) })).sort((p, q) => q.v - p.v).map((q) => q.x)) { if (out.length >= want) break; if (out.includes(a)) continue; const sp = a.spouse ? s.agents.get(a.spouse) : undefined, mate = sp?.alive ? sp : undefined; if (mate && !L.includes(mate)) continue; const kids = s.living().filter((k) => s.age(k) < 16 && k.info.parents.includes(a.info.id)); if (kids.some((k) => k.inside?.startsWith("@") || s.krank.of(k) || s.jugend.isAway(k) || k.info.parents.some((p) => p !== a.info.id && p !== mate?.info.id && s.agents.get(p)?.alive))) continue; const g = [a, ...(mate ? [mate] : []), ...kids].filter((x) => !out.includes(x)); if (out.length + g.length <= TOCHTER.group[1] + 1) out.push(...g); }
    return out;
  }
  private found(): string {
    const s = this.s, r = this.r, G = this.group(), d = s.dayAbs(); if (G.length < TOCHTER.group[0] - 2) return T.nobody; s.treasury -= TOCHTER.cost; for (const [g, n] of Object.entries(TOCHTER.mat) as [Good, number][]) s.economy.take(g, Math.min(n, s.economy.stock()[g]));
    const L = LANDSCAPES.filter((x) => x !== (s.map.land ?? "valley")), D: Daughter = { name: r.pick(T.names), land: r.pick(L), seed: r.int(1000, 900000), day: d, people: [], houses: 1, well: 0.6, heart: 0.6, works: 0, next: d + r.int(...TOCHTER.letter), trade: d + 90, id: 1, dead: 0, letters: [], sent: 0 };
    const ids = new Set(G.map((a) => a.info.id)); for (const a of G) { D.people.push({ info: structuredClone(a.info), born: Math.floor(a.birthAbs / 1440), old: true, ...(a.spouse && ids.has(a.spouse) ? { mate: a.spouse } : {}) }); for (const o of s.living()) if (!ids.has(o.info.id) && (s.related(o, a) || (o.rel[a.info.id] ?? 0) > 0.6)) { s.setEmotion(o, "sadness", 0.7); s.remember(o, T.leftMem(a.info.name, D.name)); } }
    this.d = D; for (const a of G) s.drama.depart(a, SIM.cause.movedOn, ""); s.addChron("event", T.setOut(D.name, D.people.length, D.people.slice(0, 3).map((p) => p.info.name), T.land[D.land]), D.people.slice(0, 6).map((p) => p.info.id), 0); return T.motionYes(D.name);
  }

  // ------------------------------------------------------------ their days
  private live(D: Daughter, d: number) {
    const s = this.s, r = this.r, age = d - D.day, n = D.people.length, A = D.people.filter((p) => this.ageOf(p) >= 18), winter = s.season() === "winter", lv = s.reife.level("daughter"); if (!n) { this.d = undefined; return; }
    D.well = clamp(D.well + (winter ? -0.0015 : 0.002) * (D.hungry ? 0 : 1)); if (D.houses < Math.ceil(n / 3.4) && r.chance(1 / 22)) D.houses++;
    const w = WORKS[D.works]; if (w && n >= w[1] && age >= w[2] && r.chance(0.12)) { D.works++; if (["church", "school", "market", "mill"].includes(w[0])) s.addChron("arrival", T.built(D.name, w[0]), [], 0); }
    for (const p of [...D.people]) { const y = this.ageOf(p); if (y > 60 && r.chance((y - 58) / 9000)) this.dies(D, p, "age"); }
    for (const p of A) { if (p.info.sex !== "f") continue; const m = p.mate ? D.people.find((q) => q.info.id === p.mate) : undefined; if (!m) { const L = A.filter((q) => q.info.sex === "m" && !D.people.some((x) => x.mate === q.info.id || (x === q && x.mate && D.people.some((z) => z.info.id === x.mate))) && !q.info.parents.some((i) => p.info.parents.includes(i)) && !q.info.parents.includes(p.info.id) && !p.info.parents.includes(q.info.id) && Math.abs(this.ageOf(q) - this.ageOf(p)) < 12); if (L.length && r.chance(0.004)) { const q = r.pick(L); p.mate = q.info.id; q.mate = p.info.id; } continue; } if (n < TOCHTER.most && this.ageOf(p) < 42 && !D.hungry && r.chance(1 / 620)) this.born(D, p, m); }
    if (n < TOCHTER.most && age > 100 && !D.hungry && !winter && r.chance(0.008 * D.well)) this.arrive(D);
    for (const p of D.people) if (p.info.job === "child" && this.ageOf(p) >= 15) p.info.job = this.job(D);
    // hunger: the first winter, later only after bad years
    if (winter && lv > 0 && !D.hungry && !D.winter && age < 360 && r.chance(0.05 * lv)) this.hunger(D, d); else if (winter && lv > 0 && !D.hungry && age >= 720 && r.chance(0.0004 * lv)) this.hunger(D, d); if (winter && age > 40) { /* the first winter counts once it has begun */ if (d % 360 === 359) D.winter = true; }
    if (D.hungry !== undefined && d - D.hungry > 24 && !s.drama.hasMotion("tochter_hilfe")) this.starve(D);
    if (!D.free && age >= 900 && n >= 32) { D.free = d; for (const a of s.living()) if (s.age(a) > 12 && r.chance(0.3)) s.setEmotion(a, "joy", 0.5); s.addChron("festival", T.own(D.name), [], 0); }
    if (d >= D.next) { D.next = d + r.int(...TOCHTER.letter); this.write(D); } if (d >= D.trade) { D.trade = d + TOCHTER.trade; if (!D.hungry && D.well > 0.35 && !s.krank.quarantine) this.cart(D); }
  }
  private job(D: Daughter): Job { const have = new Set(D.people.map((p) => p.info.job)), open = (Object.entries(WORK_AT) as [Job, BuildingKind][]).filter(([j, k]) => !have.has(j) && WORKS.slice(0, D.works).some((w) => w[0] === k)).map(([j]) => j); return open[0] ?? (this.r.chance(0.7) ? "farmer" : "woodcutter"); }
  private info(D: Daughter, name: string, sex: "f" | "m", years: number, job: Job, parents: AgentInfo[]): AgentInfo { const r = this.r, base = parents.length ? r.pick(parents) : r.pick(D.people).info, mix = (k: "curiosity" | "anxiety" | "sociability" | "stubbornness") => clamp((parents.length ? parents.reduce((n, p) => n + p.temperament[k], 0) / parents.length : 0.5) + r.range(-0.2, 0.2), 0.05, 0.95); return { id: `t${D.id++}`, name, sex, birthYear: this.s.year() - Math.floor(years), job, homeId: "", parents: parents.map((p) => p.id), temperament: { curiosity: mix("curiosity"), anxiety: mix("anxiety"), sociability: mix("sociability"), stubbornness: mix("stubbornness") }, conscience: 0.55, look: { skin: base.look.skin, hair: base.look.hair, shirt: r.pick(SHIRTS), pants: base.look.pants } }; }
  private born(D: Daughter, f: Settler, m: Settler) { const r = this.r, sex = r.chance(0.5) ? "f" as const : "m" as const, name = `${r.pick(sex === "f" ? FEMALE : MALE)} ${f.info.name.split(" ").slice(1).join(" ")}`, first = !D.people.some((p) => !p.old && p.info.parents.length); D.people.push({ info: this.info(D, name, sex, 0, "child", [f.info, m.info]), born: this.s.dayAbs() }); if (first) { this.s.addChron("birth", T.firstChild(name, D.name, f.info.name), [f.info.id], 0); D.next = Math.min(D.next, this.s.dayAbs() + 6); } }
  private arrive(D: Daughter) { const r = this.r, sur = r.pick(STRANGER_SURNAMES), y = r.int(20, 36), a = this.info(D, `${r.pick(FEMALE)} ${sur}`, "f", y, this.job(D), []), b = this.info(D, `${r.pick(MALE)} ${sur}`, "m", y + r.int(0, 5), this.job(D), []), d = this.s.dayAbs(); D.people.push({ info: a, born: d - y * 360 - r.int(0, 300), mate: b.id }, { info: b, born: d - (y + 2) * 360, mate: a.id }); }
  private dies(D: Daughter, p: Settler, why: "age" | "hunger") { const s = this.s; D.people.splice(D.people.indexOf(p), 1); D.dead++; for (const q of D.people) if (q.mate === p.info.id) q.mate = undefined; if (p.old) { for (const a of s.living()) if (a.info.parents.includes(p.info.id) || p.info.parents.includes(a.info.id) || p.info.parents.some((x) => a.info.parents.includes(x))) s.setEmotion(a, "grief", 0.8); s.addChron("death", T.died[why](p.info.name, D.name), [p.info.id], 0); } }

  // ------------------------------------------------------------ hunger and help
  private hunger(D: Daughter, d: number) { const s = this.s; D.hungry = d; D.winter = true; D.well = Math.min(D.well, 0.2); this.note(D, this.writer(D), T.letterHunger); s.addChron("event", T.hunger(D.name), [], 0); for (const a of s.living()) if (this.kin(D, a)) s.setEmotion(a, "fear", 0.8); if (!s.drama.hasMotion("tochter_hilfe")) s.drama.motion({ kind: "ext", ext: "tochter_hilfe", prio: 6 }); }
  private kin(D: Daughter, a: Agent) { return D.people.some((p) => p.old && (p.info.parents.includes(a.info.id) || a.info.parents.includes(p.info.id) || p.info.parents.some((x) => a.info.parents.includes(x)))); }
  private helped(D: Daughter) { const s = this.s; s.economy.take("korn", Math.min(TOCHTER.help.korn, s.economy.stock().korn)); s.treasury -= Math.min(Math.max(0, s.treasury), TOCHTER.help.taler); D.hungry = undefined; D.well = 0.5; D.heart = clamp(D.heart + 0.3, -1, 1); D.next = Math.min(D.next, s.dayAbs() + 9); }
  /** nobody helped: some come home, somebody does not */
  private starve(D: Daughter) {
    const s = this.s, r = this.r; D.hungry = undefined; D.well = 0.35; D.heart = clamp(D.heart - 0.5, -1, 1); const weak = D.people.filter((p) => this.ageOf(p) > 50 || this.ageOf(p) < 3); if (weak.length && D.people.length > 6 && r.chance(0.5)) this.dies(D, r.pick(weak), "hunger");
    const back = D.people.filter((p) => p.old && this.ageOf(p) >= 18 && !D.people.some((k) => k.info.parents.includes(p.info.id)) && !p.mate).slice(0, 2); const names: string[] = []; for (const p of back) { const a = this.home(p); if (a) { D.people.splice(D.people.indexOf(p), 1); names.push(a.info.name); } } s.addChron("event", T.unhelped(D.name, names), [], 0);
  }
  private home(p: Settler): Agent | undefined { const s = this.s, h = s.buildings.find((b) => b.kind === "house" && b.construction === undefined && !b.abandoned && (b.residents ?? []).length < (b.capacity ?? 4)) ?? s.buildings.find((b) => b.kind === "tavern"); if (!h) return undefined; const [first, ...sur] = p.info.name.split(" "), a = s.createAgent({ name: first, surname: sur.join(" "), sex: p.info.sex, age: this.ageOf(p), job: "farmer", homeId: h.id, temperament: p.info.temperament, conscience: p.info.conscience }); s.outbox.push({ type: "agentAdded", agent: a.info }); s.remember(a, T.backMem); return a; }

  // ------------------------------------------------------------ letters and carts
  private writer(D: Daughter): Settler { const L = D.people.filter((p) => p.old && this.ageOf(p) >= 12), M = L.length ? L : D.people.filter((p) => this.ageOf(p) >= 12); return this.r.pick(M.length ? M : D.people); }
  private note(D: Daughter, p: Settler, text: string, to?: Agent) { D.letters.push({ day: this.s.dayAbs(), from: p.info.name, ...(to ? { to: to.info.name } : {}), text }); if (D.letters.length > 14) D.letters.shift(); D.sent++; }
  private write(D: Daughter) {
    const s = this.s, r = this.r, p = this.writer(D), L = s.living().filter((a) => s.age(a) > 8), near = L.filter((a) => p.info.parents.includes(a.info.id) || a.info.parents.includes(p.info.id) || a.info.parents.some((x) => p.info.parents.includes(x))), old = L.filter((a) => (a.rel[p.info.id] ?? 0) > 0.3), to = near.length ? r.pick(near) : old.length ? r.pick(old) : undefined, w = WORKS[D.works - 1]?.[0], kid = D.people.filter((q) => !q.old && this.ageOf(q) < 1 && q.info.parents.length).at(-1);
    const pool = D.hungry ? [T.letterHunger] : [...(kid ? [T.letterChild(kid.info.name.split(" ")[0]!)] : []), ...(w && r.chance(0.6) ? [T.letterWork(w)] : []), ...T.letters[D.land], ...T.letterAny, ...(D.heart < 0 ? [T.letterCold] : [])], text = r.pick(pool.filter((x) => !D.letters.slice(-6).some((l) => l.text === x)).concat(D.letters.length ? [] : pool)) ?? r.pick(pool); this.note(D, p, text, to);
    if (to) { s.life.addJoy(to, D.hungry ? 0 : 0.06); s.setEmotion(to, D.hungry ? "fear" : "joy", 0.6); s.remember(to, T.letterMem(p.info.name, D.name)); } s.story("tochter_brief", 40, "misc", T.letterNews(p.info.name, D.name, text, to?.info.name), to ? [to.info.id] : [], 0);
  }
  private cart(D: Daughter) { const s = this.s, r = this.r, goods: Record<Landscape, Good[]> = { valley: ["korn", "honig", "wolle"], coast: ["fisch", "wolle", "glas"], mountains: ["eisen", "kaese", "stein"], forest: ["bretter", "honig", "holzkohle"], plains: ["korn", "wolle", "kaese"], desert: ["glas", "keramik", "sand"] }, g = r.pick(goods[D.land]), size = D.people.length / 25 * (D.heart > 0 ? 1 : 0.5), n = Math.max(1, Math.round((g === "eisen" ? 2 : g === "glas" ? 4 : 14) * size)); s.economy.add(g, n, "tochter"); const take = Math.min(1, s.economy.stock().werkzeug - 6); if (take > 0 && s.economy.take("werkzeug", take)) s.treasury += 9; s.story("tochter_karren", 90, "misc", T.cart(D.name, n, g), [], 0); D.heart = clamp(D.heart + 0.01, -1, 1); }

  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.tochter_gruendung = { text: () => T.motion(TOCHTER.cost, TOCHTER.group), lean: (a) => (a.beliefs.Neues ?? 0) * 0.45 + a.info.temperament.curiosity * 0.3 - a.info.temperament.anxiety * 0.2 + (s.age(a) < 30 ? 0.15 : 0) + (s.stats().wohnen?.crowded ? 0.15 : 0) + (s.treasury > TOCHTER.cost * 3 ? 0.15 : -0.1), apply: (_q, pass) => (pass && !this.d ? this.found() : T.motionNo) };
    s.drama.extMotions.tochter_hilfe = { text: () => T.helpMotion(this.d?.name ?? "", TOCHTER.help.korn, TOCHTER.help.taler), lean: (a) => 0.2 + (a.beliefs.Teilen ?? 0) * 0.5 + a.info.conscience * 0.2 + (this.d && this.kin(this.d, a) ? 0.7 : 0) - (s.land.ration ? 0.6 : 0), apply: (_q, pass) => { const D = this.d; if (!D) return ""; if (pass) { this.helped(D); return T.helpYes(D.name); } if (D.hungry !== undefined) this.starve(D); return T.helpNo; } };
  }
  god(ev: "hungry_daughter" | "daughter_feast") {
    const s = this.s, D = this.d; if (ev === "hungry_daughter") { if (D) { if (D.hungry === undefined) this.hunger(D, s.dayAbs()); } else { s.economy.take("korn", Math.min(15, s.economy.stock().korn)); s.addChron("event", T.strayed, [], 0); } return; }
    if (D) { D.hungry = undefined; D.well = 0.9; D.heart = clamp(D.heart + 0.3, -1, 1); if (D.people.length < TOCHTER.most) this.arrive(D); } else s.treasury += 40; for (const a of s.living()) if (s.age(a) > 3) { s.life.addJoy(a, 0.03); if (this.r.chance(0.3)) s.setEmotion(a, "joy", 0.6); } s.addChron("festival", D ? T.feast(D.name) : T.feastNone, [], 0);
  }
  notes(a: Agent): string[] { const D = this.d; if (!D) return []; const L = D.people.filter((p) => p.old && (p.info.parents.includes(a.info.id) || a.info.parents.includes(p.info.id) || (a.info.parents.length && p.info.parents.some((x) => a.info.parents.includes(x))))); return L.length ? [T.noteKin(L.slice(0, 3).map((p) => p.info.name), D.name)] : []; }
  private stage(D: Daughter) { return D.free ? 3 : D.people.length >= 25 ? 2 : this.s.dayAbs() - D.day > 60 ? 1 : 0; }
  view(): DaughterView | undefined { const D = this.d; return D && { name: D.name, land: D.land, people: D.people.length, houses: D.houses, stage: this.stage(D), days: this.s.dayAbs() - D.day, well: Math.round(D.well * 100), heart: Math.round(D.heart * 100) / 100, sent: D.sent, ...(D.hungry !== undefined ? { hungry: true } : {}), letters: D.letters.slice(-5).reverse().map((l) => ({ ...l, day: this.s.dayAbs() - l.day })) }; }

  // ------------------------------------------------------------ to go there and look
  /** the place itself: map, what stands there today, and where everybody goes during the day */
  world(): DaughterWorld | undefined {
    const D = this.d, s = this.s; if (!D) return undefined; const key = `${D.day}:${s.dayAbs()}:${D.people.length}`; if (this.cache?.key === key) return this.cache.v;
    const g = generateWorld(D.seed, D.land), W = g.map.width, H = g.map.height, at = (x: number, y: number) => y * W + x, mid = { x: PLAZA.x + 3, y: PLAZA.y + PLAZA.h - 1 }, far = (b: Building) => Math.hypot(b.door.x - mid.x, b.door.y - mid.y), keep: Building[] = [], n: Partial<Record<BuildingKind, number>> = {};
    for (const [k] of WORKS.slice(0, D.works)) n[k] = (n[k] ?? 0) + 1; n.house = D.houses; for (const [k, m] of Object.entries(n)) keep.push(...g.buildings.filter((b) => b.kind === k).sort((a, b) => far(a) - far(b)).slice(0, m));
    // households: couples and their children, then everybody else
    const H1: Settler[][] = [], done = new Set<Settler>(); for (const p of D.people) { if (done.has(p) || this.ageOf(p) < 16) continue; const m = D.people.find((q) => q.info.id === p.mate), kids = D.people.filter((k) => this.ageOf(k) < 16 && !done.has(k) && k.info.parents.some((x) => x === p.info.id || x === m?.info.id)), L = [p, ...(m && !done.has(m) ? [m] : []), ...kids]; for (const q of L) done.add(q); H1.push(L); } for (const p of D.people) if (!done.has(p)) (H1[0] ?? (H1[0] = [])).push(p);
    const houses = keep.filter((b) => b.kind === "house"), homes = new Map<Settler, Building>(); H1.forEach((L, i) => { const b = houses[i % Math.max(1, houses.length)]; if (!b) return; for (const p of L) homes.set(p, b); if (i < houses.length) b.name = houseName(L[0]!.info.name.split(" ").slice(1).join(" ")); });
    // roads and fields only where somebody lives or works
    const t = [...g.map.terrain], blocked = new Set<number>(), field = new Set<number>(); for (const b of keep) { for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) blocked.add(at(x, y)); if (b.kind === "farm") for (let y = b.y - 3; y <= b.y + b.h + 5; y++) for (let x = b.x - 4; x <= b.x + b.w + 5; x++) field.add(at(x, y)); }
    for (let i = 0; i < t.length; i++) if ((t[i] === "road" && Math.floor(i / W) !== g.bridgeRow) || (t[i] === "field" && !field.has(i))) t[i] = "grass";
    const cost = (i: number) => (blocked.has(i) || t[i] === "water" ? Infinity : t[i] === "road" || t[i] === "plaza" ? 1 : t[i] === "rock" ? 12 : t[i] === "field" ? 5 : 3), way = (a: { x: number; y: number }, b: { x: number; y: number }) => astar(W, H, cost, at(a.x, a.y), at(b.x, b.y)) ?? []; for (const b of keep.sort((a, c) => far(a) - far(c))) for (const i of way(b.door, mid)) if (t[i] !== "plaza") t[i] = "road";
    const map: WorldMap = { ...g.map, terrain: t, props: g.map.props.filter((p) => { const k = t[at(Math.floor(p.x), Math.floor(p.y))]; return k !== "road" && (p.kind !== "wheat" || k === "field"); }) }, r = new Rng(D.seed + s.dayAbs());
    const open: { x: number; y: number }[] = []; for (let y = PLAZA.y; y < PLAZA.y + PLAZA.h; y++) for (let x = PLAZA.x; x < PLAZA.x + PLAZA.w; x++) if (!blocked.has(at(x, y))) open.push({ x, y });
    const people = D.people.filter((p) => homes.has(p)).map((p) => { const h = homes.get(p)!, y = this.ageOf(p), kind = p.info.job === "child" ? "school" : WORK_AT[p.info.job], W1 = keep.filter((b) => b.kind === kind), w = W1.length ? r.pick(W1) : undefined, spot = w?.door ?? r.pick(open), sq = r.pick(open); return { info: { ...p.info, homeId: h.id }, age: Math.floor(y), ...(p.old ? { old: true as const } : {}), ...(w && !["farm", "woodcutter"].includes(w.kind) ? { work: w.id } : {}), start: r.int(-40, 40), out: y < 4 ? [] : way(h.door, spot), square: y < 4 ? [] : way(spot, sq), home: y < 4 ? [] : way(sq, h.door) }; });
    for (const b of keep) if (b.kind === "house") b.residents = people.filter((p) => p.info.homeId === b.id).map((p) => p.info.id); const v: DaughterWorld = { name: D.name, map, buildings: keep, people }; this.cache = { key, v }; return v;
  }
}
