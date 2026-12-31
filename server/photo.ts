// [Photographer] Pictures that stay (server/photo.ts, class Photo, sim.photo).
//  • Project `fotoatelier` (50 people, ground lenses, an alchemist's kitchen): somebody photographs families, weddings, single people in their good coat and what
//    the chronicle calls a feast. The album is in the Land tab, the newest picture in the village paper.
//  • Whoever has lost somebody finds comfort in a picture.
//  • Hardship, gate "photo" (reife.ts): a ghost on the plate (two pictures on top of each other) and a picture that shows too much. The council may
//    decide that people have to be asked first. God mode: `ghost_picture` and `picture_day`.
import type { PhotoPic, PhotoView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { Rng } from "./rng.ts";
import { T } from "./text/photo.ts";

export const FOTO = { gap: [3, 7] as const, keep: 14, group: 5, price: 3, ghost: 0.012, scandal: 0.014, pause: 50, safe: 0.25, fresh: 10 };
interface Pic extends PhotoPic { ids: string[]; day: number; comfort?: string[] }
interface Job { kind: PhotoPic["kind"]; ids: string[]; title: string; day: number; came: string[] }
export interface PhotoSave { v: 1; who?: string; album: Pic[]; n: number; job?: Job; next: number; wed: [string, string][]; ghosts: number; scandals: number; asked?: boolean; last: number; used: number }

export class Photo {
  who?: string; /** the newest first */ album: Pic[] = []; n = 0; job?: Job; ghosts = 0; scandals = 0; /** people are asked first */ asked = false; private wed: [string, string][] = []; private next = 0; private last = -999; private used = 0; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 571 + 103 + Math.floor(this.s.T)); }
  save(): PhotoSave { return { v: 1, who: this.who, album: this.album, n: this.n, job: this.job, next: this.next, wed: this.wed, ghosts: this.ghosts, scandals: this.scandals, asked: this.asked, last: this.last, used: this.used }; }
  load(d?: PhotoSave) { this.who = d?.who; this.album = d?.album ?? []; this.n = d?.n ?? 0; this.job = d?.job; this.next = d?.next ?? 0; this.wed = d?.wed ?? []; this.ghosts = d?.ghosts ?? 0; this.scandals = d?.scandals ?? 0; this.asked = d?.asked ?? false; this.last = d?.last ?? -999; this.used = d?.used ?? 0; this.reseed(); }
  house() { return this.s.buildings.find((b) => b.kind === "fotoatelier" && b.construction === undefined); }
  private ag(id?: string): Agent | undefined { const a = id ? this.s.agents.get(id) : undefined; return a?.alive ? a : undefined; }
  /** sim.marry: the wedding picture */
  wedding(a: Agent, b: Agent) { if (this.house()) this.wed = [...this.wed, [a.info.id, b.info.id] as [string, string]].slice(-3); }
  /** newspaper.ts: a picture for the front page */
  front(): PhotoPic | undefined { const p = this.album[0]; return p && this.s.dayAbs() - p.day <= FOTO.fresh ? this.out(p) : undefined; }
  mods(): Partial<Record<Lever, number>>[] { return this.house() && this.ag(this.who) ? [{ laune: 0.003, handel: 1.01 }] : []; }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(); if (!this.house()) return; let a = this.ag(this.who); if (a && s.age(a) > 72) a = undefined;
    if (!a) { const L = s.living().filter((x) => s.age(x) >= 18 && s.age(x) < 60 && !s.entw.isVisitor(x) && !x.inside?.startsWith("@") && !["priest", "monk", "healer", "innkeeper"].includes(x.info.job)); if (!L.length) return; a = r.weighted(L, (x) => 0.03 + x.info.temperament.curiosity ** 2 + x.info.temperament.sociability * 0.2); const was = this.who; this.who = a.info.id; this.next = d + 1; s.life.addJoy(a, 0.08); s.addChron("event", (was ? T.heir : T.first)(a.info.name), [a.info.id], 0); }
    this.comfort(); if (this.job) { if (d > this.job.day) this.develop(a); return; } if (d >= this.next || this.wed.length) this.plan();
  }
  private plan() {
    const s = this.s, r = this.r, d = s.dayAbs(), free = (x: Agent) => !s.entw.isVisitor(x) && !x.inside?.startsWith("@") && !s.krank.of(x), set = (kind: Job["kind"], ids: string[], title: string) => { this.job = { kind, ids: ids.slice(0, FOTO.group), title, day: d, came: [] }; this.next = d + r.int(...FOTO.gap); };
    const w = this.wed.shift(), A = this.ag(w?.[0]), B = this.ag(w?.[1]); if (A && B) { set("wedding", [A.info.id, B.info.id], T.wedding(s.first(A), s.first(B))); return; }
    const feast = s.chronicle.filter((c) => c.kind === "festival" && c.id > this.used && c.agentIds?.some((id) => this.ag(id))).slice(-6).at(-1); if (feast && r.chance(0.35)) { this.used = feast.id; const x = this.ag(feast.agentIds!.find((id) => this.ag(id)))!, F = s.friendsOf(x, 3); set("event", [x.info.id, ...F.map((f) => f.info.id)], r.pick(T.event)(s.first(x))); return; }
    const L = s.living().filter(free); if (!L.length) return; if (r.chance(0.5)) { const x = r.pick(L), fam = L.filter((y) => y.info.homeId === x.info.homeId); if (fam.length >= 3) { fam.sort((p, q) => s.age(q) - s.age(p)); set("family", fam.map((y) => y.info.id), T.family(x.info.name.split(" ").at(-1)!)); return; } }
    const rich = L.filter((x) => s.age(x) >= 8 && x.coins > 15 && !this.album.some((p) => p.kind === "portrait" && p.ids[0] === x.info.id)); if (rich.length) { const x = r.pick(rich); set("portrait", [x.info.id], T.portrait(x.info.name)); }
  }
  private look(a: Agent): string { const g = this.s.age(a); return `${a.info.sex}${g < 14 ? "k" : g > 60 ? "o" : ""}${a.info.look.hat ? "h" : ""}`; }
  private add(p: Omit<Pic, "id" | "day">) { this.n++; this.album = [{ ...p, id: this.n, day: this.s.dayAbs() }, ...this.album].slice(0, FOTO.keep); }
  /** the evening in the dark room */
  private develop(a: Agent) {
    const s = this.s, r = this.r, j = this.job!, d = s.dayAbs(), W = j.ids.map((id) => this.ag(id)).filter((x): x is Agent => !!x); this.job = undefined; if (!W.length) return; const lv = s.reife.level("photo"), calm = lv > 0 && d - this.last > FOTO.pause;
    if (calm && r.chance(FOTO.ghost * lv * 6)) { this.ghost(W, j); return; } if (calm && r.chance(FOTO.scandal * lv * 6 * (this.asked ? FOTO.safe : 1))) { this.scandal(); return; }
    this.add({ kind: j.kind, title: j.title, who: W.map((x) => this.look(x)), ids: W.map((x) => x.info.id) }); const pay = W.sort((x, y) => y.coins - x.coins)[0]!; if (pay.coins > FOTO.price + 4) { pay.coins -= FOTO.price; a.coins += FOTO.price * 0.6; s.treasury += FOTO.price * 0.4; }
    for (const x of W) { s.life.addJoy(x, j.kind === "wedding" ? 0.05 : 0.02); s.remember(x, T.mem(j.title)); for (const y of W) if (y !== x) s.setRel(x, y, (x.rel[y.info.id] ?? 0) + 0.02); } s.story(`foto_${j.kind}`, j.kind === "wedding" ? 5 : 40, "misc", s.chronist.say(`foto_${j.kind}`, T.done[j.kind].map((f) => f(j.title))), W.slice(0, 3).map((x) => x.info.id), 0);
  }
  /** a picture of somebody who has died */
  private comfort() { const s = this.s; for (const p of this.album) for (const id of p.ids) { if (p.comfort?.includes(id)) continue; const o = s.agents.get(id); if (!o || o.alive) continue; p.comfort = [...(p.comfort ?? []), id]; const L = s.living().filter((x) => x.spouse === id || x.info.parents.includes(id) || o.info.parents.includes(x.info.id)); for (const x of L) s.life.addJoy(x, 0.06); if (L[0]) s.story("foto_trost", 15, "misc", s.chronist.say("photo_comfort", T.comfort.map((f) => f(L[0].info.name, o.info.name))), [L[0].info.id], 0); } }
  // ------------------------------------------------------------ hardship
  private ghost(W: Agent[], j: Job) { const s = this.s, r = this.r; this.last = s.dayAbs(); this.ghosts++; this.add({ kind: j.kind, title: T.ghostTitle, who: W.map((x) => this.look(x)), ids: W.map((x) => x.info.id), ghost: true }); for (const x of s.living()) if (s.age(x) >= 6 && r.chance(0.15 + x.info.temperament.anxiety * 0.4)) { s.setEmotion(x, "fear", 0.6); s.life.addJoy(x, -0.02); } s.addChron("event", s.chronist.say("photo_ghost", T.ghost.map((f) => f(W[0]!.info.name))), W.slice(0, 3).map((x) => x.info.id), 0); }
  private scandal() { const s = this.s, r = this.r, L = s.living().filter((x) => s.age(x) >= 18 && !s.entw.isVisitor(x)), x = L.length ? r.pick(L) : undefined; if (!x) return; this.last = s.dayAbs(); this.scandals++; const a = this.ag(this.who); s.setEmotion(x, "shame", 0.8); s.drama.addRep(x, -0.06); s.life.addJoy(x, -0.06); if (a && a !== x) s.setRel(x, a, (x.rel[a.info.id] ?? 0) - 0.3); s.addChron("conflict", s.chronist.say("photo_scandal", T.scandal.map((f) => f(x.info.name))), [x.info.id], 0); if (!this.asked && !s.drama.hasMotion("foto_fragen")) s.drama.motion({ kind: "ext", ext: "foto_fragen", prio: 4 }); }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true;
    this.s.drama.extMotions.foto_fragen = { text: () => T.motion, lean: (a) => a.info.conscience * 0.4 + a.info.temperament.anxiety * 0.4 - (a.beliefs.Neues ?? 0) * 0.3 - (this.who === a.info.id ? 0.6 : 0) - 0.05, apply: (_q, pass) => { if (!pass) return T.motionNo; this.asked = true; return T.motionYes; } };
  }
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, b = this.house(), h = s.hour(), j = this.job, me = this.who === a.info.id; if (!b || h < 9 || h >= 19 || s.entw.isVisitor(a) || s.krank.of(a)) return false; const { inside, outside } = s.taskHelpers(a);
    if (me) { if (!r.chance(0.4)) return false; const out = r.chance(0.3) && s.stormUntil <= s.T; s.assign(a, out ? outside(s.neighbourTiles(r.pick(s.tiles.plaza), 3), "working", r.range(30, 60), T.outWalk, r.pick(T.out), { kind: "knipsen", carryDo: "tools" }) : inside(b, "working", r.range(50, 100), T.walk, r.pick(T.do), { kind: "dunkelkammer" })); return true; }
    if (j?.ids.includes(a.info.id) && !j.came.includes(a.info.id)) { j.came.push(a.info.id); s.assign(a, inside(b, "idle", r.range(30, 55), T.sitWalk, r.pick(T.sit), { kind: "stillsitzen", noTalk: true })); return true; }
    if (!this.album.length || !r.chance(0.01 + a.info.temperament.curiosity * 0.01)) return false; s.assign(a, outside(s.neighbourTiles(b.door, 1), "idle", r.range(10, 25), T.lookWalk, r.pick(T.look), { kind: "schaukasten", onDone: (x) => { s.life.addJoy(x, 0.006); } })); return true;
  }
  god(ev: "ghost_picture" | "picture_day") {
    const s = this.s, r = this.r, L = s.living().filter((x) => s.age(x) >= 4 && !s.entw.isVisitor(x)); if (ev === "ghost_picture") { if (this.house() && L.length) this.ghost(r.shuffle(L).slice(0, 2), { kind: "family", ids: [], title: "", day: 0, came: [] }); else s.addChron("event", T.sheet, [], 0); return; }
    s.treasury += 50; for (const x of L) s.life.addJoy(x, 0.035); if (this.house() && L.length) { const W = r.shuffle(L).slice(0, FOTO.group); this.add({ kind: "event", title: T.allTitle(L.length), who: W.map((x) => this.look(x)), ids: W.map((x) => x.info.id) }); } s.addChron("festival", this.house() ? T.all(L.length) : T.allDrawn, [], 0);
  }
  notes(a: Agent): string[] { const n = this.album.filter((p) => p.ids.includes(a.info.id)).length; return [...(this.who === a.info.id ? [T.note] : []), ...(n ? [T.noteIn(n)] : [])]; }
  private out(p: Pic): PhotoPic { return { id: p.id, kind: p.kind, title: p.title, who: p.who, year: Math.floor(p.day / 360) + 1, ...(p.ghost ? { ghost: true as const } : {}) }; }
  view(): PhotoView | undefined { if (!this.house()) return undefined; const a = this.ag(this.who); return { ...(a ? { who: a.info.name } : {}), n: this.n, album: this.album.map((p) => this.out(p)), ...(this.job ? { now: this.job.title } : {}), ...(this.asked ? { asked: true as const } : {}), ...(this.ghosts ? { ghosts: this.ghosts } : {}), ...(this.scandals ? { scandals: this.scandals } : {}) }; }
}
