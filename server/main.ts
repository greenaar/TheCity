// TheCity server: serves the client and runs the simulation, streaming it over WebSocket.
// Run:  bun run server/main.ts [--fresh] [--port N] [--data DIR] [--lang en|de|pl] [--no-ai]
// Language: chosen once when a world is created (--lang / THECITY_LANG, default en), stored in the save,
//     fixed afterwards. See server/config.ts.
// AI: --no-ai / THECITY_AI=0 disables all. Each *_URL: unset = local default below,
//     explicitly empty (e.g. Compose default) = that backend disabled, "off" (dialogue only)
//     = disabled. If all three URLs are empty, no AIBrain is created at all.
import { Slim } from "../shared/takt.ts";
import { Patcher } from "../shared/karte.ts"; // [Small updates]
import { ROOT, args, DATA, SAVE, FRESH_FLAG, port, savedWorld, saveError, WORLD_LANG, newGame, NEWGAME_FILE } from "./config.ts"; // must stay the first import: it fixes the world language
import { bundle, type Part } from "./buendel.ts"; // [Smaller download]
import { lage, lageText } from "./lage.ts"; // [Village check]
import { isEntwKind, isTown } from "../client/three/models/arten.ts";
import { copyFileSync, mkdirSync, existsSync, readFileSync, writeFileSync, renameSync, unlinkSync, statSync, readdirSync } from "node:fs";
import { createHash, timingSafeEqual } from "node:crypto"; // [password hardening]
import { promisify } from "node:util";
import { brotliCompress, constants as zc, gzipSync } from "node:zlib";
import { isIP } from "node:net";
import { join, normalize, resolve } from "node:path";
import {
  WS_PATH, TICKS_PER_SECOND, REAL_SECONDS_PER_VILLAGE_MINUTE,
  type ClientMsg, type GodEvent, type ServerMsg, type SaveMeta, type GameOpError,
} from "../shared/protocol.ts";
import { isLang, type Lang } from "../shared/lang.ts";
import { Sim, type SaveState } from "./sim.ts";
import { activateSave, deleteSave, listSaves, requestNewGame, restartProcess, validName, writeSave } from "./saves.ts"; // [Saves]
import { AIBrain } from "./ai/brain.ts";
import { cleanStart } from "../shared/landscape.ts"; // [Beginnings]
import { DRAMA_GODS } from "./drama.ts";
import { FIG_GODS } from "./figures.ts"; // [Figures]
import { SEELEN_GODS } from "./seelen.ts"; // [Angel/Demon]
import { WESEN_GODS } from "./wesen.ts"; // [Being]
import { GILDEN_GODS } from "./gilden.ts"; // [Guilds]
import { ENTW_GODS } from "./entwicklung.ts"; // [Development]
import { GELD_GODS } from "./geld.ts"; // [Money]
import { listReports, readReport, toMarkdown } from "./monatsbericht.ts"; // [Monthly report]
import { CAPTURE, getLlmDebug, setLlmDebug } from "./ai/llm.ts"; // [LLM capture] [LLM debug]

const CLIENT = join(ROOT, "client");

