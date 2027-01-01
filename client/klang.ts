// [Sound] The sound of the village, made in the browser (WebAudio, no sound files). Off until somebody turns it on (button in the top bar;
// the choice is kept in localStorage). What is heard and how loud: klang-mix.ts. A closer look makes it louder.
import type { BandView, Building, RiverView } from "../shared/protocol.ts";
import { here, riverAt } from "../shared/river.ts";
import { ico } from "./icons.ts";
import { mix, strokes, type Ear, type Layer } from "./klang-mix.ts";
import type { AgentView } from "./state.ts";
import { T } from "./text/klang.ts";

const KEY = "thecity.sound", LAYERS: Layer[] = ["wind", "rain", "river", "birds", "crickets", "mill", "smithy", "inn", "stage", "crowd", "band"];
export interface Scene { x: number; z: number; dist: number; minute: number; season: Ear["season"]; rain: boolean; wind?: number; perHour: number; buildings: Building[]; agents: Map<string, AgentView>; river?: RiverView; stage?: { x: number; y: number; on: boolean }; /** [Band] */ band?: BandView; /** [Bell foundry] */ bells?: { f: number }[]; known?: boolean; forest?: number; mapW: number }

let on = localStorage.getItem(KEY) === "1", ctx: AudioContext | undefined, master: GainNode, G: Record<Layer, GainNode>, noise: AudioBuffer;
let lastMinute = -1, lastCalc = 0, tolledDay = "", next: Partial<Record<Layer, number>> = {}, level: Record<Layer, number> | undefined;
let btn: HTMLButtonElement | undefined, playing: BandView | undefined;

export function initKlang() {
  btn = document.createElement("button"); btn.id = "klangBtn"; btn.className = "tb only"; const dash = document.getElementById("dashBtn");
  if (dash?.parentElement) dash.parentElement.insertBefore(btn, dash); else document.getElementById("topbar")?.appendChild(btn);
  btn.onclick = () => { on = !on; localStorage.setItem(KEY, on ? "1" : "0"); if (on) start(); else void ctx?.suspend(); label(); };
  label();
  if (on) { const go = () => { if (on) start(); removeEventListener("pointerdown", go); removeEventListener("keydown", go); }; addEventListener("pointerdown", go); addEventListener("keydown", go); } // browsers want a click first
}
function label() { if (!btn) return; btn.title = on ? T.off : T.on; btn.setAttribute("aria-pressed", String(on)); btn.classList.toggle("on", on); btn.setAttribute("aria-label", T.label); btn.innerHTML = ico(on ? "sound" : "mute"); }

