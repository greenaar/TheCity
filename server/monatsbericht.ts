// [Monthly report] Report of innovations for the user (observer/god view), at the end of every season (see daily()).
//
// Every report period a compact snapshot of the village is taken (population, jobs and who holds them,
// offices, rules, buildings/sites, places, knowledge, smithy, houses, scales of souls, economy, mood).
// The diff against the previous snapshot becomes a structured list of innovations in categories. A second
// part, the "talk" ("gerede"), lists roles/institutions/customs that exist ONLY in the LLM-generated
// dialogues (data/dialogues.jsonl), not in the simulation: one modest LLM call per report (skipped
// gracefully without AI) plus a simple keyword frequency count.
//
// Output: data/reports/<year>-<MM>.md (markdown in the world's language, readable in Discord) + .json
// (for the UI panel, served read-only by main.ts at GET /reports and /reports/<id>). On first start (no
// snapshot in the save) a "retrospective" baseline report describes what exists now.
// Persistence: only the last snapshot + a few "ever seen" sets live in world.json (SaveState.monatsbericht).
// All report text lives in text/monatsbericht.ts (one table per language).

import { C } from "./text/chronist.ts";
import { closeSync, existsSync, fstatSync, mkdirSync, openSync, readdirSync, readFileSync, readSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { DAYS_PER_YEAR, MINUTES_PER_DAY, type Bericht, type BerichtGerede, type BerichtIndexEntry, type BerichtItem, type BerichtSection } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import { HYP, HYPS, convinced } from "./knowledge.ts";
import { JOB_LABEL, jobLabel } from "./speech.ts";
import { MASTER_DE } from "./life.ts";
import { looseJson } from "./ai/llm.ts";
import { T } from "./text/monatsbericht.ts";
import { T as ST, isDeparture } from "./text/sim.ts";

export const MONTH_DAYS = 30;
/** a report every quarter: the four seasons */
export const QUARTER = DAYS_PER_YEAR / 4;
/** ask Nemotron to rewrite the template intro in the same call? Off: in tests it copied the template nearly verbatim
 *  (or only swapped the month for the season), so it only cost tokens. The code path stays for a stronger model. */
const POLISH_INTRO = false;
export const MONTHS = T.months;

/** jobs that are offices / unique roles: the report names their holders */
const OFFICE_JOBS = ["priest", "teacher", "watchman", "healer", "innkeeper", "miller", "juggler", "philosopher", "mathematician", "mystic", "pilgrim", "peddler", "charcoaler", "miner", "weaver", "hunter"];
/** talk-only terms watched every month (no AI needed): none of these exists in the simulation */
const WATCH = T.watch.map(({ term, re }) => ({ term, re: new RegExp(`(?<![a-zäöüß])(${re})`, "i") }));

/** compact monthly snapshot */
export interface Snap {
  T: number; day: number; chron: number;
  ids: string[];                         // living agent ids
  job: Record<string, string>;           // id → job
  appr: Record<string, string>;          // id → apprenticeship job
  masters: Record<string, string>;       // job → master id
  chronist?: string;
  births: number; deaths: number;
  rules: Record<string, number | boolean | string>;
  projects: string[]; built: string[];
  bld: Record<string, string>;           // building id → "kind:name"
  places: string[]; cleared: string[]; fields: number; known: number;
  laws: string[]; conv: Record<string, number>; hyps: string[];
  skeptiker: number; hueter: number;
  goods: Record<string, number>; tool: number; hardened: boolean; pit: boolean;
  houseWork: Record<string, number>;
  seele?: { balance: number; licht: number; mitte: number; schatten: number };
  treasury: number; wealth: number; food: number; mood: number; faith: number; tension: number; feuds: number;
  counters: Record<string, number>;
}
type AccEntry = { id: number; kind: string; text: string; day: number; year: number };
export interface BerichtSave { snap?: Snap; everJobs: string[]; everPlaces: string[]; n: number; last?: string; acc?: AccEntry[]; seen?: number } // [Annual report] acc: chronicle collected over the year (the live chronicle keeps only 600)

interface Item extends BerichtItem { prio?: number; short?: string; crisis?: boolean; council?: boolean }

const pad2 = (n: number) => String(n).padStart(2, "0");
const sgn = (n: number) => (n > 0 ? `+${n}` : `${n}`);
const r2 = (n: number) => Math.round(n * 100) / 100;

export class Monatsbericht {
  /** set by main.ts: directory for the report files (undefined: reports stay in memory, e.g. offline tests) */
  dir?: string;
  /** set by main.ts: dialogue log of the AI layer */
  dialogLog?: string;
  state: BerichtSave = { everJobs: [], everPlaces: [], n: 0 };
  /** reports produced in this process (also kept when no dir is set) */
  produced: Bericht[] = [];
  /** raw text of the last LLM answer (debugging) */
  lastRaw?: string;

  constructor(private s: Sim) {}

  save(): BerichtSave { return this.state; }
  load(d?: Partial<BerichtSave>) {
    this.state = { everJobs: d?.everJobs ?? [], everPlaces: d?.everPlaces ?? [], n: d?.n ?? 0, ...(d?.snap ? { snap: d.snap } : {}), ...(d?.last ? { last: d.last } : {}), acc: d?.acc ?? [], ...(d?.seen !== undefined ? { seen: d.seen } : {}) };
  }

  private monthAbs(day = this.s.dayAbs()) { return Math.floor(day / MONTH_DAYS); }
  private quarterAbs(day = this.s.dayAbs()) { return Math.floor(day / QUARTER); }
  private yearAbs(day = this.s.dayAbs()) { return Math.floor(day / DAYS_PER_YEAR); } // [Annual report]
  /** [Annual report] copy new chronicle entries into the yearly buffer */
  private collect() {
    const from = this.state.seen ?? this.state.snap?.chron ?? 0;
    const acc = (this.state.acc ??= []);
    for (const e of this.s.chronicle) if (e.id >= from && !acc.some((x) => x.id === e.id)) acc.push({ id: e.id, kind: e.kind, text: e.text, day: e.day, year: e.year });
    if (acc.length > 5000) acc.splice(0, acc.length - 5000);
    this.state.seen = this.s.nextChron;
  }

  /** first start (no snapshot yet): baseline "retrospective" report + snapshot. Called from main.ts after load and from daily(). */
  start() {
    if (this.state.snap) return;
    const snap = this.snapshot();
    const rep = this.rueckblick(snap);
    this.state.snap = snap;
    for (const j of Object.values(snap.job)) if (!this.state.everJobs.includes(j)) this.state.everJobs.push(j);
    for (const p of snap.places) if (!this.state.everPlaces.includes(p)) this.state.everPlaces.push(p);
    this.publish(rep);
  }

  /** once per village day (sim.daily): at a month boundary write the report of the month that just ended */
  daily() {
    if (!this.state.snap) { this.start(); return; }
    this.collect(); // [Annual report]
    const prev = this.state.snap;
    if (this.quarterAbs() === this.quarterAbs(prev.day)) return; // owner's wish 2026-12-29: every season (before: every year)
    const snap = this.snapshot();
    const rep = this.monthReport(prev, snap);
    this.state.snap = snap;
    this.state.acc = [];
    this.publish(rep);
  }

  // ------------------------------------------------------------ snapshot
  snapshot(): Snap {
    const s = this.s, S = s as any;
    const living = s.living();
    const st = s.stats();
    const job: Record<string, string> = {}, appr: Record<string, string> = {};
    for (const a of living) { job[a.info.id] = a.info.job; const ap = a.life?.apprentice; if (ap) appr[a.info.id] = ap.job; }
    const conv: Record<string, number> = {};
    for (const h of HYPS) { const n = living.filter((a) => convinced(a.ideas[h.id])).length; if (n) conv[h.id] = n; }
    const dr = S.drama, land = S.land, sm = S.smithy, fig = S.figures;
    const houseWork: Record<string, number> = {};
    for (const [k, v] of Object.entries(S.houses?.cnt ?? {})) if (k.startsWith("done:")) houseWork[k.slice(5)] = Math.round(v as number);
    const sv = st.seelen;
    const lc = S.life?.counters ?? {}, dc = dr?.stats ?? {}, fc = fig?.counters ?? {}, ls = land?.stats ?? {}, ss = sm?.stats ?? {};
    const pick = (o: Record<string, number>, pre: string, keys: string[]) => Object.fromEntries(keys.filter((k) => o[k] !== undefined).map((k) => [pre + k, Math.round(o[k]!)]));
    return {
      T: Math.floor(s.T), day: s.dayAbs(), chron: s.nextChron,
      ids: living.map((a) => a.info.id), job, appr,
      masters: { ...(S.life?.masters ?? {}) },
      ...(S.chronik?.chronistId ? { chronist: S.chronik.chronistId as string } : {}),
      births: s.births, deaths: s.deaths,
      rules: {
        tax: dr?.rules?.tax ?? 0, strangers: dr?.rules?.strangers ?? true, poorRelief: dr?.rules?.poorRelief ?? false, refuseTax: dr?.rules?.refuseTax ?? false,
        gewissensfreiheit: fig?.gewissensfreiheit ?? false, ration: land?.ration ?? 0,
      },
      projects: (dr?.rules?.projects ?? []).map((p: { id: string }) => p.id), built: [...(dr?.rules?.built ?? [])],
      bld: Object.fromEntries(s.buildings.map((b) => [b.id, `${b.kind}:${b.name}`])),
      places: (land?.places ?? []).filter((p: any) => p.found !== undefined).map((p: any) => p.name as string),
      cleared: (land?.places ?? []).filter((p: any) => p.cleared).map((p: any) => p.name as string),
      fields: st.land?.fields ?? 0, known: st.land?.known ?? 0,
      laws: [...s.know.knownLaws()], conv, hyps: (fig?.hyps ?? []).map((h: { id: string }) => h.id),
      skeptiker: st.skeptiker ?? 0, hueter: st.hueter ?? 0,
      goods: { ...(st.smithy?.goods ?? {}) }, tool: st.smithy?.avgTool ?? 0, hardened: !!st.smithy?.hardened, pit: !!sm?.pitOpen,
      houseWork,
      ...(sv ? { seele: { balance: sv.balance, licht: sv.counts.licht, mitte: sv.counts.mitte, schatten: sv.counts.schatten } } : {}),
      treasury: Math.round(s.treasury), wealth: st.wealth, food: Math.round(s.food), mood: st.avgMood, faith: st.avgFaith,
      tension: st.village?.tension ?? 0, feuds: st.village?.feuds ?? 0,
      counters: {
        ...pick(dc, "d.", ["councils", "courts", "fights", "thefts", "thefts_caught", "reconciliations", "banished", "fires", "floods", "wolf_attacks", "new_priests", "projects", "departs"]),
        ...pick(lc, "l.", ["festivals", "weddingFeasts", "houseBuilt", "houseBought", "apprenticeships", "goalsDone", "arrivedPeople", "departedPeople", "spenden", "almosen"]),
        ...pick(fc, "f.", ["disputationen", "widerlegt", "amulette", "erfunden_falsch", "erfunden_wahr", "prognosen", "kornkauf_ja", "versuche_mitgezaehlt"]),
        ...pick(ls, "x.", ["grainOrders", "clearings", "fieldsCleared", "trips"]),
        ...pick(ss, "s.", ["tools", "spears", "repairs", "burns", "nails", "accidents", "meilerFires"]),
      },
    };
  }

  // ------------------------------------------------------------ helpers
  private ag(id?: string): Agent | undefined { return id ? this.s.agents.get(id) : undefined; }
  private nm(id?: string) { return this.ag(id)?.info.name ?? T.someone; }
  private jn(job: string, a?: Agent) { return a ? jobLabel(job, a.info.sex) : (JOB_LABEL[job] ?? job); }
  private hypText(id: string) { const h = HYP.get(id) as any; return h?.short ?? h?.text ?? id; }
  private chronSince(from: number) { // [Annual report] yearly buffer + live chronicle, by id
    const m = new Map<number, { id: number; kind: string; text: string; day: number; year: number }>();
    for (const e of this.state.acc ?? []) if (e.id >= from) m.set(e.id, e);
    for (const e of this.s.chronicle) if (e.id >= from) m.set(e.id, e);
    return [...m.values()].sort((a, b) => a.id - b.id) as any[];
  }
  private dateLabel(d0: number, d1: number) {
    const y0 = Math.floor(d0 / DAYS_PER_YEAR) + 1, y1 = Math.floor(d1 / DAYS_PER_YEAR) + 1;
    const dd = (d: number) => (d % DAYS_PER_YEAR) + 1;
    return T.dateLabel(y0, dd(d0), y1, dd(d1));
  }
  private moodWord(m: number) { return T.moods[m > 0.6 ? 0 : m > 0.45 ? 1 : m > 0.3 ? 2 : m > 0.15 ? 3 : 4]!; }
  private masterTitle(job: string, a?: Agent) { return MASTER_DE[job as keyof typeof MASTER_DE]?.[a?.info.sex === "f" ? 1 : 0] ?? T.masterFallback; }

  // ------------------------------------------------------------ monthly diff
  monthReport(p0: Snap, c0: Snap): Bericht {
    let p = p0, c = c0;
    const s = this.s;
    const year = this.yearAbs(p.day) + 1, q = this.quarterAbs(p.day) % 4;
    const partial = p.day % QUARTER !== 0;
    const sec: Record<string, Item[]> = { aemter: [], rat: [], bauten: [], wissen: [], wirtschaft: [], volk: [], seelen: [], besonderes: [] };
    const chron = this.chronSince(p.chron);
    // Raffael (pilgrim) and Bartimäus (pedlar) come and go: reported under "souls", not as jobs/population
    const SEELE_JOBS = ["pilgrim", "peddler"];
    const seeleIds = new Set([...Object.entries(p.job), ...Object.entries(c.job)].filter(([, j]) => SEELE_JOBS.includes(j)).map(([id]) => id));
    const travel: string[] = [];
    for (const id of seeleIds) {
      const was = p.ids.includes(id), is = c.ids.includes(id);
      if (was !== is) travel.push(T.travelItem(this.nm(id), this.jn(p.job[id] ?? c.job[id] ?? "", this.ag(id)), is));
    }
    p = { ...p, ids: p.ids.filter((id) => !seeleIds.has(id)), job: Object.fromEntries(Object.entries(p.job).filter(([id]) => !seeleIds.has(id))) };
    c = { ...c, ids: c.ids.filter((id) => !seeleIds.has(id)), job: Object.fromEntries(Object.entries(c.job).filter(([id]) => !seeleIds.has(id))) };

    // --- population
    const prevIds = new Set(p.ids), curIds = new Set(c.ids);
    const born: Agent[] = [], came: Agent[] = [], died: Agent[] = [], left: Agent[] = [];
    for (const id of c.ids) if (!prevIds.has(id)) { const a = this.ag(id)!; (a.birthAbs >= p.T - 1 ? born : came).push(a); }
    for (const id of p.ids) if (!curIds.has(id)) { const a = this.ag(id); if (!a) continue; (isDeparture(a.cause) ? left : died).push(a); }
    const names = (l: Agent[], n = 6) => l.slice(0, n).map((a) => a.info.name).join(", ") + (l.length > n ? T.more(l.length - n) : "");
    sec.volk!.push({ text: T.inhabitants(c0.ids.length, sgn(c.ids.length - p.ids.length)), tag: "info" });
    if (born.length) sec.volk!.push({ text: T.births(born.length, names(born)), tag: "plus" });
    if (came.length) sec.volk!.push({ text: T.came(came.map((a) => `${a.info.name} (${this.jn(a.info.job, a)})`).slice(0, 6).join(", "), came.length > 6), tag: "plus", prio: 2, short: T.cameShort(came.length, came[0]!.info.name) });
    if (died.length) sec.volk!.push({ text: T.died(died.slice(0, 8).map((a) => T.diedEntry(a.info.name, Math.floor(s.age(a)), a.cause ?? "?")).join(", ")), tag: "minus" });
    if (left.length) sec.volk!.push({ text: T.left(left.map((a) => T.leftEntry(a.info.name, a.cause ?? "")).join(", ")), tag: "minus", prio: 2, short: T.leftShort(left.length, left[0]!.info.name) });
    const marriages = chron.filter((e) => e.text.startsWith(ST.weddingPrefix)).length;
    if (marriages) sec.volk!.push({ text: T.weddings(marriages), tag: "plus" });

    // --- jobs & offices
    const cnt = (m: Record<string, string>) => { const o: Record<string, number> = {}; for (const j of Object.values(m)) o[j] = (o[j] ?? 0) + 1; return o; };
    const pj = cnt(p.job), cj = cnt(c.job);
    for (const j of Object.keys(cj)) {
      if (pj[j]) continue;
      const holders = Object.entries(c.job).filter(([, x]) => x === j).map(([id]) => this.ag(id)!);
      const first = !this.state.everJobs.includes(j);
      sec.aemter!.push({ text: T.newJob(first, this.jn(j), holders.map((a) => a.info.name).join(", ")), tag: "neu", prio: first ? 5 : 3, short: T.newJobShort(first, this.jn(j), holders.map((a) => a.info.name).join(", ")) });
      if (!this.state.everJobs.includes(j)) this.state.everJobs.push(j);
    }
    for (const j of Object.keys(pj)) if (!cj[j] && j !== "child") sec.aemter!.push({ text: T.noMore(this.jn(j), Object.entries(p.job).filter(([, x]) => x === j).map(([id]) => this.nm(id)).join(", ")), tag: "weg", prio: 3, short: T.noMoreShort(this.jn(j)) });
    // office holders changed
    for (const j of OFFICE_JOBS) {
      if (!pj[j] || !cj[j]) continue;
      const ph = Object.entries(p.job).filter(([, x]) => x === j).map(([id]) => id), ch = Object.entries(c.job).filter(([, x]) => x === j).map(([id]) => id);
      const nw = ch.filter((id) => !ph.includes(id));
      if (nw.length && ph.length === 1 && ch.length === 1) sec.aemter!.push({ text: T.newInOffice(this.nm(nw[0]), this.jn(j, this.ag(nw[0])), this.nm(ph[0])), tag: "neu", prio: 3, short: T.newInOfficeShort(this.nm(nw[0]), this.jn(j, this.ag(nw[0]))) });
    }
    // job changes of adults (not child→job, not → elder)
    const changes: string[] = [], grown: string[] = [];
    for (const [id, j] of Object.entries(c.job)) {
      const o = p.job[id];
      if (!o || o === j || j === "elder" || j === "child") continue;
      const a = this.ag(id)!;
      if (o === "child") grown.push(`${a.info.name} (${this.jn(j, a)})`);
      else changes.push(`${a.info.name}: ${this.jn(o, a)} → ${this.jn(j, a)}`);
    }
    if (changes.length) sec.aemter!.push({ text: T.jobChanges(changes.slice(0, 8).join("; "), changes.length > 8), tag: "info", prio: 1 });
    if (grown.length) sec.aemter!.push({ text: T.jobGrown(grown.slice(0, 8).join(", "), grown.length > 8), tag: "info" });
    const retired = Object.entries(c.job).filter(([id, j]) => j === "elder" && p.job[id] && p.job[id] !== "elder").map(([id]) => this.nm(id));
    if (retired.length) sec.aemter!.push({ text: T.retired(retired.join(", ")), tag: "info" });
    const newAppr = Object.entries(c.appr).filter(([id, j]) => p.appr[id] !== j).map(([id, j]) => `${this.nm(id)} (${this.jn(j, this.ag(id))})`);
    if (newAppr.length) sec.aemter!.push({ text: T.apprStarted(newAppr.join(", ")), tag: "neu", prio: 2, short: T.apprStartedShort(newAppr.length) });
    const doneAppr = Object.entries(p.appr).filter(([id, j]) => !c.appr[id] && c.job[id] === j).map(([id, j]) => `${this.nm(id)} (${this.jn(j, this.ag(id))})`);
    if (doneAppr.length) sec.aemter!.push({ text: T.apprDone(doneAppr.join(", ")), tag: "plus" });
    for (const [j, id] of Object.entries(c.masters)) if (p.masters[j] !== id) {
      const a = this.ag(id); const t = this.masterTitle(j, a);
      sec.aemter!.push({ text: T.master(this.nm(id), t, p.masters[j] ? this.nm(p.masters[j]) : undefined), tag: "neu", prio: 2, short: T.masterShort(this.nm(id), t) });
    }
    if (c.chronist && c.chronist !== p.chronist) sec.aemter!.push({ text: T.newChronicler(this.nm(c.chronist)), tag: "neu", prio: 2 });
    // council spokespeople of the period (from the village council chronicle entries)
    const spk = new Map<string, number>();
    for (const e of chron) { const m = e.text.match(T.campsRe); if (m) for (const n of [m[1], m[2], m[3]]) if (n) spk.set(n.trim(), (spk.get(n.trim()) ?? 0) + 1); }
    const topSpk = [...spk.entries()].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).slice(0, 3);
    if (topSpk.length) sec.aemter!.push({ text: T.speakers(topSpk.map(([n, k]) => `${n} (${k}×)`).join(", ")), tag: "info" });

    // --- decisions & rules
    for (const e of chron) {
      const m = e.text.match(T.councilRe);
      if (m) { const pass = T.councilPassed(m[2]!); sec.rat!.push({ text: T.councilItem(e.day, m[1]!, m[2]!, m[3]!, m[4]!), tag: pass ? "plus" : "minus", prio: pass ? 2 : 1, short: T.councilShort(m[1]!.length > 90 ? m[1]!.slice(0, 88) + "…" : m[1]!), council: true }); }
    }
    const rr = (k: string) => c.rules[k] !== p.rules[k];
    if (rr("tax")) sec.rat!.push({ text: T.tax(Math.round(Number(p.rules.tax) * 1000) / 10, Math.round(Number(c.rules.tax) * 1000) / 10), tag: "info", prio: 3 });
    if (rr("strangers")) sec.rat!.push({ text: T.strangers(!!c.rules.strangers), tag: "neu", prio: 4, short: T.strangersShort(!!c.rules.strangers) });
    if (rr("poorRelief")) sec.rat!.push({ text: T.poorRelief(!!c.rules.poorRelief), tag: c.rules.poorRelief ? "neu" : "weg", prio: 4, short: T.poorReliefShort(!!c.rules.poorRelief) });
    if (rr("refuseTax")) sec.rat!.push({ text: T.refuseTax(!!c.rules.refuseTax), tag: "neu", prio: 4 });
    if (rr("gewissensfreiheit")) sec.rat!.push({ text: T.conscienceFreedom(!!c.rules.gewissensfreiheit), tag: c.rules.gewissensfreiheit ? "neu" : "weg", prio: 4, short: T.conscienceFreedomShort(!!c.rules.gewissensfreiheit) });
    if (rr("ration")) sec.rat!.push({ text: Number(c.rules.ration) > 0 ? T.ration(Number(c.rules.ration)) : T.ration(0), tag: Number(c.rules.ration) > 0 ? "minus" : "plus", prio: 3 });
    const dCount = (k: string) => (c.counters[k] ?? 0) - (p.counters[k] ?? 0);
    const court = dCount("d.courts"), ban = dCount("d.banished");
    if (court || ban) sec.rat!.push({ text: T.court(court, ban, dCount("d.fights"), dCount("d.thefts"), dCount("d.thefts_caught"), dCount("d.reconciliations")), tag: "info" });

    // --- buildings & places
    for (const [id, kn] of Object.entries(c.bld)) if (!p.bld[id]) {
      const [kind, name] = [kn.slice(0, kn.indexOf(":")), kn.slice(kn.indexOf(":") + 1)];
      sec.bauten!.push({ text: T.built(name, kind === "house" ? undefined : kind), tag: "neu", prio: kind === "house" ? 2 : 4, short: T.builtShort(name) });
    }
    for (const [id, kn] of Object.entries(p.bld)) if (!c.bld[id]) sec.bauten!.push({ text: T.vanished(kn.slice(kn.indexOf(":") + 1)), tag: "weg", prio: 2 });
    for (const pr of c.projects) if (!p.projects.includes(pr)) sec.bauten!.push({ text: T.projectStarted(T.projects[pr] ?? pr), tag: "neu", prio: 3, short: T.projectStartedShort(T.projects[pr] ?? pr) });
    for (const b of c.built) if (!p.built.includes(b)) sec.bauten!.push({ text: T.projectDone(T.projects[b] ?? b), tag: "neu", prio: 4, short: T.projectDoneShort(T.projects[b] ?? b) });
    if (c.pit && !p.pit) sec.bauten!.push({ text: T.pitOpen, tag: "neu", prio: 3 });
    const S = s as any;
    for (const name of c.places) if (!p.places.includes(name)) {
      const pl = (S.land?.places ?? []).find((x: any) => x.name === name);
      sec.bauten!.push({ text: T.discovered(name, T.placeKinds[pl?.kind] ?? pl?.kind ?? T.placeKindFallback, pl?.by), tag: "neu", prio: 3, short: T.discoveredShort(name, pl?.by) });
      if (!this.state.everPlaces.includes(name)) this.state.everPlaces.push(name);
    }
    for (const name of c.cleared) if (!p.cleared.includes(name)) sec.bauten!.push({ text: T.cleared(name), tag: "neu", prio: 3, short: T.clearedShort(name) });
    if (c.fields !== p.fields) sec.bauten!.push({ text: T.fields(p.fields, c.fields), tag: c.fields > p.fields ? "plus" : "minus" });
    if (c.known - p.known >= 0.005) sec.bauten!.push({ text: T.known(Math.round(p.known * 100), Math.round(c.known * 100)), tag: "plus" });
    const hw = Object.keys(c.houseWork).map((k) => [k, (c.houseWork[k] ?? 0) - (p.houseWork[k] ?? 0)] as const).filter(([, n]) => n > 0);
    if (hw.length) sec.bauten!.push({ text: T.houseWorkLine(hw.map(([k, n]) => T.houseWorkEntry(n, T.houseWork[k] ?? k)).join(", ")), tag: "info" });

    // --- knowledge & superstition
    for (const id of c.laws) if (!p.laws.includes(id)) sec.wissen!.push({ text: T.lawNew(this.hypText(id)), tag: "neu", prio: 4, short: T.lawNewShort(this.hypText(id)) });
    for (const id of p.laws) if (!c.laws.includes(id)) sec.wissen!.push({ text: T.lawLost(this.hypText(id)), tag: "weg", prio: 2 });
    for (const id of c.hyps) if (!p.hyps.includes(id)) sec.wissen!.push({ text: T.hypNew(this.hypText(id), !!HYP.get(id)?.truth), tag: "neu", prio: 3 });
    for (const h of HYPS) {
      if (h.truth) continue;
      const a = p.conv[h.id] ?? 0, b = c.conv[h.id] ?? 0;
      if (a < 3 && b >= 3) sec.wissen!.push({ text: T.superstitionSpread(this.hypText(h.id), b), tag: "minus", prio: 2, short: T.superstitionSpreadShort(this.hypText(h.id)) });
      else if (a >= 3 && b < 2) sec.wissen!.push({ text: T.superstitionGone(this.hypText(h.id), a, b), tag: "plus", prio: 2, short: T.superstitionGoneShort(this.hypText(h.id)) });
    }
    const ver = chron.filter((e) => e.kind === "discovery" && T.experimentRe.test(e.text)).length;
    if (ver) sec.wissen!.push({ text: T.experiments(ver), tag: "info" });
    if (c.skeptiker !== p.skeptiker || c.hueter !== p.hueter) sec.wissen!.push({ text: T.camps(c.skeptiker, sgn(c.skeptiker - p.skeptiker), c.hueter, sgn(c.hueter - p.hueter)), tag: "info" });

    // --- economy
    const w = sec.wirtschaft!;
    w.push({ text: T.treasury(c.treasury, sgn(c.treasury - p.treasury), c.wealth, sgn(c.wealth - p.wealth)), tag: "info" });
    const days = Math.round(c.food / Math.max(1, c.ids.length * 1.8));
    w.push({ text: T.stores(c.food, sgn(c.food - p.food), days), tag: c.food >= p.food ? "plus" : "minus" });
    const tools = dCount("s.tools"), spears = dCount("s.spears");
    if (tools || spears || dCount("s.repairs")) w.push({ text: T.smithy(tools, spears, dCount("s.repairs"), Math.round(c.tool * 100), sgn(Math.round((c.tool - p.tool) * 100)), c.hardened && !p.hardened), tag: "info" });
    const gch = Object.keys(c.goods).filter((k) => Math.abs((c.goods[k] ?? 0) - (p.goods[k] ?? 0)) >= 5);
    if (gch.length) w.push({ text: T.smithyGoods(gch.map((k) => T.smithyGoodEntry(T.goods[k] ?? k, c.goods[k]!, sgn((c.goods[k] ?? 0) - (p.goods[k] ?? 0)))).join(", ")), tag: "info" });
    const grain = dCount("x.grainOrders");
    if (grain) w.push({ text: T.grainBought(grain), tag: "minus", prio: 2 });
    const fest = dCount("l.festivals");
    if (fest) w.push({ text: T.festivals(fest), tag: "plus" });

    // --- souls
    if (travel.length) sec.seelen!.push({ text: T.travelling(travel.join("; ")), tag: "info" });
    try { sec.seelen!.push(...(s.wesen?.berichtItems(p.day, c.day - 1) ?? [])); } catch (e) { console.error("[report] wesen", e); } // [Being] altar, miracles, oracle words
    try { sec.volk!.push(...(s.gilden?.berichtItems(p.day, c.day - 1) ?? [])); } catch (e) { console.error("[report] gilden", e); } // [Guilds] guilds, college, thefts
    try { for (const [k, items] of Object.entries(s.entw?.berichtItems(p.day, c.day - 1) ?? {})) (sec[k] ??= []).push(...items); } catch (e) { console.error("[report] entw", e); }
    try { for (const [k, items] of Object.entries(s.geld?.berichtItems(p.day, c.day - 1) ?? {})) (sec[k] ??= []).push(...items); } catch (e) { console.error("[report] geld", e); } // [Money] treasury, interest, festivals, upkeep, consumer goods // [Development] era, major projects, trade & toll, apprentices, town
    if (c.seele) {
      const b0 = p.seele?.balance ?? 0, b1 = c.seele.balance;
      const dir = b1 - b0 > 0.03 ? "light" : b1 - b0 < -0.03 ? "shadow" : "calm";
      sec.seelen!.push({ text: T.scaleItem(r2(b0), r2(b1), dir), tag: b1 >= b0 ? "plus" : "minus", prio: Math.abs(b1 - b0) > 0.08 ? 3 : 0, short: T.scaleShort(dir) });
      sec.seelen!.push({ text: T.scaleCounts(c.seele.licht, sgn(c.seele.licht - (p.seele?.licht ?? 0)), c.seele.mitte, c.seele.schatten, sgn(c.seele.schatten - (p.seele?.schatten ?? 0))), tag: "info" });
    }
    sec.seelen!.push({ text: T.moodLine(this.moodWord(c.mood), r2(c.mood), sgn(r2(c.mood - p.mood)), r2(c.tension), c.feuds), tag: "info" });

    // --- notable (notable chronicle entries)
    sec.besonderes = this.notable(chron).map((t): Item => {
      const body = t.replace(T.dayPrefixRe, "");
      return T.crisisRe.test(body) ? { text: t, tag: "minus", prio: 3, short: body.replace(/^(\p{L}+)! /u, "$1: ").split(/[!.]/)[0]!, crisis: true } : { text: t, tag: "info" };
    });

    const sections = this.sections(sec);
    const toDay = c.day - 1;
    const pop = c0.ids.length;
    const all = Object.values(sec).flat().filter((i) => (i.prio ?? 0) >= 2 && i.short).sort((a, b) => (b.prio ?? 0) - (a.prio ?? 0));
    const highlights = all.filter((i, k) => !i.crisis && !(i.council && all.slice(0, k).some((x) => x.council || (x.prio ?? 0) >= 4 && sec.rat!.includes(x)))).slice(0, 5).map((i) => i.short!), crises = all.filter((i) => i.crisis).slice(0, 2).map((i) => i.short!);
    const intro = [
      T.introQuarter(q, year, partial, (p.day % DAYS_PER_YEAR) + 1, pop, sgn(c.ids.length - p.ids.length)),
      highlights.length ? T.introNew(highlights.join("; ")) : T.introNoNew,
      crises.length ? T.introCrises(crises.join("; ")) : "",
      T.introStores(days, this.moodWord(c.mood)),
    ].filter(Boolean).join(" ");
    return {
      id: `${year}-q${q + 1}`, kind: "quartal", title: T.title(q, year),
      year, month: (q + 1) * 3, monthName: "", fromDay: p.day, toDay, dateLabel: this.dateLabel(p.day, toDay),
      intro, introAi: false, sections,
      facts: [
        { label: T.factLabels.inhabitants, value: T.factInhabitants(pop, sgn(c.ids.length - p.ids.length)) },
        { label: T.factLabels.birthsDeaths, value: `${c.births - p.births} / ${c.deaths - p.deaths}` },
        { label: T.factLabels.movers, value: `${came.length} / ${left.length}` },
        { label: T.factLabels.stores, value: T.factStores(c.food, days) },
        { label: T.factLabels.treasury, value: T.factTreasury(c.treasury) },
        { label: T.factLabels.mood, value: this.moodWord(c.mood) },
        ...(c.seele ? [{ label: T.factLabels.scales, value: `${r2(c.seele.balance)}` }] : []),
      ],
      gerede: { status: "aus", items: [], counts: [], dialogues: 0 },
      created: Date.now(),
    };
  }

  /** "notable": a few notable chronicle entries of the period, by importance of kind/keywords, no near-duplicates */
  notable(chron: { kind: string; text: string; day: number; year: number }[], n = 6): string[] {
    const W: Record<string, number> = { event: 3, discovery: 2, festival: 2, arrival: 2, death: 2, birth: 0.5, conflict: 1, misc: 0.3, wesen: 3 /* [Being] */, love: 0.2 };
    const scored = chron.filter((e) => !T.routineRe.test(e.text) && !C.routineRe.test(e.text) && !T.seasonStartRe.test(e.text))
      .map((e, i) => ({ e, i, sc: (W[e.kind] ?? 0.5) + (T.bigRe.test(e.text) ? 2 : 0) + Math.min(1, e.text.length / 200) }));
    scored.sort((a, b) => b.sc - a.sc);
    const seen = new Set<string>(), out: { i: number; t: string }[] = [];
    for (const x of scored) {
      const sig = x.e.text.replace(/\p{Lu}[\p{Ll}]+ \p{Lu}[\p{Ll}]+/gu, "X").split(/\s+/).slice(0, 3).join(" ");
      if (seen.has(sig)) continue;
      seen.add(sig);
      out.push({ i: x.i, t: `${T.dayPrefix(x.e.day)}${x.e.text.length > 260 ? x.e.text.slice(0, 257) + "…" : x.e.text}` });
      if (out.length >= n) break;
    }
    return out.sort((a, b) => a.i - b.i).map((x) => x.t);
  }

  private sections(sec: Record<string, Item[]>): BerichtSection[] {
    return Object.entries(T.sectionTitles).map(([key, title]) => ({ key, title, items: (sec[key] ?? []).map(({ text, tag }) => ({ text, ...(tag ? { tag } : {}) })) }));
  }

  // ------------------------------------------------------------ baseline (first deploy)
  rueckblick(c: Snap): Bericht {
    const s = this.s, S = s as any;
    const day = c.day, year = Math.floor(day / DAYS_PER_YEAR) + 1, month = Math.floor(day / MONTH_DAYS) % 12;
    const sec: Record<string, Item[]> = { aemter: [], rat: [], bauten: [], wissen: [], wirtschaft: [], volk: [], seelen: [], besonderes: [] };
    const living = s.living();
    // jobs and offices
    const byJob = new Map<string, Agent[]>();
    for (const a of living) { const l = byJob.get(a.info.job) ?? []; l.push(a); byJob.set(a.info.job, l); }
    const jobs = [...byJob.entries()].filter(([j]) => j !== "child").sort((a, b) => b[1].length - a[1].length);
    sec.aemter!.push({ text: T.rbJobs(jobs.map(([j, l]) => `${this.jn(j)} ${l.length}`).join(", "), byJob.get("child")?.length ?? 0), tag: "info" });
    const off = OFFICE_JOBS.filter((j) => byJob.has(j)).map((j) => `${byJob.get(j)!.map((a) => `${a.info.name}`).join(", ")} (${this.jn(j, byJob.get(j)![0])})`);
    if (off.length) sec.aemter!.push({ text: T.rbOffices(off.join("; ")), tag: "info" });
    sec.aemter!.push({ text: T.rbRolesOrigin, tag: "info" });
    if (c.chronist) sec.aemter!.push({ text: T.rbChronicler(this.nm(c.chronist)), tag: "info" });
    const ms = Object.entries(c.masters).map(([j, id]) => `${this.nm(id)} (${this.masterTitle(j, this.ag(id))})`);
    if (ms.length) sec.aemter!.push({ text: T.rbMasters(ms.join(", ")), tag: "info" });
    const ap = Object.entries(c.appr).map(([id, j]) => `${this.nm(id)} (${this.jn(j, this.ag(id))})`);
    if (ap.length) sec.aemter!.push({ text: T.rbAppr(ap.join(", ")), tag: "info" });
    const pr = S.drama?.priest?.();
    if (pr) sec.aemter!.push({ text: T.rbPriest(pr.info.name), tag: "info" });
    // rules
    const R = c.rules;
    sec.rat!.push({ text: T.rbRules(Math.round(Number(R.tax) * 1000) / 10, !!R.strangers, !!R.poorRelief, !!R.refuseTax, !!R.gewissensfreiheit, Number(R.ration)), tag: "info" });
    const council = s.chronicle.filter((e) => T.councilRe.test(e.text)).slice(-8);
    for (const e of council) { const m = e.text.match(T.councilRe); if (m) sec.rat!.push({ text: T.rbCouncil(e.year, e.day, m[1]!, m[2]!, m[3]!, m[4]!), tag: T.councilPassed(m[2]!) ? "plus" : "minus" }); }
    const cc = c.counters;
    sec.rat!.push({ text: T.rbSoFar(cc["d.councils"] ?? 0, cc["d.courts"] ?? 0, cc["d.banished"] ?? 0, cc["d.reconciliations"] ?? 0), tag: "info" });
    // buildings & places
    const kinds = new Map<string, string[]>();
    for (const b of s.buildings) { const l = kinds.get(b.kind) ?? []; l.push(b.name); kinds.set(b.kind, l); }
    const houses = kinds.get("house")?.length ?? 0;
    sec.bauten!.push({ text: T.rbBuildings(s.buildings.filter((b) => b.kind !== "house").map((b) => b.name).join(", "), houses), tag: "info" });
    if (c.built.length) sec.bauten!.push({ text: T.rbProjectsBuilt(c.built.map((b) => T.projects[b] ?? b).join(", ")), tag: "info" });
    if (c.projects.length) sec.bauten!.push({ text: T.rbProjectsUnder(c.projects.map((b) => T.projects[b] ?? b).join(", ")), tag: "info" });
    const places = (S.land?.places ?? []).filter((p: any) => p.found !== undefined);
    if (places.length) sec.bauten!.push({ text: T.rbPlaces(places.map((p: any) => T.rbPlaceEntry(p.name, T.placeKinds[p.kind] ?? p.kind, !!p.cleared)).join(", ")), tag: "info" });
    sec.bauten!.push({ text: T.rbExplored(Math.round(c.known * 100), c.fields), tag: "info" });
    const hw = Object.entries(c.houseWork).filter(([, n]) => n > 0);
    if (hw.length) sec.bauten!.push({ text: T.rbHouseWork(hw.map(([k, n]) => T.houseWorkEntry(n, T.houseWork[k] ?? k)).join(", ")), tag: "info" });
    // knowledge
    if (c.laws.length) sec.wissen!.push({ text: T.rbLaws(c.laws.map((id) => this.hypText(id)).join("; ")), tag: "info" });
    const sup = HYPS.filter((h) => !h.truth && (c.conv[h.id] ?? 0) >= 2).sort((a, b) => (c.conv[b.id] ?? 0) - (c.conv[a.id] ?? 0));
    if (sup.length) sec.wissen!.push({ text: T.rbSuperstition(sup.map((h) => T.rbSuperEntry(this.hypText(h.id), c.conv[h.id]!)).join("; ")), tag: "info" });
    if (c.hyps.length) sec.wissen!.push({ text: T.rbStargazer(c.hyps.map((id) => T.rbStargazerEntry(this.hypText(id), !!HYP.get(id)?.truth)).join("; ")), tag: "info" });
    sec.wissen!.push({ text: T.rbCamps(c.skeptiker, c.hueter), tag: "info" });
    // economy
    const days = Math.round(c.food / Math.max(1, c.ids.length * 1.8));
    sec.wirtschaft!.push({ text: T.rbTreasury(c.treasury, c.wealth, c.food, days), tag: "info" });
    sec.wirtschaft!.push({ text: T.rbSmithy(Object.entries(c.goods).map(([k, v]) => `${T.goods[k] ?? k} ${v}`).join(", "), Math.round(c.tool * 100), c.hardened), tag: "info" });
    // population
    sec.volk!.push({ text: T.rbPopulation(c.ids.length, c.births, c.deaths, cc["l.arrivedPeople"] ?? 0, cc["l.departedPeople"] ?? 0), tag: "info" });
    // souls
    const sf = ["pilgrim", "peddler"].map((j) => Object.entries(c.job).find(([, x]) => x === j)?.[0]).filter((x): x is string => !!x);
    if (sf.length) sec.seelen!.push({ text: T.rbDivine(sf.map((id) => `${this.nm(id)} (${this.jn(c.job[id]!, this.ag(id))})`).join(T.and)), tag: "info" });
    if (c.seele) sec.seelen!.push({ text: T.rbScales(r2(c.seele.balance), c.seele.licht, c.seele.mitte, c.seele.schatten), tag: "info" });
    sec.seelen!.push({ text: T.rbMood(this.moodWord(c.mood), r2(c.mood), r2(c.tension), c.feuds), tag: "info" });
    sec.besonderes = this.notable(this.chronSince(this.s.nextChron - 120), 6).map((t) => ({ text: t, tag: "info" as const }));
    const intro = T.rbIntro((day % DAYS_PER_YEAR) + 1, year, c.ids.length, jobs.length, c.built.length);
    return {
      id: `${year}-${pad2(month + 1)}-rueckblick`, kind: "rueckblick", title: T.rbTitle(year),
      year, month: month + 1, monthName: MONTHS[month]!, fromDay: Math.max(0, day - MONTH_DAYS), toDay: day, dateLabel: T.rbDateLabel(year, (day % DAYS_PER_YEAR) + 1),
      intro, introAi: false, sections: this.sections(sec),
      facts: [
        { label: T.factLabels.inhabitants, value: `${c.ids.length}` }, { label: T.factLabels.jobs, value: `${jobs.length}` }, { label: T.factLabels.stores, value: T.factStores(c.food, days) },
        { label: T.factLabels.treasury, value: T.factTreasury(c.treasury) }, { label: T.factLabels.mood, value: this.moodWord(c.mood) },
      ],
      gerede: { status: "aus", items: [], counts: [], dialogues: 0 },
      created: Date.now(),
    };
  }

  // ------------------------------------------------------------ "talk" (gerede)
  /** dialogues of the AI log within absolute days [d0, d1] (reads only the tail of the file) */
  dialogues(d0: number, d1: number): { a: string; b: string; day: number; lines: string[] }[] {
    const f = this.dialogLog;
    if (!f || !existsSync(f)) return [];
    let fd = -1;
    try {
      fd = openSync(f, "r");
      const size = fstatSync(fd).size;
      const want = Math.min(size, 12 * 1024 * 1024);
      const buf = Buffer.alloc(want);
      readSync(fd, buf, 0, want, size - want);
      const out: { a: string; b: string; day: number; lines: string[] }[] = [];
      for (const ln of buf.toString("utf8").split("\n")) {
        if (!ln.startsWith("{")) continue;
        const m = ln.match(/^\{"year":(\d+),"day":(\d+)/);
        if (!m) continue;
        const d = (Number(m[1]) - 1) * DAYS_PER_YEAR + Number(m[2]) - 1;
        if (d < d0 || d > d1) continue;
        try { const j = JSON.parse(ln); out.push({ a: j.a, b: j.b, day: d, lines: j.lines ?? [] }); } catch { /* partial line */ }
      }
      return out;
    } catch { return []; } finally { if (fd >= 0) closeSync(fd); }
  }

  /** keyword counts (dialogues mentioning a talk-only term) + one example line each */
  private countTerms(dl: { lines: string[] }[], terms: { term: string; re: RegExp }[]) {
    const res: { term: string; n: number; example?: string }[] = [];
    for (const t of terms) {
      let n = 0, ex: string | undefined;
      for (const d of dl) {
        const hit = d.lines.find((l) => t.re.test(l));
        if (!hit) continue;
        n++;
        if (!ex || (hit.length < ex.length && hit.length > 40)) ex = hit;
      }
      if (n) res.push({ term: t.term, n, ...(ex ? { example: ex.length > 200 ? ex.slice(0, 197) + "…" : ex } : {}) });
    }
    return res.sort((a, b) => b.n - a.n);
  }

  private isReal(term: string) { const t = term.toLowerCase(); return T.realExact.includes(t) || T.realStems.some((r) => t === r || t.startsWith(r) || t.endsWith(r)); }

  /** fill the talk (gerede) section (sync keyword counts; async one LLM call, then rewrite the files) */
  private gerede(rep: Bericht) {
    const d0 = rep.fromDay, d1 = rep.toDay;
    const dl = this.dialogues(d0, d1);
    const told = this.s.gespraech.talk(); // [Talk] what the rules had people talk about
    rep.gerede.dialogues = dl.length;
    rep.gerede.counts = this.countTerms(dl, WATCH).slice(0, 12);
    const llm = this.s.ai?.llm;
    if (told.length && (dl.length < 10 || !llm?.available)) { rep.gerede.status = "regel"; rep.gerede.items = told; return; }
    if (dl.length < 10) { rep.gerede.status = "keine"; return; } // too few to be worth an LLM call
    if (!llm || !llm.available) { rep.gerede.status = "aus"; return; }
    rep.gerede.status = "ausstehend";
    // sample: dialogues that touch institutions/rules (watch-list hits first), then random others; each shortened
    const INST = T.instRe;
    const shuffle = <T,>(a: T[]) => { for (let i = a.length - 1; i > 0; i--) { const k = Math.floor(Math.random() * (i + 1)); [a[i], a[k]] = [a[k]!, a[i]!]; } return a; }; // not the sim rng
    const watch = shuffle(dl.filter((d) => d.lines.some((l) => WATCH.some((w) => w.re.test(l))))).slice(0, 14);
    const inst = shuffle(dl.filter((d) => !watch.includes(d) && d.lines.some((l) => INST.test(l)))).slice(0, 30 - watch.length);
    const rest = shuffle(dl.filter((d) => !inst.includes(d) && !watch.includes(d))).slice(0, Math.max(6, 40 - inst.length - watch.length));
    const sample = shuffle([...watch, ...inst, ...rest]).slice(0, 40).map((d) => d.lines.map((l) => l.slice(0, 170)).join(" / ").slice(0, 560));
    const polish = POLISH_INTRO && rep.kind === "monat";
    const system = T.gerede.system;
    const user = T.gerede.user(T.realList, sample.length, dl.length, sample.map((x, i) => `${i + 1}) ${x}`).join("\n"),
      (polish ? T.gerede.polish(MONTHS[rep.month - 1]!, rep.intro.split(/(?<=[.:;])\s+(?=\p{L})/u).map((x) => "- " + x).join("\n")) : "") + T.gerede.answer(polish));
    const t0 = Date.now();
    llm.chat(system, user, 1100, 90_000, 0.4).then((txt) => {
      this.lastRaw = txt;
      const j = looseJson(txt);
      const items: BerichtGerede[] = [];
      for (const g of (Array.isArray(j?.gerede) ? j.gerede : []).slice(0, 8)) {
        const begriff = String(g?.begriff ?? "").trim().slice(0, 60), stw = String(g?.stichwort ?? begriff).trim().split(/\s+/)[0]!.replace(/[^\p{L}-]/gu, "");
        if (!begriff || stw.length < 3 || this.isReal(begriff) || this.isReal(stw)) continue;
        if (!T.gerede.termOk(stw, begriff)) continue; // German: a noun, not "Zinsen berechnen"
        if (this.s.living().some((a) => a.info.name.split(" ").includes(stw))) continue; // a person's name
        const stem = stw.length > 6 ? stw.slice(0, stw.length - 2) : stw;
        const [cnt] = this.countTerms(dl, [{ term: begriff, re: new RegExp(`(?<![a-zäöüß])${stem.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "i") }]);
        if (!cnt) continue; // not found in the dialogues: the model made it up
        if (items.some((x) => x.term.toLowerCase() === begriff.toLowerCase())) continue;
        items.push({ term: begriff, art: String(g?.art ?? "").slice(0, 20) || undefined, was: T.gerede.cleanWas(String(g?.was ?? "")).slice(0, 300), n: cnt.n, ...(cnt.example ? { example: cnt.example } : {}) });
      }
      rep.gerede.items = items.sort((a, b) => b.n - a.n);
      rep.gerede.status = "ki";
      const intro = typeof j?.einleitung === "string" ? j.einleitung.trim() : "";
      if (polish && intro.length > 80 && intro.length < 900 && intro !== rep.intro) { rep.introTemplate = rep.intro; rep.intro = intro; rep.introAi = true; }
      console.log(`[report] AI analysis ${rep.id}: ${items.length} terms in the talk (${Date.now() - t0} ms)`);
      this.write(rep);
      this.s.outbox.push({ type: "bericht", id: rep.id, title: rep.title });
    }).catch((e) => {
      rep.gerede.status = "fehler";
      console.error("[report] AI analysis failed:", String(e).slice(0, 160));
      this.write(rep);
    });
  }

  // ------------------------------------------------------------ output
  private publish(rep: Bericht) {
    this.state.n++;
    this.state.last = rep.id;
    this.gerede(rep);
    this.produced.push(rep);
    if (this.produced.length > 24) this.produced.shift();
    this.write(rep);
    this.s.outbox.push({ type: "bericht", id: rep.id, title: rep.title });
    console.log(`[report] ${rep.title} (${rep.dateLabel}) written`);
  }

  private write(rep: Bericht) {
    if (!this.dir) return;
    try {
      mkdirSync(this.dir, { recursive: true });
      const put = (name: string, data: string) => { const f = join(this.dir!, name); writeFileSync(f + ".tmp", data); renameSync(f + ".tmp", f); };
      put(`${rep.id}.json`, JSON.stringify(rep));
      put(`${rep.id}.md`, toMarkdown(rep));
    } catch (e) { console.error("[report] writing failed:", e); }
  }
}

// ---------------------------------------------------------------- markdown + file access (also used by main.ts)
/** `omitGossip`: leave out the section about what the village talks about (and its keyword count) */
export function toMarkdown(r: Bericht, opts?: { omitGossip?: boolean }): string {
  const L: string[] = [];
  L.push(`# ${r.title}`, `*${r.dateLabel}*`, "", r.intro, "");
  L.push(r.facts.map((f) => `**${f.label}:** ${f.value}`).join(" · "), "");
  for (const s of r.sections) {
    if (!s.items.length) continue;
    L.push(`## ${s.title}`);
    for (const i of s.items) L.push(`- ${T.tagMd[i.tag ?? "info"] ?? ""}${i.text}`);
    L.push("");
  }
  const g = r.gerede;
  if (!opts?.omitGossip) {
    L.push(`## ${g.status === "regel" ? T.mdTalkTitle : T.mdGossipTitle}`);
    if (g.items.length) {
      for (const i of g.items) L.push(T.mdTalkEntry(i.term, i.art, i.was, i.n, i.example));
    } else L.push(g.status === "ausstehend" ? T.mdStatus.pending : g.status === "aus" ? T.mdStatus.off : g.status === "keine" ? T.mdStatus.none : g.status === "fehler" ? T.mdStatus.failed : T.mdStatus.nothing);
    if (g.counts.length) L.push("", T.mdKeywords(g.dialogues, g.counts.map((c) => `${c.term} ${c.n}`).join(" · ")));
    L.push("");
  }
  L.push(T.mdFooter(r.introAi, g.status === "ki"));
  return L.join("\n") + "\n";
}

const ID_RE = /^\d{1,3}-(\d{2}(-rueckblick)?|jahr|q[1-4])$/; // [Annual report] "8-jahr" ids were missing from the list
export function listReports(dir: string): BerichtIndexEntry[] {
  if (!existsSync(dir)) return [];
  const out: BerichtIndexEntry[] = [];
  for (const f of readdirSync(dir)) {
    if (!f.endsWith(".json") || !ID_RE.test(f.slice(0, -5))) continue;
    try {
      const r = JSON.parse(readFileSync(join(dir, f), "utf8")) as Bericht;
      out.push({ id: r.id, kind: r.kind, title: r.title, year: r.year, month: r.month, dateLabel: r.dateLabel, toDay: r.toDay, ai: r.gerede.status === "ki" });
    } catch { /* skip broken file */ }
  }
  return out.sort((a, b) => b.toDay - a.toDay || (a.kind === "rueckblick" ? 1 : -1));
}
export function readReport(dir: string, id: string, md = false): string | null {
  if (!ID_RE.test(id)) return null;
  const f = join(dir, `${id}.${md ? "md" : "json"}`);
  return existsSync(f) ? readFileSync(f, "utf8") : null;
}
