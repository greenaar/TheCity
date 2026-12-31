// [Newcomers] People from far away with a language, food and customs of their own (server/fremde.ts, class Fremde, sim.fremde).
//  • A family from one of three invented peoples settles down when there is room; later another one, maybe of a different people.
//  • Everybody has a `tongue` 0..1: how well they speak the language of the village. Children learn twice as fast; whoever has a parent from there
//    grows up with both. At first there are misunderstandings, later loan words, dishes at the inn and a craft nobody here knew.
//  • Once a year they celebrate their feast. When they are accepted (`accept` 0..1) the whole village comes.
//  • Hardship, gate "friction" (reife.ts): suspicion, a smeared door, and the council has to say whether the same law holds for everybody.
import type { FolkId, NewcomerView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/fremde.ts";
import { T as SIM } from "./text/sim.ts";

export const FREMDE = { people: 65, day: 180, chance: 0.012, gap: [150, 300] as const, most: 4, contact: [9, 16] as const, learn: 0.0028, friction: 0.008, rights: 200, join: 0.45, craft: 0.3 };
interface Folk { f: string[]; m: string[]; sur: string[]; shirt: string[]; pants: string; mods: Partial<Record<Lever, number>>; /** day of the year of their feast */ feast: number }
export const FOLK: Record<FolkId, Folk> = {
  sunhar: { f: ["Ilari", "Sefa", "Nouri", "Tamsa", "Yelin"], m: ["Haro", "Kesim", "Odan", "Rafi", "Selu"], sur: ["Amarun", "Belqasi", "Senhari", "Tarouk"], shirt: ["#d08a2a", "#c2603a", "#d8a93c"], pants: "#6a4a3a", mods: { weben: 1.06 }, feast: 250 },
  veyla: { f: ["Aslauk", "Brinna", "Eiva", "Runja", "Sölvi"], m: ["Arnvid", "Eskil", "Hauk", "Torm", "Ulvar"], sur: ["Fjellheim", "Isbrekke", "Steinvoll", "Vintermo"], shirt: ["#3a6a8a", "#4a7a9a", "#2f5a78"], pants: "#4a4238", mods: { vieh: 1.06 }, feast: 350 },
  orrin: { f: ["Dalka", "Ruvena", "Mirol", "Zelie", "Vesna"], m: ["Bogdar", "Jarek", "Lubor", "Milan", "Stoyan"], sur: ["Korrani", "Oravec", "Ruselka", "Topolyn"], shirt: ["#8a3a5a", "#7a2f4a", "#a04a5a"], pants: "#3a3a4a", mods: { fisch: 1.06 }, feast: 95 },
};
interface Member { folk: FolkId; tongue: number; since: number; /** born here */ born?: true; told?: number }
export interface FremdeSave { v: 1; who: Record<string, Member>; accept: number; next: number; contact: number; asked: number; words: number; dish: FolkId[]; feasts: number; came: number }

export class Fremde {
  who: Record<string, Member> = {}; /** 0..1 how much they belong */ accept = 0.4; words = 0; dish: FolkId[] = []; feasts = 0; came = 0; private next = 0; private contact = 0; private asked = -999; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 317 + 11 + Math.floor(this.s.T)); }
  save(): FremdeSave { return { v: 1, who: this.who, accept: this.accept, next: this.next, contact: this.contact, asked: this.asked, words: this.words, dish: this.dish, feasts: this.feasts, came: this.came }; }
  load(d?: FremdeSave) { this.who = d?.who ?? {}; this.accept = d?.accept ?? 0.4; this.next = d?.next ?? 0; this.contact = d?.contact ?? 0; this.asked = d?.asked ?? -999; this.words = d?.words ?? 0; this.dish = d?.dish ?? []; this.feasts = d?.feasts ?? 0; this.came = d?.came ?? 0; this.reseed(); }
  members(): Agent[] { return Object.keys(this.who).map((id) => this.s.agents.get(id)).filter((a): a is Agent => !!a?.alive); }
  folkOf(a: Agent) { return this.who[a.info.id]?.folk; }
  private locals(min = 16) { const s = this.s; return s.living().filter((a) => s.age(a) >= min && !this.who[a.info.id] && !s.entw.isVisitor(a) && !a.inside?.startsWith("@")); }
  /** entwicklung.ts: the craft they have brought along */
  mods(): Partial<Record<Lever, number>>[] { if (this.accept < FREMDE.craft) return []; const F = new Set(this.members().filter((a) => this.s.age(a) >= 16).map((a) => this.who[a.info.id]!.folk)); return [...F].map((f) => FOLK[f].mods); }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(); for (const id of Object.keys(this.who)) if (!s.agents.get(id)?.alive) delete this.who[id];
    if (d >= this.next && this.came < FREMDE.most && d >= FREMDE.day && s.reife.people() >= FREMDE.people && s.season() !== "winter" && !s.wohnen.crowded() && !s.land.ration && !s.krank.quarantine && s.drama.strangersAllowed() && r.chance(FREMDE.chance)) this.arrive();
    const M = this.members(); if (!M.length) return;
    for (const a of M) {
      const m = this.who[a.info.id]!; if (m.tongue >= 1) continue;
      m.tongue = clamp(m.tongue + FREMDE.learn * (0.5 + a.info.temperament.curiosity) * (s.age(a) < 15 ? 2 : 1));
      const step = m.tongue >= 1 ? 2 : m.tongue >= 0.5 ? 1 : 0;
      if (step > (m.told ?? 0)) { m.told = step; if (!m.born && s.age(a) >= 6) s.story(`fremde_sprache${step}`, 30, "misc", step === 2 ? T.fluent(a.info.name) : T.half(a.info.name), [a.info.id], 0); }
    }
    this.accept = clamp(this.accept + 0.0009 * (0.4 + M.reduce((n, a) => n + this.who[a.info.id]!.tongue, 0) / M.length));
    if (d >= this.contact) { this.contact = d + r.int(...FREMDE.contact); this.meet(M); }
    for (const f of new Set(M.map((a) => this.who[a.info.id]!.folk))) if (d % 360 === FOLK[f].feast && M.some((a) => s.age(a) >= 16 && this.who[a.info.id]!.folk === f)) this.feast(f);
    const lv = s.reife.level("friction"); if (lv > 0 && r.chance(FREMDE.friction * lv * (1.15 - this.accept))) this.trouble();
    if (lv > 0 && this.accept < 0.3 && d - this.asked > FREMDE.rights && !s.drama.hasMotion("fremde_recht")) { this.asked = d; s.drama.motion({ kind: "ext", ext: "fremde_recht", prio: 4 }); }
  }
  /** a family: grown-ups and children, a cart, words nobody understands */
  private arrive(want?: FolkId): Agent[] {
    const s = this.s, r = this.r, have = new Set(Object.values(this.who).map((m) => m.folk)), ids = Object.keys(FOLK) as FolkId[], folk = want ?? (have.size && r.chance(0.5) ? r.pick([...have]) : r.pick(ids)), F = FOLK[folk];
    const homeId = (s.buildings.find((b) => b.kind === "house" && b.construction === undefined && !b.abandoned && !(b.residents ?? []).some((id) => s.agents.get(id)?.alive)) ?? s.buildings.find((b) => b.kind === "tavern"))?.id; if (!homeId) return [];
    this.next = s.dayAbs() + r.int(...FREMDE.gap); this.came++;
    const surname = r.pick(F.sur), used = new Set<string>(), first = (sex: "f" | "m") => { const L = F[sex].filter((n) => !used.has(n)), n = r.pick(L.length ? L : F[sex]); used.add(n); return n; };
    const fa = r.int(24, 38), f = s.createAgent({ name: first("f"), surname, sex: "f", age: fa, job: s.economy.pickJob(undefined, "farmer"), homeId }), m = s.createAgent({ name: first("m"), surname, sex: "m", age: fa + r.int(-2, 5), job: "farmer", homeId }); s.marry(m, f, false); const L = [f, m];
    for (let i = r.int(1, 3); i > 0; i--) { const sex = r.chance(0.5) ? "f" as const : "m" as const; L.push(s.createAgent({ name: first(sex), surname, sex, age: r.int(2, Math.min(13, fa - 19)), job: "child", homeId, parents: [m, f] })); }
    const e = r.chance(0.5) ? s.tiles.eastEdge : s.tiles.westEdge;
    for (const a of L) {
      this.who[a.info.id] = { folk, tongue: s.age(a) >= 15 ? r.range(0, 0.12) : 0, since: s.dayAbs() }; a.info.look = { ...a.info.look, shirt: r.pick(F.shirt), pants: F.pants };
      a.coins = s.age(a) >= 18 ? r.int(15, 45) : 0; a.inside = undefined; a.x = e.x + 0.5; a.y = e.y + 0.5; s.life.ensure(a).arrived = s.dayAbs();
      for (const b of L) if (b !== a) s.setRel(a, b, 0.8); s.remember(a, T.cameMem); s.outbox.push({ type: "agentAdded", agent: a.info });
    }
    this.contact = s.dayAbs() + r.int(3, 7); s.addChron("arrival", T.arrive[folk](surname, L.length), L.map((a) => a.info.id), 0); return L;
  }
  /** sim.birth: whoever has a parent from there belongs to both */
  onBirth(baby: Agent, m: Agent, f: Agent) { const p = this.who[f.info.id] ?? this.who[m.info.id]; if (p) this.who[baby.info.id] = { folk: p.folk, tongue: 0.4, since: this.s.dayAbs(), born: true, told: 1 }; }
  /** something small happens between them and the others */
  private meet(M: Agent[]) {
    const s = this.s, r = this.r, A = M.filter((a) => s.age(a) >= 7 && !a.inside?.startsWith("@")), L = this.locals(7); if (!A.length || L.length < 5) return;
    const a = r.pick(A), kid = s.age(a) < 15, pool = L.filter((x) => (s.age(x) < 15) === kid), b = r.weighted(pool.length ? pool : L, (x) => 0.2 + Math.max(0, (x.beliefs.Fremde ?? 0) + 0.5) + x.info.temperament.curiosity), m = this.who[a.info.id]!, F = m.folk;
    let text: string, up = 0.02; const near = (n: number) => { s.setRel(a, b, (a.rel[b.info.id] ?? 0) + n); s.setRel(b, a, (b.rel[a.info.id] ?? 0) + n); };
    if (m.tongue < 0.35 && r.chance(0.6)) { near(0.04); s.life.addJoy(b, 0.02); text = r.pick(T.mixup)(a.info.name, b.info.name); }
    else if (!this.dish.includes(F) && this.accept > 0.42 && r.chance(0.5)) { this.dish.push(F); up = 0.05; for (const x of s.living()) if (r.chance(0.5)) s.life.addJoy(x, 0.015); text = T.dish[F](a.info.name); }
    else if (m.tongue > 0.3 && this.words < T.words.length && r.chance(0.45)) { const w = T.words[this.words++]!; near(0.05); text = w(a.info.name); }
    else if (!kid && r.chance(0.4)) { near(0.08); const l = s.life.ensure(b); l.skill = clamp((l.skill ?? 0.3) + 0.03); up = 0.03; text = T.craft[F](a.info.name, b.info.name); }
    else { near(0.12); b.beliefs.Fremde = clamp((b.beliefs.Fremde ?? 0) + 0.08, -1, 1); s.remember(b, T.friendMem(a.info.name)); text = r.pick(kid ? T.kids : T.friends)(a.info.name, b.info.name); }
    this.accept = clamp(this.accept + up); s.story("fremde_begegnung", 6, "misc", text, [a.info.id, b.info.id], 0);
  }
  private feast(f: FolkId) {
    const s = this.s, all = this.accept >= FREMDE.join, M = this.members(); this.feasts++; for (const a of M) { s.life.addJoy(a, all ? 0.12 : 0.05); s.setEmotion(a, all ? "joy" : "sadness", 0.6); }
    if (all) {
      for (const a of this.locals(4)) if (this.r.chance(0.5)) { s.life.addJoy(a, 0.04); a.needs.social = clamp(a.needs.social - 0.3); a.beliefs.Fremde = clamp((a.beliefs.Fremde ?? 0) + 0.03, -1, 1); }
      s.festivalUntil = Math.max(s.festivalUntil, s.T + 21 * 60); this.accept = clamp(this.accept + 0.04);
    }
    s.addChron("festival", (all ? T.feastAll : T.feastFew)[f], M.slice(0, 4).map((a) => a.info.id), 0);
  }
  /** suspicion always falls on those who came last */
  private trouble() {
    const s = this.s, r = this.r, A = this.members().filter((a) => s.age(a) >= 14 && !a.inside?.startsWith("@")), L = this.locals(18); if (!A.length || L.length < 4) return;
    const a = r.pick(A), by = r.weighted(L, (x) => 0.02 + Math.max(0, 0.4 - (x.beliefs.Fremde ?? 0)) * (0.4 + x.info.temperament.anxiety + x.info.temperament.stubbornness));
    const brave = L.filter((x) => x !== by && x.info.conscience > 0.6 && (x.beliefs.Fremde ?? 0) > -0.1).sort((p, q) => (q.rel[a.info.id] ?? 0) + q.info.conscience - (p.rel[a.info.id] ?? 0) - p.info.conscience)[0];
    s.setEmotion(a, "sadness", 0.8); s.life.addJoy(a, -0.05); s.remember(a, T.hurtMem); s.setRel(a, by, (a.rel[by.info.id] ?? 0) - 0.25); this.accept = clamp(this.accept - 0.06);
    s.addChron("conflict", r.pick(T.trouble)(a.info.name, by.info.name), [a.info.id, by.info.id], 0);
    if (brave && r.chance(0.55)) {
      this.accept = clamp(this.accept + 0.07); s.drama.addRep(brave, 0.08); s.drama.addRep(by, -0.06); s.setRel(a, brave, (a.rel[brave.info.id] ?? 0) + 0.3); s.setRel(brave, a, (brave.rel[a.info.id] ?? 0) + 0.15);
      s.addChron("misc", T.brave(brave.info.name, a.info.name), [brave.info.id, a.info.id], 0);
    } else s.drama.onDispute(a, by, 0.8, T.why);
  }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.fremde_recht = {
      text: () => T.motion, lean: (a) => (this.who[a.info.id] ? 1 : 0) + (a.beliefs.Fremde ?? 0) * 0.7 + (a.info.conscience - 0.45) * 0.8 - a.info.temperament.anxiety * 0.15,
      apply: (_q, pass) => {
        if (pass) { this.accept = clamp(this.accept + 0.25); for (const a of this.members()) { s.life.addJoy(a, 0.1); s.setEmotion(a, "joy", 0.8); } return T.motionYes; }
        this.accept = clamp(this.accept - 0.05);
        const sad = this.members().filter((a) => s.age(a) >= 18 && !a.spouse && !s.living().some((k) => s.age(k) < 15 && k.info.parents.includes(a.info.id)))[0];
        if (sad && s.reife.people() > 60) s.drama.depart(sad, SIM.cause.movedAway, T.leaves(sad.info.name), "event");
        return T.motionNo;
      },
    };
  }
  god(ev: "prejudice" | "welcome_feast") {
    const s = this.s, M = this.members();
    if (ev === "prejudice") {
      if (M.some((a) => s.age(a) >= 14)) this.trouble();
      else { for (const a of s.living()) if (a.info.temperament.anxiety > 0.4) a.beliefs.Fremde = clamp((a.beliefs.Fremde ?? 0) - 0.05, -1, 1); s.addChron("conflict", T.rumour, [], 0); }
      return;
    }
    if (!M.length && !s.wohnen.crowded()) this.arrive(); this.accept = clamp(this.accept + 0.3);
    for (const a of s.living()) if (s.age(a) > 3) { s.life.addJoy(a, 0.03); a.beliefs.Fremde = clamp((a.beliefs.Fremde ?? 0) + 0.08, -1, 1); if (this.r.chance(0.3)) s.setEmotion(a, "joy", 0.6); }
    s.addChron("festival", T.table, this.members().slice(0, 3).map((a) => a.info.id), 0);
  }
  notes(a: Agent): string[] { const m = this.who[a.info.id]; return m ? [T.note(T.folk[m.folk], m.tongue < 0.25 ? 0 : m.tongue < 0.6 ? 1 : m.tongue < 1 ? 2 : 3, !!m.born)] : []; }
  view(): NewcomerView | undefined {
    const M = this.members(); if (!M.length) return undefined;
    const n: Partial<Record<FolkId, number>> = {}, homes: Record<string, FolkId> = {};
    for (const a of M) { const f = this.who[a.info.id]!.folk; n[f] = (n[f] ?? 0) + 1; if (this.s.bById.get(a.info.homeId)?.kind === "house") homes[a.info.homeId] ??= f; }
    return { folk: (Object.entries(n) as [FolkId, number][]).map(([id, k]) => ({ id, name: T.folk[id], n: k })), accept: Math.round(this.accept * 100), speak: Math.round(M.reduce((q, a) => q + this.who[a.info.id]!.tongue, 0) / M.length * 100), dishes: this.dish.length, words: this.words, feasts: this.feasts, homes };
  }
}
