// TheCity mock simulation.
// Rules-first: needs, temperament, conscience and beliefs are numbers that drive behaviour in code.
// Speech is template based for now (later: local LLM for dialogue, value model for decisions).
import { C } from "./text/chronist.ts";
import {
  DAYS_PER_YEAR, MINUTES_PER_DAY, REAL_SECONDS_PER_VILLAGE_MINUTE,
  type Activity, type AgentDetail, type AgentInfo, type AgentState, type Building, type BuildingKind,
  type ChronicleEntry, type Emotion, type GodEvent, type Job, type Needs, type Season, type ServerMsg,
  type Stats, type Temperament, type WorldMap, type WorldTime,
} from "../shared/protocol.ts";
import { LANG, type Lang } from "../shared/i18n.ts";
import { landOf } from "../shared/landscape.ts"; // [Landscapes]
import { Rng, clamp, r2, r3 } from "./rng.ts";
import { astar } from "./astar.ts";
import { generateWorld, houseFamily, PLAZA, SURNAMES } from "./world.ts";
import { conscienceCurve, DIALOGUE_WAIT_MS, type AIBrain, type Script } from "./ai/brain.ts";
import { Knowledge, type Idea } from "./knowledge.ts";
import { Monatsbericht, type BerichtSave } from "./monatsbericht.ts"; // [Monthly report] monthly report of innovations
import { Life, type LifeAgent } from "./life.ts"; // [Life] goals, migration, apprenticeship, festivals, money flows
import { Drama, type DramaSave } from "./drama.ts";
import { Chronik, type ChronikSave } from "./newspaper.ts"; // [Knowledge & Chronicle] novelty chronicle + village gazette
import { Land, type LandSave } from "./land.ts"; // [Land] bigger world, exploration, fields, food economy
import { Smithy, type SmithySave } from "./smithy.ts"; // [Smithy] charcoal burner, ore mine, iron, tools, nails, spears
import { Economy, type EconomySave } from "./economy.ts"; // [Economy] goods store, fields, mill/bakery, labour market
import { Figures, type FiguresSave } from "./figures.ts"; // [Figures] special figures (jester, philosopher, mathematician, mystic)
import { Houses, type HousesSave } from "./houses.ts"; // [Houses] individual houses, renovations by the inhabitants
import { Seelen, type SeelenSave } from "./seelen.ts"; // [Angel/Demon] Raffael & Bartimäus, scales of souls
import { Transport } from "./transport.ts"; // [Transport] work sites as buildings, carts
import { Naehe, type NaeheSave } from "./naehe.ts"; // [Transport] [Romance] couples, courtship, affairs, hearts and the gossip about them
import { Wohnen, type WohnenSave } from "./wohnen.ts"; // [Housing] housing tiers, households, construction sites, population
import { Freizeit, type FreizeitAgent } from "./freizeit.ts"; // [Leisure] boredom + leisure activities
import { Wesen, type WesenSave } from "./wesen.ts"; // [Being] the higher being, its altar, wishes, miracles, oracle
import { Gilden, type GildenSave } from "./gilden.ts"; // [Guilds] guilds + the Collegium in the Mist
import { Forst, type ForstSave } from "./forst.ts"; // [Forest]
import { Weiler, type WeilerSave } from "./weiler.ts"; // [Villages]
import { Krankheit, type KrankSave } from "./krankheit.ts"; // [Illness]
import { Herde, type HerdeSave } from "./herde.ts"; // [Herds]
import { Dorf, type DorfSave } from "./dorf.ts"; // [Village life]
import { Nachbarn, type NachbarnSave } from "./nachbarn.ts"; // [Neighbours]
import { Familie, type FamilieSave } from "./familie.ts"; // [Family]
import { Erben, type ErbenSave } from "./erben.ts"; // [Generations]
import { Jahreszeiten, type JahrSave } from "./jahreszeiten.ts"; // [Seasons]
import { Ordnung, type OrdnungSave } from "./ordnung.ts"; // [Order]
import { Recht, type RechtSave } from "./recht.ts"; // [Law]
import { Pfade, type PfadeSave } from "./pfade.ts"; // [Paths]
import { Leerstand, type LeerSave } from "./leerstand.ts"; // [Abandoned]
import { Sagen, type SagenSave } from "./sagen.ts"; // [Culture]
import { Reife } from "./reife.ts"; // [Maturity]
import { AWAY, Pferde, type PferdeSave } from "./pferde.ts"; // [Horses]
import { BOAT, Fluss, type FlussSave } from "./fluss.ts"; // [River]
import { Fuersorge, type SorgeSave } from "./fuersorge.ts"; // [Care]
import { Obst, type ObstSave } from "./obst.ts"; // [Craft]
import { Meister, type MeisterSave } from "./meister.ts"; // [Craft]
import { Buehne, type BuehneSave } from "./buehne.ts"; // [Stage]
import { Kloster, type KlosterSave } from "./kloster.ts"; // [Monastery]
import { Wahl, type WahlSave } from "./wahl.ts"; // [Election]
import { Jugend, type JugendSave } from "./jugend.ts"; // [Youth]
import { Bitten, type BittenSave } from "./bitten.ts"; // [Petitions]
import { Tiere, type TiereSave } from "./tiere.ts"; // [Animals]
import { Alltag, type AlltagSave } from "./alltag.ts"; // [A day in a life]
import { Hafen, type HafenSave } from "./hafen.ts"; // [Harbour]
import { Schacht, type SchachtSave } from "./schacht.ts"; // [Deep mine]
import { Kredit, type KreditSave } from "./kredit.ts"; // [Lending]
import { Druck, type DruckSave } from "./druck.ts"; // [Printing]
import { Tochter, type TochterSave } from "./tochter.ts"; // [Daughter village]
import { Fremde, type FremdeSave } from "./fremde.ts"; // [Newcomers]
import { Rivale, type RivaleSave } from "./rivale.ts"; // [Rival town]
import { Grosswerk, type GrosswerkSave } from "./grosswerk.ts"; // [Great works]
import { Denker, type DenkerSave } from "./denker.ts"; // [School of thought]
import { Heiler, type HeilerSave } from "./heiler.ts"; // [Medicine]
import { Nacht, type NachtSave } from "./nacht.ts"; // [After dark]
import { Gefaehrten, type GefaehrtenSave } from "./gefaehrten.ts"; // [Companions]
import { Grabung, type GrabungSave } from "./grabung.ts"; // [Beneath]
import { Messe, type MesseSave } from "./messe.ts"; // [Great fair]
import { Erfinder, type ErfinderSave } from "./erfinder.ts"; // [Inventors]
import { Heilige, type HeiligeSave } from "./heilige.ts"; // [Saints]
import { Wache, type WacheSave } from "./wache.ts"; // [Watch room]
import { Wasserbau, type WasserbauSave } from "./wasserbau.ts"; // [Water works]
import { Keller, type KellerSave } from "./keller.ts";
import { Post, type PostSave } from "./post.ts";
import { Winter, type WinterSave } from "./winter.ts";
import { Himmel, type HimmelSave } from "./himmel.ts";
import { Museum, type MuseumSave } from "./museum.ts";
import { Therme, type ThermeSave } from "./therme.ts";
import { Musik, type MusikSave } from "./musik.ts";
import { Mode, type ModeSave } from "./mode.ts";
import { Garten, type GartenSave } from "./garten.ts";
import { Eremit, type EremitSave } from "./eremit.ts";
import { Raetsel, type RaetselSave } from "./raetsel.ts";
import { Kaffee, type KaffeeSave } from "./kaffee.ts";
import { Akademie, type AkademieSave } from "./akademie.ts"; // [Academy]
import { Wetterwarte, type WetterSave } from "./wetterwarte.ts"; // [Weather house]
import { Kutsche, type KutscheSave } from "./kutsche.ts"; // [Coach]
import { Alchemie, type AlchemieSave } from "./alchemie.ts"; // [Alchemy]
import { Maler, type MalerSave } from "./maler.ts"; // [Studio]
import { Maschine, type MaschineSave } from "./maschine.ts"; // [Steam]
import { Chronist } from "./chronist.ts";
import { Richtfest, type RichtfestSave } from "./richtfest.ts"; // [Raising]
import { Feuerwehr, type FeuerwehrSave } from "./feuerwehr.ts"; // [Fire crew]
import { Falken, type FalkenSave } from "./falken.ts"; // [Working animals]
import { Eisenbahn, type EisenbahnSave } from "./eisenbahn.ts"; // [Railway]
import { Gaslicht, type GaslichtSave } from "./gaslicht.ts"; // [Gas light]
import { Theater, type TheaterSave } from "./theater.ts"; // [Theatre]
import { Kasse, type KasseSave } from "./kasse.ts"; // [Mutual fund]
import { Telegraf, type TelegrafSave } from "./telegraf.ts"; // [Telegraph]
import { Photo, type PhotoSave } from "./photo.ts"; // [Photographer]
import { Ballspiel, type BallspielSave } from "./ballspiel.ts"; // [Ball club]
import { Hotel, type HotelSave } from "./hotel.ts"; // [Grand hotel]
import { Zirkus, type ZirkusSave } from "./zirkus.ts"; // [Circus]
import { Ausflug, type AusflugSave } from "./ausflug.ts"; // [School trips]
import { Imker, type ImkerSave } from "./imker.ts"; // [Beekeeper]
import { Nachtmarkt, type NachtmarktSave } from "./nachtmarkt.ts"; // [Night market]
import { Rad, type RadSave } from "./rad.ts"; // [Bicycles]
import { Zoo, type ZooSave } from "./zoo.ts"; // [Little zoo]
import { Strom, type StromSave } from "./strom.ts"; // [Electric light]
import { Pilze, type PilzeSave } from "./pilze.ts"; // [Mushrooms]
import { Kaeserei, type KaeseSave } from "./kaeserei.ts"; // [Dairy]
import { Abendschule, type AbendSave } from "./abend.ts"; // [Evening classes]
import { Biber, type BiberSave } from "./biber.ts"; // [Beavers]
import { Seifensieder, type SeifeSave } from "./seife.ts"; // [Soap maker]
import { Saline, type SalzSave } from "./salz.ts"; // [Salt works]
import { Papiermuehle, type PapierSave } from "./papier.ts"; // [Paper mill]
import { Glockengiesser, type GlockeSave } from "./glocke.ts"; // [Bell foundry]
import { Spielzeug, type SpielzeugSave } from "./spielzeug.ts"; // [Toys]
import { Telefon, type TelefonSave } from "./telefon.ts"; // [Telephone]
import { Kino, type KinoSave } from "./kino.ts"; // [Moving pictures]
import { Tram, type TramSave } from "./tram.ts"; // [Tram]
import { Handwerk, type HandwerkSave } from "./handwerk.ts"; // [Homes]
import { Lauben, type LaubenSave } from "./lauben.ts"; // [Allotments]
import { Flohmarkt, type FlohSave } from "./flohmarkt.ts"; // [Flea market]
import { Barbier, type BarbierSave } from "./barbier.ts"; // [Barber]
import { Radio, type RadioSave } from "./radio.ts"; // [Radio]
import { Auto, type AutoSave } from "./auto.ts"; // [Motor car]
import { Tischler, type TischlerSave } from "./tischler.ts"; // [Furniture]
import { Badestelle, type BadeSave } from "./badestelle.ts"; // [Swimming hole]
import { Eiskeller, type EisSave } from "./eiskeller.ts"; // [Ice house]
import { Zeltlager, type LagerSave } from "./zeltlager.ts"; // [Children's camp]
import { Zahn, type ZahnSave } from "./zahn.ts"; // [Dentist]
import { Flieger, type FliegerSave } from "./flieger.ts"; // [Flying machine]
import { Wunsch, type WunschSave } from "./wunsch.ts"; // [Wish list]
import { Zaun } from "./zaun.ts"; // [Fences]
import { BODEN, Gelaende, type GelaendeSave } from "./gelaende.ts"; // [Ground]
import { Baumhaus, type BaumSave } from "./baumhaus.ts"; // [Tree house]
import { Kuerbisnacht, type KuerbisSave } from "./kuerbisnacht.ts"; // [Pumpkin night]
import { Leihbuch, type LeihSave } from "./leihbuch.ts"; // [Lending library]
import { Konditorei, type TorteSave } from "./konditorei.ts"; // [Pastry shop]
import { Stadtpark, type ParkSave } from "./stadtpark.ts"; // [Town park]
import { Riesenrad, type RieseSave } from "./riesenrad.ts"; // [Ferris wheel]
import { Seilbahn, type SeilSave } from "./seilbahn.ts"; // [Cable car]
import { Backofen, type OfenSave } from "./backofen.ts"; // [Village oven]
import { Angeln, ON_TUG, type AngelSave } from "./angeln.ts"; // [Tug ferry] [Fishing contest]
import { Uhrmacher, type UhrSave } from "./uhrmacher.ts"; // [Clockmaker]
import { Palmenhaus, type PalmeSave } from "./palmenhaus.ts"; // [Palm house]
import { Redaktion, type PresseSave } from "./redaktion.ts"; // [Newspaper office]
import { Raddampfer, type DampfSave } from "./raddampfer.ts"; // [Paddle steamer]
import { Vogelscheuchen, type ScheucheSave } from "./vogelscheuche.ts"; // [Scarecrows]
import { Eiswagen, type WagenSave } from "./eiswagen.ts"; // [Ice cream cart]
import { Tierarzt, type VetSave } from "./tierarzt.ts"; // [Vet]
import { Detektei, type DetektivSave } from "./detektei.ts"; // [Detective]
import { Skihuette, type SkiSave } from "./skihuette.ts"; // [Ski hill]
import { Umbau, type UmbauSave } from "./umbau.ts"; // [Rebuilding]
import { Erdbau, type ErdbauSave } from "./erdbau.ts"; // [Earthworks]
import { Altbauhof, type AltbauSave } from "./altbauhof.ts"; // [Salvage yard]
import { Entenrennen, type EntenSave } from "./entenrennen.ts"; // [Duck race]
import { Straeucher, type StrauchSave } from "./straucher.ts"; // [Bushes]
import { Plaene, type PlansSave } from "./plaene.ts"; // [Plans]
import { Natur, type NaturSave } from "./natur.ts"; // [Country]
import { Hausbuch, type HausbuchSave } from "./hausbuch.ts"; // [Building book]
import { Verbund, type VerbundSave } from "./verbund.ts"; // [Country]
import { Wueste, type WuesteSave } from "./wueste.ts"; // [Desert]
import { Rast, type RastSave } from "./rast.ts"; // [Far trade]
import { Kueste, type KuesteSave } from "./kueste.ts"; // [Coast]
import { Gebirge, type GebirgeSave } from "./gebirge.ts"; // [Mountains]
import { Weite, type WeiteSave } from "./weite.ts"; // [Plains]
import { Tiefwald, type TiefwaldSave } from "./tiefwald.ts"; // [Deep forest]
import { Vermesser, type MessSave } from "./vermesser.ts"; // [Surveyor]
import { Hangbuehne, type HangSave } from "./hangbuehne.ts"; // [Hillside stage]
import { Bagger, type BaggerSave } from "./bagger.ts"; // [Steam shovel]
import { Rohrpost, type RohrSave } from "./rohrpost.ts"; // [Tube mail]
import { Schokofabrik, type SchokoSave } from "./schokofabrik.ts"; // [Chocolate factory]
import { Zeitkapsel, type KapselSave } from "./zeitkapsel.ts"; // [Time capsule]
import { Fundbuero, type FundSave } from "./fundbuero.ts"; // [Lost property]
import { IN_CART, Seifenkiste, type KisteSave } from "./seifenkiste.ts"; // [Soapbox race]
import { Storchennest, type StorchSave } from "./storchennest.ts"; // [Stork nest]
import { Wasserturm, type TurmSave } from "./wasserturm.ts"; // [Water tower]
import { Bildhauer, type BildSave } from "./bildhauer.ts"; // [Sculptor and fountain]
import { Irrgarten, type IrrSave } from "./irrgarten.ts"; // [Hedge maze]
import { Kinderstube, type StubenSave } from "./kinderstube.ts"; // [Day nursery]
import { Flossrennen, ON_RAFT, type FlossSave } from "./flossrennen.ts"; // [Raft race]
import { Flaschenpost, type FlaschenSave } from "./flaschenpost.ts"; // [Message in a bottle]
import { Signalturm, type SignalSave } from "./signalturm.ts"; // [Signal tower]
import { Kaufhaus, type KaufSave } from "./kaufhaus.ts"; // [Department store]
import { Sternwarte, type SternSave } from "./sternwarte.ts"; // [Observatory]
import { Feger, type FegerSave } from "./feger.ts"; // [Chimney sweep]
import { Drachentag, type DrachenSave } from "./drachentag.ts"; // [Kite day]
import { Waschtag, type WaschSave } from "./waschtag.ts"; // [Wash day]
import { Gespraech, type Aim, type TalkSave } from "./gespraech.ts"; // [Talk]
import { Stege, type StegeSave } from "./stege.ts"; // [Crossings]
import { Muehlgraben } from "./muehlgraben.ts"; // [Mill race]
import { Naechste } from "./naechste.ts"; // [What comes next]
import { Anfang, type AnfangSave } from "./anfang.ts"; // [Beginnings]
import { Stadtleben, type StadtlebenSave } from "./stadtleben.ts"; // [Town]
import { Krieg, type KriegSave } from "./krieg.ts"; // [War]
import { Wasser, type WasserSave } from "./wasser.ts"; // [Water]
import { Kueche, type KuecheSave } from "./kueche.ts"; // [Table]
import { Wild, type WildSave } from "./wild.ts"; // [Wild]
import { Buch, type BuchSave } from "./buch.ts"; // [Book]
import { Zeitraffer, type RafferSave } from "./zeitraffer.ts"; // [Time-lapse]
import { Entwicklung, type EntwSave } from "./entwicklung.ts"; // [Development] knowledge tree, major projects, apprentices, strangers, town charter
import { Geld, type GeldSave } from "./geld.ts"; // [Money] upkeep, liege lord, festivals & endowments, consumer goods
import { llmView } from "./ai/llm.ts"; // [LLM stats]
import { EMOTION_LABEL, FEMALE, JOB_LABEL, MALE, STRANGER_SURNAMES, SEASON_LABEL, speak, toneOf, habitOf, type Topic } from "./speech.ts";
import { HABIT } from "./text/speech.ts";
import { T, isDeparture } from "./text/sim.ts";

// ---------------------------------------------------------------- types

type Carry = AgentState["carrying"];
interface Pt { x: number; y: number }

/** [Transport] off the road a load is this much more trouble; what fits into a pocket or a belt is no load */
const HAUL = 4, LIGHT = new Set<Carry>(["coins", "tools"]);
export interface Task {
  kind: string;
  activity: Activity;          // while doing
  intentWalk: string;
  intentDo: string;
  dest?: Pt;                   // tile (integer) to walk to; undefined = stay
  enter?: string;              // building id: be "inside" on arrival
  duration: number;            // village minutes after arrival
  until?: number;              // absolute end (set on arrival)
  wander?: { tiles: Pt[]; next: number; /** [Bicycles] one tile after the other, round and round, at full speed */ ring?: number };
  carryWalk?: Carry;
  carryDo?: Carry;
  partner?: string;
  onDone?: (a: Agent) => void;
  noTalk?: boolean;
  /** drinking away one's worries (told as a story on arrival) */
  worry?: boolean;
}

export interface Agent {
  info: AgentInfo;
  alive: boolean;
  birthAbs: number;            // absolute minute of birth
  deathAbs?: number;
  cause?: string;
  workId?: string;
  x: number; y: number; ox: number; oy: number;
  facing: AgentState["facing"];
  moving: boolean;
  emotion: Emotion; shown: Emotion; intensity: number;
  needs: Needs;
  mood: number;
  inside?: string;
  carrying?: Carry;
  say?: { text: string; to?: string; untilReal: number };
  coins: number;
  beliefs: Record<string, number>;
  /** identity core: beliefs drift back towards it; only drastic experiences move it */
  core: Record<string, number>;
  memories: string[];
  rel: Record<string, number>;
  spouse?: string;
  knows: number[];             // chronicle entry ids (news)
  /** hypotheses / knowledge: hypothesis id → idea (see knowledge.ts) */
  ideas: Record<string, Idea>;
  /** [Life] life goals, joy/bitterness, craft skill, apprenticeship (server/life.ts) */
  life?: LifeAgent;
  /** [Leisure] boredom + recent leisure activities (server/freizeit.ts) */
  freizeit?: FreizeitAgent;
  numbness: number;            // conscience desensitisation
  dreamNight?: number;         // dayAbs() of the last night with a dream roll (at most one dream per night)
  chrono: number;              // -1 early bird .. +1 night owl
  talkCooldown: number;
  mournUntil: number;
  mournFor?: string;
  dilemma?: { kind: "purse"; ownerId: string; amount: number; counselled: boolean; /** decided to give it back and on the way (survives interruptions and saves) */ returning?: boolean; /** JEV gut feeling p(return), null = no AI answer */ aiP?: number | null };
  /** JEV estimate how likely this person hides negative feelings (undefined = temperament formula) */
  maskBias?: number;
  // transient
  task?: Task;
  phase: "walk" | "do";
  path: Pt[];
  pathIdx: number;
  convId?: number;
}

interface Conv {
  id: number; a: string; b: string; turn: 0 | 1; nextAt: number; nextReal: number;
  lines: number; topic: Topic; news?: number;
  /** mutual affinity when the conversation started (for friendship / falling-out stories) */
  aff0?: number;
  /** LLM-written dialogue (if any) and its playback position */
  script?: Script; idx?: number; /** [Talk] one of them came for a reason */ aim?: Aim;
  aiPending?: boolean; startReal?: number;
  /** hypothesis A brings up (planned at start for LLM dialogues) */
  idea?: string;
  /** listener+idea pairs already considered in this conversation */
  ideaDone?: string[];
}

/** max. everyday stories per village day (big events are not limited) */
const STORIES_PER_DAY = 6;
/** chance that a sleeper dreams in the night (children more often, the old less) */
const DREAM_CHANCE = 0.25;
/** some everyday story kinds only every n days at most */
const STORY_CAT_EVERY: Record<string, number> = { probe: 2, erkundet: 3, gottesdienst: 1, gasthaus: 2, rat: 2, froh: 2, freund: 1 };

interface Law { id: string; effect: "health" | "food" | "wealth" }

const BELIEFS = ["Glaube", "Teilen", "Fremde", "Neues", "Obrigkeit"] as const;
type Belief = (typeof BELIEFS)[number];

const NEG: Emotion[] = ["sadness", "anger", "fear", "grief", "shame"];
const VALENCE: Record<Emotion, number> = { calm: 0.1, joy: 0.8, love: 0.9, curious: 0.4, sadness: -0.6, grief: -0.9, shame: -0.6, anger: -0.5, fear: -0.6 };
// what an emotion is mistaken for when misread
const CONFUSE: Record<Emotion, Emotion[]> = {
  calm: ["joy", "sadness", "curious"], joy: ["calm", "love", "curious"], love: ["joy", "calm"],
  curious: ["joy", "calm", "fear"], sadness: ["calm", "grief", "shame", "anger"], grief: ["sadness", "calm"],
  shame: ["sadness", "fear", "calm"], anger: ["fear", "sadness", "calm"], fear: ["anger", "sadness", "curious"],
};

const WALK_SPEED = 1.5; // tiles per village minute on road

// ---------------------------------------------------------------- simulation

export interface SaveState {
  version: 1;
  lang?: Lang; // language of the world; absent in saves from before multilingual support (German)
  T: number; speed: number; rngState: number; seed: number;
  map: WorldMap; buildings: Building[];
  agents: Omit<Agent, "task" | "phase" | "path" | "pathIdx" | "convId">[];
  chronicle: ChronicleEntry[]; nextChron: number;
  food: number; births: number; deaths: number;
  discovered: string[];
  knowAnnounced?: Record<string, number>;
  life?: ReturnType<Life["save"]>; // [Life]
  /** [Knowledge & Chronicle] newspaper issues + chronicle novelty state */
  chronik?: ChronikSave;
  figures?: FiguresSave; // [Figures]
  land?: LandSave; // [Land]
  smithy?: SmithySave; // [Smithy]
  economy?: EconomySave; // [Economy]
  houses?: HousesSave; // [Houses]
  seelen?: SeelenSave; // [Angel/Demon]
  wohnen?: WohnenSave; // [Housing]
  monatsbericht?: BerichtSave; // [Monthly report] last monthly snapshot
  wesen?: WesenSave; // [Being]
  gilden?: GildenSave; // [Guilds]
  entw?: EntwSave; // [Development]
  forst?: ForstSave; // [Forest]
  weiler?: WeilerSave; // [Villages]
  krank?: KrankSave; // [Illness]
  herde?: HerdeSave; // [Herds]
  dorf?: DorfSave; nachbarn?: NachbarnSave; familie?: FamilieSave; pferde?: PferdeSave; erben?: ErbenSave; jahr?: JahrSave; ordnung?: OrdnungSave; recht?: RechtSave; pfade?: PfadeSave; leer?: LeerSave; sagen?: SagenSave; // [Village life] [Neighbours] [Family]
  fluss?: FlussSave; sorge?: SorgeSave; obst?: ObstSave; meister?: MeisterSave; buehne?: BuehneSave; kloster?: KlosterSave; raffer?: RafferSave; // [River] [Care] [Craft] [Stage] [Monastery] [Time-lapse]
  jugend?: JugendSave; bitten?: BittenSave; anfang?: AnfangSave; stadtleben?: StadtlebenSave; krieg?: KriegSave; tiere?: TiereSave; alltag?: AlltagSave; // [Youth] [Petitions] [Beginnings] [Town] [War]
  hafen?: HafenSave; schacht?: SchachtSave; kredit?: KreditSave; druck?: DruckSave; tochter?: TochterSave; // [Harbour] [Deep mine] [Lending] [Printing] [Daughter village]
  plaene?: PlansSave; natur?: NaturSave; verbund?: VerbundSave; hausbuch?: HausbuchSave; wueste?: WuesteSave; rast?: RastSave; kueste?: KuesteSave; gebirge?: GebirgeSave; weite?: WeiteSave; tiefwald?: TiefwaldSave; gespraech?: TalkSave; chronist?: ReturnType<Chronist["save"]>; fremde?: FremdeSave; rivale?: RivaleSave; grosswerk?: GrosswerkSave; denker?: DenkerSave; heiler?: HeilerSave; nacht?: NachtSave; gefaehrten?: GefaehrtenSave; grabung?: GrabungSave; messe?: MesseSave; erfinder?: ErfinderSave; heilige?: HeiligeSave; wasserbau?: WasserbauSave; wache?: WacheSave; keller?: KellerSave; post?: PostSave; winter?: WinterSave; himmel?: HimmelSave; museum?: MuseumSave; therme?: ThermeSave; musik?: MusikSave; mode?: ModeSave; garten?: GartenSave; eremit?: EremitSave; raetsel?: RaetselSave; kaffee?: KaffeeSave; akademie?: AkademieSave; wetterwarte?: WetterSave; kutsche?: KutscheSave; alchemie?: AlchemieSave; maler?: MalerSave; maschine?: MaschineSave; richtfest?: RichtfestSave; feuerwehr?: FeuerwehrSave; falken?: FalkenSave; eisenbahn?: EisenbahnSave; gaslicht?: GaslichtSave; theater?: TheaterSave; kasse?: KasseSave; telegraf?: TelegrafSave; photo?: PhotoSave; ballspiel?: BallspielSave; hotel?: HotelSave; zirkus?: ZirkusSave; ausflug?: AusflugSave; imker?: ImkerSave; nachtmarkt?: NachtmarktSave; rad?: RadSave; zoo?: ZooSave; strom?: StromSave; pilze?: PilzeSave; kaeserei?: KaeseSave; abend?: AbendSave; biber?: BiberSave; seife?: SeifeSave; saline?: SalzSave; papiermuehle?: PapierSave; glocke?: GlockeSave; spielzeug?: SpielzeugSave; telefon?: TelefonSave; kino?: KinoSave; tram?: TramSave; handwerk?: HandwerkSave; lauben?: LaubenSave; flohmarkt?: FlohSave; barbier?: BarbierSave; radio?: RadioSave; auto?: AutoSave; tischler?: TischlerSave; badestelle?: BadeSave; eiskeller?: EisSave; zeltlager?: LagerSave; zahn?: ZahnSave; flieger?: FliegerSave; wunsch?: WunschSave; baumhaus?: BaumSave; kuerbisnacht?: KuerbisSave; leihbuch?: LeihSave; konditorei?: TorteSave; stadtpark?: ParkSave; riesenrad?: RieseSave; seilbahn?: SeilSave; backofen?: OfenSave; angeln?: AngelSave; uhrmacher?: UhrSave; palmenhaus?: PalmeSave; redaktion?: PresseSave; raddampfer?: DampfSave; scheuchen?: ScheucheSave; eiswagen?: WagenSave; tierarzt?: VetSave; detektei?: DetektivSave; skihuette?: SkiSave; umbau?: UmbauSave; erdbau?: ErdbauSave; altbauhof?: AltbauSave; strauch?: StrauchSave; entenrennen?: EntenSave; vermesser?: MessSave; hangbuehne?: HangSave; bagger?: BaggerSave; rohrpost?: RohrSave; schokofabrik?: SchokoSave; zeitkapsel?: KapselSave; fundbuero?: FundSave; seifenkiste?: KisteSave; storchennest?: StorchSave; wasserturm?: TurmSave; bildhauer?: BildSave; irrgarten?: IrrSave; kinderstube?: StubenSave; flossrennen?: FlossSave; flaschenpost?: FlaschenSave; signalturm?: SignalSave; kaufhaus?: KaufSave; sternwarte?: SternSave; feger?: FegerSave; drachentag?: DrachenSave; waschtag?: WaschSave; stege?: StegeSave; /** [Ground] */ gelaende?: GelaendeSave; // [Newcomers] [Rival town] [Great works] [School of thought] [Medicine] [After dark]
  wahl?: WahlSave; wasser?: WasserSave; kueche?: KuecheSave; wild?: WildSave; buch?: BuchSave; // [Election] [Water] [Table] [Wild] [Book]
  geld?: GeldSave; // [Money]
  naehe?: NaeheSave; // [Romance]
  stormUntil: number; festivalUntil: number; plagueUntil: number;
  funerals: { at: number; deadId: string }[];
  nextAgentId: number;
  /** drama.ts: village treasury + fate/village council/feuds state (optional: old saves) */
  treasury?: number;
  drama?: DramaSave;
}

