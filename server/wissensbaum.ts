// [Development] The knowledge tree: new true natural laws of this world (tiers 2–6) and new superstitions,
// plus levers, the village council's major projects and the eras. Pure data – the logic lives in
// server/knowledge.ts (observing only once the prerequisites are discovered) and server/entwicklung.ts.
// All words (names, statements, descriptions) are in server/text/wissensbaum.ts.
//
// The six old laws (fieberkraut, brache, blaupilz, eichenrinde, mondsaat, quellwasser) are tier 1.
// A law can only be conjectured once all its `requires` are discovered in the village (sim.discovered).
// A law is in effect as long as a living villager knows it or it stands in the Collegium's book.
import type { Hyp } from "./knowledge.ts";
import { T } from "./text/wissensbaum.ts";
import { MORE, type Cond } from "./gesetze.ts";
import type { GateName } from "../shared/protocol.ts";

/** Dials of the world that knowledge and buildings change (multipliers; `laune` is additive) */
export type Lever =
  | "feld" | "wachstum" | "acker" | "muehle" | "backen" | "holz" | "forst" | "saege" | "weben" | "vieh"
  | "ziegel" | "kalk" | "glas" | "leder" | "verderb" | "gesund" | "kinder" | "geburt" | "werkzeug"
  | "fisch" | "sammeln" | "jagd" | "erkunden" | "lehre" | "forschung" | "handel" | "bau" | "fleiss"
  | "weg" | "nacht" | "laune" | "zuzug" | "karawane";

/** display label of each lever (language of the world) */
export const LEVER_DE: Record<Lever, string> = T.lever;

export interface TreeHyp extends Hyp {
  /** 1 = old laws … 6 */
  tier: number;
  /** ids that must be discovered before anyone can think of this */
  requires: string[];
  /** own mean days until it becomes ripe (default TUNING.reifTage of the tier) */
  reif?: number;
  /** mechanical effect while the law is known */
  mods?: Partial<Record<Lever, number>>;
  /** [Knowledge] needs this in the village, see gesetze.ts; hardships strike less often; not counted for gates and eras */
  when?: Cond; soft?: Partial<Record<GateName, number>>; extra?: true;
  /** what it unlocks (for chronicle / UI) */
  unlock?: string;
}

// helper for compact definitions
const L = (o: Omit<TreeHyp, "truth"> & { truth?: boolean }): TreeHyp => ({ truth: true, ...o });

interface TreeText { text: string; short: string; clause: string; anlass: string; test: string; practice?: string; unlock?: string }
/** the words of one tree entry from the locale table (`coins`: what a practising villager spends) */
const S = (id: string, coins?: number) => {
  const { practice, ...rest } = (T.tree as Record<string, TreeText>)[id]!;
  return { ...rest, ...(practice !== undefined ? { practice: { intent: practice, ...(coins !== undefined ? { coins } : {}) } } : {}) };
};

