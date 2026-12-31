// Mock server for client development: serves the client like the real server and fakes a world.
// Usage: bun run tools/mock-server.ts   (port 8421; env MOCK_MINUTE, MOCK_DAY, MOCK_SPEED)
import { join } from "node:path";
import {
  WS_PATH, type AgentDetail, type AgentInfo, type AgentState, type Building, type BuildingKind, type ChronicleEntry,
  type ClientMsg, type Emotion, type Job, type Prop, type Season, type ServerMsg, type Stats, type Terrain, type WorldMap, type WorldTime,
} from "../shared/protocol.ts";
import { LANG, tx } from "../shared/i18n.ts";

// Mock data text in the language of the world (THECITY_LANG); the mock world is made up, so the tables stay small.
const en = {
  buildings: { church: "St. Albrecht's Church", tavern: "The Jug Inn", market: "Marketplace", farm: "Lindner Farm", mill: "Brookside Mill", bakery: "Hahn's Bakery", smithy: "Eisele's Smithy", woodcutter: "Woodcutter's Hut", well: "Village Well", school: "School", graveyard: "Graveyard" },
  house: (family: string) => `${family} House`,
  first: { f: ["Anna", "Grace", "Lily", "Mary", "Hannah", "Freda", "Clara", "Martha", "Ida", "Rose", "Elsa", "Bertha"], m: ["John", "Charles", "Frederick", "Henry", "Paul", "Otto", "Edmund", "Conrad", "Jacob", "William", "George", "Anthony"] },
  intentLook: "looks around",
  stroll: "strolls about",
  founded: "The village is founded. Forty souls move into the new houses.",
  firstMass: (name: string) => `${name} holds the first mass in St. Albrecht's Church.`,
  lines: [
    "Good morning! How is your wheat?", "Have you heard what they say about the miller?", "Bread has gotten dearer.",
    "I was at the brook today, the water is rising.", "Are you coming to the tavern tonight?", "The priest says we should share.",
    "I don't trust the stranger.", "Do you know why the herb only works after rain?", "My knees hurt.", "Lovely weather today!",
    "I have an idea for the fields.", "Leave me alone.", "Thanks for your help yesterday.", "Who found the purse?",
  ],
  intents: ["goes to work", "seeks counsel at the church", "wants to go to the tavern", "fetches water at the well", "brings wheat to the mill", "explores the forest edge", "visits a friend", "goes home"],
  god: { harvest_fail: "A failed harvest strikes the village.", stranger: "A stranger reaches the village.", storm: "A heavy storm gathers.", festival: "The village holds a festival.", plague: "A plague is going round.", new_priest: "A new priest comes to the village.", found_purse: "Someone has found a purse." } as Record<string, string>,
  fate: "Fate intervenes.",
  memories: ["Argued with the miller about the price.", "Was at church on Sunday.", "Found a strange herb by the brook.", "Heard a rumour at the tavern."],
  relLabels: ["neighbour", "friend", "rival", "cousin", "colleague"],
  beliefs: ["Sharing is a duty", "Trusting strangers", "The church is right"],
  chron: {
    quarrel: (a: string, b: string) => `${a} and ${b} argue at the market about the price of bread.`,
    discovery: (a: string) => `${a} discovers that willow bark helps against fever – but only after rain.`,
    counsel: (a: string) => `${a} seeks counsel from the priest.`,
    invite: (a: string, b: string) => `${a} invites ${b} to the tavern.`,
    death: (name: string, age: number) => `${name} died at the age of ${age}.`,
    birth: (name: string) => `${name} is born.`,
  },
  deathCause: "old age",
};
const de: typeof en = {
  buildings: { church: "Kirche St. Albrecht", tavern: "Wirtshaus Zum Krug", market: "Marktplatz", farm: "Hof Lindner", mill: "Mühle am Bach", bakery: "Bäckerei Hahn", smithy: "Schmiede Eisele", woodcutter: "Holzhütte", well: "Dorfbrunnen", school: "Schule", graveyard: "Friedhof" },
  house: (family) => `Haus ${family}`,
  first: { f: ["Anna", "Greta", "Liese", "Marie", "Hanna", "Frieda", "Klara", "Martha", "Ida", "Rosa", "Elsa", "Berta"], m: ["Johann", "Karl", "Friedrich", "Hans", "Paul", "Otto", "Emil", "Konrad", "Jakob", "Wilhelm", "Georg", "Anton"] },
  intentLook: "schaut sich um",
  stroll: "spaziert",
  founded: "Das Dorf wird gegründet. Vierzig Seelen ziehen in die neuen Häuser.",
  firstMass: (name) => `${name} hält die erste Messe in der Kirche St. Albrecht.`,
  lines: [
    "Guten Morgen! Wie steht dein Weizen?", "Hast du gehört, was über den Müller erzählt wird?", "Das Brot ist teurer geworden.",
    "Ich war heute am Bach, das Wasser steigt.", "Kommst du heute Abend ins Wirtshaus?", "Der Pfarrer sagt, wir sollen teilen.",
    "Ich traue dem Fremden nicht.", "Weißt du, warum das Kraut nur nach Regen wirkt?", "Meine Knie tun weh.", "Schönes Wetter heute!",
    "Ich habe eine Idee für die Felder.", "Lass mich in Ruhe.", "Danke für deine Hilfe gestern.", "Wer hat die Geldbörse gefunden?",
  ],
  intents: ["geht zur Arbeit", "sucht Rat in der Kirche", "will ins Wirtshaus", "holt Wasser am Brunnen", "bringt Weizen zur Mühle", "erkundet den Waldrand", "besucht einen Freund", "geht nach Hause"],
  god: { harvest_fail: "Eine Missernte trifft das Dorf.", stranger: "Ein Fremder erreicht das Dorf.", storm: "Ein schweres Unwetter zieht auf.", festival: "Das Dorf feiert ein Fest.", plague: "Eine Seuche geht um.", new_priest: "Ein neuer Pfarrer kommt ins Dorf.", found_purse: "Jemand hat eine Geldbörse gefunden." },
  fate: "Das Schicksal greift ein.",
  memories: ["Hat mit dem Müller über den Preis gestritten.", "War am Sonntag in der Kirche.", "Hat am Bach ein seltsames Kraut gefunden.", "Hat im Wirtshaus ein Gerücht gehört."],
  relLabels: ["Nachbar", "Freundin", "Rivale", "Vetter", "Kollege"],
  beliefs: ["Teilen ist Pflicht", "Fremden trauen", "Kirche hat recht"],
  chron: {
    quarrel: (a, b) => `${a} und ${b} streiten auf dem Markt über den Brotpreis.`,
    discovery: (a) => `${a} entdeckt, dass Weidenrinde gegen Fieber hilft – aber nur nach Regen.`,
    counsel: (a) => `${a} sucht Rat beim Pfarrer.`,
    invite: (a, b) => `${a} lädt ${b} ins Wirtshaus ein.`,
    death: (name, age) => `${name} ist im Alter von ${age} Jahren gestorben.`,
    birth: (name) => `${name} wird geboren.`,
  },
  deathCause: "Alter",
};
const M = tx({ en, de, pl: en });

