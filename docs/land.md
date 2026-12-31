# Land & Food

Brief: "give the possibility to explore more land, I believe the low stores are due to that".
Live state at the start: year 5, spring, 70 inhabitants, stores around 29, after a flood.

## 1. Diagnosis (original code, offline, AI off, 360 days from the live save)

How food was produced before:

- Farmers produced `0.03 × season factor` per minute while working outdoors. The season factors:

  | Spring | Summer | Autumn | Winter |
  |---|---|---|---|
  | 0.4 | 1.2 | 2.6 | 0 |

  On top came +15% per known food law. **The number of field tiles played no role.** There were 332 fields for 15 farmers, so about 22 per farmer.
- Bakers produced about 7 per day.
- Consumption: about 1.75 rations per person per day. Babies cost an additional 17–20 per day (11 children under 3 years).
- Spoilage: 0.2% of the stock per day, so about 40 per day in winter.

Daily balance per season:

| Season | Farmer yield/day | Net/day |
|---|---|---|
| Spring | 72 | −58 |
| Summer | 200 | +49 |
| Autumn | 379 | +241 |
| Winter | 0 | −125 |

**Land was not the bottleneck.** The causes of the low stores:

- The population grew from 50 to 70 (31 children). The number of farmers rose only from 13 to 15.
- In winter nothing is produced, in spring only 0.4.
- The harvest of year 4 brought about 12,000 rations. With 59–65 inhabitants at the time and less knowledge, that was not enough for winter and spring, which need about 20,000.
- The flood on day 72 made things worse.

Offline (old code) the stock fell to about 36 by the end of spring and there were 15 hungry days. At the same time about 6800 coins lay unused in the community treasury.

## 2. What was built

### Server: `server/land.ts` (new, class `Land`)

**Larger world**

- The map grows from 64×48 to **128×96** (`extendWorld`). The old area keeps all coordinates (offset 0) and is taken over unchanged. Buildings, agents, fields and roads therefore remain valid.
- The new wilderness is generated deterministically from the seed:
  - Ridge with a pass to the east
  - East valley with a brook
  - Pond south of the river
  - Rocky outcrop (SE), hills in the SW and north
  - North forest and fir forest
- The roads are continued by A* from the old east and south ends to the map edge.

**Places (14 with the live seed)**

| Kind | Places | Use |
|---|---|---|
| Fertile land | Clearing at Alder Brook, Pond meadow, Sunny slope, East valley floor | can be cleared into fields, max. 44 fields each |
| Berries | Berry thicket at the north forest, Blackberry slope | Gathering |
| Mushrooms | Mushroom grounds in the fir forest | Gathering |
| Hunting | Game trail at the ridge, Stag wallow in the fir forest | Hunting grounds for life.ts hunters, yield ×1.4 |
| Fishing grounds | Fishing ground at the pond, Trout brook | Fishing |
| Clay and stone | Clay pit, Quarry | Coins for workers and treasury |
| Ruin | Old castle ruin | one-time find of 15–40 coins, observation |

**Fog / exploration**

- The known area is stored as a bitmask (`known`, base64). Initially known are the old board and a ragged edge.
- Exploration happens through the existing activity "explores the area":
  - `explorePool` supplies targets at the fog boundary.
  - Hunters, woodcutters, gatherers and fishers also uncover land on the way.
- A rolling budget (13 tiles per day, cap 52) keeps the pace at **about 53% after one year**.
- Finds go into the chronicle:
  - `addChron` for the first place of each kind, for fertile land and for the ruin
  - otherwise `story`

**Fields count now**

- Farmer yield is multiplied by `1.582·(1−exp(−(fields/farmers)/22))`, with diminishing returns. At the old state (332/15) this gives ≈ 1.0, so the village balance is preserved.
- More farmers without more land bring less per head.
- With full clearing of 2–3 places (+82–125 fields) the factor rises to 1.04–1.15.

**Clearing**

- The village council votes on the external motion `land_rodung`. Without the drama module, clearing starts directly.
- Woodcutters and farmers clear: 950 work minutes per open tile, 1900 per forest tile.
- Farmers clear mainly in winter and spring.
- Every 8 tiles become fields with wheat; the first batch gets a cart track to the nearest road.
- The completion is in the chronicle ("New farmland: …").

**New activities**

- **Fishing**: in winter for farmers; more often in times of hunger.
- **Gathering berries and mushrooms**: seasonal, also for children from 9 and in free time.
- **Stone and clay**: for woodcutters and the smithy.

**Famine relief**

- **Rationing**:

  | Level | Trigger | Portion | Hunger |
  |---|---|---|---|
  | 1 | Reserve < 9 days or coverage until summer < 55% | 0.75 | 0.05 |
  | 2 | Reserve < 4 days | 0.55 | 0.1 |

- **Grain purchase**:
  - The village council votes on the motion `land_korn` (prio 5). Price 0.4 coins per ration.
  - The grain wagon arrives after 1–2 days.
  - In the highest need (reserve < 3 days) the council buys without a vote.
  - The "arithmetic master" from figures.ts orders through the same motion. So there is never a double purchase.
- **Granary**: After repeated shortages the council makes a motion for the existing project `kornspeicher` from drama.

### Hook lines in shared files

All hook lines are marked `[Land]`.

**`server/sim.ts`**

| Place | Hook |
|---|---|
| Field / initFresh | Field `land`; `initFresh` calls `land.load()` |
| `load` | `land.load(s.land)` |
| `save` | `land: land.save()` |
| `indexWorld` | Fog tiles are filtered out, fields excepted |
| `step` / `daily` | `land.step()` / `land.daily()` |
| Farmer yield | `× land.farmYield(a)` |
| `eat()` | `land.portion()` |
| `workTask` | `land.workTask` |
| `decide` | `land.freeTime` |
| Exploration | `land.explorePool` |
| `placeOf` | `land.placeName` |
| `stats` | `land: land.view()` |

**Other files**

- `server/life.ts`: The hunter uses `land.huntPool(a)` with a yield bonus.
- `shared/protocol.ts` (additions only):
  - `WorldMap.known?`
  - `Stats.land?`
  - `LandView`, `PlaceKind`
  - ServerMsg `{type:"fog"}`

### Client

- **`client/three/terrain3d.ts`**:
  - The known texture `uKnown` produces a dark, bluish haze over unknown land.
  - The minimap also shows the fog.
  - `setKnown`/`isKnown`.
  - Without `known` (old server) everything counts as known.
- **`client/three/water.ts`**: Haze on the water.
- **`client/three/props.ts`**:
  - Instanced props in chunks of 20×20 tiles.
  - From about 28 units of camera distance low-poly variants (LOD) are shown, only on a large map.
  - Props in the fog are darkened.
- **`client/three/scene.ts`, `camera.ts`, `api.ts`**:
  - `setKnown`, LOD update per frame.
  - Maximum zoom scales with the map size.
- **`client/main3d.ts`**: message `fog`.
- **`client/land.ts`** (new):
  - Overview box "Land & Food": explored %, fields, yield per farmer, range of the stores, rations, clearing, discovered places.
  - Place diamonds on the minimap.
  - Integrated in `ui3d.ts` and `style3d.css`.

## 3. Balance before/after

All runs: offline, AI off, 360 days from the live save (year 5 day 76).

| Run | Hungry days (stock < population) | Stock at end | Population | Explored | Grain purchases |
|---|---|---|---|---|---|
| old, seed 0 | 15 | 18.4k | 70→86 | – | – |
| old, seed 1 | 15 (1 death from hunger) | 9.7k | 70→96 | – | – |
| old, seed 2 | 15 | 19.1k | 70→89 | – | – |
| new, seed 0 | 1 | 9.4k | 70→87 | 53.5% | 2 |
| new, seed 1 | 1 | 16.6k | 70→90 | 53.2% | 2 |
| new, seed 2 | 1 | 18.3k | 70→85 | 53.9% | 2 |
| new + failed harvest (day 185), seed 0 | 1 | 5.8k | 87 | 53% | 6 |
| old + failed harvest, seed 0 | 15 | 11.1k | – | – | – |

