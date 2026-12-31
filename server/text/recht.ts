// Texts of quarrels and repeated offences (server/recht.ts), per language.
import { tx } from "../../shared/i18n.ts";
type Out = "peace" | "worse" | "apart";

const nth = (n: number) => (n === 1 ? "first" : n === 2 ? "second" : n === 3 ? "third" : `${n}th`);
const en = {
  why: " because of a verdict",
  fadedMem: (o: string): string => `I have hardly seen ${o} lately. I can barely remember why I was so angry.`,
  sentence: (a: string, n: number, paid: number, days: number, banish: boolean): string => `it is the ${nth(n)} offence of ${a}. ${paid > 0 ? `The fine is ${paid} coins` : "There is nothing left to pay a fine with"}${days ? `, and ${days === 1 ? "a morning" : `${days} mornings`} in the pillory` : ""}.${banish ? " The council is to decide on banishment." : ""}`,
  settled: (a: string, v: string): string => `${v} is content with the verdict. ${a} asks to be forgiven, and the matter is closed.`,
  worse: (a: string, v: string): string => `${a} leaves the court with clenched fists. For this ${v} shall pay.`,
  cells: (a: string, b: string, n: number, days: number, where: string): string => `${a} and ${b} stand here for the ${nth(n)} time over their feud. "Fined twice, and nothing learned," says the court. Now they are to cool off: ${days} days in the cells ${where}, door to door.`,
  where: (b: string): string => `(${b})`, cellMem: (o: string): string => `They locked me up because of the quarrel with ${o}.`, cellNote: (d: number): string => `in the cells to cool off (${d} more ${d === 1 ? "day" : "days"})`,
  cellWalk: "is taken to the cells", cellNight: "sleeps on straw in the cell", cellEat: "eats soup and bread in the cell", cellDo: (o: string): string[] => ["counts the stones in the wall", `hears ${o} pacing next door`, "thinks it all over", "looks at the strip of sky in the little window", `knocks on the wall. After a while ${o} knocks back`],
  freePeace: (a: string, b: string): string => `The cell doors open. ${a} and ${b} have had days to talk through the wall. They leave together, and that is the end of it.`,
  freeApart: (a: string, b: string, d: number): string => `The cell doors open. ${a} and ${b} have cooled off, but friends they are not. For ${d} days they have to stay out of each other's way.`,
  apartMem: (o: string): string => `The court has ordered me to stay away from ${o}.`, apartNote: (o: string, d: number): string => `by order of the court to stay away from ${o} (${d} more days)`,
};
const de: typeof en = {
  why: " wegen eines Urteils",
  fadedMem: (o) => `${o} habe ich lange kaum gesehen. Ich weiß fast nicht mehr, warum ich so wütend war.`,
  sentence: (a, n, paid, days, banish) => `das ist das ${n}. Vergehen von ${a}. ${paid > 0 ? `Die Buße beträgt ${paid} Taler` : "Für eine Buße ist nichts mehr da"}${days ? `, dazu ${days === 1 ? "ein Vormittag" : `${days} Vormittage`} am Pranger` : ""}.${banish ? " Der Dorfrat soll über eine Verbannung entscheiden." : ""}`,
  settled: (a, v) => `${v} ist mit dem Urteil zufrieden. ${a} bittet um Verzeihung, und die Sache ist erledigt.`,
  worse: (a, v) => `${a} verlässt das Gericht mit geballten Fäusten. Dafür soll ${v} büßen.`,
  cells: (a, b, n, days, where) => `${a} und ${b} stehen zum ${n}. Mal wegen ihrer Fehde hier. „Zweimal gebüßt und nichts gelernt“, sagt das Gericht. Jetzt sollen sie sich abkühlen: ${days} Tage in den Zellen ${where}, Tür an Tür.`,
  where: (b) => `(${b})`, cellMem: (o) => `Wegen des Streits mit ${o} haben sie mich eingesperrt.`, cellNote: (d) => `sitzt zum Abkühlen in der Zelle (noch ${d === 1 ? "1 Tag" : `${d} Tage`})`,
  cellWalk: "wird zur Zelle gebracht", cellNight: "schläft in der Zelle auf Stroh", cellEat: "isst in der Zelle Suppe und Brot", cellDo: (o) => ["zählt die Steine in der Wand", `hört nebenan Schritte, das ist ${o}`, "denkt über alles nach", "schaut auf den Streifen Himmel im kleinen Fenster", `klopft an die Wand. Nach einer Weile klopft ${o} zurück`],
  freePeace: (a, b) => `Die Zellentüren gehen auf. ${a} und ${b} hatten Tage, um durch die Wand zu reden. Sie gehen zusammen hinaus, und damit ist es vorbei.`,
  freeApart: (a, b, d) => `Die Zellentüren gehen auf. ${a} und ${b} haben sich abgekühlt, aber eine Freundschaft wird es nicht. ${d} Tage lang müssen sie einander aus dem Weg gehen.`,
  apartMem: (o) => `Das Gericht hat mir befohlen, ${o} aus dem Weg zu gehen.`, apartNote: (o, d) => `muss auf Befehl des Gerichts ${o} aus dem Weg gehen (noch ${d} Tage)`,
};
const pl: typeof en = {
  why: " z powodu wyroku",
  fadedMem: (o) => `Dawno nie było mi po drodze z tą osobą (${o}). Prawie nie pamiętam, skąd ta złość.`,
  sentence: (a, n, paid, days, banish) => `${a}, przewinienie numer ${n}. ${paid > 0 ? `Grzywna: ${paid} monet` : "Na grzywnę nic już nie zostało"}${days ? `, do tego pręgierz (poranki: ${days})` : ""}.${banish ? " O wygnaniu ma zdecydować rada wiejska." : ""}`,
  settled: (a, v) => `${v} przyjmuje wyrok z zadowoleniem. ${a} prosi o wybaczenie i sprawa jest zamknięta.`,
  worse: (a, v) => `${a} wychodzi z sądu z zaciśniętymi pięściami. ${v} jeszcze za to zapłaci.`,
  cells: (a, b, n, days, where) => `${a} i ${b} stają tu w sprawie swojej waśni po raz ${n}. „Dwie grzywny i żadnej nauki”, mówi sąd. Teraz mają ochłonąć: ${days} dni w celach ${where}, drzwi w drzwi.`,
  where: (b) => `(${b})`, cellMem: (o) => `Zamknęli mnie w celi za kłótnię. Druga strona: ${o}.`, cellNote: (d) => `siedzi w celi, żeby ochłonąć (jeszcze dni: ${d})`,
  cellWalk: "idzie pod strażą do celi", cellNight: "śpi w celi na słomie", cellEat: "je w celi zupę i chleb", cellDo: (o) => ["liczy kamienie w ścianie", `słyszy kroki za ścianą, to ${o}`, "przemyśla wszystko od nowa", "patrzy na skrawek nieba w małym oknie", `stuka w ścianę. Po chwili ${o} odpowiada stukaniem`],
  freePeace: (a, b) => `Drzwi cel się otwierają. ${a} i ${b} mieli całe dni na rozmowę przez ścianę. Wychodzą razem i na tym koniec.`,
  freeApart: (a, b, d) => `Drzwi cel się otwierają. ${a} i ${b} ochłonęli, ale przyjaźni z tego nie będzie. Przez ${d} dni mają schodzić sobie z drogi.`,
  apartMem: (o) => `Sąd nakazał mi schodzić z drogi. Chodzi o: ${o}.`, apartNote: (o, d) => `z nakazu sądu ma omijać: ${o} (jeszcze ${d} dni)`,
};
export const T = tx({ en, de, pl });
