// [Saves] named save games: data/saves/<name>.json (a copy of the world file) + <name>.meta.json (what the menu lists).
// Loading and starting a new village work by restarting the process: the language of a world is fixed when the
// text tables are imported, so the next process start (see server/config.ts) picks the world and its language.
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { join } from "node:path";
import { SAVES, SAVE, NEWGAME_FILE } from "./config.ts";
import type { Start } from "../shared/landscape.ts"; // [Beginnings]
import { isLang, type Lang } from "../shared/lang.ts";
import type { GameOpError, SaveMeta } from "../shared/protocol.ts";

const SEASONS = ["spring", "summer", "autumn", "winter"];

/** letters, digits, space, _ . - ; must start with a letter or digit (no path tricks, no hidden files) */
export const validName = (n: unknown): n is string => typeof n === "string" && n.length <= 40 && n === n.trim() && /^[\p{L}\p{N}][\p{L}\p{N} _.\-]*$/u.test(n);

const stateFile = (name: string) => join(SAVES, name + ".json");
const metaFile = (name: string) => join(SAVES, name + ".meta.json");

function writeAtomic(file: string, data: string | Uint8Array) {
  const tmp = file + ".tmp";
  writeFileSync(tmp, data);
  renameSync(tmp, file);
}

export function writeSave(meta: SaveMeta, state: unknown): GameOpError | undefined {
  if (!validName(meta.name) || /\.meta$/i.test(meta.name)) return "name"; // "x.meta" would overwrite the meta file of "x"
  try {
    mkdirSync(SAVES, { recursive: true });
    writeAtomic(stateFile(meta.name), JSON.stringify(state));
    writeAtomic(metaFile(meta.name), JSON.stringify(meta));
  } catch (e) { console.error("[saves] writing failed:", e); return "io"; }
  return undefined;
}

export function deleteSave(name: string): GameOpError | undefined {
  if (!validName(name)) return "name";
  if (!existsSync(stateFile(name))) return "missing";
  try { unlinkSync(stateFile(name)); if (existsSync(metaFile(name))) unlinkSync(metaFile(name)); } catch (e) { console.error("[saves] delete failed:", e); return "io"; }
  return undefined;
}

export function listSaves(): SaveMeta[] {
  let files: string[];
  try { files = readdirSync(SAVES); } catch { return []; }
  const out: SaveMeta[] = [];
  for (const f of files) {
    if (!f.endsWith(".meta.json")) continue;
    const name = f.slice(0, -".meta.json".length);
    if (!validName(name) || !existsSync(stateFile(name))) continue;
    try {
      const m = JSON.parse(readFileSync(join(SAVES, f), "utf8"));
      if (!isLang(m.lang) || !SEASONS.includes(m.season)) continue;
      out.push({ name, savedAt: Number(m.savedAt) || 0, lang: m.lang, seed: Number(m.seed) || 0, year: Number(m.year) || 0, day: Number(m.day) || 1, season: m.season, population: Number(m.population) || 0 });
    } catch { /* unreadable meta: not listed */ }
  }
  return out.sort((a, b) => b.savedAt - a.savedAt);
}

/** copy a named save over the active world file; the next process start loads it. Returns the save's language. */
export function activateSave(name: string): { lang: Lang } | { error: GameOpError } {
  if (!validName(name)) return { error: "name" };
  let raw: Uint8Array, lang: unknown;
  try {
    raw = readFileSync(stateFile(name));
    const j = JSON.parse(new TextDecoder().decode(raw));
    if (!j || typeof j !== "object" || !Array.isArray(j.agents)) return { error: "io" };
    lang = j.lang;
  } catch (e) { return { error: existsSync(stateFile(name)) ? "io" : "missing" }; }
  try { writeAtomic(SAVE, raw); if (existsSync(NEWGAME_FILE)) unlinkSync(NEWGAME_FILE); } catch (e) { console.error("[saves] activate failed:", e); return { error: "io" }; }
  return { lang: isLang(lang) ? lang : "de" }; // saves from before multilingual support are German
}

/** ask the next process start for a fresh village in `lang` with `seed` */
export function requestNewGame(lang: Lang, seed: number, start?: Start): GameOpError | undefined {
  try { mkdirSync(SAVES, { recursive: true }); writeAtomic(NEWGAME_FILE, JSON.stringify({ lang, seed, start })); } catch (e) { console.error("[saves] new game failed:", e); return "io"; }
  return undefined;
}

/**
 * Start the next process: in a container (restart policy) just exit, otherwise spawn this very command line again
 * (detached, without --fresh: that would throw away the world just chosen) and exit. THECITY_LANG is set to the target world's language so config.ts has nothing to complain about.
 */
export function restartProcess(lang: Lang) {
  if (existsSync("/.dockerenv") || process.env.THECITY_NO_RESPAWN === "1") { console.log("[saves] exiting for restart (supervisor brings it back)"); process.exit(0); }
  const child = spawn(process.execPath, process.argv.slice(1).filter((x) => x !== "--fresh"), { detached: true, stdio: "inherit", env: { ...process.env, THECITY_LANG: lang } });
  child.unref();
  console.log("[saves] restarting");
  process.exit(0);
}
