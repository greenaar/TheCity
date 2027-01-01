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

- Large towns: see section 139.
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
- The exploration budget is not saved. After a restart it starts at 30.
- The 2D client is untested.
- The ruin consists only of stone props.
- `land.ts` still has `rv:*` debug counters in the statistics (harmless).

## 7. The town spreads and the map grows (`server/wachstum.ts`)

- **No fixed radius any more.** Houses, workshops, farmsteads and fields may be built on known land within 12 tiles of anything already settled (`Land.canBuild`). The score still prefers sites near the plaza, so the core stays compact. From 60 inhabitants on, some families look for a plot by an outlying farm or cleared place: 85% of those who work out there, 60% of farmers, woodcutters, foresters, miners and hunters, 35% of others. That is how hamlets begin (section 8).
- **Population.** Villages used to stop taking in newcomers at 80 inhabitants. Now a town "thrives" with bread for 25 days and 3.2 fields per head, and takes people in up to 300.
- **In use** (`Land.inUse`) is the share of usable land (no water, no rock) that is within 5 tiles of a building or field, a road, forest worked by the woodcutters, or a discovered place that is safe.
- **Explored and subjugated** (`Land.tamed`) is the share of usable land that is known and not within 5 tiles of a place that still holds a danger.
- **Above 70% in use or 85% subjugated**, whichever happens first, the map gets 20% more area, at most once in 30 days: 128×96 → 140×105 → … → **256×192**, four times the first size. It grows by the same amount on every side (section 167). River, brook, roads and heights continue across the seam. `mendRoads` closes bridges that cross a stream diagonally: nobody can walk between two road tiles that only touch at a corner, and the gap at Alder Brook had kept everything east of it out of reach (17% of the first map).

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

Checks: `tools/growth-check.ts [world.json]`, `tools/finds-check.ts`, `tools/explorer-check.ts [world.json]` (also proves that 85% can be reached at every size).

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
Projects `anleger`, `faehre`, `kahn`. Crews are chosen each morning; people on the water are `inside = "@boat"`. Boats never fish past a bridge or the ferry rope (`crossings()`). The raft of the rope ferry has a place of its own (`drift`, once per step): `sim.move` asks `ferried`, which keeps people on the bank until the raft lies there. At most 4 step on, 1.5 minutes later it casts off, and they leave it only on the other bank; whoever gets a new errand in midstream starts from there (`lands`). It comes across empty when somebody waits on the other side, and it is saved with everybody on it.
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

What keeps the cost down, and is easy to undo by accident:

- `sim.renew()` lays out new fields and leaves a note that the map or the buildings have changed; `main.ts` builds the message once at the end of the step. Do not put `initMsg()` into the outbox yourself: it costs about 15 ms.
- Whatever is asked for every person or every tile at midnight is counted once and kept for that moment (`life.brood`, `life.hazardMult`, `land.inUse`, `hangbuehne.kept`, `forst.reach`).
- `client/three/weld.ts` joins the parts of a figure; it gives the same result as `mergeVertices` in three.js, about eleven times as fast.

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

## 123. The council's wish list (`server/wunsch.ts`, class `Wunsch`, `sim.wunsch`)
Every villager from 14 on has at most one wish: a building that could be built now. They pick what suits them (the leaning of the later vote), what others talk about and what has been waiting for long. `order()` sorts all open plans by need, waiting time (one point per 60 days, at most 5), share of the wishes and how many other plans depend on them; `dailyProjects` takes the first one the chest can pay for. The Land tab shows the top of the list.

`pace()` replaces the fixed wait between two building votes when there is money: 8 days if nothing is under construction, 12 days if there is one site and more than nine open plans. "Money" means at least 500 coins and five times the price of the plan. In a test game of 600 days the backlog fell from 19 open plans to 5, with 49 votes instead of 32 and the same number of people and the same mood.

## 124. Tree house (`server/baumhaus.ts`, class `Baumhaus`, `sim.baumhaus`)
![The tree house](images/tree-house.jpg)

From 35 people and four children between 6 and 14 on, not in winter and not while food is rationed. It is not a council project: the children take two by two free tiles and build in their free time (1.6 to 3.4 % per visit). When it is finished there is a password, a new one every 16 to 38 days. **Gate `branch`:** a branch breaks, the house falls back to 55 %, nobody is hurt. Vote: `baumhaus_stuetze` (35 coins).

## 125. Pumpkin night (`server/kuerbisnacht.ts`, class `Kuerbisnacht`, `sim.kuerbisnacht`)
![Pumpkin night](images/pumpkin-night.jpg)

One evening between day 256 and 268, from 45 people on and only with allotments, not in quarantine or hunger. `AgentInfo.look.mask` (1 ghost, 2 witch, 3 cat, 4 pumpkin) is set from 17:00 to 22:48 for at most 26 people. At eight there is a dare. **Gate `prank`:** a prank goes too far. Vote: `nacht_glocke`, everybody home at 22:00.

## 126. Lending library (`server/leihbuch.ts`, class `Leihbuch`, `sim.leihbuch`)
![The book cart](images/lending-library.jpg)

From 65 people on; a cart in front of the school that moves to the scholars' library (`buecherei`) once that is built. At most 45 loans at a time; a book is finished after four sittings, overdue after 21 days, lost after 63. One finished book in seven leads to a new hobby. **Gate `book`:** a scandalous novel. Vote: `buch_schrank` (45 coins). In the statistics it is `books`, as `lending` is the credit business.

## 127. Pastry shop (`server/konditorei.ts`, class `Konditorei`, `sim.konditorei`)
![The baking contest](images/baking-contest.jpg)

Project `konditorei`, 85 people, 150 coins. Six of ten birthdays bring a cake. The contest is on the first Sunday between day 62 and 80. `wedding()` is called by `sim.marry`; the cake stands on the square for that day (`view().show`). **Gate `cake`:** it collapses, at a wedding with a chance of up to 40 %. Vote: `torte_statik`.

## 128. Town park (`server/stadtpark.ts`, class `Stadtpark`, `sim.stadtpark`)
![The town park](images/town-park.jpg)

Project `stadtpark`, 120 people, 420 coins, four by four tiles. Open from day 45 to 262. Three boats for two; whoever is in one is counted in `view().rowing` and drawn in it. The band plays on Sundays from 15:00 to 17:30. Two people on a bench like each other a little more afterwards. **Gate `boat`:** a boat tips over in water up to the hips. Vote: `park_westen` (90 coins).

## 129. Ferris wheel (`server/riesenrad.ts`, class `Riesenrad`, `sim.riesenrad`)
![The Ferris wheel](images/ferris-wheel.jpg)

Project `riesenrad`, 240 people, after the dynamo, 1500 coins. It turns from 17:00 to 22:00, on Sundays from 12:30, between day 30 and 268, not in a storm. `view().in` holds the ids of up to eight riders; the browser puts them into the cabins with the colours they wear. **Gate `wheel`:** it stops for two to four hours, and whoever sits in it stays there. Vote: `rad_kurbel` (160 coins).

The wheel (`Wheel` in `client/three/vergnuegen3d.ts`) takes five draw calls however many people ride: rim, bulbs, and one instanced mesh each for cabins, bodies and heads. The buildings are in `client/three/models/vergnuegen.ts`, everything outside them in `vergnuegen3d.ts`, drawn by `werk3d.ts` (`tenth`).

## 130. Working the ground (`server/gelaende.ts`, class `Gelaende`, `sim.gelaende`)

| before | the crew at work | afterwards |
|---|---|---|
| ![Rock between houses](images/rock-before.jpg) | ![Stakes, rubble and a wheelbarrow](images/rock-during.jpg) | ![Grass where the rock was](images/rock-after.jpg) |

