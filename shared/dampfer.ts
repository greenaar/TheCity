// [Paddle steamer] Where the steamer is, the same for server/raddampfer.ts and the scene in the client.
/** the row after a share `k` (0..1) of the trip: from the landing `y` down to `y1`, up to `y0` and home; `dir` = 1 downstream (rows grow) */
export function steamerAt(y: number, y0: number, y1: number, k: number): { y: number; dir: 1 | -1 } {
  const a = y1 - y, b = y1 - y0, d = Math.max(0, Math.min(1, k)) * 2 * b; return d < a ? { y: y + d, dir: 1 } : d < a + b ? { y: y1 - (d - a), dir: -1 } : { y: y0 + (d - a - b), dir: 1 };
}
