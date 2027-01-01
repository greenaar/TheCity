// Runs the type check, the client bundles and every tools/*-check.ts at the same time, in all languages where texts matter.
// Usage: bun run test [filter]    e.g. `bun run test villages`   (JOBS=4 limits how many run at once)
import { readdirSync } from "node:fs";
import { availableParallelism } from "node:os";
import { join, resolve } from "node:path";

const ROOT = resolve(import.meta.dir, ".."), LIMIT_S = 180, filter = process.argv[2] ?? "";
/** checks that read or write texts: also in German and Polish */
const EVERY_LANG = new Set(["password", "work", "building-book", "nature", "country", "desert", "caravan", "coast", "mountains", "plains", "deepwood", "plans", "bushes", "rebuild", "earth", "salvage", "survey", "duckrace", "openair", "shovel", "talk", "stork", "soapbox", "lostfound", "capsule", "chocolate", "cablecar", "oven", "angling", "clocktower", "palmhouse", "newspaper", "steamer", "scarecrow", "icecart", "vet", "detective", "ski", "tubemail", "bottle", "raftrace", "nursery", "maze", "fountain", "watertower", "ground", "crossing", "washday", "kite", "sweep", "observatory", "store", "signal", "fence", "chronicle", "orchard", "watchroom", "horses", "generations", "seasons", "order", "culture", "health", "neighbours", "village-life", "season-report", "tree", "finds", "explorer", "villages", "skittles", "playground", "law", "homes", "river", "care", "craft", "stage", "election", "water", "kitchen", "wild", "book", "youth", "petitions", "beginnings", "town-life", "war", "interior", "diary", "animals", "harbour", "mine", "credit", "print", "daughter", "newcomers", "rival", "great", "thought", "medicine", "night", "companions", "beneath", "fair", "inventors", "saints", "canal", "cellars", "post", "winter", "sky", "museum", "springs", "band", "fashion", "gardens", "hermit", "riddles", "coffee", "laws", "academy", "weather-house", "coach", "alchemy", "studio", "steam", "raising", "fire-crew", "falconry", "railway", "gas-light", "theatre", "fund", "telegraph", "photo", "ball", "hotel", "circus", "trip", "bees", "night-market", "bicycle", "zoo", "electric", "mushroom", "dairy", "evening", "beaver", "soap", "salt", "papermill", "bell", "toy", "telephone", "cinema", "tram", "next", "home-repair", "allotment", "flea", "barber", "radio", "motorcar", "furniture", "swimming", "icehouse", "camp", "dentist", "plane", "wish", "treehouse", "pumpkin", "lending", "pastry", "park", "wheel"]);
interface Job { name: string; cmd: string[]; lang: string }
const jobs: Job[] = [
  { name: "types", cmd: [process.execPath, "run", "check"], lang: "en" },
  { name: "bundle", cmd: [process.execPath, "run", "bundle"], lang: "en" },
];
for (const f of readdirSync(join(ROOT, "tools")).filter((f) => f.endsWith("-check.ts")).sort()) {
  const name = f.replace("-check.ts", "");
  for (const lang of EVERY_LANG.has(name) ? ["en", "de", "pl"] : ["en"]) jobs.push({ name: lang === "en" ? name : `${name} (${lang})`, cmd: [process.execPath, "run", `tools/${f}`], lang });
}
/** seconds until a check counts as stuck; health plays 24 outbreaks in English, which takes 210 s when the build server is busy */
const limit = (j: Job) => (j.name === "health" ? 480 : LIMIT_S);
/** the longest first, so that none of them is left over at the end */
const SLOW = ["health"], slow = (j: Job) => (SLOW.some((n) => j.name.startsWith(n)) ? 0 : 1);
const todo = jobs.filter((j) => j.name.includes(filter)).sort((a, b) => slow(a) - slow(b)), failed: string[] = [], t0 = Date.now();
if (!todo.length) { console.error(`nothing matches "${filter}"`); process.exit(2); }
const count = todo.length;
/** measures time, so it runs alone when everything else is done */
const ALONE = new Set(["budget"]), last = todo.filter((j) => ALONE.has(j.name)); for (const j of last) todo.splice(todo.indexOf(j), 1);
async function worker() {
  for (let j = todo.shift(); j; j = todo.shift()) {
    const s0 = Date.now();
    // rules only: a check never talks to a model server
    const p = Bun.spawn(j.cmd, { cwd: ROOT, env: { ...process.env, THECITY_LANG: j.lang, THECITY_AI: "0" }, stdout: "pipe", stderr: "pipe" });
    let late = false; const timer = setTimeout(() => { late = true; p.kill("SIGKILL"); }, limit(j) * 1000);
    const [out, err, code] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text(), p.exited]);
    clearTimeout(timer);
    console.log(`${code === 0 ? "ok  " : "FAIL"} ${j.name} (${((Date.now() - s0) / 1000).toFixed(1)} s)`);
    if (code !== 0) { failed.push(j.name); console.log((late ? `stopped after ${limit(j)} s\n` : "") + (out + err).split("\n").slice(-60).join("\n")); }
  }
}
await Promise.all(Array.from({ length: Math.max(1, Math.min(8, Number(process.env.JOBS) || availableParallelism())) }, worker));
todo.push(...last); await worker();
console.log(failed.length ? `\n${failed.length} of ${count} FAILED: ${failed.join(", ")}` : `\nall ${count} passed in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
process.exit(failed.length ? 1 : 0);