**Planning a road.** Every road builder (new houses, work sites, new fields, village roads) asks `price(i)`: grass 2.5, forest 3.5, field 6, rock 11, a big stone 5 more, a fenced yard 10 more. So a road takes a detour of about four tiles for every tile of rock it saves. `lay(path)` turns grass into road at once and marks rock in `cuts`; it becomes road when the crew is through. Map generation uses 22 to 24 for rock against 4 for grass and clears the edges of its roads (`bench`).

**Jobs.** One at a time: `cut` (up to 8 tiles, 420 minutes each), `rock` (10 tiles, 360), `stone` (5 stones, 170), `slope` (9 tiles, 130). A cut always comes first and needs no gate. The others need 35 people, no rationing and no winter; a new one starts with 14 % per day, at least 6 days after the last. Order: rock within two tiles of houses, rock beside roads, fields and clear paths, big stones there, then road tiles whose heights differ by more than 0.075. Up to six people work at once: miners, smiths, woodcutters, carpenters, brickmakers, lime burners, charcoal burners and farmers, farmers mostly in winter. A tile of rock yields 3 stone. Quarry, ore vein, mine and ruins are never touched (`kept`).

**Heights.** `level()` evens out the elevation along the road and takes the edges halfway with it. In the browser a road lies level across its width, and rock stands 0.2 to 0.5 out of the ground (`terrain3d.ts`). `client/three/boden3d.ts` draws the work site.

**On foot.** A rock face costs 60 and a big stone 12, so both are crossed only if there is no other way at all. Whoever wants to go to a place on a rock face stops at its foot (`foot`). Quarry, vein and the crew's own place can be walked on (`site`). No trodden path forms over a big stone. Check: `tools/ground-check.ts`.

## 131. Fences (`server/zaun.ts`, class `Zaun`, `sim.zaun`)

Fences used to be drawn by the browser only, and people walked through them. Now the server decides where they stand: back gardens for about two houses in three, a pasture of 5 × 4 tiles for every farm, rails or dry stone walls at field edges with 22 % gaps. A fence stands on the line between two tiles. `wall` holds the closed edges, `astar()` takes it as its last argument and does not cut corners around a fence end. Carts use it too.

After planning, a flood fill from the square opens a gate wherever a fence would shut something in; doors and clear paths stay free. A garden stays where it is until somebody builds on it. `WorldMap.fences` carries everything to the client. Planning takes 4 to 7 ms and runs once a day and after every change of the map.

In the browser people also step aside for trunks, benches and stones (`Nav.aside`), in a soft arc and never through a fence. That is only what you see; the simulation does not know about these small things. Check: `tools/fence-check.ts`.

## 132. Crossings (`server/stege.ts`, class `Stege`, `sim.stege`)
![A footbridge beside the railway](images/footbridge.jpg)

What people build where the ground is in the way. The crew of section 130 does the work, one job at a time; two crossings are at least 45 days and 12 tiles apart.

**How a place is found.** `walked` sees every path somebody takes. If it is at least 16 tiles long and 1.8 times the straight line, it looks for the water or rock in between and gives that spot weight (`need`), up to 3 per walk; the weight fades by 1.5 % per day.

| Job | People | Needs | What it does |
|---|---|---|---|
| `ford` stepping stones | 35 | weight 8, a stream up to 3 tiles wide | costs 2 per step, slow; boats turn round there |
| `plank` footbridge | 60 | stones used 90 times, or weight 14 where the big river is 3 tiles wide; 5 planks per tile | costs 1.1 per step |
| `steps` | 45 | a clear path that rises 0.055 or more per tile | walking on it is a little faster |
| `terrace` | 45 | a field that drops 0.075 or more per tile | levels the ground; fields carry up to 6 % more |
| `tunnel` | 90 and the law `grubenbau` | weight 40, a ridge 4 to 16 tiles thick | open from the last stroke on, yields 2 stone per tile |

Roads ask for a tunnel from 5 tiles of rock on, rails from 2; the railway digs its own (`railOpen`). Shorter ridges are cut open as before. `WorldMap.cross`, `steps`, `terraces` and `tunnels` carry it to the client; `client/three/stege3d.ts` draws it.

**Gates.** `ford`: 5 % per day at full strength that somebody slips, sometimes with a sprain. `tunnel`: rock comes down behind two or three people, who are dug out after four to nine hours. Check: `tools/crossing-check.ts`.

![Tunnel](images/tunnel.jpg)

**Loads keep to the road** (`sim.haulCost`). For whoever is 16 or older and carries anything except coins or tools, every tile that is not road, square or crossing costs four times as much. In three test worlds the share of these ways that is on a road rose from 61, 71 and 59 % to 83, 92 and 88 %; the ways became 2 to 5 tiles longer. Carts pay 5.4 per tile of grass and 9 in fields and woods.

## 133. Wash day (`server/waschtag.ts`, class `Waschtag`, `sim.waschtag`)
![Everything is pink](images/wash-day.jpg)

From 45 people on, every 12 days, not on Sundays, in winter or in a storm. From 8:30 to 13:00 up to twelve people wash at the wash house, without one at the river near their home; `came` counts them. From 9:30 to 18:30 the lines hang on the nearest free ground (`dryGround` in `client/three/neustadt3d.ts`), never on rails or across a fence. **Gate `sock`:** after a wash day with 22 % at full strength everything is pink for 4 to 7 days. Vote: `wasch_regel` (30 coins), a second tub. Check: `tools/washday-check.ts`.

## 134. Kite day (`server/drachentag.ts`, class `Drachentag`, `sim.drachentag`)
![A kite in the church tower](images/kite-tower.jpg)

From 50 people on, one afternoon a year between day 196 and 250. Up to 14 people fly, the browser shows nine kites; the others watch. In the evening two prizes: the highest flight and the finest crash. **Gate `kite`:** with 45 % at full strength a kite then hangs in the church tower for 8 to 18 days, until somebody climbs up. Vote: `drachen_wiese` (40 coins), a field away from the church. Check: `tools/kite-check.ts`.

## 135. Chimney sweep (`server/feger.ts`, class `Feger`, `sim.feger`)

From 60 people on, one person, one house per working day. A chimney counts as clean for 180 days. `fire()` = 1 − 0.45 × share of clean chimneys, used by `drama.ts` for house fires. People nearby may touch a button. **Gate `soot`:** 2 % per chimney at full strength that the brush gets stuck and the house is full of smoke for 3 to 6 hours. Vote: `feger_besen` (45 coins). Check: `tools/sweep-check.ts`.

## 136. Observatory (`server/sternwarte.ts`, class `Sternwarte`, `sim.sternwarte`)

Project `sternwarte`, 130 people, after the academy, needs the law `fernrohr`, 640 coins. Six nights in ten are clear; then it is open from 20:00 to 24:00, for up to nine people at a time. Research and exploring ×1.04. After a night with at least five looks a new star may be found (3.5 %), named after a villager. **Gate `lens`:** 2 % per such night that the great discovery is a fly. Vote: `stern_deckel` (60 coins). Check: `tools/observatory-check.ts`.

## 137. Department store (`server/kaufhaus.ts`, class `Kaufhaus`, `sim.kaufhaus`)
![The department store at night](images/department-store.jpg)

Project `kaufhaus`, 180 people, after the dynamo, 1800 coins. Open from 9:00 to 19:00 except on Sundays, up to 14 people inside. A purchase costs 2 to 6 coins, a quarter of it goes to the village; on one day in twenty everything is half price. Trade ×1.05, newcomers ×1.03. **Gate `lift`:** the lift stops for 70 to 180 minutes with up to four people, who like each other better afterwards. Vote: `lift_seil` (180 coins). Check: `tools/store-check.ts`.

## 138. Signal tower (`server/signalturm.ts`, class `Signalturm`, `sim.signalturm`)
![The signal tower at night](images/signal-tower.jpg)

