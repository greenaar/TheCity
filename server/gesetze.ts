// [Knowledge] 90 more entries for the knowledge tree (server/wissensbaum.ts appends them): 82 true laws and 8 superstitions.
//  • `when`: the law needs something the village has lived to see (a band, a dye house, a comet …) before anybody can think of it. What has been
//    discovered stays known, even if the building burns down. The conditions are in WHEN.
//  • `soft`: while the law is known, a hardship (gate of reife.ts) strikes that much less often: 0.7 = 30 % less. God mode is not softened.
//  • `extra`: these laws do not count for the hardship gates and the eras 1 to 6, so that more knowledge does not bring trouble earlier.
// The words are in server/text/gesetze.ts, special effects ask `sim.entw.law(id)`.
import type { Sim } from "./sim.ts";
import type { Hyp } from "./knowledge.ts";
import type { GateName } from "../shared/protocol.ts";
import type { Lever, TreeHyp } from "./wissensbaum.ts";
import { T } from "./text/gesetze.ts";

export type Cond = keyof typeof WHEN;
const done = (s: Sim, kind: string) => s.buildings.some((b) => b.kind === kind && b.construction === undefined);
/** what a law may wait for */
export const WHEN = {
  rink: (s: Sim) => !!s.winter.rink || s.winter.built > 0, dye: (s: Sim) => done(s, "faerberei"), gardens: (s: Sim) => s.garten.list.length >= 5, puppies: (s: Sim) => s.gefaehrten.born > 0, band: (s: Sim) => s.musik.band.length > 0,
  hermit: (s: Sim) => !!s.eremit.id, hut: (s: Sim) => done(s, "berghuette"), solved: (s: Sim) => s.raetsel.solved.length > 0, coffee: (s: Sim) => done(s, "kaffeehaus"), cup: (s: Sim) => s.kaffee.champions.length > 0,
  press: (s: Sim) => done(s, "kelterei"), post: (s: Sim) => done(s, "posthaus"), spring: (s: Sim) => !!s.therme.spring, pond: (s: Sim) => done(s, "fischteich"), dig: (s: Sim) => !!s.grabung.site, harbour: (s: Sim) => done(s, "hafen"),
  museum: (s: Sim) => done(s, "museum"), mine: (s: Sim) => (s.entw.built["tiefschacht"] ?? 0) > 0, show: (s: Sim) => s.garten.shows > 0, comet: (s: Sim) => (s.himmel.seen.comet ?? 0) > 0, bank: (s: Sim) => done(s, "bankhaus"), doctor: (s: Sim) => !!s.heiler.doctor,
  workshop: (s: Sim) => done(s, "erfinderhaus"), bushes: (s: Sim) => s.strauch.known(), /** [Country] */ beds: (s: Sim) => s.natur.beds.length > 1, spices: (s: Sim) => s.verbund.drunk > 0, express: (s: Sim) => s.verbund.runs(), /** [Desert] */ desert: (s: Sim) => s.wueste.here(), /** [Far trade] */ camels: (s: Sim) => s.rast.came > 0, /** [Coast] */ shore: (s: Sim) => s.kueste.here(), pearls: (s: Sim) => s.kueste.dives > 0, /** [Mountains] */ rockfall: (s: Sim) => s.gebirge.falls > 0, /** [Plains] */ grassfire: (s: Sim) => s.weite.fires > 0, /** [Deep forest] */ syrup: (s: Sim) => s.tiefwald.all > 0,
  /** the new expansions */ academy: (s: Sim) => done(s, "akademie"), weather: (s: Sim) => done(s, "wetterwarte"), coach: (s: Sim) => done(s, "kutschstation"), alchemy: (s: Sim) => done(s, "alchemie"), studio: (s: Sim) => done(s, "malstube"), engine: (s: Sim) => done(s, "maschinenhaus"),
};
const W = (w: string) => w.split(" ") as Hyp["where"], words = (id: string) => { const [text, short, clause, anlass, test, last] = T.law[id]!; return { text, short, clause, anlass, test, last }; };
const N = (id: string, tier: number, reif: number, requires: string, where: string, mods: Partial<Record<Lever, number>>, x: { when?: Cond; soft?: Partial<Record<GateName, number>> } = {}): TreeHyp => { const { last, ...w } = words(id); return { id, truth: true, tier, reif, requires: requires.split(" "), where: W(where), mods, extra: true, ...x, ...w, unlock: last }; };
const F = (id: string, tier: number, requires: string, where: string, when?: Cond): TreeHyp => { const { last, ...w } = words(id); return { id, truth: false, tier, requires: requires.split(" "), where: W(where), extra: true, ...(when ? { when } : {}), ...w, practice: { intent: last } }; };

