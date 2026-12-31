// Drives the packed client from the inside, see check.sh: starts the unchanged main.cjs, plays the server and the person in front of it.
const { app, BrowserWindow, Menu, shell } = require("electron"), fs = require("node:fs"), http = require("node:http"), path = require("node:path");
const CASE = process.env.CASE, DATA = process.env.DATA; app.setPath("userData", DATA); const outside = []; shell.openExternal = async (u) => { outside.push(u); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), fail = (m) => { console.log(`CASE ${m}`); app.exit(1); }; process.on("uncaughtException", (e) => fail(`uncaught: ${e.stack}`)); process.on("unhandledRejection", (e) => fail(`unhandled: ${e?.stack ?? e}`));
const ok = (x, what) => { if (!x) throw new Error(what); }, until = async (f, what, ms = 15000) => { for (const end = Date.now() + ms; Date.now() < end; await wait(100)) { try { const v = await f(); if (v) return v; } catch { /* not yet */ } } throw new Error(`${what} (window at ${main()?.webContents.getURL()})`); };
let port, seen = [], slow = 0; const LOGIN = CASE === "login" || CASE === "cancel" || CASE === "redirect", GOOD = `Basic ${Buffer.from("anna:honig").toString("base64")}`;
const server = http.createServer((q, r) => {
  if (CASE === "redirect" && q.headers.host.startsWith("127.")) { r.writeHead(302, { Location: `http://localhost:${port}${q.url}` }); return r.end(); }
  if (LOGIN && q.headers.authorization !== GOOD) { r.writeHead(401, { "WWW-Authenticate": 'Basic realm="village"' }); return r.end("no"); }
  if (q.url === "/health") { r.setHeader("content-type", "application/json"); return r.end('{"population":5}'); }
  seen.push(q.url); setTimeout(() => { r.setHeader("content-type", "text/html"); r.end("<title>village</title><h1>village</h1>"); }, slow);
});
server.on("upgrade", (q, s) => { seen.push(`ws ${q.headers.authorization === GOOD}`); s.destroy(); });
const listen = (p = 0) => new Promise((r) => server.listen(p, () => { port = server.address().port; r(); })), url = (h = "127.0.0.1") => `http://${h}:${port}/`;
const all = () => BrowserWindow.getAllWindows(), main = () => all().find((w) => !w.getParentWindow()), box = () => all().find((w) => w.getParentWindow()), js = (w, c) => w.webContents.executeJavaScript(c, true);
const at = (u) => until(() => main().webContents.getURL().startsWith(u) && !main().webContents.isLoading(), `never came to ${u}`), note = (n) => until(() => { const u = new URL(main().webContents.getURL()); return u.protocol === "file:" && u.searchParams.get("note") === n; }, `no note "${n}"`);
const click = (label) => Menu.getApplicationMenu().items[0].submenu.items.find((i) => i.label === label).click(), saved = () => JSON.parse(fs.readFileSync(path.join(DATA, "settings.json"), "utf8")), settings = (s) => { fs.mkdirSync(DATA, { recursive: true }); fs.writeFileSync(path.join(DATA, "settings.json"), s); };
const dialog = () => until(async () => { const b = box(); return b && !b.webContents.isLoading() && (await js(b, "!!document.querySelector('#yes').textContent")) && b; }, "no question");
const fill = (b, o) => js(b, `for (const [k, v] of Object.entries(${JSON.stringify(o)})) document.getElementById(k).value = v; document.getElementById("yes").click()`).catch(() => {});
const closed = (b) => until(() => b.isDestroyed(), "the question stays open");
const cases = {
  async prompt() { // the god password
    await at(url()); const a = js(main(), 'prompt("Password for god mode:")'), b = await dialog(); ok(await js(b, 'document.getElementById("text").textContent') === "Password for god mode:", "the question is not shown"); ok(await js(b, 'document.getElementById("user").offsetParent === null'), "a name is asked for");
    await fill(b, { pass: "gött&lich" }); ok(await a === "gött&lich", "the answer does not arrive"); const c = js(main(), 'prompt("Again?")'), d = await dialog(); await js(d, 'document.getElementById("no").click()').catch(() => {}); ok(await c === null, "cancelling is not null");
    const e = js(main(), 'prompt("Third")'), f = await dialog(); f.close(); ok(await e === null, "closing the window is not null"); ok(await js(main(), 'typeof thecity + typeof require') === "undefinedundefined", "the page of a server gets too much");
  },
  async login() {
    let b = await dialog(); ok((await js(b, "document.body.textContent")).includes(`127.0.0.1:${port}`), "the server is not named"); ok(await js(b, 'document.getElementById("again").hidden'), "wrong before the first try"); await fill(b, { user: "anna", pass: "falsch" }); await closed(b);
    b = await dialog(); ok(!(await js(b, 'document.getElementById("again").hidden')), "no word about the wrong password"); await fill(b, { user: "anna", pass: "honig" }); await at(url()); ok(seen.includes("/"), "not in the village");
    ok(await js(main(), 'fetch("/health").then((r) => r.status)') === 200, "requests of the page need the login again"); await js(main(), `new WebSocket("ws://127.0.0.1:${port}/ws"); 1`); await until(() => seen.includes("ws true"), "the WebSocket has no login"); click("Reload"); await until(() => seen.filter((x) => x === "/").length > 1, "reload does not arrive"); ok(!box(), "reload asks again");
  },
  async cancel() { const b = await dialog(); await js(b, 'document.getElementById("no").click()').catch(() => {}); await note("login"); await wait(6000); ok(!box(), "it asks again by itself"); },
  async reload() { await at(url()); slow = 700; click("Reload"); await wait(250); click("Reload"); await wait(250); click("Reload"); await wait(3000); ok(main().webContents.getURL() === url(), `after reloading quickly: ${main().webContents.getURL()}`); },
  async redirect() { // on to another address, and that one wants a login
    await fill(await dialog(), { user: "anna", pass: "honig" }); await at(url("localhost")); await js(main(), "window.old = 1; location.reload()").catch(() => {}); await until(() => js(main(), "window.old === undefined"), "the page cannot reload itself"); await js(main(), 'location.href = "/?q=high"').catch(() => {}); await at(`${url("localhost")}?q=high`); ok(!outside.length, `left the window: ${outside}`);
    await js(main(), 'location.href = "http://example.invalid/"').catch(() => {}); await until(() => outside.length === 1, "a foreign page does not go outside"); ok(main().webContents.getURL().startsWith(url("localhost")), "a foreign page opened inside");
  },
  async env() { await at(url()); click("Choose server …"); await note(""); await js(main(), `document.getElementById("url").value = "${url("localhost")}"; document.getElementById("go").click()`); await at(url("localhost")); const n = seen.length; click("Reload"); await until(() => seen.length > n, "no reload"); await at(url("localhost")); ok(saved().url === url("localhost"), "the choice is not kept"); },
  async offscreen() { await at(url()); const b = main().getBounds(); ok(b.x < 1500 && b.y < 900, `outside of every screen: ${JSON.stringify(b)}`); },
  async null() { await until(() => main()?.webContents.getURL().includes("setup.html"), "no window"); },
  async maximised() { await at(url()); await until(() => main().isMaximized(), "not maximised as before"); main().unmaximize(); await until(() => !main().isMaximized(), "stays maximised"); const b = main().getNormalBounds(); ok(Math.abs(b.width - 1000) < 30, `lost its size: ${JSON.stringify(b)}`); main().maximize(); await until(() => main().isMaximized(), "cannot be maximised"); app.removeAllListeners("window-all-closed"); app.on("window-all-closed", () => {}); main().close(); await wait(500); ok(saved().max === true && Math.abs(saved().bounds.width - 1000) < 30, `saved: ${JSON.stringify(saved())}`); },
  async zoom() { await at(url()); click("Larger"); click("Larger"); ok(main().webContents.getZoomLevel() === 1.5, `size ${main().webContents.getZoomLevel()}`); click("Reload"); await wait(1500); ok(main().webContents.getZoomLevel() === 1.5 && saved().zoom === 1.5, "the size gets lost"); click("Normal size"); ok(main().webContents.getZoomLevel() === 0 && saved().zoom === 0, "no way back"); },
  async crash() { await at(url()); for (let i = 0; i < 4; i++) { const n = seen.length; main().webContents.forcefullyCrashRenderer(); if (i < 3) { await until(() => seen.length > n, `no recovery from crash ${i + 1}`); await at(url()); } } await note("crash"); await wait(5000); ok(main().webContents.getURL().startsWith("file:"), "goes on crashing"); },
  async retry() { // the server is only started later
    await note("offline"); ok((await js(main(), 'document.getElementById("url").value')) === url(), "the address is gone"); await wait(5000); await listen(port); await at(url()); ok(saved().url === url(), "the address is not kept");
  },
  async cert() { await until(() => main()?.webContents.getURL().includes("setup.html"), "no window"); const said = async (r) => { main().webContents.session.fetch = async () => { if (r instanceof Error) throw r; return r; }; await js(main(), 'document.getElementById("url").value = "https://village.test"; document.getElementById("go").click()'); await wait(400); return js(main(), 'document.getElementById("note").textContent'); }; ok(/certificate/.test(await said(new Error("net::ERR_CERT_AUTHORITY_INVALID"))), "no word about the certificate"); ok(/Nobody answers/.test(await said(new Error("net::ERR_CONNECTION_REFUSED"))), "no word about the missing server"); await js(main(), 'document.getElementById("url").value = "javascript:1"; document.getElementById("go").click()'); await wait(300); ok(/not an address/.test(await js(main(), 'document.getElementById("note").textContent')), "a bad address is taken"); },
};
(async () => {
  await listen(); const s = { url: url() }; if (CASE === "env") { process.env.THECITY_URL = url(); s.url = "http://old.invalid/"; } if (CASE === "offscreen") s.bounds = { x: 9000, y: 9000, width: 1000, height: 700 }; if (CASE === "maximised") Object.assign(s, { max: true, bounds: { x: 100, y: 100, width: 1000, height: 700 } }); if (CASE === "zoom") s.zoom = 0.5; if (CASE === "cert") delete s.url;
  settings(CASE === "null" ? "null" : JSON.stringify(s)); if (CASE === "retry") await new Promise((r) => server.close(r)); app.commandLine.appendSwitch("lang", "en"); require("./main.cjs"); await app.whenReady();
  await cases[CASE](); console.log("CASE ok"); app.exit(0);
})().catch((e) => fail(e.stack));
