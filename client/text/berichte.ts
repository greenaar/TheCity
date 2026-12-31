import { tx } from "../../shared/i18n.ts";
import type { Bericht } from "../../shared/protocol.ts";

const plural = (n: number, one: string, few: string, many: string) => n === 1 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? few : many;

const en = {
  btnTitle: "Season reports: what is new in the village",
  btnLabel: "Reports",
  barTitle: "Season reports · What is new in the village",
  mdTitle: "Open the report as Markdown (for Discord)", md: "Markdown",
  closeTitle: "Close (Esc)",
  retrospective: "Retrospective",
  stocktaking: " · Stocktaking",
  /** tag word shown on an item (wire values neu | weg | plus | minus) */
  tag: { neu: "new", weg: "gone", plus: "▲", minus: "▼" } as Record<string, string>,
  empty: "There is no report yet. One appears at the end of every season.",
  gStatus: {
    regel: "What came up most in the conversations of this season.",
    ausstehend: "The conversations are still being evaluated …",
    aus: "Without AI there is no evaluation of the conversations – only the keyword count.",
    keine: "No or too few conversation logs from this period.",
    fehler: "The AI evaluation failed.",
    ki: "Nothing new in the talk.",
  } as Record<Bericht["gerede"]["status"], string>,
  inConv: (n: number) => `in ${n} conversation${n === 1 ? "" : "s"}`,
  keywords: (dialogues: number) => `<b>Keywords</b> <i>(conversations mentioning them, out of ${dialogues})</i>:`,
  liveFoot: `Live report, regenerated from the simulation every time it is opened · <a href="/reports/wesen.md" target="_blank">as text</a>`,
  talkTitle: "What the village is talking about",
  talkSub: "Only talk – these things do not (yet) exist in the simulation. They come from the conversations written by the AI.",
  foot: (introAi: boolean, kiTalk: boolean, id: string) =>
    `Generated from the simulation${introAi ? " · Introduction and evaluation of the talk with Nemotron" : kiTalk ? " · Evaluation of the talk with Nemotron" : ""} · File: data/reports/${id}.md`,
};
const de: typeof en = {
  btnTitle: "Berichte jeder Jahreszeit: was es im Dorf Neues gibt",
  btnLabel: "Berichte",
  barTitle: "Berichte jeder Jahreszeit · Neuerungen im Dorf",
  mdTitle: "Bericht als Markdown öffnen (für Discord)", md: "Markdown",
  closeTitle: "Schließen (Esc)",
  retrospective: "Rückblick",
  stocktaking: " · Bestandsaufnahme",
  tag: { neu: "neu", weg: "weg", plus: "▲", minus: "▼" },
  empty: "Noch gibt es keinen Bericht. Am Ende jeder Jahreszeit erscheint einer.",
  gStatus: {
    regel: "Was in den Gesprächen dieser Jahreszeit am häufigsten vorkam.",
    ausstehend: "Die Auswertung der Gespräche läuft noch …",
    aus: "Ohne KI keine Auswertung der Gespräche – nur die Stichwortzählung.",
    keine: "Keine oder zu wenige Gesprächsprotokolle aus diesem Zeitraum.",
    fehler: "Die KI-Auswertung ist fehlgeschlagen.",
    ki: "Nichts Neues im Gerede.",
  },
  inConv: (n) => `in ${n} Gespräch${n === 1 ? "" : "en"}`,
  keywords: (dialogues) => `<b>Stichworte</b> <i>(Gespräche mit Erwähnung, von ${dialogues})</i>:`,
  liveFoot: `Laufender Bericht, bei jedem Öffnen neu aus der Simulation erstellt · <a href="/reports/wesen.md" target="_blank">als Text</a>`,
  talkTitle: "Worüber das Dorf spricht",
  talkSub: "Nur im Gerede – diese Dinge gibt es in der Simulation (noch) nicht. Sie stammen aus den von der KI geschriebenen Gesprächen.",
  foot: (introAi, kiTalk, id) =>
    `Aus der Simulation erstellt${introAi ? " · Einleitung und Gerede-Auswertung mit Nemotron" : kiTalk ? " · Gerede-Auswertung mit Nemotron" : ""} · Datei: data/reports/${id}.md`,
};
const pl: typeof en = {
  btnTitle: "Raporty kwartalne: co nowego we wsi",
  btnLabel: "Raporty",
  barTitle: "Raporty kwartalne · Nowości we wsi",
  mdTitle: "Otwórz raport jako Markdown (dla Discorda)", md: "Markdown",
  closeTitle: "Zamknij (Esc)",
  retrospective: "Retrospekcja",
  stocktaking: " · Inwentaryzacja",
  tag: { neu: "nowe", weg: "zniknęło", plus: "▲", minus: "▼" },
  empty: "Nie ma jeszcze raportu. Pojawia się on na końcu każdej pory roku.",
  gStatus: {
    regel: "Co najczęściej wracało w rozmowach tej pory roku.",
    ausstehend: "Rozmowy są wciąż oceniane …",
    aus: "Bez AI nie ma oceny rozmów – jest tylko zliczanie słów kluczowych.",
    keine: "Brak lub zbyt mało protokołów rozmów z tego okresu.",
    fehler: "Ocena przez AI nie powiodła się.",
    ki: "Nic nowego w gadaninie.",
  },
  inConv: (n) => `w ${n} ${plural(n, "rozmowie", "rozmowach", "rozmowach")}`,
  keywords: (dialogues) => `<b>Słowa kluczowe</b> <i>(rozmowy z ich wzmianką, z ${dialogues})</i>:`,
  liveFoot: `Raport na żywo, generowany z symulacji przy każdym otwarciu · <a href="/reports/wesen.md" target="_blank">jako tekst</a>`,
  talkTitle: "O czym mówi wieś",
  talkSub: "Tylko gadanina – tych rzeczy (jeszcze) nie ma w symulacji. Pochodzą z rozmów spisanych przez AI.",
  foot: (introAi, kiTalk, id) =>
    `Wygenerowano z symulacji${introAi ? " · Wstęp i ocena gadaniny przez Nemotron" : kiTalk ? " · Ocena gadaniny przez Nemotron" : ""} · Plik: data/reports/${id}.md`,
};
export const T = tx({ en, de, pl });