export const TREE: TreeHyp[] = [

  // ================================================================ tier 2
  L({ id: "fruchtfolge", tier: 2, requires: ["brache"], where: ["field"], mods: { feld: 1.1 }, ...S("fruchtfolge") }),
  L({ id: "aschduenger", tier: 2, requires: ["brache"], where: ["field", "forest"], mods: { feld: 1.06 }, ...S("aschduenger") }),
  L({ id: "gerben", tier: 2, requires: ["eichenrinde"], where: ["forest", "smithy"], mods: {}, ...S("gerben") }),
  L({ id: "trockenspeicher", tier: 2, requires: ["mondsaat"], where: ["home", "field"], mods: { verderb: 0.88 }, ...S("trockenspeicher") }),
  L({ id: "quellfassung", tier: 2, requires: ["quellwasser"], where: ["hills", "well"], mods: { gesund: 0.95 }, ...S("quellfassung") }),
  L({ id: "sudkessel", tier: 2, requires: ["fieberkraut"], where: ["home"], mods: { gesund: 0.95, kinder: 0.92 }, ...S("sudkessel") }),
  L({ id: "fischreuse", tier: 2, requires: ["blaupilz"], where: ["river"], mods: { fisch: 1.4 }, ...S("fischreuse") }),
  L({ id: "wildwechsel", tier: 2, requires: ["quellwasser"], where: ["forest", "hills"], mods: { jagd: 1.3 }, ...S("wildwechsel") }),
  L({ id: "buchenkohle", tier: 2, requires: ["eichenrinde"], where: ["smithy", "forest"], mods: { werkzeug: 0.85 }, ...S("buchenkohle") }),

  // ================================================================ tier 3
  L({ id: "schwerer_pflug", tier: 3, requires: ["fruchtfolge", "buchenkohle"], where: ["field", "smithy"], mods: { acker: 1.3 }, ...S("schwerer_pflug") }),
  L({ id: "wasserrad", tier: 3, requires: ["fischreuse"], where: ["river"], mods: {}, ...S("wasserrad") }),
  L({ id: "lederriemen", tier: 3, requires: ["gerben"], where: ["smithy", "home"], mods: { werkzeug: 0.85, fleiss: 1.03 }, ...S("lederriemen") }),
  L({ id: "seife", tier: 3, requires: ["aschduenger", "sudkessel"], where: ["home"], mods: { gesund: 0.92 }, ...S("seife") }),
  L({ id: "kalkmoertel", tier: 3, requires: ["trockenspeicher"], where: ["hills", "home"], mods: { kalk: 1.2, bau: 1.1 }, ...S("kalkmoertel") }),
  L({ id: "kleeweide", tier: 3, requires: ["fruchtfolge"], where: ["meadow", "field"], mods: { vieh: 1.3 }, ...S("kleeweide") }),
  L({ id: "trittwebstuhl", tier: 3, requires: ["kleeweide"], where: ["home"], mods: { weben: 1.5 }, ...S("trittwebstuhl") }),
  L({ id: "plenterschlag", tier: 3, requires: ["aschduenger"], where: ["forest"], mods: { holz: 1.3, forst: 1.15 }, ...S("plenterschlag") }),
  L({ id: "kraeuterkunde", tier: 3, requires: ["fieberkraut", "blaupilz"], where: ["forest", "meadow"], mods: { gesund: 0.95 }, ...S("kraeuterkunde") }),
  L({ id: "raeuchern", tier: 3, requires: ["fischreuse"], where: ["river", "home"], mods: { verderb: 0.85 }, ...S("raeuchern") }),

  // ================================================================ tier 4
  L({ id: "gewoelbe", tier: 4, requires: ["kalkmoertel"], where: ["hills", "river"], mods: { bau: 1.1 }, ...S("gewoelbe") }),
  L({ id: "tonroehren", tier: 4, requires: ["kalkmoertel", "quellfassung"], where: ["hills", "well"], mods: { gesund: 0.96 }, ...S("tonroehren") }),
  L({ id: "ziegelbrand", tier: 4, requires: ["kalkmoertel"], where: ["home", "river"], mods: { ziegel: 1.4 }, ...S("ziegelbrand") }),
  L({ id: "pottasche", tier: 4, requires: ["seife", "ziegelbrand"], where: ["forest", "home"], mods: { glas: 1.5 }, ...S("pottasche") }),
  L({ id: "hebamme", tier: 4, requires: ["seife"], where: ["home"], mods: { kinder: 0.78, geburt: 1.1 }, ...S("hebamme") }),
  L({ id: "saegemuehle", tier: 4, requires: ["wasserrad"], where: ["river", "forest"], mods: { saege: 1.6 }, ...S("saegemuehle") }),
  L({ id: "talglicht", tier: 4, requires: ["seife"], where: ["home"], mods: { laune: 0.01 }, ...S("talglicht") }),
  L({ id: "dreifelder", tier: 4, requires: ["fruchtfolge", "schwerer_pflug"], where: ["field"], mods: { feld: 1.12, wachstum: 1.05 }, ...S("dreifelder") }),
  L({ id: "sense", tier: 4, requires: ["schwerer_pflug"], where: ["field", "meadow"], mods: { acker: 1.12 }, ...S("sense") }),
  L({ id: "bienenkorb", tier: 4, requires: ["kleeweide"], where: ["meadow"], mods: { feld: 1.04, laune: 0.01 }, ...S("bienenkorb") }),

  // ================================================================ tier 5
  L({ id: "papier", tier: 5, reif: 450, requires: ["saegemuehle", "trittwebstuhl"], where: ["river", "home"], mods: { lehre: 1.2 }, ...S("papier") }),
  L({ id: "galltinte", tier: 5, requires: ["papier", "gerben"], where: ["forest", "home"], mods: { forschung: 1.2 }, ...S("galltinte") }),
  L({ id: "rechenbrett", tier: 5, requires: ["papier"], where: ["home", "well"], mods: { verderb: 0.92, handel: 1.1 }, ...S("rechenbrett") }),
  L({ id: "nordstein", tier: 5, requires: ["buchenkohle", "papier"], where: ["hills", "smithy"], mods: { erkunden: 1.5, karawane: 1.2 }, ...S("nordstein") }),
  L({ id: "linsen", tier: 5, requires: ["pottasche", "papier"], where: ["home"], mods: { forschung: 1.15, lehre: 1.1 }, ...S("linsen") }),
  L({ id: "flaschenzug", tier: 5, requires: ["gewoelbe"], where: ["hills", "home"], mods: { bau: 1.3 }, ...S("flaschenzug") }),
  L({ id: "wundpflege", tier: 5, requires: ["hebamme", "kraeuterkunde"], where: ["home", "forest"], mods: { gesund: 0.9 }, ...S("wundpflege") }),

  // ================================================================ tier 6
  L({ id: "lettern", tier: 6, reif: 300, requires: ["papier"], where: ["smithy", "home"], mods: { lehre: 1.4, forschung: 1.1 }, ...S("lettern") }),
  L({ id: "hemmrad", tier: 6, requires: ["flaschenzug", "nordstein"], where: ["home", "smithy"], mods: { fleiss: 1.06 }, ...S("hemmrad") }),
  L({ id: "windrad", tier: 6, requires: ["flaschenzug", "wasserrad"], where: ["hills"], mods: { muehle: 1.25 }, ...S("windrad") }),
  L({ id: "rieselwiesen", tier: 6, requires: ["tonroehren", "dreifelder"], where: ["field", "meadow"], mods: { feld: 1.1, wachstum: 1.06 }, ...S("rieselwiesen") }),

  // ================================================================ historical additions (tiers 2–6)
  // Tier 2 — early farming & household craft
  L({ id: "egge", tier: 2, requires: ["brache"], where: ["field"], mods: { acker: 1.06, feld: 1.02 }, ...S("egge") }),
  L({ id: "saatgut", tier: 2, requires: ["mondsaat"], where: ["field", "home"], mods: { feld: 1.04 }, ...S("saatgut") }),
  L({ id: "mist", tier: 2, requires: ["brache"], where: ["field", "meadow"], mods: { feld: 1.05 }, ...S("mist") }),
  // Tier 3 — sanitation, preservation, fishing, horses, storage
  L({ id: "abtritt", tier: 3, requires: ["quellfassung"], where: ["well", "home"], mods: { gesund: 0.97, kinder: 0.96 }, ...S("abtritt") }),
  L({ id: "essig", tier: 3, requires: ["sudkessel"], where: ["home"], mods: { verderb: 0.87 }, ...S("essig") }),
  L({ id: "netz", tier: 3, requires: ["fischreuse"], where: ["river"], mods: { fisch: 1.2 }, ...S("netz") }),
  L({ id: "hufbeschlag", tier: 3, requires: ["buchenkohle"], where: ["smithy", "home"], mods: { weg: 1.05, karawane: 1.05 }, ...S("hufbeschlag") }),
  L({ id: "keller", tier: 3, requires: ["trockenspeicher"], where: ["home", "hills"], mods: { verderb: 0.92 }, ...S("keller") }),
  // Tier 4 — marling, draft horses, folding, fulling, whitewash, ovens, masonry
  L({ id: "marla", tier: 4, requires: ["aschduenger", "kalkmoertel"], where: ["hills", "field"], mods: { feld: 1.06 }, ...S("marla") }),
  L({ id: "kummet", tier: 4, requires: ["lederriemen", "schwerer_pflug"], where: ["field", "smithy"], mods: { acker: 1.07 }, ...S("kummet") }),
  L({ id: "schafpferch", tier: 4, requires: ["kleeweide"], where: ["meadow", "field"], mods: { vieh: 1.08, feld: 1.03 }, ...S("schafpferch") }),
  L({ id: "walkmuehle", tier: 4, requires: ["wasserrad", "trittwebstuhl"], where: ["river", "home"], mods: { weben: 1.25 }, ...S("walkmuehle") }),
  L({ id: "kalkweiss", tier: 4, requires: ["kalkmoertel"], where: ["home"], mods: { gesund: 0.97, kinder: 0.96 }, ...S("kalkweiss") }),
  L({ id: "backofen", tier: 4, requires: ["kalkmoertel"], where: ["home"], mods: { backen: 1.12 }, ...S("backofen") }),
  L({ id: "winkelmass", tier: 4, requires: ["kalkmoertel"], where: ["home"], mods: { bau: 1.07 }, ...S("winkelmass") }),
  // Tier 5 — four-course farming, seed drill, written figures, hydraulic lime, blast furnace, night watch
  L({ id: "vierfelder", tier: 5, requires: ["dreifelder", "kleeweide"], where: ["field"], mods: { feld: 1.08, vieh: 1.05 }, ...S("vierfelder") }),
  L({ id: "saatdrill", tier: 5, requires: ["schwerer_pflug", "sense"], where: ["field", "smithy"], mods: { wachstum: 1.05, feld: 1.04 }, ...S("saatdrill") }),
  L({ id: "ziffern", tier: 5, requires: ["rechenbrett", "papier"], where: ["home"], mods: { lehre: 1.06, handel: 1.08, forschung: 1.05 }, ...S("ziffern") }),
  L({ id: "hydraulischer_kalk", tier: 5, requires: ["kalkmoertel", "ziegelbrand"], where: ["river", "home"], mods: { bau: 1.1 }, ...S("hydraulischer_kalk") }),
  L({ id: "eisenfluss", tier: 5, requires: ["wasserrad", "ziegelbrand", "buchenkohle"], where: ["smithy", "river"], mods: { werkzeug: 0.9, bau: 1.05 }, ...S("eisenfluss") }),
  L({ id: "nachtwache", tier: 5, requires: ["talglicht"], where: ["home"], mods: { nacht: 0.85 }, ...S("nachtwache") }),
  // Tier 6 — telescope, latitude, inoculation, bills of exchange
  L({ id: "fernrohr", tier: 6, requires: ["linsen"], where: ["hills", "home"], mods: { erkunden: 1.25, forschung: 1.1 }, ...S("fernrohr") }),
  L({ id: "quadrant", tier: 6, requires: ["nordstein", "rechenbrett"], where: ["hills", "river"], mods: { erkunden: 1.2, karawane: 1.06 }, ...S("quadrant") }),
  L({ id: "impfung", tier: 6, requires: ["wundpflege", "hebamme"], where: ["home"], mods: { gesund: 0.94, kinder: 0.9 }, ...S("impfung") }),
  L({ id: "wechselbrief", tier: 6, requires: ["papier", "galltinte", "rechenbrett"], where: ["home"], mods: { handel: 1.08, karawane: 1.06 }, ...S("wechselbrief") }),

  // ================================================================ new superstitions (also tiered)
  { id: "aderlass", truth: false, tier: 3, requires: ["kraeuterkunde"], where: ["home"], ...S("aderlass", 1) },
  { id: "neumondpflug", truth: false, tier: 3, requires: ["schwerer_pflug"], where: ["smithy", "field"], ...S("neumondpflug") },
  { id: "muehlopfer", truth: false, tier: 3, requires: ["wasserrad"], where: ["river"], ...S("muehlopfer") },
  { id: "lederfluch", truth: false, tier: 3, requires: ["gerben"], where: ["forest"], ...S("lederfluch") },
  { id: "blauglas", truth: false, tier: 4, requires: ["pottasche"], where: ["home"], ...S("blauglas", 1) },
  { id: "namenspapier", truth: false, tier: 5, requires: ["papier"], where: ["home"], ...S("namenspapier") },
  { id: "kerzentod", truth: false, tier: 4, requires: ["talglicht"], where: ["home"], ...S("kerzentod") },
  { id: "wacholderrauch", truth: false, tier: 3, requires: ["raeuchern"], where: ["home", "forest"], ...S("wacholderrauch") },

  // ================================================================ roads & household (appended last: saves refer to laws by position)
  L({ id: "wegebau", tier: 2, reif: 140, requires: ["quellwasser"], where: ["hills", "field", "meadow"], mods: {}, ...S("wegebau") }),
  L({ id: "pfropfen", tier: 2, requires: ["mondsaat"], where: ["forest", "meadow"], mods: { sammeln: 1.3 }, ...S("pfropfen") }),
  L({ id: "fettgerbung", tier: 3, requires: ["gerben"], where: ["home", "smithy"], mods: { leder: 1.35 }, ...S("fettgerbung") }),
  L({ id: "labkaese", tier: 3, requires: ["trockenspeicher"], where: ["home", "meadow"], mods: { vieh: 1.1, verderb: 0.94 }, ...S("labkaese") }),
  L({ id: "hopfen", tier: 3, requires: ["sudkessel"], where: ["home", "forest"], mods: { verderb: 0.95, laune: 0.01 }, ...S("hopfen") }),
  L({ id: "pflaster", tier: 3, requires: ["wegebau"], where: ["well", "hills", "river"], mods: {}, ...S("pflaster") }),
  L({ id: "kamin", tier: 4, requires: ["kalkmoertel"], where: ["home"], mods: { gesund: 0.96, kinder: 0.94 }, ...S("kamin") }),
  L({ id: "speichenrad", tier: 4, requires: ["lederriemen"], where: ["smithy", "home"], mods: { weg: 1.04, karawane: 1.08 }, ...S("speichenrad") }),
  L({ id: "saegegrube", tier: 2, reif: 200, requires: ["eichenrinde"], where: ["forest", "smithy"], mods: {}, ...S("saegegrube") }),
  L({ id: "aufforsten", tier: 2, reif: 140, requires: ["aschduenger"], where: ["forest", "meadow"], mods: {}, ...S("aufforsten") }),
  L({ id: "gattersaege", tier: 5, requires: ["saegemuehle", "eisenfluss"], where: ["river", "smithy"], mods: {}, ...S("gattersaege") }),
  L({ id: "forstordnung", tier: 5, requires: ["plenterschlag", "aufforsten", "papier"], where: ["forest", "home"], mods: { forst: 1.3, holz: 1.1 }, ...S("forstordnung") }),
  { id: "kreuzweg", truth: false, tier: 2, requires: ["wegebau"], where: ["field", "meadow", "hills"], ...S("kreuzweg", 1) },
  // ================================================================ river & crafts (appended last)
  L({ id: "bootsbau", tier: 2, reif: 150, requires: ["eichenrinde"], where: ["river", "forest"], mods: {}, ...S("bootsbau") }), // [River]
  L({ id: "floesserei", tier: 3, requires: ["bootsbau"], where: ["river", "forest"], mods: {}, ...S("floesserei") }),
  L({ id: "toepferscheibe", tier: 3, requires: ["trockenspeicher"], where: ["river", "home"], mods: {}, ...S("toepferscheibe") }), // [Craft]
  L({ id: "glasur", tier: 4, requires: ["toepferscheibe", "kalkmoertel"], where: ["home", "smithy"], mods: { verderb: 0.95, handel: 1.04 }, ...S("glasur") }),
  // ================================================================ water & table (appended last)
  L({ id: "rinnen", tier: 3, requires: ["abtritt"], where: ["home", "river"], mods: {}, ...S("rinnen") }), // [Water]
  L({ id: "abkochen", tier: 4, requires: ["quellwasser"], where: ["home", "river"], mods: { gesund: 0.96 }, ...S("abkochen") }),
  // ================================================================ ships, shafts and letters (appended last)
  L({ id: "kielschiff", tier: 3, reif: 180, requires: ["bootsbau"], where: ["river", "forest"], mods: { fisch: 1.1, handel: 1.02 }, ...S("kielschiff") }), // [Harbour]
  L({ id: "grubenbau", tier: 3, reif: 240, requires: ["saegegrube"], where: ["hills", "forest"], mods: {}, ...S("grubenbau") }), // [Deep mine]
  L({ id: "saugpumpe", tier: 4, reif: 260, requires: ["grubenbau", "lederriemen"], where: ["hills", "smithy"], mods: {}, ...S("saugpumpe") }),
  L({ id: "doppelbuch", tier: 4, reif: 420, requires: ["gerben"], where: ["home", "well"], mods: { handel: 1.05 }, ...S("doppelbuch") }), // [Lending]
  // ================================================================ strangers, rivals and night (appended last)
  L({ id: "gegenprobe", tier: 3, reif: 280, requires: ["trockenspeicher"], where: ["home", "well"], mods: { forschung: 1.06 }, ...S("gegenprobe") }), // [School of thought]
  L({ id: "schienen", tier: 3, reif: 200, requires: ["sudkessel"], where: ["home", "forest"], mods: { gesund: 0.98 }, ...S("schienen") }), // [Medicine]
  L({ id: "sauberes_messer", tier: 4, reif: 320, requires: ["schienen"], where: ["home", "smithy"], mods: { gesund: 0.98 }, ...S("sauberes_messer") }),
  // ================================================================ beasts, ruins and water (appended last)
  L({ id: "federkraft", tier: 3, reif: 240, requires: ["buchenkohle"], where: ["smithy", "home"], mods: { werkzeug: 0.97 }, ...S("federkraft") }), // [Inventors]
  L({ id: "gefaelle", tier: 3, reif: 220, requires: ["quellfassung"], where: ["river", "hills"], mods: {}, ...S("gefaelle") }), // [Water works]
  L({ id: "schleusentor", tier: 4, reif: 420, requires: ["gefaelle"], where: ["river", "well"], mods: { karawane: 1.03 }, ...S("schleusentor") }),
  // ================================================================ cellars, post and sky (appended last)
  L({ id: "rebschnitt", tier: 3, reif: 240, requires: ["pfropfen"], where: ["hills", "field"], mods: { sammeln: 1.03 }, ...S("rebschnitt") }), // [Cellars]
  L({ id: "himmelslauf", tier: 4, reif: 420, requires: ["gegenprobe"], where: ["hills", "meadow"], mods: { forschung: 1.05 }, ...S("himmelslauf") }), // [Sky]
  // [Fashion] [Gardens]
  L({ id: "beize", tier: 3, reif: 220, requires: ["gerben", "sudkessel"], where: ["home", "river"], mods: { handel: 1.02 }, ...S("beize") }),
  L({ id: "glaswaerme", tier: 4, reif: 340, requires: ["pottasche"], where: ["home", "field"], mods: { wachstum: 1.02 }, ...S("glaswaerme") }),
  ...MORE, // [Knowledge] 90 more: server/gesetze.ts
];

