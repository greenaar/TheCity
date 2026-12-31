// The line of the river, the same for the server (world.ts, wachstum.ts, fluss.ts) and the boats in the client.
/** x position of the river centre line at row y */
export function riverX(y: number) {
  return 45 + 3 * Math.sin(y / 6.5) + 1.5 * Math.sin(y / 2.9 + 1);
}
/** the same on a map that has grown to the north and west */
export const riverAt = (m: { ox?: number; oy?: number }, y: number) => riverX(y - (m.oy ?? 0)) + (m.ox ?? 0);
/** client: the map that is on screen */
export const here: { ox?: number; oy?: number } = {};