**New, without crisis:**

- The first grain wagon arrives immediately, as an emergency purchase without a vote: 2520 rations for 1008 coins. After that there are only 2–3 ration days.
- Seasonal course: stock about 2.2k at the start of summer, 27–31k at the start of winter, 15–22k at the end of winter. So a winter reserve remains.
- Additional food per year:

  | Source | Rations per year |
  |---|---|
  | Fish | 1.6–1.9k |
  | Berries | 1.4–1.6k |
  | Mushrooms | 0.7–1.1k |
  | Grain purchase | 4.5k |

- 2 places are cleared, so +82–84 fields; the yield factor is 1.03–1.13.
- No deaths from hunger.

**With failed harvest:** The council buys grain several times (about 4900 coins). There is still only one hungry day.

## 4. Performance (headless Chromium, 1400×900)

| View | before (64×48) | after (128×96) |
|---|---|---|
| Village close (26,23, distance 14) | 17.6 fps, 2.78 M triangles, 420 calls | 19.7 fps, 3.09 M triangles, 578 calls |
| Clearing close (34,62, distance 22) | – | 14.5 fps, 3.31 M triangles |
| Overview distance 85 | 12.7 fps, 3.10 M triangles | 12.8 fps, 2.13 M triangles |
| whole map, distance 120 | 14.0 fps (old map) | 9.2–10.4 fps, 2.35 M triangles, ~1100–1350 calls |

Close and medium range, performance stays equally good. Only the overall view of the map, now four times as large, is slower, because there are more draw calls from chunks.

## 5. Tests

- Loading is deterministic: loading twice gives identical terrain, props and places.
- The old area stays unchanged: 0 changed tiles, all 1926 old props are preserved.
- Buildings and agent positions are identical.
- Saving and reloading preserve fog, places and clearing.
- A new world (`initFresh`) runs.
- Test server with AI (port 8451, 60×): no errors, fog messages arrive.
- `tsc` is clean.

## 6. Known gaps

- After each clearing batch `init` is resent. This is rare, but it is a complete map update.
- The north and west edge of the map remains the old edge. It grew to the east and south so that no coordinates shift.
- The exploration budget is not saved. After a restart it starts at 30.
- The 2D client is untested.
- The ruin consists only of stone props.
- `land.ts` still has `rv:*` debug counters in the statistics (harmless).

## 7. The town spreads and the map grows (`server/wachstum.ts`)

- **No fixed radius any more.** Houses, workshops, farmsteads and fields may be built on known land within 12 tiles of anything already settled (`Land.canBuild`). The score still prefers sites near the plaza, so the core stays compact. From 60 inhabitants on, some families look for a plot by an outlying farm or cleared place: 85% of those who work out there, 60% of farmers, woodcutters, foresters, miners and hunters, 35% of others. That is how hamlets begin (section 8).
- **Population.** Villages used to stop taking in newcomers at 80 inhabitants. Now a town "thrives" with bread for 25 days and 3.2 fields per head, and takes people in up to 300.
- **In use** (`Land.inUse`) is the share of usable land (no water, no rock) that is within 5 tiles of a building or field, a road, forest worked by the woodcutters, or a discovered place that is safe.
- **Explored and subjugated** (`Land.tamed`) is the share of usable land that is known and not within 5 tiles of a place that still holds a danger.
- **Above 70% in use or 90% subjugated**, whichever happens first, the map gets 20% more area, at most once in 30 days: 128×96 → 140×105 → … → **256×192**, four times the first size. It grows to the east and south only, so every coordinate stays valid; stored tile numbers (field plots, fertile places, clearing, explored land) are moved to the new width. River, brook, roads and heights continue across the seam. `mendRoads` closes bridges that cross a stream diagonally: nobody can walk between two road tiles that only touch at a corner, and the gap at Alder Brook had kept everything east of it out of reach (17% of the first map).

| Map | Inhabitants | Server, one village day | Init message (gzip) |
|---|---|---|---|
| 128×96 | 62 | 0.45 s | 0.22 MB |
| 256×192 | 62 | 0.62 s | 0.48 MB |
| 256×192 | 317 | 2.3 s | 0.50 MB |

### Finds and dangers

Unknown land has one site per 280 tiles. What it is gets rolled (`FINDS`, percent): farmland 14, timber 11, stone 10, game 10, metal 9, spring 8, clay 8, fish 6, berries 5, mushrooms 4, scenery 9, ruins 3, nothing 3. A site that finds no suitable ground is dropped, so the real shares differ a little. Older saves are rolled once for the land nobody has seen yet. Places without a name of their own are named after the finder.

Timber groves spare the forest by the village, ore veins feed the smelter, springs lower the risk of dying (×0.985 each, at most four), scenery lifts the mood and draws outings.

30% of the sites (scenery 15%) hold a danger. Until it is cleared nobody can use the place. Each morning there is a 25% chance that people set out against the nearest one, two days after its discovery at the earliest: someone with the right trade and one helper, otherwise a group. Work counts double for the right trade; now and then somebody gets hurt and rests for a few days.

| Danger | Alone | Group |
|---|---|---|
| wolves | hunter, watchman | 4 |
| robbers | watchman | 6 |
| loose rock | miner, smith | 4 |
| bog | carpenter, brick maker | 5 |
| adders | healer, hunter | 3 |
| haunting | priest, mystic, philosopher | 5 |

### Explorers

From 40 inhabitants on the village wants an explorer, and one more per 90 people (at most four), until the largest map is explored and safe. The first is somebody curious and brave from a trade with people to spare; later ones come through the labour market and apprenticeships.

- They work at the edge of the known land, see 3.5 tiles far (others 2.5) and uncover about 20 tiles a day each on top of what others find in their free time. When the day's share is used up they draw maps in the school.
- They lead people against dangers: a party sets out with a chance of 60% per morning instead of 25%, one person fewer is enough, distance does not matter, and their own work counts 1.5 times.

In the live world (day 58) the subjugated share rose from 37% to 87% in 200 days with one explorer.

Checks: `tools/growth-check.ts [world.json]`, `tools/finds-check.ts`, `tools/explorer-check.ts [world.json]` (also proves that 90% can be reached at every size).

## 8. Hamlets become villages (`server/weiler.ts`)

Three houses around an outlying farm or cleared place, at least 24 tiles from the plaza, become a hamlet with a name. Its people then build one thing after the other, in their free time and now and then during working hours:

| Building | From | Material | Coins | Effect for the people there |
|---|---|---|---|---|
| Well | 3 houses | 15 stone, 5 boards | 40 | water for better houses, 3% lower risk of dying, a place to meet in the evening; room for 14 houses instead of 8 |
| Chapel | 5 houses, 14 people | 40 stone, 40 boards, 40 nails | 160 | they pray there, the priest rides out now and then |
| Market | 8 houses, 25 people, market right | 40 boards, 20 stone | 120 | one of them becomes the trader; room for 30 houses; the hamlet is a village |

Material comes from the common store. The neighbours pay what they can spare, the treasury adds at most half. The council votes on the market right; after a refusal it is asked again 60 days later. People without buildings of their own keep using those by the plaza (`Sim.taskHelpers`).

Ordinary towns grow slowly: from the live world, a first hamlet appeared within about 130 days in two of six runs. A prosperous town of 120 had a complete village after 37 days.

The Land tab lists every hamlet with its stage and what it waits for; the minimap shows the names. Check: `tools/villages-check.ts [world.json]`.

## 9. Village life (`server/dorf.ts`, class `Dorf`, `sim.dorf`)
Runs on the hamlets of `weiler.ts`: elders and their weight in the council (`sway`, called from `drama.councilTally`), dues,
specialities, gravel roads (`WorldMap.gravel`, blue channel of the road mask), skittles matches, quarrels and separation.
Votes: `dorf_abgabe`, `dorf_strasse`, `dorf_frei`. `moveTiles` keeps the road in place when the map grows.

