// TheCity — chronicle & village newspaper ([Knowledge & Chronicle] area).
//  1. Novelty-weighted chronicle: Sim.story() asks `filter()` before an everyday story is written.
//     Every kind of story (key prefix + a name/number-free text signature) carries a decaying
//     "boredom" score; frequent kinds get rarer and rarer unless something is notable
//     (a record count, the first time for this person, a new place, a sermon on a new topic,
//     an unusual guest …). Routine kinds (worship service, tavern, advice from the priest …) appear
//     almost only when notable. Important entries (Sim.addChron: deaths, births, discoveries,
//     events) never pass through here and are never suppressed. Unknown categories from other
//     modules get the default treatment: first occurrences pass, repetitions fade.
//  2. Village gazette: once per village week the chronicler (teacher, else the most curious literate
//     adult) writes an issue with the language model – biased by their friendships and beliefs –
//     with a template fallback. The last 20 issues are saved and sent to the client.
import { looseJson } from "./ai/llm.ts";
import type { ChronicleEntry, ServerMsg, ZeitungIssue } from "../shared/protocol.ts";
import { DAYS_PER_YEAR, MINUTES_PER_DAY } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import { HYPS, convinced } from "./knowledge.ts";
import { persona } from "./ai/persona.ts";
import { T } from "./text/newspaper.ts";
import { T as PT } from "./text/persona.ts";
import { T as ST } from "./text/sim.ts";

export const PAPER = T.paper;
const MAX_ISSUES = 20;
/** boredom decays by this factor per village day (half-life ≈ 13.5 days) */
const DECAY = 0.95;
/** base pass rate for routine story kinds (×exp(-boredom)); unknown kinds use 1 */
const ROUTINE: Record<string, number> = {
  gottesdienst: 0.06, gasthaus: 0.06, rat: 0.1, sorgen: 0.25, erkundet: 0.25, teilen: 0.3, probe: 0.4, zeitung: 0.6,
  aberstreit: 0.35, disput: 0.3, verwirft: 0.4, einig: 0.5,
};
/** story kinds that are never filtered (season changes …) */
const ALWAYS = new Set(["saison"]);
/** how strongly boredom suppresses (p = rate · exp(-K·b)) */
const K = 1.4;
/** pass rate for kinds that are not routine (incl. unknown kinds of other modules) */
const DEFAULT_RATE = 0.7;

export interface ChronikSave {
  issues: ZeitungIssue[];
  nr: number;
  chronistId?: string;
  lastIssueDay?: number;
  /** boredom per kind: [value, at T] */
  bore?: Record<string, [number, number]>;
  /** highest published count per kind */
  numMax?: Record<string, number>;
  /** kind|agentId / kind|place pairs already published (capped) */
  seen?: string[];
  lastSermons?: string[];
}

const dayAbsOf = (e: { year: number; day: number }) => (e.year - 1) * DAYS_PER_YEAR + e.day - 1;

export class Chronik {
  /** false = old behaviour (for before/after measurements) */
  enabled = true;
  issues: ZeitungIssue[] = [];
  nr = 0;
  chronistId?: string;
  lastIssueDay = -1;
  private bore = new Map<string, [number, number]>();
  private numMax: Record<string, number> = {};
  private seen = new Set<string>();
  /** the last few sermon topics that made it into the chronicle */
  private lastSermons: string[] = [];
  private rolls = new Map<string, { day: number; r: number }>();
  private names?: { day: number; rx: RegExp | null; brx: RegExp | null };
  private pending = false;
  /** agents seen for the first time as (near-)adults after start: id → T (newcomers, not persisted) */
  private known?: Set<string>;
  private newcomers = new Map<string, number>();
  /** accepted / rejected per category since start (diagnostics) */
  counts: Record<string, [number, number]> = {};

  constructor(private sim: Sim) {}

