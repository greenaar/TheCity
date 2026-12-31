# Money: upkeep, liege lord, festivals & endowments, consumer goods

As of: 25 Dec 2026. Module `server/geld.ts` (class `Geld`, `sim.geld`), tuning knobs in `GELD` and `KONSUM` at the top of the file.
Client: `client/geld.ts` (the "Treasury" tab in the overview, goods in the person and house windows, God buttons "Treasury & Liege Lord"), `client/three/geld3d.ts` (decay, endowments, festival decorations, the men-at-arms' tents).
**Not live yet**: tested offline and on a separate test server (port 8498, copy of the world).

The owner's brief: Once all major projects are built, the community treasury grows without end (60,000–110,000 coins after 12 years), and the people's purses keep filling up too. There are no expenses that recur every year.

All hooks in shared files carry the comment `[Money]`.

## Where the money comes from (measured in the old code)

One baseline year (seed 1, treasury with every booking assigned to its source line):

| Item | Coins in year 1 |
|---|---|
| Sale of surplus (wood, boards, stone … above the storage limit, `economy.daily`, 0.2 coins per piece) | +8,983 |
| Donations and house purchases (`life.ts`) | +5,233 |
| Quarry (`land.ts`) | +765 |
| Inheritance without heirs (`drama.ts`) | +600 |
| Market toll | +46 |
| Grain purchases | −2,736 |
| Major projects and wages | −3,084 |
| Tax collector (random event) | −1,435 |

The weekly levy stood at 0% the whole time. So the treasury grows mainly through the sale of surplus and through donations – both grow with the village.

## 1. Upkeep

Every finished council building costs upkeep from the treasury:
- all major projects from `entwicklung.ts` except the farmland,
- the old council buildings from `drama.ts` (well, granary, bridge, palisade),
- the endowments (except the alms endowment).

**Building value** = coins + material (base prices) + work minutes × 0.025. **Annual upkeep** = building value × rate × (0.7 + 0.3 × inhabitants/200, at most ×1.3) × `unterhaltMult`.
It is paid every month (day 12 of each 30-day period) as one twelfth; 30% of it goes as wages to craftsmen in the village.

| Building | Rate | Building | Rate |
|---|---|---|---|
| Lanterns (tallow, oil) | 12% | Infirmary (care) | 8% |
| Bathhouse (firewood) | 7% | Palisade | 6% |
| Schoolhouse, watermill | 5% | Aqueduct, library, town hall, bridge | 4% |
| Great granary, tannery, stone paths, market square, town wall, well, granary | 3% | Stone bridge | 2% |
| Endowments | 1.5% | | |

**Condition** (0–100%):
- paid: +1% per month (up to 100%),
- unpaid (treasury empty): −7% per month, chronicle "The treasury is empty …",
- damage: per building and month a 1.2% chance, during a storm 2% per day; damage costs 15–35%.

**Effect:** full from 70%, below that linearly less, none at 10% (`geld.eff(id)`). The modifiers of the major projects (`entw.recalc`) are scaled by it; the old council buildings (bridge, well, palisade) stop working below 50%. Decayed lanterns shine more weakly at night (`fx.lit`).

**Chronicle:** below 50% "shows clear signs of decay" (with text per building, e.g. "Many lanterns stay dark at night"), below 20% "is falling into ruin" (everyone learns of it, anger).

**Repair:** below 70% condition. Cost = building value × 0.4 × (1 − condition).
- Up to 60 coins the council orders the craftsmen without a vote (if the treasury holds three times that).
- Above that the council votes (ext motion `geld_reparatur`, below 35% with priority 4). In favor are craftsmen, the public-spirited and everyone when the treasury is full.
- 40% of the repair cost stays with craftsmen in the village.
- Rejected: returns after 60 days at the earliest.

**3D:** worn council buildings get rubble heaps, fallen boards and moss patches; a decaying wall gets rubble along the ring; decaying stone paths get tufts of grass and holes.

**Upgrades take time:** a council-approved upgrade runs for cost / 14 days, between 8 and 90 (`ausbauTaler`, `ausbauTage`); the effect starts when it is finished.

## 2. Liege lord and levy

An outside liege lord (random: count, baron or landgrave of Falkenau, Rabenstein, Wolfsegg, Hohenwart, Eichberg, Lindenfels, Schwarzach or Greifenhain) demands the **Martinmas levy** every year on day 283 (after the harvest):

Levy = (120 + 5 × inhabitants + 8% of the treasury + 2% of the people's wealth) × 1.5 as a town × (1 − 0.12 × favor) × 6/7 with the privilege "Levy reduction" × 1.25 in the year after a distraint; in 12% of years an **aid** for the liege lord's war is added (+40%).

Procedure:
1. The **bailiff** arrives as a visible guest (lodges at the inn, red doublet, goes to the town hall or market) and reads out the demand: chronicle, deadline 12 days.
2. The council votes (ext motion `geld_zins`, priority 5): **pay?** In favor: sense of authority, fear, full treasury, men-at-arms in the village; against: stubbornness, empty treasury, an earlier decision "refuse the levy" (`drama.rules.refuseTax`). **Memory:** Every penalty levy and every distraint of the last 3 years (at most 2 count) makes the councilors more willing to pay or to haggle (+0.25 per case) – without it the dispute with the liege lord escalated further every year in the tests.
3. No → second vote (`geld_zins2`): **haggle instead of refusing?**
   - Haggling: The mayor (otherwise the town clerk or a respected adult) negotiates. Success 35% + sociability × 0.3 + favor × 0.2 (+10% with a town clerk): 55% of those are a **reduction** (12–30%), otherwise a **deferral** (60 days, +8%). Failure: it is paid in full.
   - Refusing: favor −0.3, a privilege is lost, after 18–28 days the bailiff returns.
4. If the treasury is insufficient, what is there is paid (50 coins remain), and the rest is deferred for 60 days (+8%).
5. **Penalty** (after refusal or an expired deferral): penalty levy ×1.5 (after deferral ×1.25) and **billeting**: 1 man-at-arms per 40 inhabitants (at least 3) for 25–40 days. They eat 1.6 rations a day, the host households have −0.04 mood, there are quarrels, theft, anger (chronicle). The council votes again.
6. If the penalty levy is also refused (or the men-at-arms leave after their time without money): **distraint** – first the treasury, then up to 25% of the purses (the richest first), then grain (0.3 coins per bushel). Favor −0.2, +25% levy next year.

**Favor and privileges:** on time +0.1, after haggling +0.03, late −0.05. Before each new demand, favor moves 30% back toward 0.1 (`gunstErholung`) – grudges fade, and so does goodwill. After at least 2 consecutive on-time years, with favor ≥ 0.35 and at the earliest 500 days after the last privilege (chance 50%), the liege lord grants a privilege:

| Privilege | Effect |
|---|---|
| Market privilege | Caravans ×1.15, prices ×1.05 |
| Wood right in the count's forest | Logging ×1.1 |
| Hunting right | Hunting ×1.2 |
| Levy reduction | Levy × 6/7 |
| Freedom of movement | Immigration ×1.1 |

The old random event "Tax collector" from `drama.ts` no longer comes from fate; the God button "Tax collector" now summons the bailiff.

## 3. Festivals and endowments

**Reserve** = 1,200 + 12 × inhabitants + half the cost of all currently possible major projects (at most 3,000). Only above it does the treasury spend money on festivals, so that buildings take priority.

**Festivals** (ext motion `geld_fest`, priority 3):
- Proposed when the treasury is above 1.3 × reserve, at the earliest 35 days after the last proposal, at most 4 per year. Chance per day 4% × (treasury/reserve − 1): the richer, the more often.
- **Splendor** = 0.8 + (treasury/reserve − 1.3) × 0.6, between 1 and 4. Cost = (base + per head × inhabitants) × splendor.
- After the festival at least 0.8 × reserve must remain.

| Festival | Base + per head | Season | Special |
|---|---|---|---|
| Annual fair | 350 + 2.5 | Spring–autumn | attracts a merchant caravan |
| Parish fair | 250 + 1.5 | Summer, autumn | The faithful are more in favor |
| Great Harvest Festival | 300 + 2 | Autumn | Feast (1.6 rations per head), farmers in favor |
| Marksmen's festival | 250 + 1.5 | Spring, summer | a marksmen's king (reputation) |
| Festival of lights market | 200 + 1.5 | Winter | every family receives candles |

Effect: joy (joy store from `life.ts`, stronger with splendor), 20 days of +0.015 × splendor^0.3 mood, tension in the village drops, `festivalUntil` (dancing, talk about the festival), food from the store.
Money: 40% stays in the village (innkeeper 45%, baker 30%, sociable minstrels 25%), the rest goes to traveling people. In addition people spend money themselves (up to 4% of their money).
3D: Bunting strings and a ribbon tree on the square while the festival lasts.

**Endowments** (ext motion `geld_stiftung`, once each): from 2.2 × reserve, at the earliest 150 days after the last proposal. Cost × (1 + inhabitants/300).

| Endowment | Coins (base) | requires | Effect | 3D |
|---|---|---|---|---|
| stained-glass church window | 1,200 | Church | Mood +0.006, pangs of conscience −0.08 | Rose window, glows at night |
| new church bell | 1,000 | Church | +0.004, −0.05 | Bell frame next to the church |
| Monument on the square | 1,500 | – | +0.006, honors the most respected dead person | Bronze figure on a plinth |
| Fountain with a figure | 800 | – | +0.005 | Fountain basin with a figure |
| Clock on the town hall | 1,400 | Town hall | +0.003, diligence ×1.02 | Clock on the town hall front |
| Alms endowment | 1,500 | – | Fund: every week up to 5 coins to the 12 poorest | – |

The proposer (the priest for church endowments, otherwise the mayor or a rich person) gains reputation.

## 4. Consumer goods

Merchant caravans now sell goods that households buy again and again (replaces the wealthy's flat "luxury purchase" in `entw.marketDay`).

| Good | Base price | Consumption per day | Mood | Health | Habit |
|---|---|---|---|---|---|
| Salt | 0.5 | 0.025 per head | +0.008 | Mortality risk ×0.985 | weak |
| Spices | 4 | 0.006 per head | +0.02 | – | medium |
| Sugar & honey | 1.4 | 0.012 per head | +0.016 | – | medium |
| Smoking herb | 1.2 | 0.025 per smoker | +0.018 | ×1.03 | strong |
| Wine | 0.9 | 0.035 per adult | +0.022 | ×1.01 | medium |
| Herbal tea | 0.7 | 0.015 per head | +0.006 | ×0.975 | weak |
| Candles & lamp oil | 0.45 | 0.12 per household (winter ×1.8, summer ×0.5) | +0.016 (winter ×1.8) | – | weak |
| fine soap | 1 | 0.008 per head | +0.006 | ×0.975 | weak |
| Cloth & ribbons | 9 | lasts ~250 days | +0.015 | – | Reputation +0.03 |
| Jewelry | 70 | lasts ~4 years | +0.025 | – | Reputation +0.08, envy |

**Who likes what** (`like`, 0–1, fixed per person): from character and a random value per person.
- Salt and candles everyone needs.
- Spices: curiosity.
- Honey: children.
- Smoking herb: sociable, fearless adults, only about one in four.
- Wine: sociability (the priest less).
- Herbal tea: the anxious and the elderly.
- Soap: vanity and conscience.
- Ribbons and jewelry: **vanity** (from sociability, little conscience and a random value).

**Stock per household** (dwelling): Every day, what the members like is consumed. Whoever has their goods gets mood and health (summed, mood −0.06 to +0.08 per person), and the **habit** grows. If the good is missing with a strong habit, there is **craving** (up to −0.05 mood per good, chronicle "chews nervously on the cold pipe").

**Shopping** (the adult with the most money pays from their own purse):
- On every market day of a caravan, each household checks all goods with less than 14 days of stock and buys up to 45 days.
- Budget per purchase: 7% + 8% × vanity of the purse.
- Purchase chance from preference, habit, price relative to the base price and need for money; salt almost always.
- **Quality:** Whoever has more money buys finer goods: price × (0.6 + money/250, between 0.7 and 3) × (0.85 + 0.3 × vanity). Finer goods give slightly more mood. This way spending grows with prosperity.
- Vain people with enough money buy ribbons and jewelry (jewelry from 220 coins). With the AI on, the module asks Jeff for up to 2 jewelry purchases a day (70% Jeff, 30% rule).

**Prices:** Each caravan brings its own prices (×0.75–1.35 per good); if stocks are short in more than 60% of households, the merchants charge 15% more. The more they sell, the more expensive it gets (saturation).

**Shopkeeper:** The village's richest merchant becomes the shopkeeper (chronicle "sets up a shop"). With every caravan he buys goods with up to 45% of his money for the time in between (85% of the market price). Every 4 days (when no caravan is present) he sells to the households at a 35% markup. His profit stays in the village; what he pays the merchants flows out.

**Where the money goes:** into the merchants' purses. When they move on, it disappears from the village.

## UI and reports

- **Overview → "Treasury" tab:**
  - Treasury, reserve, annual upkeep,
  - Income and expenses of this year (weekly levy, market toll, sale of surplus, donations, other / buildings & wages, upkeep, repairs, levy, penalties & distraint, festivals, endowments, grain, alms, offices, other) and last year's totals,
  - Liege lord (favor, on-time years, refusals, open demand with deadline, men-at-arms, bailiff, privileges, payments of recent years),
  - Condition and upkeep of every building (bars), repair costs,
  - Festivals and endowments,
  - Consumer goods (spending per good this and last year, current price, shopkeeper, habits).
- **Person window:** "In the house", "Likes", "Habit", "Owns"; a badge for the bailiff.
- **House window:** the household's stocks (e.g. "Salt 23 d · Wine plentiful"); for council buildings condition, upkeep and repair costs.
- **Monthly and annual report** (`berichtItems`):
  - Council: levy demand, payment, haggling, refusal, billeting, distraint, privileges, festival decisions,
  - Buildings: decay, damage, repairs, endowments,
  - Economy: treasury expenses (upkeep, repairs, levy, festivals, endowments), consumer goods, shopkeeper,
  - People: festivals.
- **Newspaper:** "The Bailiff Is Here", "The Levy Is Refused", "Liege Lord's Men Billeted", "Distraint in the Village!", "A Privilege from the Liege Lord", "The Village Celebrates", "An Endowment for All", "Things Are Crumbling", "A Shop Opens".
- **Persona** (Jeff, dialogues): habits, jewelry, billeting, the bailiff.
- **God mode**, group "Treasury & Liege Lord": Liege lord's bailiff (or the next step), festival from the treasury, storm damage.

## Saving

`world.json` gets the key `geld` (`GeldSave`, all fields optional). Old saves without `geld`:
- all buildings in good condition,
- a new liege lord, first demand on the next day 283 (at least 20 days later),
- every household has 10–25 days of salt, candles and honey on the first day,
- no habits.

The bailiff is a normal guest with the inn as his residence; if he is gone after loading, he is forgotten.

## Tuning knobs (`GELD` in `server/geld.ts`)

| Name | Value | Meaning |
|---|---|---|
| `unterhalt`, `unterhaltStiftung`, `unterhaltMult` | see table, 1.5%, 1 | Annual upkeep as a share of the building value |
| `verfallMonat` / `pflegeMonat` | 0.07 / 0.01 | Condition without / with upkeep |
| `schadenMonat` / `schadenSturm` | 0.012 / 0.02 | Damage chance per month / storm day |
| `repAb` / `repFaktor` / `repKlein` | 0.7 / 0.4 / 60 | Repair threshold, cost factor, up to without a vote |
| `zinsTag` / `zinsFrist` | 282 / 12 | Day of the demand (0-based), deadline |
| `zinsGrund` / `zinsKopf` / `zinsKasse` / `zinsVermoegen` / `zinsStadt` | 120 / 5 / 0.08 / 0.02 / 1.5 | Levy formula |
| `gunstErholung` | 0.3 | Favor moves by this share toward 0.1 each year |
| `strafe` / `aufschub` / `aufschubTage` | 1.5 / 1.08 / 60 | Penalty levy, deferral levy |
| `knechtJe` / `knechtTage` | 40 / 25–40 | Billeting |
| `bedeChance` / `bedeAufschlag` | 0.12 / 0.4 | Special tax |
| `ruecklageGrund` / `ruecklageKopf` | 1,200 / 12 | Reserve |
| `festAb` / `stiftungAb` | 1.3 / 2.2 | Festivals / endowments from treasury ÷ reserve |
| `festAbstand` / `festProJahr` / `festPrachtMax` / `festLokal` | 35 / 4 / 4 / 0.4 | Festivals |
| `stiftungAbstand` | 150 | Days between endowment proposals |
| `vorratZiel` / `vorratNach` | 45 / 14 | Stock in days after purchase / restock below |
| `budget` / `budgetEitel` | 0.07 / 0.08 | Share of the purse per purchase |
| `qualGrund` / `qualTaler` / `qualMax` | 0.6 / 250 / 3 | Quality (price factor) by purse |
| `kraemerAufschlag` / `kraemerTage` | 1.35 / 4 | Shopkeeper |
| `moodMax` / `moodMin` | 0.08 / −0.06 | Mood from goods per person |
| `jeffKaufTag` | 2 | AI queries about jewelry purchases per day |

## Test results

Offline runs without AI on a copy of the live world (year 15, day 292, 152 inhabitants, treasury 11,602 coins, people's wealth 38,949 coins), each 5 seeds × 12 village years, old code (baseline) against new code. Mean over the seeds, range in parentheses.

| Year | Treasury baseline | Treasury new | Wealth baseline | Wealth new | Inhabitants B / N | Mood B / N | Food B / N |
|---|---|---|---|---|---|---|---|
| 1 | 13,593 | 8,813 | 58,799 | 57,647 | 161 / 161 | 0.56 / 0.60 | 19,912 / 28,097 |
| 3 | 26,975 | 14,129 | 88,764 | 81,635 | 178 / 179 | 0.58 / 0.68 | 40,229 / 25,003 |
| 5 | 42,609 | 14,970 | 94,656 | 89,504 | 208 / 206 | 0.52 / 0.59 | 50,378 / 40,929 |
| 8 | 70,292 | 16,761 | 87,706 | 78,690 | 259 / 254 | 0.55 / 0.63 | 40,980 / 35,926 |
| 10 | 69,363 | 17,012 | 97,815 | 87,966 | 266 / 270 | 0.69 / 0.74 | 36,279 / 44,782 |
| 12 | 71,576 (61–86 k) | 14,548 (3.2–20 k) | 111,938 | 99,245 | 266 / 269 | 0.60 / 0.66 | 46,719 / 48,916 |

**Result:**
- The **treasury** levels off from year 3 at about 13–18 k coins (baseline: grows to 70 k). No seed went bankrupt; the lowest level was 365 coins (seed 2, year 9, after a penalty levy and distraint), after which the treasury recovered.
- The **people's wealth** is about 10% below the baseline and grows more slowly (year 5→12: +11% instead of +18%); per head 369 instead of 421 coins. It still grows with the population – it is not completely flat.
- **Mood** is higher on average than in the baseline (festivals, goods), **inhabitants** and **food** are the same (within the noise).
- **Liege lord** over 12 years per seed: 2–4 refusals, 2–3 billetings, 0–1 distraints, haggled 3–8 times; favor at the end −0.34 to +0.08. Privileges were not reached in any run (see gaps).
- **Condition of the buildings:** 96–98% on average, the worst building at the end 70–78%.
- Without the "memory" of penalties (first test round) the council refused 6–14 times, favor sank to −1 everywhere and penalty levies ate up 8–13 k a year – hence `pain()` and `gunstErholung`.

Expenses per year (mean, years 3–12 of the run): upkeep 400–970 coins (grows with the buildings), repairs 0–260, levy 3–7.4 k, penalty levy 0–4.3 k, festivals 5–8.3 k (the maximum of 4 per year is reached from year 2), endowments 1.4–2.9 k in years 1–6 (after that everything is endowed). Consumer goods: people buy 4.3–9.9 k from the merchants and 3.9–10.3 k from the shopkeeper per year; the shopkeeper in turn buys 1.4–3.5 k from the merchants. 40% of the festival spending (1.8–4.2 k) and 30% of the upkeep stay in the village as wages.

Further tests: live-world copy loads (old save without the `geld` field; the liege lord is created anew), saving and loading: `geld` is identical after loading, in all 10 runs without errors; type check clean; screenshots under `docs/geld-shots/`.

## Known gaps

- Privileges are very rare (favor ≥ 0.35 and 2 consecutive on-time years were never reached in the tests). If needed, lower the threshold to 0.25.
- The people's wealth still grows slowly with the population.
- The line "other" in the ledger is a remainder (everything that could not be assigned to a known counter).
- Drama buildings (well, granary, bridge, palisade) decay in effect but show no signs of decay in 3D.
- The position of the rose window on the church is approximate.
