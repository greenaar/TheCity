// [Abandoned] Houses nobody lives in (server/leerstand.ts, class Leerstand, sim.leer).
//  • After LEER.days without anybody a house counts as abandoned (`Building.abandoned` = day since when): it decays fast,
//    the client boards it up and lets the grass grow over its flower beds.
//  • Anybody without a home may claim it in whatever state it is (wohnen.rehouse), newcomers and couples move in as into any
//    empty house, and grown-up children leave their parents for it.
//  • Whoever moves in repairs it: a renovation site whose material and work follow from the damage (wohnen.claimRepair).
import type { Building } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/leerstand.ts";

export const LEER = {
  /** days empty until a house is abandoned */
  days: 60,
  /** extra decay per day of an abandoned house (on top of houses.ts), lowest condition */
  decay: 0.004, floor: 0.06,
  /** chance per day that a grown child (from `age` on) still living with the parents claims one */
  claim: 0.03, age: 20, ageMax: 45,
};
export interface LeerSave { v: 1; since: Record<string, number>; repair: string[]; rng?: number }

export class Leerstand {
  /** house → day since it stands empty */
  since: Record<string, number> = {};
  /** claimed houses whose repair has not begun */
  private repair = new Set<string>();
  private r = new Rng(1);
  constructor(private s: Sim) {}
  reseed(at = 0) { this.r = new Rng(this.s.seed * 71 + 19 + Math.floor(at)); }
  save(): LeerSave { return { v: 1, since: this.since, repair: [...this.repair], rng: this.r.state }; }
  load(d?: LeerSave) { this.reseed(this.s.T); this.since = d?.since ?? {}; this.repair = new Set(d?.repair ?? []); if (d?.rng !== undefined) this.r = new Rng(d.rng); }

  private inhabited(b: Building) { return (b.residents ?? []).some((id) => this.s.agents.get(id)?.alive); }
  private gone(b: Building) { return !!this.s.drama.burned[b.id] || this.s.wohnen.sites.some((x) => x.id === b.id); }
  /** abandoned houses that can be claimed, the best first */
  free(): Building[] { return this.s.buildings.filter((b) => b.kind === "house" && b.abandoned !== undefined && !this.inhabited(b) && !this.gone(b)).sort((a, b) => (b.look?.condition ?? 0) - (a.look?.condition ?? 0)); }

  /** sim.moveHome: somebody moves in */
  onMove(b: Building) {
    if (b.abandoned === undefined) return;
    delete b.abandoned; delete this.since[b.id]; this.repair.add(b.id);
    this.s.outbox.push({ type: "building", building: b });
  }
  private log(b: Building, t: string) { if (b.look) b.look.log = [{ y: this.s.year(), d: this.s.time().day, t }, ...(b.look.log ?? [])].slice(0, 8); }
  private redraw = false;

  daily() {
    const s = this.s, d = s.dayAbs(); this.redraw = false;
    for (const id of this.repair) this.begin(id);
    for (const b of s.buildings) {
      if (b.kind !== "house") continue;
      if (this.inhabited(b) || this.gone(b)) { delete this.since[b.id]; continue; }
      const from = (this.since[b.id] ??= d);
      if (b.abandoned === undefined) { if (d - from >= LEER.days) this.leave(b); continue; }
      const L = b.look; if (!L || L.condition <= LEER.floor) continue;
      const old = L.condition; L.condition = Math.round(clamp(old - LEER.decay, LEER.floor, 1) * 10000) / 10000;
      if (Math.floor(L.condition * 20) !== Math.floor(old * 20)) s.outbox.push({ type: "houseLook", id: b.id, look: L });
      if (old >= 0.25 && L.condition < 0.25) s.story(`ruine:${b.id}`, 360, "misc", T.ruin(b.name), [], 0);
    }
    for (const id of Object.keys(this.since)) if (!s.bById.has(id)) delete this.since[id];
    this.grownUp();
    if (this.redraw) s.outbox.push(s.initMsg()); // grass over (or away from) the flower beds
  }
  private leave(b: Building) {
    const s = this.s; b.abandoned = s.dayAbs();
    if (b.look) { b.look.flowers = false; delete b.look.sign; delete b.look.deco; delete b.look.work; }
    this.log(b, T.logEmpty); this.redraw = true;
    s.story(`verlassen:${b.id}`, 60, "misc", T.empty(b.name), [], 0);
  }
  /** the new inhabitants have moved in: tell it and start the repair */
  private begin(id: string) {
    const s = this.s, b = s.bById.get(id); this.repair.delete(id);
    if (!b || !this.inhabited(b)) return;
    const res = s.wohnen.res(b), ad = res.filter((a) => s.age(a) >= 16), who = ad.length ? ad : res, names = who.slice(0, 2).map((a) => a.info.name).join(` ${T.and} `), multi = who.length > 1;
    const young = who.some((a) => a.info.parents.some((p) => s.agents.get(p)?.alive)), ids = who.slice(0, 2).map((a) => a.info.id);
    this.log(b, T.logClaimed(names)); this.redraw = true;
    for (const a of who) s.remember(a, T.mem(b.name));
    s.story(`zuflucht:${id}`, 30, "event", (young ? T.claimYoung : T.claimNew)(names, multi, b.name), ids, 0);
    if (!this.gone(b)) s.wohnen.claimRepair(b);
  }
  /** grown-up children who still live with their parents */
  private grownUp() {
    const s = this.s, b = this.free()[0]; if (!b) return;
    const home = (a: Agent) => a.info.parents.some((p) => { const q = s.agents.get(p); return !!q?.alive && q.info.homeId === a.info.homeId; });
    const L = s.living().filter((a) => s.age(a) >= LEER.age && s.age(a) <= LEER.ageMax && a.info.job !== "priest" && home(a) && !s.wohnen.sites.some((x) => x.family.includes(a.info.id)));
    const a = L.find(() => this.r.chance(LEER.claim)); if (!a) return;
    const sp = a.spouse ? s.agents.get(a.spouse) : undefined, from = a.info.homeId, who = [a, ...(sp?.alive && sp.info.homeId === from ? [sp] : [])], ids = who.map((x) => x.info.id);
    who.push(...s.living().filter((k) => k.info.homeId === from && s.age(k) < 18 && k.info.parents.some((p) => ids.includes(p))));
    for (const x of who) s.moveHome(x, b.id);
  }
}
