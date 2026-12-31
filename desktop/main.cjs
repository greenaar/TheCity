// [Desktop] A window of its own for TheCity (Electron). It shows the page of your server, so it never has to be updated when the game is; what it
// adds: it asks for the fast graphics card, does not fall back to software drawing because of a driver blocklist, keeps running when it is in the
// background, has no browser around it and remembers window, size of the text and server address. Build: desktop/build.sh, check: desktop/check.sh
const { app, BrowserWindow, Menu, ipcMain, shell, dialog, screen } = require("electron");
const fs = require("node:fs"), path = require("node:path"), { pathToFileURL } = require("node:url");
const { address, sameOrigin, place, settings, words } = require("./lib.cjs");

app.commandLine.appendSwitch("force_high_performance_gpu");
app.commandLine.appendSwitch("ignore-gpu-blocklist");
app.commandLine.appendSwitch("enable-gpu-rasterization");
app.commandLine.appendSwitch("disable-renderer-backgrounding");

const file = () => path.join(app.getPath("userData"), "settings.json"), MAC = process.platform === "darwin", PREFS = { preload: path.join(__dirname, "preload.cjs"), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false };
let set = {}; const load = () => { try { set = settings(fs.readFileSync(file(), "utf8")); } catch { set = {}; } }, save = () => { try { fs.mkdirSync(path.dirname(file()), { recursive: true }); fs.writeFileSync(file(), JSON.stringify(set, null, 2)); } catch (e) { console.error("settings", e.message); } };
let win, picked = "", turn = 0, heading = "", asking = null; const tried = new Set(), gone = () => !win || win.isDestroyed();
const T = () => words(app.getLocale()), server = () => picked || address(process.env.THECITY_URL || set.url || ""); // what was picked in the window counts more than the environment
/** what is at this address: a village (ok), something that wants a login first, a certificate nobody vouches for, or nothing. Asked through the window's session: same proxy, same certificates */
async function reach(url) {
  try { const r = await win.webContents.session.fetch(new URL("health", url).href, { signal: AbortSignal.timeout(6000), credentials: "omit", cache: "no-store" }); if (r.status === 401) return "login"; const j = await r.json(); return j && j.population !== undefined ? "ok" : "offline"; }
  catch (e) { return /ERR_CERT/.test(`${e?.message} ${e?.cause?.message}`) ? "cert" : "offline"; }
}
const LANG = () => app.getLocale().slice(0, 2);
function setup(note) { turn++; if (!gone()) win.loadFile(path.join(__dirname, "setup.html"), { query: { lang: LANG(), url: server(), note: note ?? "" } }).catch(() => {}); }
/** a page that was only overtaken by the next one (reloading twice) is no failure */
function show(url) { const me = ++turn; heading = url; tried.clear(); win.loadURL(url).catch((e) => { if (me === turn && e.errno !== -3) setup("offline"); }); }
async function open() { const url = server(), me = ++turn; if (!url) return setup(); const r = await reach(url); if (me !== turn || gone()) return; if (r === "ok" || r === "login") show(url); else setup(r); }

/** a small window with a question of its own: Electron has no prompt(), and none for the login of a server either. → text, { user, pass }, or null */
function ask(kind, text, again) {
  if (asking || gone()) return Promise.resolve(null);
  return new Promise((done) => {
    let value = null; const a = new BrowserWindow({ parent: win, modal: true, useContentSize: true, width: 440, height: kind === "login" ? 330 : 230, resizable: false, minimizable: false, maximizable: false, fullscreenable: false, backgroundColor: "#1d1813", title: "TheCity", webPreferences: PREFS });
    if (!MAC) a.setMenu(null); asking = { id: a.webContents.id, answer: (v) => { value = v; a.close(); } }; a.on("closed", () => { asking = null; done(value); });
    a.loadFile(path.join(__dirname, "ask.html"), { query: { lang: LANG(), kind, text, again: again ? "1" : "" } }).catch(() => a.close());
  });
}

