// Texts about foster children and the care of the old (server/fuersorge.ts), per language.
import { tx } from "../../shared/i18n.ts";
type How = "kin" | "heart" | "paid";

const en = {
  taken: (ks: string[], by: string, how: How): string => `${ks.join(", ")} ${ks.length > 1 ? "have" : "has"} nobody left at home. ${{ kin: `${by}, one of the family, takes ${ks.length > 1 ? "them" : "the child"} in.`, heart: `${by} is not related, but opens the door all the same: "There is a place at our table."`, paid: `Nobody comes forward, so the council pays ${by} for bed and board.` }[how]}`,
  takenMem: (by: string): string => `Now I live with ${by}.`, tookMem: (ks: string): string => `We have taken in ${ks}.`,
  lookedAway: (n: string, ks: string[]): string => `${n} is the next of kin and did not want ${ks.join(", ")}. People remember that.`,
  noMore: (by: string, k: string): string => `${by} sends the council's money for ${k} back: "You don't get paid for your own family."`,
  goodMem: (by: string): string => `${by} raised me like an own child.`, badMem: (by: string): string => `At ${by}'s I was just one more mouth to feed.`,
  grownGood: (k: string, by: string): string => `${k} is grown up and still says "home" when talking about the house of ${by}.`, grownBad: (k: string, by: string): string => `${k} is grown up and leaves the table of ${by} without looking back.`,
  movesIn: (a: string, k: string): string => `${a} can no longer manage alone and moves in with ${k}.`, paidOld: (p: string, a: string): string => `The council pays ${p} to look in on ${a} every day.`,
  alone: (a: string, k?: string): string => `Nobody has looked in on ${a} for days, the stove is cold.${k ? ` People ask what ${k} thinks about that.` : ""}`, aloneMem: "Nobody has come for days.",
  why: (a: string): string => `who looks after ${a}`, whoseTurn: (x: string, y: string, a: string): string => `${x} and ${y} quarrel about whose turn it is to look after ${a}.`,
  visitWalk: (n: string): string => `is on the way to look after ${n}`, visitDo: (n: string): string => `looks after ${n}: soup, firewood and a chat`,
  teaches: (a: string, w: string): string => `${a} no longer works, but stands beside ${w} and shows how it is done.`,
  parent: { f: "foster mother", m: "foster father" }, child: { f: "foster daughter", m: "foster son" },
  noteFoster: (n: string): string => `Taken in by ${n}`, noteRaised: (n: string): string => `Grew up with ${n}`, noteCares: (ns: string[]): string => `Looks after ${ns.join(", ")}`, noteCared: (n: string): string => `Needs help; ${n} looks after things`, noteAlone: "Needs help, but nobody comes",
};
const de: typeof en = {
  taken: (ks, by, how) => `${ks.join(", ")} ${ks.length > 1 ? "haben" : "hat"} zu Hause niemanden mehr. ${{ kin: `${by} aus der Verwandtschaft nimmt ${ks.length > 1 ? "sie" : "das Kind"} auf.`, heart: `${by} ist nicht verwandt und macht trotzdem die Tür auf: „An unserem Tisch ist noch Platz.“`, paid: `Niemand meldet sich, also zahlt der Rat ${by} für Kost und Bett.` }[how]}`,
  takenMem: (by) => `Jetzt wohne ich bei ${by}.`, tookMem: (ks) => `Wir haben Kinder aufgenommen: ${ks}.`,
  lookedAway: (n, ks) => `${n} steht ${ks.join(", ")} am nächsten und wollte nichts davon wissen. Das merken sich die Leute.`,
  noMore: (by, k) => `${by} schickt dem Rat das Geld für ${k} zurück: „Für die eigene Familie lässt man sich nicht bezahlen.“`,
  goodMem: (by) => `${by} hat mich aufgezogen wie ein eigenes Kind.`, badMem: (by) => `Bei ${by} war ich nur ein Esser mehr.`,
  grownGood: (k, by) => `${k} ist erwachsen und sagt noch immer „daheim“, wenn vom Haus von ${by} die Rede ist.`, grownBad: (k, by) => `${k} ist erwachsen und verlässt den Tisch von ${by}, ohne sich umzusehen.`,
  movesIn: (a, k) => `${a} kommt allein nicht mehr zurecht und zieht zu ${k}.`, paidOld: (p, a) => `Der Rat bezahlt ${p} dafür, jeden Tag nach ${a} zu sehen.`,
  alone: (a, k) => `Seit Tagen hat niemand nach ${a} gesehen, der Ofen ist kalt.${k ? ` Die Leute fragen sich, was ${k} dazu sagt.` : ""}`, aloneMem: "Seit Tagen ist niemand gekommen.",
  why: (a) => `die Pflege von ${a}`, whoseTurn: (x, y, a) => `${x} und ${y} streiten darüber, wer an der Reihe ist, sich um ${a} zu kümmern.`,
  visitWalk: (n) => `ist unterwegs, um nach ${n} zu sehen`, visitDo: (n) => `kümmert sich um ${n}: Suppe, Brennholz und ein Schwatz`,
  teaches: (a, w) => `${a} arbeitet nicht mehr, steht aber neben ${w} und zeigt, wie es geht.`,
  parent: { f: "Pflegemutter", m: "Pflegevater" }, child: { f: "Pflegetochter", m: "Pflegesohn" },
  noteFoster: (n) => `Aufgenommen von ${n}`, noteRaised: (n) => `Aufgewachsen bei ${n}`, noteCares: (ns) => `Kümmert sich um ${ns.join(", ")}`, noteCared: (n) => `Braucht Hilfe; ${n} kümmert sich`, noteAlone: "Braucht Hilfe, aber niemand kommt",
};
const pl: typeof en = {
  taken: (ks, by, how) => `${ks.join(", ")} – w domu nie został nikt dorosły. ${{ kin: `${by} z rodziny przyjmuje ${ks.length > 1 ? "dzieci" : "dziecko"} do siebie.`, heart: `${by} nie jest rodziną, a jednak otwiera drzwi: „Przy naszym stole jest jeszcze miejsce”.`, paid: `Nikt się nie zgłasza, więc rada płaci za wikt i łóżko. Opieka: ${by}.` }[how]}`,
  takenMem: (by) => `Teraz mój dom jest tam, gdzie ${by}.`, tookMem: (ks) => `Przyjęliśmy do domu dzieci: ${ks}.`,
  lookedAway: (n, ks) => `${n} to najbliższa rodzina, a nie chce słyszeć o dzieciach: ${ks.join(", ")}. Ludzie to zapamiętają.`,
  noMore: (by, k) => `${by} odsyła radzie pieniądze za opiekę (${k}): „Za własną rodzinę nie bierze się zapłaty”.`,
  goodMem: (by) => `${by} – tam było mi jak u własnych rodziców.`, badMem: (by) => `${by} – tam każdy mój kęs był liczony.`,
  grownGood: (k, by) => `${k} to już osoba dorosła, a wciąż mówi „u nas w domu” o domu, w którym mieszka ${by}.`, grownBad: (k, by) => `${k} to już osoba dorosła i odchodzi od stołu bez oglądania się za siebie. Opiekę sprawował dom: ${by}.`,
  movesIn: (a, k) => `${a} nie radzi już sobie w pojedynkę i przenosi się do rodziny: ${k}.`, paidOld: (p, a) => `Rada płaci za codzienną opiekę. Zagląda ${p}, a pomocy potrzebuje ${a}.`,
  alone: (a, k) => `${a}: od wielu dni nikt tu nie zajrzał, piec jest zimny.${k ? ` Ludzie pytają, co na to ${k}.` : ""}`, aloneMem: "Od wielu dni nikt nie przyszedł.",
  why: (a) => `opieka nad starszą osobą (${a})`, whoseTurn: (x, y, a) => `${x} i ${y} kłócą się o to, czyja teraz kolej na opiekę. Pomocy potrzebuje ${a}.`,
  visitWalk: (n) => `idzie z pomocą, czeka ${n}`, visitDo: (n) => `pomaga w domu, gdzie mieszka ${n}: zupa, drewno i pogawędka`,
  teaches: (a, w) => `${a} już nie pracuje, ale staje obok i pokazuje, jak to się robi. Uczy się ${w}.`,
  parent: { f: "przybrana matka", m: "przybrany ojciec" }, child: { f: "przybrana córka", m: "przybrany syn" },
  noteFoster: (n) => `Pod opieką: ${n}`, noteRaised: (n) => `Dzieciństwo w domu, gdzie mieszka ${n}`, noteCares: (ns) => `Opiekuje się: ${ns.join(", ")}`, noteCared: (n) => `Potrzebuje pomocy; pomaga ${n}`, noteAlone: "Potrzebuje pomocy, ale nikt nie przychodzi",
};
export const T = tx({ en, de, pl });
