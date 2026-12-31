// [Radio] A voice from the attic of the station (server/radio.ts, class Radio, sim.radio).
//  • Project `sendehaus` (180 people, the dynamo): news in the morning, music at noon, and before supper a serial for which everybody hurries home. House after
//    house buys a set; whoever listens hears the news without meeting anybody.
//  • The serial has a title, episodes and an ending, in that order, mostly.
//  • Hardship, gate "radio" (reife.ts): a false report is on the air, and people run into the street. The council may demand that a second person reads everything
//    first. God mode: `false_report` and `golden_hour`.
import type { RadioView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Lever } from "./wissensbaum.ts";
import { alive, choose } from "./amt.ts";
import { Rng } from "./rng.ts";
import { T } from "./text/radio.ts";

export const RADIO = { price: 16, news: [6.8, 7.8] as const, music: [12, 13] as const, serial: [17.6, 18.8] as const, parts: [12, 24] as const, bad: 0.018, pause: 60, panic: 50, safe: 0.12, start: 3 };
interface Serial { title: number; part: number; of: number; fans: number }
export interface RadioSave { v: 1; who?: string; sets: string[]; serial?: Serial; told: number; ended: number; panics: number; check?: boolean; last: number; run?: { until: number; text: number }; prev?: number }

export class Radio {
  who?: string; /** houses with a set */ sets: string[] = []; serial?: Serial; told = 0; ended = 0; panics = 0; check = false; private last = -999; /** people are in the street */ private run?: RadioSave["run"]; private prev = -1; private r = new Rng(1); private registered = false; private fans = new Set<string>();
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 691 + 211 + Math.floor(this.s.T)); }
  save(): RadioSave { return { v: 1, who: this.who, sets: this.sets, serial: this.serial, told: this.told, ended: this.ended, panics: this.panics, check: this.check, last: this.last, run: this.run, prev: this.prev }; }
  load(d?: RadioSave) { this.who = d?.who; this.sets = d?.sets ?? []; this.serial = d?.serial; this.told = d?.told ?? 0; this.ended = d?.ended ?? 0; this.panics = d?.panics ?? 0; this.check = d?.check ?? false; this.last = d?.last ?? -999; this.run = d?.run; this.prev = d?.prev ?? -1; this.fans.clear(); this.reseed(); }
  house() { return this.s.buildings.find((b) => b.kind === "sendehaus" && b.construction === undefined); }
  /** what is on the air right now */
  on(): "news" | "music" | "serial" | undefined { const h = this.s.hour(); if (!this.house() || !alive(this.s, this.who) || !this.s.strom.runs()) return undefined; for (const k of ["news", "music", "serial"] as const) if (h >= RADIO[k][0] && h < RADIO[k][1]) return k; return undefined; }
  mods(): Partial<Record<Lever, number>>[] { return this.house() && this.sets.length ? [{ laune: 0.004, lehre: 1.02 }] : []; }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(); if (!this.house()) return; let a = alive(s, this.who); if (a && s.age(a) > 72) a = undefined; if (!a) { a = choose(s, r, (x) => x.info.temperament.sociability * 0.5 + x.info.temperament.curiosity * 0.3, ["scholar"], [18, 66]); if (!a) return; const was = this.who; this.who = a.info.id; s.life.addJoy(a, 0.1); s.addChron("event", (was ? T.heir : T.first)(a.info.name), [a.info.id], 0); }
    a.coins += 0.5; this.sets = this.sets.filter((id) => s.bById.get(id)?.kind === "house"); const buy = (free: boolean) => { const H = s.buildings.filter((b) => b.kind === "house" && b.abandoned === undefined && !this.sets.includes(b.id) && b.residents?.length); if (!H.length) return; const b = r.pick(H), p = s.living().filter((x) => x.info.homeId === b.id && s.age(x) >= 18).sort((x, y) => y.coins - x.coins)[0]; if (!p || !free && p.coins < RADIO.price + 15) return; if (!free) { p.coins -= RADIO.price; s.treasury += RADIO.price * 0.5; a!.coins += RADIO.price * 0.2; } this.sets.push(b.id); s.life.addJoy(p, 0.05); s.story("radio_geraet", 30, "misc", s.chronist.say("radio_set", T.sets.map((f) => f(p.info.name, this.sets.length))), [p.info.id], 0); }; while (this.sets.length < RADIO.start && s.buildings.filter((b) => b.kind === "house").length > RADIO.start) { const n = this.sets.length; buy(true); if (this.sets.length === n) break; } if (r.chance(0.6)) buy(false);
    // the serial goes on, every day but Sunday
    if (!this.serial) { let t = r.int(0, T.serials.length - 1); if (t === this.prev) t = (t + 1) % T.serials.length; this.prev = t; this.serial = { title: t, part: 1, of: r.int(...RADIO.parts), fans: 0 }; s.story("radio_serie", 12, "event", T.begins(T.serials[t]!), [a.info.id], 0); }
    else if (!s.isSunday() && s.strom.runs()) { const q = this.serial; q.fans = this.fans.size; this.fans.clear(); if (q.part >= q.of) { this.serial = undefined; this.ended++; s.addChron("festival", s.chronist.say("serial_end", T.ends.map((f) => f(T.serials[q.title]!, q.of))), [a.info.id], 0); } else { q.part++; if (q.part % 5 === 0) s.story("radio_folge", 9, "misc", s.chronist.say("serial", T.cliff.map((f) => f(T.serials[q.title]!, q.part))), [], 0); } }
    const lv = s.reife.level("radio") * (this.check ? RADIO.safe : 1); if (lv > 0 && this.sets.length > 4 && d - this.last > RADIO.pause && s.strom.runs() && r.chance(RADIO.bad * lv)) this.alarm(a);
  }
  // ------------------------------------------------------------ hardship
  private alarm(a: Agent) { const s = this.s, r = this.r, k = r.int(0, T.reports.length - 1); this.last = s.dayAbs(); this.panics++; this.run = { until: (s.dayAbs() + 1) * 1440 - 1, text: k }; for (const x of s.living()) if (this.sets.includes(x.info.homeId) && s.age(x) >= 8 && r.chance(0.7)) { s.setEmotion(x, "fear", 0.8); s.life.addJoy(x, -0.02); } s.setEmotion(a, "shame", 0.8); s.drama.addRep(a, -0.06); s.addChron("event", s.chronist.say("false_report", T.panic.map((f) => f(a.info.name, T.reports[k]!))), [a.info.id], 0); if (!this.check && !s.drama.hasMotion("radio_pruefung")) s.drama.motion({ kind: "ext", ext: "radio_pruefung", prio: 4 }); }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true;
    this.s.drama.extMotions.radio_pruefung = { text: () => T.motion, lean: (a) => a.info.temperament.anxiety * 0.5 + (a.beliefs.Obrigkeit ?? 0) * 0.3 + a.info.conscience * 0.2 - (a.info.id === this.who ? 0.7 : 0) - 0.05, apply: (_q, pass) => { if (!pass) return T.motionNo; this.check = true; return T.motionYes; } };
  }
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, b = this.house(), h = s.hour(); if (!b || s.krank.of(a) || s.entw.isVisitor(a)) return false; const { inside, outside } = s.taskHelpers(a);
    if (this.run) { if (s.T > this.run.until) this.run = undefined; else if (s.age(a) >= 8 && this.sets.includes(a.info.homeId) && h < 13 && a.info.id !== this.who && r.chance(0.5) && s.living().filter((x) => x.task?.kind === "aufruhr").length < 30) { s.assign(a, outside(s.tiles.plaza, "talking", r.range(20, RADIO.panic), T.runWalk, r.pick(T.runDo), { kind: "aufruhr" })); return true; } }
    if (a.info.id === this.who) { const k = (["news", "music", "serial"] as const).find((x) => h >= RADIO[x][0] - 0.6 && h < RADIO[x][1] - 0.2); if (!k || !s.strom.runs()) return false; s.assign(a, inside(b, "working", (RADIO[k][1] - h) * 60, T.workWalk, r.pick(T.work[k]), { kind: "sendung", noTalk: true })); return true; }
    if (s.age(a) < 5 || h < RADIO.serial[0] - 0.5 || h >= RADIO.serial[1] - 0.4 || !s.strom.runs() || !this.sets.includes(a.info.homeId) || !this.serial || this.fans.has(a.info.id) || !r.chance(0.6)) return false; const home = s.bById.get(a.info.homeId); if (!home) return false;
    s.assign(a, inside(home, "idle", (RADIO.serial[1] - h) * 60, T.homeWalk, r.pick(T.listen), { kind: "radio", noTalk: true, onDone: (x) => { this.fans.add(x.info.id); s.life.addJoy(x, 0.012); x.needs.curiosity = Math.max(0, x.needs.curiosity - 0.35); const n = s.chronicle.at(-1); if (n && n.kind !== "love" && !x.knows.includes(n.id) && r.chance(0.6)) { s.learn(x, n.id); this.told++; } } })); return true;
  }
  god(ev: "false_report" | "golden_hour") { const s = this.s, a = alive(s, this.who); if (ev === "false_report") { if (this.house() && a) this.alarm(a); else s.addChron("event", T.crier, [], 0); return; } for (const x of s.living()) s.life.addJoy(x, 0.03); s.treasury += 25; if (this.house()) for (const b of s.buildings.filter((q) => q.kind === "house" && q.residents?.length && !this.sets.includes(q.id)).slice(0, 5)) this.sets.push(b.id); s.addChron("festival", this.house() ? T.golden : T.hum, [], 0); }
  notes(a: Agent): string[] { return a.info.id === this.who ? [T.note] : []; }
  view(): RadioView | undefined { if (!this.house()) return undefined; const a = alive(this.s, this.who), q = this.serial, on = this.on(); return { ...(a ? { who: a.info.name } : {}), sets: this.sets, told: this.told, ...(on ? { on } : {}), ...(q ? { serial: T.serials[q.title]!, part: q.part, of: q.of, ...(q.fans ? { fans: q.fans } : {}) } : {}), ...(this.run && this.s.T <= this.run.until ? { panic: true as const } : {}), ...(this.check ? { check: true as const } : {}), ...(this.panics ? { panics: this.panics } : {}) }; }
}
