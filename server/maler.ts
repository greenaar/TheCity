// [Studio] The painter's studio (server/maler.ts, class Maler, sim.maler).
//  • Project `malstube` (75 people): one person paints. People sit for a portrait and hang it up at home, where it stays for generations; it comforts those
//    who are left behind. Between portraits the painter keeps what really happened: the pictures carry the words of the chronicle.
//  • Pictures of events hang in the studio and bring guests. With oil paint (law `oelfarbe`) and the dark chamber (`dunkelkammer`) the work goes faster and turns out better.
//  • Hardship, gate "studio" (reife.ts): somebody buys a forged old master, or a portrait is too honest and the sitter is the talk of the village. The council
//    may introduce the painter's mark and a private viewing. God mode: `scandal_portrait` and `masterpiece`.
import type { StudioView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/maler.ts";

export const MALER = { portrait: 700, scene: 1100, price: 9, most: 60, scenes: 12, own: 0.4, sit: 0.35, ask: 0.02, guests: 0.35, forged: 0.005, scandal: 0.1, pause: 40, mark: 30 };
export interface Portrait { of: string; name: string; home: string; by: string; day: number; /** 0..1 */ art: number; /** the sitter has died */ late?: boolean }
export interface Scene { text: string; day: number; by: string; art: number }
interface Easel { k: "portrait" | "scene"; of?: string; text?: string; done: number }
export interface MalerSave { v: 1; who?: string; easel?: Easel; portraits: Portrait[]; scenes: Scene[]; skill: number; forged: number; scandals: number; mark?: boolean; guests: number; last: number; seen: number; total: number }

export class Maler {
  who?: string; easel?: Easel; portraits: Portrait[] = []; scenes: Scene[] = []; skill = 0.3; forged = 0; scandals = 0; mark = false; guests = 0; /** portraits ever painted */ total = 0; private seen = 0; private last = -999; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 499 + 59 + Math.floor(this.s.T)); }
  save(): MalerSave { return { v: 1, who: this.who, easel: this.easel, portraits: this.portraits, scenes: this.scenes, skill: this.skill, forged: this.forged, scandals: this.scandals, mark: this.mark, guests: this.guests, last: this.last, seen: this.seen, total: this.total }; }
  load(d?: MalerSave) { this.who = d?.who; this.easel = d?.easel; this.portraits = d?.portraits ?? []; this.scenes = d?.scenes ?? []; this.skill = d?.skill ?? 0.3; this.forged = d?.forged ?? 0; this.scandals = d?.scandals ?? 0; this.mark = d?.mark ?? false; this.guests = d?.guests ?? 0; this.last = d?.last ?? -999; this.seen = d?.seen ?? 0; this.total = d?.total ?? this.portraits.length; this.reseed(); }
  house() { return this.s.buildings.find((b) => b.kind === "malstube" && b.construction === undefined); }
  private ag(id?: string): Agent | undefined { const a = id ? this.s.agents.get(id) : undefined; return a?.alive ? a : undefined; }
  mods(): Partial<Record<Lever, number>>[] { return this.house() ? [{ zuzug: 1 + this.scenes.length * 0.004, laune: 0.001 + Math.min(40, this.portraits.length) * 0.0001 }] : []; }
  /** portraits on the walls of this house (innen.ts) */
  at(home: string) { return this.portraits.filter((p) => p.home === home).length; }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(); this.pass(); if (!this.house()) return; let a = this.ag(this.who); if (a && s.age(a) > 80) a = undefined;
    if (!a) { const L = s.living().filter((x) => s.age(x) >= 16 && s.age(x) < 66 && !s.entw.isVisitor(x) && !x.inside?.startsWith("@") && !["priest", "monk", "innkeeper", "healer"].includes(x.info.job)); if (!L.length) return; a = r.weighted(L, (x) => 0.04 + x.info.temperament.curiosity * 0.6 + (1 - x.info.temperament.sociability) * 0.3 + (["weaver", "potter", "glassmaker", "carpenter"].includes(x.info.job) ? 0.3 : 0)); const was = this.who; this.who = a.info.id; this.skill = was ? clamp(this.skill * 0.6 + 0.1) : 0.3; s.life.addJoy(a, 0.1); s.addChron("event", (was ? T.heir : T.first)(a.info.name), [a.info.id], 0); }
    if (!this.easel) this.start(a); const e = this.easel; if (e && e.k === "portrait" && !this.ag(e.of)) this.easel = undefined; else if (e && e.done >= (e.k === "portrait" ? MALER.portrait : MALER.scene)) this.finish(a, e);
    if (this.scenes.length && s.nachbarn.towns.length && !s.krank.quarantine && r.chance(MALER.guests)) { const n = r.int(1, 1 + Math.ceil(this.scenes.length / 4)); this.guests += n; s.treasury += n; }
    const lv = s.reife.level("studio"); if (lv > 0 && d - this.last > MALER.pause && this.portraits.length > 2 && r.chance(MALER.forged * lv * (this.mark ? 0.2 : 1))) this.forgery();
  }
  /** pictures move with the family; when the last of them is gone, the village keeps them no longer */
  private pass() { const s = this.s; for (const p of this.portraits) { const o = this.ag(p.of); if (o) { p.home = o.info.homeId; continue; } if (!p.late) { p.late = true; for (const x of s.living()) if (x.info.homeId === p.home) { s.life.addJoy(x, 0.04); s.remember(x, T.comfort(p.name)); } } const H = s.living(); if (!H.some((x) => x.info.homeId === p.home)) { const kin = H.find((x) => x.info.parents.includes(p.of) || x.spouse === p.of); if (kin) p.home = kin.info.homeId; } } if (this.portraits.length > MALER.most) this.portraits.splice(0, this.portraits.length - MALER.most); }
  private start(a: Agent) {
    const s = this.s, r = this.r, N = s.chronicle.filter((c) => c.year * 360 + c.day > this.seen && (c.kind === "festival" || c.kind === "discovery") && c.text.length < 220); if (N.length && this.scenes.length < MALER.scenes + 6 && r.chance(0.45)) { const c = r.pick(N); this.seen = s.chronicle.reduce((m, x) => Math.max(m, x.year * 360 + x.day), 0); this.easel = { k: "scene", text: c.text, done: 0 }; return; }
    const have = new Set(this.portraits.map((p) => p.of)), L = s.living().filter((x) => x !== a && s.age(x) >= 6 && !have.has(x.info.id) && !s.entw.isVisitor(x) && !x.inside?.startsWith("@") && !!s.bById.get(x.info.homeId)); if (!L.length) return; const o = r.weighted(L, (x) => 0.1 + Math.min(1, x.coins / 60) + Math.max(0, s.drama.repOf(x)) * 0.5 + (s.age(x) > 60 ? 0.5 : 0)); this.easel = { k: "portrait", of: o.info.id, done: 0 };
  }
  private finish(a: Agent, e: Easel) {
    const s = this.s, r = this.r, d = s.dayAbs(), art = clamp(this.skill * 0.7 + r.range(0, 0.3) + (s.entw.law("oelfarbe") ? 0.1 : 0) + (s.entw.law("dunkelkammer") ? 0.1 : 0) + (s.entw.law("perspektive") ? 0.05 : 0)); this.easel = undefined; this.skill = clamp(this.skill + 0.02 * (1 - this.skill)); s.life.addJoy(a, 0.03);
    if (e.k === "scene") { this.scenes.push({ text: e.text!, day: d, by: a.info.name, art }); if (this.scenes.length > MALER.scenes) this.scenes.shift(); s.story("maler_szene", 30, "event", r.pick(T.scene)(a.info.name, e.text!), [a.info.id], 0); return; }
    const o = this.ag(e.of)!, p = Math.min(MALER.price, Math.max(0, Math.round(o.coins * 0.3))); o.coins -= p; a.coins += p; this.total++; this.portraits.push({ of: o.info.id, name: o.info.name, home: o.info.homeId, by: a.info.name, day: d, art }); const lv = s.reife.level("studio"); if (lv > 0 && d - this.last > MALER.pause && r.chance(MALER.scandal * lv * (this.mark ? 0.25 : 1))) { this.scandal(a, o); return; }
    s.life.addJoy(o, 0.08); s.setEmotion(o, "joy", 0.7); s.setRel(o, a, (o.rel[a.info.id] ?? 0) + 0.1); s.remember(o, T.mem(a.info.name)); s.story("maler_bild", 14, "misc", r.pick(T.portrait)(a.info.name, o.info.name), [a.info.id, o.info.id], 0);
  }
  // ------------------------------------------------------------ hardship
  private scandal(a: Agent, o: Agent) { const s = this.s; this.last = s.dayAbs(); this.scandals++; s.life.addJoy(o, -0.08); s.setEmotion(o, "anger", 0.9); s.setRel(o, a, (o.rel[a.info.id] ?? 0) - 0.4); s.drama.addRep(o, -0.05); for (const x of s.living()) if (this.r.chance(0.2)) s.life.addJoy(x, 0.01); s.addChron("conflict", this.r.pick(T.scandal)(a.info.name, o.info.name), [a.info.id, o.info.id], 0); this.ask(); }
  private forgery() { const s = this.s, r = this.r, L = s.living().filter((a) => s.age(a) >= 25 && a.coins >= 15 && a.info.id !== this.who && !s.entw.isVisitor(a) && !a.inside?.startsWith("@")); if (!L.length) return; const a = r.weighted(L, (x) => x.coins), n = Math.round(Math.min(45, a.coins * 0.4)); this.last = s.dayAbs(); this.forged++; a.coins -= n; s.setEmotion(a, "shame", 0.8); s.life.addJoy(a, -0.07); s.addChron("conflict", r.pick(T.forged)(a.info.name, n), [a.info.id], 0); this.ask(); }
  private ask() { const s = this.s; if (!this.mark && !s.drama.hasMotion("maler_zeichen")) s.drama.motion({ kind: "ext", ext: "maler_zeichen", prio: 4 }); }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.maler_zeichen = { text: () => T.motion(MALER.mark), lean: (a) => a.info.conscience * 0.4 + (a.info.id === this.who || this.portraits.some((p) => p.of === a.info.id) ? 0.4 : 0) + (s.treasury > 200 ? 0.05 : -0.3) - 0.1, apply: (_q, pass) => { if (!pass || s.treasury < MALER.mark) return T.motionNo; s.treasury -= MALER.mark; this.mark = true; return T.motionYes; } };
  }
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, b = this.house(), h = s.hour(), e = this.easel, me = this.who === a.info.id, sits = e?.of === a.info.id; if (!b || h < 8 || h >= (s.season() === "winter" ? 17 : 20) || s.age(a) < 6 || s.entw.isVisitor(a) || s.krank.of(a) || (!me && !sits ? !this.scenes.length || !r.chance(MALER.ask * a.info.temperament.curiosity) : !e || !r.chance(me ? MALER.own : MALER.sit))) return false; const dur = me ? r.range(70, 130) : r.range(30, 60);
    s.assign(a, s.taskHelpers(a).inside(b, me ? "working" : "idle", dur, T.walk, me ? (e!.k === "scene" ? T.doScene : T.doPaint(this.ag(e!.of) ? s.first(this.ag(e!.of)!) : "…")) : sits ? r.pick(T.sit) : r.pick(T.look), { kind: "malen", onDone: (x) => { if (this.easel === e && e && (me || sits)) e.done += dur * (me ? 1 : 1.5) * (s.entw.law("oelfarbe") ? 1.15 : 1) * (s.entw.law("dunkelkammer") ? 1.15 : 1); s.life.addJoy(x, 0.008); x.needs.curiosity = Math.max(0, x.needs.curiosity - 0.2); } })); return true;
  }
  god(ev: "scandal_portrait" | "masterpiece") {
    const s = this.s, r = this.r, a = this.ag(this.who), L = s.living().filter((x) => x !== a && s.age(x) >= 20 && !s.entw.isVisitor(x) && !x.inside?.startsWith("@")); if (ev === "scandal_portrait") { const o = L.length ? r.pick(L) : undefined; if (this.house() && a && o) this.scandal(a, o); else if (o) { s.setEmotion(o, "anger", 0.7); s.life.addJoy(o, -0.04); s.addChron("event", T.chalk(o.info.name), [o.info.id], 0); } return; }
    for (const x of s.living()) s.life.addJoy(x, 0.03); s.treasury += 40; if (this.house() && a) { this.skill = clamp(this.skill + 0.1); s.drama.addRep(a, 0.2); s.life.addJoy(a, 0.15); s.setEmotion(a, "joy", 1); this.scenes.push({ text: T.village, day: s.dayAbs(), by: a.info.name, art: 1 }); if (this.scenes.length > MALER.scenes) this.scenes.shift(); s.addChron("festival", T.master(a.info.name), [a.info.id], 0); } else s.addChron("festival", T.passing, [], 0);
  }
  notes(a: Agent): string[] { const p = this.portraits.find((x) => x.of === a.info.id); return [...(this.who === a.info.id ? [T.notePainter(this.total)] : []), ...(p ? [T.note(p.by)] : [])]; }
  view(): StudioView | undefined { if (!this.house()) return undefined; const a = this.ag(this.who), e = this.easel, o = this.ag(e?.of); return { ...(a ? { who: a.info.name } : {}), portraits: this.total, scenes: this.scenes.slice(-4).reverse().map((x) => ({ text: x.text, by: x.by })), n: this.scenes.length, guests: this.guests, ...(e ? { easel: e.k === "scene" ? { pct: Math.round(clamp(e.done / MALER.scene) * 100) } : { of: o?.info.name ?? "", pct: Math.round(clamp(e.done / MALER.portrait) * 100) } } : {}), ...(this.forged ? { forged: this.forged } : {}), ...(this.scandals ? { scandals: this.scandals } : {}), ...(this.mark ? { mark: true as const } : {}) }; }
}
