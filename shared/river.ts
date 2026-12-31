// The line of the river, the same for the server (world.ts, wachstum.ts, fluss.ts) and the boats in the client.
/** x position of the river centre line at row y */
export function riverX(y: number) {
  return 45 + 3 * Math.sin(y / 6.5) + 1.5 * Math.sin(y / 2.9 + 1);
}
