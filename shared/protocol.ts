// TheCity — shared protocol between the simulation server and the graphical client.
// Coordinates are in TILES (floats allowed for agents). Tile (0,0) is top-left; x → east, y → south.
// The server is authoritative; the client only renders and sends user commands.

import type { Landscape, Start, StartGoal, Story } from "./landscape.ts"; // [Beginnings]
import type { MapPatch } from "./karte.ts"; // [Small updates]
import type { Lang } from "./lang.ts"; // type-only: server/config.ts imports this file before the language is known

export const PORT = 8420;
export const WS_PATH = "/ws";
/** [Performance] address for clients that understand slim ticks (shared/takt.ts) and small map updates (shared/karte.ts); slim=1: tabs from before that */
export const WS_SLIM = "/ws?slim=2";

/** Real-time scale at speed 1: one village year = one real week. */
export const REAL_SECONDS_PER_VILLAGE_YEAR = 7 * 24 * 3600;
export const DAYS_PER_YEAR = 360; // 4 seasons × 90 days
export const MINUTES_PER_DAY = 1440;
/** ≈ 1.17 real seconds per village minute at speed 1. */
export const REAL_SECONDS_PER_VILLAGE_MINUTE =
  REAL_SECONDS_PER_VILLAGE_YEAR / (DAYS_PER_YEAR * MINUTES_PER_DAY);
/** Server broadcasts a 'tick' this many times per real second. */
export const TICKS_PER_SECOND = 5;

// ---------- Map ----------
export type Terrain =
  | "grass" | "meadow" | "forest" | "water" | "sand" | "rock" | "field" | "road" | "plaza";

export interface WorldMap {
  width: number;   // tiles
  height: number;  // tiles
  /** row-major, length width*height */
  terrain: Terrain[];
  /** row-major, 0..1 elevation (for shading/hills) */
  elevation: number[];
  /** decorative objects; trees are also obstacles for buildings, not for walking */
  props: Prop[];
  /** [Land] explored tiles: base64 bitmask, row-major, bit (i & 7) of byte (i >> 3); absent = everything known */
  known?: string;
  /** [Growth] where the first tile of the first map lies now: the map grows on all sides */ ox?: number; oy?: number;
  /** [Landscapes] shared/landscape.ts packZones; absent = the whole map is `land` */ zones?: number[];
  /** [Beginnings] landscape the map was made with (absent = river valley) */
  land?: Landscape;
  /** [Village life] tiles of the gravelled roads to the villages (row-major numbers) */
  gravel?: number[];
  /** [River] rope ferry: row, first and last water tile */ ferry?: { y: number; x0: number; x1: number };
  /** [Paths] trodden paths through the grass: tile number * 4 + stage (1 faint, 2 clear, 3 bare) */
  trodden?: number[];
  /** [Leisure] centre tile of the children's playground (5 × 3 tiles of bare earth) */
  play?: { x: number; y: number };
  /** [Beneath] [Saints] [Water works] ground without trees and decoration: x, y, w, h */
  keep?: [number, number, number, number][];
  /** [Fences] server/zaun.ts */ fences?: FenceMap;
  /** [Mill race] server/muehlgraben.ts: from the wheel of building `b` to the water and back; the last tile of each is the water it reaches */
  races?: { b: string; in: number[]; out: number[] }[];
  /** [Crossings] server/stege.ts: tile * 4 + kind (1 stepping stones, 2 footbridge); tile * 2 + direction (0 = the slope runs along x); terraced fields; tunnels from end to end */
  cross?: number[]; steps?: number[]; terraces?: number[]; tunnels?: { tiles: number[]; open?: true; rail?: true }[];
}
/** [Fences] `edges`: (tile number * 2 + side) * 4 + style, side 0 = northern edge of the tile, 1 = western; style 0 rails, 1 dry stone wall, 2 pickets, 3 wattle.
 *  gardens and pastures: id of the building, x, y, w, h (gardens also the style) */
export interface FenceMap { gardens: [id: string, x: number, y: number, w: number, h: number, style: number][]; pastures: [id: string, x: number, y: number, w: number, h: number][]; edges: number[] }

export interface Prop {
  kind: "tree_oak" | "tree_pine" | "bush" | "stone" | "flowers" | "wheat" | "stump";
  x: number; // tile, may be fractional
  y: number;
  /** 0..1 growth/variation, client chooses visual variant */
  v: number;
  /** [Forest] young tree: growth 0..1 (absent = grown) */
  g?: number;
  /** [Forest] seedling on new ground: its tile does not count as forest for the woodcutters until it is grown */
  wild?: true;
}

export type BuildingKind =
  | "house" | "church" | "tavern" | "market" | "farm" | "mill"
  | "bakery" | "smithy" | "woodcutter" | "well" | "school" | "graveyard"
  // [Transport] work sites of the production chain as real buildings (server/transport.ts): pit house, charcoal kiln, smelting furnace
  | "mine" | "kiln" | "smelter"
  // [Economy] workshops the village council decides to build (server/economy.ts): brickworks, lime kiln, glassworks
  | "brickworks" | "limekiln" | "glassworks"
  // [Housing] a new house under construction (server/wohnen.ts); becomes "house" when finished
  | "baustelle"
  // [Being] altar of the higher being (server/wesen.ts): stone pile → shrine → altar → temple, or a ruin
  | "altar"
  // [Guilds] tower of the "Kollegium im Nebel" (the college in the mist) (server/gilden.ts)
  | "kollegium"
  // [Development] major projects of the village council (server/entwicklung.ts)
  | "schulhaus" | "kornhaus" | "gerberei" | "wassermuehle" | "badehaus" | "steinbruecke" | "buecherei" | "spital" | "rathaus"
  | "saegewerk" | "forsthaus" // [Forest]
  | "kapelle" // [Villages] chapel of a hamlet
  | "anleger" // [River] boathouse with a landing stage
  | "obstgarten" | "toepferei" // [Craft]
  | "kloster" // [Monastery]
  | "waschhaus" | "brauhaus" // [Water] [Table]
  | "hafen" | "leuchtturm" // [Harbour]
  | "bankhaus" | "druckerei" // [Lending] [Printing]
  | "dom" | "hochschule" | "kraeutergarten" // [Great works] [School of thought] [Medicine]
  | "musikpavillon" | "faerberei" | "glashaus" | "klause" | "berghuette" | "kaffeehaus" | "akademie" | "wetterwarte" | "kutschstation" | "alchemie" | "malstube" | "maschinenhaus" | "spritzenhaus" | "taubenhaus" | "bahnhof" | "gaswerk" | "theater" | "kassenhaus" | "telegrafenamt" | "fotoatelier" | "sportplatz" | "hotel" | "imkerei" | "zoo" | "kaeserei" | "seifensiederei" | "saline" | "papiermuehle" | "glockengiesserei" | "spielzeug" | "fernsprechamt" | "kino" | "remise" | "kleingarten" | "barbierstube" | "sendehaus" | "garage" | "tischlerei" | "badestelle" | "eiskeller" | "zahnstube" | "flugfeld" | "konditorei" | "stadtpark" | "riesenrad" | "seilbahn" | "backofen" | "uhrturm" | "palmenhaus" | "redaktion" | "dampfersteg" | "tierarztpraxis" | "detektei" | "skihuette" | "teehaus" | "botanik" | "karawanserei" | "windmuehle" | "korbmacherei" | "altbauhof" | "vermessung" | "hangbuehne" | "baggerhalle" | "rohrpost" | "schokofabrik" | "fundbuero" | "wasserturm" | "springbrunnen" | "irrgarten" | "kinderstube" | "signalturm" | "kaufhaus" | "sternwarte" // [Band] [Fashion] [Gardens] [Hermit] [Coffee]
  | "kelterei" | "weinberg" | "posthaus" | "museum" | "therme" // [Cellars] [Post] [Museum] [Hot springs]
  | "erfinderhaus" | "fischteich" | "muehlteich" // [Inventors] [Water works]
  | "wachstube"; // [Watch room]

export interface Building {
  id: string;
  kind: BuildingKind;
  name: string;           // e.g. "Berger House", "St. Wendel's Church"
  x: number; y: number;   // top-left tile of footprint
  w: number; h: number;   // footprint in tiles
  door: { x: number; y: number }; // walkable tile in front of entrance
  residents?: string[];   // agent ids living here (houses)
  /** [Houses] individual look + renovation state of a house (server/houses.ts); absent = default */
  look?: HouseLook;
  // [Housing] housing tiers and construction (server/wohnen.ts)
  /** 1 hut, 2 timber-frame house, 3 burgher house, 4 town house */
  stufe?: 1 | 2 | 3 | 4;
  /** places (residents beyond = overcrowded) */
  capacity?: number;
  /** supply needs of the current tier (stufe) that are missing (world language) */
  unmet?: string[];
  /** supply needs still missing for the next tier (stufe) (world language) */
  nextNeeds?: string[];
  /** 0..1 construction progress (new building "baustelle" or a house being extended/renovated) */
  construction?: number;
  /** [Rebuilding] old walls that are being taken down; `construction` goes back to 0 */
  down?: true;
  /** [Moving day] this house is on its way to the plot where it already belongs; middle of the house now */
  roll?: [number, number];
  /** [Abandoned] nobody has lived here for a long time: broken shutters, weeds, free to be claimed; absolute day since when */
  abandoned?: number;
  /** [Building time] 0..1 progress of an improvement while the building stays in use (church, sawmill, council buildings) */
  umbau?: number;
  /** [Forest] stage of a council building that is improved over time (absent = 1) */
  ausbau?: 2 | 3;
  /** [Building time] council buildings and the watch room under construction: days left at the pace so far, people who worked there within the last day, material still missing */
  site?: { days?: number; hands: number; miss?: string };
  /** construction site details for the building panel */
  wohnen?: WohnSiteView;
  /** [Craft] the trees of the orchard, one letter each: a apple, b pear, k cherry, p plum, q quince, w walnut */ obst?: string;
  /** [Herds] animals of a farm, young ones included */ herd?: { cows: number; sheep: number; horses?: number };
  /** [Being] look of the altar (kind "altar"): tier 1 stone pile, 2 shrine, 3 altar, 4 temple; ruin after the being vanished */
  altar?: { stufe: 1 | 2 | 3 | 4; ruine?: boolean };
}

/** [Building book] GET /building?id=…: what a shared building has to tell (server/hausbuch.ts), in the language of the village */
export interface BuildingStory {
  /** [label, value] */ facts: [string, string][];
  /** people a day (today, on average), hours a day with somebody there, everybody so far, the last days, busiest hour, most people at once; from = the book begins later than the building */
  use: { today: number; avg: number; hours: number; total: number; days: number[]; busy?: number; peak?: number; peakDay?: string; from?: string };
  regulars: { id: string; name: string; n: number }[];
  /** have = in stock, made = so far, day = yesterday (village as a whole) */
  goods: { name: string; have: number; made?: number; day?: number }[];
  feats: [string, string][];
  told: { when: string; text: string }[];
  words: { history: string; use: string; today: string; avg: string; hours: string; total: string; busy: string; peak: string; from: string; regulars: string; goods: string; have: string; made: string; day: string; feats: string; told: string; chart: string };
}

/** [Housing] construction site shown in the building panel */
export interface WohnSiteView {
  art: "neubau" | "ausbau" | "renovierung";
  ziel: 1 | 2 | 3 | 4;
  zielName: string;
  name: string;
  mat: { good: string; need: number; got: number }[];
  wait?: string;
  payer: "familie" | "dorfrat";
  family: number;
  builders: number;
}

/** [Housing]/[Leisure] village summary for the dashboard and the 3D scene */
export interface WohnenView {
  capacity: number; residents: number; lodgers: number; crowded: number;
  stufen: number[]; waiting: number;
  sites: { name: string; art: string; progress: number; wait?: string }[];
}
export interface FreizeitView {
  /** average boredom 0..1 */
  boredom: number;
  /** active leisure gatherings (client draws props: skittles, music, …) */
  gatherings: { kind: string; label: string; x: number; y: number; n: number }[];
}

// ---------- Agents ----------
export type Emotion =
  | "calm" | "joy" | "sadness" | "anger" | "fear" | "curious" | "love" | "grief" | "shame";

export type Activity =
  | "sleeping" | "walking" | "working" | "eating" | "praying" | "drinking"
  | "talking" | "trading" | "exploring" | "learning" | "idle" | "mourning";

export type Job =
  | "farmer" | "woodcutter" | "miller" | "baker" | "smith" | "priest" | "innkeeper"
  | "merchant" | "teacher" | "scholar" | "child" | "elder"
  // [Life] new trades (server/life.ts)
  | "healer" | "hunter" | "weaver" | "watchman"
  // [Figures] special figures (server/figures.ts)
  | "juggler" | "philosopher" | "mathematician" | "mystic"
  // [Smithy] production chain (server/smithy.ts): charcoal burner, miner
  | "charcoaler" | "miner"
  // [Angel/Demon] Raffael (pilgrim) and Bartimäus (peddler), server/seelen.ts
  | "pilgrim" | "peddler"
  // [Economy] server/economy.ts: carpenter (wood → planks), brick maker, lime burner, glassmaker
  | "carpenter" | "brickmaker" | "limeburner" | "glassmaker"
  // [Development] tanner in the tannery (server/entwicklung.ts)
  | "tanner"
  // [Forest] replants what the woodcutters fell (server/forst.ts)
  | "forester"
  // [Explorer] scouts unknown land and leads people against its dangers (server/land.ts)
  | "explorer"
  // [Herds] leads the sheep to pasture (server/herde.ts)
  | "shepherd"
  // [Craft] pots and jars (server/meister.ts); [Monastery] monks and nuns (server/kloster.ts)
  | "potter" | "monk"
  // [Table] beer (server/kueche.ts); [Water] keeper of the bathhouse (server/wasser.ts)
  | "brewer" | "bather";

export interface Temperament {
  curiosity: number;     // 0..1
  anxiety: number;
  sociability: number;
  stubbornness: number;
}

/** Sent once per agent (init / agentAdded). Rarely changes. */
/** [Search] a villager who died: shown in the search with year and cause */
export interface DeadInfo { id: string; name: string; sex: "f" | "m"; job: Job; birthYear: number; deathYear: number; age: number; cause: string }