const PORT = Number(process.env.MOCK_PORT ?? 8421);
const ROOT = join(import.meta.dir, "..");
let seed = 12345;
const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)]!;

// ---------- map
const W = 72, H = 52;
const terrain: Terrain[] = new Array(W * H).fill("grass");
const elevation: number[] = new Array(W * H).fill(0);
const idx = (x: number, y: number) => y * W + x;
function noise(x: number, y: number) {
  return (Math.sin(x * 0.21 + 1.3) + Math.sin(y * 0.17 + 0.4) + Math.sin((x + y) * 0.11) + Math.sin((x - y) * 0.07 + 2)) / 8 + 0.5;
}
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const e = noise(x, y) * 0.8 + rnd() * 0.04 + (x > 55 ? (x - 55) * 0.02 : 0);
  elevation[idx(x, y)] = Math.min(1, e);
  const n2 = Math.sin(x * 0.3) * Math.cos(y * 0.25) + Math.sin(x * 0.13 + y * 0.09);
  if (e > 0.82) terrain[idx(x, y)] = "rock";
  else if (n2 > 0.9 && Math.hypot(x - 40, y - 26) > 14) terrain[idx(x, y)] = "forest";
  else if (n2 < -1.1) terrain[idx(x, y)] = "meadow";
}
// river
for (let y = 0; y < H; y++) {
  const cx = Math.round(14 + Math.sin(y * 0.18) * 4);
  for (let x = cx - 1; x <= cx + 1; x++) terrain[idx(x, y)] = "water";
  terrain[idx(cx - 2, y)] = "sand"; terrain[idx(cx + 2, y)] = "sand";
  elevation[idx(cx, y)] = 0.2;
}
// lake
for (let y = 36; y < 47; y++) for (let x = 52; x < 66; x++) {
  const d = Math.hypot((x - 59) / 7, (y - 41) / 5);
  if (d < 1) terrain[idx(x, y)] = "water"; else if (d < 1.25) terrain[idx(x, y)] = "sand";
}
// plaza
for (let y = 23; y < 29; y++) for (let x = 36; x < 45; x++) terrain[idx(x, y)] = "plaza";
// fields
for (let y = 8; y < 18; y++) for (let x = 22; x < 34; x++) terrain[idx(x, y)] = "field";
for (let y = 34; y < 42; y++) for (let x = 24; x < 34; x++) terrain[idx(x, y)] = "field";

