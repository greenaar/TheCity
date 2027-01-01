// Client for the Spark's shared vLLM server (OpenAI-compatible).
// The server is shared with other services of the user: we keep at most MAX_CONCURRENT
// requests in flight, use small max_tokens, time out, and back off after errors.
import type { LlmView } from "../../shared/protocol.ts";

/** apiKey: sent as `Authorization: Bearer …` only when set — local servers (vLLM,
 *  Splash) ignore it, remote gateways (OpenRouter) require it. */
export interface LlmOpts { name: string; url: string; model: string; apiKey?: string; fallback?: Llm }

const MAX_CONCURRENT = 3;

// [LLM capture] every request + answer is appended to data/llm-capture.jsonl (purpose, prompts, params,
// answer, tokens, latency): usage analysis and a possible distillation dataset. Past 1 GB the older half is dropped.
import { appendFile, rename, stat } from "node:fs/promises";
import { createReadStream, createWriteStream } from "node:fs"; import { pipeline } from "node:stream/promises";
export const CAPTURE = { file: "", maxBytes: 1024 ** 3, off: false };
function callerTag(): string {
  const st = (new Error().stack ?? "").split("\n").slice(2);
  for (const l of st) {
    const m = l.match(/\/server\/(?:ai\/)?([\w-]+)\.ts/);
    if (m && m[1] !== "llm") { const fn = l.match(/at (?:async )?([\w.<>]+) /)?.[1]; return fn ? `${m[1]}:${fn.split(".").pop()}` : m[1]!; }
  }
  return "?";
}
function hostOf(url: string): string {
  try { return new URL(url).host; } catch { return url; }
}
// LLM_DEBUG=1: one line per request (ok or failed) with timings and tokens. LLM_DEBUG=2: also the request and response text.
let debugLevel = Number(process.env.LLM_DEBUG) || 0;
/** runtime switch from the game menu (0 off, 1 requests, 2 deep) */
export function setLlmDebug(level: number) { debugLevel = level; }
export function getLlmDebug() { return debugLevel; }
function fmtRequest(body: any): string {
  return (body.messages ?? []).map((m: any) => `[${m.role}] ${m.content}`).join("\n");
}
function debugLog(who: string, body: any, o: { ms: number; waitMs: number; usage?: any; text?: string | null; err?: string }) {
  if (!debugLevel) return;
  const u = o.usage;
  const tok = u ? `, tokens ${u.prompt_tokens}/${u.completion_tokens}` : "";
  const tps = u?.completion_tokens && o.ms ? `, ${(u.completion_tokens / (o.ms / 1000)).toFixed(1)} tok/s` : "";
  const deep = debugLevel >= 2 ? `\nrequest: ${fmtRequest(body)}\nresponse: ${o.err ?? o.text ?? ""}` : "";
  console.log(`${who} ${o.err ? "FAILED" : "ok"} ${o.ms} ms (wait ${o.waitMs} ms${tok}${tps})${deep}`);
}

let capChecked = 0;