export interface AgentInfo {
  id: string;
  name: string;
  sex: "f" | "m";
  birthYear: number;
  job: Job;
  homeId: string;
  parents: string[];
  temperament: Temperament;
  /** 0..1 base strength of the conscience */
  conscience: number;
  /** visual identity, CSS colors */
  look: { skin: string; hair: string; shirt: string; pants: string; hat?: string; /** [Barber] 1–6 a haircut, 9 one that went wrong */ cut?: number; /** [Dentist] a scarf round the head */ ache?: true; /** [Soap maker] green all over, for some days */ green?: true; /** [Pumpkin night] 1–4 a costume for one evening */ mask?: number };
}

export interface Needs {
  hunger: number;    // 0 = satisfied, 1 = starving
  energy: number;    // 1 = rested, 0 = exhausted
  social: number;    // 0 = satisfied, 1 = lonely
  curiosity: number; // 0 = satisfied, 1 = bored
  faith: number;     // 0 = at peace, 1 = moral unrest (wants church / counsel)
  /** [Leisure] boredom 0..1 (monotony; leisure with variety lowers it) */
  boredom?: number;
}

/** Sent every tick for every living agent. Keep it small. */
export interface AgentState {
  id: string;
  x: number; y: number;          // tile coords (float); agent stands at the point
  facing: "n" | "e" | "s" | "w";
  moving: boolean;
  activity: Activity;
  /** felt emotion */
  emotion: Emotion;
  /** shown emotion (may differ: pretending) */
  shown: Emotion;
  intensity: number;             // 0..1
  needs: Needs;
  mood: number;                  // -1..1
  /** agent is inside this building (client may hide it or draw at door) */
  inside?: string;
  carrying?: "wheat" | "flour" | "bread" | "wood" | "tools" | "herbs" | "coins" | "ore" | "charcoal"; // [Smithy] ore, charcoal
  /** current utterance, shown as speech bubble */
  say?: { text: string; to?: string };
  /** short description of current intention in the world language, e.g. "goes to church, seeks counsel" */
  intent: string;
}

// ---------- Time, stats, chronicle ----------
export type Season = "spring" | "summer" | "autumn" | "winter";

export interface WorldTime {
  year: number;
  day: number;          // 1..DAYS_PER_YEAR
  minute: number;       // 0..1439 minute of day
  season: Season;
  speed: number;        // current multiplier (0 = paused)
  /** [Night fast-forward] effective speed while the quiet night is fast-forwarded (absent = normal) */
  fast?: number;
}

export interface Stats {
  population: number;
  avgMood: number;        // -1..1
  avgFaith: number;       // 0..1 unrest
  food: number;           // stored food units, village total
  wealth: number;         // coins total
  /** 0..1, 1 = very diverse opinions/values, falling = homogenisation */
  diversity: number;
  births: number;
  deaths: number;
  knowledge: number;      // count of true natural laws some living villager is convinced of
  /** distinct ideas currently only suspected (0.2 < conf, nobody convinced yet) */
  hypotheses?: number;
  /** false ideas that at least 2 living villagers are convinced of */
  superstitions?: number;
  /** drama (server/drama.ts): village rules, treasury, fate (Schicksal) state, visible damage */
  village?: VillageView;
  // [Knowledge & Chronicle] spread of knowledge vs. superstition and the two camps
  /** 0..1 average share of villagers (12+) convinced of a TRUE law */
  truthSpread?: number;
  /** 0..1 average share of villagers (12+) convinced of a FALSE idea */
  superstitionSpread?: number;
  /** number of sceptics / defenders of the old lore */
  skeptiker?: number;
  hueter?: number;
  /** [Land] exploration, places, fields and the food economy (server/land.ts) */
  land?: LandView;
  /** [Villages] hamlets and villages around the main one */ weiler?: VillageOut[];
  /** [River] */ river?: RiverView; /** [Care] */ care?: CareView; /** [Craft] */ orchard?: OrchardView; craft?: CraftView; /** [Stage] */ stage?: StageView; /** [Monastery] */ monastery?: MonasteryView; /** [Election] */ election?: ElectionView; /** [Water] */ water?: WaterView; /** [Table] */ kitchen?: KitchenView; /** [Wild] */ wild?: WildView;
  /** [Youth] */ youth?: YouthView; /** [Petitions] */ petitions?: PetitionView; /** [Beginnings] */ start?: StartView; /** [Town] */ townLife?: TownLifeView; /** [War] */ war?: WarView; /** [Animals] only while petitions are on */ animals?: AnimalView;
  /** [Harbour] */ harbour?: HarbourView; /** [Deep mine] */ deepMine?: DeepMineView; /** [Lending] */ lending?: LendingView; /** [Printing] */ print?: PrintView; /** [Daughter village] */ daughter?: DaughterView;
  /** [Ground] */ ground?: GroundView; /** [Rebuilding] */ rebuild?: RebuildView; /** [Earthworks] */ earth?: EarthView; /** [Salvage yard] */ salvage?: SalvageView; /** [Country] */ nature?: NatureView; /** [Country] */ country?: CountryView; /** [Desert] */ desert?: DesertView; /** [Far trade] */ caravan?: CaravanView; /** [Coast] */ coast?: CoastView; /** [Mountains] */ mountains?: MountainView; /** [Plains] */ plains?: PlainsView; /** [Deep forest] */ woods?: WoodsView; /** [Bushes] */ bushes?: BushesView; /** [Plans] */ plans?: PlansView; /** [Duck race] */ ducks?: DucksView; /** [Surveyor] */ survey?: SurveyView; /** [Hillside stage] */ openair?: OpenAirView; /** [Steam shovel] */ shovel?: ShovelView; /** [Newcomers] */ newcomers?: NewcomerView; /** [Rival town] */ rival?: RivalView; /** [Great works] */ greatWork?: GreatWorkView; /** [School of thought] */ thought?: ThoughtView; /** [Medicine] */ medicine?: MedicineView; /** [After dark] */ night?: NightView; /** [Companions] */ companions?: CompanionView; /** [Beneath] */ ruin?: RuinView; /** [Great fair] */ fair?: FairView; /** [Inventors] */ inventors?: InventorView; /** [Saints] */ saints?: SaintView; /** [Water works] */ canal?: CanalView; /** [Cellars] */ cellar?: CellarView; /** [Post] */ mail?: PostView; /** [Winter] */ winterFun?: WinterView; /** [Sky] */ sky?: SkyView; /** [Museum] */ museum?: MuseumView; /** [Hot springs] */ spring?: SpringView; /** [Band] */ band?: BandView; /** [Fashion] */ fashion?: FashionView; /** [Gardens] */ gardens?: GardensView; /** [Hermit] */ hermit?: HermitView; /** [Riddles] */ riddle?: RiddleView; /** [Coffee] */ coffee?: CoffeeView; /** [Academy] */ academy?: AcademyView; /** [Weather house] */ forecast?: ForecastView; /** [Coach] */ coach?: CoachView; /** [Alchemy] */ alchemy?: AlchemyView; /** [Studio] */ studio?: StudioView; /** [Steam] */ steam?: SteamView; /** [Raising] */ raising?: RaisingView; /** [Fire crew] */ crew?: CrewView; /** [Working animals] */ falconry?: FalconView; /** [Railway] */ rail?: RailView; /** [Gas light] */ gas?: GasView; /** [Theatre] */ theatre?: TheatreView; /** [Mutual fund] */ fund?: FundView; /** [Telegraph] */ wire?: WireView; /** [Photographer] */ photo?: PhotoView; /** [Ball club] */ ball?: BallView; /** [Grand hotel] */ hotel?: HotelView; /** [Circus] */ circus?: CircusView; /** [School trips] */ trips?: TripView; /** [Beekeeper] */ bees?: BeeView; /** [Night market] */ nightMarket?: NightMarketView; /** [Bicycles] */ bikes?: BikeView; /** [Little zoo] */ zoo?: ZooView; /** [Electric light] */ power?: PowerView; /** [Mushrooms] */ mushrooms?: MushroomView; /** [Dairy] */ dairy?: DairyView; /** [Evening classes] */ evening?: EveningView; /** [Beavers] */ beavers?: BeaverView; /** [Soap maker] */ soap?: SoapView; /** [Salt works] */ salt?: SaltView; /** [Paper mill] */ paper?: PaperView; /** [Bell foundry] */ bell?: BellView; /** [Toys] */ toys?: ToyView; /** [Telephone] */ phone?: PhoneView; /** [Moving pictures] */ film?: FilmView; /** [Tram] */ tram?: TramView; /** [Homes] */ repairs?: RepairView; /** [Allotments] */ plots?: PlotView; /** [Flea market] */ flea?: FleaView; /** [Barber] */ barber?: BarberView; /** [Radio] */ radio?: RadioView; /** [Motor car] */ car?: CarView; /** [Furniture] */ furniture?: FurnitureView; /** [Swimming hole] */ swim?: SwimView; /** [Ice house] */ ice?: IceView; /** [Children's camp] */ camp?: CampView; /** [Dentist] */ dentist?: DentistView; /** [Flying machine] */ plane?: PlaneView; /** [Wish list] */ wishes?: WishView; /** [Tree house] */ treehouse?: TreeHouseView; /** [Pumpkin night] */ pumpkins?: PumpkinView; /** [Lending library] */ books?: BooksView; /** [Pastry shop] */ pastry?: PastryView; /** [Town park] */ park?: ParkView; /** [Ferris wheel] */ wheel?: WheelView; cable?: CableView; oven?: OvenView; angling?: AnglingView; clocktower?: ClockView; palms?: PalmView; press?: PressView; steamer?: SteamerView; scare?: ScareView; icecart?: IceCartView; vet?: VetView; sleuth?: SleuthView; ski?: SkiView; tubes?: TubeView; choc?: ChocolateView; capsule?: CapsuleView; lost?: LostView; soapbox?: CartView; storks?: StorkView; taps?: TapsView; statue?: StatueView; maze?: MazeView; nursery?: NurseryView; raft?: RaftView; bottle?: BottleView; tower?: TowerView; store?: StoreView; dome?: DomeView; sweep?: SweepView; kite?: KiteView; wash?: WashView; cross?: CrossView; /** [What comes next] server/naechste.ts: name of the view, what it still waits for */ upcoming?: { k: string; need: string[] }[]; /** how many more wait beyond that list */ upcomingMore?: number;
  /** [Illness] */ health?: HealthView; /** [Herds] */ herds?: HerdView; /** [Horses] */ horses?: HorseView; /** [Seasons] */ seasons?: SeasonView; /** [Order] */ order?: OrderView; /** [Culture] */ culture?: CultureView; /** [Maturity] */ maturity?: MaturityView; /** [Generations] */ families?: { heirlooms: number; best: string[] };
  /** [Neighbours] towns beyond the map; explored share and the share needed to find them (%) */ neighbours?: { towns: TownOut[]; explored: number; need: number };
  /** [Smithy] goods of the production chain, charcoal stack, ore mine, tool state (server/smithy.ts) */
  smithy?: SmithyView;
  /** [Angel/Demon] scales of souls: Raffael's vs. Bartimäus' influence (server/seelen.ts); absent before either arrived */
  seelen?: SeelenView;
  /** [Economy] goods store, production/consumption, fields, labour market (server/economy.ts) */
  economy?: EconomyView;
  wohnen?: WohnenView; // [Housing]
  freizeit?: FreizeitView; // [Leisure]
  wesen?: WesenView; // [Being] the higher being and its altar (server/wesen.ts); absent while nobody has sensed it
  entw?: EntwView; // [Development] knowledge tree, era, major projects, strangers, town charter (server/entwicklung.ts)
  gilden?: GildenView; // [Guilds] guilds and the Kollegium im Nebel (server/gilden.ts); absent before the first guild
  geld?: GeldView; // [Money] upkeep, liege lord, festivals & endowments, consumer goods (server/geld.ts)
  llm?: LlmView; // [LLM stats] request timings, errors and tokens of all LLM calls (server/ai/llm.ts)
}

/** [LLM stats] server/ai/llm.ts: in-memory statistics over the most recent LLM calls, shown in the overview tab "LLM" */
export interface LlmView {
  since: number; // ms timestamp of server start
  total: number; ok: number; errors: number; timeouts: number; backoff: number;
  clients: { name: string; model: string; requests: number; ok: number; errors: number; p50: number; p95: number; avgWait: number; tokIn: number; tokOut: number; tokPerSec: number }[];
  tags: { tag: string; n: number; p50: number; errors: number }[];
  recent: { t: number; client: string; tag: string; status: string; ms: number; waitMs: number; tokOut?: number; tokPerSec?: number }[];
}

/** [Money] server/geld.ts: treasury book, upkeep and condition of the council's works, the liege lord, festivals, endowments, consumer goods */
export interface GeldView {
  kasse: number; ruecklage: number;
  year: { ein: { k: string; v: number }[]; aus: { k: string; v: number }[] }; lastYear: { ein: { k: string; v: number }[]; aus: { k: string; v: number }[] };
  unterhaltJahr: number;
  anlagen: { id: string; name: string; cond: number; lvl: number; jahr: number; rep: number; bau?: number }[];
  lord: { name: string; favour: number; streak: number; refusals: number; privileges: string[]; due?: { amount: number; deadline: number; stage: number; reason: string }; nextDay: number; soldiers: number;
    history: { y: number; amount: number; paid: number; how: string }[]; envoy?: string };
  feste: { name: string; day: number; cost: number; pracht: number }[]; plan?: { name: string; day: number };
  stiftungen: { id: string; name: string; day: number }[]; armenFonds: number;
  konsum: { name: string; year: number; last: number; preis: number }[]; konsumJahr: number; abfluss: number; knapp: number; gewohnheiten: { name: string; n: number }[];
  kraemer?: { id: string; name: string; stock: number };
  /** household goods per home building (short text, world language) */
  haus: Record<string, string>;
  fx: { wear: Record<string, number>; stift: string[]; fest?: string; soldiers: number };
}

