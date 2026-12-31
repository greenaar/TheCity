# Monthly report (agent “Monthly report”)

> The reports now come at the end of every season (90 days, ids `<year>-q1` … `-q4`, kind `quartal`). Older monthly and yearly files stay readable.

One report per village month (30 days) that shows what is **new** in the village and strictly separates
(a) real changes in the simulation from (b) things that exist **only in the gossip** (invented by Nemotron in the dialogues).

## What was built

### Server: `server/monatsbericht.ts` (new)
- **Month boundary**: month = `floor(dayAbs / 30)`, 12 months per year with old German names, matching the village calendar
  (the year starts in spring): Lenzing, Ostermond, Wonnemond, Brachet, Heuert, Ernting, Scheiding, Gilbhart, Nebelung, Julmond, Hartung, Hornung.
  `Monatsbericht.daily()` (from `Sim.daily()`) notices the change of month and writes the report on the month that has passed.
- **Snapshot** (`Snap`, about 6 KB in `world.json` under `monatsbericht`): living IDs, job per person, apprentices, master titles, chronicler,
  births/deaths, rules (levy, strangers, poor relief, tax refusal, freedom of conscience, rationing), community buildings (under construction and finished), all buildings,
  discovered and cleared places, fields, share explored, known true laws, convinced per idea, ideas of the stargazer, skeptics/keepers,
  stock and tool quality of the smithy, house work (`houses.cnt done:*`), scales of souls, treasury, coins, provisions, mood, faith, tension, feuds
  and selected counters from drama/life/figures/land/smithy. Only the **latest** snapshot is saved.
- **Diff → news** in 8 categories: *New jobs & offices* (new job for the very first time / filled again / disappeared, new office holders,
  job changes, job start, retirement, new and ended apprenticeships, master titles, chronicler, spokesman in the village council), *Resolutions & rules* (all village council votes
  of the month from the chronicle, rule changes, court balance), *Buildings & places*, *Knowledge & superstition* (newly recognized, forgotten, superstition spreads from 3
  convinced, abandoned below 2, new teachings of the stargazer, experiments before witnesses), *Economy*, *Population*, *Souls & mood*, *Specials*
  (up to 6 chronicle entries, weighted by kind and keywords, routine like “Full house” filtered out, no near-duplicates).
  Raffael (pilgrim) and Bartimäus (traveling trader) come and go. They therefore do not count as arrival or departure but appear under “Souls → On the road”.
- **Introduction**: a template with 2 to 4 sentences. It names the month and number of inhabitants, the most important news by priority (at most one council vote, no duplication with a rule change),
  a separate “Hard hours” item (failed harvest, fire, wolves …) as well as provisions and mood.
- **In the gossip**:
  - A *keyword count* always runs, even without AI. It counts terms that do not exist in the simulation (mayor, reeve, headman, council of elders, municipal council,
    guild, interest, toll, tithe, market day, midwife, compulsory labor …): how many conversations of the period mention the term, plus an example sentence.
    The dialogues come from `data/dialogues.jsonl` (only the end of the file is read, at most 12 MB) and are filtered by village year/day.
  - **One** Nemotron call per report (`ai.llm.chat`, 1100 tokens, timeout 90 s, temperature 0.4; thus under the existing limit of 3 simultaneous calls and the backoff).
    The prompt gets a sample of 40 conversations (preferably those with keyword hits or words like council, duty, order) and the list
    of the real roles and institutions. Up to 6 invented offices, bodies, levies, rules or customs come back as JSON (`looseJson`).
  - Post-filter: Everything that matches real things (`REAL_STEMS`, `REAL_EXACT`), personal names, non-nouns and everything that
    **does not actually occur** in the conversations is discarded. Every term is recounted and gets an example sentence.
  - No call without AI, with fewer than 10 conversations in the period (at high speed no dialogues run) or when the LLM is currently unreachable.
