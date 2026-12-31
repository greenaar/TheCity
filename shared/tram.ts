// [Tram] The timetable, the same for server and browser: the car runs to and fro on its line and waits at every stop, so nobody has to send its position.
export const TRAM = { speed: 3.6, dwell: 1, from: 6, to: 22 };
export interface Leg { t0: number; t1: number; a: number; b: number }
/** one full round in minutes, as a list of legs; a leg with a = b is a stop. `stops` = indices on the path, the first and the last are its ends */
export function round(stops: number[], slow = 1): Leg[] {
  const L: Leg[] = []; let t = 0; const add = (a: number, b: number) => { const d = a === b ? TRAM.dwell : Math.abs(b - a) / (TRAM.speed * slow); L.push({ t0: t, t1: t + d, a, b }); t += d; };
  for (let i = 0; i < stops.length - 1; i++) { add(stops[i]!, stops[i]!); add(stops[i]!, stops[i + 1]!); } for (let i = stops.length - 1; i > 0; i--) { add(stops[i]!, stops[i]!); add(stops[i]!, stops[i - 1]!); } return L;
}
/** the timetable begins anew at midnight, when no car runs: the browser only knows the time of day */
const ofDay = (T: number) => ((T % 1440) + 1440) % 1440;
/** where the car is at minute T: position on the path, direction (1, −1), and whether it stands */
export function tramAt(L: Leg[], T: number): { k: number; dir: 1 | -1; stands: boolean } {
  const end = L.at(-1)?.t1 ?? 1, t = ofDay(T) % end, i = L.findIndex((l) => t < l.t1), l = L[i < 0 ? L.length - 1 : i]!, next = L[(Math.max(0, i) + 1) % L.length]!, m = l.a === l.b ? next : l; return { k: l.a + (l.b - l.a) * (t - l.t0) / (l.t1 - l.t0), dir: m.b >= m.a ? 1 : -1, stands: l.a === l.b };
}
/** minutes from T until the car leaves stop `at` towards `to`, and until it stands at `to` */
export function trip(L: Leg[], T: number, at: number, to: number): { leave: number; arrive: number } | undefined {
  const end = L.at(-1)?.t1 ?? 1, t = ofDay(T) % end, dir = Math.sign(to - at), i = L.findIndex((l, k) => l.a === at && l.b === at && Math.sign(L[(k + 1) % L.length]!.b - at) === dir); if (i < 0) return undefined; let leave = L[i]!.t1 - t; if (leave < 0) leave += end; for (let k = 1; k <= L.length; k++) { const l = L[(i + k) % L.length]!; if (l.a === to && l.b === to) { let a = l.t0 - L[i]!.t1; if (a < 0) a += end; return { leave, arrive: leave + a }; } } return undefined;
}
