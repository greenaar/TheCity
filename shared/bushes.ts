// [Bushes] What a bush is, when it flowers and when it bears; shared by the village that picks (server/straucher.ts) and the picture (client/three/strauch3d.ts).
import { landOfTile, type Landscape } from "./landscape.ts";
import type { Prop, WorldMap } from "./protocol.ts";
/** berries = food, healing bushes = medicine, leafy bushes = animal feed, willow and broom = material */
export const BUSHES = ["berry", "herb", "leaf", "rod"] as const;
export type BushKind = (typeof BUSHES)[number];
/** days of the year: in flower, ready to be picked */
export const BUSH: Record<BushKind, { bloom: readonly [number, number]; ripe: readonly [number, number] }> = {
  berry: { bloom: [22, 62], ripe: [96, 186] }, herb: { bloom: [48, 130], ripe: [62, 178] }, leaf: { bloom: [8, 30], ripe: [42, 176] }, rod: { bloom: [2, 58], ripe: [12, 122] },
};
/** what grows where, in percent: berries, healing bushes, leafy bushes; the rest is willow and broom */
export const MIX: Record<Landscape, readonly [number, number, number]> = { valley: [40, 20, 25], coast: [30, 25, 10], mountains: [40, 35, 10], forest: [50, 20, 20], plains: [20, 25, 40], desert: [15, 35, 15] };
/** the variation of a bush never changes, so it is the same bush wherever the map moves it */
export function bushKind(p: Prop, land: Landscape): BushKind { const q = (Math.round(p.v * 1000) * 37) % 100, M = MIX[land]; return q < M[0] ? "berry" : q < M[0] + M[1] ? "herb" : q < M[0] + M[1] + M[2] ? "leaf" : "rod"; }
export const bushTile = (m: WorldMap, p: Prop) => Math.floor(p.y) * m.width + Math.floor(p.x);
export const kindOf = (m: WorldMap, p: Prop) => bushKind(p, landOfTile(m, bushTile(m, p)));
export const within = (r: readonly [number, number], doy: number) => doy >= r[0] && doy < r[1];
