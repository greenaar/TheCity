// Texts of the house module (renovations, house history, decorations), per language.
import { tx } from "../../shared/i18n.ts";

const cap = (s: string) => `${s[0]!.toUpperCase()}${s.slice(1)}`;
type Sign = { full: string; bare: string };
type Annex = { ask: string; done: string; doing: string; log: string; name: string };
type Plot = { ask: string; done: string; log: string; work: string };

const talary = (n: number) => `${n} ${n === 1 ? "talar" : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? "talary" : "talarów"}`;

const en = {
  // ------- guild signs (key = sign key)
  signs: {
    schmied: { full: "a horseshoe", bare: "horseshoe" },
    baecker: { full: "a pretzel", bare: "pretzel" },
    wirt: { full: "a tavern sign", bare: "tavern sign" },
    heiler: { full: "a bundle of herbs", bare: "bundle of herbs" },
    weber: { full: "a spindle", bare: "spindle" },
    jaeger: { full: "a pair of antlers", bare: "pair of antlers" },
    mueller: { full: "a little mill wheel", bare: "little mill wheel" },
    haendler: { full: "a pair of scales", bare: "pair of scales" },
    holz: { full: "two crossed axes", bare: "crossed axes" },
    gelehrt: { full: "a book", bare: "book" },
  } as Record<string, Sign>,
  signFallbackFull: "a guild sign",
  signFallbackBare: "Sign",
  annex: {
    holz: { ask: "stack a woodpile against the house wall", done: "stacked a woodpile", doing: "stacks wood against the house wall", log: "Woodpile stacked", name: "Woodpile" },
    schuppen: { ask: "build a little shed onto the house", done: "built a shed onto the house", doing: "is nailing together a shed", log: "Shed built on", name: "Shed" },
    backofen: { ask: "build a bake oven in the yard", done: "built a bake oven in the yard", doing: "is building a bake oven in the yard", log: "Bake oven built in the yard", name: "Bake oven" },
    stall: { ask: "build a pen for goats and chickens", done: "built a pen", doing: "is working on the new pen", log: "Pen built", name: "Pen" },
    anbau: { ask: "put up a brick extension with a room of its own", done: "put up an extension", doing: "is laying bricks for the extension", log: "Extension with a room of its own put up", name: "Extension" },
  } as Record<string, Annex>,
  plot: {
    garten: { ask: "lay out a vegetable garden", done: "laid out a vegetable garden", log: "Vegetable garden laid out", work: "Vegetable garden" },
    obstbaum: { ask: "plant a fruit tree", done: "planted a fruit tree", log: "Fruit tree planted", work: "Fruit tree" },
    beet: { ask: "lay out a flower bed", done: "laid out a flower bed", log: "Flower bed laid out", work: "Flower bed" },
    bank: { ask: "put a bench in front of the house", done: "put a bench in front of the house", log: "Bench put in front of the house", work: "Bench by the house" },
    brunnen: { ask: "dig a well of their own", done: "dug a well of their own", log: "Own well dug", work: "Own well" },
  } as Record<string, Plot>,
  plotFallbackWork: "Yard",

  // ------- job "doing" lines (shown as the villager's activity)
  doing: {
    reparieren: "patches the roof",
    streichen: "paints the shutters",
    blumen: "hangs flower boxes under the windows",
    zeichen: "hangs up a guild sign",
    stockwerk: "builds the new storey",
    dach: "lays roof tiles",
    gardenDig: "digs over a vegetable garden",
    wellDig: "digs a well",
    yard: "potters about in the yard",
  },
  goHomeToWork: "goes home to work on the house",

  // ------- work labels shown in the house panel
  work: {
    reparieren: "Repairs",
    streichen: "Painting",
    blumen: "Flower boxes",
    zeichen: "Guild sign",
    stockwerk: "Second storey",
    dach: "New tiled roof",
  } as Record<string, string>,
  workFallbackAnbau: "Extension",

  // ------- options (also shown to the AI as choices)
  opt: {
    repair: (cost: number) => `Try to repair the house ourselves: patch the roof, straighten the shutters (${cost} coins for nails and boards)`,
    paint: "Paint the shutters and door afresh (12 coins)",
    flowers: "Hang flower boxes in front of the windows (5 coins)",
    sign: (full: string) => `Hang a guild sign over the door: ${full} (15 coins)`,
    annex: (ask: string, cost: number) => `${cap(ask)} (${cost} coins)`,
    storey: "Add a second storey (170 coins)",
    roof: "Replace the thatched roof with a tiled one (80 coins)",
    plot: (ask: string, cost: number) => `${cap(ask)} (${cost} coins)`,
    nothing: "Do nothing to the house and save the money",
  },
  /** option text without the cost suffix and with a lower-case start, as used in a sentence */
  startedMemory: (desc: string) => `We have begun to ${desc.replace(/ \(.*\)$/, "").replace(/^\w/, (c) => c.toLowerCase())}. It costs, but it is worth it.`,
  /** matches the history entry of a paint job (see daysSince) */
  paintedRe: /painted/,
  /** festival entries in the chronicle that put up garlands / entries that do not */
  festivalRe: /festival|fair\b|feast|harvest home|thanksgiving|church dedication|midsummer|merrymaking/i,
  notFestivalRe: /wedding|topping-out|christening|baptis/i,
  /** chronicle entry that reports a finished house (looked up for the built year) */
  builtEntry: (text: string, house: string) => text.includes(house) && /\bstands\b|topping-out/i.test(text),

  // ------- AI decision prompt
  condition: ["very good", "decent", "somewhat run down", "poor, with moss and crooked shutters", "dilapidated"],
  situation: (family: string, adults: number, kids: number, coins: number, cond: string, existing: string[], neighbours: boolean) =>
    `The ${family} family: ${adults} adult${adults === 1 ? "" : "s"}, ${kids} ${kids === 1 ? "child" : "children"}, ${coins} coins together. ` +
    `Condition of the house: ${cond}. ${existing.length ? `Already there: ${existing.join(", ")}. ` : ""}` +
    `${neighbours ? "The neighbours have just spruced up their house. " : ""}`,
  ask: (name: string, sex: string) => `${name} is wondering whether the family should do something about the house in these days. What is sensible and suits ${sex === "f" ? "her" : "him"}?`,

  // ------- history log entries
  log: {
    mourning: (name: string) => `Mourning crepe for ${name}`,
    wreath: (m: string, f: string) => `Wedding wreath for ${m} and ${f}`,
    christening: (name: string) => `Christening wreath for ${name}`,
    rebuilt: "Rebuilt after the fire",
    familyMoved: (fam: string) => `The ${fam} family now lives here`,
    moss: "Moss on the roof, the paint is peeling",
    decaying: "The house is visibly falling into disrepair",
    repaired: "Repaired: roof patched, shutters straightened",
    painted: "Shutters and door freshly painted",
    flowers: "Flower boxes hung in front of the windows",
    signHung: (bare: string) => `Guild sign hung up: ${bare}`,
    storey: "Second storey added",
    roof: "New tiled roof instead of thatch",
  },

  // ------- chronicle / newspaper stories
  mourningStory: (fam: string, house: string, name: string) => [
    `A black ribbon hangs at the house of the ${fam} family. They mourn ${name}.`,
    `Black crepe on the door of ${house}: the family mourns ${name}.`,
  ],
  weddingWreath: (house: string) => `A wedding wreath of fir greenery and ribbons hangs over the door of ${house}.`,
  garlands: (n: number) => [
    `For the festival, colourful garlands hang on ${n} houses.`,
    `The village dresses up: garlands and ribbons on many houses.`,
  ],
  neglected: (house: string) => [
    `Moss grows on the roof of ${house}, and the paint on the shutters is peeling.`,
    `${house} looks neglected: moss on the tiles, one shutter hanging crooked.`,
  ],
  decayingStory: (house: string, fam: string, occupied: boolean) =>
    `${house} is visibly falling into disrepair. ${occupied ? `The ${fam} family cannot afford the repairs.` : "Nobody lives in it any more."}`,
  repairedStory: (fam: string, house: string) => [
    `The ${fam} family has repaired their house: the roof is patched, the shutters hang straight again.`,
    `There has been hammering at ${house}: the house is shipshape again.`,
  ],
  paintedStory: (fam: string, house: string) => [
    `The ${fam} family has given their house a fresh coat of paint.`,
    `New paint on ${house}: shutters and door gleam freshly painted.`,
  ],
  flowersStory: (house: string) => `Flower boxes are in bloom in front of the windows of ${house}.`,
  signStory: (who: string | undefined, fam: string, pl: boolean, full: string) =>
    `${cap(full)} now ${pl ? "hang" : "hangs"} over the door of ${who ? `${who}'s house` : `the ${fam} family's house`}.`,
  annexDone: (fam: string, done: string) => `The ${fam} family has ${done}.`,
  annexGrows: (house: string, done: string) => `${house} is growing: the family has ${done}.`,
  storeyStory: (house: string, fam: string) => `${house} has gained a second storey. The ${fam} family now has more room.`,
  roofStory: (fam: string) => `The ${fam} family has replaced the old thatched roof with a tiled one.`,
  envyMemory: (fam: string) => `The ${fam} family are showing off their house. Where did they get the money?`,
  envyStory: (name: string, fam: string) => `${name} whispers about the spruced-up house of the ${fam} family.`,
  admireMemory: (fam: string) => `The ${fam} family's house has turned out lovely.`,
};

