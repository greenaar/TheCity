// [Desktop] A window of its own for TheCity (Electron). It shows the page of your server, so it never has to be updated when the game is; what it
// adds: it asks for the fast graphics card, does not fall back to software drawing because of a driver blocklist, keeps running when it is in the
// background, has no browser around it and remembers window, full screen and server address. Build: desktop/build.sh
const { app, BrowserWindow, Menu, ipcMain, shell, dialog } = require("electron");
const fs = require("node:fs"), path = require("node:path");
const { address, sameOrigin, words } = require("./lib.cjs");

app.commandLine.appendSwitch("force_high_performance_gpu");
app.commandLine.appendSwitch("ignore-gpu-blocklist");
app.commandLine.appendSwitch("enable-gpu-rasterization");
app.commandLine.appendSwitch("disable-renderer-backgrounding");

const file = () => path.join(app.getPath("userData"), "settings.json");
let set = {}; const load = () => { try { set = JSON.parse(fs.readFileSync(file(), "utf8")); } catch { set = {}; } }, save = () => { try { fs.mkdirSync(path.dirname(file()), { recursive: true }); fs.writeFileSync(file(), JSON.stringify(set, null, 2)); } catch (e) { console.error("settings", e.message); } };
let win; const T = () => words(app.getLocale()), server = () => address(process.env.THECITY_URL || set.url || "");
/** is a village running at this address? */
async function alive(url) { try { const r = await fetch(new URL("health", url), { signal: AbortSignal.timeout(6000) }), j = await r.json(); return !!(j && j.population !== undefined); } catch { return false; } }

function setup(note) { win.loadFile(path.join(__dirname, "setup.html"), { query: { lang: app.getLocale().slice(0, 2), url: set.url ?? "", note: note ?? "" } }); }
async function open() { const url = server(); if (!url) return setup(); if (!(await alive(url))) return setup("offline"); win.loadURL(url).catch(() => setup("offline")); }

function menu() {
  const t = T(); Menu.setApplicationMenu(Menu.buildFromTemplate([{ label: "TheCity", submenu: [
    { label: t.server, click: () => setup() }, { label: t.reload, accelerator: "CmdOrCtrl+R", click: () => open() }, { label: t.full, accelerator: "F11", click: () => win.setFullScreen(!win.isFullScreen()) },
    { type: "separator" }, { label: t.card, click: card }, { label: t.tools, accelerator: "CmdOrCtrl+Shift+I", click: () => win.webContents.toggleDevTools() }, { type: "separator" }, { label: t.quit, role: "quit" } ] }]));
}
/** which card draws the picture, and does it draw at all? */
async function card() { const i = await app.getGPUInfo("complete").catch(() => ({})), f = app.getGPUFeatureStatus(), a = (i.gpuDevice ?? []).map((g) => `${g.active ? "▶ " : "   "}${g.deviceString || `vendor 0x${(g.vendorId ?? 0).toString(16)}, device 0x${(g.deviceId ?? 0).toString(16)}`}${g.driverVersion ? ` (${g.driverVersion})` : ""}`); dialog.showMessageBox(win, { title: "TheCity", message: T().card, detail: [...a, i.auxAttributes?.glRenderer ?? "", `WebGL: ${f.webgl}`, `WebGL 2: ${f.webgl2}`].filter(Boolean).join("\n") }); }

function create() {
  const b = set.bounds ?? { width: 1440, height: 900 }; win = new BrowserWindow({ ...b, minWidth: 800, minHeight: 500, backgroundColor: "#1d1813", title: "TheCity", autoHideMenuBar: true, fullscreen: !!set.full,
    webPreferences: { preload: path.join(__dirname, "preload.cjs"), contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false, spellcheck: false } });
  const w = win.webContents; w.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: "deny" }; }); // links leave for the real browser
  w.on("will-navigate", (e, url) => { if (sameOrigin(url, server())) return; e.preventDefault(); if (/^https?:/.test(url)) shell.openExternal(url); });
  w.session.setPermissionRequestHandler((_c, what, ok) => ok(what === "fullscreen" || what === "pointerLock"));
  let crashes = 0; w.on("render-process-gone", (_e, d) => { if (d.reason !== "clean-exit") { if (++crashes > 3) setup("offline"); else open(); } });
  win.on("close", () => { set.full = win.isFullScreen(); if (!set.full) set.bounds = win.getNormalBounds(); save(); });
}
// only the address page may talk to the program, never the page of a server
ipcMain.handle("connect", async (e, text) => { if (!e.senderFrame?.url.startsWith("file:")) return "no"; const url = address(String(text ?? "")); if (!url) return "bad"; if (!(await alive(url))) return "offline"; set.url = url; save(); win.loadURL(url).catch(() => setup("offline")); return "ok"; });

if (!app.requestSingleInstanceLock()) app.quit(); else {
  app.on("second-instance", () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.whenReady().then(() => { load(); create(); menu(); open(); }); app.on("window-all-closed", () => app.quit());
}
