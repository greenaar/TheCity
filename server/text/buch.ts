// Texts of the village book (server/buch.ts), per language.
import { tx } from "../../shared/i18n.ts";
const en = {
  title: "The Village Book", sub: (y: number, n: number): string => `Written down season by season, up to year ${y}. ${n} people live in the village.`, print: "Print or save as PDF",
  year: (y: number): string => `Year ${y}`, season: ["Spring", "Summer", "Autumn", "Winter"], now: (s: string): string => `${s}, still unfinished`,
  sum: (n: number, b: number, d: number): string => `${n} people. Born: ${b}. Died: ${d}.`, laws: (l: string[]): string => `Newly understood: ${l.join("; ")}.`, built: (l: string[]): string => `Newly built: ${l.join(", ")}.`,
  map: (y: number, n: number, b: number): string => `The village in year ${y}: ${n} people, ${b} buildings`, families: "Families", people: "People and their stories", gone: "In memory of",
};
const de: typeof en = {
  title: "Das Dorfbuch", sub: (y, n) => `Aufgeschrieben Jahreszeit für Jahreszeit, bis ins Jahr ${y}. Einwohner: ${n}.`, print: "Drucken oder als PDF speichern",
  year: (y) => `Jahr ${y}`, season: ["Frühling", "Sommer", "Herbst", "Winter"], now: (s) => `${s}, noch nicht zu Ende`,
  sum: (n, b, d) => `Einwohner: ${n}. Geboren: ${b}. Gestorben: ${d}.`, laws: (l) => `Neu verstanden: ${l.join("; ")}.`, built: (l) => `Neu gebaut: ${l.join(", ")}.`,
  map: (y, n, b) => `Das Dorf im Jahr ${y}. Einwohner: ${n}, Gebäude: ${b}`, families: "Familien", people: "Menschen und ihre Geschichten", gone: "Zum Andenken an",
};
const pl: typeof en = {
  title: "Księga wsi", sub: (y, n) => `Spisywana pora po porze, aż do roku ${y}. Mieszkańcy: ${n}.`, print: "Drukuj lub zapisz jako PDF",
  year: (y) => `Rok ${y}`, season: ["Wiosna", "Lato", "Jesień", "Zima"], now: (s) => `${s}, jeszcze trwa`,
  sum: (n, b, d) => `Mieszkańcy: ${n}. Urodzenia: ${b}. Zgony: ${d}.`, laws: (l) => `Nowa wiedza: ${l.join("; ")}.`, built: (l) => `Nowe budowle: ${l.join(", ")}.`,
  map: (y, n, b) => `Wieś w roku ${y}. Mieszkańcy: ${n}, budynki: ${b}`, families: "Rodziny", people: "Ludzie i ich historie", gone: "Ku pamięci",
};
export const T = tx({ en, de, pl });