## 10. Neighbour towns (`server/nachbarn.ts`, class `Nachbarn`, `sim.nachbarn`)
`land.exploredShare()` is the explored share of all land that is neither water nor rock. At `TOWNS.explored` (0.6) a living
explorer finds the first town, two more follow 8–20 days apart; they stay known when the map grows afterwards.
`entwicklung.ts` asks `caravanFrom()` for the origin (75 % a known town), `prices()` for the demand and reports with `onLeave()`.
`stance` (−1..1) below −0.4 means no caravans; votes: `nachbar_vertrag` (120 coins), `nachbar_suehne` (150 coins).

## 11. Illness (`server/krankheit.ts`, class `Krankheit`, `sim.krank`)
| Kind | Serious | Spreads to |
|---|---|---|
| cold, upset stomach | no, never deadly | household, people met indoors |
| fever, pestilence | yes: from 80 inhabitants and day 120 on (`SERIOUS`) and only with the gate "illness" open (section 14); god mode is exempt | the same |

Measured with a copy of the live world, 21 houses: with a council vote, pestilence made 13–22 of 90 people ill (1–3 died) and
37–79 of 140 (4–6 died). Without a quarantine a fever reached 39–58 of 90 people, and nearly everybody when 140 share those 21 houses.
In the check, a quarantine from the first day cuts the cases of four outbreaks from 163 to 98.

## 12. Herds (`server/herde.ts`, class `Herde`, `sim.herde`)
Per farm in `Building.herd`; limits in `HERDE`. `economy.ts` uses `cows(farm)` and `sheep(farm)` for milk and wool.

## 13. Family and life story (`server/familie.ts`, class `Familie`, `sim.familie`)
The tree comes from `AgentInfo.parents` and marriages. The story keeps up to 14 chronicle entries per person, because the
chronicle itself only holds 600; the first entry always stays. Sent with `agentDetail` only.

Checks: `tools/{health,herds,neighbours,village-life,season-report}-check.ts`.

## 14. Gates (`server/reife.ts`, class `Reife`, `sim.reife`)
`level(gate)` is 0 (cannot happen) to 1 (full force): the minimum of four ramps over age, people, density and true discoveries.
`open(gate)` is `level > 0`; the numbers are in `GATES` and in the README (compared by `tools/maturity-check.ts`).
Asked by: `drama.pickEvent` (`EVENT_GATE`: filter, weight × (0.3 + 0.7 × level)), `geld.ts` (storm damage), `economy.ts` (bad years),
`herde.ts` (murrain), `krankheit.ts`, `wesen.ts` (flood, deadly curse), `jahreszeiten.ts`, `ordnung.ts`, `erben.ts`.
God mode calls the events directly and never asks. New hardships must ask here and need a counterpart in god mode.

Measured over two village years, AI off (gates that were open at the end of the period):

| Village | Day 90 | Day 180 | Day 270 | Day 360 |
|---|---|---|---|---|
| new, seed 1 | none, 59 people | storm, 70 | + wild, fire, disaster, illness, poaching, estates, 81 | + frost, drought, 89 |
| new, seed 2 | storm, 67 people | + wild, fire, poaching, estates, 78 | + disaster, illness, 87 | all, 102 |

A town that spreads out quickly stays spared for longer: a copy of the live village had 82 people on day 242 at a density of 3.55 and only three open gates.

## 15. Horses and journeys (`server/pferde.ts`, class `Pferde`, `sim.pferde`)
Limits in `HORSE`. Vote `pferd_kauf`. `drawn()`, `plough()`, `tripTime()`, `tripLoad()` are asked by transport, economy and neighbours.
Travellers are `inside = "@away"`: not on the map, not hungry, not assignable; saved with the journey.

## 16. Generations (`server/erben.ts`, class `Erben`, `sim.erben`)
Heirlooms (`pieces`), upbringing every 10 days for ages 3–14 (`raised`), family reputation by surname (`fame`), workshop succession in `onDeath`.
Coins and houses are still inherited in `drama.inheritance`.

## 17. Seasons (`server/jahreszeiten.ts`, class `Jahreszeiten`, `sim.jahr`)
`fuel` counts days for one house; a winter day burns 0.7, a hard frost up to 1 more. The piles hold 50 per house, are filled in late summer and autumn and hardly in winter.
Votes: `jahr_hilfe` (who gets wood first), `jahr_zisterne`. Measured in a town of 125 with the frost gate forced fully open: a normal winter ends with wood for 12–17 days,
two hard frosts of together 20 days leave houses cold on 5–12 days; nobody froze to death.

## 18. Order (`server/ordnung.ts`, class `Ordnung`, `sim.ordnung`)
A case per unseen theft or poaching; three clues against the same person lead to a trial. About one conviction in seven is wrong in a grown town, practically none in a young one.
`wrong` keeps these verdicts until the truth comes out. Vote `raub_zug`.

## 19. Culture (`server/sagen.ts`, class `Sagen`, `sim.sagen`)
A legend starts as a chronicle entry (`origin` stays untouched), `evening()` is called after storytelling evenings (at most one telling counts in 3 days), numbers grow at most twelvefold.
Vote `sage_stein`.

Checks: `tools/{maturity,horses,generations,seasons,order,culture}-check.ts`.

## 20. River (`server/fluss.ts`, class `Fluss`, `sim.fluss`)
Projects `anleger`, `faehre`, `kahn`. Crews are chosen each morning; people on the water are `inside = "@boat"`. Boats never fish past a bridge or the ferry rope (`crossings()`).
The stock of fish falls with every trip and grows back; below 30 % and in winter nobody goes out. The ferry makes the water tiles between its banks passable (`map.ferry`), slowly and never as a place to stop.
Trips under way are only shown, not saved: after loading everybody is back on the bank. The barge is a boat journey in `nachbarn.ts` (load × 1.6, time × 0.7, no robbers, but it may run aground).

## 21. Care (`server/fuersorge.ts`, class `Fuersorge`, `sim.fuersorge`)
`foster` (child → who, and how: kin, friend, paid), `raised` (kept for life; counts as a child for inheritance if there are no others), `help` (frail person → who looks after them, last visit, days alone).
The council pays 0.35 coins a day per child and 0.25 per old person. Four days without a visit make somebody lonely, which raises the risk of dying and costs the children their reputation.

## 22. Orchard, pottery, renown (`server/obst.ts`, `server/meister.ts`)
First fruit 700 days after planting, full crop after 1440; picked on days 200–262. Renown (`renown` 0..1) grows only above a skill of 0.55: a very good smith is known after about 1.3 years and famous after about three (measured in `tools/craft-check.ts`).

**Seeds.** `sim.obst.seeds` counts what has been collected per kind (`FruitKind`). Sources: `forage` (free time, day 170–290 of the year, 08–17 h, a real walk to the forest edge, 40 % luck; explorers and foresters go more often), `onPlace` (called by `land.discover`: berries, mushrooms, fertile, scenic, ruins; 45 %), `onTraders` (called by `entwicklung.arrive`, 55 % from day 20) and the peddler (1.2 % a day). Traders prefer kinds the village lacks, 6 coins each, never into the last 60 coins. No more is collected than there are free places. The project waits for `OBST.start` = 4 seeds (`waitsFor`). Trees are kept one by one (`trees: {k, d}`), so each bears by its own age; `Building.obst` carries one letter per tree for the 3D model. Ungrafted: first fruit after 1200 days instead of 700, 60 % yield; `pfropfen` lifts the whole orchard. Cherries: days 150–172, the rest 200–262. Four or more kinds soften the blight to 55 %.

## 23. Players and monastery (`server/buehne.ts`, `server/kloster.ts`)
The players choose a legend with a named hero. Votes: `kloster_land`, `kloster_bitte` (grain, quiet Sundays, coins, school). Job `monk`: does not retire, marry or move.

