// UI test for the search (read-only: only selects/inspects, never changes the world)
import { chromium } from "playwright";
import { tx } from "../shared/i18n.ts";
// search term for a job title in the language of the world (THECITY_LANG); the second term is a proper name
const JOB_TERM = tx({ en: "bailiff", de: "vogt", pl: "bailiff" });
const out = process.argv[2] ?? "/tmp/suche.png";
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
page.on("pageerror", (e) => console.log("[pageerror]", e.message));
await page.goto("http://localhost:8420/");
await page.waitForTimeout(7000);
await page.keyboard.press("/");
await page.keyboard.type(JOB_TERM, { delay: 40 });
await page.waitForTimeout(400);
console.log("Hits:", await page.$$eval(".sucheRow", (r) => r.map((x) => x.textContent)));
await page.screenshot({ path: out.replace(".png", "-liste.png") });
await page.keyboard.press("Enter");
await page.waitForTimeout(3500);
console.log("Panel open:", await page.$eval("#panel", (p) => p.classList.contains("open")), "Following:", await page.$eval("#followBtn", (b) => b.classList.contains("on")), "Search closed:", !(await page.$eval("#suche", (b) => b.classList.contains("open"))));
await page.screenshot({ path: out });
await page.keyboard.press("/"); await page.keyboard.type("eichler"); await page.waitForTimeout(300);
console.log("Departed eichler:", await page.$$eval(".sucheRow", (r) => r.map((x) => x.textContent)));
await page.keyboard.press("Escape");
await page.keyboard.press("/"); await page.keyboard.type("<img src=x onerror=alert(1)>"); await page.waitForTimeout(300);
console.log("HTML input:", await page.$eval("#sucheList", (l) => l.textContent));
await browser.close();