/** [Guilds] guilds for the dashboard tab, the building panels and the 3D effects (observer view: secret guilds are marked) */
export interface GildeView {
  kind: "handwerk" | "haendler" | "diebe" | "nachtwache" | "witwen" | "kollegium";
  name: string;
  title: string;            // title of the master (guild master, "widow-maker", …)
  master?: string; masterId?: string;
  members: number;
  memberNames: { id: string; name: string }[];
  kasse: number;            // guild treasury, coins
  ruf: number;              // reputation in the village -1..1
  secret: boolean;          // a secret guild the village does not know about
  exposed: boolean;         // a secret guild that was exposed
  dissolved?: string;       // "smashed on …" (world language)
  place: string; placeId?: string;
  founded: string;
  note?: string;            // one-liner in the world language (price standard, pay, bribed watchmen …)
  events: { when: string; text: string }[];
}
/** [Development] server/entwicklung.ts */
export interface EntwView {
  era: number; eraName: string; eraDesc: string;
  next?: { name: string; laws: number; key: string[]; stadt: boolean };
  laws: number; lawsTotal: number; thisYear: number; lastYear: number;
  tree: { id: string; short: string; tier: number; unlock: string; req: string[]; state: "bekannt" | "vergessen" | "vermutet" | "offen" | "gesperrt"; hint?: boolean }[];
  levers: { name: string; pct: number }[];
  projects: { id: string; name: string; progress: number; missing: string[] }[];
  built: { id: string; name: string; n: number }[];
  possible: { name: string; taler: number }[];
  /** projects that cannot be proposed yet and what they wait for */ locked?: { name: string; needs: string[] }[];
  /** [Forest] stand in % of the first day, young trees, felled and planted so far */ forest?: { stand: number; young: number; felled: number; planted: number };
  /** roads: grade 0 dirt / 1 gravel / 2 stone, walking speed in % against a plain dry road */ roads?: { grade: number; pct: number; muddy: boolean };
  lehrlinge: { id: string; name: string; age: number; job: string; master?: string }[];
  visit?: { kind: string; name: string; from: string; daysLeft: number; ids: string[]; taler: number; zoll: number; sold: string[]; ideas: string[]; wagons: number };
  visits: { name: string; day: number; taler: number; zoll: number; stayed?: string }[];
  trade: { zoll: number; year: { verkauf: number; zoll: number; schmuggel: number; erwischt: number; betrug: number }; lastYear: { verkauf: number; zoll: number } };
  migrants: number;
  stadt?: { since: number; mayor?: string; mayorId?: string; nextElection: number; offices: { amt: string; name: string; id: string }[] };
  stadtNeed?: { pop: number; need: number; era: number };
  fx: { paved: boolean; lanterns: boolean; wall: boolean; wallDone: boolean; market: boolean; /** [World] road surface & bridge art grade: 0 = dirt only, 1 = gravel, 2 = stone (roads); bridge 1..3 = timber/reinforced/stone */ road: number; bridge: number; cx: number; cy: number; R: number; wagons: number; era: number; /** [Money] share of lanterns still burning (upkeep) */ lit?: number;
    /** [Visuals2] projects finished in the last 7 days (garlands fade with `days`) and the running inauguration */
    einweihung?: { id: string; days: number }[]; fest?: { id: string; x: number; y: number; on: boolean } };
}

export interface GildenView {
  guilds: GildeView[];
  /** stance between guilds: alliance / feud */
  relations: { a: string; b: string; v: number; label: string }[];
  kollegium?: {
    book: string[];          // laws written into the book
    debunked: string[];      // superstitions disproved
    spells: { name: string; known: boolean; tries: number; rule?: string }[];
    bau?: { progress: number; mat: { good: string; need: number; got: number }[]; wait?: string };
    banned?: boolean;        // magic forbidden by the village council
  };
  thefts: { year: number; n: number; org: number }[];
  murders: number;           // murders by the assassins' guild so far (observer view)
  /** running 3D effects at the Kollegium tower */
  fx?: { kind: "irrlicht" | "nebel" | "fehlschlag"; left: number }[];
}

/** [Being] state of the higher being for the dashboard, the altar panel and the 3D effects */
export interface WesenView {
  phase: "unbekannt" | "geahnt" | "verehrt" | "verschwunden";
  /** power 0..2 (grows with worship, fades without) */
  macht: number;
  believers: number;
  churchgoers: number;
  altarId?: string;
  stufe?: number;
  stufeName?: string;
  ruine?: boolean;
  /** construction of the altar / the next tier */
  bau?: { ziel: string; progress: number; mat: { good: string; need: number; got: number }[]; wait?: string };
  /** strongest wishes in the pot (world language), with the first names of the wishers */
  wishes: { text: string; weight: number; by: string[]; dark?: boolean }[];
  miracles: { when: string; text: string; great: boolean; good: boolean }[];
  oracle?: { when: string; who: string; wish: string; words: string };
  /** running visual effects: kind + village minutes left */
  fx?: { kind: "saeule" | "segen" | "fluch" | "orakel"; left: number }[];
  wonders: number; greatWonders: number;
}

/** [Economy] economy summary for the dashboard + field states for the 3D fields (server/economy.ts) */
export interface EconomyView {
  /** goods in stock (whole units; naegel = nails, in pieces) */
  stock: Record<string, number>;
  /** produced / consumed (eaten, used, spoiled) yesterday */
  prod: Record<string, number>;
  cons: Record<string, number>;
  /** shortage notes (world language) */
  short: string[];
  /** one char per "field" tile in row-major order of the map: b fallow, p ploughed, s sown, g green, h tall,
   *  r ripe grain, v ripe vegetables, f rotting, x stubble, w resting fallow field */
  fields: string;
  fieldSum: Record<string, number>;
  /** labour market: workers per trade vs. what the village needs */
  jobs: { job: Job; have: number; want: number }[];
  foodPerHead: number;
  reserveDays: number;
  harvest?: { year: number; korn: number; gemuese: number; lost: number };
  workshops?: { kind: string; name: string; state: string }[];
  weather?: number;
}

/** [Angel/Demon] scales of souls for the dashboard (observer view: villagers don't know what the two are) */
export interface SeelenView {
  /** -1..1: + = the village leans towards Raffael (light), - = towards Bartimäus (shadow) */
  balance: number;
  light: number;           // mean light influence of villagers (12+), 0..1
  shadow: number;          // mean shadow influence, 0..1
  conscience: number;      // mean conscience strength of villagers (12+)
  dark: number;            // 0..1 how dark-hearted the village is right now (feuds, thefts, numbness)
  hist: number[];          // daily balance, oldest first (max 120)
  counts: { licht: number; mitte: number; schatten: number };
  /** per villager: [id, name, light, shadow] (only villagers with any influence) */
  per: [string, string, number, number][];
  raffael?: { id: string; name: string; here: boolean; kraft: number; note?: string };
  bartimaeus?: { id: string; name: string; here: boolean; note?: string };
  deeds: Record<string, number>;
  /** rumours going round in the village (world language) */
  rumours: string[];
  /** last secret night meeting at the well (world language) */
  lastMeeting?: string;
}

/** [Smithy] production chain summary for the UI and the 3D scene */
export interface SmithyView {
  goods: { holzkohle: number; erz: number; eisen: number; werkzeug: number; naegel: number; spiesse: number };
  /** charcoal stack (tile); phase schichten = stacking wood, brennt = smouldering (smoke), kuehlt = cooling down */
  meiler?: { x: number; y: number; phase: "schichten" | "brennt" | "kuehlt"; wood: number; days?: number; fire?: boolean };
  /** open ore mine: rock tile (x,y) and the walkable mouth tile in front (mx,my) */
  pit?: { x: number; y: number; mx: number; my: number; name: string };
  charcoalers: number; miners: number; smiths: number;
  avgTool: number;         // 0..1.15 average tool quality of farmers, woodcutters, miners, charcoalers
  worn: number;            // tools below 0.3
  orders: number;          // open tool orders at the smithy
  hardened?: boolean;      // smiths harden tools in oak-bark broth (knowledge law "eichenrinde")
  forging?: boolean;       // a smith is at the anvil right now (sparks)
  /** [Transport] a smith is smelting ore at the smelting furnace right now (glow + smoke) */
  smelting?: boolean;
}

/** [Land] kinds of places that exploration can discover */
export type PlaceKind = "fertile" | "berries" | "mushrooms" | "hunting" | "fishing" | "clay" | "stone" | "ruins"
  /** [Finds] metal, wood, water, a pretty spot */ | "ore" | "timber" | "spring" | "scenic";