  // ================================================================ 1. novelty filter
  /** name- and number-free signature of a chronicle text ("X seeks advice from Father X in the church.") */
  sig(text: string): string {
    const s = this.sim, d = s.dayAbs();
    if (!this.names || this.names.day !== d) {
      const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const ns = new Set<string>();
      for (const a of s.agents.values()) { ns.add(a.info.name); for (const p of a.info.name.split(" ")) if (p.length > 2) ns.add(p); }
      const list = [...ns].sort((x, y) => y.length - x.length).map(esc);
      const bl = s.buildings.map((b) => b.name).sort((x, y) => y.length - x.length).map(esc);
      this.names = { day: d, rx: list.length ? new RegExp(list.join("|"), "g") : null, brx: bl.length ? new RegExp(bl.join("|"), "g") : null };
    }
    let t = text;
    if (this.names.brx) t = t.replace(this.names.brx, "B");
    if (this.names.rx) t = t.replace(this.names.rx, "X");
    return t.replace(/\d+/g, "N").replace(/\s+/g, " ").split(" ").slice(0, 6).join(" ");
  }

  private boredom(k: string): number {
    const v = this.bore.get(k);
    if (!v) return 0;
    return v[0] * Math.pow(DECAY, (this.sim.T - v[1]) / MINUTES_PER_DAY);
  }
  private bump(k: string, by = 1) { this.bore.set(k, [this.boredom(k) + by, this.sim.T]); }
  private see(k: string) {
    this.seen.add(k);
    if (this.seen.size > 4000) { const it = this.seen.values(); for (let i = 0; i < 500; i++) this.seen.delete(it.next().value!); }
  }

  /** place phrase mentioned in a text (building name or "on the market" …), for "a different place" */
  private placeIn(text: string): string | undefined {
    for (const b of this.sim.buildings) if (b.kind !== "house" && text.includes(b.name)) return b.name;
    const m = text.match(T.placeRe);
    return m?.[1];
  }

  /**
   * Called by Sim.story() for everyday stories. Returns the (possibly enriched) text to write,
   * or null to skip this story. Never called for addChron() (important entries).
   */
  filter(key: string, kind: ChronicleEntry["kind"], text: string, ids: string[]): string | null {
    const cat = key.split(":")[0]!;
    const cnt = (this.counts[cat] ??= [0, 0]);
    if (!this.enabled || kind === "birth" || kind === "death" || ALWAYS.has(cat)) { cnt[0]++; return text; }
    const s = this.sim;
    const sig = "s:" + this.sig(text);
    const b = Math.max(this.boredom("c:" + cat), this.boredom(sig));
    let notable = 0;
    let out = text;
    const marks: string[] = [];
    // first time for this person in this kind of story
    const who = ids[0];
    // (only for per-person story keys like "rat:<id>" – in "gasthaus" the id is just whoever came in)
    if (who && key.includes(who) && !this.seen.has(`${cat}|${who}`)) { notable += 0.15; marks.push(`${cat}|${who}`); }
    // a different place
    const place = this.placeIn(text);
    if (place && !this.seen.has(`${cat}@${place}`)) { notable += 0.3; marks.push(`${cat}@${place}`); }
    // unusual count / record
    const num = Number(text.match(/\b(\d+)\b/)?.[1] ?? NaN);
    let record = false;
    if (Number.isFinite(num)) {
      // a record counts if clearly above the old one, or the old one is a month old (not +1 every week)
      const rec = this.numMax[cat], recT = this.numMax["T:" + cat] ?? -1e9;
      if (rec === undefined) notable += 0.2;
      else if (num > rec && s.T - recT > 14 * MINUTES_PER_DAY && (num >= rec + 2 || s.T - recT > 30 * MINUTES_PER_DAY)) { notable += 1; record = true; }
    }
    // routine kinds: only worth a line when something is different this time
    let sermonKey: string | undefined;
    if (cat === "gottesdienst") {
      const sermon = this.sermon();
      if (sermon) {
        out = out.replace(/\.$/, T.sermonTail(sermon.who, sermon.text));
        if (!this.lastSermons.includes(sermon.key)) { notable += 0.6; sermonKey = sermon.key; }
      }
    } else if (cat === "gasthaus") {
      const g = this.guest();
      if (g && !this.seen.has(`gast|${g.key}`)) { out = out.replace(/\.$/, `. ${g.text}`); notable += 0.6; marks.push(`gast|${g.key}`); }
    }
    if (record && cat in ROUTINE) out += T.recordTail;
    // one random roll per kind and day: repeated attempts on the same day don't add up
    const day = s.dayAbs();
    let roll = this.rolls.get(cat);
    if (!roll || roll.day !== day) { roll = { day, r: s.rng.next() }; this.rolls.set(cat, roll); }
    const p = (ROUTINE[cat] ?? DEFAULT_RATE) * Math.exp(-K * b);
    if (roll.r >= p + 0.5 * notable) { cnt[1]++; return null; }
    // accepted: the kind gets more boring
    cnt[0]++;
    this.bump("c:" + cat);
    this.bump(sig);
    for (const m of marks) this.see(m);
    if (Number.isFinite(num) && num > (this.numMax[cat] ?? -1)) { this.numMax[cat] = num; this.numMax["T:" + cat] = s.T; }
    if (sermonKey) { this.lastSermons.push(sermonKey); if (this.lastSermons.length > 6) this.lastSermons.shift(); }
    return out;
  }