// ---------------------------------------------------------------- simulation
let sim = newGame?.seed !== undefined ? new Sim(newGame.seed) : new Sim(); // [Saves] seed chosen in the game menu
/** an unreadable save is set aside before a new village may overwrite world.json; without that copy we refuse to start */
function setAsideSave() {
  const backup = join(DATA, `world.unreadable-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
  try { copyFileSync(SAVE, backup); } catch (e) {
    console.error(`[sim] Could not back up the unreadable save to ${backup}, not starting (it would be overwritten):`, e);
    process.exit(1);
  }
  console.error(`[sim] The unreadable save was kept as ${backup}`);
}
if (savedWorld) {
  try {
    sim.load(savedWorld as unknown as SaveState);
    console.log(`[sim] Save loaded (language ${WORLD_LANG}): year ${sim.time().year}, day ${sim.time().day}, ${sim.living().length} inhabitants`);
  } catch (e) {
    console.error("[sim] Save is corrupt, starting a new village:", e);
    setAsideSave();
    sim = new Sim(); // the failed load may have left this one half filled
    sim.initFresh();
  }
} else {
  if (newGame?.start) sim.anfang.start = newGame.start; // [Beginnings]
  if (saveError) { console.error("[sim] Save is corrupt, starting a new village:", saveError); setAsideSave(); }
  sim.initFresh();
  console.log(`[sim] New village (language ${WORLD_LANG}) with ${sim.living().length} inhabitants`);
  if (existsSync(FRESH_FLAG)) { try { unlinkSync(FRESH_FLAG); } catch {} } // [Restart]
  if (existsSync(NEWGAME_FILE)) { try { unlinkSync(NEWGAME_FILE); } catch {} } // [Saves]
}
sim.outbox.length = 0; // init carries everything so far

// ---------------------------------------------------------------- AI (JEV decisions + LLM dialogue)
// Unset *_URL → local default (existing host setup). Explicitly empty *_URL → that
// backend off (this is the Compose default: `${LLM_URL:-}` interpolates to "" when
// the user has not configured an external LLM). DIALOG_LLM_URL=off also disables it.
// In Docker Compose JEV_URL defaults to the bundled Ollaya service
// (http://ollaya:11435; only an explicitly empty JEV_URL disables it) and
// JEV_MODEL defaults to laya:multilingual there — on the host both stay
// Jeff-1.1-Qwen-4B / 127.0.0.1:8013 unless set. JEV_API_KEY / OLLAYA_API_KEY,
// if set, is sent as Bearer (Ollaya only enforces it when OLLAYA_API_KEY is
// configured on the server).
const envUrl = (name: string, fallback: string): string | undefined => {
  const v = process.env[name];
  if (v === undefined) return fallback;
  const t = v.trim();
  return t === "" ? undefined : t;
};
const jevApiKey = (process.env.JEV_API_KEY ?? process.env.OLLAYA_API_KEY)?.trim() || undefined;
// LLM_API_KEY / DIALOG_LLM_API_KEY; OPENAI_API_KEY is the conventional fallback
// for the writing model only (e.g. OpenRouter). Secrets never go in git: they
// belong in the gitignored .env, which Compose passes through as these vars.
const llmApiKey = (process.env.LLM_API_KEY ?? process.env.OPENAI_API_KEY)?.trim() || undefined;
const dialogApiKey = process.env.DIALOG_LLM_API_KEY?.trim() || undefined;
const jevUrl = envUrl("JEV_URL", "http://127.0.0.1:8013");
const llmUrl = envUrl("LLM_URL", "http://localhost:8000/v1");
const dialogUrlRaw = envUrl("DIALOG_LLM_URL", "http://127.0.0.1:8016/v1");
const dialogUrl = dialogUrlRaw === "off" ? undefined : dialogUrlRaw;
const aiMasterOff = args.includes("--no-ai") || ["0", "false", "off"].includes((process.env.THECITY_AI ?? "").trim().toLowerCase());
const aiOn = !aiMasterOff && !!(jevUrl || llmUrl || dialogUrl);
if (aiOn) {
  sim.ai = new AIBrain(sim, {
    jevUrl,
    jevModel: process.env.JEV_MODEL ?? "Jeff-1.1-Qwen-4B",
    jevApiKey,
    llmUrl,
    llmModel: process.env.LLM_MODEL ?? "gemma-4-26b", // [Gemma] since 2026-12-22 (A/B test: data/ab-dialog.md); before: nemotron-3.5-lightning
    llmApiKey,
    dialogLog: join(DATA, "dialogues.jsonl"),
    dialogUrl,
    dialogModel: process.env.DIALOG_LLM_MODEL ?? "dorf-dialog",
    dialogApiKey,
  });
  setInterval(() => console.log("[ai] " + sim.ai!.statsLine()), 60_000);
  console.log(`[ai] AI active (JEV: ${jevUrl ? "on" : "off"}, LLM: ${llmUrl ? "on" : "off"}, dialogue: ${dialogUrl ? "on" : "off"})`);
  for (const [label, url, model, key] of [["JEV (Ollaya)", jevUrl, process.env.JEV_MODEL ?? "Jeff-1.1-Qwen-4B", jevApiKey], ["writing LLM", llmUrl, process.env.LLM_MODEL ?? "gemma-4-26b", llmApiKey], ["dialogue LLM", dialogUrl, process.env.DIALOG_LLM_MODEL ?? "dorf-dialog", dialogApiKey]] as const) {
    if (url) console.log(`[ai]   ${label}: ${url} model=${model} key=${key ? "yes" : "NO"}`);
  }
} else console.log(aiMasterOff
  ? "[ai] AI off (--no-ai/THECITY_AI) - rules and sentence templates only"
  : "[ai] AI off - no LLM URLs set (empty *_URL) - rules and sentence templates only");
// [Monthly report] report files in DATA/reports; first start writes the retrospective (after AI init: may ask the LLM)
const REPORTS = join(DATA, "reports");
CAPTURE.file = join(DATA, "llm-capture.jsonl"); // [LLM capture]
sim.bericht.dir = REPORTS; sim.bericht.dialogLog = join(DATA, "dialogues.jsonl");
try { sim.bericht.start(); } catch (e) { console.error("[report] retrospective failed:", e); }

let switching = false; // [Saves] the process is about to restart into another world: nothing may overwrite the world file any more
function save() {
  if (switching) return;
  try {
    mkdirSync(DATA, { recursive: true });
    const tmp = SAVE + ".tmp";
    writeFileSync(tmp, JSON.stringify(sim.save()));
    renameSync(tmp, SAVE);
  } catch (e) { console.error("[sim] Saving failed:", e); }
}

// ---------------------------------------------------------------- client build & static caching
// The client is bundled from client/ + shared/ sources at runtime. Building it on every request
// with an inline source map made the first paint download ~9.7 MB of unminified JS and made every
// browser reload re-fetch it. Now the minified bundle (plus gzip) is built once per source
// fingerprint, versioned by content hash in the HTML, and served with immutable caching; the
// linked source map is a separate lazy request only devtools asks for.
type BuiltFile = { js: string; jsGz: Buffer; jsBr?: Uint8Array; map?: string; mapGz?: Buffer; hash: string };
type BuiltClient = BuiltFile & { parts: Map<string, BuiltFile>; first: string[]; models: string[]; town: string[] };
/** the whole village as text. Positions of trees and stones to a thousandth of a tile (always rounded down, so nothing changes its tile): saves half of the message */
const down = (x: number) => Math.floor(x * 1000) / 1000;
function initText(m: ServerMsg): string { return JSON.stringify(m.type === "init" ? { ...m, map: { ...m.map, props: m.map.props.map((q) => ({ ...q, x: down(q.x), y: down(q.y), ...(q.v === undefined ? {} : { v: down(q.v) }) })) } } : m); }
type BuildResult = BuiltClient | { error: string };
const clientCache = new Map<string, { fp: string; promise: Promise<BuildResult> }>();

function clientSourcesFingerprint(): string {
  const h = createHash("sha256");
  const exts = /\.(ts|tsx|js|jsx|json)$/;
  const walk = (dir: string) => {
    let entries: Array<{ name: string; isDirectory(): boolean }>;
    try { entries = readdirSync(dir, { withFileTypes: true }) as unknown as Array<{ name: string; isDirectory(): boolean }>; } catch { return; }
    for (const e of entries.sort((a, b) => a.name.localeCompare(b.name))) {
      if (e.name === "node_modules" || e.name === "assets" || e.name.startsWith(".")) continue;
      const p = join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (exts.test(e.name)) {
        try { const st = statSync(p); h.update(p); h.update("\0"); h.update(String(st.mtimeMs)); h.update(String(st.size)); } catch {}
      }
    }
  };
  walk(CLIENT);
  walk(join(ROOT, "shared"));
  return h.digest("hex").slice(0, 12);
}

function buildClientBundle(file: string): Promise<BuildResult> {
  const entry = join(CLIENT, file);
  if (!existsSync(entry)) return Promise.resolve({ error: `client/${file} is missing` });
  const fp = clientSourcesFingerprint();
  const hit = clientCache.get(file);
  if (hit && hit.fp === fp) return hit.promise;
  const promise = (async (): Promise<BuildResult> => {
    const out = await bundle(entry, WORLD_LANG, { split: file === "main3d.ts", maps: true, minify: process.env.THECITY_MINIFY !== "0" }); if ("error" in out) return out; // [Smaller download]
    const pack = (p: Part, name: string): BuiltFile => {
      const js = p.js.replace(/\/\/# sourceMappingURL=.*$/m, `//# sourceMappingURL=/${name}.map`), res: BuiltFile = { js, jsGz: gzipSync(Buffer.from(js), { level: 6 }), map: p.map, mapGz: p.map ? gzipSync(Buffer.from(p.map), { level: 6 }) : undefined, hash: createHash("sha256").update(js).digest("hex").slice(0, 12) };
      addBrotli(res); return res;
    };
    return { ...pack(out.entry, file === "main3d.ts" ? "main.js" : "main2d.js"), parts: new Map([...out.parts].map(([name, p]) => [name, pack(p, name)])), first: out.first, models: out.models, town: out.town };
  })();
  clientCache.set(file, { fp, promise });
  promise.then((r) => { if ("error" in r) clientCache.delete(file); }); // retry on the next request after a build error
  return promise;
}

