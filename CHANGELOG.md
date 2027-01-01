# Changelog

What changed in this fork of TheCity, newest first. Every change that players, operators or developers can notice
gets an entry **in the same commit**; work that is not live yet stands under "Unreleased" and gets its date and
revision when it is deployed. Details of the mechanics are in [docs/](docs/).

## 2026-12-31 – evening classes, beavers, soap, salt, paper and bells

### Added
- **Evening classes:** from 60 people on the council may pay for lamps in the school. Three evenings a week adults learn a second trade, first of all one that is short of hands, and step in when people are missing. Two teachers can teach the opposite.
- **Beavers:** a family dams up a pond beside the river, fells a few trees and has young. The council decides whether they may stay, are carried to a quieter place, or find their dam open. The pond can reach the gardens.
- **Soap maker** (65 people): a shorter wash day, less illness, and scented bars as presents. Now and then a batch turns half the village green.
- **Salt works** (80 people): an explorer finds a salt spring, and beside it brine steams in long pans. Food lasts longer, and the towns pay well. The spring can run weak for a season.
- **Paper mill** (100 people): rags become paper with the village's own watermark. Children collect the rags; thieves take them from the washing line.
- **Bell foundry** (120 people): everybody watches the casting. Every bell has a name, a weight and its own note, and the church strikes the hours with the village's own bells. A bell can crack at its first ring.
- All six have a [gate](docs/gates.md), a pair of god mode events, a line in the Land tab and texts in English, German and Polish.

### Changed
- **Less to download for young villages:** what only a grown town has (railway, tram, fountain, steamer and more) is fetched when there is something of it to see. After the first picture a village now loads about 177 KB instead of about 220; a grown town loads about 56 KB more.
- New posts rather go to people who do not have one already.

### Fixed
- The haystack beside a crashed flying machine and the one at the ski contest no longer take each other's place.
- Things that need free ground, such as a hot spring or a festival meadow, no longer appear in the churchyard or a park, and no house is built on top of a spring.

## 2026-12-31 – only god mode asks for a password

### Changed
- **Only god mode asks for a password.** Speed, settings, saves, new villages, petitions and the care of animals no longer do. Whoever can open the page can use them; [Security](docs/security.md) says how to put a login in front. Pages of other websites cannot use them through your browser.

### Fixed
- The Land tab said the map grows above 90 % explored and subjugated land; the limit has been 85 % for a while.

## 2026-12-31 – missing trades, spare grain and a village check

### Added
- **Spare grain is sold:** when the harvest is in and the barns hold more than the village can eat until the next one, a merchant sends a few carts of grain to the neighbours and the village treasury gets the money. What people need until the next harvest, a reserve of 45 days and the seed always stay.
- **Village check for operators:** `GET /check` says in plain text what the running village is short of: building work that waits for material, empty stores, trades without people, too many quarrels, too many deaths. It only reads. The deploy script prints it with `--check`, and every deploy ends with it.
- The deploy script lists, with `--tidy`, the copies of the world and the images of old versions beyond the last ten. They are only deleted with `--tidy --yes`.

### Changed
- **People learn the trades that are missing:** when the fields have more hands than they need and nobody is on rations, farmers may learn a trade that is short of people, such as healer, woodcutter or carpenter. Newcomers and young people who would have become farmers do the same. The fields always keep the people they need.
- A second carpenter is wanted earlier, before the planks run out.
- Traders no longer buy food that the village needs until the next harvest.
- The log of AI requests (`llm-capture.jsonl`) no longer stops at 1 GB: the older half is dropped and it goes on.
- Newer versions of TypeScript, the Bun types and Playwright. Three.js stays at 0.187, because 0.188 no longer has the soft corner shadows the game uses.

### Fixed
- A wrong word in the Polish report on a bad harvest.

## 2026-12-31 – shared buildings tell their story

### Added
- **Shared buildings tell their story:** click on the church, a well, a farm, the inn, the school, the mine or any other building that is not a home. The panel now shows how old it is and who works there, how many people come in a day, the busiest hour, the most people at once and the regulars, what is in stock and what has been made so far, what has been achieved there (matches won, lives saved, letters sent and so on) and what the chronicle says about it.
- Visits, weddings and funerals are counted from this version on; the panel says since when. Everything the village had already counted, such as harvests, goods made and hotel guests, is there at once.

## 2026-12-31 – smaller first download and shorter midnight pauses

### Changed
- **A smaller first download:** 444 KB packed instead of 523. The models of buildings that only a grown town has now come in a part of their own. A new village starts without waiting for them; a grown town fetches them straight away with everything else.
- **The first picture comes sooner:** 14.6 instead of 16.1 seconds for a town of 199 people on a test computer without a graphics card. The figures of the villagers are put together about five times as fast and look exactly the same.
- **Shorter pauses at midnight:** the daily accounts of a town of 199 people take 37 ms instead of 64, and the longest pause 0.2 seconds instead of 0.34. A whole village day costs about 7 % less. The rules are unchanged.
- The performance budget has new limits: 460 KB for the first picture (was 530), because the program became smaller, and 240 KB for the parts that follow (was 150), because the models moved there.

## 2026-12-31 – maps, nature reserve, tea house and regional express

### Added
- **A map of everything:** a map-maker draws one sheet for every landscape and every neighbour town. The sheets hang on a board by the square.
- **Nature reserve:** the council may leave one beautiful place alone. No tree is felled there, and people walk its path and count birds from a hide.
- **Botanical garden:** a bed for every landscape, planted with what people bring home. Once a year the queen of the night opens and everybody comes with lanterns.
- **Tea house:** tea and spices from the caravans; when the tea is gone there are nettles.
- **Relay race:** every summer four runners carry a baton around the village against the neighbour towns.
- **Regional express:** a red train to the neighbour towns, there and back in a day.
- Three more laws: "Many kinds hold each other up", "Spices keep the meat" and "Noon comes later in the west"; the tree now has 211. Gates "poacher" and "stuck_train"; the council votes on a watch and on a plough. God mode: "Poachers", "Queen of the night", "Express stuck", "Relay race".

## 2026-12-31 – desert, caravanserai and far trade

### Added
- **Caravanserai:** a new council project, wherever the village lies. Camels bring dates, salt, silk, spices, carpets and glass beads, and in the evening there are stories by the fire. The caravan takes our glass, cloth or pottery along and brings the money next time. Now and then a camel unties itself and the gardens are eaten.
- **In the desert:** an oasis with date palms, a buried city that people dig out find by find, and nights under the stars. Later in the game sandstorms can come. Villages elsewhere get all this when the map has grown into a desert.
- Three more laws: "Pure sand makes clear glass", "The lake in the distance is sky" and "The hump is a larder"; the tree now has 208. Gates "sandstorm" and "camels"; the council votes on a hedge and on a gate for the yard. God mode: "Sandstorm", "Buried city", "Camels loose", "Great caravan".

## 2026-12-31 – open land, decision trees, plains to mountains

### Added
- **The map grows on every side.** Until now new land only came in the east and south; now the village stays in the middle. On the coast the sea stays in the west and the land grows in the other three directions. The view in the browser stays on the same spot, and the time-lapse shows how the land grows around the village.
- **Five landscapes besides the river valley:** coast with a bay, mountains, deep forest, plains and desert. Each new patch of land has about an even chance of being different from home, with soft transitions, its own ground, plants, haze and finds. All of them can be chosen for a new village; what used to be "hills" is now "mountains".
- **Bushes** flower in spring and bear until late summer: food, medicine, hay for the animals, or willow and broom. Each landscape has its own mix. People go out with baskets, children most of all. On the bushes one sees flowers and berries, and a picked bush is bare.
- **Plans.** People now do several things in a row for a reason, for example gather herbs, look in on somebody who is ill, and then listen on the square. How a visit went decides what comes next. They react to quarrels, births, losses and discoveries they heard of, and choose by character, purse and season. With a writing model the village thinks up new plans in the background; the server only accepts steps from a fixed list and drops plans that do nobody any good. The Land tab shows who follows which plan.
- **Out on the plains:** a windmill that grinds when there is wind; a herd of wild horses, one of which can be won over with apples and patience; a shepherd's wagon that follows the flock, with stories in the evening. In dry summers the grass can burn: people beat it out, houses are never reached, and in spring the burnt land is the greenest.
- **In the deep forest:** a basket maker, whose customers bring home more; maple syrup in late winter, with pancakes for everybody; and a pig on a lead that finds truffles, if it does not eat them.
- **By the sea:** the tide goes out and comes back twice a day. At low water people pick up shells, driftwood and now and then amber; divers look for pearls; and when whales pass, the workshops are empty. Every fifteen days the sea goes further, and some spring tides reach the gardens. All of this also begins when a village inland has grown as far as a bay.
- **Up on the rock:** eagles raise a chick every year, an ice cave can be visited in summer, and an aqueduct carries water over arches to the houses. Stones may fall on a road beside the rock and have to be cleared.
- Waves run up the beach and leave wet sand, the highest mountains keep some snow in summer, and mist lies over the water in the early morning.
- Three more laws: "The moon calls the tide", "Rough shells hold pearls" and "Thaw lets stones fall". Gates "springtide" and "rockfall"; the council votes on a dyke and on nets. God mode: "Spring tide", "Whales", "Rockfall", "Eagle year".
- Long waves of wind run over grass and grain, and in the morning and evening light falls between the trees.
- Two more laws, "Fight fire with a small fire" and "Sap follows the sun". Gates "bolt", "grassfire" and "snout"; the council votes on a paddock, a firebreak and a muzzle. God mode: "A horse bolts", "Wild herd", "Grass fire", "Green flush", "The pig eats it", "Truffle year".
- Two new laws, "Leaves tell the berries apart" and "Cutting back brings fruit"; the tree now has 205. Gate "caterpillars": in some years little is left to pick. God mode: "Caterpillar year" and "Berry year".

