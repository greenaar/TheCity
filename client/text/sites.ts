import { tx } from "../../shared/i18n.ts";

const en = {
  farm: { cows: "Cows", sheep: "Sheep", horses: "Horses", land: "Fields", landLine: (n: number) => `${n} plots nearby`, crop: "On the fields", state: { b: "fallow", p: "ploughed", s: "sown", g: "sprouting", h: "standing tall", r: "ripe grain", v: "ripe vegetables", f: "rotting", x: "stubble", w: "resting" } as Record<string, string> },
  btn: { mine: "To the Mine", kiln: "To the Charcoal Stack", smelter: "To the Smelting Furnace" },
  inside: "inside",
  here: "here",
  onTheWay: "on the way",
  phase: { schichten: "Wood is being stacked for the charcoal stack", brennt: "The charcoal stack smoulders under its earth cover", kuehlt: "The charcoal stack is cooling" } as Record<string, string>,
  now: "Right now",
  mineNow: (at: number, full: boolean) =>
    at
      ? full
        ? `${at === 1 ? "One person is shoring up" : `${at} people are shoring up`} the gallery – the ore store is full`
        : `${at === 1 ? "One person is digging" : `${at} people are digging`} in the gallery, the windlass hauls up ore`
      : "The mine is idle",
  oreStock: "Ore in store",
  oreFull: " – store full, only shoring up",
  miners: "Miners",
  route: "Route",
  routeText: "Ox carts bring the ore to the smelting furnace at the smithy",
  kilnNow: (phaseText: string, days: number | undefined, fire: boolean) => `${phaseText}${days !== undefined ? ` (about ${days} day${days === 1 ? "" : "s"} to go)` : ""}${fire ? " – it has burnt through!" : ""}`,
  noKiln: "No charcoal stack",
  woodAtSite: "Wood at the site",
  woodLine: (n: number, layering: boolean) => `${n}${layering ? " (the stack is lit at 60)" : ""}`,
  charcoal: "Charcoal",
  baskets: (n: number) => `${n} baskets in store`,
  charcoalers: "Charcoal burners",
  smelterOn: "The smelting furnace glows: ore and charcoal are being smelted into an iron bloom",
  smelterOff: "The furnace is cold",
  supply: "Supply",
  supplyLine: (ore: number, coal: number, iron: number) => `${ore} ore · ${coal} charcoal · ${iron} iron`,
  recipe: "Recipe",
  recipeText: "2 ore + 2 charcoal make 1 iron",
  workers: "Workers",
  nobody: "Nobody is working here.",
  subMine: "Ore mine with windlass",
  subKiln: "Charcoal kiln with charcoal stack",
  subSmelter: "Smelting furnace of the smithy",
  subLine: (what: string, n: number) => `${what} · ${n} at work`,
};
const de: typeof en = {
  farm: { cows: "Kühe", sheep: "Schafe", horses: "Pferde", land: "Felder", landLine: (n) => `${n} Stück Land in der Nähe`, crop: "Auf den Feldern", state: { b: "brach", p: "gepflügt", s: "gesät", g: "keimt", h: "steht hoch", r: "reifes Korn", v: "reifes Gemüse", f: "verfault", x: "Stoppeln", w: "ruht" } },
  btn: { mine: "Zur Grube", kiln: "Zum Meiler", smelter: "Zum Schmelzofen" },
  inside: "drinnen",
  here: "hier",
  onTheWay: "unterwegs",
  phase: { schichten: "Holz wird zum Meiler aufgeschichtet", brennt: "Der Meiler schwelt unter der Erddecke", kuehlt: "Der Meiler kühlt aus" },
  now: "Gerade",
  mineNow: (at, full) =>
    at
      ? full
        ? `${at === 1 ? "Eine Person sichert" : `${at} Leute sichern`} den Stollen – das Erzlager ist voll`
        : `${at === 1 ? "Eine Person hackt" : `${at} Leute hacken`} im Stollen, die Haspel fördert Erz`
      : "Die Grube ruht",
  oreStock: "Erz auf Lager",
  oreFull: " – Lager voll, es wird nur gesichert",
  miners: "Bergleute",
  route: "Weg",
  routeText: "Ochsenkarren bringen das Erz zum Schmelzofen an der Schmiede",
  kilnNow: (phaseText, days, fire) => `${phaseText}${days !== undefined ? ` (noch etwa ${days} Tage)` : ""}${fire ? " – er ist durchgebrannt!" : ""}`,
  noKiln: "Kein Meiler",
  woodAtSite: "Holz am Platz",
  woodLine: (n, layering) => `${n}${layering ? " (ab 60 wird der Meiler entzündet)" : ""}`,
  charcoal: "Holzkohle",
  baskets: (n) => `${n} Körbe im Lager`,
  charcoalers: "Köhler",
  smelterOn: "Der Schmelzofen glüht: Erz und Holzkohle werden zu einer Eisenluppe geschmolzen",
  smelterOff: "Der Ofen ist kalt",
  supply: "Vorrat",
  supplyLine: (ore, coal, iron) => `${ore} Erz · ${coal} Holzkohle · ${iron} Eisen`,
  recipe: "Rezept",
  recipeText: "2 Erz + 2 Holzkohle ergeben 1 Eisen",
  workers: "Arbeiter",
  nobody: "Niemand arbeitet hier.",
  subMine: "Erzgrube mit Haspel",
  subKiln: "Köhlerei mit Kohlenmeiler",
  subSmelter: "Schmelzofen der Schmiede",
  subLine: (what, n) => `${what} · ${n} bei der Arbeit`,
};
const pl: typeof en = {
  farm: { cows: "Krowy", sheep: "Owce", horses: "Konie", land: "Pola", landLine: (n) => `poletka w pobliżu: ${n}`, crop: "Na polach", state: { b: "ugór", p: "zaorane", s: "obsiane", g: "kiełkuje", h: "stoi wysoko", r: "dojrzałe zboże", v: "dojrzałe warzywa", f: "gnije", x: "ściernisko", w: "odpoczywa" } },
  btn: { mine: "Do kopalni", kiln: "Do kopca węglowego", smelter: "Do pieca hutniczego" },
  inside: "w środku",
  here: "tutaj",
  onTheWay: "w drodze",
  phase: { schichten: "Na kopcu węglowym układa się drewno", brennt: "Kopiec węglowy tli się pod ziemną przykrywą", kuehlt: "Kopiec węglowy stygnie" },
  now: "Właśnie",
  mineNow: (at, full) =>
    at
      ? full
        ? `${at === 1 ? "Jedna osoba umacnia" : `${at} ${at % 10 >= 2 && at % 10 <= 4 && !(at % 100 >= 12 && at % 100 <= 14) ? "osoby umacniają" : "osób umacnia"}`} sztolnię – skład rudy jest pełny`
        : `${at === 1 ? "Jedna osoba kopie" : `${at} ${at % 10 >= 2 && at % 10 <= 4 && !(at % 100 >= 12 && at % 100 <= 14) ? "osoby kopią" : "osób kopie"}`} w sztolni, kołowrót wynosi rudę`
      : "Kopalnia odpoczywa",
  oreStock: "Ruda w magazynie",
  oreFull: " – skład pełny, tylko umacnianie",
  miners: "Górnicy",
  route: "Droga",
  routeText: "Wozy z wołami wiozą rudę do pieca hutniczego przy kuźni",
  kilnNow: (phaseText, days, fire) => `${phaseText}${days !== undefined ? ` (jeszcze około ${days} ${days === 1 ? "dzień" : "dni"})` : ""}${fire ? " – przepalił się!" : ""}`,
  noKiln: "Brak kopca węglowego",
  woodAtSite: "Drewno na miejscu",
  woodLine: (n, layering) => `${n}${layering ? " (od 60 kopiec zostaje podpalony)" : ""}`,
  charcoal: "Węgiel drzewny",
  baskets: (n) => `${n} ${n === 1 ? "kosz" : n % 10 >= 2 && n % 10 <= 4 && !(n % 100 >= 12 && n % 100 <= 14) ? "kosze" : "koszy"} w magazynie`,
  charcoalers: "Węglarze",
  smelterOn: "Piec hutniczy żarzy się: ruda i węgiel drzewny są przetapiane w żelazną kluczkę",
  smelterOff: "Piec jest zimny",
  supply: "Zapas",
  supplyLine: (ore, coal, iron) => `${ore} rudy · ${coal} węgla drzewnego · ${iron} żelaza`,
  recipe: "Przepis",
  recipeText: "2 rudy + 2 węgla drzewnego dają 1 żelaza",
  workers: "Robotnicy",
  nobody: "Nikt tu nie pracuje.",
  subMine: "Kopalnia rudy z kołowrotem",
  subKiln: "Węglarnia z kopcem węglowym",
  subSmelter: "Piec hutniczy kuźni",
  subLine: (what, n) => `${what} · ${n} przy pracy`,
};
export const T = tx({ en, de, pl });