/** [Smaller download] packed bytes of what the start needs, or of what comes later */
const size = (b: BuiltClient, start: boolean) => (start ? b.jsGz.length : 0) + [...b.parts].reduce((n, [name, p]) => n + (b.first.includes(name) === start ? p.jsGz.length : 0), 0);

/** Brotli takes a few seconds for the large bundle, so it is made in the background and used from then on */
function addBrotli(b: { js: string; jsBr?: Uint8Array }) { void promisify(brotliCompress)(Buffer.from(b.js), { params: { [zc.BROTLI_PARAM_QUALITY]: 11, [zc.BROTLI_PARAM_SIZE_HINT]: b.js.length } }).then((x) => { b.jsBr = x; }).catch(() => { /* gzip does as well */ }); }
const acceptsBrotli = (req: Request) => /\bbr\b(?!\s*;\s*q=0(?:\.0*)?\b)/i.test(req.headers.get("accept-encoding") ?? "");
function acceptsGzip(req: Request): boolean {
  const ae = req.headers.get("accept-encoding") ?? "";
  return /\bgzip\b/i.test(ae) && !/\bgzip\s*;\s*q=0\b/i.test(ae);
}

/** Send a text/CSS/JS payload, gzipped when the client accepts it, with cache and optional ETag handling. */
function sendPayload(req: Request, raw: string | Uint8Array, gz: Uint8Array | undefined, type: string, cache: string, etag?: string, enc: "gzip" | "br" = "gzip"): Response {
  const headers: Record<string, string> = { "content-type": type, "cache-control": cache, "vary": "Accept-Encoding", "x-size": String(typeof raw === "string" ? Buffer.byteLength(raw) : raw.byteLength) }; // x-size: unpacked, for the loading bar
  if (etag) {
    headers.etag = etag;
    if (req.headers.get("if-none-match") === etag) {
      const h304: Record<string, string> = { "cache-control": cache, vary: "Accept-Encoding", etag };
      return new Response(null, { status: 304, headers: h304 });
    }
  }
  const rawLen = typeof raw === "string" ? Buffer.byteLength(raw) : raw.byteLength;
  if (gz && gz.byteLength < rawLen && (enc === "br" || acceptsGzip(req))) {
    headers["content-encoding"] = enc;
    return new Response(gz as unknown as BodyInit, { headers });
  }
  return new Response(raw as unknown as BodyInit, { headers });
}

