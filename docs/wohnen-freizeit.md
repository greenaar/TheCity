# Housing & Leisure (server/wohnen.ts, server/freizeit.ts)

Occasion (owner): “Aren't the people bored? And the houses are extremely overcrowded.”
Scope change: no migration of the 401 world (restart with ~50 inhabitants planned); old saves only have to load without errors.

## Housing (`sim.wohnen`, class `Wohnen`)
- **House stages** (`Building.stufe`): 1 hut (5 places), 2 timber-frame house (7), 3 burgher house, two stories (9), 4 town house, three stories (14); +1 with extension, −1 at condition < 0.3. `Building.capacity` is sent along.
  Provision (cumulative): stage 2 bread/food + church nearby; stage 3 additionally market (with trader), school (with teacher), clothing (weaver or `economy.has("tuch")`), tavern; stage 4 additionally well nearby, healer, night watch.
  If provision is missing at stage ≥ 3: mood −0.04 per missing item (max −0.15). Over 120 days unsupplied + condition < 0.5 → downgrade by one stage (chronicle `abstieg:`).
  Appearance: stage → `look.tier` (0..3), from stage 3 two stories + brick roof, stage 4 gets a third story in `house.ts`.
  Starting world: stage from the household's fortune (mostly 1–2); old saves: from `look.tier/floors`.
- **Households**: couple + children < 18. Further couples in the house, subtenants in the inn, adult children (20+) in overcrowded houses and, if need be, the main family itself have a housing need. First redistribution (empty house, a room with relatives/friends who have space), then the family's decision (Jeff `AIBrain.chooseLater`, rule as fallback): build a hut / build a timber-frame house / ask the village council for help / wait / move away. “Move away” is only offered if the village is tight (occupancy > 80 %), there is no building land or after 45 days of waiting; at most one household per 4 days, never below 40 inhabitants.
  Overcrowding: mood −(0.05 + 0.04 per person too many), mortality risk ×(1 + 0.06 per person, max 1.6), quarrels (`zank:`, 25 days apart).
- **Building sites**: New construction = new building `kind: "baustelle"` (building plot near the houses and a road, a short path is laid out, one `init`); extension/repair = house with `construction` (scaffolding). Progress through working minutes: family (55 % in their free time), friends, neighbors for village council buildings, carpenters (60 % of working time), woodcutters (25 %), farmers in winter (12 %). Material is taken step by step from the village storage (`economy.has/take`, on shortage `economy.need`), down payment 40 % in coins; without storage everything is paid in advance. If material is missing for 12 days (stage 3/4: 40 days), it is bought from traders at double the price; after 90 days below 30 % it is abandoned.
  **Who pays:** the family. The village chest no longer adds the rest of an extension by itself: the family asks for a loan, and the council votes (`haus_kredit`, docs/land.md 111). Whoever claims a ruin without any money repairs it with their own hands and wood from the forest.
  **Materials and time:** 1 = wood and thatch, 2 = wood and stone, 3 and 4 = stone and clay tile. The builder-minutes follow from the material (`workOf`), a repair from the damage (`harmOf`, ×0.5 … ×1.6).
  Material requirements: hut 40 wood; timber-frame house 20 wood, 40 boards, 30 stones, 60 nails; extension → 2: 30 boards, 40 stones, 50 nails; → 3: 30 stones, 60 bricks, 20 lime, 8 glass, 20 boards; → 4: 40 stones, 120 bricks, 40 lime, 16 glass, 120 nails, 30 boards; repair 10 wood, 15 boards, 10 stones, 30 nails.
  Extension decisions every 20–40 days per house (at most 2 new questions a day, at most 2 + inhabitants/80 extensions in progress). When finished: the family moves in, topping-out feast (`addChron`), life goal “haus” reached.
- **Abandoned houses** (`server/leerstand.ts`, `sim.leer`): empty for 60 days → `Building.abandoned`, extra decay 0.004 a day down to 0.06. Claimed by households without a home (`rehouse`, any condition), by whoever moves into an empty house, and by grown children from 20 (3 % a day). `claimRepair` opens a renovation site: the family pays, else the council, else they work with wood alone.
- **Population rule** (`birthMult`, hook in `daily`): space in the own house (×1.15 … ×0.06), village occupancy (> 90 % ×0.75, > 100 % ×0.4), food per head (< 4: ×0.3, < 10: ×0.7), field per head (< 2.2: ×0.15, < 2.6: ×0.4, < 3: ×0.8, otherwise ×1.15), children under 15 (0: ×1.5 … 4: ×0.3), age (> 35 ×0.8, > 38 ×0.5). The council only grants building land as long as field area/head ≥ 2.5 (clearing new fields thus expands the village). Arrivals (`life.ts`) stay away as long as it is tight.