  /** what the priest preaches about this Sunday (topic key + phrase) */
  private sermon(): { key: string; text: string; who: string } | undefined {
    const s = this.sim, pr = s.priests[0];
    if (!pr) return undefined;
    const who = T.he(pr.info.sex);
    const k = s.know.sermonHint();
    if (k) return { ...k, who };
    const d = s.dayAbs();
    const recentDeath = s.chronicle.some((e) => e.kind === "death" && d - dayAbsOf(e) <= 7);
    if (s.plagueUntil > s.T) return { key: "seuche", text: T.sermon.plague, who };
    if (recentDeath) return { key: "trost", text: T.sermon.consolation, who };
    if (s.festivalUntil > s.T - 3 * MINUTES_PER_DAY) return { key: "dank", text: T.sermon.thanks, who };
    if (s.food < s.living().length * 4) return { key: "teilen", text: T.sermon.sharing, who };
    const season = s.season();
    if (season === "autumn") return { key: "ernte", text: T.sermon.harvest, who };
    // otherwise: the priest's strongest conviction
    const bel = (["Glaube", "Teilen", "Fremde", "Obrigkeit", "Neues"] as const).map((b) => [b, pr.beliefs[b] ?? 0] as const)
      .sort((x, y) => Math.abs(y[1]) - Math.abs(x[1]))[0]!;
    const [neg, pos] = T.sermon.belief[bel[0]]!;
    return { key: `${bel[0]}${bel[1] >= 0 ? "+" : "-"}`, text: bel[1] >= 0 ? pos : neg, who };
  }

  /** an unusual guest in the tavern (or a hot debate at the table) */
  private guest(): { key: string; text: string } | undefined {
    const s = this.sim;
    const tav = s.buildings.find((b) => b.kind === "tavern");
    if (!tav) return undefined;
    const inside = s.living().filter((a) => a.inside === tav.id);
    const pr = inside.find((a) => a.info.job === "priest");
    if (pr) return { key: pr.info.id, text: T.guestPriest(pr.info.name) };
    const d = s.dayAbs();
    const nu = inside.find((a) => s.T - (this.newcomers.get(a.info.id) ?? -1e9) < 30 * MINUTES_PER_DAY);
    if (nu) return { key: nu.info.id, text: T.guestNewcomer(nu.info.name, nu.info.sex) };
    const sk = inside.find((a) => s.know.haltung(a) === "skeptiker"), hu = inside.find((a) => s.know.haltung(a) === "hueter");
    if (sk && hu) return { key: `debatte:${Math.floor(d / 30)}`, text: T.guestDebate(sk.info.name, hu.info.name) };
    const old = inside.find((a) => a.info.job === "elder" && s.age(a) > 60);
    if (old) return { key: old.info.id, text: T.guestElder(old.info.name, old.info.sex) };
    return undefined;
  }

  // ================================================================ 2. Village gazette
  literate(a: Agent): boolean {
    const s = this.sim, age = s.age(a), j = a.info.job;
    if (age < 8) return false;
    return ["teacher", "scholar", "priest", "merchant", "innkeeper"].includes(j) || age < 30 || a.info.temperament.curiosity > 0.65;
  }