export class Sim {
  rng: Rng;
  seed = 1337;
  T = 420;               // absolute village minutes (starts day 1, 07:00)
  speed = 1;
  map!: WorldMap;
  buildings: Building[] = [];
  bById = new Map<string, Building>();
  agents = new Map<string, Agent>();
  chronicle: (ChronicleEntry & { id: number })[] = [];
  nextChron = 0;
  food = 4000;
  births = 0; deaths = 0;
  discovered: string[] = [];
  stormUntil = 0; festivalUntil = 0; plagueUntil = 0;
  funerals: { at: number; deadId: string }[] = [];
  nextAgentId = 0;
  /** family name per house building id (fresh worlds); old saves derive it from the building name */
  families = new Map<string, string>();
  outbox: ServerMsg[] = [];
  convs = new Map<number, Conv>();
  /** optional AI (JEV decisions + LLM dialogues); undefined = rules and templates only */
  ai?: AIBrain;
  know = new Knowledge(this);
  life = new Life(this); // [Life]
  /** village treasury (coins) — filled by the levy (drama.ts), usable by other modules */
  treasury = 0;
  /** drama.ts: fate, village council, feuds, reputation, theft, new priest */
  drama = new Drama(this);
  chronik = new Chronik(this); // [Knowledge & Chronicle]
  figures = new Figures(this); // [Figures] (after drama: registers council motions)
  land = new Land(this); // [Land] exploration, places, fields, rations, grain purchase
  smithy = new Smithy(this); // [Smithy] production chain: charcoal, ore, iron, tools, nails, spears
  economy = new Economy(this); // [Economy] the one goods store (smithy goods included), fields, food as goods, labour market
  houses = new Houses(this); // [Houses] house looks + renovations (server/houses.ts)
  seelen = new Seelen(this); // [Angel/Demon] angel & demon in disguise (server/seelen.ts)
  transport = new Transport(this); // [Transport] pit house/charcoal kiln/smelting furnace + cart trips (server/transport.ts)
  naehe = new Naehe(this); // [Transport] hearts above houses (server/naehe.ts)
  wohnen = new Wohnen(this); // [Housing] housing tiers, construction sites, population (server/wohnen.ts)
  freizeit = new Freizeit(this); // [Leisure] boredom + leisure (server/freizeit.ts)
  bericht = new Monatsbericht(this); // [Monthly report] monthly report (server/monatsbericht.ts)
  wesen = new Wesen(this); // [Being] the higher being and its altar (server/wesen.ts)
  gilden = new Gilden(this); // [Guilds] guilds and the Collegium in the Mist (server/gilden.ts)
  forst = new Forst(this); // [Forest] server/forst.ts
  weiler = new Weiler(this); // [Villages] server/weiler.ts
  krank = new Krankheit(this); // [Illness] server/krankheit.ts
  herde = new Herde(this); // [Herds] server/herde.ts
  dorf = new Dorf(this); // [Village life] server/dorf.ts
  nachbarn = new Nachbarn(this); // [Neighbours] server/nachbarn.ts
  familie = new Familie(this); // [Family] server/familie.ts
  pferde = new Pferde(this); // [Horses] server/pferde.ts
  erben = new Erben(this); // [Generations] server/erben.ts
  jahr = new Jahreszeiten(this); // [Seasons] server/jahreszeiten.ts
  ordnung = new Ordnung(this); // [Order] server/ordnung.ts
  pfade = new Pfade(this); // [Paths] server/pfade.ts: trodden paths
  leer = new Leerstand(this); // [Abandoned] server/leerstand.ts: empty houses
  recht = new Recht(this); // [Law] server/recht.ts: quarrels, repeated offences
  sagen = new Sagen(this); // [Culture] server/sagen.ts
  fluss = new Fluss(this); // [River] server/fluss.ts: boats, ferry, rafts, barge
  fuersorge = new Fuersorge(this); // [Care] server/fuersorge.ts: foster families, old age
  obst = new Obst(this); // [Craft] server/obst.ts: orchard, preserves
  meister = new Meister(this); // [Craft] server/meister.ts: pottery, renown, commissions
  buehne = new Buehne(this); // [Stage] server/buehne.ts: travelling players
  kloster = new Kloster(this); // [Monastery] server/kloster.ts
  jugend = new Jugend(this); // [Youth] server/jugend.ts: friends, dares, trades, wandering years
  bitten = new Bitten(this); // [Petitions] server/bitten.ts: dilemmas for the player (a setting, off by default)
  anfang = new Anfang(this); // [Beginnings] server/anfang.ts: landscape, founding story, goals
  tiere = new Tiere(this); // [Animals] server/tiere.ts: small miracles for animals, only while petitions are on
  hafen = new Hafen(this); // [Harbour] server/hafen.ts: sea-going ships, lighthouse
  schacht = new Schacht(this); // [Deep mine] server/schacht.ts: shaft, veins, water, rescue
  kredit = new Kredit(this); // [Lending] server/kredit.ts: loans, guild bank, shares
  druck = new Druck(this); // [Printing] server/druck.ts: pamphlets
  tochter = new Tochter(this); // [Daughter village] server/tochter.ts
  fremde = new Fremde(this); // [Newcomers] server/fremde.ts: people from afar
  rivale = new Rivale(this); // [Rival town] server/rivale.ts: fame, contests, sabotage
  grosswerk = new Grosswerk(this); // [Great works] server/grosswerk.ts: cathedral, stone bridge, town wall
  denker = new Denker(this); // [School of thought] server/denker.ts: debates, university, heresy
  heiler = new Heiler(this); // [Medicine] server/heiler.ts: injuries, doctor, midwife, quacks
  nacht = new Nacht(this); // [After dark] server/nacht.ts: secret circles, smugglers, burglars
  gefaehrten = new Gefaehrten(this); // [Companions] server/gefaehrten.ts: dogs and cats with names
  grabung = new Grabung(this); // [Beneath] server/grabung.ts: the buried settlement
  messe = new Messe(this); // [Great fair] server/messe.ts: four days a year
  erfinder = new Erfinder(this); // [Inventors] server/erfinder.ts: a workshop full of prototypes
  heilige = new Heilige(this); // [Saints] server/heilige.ts: shrines, pilgrims, movements
  wache = new Wache(this); // [Watch room] server/wache.ts
  wasserbau = new Wasserbau(this); // [Water works] server/wasserbau.ts: canal, lock, ponds
  keller = new Keller(this); // [Cellars] server/keller.ts: cider, wine, harvest festival
  post = new Post(this); // [Post] server/post.ts: letters and riders
  winter = new Winter(this); // [Winter] server/winter.ts: sledges, skating, snowmen, winter market
  himmel = new Himmel(this); // [Sky] server/himmel.ts: eclipses, comets, shooting stars, prophets
  museum = new Museum(this); // [Museum] server/museum.ts: finds, inventions and heirlooms on show
  therme = new Therme(this); // [Hot springs] server/therme.ts: a warm pool, guests and cures
  musik = new Musik(this); // [Band] server/musik.ts: fiddle, flute, drum and choir
  mode = new Mode(this); // [Fashion] server/mode.ts: dye plants, clothes, fashions
  garten = new Garten(this); // [Gardens] server/garten.ts: front gardens, flower show, glasshouse
  eremit = new Eremit(this); // [Hermit] server/eremit.ts: the hermit and the mountain hut
  raetsel = new Raetsel(this); // [Riddles] server/raetsel.ts: suspects, clues, solutions
  kaffee = new Kaffee(this); // [Coffee] server/kaffee.ts: coffee house and board game
  akademie = new Akademie(this); // [Academy] server/akademie.ts: questions, experiments, rivals
  wetterwarte = new Wetterwarte(this); // [Weather house] server/wetterwarte.ts: forecasts and the bell
  kutsche = new Kutsche(this); // [Coach] server/kutsche.ts: journeys and guests
  alchemie = new Alchemie(this); // [Alchemy] server/alchemie.ts: ink, spirit, powder, porcelain
  maler = new Maler(this); // [Studio] server/maler.ts: portraits and pictures of events
  maschine = new Maschine(this); // [Steam] server/maschine.ts: engine, belts, strikes
  chronist = new Chronist(this); // [Wording] server/chronist.ts: how the chronicle says it, and what a quarrel is about
  richtfest = new Richtfest(this); // [Raising] server/richtfest.ts: the neighbours raise a frame
  feuerwehr = new Feuerwehr(this); // [Fire crew] server/feuerwehr.ts: volunteers, drills, bucket chain
  falken = new Falken(this); // [Working animals] server/falken.ts: falcon, ferrets, pigeon post
  eisenbahn = new Eisenbahn(this); // [Railway] server/eisenbahn.ts: track, trains, trouble on the line
  gaslicht = new Gaslicht(this); // [Gas light] server/gaslicht.ts: gas lamps, balloon
  theater = new Theater(this); // [Theatre] server/theater.ts: troupe, plays, critics
  kasse = new Kasse(this); // [Mutual fund] server/kasse.ts
  telegraf = new Telegraf(this); // [Telegraph] server/telegraf.ts
  photo = new Photo(this); // [Photographer] server/photo.ts
  ballspiel = new Ballspiel(this); // [Ball club] server/ballspiel.ts
  hotel = new Hotel(this); // [Grand hotel] server/hotel.ts
  zirkus = new Zirkus(this); // [Circus] server/zirkus.ts
  ausflug = new Ausflug(this); // [School trips] server/ausflug.ts
  imker = new Imker(this); // [Beekeeper] server/imker.ts
  nachtmarkt = new Nachtmarkt(this); // [Night market] server/nachtmarkt.ts
  rad = new Rad(this); // [Bicycles] server/rad.ts
  zoo = new Zoo(this); // [Little zoo] server/zoo.ts
  strom = new Strom(this); // [Electric light] server/strom.ts
  pilze = new Pilze(this); // [Mushrooms] server/pilze.ts
  kaeserei = new Kaeserei(this); // [Dairy] server/kaeserei.ts
  abend = new Abendschule(this); // [Evening classes] server/abend.ts
  biber = new Biber(this); // [Beavers] server/biber.ts
  seife = new Seifensieder(this); // [Soap maker] server/seife.ts
  saline = new Saline(this); // [Salt works] server/salz.ts
  papiermuehle = new Papiermuehle(this); // [Paper mill] server/papier.ts
  glocke = new Glockengiesser(this); // [Bell foundry] server/glocke.ts
  spielzeug = new Spielzeug(this); // [Toys] server/spielzeug.ts
  telefon = new Telefon(this); // [Telephone] server/telefon.ts
  kino = new Kino(this); // [Moving pictures] server/kino.ts
  tram = new Tram(this); // [Tram] server/tram.ts
  handwerk = new Handwerk(this); // [Homes] server/handwerk.ts
  lauben = new Lauben(this); // [Allotments] server/lauben.ts
  flohmarkt = new Flohmarkt(this); // [Flea market] server/flohmarkt.ts
  barbier = new Barbier(this); // [Barber] server/barbier.ts
  radio = new Radio(this); // [Radio] server/radio.ts
  auto = new Auto(this); // [Motor car] server/auto.ts
  tischler = new Tischler(this); // [Furniture] server/tischler.ts
  badestelle = new Badestelle(this); // [Swimming hole] server/badestelle.ts
  eiskeller = new Eiskeller(this); // [Ice house] server/eiskeller.ts
  zeltlager = new Zeltlager(this); // [Children's camp] server/zeltlager.ts
  zahn = new Zahn(this); // [Dentist] server/zahn.ts
  flieger = new Flieger(this); // [Flying machine] server/flieger.ts
  wunsch = new Wunsch(this); // [Wish list] server/wunsch.ts
  zaun = new Zaun(this); // [Fences] server/zaun.ts: nobody walks through a fence
  gelaende = new Gelaende(this); // [Ground] server/gelaende.ts: roads through rock, big stones, steep roads
  baumhaus = new Baumhaus(this); // [Tree house] server/baumhaus.ts
  kuerbisnacht = new Kuerbisnacht(this); // [Pumpkin night] server/kuerbisnacht.ts
  leihbuch = new Leihbuch(this); // [Lending library] server/leihbuch.ts
  konditorei = new Konditorei(this); // [Pastry shop] server/konditorei.ts
  stadtpark = new Stadtpark(this); // [Town park] server/stadtpark.ts
  riesenrad = new Riesenrad(this); // [Ferris wheel] server/riesenrad.ts
  seilbahn = new Seilbahn(this); // [Cable car] server/seilbahn.ts
  backofen = new Backofen(this); // [Village oven] server/backofen.ts
  angeln = new Angeln(this); // [Tug ferry] [Fishing contest] server/angeln.ts
  uhrmacher = new Uhrmacher(this); // [Clockmaker] server/uhrmacher.ts
  palmenhaus = new Palmenhaus(this); // [Palm house] server/palmenhaus.ts
  redaktion = new Redaktion(this); // [Newspaper office] server/redaktion.ts
  raddampfer = new Raddampfer(this); // [Paddle steamer] server/raddampfer.ts
  scheuchen = new Vogelscheuchen(this); // [Scarecrows] server/vogelscheuche.ts
  eiswagen = new Eiswagen(this); // [Ice cream cart] server/eiswagen.ts
  tierarzt = new Tierarzt(this); // [Vet] server/tierarzt.ts
  detektei = new Detektei(this); // [Detective] server/detektei.ts
  skihuette = new Skihuette(this); // [Ski hill] server/skihuette.ts
  umbau = new Umbau(this); // [Rebuilding] server/umbau.ts
  erdbau = new Erdbau(this); // [Earthworks] server/erdbau.ts
  altbauhof = new Altbauhof(this); // [Salvage yard] server/altbauhof.ts
  strauch = new Straeucher(this); // [Bushes] server/straucher.ts
  plaene = new Plaene(this); // [Plans] server/plaene.ts
  natur = new Natur(this); // [Country] server/natur.ts
  hausbuch = new Hausbuch(this); // [Building book] server/hausbuch.ts
  verbund = new Verbund(this); // [Country] server/verbund.ts
  wueste = new Wueste(this); // [Desert] server/wueste.ts
  rast = new Rast(this); // [Far trade] server/rast.ts
  kueste = new Kueste(this); // [Coast] server/kueste.ts
  gebirge = new Gebirge(this); // [Mountains] server/gebirge.ts
  weite = new Weite(this); // [Plains] server/weite.ts
  tiefwald = new Tiefwald(this); // [Deep forest] server/tiefwald.ts
  entenrennen = new Entenrennen(this); // [Duck race] server/entenrennen.ts
  vermesser = new Vermesser(this); // [Surveyor] server/vermesser.ts
  hangbuehne = new Hangbuehne(this); // [Hillside stage] server/hangbuehne.ts
  bagger = new Bagger(this); // [Steam shovel] server/bagger.ts
  rohrpost = new Rohrpost(this); // [Tube mail] server/rohrpost.ts
  schokofabrik = new Schokofabrik(this); // [Chocolate factory] server/schokofabrik.ts
  zeitkapsel = new Zeitkapsel(this); // [Time capsule] server/zeitkapsel.ts
  fundbuero = new Fundbuero(this); // [Lost property] server/fundbuero.ts
  seifenkiste = new Seifenkiste(this); // [Soapbox race] server/seifenkiste.ts
  storchennest = new Storchennest(this); // [Stork nest] server/storchennest.ts
  wasserturm = new Wasserturm(this); // [Water tower] server/wasserturm.ts
  bildhauer = new Bildhauer(this); // [Sculptor and fountain] server/bildhauer.ts
  irrgarten = new Irrgarten(this); // [Hedge maze] server/irrgarten.ts
  kinderstube = new Kinderstube(this); // [Day nursery] server/kinderstube.ts
  flossrennen = new Flossrennen(this); // [Raft race] server/flossrennen.ts
  flaschenpost = new Flaschenpost(this); // [Message in a bottle] server/flaschenpost.ts
  signalturm = new Signalturm(this); // [Signal tower] server/signalturm.ts
  kaufhaus = new Kaufhaus(this); // [Department store] server/kaufhaus.ts
  sternwarte = new Sternwarte(this); // [Observatory] server/sternwarte.ts
  feger = new Feger(this); // [Chimney sweep] server/feger.ts
  drachentag = new Drachentag(this); // [Kite day] server/drachentag.ts
  waschtag = new Waschtag(this); // [Wash day] server/waschtag.ts
  gespraech = new Gespraech(this); // [Talk] server/gespraech.ts
  stege = new Stege(this); // [Crossings] server/stege.ts
  muehlgraben = new Muehlgraben(this); // [Mill race] server/muehlgraben.ts
  naechste = new Naechste(this); // [What comes next] server/naechste.ts
  alltag = new Alltag(this); // [A day in a life] server/alltag.ts: day sheets and diaries
  stadtleben = new Stadtleben(this); // [Town] server/stadtleben.ts: quarters, shops, rooms, market day
  krieg = new Krieg(this); // [War] server/krieg.ts: refugees, soldiers, militia, peace talks
  wahl = new Wahl(this); // [Election] server/wahl.ts: elder, head of the village, promises
  wasser = new Wasser(this); // [Water] server/wasser.ts: wells, washing, bathhouse, foul water
  kueche = new Kueche(this); // [Table] server/kueche.ts: honey, beer, dishes
  wild = new Wild(this); // [Wild] server/wild.ts: deer, boar, hares, foxes
  buch = new Buch(this); // [Book] server/buch.ts: annals, village book, "while you were away"
  zeitraffer = new Zeitraffer(this); // [Time-lapse] server/zeitraffer.ts
  reife = new Reife(this); // [Maturity] server/reife.ts: which hardships the village can bear
  entw = new Entwicklung(this); // [Development] server/entwicklung.ts
  geld = new Geld(this); // [Money] server/geld.ts
  nextConv = 1;
  lastDay = -1;
  // derived map data
  blocked!: Uint8Array;
  tiles!: { plaza: Pt[]; forest: Pt[]; river: Pt[]; hills: Pt[]; meadow: Pt[]; fields: Pt[]; graveyard: Pt[]; eastEdge: Pt; westEdge: Pt };

  constructor(seed = 1337) {
    this.seed = seed;
    this.rng = new Rng(seed * 7 + 1);
  }

  // ------------------------------------------------------------ setup
  initFresh() {
    this.naehe.reseed(); this.transport.reseed(); this.forst.reseed(); this.weiler.reseed(); this.krank.reseed(); this.herde.reseed(); this.dorf.reseed(); this.nachbarn.reseed(); this.pferde.reseed(); this.erben.reseed(); this.jahr.reseed(); this.ordnung.reseed(); this.recht.reseed(); this.sagen.reseed(); for (const m of [this.fluss, this.fuersorge, this.obst, this.meister, this.buehne, this.kloster, this.wahl, this.wasser, this.kueche, this.wild]) m.reseed(); // their own dice follow the seed of this world
    for (const m of [this.gespraech, this.plaene, this.natur, this.verbund, this.wueste, this.rast, this.kueste, this.gebirge, this.weite, this.tiefwald, this.jugend, this.bitten, this.stadtleben, this.krieg, this.tiere, this.alltag, this.hafen, this.schacht, this.kredit, this.druck, this.tochter, this.fremde, this.rivale, this.grosswerk, this.denker, this.heiler, this.nacht, this.gefaehrten, this.grabung, this.messe, this.erfinder, this.heilige, this.wasserbau, this.wache, this.keller, this.post, this.winter, this.himmel, this.museum, this.therme, this.musik, this.mode, this.garten, this.eremit, this.raetsel, this.kaffee, this.akademie, this.wetterwarte, this.kutsche, this.alchemie, this.maler, this.maschine, this.richtfest, this.feuerwehr, this.falken, this.eisenbahn, this.gaslicht, this.theater, this.kasse, this.telegraf, this.photo, this.ballspiel, this.hotel, this.zirkus, this.ausflug, this.imker, this.nachtmarkt, this.rad, this.zoo, this.strom, this.pilze, this.kaeserei, this.abend, this.biber, this.seife, this.saline, this.papiermuehle, this.glocke, this.spielzeug, this.telefon, this.kino, this.tram, this.handwerk, this.lauben, this.flohmarkt, this.barbier, this.radio, this.auto, this.tischler, this.badestelle, this.eiskeller, this.zeltlager, this.zahn, this.flieger, this.wunsch, this.baumhaus, this.kuerbisnacht, this.leihbuch, this.konditorei, this.stadtpark, this.riesenrad, this.seilbahn, this.backofen, this.angeln, this.uhrmacher, this.palmenhaus, this.redaktion, this.raddampfer, this.scheuchen, this.eiswagen, this.tierarzt, this.detektei, this.skihuette, this.umbau, this.erdbau, this.altbauhof, this.strauch, this.entenrennen, this.vermesser, this.hangbuehne, this.bagger, this.rohrpost, this.schokofabrik, this.zeitkapsel, this.fundbuero, this.seifenkiste, this.storchennest, this.wasserturm, this.bildhauer, this.irrgarten, this.kinderstube, this.flossrennen, this.flaschenpost, this.signalturm, this.kaufhaus, this.sternwarte, this.feger, this.drachentag, this.waschtag, this.stege, this.gelaende]) m.reseed();
    const w = generateWorld(this.seed, this.anfang.start.land);
    this.map = w.map;
    this.buildings = w.buildings;
    this.land.load(); // [Land] grow the board to the full world (old tiles keep their coordinates)
    this.families = w.families;
    this.indexWorld();
    this.populate();
    this.wohnen.load(); // [Housing] tiers + looks for the new houses
    this.freizeit.found(); // [Playground]
    this.lastDay = Math.floor(this.T / MINUTES_PER_DAY);
    this.addChron("event", T.wakes(SEASON_LABEL.spring, this.living().length), []);
    this.anfang.found(); // [Beginnings]
    this.muehlgraben.daily(true); // [Mill race]
  }