function fileVersion(path: string): string {
  try { const st = statSync(path); return `${Math.round(st.mtimeMs).toString(36)}-${st.size.toString(36)}`; } catch { return "0"; }
}

async function serveClientBundle(req: Request, file: "main3d.ts" | "main.ts"): Promise<Response> {
  const built = await buildClientBundle(file);
  if ("error" in built) {
    console.error("[build] Error:\n" + built.error);
    return new Response(`console.error(${JSON.stringify("Build error:\n" + built.error)})`, { status: 503, headers: { "content-type": "text/javascript; charset=utf-8", "cache-control": "no-store" } });
  }
  const v = new URL(req.url).searchParams.get("v");
  const cache = v === built.hash ? "public, max-age=31536000, immutable" : "no-cache";
  if (built.jsBr && acceptsBrotli(req)) return sendPayload(req, built.js, built.jsBr, "text/javascript; charset=utf-8", cache, `"${built.hash}"`, "br");
  return sendPayload(req, built.js, built.jsGz, "text/javascript; charset=utf-8", cache, `"${built.hash}"`);
}

/** [Smaller download] a part of the 3D program; its name carries the hash of its content, so it may stay in the cache for good */
async function servePart(req: Request, name: string): Promise<Response> {
  const built = await buildClientBundle("main3d.ts"), wantsMap = name.endsWith(".map"), p = "error" in built ? undefined : built.parts.get(name.replace(/\.map$/, "")), old = { status: 404, headers: { "cache-control": "no-store" } };
  if (!p) return new Response("not found", old); const keep = "public, max-age=31536000, immutable", type = "text/javascript; charset=utf-8";
  if (wantsMap) return p.map ? sendPayload(req, p.map, p.mapGz, "application/json; charset=utf-8", "public, max-age=3600", `"${p.hash}-map"`) : new Response("not found", old);
  return p.jsBr && acceptsBrotli(req) ? sendPayload(req, p.js, p.jsBr, type, keep, `"${p.hash}"`, "br") : sendPayload(req, p.js, p.jsGz, type, keep, `"${p.hash}"`);
}

async function serveClientMap(req: Request, file: "main3d.ts" | "main.ts"): Promise<Response> {
  const built = await buildClientBundle(file);
  if ("error" in built || !built.map) return new Response("not found", { status: 404 });
  return sendPayload(req, built.map, built.mapGz, "application/json; charset=utf-8", "public, max-age=3600", `"${built.hash}-map"`);
}

/** serve an HTML page with the world language injected before any script runs (shared/i18n.ts reads it) */
async function serveHtml(req: Request, path: string, entry: "main3d.ts" | "main.ts", edit: (html: string) => string = (h) => h): Promise<Response> {
  let html = edit(await Bun.file(path).text());
  html = html.replace(/<html[^>]*>/i, `<html lang="${WORLD_LANG}">`).replace(/<head>/i, `<head>\n<script>window.__THECITY_LANG__=${JSON.stringify(WORLD_LANG)};</script>`);
  // Version the stylesheet (mtime+size) and entry module (content hash) so browsers may cache
  // them aggressively without ever pinning a stale client after a deploy or a dev edit.
  const css = join(CLIENT, entry === "main3d.ts" ? "style3d.css" : "style.css");
  const cssV = fileVersion(css);
  html = html.replace(/href="(\/style(?:3d)?\.css)"/g, (_m, href: string) => `href="${href}?v=${cssV}"`);
  const built = await buildClientBundle(entry);
  if ("error" in built) {
    console.error("[build] Error:\n" + built.error);
  } else {
    const script = entry === "main3d.ts" ? "/main.js" : "/main2d.js";
    html = html.replace(`src="${script}"`, `src="${script}?v=${built.hash}"`).replace("@PROGRAM", `${script}?v=${built.hash}`).replace("@PARTS", [...built.first, ...(sim.buildings.some((b) => isEntwKind(b.kind)) ? built.models : []), ...(isTown(sim.buildings) ? built.town : [])].map((n) => `/${n}`).join(" "));
  }
  html = html.replace("@PROGRAM", "/main.js").replace("@PARTS", ""); // build error: the script itself reports it
  const etag = `"${createHash("sha256").update(html).digest("hex").slice(0, 12)}"`;
  const gz = gzipSync(Buffer.from(html), { level: 6 });
  return sendPayload(req, html, gz, "text/html; charset=utf-8", "no-cache", etag);
}

