import { tx } from "../../shared/i18n.ts";
const en = {
  btn: "Village book", tip: "The village's history: read it, print it, keep it", close: "Close (Esc)", open: "Open the whole book", openNote: "One page with a chapter for every year, maps, family trees and life stories. It can be printed or saved as a PDF.",
  star: "Keep an eye on this person", starOff: "Stop keeping an eye on this person", watched: "People you follow", none: "Nobody yet. Select a person and press the star.", noNews: "Nothing new.", gone: "no longer in the village",
  away: "While you were away", days: (n: number): string => `${n} village day${n === 1 ? "" : "s"} have gone by.`.replace("1 village day have", "1 village day has"), lately: "What happened lately", people: (n: number): string => `${n} people live in the village.`,
  born: (l: string[]): string => `Born: ${l.join(", ")}.`, died: (l: string[]): string => `Died: ${l.join(", ")}.`, left: (n: number): string => `${n} moved away.`, at: (y: number, d: number): string => `Y${y} D${d}`, fail: "The book could not be loaded.",
};
const de: typeof en = {
  btn: "Dorfbuch", tip: "Die Geschichte des Dorfes: lesen, drucken, aufheben", close: "Schließen (Esc)", open: "Das ganze Buch öffnen", openNote: "Eine Seite mit einem Kapitel für jedes Jahr, mit Karten, Stammbäumen und Lebensgeschichten. Sie lässt sich drucken oder als PDF speichern.",
  star: "Diese Person im Auge behalten", starOff: "Diese Person nicht mehr im Auge behalten", watched: "Wen du im Auge behältst", none: "Noch niemand. Wähle eine Person aus und drücke auf den Stern.", noNews: "Nichts Neues.", gone: "nicht mehr im Dorf",
  away: "Während du weg warst", days: (n) => n === 1 ? "Im Dorf ist ein Tag vergangen." : `Im Dorf sind ${n} Tage vergangen.`, lately: "Was zuletzt geschah", people: (n) => `Einwohner: ${n}.`,
  born: (l) => `Geboren: ${l.join(", ")}.`, died: (l) => `Gestorben: ${l.join(", ")}.`, left: (n) => `Fortgezogen: ${n}.`, at: (y, d) => `J${y} T${d}`, fail: "Das Buch ließ sich nicht laden.",
};
const pl: typeof en = {
  btn: "Księga wsi", tip: "Historia wsi: czytaj, drukuj, zachowaj", close: "Zamknij (Esc)", open: "Otwórz całą księgę", openNote: "Jedna strona z rozdziałem na każdy rok, mapami, drzewami rodzin i historiami życia. Można ją wydrukować lub zapisać jako PDF.",
  star: "Śledź losy tej osoby", starOff: "Przestań śledzić losy tej osoby", watched: "Czyje losy śledzisz", none: "Jeszcze niczyje. Wybierz osobę i naciśnij gwiazdkę.", noNews: "Nic nowego.", gone: "już nie we wsi",
  away: "Gdy cię nie było", days: (n) => `Dni, które minęły we wsi: ${n}.`, lately: "Co się ostatnio działo", people: (n) => `Mieszkańcy: ${n}.`,
  born: (l) => `Urodzenia: ${l.join(", ")}.`, died: (l) => `Zgony: ${l.join(", ")}.`, left: (n) => `Wyprowadzki: ${n}.`, at: (y, d) => `R${y} D${d}`, fail: "Nie udało się wczytać księgi.",
};
export const T = tx({ en, de, pl });