const de: typeof en = {
  signs: {
    schmied: { full: "ein Hufeisen", bare: "Hufeisen" },
    baecker: { full: "eine Brezel", bare: "Brezel" },
    wirt: { full: "ein Wirtshausschild", bare: "Wirtshausschild" },
    heiler: { full: "ein Kräuterbund", bare: "Kräuterbund" },
    weber: { full: "eine Spindel", bare: "Spindel" },
    jaeger: { full: "ein Hirschgeweih", bare: "Hirschgeweih" },
    mueller: { full: "ein kleines Mühlrad", bare: "kleines Mühlrad" },
    haendler: { full: "eine Waage", bare: "Waage" },
    holz: { full: "zwei gekreuzte Äxte", bare: "gekreuzte Äxte" },
    gelehrt: { full: "ein Buch", bare: "Buch" },
  },
  signFallbackFull: "ein Zunftzeichen",
  signFallbackBare: "Schild",
  annex: {
    holz: { ask: "einen Holzstoß an der Hauswand aufschichten", done: "einen Holzstoß aufgeschichtet", doing: "schichtet Holz an der Hauswand auf", log: "Holzstoß aufgeschichtet", name: "Holzstoß" },
    schuppen: { ask: "einen kleinen Schuppen anbauen", done: "einen Schuppen angebaut", doing: "zimmert an einem Schuppen", log: "Schuppen angebaut", name: "Schuppen" },
    backofen: { ask: "einen Backofen im Hof mauern", done: "einen Backofen im Hof gemauert", doing: "mauert einen Backofen im Hof", log: "Backofen im Hof gemauert", name: "Backofen" },
    stall: { ask: "einen Stall für Ziegen und Hühner bauen", done: "einen Stall gebaut", doing: "baut am neuen Stall", log: "Stall gebaut", name: "Stall" },
    anbau: { ask: "einen gemauerten Anbau mit eigener Stube errichten", done: "einen Anbau errichtet", doing: "mauert am Anbau", log: "Anbau mit eigener Stube errichtet", name: "Anbau" },
  },
  plot: {
    garten: { ask: "einen Gemüsegarten anlegen", done: "einen Gemüsegarten angelegt", log: "Gemüsegarten angelegt", work: "Gemüsegarten" },
    obstbaum: { ask: "einen Obstbaum pflanzen", done: "einen Obstbaum gepflanzt", log: "Obstbaum gepflanzt", work: "Obstbaum" },
    beet: { ask: "ein Blumenbeet anlegen", done: "ein Blumenbeet angelegt", log: "Blumenbeet angelegt", work: "ein Blumenbeet" },
    bank: { ask: "eine Bank vors Haus stellen", done: "eine Bank vors Haus gestellt", log: "Bank vors Haus gestellt", work: "Bank vors Haus" },
    brunnen: { ask: "einen eigenen Brunnen graben", done: "einen eigenen Brunnen gegraben", log: "Eigenen Brunnen gegraben", work: "eigenen Brunnen" },
  },
  plotFallbackWork: "Hof",

  doing: {
    reparieren: "bessert das Dach aus",
    streichen: "streicht die Fensterläden",
    blumen: "hängt Blumenkästen vor die Fenster",
    zeichen: "hängt ein Zunftzeichen auf",
    stockwerk: "zimmert am neuen Stockwerk",
    dach: "deckt das Dach mit Ziegeln",
    gardenDig: "gräbt einen Gemüsegarten um",
    wellDig: "gräbt einen Brunnen",
    yard: "werkelt im Hof",
  },
  goHomeToWork: "geht nach Hause, um am Haus zu arbeiten",

  work: {
    reparieren: "Ausbesserung",
    streichen: "Anstrich",
    blumen: "Blumenkästen",
    zeichen: "Zunftzeichen",
    stockwerk: "zweites Stockwerk",
    dach: "neues Ziegeldach",
  },
  workFallbackAnbau: "Anbau",

  opt: {
    repair: (cost) => `Das Haus selbst ausbessern (Dach flicken, Läden richten), Nägel und Bretter kosten ${cost} Taler`,
    paint: "Fensterläden und Tür frisch streichen (12 Taler)",
    flowers: "Blumenkästen vor die Fenster hängen (5 Taler)",
    sign: (full) => `Ein Zunftzeichen über die Tür hängen: ${full} (15 Taler)`,
    annex: (ask, cost) => `${cap(ask)} (${cost} Taler)`,
    storey: "Ein zweites Stockwerk aufsetzen (170 Taler)",
    roof: "Das Strohdach durch ein Ziegeldach ersetzen (80 Taler)",
    plot: (ask, cost) => `${cap(ask)} (${cost} Taler)`,
    nothing: "Nichts am Haus machen und das Geld sparen",
  },
  startedMemory: (desc) => `Wir haben ${desc.replace(/ \(.*\)$/, "").replace(/^\w/, (c) => c.toLowerCase())} begonnen. Das kostet, aber es lohnt sich.`,
  paintedRe: /gestrichen/,
  festivalRe: /fest|Erntedank|Kirchweih/i,
  notFestivalRe: /Hochzeit|Richtfest|Tauf/i,
  builtEntry: (text, house) => text.includes(`${house} steht`),

  condition: ["sehr gut", "ordentlich", "etwas heruntergekommen", "schlecht, Moos und schiefe Läden", "baufällig"],
  situation: (family, adults, kids, coins, cond, existing, neighbours) =>
    `Familie ${family}: ${adults} Erwachsene, ${kids} Kinder, zusammen ${coins} Taler. ` +
    `Zustand des Hauses: ${cond}. ${existing.length ? `Schon vorhanden: ${existing.join(", ")}. ` : ""}` +
    `${neighbours ? "Die Nachbarn haben gerade ihr Haus verschönert. " : ""}`,
  ask: (name, sex) => `${name} überlegt, ob die Familie in diesen Tagen etwas am Haus tut. Was ist vernünftig und passt zu ${sex === "f" ? "ihr" : "ihm"}?`,

  log: {
    mourning: (name) => `Trauerflor für ${name}`,
    wreath: (m, f) => `Hochzeitskranz für ${m} und ${f}`,
    christening: (name) => `Taufkranz für ${name}`,
    rebuilt: "Nach dem Brand neu aufgebaut",
    familyMoved: (fam) => `Familie ${fam} wohnt nun hier`,
    moss: "Moos auf dem Dach, die Farbe blättert",
    decaying: "Das Haus verfällt zusehends",
    repaired: "Ausgebessert: Dach geflickt, Läden gerichtet",
    painted: "Fensterläden und Tür frisch gestrichen",
    flowers: "Blumenkästen vor die Fenster gehängt",
    signHung: (bare) => `Zunftzeichen aufgehängt: ${bare}`,
    storey: "Ein zweites Stockwerk aufgesetzt",
    roof: "Neues Ziegeldach statt Stroh",
  },

  mourningStory: (fam, house, name) => [
    `Am Haus der Familie ${fam} hängt ein schwarzer Flor. Man trauert um ${name}.`,
    `Schwarzer Flor an der Tür von ${house}: Die Familie trauert um ${name}.`,
  ],
  weddingWreath: (house) => `Über der Tür von ${house} hängt ein Hochzeitskranz aus Tannengrün und Bändern.`,
  garlands: (n) => [
    `Zum Fest hängen an ${n} Häusern bunte Girlanden.`,
    `Das Dorf schmückt sich: Girlanden und Bänder an vielen Häusern.`,
  ],
  neglected: (house) => [
    `Auf dem Dach von ${house} wächst Moos, die Farbe an den Läden blättert ab.`,
    `${house} wirkt vernachlässigt: Moos auf den Ziegeln, ein Fensterladen hängt schief.`,
  ],
  decayingStory: (house, fam, occupied) =>
    `${house} verfällt zusehends. ${occupied ? `Der Familie ${fam} fehlt das Geld für eine Ausbesserung.` : "Niemand wohnt mehr darin."}`,
  repairedStory: (fam, house) => [
    `Familie ${fam} hat ihr Haus ausgebessert: Das Dach ist geflickt, die Läden hängen wieder gerade.`,
    `An ${house} wurde gehämmert: Das Haus ist wieder in Schuss.`,
  ],
  paintedStory: (fam, house) => [
    `Familie ${fam} hat ihr Haus frisch gestrichen.`,
    `Neue Farbe an ${house}: Läden und Tür leuchten frisch gestrichen.`,
  ],
  flowersStory: (house) => `Vor den Fenstern von ${house} blühen jetzt Blumenkästen.`,
  signStory: (who, fam, pl, full) =>
    `Am Haus ${who ? `von ${who}` : `der Familie ${fam}`} ${pl ? "hängen" : "hängt"} nun ${full} über der Tür.`,
  annexDone: (fam, done) => `Familie ${fam} hat ${done}.`,
  annexGrows: (house, done) => `${house} wächst: Die Familie hat ${done}.`,
  storeyStory: (house, fam) => `${house} hat ein zweites Stockwerk bekommen. Familie ${fam} hat nun mehr Platz.`,
  roofStory: (fam) => `Familie ${fam} hat das alte Strohdach durch ein Ziegeldach ersetzt.`,
  envyMemory: (fam) => `Die ${fam} protzen mit ihrem Haus. Woher haben die das Geld?`,
  envyStory: (name, fam) => `${name} tuschelt über das herausgeputzte Haus der Familie ${fam}.`,
  admireMemory: (fam) => `Das Haus der ${fam} ist schön geworden.`,
};