// ---------- buildings
const buildings: Building[] = [];
function addB(kind: BuildingKind, name: string, x: number, y: number, w: number, h: number) {
  const b: Building = { id: `b${buildings.length}`, kind, name, x, y, w, h, door: { x: x + Math.floor(w / 2), y: y + h } };
  buildings.push(b);
  for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) if (terrain[idx(xx, yy)] !== "plaza") terrain[idx(xx, yy)] = "grass";
  return b;
}
addB("church", M.buildings.church, 38, 15, 6, 5);
addB("tavern", M.buildings.tavern, 47, 22, 4, 3);
addB("market", M.buildings.market, 38, 24, 5, 3);
addB("farm", M.buildings.farm, 26, 18, 6, 4);
addB("mill", M.buildings.mill, 19, 22, 3, 3);
addB("bakery", M.buildings.bakery, 47, 28, 3, 3);
addB("smithy", M.buildings.smithy, 31, 27, 3, 3);
addB("woodcutter", M.buildings.woodcutter, 50, 10, 4, 2);
addB("well", M.buildings.well, 44, 26, 1, 1);
addB("school", M.buildings.school, 30, 21, 4, 3);
addB("graveyard", M.buildings.graveyard, 45, 14, 5, 4);
const houses: Building[] = [];
const hpos = [[33, 30], [37, 31], [41, 31], [45, 32], [51, 26], [52, 31], [34, 33], [55, 21], [29, 31]];
const fam = ["Berger", "Huber", "Wagner", "Schmid", "Keller", "Roth", "Vogel", "Brandt", "Seidel"];
const familyOf = new Map<string, string>();
hpos.forEach(([x, y], i) => { const b = addB("house", M.house(fam[i]!), x!, y!, 3, 2); familyOf.set(b.id, fam[i]!); houses.push(b); });
// roads: L-shaped from each door to plaza centre
function road(x0: number, y0: number, x1: number, y1: number) {
  const occupied = (x: number, y: number) => buildings.some((b) => x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h);
  let x = x0, y = y0;
  while (y !== y1) { if (terrain[idx(x, y)] !== "plaza" && terrain[idx(x, y)] !== "water" && !occupied(x, y)) terrain[idx(x, y)] = "road"; y += Math.sign(y1 - y); }
  while (x !== x1) { if (terrain[idx(x, y)] !== "plaza" && !occupied(x, y)) terrain[idx(x, y)] = terrain[idx(x, y)] === "water" ? "water" : "road"; x += Math.sign(x1 - x); }
}
for (const b of buildings) road(b.door.x, b.door.y, 40, 26);
road(40, 26, 0, 26); road(40, 26, 71, 26); road(40, 26, 40, 51);
// bridge over river: just road tiles
for (let x = 8; x < 22; x++) if (terrain[idx(x, 26)] === "water" || terrain[idx(x, 26)] === "sand") terrain[idx(x, 26)] = "road";

// props
const props: Prop[] = [];
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const t = terrain[idx(x, y)];
  const busy = buildings.some((b) => x >= b.x - 1 && x <= b.x + b.w && y >= b.y - 1 && y <= b.y + b.h + 1);
  if (busy) continue;
  if (t === "forest" && rnd() < 0.7) props.push({ kind: rnd() < 0.5 ? "tree_pine" : "tree_oak", x: x + rnd(), y: y + rnd(), v: rnd() });
  else if (t === "grass" && rnd() < 0.03) props.push({ kind: "tree_oak", x: x + rnd(), y: y + rnd(), v: rnd() });
  else if (t === "grass" && rnd() < 0.03) props.push({ kind: "bush", x: x + rnd(), y: y + rnd(), v: rnd() });
  else if (t === "meadow" && rnd() < 0.15) props.push({ kind: "flowers", x: x + rnd(), y: y + rnd(), v: rnd() });
  else if (t === "rock" && rnd() < 0.2) props.push({ kind: "stone", x: x + rnd(), y: y + rnd(), v: rnd() });
  else if (t === "forest" && rnd() < 0.1) props.push({ kind: "stump", x: x + rnd(), y: y + rnd(), v: rnd() });
}
const map: WorldMap = { width: W, height: H, terrain, elevation, props };