## 24. Time-lapse and sound (`server/zeitraffer.ts`, `client/zeitraffer.ts`, `client/klang*.ts`)
One frame per season as a difference to the last; a whole picture when the map has grown; at most 160 frames, then older ones are thinned out. Served at `GET /timelapse`.
The mix is a pure function (`client/klang-mix.ts`), all sounds are synthesised with Web Audio.

Checks: `tools/{river,care,craft,stage,sound,timelapse}-check.ts`.

## 25. Elder, elections, mayor (`server/wahl.ts`, class `Wahl`, `sim.wahl`)
`head` is an elder, an elected head or (with the town charter) the mayor. A campaign (`run`) lasts 7 days; whoever does not come to the square on the last day has sent word. A vote weighs affection, reputation, the camp,
the promise and kept promises. `measure()` takes the state when somebody takes office, `kept()` compares it at the end of the term; `record` counts kept and broken ones for good.
`sway()` moves every council member towards the head's opinion, up to 0.22 for a popular one. Vote: `wahl_abwahl`.

## 26. Water (`server/wasser.ts`, class `Wasser`, `sim.wasser`)
`foul` 0..1 rises only while the gate "foul" is open. Fully open and without any care it settles at about 0.75, with latrines and drains far below the point where it stinks (0.45). `ill()` is asked by krankheit.ts:
at most 2.4 times as many upset stomachs and 1.9 times as easy to catch anything; the law "Boiled water" nearly halves that. Vote: `wasser_putzen`. Job `bather`.

## 27. Food and drink (`server/kueche.ts`, class `Kueche`, `sim.kueche`)
Goods `honig` and `bier`; beer is no food. Nobody brews while food is rationed or the stores last less than 15 days. `DISHES` lists the ingredients. Job `brewer`.

## 28. Wild animals (`server/wild.ts`, class `Wild`, `sim.wild`; `client/three/wild3d.ts`)
`room()` = what the land can feed (forest and meadow tiles); young come on days 20–170. Measured on the first map: left alone the woods stay above 90 %, two hunters keep them at about 65 %, nine empty them within three years
(`tools/wild-check.ts`). `hunt()` is asked by life.ts, `wolves()` by drama.ts. Vote: `wild_schonzeit` (150 days). The animals on screen only illustrate the numbers.

## 29. The village book (`server/buch.ts`, `client/buch.ts`)
`annals` keeps every season for good, because the chronicle forgets after 600 entries. `GET /book` (one self-contained page without scripts from outside), `GET /away?since=<minute>&ids=…`.
Followed people and the last visit are kept in the browser only.

## 30. Pace of the late game
Two to three years in, villages had full coffers and nothing under construction: urgent questions used up the three council evenings of a season, and everything else on the agenda was dropped.
Now only ordinary questions count, a bigger place has more evenings (`Drama.quota()`: 3, one more per 30 people above 80, at most 7), and building projects wait for their turn. The town charter needs 160 instead of 190 people:
growth slows down around 180, so many villages stayed just below it. Measured from the same saved world over one year (seed 24, day 1080 to 1440): 9 buildings finished instead of 3, 12,400 coins left instead of 20,600.
The weekly levy rests while the chest holds more than 50 coins per person and at least 3000 (`Drama.chestFull()`; added after that measurement).

Checks: `tools/{council,election,water,kitchen,wild,book}-check.ts`.

## 31. Growing up (`server/jugend.ts`, class `Jugend`, `sim.jugend`)
Bonds between children (`friend`, `rival`) come from affection and temperament. A dream is a trade a child is good at; a parent may want another one, and `weigh()`/`allow()` are asked when somebody takes up work.
`away` holds everybody who is out in the world (`wander`, `run`, `war`); they stand at `inside = "@away"`. Without the gate "youth" nobody runs away, no dare ends badly and every wanderer comes home.

## 32. Petitions (`server/bitten.ts`, class `Bitten`, `sim.bitten`; `client/bitten.ts`)
A setting of the world (`on`, saved with it, **false** unless somebody sends `{type:"petitions", on:true, pw}`). While off, nobody asks and god mode's "grave petition" does nothing. Seven small kinds, four grave ones (`SMALL`, `GRAVE`).
Answers go through the god password like speed changes. Whoever gets no answer within 12 days remembers it; after three silences in a row people ask a third as often.

## 33. New beginnings (`shared/landscape.ts`, `server/anfang.ts`, class `Anfang`, `sim.anfang`)
`cleanStart()` turns anything a client sends into a valid start. The terrain comes from `wachstum.ts`; the river valley is tile for tile what it was before. `yield(src)` scales what fields, boats, woods and rock give. Goals only celebrate, nothing is lost when they are missed.

## 34. Town life (`server/stadtleben.ts`, class `Stadtleben`, `sim.stadtleben`)
Needs the town charter. Quarters are counted anew every 60 days, a shop needs skill 0.5 and 60 coins, one shop per 45 people. Rent stays at 2 coins a week until the gate "unrest" opens. Vote: `stadt_miete` (cap).

## 35. War passes by (`server/krieg.ts`, class `Krieg`, `sim.krieg`)
Refugees need the gate "refuge", war the gate "war" and two known towns; at least 1080 days lie between two wars. A war lasts 70 to 140 days. Soldiers never take anything while the stores last less than 25 days.
Votes: `krieg_zuflucht`, `krieg_quartier`, `krieg_miliz`, `krieg_frieden`.

## 36. Inside the houses (`client/innen.ts`, `client/three/innen.ts`)
Only one house is open at a time. The building's model is hidden and a furnished floor stands in its place; people whose `inside` is this house get a bed, a chair, the hearth or the workplace, by what they are doing. Heirlooms and shops come from `GET /house?id=…`.

Checks: `tools/{youth,petitions,beginnings,town-life,war,interior}-check.ts`.

## 37. A day in a life (`server/alltag.ts`, class `Alltag`, `sim.alltag`)
Read only: `GET /day?id=…` puts together today's and yesterday's events, the people somebody met, their hopes and the diary pages. The page and the first-person camera are in `client/alltag-page.ts`.

## 38. The cells (`server/recht.ts`, `RECHT.fined`, `RECHT.cell`)
Two fines are all a feud gets. Whoever stands before the court a third time over an open quarrel spends 3, 5 or 8 days in the cells. Afterwards the two make it up, or the court keeps them apart.

## 39. Miracles for animals (`server/tiere.ts`, `client/tiere.ts`)
Only while petitions are on; the server checks this again for every message.

## 40. Weather effects (`client/wetter.ts`, `client/three/sky.ts`)
Kept in the browser, off by default. While it is off nothing is built or drawn. The weather follows from the day and the season, so everybody who looks sees the same. `?weather=hail,wind` forces it for screenshots.

## 41. Harbour (`server/hafen.ts`, class `Hafen`, `sim.hafen`; `client/three/hafen3d.ts`)
Coast only. One ship per 55 people, at most three; vote `hafen_schiff`. Voyages of 15 to 32 days between day 15 and 255 of the year. The crew is off the map (`jugend.isAway`). A wreck costs the ship; most of the crew walk home. The harbour stays at least six rows away from the road bridge, and ships leave on the side without it.

## 42. Deep mine (`server/schacht.ts`, class `Schacht`, `sim.schacht`)
Projects `tiefschacht` and `pumpwerk`. Water rises with the depth; above 70 % hardly any ore comes up. After a cave-in the trapped people are inside the mine until enough others have dug.

## 43. Lending and debt (`server/kredit.ts`, class `Kredit`, `sim.kredit`)
Loans between people are paid back weekly. The guild bank (project `gildenbank`) pays 2 % on savings, asks 6 % and always keeps a quarter in reserve. Vote: `bank_rettung`.

## 44. Printing press (`server/druck.ts`, class `Druck`, `sim.druck`)
Something new every 9 to 16 days. The almanac raises field quality by 4 %. Vote: `druck_verbot`.