### Changed
- The map grows when 85 % of the land is explored and free of dangers (before: 90 %). 70 % in use still counts as well.

### For developers
- The speed check measures whole days in five villages after a warm-up, and its limit fits the slower build server. Before, it took the cheapest ten hours of a single village and could fail by chance.

### Fixed
- Birds that flew right past the camera filled the picture as big black shards. They now shrink away before they get that close.

## 2026-12-31 – desktop client 1.2.0

### Fixed (desktop client 1.2.0, a new download)
- **God mode and speed can be unlocked in the desktop client.** The question for the password never appeared there, on any system. It now has a small window of its own.
- **Servers with a login can be reached**, for example behind the proxy with name and password. Before, the client claimed that nobody answers.
- Reloading twice in quick succession no longer leads to the address page. When the server sends you on to another address, for example from `http` to `https`, the game no longer opens in the browser after a change of graphics.
- The window no longer opens outside of every screen when a monitor is gone, and a broken settings file no longer prevents the start.
- On macOS, copying and pasting works, also for the server address.
- A server chosen in the window counts more than `THECITY_URL`.

### Added (desktop client 1.2.0)
- Larger and smaller with `Ctrl` `+` and `Ctrl` `-`; the client remembers this and a maximised window.
- If the server is not running, the client keeps trying and enters the village by itself.
- The village's own icon on all systems, and its name in the properties of the Windows program. The macOS packages contain the licences of Electron and Chromium.
- CI starts the packed Linux client and uses it (`desktop/check.sh`), before anything is packed or published.

## 2026-12-31 – movable town and changing land, moving day to steam shovel

### Added
- **Buildings can be moved.** Empty houses are taken apart and their boards used again. By vote of the council a building moves to a better place, a large one takes the place of small houses, or a street gets a new line. The new place is finished before the old one closes, nobody loses a home without a new one and some money, and those concerned vote accordingly. Graves, church and shrines stay.
- **The land can be shaped.** People dig garden ponds, pile up mounds, level plots and weave banks themselves. By vote the village digs a pond, makes the river wider or narrower, and flattens or raises a hill, step by step, with a crew you can watch. Earth is counted: a hill needs what a pond has left over. A wider river floods less often.
- **Ten new laws**, from "Spade and basket" (tier 2) to "Digging with steam" (tier 6): the smallest changes need tier 2, the more demanding ones tier 3 to 6. The tree now has 198 laws.
- **Moving day.** From 45 inhabitants on, with "Rollers and levers": a whole house rolls through the village on logs, up to sixteen people at the ropes.
- **Salvage yard.** From 65 inhabitants on: doors, windows and banisters from houses that were taken apart, each with its story.
- **Duck race.** From 80 inhabitants on, once the village has dug a pond: numbered wooden ducks, bets and a winner every early summer.
- **Surveyor.** From 105 inhabitants on: a tripod in the streets, boundary stones, and a map that makes rebuilding and digging 15 % cheaper.
- **Hillside stage.** From 135 inhabitants on: plays and music every Saturday evening from spring to autumn, with the audience in the grass.
- **Steam shovel.** From 175 inhabitants on, after the engine house: it has a name, a driver and always an audience.
- Eight new gates (`wall`, `stuck`, `leak`, `frontdoor`, `ducks`, `boundary`, `echo`, `wrongdig`), votes of the council against the new hardships, and sixteen god-mode buttons in pairs.

### Changed
- **Changes to the map no longer interrupt the picture.** When something is built, moved or dug, open browsers get only the changed part (a few kilobytes instead of the whole village, 2.5 MB in a large town), and only that part is drawn again. People keep walking. The longest pause in a town of 200 fell from over two seconds to under half a second on a computer without a graphics card.
- Questions about moving, replacing and digging have a turn of their own in the council, like new buildings, and do not use up the questions of the season.
- **Drawing the ground again is about five times faster**, because the pictures of the ground, the gentle waves of the land and unchanged roads are kept.
- **The README is short now.** It shows what the game is, a few pictures and how to start it. Everything else moved to pages of its own in `docs/`, in English and German (`docs/de/`): features by theme, screenshots, how it works, gates, god mode, watching and playing, desktop client, Docker, bare metal, AI models, configuration, worlds and saves, security, architecture, development.
- The guides for Docker and bare metal are new: everyday commands, updating, moving a world, a systemd service, a reverse proxy, and what to do when something is wrong.
- 21 new pictures: the square in every season, the night market, the railway, the monastery, the circus, and the panels.

### Fixed
- The documentation named an outdated number of natural laws (there are 188), and the wrong default dialogue model for Docker Compose.
- One check failed on a busy build server because it read a save before it was written.

## 2026-12-31 – scarecrow contest to tube mail, water for the mills

### Added
- **Scarecrow contest.** From 30 inhabitants on, once every spring: up to nine scarecrows on the fields, a prize for the prettiest, and fewer crows until autumn.
- **Ice cream cart.** From 55 inhabitants on, with an ice house: a bell in the street, five stops a day, another flavour every week.
- **Vet.** From 85 inhabitants on: dogs, cats, cows, a tortoise and their people in one waiting room; the herds stay healthier.
- **Detective.** From 115 inhabitants on: small riddles, a trail of chalk marks through the streets, and now and then a secret admirer.
- **Ski hill.** From 145 inhabitants on: a slope with a rope lift, a hut with soup and a jumping contest every winter.
- **Tube mail.** From 185 inhabitants on, after the engine house: brass tubes over the roofs, one building after the other.
- Six new gates (`lookalike`, `cartroll`, `mixup`, `wrongman`, `avalanche`, `tubejam`), six votes of the council against the new hardships, and twelve god-mode buttons in pairs.
- **Water for the mill wheels.** A narrow ditch leads the river under the wheel of every mill and back again, with small bridges where people walk. Existing worlds get it at once.

### Changed
- **Rafts are left only at the bank.** Whoever wants to cross with the rope ferry waits until the raft has come, rides with up to three others and steps off on the other side, even with a new errand in midstream. The small raft on a rope also brings everybody back before they step off.
- **Less to draw.** The small parts of worn houses, monuments, tents and the clock tower are drawn together.

### Fixed
- Two people crossing on the rope ferry in opposite directions walked on the water while the raft lay between them.
- A treasurer with another job by day did not come round on pay day.
- No vote on a statue took place when the best-loved person was also the oldest one.
- Children could be chosen for posts such as the clockmaker's.
- More than thirty checks no longer depend on how the dice fall.

## 2026-12-31 – village oven to paddle steamer, smaller first download

### Added
- **Village oven.** From 30 inhabitants on: every four days each household brings its dough and fetches a warm loaf in the afternoon.
- **Raft on a rope and fishing contest.** From 50 inhabitants on: a small raft that people pull across the river by hand, and once a year, late in summer, a contest for the biggest fish.
- **Clock tower.** From 80 inhabitants on: a clockmaker, mended watches and small figures at noon. The hands show what the clock says, even when it is wrong.
- **Palm house.** From 110 inhabitants on: plants from far away, warmth in winter and a flower that opens for one night.
- **Newspaper office.** From 140 inhabitants on, after the printing house: a headline every day, taken from yesterday's chronicle and sold by two children on the square.
- **Paddle steamer.** From 180 inhabitants on, after the steam engine: three trips a day on the river, with guests from outside. Under the bridges it folds its funnel.
- Six new gates (`loaves`, `bought`, `wrongclock`, `vine`, `falsehood`, `aground`), six votes of the council against the new hardships, and twelve god-mode buttons in pairs.

