// [Birds] Flocks that cross the valley at dawn and dusk (animals.ts draws them). A flight has a start, a line over the land and a speed of its own.
// It used to be placed by the village clock around the camera, so it jumped with every update of the clock and slid along whenever the view moved.
export interface Flight { x: number; z: number; dir: 1 | -1; s: number }
export const ZUG = { /** tiles per second */ speed: 3.2, /** tiles before and after the middle */ reach: 58, /** seconds between two flights */ rest: [22, 60] as const, /** a new flight waits for at most this step */ step: 0.1 };
/** between 5:30 and 8:00 and between 17:30 and 19:30 */
export const migrating = (minute: number) => (minute > 330 && minute < 480) || (minute > 1050 && minute < 1170);
export class Vogelzug {
  flight?: Flight; private wait = 2;
  constructor(private r: () => number = Math.random) {}
  /** `at` is only asked when a flight begins; whoever is in the air flies on to the end, whatever the clock and the camera do */
  update(dt: number, minute: number, winter: boolean, at: { x: number; z: number }): Flight | undefined {
    dt = Math.min(dt, ZUG.step); const f = this.flight;
    if (f) { f.s += dt * ZUG.speed; if (f.s > ZUG.reach) { this.flight = undefined; this.wait = ZUG.rest[0] + this.r() * (ZUG.rest[1] - ZUG.rest[0]); } }
    else if (!winter && migrating(minute) && (this.wait -= dt) <= 0) this.flight = { x: at.x, z: at.z, dir: minute < 720 ? 1 : -1, s: -ZUG.reach };
    return this.flight;
  }
}
/** where bird i of a flight is: a loose V behind its leader; out: x, height above the flock's height, z, yaw, size */
export function place(f: Flight, i: number, t: number): [number, number, number, number, number] {
  const row = Math.floor((i + 1) / 2), side = i % 2 ? 1 : -1, along = (f.s - row * 0.7) * f.dir, lat = side * row * 0.6 + Math.sin(t * 0.7 + i) * 0.15, edge = Math.max(0, Math.min(1, (ZUG.reach - Math.abs(f.s)) / 5));
  return [f.x + along * 0.8 + lat * 0.6, Math.sin(t * 0.9 + i * 0.7) * 0.25 + row * 0.05, f.z - along * 0.6 + lat * 0.8, Math.atan2(0.8 * f.dir, -0.6 * f.dir), edge];
}