function serveFile(req: Request, path: string, cache: string, type?: string): Response {
  const st = statSync(path);
  const etag = `"${Math.round(st.mtimeMs).toString(36)}-${st.size.toString(36)}"`;
  const headers: Record<string, string> = { "cache-control": cache, etag, ...(type ? { "content-type": type } : {}) };
  if (req.headers.get("if-none-match") === etag) return new Response(null, { status: 304, headers: { etag, "cache-control": cache } });
  return new Response(Bun.file(path), { headers });
}

// ---------------------------------------------------------------- server
/** [Only god mode has a password] speed, saves and settings are open to whoever opens the game; a page of some other site must not use a
 *  visitor's browser for them. Only the names count, some proxies drop the port. No Origin: not a browser */
function fromHere(req: Request): boolean {
  const o = req.headers.get("origin"); if (!o) return true;
  const name = (h: string | null) => { try { return h ? new URL(`http://${h.split(",")[0]!.trim()}`).hostname : ""; } catch { return ""; } };
  try { const n = new URL(o).hostname; return n !== "" && (n === name(req.headers.get("host")) || n === name(req.headers.get("x-forwarded-host"))); } catch { return false; }
}
// [God password] god mode needs the password in data/god-password.txt (read on every request; missing file = god mode locked)
// [Password hardening] the submitted value is only ever hashed and compared: never parsed, evaluated, fetched,
// rendered, logged or handed to an LLM — a link or an instruction as "password" is just a wrong password.
// Constant-time comparison; per-IP lockout with growing wait after repeated wrong attempts.
const PW_MAX_LEN = 256, PW_FREE_TRIES = 5, PW_LOCK_BASE_MS = 30_000, PW_LOCK_MAX_MS = 15 * 60_000;
// Behind a reverse proxy every visitor has the proxy's address, so one of them could lock out all the others.
// TRUST_PROXY=1 takes the last X-Forwarded-For entry instead: the one our own proxy appended (earlier ones are
// whatever the client sent). Only set it when the server is reachable through the proxy alone.
const TRUST_PROXY = process.env.TRUST_PROXY === "1";
function clientIp(req: Request, peer: string | undefined): string {
  const fwd = TRUST_PROXY ? req.headers.get("x-forwarded-for")?.split(",").pop()?.trim() : undefined;
  return (fwd && isIP(fwd) ? fwd : peer) ?? "?";
}
const pwFails = new Map<string, { n: number; until: number; last: number }>();
const sha = (x: string) => createHash("sha256").update(x, "utf8").digest();
function godPwOk(pw: unknown, ip = "?"): boolean {
  const now = Date.now();
  const f = pwFails.get(ip);
  if (f && now < f.until) return false; // locked: don't even compare
  if (typeof pw !== "string" || pw.length === 0 || pw.length > PW_MAX_LEN) return pwFail(ip, now);
  let want = "";
  try { want = readFileSync(join(DATA, "god-password.txt"), "utf8").trim(); } catch { return false; }
  if (!want) return false;
  if (!timingSafeEqual(sha(pw), sha(want))) return pwFail(ip, now);
  pwFails.delete(ip);
  return true;
}
function pwFail(ip: string, now: number): false {
  const f = pwFails.get(ip) ?? { n: 0, until: 0, last: 0 };
  if (now - f.last > 60 * 60_000) f.n = 0; // forget after an hour of quiet
  f.n++; f.last = now;
  if (f.n >= PW_FREE_TRIES) {
    f.until = now + Math.min(PW_LOCK_MAX_MS, PW_LOCK_BASE_MS * 2 ** (f.n - PW_FREE_TRIES));
    console.log(`[password] ${f.n} failed attempts from ${ip.replace(/[^0-9a-fA-F:.]/g, "")} - locked for ${Math.round((f.until - now) / 1000)} s`);
  }
  pwFails.set(ip, f);
  if (pwFails.size > 10_000) pwFails.clear(); // memory bound
  return false;
}
// [Saves] game menu: save / load / delete / new village. Load and new restart the process (see server/saves.ts).
const AUTOSAVE = "autosave"; // the running world is kept under this name before a load / new game replaces it
function saveMeta(name: string): SaveMeta {
  const t = sim.time();
  return { name, savedAt: Date.now(), lang: WORLD_LANG, seed: sim.seed, year: t.year, day: t.day, season: t.season, population: sim.living().length };
}
function switchWorld(lang: Lang) {
  switching = true;
  server.publish("world", JSON.stringify({ type: "restarting" } satisfies ServerMsg));
  setTimeout(() => { try { server.stop(true); } catch {} restartProcess(lang); }, 600);
}
function gameMsg(ws: { send(s: string): unknown }, msg: ClientMsg) {
  const out = (m: ServerMsg) => ws.send(JSON.stringify(m));
  const op = (o: "save" | "delete" | "load" | "new", error?: GameOpError) => out({ type: "gameOp", op: o, ok: !error, error });
  if (switching) return;
  switch (msg.type) {
    case "saveList": out({ type: "saves", saves: listSaves(), llmDebug: getLlmDebug() }); break;
    case "llmDebug": {
      const level = Math.max(0, Math.min(2, Math.round(msg.level)));
      setLlmDebug(level);
      console.log(`[llm] debug level ${level} (set from the game menu)`);
      out({ type: "saves", saves: listSaves(), llmDebug: level });
      break;
    }
    case "saveGame": {
      const err = validName(msg.name) ? writeSave(saveMeta(msg.name), sim.save()) : "name";
      if (!err) console.log(`[saves] saved "${msg.name}"`);
      op("save", err); if (!err) out({ type: "saves", saves: listSaves(), llmDebug: getLlmDebug() });
      break;
    }
    case "deleteSave": {
      const err = deleteSave(msg.name);
      op("delete", err); if (!err) { console.log(`[saves] deleted "${msg.name}"`); out({ type: "saves", saves: listSaves(), llmDebug: getLlmDebug() }); }
      break;
    }
    case "loadGame": {
      const r = activateSave(msg.name);
      if ("error" in r) { op("load", r.error); break; }
      if (msg.name !== AUTOSAVE) writeSave(saveMeta(AUTOSAVE), sim.save());
      console.log(`[saves] loading "${msg.name}" (language ${r.lang})`);
      op("load"); switchWorld(r.lang);
      break;
    }
    case "newGame": {
      if (!isLang(msg.lang)) { op("new", "lang"); break; }
      const seed = Number.isSafeInteger(msg.seed) && msg.seed! >= 0 && msg.seed! <= 2_147_483_647 ? msg.seed! : 1 + Math.floor(Math.random() * 2_147_483_646);
      writeSave(saveMeta(AUTOSAVE), sim.save());
      const err = requestNewGame(msg.lang, seed, cleanStart(msg.start));
      op("new", err);
      if (!err) { console.log(`[saves] new village (language ${msg.lang}, seed ${seed})`); switchWorld(msg.lang); }
      break;
    }
  }
}