### Changed
- **The page opens with a smaller download.** The scenes of the expansions and the Land tab are loaded after the first picture, so the browser fetches about 90 KB less (packed) before the village appears. A page that was open during a deploy reloads itself once if a part is missing.

## 2026-12-31 – stork nest to cable car, conversations without AI

### Added
- **Real conversations without AI.** When no AI service is configured, or it is busy, too slow or down, people now talk in whole conversations of three to seven lines in which one line answers the other. There are 20 subjects, among them news, hunches, work, family, plans, the current motion of the council, building sites, the weather and five matters of opinion. Character and beliefs decide whether it ends in agreement, a quarrel or an open question. More than 430 lines per language; a line comes back only when the others are used up.
- **People set out to see somebody for a reason**: to make peace, to look in on somebody lonely, to help, to learn a trick of the trade, to get to know a newcomer, or for the family. The other one may refuse. The reason stands in their plans and memories.
- **The season report says what people talked about** in games without AI, with an example each, instead of only saying that there is no AI.
- **Stork nest.** From 30 inhabitants on: a pair nests on a roof every spring, raises young and leaves in autumn. The village insists that they bring the babies.
- **Soapbox race.** From 55 inhabitants on, once every spring: children build carts from crates and race down the steepest street.
- **Lost property office.** From 70 inhabitants on: lost things find their owners, and once a year the rest is auctioned.
- **Time capsule.** From 90 inhabitants on: a box with letters, a bet and two pages of the chronicle, opened five years later and read aloud.
- **Chocolate factory.** From 130 inhabitants on: cocoa by train, ship or mule cart, a shop window, and boxes for a sweetheart.
- **Cable car.** From 170 inhabitants on, after the steam engine: cabins on a rope up to a hill with an inn, a view and guests from outside.
- Six new gates (`nest`, `brakes`, `umbrella`, `buried`, `vat`, `gondola`), six votes of the council against the new hardships, and twelve god-mode buttons in pairs.

### Changed
- Without AI, decisions depend on more: where somebody goes with a restless conscience, whether somebody shares when food is short, how a stranger is met, and how a free evening is spent all follow belief, character, mood, friends and season. Before, sharing in need and the reaction to strangers happened only with AI.
- During a quarantine people spend free evenings at home or in their own garden instead of at the inn, on the square or visiting friends (in games without AI).

### Fixed
- Fines and amulets no longer cost people more than they have; purses could end up slightly below zero.
- When two neighbour towns are at war, the chronicle and the Land tab call what they need by its name (iron) instead of "undefined".

### Performance
- A town of 280 people needs about a fifth less computing time per day, with exactly the same results.

## 2026-12-30 – growth, message in a bottle to water tower

### Added
- **Message in a bottle.** From 35 inhabitants on: somebody finds a bottle on the bank and answers it. Sometimes the writer turns up and stays.
- **Raft race.** From 50 inhabitants on, once every summer: three or four crews on barrels, doors and a wash tub.
- **Day nursery.** From 75 inhabitants on: parents get more done, and the smallest walk through town in single file on one rope.
- **Hedge maze.** From 110 inhabitants on: planted knee-high, full-grown after three years, with a bench in the middle.
- **Sculptor and fountain.** From 120 inhabitants on: the town votes whose statue goes beside the square, and water plays around it.
- **Water tower and taps.** From 150 inhabitants on, after the steam engine: pipes reach one house after the other, and nobody there carries water in the morning any more.
- Six new gates (`letter`, `raftwreck`, `headcount`, `hedge`, `likeness`, `pipe`), six votes of the council against the new hardships, and twelve god-mode buttons in pairs.

### Changed
- Newcomers are sought up to 360 inhabitants (before: 300), so that the last gates can open fully.

### Fixed
- **Large towns grow again.** They stopped at about 235 inhabitants, because the vote on clearing new fields never made it onto the council's agenda. A test town of 200 reached 254 after 480 days, before it was 218. Young villages grow exactly as before.
- Telegraph and telephone poles no longer stand in the river.

## 2026-12-30 – footbridges to department store

### Added
- **Stepping stones and footbridges.** Whoever has to walk a long way round a stream remembers it. From 35 inhabitants on the village lays stepping stones there, from 60 on they become a footbridge.
- **Steps and terraces.** From 45 inhabitants on: wooden steps on steep paths, low stone walls on steep fields.
- **Tunnels.** From 90 inhabitants and "Timbered galleries" on, dug from both sides, for people and roads. The railway digs its own.
- **Wash day.** From 45 inhabitants on: up to twelve people wash together, and sheets, shirts and socks hang on long lines. Sometimes there is a red sock.
- **Kite day.** From 50 inhabitants on, one afternoon in autumn, with prizes for the highest flight and the finest crash.
- **Chimney sweep.** From 60 inhabitants on: clean chimneys make house fires up to 45 % rarer.
- **Signal tower.** From 100 inhabitants on, inland only: fire and flood are a third rarer while the lamp burns. By the sea the lighthouse does this work.
- **Observatory.** From 130 inhabitants on, after the academy: looks at the moon, and new stars with the names of villagers.
- **Department store.** From 180 inhabitants on, after electric light: three floors, shop windows, sales and the first lift.
- Eight new gates (`ford`, `tunnel`, `sock`, `kite`, `soot`, `lamp`, `lens`, `lift`), six votes of the council against the new hardships, and fourteen god-mode buttons in pairs.

### Changed
- **Adults with a load keep to the road.** Whoever carries goods or materials crosses the grass only where no road goes. In three test worlds 83 to 92 % of these ways are on a road now, before it was 59 to 71 %. Carts avoid grass, fields and woods more strongly, too.
- Railways go around rock where they can and through it where they must.

### Performance
- A simulated day takes about 7 to 12 % less computing time than in the last release, although the village does more: cheaper route finding, a cheaper list of the living, and the known laws are counted once instead of every minute for everybody.

### For developers
- Seven new checks: `tools/{crossing,washday,kite,sweep,observatory,store,signal}-check.ts`, each in all three languages.

## 2026-12-30 – tree house to Ferris wheel, roads and fences

### Added
- **Wish list.** Villagers say what they miss, and the council builds the most wanted plan first. The **Land** tab shows the order.
- **Tree house.** From 35 inhabitants and four children on: built board by board, with a rope ladder, a flag and a password the grown-ups know nothing about.
- **Pumpkin night.** From 45 inhabitants and the allotments on: one autumn evening with carved lanterns, costumes, ghost stories and dares.
- **Lending library.** From 65 inhabitants and a school on: a cart full of books, late returns, and new hobbies.
- **Pastry shop.** From 85 inhabitants on: birthday cakes, wedding cakes with five storeys, and a yearly baking contest.
- **Town park.** From 120 inhabitants on: a pavilion, flower beds, benches and a pond with rowing boats. The band plays there on Sundays.
- **Ferris wheel.** From 240 inhabitants on, after electric light: it turns in the evening and on Sundays, with real villagers in the cabins.
- **Working the ground.** Roads go around rock and big stones, or a crew breaks the rock up and evens out the cut. From 35 inhabitants on the village also clears rock beside houses, roads and fields, rolls big stones away and levels steep roads. The **Land** tab shows it under "Earthworks".
- Six new gates (`branch`, `prank`, `book`, `cake`, `boat`, `wheel`), six votes of the council against the new hardships, and twelve god-mode buttons in pairs.

### Changed
- **The council builds sooner when it can.** With money in the chest and nothing under construction it votes after 8 days instead of waiting up to 24. In a long test game the backlog fell from 19 open plans to 5.
- Rock stands out of the ground a little, and roads lie level across their width.
- Gardens and pastures may stand somewhere else than before: the server now plans them, once.

### Fixed
- **Nobody walks through fences any more.** People and carts use the gates, and go around rock faces and big stones. On screen they also step aside for tree trunks and benches.
- No vegetable beds and garden fences on bare rock.

### Documentation
- Nine more pictures, and sections 123 to 131 in docs/land.md.

### Development
- Nine new checks: `tools/{wish,treehouse,pumpkin,lending,pastry,park,wheel,ground,fence}-check.ts`, each in all three languages.
- Ten older checks gave a random event only one evening to happen; now they wait for a few.

## 2026-12-30 – furniture to flight, loans that arrive

