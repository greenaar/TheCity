// [Steam shovel] It does the work of twenty people and the noise of forty (server/bagger.ts, class Bagger, sim.bagger).
//  • Project `baggerhalle` (175 people, after the engine house, law `dampfbaggern`): a steam shovel with a name, a driver and a shed. It goes wherever the council
//    has something large dug (erdbau.ts), and the work takes a third of the time.
//  • Hardship, gate "wrongdig" (reife.ts): it digs in the wrong garden. The council pays for the damage and may buy flags. God mode: `wrong_garden` and `big_dig`.
import type { ShovelView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import { alive, choose } from "./amt.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/bagger.ts";

export const BAGGER = { hours: [8, 17] as const, speed: 3, coal: 1, bad: 0.035, pause: 45, pay: 30, mend: 300, cost: 40, watch: 0.05 };
export interface BaggerSave { v: 1; who?: string; name?: string; dug: number; hole?: { b: string; at: [number, number]; done: number; until: number }; holes: number; flags?: boolean; last: number }

export class Bagger {
  who?: string; name?: string; /** days of work */ dug = 0; /** the hole in the wrong garden */ hole?: BaggerSave["hole"]; holes = 0; flags = false; private last = -999; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 1103 + 241 + Math.floor(this.s.T)); }
  save(): BaggerSave { return { v: 1, who: this.who, name: this.name, dug: this.dug, hole: this.hole, holes: this.holes, flags: this.flags, last: this.last }; }
  load(d?: BaggerSave) { this.who = d?.who; this.name = d?.name; this.dug = d?.dug ?? 0; this.hole = d?.hole; this.holes = d?.holes ?? 0; this.flags = d?.flags ?? false; this.last = d?.last ?? -999; this.reseed(); }
  house() { return this.s.buildings.find((b) => b.kind === "baggerhalle" && b.construction === undefined); }
  ready() { return !!this.house() && !!alive(this.s, this.who); }
  /** erdbau.ts: how much faster large jobs go */
  speed() { return this.ready() && !this.hole ? BAGGER.speed : 1; }
  /** where it works today */
  private site(): [number, number] | undefined { if (this.hole) return this.hole.at; const J = this.s.erdbau.big, W = this.s.map.width; if (!J || !this.ready()) return undefined; const f = clamp(J.done / J.need), i = J.tiles[Math.min(J.tiles.length - 1, Math.floor(f * J.tiles.length))]!; return [i % W, Math.floor(i / W)]; }
  on() { const s = this.s, h = s.hour(); return this.ready() && !s.isSunday() && h >= BAGGER.hours[0] && h < BAGGER.hours[1] && s.season() !== "winter" && s.stormUntil <= s.T && !!this.site(); }
  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(); if (this.hole && (d >= this.hole.until || this.hole.done >= BAGGER.mend)) { const b = s.bById.get(this.hole.b); this.hole = undefined; s.addChron("event", s.chronist.say("bagger_zu", T.filled.map((f) => f(b?.name ?? ""))), [], 0); } if (!this.house()) return; let a = alive(s, this.who); if (a && s.age(a) > 68) a = undefined;
    if (!a) { a = choose(s, r, (x) => x.info.temperament.curiosity * 0.3 + x.info.conscience * 0.2 - x.info.temperament.anxiety * 0.3, ["smith", "miner", "carpenter"], [20, 60]); if (!a) return; const was = this.who; this.who = a.info.id; this.name ??= r.pick(T.names); s.life.addJoy(a, 0.12); s.addChron("event", was ? T.heir(a.info.name, this.name) : T.first(a.info.name, this.name), [a.info.id], 0); }
    if (s.erdbau.big && !s.isSunday() && s.season() !== "winter" && !this.hole) { this.dug++; s.erdbau.big.done += 420; if (s.economy.has("holzkohle", BAGGER.coal)) s.economy.take("holzkohle", BAGGER.coal); s.erdbau.push(); const lv = s.reife.level("wrongdig"); if (lv > 0 && d - this.last > BAGGER.pause && r.chance(BAGGER.bad * lv * (this.flags ? 0.2 : 1))) this.wrong(); }
  }
  private wrong(): boolean {
    const s = this.s, r = this.r, a = alive(s, this.who), J = s.erdbau.big, H = s.buildings.filter((b) => b.kind === "house" && b.construction === undefined && (b.residents ?? []).some((id) => alive(s, id))); if (!this.house() || !a || this.hole || !H.length) return false; const W = s.map.width, c = J ? { x: J.tiles[0]! % W, y: Math.floor(J.tiles[0]! / W) } : { x: this.house()!.x, y: this.house()!.y }, b = r.pick(H.sort((p, q) => Math.hypot(p.x - c.x, p.y - c.y) - Math.hypot(q.x - c.x, q.y - c.y)).slice(0, 5));
    const G: [number, number][] = []; for (let y = b.y - 2; y < b.y + b.h + 2; y++) for (let x = b.x - 2; x < b.x + b.w + 2; x++) { const i = y * W + x, t = s.map.terrain[i]; if ((t === "grass" || t === "meadow") && !s.blocked[i] && Math.abs(x - b.door.x) + Math.abs(y - b.door.y) > 1) G.push([x, y]); } if (!G.length) return false; const own = s.garten.list.find((g) => g.home === b.id), at: [number, number] = own ? [own.x, own.y] : r.pick(G);
    this.last = s.dayAbs(); this.holes++; this.hole = { b: b.id, at, done: 0, until: this.last + r.int(3, 6) }; if (own) own.care *= 0.2; const v = (b.residents ?? []).map((id) => alive(s, id)).find((x) => x && s.age(x) >= 18); if (v) { const p = Math.min(Math.max(0, s.treasury), BAGGER.pay); s.treasury -= p; v.coins += p; s.setEmotion(v, "anger", 0.9); s.life.addJoy(v, -0.04); v.rel[a.info.id] = clamp((v.rel[a.info.id] ?? 0) - 0.3, -1, 1); } s.setEmotion(a, "shame", 0.8); s.addChron("event", s.chronist.say("bagger_falsch", T.wrong.map((f) => f(a.info.name, this.name ?? "", b.name))), [a.info.id, ...(v ? [v.info.id] : [])], 0); if (!this.flags && !s.drama.hasMotion("bagger_fahnen")) s.drama.motion({ kind: "ext", ext: "bagger_fahnen", prio: 4 }); return true;
  }
  private register() { if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s; s.drama.extMotions.bagger_fahnen = { text: () => T.motion(BAGGER.cost), lean: (a) => a.info.conscience * 0.4 + a.info.temperament.anxiety * 0.3 + (this.hole?.b === a.info.homeId ? 0.6 : 0) + (s.treasury > 200 ? 0 : -0.4), apply: (_q, pass) => { if (!pass || s.treasury < BAGGER.cost) return T.motionNo; s.treasury -= BAGGER.cost; this.flags = true; return T.motionYes; } }; }
  /** sim.decide, before work: driving, filling the hole, and watching, which is the most popular of the three */
  duty(a: Agent): boolean {
    const s = this.s, r = this.r, h = s.hour(), p = this.site(); if (!this.house() || h < BAGGER.hours[0] || h > BAGGER.hours[1] || s.krank.of(a) || s.stormUntil > s.T || s.entw.isVisitor(a)) return false; const { inside, outside } = s.taskHelpers(a), near = (R: number) => p ? s.neighbourTiles({ x: p[0], y: p[1] }, R).filter((q) => s.map.terrain[q.y * s.map.width + q.x] !== "water") : [];
    if (a.info.id === this.who) { if (s.isSunday()) return false; const L = near(1); if (this.on() && L.length) { s.assign(a, outside(L, "working", r.range(60, 120), T.driveWalk(this.name ?? ""), r.pick(this.hole ? T.sorry : T.drive), { kind: "bagger", carryDo: "tools" })); return true; } s.assign(a, inside(this.house()!, "working", r.range(60, 120), T.shedWalk, r.pick(T.shed), { kind: "bagger" })); return true; }
    const L = p ? near(3) : []; if (!L.length) return false; if (this.hole && s.age(a) >= 16 && s.age(a) < 65 && r.chance(0.05)) { const w = this.hole; s.assign(a, outside(near(1).length ? near(1) : L, "working", r.range(40, 70), T.fillWalk, r.pick(T.fill), { kind: "zuschuetten", carryDo: "tools", onDone: () => { w.done += 60; } })); return true; }
    if (!this.on() || !r.chance(BAGGER.watch * (s.age(a) < 14 || s.age(a) > 60 ? 2.4 : 0.6)) || s.living().filter((x) => x.task?.kind === "baggerschau").length >= 14) return false; s.assign(a, outside(L, "idle", r.range(30, 70), T.walk, r.pick(T.watch), { kind: "baggerschau", onDone: (x) => { s.life.addJoy(x, 0.02); x.needs.social = clamp(x.needs.social - 0.2); } })); return true;
  }
  god(ev: "wrong_garden" | "big_dig") { const s = this.s; if (ev === "wrong_garden") { if (!this.wrong()) s.addChron("event", T.mole, [], 0); return; } this.hole = undefined; if (this.house()) { s.erdbau.god("good_earth"); this.dug++; s.addChron("festival", T.day(this.name ?? ""), [], 0); } else { for (const a of s.living()) s.life.addJoy(a, 0.02); s.addChron("festival", T.spoon, [], 0); } }
  notes(a: Agent): string[] { return a.info.id === this.who && this.house() ? [T.note(this.name ?? "")] : []; }
  view(): ShovelView | undefined { if (!this.house()) return undefined; const s = this.s, p = this.site(), b = this.hole && s.bById.get(this.hole.b); return { who: alive(s, this.who)?.info.name, name: this.name, dug: this.dug, ...(p ? { at: p } : {}), ...(this.on() ? { on: true as const } : {}), ...(this.hole ? { hole: this.hole.at, garden: b?.name ?? "", pct: Math.min(99, Math.round(this.hole.done / BAGGER.mend * 100)) } : {}), ...(this.flags ? { flags: true as const } : {}), ...(this.holes ? { holes: this.holes } : {}) }; }
}