// ---------- agents
const first = M.first;
const jobs: Job[] = ["farmer", "farmer", "farmer", "woodcutter", "miller", "baker", "smith", "innkeeper", "merchant", "teacher", "scholar", "child", "child", "elder"];
const skins = ["#f1c9a5", "#e0ac7e", "#c98e62", "#f6d8bd", "#a8714a"];
const hairs = ["#3a2a1a", "#6a4a2a", "#c8a060", "#1a1410", "#a04a2a", "#d8d0c0"];
const shirts = ["#a83a2a", "#3a6aa0", "#4a8a4a", "#d8b040", "#7a4a8a", "#e8e0d0", "#2a5a5a", "#b8683a"];
const pants = ["#4a3a2a", "#2a3a5a", "#5a4a3a", "#3a3a3a"];
const infos: AgentInfo[] = [];
const states = new Map<string, AgentState & { target?: { x: number; y: number; b?: string }; wait: number; sayT: number }>();
let nextId = 0;
function makeAgent(job?: Job, parents: string[] = []): AgentInfo {
  const sex = rnd() < 0.5 ? "f" : "m";
  const home = pick(houses);
  const j = job ?? pick(jobs);
  const priest = j === "priest";
  const info: AgentInfo = {
    id: `a${nextId++}`, name: `${pick(first[sex])} ${familyOf.get(home.id)}`, sex, birthYear: j === "child" ? -Math.floor(rnd() * 10) : -18 - Math.floor(rnd() * 50),
    job: j, homeId: home.id, parents,
    temperament: { curiosity: rnd(), anxiety: rnd(), sociability: rnd(), stubbornness: rnd() }, conscience: rnd(),
    look: { skin: pick(skins), hair: pick(hairs), shirt: priest ? "#1a1a22" : pick(shirts), pants: pick(pants), hat: rnd() < 0.25 ? pick(["#6a4a2a", "#3a3a3a", "#d8c890"]) : undefined },
  };
  infos.push(info);
  states.set(info.id, {
    id: info.id, x: home.door.x + 0.5, y: home.door.y + 0.5, facing: "s", moving: false, activity: "idle",
    emotion: "calm", shown: "calm", intensity: 0.3, needs: { hunger: rnd() * 0.5, energy: 0.5 + rnd() * 0.5, social: rnd(), curiosity: rnd(), faith: rnd() * 0.4 },
    mood: rnd() - 0.4, intent: M.intentLook, wait: rnd() * 3, sayT: 0,
  });
  return info;
}
makeAgent("priest");
for (let i = 0; i < 39; i++) makeAgent();

// ---------- time & stats
const time: WorldTime = { year: 1, day: Number(process.env.MOCK_DAY ?? 40), minute: Number(process.env.MOCK_MINUTE ?? 9 * 60), season: "spring", speed: Number(process.env.MOCK_SPEED ?? 10) };
const seasonOf = (d: number): Season => (["spring", "summer", "autumn", "winter"] as Season[])[Math.floor(((d - 1) % 360) / 90)]!;
time.season = seasonOf(time.day);
let births = 0, deaths = 0, knowledge = 0;
const chronicle: ChronicleEntry[] = [
  { year: 1, day: 1, text: M.founded, agentIds: [], kind: "event" },
  { year: 1, day: 3, text: M.firstMass(infos[0]!.name), agentIds: [infos[0]!.id], kind: "festival" },
];
const emotions: Emotion[] = ["calm", "joy", "sadness", "anger", "fear", "curious", "love", "grief", "shame"];
const lines = M.lines;
const intents = M.intents;

function stats(): Stats {
  const ss = [...states.values()];
  return {
    population: ss.length, avgMood: ss.reduce((a, s) => a + s.mood, 0) / ss.length, avgFaith: ss.reduce((a, s) => a + s.needs.faith, 0) / ss.length,
    food: 300 + Math.sin(Date.now() / 20000) * 80, wealth: 1200 + Math.sin(Date.now() / 30000) * 200, diversity: 0.6 + Math.sin(Date.now() / 25000) * 0.2,
    births, deaths, knowledge,
  };
}