/** tier of the six old laws (and anything without a tier) */
export const TIER_OF = (h: { tier?: number }) => h.tier ?? 1;

// ---------------------------------------------------------------- eras
export interface Era { n: number; name: string; laws: number; key?: string[]; desc: string }
/** an era is reached once the village has discovered `laws` true laws AND all `key` laws (town: also the town charter) */
export const ERAS: Era[] = ([
  { n: 1, laws: 0 },
  { n: 2, laws: 11, key: ["fruchtfolge"] },
  { n: 3, laws: 17, key: ["wasserrad", "kalkmoertel"] },
  { n: 4, laws: 25, key: ["gewoelbe"] },
  { n: 5, laws: 32, key: ["papier"] },
  { n: 6, laws: 36, key: ["papier"] },
  { n: 7, laws: 44, key: ["dampfdruck"] }, // [Steam] the older laws alone count here too
] as Omit<Era, "name" | "desc">[]).map((e) => ({ ...e, ...(T.eras as Record<number, { name: string; desc: string }>)[e.n]! }));

// ---------------------------------------------------------------- major projects of the village council
export interface ProjectDef {
  id: string; name: string; the: string; what: string;
  /** coins from the common treasury + materials from the store */
  taler: number; mat: Record<string, number>;
  /** worker-minutes */
  work: number;
  needs?: string[]; pop?: number; era?: number; stadt?: boolean; after?: string[];
  /** building placed for it (kind, size, near what) */
  bld?: { kind: string; w: number; h: number; near: "brine" | "plaza" | "sea" | "river" | "stream" | "school" | "mill" | "edge" | "hills" | "forest" | "spring" | "peak" | "well" };
  /** improves the building of another project instead of placing one: [project id or "church", stage] */
  improves?: [string, 2 | 3];
  mods?: Partial<Record<Lever, number>>;
  benefit: string;
  /** repeatable (new fields) */
  repeat?: number;
}

