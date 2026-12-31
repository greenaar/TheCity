import { tx } from "../../shared/i18n.ts";
const en = { lift: "Lift the roof", close: "Put the roof back", treasures: "Treasures in the house" };
const de: typeof en = { lift: "Dach abnehmen", close: "Dach wieder aufsetzen", treasures: "Schätze im Haus" };
const pl: typeof en = { lift: "Zdejmij dach", close: "Załóż dach z powrotem", treasures: "Skarby w domu" };
export const T = tx({ en, de, pl });