- **Retrospective**: On the first start (no snapshot in the save) a retrospective is written immediately. It is an inventory: all jobs, offices with names,
  masters, apprentices, rules, the last 8 council resolutions, buildings, places, knowledge, superstition, economy and scales of souls. In addition comes the gossip analysis of the last 30 days. It also explicitly states:
  “A mayor, reeve or village headman does not exist in the simulation.”

### Output
- Files: `data/reports/<year>-<MM>.md` (Markdown, readable for Discord: headings, lists, **bold**, no tables) and `.json` (for the UI).
  The retrospective is called `<year>-<MM>-rueckblick`. If the AI analysis is finished later, both files are rewritten.
- HTTP, read-only (`server/main.ts`): `GET /reports` returns the list, newest first. `GET /reports/<id>` returns JSON, `GET /reports/<id>.md` Markdown. The ID is checked by regex so that no foreign path can be read.
- Protocol (additive): `ServerMsg {type:"bericht", id, title}` as well as the types `Bericht`, `BerichtSection`, `BerichtItem`, `BerichtGerede` and `BerichtIndexEntry`.
- Client `client/berichte.ts` (new, standalone like `zeitung.ts`): **“Reports”** button in the top bar (red dot for a new report) and a panel in the paper style of the newspaper.
  The list is on the left (newest first), the report on the right: drop cap, key-figure boxes, two-column sections with “new”/“gone”/▲/▼ markers and a dashed-border
  box “What the village talks about – only in the gossip” with sample quotes and keyword chips. A “Markdown” button opens the `.md` file. Esc closes the panel.

## Changes to shared files (all marked `[Monthly report]`)
- `server/sim.ts`: import, `SaveState.monatsbericht?`, field `bericht = new Monatsbericht(this)`, `daily()` → `this.bericht.daily()`, one line each in `save()` and `load()`.
- `server/main.ts`: import, set `sim.bericht.dir/dialogLog` and `sim.bericht.start()` after the AI initialization, two HTTP routes.
- `server/life.ts`: `MASTER_DE` is exported.
- `shared/protocol.ts`: ServerMsg `bericht` and the report types (purely additive).
- `client/main3d.ts`: import, `initBerichte()`, `case "bericht"`.

## Tests
- Offline (without AI, 90 village days from the live state Y6 D218, about 40 s): 4 reports (retrospective, 6-08 as a partial month from D218, 6-09, 6-10), no chronicle entries, no repetitions.
  Contents: freedom of conscience resolved, well-blessing motion, failed harvest with granary, fire, wolves, topping-out feast, arrival, death from hunger, scales of souls −0.14 → −0.03.
  Saved state about 6 KB (world.json about 1.97 MB). Script: `/tmp/claude-1001/s/436387090875/scratchpad/mb/offline.ts`.
- Copy of the live state with AI on port 8446: The retrospective got the gossip analysis in about 6 to 10 s.
  Found were council of elders (in 8 conversations), guilds (2) and toll (1), in other runs also tithe (5) and interest (5).
  Real things that Nemotron named despite instructions (community treasury, atonement, feuds, rationing, scales of souls) were discarded by the post-filter.
  The monthly report after time lapse (speed 3600, hardly any dialogues) correctly shows “too few conversation logs”. Screenshots are in `scratchpad/mb/ui_*.png`.

## Known gaps
- **Introduction by AI is off** (`POLISH_INTRO = false`): In all attempts Nemotron returned the template almost verbatim. The template remains the introduction.
- The gossip analysis rests on a sample of 40 conversations. Rare inventions may be missing, the keyword count supplements them.
  The explanation in the field “was” (what) is worded by the LLM and is sometimes vague.
- The chronicle holds only 600 entries. With very many entries per day, early entries of a month might already be missing at report time (currently about 2 to 3 per day, uncritical).
- The report recognizes council votes by the chronicle text (“Village council: “…” – passed with a:b.”). If drama.ts changes this wording, the regex must follow.
- The first regular report after the deploy is a partial month (from the start day) and is labeled as such.
