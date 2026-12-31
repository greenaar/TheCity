// Texts about abandoned houses (server/leerstand.ts), per language.
import { tx } from "../../shared/i18n.ts";

const en = {
  empty: (house: string) => `Nobody has lived in ${house} for a long time. The shutters hang crooked, grass grows over the flower beds – the house is abandoned. Whoever wants it may have it.`,
  ruin: (house: string) => `${house} is falling into ruin: there is a hole in the roof, and birds nest in the parlour.`,
  logEmpty: "abandoned",
  logClaimed: (names: string) => `claimed by ${names}`,
  claimYoung: (names: string, multi: boolean, house: string) => `Out of the parental home at last: ${names} ${multi ? "claim" : "claims"} abandoned ${house} and ${multi ? "set" : "sets"} about repairing it.`,
  claimNew: (names: string, multi: boolean, house: string) => `There is light in the windows of ${house} again: ${names} ${multi ? "have" : "has"} claimed the abandoned house and ${multi ? "are" : "is"} repairing it.`,
  mem: (house: string) => `${house} stood empty – now it is our home.`,
  and: "and",
};
const de: typeof en = {
  empty: (house) => `In ${house} wohnt schon lange niemand mehr. Die Läden hängen schief, Gras wächst über die Blumenbeete – das Haus ist verlassen. Wer es haben will, darf es haben.`,
  ruin: (house) => `${house} verfällt zur Ruine: Im Dach klafft ein Loch, und in der Stube nisten Vögel.`,
  logEmpty: "verlassen",
  logClaimed: (names) => `übernommen von ${names}`,
  claimYoung: (names, multi, house) => `Endlich raus aus dem Elternhaus: ${names} ${multi ? "übernehmen" : "übernimmt"} das verlassene ${house} und ${multi ? "machen" : "macht"} sich ans Ausbessern.`,
  claimNew: (names, multi, house) => `In den Fenstern von ${house} brennt wieder Licht: ${names} ${multi ? "haben" : "hat"} das verlassene Haus übernommen und ${multi ? "bessern" : "bessert"} es aus.`,
  mem: (house) => `${house} stand leer – jetzt ist es unser Zuhause.`,
  and: "und",
};
const pl: typeof en = {
  empty: (house) => `${house}: od dawna nikt tu nie mieszka. Okiennice wiszą krzywo, trawa zarasta grządki – dom jest opuszczony. Kto chce, może go zająć.`,
  ruin: (house) => `${house} popada w ruinę: w dachu zieje dziura, a w izbie gniazdują ptaki.`,
  logEmpty: "opuszczony",
  logClaimed: (names) => `nowi mieszkańcy: ${names}`,
  claimYoung: (names, multi, house) => `Nareszcie na swoim: ${names} ${multi ? "zajmują" : "zajmuje"} opuszczony dom (${house}) i ${multi ? "zabierają" : "zabiera"} się do naprawy.`,
  claimNew: (names, multi, house) => `W oknach znów świeci się światło (${house}): ${names} ${multi ? "zajmują" : "zajmuje"} opuszczony dom i ${multi ? "naprawiają" : "naprawia"} go.`,
  mem: (house) => `${house} stał pusty – teraz to nasz dom.`,
  and: "i",
};
export const T = tx({ en, de, pl });
