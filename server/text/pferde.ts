// Texts of the horses, wagons and journeys (server/pferde.ts), per language.
import { tx } from "../../shared/i18n.ts";
type K = "trade" | "idea" | "friend" | "quarrel" | "news";
type M = { title: string; yes: string; no: string; lage: string };

const en = {
  foal: "A foal stands on shaky legs in the straw. Half the village comes to look.",
  sold: (n: number, c: number): string => `${n} horse${n === 1 ? " is" : "s are"} more than the farms can feed. They are sold for ${c} coins.`,
  wright: (n: string): string => `Horses need wagons: ${n} now also works as cartwright.`,
  wagon: (n: string, k: number): string => k === 1 ? `${n} has built the first horse-drawn wagon. The children run behind it all the way to the mill.` : `${n} rolls another wagon out of the workshop. The village now has ${k}.`,
  leave: (a: string, b: string, t: string): string => `${a} and ${b} saddle two horses and ride to ${t}.`, leaveMem: (t: string): string => `We are riding to ${t}.`,
  walk: (t: string): string => `sets out for ${t}`, away: (t: string): string => `is away in ${t}`, homeMem: (t: string): string => `I have been to ${t} and seen how others live.`,
  home: (a: string, b: string | undefined, t: string, k: K): string => `${b ? `${a} and ${b} are` : `${a} is`} back from ${t}. ${({ trade: "The purse is fuller than before: they pay well there.", idea: "People there do some things quite differently, and that gets the village thinking.", friend: "They were taken in like relatives there, and the town now thinks better of us.", quarrel: "There was a quarrel at the inn there, and nobody parted in peace.", news: "For evenings on end there is something to tell at the inn." } as Record<K, string>)[k]}`,
  motion: (c: number): M => ({ title: "Shall we buy two draught horses?", yes: "buy the horses", no: "stay with the oxen", lage: `Horses pull faster than oxen, plough more in a day and carry riders to the neighbours. A pair costs ${c} coins.` }),
  yes: "Two draught horses move into the barns.", no: "The oxen will do.", poor: "The treasury has got too empty for horses.",
  note: (t: string, d: number): string => `Travelling to ${t}, back in ${d} day${d === 1 ? "" : "s"}`, noteWright: "Cartwright of the village",
};
const de: typeof en = {
  foal: "Ein Fohlen steht auf wackligen Beinen im Stroh. Das halbe Dorf kommt schauen.",
  sold: (n, c) => `Die Höfe können nicht alle Pferde füttern. Verkauft: ${n}, für ${c} Taler.`,
  wright: (n) => `Pferde brauchen Wagen: ${n} baut sie nun in der eigenen Werkstatt.`,
  wagon: (n, k) => k === 1 ? `${n} hat den ersten Pferdewagen gebaut. Die Kinder laufen bis zur Mühle hinterher.` : `${n} rollt einen weiteren Wagen aus der Werkstatt. Das Dorf hat nun ${k}.`,
  leave: (a, b, t) => `${a} und ${b} satteln zwei Pferde und reiten nach ${t}.`, leaveMem: (t) => `Wir reiten nach ${t}.`,
  walk: (t) => `bricht nach ${t} auf`, away: (t) => `ist in ${t}`, homeMem: (t) => `Ich war in ${t} und habe gesehen, wie andere leben.`,
  home: (a, b, t, k) => `${b ? `${a} und ${b} sind` : `${a} ist`} aus ${t} zurück. ${({ trade: "Der Beutel ist voller als vorher: Dort wird gut gezahlt.", idea: "Dort macht man manches ganz anders, und das gibt dem Dorf zu denken.", friend: "Die Aufnahme dort war herzlich wie bei Verwandten, und die Stadt denkt nun besser von uns.", quarrel: "Im Wirtshaus dort gab es Streit, und man schied nicht in Frieden.", news: "Abendelang gibt es nun im Wirtshaus etwas zu erzählen." })[k]}`,
  motion: (c) => ({ title: "Sollen wir zwei Zugpferde kaufen?", yes: "die Pferde kaufen", no: "bei den Ochsen bleiben", lage: `Pferde ziehen schneller als Ochsen, pflügen mehr am Tag und tragen Reiter zu den Nachbarn. Ein Paar kostet ${c} Taler.` }),
  yes: "Zwei Zugpferde ziehen in die Ställe ein.", no: "Die Ochsen genügen.", poor: "Die Kasse ist inzwischen zu leer für Pferde.",
  note: (t, d) => `Auf Reisen nach ${t}, zurück in ${d === 1 ? "einem Tag" : `${d} Tagen`}`, noteWright: "Baut die Wagen des Dorfes",
};
const pl: typeof en = {
  foal: "Źrebię stoi na chwiejnych nogach w słomie. Pół wsi przychodzi popatrzeć.",
  sold: (n, c) => `Gospodarstwa nie wyżywią tylu koni. Sprzedano koni: ${n}, za monety: ${c}.`,
  wright: (n) => `Konie potrzebują wozów: ${n} zajmuje się teraz także ich budową.`,
  wagon: (n, k) => k === 1 ? `Pierwszy konny wóz jest gotowy, a buduje go ${n}. Dzieci biegną za nim aż do młyna.` : `Z warsztatu wyjeżdża kolejny wóz, buduje go ${n}. Wozy we wsi: ${k}.`,
  leave: (a, b, t) => `${a} i ${b} siodłają dwa konie i jadą do miasta ${t}.`, leaveMem: (t) => `Jedziemy do miasta ${t}.`,
  walk: (t) => `wyrusza do miasta ${t}`, away: (t) => `przebywa w mieście ${t}`, homeMem: (t) => `Znam już miasto ${t} i wiem, jak żyją inni.`,
  home: (a, b, t, k) => `Powrót z miasta ${t}: ${b ? `${a} i ${b}` : a}. ${({ trade: "Sakiewka jest pełniejsza niż przedtem: dobrze tam płacą.", idea: "Tam wiele rzeczy robi się zupełnie inaczej i wieś ma o czym myśleć.", friend: "Przyjęto ich tam jak krewnych, a miasto myśli o nas lepiej.", quarrel: "W tamtejszej gospodzie doszło do kłótni i nikt nie rozstał się w zgodzie.", news: "Przez wiele wieczorów jest co opowiadać w gospodzie." })[k]}`,
  motion: (c) => ({ title: "Czy kupić dwa konie pociągowe?", yes: "kupić konie", no: "zostać przy wołach", lage: `Konie ciągną szybciej niż woły, orzą więcej w ciągu dnia i niosą jeźdźców do sąsiadów. Para kosztuje ${c} monet.` }),
  yes: "Dwa konie pociągowe trafiają do obór.", no: "Woły wystarczą.", poor: "W kasie jest już za mało na konie.",
  note: (t, d) => `W podróży do miasta ${t}, powrót za ${d} ${d === 1 ? "dzień" : "dni"}`, noteWright: "Buduje wozy dla wsi",
};
export const T = tx({ en, de, pl });
