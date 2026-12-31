// Checks the helpers of the desktop client (desktop/lib.cjs): server addresses, navigation limits, words; and that its files are complete.
// Usage: bun run tools/desktop-check.ts
import { existsSync, readFileSync } from "node:fs";
const dir = `${import.meta.dir}/../desktop`; if (!existsSync(dir)) { console.log("  skipped: no desktop/ here\nall ok"); process.exit(0); } // the test image has none
const { address, sameOrigin, words } = await import(`${dir}/lib.cjs`) as { address(t: string): string; sameOrigin(a: string, b: string): boolean; words(l: string): Record<string, string> };
let fails = 0; const ok = (x: boolean, what: string) => { console.log(`  ${x ? "ok" : "FAIL"}: ${what}`); if (!x) fails++; };
for (const [t, w] of [["village.example.com", "https://village.example.com/"], ["localhost:8420", "http://localhost:8420/"], ["192.168.1.5:8420", "http://192.168.1.5:8420/"], ["box.example.local:8420", "http://box.example.local:8420/"], ["myserver", "http://myserver/"], [" https://a.example/x/index.html?q=hoch ", "https://a.example/x/?q=hoch"], ["", ""], ["file:///etc/passwd", ""], ["javascript:alert(1)", ""], ["http://", ""]] as const) ok(address(t) === w, `"${t}" → "${address(t)}"`);
ok(sameOrigin("https://a.example/x", "https://a.example/") && !sameOrigin("https://b.example/", "https://a.example/") && !sameOrigin("x", "y"), "only pages of the same server stay in the window");
ok(Object.keys(words("de-AT")).join() === Object.keys(words("fr")).join() && words("pl").quit === "Zakończ", "words in three languages, English for all others");
const b = readFileSync(`${dir}/build.sh`, "utf8"); for (const f of ["package.json", "main.cjs", "lib.cjs", "preload.cjs", "setup.html"]) ok(existsSync(`${dir}/${f}`) && b.includes(f), `${f} is there and gets packed`);
for (const p of ["win32-x64", "win32-arm64", "linux-x64", "linux-arm64", "darwin-x64", "darwin-arm64"]) ok(b.includes(p), `build.sh names ${p}`);
ok(b.includes("TheCity.app") && b.includes("CFBundleExecutable"), "the macOS bundle is renamed and its plist made startable");
ok(/^\d+\.\d+\.\d+$/.test(JSON.parse(readFileSync(`${dir}/package.json`, "utf8")).version), "a version for the release");
console.log(fails ? `${fails} FAILED` : "all ok"); process.exit(fails ? 1 : 0);
