// [Beginnings] What a new village can start with; shared by the generator (server), the new-game menu and the sound mix (client).
export const LANDSCAPES = ["valley", "coast", "hills", "forest"] as const;
export type Landscape = (typeof LANDSCAPES)[number];
export const STORIES = ["settlers", "traders", "pilgrims", "refugees"] as const;
export type Story = (typeof STORIES)[number];
export const START_GOALS = ["town", "crowd", "wise", "green", "friends"] as const;
export type StartGoal = (typeof START_GOALS)[number];
export interface Start { land: Landscape; story: Story; goals: StartGoal[] }
const one = <T extends string>(L: readonly T[], v: unknown, d: T): T => (L.includes(v as T) ? (v as T) : d);
/** unknown or missing values fall back to what the game always did */
export function cleanStart(v: unknown): Start {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  return { land: one(LANDSCAPES, o.land, "valley"), story: one(STORIES, o.story, "settlers"), goals: START_GOALS.filter((g) => Array.isArray(o.goals) && o.goals.includes(g)) };
}
/** x of the shore at row y on the coast; the sea lies to the west, so the map can still grow east and south */
export const shoreX = (y: number) => 4.6 + 1.3 * Math.sin(y / 6 + 0.8) + 0.8 * Math.sin(y / 2.7 + 1);
