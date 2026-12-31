import { tx } from "../../shared/i18n.ts";

const en = {
  tier: ["modest (thatched roof)", "plain", "stately", "wealthy"],
  deco: { trauer: "mourning crepe", kranz: "wedding wreath", taufe: "christening wreath", girlande: "festive garlands" } as Record<string, string>,
  sign: {
    apothecary: "Bottle (apothecary)", bookbinder: "Book (bookbinder)", tailor: "Scissors (tailor)", goldsmith: "Ring (goldsmith)", hatter: "Hat (hat shop)", confectioner: "Cake (sweet shop)", clockmaker: "Clock face (clock shop)", chandler: "Candles (candle shop)", // [Town]
    schmied: "Horseshoe (smith)", baecker: "Pretzel (baker)", wirt: "Tavern sign", heiler: "Herb bundle (healing)", weber: "Spindle (weaver)",
    jaeger: "Antlers (hunter)", mueller: "Mill wheel (miller)", haendler: "Scales (merchant)", holz: "Crossed axes (woodcutter)", gelehrt: "Book (scholar)",
  } as Record<string, string>,
  cond: ["very good", "decent", "somewhat run down", "poor", "dilapidated"],
  head: "House history",
  family: "Family",
  built: "Built",
  builtIn: (y: number) => `in year ${y}`,
  beforeChronicle: "before the chronicle began",
  kind: "Type",
  plain: "plain",
  twoStorey: ", two storeys",
  sign_: "Sign",
  extrasLabel: "Improvements", extras: { dach: "new roof", ofen: "good stove", fenster: "big windows" }, roofLabel: "Roof", leak: "it rains in", decoLabel: "Decoration",
  work: "In progress",
  condition: "Condition",
  stamp: (y: number, d: number) => `Y${y} D${d}`,
  noChanges: "No changes yet.",
};
const de: typeof en = {
  tier: ["bescheiden (Strohdach)", "einfach", "stattlich", "wohlhabend"],
  deco: { trauer: "Trauerflor", kranz: "Hochzeitskranz", taufe: "Taufkranz", girlande: "Festgirlanden" },
  sign: {
    apothecary: "Flasche (Apotheke)", bookbinder: "Buch (Buchbinderei)", tailor: "Schere (Schneiderei)", goldsmith: "Ring (Goldschmiede)", hatter: "Hut (Hutladen)", confectioner: "Torte (Zuckerbäckerei)", clockmaker: "Zifferblatt (Uhrenladen)", chandler: "Kerzen (Kerzenladen)", // [Town]
    schmied: "Hufeisen (Schmied)", baecker: "Brezel (Bäcker)", wirt: "Wirtshausschild", heiler: "Kräuterbund (Heilkunde)", weber: "Spindel (Weber)",
    jaeger: "Hirschgeweih (Jäger)", mueller: "Mühlrad (Müller)", haendler: "Waage (Händler)", holz: "Gekreuzte Äxte (Holzfäller)", gelehrt: "Buch (Gelehrte)",
  },
  cond: ["sehr gut", "ordentlich", "etwas heruntergekommen", "schlecht", "baufällig"],
  head: "Hausgeschichte",
  family: "Familie",
  built: "Erbaut",
  builtIn: (y) => `im Jahr ${y}`,
  beforeChronicle: "vor Beginn der Chronik",
  kind: "Art",
  plain: "einfach",
  twoStorey: ", zweistöckig",
  sign_: "Zeichen",
  extrasLabel: "Verbessert", extras: { dach: "neues Dach", ofen: "guter Ofen", fenster: "große Fenster" }, roofLabel: "Dach", leak: "es regnet hinein", decoLabel: "Schmuck",
  work: "In Arbeit",
  condition: "Zustand",
  stamp: (y, d) => `J${y} T${d}`,
  noChanges: "Noch keine Veränderungen.",
};
const pl: typeof en = {
  tier: ["skromny (strzecha)", "prosty", "dostojny", "zamożny"],
  deco: { trauer: "kirowa krepa", kranz: "wieniec weselny", taufe: "wieniec chrzcielny", girlande: "świąteczne girlandy" },
  sign: {
    apothecary: "Butelka (apteka)", bookbinder: "Księga (introligatornia)", tailor: "Nożyce (pracownia krawiecka)", goldsmith: "Pierścień (pracownia złotnicza)", hatter: "Kapelusz (sklep z kapeluszami)", confectioner: "Tort (cukiernia)", clockmaker: "Tarcza zegara (sklep z zegarami)", chandler: "Świece (sklep ze świecami)", // [Town]
    schmied: "Podkowa (kowal)", baecker: "Precel (piekarz)", wirt: "Szyld karczmy", heiler: "Pęk ziół (zielarstwo)", weber: "Wrzeciono (tkacz)",
    jaeger: "Poroże (myśliwy)", mueller: "Koło młyńskie (młynarz)", haendler: "Waga (kupiec)", holz: "Skrzyżowane siekiery (drwal)", gelehrt: "Księga (uczony)",
  },
  cond: ["bardzo dobry", "przyzwoity", "nieco zaniedbany", "zły", "walący się"],
  head: "Historia domu",
  family: "Rodzina",
  built: "Wzniesiony",
  builtIn: (y) => `w roku ${y}`,
  beforeChronicle: "przed początkiem kroniki",
  kind: "Rodzaj",
  plain: "prosty",
  twoStorey: ", dwupiętrowy",
  sign_: "Znak",
  extrasLabel: "Ulepszenia", extras: { dach: "nowy dach", ofen: "dobry piec", fenster: "duże okna" }, roofLabel: "Dach", leak: "przecieka", decoLabel: "Ozdoba",
  work: "W trakcie",
  condition: "Stan",
  stamp: (y, d) => `R${y} D${d}`,
  noChanges: "Jeszcze bez zmian.",
};
export const T = tx({ en, de, pl });
