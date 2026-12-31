# Development: knowledge tree, major projects, apprentices, strangers, town charter

As of: 24 Dec 2026. Module `server/entwicklung.ts` (class `Entwicklung`, `sim.entw`), data and tuning knobs in `server/wissensbaum.ts`.
Client: `client/entwicklung.ts` (the "Development" tab in the overview, badges in the person window, God buttons), `client/three/entw3d.ts` (stone paths, lanterns, town wall, market stalls, stone bridge, covered wagons), `client/three/models/entw.ts` (building models).
**Not live yet**: tested offline and on a separate test server (port 8497, copy of the world).

The owner's brief: "The village should develop faster." In year 15 all 6 real natural laws had been discovered, knowledge was stagnant, 22,000 stores and 11,600 coins sat unused, and 78 of 152 inhabitants were children.

All hooks in shared files carry the comment `[Development]`.

## 1. Knowledge tree

The flat list of laws is now a tree. The old 6 laws (and the esotericist's 3 herb laws) are tier 1.
On top come **65 new true laws** in tiers 2 to 6 (the original 40 plus 25 historical additions below) and **8 new fallacies**.
Each law has prerequisites (`requires`). Only when all of them have been discovered in the village (`sim.discovered`) can the law even be conjectured.

Discovery remains a process as before (`knowledge.ts`): observe → conjecture → test → pass on → be convinced → chronicle. The College in the Mist can write laws into the book; fallacies get refuted.

New is **ripeness** (`isRipe`, `dailyRipen`): every day, a true law of tier 2 or above whose prerequisites are met becomes "ripe" with probability `√research-lever × hint / reifTage[tier]`. Only then can anyone observe it. This is the main lever for pacing. Ideas from wandering scholars make a law of tiers 2–3 ripe immediately; every true idea from travelers (including merchants' gossip) triples the ripening chance for 90 days. Fallacies need no ripeness: superstition spreads faster than knowledge.

The hooks:
- `knowledge.observe`: only laws whose prerequisites are met and that are ripe; higher tiers are also noticed less often (`TUNING.notice`).
- `figures.ts` (the figures' nonsense) and `gilden.ts` (God button "Breakthrough"): respect the prerequisites.

New laws have **no** old `effect` field, so they don't change the old counters (danger ×0.85 per health law, etc.). Their effect runs through **modifiers** (`mods`). A modifier applies as long as a living inhabitant knows the law (`knownLaws`) or it is written in the College's book. If the village forgets a law, it also loses the law's effect.

### Modifiers and where they take effect

| Modifier | Effect in code |
|---|---|
| feld, wachstum | Harvest yield (`economy.quality`) and growth of the crops (`dailyFields`) |
| acker, muehle, backen, holz, saege, weben, vieh, ziegel, kalk, glas, fleiss | Work output in `economy.work` per task type (`entw.workMult`) |
| leder | Tannery (`entw.work`) |
| verderb | Spoilage of food (`economy.step`) |
| gesund, kinder | Mortality risk (`sim.daily`, children under 6 additionally) |
| geburt | Birth chance |
| werkzeug | Tool wear (`smithy`) |
| fisch, sammeln, jagd | `land.addFood`, hunters in `life.ts` |
| erkunden | Daily exploration budget (`land.ts`) |
| lehre | Passing knowledge on to children and apprentices (`knowledge.daily`), apprentices' skill |
| forschung | Ripening and noticing of new laws |
| handel, karawane, zuzug | Merchants' prices, interval between caravans, chance that a guest stays |
| bau | Progress of major projects |
| weg | Walking speed on roads (`sim.speedAt`) |
| forst | Planting and growth of trees (`server/forst.ts`) |
| nacht | Protection at night (`life.nightWatch`, via `entw.nightBonus`) |
| laune | Added to mood (+0.06 at most) |

### The laws

| Tier | Law | requires | unlocks / effect |
|---|---|---|---|
| 2 | Turnips before grain: crop rotation | brache | Harvest ×1.1 |
| 2 | Wood ash fertilizes the field | brache | Harvest ×1.06 |
| 2 | Oak bark tans hides | eichenrinde | **Tannery** (project), tanner profession, leather good |
| 2 | Airy granaries keep grain | mondsaat | Spoilage ×0.88; **Great Granary** |
| 2 | Captured water stays pure | quellwasser | Mortality risk ×0.95 |
| 2 | Boiled water for the sick | fieberkraut | Mortality risk ×0.95, children ×0.92 |
| 2 | Weirs against the current | blaupilz | Fishing ×1.4 |
| 2 | To the wallows before the rain | quellwasser | Hunting ×1.3 |
| 2 | Beech charcoal makes tough iron | eichenrinde | Wear ×0.85 |
| 3 | The heavy moldboard plow | fruchtfolge, buchenkohle | Field work ×1.3 |
| 3 | Falling water drives a wheel | fischreuse | **Watermill** |
| 3 | Leather grips spare the tools | gerben | Wear ×0.85, work ×1.03 |
| 3 | Soap from ash and tallow | aschduenger, sudkessel | Mortality risk ×0.92; **Bathhouse** |
| 3 | Lime mortar binds stone | trockenspeicher | Lime ×1.2, building ×1.1; **Stone paths** |
| 3 | Clover makes rich milk | fruchtfolge | Milk & wool ×1.3 |
| 3 | The treadle loom | kleeweide | Weaving ×1.5 |
| 3 | Fell only the old trees | aschduenger | Wood ×1.3 |
| 3 | Dry herbs in the dark | fieberkraut, blaupilz | Mortality risk ×0.95 |
| 3 | Cold smoke keeps meat | fischreuse | Spoilage ×0.85 |
| 4 | The stone arch bears | kalkmoertel | Building ×1.1; **Stone bridge** |
| 4 | Clay pipes carry water | kalkmoertel, quellfassung | Mortality risk ×0.96; **Aqueduct** |
| 4 | Slow firing for hard bricks | kalkmoertel | Brick ×1.4 |
| 4 | Fern ash makes clear glass | seife, ziegelbrand | Glass ×1.5 |
| 4 | Clean hands at childbirth | seife | Children ×0.78, births ×1.1 |
| 4 | The waterwheel drives the saw | wasserrad | Sawing ×1.6 |
| 4 | Tallow candles burn through the night | seife | Mood +0.01; **Lanterns** |
| 4 | Three-field rotation | fruchtfolge, schwerer_pflug | Harvest ×1.12, growth ×1.05 |
| 4 | The long scythe | schwerer_pflug | Field work ×1.12 |
| 4 | Bees on the clover | kleeweide | Harvest ×1.04, mood +0.01 |
| 5 | Paper from rags | saegemuehle, trittwebstuhl | Teaching ×1.2; **Library** |
| 5 | Oak-gall ink never fades | papier, gerben | Research ×1.2 |
| 5 | Reckoning on lines | papier | Spoilage ×0.92, trade prices ×1.1, fraud is noticed more easily |
| 5 | The north stone shows the way | buchenkohle, papier | Exploration ×1.5, caravans ×1.2 |
| 5 | Ground glass magnifies | pottasche, papier | Research ×1.15, teaching ×1.1 |
| 5 | Pulleys lift heavy loads | gewoelbe | Building ×1.3 |
| 5 | Keeping wounds clean | hebamme, kraeuterkunde | Mortality risk ×0.9; **Infirmary** |
| 6 | Movable type | galltinte, linsen | Teaching ×1.4, research ×1.1 |
| 6 | The escapement measures the hours | flaschenzug, nordstein | Work ×1.06 |
| 6 | Wind grinds even in winter | flaschenzug, wasserrad | Mill ×1.25 |
| 6 | Irrigation ditches | tonroehren, dreifelder | Harvest ×1.1, growth ×1.06 |

Fallacies (believed, tested, refuted; no effect): bloodletting at full moon, the new-moon band pulls more easily, bread for the mill wheel, thunder leather tears, blue glass against plagues, names on paper lure evil, a dying light foretells death, juniper smoke against plagues.

### Historical additions (tiers 2–6)

Twenty-five more true laws, each grounded in what people actually learned historically and all working through the existing modifiers and prerequisites (71 true laws at that time). Texts in `server/text/wissensbaum.ts` in en/de/pl; validated by `tools/tree-check.ts` (ids, tiers, places, prerequisite cycle, levers, translations).

| Tier | Law | requires | effect |
|---|---|---|---|
| 2 | `egge` — the drag harrow breaks clods and covers seed | brache | fieldwork ×1.06, harvest ×1.02 |
| 2 | `saatgut` — brine separates light, hollow seed from good seed | mondsaat | harvest ×1.04 |
| 2 | `mist` — stable dung feeds the field | brache | harvest ×1.05 |
| 3 | `abtritt` — privy downhill and away from the well | quellfassung | mortality ×0.97, child mortality ×0.96 |
| 3 | `essig` — sour beer/wine makes preserving vinegar | sudkessel | spoilage ×0.87 |
| 3 | `netz` — wide net with cork floats and stone sinkers | fischreuse | fishing ×1.2 |
| 3 | `hufbeschlag` — nailed iron horseshoes | buchenkohle | roads ×1.05, caravans ×1.05 |
| 3 | `keller` — a cellar dug into the hill stays cool | trockenspeicher | spoilage ×0.92 |
| 4 | `marla` — marl sweetens sour fields | aschduenger, kalkmoertel | harvest ×1.06 |
| 4 | `kummet` — padded horse collar for the heavy plough | lederriemen, schwerer_pflug | fieldwork ×1.07 |
| 4 | `schafpferch` — sheep folded on the stubble | kleeweide | livestock ×1.08, harvest ×1.03 |
| 4 | `walkmuehle` — water hammers full the cloth | wasserrad, trittwebstuhl | weaving ×1.25 |
| 4 | `kalkweiss` — lime wash on the walls | kalkmoertel | mortality ×0.97, child mortality ×0.96 |
| 4 | `backofen` — domed stone bake oven | kalkmoertel | baking ×1.12 |
| 4 | `winkelmass` — plumb line and square | kalkmoertel | building ×1.07 |
| 5 | `vierfelder` — wheat, turnips, barley, clover in four fields | dreifelder, kleeweide | harvest ×1.08, livestock ×1.05 |
| 5 | `saatdrill` — wooden seed drill sows in rows | schwerer_pflug, sense | growth ×1.05, harvest ×1.04 |
| 5 | `ziffern` — ten figures and nought | rechenbrett, papier | teaching ×1.06, trade ×1.08, research ×1.05 |
| 5 | `hydraulischer_kalk` — lime burned with clay sets under water | kalkmoertel, ziegelbrand | building ×1.1 |
| 5 | `eisenfluss` — blast furnace with wheel-driven bellows | wasserrad, ziegelbrand, buchenkohle | tool wear ×0.9, building ×1.05 |
| 5 | `nachtwache` — lantern-and-horn night watch | talglicht | night ×0.85 |
| 6 | `fernrohr` — two lenses in a tube | linsen | exploration ×1.25, research ×1.1 |
| 6 | `quadrant` — pole star height over a quarter circle | nordstein, rechenbrett | exploration ×1.2, caravans ×1.06 |
| 6 | `impfung` — cowpox scratched into the arm | wundpflege, hebamme | mortality ×0.94, child mortality ×0.9 |
| 6 | `wechselbrief` — written bill of exchange | papier, galltinte, rechenbrett | trade ×1.08, caravans ×1.06 |

### Eras

The era follows from the number of discovered true laws and from key laws. A change goes into the chronicle (everyone learns of it), the report, the newspaper and the "Development" tab.

| No. | Era | from laws | Key | visible |
|---|---|---|---|---|
| 1 | Age of Huts | 0 | – | – |
| 2 | Age of the Plow | 11 | Crop rotation | Tannery, new fields |
| 3 | Age of Mills | 17 | Waterwheel, lime mortar | Watermill, stone paths |
| 4 | Age of Stone Buildings | 25 | Vault | Lanterns, stone bridge, bathhouse |
| 5 | Age of Writing | 32 | Paper | Library, schoolhouse |
| 6 | Age of Towns | 36 | Paper **and town charter** | Town hall, market, wall |

The 9 laws the world already knows count too.

### Roads, forest and household (tiers 2–5)

Twelve true laws and one superstition, appended at the end of `TREE` because saves refer to laws by position. `reif` sets an own mean ripening time where the tier's default would be too slow.

| Tier | Law | requires | effect |
|---|---|---|---|
| 2 | `wegebau` — ditches and a cambered road | quellwasser | **Gravel roads** |
| 2 | `pfropfen` — grafted fruit trees | mondsaat | foraging ×1.3 |
| 2 | `saegegrube` — two sawyers over a pit | eichenrinde | **Sawmill** |
| 2 | `aufforsten` — a young tree for every one felled | aschduenger | **Forester's lodge** |
| 3 | `fettgerbung` — greased hides | gerben | tannery ×1.35 |
| 3 | `labkaese` — rennet cheese | trockenspeicher | livestock ×1.1, spoilage ×0.94 |
| 3 | `hopfen` — hopped beer | sudkessel | spoilage ×0.95, mood |
| 3 | `pflaster` — paving on a bed of sand | wegebau | **Stone paths** (with lime mortar) |
| 4 | `kamin` — walled chimney | kalkmoertel | mortality ×0.96, child mortality ×0.94 |
| 4 | `speichenrad` — spoked wheels | lederriemen | roads ×1.04, caravans ×1.08 |
| 5 | `gattersaege` — several blades in one frame | saegemuehle, eisenfluss | **Gang saw** |
| 5 | `forstordnung` — fell only what grows back | plenterschlag, aufforsten, papier | trees ×1.3, woodcutting ×1.1 |
| 2 | `kreuzweg` (false) — a coin under the crossroads | wegebau | costs a coin |

**Mud:** for a day after a storm, in the first 20 days of spring and the last 30 days of autumn the ground is wet. Walking speed is then ×0.82 on dirt roads, ×0.96 on gravel, unchanged on stone, and ×0.9 on open ground (`TUNING.matschWeg`, `matschLand`).

**Living forest** (`server/forst.ts`): every 120 wood a tree near the woodcutter's hut falls and leaves a stump. Stumps sprout by themselves after about 1,500 days; a sapling needs 6 years to grow. The stand is compared with the first day; below 75% the woodcutters bring home less, down to 55%. The forester plants a tree per 900 working minutes and tends young trees in winter; the lever `forst` speeds up both planting and growth. Every ten days outside winter (`seed()`) gaps close and the forest seeds itself onto unused open land at its edge, about 1–2 % a year, three times that with a forester, less where wood is cut; never within three tiles of buildings, roads and fields, at most 1.35 × its first share of the land. Improvements (`ProjectDef.improves`) change the existing building (`Building.ausbau`) instead of placing a new one; meanwhile `Building.umbau` (0..1) shows the progress and the building stays in use. The church is improved the same way (`kirche2`, `kirche3`).

Checks: `tools/roads-check.ts`, `tools/forest-check.ts` (both accept a world.json).

## 2. The village council invests (major projects)

About every `projGap` (6) days someone proposes a project to the council: a respected adult or, in a town, the mayor. The motion goes through the existing vote in `drama.ts` (ext motion `entw_projekt`; Jeff votes along when the AI is on).
How each person votes depends on: profession, curiosity ("Neues"), sharing, fear, children in the household, attitude toward old knowledge, how full the treasury is, friendship with the mayor.

How the council chooses:
- Projects are weighted by need, for example new fields when there are few fields per head, or a granary when stores are large.
- At most 1 project runs at a time; 2 from 140 inhabitants; with a treasury above 2500 coins, `projMax` (3).
- A rejected project returns after 60 days at the earliest.

How a construction proceeds:
- On approval, the treasury pays the coins.
- The material comes from the village store. What is missing is reported as a need (`economy.need`). After 14 days the council buys the rest from outside (price ×1.4).
- Buildings are placed like the workshops (`transport.addBuilding`) and grow as a construction site (`construction`).
- Building is **real work**:
  - Farmers, woodcutters, carpenters, brickmakers and others work during the day for wages from the treasury as communal work (0.025 coins per minute, chance `bauChance`).
  - Community-minded people help unpaid in their free time; this earns them reputation.
  - Journeymen on the road lend a hand.
- Progress is work minutes × building modifier × tools × age.

| Project | Coins | Material | Work (min) | Prerequisite | Effect |
|---|---|---|---|---|---|
| New farmland (up to 4×) | 220 | 2 tools | 9,000 | Meadow next to fields | up to 36 new field tiles, map is resent |
| Larger schoolhouse | 400 | 60 boards, 40 stone, 80 nails | 14,000 | from 90 inhabitants | Teaching ×1.6 |
| Great Granary | 450 | 80 boards, 60 stone, 60 nails | 16,000 | Dry granary | Spoilage ×0.7 |
| Tannery | 260 | 40 boards, 20 stone | 9,000 | Tanning | Tanner profession, leather |
| Watermill | 700 | 100 boards, 80 stone, 6 iron, 120 nails | 22,000 | Waterwheel | Mill ×1.8, sawing ×1.25 |
| Gravel roads | 260 | 60 stone, 40 sand | 10,000 | Ditches and camber | Roads ×1.08, nearly mud-proof |
| Stone paths | 500 | 160 stone, 20 lime | 18,000 | Paving, lime mortar, after gravel roads | Roads ×1.2, no mud, caravans ×1.1, mood; paving in 3D |
| Sawmill | 240 | 20 boards, 20 stone, 2 iron, 40 nails | 8,000 | Saw pit | Sawing ×1.3, 10% more boards per log |
| Water saw | 420 | 60 boards, 40 stone, 4 iron, 80 nails | 13,000 | Water-driven saw, after the sawmill | Sawing ×1.35, 20% more boards per log |
| Gang saw | 650 | 60 boards, 12 iron, 120 nails | 16,000 | Gang saw, after the water saw | Sawing ×1.4, 35% more boards per log |
| Forester's lodge | 200 | 40 boards, 15 stone, 40 nails | 7,000 | Replanting | Forester profession |
| Tree nursery | 220 | 30 boards, 2 tools | 8,000 | Crop rotation, seed selection, after the lodge | Planting and growth ×1.5 |
| Bathhouse | 380 | 50 boards, 40 stone, 30 bricks | 12,000 | Soap | Mortality risk ×0.9, mood |
| Lanterns along the paths | 300 | 4 iron, 12 glass, 20 boards | 8,000 | Tallow candles | Night protection, mood; lanterns in 3D |
| Aqueduct | 600 | 120 bricks, 40 lime, 40 stone | 20,000 | Clay pipes | Mortality risk ×0.88, children ×0.9 |
| Stone bridge | 800 | 200 stone, 50 lime | 26,000 | Vault, after stone paths | Caravans ×1.5, prices ×1.1; stone bridges in 3D |
| Library | 500 | 60 boards, 40 stone, 10 glass | 14,000 | Paper | Teaching ×1.25, research ×1.4 |
| Infirmary | 600 | 80 bricks, 30 lime, 50 boards | 18,000 | Wound care | Mortality risk ×0.85 |
| Town hall | 900 | 120 bricks, 40 lime, 80 boards, 12 glass | 24,000 | Town | Immigration ×1.3 |
| Market square | 500 | 80 boards, 80 stone, 10 cloth | 14,000 | Town | Caravans ×1.6, prices ×1.15; market stalls in 3D |
| Town wall | 1,500 | 400 stone, 80 lime | 40,000 | Town, after town hall | Night protection, immigration; wall in 3D |

New building kinds (`BuildingKind`): `schulhaus`, `kornhaus`, `gerberei`, `wassermuehle`, `badehaus`, `buecherei`, `spital`, `rathaus` (plus `steinbruecke` in the type; the bridge itself is drawn as an effect).
New profession `tanner` (tanner, m/f) with the good `leder` (leather). The tanner exists in the labor market (`economy.MARKET`) only when a tannery stands. He makes leather from wood; with 5 or more leather in stock, tools wear out more slowly.

## 3. Apprentices

Apprenticeship now starts at **12** instead of 14 years (`TUNING.lehrAb`; `life.dailyApprentices`). The apprenticeship still lasts `max(1, 17 − age) × 0.5` years.
- Apprentices under 15 **go to school on weekday mornings (7:48–11:30)** (`entw.preWork`) and work with their master in the afternoon.
- They perform at 50% (`lehrJung`), at ages 15–16 at 80% (`lehrMid`). This applies to production and building.
- In the labor market they count half.
- Childhood (play, school, becoming an adult at 15 without an apprenticeship) is unchanged.

Passing on knowledge (`knowledge.daily`):
- Apprentices under 15 still receive lessons from the teacher.
- The master teaches the apprentice personally (chance 0.2 × teaching modifier).
- The teaching modifier (schoolhouse, paper, movable type, library) raises the chance of the teacher (0.35 × teaching, at most 0.9) and of the parents (0.12 × √teaching) as well as the apprentices' skill gain.

## 4. Strangers from outside

Every `karawaneTage` (28–55) days visitors come, divided by the caravan modifier (at most `karawaneMax` = 2.2). In winter the interval grows ×1.6, and with a 60% chance the pass is snowed in.

Kinds:
- **Merchant caravan** (55%): 2–3 merchants, 1–3 covered wagons.
- **Wandering scholar** (27%).
- **Journeymen** (18%): craftsmen on their travels.

The guests are real, temporary inhabitants:
- They lodge at the inn, walk in from the edge of the map, talk with the people and have their own, often extreme character traits.
- After `besuchTage` (3–6) days they move on. They then disappear with the cause "weitergezogen" and do not count as deaths.

**Ideas from abroad:**
- Merchants and journeymen only tell of laws that are already ripe in the village; scholars also of not-yet-ripe ones of tiers 2–3.
- Scholars bring 1 (30%: 2) laws of the next tier (78% true), merchants with a 30% chance one (45% true).
- True ideas from scholars (tier 2–3) become ripe immediately; all true ideas count as a hint for 90 days (×3).
- False ideas are rumors that the village must first refute.
- Scholars give lectures on the village square and talk with scholars, the teacher and the curious.

**Trade in both directions** (every day a caravan is present):
- **Who sells:** Up to 10 inhabitants offer what their profession produces: grain, turnips, bread, flour, cloth, wool, tools, nails, spears, glass, bricks, lime, leather, meat, boards, charcoal, wood, cheese.
- **What may be sold:** only the surplus above a reserve. For food that is `vorratTage` (100) days of rations; plus material for running and possible projects.
- **Whether someone sells:** A rule decides, based on need for money, price against the usual price, sociability, "sharing" (for food), attitude toward strangers and fear. With the AI on, the module asks Jeff for up to 3 sellers per day (`askNoul`) and mixes Jeff's answer (70%) with the rule (30%).
- **Price:** base price × the caravan's demand (random 0.6–1.7 per good) × saturation (the more it has already bought, the less it pays) × trade modifier × haggling (stubbornness and sociability of both sides, 0.82–1.25) × guild price (+5% for members of the craftsmen's guild).
- **Fraud:** 25% of caravans use false weights and pay 20–45% too little. Anyone curious, a merchant, or familiar with the counting board notices more easily. Then come a quarrel, a chronicle entry and less fraud.
- **Where the money goes:** into the seller's own purse. The goods leave the village store; the merchants take them along.
- **Market toll** (`zollStart` 8%): It goes from every sale to the community treasury.
  - The council can change it in steps (`zollStufen` 3/5/8/12/15%, ext motion `entw_zoll`).
  - The motion is made by a seller who wants to lower it, or, with an empty treasury (below 300 coins), it is about raising it.
  - In a town, disputes can also trigger it.
- **Smuggling:** Inhabitants with a conscience below 0.4 try to evade the toll. The chance of being caught is 25%, with a market bailiff +30%, with a guard on the road +10%. Being caught means: triple toll as a penalty, worse reputation, shame, chronicle and report. Otherwise only a memory remains.
- **Buying from the merchants:** The wealthy buy luxuries from the merchants (the money flows out). The council buys iron, tools or glass when the village needs it.
- **Visible:** Sellers walk to the market with the goods and haggle (task `entw_handel`). Covered wagons stand at the market (3D).

**Someone stays:** At departure, with chance `bleiben` (0.3) × immigration modifier × kind (journeyman ×1.6, scholar ×0.8, merchant ×0.5), the one who made the most friends stays. With a housing shortage the chance drops to ×0.35; if the council has banned strangers, it is 0.
Whoever stays gets an empty house or the life goal "house". If necessary he changes profession via the labor market. Arrival runs through `drama.onArrival`; afterwards he counts as "newcomer".

## 5. Town charter

When it comes to a vote:
- from `stadtPop` (160) inhabitants (guests excluded),
- from era `stadtEra` (3),
- when the treasury has ≥ `stadtGebuehr` + 100 (1,300) coins.

Then the council asks the question "Petition for a town charter?" (ext motion `entw_stadtrecht`). The young, the curious, merchants and innkeepers are in favor; the old, keepers of old knowledge and farmers are against. After a rejection the question returns after 90 days at the earliest.

With the charter:
- **Mayoral election** every 720 days: 3 candidates by reputation, sociability, sense of authority and money. All adults vote by relationship and reputation. The priest, figures and guests are not eligible.
- The mayor receives 5 coins per week from the treasury and from now on makes the building proposals.
- **Offices:** town clerk (teacher, scholar or arithmetic master), market bailiff (merchant or innkeeper; catches smugglers), constable (guard or hunter).
- **Conflicts** (chance 4% per day):
  - The eldest feels passed over (feud).
  - The craftsmen's guild wants guild rights.
  - Sellers grumble about the market bailiff and the toll; a motion can follow.
  - Farmers grumble about the wall corvée.
  - The mayor wants to raise the toll when the treasury is empty.
  - A sore loser of the election starts a feud with the winner.
- New projects: town hall, market square, town wall.
- Caravans ×1.3, immigration ×1.5, prices +5%.
- Era 6 becomes possible.

## UI and reports

- **Overview → "Development" tab** shows:
  - Era, progress to the next one and active modifiers in percent,
  - Major projects with progress bars and missing material, finished and possible projects,
  - Strangers & trade: current visit, sales, toll this and last year, smuggling, fraud, latest visits,
  - Town: mayor, offices, next election; before the town charter, progress toward the threshold,
  - Apprentices with master,
  - the **knowledge tree** by tier (known / conjectured / reachable / locked, ✦ = hint from travelers).
- **Person window:** badges for office, apprentice (with master, "school in the morning"), guest (with origin) and "newcomer". The persona for Jeff and the dialogue model contains the same information.
- **God mode**, group "Development":
  - Send a caravan (or let the guests leave),
  - Next discovery,
  - Major project done (or start the next),
  - Town charter (in a town: election now).
- **Monthly and annual report** (`berichtItems`):
  - Knowledge: discoveries, era,
  - Council and buildings: decisions, start of construction, completion, status,
  - Economy: inhabitants' proceeds, **market toll for the treasury**, smuggling,
  - People: visits, newcomers,
  - Offices: apprentices, town, elections.
  New keywords end up under "Other".
- **Newspaper:** its own headlines, for example "A New Age Dawns", "Town Charter for Our Village!", "Merchants at the Market", "Smuggling at the Market".

## 3D

- **Stone paths:** road tiles within the wall radius + 3 each get 3×3 instanced paving stones. The square was already paved.
- **Lanterns:** up to 60 posts along the roads. At night the heads glow, a pool of light lies on the ground, and 4 real point lights are added. The pool is fixed so that no shaders are recompiled.
- **Town wall:** a ring around the center (radius from the 85th percentile of the house distances, at most 26). Gate towers stand at roads, there are gaps over water. Under construction it is low and scaffolded; finished, it has battlements and towers with red roofs.
- **Market square:** up to 8 stalls with colorful awnings at the edge of the square.
- **Stone bridge:** stone parapets, deck and arch over the existing bridges.
- **Caravan:** covered wagons with a horse next to the market, as many as the caravan has wagons. The merchants themselves are normal figures.
- **Buildings** (`models/entw.ts`): schoolhouse (bell turret), great granary (on staddle stones), tannery (tanning pits, hides), watermill (mill with millrace), bathhouse (steam), library (arched windows), infirmary (cross, herb garden), town hall (arcade, clock turret, flag). Below 50% construction progress the shared construction-site model appears, afterwards the building with scaffolding.

## Saving

`world.json` gets the key `entw` (`EntwSave`, all fields optional).
Old saves without `entw`:
- Everything discovered so far counts as announced (no flood of old chronicle messages).
- The era is determined from the discoveries.
- The first visit comes in 6–20 days.
- The toll starts at 8%.

Guests are normal agents with the inn as their residence. If no guest is found after loading, the visit is discarded.

## Tuning knobs (`TUNING` in `server/wissensbaum.ts`)

| Name | Value | Meaning |
|---|---|---|
| `reifTage` | [–, –, 330, 750, 1150, 1600, 2000] | mean days until a law of tier 2…6 becomes ripe (main pacing) |
| `notice` | [–, –, 0.5, 0.45, 0.4, 0.35, 0.3] | factor when noticing a ripe law |
| `lehrAb` | 12 | start of apprenticeship |
| `lehrJung` / `lehrMid` | 0.5 / 0.8 | performance under 15 / at 15–16 |
| `karawaneTage` | [28, 55] | interval between visits |
| `besuchTage` | [3, 6] | duration of a visit |
| `zollStufen` / `zollStart` | 3/5/8/12/15% / 8% | market toll |
| `stadtPop` / `stadtEra` / `stadtGebuehr` | 160 / 3 / 1,200 | town charter |
| `karawaneMax` | 2.2 | upper limit of the caravan modifier |
| `bleiben` | 0.3 | base chance that a guest stays |
| `projMax` / `projGap` / `bauChance` | 3 / 6 / 0.2 | simultaneous projects, days between proposals, communal-work chance |
| `vorratTage` | 100 | food reserve before selling |

Further values are in the code of `entwicklung.ts`: `PRICE` (base prices per good), wage 0.025 coins per building minute, penalty = 3× toll, office pay 5 coins per week, election every 720 days.

## Test results (offline, no AI, start = copy of the live world year 15 day 292)

Runs with `run.ts` (scratch directory), each with its own seed, snapshot per quarter, save/load plus 5 days at the end.

**Baseline (old code from `data/backup-pre-entwicklung`, 5 seeds × 10 years):** Laws stay at 9 (no progress). Inhabitants after 5 years 173–182, after 10 years 181–208 (mean 195). Treasury after 10 years 11,400–22,400 coins, stores 20,600–29,200.

**Pacing of the knowledge tree** (laws in total, start 9, maximum 49):

| Run | Setting | Result |
|---|---|---|
| r1 (5 seeds) | only noticing factors, no ripeness | +8 to +17 in the first half year – far too fast, aborted |
| r2 (5 seeds × 10) | ripeness 500…850 days | tree empty after 4–5 years (47–49) – too fast, aborted |
| r3 (3 seeds × 12) | ripeness 600/1100/1700/2400/3000, travelers only for ripe laws | year 1: 15–16, year 2: 19–22, year 5: 29–30, year 10: 34–41, year 12: 36/43/38 – not exhausted, later only 0–2 per year |
| current | ripeness 330/750/1150/1600/2000 (same rules) | played 2 years: year 2 = 23–26 laws (≈ 7 per year at the start); 12-year run no longer awaited at the owner's request. Expectation between r2 and r3: exhaustion after about 10–14 years |

**r3 in detail (3 seeds × 12 years):**
- Eras: Age of the Plow after 1–2 years, Mills after 2–3 years; in seeds 2 and 3 era 6 (Age of Towns) at the end, seed 1 stayed at 3 (vault missing).
- Town charter in all seeds, after about 3–4 years (at 160 inhabitants); 2–4 mayoral elections, offices filled.
- Major projects: 13–14 buildings per run (e.g. 4× farmland +144 fields, schoolhouse, granary, tannery, watermill, stone paths, bathhouse, lanterns, market square, town hall, town wall, infirmary, aqueduct, stone bridge, library).
- Apprentices under 17: 30–31 at the start (26 under 15), then 5–16.
- Visits: 137–147 in 12 years (≈ 278 guests), newcomers 52–63.
- Trade: 24,700–32,700 coins proceeds of the inhabitants, market toll 1,400–1,700 coins, smuggling 2–4 (of which 3–4 caught), fraud noticed 16–31.
- Inhabitants: year 5 178–218, year 10 262–273, year 12 264–275 (baseline: 181–208 after 10 years).
- Stores 30,000–40,000, treasury at the end 63,000–112,000 coins.
- No errors in the log; save/load ok.

**Further checks:**
- Live-world copy: loads on the test server (port 8497, `--no-ai`), "Development" tab without page errors (image `entwicklung-shots/reiter-entwicklung-livekopie.png`); offline 40 days + save/load, `entw` identical, then 5 more days.
- Type check (`bunx tsc --noEmit -p .`) clean.
- Images: `docs/entwicklung-shots/` (stone paths, market stalls and covered wagons, town wall with lanterns at night, "Development" tab in a town). For the images a showcase world was built up with God events.
- Compute time: about 1.5× the old per village year (mainly because of ~35% more inhabitants).

## Known gaps

- When all projects are built, a lot of money piles up in the treasury (60,000–110,000 coins after 12 years). There is still no recurring expense.
- Smuggling is rare (few inhabitants with a conscience below 0.4).
- The number of apprentices drops after the first wave (all 12- to 14-year-olds at once) to one cohort per year.
- Guests are normal figures; covered wagons only stand at the market and do not drive.
- The stone bridge is an effect over the existing bridges and not a building of its own.
- The images show winter days because the test server uses the world's clock.

## Look 2: civic buildings, inauguration, visible knowledge (`[Optik2]`)

As of 25 Dec 2026. All hooks in shared files carry the comment `[Optik2]`.

- **Own style** (`client/three/models/civic.ts`, models in `models/entw.ts`): All council buildings have light lime plaster over an ashlar plinth, red-painted corner quoins, ocher cornice bands and window surrounds with keystones, red shutters and doors, and dark slate hip roofs with red fascia boards and gilded finials. Houses, by contrast, have timber framing and red bricks.
- **Markings:** Above the entrance sits an ornamental gable with a painted nameplate ("Schoolhouse", "Granary" …) and the **village coat of arms**: on red, a silver wavy bar (the stream), above it a golden ear of grain, below it a golden mill wheel; the village colors are red and gold. The schoolhouse and infirmary have a ridge turret with a bell. The town hall has a bell tower with a pennant, two flagpoles with the village flag and banners on the facade. At the market square stand two flagpoles. The tannery additionally has a projecting sign. Lettering, coat of arms and flags come from a canvas atlas; the flags flutter in the shader. That is about 2 additional draw calls per building.
- **Council clock** (endowment from `geld.ts`): It now sits on the town hall tower (`rathausClockSpot`). Until the endowment, the tower shows blind round windows.
- **Inauguration:** When a project is finished, `entwicklung.ts` plans a festival of 100 village minutes. If construction ends at night, the festival begins at 9 or 10 o'clock.
  - At the start, people who are standing around nearby or chatting come immediately.
  - Afterwards free inhabitants within 30 tiles join, up to 32 people (task `entw_fest`).
  - At the end a line goes into the chronicle, e.g. "Inauguration: 32 people gathered as the tannery … was inaugurated – Ida Seidl gave a short speech."
  - In 3D (`client/three/einweihung3d.ts`), poles wrapped in fir greenery stand in front of the building, together with a garland and bunting strings to the eaves. Constructions without a building get this decoration together on the square. During the festival, blossoms and confetti rain down. The decoration fades over 7 days.
  - Protocol: `EntwView.fx.einweihung` and `fx.fest`, both optional.
- **Camera flight:** In the "Development" tab, finished and running projects are clickable. The camera flies there, turns to the front and selects the building. Stone paths, lanterns and wall point to the square, the bridge to the nearest bridge, farmland to the fields.
- **Visible knowledge** (`client/three/wissen3d.ts`, from `EntwView.tree`, state known or forgotten):

  | Law | visible |
  |---|---|
  | Crop rotation | Turnip rows on every third field strip |
  | Three-field rotation | Clover fallow on another strip |
  | heavy plow | Furrows on bare fields, wheeled plows at the field edge |
  | Irrigation ditches | Water ditches at the field edges |
  | Leather grips or long scythe | Tool racks at farms and the smithy, with a scythe once the long scythe is known |
  | Weirs | Fish weirs and a row of stakes in the river |
  | cold smoke | Smoking racks with fish on the bank |
  | Game trails | High seats at the forest edge |
  | Selective felling | Log piles and stumps at the forest edge |
  | Clover | Clover blossoms on the meadows |
  | Bees | Straw skeps on benches |
  | Fern-ash glass | Highlights on all window panes (glass shader) |
  | North stone | Signposts with a compass needle on the roads out of the village |
  | Sawmill | Board stacks at the mills |
  | Clay pipes | Pipe stacks at the brickworks |
  | Windmill | Tower windmill with turning sails on a hill |
  | Escapement | Clock column on the square |

- **Stone paths:** Instead of 3×3 light slabs there are now 4×4 smaller, darker paving stones laid in a staggered pattern.