const PROJECT_DATA: Omit<ProjectDef, "name" | "the" | "what" | "benefit">[] = [
  { id: "felder", taler: 220, mat: { werkzeug: 2 }, work: 9000, repeat: 4 },
  { id: "schulhaus", taler: 400, mat: { bretter: 60, stein: 40, naegel: 80 }, work: 14000, pop: 90, bld: { kind: "schulhaus", w: 2, h: 2, near: "school" }, mods: { lehre: 1.6 } },
  { id: "kornhaus", taler: 450, mat: { bretter: 80, stein: 60, naegel: 60 }, work: 16000, needs: ["trockenspeicher"], bld: { kind: "kornhaus", w: 2, h: 2, near: "mill" }, mods: { verderb: 0.7 } },
  { id: "gerberei", taler: 260, mat: { bretter: 40, stein: 20 }, work: 9000, needs: ["gerben"], bld: { kind: "gerberei", w: 2, h: 2, near: "river" } },
  { id: "wassermuehle", taler: 700, mat: { bretter: 100, stein: 80, eisen: 6, naegel: 120 }, work: 22000, needs: ["wasserrad"], bld: { kind: "wassermuehle", w: 2, h: 2, near: "river" }, mods: { muehle: 1.8, saege: 1.25 } },
  // [Forest] sawmill and forester in stages (server/forst.ts)
  { id: "saegewerk", taler: 240, mat: { bretter: 20, stein: 20, eisen: 2, naegel: 40 }, work: 8000, needs: ["saegegrube"], bld: { kind: "saegewerk", w: 2, h: 2, near: "river" }, mods: { saege: 1.3 } },
  { id: "wassersaege", taler: 420, mat: { bretter: 60, stein: 40, eisen: 4, naegel: 80 }, work: 13000, needs: ["saegemuehle"], after: ["saegewerk"], improves: ["saegewerk", 2], mods: { saege: 1.35 } },
  { id: "gattersaege", taler: 650, mat: { bretter: 60, eisen: 12, naegel: 120 }, work: 16000, needs: ["gattersaege"], after: ["wassersaege"], improves: ["saegewerk", 3], mods: { saege: 1.4, handel: 1.03 } },
  { id: "forsthaus", taler: 200, mat: { bretter: 40, stein: 15, naegel: 40 }, work: 7000, needs: ["aufforsten"], bld: { kind: "forsthaus", w: 2, h: 2, near: "forest" }, mods: {} },
  { id: "baumschule", taler: 220, mat: { bretter: 30, werkzeug: 2 }, work: 8000, needs: ["fruchtfolge", "saatgut"], after: ["forsthaus"], improves: ["forsthaus", 2], mods: { forst: 1.5 } },
  // [Church] the village church grows with the village (stages of Building.ausbau)
  { id: "kirche2", taler: 480, mat: { stein: 140, bretter: 60, kalk: 20, naegel: 80 }, work: 18000, pop: 80, needs: ["kalkmoertel"], improves: ["church", 2], mods: { laune: 0.01 } },
  { id: "kirche3", taler: 1100, mat: { stein: 220, ziegel: 160, kalk: 60, glas: 24 }, work: 38000, pop: 140, needs: ["gewoelbe"], after: ["kirche2"], improves: ["church", 3], mods: { laune: 0.015, zuzug: 1.1 } },
  { id: "schotterwege", taler: 260, mat: { stein: 60, sand: 40 }, work: 10000, needs: ["wegebau"], mods: { weg: 1.08 } },
  { id: "steinwege", taler: 500, mat: { stein: 160, kalk: 20 }, work: 18000, needs: ["pflaster", "kalkmoertel"], after: ["schotterwege"], mods: { weg: 1.2, karawane: 1.1, laune: 0.01 } },
  { id: "badehaus", taler: 380, mat: { bretter: 50, stein: 40, ziegel: 30 }, work: 12000, needs: ["seife"], bld: { kind: "badehaus", w: 2, h: 2, near: "river" }, mods: { gesund: 0.9, laune: 0.015 } },
  { id: "laternen", taler: 300, mat: { eisen: 4, glas: 12, bretter: 20 }, work: 8000, needs: ["talglicht"], mods: { nacht: 0.6, laune: 0.01 } },
  { id: "wasserleitung", taler: 600, mat: { ziegel: 120, kalk: 40, stein: 40 }, work: 20000, needs: ["tonroehren"], mods: { gesund: 0.88, kinder: 0.9 } },
  { id: "steinbruecke", taler: 800, mat: { stein: 200, kalk: 50 }, work: 26000, needs: ["gewoelbe"], after: ["steinwege"], mods: { karawane: 1.5, handel: 1.1 } },
  { id: "buecherei", taler: 500, mat: { bretter: 60, stein: 40, glas: 10 }, work: 14000, needs: ["papier"], bld: { kind: "buecherei", w: 2, h: 2, near: "school" }, mods: { lehre: 1.25, forschung: 1.4 } },
  { id: "spital", taler: 600, mat: { ziegel: 80, kalk: 30, bretter: 50 }, work: 18000, needs: ["wundpflege"], bld: { kind: "spital", w: 2, h: 2, near: "plaza" }, mods: { gesund: 0.85 } },
  // [River] landing stage, rope ferry and barge (server/fluss.ts)
  { id: "anleger", taler: 160, mat: { bretter: 40, holz: 30, naegel: 60 }, work: 7000, pop: 50, needs: ["bootsbau"], bld: { kind: "anleger", w: 2, h: 2, near: "stream" }, mods: {} },
  { id: "faehre", taler: 110, mat: { bretter: 30, naegel: 40 }, work: 4500, pop: 60, needs: ["bootsbau"], after: ["anleger"], mods: {} },
  { id: "kahn", taler: 260, mat: { bretter: 80, eisen: 3, naegel: 120 }, work: 9000, pop: 75, needs: ["bootsbau"], after: ["anleger"], mods: { handel: 1.03 } },
  // [Craft] orchard and pottery (server/obst.ts, server/meister.ts)
  { id: "obstgarten", taler: 140, mat: { bretter: 20, werkzeug: 1 }, work: 6000, pop: 55, bld: { kind: "obstgarten", w: 4, h: 3, near: "edge" }, mods: { laune: 0.005 } },
  { id: "toepferei", taler: 240, mat: { bretter: 30, stein: 40, lehm: 20 }, work: 9000, pop: 60, needs: ["toepferscheibe"], bld: { kind: "toepferei", w: 2, h: 2, near: "stream" }, mods: {} },
  // [Water] latrines, washhouse, drains (server/wasser.ts)
  { id: "latrinen", taler: 90, mat: { bretter: 30, naegel: 40 }, work: 4500, pop: 55, needs: ["abtritt"], mods: { gesund: 0.97 } },
  { id: "waschhaus", taler: 170, mat: { bretter: 30, stein: 40 }, work: 7000, pop: 60, needs: ["seife"], bld: { kind: "waschhaus", w: 2, h: 2, near: "stream" }, mods: { laune: 0.004 } },
  { id: "abfluss", taler: 320, mat: { stein: 90, kalk: 10 }, work: 13000, pop: 80, needs: ["rinnen", "kalkmoertel"], after: ["latrinen"], mods: { gesund: 0.95 } },
  // [Table] brewery and inn kitchen (server/kueche.ts)
  { id: "brauhaus", taler: 260, mat: { bretter: 40, stein: 40, eisen: 2 }, work: 10000, pop: 65, needs: ["hopfen"], bld: { kind: "brauhaus", w: 2, h: 2, near: "plaza" }, mods: { handel: 1.02 } },
  { id: "wirtskueche", taler: 180, mat: { stein: 40, bretter: 20, eisen: 1 }, work: 7000, pop: 60, needs: ["kamin"], mods: { laune: 0.005 } },
  // [Harbour] only on the coast (server/hafen.ts)
  { id: "hafen", taler: 420, mat: { bretter: 120, stein: 60, naegel: 140 }, work: 15000, pop: 70, needs: ["kielschiff"], bld: { kind: "hafen", w: 3, h: 2, near: "sea" }, mods: { handel: 1.05 } },
  { id: "leuchtturm", taler: 300, mat: { stein: 140, kalk: 20, glas: 6 }, work: 14000, after: ["hafen"], bld: { kind: "leuchtturm", w: 2, h: 2, near: "sea" }, mods: {} },
  // [Deep mine] under the ore pit (server/schacht.ts sets the stage of the pit house)
  { id: "tiefschacht", taler: 380, mat: { bretter: 90, naegel: 60, eisen: 4 }, work: 14000, pop: 75, needs: ["grubenbau"], mods: {} },
  { id: "pumpwerk", taler: 320, mat: { bretter: 60, eisen: 6, leder: 4 }, work: 11000, needs: ["saugpumpe"], after: ["tiefschacht"], mods: {} },
  // [Printing] (server/druck.ts)
  { id: "druckerei", taler: 360, mat: { bretter: 30, stein: 30, eisen: 5 }, work: 11000, pop: 100, needs: ["lettern"], bld: { kind: "druckerei", w: 2, h: 2, near: "school" }, mods: { lehre: 1.05 } },
  // [Great works] the largest building of all (server/grosswerk.ts)
  { id: "dom", taler: 1200, mat: { stein: 380, kalk: 90, ziegel: 160, glas: 30, bretter: 100 }, work: 70000, pop: 130, needs: ["gewoelbe"], after: ["kirche2"], bld: { kind: "dom", w: 4, h: 4, near: "plaza" }, mods: { laune: 0.02, zuzug: 1.15, karawane: 1.1 } },
  // [School of thought] (server/denker.ts)
  { id: "hochschule", taler: 560, mat: { stein: 90, bretter: 70, glas: 8 }, work: 17000, pop: 110, needs: ["gegenprobe"], after: ["schulhaus"], bld: { kind: "hochschule", w: 3, h: 2, near: "school" }, mods: { lehre: 1.1, forschung: 1.2 } },
  // [Medicine] (server/heiler.ts)
  { id: "kraeutergarten", taler: 120, mat: { bretter: 20, stein: 10 }, work: 5000, pop: 55, needs: ["sudkessel"], bld: { kind: "kraeutergarten", w: 2, h: 2, near: "plaza" }, mods: { gesund: 0.96 } },
  // [Inventors] (server/erfinder.ts)
  { id: "erfinderhaus", taler: 260, mat: { bretter: 50, stein: 30, eisen: 3, naegel: 60 }, work: 9000, pop: 80, needs: ["federkraft"], bld: { kind: "erfinderhaus", w: 2, h: 2, near: "school" }, mods: { forschung: 1.05 } },
  // [Water works] (server/wasserbau.ts)
  { id: "fischteich", taler: 130, mat: { bretter: 20, stein: 20 }, work: 6500, pop: 70, needs: ["gefaelle"], bld: { kind: "fischteich", w: 3, h: 2, near: "stream" }, mods: { fisch: 1.05 } },
  { id: "kanal", taler: 420, mat: { bretter: 90, stein: 80, naegel: 60 }, work: 24000, pop: 100, needs: ["gefaelle"], mods: {} },
  { id: "muehlteich", taler: 180, mat: { bretter: 30, stein: 40 }, work: 8000, pop: 100, needs: ["gefaelle"], after: ["wassermuehle"], bld: { kind: "muehlteich", w: 3, h: 2, near: "mill" }, mods: { muehle: 1.2 } },
  { id: "schleuse", taler: 380, mat: { stein: 110, bretter: 60, eisen: 5, kalk: 10 }, work: 15000, pop: 120, needs: ["schleusentor"], after: ["kanal"], mods: { karawane: 1.12, handel: 1.04 } },
  // [Cellars] [Post] [Museum] [Hot springs] (server/keller.ts, post.ts, museum.ts, therme.ts)
  { id: "kelterei", taler: 260, mat: { bretter: 60, stein: 50, naegel: 40 }, work: 10000, pop: 65, after: ["obstgarten"], bld: { kind: "kelterei", w: 2, h: 2, near: "edge" }, mods: { laune: 0.004 } },
  { id: "weinberg", taler: 160, mat: { bretter: 40, werkzeug: 2 }, work: 7000, pop: 80, needs: ["rebschnitt"], after: ["kelterei"], bld: { kind: "weinberg", w: 4, h: 3, near: "hills" }, mods: { laune: 0.004 } },
  { id: "posthaus", taler: 240, mat: { bretter: 60, stein: 30, naegel: 50 }, work: 9000, pop: 70, bld: { kind: "posthaus", w: 2, h: 2, near: "plaza" }, mods: { handel: 1.03 } },
  { id: "museum", taler: 480, mat: { stein: 80, ziegel: 60, bretter: 40, glas: 14 }, work: 15000, pop: 95, bld: { kind: "museum", w: 2, h: 2, near: "school" }, mods: {} },
  { id: "therme", taler: 420, mat: { stein: 90, ziegel: 50, bretter: 40, kalk: 10 }, work: 14000, pop: 85, needs: ["quellfassung"], bld: { kind: "therme", w: 3, h: 2, near: "spring" }, mods: {} },
  // [Band] [Fashion] [Gardens] [Hermit] [Coffee] (server/musik.ts, mode.ts, garten.ts, eremit.ts, kaffee.ts)
  { id: "musikpavillon", taler: 150, mat: { bretter: 50, naegel: 40 }, work: 6000, pop: 60, bld: { kind: "musikpavillon", w: 2, h: 2, near: "plaza" }, mods: { laune: 0.004 } },
  { id: "faerberei", taler: 240, mat: { bretter: 50, stein: 40, ziegel: 20 }, work: 9000, pop: 70, needs: ["beize"], bld: { kind: "faerberei", w: 2, h: 2, near: "river" }, mods: {} },
  { id: "glashaus", taler: 320, mat: { glas: 30, eisen: 5, bretter: 20 }, work: 9000, pop: 90, needs: ["glaswaerme"], bld: { kind: "glashaus", w: 2, h: 2, near: "edge" }, mods: { sammeln: 1.03 } },
  { id: "berghuette", taler: 200, mat: { bretter: 60, stein: 50, naegel: 40 }, work: 9000, pop: 75, bld: { kind: "berghuette", w: 2, h: 2, near: "peak" }, mods: {} },
  { id: "kaffeehaus", taler: 340, mat: { ziegel: 50, bretter: 50, glas: 10 }, work: 11000, pop: 100, bld: { kind: "kaffeehaus", w: 2, h: 2, near: "plaza" }, mods: {} },
  // [Academy] [Weather house] [Coach] [Alchemy] [Studio] [Steam] (server/akademie.ts, wetterwarte.ts, kutsche.ts, alchemie.ts, maler.ts, maschine.ts)
  { id: "akademie", taler: 520, mat: { stein: 90, ziegel: 60, bretter: 50, glas: 12 }, work: 16000, pop: 90, after: ["schulhaus"], bld: { kind: "akademie", w: 3, h: 2, near: "school" }, mods: {} },
  { id: "wetterwarte", taler: 180, mat: { bretter: 60, stein: 20, glas: 6 }, work: 7000, pop: 65, needs: ["gegenprobe"], bld: { kind: "wetterwarte", w: 1, h: 1, near: "hills" }, mods: {} },
  { id: "kutschstation", taler: 360, mat: { bretter: 90, ziegel: 30, eisen: 6, naegel: 60 }, work: 12000, pop: 85, needs: ["speichenrad"], bld: { kind: "kutschstation", w: 3, h: 2, near: "edge" }, mods: {} },
  { id: "alchemie", taler: 300, mat: { ziegel: 60, stein: 40, glas: 14 }, work: 10000, pop: 80, needs: ["toepferscheibe"], bld: { kind: "alchemie", w: 2, h: 2, near: "edge" }, mods: {} },
  { id: "malstube", taler: 240, mat: { bretter: 50, ziegel: 30, glas: 12 }, work: 9000, pop: 75, bld: { kind: "malstube", w: 2, h: 2, near: "plaza" }, mods: {} },
  { id: "maschinenhaus", taler: 760, mat: { ziegel: 140, stein: 60, eisen: 18, bretter: 40, naegel: 60 }, work: 24000, pop: 120, needs: ["dampfdruck"], bld: { kind: "maschinenhaus", w: 3, h: 2, near: "mill" }, mods: {} },
  // [Fire crew] [Working animals] [Railway] [Gas light] [Theatre] (server/feuerwehr.ts, falken.ts, eisenbahn.ts, gaslicht.ts, theater.ts)
  { id: "spritzenhaus", taler: 170, mat: { bretter: 50, ziegel: 30, naegel: 30 }, work: 7000, pop: 60, bld: { kind: "spritzenhaus", w: 2, h: 2, near: "well" }, mods: {} },
  { id: "taubenhaus", taler: 110, mat: { bretter: 45, naegel: 25 }, work: 4500, pop: 55, bld: { kind: "taubenhaus", w: 1, h: 1, near: "edge" }, mods: {} },
  { id: "bahnhof", taler: 900, mat: { ziegel: 110, bretter: 110, eisen: 24, glas: 10 }, work: 26000, pop: 150, after: ["maschinenhaus"], bld: { kind: "bahnhof", w: 3, h: 2, near: "edge" }, mods: {} },
  { id: "gaswerk", taler: 680, mat: { ziegel: 120, eisen: 20, stein: 40 }, work: 20000, pop: 140, after: ["maschinenhaus"], bld: { kind: "gaswerk", w: 2, h: 2, near: "edge" }, mods: {} },
  { id: "theater", taler: 620, mat: { ziegel: 110, bretter: 90, tuch: 14, glas: 6 }, work: 21000, pop: 120, stadt: true, bld: { kind: "theater", w: 4, h: 3, near: "plaza" }, mods: {} },
  // [Mutual fund] [Telegraph] [Photographer] [Ball club] [Grand hotel] (server/kasse.ts, telegraf.ts, photo.ts, ballspiel.ts, hotel.ts)
  { id: "kassenhaus", taler: 220, mat: { ziegel: 40, stein: 30, bretter: 30, eisen: 3 }, work: 8000, pop: 60, needs: ["doppelbuch"], bld: { kind: "kassenhaus", w: 2, h: 2, near: "plaza" }, mods: {} },
  { id: "telegrafenamt", taler: 420, mat: { ziegel: 60, bretter: 50, eisen: 14, glas: 6 }, work: 13000, after: ["bahnhof"], bld: { kind: "telegrafenamt", w: 2, h: 2, near: "plaza" }, mods: {} },
  { id: "fotoatelier", taler: 280, mat: { bretter: 50, ziegel: 30, glas: 24 }, work: 9000, pop: 50, needs: ["linsen"], after: ["alchemie"], bld: { kind: "fotoatelier", w: 2, h: 2, near: "plaza" }, mods: {} },
  { id: "sportplatz", taler: 90, mat: { bretter: 40, naegel: 20 }, work: 5000, pop: 45, bld: { kind: "sportplatz", w: 5, h: 3, near: "edge" }, mods: {} },
  { id: "hotel", taler: 860, mat: { ziegel: 140, bretter: 110, stein: 40, tuch: 16, glas: 18 }, work: 25000, pop: 70, after: ["bahnhof"], bld: { kind: "hotel", w: 3, h: 3, near: "plaza" }, mods: {} },
  // [Beekeeper] [Little zoo] [Electric light] (server/imker.ts, zoo.ts, strom.ts)
  { id: "imkerei", taler: 60, mat: { bretter: 30, naegel: 20 }, work: 4000, pop: 35, bld: { kind: "imkerei", w: 2, h: 2, near: "edge" }, mods: {} },
  { id: "zoo", taler: 260, mat: { bretter: 80, stein: 50, eisen: 10, naegel: 60 }, work: 12000, pop: 80, bld: { kind: "zoo", w: 4, h: 4, near: "edge" }, mods: {} },
  { id: "dynamo", taler: 680, mat: { eisen: 24, ziegel: 40, glas: 12 }, work: 16000, pop: 160, after: ["gaswerk"], improves: ["maschinenhaus", 2], mods: {} },
  // [Dairy] [Toys] [Telephone] [Moving pictures] [Tram] (server/kaeserei.ts, spielzeug.ts, telefon.ts, kino.ts, tram.ts)
  // [Soap maker] [Salt works] [Paper mill] [Bell foundry] (server/seife.ts, salz.ts, papier.ts, glocke.ts)
  { id: "seifensiederei", taler: 130, mat: { bretter: 30, ziegel: 30, eisen: 2 }, work: 6500, pop: 65, needs: ["seife"], bld: { kind: "seifensiederei", w: 2, h: 2, near: "edge" }, mods: {} },
  { id: "saline", taler: 260, mat: { bretter: 60, stein: 50, eisen: 5, naegel: 40 }, work: 10000, pop: 80, bld: { kind: "saline", w: 3, h: 2, near: "brine" }, mods: {} },
  { id: "papiermuehle", taler: 320, mat: { bretter: 80, stein: 50, eisen: 4, naegel: 60 }, work: 12000, pop: 100, needs: ["papier"], bld: { kind: "papiermuehle", w: 3, h: 2, near: "river" }, mods: {} },
  { id: "glockengiesserei", taler: 380, mat: { ziegel: 80, stein: 50, bretter: 40, eisen: 6 }, work: 13000, pop: 120, bld: { kind: "glockengiesserei", w: 3, h: 2, near: "edge" }, mods: {} },
  { id: "kaeserei", taler: 110, mat: { bretter: 40, stein: 40, naegel: 30 }, work: 6500, pop: 45, bld: { kind: "kaeserei", w: 2, h: 2, near: "edge" }, mods: {} },
  { id: "spielzeug", taler: 120, mat: { bretter: 50, naegel: 40 }, work: 6000, pop: 55, bld: { kind: "spielzeug", w: 2, h: 2, near: "plaza" }, mods: {} },
  { id: "fernsprechamt", taler: 520, mat: { ziegel: 70, bretter: 40, eisen: 16, glas: 8 }, work: 14000, pop: 150, after: ["telegrafenamt"], bld: { kind: "fernsprechamt", w: 2, h: 2, near: "plaza" }, mods: {} },
  { id: "kino", taler: 640, mat: { ziegel: 90, bretter: 80, tuch: 12, glas: 6 }, work: 17000, pop: 170, after: ["dynamo", "fotoatelier"], bld: { kind: "kino", w: 3, h: 2, near: "plaza" }, mods: {} },
  { id: "remise", taler: 900, mat: { eisen: 40, ziegel: 90, bretter: 70, stein: 50 }, work: 24000, pop: 200, after: ["dynamo"], bld: { kind: "remise", w: 3, h: 2, near: "edge" }, mods: {} },
  // [Allotments] [Barber] [Radio] [Motor car] (server/lauben.ts, barbier.ts, radio.ts, auto.ts)
  { id: "kleingarten", taler: 45, mat: { bretter: 30, naegel: 20 }, work: 3500, pop: 35, bld: { kind: "kleingarten", w: 3, h: 3, near: "edge" }, mods: {} },
  { id: "barbierstube", taler: 90, mat: { bretter: 35, stein: 20, naegel: 30 }, work: 5200, pop: 50, bld: { kind: "barbierstube", w: 2, h: 2, near: "plaza" }, mods: {} },
  { id: "sendehaus", taler: 780, mat: { ziegel: 70, eisen: 34, bretter: 40, glas: 8 }, work: 19000, pop: 180, after: ["dynamo"], bld: { kind: "sendehaus", w: 2, h: 2, near: "edge" }, mods: {} },
  { id: "garage", taler: 1100, mat: { ziegel: 80, eisen: 50, bretter: 60 }, work: 21000, pop: 210, bld: { kind: "garage", w: 3, h: 2, near: "edge" }, mods: {} },
  // [Furniture] [Swimming hole] [Ice house] [Dentist] [Flying machine] (server/tischler.ts, badestelle.ts, eiskeller.ts, zahn.ts, flieger.ts)
  { id: "tischlerei", taler: 70, mat: { bretter: 50, naegel: 30 }, work: 4400, pop: 40, bld: { kind: "tischlerei", w: 2, h: 2, near: "plaza" }, mods: {} },
  { id: "badestelle", taler: 60, mat: { bretter: 45, naegel: 20 }, work: 3800, pop: 45, bld: { kind: "badestelle", w: 2, h: 2, near: "stream" }, mods: {} },
  { id: "eiskeller", taler: 110, mat: { stein: 60, bretter: 25 }, work: 6500, pop: 55, bld: { kind: "eiskeller", w: 2, h: 2, near: "stream" }, mods: {} },
  { id: "zahnstube", taler: 160, mat: { ziegel: 30, bretter: 30, eisen: 6 }, work: 7600, pop: 90, bld: { kind: "zahnstube", w: 2, h: 2, near: "plaza" }, mods: {} },
  { id: "flugfeld", taler: 1300, mat: { bretter: 120, tuch: 40, eisen: 40 }, work: 24000, pop: 230, after: ["garage", "erfinderhaus"], bld: { kind: "flugfeld", w: 3, h: 2, near: "edge" }, mods: {} },
  // [Pastry shop] [Town park] [Ferris wheel] (server/konditorei.ts, stadtpark.ts, riesenrad.ts)
  { id: "konditorei", taler: 150, mat: { ziegel: 35, bretter: 30, glas: 6 }, work: 7000, pop: 85, bld: { kind: "konditorei", w: 2, h: 2, near: "plaza" }, mods: {} },
  { id: "stadtpark", taler: 420, mat: { stein: 50, bretter: 70, naegel: 40 }, work: 12000, pop: 120, bld: { kind: "stadtpark", w: 4, h: 4, near: "edge" }, mods: {} },
  { id: "sternwarte", taler: 640, mat: { stein: 80, ziegel: 60, glas: 24, eisen: 14 }, work: 17000, pop: 130, needs: ["fernrohr"], after: ["akademie"], bld: { kind: "sternwarte", w: 2, h: 2, near: "edge" }, mods: {} }, // [Observatory]
  { id: "kaufhaus", taler: 1800, mat: { ziegel: 140, eisen: 60, glas: 40, bretter: 80 }, work: 30000, pop: 180, after: ["dynamo"], bld: { kind: "kaufhaus", w: 3, h: 2, near: "plaza" }, mods: {} }, // [Department store]
  { id: "signalturm", taler: 340, mat: { stein: 90, bretter: 50, glas: 6, eisen: 6 }, work: 12000, pop: 100, bld: { kind: "signalturm", w: 2, h: 2, near: "edge" }, mods: {} }, // [Signal tower]
  { id: "kinderstube", taler: 300, mat: { bretter: 50, stein: 30, naegel: 60 }, work: 10000, pop: 75, bld: { kind: "kinderstube", w: 2, h: 2, near: "school" }, mods: {} }, // [Day nursery]
  { id: "irrgarten", taler: 220, mat: { bretter: 20, stein: 20 }, work: 9000, pop: 110, bld: { kind: "irrgarten", w: 3, h: 3, near: "edge" }, mods: {} }, // [Hedge maze]
  { id: "springbrunnen", taler: 520, mat: { stein: 110, ziegel: 20, eisen: 6 }, work: 14000, pop: 120, bld: { kind: "springbrunnen", w: 2, h: 2, near: "plaza" }, mods: {} }, // [Sculptor and fountain]
  { id: "wasserturm", taler: 900, mat: { ziegel: 90, eisen: 50, bretter: 40, stein: 40 }, work: 22000, pop: 150, after: ["maschinenhaus"], bld: { kind: "wasserturm", w: 2, h: 2, near: "edge" }, mods: {} }, // [Water tower]
  { id: "fundbuero", taler: 240, mat: { bretter: 50, stein: 25, naegel: 40 }, work: 8000, pop: 70, bld: { kind: "fundbuero", w: 2, h: 2, near: "plaza" }, mods: {} }, // [Lost property]
  { id: "schokofabrik", taler: 760, mat: { ziegel: 90, bretter: 50, eisen: 24, stein: 30 }, work: 20000, pop: 130, bld: { kind: "schokofabrik", w: 3, h: 3, near: "edge" }, mods: {} }, // [Chocolate factory]
  { id: "backofen", taler: 40, mat: { stein: 25, bretter: 10 }, work: 3000, pop: 30, bld: { kind: "backofen", w: 2, h: 2, near: "plaza" }, mods: {} }, // [Village oven]
  { id: "uhrturm", taler: 360, mat: { stein: 60, bretter: 25, eisen: 12 }, work: 11000, pop: 80, bld: { kind: "uhrturm", w: 2, h: 2, near: "plaza" }, mods: {} }, // [Clockmaker]
  { id: "palmenhaus", taler: 620, mat: { glas: 45, eisen: 25, ziegel: 40, stein: 30 }, work: 16000, pop: 110, needs: ["glaswaerme"], bld: { kind: "palmenhaus", w: 3, h: 3, near: "edge" }, mods: {} }, // [Palm house]
  { id: "redaktion", taler: 520, mat: { ziegel: 60, bretter: 40, glas: 8, eisen: 8 }, work: 14000, pop: 140, after: ["druckerei"], bld: { kind: "redaktion", w: 2, h: 2, near: "plaza" }, mods: {} }, // [Newspaper office]
  { id: "tierarztpraxis", taler: 380, mat: { ziegel: 40, bretter: 40, glas: 6, stein: 15 }, work: 11000, pop: 85, bld: { kind: "tierarztpraxis", w: 2, h: 2, near: "edge" }, mods: {} }, // [Vet]
  { id: "detektei", taler: 460, mat: { ziegel: 45, bretter: 35, glas: 8 }, work: 12000, pop: 115, bld: { kind: "detektei", w: 2, h: 2, near: "plaza" }, mods: {} }, // [Detective]
  { id: "skihuette", taler: 640, mat: { bretter: 80, stein: 30, seile: 15, eisen: 8 }, work: 15000, pop: 145, bld: { kind: "skihuette", w: 2, h: 2, near: "hills" }, mods: {} }, // [Ski hill]
  { id: "aquaedukt", taler: 760, mat: { stein: 160, kalk: 50, ziegel: 60 }, work: 24000, pop: 110, after: ["wasserleitung"], mods: {} }, // [Mountains]
  { id: "karawanserei", taler: 520, mat: { stein: 90, ziegel: 50, bretter: 50, naegel: 20 }, work: 16000, pop: 90, bld: { kind: "karawanserei", w: 3, h: 2, near: "edge" }, mods: {} }, // [Far trade]
  { id: "botanik", taler: 460, mat: { glas: 20, ziegel: 40, stein: 40, bretter: 20 }, work: 13000, pop: 100, bld: { kind: "botanik", w: 3, h: 2, near: "edge" }, mods: {} }, // [Country]
  { id: "teehaus", taler: 380, mat: { bretter: 80, stein: 30, tuch: 6, keramik: 6 }, work: 12000, pop: 95, after: ["karawanserei"], bld: { kind: "teehaus", w: 2, h: 2, near: "plaza" }, mods: {} }, // [Country]
  { id: "express", taler: 1100, mat: { eisen: 40, bretter: 90, glas: 20 }, work: 26000, pop: 170, after: ["bahnhof"], mods: {} }, // [Country]
  { id: "windmuehle", taler: 420, mat: { bretter: 60, stein: 50, naegel: 10 }, work: 12000, pop: 70, bld: { kind: "windmuehle", w: 2, h: 2, near: "edge" }, mods: {} }, // [Plains]
  { id: "korbmacherei", taler: 260, mat: { bretter: 40, stein: 20 }, work: 8000, pop: 55, bld: { kind: "korbmacherei", w: 2, h: 2, near: "edge" }, mods: {} }, // [Deep forest]
  { id: "altbauhof", taler: 320, mat: { bretter: 50, stein: 20 }, work: 9000, pop: 65, needs: ["abbau"], bld: { kind: "altbauhof", w: 3, h: 2, near: "edge" }, mods: {} }, // [Salvage yard]
  { id: "vermessung", taler: 520, mat: { ziegel: 45, bretter: 40, glas: 8 }, work: 13000, pop: 105, needs: ["stadtplan"], bld: { kind: "vermessung", w: 2, h: 2, near: "plaza" }, mods: {} }, // [Surveyor]
  { id: "hangbuehne", taler: 560, mat: { bretter: 90, stein: 60 }, work: 15000, pop: 135, needs: ["stuetzmauer"], bld: { kind: "hangbuehne", w: 3, h: 2, near: "hills" }, mods: {} }, // [Hillside stage]
  { id: "baggerhalle", taler: 1300, mat: { eisen: 80, ziegel: 60, bretter: 50 }, work: 25000, pop: 175, needs: ["dampfbaggern"], after: ["maschinenhaus"], bld: { kind: "baggerhalle", w: 3, h: 2, near: "edge" }, mods: {} }, // [Steam shovel]
  { id: "rohrpost", taler: 1300, mat: { eisen: 70, ziegel: 50, bretter: 30, glas: 10 }, work: 24000, pop: 185, after: ["maschinenhaus"], bld: { kind: "rohrpost", w: 2, h: 2, near: "plaza" }, mods: {} }, // [Tube mail]
  { id: "dampfersteg", taler: 1400, mat: { bretter: 110, eisen: 60, seile: 15, stein: 20 }, work: 26000, pop: 180, after: ["maschinenhaus"], bld: { kind: "dampfersteg", w: 2, h: 2, near: "stream" }, mods: {} }, // [Paddle steamer]
  { id: "seilbahn", taler: 1100, mat: { eisen: 70, bretter: 50, stein: 50, seile: 20 }, work: 24000, pop: 170, after: ["maschinenhaus"], bld: { kind: "seilbahn", w: 2, h: 2, near: "edge" }, mods: {} }, // [Cable car]
  { id: "riesenrad", taler: 1500, mat: { eisen: 70, bretter: 90, glas: 12 }, work: 26000, pop: 240, after: ["dynamo"], bld: { kind: "riesenrad", w: 3, h: 2, near: "edge" }, mods: {} },
  // [Monastery] only after somebody has asked for the land (server/kloster.ts)
  { id: "kloster", taler: 700, mat: { stein: 260, kalk: 50, bretter: 80, ziegel: 80 }, work: 30000, pop: 140, bld: { kind: "kloster", w: 4, h: 4, near: "edge" }, mods: { gesund: 0.93, lehre: 1.1, forschung: 1.1 } },
  // ---- town charter
  { id: "rathaus", taler: 900, mat: { ziegel: 120, kalk: 40, bretter: 80, glas: 12 }, work: 24000, stadt: true, bld: { kind: "rathaus", w: 3, h: 2, near: "plaza" }, mods: { zuzug: 1.3 } },
  { id: "marktplatz", taler: 500, mat: { bretter: 80, stein: 80, tuch: 10 }, work: 14000, stadt: true, mods: { karawane: 1.6, handel: 1.15 } },
  { id: "gildenbank", taler: 500, mat: { stein: 90, ziegel: 60, eisen: 6 }, work: 15000, stadt: true, needs: ["doppelbuch"], bld: { kind: "bankhaus", w: 2, h: 2, near: "plaza" }, mods: { handel: 1.04 } }, // [Lending]
  { id: "stadtmauer", taler: 1500, mat: { stein: 400, kalk: 80 }, work: 40000, stadt: true, after: ["rathaus"], mods: { nacht: 0.7, zuzug: 1.2, laune: 0.01 } },
];
export const PROJECTS: ProjectDef[] = PROJECT_DATA.map((d) => ({ ...d, ...(T.projects as Record<string, Pick<ProjectDef, "name" | "the" | "what" | "benefit">>)[d.id]! }));
export const PROJECT = new Map(PROJECTS.map((p) => [p.id, p]));

