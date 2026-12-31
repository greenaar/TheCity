// [Petitions] Villagers bring their dilemmas to whoever is listening (server/bitten.ts, class Bitten, sim.bitten).
//  • Every one or two weeks somebody asks for a sign. The player answers or stays silent; the village lives on either way.
//  • `trust` (0..1): how much people believe that somebody hears them. Answers raise it, silence lets it fade; it decides how well advice works.
//  • Small matters from the start; grave ones (mercy, sickness, hunger, leaving) wait for the gate "gravity" (reife.ts).
//  • A setting (`on`), off by default: nobody asks for anything until it is switched on in the game menu.
//  • Answers need the god password like every other intervention (main.ts), but nothing happens that a villager did not ask for.
import type { PetitionView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import { Rng, clamp } from "./rng.ts";
import { jobLabel } from "./speech.ts";
import { special } from "./jugend.ts";
import { T } from "./text/bitten.ts";
import { T as SIM } from "./text/sim.ts";

export const BITTE = { gap: [8, 15] as const, days: 12, early: 60, most: 2, quiet: 3, grave: 0.35, gift: 20, healer: 80 };
export const SMALL = ["quarrel", "dream", "chest", "courage", "feast", "plan", "old"] as const;
export const GRAVE = ["mercy", "healer", "bread", "leave"] as const;
export type PetitionKind = (typeof SMALL)[number] | (typeof GRAVE)[number];
/** a setting of the village (game menu), off unless somebody switches it on */
interface Petition { id: number; kind: PetitionKind; who: string; other?: string; day: number; until: number }
export interface BittenSave { v: 1; on: boolean; open: Petition[]; next: number; id: number; trust: number; silent: number; count: { answered: number; silent: number }; mem: Record<string, [number, number]> }

export class Bitten {
  on = false; open: Petition[] = []; trust = 0.5; count = { answered: 0, silent: 0 }; /** heard / not heard, per person */ mem: Record<string, [number, number]> = {};
  private next = 0; private id = 1; private silent = 0; private asked = new Set<string>(); private r = new Rng(1);
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 263 + 23 + Math.floor(this.s.T)); }
  save(): BittenSave { return { v: 1, on: this.on, open: this.open, next: this.next, id: this.id, trust: this.trust, silent: this.silent, count: this.count, mem: this.mem }; }
  load(d?: BittenSave) { this.on = d?.on ?? false; this.open = d?.open ?? []; this.next = d?.next ?? 0; this.id = d?.id ?? 1; this.trust = d?.trust ?? 0.5; this.silent = d?.silent ?? 0; this.count = d?.count ?? { answered: 0, silent: 0 }; this.mem = d?.mem ?? {}; this.reseed(); }
  private ag(id?: string): Agent | undefined { const a = id ? this.s.agents.get(id) : undefined; return a?.alive ? a : undefined; }
  private heard(a: Agent, i: 0 | 1) { const m = (this.mem[a.info.id] ??= [0, 0]); m[i]++; }

  daily() {
    const s = this.s, d = s.dayAbs(); this.asked.clear();
    for (const id of Object.keys(this.mem)) if (!this.ag(id)) delete this.mem[id];
    this.open = this.open.filter((p) => this.ag(p.who) && (!p.other || this.ag(p.other)));
    for (const p of [...this.open]) if (d >= p.until) this.silence(p);
    if (!this.on) return;
    if (!this.next) this.next = d + this.r.int(4, 8);
    if (d < this.next || this.open.length >= (d < BITTE.early ? 1 : BITTE.most)) return;
    this.next = d + this.r.int(...BITTE.gap) * (this.silent >= BITTE.quiet ? 3 : 1); // nobody shouts at a wall for ever
    this.ask(this.r.chance(BITTE.grave * s.reife.level("gravity")));
  }
  /** the setting: switched off, whoever is waiting goes home without a grudge */
  enable(on: boolean) { if (on === this.on) return; this.on = on; this.open = []; this.silent = 0; this.next = on ? this.s.dayAbs() + 1 : 0; }
  /** who has something on their mind? */
  find(kind: PetitionKind): { who: Agent; other?: Agent } | undefined {
    const s = this.s, r = this.r, busy = new Set(this.open.flatMap((p) => [p.who, p.other])), L = s.living().filter((a) => !s.entw.isVisitor(a) && !a.inside?.startsWith("@") && !busy.has(a.info.id) && !s.jugend.isAway(a) && !special(s, a)), A = L.filter((a) => s.age(a) >= 18), one = (Q: Agent[]) => (Q.length ? { who: r.pick(Q) } : undefined);
    switch (kind) {
      case "quarrel": { const Q = Object.entries(s.drama.feuds).filter(([, f]) => f.g > 0.3).map(([k]) => k.split("+").map((id) => A.find((a) => a.info.id === id))).filter((p): p is Agent[] => p.every(Boolean)); const p = Q.length ? r.pick(Q) : undefined; return p && { who: p[0]!, other: p[1]! }; }
      case "dream": { const Q = Object.entries(s.jugend.dreams).filter(([, o]) => o.want && o.yields).map(([id, o]) => ({ who: this.ag(id), other: this.ag(o.by) })).filter((p): p is { who: Agent; other: Agent } => !!p.who && !!p.other && L.includes(p.who)); return Q.length ? r.pick(Q) : undefined; }
      case "chest": return s.treasury > 150 ? one(A.filter((a) => a.coins < 12)) : undefined;
      case "courage": { const Q = A.filter((a) => !this.ag(a.spouse) && s.age(a) < 50 && a.info.job !== "priest" && a.info.job !== "monk" && !s.naehe.partnerOf(a) && a.info.temperament.anxiety > 0.4).map((a) => ({ who: a, other: A.filter((b) => b !== a && !this.ag(b.spouse) && b.info.sex !== a.info.sex && !s.naehe.partnerOf(b) && !["priest", "monk"].includes(b.info.job) && Math.abs(s.age(a) - s.age(b)) < 12 && !a.info.parents.some((p) => b.info.parents.includes(p)) && (a.rel[b.info.id] ?? 0) > 0.3).sort((p, q) => (a.rel[q.info.id] ?? 0) - (a.rel[p.info.id] ?? 0))[0]! })).filter((p) => p.other); return Q.length ? r.pick(Q) : undefined; }
      case "feast": return s.food > L.length * 25 && !s.land.ration ? one(A.filter((a) => a.info.temperament.sociability > 0.6)) : undefined;
      case "plan": return one(A.filter((a) => a.info.temperament.curiosity > 0.65));
      case "old": { const o = one(L.filter((a) => a.info.job === "elder")), y = L.filter((a) => s.age(a) >= 14 && s.age(a) < 25); return o && y.length ? { ...o, other: r.pick(y) } : undefined; }
      case "mercy": return one(A.filter((a) => (s.drama.record[a.info.id] ?? 0) >= 2));
      case "healer": { const p = s.krank.serious(); const x = p.length ? r.pick(p) : undefined, w = x && (this.ag(x.spouse) ?? x.info.parents.map((i) => this.ag(i)).find(Boolean) ?? A.filter((a) => a.info.homeId === x.info.homeId && a !== x)[0]); return x && w && s.treasury > BITTE.healer + 40 ? { who: w, other: x } : undefined; }
      case "bread": return s.land.ration > 0 && s.economy.has("korn", 80) ? one(A) : undefined;
      case "leave": return one(A.filter((a) => a.mood < -0.05 && !["priest", "miller", "baker", "smith", "healer", "innkeeper", "teacher"].includes(a.info.job) && !this.ag(a.spouse)));
    }
  }
  /** god mode asks for a grave one at once */
  ask(grave: boolean): boolean {
    const s = this.s, d = s.dayAbs(), L = this.r.shuffle([...(grave ? GRAVE : SMALL)]);
    for (const kind of L) { const p = this.find(kind); if (!p) continue; this.open.push({ id: this.id++, kind, who: p.who.info.id, ...(p.other ? { other: p.other.info.id } : {}), day: d, until: d + BITTE.days }); s.remember(p.who, T.askMem); if (grave) s.addChron("event", T.graveStory(p.who.info.name), [p.who.info.id], 0); else s.story("bitte", 10, "misc", T.story(p.who.info.name, this.r.int(0, 2)), [p.who.info.id]); return true; }
    return grave ? this.ask(false) : false;
  }
  options(k: PetitionKind): string[] { return Object.keys(T.opts[k]); }
  private silence(p: Petition) {
    const s = this.s, a = this.ag(p.who); this.open = this.open.filter((x) => x !== p); this.count.silent++; this.silent++; this.trust = clamp(this.trust - 0.04, 0.1, 1); if (!a) return; this.heard(a, 1); s.remember(a, T.silentMem);
    a.beliefs.Glaube = clamp((a.beliefs.Glaube ?? 0) - 0.02, -1, 1); if (p.kind === "leave" && this.r.chance(0.4)) s.drama.depart(a, SIM.cause.movedAway, T.left(a.info.name), "misc");
  }
  /** the player's answer; false when the petition is gone or the answer unknown */
  answer(id: number, choice: string): boolean {
    const p = this.open.find((x) => x.id === id), a = this.ag(p?.who), b = this.ag(p?.other); if (!p || !a || !this.options(p.kind).includes(choice)) return false;
    const s = this.s, r = this.r, d = s.dayAbs(); this.open = this.open.filter((x) => x !== p); this.silent = 0; this.next = Math.min(this.next, d + r.int(...BITTE.gap)); this.count.answered++; this.trust = clamp(this.trust + 0.06, 0.1, 1); this.heard(a, 0);
    const work = r.chance(0.45 + this.trust * 0.5), joy = (x: Agent | undefined, v: number) => { if (x) s.life.addJoy(x, v); }, rel = (x: Agent, y: Agent, v: number) => s.setRel(x, y, (x.rel[y.info.id] ?? 0) + v), both = (v: number) => { if (b) { rel(a, b, v); rel(b, a, v); } };
    a.beliefs.Glaube = clamp((a.beliefs.Glaube ?? 0) + 0.05, -1, 1); a.needs.faith = clamp(a.needs.faith - 0.3); s.setEmotion(a, "curious", 0.4);
    switch (`${p.kind}.${choice}`) {
      case "quarrel.first": joy(a, 0.06); if (b) { joy(b, -0.05); s.setEmotion(b, "anger", 0.5); s.drama.addRep(a, 0.05); s.drama.addRep(b, -0.05); rel(b, a, -0.08); } break;
      case "quarrel.second": joy(b, 0.06); joy(a, -0.05); s.setEmotion(a, "anger", 0.5); if (b) { s.drama.addRep(b, 0.05); s.drama.addRep(a, -0.05); rel(a, b, -0.08); } break;
      case "quarrel.peace": { const f = b && s.drama.feuds[s.pair(a, b)]; if (work) { if (f) { f.g *= 0.2; f.st = 0; } both(0.25); } break; }
      case "dream.child": s.jugend.allow(a); joy(a, 0.1); if (b) rel(b, a, -0.04); break;
      case "dream.parent": joy(a, -0.04); if (b) { joy(b, 0.04); rel(b, a, 0.06); } break;
      case "chest.give": { const g = Math.min(BITTE.gift, s.treasury); s.treasury -= g; a.coins += g; joy(a, 0.08); break; }
      case "chest.work": { const l = s.life.ensure(a); l.skill = clamp(l.skill + 0.04); joy(a, work ? 0.02 : -0.03); break; }
      case "courage.speak": if (b) { if (work) { both(0.2); joy(a, 0.08); s.setEmotion(a, "love", 0.7); } else { joy(a, -0.04); s.setEmotion(a, "sadness", 0.5); } } break;
      case "courage.wait": a.info.temperament.anxiety = clamp(a.info.temperament.anxiety - 0.03, 0.02, 0.98); break;
      case "feast.yes": s.festivalUntil = Math.max(s.festivalUntil, s.T + 12 * 60); joy(a, 0.06); break;
      case "feast.no": s.economy.add("korn", 4, "extern"); joy(a, -0.02); break;
      case "plan.go": if (work) { s.entw.inspire(); joy(a, 0.08); } break;
      case "plan.later": { const l = s.life.ensure(a); l.skill = clamp(l.skill + 0.03); break; }
      case "old.teach": if (b) { const l = s.life.ensure(b); l.skill = clamp(l.skill + 0.08); both(0.15); joy(a, 0.06); } break;
      case "old.rest": joy(a, 0.08); a.needs.energy = 1; break;
      case "mercy.mercy": s.drama.record[a.info.id] = work ? 0 : 1; joy(a, 0.12); a.info.conscience = clamp(a.info.conscience + (work ? 0.12 : 0), 0, 1); for (const x of s.living()) if (s.age(x) >= 18 && x !== a && x.info.temperament.stubbornness > 0.7 && r.chance(0.4)) rel(x, a, -0.05); break;
      case "mercy.justice": { const g = Math.min(a.coins * 0.3, 25); a.coins -= g; s.treasury += g; joy(a, -0.06); s.drama.addRep(a, 0.04); break; }
      case "healer.send": s.treasury -= Math.min(BITTE.healer, s.treasury); if (b && r.chance(0.8)) { s.krank.recover(b); joy(a, 0.1); } break;
      case "healer.pray": if (b && r.chance(0.2 + this.trust * 0.25)) s.krank.recover(b); joy(a, 0.02); break;
      case "bread.open": if (s.economy.take("korn", 60)) for (const x of s.living()) { x.needs.hunger = clamp(x.needs.hunger - 0.3); s.life.addJoy(x, 0.02); } break;
      case "bread.save": joy(a, -0.05); s.drama.addRep(a, 0.03); break;
      case "leave.stay": if (work) { joy(a, 0.18); s.setEmotion(a, "calm", 0.6); } else s.drama.depart(a, SIM.cause.movedAway, T.left(a.info.name), "misc"); break;
      case "leave.go": s.drama.depart(a, SIM.cause.movedAway, T.blessed(a.info.name), "misc"); break;
    }
    if (a.alive) s.remember(a, T.heardMem(T.opts[p.kind][choice]!.label));
    s.addChron("event", T.answered(a.info.name, T.opts[p.kind][choice]!.told, work), [a.info.id, ...(b ? [b.info.id] : [])], 0); return true;
  }
  /** a quiet word at the church or the altar (sim.decide, free time) */
  freeTime(a: Agent): boolean {
    const s = this.s, p = this.open.find((x) => x.who === a.info.id); if (!p || this.asked.has(a.info.id)) return false; this.asked.add(a.info.id); const b = s.buildings.find((x) => x.kind === "altar" && x.construction === undefined) ?? s.buildings.find((x) => x.kind === "church"); if (!b) return false;
    s.assign(a, { kind: "bitte", activity: "praying", duration: this.r.range(20, 40), intentWalk: T.walk, intentDo: T.do, dest: b.door, ...(b.kind === "church" ? { enter: b.id } : {}), noTalk: true }); return true;
  }
  god(ev: "grave_matter" | "comfort") {
    const s = this.s; if (ev === "grave_matter") { if (this.on) this.ask(true); return; }
    for (const f of Object.values(s.drama.feuds)) f.g *= 0.5; for (const a of s.living()) { s.life.addJoy(a, 0.03); a.needs.faith = clamp(a.needs.faith - 0.3); } this.trust = clamp(this.trust + 0.2, 0.1, 1); s.addChron("event", T.comfort, [], 0);
  }
  notes(a: Agent): string[] { const p = this.open.find((x) => x.who === a.info.id), m = this.mem[a.info.id]; return [...(p ? [T.noteOpen] : []), ...(m ? [T.noteMem(m[0], m[1])] : [])]; }
  private names(p: Petition) { const a = this.ag(p.who), b = this.ag(p.other), o = this.s.jugend.dreams[p.who]; return [a?.info.name ?? "", b?.info.name ?? "", o && a ? jobLabel(o.job, a.info.sex) : "", o?.want && a ? jobLabel(o.want, a.info.sex) : ""] as const; }
  view(): PetitionView {
    return { on: this.on, trust: Math.round(this.trust * 100) / 100, ...this.count, open: this.open.filter((p) => this.ag(p.who)).map((p) => ({ id: p.id, who: p.who, name: this.ag(p.who)!.info.name, grave: (GRAVE as readonly string[]).includes(p.kind), text: T.text[p.kind](...this.names(p)), days: Math.max(0, p.until - this.s.dayAbs()), options: Object.entries(T.opts[p.kind]).map(([key, o]) => ({ key, label: o.label.replace("{a}", this.names(p)[0]).replace("{b}", this.names(p)[1]) })) })) };
  }
}
