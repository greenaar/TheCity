// [Message in a bottle] Letters the river brings (server/flaschenpost.ts, class Flaschenpost, sim.flaschenpost).
//  • From 35 people on a bottle washes up now and then. Whoever finds it answers, and a slow friendship begins: a letter, some weeks, a letter.
//    After five letters the writer may turn up in person and stay. Other friendships simply end with a last letter.
//  • Hardship, gate "letter" (reife.ts): the letter was meant for somebody else in the village, and it was read aloud. The council may put up a
//    box for found letters. God mode: `wrong_letter` and `pen_friend`.
import type { BottleView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import { alive } from "./amt.ts";
import { Rng, clamp } from "./rng.ts";
import { FEMALE, MALE, STRANGER_SURNAMES } from "./speech.ts";
import { T } from "./text/flaschenpost.ts";

export const FLASCHE = { people: 35, first: [6, 20] as const, gap: [30, 70] as const, lies: 9, reply: [12, 24] as const, meet: 5, come: 0.22, last: 11, wrong: 0.4, safe: 0.12, pause: 90, price: 18, look: 0.1 };
interface Friend { who: string; name: string; sex: "f" | "m"; from: number; n: number; /** the next letter is due */ next: number; /** it is the villager's turn */ mine?: boolean }
export interface FlaschenSave { v: 1; next: number; lies?: { x: number; y: number; day: number }; friend?: Friend; bottles: number; letters: number; came: number; wrongs: number; last: number; box?: boolean }

export class Flaschenpost {
  private next = -1; /** a bottle on the bank */ lies?: { x: number; y: number; day: number }; friend?: Friend; bottles = 0; letters = 0; came = 0; wrongs = 0; box = false; private last = -999; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 863 + 19 + Math.floor(this.s.T)); }
  save(): FlaschenSave { return { v: 1, next: this.next, lies: this.lies, friend: this.friend, bottles: this.bottles, letters: this.letters, came: this.came, wrongs: this.wrongs, last: this.last, box: this.box }; }
  load(d?: FlaschenSave) { this.next = d?.next ?? -1; this.lies = d?.lies; this.friend = d?.friend; this.bottles = d?.bottles ?? 0; this.letters = d?.letters ?? 0; this.came = d?.came ?? 0; this.wrongs = d?.wrongs ?? 0; this.last = d?.last ?? -999; this.box = d?.box ?? false; this.reseed(); }
  private adults() { const s = this.s; return s.living().filter((x) => s.age(x) >= 16 && !s.entw.isVisitor(x) && !x.inside?.startsWith("@")); }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(), f = this.friend;
    if (f) { const a = alive(s, f.who); if (!a) { this.friend = undefined; this.next = d + r.int(...FLASCHE.gap); } else if (!f.mine && d >= f.next) this.letter(a, f); }
    if (this.lies && d - this.lies.day > FLASCHE.lies) this.lies = undefined;
    if (this.friend || this.lies || s.reife.people() < FLASCHE.people) return; if (this.next < 0) this.next = d + r.int(...FLASCHE.first); if (d >= this.next && s.season() !== "winter") this.wash();
  }
  private wash(): boolean { const s = this.s, r = this.r, c = s.tiles.plaza[0], W = s.map.width, M = s.map.terrain, rails = new Set([...s.eisenbahn.legs.flatMap((l) => l.path), ...s.tram.path].map((p) => p.y * W + p.x)), wet = (i: number) => M[i - 1] === "water" || M[i + 1] === "water", B = s.fluss.bank().filter((p) => (!c || Math.hypot(p.x - c.x, p.y - c.y) < 30) && wet(p.y * W + p.x) && !rails.has(p.y * W + p.x) && !s.blocked[p.y * W + p.x]); if (!B.length) return false; const p = r.pick(B); this.lies = { x: p.x, y: p.y, day: s.dayAbs() }; this.next = s.dayAbs() + r.int(...FLASCHE.gap); return true; }
  private found(a: Agent) {
    const s = this.s, r = this.r; if (!this.lies) return; this.lies = undefined; this.bottles++; a.needs.curiosity = clamp(a.needs.curiosity - 0.5);
    const lv = s.reife.level("letter") * (this.box ? FLASCHE.safe : 1); if (lv > 0 && s.dayAbs() - this.last > FLASCHE.pause && r.chance(FLASCHE.wrong * lv) && this.wrong(a)) return; this.begin(a); s.addChron("event", s.chronist.say("flasche_fund", T.found.map((q) => q(a.info.name, this.friend!.name, T.from[this.friend!.from]!))), [a.info.id], 0);
  }
  private begin(a: Agent) { const s = this.s, r = this.r, sex = r.chance(0.5) ? "f" as const : "m" as const; this.friend = { who: a.info.id, name: `${r.pick(sex === "f" ? FEMALE : MALE)} ${r.pick(STRANGER_SURNAMES)}`, sex, from: r.int(0, T.from.length - 1), n: 1, next: s.dayAbs(), mine: true }; this.letters++; s.life.addJoy(a, 0.06); }
  private letter(a: Agent, f: Friend) {
    const s = this.s, r = this.r, d = s.dayAbs(); f.n++; this.letters++; s.life.addJoy(a, 0.05); s.setEmotion(a, "joy", 0.5);
    if (f.n >= FLASCHE.meet && r.chance(FLASCHE.come) && s.drama.strangersAllowed() && !s.wohnen.crowded()) { this.arrive(a, f); return; }
    if (f.n >= FLASCHE.last) { s.addChron("misc", T.lastOne(a.info.name, f.name, f.n), [a.info.id], 0); this.friend = undefined; this.next = d + r.int(...FLASCHE.gap); return; }
    f.mine = true; s.story("flasche_brief", 30, "misc", s.chronist.say("flasche_brief", T.letter.map((q) => q(a.info.name, f.name))), [a.info.id], 0);
  }
  /** the writer stands at the door */
  private arrive(a: Agent, f: Friend) {
    const s = this.s, r = this.r, tav = s.buildings.find((b) => b.kind === "tavern"), empty = s.buildings.find((b) => b.kind === "house" && b.construction === undefined && !(b.residents ?? []).some((id) => s.agents.get(id)?.alive)), home = empty ?? tav; if (!home) return; const e = r.chance(0.5) ? s.tiles.eastEdge : s.tiles.westEdge, [first, ...rest] = f.name.split(" "), p = s.createAgent({ name: first, surname: rest.join(" "), sex: f.sex, age: clamp(Math.round(s.age(a) + r.int(-6, 6)), 19, 60), job: s.economy.pickJob(undefined, "farmer"), homeId: home.id });
    p.coins = r.int(20, 60); p.x = e.x + 0.5; p.y = e.y + 0.5; p.inside = undefined; s.setRel(p, a, 0.7); s.setRel(a, p, 0.7); s.outbox.push({ type: "agentAdded", agent: p.info }); s.assign(p, { kind: "arrive", activity: "idle", duration: r.range(60, 120), intentWalk: T.comeWalk, intentDo: T.comeDo, dest: home.door, enter: home.id });
    s.life.addJoy(a, 0.12); s.setEmotion(a, "love", 0.8); this.came++; this.friend = undefined; this.next = s.dayAbs() + r.int(...FLASCHE.gap); s.addChron("arrival", T.came(f.name, a.info.name, f.n), [p.info.id, a.info.id], 0);
  }
  // ------------------------------------------------------------ hardship
  private wrong(a: Agent): boolean {
    const s = this.s, r = this.r, L = this.adults().filter((x) => x !== a), b = L.length ? r.pick(L) : undefined; if (!b) return false; this.last = s.dayAbs(); this.wrongs++; this.begin(b); s.life.addJoy(a, -0.05); s.life.addJoy(b, -0.08); s.setEmotion(b, "anger", 0.7); s.setRel(b, a, (b.rel[a.info.id] ?? 0) - 0.15);
    s.addChron("event", s.chronist.say("flasche_falsch", T.wrong.map((q) => q(a.info.name, b.info.name))), [a.info.id, b.info.id], 0); if (!this.box && !s.drama.hasMotion("flasche_kasten")) s.drama.motion({ kind: "ext", ext: "flasche_kasten", prio: 3 }); return true;
  }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.flasche_kasten = { text: () => T.motion(FLASCHE.price), lean: (a) => a.info.conscience * 0.5 + a.info.temperament.anxiety * 0.3 - a.info.temperament.curiosity * 0.4 + (s.treasury > 60 ? 0.1 : -0.3), apply: (_q, pass) => { if (!pass || s.treasury < FLASCHE.price) return T.motionNo; s.treasury -= FLASCHE.price; this.box = true; return T.motionYes; } };
  }
  /** sim.decide, before work: along the bank, or down to the water with an answer */
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, h = s.hour(), f = this.friend; if (h < 7.5 || h >= 19 || s.entw.isVisitor(a) || s.krank.of(a) || s.stormUntil > s.T) return false; const { outside } = s.taskHelpers(a);
    if (f?.mine && f.who === a.info.id) { const L = s.fluss.bank().filter((p) => Math.hypot(p.x - a.x, p.y - a.y) < 45); if (!L.length || !r.chance(0.3)) return false; const p = r.pick(L); s.assign(a, outside(s.neighbourTiles(p, 1), "idle", r.range(12, 25), T.answerWalk, r.pick(T.answer), { kind: "flasche_antwort", onDone: () => { if (this.friend !== f || !f.mine) return; f.mine = undefined; f.next = s.dayAbs() + r.int(...FLASCHE.reply); } })); return true; }
    const q = this.lies; if (!q || s.age(a) < 8 || !r.chance(FLASCHE.look * (0.3 + a.info.temperament.curiosity)) || Math.hypot(q.x - a.x, q.y - a.y) > 32 || s.living().some((x) => x.task?.kind === "flasche")) return false; if (s.age(a) < 16 && this.friend) return false;
    s.assign(a, outside(s.neighbourTiles(q, 1), "exploring", r.range(8, 15), T.walk, T.look, { kind: "flasche", onDone: (x) => { if (this.lies === q) this.found(x); } })); return true;
  }
  god(ev: "wrong_letter" | "pen_friend") { const s = this.s, r = this.r, L = this.adults(), a = L.length ? r.pick(L) : undefined; if (!a) return; if (ev === "wrong_letter") { this.lies = undefined; if (!this.wrong(a)) s.addChron("event", T.empty, [], 0); return; } const f = this.friend, w = f && alive(s, f.who); if (f && w) { f.mine = undefined; this.arrive(w, f); return; } this.begin(a); s.addChron("event", T.found[0]!(a.info.name, this.friend!.name, T.from[this.friend!.from]!), [a.info.id], 0); }
  notes(a: Agent): string[] { const f = this.friend; return f?.who === a.info.id ? [T.note(f.name, T.from[f.from]!, f.n)] : []; }
  view(): BottleView | undefined { const s = this.s, f = this.friend, a = f && alive(s, f.who); if (!this.bottles && !this.lies && !f) return undefined; return { n: this.bottles, letters: this.letters, ...(this.lies ? { x: this.lies.x, y: this.lies.y } : {}), ...(a ? { who: a.info.name, friend: f.name } : {}), ...(this.came ? { came: this.came } : {}), ...(this.box ? { box: true as const } : {}) }; }
}
