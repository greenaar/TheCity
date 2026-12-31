// [Coast] The sea, the same for server and client: 0 = low water, 1 = high water, twice a day and 50 minutes later every day. Every 15 days, at new and full moon, it goes
// further both ways. One smooth curve, without a jump at midnight.
export const springDay = (day: number) => day % 15 < 2;
export function tideAt(minutes: number): number {
  const moon = Math.max(0, Math.cos((minutes / 1440 - 1) / 15 * 2 * Math.PI)); return 0.5 - 0.5 * Math.cos(minutes * (1390 / 1440) / 1440 * 4 * Math.PI) * (0.7 + 0.3 * moon * moon);
}