## 45. Daughter village (`server/tochter.ts`, class `Tochter`, `sim.tochter`; `client/tochter.ts`)
Votes `tochter_gruendung` and `tochter_hilfe`. It lives by a small model of its own, day by day, not by a second simulation. `GET /daughter` returns its map, houses and people with their paths for the day; the page moves them by the clock. While somebody is there the page ignores news from home, and coming back opens a new connection.

Checks: `tools/{diary,law,animals,weather,harbour,mine,credit,print,daughter}-check.ts`.

## 46. Newcomers from afar (`server/fremde.ts`, class `Fremde`, `sim.fremde`)
Three invented peoples (`FOLK`) with names, clothes, a feast day and one craft lever each. `who[id].tongue` is how well somebody speaks the language (0 to 1), `accept` how much they belong. At most four families arrive by themselves. A child with one parent from there counts as `born`. Vote: `fremde_recht`.

## 47. A rival town (`server/rivale.ts`, class `Rivale`, `sim.rivale`)
The nearest known neighbour town. Our fame is recomputed every day from buildings, laws, people and contests; theirs grows by itself. The difference moves the lever `handel` by −6 % to +8 %; it only goes below zero once the gate "rivalry" is open. Votes: `rivale_lohn`, `rivale_zoll`.

## 48. Great works (`server/grosswerk.ts`, class `Grosswerk`, `sim.grosswerk`)
`GREAT` lists the projects and their shortest time in days. `room()` limits what can be done in a day, `book()` keeps a place for whoever sets out, and `did()` counts the work, never more than the day allows; all three are asked by `entwicklung.ts`. At a quarter, half and three quarters the next stage costs 35 % of the price; as long as it is owed nobody builds. Vote: `grosswerk_mehr`; whoever saves on the lime doubles the risk of a collapse.

## 49. School of thought (`server/denker.ts`, class `Denker`, `sim.denker`)
A debate every 28 to 50 days, never in winter. The side that wins moves one belief of the listeners a little, and people look more closely at a law they do not know yet. Three wins found a school. The project `hochschule` takes up to eight students for 300 days. Vote: `denker_ketzer`.

## 50. Healers and medicine (`server/heiler.ts`, class `Heiler`, `sim.heiler`)
Injuries: sprain, cut, break. Only a wound that has turned bad raises the risk of dying, and that needs the gate "quacks", like every broken bone. (A scaffold that god mode brings down breaks bones as well.) An operation succeeds in about two of three cases, with a clean knife in more than nine of ten. Vote: `heiler_quack`.

## 51. The town after dark (`server/nacht.ts`, class `Nacht`, `sim.nacht`)
`guard()` (0 to 0.85) comes from watchmen, the lever `nacht` (lanterns, wall) and a reinforced watch. It decides whether burglars and smugglers are caught. Burglaries open a case for the watch (`ordnung.ts`). Vote: `nacht_wache`.

What can be seen of all this in the lanes is drawn by `client/three/gassen3d.ts`; the three new buildings are in `client/three/models/geist.ts`.

Checks: `tools/{newcomers,rival,great,thought,medicine,night}-check.ts`.

## 52. Dogs and cats (`server/gefaehrten.ts`, class `Gefaehrten`, `sim.gefaehrten`)
At most one animal per household, about one dog per ten and one cat per eight people. `guards(home)` stops every second burglar in `nacht.ts`. When the owner dies the household keeps the animal; otherwise it waits twelve days and is taken in by whoever stood closest. Vote: `tier_leine`. The client draws exactly these animals (`client/three/animals.ts`).

## 53. Beneath the grass (`server/grabung.ts`, class `Grabung`, `sim.grabung`)
The site prefers a known place of the kind `ruins`. `FINDS` says what appears at how many percent. Tablets are deciphered at a rate that grows with teachers, scholars, a university and a library; each tablet allows another 25 %. The fate (`flood`, `quarrel`, `leaving`) is drawn when the site is found. Vote: `grabung_schluss`.

## 54. The great fair (`server/messe.ts`, class `Messe`, `sim.messe`)
Announced ten days ahead between day 192 and 216 of the year; not during a quarantine, rationing or a war. `visit()` runs before work is chosen. Guests depend on the known towns, earlier fairs and our fame. Vote: `messe_wache`.

## 55. Inventors (`server/erfinder.ts`, class `Erfinder`, `sim.erfinder`)
`INVENT` holds work, cost, chance and levers. Every failure adds 14 percentage points to the next try; the flying machine never works. The fire engine puts out every second house fire (`drama.ts`). Vote: `erfinder_verbot`.

## 56. Saints (`server/heilige.ts`, class `Heilige`, `sim.heilige`)
`onDeath` weighs reputation, affection, conscience and legends; whoever passes 0.62 can be proposed 40 days later. A saint moves one lever by 3 to 5 %. Votes: `heilige_schrein`, `heilige_spaltung`.

## 57. Water works (`server/wasserbau.ts`, class `Wasserbau`, `sim.wasserbau`)
`plan()` looks for a way from the river bank to the fields with A*, on free known land, and carries on along the fields. The terrain stays what it is (woods on the way become grass); the canal is a list of tiles. Nobody builds on them (`freizeit.onPlay`), new roads only cross at footbridges (`playTile`), and wading costs seven times as much as a road (`sim.walkCost`). `flow()` × `share` gives the extra yield, at most 16 %, and takes up to 55 % off a drought. Vote: `wasser_recht`.

`server/platz.ts` finds free ground for things that are no buildings. The scene is drawn by `client/three/werk3d.ts`; the three new buildings are in `client/three/models/werk.ts`.

Checks: `tools/{companions,beneath,fair,inventors,saints,canal}-check.ts`.

## 58. Watch room (`server/wache.ts`, class `Wache`, `sim.wache`)

As soon as the guild `nachtwache` exists (`gilden.hasWatch`), `daily` places the building `wachstube` (2×2, `near: "well"`) through `entw.placeBuilding`, takes up to 40 coins (at most 20 % of the purse) and opens a building site. Villagers work there (`build`, task `wache_bau`, three at a time): 4200 working minutes are about a week; without helpers it creeps on at 5 % a day. `entw.siteInfo` writes `Building.site` (days left, hands in the last day, missing material) for this and for every council project; the panel shows it. If there is no room, it tries again after 12 days. It stays when the guild dissolves. `life.watchShift` lets a watchman sit by the stove for 15–30 minutes (task `wachstube`), which still counts as duty in `life.nightWatch`. `recht.lockUp` uses town hall, watch room, inn, in this order. The guild's place in the panel points to the building.

## 59. Cider and cellars (`server/keller.ts`, class `Keller`, `sim.keller`)
From day 210 to 330 `daily` presses only fruit nobody needs as food. A barrel has a kind, a day and a quality; `taste()` grows with age. Barrels are tapped at feasts and sold to neighbour towns. The vineyard bears from the third year; grapes are picked in task `weinlese`, the harvest festival is on day 253. Vote: `keller_schloss`.

## 60. Post riders (`server/post.ts`, class `Post`, `sim.post`)
Letters are written in task `brief` and collected in `box`; the rider takes them along (`ride`), and `arrive()` decides about answers, pen friends, parcels and mishaps. Vote: `post_siegel`, which makes lost and opened letters rare.

## 61. Winter life (`server/winter.ts`, class `Winter`, `sim.winter`)
The ice rink needs 7×4 free tiles (`platz.freeSpot`) and disappears in spring, like the snowmen (five at most). Sledges go where the terrain has a slope. The market opens on day 336 for three days unless food is rationed or there is a quarantine or a war. Vote: `eis_wache`.

## 62. Signs in the sky (`server/himmel.ts`, class `Himmel`, `sim.himmel`)
Eclipses come every 420 to 760 days, comets every 820 to 1500, shooting stars on day 132. During an eclipse people look up or hide, depending on fear and knowledge; with the law `himmelslauf` it is announced eight days ahead. The client draws it in `client/three/sky.ts` (`omen`). Vote: `himmel_prophet`.

## 63. Village museum (`server/museum.ts`, class `Museum`, `sim.museum`)
`worth()` collects what could be shown from the other modules; four things are enough for the project. Visits raise learning by a few percent (`mods`). Vote: `museum_schloss`.