/** [Illness] server/krankheit.ts */
export type IllnessKind = "cold" | "stomach" | "fever" | "plague";
export interface HealthView { /** sick people per illness */ by: Partial<Record<IllnessKind, number>>; /** how many of them were visited by a healer */ care: number; healers: number; quarantine: boolean; /** big and old enough for serious illness */ serious: boolean }
/** [Herds] server/herde.ts */
/** [Seasons] server/jahreszeiten.ts: firewood in days, days left of a frost / a drought, people in cold houses */
export interface SeasonView { fuel: number; frost?: number; drought?: number; cold?: number; cistern?: boolean }
/** [Order] server/ordnung.ts: open cases, solved ones, wrong verdicts set right, strength of a robber band */
export interface OrderView { cases: number; solved: number; cleared: number; band?: number }
/** [Culture] server/sagen.ts; `origin` = what really happened, once the story has changed */
export interface CultureView { legends: { text: string; tells: number; origin?: string; song?: string; custom?: string; memorial?: boolean }[]; sayings: string[] }
/** [Maturity] server/reife.ts: how far the village is and which hardships can strike by themselves (0 = spared … 1) */
export type GateName = "poacher" | "stuck_train" | "sandstorm" | "camels" | "springtide" | "rockfall" | "bolt" | "grassfire" | "snout" | "caterpillars" | "wall" | "stuck" | "leak" | "frontdoor" | "ducks" | "boundary" | "echo" | "wrongdig" | "lookalike" | "cartroll" | "mixup" | "wrongman" | "avalanche" | "tubejam" | "loaves" | "bought" | "wrongclock" | "vine" | "falsehood" | "aground" | "gondola" | "vat" | "buried" | "umbrella" | "brakes" | "nest" | "pipe" | "likeness" | "hedge" | "headcount" | "raftwreck" | "letter" | "lamp" | "lift" | "lens" | "soot" | "kite" | "sock" | "ford" | "tunnel" | "storm" | "wild" | "fire" | "disaster" | "illness" | "frost" | "drought" | "poaching" | "robbers" | "banish" | "estates" | "water" | "care" | "blight" | "intrigue" | "foul" | "brew" | "vermin" | "youth" | "gravity" | "refuge" | "unrest" | "war" | "sea" | "shaft" | "ruin" | "print" | "daughter" | "friction" | "rivalry" | "scaffold" | "heresy" | "quacks" | "smuggling" | "rabid" | "curse" | "fair" | "invent" | "schism" | "dam" | "cellar" | "mail" | "ice" | "omens" | "museum" | "spring" | "music" | "fashion" | "garden" | "mountain" | "riddle" | "coffee" | "academy" | "weather" | "coach" | "alchemy" | "studio" | "steam" | "raising" | "crew" | "birds" | "rail" | "gas" | "theatre" | "fund" | "wire" | "photo" | "ball" | "hotel" | "circus" | "trip" | "bees" | "lantern" | "bike" | "zoo" | "power" | "mushroom" | "dairy" | "twoteachers" | "beaverpond" | "greensoap" | "brine" | "rags" | "crackedbell" | "toys" | "phone" | "film" | "tram" | "repair" | "plot" | "flea" | "barber" | "radio" | "car" | "chair" | "swim" | "icehouse" | "camp" | "tooth" | "plane" | "branch" | "prank" | "book" | "cake" | "boat" | "wheel";
/** [Harbour] server/hafen.ts */
export interface ShipOut { id: number; name: string; state: "yard" | "home" | "sea"; /** at sea: days until it is back; in the yard: until it is launched */ days?: number; port?: string; /** absolute days */ from?: number; until?: number }
export interface HarbourView { ships: ShipOut[]; lost: number; earned: number; light: boolean; /** days until the harbour is repaired */ shut?: number; wonders: number }
/** [Deep mine] server/schacht.ts */
export interface DeepMineView { depth: number; /** 0..100 */ water: number; pump: boolean; miners: number; silver: number; vein?: "iron" | "copper" | "silver"; days?: number; trapped?: number; /** % dug through to them */ dug?: number }
/** [Lending] server/kredit.ts */
export interface LendingView { loans: number; sum: number; late: number; broke: number; bank?: { cash: number; saved: number; savers: number; shares: number; paid: number; /** closed for so many days */ shut?: number } }
/** [Printing] server/druck.ts */
export interface PrintView { printer: string; who: string; sheets: number; shelf: number; banned: number; last?: "law" | "almanac" | "songs" | "satire" | "rumour" | "banned"; read?: number; pending?: true }
/** [Daughter village] server/tochter.ts */
export interface DaughterView { name: string; land: Landscape; people: number; houses: number; /** 0 camp, 1 hamlet, 2 village, 3 with a council of its own */ stage: number; days: number; well: number; heart: number; sent: number; hungry?: true; /** newest first; `day` = days ago */ letters: { day: number; from: string; to?: string; text: string }[] }
/** [Daughter village] GET /daughter: the place to look at; ways are tile numbers (row-major) from door to door */
export interface DaughterWorld { name: string; map: WorldMap; buildings: Building[]; people: { info: AgentInfo; age: number; /** came from here */ old?: true; /** works inside this building */ work?: string; /** minutes earlier or later than the others */ start: number; out: number[]; square: number[]; home: number[] }[] }
export interface MaturityView { day: number; people: number; density: number; learned: number; gates: Record<GateName, number>; /** the next one to open and what is still missing for it */ next?: { gate: GateName; day?: number; people?: number; density?: number; learned?: number } }
/** [Youth] server/jugend.ts: friendships and rivalries, children who dream of a trade, who is out in the world, who has come back */
export interface YouthView { children: number; friends: number; rivals: number; dreams: number; back: number; away: { name: string; run: boolean; days: number }[] }
/** [Petitions] server/bitten.ts: off unless switched on; trust 0..1 that somebody listens; open questions with their possible answers */
export interface PetitionView { on: boolean; trust: number; answered: number; silent: number; open: { id: number; who: string; name: string; grave: boolean; text: string; days: number; options: { key: string; label: string }[] }[] }
/** [Newcomers] server/fremde.ts */
export type FolkId = "sunhar" | "veyla" | "orrin";
export interface NewcomerView { folk: { id: FolkId; name: string; n: number }[]; /** 0..100 */ accept: number; /** 0..100 how well they speak the language of the village */ speak: number; dishes: number; words: number; feasts: number; /** house id → people */ homes: Record<string, FolkId> }
/** [Rival town] server/rivale.ts */
export interface RivalView { name: string; /** fame, 0..100 */ ours: number; theirs: number; won: number; lost: number; harm: number; /** the next contest */ game?: string; days?: number; champion?: string; /** road closed for so many days */ embargo?: number }
/** [Great works] server/grosswerk.ts */
export interface GreatWorkView { now?: { name: string; master: string; pct: number; stage: number; days: number; falls: number; /** coins without which the work stands still */ owed?: number; cheap?: true }; done: { name: string; master: string; year: number }[]; pilgrims: number }
/** [School of thought] server/denker.ts */
export interface ThoughtView { debates: number; trials: number; topic?: string; a?: string; b?: string; /** going on right now, at this spot */ on?: boolean; x?: number; y?: number; school?: string; founder?: string; followers?: number; students?: number; graduates?: number; accused?: string }
/** [Medicine] server/heiler.ts */
export type InjuryKind = "sprain" | "cut" | "break";
export interface MedicineView { by: Partial<Record<InjuryKind, number>>; bad: number; ops: number; saved: number; births: number; doctor?: string; midwife?: string; /** jars on the shelf */ herbs?: number; quack?: { name: string; x: number; y: number; days: number } }
/** [After dark] server/nacht.ts */
export interface NightView { /** 0..100 */ guard: number; /** days with a stronger watch */ extra: number; circles: number; burglaries: number; caught: number; smuggled: number; circle?: string; members?: number; /** where they meet right now */ house?: string; ring?: number; /** goods come in tonight */ run?: { x: number; y: number } }
/** [Companions] server/gefaehrten.ts */
export type PetKind = "dog" | "cat";
export interface CompanionPet { id: string; k: PetKind; name: string; coat: number; /** house id */ home: string; /** agent id and name */ owner?: string; by?: string; young?: true; ill?: true }
export interface CompanionView { dogs: number; cats: number; born: number; bites: number; sheep: number; /** days on the lead */ lead?: number; list: CompanionPet[] }
/** [Beneath] server/grabung.ts */
export interface RuinView { name: string; x: number; y: number; w: number; h: number; by: string; /** 0..100 */ pct: number; finds: string[]; tablets: number; /** 0..100 */ read: number; chapters: string[]; robbed: number; dread: number; /** days until it opens again */ closed?: number }
/** [Great fair] server/messe.ts */
export interface FairView { held: number; guests?: number; /** days until it starts */ days?: number; on?: true; day?: number; of?: number; stolen?: number; champion?: string; animal?: string; animalOf?: string }
/** [Inventors] server/erfinder.ts */
export type InventionId = "kite" | "musicbox" | "spectacles" | "pump" | "clock" | "wings";
export interface InventorView { who?: string; now?: string; nowId?: InventionId; pct?: number; tries?: number; fails: number; booms: number; made: { id: InventionId; name: string; by: string }[]; ban?: number; shut?: number; /** who is flying a kite right now */ kites?: string[] }
/** [Cellars] server/keller.ts; `oldest` = year of the oldest barrel, `taste` and `vines` in % */
export interface CellarView { barrels: number; wine: number; oldest?: number; taste?: number; vines?: number; hang?: number; sour?: number; locked?: true; king?: string }
/** [Post] server/post.ts; `town` … `bag` while the rider is on the road */
export interface PostView { rider: string; box: number; sent: number; came: number; parcels: number; town?: string; days?: number; bag?: number; lost?: number; opened?: number; seals?: true }
/** [Winter] server/winter.ts; only while there is snow to play in. `sled` and `skate`: who is at it right now; `odd`: snow at the wrong time of year */
export interface WinterView { men: { x: number; y: number; by: string; hat: number }[]; rink?: { x: number; y: number; w: number; h: number }; market?: number; sled?: string[]; skate?: string[]; champion?: string; saved?: number; stakes?: true; odd?: true }
/** [Sky] server/himmel.ts; `next` only once the village can predict it */
export type SkyKind = "eclipse" | "comet" | "stars";
export interface SkyView { seen: Partial<Record<SkyKind, number>>; wise: number; now?: SkyKind; next?: "eclipse" | "comet"; days?: number; prophet?: string; followers?: number; until?: number }
/** [Museum] server/museum.ts */
export type ExhibitKind = "dig" | "invention" | "fair" | "sky" | "craft" | "explorer" | "heirloom";
export interface MuseumView { pieces: { k: ExhibitKind; name: string; of?: string }[]; visits: number; guests: number; keeper?: string; gone?: string[]; locks?: true; fair?: number }
/** [Hot springs] server/therme.ts */
export interface SpringView { name: string; x: number; y: number; by: string; baths: number; guests: number; total: number; cured: number; house?: true; dry?: number }
/** [Band] server/musik.ts; `now`, `x`, `y`, `on` while they are playing; `silent` and `split` in days */
export type Instrument = "fiddle" | "flute" | "drum" | "voice";
export interface BandView { name: string; members: number; skill: number; concerts: number; gigs: number; now?: "practice" | "wedding" | "funeral" | "feast" | "concert"; x?: number; y?: number; on?: { id: string; play: Instrument }[]; silent?: number; split?: number; chest?: true }
/** [Fashion] server/mode.ts; `worn` = people in the colour of the moment, `dyed` = people in any new colour */
export type DyeColor = "blue" | "red" | "yellow" | "green" | "orange" | "violet";
export interface FashionView { color: DyeColor; hex: string; by: string; worn: number; dyed: number; plants: number; sold: number; dyer?: string; tailor?: string; eaten?: number; chests?: true }
/** [Gardens] server/garten.ts; list: x, y, style 0..5, blossom 0..4, 1 = won the last show */
export interface GardensView { list: number[][]; seeds: number; prize?: { name: string; what: string; year: number }; slugs?: number; hedgehogs?: true; glass?: true; bloom?: number }
/** [Hermit] server/eremit.ts; `buried` = % dug free after an avalanche */
export interface HermitView { name: string; x: number; y: number; since: number; visits: number; rescued: number; lodge?: true; guests?: number; total?: number; lost?: string; buried?: number; posts?: true }
/** [Riddles] server/raetsel.ts; `out` = ruled out by the clues so far, `wrong` = blamed without proof */
export type RiddleKind = "cakes" | "sheep" | "bell" | "boots" | "poems" | "scarecrow" | "well" | "chalk";
export interface RiddleView { solved: number; k?: RiddleKind; title?: string; clues?: string[]; who?: { id: string; name: string; out?: true }[]; wrong?: string; by?: string; last?: string }
/** [Academy] server/akademie.ts; `shut` = days until the quarrel is over */
export interface AcademyView { won: number; tries: number; fails: number; topic?: string; pct?: number; on?: number; shut?: number; check?: true; fakes?: number }
/** [Weather house] server/wetterwarte.ts; `pct` = forecasts that came true */
export type SkyWord = "calm" | "rain" | "snow" | "hail" | "gale" | "blizzard";
export interface ForecastView { keeper: string; now: SkyWord; next?: SkyWord; days: number; pct: number; bells: number; saved: number; bell?: true; wrong?: number; second?: true; sure?: number }
/** [Coach] server/kutsche.ts; `town` while the coach is on the road */
export interface CoachView { driver: string; trips: number; guests: number; kin: number; town?: string; days?: number; aboard?: string[]; late?: true; next?: number; robbed?: number; broken?: number; guard?: true; free?: number }
/** [Alchemy] server/alchemie.ts; `on` = fireworks right now */
export interface AlchemyView { who?: string; made: number; shows: number; brew?: "ink" | "spirit" | "powder" | "china"; pct?: number; powder?: number; china?: number; sold?: number; on?: true; shut?: number; vault?: true; booms?: number }
/** [Studio] server/maler.ts; `scenes`: the newest first, `n` of them hang in the studio */
export interface StudioView { who?: string; portraits: number; scenes: { text: string; by: string }[]; n: number; guests: number; easel?: { of?: string; pct: number }; forged?: number; scandals?: number; mark?: true }
/** [Raising] server/richtfest.ts; `on` = beams are lifted, or everybody sits at the long table at (x, y) */
export interface RaisingView { done: number; site?: string; days?: number; help?: number; x?: number; y?: number; on?: "work" | "supper"; fell?: number; master?: true }
/** [Fire crew] server/feuerwehr.ts; `fire` = a house burns right now, (wx, wy) = the well; `sure` = days on which they cannot fail */
export interface CrewView { n: number; skill: number; saved: number; failed: number; chief?: string; drill?: true; now?: true; fire?: { b: string; x: number; y: number; ok: boolean; wx?: number; wy?: number }; butts?: true; slept?: number; sure?: number }
/** [Working animals] server/falken.ts; `gone` = days until the falcon may be back, `hunt` = where it flies */
export interface FalconView { who?: string; pigeons: number; ferrets: number; caught: number; letters: number; falcon?: string; gone?: number; hunt?: { x: number; y: number }; fence?: true; lost?: number; ill?: number }
/** [Railway] server/eisenbahn.ts; `path` = x, y, x, y … from the station; the first `laid` tiles have rails */
export interface RailLeg { kind: "mine" | "hamlet"; name: string; path: number[]; laid: number; open?: true }
export interface RailView { who?: string; name: string; legs: RailLeg[]; rides: number; on?: true; cold?: true; shut?: number; signals?: true; crashes?: number; cows?: number }
/** [Gas light] server/gaslicht.ts; `up` = who is in the balloon right now, `lost` = days until they are home on foot */
export interface GasView { who?: string; lamps: number; most: number; flights: number; seen: number; on?: true; cold?: true; shut?: number; silk?: true; next?: number; up?: string[]; lost?: number; watch?: true; leaks?: number; blown?: number }
/** [Theatre] server/theater.ts; `pct` while they rehearse, `night` 1..3 once it is on, `on` = the curtain is up */
export interface TheatreView { troupe: number; skill: number; plays: number; title?: string; hero?: string; pct?: number; night?: number; soon?: true; on?: true; star?: string; best?: string; shut?: number; free?: true; flops?: number; bans?: number }
/** [Mutual fund] server/kasse.ts; `pensions` = people who got one this week, `today` = pay day */
export interface FundView { who?: string; members: number; cash: number; paid: number; pensions: number; /** people who got an allowance */ families?: number; today?: true; bonus?: number; shut?: number; checked?: true; bad?: number }
/** [Telegraph] server/telegraf.ts; `list` = the latest telegrams, `games` = won and lost, `cut` = percent mended of a broken wire */
export interface WireView { who?: string; poles: number; of: number; on?: true; sent: number; list: string[]; chess?: { who: string; town: string; moves: number }; games?: [number, number]; cut?: number; twice?: true; garbled?: number }
/** [Photographer] server/photo.ts; `who`: one short code per person: f/m, then k = child or o = old, h = with a hat */
export interface PhotoPic { id: number; kind: "portrait" | "family" | "wedding" | "event"; title: string; who: string[]; year?: number; ghost?: true }
export interface PhotoView { who?: string; n: number; album: PhotoPic[]; now?: string; asked?: true; ghosts?: number; scandals?: number }
/** [Ball club] server/ballspiel.ts; `match` = today, `score` as far as it is known */
export interface BallView { team: number; skill: number; table: { name: string; pts: number; goals: number; us?: true }[]; played: number; cups?: number; match?: { vs: string; on?: true; score?: [number, number] }; star?: string; rules?: true; brawls?: number }
/** [Grand hotel] server/hotel.ts; `spots` = where guests stand and look, `tired` = percent */
export interface HotelView { who?: string; name: string; stars: number; guests: number; total: number; earned: number; tired: number; spots?: { x: number; y: number; n: number }[]; book?: string; shut?: number; tax?: true; bad?: number }
/** [School trips] server/ausflug.ts; `to`, x, y and `kids` while the class is out */
export interface TripView { n: number; drawings: number; finds: number; to?: string; kids?: number; x?: number; y?: number; lost?: string; pairs?: true }
/** [Beekeeper] server/imker.ts; `fly` = the bees are out, `swarm` hangs in a tree */
export interface BeeView { who?: string; hives: number; honey: number; candles: number; fly?: true; swarm?: { x: number; y: number }; veils?: true; stings?: number }
/** [Night market] server/nachtmarkt.ts; `wish` = lanterns rise */
export interface NightMarketView { n: number; visits: number; on?: true; tonight?: true; wish?: true; pairs?: number; glass?: true; fires?: number }
/** [Bicycles] server/rad.ts; `riders` = ids of those who ride when they walk, `work` = percent of the first machine */
export interface BikeView { n: number; work?: number; riders?: string[]; race?: true; champ?: string; time?: string; bells?: true; crashes?: number }
/** [Little zoo] server/zoo.ts; `out` takes a walk through the village */
export interface ZooAnimal { k: "bear" | "parrot" | "monkey" | "goat" | "peacock" | "tortoise"; name: string; young?: true; gone?: true }
export interface ZooView { who?: string; list: ZooAnimal[]; visits: number; feed?: true; out?: { k: ZooAnimal["k"]; name: string; x: number; y: number }; births?: number; locks?: true; escapes?: number }
/** [Electric light] server/strom.ts; `streets` = won by gas and by electricity, `dark` = days without current */
export interface PowerView { who?: string; lamps: number; of: number; on?: true; houses: string[]; streets: [number, number]; dark?: number; fest?: true; fuses?: true; outs?: number }
/** [Mushrooms] server/pilze.ts; `on` = people are in the woods, `soup` = supper on the square, `spots` = secret places, in the season */
export interface MushroomView { n: number; kg: number; secret: number; spots?: { x: number; y: number }[]; on?: true; soup?: true; best?: { who: string; kg: number }; school?: true; sick?: number }
/** [Dairy] server/kaeserei.ts; `name` = what the cheese is called, `oldest` in days, `bad` = days until the cellar is clean again */
export interface DairyView { who?: string; name: string; wheels: number; ripe: number; sold: number; skill: number; oldest?: number; orders?: number; bad?: number; vault?: true; lost?: number }
/** [Evening classes] server/abend.ts; `n` = evenings so far, `ready` = people with a second trade, `helped` = how often somebody stepped in, `on` = the school in which there is light */
export interface EveningView { n: number; learn: number; subjects: string[]; ready: number; helped: number; on?: string; book?: true; quarrels?: number }
/** [Beavers] server/biber.ts; where the pond is, `pct` = how full, `n` = beavers, `trees` = felled by them */
export interface BeaverView { x: number; y: number; w: number; h: number; pct: number; n: number; trees: number; kept?: true; pipe?: true; moved?: number; floods?: number }
/** [Soap maker] server/seife.ts; `green` = days until everybody has their own colour again */
export interface SoapView { who?: string; bars: number; made: number; sold: number; gifts: number; scent: string; green?: number; test?: true }
/** [Salt works] server/salz.ts; the spring, and what the works make of it; `weak` = days until the spring is strong again */
export interface SaltView { x: number; y: number; name: string; by: string; who?: string; sacks?: number; made?: number; sold?: number; earned?: number; on?: true; weak?: number; deep?: true }
/** [Paper mill] server/papier.ts; `mark` = the watermark, `gone` = washing that is missing from the lines */
export interface PaperView { who?: string; mark: string; sheets: number; rags: number; made: number; sold: number; on?: true; gone?: number; bought?: true; raids?: number }
/** [Bell foundry] server/glocke.ts; `list` = the bells in the church with their note in hertz, `metal` in percent, `next` = the bell that is cast in `days` days or cools for `cool` more */
export interface BellView { who?: string; list: { name: string; f: number; kg: number }[]; metal: number; next?: string; days?: number; cool?: number; on?: true; sold?: number; cracks?: number; slow?: true }
/** [Toys] server/spielzeug.ts; `pull` = who drags which toy along, `on` = where the puppet stage stands */
export interface ToyView { who?: string; made: number; kids: number; passed: number; shows: number; pull: [string, number][]; on?: { x: number; y: number }; hero?: string; ask?: true; upset?: number }
/** [Telephone] server/telefon.ts; `lines` = buildings with a wire, `quiet` = days without a call */
export interface PhoneView { who?: string; lines: string[]; calls: number; on?: true; quiet?: number; oath?: true; heard?: number }
/** [Moving pictures] server/kino.ts; `days` until the first night, `night` = which evening it is */
export interface FilmView { who?: string; n: number; seen: number; title?: string; days?: number; night?: number; on?: true; star?: string; best?: string; shut?: number; booth?: true; fires?: number }
/** [Tram] server/tram.ts; `path` = x, y in turn, `stops` = indices on it; where the car is: shared/tram.ts */
export interface TramView { who?: string; path: number[]; stops: number[]; laid: number; rides: number; open?: true; on?: true; aboard?: number; shut?: number; free?: true; bell?: true; crashes?: number }
/** [Homes] server/handwerk.ts; `rep` in percent, `wait` = orders, `tries`/`fails` = repairs by their own hands, `gone` = strangers who took a deposit */
export interface RepairView { masters: { who: string; trade: "holz" | "dach" | "mauer"; rep: number; wait: number }[]; done: number; tries: number; fails: number; leaks?: number; loans?: number; reg?: true; gone?: number }
/** [Allotments] server/lauben.ts; `size` = how big each pumpkin is (percent), `days` until the scales */
export interface PlotView { n: number; of: number; big?: number; size?: number[]; days?: number; fair?: true; best?: { who: string; kg: number }; fence?: true; raids?: number }
/** [Flea market] server/flohmarkt.ts; `on` = stalls right now */
export interface FleaView { n: number; sold: number; on?: number; days?: number; find?: string; lost?: number; back?: number; undo?: true }
/** [Barber] server/barbier.ts; `told` = news passed on, `oops` = whose hair one does not mention */
export interface BarberView { who?: string; n: number; told: number; oops?: string; mirror?: true; bad?: number }
/** [Radio] server/radio.ts; `sets` = houses with a set, `on` = what is on the air */
export interface RadioView { who?: string; sets: string[]; told: number; on?: "news" | "music" | "serial"; serial?: string; part?: number; of?: number; fans?: number; panic?: true; check?: true; panics?: number }
/** [Motor car] server/auto.ts; `path` = x, y in turn and `from` = minute of the day while it is out: shared/auto.ts */
export interface CarView { who?: string; n: number; km: number; rode: number; path?: number[]; from?: number; guest?: string; pond?: { x: number; y: number; days: number }; flag?: true; ponds?: number }
/** [Wish list] server/wunsch.ts; what the council builds next, in this order; `n` = people who wish for it, `days` it has been possible, `short` = coins missing; `of` = plans in all */
export interface WishView { next: { name: string; n: number; days: number; short?: number }[]; of: number; granted?: number }
/** [Ground] server/gelaende.ts; tiles of rock broken up, big stones moved, slopes evened out; `job` = where the crew works now (`n` people there); `cuts` = rock a planned road still waits for */
export interface GroundView { rock: number; stones: number; slopes: number; job?: { kind: "cut" | "rock" | "stone" | "slope" | "ford" | "plank" | "steps" | "terrace" | "tunnel"; pct: number; tiles: [number, number][]; n: number }; cuts?: number }
/** [Tree house] server/baumhaus.ts; x and y = top left tile, `done` in percent, `word` = the password, `now` = children there at the moment */
export interface TreeHouseView { x: number; y: number; done: number; club: number; word?: string; now?: number; props?: true; broke?: number }
/** [Pumpkin night] server/kuerbisnacht.ts; `out` = the lanterns stand in front of the doors, `on` = it is going on now */
export interface PumpkinView { n: number; lanterns: number; out?: true; on?: true; best?: string; rules?: true; pranks?: number }
/** [Lending library] server/leihbuch.ts; `at` = the building the cart stands in front of, while it is open */
export interface BooksView { who?: string; out: number; late: number; read: number; best?: string; at?: string; safe?: true; scandals?: number }
/** [Pastry shop] server/konditorei.ts; `show` = a cake on the square today */
export interface PastryView { who?: string; today: string; sold: number; show?: "contest" | "wedding"; best?: string; tall?: number; check?: true; fell?: number }
/** [Town park] server/stadtpark.ts; `rowing` = people in boats, `music` = the band that plays now */
export interface ParkView { visits: number; rides: number; open?: true; rowing?: number; music?: string; vests?: true; tipped?: number; couples?: number }
/** [Crossings] server/stege.ts; tiles of stepping stones, footbridge, wooden steps and terraced field, open tunnels; `stuck` = people behind fallen rock */
export interface CrossView { stones: number; planks: number; steps: number; terraces: number; tunnels: number; falls?: number; stuck?: number }
/** [Wash day] server/waschtag.ts; `line` = where the sheets hang right now, `pink` = days until everything is white again */
export interface WashView { n: number; next: number; on?: true; line?: { x: number; y: number }; pink?: number; rule?: true; socks?: number }
/** [Kite day] server/drachentag.ts; `up` = who flies a kite right now, `tower` = days a kite will still hang in the church tower */
export interface KiteView { n: number; on?: true; up?: string[]; best?: string; crash?: string; tower?: number; field?: true }
/** [Chimney sweep] server/feger.ts; `clean` = percent of the chimneys, `at` = house the ladder leans on, `smoke` = house full of smoke */
export interface SweepView { who: string; n: number; clean: number; at?: string; smoke?: string; brush?: true; stuck?: number }
/** [Observatory] server/sternwarte.ts; `star` = the last one that was named, `on` = the dome is open */
export interface DomeView { who?: string; looks: number; stars: number; star?: string; on?: true; cover?: true; flies?: number }
/** [Department store] server/kaufhaus.ts; `stuck` = minutes until the lift moves again */
export interface StoreView { who?: string; sold: number; on?: true; inside?: number; sale?: true; stuck?: number; cable?: true; stops?: number }
/** [Signal tower] server/signalturm.ts; `dark` = hours until the lamp burns again, `warned` = fires and floods seen from up there */
export interface TowerView { who?: string; nights: number; lit?: true; dark?: number; glass?: true; outs?: number; warned?: number }
/** [Message in a bottle] server/flaschenpost.ts; `x`, `y` = where a bottle lies on the bank, `friend` = the pen friend of `who` */
export interface BottleView { n: number; letters: number; x?: number; y?: number; who?: string; friend?: string; came?: number; box?: true }
/** [Raft race] server/flossrennen.ts; `p` = share of the way from row `y0` to `y1`, `v` = share per minute, `from` = minute of the day it started */
export interface RaftView { n: number; y0?: number; y1?: number; teams?: { name: string; k: number; crew: number; p: number; v: number; out?: true }[]; on?: true; from?: number; next?: number; best?: string; wrecks?: number; rope?: true }
/** [Day nursery] server/kinderstube.ts; `out` = the walk on the rope: there and back along `path`, since minute `from` of the day; `extra` = children when there is one too many */
export interface NurseryView { who?: string; walks: number; in?: number; out?: { path: [number, number][]; from: number; kids: number }; lost?: string; extra?: number; caps?: true; oops?: number }
/** [Hedge maze] server/irrgarten.ts; `h` = height of the hedges in percent */
export interface MazeView { who?: string; h: number; n: number; in?: number; lost?: string; stool?: true; losses?: number }
/** [Sculptor and fountain] server/bildhauer.ts; `name` = whose statue it is, `pct` = how far it is carved, `on` = the water plays, `odd` = it looks like somebody else */
export interface StatueView { who?: string; name?: string; votes?: number; of?: number; pose?: number; pct?: number; on?: true; odd?: true; n?: number }
/** [Water tower] server/wasserturm.ts; `homes` = houses with a tap, `next` = where the pipe goes next, `burst` = a broken pipe, `dry` = houses without water because of it */
export interface TapsView { who?: string; n: number; of: number; homes: string[]; next?: string; burst?: { x: number; y: number; pct: number; dry: number; ice?: true }; straw?: true; bursts?: number }
/** [Stork nest] server/storchennest.ts; `at` = the building under the nest, or "wheel" for the pole; `flue` = it sits on the chimney; `gone` = nobody came this year */
export interface StorkView { n: number; raised: number; at?: string; name?: string; young?: number; fly?: true; flue?: true; wheel?: { x: number; y: number }; gone?: true; babies?: number }
/** [Soapbox race] server/seifenkiste.ts; `p` = share of the way along `path`, `v` = share per minute, `from` = minute of the day it started, `out` = in somebody's garden */
export interface CartView { n: number; path?: [number, number][]; carts?: { id: string; name: string; k: number; p: number; v: number; in?: true; out?: { x: number; y: number } }[]; on?: true; from?: number; next?: number; best?: string; crashes?: number; test?: true }
/** [Lost property] server/fundbuero.ts; `sale` = the auction is today (1) or on right now (2), `row` = the two who both swear that it is theirs */
export interface LostView { who?: string; shelf: number; back: number; sold: number; last?: string; sale?: 1 | 2; row?: [string, string]; top?: string; words?: true; rows?: number }
/** [Time capsule] server/zeitkapsel.ts; `days` = until it is opened, `lost` = nobody knows where it is: how much of the ground has been searched, in percent; `today` = buried (1) or opened (2) today */
export interface CapsuleView { n: number; opened: number; x?: number; y?: number; year?: number; days?: number; lost?: number; holes?: [number, number][]; stone?: true; today?: 1 | 2; read?: { year: number; text: string } }
/** [Chocolate factory] server/schokofabrik.ts; `cocoa` = sacks in store, `way` = how it came, `sticky` = the street under chocolate and how much is scrubbed, in percent */
export interface ChocolateView { who?: string; today: string; cocoa: number; bars: number; sold: number; gifts: number; way?: "train" | "ship" | "cart"; on?: true; sticky?: { tiles: [number, number][]; pct: number }; bell?: true; spills?: number }
/** [Village oven] server/backofen.ts; `dough` = households that brought some today, `left` = loaves nobody has fetched yet, `days` = until the next fire */
export interface OvenView { who?: string; baked: number; on?: true; dough?: number; left?: number; ready?: true; days?: number; mix?: true; stamps?: true; mixes?: number }
/** [Tug ferry] [Fishing contest] server/angeln.ts; the rope hangs in row `y` over the water x0..x1; `in` = who is on the raft; `on` = 1 fishing, 2 weighing; `at` = where the anglers sit */
export interface AnglingView { y: number; x0: number; x1: number; west: boolean; rides: number; n: number; in?: number; /** minute of the day when the raft casts off and is back */ trip?: [number, number]; on?: 1 | 2; at?: [number, number][]; next?: number; best?: string; kg?: number; fakes?: number; scale?: true }
/** [Clockmaker] server/uhrmacher.ts; `off` = minutes the clock is fast (negative: slow) */
export interface ClockView { who?: string; mended: number; off?: number; dial?: true; wrongs?: number }
/** [Palm house] server/palmenhaus.ts; `last` = the newest plant, `bloom` = 1 tonight, 2 now; `vine` = what the plant has taken outside, `pct` = cut back */
export interface PalmView { who?: string; kinds: number; visits: number; last?: string; bloom?: 1 | 2; vine?: { tiles: [number, number][]; pct: number }; goat?: true; vines?: number }
/** [Newspaper office] server/redaktion.ts; `sell` = ids of the children selling it right now */
export interface PressView { who?: string; head: string; sold: number; sell?: string[]; lie?: true; proof?: true; lies?: number }
/** [Paddle steamer] server/raddampfer.ts; landing in row `y`, sails between `y0` and `y1`; `p` = share of the trip (0..1, see shared/dampfer.ts), `len` = its minutes, `stuck` = minutes until it floats, `next` = minute of the day */
export interface SteamerView { who?: string; y: number; y0: number; y1: number; runs: number; rides: number; guests: number; p?: number; len?: number; moon?: true; in?: number; stuck?: number; next?: number; winter?: true; pole?: true; grounds?: number }
/** [Scarecrows] server/vogelscheuche.ts; `list` = field and looks (0..6), `win`/`twin` = index in it, `as` = whom it is taken for; `on` = 1 being put up, 2 judged today */
export interface ScareView { n: number; list?: [number, number, number][]; win?: number; on?: 1 | 2; twin?: number; as?: string; best?: string; next?: number; signs?: true; twins?: number }
/** [Ice cream cart] server/eiswagen.ts; `at` = the street it stands in, `k` = number of the flavour, `roll` = it got away `t` minutes ago */
export interface IceCartView { who?: string; flavour: string; k: number; sold: number; at?: [number, number]; roll?: { from: [number, number]; to: [number, number]; t: number; wet?: true }; brake?: true; rolls?: number }
/** [Vet] server/tierarzt.ts; `wait` = kinds of animals in the waiting room, `swap` = [person, animal they have now, person, animal they have now] */
export interface VetView { who?: string; cured: number; wait?: number[]; left?: number; swap?: [string, string, string, string]; tags?: true; swaps?: number }
/** [Detective] server/detektei.ts; `marks` = chalk marks of the trail, `days` = until the riddle is solved, `wrong` = who was accused, `lens` = id of the detective while following it */
export interface SleuthView { who?: string; n: number; lens?: string; case?: string; for?: string; marks?: [number, number][]; days?: number; wrong?: string; clues?: true; wrongs?: number }
/** [Rebuilding] server/umbau.ts; `n` = finished by kind, `saved` = materials used again; a job: `step` = what happens now, `left` = steps still to go, `b` = id of the site or the old walls, `off`/`on` = tiles that lose or get a road; `roll` = the house on rollers (middle, % of the way; `stuck` = % free again, `soon` = tomorrow) */
export interface RebuildJob { kind: "ruin" | "lane" | "roll" | "move" | "replace" | "street"; name: string; step: "new" | "down" | "road"; left: number; pct: number; n: number; b?: string; off?: [number, number][]; on?: [number, number][] }
export interface RebuildView { n: Partial<Record<RebuildJob["kind"], number>>; saved: number; big?: RebuildJob; small?: RebuildJob; roll?: { b: string; name: string; x: number; y: number; p: number; stuck?: number; soon?: true }; falls?: number; stops?: number; props?: true }
/** [Earthworks] server/erdbau.ts; `earth` = cartloads on the heap, `wide` = tiles the river has gained, `leak` = a pond without water or a slipped bank (`pct` mended) */
export type EarthKind = "garden" | "mound" | "plot" | "bank" | "pond" | "widen" | "narrow" | "flatten" | "raise";
export interface EarthJob { kind: EarthKind; pct: number; tiles: [number, number][]; n: number }
export interface EarthView { n: Partial<Record<EarthKind, number>>; earth: number; ponds: number; gardens: number; wide: number; big?: EarthJob; small?: EarthJob; leak?: { tiles: [number, number][]; pct: number; name?: string; slip?: true }; leaks?: number; clay?: true }
/** [Salvage yard] server/altbauhof.ts; `n` pieces in the yard, `best` = the newest, `from` = the house it comes from, `row` = who has recognised their own `what` */
export interface SalvageView { who?: string; n: number; sold: number; on?: true; best?: string; from?: string; row?: string; what?: string; labels?: true; rows?: number }
/** [Country] server/natur.ts; `sheets` = names of what is drawn, `left` = sheets still missing, `park` = x, y, radius of the reserve, `beds` = landscapes in the botanical garden */
export interface NatureView { mapper?: string; sheets: string[]; left: number; board?: [number, number]; park?: [number, number, number]; walks?: number; beds?: string[]; plants?: string[]; bloom?: true; poached?: number; watch?: true }
/** [Country] server/verbund.ts; `cups` of tea left, `race` = the relay race of today (`leg` -1 = not started, `place` = over), `express` = where it goes today */
export interface CountryView { cups?: number; drunk?: number; race?: { run: string[]; pts: [number, number][]; leg: number; place?: number }; races?: number; wins?: number; express?: string; rides?: number; guests?: number; stuck?: true; plough?: true }
/** [Desert] server/wueste.ts, only where there is desert; `ripe` = dates left on the palms, `finds` of `of` in the buried city, `camp` = people sleep out tonight, `hedge` = the windbreak */
export interface DesertView { oasis?: [number, number]; ripe?: number; picked?: number; city?: [number, number]; finds?: number; of?: number; camp?: true; nights?: number; storm?: true; dust?: true; hedge?: [number, number][] }
/** [Far trade] server/rast.ts, once the caravanserai stands; `leader` … `days` while a caravan rests there, `sent` = our goods on their way */
export interface CaravanView { came: number; leader?: string; camels?: number; load?: string; tale?: string; days?: number; great?: true; sold?: number; sent?: string; n?: number; earned?: number; loose?: true; gate?: true }
/** [Coast] server/kueste.ts, only where there is a shore; `tide` in percent of high water, `spring` = the sea goes further today, `whales` = where they are, `salt` = salt in the gardens */
export interface CoastView { tide: number; spring?: true; shells?: number; amber?: number; diver?: { id: string; name: string; pearls: number; dives: number; on?: true }; whales?: [number, number]; flood?: true; dyke?: true; salt?: true }
/** [Mountains] server/gebirge.ts; `chick` = its age in days, `fall` = stones on the road, `left` = work left in percent, `arches` = piers of the aqueduct */
export interface MountainView { nest?: [number, number]; chick?: number; flown?: number; cave?: [number, number]; guests?: number; fall?: [number, number][]; left?: number; nets?: true; arches?: [number, number][] }
/** [Plains] server/weite.ts; `wind` in percent, `miller` = there is a windmill, `herd` = the wild horses, `tamer` = who goes to them and how far they are, `fire` = burning tiles, `beaten` in percent, `burnt` = black land */
export interface PlainsView { wind: number; miller?: string; herd?: { x: number; y: number; n: number; foals: number }; tamer?: { id: string; name: string; pct: number }; tamed?: number; wagon?: [number, number]; fire?: [number, number][]; beaten?: number; burnt?: [number, number][]; paddock?: true; strip?: true; fires?: number }
/** [Deep forest] server/tiefwald.ts; `tap` = trees with a bucket, `kettle` = where the sap is boiled, `jars` = this year, `all` = ever, `pig` = who leads it and what it has found */
export interface WoodsView { baskets?: { who?: string; n: number; sold: number }; tap?: [number, number][]; kettle?: [number, number]; boils?: true; jars?: number; all?: number; cakes?: true; pig?: { id: string; who: string; n: number; best: number; on?: true; ate?: number; muzzle?: true } }
/** [Plans] server/plaene.ts; `n` = decision trees people choose from, `own` = written by the model, `now` = who follows which, `on` = how many, `fresh` = the newest one */
export interface PlansView { n: number; own: number; done: number; now: [string, string][]; on: number; best?: [string, number]; fresh?: string }
/** [Bushes] server/straucher.ts; bushes on known land, by kind; `picked` = tiles whose bush is bare this year; `got` = this year's harvest, `feed` = bundles of dried leaves, `worms` = a caterpillar year */
export interface BushesView { n: number; kinds: Record<"berry" | "herb" | "leaf" | "rod", number>; ripe: number; got: Record<"berry" | "herb" | "leaf" | "rod", number>; feed: number; picked: number[]; worms?: true; boxes?: true }
/** [Duck race] server/entenrennen.ts; `at` = middle and radius of the pond, `L` = ducks and how far they are (0..1), `won` = today's winner */
export interface DucksView { n: number; at?: { x: number; y: number; r: number }; today?: true; L?: { name: string; p: number }[]; bets?: number; on?: true; won?: string; best?: { name: string; by: string }; away?: true; net?: true; aways?: number }
/** [Surveyor] server/vermesser.ts; `pct` = houses on the map, `stand` = where the tripod stands, `row` = two neighbours who quarrel, `at` = about which place */
export interface SurveyView { who?: string; pct: number; stones: [number, number][]; stand?: [number, number]; row?: [string, string]; at?: [number, number]; one?: true; rows?: number }
/** [Hillside stage] server/hangbuehne.ts; `rows` = places in the grass, `today` = what is played, `in` = audience */
export interface OpenAirView { n: number; guests: number; rows: [number, number][]; today?: string; on?: true; in?: number; echo?: true; boards?: true; best?: { name: string; n: number }; echoes?: number }
/** [Steam shovel] server/bagger.ts; `at` = where it digs, `hole` = the hole in the wrong garden (`garden` = whose, `pct` = filled in) */
export interface ShovelView { who?: string; name?: string; dug: number; at?: [number, number]; on?: true; hole?: [number, number]; garden?: string; pct?: number; flags?: true; holes?: number }
/** [Ski hill] server/skihuette.ts; `top` = upper end of the slope (the lower one is the door of the hut), `in` = skiers, `cup` = jumps so far today, `slide` = % dug free */
export interface SkiView { who?: string; top?: [number, number]; rides: number; on?: true; snow?: true; in?: number; cup?: number; jump?: { name: string; m: number }; best?: { name: string; m: number }; slide?: number; hay?: string; fence?: true; slides?: number }
/** [Tube mail] server/rohrpost.ts; `to` = ids of the buildings with a tube, `stuck` = index in it, `what` = in the capsule, `at` = name of the building */
export interface TubeView { who?: string; to: string[]; sent: number; on?: true; stuck?: number; what?: string; at?: string; brush?: true; jams?: number }
/** [Cable car] server/seilbahn.ts; `top` = the station and the inn on the hill, `in` = who is in the cabins, `stuck` = minutes until it goes on */
export interface CableView { who?: string; rides: number; guests: number; top?: [number, number]; on?: true; in?: string[]; stuck?: number; crank?: true; stops?: number }
/** [Ferris wheel] server/riesenrad.ts; `in` = who sits in the cabins, `stuck` = minutes until it turns again */
export interface WheelView { who?: string; rides: number; on?: true; in?: string[]; stuck?: number; crank?: true; stops?: number }
/** [Furniture] server/tischler.ts; `made` by the joiner, `own` by their own hands, `n` = pieces in all houses, `wait` = orders */
export type Piece = "bed" | "dresser" | "rocker" | "bench" | "cradle" | "shelf";
export interface FurnitureView { who?: string; made: number; own: number; n: number; wait: number; test?: true; broke?: number }
/** [Swimming hole] server/badestelle.ts; `can` = people who swim, `in` = heads in the water, x and y = the tile at the end of the jetty */
export interface SwimView { can: number; open?: true; in?: number; x?: number; y?: number; best?: string; guard?: true; rescued?: number }
/** [Ice house] server/eiskeller.ts; `stock` in percent, `on` = flavour of the stall that is open now */
export interface IceView { stock: number; scoops: number; cut?: true; on?: string; straw?: true; melted?: number }
/** [Children's camp] server/zeltlager.ts */
export interface CampView { n: number; badges: number; on?: { x: number; y: number; day: number; of: number; kids: number; lead: string }; fire?: true; canvas?: true; storms?: number }
/** [Dentist] server/zahn.ts; `aches` = people with a toothache, `fled` = turned round at the door */
export interface DentistView { who?: string; aches: number; pulled: number; gold: number; fled: number; gas?: true; wrong?: number }
/** [Flying machine] server/flieger.ts; `up` = a flight (shared/flug.ts) that began at minute `from` of the day */
export interface PlaneView { who?: string; best: number; n: number; round?: true; up?: { x: number; y: number; cx: number; cy: number; m: number; from: number }; guest?: string; wreck?: { x: number; y: number; days: number }; pad?: true; crashes?: number }
/** [Circus] server/zirkus.ts; x, y = top left tile of the 5 × 5 meadow while the circus is here */
export interface CircusView { visits: number; seen: number; name?: string; x?: number; y?: number; days?: number; on?: true; bad?: true; lion?: true; gone?: number; stayed?: number; fence?: true }
/** [Steam] server/maschine.ts; `on` = the engine is running */
export interface SteamView { who?: string; days: number; belts: ("mill" | "saw" | "mine")[]; on?: true; cold?: true; shut?: number; strike?: number; rules?: true; bursts?: number }
/** [Coffee] server/kaffee.ts */
export interface CoffeeView { beans: number; cups: number; games: number; players: number; guests?: number; master?: string; best?: string; elo?: number; ban?: number; rule?: true; debts?: number }
/** [Saints] server/heilige.ts */
export interface SaintView { list: { name: string; patron: string; kind: string; x: number; y: number; year: number; visits: number; pilgrims: number; /** until the feast */ days: number }[]; relics: number; splits: number; movement?: string; followers?: number; split?: true }
/** [Water works] server/wasserbau.ts */
export interface CanalView { /** x, y, 1 = footbridge */ path: [number, number, number][]; /** tiles dug */ dug: number; done?: true; /** 0..100 */ share: number; flow: number; silt: number; breaks: number; quarrels: number; lock?: true; brk?: { x: number; y: number; pct: number }; order?: number; ponds?: number; stock?: number; fish?: number }
/** [Animals] server/tiere.ts: what the player can do for animals; `wait` = days until it works again, by "act:building" */
export type AnimalCare = "water" | "fodder" | "heal" | "treat" | "wild";
export interface AnimalView { wait: Record<string, number>; /** farms with murrain */ ill: string[]; n: number }
/** [A day in a life] server/alltag.ts, GET /day?id=: day sheets (m = minute of the day), whom they met today, hopes, diary (newest first) */
export interface DayView { id: string; name: string; writes: boolean; today: { m: number; what: string; at?: string }[]; before: { m: number; what: string; at?: string }[]; met: { id: string; name: string }[]; hopes: string[]; diary: { year: number; day: number; text: string }[] }
/** [Beginnings] server/anfang.ts; absent for an ordinary start */
export interface StartView { land: Landscape; story: Story; goals: { goal: StartGoal; pct: number; done: boolean }[] }
/** [Town] server/stadtleben.ts: quarters, shops, rented rooms, days until the next market day */
export type QuarterKind = "church" | "crafts" | "fields" | "river" | "learned" | "upper";
export type ShopKind = "apothecary" | "bookbinder" | "tailor" | "goldsmith" | "hatter" | "confectioner" | "clockmaker" | "chandler";
export interface TownLifeView { quarters: { kind: QuarterKind; houses: number }[]; shops: { kind: ShopKind; name: string; home: string }[]; rooms: number; rent: number; cap: boolean; unrest: number; market: number }
/** [War] server/krieg.ts: rumours (on = false) or a war between two others; refugees waiting for the council */
export interface WarView { towns?: [string, string]; on: boolean; days: number; soldiers: number; militia: boolean; talks: boolean; waiting: number }
/** [River] server/fluss.ts: something under way on the river; minutes of the world, rows of the map, `n` people on board */
export interface RiverTrip { id: number; kind: "fish" | "raft" | "barge"; boat: number; from: number; until: number; y0: number; y1: number; n: number }
export interface RiverView { boats: number; /** fish in the river, % */ stock: number; caught: number; rafts: number; barge: boolean; ferry: boolean; /** x of the raft on the ferry rope */ raft?: number; landing?: { x: number; y: number; w: number; h: number; row: number }; out: RiverTrip[]; /** rows with a bridge or a ford */ bridges: number[] }
/** [Care] server/fuersorge.ts: foster children (paid by the council), taken in so far, old people who need help, left alone */
export interface CareView { foster: number; paid: number; taken: number; frail: number; alone: number }
/** [Craft] server/obst.ts (growth, health in %, days until the first fruit) and server/meister.ts */
export type FruitKind = "apple" | "pear" | "cherry" | "plum" | "quince" | "walnut";
export interface OrchardView { trees: number; kinds: [FruitKind, number][]; /** collected, not planted yet */ seeds: [FruitKind, number][]; /** seeds a first orchard needs (no orchard yet) */ need?: number; grafted?: boolean; growth: number; health: number; hang: number; jars: number; bears?: number }
export interface CraftView { pots: number; makers: { name: string; what: string; famed: boolean }[]; done: number; order?: { name: string; piece: string; town: string } }
/** [Stage] server/buehne.ts: the players' wagon on the square; `on` = they are performing */
export interface StageView { name: string; x: number; y: number; on: boolean; title: string; days: number }
/** [Monastery] server/kloster.ts */
export interface MonasteryView { people: number; stance: number; open: boolean; visits: number; school: boolean }
/** [Election] server/wahl.ts: who leads the village (popularity −1..1, days left in office), a campaign that is running */
export interface ElectionView { head?: { id: string; name: string; kind: "elder" | "head" | "mayor"; popularity: number; promise?: string; days?: number }; run?: { days: number; cands: { id: string; name: string; camp: string; promise: string }[] }; held: number }
/** [Water] server/wasser.ts: how foul the water is (%), what has been built, days until the cleaning day */
export interface WaterView { foul: number; latrines: boolean; drains: boolean; washhouse: boolean; baths: number; dig?: number }
/** [Table] server/kueche.ts: beehives, barrels, jars of honey, dishes cooked at the inn, dish of the day (world language) */
export interface KitchenView { hives: number; beer: number; honey: number; brewery: boolean; dishes: number; today?: string }
/** [Wild] server/wild.ts: animals in the woods, % of what the land can feed, room for deer, days left of a closed season */
export interface WildView { deer: number; boar: number; hare: number; fox: number; plenty: number; room: number; closed?: number }
/** [Book] GET /away, server/buch.ts: what happened since a visitor was last here, and to the people they follow */
export interface AwayView { T: number; days: number; people: number; born: string[]; died: string[]; left: number; top: { year: number; day: number; text: string }[]; follow: { id: string; name: string; alive: boolean; news: string[] }[] }
/** [Time-lapse] GET /timelapse, server/zeitraffer.ts. Tile codes: g m f w s r a(field) R(road) P(plaza) p(path) ?(unknown). Buildings: x, y, w, h, 0 house 1 farm 2 other 3 site */
export interface TimelapseFrame { /** [Growth] origin of the map then, see WorldMap */ ox?: number; oy?: number; day: number; w: number; h: number; people: number; /** packed: a letter, then how often */ base?: string; /** tile number, code, tile number, code … */ diff?: (number | string)[]; b: number[][]; ev: string[] }
export interface TimelapseView { frames: TimelapseFrame[] }
/** [Horses] server/pferde.ts */
export interface HorseView { horses: number; foals: number; wagons: number; journey?: { town: string; names: string[]; days: number } }
export interface HerdView { cows: number; sheep: number; young: number; /** barns with a murrain */ ill: number; shepherds: number }
/** [Land] exploration + food economy summary for the UI */
/** [Villages] a hamlet or village out in the land (server/weiler.ts) */
export interface VillageOut {
  name: string; x: number; y: number; village: boolean; houses: number; people: number;
  has: ("well" | "chapel" | "market")[];
  /** what comes next: progress of the work (%) or what it waits for (world language) */
  next?: "well" | "chapel" | "market"; pct?: number; need?: string[];
  /** [Village life] */ life?: VillageLife;
}
/** [Village life] server/dorf.ts */
export interface VillageLife { elder?: string; /** what it is known for (world language) */ spec?: string; /** −1..1 what they think of the main village */ mood: number; purse: number; wins: number; state: "pays" | "refuses" | "waived" | "free"; /** gravel road: % built */ road?: number }
/** [Neighbours] server/nachbarn.ts */
export interface TownOut { name: string; side: "east" | "west"; days: number; /** −1..1 what they think of the village */ stance: number; cheap: string; dear: string; pact: boolean; trades: number; emigrants: number; news?: string; /** days until our cart is back */ cart?: number }
/** [Family] server/familie.ts */
export interface KinView { id: string; name: string; age: number; end?: "dead" | "left" }
export interface FamilyView { grandparents: KinView[]; parents: KinView[]; partners: KinView[]; siblings: KinView[]; children: KinView[]; grandchildren: KinView[] }
export interface LandView {
  known: number;           // 0..1 share of the land beyond the old village board that is explored
  fields: number;          // field tiles in total
  newFields: number;       // field tiles cleared from new land
  /** [Growth] map size in tiles, share of the usable land in use (%), largest size reached; share explored and free of dangers (%), number of explorers */ width?: number; height?: number; used?: number; full?: boolean; tamed?: number; explorers?: number;
  farmers: number;
  fieldFactor: number;     // yield per farmer-minute relative to the old balance (land vs. labour)
  ration: 0 | 1 | 2;       // 0 normal, 1 short rations, 2 emergency rations
  reserveDays: number;     // stock / daily consumption
  places: { name: string; kind: PlaceKind; x: number; y: number; /** [Finds] what makes it dangerous (world language), share of the work done to clear it */ hazard?: string; done?: number }[]; // discovered places
  clearing?: { name: string; done: number; total: number };
  grain?: string;          // pending grain purchase (world language)
}

