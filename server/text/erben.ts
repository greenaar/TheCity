// Texts of the heirlooms, trades and families (server/erben.ts), per language. Pieces come as noun phrases without a possessive.
import { tx } from "../../shared/i18n.ts";
type P = Record<"hammer" | "knife" | "quilt" | "book" | "fiddle" | "ring" | "chest" | "cup", string>;

const en = {
  piece: { hammer: "a hammer with an ash handle", knife: "a knife with a horn grip", quilt: "a quilt of a hundred patches", book: "a handwritten book", fiddle: "a fiddle", ring: "a silver ring", chest: "a carved chest", cup: "a pewter cup" } as P,
  made: (n: string, p: string): string => `${n} has made ${p}, finer than anything before. It shall stay in the family.`,
  passed: (p: string, from: string, to: string, k: number): string => `An heirloom changes hands: ${p}, from ${from} to ${to}${k > 1 ? `, the ${k === 2 ? "second" : k === 3 ? "third" : `${k}th`} time it is passed on` : ""}.`,
  passedMem: (p: string, from: string): string => `I keep ${p} that belonged to ${from}.`,
  grave: (n: string, p: string): string => `Nobody is left to inherit from ${n}. Into the grave goes ${p}.`,
  claim: (a: string, b: string, p: string, d: string): string => `${a} and ${b} both want what ${d} left behind: ${p}. The village court is to decide.`, why: "an heirloom",
  verdict: (h: string, w: string, l: string, p: string): string => `Judgement by ${h}: ${w} keeps the heirloom (${p}). ${l} leaves without a word.`,
  share: (h: string, a: string, b: string, p: string): string => `Judgement by ${h}: ${a} and ${b} shall keep it in turns, a year each (${p}). In the end they shake hands.`,
  lostMem: (p: string, w: string): string => `The court gave it to ${w}: ${p}. It should have been mine.`,
  workshop: (k: string, d: string): string => `${k} takes over the work of ${d}. The tools hang where they always hung.`,
  learnedAtHome: "I learned my trade at home, long before I knew it was one.",
  good: (f: string): string => `The name ${f} counts for something: whoever bears it gets credit at the market.`, bad: (f: string): string => `The name ${f} has a bad ring by now. Doors close a little faster.`,
  line: (p: string, m: string, y: number, past: string[]): string => `${p[0]!.toUpperCase()}${p.slice(1)}, made by ${m} in year ${y}${past.length ? `, later kept by ${past.join(", ")}` : ""}`,
};
const de: typeof en = {
  piece: { hammer: "ein Hammer mit Eschenstiel", knife: "ein Messer mit Horngriff", quilt: "eine Decke aus hundert Flicken", book: "ein handgeschriebenes Buch", fiddle: "eine Fiedel", ring: "ein Silberring", chest: "eine geschnitzte Truhe", cup: "ein Zinnbecher" },
  made: (n, p) => `Ein Meisterstück von ${n}: ${p}, schöner als alles zuvor. Das soll in der Familie bleiben.`,
  passed: (p, from, to, k) => `Ein Erbstück wechselt den Besitz: ${p}, von ${from} an ${to}${k > 1 ? ` (schon zum ${k}. Mal vererbt)` : ""}.`,
  passedMem: (p, from) => `Bei mir liegt ein Andenken an ${from}: ${p}.`,
  grave: (n, p) => `Niemand ist da, um ${n} zu beerben. Mit ins Grab kommt: ${p}.`,
  claim: (a, b, p, d) => `${a} und ${b} erheben beide Anspruch auf das Erbe von ${d}: ${p}. Das Dorfgericht soll entscheiden.`, why: "ein Erbstück",
  verdict: (h, w, l, p) => `${h} spricht das Urteil: ${w} behält das Erbstück (${p}). ${l} geht ohne ein Wort.`,
  share: (h, a, b, p) => `${h} spricht das Urteil: ${a} und ${b} verwahren es abwechselnd, jeweils ein Jahr (${p}). Am Ende geben sie sich die Hand.`,
  lostMem: (p, w) => `Das Gericht hat es ${w} zugesprochen: ${p}. Es hätte mir gehört.`,
  workshop: (k, d) => `${k} führt die Arbeit von ${d} weiter. Das Werkzeug hängt, wo es immer hing.`,
  learnedAtHome: "Mein Handwerk habe ich zu Hause gelernt, lange bevor ich wusste, dass es eines ist.",
  good: (f) => `Der Name ${f} gilt etwas: Wer ihn trägt, bekommt auf dem Markt Kredit.`, bad: (f) => `Der Name ${f} hat inzwischen einen schlechten Klang. Türen schließen sich ein wenig schneller.`,
  line: (p, m, y, past) => `${p[0]!.toUpperCase()}${p.slice(1)}, gefertigt von ${m} im Jahr ${y}${past.length ? `, später bei ${past.join(", ")}` : ""}`,
};
const pl: typeof en = {
  piece: { hammer: "młotek z jesionowym trzonkiem", knife: "nóż z rogową rękojeścią", quilt: "narzuta ze stu łatek", book: "ręcznie pisana księga", fiddle: "skrzypce", ring: "srebrny pierścień", chest: "rzeźbiona skrzynia", cup: "cynowy kubek" },
  made: (n, p) => `Mistrzowska praca, którą wykonuje ${n}: ${p}, piękniejsza niż wszystko dotąd. To ma zostać w rodzinie.`,
  passed: (p, from, to, k) => `Pamiątka rodzinna zmienia właściciela: ${p}. Poprzednio: ${from}, teraz: ${to}${k > 1 ? ` (dziedziczona już ${k}. raz)` : ""}.`,
  passedMem: (p, from) => `Mam w domu pamiątkę: ${p}. Kiedyś należała do kogoś bliskiego: ${from}.`,
  grave: (n, p) => `Nie ma nikogo, kto dziedziczy po zmarłej osobie: ${n}. Do grobu trafia: ${p}.`,
  claim: (a, b, p, d) => `${a} i ${b} chcą tego samego spadku (${p}). Zostawia go ${d}. Ma rozstrzygnąć sąd wioskowy.`, why: "pamiątka rodzinna",
  verdict: (h, w, l, p) => `Wyrok wydaje ${h}: pamiątkę (${p}) zatrzymuje ${w}. ${l} odchodzi bez słowa.`,
  share: (h, a, b, p) => `Wyrok wydaje ${h}: ${a} i ${b} będą ją przechowywać na zmianę, po roku (${p}). Na koniec podają sobie ręce.`,
  lostMem: (p, w) => `Sąd zdecydował, że dostaje to ${w}: ${p}. To powinno być moje.`,
  workshop: (k, d) => `${k} prowadzi dalej warsztat. Wcześniej pracuje tu ${d}, a narzędzia wiszą tam, gdzie zawsze.`,
  learnedAtHome: "Swojego fachu uczę się w domu od zawsze, na długo zanim wiem, że to fach.",
  good: (f) => `Nazwisko ${f} coś znaczy: kto je nosi, dostaje na targu kredyt.`, bad: (f) => `Nazwisko ${f} źle się już kojarzy. Drzwi zamykają się trochę szybciej.`,
  line: (p, m, y, past) => `${p[0]!.toUpperCase()}${p.slice(1)}, rok ${y}, wykonanie: ${m}${past.length ? `, potem: ${past.join(", ")}` : ""}`,
};
export const T = tx({ en, de, pl });
