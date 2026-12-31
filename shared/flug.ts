// [Flying machine] Where the plane is, the same for server and browser: only the minute it starts, how far it gets and what it flies round are sent.
export const FLUG = { /** tiles per minute */ speed: 4.6, height: 4.2, /** minutes to stand and be admired afterwards */ rest: 6, /** metres from which on it flies a whole round */ round: 600 };
export interface Flight { /** where it starts, and the tower */ x: number; y: number; cx: number; cy: number; /** metres */ m: number }
const smooth = (u: number) => { const v = Math.max(0, Math.min(1, u)); return v * v * (3 - 2 * v); };
/** straight on, away from the tower */
const hop = (f: Flight) => Math.min(12, 1.5 + f.m / 55);
/** a circle through the field and beyond the tower, which lies inside it */
function circle(f: Flight) { const dx = f.cx - f.x, dy = f.cy - f.y, d = Math.max(4, Math.hypot(dx, dy)), r = d / 2 + 2.5; return { r, x: f.x + (dx / d) * r, y: f.y + (dy / d) * r, a: Math.atan2(-dy, -dx) }; }
export function flightTime(f: Flight): number { return (f.m >= FLUG.round ? circle(f).r * 2 * Math.PI : hop(f)) / FLUG.speed; }
/** minute t after the start: place, height, direction of flight (dx, dy) and how much it leans; undefined = put away again */
export function flightAt(f: Flight, t: number): { x: number; y: number; h: number; dx: number; dy: number; lean: number; flies: boolean } | undefined {
  const T = flightTime(f); if (t < 0 || t > T + FLUG.rest) return undefined; const u = Math.min(1, t / T), flies = t < T;
  if (f.m >= FLUG.round) { const c = circle(f), a = c.a + u * Math.PI * 2; return { x: c.x + Math.cos(a) * c.r, y: c.y + Math.sin(a) * c.r, h: FLUG.height * smooth(u * 7) * smooth((1 - u) * 7), dx: -Math.sin(a), dy: Math.cos(a), lean: flies ? 0.3 * smooth(u * 9) * smooth((1 - u) * 9) : 0, flies }; }
  const dx = f.x - f.cx, dy = f.y - f.cy, d = Math.hypot(dx, dy) || 1, n = hop(f); return { x: f.x + (dx / d) * n * u, y: f.y + (dy / d) * n * u, h: Math.sin(Math.PI * u) * Math.min(2.4, 0.25 + f.m / 160), dx: dx / d, dy: dy / d, lean: flies ? Math.sin(t * 5) * 0.12 : 0, flies };
}
