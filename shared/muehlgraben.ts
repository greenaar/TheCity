// [Mill race] Where the water wheel of a mill sits. The same for the server, which leads the water there (server/muehlgraben.ts), and the client, which draws it.
import type { Building } from "./protocol.ts";

/** distance of the wheel from the middle of the building, along its own right-hand side (client/three/models: mill, wassermuehle, saegewerk) */
const SIDE: Partial<Record<Building["kind"], (w: number) => number>> = {
  mill: (w) => -0.25 + (w - 0.95) / 2 + 0.14,
  wassermuehle: (w) => -0.22 + (w - 0.75) / 2 + 0.16,
  saegewerk: (w) => -w / 2 + w * 0.66 + 0.34,
};
/** the wheel turns in a channel that runs along z (`up`) or along x, at `line`, from one side of the building to the other */
export interface Wheel { up: boolean; line: number; a: [number, number]; b: [number, number] }

export function wheelOf(b: Building): Wheel | undefined {
  const side = SIDE[b.kind]; if (!side || b.construction !== undefined || b.kind === "saegewerk" && (b.ausbau ?? 1) < 2) return undefined;
  const up = b.door.y >= b.y + b.h || b.door.y < b.y, flip = up ? b.door.y < b.y : b.door.x >= b.x + b.w; // which way its right-hand side looks
  const off = side(up ? b.w : b.h) * (flip ? -1 : 1);
  if (up) { const line = b.x + b.w / 2 + off, x = Math.floor(line); return { up, line, a: [x, b.y - 1], b: [x, b.y + b.h] }; }
  const line = b.y + b.h / 2 + off, y = Math.floor(line); return { up, line, a: [b.x - 1, y], b: [b.x + b.w, y] };
}
