// [Weather] Which spell of weather a day brings: it follows from the day alone, so the picture in the browser (client/wetter.ts) and the
// forecasts of the weather house (server/wetterwarte.ts) mean the same rain.
import type { Season } from "./protocol.ts";

export type WeatherKind = "rain" | "snow" | "hail" | "gale" | "blizzard";

/** chance of a spell per half day, and what it is */
const ODDS: Record<Season, { p: number; kinds: [WeatherKind, number][] }> = {
  spring: { p: 0.3, kinds: [["rain", 0.74], ["hail", 0.09], ["gale", 0.17]] }, summer: { p: 0.19, kinds: [["rain", 0.68], ["hail", 0.17], ["gale", 0.15]] },
  autumn: { p: 0.38, kinds: [["rain", 0.66], ["hail", 0.03], ["gale", 0.31]] }, winter: { p: 0.36, kinds: [["snow", 0.76], ["gale", 0.12], ["blizzard", 0.12]] },
};
const hash = (n: number) => { const s = Math.sin(n * 78.233 + 11.71) * 43758.5453; return s - Math.floor(s); };
/** the spell of one half of a day: kind, from, until (minutes of the day; hail is short) */
export function spell(day: number, half: 0 | 1, season: Season): { kind: WeatherKind; from: number; until: number; force: number } | undefined {
  const n = day * 2 + half, o = ODDS[season]; if (hash(n) >= o.p) return undefined; let x = hash(n + 0.37), kind = o.kinds[0]![0]; for (const [k, w] of o.kinds) { kind = k; if ((x -= w) < 0) break; }
  const long = kind === "hail" ? 25 + hash(n + 0.61) * 35 : 150 + hash(n + 0.61) * 400, from = half * 720 + hash(n + 0.83) * Math.max(0, 720 - long); return { kind, from, until: from + long, force: 0.55 + hash(n + 0.19) * 0.45 };
}
