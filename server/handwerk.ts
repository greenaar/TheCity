// [Homes] Repairs and improvements of people's own homes (server/handwerk.ts, class Handwerk, sim.handwerk).
//  • Whoever lives in a house may mend it: cheap, but how it turns out depends on practice. It holds, it holds for a while, or it does not hold at all.
//  • Or they hire a carpenter, a roofer or a mason: neighbours with a trade on the side, a name to lose and a list of people who wait. They make a price, come
//    to the house and work there. New roof, stove, windows, a room of one's own: each does something.
//  • None of it needs the council. Only who wants money from the village chest for a bigger house asks there, and pays it back (`haus_kredit`). Buildings that
//    belong to everybody are still extended by vote (geld.ts, entwicklung.ts).
//  • Hardship, gate "repair" (reife.ts): the roof leaks after a repair, or a stranger takes the deposit and is not seen again. The council may keep a register
//    of trades. God mode: `roof_leak` and `mended_roofs`.
import type { Building, Job, RepairView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import { alive, choose } from "./amt.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/handwerk.ts";

export type Trade = "holz" | "dach" | "mauer";
export type What = "reparieren" | "dach" | "ofen" | "fenster" | "anbau" | "ausbau";
export const HANDWERK = {
  /** people for the first and for every further one of a trade */ need: { holz: [0, 130], dach: [30, 130], mauer: [40, 140] } as Record<Trade, [number, number]>,
  /** price in coins, minutes of work */ jobs: { reparieren: [16, 300], dach: [85, 620], ofen: [48, 380], fenster: [36, 320], anbau: [135, 900], ausbau: [45, 0] } as Record<What, [number, number]>,
  deposit: 0.4, practice: 0.09, leak: 0.8, botch: 0.3, vanish: 0.45, safe: 0.12, stranger: 0.7, waits: 3, patience: 28, neighbours: 24, ask: 60, back: 0.05, pause: 25,
};
const OF: Record<What, Trade> = { reparieren: "dach", dach: "dach", ofen: "mauer", fenster: "holz", anbau: "mauer", ausbau: "holz" };
const FIT: Record<Trade, Job[]> = { holz: ["carpenter"], dach: ["woodcutter", "brickmaker", "carpenter"], mauer: ["brickmaker", "limeburner", "miner", "potter"] };
interface Master { id: string; trade: Trade; rep: number; n: number }
interface Order { house: string; what: What; trade: Trade; who?: string; /** a stranger who passes through */ name?: string; price: number; paid: number; need: number; got: number; day: number }
interface Loan { house: string; who: string; left: number; day: number }
interface Ask { house: string; who: string; cost: number; ziel: number }
export interface HandwerkSave { v: 1; masters: Master[]; orders: Order[]; loans: Loan[]; craft: Record<string, number>; leaks: Record<string, number>; ask?: Ask; asked: Record<string, number>; tries: number; fails: number; done: number; gone: number; reg?: boolean; last: number }

export class Handwerk {
  masters: Master[] = []; orders: Order[] = []; loans: Loan[] = []; /** practice in mending one's own house, 0..1 */ craft: Record<string, number> = {}; /** house → since when it drips */ leaks: Record<string, number> = {}; private ask?: Ask; private asked: Record<string, number> = {};
  tries = 0; fails = 0; done = 0; /** strangers who took the money */ gone = 0; reg = false; private last = -999; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 661 + 191 + Math.floor(this.s.T)); }
  save(): HandwerkSave { return { v: 1, masters: this.masters, orders: this.orders, loans: this.loans, craft: this.craft, leaks: this.leaks, ask: this.ask, asked: this.asked, tries: this.tries, fails: this.fails, done: this.done, gone: this.gone, reg: this.reg, last: this.last }; }
  load(d?: HandwerkSave) { this.masters = d?.masters ?? []; this.orders = d?.orders ?? []; this.loans = d?.loans ?? []; this.craft = d?.craft ?? {}; this.leaks = d?.leaks ?? {}; this.ask = d?.ask; this.asked = d?.asked ?? {}; this.tries = d?.tries ?? 0; this.fails = d?.fails ?? 0; this.done = d?.done ?? 0; this.gone = d?.gone ?? 0; this.reg = d?.reg ?? false; this.last = d?.last ?? -999; this.reseed(); }
  private adults(b: Building) { return this.s.houses.household(b).filter((a) => this.s.age(a) >= 18); }
  /** how well somebody mends a house, 0..1 */
  handy(a: Agent) { const m = this.masters.find((x) => x.id === a.info.id); return clamp(0.22 + (this.craft[a.info.id] ?? 0) * 0.55 + (m ? 0.4 : ["carpenter", "woodcutter", "smith", "brickmaker"].includes(a.info.job) ? 0.2 : 0)); }
  busy(house: string) { return this.orders.some((o) => o.house === house); }
  leaking(house: string) { return this.leaks[house] !== undefined; }
  /** krankheit.ts: a good stove keeps the cold out */
  warm(a: Agent) { return !!this.s.bById.get(a.info.homeId)?.look?.extras?.includes("ofen"); }
  private queue(id: string) { return this.orders.filter((o) => o.who === id).length; }
  private best(t: Trade, house: string): Master | undefined { const H = this.s.bById.get(house); return this.masters.filter((m) => m.trade === t && alive(this.s, m.id) && !!H).sort((a, b) => b.rep - this.queue(b.id) * 0.25 - (a.rep - this.queue(a.id) * 0.25))[0]; }
  private price(w: What, b: Building, rep: number) { const harm = 1 - (b.look?.condition ?? 1); return Math.round(HANDWERK.jobs[w][0] * (w === "reparieren" ? 0.6 + harm * 1.6 : 1) * (0.85 + rep * 0.35) * (this.reg ? 1.1 : 1)); }

  // ------------------------------------------------------------ what a household can order (houses.ts)
  offers(b: Building, budget: number, press: number): { what: What; cost: number; desc: string; w: number }[] {
    const L = b.look!, x = L.extras ?? [], out: { what: What; cost: number; desc: string; w: number }[] = [], drip = this.leaking(b.id);
    const add = (what: What, w: number) => { const m = this.best(OF[what], b.id); if (!m || this.queue(m.id) >= HANDWERK.waits * 2) return; const cost = this.price(what, b, m.rep); if (cost <= budget * (what === "reparieren" ? 1 : 0.6)) out.push({ what, cost, w: w * (0.5 + m.rep), desc: T.offer[what](cost, this.s.agents.get(m.id)!.info.name) }); };
    if (L.condition < 0.75 || drip) add("reparieren", (1 - L.condition) * 3 + (drip ? 6 : 0)); if (drip) return out;
    const wish = (0.18 + Math.min(1, budget / 500) * 0.42) * press; if (!x.includes("dach")) add("dach", wish * (L.condition < 0.6 ? 1.6 : 0.8)); if (!x.includes("ofen")) add("ofen", wish * (this.s.season() === "autumn" || this.s.season() === "winter" ? 1.6 : 0.6)); if (!x.includes("fenster")) add("fenster", wish * 0.8);
    if (!(L.annex ?? []).includes("anbau") && (L.annex ?? []).filter((k) => ["schuppen", "stall", "anbau"].includes(k)).length < 2) add("anbau", wish * (this.s.wohnen.res(b).length >= this.s.wohnen.capacity(b) - 1 ? 1.6 : 0.5)); return out;
  }
  order(b: Building, what: What, head: Agent): boolean {
    const s = this.s, r = this.r, d = s.dayAbs(), t = OF[what], m = this.best(t, b.id); if (!m || this.busy(b.id)) return false;
    // everybody is booked out, and somebody nobody knows has time and a very good price
    const odd = !!what && what !== "ausbau" && s.reife.level("repair") > 0 && this.queue(m.id) >= 2 && r.chance(this.reg ? 0.15 : 0.5), price = Math.round(this.price(what, b, m.rep) * (odd ? HANDWERK.stranger : 1)), paid = Math.round(price * HANDWERK.deposit); if (!this.take(b, paid)) return false;
    const o: Order = { house: b.id, what, trade: t, ...(odd ? { name: r.pick(T.strangers) } : { who: m.id }), price, paid, need: HANDWERK.jobs[what][1] * (what === "reparieren" ? 0.6 + (1 - (b.look?.condition ?? 1)) : 1), got: 0, day: d }; this.orders.push(o); if (!odd) s.agents.get(m.id)!.coins += paid;
    s.remember(head, T.orderedMem(T.what[what], o.name ?? s.agents.get(m.id)!.info.name)); if (this.queue(m.id) > HANDWERK.waits) s.story("handwerk_liste", 45, "misc", s.chronist.say("trade_queue", T.queue.map((f) => f(s.agents.get(m.id)!.info.name, T.trade[t], this.queue(m.id)))), [m.id], 0); this.show(b, o); return true;
  }
  /** wohnen.ts: a family that builds a bigger house takes a carpenter for it, if there is money left */
  foreman(b: Building, res: Agent[]) { const m = this.best("holz", b.id), cost = m ? this.price("ausbau", b, m.rep) : 0; if (!m || this.busy(b.id) || res.some((a) => a.info.id === m.id) || res.reduce((n, a) => n + Math.max(0, a.coins), 0) < cost * 1.6 || !this.r.chance(0.7)) return; const head = res.filter((a) => this.s.age(a) >= 18)[0]; if (head) this.order(b, "ausbau", head); }
  private take(b: Building, n: number): boolean { const A = this.adults(b).filter((a) => a.coins > 0), sum = A.reduce((t, a) => t + a.coins, 0); if (sum < n) return false; for (const a of A) a.coins -= n * a.coins / sum; return true; }
  private show(b: Building, o?: Order) { if (!b.look) return; b.look.work = o ? T.label(T.what[o.what], o.name ?? this.s.agents.get(o.who ?? "")?.info.name ?? "?") : undefined; this.s.outbox.push({ type: "houseLook", id: b.id, look: b.look }); }

  // ------------------------------------------------------------ by their own hands (houses.ts, when the job is finished)
  tried(b: Building): { gain: number; log: string; text: string; good: boolean } {
    const s = this.s, r = this.r, A = this.adults(b).filter((a) => !a.inside?.startsWith("@")), a = A.sort((p, q) => this.handy(q) - this.handy(p))[0]; if (!a) return { gain: 0.2, log: T.log.fair, text: "", good: true }; this.tries++;
    const F = s.living().filter((x) => x.info.homeId !== b.id && s.age(x) >= 18 && (x.rel[a.info.id] ?? 0) > 0.35 && !s.entw.isVisitor(x)), help = F.length && r.chance(0.35) ? r.pick(F) : undefined, k = clamp(this.handy(a) + (help ? 0.12 : 0)), x = r.next(); for (const y of [a, ...(help ? [help] : [])]) this.craft[y.info.id] = clamp((this.craft[y.info.id] ?? 0) + HANDWERK.practice * (1.2 - (this.craft[y.info.id] ?? 0)));
    if (help) { s.setRel(a, help, (a.rel[help.info.id] ?? 0) + 0.06); s.setRel(help, a, (help.rel[a.info.id] ?? 0) + 0.04); } const h = help?.info.name;
    if (x < 0.25 + k * 0.65) { this.dry(b); s.life.addJoy(a, 0.05); return { gain: 0.4, log: T.log.good(s.first(a)), text: s.chronist.say(h ? "diy_help" : "diy_good", h ? T.helped.map((f) => f(a.info.name, h)) : T.good.map((f) => f(a.info.name, b.name))), good: true }; }
    if (x < 0.62 + k * 0.38) { if (r.chance(0.6)) this.dry(b); return { gain: 0.2, log: T.log.fair, text: s.chronist.say("diy_fair", T.fair.map((f) => f(a.info.name))), good: true }; }
    this.fails++; s.setEmotion(a, "shame", 0.5); if (!this.leaking(b.id) && r.chance(HANDWERK.leak * s.reife.level("repair"))) { this.drip(b, a); return { gain: 0, log: T.log.leak, text: "", good: false }; } return { gain: 0.04, log: T.log.bad, text: s.chronist.say("diy_bad", T.bad.map((f) => f(a.info.name))), good: false };
  }
  private dry(b: Building) { if (!this.leaking(b.id)) return; delete this.leaks[b.id]; if (b.look) delete b.look.leak; this.s.houses.log(b, T.log.dry); }
  private drip(b: Building, a?: Agent) { const s = this.s; if (!b.look) return; this.leaks[b.id] = s.dayAbs(); b.look.leak = true; s.houses.log(b, T.log.leak); s.houses.soon(b.id, this.r.int(2, 5)); for (const x of s.houses.household(b)) s.setEmotion(x, "anger", 0.3); s.addChron("event", s.chronist.say(a ? "leak" : "leak_storm", (a ? T.leak : T.leakStorm).map((f) => f(b.name, a?.info.name ?? ""))), a ? [a.info.id] : s.houses.household(b).slice(0, 1).map((x) => x.info.id), 0); s.outbox.push({ type: "houseLook", id: b.id, look: b.look }); }

  // ------------------------------------------------------------ the days
  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(), pop = s.reife.people(); this.masters = this.masters.filter((m) => { const a = alive(s, m.id); return a && s.age(a) < 72; });
    for (const t of ["holz", "dach", "mauer"] as const) { const [from, per] = HANDWERK.need[t], L = this.masters.filter((m) => m.trade === t), want = pop < from ? 0 : 1 + Math.floor((pop - from) / per); if (L.length >= want || !r.chance(0.25)) continue; const taken = new Set(this.masters.map((m) => m.id)), a = choose(s, r, (x) => (taken.has(x.info.id) ? -1 : (this.craft[x.info.id] ?? 0) + x.info.temperament.stubbornness * 0.2 + (FIT[t].includes(x.info.job) ? 1.5 : 0)), [], [20, 60]); if (!a || taken.has(a.info.id)) continue; this.masters.push({ id: a.info.id, trade: t, rep: 0.45 + (a.life?.skill ?? 0.3) * 0.3, n: 0 }); s.story(`handwerk:${t}:${a.info.id}`, 60, "event", T.starts[t](a.info.name), [a.info.id], 0); }
    for (const o of [...this.orders]) this.advance(o, d);
    // water from above: until somebody mends it
    for (const [id, since] of Object.entries(this.leaks)) { const b = s.bById.get(id), H = b ? s.houses.household(b) : []; if (!b?.look || b.abandoned !== undefined || !H.length) { if (b?.look) delete b.look.leak; delete this.leaks[id]; continue; } b.look.condition = Math.max(0.1, b.look.condition - 0.004); for (const a of H) s.life.addJoy(a, -0.006); if (d - since >= HANDWERK.neighbours && !this.busy(id)) { this.dry(b); b.look.condition = clamp(b.look.condition + 0.15); for (const a of H) s.life.addJoy(a, 0.05); s.addChron("event", s.chronist.say("leak_help", T.neighbours.map((f) => f(b.name))), H.slice(0, 1).map((a) => a.info.id), 0); s.outbox.push({ type: "houseLook", id, look: b.look }); } }
    // what the improvements are good for
    const cold = s.season() === "winter"; for (const b of s.houses.houses()) { const x = b.look?.extras; if (!x?.length) continue; const j = (x.includes("fenster") ? 0.0025 : 0) + (cold && x.includes("ofen") ? 0.004 : 0); if (j) for (const a of s.houses.household(b)) s.life.addJoy(a, j); }
    for (const l of [...this.loans]) { const b = s.bById.get(l.house), A = b ? this.adults(b) : []; if (!A.length) { if (d - l.day > 90) this.loans.splice(this.loans.indexOf(l), 1); continue; } for (const a of A) { if (a.coins < 20) continue; const n = Math.min(l.left, (a.coins - 15) * HANDWERK.back); a.coins -= n; l.left -= n; s.treasury += n; } if (l.left < 0.5) { this.loans.splice(this.loans.indexOf(l), 1); s.story(`kredit_ab:${l.house}`, 30, "event", s.chronist.say("loan_back", T.paidBack.map((f) => f(b!.name))), A.slice(0, 1).map((a) => a.info.id), 0); } }
    if (d % 60 === 7) for (const id of Object.keys(this.craft)) if (!alive(s, id)) delete this.craft[id];
  }
  private advance(o: Order, d: number) {
    const s = this.s, r = this.r, b = s.bById.get(o.house), H = b ? this.adults(b) : [], end = () => { this.orders.splice(this.orders.indexOf(o), 1); }; if (!b?.look || !H.length) { end(); if (b) this.show(b); return; }
    if (o.name) { // the stranger: comes and works like anybody else, or is gone in the morning
      if (d - o.day < 3) return; end(); if (d - this.last > HANDWERK.pause && r.chance(HANDWERK.vanish * s.reife.level("repair") * (this.reg ? HANDWERK.safe : 1))) { this.show(b); this.vanish(o, b, H[0]!); return; } this.take(b, Math.min(o.price - o.paid, H.reduce((n, a) => n + Math.max(0, a.coins), 0))); this.finish(o, b, 0.55); return;
    }
    const a = alive(s, o.who); if (o.what === "ausbau") { if (s.wohnen.sites.some((x) => x.id === o.house)) return; end(); this.pay(o, b); return; }
    if (!a) { const m = this.best(o.trade, o.house); if (m) { o.who = m.id; this.show(b, o); } else { end(); for (const x of H) x.coins += o.paid / H.length; this.show(b); } return; }
    if (o.got >= o.need || d - o.day > HANDWERK.patience && this.orders.find((x) => x.who === o.who) === o) { end(); this.pay(o, b); const m = this.masters.find((x) => x.id === o.who); this.finish(o, b, clamp(0.4 + (m?.rep ?? 0.5) * 0.4 + (a.life?.skill ?? 0.3) * 0.3), m); }
  }
  private pay(o: Order, b: Building) { const a = alive(this.s, o.who), H = this.adults(b), rest = Math.min(o.price - o.paid, H.reduce((n, x) => n + Math.max(0, x.coins), 0)); if (a && rest > 0 && this.take(b, rest)) a.coins += rest; }
  private finish(o: Order, b: Building, skill: number, m?: Master) {
    const s = this.s, r = this.r, L = b.look!, who = o.name ?? s.agents.get(o.who ?? "")?.info.name ?? "?", H = this.adults(b), lv = s.reife.level("repair"); this.done++;
    if ((o.what === "reparieren" || o.what === "dach") && lv > 0 && !this.leaking(b.id) && r.chance((1 - skill) * HANDWERK.botch * lv)) { if (m) { m.rep = clamp(m.rep - 0.12); const a = s.agents.get(m.id)!; if (H[0]) s.setRel(H[0], a, (H[0].rel[m.id] ?? 0) - 0.2); s.drama.addRep(a, -0.03); } this.show(b); this.drip(b, m ? s.agents.get(m.id) : undefined); return; }
    this.dry(b); if (m) { m.n++; m.rep = clamp(m.rep + 0.07 * (0.97 - m.rep)); const a = s.agents.get(m.id)!; if (H[0]) s.setRel(H[0], a, (H[0].rel[m.id] ?? 0) + 0.05); s.drama.addRep(a, 0.01); }
    const up = (k: "dach" | "ofen" | "fenster") => { if (!L.extras?.includes(k)) L.extras = [...(L.extras ?? []), k]; }; let gain = 0.1; if (o.what === "reparieren") gain = 0.55; else if (o.what === "dach") { up("dach"); L.roof = (b.stufe ?? 1) >= 3 ? "schiefer" : "ziegel"; gain = 0.3; } else if (o.what === "anbau") L.annex = [...(L.annex ?? []).filter((k) => k !== "anbau"), "anbau"]; else if (o.what !== "ausbau") up(o.what);
    s.houses.done(b, gain, T.log.done(T.what[o.what], who), o.what === "reparieren" ? s.chronist.say("hired_repair", T.repaired.map((f) => f(b.name, who))) : T.finished[o.what as "dach"](b.name, who), o.what === "reparieren" ? 0.5 : 1);
  }
  // ------------------------------------------------------------ hardship
  private vanish(o: Order, b: Building, h: Agent) { const s = this.s; this.last = s.dayAbs(); this.gone++; for (const a of this.adults(b)) s.setEmotion(a, "anger", 0.7); s.life.addJoy(h, -0.06); s.houses.log(b, T.log.gone(o.name!)); s.addChron("conflict", s.chronist.say("deposit_gone", T.gone.map((f) => f(h.info.name, o.name!, o.paid))), [h.info.id], 0); if (!this.reg && !s.drama.hasMotion("handwerk_brief")) s.drama.motion({ kind: "ext", ext: "handwerk_brief", prio: 4 }); }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.handwerk_brief = { text: () => T.motion, lean: (a) => a.info.conscience * 0.4 + a.info.temperament.anxiety * 0.3 + (this.masters.some((m) => m.id === a.info.id) ? 0.5 : 0) - 0.1, apply: (_q, pass) => { if (!pass) return T.motionNo; this.reg = true; return T.motionYes; } };
    s.drama.extMotions.haus_kredit = { text: () => T.loan(this.ask ? s.bById.get(this.ask.house)?.name ?? "?" : "?", s.agents.get(this.ask?.who ?? "")?.info.name ?? "?", this.ask?.cost ?? 0), lean: (a) => { const q = this.ask, h = s.agents.get(q?.who ?? ""); return (h ? (a.rel[h.info.id] ?? 0) * 0.6 + s.drama.repOf(h) * 0.4 : 0) + a.info.conscience * 0.3 + (s.treasury > (q?.cost ?? 0) * 3 ? 0.15 : -0.3) - a.info.temperament.stubbornness * 0.15; }, apply: (_q, pass) => {
      const q = this.ask; this.ask = undefined; const b = q && s.bById.get(q.house), h = alive(s, q?.who); if (!q || !b || !h) return T.loanLate; if (!pass || s.treasury < q.cost) { s.life.addJoy(h, -0.03); s.remember(h, T.loanNoMem); return T.loanNo(b.name); } return s.wohnen.onLoan(b, q.ziel) ? T.loanYes(b.name) : T.loanLate; } };
  }
  /** wohnen.ts: the family cannot pay for the bigger house alone and asks for a loan */
  askLoan(b: Building, head: Agent, cost: number, ziel: number) { const s = this.s, d = s.dayAbs(); this.register(); if (!s.drama?.extMotions.haus_kredit || this.ask && s.drama.hasMotion("haus_kredit") || this.loans.some((l) => l.house === b.id) || d - (this.asked[b.id] ?? -999) < HANDWERK.ask) return; this.asked[b.id] = d; this.ask = { house: b.id, who: head.info.id, cost, ziel }; s.drama.motion({ kind: "ext", ext: "haus_kredit", arg: b.id, prio: 2 }); }
  lend(b: Building, who: string, n: number) { const l = this.loans.find((x) => x.house === b.id); if (l) l.left += n; else this.loans.push({ house: b.id, who, left: n, day: this.s.dayAbs() }); }
  owes(house: string) { return this.loans.some((l) => l.house === house); }

  // ------------------------------------------------------------ on the ladder
  workTask(a: Agent) {
    const m = this.masters.length ? this.masters.find((x) => x.id === a.info.id) : undefined, s = this.s; if (!m || s.krank.of(a) || !this.r.chance(0.7)) return undefined; const o = this.orders.find((x) => x.who === m.id && (x.what !== "ausbau" ? x.got < x.need : s.wohnen.sites.some((q) => q.id === x.house && !q.wait))), b = o && s.bById.get(o.house); if (!o || !b) return undefined;
    if (o.what === "ausbau") return s.wohnen.siteTask(a, b.id); const dur = this.r.range(80, 150); return s.taskHelpers(a).outside(s.neighbourTiles(b.door, 1), "working", dur, T.walk[m.trade], this.r.pick(T.doing[o.what]), { kind: "handwerk", carryWalk: "tools", carryDo: "tools", onDone: () => { o.got += dur * (0.8 + (a.life?.skill ?? 0.3) * 0.5); } });
  }
  god(ev: "roof_leak" | "mended_roofs") {
    const s = this.s, H = s.houses.houses().filter((b) => b.look && s.houses.household(b).length); if (ev === "roof_leak") { const L = H.filter((b) => !this.leaking(b.id)); if (L.length) this.drip(this.r.pick(L)); else s.addChron("event", T.bucket, [], 0); return; }
    for (const b of H) { this.dry(b); b.look!.condition = clamp(b.look!.condition + 0.3); s.outbox.push({ type: "houseLook", id: b.id, look: b.look! }); } for (const a of s.living()) s.life.addJoy(a, 0.03); s.addChron("festival", T.hands, [], 0);
  }
  notes(a: Agent): string[] { const m = this.masters.find((x) => x.id === a.info.id), k = this.craft[a.info.id] ?? 0; return m ? [T.note(T.trade[m.trade], Math.round(m.rep * 100), this.queue(m.id))] : k > 0.3 ? [T.noteCraft] : []; }
  view(): RepairView | undefined { if (!this.masters.length && !this.tries) return undefined; return { masters: this.masters.map((m) => ({ who: this.s.agents.get(m.id)?.info.name ?? "?", trade: m.trade, rep: Math.round(m.rep * 100), wait: this.queue(m.id) })), done: this.done, tries: this.tries, fails: this.fails, ...(Object.keys(this.leaks).length ? { leaks: Object.keys(this.leaks).length } : {}), ...(this.loans.length ? { loans: this.loans.length } : {}), ...(this.reg ? { reg: true as const } : {}), ...(this.gone ? { gone: this.gone } : {}) }; }
}