function walkable(x: number, y: number) {
  const t = terrain[idx(Math.floor(x), Math.floor(y))];
  return t !== undefined && t !== "water";
}

// ---------- server
const sockets = new Set<import("bun").ServerWebSocket<unknown>>();
const broadcast = (m: ServerMsg) => { const s = JSON.stringify(m); for (const ws of sockets) ws.send(s); };
function addChron(e: Omit<ChronicleEntry, "year" | "day">) {
  const entry = { ...e, year: time.year, day: time.day };
  chronicle.push(entry);
  broadcast({ type: "chronicle", entry });
}

async function bundle() {
  const r = await Bun.build({ entrypoints: [join(ROOT, "client/main.ts")], target: "browser", minify: false });
  if (!r.success) throw new Error(r.logs.map(String).join("\n"));
  return await r.outputs[0]!.text();
}

const server = Bun.serve({
  port: PORT,
  async fetch(req, srv) {
    const url = new URL(req.url);
    if (url.pathname === WS_PATH) return srv.upgrade(req) ? undefined : new Response("upgrade failed", { status: 400 });
    if (url.pathname === "/") {
      // like the real server: tell the client the language of the world before any script runs
      const html = (await Bun.file(join(ROOT, "client/index.html")).text()).replace(/<html[^>]*>/i, `<html lang="${LANG}">`).replace(/<head>/i, `<head>\n<script>window.__THECITY_LANG__=${JSON.stringify(LANG)};</script>`);
      return new Response(html, { headers: { "content-type": "text/html; charset=utf-8" } });
    }
    if (url.pathname === "/style.css") return new Response(Bun.file(join(ROOT, "client/style.css")));
    if (url.pathname === "/main.js") {
      try { return new Response(await bundle(), { headers: { "content-type": "text/javascript" } }); }
      catch (e) { console.error(e); return new Response(String(e), { status: 500 }); }
    }
    if (url.pathname.startsWith("/assets/")) return new Response(Bun.file(join(ROOT, "client", url.pathname)));
    return new Response("not found", { status: 404 });
  },
  websocket: {
    open(ws) {
      sockets.add(ws);
      ws.send(JSON.stringify({ type: "init", lang: LANG, map, buildings, agents: infos.filter((i) => states.has(i.id)), time, stats: stats(), chronicle } satisfies ServerMsg));
    },
    close(ws) { sockets.delete(ws); },
    message(ws, data) {
      const m = JSON.parse(String(data)) as ClientMsg;
      if (m.type === "setSpeed") time.speed = m.speed;
      if (m.type === "god") addChron({ text: M.god[m.event] ?? M.fate, agentIds: [], kind: "event" });
      if (m.type === "inspect") {
        const info = infos.find((i) => i.id === m.id);
        if (!info) return;
        const others = infos.filter((i) => i.id !== m.id && states.has(i.id)).slice(0, 5);
        const detail: AgentDetail = {
          id: m.id, age: time.year - info.birthYear,
          memories: M.memories,
          relationships: others.map((o, i) => ({ id: o.id, name: o.name, affinity: Math.sin(i * 2.3 + nextId) * 0.9, label: M.relLabels[i]! })),
          beliefs: [{ topic: M.beliefs[0]!, value: 0.4 }, { topic: M.beliefs[1]!, value: -0.3 }, { topic: M.beliefs[2]!, value: 0.6 }],
        };
        ws.send(JSON.stringify({ type: "agentDetail", detail } satisfies ServerMsg));
      }
    },
  },
});

