// Process configuration that must be known before any other server module is evaluated
// (the world language decides which text tables get picked at import time).
// Import this file first in every entry point: `import "./config.ts"`.
import { cleanStart, type Start } from "../shared/landscape.ts"; // [Beginnings]
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { DEFAULT_LANG, LANGS, isLang, type Lang } from "../shared/lang.ts";
import { PORT } from "../shared/protocol.ts"; // protocol.ts must stay free of runtime imports from shared/i18n.ts

export const ROOT = resolve(import.meta.dir, "..");
export const args = process.argv.slice(2);
const flag = (name: string) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };

export const DATA = flag("--data") ? resolve(flag("--data")!) : join(ROOT, "data");
export const SAVE = join(DATA, "world.json");
export const FRESH_FLAG = join(DATA, "FRESH"); // marker file: start a fresh village once
export const SAVES = join(DATA, "saves"); // [Saves] named saves: <name>.json + <name>.meta.json
export const NEWGAME_FILE = join(DATA, "NEWGAME.json"); // [Saves] written by the game menu: start one fresh village with this language / seed, then removed
/** [Saves] pending "new game" request from the menu (language and seed of the next fresh village) */
export let newGame: { lang?: Lang; seed?: number; start?: Start } | undefined;
if (existsSync(NEWGAME_FILE)) {
  try {
    const j = JSON.parse(readFileSync(NEWGAME_FILE, "utf8"));
    newGame = { lang: isLang(j.lang) ? j.lang : undefined, seed: Number.isSafeInteger(j.seed) ? j.seed : undefined, start: cleanStart(j.start) };
  } catch { newGame = {}; }
}
export const fresh = args.includes("--fresh") || existsSync(FRESH_FLAG) || !!newGame;
export const port = flag("--port") ? Number(flag("--port")) : (Number(process.env.PORT) || PORT);

/** parsed save file, if there is a usable one and we are not starting fresh (main.ts hands it to Sim.load) */
export let savedWorld: (Record<string, unknown> & { lang?: unknown }) | undefined;
export let saveError: unknown;
if (!fresh && existsSync(SAVE)) {
  try { savedWorld = JSON.parse(readFileSync(SAVE, "utf8")); } catch (e) { saveError = e; }
}

// Language: an existing world keeps its language (saves from before multilingual support are German);
// a new world takes --lang / THECITY_LANG, default English. A request that contradicts the saved world is ignored.
const requested = (newGame?.lang ?? flag("--lang") ?? process.env.THECITY_LANG ?? "").trim().toLowerCase();
if (requested && !isLang(requested)) console.warn(`[lang] unknown language "${requested}" (available: ${LANGS.join(", ")}), ignoring`);
let lang: Lang;
if (savedWorld) {
  lang = isLang(savedWorld.lang) ? savedWorld.lang : "de";
  if (isLang(requested) && requested !== lang) console.warn(`[lang] saved world is "${lang}", ignoring requested "${requested}" (the language of a world cannot change; start with --fresh for a new one)`);
} else lang = isLang(requested) ? requested : DEFAULT_LANG;
export const WORLD_LANG: Lang = lang;
process.env.THECITY_LANG = lang;