Project `signalturm`, 100 people, 340 coins, inland only; by the sea the council builds the lighthouse instead. The keeper is up there from 18:00 on. As long as the lamp burns, fire and flood happen by themselves only 0.65 times as often (`warn()`), nights are a little safer and caravans more frequent. **Gate `lamp`:** a storm puts the lamp out with 30 % at full strength, for 4 to 8 hours. Vote: `turm_glas` (90 coins). Check: `tools/signal-check.ts`.

The three buildings are in `client/three/models/neustadt.ts`; clotheslines, ladder, stuck kite and the beam in `client/three/neustadt3d.ts`, drawn by `werk3d.ts` (`eleventh`).

## 139. Growth of large towns (`server/land.ts`, `wachstum.ts`, `wohnen.ts`)
Large towns used to stop at about 235 people. Three limits depend on fields per head: births fall to 0.15 below 2.2, house plots stop below 2.5, newcomers stop below 3.2 (`GROW.fields`). More fields need the vote `land_rodung`, and with priority 2 it was pushed off the council's agenda of five for years.

- `feeds()` is what the fields feed: tiles × max(1, 0.9 × yield lever `feld`). Births, plots and newcomers use it, so better farming counts.
- `tight()`: at least 80 people (`GROW.town`) and less than 3.7 fields a head. Then `land_rodung` gets priority 5. A smaller village is treated as before.
- Newcomers are sought up to 360 people (`GROW.people`), so that every gate can open fully; the last ones do at 290.

Measured with the same worlds: villages of 70 and 85 people are identical after a year (115 and 132 people). A town of 200 reached 254 after 480 days, with the old rules 218. Check: `tools/bigtown-check.ts`.

## 140. Message in a bottle (`server/flaschenpost.ts`, class `Flaschenpost`, `sim.flaschenpost`)
From 35 people on a bottle washes up every 30 to 70 days, not in winter, and lies there for up to 9 days. Whoever finds it owes an answer and carries it to the water; the next letter comes 12 to 24 days later. From the fifth letter on the writer turns up with 22 % per letter (if there is room and strangers are allowed); after eleven letters the friendship ends. **Gate `letter`:** with 40 % at full strength the letter was meant for somebody else, who is angry and keeps the friend. Vote: `flasche_kasten` (18 coins). Check: `tools/bottle-check.ts`.

## 141. Raft race (`server/flossrennen.ts`, class `Flossrennen`, `sim.flossrennen`)
![Rafts on the river](images/raft-race.jpg)

Once every summer (days 125 to 172), 50 people; three crews of two, four from 90 people on. `stretch()` finds 8 to 17 tiles of river without a bridge, stones or the ferry. They build from 8:30 to 13:00, start at 14:30 and need about 55 minutes. While they row, the crew is "inside" `@raft`, and the client moves the rafts from the start time and the speed, without extra messages. The winners get 20 coins. **Gate `raftwreck`:** one raft falls apart after 30 to 70 % of the way with 45 % at full strength; the crew swims and may catch a cold. Vote: `floss_seil` (40 coins). Check: `tools/raftrace-check.ts`.

## 142. Day nursery (`server/kinderstube.ts`, class `Kinderstube`, `sim.kinderstube`)
![The nursery on its rope](images/nursery.jpg)

Project `kinderstube`, 75 people, 300 coins, near the school. Open on workdays from 8:00 to 15:30 for children from one to five; work goes 1.5 % faster. At 10:00 they walk along a fixed path towards the square and back (`out`), at most 14 children on the rope; the client draws them, the children themselves stay "inside". **Gate `headcount`:** with 3 % per walk at full strength one is missing for one to three hours, or there is one too many. Vote: `stube_muetzen` (55 coins). Check: `tools/nursery-check.ts`.

## 143. Hedge maze (`server/irrgarten.ts`, class `Irrgarten`, `sim.irrgarten`)
![The hedge maze](images/hedge-maze.jpg)

Project `irrgarten`, 110 people, 220 coins, 3 × 3 tiles at the edge of town. The height grows from 22 % to 100 % in 1080 days and decides how long people walk in it (14 to 60 minutes). **Gate `hedge`:** once the hedge is half grown, somebody is late for supper with 6 % a day at full strength, at most every 40 days; family and neighbours shout directions. Vote: `irr_hocker` (45 coins). Check: `tools/maze-check.ts`.

## 144. Sculptor and fountain (`server/bildhauer.ts`, class `Bildhauer`, `sim.bildhauer`)
![The fountain](images/fountain.jpg)

Project `springbrunnen`, 120 people, 520 coins. It may stand closer to its neighbours than other buildings, but never in front of a door, so it finds a place beside the square. Everybody from 16 on votes between the person of best name, the oldest, and somebody who is missed. Carving takes 1500 minutes or 60 days, then the statue is unveiled; after 1440 days there is a new vote. The water runs from 6:00 to 23:00, not in winter. Coins in the basin go to the treasury once a week. **Gate `likeness`:** with 55 % at full strength the statue looks like nobody in town. Vote: `statue_kopf` (90 coins). Check: `tools/fountain-check.ts`.

## 145. Water tower and taps (`server/wasserturm.ts`, class `Wasserturm`, `sim.wasserturm`)
![A burst pipe](images/burst-pipe.jpg)

Project `wasserturm`, 150 people, 900 coins, after the engine house. The plumber lays pipes to the nearest house without a tap: 320 minutes and 6 coins each, not in winter. `tap(home)` is what `wasser.ts` asks before somebody goes for water. With all houses connected people are ill 5 % less and work 1.5 % faster. **Gate `pipe`:** with 1.2 % a day at full strength, three times that in winter, a pipe bursts; houses within 9 tiles are dry until 1100 minutes of work are done, and in winter the street is an ice rink. Vote: `rohr_stroh` (120 coins). Check: `tools/watertower-check.ts`.

The four buildings are in `client/three/models/wasserspiel.ts`; bottle, rafts, the walk on the rope, hedges, statue, water jets, taps and ice in `client/three/wasserspiel3d.ts`, drawn by `werk3d.ts` (`twelfth`).

## 146. Conversations and decisions without AI (`server/gespraech.ts`, class `Gespraech`, `sim.gespraech`)
Used when no AI service is configured, and as the stand-in whenever a call fails or comes too late (`Brain.dialogue(…, instead)`).

- `script(a, b)` picks one of 20 subjects by what the two have in common (news, a hunch, work, family, plans, the current motion of the council, building sites, weather, matters of opinion) and lays out three to seven lines in which one answers the other. Agreement, dispute and what is remembered follow from beliefs, temperament and friendship.
- `freeTime` sends somebody to a person with an aim: peace, a visit, help, learning, meeting a newcomer, family. The other one may refuse.
- `choose`, `faith`, `sharing` and `stranger` replace fixed chances by weights from belief, character, mood, friends and season.
- The season report gets its section on talk from `talk()` with the status `"regel"`.

The lines are in `server/text/gespraech.ts` (more than 430 per language), intents and memories in `server/text/entscheidung.ts`. Mood, food and population stay the same as before over a year. Check: `tools/talk-check.ts`.

## 147. Stork nest (`server/storchennest.ts`, class `Storchennest`, `sim.storchennest`)
![Storks on a chimney](images/storks.jpg)

From 30 people on a pair comes between days 6 and 34, on the same roof as last year if it still stands. After 34 days two to four young hatch, after 64 they learn to fly, between days 182 and 204 all of them leave. Births rise by 3 % while they are there. **Gate `nest`:** with 45 % at full strength the nest sits on a chimney, the people below are a little less happy and catch colds; with 20 % nobody comes that year. Vote: `storch_rad` (35 coins), a cart wheel on a pole, never a chimney again. The client finds the place on the roof with `roofTop` (`client/three/buildings.ts`). Check: `tools/stork-check.ts`.