## Leisure (`sim.freizeit`, class `Freizeit`)
- **Boredom** `a.freizeit.boredom` 0..1: rises while awake (the curious faster, work ×1.25), falls with conversations, festivals, games, exploring; leisure activities lower it according to novelty (the same thing several times in 2/7 days has hardly any effect or raises it). Mood −(b − 0.35)·0.35. In the panel as the need bar “Boredom”; the old bar for `needs.curiosity` is now called “Thirst for knowledge”.
- **Activities**: skittles on the green, music & dancing (Saturday/Sunday evening, festivals), storytelling evening in the tavern (the elders tell stories), dice & cards (small stakes change hands), walk to the river/the lookout (spouse sometimes comes along), fishing (sometimes a fish), whittling/embroidery at home, market day (Wednesday morning), church choir (Thursday/Sunday evening), visiting friends; children: tag, hide-and-seek, marbles, jump rope near the school.
  Group activities form one round per kind with a fixed place; whoever joins goes there (“3 are already there” attracts more). Preferences (`like`) grow with good experiences.
- **Choice**: Rules weight temperament, age, time, weekday, variety, preference, group size; the best 4 options. Jeff chooses (`AIBrain.choose`, with a short thinking pause) when someone is very bored (> 0.45) and in 25 % of cases – the existing `jevBudget` and the speed limit apply.
- **Visible**: Gathering places (skittle alley with nine pins and rolling ball, ribbon tree with drum at the dance, chalk circle with marbles and jump rope) via `Stats.freizeit.gatherings` (`client/three/freizeit3d.ts`); intent in the panel (“rolls a ball at the pins”, “plays the fiddle for the dance” …); person panel: leisure now / last / favorite, housing line.
- **Chronicle** only via `story()`, key `freizeit:*` (category at most 1×/day): skittles from 5 people (10 days), skittles tournament on Sundays from 7 (20), dance evening from 7 (9), storytelling evening from 5 (12), choir from 5 (21), dice (14), market day from 10 (14), children's games from 6 (18).

- **Playground** (`WorldMap.play`, `PLAY`): 5 × 3 tiles near the school, never built on. `children()` gives the rope and the two swings to one child each and changes every 14 minutes. Client: `freizeit3d.ts`, rope and swings move only while a child in that spot has the gesture.
- **Trodden paths** (`server/pfade.ts`, `WorldMap.trodden` = tile × 4 + stage, message `paths`): every step wears the grass, every day some grows back; three stages, faster and cheaper to walk on. Drawn through the alpha channel of the road mask, like the playground.

## Protocol (additive)
`BuildingKind "baustelle"`; `Building.stufe/capacity/unmet/nextNeeds/construction/wohnen` (`WohnSiteView`); `Needs.boredom?`; `Stats.wohnen?` (`WohnenView`), `Stats.freizeit?` (`FreizeitView`); `AgentDetail.wohnen?`, `AgentDetail.freizeit?`; message `{ type: "building"; building }` (client replaces the building and rebuilds only this model). `SaveState.wohnen?`, `Agent.freizeit?` (both optional, old saves load).

## Hooks in shared files (marked `[Housing]` / `[Leisure]`)
- `server/sim.ts`: imports; `Agent.freizeit`; `SaveState.wohnen`; fields `wohnen`, `freizeit`; `initFresh` → `wohnen.load()`; `decide`: `freizeit.childPlay` (children), `wohnen.freeTime` (before `life.freeTime`), `freizeit.freeTime` (before `ai.leisure`); `workTask`: `wohnen.workTask`; `updateNeeds`: `freizeit.tick` and `− wohnen.moodMalus − freizeit.moodMalus` in the mood target; `daily`: `wohnen.daily(); freizeit.daily()`, `hz *= wohnen.hazardMult`, births `× wohnen.birthMult`; `stats`, `state` (`needs.boredom`), `detail`, `save`, `load`.
- `server/life.ts` (3 lines): goal “haus” builds via `wohnen.buildTask` at the real building site; `houseDaily` only starts houses via `wohnen.adoptHouseGoal` (only with real need; the old invisible project path is thereby shut down, ongoing old projects remain); `dailyArrivals` no arrivals as long as `wohnen.crowded()`.
- `shared/protocol.ts` (see above). `client/main3d.ts`: `case "building"`, `FreizeitFx`. `client/three/buildings.ts`: building site + scaffolding. `client/three/models/house.ts`: third story at stage 4. `client/ui3d.ts`: import, bars “Thirst for knowledge”/“Boredom”, `freizeitHtml` in the person panel, `updateWohnenPanel` in the building panel, `KIND/KIND_ICON.baustelle`. `client/style3d.css`: block `#bWohnen`.
- New files: `server/wohnen.ts`, `server/freizeit.ts`, `client/wohnen.ts`, `client/three/models/baustelle.ts`, `client/three/freizeit3d.ts`.

## Tests
All offline without AI, fresh world (`Sim.initFresh()`, 50 inhabitants, 20 houses), script `scratchpad/wohnen/fresh.ts <days> <seed>`.

