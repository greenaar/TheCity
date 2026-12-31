# The 107 newer entries of the knowledge tree

99 true laws and 8 superstitions (`server/gesetze.ts`, texts in `server/text/gesetze.ts`), on top of the 106 older laws.

- **They change no pace.** Gates (`learned` in `server/reife.ts`) and the eras 1 to 7 count only the older laws, so hardships do not come earlier. People find and try out more as long as newer laws are open, so the older ones come only a little later (about 11 % fewer experiments on them in a 50-day comparison).
- **"Also needs"** is the field `when`: nobody thinks about the law before the village has that thing. Once discovered it stays known, even if the building burns down.
- **Softer hardships.** The field `soft` makes the hardships of a gate rarer as long as the law is known.
- **Small numbers.** Levers multiply, so each one is small; much of the value is in the special effects.
- New entries are appended last (known laws are saved by name, but the superstition proved wrong most recently by its position).

The table is written by `tools/laws-table.ts` from the code.

<!-- table: tools/laws-table.ts -->
| Law | Tier | Builds on | Effect | Also needs | id |
|---|---|---|---|---|---|
| **Hedges break the wind** | 2 | Resting fields bear double | Harvest yield +2 % | – | `hecke` |
| **Owls in the barn** | 2 | Airy granaries keep grain | Spoilage of stores −2 % | – | `eulen` |
| **Coppiced willow for baskets** | 2 | Oak bark hardens iron | Foraging +4 % | – | `weiden` |
| **The compost heap** | 3 | Stable dung feeds the field | Harvest yield +2 % | – | `kompost` |
| **Peas and beans feed the soil** | 3 | Turnips before grain: crop rotation | Harvest yield +2 % | – | `huelsen` |
| **Resin and tar keep water out** | 3 | Beech charcoal makes tough iron | Tool wear −2 %; hardships of gate `water` −20 % | – | `harz` |
| **Breed from the best** | 4 | Sheep folded on the field | Milk & wool +4 % | – | `zuchtwahl` |
| **Sour fodder for the winter** | 4 | Clover makes rich milk; A cool cellar keeps food | Milk & wool +3 %; hardships of gate `frost` −10 % | – | `gaerfutter` |
| **Drained wet fields** | 5 | Clay pipes carry water; Three-field farming | Harvest yield +2 %; hardships of gate `disaster` −15 % | – | `draenage` |
| **Hens lay by lamplight** | 5 | Tallow candles burn the night; Breed from the best | Milk & wool +2 % | – | `stalllicht` |
| **Sourdough** | 2 | Airy granaries keep grain | Bakehouse +4 % | – | `sauerteig` |
| **Feather beds** | 3 | Brine sorts the seed | mood +0.003; hardships of gate `frost` −15 % | – | `federbett` |
| **Salting and brining** | 3 | Vinegar keeps what is pickled | Spoilage of stores −3 % | – | `poekeln` |
| **Twice-baked bread** | 3 | Sourdough | Exploration +4 % | – | `zwieback` |
| **Oil from rapeseed** | 4 | Leather grips spare the tools; Turnips before grain: crop rotation | Risk at night −2 % | – | `oelpresse` |
| **Everything in its place** | 4 | The plumb line and square | Work in general +1 % | – | `wandschrank` |
| **The tiled stove** | 5 | The chimney draws off smoke; Ash glaze | Mortality −2 %; hardships of gate `frost` −30 % | – | `kachelofen` |
| **Sealed jars** | 5 | Ash glaze; Boiled water | Spoilage of stores −3 % | – | `einkochen` |
| **Knitting** | 3 | The treadle loom | Weaving +3 % | – | `stricken` |
| **Braced frames** | 4 | Lime mortar binds stone | Building progress +3 % | – | `fachwerk` |
| **Gaps between roofs** | 4 | Lime mortar binds stone | hardships of gate `fire` −25 % | – | `brandgasse` |
| **The lathe** | 4 | The spring; The potter's wheel | Tool wear −2 % | – | `drehbank` |
| **The spinning wheel** | 4 | The treadle loom; Spoked wheels run lighter | Weaving +5 % | – | `spinnrad` |
| **Hooked roof tiles** | 5 | Slow firing for hard bricks | hardships of gate `fire` −20 %; hardships of gate `storm` −15 % | – | `dachziegel` |
| **Hardened steel** | 5 | The blast furnace melts iron | Tool wear −3 % | – | `stahl` |
| **The screw** | 5 | The plumb line and square; The blast furnace melts iron | Building progress +2 % | – | `schraube` |
| **The treadwheel crane** | 6 | Pulleys lift heavy loads; Spoked wheels run lighter | Building progress +4 %; hardships of gate `scaffold` −25 % | – | `tretkran` |
| **Flying buttresses** | 6 | The stone arch bears; Pulleys lift heavy loads | Building progress +1 %; hardships of gate `scaffold` −15 %; cathedral, great church and town wall need 20 % less stone (entwicklung.ts) | – | `strebewerk` |
| **Clean teeth** | 3 | Soap from ash and tallow | Mortality −1 % | – | `zahnpflege` |
| **Willow bark eases fever** | 3 | Dry herbs in the dark | Mortality −1 %; hardships of gate `illness` −10 % | – | `weidenrinde` |
| **Sleep on what you learned** | 3 | Counter-proof | Teaching & school +2 % | – | `schlaf` |
| **Forty days apart** | 4 | Soap from ash and tallow | Mortality −1 %; hardships of gate `illness` −25 % | – | `quarantaene` |
| **The listening tube** | 5 | Splints; Paper from rags | Mortality −1 %; hardships of gate `quacks` −40 % | a doctor | `hoerrohr` |
| **Little creatures in the water** | 6 | Ground glass magnifies; Boiled water | Mortality −2 %; hardships of gate `illness` −15 %; hardships of gate `foul` −30 % | – | `keime` |
| **Blood goes round** | 6 | Clean knife; Ground glass magnifies | Research +2 %; weakens the belief in bloodletting (entwicklung.ts) | – | `blutkreis` |
| **Measuring land by triangles** | 5 | The plumb line and square; Reckoning on lines | Exploration +4 % | – | `landmass` |
| **Lines that meet far away** | 5 | The plumb line and square; Paper from rags | Building progress +1 %; hardships of gate `scaffold` −25 %; pictures turn out better (maler.ts) | – | `perspektive` |
| **Counting births and deaths** | 5 | Double-entry books; Paper from rags | Research +2 % | – | `geburtsbuch` |
| **Chance can be reckoned** | 6 | The ten figures and nought | Trading prices +2 %; hardships of gate `coffee` −40 % | – | `wahrscheinlichkeit` |
| **Everything falls alike** | 6 | Counter-proof; The escapement measures the hours | Research +3 % | – | `fallgesetz` |
| **The pendulum keeps time** | 6 | Everything falls alike | Work in general +1 % | – | `pendel` |
| **Iron runners** | 3 | Iron shoes for the horses | Caravans +2 % | an ice rink | `kufen` |
| **Lavender in the chest** | 3 | Dry herbs in the dark | hardships of gate `fashion` −45 % | the dye house | `mottenkraut` |
| **Ladybirds eat lice** | 3 | The compost heap | hardships of gate `garden` −40 % | five front gardens | `nuetzlinge` |
| **A dog for every task** | 3 | To the wallows before the rain | Hunting +4 %; hardships of gate `wild` −15 % | puppies or kittens | `hundezucht` |
| **The ice house** | 4 | A cool cellar keeps food | Spoilage of stores −2 % | an ice rink | `eiskeller` |
| **Harmony of string lengths** | 4 | Counter-proof | the band learns a third faster (musik.ts) | a band | `harmonie` |
| **The blue vat** | 4 | The mordant | the dye house needs 40 % fewer plants (mode.ts) | the dye house | `waid` |
| **Snow lies in layers** | 4 | Counter-proof | hardships of gate `mountain` −45 % | somebody on the mountain | `schneeschichten` |
| **Mountain air** | 4 | Dry herbs in the dark | Mortality −1 % | the mountain hut | `hoehenluft` |
| **Tracks do not lie** | 4 | Counter-proof | Risk at night −2 %; hardships of gate `riddle` −50 % | a solved riddle | `spuren` |
| **Slow roasting** | 4 | The domed stone oven | a sack of beans lasts 35 % longer (kaffee.ts) | the coffee house | `roesten` |
| **The cork** | 4 | Bracken ash makes clear glass | Trading prices +1 %; hardships of gate `cellar` −40 % | the press house | `korken` |
| **Homing pigeons** | 4 | Counter-proof | hardships of gate `mail` −45 % | the post house | `brieftauben` |
| **Healing water** | 4 | Lined water stays pure; Dry herbs in the dark | Mortality −1 %; the spring heals 40 % more often (therme.ts) | the hot spring | `heilwasser` |
| **Raising spawn** | 4 | Fall of water | Fishing +5 % | the fish pond | `fischbrut` |
| **Deeper means older** | 4 | Counter-proof | digs go 35 % faster (grabung.ts) | the dig | `fundschichten` |
| **Fresh greens at sea** | 4 | Keel and ribs; Dry herbs in the dark | Trading prices +1 %; hardships of gate `sea` −20 % | the harbour | `frischkost` |
| **Notes on lines** | 5 | Harmony of string lengths; Paper from rags | mood +0.002; new players start with part of the band's skill (musik.ts) | a band | `notenschrift` |
| **The colour wheel** | 5 | The mordant; Ground glass magnifies | mood +0.003 | the dye house | `farbkreis` |
| **Bees carry the bloom** | 5 | Bees by the clover | Harvest yield +2 %; Foraging +3 % | five front gardens | `bestaeubung` |
| **Thinking three moves ahead** | 5 | Reckoning on lines | Teaching & school +2 % | a tournament in the coffee house | `zugfolge` |
| **Yeast is alive** | 5 | Hops keep the beer; Ground glass magnifies | Bakehouse +3 %; hardships of gate `brew` −40 % | the press house | `hefe` |
| **Keeping old things whole** | 5 | Lime-washed walls; Paper from rags | Teaching & school +1 %; hardships of gate `museum` −40 % | the museum | `bewahren` |
| **The moon pulls the tide** | 5 | The paths of the sky | Fishing +2 %; hardships of gate `sea` −25 % | the harbour | `gezeiten` |
| **The caged lamp** | 5 | Tallow candles burn the night; Timbered galleries | hardships of gate `shaft` −35 % | the deep mine | `grubenlampe` |
| **Peas inherit** | 6 | Brine sorts the seed; Counter-proof | Harvest yield +2 %; new flower varieties twice as often (garten.ts) | a flower show | `erbgang` |
| **Comets come back** | 6 | The paths of the sky; The quadrant finds the latitude | hardships of gate `omens` −60 % | a comet | `kometenbahn` |
| **Shared risk** | 6 | Written promises instead of coin; Chance can be reckoned | Trading prices +1 %; hardships of gate `ruin` −40 % | the guild bank | `risikokasse` |
| **What the clouds tell** | 3 | Counter-proof | Crop growth +1 %; hardships of gate `storm` −15 %; hardships of gate `weather` −30 %; better forecasts (wetterwarte.ts) | the weather house | `wolkenkunde` |
| **Milestones** | 4 | Paving on a bed of sand | Roads +1 %; hardships of gate `coach` −25 % | the coach station | `meilensteine` |
| **Distilling** | 4 | Boiled water for the sick; The potter's wheel | Mortality −1 %; the alchemist can make spirit (alchemie.ts) | the alchemist's kitchen | `destillieren` |
| **Change one thing at a time** | 5 | Counter-proof | Research +3 %; hardships of gate `academy` −40 %; a failed experiment of the academy costs less work (akademie.ts) | the academy | `versuchsreihe` |
| **Air has weight** | 5 | The piston pump | Crop growth +1 %; hardships of gate `weather` −30 %; better forecasts (wetterwarte.ts) | the weather house | `luftdruck` |
| **Leaf springs** | 5 | The spring; Spoked wheels run lighter | Caravans +2 %; hardships of gate `coach` −30 % | the coach station | `blattfeder` |
| **Powder for the sky** | 5 | Bracken ash makes clear glass; Beech charcoal makes tough iron | mood +0.002; the alchemist can make powder for fireworks (alchemie.ts) | the alchemist's kitchen | `schwarzpulver` |
| **Colours in oil** | 5 | Oil from rapeseed | mood +0.002; pictures turn out better, 15 % faster (maler.ts) | the painter's studio | `oelfarbe` |
| **The lightning rod** | 6 | Air has weight; The blast furnace melts iron | hardships of gate `fire` −25 %; hardships of gate `storm` −10 % | the weather house | `blitzableiter` |
| **Porcelain** | 6 | Ash glaze; Slow firing for hard bricks | Trading prices +3 %; the alchemist can make porcelain (alchemie.ts) | the alchemist's kitchen | `porzellan` |
| **The dark chamber** | 6 | Ground glass magnifies; Lines that meet far away | Research +1 %; pictures turn out better, 15 % faster (maler.ts) | the painter's studio | `dunkelkammer` |
| **Steam pushes** | 6 | The piston pump; Hardened steel | Research +2 %; opens the engine house and era 7 | the inventors' workshop | `dampfdruck` |
| **The governor** | 6 | Steam pushes; The escapement measures the hours | Work in general +2 %; hardships of gate `steam` −50 %; belts pull 5 % more (maschine.ts) | the engine house | `fliehkraftregler` |
| **Spade and basket** | 2 | Resting fields bear double | Fieldwork +2 %; small mounds; with clay, ponds (erdbau.ts) | – | `spaten` |
| **Taking apart without breaking** | 2 | Oak bark hardens iron | Building progress +2 %; hardships of gate `wall` −20 %; empty houses are taken apart, twice as many boards are kept; buildings can move (umbau.ts) | – | `abbau` |
| **Clay holds water** | 2 | Airy granaries keep grain | Spoilage of stores −1 %; hardships of gate `leak` −25 %; garden ponds, with the spade large ones (erdbau.ts) | – | `lehmdicht` |
| **Stakes and cord** | 3 | Spade and basket; Lime mortar binds stone | Building progress +2 %; hardships of gate `boundary` −15 %; level plots, straighter lanes (erdbau.ts, umbau.ts) | – | `pflockschnur` |
| **Woven banks** | 3 | Spade and basket; Fish traps against the current | Fishing +1 %; hardships of gate `leak` −20 %; banks that hold (erdbau.ts) | – | `flechtufer` |
| **Rollers and levers** | 4 | Spoked wheels run lighter; Taking apart without breaking | Building progress +2 %; hardships of gate `stuck` −30 %; a whole house rolls to a new plot (umbau.ts) | – | `rollenhebel` |
| **The coffer dam** | 4 | Clay holds water; Woven banks | Building progress +1 %; hardships of gate `leak` −20 %; the river can be made wider or narrower (erdbau.ts) | – | `fangdamm` |
| **A plan of the town** | 5 | The plumb line and square; Stakes and cord | Roads +1 %; hardships of gate `boundary` −25 %; large buildings replace small ones, streets get a new line (umbau.ts) | – | `stadtplan` |
| **Walls against the hill** | 5 | The stone arch bears; Spade and basket | Building progress +2 %; hardships of gate `wall` −20 %; hills can be flattened or raised (erdbau.ts) | – | `stuetzmauer` |
| **Digging with steam** | 6 | Steam pushes; Walls against the hill | Building progress +2 %; hardships of gate `wrongdig` −25 %; the steam shovel (bagger.ts) | the engine house | `dampfbaggern` |
| **Leaves tell the berries apart** | 2 | Mountain spring water strengthens children | berries, herbs, leaves and rods +30 % | bushes nearby | `beerenkunde` |
| **Cutting back brings fruit** | 3 | Leaves tell the berries apart | hardships of gate `caterpillars` −30 %; bushes bear twice | bushes nearby | `rueckschnitt` |
| **Fight fire with a small fire** | 3 | Resting fields bear double | hardships of gate `grassfire` −40 % | a grass fire | `gegenfeuer` |
| **Sap follows the sun** | 3 | Mountain spring water strengthens children | maple sap +100 % | maple syrup | `ahornsaft` |
| **The moon calls the tide** | 3 | Mountain spring water strengthens children | hardships of gate `springtide` −40 %; spring tides are expected | a beach by the sea | `mondflut` |
| **Rough shells hold pearls** | 3 | Mountain spring water strengthens children | pearls +60 % | pearl divers | `perlmuschel` |
| **Thaw lets stones fall** | 3 | Oak bark hardens iron | Roads +1 %; hardships of gate `rockfall` −40 % | a rockfall | `steinschlag` |
| **Pure sand makes clear glass** | 3 | Oak bark hardens iron | Glassworks +15 % | a desert nearby | `wuestenglas` |
| **The lake in the distance is sky** | 3 | Mountain spring water strengthens children | Roads +1 %; hardships of gate `sandstorm` −30 % | a desert nearby | `luftspiegel` |
| **The hump is a larder** | 3 | Resting fields bear double | Caravans +5 %; hardships of gate `camels` −30 %; caravans with camels come 15 % sooner | a caravan with camels | `hoecker` |
| **Many kinds hold each other up** | 3 | Resting fields bear double | Harvest yield +2 %; hardships of gate `poacher` −30 % | a botanical garden | `artenvielfalt` |
| **Spices keep the meat** | 3 | Oak bark hardens iron | Spoilage of stores −4 % | spices from a caravan | `gewuerz` |
| **Noon comes later in the west** | 5 | Oil from rapeseed; Paper from rags | Trading prices +2 %; hardships of gate `stuck_train` −30 % | the regional express | `ortszeit` |

### Superstitions

Wrong, and tests show it; until then people believe them.

| Belief | Builds on | Also needs | id |
|---|---|---|---|
| **Loud wrong notes scare wolves** | Counter-proof | a band | `katzenmusik` |
| **Salt under the full moon** | The compost heap | five front gardens | `schneckenkreis` |
| **A hair from the hermit's beard** | Dry herbs in the dark | somebody on the mountain | `bergbart` |
| **Coffee grounds show the future** | The domed stone oven | the coffee house | `kaffeesatz` |
| **Cover the mirrors in a storm** | Bracken ash makes clear glass | – | `spiegelsturm` |
| **Seven of everything** | Reckoning on lines | – | `glueckszahl` |
| **Lead can be cooked into gold** | Boiled water for the sick; Paper from rags | the alchemist's kitchen | `goldkoch` |
| **A portrait steals a year** | Oil from rapeseed; Paper from rags | the painter's studio | `seelenbild` |
