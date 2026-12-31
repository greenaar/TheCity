// Texts of the 3D client (client/three/**), per language.
import { tx } from "../../shared/i18n.ts";

const en = {
  /** tooltip of the "who is inside" badge above a building */
  whoIsInside: "Who is inside? – click",
  /** marker above a villager who left the village (cause matched by `leftCause`) */
  movedAway: "→ moved away",
  /** matches the `cause` of an agentDied message that means "left the village" (not died) */
  leftCause: /^moved (away|on)$/i,
  diedMark: (cause: string) => `† ${cause}`,
  /** the performance display (F3) */
  perf: (fps: number, js: string, gpu: string, tris: string, calls: number, size: string, scale: number): string => `${fps} frames per second\nscript ${js} ms · graphics ${gpu} ms\n${tris} million triangles · ${calls} draw calls\npicture ${size} (${scale} %)`,
  quality: {
    title: "Graphics quality (reloads the page)",
    label: "Graphics:",
    levels: { niedrig: "low", mittel: "medium", hoch: "high" } as Record<string, string>,
  },
  /** floating labels of the production sites */
  site: {
    title: "Click: view workplace",
    mine: "Ore mine",
    kiln: "Charcoal kiln",
    smelter: "Smelting furnace",
    smoulders: "smouldering",
    cools: "cooling down",
    stacking: "being stacked",
    glows: "glowing",
    running: "in operation",
  },
  /** name boards on the council's buildings (order = SIGN_SLOT in models/civic.ts) */
  signs: ["Schoolhouse", "Granary", "Tannery", "Watermill", "Bathhouse", "Library", "Infirmary", "Town Hall", "Marketplace", "Stone Bridge"],
  /**
   * Gesture detection from the (lower-cased) intent text of a villager: [regex source, gesture], first match wins.
   * Must follow the wording of the intents the server writes in this language.
   */
  gestKeys: [
    ["sets the pins", "setpins"], ["counts the fallen pins", "clap"], ["skittle|bowls |bowling|rolls a ball", "bowl"], ["danc|ring dance|twirl|spins around", "dance"], ["claps", "clap"], ["fiddle|violin", "fiddle"], ["flute", "flute"], ["drum", "drum"],
    ["on the swing", "swing"], ["skips rope|skipping rope|jump rope", "skip"], ["marble|flicks", "marbles"], ["hides|hide and seek", "hide"], ["fish|angl", "fish"], ["juggl", "juggle"],
    ["preach|sermon", "preach"], ["pray|prayer", "pray"], ["mourn|weeps|cries|at the grave|graveside", "mourn"], ["sings|singing|choir", "sing"],
    ["weeds|plough|plow|harrow|hoes|loosens", "hoe"], ["sows|sowing", "sow"], ["harvest|reaps|mows|cuts (the )?(grain|corn)|sickle|scythe", "reap"],
    ["chops|splits|fells|axe", "chop"], ["saws|planes|hews|carpent", "saw"], ["smith|hammer|horseshoe|anvil", "hammer"],
    ["knead|bakes|dough", "knead"], ["shovel|digs|cuts sods|charcoal stack|clay|loam|lime", "dig"], ["\\bore\\b|tunnel|pickaxe", "pick"], ["spinning|spins (the )?(wool|yarn|thread|flax)|weaves|wool", "spin"],
    ["reads|learns|book|lesson|teaches|writes", "read"], ["calculat|blackboard|slate", "chalk"], ["herbs|gathers|picks|berries|mushrooms", "gather"],
    ["milks", "milk"], ["coins|haggl|bargain", "trade"], ["taps|rinses|wipes", "wipe"], ["fetches water|draws water", "water"],
    ["tinkers|repairs|mends|carves|whittles|crafts|practises (his|her) craft", "tinker"], ["stars|sky|stargaz", "stargaze"],
    ["\\bsits\\b|rests|in front of the house and chats", "sit"], ["looks (out|over)|lookout|scouts|peers|keeps watch", "lookout"],
    ["tag\\b|romps|plays outside|runs|hops|plays with", "play"],
  ] as [string, string][],
  /** adults only play when the intent matches this */
  adultPlayRe: "tag\\b|romps",
  /** a running child */
  runRe: "plays|runs|tag\\b|romps",
  /** a relaxed arm swing while walking */
  strollRe: "strolls|wanders|ambles",
  /** idle child that "plays" */
  playWordRe: "plays",
};

