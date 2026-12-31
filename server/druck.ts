// [Printing] Words in lead (server/druck.ts, class Druck, sim.druck).
//  • The council can set up a printing house once movable type is understood (law "lettern"). Somebody who likes to read becomes the printer.
//  • Every week or two a pamphlet: a discovery explained, an almanac for the farmers, songs, mockery of the head of the village. Whoever
//    can read picks one up on the square; explained discoveries spread much faster than by word of mouth. A copy goes to the library.
//  • Hardship, gate "print" (reife.ts): the council is asked to forbid a pamphlet (forbidden ones are read twice as eagerly, in secret),
//    and rumours in print ruin somebody's good name until a correction appears.
import type { PrintView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import { Rng, clamp } from "./rng.ts";
import { HYP } from "./knowledge.ts";
import { T } from "./text/druck.ts";

export const DRUCK = { gap: [9, 16] as const, readers: 0.45, secret: 0.7, idea: 0.32, keep: 30, ban: 0.16, rumour: 0.14, right: [14, 30] as const };
export type Sheet = "law" | "almanac" | "songs" | "satire" | "rumour" | "banned";
interface Pamphlet { id: number; kind: Sheet; day: number; law?: string; about?: string; read: number; right?: number }
export interface DruckSave { v: 1; printer?: string; list: Pamphlet[]; id: number; next: number; shelf: number; banned: number; pending?: number; harvest?: number }

export class Druck {
  printer?: string; list: Pamphlet[] = []; /** prints in the library */ shelf = 0; banned = 0; /** pamphlet the council is to decide on */ pending?: number; private harvest = -999; private id = 1; private next = 0; private r = new Rng(1); private registered = false; private picked = new Map<string, number>();
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 311 + 3 + Math.floor(this.s.T)); }
  save(): DruckSave { return { v: 1, printer: this.printer, list: this.list, id: this.id, next: this.next, shelf: this.shelf, banned: this.banned, pending: this.pending, harvest: this.harvest }; }
  load(d?: DruckSave) { this.printer = d?.printer; this.list = d?.list ?? []; this.id = d?.id ?? 1; this.next = d?.next ?? 0; this.shelf = d?.shelf ?? 0; this.banned = d?.banned ?? 0; this.pending = d?.pending; this.harvest = d?.harvest ?? -999; this.picked.clear(); this.reseed(); }
  private ag(id?: string): Agent | undefined { const a = id ? this.s.agents.get(id) : undefined; return a?.alive ? a : undefined; }
  house() { return this.s.buildings.find((b) => b.kind === "druckerei" && b.construction === undefined); }
  reads(a: Agent) { return this.s.age(a) >= 9 && (a.info.temperament.curiosity > 0.3 || ["teacher", "scholar", "priest", "merchant"].includes(a.info.job)) && !this.s.entw.isVisitor(a); }
  /** this year's almanac is in the farmers' pockets (economy.ts) */
  almanac() { return this.s.dayAbs() - this.harvest < 300 ? 1.04 : 1; }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(); if (!this.house()) return;
    if (!this.ag(this.printer)) { const L = s.living().filter((a) => s.age(a) >= 18 && s.age(a) < 60 && this.reads(a) && !["priest", "healer", "innkeeper"].includes(a.info.job)).sort((p, q) => q.info.temperament.curiosity - p.info.temperament.curiosity + (q.info.job === "scholar" ? 0.3 : 0) - (p.info.job === "scholar" ? 0.3 : 0)); const a = L[0]; if (!a) return; this.printer = a.info.id; this.next = d + 4; s.addChron("event", T.printer(a.info.name), [a.info.id], 0); return; }
    for (const p of this.list) if (p.right !== undefined && d >= p.right) { p.right = undefined; this.correct(p); }
    this.spread(); if (d < this.next || s.krank.quarantine) return; this.next = d + r.int(...DRUCK.gap); this.print(this.choose(d));
  }
  private choose(d: number): Sheet {
    const s = this.s, r = this.r, lv = s.reife.level("print"); if (lv > 0 && r.chance(DRUCK.rumour * lv)) return "rumour"; const doy = d % 360; if ((doy > 300 || doy < 25) && d - this.harvest > 200) return "almanac";
    return this.law() && r.chance(0.62) ? "law" : r.chance(0.5) ? "songs" : "satire";
  }
  /** a discovery that many have not heard of yet */
  private law(): string | undefined { const s = this.s, n = Math.max(1, s.living().filter((a) => s.age(a) >= 9).length), L = s.discovered.filter((id) => HYP.get(id)?.truth && s.know.convincedCount(id) < n * 0.75 && !this.list.slice(-8).some((p) => p.law === id)); return L.length ? this.r.weighted(L, (id) => 1.05 - s.know.convincedCount(id) / n) : undefined; }
  private print(kind: Sheet) {
    const s = this.s, r = this.r, a = this.ag(this.printer)!, d = s.dayAbs(), p: Pamphlet = { id: this.id++, kind, day: d, read: 0 }, ids = [a.info.id]; let text: string;
    if (kind === "law") { p.law = this.law(); const h = p.law && HYP.get(p.law); if (!h) { p.kind = "songs"; text = r.pick(T.songs)(a.info.name); } else text = T.law(a.info.name, h.short); }
    else if (kind === "almanac") { this.harvest = d; text = T.almanac(a.info.name); } else if (kind === "songs") text = r.pick(T.songs)(a.info.name);
    else if (kind === "satire") { const m = this.head(); p.about = m?.info.id; if (m) { s.drama.addRep(m, -0.05); s.setEmotion(m, "anger", 0.5); ids.push(m.info.id); } text = m ? T.satire(a.info.name, m.info.name) : r.pick(T.songs)(a.info.name); if (!m) p.kind = "songs"; }
    else { const L = s.living().filter((x) => s.age(x) >= 20 && x !== a && !s.entw.isVisitor(x) && !this.list.some((q) => q.about === x.info.id && q.kind === "rumour")), x = L.length ? r.weighted(L, (y) => 0.2 + Math.max(0, -(a.rel[y.info.id] ?? 0)) + (y.coins > 120 ? 0.5 : 0)) : undefined; if (!x) { p.kind = "songs"; text = r.pick(T.songs)(a.info.name); } else { p.kind = "rumour"; p.about = x.info.id; p.right = d + r.int(...DRUCK.right); s.drama.addRep(x, -0.25); s.setRel(x, a, (x.rel[a.info.id] ?? 0) - 0.4); s.setEmotion(x, "anger", 0.9); s.remember(x, T.rumourMem); s.drama.onDispute(x, a, 1, T.disputeWhy); ids.push(x.info.id); text = T.rumour(r.pick(T.lies), x.info.name); } }
    this.list.push(p); if (this.list.length > DRUCK.keep) this.list.shift(); if (s.buildings.some((b) => b.kind === "buecherei" && b.construction === undefined)) this.shelf++; a.coins += 2; s.story(`druck:${p.kind}`, p.kind === "songs" || p.kind === "satire" ? 25 : 8, p.kind === "rumour" ? "conflict" : "discovery", text!, ids, 0);
    if ((p.kind === "satire" || p.kind === "law") && this.pending === undefined && s.reife.open("print") && r.chance(DRUCK.ban * s.reife.level("print") * 2)) this.accuse(p);
  }
  private head(): Agent | undefined { const s = this.s; return this.ag(s.entw.stadt?.mayor) ?? s.living().filter((a) => s.age(a) >= 35).sort((p, q) => s.drama.repOf(q) - s.drama.repOf(p))[0]; }
  private accuse(p: Pamphlet) { const s = this.s; this.pending = p.id; const by = s.living().filter((a) => s.age(a) > 30 && (s.know.haltung(a) === "hueter" || a.info.job === "priest") && a.info.id !== this.printer)[0]; s.addChron("conflict", T.accuse(by?.info.name), by ? [by.info.id] : [], 0); s.drama.motion({ kind: "ext", ext: "druck_verbot", prio: 4, by: by?.info.id }); }
  /** the last pamphlets go from hand to hand */
  private spread() { const s = this.s, d = s.dayAbs(); for (const p of this.list) { if (d - p.day > 12) continue; const banned = p.kind === "banned"; for (const a of s.living()) if (this.reads(a) && !a.inside?.startsWith("@") && this.r.chance((banned ? DRUCK.secret : DRUCK.readers) / 8 * (0.4 + a.info.temperament.curiosity))) this.take(a, p); } }
  /** somebody has read it */
  private take(a: Agent, p: Pamphlet) {
    const s = this.s; p.read++; a.needs.curiosity = clamp(a.needs.curiosity - 0.15); this.picked.set(a.info.id, p.id); if (p.law) s.know.reads(a, p.law, DRUCK.idea); if (p.kind === "songs") s.life.addJoy(a, 0.02); else if (p.kind === "satire") { s.life.addJoy(a, 0.02); if (this.r.chance(0.2)) s.setEmotion(a, "joy", 0.5); } else if (p.kind === "banned") a.beliefs.Obrigkeit = clamp((a.beliefs.Obrigkeit ?? 0) - 0.03, -1, 1);
    else if (p.kind === "rumour" && p.about && p.about !== a.info.id && this.ag(p.about) && a.info.temperament.curiosity < 0.7) a.rel[p.about] = clamp((a.rel[p.about] ?? 0) - 0.05, -1, 1);
  }
  private correct(p: Pamphlet) { const s = this.s, x = this.ag(p.about), a = this.ag(this.printer); if (!x || !a) return; s.drama.addRep(x, 0.25); s.drama.addRep(a, -0.05); s.setRel(x, a, (x.rel[a.info.id] ?? 0) + 0.25); s.setEmotion(x, "joy", 0.5); s.addChron("misc", T.correct(a.info.name, x.info.name), [a.info.id, x.info.id], 0); }
  private forbid(p: Pamphlet) { const s = this.s, a = this.ag(this.printer); p.kind = "banned"; p.day = s.dayAbs(); this.banned++; if (a) { s.setEmotion(a, "sadness", 0.8); s.remember(a, T.bannedMem); } }
  /** sim.decide, evenings and Sundays: reading on the square, or behind a shutter */
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, id = this.picked.get(a.info.id); if (id === undefined || !r.chance(0.3)) return false; this.picked.delete(a.info.id); const p = this.list.find((x) => x.id === id); if (!p) return false; const home = s.bById.get(a.info.homeId), H = s.taskHelpers(a);
    if (p.kind === "banned" && home) s.assign(a, H.inside(home, "learning", r.range(25, 50), T.secretWalk, T.secretDo, { kind: "lesen", noTalk: true })); else s.assign(a, H.outside(s.tiles.plaza, "learning", r.range(20, 45), T.readWalk, T.readDo(T.kind[p.kind]), { kind: "lesen" })); return true;
  }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.druck_verbot = { text: () => T.motion, lean: (a) => (a.beliefs.Obrigkeit ?? 0) * 0.5 + (a.beliefs.Glaube ?? 0) * 0.2 - (a.beliefs.Neues ?? 0) * 0.5 - (a.info.id === this.printer ? 1 : 0) - a.info.temperament.curiosity * 0.3 + (s.know.haltung(a) === "hueter" ? 0.4 : 0) + (this.list.find((p) => p.id === this.pending)?.about === a.info.id ? 0.7 : 0),
      apply: (_q, pass) => { const p = this.list.find((x) => x.id === this.pending); this.pending = undefined; if (pass && p) { this.forbid(p); return T.motionYes; } const a = this.ag(this.printer); if (a) s.drama.addRep(a, 0.1); return T.motionNo; } };
  }
  god(ev: "banned_book" | "good_read") {
    const s = this.s, on = !!this.house() && !!this.ag(this.printer);
    if (ev === "banned_book") { if (on) { this.print("satire"); this.forbid(this.list.at(-1)!); s.addChron("conflict", T.burnt, [], 0); } else { for (const a of s.living()) if (s.age(a) > 14 && a.info.temperament.curiosity > 0.5) { a.needs.curiosity = clamp(a.needs.curiosity + 0.3); } s.addChron("conflict", T.foreignBook, [], 0); } return; }
    const id = this.law() ?? s.discovered.at(-1); for (const a of s.living()) if (s.age(a) >= 9) { s.life.addJoy(a, 0.03); a.needs.curiosity = clamp(a.needs.curiosity - 0.4); if (id && this.r.chance(0.6)) s.know.reads(a, id, DRUCK.idea * 1.3); } s.addChron("discovery", T.goodRead(id ? HYP.get(id)?.short : undefined), [], 0);
  }
  notes(a: Agent): string[] { return a.info.id === this.printer && this.house() ? [T.note(this.list.length)] : []; }
  view(): PrintView | undefined { if (!this.house()) return undefined; const p = this.list.at(-1), a = this.ag(this.printer); return { printer: a?.info.name ?? "", who: a?.info.id ?? "", sheets: this.id - 1, shelf: this.shelf, banned: this.banned, ...(p ? { last: p.kind, read: p.read } : {}), ...(this.pending !== undefined ? { pending: true } : {}) }; }
}