export const MORE: TreeHyp[] = [
  // Field, stall and forest
  N("hecke", 2, 220, "brache", "field", { feld: 1.02 }),
  N("eulen", 2, 220, "trockenspeicher", "field home", { verderb: 0.98 }),
  N("weiden", 2, 220, "eichenrinde", "river forest", { sammeln: 1.04 }),
  N("kompost", 3, 320, "mist", "field home", { feld: 1.02 }),
  N("huelsen", 3, 320, "fruchtfolge", "field", { feld: 1.02 }),
  N("harz", 3, 320, "buchenkohle", "forest river", { werkzeug: 0.98 }, { soft: { water: 0.8 } }),
  N("zuchtwahl", 4, 430, "schafpferch", "meadow", { vieh: 1.04 }),
  N("gaerfutter", 4, 430, "kleeweide keller", "meadow field", { vieh: 1.03 }, { soft: { frost: 0.9 } }),
  N("draenage", 5, 620, "tonroehren dreifelder", "field", { feld: 1.02 }, { soft: { disaster: 0.85 } }),
  N("stalllicht", 5, 620, "talglicht zuchtwahl", "home meadow", { vieh: 1.02 }),
  // House and table
  N("sauerteig", 2, 220, "trockenspeicher", "home", { backen: 1.04 }),
  N("federbett", 3, 320, "saatgut", "home", { laune: 0.003 }, { soft: { frost: 0.85 } }),
  N("poekeln", 3, 320, "essig", "home river", { verderb: 0.97 }),
  N("zwieback", 3, 320, "sauerteig", "home", { erkunden: 1.04 }),
  N("oelpresse", 4, 430, "lederriemen fruchtfolge", "field home", { nacht: 0.98 }),
  N("wandschrank", 4, 430, "winkelmass", "home smithy", { fleiss: 1.01 }),
  N("kachelofen", 5, 620, "kamin glasur", "home", { gesund: 0.98 }, { soft: { frost: 0.7 } }),
  N("einkochen", 5, 620, "glasur abkochen", "home", { verderb: 0.97 }),
  // Craft and building
  N("stricken", 3, 320, "trittwebstuhl", "home", { weben: 1.03 }),
  N("fachwerk", 4, 430, "kalkmoertel", "home forest", { bau: 1.03 }),
  N("brandgasse", 4, 430, "kalkmoertel", "home well", {}, { soft: { fire: 0.75 } }),
  N("drehbank", 4, 430, "federkraft toepferscheibe", "smithy home", { werkzeug: 0.98 }),
  N("spinnrad", 4, 430, "trittwebstuhl speichenrad", "home", { weben: 1.05 }),
  N("dachziegel", 5, 620, "ziegelbrand", "home", {}, { soft: { fire: 0.8, storm: 0.85 } }),
  N("stahl", 5, 420, "eisenfluss", "smithy", { werkzeug: 0.97 }),
  N("schraube", 5, 620, "winkelmass eisenfluss", "smithy home", { bau: 1.02 }),
  N("tretkran", 6, 820, "flaschenzug speichenrad", "home hills", { bau: 1.04 }, { soft: { scaffold: 0.75 } }),
  N("strebewerk", 6, 820, "gewoelbe flaschenzug", "home hills", { bau: 1.01 }, { soft: { scaffold: 0.85 } }),
  // Body and healing
  N("zahnpflege", 3, 320, "seife", "home", { gesund: 0.99 }),
  N("weidenrinde", 3, 320, "kraeuterkunde", "river meadow", { gesund: 0.99 }, { soft: { illness: 0.9 } }),
  N("schlaf", 3, 320, "gegenprobe", "home", { lehre: 1.02 }),
  N("quarantaene", 4, 430, "seife", "home well", { gesund: 0.99 }, { soft: { illness: 0.75 } }),
  N("hoerrohr", 5, 400, "schienen papier", "home", { gesund: 0.99 }, { when: "doctor", soft: { quacks: 0.6 } }),
  N("keime", 6, 820, "linsen abkochen", "river home well", { gesund: 0.98 }, { soft: { illness: 0.85, foul: 0.7 } }),
  N("blutkreis", 6, 820, "sauberes_messer linsen", "home", { forschung: 1.02 }),
  // Number, word and sky
  N("landmass", 5, 620, "winkelmass rechenbrett", "hills river", { erkunden: 1.04 }),
  N("perspektive", 5, 620, "winkelmass papier", "home hills", { bau: 1.01 }, { soft: { scaffold: 0.75 } }),
  N("geburtsbuch", 5, 620, "doppelbuch papier", "home", { forschung: 1.02 }),
  N("wahrscheinlichkeit", 6, 820, "ziffern", "home", { handel: 1.02 }, { soft: { coffee: 0.6 } }),
  N("fallgesetz", 6, 820, "gegenprobe hemmrad", "hills home", { forschung: 1.03 }),
  N("pendel", 6, 820, "fallgesetz", "home", { fleiss: 1.01 }),
  // Laws that need something from an existing expansion
  N("kufen", 3, 210, "hufbeschlag", "meadow hills smithy", { karawane: 1.02 }, { when: "rink" }),
  N("mottenkraut", 3, 210, "kraeuterkunde", "home meadow", {}, { when: "dye", soft: { fashion: 0.55 } }),
  N("nuetzlinge", 3, 210, "kompost", "home meadow", {}, { when: "gardens", soft: { garden: 0.6 } }),
  N("hundezucht", 3, 210, "wildwechsel", "meadow forest", { jagd: 1.04 }, { when: "puppies", soft: { wild: 0.85 } }),
  N("eiskeller", 4, 280, "keller", "home hills", { verderb: 0.98 }, { when: "rink" }),
  N("harmonie", 4, 280, "gegenprobe", "home", {}, { when: "band" }),
  N("waid", 4, 280, "beize", "river home", {}, { when: "dye" }),
  N("schneeschichten", 4, 280, "gegenprobe", "hills", {}, { when: "hermit", soft: { mountain: 0.55 } }),
  N("hoehenluft", 4, 280, "kraeuterkunde", "hills", { gesund: 0.99 }, { when: "hut" }),
  N("spuren", 4, 280, "gegenprobe", "home field river", { nacht: 0.98 }, { when: "solved", soft: { riddle: 0.5 } }),
  N("roesten", 4, 280, "backofen", "home", {}, { when: "coffee" }),
  N("korken", 4, 280, "pottasche", "home forest", { handel: 1.01 }, { when: "press", soft: { cellar: 0.6 } }),
  N("brieftauben", 4, 280, "gegenprobe", "home", {}, { when: "post", soft: { mail: 0.55 } }),
  N("heilwasser", 4, 280, "quellfassung kraeuterkunde", "hills river", { gesund: 0.99 }, { when: "spring" }),
  N("fischbrut", 4, 280, "gefaelle", "river", { fisch: 1.05 }, { when: "pond" }),
  N("fundschichten", 4, 280, "gegenprobe", "field meadow hills", {}, { when: "dig" }),
  N("frischkost", 4, 280, "kielschiff kraeuterkunde", "river home", { handel: 1.01 }, { when: "harbour", soft: { sea: 0.8 } }),
  N("notenschrift", 5, 400, "harmonie papier", "home", { laune: 0.002 }, { when: "band" }),
  N("farbkreis", 5, 400, "beize linsen", "home", { laune: 0.003 }, { when: "dye" }),
  N("bestaeubung", 5, 400, "bienenkorb", "meadow field", { feld: 1.02, sammeln: 1.03 }, { when: "gardens" }),
  N("zugfolge", 5, 400, "rechenbrett", "home", { lehre: 1.02 }, { when: "cup" }),
  N("hefe", 5, 400, "hopfen linsen", "home", { backen: 1.03 }, { when: "press", soft: { brew: 0.6 } }),
  N("bewahren", 5, 400, "kalkweiss papier", "home", { lehre: 1.01 }, { when: "museum", soft: { museum: 0.6 } }),
  N("gezeiten", 5, 400, "himmelslauf", "river hills", { fisch: 1.02 }, { when: "harbour", soft: { sea: 0.75 } }),
  N("grubenlampe", 5, 400, "talglicht grubenbau", "hills", {}, { when: "mine", soft: { shaft: 0.65 } }),
  N("erbgang", 6, 530, "saatgut gegenprobe", "field home", { feld: 1.02 }, { when: "show" }),
  N("kometenbahn", 6, 530, "himmelslauf quadrant", "hills home", {}, { when: "comet", soft: { omens: 0.4 } }),
  N("risikokasse", 6, 530, "wechselbrief wahrscheinlichkeit", "home", { handel: 1.01 }, { when: "bank", soft: { ruin: 0.6 } }),
  // Laws that belong to the six new expansions
  N("wolkenkunde", 3, 210, "gegenprobe", "hills meadow", { wachstum: 1.01 }, { when: "weather", soft: { storm: 0.85, weather: 0.7 } }),
  N("meilensteine", 4, 280, "pflaster", "hills field", { weg: 1.01 }, { when: "coach", soft: { coach: 0.75 } }),
  N("destillieren", 4, 280, "sudkessel toepferscheibe", "home", { gesund: 0.99 }, { when: "alchemy" }),
  N("versuchsreihe", 5, 400, "gegenprobe", "home", { forschung: 1.03 }, { when: "academy", soft: { academy: 0.6 } }),
  N("luftdruck", 5, 400, "saugpumpe", "hills home", { wachstum: 1.01 }, { when: "weather", soft: { weather: 0.7 } }),
  N("blattfeder", 5, 400, "federkraft speichenrad", "smithy", { karawane: 1.02 }, { when: "coach", soft: { coach: 0.7 } }),
  N("schwarzpulver", 5, 400, "pottasche buchenkohle", "home smithy", { laune: 0.002 }, { when: "alchemy" }),
  N("oelfarbe", 5, 400, "oelpresse", "home", { laune: 0.002 }, { when: "studio" }),
  N("blitzableiter", 6, 530, "luftdruck eisenfluss", "smithy home", {}, { when: "weather", soft: { fire: 0.75, storm: 0.9 } }),
  N("porzellan", 6, 530, "glasur ziegelbrand", "home river", { handel: 1.03 }, { when: "alchemy" }),
  N("dunkelkammer", 6, 530, "linsen perspektive", "home", { forschung: 1.01 }, { when: "studio" }),
  N("dampfdruck", 6, 420, "saugpumpe stahl", "smithy home", { forschung: 1.02 }, { when: "workshop" }),
  N("fliehkraftregler", 6, 530, "dampfdruck hemmrad", "smithy", { fleiss: 1.02 }, { when: "engine", soft: { steam: 0.5 } }),
  // [Rebuilding] [Earthworks] taking down, moving, digging
  N("spaten", 2, 220, "brache", "field home", { acker: 1.02 }),
  N("abbau", 2, 220, "eichenrinde", "home forest", { bau: 1.02 }, { soft: { wall: 0.8 } }),
  N("lehmdicht", 2, 220, "trockenspeicher", "river home", { verderb: 0.99 }, { soft: { leak: 0.75 } }),
  N("pflockschnur", 3, 320, "spaten kalkmoertel", "field home", { bau: 1.02 }, { soft: { boundary: 0.85 } }),
  N("flechtufer", 3, 320, "spaten fischreuse", "river", { fisch: 1.01 }, { soft: { leak: 0.8 } }),
  N("rollenhebel", 4, 430, "speichenrad abbau", "home hills", { bau: 1.02 }, { soft: { stuck: 0.7 } }),
  N("fangdamm", 4, 430, "lehmdicht flechtufer", "river", { bau: 1.01 }, { soft: { leak: 0.8 } }),
  N("stadtplan", 5, 620, "winkelmass pflockschnur", "home hills", { weg: 1.01 }, { soft: { boundary: 0.75 } }),
  N("stuetzmauer", 5, 620, "gewoelbe spaten", "hills", { bau: 1.02 }, { soft: { wall: 0.8 } }),
  N("dampfbaggern", 6, 530, "dampfdruck stuetzmauer", "smithy hills", { bau: 1.02 }, { when: "engine", soft: { wrongdig: 0.75 } }),
  // Superstitions
  F("katzenmusik", 3, "gegenprobe", "forest home", "band"),
  F("schneckenkreis", 3, "kompost", "home field", "gardens"),
  F("bergbart", 3, "kraeuterkunde", "hills home", "hermit"),
  F("kaffeesatz", 4, "backofen", "home", "coffee"),
  F("spiegelsturm", 4, "pottasche", "home"),
  F("glueckszahl", 5, "rechenbrett", "home well"),
  F("goldkoch", 5, "sudkessel papier", "home smithy", "alchemy"),
  F("seelenbild", 5, "oelpresse papier", "home", "studio"),
  // appended last: the superstition proved wrong most recently is saved by its position
  N("beerenkunde", 2, 200, "quellwasser", "forest meadow", {}, { when: "bushes" }), N("rueckschnitt", 3, 340, "beerenkunde", "meadow home", {}, { when: "bushes", soft: { caterpillars: 0.7 } }),
  N("gegenfeuer", 3, 360, "brache", "meadow field", {}, { when: "grassfire", soft: { grassfire: 0.6 } }), // [Plains]
  N("ahornsaft", 3, 320, "quellwasser", "forest", {}, { when: "syrup" }), // [Deep forest]
  N("mondflut", 3, 380, "quellwasser", "river", {}, { when: "shore", soft: { springtide: 0.6 } }), N("perlmuschel", 3, 340, "quellwasser", "river", {}, { when: "pearls" }), // [Coast]
  N("steinschlag", 3, 360, "eichenrinde", "hills", { weg: 1.01 }, { when: "rockfall", soft: { rockfall: 0.6 } }), // [Mountains]
  N("wuestenglas", 3, 360, "eichenrinde", "hills", { glas: 1.15 }, { when: "desert" }), N("luftspiegel", 3, 340, "quellwasser", "hills", { weg: 1.01 }, { when: "desert", soft: { sandstorm: 0.7 } }), // [Desert]
  N("hoecker", 3, 360, "brache", "field", { karawane: 1.05 }, { when: "camels", soft: { camels: 0.7 } }), // [Far trade]
  N("artenvielfalt", 3, 360, "brache", "meadow forest", { feld: 1.02 }, { when: "beds", soft: { poacher: 0.7 } }), N("gewuerz", 3, 340, "eichenrinde", "home", { verderb: 0.96 }, { when: "spices" }), N("ortszeit", 5, 420, "oelpresse papier", "home hills", { handel: 1.02 }, { when: "express", soft: { stuck_train: 0.7 } }), // [Country]
];
/** what a condition is called in the tree */
export const whenName = (c: Cond): string => T.when[c]!;