let last = performance.now();
let nextChron = 8, nextDeath = 40, chronT = 0, deathT = 0;
setInterval(() => {
  const now = performance.now(), dt = (now - last) / 1000;
  last = now;
  const sp = time.speed;
  time.minute += (dt / 1.1667) * sp;
  while (time.minute >= 1440) { time.minute -= 1440; time.day++; if (time.day > 360) { time.day = 1; time.year++; } }
  time.season = seasonOf(time.day);
  const night = time.minute < 6 * 60 || time.minute > 22 * 60;
  const mv = sp > 0 ? 1.6 * Math.min(3, Math.sqrt(sp) / 2 + 0.5) * dt : 0;
  for (const s of states.values()) {
    if (sp === 0) continue;
    if (s.sayT > 0) { s.sayT -= dt; if (s.sayT <= 0) s.say = undefined; }
    else if (rnd() < 0.02 * dt * 5 && !s.inside) {
      s.say = { text: pick(lines), to: pick(infos).id }; s.sayT = 4; s.activity = "talking";
    }
    if (rnd() < 0.01) { s.emotion = pick(emotions); s.shown = rnd() < 0.2 ? pick(emotions) : s.emotion; s.intensity = rnd(); }
    s.needs.hunger = Math.min(1, s.needs.hunger + dt * 0.002 * sp);
    s.mood = Math.max(-1, Math.min(1, s.mood + (rnd() - 0.5) * 0.02));
    if (s.wait > 0) {
      s.wait -= dt;
      s.moving = false;
      if (s.wait <= 0) s.inside = undefined;
      continue;
    }
    if (!s.target) {
      const b = night ? buildings.find((bb) => bb.id === infos.find((i) => i.id === s.id)!.homeId)! : pick(buildings);
      s.target = rnd() < 0.7 ? { x: b.door.x + 0.5, y: b.door.y + 0.5, b: b.id } : { x: 30 + rnd() * 30, y: 12 + rnd() * 26 };
      s.intent = b ? pick(intents) : M.stroll;
      s.activity = "walking";
      s.carrying = rnd() < 0.3 ? pick(["wheat", "flour", "bread", "wood", "tools", "herbs", "coins"] as const) : undefined;
    }
    const t = s.target;
    // move along x then y (road-like)
    const dx = t.x - s.x, dy = t.y - s.y;
    if (Math.abs(dx) + Math.abs(dy) < 0.1) {
      s.moving = false; s.target = undefined;
      s.wait = 2 + rnd() * 8;
      if (t.b && rnd() < 0.6) { s.inside = t.b; s.activity = night ? "sleeping" : pick(["working", "eating", "praying", "drinking", "trading"] as const); }
      else s.activity = pick(["idle", "working", "talking"] as const);
      continue;
    }
    s.moving = true;
    if (Math.abs(dx) > 0.05) {
      const st = Math.sign(dx) * Math.min(Math.abs(dx), mv);
      if (walkable(s.x + st, s.y)) s.x += st; else s.y += mv;
      s.facing = dx > 0 ? "e" : "w";
    } else {
      const st = Math.sign(dy) * Math.min(Math.abs(dy), mv);
      s.y += st; s.facing = dy > 0 ? "s" : "n";
    }
  }
  // chronicle + births/deaths
  chronT += dt; deathT += dt;
  if (chronT > nextChron) {
    chronT = 0; nextChron = 6 + rnd() * 6;
    const a = pick(infos.filter((i) => states.has(i.id))), b = pick(infos.filter((i) => states.has(i.id)));
    const ev = pick([
      { text: M.chron.quarrel(a.name, b.name), kind: "conflict" as const },
      { text: M.chron.discovery(a.name), kind: "discovery" as const },
      { text: M.chron.counsel(a.name), kind: "misc" as const },
      { text: M.chron.invite(a.name, b.name), kind: "festival" as const },
    ]);
    if (ev.kind === "discovery") knowledge++;
    addChron({ ...ev, agentIds: [a.id, b.id] });
  }
  if (deathT > nextDeath) {
    deathT = 0; nextDeath = 30 + rnd() * 20;
    const victims = infos.filter((i) => states.has(i.id) && i.job === "elder");
    const v = victims.length ? pick(victims) : pick(infos.filter((i) => states.has(i.id) && i.job !== "priest"));
    states.delete(v.id); deaths++;
    broadcast({ type: "agentDied", id: v.id, cause: M.deathCause });
    addChron({ text: M.chron.death(v.name, time.year - v.birthYear), agentIds: [v.id], kind: "death" });
    setTimeout(() => {
      const baby = makeAgent("child");
      baby.birthYear = time.year; births++;
      broadcast({ type: "agentAdded", agent: baby });
      addChron({ text: M.chron.birth(baby.name), agentIds: [baby.id], kind: "birth" });
    }, 5000);
  }
  broadcast({ type: "tick", time: { ...time, minute: Math.floor(time.minute) }, agents: [...states.values()].map(({ target, wait, sayT, ...s }) => s), stats: stats() });
}, 200);

console.log(`mock server on http://localhost:${server.port}`);
