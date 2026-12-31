// Texts of illness and care (server/krankheit.ts), per language.
import { tx } from "../../shared/i18n.ts";

const en = {
  name: { cold: "a cold", stomach: "an upset stomach", fever: "fever", plague: "pestilence" },
  fell: { cold: "I have caught a cold.", stomach: "My stomach is upset. Was it the water?", fever: "I am burning with fever.", plague: "I have the pestilence. God help me." },
  outbreak: {
    cold: (_n: string) => "Coughing and sneezing in every other house: a cold is going round. Unpleasant, but nobody has to fear for their life.",
    stomach: (_n: string) => "Many are holding their stomachs: something in the water was not right.",
    fever: (n: string) => `A dangerous fever has broken out. ${n} was the first to take to bed. In a town this full it can spread quickly.`,
    plague: (n: string) => `Pestilence! ${n} was the first to fall ill. Whoever can, keeps away from the sick.`,
  },
  firstHealer: (who: string): string => `So many are coughing, and nobody knows about herbs. ${who} reads up on them and becomes healer.`,
  wave: (n: number) => `${n} people are sniffling or holding their stomachs. The healers have their hands full, but it is nothing serious.`,
  recovered: (who: string, what: string, care: boolean) => `${who} has survived ${what}${care ? ", thanks to good care" : ""}.`,
  over: (what: string, ill: number, dead: number, q: boolean) => `The village breathes again: ${what} is over. ${ill} fell ill, ${dead ? `${dead} died` : "nobody died"}.${q ? " The quarantine is lifted." : ""}`,
  bedWalk: "drags themselves home to bed", soup: "sips hot soup in bed",
  bed: { cold: "sweats out a cold", stomach: "lies down with a sore stomach", fever: "lies in bed with fever", plague: "lies gravely ill in bed" },
  nurseWalk: (n: string) => `hurries to the sickbed of ${n}`, nurseDo: (n: string) => `cares for ${n}`,
  note: (what: string, day: number, care: boolean) => `Ill: ${what}, day ${day}${care ? " · in a healer's care" : ""}`,
  motion: (n: number) => ({ title: "Shall the sick be put under quarantine?", yes: "close the houses of the sick and turn strangers away", no: "leave the houses and the road open", lage: `${n} people are seriously ill, and it is spreading. A quarantine slows the illness, but no caravan may enter while it lasts.` }),
  motionDone: (ok: boolean): string => ok ? "The houses of the sick are closed, strangers are turned away at the edge of the village." : "The houses stay open.",
};
const de: typeof en = {
  name: { cold: "Erkältung", stomach: "Magenverstimmung", fever: "Fieber", plague: "Pestilenz" },
  fell: { cold: "Ich habe mich erkältet.", stomach: "Mein Magen rebelliert. Lag es am Wasser?", fever: "Ich glühe vor Fieber.", plague: "Ich habe die Pestilenz. Gott steh mir bei." },
  outbreak: {
    cold: () => "In jedem zweiten Haus wird gehustet und geniest: Eine Erkältung geht um. Lästig, aber niemand muss um sein Leben fürchten.",
    stomach: () => "Viele halten sich den Bauch: Mit dem Wasser stimmte etwas nicht.",
    fever: (n) => `Ein gefährliches Fieber ist ausgebrochen. ${n} musste sich als Erstes hinlegen. In einem so vollen Ort breitet es sich schnell aus.`,
    plague: (n) => `Pestilenz! ${n} ist als Erstes erkrankt. Wer kann, hält sich von den Kranken fern.`,
  },
  firstHealer: (who) => `So viele husten, und niemand kennt sich mit Kräutern aus. ${who} nimmt sich der Kranken an und wird im Dorf nun für die Heilkunde gerufen.`,
  wave: (n) => `${n} Leute schniefen oder halten sich den Bauch. Die Heiler haben alle Hände voll zu tun, aber es ist nichts Ernstes.`,
  recovered: (who, what, care) => `${who} hat die Krankheit überstanden (${what})${care ? ", dank guter Pflege" : ""}.`,
  over: (what, ill, dead, q) => `Das Dorf atmet auf: Die Krankheit ist vorüber (${what}). Erkrankt: ${ill}, gestorben: ${dead || "niemand"}.${q ? " Die Quarantäne ist aufgehoben." : ""}`,
  bedWalk: "schleppt sich nach Hause ins Bett", soup: "löffelt heiße Suppe im Bett",
  bed: { cold: "schwitzt eine Erkältung aus", stomach: "liegt mit Bauchweh im Bett", fever: "liegt mit Fieber im Bett", plague: "liegt schwer krank im Bett" },
  nurseWalk: (n) => `eilt ans Krankenbett von ${n}`, nurseDo: (n) => `pflegt ${n}`,
  note: (what, day, care) => `Krank: ${what}, Tag ${day}${care ? " · wird gepflegt" : ""}`,
  motion: (n) => ({ title: "Sollen die Kranken unter Quarantäne?", yes: "die Häuser der Kranken schließen und Fremde abweisen", no: "Häuser und Straße offen lassen", lage: `${n} Menschen sind schwer krank, und es breitet sich aus. Eine Quarantäne bremst die Krankheit, aber solange sie gilt, darf keine Karawane herein.` }),
  motionDone: (ok) => ok ? "Die Häuser der Kranken sind geschlossen, Fremde werden am Dorfrand abgewiesen." : "Die Häuser bleiben offen.",
};
const pl: typeof en = {
  name: { cold: "przeziębienie", stomach: "rozstrój żołądka", fever: "gorączka", plague: "zaraza" },
  fell: { cold: "Złapało mnie przeziębienie.", stomach: "Boli mnie żołądek. Czy to przez wodę?", fever: "Trawi mnie gorączka.", plague: "Mam zarazę. Boże, dopomóż." },
  outbreak: {
    cold: () => "W co drugim domu kaszlą i kichają: krąży przeziębienie. Przykre, ale nikt nie musi bać się o życie.",
    stomach: () => "Wielu trzyma się za brzuch: z wodą było coś nie tak.",
    fever: (n) => `Wybuchła groźna gorączka. Pierwsza zachorowała osoba: ${n}. W tak ludnej osadzie może się szybko rozejść.`,
    plague: (n) => `Zaraza! Pierwsza zachorowała osoba: ${n}. Kto może, trzyma się z dala od chorych.`,
  },
  firstHealer: (who) => `Tylu ludzi kaszle, a nikt nie zna się na ziołach. ${who} zajmuje się chorymi i odtąd leczy we wsi.`,
  wave: (n) => `Kicha lub trzyma się za brzuch tyle osób: ${n}. Uzdrowiciele mają pełne ręce roboty, ale to nic poważnego.`,
  recovered: (who, what, care) => `${who} wraca do zdrowia (${what})${care ? ", dzięki dobrej opiece" : ""}.`,
  over: (what, ill, dead, q) => `Wieś oddycha z ulgą: choroba minęła (${what}). Chorych: ${ill}, zmarłych: ${dead || "nikt"}.${q ? " Kwarantanna zniesiona." : ""}`,
  bedWalk: "wlecze się do domu, do łóżka", soup: "popija w łóżku gorącą zupę",
  bed: { cold: "wypaca przeziębienie", stomach: "leży z bólem brzucha", fever: "leży w gorączce", plague: "leży ciężko chory(-a)" },
  nurseWalk: (n) => `spieszy do łóżka chorego: ${n}`, nurseDo: (n) => `opiekuje się chorym: ${n}`,
  note: (what, day, care) => `Choroba: ${what}, dzień ${day}${care ? " · pod opieką uzdrowiciela" : ""}`,
  motion: (n) => ({ title: "Czy objąć chorych kwarantanną?", yes: "zamknąć domy chorych i odsyłać obcych", no: "zostawić domy i drogę otwarte", lage: `Ciężko chorych: ${n}, a choroba się szerzy. Kwarantanna ją spowolni, ale póki trwa, nie wjedzie żadna karawana.` }),
  motionDone: (ok) => ok ? "Domy chorych zamknięto, obcych odsyła się na skraju wsi." : "Domy pozostają otwarte.",
};
export const T = tx({ en, de, pl });