// [LLM stats] in-memory record of the last calls, served to the overview tab "LLM" (llmView)
const STARTED = Date.now();
const MAX_RECS = 2000;
type LlmRec = { t: number; client: string; model: string; tag: string; status: string; ms: number; waitMs: number; tokIn?: number; tokOut?: number };
const recs: LlmRec[] = [];
function record(r: LlmRec) {
  recs.push(r);
  if (recs.length > MAX_RECS) recs.splice(0, recs.length - MAX_RECS);
}
const pct = (xs: number[], q: number) => { if (!xs.length) return 0; const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(q * (s.length - 1)))]!; };
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
export function llmView(): LlmView {
  const okRecs = recs.filter((r) => r.status === "ok");
  const count = (st: string) => recs.filter((r) => r.status === st).length;
  const clientKey = (r: LlmRec) => `${r.client}\u0000${r.model}`;
  const byClient = new Map<string, LlmRec[]>();
  for (const r of recs) byClient.set(clientKey(r), [...(byClient.get(clientKey(r)) ?? []), r]);
  const clients = [...byClient.values()].map((rs) => {
    const oks = rs.filter((r) => r.status === "ok");
    const tokOut = oks.reduce((n, r) => n + (r.tokOut ?? 0), 0);
    const secs = oks.reduce((n, r) => n + r.ms, 0) / 1000;
    return { name: rs[0]!.client, model: rs[0]!.model, requests: rs.length, ok: oks.length, errors: rs.length - oks.length, p50: pct(oks.map((r) => r.ms), 0.5), p95: pct(oks.map((r) => r.ms), 0.95), avgWait: Math.round(mean(rs.map((r) => r.waitMs))), tokIn: oks.reduce((n, r) => n + (r.tokIn ?? 0), 0), tokOut, tokPerSec: secs > 0 ? Math.round((tokOut / secs) * 10) / 10 : 0 };
  });
  const byTag = new Map<string, LlmRec[]>();
  for (const r of recs) byTag.set(r.tag, [...(byTag.get(r.tag) ?? []), r]);
  const tags = [...byTag.entries()].map(([tag, rs]) => ({ tag, n: rs.length, p50: pct(rs.filter((r) => r.status === "ok").map((r) => r.ms), 0.5), errors: rs.filter((r) => r.status !== "ok").length })).sort((a, b) => b.n - a.n).slice(0, 12);
  const recent = recs.slice(-40).reverse().map((r) => ({ t: r.t, client: r.client, tag: r.tag, status: r.status, ms: r.ms, waitMs: r.waitMs, tokOut: r.tokOut, tokPerSec: r.tokOut && r.ms ? Math.round((r.tokOut / (r.ms / 1000)) * 10) / 10 : undefined }));
  return { since: STARTED, total: recs.length, ok: okRecs.length, errors: count("error"), timeouts: count("timeout"), backoff: count("backoff"), clients, tags, recent };
}
/** a log that has grown past `max` bytes keeps its newer half (whole lines); the copy is made beside it, so a crash loses nothing */
export async function trimLog(file: string, max: number): Promise<boolean> {
  const z = await stat(file).catch(() => null); if (!z || z.size <= max) return false;
  const from = z.size - Math.floor(max / 2), head = new Uint8Array(await Bun.file(file).slice(from, Math.min(z.size, from + 4_000_000)).arrayBuffer()), nl = head.indexOf(10); if (nl < 0) return false;
  const tmp = file + ".tmp"; await pipeline(createReadStream(file, { start: from + nl + 1 }), createWriteStream(tmp)); /* not Bun.write(slice): Bun 1.4.5 copies the whole file */ await rename(tmp, file); console.log(`[ai] ${file.split("/").pop()}: the older half was dropped (over ${Math.round(max / 1024 ** 2)} MB)`); return true;
}
async function capture(rec: object) {
  if (!CAPTURE.file || CAPTURE.off) return;
  try {
    if (Date.now() - capChecked > 600_000) { capChecked = Date.now(); await trimLog(CAPTURE.file, CAPTURE.maxBytes); }
    await appendFile(CAPTURE.file, JSON.stringify(rec) + "\n");
  } catch { /* never break the sim for logging */ }
}

export class Llm {
  private active = 0;
  private queue: (() => void)[] = [];
  private downUntil = 0;
  private fails = 0;
  stats = { requests: 0, errors: 0, ms: 0 };

  constructor(private o: LlmOpts) {}

  get available() { return Date.now() >= this.downUntil; }
  get busy() { return this.active + this.queue.length; }

  private async slot<T>(fn: () => Promise<T>): Promise<T> {
    if (this.active >= MAX_CONCURRENT) await new Promise<void>((res) => this.queue.push(res));
    this.active++;
    try { return await fn(); } finally {
      this.active--;
      this.queue.shift()?.();
    }
  }