/** drama (server/drama.ts): village rules, common treasury and visible event state */
export interface VillageView {
  treasury: number;        // common treasury, coins
  tax: number;             // weekly levy rate on coins above 30
  strangers: boolean;      // may newcomers settle?
  poorRelief: boolean;     // weekly poor relief from the treasury
  refuseTax: boolean;      // refuse the lord's tax collector next time
  projects: { name: string; progress: number }[];
  built: string[];
  tension: number;         // fate (Schicksal) 0..1
  feuds: number;           // open feuds (feud stage or worse)
  councils?: string;
  priest?: string;
  burning?: string[];      // building ids on fire right now
  charred?: string[];      // burned-down houses awaiting rebuild
  wolves?: { x: number; y: number }[];
}

export interface ChronicleEntry {
  year: number;
  day: number;
  text: string;           // world language
  agentIds: string[];
  kind: "birth" | "death" | "event" | "discovery" | "conflict" | "festival" | "arrival" | "misc"
    | "wesen" // [Being] the higher being: sensing, altar, miracles, oracle words
    | "love"; // [Romance] courtship, break-ups, secret affairs and the gossip about them (server/naehe.ts)
}

export interface AgentDetail {
  id: string;
  age: number;
  memories: string[];     // most recent first, world language, short
  relationships: { id: string; name: string; affinity: number /* -1..1 */; label: string }[];
  /** [Romance] the romance in one line: courting / secret affair / on the way to a date / plan */
  romance?: string;
  beliefs: { topic: string; value: number /* -1..1 */ }[];
  /** knowledge as a process: hypotheses this agent holds */
  ideas?: IdeaView[];
  /** [Life] life goals (active first) and life notes ("apprentice to …", "master smith", "moved here …") */
  goals?: GoalView[];
  lifeNotes?: string[];
  /** [Family] family tree and life story (world language, oldest first) */
  family?: FamilyView; story?: string[];
  /** [Generations] pieces handed down; what people think of the family (−1..1) */ heirlooms?: string[]; familyRep?: number;
  /** drama: reputation -1..1, open feuds, notes like "injured" */
  ruf?: number;
  feuds?: { id: string; name: string; stage: string }[];
  standing?: string[];
  /** [Knowledge & Chronicle] stance in the "what is true?" debate */
  haltung?: "skeptiker" | "hueter";
  /** [Knowledge & Chronicle] writes the village newspaper */
  chronist?: boolean;
  /** [Figures] special figure: badge title, "being" line, fans/foes among the adults */
  figur?: { kind: string; title: string; wesen: string; fans: number; foes: number };
  /** [Figures] camps: "follower of …" / "opponent of …" */
  figurLager?: string[];
  /** [Smithy] tool quality 0..1.15 and text in the world language ("Scythe: worn out") */
  werkzeug?: { q: number; text: string };
  /** [Angel/Demon] influence on this soul: light (Raffael) / shadow (Bartimäus) 0..1, notes in the world language */
  seele?: { light: number; shadow: number; notes: string[] };
  /** [Housing] housing line ("Timber-frame house · 6/7 places") */
  wohnen?: string;
  /** [Leisure] current leisure activity, recent ones, favourite */
  freizeit?: { now?: string; recent: string[]; liebste?: string };
  /** [Guilds] guild memberships (secret ones are marked; the observer sees them) */
  gilden?: { kind: string; name: string; title?: string; secret?: boolean; exposed?: boolean; since?: string }[];
  /** [Development] office, apprenticeship, visitor, migrant */
  entw?: { amt?: string; lehrling?: string; besuch?: string; zugezogen?: boolean };
  /** [Money] household goods, liking, habits, ribbons/jewellery, the lord's envoy */
  geld?: { haus?: string; vorlieben?: string; gewohnheit?: string; besitz?: string; gast?: string };
}