## 148. Soapbox race (`server/seifenkiste.ts`, class `Seifenkiste`, `sim.seifenkiste`)
![The starting line](images/soapbox-race.jpg)

Once every spring (days 40 to 86), 55 people. `street()` follows the road from every tile near the square to the lowest neighbour, 8 to 18 tiles, and prefers steep, straight streets without tram tracks. Three or four children from 7 to 14 build from 8:30 to 13:00 and start at 15:00, or up to 40 minutes later if somebody is still climbing in. Whoever has not climbed in by then does not start, and with fewer than two carts the race is called off. In the cart they are "inside" `@kart`; the client moves the carts from start time and speed. **Gate `brakes`:** with 50 % at full strength one cart leaves the street after 35 to 80 % of the way and stops in the beds of the nearest house. Vote: `kiste_bremse` (25 coins). Check: `tools/soapbox-check.ts`.

## 149. Lost property office (`server/fundbuero.ts`, class `Fundbuero`, `sim.fundbuero`)
![The auction](images/lost-property.jpg)

Project `fundbuero`, 70 people, 240 coins, near the square. Everybody loses something now and then, careful people less often; the shelf holds 24 things, each with its owner. What lies there for 120 days is auctioned on one day between days 236 and 262, from 15:00 to 18:00; the money goes to the treasury, and some people buy their own things. **Gate `umbrella`:** with 3 % a day at full strength, at most every 50 days, two people claim the same umbrella; it is decided after 3 to 9 days, sometimes by a third person. Vote: `fund_worte` (30 coins). Check: `tools/lostfound-check.ts`.

## 150. Time capsule (`server/zeitkapsel.ts`, class `Zeitkapsel`, `sim.zeitkapsel`)
![The capsule is open](images/time-capsule.jpg)

From 90 people on a box is buried on a free tile near the square (days 95 to 260), with three letters, a guess at the population and two lines copied from the chronicle. After 1800 days it is opened: the guess is compared, a letter and a page are read out word for word; the next box follows at the earliest 330 days later. **Gate `buried`:** with 60 % at full strength nobody remembers the place; wrong holes appear until 420 minutes have been dug or 16 days have passed. Vote: `kapsel_stein` (60 coins). Check: `tools/capsule-check.ts`.

## 151. Chocolate factory (`server/schokofabrik.ts`, class `Schokofabrik`, `sim.schokofabrik`)
![A sticky street](images/chocolate-street.jpg)

Project `schokofabrik`, 130 people, 760 coins. Every 12 days cocoa arrives: 30 sacks by train or ship, otherwise 12 by mule cart. A sack makes about three bars; a bar costs 2 coins, more than 12 left over go to other towns, and couples give each other boxes for 6 coins. **Gate `vat`:** with 1.2 % a day at full strength, at most every 50 days, a vat runs over; up to 12 tiles are sticky until 700 minutes of scrubbing are done, at most 9 days. Children count half. Vote: `schoko_glocke` (110 coins). Check: `tools/chocolate-check.ts`.

## 152. Cable car (`server/seilbahn.ts`, class `Seilbahn`, `sim.seilbahn`)
![The station on the hill](images/cable-car.jpg)

Project `seilbahn`, 170 people, 1100 coins, after the engine house. `summit()` picks the best place for the upper station: high, 13 to 40 tiles away, on known land without water, road or field; trees and rocks there are cleared. It runs from 8:30 to 19:00, not in a storm or quarantine, and brings one to nine guests a day. **Gate `gondola`:** with 5 % a day at full strength, at most every 45 days, it stops for 60 to 170 minutes, but only with people in it; somebody climbs up to them. Vote: `seil_winde` (160 coins). Check: `tools/cablecar-check.ts`.

The three buildings are in `client/three/models/schoko.ts`; storks, carts, auction table, box and holes, chocolate, rope, pylons, cabins and the inn on the hill in `client/three/schoko3d.ts`, drawn by `werk3d.ts` (`thirteenth`). `Line` lays the rope over the upper hull of the ground, so that it clears hills and houses.

## 153. Village oven (`server/backofen.ts`, class `Backofen`, `sim.backofen`)
![Baking day](images/village-oven.jpg)

Project `backofen`, 30 people, 40 coins, near the square. Every 4 days the oven is lit at 6:00. From 7:12 to 11:30 one person per household brings dough, at most 14 loaves; from 13:00 to 19:00 they are fetched. 1.4 flour become 2.2 bread, a loaf stills hunger, and whoever comes meets people. What is still there the next day goes into the store. **Gate `loaves`:** with 20 % per baking day at full strength, at most every 28 days, the loaves are mixed up; pairs of neighbours fall out (60 %) or discover a better recipe. Vote: `ofen_stempel` (25 coins). Check: `tools/oven-check.ts`.

## 154. Raft on a rope and fishing contest (`server/angeln.ts`, class `Angeln`, `sim.angeln`)
![The fishing contest](images/fishing-contest.jpg)

No building; it begins with 50 people. `find()` looks for the row of the river closest to the square with walkable banks and no bridge, stepping stones, rope ferry or landing stage; if something is built there later, the rope moves. At most three people at a time ride for 10 to 22 minutes, "inside" `@tug`. A trip (`trip`) begins 3 minutes after the first one steps on and ends for everybody when the raft is back; whoever comes in between waits for the next one, and the client draws the raft from the same two times. Once a year between days 176 and 232 five to eight people fish from 8:00, the fish are weighed at 12:30, the winner gets 18 coins and 60 % of the weight goes into the store as fish. **Gate `bought`:** with 40 % at full strength one fish was bought; it does not count, and the next one wins. Vote: `angel_waage` (35 coins). Check: `tools/angling-check.ts`.

## 155. Clock tower (`server/uhrmacher.ts`, class `Uhrmacher`, `sim.uhrmacher`)
![The clock tower](images/clock-tower.jpg)

Project `uhrturm`, 80 people, 360 coins, near the square. While the clock is right and somebody winds it, work goes 2 % better. **Gate `wrongclock`:** with 2 % a day at full strength, at most every 50 days, it is 35 to 100 minutes slow (70 %) or fast for 2 to 6 days: `misled` keeps people at breakfast after 7:00 or sends them to locked doors too early, and work suffers by 2 %. The hands in the scene show what the clock says, not what time it is. Vote: `uhr_sonne` (45 coins). Check: `tools/clocktower-check.ts`.

## 156. Palm house (`server/palmenhaus.ts`, class `Palmenhaus`, `sim.palmenhaus`)
![The vine](images/palm-house.jpg)

Project `palmenhaus`, 110 people, 620 coins, needs the law `glaswaerme`. It starts with two plants, and every 18 to 40 days one of 14 kinds is added. Open from 9:00 to 18:30 for one coin, twice as popular in winter; every 45 to 90 days a flower opens from 20:00 to 23:30. **Gate `vine`:** with 1.2 % a day at full strength, at most every 55 days, not in winter and only with three plants or more, one of them takes up to 12 tiles around the house until 800 minutes of cutting are done, at most 11 days. Vote: `palme_ziege` (60 coins). Check: `tools/palmhouse-check.ts`.

## 157. Newspaper office (`server/redaktion.ts`, class `Redaktion`, `sim.redaktion`)
![The newspaper office](images/newspaper-office.jpg)

Project `redaktion`, 140 people, 520 coins, after the printing house. Every day the first sentence of an entry from yesterday's chronicle becomes the headline (festivals and quarrels before small talk), on quiet days one of seven stand-ins. Two children from 9 to 14 sell it on the square before school and in the afternoon. The weekly gazette of the chronicler is not affected. **Gate `falsehood`:** with 2 % a day at full strength, at most every 40 days, the headline is made up; for one or two days up to 16 people at a time pack, then the correction follows. Vote: `presse_lektor` (70 coins). Check: `tools/newspaper-check.ts`.