### Added
- **Furniture and a joiner.** From 40 inhabitants on: families order beds, dressers, rocking chairs, benches, cradles and shelves, or build them themselves, often crooked. Lift the roof of a house to see what stands in it.
- **Swimming hole.** From 45 inhabitants on, in summer: a jetty, striped huts, children who learn to swim, and one race a year.
- **Ice house.** From 55 inhabitants and one winter on: ice is cut out of the frozen river, food keeps longer, and on hot days there is ice cream on the square.
- **Children's camp.** From 60 inhabitants and six children on: four summer days in tents, with badges and stories by the fire.
- **Dentist.** From 90 inhabitants and a village doctor on: toothache with a scarf round the head, good excuses, and gold teeth.
- **Flying machine.** From 230 inhabitants on, after the motor car: longer and longer hops, and one day once round the church tower.
- Six new gates (`chair`, `swim`, `icehouse`, `camp`, `tooth`, `plane`), six votes of the council against the new hardships, and twelve god-mode buttons in pairs.
- The **Land** tab can show every expansion that is still to come, not only the next six.

### Changed
- Cows further away are drawn with fewer shapes.

### Fixed
- **Loans for home extensions are really granted now.** They were asked only of families who could pay anyway, and then waited behind other business of the council, for more than a hundred days in one test game.

### Documentation
- Six more pictures, and sections 117 to 122 in docs/land.md.

### Development
- Six new checks: `tools/{furniture,swimming,icehouse,camp,dentist,plane}-check.ts`, each in all three languages. `interior-check` now also furnishes the houses.

## 2026-12-30 – homes to motor car, better cows, pictures

### Added
- **People repair their own homes.** How it turns out depends on practice: it holds, it holds for a while, or it makes things worse. Friends lend a hand, neighbours comment, and whoever has mended a lot of roofs may make a trade of it.
- **Tradespeople for hire.** Carpenters, roofers and masons are neighbours with a price, a good name to lose and a waiting list. They come with tools and a ladder and build a new roof, a stove (fewer colds, warm winters), big windows, an extra room or another storey. The house panel shows what has been improved.
- **Allotments.** From 35 inhabitants on: eight gardens, a scarecrow, pumpkins that visibly grow, and a prize for the biggest one in autumn.
- **Flea market.** From 40 inhabitants on, every few weeks on the square. Some finds once belonged to somebody from the chronicle.
- **Barber.** From 50 inhabitants on: haircuts one can see, a fashion that changes, and all the news while waiting.
- **Radio.** From 180 inhabitants on: news, music and a serial for which people hurry home. Notes rise from the houses that have a set.
- **The first motor car.** From 210 inhabitants on: one red car that goes out on Sundays with a guest beside the driver.
- Six new gates (`repair`, `plot`, `flea`, `barber`, `radio`, `car`), six votes of the council against the new hardships, and twelve god-mode buttons in pairs.

### Changed
- **A family decides about its own home alone.** The village chest no longer quietly pays the rest of an extension. Whoever cannot afford it asks the council for a loan, the council votes, and the loan is paid back bit by bit. Buildings that belong to everybody are still extended by vote.
- Repairs by the residents no longer always succeed.

### Fixed
- **Cows look like cows.** They have a neck, hips, udder, ears and curved horns, the patches lie flush in the coat instead of bulging out of it, and a grazing cow reaches the grass. The oxen in front of the carts got a neck and a proper head as well.

### Documentation
- Pictures of the game in both READMEs and in docs/land.md (`docs/images/`).

### Development
- Six new checks: `tools/{home-repair,allotment,flea,barber,radio,motorcar}-check.ts`, each in all three languages. `falconry-check` now compares the hares before and after a catch instead of over six days, which depended on luck.
- The model viewer shows haircuts: `?view=people&only=barbierstube&cuts` (all of them) or `&cuts=9`; `&animals` adds ox and horse.

## 2026-12-30 – mushrooms to tram, a clearer Land tab, a smaller download

### Added
- **Mushroom season.** From 30 inhabitants on people go into the woods with baskets on damp autumn mornings. Good places are secrets that are whispered to a child or taken to the grave, there is soup on the square, and the biggest mushroom of the year wins a crown of moss.
- **Dairy.** Milk becomes wheels of cheese that ripen for two months. The cheese gets a name of its own, the neighbour towns order it, and in autumn the best wheel is cut open on the square.
- **Toy maker and puppet stage.** Every child gets a wooden animal or a cart, drags it through the village on a string and passes it on when it has grown up. On Sundays puppets make fun of real people from the chronicle.
- **Telephone.** An exchange with an operator and wires to the houses, the important ones first. A call saves a walk and keeps friends close.
- **Picture house.** Films of village life, shot in a few days and shown for three evenings. The very first audience runs away from an approaching train, and whoever is seen often becomes a film star.
- **Electric tram.** Rails are laid in the main street, then a car with a bell runs from six to ten in the evening. People with a long way really get on, ride and get off where it suits them.
- **"What comes next" in the Land tab** shows the six nearest expansions and what each one still waits for, such as "2 more people", "in 40 days" or a building that has to come first.
- Six new gates (`mushroom`, `dairy`, `toys`, `phone`, `film`, `tram`), six votes of the council against the new hardships, and twelve god-mode buttons in pairs.

### Changed
- **The Land tab has sections.** What is going on today stands at the top, then what comes next, then six groups that can be folded; the browser remembers which ones are closed.
- **The first download is smaller.** The program for the browser contains only the language of the world instead of all three: 526 KB instead of 582 KB (packed, English), although it can do more.

### Development
- Seven new checks: `tools/{mushroom,dairy,toy,telephone,cinema,tram,next}-check.ts`, each in all three languages. `budget-check` allows 590 KB instead of 640 for the program and fails if a second language gets into it.

## 2026-12-30 – bees to electric light, and a faster council

### Added
- **School trips.** From 30 inhabitants on the class walks to the forest, the river, a meadow, the smithy, the mine or the station and comes home with drawings, awkward questions and sometimes a find. Now and then one child is missing when they count.
- **Beekeeper.** An apiary with hives that give honey, candles for the church and more fruit in an orchard nearby. In early summer swarms hang in the trees, and the beekeeper runs after them.
- **Night market.** Paper lanterns over the square, food stalls and stories, every nine to fourteen days in summer. In a night of wishes lanterns rise into the sky.
- **Running machines.** An inventor saws a cart in half, the smithy sells the result. On good roads their owners are nearly half as fast again, and once a year there is a race round the village.
- **Little zoo.** An old bear and a parrot stay when the circus leaves, later a monkey, a mountain goat, a peacock and a tortoise. There is a keeper, feeding time and young ones in spring.
- **Electric light.** A dynamo in the engine house, arc lamps over the square, then light in the big houses. Gas and electricity fight for every street, and in winter there is a festival of lights.
- Six new gates (`trip`, `bees`, `lantern`, `bike`, `zoo`, `power`), six votes of the council against the new hardships, and twelve god-mode buttons in pairs.

### Changed
- **The council builds more often.** A building had to wait behind every other matter: one every 18 days in a village with 26,000 coins and 31 plans, none at all in a small one. Now a building comes up on the same evening after the other question, at the latest after 6 days with a very full chest, 12 with a full one, otherwise 24. What has been possible for long becomes more likely.

### Development
- Six new checks: `tools/{trip,bees,night-market,bicycle,zoo,electric}-check.ts`, each in all three languages; `council-check` covers the new pace.

## 2026-12-30 – fund, telegraph, photographs, ball club, hotel and circus

### Added
- **Mutual fund.** From the fourth year on people pay in every week, and the fund pays the sick, the old, those left behind and families with small children. It sends winter parcels, gets a share of a full village chest and hands out a bonus after a good year. Rumours can empty it in a day.
- **Telegraph.** Poles and wires along the railway bring prices, family news and a game of chess against a neighbour town, one move per telegram. Wires break, and ten geese can become a hundred.
- **Photographer.** Portraits, families, weddings and good days fill a village album in the Land tab, and the newspaper has a picture on its front page. Sometimes there is somebody in the background whom nobody knows.
- **Ball club.** Seven villagers play on Sundays against the clubs of the neighbour towns, with a crowd at the edge of the pitch, a league table, heroes and a cup.
- **Grand hotel.** Guests come by train, look at the sights, spend money and write in the guest book. Too many of them tire the village.
- **Travelling circus.** Every summer a striped tent, wagons, an elephant, a lion and a rope walker stand on a meadow for four days. Somebody may run away with it, and an artist may stay.
- Six new gates (`fund`, `wire`, `photo`, `ball`, `hotel`, `circus`), six votes of the council against the new hardships, and twelve god-mode buttons in pairs.

### Fixed
- **The mine entrance has a back.** The opening was a flat black surface that could only be seen from the front; now it leads into a hump of rock that is closed on every side.

### Development
- Six new checks: `tools/{fund,telegraph,photo,ball,hotel,circus}-check.ts`, each in all three languages.

## 2026-12-30 – horses and flocks

### Fixed
- **Horses look like horses.** Neck and head pointed the wrong way and left a gap at the throat. The horse has a new body, neck, head and mane, lowers its
  head to the grass when it grazes, and the horses of the travelling traders are now the same animal instead of a few boxes.