## 64. Hot springs (`server/therme.ts`, class `Therme`, `sim.therme`)
An explorer finds a 3×3 spot 11 to 26 tiles from the centre; the bath house is placed beside it (`near: "spring"`). Bathing helps the mood, and patients recover faster. A dry spring comes back by itself; the vote `quelle_graben` shortens the wait.

The scenes are drawn by `client/three/freuden3d.ts` and `werk3d.ts`, the buildings are in `client/three/models/keller.ts`. Checks: `tools/{cellars,post,winter,sky,museum,springs}-check.ts`.

## 65. Slim ticks (`shared/takt.ts`)
Clients that connect to `/ws?slim=1` get one complete tick and then only what changed, per person and per statistic; `null` means an entry is gone. Every five seconds everything is sent again. Connections without the parameter get complete ticks, so old tabs and tools keep working. Check: `tools/ticks-check.ts`.

## 66. Band and choir (`server/musik.ts`, class `Musik`, `sim.musik`)
Three musical people found it (day 150, 50 inhabitants); every rehearsal (task `musik`) raises the skill. `play(occasion)` is called by weddings, funerals and festivals, and on day 158 for the concert. While they play, the view names who holds which instrument, and the client plays the sound layer `band` (`klang.ts`). The bandstand `musikpavillon` waits for a band. Vote: `musik_truhe`.

## 67. Dyes and fashion (`server/mode.ts`, class `Mode`, `sim.mode`)
The dye house `faerberei` needs the law `beize`. Dyeing costs plants, cloth and a coin; it changes `info.look.shirt` and sends the person again as `agentAdded`. Who follows a fashion depends on sociability, stubbornness and friends who already wear it. Vote: `mode_truhen`.

## 68. Front gardens (`server/garten.ts`, class `Garten`, `sim.garten`)
A garden is one tile beside a house, never a door or a path; it can be walked on, but nobody builds there (`freizeit.onPlay`). Care sinks daily and rises in task `garten`. The flower show on day 98 compares care, style and luck. The glasshouse `glashaus` needs the law `glaswaerme`. Vote: `garten_igel`.

## 69. The hermit (`server/eremit.ts`, class `Eremit`, `sim.eremit`)
The hut `klause` is placed by `entw.placeBuilding` with `near: "peak"`: on known land far from the centre and from every house. The hermit's own day is decided in `preDecide`. People who are sad climb up more often (task `rat`). Fog lasts until `lost.until`; an avalanche is dug away by everybody (task `lawine`, 900 minutes). `berghuette` waits for the hut and is built beside it. Vote: `berg_weg`.

## 70. Riddles (`server/raetsel.ts`, class `Raetsel`, `sim.raetsel`)
Five suspects are chosen so that the clues, in a drawn order, leave exactly the right one; the check plays through dozens of cases. The view only names suspects and clues, never the solution. A wrong suspicion is lifted by the vote `raetsel_neu` or by the solution.

## 71. Coffee house (`server/kaffee.ts`, class `Kaffee`, `sim.kaffee`)
Beans arrive while a neighbour town is known. Games change an Elo strength per person; the tournament is on day 318. A ban closes the house until it runs out or the house rule `kaffee_regel` is passed.

The scenes are drawn by `client/three/garten3d.ts` and `werk3d.ts` (`arts`), the buildings are in `client/three/models/kaffee.ts`. Checks: `tools/{band,fashion,gardens,hermit,riddles,coffee}-check.ts`.

## 72. Performance budget (`tools/budget-check.ts`)
Limits for the cost of a village minute (relative to a yardstick measured on the same machine), the size of an update per person, the first message, the packed program and the textures. Raise a limit only together with a reason in the changelog.

## 73. Newer laws (`server/gesetze.ts`)
90 entries appended to `TREE` with `extra: true`. `when` names a condition from `WHEN` (what the village must have), `soft` makes the hardships of a gate rarer (`entw.soften`, used in `reife.level`), `entw.law(id)` asks whether a law is in effect. `entw.baseLaws()` counts only the older laws, for gates and eras. `knowledge.ts` raises the chance to notice and to try out by the share of newer laws, and gives them room of their own in people's heads. List: `docs/laws.md`.

## 74. Academy (`server/akademie.ts`, class `Akademie`, `sim.akademie`)
The motion `akademie_thema` chooses between two open laws; work in the hall (`need` + `tier` per tier) leads to an experiment (`luck`, better with method and a repeated check). A failure costs part of the work, less with the law `versuchsreihe`. Vote against the hardship: `akademie_pruefung`.

## 75. Weather house (`server/wetterwarte.ts`, class `Wetterwarte`, `sim.wetterwarte`)
Forecasts follow the same weather as the picture (`shared/wetter.ts`, `spell()`), whether or not weather is shown. `skill()` grows with two laws, the length of the journal and the second post. The bell is the lever `acker` for a day; `warned()` makes frosts and droughts of `jahreszeiten.ts` milder. Vote: `wetter_posten`.

## 76. Coach line (`server/kutsche.ts`, class `Kutsche`, `sim.kutsche`)
Travellers are inside `@away`; `jugend.isAway` includes them, so nobody plans with them. Vote: `kutsche_wache`.

## 77. Alchemist's kitchen (`server/alchemie.ts`, class `Alchemie`, `sim.alchemie`)
Four brews: ink, spirit (`destillieren`), powder (`schwarzpulver`), porcelain (`porzellan`, sold to known towns). `on()` is true while fireworks are in the sky. Vote: `alchemie_gewoelbe`.

## 78. Painter's studio (`server/maler.ts`, class `Maler`, `sim.maler`)
At most 60 portraits, each belongs to a home; `/house` sends up to four of them to the inside view (`client/three/innen.ts`). Pictures of events carry the words of the chronicle. Vote: `maler_zeichen`.

## 79. Engine house (`server/maschine.ts`, class `Maschine`, `sim.maschine`)
Burns charcoal every day; after 30 days each a belt reaches mill, sawmill and mine. Vote: `maschine_regeln`.

The buildings are in `client/three/models/akademie.ts`; coach, flywheel, smoke and fireworks in `client/three/dampf3d.ts`, drawn by `werk3d.ts` (`steamAge`). Checks: `tools/{laws,academy,weather-house,coach,alchemy,studio,steam}-check.ts`.

## 80. Barn raising (`server/richtfest.ts`, class `Richtfest`, `sim.richtfest`)
A building site with a fifth of its work done sets a day; `lend(a)` is asked in `sim.decide` before work and sends the helpers, `wohnen.lift()` moves the site forward. Helpers are counted per person. Vote: `richt_meister`.

## 81. Fire crew (`server/feuerwehr.ts`, class `Feuerwehr`, `sim.feuerwehr`)
`drama.fireEvent` asks `fights(b)` before it counts a fire. Skill grows with drills, faster with the station (`spritzenhaus`). Vote: `wehr_fass`, water butts at every house.

## 82. Falcon, ferrets and pigeons (`server/falken.ts`, class `Falken`, `sim.falken`)
Project `taubenhaus`. The falcon takes hares only and keeps the closed season of `wild.ts`. Vote: `falken_schlag`.

## 83. Railway (`server/eisenbahn.ts`, class `Eisenbahn`, `sim.eisenbahn`)
Up to two lines, at most `BAHN.max` tiles each. The path goes round houses and squares and has no diagonal steps; it is sent as a flat list `[x, y, x, y, …]`. `ore()` is a factor in `smithy.ts`. Burns charcoal. Vote: `bahn_signale`.

## 84. Gas light and balloon (`server/gaslicht.ts`, class `Gaslicht`, `sim.gaslicht`)
`lamps` of `most` lamps burn gas; the picture draws the same lamp meshes whiter and brighter. The balloon flies towards the nearest unknown land and shows it (`land.spy`). Vote: `gas_pruefer`.