const GODS: GodEvent[] = ["harvest_fail", "harvest_bless", "storm", "fair_weather", "festival", "plague", "healing", "stranger", "new_priest", "found_purse", "romance_friend", "romance_date_now", "romance_night", ...DRAMA_GODS, ...FIG_GODS /* [Figures] */, ...SEELEN_GODS /* [Angel/Demon] */, ...WESEN_GODS /* [Being] */, ...GILDEN_GODS /* [Guilds] */, ...ENTW_GODS /* [Development] */, ...GELD_GODS /* [Money] */];

const server = Bun.serve<{ ip: string; home: boolean; slim?: boolean; patch?: boolean }, never>({
  hostname: "0.0.0.0",
  port,
  async fetch(req, srv) {
    const url = new URL(req.url);
    const p = url.pathname;
    try { decodeURIComponent(p); } catch { return new Response("bad request", { status: 400 }); } // malformed %-escapes
    if (p === WS_PATH) {
      if (srv.upgrade(req, { data: { ip: clientIp(req, srv.requestIP(req)?.address), home: fromHere(req), slim: !!url.searchParams.get("slim"), patch: url.searchParams.get("slim") === "2" } })) return undefined; // [Password hardening] ip for lockout
      return new Response("WebSocket expected", { status: 400 });
    }
    // 3D client is the default; the old 2D client stays reachable at /2d
    if (p === "/" || p === "/index.html") {
      const f = join(CLIENT, "index3d.html");
      if (!existsSync(f)) return new Response("client/index3d.html is missing", { status: 503 });
      return serveHtml(req, f, "main3d.ts");
    }
    if (p === "/2d") {
      const f = join(CLIENT, "index.html");
      return serveHtml(req, f, "main.ts", (html) => html.replace('src="/main.js"', 'src="/main2d.js"'));
    }
    if (p === "/main.js") return serveClientBundle(req, "main3d.ts");
    if (p === "/main.js.map" || p === "/main3d.js.map") return serveClientMap(req, "main3d.ts");
    if (/^\/chunk-[\w-]+\.js(\.map)?$/.test(p)) return servePart(req, p.slice(1));
    if (p === "/main2d.js") return serveClientBundle(req, "main.ts");
    if (p === "/main2d.js.map") return serveClientMap(req, "main.ts");
    if (p === "/style.css" || p === "/style3d.css") {
      const f = join(CLIENT, p.slice(1));
      if (!existsSync(f)) return new Response("", { status: 404 });
      const cur = fileVersion(f);
      const cache = url.searchParams.get("v") === cur ? "public, max-age=31536000, immutable" : "no-cache";
      const raw = await Bun.file(f).text();
      return sendPayload(req, raw, gzipSync(Buffer.from(raw), { level: 6 }), "text/css; charset=utf-8", cache, `"${cur}"`);
    }
    if (p === "/favicon.ico") return serveFile(req, join(CLIENT, "assets", "favicon.ico"), "public, max-age=86400", "image/x-icon"); // [Favicon]
    if (p.startsWith("/assets/")) {
      const rel = normalize(decodeURIComponent(p.slice("/assets/".length)));
      const f = resolve(CLIENT, "assets", rel);
      if (!f.startsWith(join(CLIENT, "assets") + "/") || !existsSync(f)) return new Response("not found", { status: 404 });
      return serveFile(req, f, /\.(json|svg|txt)$/i.test(f) ? "no-cache" : "public, max-age=86400, stale-while-revalidate=2592000");
    }
    // [Monthly report] read-only: GET /reports (index, newest first), /reports/<id> (JSON), /reports/<id>.md (markdown)
    if (p === "/reports") { // [Being report] the live report about the being is always listed first
      const wb = sim.wesen.bericht();
      return Response.json([{ id: wb.id, kind: wb.kind, title: wb.title, year: wb.year, month: 0, dateLabel: wb.dateLabel, toDay: wb.toDay, ai: false }, ...listReports(REPORTS)], { headers: { "cache-control": "no-store" } });
    }
    if (p === "/reports/wesen" || p === "/reports/wesen.json") return Response.json(sim.wesen.bericht(), { headers: { "cache-control": "no-store" } }); // [Being report]
    if (p === "/reports/wesen.md") return new Response(toMarkdown(sim.wesen.bericht(), { omitGossip: true }), { headers: { "content-type": "text/markdown; charset=utf-8", "cache-control": "no-store" } });
    if (p.startsWith("/reports/")) {
      const raw = decodeURIComponent(p.slice("/reports/".length)), md = raw.endsWith(".md");
      const txt = readReport(REPORTS, md ? raw.slice(0, -3) : raw.replace(/\.json$/, ""), md);
      return txt === null ? new Response("not found", { status: 404 })
        : new Response(txt, { headers: { "content-type": md ? "text/markdown; charset=utf-8" : "application/json; charset=utf-8", "cache-control": "no-store" } });
    }
    if (p === "/timelapse") return Response.json(sim.zeitraffer.view(), { headers: { "cache-control": "no-store" } }); // [Time-lapse] read-only
    if (p === "/away") { const since = Number(url.searchParams.get("since")), ids = (url.searchParams.get("ids") ?? "").split(",").filter(Boolean); return Response.json(sim.buch.away(Number.isFinite(since) ? since : sim.T, ids), { headers: { "cache-control": "no-store" } }); } // [Book] read-only
    if (p === "/house") { const id = url.searchParams.get("id") ?? "", shop = sim.stadtleben.shopAt(id)?.kind; const her = sim.erben.inHouse(id), furn = sim.tischler.in(id); return Response.json({ ...her, lines: [...her.lines, ...sim.tischler.line(id)], ...(furn.length ? { furn } : {}), portraits: sim.maler.at(id), ...(shop ? { shop } : {}) }, { headers: { "cache-control": "no-store" } }); } // [Inside] read-only
    if (p === "/building") { const v = sim.hausbuch.story(url.searchParams.get("id") ?? ""); return Response.json(v ?? null, { headers: { "cache-control": "no-store" } }); } // [Building book] read-only
    if (p === "/day") { const v = sim.alltag.view(url.searchParams.get("id") ?? ""); return v ? Response.json(v, { headers: { "cache-control": "no-store" } }) : new Response("not found", { status: 404 }); } // [A day in a life]
    if (p === "/daughter") { const v = sim.tochter.world(); return v ? Response.json(v, { headers: { "cache-control": "no-store" } }) : new Response("not found", { status: 404 }); } // [Daughter village] read-only
    if (p === "/book") return new Response(sim.buch.html(), { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } }); // [Book] read-only
    if (p === "/check") return new Response(lageText(lage(sim)), { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } }); // [Village check] read-only
    if (p === "/health") return Response.json({ ok: true, lang: WORLD_LANG, time: sim.time(), population: sim.living().length, ai: sim.ai?.status() ?? { enabled: false } });
    return new Response("not found", { status: 404 });
  },
  websocket: {
    perMessageDeflate: true, // negotiate WebSocket compression: init payload drops from ~817 KB to ~238 KB
    maxPayloadLength: 16 * 1024, // [Password hardening] client messages are tiny
    open(ws) {
      ws.subscribe("world");
      ws.subscribe(ws.data?.slim ? "slim" : "full"); ws.subscribe(ws.data?.patch ? "patch" : "whole"); // [Small updates]
      ws.send(initText(sim.initMsg()), true); // compress the ~0.8 MB init payload when the client negotiated permessage-deflate
      if (ws.data?.slim) ws.send(JSON.stringify(sim.tickMsg()), true); // [Performance] where everybody is; from now on only changes
    },
    message(ws, raw) {
      let msg: ClientMsg;
      try { msg = JSON.parse(String(raw)); } catch { return; }
      if (!msg || typeof msg !== "object" || typeof (msg as { type?: unknown }).type !== "string") return; // [Password hardening]
      const ip = ws.data?.ip ?? "?";
      if (!ws.data?.home && !["inspect", "next", "godAuth", "god"].includes(msg.type)) { console.log(`[ws] ${JSON.stringify(String(msg.type).slice(0, 20))} from a page of another site ignored (behind a proxy: does it pass on Host?)`); return; } // [Only god mode has a password]
      switch (msg.type) {
        case "setSpeed": {
          const s = Number(msg.speed);
          if (Number.isFinite(s)) sim.speed = Math.max(0, Math.min(3600, s));
          break;
        }
        case "inspect": {
          const d = typeof msg.id === "string" && msg.id.length < 64 ? sim.detail(msg.id) : undefined; // [Password hardening]
          if (d) ws.send(JSON.stringify({ type: "agentDetail", detail: d }));
          break;
        }
        case "next": ws.send(JSON.stringify({ type: "next", all: sim.naechste.all() })); break; // [What comes next] the whole list
        case "godAuth": { // [God password]
          ws.send(JSON.stringify({ type: "godAuth", ok: godPwOk(msg.pw, ip) }));
          break;
        }
        case "saveList": case "saveGame": case "deleteSave": case "loadGame": case "newGame": case "llmDebug": gameMsg(ws, msg); break; // [Saves] [LLM debug]
        case "petitions": { // [Petitions] the setting
          if (typeof msg.on === "boolean") { sim.bitten.enable(msg.on); console.log(`[petitions] ${msg.on ? "on" : "off"}`); }
          break;
        }
        case "answer": { // [Petitions] what the player says
          if (Number.isSafeInteger(msg.id) && typeof msg.choice === "string" && msg.choice.length < 20) sim.bitten.answer(msg.id, msg.choice);
          break;
        }
        case "animal": { // [Animals] only while petitions are on (tiere.ts checks that and the place)
          if (typeof msg.act === "string" && (msg.at === undefined || (typeof msg.at === "string" && msg.at.length < 64))) sim.tiere.care(msg.act, msg.at);
          break;
        }
        case "god": {
          if (!godPwOk(msg.pw, ip)) { ws.send(JSON.stringify({ type: "godAuth", ok: false })); console.log("[god] rejected (password)"); break; } // no client text in the log // [God password]
          if (GODS.includes(msg.event)) { console.log(`[god] ${msg.event}`); sim.god(msg.event, msg.target); }
          break;
        }
      }
    },
    close(ws) { ws.unsubscribe("world"); ws.unsubscribe("slim"); ws.unsubscribe("full"); ws.unsubscribe("patch"); ws.unsubscribe("whole"); },
  },
});

