// Texts of the travelling players (server/buehne.ts), per language.
import { tx } from "../../shared/i18n.ts";
const cap = (n: string) => n[0]!.toUpperCase() + n.slice(1); // a name at the start of a sentence
const en = {
  troupes: ["the Red Lantern Players", "the Company of the Crooked Hat", "the Players of the Long Road", "Mother Magpie's Troupe"],
  come: (n: string): string => `A painted wagon rolls onto the square: ${n} stay for a few days. They ask at every door what stories people tell here.`,
  walk: "hurries to the square, the play is about to begin", watch: (n: string): string => `watches ${n}`,
  played: (n: string, h: string, k: number): string => `${cap(n)} perform the legend of ${h}. ${k} people sit there without a sound, some of the old ones have tears in their eyes.`,
  praised: (n: string, h: string, k: number): string => `${cap(n)} perform the legend of ${h} in front of ${k} people. ${h} sits in the first row and does not know where to look for pride.`,
  mocked: (n: string, h: string, k: number): string => `${cap(n)} perform the legend of ${h} as a farce, with a false nose. ${k} people roar with laughter. ${h} laughs too, but late and a little red in the face.`,
  praisedMem: "They put my story on the stage, and everybody clapped.", mockedMem: "They made fun of me on the stage, in front of everybody.",
  leave: (n: string): string => `${cap(n)} pack up their wagon. For days the children play nothing but theatre.`, runaway: (a: string, n: string): string => `In the morning the painted wagon is gone, and so is ${a}. A note on the table says: "I have gone with ${n}. Don't be angry."`,
};
const de: typeof en = {
  troupes: ["die Truppe zur Roten Laterne", "die Gesellschaft vom Schiefen Hut", "die Truppe von der Langen Straße", "Mutter Elsters Truppe"],
  come: (n) => `Ein bemalter Wagen rollt auf den Platz: Spielleute, ${n}, bleiben ein paar Tage. Sie fragen an jeder Tür, was man sich hier erzählt.`,
  walk: "eilt zum Platz, gleich beginnt das Stück", watch: () => "schaut dem Theater zu",
  played: (n, h, k) => `Das Theater ist da: ${n} spielt die Sage von ${h}. Im Publikum: ${k} Leute, ganz still, und manche Alten haben Tränen in den Augen.`,
  praised: (n, h, k) => `Das Theater ist da: ${n} spielt vor ${k} Leuten die Sage von ${h}. ${h} sitzt in der ersten Reihe und weiß vor Stolz nicht, wohin mit dem Blick.`,
  mocked: (n, h, k) => `Das Theater ist da: ${n} spielt die Sage von ${h} als Posse, mit falscher Nase. ${k} Leute biegen sich vor Lachen. ${h} lacht mit, aber spät und mit rotem Kopf.`,
  praisedMem: "Meine Geschichte kam auf die Bühne, und alle haben geklatscht.", mockedMem: "Auf der Bühne haben sie sich vor allen über mich lustig gemacht.",
  leave: () => "Die Spielleute packen ihren Wagen. Tagelang spielen die Kinder nichts anderes als Theater.", runaway: (a) => `Am Morgen ist der bemalte Wagen fort, und ${a} auch. Auf dem Tisch liegt ein Zettel: „Ich bin mit den Spielleuten gegangen. Seid nicht böse.“`,
};
const pl: typeof en = {
  troupes: ["Trupa Czerwonej Latarni", "Kompania Krzywego Kapelusza", "Trupa Długiej Drogi", "Trupa Matki Sroki"],
  come: (n) => `Na rynek wtacza się malowany wóz: ${n} zostaje na kilka dni. Aktorzy pytają przy każdych drzwiach, co się tu opowiada.`,
  walk: "spieszy na rynek, zaraz zacznie się sztuka", watch: (n) => `ogląda przedstawienie (${n})`,
  played: (n, h, k) => `${cap(n)} gra legendę, a jej postać to ${h}. Widzów: ${k}, cisza jak makiem zasiał, a niektórym starszym łzy stoją w oczach.`,
  praised: (n, h, k) => `${cap(n)} gra legendę, a jej postać to ${h}. Widzów: ${k}. ${h} siedzi w pierwszym rzędzie i z dumy nie wie, gdzie podziać oczy.`,
  mocked: (n, h, k) => `${cap(n)} gra legendę jako farsę, z doklejonym nosem. Jej postać to ${h}. Widzów: ${k}, wszyscy pokładają się ze śmiechu. ${h} też się śmieje, ale późno i z rumieńcem.`,
  praisedMem: "Moja historia trafiła na scenę i wszyscy klaskali.", mockedMem: "Na scenie śmiali się ze mnie przy wszystkich.",
  leave: (n) => `${cap(n)} pakuje wóz. Przez wiele dni dzieci bawią się tylko w teatr.`, runaway: (a, n) => `Rano nie ma już malowanego wozu i nie ma też kogoś jeszcze: ${a}. Na stole leży kartka: „Odchodzę z nimi (${n}). Nie gniewajcie się”.`,
};
export const T = tx({ en, de, pl });