// ---------------------------------------------------------------- tuning (see docs/entwicklung.md)
export const TUNING = {
  /** observation: chance factor that a villager notices a ripe law of tier t (tier 1 = 1) */
  notice: [1, 1, 0.5, 0.45, 0.4, 0.35, 0.3] as number[],
  /** "ripeness": a true law of tier t whose prerequisites are known becomes noticeable after on average reifTage[t]
   *  village days (daily chance 1/reifTage × research lever; hints from travellers ×3). Main pace knob. */
  reifTage: [0, 0, 330, 750, 1150, 1600, 2000] as number[],
  /** apprenticeships start at this age (old rule: 14) */
  lehrAb: 12,
  /** young apprentices (< 15) work at this share; 15–16 at lehrMid */
  lehrJung: 0.5, lehrMid: 0.8,
  /** caravans: days between visits (min, max), visit length in days */
  karawaneTage: [28, 55] as [number, number], besuchTage: [3, 6] as [number, number],
  /** share of a sale that goes to the common treasury (market toll); council may change it in steps */
  zollStufen: [0.03, 0.05, 0.08, 0.12, 0.15],
  zollStart: 0.08,
  /** town charter: population threshold, era needed, fee to the liege lord */
  stadtPop: 160, stadtEra: 3, stadtGebuehr: 1200,
  /** chance per visit that a visitor asks to stay */
  bleiben: 0.3,
  /** major projects: at most projMax at once (if the treasury is full), a new proposal every projGap days,
   *  chance per work-decision that a builder joins the paid communal labour */
  projMax: 3, projGap: 6, bauChance: 0.2,
  /** food the village keeps back (days of rations) before residents may sell food to traders */
  vorratTage: 100,
  /** cap of the caravan lever (bridge, market, town, lodestone multiply up) */
  karawaneMax: 2.2,
  /** mud after storms, in the snowmelt and in late autumn: speed on [dirt, gravel, stone] roads and on open ground */
  matschWeg: [0.82, 0.96, 1] as number[], matschLand: 0.9,
};
