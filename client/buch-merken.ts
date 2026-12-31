// [Book] What the browser remembers for the village book (client/buch.ts): the people you follow and when you were last here.
export type Kept = { id: string; name: string };
/** village days away before the summary opens by itself; how far back "lately" goes */
export const AWAY = 3, LATELY = 14, DAY = 1440;
/** a list of people from the browser's store; anything unreadable counts as empty */
export function parseWatch(raw: string | null): Kept[] { try { const v = JSON.parse(raw ?? "[]") as unknown; return Array.isArray(v) ? v.filter((x): x is Kept => !!x && typeof (x as Kept).id === "string" && typeof (x as Kept).name === "string").slice(0, 20) : []; } catch { return []; } }
/** minutes to ask for: since the last visit, or lately when that was not long ago or belongs to another village */
export function sinceWhen(seen: number, now: number): { since: number; away: boolean } { return seen > 0 && (now - seen) / DAY >= AWAY ? { since: seen, away: true } : { since: Math.max(0, now - LATELY * DAY), away: false }; }
