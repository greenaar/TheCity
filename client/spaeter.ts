// [Smaller download] Parts of the program that are fetched after the start. A part can be missing: the network failed, or the game was updated after this
// page was opened and the part has another name now. So it is tried again a few times, and then the page is loaded anew, but only once.
const KEEP = "thecity.parts", wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function late<T>(get: () => Promise<T>): Promise<T | undefined> {
  for (const ms of [0, 1500, 5000]) { if (ms) await wait(ms); try { const m = await get(); try { sessionStorage.removeItem(KEEP); } catch { /* private window */ } return m; } catch (e) { console.warn("part of the program missing", e); } }
  try { if (!sessionStorage.getItem(KEEP)) { sessionStorage.setItem(KEEP, "1"); location.reload(); } } catch { /* the village works without it */ }
  return undefined;
}
/** what the village has earned over the years, see three/szenen.ts */
export const scenes = () => late(() => import("./three/szenen.ts"));
/** the tab "Land" of the overview */
export const land = () => late(() => import("./land.ts"));
/** the models of the buildings a young village does not have yet */
export const models = () => late(() => import("./three/models/entw.ts"));
/** what only a grown town has: railway, tram, fountain … and their buildings */
export const town = () => late(() => import("./three/stadt.ts"));