const de: typeof en = {
  whoIsInside: "Wer ist drinnen? – klicken",
  movedAway: "→ fortgezogen",
  leftCause: /^(weggezogen|weitergezogen)$/,
  diedMark: (cause) => `† ${cause}`,
  perf: (fps, js, gpu, tris, calls, size, scale) => `${fps} Bilder pro Sekunde\nSkript ${js} ms · Grafik ${gpu} ms\n${tris} Mio. Dreiecke · ${calls} Zeichenaufrufe\nBild ${size} (${scale} %)`,
  quality: {
    title: "Grafikqualität (lädt die Seite neu)",
    label: "Grafik:",
    levels: { niedrig: "niedrig", mittel: "mittel", hoch: "hoch" },
  },
  site: {
    title: "Anklicken: Arbeitsplatz ansehen",
    mine: "Erzgrube",
    kiln: "Kohlenmeiler",
    smelter: "Schmelzofen",
    smoulders: "schwelt",
    cools: "kühlt aus",
    stacking: "wird geschichtet",
    glows: "glüht",
    running: "in Betrieb",
  },
  signs: ["Schulhaus", "Kornspeicher", "Gerberei", "Wassermühle", "Badehaus", "Bücherei", "Spital", "Rathaus", "Marktplatz", "Steinbrücke"],
  gestKeys: [
    ["stellt die kegel", "setpins"], ["zählt die gefallenen kegel", "clap"], ["kegel|kugel", "bowl"], ["tanzt|reigen|dreht sich", "dance"], ["klatscht", "clap"], ["fiedel|geige", "fiddle"], ["flöte", "flute"], ["trommel", "drum"],
    ["schaukelt", "swing"], ["springt seil|seilspring", "skip"], ["murmel|schnippt", "marbles"], ["versteckt", "hide"], ["angel", "fish"], ["jongl", "juggle"],
    ["predigt", "preach"], ["betet|gebet", "pray"], ["trauert|weint|am grab", "mourn"], ["singt|chor", "sing"],
    ["jät|pflügt|eggt|hackt (auf|den|das) (feld|acker)|lockert", "hoe"], ["sät ", "sow"], ["ernte|mäht|schneidet korn|sichel", "reap"],
    ["hackt holz|spaltet|fällt|schlägt holz|axt", "chop"], ["sägt|hobelt|zimmert", "saw"], ["schmiede|hämmer|beschlag|amboss", "hammer"],
    ["knetet|backt|teig", "knead"], ["schaufel|gräbt|sticht|meiler|lehm|kalk", "dig"], ["erz|stollen|keilhau", "pick"], ["spinn|webt|wolle", "spin"],
    ["liest|lernt|buch|unterricht|lehrt|schreibt", "read"], ["rechnet|tafel", "chalk"], ["kräuter|sammelt|pflückt|beeren|pilze", "gather"],
    ["melkt", "milk"], ["zählt münz|münzen|feilscht|preist", "trade"], ["zapft|spült|wischt", "wipe"], ["holt wasser", "water"],
    ["werkelt|repariert|flickt|schnitzt|bastelt|übt sich im handwerk", "tinker"], ["sterne|himmel", "stargaze"],
    ["sitzt|vor dem haus und plaudert|ruht sich", "sit"], ["schaut|aussicht|späht|hält ausschau", "lookout"],
    ["fangen|tobt|spielt draußen|rennt|hüpft|spielt mit", "play"],
  ],
  adultPlayRe: "fangen|tobt",
  runRe: "spiel|rennt|fangen|tobt",
  strollRe: "spaziert|schlendert",
  playWordRe: "spiel",
};