const slim = new Slim(); // [Performance] shared/takt.ts
const patcher = new Patcher(); { const m = sim.initMsg(); if (m.type === "init") patcher.step(m); } // [Small updates] shared/karte.ts

// ---------------------------------------------------------------- loop
let last = performance.now();
setInterval(() => {
  const now = performance.now();
  const dtReal = Math.min(1, (now - last) / 1000); // cap after stalls
  last = now;
  const minutes = (dtReal / REAL_SECONDS_PER_VILLAGE_MINUTE) * sim.nightSpeed(); // [Night fast-forward] quiet nights run fast
  sim.advance(minutes, Date.now());
  let changed = false; for (const m of sim.outbox.splice(0)) { if (m.type === "init") changed = true; else server.publish("world", JSON.stringify(m)); }
  if (changed) { const m = sim.initMsg(); if (m.type === "init") { const p = patcher.step(m); slim.reset(); const all = !p || server.subscriberCount("whole") ? initText(m) : ""; if (all) server.publish("whole", all); if (server.subscriberCount("patch")) server.publish("patch", p ? JSON.stringify(p) : all); } } // [Small updates] only what is new; the whole village when the map has grown
  const some = server.subscriberCount("slim"), all = server.subscriberCount("full"); if (!some && !all) return; // nobody is watching: nothing to send
  const tick = sim.tickMsg(); if (some && tick.type === "tick") server.publish("slim", slim.encode(tick, performance.now())); if (all) server.publish("full", JSON.stringify(tick));
}, 1000 / TICKS_PER_SECOND);

setInterval(save, 60_000);
for (const sig of ["SIGINT", "SIGTERM"] as const) {
  process.on(sig, () => { save(); console.log(`[sim] saved, exiting (${sig})`); process.exit(0); });
}

// Warm the client bundle cache at startup so the first page load does not wait for Bun.build.
void buildClientBundle("main3d.ts").then((b) => {
  if ("error" in b) console.error("[build] client warmup failed:\n" + b.error);
  else console.log(`[build] client bundle cached hash=${b.hash} start=${(size(b, true) / 1024).toFixed(0)} KiB, later=${(size(b, false) / 1024).toFixed(0)} KiB (gzip)`);
});

console.log(`[server] TheCity running on http://0.0.0.0:${server.port}  (WebSocket ${WS_PATH}, language ${WORLD_LANG})`);
