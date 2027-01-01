// [Village check] What an operator wants to know about the live village (server/lage.ts, GET /check, also printed after a deploy):
// work that stands still, empty stores, trades without people, quarrels, trouble with the AI. Read-only and in English, like the logs.
import { MINUTES_PER_DAY, DAYS_PER_YEAR } from "../shared/protocol.ts";
import type { Sim } from "./sim.ts";

export const LAGE = { stalled: 10, quarrels: 25, span: 20, trade: 0.5, farmers: 1.5, sad: -0.15, failed: 0.1, asked: 50 };
export interface Lage { ok: boolean; facts: string[]; notes: string[] }
export function lage(s: Sim): Lage {
  const d = s.dayAbs(), L = s.living(), P = Math.max(1, L.length), e = s.economy, notes: string[] = [], n0 = (x: number) => Math.round(x).toLocaleString("en-GB"), { want, have } = e.demandTable(), age = (y: number, day: number) => d - ((y - 1) * DAYS_PER_YEAR + day - 1);
  // building work that waits
  for (const p of s.entw.projects) { const miss = Object.entries(p.miss).filter(([, n]) => n >= 1), days = d - p.started; if (miss.length) notes.push(`"${p.id}" waits for ${miss.map(([g, n]) => `${n0(n)} ${g}`).join(", ")} (${days} days since the start)`); else if (days > LAGE.stalled * 6) notes.push(`"${p.id}" has been under construction for ${days} days`); }
  // stores
  const days = s.food / P / 1.6, spare = e.spareFood(); if (days < 14) notes.push(`food for ${n0(days)} days only`); else if (days < e.toHarvest() * 0.8) notes.push(`food may run out before the next harvest (${n0(days)} days in store, ${e.toHarvest()} to go)`);
  const empty = (["mehl", "brot", "holz", "bretter", "werkzeug"] as const).filter((g) => e.g[g] < 1); if (empty.length) notes.push(`nothing left of: ${empty.join(", ")}`);
  // trades
  const jobs = Object.keys(want) as (keyof typeof want)[], short = jobs.filter((j) => (want[j] ?? 0) >= 1 && (have[j] ?? 0) <= (want[j] ?? 0) * LAGE.trade); if (short.length) notes.push(`trades short of people: ${short.map((j) => `${j} ${have[j] ?? 0} of ${want[j]}`).join(", ")}`);
  if ((have.farmer ?? 0) > (want.farmer ?? 0) * LAGE.farmers) notes.push(`${n0(have.farmer!)} farmers, ${want.farmer} are needed`);
  // peace and mood
  const quarrels = s.chronicle.filter((c) => c.kind === "conflict" && age(c.year, c.day) < LAGE.span).length; if (quarrels > LAGE.quarrels) notes.push(`${quarrels} quarrels in the chronicle in the last ${LAGE.span} days`);
  const mood = L.reduce((n, a) => n + a.mood, 0) / P; if (mood < LAGE.sad) notes.push(`the mood is low (${mood.toFixed(2)})`);
  const dead = [...s.agents.values()].filter((a) => !a.alive && a.deathAbs !== undefined && d - a.deathAbs / MINUTES_PER_DAY < LAGE.span).length; if (dead > Math.max(3, P * 0.05)) notes.push(`${dead} deaths in the last ${LAGE.span} days`);
  // AI
  const c = s.ai?.status().decisions; if (c && !c.jeffUp && c.backend === "jeff") notes.push("the decision model does not answer; rules decide"); 
  const facts = [`day ${d}, ${P} people, ${s.births} births, ${s.deaths} deaths, mood ${mood.toFixed(2)}`, `food for ${n0(days)} days, ${spare >= 0 ? `${n0(spare)} rations more than needed` : `${n0(-spare)} rations short of a full reserve`} until the next harvest`, `treasury ${n0(s.treasury)}, wood ${n0(e.g.holz)}, planks ${n0(e.g.bretter)}, stone ${n0(e.g.stein)}, iron ${n0(e.g.eisen)}, tools ${n0(e.g.werkzeug)}`, `${s.entw.projects.length} council projects under way, ${Object.values(s.entw.built).filter((n) => n > 0).length} finished, ${s.discovered.length} laws, ${quarrels} quarrels in ${LAGE.span} days`];
  return { ok: !notes.length, facts, notes };
}
export const lageText = (l: Lage) => [...l.facts.map((x) => `  ${x}`), ...(l.notes.length ? l.notes.map((x) => `  ! ${x}`) : ["  nothing to worry about"])].join("\n") + "\n";
