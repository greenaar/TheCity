// Text of server/forst.ts (felling, replanting, forester), per language.
import { tx } from "../../shared/i18n.ts";

const en = {
  forester: { m: "forester", f: "forester" },
  walk: "goes into the forest",
  plant: ["plants beech saplings", "sets young oaks between the stumps", "digs holes for young spruces"],
  tend: ["frees young trees from bramble", "ties saplings to their stakes", "marks the trees that may be felled"],
  spreads: "The forest is on the move: at its edge, where nobody mows or grazes, young oaks and pines are growing in the old meadows.",
  thin: "The woodcutters have to walk ever farther: around the village there are more stumps than trees.",
  recovered: "Where stumps stood a few years ago, a young forest is growing. The woodcutters find good timber nearby again.",
  takesOffice: (name: string) => ` ${name} becomes the village forester.`,
  needForester: " Now the village needs a forester.",
};
const de: typeof en = {
  forester: { m: "Förster", f: "Försterin" },
  walk: "geht in den Wald",
  plant: ["pflanzt junge Buchen", "setzt junge Eichen zwischen die Stümpfe", "gräbt Löcher für junge Fichten"],
  tend: ["befreit junge Bäume von Brombeeren", "bindet Setzlinge an ihre Pfähle", "zeichnet die Bäume an, die gefällt werden dürfen"],
  spreads: "Der Wald rückt vor: An seinem Rand, wo niemand mäht oder weidet, wachsen junge Eichen und Kiefern auf den alten Wiesen.",
  thin: "Die Holzfäller müssen immer weiter gehen: Rund ums Dorf stehen mehr Stümpfe als Bäume.",
  recovered: "Wo vor ein paar Jahren Stümpfe standen, wächst junger Wald. Die Holzfäller finden wieder gutes Holz in der Nähe.",
  takesOffice: (name) => ` Das Forstamt übernimmt ${name}.`,
  needForester: " Jetzt braucht das Dorf einen Förster.",
};
const pl: typeof en = {
  forester: { m: "leśniczy", f: "leśniczyni" },
  walk: "idzie do lasu",
  plant: ["sadzi młode buki", "sadzi młode dęby między pniakami", "kopie dołki pod młode świerki"],
  tend: ["uwalnia młode drzewka od jeżyn", "przywiązuje sadzonki do palików", "znaczy drzewa, które wolno ściąć"],
  spreads: "Las rusza naprzód: na jego skraju, gdzie nikt nie kosi ani nie wypasa, na dawnych łąkach rosną młode dęby i sosny.",
  thin: "Drwale muszą chodzić coraz dalej: wokół wsi jest więcej pniaków niż drzew.",
  recovered: "Tam, gdzie kilka lat temu stały pniaki, rośnie młody las. Drwale znów znajdują dobre drewno w pobliżu.",
  takesOffice: (name) => ` Opiekę nad lasem obejmuje ${name}.`,
  needForester: " Teraz wieś potrzebuje leśniczego.",
};
export const T = tx({ en, de, pl });
