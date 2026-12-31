<p align="center"><img src="client/assets/favicon.png" width="128" alt="TheCity"></p>

# TheCity

*[Deutsche Fassung](README.de.md)*

**A medieval village that tells its own story.** TheCity is a simulation of a village populated by AI agents. 150+ villagers work, trade, gossip, argue, fall in love, pray, discover the (invented) laws of nature of their world, form guilds, vote in a village council, raise children and eventually die. You watch them in a 3D diorama in the browser, read their newspaper and chronicle, and step in as a "god" if you like.

Everything runs locally. No cloud API is needed.

> **This is a fork, and most of its foundation is the work of others.** TheCity was created by [**Anselm68**](https://github.com/Anselm68/TheCity). [**Marx2**](https://github.com/Marx2/TheCity) added Docker Compose with the CPU decision model, the English and Polish versions, romance, saved games and much more. This fork builds on both. See [Credits](#license-and-credits).

> The UI and all in-game texts come in **English** (default), **German** and **Polish**. The language is chosen once when a world is created and cannot be changed afterwards (see [Language](#language)). Code comments, logs and the design notes in `docs/` are English.

---

<p align="center"><img src="docs/images/village.jpg" alt="A village in its ninth year: market square, church, railway and a balloon"><br><sub>A village in its ninth year: market square, church, railway and a balloon</sub></p>

## Contents

1. [The idea](#the-idea)
2. [What a villager is](#what-a-villager-is)
3. [What happens in the village](#what-happens-in-the-village)
4. [What the game supports](#what-the-game-supports)
5. [Gates: when hardships may strike](#gates-when-hardships-may-strike)
6. [How the AI is used](#how-the-ai-is-used)
7. [The 3D client](#the-3d-client)
8. [Installation](#installation)
9. [Running with AI models](#running-with-ai-models)
10. [Configuration reference](#configuration-reference)
11. [Language](#language)
12. [Data, saves and backups](#data-saves-and-backups)
13. [Architecture and code layout](#architecture-and-code-layout)
14. [Development and tests](#development-and-tests)
15. [Distilling the dialogue model](#distilling-the-dialogue-model)
16. [Security notes](#security-notes)
17. [License and credits](#license-and-credits)

---

## The idea

If you just let language-model agents chat with each other, you get polite small talk that goes in circles. A world only feels alive when there is **scarcity and consequence**: hunger, money, time, limited housing, things you can lose.

So TheCity is built the other way round:

- **The world runs on hard rules.** Food is grown, milled and baked. Wood is cut. Tools are forged from ore and charcoal. Houses decay. Winters are long. All of this is plain TypeScript simulation (`server/`).
- **The models only decide what a villager wants and what they say.** A small decision model picks between concrete options. A chat model writes the dialogues and the newspaper. Without any model the village still runs, on rules and sentence templates.

Time: at speed 1× one village year takes about one real week. You can run it faster (2×, 5×, 10×, 25×, 50×, 250×). Quiet nights, when nearly everyone sleeps, automatically fast-forward to the morning.

---

## What a villager is

Every agent has:

- **Temperament**, as numbers that act directly in the code, not only in the prompt: curiosity, anxiety, sociability, stubbornness. Children inherit a mix of their parents' values, with a little mutation.
- **A conscience** with a nonlinear curve. Small things don't bother it. Repeated wrongs make it numb. Great need can make it tip. Remorse partly restores it.
- **Emotions**, with a felt state and a shown state that can differ. Listeners read emotions imperfectly, so pretending, sympathy and misunderstandings are possible.
- **Needs** (hunger, rest, company, curiosity…), a job, a home, money and possessions.
- **Memory and relationships**: what they saw and heard, friends, rivals, feuds, reputation. Everyone only knows what they experienced or were told.
- **Beliefs with inertia**: small pushes bounce back. Only repeated experience or a dramatic event shifts them for good. Young villagers are malleable, old ones stubborn.
- **Life goals**: a partner, children, a house of their own, a craft. They age, marry, have children, move in or away, and die. Their lives are kept in the chronicle.

Some **special characters** arrive as strangers over time: a jester, a philosopher, a mathematician and others, each with an extreme temperament and their own ideas. There is also a pair of supernatural visitors whose true nature only the observer knows.

---

## What happens in the village

**Economy:** real goods instead of abstract "food". There are farms and fields, a mill, a bakery, fishing and herding, a forest, a quarry, clay, a smithy with a charcoal kiln, an ore mine and a bloomery. Carts haul goods, and markets and travelling traders buy and sell. A small market tax goes to the village treasury. Upkeep, festivals and the liege lord's yearly tribute take money out of the game again.

**Knowledge:** the world has its own **invented natural laws** that a language model cannot already know, for example a herb that only cures fever after rain. Villagers suspect, test in front of witnesses, are wrong, argue with sceptics and keepers of old lore, and pass knowledge on, imperfectly. A tech tree with six eras unlocks council projects such as stone roads, lanterns, a water pipe, a school, a granary, a town hall or a town wall. At 160 inhabitants the village can be granted town rights.

**Society:**
- A church and a pastor; at some point a new pastor arrives and the village has to come to terms with him.
- An inn as a counterweight to the church.
- Hamlets that grow into villages with elders, dues, rivalries and a will of their own.
- Neighbour towns beyond the map, found by explorers once 60 % of it is explored: trade, news, marriages, letters, grudges.
- Illness that spreads from person to person: mild at first, serious only in a bigger, older town.
- Herds with births, wolves and shepherds; a family tree and life story for everybody.
- A village council that votes on laws and projects, and a village court for thefts.
- Feuds and reputation. Guilds form over time, some of them secret.
- Apprentices, festivals, weddings and funerals.
- Courtship before marriage, break-ups and, rarely, secret affairs. Neighbours notice, the village gossips, and a betrayed spouse may find out.

**A higher being:** a few villagers sense "something at the edge of the forest". Belief spreads through gossip, and the council may vote to build an altar (the pastor is against it). The being grants wishes, both good and bad, speaks in riddles at the change of seasons, and can fade away if nobody believes any more.

**Fate:** an event director keeps the tension up with harvest failures, floods, fires, sickness and strangers bringing rumours, so the village never gets too comfortable. A young village is spared the dangerous ones until it is old, big, dense and knowledgeable enough, see [Gates](#gates-when-hardships-may-strike).

**Reading the village:**
- a daily **newspaper**
- a **chronicle**, with everyday stories, deaths and turning points
- **reports at the end of every season** that keep real changes in the simulation apart from things that exist only in gossip
- a live report about the higher being
- an optional daily Discord digest (`tools/discord-daily.ts`)

---

## What the game supports

Everything below is in the game now and runs without any AI model. "Starts when" is what has to be true before it can begin; nothing has to be switched on. The [gates](#gates-when-hardships-may-strike) come on top for everything that can hurt the village.

### The base game

| Area | What there is |
|---|---|
| People | temperament, conscience, needs, emotions, memory, beliefs, goals, ageing, marriage, children, moving in and away, death |
| Economy | farming by season, mill, bakery, fishing, hunting, wood, quarry, clay, charcoal, ore, smithy, bricks, lime, glass, cloth, leather; market, wages, prices, caravans |
| Knowledge | 185 invented natural laws in seven eras, some of them only thinkable once the village has the right thing ([list of the 90 newer ones](docs/laws.md)), experiments before witnesses, false beliefs, apprentices, school |
| Council and money | votes, taxes, projects (a vote on a new building at the latest after 6, 12 or 24 days, sooner the fuller the chest), upkeep, endowments, liege lord, town charter from 160 inhabitants |
| Society | church, inn, guilds (some secret), feuds, reputation, village court that is harder on repeat offenders (a quarrel that is still open after two fines ends with a few days in the cells to cool off), quarrels that fade or grow, courtship and affairs, leisure, a playground, housing levels from wood and thatch to stone and clay tile |
| Special visitors | jester, philosopher, mathematician and others; an angel and a demon; a higher being at the edge of the forest |
| Reading along | newspaper, chronicle, a report after every season, family trees and life stories |

### Expansions

<table>
<tr>
<td width="50%"><img src="docs/images/home-repair.jpg" alt="House with a ladder"><br><sub>A ladder at the door: a tradesperson works on somebody's home</sub></td>
<td width="50%"><img src="docs/images/allotments.jpg" alt="Eight garden plots with pumpkins and a scarecrow"><br><sub>Allotments shortly before the pumpkins are weighed</sub></td>
</tr>
<tr>
<td width="50%"><img src="docs/images/flea-market.jpg" alt="Stalls, visitors and a tram on the square"><br><sub>Flea market on the square, with the tram passing through</sub></td>
<td width="50%"><img src="docs/images/barber.jpg" alt="Barber's shop with a striped pole"><br><sub>The barber's shop by the river</sub></td>
</tr>
<tr>
<td width="50%"><img src="docs/images/radio-station.jpg" alt="Brick house with a red mast"><br><sub>The radio station and its mast</sub></td>
<td width="50%"><img src="docs/images/motor-car-pond.jpg" alt="Red motor car in the water with ducks"><br><sub>The first motor car. The ducks had the right of way</sub></td>
</tr>
<tr>
<td width="50%"><img src="docs/images/furniture.jpg" alt="House without its roof: bed, table, rocking chair, dresser and a crooked bench"><br><sub>Furniture from the joiner, and one bench the family is proud of</sub></td>
<td width="50%"><img src="docs/images/swimming-hole.jpg" alt="Jetty, striped huts and people in the river"><br><sub>The swimming hole on a summer afternoon</sub></td>
</tr>
<tr>
<td width="50%"><img src="docs/images/ice-stall.jpg" alt="Stall and queue on the square"><br><sub>Ice cream on a hot day, from ice cut in winter</sub></td>
<td width="50%"><img src="docs/images/camp.jpg" alt="Tents, children and a fire in the dusk"><br><sub>The children's camp, second evening</sub></td>
</tr>
<tr>
<td width="50%"><img src="docs/images/dentist.jpg" alt="House with a big tooth above the door"><br><sub>The dentist's practice. Nobody is in a hurry to get in</sub></td>
<td width="50%"><img src="docs/images/flying-machine.jpg" alt="Biplane between church and houses"><br><sub>Once round the church tower</sub></td>
</tr>
</table>

| Expansion | What it adds | Starts when |
|---|---|---|
| **Roads** | dirt → gravel → paved stone; mud after rain on bad roads | the laws "Ditches and camber" and "Paving" are discovered and the council pays |
| **Living forest** | trees fall and grow back, foresters and a tree nursery, sawmill → water saw → gang saw | each step needs its law and a council project |
| **Growing map** | 20 % more land each time, up to 256 × 192 tiles (four times the first size) | 70 % of the usable land is in use, or 90 % is explored and safe |
| **Finds and dangers** | new land may hold farmland, timber, stone, metal, clay, springs, game, scenery; some places hold wolves, robbers, bogs or a haunting that people clear in groups or with the right trade | from the start, on unexplored land |
| **Explorers** | people who map the unknown and lead parties against dangers | 40 inhabitants, one more per 90, at most four |
| **Hamlets and villages** | outlying farms become hamlets with a well, chapel and market | first houses out there from 60 inhabitants; well at 3 houses, chapel at 5 houses and 14 people, market at 8 houses and 25 people |
| **Village life** | elders, dues, specialities, gravel roads between villages, matches, quarrels, separation | a hamlet has become a village |
| **Neighbour towns** | up to three towns with their own prices and memory; treaties, news, marriages, letters | explorers have seen 60 % of the map |
| **Illness** | colds and upset stomachs from the start, never deadly; fever and pestilence, healers, quarantine | serious illness: gate "illness" |
| **Herds** | cattle and sheep with births, slaughter, milk, wool, shepherds | from the start; wolves and murrain: gate "wild" |
| **Horses and travel** | the council buys a pair; foals, a cartwright, wagons; faster carts and ploughs, bigger trading trips; two villagers ride to a neighbour town and bring back goods, ideas or a grudge | day 60, 55 inhabitants, and a treasury of 300 coins plus 2 per head; journeys need a known town |
| **Generations** | masters make heirlooms that pass from hand to hand and remember whose they were; children take over workshops, grow a little like those who raise them and learn their trade; families have a reputation that outlives them | from the start; disputes in court: gate "estates" |
| **Seasons that bite** | firewood is stacked in autumn and burnt in winter, herbs dried, meat smoked; hard frosts and droughts; the council decides who gets wood first and whether to build cisterns | preparing from the start; hard frost and drought: gates "frost" and "drought" |
| **Crime and order** | the watch follows clues; the court can convict the wrong person, who remembers it, and the truth may come out later; poachers; a robber band on the trade road, a posse against it | theft from the start; poaching and robbers: gates "poaching" and "robbers" |
| **Culture and memory** | real events are told at the inn and change with every telling; they become songs and yearly customs; strong characters leave sayings; a memorial for the hero of a great story | first story from day 45, song after 5 tellings, custom after 10, memorial after 14 (council vote) |
| **Homes and ruins** | empty houses are abandoned and fall apart; newcomers and grown-up children claim and repair them; the bigger a building job, the longer it takes | a house has stood empty for 60 days |
| **Church upgrades** | side aisles of stone, then the Great Church with a transept and a high tower, with visible progress | 80 inhabitants and lime mortar; 140 inhabitants and vaulting; a council vote each |
| **Paths and spreading forest** | trodden dirt paths where many people walk; the forest spreads into unused meadows, about three times as fast with a forester | from the start |
| **River life** | a landing stage with up to three fishing boats and a fish stock that can run low, timber rafts from upstream when wood is short, a rope ferry far from the bridges, a trading barge that carries more, is faster and meets no robbers | from 50 inhabitants with the law "Clinker-built boats"; ferry 60, barge 75 and a known neighbour town; rafts with "Timber rafting"; accidents: gate "water" |
| **Foster families and old age** | orphans are taken in by relatives, friends or, if nobody wants to, a family paid by the council; brothers and sisters stay together; the frail are looked after by children, neighbours or paid carers, or are left alone; old masters teach | foster care from the start; care of the old: gate "care" |
| **Orchard** | fruit seeds are gathered at the forest edge from late summer on, found by explorers, or bought from travelling merchants; every seed becomes a tree of its kind (apple, pear, cherry, plum; quince and walnut only from merchants). Grafting makes the trees bear earlier and much more; a mixed orchard loses less to the blight; the fruit is boiled down for winter in jars | 55 inhabitants and four seeds; fruit blight: gate "blight" |
| **Watch room** | a small stone house beside the well with a lantern, a bell and two cells; the watchmen warm up there at night | a paid night watch (the guild), about a week of building |
| **Pottery** | a potter digs clay and turns pots, in which food keeps longer | 60 inhabitants and "The potter's wheel" |
| **Craft quality** | very good craftspeople slowly make a name for themselves; their goods fetch more, and towns send for them by name | from the start; commissions from 60 inhabitants with a known neighbour town |
| **Travelling players** | a stage wagon for three evenings; they play the village's own legends, as a tragedy or a farce, with the hero in the audience | 70 inhabitants, day 90, a legend, not in winter |
| **Monastery** | an order of four with its own day: prayer, garden, copying books, visiting the sick; it asks favours of the council, and shuts its gate if refused too often | 140 inhabitants, day 360, and two council votes: the land, then the building |
| **Time-lapse** | a picture of the map at every change of season, with a slider and what happened | from the start (older worlds: from the update on) |
| **Sound** | river, birds, rain, smithy, mill, bell and inn, louder the closer you look; made in the browser, no audio files | off until you switch it on in the bar |
| **Elder, elections, mayor** | an elder people listen to; later a yearly election with speeches on the square and up to four candidates (farmers, crafts, church, the learned); each makes one promise, and the village remembers whether it was kept; the council leans towards a popular head | elder from the start; elections from 80 inhabitants and day 120; the mayor with the town charter; bought votes and removal from office: gate "intrigue" |
| **Water and cleanliness** | water is fetched every morning and laundry done every week; ditches can fill up and the water goes foul, which spreads illness; the council calls cleaning days; latrines, drains, a washhouse, and a bathhouse with a keeper | carrying water and washing from the start; latrines 55, washhouse 60, drains 80 inhabitants, each with its law; foul water: gate "foul" |
| **Food and drink** | beehives, a brewery, an inn kitchen with a dish of the day, favourite dishes at home on Sundays, a long table on the square after a good harvest | favourite dishes and the long table from the start; bees, hops and the chimney need their laws; inn kitchen 60, brewery 65 inhabitants; sour beer and brawls: gate "brew" |
| **Living wilderness** | deer, boar, hares and foxes in real numbers that depend on forest and meadow; hunting and poaching take animals, empty woods mean empty bags and hungrier wolves; the council can declare a closed season; animals graze and flee on screen | from the start; boar in the fields and foxes in the henhouse: gate "vermin" |
| **The village book** | the history season by season as a page to read, print or save as a PDF, with maps, family trees and life stories; a star marks people you follow; "While you were away" sums up what you missed | from the start (older worlds: from the update on) |
| **Growing up** | children make friends and rivals, dare each other, help at home; they dream of a trade, sometimes against their parents' wish; a feast for everybody who turns fifteen; some leave for a while and come home with a skill, ideas or somebody at their side | from the start; wandering years from day 120 and 60 inhabitants; running away and dares that end badly: gate "youth" |
| **Inside the houses** | click a house and the roof comes off: beds, hearth, table and shelves, and who is in there right now, sleeping, eating or working; furniture shows how well off they are, what they do for a living and which heirlooms they own | from the start |
| **Petitions** (optional) | villagers bring you a question of their own: a quarrel, a dream, an empty purse, a plan; you answer or stay silent, and they remember both. While they are on you can also click an animal and help it: a miracle of food or water, healing and more | **off by default**: switch it on under Settings → Options; grave questions: gate "gravity" |
| **New beginnings** | a new village can lie in a river valley, on the coast, in the hills or in deep forest; settlers, merchants, pilgrims or refugees found it (refugees start with next to nothing); up to five goals to aim for if you like | chosen under Settings → New village; existing villages stay as they are |
| **Town life** | quarters with names of their own and a yearly street feast, eight kinds of specialist shops with their signs, rented rooms, a market day every ten days, strolls in the evening | the town charter; rising rents and unrest: gate "unrest" |
| **War passes by** | refugees ask for a roof; two neighbour towns go to war: soldiers' quarters, dear iron, fewer caravans, a militia, somebody who rides out to talk about peace; no battle ever takes place in the village | refugees: gate "refuge" and a known town; war: gate "war" and two known towns |
| **A day in a life** | open anybody's day: what they did, whom they met, what they hope for and a diary page written at night; "Through their eyes" walks along in first person | from the start |
| **Harbour** | on the coast: a harbour house, a jetty and up to three ships that sail to towns overseas from spring to autumn and come home with goods, coins and wonders; a lighthouse makes the voyages safer | a village on the coast, 70 inhabitants and "Keel and ribs"; the lighthouse after the harbour; shipwrecks and storm surges: gate "sea" |
| **Deep mine** | the ore pit becomes a shaft with a winding tower: more ore, one more miner, now and then a vein of copper or silver; ground water has to be bailed out until a pump engine does it | an ore pit, 75 inhabitants and "Timbered galleries"; the engine needs "The piston pump"; cave-ins and flooding: gate "shaft" |
| **Lending and debt** | neighbours lend each other money and pay it back week by week, or don't; later a guild bank takes savings and lends at interest | loans from the start; the bank with the town charter and "Double-entry books"; bankruptcies and bank runs: gate "ruin" |
| **Printing press** | a printer, pamphlets about discoveries, songs and satire, an almanac that helps the farmers; printed knowledge spreads faster | 100 inhabitants and "Movable type"; rumours in print and forbidden pamphlets: gate "print" |
| **Daughter village** | a group of settlers leaves and founds a village of its own, with letters home and carts in both directions; you can go there and look around | 130 inhabitants, day 600, 12 discoveries, 400 coins in the treasury and a council vote; a hungry first winter: gate "daughter" |
| **Newcomers from afar** | families of three invented peoples settle down, with a language, dishes, feasts and crafts of their own; they learn the language, children faster, and the village picks up words and recipes | 65 inhabitants, day 180 and room to live; suspicion and spite: gate "friction" |
| **A rival town** | the nearest neighbour town competes for fame: contests (tug of war, baking, singing, riddles, a race), craftspeople who are courted, better trade for whoever is ahead | a known neighbour town, 70 inhabitants, day 240; sabotage, tolls and people who leave: gate "rivalry" |
| **Great works** | the cathedral, the stone bridge and the town wall take months to years, one at a time, with a master builder and three stages that have to be paid; a finished cathedral draws pilgrims | the cathedral: 130 inhabitants, "The vault" and the stone church; collapses and rising costs: gate "scaffold" |
| **School of thought** | debates on the square that change minds, a school with a tenet and followers, a small university where young people study for a year | 65 inhabitants and day 150; the university: 110 inhabitants, the schoolhouse and "Counter-proof"; heresy trials: gate "heresy" |
| **Healers and medicine** | sprains and cuts from work, a village doctor, a midwife, a walled herb garden, first operations | small injuries from the start; the doctor needs "Splints", the garden 55 inhabitants; broken bones, inflamed wounds, failed cures and quacks: gate "quacks" |
| **The town after dark** | secret circles that meet by candlelight (cards, verses, stars, an old map), and a night watch whose strength depends on watchmen, lanterns and the wall | 55 inhabitants and day 120; smugglers and burglars: gate "smuggling" |
| **Dogs and cats** | animals with names, a coat and an owner: dogs go along on walks and guard the house, cats keep mice off the stores; they have young, grow old, are mourned, and find a new home when their owner dies; click one to see who it is | from the start; mad dogs and dead sheep: gate "rabid" |
| **Beneath the grass** | somebody hits a wall that nobody built: a dig that uncovers walls, a mosaic, a bell and tablets in a lost script; read over years, they tell one of three stories in five parts | 45 inhabitants and day 60; grave robbers and a curse: gate "curse" |
| **The great fair** | four days every autumn with stalls, jugglers and guests from all known towns, wrestling, a prize for the finest animal and a dance | 70 inhabitants and day 150; pickpockets, false coins and brawls: gate "fair" |
| **Inventors** | a workshop where somebody builds a kite, a music box, spectacles, a fire engine, a town clock and again and again a flying machine; most attempts fail, what works changes daily life | 80 inhabitants and "The spring"; the clock 100 inhabitants; explosions, ruin and fear of machines: gate "invent" |
| **Saints and relics** | people who were loved in life get a shrine, a patronage, a feast day and pilgrims; around the shrine gathers a movement | 90 inhabitants, day 240 and a council vote, three saints at most; false relics and a split in the church: gate "schism" |
| **Water works** | a canal dug step by step from the river to the fields, with footbridges and later a lock for barges; fish pond and mill pond; the canal silts up and has to be cleared | "Fall of water"; the fish pond 70 inhabitants, canal and mill pond 100, the lock 120 and "The lock", the canal a river near the fields; broken banks and quarrels over water: gate "dam" |
| **Cider and cellars** | a press house turns spare fruit into cider, a vineyard bears grapes from its third year; barrels ripen in the cellar, get better with patience, are tapped at feasts and sold to neighbour towns; a harvest festival in autumn | the orchard and 65 inhabitants; the vineyard 80 and "Pruning vines"; sour barrels: gate "cellar" |
| **Post riders** | a post house with a rider: letters and parcels to the neighbour towns and answers that come back, pen friends, news from afar | a known neighbour town and 70 inhabitants; lost bags and opened letters: gate "mail" |
| **Winter life** | snowmen, an ice rink, sledging where there are hills, a three-day winter market with a lit tree and a race on the ice | every winter; the market needs 50 inhabitants; thin ice: gate "ice" |
| **Signs in the sky** | shooting stars every summer, now and then an eclipse at noon, rarely a comet for two weeks; whoever studies the paths of the sky can say when the next one comes | from the start, eclipses and comets after more than a year; panic and false prophets: gate "omens" |
| **Village museum** | exhibits from everything the village has lived through (finds, inventions, champions, the sky), with a keeper, visitors and paying guests; people learn there | 95 inhabitants and at least four things worth showing; theft and forgeries: gate "museum" |
| **Hot springs** | an explorer finds a steaming pool; people bathe there, later in a bath house with guests from other towns, and the sick recover faster | an explorer, day 260 and 12 % of the map explored; the bath house 85 inhabitants and "Lined water stays pure"; a dry spring: gate "spring" |
| **Band and choir** | villagers found a band, rehearse and play at weddings, funerals and feasts; a concert every summer, later in a bandstand; you can hear them when you are near | day 150 and 50 inhabitants; the bandstand 60 inhabitants; theft and quarrels: gate "music" |
| **Dyes and fashion** | a dye house with plants from the meadows; somebody starts a colour, others follow and the clothes you see change | 70 inhabitants and "The mordant"; moths: gate "fashion" |
| **Front gardens** | flowers, vegetables, herbs and pumpkins in front of the houses, a flower show with a prize, later a glasshouse with fresh green in winter | day 170 and 60 inhabitants; the glasshouse 90 inhabitants and "Warmth behind glass"; slugs and scissors: gate "garden" |
| **Hermit and mountain hut** | somebody moves up the mountain and gives advice to people who are sad; later a hut for travellers stands beside it | hills, day 200 and 45 inhabitants; the mountain hut 75 inhabitants; fog and avalanches: gate "mountain" |
| **Riddles** | something odd happens, five people come into question, and every few days there is a clue; you can guess along in the Land tab, the clues always leave exactly one | day 240 and 80 inhabitants; a false suspicion: gate "riddle" |
| **Coffee house** | beans come with the traders; people drink, talk and play a board game with real strengths; a tournament every year | 100 inhabitants and a known neighbour town; debts and a ban: gate "coffee" |
| **Academy** | the council chooses what the village researches next; people work on it, and then comes an experiment that can fail | 90 inhabitants and a schoolhouse; quarrels and made-up results: gate "academy" |
| **Weather house** | a keeper says every evening what tomorrow brings; a bell calls everybody to the harvest before bad weather, and announced frosts and droughts hurt less | 65 inhabitants and "Counter-proof"; wrong forecasts: gate "weather" |
| **Coach line** | every few days villagers travel to a neighbour town and are really away; they come home with a thought or a present, and guests and relatives come along | 85 inhabitants, "Spoked wheels run lighter" and a known neighbour town; robberies: gate "coach" |
| **Alchemist's kitchen** | inks at first; with new laws also spirit for the healers, fireworks for feasts and porcelain that other towns buy | 80 inhabitants and "The potter's wheel"; explosions and gold makers: gate "alchemy" |
| **Painter's studio** | people have their portraits painted and hang them up at home, where you can see them; other pictures show what the chronicle tells | 75 inhabitants; forgeries and scandals: gate "studio" |
| **Engine house** | an engine that burns charcoal drives the mill, then the sawmill, then the mine; with it the seventh era begins | 120 inhabitants and "Steam pushes"; burst boilers and strikes: gate "steam" |
| **Barn raising** | when a new house is ready for its frame, the neighbours come and raise it in a day, with food at a long table afterwards; who helped and who stayed at home is remembered | day 40 and 35 inhabitants; a frame that collapses: gate "raising" |
| **Fire crew** | volunteers drill every other Sunday, form a bucket chain from the well when a house burns and may save it; later they get a station with a hose tower | 50 inhabitants, the station 60; a crew that oversleeps: gate "crew" |
| **Falcon, ferrets and pigeons** | a loft with pigeons that carry messages, then ferrets against the rats, then a falcon that hunts over the meadows | 55 inhabitants; a lost falcon and sick pigeons: gate "birds" |
| **Railway** | track is laid piece by piece from the station to the mine and then to a hamlet; the train carries ore, goods and people, crosses roads and goes over water on a trestle | 150 inhabitants and an engine house; cows and derailments: gate "rail" |
| **Gas light and balloon** | pipes grow through the streets and the lamps burn brighter; with gas to spare a balloon rises on fine days, and those on board see land nobody has walked on | 140 inhabitants and an engine house; leaks and lost balloons: gate "gas" |
| **Theatre** | a troupe writes plays from what the chronicle tells, rehearses for days and performs on three evenings; then come the reviews | town charter and 120 inhabitants; flops and banned plays: gate "theatre" |
| **Mutual fund** | people pay in every week, whoever has more pays more; the fund pays the sick, the old, those left behind and families with small children, sends winter parcels, gets a share of a full village chest and hands out a bonus after a good year | year 4, 60 inhabitants and double-entry books; a run on the fund and holes in the books: gate "fund" |
| **Telegraph** | poles go up along the railway, then telegrams arrive from the neighbour towns: prices before the merchants know them, news of relatives, a game of chess by wire | a railway line that is open and a neighbour town; garbled telegrams and a broken wire: gate "wire" |
| **Photographer** | portraits, families, weddings and good days end up in the village album (Land tab) and on the front page of the newspaper; a picture comforts those who have lost somebody | 50 inhabitants, lenses and the alchemist's kitchen; ghosts and scandals: gate "photo" |
| **Ball club** | seven young people train after work and play against the clubs of the neighbour towns on Sundays from spring to autumn; league table, heroes and a cup | 45 inhabitants, a neighbour town and seven people who can run; brawls and broken legs: gate "ball" |
| **Grand hotel** | guests come by train, look at the sights, spend money and write in the guest book; too many of them tire the village | an open railway, and a theatre or a museum; bed bugs and quarrels: gate "hotel" |
| **Travelling circus** | every summer a tent, wagons, an elephant and a lion stand on a meadow for four days; now and then an artist stays | year 3 and 55 inhabitants; a loose lion, a fallen tent and runaways: gate "circus" |
| **School trips** | the teacher takes the class to the forest, the river, a meadow, the smithy, the mine or the station; they come home with drawings, questions and sometimes a find | 30 inhabitants, a teacher and four children; a child that gets lost: gate "trip" |
| **Beekeeper** | an apiary with hives that give honey, wax for candles and more fruit in an orchard nearby; in early summer swarms leave, and whoever is quick has a hive more | 35 inhabitants; angry swarms: gate "bees" |
| **Night market** | every nine to fourteen days in summer there are paper lanterns over the square, food stalls and stories until ten; two people who like each other like each other more afterwards | 40 inhabitants and day 120; lantern fires: gate "lantern" |
| **Running machines** | an inventor builds one, then the smithy sells them; on good roads their owners are nearly half as fast again, except in winter and storm; once a year there is a race | 60 inhabitants, the inventors' workshop and gravel roads; crashes: gate "bike" |
| **Little zoo** | an old bear and a parrot stay when the circus leaves, later others; a keeper, feeding time at eleven and four, young ones in spring | 80 inhabitants and a visit of the circus; escapes: gate "zoo" |
| **Electric light** | a dynamo in the engine house, arc lamps over the square, then light in the big houses; gas and electricity fight for every street; a festival of lights in winter | 160 inhabitants and gas light; blackouts: gate "power" |
| **Mushroom season** | on damp autumn mornings a group goes into the woods with baskets; good places stay a secret that is whispered to a child or goes to the grave; soup on the square, a prize for the biggest one | 30 inhabitants, autumn; the wrong mushroom: gate "mushroom" |
| **Dairy** | milk becomes wheels that ripen for two months; the cheese has a name of its own, towns order it, and in autumn the best wheel is cut open on the square | 45 inhabitants and two cows; spoiled or stolen cheese: gate "dairy" |
| **Toy maker and puppet stage** | every child gets a toy, drags it along on a string and passes it on; on Sundays puppets make fun of people from the chronicle | 55 inhabitants; somebody is offended: gate "toys" |
| **Telephone** | an exchange with an operator; wires to the important houses first, then to families who can pay; a call saves a walk | 150 inhabitants and the telegraph; listening in and dead lines: gate "phone" |
| **Picture house** | films of village life, shot in a few days and shown for three evenings; the first audience runs from a train; whoever is seen often becomes a star | 170 inhabitants, electric light and a photographer; fire: gate "film" |
| **Electric tram** | rails in the main street, stops, a wire, a car with a bell; people with a long way get on, ride and get off where it suits them | 200 inhabitants, electric light and a long road; collisions: gate "tram" |
| **Home repairs and tradespeople** | people mend their own houses: it holds, holds for a while or makes things worse, and practice helps; or they hire a carpenter, roofer or mason with a price, a name to lose and a waiting list, for a new roof, a stove, big windows, a room or a storey. **A family decides about its own house alone;** the council votes only on loans from the village chest and on buildings that belong to everybody | from the start; roofers from 30, masons from 40 inhabitants; leaking roofs and vanished deposits: gate "repair" |
| **Allotments** | eight small gardens with a scarecrow; pumpkins that grow with care, and a prize for the biggest in autumn | 35 inhabitants; night raids: gate "plot" |
| **Flea market** | every few weeks people sell what was in their attics; some finds once belonged to somebody from the chronicle | 40 inhabitants, not in winter; an heirloom sold by mistake: gate "flea" |
| **Barber** | haircuts one can see, and all the news while waiting | 50 inhabitants; a terrible haircut, preferably before a wedding: gate "barber" |
| **Radio** | news in the morning, music at noon, and before supper a serial for which people hurry home; house after house buys a set | 180 inhabitants and electric light; a false report: gate "radio" |
| **Motor car** | one loud red car that goes out on Sundays with a guest beside the driver; petrol comes in cans from the smithy | 210 inhabitants and gravel roads; it ends up in the pond: gate "car" |
| **Furniture and joiner** | families order a bed, a dresser, a rocking chair, a bench, a cradle or a shelf and pay when it is carried in, or build it themselves, often crooked; one sees it all when the roof is lifted | 40 inhabitants; a chair gives way under a guest: gate "chair" |
| **Swimming hole** | a jetty and striped huts; children learn to swim, adults come after work, and once a summer there is a race to the reeds and back | 45 inhabitants and water, open in summer; a cramp in the river: gate "swim" |
| **Ice house** | blocks are sawn out of the frozen river and packed in straw; food keeps longer, and on hot days there is ice cream on the square | 55 inhabitants and a winter behind them; the ice melts: gate "icehouse" |
| **Children's camp** | four days in tents on a meadow, with knots, badges and stories by the fire; the children really stay there overnight | 60 inhabitants and six children between 7 and 15, in summer; a storm at night: gate "camp" |
| **Dentist** | toothache with a scarf round the head, a great many excuses, relief afterwards, and gold teeth for those who can pay | 90 inhabitants and a village doctor; the wrong tooth: gate "tooth" |
| **Flying machine** | ash wood and bed linen: first a hop, then a field, one day once round the church tower; after that it flies on Sundays, sometimes with a guest | 230 inhabitants, the motor car and the inventors' workshop; it comes down on a roof or in a haystack: gate "plane" |

The **Land** tab in the overview shows all of this at a glance. Hover over a legend to read what really happened.

---

## Gates: when hardships may strike

<p align="center"><img src="docs/images/land-tab.jpg" width="720" alt="The Land tab shows what is going on, what comes next and what each expansion still waits for"><br><sub>The Land tab shows what is going on, what comes next and what each expansion still waits for</sub></p>

A young village needs time to grow, to learn and to become whatever it is going to be. So nothing that can hurt it happens by itself until the village can bear it. Four things are measured every day:

- **Age** of the village in days (a year has 360).
- **People** who live there; guests do not count.
- **Density**: people per 100 tiles of settled land (within 5 tiles of a building, without water and rock). A new village has about 3.3, a busy town of 114 people about 4.5.
- **Discoveries**: true natural laws the village has found.

**All four** must reach the first number of the row, otherwise the hardship cannot happen at all. From there its strength and frequency rise until all four reach the second number. The weakest of the four decides, so a big but young town is spared, and so is an old one that is small, spread out or knows little. If people die or move away, a gate can close again.

| Gate | Holds back | Day | People | Density | Discoveries |
|---|---|---|---|---|---|
| **storm** | storms and the damage they do to works | 90 – 360 | 55 – 110 | 3.4 – 4.8 | 5 – 10 |
| **wild** | wolves, a lost child in the woods, murrain | 120 – 420 | 60 – 120 | 3.5 – 4.8 | 6 – 12 |
| **fire** | house fires | 150 – 540 | 65 – 130 | 3.7 – 5 | 6 – 12 |
| **disaster** | floods and failed harvests | 240 – 720 | 75 – 150 | 3.8 – 5.2 | 8 – 14 |
| **illness** | fever and pestilence | 120 – 600 | 80 – 180 | 3.8 – 5.5 | 7 – 14 |
| **frost** | hard frosts | 360 – 1080 | 60 – 160 | 3.6 – 5.5 | 8 – 14 |
| **drought** | dry summers | 360 – 1080 | 75 – 180 | 3.8 – 5.5 | 8 – 14 |
| **poaching** | poachers; wrong verdicts | 150 – 540 | 70 – 160 | 3.8 – 5.5 | 6 – 12 |
| **robbers** | a robber band on the trade road | 300 – 1080 | 90 – 200 | 4 – 6 | 8 – 14 |
| **banish** | the council votes on banishing people who offend again and again | 120 – 540 | 60 – 140 | 3.5 – 5 | 5 – 10 |
| **estates** | inheritance disputes in court | 120 – 540 | 60 – 140 | 3.5 – 5 | 5 – 10 |
| **water** | boats that overturn, a barge that runs aground | 150 – 540 | 65 – 140 | 3.6 – 5 | 7 – 13 |
| **care** | old people become frail and need somebody; loneliness and neglect | 180 – 720 | 60 – 140 | 3.5 – 5 | 6 – 11 |
| **blight** | fruit blight in the orchard | 360 – 1080 | 70 – 160 | 3.8 – 5.2 | 8 – 14 |
| **intrigue** | bought votes, and a head of the village who is voted out of office | 240 – 900 | 90 – 180 | 4 – 5.5 | 8 – 14 |
| **foul** | ditches fill up and the water goes foul | 240 – 900 | 70 – 160 | 3.8 – 5.4 | 6 – 12 |
| **brew** | beer that goes sour, brawls at the inn | 240 – 900 | 75 – 170 | 3.8 – 5.4 | 7 – 13 |
| **vermin** | boar in the fields, foxes in the henhouse | 180 – 720 | 60 – 150 | 3.6 – 5.2 | 6 – 12 |
| **youth** | children who run away, dares that end badly, a wanderer who never comes back | 180 – 720 | 65 – 140 | 3.6 – 5 | 6 – 12 |
| **gravity** | grave petitions (only while petitions are switched on) | 180 – 720 | 70 – 150 | 3.6 – 5 | 7 – 12 |
| **refuge** | refugees at the edge of the village | 360 – 1080 | 90 – 180 | 4 – 5.5 | 9 – 15 |
| **unrest** | rising rents, quarrels over them, unrest in the streets | 540 – 1440 | 140 – 240 | 4.4 – 6 | 12 – 18 |
| **war** | a war among the neighbour towns | 1080 – 2160 | 150 – 260 | 4.6 – 6.2 | 14 – 20 |
| **sea** | shipwrecks and storm surges at the harbour | 420 – 1200 | 80 – 170 | 3.8 – 5.2 | 9 – 15 |
| **shaft** | cave-ins and flooding in the deep mine | 300 – 960 | 75 – 160 | 3.8 – 5.2 | 8 – 14 |
| **ruin** | bankruptcies and bank runs | 720 – 1620 | 150 – 250 | 4.4 – 6 | 13 – 19 |
| **print** | rumours in print and forbidden pamphlets | 600 – 1500 | 110 – 220 | 4.2 – 5.8 | 15 – 21 |
| **daughter** | a hungry first winter for the daughter village | 900 – 1980 | 140 – 250 | 4.4 – 6 | 12 – 18 |
| **friction** | suspicion and spite towards newcomers | 300 – 960 | 80 – 170 | 3.8 – 5.2 | 8 – 14 |
| **rivalry** | sabotage, tolls and craftspeople who leave for the rival town | 480 – 1320 | 95 – 200 | 4 – 5.6 | 10 – 16 |
| **scaffold** | scaffolds collapse and great works cost more than was said | 420 – 1260 | 90 – 190 | 4 – 5.6 | 11 – 17 |
| **heresy** | thinkers are tried for heresy | 540 – 1440 | 110 – 210 | 4.2 – 5.8 | 12 – 18 |
| **quacks** | broken bones, inflamed wounds, failed cures and quacks | 300 – 1080 | 80 – 180 | 3.8 – 5.4 | 8 – 14 |
| **smuggling** | smugglers and burglars at night | 360 – 1200 | 100 – 200 | 4 – 5.8 | 9 – 15 |
| **rabid** | dogs that bite and dogs that kill sheep | 240 – 840 | 60 – 150 | 3.5 – 5 | 6 – 11 |
| **curse** | grave robbers at the dig and a curse people believe in | 300 – 960 | 65 – 160 | 3.6 – 5.2 | 7 – 13 |
| **fair** | pickpockets, false coins and brawls at the fair | 360 – 1080 | 85 – 180 | 3.8 – 5.4 | 8 – 14 |
| **invent** | explosions, ruined inventors and fear of machines | 480 – 1320 | 95 – 200 | 4 – 5.6 | 11 – 17 |
| **schism** | false relics and a split in the church | 540 – 1440 | 110 – 215 | 4.2 – 5.8 | 12 – 18 |
| **dam** | broken banks, floods and quarrels over water | 480 – 1380 | 110 – 210 | 4 – 5.6 | 11 – 17 |
| **cellar** | barrels that turn to vinegar or burst, and people who drink too much | 360 – 1080 | 80 – 170 | 3.8 – 5.2 | 8 – 14 |
| **mail** | lost mailbags and letters opened by strangers | 360 – 1140 | 85 – 180 | 3.8 – 5.4 | 9 – 15 |
| **ice** | somebody breaks through thin ice | 300 – 900 | 60 – 150 | 3.5 – 5 | 6 – 12 |
| **omens** | panic under a dark sky and false prophets | 420 – 1260 | 85 – 180 | 3.8 – 5.4 | 8 – 14 |
| **museum** | theft and forgeries in the museum | 600 – 1500 | 110 – 210 | 4.2 – 5.6 | 12 – 18 |
| **spring** | the hot spring dries up for a while | 480 – 1380 | 100 – 200 | 4 – 5.6 | 10 – 16 |
| **music** | instruments are stolen and the band falls out | 240 – 900 | 60 – 150 | 3.5 – 5 | 5 – 11 |
| **fashion** | moths in the cloth and quarrels over colours | 360 – 1080 | 80 – 170 | 3.8 – 5.2 | 8 – 14 |
| **garden** | slugs, and somebody who cuts off a rival's flowers | 300 – 960 | 70 – 160 | 3.6 – 5 | 6 – 12 |
| **mountain** | people get lost in the fog, avalanches bury the hut | 360 – 1140 | 70 – 165 | 3.6 – 5.2 | 7 – 13 |
| **riddle** | an innocent person is suspected | 420 – 1200 | 90 – 185 | 3.8 – 5.4 | 8 – 14 |
| **coffee** | debts at the board, and the coffee house is banned | 540 – 1440 | 110 – 210 | 4.2 – 5.6 | 12 – 18 |
| **academy** | scholars fall out, somebody makes up results | 540 – 1500 | 95 – 200 | 4 – 5.6 | 12 – 18 |
| **weather** | a wrong forecast in the harvest | 300 – 1020 | 70 – 160 | 3.6 – 5 | 6 – 12 |
| **coach** | highwaymen and broken axles | 480 – 1320 | 90 – 185 | 3.9 – 5.4 | 10 – 16 |
| **alchemy** | the kitchen blows up, a stranger promises gold | 480 – 1380 | 85 – 180 | 3.9 – 5.4 | 10 – 16 |
| **studio** | forged masters, portraits that are too honest | 420 – 1200 | 80 – 175 | 3.8 – 5.3 | 9 – 15 |
| **steam** | a burst boiler and strikes | 840 – 1800 | 125 – 230 | 4.4 – 5.8 | 18 – 26 |
| **raising** | the frame of a new house collapses | 120 – 540 | 45 – 120 | 2.6 – 4.2 | 2 – 7 |
| **crew** | the fire crew oversleeps, the well is empty | 180 – 720 | 60 – 145 | 3.2 – 4.8 | 4 – 10 |
| **birds** | the falcon does not come back, the pigeons fall ill | 240 – 840 | 65 – 150 | 3.3 – 4.8 | 5 – 11 |
| **rail** | cows on the line, a derailment | 960 – 1980 | 150 – 260 | 4.6 – 6 | 20 – 28 |
| **gas** | a gas leak, a balloon blown away | 900 – 1920 | 140 – 250 | 4.5 – 5.9 | 19 – 27 |
| **theatre** | a flop, a banned play | 600 – 1560 | 120 – 220 | 4.3 – 5.7 | 14 – 20 |
| **fund** | a run on the mutual fund, a hole in the books | 1080 – 1980 | 80 – 180 | 3.8 – 5.3 | 10 – 16 |
| **wire** | garbled telegrams, a broken wire | 960 – 1980 | 150 – 260 | 4.6 – 6 | 20 – 28 |
| **photo** | ghosts and scandals in pictures | 600 – 1500 | 90 – 185 | 3.9 – 5.4 | 11 – 17 |
| **ball** | a brawl at the match, a broken leg | 420 – 1260 | 65 – 155 | 3.5 – 5 | 6 – 12 |
| **hotel** | bed bugs, quarrels with day trippers | 1020 – 2040 | 155 – 265 | 4.6 – 6 | 20 – 28 |
| **circus** | the lion gets out, the tent comes down, somebody runs away with the circus | 720 – 1560 | 70 – 165 | 3.6 – 5.1 | 7 – 13 |
| **trip** | a child is missing after a school trip | 150 – 900 | 42 – 135 | 3 – 4.8 | 3 – 11 |
| **bees** | an angry swarm on the square | 180 – 960 | 45 – 140 | 3.1 – 4.9 | 3 – 11 |
| **lantern** | a paper lantern sets fire to a stall at the night market | 240 – 1020 | 50 – 145 | 3.2 – 4.9 | 4 – 12 |
| **bike** | somebody rides into the market stalls | 600 – 1440 | 75 – 175 | 3.7 – 5.2 | 9 – 16 |
| **zoo** | an animal gets out of the zoo | 780 – 1620 | 90 – 185 | 3.9 – 5.3 | 9 – 16 |
| **power** | no electric light for days | 1140 – 2160 | 165 – 275 | 4.8 – 6.2 | 21 – 29 |
| **mushroom** | somebody picks the wrong mushroom | 180 – 960 | 45 – 140 | 3.1 – 4.9 | 3 – 11 |
| **dairy** | cheese spoils in the cellar or is stolen | 300 – 1080 | 55 – 150 | 3.3 – 5 | 5 – 13 |
| **toys** | the puppets offend somebody | 360 – 1140 | 62 – 155 | 3.4 – 5 | 6 – 13 |
| **phone** | the operator listens in, or a storm silences the lines | 1080 – 2100 | 155 – 265 | 4.7 – 6.1 | 20 – 28 |
| **film** | a film catches fire | 1200 – 2220 | 172 – 282 | 4.9 – 6.3 | 22 – 30 |
| **tram** | the tram hits a cart | 1320 – 2400 | 200 – 310 | 5.2 – 6.6 | 24 – 32 |
| **repair** | a roof leaks after a repair, or a stranger disappears with the deposit | 150 – 720 | 45 – 135 | 3 – 4.7 | 2 – 10 |
| **plot** | somebody helps themselves in the allotments | 240 – 960 | 45 – 140 | 3.1 – 4.9 | 4 – 12 |
| **flea** | an heirloom is sold by mistake | 300 – 1080 | 52 – 148 | 3.2 – 5 | 5 – 13 |
| **barber** | a haircut goes wrong | 330 – 1110 | 58 – 152 | 3.3 – 5 | 6 – 13 |
| **radio** | a false report is on the air, and people run into the street | 1260 – 2280 | 182 – 292 | 5 – 6.4 | 23 – 31 |
| **car** | the motor car ends up in the pond | 1380 – 2460 | 212 – 322 | 5.3 – 6.7 | 25 – 33 |
| **chair** | a chair gives way under a guest | 180 – 780 | 42 – 138 | 3.05 – 4.8 | 3 – 11 |
| **swim** | somebody gets a cramp in the river and is pulled out | 210 – 840 | 48 – 142 | 3.1 – 4.9 | 4 – 12 |
| **icehouse** | most of the ice in the cellar melts | 400 – 1140 | 58 – 150 | 3.2 – 5 | 5 – 13 |
| **camp** | a storm at night takes the tents of the camp | 420 – 1200 | 64 – 156 | 3.3 – 5 | 6 – 14 |
| **tooth** | the wrong tooth is pulled | 540 – 1380 | 94 – 190 | 3.9 – 5.4 | 9 – 18 |
| **plane** | the flying machine comes down on a roof or in a haystack | 1500 – 2640 | 232 – 342 | 5.5 – 6.9 | 26 – 34 |

Extra rules on top:

- **Serious illness** also needs 80 inhabitants and day 120 whatever the gate says, and leaves 150 days between two outbreaks. The more people, the higher the risk.
- **The first winter is always mild and the first summer never dry**, because both gates open on day 360 at the earliest.
- **Failed harvests**: bad-weather years cost at most 3 % while the "disaster" gate is closed.
- **The higher being** cannot flood the village or kill by curse until "disaster" and "fire" are open, and never kills below 40 inhabitants.
- **The assassins' guild** needs 60 inhabitants and day 150.
- **While "poaching" is closed** the watch only accuses somebody when it is all but certain.
- Not gated, because they are part of daily life: old age, hunger, accidents, petty theft, quarrels, colds, the liege lord's levy, and dangers at places people choose to explore.

The Land tab names the hardships that are possible now, which one comes next and what is still missing for it. The numbers live in `GATES` in `server/reife.ts`; `bun tools/maturity-check.ts` fails if this table and the code differ.

### God mode is exempt

The gates only hold back what happens **by itself**. Whoever has the password can trigger any event on the first day, at full force, including a real pestilence in a village of 50. Most hardships have a counterpart that ends them at once:

| Hardship | Ends or makes up for it |
|---|---|
| Failed harvest | Rich harvest |
| Storm | Clear skies |
| Plague | Healing |
| Fire | House rebuilt |
| Flood | Fertile silt |
| Wolves | Good hunt |
| Missing child | Child found |
| Tax collector, liege lord's bailiff | Tax relief, debt remitted |
| Inheritance dispute | Inheritance settled |
| Theft | Honest heart (the thief repents) |
| **Hard frost** | **Thaw** |
| **Drought** | **Rain at last** |
| **Robbers** | **Safe roads** |
| **Boat overturns** | **Shoal of fish** |
| **Fruit blight** | **Fruit year** |
| **Head of the village caught** | **A trusted head** |
| **Foul water** | **Clear spring** |
| **Sour beer** | **Good brew** |
| **Boar in the fields** | **The game returns** |
| **A child runs away** | **Homecoming** |
| **Grave petition** (only while petitions are on) | **Comfort** |
| **Unrest** | **Great market** |
| **War among neighbours** | **Peace** |
| **Shipwreck** | **Rich voyage** |
| **Cave-in** | **Rich vein** |
| **Run on the bank** | **Debts forgiven** |
| **Forbidden pamphlet** | **A chest of books** |
| **Hunger in the daughter village** | **Feast in the daughter village** |
| **Prejudice** | **Table of welcome** |
| **Sabotage** | **Fair play** |
| **Scaffold falls** | **Masterstroke** |
| **Heresy trial** | **Great debate** |
| **Quack** | **Famous doctor** |
| **Break-in** | **Quiet night** |
| **Mad dog** | **Puppies and kittens** |
| **Old curse** | **Golden find** |
| **Cutpurses** | **Fair days** |
| **Explosion** | **Breakthrough** |
| **False relic** | **Saint's day** |
| **Broken bank** | **Full ponds** |
| **Vinegar** | **Grand vintage** |
| **Lost mailbag** | **Good news** |
| **Thin ice** | **Snow day** |
| **False prophet** | **Shooting stars** |
| **Theft in the museum** | **Great exhibition** |
| **Spring dries up** | **Spring gushes** |
| **The band falls out** | **Triumphant concert** |
| **Moths** | **New fashion** |
| **Slugs** | **Year of blossom** |
| **Fog on the mountain** | **Mountain rescue** |
| **False suspicion** | **Riddle solved** |
| **Coffee ban** | **Grandmaster** |
| **Faked results** | **Proof found** |
| **Wrong forecast** | **Perfect forecast** |
| **Highwaymen** | **Noble guest** |
| **Gold maker** | **Grand fireworks** |
| **Scandalous portrait** | **Masterpiece** |
| **Boiler bursts** | **Steam holiday** |
| **A frame collapses** | **Helping hands** |
| **The crew sleeps** | **Heroes of the fire crew** |
| **The falcon is gone** | **Day of the falcon** |
| **Derailment** | **The royal train** |
| **Gas leak** | **Balloon day** |
| **A flop** | **Standing ovation** |
| **Cash box empty** | **A golden year** |
| **Garbled telegram** | **Good news by wire** |
| **A ghost in the picture** | **Picture day** |
| **Brawl at the match** | **The cup** |
| **Bed bugs** | **A famous guest** |
| **The lion is out** | **Grand gala** |
| **Child lost on a trip** | **Great find** |
| **Angry swarm** | **Honey year** |
| **Lantern fire** | **Night of wishes** |
| **Crash into the stalls** | **Record ride** |
| **Zoo escape** | **Birth at the zoo** |
| **Blackout** | **Festival of lights** |
| **Wrong mushroom** | **Mushroom year** |
| **Spoiled cellar** | **Golden wheel** |
| **Offended guest** | **Toy day** |
| **Overheard call** | **Long-distance call** |
| **Film fire** | **Box office hit** |
| **Tram collision** | **Free rides** |
| **Leaking roof** | **Helping hands (homes)** |
| **Night raid** | **Giant pumpkin** |
| **Lost heirloom** | **Attic treasure** |
| **Terrible haircut** | **New fashion (hair)** |
| **False report** | **Golden hour** |
| **Car in the pond** | **Grand tour** |
| **The best chair** | **New furniture** |
| **Rescue in the river** | **Perfect dive** |
| **The ice melts** | **Ice cream for all** |
| **Storm over the camp** | **Campfire night** |
| **The wrong tooth** | **Golden smile** |
| **Crash landing** | **Loop the loop** |

There are more buttons for festivals, strangers, caravans, discoveries, projects, guilds, visitors, the higher being and romance.

---

## How the AI is used

TheCity talks to up to three local model servers. All of them are optional.

| Role | What it does | Our setup | Variable |
|---|---|---|---|
| **Decisions** | Scores a villager's concrete options (e.g. "return the purse" vs. "keep it") from persona, values and situation. Returns probabilities, not text. | Jeff-1.1-Qwen-4B, an open JEV-style decision model, served on `:8013` (`ai/run-jeff.sh`) | `JEV_URL`, `JEV_MODEL` |
| **Dialogues** | Writes conversations between two villagers as JSON (4–8 lines, arguments, agreement, emotions), with the outcome given by the rules. | "dorf-dialog", a Qwen3-4B distilled from the large model, 4-bit GGUF in llama.cpp `llama-server` on `:8016` (`ai/run-dorf.sh`) | `DIALOG_LLM_URL`, `DIALOG_LLM_MODEL` |
| **Writing** | Newspaper, chronicle prose, season reports, the oracle, ideas for special characters; also the fallback for dialogues. | Any OpenAI-compatible chat endpoint (we use a ~26B model in vLLM on `:8000`) | `LLM_URL`, `LLM_MODEL` |

Design rules:

- **Rules decide when the models fail.** If a model is slow or down, the decision falls back to the rules and dialogues fall back to templates. The simulation never waits for a model.
- **Budgets and timeouts** keep the number of calls in check. Above 25× speed no AI dialogues are written.
- **Prompts carry words and numbers**, for example temperament, conscience, friends, enemies and the topic of argument. The nonlinear parts, like the conscience curve, stay in code.
- Optionally every chat request is **captured** with its prompt, answer, tokens and latency (`data/llm-capture.jsonl`). This serves as training data for distillation. `tools/llm-usage.ts` summarises it.

---

## The 3D client

<table>
<tr>
<td width="50%"><img src="docs/images/night-square.jpg" alt="The square after dark"><br><sub>The square after dark</sub></td>
<td width="50%"><img src="docs/images/cows.jpg" alt="Cows in the pasture"><br><sub>Cows in the pasture</sub></td>
</tr>
</table>

The client (`client/`, Three.js) is bundled and served by the server itself. Just open the page.

- An oblique diorama view with soft hills, a river, forest, sun and shadows, a day/night cycle, seasons and weather.
- Individual houses, deterministic from their name and wealth (roof shape, plaster colour, timber, size). Civic buildings have their own style, signs and a village coat of arms. Inaugurations come with garlands and confetti.
- Animated villagers and animals, carts, speech bubbles and emotion markers. Knowledge becomes visible in the world: plough furrows, beehives, glass windows, a windmill…
- **Panels:**
  - person: needs, emotions, relationships, memories, goals
  - house: who is inside and how they feel
  - overview with tabs: history, village order, land, economy, smithy, the scales of souls, the being, guilds, development, treasury
  - chronicle, newspaper and reports
  - the village book: what happened lately, people you follow, the whole history to print
- **Time-lapse** of the map, one picture per season, and the **sound** of the village (off at first).
- **Search** (`/` or `Ctrl+F`) for living, dead and departed villagers.
- **God mode** (password protected): trigger events, change the speed.
- **Game** menu (password protected): save, load, settings (petitions and weather effects, both off by default), and a new village with its landscape, founders and goals.
- **Weather effects** (Settings → Options, for this browser only): rain, snow, hail and strong wind. Off by default, because they cost graphics performance; nothing in the village depends on them.
- Click a house to lift its roof; "Put the roof back" in the panel closes it again.
- Graphics quality: low, medium or high, chosen automatically and adjustable.
- **Performance display** (`F3` or `?perf=1`): frames per second, draw calls, triangles and drawing size. While the quality is automatic, the drawing size follows the speed of your graphics card.
- **Shadows** (Settings → Options, for this browser only): full, limited or off.
- A **loading bar** shows how much is left on the first load.
- Click a building site to see how far it is, what material is missing, how many days are left and who worked there.

### Desktop client (Windows)

`desktop/` holds a small program that shows the same game in a window of its own. It asks Windows for the fast graphics card, is not stopped by the browser's driver blocklist and keeps running smoothly in the background. The picture itself is the same as in a browser with working graphics acceleration.

```bash
desktop/build.sh win32-x64
```

This packs `desktop/dist/TheCity-win32-x64.zip` on Linux, macOS or WSL (it needs curl, unzip and zip). Unpack it on Windows and start `TheCity.exe`; at the first start it asks for the address of your server. The program is not signed, so Windows warns once. `F11` is full screen, `Alt` shows the menu with the server address and the graphics card in use. `win32-arm64` and `linux-x64` work the same way.

**Controls**

| Input | Action |
|---|---|
| Left drag / `W A S D` / arrow keys | pan |
| Right or middle drag, `Shift` + drag | rotate and tilt |
| `Q` / `E` | rotate |
| `R` / `F` | steeper / flatter view |
| Mouse wheel, `+` / `-` | zoom |
| `Home` | reset camera |
| Click | select a person or building |
| `Esc` | close panel |
| `Space` | pause / 1× (password needed) |
| `/`, `Ctrl+F` | search |

URL parameters for fixed views (also used for screenshots): `?cam=x,z,distance,yawDeg&minute=720&season=summer`.

A legacy 2D view is still available at `/2d`. It is read-only, because it cannot send the password.

---

## Installation

Requirements:

- [Bun](https://bun.sh) ≥ 1.4 (runtime, bundler, package manager)
- Linux or macOS; Windows probably works but is untested
- A browser with WebGL2

```bash
git clone https://github.com/greenaar/TheCity.git thecity
cd thecity
bun install
bun run server/main.ts --no-ai
```

Open **http://localhost:8420**. On first start a new village with 50 inhabitants is created in `data/`. The server listens on all interfaces (`0.0.0.0`), so other devices in your network can watch too.

To use god mode and change the speed, create the password file:

```bash
echo 'choose-a-password' > data/god-password.txt
chmod 600 data/god-password.txt
```

The browser asks for it the first time you open god mode.

To keep the server running and restart it after a crash, use `tools/run-server.sh`. `tools/start-tmux.sh` starts it in a tmux session, for example from `@reboot` in cron.

## Docker Compose

Requirements: Docker with Compose v2. No Bun or models needed on the host.

```bash
git clone https://github.com/greenaar/TheCity.git thecity
cd thecity
cp .env.example .env && chmod 600 .env   # optional: ports, language, keys
docker compose up -d --build
```

Open **http://localhost:8420**. This needs no key and no GPU:

- **Decisions** are made by a small model on your CPU. `ollaya` (Rust, ONNX Runtime) serves it inside the stack, and `ollaya-init` downloads it once before the village starts. It needs about 2.5 GB of RAM.
- **Conversations and the newspaper** use sentence templates until you choose a language model. `docker-compose.yml` holds the options, commented out: your own server, a mix, or a remote provider.

**Read [docs/llm-options.md](docs/llm-options.md) before you use a paid model.** Conversations alone were measured at about 7,000 requests and 8 million input tokens a day, also while nobody is watching.

**HTTPS and a login:** a commented-out Caddy service with automatic certificates and basic authentication is included, see [proxy/README.md](proxy/README.md).

The whole state lives in the volume `thecity-data` (`/app/data`): there is no database, `world.json` and the reports are plain files. Inside the container, `localhost` is the container itself; servers on your machine are `http://host.docker.internal:<port>/v1`.

God mode in Docker: write the password into the volume (re-read on every request):

```bash
docker compose exec thecity sh -c "printf '%s' 'choose-a-password' > /app/data/god-password.txt"
```

---

## Running with AI models

The models, their weights and Python environments are **not** in this repository. You need to set them up yourself. Any combination works; the missing parts fall back to rules.

1. **Writing model (recommended first):** any OpenAI-compatible endpoint, e.g. vLLM, llama.cpp `llama-server`, Ollama or LM Studio. The model must write well in the language of your world (English by default).
   ```bash
   export LLM_URL=http://localhost:8000/v1
   export LLM_MODEL=<model name as the server knows it>
   ```
2. **Dialogue model:** another OpenAI-compatible endpoint. If you don't have a distilled model, point it at the writing model or turn it off; dialogues then go to `LLM_URL`.
   ```bash
   export DIALOG_LLM_URL=http://127.0.0.1:8016/v1   # or: off
   ```
3. **Decision model:** a JEV-compatible server (we use Jeff-1.1-Qwen-4B with its `jeff-serve`; see `ai/run-jeff.sh` for our flags). Without it, decisions are made by the writing model or by the rules.
   ```bash
   export JEV_URL=http://127.0.0.1:8013
   ```

Then start the server without `--no-ai`:

```bash
bun run server/main.ts
```

Every minute the log shows which backends answer, the average latency, timeouts and dialogue counts. `GET /health` returns the same as JSON.

Hardware: we develop on an NVIDIA DGX Spark (GB10, 128 GB unified memory), where all three models run side by side. The simulation itself needs very little: one CPU core and a few hundred MB of RAM.

---

## Configuration reference

| Option / variable | Default | Meaning |
|---|---|---|
| `--port N`, `PORT` | `8420` | HTTP and WebSocket port |
| `--data DIR` | `data/` in the repository | data directory: save game, reports, password |
| `--lang en\|de\|pl`, `THECITY_LANG` | `en` | language of a **new** world; ignored for an existing save, which keeps its own (see [Language](#language)) |
| `--no-ai`, `THECITY_AI=0` | AI on | rules and templates only |
| `BIND_ADDR` | `0.0.0.0` | Docker Compose only: address the port listens on; `127.0.0.1` behind a proxy |
| `TRUST_PROXY=1` | off | behind a reverse proxy: take the visitor's IP from `X-Forwarded-For` for the password lockout (only if the server is not reachable directly) |
| `LLM_URL` | `http://localhost:8000/v1` (host); empty (Docker Compose) | writing model (OpenAI API), also dialogues if there is no dialogue model; **explicitly empty = off** |
| `LLM_MODEL` | `gemma-4-26b` (host); empty (Docker Compose) | model name for `LLM_URL` |
| `LLM_API_KEY`, `OPENAI_API_KEY` | — | Bearer key for the writing model; `OPENAI_API_KEY` is the fallback. Put it only in the gitignored `.env` |
| `LLM_REASONING_EFFORT` | empty | sent as `reasoning_effort` to both language models; `none` switches thinking off, e.g. in Ollama |
| `LLM_DEBUG` | `0` | `1` = one log line per request with its tokens, `2` = with the full text |
| `DIALOG_LLM_URL` | `http://127.0.0.1:8016/v1` (host); empty (Docker Compose) | dialogue model; `off` or explicitly empty: dialogues go to `LLM_URL` if set, otherwise templates |
| `DIALOG_LLM_MODEL` | `dorf-dialog` (host); empty (Docker Compose) | model name for dialogues |
| `DIALOG_LLM_API_KEY` | — | Bearer key for the dialogue server, if it wants one |
| `JEV_URL` | `http://127.0.0.1:8013` (host); `http://ollaya:11435` (Docker Compose, unset) | decision model (`POST /v1/systemone`); explicitly empty = off, decisions then go to `LLM_URL` if set |
| `JEV_MODEL` | `Jeff-1.1-Qwen-4B` (host); `laya:multilingual` (Docker Compose) | model name for decisions |
| `JEV_API_KEY`, `OLLAYA_API_KEY` | — | Bearer key for the decision server, if it enforces one (Ollaya: `OLLAYA_API_KEY` on the server) |
| `OLLAYA_PORT`, `OLLAYA_MODEL` | `11435`, fallback for `JEV_MODEL` | host port for the Ollaya service; model pulled by `ollaya-init` (same resolved value as `JEV_MODEL`) |
| `THECITY_ROOT` | script location | repository root for the shell/Python helpers in `ai/` and `tools/` |
| `data/god-password.txt` | missing = locked | password for god mode and speed changes |
| `data/discord.json` | — | `{"channel": "…", "mention": "…"}` for the Discord helper scripts |

Most game balance values live as named constants at the top of the modules, e.g. `GELD` and `KONSUM` in `server/geld.ts`, the tech tree in `server/wissensbaum.ts` and `HOF` in `server/entwicklung.ts`. `docs/` explains them.

---

## Language

TheCity speaks English, German and Polish. Everything a villager says, the chronicle, the newspaper, the reports, the names, the LLM prompts and the whole UI exist in all three languages.

- The language is chosen **once, when a world is created**: `--lang de`, `--lang pl` or `THECITY_LANG=pl` (default `en`). It is stored in `data/world.json` and cannot be changed later; a different `--lang` for an existing save is ignored with a warning. Saves from before multilingual support are German.
- To start a world in another language, use `--fresh` (or a new `--data` directory). In Docker Compose set `THECITY_LANG` in `.env` before the first start, or remove the data volume.
- `GET /health` reports the language of the running world; the server injects it into the page, so the browser needs no setting.
- Code comments and log lines are English only and are never translated.
- Writing, dialogue and decision models should handle the world's language. The prompts are written per language (`server/text/`), and the JSON keys they exchange with the models are the same in all languages.

**Adding a language:** add its code to `LANGS` in `shared/lang.ts`. The compiler then flags every text table (`server/text/*.ts`, `client/text/*.ts`) that has no entry for it. Each table is written as `const en = {...}; const de: typeof en = {...}; export const T = tx({ en, de });`, so a missing key or a function with a different signature is a compile error.

---

## Data, saves and backups

Everything the running village produces lives in `data/` (git-ignored):

- `world.json`: the save game, written regularly and on shutdown (`SIGINT`)
- `reports/`: season reports (older ones: monthly, yearly) and look-backs as Markdown
- `dialogues.jsonl`, `llm-capture.jsonl`: dialogue log and optional prompt capture
- `god-password.txt`, `discord.json`: local secrets and settings

To back up the village, copy `data/world.json` while the server is stopped, or any time (it is written atomically). To start a new village, stop the server and move `world.json` away.

---

## Architecture and code layout

```
server/            simulation and server (Bun, TypeScript)
  main.ts          HTTP + WebSocket server, client bundling, auth, save/load loop
  sim.ts           core simulation: time, agents, needs, schedules, movement
  world.ts         map generation (terrain, river, forest, buildings)
  economy.ts       goods, production chains, stores
  smithy.ts        charcoal, ore, iron, tools
  transport.ts     carts, sites, workplaces
  land.ts          fields, clearing, expansion
  knowledge.ts     invented natural laws, experiments, sceptics vs. tradition
  wissensbaum.ts   tech tree, eras and council projects (data and tuning)
  gesetze.ts       the 90 newer entries of the tree, with what each one also needs
  entwicklung.ts   projects, apprentices, visitors, trade, tax, town rights
  geld.ts          upkeep, liege lord, festivals, consumables
  life.ts          life goals, marriage, children, moving, envy
  wohnen.ts, freizeit.ts, houses.ts   housing levels, leisure, renovations
  drama.ts         fate director, feuds, theft and court, council, new pastor
  gilden.ts        guilds, secret societies
  wesen.ts         the higher being and its altar
  reife.ts         the gates: which hardship a village can already bear
  wachstum.ts, forst.ts   growing map, finds and dangers, explorers; living forest
  weiler.ts, dorf.ts, nachbarn.ts   hamlets, village life, neighbour towns
  krankheit.ts, herde.ts, pferde.ts   illness, herds, horses and journeys
  familie.ts, erben.ts    family tree and life story; heirlooms, trades, family reputation
  recht.ts, leerstand.ts, pfade.ts   quarrels and repeat offenders, abandoned houses, trodden paths
  jahreszeiten.ts, ordnung.ts, sagen.ts   firewood, frost and drought; crime and the watch; legends and customs
  fluss.ts, obst.ts, meister.ts   boats, ferry and barge; orchard; pottery, renown and commissions
  fuersorge.ts, buehne.ts, kloster.ts   foster families and care of the old; travelling players; monastery
  wahl.ts, wasser.ts, kueche.ts   elder, elections and promises; water and bathing; beer, honey and dishes
  wild.ts, buch.ts     animals of the woods; the village book and "while you were away"
  jugend.ts, bitten.ts, anfang.ts   friends, dreams and wandering years; petitions to the player; founding story and goals
  stadtleben.ts, krieg.ts   quarters, shops and rented rooms; refugees and a war that passes by
  alltag.ts, tiere.ts  a day in a life and the diary; miracles for animals
  hafen.ts, schacht.ts   ships, lighthouse and voyages; the deep mine
  kredit.ts, druck.ts, tochter.ts   loans and the guild bank; the printing press; the daughter village
  fremde.ts, rivale.ts, grosswerk.ts   newcomers from afar; the rival town; the great works
  denker.ts, heiler.ts, nacht.ts   debates and the university; injuries, doctor and midwife; the village after dark
  gefaehrten.ts, grabung.ts        dogs and cats; the dig and its tablets
  messe.ts, erfinder.ts            the great fair; the inventors' workshop
  heilige.ts, wasserbau.ts         saints and shrines; canal, lock and ponds
  wache.ts                         the watch room by the well
  keller.ts, post.ts, winter.ts    press house and vineyard; the post rider; snowmen, ice and winter market
  himmel.ts, museum.ts, therme.ts  eclipse, comet and prophets; the museum; the hot spring
  musik.ts, mode.ts, garten.ts     band and choir; dye house and fashion; front gardens and flower show
  eremit.ts, raetsel.ts, kaffee.ts the hermit and the mountain hut; riddles; the coffee house
  akademie.ts, wetterwarte.ts, kutsche.ts   the academy; forecasts; the coach line
  alchemie.ts, maler.ts, maschine.ts        the alchemist's kitchen; portraits; the engine house
  richtfest.ts, feuerwehr.ts, falken.ts     barn raising; the fire crew; falcon, ferrets and pigeons
  eisenbahn.ts, gaslicht.ts, theater.ts     the railway; gas lamps and the balloon; the theatre
  kasse.ts, telegraf.ts, photo.ts           the mutual fund; the telegraph; the photographer
  ballspiel.ts, hotel.ts, zirkus.ts         the ball club; the grand hotel; the circus
  ausflug.ts, imker.ts, nachtmarkt.ts       school trips; the beekeeper; the night market
  rad.ts, zoo.ts, strom.ts                  running machines; the little zoo; electric light
  pilze.ts, kaeserei.ts, spielzeug.ts       mushroom season; the dairy; toy maker and puppet stage
  telefon.ts, kino.ts, tram.ts              telephone; picture house; electric tram (timetable: shared/tram.ts)
  handwerk.ts, lauben.ts, flohmarkt.ts      homes: own repairs, tradespeople, loans; allotments; flea market
  barbier.ts, radio.ts, auto.ts             barber; radio; motor car (where it is: shared/auto.ts)
  tischler.ts, badestelle.ts, eiskeller.ts  furniture and joiner; swimming hole; ice house
  zeltlager.ts, zahn.ts, flieger.ts         children's camp; dentist; flying machine (where it is: shared/flug.ts)
  naechste.ts, einsprachig.ts               "What comes next"; one language per browser program
  chronist.ts                               varied wording of the chronicle, and what quarrels are about
  zeitraffer.ts    a picture of the map per season
  figures.ts, seelen.ts   special characters, angel and demon
  newspaper.ts, monatsbericht.ts, speech.ts   texts, reports, templates
  ai/              brain.ts (what to ask whom, budgets), jev.ts (decision client),
                   llm.ts (chat client + capture), persona.ts (prompt building)
shared/protocol.ts message and data types shared by server and client
client/            Three.js client: main3d.ts, ui3d.ts, panels, three/ (scene, models, effects)
tools/             screenshots, test runs, texture generation, Discord helpers, probes
ai/                start scripts for the local models, distillation pipeline (scripts only)
docs/              design notes per feature
```

**Flow:**
1. The server advances the simulation in fixed steps.
2. It asks the AI layer for decisions and dialogues asynchronously and applies the answers when they arrive, or the rule fallback when they don't.
3. It sends compact state updates to all connected browsers over one WebSocket (`/ws`).

Clients are pure viewers. Only authenticated god-mode messages change the world.

Changes to `server/` need a server restart. Client changes only need a browser reload, because the server bundles the client on start.

---

## Development and tests

```bash
bun run check                                     # TypeScript type check
bun run test                                      # type check, client bundles and all tools/*-check.ts
bun run dev                                       # server with --watch
bun server/main.ts --port 8497 --data /tmp/copy --no-ai   # test server on a copy of the world
bun tools/shot.ts "http://localhost:8420/?cam=40,30,30,20" shot.png   # headless screenshot
bun tools/llm-usage.ts                            # what the LLM is used for (needs capture)
```

- Screenshot and UI tools use Playwright (`bunx playwright install chromium` once).
- **Never test against your live data directory.** Copy `data/` and use `--data` and another port.
- `tools/golden.ts` runs the simulation headless without AI and dumps every message as JSON lines: `THECITY_LANG=en bun tools/golden.ts out.jsonl 40`. `tools/golden-diff.ts` compares two dumps, `tools/lang-scan.ts` lists German text left in an English dump (it should print nothing).
- `tools/*-test.ts` and `tools/*-probe.ts` are small scenario tests and WebSocket probes, e.g. for the password check.
- `tools/gen-*.py` generate the textures through a local ComfyUI with FLUX.2 [klein]. The finished textures are already in `client/assets/tex/`.

---

## Distilling the dialogue model

The dialogue model was distilled from the large writing model's own outputs in the game:

1. Prompt capture in `server/ai/llm.ts` → `data/llm-capture.jsonl`
2. Cleaning and splitting: `ai/distill/scripts/prep.py`
3. LoRA fine-tuning of Qwen3 (1.7B and 4B): `ai/distill/scripts/train.py`
4. Merge, convert to GGUF, quantize (llama.cpp)
5. Evaluation against the teacher: `ai/distill/scripts/eval-dialog.ts` checks valid JSON, speaker turns, the required outcome and line length
6. Serving: `ai/distill/scripts/llama-serve.sh` / `ai/run-dorf.sh`

The full write-up, with numbers, is in `docs/destillation.md`.

---

## Security notes

- The server is meant for a **trusted home network**. It speaks plain HTTP and WebSocket (`ws://`), so the god-mode password can be sniffed on the network. Put HTTPS in front before exposing it to the internet; [proxy/](proxy/README.md) has a ready example with a login.
- The password is compared as a SHA-256 hash in constant time. After repeated failures the IP address is locked out with increasing delays. Input is length-limited and never executed, logged or passed to a model.
- Model servers should listen on `127.0.0.1` only; the scripts in `ai/` do that.

---

## License and credits

### Where this comes from

| Project | By | What it contributed |
|---|---|---|
| [Anselm68/TheCity](https://github.com/Anselm68/TheCity) | **Anselm68** | **The original.** The idea, the simulation, the villagers and their decisions, guilds, council, chronicle and newspaper, the 3D client, the textures, the distilled dialogue model and the design notes in `docs/` |
| [Marx2/TheCity](https://github.com/Marx2/TheCity) | **Marx2** (Marx) | Docker Compose with the CPU decision model (Ollaya), support for remote language models, the multilingual village with English and Polish, romance and affairs, saved games and the game menu, the language model statistics and more speed steps |
| [greenaar/TheCity](https://github.com/greenaar/TheCity) | this fork | Everything in the [changelog](CHANGELOG.md): the growing map, neighbour towns, hardships and their gates, the many expansions |

Their commits are part of this repository's history, under their names. Thank you both: without you there would be no village. If you like the game, give the originals a star too. Problems with this fork belong here, not with them.

### License

The code is released under the **MIT License**, see `LICENSE`. Fonts, textures and third-party models keep their own licenses:

- Fonts: Yrsa and Cantarell, SIL Open Font License (`client/assets/fonts/OFL.txt`)
- Textures (`client/assets/tex/`): generated locally with FLUX.2 [klein] **9B** via ComfyUI (`tools/gen-*.py`). The model is under the FLUX Non-Commercial License; it says outputs are not derivatives and Black Forest Labs claims no ownership of them, but whether outputs may be used commercially is disputed. The textures are therefore not covered by the MIT License. For commercial use, regenerate them with FLUX.2 [klein] 4B (Apache 2.0) by changing `unet_name` in `tools/gen-textures.py`.
- Decision model: Jeff-1.1-Qwen-4B, CC BY-NC 4.0 (non-commercial), not included
- 3D rendering: [three.js](https://threejs.org), MIT
- Inspired by the Stanford "Generative Agents" (Smallville) experiment and by classic settlement-building games
- Built together with [Claude Code](https://claude.com/claude-code)
