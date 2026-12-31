// Dev server for the 3D client: serves client/index3d.html + bundle, proxies the WebSocket to a sim server.
// Usage: bun run tools/dev3d.ts   (port 8422, env DEV_PORT; DEV_WS=ws://localhost:8421/ws by default → mock server)
import { join, normalize } from "node:path";
import { WS_PATH } from "../shared/protocol.ts";
import { LANG } from "../shared/i18n.ts";
import { bundle, type Bundle } from "../server/buendel.ts";

const PORT = Number(process.env.DEV_PORT ?? 8422);
const UP = process.env.DEV_WS ?? "ws://localhost:8421/ws";
const ROOT = join(import.meta.dir, "..");
const CLIENT = join(ROOT, "client");

let parts: Bundle["parts"] = new Map(); // [Smaller download] the parts main3d.ts asks for
async function program(): Promise<Response> {
  const r = await bundle(join(CLIENT, "main3d.ts"), LANG, { split: true, minify: false });
  if ("error" in r) { console.error(r.error); return new Response(`console.error(${JSON.stringify("Build failed:\n" + r.error)})`, { status: 503, headers: { "content-type": "text/javascript" } }); }
  parts = r.parts; return new Response(r.entry.js, { headers: { "content-type": "text/javascript", "cache-control": "no-store" } });
}

type Data = { up?: WebSocket; queue: string[] };
Bun.serve<Data, never>({
  port: PORT,
  hostname: "0.0.0.0",
  async fetch(req, srv) {
    const url = new URL(req.url);
    if (url.pathname === WS_PATH) {
      if (srv.upgrade(req, { data: { queue: [] } })) return;
      return new Response("upgrade failed", { status: 400 });
    }
    if (url.pathname === "/" || url.pathname === "/index.html") {
      // like the real server: tell the client the language of the world (THECITY_LANG, default en) before any script runs
      const html = (await Bun.file(join(CLIENT, "index3d.html")).text()).replace(/<html[^>]*>/i, `<html lang="${LANG}">`).replace(/<head>/i, `<head>\n<script>window.__THECITY_LANG__=${JSON.stringify(LANG)};</script>`).replaceAll("@PROGRAM", "/main.js").replaceAll("@PARTS", "");
      return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
    }
    if (url.pathname === "/main.js") return program();
    if (parts.has(url.pathname.slice(1))) return new Response(parts.get(url.pathname.slice(1))!.js, { headers: { "content-type": "text/javascript", "cache-control": "no-store" } });
    if (url.pathname === "/style3d.css") return new Response(Bun.file(join(CLIENT, "style3d.css")), { headers: { "cache-control": "no-store" } });
    if (url.pathname.startsWith("/assets/")) {
      const p = normalize(join(CLIENT, url.pathname));
      if (!p.startsWith(join(CLIENT, "assets"))) return new Response("no", { status: 404 });
      const f = Bun.file(p);
      if (await f.exists()) return new Response(f);
      return new Response("not found", { status: 404 });
    }
    return new Response("not found", { status: 404 });
  },
  websocket: {
    open(ws) {
      const up = new WebSocket(UP);
      ws.data.up = up;
      up.onopen = () => { for (const m of ws.data.queue) up.send(m); ws.data.queue = []; };
      up.onmessage = (ev) => { try { ws.send(ev.data as string); } catch { /* closed */ } };
      up.onclose = () => ws.close();
      up.onerror = () => ws.close();
    },
    message(ws, msg) {
      const up = ws.data.up;
      if (up?.readyState === WebSocket.OPEN) up.send(String(msg)); else ws.data.queue.push(String(msg));
    },
    close(ws) { ws.data.up?.close(); },
  },
});
console.log(`[dev3d] http://0.0.0.0:${PORT}  →  ws ${UP}`);