function start() {
  if (ctx) { void ctx.resume(); return; }
  ctx = new AudioContext(); const comp = ctx.createDynamicsCompressor(); master = ctx.createGain(); master.gain.value = 0.55; master.connect(comp).connect(ctx.destination);
  noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate); const d = noise.getChannelData(0); let b = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; b = (b + 0.02 * w) / 1.02; d[i] = b * 2.2 + w * 0.12; }
  G = Object.fromEntries(LAYERS.map((l) => { const g = ctx!.createGain(); g.gain.value = 0; g.connect(master); return [l, g]; })) as typeof G;
  bed("wind", "lowpass", 420, 0.4, 0.13, 160); bed("rain", "highpass", 1800, 0.3, 0.6, 200); bed("river", "bandpass", 700, 0.6, 0.35, 240); bed("crowd", "bandpass", 520, 1.4, 2.3, 180); bed("inn", "bandpass", 380, 1.2, 1.7, 120);
}
/** a steady noise through a filter that breathes a little */
function bed(l: Layer, type: BiquadFilterType, f: number, q: number, rate: number, depth: number) {
  const s = ctx!.createBufferSource(); s.buffer = noise; s.loop = true; const fl = ctx!.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const o = ctx!.createOscillator(), og = ctx!.createGain(); o.frequency.value = rate; og.gain.value = depth; o.connect(og).connect(fl.frequency); o.start(); s.connect(fl).connect(G[l]); s.start(0, Math.random() * 2);
}
/** one note with a soft start and end */
function tone(out: AudioNode, f: number, at: number, dur: number, vol: number, type: OscillatorType = "sine", to = f) {
  const o = ctx!.createOscillator(), g = ctx!.createGain(); o.type = type; o.frequency.setValueAtTime(f, at); if (to !== f) o.frequency.exponentialRampToValueAtTime(to, at + dur);
  g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(vol, at + Math.min(0.02, dur / 4)); g.gain.exponentialRampToValueAtTime(0.0001, at + dur); o.connect(g).connect(out); o.start(at); o.stop(at + dur + 0.05);
}
function thud(out: AudioNode, at: number, f: number, dur: number, vol: number) { const s = ctx!.createBufferSource(), fl = ctx!.createBiquadFilter(), g = ctx!.createGain(); s.buffer = noise; fl.type = "bandpass"; fl.frequency.value = f; fl.Q.value = 2; g.gain.setValueAtTime(vol, at); g.gain.exponentialRampToValueAtTime(0.0001, at + dur); s.connect(fl).connect(g).connect(out); s.start(at, Math.random() * 2, dur + 0.05); }
function bell(at: number, f: number, vol: number) { for (const [k, v, d] of [[0.5, 0.5, 5], [1, 1, 4], [1.19, 0.5, 3], [1.5, 0.35, 2.4], [2, 0.45, 2], [2.74, 0.2, 1.2]] as const) tone(master, f * k, at, d, vol * v * 0.22); }

// [Band] The tunes of the village band: [semitones above G, beats]; -99 = a rest. One round after the other, the voices enter with the drum.
type Tune = { beat: number; low: number; notes: [number, number][]; drum: number };
const TUNES: Record<NonNullable<BandView["now"]>, Tune> = {
  // a slow waltz
  wedding: { beat: 0.42, low: 3, drum: 0.5, notes: [[7, 2], [9, 1], [11, 2], [12, 1], [14, 2], [12, 1], [11, 3], [9, 2], [11, 1], [12, 2], [9, 1], [7, 3], [-99, 3], [7, 2], [9, 1], [11, 2], [14, 1], [16, 2], [14, 1], [12, 3], [11, 1], [9, 1], [6, 1], [7, 3], [7, 2], [-99, 1]] },
  // a lament in minor
  funeral: { beat: 0.95, low: 4, drum: 0.25, notes: [[0, 2], [3, 1], [2, 1], [0, 2], [-5, 2], [0, 1], [2, 1], [3, 2], [5, 2], [3, 1], [2, 1], [0, 4], [7, 2], [5, 1], [3, 1], [2, 2], [3, 1], [0, 1], [-1, 2], [0, 4]] },
  // a fast reel
  feast: { beat: 0.17, low: 4, drum: 0.9, notes: [[0, 1], [4, 1], [7, 1], [4, 1], [9, 1], [7, 1], [4, 1], [2, 1], [0, 1], [4, 1], [7, 1], [12, 1], [11, 1], [9, 1], [7, 2], [12, 1], [11, 1], [9, 1], [7, 1], [9, 1], [7, 1], [4, 1], [2, 1], [0, 1], [2, 1], [4, 1], [2, 1], [0, 2], [0, 2]] },
  concert: { beat: 0.3, low: 4, drum: 0.6, notes: [[0, 1], [2, 1], [4, 2], [7, 2], [9, 1], [7, 1], [4, 2], [2, 1], [4, 1], [5, 2], [9, 2], [7, 3], [-99, 1], [12, 2], [11, 1], [9, 1], [7, 2], [4, 2], [5, 1], [4, 1], [2, 2], [0, 3], [-99, 1]] },
  practice: { beat: 0.34, low: 4, drum: 0.4, notes: [[0, 1], [2, 1], [4, 2], [7, 2], [9, 1], [7, 1], [4, 2], [-99, 2], [0, 1], [2, 1], [4, 2], [8, 1], [7, 1], [-99, 3]] },
};
let bar = { at: 0, i: 0, beats: 0, k: "" };
/** plays ahead of the clock, note by note; a band that has not practised much is out of tune now and then */
function bandPlay(now: number, b: BandView) {
  const k = b.now!, u = TUNES[k], R = Math.random, off = (1 - b.skill / 100) * (k === "practice" ? 1.6 : 1); if (bar.k !== k || bar.at < now - 1) bar = { at: now + 0.1, i: 0, beats: 0, k }; const kinds = new Set(b.on?.map((o) => o.play));
  while (bar.at < now + 0.7) { const [n, len] = u.notes[bar.i % u.notes.length]!, d = len * u.beat, f = 392 * 2 ** ((n + (R() < off * 0.16 ? (R() < 0.5 ? 1 : -1) * R() : 0)) / 12), t = bar.at + R() * off * 0.05;
    if (n > -99) { if (kinds.has("fiddle")) { tone(G.band, f, t, d * 1.05, 0.1, "sawtooth"); tone(G.band, f * 1.004, t, d, 0.05, "triangle"); } if (kinds.has("flute")) tone(G.band, f * 2, t + 0.02, d * 0.9, 0.07); if (kinds.has("voice")) { tone(G.band, f / 2, t, d * 1.1, 0.09, "triangle"); if (len > 1) tone(G.band, f / 2 * 1.26, t, d, 0.04, "triangle"); } if (kinds.size === 1 && kinds.has("drum")) tone(G.band, f, t, d, 0.05, "triangle"); }
    if (bar.beats % u.low === 0) tone(G.band, 98 * 2 ** (((n > -99 ? n : 0) % 12 === 9 ? 2 : 0) / 12), bar.at, u.beat * u.low * 0.8, 0.1, "triangle"); if (kinds.has("drum") && (bar.beats % u.low === 0 || R() < 0.3)) thud(G.band, bar.at, k === "funeral" ? 110 : 190, 0.16, u.drum); bar.at += d; bar.beats += len; bar.i++; }
}