const pl: typeof en = {
  whoIsInside: "Kto jest w środku? – kliknij",
  movedAway: "→ wyprowadzka",
  leftCause: /^(wyprowadził|wyprowadziła|wyjechał|wyjechała|odszedł|odeszła)$/i,
  diedMark: (cause) => `† ${cause}`,
  perf: (fps, js, gpu, tris, calls, size, scale) => `${fps} klatek na sekundę\nskrypt ${js} ms · grafika ${gpu} ms\n${tris} mln trójkątów · ${calls} wywołań rysowania\nobraz ${size} (${scale} %)`,
  quality: {
    title: "Jakość grafiki (przeładuje stronę)",
    label: "Grafika:",
    levels: { niedrig: "niska", mittel: "średnia", hoch: "wysoka" },
  },
  site: {
    title: "Kliknij: zobacz miejsce pracy",
    mine: "Kopalnia rudy",
    kiln: "Kopiec węglowy",
    smelter: "Piec hutniczy",
    smoulders: "tli się",
    cools: "stygnie",
    stacking: "układane",
    glows: "żarzy się",
    running: "w ruchu",
  },
  signs: ["Szkoła", "Spichlerz", "Garbarnia", "Młyn wodny", "Łaźnia", "Biblioteka", "Szpital", "Ratusz", "Targ", "Kamienny most"],
  gestKeys: [
    ["stawia kręgle", "setpins"], ["liczy przewrócone kręgle", "clap"], ["kręgl|toczy kulę", "bowl"], ["tańcz|taniec|kręci się", "dance"], ["klaszcz", "clap"], ["skrzypc|fidel", "fiddle"], ["flet", "flute"], ["bęben|bębn", "drum"],
    ["huśta", "swing"], ["skacze na skakance|skakank", "skip"], ["kulki|kulkę|strzela", "marbles"], ["chowa|w chowanego", "hide"], ["ryb|wędk", "fish"], ["żongl", "juggle"],
    ["kazanie|przemawia", "preach"], ["modli|modlitw", "pray"], ["opłakuje|płacze|łka|przy grobie|nad grobem", "mourn"], ["śpiewa|śpiew|chór", "sing"],
    ["pieli|orze|bronu|motyk|rozluźnia", "hoe"], ["sieje|siew", "sow"], ["żniwa|żnie|kosi|sierp|kosa", "reap"],
    ["rąbie|rozłupuje|ścina|siekier", "chop"], ["piłuje|strugu|cieśl", "saw"], ["kowal|młot|podkow|kowadł", "hammer"],
    ["ugniata|piecze|ciasto", "knead"], ["łopat|kopie|darń|kopiec|glin|wapie", "dig"], ["\\brud[ayęy]\\b|sztolni|kilof", "pick"], ["przęd|tka|wełn", "spin"],
    ["czyta|uczy się|książk|lekcj|uczy|pisze", "read"], ["liczy|tablic", "chalk"], ["zioł|zbiera|zrywa|jagod|grzyb", "gather"],
    ["doi", "milk"], ["monet|targ|targuje", "trade"], ["nalewa|płucze|wyciera", "wipe"], ["czerpie wodę|nosi wodę", "water"],
    ["majsterkuje|naprawia|łata|rzeźbi|struga|rzemiosł", "tinker"], ["gwiazd|niebo|gwiaździ", "stargaze"],
    ["siedzi|odpoczywa|przed domem i gawędzi", "sit"], ["patrzy|wypatruje|czuwa|wygląda", "lookout"],
    ["berek|hasa|bawi się na dworze|biega|skacze|bawi się z", "play"],
  ],
  adultPlayRe: "berek|hasa",
  runRe: "bawi|biega|berek|hasa",
  strollRe: "spaceruje|wędruje|przechadza",
  playWordRe: "bawi",
};

export const T = tx({ en, de, pl });
