// [Sound] How loud every sound of the village is (pure, no browser: tools/sound-check.ts). klang.ts plays it.
import type { Season } from "../shared/protocol.ts";

export type Layer = "wind" | "rain" | "river" | "birds" | "crickets" | "mill" | "smithy" | "inn" | "stage" | "crowd" | "band";
export interface Ear {
  /** distance of the camera to the point it looks at */ dist: number;
  minute: number; season: Season; rain: boolean; snow: boolean; /** [Weather] 0..1 strong wind */ gale?: number;
  /** tiles from that point to the nearest source; undefined = there is none, or it is silent now */
  river?: number; mill?: number; smithy?: number; inn?: number; stage?: number; /** [Band] where they are playing */ band?: number; forest?: number;
  /** people awake outdoors near that point, guests at the inn */ people: number; guests: number;
}
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
/** 1 when zoomed right in, 0.15 from high above */
export const closeness = (dist: number) => clamp(1.15 - Math.log2(Math.max(4, dist) / 4) / 4, 0.12, 1);
/** 1 next to the source, 0 from `range` tiles on */
const near = (d: number | undefined, range: number) => (d === undefined ? 0 : clamp(1 - d / range) ** 1.6);
const rise = (h: number, a: number, b: number) => clamp((h - a) / (b - a));

export function mix(e: Ear): Record<Layer, number> {
  const h = e.minute / 60, z = closeness(e.dist), day = rise(h, 5, 6.5) * (1 - rise(h, 19.5, 21)), dawn = rise(h, 4.5, 5.5) * (1 - rise(h, 8, 9.5)), night = 1 - rise(h, 4.5, 5.5) * (1 - rise(h, 20.5, 22)), quiet = e.rain ? 0.15 : 1;
  const song = { spring: 1, summer: 0.75, autumn: 0.35, winter: 0.12 }[e.season];
  return {
    wind: 0.1 + (1 - z) * 0.3 + (e.season === "winter" ? 0.1 : 0) + (e.rain ? 0.15 : 0) + (e.gale ?? 0) * 0.35,
    rain: e.rain && !e.snow ? 0.3 + z * 0.35 : 0,
    river: near(e.river, 12) * z * 0.5,
    birds: song * (day * 0.5 + dawn * 0.5) * (0.35 + 0.65 * near(e.forest, 14)) * (0.35 + 0.65 * z) * quiet,
    crickets: e.season === "summer" ? night * z * 0.4 * quiet : 0,
    mill: near(e.mill, 13) * z * 0.6,
    smithy: near(e.smithy, 18) * z * 0.7,
    inn: near(e.inn, 13) * z * clamp(e.guests / 10) * rise(h, 16, 18),
    stage: near(e.stage, 18) * z * 0.8,
    band: near(e.band, 20) * z * 0.9,
    crowd: clamp(e.people / 25) * z * day * 0.35,
  };
}
/** strokes of the church bell when the clock moves from one minute to the next: the hour by day; only morning, noon and evening when time runs fast */
export function strokes(from: number, to: number, perHour: number): number {
  const a = Math.floor(from / 60), b = Math.floor(to / 60); if (a === b || to < from || to - from > 60) return 0;
  if (b < 6 || b > 21) return 0;
  if (perHour >= 14) return ((b + 11) % 12) + 1; // seconds per hour of the village: enough time to count them
  return b === 6 || b === 12 || b === 18 ? 3 : 0;
}