- **Flocks fly smoothly.** The birds that cross the valley at dawn and dusk were placed by the village clock and around the camera, so they jumped with every
  update and slid along with the view. A flight now has a course and a speed of its own, and appears and vanishes gently. The circling birds no longer
  snap their wings flat.

### Development
- `tools/birds-check.ts` flies the flocks with a jerking clock and a moving camera and measures their speed.

## 2026-12-30 – fewer quarrels before the court

### Changed
- The village court tells every case differently and says what the feud is about.

### Fixed
- **Villages with the AI model switched on no longer end up in court every day.** Every conversation that the model let end in a quarrel counted as a serious dispute, even between friends. In the live village that made 25 disputes and 3 trials a day, a third of the chronicle. Now a quarrel between people who get on is a tiff, only a few a day are serious, and feuds cool faster the more of them there are. On a copy of that village, 60 days brought 9 trials instead of 51.

## 2026-12-30 – neighbours, rails and a livelier chronicle

### Added
- **Barn raising.** When a new house is ready for its frame, the neighbours come and raise it in a day, and afterwards there is food at a long table. People remember who helped and who stayed at home.
- **Fire crew.** Volunteers drill, form a bucket chain from the well when a house burns, and may save it. Later they get a station with a hose tower.
- **Falcon, ferrets and pigeons.** A loft with pigeons that carry messages, ferrets against the rats, and a falcon that hunts over the meadows.
- **Railway.** Track is laid piece by piece from the station to the mine and then to a hamlet. The train carries ore, goods and people.
- **Gas light and a balloon.** Pipes grow through the streets and the lamps burn brighter. On fine days a balloon rises, and those on board see land nobody has walked on yet.
- **Theatre.** A troupe writes plays from what the chronicle tells, rehearses them and performs them, and then the reviews come.
- Every one of the six has its hardship behind a gate of its own (`raising`, `crew`, `birds`, `rail`, `gas`, `theatre`), a council vote that helps against it, and a pair of buttons in god mode, one hard and one kind.

### Changed
- **The chronicle no longer repeats itself.** The entries that came up most often now have several wordings each, and none comes again before the others have been used.
- **Quarrels are about something.** Two people fall out over the hens in the vegetable patch, a borrowed ladder or a bargain that was none, depending on whether they share a house, a fence, a trade or a family. The feud keeps its reason, so brawls, mediation and peace come back to it.
- **Rich villages build again.** Big villages always had something more urgent to vote on, so their councils sat on tens of thousands of coins while the list of open buildings grew. With a full chest, building now gets a turn at every third meeting at the latest. Before this, the engine house did not come up by itself in any of four long test games.

### Fixed
- Some quarrels ran words together, as in "in open feuda spilled mug".

### Performance
- Measured before and after on the same machine: a village minute 2.15 → 2.02 points (limit 4), script time per frame in the browser 12.0 → 12.1 ms with train and balloon on screen, the packed program 539 → 553 KB (limit 640).

### Operators and developers
- New checks: `raising`, `fire-crew`, `falconry`, `railway`, `gas-light`, `theatre`, `chronicle`, each in all three languages.

## 2026-12-30 – laws, travel and steam

### Added
- **90 new entries in the knowledge tree**, 82 true laws and 8 superstitions, from hedges and sourdough to cowpox against the pox and why everything falls alike. Some can only be thought of once the village has the right thing, such as a dye house, a harbour or a museum; the tree says what is missing. Several make a hardship rarer or help one building. The list is in [docs/laws.md](docs/laws.md).
- **Academy.** The council chooses what the village researches next. People work on it, then comes an experiment, and it can fail.
- **Weather house.** A keeper announces tomorrow's weather, a bell calls everybody to the harvest, and announced frosts and droughts hurt less.
- **Coach line.** Villagers travel to neighbour towns and are really away. Guests and relatives come back with the coach.
- **Alchemist's kitchen.** Inks, spirit for the healers, porcelain for other towns, and fireworks over the square at feasts and at the end of the year.
- **Painter's studio.** People have their portraits painted; with the roof off you see them hanging in the homes. Other pictures show what the chronicle tells.
- **Engine house and a seventh era.** An engine that burns charcoal drives the mill, then the sawmill, then the mine.
- Every one of the six has its hardship behind a gate of its own (`academy`, `weather`, `coach`, `alchemy`, `studio`, `steam`), a council vote that helps against it, and a pair of buttons in god mode, one hard and one kind.

### Changed
- The newer laws count neither for the gates nor for the eras, so hardships do not come earlier in existing worlds. People find and try out more, so that the older laws come only a little later than before (about 11 % fewer experiments on them in a 50-day comparison).

### Operators and developers
- New checks: `laws`, `academy`, `weather-house`, `coach`, `alchemy`, `studio`, `steam`, each in all three languages.
- `tools/laws-table.ts` writes the table in `docs/laws.md` from the code; with `--check` it says whether the table is out of date.
- The model showcase takes `?only=akademie,malstube&view=only`, and `&built=0.6` for a half-finished building.

## 2026-12-30 – music, gardens and riddles

### Added
- **Band and choir.** Villagers found a band, rehearse and play at weddings, funerals and feasts, with a concert every summer and later a bandstand. With the sound on you can hear them when you are near.
- **Dyes and fashion.** A dye house uses plants from the meadows. Somebody starts a colour, others follow, and the clothes you see change.
- **Front gardens and a flower show.** Flowers, vegetables, herbs and pumpkins in front of the houses, a prize every summer, and later a glasshouse with fresh green in winter.
- **A hermit on the mountain.** Somebody moves up into the hills and gives advice to people who are sad. Later a mountain hut takes in travellers.
- **Riddles.** Something odd happens, five people come into question, and every few days there is a clue. The Land tab shows both, so you can guess along; the clues always leave exactly one person.
- **Coffee house.** Beans come with the traders. People drink, talk and play a board game in which practice counts, with a tournament every year.
- Two new natural laws: how a colour holds in cloth, and how glass keeps warmth.
- Every one of the six has its hardship behind a gate of its own (`music`, `fashion`, `garden`, `mountain`, `riddle`, `coffee`), a council vote that helps against it, and a pair of buttons in god mode, one hard and one kind.
- **A setting for shadows** (Settings → Options): full, limited or off, for this browser only.
- **A loading bar** on the first load.

### Changed
- **The simulation is about twice as fast.** In a village of 197 people the median village minute takes 0.40 instead of 1.17 ms.
- **Trees and houses cast their shadows from simpler shapes.** At high quality and a middle distance the card draws about 23 % fewer triangles, and moving things cost the browser less than half as much work.

### Fixed
- The page no longer flickers on the first load.
- **Building sites have a proper roof.** The covering was tilted the wrong way and cut across the rafters, and the front stayed open; now both sides are covered from the eaves up. Low houses such as the watch room no longer have a site of two storeys that shrinks halfway through.

### Saves
- Older saves load unchanged; the new things start from nothing.

### Operators and developers
- **`tools/budget-check.ts` guards performance:** it fails when a village minute, an update, the first message, the program or the textures grow past their limit. It runs with all other checks, also in the CI.
- New checks: `band-check`, `fashion-check`, `gardens-check`, `hermit-check`, `riddles-check`, `coffee-check`. The model showcase shows a building at eight stages of its construction with `?site=wachstube&view=site`.
- **The CI packs the Windows client.** The workflow `desktop` runs whenever `desktop/` changes and on `main` publishes the zip with its checksum as the release `desktop-v<version>`.

## 2026-12-30 – cellars, post riders and the sky

### Added
- **Cider and cellars.** A press house turns fruit nobody needs into cider; later a vineyard bears grapes. Barrels ripen in the cellar, are tapped at feasts and sold to neighbour towns, and in autumn there is a harvest festival.
- **Post riders.** A post house whose rider carries letters and parcels to the neighbour towns and brings back answers. People make pen friends.
- **Winter life.** Snowmen, an ice rink, sledging on the hills, and a three-day winter market with a lit tree and a race on the ice.
- **Signs in the sky.** Shooting stars in summer, now and then an eclipse at noon, rarely a comet. Whoever learns the paths of the sky can announce them.
- **Village museum.** It shows what the village has really lived through: finds, inventions, champions, the sky. Guests from other towns pay to see it.
- **Hot springs.** Explorers can find a steaming pool; later a bath house brings guests, and the sick recover faster.
- Every one of the six has its hardship behind a gate of its own (`cellar`, `mail`, `ice`, `omens`, `museum`, `spring`), a council vote that helps against it, and a pair of buttons in god mode, one hard and one kind.
- **Building sites tell how they are doing.** Click one to see percent complete, days left, missing material and how many people worked there in the last day. This holds for the watch room, renovations and all council projects.
- **Desktop client for Windows** (`desktop/`): the same game in a window of its own that asks for the fast graphics card. `desktop/build.sh` packs it. Its Linux build has been tested, the Windows build not yet on a real Windows machine.
- **Performance display** with `F3` or `?perf=1`.

