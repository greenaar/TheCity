// [Desktop] Small helpers without Electron, so that tools/desktop-check.ts can test them.
/** what somebody types → address of the server, "" when it is none; without a scheme: http at home, https on the internet */
function address(text) {
  let t = String(text).trim(); if (!t) return ""; if (/^(javascript|data|file|about|blob):/i.test(t)) return "";
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(t)) { const h = t.split(/[/:?#]/)[0], home = /^(localhost|\d+(\.\d+){3}|[^.]+)$/i.test(h) || /\.(local|lan|home|internal)$/i.test(h); t = `${home ? "http" : "https"}://${t}`; }
  try { const u = new URL(t); return (u.protocol === "http:" || u.protocol === "https:") && u.hostname ? `${u.origin}${u.pathname.replace(/[^/]*$/, "")}${u.search}` : ""; } catch { return ""; }
}
function sameOrigin(a, b) { try { const x = new URL(a), y = new URL(b); return /^https?:$/.test(x.protocol) && x.origin === y.origin; } catch { return false; } }
/** where the window opens: as it was, or in the middle when that place is on no screen any more (areas = the usable part of every screen) */
function place(b, areas) {
  const n = Number.isFinite; if (!b || !n(b.width) || !n(b.height)) return { width: 1440, height: 900 };
  const width = Math.max(800, Math.round(b.width)), height = Math.max(500, Math.round(b.height));
  // enough of the title bar has to be in reach
  if (n(b.x) && n(b.y) && areas.some((a) => Math.min(b.x + width, a.x + a.width) - Math.max(b.x, a.x) >= 100 && b.y >= a.y - 20 && b.y <= a.y + a.height - 50)) return { x: Math.round(b.x), y: Math.round(b.y), width, height };
  const a = areas[0]; return a ? { width: Math.max(800, Math.min(width, a.width)), height: Math.max(500, Math.min(height, a.height)) } : { width, height };
}
/** the settings file, whatever is in it */
function settings(text) { try { const s = JSON.parse(text); return s && typeof s === "object" && !Array.isArray(s) ? s : {}; } catch { return {}; } }
const W = {
  en: { server: "Choose server …", reload: "Reload", full: "Full screen", bigger: "Larger", smaller: "Smaller", normal: "Normal size", card: "Graphics card", tools: "Developer tools", quit: "Quit", edit: "Edit" },
  de: { server: "Server wählen …", reload: "Neu laden", full: "Vollbild", bigger: "Größer", smaller: "Kleiner", normal: "Normale Größe", card: "Grafikkarte", tools: "Entwicklerwerkzeuge", quit: "Beenden", edit: "Bearbeiten" },
  pl: { server: "Wybierz serwer …", reload: "Odśwież", full: "Pełny ekran", bigger: "Większy", smaller: "Mniejszy", normal: "Zwykły rozmiar", card: "Karta graficzna", tools: "Narzędzia deweloperskie", quit: "Zakończ", edit: "Edycja" },
};
const words = (locale) => W[String(locale).slice(0, 2)] ?? W.en;
module.exports = { address, sameOrigin, place, settings, words };
