// [Desktop] Small helpers without Electron, so that tools/desktop-check.ts can test them.
/** what somebody types → address of the server, "" when it is none; without a scheme: http at home, https on the internet */
function address(text) {
  let t = String(text).trim(); if (!t) return ""; if (/^(javascript|data|file|about|blob):/i.test(t)) return "";
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(t)) { const h = t.split(/[/:?#]/)[0], home = /^(localhost|\d+(\.\d+){3}|[^.]+)$/i.test(h) || /\.(local|lan|home|internal)$/i.test(h); t = `${home ? "http" : "https"}://${t}`; }
  try { const u = new URL(t); return (u.protocol === "http:" || u.protocol === "https:") && u.hostname ? `${u.origin}${u.pathname.replace(/[^/]*$/, "")}${u.search}` : ""; } catch { return ""; }
}
function sameOrigin(a, b) { try { return new URL(a).origin === new URL(b).origin; } catch { return false; } }
const W = { en: { server: "Choose server …", reload: "Reload", full: "Full screen", card: "Graphics card", tools: "Developer tools", quit: "Quit" }, de: { server: "Server wählen …", reload: "Neu laden", full: "Vollbild", card: "Grafikkarte", tools: "Entwicklerwerkzeuge", quit: "Beenden" }, pl: { server: "Wybierz serwer …", reload: "Odśwież", full: "Pełny ekran", card: "Karta graficzna", tools: "Narzędzia deweloperskie", quit: "Zakończ" } };
const words = (locale) => W[String(locale).slice(0, 2)] ?? W.en;
module.exports = { address, sameOrigin, words };