/** [Life] a life goal as shown in the agent panel */
export interface GoalView {
  kind: string;
  text: string;            // world language
  progress: number;        // 0..1
  state: "aktiv" | "erreicht" | "gescheitert" | "aufgegeben";
  note?: string;
}

export interface IdeaView {
  id: string;
  text: string;            // statement in the world language
  conf: number;            // -1..1
  status: "vermutet" | "überzeugt" | "zweifelt" | "verworfen";
  tests: number;
  successes: number;
  /** god view: is it actually true in this world? */
  truth?: boolean;
}

// ---------- Messages ----------
export type ServerMsg =
  | { type: "init"; lang: Lang; map: WorldMap; buildings: Building[]; agents: AgentInfo[]; time: WorldTime; stats: Stats; chronicle: ChronicleEntry[]; zeitung?: ZeitungIssue[]; dead?: DeadInfo[] } // [Search] dead: the departed, for the search
  /** stats: only the entries that changed since the last tick (server/main.ts slimTick); gone: entries that no longer exist */
  | { type: "tick"; time: WorldTime; agents: AgentState[]; stats: Partial<Stats>; gone?: string[] } // slim ticks: parts of states, see takt.ts
  | MapPatch // [Small updates] shared/karte.ts: what changed on the map, for everybody who already has it
  | { type: "agentAdded"; agent: AgentInfo }
  | { type: "agentDied"; id: string; cause: string }
  | { type: "chronicle"; entry: ChronicleEntry }
  | { type: "agentDetail"; detail: AgentDetail }
  | { type: "next"; all: { k: string; need: string[] }[] } // [What comes next] the whole list, on request
  | { type: "godAuth"; ok: boolean }   // [God password]
  // [Knowledge & Chronicle] a new issue of the village newspaper (the init message carries the last ones in `zeitung`)
  | { type: "zeitung"; issue: ZeitungIssue }
  // [Land] the explored-tiles mask changed (same encoding as WorldMap.known)
  | { type: "fog"; known: string }
  // [Paths] the trodden paths changed (same encoding as WorldMap.trodden)
  | { type: "paths"; trodden: number[] }
  // [Houses] one house changed its look (renovation, decoration, decay): the client rebuilds only this house
  | { type: "houseLook"; id: string; look: HouseLook }
  // [Transport] a cart sets off (client animates it along the path); a soft heart above a house (server/naehe.ts)
  | { type: "cart"; cart: CartTrip }
  | { type: "heart"; building: string; secret?: boolean } // secret: an affair (violet hearts)
  // [Monthly report] a monthly report was written or updated (server/monatsbericht.ts); the client fetches GET /reports/<id>
  | { type: "bericht"; id: string; title: string }
  // [Housing] one building changed (stufe, capacity, construction progress) or was added: the client replaces/rebuilds only it
  | { type: "building"; building: Building }
  // [Saves] reply to saveList / after a save or delete: all named saves, newest first
  | { type: "saves"; saves: SaveMeta[]; llmDebug?: number } // [LLM debug] current level (0..2)
  // [Saves] outcome of saveGame / deleteSave / loadGame / newGame. For load/new with ok the server restarts (see "restarting").
  | { type: "gameOp"; op: "save" | "delete" | "load" | "new"; ok: boolean; error?: GameOpError }
  // [Saves] the server is about to restart into another world: the client reloads the page once it is back
  | { type: "restarting" };