### Changed
- **Less work for the graphics card.** In a village of 197 people the close view at high quality draws about 35 % fewer triangles in the main picture, the wide view at medium quality about half; shadows are redrawn every second frame at high quality. While the quality is automatic, the drawing size follows the speed of the card.
- **Far less traffic while watching:** the browser now only gets what changed, about 8 KB instead of 115 KB per update in a village of 197 people.
- **Villagers visibly build the watch room.** It takes about a week with helpers and creeps on slowly without them.

### Operators and developers
- New checks: `cellars-check`, `post-check`, `winter-check`, `sky-check`, `museum-check`, `springs-check`, `ticks-check`, `desktop-check`.
- `THECITY_MINIFY=0` serves readable client code for profiling. WebSocket clients without `?slim=1` keep getting complete ticks.

### Saves
- Older saves load unchanged; the new things start from nothing.

## 2026-12-30 – orchard seeds and the watch room

### Added
- **Seeds for the orchard.** People look for wild fruit trees at the forest edge in late summer and autumn, explorers come across old ones, and travelling merchants and the peddler sell seeds for coins from the common purse. Every seed becomes a tree of its kind: apple, pear, cherry, plum, and from merchants also quince and walnut. New seeds are planted in spring until all 14 places are taken. The map and the Land tab show which kinds grow there.
- **The watch room by the well is a real building.** Once the village pays a night watch, a small stone house goes up beside the well within a week: lantern, alarm bell, halberds, notice board, brazier and two barred cells. The watchmen warm up there at night, and quarrellers sit in its cells until there is a town hall.
- **Livelier farms.** Loft with pulley and sack, weather vane, wood pile, cart, pump and trough, milk churns and tools; each farm also has two things of its own (dovecote, hen house, bee skeps, drying rack or pumpkin patch). Click a farm to see its animals, its fields and what stands on them.
- A loading screen while the village is fetched and drawn.

### Changed
- **The first load is much lighter:** about 4.2 MB instead of 12.6 MB. Textures are WebP, with small copies for medium and low quality; the program is sent with Brotli; the connection opens before the program has arrived; the village data no longer carries 17-digit positions.
- Top bar: the simulation speed is a dropdown next to a pause button, the sound button is only an icon, and "Game" is now called "Settings" with a cog wheel. The space bar resumes at the speed you had before.
- The orchard no longer needs the law about grafting, but four seeds. Without grafting the trees bear later and only about 60 %. Cherries ripen in early summer. An orchard of four or more kinds loses about half as much to the blight.

### Fixed
- The red "Connection lost" banner no longer appears on every first load. It only shows when a connection really was lost.

### Operators and developers
- `tools/webp.sh` turns generated textures into WebP (run it after the `gen-*.py` scripts). New checks: `orchard-check`, `watchroom-check`.

### Saves
- Older saves load unchanged. An existing orchard counts as grafted, with apples, pears and plums. A village with a night watch gets its watch room in the first days after the update.

## 2026-12-30 – beasts, ruins and water

