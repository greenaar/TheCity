// [Culture] What a village remembers (server/sagen.ts, class Sagen, sim.sagen).
//  • Legends: a real event from the chronicle is told at the inn (storytelling evenings, freizeit.ts). Every telling can change it:
//    numbers grow, something wondrous is added, in the end it was the grandfather. `origin` keeps what really happened.
//  • A legend told often becomes a song, later a custom that returns every year on its day. Whoever had a strong character leaves a saying.
//  • For the hero of a great legend who has died the council may vote on a memorial.
import { DAYS_PER_YEAR, type ChronicleEntry, type CultureView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import { Rng } from "./rng.ts";
import { T } from "./text/sagen.ts";
import { isDeparture } from "./text/sim.ts";

export const SAGE = { from: 45, every: 24, most: 8, rest: 3, song: 5, custom: 10, stone: 14, cost: 180 };
export interface Legend { id: number; origin: string; text: string; hero?: string; name?: string; as?: string; year: number; doy: number; tells: number; grown: number; wonder?: number; song?: string; custom?: number; lastFeast?: number; memorial?: boolean; asked?: number }
export interface SagenSave { v: 1; legends: Legend[]; next: number; last: number; told?: number; sayings: { text: string; name: string }[]; seen: number }

export class Sagen {
  legends: Legend[] = []; sayings: SagenSave["sayings"] = [];
  private next = 1; private last = 0; private told = 0; private seen = 0;
  private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 181 + 53 + Math.floor(this.s.T)); }
  save(): SagenSave { return { v: 1, legends: this.legends, next: this.next, last: this.last, told: this.told, sayings: this.sayings, seen: this.seen }; }
  load(d?: SagenSave) { this.legends = d?.legends ?? []; this.next = d?.next ?? 1; this.last = d?.last ?? 0; this.told = d?.told ?? 0; this.sayings = d?.sayings ?? []; this.seen = d?.seen ?? 0; this.reseed(); }

  daily() {
    const s = this.s, r = this.r, d = s.dayAbs(), doy = d % DAYS_PER_YEAR; this.register();
    if (d >= SAGE.from && d - this.last >= SAGE.every && r.chance(0.2)) { this.last = d; this.find(); }
    for (const l of this.legends) {
      if (l.custom !== undefined && doy === l.doy && (l.lastFeast ?? -999) < d - 200 && !s.krank.quarantine && !s.land.ration) {
        l.lastFeast = d; for (const a of s.living()) { s.life.addJoy(a, 0.02); a.needs.social = Math.max(0, a.needs.social - 0.3); }
        s.addChron("festival", T.feast(T.customs[l.custom % T.customs.length]!, l.as ?? l.name), l.hero ? [l.hero] : [], 0);
      }
      const h = l.hero ? s.agents.get(l.hero) : undefined;
      if (l.tells >= SAGE.stone && !l.memorial && h && !h.alive && !isDeparture(h.cause) && d - (l.asked ?? -999) > 200 && s.treasury > SAGE.cost + 200 && !s.drama.hasMotion("sage_stein")) { l.asked = d - 190; /* a full agenda may drop it: again after 10 days */ s.drama.motion({ kind: "ext", ext: "sage_stein", arg: String(l.id), prio: 2 }); }
    }
  }
  /** something worth telling: from the chronicle of the last weeks, with somebody in it */
  private find() {
    const s = this.s, now = s.dayAbs(), W: Partial<Record<ChronicleEntry["kind"], number>> = { event: 1, discovery: 1.2, conflict: 1, festival: 0.3, death: 0.2 };
    const L = s.chronicle.filter((e) => e.id > this.seen && W[e.kind] && e.agentIds.length > 0 && e.text.length > 40 && e.text.length < 230 && now - ((e.year - 1) * DAYS_PER_YEAR + e.day - 1) < 60 && s.agents.has(e.agentIds[0]!) && e.text.includes(s.agents.get(e.agentIds[0]!)!.info.name));
    if (!L.length) return; const e = this.r.weighted(L, (x) => W[x.kind]!), h = s.agents.get(e.agentIds[0]!)!; this.seen = e.id;
    if (this.legends.length >= SAGE.most) { const weak = [...this.legends].filter((l) => l.custom === undefined && !l.memorial).sort((p, q) => p.tells - q.tells)[0]; if (!weak) return; this.legends.splice(this.legends.indexOf(weak), 1); }
    this.legends.push({ id: this.next++, origin: e.text, text: e.text, hero: h.info.id, name: h.info.name, year: e.year, doy: (e.day - 1) % DAYS_PER_YEAR, tells: 0, grown: 0 });
  }
  /** freizeit.ts: a storytelling evening is over */
  evening(teller: Agent, listeners: Agent[]) {
    const s = this.s, r = this.r; if (!this.legends.length || s.dayAbs() - this.told < SAGE.rest || !r.chance(0.7)) return; this.told = s.dayAbs(); // an old story needs a few days of rest
    const l = r.weighted(this.legends, (x) => 1 + Math.min(8, x.tells) * 0.2); l.tells++;
    for (const a of listeners) if (a !== teller) { s.life.addJoy(a, 0.015); a.needs.curiosity = Math.max(0, a.needs.curiosity - 0.2); if (s.age(a) < 16) s.remember(a, T.heard(l.as ?? l.name ?? "")); }
    if (r.chance(0.35)) this.change(l);
    if (l.tells === SAGE.song) { l.song = r.pick(T.songs)(this.first(l)); s.addChron("festival", T.newSong(teller.info.name, l.song), [teller.info.id], 0); }
    else if (l.tells >= SAGE.custom && l.custom === undefined && this.legends.filter((x) => x.custom !== undefined).length < 3) { const used = this.legends.map((x) => x.custom), free = T.customs.map((_, i) => i).filter((i) => !used.includes(i)); l.custom = r.pick(free); s.addChron("event", T.newCustom(T.customs[l.custom]!, l.as ?? l.name), [teller.info.id], 0); }
    else if (l.tells % 4 === 1) s.story(`sage:${l.id}`, 25, "misc", T.told(teller.info.name, l.text), [teller.info.id], 0);
  }
  private first(l: Legend) { return (l.as ?? l.name ?? "").split(" ")[0]!; }
  /** the first number of what really happened: the story exaggerates it twelvefold at most */
  private first3(t: string) { return Number(t.match(/(?<![\d.,])\d{1,3}(?![\d.,]*\d)/)?.[0] ?? 1); }
  /** it gets better every time */
  private change(l: Legend) {
    const s = this.s, r = this.r, h = l.hero ? s.agents.get(l.hero) : undefined; l.grown++;
    if (l.wonder === undefined && r.chance(0.5)) l.wonder = r.int(0, T.wonders.length - 1);
    else if (/\d/.test(l.text) && r.chance(0.6)) l.text = l.text.replace(/(?<![\d.,])\d{1,3}(?![\d.,]*\d)/, (n) => String(Math.min(Math.max(12, this.first3(l.origin) * 12), Math.ceil(Number(n) * r.range(1.3, 2.2)))));
    else if (!l.as && l.name && h && s.year() - l.year >= 1) { // after a year it was an ancestor
      const p = h.info.parents.map((x) => s.agents.get(x)).filter((x): x is Agent => !!x); const o = p.length ? r.pick(p) : undefined; if (o) { l.text = l.text.replaceAll(l.name, o.info.name); l.as = o.info.name; }
    }
  }
  /** as it is told today */
  telling(l: Legend) { return `${l.text}${l.wonder !== undefined ? ` ${T.wonders[l.wonder]!}` : ""}`; }
  /** sim.die: whoever had a strong character stays in the language */
  onDeath(a: Agent) {
    const s = this.s, t = a.info.temperament; if (s.age(a) < 40 || s.entw.isVisitor(a) || s.dayAbs() < SAGE.from) return;
    const n = a.info.name, c: [number, string][] = [[t.stubbornness, T.say.stubborn(n)], [t.curiosity, T.say.curious(n)], [1 - t.anxiety, T.say.brave(n)], [t.anxiety, T.say.careful(n)], [t.sociability, T.say.merry(n)], [a.info.conscience, T.say.honest(n)]];
    const best = c.sort((p, q) => q[0] - p[0])[0]!; if (best[0] < 0.8 || !this.r.chance(0.6)) return;
    this.sayings.push({ text: best[1], name: n }); if (this.sayings.length > 6) this.sayings.shift(); s.addChron("misc", T.newSaying(best[1], n), [a.info.id], 0);
  }
  private register() {
    const s = this.s; if (this.registered || !s.drama?.extMotions) return; this.registered = true;
    const by = (q: { arg?: string }) => this.legends.find((l) => String(l.id) === q.arg);
    s.drama.extMotions.sage_stein = {
      text: (q: { arg?: string }) => T.stone(by(q)?.name ?? "", SAGE.cost), lean: (a: Agent, q: { arg?: string }) => (a.rel[by(q)?.hero ?? ""] ?? 0) * 0.6 + a.info.temperament.sociability * 0.4 - (a.coins < 10 ? 0.3 : 0) + 0.05,
      apply: (q: { arg?: string }, pass: boolean): string => { const l = by(q); if (!l?.name) return ""; l.asked = s.dayAbs(); if (!pass || s.treasury < SAGE.cost) return T.stoneNo(l.name); s.treasury -= SAGE.cost; l.memorial = true; for (const a of s.living()) s.life.addJoy(a, 0.02); return T.stoneYes(l.name); },
    };
  }
  view(): CultureView { return { legends: [...this.legends].sort((p, q) => q.tells - p.tells).slice(0, 4).map((l) => ({ text: this.telling(l), tells: l.tells, ...(l.grown ? { origin: l.origin } : {}), ...(l.song ? { song: l.song } : {}), ...(l.custom !== undefined ? { custom: T.customs[l.custom % T.customs.length]! } : {}), ...(l.memorial ? { memorial: true } : {}) })), sayings: this.sayings.slice(-3).map((x) => x.text) }; }
}