/** [Saves] metadata stored next to every named save (data/saves/<name>.meta.json) */
export interface SaveMeta {
  name: string;
  savedAt: number;    // real time, ms since epoch
  lang: Lang;
  seed: number;
  year: number;       // village date
  day: number;        // 1..DAYS_PER_YEAR
  season: Season;
  population: number; // living inhabitants
}
export type GameOpError = "name" | "missing" | "io" | "lang";

/** [Transport] one cart trip (server/transport.ts). The client moves the cart along `path` in `dur` village minutes. */
export interface CartTrip {
  id: number;
  /** hand = wheelbarrow/handcart with a pusher, ox = ox cart with a carter */
  kind: "hand" | "ox" | "horse";
  load: "ore" | "charcoal" | "logs" | "grain" | "flour" | "iron" | "tools" | "nails";
  /** tile-centre waypoints, flat [x0, y0, x1, y1, …] */
  path: number[];
  /** duration in village minutes */
  dur: number;
  /** label for the tooltip in the world language, e.g. "Ore to the smithy" */
  label?: string;
}

/** [Houses] persistent look of a house (server/houses.ts). Base style (roof shape, colours, …) is derived
 *  deterministically on the client from the building id + `tier`; these fields are the changes on top. */
export interface HouseLook {
  /** wealth class of the household when the style was set: 0 poor (thatch), 1 plain, 2 good, 3 wealthy (stone, slate) */
  tier: 0 | 1 | 2 | 3;
  /** owner family (surname) */
  family?: string;
  /** year built (0 = before the chronicle began) */
  built?: number;
  /** 0..1 state of repair (moss, darker colours, broken shutters below ~0.5) */
  condition: number;
  /** storeys (undefined = derived from the seed) */
  floors?: 1 | 2;
  /** roof upgraded (thatch → tile) */
  roof?: "ziegel" | "schiefer";
  /** [Homes] improvements by a tradesperson: dach (new roof) | ofen (stove) | fenster (bigger windows) */
  extras?: ("dach" | "ofen" | "fenster")[];
  /** [Homes] it rains in until somebody mends the roof */
  leak?: true;
  /** repaint counter: changes shutter/door colours */
  paint?: number;
  flowers?: boolean;
  /** annexes: schuppen | stall | anbau | backofen | holz */
  annex?: string[];
  /** plot extras added later: garten | obstbaum | bank | brunnen | beet */
  plot?: string[];
  /** guild sign: schmied | baecker | wirt | heiler | weber | jaeger | mueller | haendler | holz | gelehrt */
  sign?: string;
  /** temporary decoration: trauer (black crepe) | kranz | girlande | taufe; until = absolute village day */
  deco?: { kind: string; until: number }[];
  /** last changes, newest first (world language) */
  log?: { y: number; d: number; t: string }[];
  /** work in progress (shown in the panel) */
  work?: string;
}

