// Headless determinism harness: runs the simulation without AI for a number of village days,
// triggers every god event, and writes every outgoing message (plus a few detail views) as JSON lines.
// Usage: THECITY_LANG=de bun run tools/golden.ts <out.jsonl> [days=40]
// The same script runs against older checkouts, so it only uses the public Sim API.
import { writeFileSync } from "node:fs";
import { Sim } from "../server/sim.ts";
import { persona } from "../server/ai/persona.ts";
import { DRAMA_GODS } from "../server/drama.ts";
import { FIG_GODS } from "../server/figures.ts";
import { SEELEN_GODS } from "../server/seelen.ts";
import { WESEN_GODS } from "../server/wesen.ts";
import { GILDEN_GODS } from "../server/gilden.ts";
import { ENTW_GODS } from "../server/entwicklung.ts";
import { GELD_GODS } from "../server/geld.ts";

const out = process.argv[2] ?? "golden.jsonl";
const days = Number(process.argv[3] ?? 40);
let clock = 1_700_000_000_000;
Date.now = () => clock;

const sim = new Sim();
sim.initFresh();
const lines: string[] = [];
// `lang` is new in init messages; drop it so dumps stay comparable with checkouts from before multilingual support
const emit = (m: unknown) => lines.push(JSON.stringify(m, (k, v) => (k === "lang" ? undefined : v)));
emit(sim.initMsg());
sim.outbox.length = 0;

const gods = ["harvest_fail", "harvest_bless", "stranger", "storm", "fair_weather", "festival", "plague", "healing", "new_priest", "found_purse",
  ...DRAMA_GODS, ...FIG_GODS, ...SEELEN_GODS, ...WESEN_GODS, ...GILDEN_GODS, ...ENTW_GODS, ...GELD_GODS] as Parameters<Sim["god"]>[0][];
const total = days * 1440;
const step = 6; // village minutes per iteration
const godEvery = Math.floor(total / step / (gods.length + 1));
let n = 0, gi = 0;
for (let t = 0; t < total; t += step, n++) {
  clock += 1000;
  sim.advance(step, clock);
  if (n > 0 && n % godEvery === 0 && gi < gods.length) { sim.god(gods[gi++]!); }
  for (const m of sim.outbox.splice(0)) emit(m.type === "init" ? sim.initMsg() : m); // sim.renew() only leaves a note
  if (n % 20 === 0) emit(sim.tickMsg());
  if (n % 400 === 0) for (const a of sim.living().slice(0, 6)) {
    emit({ detail: sim.detail(a.info.id) });
    const others = sim.living().filter((x) => x !== a).slice(0, 2);
    emit({ persona: persona(sim, a, others), compact: persona(sim, a, others, true) });
  }
}
emit(sim.initMsg());
for (const a of sim.living()) emit({ detail: sim.detail(a.info.id) });
writeFileSync(out, lines.join("\n") + "\n");
console.log(`wrote ${lines.length} lines, ${gi}/${gods.length} god events, year ${sim.time().year} day ${sim.time().day}`);
