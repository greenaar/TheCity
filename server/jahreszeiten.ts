// [Seasons] Winter and summer that ask something of the village (server/jahreszeiten.ts, class Jahreszeiten, sim.jahr).
//  • Firewood: gathered from late summer on, burnt in winter; `fuel` counts days for one house. A young village has mild winters and
//    enough dead wood at the door, it never runs out.
//  • Hard frosts (gate "frost") burn more wood; only houses without any get cold: bad mood, colds and a risk for the old and the small.
//  • Drought (gate "drought"): the crops grow slower. Cisterns, built after a vote, take half of it away.
//  • People prepare in autumn: firewood, herbs on the rafters, meat in the smoke. When wood runs short the council decides who gets it first.
import { DAYS_PER_YEAR, type SeasonView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import { Rng } from "./rng.ts";
import { T } from "./text/jahreszeiten.ts";

export const JAHR = { gather: 4.5, target: 50, holz: 160, perLog: 3, herbs: 1.2, cistern: 160, stone: 30 };
interface Spell { until: number; force: number; since: number; /** sent by god mode: in any season */ god?: boolean }
export interface JahrSave { v: 1; fuel: number; herbs: number; frost?: Spell; drought?: Spell; cistern?: boolean; first?: boolean; asked: Record<string, number>; year: number; cold: number; dry: number }

export class Jahreszeiten {
  fuel = 0; herbs = 0; frost?: Spell; drought?: Spell; cistern = false;
  /** the council's rule for hard times: the small and the old first */
  first = false;
  /** hard frosts and droughts so far */
  cold = 0; dry = 0;
  private icy = new Set<string>();
  private asked: Record<string, number> = {}; private year = -1;
  private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 149 + 31 + Math.floor(this.s.T)); }
  save(): JahrSave { return { v: 1, fuel: this.fuel, herbs: this.herbs, frost: this.frost, drought: this.drought, cistern: this.cistern, first: this.first, asked: this.asked, year: this.year, cold: this.cold, dry: this.dry }; }
  load(d?: JahrSave) {
    this.herbs = d?.herbs ?? 0; this.frost = d?.frost; this.drought = d?.drought; this.cistern = d?.cistern ?? false; this.first = d?.first ?? false; this.asked = d?.asked ?? {}; this.year = d?.year ?? -1; this.cold = d?.cold ?? 0; this.dry = d?.dry ?? 0; this.reseed();
    this.fuel = d?.fuel ?? this.homes().length * (this.s.season() === "winter" ? 95 : 25); // old saves: enough for the rest of the winter
  }
  private homes() { return this.s.buildings.filter((b) => b.kind === "house" && b.construction === undefined && (b.residents?.length ?? 0) > 0); }
  private target() { return this.homes().length * JAHR.target; }

  daily() {
    const s = this.s, r = this.r, d = s.dayAbs(), doy = d % DAYS_PER_YEAR, winter = doy >= 270, H = this.homes(); this.register();
    if (this.year !== s.year()) { this.year = s.year(); this.first = false; }
    this.icy.clear();
    // --- winter
    if (this.frost && (d >= this.frost.until || (!winter && !this.frost.god))) { this.frost = undefined; s.addChron("event", T.thaw, [], 0); }
    const lv = s.reife.level("frost");
    if (winter && !this.frost && doy < 350 && lv > 0 && d - (this.asked.frost ?? -99) > 25 && r.chance(0.012 + 0.03 * lv)) this.freeze(lv);
    if (doy >= 160 && !winter && this.fuel < this.target() && s.economy.has("holz", JAHR.holz) && s.economy.take("holz", 3)) this.fuel += 3 * JAHR.perLog;
    if ((winter || this.frost) && H.length) {
      const need = H.length * (this.frost ? 1 + this.frost.force : 0.7);
      if (this.fuel < need) { const n = Math.min(5, Math.ceil((need - this.fuel) / JAHR.perLog)); if (s.economy.has("holz", JAHR.holz) && s.economy.take("holz", n)) this.fuel += n * JAHR.perLog; } // the woodyard helps out, but not everybody
      if (this.fuel >= need) this.fuel -= need;
      else if (lv > 0 || this.frost) this.coldHouses(H, need); // a young village always finds dead wood at the door
      else this.fuel = 0;
      const left = this.fuel / Math.max(1, need);
      if ((lv > 0 || this.frost) && left < 12 && doy < 335 && !this.first && d - (this.asked.first ?? -999) > 60 && !s.drama.hasMotion("jahr_hilfe")) { this.asked.first = d; s.drama.motion({ kind: "ext", ext: "jahr_hilfe", prio: 5 }); }
    }
    if (doy === 268) s.addChron("event", this.fuel >= H.length * 40 ? T.ready : T.low, [], 0);
    this.herbs = Math.max(0, this.herbs - (winter ? s.living().length * 0.006 : 0.05));
    // --- summer
    if (this.drought && (d >= this.drought.until || (doy >= 200 && !this.drought.god))) { this.drought = undefined; s.addChron("event", T.rain, [], 0); }
    const dl = s.reife.level("drought");
    if (doy >= 80 && doy < 160 && !this.drought && dl > 0 && d - (this.asked.dry ?? -999) > 300 && r.chance(0.003 + 0.006 * dl)) this.dryUp(dl);
    if (!this.cistern && this.dry > 0 && s.treasury > JAHR.cistern + 200 && s.economy.has("stein", JAHR.stone) && d - (this.asked.cistern ?? -999) > 120 && !s.drama.hasMotion("jahr_zisterne")) { this.asked.cistern = d - 110; /* a full agenda may drop it: again after 10 days */ s.drama.motion({ kind: "ext", ext: "jahr_zisterne", prio: 3 }); }
  }
  freeze(force: number) { const s = this.s, d = s.dayAbs(); { const w = s.wetterwarte.warned("frost"); if (w < 1) { force *= w; this.fuel += this.homes().length * 6; } } /* [Weather house] wood is fetched in time */ this.asked.frost = d; this.cold++; this.frost = { since: d, until: d + this.r.int(5, 8 + Math.round(6 * force)), force: 0.4 + 0.6 * force }; s.addChron("event", T.frost, [], 0); }
  dryUp(force: number) { const s = this.s, d = s.dayAbs(); force *= s.wetterwarte.warned("drought"); /* [Weather house] */ this.asked.dry = d; this.dry++; this.drought = { since: d, until: d + this.r.int(14, 18 + Math.round(16 * force)), force: 0.3 + 0.6 * force }; s.addChron("event", this.cistern ? T.droughtCistern : T.drought, [], 0); }
  /** god mode: at any time, whatever the gate says */
  god(ev: "frost" | "thaw" | "drought" | "rain") {
    if (ev === "frost") { this.freeze(0.5); this.frost!.god = true; } else if (ev === "drought") { this.dryUp(0.5); this.drought!.god = true; }
    else if (ev === "thaw" && this.frost) { this.frost = undefined; this.icy.clear(); this.s.addChron("event", T.thaw, [], 0); }
    else if (ev === "rain" && this.drought) { this.drought = undefined; this.s.addChron("event", T.rain, [], 0); }
  }
  /** not enough for everybody: some houses stay cold today */
  private coldHouses(H: ReturnType<Jahreszeiten["homes"]>, need: number) {
    const s = this.s, per = need / H.length, weak = (b: (typeof H)[number]) => (b.residents ?? []).some((id) => { const a = s.agents.get(id); return !!a?.alive && (s.age(a) < 6 || s.age(a) > 65); });
    const order = this.r.shuffle([...H]); if (this.first) order.sort((a, b) => Number(weak(b)) - Number(weak(a)));
    for (const b of order) {
      if (this.fuel >= per) { this.fuel -= per; continue; }
      for (const id of b.residents ?? []) { const a = s.agents.get(id); if (!a?.alive) continue; this.icy.add(id); a.mood = Math.max(-1, a.mood - 0.05); if (this.r.chance(0.02)) s.krank.infect(a, "cold"); }
    }
    if (this.icy.size) s.story("kalte_haeuser", 12, "event", T.icy, [], 0);
  }
  /** sim.daily: only who sits in a cold house during a hard frost is at risk, above all the old and the small */
  hazard(a: Agent): number { if (!this.frost || !this.icy.has(a.info.id)) return 0; const g = this.s.age(a); return 0.0006 * this.frost.force * (g > 70 ? 5 : g < 4 ? 3 : 1); }
  cause(a: Agent): string | undefined { return this.hazard(a) > 0.001 ? T.cause : undefined; }
  /** economy.ts: how fast the crops grow */
  growth() { return this.drought ? 1 - 0.55 * this.drought.force * (this.cistern ? 0.5 : 1) * (1 - this.s.wasserbau.relief()) /* [Water works] */ : 1; }
  /** krankheit.ts: herbs on the rafters keep colds away */
  coldRisk() { return this.herbs > 5 ? 0.75 : 1; }

  /** free time in late summer and autumn: prepare */
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, doy = s.dayAbs() % DAYS_PER_YEAR, h = s.hour(); if (doy < 150 || doy >= 345 || h < 8 || h > 18 || s.age(a) < 10 || s.entw.isVisitor(a)) return false;
    const { inside, outside, home } = s.taskHelpers(a);
    if (this.fuel < this.target() && r.chance(this.frost || this.fuel < this.target() * 0.4 ? 0.3 : 0.14) && (this.s.season() !== "winter" || r.chance(0.4))) {
      const near = s.tiles.forest.filter((p) => Math.hypot(p.x - home.x, p.y - home.y) < 18); if (!near.length) return false;
      s.assign(a, outside(near, "working", r.range(50, 90), T.woodWalk, r.pick(T.woodDo), { kind: "jahr_holz", carryDo: "wood", onDone: () => { this.fuel += this.s.season() === "winter" ? JAHR.gather * 0.3 : JAHR.gather; /* little under the snow */ } })); return true;
    }
    if (doy >= 170 && doy < 265 && home.kind === "house" && this.herbs < s.living().length * 0.8 && r.chance(0.05)) { s.assign(a, inside(home, "working", r.range(40, 70), T.storeWalk, r.pick(T.storeDo), { kind: "jahr_vorrat", onDone: () => { this.herbs += JAHR.herbs; } })); return true; }
    return false;
  }
  private register() {
    const s = this.s; if (this.registered || !s.drama?.extMotions) return; this.registered = true;
    s.drama.extMotions.jahr_hilfe = { text: () => T.aid, lean: (a: Agent) => (a.beliefs.Teilen ?? 0) * 0.8 + a.info.conscience * 0.6 - 0.1, apply: (_q: unknown, pass: boolean): string => { this.first = pass; return pass ? T.aidYes : T.aidNo; } };
    s.drama.extMotions.jahr_zisterne = {
      text: () => T.cistern(JAHR.cistern, JAHR.stone), lean: (a: Agent) => (a.beliefs.Neues ?? 0) * 0.4 + (a.info.job === "farmer" ? 0.6 : 0.15) + 0.1,
      apply: (_q: unknown, pass: boolean): string => { this.asked.cistern = s.dayAbs(); if (!pass) return T.cisternNo; if (s.treasury < JAHR.cistern || !s.economy.take("stein", JAHR.stone)) return T.cisternPoor; s.treasury -= JAHR.cistern; this.cistern = true; return T.cisternYes; },
    };
  }
  notes(a: Agent): string[] { return this.icy.has(a.info.id) ? [T.note] : []; }
  view(): SeasonView { const d = this.s.dayAbs(), n = this.homes().length; return { fuel: Math.floor(this.fuel / Math.max(1, n * 0.7)), ...(this.frost ? { frost: Math.max(1, this.frost.until - d) } : {}), ...(this.drought ? { drought: Math.max(1, this.drought.until - d) } : {}), ...(this.icy.size ? { cold: this.icy.size } : {}), ...(this.cistern ? { cistern: true } : {}) }; }
}