  /** the chronicler: the teacher, else the most curious literate adult (sticky while able) */
  chronist(): Agent | undefined {
    const s = this.sim;
    const cur = this.chronistId ? s.agents.get(this.chronistId) : undefined;
    const ok = (a: Agent) => a.alive && s.age(a) >= 18 && this.literate(a) && a.info.job !== "child";
    const teacher = s.living().find((a) => a.info.job === "teacher" && ok(a));
    let next = cur && ok(cur) && (!teacher || cur === teacher) ? cur : teacher;
    if (!next) next = s.living().filter(ok).sort((x, y) => this.inkScore(y) - this.inkScore(x))[0];
    if (next && next.info.id !== this.chronistId) {
      const was = this.chronistId !== undefined;
      this.chronistId = next.info.id;
      s.addChron("misc", T.chronistStart(next.info.name, was, PAPER), [next.info.id], 0);
    }
    return next;
  }
  private inkScore(a: Agent) { return a.info.temperament.curiosity + (a.info.job === "scholar" ? 0.3 : 0) + 0.2 * a.info.temperament.sociability; }

  isChronist(a: Agent) { return a.info.id === this.chronistId && a.alive; }

  /** daily hook: a new issue at the start of every village week (Monday) */
  daily() {
    const s = this.sim, d = s.dayAbs();
    // who is new in the village? (immigrants, strangers – not babies)
    const first = !this.known;
    this.known ??= new Set();
    for (const a of s.living()) if (!this.known.has(a.info.id)) { this.known.add(a.info.id); if (!first && s.age(a) >= 12) this.newcomers.set(a.info.id, s.T); }
    if (d % 7 !== 0 || d === this.lastIssueDay || this.pending) return;
    const au = this.chronist();
    if (!au) return;
    this.lastIssueDay = d;
    // the paper prints what the village knows – no god's-eye secrets
    const living = s.living();
    const week = s.chronicle.filter((e) => {
      const x = dayAbsOf(e);
      if (x < d - 7 || x >= d || e.text.startsWith(ST.nobodyKnows) || e.kind === "love") return false; // [Romance] gossip stays at the well, not in the paper
      if (["death", "birth", "arrival", "festival"].includes(e.kind) || !e.agentIds.length) return true;
      return au.knows.includes(e.id) || living.filter((a) => a.knows.includes(e.id)).length >= 2;
    });
    if (!week.length) return;
    // dated (and the template prepared) when the week closes – the language model may take a while
    const tpl = this.template(au, week);
    const fallback = () => tpl;
    const llm = s.ai?.llm;
    if (!llm || !llm.available) { this.publish(fallback()); return; }
    this.pending = true;
    const { system, user } = this.prompt(au, week);
    llm.chat(system, user, 1100, 60000, 0.7).then((txt) => {
      const j = looseJson(txt);
      const arts = (Array.isArray(j?.artikel) ? j.artikel : []).map((x: any) => ({
        head: String(x.ueberschrift ?? x.titel ?? "").trim().slice(0, 90),
        text: String(x.text ?? "").replace(/\s+/g, " ").trim().slice(0, 700),
        kind: String(x.art ?? "").startsWith("mein") ? "meinung" as const : "bericht" as const,
      })).filter((x: { head: string; text: string }) => x.head && x.text.length > 20).slice(0, 5);
      if (arts.length < 2) throw new Error("too few articles");
      const base = fallback();
      this.publish({ ...base, title: String(j.titel ?? base.title).trim().slice(0, 100) || base.title, articles: arts, ai: true });
    }).catch((e) => {
      console.error(`[newspaper] LLM failed, using the template: ${String(e).slice(0, 120)}`);
      this.publish(fallback());
    }).finally(() => { this.pending = false; });
  }

  /** relationship-based bias: friend / foe / self */
  private bias(au: Agent, ids: string[]): "selbst" | "freund" | "gegner" | undefined {
    if (ids.includes(au.info.id)) return "selbst";
    let best = 0;
    for (const id of ids) { const v = au.rel[id] ?? 0; if (Math.abs(v) > Math.abs(best)) best = v; }
    return best > 0.35 ? "freund" : best < -0.15 ? "gegner" : undefined;
  }

  private debate() {
    const s = this.sim;
    const L = s.living().filter((a) => s.age(a) >= 12), n = Math.max(1, L.length);
    const sup = HYPS.filter((h) => !h.truth).map((h) => ({ h, n: L.filter((a) => convinced(a.ideas[h.id])).length })).sort((x, y) => y.n - x.n)[0]!;
    const law = HYPS.filter((h) => h.truth).map((h) => ({ h, n: L.filter((a) => convinced(a.ideas[h.id])).length })).sort((x, y) => x.n - y.n)[0]!;
    return { sup: sup.h, supPct: Math.round(100 * sup.n / n), law: law.h, lawPct: Math.round(100 * law.n / n) };
  }

