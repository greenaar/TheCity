import { tx } from "../../shared/i18n.ts";
import type { Season } from "../../shared/protocol.ts";
const en = {
  btn: "Time-lapse", tip: "Watch the village grow, season by season", close: "Close (Esc)", play: "Play", pause: "Pause", slider: "Season",
  when: (s: Season, y: number): string => `${{ spring: "Spring", summer: "Summer", autumn: "Autumn", winter: "Winter" }[s]} of year ${y}`, people: (n: number, b: number): string => `${n} inhabitants · ${b} buildings`,
  few: "One picture is drawn every season. As soon as there are two, you can watch the village grow here.", fail: "The pictures could not be loaded.", quiet: "A quiet season.",
};
const de: typeof en = {
  btn: "Zeitraffer", tip: "Dem Dorf beim Wachsen zusehen, Jahreszeit für Jahreszeit", close: "Schließen (Esc)", play: "Abspielen", pause: "Anhalten", slider: "Jahreszeit",
  when: (s, y) => `${{ spring: "Frühling", summer: "Sommer", autumn: "Herbst", winter: "Winter" }[s]} im Jahr ${y}`, people: (n, b) => `Einwohner: ${n} · Gebäude: ${b}`,
  few: "In jeder Jahreszeit entsteht ein Bild. Sobald es zwei gibt, siehst du hier das Dorf wachsen.", fail: "Die Bilder ließen sich nicht laden.", quiet: "Eine ruhige Jahreszeit.",
};
const pl: typeof en = {
  btn: "Kronika mapy", tip: "Zobacz, jak wioska rośnie z każdą porą roku", close: "Zamknij (Esc)", play: "Odtwórz", pause: "Zatrzymaj", slider: "Pora roku",
  when: (s, y) => `${{ spring: "Wiosna", summer: "Lato", autumn: "Jesień", winter: "Zima" }[s]}, rok ${y}`, people: (n, b) => `Mieszkańcy: ${n} · Budynki: ${b}`,
  few: "Co porę roku powstaje jeden obraz. Gdy będą dwa, zobaczysz tu, jak wioska rośnie.", fail: "Nie udało się wczytać obrazów.", quiet: "Spokojna pora roku.",
};
export const T = tx({ en, de, pl });