const SONG = [392, 440, 494, 587, 659, 587, 494, 440, 392, 494, 587, 784, 659, 587, 494, 440];
function events(now: number, v: Record<Layer, number>, season: Scene["season"]) {
  const due = (l: Layer, min: number, gap: () => number) => { if (v[l] < min || now < (next[l] ?? 0)) return false; next[l] = now + gap(); return true; }, R = Math.random, t = now + 0.05;
  if (due("birds", 0.02, () => 0.7 + R() * 3.5 / Math.max(0.2, v.birds * 2))) { const f = 2200 + R() * 2200, n = 2 + Math.floor(R() * 5), up = R() < 0.5; if (season === "spring" && R() < 0.12) { tone(G.birds, 660, t, 0.22, 0.25); tone(G.birds, 523, t + 0.32, 0.3, 0.25); } /* cuckoo */ else for (let i = 0; i < n; i++) tone(G.birds, f * (1 + R() * 0.15), t + i * (0.09 + R() * 0.05), 0.07, 0.16, "sine", f * (up ? 1.35 : 0.8)); }
  if (due("crickets", 0.02, () => 0.55 + R() * 0.5)) for (let i = 0; i < 3; i++) tone(G.crickets, 4300 + R() * 200, t + i * 0.06, 0.04, 0.12, "triangle");
  if (due("mill", 0.03, () => 0.92)) { thud(G.mill, t, 240, 0.16, 0.8); thud(G.mill, t + 0.46, 900, 0.3, 0.25); }
  if (due("smithy", 0.03, () => (R() < 0.18 ? 2.6 : 0.62))) { tone(G.smithy, 1850, t, 0.45, 0.3, "triangle"); tone(G.smithy, 2790, t, 0.25, 0.18); tone(G.smithy, 1900, t + 0.2, 0.18, 0.08, "triangle"); }
  if (due("inn", 0.05, () => 0.28)) { const i = Math.floor(now / 0.28) % 32; if (i < 24 && i % 4 !== 3) tone(G.inn, SONG[i % 16]! / 1, t, 0.26, 0.12, "triangle"); if (R() < 0.03) thud(G.inn, t, 1400, 0.08, 0.5); }
  if (v.band > 0.03 && playing) bandPlay(now, playing);
  if (due("stage", 0.03, () => 0.34)) { const i = Math.floor(now / 0.34) % 16; tone(G.stage, SONG[(i * 3) % 16]! * 1.5, t, 0.3, 0.1, "square"); if (i % 4 === 0) thud(G.stage, t, 160, 0.2, 0.9); if (R() < 0.02) for (let k = 0; k < 14; k++) thud(G.stage, t + k * 0.05 + R() * 0.03, 1500 + R() * 900, 0.05, 0.3); }
}