  private prompt(au: Agent, week: ChronicleEntry[]) {
    const s = this.sim, t = s.time();
    const st = s.know.haltung(au);
    const lines = this.pick(week, 22).map((e) => {
      const b = this.bias(au, e.agentIds);
      return `- [${e.kind}] ${e.text}${b === "freund" ? T.biasFriend : b === "gegner" ? T.biasFoe : b === "selbst" ? T.biasSelf : ""}`;
    }).join("\n");
    const friends = Object.entries(au.rel).filter(([id, v]) => v > 0.4 && s.agents.get(id)?.alive).sort((x, y) => y[1] - x[1]).slice(0, 4).map(([id]) => s.agents.get(id)!.info.name);
    const foes = Object.entries(au.rel).filter(([id, v]) => v < -0.15 && s.agents.get(id)?.alive).sort((x, y) => x[1] - y[1]).slice(0, 3).map(([id]) => s.agents.get(id)!.info.name);
    const db = this.debate(), ks = s.know.stats();
    const system = T.promptSystem;
    const rej = Object.entries(au.ideas).filter(([, i]) => i.conf <= -0.25).map(([k]) => HYPS.find((h) => h.id === k)?.short).filter(Boolean) as string[];
    const recent = PT.recent.replace(/[:\s]+$/, "");
    const user = T.promptAuthor(persona(s, au, [], true).split("\n").filter((l) => !l.startsWith(recent)).join("\n")) +
      (rej.length ? T.promptRejected(rej) : "") +
      (st === "skeptiker" ? T.promptSkeptic : st === "hueter" ? T.promptKeeper : "") +
      (friends.length ? T.promptFriends(friends) : "") + (foes.length ? T.promptFoes(foes) : "") +
      T.promptIssue(PAPER, this.nr + 1, t.year, t.day) +
      T.promptDebate(db.supPct, db.sup.clause, ks.skeptiker, ks.hueter) +
      T.promptReports(lines) +
      T.promptTask;
    return { system, user };
  }

  /** the week's most newsworthy entries, one per signature, in chronological order */
  private pick(week: ChronicleEntry[], n: number) {
    const W: Record<ChronicleEntry["kind"], number> = { death: 6, birth: 5, arrival: 5, discovery: 4, festival: 3, event: 3, conflict: 3, misc: 1, wesen: 4 /* [Being] */, love: 0 };
    const seen = new Set<string>();
    const scored = week.map((e, i) => ({ e, i, w: W[e.kind] + (T.witnessRe.test(e.text) ? 3 : 0) + 0.01 * i }))
      .sort((x, y) => y.w - x.w).filter((x) => { const k = this.sig(x.e.text); if (seen.has(k)) return false; seen.add(k); return true; });
    return scored.slice(0, n).sort((x, y) => x.i - y.i).map((x) => x.e);
  }