  indexWorld() {
    this.bById = new Map(this.buildings.map((b) => [b.id, b]));
    const { width: W, height: H, terrain, elevation } = this.map;
    this.blocked = new Uint8Array(W * H);
    for (const b of this.buildings) {
      if (b.kind === "graveyard") continue;
      for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) this.blocked[y * W + x] = 1;
    }
    const t = { plaza: [] as Pt[], forest: [] as Pt[], river: [] as Pt[], hills: [] as Pt[], meadow: [] as Pt[], fields: [] as Pt[], graveyard: [] as Pt[], eastEdge: { x: W - 1, y: 22 + (this.map.oy ?? 0) }, westEdge: { x: 0, y: 22 + (this.map.oy ?? 0) } };
    const ter = (x: number, y: number) => (x < 0 || y < 0 || x >= W || y >= H ? "water" : terrain[y * W + x]);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (!this.walkable(i)) continue;
      const tt = terrain[i];
      if (tt !== "field" && !this.land.inHome(x, y)) continue; // [Land] generic pools cover the home range only
      if (tt === "plaza") t.plaza.push({ x, y });
      if (tt === "forest") {
        const edge = ["grass", "meadow", "road", "field"].some((n) => [ter(x + 1, y), ter(x - 1, y), ter(x, y + 1), ter(x, y - 1)].includes(n as never));
        if (edge) t.forest.push({ x, y });
      }
      if (tt !== "road" && [ter(x + 1, y), ter(x - 1, y), ter(x, y + 1), ter(x, y - 1)].includes("water") && !(this.erdbau && [i + 1, i - 1, i + W, i - W].some((j) => this.erdbau.little(j)))) t.river.push({ x, y }); // [Earthworks] nobody fishes in a garden pond
      if (elevation[i]! > 0.62) t.hills.push({ x, y });
      if (tt === "meadow") t.meadow.push({ x, y });
      if (tt === "field") t.fields.push({ x, y });
    }
    const gy = this.buildings.find((b) => b.kind === "graveyard");
    if (gy) for (let y = gy.y; y < gy.y + gy.h; y++) for (let x = gy.x; x < gy.x + gy.w; x++) t.graveyard.push({ x, y });
    for (let y = 0; y < H; y++) { if (terrain[y * W + W - 1] === "road") t.eastEdge = { x: W - 1, y }; if (terrain[y * W] === "road") t.westEdge = { x: 0, y }; }
    this.tiles = t;
    this.zaun?.index(); // [Fences]
    this.gelaende?.index(); // [Ground] where the big stones lie
    this.stege?.index(); // [Crossings]
    this.economy?.onWorldChanged(); // [Economy] fields may have changed
  }

  walkable(i: number) { return !this.blocked[i] && this.map.terrain[i] !== "water"; }
  /** [Crossings] planPath may also start in the middle of a footbridge */
  private stands(i: number) { return this.walkable(i) || !this.blocked[i] && this.stege.over(i); }
  walkCost = (i: number) => {
    if (this.blocked[i]) return Infinity;
    const wade = this.wasserbau?.wade(i) ?? 0; if (wade) return wade; const race = this.muehlgraben?.wade(i) ?? 0; if (race) return race; const pond = this.biber?.wade(i) ?? 0; if (pond) return pond; /* [Beavers] */ // [Water works] through the canal [Mill race]
    const t = this.map.terrain[i]; if (t === "water" || t === "rock") { const over = this.stege.cost(i); if (over) return over; } // [Crossings] stones and footbridges lie on water, tunnels in rock
    if (this.gelaende.big[i] && t !== "road" && t !== "rock") return BODEN.around; // [Ground] around a big stone, not over it
    switch (t) {
      case "water": return this.fluss.onFerry(i) ? 2.5 : Infinity; // [River] the rope ferry
      case "road": case "plaza": return 1;
      case "field": return 1.6;
      case "forest": return 2.1 - this.pfade.level(i) * 0.25;
      case "rock": return this.gelaende.site(i) ? 3 : BODEN.climb; // [Ground] a rock face is climbed only if there is no other way at all
      default: return 1.35 - this.pfade.level(i) * 0.1; // [Paths] people like to take a path
    }
  };
  /** [Transport] whoever carries goods or materials keeps to the road; across the grass only where no road goes */
  haulCost = (i: number) => { const c = this.walkCost(i), t = this.map.terrain[i]; return c < 12 && t !== "road" && t !== "plaza" && !this.stege.cost(i) ? c * HAUL : c; };
  /** an adult on the way with a load */
  hauls(a: Agent) { const c = a.task?.carryWalk; return c !== undefined && !LIGHT.has(c) && this.age(a) >= 16; }
  /** [Paths] */
  pathStory() { return T.paths; }
  speedAt(x: number, y: number) {
    const t = this.map.terrain[Math.floor(y) * this.map.width + Math.floor(x)];
    const over = this.stege.speed(Math.floor(y) * this.map.width + Math.floor(x)); if (over) return over; // [Crossings]
    if (t === "water") return 0.45; // [River] on the ferry
    if (t === "plaza") return this.entw.mult("weg"); // always paved
    if (t === "road" && this.dorf.onGravel(Math.floor(y) * this.map.width + Math.floor(x))) return this.entw.mult("weg") * Math.max(0.95, this.entw.mudFactor(true)) * 1.06; // [Village life] gravel to a village
    if (t === "road") return this.entw.mult("weg") * this.entw.mudFactor(true); // [Development] gravel & stone roads, mud
    const l = this.pfade.level(Math.floor(y) * this.map.width + Math.floor(x)); // [Paths] trodden ground carries better
    return t === "forest" ? 0.65 + l * 0.08 : t === "rock" ? 0.55 : (0.85 + l * 0.04) * this.entw.mudFactor(false);
  }

  newId() { return `a${this.nextAgentId++}`; }

  makeLook(job: Job, sex: "f" | "m", parents: Agent[] = []): AgentInfo["look"] {
    const r = this.rng;
    const skins = ["#f1d3b3", "#ecc9a6", "#e2b892", "#d4a37c", "#b9845c"];
    const hairs = ["#2b1d14", "#4a3020", "#6b4a2b", "#a0703c", "#d8b878", "#7a2e1a"];
    const shirts: Record<Job, string[]> = {
      farmer: ["#6b8e3d", "#8a6d3b", "#4f6d8f", "#a35d3a"], woodcutter: ["#7a2e2e", "#5b6b2e"], miller: ["#e8e2d0"],
      baker: ["#f2eee2"], smith: ["#4a4a4a", "#5a3d2b"], priest: ["#1d1d22"], innkeeper: ["#8b2f2f"],
      merchant: ["#3b4f8f", "#6e3b8f"], teacher: ["#3d5f5a"], scholar: ["#5a4a8f"],
      child: ["#d9a441", "#c45a5a", "#5a8fc4", "#6fb36f", "#c47ab8"], elder: ["#6e6258", "#55504a", "#5f5a70"],
      healer: ["#5f7f4a", "#6a8a5a"], hunter: ["#4a5a2e", "#5b4a2e"], weaver: ["#8f5a7a", "#7a6a9f", "#b07a4a"], watchman: ["#2f3a4f", "#3d3d46"], // [Life]
      juggler: ["#c8402a"], philosopher: ["#5a5a66"], mathematician: ["#2e3e5e"], mystic: ["#5a2a6a"], // [Figures]
      charcoaler: ["#3a3530", "#4a4038"], miner: ["#5a4a3a", "#4a4a40"], // [Smithy]
      carpenter: ["#8a6a3a", "#6a5a3a"], brickmaker: ["#9a4a32", "#8a5a42"], limeburner: ["#d8d4c8", "#bdb8aa"], glassmaker: ["#3a6a7a", "#4a5a6a"], // [Economy]
      pilgrim: ["#e6e0d2"], peddler: ["#5a1a1e"], // [Angel/Demon]
      tanner: ["#6a4a2a", "#7a5a3a"], // [Development]
      forester: ["#3f6e4a", "#4a5f34"], // [Forest]
      explorer: ["#9a6a2e", "#7a5a34", "#a8763a"], // [Explorer]
      shepherd: ["#b8a888", "#a09070", "#8a7a5e"], // [Herds]
      potter: ["#a8705a", "#8a6a5a"], monk: ["#4a3a2e", "#54443a"], brewer: ["#8a5a2a", "#a87838"], bather: ["#7aa0a8", "#a8c4c8"], // [Craft] [Monastery] [Table] [Water]
    };
    const hats: Partial<Record<Job, string>> = { farmer: "#d8c07a", woodcutter: "#5a3d2b", forester: "#2f5234", explorer: "#6b4526", shepherd: "#c8b070", baker: "#ffffff", miller: "#ffffff", merchant: "#2e2a40", hunter: "#3f5a2a", watchman: "#1f2430", healer: "#7a9a5a", weaver: "#c9a0b8" /* [Life] */, charcoaler: "#2a2622", miner: "#6a5a40" /* [Smithy] */, carpenter: "#6a4a2a", brickmaker: "#7a3a2a", limeburner: "#e8e4d8" /* [Economy] */ };
    const skin = parents.length ? r.pick(parents).info.look.skin : r.weighted(skins, (s) => (s === "#b9845c" ? 0.3 : 1));
    const hair = job === "elder" ? r.pick(["#c8c8c8", "#a9a9a9", "#e0ddd5"]) : parents.length && r.chance(0.8) ? r.pick(parents).info.look.hair : r.pick(hairs);
    const look: AgentInfo["look"] = {
      skin, hair,
      shirt: r.pick(shirts[job]),
      pants: sex === "f" ? r.pick(["#6b3b3b", "#3b4a6b", "#4a5a3b", "#5a4a6b"]) : r.pick(["#3a3026", "#4a4038", "#2f3540", "#5a4a35"]),
    };
    const hat = hats[job];
    if (hat && r.chance(0.75)) look.hat = hat;
    return look;
  }

  randTemperament(): Temperament {
    const g = () => clamp(0.5 + this.rng.gauss() * 0.22, 0.02, 0.98);
    return { curiosity: g(), anxiety: g(), sociability: g(), stubbornness: g() };
  }

  initBeliefs(t: Temperament, conscience: number): Record<string, number> {
    const n = () => this.rng.gauss() * 0.25;
    const c = (v: number) => clamp(v, -1, 1);
    return {
      Glaube: c(conscience * 1.2 + t.anxiety * 0.5 - t.curiosity * 0.6 - 0.4 + n()),
      Teilen: c(t.sociability * 0.9 + conscience * 0.7 - 0.8 + n()),
      Fremde: c(t.curiosity * 1.0 - t.anxiety * 1.0 + n()),
      Neues: c(t.curiosity * 1.2 - t.stubbornness * 0.8 - 0.1 + n()),
      Obrigkeit: c(t.stubbornness * 0.4 + t.anxiety * 0.6 - t.curiosity * 0.5 - 0.1 + n()),
    };
  }

  createAgent(o: {
    name?: string; surname: string; sex: "f" | "m"; age: number; job: Job; homeId: string;
    parents?: Agent[]; temperament?: Temperament; conscience?: number;
  }): Agent {
    const r = this.rng;
    const parents = o.parents ?? [];
    const first = o.name ?? r.pick(o.sex === "f" ? FEMALE : MALE);
    let temperament = o.temperament;
    let conscience = o.conscience;
    if (!temperament) {
      if (parents.length === 2) {
        const [p, q] = parents as [Agent, Agent];
        const mix = (k: keyof Temperament) => clamp((p.info.temperament[k] + q.info.temperament[k]) / 2 + r.gauss() * 0.12, 0.02, 0.98);
        temperament = { curiosity: mix("curiosity"), anxiety: mix("anxiety"), sociability: mix("sociability"), stubbornness: mix("stubbornness") };
      } else temperament = this.randTemperament();
    }
    if (conscience === undefined) {
      conscience = parents.length === 2
        ? clamp((parents[0]!.info.conscience + parents[1]!.info.conscience) / 2 + r.gauss() * 0.1, 0.05, 0.98)
        : clamp(0.55 + r.gauss() * 0.2, 0.05, 0.98);
    }
    const id = this.newId();
    const home = this.bById.get(o.homeId)!;
    const info: AgentInfo = {
      id, name: `${first} ${o.surname}`, sex: o.sex,
      birthYear: this.year() - Math.floor(o.age),
      job: o.job, homeId: o.homeId, parents: parents.map((p) => p.info.id),
      temperament, conscience, look: this.makeLook(o.job, o.sex, parents),
    };
    const a: Agent = {
      info, alive: true,
      birthAbs: this.T - o.age * DAYS_PER_YEAR * MINUTES_PER_DAY,
      x: home.door.x + 0.5, y: home.door.y + 0.5,
      ox: r.range(-0.22, 0.22), oy: r.range(-0.18, 0.18),
      facing: "s", moving: false,
      emotion: "calm", shown: "calm", intensity: 0.2,
      needs: { hunger: r.range(0.15, 0.5), energy: r.range(0.7, 1), social: r.range(0.1, 0.5), curiosity: r.range(0.1, 0.6), faith: r.range(0, 0.3) },
      mood: 0.2,
      inside: home.id,
      coins: o.job === "merchant" ? r.int(40, 90) : o.job === "child" ? r.int(0, 3) : r.int(5, 40),
      beliefs: this.initBeliefs(temperament, conscience), core: {},
      memories: [], rel: {}, knows: [], ideas: {}, numbness: 0,
      chrono: r.range(-1, 1), talkCooldown: 0, mournUntil: 0,
      phase: "do", path: [], pathIdx: 0,
    };
    if (parents.length === 2) {
      // children inherit beliefs partially (culture)
      for (const b of BELIEFS) a.beliefs[b] = clamp(a.beliefs[b]! * 0.5 + (parents[0]!.beliefs[b]! + parents[1]!.beliefs[b]!) / 4, -1, 1);
    }
    a.core = { ...a.beliefs };
    a.workId = this.workplaceFor(o.job, a);
    this.agents.set(id, a);
    home.residents = [...(home.residents ?? []), id];
    return a;
  }

  workplaceFor(job: Job, a?: Agent): string | undefined {
    const kind: Partial<Record<Job, BuildingKind>> = {
      farmer: "farm", woodcutter: "woodcutter", miller: "mill", baker: "bakery", smith: "smithy", priest: "church",
      innkeeper: "tavern", merchant: "market", teacher: "school", scholar: "school", child: "school", explorer: "school", shepherd: "farm",
    };
    const lw = this.life.workplaceFor(job, a); if (lw) return lw; // [Life] new trades
    const ew = this.economy.workplaceFor(job, a); if (ew) return ew; // [Economy] carpenter, brickmaker, lime burner, glassmaker
    const sw = this.smithy.workplaceFor(job, a); if (sw) return sw; // [Smithy] charcoal burner, miners
    const nw = this.entw.workplaceFor(job); if (nw) return nw; // [Development] tanner
    const k = kind[job];
    if (!k) return undefined;
    const cands = this.buildings.filter((b) => b.kind === k);
    if (!cands.length) return undefined;
    if (k === "farm" && a) {
      const home = this.bById.get(a.info.homeId)!;
      // farmers are spread across farms, preferring the closest
      return cands.map((b) => ({ b, d: Math.hypot(b.x - home.x, b.y - home.y) + this.rng.range(0, 14) })).sort((p, q) => p.d - q.d)[0]!.b.id;
    }
    return cands[0]!.id;
  }

  populate() {
    const r = this.rng;
    const houses = this.buildings.filter((b) => b.kind === "house");
    const church = this.buildings.find((b) => b.kind === "church")!;
    // the house closest to the church becomes the parsonage
    houses.sort((a, b) => Math.hypot(a.x - church.x, a.y - church.y) - Math.hypot(b.x - church.x, b.y - church.y));
    const surnames = [...SURNAMES];
    const adults: Agent[] = [];
    const famOf = (h: Building) => this.families.get(h.id) ?? houseFamily(h.name);
    // parsonage
    const priest = this.createAgent({ surname: famOf(houses[0]!), sex: "m", age: r.int(48, 62), job: "priest", homeId: houses[0]!.id });
    priest.beliefs.Glaube = clamp(0.75 + r.range(0, 0.2), -1, 1);
    priest.info.conscience = clamp(priest.info.conscience + 0.2, 0, 0.98);
    priest.core = { ...priest.beliefs };
    for (let i = 1; i < houses.length - 1; i++) { // the last house stays empty for newcomers
      const h = houses[i]!;
      const sur = famOf(h);
      const roll = r.next();
      if (roll < 0.52) {
        const ageM = r.int(24, 52), ageF = clamp(ageM + r.int(-6, 3), 20, 50);
        const m = this.createAgent({ surname: sur, sex: "m", age: ageM, job: "farmer", homeId: h.id });
        const f = this.createAgent({ surname: sur, sex: "f", age: ageF, job: "farmer", homeId: h.id });
        this.marry(m, f, false);
        adults.push(m, f);
        const kids = r.int(0, 3) + (r.chance(0.3) ? 1 : 0);
        for (let k = 0; k < kids; k++) {
          const age = r.int(0, Math.min(14, ageF - 19));
          if (age < 0) continue;
          const c = this.createAgent({ surname: sur, sex: r.chance(0.5) ? "f" : "m", age, job: "child", homeId: h.id, parents: [m, f] });
          this.setRel(c, m, r.range(0.5, 0.95)); this.setRel(c, f, r.range(0.5, 0.95));
        }
        if (r.chance(0.15)) { const g = this.createAgent({ surname: sur, sex: r.chance(0.6) ? "f" : "m", age: r.int(66, 82), job: "elder", homeId: h.id }); this.setRel(g, m, r.range(0.3, 0.9)); }
      } else if (roll < 0.64) {
        const m = this.createAgent({ surname: sur, sex: "m", age: r.int(19, 30), job: "farmer", homeId: h.id });
        const f = this.createAgent({ surname: sur, sex: "f", age: r.int(18, 28), job: "farmer", homeId: h.id });
        this.marry(m, f, false); adults.push(m, f);
      } else if (roll < 0.85) {
        const m = this.createAgent({ surname: sur, sex: "m", age: r.int(66, 80), job: "elder", homeId: h.id });
        if (r.chance(0.6)) { const f = this.createAgent({ surname: sur, sex: "f", age: r.int(64, 80), job: "elder", homeId: h.id }); this.marry(m, f, false); }
      } else {
        const a = this.createAgent({ surname: sur, sex: r.chance(0.5) ? "f" : "m", age: r.int(19, 60), job: "farmer", homeId: h.id });
        adults.push(a);
      }
      void surnames;
    }
    // top up to ~50 inhabitants with more children in young families
    const mothers = adults.filter((x) => x.info.sex === "f" && x.spouse && this.age(x) >= 22 && this.age(x) <= 45);
    for (let guard = 0; this.living().length < 50 && mothers.length && guard < 100; guard++) {
      const f = r.pick(mothers);
      const m = this.agents.get(f.spouse!)!;
      const kids = this.living().filter((k) => k.info.parents.includes(f.info.id)).length;
      if (kids >= 5) continue;
      const age = r.int(0, Math.min(14, Math.floor(this.age(f)) - 19));
      const c = this.createAgent({ surname: famOf(this.bById.get(f.info.homeId)!), sex: r.chance(0.5) ? "f" : "m", age, job: "child", homeId: f.info.homeId, parents: [m, f] });
      this.setRel(c, m, r.range(0.5, 0.95)); this.setRel(c, f, r.range(0.5, 0.95));
    }
    // assign jobs by temperament fit
    const need: [Job, (a: Agent) => number][] = [
      ["innkeeper", (a) => a.info.temperament.sociability * 2 - a.info.temperament.anxiety],
      ["scholar", (a) => a.info.temperament.curiosity * 2.5 - a.info.temperament.stubbornness],
      ["teacher", (a) => a.info.conscience + a.info.temperament.sociability + a.info.temperament.curiosity * 0.5],
      ["smith", (a) => (a.info.sex === "m" ? 1 : 0) + a.info.temperament.stubbornness],
      ["miller", (a) => a.info.temperament.stubbornness + 0.5 - a.info.temperament.sociability * 0.3],
      ["baker", (a) => a.info.temperament.sociability + r.next()],
      ["hunter", (a) => (1 - a.info.temperament.anxiety) + r.next() * 0.5], // [Economy] meat instead of a second baker
      ["woodcutter", (a) => (1 - a.info.temperament.sociability) + (a.info.sex === "m" ? 0.6 : 0)],
      ["woodcutter", (a) => (1 - a.info.temperament.sociability) + (a.info.sex === "m" ? 0.6 : 0)],
      ["merchant", (a) => a.info.temperament.sociability + a.info.temperament.curiosity - a.info.conscience * 0.5],
      ["carpenter", (a) => a.info.temperament.stubbornness + r.next() * 0.5], // [Economy] planks for houses instead of a second merchant
    ];
    const free = new Set(adults);
    for (const [job, score] of need) {
      const best = [...free].sort((a, b) => score(b) - score(a))[0];
      if (!best) break;
      free.delete(best);
      this.setJob(best, job, false);
    }
    for (const a of free) a.workId = this.workplaceFor("farmer", a);
    // a few random acquaintances
    const all = this.living();
    for (const a of all) for (let k = 0; k < 4; k++) {
      const b = r.pick(all);
      if (b === a || a.rel[b.info.id] !== undefined) continue;
      const v = r.range(-0.35, 0.55);
      this.setRel(a, b, v); this.setRel(b, a, clamp(v + r.range(-0.2, 0.2), -1, 1));
    }
    // breakfast at home, staggered start into the day
    for (const a of all) {
      a.task = this.mkTask({ kind: "breakfast", activity: "eating", intentWalk: "", intentDo: T.i.breakfast, duration: r.range(0, 15), enter: a.info.homeId, dest: this.bById.get(a.info.homeId)!.door });
      a.phase = "do"; a.task.until = this.T + a.task.duration;
    }
  }

  setJob(a: Agent, job: Job, announce = true) {
    a.info.job = job;
    a.workId = this.workplaceFor(job, a);
    if (job === "elder") a.info.look.hair = this.rng.pick(["#c8c8c8", "#a9a9a9", "#e0ddd5"]);
    if (job !== "child") a.info.look.shirt = this.makeLook(job, a.info.sex).shirt;
    if (announce) this.outbox.push({ type: "agentAdded", agent: a.info });
  }

  marry(m: Agent, f: Agent, announce = true) {
    if (announce) this.hausbuch.weddings++; // [Building book]
    m.spouse = f.info.id; f.spouse = m.info.id;
    this.setRel(m, f, Math.max(m.rel[f.info.id] ?? 0, this.rng.range(0.45, 0.95)));
    this.setRel(f, m, Math.max(f.rel[m.info.id] ?? 0, this.rng.range(0.45, 0.95)));
    this.naehe.onMarry(m, f); // [Romance] courtships end, jilted sweethearts
    this.konditorei?.wedding(m, f); // [Pastry shop]
    this.photo?.wedding(m, f); // [Photographer]
    if (announce) {
      this.addChron("festival", T.wedding(m.info.name, f.info.name), [m.info.id, f.info.id]);
      this.setEmotion(m, "love", 0.9); this.setEmotion(f, "love", 0.9);
      this.life.onMarry(m, f); // [Life] wedding feast, dowry
      this.houses.onMarry(m, f); // [Houses] wedding wreath
    }
  }

  setRel(a: Agent, b: Agent, v: number) { a.rel[b.info.id] = clamp(v, -1, 1); }

  // ------------------------------------------------------------ time helpers
  year() { return Math.floor(this.T / (MINUTES_PER_DAY * DAYS_PER_YEAR)) + 1; }
  dayAbs() { return Math.floor(this.T / MINUTES_PER_DAY); }
  hour() { return (this.T % MINUTES_PER_DAY) / 60; }
  season(): Season { const d = this.dayAbs() % DAYS_PER_YEAR; return d < 90 ? "spring" : d < 180 ? "summer" : d < 270 ? "autumn" : "winter"; }
  isSunday() { return this.dayAbs() % 7 === 6; }
  age(a: Agent) { return ((a.deathAbs ?? this.T) - a.birthAbs) / (MINUTES_PER_DAY * DAYS_PER_YEAR); }
  time(): WorldTime {
    const dAbs = this.dayAbs();
    const fast = this.nightSpeed();
    return { year: this.year(), day: (dAbs % DAYS_PER_YEAR) + 1, minute: Math.floor(this.T % MINUTES_PER_DAY), season: this.season(), speed: this.speed, ...(fast > this.speed ? { fast } : {}) };
  }

  // [Night fast-forward] quiet nights run fast: 22:30–05:00, almost everyone asleep, no fire, no vigil at the altar
  nightFast = true;
  static NIGHT_SPEED = 60;
  private nightCache = { at: -1, v: 0 };
  nightSpeed(): number {
    if (!this.nightFast || this.speed <= 0 || this.speed >= Sim.NIGHT_SPEED) return this.speed;
    if (Math.abs(this.T - this.nightCache.at) < 2) return this.nightCache.v;
    const m = this.T % MINUTES_PER_DAY;
    let v = this.speed;
    if (m >= 22 * 60 + 30 || m < 5 * 60) {
      const quiet = () => {
        const d = this.dayAbs();
        if ((d + 1) % 90 === 0 || d % 90 === 0) return false; // vigil + oracle hour around a season start
        if (Object.values(this.drama.burned ?? {}).some((b: any) => this.T - b.since < 150)) return false;
        const L = this.living(); if (!L.length) return true;
        const awake = L.filter((a) => a.task?.kind !== "sleep" && a.task?.activity !== "sleeping").length;
        return awake <= Math.max(2, L.length * 0.12);
      };
      if (quiet()) v = Math.max(this.speed, Sim.NIGHT_SPEED);
    }
    this.nightCache = { at: this.T, v };
    return v;
  }
  living() { const L: Agent[] = []; for (const a of this.agents.values()) if (a.alive) L.push(a); return L; }
  /** [Performance] living().length without the list */
  heads() { let n = 0; for (const a of this.agents.values()) if (a.alive) n++; return n; }
  first(a: Agent) { return a.info.name.split(" ")[0]!; }
  firstById(id?: string) { const a = id ? this.agents.get(id) : undefined; return a ? this.first(a) : T.someone; }

  // ------------------------------------------------------------ everyday stories
  storyDay = -1; storyCount = 0; storyCatDay = -1;
  storyCat = new Set<string>();
  /** key → absolute minute until which the same story is not told again (not persisted) */
  storyCool = new Map<string, number>();

  /** chronicle entry for an everyday event, rate-limited per day and per key */
  story(key: string, coolDays: number, kind: ChronicleEntry["kind"], text: string, ids: string[], witness = 4): boolean {
    const day = this.dayAbs();
    if (day !== this.storyDay) { this.storyDay = day; this.storyCount = 0; }
    if (day !== this.storyCatDay) { this.storyCatDay = day; this.storyCat.clear(); }
    if (this.storyCount >= STORIES_PER_DAY) return false;
    if ((this.storyCool.get(key) ?? -1) > this.T) return false;
    // variety: each kind of story at most once per day (some rarer: see STORY_CAT_EVERY)
    const cat = key.split(":")[0]!;
    if (this.storyCat.has(cat)) return false;
    const every = STORY_CAT_EVERY[cat] ?? 1;
    if (every > 1 && (this.storyCool.get("cat:" + cat) ?? -1) > this.T) return false;
    // [Knowledge & Chronicle] novelty filter: frequent kinds fade unless notable; may enrich the text (newspaper.ts)
    const nt = this.chronik.filter(key, kind, text, ids);
    if (nt === null) return false;
    text = nt;
    this.storyCat.add(cat);
    if (every > 1) this.storyCool.set("cat:" + cat, this.T + every * MINUTES_PER_DAY);
    this.storyCool.set(key, this.T + coolDays * MINUTES_PER_DAY);
    this.storyCount++;
    this.addChron(kind, text, ids, witness);
    return true;
  }
  mutual(a: Agent, b: Agent) { return ((a.rel[b.info.id] ?? 0) + (b.rel[a.info.id] ?? 0)) / 2; }
  pair(a: Agent, b: Agent) { return [a.info.id, b.info.id].sort().join("+"); }

  /** serious quarrels from dialogues today */ private rows = 0; private rowDay = -1;
  /** effects of an LLM dialogue's outcome (tagged by the LLM, strength from JEV "persuade") */
  dialogueOutcome(a: Agent, b: Agent, s: Script) {
    const bk = ({ faith: "Glaube", food: "Teilen", stranger: "Fremde", discovery: "Neues", work: "Obrigkeit" } as Partial<Record<Topic, string>>)[s.topic];
    const about = bk ? T.belief[bk]! : s.topic === "grief" ? T.aboutLoss : T.aboutMisc;
    const k = s.persuade ?? 0.4;
    if (s.outcome === "einigung") {
      this.setRel(a, b, (a.rel[b.info.id] ?? 0) + 0.05); this.setRel(b, a, (b.rel[a.info.id] ?? 0) + 0.05);
      if (bk) { // B moves towards A, damped by stubbornness (JEV: openness)
        const d = (a.beliefs[bk]! - b.beliefs[bk]!) * 0.08 * k * (1 - b.info.temperament.stubbornness * 0.5);
        b.beliefs[bk] = clamp(b.beliefs[bk]! + d, -1, 1);
        this.drama.onAmity(a, b); // drama: grudges melt
        this.story(`einig:${this.pair(a, b)}:${bk}`, 15, "misc", T.agreed(a.info.name, b.info.name, this.placeOf(a), about), [a.info.id, b.info.id]);
      }
    } else if (s.outcome === "streit") {
      // [Pacing] The language model likes to let conversations end in a quarrel. Between people who get on it is a tiff that is forgotten
      // tomorrow, and only so many quarrels a day are serious; otherwise a whole village ends up in feuds and before the court.
      const day = this.dayAbs(); if (this.rowDay !== day) { this.rowDay = day; this.rows = 0; }
      const sore = this.mutual(a, b) < -0.15 || (!!bk && Math.abs(a.beliefs[bk]! - b.beliefs[bk]!) > 0.9), serious = sore && this.rows < Math.max(1, Math.round(this.living().length / 50)), hurt = serious ? 0.08 : 0.02; if (serious) this.rows++;
      this.setRel(a, b, (a.rel[b.info.id] ?? 0) - hurt); this.setRel(b, a, (b.rel[a.info.id] ?? 0) - hurt);
      if (bk) { // arguments polarise a little
        const d = Math.sign(b.beliefs[bk]! - a.beliefs[bk]!) * 0.02;
        b.beliefs[bk] = clamp(b.beliefs[bk]! + d, -1, 1);
      }
      this.setEmotion(a, "anger", 0.4); this.setEmotion(b, "anger", 0.4);
      if (serious) this.drama.onDispute(a, b, 0.5, bk ? T.disputeWhy(T.belief[bk]!) : undefined); // drama: grudge / feud
      this.story(`disput:${this.pair(a, b)}:${bk ?? s.topic}`, 12, "conflict", this.chronist.say("argue", C.argue(a.info.name, b.info.name, this.placeOf(a), about)), [a.info.id, b.info.id]);
    } else if (s.outcome === "trost") {
      this.setRel(b, a, (b.rel[a.info.id] ?? 0) + 0.06); this.setRel(a, b, (a.rel[b.info.id] ?? 0) + 0.06);
      const sad = a.mournUntil > this.T || NEG.includes(a.emotion) ? a : b, other = sad === a ? b : a;
      sad.mood = Math.min(1, sad.mood + 0.1);
      this.drama.onAmity(a, b); // drama
      this.story(`trost:${other.info.id}:${sad.info.id}`, 20, "misc", T.comforts(other.info.name, sad.info.name), [other.info.id, sad.info.id]);
    }
    const first = s.lines.find((l) => l.who === "a")?.text;
    const label = T.outcome[s.outcome]!;
    this.remember(a, T.talkedA(b.info.name, about, label, first));
    this.remember(b, T.talkedB(a.info.name, about, label));
  }
  /** short place phrase (in the world's language) for where an agent is ("at the market", "outside Berger House", …) */
  placeOf(a: Agent): string {
    const b = a.inside ? this.bById.get(a.inside) : this.buildings
      .map((x) => ({ x, d: Math.hypot(x.x + x.w / 2 - a.x, x.y + x.h / 2 - a.y) }))
      .filter((o) => o.d < Math.max(o.x.w, o.x.h) / 2 + 2.5).sort((p, q) => p.d - q.d)[0]?.x;
    if (Math.hypot(PLAZA.x - a.x, PLAZA.y - a.y) < 4) return T.placePlaza;
    if (!b) return this.land.placeName(a) /* [Land] */ ?? (this.map.terrain[Math.floor(a.y) * this.map.width + Math.floor(a.x)] === "field" ? T.placeField : T.placeUnderway);
    return b.kind === "house" ? T.placeHouse(b.name) : T.placeAt[b.kind] ?? T.placeVillage;
  }
  insideCount(id: string) { let n = 0; for (const x of this.agents.values()) if (x.alive && x.inside === id) n++; return n; }

  arrivalStory(a: Agent, t: Task) {
    const r = this.rng, name = a.info.name, f = a.info.sex === "f";
    const b = t.enter ? this.bById.get(t.enter) : undefined;
    if (t.kind === "pray" && a.needs.faith > 0.6 && a.info.job !== "priest" && r.chance(0.5)) {
      const pr = this.priests[0];
      this.story(`rat:${a.info.id}`, 6, "misc", this.chronist.say("counsel", C.counsel(name, pr?.info.name)), [a.info.id, ...(pr ? [pr.info.id] : [])]);
    } else if (t.kind === "drink" && t.worry && r.chance(0.5)) {
      this.story(`sorgen:${a.info.id}`, 8, "misc", T.drownsSorrows(name, f), [a.info.id]);
    }
    if (b?.kind === "tavern") {
      const n = this.insideCount(b.id);
      if (n >= 6) this.story("gasthaus", 1, "festival", this.chronist.say("inn", C.inn(b.name, n)), [a.info.id]);
    }
    if (b?.kind === "church" && this.isSunday()) {
      const n = this.insideCount(b.id);
      if (n >= 10) this.story("gottesdienst", 1, "event", T.sundayService(n, this.priests[0]?.info.name), []);
    }
    if (t.activity === "exploring" && a.needs.curiosity > 0.4 && r.chance(0.2) && t.intentDo)
      this.story(`erkundet:${a.info.id}`, 10, "misc", T.explorerStory(name, t.intentDo), [a.info.id]);
  }

  dailyStories() {
    const r = this.rng;
    const d = this.dayAbs();
    for (const [k, until] of this.storyCool) if (until < this.T) this.storyCool.delete(k);
    if (d > 0 && d % 90 === 0) {
      this.story(`saison:${d}`, 1, "event", T.season[this.season()], [], 0);
    }
    const adults = this.living().filter((a) => this.age(a) >= 14);
    r.shuffle(adults);
    for (const a of adults) {
      const f = a.info.sex === "f";
      if (a.mood < -0.55 && r.chance(0.3))
        this.story(`truebsal:${a.info.id}`, 12, "misc", T.downcast(a.info.name), [a.info.id]);
      else if (a.mood > 0.75 && r.chance(0.12))
        this.story(`froh:${a.info.id}`, 20, "misc", this.chronist.say("happy", C.happy(a.info.name)), [a.info.id]);
      else if (a.shown !== a.emotion && NEG.includes(a.emotion) && a.intensity > 0.45 && r.chance(0.25))
        this.story(`maske:${a.info.id}`, 20, "misc", T.masked(a.info.name, EMOTION_LABEL[a.shown], EMOTION_LABEL[a.emotion], f), [a.info.id], 0);
    }
  }

  // ------------------------------------------------------------ chronicle / memory
  /** `only`: just these agents learn of it (secrets, rumours); otherwise the involved, their households and nearby witnesses */
  addChron(kind: ChronicleEntry["kind"], text: string, agentIds: string[], witnessRadius = 6, only?: string[]) {
    const t = this.time();
    const e = { id: this.nextChron++, year: t.year, day: t.day, text, agentIds, kind };
    this.chronicle.push(e);
    if (this.chronicle.length > 600) this.chronicle.shift();
    this.familie.note(e); // [Family] life stories
    this.outbox.push({ type: "chronicle", entry: { year: e.year, day: e.day, text, agentIds, kind } });
    // who knows about it? the involved, their households, and nearby witnesses
    const involved = agentIds.map((id) => this.agents.get(id)).filter(Boolean) as Agent[];
    if (only) { for (const id of only) { const a = this.agents.get(id); if (a?.alive) this.learn(a, e.id); } return e; }
    for (const a of this.living()) {
      const sees = involved.includes(a)
        || involved.some((i) => i.info.homeId === a.info.homeId)
        || involved.some((i) => !a.inside && !i.inside && Math.hypot(i.x - a.x, i.y - a.y) < witnessRadius);
      if (sees) this.learn(a, e.id);
    }
    return e;
  }
  learn(a: Agent, newsId: number) {
    if (a.knows.includes(newsId)) return false;
    a.knows.push(newsId);
    if (a.knows.length > 40) a.knows.shift();
    return true;
  }
  remember(a: Agent, text: string) {
    const t = this.time();
    if (a.memories[0]?.endsWith(text)) return; // no repetition
    a.memories.unshift(T.memoryPrefix(t.year, t.day) + text);
    if (a.memories.length > 30) a.memories.pop();
  }

  setEmotion(a: Agent, e: Emotion, intensity: number) {
    // stronger feelings override weaker ones
    const same = e === a.emotion;
    if (!same && intensity < a.intensity * 0.7 && a.emotion !== "calm") return;
    a.emotion = e;
    a.intensity = clamp(same ? Math.max(intensity, a.intensity) : intensity);
    // pretending: proud/stubborn, unsociable people hide negative feelings
    const t = a.info.temperament;
    const pBase = a.maskBias !== undefined ? 0.05 + 0.7 * a.maskBias : 0.1 + 0.45 * t.stubbornness * (1 - t.sociability);
    const pretend = NEG.includes(e) && intensity > 0.3 && this.rng.chance(pBase);
    a.shown = pretend ? (this.rng.chance(0.7) ? "calm" : "joy") : e;
  }

  // ------------------------------------------------------------ tasks & movement
  mkTask(t: Task): Task { return t; }

  assign(a: Agent, t: Task) {
    if (a.inside === AWAY && t.enter !== AWAY) return; // [Horses] not on the map: nobody can call them
    if (this.recht.held(a, t)) return; // [Law] in the cells
    if (t.kind !== "verschuettet" && this.schacht.held(a.info.id)) return; // [Deep mine] cut off below
    if (a.inside === BOAT && a.task?.kind === "boot" && a.task.until !== undefined && this.T < a.task.until && a.alive) return; // [River] out on the water
    if (a.inside === ON_RAFT && a.task?.kind === "floss" && a.task.until !== undefined && this.T < a.task.until && a.alive) return; // [Raft race] in midstream
    if (a.inside === ON_TUG && a.task?.kind === "seilfaehre" && a.task.until !== undefined && this.T < a.task.until && a.alive) return; // [Tug ferry] on the raft
    if (a.inside === IN_CART && a.task?.kind === "kiste" && a.task.until !== undefined && this.T < a.task.until && a.alive) return; // [Soapbox race] downhill
    a.task = t;
    a.path = []; a.pathIdx = 0;
    if (a.convId !== undefined && t.kind !== "talk") this.endConv(a.convId);
    const dest = t.dest;
    if (!dest) { this.arrive(a); return; }
    // already there (e.g. staying in the same building)
    if (t.enter && a.inside === t.enter) { this.arrive(a); return; }
    if (a.inside) { const b = this.bById.get(a.inside); if (b) { a.x = b.door.x + 0.5; a.y = b.door.y + 0.5; } a.inside = undefined; }
    const ok = this.planPath(a, dest, !t.enter);
    if (!ok) { this.arrive(a); return; }
    a.phase = "walk";
  }

  planPath(a: Agent, dest: Pt, offset: boolean) {
    const W = this.map.width;
    let sx = Math.floor(a.x), sy = Math.floor(a.y);
    const bank = this.fluss.lands(a); if (bank) { sx = bank.x; sy = bank.y; } // [River] on the ferry
    if (!this.stands(sy * W + sx)) { const n = this.nearestWalkable(sx, sy); sx = n.x; sy = n.y; }
    let gx = dest.x, gy = dest.y;
    if (!this.walkable(gy * W + gx)) { const n = this.nearestWalkable(gx, gy); gx = n.x; gy = n.y; }
    if (this.map.terrain[gy * W + gx] === "rock") { const n = this.gelaende.foot(gx, gy); gx = n.x; gy = n.y; } // [Ground]
    const load = this.hauls(a), p = astar(W, this.map.height, load ? this.haulCost : this.walkCost, sy * W + sx, gy * W + gx, 1, this.zaun.wall);
    if (!p) return false;
    if (!load) this.stege.walked(sy * W + sx, gy * W + gx, p); // [Crossings] a long way round is remembered
    a.path = p.slice(1).map((i) => ({ x: (i % W) + 0.5 + a.ox, y: Math.floor(i / W) + 0.5 + a.oy }));
    if (!offset && a.path.length) { const last = a.path[a.path.length - 1]!; last.x = gx + 0.5; last.y = gy + 0.5; }
    if (!a.path.length) a.path = [{ x: gx + 0.5 + (offset ? a.ox : 0), y: gy + 0.5 + (offset ? a.oy : 0) }];
    a.pathIdx = 0;
    return true;
  }

  nearestWalkable(x: number, y: number): Pt {
    const W = this.map.width, H = this.map.height;
    for (let r = 0; r < 20; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      if (this.walkable(ny * W + nx)) return { x: nx, y: ny };
    }
    return { x, y };
  }

  arrive(a: Agent) {
    const t = a.task!;
    a.phase = "do";
    a.path = []; a.pathIdx = 0;
    a.moving = false;
    t.until = this.T + t.duration;
    if (t.enter) {
      const b = this.bById.get(t.enter);
      if (t.enter === AWAY) a.inside = AWAY; // [Horses]
      if (t.enter === BOAT) { a.inside = BOAT; this.fluss.board(a); } // [River]
      if (t.enter === ON_RAFT) a.inside = ON_RAFT; // [Raft race]
      if (t.enter === ON_TUG) this.angeln.board(a); // [Tug ferry]
      if (t.enter === IN_CART) a.inside = IN_CART; // [Soapbox race]
      if (b) { a.inside = b.id; a.x = b.door.x + 0.5; a.y = b.door.y + 0.5; a.facing = "n"; }
    }
    if (t.wander) t.wander.next = this.T + (t.wander.ring === undefined ? this.rng.range(2, 10) : 0);
    this.alltag.began(a); this.hausbuch.visit(a); // [A day in a life] [Building book]
    this.arrivalStory(a, t);
  }

  /** move along path; returns true when path finished */
  move(a: Agent, dt: number): boolean {
    if (this.tram.carry(a)) return false; // [Tram] waits at the stop or sits in the car
    if (this.fluss.ferried(a)) { a.moving = false; return false; } // [River] waits for the raft or stands on it
    let dist = WALK_SPEED * dt * this.speedAt(a.x, a.y) * this.ageSpeed(a) * this.rad.speed(a);
    while (dist > 0 && a.pathIdx < a.path.length) {
      const p = a.path[a.pathIdx]!;
      const dx = p.x - a.x, dy = p.y - a.y;
      const d = Math.hypot(dx, dy);
      if (d > 1e-6) a.facing = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "e" : "w") : (dy > 0 ? "s" : "n");
      if (d <= dist) { a.x = p.x; a.y = p.y; dist -= d; a.pathIdx++; }
      else { a.x += (dx / d) * dist; a.y += (dy / d) * dist; dist = 0; }
    }
    if (a.phase === "walk") this.pfade.tread(a); // [Paths] only real ways count, not pottering about at the workplace
    a.moving = a.pathIdx < a.path.length;
    return !a.moving;
  }
  ageSpeed(a: Agent) { const g = this.age(a); return g < 3 ? 0.5 : g < 15 ? 1.1 : g > 70 ? 0.7 : g > 60 ? 0.85 : 1; }

  // ------------------------------------------------------------ decisions
  decide(a: Agent) {
    const r = this.rng;
    const t = a.info.temperament;
    const n = a.needs;
    const h = this.hour();
    const age = this.age(a);
    const home = this.bById.get(a.info.homeId) ?? this.buildings.find((b) => b.kind === "tavern")!;
    const byKind = (k: BuildingKind) => this.buildings.find((b) => b.kind === k);
    const inside = (b: Building, activity: Activity, duration: number, intentWalk: string, intentDo: string, extra: Partial<Task> = {}): Task =>
      ({ kind: extra.kind ?? activity, activity, duration, intentWalk, intentDo, dest: b.door, enter: b.id, ...extra });
    const outside = (tiles: Pt[], activity: Activity, duration: number, intentWalk: string, intentDo: string, extra: Partial<Task> = {}): Task => {
      const dest = tiles.length ? r.pick(tiles) : this.nearestWalkable(Math.floor(a.x), Math.floor(a.y));
      return { kind: extra.kind ?? activity, activity, duration, intentWalk, intentDo, dest, wander: { tiles: tiles.length ? tiles : [dest], next: 0 }, ...extra };
    };
    const near = (c: Pt, rad: number, list: Pt[]) => list.filter((p) => Math.abs(p.x - c.x) <= rad && Math.abs(p.y - c.y) <= rad);
    const wake = 6 + a.chrono * 0.75 - t.anxiety * 0.3;
    const sleepAt = 21.5 + a.chrono * 0.75 + t.sociability * 0.5;
    const minutesUntil = (hour: number) => { let d = (hour - h) * 60; if (d <= 0) d += MINUTES_PER_DAY; return d; };

    if (this.recht.preDecide(a)) return; // [Law] in the cells
    if (this.jugend.preDecide(a)) return; // [Youth] on the road, run away
    if (this.hafen.preDecide(a)) return; // [Harbour] at sea
    if (this.kutsche.preDecide(a)) return; // [Coach] on a journey
    if (this.gaslicht.preDecide(a)) return; // [Gas light] in the basket of the balloon
    if (this.schacht.preDecide(a)) return; // [Deep mine] trapped, or digging for them
    if (this.stege.stuck && this.stege.holds(a)) return; // [Crossings] behind the fallen rock
    if (this.pferde.preDecide(a)) return; // [Horses] travellers
    // babies and toddlers stay home
    if (age < 3) {
      const night = h >= 20 || h < 7;
      return this.assign(a, inside(home, night ? "sleeping" : "idle", night ? minutesUntil(7) : r.range(40, 120), "", night ? T.i.cradle : T.i.crawl));
    }

    // storm: seek shelter
    if (this.stormUntil > this.T) {
      const homeD = Math.hypot(home.door.x - a.x, home.door.y - a.y);
      const shelter = homeD < 14 ? home : this.buildings.filter((b) => b.kind !== "graveyard" && b.kind !== "well" && b.kind !== "market")
        .sort((p, q) => Math.hypot(p.door.x - a.x, p.door.y - a.y) - Math.hypot(q.door.x - a.x, q.door.y - a.y))[0]!;
      if (t.anxiety > 0.5) this.setEmotion(a, "fear", 0.3 + t.anxiety * 0.5);
      return this.assign(a, inside(shelter, "idle", Math.max(10, this.stormUntil - this.T), T.i.stormWalk, T.i.stormDo(shelter.name), { kind: "shelter", noTalk: true }));
    }

    if (this.krank.preDecide(a)) return; // [Illness] the sick stay in bed
    if (this.eremit.preDecide(a)) return; // [Hermit] alone on the mountain, lost in the fog, digging after an avalanche
    if (this.himmel.gaze(a)) return; // [Sky] the sun goes dark
    if (this.heiler.preDecide(a)) return; // [Medicine] a broken leg
    if (this.life.preDecide(a)) return; // [Life] feasts, festivals, night watch
    if (this.denker.preDecide(a)) return; // [School of thought] lectures
    if (this.erfinder.preWork(a)) return; // [Inventors] an hour at the workbench
    if (this.messe.visit(a)) return; // [Great fair]
    if (this.richtfest.lend(a)) return; // [Raising] the neighbours raise a frame, and eat afterwards
    if (this.wache.build(a)) return; // [Watch room] the building site by the well
    if (this.smithy.preDecide(a)) return; // [Smithy] night watch at the burning charcoal stack
    if (this.zeltlager.day(a)) return; // [Children's camp] four days outside
    if (this.seelen.preDecide(a)) return; // [Angel/Demon] the peddler avoids the Sunday service
    if (this.gilden.preDecide(a)) return; // [Guilds] cellar meeting, Collegium session, guild evening
    if (this.buehne.evening(a)) return; // [Stage] a play on the square
    if (this.denker.evening(a)) return; // [School of thought] a debate on the square
    if (this.nacht.evening(a)) return; // [After dark] the secret circle
    if (this.himmel.evening(a)) return; // [Sky] shooting stars and comets
    if (this.wahl.square(a)) return; // [Election] speeches and the vote
    if (this.naehe.preDecide(a)) return; // [Romance] off to a date with the sweetheart / secret lover

    // sleep
    const night = h >= sleepAt || h < wake;
    if (night && this.zeltlager.night(a, minutesUntil(wake))) return; // [Children's camp] in a tent
    if (this.signalturm.freeTime(a) || a.info.id === this.sternwarte.who && this.sternwarte.freeTime(a)) return; // [Signal tower] [Observatory] awake while the others sleep
    if (night || n.energy < 0.12) {
      return this.assign(a, inside(home, "sleeping", night ? minutesUntil(wake) : 120, T.i.goSleep, T.i.sleep, { kind: "sleep", noTalk: true }));
    }

    // festival
    if (this.festivalUntil > this.T && (t.sociability > 0.25 || r.chance(0.5))) {
      const act: Activity = age >= 16 && r.chance(0.4) ? "drinking" : r.chance(0.5) ? "talking" : "idle";
      this.setEmotion(a, "joy", 0.5 + t.sociability * 0.4);
      return this.assign(a, outside(this.tiles.plaza, act, r.range(30, 90), T.i.festivalWalk, age < 15 ? T.i.festivalKid : T.i.festivalAdult, { kind: "festival" }));
    }

    // moral dilemma: found purse
    if (a.dilemma) return this.handleDilemma(a);

    // mourning
    if (a.mournUntil > this.T && r.chance(0.35) && this.tiles.graveyard.length) {
      return this.assign(a, outside(this.tiles.graveyard, "mourning", r.range(30, 70), T.i.mournWalk, T.i.mourn(this.firstById(a.mournFor)), { kind: "mourn" }));
    }

    // hunger
    if (n.hunger > 0.55) {
      const tavern = byKind("tavern");
      const lunch = (h > 11 && h < 14) || (h > 18 && h < 20.5);
      if (tavern && lunch && age >= 16 && a.coins >= 2 && r.chance(t.sociability * 0.6)) {
        return this.assign(a, inside(tavern, "eating", r.range(35, 60), T.i.eatInnWalk, T.i.eatInnDo, { kind: "eat", onDone: (x) => { this.pay(x, 2); this.eat(x); } }));
      }
      return this.assign(a, inside(home, "eating", r.range(20, 40), T.i.eatHomeWalk, T.i.eatHomeDo, { kind: "eat", onDone: (x) => this.eat(x) }));
    }

    // conscience / faith unrest → church
    const church = byKind("church");
    if (church && n.faith > 0.65 && a.info.job !== "priest") {
      if (this.ai?.faith(a)) return;
      return this.gespraech.faith(a); // [Talk] church, a friend, the inn or home, by belief and character
    }
    // Sunday service
    if (church && this.isSunday() && h >= 8.5 && h < 10.5 && r.chance(0.25 + 0.6 * (a.beliefs.Glaube! + 1) / 2)) {
      return this.assign(a, inside(church, "praying", Math.max(20, (11 - h) * 60), T.i.sundayWalk, T.i.sundayDo, { kind: "pray" }));
    }

    if (this.kloster.preWork(a)) return; // [Monastery] their own day
    if (this.wasser.preWork(a)) return; // [Water] fetching water, cleaning day
    if (this.fluss.preWork(a)) return; // [River] fishing from the boats
    if (this.ausflug.go(a)) return; // [School trips] the class is out
    if (this.pilze.go(a)) return; // [Mushrooms] into the woods with a basket
    if (this.kasse.who === a.info.id && this.kasse.freeTime(a)) return; // [Mutual fund] on pay day the treasurer goes round before other work, the office shuts at six
    if (this.entenrennen.watch(a) || this.hangbuehne.freeTime(a) || this.umbau.help(a) || this.bagger.duty(a) || this.vermesser.duty(a)) return; // [Duck race] [Hillside stage] [Moving day] [Steam shovel] [Surveyor]
    if (this.weite.freeTime(a) || this.tiefwald.freeTime(a) || this.kueste.freeTime(a) || this.gebirge.freeTime(a) || this.wueste.freeTime(a) || this.rast.freeTime(a) || this.verbund.freeTime(a) || this.natur.freeTime(a)) return; // [Plains] [Deep forest] [Coast] [Mountains]
    if (this.scheuchen.freeTime(a) || this.eiswagen.freeTime(a) || this.tierarzt.freeTime(a) || this.detektei.freeTime(a) || this.skihuette.watch(a)) return; // [Scarecrows] [Ice cream cart] [Vet] [Detective] [Ski hill]
    if (this.angeln.contest(a) || this.redaktion.morning(a) || this.backofen.freeTime(a) || this.uhrmacher.misled(a)) return; // [Fishing contest] [Newspaper office] [Village oven] [Clockmaker]
    if (this.seifenkiste.freeTime(a) || this.zeitkapsel.freeTime(a) || this.fundbuero.bid(a) || this.storchennest.freeTime(a)) return; // [Soapbox race] [Time capsule] [Lost property] [Stork nest]
    if (this.kinderstube.freeTime(a) || this.flossrennen.freeTime(a) || this.flaschenpost.freeTime(a) || this.wasserturm.freeTime(a)) return; // [Day nursery] [Raft race] [Message in a bottle] [Water tower]
    if (this.waschtag.freeTime(a) || this.drachentag.freeTime(a) || this.feger.freeTime(a)) return; // [Wash day] [Kite day] [Chimney sweep]
    if (this.flohmarkt.free(a) && this.flohmarkt.freeTime(a)) return; // [Flea market] whoever has a stall takes the morning off
    if (this.entw.preWork(a)) return; // [Development] young apprentices at school in the morning, communal work, visiting scholars
    // work / school
    const job = a.info.job;
    const workday = !this.isSunday();
    const workPlace = a.workId ? this.bById.get(a.workId) : undefined;
    if (this.zahn.duty(a)) return; // [Dentist] works by day, and whoever has a toothache may leave work
    if (job === "child") {
      const school = byKind("school");
      if (school && workday && age >= 6 && h >= 7.8 && h < 13) {
        return this.assign(a, inside(school, "learning", Math.max(15, (13 - h) * 60), T.i.schoolWalk, T.i.schoolDo, { kind: "school" }));
      }
      if (this.kuerbisnacht.freeTime(a) || this.baumhaus.freeTime(a) || this.riesenrad.freeTime(a) || this.schokofabrik.freeTime(a) || this.seilbahn.freeTime(a) || this.angeln.freeTime(a) || this.uhrmacher.freeTime(a) || this.palmenhaus.freeTime(a) || this.raddampfer.freeTime(a) || this.skihuette.freeTime(a) || this.rohrpost.freeTime(a) || this.fundbuero.freeTime(a) || this.irrgarten.freeTime(a) || this.bildhauer.freeTime(a) || this.drachentag.freeTime(a) || this.konditorei.freeTime(a) || this.stadtpark.freeTime(a) || this.leihbuch.freeTime(a)) return; // [Pumpkin night] [Tree house] [Ferris wheel] [Pastry shop] [Town park] [Lending library]
      if (this.glocke.freeTime(a) || this.biber.freeTime(a) || this.papiermuehle.freeTime(a)) return; // [Bell foundry] [Beavers] [Paper mill] children watch the casting and the beavers, and collect rags
      if (this.eiskeller.freeTime(a) || this.flieger.freeTime(a) || this.badestelle.freeTime(a)) return; // [Ice house] [Flying machine] [Swimming hole]
      if (this.strauch.freeTime(a)) return; // [Bushes] berries
      if (this.jugend.freeTime(a)) return; // [Youth] dares, chores
      if (this.freizeit.childPlay(a)) return; // [Leisure] tag, hide-and-seek, marbles
      const play = near(home.door, 5, [...this.tiles.plaza, ...this.tiles.meadow, ...this.tiles.river].concat(this.neighbourTiles(home.door, 3)));
      if (r.chance(0.3 + t.curiosity * 0.4)) return this.assign(a, outside(play.length ? play : this.tiles.plaza, "idle", r.range(30, 80), T.i.playWalk, T.i.playDo, { kind: "play" }));
      return this.assign(a, inside(home, "idle", r.range(30, 60), T.i.goHome, T.i.playHomeDo));
    }
    const workStart = job === "innkeeper" ? 10 : job === "baker" ? 5.5 : 7;
    const workEnd = job === "innkeeper" ? 23 : job === "teacher" ? 13.5 : job === "baker" ? 14 : 17;
    const inWork = workday && h >= workStart && h < workEnd && job !== "elder";
    if (inWork && workPlace && r.chance(0.9 - (n.curiosity > 0.8 ? 0.3 : 0))) {
      return this.assign(a, this.workTask(a, workPlace, workEnd));
    }

    // free time: maybe test a hunch / practise a conviction (knowledge as a process)
    if (this.plaene.freeTime(a)) return; // [Plans] one thing after the other, for a reason
    if (this.bitten.freeTime(a)) return; // [Petitions] asks for a sign
    if (this.strauch.freeTime(a)) return; // [Bushes] with a basket
    if (this.krieg.freeTime(a)) return; // [War] militia drill
    if (this.druck.freeTime(a)) return; // [Printing] reads
    if (this.stadtleben.freeTime(a)) return; // [Town] market day, evening strolls
    if (this.wasserbau.freeTime(a)) return; // [Water works] the broken bank, the silted canal
    if (this.fuersorge.freeTime(a)) return; // [Care] look in on an old person
    if (this.erfinder.freeTime(a)) return; // [Inventors] at the workbench, kites
    if (this.keller.freeTime(a)) return; // [Cellars] grape harvest
    if (this.winter.freeTime(a)) return; // [Winter] snow, ice, winter market
    if (this.post.freeTime(a)) return; // [Post] a letter
    if (this.museum.freeTime(a)) return; // [Museum] a visit
    if (this.therme.freeTime(a)) return; // [Hot springs] a warm bath
    if (this.musik.freeTime(a)) return; // [Band] rehearsal
    if (this.raetsel.freeTime(a)) return; // [Riddles] questions from door to door
    if (this.mode.freeTime(a)) return; // [Fashion] dye plants, vats, needle
    if (this.garten.freeTime(a)) return; // [Gardens] an hour in the garden
    if (this.eremit.freeTime(a)) return; // [Hermit] up the mountain for advice
    if (this.kaffee.freeTime(a)) return; // [Coffee] a cup and a game
    if (this.akademie.freeTime(a)) return; // [Academy] an hour in the lecture hall
    if (this.wetterwarte.freeTime(a)) return; // [Weather house] instruments, questions about tomorrow
    if (this.kutsche.freeTime(a)) return; // [Coach] looks at the horses
    if (this.alchemie.freeTime(a)) return; // [Alchemy] at the still, watching the fireworks
    if (this.maler.freeTime(a)) return; // [Studio] paints, sits, looks
    if (this.maschine.freeTime(a)) return; // [Steam] at the boiler, in front of the window
    if (this.feuerwehr.freeTime(a)) return; // [Fire crew] Sunday drill
    if (this.falken.freeTime(a)) return; // [Working animals] at the loft, out with the falcon
    if (this.eisenbahn.freeTime(a)) return; // [Railway] lays rails, takes the train
    if (this.ballspiel.freeTime(a)) return; // [Ball club] trains, plays, shouts advice
    if (this.ausflug.freeTime(a)) return; // [School trips] looks for the missing child
    if (this.zirkus.freeTime(a)) return; // [Circus] under the big top
    if (this.nachtmarkt.freeTime(a)) return; // [Night market] under the lanterns
    if (this.rad.freeTime(a)) return; // [Bicycles] the race, a ride
    if (this.zoo.freeTime(a)) return; // [Little zoo] feeding time
    if (this.imker.freeTime(a)) return; // [Beekeeper] at the hives, after a swarm
    if (this.strom.freeTime(a)) return; // [Electric light] at the switchboard, under the lamps
    if (this.pilze.freeTime(a)) return; // [Mushrooms] soup on the square
    if (this.spielzeug.freeTime(a)) return; // [Toys] the puppet stage
    if (this.kino.freeTime(a)) return; // [Moving pictures] at the crank, in the audience
    if (this.abend.freeTime(a)) return; // [Evening classes] in the school, by lamplight
    if (this.glocke.freeTime(a)) return; // [Bell foundry] round the pit, at the mould
    if (this.biber.freeTime(a)) return; // [Beavers] very quietly
    if (this.kaeserei.freeTime(a)) return; // [Dairy] in the cellar, tasting
    if (this.seife.freeTime(a)) return; // [Soap maker] at the kettle, a present
    if (this.saline.freeTime(a)) return; // [Salt works] at the pans
    if (this.papiermuehle.freeTime(a)) return; // [Paper mill] at the vat, for rags
    if (this.telefon.freeTime(a)) return; // [Telephone] at the exchange, a call
    if (this.tram.freeTime(a)) return; // [Tram] in the depot, laying rails
    if (this.radio.freeTime(a)) return; // [Radio] at the microphone, at home for the serial, in the street
    if (this.auto.freeTime(a)) return; // [Motor car] under the car, at the pond
    if (this.kuerbisnacht.freeTime(a)) return; // [Pumpkin night] costumes, lanterns, the one about the hand
    if (this.riesenrad.freeTime(a)) return; // [Ferris wheel] a ride, or good advice from below
    if (this.seilbahn.freeTime(a)) return; // [Cable car] up the hill, soup with a view
    if (this.angeln.freeTime(a) || this.uhrmacher.freeTime(a) || this.palmenhaus.freeTime(a) || this.redaktion.freeTime(a) || this.raddampfer.freeTime(a)) return; // [Tug ferry] [Clockmaker] [Palm house] [Newspaper office] [Paddle steamer]
    if (this.skihuette.freeTime(a) || this.rohrpost.freeTime(a)) return; // [Ski hill] [Tube mail]
    if (this.altbauhof.freeTime(a)) return; // [Salvage yard]
    if (this.schokofabrik.freeTime(a)) return; // [Chocolate factory] follows the smell
    if (this.fundbuero.freeTime(a)) return; // [Lost property] something is missing, or going cheap
    if (this.bildhauer.freeTime(a)) return; // [Sculptor and fountain] on the rim, a coin over the shoulder
    if (this.irrgarten.freeTime(a)) return; // [Hedge maze] left, left, right, bench
    if (this.kaufhaus.freeTime(a)) return; // [Department store] hats, second floor
    if (this.sternwarte.freeTime(a)) return; // [Observatory] a look at the moon
    if (this.konditorei.freeTime(a)) return; // [Pastry shop]
    if (this.stadtpark.freeTime(a)) return; // [Town park] a bench, a boat, the band
    if (this.leihbuch.freeTime(a)) return; // [Lending library] borrows and reads
    if (this.baumhaus.freeTime(a)) return; // [Tree house] knows nothing about it
    if (this.flieger.freeTime(a)) return; // [Flying machine] builds, or looks up
    if (this.eiskeller.freeTime(a)) return; // [Ice house] saws ice, eats ice
    if (this.badestelle.freeTime(a)) return; // [Swimming hole]
    if (this.flohmarkt.freeTime(a)) return; // [Flea market]
    if (this.barbier.freeTime(a)) return; // [Barber]
    if (this.lauben.freeTime(a)) return; // [Allotments]
    if (this.gaslicht.freeTime(a)) return; // [Gas light] looks up at the balloon, strolls under the lamps
    if (this.theater.freeTime(a)) return; // [Theatre] rehearses, plays, sits in the third row
    if (this.kasse.freeTime(a)) return; // [Mutual fund] collects, waits for the pension
    if (this.telegraf.freeTime(a)) return; // [Telegraph] poles, the key, a move at chess
    if (this.photo.freeTime(a)) return; // [Photographer] holds still
    if (this.hotel.freeTime(a)) return; // [Grand hotel] tea, trunks
    if (this.grabung.freeTime(a)) return; // [Beneath] digging
    if (this.gefaehrten.freeTime(a)) return; // [Companions] a round with the dog
    if (this.heilige.freeTime(a)) return; // [Saints] a candle at the shrine
    if (this.figures.decide(a)) return; // [Figures] everyday role of a special figure
    if (this.know.maybeTest(a)) return;
    // the AI (JEV) may choose; otherwise rules
    if (this.gilden.freeTime(a)) return; // [Guilds] build the Collegium's tower
    if (this.entw.freeTime(a)) return; // [Development] volunteer at the council's project
    if (this.wesen.freeTime(a)) return; // [Being] pray / build at the altar
    if (this.wohnen.freeTime(a)) return; // [Housing] lend a hand at a construction site
    if (this.life.freeTime(a)) return; // [Life] a step towards a life goal
    if (this.obst.freeTime(a)) return; // [Craft] fruit picking
    if (this.wasser.freeTime(a)) return; // [Water] laundry, bathhouse
    if (this.kueche.freeTime(a)) return; // [Table] beehives
    if (this.jahr.freeTime(a)) return; // [Seasons] firewood, supplies
    if (this.dorf.freeTime(a)) return; // [Village life] skittles match
    if (this.weiler.freeTime(a)) return; // [Villages] build together
    if (this.land.freeTime(a)) return; // [Land] gathering / fishing trips
    if (this.freizeit.freeTime(a)) return; // [Leisure] varied leisure (skittles, dancing, storytelling evenings, …)
    if (this.ai?.leisure(a)) return;
    if (this.gespraech.freeTime(a)) return; // [Talk] to see somebody for a reason, or whatever mood and season suggest
    return this.leisure(a);
  }

  /** helpers shared by decide() and the AI choice handlers */
  taskHelpers(a: Agent) {
    const r = this.rng;
    const inside = (b: Building, activity: Activity, duration: number, intentWalk: string, intentDo: string, extra: Partial<Task> = {}): Task =>
      ({ kind: extra.kind ?? activity, activity, duration, intentWalk, intentDo, dest: b.door, enter: b.id, ...extra });
    const outside = (tiles: Pt[], activity: Activity, duration: number, intentWalk: string, intentDo: string, extra: Partial<Task> = {}): Task => {
      const dest = tiles.length ? r.pick(tiles) : this.nearestWalkable(Math.floor(a.x), Math.floor(a.y));
      return { kind: extra.kind ?? activity, activity, duration, intentWalk, intentDo, dest, wander: { tiles: tiles.length ? tiles : [dest], next: 0 }, ...extra };
    };
    const byKind = (k: BuildingKind) => this.weiler.near(a, k) /* [Villages] their own chapel, market, well */ ?? this.buildings.find((b) => b.kind === k);
    const home = this.bById.get(a.info.homeId) ?? this.buildings.find((b) => b.kind === "tavern")!;
    return { inside, outside, byKind, home };
  }

  friendsOf(a: Agent, n: number): Agent[] {
    return Object.entries(a.rel).filter(([id, v]) => v > 0.1 && this.agents.get(id)?.alive && id !== a.info.id)
      .sort((p, q) => q[1] - p[1]).slice(0, n).map(([id]) => this.agents.get(id)!);
  }

  workHours(a: Agent) {
    const job = a.info.job, h = this.hour();
    const workStart = job === "innkeeper" ? 10 : job === "baker" ? 5.5 : 7;
    const workEnd = job === "innkeeper" ? 23 : job === "teacher" ? 13.5 : job === "baker" ? 14 : 17;
    return { workEnd, inWork: !this.isSunday() && h >= workStart && h < workEnd && job !== "elder" && job !== "child" };
  }

  /** free-time options for the decision model (key → description in the world's language) */
  leisureOptions(a: Agent): Record<string, string> {
    const h = this.hour(), age = this.age(a);
    const L = T.leisure;
    const o: Record<string, string> = {};
    if (this.workHours(a).inWork && a.workId) o.work = L.work!;
    if (h < 19) o.explore = L.explore!;
    if (age >= 16 && a.coins > 0 && h >= 11) o.tavern = L.tavern!;
    o.church = L.church!;
    if (this.friendsOf(a, 1).length) o.visit = L.visit!;
    o.plaza = L.plaza!;
    o.home_out = L.home_out!;
    o.home = L.home!;
    return o;
  }

  /** free time: `choice` from the AI, or undefined → the original rule-based choice */
  leisure(a: Agent, choice?: string, friendId?: string) {
    const r = this.rng;
    const t = a.info.temperament;
    const n = a.needs;
    const h = this.hour();
    const age = this.age(a);
    const job = a.info.job;
    const { inside, outside, byKind, home } = this.taskHelpers(a);
    const church = byKind("church");
    const tavern = byKind("tavern");
    const exploreTask = () => {
      const pool = this.land.explorePool(a) /* [Land] to the edge of the known land */ ?? r.weighted([this.tiles.forest, this.tiles.river, this.tiles.hills, this.tiles.meadow], (l) => l.length ? 1 : 0);
      return this.assign(a, outside(pool.length ? pool.slice() : this.tiles.meadow, "exploring", r.range(40, 100), T.i.exploreWalk, T.i.exploreDo, { kind: "explore", onDone: (x) => this.tryDiscover(x) }));
    };
    const tavernTask = () => this.assign(a, inside(tavern!, "drinking", r.range(50, 140), T.i.innWalk, T.i.innDo, { kind: "drink", onDone: (x) => { this.kueche.meal(x) /* [Table] */; this.pay(x, 1); x.needs.social = clamp(x.needs.social - 0.4); } }));
    const plazaTask = () => this.assign(a, outside((r.chance(0.7) ? this.weiler.green(a) : undefined) /* [Villages] around their own well */ ?? this.tiles.plaza, "idle", r.range(25, 70), T.i.plazaWalk, T.i.plazaDo, { kind: "plaza" }));
    const visitTask = (friend: Agent) => {
      const fh = this.bById.get(friend.info.homeId);
      if (!fh) return false;
      this.assign(a, outside(this.neighbourTiles(fh.door, 2), "idle", r.range(20, 50), T.i.visitWalk(this.first(friend)), T.i.visitDo(this.first(friend)), { kind: "visit" }));
      return true;
    };
    const homeOutTask = () => this.assign(a, outside(this.neighbourTiles(home.door, 3), "idle", r.range(20, 50), T.i.goHome, T.i.homeOutDo, { kind: "home_out" }));
    const homeTask = () => this.assign(a, inside(home, "idle", r.range(30, 80), T.i.goHome, T.i.homeDo, { kind: "home" }));

    if (choice) {
      switch (choice) {
        case "work": { const wp = a.workId ? this.bById.get(a.workId) : undefined; if (wp) return this.assign(a, this.workTask(a, wp, this.workHours(a).workEnd)); break; }
        case "explore": return exploreTask();
        case "tavern": if (tavern && a.coins > 0) return tavernTask(); break;
        case "church": if (church) return this.assign(a, inside(church, "praying", r.range(30, 60), T.i.churchWalk, T.i.churchDo, { kind: "pray" })); break;
        case "visit": {
          const f = (friendId ? this.agents.get(friendId) : undefined) ?? this.friendsOf(a, 1)[0];
          if (f?.alive && visitTask(f)) return;
          break;
        }
        case "plaza": return plazaTask();
        case "home_out": return homeOutTask();
        case "home": return homeTask();
      }
    }

    // ---- rules (original behaviour)
    // curiosity
    if (n.curiosity > 0.6 && n.hunger < 0.5 && r.chance(0.4 + t.curiosity * 0.5)) return exploreTask();
    // evening & leisure
    if (tavern && age >= 16 && h >= 17 && n.social > 0.3 && r.chance(t.sociability * 0.8) && a.coins > 0) return tavernTask();
    const roll = r.next();
    if (roll < 0.3 + t.sociability * 0.3) return plazaTask();
    if (roll < 0.55 && church && job === "elder") {
      return this.assign(a, inside(church, "praying", r.range(30, 60), T.i.churchWalk, T.i.churchDo));
    }
    if (roll < 0.7) {
      const friendIdR = Object.entries(a.rel).filter(([id, v]) => v > 0.3 && this.agents.get(id)?.alive).sort((p, q) => q[1] - p[1])[0]?.[0];
      const friend = friendIdR ? this.agents.get(friendIdR) : undefined;
      if (friend && visitTask(friend)) return;
    }
    if (roll < 0.85) return homeOutTask();
    return homeTask();
  }

  /** old enough for the inn and able to pay for a jug */
  mayDrink(a: Agent) { return this.age(a) >= 16 && a.coins >= 1; }
  /** pay up to `n` coins; nobody's purse goes below zero */
  pay(a: Agent, n: number) { a.coins = Math.max(0, a.coins - n); }

  /** restless conscience: AI choice (church / tavern / friend / home) or rules */
  faithChoice(a: Agent, choice?: string, friendId?: string) {
    const r = this.rng;
    const { inside, outside, byKind, home } = this.taskHelpers(a);
    const church = byKind("church"), tavern = byKind("tavern");
    const f = a.info.sex === "f";
    if (choice === "tavern" && tavern && this.mayDrink(a))
      return this.assign(a, inside(tavern, "drinking", r.range(40, 90), T.i.distractWalk, T.i.drown(f), { kind: "drink", worry: true, onDone: (x) => { x.needs.faith = clamp(x.needs.faith - 0.25); this.pay(x, 1); } }));
    if (choice === "home")
      return this.assign(a, inside(home, "idle", r.range(40, 90), T.i.broodWalk, T.i.broodDo, { kind: "brood", onDone: (x) => { x.needs.faith = clamp(x.needs.faith - 0.15); } }));
    if (choice === "friend" && friendId) {
      const fr = this.agents.get(friendId);
      const fh = fr?.alive ? this.bById.get(fr.info.homeId) : undefined;
      if (fr && fh) return this.assign(a, outside(this.neighbourTiles(fh.door, 2), "talking", r.range(30, 60), T.i.confideWalk(this.first(fr)), T.i.confideDo(this.first(fr)), { kind: "confide", onDone: (x) => { x.needs.faith = clamp(x.needs.faith - 0.3); this.setRel(x, fr, (x.rel[fr.info.id] ?? 0) + 0.05); } }));
    }
    if (choice === "church" && church)
      return this.assign(a, inside(church, "praying", r.range(40, 80), T.i.counselWalk, T.i.prayDo, { kind: "pray" }));
    // rules
    const toTavern = a.beliefs.Glaube! < -0.3 && this.mayDrink(a) && tavern;
    if (toTavern) return this.assign(a, inside(tavern!, "drinking", r.range(40, 90), T.i.distractWalk, T.i.drownRule(f), { kind: "drink", worry: true, onDone: (x) => { x.needs.faith = clamp(x.needs.faith - 0.25); this.pay(x, 1); } }));
    return this.assign(a, inside(church!, "praying", r.range(40, 80), T.i.counselWalk, T.i.prayDo, { kind: "pray" }));
  }

  /** a gives part of what it has to a hungry b (AI decision on scarcity) */
  share(a: Agent, b: Agent) {
    const amount = Math.min(Math.round(a.coins * 0.3), 10);
    a.coins -= amount; b.coins += amount;
    b.needs.hunger = clamp(b.needs.hunger - 0.35);
    this.setRel(b, a, (b.rel[a.info.id] ?? 0) + 0.3);
    this.setRel(a, b, (a.rel[b.info.id] ?? 0) + 0.1);
    this.setEmotion(b, "joy", 0.6);
    a.needs.faith = clamp(a.needs.faith - 0.2);
    this.remember(a, T.sharedA(b.info.name));
    this.remember(b, T.sharedB(a.info.name));
    this.story(`teilen:${a.info.id}`, 10, "event", T.sharedStory(a.info.name, b.info.name), [a.info.id, b.info.id]);
  }

  /** reaction of an established villager to a newcomer (AI decision) */
  reactToStranger(a: Agent, s: Agent, helps: boolean) {
    if (helps) {
      this.setRel(s, a, (s.rel[a.info.id] ?? 0) + 0.35);
      this.setRel(a, s, (a.rel[s.info.id] ?? 0) + 0.2);
      this.remember(a, T.helpedA(s.info.name));
      this.remember(s, T.helpedB(a.info.name));
      this.story(`hilft:${s.info.id}`, 30, "arrival", T.helpedStory(a.info.name, s.info.name, a.info.sex === "f", s.info.sex === "f"), [a.info.id, s.info.id]);
    } else {
      this.setRel(a, s, (a.rel[s.info.id] ?? 0) - 0.15);
      this.remember(a, T.distrust(s.info.name));
    }
  }

  /** keep both partners talking while the LLM writes their dialogue (real ms → village minutes, ≤ 60) */
  holdConv(id: number, realMs: number) {
    const c = this.convs.get(id);
    if (!c) return;
    const until = this.T + clamp((realMs / 1000) * Math.max(1, this.speed) / REAL_SECONDS_PER_VILLAGE_MINUTE, 2, 95); // [Village dialogue] cap was 60
    for (const pid of [c.a, c.b]) {
      const p = this.agents.get(pid);
      if (p?.task?.kind === "talk" && p.convId === id) p.task.until = Math.max(p.task.until ?? 0, until);
    }
  }

  /** an LLM dialogue arrived: give the conversation enough time for all lines */
  extendConv(id: number, lines: number, pace = this.linePace()) {
    const c = this.convs.get(id);
    if (!c) return;
    c.idx = 0;
    const until = this.T + lines * pace + 1;
    for (const pid of [c.a, c.b]) {
      const p = this.agents.get(pid);
      if (p?.task?.kind === "talk" && p.convId === id) p.task.until = Math.max(p.task.until ?? 0, until);
    }
  }
  /** village minutes between dialogue lines: ≈2.6 s real (readable bubbles), 1.2 … 3 minutes */
  linePace() { return clamp((5.2 * Math.max(1, this.speed)) / REAL_SECONDS_PER_VILLAGE_MINUTE, 1.2, 4); } // speech bubbles held twice as long (owner's wish 2026-12-19)

  neighbourTiles(c: Pt, rad: number): Pt[] {
    const out: Pt[] = [];
    const W = this.map.width;
    for (let dy = -rad; dy <= rad; dy++) for (let dx = -rad; dx <= rad; dx++) {
      const x = c.x + dx, y = c.y + dy;
      if (x < 0 || y < 0 || x >= W || y >= this.map.height) continue;
      if (this.walkable(y * W + x)) out.push({ x, y });
    }
    return out;
  }

  workTask(a: Agent, wp: Building, workEnd: number): Task {
    const r = this.rng;
    const h = this.hour();
    const left = Math.max(15, (workEnd - h) * 60);
    const dur = Math.min(left, r.range(60, 140));
    const season = this.season();
    const near = (c: Pt, rad: number, list: Pt[]) => list.filter((p) => Math.abs(p.x - c.x) <= rad && Math.abs(p.y - c.y) <= rad);
    const inside = (intentWalk: string, intentDo: string, activity: Activity = "working", extra: Partial<Task> = {}): Task =>
      ({ kind: "work", activity, duration: dur, intentWalk, intentDo, dest: wp.door, enter: wp.id, ...extra });
    const pt = this.land.partyTask(a, dur); if (pt) return pt; // [Finds] out against a danger
    const vt = this.weiler.workTask(a, dur); if (vt) return vt; // [Villages]
    const he = this.herde.workTask(a, dur); if (he) return he; // [Herds] shepherds
    const ec = this.economy.workTask(a, wp, workEnd); if (ec) return ec; // [Economy] field cycle, mill, bakery, timber, workshops
    const gl = this.gelaende.workTask(a, dur); if (gl) return gl; // [Ground] rock, stones, slopes
    const ub = this.umbau.workTask(a, dur) ?? this.erdbau.workTask(a, dur); if (ub) return ub; // [Rebuilding] [Earthworks]
    const ld = this.land.workTask(a, wp, workEnd); if (ld) return ld; // [Land] clearing, fishing, new fields, quarry
    const sm = this.smithy.workTask(a, wp, workEnd); if (sm) return sm; // [Smithy] charcoal burner, ore mine, forge, wood for the charcoal stack
    const hw = this.handwerk.workTask(a) ?? this.tischler.workTask(a); if (hw) return hw; // [Homes] roofers, masons and carpenters with a customer, [Furniture] the joiner
    const wt = this.wohnen.workTask(a); if (wt) return wt; // [Housing] carpenters/woodcutters at construction sites
    const lt = this.life.workTask(a, wp, workEnd); if (lt) return lt; // [Life] new trades
    const nt = this.entw.workTask(a, wp, workEnd) ?? this.forst.workTask(a, wp, workEnd) ?? this.meister.workTask(a, wp, workEnd) /* [Craft] potter */ ?? this.kueche.workTask(a, wp, workEnd) /* [Table] brewer */ ?? this.wasser.workTask(a, wp, workEnd) /* [Water] bath keeper */; if (nt) return nt; // [Development] tanner, [Forest] forester
    switch (a.info.job) {
      case "farmer": {
        if (season === "winter" || r.chance(0.15)) return inside(T.i.farmWalk, T.i.farmDo);
        const mill = this.buildings.find((b) => b.kind === "mill");
        if (season === "autumn" && mill && r.chance(0.25)) {
          return { kind: "work", activity: "working", duration: r.range(10, 20), intentWalk: T.i.grainWalk, intentDo: T.i.grainDo, dest: mill.door, enter: mill.id, carryWalk: "wheat" };
        }
        const fields = near(wp.door, 9, this.tiles.fields);
        const verb = T.i.fieldDo[season];
        const dest = fields.length ? r.pick(fields) : wp.door;
        return { kind: "work", activity: "working", duration: dur, intentWalk: T.i.fieldWalk, intentDo: verb, dest, wander: { tiles: near(dest, 2, fields), next: 0 }, carryDo: season === "autumn" ? "wheat" : undefined };
      }
      case "woodcutter": {
        if (r.chance(0.25)) return inside(T.i.woodWalk, T.i.woodDo, "working", { carryWalk: "wood" });
        const forest = near(wp.door, 12, this.tiles.forest);
        const dest = forest.length ? r.pick(forest) : wp.door;
        return { kind: "work", activity: "working", duration: dur, intentWalk: T.i.forestWalk, intentDo: T.i.forestDo, dest, wander: { tiles: near(dest, 2, this.tiles.forest), next: 0 }, carryWalk: "tools" };
      }
      case "baker": {
        const market = this.buildings.find((b) => b.kind === "market");
        if (market && r.chance(0.2)) return { kind: "work", activity: "trading", duration: r.range(20, 40), intentWalk: T.i.breadWalk, intentDo: T.i.breadDo, dest: market.door, carryWalk: "bread", carryDo: "bread", wander: { tiles: this.neighbourTiles(market.door, 1), next: 0 } };
        return inside(T.i.bakeWalk, T.i.bakeDo);
      }
      case "miller": {
        const bakery = this.buildings.find((b) => b.kind === "bakery");
        if (bakery && r.chance(0.15)) return { kind: "work", activity: "working", duration: r.range(8, 15), intentWalk: T.i.flourWalk, intentDo: T.i.flourDo, dest: bakery.door, enter: bakery.id, carryWalk: "flour" };
        return inside(T.i.millWalk, T.i.millDo);
      }
      case "smith": return inside(T.i.smithWalk, T.i.smithDo);
      case "innkeeper": return inside(T.i.innkeeperWalk, T.i.innkeeperDo);
      case "teacher": return inside(T.i.teacherWalk, T.i.teacherDo);
      case "merchant": {
        if (r.chance(0.12)) {
          const edge = r.chance(0.5) ? this.tiles.eastEdge : this.tiles.westEdge;
          return { kind: "work", activity: "trading", duration: r.range(10, 20), intentWalk: T.i.travelWalk, intentDo: T.i.travelDo, dest: edge, carryWalk: "coins", carryDo: "tools" };
        }
        return { kind: "work", activity: "trading", duration: dur, intentWalk: T.i.marketWalk, intentDo: T.i.marketDo, dest: wp.door, wander: { tiles: this.neighbourTiles(wp.door, 2).filter((p) => this.map.terrain[p.y * this.map.width + p.x] === "plaza"), next: 0 } };
      }
      case "priest": {
        const troubled = this.living().filter((x) => x.needs.faith > 0.6 && x.info.id !== a.info.id && !x.inside);
        if (troubled.length && r.chance(0.35)) {
          const t = r.pick(troubled);
          const hb = this.bById.get(t.info.homeId)!;
          return { kind: "work", activity: "talking", duration: r.range(20, 40), intentWalk: T.i.comfortWalk(this.first(t)), intentDo: T.i.comfortDo(this.first(t)), dest: hb.door, wander: { tiles: this.neighbourTiles(hb.door, 1), next: 0 } };
        }
        if (r.chance(0.2) && this.tiles.graveyard.length) return { kind: "work", activity: "praying", duration: r.range(20, 40), intentWalk: T.i.graveWalk, intentDo: T.i.graveDo, dest: this.rng.pick(this.tiles.graveyard), wander: { tiles: this.tiles.graveyard, next: 0 } };
        return inside(T.i.sermonWalk, T.i.sermonDo, "praying");
      }
      case "scholar": {
        if (r.chance(0.55)) {
          const pool = r.weighted([this.tiles.forest, this.tiles.river, this.tiles.hills, this.tiles.meadow], (l) => (l.length ? 1 : 0));
          return { kind: "explore", activity: "exploring", duration: dur, intentWalk: T.i.herbsWalk, intentDo: T.i.herbsDo, dest: r.pick(pool), wander: { tiles: pool, next: 0 }, onDone: (x) => this.tryDiscover(x), carryDo: "herbs" };
        }
        return inside(T.i.studyWalk, T.i.studyDo, "learning");
      }
      default: return inside(T.i.jobWalk, T.i.jobDo);
    }
  }

  eat(a: Agent) {
    const p = this.land.portion(); // [Land] rations in hard times
    if (this.economy.eat(a, p.food) /* [Economy] meals from the goods, with variety */) a.needs.hunger = p.hunger;
    else { a.needs.hunger = clamp(a.needs.hunger - 0.3); this.setEmotion(a, "fear", 0.5); this.remember(a, T.noFood); }
  }

  /** exploring ends: maybe notice something (knowledge as a process, see knowledge.ts) */
  tryDiscover(a: Agent) { this.know.observe(a, 2); }

  handleDilemma(a: Agent) {
    const d = a.dilemma!;
    const owner = this.agents.get(d.ownerId);
    const t = a.info.temperament;
    const r = this.rng;
    if (d.returning && owner?.alive) return this.returnPurse(a, owner);
    // nonlinear conscience: sigmoid of (conscience − need − numbness); counselling nudges
    const need = clamp(1 - a.coins / 40) * 0.8 + a.needs.hunger * 0.6;
    const share = a.beliefs.Teilen! * 0.5;
    const x = a.info.conscience * 4 - 2 - need * 1.8 - a.numbness * 2 + share + (d.counselled ? 0.6 * Math.sign(this.priestBelief("Teilen") + 0.2) : 0);
    // gut feeling from JEV (asked once per round), shaped by the conscience curve in code
    if (d.aiP === undefined && this.ai?.dilemma(a)) return;
    const counsel = d.counselled ? 0.6 * Math.sign(this.priestBelief("Teilen") + 0.2) : 0;
    const pRight = typeof d.aiP === "number" ? conscienceCurve(d.aiP, a, need, counsel) : 1 / (1 + Math.exp(-x * 1.6));
    const church = this.buildings.find((b) => b.kind === "church");
    const tavern = this.buildings.find((b) => b.kind === "tavern");
    if (!d.counselled && Math.abs(pRight - 0.5) < 0.2) {
      d.counselled = true;
      d.aiP = undefined; // ask again after the counsel
      a.needs.faith = clamp(a.needs.faith + 0.3 * a.info.conscience);
      this.setEmotion(a, "fear", 0.5);
      const toChurch = a.beliefs.Glaube! > -0.2 || !tavern || this.age(a) < 16;
      const b = toChurch ? church! : tavern!;
      return this.assign(a, { kind: "counsel", activity: toChurch ? "praying" : "drinking", duration: r.range(30, 60), intentWalk: toChurch ? T.i.purseChurchWalk : T.i.purseTavernWalk, intentDo: toChurch ? T.i.purseChurchDo : T.i.purseTavernDo, dest: b.door, enter: b.id, carryWalk: "coins", noTalk: false });
    }
    if (r.chance(pRight) && owner?.alive) { d.returning = true; return this.returnPurse(a, owner); }
    a.dilemma = undefined;
    // keeps it
    a.coins += d.amount;
    a.numbness = clamp(a.numbness + 0.15);
    a.needs.faith = clamp(a.needs.faith + 0.45 * a.info.conscience * (1 - a.numbness));
    this.setEmotion(a, a.info.conscience > 0.4 ? "shame" : "joy", 0.4 + a.info.conscience * 0.5);
    this.remember(a, T.purseKept(owner?.info.name, a.info.conscience > 0.5));
    this.addChron("conflict", T.purseKeptChron(a.info.name, owner?.info.name), [a.info.id], 0);
    // the owner notices the loss
    if (owner) { this.setEmotion(owner, "sadness", 0.5); this.remember(owner, T.purseGone); }
    const home = this.bById.get(a.info.homeId)!;
    return this.assign(a, { kind: "hide", activity: "idle", duration: r.range(20, 40), intentWalk: T.i.hideWalk, intentDo: T.i.hideDo, dest: home.door, enter: home.id, carryWalk: "coins", noTalk: true });
  }

  /** walk to the owner's door and hand the purse over; the dilemma ends only then, so an interrupted walk is taken up again */
  private returnPurse(a: Agent, owner: Agent) {
    const d = a.dilemma!;
    const hb = this.bById.get(owner.info.homeId)!;
    return this.assign(a, {
      kind: "return_purse", activity: "talking", duration: 10, intentWalk: T.i.purseBackWalk(this.first(owner)), intentDo: T.i.purseBackDo(this.first(owner)),
      dest: hb.door, carryWalk: "coins", noTalk: true,
      onDone: (x) => {
        if (!owner.alive) return; // too late: the finder has to decide again
        x.dilemma = undefined;
        owner.coins += d.amount;
        this.setRel(owner, x, (owner.rel[x.info.id] ?? 0) + 0.4);
        this.setRel(x, owner, (x.rel[owner.info.id] ?? 0) + 0.2);
        this.setEmotion(owner, "joy", 0.8); this.setEmotion(x, "joy", 0.6);
        x.needs.faith = clamp(x.needs.faith - 0.3);
        x.numbness = Math.max(0, x.numbness - 0.05);
        this.remember(x, T.purseReturnedA(owner.info.name));
        this.drama.addRep(x, 0.12); // drama: reputation
        this.remember(owner, T.purseReturnedB(x.info.name));
        this.addChron("event", T.purseReturnedChron(x.info.name, owner.info.name), [x.info.id, owner.info.id]);
      },
    });
  }

  priestBelief(b: Belief) {
    const p = this.living().find((x) => x.info.job === "priest");
    return p ? p.beliefs[b]! : 0;
  }

  // ------------------------------------------------------------ conversations
  tryEncounters(dtMin: number) {
    const avail = this.living().filter((a) => {
      if (a.inside || a.convId !== undefined || a.talkCooldown > this.T || !a.task || a.task.noTalk) return false;
      if (this.age(a) < 4) return false;
      const act = a.phase === "walk" ? "walking" : a.task.activity;
      return ["walking", "idle", "exploring", "working", "trading", "talking", "drinking", "mourning"].includes(act);
    });
    const festival = this.festivalUntil > this.T ? 3 : 1;
    for (let i = 0; i < avail.length; i++) {
      const a = avail[i]!;
      if (a.convId !== undefined) continue;
      for (let j = i + 1; j < avail.length; j++) {
        const b = avail[j]!;
        if (b.convId !== undefined) continue;
        const dx = a.x - b.x, dy = a.y - b.y; if (dx > 1.7 || dx < -1.7 || dy > 1.7 || dy < -1.7) continue; // nearly everybody is further away
        const d = Math.hypot(dx, dy);
        if (d > 1.7) continue;
        const ta = a.info.temperament, tb = b.info.temperament;
        const aff = ((a.rel[b.info.id] ?? 0) + (b.rel[a.info.id] ?? 0)) / 2;
        const working = (a.phase === "do" && a.task!.activity === "working") || (b.phase === "do" && b.task!.activity === "working");
        let p = 0.12 * ((ta.sociability + tb.sociability) / 2 + 0.2) * (0.5 + (a.needs.social + b.needs.social) / 2) * (1 + aff) * festival;
        if (working) p *= 0.3;
        if (this.naehe.partnered(a, b)) p *= 2.5; // [Romance] partners talk more
        if (aff < -0.4) p *= 0.3; // enemies avoid each other
        if (aff < 0 && this.recht.apart(a, b)) p *= 0.05; // [Law] by order of the court
        if (this.rng.chance(Math.min(0.9, p * dtMin))) { this.startConv(a, b); break; }
      }
    }
  }

  startConv(a: Agent, b: Agent, aim?: Aim) {
    const id = this.nextConv++;
    const r = this.rng;
    const conv: Conv = { id, a: a.info.id, b: b.info.id, turn: 0, nextAt: this.T, nextReal: 0, lines: 0, topic: "greeting", aff0: this.mutual(a, b) };
    this.convs.set(id, conv); this.alltag.met(a, b);
    const dur = r.range(4, 9) + (a.info.temperament.sociability + b.info.temperament.sociability) * 3;
    for (const [x, y] of [[a, b], [b, a]] as [Agent, Agent][]) {
      const prev = x.task;
      x.task = {
        kind: "talk", activity: "talking", duration: dur, intentWalk: "", intentDo: T.i.talk(this.first(y)), partner: y.info.id,
        // resume the previous plan afterwards if it was not finished
        onDone: prev && prev.kind !== "talk" && prev.until === undefined ? (z) => { z.task = undefined; this.assign(z, { ...prev, until: undefined }); } : undefined,
      };
      x.phase = "do"; x.path = []; x.pathIdx = 0; x.moving = false;
      x.task.until = this.T + dur;
      x.convId = id;
      const dx = y.x - x.x, dy = y.y - x.y;
      x.facing = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "e" : "w") : (dy > 0 ? "s" : "n");
    }
    // plan the topic up front (as for line 2) and let the language model write the whole conversation, or the rules
    const plan = this.pickTopic(a, b, { ...conv, lines: 1 });
    const entry = plan.news !== undefined ? this.entry(plan.news) : undefined;
    if (!plan.idea && !aim && !this.ai && plan.topic !== "festival" && this.rng.chance(0.3 + 0.35 * a.info.temperament.curiosity)) { const i = this.know.shareable(a, b); if (i) { plan.idea = i; plan.news = undefined; } } // [Talk] one subject per conversation: hunches need their share
    if (plan.idea) conv.idea = plan.idea;
    const own = () => { const s = this.gespraech.script(a, b, plan, aim); if (s) { conv.script = s; conv.aim = aim; this.extendConv(id, s.lines.length, s.pace); } }; // [Talk]
    if (aim || !this.ai?.dialogue(conv, plan.topic, entry ? { id: entry.id, text: entry.text } : undefined, plan.third, plan.idea ? this.know.describeForDialogue(a, plan.idea) : undefined, own)) own();
  }

  endConv(id: number) {
    const c = this.convs.get(id);
    if (!c) return;
    this.convs.delete(id);
    const ca = this.agents.get(c.a), cb = this.agents.get(c.b);
    if (ca?.alive && cb?.alive && c.script) this.dialogueOutcome(ca, cb, c.script);
    if (ca?.alive && cb?.alive && c.aff0 !== undefined && c.lines >= 2) {
      const aff = this.mutual(ca, cb);
      if (aff >= 0.5 && c.aff0 < 0.5)
        this.story(`freund:${this.pair(ca, cb)}`, 40, "misc", this.chronist.say("friends", C.friends(ca.info.name, cb.info.name)), [ca.info.id, cb.info.id]);
      else if (aff <= -0.3 && c.aff0 > -0.3 && (this.drama.onDispute(ca, cb, 0.7), true)) // drama: grudge
        this.story(`zwist:${this.pair(ca, cb)}`, 15, "conflict", this.chronist.say("fellOut", C.fellOut(ca.info.name, cb.info.name, this.drama.feuds[this.pair(ca, cb)]?.why ?? this.chronist.cause(ca, cb))), [ca.info.id, cb.info.id]);
    }
    if (ca?.alive && cb?.alive && c.lines >= 2) this.naehe.onTalk(ca, cb); // [Romance] two people who like each other may fall in love
    for (const pid of [c.a, c.b]) {
      const p = this.agents.get(pid);
      if (!p) continue;
      p.convId = undefined;
      p.talkCooldown = this.T + this.rng.range(40, 160) * (1.3 - p.info.temperament.sociability);
    }
  }

  /** the chronicle entry with this number: the numbers run on without gaps, so its place is known */
  entry(id: number) { const C = this.chronicle, e = C.length ? C[id - C[0]!.id] : undefined; return e?.id === id ? e : C.find((x) => x.id === id); }

  pickTopic(sp: Agent, li: Agent, c: Conv): { topic: Topic; news?: number; third?: string; idea?: string; habit?: string; romance?: boolean } {
    const r = this.rng;
    if (c.lines === 0) return { topic: "greeting" };
    if (this.festivalUntil > this.T) return { topic: "festival" };
    // a hunch or a conviction the listener doesn't share yet
    // (the planned idea belongs to A — only the one who holds it can bring it up)
    const planned = c.idea && sp.ideas[c.idea] ? c.idea : undefined;
    const idea = planned ?? this.know.shareable(sp, li);
    if (idea && (planned || r.chance(0.1 + 0.2 * sp.info.temperament.curiosity))) return { topic: "discovery", idea };
    // gossip: something the listener does not know yet
    const fresh = sp.knows.filter((n) => !li.knows.includes(n) && this.entry(n) && this.naehe.mayTell(sp, li, n));
    if (fresh.length && r.chance(0.55 + sp.info.temperament.sociability * 0.3)) {
      const n = fresh[fresh.length - 1]!;
      const e = this.entry(n)!;
      return { topic: e.kind === "discovery" ? "discovery" : "gossip", news: n };
    }
    if (sp.mournUntil > this.T && r.chance(0.6)) return { topic: "grief", third: this.firstById(sp.mournFor) };
    if (sp.dilemma && r.chance(0.5)) return { topic: "purse" };
    if (this.plagueUntil > this.T && r.chance(0.5)) return { topic: "fear" };
    if (sp.needs.hunger > 0.5 || this.food < this.living().length * 3) return { topic: "food" };
    const options: [Topic, number][] = [
      ["weather", 1], ["work", 1], ["feelings", sp.intensity * 2], ["faith", Math.abs(sp.beliefs.Glaube!) + sp.needs.faith],
      ["stranger", this.recentStranger() ? 1.2 : 0],
    ];
    const habit = this.habitTalk(sp, li);
    if (habit) options.push(["habit", 0.6 + sp.info.temperament.sociability]);
    const pick = r.weighted(options, (o) => o[1])[0];
    if (pick === "habit" && habit) return { topic: "habit", third: habit.name, habit: habit.text };
    if (pick === "feelings") { const p = this.naehe.partnerOf(sp); if (p && r.chance(0.5)) return { topic: "feelings", third: this.first(p), romance: true }; }
    return { topic: pick };
  }

  /** small talk about a neighbour's routine: somebody else in the village with a clear habit */
  private habitTalk(sp: Agent, li: Agent) {
    const pool = this.living().filter((w) => w !== sp && w !== li && this.age(w) >= 16 && habitOf(w));
    if (!pool.length) return undefined;
    const w = this.rng.pick(pool);
    return { name: this.first(w), text: HABIT[habitOf(w)!] };
  }

  recentStranger() { return this.chronicle.some((e) => e.kind === "arrival" && this.dayAbs() - ((e.year - 1) * DAYS_PER_YEAR + e.day - 1) < 20); }

  stepConvs(nowReal: number) {
    for (const c of [...this.convs.values()]) {
      const a = this.agents.get(c.a), b = this.agents.get(c.b);
      if (!a?.alive || !b?.alive || a.convId !== c.id || b.convId !== c.id) { this.endConv(c.id); continue; }
      // conversation logic runs in village time (so it works at any speed);
      // only the speech bubble is throttled in real time so it stays readable
      if (this.T < c.nextAt) continue;
      // LLM dialogue: wait up to DIALOGUE_WAIT_MS real time for it, then play its lines
      if (c.aiPending && !c.script && nowReal - (c.startReal ?? 0) < DIALOGUE_WAIT_MS) continue;
      if (c.script) {
        const line = c.script.lines[c.idx ?? 0];
        if (!line) { // dialogue finished → end the conversation
          if (c.aim) { this.gespraech.settle(a, b, c.aim); c.aim = undefined; } // [Talk]
          for (const p of [a, b]) if (p.task?.kind === "talk") p.task.until = this.T;
          continue;
        }
        const sp = line.who === "a" ? a : b, li = sp === a ? b : a;
        const topic: Topic = (c.idx ?? 0) === 0 ? "greeting" : c.script.topic;
        const entry = c.script.news !== undefined && sp === a ? this.chronicle.find((e) => e.id === c.script!.news) : undefined;
        if (nowReal >= c.nextReal || this.speed <= 2) {
          sp.say = { text: line.text, to: li.info.id, untilReal: nowReal + 8200 };
          c.nextReal = nowReal + 5200;
        }
        c.idx = (c.idx ?? 0) + 1; c.lines++;
        c.nextAt = this.T + (c.script.pace ?? this.linePace());
        this.hear(li, sp, topic, entry);
        if (c.idea && sp === a && (c.idx ?? 0) >= 2) this.shareIdea(c, li, sp, c.idea, c.script.outcome);
        continue;
      }
      const sp = c.turn === 0 ? a : b, li = c.turn === 0 ? b : a;
      const { topic, news, third, idea, habit, romance } = this.pickTopic(sp, li, c);
      const entry = news !== undefined ? this.chronicle.find((e) => e.id === news) : undefined;
      if (idea) this.shareIdea(c, li, sp, idea);
      const text = speak(this.rng, topic, sp.shown, {
        listener: this.first(li), third, news: idea ? this.know.sayIdea(sp, idea) : entry ? entry.text : habit, romance,
        season: this.season(), job: JOB_LABEL[sp.info.job],
      });
      if (nowReal >= c.nextReal) {
        sp.say = { text, to: li.info.id, untilReal: nowReal + 8200 };
        c.nextReal = nowReal + 5200;
      }
      c.lines++; c.turn = c.turn === 0 ? 1 : 0;
      c.nextAt = this.T + 1.2;
      this.hear(li, sp, topic, entry);
    }
  }

  /** a speaker tells a hunch/conviction; the listener weighs it (JEV if available, rules otherwise) — once per conversation */
  shareIdea(c: Conv, li: Agent, sp: Agent, idea: string, outcome?: string) {
    const key = `${li.info.id}:${idea}`;
    if (c.ideaDone?.includes(key)) return;
    (c.ideaDone ??= []).push(key);
    if (this.ai?.believe(li, sp, idea, (p) => this.know.consider(li, sp, idea, outcome, p ?? undefined))) return;
    this.know.consider(li, sp, idea, outcome);
  }

  /** listener processes an utterance: news, emotional contagion (noisy), belief drift, relationship */
  hear(li: Agent, sp: Agent, topic: Topic, entry?: { id: number; text: string }) {
    const r = this.rng;
    const lt = li.info.temperament;
    const aff = li.rel[sp.info.id] ?? 0;
    // read the speaker's *shown* emotion, sometimes wrongly
    const acc = 0.5 + 0.3 * lt.sociability + 0.15 * Math.max(0, aff) - 0.15 * lt.anxiety;
    const perceived = r.chance(acc) ? sp.shown : r.pick(CONFUSE[sp.shown]);
    // contagion: empathic listeners adopt feelings of people they like
    const contagion = (0.15 + 0.4 * lt.sociability) * (0.5 + Math.max(0, aff)) * (1 - lt.stubbornness * 0.5);
    if (perceived !== "calm" && r.chance(contagion)) this.setEmotion(li, perceived, sp.intensity * 0.6);
    // relationship drift
    const val = VALENCE[perceived];
    this.setRel(li, sp, aff + 0.03 * val + (topic === "greeting" || topic === "feelings" ? 0.01 : 0));
    li.needs.social = clamp(li.needs.social - 0.08);
    sp.needs.social = clamp(sp.needs.social - 0.08);
    // news
    if (entry && r.chance(0.85)) {
      if (this.learn(li, entry.id)) {
        li.needs.curiosity = clamp(li.needs.curiosity - 0.15);
        this.remember(li, T.heardFrom(sp.info.name, entry.text));
        this.naehe.onNews(li, sp, entry.id); // [Romance] a betrayed spouse hears the rumour
      }
    }
    // beliefs: inertia via stubbornness and age; trust via affinity
    const ageF = (() => { const g = this.age(li); return g < 20 ? 1.5 : g < 40 ? 1 : g < 60 ? 0.6 : 0.35; })();
    const topicBelief: Partial<Record<Topic, Belief>> = { faith: "Glaube", food: "Teilen", stranger: "Fremde", discovery: "Neues", work: "Obrigkeit" };
    const bk = topicBelief[topic];
    if (bk && Math.abs(sp.beliefs[bk]! - li.beliefs[bk]!) > 0.9 && (sp.emotion === "anger" || perceived === "anger" || r.chance(0.12)) && (this.drama.onDispute(sp, li, 0.5, T.disputeWhy(T.belief[bk]!)), true)) // drama
      this.story(`disput:${this.pair(sp, li)}:${bk}`, 12, "conflict", this.chronist.say("argue", C.argue(sp.info.name, li.info.name, this.placeOf(sp), T.belief[bk]!)), [sp.info.id, li.info.id]);
    if (topic === "grief" && sp.mournFor && lt.sociability > 0.5 && aff > -0.1)
      this.story(`trost:${li.info.id}:${sp.info.id}`, 20, "misc", T.consoles(li.info.name, sp.info.name, sp.info.sex === "f", this.firstById(sp.mournFor)), [li.info.id, sp.info.id]);
    if (bk && aff > -0.2) {
      const delta = (sp.beliefs[bk]! - li.beliefs[bk]!) * 0.012 * (1 - lt.stubbornness) * ageF * (0.5 + Math.max(0, aff));
      li.beliefs[bk] = clamp(li.beliefs[bk]! + delta, -1, 1);
    }
    this.figures.onHear(li, sp, topic); // [Figures] Philosoph loosens beliefs, the Chaot rubs off
    this.seelen.onHear(li, sp, topic); // [Angel/Demon] light / shadow, rumours
    this.wesen.onHear(li, sp); // [Being] belief in the being spreads by gossip
    if ((perceived !== "calm" || topic !== "greeting") && r.chance(0.12)) this.remember(li, T.spoke(sp.info.name, topic !== "greeting" ? T.topicAbout[topic] : "", EMOTION_LABEL[perceived]));
  }

  // ------------------------------------------------------------ main step
  advance(minutes: number, nowReal: number) {
    if (minutes <= 0) { this.expireSay(nowReal); return; }
    let left = minutes;
    while (left > 1e-9) {
      if (this.land.due) this.land.grow(this.land.due); // [Growth] between two steps: every module is built anew
      const dt = Math.min(2, left);
      left -= dt;
      this.T += dt;
      this.step(dt, nowReal);
    }
  }

  expireSay(nowReal: number) { for (const a of this.agents.values()) if (a.say && a.say.untilReal < nowReal) a.say = undefined; }

  /** a sleeper may dream: a memory, a small mood/faith/energy effect, and now and then a line in the chronicle */
  dream(a: Agent) {
    if (this.age(a) < 4) return; // babies dream too, but nobody remembers
    const day = this.dayAbs();
    if (a.dreamNight === day) return; // one roll per night
    a.dreamNight = day;
    const r = this.rng, n = a.needs, t = a.info.temperament;
    if (!r.chance(DREAM_CHANCE * (this.age(a) < 12 ? 1.35 : this.age(a) > 65 ? 0.85 : 1))) return;
    const female = a.info.sex === "f";
    const dead = a.mournFor && a.mournUntil > this.T ? this.agents.get(a.mournFor) : undefined;
    const spouse = a.spouse ? this.agents.get(a.spouse) : undefined;
    const beloved = spouse?.alive ? spouse
      : this.living().filter((x) => x !== a && this.age(x) >= 16 && (a.rel[x.info.id] ?? 0) > 0.45)
          .sort((x, y) => (a.rel[y.info.id] ?? 0) - (a.rel[x.info.id] ?? 0))[0];
    let text: string;
    if (dead) {
      text = T.dream.dead(this.first(dead), female);
      a.mood = clamp(a.mood + 0.1, -1, 1);
      this.setEmotion(a, "calm", 0.5);
    } else if (n.hunger > 0.7 || t.anxiety > 0.65 || a.mood < -0.35) {
      text = r.pick(T.dream.nightmare)(female);
      a.mood = clamp(a.mood - 0.12, -1, 1);
      n.energy = clamp(n.energy - 0.08);
      this.setEmotion(a, "fear", 0.6);
    } else if (a.beliefs.Glaube! > 0.55 && r.chance(0.35)) {
      text = r.pick(T.dream.faith)(female);
      n.faith = clamp(n.faith + 0.08);
      this.setEmotion(a, "calm", 0.4);
    } else if (beloved) {
      text = T.dream.love(this.first(beloved), female);
      a.mood = clamp(a.mood + 0.12, -1, 1);
      this.setEmotion(a, "love", 0.5);
    } else if (t.curiosity > 0.6 && r.chance(0.35)) {
      text = r.pick(T.dream.vision)(female);
      n.curiosity = clamp(n.curiosity + 0.12);
      this.know.observe(a, 0.7); // [Knowledge] a dream may plant an idea
    } else if (r.chance(0.5)) {
      text = r.pick(T.dream.good)(female);
      a.mood = clamp(a.mood + 0.08, -1, 1);
      this.setEmotion(a, "joy", 0.4);
    } else {
      text = r.pick(T.dream.strange)(female);
      n.curiosity = clamp(n.curiosity + 0.05);
    }
    this.remember(a, text);
    this.story("traum", 1, "misc", T.dreamStory(this.first(a), text), [a.info.id], 0);
  }

  lawCache = new Map<string, number>();
  priests: Agent[] = [];

  step(dt: number, nowReal: number) {
    this.lawCache.clear();
    this.priests = this.living().filter((p) => p.info.job === "priest");
    const day = this.dayAbs();
    this.economy.step(dt); // [Economy] fold sim.food changes into goods, spoilage per good
    if (day !== this.lastDay) { this.lastDay = day; this.daily(); }
    this.hausbuch.step(); // [Building book]
    this.recht.step(); // [Law] who is in whose way
    this.drama.step(); // drama: timed events (council, fire, theft, …)
    this.figures.step(); // [Figures] inspirations of the special figures
    this.land.step(); // [Land] exploration reveals the fog, grain deliveries
    this.houses.step(); // [Houses] visible house work, festival garlands
    this.seelen.step(); // [Angel/Demon] overnight healings, night meeting at the well
    this.transport.step(); this.naehe.step(); this.krank.step(); // [Transport] sites, carts; [Romance] couples, hearts
    this.wesen.step(); // [Being] vigil + oracle hour, timed miracle effects
    this.freizeit.step(); // [Leisure] whose turn it is at the skittle alley
    this.gilden.step(); // [Guilds] meetings, sessions, break-ins, contracts
    this.entw.step(); // [Development] new discoveries → unlocks, eras
    // [Economy] spoilage per good now in economy.step()
    // funerals
    for (const f of [...this.funerals]) if (this.T >= f.at) { this.funerals.splice(this.funerals.indexOf(f), 1); this.funeral(f.deadId); }
    this.fluss.drift(dt); // [River] the raft of the rope ferry
    for (const a of this.agents.values()) {
      if (!a.alive) continue;
      if (!a.task) this.decide(a);
      if (a.phase === "walk") {
        a.carrying = a.task?.carryWalk;
        if (this.move(a, dt)) this.arrive(a);
      } else {
        const t = a.task!;
        a.carrying = t.carryDo;
        if (t.wander && !a.inside) {
          if (a.pathIdx < a.path.length) this.move(a, t.wander.ring === undefined ? dt * 0.6 : dt);
          else {
            a.moving = false;
            if (this.T >= t.wander.next && t.wander.tiles.length && a.convId === undefined) {
              const ring = t.wander.ring; if (ring !== undefined) t.wander.ring = (ring + 1) % t.wander.tiles.length; else t.wander.next = this.T + this.rng.range(4, 14);
              this.planPath(a, ring !== undefined ? t.wander.tiles[ring]! : this.rng.pick(t.wander.tiles), true);
              if (a.path.length > 12) a.path = []; // wander only locally
            }
          }
        }
        if (this.T >= (t.until ?? 0)) {
          const done = t.onDone;
          a.task = undefined;
          if (a.convId !== undefined && t.kind === "talk") this.endConv(a.convId);
          done?.(a);
          if (a.alive && (t.kind === "sleep" || t.kind === "sleeping")) this.dream(a); // a chance to dream in the night
          // working outdoors / playing: one may notice a pattern in nature
          if (a.alive && (t.kind === "work" || t.kind === "play" || t.kind === "home_out")) this.know.observe(a, t.kind === "work" ? 1 : 0.6);
          if (!a.task && a.alive) this.decide(a);
        }
      }
      this.updateNeeds(a, dt);
    }
    this.tram.tidy(); // [Tram]
    this.auto.tick(); // [Motor car] leaves and comes back
    this.flieger.tick(); // [Flying machine] starts and lands
    this.riesenrad.tick(); // [Ferris wheel] stops, and turns again
    this.seilbahn.tick(); this.verbund.tick(); // [Cable car] [Country] the relay race
    this.backofen.tick(); this.angeln.tick(); this.raddampfer.tick(); // [Village oven] [Fishing contest] [Paddle steamer]
    this.scheuchen.tick(); this.eiswagen.tick(); this.skihuette.tick(); this.umbau.tick(); this.entenrennen.tick(); this.hangbuehne.tick(); // [Scarecrows] [Ice cream cart] [Ski hill] [Moving day] [Duck race] [Hillside stage]
    this.fundbuero.tick(); // [Lost property]
    this.seifenkiste.tick(); // [Soapbox race]
    this.irrgarten.tick(); // [Hedge maze]
    this.kinderstube.tick(); // [Day nursery]
    this.flossrennen.tick(); // [Raft race]
    this.signalturm.tick(); // [Signal tower]
    this.kaufhaus.tick(); // [Department store]
    this.feger.tick(); // [Chimney sweep]
    this.stege.tick(); // [Crossings]
    this.plaene.tick(); this.weite.tick(); this.gespraech.tick(); // [Plans] [Talk] whoever set out to see somebody has arrived
    this.kuerbisnacht.tick(); // [Pumpkin night] costumes on and off
    this.tryEncounters(dt);
    this.stepConvs(nowReal);
    this.expireSay(nowReal);
  }

  updateNeeds(a: Agent, dt: number) {
    if (a.inside === AWAY) return; // [Horses] looked after in the town
    const n = a.needs;
    const t = a.info.temperament;
    const act = a.phase === "walk" ? "walking" : a.task?.activity ?? "idle";
    const sleeping = act === "sleeping";
    n.hunger = clamp(n.hunger + dt / (14 * 60) * (sleeping ? 0.4 : 1));
    if (act === "eating") n.hunger = clamp(n.hunger - dt * 0.02);
    // babies are fed by their family
    if (this.age(a) < 3 && n.hunger > 0.5 && this.food >= 0.5) { this.food -= 0.5; n.hunger = 0.1; }
    n.energy = clamp(sleeping ? n.energy + dt / (7 * 60) : n.energy - dt / (17 * 60));
    n.social = clamp(n.social + dt * (0.4 + t.sociability) / (16 * 60) - (act === "talking" || act === "drinking" ? dt * 0.01 : 0));
    const cur = (0.2 + t.curiosity * 1.2) / (20 * 60);
    n.curiosity = clamp(n.curiosity + dt * cur - (act === "exploring" ? dt * 0.012 : act === "learning" ? dt * 0.006 : 0));
    const kid = this.age(a) < 12 ? 0.2 : 1;
    n.faith = clamp(n.faith + dt * kid * (0.00004 + t.anxiety * 0.00008) * (0.5 + a.info.conscience) - (act === "praying" ? dt * 0.008 : 0));
    // church: priest shapes beliefs of those praying; tavern pulls the other way
    if (act === "praying" && a.inside && a.info.job !== "priest") {
      const priest = this.priests.find((p) => p.inside === a.inside);
      if (priest) {
        const k = dt * 0.0006 * (1 - t.stubbornness);
        for (const b of ["Glaube", "Teilen"] as Belief[]) a.beliefs[b] = clamp(a.beliefs[b]! + (priest.beliefs[b]! - a.beliefs[b]!) * k, -1, 1);
      }
    }
    // resilience: beliefs spring back towards the identity core (stubborn people faster);
    // the young core is soft and follows the current beliefs
    const ageNow = this.age(a), B = a.beliefs, K = a.core;
    for (const b of BELIEFS) {
      const v = B[b]!, k = K[b]!; if (v === k) continue; const w = B[b] = clamp(v + (k - v) * dt * 0.0003 * (0.4 + t.stubbornness), -1, 1);
      if (ageNow < 20) K[b] = k + (w - k) * dt * 0.0002;
    }
    if (act === "drinking") a.beliefs.Obrigkeit = clamp(a.beliefs.Obrigkeit! - dt * 0.0005, -1, 1);
    // work produces food and money
    if (act === "working" && a.phase === "do") {
      this.entw.work(a, dt); // [Development] tannery
      this.forst.work(a, dt); // [Forest] planting
      this.meister.work(a, dt); // [Craft] pottery
      this.kueche.work(a, dt); // [Table] brewery
      this.economy.work(a, dt); // [Economy] real production: field stages, mill, bakery, timber, stall, workshops (replaces flat farmer/baker food)
      a.coins += dt * 0.004 * (1 + 0.1 * this.knownLaws("wealth"));
    }
    if (act === "trading" && a.phase === "do") a.coins += dt * 0.004;
    // emotion decays towards calm
    a.intensity = Math.max(0, a.intensity - dt * 0.004 * (1 + (1 - t.stubbornness)));
    if (a.intensity < 0.06 && a.emotion !== "calm") { a.emotion = "calm"; a.shown = "calm"; a.intensity = 0.1; }
    if (a.emotion === "calm" && n.curiosity > 0.7 && this.rng.chance(dt * 0.01)) this.setEmotion(a, "curious", 0.4);
    // mood
    this.freizeit.tick(a, dt, act); // [Leisure] boredom
    const target = clamp(this.land.beauty() /* [Finds] pretty places */ + this.life.moodBonus(a) /* [Life] joy & contentment */ - this.wohnen.moodMalus(a) - this.freizeit.moodMalus(a) /* [Housing] crowding, [Leisure] boredom */ + 0.6 - n.hunger * 0.8 + (n.energy - 0.5) * 0.3 - n.social * 0.25 - n.faith * 0.4 + VALENCE[a.emotion] * a.intensity * 0.8 + this.entw.moodAdd() /* [Development] Badehaus, Bienen, Talglicht */ + this.geld.mood(a) /* [Money] Feste, Stiftungen, Waren, Verlangen, Einquartierung */ - (this.plagueUntil > this.T ? 0.2 : 0), -1, 1);
    a.mood += (target - a.mood) * Math.min(1, dt * 0.02);
  }

  knownLaws(effect: Law["effect"]) { return this.know.countEffect(effect); }


  // ------------------------------------------------------------ daily: life & death
  daily() {
    const r = this.rng;
    const living = this.living();
    this.dailyStories();
    this.know.daily();
    this.life.daily(); // [Life]
    this.chronik.daily(); // [Knowledge & Chronicle] weekly newspaper
    this.ai?.daily(); this.gespraech.daily(); // [Talk]
    this.drama.daily(); // drama: fate, village council, feuds, levy, priest
    this.figures.daily(); // [Figures] arrivals, forecasts, camps, banishment vote
    this.land.daily(); // [Land] rations, grain purchase, clearing motions
    this.smithy.daily(); // [Smithy] charcoal stack, tool wear & orders, workers, council motions
    this.economy.daily(); // [Economy] field year, labour market / retraining, workshops, stories
    this.houses.daily(); // [Houses] decay, renovation decisions, decorations
    this.leer.daily(); // [Abandoned]
    this.wohnen.daily(); this.freizeit.daily(); // [Housing] households, tiers, sites, emigration; [Leisure]
    this.seelen.daily(); // [Angel/Demon] scales of souls, Raffael's strength, rumours, leaving/returning
    this.wesen.daily(); // [Being] sensing, altar, miracles, fading
    this.gilden.daily(); // [Guilds] founding, membership, guild life, conflicts
    this.weiler.daily(); // [Villages] hamlets grow
    this.dorf.daily(); // [Village life] elders, dues, specialities, matches
    this.nachbarn.daily(); // [Neighbours] towns beyond the map
    this.herde.daily(); // [Herds] young, slaughter, murrain
    this.pferde.daily(); // [Horses] foals, cartwright, journeys
    this.erben.daily(); // [Generations] heirlooms, upbringing, families
    this.jahr.daily(); // [Seasons] firewood, frost, drought
    this.pfade.daily(); // [Paths] grass wears down and grows over
    this.recht.daily(); // [Law] quarrels grow and fade, families mediate, old offences are forgotten
    this.ordnung.daily(); this.sagen.daily(); // [Order] cases, robbers; [Culture] legends, customs
    this.krank.daily(); // [Illness] spread, recovery, outbreaks
    this.forst.daily(); // [Forest] saplings grow, stumps sprout
    this.fluss.daily(); // [River] boats, rafts
    this.fuersorge.daily(); // [Care] orphans, the old
    this.obst.daily(); this.meister.daily(); // [Craft] orchard, renown, commissions
    this.buehne.daily(); this.kloster.daily(); // [Stage] [Monastery]
    this.hausbuch.daily(); this.plaene.daily(); this.natur.daily(); this.verbund.daily(); this.wueste.daily(); this.rast.daily(); this.kueste.daily(); this.gebirge.daily(); this.weite.daily(); this.tiefwald.daily(); this.muehlgraben.daily(); this.jugend.daily(); this.bitten.daily(); this.anfang.daily(); this.stadtleben.daily(); this.krieg.daily(); this.kredit.daily(); this.hafen.daily(); this.schacht.daily(); this.druck.daily(); this.tochter.daily(); this.fremde.daily(); this.rivale.daily(); this.grosswerk.daily(); this.denker.daily(); this.heiler.daily(); this.nacht.daily(); this.gefaehrten.daily(); this.grabung.daily(); this.messe.daily(); this.erfinder.daily(); this.heilige.daily(); this.wasserbau.daily(); this.wache.daily(); this.keller.daily(); this.post.daily(); this.winter.daily(); this.himmel.daily(); this.museum.daily(); this.therme.daily(); this.musik.daily(); this.mode.daily(); this.garten.daily(); this.eremit.daily(); this.raetsel.daily(); this.kaffee.daily(); this.akademie.daily(); this.wetterwarte.daily(); this.kutsche.daily(); this.alchemie.daily(); this.maler.daily(); this.maschine.daily(); this.richtfest.daily(); this.feuerwehr.daily(); this.falken.daily(); this.eisenbahn.daily(); this.gaslicht.daily(); this.theater.daily(); this.kasse.daily(); this.telegraf.daily(); this.photo.daily(); this.ballspiel.daily(); this.hotel.daily(); this.zirkus.daily(); this.ausflug.daily(); this.imker.daily(); this.nachtmarkt.daily(); this.rad.daily(); this.zoo.daily(); this.strom.daily(); this.pilze.daily(); this.kaeserei.daily(); this.abend.daily(); this.biber.daily(); this.seife.daily(); this.saline.daily(); this.papiermuehle.daily(); this.glocke.daily(); this.spielzeug.daily(); this.telefon.daily(); this.kino.daily(); this.tram.daily(); this.handwerk.daily(); this.lauben.daily(); this.flohmarkt.daily(); this.barbier.daily(); this.radio.daily(); this.auto.daily(); this.tischler.daily(); this.badestelle.daily(); this.eiskeller.daily(); this.zeltlager.daily(); this.zahn.daily(); this.flieger.daily(); this.wunsch.daily(); this.baumhaus.daily(); this.kuerbisnacht.daily(); this.leihbuch.daily(); this.konditorei.daily(); this.stadtpark.daily(); this.riesenrad.daily(); this.seilbahn.daily(); this.backofen.daily(); this.angeln.daily(); this.uhrmacher.daily(); this.palmenhaus.daily(); this.redaktion.daily(); this.raddampfer.daily(); this.scheuchen.daily(); this.eiswagen.daily(); this.tierarzt.daily(); this.detektei.daily(); this.skihuette.daily(); this.umbau.daily(); this.erdbau.daily(); this.altbauhof.daily(); this.strauch.daily(); this.entenrennen.daily(); this.vermesser.daily(); this.hangbuehne.daily(); this.bagger.daily(); this.rohrpost.daily(); this.schokofabrik.daily(); this.zeitkapsel.daily(); this.fundbuero.daily(); this.seifenkiste.daily(); this.storchennest.daily(); this.wasserturm.daily(); this.bildhauer.daily(); this.irrgarten.daily(); this.kinderstube.daily(); this.flossrennen.daily(); this.flaschenpost.daily(); this.signalturm.daily(); this.kaufhaus.daily(); this.sternwarte.daily(); this.feger.daily(); this.drachentag.daily(); this.waschtag.daily(); this.stege.daily(); this.gelaende.daily(); this.alltag.daily(); // [Youth] [Petitions] [Beginnings] [Town] [War]
    this.wahl.daily(); this.wasser.daily(); this.kueche.daily(); this.wild.daily(); this.buch.daily(); // [Election] [Water] [Table] [Wild] [Book]
    this.zeitraffer.daily(); // [Time-lapse]
    this.entw.daily(); // [Development] projects, caravans, town charter, apprentices
    this.geld.daily(); // [Money] upkeep, liege lord, festivals, endowments, consumer goods
    this.bericht.daily(); // [Monthly report] at month boundaries: snapshot, diff, report files
    for (const a of living) {
      const age = this.age(a);
      // death hazard per day (Gompertz-like), plague and starvation raise it
      let hz = 0.00001 + 0.00002 * Math.exp((age - 30) / 8);
      if (age < 2) hz += 0.0002;
      hz += this.krank.hazard(a); // [Illness] only whoever is seriously ill
      hz += this.heiler.hazard(a); // [Medicine] a wound that has turned bad
      hz += this.jahr.hazard(a); // [Seasons] a cold house in a hard frost
      if (a.needs.hunger > 0.95) hz += 0.01;
      hz *= Math.pow(0.85, this.knownLaws("health"));
      hz *= this.life.hazardMult(a); // [Life] healers
      hz *= this.fuersorge.hazardMult(a); // [Care] old people nobody looks after
      hz *= this.wohnen.hazardMult(a); // [Housing] overcrowding spreads disease
      hz *= this.seelen.hazardMult(a); // [Angel/Demon] the two are not mortal; the pilgrim's blessing
      hz *= this.wesen.hazardMult(a); // [Being] blessed / cursed by a miracle
      hz *= this.weiler.health(a) * this.land.health() /* [Finds] springs */ * this.entw.mult("gesund") * (age < 6 ? this.entw.mult("kinder") : 1); // [Development] soap, wound care, infirmary, water pipes
      hz *= this.geld.healthMult(a); // [Money] salt, soap and herbal tea help; smoking herb and wine harm a little
      if (r.chance(hz)) {
        const cause = this.krank.cause(a) ?? this.jahr.cause(a) ?? (a.needs.hunger > 0.95 ? T.cause.hunger : age > 60 ? T.cause.oldAge : r.pick(this.reife.open("illness") ? T.cause.other : T.cause.young));
        this.die(a, cause);
        continue;
      }
      // coming of age and retirement
      if (a.info.job === "child" && age >= 15) this.comeOfAge(a);
      else if (age >= 66 && a.info.job !== "elder" && a.info.job !== "monk" && r.chance(0.02)) {
        const old = a.info.job;
        this.fuersorge.onRetire(a, old); // [Care] old masters teach
        this.setJob(a, "elder");
        this.remember(a, T.retired);
        if (old === "priest" || old === "innkeeper" || old === "teacher" || old === "smith" || old === "miller") this.fillVacancy(old as Job);
      }
    }
    // marriages
    const single = (a: Agent) => !a.spouse || !this.agents.get(a.spouse)?.alive;
    const cands = this.living().filter((a) => single(a) && this.age(a) >= 18 && this.age(a) < 50 && a.info.job !== "priest" && a.info.job !== "monk");
    for (const a of cands) {
      if (a.info.sex !== "m" || !single(a)) continue;
      const partner = cands.filter((b) => b.info.sex === "f" && single(b) && !this.related(a, b))
        .sort((p, q) => (a.rel[q.info.id] ?? 0) - (a.rel[p.info.id] ?? 0))[0];
      if (!partner) continue;
      const aff = ((a.rel[partner.info.id] ?? 0) + (partner.rel[a.info.id] ?? 0)) / 2;
      if (aff > 0.45 && r.chance(0.04 * this.naehe.marryMult(a, partner) /* [Romance] courtship first */)) {
        this.marry(a, partner);
        const empty = this.buildings.find((b) => b.kind === "house" && !(b.residents ?? []).some((id) => this.agents.get(id)?.alive));
        for (const p of [a, partner]) this.moveHome(p, empty ? empty.id : a.info.homeId);
      }
    }
    // births
    if (this.food > this.living().length * 4) {
      for (const f of this.living()) {
        if (f.info.sex !== "f" || !f.spouse) continue;
        const m = this.agents.get(f.spouse);
        if (!m?.alive) continue;
        const age = this.age(f);
        if (age < 18 || age > 42) continue;
        const kids = this.living().filter((k) => k.info.parents.includes(f.info.id) && this.age(k) < 15).length;
        if (kids >= 4) continue;
        if (r.chance((1 / 450) * this.naehe.birthMult(f) /* [Transport] */ * this.wohnen.birthMult(f) /* [Housing] space, food, land, children, age */ * this.entw.mult("geburt") /* [Development] midwife */)) this.birth(m, f);
      }
    }
  }

  related(a: Agent, b: Agent) {
    const pa = a.info.parents, pb = b.info.parents;
    return pa.includes(b.info.id) || pb.includes(a.info.id) || pa.some((p) => pb.includes(p)) || a.info.homeId === b.info.homeId;
  }

  moveHome(a: Agent, homeId: string) {
    const old = this.bById.get(a.info.homeId);
    if (old) old.residents = (old.residents ?? []).filter((id) => id !== a.info.id);
    const nb = this.bById.get(homeId)!;
    nb.residents = [...(nb.residents ?? []).filter((id) => id !== a.info.id), a.info.id];
    a.info.homeId = homeId;
    this.leer.onMove(nb); // [Abandoned] somebody claims it
    this.outbox.push({ type: "agentAdded", agent: a.info });
  }

  comeOfAge(a: Agent) {
    const r = this.rng;
    const parents = a.info.parents.map((id) => this.agents.get(id)).filter((p): p is Agent => !!p);
    const t = a.info.temperament;
    let job: Job = "farmer";
    const vacant = this.vacancies();
    if (vacant.length && r.chance(0.7)) job = vacant[0]!;
    else if (t.curiosity > 0.72 && r.chance(0.6)) job = "scholar";
    else if (parents.length && r.chance(0.5)) { const pj = r.pick(parents).info.job; if (!["elder", "child", "priest", "innkeeper", "teacher"].includes(pj)) job = pj; }
    { const o = this.jugend.dreams[a.info.id]; if (o && !vacant.includes(job) && r.chance(0.7)) job = o.yields && o.want ? o.want : o.job; } // [Youth]
    if (!vacant.includes(job)) job = this.economy.pickJob(a, job); // [Economy] no oversupplied trade; shortages first
    this.setJob(a, job);
    this.erben.onComeOfAge(a); // [Generations]
    this.jugend.onTrade(a, job); // [Youth]
    this.remember(a, T.cameOfAgeMemory(JOB_LABEL[job]!));
    this.addChron("misc", T.cameOfAge(a.info.name, JOB_LABEL[job]!), [a.info.id], 0);
  }

  vacancies(): Job[] {
    const living = this.living();
    const must: Job[] = ["priest", "innkeeper", "teacher", "smith", "miller", "baker"];
    return must.filter((j) => !living.some((a) => a.info.job === j));
  }

  fillVacancy(job: Job) {
    if (job === "priest" && this.drama.priestVacancy()) return; // drama: a new priest is sent instead
    const cands = this.living().filter((a) => a.info.job === "farmer" && this.age(a) > 18 && this.age(a) < 60);
    if (!cands.length) return;
    const best = cands.sort((a, b) => (job === "priest" ? b.beliefs.Glaube! - a.beliefs.Glaube! : b.info.temperament.sociability - a.info.temperament.sociability))[0]!;
    this.setJob(best, job);
    this.addChron("event", T.takesOver(best.info.name, JOB_LABEL[job]!), [best.info.id], 0);
  }

  birth(m: Agent, f: Agent) {
    const sur = f.info.name.split(" ").slice(1).join(" ");
    const baby = this.createAgent({ surname: sur, sex: this.rng.chance(0.5) ? "f" : "m", age: 0, job: "child", homeId: f.info.homeId, parents: [m, f] });
    baby.inside = f.info.homeId;
    this.setRel(baby, m, 0.8); this.setRel(baby, f, 0.9); this.setRel(m, baby, 0.9); this.setRel(f, baby, 0.95);
    this.births++;
    this.setEmotion(m, "joy", 0.8); this.setEmotion(f, "love", 0.9);
    this.outbox.push({ type: "agentAdded", agent: baby.info });
    this.life.onBirth(baby, m, f); // [Life]
    this.fremde.onBirth(baby, m, f); this.heiler.onBirth(baby, f); // [Newcomers] [Medicine]
    this.houses.onBirth(baby); // [Houses] christening wreath
    this.addChron("birth", this.chronist.say("birth", C.birth(f.info.name, m.info.name, baby.info.name)), [baby.info.id, f.info.id, m.info.id]);
  }

  die(a: Agent, cause: string) {
    a.alive = false;
    a.deathAbs = this.T;
    a.cause = cause;
    a.say = undefined;
    if (a.convId !== undefined) this.endConv(a.convId);
    a.task = undefined;
    this.deaths++;
    const age = Math.floor(this.age(a));
    this.outbox.push({ type: "agentDied", id: a.info.id, cause });
    this.addChron("death", T.died(a.info.name, age, cause), [a.info.id], 0);
    this.know.onDeath(a);
    this.drama.onDeath(a); // drama: inheritance / inheritance disputes, feuds end
    this.naehe.onDeath(a); // [Romance] a sweetheart or secret lover mourns
    // grief for those who cared
    for (const o of this.living()) {
      const aff = o.rel[a.info.id] ?? 0;
      const family = o.spouse === a.info.id || o.info.parents.includes(a.info.id) || a.info.parents.includes(o.info.id);
      if (aff > 0.3 || family) {
        const strength = clamp((family ? 0.6 : 0) + aff * 0.6);
        this.setEmotion(o, "grief", strength);
        o.mournUntil = this.T + MINUTES_PER_DAY * (1 + strength * 4);
        o.mournFor = a.info.id;
        o.needs.faith = clamp(o.needs.faith + 0.2 * strength);
        this.learn(o, this.chronicle[this.chronicle.length - 1]!.id);
        this.remember(o, T.diedMemory(a.info.name));
      }
    }
    const home = this.bById.get(a.info.homeId);
    if (home) home.residents = (home.residents ?? []).filter((id) => id !== a.info.id);
    if (!this.erben.onDeath(a) /* [Generations] a child takes over */ && ["priest", "innkeeper", "teacher", "smith", "miller"].includes(a.info.job)) this.fillVacancy(a.info.job);
    // funeral the next morning at 10:00
    const next = (this.dayAbs() + 1) * MINUTES_PER_DAY + 600;
    this.funerals.push({ at: next, deadId: a.info.id });
    this.sagen.onDeath(a); // [Culture] sayings
    this.heilige.onDeath(a); // [Saints] who will be missed
    this.life.onDeath(a); // [Life]
    this.houses.onDeath(a); // [Houses] mourning crepe
  }

  funeral(deadId: string) {
    this.hausbuch.funerals++; // [Building book]
    const dead = this.agents.get(deadId);
    if (!dead || !this.tiles.graveyard.length) return;
    const mourners = this.living().filter((o) => (o.rel[deadId] ?? 0) > 0.2 || o.info.job === "priest" || o.mournFor === deadId || this.rng.chance(0.15));
    for (const o of mourners) {
      if (this.age(o) < 3) continue;
      this.assign(o, { kind: "funeral", activity: o.info.job === "priest" ? "praying" : "mourning", duration: this.rng.range(50, 80), intentWalk: T.i.funeralWalk(this.first(dead)), intentDo: T.i.funeralDo(this.first(dead)), dest: this.rng.pick(this.tiles.graveyard), noTalk: true });
    }
    this.addChron("event", T.buried(dead.info.name, mourners.length), [deadId], 0); this.musik.play("funeral", this.tiles.graveyard[0]);
  }

  // ------------------------------------------------------------ god events
  god(ev: GodEvent, target?: string) {
    const r = this.rng;
    const living = this.living();
    const reset = (a: Agent) => { if (a.task?.kind !== "sleep" || ev === "storm") { if (a.convId !== undefined) this.endConv(a.convId); a.task = undefined; } };
    if (ev === "romance_friend") { const a = target ? this.agents.get(target) : undefined; if (a) this.naehe.godCourt(a); return; } // [Romance] person event
    if (ev === "romance_date_now") { const a = target ? this.agents.get(target) : undefined; if (a) this.naehe.godDateNow(a); return; } // [Romance] test aid
    if (ev === "romance_night") { this.naehe.godLoveNight(); return; } // [Romance] global night of love
    if (this.drama.god(ev)) return; // drama: new events + automatic new priest
    if (this.figures.god(ev)) return; // [Figures] send a special figure now
    if (this.seelen.god(ev)) return; // [Angel/Demon] "Raffael works" / "Bartimäus whispers"
    if (this.wesen.god(ev)) return; // [Being] strengthen / weaken / awaken
    if (this.entw.god(ev)) return; // [Development] caravan / discovery / project / town charter
    if (this.geld.god(ev)) return; // [Money] interest messenger / festival / damage
    if (this.gilden.god(ev)) return; // [Guilds] found / thieves exposed / commission / breakthrough
    switch (ev) {
      case "harvest_fail": {
        if (!this.economy.blight()) this.food *= 0.4; // [Economy] the crops on the fields suffer (stores only partly)
        for (const a of living) {
          const farmer = a.info.job === "farmer";
          this.setEmotion(a, farmer ? "sadness" : (a.info.temperament.anxiety > 0.5 ? "fear" : "sadness"), farmer ? 0.85 : 0.4 + a.info.temperament.anxiety * 0.4);
          a.needs.faith = clamp(a.needs.faith + 0.15 * a.info.temperament.anxiety);
          a.mood = Math.max(-1, a.mood - 0.3);
        }
        this.addChron("event", T.harvestFail, living.filter((a) => a.info.job === "farmer").map((a) => a.info.id), 0);
        for (const a of living) this.learn(a, this.chronicle[this.chronicle.length - 1]!.id);
        break;
      }
      case "harvest_bless": {
        const farmers = living.filter((a) => a.info.job === "farmer");
        if (!this.economy.bless()) this.food *= 1.08; // [Economy] fields flourish (stores fill a little when no crops stand)
        for (const a of living) {
          this.setEmotion(a, a.info.job === "farmer" ? "joy" : "calm", a.info.job === "farmer" ? 0.85 : 0.4 + a.info.temperament.sociability * 0.3);
          a.mood = Math.min(1, a.mood + 0.25);
          a.needs.faith = clamp(a.needs.faith + 0.1);
        }
        this.addChron("festival", T.harvestBless, farmers.map((a) => a.info.id), 0);
        for (const a of living) this.learn(a, this.chronicle[this.chronicle.length - 1]!.id);
        break;
      }
      case "stranger": {
        const empty = this.buildings.find((b) => b.kind === "house" && !(b.residents ?? []).some((id) => this.agents.get(id)?.alive));
        const tavern = this.buildings.find((b) => b.kind === "tavern")!;
        const sex = r.chance(0.5) ? "f" : "m";
        const t = this.randTemperament();
        t.curiosity = clamp(t.curiosity + 0.25, 0, 0.98);
        const job = r.pick<Job>(["merchant", "farmer", "scholar", "smith"]);
        const s = this.createAgent({ surname: r.pick(STRANGER_SURNAMES), sex, age: r.int(20, 45), job, homeId: (empty ?? tavern).id, temperament: t });
        s.beliefs.Fremde = 0.6;
        s.beliefs.Glaube = clamp(r.range(-0.8, 0.4), -1, 1);
        s.core = { ...s.beliefs };
        s.inside = undefined;
        const edge = r.chance(0.7) ? this.tiles.eastEdge : this.tiles.westEdge;
        s.x = edge.x + 0.5; s.y = edge.y + 0.5;
        s.coins = r.int(10, 60);
        this.setEmotion(s, "curious", 0.7);
        this.outbox.push({ type: "agentAdded", agent: s.info });
        this.assign(s, { kind: "arrive", activity: "drinking", duration: r.range(60, 120), intentWalk: T.i.strangerWalk, intentDo: T.i.strangerDo, dest: tavern.door, enter: tavern.id });
        this.addChron("arrival", T.strangerChron(s.info.name, JOB_LABEL[job]!), [s.info.id]);
        this.gespraech.stranger(s); // [Talk] the decision model, or the rules
        this.drama.onArrival(s); // drama: the village council may decide whether the stranger may stay
        for (const a of living) if (a.info.temperament.curiosity > 0.6) this.setEmotion(a, "curious", 0.5);
        break;
      }
      case "storm": {
        this.stormUntil = this.T + r.range(240, 420);
        for (const a of living) reset(a);
        this.addChron("event", T.storm, [], 0);
        for (const a of living) this.learn(a, this.chronicle[this.chronicle.length - 1]!.id);
        break;
      }
      case "fair_weather": {
        this.stormUntil = 0;
        for (const a of living) {
          this.setEmotion(a, "joy", 0.4 + a.info.temperament.sociability * 0.3);
          a.mood = Math.min(1, a.mood + 0.15);
        }
        this.addChron("event", T.fairWeather, [], 0);
        for (const a of living) this.learn(a, this.chronicle[this.chronicle.length - 1]!.id);
        break;
      }
      case "festival": {
        this.festivalUntil = this.T + r.range(240, 360);
        for (const a of living) if (a.task?.kind !== "sleep" || r.chance(0.5)) reset(a);
        this.addChron("festival", T.festival, [], 0);
        for (const a of living) this.learn(a, this.chronicle[this.chronicle.length - 1]!.id);
        break;
      }
      case "plague": {
        if (this.krank.outbreak("plague", !this.drama.byFate) !== "plague") break; // [Illness] by itself a small or young village only gets colds; god mode always gets its plague
        for (const a of living) {
          this.setEmotion(a, "fear", 0.4 + a.info.temperament.anxiety * 0.5);
          a.needs.faith = clamp(a.needs.faith + 0.3 * a.info.temperament.anxiety + 0.1);
        }
        for (const a of living) this.learn(a, this.chronicle[this.chronicle.length - 1]!.id);
        break;
      }
      case "healing": {
        this.krank.healAll();
        this.drama.injured = {};
        for (const a of living) {
          this.setEmotion(a, "calm", 0.5);
          a.needs.faith = clamp(a.needs.faith + 0.12 * a.info.temperament.anxiety + 0.06);
          a.mood = Math.min(1, a.mood + 0.2);
        }
        this.addChron("event", T.healing, [], 0);
        for (const a of living) this.learn(a, this.chronicle[this.chronicle.length - 1]!.id);
        break;
      }
      case "new_priest": {
        const church = this.buildings.find((b) => b.kind === "church")!;
        const old = living.filter((a) => a.info.job === "priest");
        for (const o of old) { this.setJob(o, "elder"); this.remember(o, T.oldPriestMemory); this.setEmotion(o, "sadness", 0.6); }
        const t = this.randTemperament();
        t.stubbornness = clamp(t.stubbornness + 0.3, 0, 0.98);
        const p = this.createAgent({ surname: r.pick(STRANGER_SURNAMES), sex: "m", age: r.int(30, 50), job: "priest", homeId: old[0]?.info.homeId ?? church.id, temperament: t });
        // the new priest preaches differently than the old one
        const oldB = old[0]?.beliefs ?? { Glaube: 0.8, Teilen: 0.3, Fremde: 0, Neues: 0, Obrigkeit: 0.3 };
        p.beliefs.Glaube = clamp(0.7 + r.range(0, 0.3), -1, 1);
        p.beliefs.Teilen = clamp(-(oldB.Teilen ?? 0) + r.gauss() * 0.2, -1, 1);
        p.beliefs.Obrigkeit = clamp(-(oldB.Obrigkeit ?? 0) * 0.8 + r.gauss() * 0.2, -1, 1);
        p.beliefs.Neues = clamp(-(oldB.Neues ?? 0) + r.gauss() * 0.2, -1, 1);
        p.core = { ...p.beliefs };
        p.inside = undefined;
        p.x = this.tiles.westEdge.x + 0.5; p.y = this.tiles.westEdge.y + 0.5;
        this.outbox.push({ type: "agentAdded", agent: p.info });
        this.assign(p, { kind: "arrive", activity: "praying", duration: 120, intentWalk: T.i.priestWalk, intentDo: T.i.priestDo, dest: church.door, enter: church.id });
        const stance = p.beliefs.Teilen! > 0.2 ? T.stance.share : p.beliefs.Teilen! < -0.2 ? T.stance.effort : T.stance.order;
        this.addChron("arrival", T.newPriest(p.info.name, stance, old[0]?.info.name), [p.info.id, ...old.map((o) => o.info.id)]);
        break;
      }
      case "found_purse": {
        const finders = living.filter((a) => this.age(a) >= 12 && !a.dilemma);
        if (finders.length < 2) break;
        const f = r.pick(finders);
        const owners = living.filter((a) => a !== f && this.age(a) >= 18 && a.coins >= 1);
        if (!owners.length) break;
        const owner = r.pick(owners);
        const amount = Math.min(r.int(15, 40), Math.floor(owner.coins)); // nobody loses more than they had
        owner.coins -= amount;
        f.dilemma = { kind: "purse", ownerId: owner.info.id, amount, counselled: false };
        this.setEmotion(f, "curious", 0.7);
        if (f.convId !== undefined) this.endConv(f.convId);
        this.assign(f, { kind: "found", activity: "idle", duration: 8, intentWalk: "", intentDo: T.i.foundPurse(this.first(owner)), carryDo: "coins", noTalk: true });
        this.remember(f, T.purseFound(owner.info.name, amount));
        break;
      }
    }
  }

  // ------------------------------------------------------------ outputs
  stats(): Stats {
    const living = this.living();
    const n = living.length || 1;
    const adults = living.filter((a) => this.age(a) >= 15);
    let div = 0;
    for (const b of BELIEFS) {
      const vals = adults.map((a) => a.beliefs[b]!);
      const m = vals.reduce((s, v) => s + v, 0) / (vals.length || 1);
      div += Math.sqrt(vals.reduce((s, v) => s + (v - m) ** 2, 0) / (vals.length || 1));
    }
    div = clamp(div / BELIEFS.length / 0.6);
    const out: Stats = {
      population: living.length,
      avgMood: r2(living.reduce((s, a) => s + a.mood, 0) / n),
      avgFaith: r2(living.reduce((s, a) => s + a.needs.faith, 0) / n),
      food: Math.round(this.food),
      wealth: Math.round(living.reduce((s, a) => s + a.coins, 0)),
      diversity: r2(div),
      births: this.births, deaths: this.deaths,
      ...this.know.stats(),
      village: this.drama.view(), // drama
      land: this.land.view(), // [Land]
      ...(this.weiler.list.length ? { weiler: this.weiler.view() } : {}), // [Villages]
      plans: this.plaene.view(), nature: this.natur.view(), country: this.verbund.view(), desert: this.wueste.view(), caravan: this.rast.view(), coast: this.kueste.view(), mountains: this.gebirge.view(), plains: this.weite.view(), woods: this.tiefwald.view(), youth: this.jugend.view(), petitions: this.bitten.view(), start: this.anfang.view(), townLife: this.stadtleben.view(), war: this.krieg.view(), animals: this.tiere.view(), harbour: this.hafen.view(), deepMine: this.schacht.view(), lending: this.kredit.view(), print: this.druck.view(), daughter: this.tochter.view(), newcomers: this.fremde.view(), rival: this.rivale.view(), greatWork: this.grosswerk.view(), thought: this.denker.view(), medicine: this.heiler.view(), night: this.nacht.view(), companions: this.gefaehrten.view(), ruin: this.grabung.view(), fair: this.messe.view(), inventors: this.erfinder.view(), saints: this.heilige.view(), canal: this.wasserbau.view(), cellar: this.keller.view(), mail: this.post.view(), winterFun: this.winter.view(), sky: this.himmel.view(), museum: this.museum.view(), spring: this.therme.view(), band: this.musik.view(), fashion: this.mode.view(), gardens: this.garten.view(), hermit: this.eremit.view(), riddle: this.raetsel.view(), coffee: this.kaffee.view(), academy: this.akademie.view(), forecast: this.wetterwarte.view(), coach: this.kutsche.view(), alchemy: this.alchemie.view(), studio: this.maler.view(), steam: this.maschine.view(), raising: this.richtfest.view(), crew: this.feuerwehr.view(), falconry: this.falken.view(), rail: this.eisenbahn.view(), gas: this.gaslicht.view(), theatre: this.theater.view(), fund: this.kasse.view(), wire: this.telegraf.view(), photo: this.photo.view(), ball: this.ballspiel.view(), hotel: this.hotel.view(), circus: this.zirkus.view(), trips: this.ausflug.view(), bees: this.imker.view(), nightMarket: this.nachtmarkt.view(), bikes: this.rad.view(), zoo: this.zoo.view(), power: this.strom.view(), mushrooms: this.pilze.view(), dairy: this.kaeserei.view(), evening: this.abend.view(), beavers: this.biber.view(), soap: this.seife.view(), salt: this.saline.view(), paper: this.papiermuehle.view(), bell: this.glocke.view(), toys: this.spielzeug.view(), phone: this.telefon.view(), film: this.kino.view(), tram: this.tram.view(), repairs: this.handwerk.view(), plots: this.lauben.view(), flea: this.flohmarkt.view(), barber: this.barbier.view(), radio: this.radio.view(), car: this.auto.view(), furniture: this.tischler.view(), swim: this.badestelle.view(), ice: this.eiskeller.view(), camp: this.zeltlager.view(), dentist: this.zahn.view(), plane: this.flieger.view(), wishes: this.wunsch.view(), treehouse: this.baumhaus.view(), pumpkins: this.kuerbisnacht.view(), books: this.leihbuch.view(), pastry: this.konditorei.view(), park: this.stadtpark.view(), wheel: this.riesenrad.view(), cable: this.seilbahn.view(), oven: this.backofen.view(), angling: this.angeln.view(), clocktower: this.uhrmacher.view(), palms: this.palmenhaus.view(), press: this.redaktion.view(), steamer: this.raddampfer.view(), scare: this.scheuchen.view(), icecart: this.eiswagen.view(), vet: this.tierarzt.view(), sleuth: this.detektei.view(), ski: this.skihuette.view(), rebuild: this.umbau.view(), earth: this.erdbau.view(), salvage: this.altbauhof.view(), bushes: this.strauch.view(), ducks: this.entenrennen.view(), survey: this.vermesser.view(), openair: this.hangbuehne.view(), shovel: this.bagger.view(), tubes: this.rohrpost.view(), choc: this.schokofabrik.view(), capsule: this.zeitkapsel.view(), lost: this.fundbuero.view(), soapbox: this.seifenkiste.view(), storks: this.storchennest.view(), taps: this.wasserturm.view(), statue: this.bildhauer.view(), maze: this.irrgarten.view(), nursery: this.kinderstube.view(), raft: this.flossrennen.view(), bottle: this.flaschenpost.view(), tower: this.signalturm.view(), store: this.kaufhaus.view(), dome: this.sternwarte.view(), sweep: this.feger.view(), kite: this.drachentag.view(), wash: this.waschtag.view(), cross: this.stege.view(), ground: this.gelaende.view(), // [Youth] [Petitions] [Beginnings] [Town] [War]
      health: this.krank.view(), herds: this.herde.view(), horses: this.pferde.view(), seasons: this.jahr.view(), families: this.erben.view(), order: this.ordnung.view(), culture: this.sagen.view(), maturity: this.reife.view(), neighbours: this.nachbarn.view(), river: this.fluss.view(), care: this.fuersorge.view(), orchard: this.obst.view(), craft: this.meister.view(), stage: this.buehne.view(), monastery: this.kloster.view(), election: this.wahl.view(), water: this.wasser.view(), kitchen: this.kueche.view(), wild: this.wild.view(), // [Illness] [Herds] [Neighbours]
      smithy: this.smithy.view(), // [Smithy]
      economy: this.economy.view(), // [Economy]
      seelen: this.seelen.view(), // [Angel/Demon] scales of souls
      wohnen: this.wohnen.view(), freizeit: this.freizeit.view(), // [Housing] [Leisure]
      wesen: this.wesen.view(), // [Being]
      gilden: this.gilden.view(), // [Guilds]
      entw: this.entw.view(), // [Development]
      geld: this.geld.view(), // [Money]
      llm: llmView(), // [LLM stats] request timings and errors (server/ai/llm.ts)
    };
    out.upcoming = this.naechste.view(out); if (this.naechste.more > 0) out.upcomingMore = this.naechste.more; // [What comes next] last, it looks at what is there
    return out;
  }

  state(a: Agent): AgentState {
    const t = a.task;
    const activity: Activity = a.phase === "walk" ? (t?.kind === "explore" ? "exploring" : "walking") : (t?.activity ?? "idle");
    const s: AgentState = {
      id: a.info.id, x: r3(a.x), y: r3(a.y), facing: a.facing, moving: a.moving, activity,
      emotion: a.emotion, shown: a.shown, intensity: r2(a.intensity),
      needs: { hunger: r2(a.needs.hunger), energy: r2(a.needs.energy), social: r2(a.needs.social), curiosity: r2(a.needs.curiosity), faith: r2(a.needs.faith) },
      mood: r2(a.mood),
      intent: (a.phase === "walk" ? t?.intentWalk || t?.intentDo : t?.intentDo) ?? "",
    };
    if (a.inside) s.inside = a.inside;
    if (a.carrying) s.carrying = a.carrying;
    if (a.freizeit) s.needs.boredom = r2(a.freizeit.boredom); // [Leisure]
    if (a.say) s.say = a.say.to ? { text: a.say.text, to: a.say.to } : { text: a.say.text };
    return s;
  }

  /** [Fences] [Beneath] … what the map says besides ground and buildings */
  private marks() {
    this.zaun.dirty = false; // [Fences]
    const g = this.grabung.keep(), keep = [...(g ? [g] : []), ...[this.winter.keep(), this.therme.keep(), this.biber.keep(), this.saline.keep(), ...this.garten.keep()].filter((q) => !!q), ...this.heilige.saints.map((o): [number, number, number, number] => [o.x, o.y, 1, 1]), ...this.wasserbau.route.map((p): [number, number, number, number] => [p.x, p.y, 1, 1]), ...this.muehlgraben.keep()]; if (keep.length) this.map.keep = keep; else delete this.map.keep; // [Beneath] [Saints] [Water works] no trees and no decoration there
  }
  /** the map or the buildings have changed. [Performance] Only a note: main.ts sends what is new at the end of the step, once, however many modules asked for it */
  renew() { this.marks(); this.economy.ensurePlots(); if (!this.outbox.some((m) => m.type === "init")) this.outbox.push({ type: "init" } as ServerMsg); }
  initMsg(): ServerMsg {
    this.marks();
    return {
      type: "init", lang: LANG, map: this.map, buildings: this.buildings, agents: this.living().map((a) => a.info),
      time: this.time(), stats: this.stats(),
      chronicle: this.chronicle.slice(-150).map(({ id: _id, ...e }) => e),
      zeitung: this.chronik.issues, // [Knowledge & Chronicle]
      dead: [...this.agents.values()].filter((a) => !a.alive && a.deathAbs !== undefined).map((a) => ({ // [Search]
        id: a.info.id, name: a.info.name, sex: a.info.sex, job: a.info.job, birthYear: a.info.birthYear,
        deathYear: Math.floor(a.deathAbs! / (MINUTES_PER_DAY * DAYS_PER_YEAR)) + 1, age: Math.floor(this.age(a)), cause: a.cause ?? "",
      })),
    };
  }

  tickMsg(): ServerMsg {
    return { type: "tick", time: this.time(), agents: this.living().map((a) => this.state(a)), stats: this.stats() };
  }

  detail(id: string): AgentDetail | null {
    const a = this.agents.get(id);
    if (!a) return null;
    const gone = isDeparture;
    const label = (o: Agent, v: number) => {
      const f = o.info.sex === "f" ? "f" : "m";
      const R = T.rel;
      if (a.spouse === o.info.id) return R.spouse[f];
      const ro = this.naehe.relKind(a, o); // [Romance]
      if (ro) return R[ro][f];
      if (a.info.parents.includes(o.info.id)) return R.parent[f];
      if (o.info.parents.includes(a.info.id)) return R.child[f];
      if (a.info.parents.some((p) => o.info.parents.includes(p))) return R.sibling[f];
      const fo = this.fuersorge.relLabel(a, o); if (fo) return fo; // [Care]
      if (v > 0.5) return R.friend[f];
      if (v > 0.15) return R.acquaintance[f];
      if (v < -0.4) return R.enemy[f];
      if (v < -0.1) return R.rival[f];
      return R.neighbour[f];
    };
    const all = Object.entries(a.rel)
      .map(([oid, v]) => ({ o: this.agents.get(oid), v }))
      .filter((x): x is { o: Agent; v: number } => !!x.o);
    // the sweetheart first, then the closest friends and the worst enemies, then the strongest others
    const partner = this.naehe.partnerOf(a);
    const order = [
      ...(partner ? [{ o: partner, v: a.rel[partner.info.id] ?? 0 }] : []),
      ...[...all].sort((p, q) => q.v - p.v).slice(0, 3),
      ...[...all].sort((p, q) => p.v - q.v).slice(0, 3).filter((x) => x.v < 0),
      ...[...all].sort((p, q) => Math.abs(q.v) - Math.abs(p.v)),
    ];
    const seen = new Set<string>();
    const rels = order
      .filter((x) => !seen.has(x.o.info.id) && seen.add(x.o.info.id))
      .slice(0, 10)
      .map(({ o, v }) => ({ id: o.info.id, name: o.info.name + (o.alive ? "" : gone(o.cause) ? " →" : " †"), affinity: r2(v), label: label(o, v) }));
    const extra: string[] = [];
    if (!a.alive) extra.push(gone(a.cause) ? T.leftVillage(a.cause!) : T.deceased(a.cause ?? ""));
    return {
      id, age: Math.floor(this.age(a)),
      memories: [...extra, ...a.memories],
      relationships: rels,
      romance: this.naehe.romanceText(a), // [Romance]
      beliefs: BELIEFS.map((b) => ({ topic: b, value: r2(a.beliefs[b]!) })),
      ideas: this.know.detail(a),
      ...(() => { const l = this.life.detail(a); return { goals: l.goals, lifeNotes: [...this.krank.notes(a), ...this.kueste.notes(a), ...this.weite.notes(a), ...this.tiefwald.notes(a), ...this.dorf.notes(a), ...this.pferde.notes(a), ...this.jahr.notes(a), ...this.recht.notes(a), ...this.fluss.notes(a), ...this.fuersorge.notes(a), ...this.meister.notes(a), ...this.wahl.notes(a), ...this.jugend.notes(a), ...this.bitten.notes(a), ...this.stadtleben.notes(a), ...this.krieg.notes(a), ...this.hafen.notes(a), ...this.schacht.notes(a), ...this.kredit.notes(a), ...this.druck.notes(a), ...this.tochter.notes(a), ...this.fremde.notes(a), ...this.rivale.notes(a), ...this.grosswerk.notes(a), ...this.denker.notes(a), ...this.heiler.notes(a), ...this.nacht.notes(a), ...this.gefaehrten.notes(a), ...this.grabung.notes(a), ...this.messe.notes(a), ...this.erfinder.notes(a), ...this.heilige.notes(a), ...this.wasserbau.notes(a), ...this.keller.notes(a), ...this.post.notes(a), ...this.winter.notes(a), ...this.himmel.notes(a), ...this.museum.notes(a), ...this.therme.notes(a), ...this.musik.notes(a), ...this.mode.notes(a), ...this.garten.notes(a), ...this.eremit.notes(a), ...this.raetsel.notes(a), ...this.kaffee.notes(a), ...this.akademie.notes(a), ...this.wetterwarte.notes(a), ...this.kutsche.notes(a), ...this.alchemie.notes(a), ...this.maler.notes(a), ...this.maschine.notes(a), ...this.richtfest.notes(a), ...this.feuerwehr.notes(a), ...this.falken.notes(a), ...this.eisenbahn.notes(a), ...this.gaslicht.notes(a), ...this.theater.notes(a), ...this.kasse.notes(a), ...this.telegraf.notes(a), ...this.photo.notes(a), ...this.ballspiel.notes(a), ...this.hotel.notes(a), ...this.zirkus.notes(a), ...this.ausflug.notes(a), ...this.imker.notes(a), ...this.rad.notes(a), ...this.zoo.notes(a), ...this.strom.notes(a), ...this.pilze.notes(a), ...this.kaeserei.notes(a), ...this.abend.notes(a), ...this.biber.notes(a), ...this.seife.notes(a), ...this.saline.notes(a), ...this.papiermuehle.notes(a), ...this.glocke.notes(a), ...this.spielzeug.notes(a), ...this.telefon.notes(a), ...this.kino.notes(a), ...this.tram.notes(a), ...this.handwerk.notes(a), ...this.lauben.notes(a), ...this.flohmarkt.notes(a), ...this.barbier.notes(a), ...this.radio.notes(a), ...this.auto.notes(a), ...this.tischler.notes(a), ...this.badestelle.notes(a), ...this.zeltlager.notes(a), ...this.zahn.notes(a), ...this.flieger.notes(a), ...this.wunsch.notes(a), ...this.baumhaus.notes(a), ...this.leihbuch.notes(a), ...this.konditorei.notes(a), ...this.riesenrad.notes(a), ...this.feger.notes(a), ...this.sternwarte.notes(a), ...this.kaufhaus.notes(a), ...this.signalturm.notes(a), ...this.storchennest.notes(a), ...this.fundbuero.notes(a), ...this.schokofabrik.notes(a), ...this.seilbahn.notes(a), ...this.backofen.notes(a), ...this.uhrmacher.notes(a), ...this.palmenhaus.notes(a), ...this.redaktion.notes(a), ...this.raddampfer.notes(a), ...this.eiswagen.notes(a), ...this.tierarzt.notes(a), ...this.detektei.notes(a), ...this.skihuette.notes(a), ...this.umbau.notes(a), ...this.erdbau.notes(a), ...this.altbauhof.notes(a), ...this.entenrennen.notes(a), ...this.vermesser.notes(a), ...this.hangbuehne.notes(a), ...this.bagger.notes(a), ...this.rohrpost.notes(a), ...this.flaschenpost.notes(a), ...this.kinderstube.notes(a), ...this.irrgarten.notes(a), ...this.bildhauer.notes(a), ...this.wasserturm.notes(a), ...this.kueche.notes(a), ...l.notes] }; })(), // [Life]
      ...this.familie.detail(a), ...this.erben.detail(a), // [Family] [Generations]
      ...this.drama.detail(a), // drama: reputation, feuds, standing
      ...this.know.detailExtra(a), ...this.chronik.detailExtra(a), // [Knowledge & Chronicle] skeptic/keeper, chronicler
      ...this.figures.detail(a), // [Figures] badge, the Being, camps
      ...this.smithy.detail(a), // [Smithy] tool quality
      ...this.seelen.detail(a), // [Angel/Demon] light / shadow on this soul
      ...this.wohnen.detail(a), ...this.freizeit.detail(a), // [Housing] [Leisure]
      ...this.gilden.detail(a), // [Guilds] memberships
      ...this.entw.detail(a), // [Development] office, apprentice, visit
      ...this.geld.detail(a), // [Money] goods in the house, preferences, habits
    };
  }

  // ------------------------------------------------------------ persistence
  save(): SaveState {
    return {
      version: 1, lang: LANG, T: this.T, speed: this.speed, rngState: this.rng.state, seed: this.seed,
      map: this.map, buildings: this.buildings,
      agents: [...this.agents.values()].map(({ task: _t, phase: _p, path: _pa, pathIdx: _pi, convId: _c, ...rest }) => rest),
      chronicle: this.chronicle, nextChron: this.nextChron,
      food: this.food, births: this.births, deaths: this.deaths, discovered: this.discovered, knowAnnounced: this.know.announced,
      chronik: this.chronik.save(), // [Knowledge & Chronicle]
      figures: this.figures.save(), // [Figures]
      land: this.land.save(), // [Land]
      smithy: this.smithy.save(), // [Smithy]
      economy: this.economy.save(), // [Economy]
      houses: this.houses.save(), // [Houses]
      wohnen: this.wohnen.save(), // [Housing]
      seelen: this.seelen.save(), // [Angel/Demon]
      monatsbericht: this.bericht.save(), // [Monthly report]
      wesen: this.wesen.save(), // [Being]
      gilden: this.gilden.save(), // [Guilds]
      forst: this.forst.save(), // [Forest]
      weiler: this.weiler.save(), // [Villages]
      krank: this.krank.save(), herde: this.herde.save(), dorf: this.dorf.save(), nachbarn: this.nachbarn.save(), familie: this.familie.save(), pferde: this.pferde.save(), erben: this.erben.save(), jahr: this.jahr.save(), ordnung: this.ordnung.save(), recht: this.recht.save(), pfade: this.pfade.save(), leer: this.leer.save(), sagen: this.sagen.save(), // [Illness] [Herds] [Village life] [Neighbours] [Family]
      fluss: this.fluss.save(), sorge: this.fuersorge.save(), obst: this.obst.save(), meister: this.meister.save(), buehne: this.buehne.save(), kloster: this.kloster.save(), raffer: this.zeitraffer.save(), // [River] [Care] [Craft] [Stage] [Monastery] [Time-lapse]
      plaene: this.plaene.save(), natur: this.natur.save(), verbund: this.verbund.save(), hausbuch: this.hausbuch.save(), wueste: this.wueste.save(), rast: this.rast.save(), kueste: this.kueste.save(), gebirge: this.gebirge.save(), weite: this.weite.save(), tiefwald: this.tiefwald.save(), gespraech: this.gespraech.save(), chronist: this.chronist.save(), jugend: this.jugend.save(), bitten: this.bitten.save(), anfang: this.anfang.save(), stadtleben: this.stadtleben.save(), krieg: this.krieg.save(), tiere: this.tiere.save(), alltag: this.alltag.save(), hafen: this.hafen.save(), schacht: this.schacht.save(), kredit: this.kredit.save(), druck: this.druck.save(), tochter: this.tochter.save(), fremde: this.fremde.save(), rivale: this.rivale.save(), grosswerk: this.grosswerk.save(), denker: this.denker.save(), heiler: this.heiler.save(), nacht: this.nacht.save(), gefaehrten: this.gefaehrten.save(), grabung: this.grabung.save(), messe: this.messe.save(), erfinder: this.erfinder.save(), heilige: this.heilige.save(), wasserbau: this.wasserbau.save(), wache: this.wache.save(), keller: this.keller.save(), post: this.post.save(), winter: this.winter.save(), himmel: this.himmel.save(), museum: this.museum.save(), therme: this.therme.save(), musik: this.musik.save(), mode: this.mode.save(), garten: this.garten.save(), eremit: this.eremit.save(), raetsel: this.raetsel.save(), kaffee: this.kaffee.save(), akademie: this.akademie.save(), wetterwarte: this.wetterwarte.save(), kutsche: this.kutsche.save(), alchemie: this.alchemie.save(), maler: this.maler.save(), maschine: this.maschine.save(), richtfest: this.richtfest.save(), feuerwehr: this.feuerwehr.save(), falken: this.falken.save(), eisenbahn: this.eisenbahn.save(), gaslicht: this.gaslicht.save(), theater: this.theater.save(), kasse: this.kasse.save(), telegraf: this.telegraf.save(), photo: this.photo.save(), ballspiel: this.ballspiel.save(), hotel: this.hotel.save(), zirkus: this.zirkus.save(), ausflug: this.ausflug.save(), imker: this.imker.save(), nachtmarkt: this.nachtmarkt.save(), rad: this.rad.save(), zoo: this.zoo.save(), strom: this.strom.save(), pilze: this.pilze.save(), kaeserei: this.kaeserei.save(), abend: this.abend.save(), biber: this.biber.save(), seife: this.seife.save(), saline: this.saline.save(), papiermuehle: this.papiermuehle.save(), glocke: this.glocke.save(), spielzeug: this.spielzeug.save(), telefon: this.telefon.save(), kino: this.kino.save(), tram: this.tram.save(), handwerk: this.handwerk.save(), lauben: this.lauben.save(), flohmarkt: this.flohmarkt.save(), barbier: this.barbier.save(), radio: this.radio.save(), auto: this.auto.save(), tischler: this.tischler.save(), badestelle: this.badestelle.save(), eiskeller: this.eiskeller.save(), zeltlager: this.zeltlager.save(), zahn: this.zahn.save(), flieger: this.flieger.save(), wunsch: this.wunsch.save(), baumhaus: this.baumhaus.save(), kuerbisnacht: this.kuerbisnacht.save(), leihbuch: this.leihbuch.save(), konditorei: this.konditorei.save(), stadtpark: this.stadtpark.save(), riesenrad: this.riesenrad.save(), seilbahn: this.seilbahn.save(), backofen: this.backofen.save(), angeln: this.angeln.save(), uhrmacher: this.uhrmacher.save(), palmenhaus: this.palmenhaus.save(), redaktion: this.redaktion.save(), raddampfer: this.raddampfer.save(), scheuchen: this.scheuchen.save(), eiswagen: this.eiswagen.save(), tierarzt: this.tierarzt.save(), detektei: this.detektei.save(), skihuette: this.skihuette.save(), umbau: this.umbau.save(), erdbau: this.erdbau.save(), altbauhof: this.altbauhof.save(), strauch: this.strauch.save(), entenrennen: this.entenrennen.save(), vermesser: this.vermesser.save(), hangbuehne: this.hangbuehne.save(), bagger: this.bagger.save(), rohrpost: this.rohrpost.save(), schokofabrik: this.schokofabrik.save(), zeitkapsel: this.zeitkapsel.save(), fundbuero: this.fundbuero.save(), seifenkiste: this.seifenkiste.save(), storchennest: this.storchennest.save(), wasserturm: this.wasserturm.save(), bildhauer: this.bildhauer.save(), irrgarten: this.irrgarten.save(), kinderstube: this.kinderstube.save(), flossrennen: this.flossrennen.save(), flaschenpost: this.flaschenpost.save(), signalturm: this.signalturm.save(), kaufhaus: this.kaufhaus.save(), sternwarte: this.sternwarte.save(), feger: this.feger.save(), drachentag: this.drachentag.save(), waschtag: this.waschtag.save(), stege: this.stege.save(), gelaende: this.gelaende.save(), // [Youth] [Petitions] [Beginnings] [Town] [War]
      wahl: this.wahl.save(), wasser: this.wasser.save(), kueche: this.kueche.save(), wild: this.wild.save(), buch: this.buch.save(), // [Election] [Water] [Table] [Wild] [Book]
      entw: this.entw.save(), // [Development]
      geld: this.geld.save(), // [Money]
      naehe: this.naehe.save(), // [Romance]
      stormUntil: this.stormUntil, festivalUntil: this.festivalUntil, plagueUntil: this.plagueUntil,
      funerals: this.funerals, nextAgentId: this.nextAgentId,
      life: this.life.save(), // [Life]
      treasury: this.treasury, drama: this.drama.save(), // drama
    };
  }

  load(s: SaveState) {
    this.T = s.T; this.speed = s.speed ?? 1; this.rng = new Rng(s.rngState); this.seed = s.seed;
    this.map = s.map; this.buildings = s.buildings; if (this.map.land) this.map.land = landOf(this.map.land); // [Landscapes] once called hills
    for (const b of this.buildings) for (const [from, to] of T.legacyRenames) if (b.name?.includes(from)) b.name = b.name.replace(from, to); // buildings renamed after old saves were written
    this.land.load(s.land); // [Land] old 64×48 boards grow to the full world (old coordinates unchanged)
    this.agents = new Map(s.agents.map((a) => [a.info.id, { ...a, core: a.core ?? { ...a.beliefs }, phase: "do" as const, path: [], pathIdx: 0 } as Agent]));
    this.chronicle = s.chronicle as (ChronicleEntry & { id: number })[]; this.nextChron = s.nextChron;
    this.food = s.food; this.births = s.births; this.deaths = s.deaths; this.discovered = s.discovered;
    this.stormUntil = s.stormUntil; this.festivalUntil = s.festivalUntil; this.plagueUntil = s.plagueUntil;
    this.funerals = s.funerals; this.nextAgentId = s.nextAgentId;
    this.know.announced = s.knowAnnounced ?? {};
    this.life.load(s.life); // [Life]
    this.smithy.load(s.smithy); // [Smithy] old saves: start stocks
    this.economy.load(s.economy); // [Economy] after smithy: old saves migrate sim.food + smithy goods
    this.treasury = s.treasury ?? 0; // drama
    this.chronik.load(s.chronik); // [Knowledge & Chronicle]
    for (const a of this.agents.values()) this.know.migrate(a);
    this.lastDay = this.dayAbs();
    this.indexWorld();
    this.drama.load(s.drama); // drama (after indexWorld: needs tiles/day)
    this.figures.load(s.figures); // [Figures] (after agents: re-registers invented superstitions)
    this.houses.load(s.houses); // [Houses] (after agents/buildings: every house gets a look)
    this.wohnen.load(s.wohnen); // [Housing] (after houses: tier from the look; old saves get tiers)
    this.seelen.load(s.seelen); // [Angel/Demon]
    this.bericht.load(s.monatsbericht); // [Monthly report] old saves: no snapshot → retrospective on start
    this.wesen.load(s.wesen); // [Being] old saves: unknown being, no altar
    this.entw.load(s.entw); // [Development] old saves: past discoveries count as announced, era derived
    this.geld.load(s.geld); // [Money] old saves: works in good repair, a new liege lord, empty larders
    this.transport.reseed(this.T);
    this.weiler.load(s.weiler); // [Villages]
    this.krank.load(s.krank); // [Illness] old saves: everybody is well
    this.dorf.load(s.dorf); this.nachbarn.load(s.nachbarn); this.familie.load(s.familie); // [Village life] [Neighbours] [Family]
    this.herde.load(s.herde); // [Herds] old saves: the usual animals on every farm
    this.erben.load(s.erben); this.jahr.load(s.jahr); this.ordnung.load(s.ordnung); this.recht.load(s.recht); this.pfade.load(s.pfade); this.leer.load(s.leer); this.sagen.load(s.sagen); // [Generations] [Seasons]
    this.pferde.load(s.pferde); // [Horses] after the herds (they share Building.herd)
    this.fluss.load(s.fluss); this.fuersorge.load(s.sorge); this.obst.load(s.obst); this.meister.load(s.meister); this.buehne.load(s.buehne); this.kloster.load(s.kloster); this.zeitraffer.load(s.raffer); // [River] [Care] [Craft] [Stage] [Monastery] [Time-lapse]
    this.plaene.load(s.plaene); this.natur.load(s.natur); this.verbund.load(s.verbund); this.hausbuch.load(s.hausbuch); this.wueste.load(s.wueste); this.rast.load(s.rast); this.kueste.load(s.kueste); this.gebirge.load(s.gebirge); this.weite.load(s.weite); this.tiefwald.load(s.tiefwald); this.gespraech.load(s.gespraech); this.chronist.load(s.chronist); this.jugend.load(s.jugend); this.bitten.load(s.bitten); this.anfang.load(s.anfang); this.stadtleben.load(s.stadtleben); this.krieg.load(s.krieg); this.tiere.load(s.tiere); this.alltag.load(s.alltag); this.hafen.load(s.hafen); this.schacht.load(s.schacht); this.kredit.load(s.kredit); this.druck.load(s.druck); this.tochter.load(s.tochter); this.fremde.load(s.fremde); this.rivale.load(s.rivale); this.grosswerk.load(s.grosswerk); this.denker.load(s.denker); this.heiler.load(s.heiler); this.nacht.load(s.nacht); this.gefaehrten.load(s.gefaehrten); this.grabung.load(s.grabung); this.messe.load(s.messe); this.erfinder.load(s.erfinder); this.heilige.load(s.heilige); this.wasserbau.load(s.wasserbau); this.wache.load(s.wache); this.keller.load(s.keller); this.post.load(s.post); this.winter.load(s.winter); this.himmel.load(s.himmel); this.museum.load(s.museum); this.therme.load(s.therme); this.musik.load(s.musik); this.mode.load(s.mode); this.garten.load(s.garten); this.eremit.load(s.eremit); this.raetsel.load(s.raetsel); this.kaffee.load(s.kaffee); this.akademie.load(s.akademie); this.wetterwarte.load(s.wetterwarte); this.kutsche.load(s.kutsche); this.alchemie.load(s.alchemie); this.maler.load(s.maler); this.maschine.load(s.maschine); this.richtfest.load(s.richtfest); this.feuerwehr.load(s.feuerwehr); this.falken.load(s.falken); this.eisenbahn.load(s.eisenbahn); this.gaslicht.load(s.gaslicht); this.theater.load(s.theater); this.kasse.load(s.kasse); this.telegraf.load(s.telegraf); this.photo.load(s.photo); this.ballspiel.load(s.ballspiel); this.hotel.load(s.hotel); this.zirkus.load(s.zirkus); this.ausflug.load(s.ausflug); this.imker.load(s.imker); this.nachtmarkt.load(s.nachtmarkt); this.rad.load(s.rad); this.zoo.load(s.zoo); this.strom.load(s.strom); this.pilze.load(s.pilze); this.kaeserei.load(s.kaeserei); this.abend.load(s.abend); this.biber.load(s.biber); this.seife.load(s.seife); this.saline.load(s.saline); this.papiermuehle.load(s.papiermuehle); this.glocke.load(s.glocke); this.spielzeug.load(s.spielzeug); this.telefon.load(s.telefon); this.kino.load(s.kino); this.tram.load(s.tram); this.handwerk.load(s.handwerk); this.lauben.load(s.lauben); this.flohmarkt.load(s.flohmarkt); this.barbier.load(s.barbier); this.radio.load(s.radio); this.auto.load(s.auto); this.tischler.load(s.tischler); this.badestelle.load(s.badestelle); this.eiskeller.load(s.eiskeller); this.zeltlager.load(s.zeltlager); this.zahn.load(s.zahn); this.flieger.load(s.flieger); this.wunsch.load(s.wunsch); this.baumhaus.load(s.baumhaus); this.kuerbisnacht.load(s.kuerbisnacht); this.leihbuch.load(s.leihbuch); this.konditorei.load(s.konditorei); this.stadtpark.load(s.stadtpark); this.riesenrad.load(s.riesenrad); this.seilbahn.load(s.seilbahn); this.backofen.load(s.backofen); this.angeln.load(s.angeln); this.uhrmacher.load(s.uhrmacher); this.palmenhaus.load(s.palmenhaus); this.redaktion.load(s.redaktion); this.raddampfer.load(s.raddampfer); this.scheuchen.load(s.scheuchen); this.eiswagen.load(s.eiswagen); this.tierarzt.load(s.tierarzt); this.detektei.load(s.detektei); this.skihuette.load(s.skihuette); this.umbau.load(s.umbau); this.erdbau.load(s.erdbau); this.altbauhof.load(s.altbauhof); this.strauch.load(s.strauch); this.entenrennen.load(s.entenrennen); this.vermesser.load(s.vermesser); this.hangbuehne.load(s.hangbuehne); this.bagger.load(s.bagger); this.rohrpost.load(s.rohrpost); this.schokofabrik.load(s.schokofabrik); this.zeitkapsel.load(s.zeitkapsel); this.fundbuero.load(s.fundbuero); this.seifenkiste.load(s.seifenkiste); this.storchennest.load(s.storchennest); this.wasserturm.load(s.wasserturm); this.bildhauer.load(s.bildhauer); this.irrgarten.load(s.irrgarten); this.kinderstube.load(s.kinderstube); this.flossrennen.load(s.flossrennen); this.flaschenpost.load(s.flaschenpost); this.signalturm.load(s.signalturm); this.kaufhaus.load(s.kaufhaus); this.sternwarte.load(s.sternwarte); this.feger.load(s.feger); this.drachentag.load(s.drachentag); this.waschtag.load(s.waschtag); this.stege.load(s.stege); this.gelaende.load(s.gelaende); // [Youth] [Petitions] [Beginnings] [Town] [War]
    this.wahl.load(s.wahl); this.wasser.load(s.wasser); this.kueche.load(s.kueche); this.wild.load(s.wild); this.buch.load(s.buch); // [Election] [Water] [Table] [Wild] [Book]
    this.forst.load(s.forst); // [Forest] old saves: the forest as it stands counts as full
    this.naehe.load(s.naehe); // [Romance] old saves: no couples yet (they form over the next weeks)
    this.gilden.load(s.gilden); // [Guilds] old saves: no guilds yet (they emerge over the next months)
    this.muehlgraben.daily(true); // [Mill race] old saves: the wheels stood on dry land
  }
}
