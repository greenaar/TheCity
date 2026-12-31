// Checks the helpers of the desktop client (desktop/lib.cjs): server addresses, navigation limits, words; and that its files are complete.
// Usage: bun run tools/desktop-check.ts
import { existsSync, readFileSync } from "node:fs";
const dir = `${import.meta.dir}/../desktop`; if (!existsSync(dir)) { console.log("  skipped: no desktop/ here\nall ok"); process.exit(0); } // the test image has none
const { address, sameOrigin, place, settings, words } = await import(`${dir}/lib.cjs`) as { address(t: string): string; sameOrigin(a: string, b: string): boolean; place(b: unknown, a: object[]): { x?: number; y?: number; width: number; height: number }; settings(t: string): object; words(l: string): Record<string, string> };
let fails = 0; const ok = (x: boolean, what: string) => { console.log(`  ${x ? "ok" : "FAIL"}: ${what}`); if (!x) fails++; };
for (const [t, w] of [["village.example.com", "https://village.example.com/"], ["localhost:8420", "http://localhost:8420/"], ["192.168.1.5:8420", "http://192.168.1.5:8420/"], ["box.example.local:8420", "http://box.example.local:8420/"], ["myserver", "http://myserver/"], [" https://a.example/x/index.html?q=hoch ", "https://a.example/x/?q=hoch"], ["", ""], ["file:///etc/passwd", ""], ["javascript:alert(1)", ""], ["http://", ""]] as const) ok(address(t) === w, `"${t}" → "${address(t)}"`);
ok(sameOrigin("https://a.example/x", "https://a.example/") && !sameOrigin("https://b.example/", "https://a.example/") && !sameOrigin("x", "y") && !sameOrigin("file:///a", "file:///b"), "only pages of the same server stay in the window");
const screens = [{ x: 0, y: 0, width: 1920, height: 1040 }, { x: 1920, y: 0, width: 1280, height: 1000 }], at = (b: unknown) => JSON.stringify(place(b, screens));
ok(at({ x: 2000, y: 50, width: 900, height: 700 }) === '{"x":2000,"y":50,"width":900,"height":700}', "the window comes back where it was, on the second screen too");
ok(at({ x: 5000, y: 50, width: 900, height: 700 }) === '{"width":900,"height":700}' && at({ x: 100, y: -900, width: 3000, height: 700 }) === '{"width":1920,"height":700}', "a place that is on no screen any more is forgotten, the size is kept");
ok(at(null) === at({ x: "a" }) && at({ width: 5, height: NaN }) === at(undefined), "nonsense gives the usual size");
ok(["null", "[]", "7", "{", ""].every((t) => JSON.stringify(settings(t)) === "{}") && JSON.stringify(settings('{"url":"x"}')) === '{"url":"x"}', "a broken settings file is no obstacle");
{ const lang = (f: string) => [...readFileSync(`${dir}/${f}`, "utf8").matchAll(/^ {4}(en|de|pl): \{(.*)\}/gm)].map((m) => [...m[2]!.matchAll(/(\w+): "/g)].map((x) => x[1]).join()); for (const f of ["setup.html", "ask.html"]) { const l = lang(f); ok(l.length === 3 && new Set(l).size === 1, `${f}: the same words in three languages`); } }
ok(Object.keys(words("de-AT")).join() === Object.keys(words("fr")).join() && words("pl").quit === "Zakończ", "words in three languages, English for all others");
const b = readFileSync(`${dir}/build.sh`, "utf8"); for (const f of ["package.json", "main.cjs", "lib.cjs", "preload.cjs", "setup.html", "ask.html", "icon.png", "icon.ico", "icon.icns", "brand.mjs"]) ok(existsSync(`${dir}/${f}`) && b.includes(f), `${f} is there and gets packed`);
for (const p of ["win32-x64", "win32-arm64", "linux-x64", "linux-arm64", "darwin-x64", "darwin-arm64"]) ok(b.includes(p), `build.sh names ${p}`);
ok(b.includes("TheCity.app") && b.includes("CFBundleExecutable"), "the macOS bundle is renamed and its plist made startable");
ok(/^\d+\.\d+\.\d+$/.test(JSON.parse(readFileSync(`${dir}/package.json`, "utf8")).version), "a version for the release");
console.log(fails ? `${fails} FAILED` : "all ok"); process.exit(fails ? 1 : 0);
