[← TheCity](../README.md) · [All documents](README.md) · [Deutsch](de/architecture.md)

# Architecture

One Bun process simulates the village, asks the models and serves the browser client. There is no database and no separate build.

## Flow

1. The server advances the simulation in fixed steps.
2. It asks the AI layer for decisions and dialogues asynchronously and applies the answers when they arrive, or the rule fallback when they don't.
3. It sends compact state updates to all connected browsers over one WebSocket (`/ws`).

Clients are pure viewers. Only authenticated god-mode messages change the world.

Changes to `server/` need a server restart. Client changes only need a browser reload, because the server bundles the client on start.

## Files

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
  gesetze.ts       the 113 newer entries of the tree, with what each one also needs
  entwicklung.ts   projects, apprentices, visitors, trade, tax, town rights
  geld.ts          upkeep, liege lord, festivals, consumables
  life.ts          life goals, marriage, children, moving, envy
  wohnen.ts, freizeit.ts, houses.ts   housing levels, leisure, renovations
  drama.ts         fate director, feuds, theft and court, council, new pastor
  gilden.ts        guilds, secret societies
  wesen.ts         the higher being and its altar
  reife.ts         the gates: which hardship a village can already bear
  ausdehnung.ts, straucher.ts   everything moves when the map grows north and west; bushes
  wueste.ts, rast.ts      oasis, buried city, sandstorms; caravanserai, camels, far trade
  hausbuch.ts             building book: age, use, goods and achievements of the shared buildings
  natur.ts, verbund.ts    map-maker, nature reserve, botanical garden; tea house, relay race, regional express
  kueste.ts, gebirge.ts   tides, pearls, whales; eagles, ice cave, aqueduct, falling rocks
  weite.ts, tiefwald.ts   windmill, wild horses, shepherd's wagon, grass fires; baskets, syrup, truffles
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
  baumhaus.ts, kuerbisnacht.ts              tree house; pumpkin night
  leihbuch.ts, konditorei.ts                lending library; pastry shop
  stadtpark.ts, riesenrad.ts                town park; Ferris wheel
  wunsch.ts                                 what people wish for, and what the council builds next
  gelaende.ts, zaun.ts                      rock, stones and slopes; fences and their gates
  stege.ts                                  stepping stones, footbridges, steps, terraces, tunnels
  waschtag.ts, drachentag.ts, feger.ts      wash day; kite day; chimney sweep
  sternwarte.ts, kaufhaus.ts, signalturm.ts   observatory; department store; signal tower
  flaschenpost.ts, flossrennen.ts, kinderstube.ts   message in a bottle; raft race; day nursery
  irrgarten.ts, bildhauer.ts, wasserturm.ts   hedge maze; sculptor and fountain; water tower and taps
  plaene.ts   plans: small decision trees, written by hand or by the model
  gespraech.ts   whole conversations and reasons for visits without AI
  storchennest.ts, seifenkiste.ts, fundbuero.ts   stork nest; soapbox race; lost property office
  zeitkapsel.ts, schokofabrik.ts, seilbahn.ts   time capsule; chocolate factory; cable car
  backofen.ts, angeln.ts, uhrmacher.ts   village oven; raft on a rope and fishing contest; clock tower
  abend.ts, biber.ts, seife.ts               evening classes; beavers; soap maker
  salz.ts, papier.ts, glocke.ts             salt works; paper mill; bell foundry
  palmenhaus.ts, redaktion.ts, raddampfer.ts   palm house; newspaper office; paddle steamer
  vogelscheuche.ts, eiswagen.ts, tierarzt.ts   scarecrow contest; ice cream cart; vet
  detektei.ts, skihuette.ts, rohrpost.ts   detective; ski hill; tube mail
  umbau.ts, erdbau.ts   buildings and streets that move, houses on rollers; ponds, banks, hills
  altbauhof.ts, entenrennen.ts, vermesser.ts   salvage yard; duck race; surveyor
  hangbuehne.ts, bagger.ts   hillside stage; steam shovel
  muehlgraben.ts the water under the mill wheels
  buendel.ts     how the program for the browser is split into parts
  naechste.ts, einsprachig.ts               "What comes next"; one language per browser program
  chronist.ts                               varied wording of the chronicle, and what quarrels are about
  zeitraffer.ts    a picture of the map per season
  figures.ts, seelen.ts   special characters, angel and demon
  newspaper.ts, monatsbericht.ts, speech.ts   texts, reports, templates
  ai/              brain.ts (what to ask whom, budgets), jev.ts (decision client),
                   llm.ts (chat client + capture), persona.ts (prompt building)
shared/protocol.ts message and data types shared by server and client
shared/karte.ts    only what has changed on the map goes to the browsers that are open
client/            Three.js client: main3d.ts, ui3d.ts, panels, three/ (scene, models, effects)
tools/             screenshots, test runs, texture generation, Discord helpers, probes
ai/                start scripts for the local models, distillation pipeline (scripts only)
docs/              design notes per feature
```