/** every frame (main3d.ts); cheap when the sound is off */
export function updateKlang(s: Scene) {
  if (!on || !ctx || ctx.state !== "running") { lastMinute = s.minute; return; }
  const now = ctx.currentTime;
  if (now - lastCalc > 0.25) {
    lastCalc = now; const D = (b?: Building) => (b ? Math.hypot(b.x + b.w / 2 - s.x, b.y + b.h / 2 - s.z) : undefined), best = (f: (b: Building) => boolean) => s.buildings.filter(f).sort((a, b) => D(a)! - D(b)!)[0];
    const busy = new Map<string, number>(); let people = 0, mourners = 0;
    for (const v of s.agents.values()) { if (!v.st || !v.seen) continue; if (v.st.inside) { if (v.st.activity !== "sleeping") busy.set(v.st.inside, (busy.get(v.st.inside) ?? 0) + 1); } else { if (Math.hypot(v.x - s.x, v.y - s.z) < 14) people++; if (v.st.activity === "mourning") mourners++; } }
    const inn = best((b) => b.kind === "tavern"), smithy = best((b) => b.kind === "smithy" && (busy.get(b.id) ?? 0) > 0), mill = best((b) => (b.kind === "mill" || b.kind === "wassermuehle") && b.construction === undefined && (busy.get(b.id) ?? 0) > 0);
    playing = s.band?.now ? s.band : undefined;
    level = mix({ dist: s.dist, band: playing ? Math.hypot(playing.x! - s.x, playing.y! - s.z) : undefined, minute: s.minute, season: s.season, rain: s.rain, gale: s.wind, snow: s.rain && s.season === "winter", river: Math.max(0, Math.abs(s.x - riverAt(here, s.z) - 0.5) - 2), mill: D(mill), smithy: D(smithy), inn: D(inn), guests: inn ? busy.get(inn.id) ?? 0 : 0, stage: s.stage?.on ? Math.hypot(s.stage.x + 1.5 - s.x, s.stage.y + 1 - s.z) : undefined, forest: s.forest, people });
    for (const l of LAYERS) G[l].gain.setTargetAtTime(level[l], now, 0.5);
    const church = D(best((b) => b.kind === "church")), h = Math.floor(s.minute / 60), day = `${h}`; // a funeral: a slow deep bell
    if (mourners >= 4 && h >= 9 && h < 12 && tolledDay !== day && church !== undefined) { tolledDay = day; for (let i = 0; i < 6; i++) bell(now + 0.1 + i * 2.6, 196, 0.5 * (0.35 + 0.65 * Math.max(0, 1 - church / 60))); } else if (h >= 12) tolledDay = "";
  }
  if (lastMinute >= 0) { const n = strokes(lastMinute, s.minute, s.perHour); if (n) { const c = s.buildings.find((b) => b.kind === "church"), d = c ? Math.hypot(c.x - s.x, c.y - s.z) : 99; if (c) for (let i = 0; i < n; i++) bell(now + 0.05 + i * 1.15, s.bells?.length ? s.bells[i % s.bells.length]!.f : 262 /* [Bell foundry] the village's own, in turn */, 0.55 * (0.3 + 0.7 * Math.max(0, 1 - d / 60))); } }
  lastMinute = s.minute; if (level) events(now, level, s.season);
}
