// [Animals] The player looks after the animals (server/tiere.ts, class Tiere, sim.tiere). Only while petitions are switched on (bitten.ts).
//  • Five small miracles: water in the troughs, fodder in the racks, healing a sick barn, something tasty for a dog or a cat, a full
//    clearing for the animals of the woods. No villager has to ask for them, but somebody always notices.
//  • What they do: more milk, more young, room for more animals over the winter, an end to the murrain, more game.
//  • The same miracle at the same place works again after TIERE.again days, so that nobody can fill the barns by clicking.
import type { AnimalCare, AnimalView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/tiere.ts";

export const CARES = ["water", "fodder", "heal", "treat", "wild"] as const satisfies readonly AnimalCare[];
export const TIERE = { again: 12, water: 30, fodder: 90, safe: 60, milk: 1.25, young: 1.5, cows: 2, sheep: 4, game: 0.12 };
/** day of the last time, by "act:place" */
export interface TiereSave { v: 1; last: Record<string, number>; n: number }
export class Tiere {
  last: Record<string, number> = {}; n = 0; private r = new Rng(1);
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 277 + 17 + Math.floor(this.s.T)); }
  save(): TiereSave { return { v: 1, last: this.last, n: this.n }; }
  load(d?: TiereSave) { this.last = d?.last ?? {}; this.n = d?.n ?? 0; this.reseed(); }
  private since(act: AnimalCare, at = "") { return this.s.dayAbs() - (this.last[`${act}:${at}`] ?? -9999); }
  // ---- what herde.ts asks
  milk(farm: string) { return this.since("water", farm) < TIERE.water ? TIERE.milk : 1; }
  young(farm: string) { return this.since("water", farm) < TIERE.water || this.since("fodder", farm) < TIERE.fodder ? TIERE.young : 1; }
  room(farm: string) { return this.since("fodder", farm) < TIERE.fodder ? { cows: TIERE.cows, sheep: TIERE.sheep } : { cows: 0, sheep: 0 }; }
  safe(farm: string) { return this.since("heal", farm) < TIERE.safe; }

  /** what the player does; false = petitions are off, unknown place, or done there only just now */
  care(act: AnimalCare, at?: string): boolean {
    const s = this.s; if (!s.bitten.on || !CARES.includes(act)) return false;
    const farm = act === "water" || act === "fodder" || act === "heal" ? s.buildings.find((b) => b.id === at && b.kind === "farm" && b.construction === undefined) : undefined;
    if (!farm && act !== "treat" && act !== "wild") return false; const key = farm?.id ?? ""; if (this.since(act, key) < TIERE.again) return false;
    const f = farm ? s.herde.flock(farm.id) : undefined, was = !!f?.ill; if (f && act === "heal") delete f.ill;
    if (act === "wild") { const R = s.wild.room(); s.wild.plenty(); for (const k of ["deer", "hare"] as const) s.wild.n[k] = Math.max(s.wild.n[k], Math.min(R[k], s.wild.n[k] + R[k] * TIERE.game)); }
    this.last[`${act}:${key}`] = s.dayAbs(); this.n++;
    const who = this.witness(act, farm); s.bitten.trust = clamp(s.bitten.trust + 0.01);
    if (who) { s.life.addJoy(who, 0.05); s.setEmotion(who, "joy", 0.7); who.beliefs.Glaube = clamp((who.beliefs.Glaube ?? 0) + 0.05, -1, 1); s.remember(who, T.mem[act]); }
    s.addChron("event", T.text[act](who?.info.name ?? T.somebody, farm?.name ?? "", was), who ? [who.info.id] : [], 0); if (farm) s.outbox.push({ type: "heart", building: farm.id }); return true;
  }
  private witness(act: AnimalCare, farm?: { id: string }): Agent | undefined {
    const s = this.s, L = s.living().filter((a) => s.age(a) >= 6 && !a.inside?.startsWith("@") && !s.entw.isVisitor(a)), jobs = act === "wild" ? ["hunter", "forester", "woodcutter"] : act === "treat" ? ["child", "elder"] : ["shepherd", "farmer"];
    const at = farm ? L.filter((a) => a.workId === farm.id) : [], J = at.length ? at : L.filter((a) => jobs.includes(a.info.job)); return (J.length ? J : L).length ? this.r.pick(J.length ? J : L) : undefined;
  }
  /** only while petitions are on: days until each miracle works again, by place ("" = no place) */
  view(): AnimalView | undefined {
    if (!this.s.bitten.on) return undefined; const wait: AnimalView["wait"] = {}; for (const k of Object.keys(this.last)) { const i = k.indexOf(":"), n = TIERE.again - this.since(k.slice(0, i) as AnimalCare, k.slice(i + 1)); if (n > 0) wait[k] = n; }
    return { wait, ill: Object.entries(this.s.herde.of).filter(([, f]) => f.ill).map(([id]) => id), n: this.n };
  }
}
