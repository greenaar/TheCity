// [Weather] Rain, snow, hail and strong wind to look at. A setting of this browser (game menu → Settings), off by default: while it is
// off, nothing of it is computed or drawn, not even the rain of a storm. The weather follows from the day alone, so everybody
// who has it switched on sees the same. It is only a picture: damage by storms comes from the server (gate "storm" in reife.ts).
import type { Season } from "../shared/protocol.ts";
import { spell } from "../shared/wetter.ts";
export { spell, type WeatherKind } from "../shared/wetter.ts";

export interface Weather { rain: number; snow: number; hail: number; wind: number }
export const CALM: Readonly<Weather> = { rain: 0, snow: 0, hail: 0, wind: 0 };
const KEY = "thecity.weather";
let on: boolean | undefined;
export function weatherOn(): boolean { if (on === undefined) { try { on = localStorage.getItem(KEY) === "1"; } catch { on = false; } } return on; }
export function setWeather(v: boolean) { on = v; try { localStorage.setItem(KEY, v ? "1" : "0"); } catch { /* private window */ } }

const step = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** `day` counts on over the years; `storm` = a storm of the server */
export function weatherAt(day: number, minute: number, season: Season, storm = false): Weather {
  const w: Weather = { ...CALM }, s = spell(day, minute < 720 ? 0 : 1, season);
  if (s) { const soft = s.kind === "hail" ? 5 : 25, k = step(s.from, s.from + soft, minute) * (1 - step(s.until - soft, s.until, minute)) * s.force; if (s.kind === "rain") { w.rain = k; w.wind = k * 0.25; } else if (s.kind === "snow") w.snow = k; else if (s.kind === "hail") { w.hail = k; w.rain = k * 0.4; w.wind = k * 0.4; } else if (s.kind === "gale") w.wind = k; else { w.snow = k; w.wind = k; } }
  if (storm) { w.wind = 1; if (season === "winter") w.snow = 1; else { w.rain = 1; if (season === "summer") w.hail = Math.max(w.hail, 0.35); } }
  return w;
}