/** [Knowledge & Chronicle] one weekly issue of the village newspaper (e.g. "The Village Herald") */
export interface ZeitungIssue {
  nr: number;
  year: number;
  day: number;
  /** newspaper name, e.g. "The Village Herald" */
  paper: string;
  /** headline of the issue */
  title: string;
  author: string;
  authorId?: string;
  articles: { head: string; text: string; kind: "bericht" | "meinung" }[];
  /** written by the language model (false = template fallback) */
  ai?: boolean;
  /** [Photographer] the picture on the front page */
  pic?: PhotoPic;
}

export type GodEvent = "harvest_fail" | "stranger" | "storm" | "festival" | "plague" | "new_priest" | "found_purse"
  // positive counterparts to the negative events (same order as the god buttons: every - has its +)
  | "harvest_bless" | "fair_weather" | "healing"
  | "house_rebuilt" | "flood_silt" | "good_hunt" | "child_found" | "thief_repents" | "tax_relief" | "inheritance_settled" | "unity_sermon" | "gilde_frieden"
  | "poachers" | "rare_bloom" | "express_stuck" | "relay_day" // [Country]
  | "sandstorm" | "lost_city" | "camels_loose" | "great_caravan" // [Desert] [Far trade]
  | "spring_tide" | "whales_come" | "rocks_fall" | "eagle_year" // [Coast] [Mountains]
  | "horse_bolts" | "wild_herd" | "grass_fire" | "green_flush" | "pig_eats" | "black_gold" // [Plains] [Deep forest]
  | "caterpillar_year" | "berry_year" | "wall_falls" | "many_hands" | "house_stuck" | "moving_day" | "pond_leaks" | "good_earth" | "own_door" | "good_find" | "ducks_away" | "duck_race" | "two_maps" | "new_map" | "echo_answers" | "open_air" | "wrong_garden" | "big_dig" // [Rebuilding] [Earthworks] [Salvage yard] [Duck race] [Surveyor] [Hillside stage] [Steam shovel]
  | "geld_erlass" | "geld_reparatur" | "geld_ausbau"
  | "frost" | "thaw" | "drought" | "rain" | "robbers" | "robbers_gone" // [Seasons] [Order]
  | "boat_accident" | "big_catch" | "blight" | "fruit_year" // [River] [Craft]
  | "scandal" | "trusted" | "foul_water" | "clean_spring" | "sour_beer" | "good_brew" | "boars" | "game_returns" // [Election] [Water] [Table] [Wild]
  | "runaway" | "homecoming" | "grave_matter" | "comfort" | "unrest" | "great_market" | "war" | "peace" | "shipwreck" | "rich_voyage" | "cave_in" | "rich_vein" | "bank_run" | "debt_relief" | "banned_book" | "good_read" | "hungry_daughter" | "daughter_feast" | "prejudice" | "welcome_feast" | "sabotage" | "fair_play" | "scaffold_falls" | "masterstroke" | "heresy" | "great_debate" | "quack" | "wonder_doctor" | "burglary" | "quiet_night" | "mad_dog" | "litter" | "old_curse" | "golden_find" | "cutpurses" | "fair_days" | "explosion" | "breakthrough" | "false_relic" | "saints_day" | "dam_break" | "full_ponds" | "vinegar" | "grand_vintage" | "lost_mail" | "good_news" | "thin_ice" | "first_snow" | "false_prophet" | "star_shower" | "museum_theft" | "great_exhibition" | "spring_dries" | "spring_gushes" | "band_splits" | "grand_concert" | "moths" | "new_fashion" | "slugs" | "blossom_year" | "mountain_fog" | "mountain_rescue" | "false_suspicion" | "riddle_solved" | "coffee_ban" | "grandmaster" | "faked_results" | "proof_found" | "wrong_forecast" | "perfect_forecast" | "highwaymen" | "noble_guest" | "gold_swindler" | "grand_fireworks" | "scandal_portrait" | "masterpiece" | "boiler_bursts" | "steam_holiday" | "frame_falls" | "helping_hands" | "crew_asleep" | "crew_heroes" | "falcon_lost" | "falcon_queen" | "derailment" | "royal_train" | "gas_leak" | "balloon_day" | "stage_flop" | "standing_ovation" | "cashbox_empty" | "golden_year" | "garbled_telegram" | "good_wire" | "ghost_picture" | "picture_day" | "match_brawl" | "cup_win" | "bed_bugs" | "famous_guest" | "lion_loose" | "grand_gala" | "lost_on_trip" | "great_find" | "angry_swarm" | "honey_year" | "lantern_fire" | "night_of_wishes" | "bike_crash" | "record_ride" | "zoo_escape" | "zoo_birth" | "blackout" | "festival_of_lights" | "wrong_mushroom" | "mushroom_year" | "spoiled_cellar" | "golden_wheel" | "teachers_quarrel" | "bright_evening" | "beaver_flood" | "beaver_family" | "green_batch" | "rose_soap" | "weak_brine" | "white_gold" | "rag_thieves" | "fine_paper" | "cracked_bell" | "bell_rings" | "insulted_guest" | "toy_day" | "overheard_call" | "far_call" | "film_fire" | "box_office_hit" | "tram_crash" | "free_rides" | "roof_leak" | "mended_roofs" | "night_raid" | "giant_pumpkin" | "lost_heirloom" | "attic_treasure" | "bad_haircut" | "new_hairdo" | "false_report" | "golden_hour" | "car_in_pond" | "grand_tour" | "broken_chair" | "new_furniture" | "river_rescue" | "perfect_dive" | "ice_melts" | "ice_cream_day" | "camp_storm" | "campfire_night" | "wrong_tooth" | "golden_smile" | "crash_landing" | "loop_flight" | "branch_breaks" | "secret_club" | "prank_too_far" | "lantern_parade" | "scandal_novel" | "reading_fever" | "cake_collapses" | "cake_for_all" | "boat_tips" | "park_concert" | "wheel_stops" | "night_of_lights" | "gondola_stops" | "summit_day" | "loaves_mixed" | "cake_day" | "bought_fish" | "fishing_contest" | "clock_wrong" | "gift_hour" | "vine_takes_over" | "night_bloom" | "false_headline" | "exclusive" | "steamer_aground" | "moonlight_trip" | "wrong_elder" | "scarecrow_day" | "cart_rolls" | "free_ice" | "wrong_patient" | "all_healthy" | "wrong_culprit" | "case_closed" | "snow_slide" | "ski_cup" | "capsule_stuck" | "express_day" | "vat_overflows" | "chocolate_day" | "capsule_lost" | "capsule_open" | "one_umbrella" | "lost_found" | "runaway_cart" | "cart_race" | "nest_on_chimney" | "stork_luck" | "pipe_bursts" | "free_water" | "wrong_face" | "fountain_day" | "lost_in_maze" | "maze_prize" | "one_too_few" | "nursery_song" | "raft_breaks" | "raft_race" | "wrong_letter" | "pen_friend" | "lamp_out" | "bright_lamp" | "lift_stops" | "sale_day" | "fly_on_lens" | "new_star" | "brush_stuck" | "lucky_button" | "kite_in_tower" | "good_wind" | "red_sock" | "soap_day" | "tunnel_caves_in" | "bridge_day" // [Newcomers] [Rival town] [Great works] [School of thought] [Medicine] [After dark] [Harbour] [Deep mine] [Lending] [Printing] [Daughter village] [Youth] [Petitions] [Town] [War]
  // drama (server/drama.ts)
  | "fire" | "wolves" | "flood" | "traders" | "tax_collector" | "preacher" | "inheritance" | "missing_child" | "theft" | "council"
  // [Figures] send a special figure now (server/figures.ts)
  | "fig_chaot" | "fig_philosoph" | "fig_mathematiker" | "fig_esoteriker"
  // [Angel/Demon] send Raffael / Bartimäus (server/figures.ts + server/seelen.ts); make them act now
  | "fig_engel" | "fig_daemon" | "seelen_raffael" | "seelen_bartimaeus"
  // [Being] strengthen / weaken / awaken the higher being (server/wesen.ts)
  | "wesen_staerken" | "wesen_schwaechen" | "wesen_erwecken"
  // [Guilds] found the next guild, expose the thieves, a contract for the Witwenmacher, a breakthrough at the Kollegium
  | "gilde_gruenden" | "gilde_diebe" | "gilde_auftrag" | "gilde_durchbruch"
  // [Development] caravan now / next discovery / finish (or start) a project / grant town rights (or elect)
  | "entw_karawane" | "entw_entdeckung" | "entw_projekt" | "entw_stadtrecht"
  // [Money] the lord's envoy now (or the next escalation) / a festival paid by the treasury / storm damage to a council work
  | "geld_zins" | "geld_fest" | "geld_schaden"
  // [Romance] the selected person courts their best-fitting friend now (server/naehe.ts godCourt)
  | "romance_friend" | "romance_date_now"
  // [Romance] a night of love at 22:00: every couple meets, every married couple shares a night, everybody without a partner looks for one (server/naehe.ts godLoveNight)
  | "romance_night";

export type ClientMsg =
  | { type: "setSpeed"; speed: number }   // 0 (pause), 1, 10, 60, 600
  | { type: "inspect"; id: string }       // server replies with agentDetail
  | { type: "god"; event: GodEvent; pw?: string; target?: string }   // [God password] pw required by the server; target = selected agent for person events
  | { type: "next" }                    // [What comes next] asks for the whole list
  | { type: "godAuth"; pw: string }                  // [God password] server answers with godAuth ok
  // [Saves] all need the god password; the server answers with saves / gameOp (or godAuth ok=false, ctx "game")
  | { type: "saveList" }
  | { type: "llmDebug"; level: number }  // [LLM debug] 0 off, 1 requests, 2 deep; answered with saves
  | { type: "saveGame"; name: string }
  | { type: "deleteSave"; name: string }
  | { type: "loadGame"; name: string }              // restarts the server into that save
  | { type: "petitions"; on: boolean }            // [Petitions] the setting (off by default)
  | { type: "answer"; id: number; choice: string } // [Petitions] the player's answer
  | { type: "animal"; act: AnimalCare; at?: string } // [Animals] only while petitions are on
  | { type: "newGame"; lang: Lang; seed?: number; start?: Start }; // restarts the server into a fresh village (random seed if absent)

// ---------- [Monthly report] monthly report of innovations (server/monatsbericht.ts, GET /reports, /reports/<id>) ----------
export interface BerichtItem { text: string; tag?: "neu" | "weg" | "plus" | "minus" | "info" }
export interface BerichtSection { key: string; title: string; items: BerichtItem[] }
/** something the villagers only TALK about (LLM dialogues) that does not exist in the simulation */
export interface BerichtGerede { term: string; art?: string; was: string; n: number; example?: string }
export interface Bericht {
  id: string;                       // "6-08" or "6-08-rueckblick"
  kind: "monat" | "rueckblick" | "jahr" | "quartal" | "wesen"; // [Season report] every season since 2026-12-29, "jahr" and "monat" are older ones; [Being report] live report about the being
  title: string;
  year: number; month: number; monthName: string;
  fromDay: number; toDay: number;   // absolute village days
  dateLabel: string;
  intro: string; introAi: boolean; introTemplate?: string;
  sections: BerichtSection[];
  facts: { label: string; value: string }[];
  gerede: {
    /** ki = LLM evaluated; aus = no AI; ausstehend = LLM call running; keine = no dialogues; fehler = LLM failed */
    status: "regel" | "ki" | "aus" | "ausstehend" | "keine" | "fehler";
    items: BerichtGerede[];
    /** watch-list keyword counts (dialogues mentioning the term) */
    counts: { term: string; n: number; example?: string }[];
    dialogues: number;
  };
  created: number;
}
export interface BerichtIndexEntry { id: string; kind: Bericht["kind"]; title: string; year: number; month: number; dateLabel: string; toDay: number; ai: boolean }