## 158. Paddle steamer (`server/raddampfer.ts`, class `Raddampfer`, `sim.raddampfer`)
![On a sandbank](images/paddle-steamer.jpg)

Project `dampfersteg`, 180 people, 1400 coins, after the engine house, by the river. From day 20 to day 265 it sails at 10:00, 13:30 and 16:30 for 100 minutes: down, up and home, at most 24 rows each way. `range()` stops two rows before stepping stones and the rope ferry; bridges are no obstacle, the funnel folds. `steamerAt` (`shared/dampfer.ts`) gives the row for a share of the trip, on both sides. Up to 20 passengers are "inside" the landing until the trip is over; whoever arrives too late stays behind. **Gate `aground`:** with 1.2 % a day at full strength, at most every 45 days, it sits on a sandbank for 80 to 200 minutes, or until 300 minutes have been pulled from the bank; the rest of the trip moves back. Vote: `dampf_lot` (120 coins). Check: `tools/steamer-check.ts`.

The five buildings are in `client/three/models/dampfer.ts`; embers, loaves, raft, rods, scale, hands, figures, vine, flower, goat, newspaper, ship, pier and sandbank in `client/three/dampfer3d.ts`, drawn by `werk3d.ts` (`fourteenth`, `sail`).

## 159. How the program for the browser is split (`server/buendel.ts`, `client/spaeter.ts`)
`bundle()` builds an entry and several parts. The page `client/index3d.html` lists the parts that the first picture needs (`@PARTS`) and loads them side by side with one progress bar. Four parts follow by themselves: the models of later buildings (`client/three/models/entw.ts`, see below), the scenes of the expansions (`client/three/szenen.ts`, class `Scenes`) while the ground is being built, the Land tab (`client/land.ts`) when it is opened, or when the browser has nothing else to do, and what only a grown town has (`client/three/stadt.ts`) as soon as there is something of it to draw.

- The name of a part contains a hash of its contents, so it can be cached for ever. After a deploy the old names are gone: `spaeter.ts` tries again after 1.5 and 5 seconds and then reloads the page once (`sessionStorage`, key `thecity.parts`). If it still fails, the village works without its fairs and ferris wheels.
- Never import `szenen.ts`, `land.ts` or anything that only they need from the start program; otherwise it moves back into the first download. `tools/budget-check.ts` measures this: at most 460 KB packed for the first picture, 200 KB later for every village, 80 KB more for a grown town, and the late parts may not be fetched at the start. The same goes for `models/entw.ts`: ask `isEntwKind()` in `client/three/models/arten.ts`, which holds only the list of kinds.
- The server looks at the village: if it has such a building, the page lists the models too (`models` in `buendel.ts`) and the first picture waits for them. Otherwise they follow later, and `scene.ts` (`modelsHere`) then builds the houses that had been waiting. A new kind of building in `entw.ts` must be added to `arten.ts`.
- **The grown town** (`stadt.ts`): railway, tram, gas and arc lamps, fountain, steamer, Ferris wheel and the like from about 100 people on. Moving things are in `TownFx` (`stadt3d.ts`), the models in `buildTown()` (`models/stadt.ts`), which kinds and figures count in `TOWN` and `THINGS` (`arten.ts`). `main3d.ts` asks `isTown()` every two seconds and fetches the part; if the village has such a building when the page opens, the first picture waits for it. `WerkFx` (`werk3d.ts`) and `TownFx` share the base class `Things` (`dinge3d.ts`). Whatever a village can have with less than about 80 people belongs in `werk3d.ts` and `entw.ts`, everything else in the town's part.

## 160. Scarecrow contest (`server/vogelscheuche.ts`, class `Vogelscheuchen`, `sim.scheuchen`)
![Scarecrows on the fields](images/scarecrows.jpg)

No building; 30 people. Once a year between days 52 and 84 one person each from up to nine households puts up a scarecrow, on fields at least 4 tiles apart and as close to the square as possible. They are judged at 15:00, the winner gets 12 coins. Until day 262 they stay and fields carry 1.5 % more. **Gate `lookalike`:** with 45 % at full strength one of them is taken for the elder for 6 to 12 days, and people go there for advice (`strohrat`). Vote: `scheuche_schild` (20 coins). Check: `tools/scarecrow-check.ts`.

## 161. Ice cream cart (`server/eiswagen.ts`, class `Eiswagen`, `sim.eiswagen`)
![The ice cream cart](images/ice-cream-cart.jpg)

No building; 55 people and an ice house with ice in it. Between days 88 and 184 the cart stops at up to five places a day from 12:00 to 19:00, always on to the nearest one; a scoop costs one coin, one per person and day. The flavour changes every seven days. **Gate `cartroll`:** with 2 % a day at full strength, at most every 30 days, it sets off by itself; `slope` always takes the lowest tile next door, at most 14, and stops in the river at the latest. It lies there for 120 to 260 minutes, less if people help. Vote: `eis_bremse` (40 coins). Check: `tools/icecart-check.ts`.

## 162. Vet (`server/tierarzt.ts`, class `Tierarzt`, `sim.tierarzt`)
![The waiting room](images/vet.jpg)

Project `tierarztpraxis`, 85 people, 380 coins. One to four patients a day, not on Sundays, from 8:30 to 15:30, for two coins; farmers bring other animals than the rest. The herds do 2 % better. **Gate `mixup`:** with 3 % a day at full strength, at most every 40 days, two different animals go home with the wrong people for 2 to 5 days; in a quarter of the cases they want to keep it that way. Vote: `tier_schleife` (45 coins). Check: `tools/vet-check.ts`.

