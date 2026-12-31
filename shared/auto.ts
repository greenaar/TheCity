// [Motor car] Where the car is on its outing, the same for server and browser: only the route and the minute it leaves are sent.
export const CAR = { speed: 2.6, /** with somebody walking ahead with a flag */ slow: 1.1, rest: 25 };
/** tiles along the route at minute t of the outing, and whether it is on the way back; undefined = it is over */
export function carAt(n: number, t: number, flag: boolean): { k: number; back: boolean; stands: boolean } | undefined {
  const v = flag ? CAR.slow : CAR.speed, go = (n - 1) / v; if (t < 0 || n < 2) return undefined; if (t < go) return { k: t * v, back: false, stands: false }; if (t < go + CAR.rest) return { k: n - 1, back: false, stands: true }; if (t < go * 2 + CAR.rest) return { k: Math.max(0, n - 1 - (t - go - CAR.rest) * v), back: true, stands: false }; return undefined;
}
export const outing = (n: number, flag: boolean) => (n - 1) / (flag ? CAR.slow : CAR.speed) * 2 + CAR.rest;