## 85. Theatre (`server/theater.ts`, class `Theater`, `sim.theater`)
A play is made from an entry of the chronicle and performed on three evenings. Vote: `theater_frei`.

The buildings are in `client/three/models/bahnhof.ts`, track and train in `client/three/bahn3d.ts`, everything else in `client/three/dorf3d.ts`, drawn by `werk3d.ts` (`rails`, `village`). Checks: `tools/{raising,fire-crew,falconry,railway,gas-light,theatre}-check.ts`.

## 86. The chronicler (`server/chronist.ts`, class `Chronist`, `sim.chronist`)
`say(key, list)` takes one wording after the other and starts again only when all have been used; it draws nothing from the village's random numbers. `cause(a, b)` finds what a quarrel is about, and `feud.why` keeps it for every later entry. New wordings go into `server/text/chronist.ts`, in all three languages, with every name in every sentence. Check: `tools/chronicle-check.ts`.

## 87. Building gets its turn (`drama.buildingTurn`)
With a full chest (`chestFull`) and two meetings without a question about building, the open project comes before the next urgent matter, and it does not count against the questions of the season.

## 88. Quarrels from the language model (`sim.dialogueOutcome`)
A dialogue that ends in a quarrel is serious only between people who already dislike each other or whose beliefs are far apart, and only one per 50 people and day (at least one). In `drama.dailyFeuds`, feuds cool faster when there are more than one for every two people. Test games without the model do not show such effects: `tools/chronicle-check.ts` plays 24 quarrels a day.

## 89. Flocks overhead (`client/three/vogelzug.ts`)
A flight starts between 5:30 and 8:00 or 17:30 and 19:30 (not in winter), over the place the camera looks at in that moment. From then on only real time moves it (`ZUG.speed`), neither the village clock nor the camera, and it is always finished. The next one follows after `ZUG.rest` seconds. `tools/birds-check.ts` checks this.

## 90. Mutual fund (`server/kasse.ts`, class `Kasse`, `sim.kasse`)
Project `kassenhaus`, from day `KASSE.day` on. Every seventh day (`payday`) members pay `dues` plus `share` of what they own above `keep`; the fund pays the sick, a pension from `old` on and a grant to widows and widowers. What it has beyond `reserve` per member goes weekly to parents of small children and to empty purses (`spend`), and dues above the basic coin shrink when it holds more than `full` per member. A full village chest adds `town` once a quarter. Winter parcels are bought outside, so those coins leave the village. Vote: `kasse_pruefung`.

## 91. Telegraph (`server/telegraf.ts`, class `Telegraf`, `sim.telegraf`)
One pole for every `DRAHT.every` tiles of the first railway line, put up by villagers in their free time. `receive()` picks prices, relatives who moved to a neighbour town, news, or the next move of the game of chess. The client uses the same spacing (`werk3d.ts`, `trips`). Vote: `draht_probe`.

## 92. Photographer (`server/photo.ts`, class `Photo`, `sim.photo`)
A job names the people in the picture; they come in and hold still, and the picture is ready the next day. `sim.marry` calls `wedding()`, `newspaper.ts` asks `front()` for a picture that is at most `FOTO.fresh` days old. The browser gets a short code per person and draws the photograph itself (`client/foto.ts`). Vote: `foto_fragen`.

## 93. Ball club (`server/ballspiel.ts`, class `Ballspiel`, `sim.ballspiel`)
The result of a match is drawn in the morning (`kick`) and told the next day (`after`); in between the view shows only the goals up to this minute. The other clubs play among themselves. Vote: `ball_regeln`.

## 94. Grand hotel (`server/hotel.ts`, class `Hotel`, `sim.hotel`)
Guests are a number, not villagers: sights, season, name of the house, feasts and the railway decide how many come. `tired` rises when there are more than `HOTEL.crowd` guests per inhabitant. `spots` are the places where the client draws them. Vote: `hotel_taxe`.

## 95. Circus (`server/zirkus.ts`, class `Zirkus`, `sim.zirkus`)
Needs a free meadow of 5 × 5 tiles within 45 tiles of the square; if there is none, it tries again after 12 days. `at(x, y)` keeps others from building there. Whoever runs away leaves through `drama.depart`; whoever stays is a new villager. Vote: `zirkus_gitter`.

The buildings are in `client/three/models/hotel.ts`, everything outside them in `client/three/reise3d.ts`, drawn by `werk3d.ts` (`trips`). Checks: `tools/{fund,telegraph,photo,ball,hotel,circus}-check.ts`.

## 96. School trips (`server/ausflug.ts`, class `Ausflug`, `sim.ausflug`)
`go` runs before school and work, so the class of the day skips lessons. Goals lie 5 to 26 tiles from the square (buildings up to 34); the least visited is the most likely. A lost child sits at the goal of the trip; whoever searches there finds it with 35 %, otherwise it comes home the next morning. Vote: `ausflug_seil`.

## 97. Beekeeper (`server/imker.ts`, class `Imker`, `sim.imker`)
Project `imkerei`. These hives come on top of those of the law `bienenkorb` (kueche.ts). `fruit(orchard)` is used by `obst.ts` and is 1 to 1.25 within 14 tiles. Vote: `imker_schleier`.

## 98. Night market (`server/nachtmarkt.ts`, class `Nachtmarkt`, `sim.nachtmarkt`)
No building. An evening lasts from 18:12 to 22:00; it is settled the next morning (`after`): a couple or a story, perhaps a fire. None while the circus is here. Vote: `nacht_glas`.

## 99. Running machines (`server/rad.ts`, class `Rad`, `sim.rad`)
No building. `speed(a)` multiplies the walking speed in `sim.move` on roads and the square, never in winter or storm. `course` finds up to 14 corners round the square; tasks with `wander.ring` visit them in order and at full speed. Vote: `rad_klingel`.

## 100. Little zoo (`server/zoo.ts`, class `Zoo`, `sim.zoo`)
Project `zoo`, possible after a visit of the circus. The animals are not agents: `werk3d.ts` (`animals`) moves them inside `PENS` (`models/tiergarten.ts`). Vote: `zoo_schloss`.

## 101. Electric light (`server/strom.ts`, class `Strom`, `sim.strom`)
Project `dynamo` improves the engine house (`ausbau` 2). The light only burns while `maschine.runs()`. Vote: `strom_sicherung`.

The buildings are in `client/three/models/tiergarten.ts`, everything outside them in `client/three/viecher3d.ts`, drawn by `werk3d.ts` (`sixth`). Checks: `tools/{trip,bees,night-market,bicycle,zoo,electric}-check.ts`.

## 102. Pace of the council (`server/drama.ts`, `[Pacing]`)
`buildGap` = days between two votes on a building: 6 with more than twice, 12 with more than once the reserve in the chest (3000 coins or 50 a head), otherwise 24. If a building is due, `councilTally` puts it on after the other question of the evening. In `entwicklung.ts` a project becomes more likely the longer it has been possible (`asked["frei:…"]`).

## 103. Mushroom season (`server/pilze.ts`, class `Pilze`, `sim.pilze`)
No building. `daily` picks a group on a damp morning between day 180 and 264, `go` (before work) sends it to forest tiles within 30 tiles of the square. `spots` = secret places with an owner; `graves` passes them on or loses them. Vote: `pilz_schau`.

## 104. Dairy (`server/kaeserei.ts`, class `Kaeserei`, `sim.kaeserei`)
Project `kaeserei`, possible with two cows. `wheels` = day and quality of each wheel; ripe after 60 days. What is ripe goes to the stores (`kaese`), to orders of the towns and to the cheese day. Vote: `kaese_keller`.

## 105. Toy maker (`server/spielzeug.ts`, class `Spielzeug`, `sim.spielzeug`)
Project `spielzeug`. `toys` = who has which toy and from whom. The stage stands on the square on Sundays from 15:00 to 16:48, never on the tram line; its hero is somebody from the last 60 entries of the chronicle. Vote: `puppen_frage`.