function zoom(step) { set.zoom = step ? Math.max(-3, Math.min(4, (Number(set.zoom) || 0) + step)) : 0; win.webContents.setZoomLevel(set.zoom); save(); }
function menu() {
  const t = T(), key = (accelerator, click) => ({ label: accelerator, accelerator, click, visible: false, acceleratorWorksWhenHidden: true });
  Menu.setApplicationMenu(Menu.buildFromTemplate([{ label: "TheCity", submenu: [
    { label: t.server, click: () => setup() }, { label: t.reload, accelerator: "CmdOrCtrl+R", click: () => open() }, { label: t.full, accelerator: "F11", click: () => win.setFullScreen(!win.isFullScreen()) },
    { type: "separator" }, { label: t.bigger, accelerator: "CmdOrCtrl+Plus", click: () => zoom(0.5) }, { label: t.smaller, accelerator: "CmdOrCtrl+-", click: () => zoom(-0.5) }, { label: t.normal, accelerator: "CmdOrCtrl+0", click: () => zoom(0) }, key("CmdOrCtrl+=", () => zoom(0.5)), key("CmdOrCtrl+numadd", () => zoom(0.5)), key("CmdOrCtrl+numsub", () => zoom(-0.5)),
    { type: "separator" }, { label: t.card, click: card }, { label: t.tools, accelerator: "CmdOrCtrl+Shift+I", click: () => win.webContents.toggleDevTools() }, { type: "separator" }, ...(MAC ? [{ role: "hide" }, { role: "hideOthers" }] : []), { label: t.quit, role: "quit" } ] },
    // on macOS the keys for copying and pasting only work when a menu has them
    ...(MAC ? [{ label: t.edit, submenu: ["undo", "redo", "cut", "copy", "paste", "selectAll"].map((role) => ({ role })) }, { role: "windowMenu" }] : [])]));
}
/** which card draws the picture, and does it draw at all? */
async function card() { const i = await app.getGPUInfo("complete").catch(() => ({})), f = app.getGPUFeatureStatus(), a = (i.gpuDevice ?? []).map((g) => `${g.active ? "▶ " : "   "}${g.deviceString || `vendor 0x${(g.vendorId ?? 0).toString(16)}, device 0x${(g.deviceId ?? 0).toString(16)}`}${g.driverVersion ? ` (${g.driverVersion})` : ""}`); if (!gone()) dialog.showMessageBox(win, { title: "TheCity", message: T().card, detail: [...a, i.auxAttributes?.glRenderer ?? "", `WebGL: ${f.webgl}`, `WebGL 2: ${f.webgl2}`].filter(Boolean).join("\n") }); }

function create() {
  win = new BrowserWindow({ ...place(set.bounds, screen.getAllDisplays().map((d) => d.workArea)), minWidth: 800, minHeight: 500, backgroundColor: "#1d1813", title: "TheCity", icon: path.join(__dirname, "icon.png"), autoHideMenuBar: true, fullscreen: !!set.full,
    webPreferences: { ...PREFS, backgroundThrottling: false } });
  if (set.max && !set.full) win.maximize();
  const w = win.webContents, here = (url) => sameOrigin(url, server()) || sameOrigin(url, w.getURL()); // the server may have sent us on, for example from http to https
  w.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: "deny" }; }); // links leave for the real browser
  w.on("will-navigate", (e, url) => { if (here(url)) return; e.preventDefault(); if (/^https?:/.test(url)) shell.openExternal(url); });
  w.on("did-start-navigation", (d) => { if (d.isMainFrame) heading = d.url; }); w.on("did-redirect-navigation", (d) => { if (d.isMainFrame) heading = d.url; });
  w.on("did-navigate", () => w.setZoomLevel(Number(set.zoom) || 0));
  w.on("login", async (e, d, info, answer) => { // only for the server itself (or a proxy on the way), not for a picture from somewhere else
    if (!info.isProxy && !here(d.url) && !sameOrigin(d.url, heading)) return;
    e.preventDefault(); const who = `${info.host}:${info.port}`, a = await ask("login", who, tried.has(who)); tried.add(who);
    if (a) answer(a.user, a.pass); else { answer(); setup("login"); }
  });
  w.session.setPermissionRequestHandler((_c, what, ok) => ok(what === "fullscreen" || what === "pointerLock"));
  let crashes = []; w.on("render-process-gone", (_e, d) => { if (d.reason === "clean-exit") return; const now = Date.now(); crashes = [...crashes.filter((x) => now - x < 120_000), now]; if (crashes.length > 3) { crashes = []; setup("crash"); } else open(); });
  win.on("close", () => { set.full = win.isFullScreen(); if (!set.full) { set.max = win.isMaximized(); set.bounds = win.getNormalBounds(); } save(); });
}
// only our own pages may talk to the program; the page of a server can do one thing, ask for a line of text
const own = (e) => !!e.senderFrame?.url.startsWith(pathToFileURL(`${__dirname}${path.sep}`).href);
ipcMain.handle("connect", async (e, text) => {
  if (!own(e)) return "no"; const url = address(String(text ?? "")), me = ++turn; if (!url) return "bad"; const r = await reach(url); if (me !== turn || gone()) return "no"; if (r !== "ok" && r !== "login") return r;
  if (url !== server()) { picked = set.url = url; save(); } show(url); return "ok";
});
ipcMain.on("answer", (e, v) => { if (own(e) && asking?.id === e.sender.id) asking.answer(v && typeof v === "object" ? { user: String(v.user ?? ""), pass: String(v.pass ?? "") } : typeof v === "string" ? v : null); });
ipcMain.on("prompt", async (e, text) => { let v = null; if (!gone() && e.senderFrame === win.webContents.mainFrame) v = await ask("prompt", String(text ?? "").slice(0, 400)); try { e.returnValue = v; } catch { /* the page is gone */ } });

if (!app.requestSingleInstanceLock()) app.quit(); else {
  app.on("second-instance", () => { if (!gone()) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.whenReady().then(() => { load(); create(); menu(); open(); }); app.on("window-all-closed", () => app.quit());
}