const pl: typeof en = {
  signs: {
    schmied: { full: "podkowa", bare: "podkowa" },
    baecker: { full: "precel", bare: "precel" },
    wirt: { full: "szyld karczmy", bare: "szyld karczmy" },
    heiler: { full: "pęk ziół", bare: "pęk ziół" },
    weber: { full: "wrzeciono", bare: "wrzeciono" },
    jaeger: { full: "poroże jelenia", bare: "poroże jelenia" },
    mueller: { full: "małe koło młyńskie", bare: "koło młyńskie" },
    haendler: { full: "waga", bare: "waga" },
    holz: { full: "dwie skrzyżowane siekiery", bare: "skrzyżowane siekiery" },
    gelehrt: { full: "księga", bare: "księga" },
  },
  signFallbackFull: "znak cechowy",
  signFallbackBare: "Znak",
  annex: {
    holz: { ask: "ułożyć stos drewna przy ścianie domu", done: "ułożyła stos drewna", doing: "układa stos drewna przy ścianie domu", log: "Stos drewna ułożony", name: "Stos drewna" },
    schuppen: { ask: "dobudować do domu małą szopę", done: "dobudowała do domu szopę", doing: "zbija szopę", log: "Dobudowano szopę do domu", name: "Szopa" },
    backofen: { ask: "wymurować piec do chleba na podwórzu", done: "wymurowała piec do chleba na podwórzu", doing: "muruje piec do chleba na podwórzu", log: "Na podwórzu wymurowano piec do chleba", name: "Piec do chleba" },
    stall: { ask: "zbudować zagrodę dla kóz i kur", done: "zbudowała zagrodę", doing: "pracuje nad nową zagrodą", log: "Zbudowano zagrodę", name: "Zagroda" },
    anbau: { ask: "postawić murowaną przybudówkę z własną izbą", done: "postawiła przybudówkę", doing: "muruje przybudówkę", log: "Postawiono przybudówkę z własną izbą", name: "Przybudówka" },
  },
  plot: {
    garten: { ask: "założyć ogród warzywny", done: "założyła ogród warzywny", log: "Założono ogród warzywny", work: "Ogród warzywny" },
    obstbaum: { ask: "posadzić drzewo owocowe", done: "posadziła drzewo owocowe", log: "Posadzono drzewo owocowe", work: "Drzewo owocowe" },
    beet: { ask: "założyć klomb z kwiatami", done: "założyła klomb z kwiatami", log: "Założono klomb z kwiatami", work: "Klomb z kwiatami" },
    bank: { ask: "postawić ławkę przed domem", done: "postawiła ławkę przed domem", log: "Postawiono ławkę przed domem", work: "Ławka przy domu" },
    brunnen: { ask: "wykopać własną studnię", done: "wykopała własną studnię", log: "Wykopano własną studnię", work: "Własna studnia" },
  },
  plotFallbackWork: "Podwórko",

  doing: {
    reparieren: "łata dach",
    streichen: "maluje okiennice",
    blumen: "wiesza skrzynki z kwiatami pod oknami",
    zeichen: "wiesza znak cechowy",
    stockwerk: "buduje nowe piętro",
    dach: "kładzie dachówki",
    gardenDig: "przekopuje ogród warzywny",
    wellDig: "kopie studnię",
    yard: "krząta się po podwórku",
  },
  goHomeToWork: "idzie do domu, by popracować przy domu",

  work: {
    reparieren: "Naprawy",
    streichen: "Malowanie",
    blumen: "Skrzynki z kwiatami",
    zeichen: "Znak cechowy",
    stockwerk: "Drugie piętro",
    dach: "Nowy dach z dachówek",
  },
  workFallbackAnbau: "Przybudówka",

  opt: {
    repair: (cost) => `Spróbować naprawić dom własnymi rękami: załatać dach, wyrównać okiennice (${talary(cost)} na gwoździe i deski)`,
    paint: "Pomalować na nowo okiennice i drzwi (12 talarów)",
    flowers: "Powiesić skrzynki z kwiatami przed oknami (5 talarów)",
    sign: (full) => `Powiesić nad drzwiami znak cechowy: ${full} (15 talarów)`,
    annex: (ask, cost) => `${cap(ask)} (${talary(cost)})`,
    storey: "Dostawić drugie piętro (170 talarów)",
    roof: "Wymienić strzechę na dach z dachówek (80 talarów)",
    plot: (ask, cost) => `${cap(ask)} (${talary(cost)})`,
    nothing: "Nic nie robić przy domu i zachować pieniądze",
  },
  startedMemory: (desc) => `Zaczęliśmy ${desc.replace(/ \(.*\)$/, "").replace(/^\w/, (c) => c.toLowerCase())}. To kosztuje, ale warto.`,
  paintedRe: /pomalowa/,
  festivalRe: /święt|festiwal|jarmark|dożynk|odpust|uczt|zabaw/i,
  notFestivalRe: /wesel|ślub|wieńczen|chrzt|chrzci|chrzest/i,
  builtEntry: (text, house) => text.includes(`${house} stoi`),

  condition: ["bardzo dobry", "porządny", "nieco zaniedbany", "zły, z mchem i krzywymi okiennicami", "walący się"],
  situation: (family, adults, kids, coins, cond, existing, neighbours) =>
    `Rodzina ${family}: ${adults} ${adults === 1 ? "dorosły" : "dorosłych"}, ${kids} ${kids === 1 ? "dziecko" : "dzieci"}, razem ${talary(coins)}. ` +
    `Stan domu: ${cond}. ${existing.length ? `Już są: ${existing.join(", ")}. ` : ""}` +
    `${neighbours ? "Sąsiedzi właśnie odnowili swój dom. " : ""}`,
  ask: (name, sex) => `${name} zastanawia się, czy rodzina w tych dniach coś zrobi przy domu. Co jest rozsądne i pasuje do ${sex === "f" ? "niej" : "niego"}?`,

  log: {
    mourning: (name) => `Czarny kir dla ${name}`,
    wreath: (m, f) => `Wianek weselny dla ${m} i ${f}`,
    christening: (name) => `Wianek chrzcielny dla ${name}`,
    rebuilt: "Odbudowano po pożarze",
    familyMoved: (fam) => `Rodzina ${fam} mieszka tu teraz`,
    moss: "Mech na dachu, farba łuszczy się",
    decaying: "Dom widocznie popada w ruinę",
    repaired: "Naprawiono: dach załatany, okiennice wyrównane",
    painted: "Okiennice i drzwi świeżo pomalowane",
    flowers: "Skrzynki z kwiatami powieszone pod oknami",
    signHung: (bare) => `Powieszono znak cechowy: ${bare}`,
    storey: "Dostawiono drugie piętro",
    roof: "Nowy dach z dachówek zamiast strzechy",
  },

  mourningStory: (fam, house, name) => [
    `Przy domu rodziny ${fam} wisi czarna wstążka. Opłakują ${name}.`,
    `Czarna krepa na drzwiach ${house}: rodzina opłakuje ${name}.`,
  ],
  weddingWreath: (house) => `Nad drzwiami ${house} wisi weselny wianek z jodłowej zieleni i wstążek.`,
  garlands: (n) => [
    `Na święto wiszą kolorowe girlandy na ${n} ${n === 1 ? "domu" : "domach"}.`,
    `Wieś stroi się: girlandy i wstążki na wielu domach.`,
  ],
  neglected: (house) => [
    `Na dachu ${house} rośnie mech, farba na okiennicach łuszczy się.`,
    `${house} wygląda na zaniedbany: mech na dachówkach, jedna okiennica wisi krzywo.`,
  ],
  decayingStory: (house, fam, occupied) =>
    `${house} widocznie popada w ruinę. ${occupied ? `Rodzina ${fam} nie ma pieniędzy na naprawę.` : "Nikt już w nim nie mieszka."}`,
  repairedStory: (fam, house) => [
    `Rodzina ${fam} naprawiła swój dom: dach załatany, okiennice znów wiszą prosto.`,
    `Przy ${house} słychać było młotki: dom znów jest w porządku.`,
  ],
  paintedStory: (fam, house) => [
    `Rodzina ${fam} odświeżyła dom farbą.`,
    `Nowa farba na ${house}: okiennice i drzwi lśnią świeżo pomalowane.`,
  ],
  flowersStory: (house) => `Przed oknami ${house} kwitną teraz skrzynki z kwiatami.`,
  signStory: (who, fam, pl, full) =>
    `${cap(full)} ${pl ? "wiszą" : "wisi"} teraz nad drzwiami ${who ? `domu ${who}` : `domu rodziny ${fam}`}.`,
  annexDone: (fam, done) => `Rodzina ${fam} ${done}.`,
  annexGrows: (house, done) => `${house} rośnie: rodzina ${done}.`,
  storeyStory: (house, fam) => `${house} dostał drugie piętro. Rodzina ${fam} ma teraz więcej miejsca.`,
  roofStory: (fam) => `Rodzina ${fam} zastąpiła stary dach ze strzechy dachem z dachówek.`,
  envyMemory: (fam) => `Rodzina ${fam} chwali się swoim domem. Skąd mają na to pieniądze?`,
  envyStory: (name, fam) => `${name} szepcze o odnowionym domu rodziny ${fam}.`,
  admireMemory: (fam) => `Dom rodziny ${fam} wyszedł przepięknie.`,
};

export const T = tx({ en, de, pl });
