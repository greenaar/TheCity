// [Smaller download] Builds the program for the browser. The 3D client comes in parts: what the first picture needs (the entry and the parts it imports
// at once), and what is fetched afterwards (`import("…")` in client/spaeter.ts). The names of the parts carry a hash of their content.
import { oneLanguage } from "./einsprachig.ts";
import type { Lang } from "../shared/lang.ts";

export interface Part { js: string; map?: string }
export interface Bundle { entry: Part; parts: Map<string, Part>; /** names of the parts the entry cannot start without */ first: string[]; /** the parts with the models of later buildings (client/three/models/entw.ts): a grown town needs them for its first picture */ models: string[]; /** the part for a grown town (client/three/stadt.ts) */ town: string[] }
const base = (p: string) => p.slice(Math.max(p.lastIndexOf("/"), p.lastIndexOf("\\")) + 1);
/** the parts a file imports at once; `import("./x.js")` does not count */
export const needs = (js: string) => [...js.matchAll(/(?:\bfrom|\bimport)\s*"\.\/(chunk-[\w-]+\.js)"/g)].map((m) => m[1]!);
export async function bundle(entry: string, lang: Lang, o: { minify?: boolean; split?: boolean; maps?: boolean } = {}): Promise<Bundle | { error: string }> {
  try {
    const out = await Bun.build({ entrypoints: [entry], target: "browser", splitting: !!o.split, sourcemap: o.maps ? "linked" : "none", minify: o.minify ?? true, naming: { chunk: "chunk-[hash].[ext]" }, plugins: [oneLanguage(lang)] }); // [Performance] one language
    if (!out.success) return { error: out.logs.map((l) => String(l)).join("\n") };
    const text = new Map<string, string>(); for (const f of out.outputs) text.set(base(f.path), await f.text());
    const main = out.outputs.find((f) => f.kind === "entry-point"); if (!main) return { error: "Bun.build produced no JavaScript output" };
    const part = (name: string): Part => ({ js: text.get(name)!, map: text.get(`${name}.map`) }), me = base(main.path), parts = new Map<string, Part>(); for (const name of text.keys()) if (name !== me && name.endsWith(".js")) parts.set(name, part(name));
    const reach = (js: string, not: Set<string>) => { const S = new Set<string>(), walk = (js: string) => { for (const n of needs(js)) if (parts.has(n) && !S.has(n) && !not.has(n)) { S.add(n); walk(parts.get(n)!.js); } }; walk(js); return S; };
    const first = reach(text.get(me)!, new Set()), behind = (name: string) => { const door = [...parts].filter(([n, p]) => !first.has(n) && new RegExp(`\\bas ${name}\\b|\\b${name}\\s*[,}]`).test(p.js.slice(p.js.lastIndexOf("export")))).map(([n]) => n), S = new Set(door); for (const n of door) for (const m of reach(parts.get(n)!.js, first)) S.add(m); return [...S]; };
    return { entry: part(me), parts, first: [...first], models: behind("buildEntw"), town: behind("TownFx") };
  } catch (e) { return { error: e instanceof AggregateError ? e.errors.map(String).join("\n") : String(e) }; }
}