## 163. Detective (`server/detektei.ts`, class `Detektei`, `sim.detektei`)
![The detective's office](images/detective.jpg)

Project `detektei`, 115 people, 460 coins. Every 5 to 14 days a riddle, never the same twice running, solved after 2 to 6 days for four coins. Up to 12 chalk marks lead from one door to another; the detective follows them, children too. The secret admirer is the person who likes the client best, and afterwards both know. **Gate `wrongman`:** with 28 % per riddle at full strength somebody innocent is accused, usually somebody the detective does not like; 3 to 7 days later there is an apology. Vote: `detektiv_beweis` (30 coins). Check: `tools/detective-check.ts`.

## 164. Ski hill (`server/skihuette.ts`, class `Skihuette`, `sim.skihuette`)
![The jumping contest](images/ski-hill.jpg)

Project `skihuette`, 145 people, 640 coins, in the hills. `summit()` looks for the highest place 5 to 13 tiles away whose way down is free of houses, water, roads and fields; nobody builds on the slope (`kept`), and its trees are felled. With snow it is open from 9:30 to 17:00 for at most 12 people and two coins. On a Sunday between days 300 and 344 up to eight people jump from 12:30 to 15:00 for 25 coins. **Gate `avalanche`:** with 3 % a day at full strength, at most every 25 days, the slope is shut for 2 to 5 days or until it is dug free; at the contest the second best may end in a haystack. Vote: `ski_zaun` (110 coins). Check: `tools/ski-check.ts`.

## 165. Tube mail (`server/rohrpost.ts`, class `Rohrpost`, `sim.rohrpost`)
![Tubes over the roofs](images/tube-mail.jpg)

Project `rohrpost`, 185 people, 1300 coins, after the engine house. Every 5 days a tube is laid to the next important building within 40 tiles (`FIRST` gives the order), at most nine; trade gains up to 3 %, work 1 %. **Gate `tubejam`:** with 3.5 % a day at full strength, at most every 30 days, a capsule gets stuck for 1 to 4 days, and nothing moves; or (40 %) a love letter is read out in the town hall. Vote: `rohr_buerste` (90 coins). Check: `tools/tubemail-check.ts`.

The four buildings are in `client/three/models/rohr.ts`; scarecrows, crows, cart, patients, chalk marks, slope, skiers, avalanche, tubes and capsules in `client/three/rohr3d.ts`, drawn by `werk3d.ts` (`fifteenth`, `skiing`, `whizz`).

## 166. Mill race (`server/muehlgraben.ts`, class `Muehlgraben`, `sim.muehlgraben`)
![Water under the wheel](images/mill-race.jpg)

Every mill with a wheel (the village mill, the watermill, the sawmill from stage 2) stands on a narrow ditch: out of the river, under the wheel, back into the river. `wheelOf` (`shared/muehlgraben.ts`) says where the wheel sits, for the server and the client alike. `lead` looks for the cheapest way to the water around houses, canal and railway, or into the ditch of another mill. It is there as soon as the mill stands, also in old saves, without a project or a cost; if there is no way, it tries again every 12 days. The tiles are kept in `map.races`; nobody builds or ploughs there, a road or a doorstep gets a small bridge, anywhere else wading takes time. Drawn by `client/three/graben3d.ts`. Check: `tools/millrace-check.ts`.

## 167. Growth on every side (`server/ausdehnung.ts`)
The first tile of the first map lies at `WorldMap.ox, oy` once the world has grown north and west. `riverAt(map, y)` (`shared/river.ts`), `Land.isOld` and the brooks take that into account.

`Land.grow` lets `growWorld` make the new strips, renumbers the tiles (`moveTiles` of the modules that store tile numbers), and calls `moveWorld`: the village is written down as for a save, `moveSave` moves every `{ x, y }` in it and the few positions written otherwise (list `OTHER`), all modules start anew (the same objects, so that late answers of the language model still arrive) and read it. No module can keep an old coordinate on the side. **A new module that saves a position as `[x, y]` has to be added to `OTHER`; one that saves tile numbers needs `moveTiles`.** The daily check only sets `Land.due`; the map grows between two steps of `sim.advance`, about 0.3 s for the largest town.

On the coast the sea stays in the west, so nothing is added there. The view in the browser moves along, and the time-lapse draws older frames where they belong.

Check: `tools/outward-check.ts [world.json] [--list]`. It compares everything before and after; `--list` also shows numbers that stayed the same and might be a tile. Run it on a late game when a module is new.

## 168. Landscapes (`shared/landscape.ts`)
![Sand, rocks and a river in the desert](images/desert.jpg)

`LANDSCAPES`: valley, coast, mountains (`hills` in older saves), forest, plains, desert. `FORMS` says what each does to heights, wood, meadow, rock and sand. The land around the first map is divided into patches about 34 tiles across (`cellAt`); which landscape a patch has follows from the seed, with a chance of 50 % for another one than home. `landAt` blends the forms of neighbouring patches. `WorldMap.zones` holds the result per tile, run-length coded (at most about 7 KB). A coast patch gets a bay. `LEAN` in `wachstum.ts` weights the finds.

In the client `TINT` (`terrain3d.ts`) colours the ground, `AIR` (`scene.ts`) the haze, `WILLOW` (`props.ts`) thins out the willows.

## 169. Bushes (`shared/bushes.ts`, `server/straucher.ts`, class `Straeucher`, `sim.strauch`)
![A bay with a beach and a flowering bush](images/bay.jpg)

`kindOf` tells from a bush's variation and its landscape (`MIX`) whether it is a berry, healing, leafy or rod bush. `BUSH` has the days of flowering and bearing. A picked bush is bare for the rest of the year (`picked`), with the law `rueckschnitt` for 32 days; `beerenkunde` gives 30 % more. One bush gives 3.2 food, 0.5 jars of herbs, 4 bundles of feed or 2.6 wood; 26 bundles carry a sheep, 52 a cow through the winter. Children go more often than adults, the healer goes for herbs; at most eight people at a time. In spring up to 14 new bushes a week, at most one per 15 tiles of open land.

**Gate `caterpillars`:** on day 40 of a year, with up to 16 %, at most every 300 days, three bushes in ten are left. Vote: `strauch_kasten` (nest boxes, 30 coins). God mode: `caterpillar_year`, `berry_year`. Flowers and berries are drawn by `client/three/strauch3d.ts`. Check: `tools/bushes-check.ts`.

## 170. Plans (`server/plaene.ts`, class `Plaene`, `sim.plaene`)
Free time used to be a chain of about a hundred questions, and the first yes decided. Plans come first now: a tree has up to four conditions (`when`), a reason (`why`) and steps, for example

```json
{"when": ["has_rival", "kind"], "why": "it was not right, what was said",
 "plan": [{"do": "chapel"}, {"do": "peace", "who": "rival"},
          {"if": "went_well", "yes": [{"do": "tavern"}], "no": [{"do": "walk"}]}]}
```

- **Lists.** `IS` has 34 conditions, `DO` 15 actions, `WHO` 9 persons ("somebody who is ill"). Each has a description for the model and a function. Persons are looked up when the step begins. Visits are the aims of section "Talk" (`gespraech.send`), bushes are picked as in section 169, the rest is `sim.leisure`.
- **Choosing.** 10 % of free moments, 40 % when fresh news concerns somebody within reach; then `weight` draws from all fitting trees: number of conditions, temperament, conscience, belief, how often it was finished and how people felt afterwards. At most one in 14 people at a time, everybody at most every other day, and a plan ends after a day. During working hours plans wait. A step that cannot be done is skipped.
- **The model** (`ask`): at 9, 13 and 18 o'clock, at least 90 seconds apart in real time, one question at a time, longer pauses after errors. Half of the questions are about one person, whose plan is theirs alone. `check` accepts only names on the lists, 2 to 4 steps on every way, no contradictions and a reason of 8 to 90 characters without markup.
- **Dropping** (`tidy`): not used for 25 days; after 6 uses finished less than 3 times in 10, or mood 0.08 lower on average; the person has died. At most 24 besides the 16 written by hand.

Measured on towns of 124 and 198 people over eight days: no slower than without plans, average mood 0.57 → 0.57 and 0.77 → 0.73 (one run each), and 14 to 18 plans carried out a day. Check: `tools/plans-check.ts` (with a stand-in for the model).

## 171. Plains: wind, horses, a wagon and fire (`server/weite.ts`)

`sim.weite`, client `client/three/weite3d.ts` (`WeiteFx`), numbers in `WEITE`, texts in `server/text/weite.ts`.

- **Wind.** One value from 0 to 1 a day, half of it yesterday's. The project `windmuehle` (70 people) turns it into the lever `muehle`, at most ×1.16. The model is `models/weite.ts`; the sails are drawn by `WeiteFx`, because they turn.
- **Wild horses** live on open grass at least 9 tiles away from every building, best of all where the landscape is plains (`landOfTile`). The tamer is chosen by curiosity against anxiety and makes 7 to 15 % headway a morning, more with a paddock. A tamed horse goes to `pferde.addHorses(1)`; below four animals nobody takes any more.
- **The wagon** costs 30 coins and 12 boards and moves every eight days between day 50 and 262, at most 13 tiles from the farm. `pasture()` tells `herde.ts` where the flock grazes.
- **Fire** (gate `grassfire`) is a list of tiles that grows faster in a wind and only over known grass and meadow, never closer than 4 tiles to a building. It ends when enough has been beaten out (task `loeschen`, at most 16 people), in a storm, or after twelve hours. Burnt tiles are bare of bushes until spring; then `sammeln` and `vieh` are ×1.05 for 90 days. Largest size 46 tiles, 14 with a firebreak (`weite_schneise`). Law `gegenfeuer` softens the gate by 40 %.

![A windmill between the houses on an autumn morning](images/windmill.jpg)

![People beating out a grass fire](images/grass-fire.jpg)

![The wild herd with two foals in the snow](images/wild-horses.jpg)

Check: `tools/plains-check.ts`.

## 172. Deep forest: baskets, syrup and a nose (`server/tiefwald.ts`)

`sim.tiefwald`, numbers in `WALD`, texts in `server/text/tiefwald.ts`; drawn by `WeiteFx` as well.

- **Baskets** (project `korbmacherei`, 55 people): 1 to 3 a day from wood and willow. Whoever owns one brings home a quarter more from the bushes, and the lever `sammeln` rises with the share of owners, at most ×1.08.
- **Syrup** (45 people, day 326 to 358): buckets on 3 to 12 trees within 5 tiles of each other and a kettle on free ground between them. Each visit empties the buckets; 6 measures of sap make two jars. The first jar means pancakes on the square that evening. Law `ahornsaft` doubles the sap.
- **Truffles** (70 people, day 186 to 264): about a dozen hunts in an autumn, 0 to 3 truffles at 14 coins, half for the finder. Gate `snout`: the pig is faster; the council may pay for a muzzle (`wald_maulkorb`).

Check: `tools/deepwood-check.ts`.

## 173. Coast: tides, pearls and whales (`server/kueste.ts`)

`sim.kueste`, client `client/three/kueste3d.ts` (`KuesteFx`), numbers in `KUESTE`, texts in `server/text/kueste.ts`. Nothing happens and nothing is shown before the village knows at least six tiles of beach within 84 tiles of the square, at home or in a bay the map has grown into.

- **Tides** (`shared/tide.ts`) are one smooth function of the time, so server and browser agree without a message: high water every 12 hours and 26 minutes, and every 15 days further both ways.
- **The beach** is worked out once a day: sand beside sea water, without the banks of the river. Below 30 % of high water people walk there (`strandgut`): 1 to 4 shells, driftwood a third of the time, amber 3 times in 100.
- **Pearl divers** (60 people, day 100 to 235): one dive on about four mornings in ten, a pearl in 16 % of dives, 34 coins. Law `perlmuschel`: +60 %.
- **Whales** (45 people, days 60 to 100 and 190 to 250): about ten days a year.
- **Spring tide** (gate `springtide`): only on spring days. Takes 12 % of the wood and leaves salt for 24 days (`feld` ×0.94); with the dyke (`kueste_deich`) both are 30 % and it comes much more rarely. Law `mondflut` softens the gate.

![Whales off the beach](images/whales.jpg)

Check: `tools/coast-check.ts`.

## 174. Mountains: eagles, ice and arches (`server/gebirge.ts`)

`sim.gebirge`, numbers in `BERG`, texts in `server/text/gebirge.ts`, drawn by `KuesteFx`.

- **Places** are found by `rock()`: known rock away from houses, better the higher it is and in the landscape "mountains".
- **Eagles** (30 people) hatch a chick in spring that flies out after 130 days. **The ice cave** (55 people) lowers `verderb` to ×0.95.
- **The aqueduct** (project `aquaedukt`, 110 people, after `wasserleitung`) has no building of its own. The server stores a line of piers from the rock towards the square and leaves out roads, fields and houses; the client draws one straight channel and lets arches span the gaps. `feld` ×1.03, `gesund` ×0.96.
- **Rockfall** (gate `rockfall`): 3 to 7 stones on a road within four tiles of rock, two and a half times as likely in the thaw. Until 260 minutes of work are done, or 12 days have passed, `handel` is ×0.88 and `karawane` ×0.8. Nets (`berg_netze`) catch 85 %. Law `steinschlag` softens the gate.
- **Pictures:** on maps with mountains the highest tops keep snow in their hollows all year (`uCap` in `terrain3d.ts`); mist lies over water from about 5 to 9 in the morning, thickest in autumn.

![An aqueduct crosses a road and fields](images/aqueduct.jpg)

![Mountain tops with snow in summer](images/snowy-tops.jpg)

Check: `tools/mountains-check.ts`.

## 175. Desert: oasis, buried city and sandstorms (`server/wueste.ts`)

`sim.wueste`, client `client/three/wueste3d.ts` (`WuesteFx`), numbers in `WUESTE`, texts in `server/text/wueste.ts`. Everything needs 40 known tiles of open sand in the landscape "desert" within 75 tiles of the square; the list is worked out once a day.

- **Oasis** (30 people): at least 7 tiles from every house. From day 215 to 262 the palms carry 60 portions of dates, stored as `obst`.
- **Buried city** (60 people): six finds of 900 minutes of work each. Every find brings 28 coins and lets more of the walls rise; the finished street makes the village better known (`zuzug` ×1.05).
- **Camp under the stars** (40 people, day 70 to 262): about one evening in three; those who lie there grow closer to each other.
- **Sandstorm** (gate `sandstorm`): 3 to 7 hours in which nobody goes out there. Ten days of sand on the beds (`feld` ×0.95), and half of the unfinished digging is covered again. The hedge (`wueste_hecke`) makes storms four times rarer and shorter.
- **Laws:** `wuestenglas` (`glas` ×1.15) and `luftspiegel`, which softens the gate. Desert villages never run out of sand for the glassworks.

![An oasis with date palms](images/oasis.jpg)

![A buried city, dug out](images/buried-city.jpg)

Check: `tools/desert-check.ts`.

## 176. Far trade: the caravanserai (`server/rast.ts`)

`sim.rast`, numbers in `RAST`, texts in `server/text/rast.ts`, also drawn by `WuesteFx`. Works in every landscape.

- **Project `karawanserei`** (90 people, 3 × 2 tiles, at the edge). `handel` ×1.02, ×1.06 while a caravan rests.
- **Caravans:** 4 to 7 camels for 3 to 5 days, then a break of 18 to 28 days. By day people buy (3 coins, once per caravan), from half past five they sit by the fire and hear the tale of this caravan.
- **Far trade:** on leaving, the caravan takes up to 12 pieces of whatever the village has most of: glass (5 coins each), cloth (4) or pottery (3). At least 6 always stay. The money comes with the next caravan.
- **Loose camels** (gate `camels`): 12 % of the vegetables; the caravan pays for a small part. The gate of the yard (`rast_tor`) prevents nine in ten. Law `hoecker` softens the gate and shortens the break by 15 %.

![Camels rest in front of the caravanserai](images/caravanserai.jpg)

Check: `tools/caravan-check.ts`.

## 177. Nature: map-maker, reserve and botanical garden (`server/natur.ts`)

`sim.natur`, client `client/three/verbund3d.ts` (`VerbundFx`), numbers in `NATUR`, texts in `server/text/natur.ts`.

- **Map-maker** (70 people, a third of the map explored): one sheet for every landscape of which 30 tiles are known, and one for every neighbour town; 420 minutes of drawing each. The sheets hang on a board beside the square. `erkunden` +1 % per sheet (at most 8), `handel` +0.5 % (at most 4).
- **Nature reserve** (vote `natur_park`, from 80 people; asked again after 180 days): a circle of 5 tiles, at least 10 from every house, chosen for trees, water and meadows. `forst.fell` skips trees inside. `gesund` ×0.98, `jagd` ×1.03.
- **Project `botanik`** (100 people, 3 × 2 tiles, at the edge): one bed per known landscape, 160 minutes of searching each. `sammeln` +1 % per bed, `forschung` ×1.03 from four beds. On day 150 the queen of the night opens from half past seven in the evening.
- **Poachers** (gate `poacher`): anger, and one time in two a bed is dug up and has to be found again. The watch (`natur_wacht`, 45 coins) keeps most of them away.
- **Law:** `artenvielfalt` (`feld` ×1.02), which softens the gate.

![The country, sheet by sheet](images/country-map.jpg)

![The nature reserve with its hide](images/nature-reserve.jpg)

![The botanical garden](images/botanical-garden.jpg)

Check: `tools/nature-check.ts`.

## 178. One country: tea house, relay race and regional express (`server/verbund.ts`)

`sim.verbund`, numbers in `VERBUND`, texts in `server/text/verbund.ts`, also drawn by `VerbundFx`; the train itself runs in `werk3d.ts`.

- **Project `teehaus`** (95 people, after `karawanserei`, 2 × 2 tiles, by the square): every caravan brings 90 cups of tea, a great one twice as many. A cup costs 2 coins. Without tea there are nettles, and less joy. `verderb` ×0.98 and `laune` ×1.01 while there is tea.
- **Relay race** (70 people, two neighbour towns): once a year between day 100 and 125. Four runners between 15 and 45 stand at four posts on the road, the start is at two o'clock, the finish is the square. If a runner is held up for 70 minutes, the next one starts anyway. All towns like each other a little better afterwards.
- **Project `express`** (170 people, after `bahnhof`, no building): every day to another neighbour town, 2 to 6 travellers and up to 4 guests. `handel` ×1.05, `zuzug` ×1.04. On the rails every second train is the red one.
- **Stuck train** (gate `stuck_train`): one night, twice as likely in winter. With the plough (`express_pflug`, 60 coins) it is five times less likely on any day.
- **Laws:** `gewuerz` (`verderb` ×0.96) and `ortszeit` (`handel` ×1.02), which softens the gate.

![The regional express leaves the station](images/regional-express.jpg)

![The tea house](images/tea-house.jpg)

Check: `tools/country-check.ts`.

## 179. Building book (`server/hausbuch.ts`, class `Hausbuch`, `sim.hausbuch`)
What the panel of a shared building shows (`client/hausbuch.ts`, `GET /building?id=…`, type `BuildingStory`). The book only watches: it draws no random numbers and changes nothing in the village.

- **Use:** `visit()` is called by `sim.arrive`; `step()` looks every ten minutes who is there. Work out of doors counts for the workplace, and whoever stands right beside a well or a stall counts for it. Kept per building: people and minutes of the last 14 days, the busiest hour, the record, the regulars. Removed buildings leave the book.
- **Age:** `opened()` looks up older buildings (`entw.builtDay`, first goods); later ones are seen when they open. If nothing is known, the panel says so.
- **Goods and achievements** are read when somebody asks. A new kind of building needs a line in `COUNT` (module, field, label) or `MAKES` (good, sources in `economy.ts`), and its label in `server/text/hausbuch.ts`. Facts for one kind only are in `own()`.

Check: `tools/building-book-check.ts`, in all languages.

## 180. Work and spare grain (`server/economy.ts`)
- **`spareFood()`**: rations left over when everybody has eaten until the next harvest is in (day 130), with 45 days on top, some growth of the village and the seed. A full barn in autumn is therefore not spare: it has to last until summer. `entw.surplus()` (caravans, neighbour towns) follows the same limit.
- **`sellGrain()`**: every ten days between the harvest and the end of the year, if there is a merchant; at most half of what is spare and one cart (120) per 40 people, 0.1 coins each, booked as surplus in the ledger.
- **`spareFarmers()`**: farmers beyond the number needed plus a fifth. In `dailyRetrain()` they count as surplus, but only towards a trade that is short of people and never while food is rationed. `pickJob()` sends newcomers to such a trade first.
- **Village check** (`server/lage.ts`, `GET /check`): plain text in English, read-only; the limits are in `LAGE`.

Check: `tools/work-check.ts`, in all languages.

## 181. Evening classes (`server/abend.ts`, class `Abendschule`, `sim.abend`)
From 60 people on, with a school and a teacher, the council may pay for lamps (vote `abend_licht`, `ABEND.price`). On the days in `ABEND.days` there is class from 18:18 to 21:00.

- `enrol()` picks somebody between 17 and 55, more likely the curious and farmers. The subject is the trade that is shortest of hands (`economy.demandTable()`), otherwise one of `LIKED`.
- An evening adds 3 to 5.5 % (`gain`), so a trade takes about two seasons. Then `stepIn()` may send the person over with `economy.becomes()`: only if the new trade is short and the old one can spare somebody, at most one every three days. The old trade stays in `pupils` with skill 1, so the way back is open.
- Gate `twoteachers`: everybody loses 15 %. The book (`abend_buch`) makes it rare.

Check: `tools/evening-check.ts`, in all languages.

## 182. Beavers (`server/biber.ts`, class `Biber`, `sim.biber`)
From 40 people and day 50 on a family may settle on free ground within 4.5 tiles of the river. The pond (4 × 3 tiles) is full after a month, costs 7 per tile to walk through (`wade()` in `sim.walkCost`), and no building or tree takes its place (`keep()`).

- `forst.gnaw()` fells the nearest grown tree, one in five days and at most seven.
- Votes: `biber_frage` (leave them?), then `biber_umzug` (carry them 30 to 62 tiles out, or open the dam). An open dam is mended; after the second time they leave for 120 to 220 days.
- Gate `beaverpond`: the pond tramples part of the crop. `biber_rohr` lays a pipe.

Drawn by `client/three/biber3d.ts` and `beavers()` in `werk3d.ts`; in winter they stay in the lodge. Check: `tools/beaver-check.ts`, in all languages.

## 183. Soap maker (`server/seife.ts`, class `Seifensieder`, `sim.seife`)
Project `seifensiederei` (65 people, law `seife`). A kettle every six days. Bars go to the households (`geld.supply("seife")`, those with least first), to wash day (`quick()`: 65 % of the time), to friends as presents and to the towns.

Gate `greensoap`: about half the village gets `look.green` for three to five days; `client/three/people-look.ts` paints the skin. `seife_probe` makes it rare. Check: `tools/soap-check.ts`, in all languages.

## 184. Salt works (`server/salz.ts`, class `Saline`, `sim.saline`)
From day 220 on, with a tenth of the country explored, an explorer finds a spring: 7 × 5 free tiles, so that the works fit beside it. Project `saline` (80 people, `near: "brine"`) makes about a sack a day and burns a little wood; without wood it is half as much. Salt goes to households and towns; levers `verderb` 0.92 and `handel` 1.01.

Gate `brine`: 30 % for 60 to 90 days, twice as likely in a dry summer. `salz_tiefer` digs a shaft. Check: `tools/salt-check.ts`, in all languages.

`freeSpot()` (`platz.ts`) now leaves out every building, also those one can walk through such as the churchyard, and everything in `map.keep`. `transport.nearBuilding()` keeps houses off the hot spring, the beaver pond and the salt spring.

## 185. Paper mill (`server/papier.ts`, class `Papiermuehle`, `sim.papiermuehle`)
Project `papiermuehle` (100 people, law `papier`, by the river). Rags come from the households (0.022 per person and day) and from children who go round after school; one rag makes seven sheets, more with practice. The village uses 0.09 sheets per person and day, the rest is sold by the 90. Levers `lehre` 1.04 and `forschung` 1.03 while there is paper.

Gate `rags`: 5 to 12 pieces of washing disappear. `papier_lumpen` buys rags outside. Check: `tools/papermill-check.ts`, in all languages.

## 186. Bell foundry (`server/glocke.ts`, class `Glockengiesser`, `sim.glocke`)
Project `glockengiesserei` (120 people). Metal collects for about two months, then a casting day is set; from 17:00 to 21:00 people stand round the pit. The bell cools for 5 to 8 days and is rung. The first three hang in the church, lowest note first (about 220, 277 and 330 Hz), and `client/klang.ts` strikes the hours with them in turn. Later ones are sold for 150 coins.

Gate `crackedbell`: it cracks at the first ring, and 55 % of the metal is left. `glocke_ruhe` lets bells cool twice as long. Check: `tools/bell-check.ts`, in all languages.

Salt works, paper mill and bell foundry are in `client/three/models/stadt-gewerke.ts`, pit and spring in `client/three/gewerke3d.ts` (part of the grown town); the soap house is in `client/three/models/siederei.ts`.

In `amt.ts`, `choose()` now rather takes somebody who has no other post.