  /** template issue (no language model) */
  template(au: Agent, week: ChronicleEntry[]): ZeitungIssue {
    const s = this.sim, t = s.time(), r = s.rng;
    const top = this.pick(week, 4).sort((x, y) => {
      const W: Record<string, number> = { death: 6, birth: 5, arrival: 5, discovery: 4, festival: 3, event: 3, conflict: 3, misc: 1 };
      return (W[y.kind] ?? 0) - (W[x.kind] ?? 0);
    }).slice(0, 3);
    const first = (id?: string) => (id ? s.agents.get(id)?.info.name ?? T.someone : T.someone);
    const HEAD: Record<ChronicleEntry["kind"], (e: ChronicleEntry) => string> = {
      death: (e) => T.head.death(first(e.agentIds[0])),
      birth: () => T.head.birth,
      arrival: () => T.head.arrival,
      discovery: (e) => (T.witnessRe.test(e.text) ? T.head.discoveryWitness : T.head.discovery),
      festival: () => T.head.festival,
      event: () => T.head.event,
      conflict: () => T.head.conflict,
      misc: () => T.head.misc,
      wesen: () => T.head.wesen, // [Being]
      love: () => T.head.misc, // [Romance] (never printed: gossip is filtered out of the weekly paper)
    };
    const articles: ZeitungIssue["articles"] = top.map((e) => {
      const b = this.bias(au, e.agentIds), who = s.agents.get(e.agentIds.find((id) => id !== au.info.id) ?? "");
      let text = e.text;
      if (b === "freund" && who) text += e.kind === "conflict" ? T.friendConflict(who.info.name.split(" ")[0]!)
        : T.friendOther(who.info.name.split(" ")[0]!, who.info.sex);
      else if (b === "gegner") text = T.foeText(text);
      else if (b === "selbst") text += T.selfTail;
      return { head: s.entw?.headline(e.text) ?? s.geld?.headline(e.text) /* [Money] */ ?? s.gilden?.headline(e.text) ?? HEAD[e.kind](e) /* [Development] */, text, kind: "bericht" as const }; // [Guilds] guild headlines
    });
    // opinion piece from the chronicler's own stance
    const db = this.debate(), st = s.know.haltung(au);
    const op = st === "skeptiker" ? T.opSkeptic(db)
      : st === "hueter" ? T.opKeeper(db)
        : r.chance(0.5) ? T.opMore(db) : T.opWho(db);
    articles.push({ ...op, kind: "meinung" });
    const lead = top[0];
    const exp = lead?.kind === "discovery" && T.witnessRe.test(lead.text);
    const title = !lead ? T.titleQuiet
      : exp ? (T.debunkRe.test(lead.text) ? T.titleDebunk : T.titleConfirm)
      : lead.kind === "death" ? T.titleDeath(HEAD.death(lead))
      : lead.kind === "birth" ? T.titleBirth
      : lead.kind === "arrival" ? T.titleArrival
      : T.titleOther(HEAD[lead.kind](lead), lead.text.split(/[.:!]/)[0]!.slice(0, 60));
    return { nr: this.nr + 1, year: t.year, day: t.day, paper: PAPER, title, author: au.info.name, authorId: au.info.id, articles, ai: false };
  }

  private publish(issue: ZeitungIssue) {
    const s = this.sim;
    issue.nr = ++this.nr;
    try { s.figures?.leserbrief(issue); } catch (e) { console.error("[newspaper] letter to the editor", e); } // [Figures] letters to the editor by the special figures
    const pic = s.photo?.front(); if (pic) issue.pic = pic; // [Photographer]
    this.issues.push(issue);
    if (this.issues.length > MAX_ISSUES) this.issues.shift();
    s.outbox.push({ type: "zeitung", issue } as ServerMsg);
    const au = issue.authorId ? s.agents.get(issue.authorId) : undefined;
    s.story(`zeitung:${issue.nr}`, 6, "misc", T.issueOut(PAPER, issue.title, au?.info.name), au ? [au.info.id] : [], 0);
    // literate villagers read it; what they read colours their gossip (persona memories feed the dialogues)
    const readers = s.living().filter((a) => a !== au && s.age(a) >= 12 && this.literate(a));
    s.rng.shuffle(readers);
    for (const a of readers.slice(0, Math.ceil(readers.length * 0.5))) {
      const art = s.rng.pick(issue.articles);
      const rel = au ? a.rel[au.info.id] ?? 0 : 0;
      s.remember(a, T.issueRead(PAPER, art.head, au?.info.name.split(" ")[0], rel < -0.15));
    }
  }

  // ================================================================ persistence / views
  save(): ChronikSave {
    return {
      issues: this.issues, nr: this.nr, chronistId: this.chronistId, lastIssueDay: this.lastIssueDay,
      bore: Object.fromEntries(this.bore), numMax: this.numMax, seen: [...this.seen].slice(-3000), lastSermons: this.lastSermons,
    };
  }
  load(c?: ChronikSave) {
    if (!c) return;
    this.issues = c.issues ?? []; this.nr = c.nr ?? this.issues.length; this.chronistId = c.chronistId; this.lastIssueDay = c.lastIssueDay ?? -1;
    this.bore = new Map(Object.entries(c.bore ?? {})); this.numMax = c.numMax ?? {}; this.seen = new Set(c.seen ?? []); this.lastSermons = c.lastSermons ?? [];
  }
  detailExtra(a: Agent): { chronist?: boolean } { return this.isChronist(a) ? { chronist: true } : {}; }
}