### Added
- **Dogs and cats** with names, an owner and a life of their own. They have litters, guard the house, are walked and mourned, and find a new home when their owner dies. Click one to see who it is.
- **Beneath the grass.** An older settlement lies under the meadow. People dig it up bit by bit, and tablets in a lost script tell one of three stories over the years.
- **The great fair.** Four days every autumn with stalls, wrestling, a prize for the finest animal and guests from all known towns.
- **Inventors.** A workshop with prototypes that mostly fail. Kite, music box, spectacles, fire engine and town clock change daily life once they work.
- **Saints and relics.** People who were loved in life get a shrine, a feast day and pilgrims, and movements form around them.
- **Water works.** A canal from the river to the fields, dug tile by tile, with footbridges, a lock with a barge, a fish pond and a mill pond.
- Three new natural laws: the spring, the fall of water, the lock.
- Six new gates, "rabid", "curse", "fair", "invent", "schism" and "dam": young and small villages have no mad dogs, grave robbers, pickpockets, explosions, church splits or broken banks.
- God mode: six new pairs (mad dog / puppies and kittens, old curse / golden find, cutpurses / fair days, explosion / breakthrough, false relic / saint's day, broken bank / full ponds).

### Changed
- The dogs and cats on the map are now the ones the villagers really own, instead of decoration.
- A house with a dog is burgled less often, and a fire engine puts out about every second house fire.

### Fixed
- Grass no longer grows through ponds and the ground right next to houses.
- Two people in the cells are no longer sentenced a second time while they sit there, and once they are out a new quarrel can go to court again.

### Saves
- Old worlds load unchanged. They get their first dogs and cats on the next day.

## 2026-12-30 – strangers, rivals and night

### Added
- **Newcomers from afar.** Families of three invented peoples settle in the village with a language, dishes, feasts and crafts of their own. They learn the language, children faster, and the village picks up new words and recipes. Pennants hang in front of their houses.
- **A rival town.** The nearest neighbour town competes with yours for fame. Several times a year there is a contest, both sides court each other's craftspeople, and whoever is ahead trades better.
- **Great works.** A cathedral with two towers is the largest building so far. The cathedral, the stone bridge and the town wall now take months to years, with a master builder and three stages that have to be paid.
- **School of thought.** Debates on the square change minds, and whoever keeps winning founds a school. A small university with an observatory takes students for a year.
- **Healers and medicine.** People get hurt at work and are looked after. A village doctor, a midwife, a walled herb garden and the first operations.
- **The town after dark.** Secret circles meet by candlelight. The strength of the night watch depends on watchmen, lanterns and the town wall.
- Three new natural laws: counter-proof, splints, the clean knife.
- Six new gates, "friction", "rivalry", "scaffold", "heresy", "quacks" and "smuggling": young and small villages have no hostility to newcomers, sabotage, collapsing scaffolds, heresy trials, broken bones, quacks, smugglers or burglars.
- God mode: six new pairs (prejudice / table of welcome, sabotage / fair play, scaffold falls / masterstroke, heresy trial / great debate, quack / famous doctor, break-in / quiet night).

### Changed
- The stone bridge and the town wall take at least 180 and 270 days and cost about twice as much in all, because each of their three later stages has to be paid. Only one great work goes on at a time; it no longer holds up smaller projects.

### Saves
- Old worlds load unchanged. A bridge or wall that is already being built becomes a great work and keeps its progress.

## 2026-12-29 – ships, shafts and letters

### Added
- **A day in a life.** Open the day of anybody in the village: what they did, whom they met, what they hope for, and a page of their diary. "Through their eyes" follows them in first person.
- **Harbour.** Villages on the coast can build a harbour with a jetty, up to three ships and a lighthouse. Ships sail to towns overseas from spring to autumn and bring home goods, coins and wonders. You can watch them leave and return.
- **Deep mine.** The ore pit can become a deep shaft with a winding tower, and later a pump engine against the ground water. More ore, sometimes copper or silver.
- **Lending and debt.** Neighbours lend each other money. A town can found a guild bank that takes savings and gives loans.
- **Printing press.** Pamphlets about discoveries, songs, satire and an almanac. Printed knowledge spreads faster.
- **Daughter village.** A grown village can send out settlers who found a village of their own. They write letters and trade by cart, and "Go there" in the Land tab takes you to see it.
- **Miracles for animals.** While petitions are on, click an animal to help it with food, water or healing.
- **Weather effects, off by default.** Rain, snow, hail and strong wind, under Game → Settings. The setting belongs to the browser and costs nothing while it is off.
- Four new natural laws: keel and ribs, timbered galleries, the piston pump, double-entry books.
- Five new gates, "sea", "shaft", "ruin", "print" and "daughter": young and small villages have no shipwrecks, cave-ins, bankruptcies, forbidden pamphlets or hungry daughter village.
- God mode: five new pairs (shipwreck / rich voyage, cave-in / rich vein, run on the bank / debts forgiven, forbidden pamphlet / a chest of books, hunger / feast in the daughter village).

### Changed
- **The cells.** A quarrel that is still open after two fines now ends with a few days in the cells to cool off.
- "Movable type" now also opens the printing house. It now only needs paper, and both are found earlier than before.

### Saves
- Old worlds load unchanged, with weather effects and petitions as they were set. The harbour appears only in villages on the coast.

## 2026-12-29 – young and old roads

### Added
- **Growing up.** Children make friends and rivals, dare each other to climb the bell tower, and help at home. They dream of a trade, sometimes against the wish of their parents, and either give in or don't. Everybody who turns fifteen is celebrated on a Sunday. Some set out into the world and come home with a skill, an idea or somebody at their side.
- **Inside the houses.** Click a house and the roof comes off: beds, hearth, table and shelves, with the people who are in there right now asleep, at the table or at work. Furniture shows how well off they are, their trade and their heirlooms.
- **Petitions, off by default.** Switch them on under Game → Settings and villagers bring you questions of their own: a quarrel, a dream, an empty purse, a plan. Answer, or stay silent; they remember both. The setting belongs to the village and is saved with it.
- **New beginnings.** A new village can lie in a river valley, on the coast, in the hills or in deep forest, founded by settlers, merchants, pilgrims or refugees (a harsh start), with up to five goals if you like.
- **Town life.** Places with a town charter get quarters with names of their own, eight kinds of specialist shops with their signs, rented rooms, a market day every ten days and strolls in the evening.
- **War passes by.** Late in the game two neighbour towns may go to war. Soldiers want quarters, iron gets dear, caravans stay away, the council can raise a militia or send somebody to talk about peace. Refugees may ask for a roof even earlier. No battle ever takes place in the village.
- Five new gates, "youth", "gravity", "refuge", "unrest" and "war": young and small villages have no runaways, no grave petitions, no refugees, no unrest over rents and no war. "war" is the latest gate of all.
- God mode: four new pairs (a child runs away / homecoming, grave petition / comfort, unrest / great market, war among neighbours / peace).
- Six new checks, in all three languages: youth, petitions, beginnings, town-life, war, interior.

### Saves
- Old worlds load unchanged: a river valley founded by settlers, petitions off. Towns that already have their charter get quarters the day after the update.

## 2026-12-29 – town and table

### Added
- **Elder, elections and mayor.** From the start people listen to a respected elder a little more. From 80 inhabitants a head of the village is elected every year: farmers, crafts, church and the learned each put somebody up, everybody promises something (lower taxes, bread for the poor, a building, full stores, a feast, an end to the feuds), speaks on the square, and on the last day people come to vote. After the term the village remembers whether the promise was kept. In a town the mayor takes over this role.
- **Water and cleanliness.** Every household fetches water in the morning and does its laundry once a week. In a big, dense, older village the ditches fill up and the water goes foul; illnesses then spread more easily until the council calls a cleaning day. Latrines, a washhouse by the stream and paved drains help, and so does the new law "Boiled water". The bathhouse finally has a purpose: a bath keeper works there, and whoever bathes feels better and falls ill less.
- **Food and drink.** Beehives give honey, a brewery turns spare grain into beer, the inn gets a kitchen with a dish of the day. Families have a favourite dish on Sundays. After a good harvest a long table stands on the square.
- **Living wilderness.** Deer, boar, hares and foxes live in the woods in real numbers. Hunting takes animals, cleared forest leaves less room, and an emptied forest means empty bags and hungrier wolves until the council declares a closed season. Near the camera they graze and run from people.
- **The village book.** A new button in the bar shows what happened lately and to the people you follow (star in the person panel), and opens the whole history as a page to print or save as a PDF, with a map for every year, family trees and life stories. After three village days or more away, "While you were away" opens by itself.
- Four new gates, "intrigue", "foul", "brew" and "vermin": young and small villages have no bought votes, no foul water, no sour beer or brawls over it, and no boar in the fields.
- God mode: four new pairs (head caught / trusted, foul water / clear spring, sour beer / good brew, boar in the fields / the game returns).
- Two new laws, five council projects, two buildings (washhouse, brewery), two trades (brewer, bath keeper) and two goods (honey, beer).
- Six new checks: council, and in all three languages election, water, kitchen, wild, book.

### Changed
- **Pace of the late game.** The council no longer forgets building projects when a season is full of urgent matters; bigger places decide more questions per season. Before, two-year-old villages sat on thousands of coins with nothing under construction.
- **The levy rests while the chest is full** (more than 50 coins per person, at least 3,000) and is due again when money is needed.
- The town charter needs 160 inhabitants instead of 190. Growth slows down around 180, so many villages stayed just below it.
- How much meat hunters bring home depends on how much game is left.
- A new village has its playground from the first minute.

### Saves
- Old worlds load unchanged. The book starts with the season of the update; animals start at four fifths of what the land can feed.

## 2026-12-29 – river and memory

### Added
- **Life on the river.** With the new law "Clinker-built boats" and 50 inhabitants the council can build a landing stage. One to three boats go out fishing, depending on headcount; the river has a stock of fish that can run low, and then it is left to rest. "Timber rafting" brings rafts from upstream when wood is short.
- **Rope ferry and barge.** The ferry crosses the river far from the bridges, and people really use it. Once a neighbour town is known, a barge carries trade downstream: more load, less time, no robbers.
- **Foster families.** Orphans are taken in by relatives or friends. If nobody is willing, the council pays a family. Brothers and sisters stay together, and those who grew up in a foster family stay attached to it and may inherit.
- **Old age.** In a grown village very old people become frail. Children, neighbours or paid carers look in on them; whoever is left alone is lonely and at greater risk, and people talk. Old masters pass on what they know.
- **Orchard.** 14 fruit trees that visibly grow: first fruit after two years, full crop after four. The fruit is eaten fresh or boiled down in jars for the winter.
- **Pottery and craft quality.** A potter turns pots in which food keeps longer; "Ash glaze" improves them. Very good craftspeople slowly become known, then famous: their goods fetch more, and towns ask for them by name.
- **Travelling players.** From 70 inhabitants a painted wagon comes for three evenings and performs the village's own legends, seriously or as a farce, with the hero in the audience.
- **Monastery.** From 140 inhabitants an order asks for land. If the council agrees and builds, four people move in who pray, garden, copy books and visit the sick. They ask favours in return and shut the gate if refused too often.
- **Time-lapse.** A picture of the map every season; a new button in the bar plays them back with a slider and the events. Existing worlds start with the day of the update.
- **Sound.** River, birds, crickets, rain, smithy, mill, church bell, inn and theatre, louder the closer you look. Off until switched on in the bar; the choice is remembered.
- Three new gates, "water", "care" and "blight": young and small villages have no boat accidents, no burden of care and no fruit blight.
- God mode: boat overturns and shoal of fish, fruit blight and fruit year.
- Four new laws, six council projects, two trades and three goods; the Land tab shows all of it.
- Six new checks: river, care, craft, stage (also in German and Polish), sound, timelapse.

### Changed
- In windows narrower than 1100 pixels the top bar can be pushed sideways, so that every button stays reachable.

### Saves
- Old worlds load unchanged; everything new starts empty and is built or discovered in play.

## 2026-12-29 – homes and paths

### Added
- **Playground.** Every village has a fixed playground near the school with a swing set, hopscotch, marbles and a skipping rope. It lies on bare earth, and nobody builds on it or lays a lane across it. Children take turns: one skips, two swing, the others wait. New children's game: swinging.
- **Abandoned houses.** A house that stands empty for 60 days is abandoned: boards across the door, holes in the roof, weeds, and it keeps falling apart. People without a home, newcomers and grown-up children who still live with their parents may claim it. They then have to repair it, which takes longer the worse its state. Whoever has no money repairs it with their own hands and wood from the forest.
- **The church grows.** Two council projects: side aisles of stone (from 80 inhabitants, needs lime mortar), later the Great Church with a transept and a higher tower (from 140 inhabitants, needs vaulting). The walls visibly rise under a scaffold, and the church stays in use meanwhile.
- **Trodden paths.** Where many people walk across the grass, a dirt path appears within weeks: faint, clear, then bare. People walk faster on it and like to take it. If nobody uses it any more, the grass grows back.
- **The forest spreads.** Left alone, it closes its gaps and slowly takes back unused meadows at its edge; with a forester about three times as fast. It keeps away from houses, roads, fields and the playground, and stops at about a third more than its first size.
- **Quarrels live.** People who cannot stand each other and do not meet for 12 days slowly calm down. Those who are constantly in each other's way get angrier. Relatives step in and try to settle it, which can fail or draw them in.
- **Repeat offenders.** The village court punishes harder every time: 1.5, 2.5 and 4 times the fine and up to three mornings in the pillory; from the fourth offence the council votes on banishment. A year without an offence wipes one off the record. A verdict can settle the quarrel behind it or make it worse; feuds that keep coming back end with an order to stay apart.
- New gate "banish": young and small villages banish nobody.
- Three new checks: law, playground, homes (all also in German and Polish).

### Changed
- **House materials.** Each level is now visibly built of something else: hut of wood and thatch, timber-frame house of wood and stone, burgher and town house of stone and clay tile. The house panel names the material. Houses change their look accordingly; the separate "tiled roof" renovation is gone, tiles come with the upgrade.
- **Building takes time.** The work on a house follows from the material it needs, so a big change takes long and a small one is quickly done. Upgrades of council buildings are no longer instant: 8 to 90 days, depending on the cost, with progress in the panel and a scaffold on the building. The god button still finishes one at once.
- The sawmill and the forester's lodge show a scaffold and their progress while they are being improved.
- The health check runs its outbreaks side by side and needs less than half the time.

### Fixed
- Animals on the wrong side of a fence look for a way around it instead of pushing against it.
- The skipping rope no longer swings by itself. It lies on the ground until a child skips.
- Tall grass no longer hides flower beds and pots, unless the house behind them is abandoned.

### Saves
- Old worlds load unchanged. The playground is laid out on loading; paths, quarrels and empty houses are counted from then on.

## 2026-12-29 – roads and memory

### Added
- **Gates: a young village is spared.** Nothing that can hurt the village happens by itself until its age, headcount, density and discoveries are all high enough; from there it grows from rare and mild to full strength. This also holds for hardships that already existed: storms, wolves, murrain, lost children, fires, floods, failed harvests, serious illness and the dangerous powers of the higher being. **God mode is exempt** and can trigger everything on the first day. All numbers are in the README; the Land tab shows what is possible now and what comes next.
- **Horses and travel.** The council buys a pair of horses; foals, a cartwright and wagons follow. Carts, ploughs and trading trips get faster, and two villagers at a time ride to a neighbour town and return with goods, ideas or a grudge.
- **Generations.** Masters make heirlooms that remember every owner, children take over workshops, grow a little like those who raise them and learn their trade, families earn a reputation that outlives their members. Disputes go to the village court.
- **Seasons that bite.** Firewood is stacked in autumn and burnt in winter; herbs, smoked meat. Hard frosts, droughts, a council vote on who gets wood first and one on cisterns. The first winter is always mild, the first summer never dry.
- **Crime and order.** The watch follows clues, the court can convict the wrong person, and the truth may come out later. Poachers, a robber band on the trade road and a posse against it. Nobody dies in these fights.
- **Culture and memory.** Real events are told at the inn and change with every telling; they become songs and yearly customs. Strong characters leave sayings, and the council may set up a memorial stone. Hover over a legend in the Land tab to read what really happened.
- God buttons with counterparts: hard frost / thaw, drought / rain at last, robbers / safe roads.
- README: everything the game supports, every expansion with its start conditions, the table of gates and the god-mode exemption. A check compares the table with the code.
- Six new checks: maturity, horses, generations, seasons, order, culture (the last five also in German and Polish).

### Changed
- The god button "Plague" brings a real pestilence again, also in a small, young village. By itself serious illness still needs 80 inhabitants and day 120, and now an open gate as well.
- "Fever" and "illness" are no longer random causes of death while serious illness is not possible yet.

### Saves
- Old worlds load unchanged. They start with firewood in the shed and without horses, heirlooms or legends; everything else builds up from there.

## 2026-12-29 – living land

### Added
- **Village life.** Every village elects an elder each autumn who speaks for it in the council. Villages pay dues in spring and autumn; a bitter one refuses, and the council decides whether to collect or waive them. Each finds a speciality in the land around it (fish, timber, clay, stone or wool) and supplies the store. They play skittles against each other and the main village, quarrel over woods and fields, ask for a gravel road (visible in 3D, stays dry in autumn) and, when big and bitter enough, ask to be let go.
- **Neighbour towns.** Once 60 % of the map is explored, explorers find up to three towns beyond the edge. Each has goods it sells cheaply and goods it lacks, and remembers fair trade, cheating and closed gates. Most caravans now come from them, the village sends its own carts, news moves the prices, people marry across the border and emigrants write home. The council votes on trade agreements and on compensation. Friendly towns send grain in a famine. There is no war.
- **Real illness.** Colds and upset stomachs exist from the start, spread between people and never kill. Fever and pestilence are only possible with at least 80 inhabitants and after day 120; every further inhabitant raises the risk. The sick rest, healers visit them (without one, somebody takes up the trade), and the council can vote on a quarantine.
- **Living herds.** Every farm has its own cattle and sheep with young in spring, slaughter in late autumn, murrain, wolves and trade with caravans. Milk and wool follow the number of animals, the pastures show them. New trade: shepherd.
- **Family tree and life story** for every person, in the "Life" tab of the person panel.
- The Land tab lists health, herds, village life and neighbour towns; the minimap shows signposts to the towns.
- Five new checks: health, herds, neighbours, village life, season reports.
- This changelog.

### Changed
- The reports come at the end of **every season** (90 days) instead of once a year.
- The plague event, the god button "Plague" and curses obey the illness rule: in a small or young village they only bring a wave of colds.

### Saves
- Old worlds load unchanged. Everybody starts healthy, every farm gets 4 cattle and 6 sheep, and life stories are filled from what the chronicle still holds.

## 2026-12-29 – checks and deploy

### Added
- Every push runs the type check, the client bundling and all checks in English, German and Polish in CI, then starts the real image once.
- `bun run test` runs the same checks without Docker.

### Changed
- Bun is pinned to 1.4.5 for live, CI and tests.
- An image whose client does not bundle can no longer be built.
- `main` is the only long-lived branch and what runs live.

## 2026-12-29 – villages and explorers

### Added
- Three houses around an outlying farm or clearing become a hamlet with a name. Its people build a well, a chapel and, after a council vote, a market, which makes it a village. They use their own buildings; the priest rides out to them.
- New trade explorer: scouts unknown land, draws maps and leads people against dangers.
- The Land tab lists hamlets and explorers, the minimap shows the names.

### Changed
- The map grows at 70 % populated **or** 90 % explored and subjugated, whichever happens first (before: above 80 % in use).

### Fixed
- Skittles: the ball only rolls when a player throws it, pins fall and are set up again, players take turns.
- A bridge over Alder Brook had a diagonal gap; everything east of it had been out of reach.

## 2026-12-29 – growing map, finds and dangers

### Added
- The map grows by 20 % at a time from 128×96 up to 256×192.
- Unknown land can hold farmland, timber, stone, metal, clay, springs, fish, game, berries, mushrooms, scenery or ruins.
- Some places are dangerous (wolves, robbers, loose rock, bog, adders, a haunting) until the right trade or a group clears them.

### Changed
- Building sites follow settled, known land instead of a fixed radius. A thriving town takes in newcomers past 80 inhabitants, up to 300.

### Fixed
- Houses no longer fail to find a plot because the best ones lie away from a road.
- The pathfinder refuses positions that are not whole tiles instead of searching forever.

## 2026-12-29 – roads, forest and knowledge

### Added
- Roads develop from dirt to gravel to stone, each with laws of its own; mud slows dirt roads after storms, in the snowmelt and in late autumn.
- Felled trees leave stumps, saplings grow over years. New trade forester with a lodge, tree nursery and felling plan; sawmill in three stages.
- Twelve laws and one superstition: roads, forest, grafting, greased leather, rennet cheese, hopped beer, chimneys, spoked wheels.
- The Development tab lists locked projects with what they wait for.

### Fixed
- Villages with stone roads are no longer offered gravel.

## 2026-12-29 – bug fixes

### Fixed
- An unreadable `world.json` is copied aside before a new village may overwrite it.
- Password lockout counts per visitor behind a proxy (`TRUST_PROXY=1`) instead of locking everybody out.
- Restarts leave no orphan process and no port conflict; loading a save no longer starts a fresh village again after a crash.
- A save called `x.meta` no longer overwrites the details of `x`; malformed addresses answer 400 instead of 500.
- Returning a lost purse survives interruptions and saves; a purse holds only what its owner lost.
- The inn needs age 16 and a coin; inn and dice never lead below zero.
- Jealousy works for both partners of a conversation; dreams of the dead only come while mourning, and dreams keep the mood within its limits.

## 2026-12-28 to 2026-12-29 – earlier work in this fork

### Added
- 25 historical laws across tiers 2–6.
- Levels 1–3 for council structures; fields and bridges suffer from storms and floods.
- A positive counterpart for every negative god event; sleepers dream.
- Courtship, dates and affairs, saves from the game menu, language model statistics, speed steps.
- Gravel and stone roads in 3D, diagonal bridges in three grades, denser tree crowns.
- `LLM_REASONING_EFFORT` for Ollama.

### Changed
- The client is bundled once, minified, compressed and cached; the first message is compressed from about 817 to 238 KB.

### Fixed
- Wheat ears sit on their stalks; animal limbs are attached; animals walk around fences, buildings and people; walkers use the bridge deck.