## 106. Telephone (`server/telefon.ts`, class `Telefon`, `sim.telefon`)
Project `fernsprechamt`. `lines` = ids of the buildings with a wire, one more every four days, at most 18. Vote: `telefon_eid`.

## 107. Picture house (`server/kino.ts`, class `Kino`, `sim.kino`)
Project `kino`, possible with a photographer. A film is shot for 3 to 6 days and runs for three evenings, only while `strom.runs()`. Vote: `kino_kabine`.

## 108. Tram (`server/tram.ts`, class `Tram`, `sim.tram`; timetable `shared/tram.ts`)
Project `remise`. The line joins the two longest arms of road out of the square that do not touch each other. The position of the car follows from the time of day alone, so server and browser agree without sending it. `carry` in `sim.move` lets people get on (`inside = "@tram"`), ride and get off; without current they walk on. Vote: `tram_glocke`.

The buildings are in `client/three/models/neuzeit.ts`, everything outside them in `client/three/strasse3d.ts`, drawn by `werk3d.ts` (`seventh`).

## 109. What comes next (`server/naechste.ts`) and the sections of the Land tab (`client/land.ts`)
Conditions of buildings come from the council's projects (`entw.waiting`), the others stand in `OWN` with the numbers of their module. An expansion counts as begun as soon as it has a view in the statistics. In the browser `GROUPS` says which line belongs where, `NOW` which lines also stand under "Today".

## 110. One language per program (`server/einsprachig.ts`)
A bundler plugin replaces `tx({ en, de, pl })` in `client/text/*.ts` by the table of the world's language; the bundler then drops the other two.

## 111. Homes: own repairs and tradespeople (`server/handwerk.ts`, class `Handwerk`, `sim.handwerk`)
![A ladder at a house where a tradesperson works](images/home-repair.jpg)

No project. `houses.ts` decides what a household wants; `offers` adds what a tradesperson would do for the money. `tried` rolls the result of a repair by the residents (`handy`: practice `craft`, job, a helping friend). `masters` are villagers with a trade on the side (`need`: people for the first and every further one); `order` takes a deposit of 40 %, `workTask` sends the master to the house, `finish` hands over. Improvements stand in `HouseLook.extras`: `dach` slows decay (×0.65), `ofen` halves colds and warms the winter, `fenster` lifts the mood. A bigger house is still a site of `wohnen.ts`, with a `foreman` if there is money left.
**Votes:** none for one's own house. `haus_kredit` decides about a loan from the chest (`askLoan` → `lend`, 5 % of the money above 15 coins a day back). Buildings of the village are extended by `geld.ts` and `entwicklung.ts`, by vote as before.
**Gate `repair`:** a leak (`HouseLook.leak`, a tarpaulin on the roof) costs condition and mood until it is mended, after 24 days at the latest by the neighbours. If a master has two or more orders, a cheap stranger may offer to do it and may vanish with the deposit. Vote: `handwerk_brief`.

## 112. Allotments (`server/lauben.ts`, class `Lauben`, `sim.lauben`)
![Allotments with pumpkins](images/allotments.jpg)

Project `kleingarten`. Up to eight plots, one for each home. From day 20 to 250 of the year a pumpkin grows by `care`, which falls every day and rises with every evening in the garden. Day 250: the scales. Vote: `garten_zaun`.

## 113. Flea market (`server/flohmarkt.ts`, class `Flohmarkt`, `sim.flohmarkt`)
![Flea market on the square](images/flea-market.jpg)

No building. Every 32 to 55 days from nine to three, not in winter, on Sundays or in a storm. `free` lets sellers off work. Finds name dead villagers; an heirloom (`erben.ts`) can change hands by mistake and comes back if the buyer has a heart, or always after the vote `floh_frist`.

## 114. Barber (`server/barbier.ts`, class `Barbier`, `sim.barbier`)
![The barber's shop](images/barber.jpg)

Project `barbierstube`. A visit sets `AgentInfo.look.cut` (1 to 6, 9 = gone wrong; `client/three/people-look.ts`) and exchanges up to three news each way. Vote: `barbier_spiegel`.

## 115. Radio (`server/radio.ts`, class `Radio`, `sim.radio`)
![The radio station](images/radio-station.jpg)

Project `sendehaus`. `on()` follows from the clock and the current. The serial has 12 to 24 episodes and an ending. A false report fills the street the next morning (`run`). Vote: `radio_pruefung`.

## 116. Motor car (`server/auto.ts`, class `Auto`, `sim.auto`; position `shared/auto.ts`)
![The motor car in the water](images/motor-car-pond.jpg)

Project `garage`, needs gravel. `route` goes over the meadow to the nearest road that leads somewhere and 10 to 34 tiles along it. Driver and guest walk to the garage first (`call`); only when both sit does the car leave, and both count as being inside until it is back. Only the route and the minute of departure are sent; server and browser compute the rest. Vote: `auto_fahne` (someone walks ahead with a flag).

The buildings are in `client/three/models/zuhause.ts`, everything outside them in `client/three/daheim3d.ts`, drawn by `werk3d.ts` (`eighth`).

## 117. Furniture (`server/tischler.ts`, class `Tischler`, `sim.tischler`)
![A furnished house without its roof](images/furniture.jpg)

Project `tischlerei`. `at` holds the pieces of every house (at most five; a cradle only with a baby); `~` behind a name means home-made and crooked. A family orders one piece at a time and pays when it is carried in; whoever is short of money or proud builds it alone. `GET /house` sends the pieces as `furn`, `client/three/innen.ts` puts them into the opened house. Vote: `tischler_probe`.

## 118. Swimming hole (`server/badestelle.ts`, class `Badestelle`, `sim.badestelle`)
![Jetty and huts by the river](images/swimming-hole.jpg)

Project `badestelle`, needs water. Open from day 85 to 190 of the year, half past ten to half past seven. At most nine people in the water and 14 on the grass at a time. `skill` grows with every visit; from 0.6 on somebody can swim. One race a year. Nobody drowns. Vote: `bade_wache`.

## 119. Ice house (`server/eiskeller.ts`, class `Eiskeller`, `sim.eiskeller`)
![The ice stall on the square](images/ice-stall.jpg)

Project `eiskeller`, not before day 360 of the game. From day 285 to 352 of the year up to five people cut blocks; `stock` is in percent and melts by season. With ice in the cellar less food spoils (×0.82). Every five to nine days in summer the stall opens from one to half past six and uses 5 percent. Vote: `eis_stroh`.

## 120. Children's camp (`server/zeltlager.ts`, class `Zeltlager`, `sim.zeltlager`)
![Tents and fire in the evening](images/camp.jpg)

No building. Once a year between day 105 and 160, for four days, up to twelve children and one adult. The meadow is looked for 9 to 26 tiles from the square, in a big town up to 48; nobody builds there meanwhile. `day` and `night` keep the children there. Badges stay with the child. Vote: `lager_plane`.

## 121. Dentist (`server/zahn.ts`, class `Zahn`, `sim.zahn`)
![The dentist's practice](images/dentist.jpg)

Project `zahnstube`, needs the village doctor. `aches` says since when a tooth hurts (`AgentInfo.look.ache` is the scarf); the law on brushing teeth makes it rarer. Brave people go soon, others after 16 days at the latest, and some turn round at the door. Vote: `zahn_gas`.

## 122. Flying machine (`server/flieger.ts`, class `Flieger`, `sim.flieger`; position `shared/flug.ts`)
![The flying machine beside the church](images/flying-machine.jpg)

Project `flugfeld`, needs garage and inventors' workshop. An attempt every five days or so, on average a fifth longer than the best one so far, until it goes round the church tower; from then on a flight every Sunday in good weather, not in winter. Only the flight's data and its first minute are sent; server and browser compute the rest. A wreck lies on a roof or in a haystack for 8 to 14 days. Vote: `flug_helm`.

The buildings are in `client/three/models/sommer.ts`, everything outside them in `client/three/sommer3d.ts`, drawn by `werk3d.ts` (`ninth`).