**360 days, seed 42 (final state of the code, except for the last fix “building plot limit only counts new buildings”):**
| Day | Inhab. | Children < 15 | Houses | max/avg occupancy | Places | Stages 1/2/3/4 | Births | Dead | moved away (pers.) | Avg. boredom | Avg. mood |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 0 | 50 | 19 | 20 | 6 / 2.5 | 118 | 11/9/0/0 | – | – | – | – | 0.20 |
| 90 | 63 | 21 | 22 | 6 / 2.8 | 142 | 6/16/0/0 | 6 | 2 | 3 | 0.24 | 0.62 |
| 180 | 73 | 27 | 24 | 5 / 3.0 | 155 | 5/18/1/0 | 10 | 2 | 3 | 0.28 | 0.61 |
| 270 | 78 | 30 | 28 | 5 / 2.9 | 182 | 5/21/2/0 | 14 | 3 | 7 | 0.32 | 0.60 |
| 360 | 84 | 35 | 28 | 6 / 3.0 | 197 | 4/19/5/0 | 19 | 3 | 7 | 0.35 | 0.53 |
Built: 8 new timber-frame houses, 4 extensions to stage 2, 5 to stage 3, 1 extension to stage 4 in progress; 1 repair. Purchases from foreign traders 1 532 coins (brick/lime/glass were missing from storage). 7 quarrels because of crowding (at the start).
Leisure distribution (activities started): children's games 12 835, crafting 4 508, walk 4 088, skittles 3 827, visit 3 594, dice 3 562, fishing 3 176, storytelling evening 2 191, dance 1 093, choir 518, market day 353.
Chronicle: in the last 100 days 7 leisure entries (storytelling evening, dice, children, dance evening) + 3 building entries – no flood of repetitions.

**Two years (720 days, code state before the last small fixes):**
| Day | Seed 7: inhab. / houses / stages / births / dead / moved away | Seed 1337: inhab. / houses / stages / births / dead / moved away |
|---|---|---|
| 180 | 67 / 25 / 7-18-0-0 / 7 / 8 / 2 | 74 / 26 / 11-15-0-0 / 7 / 4 / 1 |
| 360 | 77 / 25 / 7-16-2-0 / 19 / 10 / 6 | 83 / 26 / 10-12-4-0 / 15 / 5 / 2 |
| 540 | 88 / 25 / 5-12-8-0 / 28 / 10 / 7 | 85 / 26 / 8-11-7-0 / 18 / 8 / 2 |
| 720 | 89 / 25 / 5-10-9-1 / 35 / 16 / 7 | 83 (day 690) / 26 / 2-14-10-0 / 24 / 10 / 9 |
Peak occupancy per house consistently 5–7 (no overcrowding), avg. 2.6–3.7. Growth levels off at 80–90 (arrivals end at 80; births ~12–17/year, deaths 5–8, departures); further up, field per head brakes growth (332 field tiles: below 2.6 per head ≈ 128 inhab. strong brake, no building land below 2.5) – expected equilibrium ≈ 100–130, more if new fields are cleared.
Boredom: avg. 0.2–0.35 in the first year; in the second year it rose to ~0.45 (children tired of playing) – afterwards the novelty penalty for children's games was toned down (run seed 42 above: 0.35 after one year).

**Performance:** fresh world 0.3–0.5 ms per 2-minute step (50–90 inhab.). Live copy with 401 inhab.: 2.1–3.9 s per village day ≈ 3–5 ms per step; share of Housing+Leisure measured ≈ 4.5 % (freizeit.freeTime 147 ms, tick 109 ms, childPlay 63 ms, wohnen.daily 22 ms per 2 days; afterwards activity list cached per hour). `stats()` ≈ 2 ms at 401.
**Old save (401, year 42):** loads without errors, stages from the appearance (5/16/9/0, 215 places), 105 subtenants in the inn + 45 waiting households; no building land (field/head < 2.5) → only wait/move away (≤ 1 household per 4 days), births strongly braked. Saving/reloading checked.
**With Jeff (short direct test, copy, 9 questions):** 8 answered by Jeff (avg. 278 ms), 1 by rule. For waiting households with 150 coins, Jeff chose “move away” three times → since then “move away” is only offered when it is tight/no building land/45 days of waiting. Leisure: skittles, dice, crafting, walk.
**Server test:** port 8462 with a saved test village (without AI): building site (foundation + timber frame grow), scaffolding on the house under extension, panels (stage, places, missing provision, material x/y, “waiting for brick, lime, glass”), person panel (housing, leisure, boredom bar) checked by screenshot, no console errors.

## Known gaps
- Stage 3/4 depends on the storage of brick, lime, glass (economy module). If they are missing, extensions wait 40 days and then buy at high prices (money drains from the family/treasury) – adjust `patience` or prices if necessary once the workshops deliver.
- New building sites send `init` once (new building plot + path); progress and completion only via `building`.
- Capacity grows faster than the population (extensions from wealth) – intended as a genre effect; the upper limit comes from the land (field per head), not from living space.
- The 720-day runs used the state before the last fixes (move-away option, group size ≤ 9, children's novelty, building plot limit only for new buildings); the 360-day run seed 42 used the final state except for the building plot limit.
- Leisure props only for skittles, dance and children's games; storytelling evening, dice and choir take place indoors (visible from the walk to the tavern/church and in the panel).
- No persona entry for boredom/housing (Jeff only sees them through the question text).