  private async post(body: object, timeoutMs: number): Promise<any> {
    const tag = callerTag(), tq = performance.now(); // [LLM capture]
    const who = `[ai] ${this.o.name} LLM (${this.o.model} @ ${hostOf(this.o.url)}, key ${this.o.apiKey ? "yes" : "NO"})`;
    if (!this.available) { void capture({ ts: Date.now(), llm: this.o.name, tag, status: "backoff" }); record({ t: Date.now(), client: this.o.name, model: this.o.model, tag, status: "backoff", ms: 0, waitMs: 0 }); throw new Error(`${this.o.name} llm backoff`); }
    return this.slot(async () => {
      const t0 = performance.now();
      this.stats.requests++;
      try {
        // chat_template_kwargs is a vLLM/Splash local-server knob; remote
        // gateways (OpenRouter) may reject unknown fields, so send it only
        // to local addresses.
        const isLocal = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\]|host\.docker\.internal)(:|\/)/.test(this.o.url);
        const res = await fetch(`${this.o.url}/chat/completions`, {
          method: "POST",
          headers: { "content-type": "application/json", ...(this.o.apiKey ? { authorization: `Bearer ${this.o.apiKey}` } : {}) },
          body: JSON.stringify({
            model: this.o.model,
            ...(isLocal ? { chat_template_kwargs: { enable_thinking: false } } : {}),
            // Ollama ignores chat_template_kwargs; LLM_REASONING_EFFORT=none turns reasoning off there
            ...(process.env.LLM_REASONING_EFFORT ? { reasoning_effort: process.env.LLM_REASONING_EFFORT } : {}),
            ...body,
          }),
          signal: AbortSignal.timeout(timeoutMs),
        });
        if (!res.ok) throw new Error(`llm HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
        const j = await res.json();
        this.fails = 0;
        this.stats.ms += performance.now() - t0;
        debugLog(who, body, { ms: Math.round(performance.now() - t0), waitMs: Math.round(t0 - tq), usage: j.usage, text: j.choices?.[0]?.message?.content ?? null });
        record({ t: Date.now(), client: this.o.name, model: this.o.model, tag, status: "ok", ms: Math.round(performance.now() - t0), waitMs: Math.round(t0 - tq), tokIn: j.usage?.prompt_tokens, tokOut: j.usage?.completion_tokens });
        void capture({ ts: Date.now(), llm: this.o.name, tag, model: this.o.model, status: "ok", req: body, out: j.choices?.[0]?.message?.content ?? null, top: j.choices?.[0]?.logprobs?.content?.[0]?.top_logprobs?.slice(0, 8), usage: j.usage, finish: j.choices?.[0]?.finish_reason, ms: Math.round(performance.now() - t0), waitMs: Math.round(t0 - tq), timeoutMs }); // [LLM capture]
        return j;
      } catch (e) {
        this.stats.errors++;
        this.fails++;
        const timedOut = String(e).includes("TimeoutError") || String(e).includes("timed out");
        debugLog(who, body, { ms: Math.round(performance.now() - t0), waitMs: Math.round(t0 - tq), err: String(e).slice(0, 200) });
        record({ t: Date.now(), client: this.o.name, model: this.o.model, tag, status: timedOut ? "timeout" : "error", ms: Math.round(performance.now() - t0), waitMs: Math.round(t0 - tq) });
        void capture({ ts: Date.now(), llm: this.o.name, tag, model: this.o.model, status: timedOut ? "timeout" : "error", err: String(e).slice(0, 200), req: body, ms: Math.round(performance.now() - t0), waitMs: Math.round(t0 - tq), timeoutMs }); // [LLM capture]
        console.error(`${who} failed after ${Math.round(performance.now() - t0)} ms (${this.fails} in a row): ${String(e).slice(0, 200)}`);
        // back off: 5 s, 10 s, 20 s … max 5 min
        const pause = Math.min(300_000, 5000 * 2 ** Math.min(6, this.fails - 1));
        this.downUntil = Date.now() + pause;
        console.error(`${who} paused for ${pause / 1000} s`);
        throw e;
      }
    });
  }

  /** plain chat completion, returns the text; on failure retried once on `fallback` if configured */
  async chat(system: string, user: string, maxTokens: number, timeoutMs = 8000, temperature = 0.8): Promise<string> {
    try {
      const j = await this.post({
        messages: [{ role: "system", content: system }, { role: "user", content: user }],
        max_tokens: maxTokens, temperature,
      }, timeoutMs);
      return String(j.choices?.[0]?.message?.content ?? "");
    } catch (e) {
      const fb = this.o.fallback;
      if (!fb) throw e;
      console.warn(`[ai] ${this.o.name} LLM failed: ${String(e).slice(0, 160)} → retry on ${fb.o.name} LLM`);
      return fb.chat(system, user, maxTokens, timeoutMs, temperature);
    }
  }

  /**
   * One forward pass, read the probability of each option letter from the logprobs of the
   * first generated token ("letter readout"). Returns normalised probabilities per letter.
   */
  async letterProbs(system: string, user: string, letters: string[], timeoutMs = 4000): Promise<Record<string, number>> {
    const j = await this.post({
      messages: [{ role: "system", content: system }, { role: "user", content: user }],
      max_tokens: 1, temperature: 0, logprobs: true, top_logprobs: 20,
    }, timeoutMs);
    const top: { token: string; logprob: number }[] = j.choices?.[0]?.logprobs?.content?.[0]?.top_logprobs ?? [];
    const p: Record<string, number> = {};
    for (const L of letters) p[L] = 0;
    for (const t of top) {
      const k = t.token.trim().replace(/[).:]/g, "").toUpperCase();
      if (k in p) p[k] += Math.exp(t.logprob);
    }
    const sum = Object.values(p).reduce((a, b) => a + b, 0);
    if (sum < 1e-4) throw new Error("no letter in logprobs");
    for (const L of letters) p[L] /= sum;
    return p;
  }
}

/** Tolerant JSON extraction for small-model output: repairs bad escapes, trailing commas, truncation. */
export function looseJson(txt: string): any {
  const start = txt.indexOf("{");
  if (start < 0) return null;
  let s = txt.slice(start);
  const end = s.lastIndexOf("}");
  const tryParse = (x: string) => { try { return JSON.parse(x); } catch { return undefined; } };
  if (end >= 0) { const r = tryParse(s.slice(0, end + 1)); if (r !== undefined) return r; }
  // repairs: invalid escapes (\' etc.), typographic quotes as delimiters, trailing commas
  s = s.replace(/\\(?!["\\/bfnrtu])/g, "").replace(/,\s*([\]}])/g, "$1");
  const e2 = s.lastIndexOf("}");
  if (e2 >= 0) { const r = tryParse(s.slice(0, e2 + 1)); if (r !== undefined) return r; }
  // truncated: cut after the last complete object and close open brackets
  const lastObj = s.lastIndexOf("}");
  if (lastObj >= 0) {
    let t = s.slice(0, lastObj + 1);
    const stack: string[] = []; let inStr = false;
    for (let i = 0; i < t.length; i++) {
      const ch = t[i];
      if (inStr) { if (ch === "\\") i++; else if (ch === '"') inStr = false; continue; }
      if (ch === '"') inStr = true; else if (ch === "{" || ch === "[") stack.push(ch); else if (ch === "}" || ch === "]") stack.pop();
    }
    t += stack.reverse().map((c) => (c === "{" ? "}" : "]")).join("");
    const r = tryParse(t); if (r !== undefined) return r;
  }
  // last resort for dialogues: pick "wer"/"text" pairs
  const zeilen = [...s.matchAll(/"wer"\s*:\s*"([^"]*)"\s*,\s*"text"\s*:\s*"((?:[^"\\]|\\.)*)"/g)].map((m) => ({ wer: m[1], text: m[2] }));
  return zeilen.length ? { zeilen } : null;
}
